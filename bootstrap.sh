#!/usr/bin/env bash
set -euo pipefail
umask 077

repo=https://github.com/KaizenixCore/atico-market.git
target="${ATICO_SOURCE_DIR:-${XDG_DATA_HOME:-$HOME/.local/share}/atico-market/source}"
die() { printf '[atico] %s\n' "$*" >&2; exit 1; }

(( EUID != 0 )) || die "دستور را با کاربری اجرا کن که قرار است فروشگاه را اجرا کند."
if ! command -v git >/dev/null; then
  [[ "$(uname -s)" == Linux ]] || die "ابتدا ابزارهای خط فرمان macOS را با xcode-select --install نصب کن."
  command -v sudo >/dev/null || die "ابتدا Git را با دسترسی مدیر سرور نصب کن."
  if command -v apt-get >/dev/null; then sudo apt-get update && sudo apt-get install -y git
  elif command -v dnf >/dev/null; then sudo dnf install -y git
  elif command -v yum >/dev/null; then sudo yum install -y git
  elif command -v zypper >/dev/null; then sudo zypper --non-interactive install git
  elif command -v pacman >/dev/null; then sudo pacman -S --needed --noconfirm git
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
  if [[ "$git_version" =~ ([0-9]+)\.([0-9]+) ]] && (( BASH_REMATCH[1] > 2 || (BASH_REMATCH[1] == 2 && BASH_REMATCH[2] >= 25) )); then
    git clone --depth 1 --filter=blob:none --sparse --branch main "$repo" "$target"
    git -C "$target" config --local atico.sparseBootstrap true
  else
    git clone --depth 1 --branch main "$repo" "$target"
  fi
fi
if [[ "$(git -C "$target" config --local --bool --get atico.sparseBootstrap || true)" == true ]] &&
   [[ "$(git -C "$target" config --bool --get core.sparseCheckout || true)" == true ]]; then
  git -C "$target" sparse-checkout set deploy/installer
fi
exec bash "$target/install.sh" "$@"
