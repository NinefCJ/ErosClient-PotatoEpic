/* 修复真实 userscript 中 ClickGui 皮肤跨段不可见的问题
 * ---------------------------------------------------------------------------
 * 根因：构建产物是 IIFE + 'use strict'，各 Skin*.js 用 try{...}catch 包裹，
 * 块内 function 声明在严格模式下是块级绑定，drawClickGui() 的分派段在另一个
 * 块里 typeof drawXxxClickGui === 'function' 恒为 false，于是所有 8 套 Style
 * 都回落到 Modern 分类卡片。修复：显式导出到 window，分派读 window。
 * 顺带修 visScaleOf 同类作用域 bug（Notifications/Keystrokes 渲染报错）。
 * 运行：node unified-tools/fix-skin-dispatch.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const VIS = path.join(ROOT, 'erosclient-unified', 'src', 'mods', 'visual.js');
const SKINDIR = path.join(ROOT, 'erosclient-unified', 'src', 'modules', 'Visual');

const norm = (s) => s.replace(/\r\n/g, '\n');
const crlf = (s) => s.replace(/\n/g, '\r\n');
let vis = norm(fs.readFileSync(VIS, 'utf8'));
const report = [];
function rep(from, to, label, expect) {
  const n = vis.split(from).length - 1;
  if (expect !== undefined && n !== expect) {
    throw new Error(label + ': expected ' + expect + ' occurrences, got ' + n);
  }
  vis = vis.split(from).join(to);
  report.push(label + ': ' + n);
}

const SKINS = ['Fatality', 'Vesper', 'Samsara', 'Moon', 'Krs', 'Astolfo', 'Rise'];
for (const name of SKINS) {
  rep("typeof draw" + name + "ClickGui==='function'",
      "typeof window.draw" + name + "ClickGui==='function'",
      'dispatch-guard-' + name, 1);
  rep('draw' + name + 'ClickGui(a,dt||0.016)',
      'window.draw' + name + 'ClickGui(a,dt||0.016)',
      'dispatch-call-' + name, 1);
}

/* Fatality / Vesper 定义在 mods/visual.js 顶层，显式挂 window 供分派统一读取 */
rep('/* ===== modules/Visual/Watermark.js ===== */',
    "/* 皮肤分派统一走 window：严格模式块级函数声明不跨段可见 */\n" +
    "window.drawFatalityClickGui = drawFatalityClickGui;\n" +
    "window.drawVesperClickGui = drawVesperClickGui;\n\n" +
    '/* ===== modules/Visual/Watermark.js ===== */',
    'export-fatality-vesper', 1);

/* riseStyleEnabled：Style 枚举扩到 8 套后 v===1 是 Fatality，不是 Rise */
rep("function riseStyleEnabled(){\n  const cg = BY_NAME.ClickGui;\n  return Boolean(cg && cg.settings && cg.settings.find((s) => s.n === 'Style')?.v === 1);\n}",
    "function riseStyleEnabled(){\n  const cg = BY_NAME.ClickGui;\n  const st = cg && cg.settings && cg.settings.find((s) => s.n === 'Style');\n  return Boolean(st && st.vals && st.vals[st.v] === 'Rise');\n}",
    'riseStyleEnabled', 1);

/* visScaleOf 定义在 Arraylist 段的 try 块内，导出 + 调用点改 window */
rep('function alCfg(){ return getMod(\'Arraylist\'); }',
    "window.visScaleOf = visScaleOf;\nfunction alCfg(){ return getMod('Arraylist'); }",
    'export-visScaleOf', 1);
rep("const _ks = visScaleOf('Keystrokes');",
    "const _ks = (window.visScaleOf || (() => 1))('Keystrokes');",
    'call-visScaleOf-Keystrokes', 1);
rep("const _ns = visScaleOf('Notifications');",
    "const _ns = (window.visScaleOf || (() => 1))('Notifications');",
    'call-visScaleOf-Notifications', 1);

fs.writeFileSync(VIS, crlf(vis), 'utf8');

/* 5 个独立皮肤段：在 try 块内、catch 之前显式导出绘制入口 */
const EXPORTS = [
  ['SkinSamsara.js', "window.__erosSamStyle = 'Samsara';", 'drawSamsaraClickGui'],
  ['SkinMoon.js', "window.__erosMoonStyle='Moon';", 'drawMoonClickGui'],
  ['SkinKrs.js', "window.__erosKrsStyle='Krs';", 'drawKrsClickGui'],
  ['SkinAstolfo.js', "window.__erosAstStyle = 'Astolfo';", 'drawAstolfoClickGui'],
  ['SkinRise.js', 'function gxIn(){return false;}', 'drawRiseClickGui']
];
for (const [file, anchor, fn] of EXPORTS) {
  const p = path.join(SKINDIR, file);
  let s = norm(fs.readFileSync(p, 'utf8'));
  if (s.indexOf(anchor) < 0) throw new Error(file + ': anchor not found');
  if (s.indexOf('window.' + fn + ' = ' + fn) < 0) {
    s = s.replace(anchor, anchor + '\n/* 严格模式块级函数不跨段可见：显式导出到 window 供 drawClickGui 分派 */\nwindow.' + fn + ' = ' + fn + ';');
    fs.writeFileSync(p, crlf(s), 'utf8');
  }
  report.push('export-' + file + ': ' + fn);
}

console.log(report.join('\n'));
