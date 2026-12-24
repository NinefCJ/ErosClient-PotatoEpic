/* 专项验证：Combat / Visual 默认关闭 + "仅在获取到所需信息后再显示"
 *
 * 覆盖：
 *   1. Combat / Visual 默认开启模块数为 0
 *   2. 同窗直注时状态/投影/门控双向 postMessage 修复（不再写死主站 origin）
 *   3. 批量配置合并（多通道不再互相抹掉设置键）
 *   4. 沙箱实测：无 ErosClientStatus 心跳时，20 个 KIT HUD + TargetHUD + BPS
 *      不产生任何绘制；注入真实心跳后按字段绘制真实值，不输出占位假数据
 *   5. impl-fill 的 Minecraft 遗留假 HUD 已清空
 */
'use strict';
const fs = require('fs');
const vm = require('vm');
const C = require('./lib/config');

let pass = 0, fail = 0;
const ok = (label, cond, detail) => {
  if (cond) { pass += 1; console.log('PASS ' + label + (detail ? ' :: ' + detail : '')); }
  else { fail += 1; console.log('FAIL ' + label + (detail ? ' :: ' + detail : '')); }
};

const root = C.ROOT;
const read = (p) => (p.includes("/src/") || p.startsWith("src/")) ? C.readSrc(p) : fs.readFileSync(require('path').join(root, p), 'utf8');
const USER = fs.readFileSync(C.USER, 'utf8');

/* ---------- 1. 源码级断言 ---------- */
const core = read('src/ui/core.js');
ok('status bus fresh helper', core.includes('window.__erosStatusFresh = function'));
ok('status bus caps helper', core.includes('window.__erosStatusCaps = function'));
ok('status bus score/worldTime fields', core.includes('score: null,') && core.includes('worldTime: null,'));

const game = read('src/extension/erosclient-game.js');
ok('status origin 自适应同窗', game.includes("statusOrigin = '*'"));
ok('status 发送不再写死主站', !game.includes("}, 'https://www.bilibili.com');"));
ok('config 批量合并而非整行覆盖', game.includes('S[id] = Object.assign({}, S[id] || {}, row);'));
ok('status caps 上报', game.includes('caps: (() => {') && game.includes('authority:'));

const bridge = read('src/extension/potato-game-bridge.js');
ok('桥接同窗发送源自适应', bridge.includes("if (SELF_HOSTED) return '*';"));
ok('桥接同窗接收来源放行', bridge.includes('function allowedParentOrigin(origin)'));
ok('桥接无写死 PARENT_ORIGIN 发送', !bridge.includes('}, PARENT_ORIGIN);'));

const settings = read('src/ui/settings.js');
ok('gates 接收放行自身 origin', settings.includes('event.origin !== PARENT_ORIGIN && event.origin !== location.origin'));

const ext = read('src/mods/extension.js');
ok('AntiBot 默认关闭', /id: 'antibot'[\s\S]{0,160}defaultOn: false/.test(ext));

const fill = read('src/mods/impl-fill.js');
for (const fake of ['自动钓鱼', '自动照明', '传送门追踪', '巨龙状态', '刷怪笼透视', '自动重生', '护甲切换']) {
  ok('无假 HUD: ' + fake, !fill.includes("'" + fake + "'"));
}
ok('InfoHud 接真实状态', fill.includes("window.__erosStatusFresh") && fill.includes('window.ErosClientStatus'));
ok('CrosshairInfo 空目标不画', /CrosshairInfo:[\s\S]{0,300}if \(!list\.length\) return;/.test(fill));

/* ---------- 2. 沙箱实测绘制门控 ---------- */
const marker = "try{window.dispatchEvent(new CustomEvent('erosclient:modules-rebuilt'));}catch(_){}";
if (!USER.includes(marker)) throw new Error('buildModules marker missing');
const injected = USER.replace(marker, marker +
  "\n  try { globalThis.__AUDIT = { MODS, CATS, kits: window.ErosClientKit ? window.ErosClientKit.packs : [] }; } catch (e) { globalThis.__AUDIT_ERR = String(e && e.stack || e); }");

const noop = () => {};
let drawCalls = 0;
const texts = [];
const ctx2d = new Proxy({
  measureText: (t) => ({ width: String(t || '').length * 8 }),
  fillText: (t) => { drawCalls += 1; texts.push(String(t)); },
  fillRect: () => { drawCalls += 1; },
  strokeRect: () => { drawCalls += 1; },
  createLinearGradient: () => ({ addColorStop: noop }),
  createRadialGradient: () => ({ addColorStop: noop }),
  getImageData: () => ({ data: new Uint8ClampedArray(4) }),
  canvas: null
}, { get: (o, k) => (k in o ? o[k] : noop), set: () => true });

const nodes = Object.create(null);
const el = (tag) => ({
  tagName: String(tag || 'div').toUpperCase(), nodeType: 1, id: '',
  style: {}, dataset: {}, classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
  attributes: {},
  setAttribute(k, v) { this.attributes[k] = v; if (k === 'id') this.id = v; },
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null; },
  removeAttribute(k) { delete this.attributes[k]; },
  appendChild(c) { if (c && c.id) nodes[c.id] = c; return c; },
  insertBefore(c) { if (c && c.id) nodes[c.id] = c; return c; },
  removeChild(c) { return c; }, append(c) { return this.appendChild(c); },
  prepend(c) { return this.appendChild(c); }, after: noop, before: noop, remove: noop,
  insertAdjacentHTML: noop, contains: () => false, click: noop, focus: noop, blur: noop,
  addEventListener: noop, removeEventListener: noop, dispatchEvent: () => true,
  querySelector: () => null, querySelectorAll: () => [],
  getBoundingClientRect: () => ({ x: 0, y: 0, width: 1280, height: 720, top: 0, left: 0, right: 1280, bottom: 720 }),
  getContext: () => ctx2d,
  textContent: '', innerHTML: '', children: [], parentNode: null,
  width: 1280, height: 720, clientWidth: 1280, clientHeight: 720
});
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
const listeners = Object.create(null);
const ctx = {
  console: { log: noop, warn: noop, error: noop, debug: noop },
  document: doc,
  location: { href: 'https://www.bilibilitoy.com/toy/potatoepic/', pathname: '/toy/potatoepic/', origin: 'https://www.bilibilitoy.com', host: 'www.bilibilitoy.com', hostname: 'www.bilibilitoy.com', search: '' },
  navigator: { userAgent: 'Mozilla/5.0', hardwareConcurrency: 4, deviceMemory: 8, language: 'zh-CN', languages: ['zh-CN'] },
  localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; }, key: () => null, length: 0 },
  sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
  performance: { now: () => Date.now(), timing: {}, getEntriesByType: () => [] },
  screen: { width: 1280, height: 720 },
  innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
  addEventListener: (type, fn) => { (listeners[type] || (listeners[type] = [])).push(fn); },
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
ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
ctx.top = { __topStub: true }; ctx.parent = ctx.top; ctx.frames = [ctx];
vm.createContext(ctx);
vm.runInContext(injected, ctx, { filename: 'ErosClient-v' + C.VERSION + '.user.js', timeout: 20000 });
const A = ctx.__AUDIT;
ok('沙箱模块加载', !!A && A.MODS.length > 150, A ? A.MODS.length + ' mods' : 'none');
if (!A) process.exit(1);

const combat = A.MODS.filter((m) => m.cat === 'Combat');
const visual = A.MODS.filter((m) => m.cat === 'Visual');
ok('Combat 默认全关', combat.length > 0 && combat.every((m) => !m.defaultOn), combat.length + ' modules');
ok('Visual 默认全关', visual.length > 0 && visual.every((m) => !m.defaultOn), visual.length + ' modules');

/* 受测模块：25 个 KIT HUD + Rise TargetHUD + BPS Counter */
const kitIds = new Set((A.kits || []).filter((p) => p.channel === 'erosclient-visual' || p.channel === 'erosclient-visual2').map((p) => p.name));
const GATED = new Set([...kitIds, 'Rise TargetHUD', 'BPS Counter']);
const targets = A.MODS.filter((m) => GATED.has(m.name) && typeof m.onRender === 'function');
ok('门控受测集合完整', targets.length >= 22, targets.length + ' modules');

const renderAll = () => {
  drawCalls = 0; texts.length = 0;
  for (const m of targets) {
    const prev = m.on;
    m.on = true;
    try { m.onRender(0.016); } catch (_) {}
    m.on = prev;
  }
  return { calls: drawCalls, texts: texts.slice() };
};

renderAll();
ok('无状态心跳时零绘制', drawCalls === 0, 'drawCalls=' + drawCalls);

/* 注入一条真实 status tick */
const tick = {
  channel: 'erosclient-status', type: 'tick', gameReady: true,
  fps: 60, tps: 20, ping: 42, health: 88, armor: 35, held: 'AK47',
  players: 3, targets: [{ name: 'EnemyA', hp: 64, x: 12, z: -8, d: 14.4, ally: 0 }],
  pos: [0, 0, 0], vel: [1, 0, 2], yawDeg: 90, cps: 7, score: 12,
  worldTime: null, shots: 10, landed: 7, kills: 1, hitSeq: 0, lastHit: null,
  caps: { game: true, xz: true, guns: 12, entities: 5, authority: 'server', bomb: false, gun: 'AK47', ammo: 25 }
};
for (const fn of listeners.message || []) {
  try { fn({ data: tick, origin: ctx.location.origin, source: ctx }); } catch (_) {}
}
ok('状态总线收到真实心跳', ctx.__erosStatusFresh && ctx.__erosStatusFresh(), 'at=' + ctx.ErosClientStatus.at);
const after = renderAll();
ok('真实心跳后产生绘制', after.calls > 0, 'drawCalls=' + after.calls);
ok('无占位假读数', !after.texts.some((t) => t === '—' || t === '— MB' || t === 'solo' || t === '06:00'),
  after.texts.slice(0, 8).join(' | '));
ok('绘制真实 FPS/HP/分值', after.texts.some((t) => String(t).includes('60')) && after.texts.some((t) => String(t).includes('88')) && after.texts.some((t) => String(t).includes('12')),
  after.texts.slice(0, 12).join(' | '));

/* 心跳过期后应再次静默 */
ctx.ErosClientStatus.at = performance.now() - 5000;
renderAll();
ok('心跳过期后恢复零绘制', drawCalls === 0, 'drawCalls=' + drawCalls);

console.log('\nRESULT ' + pass + ' PASS / ' + fail + ' FAIL');
process.exit(fail ? 1 : 0);
