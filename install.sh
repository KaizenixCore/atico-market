#!/usr/bin/env bash
# Start the web installer as the user who will run the shop.
set -euo pipefail
umask 077
cd -- "$(dirname -- "$0")"

log() { printf '[atico] %s\n' "$*"; }
warn() { log "$*" >&2; }
die() { warn "$*"; exit 1; }
has() { command -v "$1" >/dev/null 2>&1; }
as_root() {
  if (( EUID == 0 )); then "$@"
  elif has sudo; then
    if (( web_prepare )); then sudo -n "$@"; else sudo "$@"; fi
  else die "برای نصب بسته‌های سیستمی، از کاربر دارای sudo استفاده کن یا ابتدا bash install.sh --prerequisites را با root اجرا کن."
  fi
}

prerequisites=0
repair=0
web_prepare=0
local_only=0
for arg in "$@"; do
  case "$arg" in
    --prerequisites) prerequisites=1 ;;
    --repair-modules) repair=1 ;;
    --prepare-web) web_prepare=1 ;;
    --local) local_only=1 ;;
    --no-browser) export ATICO_NO_BROWSER=1 ;;
    --help|-h) log "bash install.sh [--local] [--no-browser] [--prerequisites] [--repair-modules]"; exit 0 ;;
    *) die "گزینهٔ ناشناخته: $arg" ;;
  esac
done

platform="$(uname -s)"
case "$platform" in
  Linux|Darwin) ;;
  *) die "این نصاب روی Linux و macOS اجرا می‌شود. در ویندوز از Ubuntu داخل WSL2 استفاده کن." ;;
esac
if (( EUID == 0 && ! prerequisites )); then
  die "فروشگاه را با کاربر عادی اجرا کن. برای نصب بسته‌ها با root از bash install.sh --prerequisites استفاده کن."
fi
[[ "$platform" != Darwin ]] || local_only=1

export PATH="$PATH:/usr/local/sbin:/usr/sbin:/sbin"
state="${XDG_STATE_HOME:-$HOME/.local/state}/atico-market"
pg_major=""
if [[ -f "$state/db/PG_VERSION" ]]; then pg_major="$(< "$state/db/PG_VERSION")"; fi
pm=""
for candidate in apt-get dnf yum zypper pacman brew; do
  if has "$candidate"; then pm="$candidate"; break; fi
done
if [[ "$platform" == Darwin ]]; then
  pm=""
  for brew_bin in /opt/homebrew/bin/brew /usr/local/bin/brew; do
    if [[ -x "$brew_bin" ]]; then export PATH="${brew_bin%/*}:$PATH"; break; fi
  done
  if has brew; then
    pm=brew
    brew_prefix="$(brew --prefix)"
    export PATH="$PATH:$brew_prefix/opt/node@22/bin"
  fi
fi

find_postgres() {
  local dir version tool pg_config_dir=""
  if has pg_config; then pg_config_dir="$(pg_config --bindir)"; fi
  local dirs=()
  if [[ "$pm" == brew ]]; then dirs+=("$brew_prefix"/opt/postgresql*/bin); fi
  IFS=: read -r -a path_dirs <<< "$PATH"
  dirs+=("${path_dirs[@]}" "$pg_config_dir" /usr/lib/postgresql/*/bin /usr/lib/postgresql*/bin /usr/pgsql-*/bin /usr/local/pgsql/bin)
  for dir in "${dirs[@]}"; do
    [[ -n "$dir" && -x "$dir/initdb" ]] || continue
    for tool in pg_ctl psql pg_dump; do [[ -x "$dir/$tool" ]] || continue 2; done
    version="$("$dir/initdb" --version)" || continue
    [[ "$version" =~ ([0-9]+)\.[0-9]+ ]] || continue
    (( BASH_REMATCH[1] >= 14 )) || continue
    [[ -z "$pg_major" || "${BASH_REMATCH[1]}" == "$pg_major" ]] || continue
    export PATH="$dir:$PATH"
    return 0
  done
  return 1
}

node_ok() {
  has node && node -e 'const [major, minor] = process.versions.node.split(".").map(Number); process.exit(major > 20 || (major === 20 && minor >= 9) ? 0 : 1)' 2>/dev/null
}

install_packages() {
  case "$pm" in
    apt-get) as_root apt-get install -y --no-install-recommends "$@" ;;
    dnf|yum) as_root "$pm" install -y "$@" ;;
    zypper) as_root zypper --non-interactive install "$@" ;;
    pacman) as_root pacman -S --needed --noconfirm "$@" ;;
    brew) brew install "$@" ;;
    *) return 1 ;;
  esac
}

refresh_packages() {
  if [[ "$pm" == apt-get && "${apt_ready:-0}" == 0 ]]; then
    as_root apt-get update
    apt_ready=1
  fi
}

if ! node_ok || ! has npm; then
  log "بررسی نصب Node.js و npm..."
  case "$pm" in
    apt-get|dnf|yum)
      if node_ok && ! has npm; then
        refresh_packages
        install_packages npm
      else
        if [[ "$pm" == apt-get ]]; then node_repo=deb; else node_repo=rpm; fi
        node_setup="$(mktemp)"
        trap 'rm -f -- "$node_setup"' EXIT
        has curl || { refresh_packages; install_packages curl ca-certificates; }
        curl -fsSL "https://$node_repo.nodesource.com/setup_22.x" -o "$node_setup"
        as_root bash < "$node_setup"
        rm -f -- "$node_setup"
        trap - EXIT
        install_packages nodejs
      fi
      ;;
    zypper)
      install_packages nodejs22 npm22 || install_packages nodejs24 npm24 || install_packages nodejs20 npm20 ;;
    pacman) install_packages nodejs npm ;;
    brew)
      install_packages node@22
      export PATH="$brew_prefix/opt/node@22/bin:$PATH" ;;
    *) die "Node.js 20.9 یا جدیدتر و npm را نصب کن." ;;
  esac
fi
hash -r
node_ok && has npm || die "Node.js 20.9+ و npm لازم‌اند. نسخه‌ای که در PATH قرار دارد را بررسی کن."
if (( repair )); then
  exec node deploy/installer/maintenance.mjs repair
fi

if (( ! prerequisites && ! web_prepare )); then
  export ATICO_WEB_SETUP=1 ATICO_WEB_LOCAL="$local_only" ATICO_SETUP_SUDO=0
  if [[ "$platform" == Linux ]] && has sudo && {
    (( ! local_only )) || ! find_postgres || ! has python3 || ! has make || ! has g++ || ! has curl
  }; then
    # Ask at most once in the launching terminal. Browser jobs always use sudo -n.
    if ! sudo -n true 2>/dev/null && [[ -t 0 ]]; then
      log "برای نصب بسته‌های سیستمی، دسترسی مدیر را یک‌بار در همین ترمینال تأیید کن:"
      sudo -v || warn "بدون تأیید، فقط وابستگی‌های نصب‌شده قابل استفاده‌اند."
    fi
    if sudo -n true 2>/dev/null; then ATICO_SETUP_SUDO=1; fi
  fi
  log "راه‌اندازی نصاب گرافیکی..."
  exec node deploy/installer/server.mjs
fi

if (( web_prepare )) && [[ "$(git config --local --bool --get atico.sparseBootstrap 2>/dev/null || true)" == true ]] &&
   [[ "$(git config --bool --get core.sparseCheckout || true)" == true ]]; then
  printf '[atico:phase] download\n'
  log "دریافت فایل‌های فروشگاه از GitHub..."
  GIT_TERMINAL_PROMPT=0 git -c http.lowSpeedLimit=1024 -c http.lowSpeedTime=90 sparse-checkout disable \
    || die "دریافت فایل‌های فروشگاه کامل نشد. اگر اتصال کند یا قطع شده، دوباره تلاش کن."
fi

printf '[atico:phase] system\n'
log "بررسی ابزارهای سیستم و PostgreSQL..."
packages=()
for program in git curl python3 make g++; do
  if has "$program"; then continue; fi
  # Apple's developer toolchain supplies make and g++.
  if [[ "$platform" == Darwin && "$program" != python3 ]]; then
    die "ابزار Xcode Command Line Tools لازم است. xcode-select --install را اجرا کن."
  fi
  case "$pm:$program" in
    apt-get:curl|zypper:curl) packages+=(curl ca-certificates) ;;
    apt-get:g++|apt-get:make) packages+=(build-essential) ;;
    dnf:g++|yum:g++|zypper:g++) packages+=(gcc-c++) ;;
    pacman:g++) packages+=(gcc) ;;
    pacman:python3|brew:python3) packages+=(python) ;;
    *) packages+=("$program") ;;
  esac
done

if ! find_postgres; then
  [[ -z "$pg_major" ]] || die "دیتابیس موجود به PostgreSQL $pg_major نیاز دارد. همان نسخه را نصب کن؛ داده‌ها در $state/db هستند."
  case "$pm" in
    apt-get) packages+=(postgresql postgresql-client) ;;
    dnf|yum|zypper) packages+=(postgresql-server postgresql) ;;
    pacman) packages+=(postgresql) ;;
    brew) packages+=(postgresql@17) ;;
    *) die "PostgreSQL 14+ با ابزارهای initdb، pg_ctl، psql و pg_dump لازم است. در macOS می‌توانی از Homebrew استفاده کنی." ;;
  esac
fi
if [[ -n "${packages[*]:-}" ]]; then
  if (( web_prepare )) && [[ "$platform" == Linux ]] && ! sudo -n true 2>/dev/null; then
    die "برای نصب بسته‌های ${packages[*]} دسترسی مدیر لازم است. نصاب را با کاربر دارای sudo اجرا کن و درخواست دسترسی را در ترمینال تأیید کن."
  fi
  log "نصب بسته‌های موردنیاز: ${packages[*]}"
  refresh_packages
  install_packages "${packages[@]}" || die "نصب بسته‌ها کامل نشد. خروجی مدیر بسته را بررسی کن."
fi

hash -r
find_postgres || die "ابزارهای PostgreSQL کامل نیستند."

certbot_nginx_ok() {
  has certbot || return 1
  local dirs result=1
  dirs="$(mktemp -d)"
  if certbot plugins --config-dir "$dirs/config" --logs-dir "$dirs/log" --work-dir "$dirs/work" 2>/dev/null | grep -E '^\* nginx' >/dev/null; then result=0; fi
  rm -rf -- "$dirs"
  return "$result"
}

if (( ! local_only )) && { (( EUID == 0 )) || has sudo; }; then
  if ! has nginx || ! certbot_nginx_ok; then
    log "بررسی بسته‌های دامنه و HTTPS..."
    refresh_packages
    if ! has nginx; then install_packages nginx || warn "nginx نصب نشد؛ نصب محلی در دسترس است."; fi
    if ! certbot_nginx_ok; then
      case "$pm" in
        apt-get|dnf|yum|zypper) install_packages certbot python3-certbot-nginx || warn "افزونهٔ HTTPS در مخزن بسته‌ها در دسترس نیست." ;;
        pacman) install_packages certbot certbot-nginx || warn "افزونهٔ HTTPS نصب نشد." ;;
      esac
    fi
  fi
fi
if (( prerequisites )); then log "پیش‌نیازهای نصب محلی آماده‌اند."; exit 0; fi

export ATICO_DOMAIN_ENABLED=0
if (( ! local_only )) && has sudo && has nginx && sudo -n true 2>/dev/null; then
  ATICO_DOMAIN_ENABLED=1
fi

mkdir -p "$state"
export ATICO_PGPORT="${ATICO_PGPORT:-55432}"
[[ "$ATICO_PGPORT" =~ ^[1-9][0-9]{0,4}$ ]] && (( ATICO_PGPORT >= 1024 && ATICO_PGPORT <= 65535 )) || die "ATICO_PGPORT نامعتبر است"

if [[ -s "$state/db/postmaster.pid" ]] && pg_ctl -D "$state/db" status >/dev/null 2>&1; then
  ATICO_PGPORT="$(sed -n '4p' "$state/db/postmaster.pid")"
  log "استفاده از PostgreSQL موجود روی پورت $ATICO_PGPORT"
fi
if [[ ! -s "$state/postgres.password" ]]; then
  [[ ! -e "$state/db/PG_VERSION" ]] || die "فایل رمز دیتابیس موجود پیدا نشد: $state/postgres.password"
  (set -o noclobber; node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))' > "$state/postgres.password")
fi
chmod 600 "$state/postgres.password"
if [[ ! -f "$state/db/PG_VERSION" ]]; then
  log "ساخت PostgreSQL اختصاصی در $state/db"
  initdb -D "$state/db" -U postgres --encoding=UTF8 --locale=C --auth=scram-sha-256 --pwfile="$state/postgres.password" >/dev/null
fi
if ! pg_ctl -D "$state/db" status >/dev/null 2>&1; then
  log "راه‌اندازی PostgreSQL روی 127.0.0.1:$ATICO_PGPORT"
  pg_ctl -D "$state/db" -l "$state/postgres.log" -o "-h 127.0.0.1 -p $ATICO_PGPORT -c unix_socket_directories=''" -w start >/dev/null 3>&- \
    || die "PostgreSQL بالا نیامد. پورت $ATICO_PGPORT و گزارش $state/postgres.log را بررسی کن."
fi

export ATICO_PG_ADMIN_PASSWORD
ATICO_PG_ADMIN_PASSWORD="$(< "$state/postgres.password")"
PGCONNECT_TIMEOUT=5 PGPASSWORD="$ATICO_PG_ADMIN_PASSWORD" psql -X -w -h 127.0.0.1 -p "$ATICO_PGPORT" -U postgres -d postgres -tAc 'SELECT 1' >/dev/null \
  || die "اتصال به PostgreSQL نصاب برقرار نشد. پورت و فایل رمز دیتابیس را بررسی کن."

log "وابستگی‌های سیستم و اتصال PostgreSQL آماده‌اند."
node -e 'const { PATH, ATICO_PGPORT, ATICO_PG_ADMIN_PASSWORD, ATICO_DOMAIN_ENABLED } = process.env
process.stdout.write(JSON.stringify({ PATH, ATICO_PGPORT, ATICO_PG_ADMIN_PASSWORD, ATICO_DOMAIN_ENABLED }))' >&3
