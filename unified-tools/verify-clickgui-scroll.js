/* ClickGUI 滚动专项验证：统一滚轮/触屏/鼠标拖动方向与全部主题分派。
 * 三层取证：
 *   A. 源码静态断言（统一增量语义、NextGen/Rise 分派、Fatality 鼠标拖动列表滚动）
 *   B. vm 沙箱真实执行 __scrollDispatch / __dragBusy / Fatality listDrag 判据
 *   C. 发布产物断言（扩展变体 + 用户脚本）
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
/* 按大括号配平抽取单个顶层函数 */
function extractFunction(src, name) {
  const head = 'function ' + name + '(';
  const a = src.indexOf(head);
  if (a < 0) return '';
  const b = src.indexOf('{', a + head.length);
  if (b < 0) return '';
  let depth = 0, inStr = '', esc = false;
  for (let i = b; i < src.length; i++) {
    const ch = src[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === inStr) inStr = '';
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { inStr = ch; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (depth === 0) return src.slice(a, i + 1); }
  }
  return '';
}

const main = read('src/ui/main.js');
const visual = read('src/mods/visual.js');
const bundle = read('src/modules/visual-bundle.js');
const preamble = read('src/_preamble.js');
const guard = read('src/extension/erosclient-guard.js');

console.log('=== A. 源码静态断言 ===');
ok('__scrollDispatch 采用统一增量语义', /function __scrollDispatch\(delta, s\)/.test(main)
  && /const d = delta;/.test(main));
ok('wheel 向下换算为正增量', /__scrollDispatch\(e\.deltaY \/ s, s\)/.test(main));
ok('touch 手指向上换算为正增量', /__scrollDispatch\(-dy \/ s, s\)/.test(main));
ok('Config / Vesper / Samsara / Moon / Krs / Astolfo 同向', [
  '__erosCfgScrollBy(d)', '__erosVsScrollBy(d)', '__erosSamScrollBy(d)',
  '__erosMoonScrollBy(d)', '__erosKrsScrollBy(d)', '__erosAstScrollBy(d)'
].every(k => main.includes(k)));
ok('Rise / NextGen 负向 scrollT 分派正确', main.includes('__erosRiseScrollBy(-d)')
  && main.includes('__erosNextGenScrollBy(-d)')
  && main.includes('style === 8'));
ok('Fatality 正向累加 __ftScroll', /S\.__ftScroll = \(S\.__ftScroll \|\| 0\) \+ d \* \(s \|\| 1\) \/ \(g\.win\.s \|\| 1\)/.test(main));
ok('__dragBusy 覆盖 FT_STATE.winDrag 与 __erosRiseDragBusy',
  /FT_STATE\.drag \|\| FT_STATE\.winDrag/.test(main)
  && /window\.__erosRiseDragBusy/.test(main));
ok('Rise/NextGen 具备桌面鼠标拖动滚动', /__mouseScroll\s*=\s*b === 0/.test(main)
  && /__mouseScroll\.style === 7 \|\| __mouseScroll\.style === 8/.test(main)
  && (main.match(/__touchScroll=null; __mouseScroll=null;/g) || []).length >= 2);
ok('NextGen 独立 __erosNextGenScrollBy，不再覆写 Rise',
  /window\.__erosNextGenScrollBy = function/.test(bundle)
  && !/window\.__erosRiseScrollBy = function \(d\) \{\s*const k = NGST/.test(bundle));
ok('Fatality 具备内容区鼠标拖动列表滚动', /FT_STATE\.listDrag = \{ y: gmy, s: FT_STATE\.scroll \}/.test(visual)
  && /FT_STATE\.scroll = FT_STATE\.listDrag\.s - off/.test(visual)
  && /FT_STATE\.listDrag = null;/.test(visual));
ok('全局名预占同步 NextGen 滚动出口',
  preamble.includes('__erosNextGenScrollBy') && guard.includes('__erosNextGenScrollBy'));

console.log('\n=== B. vm 沙箱逐主题方向验证 ===');
const fnNames = ['__cgStyleIdx', '__ftGeom', '__dragBusy', '__scrollDispatch', '__globalFromClient'];
const fns = fnNames.map(n => extractFunction(main, n));
ok('抽取 5 个核心函数', fns.every(Boolean), fns.map((s, i) => fnNames[i] + '=' + s.length).join(' '));

if (fns.every(Boolean)) {
  const calls = [];
  const S = {
    cats: [{ x: 10, y: 10, scrollEase: 0, yOffset: 0 }],
    down: [false, false, false], clicked: [false, false, false],
    dragSetting: null, pickerDrag: null, open: true,
    inScale: 1, mx: 50, my: 50, __ftScroll: 0, wheel: 0
  };
  const win = {
    __erosclientFt: { ready: true, win: { x: 0, y: 0, w: 744, h: 540, s: 1 } },
    __erosCfgScrollBy: (d) => { if (!ctx.cfgOpen) return false; calls.push(['Cfg', d]); return true; },
    __erosVsScrollBy: (d) => calls.push(['Vesper', d]),
    __erosSamScrollBy: (d) => calls.push(['Samsara', d]),
    __erosMoonScrollBy: (d) => calls.push(['Moon', d]),
    __erosKrsScrollBy: (d) => calls.push(['Krs', d]),
    __erosAstScrollBy: (d) => calls.push(['Astolfo', d]),
    __erosRiseScrollBy: (d) => calls.push(['Rise', d]),
    __erosNextGenScrollBy: (d) => calls.push(['NextGen', d]),
    __erosRiseDragBusy: () => false,
    __erosVsDragBusy: () => false,
    __erosSamDragBusy: () => false,
    __erosMoonDragBusy: () => false,
    __erosKrsDragBusy: () => false,
    __erosAstDragBusy: () => false
  };
  const ctx = {
    Math, Number, String, Boolean, Array, Date,
    window: win, S,
    K: 1, CX: 0, CY: 0, CAT_W: 300, CAT_H: 400, T: 20,
    FT_STATE: { drag: null, winDrag: null },
    getMod: () => ({ settings: [{ n: 'Style', v: ctx.__styleIdx, vals: [
      'Modern','Fatality','Vesper','Samsara','Moon','Krs','Astolfo','Rise','NextGen'
    ] }] }),
    catContentH: () => 1200,
    __erosMaxScroll: () => 800,
    clearAllDrag: () => {}
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fns.join('\n') +
    '\nthis.__dispatch = __scrollDispatch; this.__busy = __dragBusy;' +
    '\nthis.__tap = null;', ctx);

  const expect = [
    [1, 'Fatality', 'pos'], [2, 'Vesper', 'pos'], [3, 'Samsara', 'pos'],
    [4, 'Moon', 'pos'], [5, 'Krs', 'pos'], [6, 'Astolfo', 'pos'],
    [7, 'Rise', 'neg'], [8, 'NextGen', 'neg']
  ];
  for (const [style, label, sign] of expect) {
    ctx.__styleIdx = style;
    calls.length = 0;
    S.__ftScroll = 0;
    ctx.__dispatch(100, 1);   // wheel 向下 / 手指向上 → 正增量
    const c = calls[0];
    const val = style === 1 ? S.__ftScroll : (c ? c[1] : NaN);
    const good = style === 1
      ? (c === undefined && val > 0)
      : (c && c[0] === label && (sign === 'pos' ? val > 0 : val < 0));
    ok('style=' + style + ' ' + label + ' 向下浏览方向正确', good,
      'target=' + (c ? c[0] : 'S.__ftScroll') + ' delta=' + val);
  }
  ctx.__styleIdx = 1;
  calls.length = 0; S.__ftScroll = 0;
  ctx.cfgOpen = true;
  ctx.__dispatch(100, 1);
  ok('Config 面板开启时优先接管滚动且方向为正',
    calls.length === 1 && calls[0][0] === 'Cfg' && calls[0][1] === 100 && S.__ftScroll === 0);
  ctx.cfgOpen = false;
  ctx.__busy();
  ctx.FT_STATE.drag = { n: 'Size' };
  ok('Fatality 滑条拖动判定 busy', ctx.__busy() === true);
  ctx.FT_STATE.drag = null;
  ctx.FT_STATE.winDrag = { mx: 0, my: 0 };
  ok('Fatality 窗口拖动判定 busy', ctx.__busy() === true);
  ctx.FT_STATE.winDrag = null;
  ok('无拖动会话判定 not busy', ctx.__busy() === false);
}

console.log('\n=== C. Fatality 鼠标拖动列表滚动闭环 ===');
const a = visual.indexOf('  /* 桌面按住内容区上下拖动 = 滚动列表');
const b = a >= 0 ? visual.indexOf("  if (typeof S.__ftScroll === 'number'", a) : -1;
ok('抽取 Fatality listDrag 片段', a >= 0 && b > a);
if (a >= 0 && b > a) {
  const block = visual.slice(a, b);
  /* 逐帧模拟：第 1 帧按下(gmy=200)建立起点，后续帧改变 gmy 消费位移 */
  function runFrames(frames, over) {
    const S2 = { down: [true, false, false], clicked: [true, false, false] };
    const FT_STATE = Object.assign({ drag: null, winDrag: null, listDrag: null, scroll: 40 }, over || {});
    const c = { Math, Number, S: S2, FT_STATE,
      gmx: 200, gmy: 200, contentX: 100, contentTop: 60, contentH: 400 };
    vm.createContext(c);
    for (const y of frames) { c.gmy = y; vm.runInContext(block, c); }
    return { S: S2, FT_STATE };
  }
  const init = runFrames([200]);
  ok('内容区按下建立 listDrag 起点', init.FT_STATE.listDrag && init.FT_STATE.listDrag.s === 40
    && init.S.clicked[0] === true);
  const up = runFrames([200, 160]);
  ok('向上拖 40px → scroll 增加 40，且作废本次点击',
    up.FT_STATE.scroll === 80 && up.S.clicked[0] === false,
    'scroll=' + up.FT_STATE.scroll);
  const down = runFrames([200, 240]);
  ok('向下拖 40px → scroll 减少 40', down.FT_STATE.scroll === 0,
    'scroll=' + down.FT_STATE.scroll);
  const slider = runFrames([200, 160], { drag: { n: 'Size' } });
  ok('滑条拖动优先，listDrag 不接管', slider.FT_STATE.listDrag === null
    && slider.FT_STATE.scroll === 40 && slider.S.clicked[0] === true);
  const header = runFrames([200, 160], { winDrag: { mx: 0, my: 0 } });
  ok('标题栏拖窗口优先，listDrag 不接管', header.FT_STATE.listDrag === null
    && header.FT_STATE.scroll === 40);
}

console.log('\n=== D. 构建产物断言 ===');
for (const v of C.VARIANTS) {
  const zipPath = C.asset(v);
  if (!fs.existsSync(zipPath)) { ok(v + ' 扩展包存在', false, 'missing ' + zipPath); continue; }
  const out = cp.execFileSync(process.env.PYTHON || 'python', ['-c',
    'import zipfile,sys,base64;z=zipfile.ZipFile(sys.argv[1]);' +
    'u=[n for n in z.namelist() if n.endswith("__bundle-ui.js")][0];' +
    'print(base64.b64encode(z.read(u)).decode())',
    zipPath], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const uiJs = Buffer.from(out.trim(), 'base64').toString('utf8');
  ok(v + ' 含统一滚动与 NextGen 独立入口',
    uiJs.includes('__erosNextGenScrollBy(-d)')
    && uiJs.includes('__scrollDispatch(e.deltaY / s, s)')
    && uiJs.includes('__scrollDispatch(-dy / s, s)')
    && uiJs.includes('FT_STATE.listDrag = { y: gmy, s: FT_STATE.scroll }'));
}
const userscriptZip = C.allPluginsZip();
if (fs.existsSync(userscriptZip)) {
  const out = cp.execFileSync(process.env.PYTHON || 'python', ['-c',
    'import zipfile,sys,base64;z=zipfile.ZipFile(sys.argv[1]);' +
    'print("\\n".join(base64.b64encode(z.read(n)).decode() for n in z.namelist() if n.endswith(".user.js")))',
    userscriptZip], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const u = out.trim().split('\n').map(s => Buffer.from(s, 'base64').toString('utf8')).join('\n');
  ok('用户脚本含统一滚动与 NextGen 独立入口',
    u.includes('__erosNextGenScrollBy(-d)')
    && u.includes('__scrollDispatch(e.deltaY / s, s)')
    && u.includes('FT_STATE.listDrag = { y: gmy, s: FT_STATE.scroll }'));
}

console.log('\n=== RESULT pass=' + pass + ' fail=' + fail + ' ===');
process.exit(fail ? 1 : 0);
