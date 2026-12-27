#!/usr/bin/env node
/* ErosClient 统一构建入口 —— 一个脚本构建/验证/打包所有版本。
 *
 *   node unified-tools/build.js <command> [options]
 *
 * 命令：
 *   build [opts]    构建当前版本全部产物（user.js / mobile / 4 扩展包 / All.zip）
 *   pack            打 All-Plugins 包（需先 build）
 *   dist, stage-dist 把当前版本 11 个发布资产同步进源码仓库 dist/（含 SHA256SUMS.txt）
 *   verify [name]   跑全套验证（或只跑名字含 name 的单个脚本）
 *   smoke           源码级行为冒烟（不依赖产物）
 *   gen [name]      生成 lab / 模块目录等展示产物
 *   all, onekey     一键完整流水线：build → pack → smoke → verify → dist → doctor → 汇总
 *   list            列出本地产物版本与状态
 *   doctor          自检：版本一致性 / 硬编码残留 / 产物完整性
 *
 * 选项：
 *   -v, --version <ver>  指定版本（写 EROSCLIENT_VERSION 传给所有子脚本）
 *   -h, --help           帮助
 *
 * 设计：版本与路径的唯一真相源是 lib/config.js（源自 segments.json）。
 * 升级版本只改 segments.json 一处，所有子脚本自动跟随；本 CLI 只是调度器。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const TOOLS = __dirname;
let C = require('./lib/config');

/* ---------------------------------------------------------------- 参数解析 */
function parseArgs(argv) {
  const out = { cmd: 'help', version: null, filter: null };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-v' || a === '--version') { out.version = argv[++i]; continue; }
    if (a === '-h' || a === '--help') { out.cmd = 'help'; continue; }
    if (a.startsWith('--version=')) { out.version = a.slice(10); continue; }
    rest.push(a);
  }
  if (rest.length) out.cmd = rest[0];
  if (rest.length > 1) out.filter = rest[1];
  return out;
}

/* 子进程环境：把选定版本传给所有子脚本（它们都从 lib/config 读） */
function childEnv(version) {
  const env = Object.assign({}, process.env);
  if (version) env.EROSCLIENT_VERSION = C.normalizeVersion(version);
  return env;
}

function run(script, args, env) {
  const r = spawnSync(process.execPath, [path.join(TOOLS, script)].concat(args || []), {
    stdio: 'inherit', env: env || childEnv(null), cwd: C.ROOT
  });
  return r.status == null ? 1 : r.status;
}

/* ---------------------------------------------------------------- 脚本清单 */
const VERIFY = [
  'verify-build-cli.js', 'verify-unified.js', 'smoke-unified.js', 'verify-rise.js', 'smoke-skins.js',
  'verify-clickgui-state.js', 'verify-rise-hud.js', 'verify-lowend.js',
  'verify-mobile-cn.js', 'verify-account-suite.js', 'verify-loginspoof-fix.js',
  'verify-loginspoof-hardening.js', 'verify-loginspoof-cloak.js',
  'verify-visual-extra.js', 'verify-ui-robustness.js', 'verify-al-gradient.js',
  'verify-arraylist-visible.js', 'verify-arraylist-perf.js', 'verify-clickgui-default.js',
  'verify-al-scale-rebound.js', 'verify-slider-drag.js', 'verify-hit-coords.js', 'verify-hardening.js',
  'verify-storage-guard.js', 'verify-extension-manifest.js',
  'verify-condition-gates.js', 'verify-feature-enhance.js', 'verify-installer.js',
  'verify-perf-pro.js', 'verify-client-cat.js', 'verify-p2p-exploit.js',
  'verify-net-sniffer.js', 'verify-net-dump-analyzer.js', 'verify-bridge-runtime.js',
  'verify-rise-lowend.js', 'verify-vesper-geom.js', 'verify-impl-fill.js',
  'verify-mobile-friendly.js', 'verify-game-sync.js',
  'verify-rise-r301.js', 'verify-nextgen-render.js', 'verify-otasign.js',
  'verify-module-health.js', 'verify-v105-hud-mobile.js', 'verify-creativeinv.js',
  'verify-clickgui-scroll.js', 'verify-keybinds.js', 'verify-fashion-modules.js',
  'verify-real-account.js', 'verify-creative-fallback.js'
];
const GEN = [
  'gen-module-catalog.js', 'gen-mobile-lab.js', 'gen-mobile-friendly-lab.js',
  'gen-desktop-isolation-lab.js', 'gen-rise-lab.js', 'gen-rise-lab-theme.js',
  'gen-rise-hud-lab.js', 'gen-promo-showcase.js'
];

/* ---------------------------------------------------------------- 命令实现 */
function cmdBuild(version) {
  console.log('[build] version = ' + C.normalizeVersion(version || C.VERSION));
  return run('build-unified.js', [], childEnv(version));
}

function cmdPack(version) {
  console.log('[pack] version = ' + C.normalizeVersion(version || C.VERSION));
  const r = run('pack-all-plugins.js', [], childEnv(version));
  if (r) return r;
  return run('gen-installer.js', [], childEnv(version));
}

function cmdDist(version) {
  console.log('[dist] stage into source repo, version = ' + C.normalizeVersion(version || C.VERSION));
  return run('stage-dist.js', [], childEnv(version));
}

/* 已知历史失败清单：断言对源码行/空白敏感的历史遗留项。
 * verify-rise-lowend.js 的 CRLF/LF 脆弱断言已修复（归一换行符后比对），
 * 现已全通过，故从清单移除，恢复验证完整性。当前无 known-legacy 项。 */
const KNOWN_LEGACY_FAIL = new Set([]);

function verifyScript(script, env) {
  const r = spawnSync(process.execPath, [path.join(TOOLS, script)], {
    encoding: 'utf8', env: env, cwd: C.ROOT
  });
  const out = (r.stdout || '') + (r.stderr || '');
  process.stdout.write(out);
  const hasFail = /(^|\n)\s*(RESULT: PASS \d+ \/ FAIL [1-9]|(RISE|RISE HUD|LOWEND|MOBILE\/CN|MOBILE-FRIENDLY|P2P EXPLOIT|VESPER GEOM) FAILURES [1-9]|FAILURES: [1-9]|\d+ fail\b)/i.test(out);
  const code = r.status == null ? 1 : r.status;
  return { ok: !hasFail && code === 0, known: KNOWN_LEGACY_FAIL.has(script), code, hasFail };
}

function cmdVerify(version, filter) {
  const env = childEnv(version);
  const list = filter ? VERIFY.filter((s) => s.includes(filter)) : VERIFY;
  if (!list.length) { console.error('[verify] 无匹配脚本: ' + filter); return 1; }
  console.log('[verify] ' + list.length + ' scripts, version = ' + C.normalizeVersion(version || C.VERSION));
  let pass = 0, fail = 0, known = 0;
  for (const s of list) {
    const r = verifyScript(s, env);
    if (r.ok) pass++;
    else if (r.known) { known++; console.log('[verify] KNOWN-LEGACY: ' + s + ' (历史脆弱断言, 非本次回归)'); }
    else { fail++; console.error('[verify] FAILED: ' + s + ' (exit ' + r.code + ')'); }
  }
  console.log('[verify] RESULT ' + pass + ' pass / ' + fail + ' fail' + (known ? ' / ' + known + ' known-legacy' : ''));
  return fail ? 1 : 0;
}

function cmdSmoke(env) {
  return run('smoke-unified.js', [], env);
}

function cmdGen(version, filter) {
  const env = childEnv(version);
  const list = filter ? GEN.filter((s) => s.includes(filter)) : GEN;
  if (!list.length) { console.error('[gen] 无匹配脚本: ' + filter); return 1; }
  console.log('[gen] ' + list.length + ' generators');
  let fail = 0;
  for (const s of list) if (run(s, [], env) !== 0) fail++;
  return fail ? 1 : 0;
}

/* 一键完整流水线：任一环节失败即短路，最后统一汇总各阶段退出码。 */
function summarizePipeline(steps, t0, code) {
  console.log('\n[onekey] ===== 一键流水线汇总 =====');
  for (const [name, c] of steps) {
    console.log('  ' + (c === 0 ? 'OK  ' : 'FAIL') + ' ' + name + ' (exit ' + c + ')');
  }
  console.log('[onekey] 耗时 ' + ((Date.now() - t0) / 1000).toFixed(1) + 's, 结果 ' + (code ? 'FAIL' : 'OK'));
  return code;
}

function cmdAll(version) {
  const steps = [];
  const t0 = Date.now();
  let code = cmdBuild(version);
  steps.push(['build', code]);
  if (code) return summarizePipeline(steps, t0, code);
  code = cmdPack(version);
  steps.push(['pack', code]);
  if (code) return summarizePipeline(steps, t0, code);
  code = cmdSmoke(childEnv(version));
  steps.push(['smoke', code]);
  if (code) return summarizePipeline(steps, t0, code);
  code = cmdVerify(version, null);
  steps.push(['verify', code]);
  if (code) return summarizePipeline(steps, t0, code);
  code = cmdDist(version);
  steps.push(['dist', code]);
  if (code) return summarizePipeline(steps, t0, code);
  code = cmdDoctor();
  steps.push(['doctor', code]);
  return summarizePipeline(steps, t0, code);
}

function cmdList() {
  const root = C.ROOT;
  const dirs = fs.readdirSync(root).filter((n) => /^(erosclient|solstice)-\d+\.\d+/.test(n) && fs.statSync(path.join(root, n)).isDirectory()).sort();
  console.log('版本源(segments.json): ' + C.SEGS.version);
  console.log('本地产物目录:');
  for (const d of dirs) {
    const p = path.join(root, d);
    const js = fs.readdirSync(p).filter((f) => f.endsWith('.user.js'));
    const zips = fs.readdirSync(p).filter((f) => f.endsWith('.zip'));
    console.log('  ' + d + '  userscripts=' + js.length + ' zips=' + zips.length + (d === C.OUT_NAME ? '  <= current' : ''));
  }
  return 0;
}

function cmdDoctor() {
  let fail = 0;
  const ok = (label, cond) => { console.log((cond ? '  OK   ' : '  FAIL ') + label); if (!cond) fail++; };

  console.log('[doctor] 版本一致性');
  ok('config.VERSION == segments.version (无 env 覆盖时)',
    !process.env.EROSCLIENT_VERSION || C.normalizeVersion(process.env.EROSCLIENT_VERSION) === C.VERSION);

  console.log('[doctor] 硬编码残留检查（可执行代码，排除注释与一次性工具）');
  // 一次性历史工具：extract-unified 的输入是固定的 1.9.26 源产物（非当前版本输出）；
  // build.js 自身的 doctor 正则与帮助文本含版本号示例，属自身豁免。
  const EXEMPT = new Set(['build.js', 'extract-unified.js', 'verify-build-cli.js']);
  const files = fs.readdirSync(TOOLS).filter((f) => f.endsWith('.js') && !EXEMPT.has(f));
  const pinned = [];
  const re = /erosclient-\d+\.\d+\.\d+|ErosClient-v\d+\.\d+\.\d+|H:[\\/]Opencode/;
  for (const f of files) {
    const lines = fs.readFileSync(path.join(TOOLS, f), 'utf8').split('\n');
    for (const line of lines) {
      const t = line.trim();
      if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) continue; // 注释行豁免
      if (re.test(line)) { pinned.push(f); break; }
    }
  }
  ok('无写死版本/盘符的脚本', pinned.length === 0);
  if (pinned.length) console.log('        ' + pinned.join(', '));

  console.log('[doctor] 产物完整性（当前版本）');
  const need = [C.USER, C.MOBILE].concat(C.VARIANTS.map((v) => C.asset(v))).concat([
    C.allZip(),
    path.join(C.OUT, C.USER_PREFIX + '-Installer.zip'),
    path.join(C.OUT, C.USER_PREFIX + '-Installer.sh'),
    path.join(C.OUT, C.USER_PREFIX + '-Installer.ps1'),
    path.join(C.OUT, C.USER_PREFIX + '-QuickInstall.bat')
  ]);
  for (const f of need) ok(path.basename(f), fs.existsSync(f));

  console.log('[doctor] 仓库内构建副本一致性（dist/）');
  const distDir = path.join(C.ROOT, 'dist');
  const sumsFile = path.join(distDir, 'SHA256SUMS.txt');
  const sums = new Map();
  if (fs.existsSync(sumsFile)) {
    for (const line of fs.readFileSync(sumsFile, 'utf8').split('\n')) {
      const m = /^([a-f0-9]{64})\s+(\S+)$/.exec(line.trim());
      if (m) sums.set(m[2], m[1]);
    }
  }
  ok('dist/SHA256SUMS.txt 存在且含全部资产', sums.size === need.length);
  const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
  for (const f of need) {
    const dst = path.join(distDir, path.basename(f));
    const name = path.basename(f);
    ok('dist/' + name, fs.existsSync(f) && fs.existsSync(dst)
      && sha(f) === sha(dst) && sums.get(name) === sha(f));
  }
  const stale = fs.existsSync(distDir)
    ? fs.readdirSync(distDir).filter((n) => n !== 'SHA256SUMS.txt' && !need.some((f) => path.basename(f) === n))
    : [];
  ok('dist/ 无过期资产副本', stale.length === 0);
  if (stale.length) console.log('        ' + stale.join(', '));

  console.log('[doctor] 外围设施一致性');
  const rootRead = (f) => {
    const p = path.join(C.ROOT, f);
    return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
  };
  const docV = C.SEGS.version;
  const readme = rootRead('README.md');
  const changelog = rootRead('CHANGELOG.md');
  const readmeTxt = rootRead('README.txt');
  const contributing = rootRead('CONTRIBUTING.md');
  const legacyBat = rootRead(path.join('erosclient-unified', 'build.bat'));
  ok('README.md / CHANGELOG.md / README.txt 版本同步',
    readme.includes('当前版本：**' + docV + '**') &&
    changelog.includes('## ' + docV + '（正式发版）') &&
    readmeTxt.includes('ErosClient v' + docV) && !readmeTxt.includes('solstice-unified'));
  ok('CONTRIBUTING.md 指向统一一键流水线',
    contributing.includes('build.js all') && !contributing.includes('zip-erosclient-1926.py'));
  ok('一键入口齐全且兼容入口委托',
    ['build-all.bat', 'build-all.sh', path.join('erosclient-unified', 'build.bat')]
      .every((f) => fs.existsSync(path.join(C.ROOT, f))) && legacyBat.includes('build-all.bat'));
  ok('版本文档齐全 / zip 工具已统一收拢',
    [docV + '-版本总览.md', docV + '-自动安装器.md', '交付总览.md']
      .every((f) => fs.existsSync(path.join(C.DOCS, f))) &&
    fs.existsSync(path.join(TOOLS, 'zip-dir.py')) &&
    !fs.existsSync(path.join(C.ROOT, 'zip-erosclient-1926.py')) &&
    !fs.existsSync(path.join(C.ROOT, 'zip-solstice-1926.py')));

  console.log('[doctor] RESULT ' + (fail ? 'FAIL ' + fail : 'OK'));
  return fail ? 1 : 0;
}

function help() {
  console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace(/^\/\*!/, '').trim());
}

/* ---------------------------------------------------------------- 派发 */
function main() {
  const a = parseArgs(process.argv.slice(2));
  // --version 必须在进程内生效：清缓存重载 config，使 doctor 的产物路径也跟随覆盖版本
  const env = childEnv(a.version);
  if (a.version) {
    process.env.EROSCLIENT_VERSION = C.normalizeVersion(a.version);
    delete require.cache[require.resolve('./lib/config')];
    C = require('./lib/config');
  }
  const V = C.normalizeVersion(a.version || C.VERSION);
  let code = 0;
  switch (a.cmd) {
    case 'build': code = cmdBuild(a.version); break;
    case 'pack': code = cmdPack(a.version); break;
    case 'dist':
    case 'stage-dist': code = cmdDist(a.version); break;
    case 'verify': code = cmdVerify(a.version, a.filter); break;
    case 'smoke': code = cmdSmoke(env); break;
    case 'gen': code = cmdGen(a.version, a.filter); break;
    case 'all':
    case 'onekey': code = cmdAll(a.version); break;
    case 'list': code = cmdList(); break;
    case 'doctor': code = cmdDoctor(); break;
    default: help(); code = 0;
  }
  console.log('[build.js] ' + a.cmd + (a.version ? ' @ ' + V : '') + ' -> exit ' + code);
  process.exit(code);
}

main();
