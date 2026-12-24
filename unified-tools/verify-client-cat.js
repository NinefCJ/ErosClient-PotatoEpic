/* Client 分类验证（javascript-testing-patterns）
 *
 * 验证「ClickGui 相关模块独立成 Client 列表」的完整接线：
 *  - core.js CATS 含 Client 且追加在末尾（既有索引不变）；
 *  - 12 个界面类模块 cat=Client，无遗漏、无误迁；
 *  - 中文名 / 两套图标映射 / Rise / Astolfo 分类色表齐备；
 *  - 皮肤消费点（BY_CAT/CATS.indexOf）能取到 Client；
 *  - 验证/展示脚本分类数组同步；产物含 Client。
 * 运行：node unified-tools/verify-client-cat.js
 */
'use strict';
const fs = require('fs');
const C = require('./lib/config');
const path = require('path');
const vm = require('vm');

let fails = 0, passes = 0;
function ok(name, cond, detail) {
  if (cond) { passes++; console.log('PASS ' + name + (detail ? ' :: ' + detail : '')); }
  else { fails++; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}
const ROOT = path.resolve(__dirname, '..');
function read(p) { return (p.includes("/src/") || p.startsWith("src/")) ? C.readSrc(p) : fs.readFileSync(path.join(ROOT, p), 'utf8'); }
const core = read('src/ui/core.js');
const visual = read('src/mods/visual.js');
const low = read('src/modules/Visual/LowEndBoost.js');
const rise = read('src/modules/Visual/SkinRise.js');
const astolfo = read('src/modules/Visual/SkinAstolfo.js');
const build = read(C.USER_REL);

const CLIENT_MODS = ['ClickGui', 'Interface', 'Arraylist', 'Watermark', 'FxQuality', 'LowEndBoost',
  'HudEditor', 'Notifications', 'MusicPlayer', 'DynamicIsland', 'Keystrokes', 'HealthText'];

/* 从源码抽取 register({...}) 的 name/cat（name 后 200 字符内取 cat） */
function catalog(s) {
  const out = {};
  const re = /name\s*:\s*["']([A-Za-z0-9 ]+)["']/g;
  let m;
  while ((m = re.exec(s))) {
    const chunk = s.slice(m.index, m.index + 220);
    const c = /\bcat\s*:\s*["']([^"']+)["']/.exec(chunk);
    if (c && !out[m[1]]) out[m[1]] = c[1];
  }
  return out;
}

console.log('=== A. 分类定义 ===');
const catsLiteral = /const CATS\s*=\s*\[([^\]]+)\]/.exec(core);
ok('CATS 字面量存在', !!catsLiteral);
const catsArr = catsLiteral ? catsLiteral[1].split(',').map(s => s.trim().replace(/["']/g, '')) : [];
ok('CATS 共 7 类', catsArr.length === 7, catsArr.join('/'));
ok('CATS 含 Client', catsArr.indexOf('Client') >= 0);
ok('Client 追加在末尾（既有索引 0..5 不变）',
  catsArr.slice(0, 6).join(',') === 'Combat,Movement,Player,Visual,Misc,Sandbox' && catsArr[6] === 'Client');
ok('BY_CAT 按 CATS 动态映射', /BY_CAT\s*=\s*CATS\.map\(/.test(core));
ok('对外类别数接口动态', build.includes('__erosclientCatCount') && core.includes('() => CATS.length'));

console.log('=== B. 12 个模块归位 ===');
const cat = Object.assign(catalog(visual), catalog(low));
CLIENT_MODS.forEach(nm => ok('cat[Client] ' + nm, cat[nm] === 'Client', String(cat[nm])));
ok('恰好 12 个 Client 模块', Object.keys(cat).filter(k => cat[k] === 'Client').length === 12,
  String(Object.keys(cat).filter(k => cat[k] === 'Client').length));
/* 反查：不应误迁其它模块到 Client */
const unexpected = Object.keys(cat).filter(k => cat[k] === 'Client' && CLIENT_MODS.indexOf(k) < 0);
ok('无误迁其它模块', unexpected.length === 0, unexpected.join(','));
/* 世界视觉类仍留在 Visual（抽查） */
['ESP', 'Tracers', 'Skeleton', 'ItemESP', 'Breadcrumbs', 'Nametags'].forEach(nm => {
  const c = (catalog(visual) && catalog(read('src/mods/gameplay.js')))[nm];
  if (c) ok(nm + ' 未误迁', c !== 'Client', c);
});

console.log('=== C. 中文名 / 图标映射 ===');
/* 求值 CN_CATS 字面量 */
const cnBlock = visual.slice(visual.indexOf('const CN_CATS='), visual.indexOf('function cnNorm'));
const sandbox = {}; vm.createContext(sandbox);
vm.runInContext(cnBlock + '\nglobalThis.__cats=CN_CATS;', sandbox);
ok('CN_CATS.Client = 客户端', sandbox.__cats.Client === '客户端', String(sandbox.__cats.Client));
ok('__erosclientCatCN 接 CN_CATS', visual.includes('window.__erosclientCatCN=(en)=>CN_CATS[en]||en'));
ok('Modern 图标映射含 Client', /ICONS=\{[^}]*Client:'g'/.test(visual));
ok('Fatality 图标映射含 Client', /FT_ICONS\s*=\s*\{[^}]*Client:\s*'g'/.test(visual));
ok('Rise CAT_CN 含 Client', /CAT_CN=\{[^}]*Client:'客户端'/.test(rise));
ok('Astolfo 分类色表含 Client', /AST_COLORS\s*=\s*\{[^}]*Client:/.test(astolfo));

console.log('=== D. 皮肤消费点兼容 ===');
/* Rise: RISE_CATS 有 Client 条目，且走 CATS.indexOf(key) */
ok('Rise RISE_CATS 含 Client 页', /RISE_CATS=\[[\s\S]{0,600}?\{key:'Client',label:'客户端'/.test(rise));
ok('Rise riseRowMods 用 CATS.indexOf(key)', /const i=CATS\.indexOf\(key\)/.test(rise));
/* Moon/Krs/Astolfo 用全局 CATS/BY_CAT 动态索引 */
read('src/modules/Visual/SkinMoon.js');
ok('Moon 用全局 CATS.length 循环', /for\(let i=0;i<CATS\.length;i\+\+\)/.test(read('src/modules/Visual/SkinMoon.js')));
ok('Krs 用全局 CATS 循环', /for\(let i=0;i<CATS\.length;i\+\+\)/.test(read('src/modules/Visual/SkinKrs.js')));
ok('Astolfo 用全局 CATS 动态列', /const cats = \(typeof CATS !== 'undefined'\) \? CATS/.test(astolfo));

console.log('=== E. 验证/展示脚本分类同步 ===');
const scripts = [
  ['unified-tools/verify-mobile-cn.js', 'Client category chinese'],
  ['unified-tools/verify-clickgui-state.js', "'Sandbox', 'Client'"],
  ['unified-tools/smoke-skins.js', "'Sandbox', 'Client'"],
  ['unified-tools/gen-module-catalog.js', "['Client', '客户端']"],
  ['unified-tools/diag-ui-font.js', "'Sandbox', 'Client'"],
];
scripts.forEach(([f, needle]) => ok(f + ' 已同步 Client', read(f).includes(needle)));

console.log('=== F. 产物一致性 ===');
ok('产物 CATS 含 Client', /const CATS=\["Combat","Movement","Player","Visual","Misc","Sandbox","Client"\]/.test(build));
ok('产物 CN 客户端', build.includes("Client:'客户端'"));
ok('产物 12 模块 cat Client', (() => {
  const c = catalog(build);
  return CLIENT_MODS.every(nm => c[nm] === 'Client');
})());
ok('产物 Rise 客户端页', build.includes("{key:'Client',label:'客户端'"));
ok('产物图标 Client', build.includes("Client:'g'"));

console.log('\nRESULT: PASS ' + passes + ' / FAIL ' + fails);
process.exit(fails ? 1 : 0);
