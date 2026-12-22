/* 自动安装扩展脚本专项验证：版本派生、脚本语法、跨平台安装机制与单包完整性。
 * 运行：node unified-tools/verify-installer.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { spawnSync } = require('child_process');
const C = require('./lib/config');

let pass = 0, fail = 0;
function ok(label, cond, detail) {
  if (cond) { pass++; console.log('PASS ' + label); }
  else { fail++; console.log('FAIL ' + label + (detail ? ' :: ' + detail : '')); }
}

const V = C.VERSION;
const TAG = 'v' + V;
const P = C.USER_PREFIX;
const OUT = C.OUT;
const zipPath = path.join(OUT, P + '-Installer.zip');
const ps1Path = path.join(OUT, P + '-Installer.ps1');
const shPath = path.join(OUT, P + '-Installer.sh');
const quickPath = path.join(OUT, P + '-QuickInstall.bat');

/* A. 产物齐全 */
ok('Installer.zip 存在', fs.existsSync(zipPath));
ok('Installer.ps1 存在', fs.existsSync(ps1Path));
ok('Installer.sh 存在', fs.existsSync(shPath));
ok('QuickInstall.bat 存在', fs.existsSync(quickPath));
if (![zipPath, ps1Path, shPath, quickPath].every((f) => fs.existsSync(f))) {
  console.log('\nRESULT: PASS ' + pass + ' / FAIL ' + fail);
  process.exit(1);
}

/* B. 读取 ZIP（store 模式，与 gen-installer 对应） */
const zbuf = fs.readFileSync(zipPath);
const entries = {};
let off = 0;
while (off + 4 <= zbuf.length && zbuf.readUInt32LE(off) === 0x04034b50) {
  const method = zbuf.readUInt16LE(off + 8);
  const csize = zbuf.readUInt32LE(off + 18);
  const nameLen = zbuf.readUInt16LE(off + 26);
  const extraLen = zbuf.readUInt16LE(off + 28);
  const name = zbuf.slice(off + 30, off + 30 + nameLen).toString('utf8');
  const dataStart = off + 30 + nameLen + extraLen;
  let data = zbuf.slice(dataStart, dataStart + csize);
  if (method === 8) data = zlib.inflateRawSync(data);
  entries[name] = data;
  off = dataStart + csize;
}
const names = Object.keys(entries);
ok('zip 含 4 个文件', names.length === 4, names.join(','));
ok('zip 含 一键安装.bat', !!entries['\u4e00\u952e\u5b89\u88c5.bat']);
ok('zip 含 使用说明.txt', !!entries['\u4f7f\u7528\u8bf4\u660e.txt']);
ok('zip 含同版本 ps1', !!entries[P + '-Installer.ps1']);
ok('zip 含同版本 sh', !!entries[P + '-Installer.sh']);

const quick = entries['\u4e00\u952e\u5b89\u88c5.bat'] || Buffer.alloc(0);
const ps1Buf = entries[P + '-Installer.ps1'] || Buffer.alloc(0);
const shBuf = entries[P + '-Installer.sh'] || Buffer.alloc(0);
const ps1 = ps1Buf.toString('utf8');
const sh = shBuf.toString('utf8');

/* C. 编码与语法 */
ok('一键安装.bat 纯 ASCII（避免 GBK/UTF-8 乱码）', quick.every((b) => b < 128));
ok('一键安装.bat 使用 CRLF', quick.toString('latin1').includes('\r\n'));
ok('一键安装.bat 指向同版本 ps1', quick.toString('ascii').includes(P + '-Installer.ps1'));
ok('ps1 带 UTF-8 BOM（PS 5.1 中文正确）', ps1Buf[0] === 0xef && ps1Buf[1] === 0xbb && ps1Buf[2] === 0xbf);
ok('ps1 与独立产物一致', Buffer.compare(ps1Buf, fs.readFileSync(ps1Path)) === 0);
ok('sh 与独立产物一致', Buffer.compare(shBuf, fs.readFileSync(shPath)) === 0);

const psCheck = spawnSync('powershell', ['-NoProfile', '-Command',
  '$t=$null;$e=$null;[System.Management.Automation.Language.Parser]::ParseFile(' +
  JSON.stringify(ps1Path) + ',[ref]$t,[ref]$e)|Out-Null;if($e.Count){$e|%{$_.Message};exit 1}'],
  { encoding: 'utf8' });
ok('ps1 通过 PowerShell Parser', psCheck.status === 0, (psCheck.stdout || '') + (psCheck.stderr || ''));

const shCheck = spawnSync('bash', ['-n', shPath], { encoding: 'utf8' });
ok('sh 通过 bash -n', shCheck.status === 0, shCheck.stderr || '');

/* D. Windows 安装机制完整性 */
for (const [label, needle] of [
  ['版本派生正确', '$Version = "' + V + '"'],
  ['Release 地址派生正确', '$ReleaseBase = "https://github.com/NinefCJ/ErosClient-PotatoEpic/releases/download/' + TAG + '"'],
  ['优先使用同目录安装包', '$local = Join-Path $ScriptDir $name'],
  ['支持离线缓存', '$cached = Join-Path $ZipCache $name'],
  ['解压去顶层目录', 'Test-Path -LiteralPath (Join-Path $_.FullName "manifest.json")'],
  ['独立 user-data-dir', '--user-data-dir='],
  ['加载解压后的扩展', '--load-extension='],
  ['检测 Chrome/Edge/Brave', 'function Find-Chromium'],
  ['检测 Firefox', 'function Find-Firefox'],
  ['创建桌面快捷方式', 'function New-Shortcut'],
  ['Firefox 解除签名校验', 'xpinstall.signatures.required'],
  ['Firefox about:debugging 引导', 'about:debugging#/runtime/this-firefox'],
  ['自动拉起浏览器', 'Start-Process -FilePath $exe'],
  ['避免进度条污染输出', '$ProgressPreference = "SilentlyContinue"'],
  ['中文一键提示', '全程自动，不需要懂任何技术']
]) {
  ok('ps1: ' + label, ps1.includes(needle), needle);
}
ok('ps1: Release tag 派生正确', ps1.includes('$Tag = "' + TAG + '"'));

/* E. macOS / Linux 安装机制 */
for (const [label, needle] of [
  ['版本派生正确', 'VERSION="' + V + '"'],
  ['同目录包优先', 'if [ -f "$DIR/$name" ]'],
  ['解压去顶层目录', '-name manifest.json -print -quit'],
  ['独立 user-data-dir', '--user-data-dir="$PROFILE"'],
  ['加载解压后的扩展', '--load-extension="$EXT_DIR"'],
  ['macOS 应用检测', '/Applications/$b.app'],
  ['Linux 命令检测', 'command -v "$b"']
]) {
  ok('sh: ' + label, sh.includes(needle), needle);
}

/* F. 无过期版本残留 */
const oldVersions = ['1.0.0', '1.0.1', '1.0.2'].filter((x) => x !== V);
const allText = ps1 + '\n' + sh + '\n' + quick.toString('latin1');
ok('安装脚本无旧版本残留', !oldVersions.some((x) => allText.includes(x)), oldVersions.join(','));

console.log('\nRESULT: PASS ' + pass + ' / FAIL ' + fail);
process.exit(fail ? 1 : 0);
