/* ═══════════════════════════════════════════════════════════════════════════
   Vesper ClickGui 卡片几何回归断言

   验证「模块开关」与「设置箭头 chevron」在绘制坐标和点击热区上都不重叠。
   做法：直接从 visual.js 源码提取 VSP.CHIP、swX/chX 公式与点击热区条件，
   用 new Function 在给定 cx/cw 下求值，避免测试脚本与源码各写一套常量而漂移。

   用法：node unified-tools/verify-vesper-geom.js
   ═══════════════════════════════════════════════════════════════════════════ */
'use strict';
const C = require('./lib/config');
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'erosclient-unified', 'src', 'mods', 'visual.js');
const src = fs.readFileSync(SRC, 'utf8');

function must(re, label) {
  const m = re.exec(src);
  if (!m) { console.error('FAIL 提取失败: ' + label); process.exit(1); }
  return m;
}
function num(re, label) { return Number(must(re, label)[1]); }
function evalExpr(expr, names, vals) {
  const keys = Object.keys(names);
  return new Function(...keys, 'return (' + expr + ')')(...keys.map(k => vals[k]));
}
function overlap(a, b) { return a[0] < b[1] && b[0] < a[1]; }

// ── 从源码提取真实公式 ──
const CHIP = num(/CHIP:\s*(\d+)/, 'VSP.CHIP');
const swExpr = must(/const swX = (cx \+ cw - 13 - VSP\.CHIP);/, '开关左边缘 swX 公式')[1];
const chExpr = must(/const chX = (swX - \d+);/, '箭头热区中心 chX 公式')[1];
const chDrawExpr = must(/const chx = (cx \+ cw - 13 - VSP\.CHIP - \d+)/, '箭头绘制 chx 公式')[1];
const hitPadL = num(/else if \(gmx >= chX - (\d+) && gmx <= chX \+ (\d+)\) chevHit = i;/, '箭头热区半径');
const hitPadR = num(/else if \(gmx >= chX - \d+ && gmx <= chX \+ (\d+)\) chevHit = i;/, '箭头热区半径(右)');
const swHit = /if \(gmx >= swX\) cardHit = i;/.test(src);

const CX = 0, CW = 330;                 // Vesper 卡片宽：双列 (760-54-18*2-10)/2
const V = { CHIP };
const vals = { cx: CX, cw: CW, VSP: V };
const swX = evalExpr(swExpr, { cx: 1, cw: 1, VSP: 1 }, vals);
const chX = evalExpr(chExpr, { swX: 1 }, { swX });
const chDrawX = evalExpr(chDrawExpr, { cx: 1, cw: 1, VSP: 1 }, vals);

const switchRect = [swX, swX + CHIP];
const chevRect = [chX - hitPadL, chX + hitPadR];
const chevDrawRect = [chDrawX, chDrawX + 2.5];
const switchCenter = swX + CHIP / 2;
const chevCenter = (chevRect[0] + chevRect[1]) / 2;

const checks = [
  ['开关热区判定存在 (gmx >= swX -> cardHit)', swHit],
  ['箭头热区与开关不重叠', !overlap(chevRect, switchRect)],
  ['箭头绘制与开关不重叠', !overlap(chevDrawRect, switchRect)],
  ['箭头绘制落在自身点击热区内', chevDrawRect[0] >= chevRect[0] && chevDrawRect[1] <= chevRect[1]],
  ['开关中心不落入箭头热区', !(switchCenter >= chevRect[0] && switchCenter <= chevRect[1])],
  ['箭头中心不落入开关热区', !(chevCenter >= switchRect[0] && chevCenter <= switchRect[1])],
  ['箭头在开关左侧', chDrawX + 2.5 <= swX],
];

let fails = 0;
console.log('Vesper 卡片几何：CHIP=' + CHIP + ' 开关=[' + switchRect.join(',') +
  '] 箭头热区=[' + chevRect.join(',') + '] 箭头绘制=[' + chevDrawRect.join(',') + ']');
for (const [name, ok] of checks) {
  console.log((ok ? 'PASS ' : 'FAIL ') + name);
  if (!ok) fails++;
}
console.log('VESPER GEOM FAILURES ' + fails);
process.exit(fails ? 1 : 0);
