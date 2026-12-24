#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")"

die() { printf '[atico] %s\n' "$*" >&2; exit 1; }
action="${1:-install}"
if (( $# )); then shift; fi
compose=(docker compose -f compose.yaml)
if [[ "${1:-}" == --public ]]; then compose+=(-f compose.public.yaml); shift; fi

command -v docker >/dev/null || die "برای نصب کانتینری ابتدا Docker Engine یا Docker Desktop را نصب کن."
docker compose version >/dev/null 2>&1 || die "افزونهٔ Docker Compose v2 لازم است."
docker info >/dev/null 2>&1 || die "Docker در دسترس نیست. سرویس Docker را اجرا کن و دسترسی همین کاربر را بررسی کن."
[[ "$(docker info --format '{{.OSType}}')" == linux ]] || die "Docker باید در حالت کانتینرهای Linux باشد."

show_wizard() {
  if [[ "${ATICO_NO_BROWSER:-}" == 1 || -n "${SSH_CONNECTION:-}" ]]; then
    cat
    return
  fi
  while IFS= read -r line; do
    printf '%s\n' "$line"
    if [[ "$line" == '[installer] wizard at http://127.0.0.1:8787/#'* ]]; then
      url="${line#\[installer\] wizard at }"
      if [[ "$(uname -s)" == Darwin ]]; then open "$url" >/dev/null 2>&1 || true
      elif [[ -n "${WSL_DISTRO_NAME:-}" ]] && command -v wslview >/dev/null; then wslview "$url" >/dev/null 2>&1 || true
      elif [[ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]] && command -v xdg-open >/dev/null; then xdg-open "$url" >/dev/null 2>&1 || true
      fi
    fi
  done
}

case "$action" in
  install)
    (( $# == 0 )) || die "روش اجرا: bash docker.sh install [--public]"
    "${compose[@]}" up -d --build shop
    if [[ -n "${SSH_CONNECTION:-}" ]]; then
      printf '%s\n' '[atico] برای نصاب و پیش‌نمایش، پورت‌های 8787، 8000، 9000 و 3001 را از طریق SSH منتقل کن.'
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
    "${compose[@]}" down --volumes --rmi local
    ;;
  *) die "روش اجرا: bash docker.sh install [--public] یا bash docker.sh remove [--plan | --cli]" ;;
esac
