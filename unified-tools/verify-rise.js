/* Rise-PotatoEpic 移植专项验证：
 * 1. 悼念段落已从 README/CHANGELOG 删除
 * 2. Rise 皮肤段与模块段进入构建清单与产物
 * 3. Rise 皮肤 39 主题 / 4 模式 / 中文分类 / 分派 / 滚动
 * 4. Rise 独有模块注册、命令别名、中文映射
 * 5. vendor 引擎资源完整且被构建脚本复制
 */
'use strict';
const fs = require('fs');
const C = require('./lib/config');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let fails = 0, passes = 0;
function ok(name, cond) {
  if (cond) { passes++; console.log('PASS ' + name); }
  else { fails++; console.log('FAIL ' + name); }
}
function read(p) { return (p.includes("/src/") || p.startsWith("src/")) ? C.readSrc(p) : fs.readFileSync(path.join(ROOT, p), 'utf8'); }
function exists(p) { return fs.existsSync(path.join(ROOT, p)); }

const SEGS = JSON.parse(read('erosclient-unified/tools/segments.json'));
const u = read('erosclient-unified/src/mods/visual.js');
const skin = read('erosclient-unified/src/modules/Visual/SkinRise.js');
const rise = read('erosclient-unified/src/mods/rise.js');
const riseExtra = read('erosclient-unified/src/mods/rise-extra.js');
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
ok('skin in userscript segments', C.hasSegment('userscript', 'modules/Visual/SkinRise.js'));
ok('skin in ui segments', C.hasSegment('ui', 'modules/Visual/SkinRise.js'));
ok('modules in userscript segments', C.hasSegment('userscript', 'mods/rise.js'));
ok('modules in ui segments', C.hasSegment('ui', 'mods/rise.js'));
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
ok('clickgui style includes Rise', u.includes('"Astolfo","Rise","NextGen"]'));
ok('clickgui dispatches Rise', u.includes("stName==='Rise'&&typeof window.drawRiseClickGui==='function'")
  && skin.includes('window.drawRiseClickGui = drawRiseClickGui;'));
ok('touch dispatch Rise', main.includes('style === 7') && main.includes('window.__erosRiseScrollBy'));

/* 3b. Rise-extra 新模块移植（2026-12 上游续作） */
ok('rise-extra in userscript segments', C.hasSegment('userscript', 'mods/rise-extra.js'));
ok('rise-extra in ui segments', C.hasSegment('ui', 'mods/rise-extra.js'));
ok('rise-extra segment marker', riseExtra.includes("window.__SXSEG='mods/rise-extra.js'"));
for (const n of ['Target Info', 'Chat', 'VL Tracker', 'Possessed AI']) {
  ok('rise-extra module ' + n + ' registered', riseExtra.includes("name: '" + n + "'"));
}
ok('rise-extra 8 target modes', riseExtra.includes("['BMS', 'Compact', 'Modern', 'Novoline', 'Godly', 'Creida Modern', 'Exhibition', 'Wurst']"));
ok('rise-extra chat channel', riseExtra.includes("RX_CHAT = 'erosclient-chat'") && riseExtra.includes("channel: RX_CHAT"));
ok('rise-extra vl channel', riseExtra.includes("RX_VL = 'erosclient-vltracker'"));
ok('rise-extra possessed channel', riseExtra.includes("RX_POS = 'erosclient-possessed'"));
ok('rise-extra game-side bridge', riseExtra.includes('window.ErosClientGame') && riseExtra.includes('bridge.onConfig'));
ok('rise-extra possession hooks', riseExtra.includes('hookOnMessage') && riseExtra.includes('hookOnFired') && riseExtra.includes('possessTick'));
ok('rise-extra default off', (riseExtra.match(/defaultOn: false/g) || []).length >= 4);
ok('r3.0.1 HotBar port', riseExtra.includes("name: 'HotBar'")
  && riseExtra.includes("channel: 'erosclient-hotbar'")
  && riseExtra.includes("k: 'showXp'"));
ok('r3.0.1 NextGen skin', skin.includes('window.drawNextGenClickGui = drawNextGenClickGui;')
  && u.includes("stName==='NextGen'&&typeof window.drawNextGenClickGui==='function'"));
ok('rise-extra CN map', u.includes("'Target Info':'目标详情'") && u.includes("'Possessed AI':'附身 AI'"));
ok('whitelist rise-extra globals', read('erosclient-unified/src/_preamble.js').includes("'__erosclientRiseExtra'")
  && read('erosclient-unified/src/extension/erosclient-guard.js').includes("'__erosclientRiseExtra'"));

/* 4. 独有模块 */
for (const n of ['CookieLogin', 'TEST', 'Rise TargetHUD', '2D ESP', 'BPS Counter', 'UnLock']) {
  ok('module ' + n + ' registered', rise.includes("name:'" + n + "'"));
}
const bundleB = C.readSrc('mods/bundle-b.js');
const bundleA = C.readSrc('mods/bundle-a.js');
ok('ToggleSounds single register with no dead keys',
  (bundleB.match(/name:\s*'ToggleSounds'/g) || []).length === 1
  && !bundleA.includes('name:\'ToggleSounds\'')
  && !/k:\s*'riseToggle(?:Sound|Vol)'/.test(bundleA + '\n' + bundleB));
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
  'vendor/rise/upstream/modules/Combat/KillAura.js',
  'vendor/rise/upstream/modules/Misc/PossessedAI.js', 'vendor/rise/upstream/modules/Misc/VLTracker.js',
  'vendor/rise/upstream/modules/Visual/Chat.js', 'vendor/rise/upstream/modules/Visual/TargetInfo.js'
];
for (const f of vendorFiles) ok('vendor ' + f.split('/').pop(), exists('erosclient-unified/' + f));
ok('build copies vendor rise', build.includes("const riseVendor = path.join(UNIFIED, 'vendor', 'rise')"));
ok('themes data 39', JSON.parse(read('erosclient-unified/vendor/rise/data/themes695.json')).length === 39);

/* 6. 产物核验 */
const userscript = read(C.USER_REL);
ok('built userscript has Rise skin', userscript.includes('drawRiseClickGui'));
ok('built userscript has Rise modules', userscript.includes('__erosclientRiseModules'));
ok('built userscript has Rise-extra modules', userscript.includes('__erosclientRiseExtra')
  && userscript.includes("name: 'Possessed AI'") && userscript.includes("name: 'Target Info'"));
ok('built userscript has no memorial', !userscript.includes('愿它安息'));

console.log('\nRISE FAILURES ' + fails + ' / PASS ' + passes);
process.exit(fails ? 1 : 0);
