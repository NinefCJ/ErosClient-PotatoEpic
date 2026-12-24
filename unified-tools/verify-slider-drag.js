/* 数值类设置滑块「拖一次后卡死 / 进入 NaN 状态」专项回归验证。
 *
 * 根因覆盖：
 *   ① 坐标/几何污染（gmx=NaN、span=0、min=max、step<=0、setting.v=NaN）经
 *      非 NaN 安全 clamp 传播，把 st.v 写成 NaN；下一帧 sliderPos/sliderEase/
 *      fillRR 全 NaN，滑块显示 0.00 且再也无法命中继续拖动。
 *   ② 拖动会话跨主题泄漏：只清 S.dragSetting，漏清 FT_STATE.drag / VST.drag /
 *      SST.dragSetting；pointerup 的 button 非法时 S.down[0] 不清 → 按压卡住。
 *   ③ 触屏 __dragBusy 漏判默认 Fatality 的 FT_STATE.drag，touchmove 撤销按压、
 *      改去滚动列表，滑块只点不能拖。
 *
 * 验证层次：A 源码静态断言；B vm 真实执行 core.js 数值写入函数 + 连续拖动模拟；
 *          C 产物级断言。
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
const core = read('src/ui/core.js');
const visual = read('src/mods/visual.js');
const main = read('src/ui/main.js');

console.log('=== A. 源码静态断言 ===');
ok('snapSetting 用 clampN 兜底', /const snapSetting=\(v,min,max,step,cur\)=>\{[\s\S]{0,320}return clampN\(/.test(core));
ok('setSliderValue 存在且自愈 min/max/step', /function setSliderValue\(st,nv\)\{[\s\S]{0,500}if\(!Number\.isFinite\(st\.v\)\) st\.v=cur;/.test(core));
ok('clearAllDrag 跨主题释放', /function clearAllDrag\(\)\{[\s\S]{0,500}SST\.dragSetting=null/.test(core)
  && /function clearAllDrag\(\)\{[\s\S]{0,200}S\.__rightDown=false/.test(core));
ok('Modern 拖动使用 setSliderValue', /S\.dragSetting===st&&S\.down\[0\][\s\S]{0,420}setSliderValue\(st,nv\)/.test(visual));
ok('Modern sliderEase / sliderPos 走 clampN', /const sliderPos=clampN\(/.test(visual) && /st\.sliderEase=clampN\(animate\(sliderPos/.test(visual));
ok('Fatality 拖动与滚轮使用 setSliderValue', /FT_STATE\.drag === setting[\s\S]{0,220}setSliderValue\(setting, sMin \+ nx \* span\)/.test(visual)
  && /setSliderValue\(setting, setting\.v \+ S\.wheel \* step\)/.test(visual));
ok('Vesper 拖动用 clampN 且 bw 保底', /const nv = min \+ clampN\(\(gmx - bx\) \/ bw, 0, 1, 0\)/.test(visual)
  && /const bx = dX \+ pad, bw = Math\.max\(1e-6/.test(visual));
ok('触屏 __dragBusy 认 FT_STATE.drag', /function __dragBusy\(\)[\s\S]{0,260}FT_STATE\.drag/.test(main));
ok('pointerup 非法 button 全清按压和拖动', /b!==0&&b!==1&&b!==2[\s\S]{0,300}clearAllDrag\(\)/.test(main));
ok('frame/pointercancel/blur/uiSetOpen 释放全主题拖动',
  (main.match(/clearAllDrag\(\)/g) || []).length >= 5
  && /function uiSetOpen\(next\)\{[\s\S]{0,360}clearAllDrag\(\)/.test(core));

console.log('\n=== B. vm 真实执行数值写入与连续拖动 ===');
const a = core.indexOf('const clamp=(v,a,b)=>');
const b = core.indexOf('const lerp=(a,b,t)=>');
ok('成功抽取 core.js 数值工具块', a >= 0 && b > a);
if (a >= 0 && b > a) {
  const sandbox = { Number, Math, isFinite };
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(core.slice(a, b) + '\nthis.__api={clamp,clampN,snapSetting,setSliderValue};', sandbox, { filename: 'core-numeric.js' });
  const { clampN, snapSetting, setSliderValue } = sandbox.__api;

  /* 模拟 Modern 主题滑块的真实写入公式（修复后），连续拖动 + 坐标污染注入 */
  const st = { n: 'Scale', min: 0.2, max: 2, step: 0.05, v: 1.0 };
  const rect = { x: 100, w: 300 };
  const span = Math.max(1e-6, rect.w - rect.x);
  const modernDrag = (gmx) => {
    const sMin = Number.isFinite(+st.min) ? +st.min : 0;
    const sMax = Number.isFinite(+st.max) && (+st.max > sMin) ? +st.max : (sMin + 1);
    const sSpan = Math.max(1e-6, sMax - sMin);
    const nv = Number.isFinite(gmx)
      ? clampN(((gmx - rect.x) / span) * sSpan + sMin, sMin, sMax, sMin)
      : (Number.isFinite(+st.v) ? +st.v : sMin);
    setSliderValue(st, nv);
  };
  for (const x of [100, 120, 150, 200, 250, 300, 280, 160]) {
    modernDrag(x);
    ok('正常拖动 gmx=' + x + ' 有限且在范围内', Number.isFinite(st.v) && st.v >= st.min && st.v <= st.max, 'v=' + st.v);
  }
  const beforePoison = st.v;
  /* 各类污染：NaN 坐标、NaN 几何、NaN 步长、NaN 当前值、零跨度、min=max */
  const poisons = [
    () => { modernDrag(NaN); },
    () => { rect.x = NaN; modernDrag(150); rect.x = 100; },
    () => { st.step = 0; modernDrag(200); },
    () => { st.step = NaN; modernDrag(200); },
    () => { st.min = NaN; modernDrag(200); },
    () => { st.max = NaN; modernDrag(200); },
    () => { st.min = 5; st.max = 5; modernDrag(200); },
    () => { st.v = NaN; modernDrag(220); }
  ];
  for (let i = 0; i < poisons.length; i++) {
    poisons[i]();
    ok('污染路径 #' + (i + 1) + ' 不产生 NaN 且参数自愈',
      Number.isFinite(st.v) && Number.isFinite(st.min) && Number.isFinite(st.max) && Number.isFinite(st.step),
      'v=' + st.v + ' min=' + st.min + ' max=' + st.max + ' step=' + st.step);
  }
  /* 恢复后仍可正常拖动（不进入"无法再继续拖动"的卡死态） */
  st.min = 0.2; st.max = 2; st.step = 0.05; rect.x = 100;
  const vLeft = (modernDrag(120), st.v);
  const vRight = (modernDrag(280), st.v);
  ok('污染后恢复：左右拖动仍随动', Number.isFinite(vLeft) && Number.isFinite(vRight) && vRight > vLeft,
    'left=' + vLeft + ' right=' + vRight);

  /* 随机模糊：500 次畸形输入，输出恒有限 */
  let allFinite = true;
  const pool = [NaN, Infinity, -Infinity, -100, 0, 0.05, 1.7, 999, undefined, null, '4.2'];
  const rs = { min: 0, max: 10, step: 0.5, v: 5 };
  for (let i = 0; i < 500; i++) {
    setSliderValue(rs, pool[i % pool.length]);
    if (!Number.isFinite(rs.v) || !Number.isFinite(rs.min) || !Number.isFinite(rs.max) || !Number.isFinite(rs.step)) allFinite = false;
  }
  ok('500 次畸形输入全有限', allFinite, 'v=' + rs.v);
  ok('snapSetting 输出 clampN 兜底不返 NaN', snapSetting(NaN, 0, 10, 0, NaN) === 0);
  ok('clampN(NaN,0,10,5) -> 5', clampN(NaN, 0, 10, 5) === 5);
}

console.log('\n=== C. 产物级断言 ===');
for (const [n, s] of [['user.js', read(C.USER_REL)], ['Mobile', read(C.MOBILE_REL)]]) {
  ok(n + ' 含 setSliderValue / clearAllDrag', s.includes('function setSliderValue(st,nv)') && s.includes('function clearAllDrag()'));
  ok(n + ' 含 CT FT_STATE.drag 门控', s.includes('FT_STATE.drag') && s.includes('function __dragBusy()'));
  ok(n + ' 含伪装 button 全清', s.includes('b!==0&&b!==1&&b!==2'));
}

console.log('\nRESULT: PASS ' + pass + ' / FAIL ' + fail);
if (fail) process.exitCode = 1;
