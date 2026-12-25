/* 移动端友好专项验证（2026-12）
 * 覆盖：多重移动端检测 / 强制覆盖 / 双域名判定 / 移动端引导层差异化 /
 *        fab 透明度事件驱动 / 桌面端零副作用。
 * 运行：node unified-tools/verify-mobile-friendly.js
 */
'use strict';
const fs = require('fs');
const C = require('./lib/config');
const path = require('path');
const vm = require('vm');
const ROOT = process.env.EROSCLIENT_ROOT || path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'erosclient-unified', 'src');
const OUT = C.OUT;
let fail = 0, pass = 0;
function ok(label, cond) {
  console.log((cond ? 'PASS ' : 'FAIL ') + label);
  if (cond) pass++; else fail++;
}
function read(p) { return C.readSrc(p); }

/* ---------- 1. 多重移动端检测逻辑（抽函数体在沙箱里跑真实分支） ---------- */
const core = read('ui/core.js');
const detectStart = core.indexOf('const EROSCLIENT_MOBILE = (() => {');
const detectEnd = core.indexOf('window.EROSCLIENT_MOBILE = EROSCLIENT_MOBILE;');
const detectSrc = core.slice(detectStart, detectEnd);

function runDetect(env) {
  const sandbox = {
    window: Object.assign({
      matchMedia: env.matchMedia
        ? (q) => ({ matches: env.coarse && /coarse/.test(q) })
        : undefined,
      innerWidth: env.vw || 1200,
      EROSCLIENT_MOBILE: env.forced
    }, env.extra || {}),
    navigator: {
      userAgent: env.ua || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120',
      maxTouchPoints: env.touch ? 5 : 0
    },
    location: { search: env.search || '' },
    localStorage: { getItem: (k) => (env.saved || {})[k] || null },
    console
  };
  if (env.noTouchStart === false) sandbox.window.ontouchstart = null;
  vm.createContext(sandbox);
  vm.runInContext(detectSrc + '\nglobalThis.__r = EROSCLIENT_MOBILE;', sandbox);
  return sandbox.__r;
}

ok('detect: 普通安卓 UA', runDetect({ ua: 'Mozilla/5.0 (Linux; Android 13; SM-S918B) Mobile Safari', touch: true, coarse: true, matchMedia: true }) === true);
ok('detect: iPhone UA', runDetect({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Mobile/15E Safari', touch: true, coarse: true, matchMedia: true }) === true);
ok('detect: 鸿蒙 UA', runDetect({ ua: 'Mozilla/5.0 (Linux; HarmonyOS 4.0) Mobile Safari', touch: true, coarse: true, matchMedia: true }) === true);
ok('detect: 微信内嵌 UA', runDetect({ ua: 'Mozilla/5.0 (iPhone) MicroMessenger/8.0 Mobile/15E', touch: true, coarse: true, matchMedia: true }) === true);
ok('detect: 桌面 Chrome 不误判', runDetect({ ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120', touch: false, coarse: false, matchMedia: true, vw: 1920 }) === false);
ok('detect: URL ?erosmobile=1 强制', runDetect({ ua: 'desktop', touch: false, coarse: false, matchMedia: true, search: '?erosmobile=1' }) === true);
ok('detect: URL ?erosmobile=0 强制桌面', runDetect({ ua: 'Mozilla/5.0 (Linux; Android 13) Mobile Safari', touch: true, coarse: true, matchMedia: true, search: '?erosmobile=0' }) === false);
ok('detect: localStorage 记住移动', runDetect({ ua: 'desktop', touch: false, coarse: false, matchMedia: true, saved: { 'erosclient.mobile': '1' } }) === true);
ok('detect: 外层注入 true 强制', runDetect({ ua: 'desktop', touch: false, coarse: false, matchMedia: true, forced: true }) === true);
ok('detect: 外层注入 false 强制桌面', runDetect({ ua: 'Mozilla/5.0 (iPhone) Mobile Safari', touch: true, coarse: true, matchMedia: true, forced: false }) === false);
ok('detect: 触摸+窄屏启发式（无 UA 无 coarse）', runDetect({ ua: 'Mozilla/5.0 (Linux; U; Android 11) Version/4.0 Safari', touch: true, coarse: false, matchMedia: false, vw: 390 }) === true);
ok('detect: 诊断出口存在', core.indexOf('window.__erosclientDetectMobile =') >= 0);

/* ---------- 2. 双域名 / 双路径判定 ---------- */
const pre = read('_preamble.js');
const isGameLine = pre.slice(pre.indexOf('const IS_GAME ='), pre.indexOf('if (IS_GAME)'));
ok('IS_GAME accepts bilibilitoy', isGameLine.indexOf('bilibilitoy\\.com') >= 0 || isGameLine.indexOf('bilibilitoy.com') >= 0);
ok('IS_GAME accepts bilibili.com', isGameLine.indexOf('bilibili\\.com') >= 0 || isGameLine.indexOf('bilibili.com') >= 0);
ok('IS_GAME accepts trailing-slash path', isGameLine.indexOf('potatoepic(\\/|$)') >= 0);
ok('IS_GAME optional www', isGameLine.indexOf('(www\\.)?') >= 0 || isGameLine.indexOf('(www.)?') >= 0);

function runIsGame(host, pathname) {
  const sandbox = { location: { hostname: host, pathname }, console };
  vm.createContext(sandbox);
  vm.runInContext(isGameLine + '\nglobalThis.__g = IS_GAME;', sandbox);
  return sandbox.__g;
}
ok('IS_GAME 线上外壳 bilibili.com 无尾斜杠', runIsGame('www.bilibili.com', '/toy/potatoepic') === true);
ok('IS_GAME 游戏页 bilibilitoy.com 带尾斜杠', runIsGame('www.bilibilitoy.com', '/toy/potatoepic/') === true);
ok('IS_GAME 游戏页带 hash 路径', runIsGame('www.bilibilitoy.com', '/toy/potatoepic/57267118414848-v88798/index.html') === true);
ok('IS_GAME 拒绝无关路径', runIsGame('www.bilibili.com', '/video/BV1') === false);
ok('IS_GAME 拒绝无关域名', runIsGame('example.com', '/toy/potatoepic') === false);

/* ---------- 3. 移动端引导层 ---------- */
const boot = read('_mobile-bootstrap.js');
ok('bootstrap forces viewport device-width', /width=device-width/.test(boot));
ok('bootstrap viewport-fit=cover', /viewport-fit=cover/.test(boot));
ok('bootstrap sets mobile signal only with touch', /hasTouch && window\.EROSCLIENT_MOBILE !== false/.test(boot));
ok('bootstrap respects erosmobile=0 override', /EROSCLIENT_MOBILE !== false/.test(boot));
ok('bootstrap disables tap highlight', /-webkit-tap-highlight-color:transparent/.test(boot));
ok('bootstrap touch CSS scoped to hosts', /#erosclient-root/.test(boot) && /#erosclient-fab/.test(boot));
ok('bootstrap never touches game canvas', !/getElementById\(['"]gl['"]\)|getElementsByTagName\(['"]canvas['"]\)|getContext\(/.test(boot));
ok('bootstrap idempotent style guard', /document\.getElementById\('erosclient-mobile-touchcss'\)/.test(boot));
ok('bootstrap fails safe', /catch \(_\)/.test(boot));

/* ---------- 4. fab 透明度事件驱动（零降级：更快 + 省电） ---------- */
const fabBlock = core.slice(core.indexOf('js/mobile-fab.js'));
ok('fab opacity uses MutationObserver', /new MutationObserver\(syncFabOpacity\)/.test(fabBlock));
ok('fab observes open attr', /attributeFilter: \['data-erosclient-open'\]/.test(fabBlock));
ok('fab opacity fallback poll', /setInterval\(syncFabOpacity, 250\)/.test(fabBlock));
ok('fab no unconditional 250ms poll', !/setInterval\(\(\) => \{\s*const open = document\.documentElement/.test(fabBlock));

/* ---------- 5. 产物差异化 + 语法 ---------- */
const desk = fs.readFileSync(C.USER, 'utf8');
const mob = fs.readFileSync(C.MOBILE, 'utf8');
ok('mobile artifact has bootstrap', mob.indexOf('data-erosmobile') >= 0);
ok('desktop artifact has NO bootstrap', desk.indexOf('data-erosmobile') < 0);
ok('mobile artifact viewport', mob.indexOf('width=device-width') >= 0);
ok('mobile artifact longer than desktop', mob.length > desk.length);
ok('mobile still has fab', mob.indexOf('erosclient-fab') >= 0);
ok('mobile still has fullscreen host', mob.indexOf('__erosclientFullscreenHost') >= 0);
ok('mobile still has CN map', mob.indexOf('const CN_MODS={') >= 0);
ok('mobile description mentions viewport', /@description.*viewport/.test(mob));

/* ---------- 6. Via 合成触摸兜底 + 触摸目标尺寸（2026-12 第二轮） ---------- */
const shellSrc = core.slice(core.indexOf('/* ===== js/mobile-shell.js ====='), core.indexOf(';try{window.__SX_SEGS.push'));
ok('tab has click handler', /b\.addEventListener\('click', pickTab/.test(shellSrc));
ok('tab has touchend fallback', /b\.addEventListener\('touchend'/.test(shellSrc));
ok('tab touchend debounced 240ms', /b\.__lastTouch \|\| 0\) < 240/.test(shellSrc));
ok('quick btn has click handler', /b\.addEventListener\('click', fire/.test(shellSrc));
ok('quick btn has touchend fallback', /b\.addEventListener\('touchend', fire/.test(shellSrc));
ok('quick btn click+touchend share one fire debounce (iOS synthetic click)', /let lastFire = 0;[\s\S]*?now - lastFire < 400/.test(shellSrc));
ok('tab touch target >=40px (phone 40 / tablet 44)', /'height:' \+ \(tablet \? '44px' : '40px'\)/.test(shellSrc));
ok('tab min-width >=44px (phone 44 / tablet 56)', /'min-width:' \+ \(tablet \? '56px' : '44px'\)/.test(shellSrc));
ok('styleTab returns cssText (no undefined prefix)', /if \(el\) el\.style\.cssText = css;\s*return css;/.test(shellSrc));
ok('paint preserves geometry via setProperty', /st\.setProperty\('border-color'/.test(shellSrc));
ok('paint no longer wipes cssText', !/tabs\[i\]\.style\.cssText = styleTab/.test(shellSrc));
ok('quick btn >=40px (phone 40 / tablet 46)', /'min-width:' \+ \(isTablet \? '54px' : '44px'\), 'height:' \+ bh/.test(shellSrc));
ok('bar height 52px', /const BAR_H = 52;/.test(shellSrc));
ok('quick menu max-height for small screens', /max-height:calc\(100vh - 96px\)/.test(shellSrc));
ok('quick menu scrollable', /overflow-y:auto/.test(shellSrc));
ok('card top yields to taller tab bar', /EROSCLIENT_MOBILE \? 54 : 0/.test(core));
ok('desktop still zero DOM for shell', /_barMobile[\s\S]{0,400}if \(!_barMobile\)/.test(core));

console.log('\nMOBILE-FRIENDLY PASS ' + pass + ' / FAIL ' + fail);
process.exit(fail ? 1 : 0);
