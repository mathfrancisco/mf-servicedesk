#!/usr/bin/env bash
# One-time demo seed (fictional data, academic demo only). Runs the seed from the migrate
# image of the deployed SHA with NODE_ENV=demo (the seed refuses NODE_ENV=production).
# Credentials: the APP user (the seed only does SELECT/INSERT/UPDATE) over verified TLS.
# Admin/support passwords come from hidden prompts; neither passwords nor hashes are printed.
# Refuses to run when any user already exists (a rerun resets passwords and duplicates tickets).
set -Eeuo pipefail
umask 077
# shellcheck source=lib.sh
source "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/lib.sh"

DOCKER_NETWORK="${MF_DOCKER_NETWORK:-}" # test knob
[[ $# -eq 0 ]] || die "uso: seed-demo.sh   (sem argumentos; usa a versao registrada pelo deploy.sh)"
require_root
require_cmd docker mysql awk
[[ -r ${STATE_DIR}/deployed.env && -r ${CONFIG_DIR}/app.env ]] || die "rode db-setup.sh e deploy.sh antes."

repo="$(env_get "${STATE_DIR}/deployed.env" IMAGE_REPO)"
sha="$(env_get "${STATE_DIR}/deployed.env" SHA)"
[[ ${sha} =~ ^[0-9a-f]{40}$ && -n ${repo} ]] || die "deployed.env invalido."
image="${repo}:${sha}-migrate"
docker image inspect "${image}" >/dev/null 2>&1 || die "imagem ${image} ausente localmente."

cat >&2 <<'WARNING'
=====================================================================
 SEED DE DEMONSTRACAO ACADEMICA: dados 100% ficticios (3 clientes,
 20 chamados e 2 usuarios). NAO use em producao real. Roda uma unica
 vez, em banco vazio. Reexecutar redefine senhas e duplica edicoes.
=====================================================================
WARNING
read -r -p 'Digite exatamente SEMEAR-DEMO para continuar: ' confirmation
[[ ${confirmation} == SEMEAR-DEMO ]] || die "confirmacao nao recebida; nada foi feito."

database_url="$(env_get "${CONFIG_DIR}/app.env" DATABASE_URL)"
parse_database_url "${database_url}" || die "DATABASE_URL invalida em app.env."
db_pass_scrub=${DB_PASS}
cnf="$(mysql_cnf "${DB_USER}" "${DB_PASS}" "${DB_HOST}" "${DB_PORT}")"
users="$(mysql_tls "${cnf}" -D "${DB_NAME}" -e 'SELECT COUNT(*) FROM users')" || die "nao foi possivel consultar a tabela users (migrations aplicadas?)."
[[ ${users} =~ ^[0-9]+$ ]] || die "resposta inesperada ao contar usuarios."
((users == 0)) || die "ja existem ${users} usuario(s): o seed foi recusado para nao redefinir senhas nem duplicar dados."

valid_email() { [[ $1 =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ && ${#1} -le 254 ]]; }
read -r -p 'E-mail do administrador: ' SEED_ADMIN_EMAIL
read -r -p 'E-mail do suporte: ' SEED_SUPPORT_EMAIL
if ! valid_email "${SEED_ADMIN_EMAIL}" || ! valid_email "${SEED_SUPPORT_EMAIL}"; then die "e-mail invalido."; fi
[[ ${SEED_ADMIN_EMAIL,,} != "${SEED_SUPPORT_EMAIL,,}" ]] || die "os e-mails devem ser diferentes."

prompt_password() { # <label> <varname>
  local first second
  read -r -s -p "Senha de $1 (minimo 12 caracteres): " first
  echo >&2
  read -r -s -p "Repita a senha de $1: " second
  echo >&2
  [[ ${first} == "${second}" ]] || die "as senhas de $1 nao conferem."
  ((${#first} >= 12)) || die "a senha de $1 deve ter ao menos 12 caracteres."
  [[ ${first} != replace-* ]] || die "senha invalida."
  printf -v "$2" '%s' "${first}"
}
prompt_password administrador SEED_ADMIN_PASSWORD
prompt_password suporte SEED_SUPPORT_PASSWORD
[[ ${SEED_ADMIN_PASSWORD} != "${SEED_SUPPORT_PASSWORD}" ]] || die "use senhas diferentes para os dois usuarios."

# Values travel through the environment (-e NAME without a value), never through argv.
export SEED_ADMIN_EMAIL SEED_SUPPORT_EMAIL SEED_ADMIN_PASSWORD SEED_SUPPORT_PASSWORD
export DATABASE_URL="${database_url}" MF_SCRUB_DB_PASS="${db_pass_scrub}"
net_args=()
[[ -z ${DOCKER_NETWORK} ]] || net_args=(--network "${DOCKER_NETWORK}")

redact() {
  awk '
    function scrub(line, secret,   p) {
      if (secret == "") return line
      while ((p = index(line, secret)) > 0) line = substr(line, 1, p - 1) "[REDACTED]" substr(line, p + length(secret))
      return line
    }
    {
      l = $0
      l = scrub(l, ENVIRON["SEED_ADMIN_PASSWORD"])
      l = scrub(l, ENVIRON["SEED_SUPPORT_PASSWORD"])
      l = scrub(l, ENVIRON["MF_SCRUB_DB_PASS"])
      gsub(/\$2[aby]\$[0-9][0-9]\$[A-Za-z0-9.\/]+/, "[REDACTED-HASH]", l)
      print l; fflush()
    }'
}

log "executando o seed (saida filtrada)."
set +e
docker run --rm --name "${APP_CONTAINER}-seed" --pull never "${net_args[@]}" \
  -e NODE_ENV=demo -e DATABASE_URL \
  -e SEED_ADMIN_EMAIL -e SEED_ADMIN_PASSWORD -e SEED_SUPPORT_EMAIL -e SEED_SUPPORT_PASSWORD \
  "${image}" node --import tsx/esm apps/api/prisma/seed.ts 2>&1 | redact
status=${PIPESTATUS[0]}
set -e
unset SEED_ADMIN_PASSWORD SEED_SUPPORT_PASSWORD MF_SCRUB_DB_PASS
if ((status != 0)); then
  die "o seed falhou (codigo ${status}). Se users ja tiver linhas, veja 'Seed parcial' em docs/infrastructure.md antes de repetir."
fi
log "seed concluido."
