#!/usr/bin/env bash
# Issues a Let's Encrypt certificate (HTTP-01, webroot) for <hostname>, switches Nginx to
# HTTPS and enables automatic renewal (systemd timer + Nginx reload).
#   issue-cert.sh <hostname> --accept-le-terms [--staging] [--email you@example.com]
# Before asking Let's Encrypt it checks that the hostname resolves to THIS server's public
# IPv4 (read through IMDSv2). --staging uses the test CA (untrusted by browsers, no rate limits).
set -Eeuo pipefail
umask 022
# shellcheck source=lib.sh
source "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/lib.sh"
SCRIPT_DIR="$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")"

LE_ROOT="${MF_LETSENCRYPT_DIR:-/etc/letsencrypt}"
usage() { echo "uso: issue-cert.sh <hostname> --accept-le-terms [--staging] [--email addr]" >&2; exit 2; }

host='' staging=0 accept=0 email=''
while (($#)); do
  case $1 in
    --staging) staging=1; shift ;;
    --accept-le-terms) accept=1; shift ;;
    --email) email=${2:-}; shift 2 ;;
    -*) usage ;;
    *) [[ -z ${host} ]] || usage; host=$1; shift ;;
  esac
done
[[ -n ${host} ]] || usage
valid_hostname "${host}" || die "hostname invalido."
((accept)) || die "passe --accept-le-terms para aceitar os termos de servico do Let's Encrypt (https://letsencrypt.org/repository/)."
[[ -z ${email} || ${email} =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || die "e-mail invalido."
require_root
require_cmd certbot curl getent nginx systemctl

# ---- 1. DNS must point at this server (IMDSv2) ----------------------------------------------
token="$(curl -fsS --max-time 5 -X PUT -H 'X-aws-ec2-metadata-token-ttl-seconds: 60' http://169.254.169.254/latest/api/token)" \
  || die "IMDSv2 indisponivel: execute isto na EC2."
public_ip="$(curl -fsS --max-time 5 -H "X-aws-ec2-metadata-token: ${token}" http://169.254.169.254/latest/meta-data/public-ipv4)" \
  || die "a instancia nao tem IPv4 publico."
[[ ${public_ip} =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "IPv4 publico inesperado."
mapfile -t resolved < <(getent ahostsv4 "${host}" | awk '{print $1}' | sort -u)
((${#resolved[@]})) || die "${host} nao resolve para nenhum IPv4. Atualize o DuckDNS."
if [[ ${#resolved[@]} -ne 1 || ${resolved[0]} != "${public_ip}" ]]; then
  die "${host} resolve para '${resolved[*]}', mas esta instancia tem ${public_ip}. Ajuste o DuckDNS para o Elastic IP e aguarde a propagacao."
fi
if getent ahostsv6 "${host}" | awk '$1 !~ /^::ffff:/ {found=1} END {exit !found}'; then
  die "${host} tem registro AAAA, mas o servidor nao atende IPv6. Remova-o no DuckDNS."
fi
log "DNS ok: ${host} -> ${public_ip}"

# ---- 2. HTTP-only Nginx must be serving the ACME path ---------------------------------------
install -d -m 755 /var/www/acme
#     (When a certificate already exists the HTTPS site stays up: port 80 keeps serving ACME.)
if [[ ! -s ${LE_ROOT}/live/${host}/fullchain.pem ]]; then
  "${SCRIPT_DIR}/render-nginx.sh" "${host}" http
fi

# ---- 3. issue ------------------------------------------------------------------------------
renewal_conf="${LE_ROOT}/renewal/${host}.conf"
args=(certonly --webroot -w /var/www/acme -d "${host}" --non-interactive --agree-tos --keep-until-expiring)
if [[ -n ${email} ]]; then args+=(--email "${email}"); else args+=(--register-unsafely-without-email); fi
if ((staging)); then
  if [[ -f ${renewal_conf} ]] && ! grep -q 'acme-staging' "${renewal_conf}"; then
    die "ja existe certificado de producao para ${host}; nao vou substitui-lo por um de teste."
  fi
  args+=(--test-cert)
  log "usando o ambiente de TESTE do Let's Encrypt (certificado nao confiavel)."
elif [[ -f ${renewal_conf} ]] && grep -q 'acme-staging' "${renewal_conf}"; then
  args+=(--force-renewal)
  log "substituindo o certificado de teste por um de producao."
fi
certbot "${args[@]}"

# ---- 4. HTTPS + reload hook + renewal timer -----------------------------------------------
install -d -m 755 "${LE_ROOT}/renewal-hooks/deploy"
cat >"${LE_ROOT}/renewal-hooks/deploy/mf-reload-nginx.sh" <<'HOOK'
#!/bin/sh
systemctl reload nginx
HOOK
chmod 755 "${LE_ROOT}/renewal-hooks/deploy/mf-reload-nginx.sh"

"${SCRIPT_DIR}/render-nginx.sh" "${host}" tls

cat >/etc/systemd/system/mf-certbot-renew.service <<'UNIT'
[Unit]
Description=Renew Let's Encrypt certificates (MF ServiceDesk)
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/bin/certbot renew --quiet
UNIT
cat >/etc/systemd/system/mf-certbot-renew.timer <<'UNIT'
[Unit]
Description=Twice-daily Let's Encrypt renewal check (MF ServiceDesk)

[Timer]
OnCalendar=*-*-* 03,15:00:00
RandomizedDelaySec=3600
Persistent=true

[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now mf-certbot-renew.timer
log "renovacao automatica ativa (mf-certbot-renew.timer). Teste: certbot renew --dry-run"
((staging)) && warn "certificado de TESTE instalado: navegadores vao rejeita-lo. Rode de novo sem --staging para o definitivo."
log "pronto: https://${host}/api/health"
