/* 专项验证：四套扩展包的 manifest 合法性与 MAIN world 注入链完整性。
 * 覆盖 Firefox service_worker 被禁用、MV2 残留 MV3 键、MV3 指向 stub 后台
 * 以及 MV2 无 world:"MAIN" 导致的注入失效。 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');
const C = require('./lib/config');

let pass = 0, fail = 0;
function ok(name, cond, detail) {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}

const V = C.VERSION;
const OUT = C.OUT;
const TMP = path.join(require('os').tmpdir(), 'eros_ext_verify_' + V.replace(/\./g, ''));
fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });

const VARIANTS = ['chrome', 'firefox', 'mobile', 'mv2'];
const bundles = {};

for (const v of VARIANTS) {
  const z = path.join(OUT, C.assetName(v));
  ok(v + ' zip 存在', fs.existsSync(z));
  if (!fs.existsSync(z)) continue;
  const dest = path.join(TMP, v);
  fs.mkdirSync(dest, { recursive: true });
  execFileSync('unzip', ['-q', '-o', z, '-d', dest], { stdio: 'pipe' });
  const root = path.join(dest, 'ErosClient-v' + V + '-' + v);
  const mf = path.join(root, 'manifest.json');
  ok(v + ' 顶层 manifest 存在', fs.existsSync(mf));
  if (!fs.existsSync(mf)) continue;
  const j = JSON.parse(fs.readFileSync(mf, 'utf8'));
  bundles[v] = { j, root };
  ok(v + ' version 与版本源一致', j.version === V, j.version);
}

/* ---------- Chrome：MV3 原生 MAIN world + 完整 service_worker ---------- */
if (bundles.chrome) {
  const { j, root } = bundles.chrome;
  ok('chrome MV3', j.manifest_version === 3);
  ok('chrome 使用 action（非 browser_action）', !!j.action && !j.browser_action);
  ok('chrome 无 service_worker 禁用风险且指向完整后台',
    !!(j.background && j.background.service_worker === 'background-360.js'));
  const bg = path.join(root, 'background-360.js');
  ok('chrome background-360.js 存在且含 cookie bridge',
    fs.existsSync(bg) && fs.readFileSync(bg, 'utf8').includes('erosclient-bili-http'));
  ok('chrome host_permissions 齐备',
    Array.isArray(j.host_permissions) && j.host_permissions.some((h) => h.includes('127.0.0.1:8844')));
  const cs = (j.content_scripts || [])[0] || {};
  ok('chrome content_scripts 使用 world=MAIN 注入 bundle',
    cs.world === 'MAIN' && Array.isArray(cs.js) && cs.js.includes('__bundle-ui.js') && cs.js.includes('__bundle-game.js'));
  const frameCs = (j.content_scripts || []).find((x) =>
    Array.isArray(x.matches) && x.matches.includes('https://www.bilibilitoy.com/toy/potatoepic/*'));
  ok('chrome 注入 bilibilitoy 游戏帧 game bundle（G 键/GodMode 生效前提）',
    Boolean(frameCs) && frameCs.world === 'MAIN' && frameCs.all_frames === true
    && Array.isArray(frameCs.js) && frameCs.js.length === 1 && frameCs.js[0] === '__bundle-game.js'
    && j.host_permissions.includes('https://*.bilibilitoy.com/*'));
}

/* ---------- Firefox / Mobile / MV2：严格 MV2 + MAIN world 注入桥 ---------- */
for (const v of ['firefox', 'mobile', 'mv2']) {
  if (!bundles[v]) continue;
  const { j, root } = bundles[v];
  ok(v + ' MV2（避开 service_worker 禁用）', j.manifest_version === 2);
  ok(v + ' background.scripts 存在（非 service_worker）',
    !!(j.background && Array.isArray(j.background.scripts) && !j.background.service_worker));
  const bgName = j.background && j.background.scripts && j.background.scripts[0];
  const bg = bgName ? path.join(root, bgName) : '';
  ok(v + ' 后台脚本存在且含 cookie bridge',
    !!bg && fs.existsSync(bg) && fs.readFileSync(bg, 'utf8').includes('erosclient-bili-http'), bgName);
  ok(v + ' 使用 browser_action（无 action）', !!j.browser_action && !j.action);
  ok(v + ' 无 MV3-only host_permissions', !('host_permissions' in j));
  ok(v + ' permissions 含 cookies 与 host',
    Array.isArray(j.permissions) && j.permissions.includes('cookies')
    && j.permissions.some((h) => h.includes('127.0.0.1:8844')));
  const war = j.web_accessible_resources;
  ok(v + ' web_accessible_resources 为字符串数组（MV2 schema）',
    Array.isArray(war) && war.every((x) => typeof x === 'string'));
  for (const need of ['extension/ext-bridge.js', '__bundle-ui.js', '__bundle-game.js']) {
    ok(v + ' war 声明 ' + need, Array.isArray(war) && war.includes(need));
    ok(v + ' 文件存在 ' + need, fs.existsSync(path.join(root, need)));
  }
  const cs = (j.content_scripts || [])[0] || {};
  ok(v + ' content_scripts 无 world 字段', !('world' in cs));
  ok(v + ' content_scripts 引导 page-injector.js',
    Array.isArray(cs.js) && cs.js.length === 1 && cs.js[0] === 'extension/page-injector.js');
  ok(v + ' page-injector.js 存在且含顺序注入', (() => {
    const p = path.join(root, 'extension/page-injector.js');
    if (!fs.existsSync(p)) return false;
    const s = fs.readFileSync(p, 'utf8');
    return s.includes('ext-bridge.js') && s.includes('__bundle-ui.js') && s.includes('__bundle-game.js')
      && s.includes('R.sendMessage');
  })());
  ok(v + ' ext-bridge.js 存在且提供 getURL/sendMessage', (() => {
    const p = path.join(root, 'extension/ext-bridge.js');
    if (!fs.existsSync(p)) return false;
    const s = fs.readFileSync(p, 'utf8');
    return s.includes('getURL') && s.includes('sendMessage') && s.includes('currentScript');
  })());
}

/* ---------- 行为级：MAIN world 桥与隔离世界转发闭环 ---------- */
if (bundles.firefox) {
  const bridgeSrc = fs.readFileSync(path.join(bundles.firefox.root, 'extension/ext-bridge.js'), 'utf8');
  const injectorSrc = fs.readFileSync(path.join(bundles.firefox.root, 'extension/page-injector.js'), 'utf8');

  const bus = [];
  const mainWin = {
    postMessage: (d) => bus.push({ side: 'main', data: d }),
    addEventListener: (t, fn) => { if (t === 'message') mainWin._on = fn; },
    chrome: undefined,
    document: { currentScript: { src: 'moz-extension://abc123/extension/ext-bridge.js' } }
  };
  mainWin.setTimeout = (fn) => { fn(); return 1; };
  mainWin.clearTimeout = () => {};
  mainWin.window = mainWin; mainWin.self = mainWin;
  vm.createContext(mainWin);
  vm.runInContext(bridgeSrc, mainWin, { filename: 'ext-bridge.js' });
  ok('行为级：MAIN world 补齐 chrome.runtime',
    !!(mainWin.chrome && mainWin.chrome.runtime && mainWin.chrome.runtime.getURL));
  ok('行为级：getURL 返回 moz-extension 前缀',
    mainWin.chrome.runtime.getURL('__bundle-ui.js') === 'moz-extension://abc123/__bundle-ui.js');

  const isoWin = {
    postMessage: (d) => bus.push({ side: 'iso', data: d }),
    addEventListener: (t, fn) => { if (t === 'message') isoWin._on = fn; },
    MutationObserver: function () { this.observe = () => {}; this.disconnect = () => {}; },
    document: { documentElement: { appendChild: () => {} }, head: null, createElement: () => ({}) },
    chrome: { runtime: { getURL: (p) => 'moz-extension://abc123/' + p, sendMessage: (msg, cb) => cb({ ok: true, echo: msg.type }) } }
  };
  isoWin.window = isoWin; isoWin.self = isoWin;
  vm.createContext(isoWin);
  vm.runInContext(injectorSrc, isoWin, { filename: 'page-injector.js' });

  /* MAIN world 发出请求 → 隔离世界转发 → 回传响应 */
  let reply = null;
  mainWin.chrome.runtime.sendMessage({ type: 'erosclient-bili-http' }, (r) => { reply = r; });
  const req = bus.find((b) => b.side === 'main' && b.data && b.data.dir === 'req');
  ok('行为级：MAIN world 发出 runtime 请求', !!req, String(bus.length));
  if (req) {
    const isoProxy = vm.runInContext('window', isoWin);
    const mainProxy = vm.runInContext('window', mainWin);
    isoWin._on({ source: isoProxy, data: req.data });
    const res = bus.find((b) => b.side === 'iso' && b.data && b.data.dir === 'res');
    ok('行为级：隔离世界转发到扩展后台', !!res);
    if (res) mainWin._on({ source: mainProxy, data: res.data });
    ok('行为级：响应回到 MAIN world 回调', !!(reply && reply.ok === true), JSON.stringify(reply));
  }
}

/* ---------- All.zip 汇总完整 ---------- */
const allZip = path.join(OUT, 'ErosClient-v' + V + '-All.zip');
if (fs.existsSync(allZip)) {
  const listing = execFileSync('unzip', ['-Z1', allZip], { encoding: 'utf8' });
  ok('All.zip 含 4 个变体 zip', VARIANTS.every((v) => listing.includes('ErosClient-v' + V + '-' + v + '.zip')));
}

console.log('\nRESULT: ' + pass + ' PASS / ' + fail + ' FAIL');
fs.rmSync(TMP, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
