#!/usr/bin/env node
/* NextGen ClickGui 行为渲染冒烟：在最小 DOM/Canvas 沙箱中真实加载构建产物、
 * 切换 ClickGui Style=NextGen、逐页调用 drawNextGenClickGui 并断言零异常。
 */
'use strict';
const fs = require('fs');
const vm = require('vm');
const C = require('./lib/config');

let pass = 0, fail = 0;
const ok = (name, cond, detail) => {
  if (cond) { pass += 1; console.log('PASS ' + name + (detail ? ' :: ' + detail : '')); }
  else { fail += 1; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
};

const src = fs.readFileSync(C.USER, 'utf8');
const marker = "try{window.dispatchEvent(new CustomEvent('erosclient:modules-rebuilt'));}catch(_){}";
const injected = src.replace(marker, marker +
  '\n  try { globalThis.__AUDIT = { MODS, BY_CAT, CATS, S, ctx, W, H, K }; } catch (e) { globalThis.__AUDIT_ERR = String(e && e.stack || e); }');

const noop = () => {};
const ctx2d = new Proxy({
  measureText: (t) => ({ width: String(t || '').length * 7.2 }),
  createLinearGradient: () => ({ addColorStop: noop }),
  createRadialGradient: () => ({ addColorStop: noop }),
  getImageData: () => ({ data: new Uint8ClampedArray(4) }),
  canvas: null
}, {
  get(target, prop) {
    if (prop in target) return target[prop];
    return noop;
  }
});
const el = (tag) => ({
  tagName: String(tag || 'div').toUpperCase(), style: {}, classList: { add: noop, remove: noop, contains: () => false, toggle: noop },
  dataset: {}, attributes: {}, children: [], parentNode: null,
  setAttribute(k, v) { this.attributes[k] = v; if (k === 'id') this.id = v; },
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null; },
  removeAttribute(k) { delete this.attributes[k]; },
  appendChild(c) { return c; }, insertBefore(c) { return c; }, removeChild(c) { return c; },
  append: noop, prepend: noop, after: noop, before: noop, remove: noop,
  insertAdjacentHTML: noop, contains: () => false, click: noop, focus: noop, blur: noop,
  addEventListener: noop, removeEventListener: noop, dispatchEvent: () => true,
  querySelector: () => null, querySelectorAll: () => [],
  getBoundingClientRect: () => ({ x: 0, y: 0, width: 1280, height: 720, top: 0, left: 0, right: 1280, bottom: 720 }),
  getContext: () => ctx2d,
  textContent: '', innerHTML: '', width: 1280, height: 720, clientWidth: 1280, clientHeight: 720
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
ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
ctx.top = { __topStub: true }; ctx.parent = ctx.top; ctx.frames = [ctx];
vm.createContext(ctx);
try { vm.runInContext(injected, ctx, { filename: 'nextgen-render.user.js', timeout: 20000 }); }
catch (e) { console.log('SANDBOX_THROW', String(e && e.stack || e).slice(0, 800)); }

const A = ctx.__AUDIT;
ok('沙箱加载构建产物成功', !!A, A ? 'MODS=' + A.MODS.length : String(ctx.__AUDIT_ERR || ''));
if (!A) { console.log('RESULT: PASS ' + pass + ' / FAIL ' + fail); process.exit(1); }

const cg = A.MODS.find((m) => m.name === 'ClickGui');
const st = cg && cg.settings.find((s) => s.n === 'Style');
ok('ClickGui Style 含 NextGen', !!(st && st.vals.includes('NextGen')));
if (st) st.v = st.vals.indexOf('NextGen');
ok('drawNextGenClickGui 已导出', typeof ctx.drawNextGenClickGui === 'function');
try { ctx.drawNextGenClickGui(1, 0.016); }
catch (e) { console.log('FIRST_FRAME_THROW', String(e && e.stack || e).slice(0, 600)); }
ok('首帧渲染无异常', !ctx.window.__nextGenErr, String(ctx.window.__nextGenErr || ''));

const diag = ctx.window.__erosclientNextGen;
ok('NextGen 诊断出口存在', !!(diag && typeof diag.report === 'function'));
ok('NextGen 页数 = 7', !!(diag && diag.pages.length === 7), diag ? diag.pages.join('/') : '');
ok('NextGen 主题数 = 39', !!(diag && diag.themes === 39));

let rendered = 0;
for (let page = 0; page < (diag ? diag.pages.length : 0); page++) {
  try {
    diag.setPage(page);
    ctx.drawNextGenClickGui(1, 0.016);
    rendered += 1;
  } catch (e) {
    console.log('PAGE_THROW page=' + page + ' ' + String(e && e.stack || e).slice(0, 400));
  }
}
ok('NextGen 7 页全部渲染无异常', rendered === 7, 'rendered=' + rendered);
ok('无 NextGen 运行时错误', !ctx.window.__nextGenErr, String(ctx.window.__nextGenErr || ''));
ok('HotBar 模块已注册', A.MODS.some((m) => m.name === 'HotBar'));

console.log('\nRESULT: PASS ' + pass + ' / FAIL ' + fail);
process.exit(fail ? 1 : 0);
