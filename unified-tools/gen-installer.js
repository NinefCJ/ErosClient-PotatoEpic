#!/usr/bin/env node
/* 生成零基础用户可用的「双击自动安装扩展」脚本。
 *
 * 产物（均输出到当前版本产物目录 C.OUT）：
 *   ErosClient-v<ver>-QuickInstall.bat    Windows 极简双击入口（配合同目录 ps1）
 *   ErosClient-v<ver>-Installer.ps1       Windows 安装逻辑（UTF-8 BOM，中文提示）
 *   ErosClient-v<ver>-Installer.sh        macOS / Linux 一键安装脚本
 *   ErosClient-v<ver>-Installer.zip       一键安装.bat + ps1 + sh + 使用说明.txt（主推下载）
 *
 * 安装原理（不修改用户现有浏览器配置，全部隔离在独立 profile）：
 *   Chromium 系（Chrome / Edge / Brave / Chromium）：
 *     解压 chrome.zip 去掉外层目录 → 生成独立 user-data-dir → 桌面快捷方式带
 *     --load-extension=<dir> 启动 → 自动拉起浏览器进入游戏页。
 *   Firefox：
 *     解压 firefox.zip → 独立 profile 写 user.js 放开本地签名校验 →
 *     桌面快捷方式打开 about:debugging 并给出 2 步「临时载入附加组件」指引。
 *   兜底：同步保存 userscript 到安装目录，已装 Tampermonkey 时可直接导入。
 *
 * 版本与发布地址全部由 lib/config 派生，无写死版本号。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { spawnSync } = require('child_process');
const C = require('./lib/config');

const V = C.VERSION;
const TAG = 'v' + V;
const PREFIX = C.USER_PREFIX;
const REPO = 'NinefCJ/ErosClient-PotatoEpic';
const RELEASE_BASE = 'https://github.com/' + REPO + '/releases/download/' + TAG;
const GAME_URL = 'https://www.bilibili.com/';

/* ------------------------------------------------------------ PowerShell 主体 */
function ps1Body() {
  return [
    /* 注意：以下模板中的 __V__ / __TAG__ / __PREFIX__ / __BASE__ / __GAME__ 在输出时替换 */
    'param(',
    '  [ValidateSet("auto","chrome","edge","brave","firefox","all","none")] [string]$Browser = "auto",',
    '  [switch]$Offline,',
    '  [switch]$NoLaunch,',
    '  [string]$InstallRootOverride = "",',
    '  [string]$DesktopOverride = "",',
    '  [string]$ScriptDir = ""',
    ')',
    '$ErrorActionPreference = "Stop"',
    '$ProgressPreference = "SilentlyContinue"',
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    '',
    '$Version = "__V__"',
    '$Tag = "__TAG__"',
    '$Prefix = "__PREFIX__"',
    '$ReleaseBase = "__BASE__"',
    '$GameUrl = "__GAME__"',
    'if (-not $ScriptDir) {',
    '  $ScriptDir = if ($env:EROS_SCRIPT_DIR) { $env:EROS_SCRIPT_DIR } elseif ($MyInvocation.MyCommand.Path) { Split-Path -Parent $MyInvocation.MyCommand.Path } else { (Get-Location).Path }',
    '}',
    '$InstallRoot = Join-Path $env:LOCALAPPDATA ("ErosClient\\v" + $Version)',
    '$ZipCache = Join-Path $InstallRoot "_downloads"',
    '$Desktop = [Environment]::GetFolderPath("Desktop")',
    '',
    'function Log([string]$msg) {',
    '  $line = "[" + (Get-Date -Format "HH:mm:ss") + "] " + $msg',
    '  Write-Host $line',
    '  try { Add-Content -LiteralPath $LogPath -Value $line -Encoding UTF8 } catch {}',
    '}',
    '',
    'function Banner() {',
    '  Write-Host ""',
    '  Write-Host "============================================================" -ForegroundColor Cyan',
    '  Write-Host ("  ErosClient " + $Tag + "  -  自动安装扩展") -ForegroundColor Cyan',
    '  Write-Host "  全程自动，不需要懂任何技术，等它跑完即可" -ForegroundColor Cyan',
    '  Write-Host "============================================================" -ForegroundColor Cyan',
    '  Write-Host ""',
    '}',
    '',
    'function Ensure-Dir([string]$p) {',
    '  if (-not (Test-Path -LiteralPath $p)) { New-Item -ItemType Directory -Path $p -Force | Out-Null }',
    '  return (Resolve-Path -LiteralPath $p).Path',
    '}',
    '',
    'function Get-Pack([string]$name) {',
    '  $local = Join-Path $ScriptDir $name',
    '  if (Test-Path -LiteralPath $local) {',
    '    Log ("使用同目录安装包: " + $local)',
    '    return $local',
    '  }',
    '  $cached = Join-Path $ZipCache $name',
    '  if (Test-Path -LiteralPath $cached) {',
    '    Log ("使用已下载缓存: " + $cached)',
    '    return $cached',
    '  }',
    '  if ($Offline) {',
    '    Log ("离线模式缺少安装包: " + $name)',
    '    return $null',
    '  }',
    '  $url = $ReleaseBase + "/" + $name',
    '  Log ("正在下载: " + $url)',
    '  $tmp = $cached + ".part"',
    '  for ($i = 1; $i -le 3; $i++) {',
    '    try {',
    '      Invoke-WebRequest -Uri $url -OutFile $tmp -UseBasicParsing -TimeoutSec 180',
    '      if ((Get-Item -LiteralPath $tmp).Length -lt 1024) { throw "文件过小" }',
    '      Move-Item -LiteralPath $tmp -Destination $cached -Force',
    '      Log ("下载完成: " + $name + " (" + [math]::Round((Get-Item -LiteralPath $cached).Length / 1MB, 2) + " MB)")',
    '      return $cached',
    '    } catch {',
    '      Log ("第 " + $i + " 次下载失败: " + $_.Exception.Message)',
    '      if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Force }',
    '      if ($i -eq 3) { return $null }',
    '      Start-Sleep -Seconds 2',
    '    }',
    '  }',
    '}',
    '',
    'function Expand-Pack([string]$zipPath, [string]$dest) {',
    '  $tmp = Join-Path $InstallRoot ("_tmp_" + [guid]::NewGuid().ToString("N"))',
    '  Ensure-Dir $tmp | Out-Null',
    '  Log ("解压: " + (Split-Path -Leaf $zipPath))',
    '  Expand-Archive -LiteralPath $zipPath -DestinationPath $tmp -Force',
    '  $inner = Get-ChildItem -LiteralPath $tmp -Directory | Where-Object {',
    '    Test-Path -LiteralPath (Join-Path $_.FullName "manifest.json")',
    '  } | Select-Object -First 1',
    '  $src = if ($inner) { $inner.FullName } else { $tmp }',
    '  if (-not (Test-Path -LiteralPath (Join-Path $src "manifest.json"))) {',
    '    throw ("解压后未找到 manifest.json: " + $zipPath)',
    '  }',
    '  if (Test-Path -LiteralPath $dest) { Remove-Item -LiteralPath $dest -Recurse -Force }',
    '  Copy-Item -LiteralPath $src -Destination $dest -Recurse -Force',
    '  Remove-Item -LiteralPath $tmp -Recurse -Force',
    '  Log ("扩展目录就绪: " + $dest)',
    '  return $dest',
    '}',
    '',
    'function Find-Chromium {',
    '  $paths = @(',
    '    "$env:ProgramFiles\\Google\\Chrome\\Application\\chrome.exe",',
    '    "${env:ProgramFiles(x86)}\\Google\\Chrome\\Application\\chrome.exe",',
    '    "$env:LOCALAPPDATA\\Google\\Chrome\\Application\\chrome.exe",',
    '    "$env:ProgramFiles\\Microsoft\\Edge\\Application\\msedge.exe",',
    '    "${env:ProgramFiles(x86)}\\Microsoft\\Edge\\Application\\msedge.exe",',
    '    "$env:LOCALAPPDATA\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",',
    '    "$env:ProgramFiles\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",',
    '    "$env:LOCALAPPDATA\\Chromium\\Application\\chrome.exe",',
    '    "$env:ProgramFiles\\Chromium\\Application\\chrome.exe"',
    '  )',
    '  foreach ($exeName in @("chrome.exe", "msedge.exe", "brave.exe")) {',
    '    try {',
    '      $k = Get-ItemProperty -Path ("HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\" + $exeName) -ErrorAction Stop',
    '      if ($k -and $k."(default)") { $paths += $k."(default)" }',
    '    } catch {}',
    '  }',
    '  return $paths | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -Unique',
    '}',
    '',
    'function Find-Firefox {',
    '  $paths = @(',
    '    "$env:ProgramFiles\\Mozilla Firefox\\firefox.exe",',
    '    "${env:ProgramFiles(x86)}\\Mozilla Firefox\\firefox.exe",',
    '    "$env:ProgramFiles\\Firefox Developer Edition\\firefox.exe",',
    '    "$env:ProgramFiles\\Mozilla\\Firefox Nightly\\firefox.exe"',
    '  )',
    '  try {',
    '    $k = Get-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\firefox.exe" -ErrorAction Stop',
    '    if ($k -and $k."(default)") { $paths += $k."(default)" }',
    '  } catch {}',
    '  return $paths | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -Unique',
    '}',
    '',
    'function New-Shortcut([string]$lnk, [string]$target, [string]$arguments, [string]$desc) {',
    '  $ws = New-Object -ComObject WScript.Shell',
    '  $sc = $ws.CreateShortcut($lnk)',
    '  $sc.TargetPath = $target',
    '  $sc.Arguments = $arguments',
    '  $sc.WorkingDirectory = Split-Path -Parent $target',
    '  $sc.Description = $desc',
    '  $sc.Save()',
    '  Log ("桌面快捷方式: " + $lnk)',
    '}',
    '',
    'function Install-Chromium([string]$exe, [string]$extDir, [string]$label) {',
    '  $safe = ($label -replace "[^A-Za-z0-9]", "")',
    '  $profile = Ensure-Dir (Join-Path $InstallRoot ("profile-" + $safe))',
    '  $lnk = Join-Path $Desktop ("ErosClient-" + $label + ".lnk")',
    '  $launchArgs = "--user-data-dir=`"" + $profile + "`" --load-extension=`"" + $extDir + "`" --no-first-run --no-default-browser-check --enable-unsafe-extension-debugging --disable-features=ExtensionDisableUnsupportedDeveloper " + $GameUrl',
    '  New-Shortcut $lnk $exe $launchArgs ("ErosClient " + $Tag + " - " + $label)',
    '  if (-not $NoLaunch) {',
    '    Log ("正在启动 " + $label + "（已自动加载扩展）...")',
    '    Start-Process -FilePath $exe -ArgumentList $launchArgs',
    '  }',
    '  return $lnk',
    '}',
    '',
    'function Install-Firefox([string]$exe, [string]$extDir) {',
    '  $profile = Ensure-Dir (Join-Path $InstallRoot "profile-firefox")',
    '  $userJs = Join-Path $profile "user.js"',
    '  $prefs = @(',
    '    "user_pref(`"xpinstall.signatures.required`", false);",',
    '    "user_pref(`"extensions.autoDisableScopes`", 0);",',
    '    "user_pref(`"extensions.enabledScopes`", 15);",',
    '    "user_pref(`"browser.shell.checkDefaultBrowser`", false);",',
    '    "user_pref(`"browser.startup.homepage`", `"about:debugging#/runtime/this-firefox`");"',
    '  ) -join "`r`n"',
    '  [IO.File]::WriteAllText($userJs, $prefs, [Text.Encoding]::UTF8)',
    '  $lnk = Join-Path $Desktop ("ErosClient-Firefox.lnk")',
    '  $launchArgs = \'-profile "\' + $profile + \'" -no-remote about:debugging#/runtime/this-firefox\'',
    '  New-Shortcut $lnk $exe $launchArgs ("ErosClient " + $Tag + " - Firefox")',
    '  if (-not $NoLaunch) {',
    '    Log "正在启动 Firefox 调试页..."',
    '    Start-Process -FilePath $exe -ArgumentList $launchArgs',
    '  }',
    '  Write-Host ""',
    '  Write-Host "  [Firefox 只需再做 1 步]" -ForegroundColor Yellow',
    '  Write-Host "  在打开的 about:debugging 页面点【临时载入附加组件】" -ForegroundColor Yellow',
    '  Write-Host "  然后选择这个文件：" -ForegroundColor Yellow',
    '  Write-Host ("    " + (Join-Path $extDir "manifest.json")) -ForegroundColor Green',
    '  Write-Host ""',
    '  return $lnk',
    '}',
    '',
    'Banner',
    'if ($InstallRootOverride) { $InstallRoot = Ensure-Dir $InstallRootOverride }',
    'if ($DesktopOverride) { $Desktop = Ensure-Dir $DesktopOverride }',
    '$InstallRoot = Ensure-Dir $InstallRoot',
    '$LogPath = Join-Path $InstallRoot "install.log"',
    '$ZipCache = Ensure-Dir $ZipCache',
    'Log ("安装目录: " + $InstallRoot)',
    '',
    '$chromeZip = Get-Pack ($Prefix + "-chrome.zip")',
    '$firefoxZip = Get-Pack ($Prefix + "-firefox.zip")',
    '',
    '$chromeExt = $null',
    '$firefoxExt = $null',
    'if ($chromeZip) { $chromeExt = Expand-Pack $chromeZip (Join-Path $InstallRoot "extension-chrome") }',
    'else { Log "警告：未取得 chrome.zip，跳过 Chromium 扩展安装" }',
    'if ($Browser -eq "firefox" -or $Browser -eq "all" -or ($Browser -eq "auto" -and (Find-Firefox).Count -gt 0 -and -not (Find-Chromium).Count)) {',
    '  if ($firefoxZip) { $firefoxExt = Expand-Pack $firefoxZip (Join-Path $InstallRoot "extension-firefox") }',
    '}',
    '',
    '# 兜底 userscript：已装 Tampermonkey 时可直接双击导入',
    '$userJsOut = Join-Path $InstallRoot ($Prefix + ".user.js")',
    'if (-not $Offline) {',
    '  try {',
    '    Invoke-WebRequest -Uri ($ReleaseBase + "/" + $Prefix + ".user.js") -OutFile $userJsOut -UseBasicParsing -TimeoutSec 180',
    '    Log ("备用脚本已保存: " + $userJsOut)',
    '  } catch { Log "备用 userscript 下载失败（不影响扩展安装）" }',
    '}',
    '',
    '$created = @()',
    '$chromium = @(Find-Chromium)',
    'if ($chromeExt -and $Browser -ne "none" -and $Browser -ne "firefox") {',
    '  if ($chromium.Count -eq 0) {',
    '    Write-Host "未检测到 Chrome / Edge / Brave，可用桌面快捷方式指向你的浏览器 exe 并保留 --load-extension 参数" -ForegroundColor Yellow',
    '  } else {',
    '    $used = @()',
    '    foreach ($exe in $chromium) {',
    '      $label = if ($exe -match "msedge") { "Edge" } elseif ($exe -match "brave") { "Brave" } elseif ($exe -match "Chromium") { "Chromium" } else { "Chrome" }',
    '      if ($used -contains $label) { continue }',
    '      $used += $label',
    '      if ($Browser -eq "auto" -and $label -ne "Chrome" -and $used.Count -gt 1) { continue }',
    '      if ($Browser -ne "auto" -and $Browser -ne "all" -and $Browser -ne $label.ToLower()) { continue }',
    '      $created += Install-Chromium $exe $chromeExt $label',
    '      if ($Browser -eq "auto") { break }',
    '    }',
    '  }',
    '}',
    '',
    'if ($firefoxExt -and $Browser -ne "none") {',
    '  $ff = @(Find-Firefox) | Select-Object -First 1',
    '  if ($ff) { $created += Install-Firefox $ff $firefoxExt }',
    '  else { Log "未检测到 Firefox，跳过 Firefox 快捷方式" }',
    '}',
    '',
    'Write-Host ""',
    'Write-Host "============================================================" -ForegroundColor Green',
    'Write-Host "  安装完成！" -ForegroundColor Green',
    'Write-Host "  以后从桌面双击【ErosClient-*】快捷方式即可自动带扩展启动" -ForegroundColor Green',
    'Write-Host ("  独立配置目录（不会污染你原来的浏览器）: " + $InstallRoot) -ForegroundColor Green',
    'Write-Host ("  安装日志: " + $LogPath) -ForegroundColor Green',
    'Write-Host "============================================================" -ForegroundColor Green',
    'Write-Host ""',
    'if ($env:EROSCLIENT_INSTALLER_NONINTERACTIVE -ne "1") { Read-Host "按回车键关闭" }'
  ].join('\r\n')
    .replace(/__V__/g, V)
    .replace(/__TAG__/g, TAG)
    .replace(/__PREFIX__/g, PREFIX)
    .replace(/__BASE__/g, RELEASE_BASE)
    .replace(/__GAME__/g, GAME_URL);
}

/* ------------------------------------------------------------ macOS / Linux .sh */
function shContent() {
  return [
    '#!/usr/bin/env bash',
    '# ErosClient ' + TAG + ' 一键安装扩展（macOS / Linux，双击或在终端运行）',
    'set -euo pipefail',
    '',
    'VERSION="' + V + '"',
    'PREFIX="' + PREFIX + '"',
    'BASE="' + RELEASE_BASE + '"',
    'GAME="' + GAME_URL + '"',
    'DIR="$(cd "$(dirname "$0")" && pwd)"',
    'ROOT="${EROS_INSTALL_ROOT:-$HOME/.local/share/ErosClient/v$VERSION}"',
    'mkdir -p "$ROOT/_downloads"',
    '',
    'say_cn() { printf "\\n[ErosClient] %s\\n" "$1"; }',
    '',
    'get_pack() {',
    '  local name="$1"',
    '  if [ -f "$DIR/$name" ]; then echo "$DIR/$name"; return 0; fi',
    '  if [ -f "$ROOT/_downloads/$name" ]; then echo "$ROOT/_downloads/$name"; return 0; fi',
    '  if [ "${EROS_OFFLINE:-0}" = "1" ]; then return 1; fi',
    '  say_cn "正在下载 $name ..."',
    '  curl -fL --retry 3 --connect-timeout 20 -o "$ROOT/_downloads/$name" "$BASE/$name" || return 1',
    '  echo "$ROOT/_downloads/$name"',
    '}',
    '',
    'expand_pack() {',
    '  local src_zip="$1" dest="$2" tmp',
    '  tmp="$(mktemp -d "${TMPDIR:-/tmp}/erosclient.XXXXXX")"',
    '  python3 -c "import sys,zipfile;zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])" "$src_zip" "$tmp"',
    '  local inner="$(find "$tmp" -maxdepth 2 -name manifest.json -print -quit)"',
    '  if [ -z "$inner" ]; then echo "解压后未找到 manifest.json: $src_zip" >&2; return 1; fi',
    '  rm -rf "$dest"',
    '  mkdir -p "$(dirname "$dest")"',
    '  cp -R "$(dirname "$inner")" "$dest"',
    '  rm -rf "$tmp"',
    '  echo "$dest"',
    '}',
    '',
    'find_browser() {',
    '  local b',
    '  if [ "$(uname)" = "Darwin" ]; then',
    '    for b in "Google Chrome" "Microsoft Edge" "Brave Browser" "Chromium"; do',
    '      if [ -d "/Applications/$b.app" ]; then echo "$b"; return 0; fi',
    '    done',
    '  else',
    '    for b in google-chrome google-chrome-stable chromium chromium-browser microsoft-edge brave-browser; do',
    '      if command -v "$b" >/dev/null 2>&1; then echo "$b"; return 0; fi',
    '    done',
    '  fi',
    '  return 1',
    '}',
    '',
    'say_cn "ErosClient ' + TAG + ' 自动安装（独立配置，不改动原有浏览器）"',
    'CHROME_ZIP="$(get_pack "$PREFIX-chrome.zip")" || { say_cn "缺少 chrome.zip 且无法下载"; exit 1; }',
    'EXT_DIR="$(expand_pack "$CHROME_ZIP" "$ROOT/extension-chrome")"',
    'PROFILE="$ROOT/profile-chrome"',
    'mkdir -p "$PROFILE"',
    '',
    'BROWSER="$(find_browser || true)"',
    'if [ -n "$BROWSER" ]; then',
    '  if [ "$(uname)" = "Darwin" ]; then',
    '    say_cn "启动 $BROWSER 并自动加载扩展..."',
    '    open -na "$BROWSER" --args --user-data-dir="$PROFILE" --load-extension="$EXT_DIR" --no-first-run --no-default-browser-check "$GAME"',
    '  else',
    '    say_cn "启动 $BROWSER 并自动加载扩展..."',
    '    "$BROWSER" --user-data-dir="$PROFILE" --load-extension="$EXT_DIR" --no-first-run --no-default-browser-check "$GAME" >/dev/null 2>&1 &',
    '  fi',
    '  say_cn "完成！以后请始终从本脚本或对应的启动命令进入游戏。"',
    'else',
    '  say_cn "未检测到受支持的 Chromium 浏览器，请手动安装 Chrome/Edge 后重跑。"',
    '  say_cn "扩展目录已就绪: $EXT_DIR"',
    'fi',
    '',
    'if curl -fLsS -o "$ROOT/$PREFIX.user.js" "$BASE/$PREFIX.user.js" 2>/dev/null; then',
    '  say_cn "备用 Tampermonkey 脚本已保存: $ROOT/$PREFIX.user.js"',
    'fi',
    'say_cn "安装目录: $ROOT"',
    ''
  ].join('\n');
}

function readmeContent() {
  return [
    'ErosClient ' + TAG + ' —— 傻瓜式自动安装说明',
    '============================================================',
    '',
    '【Windows 用户：只需要做 1 件事】',
    '  解压本压缩包，双击「一键安装.bat」，等它跑完即可。',
    '  它会自动完成：',
    '    1. 从同目录或 GitHub Release 下载并解压扩展包',
    '    2. 检测你电脑上的 Chrome / Edge / Brave',
    '    3. 在桌面创建「ErosClient-*.lnk」快捷方式',
    '    4. 自动启动浏览器并加载扩展，直接进入游戏页',
    '  以后每次玩游戏，只要双击桌面上的「ErosClient-*」快捷方式。',
    '  它使用独立配置目录，不会动你原来的书签、密码和插件。',
    '',
    '【Firefox 用户】',
    '  自动安装器会创建独立的 Firefox 配置并打开 about:debugging。',
    '  在页面里点「临时载入附加组件」，选中安装目录下的',
    '  extension-firefox\\manifest.json 即可（Firefox 不允许静默安装未签名扩展）。',
    '',
    '【macOS / Linux 用户】',
    '  在终端执行：bash ErosClient-v' + V + '-Installer.sh',
    '  会自动下载扩展并以独立配置启动 Chrome / Edge / Brave。',
    '',
    '【如果浏览器提示“请停用开发者模式扩展”】',
    '  请始终通过桌面「ErosClient-*」快捷方式启动；不要从原来的浏览器图标打开。',
    '',
    '【备用方案：油猴脚本】',
    '  安装目录下另存了 ' + PREFIX + '.user.js。',
    '  先安装 Tampermonkey 扩展，再把该文件拖进浏览器即可导入。',
    '',
    '安装目录: Windows = %LOCALAPPDATA%\\ErosClient\\v' + V,
    '          macOS/Linux = ~/.local/share/ErosClient/v' + V,
    ''
  ].join('\r\n');
}

/* ------------------------------------------------------------ 生成 zip */
function makeZip(entries, outPath) {
  /* 仅用 Node 内置能力生成标准 ZIP（store 模式，无需外部依赖） */
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const [name, text] of entries) {
    const data = Buffer.isBuffer(text) ? text : Buffer.from(text, 'utf8');
    const crc = zlib.crc32(data) >>> 0;
    const nb = Buffer.from(name, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nb.length, 26);
    local.writeUInt16LE(0, 28);
    chunks.push(local, nb, data);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(0, 10);
    cd.writeUInt16LE(0, 12);
    cd.writeUInt16LE(0, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(data.length, 20);
    cd.writeUInt32LE(data.length, 24);
    cd.writeUInt16LE(nb.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36);
    cd.writeUInt32LE(0, 38);
    cd.writeUInt32LE(offset, 42);
    central.push(cd, nb);
    offset += local.length + nb.length + data.length;
  }
  const cdBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cdBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  fs.writeFileSync(outPath, Buffer.concat(chunks.concat([cdBuf, end])));
}

/* ------------------------------------------------------------ 主流程 */
function main() {
  const out = C.OUT;
  if (!fs.existsSync(out)) fs.mkdirSync(out, { recursive: true });
  const ps1 = ps1Body();
  const ps1Buf = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(ps1, 'utf8')]);
  const sh = shContent();
  const readme = readmeContent();

  const shPath = path.join(out, PREFIX + '-Installer.sh');
  const zipPath = path.join(out, PREFIX + '-Installer.zip');
  const ps1Path = path.join(out, PREFIX + '-Installer.ps1');
  const zipBatPath = path.join(out, PREFIX + '-QuickInstall.bat');
  const quickBat = [
    '@echo off',
    'chcp 65001 >nul',
    'set "EROS_SCRIPT_DIR=%~dp0"',
    'powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0' + PREFIX + '-Installer.ps1" %*',
    'set "EROS_RC=%ERRORLEVEL%"',
    'if "%EROSCLIENT_INSTALLER_NONINTERACTIVE%"=="1" exit /b %EROS_RC%',
    'pause',
    'exit /b %EROS_RC%'
  ].join('\r\n') + '\r\n';

  fs.writeFileSync(zipBatPath, quickBat, 'ascii');
  fs.writeFileSync(shPath, sh, 'utf8');
  fs.writeFileSync(ps1Path, ps1Buf);
  fs.chmodSync(shPath, 0o755);
  makeZip([
    ['\u4e00\u952e\u5b89\u88c5.bat', quickBat],
    [PREFIX + '-Installer.ps1', ps1Buf],
    [PREFIX + '-Installer.sh', sh],
    ['\u4f7f\u7528\u8bf4\u660e.txt', readme]
  ], zipPath);

  console.log('[installer] version=' + V + ' generated:');
  for (const f of [zipBatPath, shPath, ps1Path, zipPath]) {
    console.log('  ' + path.basename(f) + '  ' + fs.statSync(f).size + ' bytes');
  }

  /* 本地语法自检：PowerShell 解析 + bash -n */
  const psCheck = spawnSync('powershell', ['-NoProfile', '-Command',
    '$t=$null;$e=$null;[System.Management.Automation.Language.Parser]::ParseFile(' +
    JSON.stringify(ps1Path) + ',[ref]$t,[ref]$e)|Out-Null;if($e.Count){$e|%{$_.Message};exit 1}'],
    { encoding: 'utf8' });
  if (psCheck.status !== 0) {
    console.error('[installer] PowerShell syntax error:\n' + (psCheck.stdout || '') + (psCheck.stderr || ''));
    process.exit(1);
  }
  console.log('[installer] PowerShell parser OK');

  const shCheck = spawnSync('bash', ['-n', shPath], { encoding: 'utf8' });
  if (shCheck.status !== 0) {
    console.error('[installer] bash syntax error: ' + (shCheck.stderr || ''));
    process.exit(1);
  }
  console.log('[installer] bash -n OK');
}

main();
