#!/usr/bin/env bash
# Docker Compose host prerequisites. Sourced by docker.sh.

docker_admin() {
  if (( EUID == 0 )); then "$@"
  elif command -v sudo >/dev/null; then sudo -- "$@"
  else die "برای آماده‌سازی Docker، اسکریپت را با root یا کاربر دارای sudo اجرا کن."
  fi
}

docker_local_context() {
  [[ "$OSTYPE" == linux* && -z "${DOCKER_HOST:-}${DOCKER_CONTEXT:-}${WSL_DISTRO_NAME:-}" ]] || return 1
  ! command -v docker >/dev/null || [[ "$(docker context show)" == default ]]
}

docker_install_packages() {
  local need_engine="$1" package
  shift
  local packages=("$@")
  local ID="" VERSION_ID=""
  [[ -r /etc/os-release ]] && . /etc/os-release
  [[ "$ID" == ubuntu ]] ||
    die "نصب خودکار بسته‌های Docker برای Ubuntu در دسترس است. در این سیستم Docker Engine یا Docker Desktop را با Compose v2 و Buildx فعال کن."

  if (( need_engine )); then
    packages=(docker.io docker-compose-v2 docker-buildx)
  elif [[ "$(dpkg-query -W -f='${db:Status-Status}' docker-ce-cli 2>/dev/null || true)" == installed ]]; then
    for package in "${!packages[@]}"; do
      case "${packages[$package]}" in
        docker-compose-v2) packages[$package]=docker-compose-plugin ;;
        docker-buildx) packages[$package]=docker-buildx-plugin ;;
      esac
    done
  fi

  printf '[atico] نصب پیش‌نیازهای Docker روی Ubuntu %s: %s\n' "$VERSION_ID" "${packages[*]}"
  docker_admin apt-get update || die "به‌روزرسانی فهرست بسته‌های Ubuntu کامل نشد."
  for package in "${packages[@]}"; do
    case "$package" in
      docker.io|docker-compose-v2|docker-buildx)
        if ! apt-cache show "$package" >/dev/null 2>&1; then
          printf '%s\n' '[atico] فعال کردن مخزن Universe برای بسته‌های Docker...'
          if ! command -v add-apt-repository >/dev/null; then
            docker_admin env DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends --no-remove software-properties-common ||
              die "ابزار فعال‌سازی مخزن Universe نصب نشد."
          fi
          docker_admin add-apt-repository --yes universe || die "فعال‌سازی مخزن Universe ناموفق بود."
          break
        fi
        ;;
    esac
  done
  docker_admin env DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends --no-remove "${packages[@]}" ||
    die "نصب بسته‌های Docker کامل نشد. خروجی apt را بررسی کن."
}

docker_connect() {
  local action="$1" engine="" attempt
  docker_client=(docker)
  if ! command -v docker >/dev/null; then
    [[ "$action" == install ]] && docker_local_context || die "فرمان Docker در دسترس نیست."
    docker_install_packages 1
  fi

  engine="$("${docker_client[@]}" info --format '{{.OSType}}' 2>/dev/null)" || engine=""
  if [[ -z "$engine" ]] && docker_local_context; then
    # Use elevated access to the default local daemon without changing group membership.
    if (( EUID != 0 )) && command -v sudo >/dev/null; then
      docker_client=(sudo -H -- docker --context default)
      engine="$("${docker_client[@]}" info --format '{{.OSType}}')" || engine=""
    fi
    if [[ -z "$engine" && "$action" == install ]]; then
      printf '%s\n' '[atico] راه‌اندازی سرویس محلی Docker...'
      if [[ -d /run/systemd/system ]]; then
        docker_admin systemctl enable --now docker || die "سرویس Docker بالا نیامد. گزارش systemctl status docker را بررسی کن."
      elif [[ -x /etc/init.d/docker ]]; then
        docker_admin service docker start || die "سرویس Docker بالا نیامد."
      else
        die "برای راه‌اندازی خودکار سرویس Docker، Ubuntu را با systemd اجرا کن."
      fi
      for (( attempt=0; attempt<15; attempt++ )); do
        if engine="$("${docker_client[@]}" info --format '{{.OSType}}' 2>/dev/null)"; then break; fi
        sleep 1
      done
    fi
  fi
  [[ -n "$engine" ]] || die "Docker پاسخ نداد. سرویس و دسترسی به Docker را بررسی کن."
  [[ "$engine" == linux ]] || die "Docker باید در حالت کانتینرهای Linux باشد."

  local missing=()
  if ! "${docker_client[@]}" compose version >/dev/null 2>&1; then missing+=(docker-compose-v2); fi
  if [[ "$action" == install ]] && ! "${docker_client[@]}" buildx version >/dev/null 2>&1; then missing+=(docker-buildx); fi
  if [[ -n "${missing[*]:-}" ]]; then
    [[ "$action" == install ]] && docker_local_context || die "افزونهٔ Docker Compose v2 و ابزار ساخت Buildx را برای Docker فعلی فعال کن."
    docker_install_packages 0 "${missing[@]}"
    "${docker_client[@]}" compose version >/dev/null 2>&1 || die "Docker Compose v2 بعد از نصب قابل اجرا نیست."
    "${docker_client[@]}" buildx version >/dev/null 2>&1 || die "Buildx بعد از نصب قابل اجرا نیست."
  fi
}
