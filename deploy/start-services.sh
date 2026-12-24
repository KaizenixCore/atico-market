#!/usr/bin/env bash
# Atico Market — start all services in the background (nohup + pid files).
#
# Usage: deploy/start-services.sh [--dev]
#   default : production mode (requires a prior build; installer does it)
#   --dev   : development servers (same setup as the local working copy)
#
# Ports come from deploy/runtime.conf (written by the installer) or defaults:
#   BACKEND_PORT=9000  STOREFRONT_PORT=8000  ADMIN_PORT=3001
# All services listen on 127.0.0.1 only. Use a reverse proxy (nginx/caddy)
# or SSH tunnel for remote access.
set -euo pipefail
umask 077

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
MODE="production"
[ "${1:-}" = "--dev" ] && MODE="dev"

# shellcheck disable=SC1091
[ -f "$SCRIPT_DIR/runtime.conf" ] && . "$SCRIPT_DIR/runtime.conf"
: "${BACKEND_PORT:=9000}" "${STOREFRONT_PORT:=8000}" "${ADMIN_PORT:=3001}"
service_host=127.0.0.1
if [[ "${ATICO_DOCKER:-}" == 1 ]]; then service_host=0.0.0.0; fi
RUN_DIR="$SCRIPT_DIR/run"
LOG_DIR="$SCRIPT_DIR/logs"
mkdir -p "$RUN_DIR" "$LOG_DIR"

is_running() {
  local pidfile="$RUN_DIR/$1.pid"
  [ -f "$pidfile" ] || return 1
  local pid; pid="$(cat "$pidfile" 2>/dev/null || true)"
  [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null
}

start_one() {
  local name="$1"; shift
  if is_running "$name"; then
    echo "[$name] already running (pid $(cat "$RUN_DIR/$name.pid"))"
    return 0
  fi
  (
    cd "$1" || exit 1
    shift
    if command -v setsid >/dev/null; then set -- setsid "$@"; fi
    nohup "$@" >> "$LOG_DIR/$name.log" 2>&1 < /dev/null &
    echo $! > "$RUN_DIR/$name.pid"
  )
  echo "[$name] started (pid $(cat "$RUN_DIR/$name.pid")) -> $LOG_DIR/$name.log"
}

wait_http() {
  local name="$1" url="$2" tries="${3:-90}"
  for _ in $(seq 1 "$tries"); do
    if curl -fsS -o /dev/null --max-time 3 "$url" 2>/dev/null; then
      echo "[$name] ready: $url"
      return 0
    fi
    sleep 2
  done
  echo "[$name] NOT ready after $((tries*2))s: $url (see $LOG_DIR/$name.log)" >&2
  return 1
}

echo "== Atico start ($MODE) in $ROOT =="

if [ "$MODE" = "dev" ]; then
  start_one backend "$ROOT/apps/backend" npx medusa develop -H "$service_host" -p "$BACKEND_PORT"
else
  start_one backend "$ROOT/apps/backend/.medusa/server" env NODE_ENV=production "$ROOT/node_modules/.bin/medusa" start -H "$service_host" -p "$BACKEND_PORT"
fi
wait_http backend "http://127.0.0.1:$BACKEND_PORT/health" 90
if [[ ${1:-} == --backend-only ]]; then exit 0; fi

if [ "$MODE" = "dev" ]; then
  start_one storefront "$ROOT/apps/storefront" npx next dev -H "$service_host" -p "$STOREFRONT_PORT"
  start_one admin "$ROOT/apps/admin" npx vite --host "$service_host" --port "$ADMIN_PORT" --strictPort
else
  start_one storefront "$ROOT/apps/storefront" npx next start -H "$service_host" -p "$STOREFRONT_PORT"
  start_one admin "$ROOT" node deploy/serve-admin.mjs --host "$service_host" --port "$ADMIN_PORT" --dist apps/admin/dist
fi
wait_http storefront "http://127.0.0.1:$STOREFRONT_PORT/ir" 120
wait_http admin "http://127.0.0.1:$ADMIN_PORT/atico-secure-2026/login" 60

echo
echo "Storefront : http://127.0.0.1:$STOREFRONT_PORT/ir"
echo "Admin      : http://127.0.0.1:$ADMIN_PORT/atico-secure-2026/login"
echo "Backend API: http://127.0.0.1:$BACKEND_PORT"
