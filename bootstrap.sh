#!/usr/bin/env bash
set -euo pipefail
umask 077

die() { printf '[atico] %s\n' "$*" >&2; exit 1; }

bootstrap_user() {
  docker=0
  if [[ "${1:-}" == --docker ]]; then
    docker=1
    shift
    command -v docker >/dev/null || die "برای نصب کانتینری ابتدا Docker Engine یا Docker Desktop را نصب کن."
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
