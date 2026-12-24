/* 诊断：量化各 ClickGui 皮肤 + ArrayList 的实际绘制字号。
 * 用有状态 mock ctx 记录 setFont 的 px 与 scale 调用链，找出"字号特别小"的根因。 */
'use strict';
const C = require('./lib/config');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');

function read(p) { return C.readSrc(p); }

function moduleBody(file) {
  let s = read(file);
  s = s.replace(/;?\s*window\.__SXSEG='[^']*';/, '');
  const t1 = s.indexOf('try {'), t2 = s.indexOf('try{');
  const tStart = t1 >= 0 ? t1 : t2;
  const braceOpen = s.indexOf('{', tStart);
  if (braceOpen < 0) throw new Error('no try opener in ' + file);
  let d = 0, close = -1;
  for (let j = braceOpen; j < s.length; j++) {
    if (s[j] === '{') d++;
    else if (s[j] === '}') { d--; if (!d) { close = j; break; } }
  }
  return s.slice(braceOpen + 1, close);
}

function makeCtx(rec) {
  let stack = [];
  const ctx = {
    _scale: 1, _fontPx: 12, globalAlpha: 1, shadowBlur: 0, shadowColor: '',
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, textBaseline: 'top',
    save() { stack.push({ s: this._scale, a: this.globalAlpha, sb: this.shadowBlur, sc: this.shadowColor }); },
    restore() { const x = stack.pop(); if (x) { this._scale = x.s; this.globalAlpha = x.a; this.shadowBlur = x.sb; this.shadowColor = x.sc; } },
    scale(x, y) { this._scale *= Number(x); if (!Number.isFinite(this._scale)) rec.badScale++; },
    translate() {}, rotate() {}, setTransform(a, b, c, d) { this._scale = a; },
    beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, fill() {}, closePath() {},
    fillRect() {}, strokeRect() {}, clearRect() {}, arc() {}, quadraticCurveTo() {}, bezierCurveTo() {},
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    measureText(s) { return { width: String(s).length * this._fontPx * 0.55 }; },
    fillText(s) { rec.fonts.push(this._fontPx * this._scale); rec.texts.push(String(s).slice(0, 20)); },
    strokeText(s) { rec.fonts.push(this._fontPx * this._scale); },
    drawImage() {},
  };
  Object.defineProperty(ctx, 'font', {
    get() { return this._fontString || ''; },
    set(v) {
      this._fontString = v;
      const m = /([\d.]+)px/.exec(String(v));
      this._fontPx = m ? parseFloat(m[1]) : NaN;
      if (!Number.isFinite(this._fontPx)) rec.badFont++;
    }
  });
  return ctx;
}

function bootSkin(file, extra) {
  const rec = { fonts: [], texts: [], badScale: 0, badFont: 0 };
  const ctx = makeCtx(rec);
  const W = 1920, H = 1080, CX = 960, CY = 540, K = 1;
  const S = { inScale: 1, mx: 1200, my: 800, clicked: [false, false, false], down: [false, false, false],
    wheel: 0, open: true, anim: 1, picker: null, dragSetting: null, longClick: false };
  const CATS = ['Combat', 'Movement', 'Player', 'Visual', 'Misc', 'Sandbox', 'Client'];
  function mkMod(name, on) { return { name, on, cat: 'Combat', nm: { l: name.toLowerCase(), ls: name, n: name, ns: name },
    settings: [{ t: 'b', n: 'Enabled', v: 1 }, { t: 'n', n: 'Range', v: 3, min: 1, max: 10, step: 0.5 },
      { t: 'e', n: 'Mode', v: 0, vals: ['A', 'B', 'C'] }, { t: 'c', n: 'Color', v: [255, 0, 0] }] }; }
  const MODS = [mkMod('Aura', true), mkMod('ESP', false), mkMod('AimBot', true), mkMod('ClickGui', true), mkMod('Hud', true)];
  const BY_CAT = CATS.map(() => MODS);
  const sandbox = {
    window: {}, document: { getElementById() { return null; } }, console,
    Map, Set, Date, Math, Number, String, Array, Object, JSON, Boolean, parseFloat, parseInt, isNaN, isFinite,
    ctx, S, W, H, CX, CY, K, CATS, MODS, BY_CAT,
    EROSCLIENT_MOBILE: false, __SX_ERRS: [],
    rgb: (c, a) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a === undefined ? 1 : a})`,
    lerp: (a, b, t) => a + (b - a) * t,
    lerpC: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
    clamp: (v, a, b) => v < a ? a : (v > b ? b : v),
    getMod: (n) => MODS.find(m => m.name === n) || null,
    setModuleOn: (m, v) => { m.on = !!v; },
    _solF: (a) => a || [], _solLong: () => false, uiSetOpen: (v) => { S.open = v; },
    modName: (m) => m && m.nm ? m.nm.ns : (m ? m.name : ''),
    FX: () => 1, fxBlur: (x) => x,
    setFont: (px, bold) => { ctx.font = (bold ? '700 ' : '400 ') + px + 'px test'; },
    tw: (s, px, bold) => { ctx.font = (bold ? '700 ' : '400 ') + px + 'px test'; return String(s).length * px * 0.55; },
    text: (x, y, s, c, a, sh, b, px) => { ctx.font = (b ? '700 ' : '400 ') + (px || 9) + 'px test'; ctx.fillText(s, x, y); },
    fillRR() {}, drawDim() {}, CORNER_TOP: 1, CORNER_BOTTOM: 2,
  };
  Object.assign(sandbox, extra || {});
  vm.createContext(sandbox);
  const body = moduleBody(file);
  try { vm.runInContext(body, sandbox, { filename: file }); }
  catch (e) { rec.compileErr = String(e && e.stack || e); }
  return { rec, sandbox, ctx, S };
}

console.log('=== ClickGui 皮肤实测字号（1920x1080, K=1, 6 帧）===');
const SKINS = [
  ['Samsara', 'modules/Visual/SkinSamsara.js', 'drawSamsaraClickGui'],
  ['Moon', 'modules/Visual/SkinMoon.js', 'drawMoonClickGui'],
  ['Krs', 'modules/Visual/SkinKrs.js', 'drawKrsClickGui'],
  ['Astolfo', 'modules/Visual/SkinAstolfo.js', 'drawAstolfoClickGui'],
  ['Rise', 'modules/Visual/SkinRise.js', 'drawRiseClickGui'],
];
for (const [name, file, fn] of SKINS) {
  const b = bootSkin(file);
  if (b.rec.compileErr) { console.log(name, 'COMPILE ERR', b.rec.compileErr.slice(0, 200)); continue; }
  for (let i = 0; i < 6; i++) {
    try { b.sandbox[fn] && b.sandbox[fn](1, 0.016); }
    catch (e) { b.rec.runErr = String(e && e.message || e); break; }
  }
  const f = b.rec.fonts.filter(x => Number.isFinite(x) && x > 0).map(x => Math.round(x * 10) / 10);
  console.log(`${name.padEnd(9)} n=${f.length} min=${Math.min(...f)} max=${Math.max(...f)} badScale=${b.rec.badScale} badFont=${b.rec.badFont} runErr=${b.rec.runErr || '-'}`);
}

console.log('\n=== ArrayList 字号（drawArrayList 在 visual.js 内，用真实 FS 公式复算）===');
for (const scale of [0.85, 0.5, 0.2, NaN]) {
  const K = 1;
  const FS = 25 * (Number(scale) || 0.85);
  const eff = FS * K;
  console.log(`Scale=${String(scale).padEnd(5)} FS=${FS}  eff(px)=${eff} ${eff < 12 ? '<<< 特别小' : ''}`);
}
console.log('clamp(NaN,0.2,2) =', ((v, a, b) => v < a ? a : (v > b ? b : v))(NaN, 0.2, 2));
console.log('Math.max(0.0001, NaN) =', Math.max(0.0001, NaN));
