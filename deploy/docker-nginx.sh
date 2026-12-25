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
  local name host port route output
  local domain_pattern='^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'
  [[ "$id" =~ ^[a-f0-9]{24}$ && "$site" =~ $domain_pattern && ${#site} -le 253 &&
     ( -z "$panel" || ( "$panel" =~ $domain_pattern && ${#panel} -le 253 ) ) &&
     "$https" =~ ^[01]$ && "$email" =~ ^[^[:space:]@]+@[^[:space:]@]+$ &&
     "$http_port" =~ ^[0-9]{1,5}$ && "$proxy_port" =~ ^[0-9]{1,5}$ ]] || return 1
  local domains=("$site")
  if [[ -n "$panel" ]]; then domains+=("$panel"); fi

  if [[ -e "$config" ]]; then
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
  fi
  if output=$(docker_admin "$host_nginx_bin" -t 2>&1) &&
     [[ "$output" != *"conflicting server name"* ]] && nginx_host_reload; then
    :
  else
    printf '%s\n' "$output" >&2
    docker_admin unlink "$config"
    return 1
  fi
  if [[ "$https" == 1 ]]; then
    if ! nginx_host_tls_available; then
      nginx_host_can_install_tls &&
        docker_admin apt-get update &&
        docker_admin env DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends --no-remove certbot python3-certbot-nginx ||
        return 1
    fi
    local cert_args=()
    for name in "${domains[@]}"; do cert_args+=(-d "$name"); done
    docker_admin certbot --nginx "${cert_args[@]}" --non-interactive --agree-tos --redirect \
      --email "$email" --cert-name "atico-market-docker-$id" || return 1
  fi
  local scheme=http
  port="$http_port"
  if [[ "$https" == 1 ]]; then scheme=https; port=443; fi
  for name in storefront panel; do
    host="$site"; route=/ir
    if [[ "$name" == panel ]]; then host="${panel:-$site}"; route=/atico-secure-2026/login; fi
    curl -fsS --noproxy '*' --output /dev/null --max-time 12 --retry 4 --retry-all-errors \
      --resolve "$host:$port:127.0.0.1" "$scheme://$host:$port$route" || return 1
  done
}

nginx_host_watch() {
  local request result id
  local fields=()
  while sleep 2; do
    request=$("${compose[@]}" exec -T shop cat /home/node/shop/state/atico-market/host-nginx-request 2>/dev/null) || continue
    mapfile -t fields <<< "$request"
    [[ ${#fields[@]} == 5 && "${fields[0]}" =~ ^[a-f0-9]{24}$ ]] || continue
    id="${fields[0]}"
    if "${compose[@]}" exec -T shop test -f "/home/node/shop/state/atico-market/host-nginx-$id.result" 2>/dev/null; then continue; fi
    if nginx_host_publish "${fields[@]}"; then result=ok; else result=failed; fi
    printf '%s\n' "$result" | "${compose[@]}" exec -T shop sh -c 'cat > "$1.tmp" && mv -- "$1.tmp" "$1"' sh "/home/node/shop/state/atico-market/host-nginx-$id.result" || true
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
