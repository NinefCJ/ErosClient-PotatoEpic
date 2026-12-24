/* Account Suite / 小号机 专项验证
 * 目标：面板可打开（默认可见 + 多入口 + 不依赖模块开启）、两种模式可用、
 *       小号机后端三通道（extension / local / browser）有明确降级行为。
 * 方法：vm 沙箱真实跑模块 + DOM mock + 状态断言（javascript-testing-patterns）
 */
'use strict';
const C = require('./lib/config');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let fails = 0, passes = 0;
function ok(name, cond, detail) {
  if (cond) { passes++; console.log('PASS ' + name + (detail ? ' :: ' + detail : '')); }
  else { fails++; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}
function read(p) { return (p.includes("/src/") || p.startsWith("src/")) ? C.readSrc(p) : fs.readFileSync(path.join(ROOT, p), 'utf8'); }

const suite = read('erosclient-unified/src/modules/Misc/AccountSuite.js');
const ext = read('erosclient-unified/src/mods/extension.js');
const main = read('erosclient-unified/src/ui/main.js');
const pre = read('erosclient-unified/src/_preamble.js');
const guard = read('erosclient-unified/src/extension/erosclient-guard.js');
const SEGS = JSON.parse(read('erosclient-unified/tools/segments.json'));

/* ---------------- A. 静态接线 ---------------- */
console.log('=== A. 静态接线 ===');
ok('segment in userscript', C.hasSegment('userscript', 'modules/Misc/AccountSuite.js'));
ok('segment in ui', C.hasSegment('ui', 'modules/Misc/AccountSuite.js'));
ok('segment marker', suite.includes("window.__SXSEG='modules/Misc/AccountSuite.js'"));
ok('__erosclientAccount export', suite.includes("'__erosclientAccount'"));
ok('whitelist', pre.includes("'__erosclientAccount'") && guard.includes("'__erosclientAccount'"));
ok('CN map', read('erosclient-unified/src/mods/visual.js').includes("LoginSpoof:'登录伪装'"));
ok('mod def has Mode setting', /k: 'mode'/.test(ext));
ok('mod def has Open Panel', /k: 'openPanel'/.test(ext));
ok('mod default off', (ext.match(/id: 'loginspoof'[\s\S]{0,400}defaultOn: false/) || []).length === 1);
ok('GM cross-origin fallback', /GM\.xmlHttpRequest|GM_xmlhttpRequest/.test(suite));
ok('bili-http background send', suite.includes("type: 'erosclient-bili-http'"));
ok('panel public API', /openPanel\(\)/.test(suite) && /closePanel\(\)/.test(suite));
ok('openPanel deadlock fixed', /consumeOpenPanel/.test(suite) && /onEnable\(\)/.test(suite));

/* ---------------- B. DOM / 环境 mock ---------------- */
function El(tag) {
  const e = {
    tagName: (tag || 'div').toUpperCase(), children: [], style: { cssText: '' },
    _text: '', _cls: '', dataset: {}, files: [], value: '',
    appendChild(c) { this.children.push(c); c.parentNode = this; return c; },
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); return c; },
    remove() { if (this.parentNode) this.parentNode.removeChild(this); },
    setAttribute() {}, getAttribute() { return null; },
    querySelector(sel) { return findByClass(this, sel) || findByTag(this, sel); },
    addEventListener(t, fn) { (this._ev = this._ev || {})[t] = fn; },
    click() {}, focus() {}
  };
  Object.defineProperty(e, 'textContent', { get() { return this._text; }, set(v) { this._text = String(v); } });
  Object.defineProperty(e, 'className', { get() { return this._cls; }, set(v) { this._cls = String(v); } });
  Object.defineProperty(e, 'firstChild', { get() { return this.children[0] || null; } });
  Object.defineProperty(e, 'childNodes', { get() { return this.children; } });
  Object.defineProperty(e, 'innerHTML', { get() { return this._text; }, set(v) { this._text = String(v); } });
  return e;
}
function findByClass(root, cls) {
  const key = String(cls).replace(/^\./, '');
  if ((root._cls || '').split(/\s+/).indexOf(key) >= 0) return root;
  for (const c of root.children || []) { const r = findByClass(c, cls); if (r) return r; }
  return null;
}
function findByTag(root, tag) {
  if (root.tagName === String(tag).toUpperCase()) return root;
  for (const c of root.children || []) { const r = findByTag(c, tag); if (r) return r; }
  return null;
}

function boot(opts) {
  opts = opts || {};
  const body = El('body');
  const docListeners = {};
  const winListeners = {};
  const settings = {
    mode: opts.mode === undefined ? 0 : opts.mode,
    openPanel: 0, transport: opts.transport || 0,
    farmApi: opts.farmApi === undefined ? 1 : opts.farmApi,
    pseudoUrl: 0, saveToken: 1, applyCookie: 1, pushToken: 1
  };
  const mod = { name: 'LoginSpoof', on: !!opts.on, settings: Object.keys(settings).map((k) => ({
    k, v: settings[k], t: (typeof settings[k] === 'number' && k !== 'mode' && k !== 'farmApi' && k !== 'pseudoUrl') ? 'b' : 'e',
    n: k
  })) };
  const sandbox = {
    console, Date, JSON, Math, Object, Array, Number, String, Boolean, RegExp, Promise,
    TextEncoder, Uint8Array, DataView, Blob: function () {}, URL: function () {},
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1, clearInterval: () => {},
    performance: { now: () => 1000 },
    location: { origin: 'https://www.bilibili.com', href: 'https://www.bilibili.com/toy/potatoepic', pathname: '/toy/potatoepic' },
    navigator: { clipboard: { writeText: async () => {} } },
    localStorage: (() => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } }; })(),
    document: {
      body,
      documentElement: body,
      createElement: El,
      addEventListener: (t, fn) => { docListeners[t] = fn; },
      querySelectorAll: () => []
    },
    getMod: () => mod,
    fetch: opts.fetch || (async () => { throw new Error('NETWORK'); }),
    AbortController: function () { this.abort = () => {}; this.signal = {}; }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  sandbox.parent = { postMessage: () => {} };
  sandbox.addEventListener = (t, fn) => { winListeners[t] = fn; };
  sandbox.removeEventListener = () => {};
  vm.createContext(sandbox);
  vm.runInContext(suite, sandbox, { filename: 'AccountSuite.js' });
  return {
    sandbox, body, docListeners, winListeners, settings, mod,
    api: sandbox.__erosclientAccount,
    setSetting(key, v) {
      const s = mod.settings.find((x) => x.k === key);
      if (s) s.v = v;
      settings[key] = v;
    }
  };
}

console.log('\n=== B. 模块导出与模式 ===');
const b0 = boot();
ok('api exported', !!b0.api && typeof b0.api.farmAuto === 'function');
ok('mode default 0', b0.api.mode() === 0);
ok('wantRegister false at mode 0', b0.api.wantRegister() === false);
const b1 = boot({ mode: 1 });
ok('wantRegister true at mode 1', b1.api.wantRegister() === true);
const b2 = boot({ mode: 2 });
ok('wantRegister true at mode 2', b2.api.wantRegister() === true);

console.log('\n=== C. 面板打开入口 ===');
function press(bootObj) {
  bootObj.docListeners.keydown && bootObj.docListeners.keydown({
    ctrlKey: true, shiftKey: true, key: 'B', preventDefault() {}
  });
}
const c = boot();
const panel0 = c.body.children.find((x) => x.id === 'pot-account-suite');
ok('panel element exists after boot', !!panel0, 'children=' + c.body.children.length);
ok('panel hidden by default', !!panel0 && panel0.style.display === 'none',
  panel0 ? 'display=' + JSON.stringify(panel0.style.display) : 'no panel');
press(c);
ok('Ctrl+Shift+B opens panel', panel0 && panel0.style.display === 'block',
  panel0 ? 'display=' + JSON.stringify(panel0.style.display) : 'no panel');
press(c);
ok('Ctrl+Shift+B closes panel', panel0 && panel0.style.display === 'none');
ok('public openPanel() works', c.api.openPanel() && panel0.style.display === 'block');
ok('public isPanelOpen() reflects state', c.api.isPanelOpen() === true);
ok('public closePanel() works', c.api.closePanel() && panel0.style.display === 'none');

console.log('\n=== D. openPanel 设置入口（模块关闭也应该能开） ===');
const d = boot({ on: false });
d.setSetting('openPanel', 1);
/* 关键：模块关闭时 onEnable 不会被引擎调用，但我们仍应能靠公开入口兑现 openPanel */
d.api.consumeOpenPanel();
const dp = d.body.children.find((x) => x.id === 'pot-account-suite');
ok('openPanel opens even when module off', dp && dp.style.display === 'block',
  dp ? 'display=' + JSON.stringify(dp.style.display) : 'no panel');
ok('openPanel auto-resets to 0', d.mod.settings.find((x) => x.k === 'openPanel').v === 0);
/* onRender 也应该能兑现 */
const d2 = boot({ on: false });
d2.setSetting('openPanel', 1);
d2.api.onRender();
const dp2 = d2.body.children.find((x) => x.id === 'pot-account-suite');
ok('openPanel via onRender works', dp2 && dp2.style.display === 'block');

console.log('\n=== E. 小号机后端通道 ===');
const e1 = boot({ farmApi: 1 });
ok('default farmApi local 8844', e1.api.farmApiBase() === 'http://127.0.0.1:8844', e1.api.farmApiBase());
const e2 = boot({ farmApi: 0 });
ok('browser mode no base', e2.api.farmApiBase() === '', JSON.stringify(e2.api.farmApiBase()));

console.log('\n=== F. end-to-end mail/code 工具 ===');
ok('extractCode 6-digit', b0.api.extractCode('您的验证码是 123456，请尽快填写') === '123456');
ok('extractCode labeled', b0.api.extractCode('验证码: 98765 有效') === '98765');
ok('md5 known vector', b0.api.md5('abc') === '900150983cd24fb0d6963f7d28e17f72', b0.api.md5('abc'));
ok('signParams deterministic', b0.api.signParams({ b: '2', a: '1' }) === b0.api.signParams({ a: '1', b: '2' }));

console.log('\nRESULT: PASS ' + passes + ' / FAIL ' + fails);
process.exit(fails ? 1 : 0);
