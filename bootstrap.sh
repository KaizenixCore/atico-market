#!/usr/bin/env bash
set -euo pipefail
umask 077

die() { printf '[atico] %s\n' "$*" >&2; exit 1; }

open_local_browser() {
  local url="$1"
  [[ "${ATICO_NO_BROWSER:-}" != 1 ]] || return 0
  case "${OSTYPE:-}" in
    darwin*) open "$url" >/dev/null 2>&1 && return ;;
    msys*|cygwin*)
      powershell.exe -NoProfile -Command "Start-Process '$url'" >/dev/null 2>&1 && return ;;
    *)
      if [[ -n "${WSL_DISTRO_NAME:-}" ]]; then
        if command -v wslview >/dev/null && wslview "$url" >/dev/null 2>&1; then return; fi
        if powershell.exe -NoProfile -Command "Start-Process '$url'" >/dev/null 2>&1; then return; fi
      elif [[ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]]; then
        if xdg-open "$url" >/dev/null 2>&1 || gio open "$url" >/dev/null 2>&1; then return; fi
      fi ;;
  esac
  printf '%s\n' '[atico] لینک کامل بالا را در مرورگر همین کامپیوتر باز کن.'
}

wizard_port() {
  local port=8787
  while (: <"/dev/tcp/127.0.0.1/$port") 2>/dev/null; do
    (( ++port <= 8887 )) || die "پورت محلی آزاد برای تونل پیدا نشد."
  done
  printf '%s\n' "$port"
}

show_forwarded_wizard() {
  local port="$1" line url token attempt opened=""
  while IFS= read -r line; do
    line="${line%$'\r'}"
    if [[ "$line" =~ ^\[installer\]\ wizard\ at\ http://127\.0\.0\.1:8787/\#([a-f0-9]{64})$ ]]; then
      token="${BASH_REMATCH[1]}"
      [[ "$token" != "$opened" ]] || continue
      url="http://127.0.0.1:$port"
      for (( attempt=0; attempt<5; attempt++ )); do
        if curl --noproxy '*' -fsS --max-time 3 -o /dev/null -H "X-Atico-Session: $token" "$url/api/info"; then
          printf '[atico] %s/#%s\n' "$url" "$token"
          printf '%s\n' '[atico] تا پایان کار با نصاب، این ترمینال را باز نگه دار.'
          opened="$token"
          open_local_browser "$url/#$token"
          break
        fi
        sleep 1
      done
      if (( attempt == 5 )); then printf '%s\n' '[atico] تونل برقرار شد ولی نصاب به درخواست ورود پاسخ معتبر نداد. گزارش کانتینر را در سرور بررسی کن.' >&2; fi
    else
      printf '%s\n' "$line"
    fi
  done
}

# The token comes from the current container over the same authenticated SSH
# connection as the tunnel. Older tokens in Docker's log may have expired.
connect_wizard() {
  local server="${1:-}" ssh_port="${2:-22}" port
  [[ $# -ge 1 && $# -le 2 && "$server" =~ ^([a-zA-Z0-9_][a-zA-Z0-9_.-]*@)?[a-zA-Z0-9][a-zA-Z0-9_.:-]*$ &&
     "$ssh_port" =~ ^[0-9]{1,5}$ ]] && (( 10#$ssh_port >= 1 && 10#$ssh_port <= 65535 )) ||
    die "روش اجرا: --connect USER@SERVER [SSH_PORT]"
  [[ -z "${SSH_CONNECTION:-}${SSH_TTY:-}" ]] || die "این فرمان اتصال را در ترمینال کامپیوتری اجرا کن که مرورگر روی آن است."
  port=$(wizard_port)

  local remote
  remote=$(cat <<'REMOTE'
    set -e
    id=$(docker ps -q --filter label=com.docker.compose.project=atico-market --filter label=com.docker.compose.service=shop --filter label=com.docker.compose.oneoff=False)
    if [ -z "$id" ]; then echo "[atico] کانتینر فعال فروشگاه پیدا نشد." >&2; exit 1; fi
    url=$(docker logs "$id" 2>&1 | awk '/^\[installer\] wizard at / {url=$4} END {print url}')
    if [ -z "$url" ]; then echo "[atico] نصاب هنوز لینک ورود صادر نکرده است." >&2; exit 1; fi
    if ! curl --noproxy '*' -fsS --max-time 5 -o /dev/null -H "X-Atico-Session: ${url##*#}" http://127.0.0.1:8787/api/info; then
      echo "[atico] نصاب روی خود سرور پاسخ نمی‌دهد یا نشست آن پایان یافته است." >&2
      exit 1
    fi
    printf "[installer] wizard at %s\n" "$url"
    exec cat >/dev/null
REMOTE
  )
  ssh -tt -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o ServerAliveCountMax=3 \
    -p "$ssh_port" -L "127.0.0.1:$port:127.0.0.1:8787" -- "$server" "$remote" |
    show_forwarded_wizard "$port"
}

bootstrap_ssh() {
  local server="${1:-}" port preview_port
  [[ "$server" =~ ^([a-zA-Z0-9_][a-zA-Z0-9_.-]*@)?[a-zA-Z0-9][a-zA-Z0-9_.:-]*$ ]] ||
    die "نشانی SSH را وارد کن. نمونه: --ssh root@server"
  shift
  [[ $# == 0 || ( $# == 1 && "$1" == --public ) ]] ||
    die "روش اجرا: --ssh USER@SERVER [--public]"
  if [[ -n "${SSH_CONNECTION:-}${SSH_TTY:-}" ]]; then
    local server_address
    read -r _ _ server_address _ <<< "${SSH_CONNECTION:-}"
    [[ "${server##*@}" == "$server_address" ]] ||
      die "برای نصب روی همین سرور از --docker استفاده کن. برای SSH به سرور دیگر، --ssh را روی کامپیوتر خودت اجرا کن."
    export ATICO_TUNNEL_TARGET="$server"
    bootstrap_user --docker "$@"
    return
  fi
  command -v ssh >/dev/null || die "برای اتصال به سرور، OpenSSH Client لازم است."

  local remote='installer=$(curl -fsSL https://raw.githubusercontent.com/KaizenixCore/atico-market/main/bootstrap.sh) && ATICO_SSH_LAUNCHER=1 bash -c "$installer" -- --docker'
  if [[ "${1:-}" == --public ]]; then remote+=' --public'; fi
  port=$(wizard_port)
  local forwards=(-L "127.0.0.1:$port:127.0.0.1:8787")
  for preview_port in 8000 9000 3001; do
    if (: <"/dev/tcp/127.0.0.1/$preview_port") 2>/dev/null; then
      printf '[atico] پورت محلی %s اشغال است؛ پیش‌نمایش این سرویس از تونل در دسترس نیست.\n' "$preview_port" >&2
    else
      forwards+=(-L "127.0.0.1:$preview_port:127.0.0.1:$preview_port")
    fi
  done
  ssh -t -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o ServerAliveCountMax=3 \
    "${forwards[@]}" -- "$server" "$remote" | show_forwarded_wizard "$port"
}

bootstrap_user() {
  docker=0
  if [[ "${1:-}" == --docker ]]; then
    docker=1
    shift
  fi
  repo=https://github.com/KaizenixCore/atico-market.git
  target="${ATICO_SOURCE_DIR:-${XDG_DATA_HOME:-$HOME/.local/share}/atico-market/source}"
  if ! command -v git >/dev/null; then
    [[ "$(uname -s)" == Linux ]] || die "ابتدا ابزارهای خط فرمان macOS را با xcode-select --install نصب کن."
    admin=()
    if (( EUID != 0 )); then
      command -v sudo >/dev/null || die "ابتدا Git را با دسترسی مدیر سرور نصب کن."
      admin=(sudo)
    fi
    if command -v apt-get >/dev/null; then "${admin[@]}" apt-get update && "${admin[@]}" apt-get install -y git
    elif command -v dnf >/dev/null; then "${admin[@]}" dnf install -y git
    elif command -v yum >/dev/null; then "${admin[@]}" yum install -y git
    elif command -v zypper >/dev/null; then "${admin[@]}" zypper --non-interactive install git
    elif command -v pacman >/dev/null; then "${admin[@]}" pacman -S --needed --noconfirm git
    else die "ابتدا Git را با مدیر بستهٔ سیستم نصب کن."
    fi
  fi

  if [[ -d "$target/.git" ]]; then
    [[ "$(git -C "$target" remote get-url origin)" == "$repo" && "$(git -C "$target" branch --show-current)" == main ]] \
      || die "مسیر $target باید کلون شاخهٔ main آتیکو مارکت باشد."
    [[ -z "$(git -C "$target" status --porcelain --untracked-files=no)" ]] \
      || die "در $target تغییر محلی وجود دارد. برای حفظ تغییرات، به‌روزرسانی متوقف شد."
    git -C "$target" merge-base --is-ancestor HEAD origin/main \
      || die "در $target کامیت محلی وجود دارد. به‌روزرسانی خودکار متوقف شد."
    git -C "$target" pull --ff-only origin main
  elif [[ -e "$target" || -L "$target" ]]; then
    die "مسیر $target از قبل وجود دارد. با ATICO_SOURCE_DIR یک مسیر تازه تعیین کن."
  else
    mkdir -p -- "$(dirname -- "$target")"
    git_version="$(git version)"
    if (( ! docker )) && [[ "$git_version" =~ ([0-9]+)\.([0-9]+) ]] && (( BASH_REMATCH[1] > 2 || (BASH_REMATCH[1] == 2 && BASH_REMATCH[2] >= 25) )); then
      git clone --depth 1 --filter=blob:none --sparse --branch main "$repo" "$target"
      git -C "$target" config --local atico.sparseBootstrap true
    else
      git clone --depth 1 --branch main "$repo" "$target"
    fi
  fi
  if [[ "$(git -C "$target" config --local --bool --get atico.sparseBootstrap || true)" == true ]] &&
     [[ "$(git -C "$target" config --bool --get core.sparseCheckout || true)" == true ]]; then
    if (( docker )); then
      git -C "$target" sparse-checkout disable
    else
      # Git 2.34 treats `set --cone` as a path. Configure the mode via init.
      if ! git -C "$target" sparse-checkout init --cone ||
         ! git -C "$target" sparse-checkout set deploy/installer ||
         [[ ! -r "$target/install.sh" || ! -r "$target/deploy/installer/server.mjs" ]]; then
        printf '%s\n' '[atico] دریافت کامل فایل‌های فروشگاه برای بازیابی نصاب...' >&2
        GIT_TERMINAL_PROMPT=0 git -C "$target" -c http.lowSpeedLimit=1024 -c http.lowSpeedTime=90 sparse-checkout disable \
          || die "بازیابی کلون کامل نشد. اتصال به GitHub را بررسی کن و دوباره اجرا کن."
      fi
    fi
  fi
  if (( docker )); then exec bash "$target/docker.sh" install "$@"; fi
  [[ -r "$target/install.sh" && -r "$target/deploy/installer/server.mjs" ]] \
    || die "فایل‌های راه‌اندازی نصاب در $target ناقص هستند. خروجی Git را بررسی کن."
  exec bash "$target/install.sh" "$@"
}

uninstall_all() {
  local assume_yes=0 dry_run=0
  while (( $# )); do
    case "$1" in
      --yes|-y) assume_yes=1 ;;
      --dry-run|--plan) dry_run=1 ;;
      -h|--help) printf '%s\n' 'روش اجرا: --uninstall [--yes] [--dry-run]'; return 0 ;;
      *) die "گزینهٔ ناشناخته در حذف: $1" ;;
    esac
    shift
  done
  if [[ "$(uname -s)" != Linux* ]]; then
    die "حذف خودکار فقط روی لینوکس پشتیبانی می‌شود. روی macOS از uninstall.sh داخل پوشهٔ فروشگاه استفاده کن."
  fi
  local -a admin=()
  if (( EUID != 0 )); then
    command -v sudo >/dev/null || die "برای حذف کامل به دسترسی root یا sudo نیاز است."
    admin=(sudo)
  fi
  priv() { if (( EUID == 0 )); then "$@"; else "${admin[@]}" "$@"; fi; }

  local docker_ok=0
  local -a docker_bin=()
  if command -v docker >/dev/null 2>&1; then
    if (( EUID == 0 )); then docker_bin=(docker); else docker_bin=(sudo docker); fi
    if "${docker_bin[@]}" info >/dev/null 2>&1; then docker_ok=1; fi
  fi

  local -a sources=() seen_dirs=() containers=() volumes=() networks=() images=()
  local -a nginx_confs=() certs=() units=() direct_dirs=()
  local repo_url="https://github.com/KaizenixCore/atico-market.git"
  add_source() {
    local candidate="${1:-}" resolved
    [[ -n "$candidate" && -d "$candidate" ]] || return 0
    resolved=$(cd -- "$candidate" 2>/dev/null && pwd -P) || return 0
    local item
    for item in ${seen_dirs[@]+"${seen_dirs[@]}"}; do
      [[ "$item" != "$resolved" ]] || return 0
    done
    seen_dirs+=("$resolved")
    local remote=""
    if [[ -d "$resolved/.git" ]]; then
      remote=$(git -C "$resolved" remote get-url origin 2>/dev/null || true)
    fi
    if [[ "$remote" == *"KaizenixCore/atico-market"* ]] ||
       { [[ -f "$resolved/deploy/installer/server.mjs" && -f "$resolved/compose.yaml" && -f "$resolved/docker.sh" ]]; }; then
      sources+=("$resolved")
    fi
  }
  add_source "${ATICO_SOURCE_DIR:-}"
  add_source "${XDG_DATA_HOME:-$HOME/.local/share}/atico-market/source"
  if [[ "$HOME" != /root ]]; then add_source "/root/.local/share/atico-market/source"; fi

  if (( docker_ok )); then
    mapfile -t containers < <({
      "${docker_bin[@]}" ps -aq --filter label=com.docker.compose.project=atico-market 2>/dev/null || true
      "${docker_bin[@]}" ps -aq --filter name=atico-market 2>/dev/null || true
    } | awk 'NF' | sort -u)
    mapfile -t volumes < <({
      "${docker_bin[@]}" volume ls -q --filter label=com.docker.compose.project=atico-market 2>/dev/null || true
      local known
      for known in atico-market_shop atico-market_nginx atico-market_certificates; do
        "${docker_bin[@]}" volume inspect "$known" --format '{{.Name}}' 2>/dev/null || true
      done
    } | awk 'NF' | sort -u)
    mapfile -t networks < <({
      "${docker_bin[@]}" network ls --format '{{.Id}}' --filter label=com.docker.compose.project=atico-market 2>/dev/null || true
      "${docker_bin[@]}" network inspect atico-market_default --format '{{.Id}}' 2>/dev/null || true
    } | awk 'NF' | sort -u)
    mapfile -t images < <("${docker_bin[@]}" images --format '{{.Repository}}:{{.Tag}}' 2>/dev/null |
      awk '/^atico-market/ && $0 != "<none>:<none>"' | sort -u)
  fi

  local nginx_bin=""
  nginx_bin=$(command -v nginx 2>/dev/null || true)
  if [[ -z "$nginx_bin" ]]; then
    local candidate
    for candidate in /usr/sbin/nginx /sbin/nginx /usr/local/sbin/nginx; do
      if [[ -x "$candidate" ]]; then nginx_bin="$candidate"; break; fi
    done
  fi
  if priv test -d /etc/nginx/conf.d; then
    local conf first
    while IFS= read -r conf; do
      [[ -n "$conf" ]] || continue
      first=$(priv head -n 1 -- "$conf" 2>/dev/null || true)
      case "$first" in
        '# Atico Market Docker host proxy:'*|'# Managed by Atico Market installer'*) nginx_confs+=("$conf") ;;
      esac
    done < <(priv find /etc/nginx/conf.d -maxdepth 1 -type f \
      \( -name 'atico-market-docker-*.conf' -o -name 'atico-market-*.conf' \) 2>/dev/null | sort)
  fi
  if priv test -d /etc/letsencrypt/renewal; then
    local renewal cert_name
    while IFS= read -r renewal; do
      [[ -n "$renewal" ]] || continue
      cert_name=$(basename -- "$renewal" .conf)
      case "$cert_name" in
        atico-market-*) certs+=("$cert_name") ;;
      esac
    done < <(priv find /etc/letsencrypt/renewal -maxdepth 1 -type f -name 'atico-market*.conf' 2>/dev/null | sort)
  fi
  if command -v systemctl >/dev/null 2>&1 && [[ -d /run/systemd/system ]]; then
    mapfile -t units < <(priv systemctl list-units --all --plain --no-legend -- 'atico-market-domain-*' 2>/dev/null |
      awk '{print $1}' | sed 's/\.service$//' | awk 'NF' | sort -u || true)
  fi

  local dir
  if [[ ${#containers[@]} -eq 0 && ${#volumes[@]} -eq 0 ]]; then
    for dir in ${sources[@]+"${sources[@]}"}; do
      if [[ -f "$dir/deploy/installer/state.json" ]]; then direct_dirs+=("$dir"); fi
    done
  fi

  local total=$(( ${#containers[@]} + ${#volumes[@]} + ${#networks[@]} + ${#images[@]} + ${#nginx_confs[@]} + ${#certs[@]} + ${#units[@]} + ${#sources[@]} ))
  if (( total == 0 )); then
    printf '%s\n' '[atico] فروشگاهی برای حذف پیدا نشد.'
    return 0
  fi

  printf '%s\n' '[atico] این منابع برای حذف پیدا شدند:'
  if (( ${#containers[@]} )); then printf '  کانتینر (%s): %s\n' "${#containers[@]}" "${containers[*]}"; fi
  if (( ${#volumes[@]} )); then printf '  حجم داده (%s): %s\n' "${#volumes[@]}" "${volumes[*]}"; fi
  if (( ${#networks[@]} )); then printf '  شبکهٔ داکر (%s): %s\n' "${#networks[@]}" "${networks[*]}"; fi
  if (( ${#images[@]} )); then printf '  تصویر داکر (%s): %s\n' "${#images[@]}" "${images[*]}"; fi
  if (( ${#units[@]} )); then printf '  سرویس انتشار دامنه (%s): %s\n' "${#units[@]}" "${units[*]}"; fi
  if (( ${#nginx_confs[@]} )); then printf '  تنظیم Nginx (%s): %s\n' "${#nginx_confs[@]}" "${nginx_confs[*]}"; fi
  if (( ${#certs[@]} )); then printf '  گواهی HTTPS (%s): %s\n' "${#certs[@]}" "${certs[*]}"; fi
  if (( ${#sources[@]} )); then printf '  پوشهٔ نصب (%s): %s\n' "${#sources[@]}" "${sources[*]}"; fi
  printf '%s\n' '  رکوردهای DNS دست نمی‌خورند.'
  if (( dry_run )); then return 0; fi
  if (( ! assume_yes )); then
    [[ -t 0 ]] || die "ورودی تعاملی نیست. برای حذف قطعی بدون پرسش، --yes را اضافه کن."
    local answer=""
    read -r -p 'برای حذف دائمی همهٔ موارد بالا «حذف» را تایپ کن: ' answer
    [[ "$answer" == حذف ]] || die "حذف لغو شد."
  fi

  # Direct (non-Docker) install: use the project's own safe removal tool.
  if (( ${#direct_dirs[@]} )); then
    local direct owner phrase
    for direct in "${direct_dirs[@]}"; do
      phrase=$(node -e 'try{const s=require(process.argv[1]); if(!s.dbName) process.exit(1); process.stdout.write("حذف "+s.dbName)}catch(e){process.exit(1)}' "$direct/deploy/installer/state.json" 2>/dev/null || true)
      [[ -n "$phrase" ]] || die "پروندهٔ نصب مستقیم خوانده نشد: $direct"
      owner=$(stat -c %U -- "$direct" 2>/dev/null || true)
      local -a run_as=()
      if (( EUID == 0 )) && [[ -n "$owner" && "$owner" != root ]] && id "$owner" >/dev/null 2>&1; then
        run_as=(sudo -H -u "$owner" --)
      fi
      (cd "$direct" && "${run_as[@]}" bash uninstall.sh --cli --dir "$direct" --confirm "$phrase") ||
        die "حذف نصب مستقیم کامل نشد: $direct"
    done
    printf '%s\n' '[atico] فروشگاه و دیتابیس آن حذف شد.'
    return 0
  fi

  printf '%s\n' '[atico] توقف سرویس‌های فروشگاه...'
  local unit
  for unit in ${units[@]+"${units[@]}"}; do
    priv systemctl stop "$unit" >/dev/null 2>&1 || true
    priv systemctl reset-failed "$unit" >/dev/null 2>&1 || true
  done

  printf '%s\n' '[atico] توقف و حذف کانتینرها، حجم‌های داده و تصویرها...'
  if (( docker_ok )); then
    for dir in ${sources[@]+"${sources[@]}"}; do
      if [[ -f "$dir/compose.yaml" ]]; then
        (cd "$dir" && "${docker_bin[@]}" compose -f compose.yaml down --volumes --rmi local --remove-orphans >/dev/null 2>&1) || true
      fi
    done
    local item
    for item in ${containers[@]+"${containers[@]}"}; do "${docker_bin[@]}" rm -f "$item" >/dev/null 2>&1 || true; done
    for item in ${volumes[@]+"${volumes[@]}"}; do "${docker_bin[@]}" volume rm -f "$item" >/dev/null 2>&1 || true; done
    for item in ${networks[@]+"${networks[@]}"}; do "${docker_bin[@]}" network rm "$item" >/dev/null 2>&1 || true; done
    for item in ${images[@]+"${images[@]}"}; do "${docker_bin[@]}" image rm -f "$item" >/dev/null 2>&1 || true; done
  fi

  if (( ${#nginx_confs[@]} )); then
    printf '%s\n' '[atico] پاک‌سازی تنظیمات Nginx...'
    local -a moved=()
    local conf nginx_failed=0
    for conf in "${nginx_confs[@]}"; do
      if priv mv -- "$conf" "$conf.atico-removing" 2>/dev/null; then
        moved+=("$conf")
      else
        nginx_failed=1
        break
      fi
    done
    if (( nginx_failed == 0 )) && [[ -n "$nginx_bin" ]]; then
      if ! priv "$nginx_bin" -t >/dev/null 2>&1; then
        nginx_failed=1
      elif ! { [[ -d /run/systemd/system ]] && priv systemctl reload nginx >/dev/null 2>&1; }; then
        priv "$nginx_bin" -s reload >/dev/null 2>&1 || priv "$nginx_bin" >/dev/null 2>&1 || true
      fi
    fi
    if (( nginx_failed )); then
      for conf in ${moved[@]+"${moved[@]}"}; do priv mv -- "$conf.atico-removing" "$conf" 2>/dev/null || true; done
      die "حذف تنظیمات وب‌سرور امن نبود؛ Nginx را بررسی کن."
    fi
    for conf in ${moved[@]+"${moved[@]}"}; do priv rm -f -- "$conf.atico-removing" >/dev/null 2>&1 || true; done
  fi

  if (( ${#certs[@]} )); then
    local certbot_bin
    certbot_bin=$(command -v certbot 2>/dev/null || true)
    if [[ -z "$certbot_bin" && -x /usr/bin/certbot ]]; then certbot_bin=/usr/bin/certbot; fi
    local cert
    if [[ -n "$certbot_bin" ]]; then
      for cert in "${certs[@]}"; do
        priv "$certbot_bin" delete --non-interactive --cert-name "$cert" >/dev/null 2>&1 ||
          printf '[atico] هشدار: گواهی %s حذف نشد.\n' "$cert" >&2
      done
    else
      printf '%s\n' '[atico] هشدار: certbot پیدا نشد؛ گواهی‌های HTTPS دست‌نخورده ماندند.' >&2
    fi
  fi

  printf '%s\n' '[atico] حذف پوشهٔ نصب...'
  for dir in ${sources[@]+"${sources[@]}"}; do
    priv rm -rf -- "$dir" || die "حذف پوشه ناموفق بود: $dir"
    rmdir -- "$(dirname -- "$dir")" 2>/dev/null || true
  done
  for dir in "$HOME/.local/state/atico-market"; do rmdir -- "$dir" 2>/dev/null || true; done

  printf '%s\n' '[atico] فروشگاه به‌طور کامل حذف شد. رکوردهای DNS دست‌نخورده مانده‌اند.'
}

if [[ "${1:-}" == --uninstall ]]; then
  shift
  uninstall_all "$@"
  exit 0
fi

if [[ "${1:-}" == --reinstall ]]; then
  shift
  reinstall_args=(--docker)
  for arg in "$@"; do
    case "$arg" in
      --public) reinstall_args+=(--public) ;;
      --no-browser) export ATICO_NO_BROWSER=1 ;;
      -h|--help) printf '%s\n' 'روش اجرا: --reinstall [--public]'; exit 0 ;;
      *) die "گزینهٔ ناشناخته در نصب تازه: $arg" ;;
    esac
  done
  printf '%s\n' '[atico] حذف نصب قبلی برای شروع نصب تازه...'
  uninstall_all --yes
  set -- "${reinstall_args[@]}"
fi

if [[ "${1:-}" == --connect ]]; then
  shift
  connect_wizard "$@"
  exit
fi

if [[ "${1:-}" == --ssh ]]; then
  shift
  bootstrap_ssh "$@"
  exit
fi

if (( EUID != 0 )) || [[ "${1:-}" == --docker ]]; then bootstrap_user "$@"; fi

[[ -r /etc/debian_version && -t 0 ]] || die "دستور را در ترمینال با کاربر عادی دارای sudo اجرا کن."
printf '%s\n' '[atico] نام کاربر دارای sudo برای اجرای فروشگاه را وارد کن.' \
  '[atico] اگر حساب تازه می‌خواهی، نام جدید بده تا با رمز انتخابی تو و دسترسی sudo ساخته شود.' >&2
read -r -p '[atico] نام کاربر [atico-admin]: ' owner
owner=${owner:-atico-admin}
[[ "$owner" =~ ^[a-z][a-z0-9_-]*$ ]] || die "نام کاربر معتبر نیست."
if ! command -v sudo >/dev/null; then apt-get update && apt-get install -y sudo || die "نصب sudo کامل نشد."; fi
if id "$owner" >/dev/null 2>&1; then
  owner_uid=$(id -u "$owner")
  (( owner_uid >= 1000 && owner_uid != 65534 )) || die "یک حساب عادی انتخاب کن."
  sudo -l -U "$owner" >/dev/null || die "این کاربر دسترسی sudo ندارد. دستور را با نام یک مدیر عادی تکرار کن."
else
  adduser --gecos "" "$owner"
  [[ "$(passwd -S "$owner" | awk '{print $2}')" == P ]] || die "برای حساب $owner رمز تنظیم کن و آن را به گروه sudo اضافه کن."
  adduser "$owner" sudo
fi

# Start a fresh user environment, including HOME and working directory.
exec sudo -H -u "$owner" -- env SSH_CONNECTION="${SSH_CONNECTION:-}" bash -c \
  "set -euo pipefail; umask 077; cd; $(declare -f die bootstrap_user); bootstrap_user \"\$@\"" -- "$@"
