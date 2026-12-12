/* Rise 三块移植功能的低配机性能基线 / 零降级对照 harness
 * 运行：node unified-tools/bench-rise-lowend.js
 * 输出 JSON：每帧调用计数 + 诊断快照，供优化前后对比。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = process.env.EROSCLIENT_ROOT || path.resolve(__dirname, '..');
const SRC0 = path.join(ROOT, 'erosclient-unified', 'src');
const SRC = fs.existsSync(path.join(SRC0, 'modules', 'Visual', 'RiseHud.js'))
  ? SRC0 : path.join(ROOT, 'src');

const FRAMES = Number(process.env.BENCH_FRAMES || 600);

/* ---------- 可控时钟：排除动画抖动，保证诊断快照可比 ---------- */
let clock = 100000;
const performance = { now: () => clock };
const fixedDate = new Date(2026, 11, 13, 10, 30, 0);
function FakeDate() { return new Date(fixedDate.getTime()); }
FakeDate.prototype = Date.prototype;

/* ---------- 计数器 ---------- */
const C = { find: 0, stringify: 0, measure: 0, post: 0, fillText: 0, fillRect: 0 };
const realFind = Array.prototype.find;
const realStringify = JSON.stringify;
Array.prototype.find = function (...a) { C.find++; return realFind.apply(this, a); };
JSON.stringify = function (...a) { C.stringify++; return realStringify.apply(this, a); };

/* ---------- mock 绘图 ---------- */
const ctx = {
  font: '', fillStyle: '', textBaseline: '',
  fillText() { C.fillText++; },
  fillRect() { C.fillRect++; },
  measureText(s) { C.measure++; return { width: String(s).length * 9 }; },
  save() {}, restore() {}, scale() {}, beginPath() {}, arc() {}, fill() {}
};

/* ---------- mock DOM ---------- */
let postCount = 0;
const iframeWin = { postMessage() { C.post++; postCount++; } };
const iframe = { src: 'https://www.bilibilitoy.com/toy/potatoepic/', contentWindow: iframeWin };
const messageHandlers = [];
const cells = [];
const document = {
  body: { appendChild(el) { el.__connected = true; } },
  documentElement: {},
  addEventListener() {},
  querySelectorAll() { return [iframe]; },
  createElement() {
    const el = {
      style: {}, __connected: false,
      get isConnected() { return !!this.__connected; },
      appendChild(c) { cells.push(c); },
      remove() { this.__connected = false; }
    };
    return el;
  }
};
const window = {
  addEventListener(type, fn) { if (type === 'message') messageHandlers.push(fn); },
  innerWidth: 1920, innerHeight: 1080,
  __SXSEG: '', __SX_SEGS: [], __SX_FAIL: [], __SX_ERRS: [],
  ErosClientThemeColor: () => [255, 80, 160, 120, 180, 255]
};

/* ---------- mock 模块 ---------- */
function mkMod(name, on, settings, extra) {
  return Object.assign({ name, on: !!on, settings: settings || [], cat: 'Combat' }, extra || {});
}
const MODS = [
  mkMod('Rise Interface', true, [
    { t: 'e', n: 'Mode', v: 0, vals: ['Modern', 'Wurst', 'Classic', 'Creida'] },
    { t: 'e', n: 'ArrayList Color Mode', v: 1, vals: ['Static', 'Fade', 'Breathe'] },
    { t: 'e', n: 'ArrayList Font', v: 0, vals: ['Apple UI', 'Minecraft'] },
    { t: 'e', n: 'Shader Effect', v: 1, vals: ['Glow', 'Shadow'] },
    { t: 'b', n: 'Drop Shadow', v: 1 }, { t: 'b', n: 'Sidebar', v: 1 },
    { t: 'b', n: 'Particles on Kill', v: 1 },
    { t: 'e', n: 'BackGround', v: 1, vals: ['Off', 'Normal'] },
    { t: 's', n: 'Custom Client Name', v: '' },
    { t: 'e', n: 'ArrayList Alignment', v: 0, vals: ['Right', 'Left'] },
    { t: 'b', n: 'Arraylist Side Bar', v: 0 }, { t: 'b', n: 'Arraylist Background', v: 0 },
    { t: 'b', n: 'Show Fps', v: 0 }, { t: 'b', n: 'Show Time', v: 0 },
    { t: 'b', n: 'Show Ping', v: 0 }, { t: 'b', n: 'Show Coordinates', v: 1 },
    { t: 'b', n: 'Font', v: 1 },
    { t: 'e', n: 'Modules to Show', v: 1, vals: ['All', 'Exclude render', 'Only bound'] },
    { t: 'b', n: 'Suffix', v: 1 }, { t: 'b', n: 'Lowercase', v: 0 },
    { t: 'b', n: 'Remove Spaces', v: 0 }, { t: 'b', n: 'Shaders', v: 1 },
    { t: 'n', n: 'Blur Radius', v: 12 }, { t: 'n', n: 'Blur Compression', v: 3 },
    { t: 'n', n: 'Bloom Radius', v: 14 }, { t: 'n', n: 'Bloom Compression', v: 2 },
    { t: 'n', n: 'Background Alpha', v: 110 }, { t: 'n', n: 'Rounding Radius', v: 5 },
    { t: 'e', n: 'Information Type', v: 0, vals: ['Rise', 'Traditional'] },
    { t: 'b', n: 'Show in GUI', v: 0 }, { t: 'b', n: 'Show Counters', v: 1 }
  ], { nm: { n: 'Rise Interface' } }),
  mkMod('Rise NameTags', true, [
    { t: 'e', n: 'NameTag Style', v: 0, vals: ['Modern', 'Classic'] },
    { t: 'b', n: 'Show Health', v: 1 }, { t: 'b', n: 'Show Team Tag', v: 0 },
    { t: 'b', n: 'Shortened Tags', v: 0 }, { t: 'b', n: 'Player', v: 1 },
    { t: 'b', n: 'Invisibles', v: 0 }, { t: 'b', n: 'Animals', v: 0 },
    { t: 'b', n: 'Mobs', v: 0 }, { t: 'b', n: 'Player Teammates', v: 1 }
  ], { nm: { n: 'Rise NameTags' } }),
  mkMod('Aura', true, [{ t: 'b', n: 'Visible', v: 1 }]),
  mkMod('AimBot', true, [{ t: 'b', n: 'Visible', v: 1 }]),
  mkMod('Flight', false, [{ t: 'b', n: 'Visible', v: 1 }]),
  mkMod('Speed', true, [{ t: 'b', n: 'Visible', v: 1 }]),
  mkMod('ESP', false, [{ t: 'b', n: 'Visible', v: 1 }], { cat: 'Visual' })
];
function getMod(n) { for (const m of MODS) if (m.name === n) return m; return null; }
function modVisible(m) { return !!m.on; }
function modName(m) { return ({ Aura: '光环', AimBot: '自动瞄准', Speed: '速度', Flight: '飞行' })[m.name] || m.name; }
function tw(s, px) { C.measure++; return String(s).length * px * 0.55; }
function setFont() {}
function rgb(c, a) { return 'rgba(' + c.map(Math.round).join(',') + ',' + a + ')'; }
function rrPath() {}
const K = 1, W = 1920, H = 1080;
const S = { open: false };

/* ---------- 加载 RiseHud 段 ---------- */
const src = fs.readFileSync(path.join(SRC, 'modules/Visual/RiseHud.js'), 'utf8');
const defs = [];
function register(d) { defs.push(d); }
const errors = [];
new Function(
  'window', 'document', 'register', 'getMod', 'MODS', 'modVisible', 'modName',
  'tw', 'setFont', 'rgb', 'rrPath', 'ctx', 'K', 'W', 'H', 'S',
  'performance', 'Date', '__SX_ERRS', '__SX_FAIL', src
)(
  window, document, register, getMod, MODS, modVisible, modName,
  tw, setFont, rgb, rrPath, ctx, K, W, H, S,
  performance, FakeDate, errors, window.__SX_FAIL
);
let def = null;
for (const d of defs) if (d && typeof d.onRender === 'function') def = d;
if (!def) {
  console.error('SX_ERRS', errors, 'SX_FAIL', window.__SX_FAIL);
  throw new Error('RiseHud did not register');
}

/* ---------- 注入 HUD 数据源（模拟外框消息） ---------- */
for (const fn of messageHandlers) {
  fn({ origin: 'https://www.bilibilitoy.com', data: {
    channel: 'erosclient-levelinfo', type: 'state',
    x: 12, y: 64, z: -30, seed: 123456, ping: 42, bps: 3, playing: true
  } });
  fn({ origin: 'https://www.bilibilitoy.com', data: {
    channel: 'erosclient-nametags', type: 'state', w: 1920, h: 1080,
    list: [
      { name: '玩家0', hp: 18, mate: false, boost: false, x: 800, y: 300, w: 40, h: 90 },
      { name: '玩家1', hp: 7, mate: true, boost: true, x: 1100, y: 330, w: 42, h: 88 }
    ]
  } });
}

/* ---------- 跑帧（每 100ms 模拟游戏桥推送名牌，保持链路活跃） ---------- */
const tagMsg = { origin: 'https://www.bilibilitoy.com', data: {
  channel: 'erosclient-nametags', type: 'state', w: 1920, h: 1080,
  list: [
    { name: '玩家0', hp: 18, mate: false, boost: false, x: 800, y: 300, w: 40, h: 90 },
    { name: '玩家1', hp: 7, mate: true, boost: true, x: 1100, y: 330, w: 42, h: 88 }
  ]
} };
const t0 = Date.now();
for (let i = 0; i < FRAMES; i++) {
  clock += 16.7;
  if (i % 6 === 0) for (const fn of messageHandlers) fn(tagMsg);
  def.onRender(1 / 60);
}
const wallMs = Date.now() - t0;

/* ---------- 诊断快照 ---------- */
const rep = window.__erosclientRiseHud ? window.__erosclientRiseHud.report() : null;
const snap = {
  mode: rep && rep.mode,
  active: rep && rep.active,
  nametags: rep && rep.nametags,
  frost: rep && rep.frost,
  errors: errors.slice(),
  frames: FRAMES,
  calls: Object.assign({}, C),
  wallMs,
  perFrame: Object.keys(C).reduce((o, k) => { o[k] = +(C[k] / FRAMES).toFixed(2); return o; }, {})
};
Array.prototype.find = realFind;
JSON.stringify = realStringify;
module.exports = snap;
if (require.main === module) console.log(realStringify(snap, null, 2));
