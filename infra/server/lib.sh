# shellcheck shell=bash
# shellcheck disable=SC2034  # variables are consumed by the scripts that source this file
# Shared helpers for the MF ServiceDesk server scripts. Source it, do not run it.
# No script prints or logs secrets, and none enables `set -x`.
export LC_ALL=C

CONFIG_DIR="${MF_CONFIG_DIR:-/etc/mf-servicedesk}"
STATE_DIR="${MF_STATE_DIR:-/var/lib/mf-servicedesk}"
CA_FILE="${MF_CA_FILE:-/etc/ssl/rds/rds-us-east-1-bundle.pem}"
SECRET_TMP_DIR="${MF_SECRET_TMP_DIR:-/dev/shm}"
APP_CONTAINER="${MF_APP_CONTAINER:-mf-servicedesk}" # test knob
TMP_FILES=()

log() { printf '%s %s\n' "$(date -u +%H:%M:%S)" "$*"; }
warn() { printf 'AVISO: %s\n' "$*" >&2; }
die() { printf 'ERRO: %s\n' "$*" >&2; exit 1; }

cleanup_tmp() { if ((${#TMP_FILES[@]})); then rm -rf -- "${TMP_FILES[@]}"; fi; }
trap cleanup_tmp EXIT

require_root() { [[ ${EUID} -eq 0 ]] || die "execute como root (sudo -i)."; }
require_cmd() {
  local c
  for c in "$@"; do command -v "$c" >/dev/null 2>&1 || die "comando ausente: ${c}"; done
}

# Secret-bearing temp file: tmpfs when available, mode 0600, removed on exit.
secret_tmpfile() {
  local dir="${SECRET_TMP_DIR}" file
  [[ -d ${dir} && -w ${dir} ]] || dir=/tmp
  file="$(umask 077 && mktemp "${dir}/mfsd.XXXXXX")"
  TMP_FILES+=("${file}")
  printf '%s' "${file}"
}

# RFC 1123 hostname with at least two labels and an alphabetic TLD; lowercase only.
valid_hostname() {
  local h=$1
  ((${#h} <= 253)) || return 1
  [[ ${h} =~ ^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])?$ ]]
}

urlencode() {
  local s=$1 out='' c i
  for ((i = 0; i < ${#s}; i++)); do
    c=${s:i:1}
    case ${c} in
      [A-Za-z0-9._~-]) out+=${c} ;;
      *) out+="$(printf '%%%02X' "'${c}")" ;;
    esac
  done
  printf '%s' "${out}"
}

urldecode() {
  local s=${1//+/ }
  # shellcheck disable=SC2059
  printf '%b' "${s//%/\\x}"
}

# env_get <file> <KEY>: value of KEY=value (first match), empty when absent.
env_get() {
  local line
  line="$(grep -m1 -E "^${2}=" "$1" 2>/dev/null || true)"
  printf '%s' "${line#"${2}="}"
}

# Parses mysql://user:pass@host:port/db?query into DB_USER DB_PASS DB_HOST DB_PORT DB_NAME.
parse_database_url() {
  local url=$1 re='^mysql://([^:/@]+):([^@]*)@([^:/]+):([0-9]+)/([^?]+)(\?.*)?$'
  [[ ${url} =~ ${re} ]] || return 1
  DB_USER="$(urldecode "${BASH_REMATCH[1]}")"
  DB_PASS="$(urldecode "${BASH_REMATCH[2]}")"
  DB_HOST="${BASH_REMATCH[3]}"
  DB_PORT="${BASH_REMATCH[4]}"
  DB_NAME="${BASH_REMATCH[5]}"
}

# mysql_cnf <user> <password> <host> <port>: client option file (0600, tmpfs); prints its path.
mysql_cnf() {
  local cnf pass=$2
  cnf="$(secret_tmpfile)"
  pass=${pass//\\/\\\\}
  pass=${pass//\"/\\\"}
  {
    printf '[client]\nuser=%s\npassword="%s"\nhost=%s\nport=%s\n' "$1" "${pass}" "$3" "$4"
  } >"${cnf}"
  printf '%s' "${cnf}"
}

# mysql_tls <cnf> [args]: client that always verifies the server certificate and hostname.
mysql_tls() {
  local cnf=$1
  shift
  mysql --defaults-extra-file="${cnf}" --ssl-ca="${CA_FILE}" --ssl-verify-server-cert --batch --skip-column-names "$@"
}

# Validates a PEM bundle: only certificate blocks, each parseable by openssl.
validate_pem_bundle() {
  local file=$1 dir n=0 part
  dir="$(mktemp -d)"
  TMP_FILES+=("${dir}")
  awk -v dir="${dir}" '
    /-----BEGIN CERTIFICATE-----/ { n++; out = sprintf("%s/c%03d.pem", dir, n); inside = 1 }
    inside { print > out }
    !inside && NF { stray = 1 }
    /-----END CERTIFICATE-----/ { inside = 0 }
    END { exit stray }' "${file}" || return 1
  for part in "${dir}"/c*.pem; do
    [[ -e ${part} ]] || return 1
    openssl x509 -noout -in "${part}" || return 1
    n=$((n + 1))
  done
  ((n >= 1))
}
