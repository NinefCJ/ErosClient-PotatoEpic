#!/usr/bin/env bash
# ErosClient v1.0.6 一键安装扩展（macOS / Linux，双击或在终端运行）
set -euo pipefail

VERSION="1.0.6"
PREFIX="ErosClient-v1.0.6"
BASE="https://github.com/NinefCJ/ErosClient-PotatoEpic/releases/download/v1.0.6"
GAME="https://www.bilibili.com/"
DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="${EROS_INSTALL_ROOT:-$HOME/.local/share/ErosClient/v$VERSION}"
mkdir -p "$ROOT/_downloads"

say_cn() { printf "\n[ErosClient] %s\n" "$1"; }

get_pack() {
  local name="$1"
  if [ -f "$DIR/$name" ]; then echo "$DIR/$name"; return 0; fi
  if [ -f "$ROOT/_downloads/$name" ]; then echo "$ROOT/_downloads/$name"; return 0; fi
  if [ "${EROS_OFFLINE:-0}" = "1" ]; then return 1; fi
  say_cn "正在下载 $name ..."
  curl -fL --retry 3 --connect-timeout 20 -o "$ROOT/_downloads/$name" "$BASE/$name" || return 1
  echo "$ROOT/_downloads/$name"
}

expand_pack() {
  local src_zip="$1" dest="$2" tmp
  tmp="$(mktemp -d "${TMPDIR:-/tmp}/erosclient.XXXXXX")"
  python3 -c "import sys,zipfile;zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])" "$src_zip" "$tmp"
  local inner="$(find "$tmp" -maxdepth 2 -name manifest.json -print -quit)"
  if [ -z "$inner" ]; then echo "解压后未找到 manifest.json: $src_zip" >&2; return 1; fi
  rm -rf "$dest"
  mkdir -p "$(dirname "$dest")"
  cp -R "$(dirname "$inner")" "$dest"
  rm -rf "$tmp"
  echo "$dest"
}

find_browser() {
  local b
  if [ "$(uname)" = "Darwin" ]; then
    for b in "Google Chrome" "Microsoft Edge" "Brave Browser" "Chromium"; do
      if [ -d "/Applications/$b.app" ]; then echo "$b"; return 0; fi
    done
  else
    for b in google-chrome google-chrome-stable chromium chromium-browser microsoft-edge brave-browser; do
      if command -v "$b" >/dev/null 2>&1; then echo "$b"; return 0; fi
    done
  fi
  return 1
}

say_cn "ErosClient v1.0.6 自动安装（独立配置，不改动原有浏览器）"
CHROME_ZIP="$(get_pack "$PREFIX-chrome.zip")" || { say_cn "缺少 chrome.zip 且无法下载"; exit 1; }
EXT_DIR="$(expand_pack "$CHROME_ZIP" "$ROOT/extension-chrome")"
PROFILE="$ROOT/profile-chrome"
mkdir -p "$PROFILE"

BROWSER="$(find_browser || true)"
if [ -n "$BROWSER" ]; then
  if [ "$(uname)" = "Darwin" ]; then
    say_cn "启动 $BROWSER 并自动加载扩展..."
    open -na "$BROWSER" --args --user-data-dir="$PROFILE" --load-extension="$EXT_DIR" --no-first-run --no-default-browser-check "$GAME"
  else
    say_cn "启动 $BROWSER 并自动加载扩展..."
    "$BROWSER" --user-data-dir="$PROFILE" --load-extension="$EXT_DIR" --no-first-run --no-default-browser-check "$GAME" >/dev/null 2>&1 &
  fi
  say_cn "完成！以后请始终从本脚本或对应的启动命令进入游戏。"
else
  say_cn "未检测到受支持的 Chromium 浏览器，请手动安装 Chrome/Edge 后重跑。"
  say_cn "扩展目录已就绪: $EXT_DIR"
fi

if curl -fLsS -o "$ROOT/$PREFIX.user.js" "$BASE/$PREFIX.user.js" 2>/dev/null; then
  say_cn "备用 Tampermonkey 脚本已保存: $ROOT/$PREFIX.user.js"
fi
say_cn "安装目录: $ROOT"
