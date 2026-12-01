#!/usr/bin/env bash
# Deploys <image-repo>:<sha> (runtime) and <image-repo>:<sha>-migrate (migrations).
#   deploy.sh ghcr.io/mathfrancisco/mf-servicedesk <40-char git SHA>
# Order: lock -> pull both images -> migrate (migration credentials) -> replace the app
# container -> wait for /api/health and /api/ready -> otherwise restore the previous image.
# There is ONE server: the app is down for a few seconds while the container is replaced.
# Rolling back the image does NOT roll back the database schema.
set -Eeuo pipefail
umask 077
# shellcheck source=lib.sh
source "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/lib.sh"

LOCK_FILE="${MF_LOCK_FILE:-/run/lock/mf-servicedesk-deploy.lock}"
HOST_PORT="${MF_HOST_PORT:-3000}"            # test knob; production keeps 3000 (Nginx upstream)
DOCKER_NETWORK="${MF_DOCKER_NETWORK:-}"      # test knob
WAIT_SECONDS="${MF_WAIT_SECONDS:-90}"
MIGRATE_CONTAINER="${APP_CONTAINER}-migrate"
REPO_RE='^[a-z0-9]([a-z0-9._-]*[a-z0-9])?(:[0-9]{1,5})?(/[a-z0-9]([a-z0-9._-]*[a-z0-9])?)+$'

[[ $# -eq 2 ]] || die "uso: deploy.sh <image-repo> <sha-completo-de-40-caracteres>"
repo=$1
sha=$2
[[ ${repo} =~ ${REPO_RE} ]] || die "image-repo invalido (esperado ex.: ghcr.io/mathfrancisco/mf-servicedesk, sem tag)."
[[ ${sha} =~ ^[0-9a-f]{40}$ ]] || die "o SHA deve ter exatamente 40 caracteres hexadecimais minusculos."
[[ ${repo} != *latest* ]] || die "tags latest nao sao permitidas."
require_root
require_cmd docker curl flock
[[ -r ${CONFIG_DIR}/app.env && -r ${CONFIG_DIR}/migrate.env ]] || die "falta ${CONFIG_DIR}/app.env ou migrate.env; rode db-setup.sh."
docker info >/dev/null 2>&1 || die "docker indisponivel."

install -d -m 700 "${STATE_DIR}"
mkdir -p "$(dirname "${LOCK_FILE}")"
exec 9>"${LOCK_FILE}"
flock -n 9 || die "outro deploy esta em andamento (lock ${LOCK_FILE})."

new_ref="${repo}:${sha}"
migrate_ref="${repo}:${sha}-migrate"
net_args=()
[[ -z ${DOCKER_NETWORK} ]] || net_args=(--network "${DOCKER_NETWORK}")

probe() { curl -fsS --max-time 4 "http://127.0.0.1:${HOST_PORT}$1" 2>/dev/null; }

start_app() { # <image-ref>
  docker run -d --name "${APP_CONTAINER}" --restart unless-stopped --pull never \
    --env-file "${CONFIG_DIR}/app.env" "${net_args[@]}" \
    -p "127.0.0.1:${HOST_PORT}:3000" \
    --log-driver json-file --log-opt max-size=10m --log-opt max-file=3 \
    --stop-timeout 20 --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges \
    "$1" >/dev/null
}

wait_ready() {
  local deadline=$((SECONDS + WAIT_SECONDS))
  while ((SECONDS < deadline)); do
    if [[ "$(docker inspect --format '{{.State.Running}}' "${APP_CONTAINER}" 2>/dev/null)" != true ]]; then
      return 1
    fi
    if probe /api/health | grep -q '"status":"ok"' && probe /api/ready | grep -q '"status":"ready"'; then
      return 0
    fi
    sleep 2
  done
  return 1
}

# ---- 1. pull (the running version is untouched if this fails) ------------------------------
if [[ ${MF_SKIP_PULL:-0} == 1 ]]; then
  warn "MF_SKIP_PULL=1 (somente testes locais): imagens usadas como estao."
else
  log "baixando ${new_ref} e ${migrate_ref}."
  docker pull --quiet "${new_ref}" >/dev/null || die "pull de ${new_ref} falhou; versao em execucao mantida."
  docker pull --quiet "${migrate_ref}" >/dev/null || die "pull de ${migrate_ref} falhou; versao em execucao mantida."
fi
docker image inspect "${new_ref}" "${migrate_ref}" >/dev/null 2>&1 || die "imagens ausentes localmente."

prev_ref="$(docker inspect --format '{{.Config.Image}}' "${APP_CONTAINER}" 2>/dev/null || true)"
if [[ -n ${prev_ref} ]] && ! docker image inspect "${prev_ref}" >/dev/null 2>&1; then
  warn "imagem anterior (${prev_ref}) nao esta mais no disco; rollback automatico indisponivel."
  prev_ref=""
fi
if [[ -z ${prev_ref} ]]; then log "nenhuma versao anterior em execucao."; else log "versao anterior: ${prev_ref##*:}"; fi

# ---- 2. migrate (separate credentials; the running version stays up if it fails) ------------
log "executando migrations com o usuario de migration."
docker rm -f "${MIGRATE_CONTAINER}" >/dev/null 2>&1 || true
if ! docker run --rm --name "${MIGRATE_CONTAINER}" --pull never --env-file "${CONFIG_DIR}/migrate.env" "${net_args[@]}" \
  --log-driver json-file --log-opt max-size=5m --log-opt max-file=2 "${migrate_ref}"; then
  die "migration falhou; versao em execucao mantida (o schema pode ter sido alterado parcialmente: veja docs/infrastructure.md)."
fi

# ---- 3. replace the container (short outage starts here) ------------------------------------
log "substituindo o container (interrupcao curta, servidor unico)."
docker stop --time 20 "${APP_CONTAINER}" >/dev/null 2>&1 || true
docker rm -f "${APP_CONTAINER}" >/dev/null 2>&1 || true

if start_app "${new_ref}" && wait_ready; then
  prev_sha=""
  [[ -z ${prev_ref} ]] || prev_sha="${prev_ref##*:}"
  printf 'IMAGE_REPO=%s\nSHA=%s\nPREVIOUS_SHA=%s\n' "${repo}" "${sha}" "${prev_sha}" >"${STATE_DIR}/deployed.env"
  log "deploy ok: ${sha}"
  # Keep only the current and previous images of this repository (explicit refs, no prune).
  keep=" ${new_ref} ${migrate_ref} ${prev_ref} ${prev_ref:+${prev_ref}-migrate} "
  while read -r tag; do
    [[ ${tag} =~ ^[0-9a-f]{40}(-migrate)?$ ]] || continue
    [[ ${keep} == *" ${repo}:${tag} "* ]] || docker rmi "${repo}:${tag}" >/dev/null 2>&1 || true
  done < <(docker image ls "${repo}" --format '{{.Tag}}')
  exit 0
fi

warn "a nova versao nao ficou saudavel; ultimas linhas do log:"
docker logs --tail 20 "${APP_CONTAINER}" >&2 || true
docker rm -f "${APP_CONTAINER}" >/dev/null 2>&1 || true

if [[ -z ${prev_ref} ]]; then
  die "deploy falhou e NAO ha versao anterior: o servico esta FORA DO AR."
fi

log "restaurando a imagem anterior ${prev_ref}."
if start_app "${prev_ref}" && wait_ready; then
  die "deploy de ${sha} falhou; imagem anterior (${prev_ref##*:}) restaurada e saudavel. O schema NAO foi revertido."
fi
docker logs --tail 20 "${APP_CONTAINER}" >&2 || true
printf 'CRITICO: deploy falhou E o rollback para %s tambem falhou. O SERVICO ESTA FORA DO AR.\n' "${prev_ref}" >&2
exit 2
