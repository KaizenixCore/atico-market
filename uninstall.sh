#!/usr/bin/env bash
# Launch the loopback removal wizard, or remove after an explicit CLI confirmation.
set -euo pipefail
umask 077
here="$(cd -- "$(dirname -- "$0")" && pwd)"
export PATH="$PATH:/usr/local/sbin:/usr/sbin:/sbin"
for bin in /opt/homebrew/opt/node@22/bin /usr/local/opt/node@22/bin; do
  if [[ -d "$bin" ]]; then export PATH="$PATH:$bin"; fi
done
(( EUID != 0 )) || { echo "پاک‌سازی را با همان کاربر عادی اجرا کن که فروشگاه را نصب کرده است." >&2; exit 1; }
command -v node >/dev/null || { echo "برای اجرای پاک‌کننده Node.js 20+ لازم است." >&2; exit 1; }
mode=web
target=""
confirmation=""
while (( $# )); do
  case "$1" in
    --cli) mode=cli ;;
    --plan) mode=plan ;;
    --dir) shift; target="${1:?مسیر نصب لازم است}" ;;
    --confirm) shift; confirmation="${1:?عبارت تأیید لازم است}" ;;
    --no-browser) export ATICO_NO_BROWSER=1 ;;
    --help|-h) echo 'bash uninstall.sh [--dir PATH] [--plan | --cli [--confirm PHRASE]] [--no-browser]'; exit 0 ;;
    *) echo "گزینهٔ ناشناخته: $1" >&2; exit 1 ;;
  esac
  shift
done
if [[ "$mode" != web ]]; then
  exec node "$here/deploy/installer/maintenance.mjs" "$mode" "$target" "$confirmation"
fi
node "$here/deploy/installer/maintenance.mjs" authorize "$target" >/dev/null
export ATICO_REMOVE_MODE=1 ATICO_REMOVE_DIR="$target"
exec node "$here/deploy/installer/server.mjs"
