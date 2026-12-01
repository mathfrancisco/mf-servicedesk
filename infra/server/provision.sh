#!/usr/bin/env bash
# Prepares an Amazon Linux 2023 host: swap, Docker, Nginx, certbot, MySQL client,
# RDS CA bundle and an HTTP-only Nginx (ACME challenge) for <hostname>.
# Safe to run again. Run as root in an SSM session.
set -Eeuo pipefail
umask 022
# shellcheck source=lib.sh
source "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/lib.sh"
SCRIPT_DIR="$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")"

RDS_CA_URL="${MF_RDS_CA_URL:-https://truststore.pki.rds.amazonaws.com/us-east-1/us-east-1-bundle.pem}"
SWAP_MB="${MF_SWAP_MB:-1024}"

usage() { echo "uso: provision.sh <hostname>   (ex.: provision.sh meu-app.duckdns.org)" >&2; exit 2; }
[[ $# -eq 1 ]] || usage
HOSTNAME_ARG=$1
valid_hostname "${HOSTNAME_ARG}" || die "hostname invalido (use minusculas, ex.: meu-app.duckdns.org)."
require_root
# shellcheck disable=SC1091
. /etc/os-release
[[ ${ID:-} == amzn && ${VERSION_ID:-} == 2023 ]] || die "este script foi escrito para Amazon Linux 2023."

ensure_swap() {
  if [[ -n "$(swapon --noheadings --show 2>/dev/null)" ]]; then
    log "swap ja ativo; nada a fazer."
    return
  fi
  if [[ ${MF_SKIP_SWAP:-0} == 1 ]]; then
    warn "MF_SKIP_SWAP=1: swap ignorado."
    return
  fi
  log "criando swap de ${SWAP_MB} MiB em /swapfile."
  if [[ ! -f /swapfile ]]; then
    (umask 077 && dd if=/dev/zero of=/swapfile bs=1M count="${SWAP_MB}" status=none)
    chmod 600 /swapfile
    mkswap /swapfile >/dev/null
  fi
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >>/etc/fstab
}

install_packages() {
  log "instalando pacotes (docker nginx certbot cliente MySQL jq)."
  dnf install -y --setopt=install_weak_deps=False docker nginx certbot jq openssl mariadb1011-client-utils util-linux >/dev/null
  require_cmd docker nginx certbot jq openssl mysql flock curl awk
}

configure_docker() {
  mkdir -p /etc/docker
  if [[ ! -f /etc/docker/daemon.json ]]; then
    cat >/etc/docker/daemon.json <<'JSON'
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
JSON
    log "daemon.json criado com limite de logs (10m x 3)."
  else
    warn "/etc/docker/daemon.json ja existe; confira o limite de logs manualmente."
  fi
  systemctl enable --now docker >/dev/null
}

install_rds_ca() {
  local tmp
  tmp="$(mktemp)"
  TMP_FILES+=("${tmp}")
  log "baixando o bundle de CA do RDS (HTTPS verificado)."
  curl --proto '=https' --tlsv1.2 -fsSL --max-time 60 -o "${tmp}" "${RDS_CA_URL}"
  validate_pem_bundle "${tmp}" || die "o bundle baixado nao e um PEM valido; nada foi instalado."
  install -d -m 755 "$(dirname "${CA_FILE}")"
  install -m 644 "${tmp}" "${CA_FILE}"
  log "CA instalada em ${CA_FILE}."
}

main() {
  ensure_swap
  install_packages
  configure_docker
  install_rds_ca
  install -d -m 700 "${CONFIG_DIR}" "${STATE_DIR}"
  install -d -m 755 /var/www/acme
  "${SCRIPT_DIR}/render-nginx.sh" "${HOSTNAME_ARG}" http
  systemctl enable --now nginx >/dev/null
  systemctl reload nginx
  log "provisionamento concluido. Proximos passos: db-setup.sh, deploy.sh, issue-cert.sh."
}

main
