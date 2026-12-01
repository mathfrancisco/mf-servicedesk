#!/usr/bin/env bash
# Creates the least-privilege MySQL users and the server-side config files.
#   mf_app     SELECT, INSERT, UPDATE on the app database, REQUIRE SSL  -> app.env
#   mf_migrate schema-change privileges only, REQUIRE SSL               -> migrate.env
# The RDS master user (read from Secrets Manager) is used only here.
# Passwords are generated on this host, never printed, never put in argv.
# Safe to run again: existing passwords are reused (local files, else SSM) unless --rotate.
set -Eeuo pipefail
umask 077
# shellcheck source=lib.sh
source "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/lib.sh"

APP_USER=mf_app
MIGRATE_USER=mf_migrate
SSM_PREFIX="${MF_SSM_PREFIX:-/mf-servicedesk}"
db_host='' db_port=3306 db_name='' master_arn='' app_origin='' rotate=0

usage() {
  cat >&2 <<'USAGE'
uso: db-setup.sh --db-host H --db-name N --master-secret-arn ARN --app-origin https://HOST
                 [--db-port 3306] [--ssm-prefix /mf-servicedesk] [--rotate]
USAGE
  exit 2
}

while (($#)); do
  case $1 in
    --db-host) db_host=${2:-}; shift 2 ;;
    --db-port) db_port=${2:-}; shift 2 ;;
    --db-name) db_name=${2:-}; shift 2 ;;
    --master-secret-arn) master_arn=${2:-}; shift 2 ;;
    --app-origin) app_origin=${2:-}; shift 2 ;;
    --ssm-prefix) SSM_PREFIX=${2:-}; shift 2 ;;
    --rotate) rotate=1; shift ;;
    *) usage ;;
  esac
done
[[ -n ${db_host} && -n ${db_name} && -n ${master_arn} && -n ${app_origin} ]] || usage
require_root
require_cmd aws mysql jq openssl

[[ ${db_host} =~ ^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$ ]] || die "--db-host invalido."
[[ ${db_port} =~ ^[0-9]{1,5}$ ]] || die "--db-port invalido."
[[ ${db_name} =~ ^[A-Za-z][A-Za-z0-9]{0,63}$ ]] || die "--db-name invalido."
[[ ${master_arn} =~ ^arn:aws[a-z-]*:secretsmanager:([a-z0-9-]+):[0-9]{12}:secret:[A-Za-z0-9/_+=.@-]+$ ]] || die "--master-secret-arn invalido."
aws_region="${BASH_REMATCH[1]}"
export AWS_DEFAULT_REGION="${aws_region}"
[[ ${app_origin} =~ ^https://[a-z0-9.-]+$ ]] || die "--app-origin deve ser exatamente https://<hostname>, sem barra final."
valid_hostname "${app_origin#https://}" || die "--app-origin com hostname invalido."
[[ ${SSM_PREFIX} =~ ^/[A-Za-z0-9._/-]+$ && ${SSM_PREFIX} != */ ]] || die "--ssm-prefix invalido."
[[ -s ${CA_FILE} ]] || die "CA do RDS ausente (${CA_FILE}); rode provision.sh antes."

install -d -m 700 "${CONFIG_DIR}"
app_file="${CONFIG_DIR}/app.env"
migrate_file="${CONFIG_DIR}/migrate.env"
app_param="${SSM_PREFIX}/app-env"
migrate_param="${SSM_PREFIX}/migrate-env"

# ---- 1. reuse existing configuration (local files first, then SSM) -------------------------
restore_from_ssm() { # <param> <file>
  local tmp
  tmp="$(secret_tmpfile)"
  if aws ssm get-parameter --name "$1" --with-decryption --query Parameter.Value --output text >"${tmp}" 2>/dev/null && [[ -s ${tmp} ]]; then
    install -m 600 "${tmp}" "$2"
    log "configuracao restaurada do SSM: $1"
  fi
}
if ((!rotate)); then
  [[ -s ${app_file} ]] || restore_from_ssm "${app_param}" "${app_file}"
  [[ -s ${migrate_file} ]] || restore_from_ssm "${migrate_param}" "${migrate_file}"
fi

app_pass='' migrate_pass='' jwt_secret=''
if ((!rotate)) && [[ -s ${app_file} && -s ${migrate_file} ]]; then
  parse_database_url "$(env_get "${app_file}" DATABASE_URL)" || die "DATABASE_URL de ${app_file} ilegivel; use --rotate."
  app_pass=${DB_PASS}
  parse_database_url "$(env_get "${migrate_file}" DATABASE_URL)" || die "DATABASE_URL de ${migrate_file} ilegivel; use --rotate."
  migrate_pass=${DB_PASS}
  jwt_secret="$(env_get "${app_file}" JWT_SECRET)"
fi
[[ -n ${app_pass} ]] || app_pass="$(openssl rand -hex 24)"
[[ -n ${migrate_pass} ]] || migrate_pass="$(openssl rand -hex 24)"
[[ -n ${jwt_secret} ]] || jwt_secret="$(openssl rand -hex 32)"

# ---- 2. master credentials (Secrets Manager) and users ------------------------------------
master_json="$(secret_tmpfile)"
aws secretsmanager get-secret-value --secret-id "${master_arn}" --query SecretString --output text >"${master_json}" \
  || die "nao foi possivel ler o segredo do master (perfil da instancia ou ARN)."
master_user="$(jq -er .username "${master_json}")" || die "segredo do master sem username."
master_pass="$(jq -er .password "${master_json}")" || die "segredo do master sem password."
master_cnf="$(mysql_cnf "${master_user}" "${master_pass}" "${db_host}" "${db_port}")"
unset master_pass

sql_quote() {
  local q="'" v=${1//\\/\\\\}
  printf '%s' "${v//${q}/${q}${q}}"
}

log "criando/atualizando usuarios ${APP_USER} e ${MIGRATE_USER} em ${db_name} (TLS verificado)."
mysql_tls "${master_cnf}" <<SQL
CREATE USER IF NOT EXISTS '${APP_USER}'@'%' IDENTIFIED BY '$(sql_quote "${app_pass}")' REQUIRE SSL;
ALTER USER '${APP_USER}'@'%' IDENTIFIED BY '$(sql_quote "${app_pass}")' REQUIRE SSL;
REVOKE ALL PRIVILEGES, GRANT OPTION FROM '${APP_USER}'@'%';
GRANT SELECT, INSERT, UPDATE ON \`${db_name}\`.* TO '${APP_USER}'@'%';
CREATE USER IF NOT EXISTS '${MIGRATE_USER}'@'%' IDENTIFIED BY '$(sql_quote "${migrate_pass}")' REQUIRE SSL;
ALTER USER '${MIGRATE_USER}'@'%' IDENTIFIED BY '$(sql_quote "${migrate_pass}")' REQUIRE SSL;
REVOKE ALL PRIVILEGES, GRANT OPTION FROM '${MIGRATE_USER}'@'%';
GRANT SELECT, INSERT, UPDATE, CREATE, ALTER, DROP, INDEX, REFERENCES ON \`${db_name}\`.* TO '${MIGRATE_USER}'@'%';
SQL

# ---- 3. config files (atomic, 0600) --------------------------------------------------------
ca_param="sslaccept=strict&sslcert=${CA_FILE}"
write_env() { # <file> <content>
  local tmp
  tmp="$(secret_tmpfile)"
  printf '%s\n' "$2" >"${tmp}"
  install -m 600 "${tmp}" "$1"
}
app_url="mysql://${APP_USER}:$(urlencode "${app_pass}")@${db_host}:${db_port}/${db_name}?${ca_param}"
migrate_url="mysql://${MIGRATE_USER}:$(urlencode "${migrate_pass}")@${db_host}:${db_port}/${db_name}?${ca_param}"
write_env "${app_file}" "PORT=3000
DATABASE_URL=${app_url}
JWT_SECRET=${jwt_secret}
JWT_EXPIRES_IN=8h
APP_ORIGIN=${app_origin}
LOG_LEVEL=info"
write_env "${migrate_file}" "DATABASE_URL=${migrate_url}"
chmod 600 "${app_file}" "${migrate_file}"
log "arquivos de configuracao gravados em ${CONFIG_DIR} (0600)."

# ---- 4. back up the config to SSM Parameter Store (SecureString, standard tier) ------------
put_param() { # <name> <file>
  local req
  req="$(secret_tmpfile)"
  jq -n --arg name "$1" --rawfile value "$2" \
    '{Name:$name, Type:"SecureString", Value:$value, Overwrite:true, Description:"MF ServiceDesk server config (no plaintext in CloudFormation)"}' >"${req}"
  aws ssm put-parameter --cli-input-json "file://${req}" >/dev/null
}
if put_param "${app_param}" "${app_file}" && put_param "${migrate_param}" "${migrate_file}"; then
  log "copia protegida gravada no SSM (${app_param}, ${migrate_param})."
else
  warn "nao foi possivel gravar no SSM; a configuracao existe apenas em ${CONFIG_DIR}."
fi

# ---- 5. prove both logins work over verified TLS -------------------------------------------
check_login() { # <env-file> <label>
  parse_database_url "$(env_get "$1" DATABASE_URL)" || die "DATABASE_URL invalida em $1."
  local cnf
  cnf="$(mysql_cnf "${DB_USER}" "${DB_PASS}" "${DB_HOST}" "${DB_PORT}")"
  [[ "$(mysql_tls "${cnf}" -e 'SELECT 1')" == 1 ]] || die "login de $2 falhou."
  log "login de $2 ok (TLS verificado)."
}
check_login "${app_file}" "${APP_USER}"
check_login "${migrate_file}" "${MIGRATE_USER}"
log "concluido. Senhas nao foram exibidas."
