/* 修复皮肤段对 _solF / _solLong 的跨段引用
 * ---------------------------------------------------------------------------
 * 与 fix-skin-dispatch.js 同源：mods/visual.js 的 ClickGui.js 段被 try{} 包裹，
 * 段内 function _solF / _solLong 是严格模式块级绑定，后续段（Fatality / Vesper /
 * SkinSamsara / SkinMoon / SkinKrs）拿不到，导致 4 套皮肤绘制抛
 * "ReferenceError: _solF is not defined"，且长按交互静默失效。
 * 做法：段内导出到 window，跨段调用统一走 window（带安全回退，不削弱功能）。
 * 运行：node unified-tools/fix-skin-scope.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const norm = (s) => s.replace(/\r\n/g, '\n');
const crlf = (s) => s.replace(/\n/g, '\r\n');
const VIS = path.join(ROOT, 'erosclient-unified', 'src', 'mods', 'visual.js');
const SKINDIR = path.join(ROOT, 'erosclient-unified', 'src', 'modules', 'Visual');
const FILES = [VIS].concat(
  ['SkinSamsara.js', 'SkinMoon.js', 'SkinKrs.js', 'SkinAstolfo.js', 'SkinRise.js']
    .map((f) => path.join(SKINDIR, f))
);

let total = { solF: 0, solLong: 0, typeofGuard: 0 };
for (const p of FILES) {
  let s = norm(fs.readFileSync(p, 'utf8'));
  const before = s;
  /* typeof 守卫先改，避免后面的 _solLong() 替换把守卫里的调用改坏后残留 */
  s = s.replace(/typeof _solLong\s*===\s*'function'/g, () => {
    total.typeofGuard++;
    return "typeof window._solLong==='function'";
  });
  /* 跳过 function 声明本身；其余调用改走 window */
  s = s.replace(/(?<!function )\b_solF\(/g, () => {
    total.solF++;
    return '(window._solF||((a)=>a))(';
  });
  s = s.replace(/(?<!function )\b_solLong\(\)/g, () => {
    total.solLong++;
    return 'window._solLong()';
  });
  if (s !== before) fs.writeFileSync(p, crlf(s), 'utf8');
  console.log(path.basename(p) + ': changed=' + (s !== before));
}

/* 在 ClickGui.js 段的 try 块内（catch 之前）导出两个共享函数 */
let vis = norm(fs.readFileSync(VIS, 'utf8'));
const anchor = "}catch(_e){try{window.__SX_FAIL.push('modules/Visual/ClickGui.js')";
if (vis.indexOf(anchor) < 0) throw new Error('ClickGui.js segment anchor not found');
if (vis.indexOf('window._solF=_solF;') < 0) {
  vis = vis.replace(anchor,
    '/* 跨段共享：严格模式块级函数只在 ClickGui.js 段内可见，显式导出 */\n' +
    'window._solF=_solF;window._solLong=_solLong;\n' + anchor);
  fs.writeFileSync(VIS, crlf(vis), 'utf8');
}
console.log('export window._solF/_solLong: ok');
console.log('replacements:', JSON.stringify(total));
