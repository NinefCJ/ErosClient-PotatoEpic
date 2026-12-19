/* UI 健壮性回归：字号、NaN 自愈、右键兜底、K 兜底。
 * 用真实源码文本断言 + vm 跑 snapSetting/clampN 状态断言。
 * 覆盖 javascript-testing-patterns：AAA、状态断言、错误路径、边界值。 */
'use strict';
const fs = require('fs');
const C = require('./lib/config');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('PASS', name, extra ? ':: ' + extra : ''); }
  else { fail++; console.log('FAIL', name, extra ? ':: ' + extra : ''); }
}
function read(p) { return fs.readFileSync(path.join(ROOT, p), 'utf8'); }

const core = read('src/ui/core.js');
const visual = read('src/mods/visual.js');
const main = read('src/ui/main.js');

console.log('=== 1. core.js: clampN / snapSetting 工具存在 ===');
ok('clampN 定义', /const clampN\s*=/.test(core));
ok('snapSetting 定义', /const snapSetting\s*=/.test(core));
ok('K 有限性守卫', /if\(!Number\.isFinite\(K\)\|\|K<=0\)\s*K=1/.test(core));

// 在沙箱里跑真实的 clampN / snapSetting 函数体
let clampN, snapSetting;
try {
  // 直接把 core.js 中 clamp/clampN/snapSetting 三个真实定义放进沙箱执行，
  // 不再手工提取函数体——避免正则解析箭头函数出错。
  const slice = core.slice(core.indexOf('const clamp='), core.indexOf('const lerp='));
  const sandbox = { Number, Math };
  vm.createContext(sandbox);
  vm.runInContext(slice + '\nclampN;snapSetting;', sandbox);
  // runInContext 不返回最后表达式，改为在末尾赋值到 global
  vm.runInContext('this.__clampN=clampN;this.__snapSetting=snapSetting;', sandbox);
  clampN = sandbox.__clampN; snapSetting = sandbox.__snapSetting;
  ok('clampN/snapSetting 可在沙箱求值', typeof clampN === 'function' && typeof snapSetting === 'function');
} catch (e) {
  ok('clampN/snapSetting 可在沙箱求值', false, String(e && e.message));
}

console.log('\n=== 2. clampN NaN 自愈（状态断言）===');
if (clampN) {
  ok('clampN(NaN,0,10) -> 下界', clampN(NaN, 0, 10) === 0, 'got ' + clampN(NaN, 0, 10));
  ok('clampN(NaN,0,10,5) -> fb', clampN(NaN, 0, 10, 5) === 5);
  ok('clampN(7,0,10) -> 7', clampN(7, 0, 10) === 7);
  ok('clampN(-3,0,10) -> 0', clampN(-3, 0, 10) === 0);
}

console.log('\n=== 3. snapSetting 数值写入不产 NaN（错误路径）===');
if (snapSetting) {
  const cases = [
    ['正常 2.5/0.5', snapSetting(2.5, 0, 10, 0.5, 1), 2.5],
    ['step=0', snapSetting(2.5, 0, 10, 0, 1), 2.5],
    ['step=NaN', snapSetting(2.5, 0, 10, NaN, 1), 2.5],
    ['v=NaN 回退 cur', snapSetting(NaN, 0, 10, 0.5, 3), 3],
    ['v=NaN 无cur 回退 min', snapSetting(NaN, 0, 10, 0.5, NaN), 0],
    ['max<min 自愈', snapSetting(5, 10, 0, 0.5, 5), 10],
    ['越界 clamp', snapSetting(99, 0, 10, 0.5, 1), 10],
    ['浮点 0.1+0.2 不产长尾', snapSetting(0.3, 0, 1, 0.1, 0), 0.3],
  ];
  for (const [n, got, want] of cases) {
    ok(n, Number.isFinite(got) && Math.abs(got - want) < 1e-6, 'got ' + got + ' want ' + want);
  }
  // 无一次 NaN
  let allFinite = true;
  for (let i = 0; i < 500; i++) {
    const v = snapSetting((Math.random() - 0.5) * 100, 0, 10, Math.random() * 2, 5);
    if (!Number.isFinite(v)) { allFinite = false; break; }
  }
  ok('500 次随机写入全有限', allFinite);
}

console.log('\n=== 4. 全主题数值写入点已改用安全函数（源码断言）===');
const writePoints = [
  ['Modern 左键拖动', /S\.dragSetting===st&&S\.down\[0\][\s\S]{0,160}snapSetting\(nv,st\.min,st\.max,st\.step,st\.v\)/],
  ['Modern 中键取整', /snapSetting\(nv,st\.min,st\.max,rnd,st\.v\)/],
  ['Fatality 拖动', /FT_STATE\.drag === setting[\s\S]{0,220}snapSetting\(setting\.min \+ nx \* span/],
  ['Vesper vsSnap NaN 守卫', /function vsSnap[\s\S]{0,260}!Number\.isFinite\(v\)\)\s*return min/],
  ['Samsara snapSetting 兜底', () => read('src/modules/Visual/SkinSamsara.js').includes("typeof snapSetting === 'function'") && read('src/modules/Visual/SkinSamsara.js').includes('snapSetting(nv, min, max, step, s.v)')],
];
for (const [n, re] of writePoints) ok(n, typeof re === 'function' ? !!re() : re.test(visual));
for (const f of ['SkinSamsara.js', 'SkinMoon.js', 'SkinKrs.js', 'SkinAstolfo.js', 'SkinRise.js']) {
  const s = read('src/modules/Visual/' + f);
  ok(f + ' 有 snapSetting 兜底', /typeof snapSetting\s*===?\s*'function'/.test(s));
}

console.log('\n=== 5. ArrayList 屏幕字号下限（防 K 缩放与历史默认值回弹）===');
ok('屏幕字号 clamp(25*scale,20,48)', /const SCREEN_FS=clamp\(25\*scale,20,48\)/.test(visual));
ok('FS 按 K 反算', /const FS=SCREEN_FS\/KSAFE/.test(visual));
ok('Scale NaN 三重兜底', /Number\.isFinite\(_scRaw\)&&_scRaw>0\?_scRaw:1\.0/.test(visual));
ok('历史默认值共享判据归一', /function alIsLegacyScale\(v\)/.test(visual) && /if\(alIsLegacyScale\(scale\)\) scale=1\.0/.test(visual));
ok('迁移标记 v4', /erosclient\.al\.v4/.test(visual));
// 状态断言：模拟屏幕字号公式，历史默认被归一后屏幕字号 >=20px，K≈0.64 不再塌成 15px
const isLegacy = (v) => { const n = Number(v); return !Number.isFinite(n) || n <= 0 || Math.abs(n-0.5)<1e-6 || Math.abs(n-0.8)<1e-6 || Math.abs(n-0.85)<1e-6; };
for (const sc of [0.2, 0.5, 0.8, 0.85, 1.0, 1.3, NaN, -1, 0]) {
  const rawNum = Number(sc);
  let scale = Math.min(2, Math.max(0.2, Number.isFinite(rawNum) && rawNum > 0 ? rawNum : 1.0));
  if (isLegacy(scale)) scale = 1.0;
  const screenFs = Math.min(48, Math.max(20, 25 * scale));
  ok('Scale=' + sc + ' -> 屏幕字号>=20', screenFs >= 20, 'scale=' + scale + ' screenFs=' + screenFs + 'px');
}

console.log('\n=== 6. 右键 contextmenu 兜底（Astolfo 等靠右键展开）===');
ok('contextmenu 设 clicked[1]', /contextmenu[\s\S]{0,400}S\.clicked\[b\]=true/.test(main));
const ctxMenuBlock = (main.match(/addEventListener\('contextmenu'[\s\S]*?\}\);/) || [''])[0];
ok('contextmenu 同步坐标', ctxMenuBlock.includes('S.mx=e.clientX'), ctxMenuBlock.slice(0, 80));
ok('easing p NaN 守卫', /!Number\.isFinite\(e\.p\)\)\s*e\.p=0/.test(main));
ok('inScale NaN 守卫', /!Number\.isFinite\(inScale\)\)\s*inScale=1/.test(main));

console.log('\n=== 7. 产物级：构建后包含修复 ===');
const builtPath = C.USER_REL;
if (fs.existsSync(path.join(ROOT, builtPath))) {
  const b = read(builtPath);
  ok('产物含 clampN', b.includes('const clampN='));
  ok('产物含 snapSetting', b.includes('const snapSetting='));
  ok('产物含屏幕字号公式', b.includes('SCREEN_FS=clamp(25*scale,20,48)'));
  ok('产物含历史值每帧归一', b.includes('if(alIsLegacyScale(scale)) scale=1.0'));
  ok('产物含 contextmenu 兜底', /contextmenu[\s\S]{0,400}S\.clicked\[b\]=true/.test(b));
} else {
  ok('产物存在（需先 build）', false, builtPath);
}

console.log('\nRESULT: PASS ' + pass + ' / FAIL ' + fail);
process.exit(fail ? 1 : 0);
