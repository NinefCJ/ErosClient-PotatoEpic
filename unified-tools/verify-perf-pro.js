/* 性能探针增强验证（javascript-testing-patterns）
 *
 * 目标：不只看源码字符串，而是在 vm 沙箱里真实跑增强后的剖析器与 HUD：
 *  - 剖析器：注入样本验证 均值/p95/峰值/占比/趋势/预算压力/瓶颈/nan 兜底；
 *  - LowEndBoost：验证 advice 出口、HUD 四角落定位、长名截断、告警配色、
 *    白名单接线、零降级不回归、产物一致性。
 * 运行：node unified-tools/verify-perf-pro.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let fails = 0, passes = 0;
function ok(name, cond, detail) {
  if (cond) { passes++; console.log('PASS ' + name + (detail ? ' :: ' + detail : '')); }
  else { fails++; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}
const ROOT = path.resolve(__dirname, '..');
const core = fs.readFileSync(path.join(ROOT, 'src/ui/core.js'), 'utf8');
const low = fs.readFileSync(path.join(ROOT, 'src/modules/Visual/LowEndBoost.js'), 'utf8');
const pre = fs.readFileSync(path.join(ROOT, 'src/_preamble.js'), 'utf8');
const guard = fs.readFileSync(path.join(ROOT, 'src/extension/erosclient-guard.js'), 'utf8');
const build = fs.readFileSync(path.join(ROOT, 'erosclient-1.0.1/ErosClient-v1.0.1.user.js'), 'utf8');

/* ------------------------------------------------------------------ *
 * 抽取 core.js 的剖析器 IIFE（从注释锚点到紧随其后的 })();）
 * ------------------------------------------------------------------ */
function extractProfiler() {
  const a = core.indexOf('/* ===== 可选模块耗时剖析 =====');
  if (a < 0) throw new Error('profiler block missing');
  const s = core.indexOf('(() => {', a);
  const e = core.indexOf('})();', s);
  if (s < 0 || e < 0) throw new Error('profiler IIFE missing');
  return core.slice(s, e + 5);
}

function bootProfiler() {
  const src = extractProfiler();
  let NOW = 1000;
  const perf = { now: () => NOW };
  const sandbox = {
    window: {}, performance: perf, Date: Date,
    Math: Math, Object: Object, Array: Array, isFinite: isFinite, console: console
  };
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);
  return { P: sandbox.window.__erosclientProfile, tick: (dt) => { NOW += dt; } };
}

console.log('=== A. 剖析器静态接线 ===');
ok('p95/peak/share/trend/pressure 字段存在',
  /p95: pct\(/.test(core) && /peak: pct\(/.test(core) &&
  /trendPct/.test(core) && /pressure: pct\(/.test(core) && /share: total > 0/.test(core));
ok('bottleneck 标记存在', /bottleneck: rows\.length/.test(core));
ok('兼容字段保留 msPerFrame/totalMsPerFrame/frames/sampleMs',
  core.includes('msPerFrame: pct(avg)') && core.includes('totalMsPerFrame: total') &&
  core.includes('frames: n,') && core.includes('sampleMs: Math.round(elapsed)'));
ok('nan 兜底 num() 存在', /const num = \(v, fb\) =>/.test(core));
ok('history 多窗口上限', core.includes('HISTORY_MAX = 8'));
ok('render 循环剖析门控未变', build.includes('const doProf = !!(prof && prof.on);'));

console.log('=== B. 剖析器运行时统计 ===');
{
  const { P, tick } = bootProfiler();
  ok('剖析器默认关闭', P.on === false);
  ok('report/reset 出口存在', typeof P.report === 'function' && typeof P.reset === 'function');

  // 采样：ArrayList 稳定 1.2ms（含一次 8ms 尖峰），Watermark 稳定 0.3ms
  const samples = {
    ArrayList: [1, 1.2, 1.1, 1.3, 1.2, 1.2, 8, 1.2, 1.1, 1.2],
    Watermark: [0.3, 0.3, 0.31, 0.3, 0.3, 0.3, 0.3, 0.29, 0.3, 0.3]
  };
  for (const name in samples) for (const v of samples[name]) P.sample(name, v);
  P.end();
  const r = P.report();
  ok('bottleneck 是耗时最高的模块', r.bottleneck === 'ArrayList', String(r.bottleneck));
  ok('top 保持旧形状 {name,msPerFrame}',
    r.top.length === 2 && 'name' in r.top[0] && 'msPerFrame' in r.top[0] && !('peak' in r.top[0]));
  const al = r.stats.find(x => x.name === 'ArrayList');
  ok('均值正确 (含尖峰)', Math.abs(al.msPerFrame - 1.85) < 0.02, 'msPerFrame=' + al.msPerFrame);
  ok('峰值捕获到 8ms 尖峰', al.peak === 8, 'peak=' + al.peak);
  ok('p95 有效且 >= 均值', al.p95 >= al.msPerFrame && al.p95 <= al.peak, 'p95=' + al.p95);
  ok('jitter = peak - 均值', Math.abs(al.jitter - (al.peak - al.msPerFrame)) < 0.002);
  ok('占比最高者属于 ArrayList', al.share > 70, 'share=' + al.share + '%');
  ok('预算压力为数值', typeof r.pressure === 'number' && isFinite(r.pressure), 'pressure=' + r.pressure);
  ok('峰值聚合 = 8', r.peakMsPerFrame === 8, String(r.peakMsPerFrame));
  ok('history 尚未滚动时 trend=0', r.trendPct === 0);
}

console.log('=== C. 剖析器 nan/异常兜底 ===');
{
  const { P } = bootProfiler();
  P.sample('Bad', NaN);
  P.sample('Bad', undefined);
  P.sample('Bad', -5);
  P.sample('Bad', 2);
  P.end();
  const r = P.report();
  const bad = r.stats.find(x => x.name === 'Bad');
  ok('NaN/undefined/负数被丢弃', bad && bad.count === 1, 'count=' + (bad && bad.count));
  ok('有效样本均值正确', bad && bad.msPerFrame === 2, 'ms=' + (bad && bad.msPerFrame));
  P.reset();
  ok('reset 清空报告', P.report().stats.length === 0);
}

console.log('=== D. 多窗口趋势 ===');
{
  const { P, tick } = bootProfiler();
  // 第一窗口：合计 2ms/帧（10 帧 × 0.2ms）
  for (let i = 0; i < 10; i++) { P.sample('M', 0.2); P.end(); }
  tick(2100); P.begin(); // 触发窗口滚动
  // 第二窗口：合计 4ms/帧（耗时翻倍）
  for (let i = 0; i < 10; i++) { P.sample('M', 0.4); P.end(); }
  tick(100); P.begin();
  const r = P.report();
  ok('history 记录了已完成窗口', r.history.length >= 1, JSON.stringify(r.history));
  ok('趋势为正（耗时上升=更慢）', r.trendPct > 0, 'trendPct=' + r.trendPct);
  ok('报告优先用当前窗口（HUD 实时）', Math.abs(r.totalMsPerFrame - 0.4) < 0.02, 'total=' + r.totalMsPerFrame);
}

console.log('=== E. LowEndBoost advice 出口（vm 行为） ===');
function tryBody(s) {
  let d = 0, open = -1, close = -1;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '{') { if (open < 0) open = i; d++; }
    else if (s[i] === '}') { d--; if (open >= 0 && !d) { close = i; break; } }
  }
  return s.slice(open + 1, close);
}
function bootLow(opts) {
  opts = opts || {};
  const calls = { fills: [], texts: [], listeners: {} };
  const drawCalls = [];
  const D = {
    ctx: () => ctx,
    size: () => ({ W: opts.W || 1280, H: opts.H || 720, K: opts.K == null ? 1 : opts.K }),
    tw: (str) => String(str).length * 7,
    fillRR: (x, y, w, h, r, c, a) => { drawCalls.push({ t: 'fill', x, y, w, h, c, a }); },
    text: (x, y, str, c, a, sh, bold, px) => { drawCalls.push({ t: 'text', x, y, str, c, px }); }
  };
  const ctx = { save() {}, restore() {} };
  const W = {
    __erosclientLowEndHardware: { weak: true, cores: 4, mem: 4, renderer: 'HD Graphics 4000', weakGpu: true, score: 4 },
    __erosclientDraw: D,
    __erosclientPerfLine: undefined,
    ErosClientStatus: { fps: 120 },
    ErosClientThemeColor: () => [120, 220, 255],
    EROSCLIENT_FX: 1, EROSCLIENT_IDLE_FPS: 60, EROSCLIENT_DPR_SCALE: 1,
    innerWidth: opts.W || 1280, innerHeight: opts.H || 720,
    dispatchEvent() { return true; }
  };
  const doc = {
    getElementById: () => null,
    dispatchEvent() { return true; },
    addEventListener(type, fn) { calls.listeners[type] = fn; }
  };
  const mods = {
    LowEndBoost: {
      name: 'LowEndBoost', on: opts.on !== false,
      settings: [
        { n: 'Profile Render', v: opts.prof ? 1 : 0 },
        { n: 'Show HUD', v: opts.hud === false ? 0 : 1 },
        { n: 'HUD Corner', v: opts.corner || 0 },
        { n: 'Max Rows', v: opts.rows || 6 },
        { n: 'Warn Pressure', v: opts.warn || 65 }
      ]
    }
  };
  let def = null;
  const errors = [];
  new Function('window', 'document', 'register', 'getMod', 'CustomEvent', '__SX_ERRS', 'Date', 'setInterval', tryBody(low))(
    W, doc, d => { def = d; }, n => mods[n] || null,
    function CustomEvent(t, o) { this.type = t; this.detail = o && o.detail; }, errors, Date, () => {}
  );
  return { W, doc, def, errors, drawCalls, calls, mods };
}
{
  const b = bootLow({ prof: false });
  ok('模块注册成功', b.def && b.def.name === 'LowEndBoost');
  ok('默认关闭仍保持', b.def.defaultOn === false);
  ok('设置项扩展为 5 项', b.def.settings.map(s => s.n).join(',') === 'Profile Render,Show HUD,HUD Corner,Max Rows,Warn Pressure');
  ok('onRender 出口存在', typeof b.def.onRender === 'function');
  ok('无模块异常', b.errors.length === 0, JSON.stringify(b.errors));
  b.def.onInit(b.def);
  ok('perfLine 出口存在', typeof b.W.__erosclientPerfLine === 'function');
  const line = b.W.__erosclientPerfLine();
  ok('未剖析时 perfLine 标注 profiler OFF', /profiler OFF/.test(line), line);
  const rep = b.W.__erosclientPerf();
  ok('advice 出口存在且 idle', rep.advice && rep.advice.level === 'idle', rep.advice && rep.advice.level);
  ok('degradation.active 恒 false', rep.degradation.active === false);
  ok('reason 含弱硬件画像', /HD Graphics/.test(rep.reason), rep.reason);
}

console.log('=== F. advice 随剖析结果升级 ===');
{
  const b = bootLow({ prof: true });
  // 注入一个高压力剖析结果
  b.W.__erosclientProfile = {
    on: true,
    report: () => ({
      totalMsPerFrame: 20, bottleneck: 'ArrayList', bottleneckShare: 85,
      pressure: 120, trendPct: 30, stats: []
    })
  };
  b.def.onInit(b.def);
  const rep = b.W.__erosclientPerf();
  ok('高压力判定为 critical', rep.advice.level === 'critical', rep.advice.level);
  ok('advice 文本含瓶颈模块名', /ArrayList/.test(rep.advice.text), rep.advice.text);
  ok('advice 文本含下降/上升提示', /上升/.test(rep.advice.text));
  ok('bottleneck/share/pressure 透传', rep.advice.bottleneck === 'ArrayList' && rep.advice.share === 85 && rep.advice.pressure === 120);
  const line = b.W.__erosclientPerfLine();
  ok('perfLine 含 pressure 与瓶颈', /pressure 120%/.test(line) && /ArrayList/.test(line), line);
}

console.log('=== G. HUD 绘制行为 ===');
function hudBoot(opts) {
  const b = bootLow(Object.assign({ prof: true }, opts));
  b.W.__erosclientProfile = {
    on: true,
    report: () => ({
      totalMsPerFrame: 9.5, pressure: opts.pressure || 57, bottleneck: 'ArrayList',
      stats: [
        { name: 'ArrayList', msPerFrame: 1.2, share: 60, peak: 8, p95: 2 },
        { name: 'AVeryLongModuleNameThatShouldBeTruncated', msPerFrame: 0.4, share: 20, peak: 1, p95: 0.5 },
        { name: 'Watermark', msPerFrame: 0.3, share: 10, peak: 0.4, p95: 0.35 }
      ]
    })
  };
  b.def.onInit(b.def);
  b.def.onRender();
  return b;
}
{
  const b = hudBoot({ corner: 0, W: 1280, H: 720 });
  const fills = b.drawCalls.filter(c => c.t === 'fill');
  const texts = b.drawCalls.filter(c => c.t === 'text');
  ok('HUD 有绘制调用', fills.length > 0 && texts.length > 0, 'fills=' + fills.length + ' texts=' + texts.length);
  ok('标题含 PROFILER', texts.some(c => /PROFILER/.test(c.str)));
  ok('标题含 FPS', texts.some(c => /FPS/.test(c.str)));
  ok('显示 ms/f 与预算', texts.some(c => /ms\/f/.test(c.str) && /budget/.test(c.str)));
  ok('Top Left 定位 x=10,y=10', fills[0].x === 10 && fills[0].y === 10, 'x=' + fills[0].x + ' y=' + fills[0].y);
  ok('含瓶颈行高亮色 [255,168,96]', texts.some(c => c.name === undefined && JSON.stringify(c.c) === '[255,168,96]') ||
    b.drawCalls.some(c => JSON.stringify(c.c) === '[255,168,96]'));
}
{
  const b = hudBoot({ corner: 1, W: 1280, H: 720, K: 1 });
  const first = b.drawCalls.find(c => c.t === 'fill');
  ok('Top Right 定位靠右', first.x > 1000, 'x=' + first.x);
}
{
  const b = hudBoot({ corner: 2, W: 1280, H: 720 });
  const first = b.drawCalls.find(c => c.t === 'fill');
  ok('Bottom Left 定位靠下', first.y > 500, 'y=' + first.y);
}
{
  const b = hudBoot({ corner: 3, W: 1280, H: 720 });
  const first = b.drawCalls.find(c => c.t === 'fill');
  ok('Bottom Right 定位右下', first.x > 1000 && first.y > 500, 'x=' + first.x + ' y=' + first.y);
}
{
  const b = hudBoot({ corner: 0, rows: 3 });
  const nameTexts = b.drawCalls.filter(c => c.t === 'text').map(c => c.str);
  ok('Max Rows=3 时正好画 3 个模块', ['ArrayList', 'Watermark'].every(n => nameTexts.includes(n)) &&
    nameTexts.filter(s => /^AVeryLong/.test(s)).length === 1, JSON.stringify(nameTexts));
  ok('超长模块名被截断为省略号', nameTexts.some(s => /…$/.test(s)), JSON.stringify(nameTexts.filter(s => /…$/.test(s))));
}
{
  const b = hudBoot({ corner: 0, pressure: 95, warn: 65 });
  ok('高压力时用告警红 [255,96,96]', b.drawCalls.some(c => JSON.stringify(c.c) === '[255,96,96]'));
}
{
  const b = bootLow({ prof: true, hud: false });
  b.W.__erosclientProfile = { on: true, report: () => ({ stats: [], pressure: 10, totalMsPerFrame: 1, bottleneck: null, bottleneckShare: 0, trendPct: 0 }) };
  b.def.onInit(b.def); b.def.onRender();
  ok('Show HUD 关闭时不绘制', b.drawCalls.length === 0, 'draws=' + b.drawCalls.length);
}
{
  const b = bootLow({ prof: false });
  b.def.onInit(b.def); b.def.onRender();
  ok('剖析关闭时不绘制 HUD', b.drawCalls.length === 0, 'draws=' + b.drawCalls.length);
}

console.log('=== H. 白名单 / 零降级 / 产物一致性 ===');
ok('preamble 预占 __erosclientPerfLine', pre.includes("'__erosclientPerfLine'"));
ok('guard 白名单 __erosclientPerfLine', guard.includes("'__erosclientPerfLine'"));
ok('无强制 FX=0', !/EROSCLIENT_FX = 0;/.test(low));
ok('无强制关模糊', !/Blur Strength', 0/.test(low));
ok('无 timer 粗化', !low.includes('__erosclientSetInterval'));
ok('产物含 perfLine 出口', build.includes('__erosclientPerfLine'));
ok('产物含增强统计字段', build.includes('bottleneckShare') && build.includes('pressure: pct('));
ok('产物含 HUD Corner 设置', build.includes('HUD Corner'));

console.log('\nRESULT: PASS ' + passes + ' / FAIL ' + fails);
process.exit(fails ? 1 : 0);
