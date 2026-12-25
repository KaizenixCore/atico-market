#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")"

die() { printf '[atico] %s\n' "$*" >&2; exit 1; }
action="${1:-install}"
if (( $# )); then shift; fi
case "$action" in
  install|remove) ;;
  *) die "روش اجرا: bash docker.sh install [--public] یا bash docker.sh remove [--plan | --cli]" ;;
esac
. deploy/docker-host.sh
. deploy/docker-nginx.sh
docker_connect "$action"
compose=("${docker_client[@]}" compose -f compose.yaml)
host_nginx=0
host_nginx_bin=$(command -v nginx || true)
if [[ -z "$host_nginx_bin" && -x /usr/sbin/nginx ]]; then host_nginx_bin=/usr/sbin/nginx; fi
if [[ "${1:-}" == --public ]]; then
  shift
  if [[ -n "$host_nginx_bin" ]] && nginx_host_binds_public_port; then
    host_nginx=1
    export ATICO_HOST_NGINX_HTTPS=0
    if nginx_host_tls_available || nginx_host_can_install_tls; then ATICO_HOST_NGINX_HTTPS=1; fi
    compose+=(-f compose.host-nginx.yaml)
    printf '%s\n' '[atico] Nginx موجود روی سرور ترافیک دامنه را به کانتینر منتقل می‌کند.'
  else
    compose+=(-f compose.public.yaml)
  fi
fi

show_wizard() {
  if [[ "${ATICO_NO_BROWSER:-}" == 1 || -n "${SSH_CONNECTION:-}" ]]; then
    cat
    return
  fi
  while IFS= read -r line; do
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
  install)
    (( $# == 0 )) || die "روش اجرا: bash docker.sh install [--public]"
    "${compose[@]}" up -d --build shop
    if [[ -n "${SSH_CONNECTION:-}" && "${ATICO_SSH_LAUNCHER:-}" != 1 ]]; then
      read -r _ _ ssh_address ssh_port <<< "$SSH_CONNECTION"
      ssh_target="${ATICO_TUNNEL_TARGET:-${USER:-root}@$ssh_address}"
      printf '%s\n' '[atico] برای باز کردن نصاب، این فرمان را در یک ترمینال جدا روی کامپیوتر خودت اجرا کن.'
      printf 'ssh -N -o ExitOnForwardFailure=yes -p %q -L 127.0.0.1:8787:127.0.0.1:8787 -L 127.0.0.1:8000:127.0.0.1:8000 -L 127.0.0.1:9000:127.0.0.1:9000 -L 127.0.0.1:3001:127.0.0.1:3001 %q\n' "$ssh_port" "$ssh_target"
    fi
    if (( host_nginx )); then
      nginx_host_watch &
      watcher_pid=$!
      trap 'kill "$watcher_pid" 2>/dev/null || true' EXIT
    fi
    "${compose[@]}" logs --follow --no-log-prefix shop | show_wizard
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
