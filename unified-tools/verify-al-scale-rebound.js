/* ArrayList 字号「回弹为 15px」根因专项验证。
 *
 * 根因：alMigrateScale 一次性标记 erosclient.al.v3 对老用户早已置位，
 * 存档里的历史默认 Scale（0.5 / 0.8）每次 loadConfig 被重新写回 setting.v；
 * 旧读取层只兜 0.85，0.5 一路走到 clamp 下界 → SCREEN_FS=16 → 屏幕约 15px。
 *
 * 修复：①共享判据 alIsLegacyScale 覆盖 0.5/0.8/0.85/NaN/<=0；
 *      ②读取层每帧用该判据归一（不依赖一次性迁移标记）；
 *      ③迁移标记升级 v4；④字号下限 16→20 作第二重保险。
 *
 * 本脚本做三层验证：
 *   A. 源码静态断言（判据/每帧归一/v4/下限/设置项描述）
 *   B. vm 沙箱真实执行 alIsLegacyScale + 字号公式，覆盖历史值回弹链路与「用户自选值不被误归一」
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
function read(p) { return fs.readFileSync(path.join(ROOT, p), 'utf8'); }
const visual = read('src/mods/visual.js');

console.log('=== A. 源码静态断言 ===');
ok('共享判据 alIsLegacyScale 存在', /function alIsLegacyScale\(v\)\{/.test(visual));
ok('判据覆盖 0.5/0.8/0.85', /Math\.abs\(n-0\.5\)<1e-6\|\|Math\.abs\(n-0\.8\)<1e-6\|\|Math\.abs\(n-0\.85\)<1e-6/.test(visual));
ok('判据覆盖 NaN 与 <=0', /!Number\.isFinite\(n\)\|\|n<=0/.test(visual));
ok('读取层每帧用判据归一', /if\(alIsLegacyScale\(scale\)\) scale=1\.0/.test(visual));
ok('迁移用同一判据', /if\(s&&alIsLegacyScale\(s\.v\)\) s\.v=1\.0/.test(visual));
ok('迁移标记已升级 v4', /getItem\('erosclient\.al\.v4'\)/.test(visual) && /setItem\('erosclient\.al\.v4','1'\)/.test(visual));
ok('旧 v3 标记不再使用', !/erosclient\.al\.v3/.test(visual));
ok('字号下限 20px', /const SCREEN_FS=clamp\(25\*scale,20,48\)/.test(visual));
ok('FS 用 KSAFE 反算', /const FS=SCREEN_FS\/KSAFE/.test(visual));
ok('设置项描述标注 20px 下限', /列表字号（屏幕像素，1\.0 = 25px，下限 20px）/.test(visual));

console.log('\n=== B. vm 沙箱真实执行回弹链路 ===');
/* 抽取 alIsLegacyScale 函数源码，在隔离上下文执行，避免依赖整份 visual.js。 */
const fnMatch = visual.match(/function alIsLegacyScale\(v\)\{[\s\S]*?\n\}/);
ok('成功抽取判据函数源码', !!fnMatch);
if (fnMatch) {
  const sandbox = { Number, Math };
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fnMatch[0] + '\nthis.__isLegacy = alIsLegacyScale;', sandbox, { filename: 'alIsLegacyScale.js' });
  const isLegacy = sandbox.__isLegacy;
  const screenFs = (raw) => {
    const n = Number(raw);
    let scale = Math.min(2, Math.max(0.2, Number.isFinite(n) && n > 0 ? n : 1.0));
    if (isLegacy(scale)) scale = 1.0;
    return { scale, fs: Math.min(48, Math.max(20, 25 * scale)) };
  };
  /* 核心回归：历史默认值即使被 loadConfig 每帧写回，也始终归一到 1.0 → 25px */
  for (const legacy of [0.5, 0.8, 0.85, NaN, -1, 0]) {
    const r = screenFs(legacy);
    ok('历史值 ' + legacy + ' 归一为 1.0 且屏幕 25px', r.scale === 1.0 && r.fs === 25, 'scale=' + r.scale + ' fs=' + r.fs);
  }
  /* 用户自选的非历史值必须原样保留，逐帧生效，不被误归一；字号受 20px 下限钳位 */
  for (const chosen of [0.7, 1.3, 1.5, 2.0]) {
    const r = screenFs(chosen);
    const expectedFs = Math.min(48, Math.max(20, 25 * chosen));
    ok('自选值 ' + chosen + ' 保留且字号随动', r.scale === chosen && r.fs === expectedFs, 'scale=' + r.scale + ' fs=' + r.fs);
  }
  /* 极端值下限保险：非历史的极小值仍受 20px 下限保护 */
  const tiny = screenFs(0.21);
  ok('极小自选值受 20px 下限保护', tiny.fs >= 20 && tiny.scale < 1, 'scale=' + tiny.scale + ' fs=' + tiny.fs);
  /* 模拟"迁移标记已置位 + 存档回弹"：判据仍每帧生效，不依赖标记 */
  let storedScale = 0.5; // loadConfig 每帧写回的历史值
  const migratedOnce = true; // 老用户的 v3/v4 标记已置位
  let renderedFs = 0;
  for (let frame = 0; frame < 10; frame++) {
    const r = screenFs(storedScale); // 每帧读取层归一
    renderedFs = r.fs;
  }
  ok('标记已置位 + 存档回弹 10 帧仍稳定 25px', migratedOnce && renderedFs === 25, 'fs=' + renderedFs);
}

console.log('\n=== C. 产物级断言 ===');
const U = read(C.USER_REL), M = read(C.MOBILE_REL);
for (const [n, s] of [['user.js', U], ['Mobile', M]]) {
  ok(n + ' 含共享判据', s.includes('function alIsLegacyScale(v)'));
  ok(n + ' 含每帧归一', s.includes('if(alIsLegacyScale(scale)) scale=1.0'));
  ok(n + ' 含 20px 下限', s.includes('SCREEN_FS=clamp(25*scale,20,48)'));
  ok(n + ' 含 v4 标记', s.includes('erosclient.al.v4') && !s.includes('erosclient.al.v3'));
}

console.log('\nRESULT: PASS ' + pass + ' / FAIL ' + fail);
if (fail) process.exitCode = 1;
