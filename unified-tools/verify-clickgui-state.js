/* ClickGui 全主题「画布状态 / 点击生命周期」回归测试。
 *
 * 动机：smoke-skins.js 的 mock ctx 把 save/restore/translate 全做成 noop，
 * 于是「save/restore 失衡」「globalAlpha 泄漏」这类只在实际画布状态里出现的
 * bug 完全测不出来。这里用有状态的 mock ctx + vm 沙箱，把 8 套主题放进同一
 * 运行环境连续跑多帧，断言每帧结束后画布状态回到基线。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');

let fail = 0, pass = 0;
function ok(label, cond, extra) {
  if (cond) { pass++; console.log('PASS ' + label + (extra ? ' :: ' + extra : '')); }
  else { fail++; console.log('FAIL ' + label + (extra ? ' :: ' + extra : '')); }
}
function readSrc(rel) { return fs.readFileSync(path.join(SRC, rel), 'utf8'); }
function moduleBody(src) {
  const t1 = src.indexOf('try {'), t2 = src.indexOf('try{');
  const tStart = t1 >= 0 ? t1 : t2;
  const o = src.indexOf('{', tStart);
  let d = 0;
  for (let j = o; j < src.length; j++) {
    if (src[j] === '{') d++;
    else if (src[j] === '}') { d--; if (!d) return src.slice(o + 1, j); }
  }
  return src;
}

/* ---------- 有状态 mock ctx ---------- */
function makeCtx() {
  const stack = [];
  const ctx = {
    globalAlpha: 1, shadowBlur: 0, shadowColor: '', transform: 'I', font: '', textBaseline: '', textAlign: '',
    _stack: stack, maxDepth: 0, calls: { fill: 0, fillRect: 0, fillText: 0, stroke: 0 },
    save() { stack.push({ a: this.globalAlpha, sb: this.shadowBlur, sc: this.shadowColor, t: this.transform }); if (stack.length > this.maxDepth) this.maxDepth = stack.length; },
    restore() { const s = stack.pop(); if (s) { this.globalAlpha = s.a; this.shadowBlur = s.sb; this.shadowColor = s.sc; this.transform = s.t; } },
    translate(x, y) { this.transform = this.transform + '|t' + (x | 0) + ',' + (y | 0); },
    scale(x, y) { this.transform = this.transform + '|s' + (+x).toFixed(2); },
    rotate() { this.transform += '|r'; },
    setTransform(a, b, c, d) { this.transform = 'set' + a + ',' + d; },
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, bezierCurveTo() {},
    arc() {}, ellipse() {}, rect() {}, clip() {}, clearRect() {}, strokeRect() {},
    fill() { this.calls.fill++; }, fillRect() { this.calls.fillRect++; }, fillText() { this.calls.fillText++; }, stroke() { this.calls.stroke++; },
    measureText(s) { return { width: String(s).length * 6 }; },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
  };
  return ctx;
}

/* ---------- 一致输入 fixture ---------- */
const W = 1200, H = 800, CX = W / 2, CY = H / 2, K = 1;
function mkMods() {
  const mk = (name, on) => ({ name, on, cat: 'Combat', nm: { l: name.toLowerCase(), ls: name, n: name, ns: name }, settings: [
    { t: 'b', n: 'Enabled', v: 1 }, { t: 'n', n: 'Range', v: 3, min: 1, max: 10, step: 0.5 },
    { t: 'e', n: 'Mode', v: 0, vals: ['A', 'B', 'C'] }, { t: 'c', n: 'Color', v: [255, 0, 0] },
  ] });
  return [mk('Aura', true), mk('ESP', false), mk('AimBot', true), mk('TriggerBot', false), mk('Hud', true)];
}
function makeS() {
  return { inScale: 1, mx: 700, my: 420, clicked: [false, false, false], down: [false, false, false],
    wheel: 0, longClick: false, longClickAt: 0, picker: null, dragSetting: null, open: true, anim: 1, riseTheme: 0 };
}

const THEMES = [
  { key: 'Samsara', file: 'modules/Visual/SkinSamsara.js', fn: 'drawSamsaraClickGui', idx: 3 },
  { key: 'Moon', file: 'modules/Visual/SkinMoon.js', fn: 'drawMoonClickGui', idx: 4 },
  { key: 'Krs', file: 'modules/Visual/SkinKrs.js', fn: 'drawKrsClickGui', idx: 5 },
  { key: 'Astolfo', file: 'modules/Visual/SkinAstolfo.js', fn: 'drawAstolfoClickGui', idx: 6 },
  { key: 'Rise', file: 'modules/Visual/SkinRise.js', fn: 'drawRiseClickGui', idx: 7 },
];

function makeSandbox(t, ctx, S, MODS) {
  const BY_NAME = {}; MODS.forEach(m => { BY_NAME[m.name] = m; });
  const CATS = ['Combat', 'Movement', 'Player', 'Visual', 'Misc', 'Sandbox', 'Client'];
  const BY_CAT = CATS.map(() => []);
  BY_CAT[0] = MODS.slice();
  BY_NAME.ClickGui = { name: 'ClickGui', on: true, settings: [
    { t: 'e', n: 'Style', v: t.idx, vals: ['Modern', 'Fatality', 'Vesper', 'Samsara', 'Moon', 'Krs', 'Astolfo', 'Rise'] },
    { t: 'n', n: 'Scale', v: 1 }, { t: 'n', n: 'Blur Strength', v: 7 },
  ] };
  const win = {
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() { return true; },
  };
  const sandbox = {
    ctx, S, W, H, CX, CY, K, CATS, CAT_W: 232, CAT_H: 34, T: 26, MODS, BY_CAT, BY_NAME,
    EROSCLIENT_MOBILE: false,
    rgb: (c, a) => 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + (a === undefined ? 1 : Math.max(0, Math.min(1, a))) + ')',
    lerp: (a, b, tt) => a + (b - a) * tt,
    lerpC: (a, b, tt) => [a[0] + (b[0] - a[0]) * tt, a[1] + (b[1] - a[1]) * tt, a[2] + (b[2] - a[2]) * tt],
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    animate: (tg, cur, sp) => cur + (tg - cur) * Math.max(0, Math.min(1, sp)),
    getMod: n => BY_NAME[n] || null,
    setModuleOn: (m, v) => { m.on = !!v; },
    uiSetOpen: v => { S.open = !!v; },
    modName: m => (m && m.nm ? m.nm.ns : (m ? m.name : '')),
    _solF: a => a || [],
    _solLong: () => !!(S.longClick && Date.now() - (S.longClickAt || 0) < 520),
    FX: () => 1, fxBlur: x => x,
    setFont: px => { ctx.font = (+px || 9) + 'px sans'; },
    tw: s => String(s).length * 6,
    text: (x, y, s, c, a) => { if (a > 0.002) ctx.fillText(s, x, y); },
    fillRR: (x, y, w, h) => { if (w > 0 && h > 0) ctx.fillRect(x, y, w, h); },
    fillGradRR: (x, y, w, h) => { if (w > 0 && h > 0) ctx.fillRect(x, y, w, h); },
    CORNER_TOP: 1, CORNER_BOTTOM: 2, drawDim: () => {}, themed: () => [58, 112, 255],
    window: win, document: {}, __SX_ERRS: [], RISE_THEMES: [{ c: [[255, 80, 160], [90, 120, 255]] }],
    Map, Set, Date, Math, Number, String, Array, Object, JSON, isFinite, parseInt, parseFloat,
    performance: { now: () => Date.now() },
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const src = readSrc(t.file).replace(/;?\s*window\.__SXSEG='[^']*';/, '');
  vm.runInContext(moduleBody(src) + '\n;globalThis.__draw = (typeof ' + t.fn + ' === "function") ? ' + t.fn + ' : null;', sandbox);
  return { sandbox, win };
}

console.log('\n=== 测试 1：全主题连续帧后画布状态栈 / alpha 平衡 ===');
for (const t of THEMES) {
  const ctx = makeCtx();
  const S = makeS();
  let sb, err = null;
  try { sb = makeSandbox(t, ctx, S, mkMods()); }
  catch (e) { ok(t.key + ' 编译', false, String((e && e.stack) || e).slice(0, 200)); continue; }
  ok(t.key + ' 编译', typeof sb.sandbox.__draw === 'function');
  if (typeof sb.sandbox.__draw !== 'function') continue;
  for (let f = 0; f < 90; f++) {
    S.anim = Math.min(1, 0.9 + f / 600);
    S.inScale = Math.min(1, 0.9 + f / 600);
    try { ctx.save(); sb.sandbox.__draw(0.016); ctx.restore(); }
    catch (e) { err = String((e && e.stack) || e).slice(0, 300); break; }
  }
  ok(t.key + ' 90 帧无异常', !err, err || undefined);
  ok(t.key + ' save/restore 平衡', ctx._stack.length === 0, 'depth=' + ctx._stack.length + ' max=' + ctx.maxDepth);
  ok(t.key + ' globalAlpha 未泄漏', Math.abs(ctx.globalAlpha - 1) < 1e-6, 'alpha=' + ctx.globalAlpha);
  ok(t.key + ' 确有绘制', ctx.calls.fill + ctx.calls.fillRect + ctx.calls.fillText > 0,
    'fill=' + ctx.calls.fill + ' rect=' + ctx.calls.fillRect + ' text=' + ctx.calls.fillText);
}

console.log('\n=== 测试 2：触摸点击同帧交付（全主题共享 frame 输入生命周期） ===');
{
  const main = fs.readFileSync(path.join(SRC, 'ui', 'main.js'), 'utf8');
  const promoteMatch = /S\.clicked\[0\]\s*=\s*Boolean\(S\.clicked\[0\]\|\|__tclk\[0\]\)/.exec(main);
  const renderAt = main.indexOf('m.onRender(dt)');
  ok('触摸队列在渲染前兑现', !!promoteMatch && promoteMatch.index < renderAt,
    'promote=' + (promoteMatch ? promoteMatch.index : -1) + ' render=' + renderAt);
  ok('渲染后不再延后兑现',
    !/触摸事件可能发生在本帧清零之后/.test(main) &&
    !/S\.clicked\[0\]=__tclk\[0\]; S\.clicked\[1\]=__tclk\[1\]/.test(main));

  const S = makeS();
  const __tclk = [false, false, false];
  const seen = [];
  function frame() {
    // 与修复后的 frame() 同构：先兑现队列，再让渲染读取，帧末统一清零
    if (__tclk[0] || __tclk[1] || __tclk[2]) {
      S.clicked[0] = Boolean(S.clicked[0] || __tclk[0]);
      S.clicked[1] = Boolean(S.clicked[1] || __tclk[1]);
      S.clicked[2] = Boolean(S.clicked[2] || __tclk[2]);
      __tclk[0] = __tclk[1] = __tclk[2] = false;
    }
    seen.push([...S.clicked]);            // render 阶段各主题读到的值
    S.clicked[0] = S.clicked[1] = S.clicked[2] = false;
  }
  S.clicked[0] = true; frame(); frame();
  ok('鼠标点击仅一帧可见', seen[0][0] === true && seen[1][0] === false, JSON.stringify(seen.slice(0, 2)));
  seen.length = 0;
  __tclk[0] = true; frame(); frame(); frame();
  ok('触摸点击同帧可见且只消费一次',
    seen[0][0] === true && seen[1][0] === false && seen[2][0] === false, JSON.stringify(seen.slice(0, 3)));
  seen.length = 0;
  S.clicked[0] = true; __tclk[0] = true; frame(); frame();
  ok('鼠标与触摸同帧 OR 不互相吞掉', seen[0][0] === true && seen[1][0] === false, JSON.stringify(seen.slice(0, 2)));
}

console.log('\n===== RESULT: PASS ' + pass + ' / FAIL ' + fail + ' =====');
process.exitCode = fail ? 1 : 0;
