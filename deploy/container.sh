#!/usr/bin/env bash
set -euo pipefail
umask 077

root="$XDG_DATA_HOME/atico-market/source"
state="$XDG_STATE_HOME/atico-market"
marker="$state/container-ready"

case "${1:-serve}" in
  remove)
    shift
    cd "$root"
    if [[ "${1:-}" != --plan ]]; then
      for config in /etc/nginx/conf.d/atico-market-*.conf; do
        if [[ -f "$config" ]]; then sudo -n nginx; break; fi
      done
    fi
    bash uninstall.sh "$@"
    if [[ "${1:-}" != --plan ]]; then
      [[ ! -e "$root" ]] || exit 1
      rm -f -- "$marker"
    fi
    exit 0
    ;;
  serve) ;;
  *) exit 2 ;;
esac

if [[ ! -d "$root" ]]; then
  mkdir -p -- "$(dirname "$root")"
  staging="$(mktemp -d "$(dirname "$root")/.source.XXXXXXXX")"
  cp -R /opt/atico/. "$staging/"
  mv -T -- "$staging" "$root"
elif [[ ! -e "$marker" && ! -e "$root/deploy/installer/state.json" ]]; then
  # Refresh the source overlay after a failed dependency install.
  cp -R /opt/atico/. "$root/"
fi
cd "$root"

wizard=""
shutdown() {
  trap - TERM INT
  if [[ -n "$wizard" ]]; then kill "$wizard" 2>/dev/null || true; fi
  bash deploy/stop-services.sh || true
  if [[ -f "$state/db/PG_VERSION" ]]; then
    /usr/lib/postgresql/15/bin/pg_ctl -D "$state/db" -m fast -w stop || true
  fi
  exit 0
}
trap shutdown TERM INT

if [[ -f "$marker" ]]; then
  for pid_file in deploy/run/*.pid; do
    if [[ -f "$pid_file" ]]; then rm -- "$pid_file"; fi
  done
  bash install.sh --prepare-web --local 3>/dev/null
  bash deploy/start-services.sh
  if [[ "${ATICO_DOCKER_PUBLIC:-}" == 1 ]]; then sudo -n nginx; fi
else
  args=(--local)
  if [[ "${ATICO_DOCKER_PUBLIC:-}" == 1 ]]; then args=(); fi
  bash install.sh "${args[@]}" &
  wizard=$!
  wait "$wizard"
  wizard=""
  [[ -f "$marker" ]] || exit 1
fi
# Tell the host launcher that startup or the install wizard has finished.
printf '[installer] ready\n'

last_renewal=0
while true; do
  sleep 15 &
  wait $!
  curl -fsS --max-time 10 http://127.0.0.1:9000/health >/dev/null || exit 1
  curl -fsS --max-time 10 http://127.0.0.1:8000/ir >/dev/null || exit 1
  curl -fsS --max-time 10 http://127.0.0.1:3001/atico-secure-2026/login >/dev/null || exit 1
  if [[ "${ATICO_DOCKER_PUBLIC:-}" == 1 && "${ATICO_HOST_NGINX:-}" != 1 ]] && (( SECONDS - last_renewal >= 43200 )); then
    sudo -n certbot renew --quiet --deploy-hook 'nginx -s reload' || true
    last_renewal=$SECONDS
  fi
done
