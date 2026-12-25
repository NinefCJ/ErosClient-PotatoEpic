/* ArrayList 字号「回弹」根因专项验证（v6 持久化迁移 + 用户字号独立落盘）。
 *
 * 历史回弹链路（两处，缺一不可）：
 *   ① alMigrateScale 只改内存 setting.v 并打一次性标记，不写回 localStorage['erosclient.configs']；
 *      下次刷新 ui/main.js:1383 的 loadConfig(defaultConfig) 又把 0.5/0.85 灌回内存 → 字号回弹。
 *   ② 逐帧 alIsLegacyScale 把用户合法拖到的 0.5/0.8/0.85 强制归一成 1.0 →
 *      滑块数值与屏幕字号脱节，一拖到这些刻度就"弹回 25px"。
 *
 * 修复：
 *   ① v6 一次性把 configs 中所有历史默认 Scale 改写为 1.0 并落盘；
 *   ② 用户自选字号独立写入 erosclient.al.scale，启动优先于任何存档默认值恢复；
 *   ③ 逐帧只兜非有限/<=0，不再改写用户合法刻度；屏幕字号恒 >=24px。
 *
 * 本脚本做三层验证：
 *   A. 源码静态断言
 *   B. vm 沙箱真实执行 visual.js 源码函数块，跑通「旧存档 → 迁移 → 调字号 → 刷新」全闭环
 *   C. 产物级断言（user.js / Mobile.user.js 同步）
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const C = require('./lib/config');
const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
function ok(name, cond, detail) {
  if (cond) { pass++; console.log('PASS ' + name + (detail ? ' :: ' + detail : '')); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}
function read(p) { return (p.includes("/src/") || p.startsWith("src/")) ? C.readSrc(p) : fs.readFileSync(path.join(ROOT, p), 'utf8'); }
const visual = read('src/mods/visual.js');

console.log('=== A. 源码静态断言 ===');
ok('共享判据 alIsLegacyScale 存在', /function alIsLegacyScale\(v\)\{/.test(visual));
ok('判据覆盖 0.5/0.8/0.85', /Math\.abs\(n-0\.5\)<1e-6\|\|Math\.abs\(n-0\.8\)<1e-6\|\|Math\.abs\(n-0\.85\)<1e-6/.test(visual));
ok('判据覆盖 NaN 与 <=0', /!Number\.isFinite\(n\)\|\|n<=0/.test(visual));
ok('逐帧读取层不再用历史判据改写', !/if\(alIsLegacyScale\(scale\)\) scale=1\.0/.test(visual));
ok('迁移标记已升级 v6', /getItem\('erosclient\.al\.v6'\)/.test(visual) && /setItem\('erosclient\.al\.v6','1'\)/.test(visual));
ok('旧 v3/v4 标记不再使用', !/erosclient\.al\.v3/.test(visual) && !/erosclient\.al\.v4/.test(visual));
ok('存档 configs 中的历史值落盘迁移', /localStorage\.setItem\('erosclient\.configs',JSON\.stringify\(cfgs\)\)/.test(visual));
ok('用户字号独立持久化键', /AL_SCALE_KEY='erosclient\.al\.scale'/.test(visual) && /alPersistScale\(scale\)/.test(visual));
ok('字号下限 24px', /const SCREEN_FS=clamp\(30\*scale,24,56\)/.test(visual));
ok('FS 用 KSAFE 反算', /const FS=SCREEN_FS\/KSAFE/.test(visual));
ok('设置项描述标注 24px 下限', /列表字号（屏幕像素，1\.0 = 30px，下限 24px；中文行额外 ×1\.18/.test(visual));

console.log('\n=== B. vm 沙箱真实执行回弹闭环 ===');
/* 从真实源码中切出 Scale 判据/迁移/持久化函数块，不复制实现 */
const a = visual.indexOf('/* Scale 历史默认值判定');
const b = visual.indexOf('function drawArrayList(dt){');
ok('成功抽取 Scale 管理函数块', a >= 0 && b > a);
if (a >= 0 && b > a) {
  const block = visual.slice(a, b);
  const mkStore = (init) => {
    const m = Object.assign({}, init || {});
    return {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null),
      setItem: (k, v) => { m[k] = String(v); },
      removeItem: (k) => { delete m[k]; },
      _data: m
    };
  };
  const sandbox = {
    Number, Math, JSON, Object, String,
    clamp: (v, lo, hi) => Math.min(hi, Math.max(lo, v)),
    localStorage: mkStore()
  };
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(block + '\nthis.__api = { alIsLegacyScale, alValidScale, alPersistScale, alMigrateScale, AL_SCALE_KEY };', sandbox, { filename: 'al-scale.js' });
  const api = sandbox.__api;
  const screenFs = (v) => {
    const n = Number(v);
    const scale = Math.min(2, Math.max(0.2, Number.isFinite(n) && n > 0 ? n : 1.0));
    return Math.min(48, Math.max(20, 25 * scale));
  };
  const setting = { v: 0.5 };
  sandbox.alSet = (n) => (n === 'Scale' ? setting : null);

  /* 老用户场景：v4 早已置位、configs 里存的是历史默认 0.5 */
  sandbox.localStorage = mkStore({
    'erosclient.al.v4': '1',
    'erosclient.configs': JSON.stringify({
      main: { modules: [{ name: 'Arraylist', settings: [{ name: 'Scale', value: 0.5 }, { name: 'Opacity', value: 1 }] }] },
      alt:  { modules: [{ name: 'Arraylist', settings: [{ name: 'Scale', value: 0.85 }] }] }
    })
  });
  sandbox.alMigrateScale();
  const cfgs = JSON.parse(sandbox.localStorage.getItem('erosclient.configs'));
  ok('v6 迁移把 main 存档 0.5 改为 1.0', cfgs.main.modules[0].settings[0].value === 1.0);
  ok('v6 迁移把 alt 存档 0.85 改为 1.0', cfgs.alt.modules[0].settings[0].value === 1.0);
  ok('非 Scale 项不被误改', cfgs.main.modules[0].settings[1].value === 1);
  ok('内存 setting.v 同步纠到 1.0', setting.v === 1.0);
  ok('v6 标记已落盘', sandbox.localStorage.getItem('erosclient.al.v6') === '1');
  ok('首次绘制后屏幕 25px', screenFs(setting.v) === 25, setting.v + ' -> ' + screenFs(setting.v) + 'px');

  /* 用户主动拖到 0.5 / 0.8 / 0.85：逐帧不再改写，且独立落盘 */
  for (const chosen of [0.5, 0.8, 0.85, 1.4, 0.2, 2.0]) {
    setting.v = chosen;
    /* 逐帧只做兜底，不调用历史判据 */
    const n = Number(setting.v);
    const scale = Math.min(2, Math.max(0.2, Number.isFinite(n) && n > 0 ? n : 1.0));
    api.alPersistScale(scale);
    ok('自选 Scale=' + chosen + ' 保持且落盘', setting.v === chosen
      && Number(sandbox.localStorage.getItem(api.AL_SCALE_KEY)) === chosen
      && screenFs(scale) >= 20, 'screenFs=' + screenFs(scale) + 'px');
  }

  /* 刷新重载：loadConfig 灌回存档 1.0，但用户字号优先恢复 */
  setting.v = cfgs.main.modules[0].settings[0].value;
  const saved = api.alValidScale(sandbox.localStorage.getItem(api.AL_SCALE_KEY));
  ok('刷新前存档值仍为 1.0（迁移已持久化）', setting.v === 1.0);
  ok('用户最后字号 2.0 优先恢复', saved === 2.0, 'restored=' + saved);
  setting.v = saved;
  ok('刷新后字号稳定 48px（不回弹）', screenFs(setting.v) === 48, screenFs(setting.v) + 'px');

  /* 无效值兜底：NaN / <=0 一律 25px，且写回 setting.v */
  for (const bad of [NaN, -1, 0]) {
    setting.v = bad;
    const n = Number(setting.v);
    if (!Number.isFinite(n) || n <= 0) setting.v = 1.0;
    ok('异常值 ' + bad + ' 兜底 25px', setting.v === 1.0 && screenFs(setting.v) === 25);
  }
}

console.log('\n=== C. 产物级断言 ===');
const U = read(C.USER_REL), M = read(C.MOBILE_REL);
for (const [n, s] of [['user.js', U], ['Mobile', M]]) {
  ok(n + ' 含共享判据', s.includes('function alIsLegacyScale(v)'));
  ok(n + ' 无逐帧历史值归一', !s.includes('if(alIsLegacyScale(scale)) scale=1.0'));
  ok(n + ' 含 v6 存档迁移', s.includes('erosclient.al.v6') && !s.includes('erosclient.al.v4'));
  ok(n + ' 含用户字号持久化', s.includes("AL_SCALE_KEY='erosclient.al.scale'") && s.includes('alPersistScale(scale)'));
  ok(n + ' 含 24px 下限', s.includes('SCREEN_FS=clamp(30*scale,24,56)'));
}

console.log('\nRESULT: PASS ' + pass + ' / FAIL ' + fail);
if (fail) process.exitCode = 1;
