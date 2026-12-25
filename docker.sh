#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")"

die() { printf '[atico] %s\n' "$*" >&2; exit 1; }
action="${1:-install}"
if (( $# )); then shift; fi
case "$action" in
  install|remove|watch-domain) ;;
  *) die "روش اجرا: bash docker.sh install [--public] یا bash docker.sh remove [--plan | --cli]" ;;
esac
. deploy/docker-host.sh
. deploy/docker-nginx.sh
docker_connect "$action"
compose=("${docker_client[@]}" compose -f compose.yaml)
host_nginx=0
host_nginx_bin=$(command -v nginx || true)
if [[ -z "$host_nginx_bin" && -x /usr/sbin/nginx ]]; then host_nginx_bin=/usr/sbin/nginx; fi
# Keys are opt-in, zone-scoped credentials supplied by the server owner.
# Secret-manager files support unattended installs without putting keys in Git.
if [[ "${1:-}" == --public || "${1:-}" == --repair-domain ]]; then
  for key_name in ATICO_CF_API_TOKEN ATICO_ARVAN_API_KEY; do
    file_var="${key_name}_FILE"
    if [[ -z "${!key_name:-}" && -n "${!file_var:-}" ]]; then
      [[ -r "${!file_var}" ]] || die "پروندهٔ کلید DNS تعیین‌شده قابل خواندن نیست."
      printf -v "$key_name" '%s' "$(<"${!file_var}")"
      export "$key_name"
    fi
  done
fi
if [[ "${1:-}" == --public ]]; then
  shift
  if [[ -z "${ATICO_ORIGIN_IP:-}" && -n "${SSH_CONNECTION:-}" ]]; then
    read -r _ _ ATICO_ORIGIN_IP _ <<< "$SSH_CONNECTION"
    export ATICO_ORIGIN_IP
  fi
  if [[ -z "${ATICO_ORIGIN_IP:-}" ]] && command -v ip >/dev/null; then
    ATICO_ORIGIN_IP=$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<NF;i++) if($i=="src"){print $(i+1);exit}}') || true
    export ATICO_ORIGIN_IP
  fi
  public_install=1
  if [[ -n "$host_nginx_bin" ]] && nginx_host_binds_public_port; then
    host_nginx=1
    export ATICO_HOST_NGINX_HTTPS=0
    if nginx_host_tls_available || nginx_host_can_install_tls; then ATICO_HOST_NGINX_HTTPS=1; fi
    compose+=(-f compose.host-nginx.yaml)
    if [[ -d /run/systemd/system ]]; then
      if (( EUID == 0 )); then
        systemctl enable nginx >/dev/null 2>&1 || true
      elif command -v sudo >/dev/null && sudo -n true 2>/dev/null; then
        sudo -n systemctl enable nginx >/dev/null 2>&1 || true
      fi
    fi
    printf '%s\n' '[atico] Nginx موجود روی سرور ترافیک دامنه را به کانتینر منتقل می‌کند.'
  else
    compose+=(-f compose.public.yaml)
  fi
fi

show_wizard() {
  if [[ -n "${SSH_CONNECTION:-}" && "$action" == install && "${ATICO_SSH_LAUNCHER:-}" != 1 ]]; then
    local ssh_address ssh_port ssh_target
    read -r _ _ ssh_address ssh_port <<< "$SSH_CONNECTION"
    ssh_target="${ATICO_TUNNEL_TARGET:-$(id -un)@$ssh_address}"
    while IFS= read -r line; do
      case "$line" in
        "[installer] wizard at "*)
          printf '%s\n' '[atico] نصاب روی سرور آماده است. این نشست را باز بگذار.' \
            '[atico] برای اتصال و باز شدن مرورگر، این فرمان را در ترمینال کامپیوتر خودت اجرا کن:'
          printf 'installer=$(curl -fsSL https://raw.githubusercontent.com/KaizenixCore/atico-market/main/bootstrap.sh) && bash -c "$installer" -- --connect %q %q\n' "$ssh_target" "$ssh_port"
          ;;
        "[installer] ready")
          printf '%s\n' '[atico] نصب کامل شد. فروشگاه و پنل در حال اجرا هستند.'
          return 0
          ;;
        "[installer] ترمینال را باز نگه دار."*) ;;
        *) printf '%s\n' "$line" ;;
      esac
    done
    return
  fi
  if [[ "${ATICO_NO_BROWSER:-}" == 1 || -n "${SSH_CONNECTION:-}" ]]; then
    cat
    return
  fi
  while IFS= read -r line; do
    if [[ "$line" == "[installer] ready" ]]; then
      printf '%s\n' '[atico] نصب کامل شد. فروشگاه و پنل در حال اجرا هستند.'
      return 0
    fi
    printf '%s\n' "$line"
    if [[ "$line" =~ ^\[installer\]\ wizard\ at\ http://127\.0\.0\.1:8787/\#([a-f0-9]{64})$ ]]; then
      url="${line#\[installer\] wizard at }"
      case "$OSTYPE" in
        darwin*) open "$url" >/dev/null 2>&1 || true ;;
        msys*|cygwin*) powershell.exe -NoProfile -Command "Start-Process '$url'" >/dev/null 2>&1 || true ;;
        *)
          if [[ -n "${WSL_DISTRO_NAME:-}" ]]; then
            wslview "$url" >/dev/null 2>&1 ||
              powershell.exe -NoProfile -Command "Start-Process '$url'" >/dev/null 2>&1 || true
          elif [[ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]]; then
            xdg-open "$url" >/dev/null 2>&1 || gio open "$url" >/dev/null 2>&1 || true
          fi ;;
      esac
    fi
  done
}

case "$action" in
  watch-domain)
    [[ $# == 1 && "$1" =~ ^[0-9a-f]{12,64}$ ]] || die "شناسهٔ کانتینر معتبر نیست."
    nginx_host_watch "$1"
    ;;
  install)
    if [[ "${1:-}" == --repair-domain && $# == 1 ]]; then
      command -v flock >/dev/null || die "ابزار flock لازم است."
      exec 9>>.git/atico-domain.lock
      flock -n 9 || die "فرایند دیگری در حال انتشار دامنه است."
      nginx_host_repair
      exit
    fi
    (( $# == 0 )) || die "روش اجرا: bash docker.sh install [--public]"
    existing=$("${compose[@]}" ps -q shop 2>/dev/null || true)
    if [[ -n "$existing" ]]; then
      if "${docker_client[@]}" exec "$existing" test -f /home/node/shop/state/atico-market/container-ready 2>/dev/null; then
        printf '%s\n' '[atico] فروشگاه از قبل نصب شده و در حال اجراست.' \
          '[atico] برای دیدن دوبارهٔ صفحهٔ گرافیکی نصب، فرمان --reinstall --public را اجرا کن.'
        exit 0
      fi
      printf '%s\n' '[atico] نصاب همین حالا روی سرور فعال است. برای اتصال از فرمان --connect استفاده کن.'
      "${docker_client[@]}" logs "$existing" 2>&1 |
        awk '/^\[installer\] wizard at / { last=$0 } END { if (last) print last }' | show_wizard || true
      exit 0
    fi
    since=$(date -u +%Y-%m-%dT%H:%M:%SZ)
    "${compose[@]}" up -d --build shop
    if [[ "${public_install:-0}" == 1 && -n "${ATICO_CF_API_TOKEN:-}${ATICO_ARVAN_API_KEY:-}" ]]; then
      # Feed only the installer via stdin and private tmpfs. Docker inspect,
      # image layers, Compose YAML and the store environment contain no keys.
      printf '%s\n%s\n' "${ATICO_CF_API_TOKEN:-}" "${ATICO_ARVAN_API_KEY:-}" |
        "${compose[@]}" exec -T shop sh -ec '
          if test -f "$XDG_DATA_HOME/atico-market/source/deploy/installer/state.json"; then cat >/dev/null; exit; fi
          umask 077
          file=$(mktemp /dev/shm/atico-dns.XXXXXXXX)
          trap "rm -f -- $file" EXIT
          cat >"$file"
          mv -f -- "$file" /dev/shm/atico-installer-dns
        '
    fi
    if (( host_nginx )); then
      cid=$("${compose[@]}" ps -q shop)
      [[ "$cid" =~ ^[0-9a-f]{12,64}$ ]] || die "شناسهٔ کانتینر نصب پیدا نشد."
      unit="atico-market-domain-${cid:0:12}"
      if (( EUID == 0 )) && [[ -d /run/systemd/system ]] && command -v systemd-run >/dev/null &&
         [[ "$(realpath "$PWD")" == /root/* ]]; then
        if ! systemctl is-active --quiet "$unit"; then
          systemd-run --quiet --collect --unit="$unit" --property=RuntimeMaxSec=24h \
            --setenv="ATICO_HTTP_PORT=${ATICO_HTTP_PORT:-80}" --setenv="ATICO_PROXY_PORT=${ATICO_PROXY_PORT:-18080}" \
            /bin/bash "$PWD/docker.sh" watch-domain "$cid" || die "راه‌اندازی سرویس انتشار دامنه ناموفق بود."
        fi
      else
        nginx_host_watch "$cid" &
        watcher_pid=$!
        trap 'kill "$watcher_pid" 2>/dev/null || true' EXIT
      fi
    fi
    "${compose[@]}" logs --follow --since "$since" --no-log-prefix shop | show_wizard || true
    ;;
  remove)
    case "${1:-}" in
      --plan) exec "${compose[@]}" run --rm --no-deps shop remove "$@" ;;
      ''|--cli) ;;
      *) die "روش اجرا: bash docker.sh remove [--plan | --cli]" ;;
    esac
    plan=$("${compose[@]}" run --rm --no-deps -T shop remove --plan)
    printf '%s\n' "$plan"
    if [[ "${1:-}" == --cli ]]; then
      expected=$(awk -F '"' '$2 == "confirmation" { print $4 }' <<< "$plan")
      [[ -n "$expected" ]] || die "عبارت تأیید پاک‌سازی پیدا نشد."
      if (( $# == 1 )); then
        [[ -t 0 ]] || die "برای اجرای غیرتعاملی از --confirm استفاده کن."
        read -r -p "برای حذف دائمی «$expected» را وارد کن: " confirmation
      elif (( $# == 3 )) && [[ "$2" == --confirm ]]; then
        confirmation="$3"
      else
        die "روش اجرا: bash docker.sh remove --cli [--confirm PHRASE]"
      fi
      [[ "$confirmation" == "$expected" ]] || die "عبارت تأیید درست نیست."
      "${compose[@]}" stop shop
      "${compose[@]}" run --rm --no-deps -T shop remove --cli --confirm "$confirmation"
    else
      "${compose[@]}" stop shop
      "${compose[@]}" run --rm --no-deps --service-ports shop remove | show_wizard
    fi
    nginx_id=$(awk -F '"' '$2 == "hostNginxId" { print $4 }' <<< "$plan")
    if [[ -n "$nginx_id" ]]; then
      [[ -n "$host_nginx_bin" ]] && nginx_host_remove "$nginx_id" ||
        die "پاک‌سازی تنظیمات Nginx میزبان کامل نشد. شناسهٔ نصب: $nginx_id"
    fi
    "${compose[@]}" down --volumes --rmi local
    ;;
  *) die "روش اجرا: bash docker.sh install [--public] یا bash docker.sh remove [--plan | --cli]" ;;
esac
