/* LoginSpoof 加固专项验证（javascript-testing-patterns）
 * A. 静态接线：护栏 / gate 响应伪造 / 配置重申请 / 可控重载
 * B. vm 行为：401 清空回填、服务端 account 覆盖注入、gate/unlocks 响应伪造
 * C. vm 行为：XHR 兜底伪造、config-request、重载控制
 * D. 父帧：config-request 按当前设置回推（含 guard/reload）
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const C = require('./lib/config');
let fails = 0, passes = 0;
function ok(name, cond, detail) {
  if (cond) { passes++; console.log('PASS ' + name + (detail ? ' :: ' + detail : '')); }
  else { fails++; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}
function read(p) { return (p.includes("/src/") || p.startsWith("src/")) ? C.readSrc(p) : fs.readFileSync(path.join(ROOT, p), 'utf8'); }
const suite = read('src/modules/Misc/AccountSuite.js');
const ext = read('src/mods/extension.js');

console.log('=== A. 静态接线 ===');
ok('guard/reload 设置项', ["k: 'guard'", "k: 'reload'"].every((k) => ext.includes(k)));
ok('buildConfig 下发 guard/reload', /guard:\s*!!opt\('guard'/.test(suite) && /reload:\s*!!opt\('reload'/.test(suite));
ok('config-request 监听', suite.includes("e.data.type !== 'config-request'") && suite.includes("type: 'config-request'"));
ok('Storage 写入护栏', suite.includes('proto.setItem = markHook') && suite.includes('guardStore(JSON.parse'));
ok('401 清空回填', /cfg\.loggedIn && guardState\.snap/.test(suite) && /guardState\.restored \+= 1/.test(suite));
ok('gate 响应伪造', /function fakeGate\(\)/.test(suite) && /cfg\.gate && \/\\\/api\\\/gate/.test(suite));
ok('unlocks 响应伪造', /function fakeUnlocks\(\)/.test(suite) && /\/api\\\/account\\\/unlocks/.test(suite));
ok('XHR 兜底伪造', suite.includes('xp.open = markHook') && suite.includes('xp.send = markHook'));
ok('可控重载', /function applyAndReload\(\)/.test(suite) && suite.includes("e.data.type === 'reload'"));
ok('重载后配置可复原', suite.includes("type: 'config-request'") && suite.includes("e.source.postMessage(msg, GAME_ORIGIN)"));
ok('面板应用并重载按钮', suite.includes("button('应用并重载游戏', true)") && suite.includes('reloadGame()'));

/* ---------------- 沙箱 ---------------- */
function bootGame(opts) {
  opts = opts || {};
  const store = Object.assign({}, opts.store || {});
  const posted = [], fetchCalls = [], xhrCalls = [], timers = [];
  let reloads = 0;
  const listeners = { message: [] };
  function Storage() {}
  Storage.prototype.getItem = function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; };
  Storage.prototype.setItem = function (k, v) { store[k] = String(v); };
  Storage.prototype.removeItem = function (k) { delete store[k]; };
  function Response(body, init) {
    this.body = String(body);
    this.status = (init && init.status) || 200;
    this.ok = this.status >= 200 && this.status < 300;
  }
  Response.prototype.text = function () { return Promise.resolve(this.body); };
  Response.prototype.json = function () { return Promise.resolve(JSON.parse(this.body)); };
  function XHR() { this.readyState = 0; this.status = 0; }
  XHR.prototype.open = function (m, u) { this.method = m; this.url = u; this.readyState = 1; };
  XHR.prototype.send = function () {
    xhrCalls.push(this.url);
    this.readyState = 4; this.status = 404; this.responseText = '{}';
    try { this.onreadystatechange && this.onreadystatechange.call(this, { target: this }); } catch (_) {}
    try { this.onload && this.onload.call(this, { target: this }); } catch (_) {}
  };
  const loc = {
    origin: 'https://www.bilibilitoy.com',
    href: 'https://www.bilibilitoy.com/toy/potatoepic/57267118414848/index.html',
    pathname: '/toy/potatoepic/57267118414848/index.html',
    reload: () => { reloads++; }
  };
  const sandbox = {
    console, Date, JSON, Math, Object, Array, Number, String, Boolean, RegExp, Promise,
    TextEncoder, Uint8Array, DataView, Storage, Response, XMLHttpRequest: XHR,
    URL: function (u) {
      this.origin = 'https://www.bilibilitoy.com';
      this.pathname = '/toy/potatoepic/57267118414848/index.html';
      this.href = String(u || '');
    },
    location: loc,
    localStorage: new Storage(),
    document: { querySelectorAll: () => [], addEventListener: () => {} },
    getMod: () => null,
    setInterval: () => 1, clearInterval: () => {},
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    addEventListener: (t, fn) => { if (!listeners[t]) listeners[t] = []; listeners[t].push(fn); },
    removeEventListener: () => {},
    register: () => {},
    fetch: (u) => { fetchCalls.push(u); return Promise.resolve({ status: 404, text: () => Promise.resolve('{}'), json: () => Promise.resolve({}) }); }
  };
  sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox;
  sandbox.parent = { postMessage: (d) => { posted.push(d); } };
  vm.createContext(sandbox);
  vm.runInContext(suite, sandbox, { filename: 'AccountSuite-hardening.js' });
  return {
    sandbox, store, posted, fetchCalls, xhrCalls, listeners,
    game: sandbox.__erosclientAccountGame,
    emit(msg) {
      (listeners.message || []).forEach((fn) => {
        try { fn({ data: msg, origin: 'https://www.bilibili.com' }); } catch (e) {}
      });
    },
    flush() { const q = timers.splice(0); q.forEach((fn) => { try { fn(); } catch (_) {} }); },
    reloads: () => reloads
  };
}

const CFG = {
  channel: 'erosclient-account', type: 'config', on: true,
  loggedIn: true, super: true, unlocks: true, gate: true,
  net: false, restore: true, forge: true, inject: true,
  guard: true, reload: false
};

(async function main() {
  console.log('\n=== B. Storage 护栏 ===');
  const b = bootGame();
  ok('启动请求配置', b.posted.some((p) => p.type === 'config-request'), JSON.stringify(b.posted.slice(0, 2)));
  b.emit(CFG);
  ok('护栏已安装', b.game.report().hooks >= 4, 'hooks=' + b.game.report().hooks);
  ok('伪装写入存储', b.game.report().configOn === true && !!b.game.report().guard);
  const before = b.game.readStore();
  ok('super/unlocks 注入', before.account && before.account.super === true && before.account.unlocks.follow === true, JSON.stringify(before.account));
  ok('guard 快照存在', !!b.game.report().guard.snap, 'snap=' + JSON.stringify(!!b.game.report().guard.snap));

  /* 模拟 account.api() 401：token/data 被清空 */
  b.sandbox.localStorage.setItem('mcjs-account', JSON.stringify({ token: '', account: null, offline: false }));
  const after401 = b.game.readStore();
  ok('401 清空被回填', after401.token === before.token && !!after401.account && after401.account.super === true,
    'token=' + after401.token + ' super=' + (after401.account && after401.account.super));
  ok('回填计数递增', b.game.report().guard.restored >= 1, 'restored=' + b.game.report().guard.restored);

  /* 模拟 took() 用服务端 account 覆盖 */
  b.sandbox.localStorage.setItem('mcjs-account', JSON.stringify({
    token: 'server-token', account: { uid: 9, name: 'Server', super: false, unlocks: { follow: false, triple: false } }
  }));
  const afterTook = b.game.readStore();
  ok('服务端覆盖被保真注入', afterTook.token === 'server-token' && afterTook.account.super === true
    && afterTook.account.unlocks.follow === true && afterTook.account.name === 'Server',
    JSON.stringify(afterTook.account));

  console.log('\n=== C. 服务端响应伪造 ===');
  const gateRes = await b.sandbox.fetch('https://xz.honghemc.cn:8443/api/gate');
  const gate = await gateRes.json();
  ok('gate 全放行', gate.requireAccount === false && gate.follow === false && gate.triple === false, JSON.stringify(gate));
  ok('fetch 未落真实网络', !b.fetchCalls.some((u) => String(u).includes('/api/gate')), 'calls=' + b.fetchCalls.length);
  const unlockRes = await b.sandbox.fetch('https://xz.honghemc.cn:8443/api/account/unlocks');
  const unlock = await unlockRes.json();
  ok('unlocks 自带 super', !!unlock.account && unlock.account.super === true && unlock.account.unlocks.triple === true, JSON.stringify(unlock.account));
  ok('其它请求放行', await b.sandbox.fetch('https://x/api/other').then((r) => r.status) === 404);

  /* XHR 兜底路径 */
  const x = new b.sandbox.XMLHttpRequest();
  let xhrFired = false;
  x.open('GET', 'https://xz.honghemc.cn:8443/api/gate');
  x.onload = () => { xhrFired = true; };
  x.send();
  ok('XHR gate 伪造生效', xhrFired && JSON.parse(x.responseText).requireAccount === false, 'status=' + x.status);
  ok('XHR 未真发', b.xhrCalls.length === 0, 'calls=' + b.xhrCalls.length);

  console.log('\n=== D. 重载与父帧回推 ===');
  const d = bootGame();
  d.emit(CFG);
  d.emit({ channel: 'erosclient-account', type: 'reload' });
  ok('重载控制帧生效', d.reloads() === 0, 'reload 延迟执行前=' + d.reloads());
  d.flush();
  ok('重载被执行', d.reloads() === 1, 'reloads=' + d.reloads());
  ok('重载计数上报', d.game.report().reloads === 1);

  /* 父帧沙箱：config-request 必须按当前设置回推 */
  const posted = [];
  const settings = {
    mode: 0, loggedIn: 1, super: 1, unlocks: 1, gate: 1, net: 1,
    restore: 1, forge: 1, inject: 1, guard: 1, reload: 0, pushToken: 1,
    transport: 0, farmApi: 1, pseudoUrl: 0, saveToken: 1, applyCookie: 1
  };
  const moduleObj = { name: 'LoginSpoof', on: true, settings: Object.keys(settings).map((k) => ({ k, v: settings[k] })) };
  const body = { appendChild: () => {}, style: {} };
  const psb = {
    console, Date, JSON, Math, Object, Array, Number, String, Boolean, RegExp, Promise,
    TextEncoder, Uint8Array, DataView,
    URL: function (u) {
      const s = String(u || '');
      const isGame = s.indexOf('bilibilitoy.com') >= 0;
      this.origin = isGame ? 'https://www.bilibilitoy.com' : 'https://www.bilibili.com';
      this.pathname = isGame ? '/toy/potatoepic/1/index.html' : '/toy/potatoepic';
      this.href = s;
    },
    location: { origin: 'https://www.bilibili.com', href: 'https://www.bilibili.com/toy/potatoepic', pathname: '/toy/potatoepic' },
    localStorage: (() => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } }; })(),
    document: {
      body, documentElement: body,
      createElement: () => ({ style: {}, appendChild: () => {}, setAttribute: () => {}, addEventListener: () => {}, querySelector: () => null }),
      addEventListener: () => {}, querySelectorAll: () => [{
        src: 'https://www.bilibilitoy.com/toy/potatoepic/1/index.html',
        contentWindow: { postMessage: (m) => { posted.push(m); } }
      }]
    },
    getMod: () => moduleObj,
    setInterval: () => 1, clearInterval: () => {}, setTimeout: () => 1,
    addEventListener: (t, fn) => { if (!psb.__listeners) psb.__listeners = {}; (psb.__listeners[t] || (psb.__listeners[t] = [])).push(fn); },
    removeEventListener: () => {}, register: () => {},
    navigator: { userAgent: 'node' }
  };
  psb.window = psb; psb.self = psb; psb.globalThis = psb;
  psb.parent = psb;
  vm.createContext(psb);
  vm.runInContext(suite, psb, { filename: 'AccountSuite-parent.js' });
  const source = { postMessage: (m) => { posted.push({ direct: true, msg: m }); } };
  (psb.__listeners.message || []).forEach((fn) => {
    try { fn({ data: { channel: 'erosclient-account', type: 'config-request' }, source, origin: 'https://www.bilibilitoy.com' }); } catch (_) {}
  });
  const reply = posted.find((p) => p.direct && p.msg && p.msg.type === 'config');
  ok('父帧回推 config-request', !!reply, JSON.stringify(posted.slice(0, 2)));
  ok('回推含 guard/reload', !!reply && reply.msg.guard === true && reply.msg.reload === false, JSON.stringify(reply && reply.msg));
  ok('回推含 iframe 广播', posted.some((p) => !p.direct && p.type === 'config'));

  console.log('\nRESULT: PASS ' + passes + ' / FAIL ' + fails);
  if (fails) process.exitCode = 1;
})().catch((e) => { console.error(e && e.stack || e); process.exitCode = 1; });
