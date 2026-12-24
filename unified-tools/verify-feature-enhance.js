/* 功能增强专项验证：覆盖 Rise 同窗帧桥与 2D ESP、Combat 设置键、Visual 参数。
 *
 *   node unified-tools/verify-feature-enhance.js
 */
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const C = require('./lib/config');

const ROOT = path.resolve(__dirname, '..');
const rd = (p) => (p.includes("/src/") || p.startsWith("src/")) ? C.readSrc(p) : fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0;
let fail = 0;
const ok = (name, cond, detail) => {
  if (cond) {
    pass += 1;
    console.log('PASS', name, detail || '');
  } else {
    fail += 1;
    console.log('FAIL', name, detail || '');
  }
};

const game = rd('src/extension/erosclient-game.js');
const combat = rd('src/ext/combat.js');
const rise = rd('src/mods/rise.js');
const gameplay = rd('src/mods/gameplay.js');

/* ── 1. Rise 同窗帧桥与配置合入 ─────────────────────────────────── */
ok('rise.js 同窗游戏页检测', /function riseIsGameLocation\s*\(/.test(rise) && /isGameFrameLocation\(location\)/.test(rise));
ok('rise.js 同窗 targetOrigin=*', /same\s*\?\s*'\*'\s*:\s*RISE_GAME_ORIGIN/.test(rise));
ok('riseSync / riseSyncUnlock 走统一 riseTarget', (rise.match(/riseTarget\(\)/g) || []).length >= 3);
ok('game 接收 rise-combat 与 rise-misc', /data\.channel === 'rise-combat' \|\| data\.channel === 'rise-misc'/.test(game));
ok('applyConfig 合入 rise 参数到 S[module]', /const row = Object\.assign\(\{\}, S\[data\.module\] \|\| \{\}\)/.test(game));

/* ── 2. 2D ESP 十项参数与独立范围 ───────────────────────────────── */
const e2Keys = ['riseEspBox', 'riseEspHp', 'riseEspArmor', 'riseEspTargets',
  'riseEspPlayer', 'riseEspInvis', 'riseEspAnimals', 'riseEspMobs',
  'riseEspTeam', 'riseEspGlow'];
for (const k of e2Keys) {
  ok('stepESP 消费 ' + k, game.includes(k));
}
ok('stepESP 纳入 headcircle.range', /num\('headcircle',\s*'range'/.test(game));
ok('stepESP 仅在 e2Allow 时绘制 2D ESP', /if \(e2Allow\(e, ally\) && e2Box !== 'None'\)/.test(game));

/* ── 3. Combat 设置键真实生效 ───────────────────────────────────── */
const pairs = [
  ['NoSpread.enabled', combat, /flag\('nospread',\s*'enabled',\s*false\)/],
  ['NoSpread.norecoil 由 patchGuns 统一裁决', game, /nsRows\(\)/],
  ['CrouchShot.hold', game, /num\('crouchshot',\s*'hold'/],
  ['CrouchShot.restore', game, /flag\('crouchshot',\s*'restore'/],
  ['OneShot.allGuns', game, /flag\('oneshot',\s*'allGuns'/],
  ['OneShot.damage 唯一权威', game, /function applyGunDamage\(\)/],
  ['RapidFire.allGuns', game, /flag\('rapidfire',\s*'allGuns'/],
  ['FastReload.allGuns', game, /flag\('fastreload',\s*'allGuns'/],
  ['FastReload.restore', game, /flag\('fastreload',\s*'restore'/],
  ['Hitscan.cps', game, /num\('hitscan',\s*'cps'/],
  ['AntiBot.ignoreNamed', game, /flag\('antibot',\s*'ignoreNamed'/],
  ['Criticals.mode', game, /num\('criticals',\s*'mode'/],
  ['Criticals.restore', game, /flag\('criticals',\s*'restore'/],
  ['BackTrack.aiming', game, /flag\('backtrack',\s*'aiming'/],
  ['BackTrack.range', game, /num\('backtrack',\s*'range'/],
  ['BackTrack.trail', game, /flag\('backtrack',\s*'trail'/],
  ['ForwardTrack.point', game, /num\('forwardtrack',\s*'point'/],
  ['GunTweaks.damage', game, /num\('guntweaks',\s*'damage'/],
  ['GunTweaks.attachments', game, /flag\('guntweaks',\s*'attachments'/],
  ['BulletPredict.cps', game, /num\('bulletpredict',\s*'cps'/],
  ['BulletPredict.walls', game, /flag\('bulletpredict',\s*'walls'/],
  ['BulletPredict.draw', game, /flag\('bulletpredict',\s*'draw'/],
  ['BulletPredict.marker', game, /flag\('bulletpredict',\s*'marker'/],
  ['TriggerBot.autoAttack', game, /flag\('triggerbot',\s*'autoAttack'/],
  ['TriggerBot.fireDelay', game, /num\('triggerbot',\s*'fireDelay'/],
  ['BlockHighlight.fill', game, /flag\('blockhighlight',\s*'fill'/],
  ['GunInfo.gate UI 设置', gameplay, /B\('Gate',\s*'gate'/]
];
for (const [name, src, re] of pairs) {
  ok(name, re.test(src));
}
ok('已移除冲突的 oneShotBackup', !game.includes('oneShotBackup'));

/* ── 4. 沙箱运行时：验证批量快照与 rise 通道合并 ──────────────────── */
const src = fs.readFileSync(C.USER, 'utf8');
const noop = () => {};
const ctx2d = new Proxy({ measureText: (t) => ({ width: String(t || '').length * 8 }) },
  { get: (o, k) => (k in o ? o[k] : noop), set: () => true });
const el = (tag) => ({
  tagName: String(tag || 'div').toUpperCase(), nodeType: 1, id: '',
  style: {}, dataset: {}, classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
  attributes: {}, setAttribute(k, v) { this.attributes[k] = v; if (k === 'id') this.id = v; },
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null; },
  removeAttribute(k) { delete this.attributes[k]; },
  appendChild(c) { return c; }, insertBefore(c) { return c; }, removeChild(c) { return c; },
  append: noop, prepend: noop, after: noop, before: noop, remove: noop,
  insertAdjacentHTML: noop, contains: () => false, click: noop, focus: noop, blur: noop,
  addEventListener: noop, removeEventListener: noop, dispatchEvent: () => true,
  querySelector: () => null, querySelectorAll: () => [],
  getBoundingClientRect: () => ({ x: 0, y: 0, width: 1280, height: 720, top: 0, left: 0, right: 1280, bottom: 720 }),
  getContext: () => ctx2d, textContent: '', innerHTML: '', children: [], parentNode: null,
  width: 1280, height: 720, clientWidth: 1280, clientHeight: 720
});
const nodes = Object.create(null);
const doc = {
  documentElement: el('html'), head: el('head'), body: el('body'),
  readyState: 'complete', hidden: false, visibilityState: 'visible',
  createElement: el, createElementNS: el,
  getElementById: (id) => nodes[id] || null, querySelector: () => null, querySelectorAll: () => [],
  addEventListener: noop, removeEventListener: noop, dispatchEvent: () => true,
  hasFocus: () => true, fonts: { ready: Promise.resolve(), addEventListener: noop }
};
doc.documentElement.setAttribute('data-erosclient-game', 'potatoepic');
const store = Object.create(null);
const msgHandlers = [];
const ctx = {
  console: { log: noop, warn: noop, error: noop, debug: noop },
  document: doc,
  location: { href: 'https://www.bilibilitoy.com/toy/potatoepic/', pathname: '/toy/potatoepic/', origin: 'https://www.bilibilitoy.com', host: 'www.bilibilitoy.com', hostname: 'www.bilibilitoy.com', search: '' },
  navigator: { userAgent: 'Mozilla/5.0', hardwareConcurrency: 4, deviceMemory: 8, language: 'zh-CN', languages: ['zh-CN'] },
  localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; }, key: () => null, length: 0 },
  sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
  performance: { now: () => Date.now(), timing: {}, getEntriesByType: () => [] },
  screen: { width: 1280, height: 720 }, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
  addEventListener(type, fn) { if (type === 'message' && typeof fn === 'function') msgHandlers.push(fn); },
  removeEventListener: noop, dispatchEvent: () => true,
  setTimeout: () => 0, clearTimeout: noop, setInterval: () => 0, clearInterval: noop,
  requestAnimationFrame: () => 0, cancelAnimationFrame: noop,
  CustomEvent: class { constructor(type, opts) { this.type = type; this.detail = opts && opts.detail; } },
  Event: class { constructor(type) { this.type = type; } },
  MutationObserver: class { observe() {} disconnect() {} },
  getComputedStyle: () => ({ getPropertyValue: () => '' }),
  matchMedia: () => ({ matches: false, addListener: noop, addEventListener: noop }),
  XMLHttpRequest: class { open() {} send() {} addEventListener() {} setRequestHeader() {} },
  fetch: () => Promise.reject(new Error('offline')),
  Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 },
  URL, URLSearchParams, TextEncoder, TextDecoder, JSON, Math, Date, Promise, Map, Set, WeakMap, WeakSet,
  Object, Array, String, Number, Boolean, RegExp, Error, TypeError, Function, Symbol, parseInt, parseFloat, isNaN, isFinite,
  encodeURIComponent, decodeURIComponent, atob, btoa
};
ctx.window = ctx;
ctx.self = ctx;
ctx.globalThis = ctx;
ctx.top = { __topStub: true };
ctx.parent = ctx.top;
ctx.frames = [ctx];
ctx.__SX_SEGS = [];
ctx.__SX_FAIL = [];
vm.createContext(ctx);
try {
  vm.runInContext(src, ctx, { filename: 'ErosClient-v' + C.VERSION + '.user.js', timeout: 20000 });
} catch (e) {
  ok('沙箱加载构建产物', false, String(e && e.message || e).slice(0, 200));
}
ok('沙箱加载构建产物', !!ctx.__erosclientGame && msgHandlers.length > 0,
  'game=' + ctx.__erosclientGame + ' msgHandlers=' + msgHandlers.length);

if (msgHandlers.length && typeof ctx.__erosclientDiag === 'function') {
  const send = (data) => {
    for (const h of msgHandlers) {
      try { h({ data, origin: ctx.location.origin }); } catch (_) {}
    }
  };
  send({ channel: 'erosclient-config', type: 'config', map: {
    esp2d: { on: true, width: 2 },
    headcircle: { on: true, range: 40 }
  } });
  send({ channel: 'rise-combat', type: 'config', module: 'esp2d', enabled: true,
    box: 'CS', health: 'Gradient', armor: true, targets: false, player: true,
    invisibles: false, animals: false, mobs: false, teammates: true, glow: true });
  const S = ctx.__erosclientExtra && ctx.__erosclientExtra.S;
  const row = (S && S.esp2d) || {};
  ok('运行时 rise-combat 与批量快照合并不互相抹除',
    row.on === true && row.width === 2 && row.box === 'CS' && row.health === 'Gradient' && row.glow === true,
    JSON.stringify(row));
  ok('运行时 headcircle.range 下发到位',
    !!(S && S.headcircle && S.headcircle.range === 40));
  send({ channel: 'erosclient-config', type: 'config', map: {
    esp2d: { on: true, riseEspBox: 2, riseEspHp: 3, riseEspArmor: 1, riseEspGlow: 1 }
  } });
  ok('运行时 ui-bridge riseEsp* 快照下发到位',
    !!(S && S.esp2d && S.esp2d.riseEspBox === 2 && S.esp2d.riseEspHp === 3 && S.esp2d.riseEspArmor === 1),
    JSON.stringify(S && S.esp2d));
  ok('运行时已注册新 step', typeof ctx.__erosclientRegisterStep === 'function'
    && Array.isArray(ctx.__erosclientExtra && ctx.__erosclientExtra.STEPS));
}

console.log('\nRESULT', pass, 'PASS /', fail, 'FAIL');
process.exit(fail ? 1 : 0);
