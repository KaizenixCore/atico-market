#!/usr/bin/env bash
# Host Nginx integration. Sourced by docker.sh.

nginx_host_binds_public_port() {
  local listeners
  command -v ss >/dev/null || return 1
  listeners=$(docker_admin ss -H -ltnp "sport = :${ATICO_HTTP_PORT:-80} or sport = :${ATICO_HTTPS_PORT:-443}") || return 1
  [[ "$listeners" == *'"nginx"'* ]]
}

nginx_host_reload() {
  docker_admin "$host_nginx_bin" -s reload
}

nginx_host_tls_available() {
  local plugins
  command -v certbot >/dev/null || return 1
  plugins=$(docker_admin certbot plugins 2>/dev/null) || return 1
  [[ "$plugins" == *'* nginx'* ]]
}

nginx_host_can_install_tls() {
  local ID=""
  [[ -r /etc/os-release ]] && . /etc/os-release
  [[ "$ID" == ubuntu || "$ID" == debian ]]
}

nginx_host_publish() {
  local id="$1" site="$2" panel="$3" https="$4" email="$5"
  local http_port="${ATICO_HTTP_PORT:-80}" proxy_port="${ATICO_PROXY_PORT:-18080}"
  local config="/etc/nginx/conf.d/atico-market-docker-$id.conf"
  local name output created=0
  local domain_pattern='^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'
  [[ "$id" =~ ^[a-f0-9]{24}$ && "$site" =~ $domain_pattern && ${#site} -le 253 &&
     ( -z "$panel" || ( "$panel" =~ $domain_pattern && ${#panel} -le 253 ) ) &&
     "$https" =~ ^[01]$ && ( -z "$email" || "$email" =~ ^[^[:space:]@]+@[^[:space:]@]+$ ) &&
     "$http_port" =~ ^[0-9]{1,5}$ && "$proxy_port" =~ ^[0-9]{1,5}$ ]] || return 1
  local domains=("$site")
  if [[ -n "$panel" ]]; then domains+=("$panel"); fi

  python3 deploy/domain-dns.py "${6:-watch}" "${domains[@]}" || return 1

  if [[ -e "$config" || -L "$config" ]]; then
    [[ -f "$config" && ! -L "$config" && "$(head -n 1 "$config")" == "# Atico Market Docker host proxy: $id" ]] || return 1
  else
    {
      printf '# Atico Market Docker host proxy: %s\n' "$id"
      for name in "${domains[@]}"; do
        cat <<CONFIG
server {
    listen $http_port;
    listen [::]:$http_port;
    server_name $name;
    client_max_body_size 100m;
    absolute_redirect off;
    location / {
        proxy_pass http://127.0.0.1:$proxy_port;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-Host \$host;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
CONFIG
      done
    } | docker_admin /bin/sh -c 'umask 022; set -C; cat > "$1"' atico-host-nginx "$config" || return 1
    created=1
  fi
  if output=$(docker_admin "$host_nginx_bin" -t 2>&1) &&
     [[ "$output" != *"conflicting server name"* ]] && nginx_host_reload; then
    :
  else
    printf '%s\n' "$output" >&2
    if (( created )); then docker_admin unlink "$config"; fi
    return 1
  fi
  if [[ "$https" == 1 ]]; then
    if ! nginx_host_tls_available; then
      nginx_host_can_install_tls &&
        docker_admin apt-get update &&
        docker_admin env DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends --no-remove certbot python3-certbot-nginx ||
        return 1
    fi
    local cert_args=(--register-unsafely-without-email)
    if [[ -n "$email" ]]; then cert_args=(--email "$email"); fi
    for name in "${domains[@]}"; do cert_args+=(-d "$name"); done
    docker_admin certbot --nginx "${cert_args[@]}" --non-interactive --agree-tos --redirect \
      --keep-until-expiring --cert-name "atico-market-docker-$id" || return 1
  fi
  nginx_host_probe "$site" "$panel" "$https"
}

nginx_host_probe() {
  local site="$1" panel="$2" https="$3" scheme=http port="${ATICO_HTTP_PORT:-80}"
  local host route asset origin page
  if [[ "$https" == 1 ]]; then scheme=https; port=443; fi
  for route in /ir /atico-secure-2026/login; do
    host="$site"
    if [[ "$route" != /ir ]]; then host="${panel:-$site}"; fi
    local url="$scheme://$host:$port$route"
    # Reload is asynchronous. A fresh TCP connection can still reach the old
    # default vhost and get HTTP 200 before the new workers are accepting.
    local attempt
    asset=""
    for ((attempt=0; attempt<60; attempt++)); do
      if origin=$(curl -fsS --noproxy '*' --max-time 6 --resolve "$host:$port:127.0.0.1" "$url"); then
        asset=$(grep -om1 -E '/(_next/static/[^" ]+|atico-secure-2026/assets/[^" ]+)\.js' <<< "$origin" | head -1) || true
        [[ -z "$asset" ]] || break
      fi
      sleep 2
    done
    if [[ -z "$asset" ]]; then printf 'پاسخ مبدا برای %s متعلق به فروشگاه نیست.\n' "$url" >&2; return 1; fi
    page=$(curl -fsSL --noproxy '*' --proto-redir '=https' --max-redirs 4 --max-time 18 --retry 2 "$url") || return 1
    if [[ "$page" != *"$asset"* ]]; then printf 'پاسخ عمومی %s با نسخهٔ روی مبدا هم‌خوان نیست.\n' "$url" >&2; return 1; fi
  done
}

nginx_host_watch() {
  local cid="$1" request result id output
  local fields=()
  local run=("${docker_client[@]}" exec -i "$cid")
  while sleep 2; do
    [[ "$("${docker_client[@]}" inspect -f '{{.State.Running}}' "$cid" 2>/dev/null)" == true ]] || return 0
    if "${run[@]}" test -f /home/node/shop/state/atico-market/container-ready; then return 0; fi
    request=$("${run[@]}" cat /home/node/shop/state/atico-market/host-nginx-request 2>/dev/null) || continue
    mapfile -t fields <<< "$request"
    [[ ${#fields[@]} == 5 && "${fields[0]}" =~ ^[a-f0-9]{24}$ ]] || continue
    id="${fields[0]}"
    (
      flock -n 9 || exit 0
      local base="/home/node/shop/state/atico-market/host-nginx-$id"
      if "${run[@]}" test -f "$base.result"; then exit 0; fi
      "${run[@]}" touch "$base.working" || exit 1
      if output=$(nginx_host_publish "${fields[@]}" 2>&1); then result=ok
      else result=$(printf 'failed\n%s' "$(tail -c 2400 <<< "$output")"); fi
      printf '%s\n' "$output" >&2
      printf '%s\n' "$result" | "${run[@]}" sh -ec 'cat > "$1.tmp" && mv -- "$1.tmp" "$1"' sh "$base.result"
    ) 9>>.git/atico-domain.lock || return 1
  done
}

nginx_host_remove() {
  local id="$1"
  [[ "$id" =~ ^[a-f0-9]{24}$ ]] || return 1
  local config="/etc/nginx/conf.d/atico-market-docker-$id.conf"
  local backup="$config.atico-removing"
  if [[ -f "$config" && ! -L "$config" && "$(head -n 1 "$config")" == "# Atico Market Docker host proxy: $id" ]]; then
    [[ ! -e "$backup" && ! -L "$backup" ]] || return 1
    docker_admin mv -n -- "$config" "$backup" || return 1
    if docker_admin "$host_nginx_bin" -t && nginx_host_reload; then
      docker_admin unlink "$backup" || return 1
    else
      docker_admin mv -- "$backup" "$config"
      return 1
    fi
  elif [[ -e "$config" || -L "$config" ]]; then
    return 1
  fi
  if docker_admin test -f "/etc/letsencrypt/renewal/atico-market-docker-$id.conf"; then
    docker_admin certbot delete --non-interactive --cert-name "atico-market-docker-$id"
  fi
}

nginx_host_repair() {
  local data binding site panel scheme=http pending=0
  local fields=()
  # Read the actual published port, including deployments with a custom mapping.
  binding=$("${compose[@]}" port shop 80) || die "کانتینر نصب فعلی باید در حال اجرا باشد."
  [[ "$binding" =~ ^127\.0\.0\.1:([0-9]+)$ ]] || die "پراکسی محلی کانتینر پیدا نشد."
  local ATICO_PROXY_PORT="${BASH_REMATCH[1]}"
  local exec_shop=("${compose[@]}" exec -T shop)
  if "${exec_shop[@]}" test -f /home/node/shop/state/atico-market/host-nginx-request; then
    die "درخواست فعال دامنه هنوز در حال پردازش است. پس از پایان آن بازیابی را اجرا کن."
  fi
  data=$("${exec_shop[@]}" node --input-type=module - describe < deploy/domain-recovery.mjs) ||
    die "بازیابی به نصب موجود با تنظیمات دامنه نیاز دارد."
  mapfile -t fields <<< "$data"
  [[ ${#fields[@]} == 4 ]] || die "مشخصات دامنهٔ ذخیره‌شده خوانده نشد."
  site="${fields[1]}"
  panel="${fields[2]}"
  [[ "${fields[3]}" == 0 ]] || scheme=https
  if ! "${exec_shop[@]}" test -f /home/node/shop/state/atico-market/container-ready; then pending=1; fi
  if (( pending )); then
    # A previous reboot may have stopped the three services after a failed install.
    "${exec_shop[@]}" bash -ec '
      cd "$XDG_DATA_HOME/atico-market/source"
      test -s "$XDG_STATE_HOME/atico-market/db/PG_VERSION"
      bash install.sh --prepare-web --local 3>/dev/null
      bash deploy/start-services.sh
      if ! curl --noproxy "*" -fsS -o /dev/null -H "Host: $1" http://127.0.0.1/health; then
        sudo -n nginx -t && sudo -n nginx
      fi' -- "$site"
  fi
  "${exec_shop[@]}" node --input-type=module - assets < deploy/domain-recovery.mjs
  nginx_host_publish "${fields[@]}" "" repair || die "انتشار دامنه کامل نشد. پس از رفع خطای بالا همین فرمان را تکرار کن."
  if (( pending )); then
    "${exec_shop[@]}" node --input-type=module - complete < deploy/domain-recovery.mjs
    "${compose[@]}" restart shop
    nginx_host_probe "$site" "$panel" "${fields[3]}" || die "سرویس‌ها پس از راه‌اندازی دوباره هنوز پاسخ تأییدشده ندادند."
  fi
  printf 'ویترین: %s://%s/ir\nپنل: %s://%s/atico-secure-2026/login\n' "$scheme" "$site" "$scheme" "${panel:-$site}"
}
