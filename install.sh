#!/usr/bin/env bash
# Atico Market shop-builder installer.
#
# Usage:
#   bash install.sh                 (as a normal user) installs missing prerequisites,
#                                    starts a private PostgreSQL cluster and opens the wizard.
#   bash install.sh --prerequisites (as root) only installs Linux prerequisites.
#
# All services listen on 127.0.0.1 only. The wizard configures a domain/reverse
# proxy through nginx (using sudo) when the user enters one.
set -euo pipefail
umask 077
cd -- "$(dirname -- "$0")"

export DEBIAN_FRONTEND=noninteractive

log() { printf '\033[1;36m[atico]\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[atico]\033[0m %s\n' "$*" >&2; }
die() { printf '\033[1;31m[atico]\033[0m %s\n' "$*" >&2; exit 1; }

IS_ROOT=0
[[ ${EUID:-$(id -u)} -eq 0 ]] && IS_ROOT=1
if [[ $IS_ROOT -eq 0 ]] && ! command -v sudo >/dev/null 2>&1; then
  die "برای نصب پیش‌نیازها و تنظیم وب‌سرور به دسترسی sudo نیاز است. با کاربر root یا کاربر دارای sudo اجرا کن."
fi
as_root() { if [[ $IS_ROOT -eq 1 ]]; then "$@"; else sudo "$@"; fi; }
sudo_nopass() { if [[ $IS_ROOT -eq 1 ]]; then return 0; fi; sudo -n true 2>/dev/null; }

detect_pm() {
  local pm
  for pm in apt-get dnf yum zypper pacman; do
    if command -v "$pm" >/dev/null 2>&1; then echo "$pm"; return 0; fi
  done
  echo none
}

node_ok() {
  command -v node >/dev/null 2>&1 || return 1
  local major
  major="$(node -e 'process.stdout.write(process.versions.node.split(".")[0])' 2>/dev/null || echo 0)"
  [[ "$major" =~ ^[0-9]+$ ]] && (( major >= 20 ))
}

install_node() {
  local pm="$1"
  log "نصب Node.js 20+ ..."
  case "$pm" in
    apt-get)
      curl -fsSL https://deb.nodesource.com/setup_20.x -o /tmp/nodesource_setup.sh
      as_root bash /tmp/nodesource_setup.sh
      as_root apt-get install -y nodejs
      ;;
    dnf|yum)
      curl -fsSL https://rpm.nodesource.com/setup_20.x -o /tmp/nodesource_setup.sh
      as_root bash /tmp/nodesource_setup.sh
      as_root "$pm" install -y nodejs
      ;;
    zypper)
      as_root zypper --non-interactive install nodejs24 npm24 \
        || as_root zypper --non-interactive install nodejs22 npm22 \
        || as_root zypper --non-interactive install nodejs20 npm20
      ;;
    pacman)
      as_root pacman -S --noconfirm nodejs npm
      ;;
  esac
}

install_prerequisites() {
  local pm; pm="$(detect_pm)"
  [[ "$pm" != none ]] || die "مدیر بسته (apt-get / dnf / zypper / pacman) پیدا نشد؛ پیش‌نیازها را دستی نصب کن: Node.js 20+، npm، PostgreSQL، nginx، git، curl، build tools، Python 3"
  log "تشخیص سیستم‌عامل: مدیر بسته $pm — نصب پیش‌نیازها (ممکن است چند دقیقه طول بکشد)..."
  case "$pm" in
    apt-get)
      as_root apt-get update -y
      as_root apt-get install -y git curl ca-certificates build-essential python3 postgresql postgresql-client nginx
      node_ok || install_node apt-get
      as_root apt-get install -y certbot python3-certbot-nginx || true
      ;;
    dnf|yum)
      as_root "$pm" install -y git curl gcc-c++ make python3 postgresql-server postgresql nginx
      node_ok || install_node "$pm"
      as_root "$pm" install -y certbot python3-certbot-nginx || as_root "$pm" install -y certbot || true
      ;;
    zypper)
      as_root zypper --non-interactive --gpg-auto-import-keys refresh || true
      as_root zypper --non-interactive install git curl ca-certificates gcc-c++ make python3 postgresql-server postgresql nginx
      node_ok || install_node zypper
      as_root zypper --non-interactive install certbot python3-certbot-nginx || as_root zypper --non-interactive install certbot || true
      ;;
    pacman)
      as_root pacman -Sy --noconfirm git curl base-devel python postgresql nginx nodejs npm
      as_root pacman -S --noconfirm certbot certbot-nginx || true
      ;;
  esac
}

if [[ ${1:-} == --prerequisites ]]; then
  install_prerequisites
  log "پیش‌نیازها نصب شدند."
  exit 0
fi

if [[ $IS_ROOT -eq 1 ]]; then
  install_prerequisites
  log "پیش‌نیازها آماده شدند. حالا install.sh را با کاربر عادی (کاربری که فروشگاه را اجرا می‌کند) اجرا کن."
  exit 0
fi

refresh_pg_path() {
  if command -v pg_config >/dev/null 2>&1; then PATH="$(pg_config --bindir):$PATH"; fi
  local d
  for d in /usr/lib/postgresql/*/bin /usr/pgsql-*/bin /usr/local/pgsql/bin; do
    [[ -d "$d" ]] && PATH="$d:$PATH"
  done
  export PATH
}

# On some distros (openSUSE, Debian) nginx lives in /usr/sbin, which is not in a
# normal user's PATH. Add the admin dirs so nginx/certbot checks and the wizard
# engine can find them.
refresh_sbin_path() {
  local d
  for d in /usr/sbin /sbin /usr/local/sbin; do
    [[ -d "$d" ]] && case ":$PATH:" in *":$d:"*) ;; *) PATH="$PATH:$d" ;; esac
  done
  export PATH
}

nginx_ok() {
  command -v nginx >/dev/null 2>&1 && return 0
  [[ -x /usr/sbin/nginx || -x /sbin/nginx ]]
}

refresh_pg_path
refresh_sbin_path

missing_prereqs() {
  local missing=()
  node_ok || missing+=("node>=20")
  command -v npm >/dev/null || missing+=("npm")
  command -v initdb >/dev/null || missing+=("postgresql")
  command -v pg_ctl >/dev/null || missing+=("pg_ctl")
  command -v psql >/dev/null || missing+=("psql")
  command -v pg_dump >/dev/null || missing+=("pg_dump")
  command -v curl >/dev/null || missing+=("curl")
  command -v git >/dev/null || missing+=("git")
  nginx_ok || missing+=("nginx")
  echo "${missing[*]:-}"
}

missing="$(missing_prereqs)"
if [[ -n "$missing" ]]; then
  log "پیش‌نیازهای زیر پیدا نشدند: $missing"
  install_prerequisites
  refresh_pg_path
  refresh_sbin_path
  hash -r 2>/dev/null || true
  missing="$(missing_prereqs)"
  [[ -z "$missing" ]] || die "نصب خودکار پیش‌نیازها کامل نشد. موارد باقی‌مانده: $missing — لطفاً دستی نصب کن یا install.sh --prerequisites را با root اجرا کن."
fi

# Keep sudo credentials fresh while the wizard runs (needed for nginx/domain setup).
if [[ $IS_ROOT -eq 0 ]]; then
  if sudo_nopass; then
    :
  elif [[ -t 0 || -t 1 ]]; then
    log "برای تنظیم دامنه و وب‌سرور، رمز sudo را یک بار وارد کن:"
    if sudo -v; then
      ( while sleep 45; do sudo -n true 2>/dev/null || exit 0; done ) &
    else
      warn "دسترسی sudo تأیید نشد؛ حالت «دامنهٔ اختصاصی» در نصاب در دسترس نخواهد بود (حالت 127.0.0.1 کار می‌کند)."
    fi
  else
    warn "sudo بدون رمز در دسترس نیست؛ برای حالت دامنه نصاب را داخل ترمینال اجرا کن."
  fi
fi

node -e 'if (+process.versions.node.split(".")[0]<20) {console.error("Install Node.js 20+ first");process.exit(1)}'

state="${XDG_STATE_HOME:-$HOME/.local/state}/atico-market"
mkdir -p "$state"
export ATICO_PGPORT="${ATICO_PGPORT:-55432}"
[[ "$ATICO_PGPORT" =~ ^[0-9]+$ ]] || die "ATICO_PGPORT نامعتبر است"

if [[ ! -s "$state/postgres.password" ]]; then
  (set -o noclobber; node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))' > "$state/postgres.password")
fi
chmod 600 "$state/postgres.password"

if [[ ! -e "$state/db/PG_VERSION" ]]; then
  log "ساخت دیتابیس محلی PostgreSQL در $state/db ..."
  initdb -D "$state/db" -U postgres --encoding=UTF8 --locale=C --auth=scram-sha-256 --pwfile="$state/postgres.password" >/dev/null
fi
if ! pg_ctl -D "$state/db" status >/dev/null 2>&1; then
  log "راه‌اندازی PostgreSQL روی 127.0.0.1:$ATICO_PGPORT ..."
  pg_ctl -D "$state/db" -l "$state/postgres.log" -o "-h 127.0.0.1 -p $ATICO_PGPORT -k '$state'" -w start >/dev/null
fi

export ATICO_PG_ADMIN_PASSWORD
ATICO_PG_ADMIN_PASSWORD="$(< "$state/postgres.password")"

log "باز کردن نصاب گرافیکی..."
exec node deploy/installer/server.mjs
