/* 诊断：数值设置项为何变 NaN。复刻四套主题的写入公式，逐个检查边界输入。 */
'use strict';
const C = require('./lib/config');
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v); // 与真实 core.js 一致
const clampSafe = (v, a, b) => !Number.isFinite(v) ? a : (v < a ? a : (v > b ? b : v));

function report(label, fn) {
  const r = fn();
  console.log(label, '=>', r);
}

console.log('=== 1. Modern 数值写入 (visual.js 1047-1055) ===');
// const nv=((gmx-rect.x)/span)*(st.max-st.min)+st.min; st.v=clamp(nv,min,max); st.v=Math.round(st.v/st.step)*st.step;
function modernWrite(gmx, rectX, span, min, max, step) {
  let nv = ((gmx - rectX) / span) * (max - min) + min;
  let v = clamp(nv, min, max);
  v = Math.round(v / step) * step;
  return v;
}
report('正常 gmx=100 rect=50 span=200 min=0 max=10 step=0.5', () => modernWrite(100, 50, 200, 0, 10, 0.5));
report('step=0', () => modernWrite(100, 50, 200, 0, 10, 0));
report('span=0', () => modernWrite(100, 50, 0, 0, 10, 0.5));
report('gmx=NaN (K/inScale 污染)', () => modernWrite(NaN, 50, 200, 0, 10, 0.5));
report('min=max', () => modernWrite(100, 50, 200, 5, 5, 0.5));

console.log('\n=== 2. Fatality 数值写入 (visual.js 2038) ===');
// setting.v = Math.round((setting.min + nx * span) / setting.step) * setting.step; clamp
function ftWrite(nx, min, max, step) {
  const span = Math.max(0.0001, max - min);
  let v = Math.round((min + nx * span) / step) * step;
  v = clamp(v, min, max);
  return v;
}
report('step=0', () => ftWrite(0.5, 0, 10, 0));
report('nx=NaN', () => ftWrite(NaN, 0, 10, 0.5));

console.log('\n=== 3. Astolfo astApply (SkinAstolfo.js 145-150) ===');
// step = Number(s.step)||0.01; v=Math.round((v-min)/step)*step+min; clamp
function astWrite(v, min, max, step) {
  const st = Number(step) || 0.01;
  let x = Math.round((v - min) / st) * st + min;
  return clamp(Math.round(x * 1e4) / 1e4, min, max);
}
report('step 缺失(undefined)', () => astWrite(5, 0, 10, undefined));
report('step=0', () => astWrite(5, 0, 10, 0));
report('v=NaN', () => astWrite(NaN, 0, 10, 0.5));

console.log('\n=== 4. clamp 对 NaN 的行为（核心）===');
report('clamp(NaN,0,10)', () => clamp(NaN, 0, 10));
report('clampSafe(NaN,0,10)', () => clampSafe(NaN, 0, 10));
report('Math.max(0.0001, NaN)', () => Math.max(0.0001, NaN));

console.log('\n=== 5. uiScaleK 与 K 传播 ===');
function uiScaleK(v) { return clamp(Number.isFinite(v) && v > 0 ? v : 1, 0.6, 1.6); }
report('Scale=NaN -> uiScaleK', () => uiScaleK(NaN));
report('Scale=0.001 -> uiScaleK', () => uiScaleK(0.001));
report('K=min(1,1920/1680)*uiScaleK(NaN)', () => Math.min(1, 1920/1680) * uiScaleK(NaN));
