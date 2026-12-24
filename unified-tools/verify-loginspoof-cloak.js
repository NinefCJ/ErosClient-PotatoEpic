/* LoginSpoof Cloak Account Sync 专项验证（javascript-testing-patterns）
 * 背景：游戏 took() 会先用服务端 account 覆盖内存 Account.data，再 save()。
 *       旧实现只在 localStorage.setItem 层做护栏，挡不住内存污染。
 * 本轮：在网络响应层伪造 took() 的三条自动同步入口 /me /update /gift，
 *       同时严格排除真登录签发 /bili /code。
 *
 * A. 静态接线：cloak 设置 / buildConfig / hookKind / fakeReply
 * B. vm 行为：/me /update /gift 响应自带 super/unlocks，且不落真实网络
 * C. vm 行为：/bili /code 登录入口「不」被伪造（Register 模式仍能拿真 token）
 * D. vm 行为：身份 id 保真（避免 bvOnce reload 循环）、计数上报、cloak 关闭回滚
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
ok('cloak 设置项', ext.includes("k: 'cloak'"));
ok('buildConfig 下发 cloak', /cloak:\s*!!opt\('cloak'/.test(suite));
ok('cfg 默认 cloak', /cloak:\s*true/.test(suite));
ok('fakeMe 存在', /function fakeMe\(\)/.test(suite) && /guardState\.meForged \+= 1/.test(suite));
ok('fakeUpdate 存在', /function fakeUpdate\(\)/.test(suite) && /guardState\.updateForged \+= 1/.test(suite));
ok('fakeGift 存在', /function fakeGift\(\)/.test(suite) && /guardState\.giftForged \+= 1/.test(suite));
ok('fakeReply 分派三条新入口', ['me', 'update', 'gift'].every((k) => new RegExp("kind === '" + k + "'").test(suite)));
ok('hookKind 匹配 /me', /\/api\\\/account\\\/me/.test(suite));
ok('hookKind 匹配 /update', /\/api\\\/account\\\/update/.test(suite));
ok('hookKind 匹配 /gift\/mods', /\/api\\\/account\\\/gift\\\/mods/.test(suite));
ok('未伪造 /bili 登录入口', !/\/api\\\/account\\\/bili/.test(suite.slice(suite.indexOf('function hookKind'), suite.indexOf('function markHook'))));
ok('未伪造 /code 登录入口', !/\/api\\\/account\\\/code/.test(suite.slice(suite.indexOf('function hookKind'), suite.indexOf('function markHook'))));
ok('spoofAccount 保留 id/uid', /d\.id == null && d\.uid != null\) d\.id = d\.uid/.test(suite) && /d\.uid == null && d\.id != null\) d\.uid = d\.id/.test(suite));
ok('spoofAccount 以真实 account 为底', /const d = src \? Object\.assign\(\{\}, src\) : fakeAccount\(\)/.test(suite));
ok('启动先建快照', /try \{ remember\(readStore\(\)\); \}/.test(suite));
ok('cloak 上报', /cloak:\s*\{/.test(suite) && /guardState\.meForged \+ guardState\.updateForged \+ guardState\.giftForged/.test(suite));

/* ---------------- 沙箱 ---------------- */
function bootGame(opts) {
  opts = opts || {};
  const store = Object.assign({}, opts.store || {});
  const posted = [], fetchCalls = [], timers = [];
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
    this.readyState = 4; this.status = 404; this.responseText = '{}';
    try { this.onreadystatechange && this.onreadystatechange.call(this, { target: this }); } catch (_) {}
    try { this.onload && this.onload.call(this, { target: this }); } catch (_) {}
  };
  const loc = {
    origin: 'https://www.bilibilitoy.com',
    href: 'https://www.bilibilitoy.com/toy/potatoepic/57267118414848/index.html',
    pathname: '/toy/potatoepic/57267118414848/index.html',
    reload: () => {}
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
    removeEventListener: () => {}, register: () => {},
    fetch: (u) => { fetchCalls.push(u); return Promise.resolve({ status: 404, text: () => Promise.resolve('{}'), json: () => Promise.resolve({}) }); }
  };
  sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox;
  sandbox.parent = { postMessage: () => {} };
  vm.createContext(sandbox);
  vm.runInContext(suite, sandbox, { filename: 'AccountSuite-cloak.js' });
  return {
    sandbox, store, posted, fetchCalls, listeners,
    game: sandbox.__erosclientAccountGame,
    emit(msg) {
      (listeners.message || []).forEach((fn) => {
        try { fn({ data: msg, origin: 'https://www.bilibili.com' }); } catch (e) {}
      });
    },
    flush() { const q = timers.splice(0); q.forEach((fn) => { try { fn(); } catch (_) {} }); }
  };
}

const CFG_BASE = {
  channel: 'erosclient-account', type: 'config', on: true,
  loggedIn: true, super: true, unlocks: true, gate: true,
  net: false, restore: true, forge: true, inject: true,
  guard: true, reload: false, cloak: true
};

(async function main() {
  console.log('\n=== B. 三条 took() 同步入口伪造 ===');
  const b = bootGame({ store: { 'mcjs-account': JSON.stringify({
    token: 'tok-real', account: { uid: 4242, id: 4242, name: 'RealName', super: false,
      unlocks: { follow: false, triple: false } }, offline: false
  }) } });
  b.emit(CFG_BASE);
  ok('cloak 激活', b.game.report().cloak.active === true, JSON.stringify(b.game.report().cloak));

  const meRes = await b.sandbox.fetch('https://xz.honghemc.cn:8443/api/account/me');
  const me = await meRes.json();
  ok('/me 自带 super/unlocks', !!me.account && me.account.super === true && me.account.unlocks.follow === true && me.account.unlocks.triple === true,
    JSON.stringify(me.account));
  ok('/me 身份 id 保真', me.account.id === 4242 && me.account.uid === 4242, 'id=' + me.account.id + ' uid=' + me.account.uid);
  ok('/me 未落真实网络', !b.fetchCalls.some((u) => String(u).includes('/api/account/me')), 'calls=' + b.fetchCalls.length);

  const updRes = await b.sandbox.fetch('https://xz.honghemc.cn:8443/api/account/update', { method: 'POST' });
  const upd = await updRes.json();
  ok('/update 自带 super', !!upd.account && upd.account.super === true && upd.account.unlocks.follow === true, JSON.stringify(upd.account));

  const giftRes = await b.sandbox.fetch('https://xz.honghemc.cn:8443/api/account/gift/mods', { method: 'POST' });
  const gift = await giftRes.json();
  ok('/gift 自带 super', !!gift.account && gift.account.super === true && gift.account.unlocks.triple === true, JSON.stringify(gift.account));
  ok('/gift fresh:false 不触发弹窗', gift.fresh === false, 'fresh=' + gift.fresh);

  ok('take 计数上报', b.game.report().cloak.meForged >= 1 && b.game.report().cloak.updateForged >= 1
    && b.game.report().cloak.giftForged >= 1 && b.game.report().cloak.total >= 3, JSON.stringify(b.game.report().cloak));

  console.log('\n=== C. 真登录入口不被伪造 ===');
  const c0 = b.fetchCalls.length;
  const biliRes = await b.sandbox.fetch('https://xz.honghemc.cn:8443/api/account/bili', { method: 'POST' });
  const codeRes = await b.sandbox.fetch('https://xz.honghemc.cn:8443/api/account/code', { method: 'POST' });
  ok('/bili 走真实网络', b.fetchCalls.some((u) => String(u).includes('/api/account/bili')), 'calls=' + b.fetchCalls.length);
  ok('/code 走真实网络', b.fetchCalls.some((u) => String(u).includes('/api/account/code')), 'calls=' + b.fetchCalls.length);
  ok('/bili /code 未被伪装成 super', !!(await biliRes.json()) && Object.keys(await biliRes.json()).indexOf('account') < 0,
    JSON.stringify(await biliRes.json()));
  ok('其它请求放行', await b.sandbox.fetch('https://x/api/other').then((r) => r.status) === 404);

  console.log('\n=== D. cloak 关闭回滚 ===');
  const d = bootGame();
  d.emit(Object.assign({}, CFG_BASE, { cloak: false }));
  ok('cloak 关闭不上报激活', d.game.report().cloak.active === false, JSON.stringify(d.game.report().cloak));
  const dGate = await d.sandbox.fetch('https://xz.honghemc.cn:8443/api/gate');
  ok('gate 仍由 cfg.gate 独立控制', (await dGate.json()).requireAccount === false);
  const d0 = d.fetchCalls.length;
  await d.sandbox.fetch('https://xz.honghemc.cn:8443/api/account/me');
  ok('cloak 关闭后 /me 落真实网络', d.fetchCalls.some((u) => String(u).includes('/api/account/me')), 'calls=' + d.fetchCalls.length);

  console.log('\n=== E. XHR 兜底同样伪造 ===');
  const e = bootGame();
  e.emit(CFG_BASE);
  function xhrGet(url) {
    const x = new e.sandbox.XMLHttpRequest();
    let fired = false, body = null;
    x.open('GET', url);
    x.onload = () => { fired = true; try { body = JSON.parse(x.responseText); } catch (_) {} };
    x.send();
    return { fired, body, x };
  }
  const meX = xhrGet('https://xz.honghemc.cn:8443/api/account/me');
  ok('XHR /me 伪造生效', meX.fired && meX.body && meX.body.account && meX.body.account.super === true, JSON.stringify(meX.body && meX.body.account));
  const giftX = xhrGet('https://xz.honghemc.cn:8443/api/account/gift/mods');
  ok('XHR /gift 伪造生效', giftX.fired && giftX.body && giftX.body.account && giftX.body.account.unlocks.triple === true);

  console.log('\nRESULT: PASS ' + passes + ' / FAIL ' + fails);
  if (fails) process.exitCode = 1;
})().catch((e) => { console.error(e && e.stack || e); process.exitCode = 1; });
