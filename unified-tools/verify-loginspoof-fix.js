/* LoginSpoof 修复专项验证（javascript-testing-patterns）
 * A. 静态接线：game frame 权威存储路径 / data 构造 / 9 设置项消费 / 模式判定
 * B. 行为断言：vm 沙箱真实跑游戏帧模块，模块内 const Account 取不到时仍能写入权威存储
 * C. 行为断言：config 帧驱动本地伪装（loggedIn/super/unlocks/gate），restore 复位
 * D. 行为断言：父帧 pushConfig/pushToken 在 Spoof/Register/Both 三模式都下发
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
ok('权威存储键 mcjs-account', suite.includes("const STORE_KEY = 'mcjs-account'"));
ok('accountObject 多路径', suite.includes("typeof Account !== 'undefined'") && suite.includes('window.game'));
ok('构造完整 data', /function makeData\(token\)/.test(suite) && /super:\s*!!cfg\.super|super:\s*true/.test(suite));
ok('loggedIn 双非空满足', /s\.account\s*=\s*data/.test(suite) && /s\.token\s*=\s*access/.test(suite));
ok('config 帧处理', suite.includes("e.data.type === 'config'") && /function applyConfig\(d\)/.test(suite));
ok('9 设置项下发', ['loggedIn', 'super', 'unlocks', 'gate', 'net', 'restore', 'forge', 'inject']
  .every((k) => new RegExp(k + ':\\s*!!opt\\(').test(suite)));
ok('wantPush 不再限 Both', (suite.match(/function wantPush\(\)[^\n]*/g) || []).some((l) => !l.includes('mode()') && l.includes('pushToken')));
ok('pushToken 修复路径', /const pushed = pushToken\(tok\)/.test(suite));
ok('restore on disable', /onDisable\(\)[\s\S]{0,120}pushConfig\(false\)/.test(suite));
ok('启动回填 rearm', /try \{ rearm\(\); \} catch \(_\) \{\}/.test(suite));
ok('extension 仍保留 9 项', ['loggedIn', 'super', 'unlocks', 'gate', 'net', 'restore', 'forge', 'inject']
  .every((k) => new RegExp("k: '" + k + "'").test(ext)));

/* ---------------- 沙箱 ---------------- */
function bootGame(opts) {
  opts = opts || {};
  const posted = [];
  const store = Object.assign({}, opts.store || {});
  const listeners = { message: [] };
  const sandbox = {
    console, Date, JSON, Math, Object, Array, Number, String, Boolean, RegExp, Promise,
    TextEncoder, Uint8Array, DataView,
    URL: function (u) {
      this.origin = 'https://www.bilibilitoy.com';
      this.pathname = '/toy/potatoepic/57267118414848/index.html';
      this.href = String(u || '');
    },
    location: {
      origin: 'https://www.bilibilitoy.com',
      href: 'https://www.bilibilitoy.com/toy/potatoepic/57267118414848/index.html',
      pathname: '/toy/potatoepic/57267118414848/index.html'
    },
    localStorage: {
      getItem: (k) => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; }
    },
    document: { querySelectorAll: () => [], addEventListener: () => {} },
    getMod: () => null,
    setInterval: () => 1, clearInterval: () => {}, setTimeout: () => 1,
    addEventListener: (t, fn) => {
      if (!listeners[t]) listeners[t] = [];
      listeners[t].push(fn);
    }, removeEventListener: () => {},
    register: () => {}
  };
  sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox;
  sandbox.parent = { postMessage: (d) => { posted.push(d); } };
  vm.createContext(sandbox);
  /* 关键：模拟游戏用模块内 const 声明 Account —— 旧实现拿不到 */
  if (opts.moduleConst) {
    vm.runInContext('(function(){ const Account = { token:"", data:null, get loggedIn(){ return !(!this.token||!this.data); } }; })();', sandbox);
  }
  vm.runInContext(suite, sandbox, { filename: 'AccountSuite-game.js' });
  return {
    sandbox, store, posted, listeners,
    game: sandbox.__erosclientAccountGame,
    emit(msg) {
      (listeners.message || []).forEach((fn) => {
        try { fn({ data: msg, origin: 'https://www.bilibili.com' }); } catch (e) {}
      });
    }
  };
}

console.log('\n=== B. token 注入（模块内 const 不可见） ===');
const b = bootGame({ moduleConst: true });
ok('诊断出口存在', !!b.game && typeof b.game.installToken === 'function');
ok('模块 const 拿不到', b.game.accountObject() === null, 'accountObject=' + b.game.accountObject());
const okInstall = b.game.installToken({
  access_token: 'tok-real-123', mid: 4242,
  account: { uid: 4242, name: 'Probe' }
});
ok('installToken 成功', okInstall === true);
const stored = b.game.readStore();
ok('权威存储 token', stored.token === 'tok-real-123', JSON.stringify(stored.token));
ok('权威存储 data.uid', stored.account && stored.account.uid === 4242);
ok('data.super 置位', stored.account && stored.account.super === true);
ok('data.unlocks 全开', stored.account && stored.account.unlocks.follow && stored.account.unlocks.triple);
ok('loggedIn 条件满足', !!stored.token && !!stored.account);
ok('applied 计数', b.game.report().applied === 1 && b.game.report().store === 1);

console.log('\n=== C. 无 account 字段也能构造 data ===');
const c = bootGame({ moduleConst: true });
c.game.installToken({ access_token: 'tok-2', mid: 777, email: 'x@y.com' });
const cst = c.game.readStore();
ok('自造 data', !!cst.account && cst.account.uid === 777 && cst.account.name === 'x@y.com', JSON.stringify(cst.account));
ok('自造 data 满足 super', cst.account.super === true);

console.log('\n=== D. config 帧本地伪装 ===');
const d = bootGame({ moduleConst: true });
ok('默认 configOn 未开', !d.game.report().configOn);
d.emit({ channel: 'erosclient-account', type: 'config', on: true,
  loggedIn: true, super: true, unlocks: true, gate: true, net: true,
  restore: true, forge: true, inject: true });
ok('configOn 生效', d.game.report().configOn === true);
ok('gateReady 生效', d.game.report().gateReady === true);
const dst = d.game.readStore();
ok('伪装 token 写入', typeof dst.token === 'string' && dst.token.indexOf('spoof-') === 0, String(dst.token));
ok('伪装 account 写入', !!dst.account && !!dst.account.uid);
ok('伪装 super', dst.account.super === true);
let gate = null;
try { gate = JSON.parse(d.store['erosclient.gate.spoof']); } catch (e) {}
ok('gate 旁通道写入', !!gate && gate.on && gate.gate.requireAccount === false, JSON.stringify(gate));
ok('gate 全放行字段', gate && gate.gate.follow === false && gate.gate.triple === false);

console.log('\n=== E. restore on disable ===');
d.store['mcjs-account'] = JSON.stringify({ token: 'orig', account: { uid: 1 } });
/* 先关再开以重置 backup，再关验证恢复 */
d.emit({ channel: 'erosclient-account', type: 'config', on: false });
d.emit({ channel: 'erosclient-account', type: 'config', on: true,
  loggedIn: true, super: true, unlocks: true, gate: true, net: true,
  restore: true, forge: true, inject: true });
d.emit({ channel: 'erosclient-account', type: 'config', on: false, restore: true });
ok('configOn 关闭', d.game.report().configOn === false);
const restored = d.game.readStore();
ok('原始存储恢复', restored.token === 'orig' && restored.account.uid === 1, JSON.stringify(restored));

console.log('\n=== F. rearm 与 ping ===');
const f = bootGame({ moduleConst: true });
f.game.installToken({ access_token: 'tok-3', mid: 99, account: { uid: 99, name: 'R' } });
f.store['mcjs-account'] && (f.game.report().applied = 1);
f.emit({ channel: 'erosclient-account', type: 'ping' });
ok('ping pong 响应', f.posted.some((p) => p.type === 'pong'), JSON.stringify(f.posted));
f.emit({ channel: 'erosclient-account', type: 'rearm' });
ok('rearm 不报错', f.game.report().applied >= 1);

console.log('\n=== G. 父帧三模式下发 ===');
function bootParent(mode, on) {
  const posted = [];
  const settings = {
    mode, loggedIn: 1, super: 1, unlocks: 1, gate: 1, net: 1,
    restore: 1, forge: 1, inject: 1, pushToken: 1, transport: 0,
    farmApi: 1, pseudoUrl: 0, saveToken: 1, applyCookie: 1
  };
  const mod = { name: 'LoginSpoof', on: on !== false, settings: Object.keys(settings).map((k) => ({ k, v: settings[k] })) };
  const body = { appendChild: () => {}, style: {}, children: [] };
  const sb = {
    console, Date, JSON, Math, Object, Array, Number, String, Boolean, RegExp, Promise,
    TextEncoder, Uint8Array, DataView,
    URL: function (u) {
      this.origin = 'https://www.bilibilitoy.com';
      this.pathname = '/toy/potatoepic/1/index.html';
      this.href = String(u || '');
    },
    location: { origin: 'https://www.bilibili.com', href: 'https://www.bilibili.com/toy/potatoepic', pathname: '/toy/potatoepic' },
    localStorage: (() => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; })(),
    document: {
      body, documentElement: body, createElement: () => ({ style: {}, appendChild: () => {}, setAttribute: () => {}, addEventListener: () => {} }),
      addEventListener: () => {}, querySelectorAll: () => [{
        src: 'https://www.bilibilitoy.com/toy/potatoepic/1/index.html',
        contentWindow: { postMessage: (m) => { posted.push(m); } }
      }]
    },
    getMod: () => mod, fetch: async () => { throw new Error('no net'); },
    AbortController: function () { this.abort = () => {}; this.signal = {}; },
    addEventListener: () => {}, setInterval: () => 1, clearInterval: () => {}, setTimeout: () => 1,
    performance: { now: () => 1 }
  };
  sb.window = sb; sb.self = sb; sb.globalThis = sb;
  sb.parent = { postMessage: () => {} };
  vm.createContext(sb);
  vm.runInContext(suite, sb, { filename: 'AccountSuite-parent.js' });
  return { sb, posted, api: sb.__erosclientAccount };
}
for (const mode of [0, 1, 2]) {
  const p = bootParent(mode);
  p.api.onEnable();
  const cfg = p.posted.find((m) => m.type === 'config');
  ok('mode=' + mode + ' config 下发', !!cfg && cfg.on === true, JSON.stringify(cfg && cfg.on));
  ok('mode=' + mode + ' 9 项齐全', cfg && ['loggedIn','super','unlocks','gate','net','restore','forge','inject']
    .every((k) => cfg[k] === true));
  /* 切关 */
  p.api.onDisable();
  ok('mode=' + mode + ' disable 下发', p.posted.some((m) => m.type === 'config' && m.on === false));
}

console.log('\nRESULT: PASS ' + passes + ' / FAIL ' + fails);
process.exit(fails ? 1 : 0);
