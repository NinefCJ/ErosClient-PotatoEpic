/* ArrayList 字内渐变流动专项验证（javascript-testing-patterns）
 * 背景：ArrayList 每行此前只用单一主题色 themed(y*2)，缺少现代客户端的
 *       字内彩虹流动效果。本轮新增 Gradient Text / Gradient Spread 两设置，
 *       逐字按 themed(seed+i*spread) 上色，关闭时回退单行 fillText。
 *
 * A. 静态接线：设置项 / 读取 / 开关分支 / 字号下限不受影响
 * B. vm 行为：真实跑 alGradientText，断言逐字 fillText + 颜色各异 + 位置累加
 * C. vm 行为：非有限 spread/alpha 兜底不产生 NaN 颜色；空串不绘制
 * D. 产物级：user.js / Mobile.user.js 含渐变代码与新设置项，语法有效
 */
'use strict';
const fs = require('fs');
const C = require('./lib/config');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
let fails = 0, passes = 0;
function ok(name, cond, detail) {
  if (cond) { passes++; console.log('PASS ' + name + (detail ? ' :: ' + detail : '')); }
  else { fails++; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}
function read(p) { return (p.includes("/src/") || p.startsWith("src/")) ? C.readSrc(p) : fs.readFileSync(path.join(ROOT, p), 'utf8'); }
const visual = read('src/mods/visual.js');

console.log('=== A. 静态接线 ===');
ok('Gradient Text 设置项', /\{t:"b",n:"Gradient Text"/.test(visual));
ok('Gradient Spread 设置项', /\{t:"n",n:"Gradient Spread"/.test(visual) && /max:24\.0/.test(visual));
ok('读取渐变设置', /gradS=alSet\('Gradient Text',cfg\)/.test(visual) && /gradSpreadS=alSet\('Gradient Spread',cfg\)/.test(visual));
ok('grad 默认开', /const grad=gradS\?!!gradS\.v:true/.test(visual));
ok('spread NaN 兜底', /const gradSpread=clampN\(gradSpreadS\?Number\(gradSpreadS\.v\):3,0\.5,24,3\)/.test(visual));
ok('绘制分支存在', /if\(grad && r\.name\)/.test(visual) && /alGradientText\(r\.name,r\.tx,r\.y,r\.lineFs,r\.anim,i\*3\.7,gradSpread\)/.test(visual));
ok('关闭回退单行 fillText', /\}else\{\s*ctx\.fillStyle=rgb\(r\.color,r\.anim\);\s*ctx\.fillText\(r\.name,r\.tx,r\.y\);/.test(visual));
ok('字号按屏幕像素补偿 K', /const SCREEN_FS=clamp\(30\*scale,24,56\)/.test(visual) && /const FS=SCREEN_FS\/KSAFE/.test(visual));
ok('命中 rect 仍用整串量宽', /let nameW=tw\(name,lineFs,true\)/.test(visual) && /const nameW=p\.nameW, suffW=p\.suffW, lineFs=p\.lineFs;/.test(visual));
ok('渐变辅助函数存在', /function alGradientText\(text,x,y,fs,alpha,seed,spread\)/.test(visual));

/* ---------------- 提取 alGradientText 源码 ---------------- */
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
const fnSrc = extractFn(visual, 'alGradientText');
/* alGradientText 现在依赖 alAdvances(text,fs) 缓存逐字 advance；
 * 把该函数也抽进沙箱，保持行为测试针对真实源码。 */
const advSrc = extractFn(visual, 'alAdvances');

function bootAl() {
  const fills = []; // {ch,x,color}
  const ctx = {
    fillStyle: '#000',
    fillText(ch, x, y) { fills.push({ ch: String(ch), x, y, color: this.fillStyle }); }
  };
  /* 主题色：phase -> 稳定可区分的 rgb 字串，模拟 themed 的时间/相位流动 */
  let themedCalls = 0;
  const themed = (phase) => {
    themedCalls++;
    const v = ((Math.round(phase * 37) % 256) + 256) % 256;
    return [v, (v * 3) % 256, (v * 7) % 256];
  };
  const tw = (s, px, bold) => String(s).length ? String(s).split('').reduce((a, c) => a + (c.charCodeAt(0) % 5 + 6), 0) : 0;
  const rgb = (c, a) => 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + (Number.isFinite(a) ? a : 'NaN') + ')';
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const clampN = (v, a, b, f) => Number.isFinite(v) ? clamp(v, a, b) : (f === undefined ? a : f);
  const sxFontName = () => 'TestFont';
  const sandbox = {
    console, Math, Number, String, Array, Object, Map, Float64Array,
    ctx, themed, tw, rgb, clamp, clampN, sxFontName,
    alAdvCache: new Map(),
    _themedCalls: () => themedCalls, _fills: () => fills
  };
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(advSrc + '\n' + fnSrc + '\nthis.__fn = alGradientText;', sandbox, { filename: 'alGradientText.js' });
  return sandbox;
}

console.log('\n=== B. 逐字渐变行为 ===');
{
  const s = bootAl();
  s.__fn('KillAura', 100, 200, 16, 0.9, 7, 3);
  const fills = s._fills();
  ok('逐字 fillText', fills.length === 'KillAura'.length, 'chars=' + fills.length);
  ok('字符顺序正确', fills.map((f) => f.ch).join('') === 'KillAura', JSON.stringify(fills.map((f) => f.ch).join('')));
  ok('x 逐字累加（无挤位）', fills.every((f, i) => i === 0 || f.x > fills[i - 1].x), JSON.stringify(fills.map((f) => Math.round(f.x))));
  ok('颜色逐字不同', new Set(fills.map((f) => f.color)).size >= 5, 'unique=' + new Set(fills.map((f) => f.color)).size);
  ok('颜色含 alpha', fills.every((f) => /,0\.9\)/.test(f.color)), fills[0] && fills[0].color);
  ok('themed 按 spread 推进', s._themedCalls() === 'KillAura'.length, 'calls=' + s._themedCalls());
}
{
  const s = bootAl();
  s.__fn('AutoClicker', 50, 90, 13, 1, 0, 8);
  const c1 = s._fills().map((f) => f.color);
  const s2 = bootAl();
  s2.__fn('AutoClicker', 50, 90, 13, 1, 0, 2);
  const c2 = s2._fills().map((f) => f.color);
  ok('不同 spread 产生不同配色', c1.join('|') !== c2.join('|'));
}

console.log('\n=== C. 兜底与边界 ===');
{
  const s = bootAl();
  s.__fn('', 0, 0, 13, 1, 0, 3);
  ok('空串不绘制', s._fills().length === 0);
}
{
  /* 辅助函数自卫：脏 seed/alpha/spread/x/y 一律兜底，绝不吐 NaN 颜色或坐标。
   * mock themed(NaN) 仍返回 NaN 数组，用于验证函数内部对 themed 结果的兜底。 */
  const s = bootAl();
  s.__fn('ABC', NaN, NaN, 13, NaN, NaN, NaN);
  const fills = s._fills();
  ok('NaN 输入不产生 NaN 颜色', fills.length === 3 && fills.every((f) => !/NaN/.test(f.color)), JSON.stringify(fills.map((f) => f.color)));
  ok('NaN x/y 兜底为 0', fills.every((f) => Number.isFinite(f.x) && Number.isFinite(f.y)), JSON.stringify(fills.map((f) => [f.x, f.y])));
  ok('NaN alpha 兜底为 1', fills.every((f) => /,1\)$/.test(f.color)), fills[0] && fills[0].color);
}
{
  /* 校验调用处对 gradSpread 的兜底公式真实存在（vm 已验证函数本身） */
  ok('调用处 spread 兜底存在', /const gradSpread=clampN\(/.test(visual));
}

console.log('\n=== D. 产物级 ===');
const U = read(C.USER_REL);
const M = read(C.MOBILE_REL);
ok('user.js 含渐变函数', U.includes('function alGradientText('));
ok('user.js 含渐变设置', U.includes('"Gradient Text"') || U.includes("'Gradient Text'") || U.includes('Gradient Text'));
ok('Mobile 含渐变函数', M.includes('function alGradientText('));
ok('Mobile 含渐变设置', M.includes('Gradient Text'));
let syntaxOk = true;
try { execFileSync(process.execPath, ['--check', C.USER], { stdio: 'ignore' }); }
catch (_) { syntaxOk = false; }
ok('user.js 语法有效', syntaxOk);

console.log('\nRESULT: PASS ' + passes + ' / FAIL ' + fails);
if (fails) process.exitCode = 1;
