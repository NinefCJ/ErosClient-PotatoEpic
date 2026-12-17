/* 运行时冒烟：在 mock Canvas 上下文里真实跑三套 ClickGui 一帧，
 * 确认 draw 函数不抛错、有实际绘制调用。构建成功 ≠ 运行时无错。 */
'use strict';
const fs = require('fs');
const path = require('path');
const SRC = 'H:/Opencode/Workspace/1/erosclient-unified/src';
let fail = 0;
function ok(label, cond, extra) {
  console.log((cond ? 'PASS ' : 'FAIL ') + label + (extra ? ' :: ' + extra : ''));
  if (!cond) fail += 1;
}

// 提取文件中一个函数（按大括号配平）
function grab(file, name) {
  const s = fs.readFileSync(path.join(SRC, file), 'utf8');
  const m = new RegExp('function ' + name + '\\b').exec(s);
  if (!m) throw new Error('missing ' + name);
  let d = 0, end = -1;
  const open = s.indexOf('{', m.index);
  for (let j = open; j < s.length; j++) {
    if (s[j] === '{') d++;
    else if (s[j] === '}') { d--; if (!d) { end = j + 1; break; } }
  }
  return s.slice(m.index, end);
}
// 提取模块体：去掉 __SXSEG 标记与最外层 try/catch，让 const 常量与函数处于同一作用域
function moduleBody(file) {
  let s = fs.readFileSync(path.join(SRC, file), 'utf8');
  s = s.replace(/;?\s*window\.__SXSEG='[^']*';/, '');
  const t1 = s.indexOf('try {'), t2 = s.indexOf('try{');
  const tStart = t1 >= 0 ? t1 : t2;
  const braceOpen = s.indexOf('{', tStart);
  if (braceOpen < 0) throw new Error('no try opener in ' + file);
  // 大括号配平：从最外层 try 的 { 找到它的匹配 }，内部 try/catch 会正确嵌套
  let d = 0, close = -1;
  for (let j = braceOpen; j < s.length; j++) {
    if (s[j] === '{') d++;
    else if (s[j] === '}') { d--; if (!d) { close = j; break; } }
  }
  if (close < 0) throw new Error('unbalanced braces in ' + file);
  return s.slice(braceOpen + 1, close);
}

// mock CanvasRenderingContext2D
function makeCtx() {
  const calls = { fillText: 0, fill: 0, stroke: 0, fillRect: 0, arc: 0 };
  const noop = () => {};
  return {
    calls: calls,
    canvas: { width: 1200, height: 800 },
    globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1,
    font: '', textBaseline: '', textAlign: '', lineCap: '', lineJoin: '',
    shadowColor: '', shadowBlur: 0, shadowOffsetY: 0,
    save: noop, restore: noop, translate: noop, scale: noop, rotate: noop,
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
    quadraticCurveTo: noop, bezierCurveTo: noop, rect: noop, clip: noop,
    ellipse: noop, strokeRect: noop, clearRect: noop,
    fill() { calls.fill++; }, stroke() { calls.stroke++; },
    fillRect() { calls.fillRect++; },
    fillText() { calls.fillText++; },
    arc() { calls.arc++; },
    measureText(s) { return { width: String(s).length * 5 }; },
    createLinearGradient() { return { addColorStop: noop }; },
    createRadialGradient() { return { addColorStop: noop }; }
  };
}

// 共享 mock 环境（模拟 __erosclientStartUI 作用域）
const W = 1200, H = 800, CX = 600, CY = 400, K = 1;
const ctx = makeCtx();
const S = {
  inScale: 1, mx: 600, my: 400, clicked: [false, false, false], down: [false, false, false],
  wheel: 0, longClick: false, picker: null, dragSetting: null, open: true
};
const CATS = ['Combat', 'Movement', 'Player', 'Visual', 'Misc', 'Sandbox', 'Client'];
const mkMod = (name, on) => ({
  name: name, on: on, cat: 'Combat',
  nm: { l: name.toLowerCase(), ls: name, n: name, ns: name },
  settings: [
    { t: 'b', n: 'Enabled', v: 1 },
    { t: 'n', n: 'Range', v: 3, min: 1, max: 10, step: 0.5 },
    { t: 'e', n: 'Mode', v: 0, vals: ['A', 'B', 'C'] },
    { t: 'c', n: 'Color', v: [255, 0, 0] }
  ]
});
const MODS = [
  mkMod('Aura', true), mkMod('ESP', false), mkMod('AimBot', true),
  mkMod('TriggerBot', false), mkMod('ClickGui', true), mkMod('Hud', true),
  mkMod('Arraylist', true), mkMod('DynamicIsland', true), mkMod('TargetHUD', true)
];
const BY_CAT = [MODS.slice(0, 3), MODS.slice(3, 5), MODS.slice(5, 6), MODS.slice(6, 8), MODS.slice(8, 9)];
function rgb(c, a) { return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + (a === undefined ? 1 : a) + ')'; }
function lerpC(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function lerp(a, b, t) { return a + (b - a) * t; }
function animate(to, from, t) { return from + (to - from) * Math.min(1, Math.max(0, t)); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
/* visual.js 提供的共享绘制词汇（Astolfo 段直接复用） */
const CORNER_TOP = 1, CORNER_BOTTOM = 2;
function setFont(px, bold) { ctx.font = (bold ? '700 ' : '400 ') + px + 'px sans-serif'; }
function tw(s, px, bold) { setFont(px, bold); return String(s).length * (px * 0.55); }
function text(x, y, s, c, a, bold, _bold2, px) { ctx.fillText(String(s), x, y); }
function fillRR(x, y, w, h, r, c, a) {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = rgb(c || [0, 0, 0], a === undefined ? 1 : a);
  ctx.fillRect(x, y, w, h);
}
function drawDim() {}
const getMod = (n) => MODS.find(m => m.name === n) || null;
const setModuleOn = (m, v) => { m.on = !!v; };
const _solF = (a) => a || [];
const _solLong = () => false;
const uiSetOpen = (v) => { S.open = v; };
function modName(m) { return m && m.nm ? m.nm.ns : (m ? m.name : ''); }
const FX = () => 1;
const fxBlur = (x) => x;
const EROSCLIENT_MOBILE = false;
const __SX_ERRS = [];
function makeGlobals() {
  return {
    ctx, S, W, H, CX, CY, K, CATS, MODS, BY_CAT, rgb, lerpC, lerp, animate, clamp,
    CORNER_TOP, CORNER_BOTTOM, setFont, tw, text, fillRR, drawDim,
    getMod, setModuleOn, _solF, _solLong, uiSetOpen, modName, FX, fxBlur,
    EROSCLIENT_MOBILE, __SX_ERRS, Date, Math, Number, String, Array, Object, JSON,
    window: {}, console: console
  };
}

function runSkin(file, drawName, label) {
  const body = moduleBody(file);
  const g = makeGlobals();
  const names = Object.keys(g);
  const vals = names.map(n => g[n]);
  let draw;
  try {
    const factory = new Function(...names, body + '\nreturn ' + drawName + ';');
    draw = factory(...vals);
  } catch (e) {
    ok(label + ' compiles', false, e && e.message);
    return;
  }
  ok(label + ' compiles', typeof draw === 'function');
  ctx.calls.fillText = 0; ctx.calls.fill = 0;
  let err = null;
  try { draw(1, 0.016); } catch (e) { err = e; }
  ok(label + ' draws one frame without throwing', !err, err && (err.stack || err.message));
  ok(label + ' actually painted', ctx.calls.fillText > 0 || ctx.calls.fill > 0,
    'text=' + ctx.calls.fillText + ' fill=' + ctx.calls.fill);
}

runSkin('modules/Visual/SkinSamsara.js', 'drawSamsaraClickGui', 'Samsara');
runSkin('modules/Visual/SkinMoon.js', 'drawMoonClickGui', 'Moon');
runSkin('modules/Visual/SkinKrs.js', 'drawKrsClickGui', 'Krs');
runSkin('modules/Visual/SkinAstolfo.js', 'drawAstolfoClickGui', 'Astolfo');

console.log('\nSKIN SMOKE FAILURES:', fail);
process.exit(fail ? 1 : 0);
