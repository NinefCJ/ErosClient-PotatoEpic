/* ClickGui 默认主题 Fatality 专项验证
 *
 * A. 源码级：默认 v:1(Fatality)、主题表完整、迁移标记与分支存在。
 * B. 行为级（vm 沙箱真实执行 applySetting 迁移分支）：
 *    1) 老用户存档 "Vesper" + 未迁移 → 纠为 Fatality，并写入迁移标记；
 *    2) 已迁移标记存在 → 不再迁移，按名字原样恢复（尊重用户主动选择 Vesper）；
 *    3) 用户自选其他主题（Astolfo / Rise）→ 原样恢复，不受影响；
 *    4) 非 ClickGui 模块的 Vesper 枚举（Watermark）→ 不误迁移；
 *    5) localStorage 不可用 → 视为已迁移，不干预、不抛错。
 * C. 产物级：user.js / Mobile.user.js 含新默认值与迁移逻辑，语法有效。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const C = require('./lib/config');
const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
function ok(name, cond, detail) {
  if (cond) { pass++; console.log('PASS ' + name + (detail ? ' :: ' + detail : '')); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}
function read(p) { return (p.includes("/src/") || p.startsWith("src/")) ? C.readSrc(p) : fs.readFileSync(path.join(ROOT, p), 'utf8'); }
const visual = read('erosclient-unified/src/mods/visual.js');
const main = read('erosclient-unified/src/ui/main.js');

console.log('=== A. 源码级默认值 ===');
const STYLE_VALS = 'vals:["Modern","Fatality","Vesper","Samsara","Moon","Krs","Astolfo","Rise","NextGen"]';
ok('主题表完整', visual.includes(STYLE_VALS));
ok('默认值为 Fatality(v:1)', visual.includes('v:1,' + STYLE_VALS));
ok('默认值不再是 Vesper(v:3)', !visual.includes('v:3,' + STYLE_VALS));

console.log('\n=== B. 迁移逻辑（vm 行为测试）===');
function extractFn(src, name) {
  const sig = 'function ' + name + '(';
  const i = src.indexOf(sig);
  if (i < 0) throw new Error('未找到函数 ' + name);
  const open = src.indexOf('{', i);
  let d = 0, close = -1;
  for (let j = open; j < src.length; j++) {
    if (src[j] === '{') d++;
    else if (src[j] === '}') { d--; if (!d) { close = j; break; } }
  }
  return src.slice(i, close + 1);
}
const migSrc = extractFn(main, 'cgStyleMigrated') + '\n' + extractFn(main, 'markCgStyleMigrated') + '\n' + extractFn(main, 'applySetting');

function boot(store, storageOk) {
  const sandbox = {
    console, Math, Number, String, Array, Object, Number,
    CG_STYLE_MIG_KEY: 'erosclient.cg.fatality.default'
  };
  sandbox.localStorage = storageOk ? {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); }
  } : {
    getItem: () => { throw new Error('storage disabled'); },
    setItem: () => { throw new Error('storage disabled'); }
  };
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(migSrc + '\nthis.__apply = applySetting;', sandbox, { filename: 'applySetting.js' });
  return sandbox;
}
function styleSetting(vals, v) { return { t: 'e', n: 'Style', v: v, vals: vals }; }
const STYLES = ['Modern', 'Fatality', 'Vesper', 'Samsara', 'Moon', 'Krs', 'Astolfo', 'Rise'];

{
  const store = {};
  const s = boot(store, true);
  const st = styleSetting(STYLES, 2); // 当前值无关；存档按名字恢复
  s.__apply(st, { name: 'Style', value: 'Vesper' }, 'ClickGui');
  ok('历史默认 Vesper → Fatality', st.vals[st.v] === 'Fatality', 'now=' + st.vals[st.v]);
  ok('迁移后写入标记', store['erosclient.cg.fatality.default'] === '1', JSON.stringify(store));
}
{
  const store = { 'erosclient.cg.fatality.default': '1' };
  const s = boot(store, true);
  const st = styleSetting(STYLES, 1);
  s.__apply(st, { name: 'Style', value: 'Vesper' }, 'ClickGui');
  ok('已迁移则尊重用户自选 Vesper', st.vals[st.v] === 'Vesper', 'now=' + st.vals[st.v]);
}
for (const theme of ['Astolfo', 'Rise', 'Modern']) {
  const store = {};
  const s = boot(store, true);
  const st = styleSetting(STYLES, 1);
  s.__apply(st, { name: 'Style', value: theme }, 'ClickGui');
  ok('自选 ' + theme + ' 原样恢复', st.vals[st.v] === theme, 'now=' + st.vals[st.v]);
}
{
  const store = {};
  const s = boot(store, true);
  const st = styleSetting(['ErosClient', '7 Days', 'Vesper'], 0);
  s.__apply(st, { name: 'Style', value: 'Vesper' }, 'Watermark');
  ok('非 ClickGui 不误迁移', st.vals[st.v] === 'Vesper', 'now=' + st.vals[st.v]);
}
{
  const store = {};
  const s = boot(store, false);
  const st = styleSetting(STYLES, 1);
  let threw = false;
  try { s.__apply(st, { name: 'Style', value: 'Vesper' }, 'ClickGui'); } catch (_) { threw = true; }
  ok('localStorage 不可用不抛错', !threw);
  ok('localStorage 不可用不干预', st.vals[st.v] === 'Vesper', 'now=' + st.vals[st.v]);
}
{
  // applyConfig 调用处确实把 mod.name 传给 applySetting
  ok('调用处传入模块名', /applySetting\(mod\.settings\.find\(\(setting\) => setting\.n === stored\.name\), stored, mod\.name\)/.test(main));
}

console.log('\n=== C. 产物级 ===');
const U = read(C.USER_REL), M = read(C.MOBILE_REL);
for (const [n, s] of [['user.js', U], ['Mobile', M]]) {
  ok(n + ' 含 Fatality 默认', s.includes('v:1,' + STYLE_VALS));
  ok(n + ' 无旧 Vesper 默认', !s.includes('v:3,' + STYLE_VALS));
  ok(n + ' 含迁移标记', s.includes('erosclient.cg.fatality.default'));
  ok(n + ' 含迁移分支', s.includes("setting.vals[index] === 'Vesper'"));
}
let syn = true;
try { execFileSync(process.execPath, ['--check', C.USER], { stdio: 'ignore' }); } catch (_) { syn = false; }
ok('user.js 语法有效', syn);

console.log('\nRESULT: PASS ' + pass + ' / FAIL ' + fail);
if (fail) process.exitCode = 1;
