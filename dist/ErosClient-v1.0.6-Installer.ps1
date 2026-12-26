param(
  [ValidateSet("auto","chrome","edge","brave","firefox","all","none")] [string]$Browser = "auto",
  [switch]$Offline,
  [switch]$NoLaunch,
  [string]$InstallRootOverride = "",
  [string]$DesktopOverride = "",
  [string]$ScriptDir = ""
)
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$Version = "1.0.6"
$Tag = "v1.0.6"
$Prefix = "ErosClient-v1.0.6"
$ReleaseBase = "https://github.com/NinefCJ/ErosClient-PotatoEpic/releases/download/v1.0.6"
$GameUrl = "https://www.bilibili.com/"
if (-not $ScriptDir) {
  $ScriptDir = if ($env:EROS_SCRIPT_DIR) { $env:EROS_SCRIPT_DIR } elseif ($MyInvocation.MyCommand.Path) { Split-Path -Parent $MyInvocation.MyCommand.Path } else { (Get-Location).Path }
}
$InstallRoot = Join-Path $env:LOCALAPPDATA ("ErosClient\v" + $Version)
$ZipCache = Join-Path $InstallRoot "_downloads"
$Desktop = [Environment]::GetFolderPath("Desktop")

function Log([string]$msg) {
  $line = "[" + (Get-Date -Format "HH:mm:ss") + "] " + $msg
  Write-Host $line
  try { Add-Content -LiteralPath $LogPath -Value $line -Encoding UTF8 } catch {}
}

function Banner() {
  Write-Host ""
  Write-Host "============================================================" -ForegroundColor Cyan
  Write-Host ("  ErosClient " + $Tag + "  -  自动安装扩展") -ForegroundColor Cyan
  Write-Host "  全程自动，不需要懂任何技术，等它跑完即可" -ForegroundColor Cyan
  Write-Host "============================================================" -ForegroundColor Cyan
  Write-Host ""
}

function Ensure-Dir([string]$p) {
  if (-not (Test-Path -LiteralPath $p)) { New-Item -ItemType Directory -Path $p -Force | Out-Null }
  return (Resolve-Path -LiteralPath $p).Path
}

function Get-Pack([string]$name) {
  $local = Join-Path $ScriptDir $name
  if (Test-Path -LiteralPath $local) {
    Log ("使用同目录安装包: " + $local)
    return $local
  }
  $cached = Join-Path $ZipCache $name
  if (Test-Path -LiteralPath $cached) {
    Log ("使用已下载缓存: " + $cached)
    return $cached
  }
  if ($Offline) {
    Log ("离线模式缺少安装包: " + $name)
    return $null
  }
  $url = $ReleaseBase + "/" + $name
  Log ("正在下载: " + $url)
  $tmp = $cached + ".part"
  for ($i = 1; $i -le 3; $i++) {
    try {
      Invoke-WebRequest -Uri $url -OutFile $tmp -UseBasicParsing -TimeoutSec 180
      if ((Get-Item -LiteralPath $tmp).Length -lt 1024) { throw "文件过小" }
      Move-Item -LiteralPath $tmp -Destination $cached -Force
      Log ("下载完成: " + $name + " (" + [math]::Round((Get-Item -LiteralPath $cached).Length / 1MB, 2) + " MB)")
      return $cached
    } catch {
      Log ("第 " + $i + " 次下载失败: " + $_.Exception.Message)
      if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Force }
      if ($i -eq 3) { return $null }
      Start-Sleep -Seconds 2
    }
  }
}

function Expand-Pack([string]$zipPath, [string]$dest) {
  $tmp = Join-Path $InstallRoot ("_tmp_" + [guid]::NewGuid().ToString("N"))
  Ensure-Dir $tmp | Out-Null
  Log ("解压: " + (Split-Path -Leaf $zipPath))
  Expand-Archive -LiteralPath $zipPath -DestinationPath $tmp -Force
  $inner = Get-ChildItem -LiteralPath $tmp -Directory | Where-Object {
    Test-Path -LiteralPath (Join-Path $_.FullName "manifest.json")
  } | Select-Object -First 1
  $src = if ($inner) { $inner.FullName } else { $tmp }
  if (-not (Test-Path -LiteralPath (Join-Path $src "manifest.json"))) {
    throw ("解压后未找到 manifest.json: " + $zipPath)
  }
  if (Test-Path -LiteralPath $dest) { Remove-Item -LiteralPath $dest -Recurse -Force }
  Copy-Item -LiteralPath $src -Destination $dest -Recurse -Force
  Remove-Item -LiteralPath $tmp -Recurse -Force
  Log ("扩展目录就绪: " + $dest)
  return $dest
}

function Find-Chromium {
  $paths = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:LOCALAPPDATA\BraveSoftware\Brave-Browser\Application\brave.exe",
    "$env:ProgramFiles\BraveSoftware\Brave-Browser\Application\brave.exe",
    "$env:LOCALAPPDATA\Chromium\Application\chrome.exe",
    "$env:ProgramFiles\Chromium\Application\chrome.exe"
  )
  foreach ($exeName in @("chrome.exe", "msedge.exe", "brave.exe")) {
    try {
      $k = Get-ItemProperty -Path ("HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + $exeName) -ErrorAction Stop
      if ($k -and $k."(default)") { $paths += $k."(default)" }
    } catch {}
  }
  return $paths | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -Unique
}

function Find-Firefox {
  $paths = @(
    "$env:ProgramFiles\Mozilla Firefox\firefox.exe",
    "${env:ProgramFiles(x86)}\Mozilla Firefox\firefox.exe",
    "$env:ProgramFiles\Firefox Developer Edition\firefox.exe",
    "$env:ProgramFiles\Mozilla\Firefox Nightly\firefox.exe"
  )
  try {
    $k = Get-ItemProperty -Path "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\firefox.exe" -ErrorAction Stop
    if ($k -and $k."(default)") { $paths += $k."(default)" }
  } catch {}
  return $paths | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -Unique
}

function New-Shortcut([string]$lnk, [string]$target, [string]$arguments, [string]$desc) {
  $ws = New-Object -ComObject WScript.Shell
  $sc = $ws.CreateShortcut($lnk)
  $sc.TargetPath = $target
  $sc.Arguments = $arguments
  $sc.WorkingDirectory = Split-Path -Parent $target
  $sc.Description = $desc
  $sc.Save()
  Log ("桌面快捷方式: " + $lnk)
}

function Install-Chromium([string]$exe, [string]$extDir, [string]$label) {
  $safe = ($label -replace "[^A-Za-z0-9]", "")
  $profile = Ensure-Dir (Join-Path $InstallRoot ("profile-" + $safe))
  $lnk = Join-Path $Desktop ("ErosClient-" + $label + ".lnk")
  $launchArgs = "--user-data-dir=`"" + $profile + "`" --load-extension=`"" + $extDir + "`" --no-first-run --no-default-browser-check --enable-unsafe-extension-debugging --disable-features=ExtensionDisableUnsupportedDeveloper " + $GameUrl
  New-Shortcut $lnk $exe $launchArgs ("ErosClient " + $Tag + " - " + $label)
  if (-not $NoLaunch) {
    Log ("正在启动 " + $label + "（已自动加载扩展）...")
    Start-Process -FilePath $exe -ArgumentList $launchArgs
  }
  return $lnk
}

function Install-Firefox([string]$exe, [string]$extDir) {
  $profile = Ensure-Dir (Join-Path $InstallRoot "profile-firefox")
  $userJs = Join-Path $profile "user.js"
  $prefs = @(
    "user_pref(`"xpinstall.signatures.required`", false);",
    "user_pref(`"extensions.autoDisableScopes`", 0);",
    "user_pref(`"extensions.enabledScopes`", 15);",
    "user_pref(`"browser.shell.checkDefaultBrowser`", false);",
    "user_pref(`"browser.startup.homepage`", `"about:debugging#/runtime/this-firefox`");"
  ) -join "`r`n"
  [IO.File]::WriteAllText($userJs, $prefs, [Text.Encoding]::UTF8)
  $lnk = Join-Path $Desktop ("ErosClient-Firefox.lnk")
  $launchArgs = '-profile "' + $profile + '" -no-remote about:debugging#/runtime/this-firefox'
  New-Shortcut $lnk $exe $launchArgs ("ErosClient " + $Tag + " - Firefox")
  if (-not $NoLaunch) {
    Log "正在启动 Firefox 调试页..."
    Start-Process -FilePath $exe -ArgumentList $launchArgs
  }
  Write-Host ""
  Write-Host "  [Firefox 只需再做 1 步]" -ForegroundColor Yellow
  Write-Host "  在打开的 about:debugging 页面点【临时载入附加组件】" -ForegroundColor Yellow
  Write-Host "  然后选择这个文件：" -ForegroundColor Yellow
  Write-Host ("    " + (Join-Path $extDir "manifest.json")) -ForegroundColor Green
  Write-Host ""
  return $lnk
}

Banner
if ($InstallRootOverride) { $InstallRoot = Ensure-Dir $InstallRootOverride }
if ($DesktopOverride) { $Desktop = Ensure-Dir $DesktopOverride }
$InstallRoot = Ensure-Dir $InstallRoot
$LogPath = Join-Path $InstallRoot "install.log"
$ZipCache = Ensure-Dir $ZipCache
Log ("安装目录: " + $InstallRoot)

$chromeZip = Get-Pack ($Prefix + "-chrome.zip")
$firefoxZip = Get-Pack ($Prefix + "-firefox.zip")

$chromeExt = $null
$firefoxExt = $null
if ($chromeZip) { $chromeExt = Expand-Pack $chromeZip (Join-Path $InstallRoot "extension-chrome") }
else { Log "警告：未取得 chrome.zip，跳过 Chromium 扩展安装" }
if ($Browser -eq "firefox" -or $Browser -eq "all" -or ($Browser -eq "auto" -and (Find-Firefox).Count -gt 0 -and -not (Find-Chromium).Count)) {
  if ($firefoxZip) { $firefoxExt = Expand-Pack $firefoxZip (Join-Path $InstallRoot "extension-firefox") }
}

# 兜底 userscript：已装 Tampermonkey 时可直接双击导入
$userJsOut = Join-Path $InstallRoot ($Prefix + ".user.js")
if (-not $Offline) {
  try {
    Invoke-WebRequest -Uri ($ReleaseBase + "/" + $Prefix + ".user.js") -OutFile $userJsOut -UseBasicParsing -TimeoutSec 180
    Log ("备用脚本已保存: " + $userJsOut)
  } catch { Log "备用 userscript 下载失败（不影响扩展安装）" }
}

$created = @()
$chromium = @(Find-Chromium)
if ($chromeExt -and $Browser -ne "none" -and $Browser -ne "firefox") {
  if ($chromium.Count -eq 0) {
    Write-Host "未检测到 Chrome / Edge / Brave，可用桌面快捷方式指向你的浏览器 exe 并保留 --load-extension 参数" -ForegroundColor Yellow
  } else {
    $used = @()
    foreach ($exe in $chromium) {
      $label = if ($exe -match "msedge") { "Edge" } elseif ($exe -match "brave") { "Brave" } elseif ($exe -match "Chromium") { "Chromium" } else { "Chrome" }
      if ($used -contains $label) { continue }
      $used += $label
      if ($Browser -eq "auto" -and $label -ne "Chrome" -and $used.Count -gt 1) { continue }
      if ($Browser -ne "auto" -and $Browser -ne "all" -and $Browser -ne $label.ToLower()) { continue }
      $created += Install-Chromium $exe $chromeExt $label
      if ($Browser -eq "auto") { break }
    }
  }
}

if ($firefoxExt -and $Browser -ne "none") {
  $ff = @(Find-Firefox) | Select-Object -First 1
  if ($ff) { $created += Install-Firefox $ff $firefoxExt }
  else { Log "未检测到 Firefox，跳过 Firefox 快捷方式" }
}

Write-Host ""
Write-Host "============================================================" -ForegroundColor Green
Write-Host "  安装完成！" -ForegroundColor Green
Write-Host "  以后从桌面双击【ErosClient-*】快捷方式即可自动带扩展启动" -ForegroundColor Green
Write-Host ("  独立配置目录（不会污染你原来的浏览器）: " + $InstallRoot) -ForegroundColor Green
Write-Host ("  安装日志: " + $LogPath) -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Green
Write-Host ""
if ($env:EROSCLIENT_INSTALLER_NONINTERACTIVE -ne "1") { Read-Host "按回车键关闭" }