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
