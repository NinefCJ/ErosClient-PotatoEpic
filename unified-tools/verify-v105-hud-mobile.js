/* v1.0.5 专项验证：ArrayList 中文放大、大厅门控、默认开启收敛、iPad/iOS 适配。
 * 三层取证：
 *   A. 源码静态断言
 *   B. vm 沙箱真实执行核心判据（alLineFs / __erosHudInGame / fromSyntheticMouse / quick fire）
 *   C. 运行时审计与构建产物断言
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const cp = require('child_process');
const C = require('./lib/config');
const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
function ok(name, cond, detail) {
  if (cond) { pass++; console.log('PASS ' + name + (detail ? ' :: ' + detail : '')); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}
function read(rel) {
  return (rel.includes('/src/') || rel.startsWith('src/'))
    ? C.readSrc(rel) : fs.readFileSync(path.join(ROOT, rel), 'utf8');
}
function sliceBetween(src, startMark, endMark, label) {
  const a = src.indexOf(startMark);
  const b = a >= 0 ? src.indexOf(endMark, a + startMark.length) : -1;
  ok('抽取 ' + label, a >= 0 && b > a, 'a=' + a + ' b=' + b);
  return (a >= 0 && b > a) ? src.slice(a, b) : '';
}

const visual = read('src/mods/visual.js');
const core = read('src/ui/core.js');
const game = read('src/extension/erosclient-game.js');
const bundleB = read('src/mods/bundle-b.js');

console.log('=== A. ArrayList 中文放大与字形补偿 ===');
ok('屏幕字号公式 30*scale / 24..56', /const SCREEN_FS=clamp\(30\*scale,24,56\)/.test(visual));
ok('FS 仍按 KSAFE 反算', /const FS=SCREEN_FS\/KSAFE/.test(visual));
ok('中文字形补偿函数 alLineFs 存在', /function alLineFs\(baseFs,text\)/.test(visual));
ok('CJK 范围含汉字/假名/韩文', /\[\\u2E80-\\u9FFF\\uF900-\\uFAFF\\u3040-\\u30FF\\uAC00-\\uD7AF\]/.test(visual));
ok('量宽用逐行 lineFs', /const lineFs=alLineFs\(FS,raw\+suff\)/.test(visual)
  && /tw\(name,lineFs,true\)/.test(visual));
ok('渐变绘制/普通绘制用逐行 lineFs', /setFont\(r\.lineFs,true\)/.test(visual)
  && /alGradientText\(r\.name,r\.tx,r\.y,r\.lineFs,r\.anim/.test(visual));
ok('行高与命中区域同步逐行 lh', /const lh=MOBILE\?Math\.max\(lineFs\+2/.test(visual)
  && /gmy>=r\.y&&gmy<r\.y\+r\.lh/.test(visual)
  && /fillRR\(rect\.x,rect\.y,rect\.w-rect\.x,r\.lh-1/.test(visual));
ok('中文字体回退链覆盖 iOS/Android/Windows', /"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC"/.test(core));
ok('v6 迁移清理独立字号键中的历史默认', /getItem\('erosclient\.al\.v6'\)/.test(visual)
  && /alIsLegacyScale\(savedScale\)/.test(visual));

const alBlock = sliceBetween(visual, 'const AL_CJK=', '/* 单向截断', 'alLineFs 函数块');
if (alBlock) {
  const ctx = { Math, Number, String, RegExp };
  vm.createContext(ctx);
  vm.runInContext(alBlock + '\nthis.__alLineFs = alLineFs;', ctx);
  const f = ctx.__alLineFs;
  ok('中文行 30px → 35.4px（×1.18）', f(30, '模块列表') === 35.4, String(f(30, '模块列表')));
  ok('拉丁行 30px 保持 30px', f(30, 'Aura') === 30, String(f(30, 'Aura')));
  ok('中英混排行触发补偿', f(30, 'CPS 显示') === 35.4, String(f(30, 'CPS 显示')));
  ok('非法字号兜底 16px', f(NaN, '水印') === 16);
}

console.log('\n=== B. 大厅 Only In Game 门控与状态心跳 ===');
ok('父帧状态含 playing 初值', /playing: false,/.test(core));
ok('游戏帧推 playing 状态', /playing: Boolean\(g && g\.state === 'play'\)/.test(game));
ok('大厅空闲心跳推 playing:false', /gameReady: false, playing: false, fresh: false/.test(game));
ok('__erosHudInGame 统一门控存在', /window\.__erosHudInGame = function \(modName, fallback\)/.test(core));
for (const [fn, mod] of [
  ['drawMusic', 'MusicPlayer'], ['drawIsland', 'DynamicIsland']
]) {
  const re = new RegExp('function ' + fn + '\\([^)]*\\)\\{[\\s\\S]{0,320}__erosHudInGame\\(\\x27' + mod + '\\x27,true\\)');
  ok(fn + ' 接入 Only In Game', re.test(visual));
}
for (const [fn, mod] of [
  ['drawArrayList', 'Arraylist'], ['drawWatermark', 'Watermark']
]) {
  const re = new RegExp('function ' + fn + '\\([^)]*\\)\\{[\\s\\S]{0,320}__erosHudInGame\\(\\x27' + mod + '\\x27,false\\)');
  ok(fn + ' 大厅常显（Only In Game 默认关）', re.test(visual));
}
ok('通知模块接入 Only In Game', /const module = getMod\('Notifications'\);[\s\S]{0,220}__erosHudInGame\('Notifications',true\)/.test(visual));
const settings = C.readSrc('ui/settings.js');
ok('augment 为 Arraylist/Watermark 注入 Only In Game 默认关',
  settings.includes("item.n === 'Only In Game' && (def.name === 'Arraylist' || def.name === 'Watermark')")
  && settings.includes('item.v = false;'));

const gateBlock = sliceBetween(core, '  window.__erosHudInGame = function', '\n  window.addEventListener(\'message\'', '__erosHudInGame');
if (gateBlock) {
  const state = { playing: false, fresh: false, at: 0 };
  const mods = { Arraylist: { settings: [{ n: 'Only In Game', v: true }] },
    AlwaysOn: { settings: [{ n: 'Only In Game', v: false }] } };
  const ctx = {
    window: {}, state, performance: { now: () => 1000 },
    getMod: (n) => mods[n] || null, Boolean
  };
  ctx.window.__erosStatusFresh = (maxAge) =>
    Boolean(state.fresh && (1000 - state.at) <= (Number(maxAge) || 1200));
  vm.createContext(ctx);
  vm.runInContext(gateBlock, ctx);
  const gate = ctx.window.__erosHudInGame;
  ok('大厅 playing=false → 不画', gate('Arraylist', true) === false);
  state.playing = true; state.fresh = true; state.at = 200;
  ok('对局中且心跳新鲜 → 绘制', gate('Arraylist', true) === true);
  state.at = -2000; // 3000ms 前的旧心跳
  ok('对局中心跳过期 → 不画', gate('Arraylist', true) === false);
  state.playing = false;
  ok('用户关闭 Only In Game → 大厅也允许绘制', gate('AlwaysOn', true) === true);
}

console.log('\n=== C. 默认开启视觉模块收敛 ===');
const tmp = path.join(ROOT, '.work', 'audit-v105.json');
cp.execFileSync(process.execPath, [path.join(ROOT, 'unified-tools', 'audit-modules-runtime.js'), '--json', tmp], { stdio: 'ignore' });
const audit = JSON.parse(fs.readFileSync(tmp, 'utf8'));
const onNames = audit.rows.filter((r) => r.defaultOn).map((r) => r.name).sort();
const expectedOn = ['ACShield', 'Anti-CheatDetecter', 'Arraylist', 'CustomServer', 'Friends', 'FxQuality', 'Interface', 'Teams', 'Watermark'];
ok('默认开启 9 项均为核心引擎/HUD 列表', JSON.stringify(onNames) === JSON.stringify(expectedOn), onNames.join(', '));
for (const n of ['MusicPlayer', 'DynamicIsland', 'Notifications', 'ToggleSounds']) {
  const row = audit.rows.find((r) => r.name === n);
  ok(n + ' 已注册且默认关闭', !!row && !row.defaultOn);
}
ok('无执行体模块为 0', audit.rows.filter((r) => !(r.hasOnEnable || r.hasOnRender || r.kitApply || r.kitRender)).length === 0);

console.log('\n=== D. iPad / iOS 触控展开与平板适配 ===');
ok('平板判定已导出', /const EROSCLIENT_TABLET = \(\(\) =>/.test(core)
  && /window\.EROSCLIENT_TABLET = EROSCLIENT_TABLET;/.test(core)
  && /window\.__erosclientIsTablet = \(\) => EROSCLIENT_TABLET;/.test(core));
ok('iPadOS 桌面 UA 组合粗指针识别', /matchMedia\('\(pointer:coarse\)'\)/.test(core)
  && /matchMedia\('\(any-pointer:coarse\)'\)/.test(core)
  && /short >= 700/.test(core));
ok('平板 DPR 上限 2 而手机 1.5', /EROSCLIENT_DPR_CAP = EROSCLIENT_TABLET \? 2 : 1\.5;/.test(core));
ok('iOS 安全区探针自动设置 SAFE_TOP', /height:env\(safe-area-inset-top,0px\)/.test(core)
  && /window\.EROSCLIENT_SAFE_TOP = h;/.test(core));
ok('顶部页签条高度叠加安全区', /height:calc\(' \+ BAR_H \+ 'px \+ env\(safe-area-inset-top, 0px\)\)/.test(core));
ok('平板卡片限宽 760 居中且行高 44', /Math\.min\(760, Math\.max\(320, W - 24\)\)/.test(core)
  && /T = EROSCLIENT_TABLET \? 44/.test(core));
ok('FAB 平板尺寸 64 / 手机 52', /const FAB_SIZE = isTablet \? 64 : 52;/.test(core));
ok('FAB 触摸渠道打时间戳', /lastTouchAt = Date\.now\(\);/.test(core));
ok('FAB touchend 非 passive 并阻断合成鼠标', /fab\.addEventListener\('touchend', \(e\) => \{[\s\S]{0,160}e\.preventDefault\(\);/.test(core));
ok('快捷菜单 fire 共享去抖（防双次开关）', /let lastFire = 0;[\s\S]{0,260}now - lastFire < 400/.test(core));

const dedupeBlock = sliceBetween(core, '  let lastTouchAt = 0;', '  function onStart(e)', 'fromSyntheticMouse');
if (dedupeBlock) {
  let now = 10000;
  const ctx = { Date: { now: () => now }, RegExp, String, Boolean };
  vm.createContext(ctx);
  vm.runInContext(dedupeBlock + '\nthis.__fromSyntheticMouse = fromSyntheticMouse;', ctx);
  const synth = ctx.__fromSyntheticMouse;
  now = 10000;
  ok('touchstart 不被误判为合成鼠标', synth({ type: 'touchstart' }) === false);
  /* 模拟触摸渠道写入 lastTouchAt */
  vm.runInContext('lastTouchAt = Date.now();', ctx);
  ok('touchend 后 100ms 的合成 mousedown 被拦截', synth({ type: 'mousedown' }) === true);
  ok('touchend 后 100ms 的合成 mouseup 被拦截', synth({ type: 'mouseup' }) === true);
  now = 11900;
  ok('900ms 后的真实鼠标事件放行', synth({ type: 'mousedown' }) === false);
}

console.log('\n=== E. 构建产物同步 ===');
for (const p of [C.USER, C.MOBILE]) {
  const b = fs.readFileSync(p, 'utf8');
  const tag = path.basename(p);
  ok(tag + ' 含中文回退链与 CJK 补偿', b.includes('"PingFang SC", "Hiragino Sans GB"') && b.includes('function alLineFs('));
  ok(tag + ' 含 30px/24px 字号公式', b.includes('SCREEN_FS=clamp(30*scale,24,56)'));
  ok(tag + ' 含 playing 门控', b.includes('__erosHudInGame') && b.includes('playing: Boolean(g && g.state === \'play\')'));
  ok(tag + ' 含平板判定与合成鼠标去重', b.includes('EROSCLIENT_TABLET') && b.includes('fromSyntheticMouse'));
}

console.log('\nRESULT: PASS ' + pass + ' / FAIL ' + fail);
if (fail) process.exit(1);
