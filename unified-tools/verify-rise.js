/* Rise-PotatoEpic 移植专项验证：
 * 1. 悼念段落已从 README/CHANGELOG 删除
 * 2. Rise 皮肤段与模块段进入构建清单与产物
 * 3. Rise 皮肤 39 主题 / 4 模式 / 中文分类 / 分派 / 滚动
 * 4. Rise 独有模块注册、命令别名、中文映射
 * 5. vendor 引擎资源完整且被构建脚本复制
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let fails = 0, passes = 0;
function ok(name, cond) {
  if (cond) { passes++; console.log('PASS ' + name); }
  else { fails++; console.log('FAIL ' + name); }
}
function read(p) { return fs.readFileSync(path.join(ROOT, p), 'utf8'); }
function exists(p) { return fs.existsSync(path.join(ROOT, p)); }

const SEGS = JSON.parse(read('erosclient-unified/tools/segments.json'));
const u = read('erosclient-unified/src/mods/visual.js');
const skin = read('erosclient-unified/src/modules/Visual/SkinRise.js');
const rise = read('erosclient-unified/src/mods/rise.js');
const main = read('erosclient-unified/src/ui/main.js');
const build = read('unified-tools/build-unified.js');
const readme = read('README.md');
const changelog = read('CHANGELOG.md');

/* 1. 悼念删除 */
ok('README no memorial heading', !readme.includes('## 悼念'));
ok('README no memorial body', !readme.includes('愿它安息') && !readme.includes('悼念 Solstice-GoldenHour'));
ok('README no memorial TOC', !readme.includes('#悼念-solstice-goldenhour'));
ok('CHANGELOG no memorial note', !changelog.includes('悼念段落按历史事实保留'));
ok('upstream reference kept', changelog.includes('LoHJG/rise-potatoepic'));

/* 2. 段接线 */
ok('skin in userscript segments', SEGS.userscript.includes('modules/Visual/SkinRise.js'));
ok('skin in ui segments', SEGS.ui.includes('modules/Visual/SkinRise.js'));
ok('modules in userscript segments', SEGS.userscript.includes('mods/rise.js'));
ok('modules in ui segments', SEGS.ui.includes('mods/rise.js'));
ok('skin segment marker', skin.includes("window.__SXSEG='modules/Visual/SkinRise.js'"));
ok('modules segment marker', rise.includes("window.__SXSEG='mods/rise.js'"));

/* 3. 皮肤规格 */
ok('skin 39 themes', (skin.match(/\{id:'/g) || []).length === 39);
ok('skin 4 modes', skin.includes("const RISE_MODES=['Modern','Wurst','Classic','Creida']"));
ok('skin design PW/PH (upstream 416x338)', skin.includes('PW:416,PH:338') && skin.includes('SB:100'));
ok('skin sidebar concentric circles', skin.includes('l*50/2') && skin.includes('1<<3|1'));
ok('skin 10 categories', skin.includes("{key:'SEARCH',label:'搜索'") && skin.includes("{key:'LANGUAGE',label:'语言'"));
ok('skin theme cards + color chips', skin.includes('themePlace') && skin.includes('RISE_KC'));
ok('skin lang + script pages', skin.includes('function langScreen') && skin.includes('function scriptScreen'));
ok('skin EXPO + flash transitions', skin.includes('const EXPO=') && skin.includes('RST.flash'));
ok('skin category labels CN', skin.includes("key:'SEARCH',label:'搜索'") && skin.includes("label:'战斗'"));
ok('skin upstream design constants', skin.includes('RISE={PW:416,PH:338,PR:12,SB:100'));
ok('skin draw fn', skin.includes('function drawRiseClickGui'));
ok('skin diagnostics', skin.includes('window.__erosclientRise=') && skin.includes('themes:RISE_THEMES.map'));
ok('skin uses modName (CN)', skin.includes('modName(m)'));
ok('skin theme switch', skin.includes('RST.theme=RISE_THEMES.indexOf(t)') && skin.includes('RST.mode=i'));
ok('skin scroll hook', skin.includes('window.__erosRiseScrollBy'));
ok('clickgui style includes Rise', u.includes('"Astolfo","Rise"]'));
ok('clickgui dispatches Rise', u.includes("stName==='Rise'&&typeof window.drawRiseClickGui==='function'")
  && skin.includes('window.drawRiseClickGui = drawRiseClickGui;'));
ok('touch dispatch Rise', main.includes('style === 7') && main.includes('window.__erosRiseScrollBy'));

/* 4. 独有模块 */
for (const n of ['CookieLogin', 'TEST', 'Rise TargetHUD', '2D ESP', 'BPS Counter', 'UnLock', 'ToggleSounds']) {
  ok('module ' + n + ' registered', rise.includes("name:'" + n + "'"));
}
ok('UnLock syncs rise-misc channel', rise.includes("channel:'rise-misc'") && rise.includes("module:'unlock'"));
ok('KillAura alias to Aura', rise.includes("const _names=['KillAura'") && rise.includes("getMod('Aura')"));
ok('no duplicate KillAura register', !rise.includes("name:'KillAura'"));
ok('Rise command alias', main.includes('window.Rise = execute'));
ok('CN map for rise modules', u.includes("KillAura:'自动攻击'") && u.includes("CookieLogin:'Cookie 登录'"));
ok('whitelist rise globals', read('erosclient-unified/src/_preamble.js').includes("'__erosclientRise'"));

/* 5. vendor 资源 */
const vendorFiles = [
  'vendor/rise/src/app.js', 'vendor/rise/src/interface.js',
  'vendor/rise/vendor/imgui.js', 'vendor/rise/vendor/loader.js',
  'vendor/rise/vendor/loader-freetype.js',
  'vendor/rise/data/themes695.json', 'vendor/rise/data/flags.json', 'vendor/rise/data/keycolors.json',
  'vendor/rise/fonts/psr.ttf', 'vendor/rise/fonts/psm.ttf', 'vendor/rise/fonts/psb.ttf',
  'vendor/rise/fonts/ic1.ttf', 'vendor/rise/fonts/ic3.ttf',
  'vendor/rise/upstream/README.md', 'vendor/rise/upstream/js/commands.js',
  'vendor/rise/upstream/modules/Combat/KillAura.js'
];
for (const f of vendorFiles) ok('vendor ' + f.split('/').pop(), exists('erosclient-unified/' + f));
ok('build copies vendor rise', build.includes("const riseVendor = path.join(UNIFIED, 'vendor', 'rise')"));
ok('themes data 39', JSON.parse(read('erosclient-unified/vendor/rise/data/themes695.json')).length === 39);

/* 6. 产物核验 */
const userscript = read('erosclient-1.0.0/ErosClient-v1.0.0.user.js');
ok('built userscript has Rise skin', userscript.includes('drawRiseClickGui'));
ok('built userscript has Rise modules', userscript.includes('__erosclientRiseModules'));
ok('built userscript has no memorial', !userscript.includes('愿它安息'));

console.log('\nRISE FAILURES ' + fails + ' / PASS ' + passes);
process.exit(fails ? 1 : 0);
