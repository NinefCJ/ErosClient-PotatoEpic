/* 模块运行时审计：在最小 DOM 沙箱中加载当前版本 userscript，
 * 导出 MODS / BY_CAT / ErosClientKit.packs，判定每个模块的真实实现状态。
 *
 *   node unified-tools/audit-modules-runtime.js [--json out.json]
 */
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const C = require('./lib/config');

const src = fs.readFileSync(C.USER, 'utf8');
const marker = "try{window.dispatchEvent(new CustomEvent('erosclient:modules-rebuilt'));}catch(_){}";
if (!src.includes(marker)) throw new Error('buildModules marker not found');
const injected = src.replace(marker, marker +
  '\n  try { globalThis.__AUDIT = { MODS, BY_CAT, CATS, kits: window.ErosClientKit ? window.ErosClientKit.packs : [] }; } catch (e) { globalThis.__AUDIT_ERR = String(e && e.stack || e); }');

const noop = () => {};
const ctx2d = new Proxy({
  measureText: (t) => ({ width: String(t || '').length * 8 }),
  createLinearGradient: () => ({ addColorStop: noop }),
  createRadialGradient: () => ({ addColorStop: noop }),
  getImageData: () => ({ data: new Uint8ClampedArray(4) }),
  canvas: null
}, { get: (o, k) => (k in o ? o[k] : noop), set: () => true });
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
const ctx = {
  console: { log: noop, warn: noop, error: noop, debug: noop },
  document: doc, location: { href: 'https://www.bilibilitoy.com/toy/potatoepic/', pathname: '/toy/potatoepic/', origin: 'https://www.bilibilitoy.com', host: 'www.bilibilitoy.com', hostname: 'www.bilibilitoy.com', search: '' },
  navigator: { userAgent: 'Mozilla/5.0', hardwareConcurrency: 4, deviceMemory: 8, language: 'zh-CN', languages: ['zh-CN'] },
  localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; }, key: () => null, length: 0 },
  sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
  performance: { now: () => Date.now(), timing: {}, getEntriesByType: () => [] },
  screen: { width: 1280, height: 720 },
  innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
  addEventListener: noop, removeEventListener: noop, dispatchEvent: () => true,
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
/* 模拟游戏 iframe：top 与 self 不同引用，才会进入 UI 段 */
ctx.top = { __topStub: true };
ctx.parent = ctx.top;
ctx.frames = [ctx];
ctx.__SX_SEGS = [];
ctx.__SX_FAIL = [];
vm.createContext(ctx);
try {
  vm.runInContext(injected, ctx, { filename: 'ErosClient-v' + C.VERSION + '.user.js', timeout: 20000 });
} catch (e) {
  console.log('SANDBOX_THROW', String(e && e.stack || e).slice(0, 1200));
}
if (ctx.__AUDIT_ERR) console.log('AUDIT_INJECT_ERR', ctx.__AUDIT_ERR);
if (!ctx.__AUDIT) {
  console.log('DEBUG segs', ctx.__SX_SEGS && ctx.__SX_SEGS.length, 'fails', ctx.__SX_FAIL, 'errs', ctx.__SX_ERRS && ctx.__SX_ERRS.slice(0, 8), 'top', ctx.__EROSCLIENT_TOP, 'hasStartUI', typeof ctx.__erosclientStartUI);
}
const A = ctx.__AUDIT;
if (!A) { console.log('NO_AUDIT_DATA'); process.exit(1); }

const kits = A.kits || [];
const byId = Object.create(null);
for (const p of kits) {
  if (!byId[p.id]) byId[p.id] = [];
  byId[p.id].push(p);
}
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const byNorm = Object.create(null);
for (const p of kits) { byNorm[norm(p.id)] = p; byNorm[norm(p.name)] = p; }

const rows = A.MODS.map((m) => {
  const key = norm(m.name) || norm(m.nm && m.nm.n) || norm(m.nm && m.nm.l);
  const kit = byNorm[key] || null;
  return {
    name: m.name, cn: m.nm && m.nm.n || '', cat: m.cat, defaultOn: Boolean(m.defaultOn),
    legacy: Boolean(m.legacy), available: m.available,
    hasOnEnable: typeof m.onEnable === 'function' && m.onEnable !== noop,
    hasOnRender: typeof m.onRender === 'function',
    kitId: kit ? kit.id : '', kitChannel: kit ? kit.channel : '',
    kitApply: !!(kit && typeof kit.apply === 'function'),
    kitApplyAfter: !!(kit && typeof kit.applyAfter === 'function'),
    kitRender: !!(kit && typeof kit.render === 'function'),
    settings: (m.settings || []).filter((s) => s && s.n !== 'Visible').map((s) => s.n + (s.k ? '(' + s.k + ')' : ''))
  };
});
const out = { version: C.VERSION, totalMods: rows.length, kitPacks: kits.length, segs: ctx.__SX_SEGS.length, fails: ctx.__SX_FAIL, rows };
const jsonArg = process.argv.indexOf('--json');
if (jsonArg > -1 && process.argv[jsonArg + 1]) {
  fs.writeFileSync(process.argv[jsonArg + 1], JSON.stringify(out, null, 2), 'utf8');
}
console.log('VERSION', out.version, 'MODS', out.totalMods, 'KIT_PACKS', out.kitPacks, 'SEGS', out.segs, 'SEG_FAILS', JSON.stringify(out.fails));
for (const cat of A.CATS) {
  const list = rows.filter((r) => r.cat === cat);
  console.log('\n=== ' + cat + ' (' + list.length + ') ===');
  for (const r of list) {
    const impl = [r.kitApply && 'apply', r.kitApplyAfter && 'after', r.kitRender && 'render', r.hasOnRender && 'onRender'].filter(Boolean).join('+') || 'NONE';
    console.log(
      (r.defaultOn ? '[ON ] ' : '[off] ') +
      (r.legacy ? '[LEG] ' : '      ') +
      r.name.padEnd(22) +
      ' ' + impl.padEnd(24) +
      ' kit=' + (r.kitId || '-') +
      ' ch=' + (r.kitChannel || '-') +
      ' set=' + r.settings.join(',')
    );
  }
}
