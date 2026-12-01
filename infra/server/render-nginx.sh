#!/usr/bin/env bash
# Renders the Nginx site for <hostname> in "http" (ACME only) or "tls" mode,
# validates it with `nginx -t` and reloads Nginx. Restores the previous file on failure.
set -Eeuo pipefail
umask 022
# shellcheck source=lib.sh
source "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/lib.sh"
SCRIPT_DIR="$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")"

TEMPLATE="${SCRIPT_DIR}/nginx/mf-servicedesk.conf.template"
TARGET="${MF_NGINX_CONF:-/etc/nginx/conf.d/mf-servicedesk.conf}"
LE_DIR="${MF_LE_DIR:-/etc/letsencrypt/live}"

[[ $# -eq 2 ]] || die "uso: render-nginx.sh <hostname> <http|tls>"
host=$1
mode=$2
valid_hostname "${host}" || die "hostname invalido."
[[ ${mode} == http || ${mode} == tls ]] || die "modo deve ser http ou tls."
[[ -f ${TEMPLATE} ]] || die "template ausente: ${TEMPLATE}"
if [[ ${mode} == tls ]]; then
  [[ -s ${LE_DIR}/${host}/fullchain.pem && -s ${LE_DIR}/${host}/privkey.pem ]] \
    || die "certificado ausente em ${LE_DIR}/${host}; rode issue-cert.sh primeiro."
fi

# The hostname was validated above ([a-z0-9.-] only), so it is safe inside the sed replacement.
if [[ ${mode} == http ]]; then drop='/^#BEGIN_TLS$/,/^#END_TLS$/d'; else drop='/^#BEGIN_HTTP_ONLY$/,/^#END_HTTP_ONLY$/d'; fi
rendered="$(mktemp)"
TMP_FILES+=("${rendered}")
sed -e "${drop}" -e '/^#\(BEGIN\|END\)_[A-Z_]*$/d' -e "s/__HOSTNAME__/${host}/g" "${TEMPLATE}" >"${rendered}"
grep -q '__HOSTNAME__' "${rendered}" && die "placeholder nao substituido."

backup=""
if [[ -f ${TARGET} ]]; then
  backup="$(mktemp)"
  TMP_FILES+=("${backup}")
  cp -p "${TARGET}" "${backup}"
fi
install -m 644 "${rendered}" "${TARGET}"

if ! nginx -t >/dev/null 2>&1; then
  nginx -t || true
  if [[ -n ${backup} ]]; then install -m 644 "${backup}" "${TARGET}"; else rm -f "${TARGET}"; fi
  die "nginx -t falhou; configuracao anterior restaurada."
fi
log "nginx -t ok (modo ${mode}, host ${host})."

if [[ ${MF_NGINX_NO_RELOAD:-0} != 1 ]] && systemctl is-active --quiet nginx 2>/dev/null; then
  systemctl reload nginx
  log "nginx recarregado."
fi
