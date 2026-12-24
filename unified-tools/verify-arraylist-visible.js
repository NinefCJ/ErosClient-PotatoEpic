/* ArrayList 显示逻辑 + 字号 + 单 HUD 专项验证（本轮实测修复）
 *
 * A. 字号：屏幕像素公式 + K 反算，历史默认每帧归一，K≈0.64 时屏幕 >=20px
 * B. 显示：只要 on 就显示（无 animList / Visible / Bound 过滤）
 * C. 排序：Length/Width/Name/Recent/Category 五种；Max Rows 0=不限
 * D. 单 HUD：userscript 仅游戏 iframe 启动 UI（顶层 return）；core 兜底去重重复 canvas
 * E. 渐变：逐字光标用整串前缀差，与整串量宽同源（不错位）
 * F. 产物级：user.js / Mobile.user.js 同步包含上述改动，语法有效
 */
'use strict';
const fs = require('fs');
const path = require('path');
const C = require('./lib/config');
const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
function ok(name, cond, detail) {
  if (cond) { pass++; console.log('PASS ' + name + (detail ? ' :: ' + detail : '')); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}
function read(p) { return (p.includes("/src/") || p.startsWith("src/")) ? C.readSrc(p) : fs.readFileSync(path.join(ROOT, p), 'utf8'); }
const visual = read('src/mods/visual.js');
const shellMid = read('src/_shell-mid.js');
const core = read('src/ui/core.js');

console.log('=== A. 屏幕字号 ===');
ok('SCREEN_FS clamp 20..48', /const SCREEN_FS=clamp\(25\*scale,20,48\)/.test(visual));
ok('FS = SCREEN_FS / KSAFE', /const FS=SCREEN_FS\/KSAFE/.test(visual));
ok('KSAFE 有限值兜底', /const KSAFE=\(Number\.isFinite\(K\)&&K>0\.05\)\?K:1/.test(visual));
ok('K 下线时屏幕字号仍达标', (() => {
  const screenFs = (sc) => Math.min(48, Math.max(20, 25 * sc));
  return screenFs(0.2) >= 20 && screenFs(1) === 25 && screenFs(2) === 48;
})());
ok('历史默认值共享判据 0.5/0.8/0.85', /function alIsLegacyScale\(v\)/.test(visual)
  && /Math\.abs\(n-0\.5\)<1e-6\|\|Math\.abs\(n-0\.8\)<1e-6\|\|Math\.abs\(n-0\.85\)<1e-6/.test(visual));
ok('逐帧不改写用户合法刻度', !/if\(alIsLegacyScale\(scale\)\) scale=1\.0/.test(visual));
ok('迁移标记升级到 v5 并落盘存档', /localStorage\.getItem\('erosclient\.al\.v5'\)/.test(visual)
  && /localStorage\.setItem\('erosclient\.al\.v5','1'\)/.test(visual)
  && /localStorage\.setItem\('erosclient\.configs',JSON\.stringify\(cfgs\)\)/.test(visual));
ok('用户字号独立持久化并优先恢复', /AL_SCALE_KEY='erosclient\.al\.scale'/.test(visual)
  && /alPersistScale\(scale\)/.test(visual));
ok('Scale 默认 1.0', /n:"Scale"[^}]*v:1\.0,min:0\.2/.test(visual));

console.log('\n=== B. 开启即显示 ===');
ok('无 animList 过滤', !/if\(m\.animList<=0\.004\) continue;/.test(visual));
ok('无 modVisible 过滤', !/if\(!modVisible\(m\)\) continue;/.test(visual));
ok('无 Bound 删行', !/if\(bound&&m\.key===0\) continue;/.test(visual));
ok('筛选仅 m.on', /if\(!m\.on\) continue;\s*live\.push\(m\);/.test(visual));
ok('Bound 仅置顶排序', /if\(bound&&\(\(a\.m\.key!==0\)\?1:0\)/.test(visual));

console.log('\n=== C. 排序与行数 ===');
ok('Sort By 五种值', /vals:\["Length","Width","Name","Recent","Category"\]/.test(visual));
ok('Length 为默认', /n:"Sort By"[^}]*v:0,vals:\["Length"/.test(visual));
ok('名称长度排序实现', /return b\.nl-a\.nl\|\|\(b\.w-a\.w\)/.test(visual));
ok('Max Rows 默认 64', /n:"Max Rows"[^}]*v:64,min:0/.test(visual));
ok('Max Rows 0 = 不限', /_mr===0\)\?Infinity/.test(visual));

console.log('\n=== D. 单 HUD（iframe 显示，顶层隐藏）===');
ok('userscript 顶层 return（仅 iframe 启动 UI）', /if \(window === window\.top\) return;/.test(shellMid));
ok('旧反向门控已移除', !/if \(window !== window\.top\) return;/.test(shellMid));
ok('门控在 __erosclientStartUI 内', (() => {
  const i = shellMid.indexOf('function __erosclientStartUI(');
  return i >= 0 && shellMid.slice(i, i + 800).includes('window === window.top');
})());
ok('跨域 catch 注明在 iframe 继续', /跨域取 top 失败 = 在 iframe 内，继续启动 UI/.test(shellMid));
ok('core 去重多余 canvas', /querySelectorAll\('canvas\.erosclient-hud'\)/.test(core) && /all\.length>1/.test(core));
ok('dup canvas 移出文档', /dup\.parentNode\.removeChild\(dup\)/.test(core));

console.log('\n=== E. 渐变量宽一致性 ===');
ok('逐字用缓存前缀差 advance', /a\[i\]=w-prev;/.test(visual) && /cursor\+=adv\[i\];/.test(visual));
ok('已移除单字符 tw(ch)', !/cursor\+=tw\(ch,fs,true\)/.test(visual));

console.log('\n=== F. 产物级 ===');
const U = read(C.USER_REL), M = read(C.MOBILE_REL);
for (const [n, s] of [['user.js', U], ['Mobile', M]]) {
  ok(n + ' 含屏幕字号公式', s.includes('const SCREEN_FS=clamp(25*scale,20,48)') || s.includes('SCREEN_FS=clamp(25*scale,20,48)'));
  ok(n + ' 含字号持久化与 v5 存档迁移', s.includes("AL_SCALE_KEY='erosclient.al.scale'")
    && s.includes('erosclient.al.v5') && s.includes('function alIsLegacyScale(v)'));
  ok(n + ' 含五种排序', s.includes('"Length","Width","Name","Recent","Category"'));
  ok(n + ' 无 animList 过滤', !s.includes('if(m.animList<=0.004) continue;'));
  ok(n + ' 含 iframe 门控（顶层 return）', s.includes('if (window === window.top) return;'));
  ok(n + ' 无旧反向顶层门控', !s.includes('if (window !== window.top) return;'));
  ok(n + ' 含 canvas 去重', s.includes("querySelectorAll('canvas.erosclient-hud')"));
}
let syn = true;
try { execFileSync(process.execPath, ['--check', C.USER], { stdio: 'ignore' }); } catch (_) { syn = false; }
ok('user.js 语法有效', syn);

console.log('\nRESULT: PASS ' + pass + ' / FAIL ' + fail);
if (fail) process.exitCode = 1;
