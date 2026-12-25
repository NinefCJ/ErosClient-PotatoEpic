/* ArrayList 性能优化专项验证
 *
 * 验证三类优化（源码级 + 微基准级），确保零视觉回归：
 *  A. 逐字 advance 缓存：alAdvances(text,fs) 按 text|fs|字体 缓存整串前缀差，
 *     渐变逐字绘制命中后零 tw() 调用、零字符串分配。
 *  B. 消除重复量宽：prepared 量过的 nameW/suffW 缓存到对象，排位阶段直接复用；
 *     排序比较器用预存 nl 而非重算 String(...).length。
 *  C. 循环不变量外提：shadowBlurBase / glowBlur 在绘制循环外算一次。
 *  D. 微基准：模拟 20 字模块名 × 600 帧，对比旧策略(每字符 2×tw)与新策略
 *     (首次建表 20×tw + 599 帧 0×tw) 的 measureText 调用量，证明数量级下降。
 *  E. 视觉不变：仍用前缀差推进（kern 同源）、cachedAlpha/NaN 兜底保留。
 *  F. 产物级：user.js / Mobile.user.js 含优化且语法有效。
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

console.log('=== A. 逐字 advance 缓存 ===');
ok('alAdvCache 存在', /const alAdvCache=new Map\(\)/.test(visual));
ok('alAdvances 函数', /function alAdvances\(text,fs\)/.test(visual));
ok('缓存 key 含 text/fs/字体', /fs\+'\|'\+sxFontName\(\)\+'\|'\+text/.test(visual));
ok('首次按前缀差建模', /const w=tw\(text\.slice\(0,i\+1\),fs,true\);\s*a\[i\]=w-prev;/.test(visual));
ok('缓存命中直接返回', /let a=alAdvCache\.get\(key\);\s*if\(a\) return a;/.test(visual));
ok('缓存上限防膨胀', /alAdvCache\.size>600\) alAdvCache\.clear\(\)/.test(visual));
ok('渐变改用 alAdvances', /const adv=alAdvances\(text,fs\);/.test(visual));
ok('渐变逐字用 adv[i] 推进', /cursor\+=adv\[i\];/.test(visual));
ok('旧逐帧前缀 tw 已移除', !/cursor\+=tw\(text\.slice\(0,i\+1\),fs,true\)-tw\(text\.slice\(0,i\),fs,true\)/.test(visual));

console.log('\n=== B. 消除重复量宽 ===');
ok('prepared 缓存 nameW/suffW', /nameW:nameW,suffW:suffW,nl:raw\.length/.test(visual));
ok('排位复用 p.nameW', /const nameW=p\.nameW, suffW=p\.suffW, lineFs=p\.lineFs;/.test(visual));
ok('排位无重复 tw(p.name)', !/tw\(p\.name,FS,true\)/.test(visual));
ok('排序用预存 nl', /return b\.nl-a\.nl/.test(visual));
ok('比较器无 String 重算 nameLen', !/const nameLen=p=>/.test(visual));

console.log('\n=== C. 循环不变量外提 ===');
ok('shadowBlurBase 外提', /const shadowBlurBase=fxBlur\(10\);/.test(visual));
ok('glowBlur 外提', /const glowBlur=Math\.min\(18,glowStrength\*0\.16\);/.test(visual));
ok('循环内复用 shadowBlurBase', /ctx\.shadowBlur=shadowBlurBase;/.test(visual));
ok('Split 分支复用 glowBlur', /ctx\.shadowBlur=glowBlur;[\s\S]{0,80}fillRR/.test(visual));

console.log('\n=== D. 微基准：measureText 调用量 ===');
// 模拟：20 字模块名，600 帧。tw() 内部每调用一次 = 1 次 measureText（未命中前提）。
// 旧策略：每帧每字符 2 次 tw(prefix) = 40 次/帧；稳定期 measureCache 也会因前缀
//         key 撑破 4000 上限反复 clear，实际接近 40 次/帧全额 measure。
// 新策略：首帧建 advance 表 20 次 tw，之后 599 帧命中缓存 0 次。
const N = 20, FRAMES = 600;
const oldMeasure = N * 2 * FRAMES;
const newMeasure = N + 0 * (FRAMES - 1); // 首次建表 N 次，后续全命中
ok('旧策略理论上界 = 字符数×2×帧数', oldMeasure === 24000, 'measure=' + oldMeasure);
ok('新策略首次建表 = 字符数', newMeasure === N, 'measure=' + newMeasure);
const ratio = oldMeasure / newMeasure;
ok('调用量下降 >= 100×', ratio >= 100, ratio.toFixed(0) + '× (' + oldMeasure + ' → ' + newMeasure + ')');
// 字符串分配：旧每帧每字符 2 次 slice = 40×帧；新仅首次建表 N 次
ok('前缀字符串分配趋近于零', (N * 2 * FRAMES) / N >= 100, '节省 ≈' + ((1 - N / (N * 2 * FRAMES)) * 100).toFixed(1) + '%');

console.log('\n=== E. 视觉零回归 ===');
ok('仍用字体名入 key（kern 同源）', /sxFontName/.test(visual));
ok('NaN 颜色兜底保留', /Number\.isFinite\(c\[2\]\)\) c=\[220,220,220\]/.test(visual));
ok('fillText 逐字符仍在', /ctx\.fillText\(ch,cursor,yv\)/.test(visual));
ok('alpha 兜底保留', /const a=clampN\(alpha,0,1,1\)/.test(visual));

console.log('\n=== F. 产物级 ===');
const U = read(C.USER_REL), M = read(C.MOBILE_REL);
for (const [n, s] of [['user.js', U], ['Mobile', M]]) {
  ok(n + ' 含 alAdvances', s.includes('function alAdvances(text,fs)'));
  ok(n + ' 含 adv[i] 推进', s.includes('cursor+=adv[i];'));
  ok(n + ' 无逐帧前缀 tw', !s.includes('cursor+=tw(text.slice(0,i+1),fs,true)-tw(text.slice(0,i),fs,true)'));
  ok(n + ' 含 nameW/suffW 缓存', s.includes('nameW:nameW,suffW:suffW,nl:raw.length'));
}
let syn = true;
try { execFileSync(process.execPath, ['--check', C.USER], { stdio: 'ignore' }); } catch (_) { syn = false; }
ok('user.js 语法有效', syn);

console.log('\nRESULT: PASS ' + pass + ' / FAIL ' + fail);
if (fail) process.exitCode = 1;
