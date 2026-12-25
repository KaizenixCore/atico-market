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

docker_start_desktop() {
  case "$OSTYPE" in
    darwin*) open -a Docker >/dev/null 2>&1 || return 1 ;;
    msys*|cygwin*|linux*)
      [[ "$OSTYPE" != linux* || -n "${WSL_DISTRO_NAME:-}" ]] || return 1
      powershell.exe -NoProfile -Command '
        $app = Join-Path $env:ProgramFiles "Docker\Docker\Docker Desktop.exe"
        if (!(Test-Path -LiteralPath $app)) { exit 1 }
        Start-Process -FilePath $app
      ' >/dev/null 2>&1 || return 1 ;;
    *) return 1 ;;
  esac
  printf '%s\n' '[atico] منتظر راه‌اندازی Docker Desktop...'
}

docker_install_packages() {
  local need_engine="$1" package engine compose buildx
  shift
  local ID="" VERSION_ID=""
  [[ -r /etc/os-release ]] && . /etc/os-release
  case "$ID" in
    ubuntu) engine=docker.io; compose=docker-compose-v2; buildx=docker-buildx ;;
    debian) engine=docker.io; compose=docker-compose; buildx=docker-buildx ;;
    fedora) engine=moby-engine; compose=docker-compose; buildx=docker-buildx ;;
    arch|manjaro) engine=docker; compose=docker-compose; buildx=docker-buildx ;;
    opensuse-*) engine=docker; compose=docker-compose; buildx=docker-buildx ;;
    *) die "توزیع $ID مسیر نصب خودکار بسته‌های Docker ندارد. Docker Engine را با Compose v2 و Buildx فعال کن." ;;
  esac

  # Match the plugins to an existing Docker CE installation when that provider is configured.
  if (( ! need_engine )); then
    if { command -v dpkg-query >/dev/null && [[ "$(dpkg-query -W -f='${db:Status-Status}' docker-ce-cli 2>/dev/null || true)" == installed ]]; } ||
       { command -v rpm >/dev/null && rpm -q docker-ce-cli >/dev/null 2>&1; }; then
      compose=docker-compose-plugin
      buildx=docker-buildx-plugin
    fi
  fi
  local packages=()
  if (( need_engine )); then
    packages=("$engine" "$compose" "$buildx")
  else
    for package in "$@"; do
      case "$package" in
        compose) packages+=("$compose") ;;
        buildx) packages+=("$buildx") ;;
      esac
    done
  fi

  printf '[atico] نصب پیش‌نیازهای Docker روی %s %s: %s\n' "$ID" "$VERSION_ID" "${packages[*]}"
  case "$ID" in
    ubuntu|debian)
      docker_admin apt-get update || die "به‌روزرسانی فهرست بسته‌ها کامل نشد."
      if [[ "$ID" == ubuntu ]]; then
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
              fi ;;
          esac
        done
      fi
      docker_admin env DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends --no-remove "${packages[@]}" ||
        die "نصب بسته‌های Docker کامل نشد. خروجی apt را بررسی کن."
      ;;
    fedora) docker_admin dnf install -y "${packages[@]}" || die "نصب بسته‌های Docker از Fedora کامل نشد." ;;
    arch|manjaro) docker_admin pacman -S --needed --noconfirm "${packages[@]}" || die "نصب بسته‌های Docker از مخزن سیستم کامل نشد." ;;
    opensuse-*) docker_admin zypper --non-interactive install "${packages[@]}" || die "نصب بسته‌های Docker از مخزن openSUSE کامل نشد." ;;
  esac
}

docker_connect() {
  local action="$1" engine="" attempt
  docker_client=(docker)
  if ! command -v docker >/dev/null && [[ "$action" == install ]] && docker_local_context; then
    docker_install_packages 1
  fi

  engine="$("${docker_client[@]}" info --format '{{.OSType}}' 2>/dev/null)" || engine=""
  if [[ -z "$engine" && "$action" == install ]] && docker_start_desktop; then
    for (( attempt=0; attempt<60; attempt++ )); do
      if engine="$("${docker_client[@]}" info --format '{{.OSType}}' 2>/dev/null)"; then break; fi
      sleep 2
    done
  fi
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
        die "برای راه‌اندازی خودکار سرویس Docker، سیستم را با systemd اجرا کن."
      fi
      for (( attempt=0; attempt<15; attempt++ )); do
        if engine="$("${docker_client[@]}" info --format '{{.OSType}}' 2>/dev/null)"; then break; fi
        sleep 1
      done
    fi
  fi
  command -v docker >/dev/null || die "فرمان Docker در دسترس نیست. روی Windows یا macOS ابتدا Docker Desktop را نصب کن و در WSL دسترسی Docker را فعال کن."
  [[ -n "$engine" ]] || die "Docker پاسخ نداد. سرویس و دسترسی به Docker را بررسی کن."
  [[ "$engine" == linux ]] || die "Docker باید در حالت کانتینرهای Linux باشد."
  # Make sure the Docker daemon starts again after a server reboot.
  if [[ "$action" == install && -d /run/systemd/system ]]; then
    if (( EUID == 0 )); then
      systemctl enable docker >/dev/null 2>&1 || true
    elif sudo -n true 2>/dev/null; then
      sudo -n systemctl enable docker >/dev/null 2>&1 || true
    fi
  fi

  local missing=()
  if ! "${docker_client[@]}" compose version >/dev/null 2>&1; then missing+=(compose); fi
  if [[ "$action" == install ]] && ! "${docker_client[@]}" buildx version >/dev/null 2>&1; then missing+=(buildx); fi
  if [[ -n "${missing[*]:-}" ]]; then
    [[ "$action" == install ]] && docker_local_context || die "افزونهٔ Docker Compose v2 و ابزار ساخت Buildx را برای Docker فعلی فعال کن."
    docker_install_packages 0 "${missing[@]}"
    "${docker_client[@]}" compose version >/dev/null 2>&1 || die "Docker Compose v2 بعد از نصب قابل اجرا نیست."
    "${docker_client[@]}" buildx version >/dev/null 2>&1 || die "Buildx بعد از نصب قابل اجرا نیست."
  fi
}
