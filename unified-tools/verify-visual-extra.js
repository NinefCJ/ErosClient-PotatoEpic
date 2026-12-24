/* 视觉空壳模块接线专项验证（javascript-testing-patterns）
 * A. 静态：9 个空壳模块现有 onRender / renderOrder / 绘制原语出口
 * B. 行为：vm 沙箱真实跑 settings.js 的 modules-extra 段，捕获 register 调用，
 *    确认 9 个模块带 onRender，且用运行时 mod.settings 读数（不是 def 初始值）
 * C. 行为：用 mock __erosclientDraw 真实调用每个 renderer，断言产生了绘制调用，
 *    且输入 NaN 坐标/数值时不产生 NaN（与 UI 健壮性守卫一致）
 * D. 产物级：userscript / ui bundle 含新接线与原语出口
 */
'use strict';
const fs = require('fs');
const C = require('./lib/config');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let fails = 0, passes = 0;
function ok(name, cond, detail) {
  if (cond) { passes++; console.log('PASS ' + name + (detail ? ' :: ' + detail : '')); }
  else { fails++; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}
function read(p) { return (p.includes("/src/") || p.startsWith("src/")) ? C.readSrc(p) : fs.readFileSync(path.join(ROOT, p), 'utf8'); }
const settings = read('src/ui/settings.js');
const core = read('src/ui/core.js');

const NAMES = ['Radar', 'HitLog', 'KeyStats', 'SessionInfo', 'DamageIndicator',
  'Combo', 'Offscreen', 'RangeRing', 'HitRate'];

console.log('=== A. 静态接线 ===');
ok('绘制原语出口', core.includes('window.__erosclientDraw = {'));
ok('出口含 text/fillRR/clampN', ['text, tw, fillRR', 'clamp, clampN', 'ctx: () => ctx']
  .every((s) => core.includes(s)));
ok('RENDERERS 定义', settings.includes('const RENDERERS = {'));
ok('尺寸 getter', core.includes('__erosclientRealUI.state'));
ok('渲染器导出', settings.includes('__erosclientVisualRenderers'));
ok('renderOrder=210', settings.includes('renderOrder: 210'));

/* ---------------- 提取 modules-extra IIFE ---------------- */
/* IIFE 从「/* ===== js/modules-extra.js ===== *\/」之后开始，到「window.__EROSCLIENT_MODULES_EXTRA」那一段结束 */
const startMark = '/* ===== js/modules-extra.js ===== */';
const s0 = settings.indexOf(startMark);
const s1 = settings.indexOf('window.__EROSCLIENT_MODULES_EXTRA', s0);
const s2 = settings.indexOf('})();', s1);
if (s0 < 0 || s1 < 0 || s2 < 0) { console.error('未找到 modules-extra 段'); process.exit(2); }
const segment = settings.slice(s0 + startMark.length, s2 + 5);

/* ---------------- mock 绘制原语 ---------------- */
function makeDraw() {
  const calls = [];
  const c2d = {
    save() {}, restore() {}, translate() {}, rotate() {}, beginPath() {}, moveTo() {},
    lineTo() {}, quadraticCurveTo() {}, closePath() {}, stroke() {}, fill() {}, arc() {},
    fillRect() {}, fillText(s, x, y) { calls.push({ op: 'fillText', s: String(s), x, y }); },
    measureText(s) { return { width: String(s).length * 7 }; },
    createLinearGradient() { return { addColorStop() {} }; },
    set font(v) {}, set fillStyle(v) {}, set strokeStyle(v) {}, set lineWidth(v) {},
    set textBaseline(v) {}
  };
  const D = {
    calls,
    text(x, y, s) { calls.push({ op: 'text', x, y, s: String(s) }); },
    tw(s) { return String(s).length * 7; },
    fillRR(x, y, w, h) { calls.push({ op: 'fillRR', x, y, w, h }); },
    fillGradRR() {}, gradFade() {}, rrPath() {},
    rgb(c) { return 'rgb(' + c.join(',') + ')'; },
    clamp(v, a, b) { return v < a ? a : (v > b ? b : v); },
    clampN(v, a, b, f) { return Number.isFinite(v) ? D.clamp(v, a, b) : (f === undefined ? a : f); },
    ctx() { return c2d; },
    canvas() { return {}; },
    size() { return { W: 1280, H: 720, CX: 640, CY: 360, K: 0.76 }; },
    status() { return D._status || {}; }
  };
  return D;
}

function boot() {
  const registered = [];
  const draw = makeDraw();
  const sandbox = {
    console, Date, JSON, Math, Object, Array, Number, String, Boolean, RegExp, Promise,
    RAW_MODULES: [], register(def) { registered.push(def); },
    window: null
  };
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  sandbox.__erosclientDraw = draw;
  sandbox.ErosClientStatus = {
    fps: 60, pos: [0, 0, 0], yaw: 0.5, cps: 3.5, uptime: 125,
    targets: [
      { pos: [3, 64, 4], dist: 5, ally: false, screen: [-20, 300] },
      { pos: [-2, 64, 1], dist: 2.5, ally: true, screen: [640, 360] }
    ]
  };
  vm.createContext(sandbox);
  vm.runInContext(segment, sandbox, { filename: 'modules-extra.js' });
  return { registered, draw, sandbox, names: sandbox.__EROSCLIENT_MODULES_EXTRA };
}

console.log('\n=== B. register 捕获 ===');
const b = boot();
ok('导出渲染器名单', Array.isArray(b.names) && b.names.length >= NAMES.length);
ok('渲染器名单含 9 项', NAMES.every((n) => (b.sandbox.__erosclientVisualRenderers || []).includes(n)),
  JSON.stringify(b.sandbox.__erosclientVisualRenderers));
for (const name of NAMES) {
  const def = b.registered.find((d) => d.name === name);
  ok(name + ' 带 onRender', !!def && typeof def.onRender === 'function');
  ok(name + ' renderOrder', !!def && def.renderOrder === 210);
}
ok('非 HUD 模块未误挂', b.registered.filter((d) => typeof d.onRender === 'function').length === NAMES.length,
  'withRender=' + b.registered.filter((d) => d.onRender).length);

console.log('\n=== C. 真实绘制调用 ===');
/* 注入依赖的外部事件数据源（这些由战斗模块在真实运行时写入） */
b.sandbox.window.__erosclientHitLog = [{ t: Date.now(), name: 'bot-1', dmg: 37 }];
b.sandbox.window.__erosclientCombo = { count: 2, dmg: 24, best: 5, t: Date.now() };
b.sandbox.window.__erosclientDamageFloats = [{ t: Date.now(), x: 400, y: 300, dmg: 18 }];
b.sandbox.window.__erosclientDamageTotal = 88;
b.sandbox.window.__erosclientShots = 12;
b.sandbox.window.__erosclientHits = 9;
b.sandbox.window.ErosClientStatus = Object.assign({}, b.sandbox.ErosClientStatus, {
  shots: 12, landed: 9, yaw: 0.5,
  targets: [
    { x: 18, z: -24, d: 30, ally: 0 },
    { x: -3, z: 2, d: 2.5, ally: 1 }
  ]
});
for (const name of NAMES) {
  const def = b.registered.find((d) => d.name === name);
  b.draw.calls.length = 0;
  /* 模拟运行时 mod.settings（带用户实时值） */
  const runtime = { name, settings: def.settings.map((s) => Object.assign({}, s)) };
  def.onRender.call(runtime, 0.016);
  ok(name + ' 产生绘制', b.draw.calls.length > 0, 'calls=' + b.draw.calls.length);
  ok(name + ' 无 NaN 坐标', b.draw.calls.every((c) =>
    (c.x === undefined || Number.isFinite(c.x)) && (c.y === undefined || Number.isFinite(c.y))),
    JSON.stringify(b.draw.calls.slice(0, 2)));
}

console.log('\n=== C2. NaN 输入自愈（上一轮守卫不回退） ===');
windowNaNCase();
function windowNaNCase() {
  const def = b.registered.find((d) => d.name === 'Radar');
  const runtime = { name: 'Radar', settings: def.settings.map((s) => Object.assign({}, s, { v: NaN })) };
  b.draw.calls.length = 0;
  def.onRender.call(runtime, 0.016);
  ok('Radar NaN 设置不产 NaN 绘制', b.draw.calls.every((c) =>
    (c.x === undefined || Number.isFinite(c.x)) && (c.y === undefined || Number.isFinite(c.y))
    && (c.w === undefined || Number.isFinite(c.w)) && (c.h === undefined || Number.isFinite(c.h))),
    JSON.stringify(b.draw.calls.slice(0, 3)));
  ok('Radar NaN 仍绘制（零降级）', b.draw.calls.length > 0);
}

console.log('\n=== C3. 运行时设置优先于 def 初始值 ===');
const comboDef = b.registered.find((d) => d.name === 'Combo');
b.draw.calls.length = 0;
const comboRt = { name: 'Combo', settings: comboDef.settings.map((s) => Object.assign({}, s)) };
const xSetting = comboRt.settings.find((s) => s.k === 'x');
if (xSetting) xSetting.v = 999;
/* 造一个 count>0 的 combo 以触发文字绘制 */
b.sandbox.window.__erosclientCombo = { count: 3, dmg: 42, best: 7, t: Date.now() };
comboDef.onRender.call(comboRt, 0.016);
const txt = b.draw.calls.find((c) => c.op === 'text' && String(c.s).indexOf('COMBO') >= 0);
ok('Combo 用运行时 x=999', !!txt && txt.x === 999, JSON.stringify(txt));

console.log('\n=== C4. 状态总线命中事件消费 ===');
const coreSrc = core;
ok('state 含 hitSeq/lastHit', coreSrc.includes('hitSeq: 0') && coreSrc.includes('lastHit: null'));
ok('消费 hitSeq 变化', coreSrc.includes('seq > (state._lastHitSeq || 0)'));
ok('维护 HitLog 环形缓冲', coreSrc.includes('__erosclientHitLog') && coreSrc.includes('log.length > 40'));
ok('维护 Combo', coreSrc.includes('__erosclientCombo') && coreSrc.includes('cb.count += 1'));
ok('游戏侧上报 shots/landed/hitSeq', (() => {
  const g = read('src/extension/erosclient-game.js');
  return g.includes('hitSeq:') && g.includes('lastHit:') && g.includes('shots:') && g.includes('landed:');
})());

console.log('\n=== D. 产物级 ===');
const SEGS = JSON.parse(read('erosclient-unified/tools/segments.json'));
const u = read(C.USER_REL);
const mobile = read(C.MOBILE_REL);
ok('ui 段含 settings.js', SEGS.ui.includes('ui/settings.js'));
ok('userscript 含原语出口', u.includes('window.__erosclientDraw'));
ok('userscript 含 9 渲染器', NAMES.every((n) => new RegExp("'" + n + "'").test(u)));
ok('mobile 含原语出口', mobile.includes('window.__erosclientDraw'));
ok('mobile 含 Radar', mobile.includes("name: 'Radar'"));

console.log('\nRESULT: PASS ' + passes + ' / FAIL ' + fails);
process.exit(fails ? 1 : 0);
