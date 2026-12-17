/* 手机悬浮球 / 全中文 / 水印 Eros / 全屏重挂载 专项验证
 * 运行：node unified-tools/verify-mobile-cn.js
 */
'use strict';
const fs = require('fs');
const C = require('./lib/config');
const path = require('path');
const vm = require('vm');
const ROOT = process.env.EROSCLIENT_ROOT || path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'erosclient-unified', 'src');
const BUILD = C.OUT;
let fail = 0;
function ok(label, cond) {
  console.log((cond ? 'PASS ' : 'FAIL ') + label);
  if (!cond) fail += 1;
}
function eq(label, a, b) {
  const good = JSON.stringify(a) === JSON.stringify(b);
  console.log((good ? 'PASS ' : 'FAIL ') + label + ' :: ' + JSON.stringify(a) + (good ? '' : ' (want ' + JSON.stringify(b) + ')'));
  if (!good) fail += 1;
}
function read(p) { return fs.readFileSync(path.join(SRC, p), 'utf8'); }

/* ---------- 1. 中文映射 ---------- */
const visual = read('mods/visual.js');
const sandbox = {};
vm.createContext(sandbox);
/* 抽出 CN_MODS / CN_CATS 两个字面量求值 */
const cnBlock = visual.slice(visual.indexOf('const CN_MODS={'), visual.indexOf('window.__erosclientCatCN='));
vm.runInContext(cnBlock + '\nglobalThis.__cn=CN_MODS; globalThis.__cats=CN_CATS;', sandbox);
const CN = sandbox.__cn;
const CATS = sandbox.__cats;

ok('CN map has >180 entries', Object.keys(CN).length > 180);
['Aura', 'TriggerBot', 'SilentAim', 'Arraylist', 'Interface', 'Watermark', 'ClickGui', 'LowEndBoost',
  'ACEvasion', 'InfAmmo', 'CustomServer', 'UIDSpoof', 'CreativeInv', 'LevelInfo', 'ClickGui'
].forEach((k) => ok('CN has ' + k, typeof CN[k] === 'string' && /[\u4e00-\u9fa5]/.test(CN[k])));
eq('CATS all chinese', Object.keys(CATS).map(k => /[\u4e00-\u9fa5]/.test(CATS[k])), [true, true, true, true, true, true, true]);
eq('Client category chinese', CATS.Client, '客户端');
eq('every CN value contains chinese', Object.keys(CN).filter(k => !/[\u4e00-\u9fa5]/.test(CN[k])), []);

/* modName 优先返回中文：静态断言函数体含中文表查找且在前 */
const fn = visual.slice(visual.indexOf('function modName(m){'), visual.indexOf('function modName(m){') + 400);
ok('modName checks CN map first', fn.indexOf('CN_MODS_N[cnNorm(key)]') >= 0 && fn.indexOf('if(cn) return cn') >= 0);
ok('modName falls back to nm', fn.indexOf('m.nm[k]') >= 0);

/* arraylist / skins use modName */
ok('arraylist uses modName', visual.indexOf('const raw=modName(m)||m.name') >= 0);
['SkinSamsara', 'SkinMoon', 'SkinKrs', 'SkinAstolfo'].forEach((f) => {
  ok(f + ' uses modName', read('modules/Visual/' + f + '.js').indexOf('modName(') >= 0);
});

/* 分类标题中文：5 处显示点都接了 __erosclientCatCN */
ok('default skin cat title chinese', /__erosclientCatCN\(CATS\[i\]\)/.test(visual));
ok('core cat names chinese', read('ui/core.js').indexOf('CATS.map(c => window.__erosclientCatCN(c))') >= 0);
ok('astolfo cat chinese', /__erosclientCatCN\(col\.cat\)/.test(read('modules/Visual/SkinAstolfo.js')));
ok('moon cat chinese', /__erosclientCatCN\(CATS\[MST\.cat\]/.test(read('modules/Visual/SkinMoon.js')));
ok('krs cat chinese', /__erosclientCatCN\(CATS\[i\]\)/.test(read('modules/Visual/SkinKrs.js')));
ok('samsara cat chinese', /__erosclientCatCN\(SAM\.CATS\[i\]\)/.test(read('modules/Visual/SkinSamsara.js')));

/* ---------- 2. 水印 Eros ---------- */
ok('watermark main text = Eros', visual.indexOf("const text='Eros', size=45*wmScale") >= 0);
ok('watermark vesper sub = Eros', visual.indexOf("const word='vesper', sub='Eros'") >= 0);
ok('no erosclient main watermark text left', visual.indexOf("const text='erosclient'") < 0);
ok('fatality header = Eros', visual.indexOf("Y + (FTL.HEADER - 17) / 2, 'Eros'") >= 0);
/* Style 枚举值需保留 ErosClient（联动索引依赖） */
ok('watermark style enum kept', visual.indexOf('vals:["ErosClient","7 Days","Vesper"]') >= 0);

/* ---------- 3. 悬浮球 ---------- */
const core = read('ui/core.js');
ok('fab module present', core.indexOf('js/mobile-fab.js') >= 0);
ok('fab id = erosclient-fab', core.indexOf("const FAB_ID = 'erosclient-fab'") >= 0);
ok('fab text = E', /fab\.textContent = 'E'/.test(core));
ok('fab mobile gated', /__erosclientIsMobile/.test(core.slice(core.indexOf('js/mobile-fab.js'))));
ok('fab toggles clickgui', /core\.toggle\(\)/.test(core) && /__erosclientCore/.test(core));
ok('fab draggable', /fab\.addEventListener\('touchmove'/.test(core) && /fab\.style\.left = x/.test(core));
ok('fab pre-stamped data-pot', /fab\.setAttribute\('data-pot', '1'\)/.test(core));
ok('fab high z-index', /z-index:2147482800/.test(core));
ok('fab singleton guard', core.indexOf('if (window.__erosclientFab)') >= 0);

/* ---------- 4. 全屏重挂载 ---------- */
ok('fullscreen module present', core.indexOf('js/fullscreen-host.js') >= 0);
ok('detects fullscreenElement', /document\.fullscreenElement \|\| document\.webkitFullscreenElement/.test(core));
ok('reparents all hosts', ['erosclient-root', 'erosclient-mobile-shell', 'erosclient-fab', 'erosclient-gun-hud', 'erosclient-plus-hud']
  .every(id => core.indexOf("'" + id + "'") >= 0));
ok('listens fullscreenchange', /'fullscreenchange', 'webkitfullscreenchange'/.test(core));
ok('hooks requestFullscreen', /methods = \['requestFullscreen', 'webkitRequestFullscreen'/.test(core));
ok('fallback interval', /setInterval\(sync, 400\)/.test(core));
ok('restores to home on exit', /back\.appendChild\(el\)/.test(core));
ok('fullscreen singleton guard', core.indexOf('if (window.__erosclientFullscreenHost)') >= 0);

/* ---------- 4b. 桌面端零副作用隔离 ---------- */
const shellBlock = core.slice(core.indexOf('/* ===== js/mobile-shell.js ====='), core.indexOf('/* ===== js/fullscreen-host.js ====='));
const fsBlock = core.slice(core.indexOf('/* ===== js/fullscreen-host.js ====='), core.indexOf('/* ===== js/mobile-fab.js ====='));
const fabBlock = core.slice(core.indexOf('/* ===== js/mobile-fab.js ====='));
ok('shell gated off on desktop', /if \(!_barMobile\)/.test(shellBlock) && /__erosclientIsMobile/.test(shellBlock));
ok('shell no DOM/timer on desktop', /window\.__erosclientMobileShell = \{\s*el: \(\) => null/.test(shellBlock) && shellBlock.indexOf('setInterval') >= shellBlock.indexOf('if (!_barMobile)'));
ok('fullscreen gated off on desktop', /if \(!_fsMobile\)/.test(fsBlock));
ok('fullscreen no global hook on desktop', fsBlock.indexOf('if (!_fsMobile)') < fsBlock.indexOf('function hookFs'));
ok('fab desktop stub has mobile=false', /if \(!isMobile\) \{[\s\S]{0,120}mobile: false/.test(fabBlock));
ok('shell desktop stub has mobile=false', /if \(!_barMobile\) \{[\s\S]{0,160}mobile: false/.test(shellBlock));
ok('fullscreen desktop stub has mobile=false', /if \(!_fsMobile\) \{[\s\S]{0,200}mobile: false/.test(fsBlock));

/* ---------- 4c. 悬浮球增强：位置记忆 + 长按快选 ---------- */
ok('fab position persisted', /const POS_KEY = 'erosclient\.fab\.pos'/.test(core) && /localStorage\.setItem\(POS_KEY/.test(core));
ok('fab position restored', /function restorePos\(\)/.test(core) && /restorePos\(\);/.test(core));
ok('fab position clamped after resize', /window\.addEventListener\('resize'[\s\S]{0,400}fab\.style\.left/.test(fabBlock));
ok('fab long-press menu', /const LONG_MS = 480/.test(core) && /function showQuick\(\)/.test(core) && /buildQuick\(\)/.test(core));
ok('fab long-press fires menu not toggle', /if \(longFired\)[\s\S]{0,120}return;/.test(core));
ok('fab quick uses setOpen unique entry', /core\.setOpen\(true\)/.test(core));
ok('fab menu mobile-only DOM', /if \(quick \|\| !isMobile\) return quick;/.test(core));
ok('fab drag saves position', /if \(moved\) \{[\s\S]{0,220}savePos\(x, y\)/.test(core));

/* ---------- 4d. shell 轮询改属性观察（功能不减反增） ---------- */
ok('shell uses MutationObserver', /new MutationObserver\(\(\) => \{ paint\(\); \}\)/.test(shellBlock));
ok('shell observes open attr', /attributeFilter: \['data-erosclient-open'\]/.test(shellBlock));
ok('shell keeps polling fallback', /catch \(_\) \{[\s\S]{0,80}setInterval\(paint, 400\)/.test(shellBlock));

/* ---------- 5. 白名单 ---------- */
['_preamble.js', 'extension/erosclient-guard.js'].forEach((f) => {
  const s = read(f);
  ok(f + ' whitelists __erosclientFab', s.indexOf("'__erosclientFab'") >= 0);
  ok(f + ' whitelists __erosclientFullscreenHost', s.indexOf("'__erosclientFullscreenHost'") >= 0);
  ok(f + ' whitelists __erosclientCatCN', s.indexOf("'__erosclientCatCN'") >= 0);
  ok(f + ' whitelists __erosclientModCN', s.indexOf("'__erosclientModCN'") >= 0);
});

/* ---------- 6. 构建产物含改动 ---------- */
const userscripts = fs.readdirSync(BUILD).filter(f => /\.user\.js$/.test(f));
ok('userscript artifacts exist', userscripts.length > 0);
userscripts.forEach((f) => {
  const s = fs.readFileSync(path.join(BUILD, f), 'utf8');
  ok(f + ' has Eros watermark', s.indexOf("const text='Eros', size=45*wmScale") >= 0);
  ok(f + ' has fab', s.indexOf('erosclient-fab') >= 0);
  ok(f + ' has fullscreen host', s.indexOf('__erosclientFullscreenHost') >= 0);
  ok(f + ' has CN map', s.indexOf('const CN_MODS={') >= 0);
});

console.log('\nMOBILE/CN FAILURES ' + fail);
process.exit(fail ? 1 : 0);
