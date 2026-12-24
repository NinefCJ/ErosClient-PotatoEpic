/* 专项验证：鼠标命中坐标系 / 右键索引 / contextmenu 去重 / 搜索命中区域
 * 覆盖 v1.0.3 之后审计出的 4 类交互漏洞。真实抽取源码函数执行，不做文本表演。 */
'use strict';
const fs = require('fs');
const path = require('path');
const C = require('./lib/config');
const SRC = C.SRC;
let pass = 0, fail = 0;
function ok(label, cond, detail) {
  if (cond) { pass++; console.log('PASS ' + label + (detail ? ' :: ' + detail : '')); }
  else { fail++; console.log('FAIL ' + label + (detail ? ' :: ' + detail : '')); }
}
function read(rel) { return C.readSrc(rel); }
function grab(src, sig) {
  const i = src.indexOf(sig);
  if (i < 0) throw new Error('missing ' + sig);
  const open = src.indexOf('{', i);
  let d = 0;
  for (let j = open; j < src.length; j++) {
    if (src[j] === '{') d++;
    else if (src[j] === '}') { d--; if (!d) return src.slice(i, j + 1); }
  }
  throw new Error('unbalanced ' + sig);
}
function makeFn(src, sig, argNames, extra) {
  return new Function(argNames.join(','), grab(src, sig) + '\n' + (extra || '') + '\nreturn ' + sig.replace(/^function\s+(\w+).*/, '$1') + ';');
}

const visual = read('mods/visual.js');
const main = read('ui/main.js');
const core = read('ui/core.js');
const rise = read('modules/Visual/SkinRise.js');

/* ── 1. MusicPlayer 绘制/命中坐标系一致性（K≠1 实测） ──────────────────── */
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
ok('MP 命中不再用中心缩放公式', !/CX\+\(S\.mx-CX\)\/K/.test(stripComments(grab(visual, 'function mpHandlePointer'))));
ok('Island 命中不再用中心缩放公式', !/CX\+\(S\.mx-CX\)\/K/.test(stripComments(visual.slice(visual.indexOf('function drawIsland'), visual.indexOf('function idHandlePointer') + 2200))));

const W = 1280, H = 720, K = Math.min(1, W / 1680), CX = W / 2, CY = H / 2;
const LW = W / K, LH = H / K;
const PW = Math.min(880, LW - 24), PH = Math.min(486, LH - 24);
const px = (LW - PW) / 2, py = (LH - PH) / 2;
const closeX = (px + PW - 33) * K, closeY = (py + 26) * K;
const oldMx = CX + (closeX - CX) / K, oldMy = CY + (closeY - CY) / K;
ok('旧公式在 K≠1 时偏移量 >100px', Math.abs(oldMx - (px + PW - 33)) > 100 && Math.abs(oldMy - (py + 26)) > 100,
  'dx=' + (oldMx - (px + PW - 33)).toFixed(1) + ' dy=' + (oldMy - (py + 26)).toFixed(1));

const calls = [];
const MP = {
  open: true, c0: false, hover: '', listHot: -1, listRect: null, rowRects: [], btnRects: [], toolRects: [],
  playlist: [], scroll: 0, dur: 120, scrubbing: false, scrubPreview: 0, muted: false, playing: false
};
const S = { mx: closeX, my: closeY, clicked: [true, false, false], down: [false, false, false], wheel: 0 };
const mpStub = (k) => () => calls.push(k);
const mpHandlePointer = makeFn(visual, 'function mpHandlePointer',
  ['MP', 'S', 'W', 'H', 'K', 'CX', 'CY', 'clamp',
    'mpClose', 'mpPlayPause', 'mpPrev', 'mpNext', 'mpCycleRepeat', 'mpToggleShuffle',
    'mpApplyVol', 'mpSavePref', 'mpToast', 'mpAddFiles', 'mpAddUrl', 'mpRemoveCur', 'mpSelect', 'mpAudio'],
  'function mpToast(){} function mpAudio(){return null;}'
)(MP, S, W, H, K, CX, CY, (v, a, b) => Math.min(b, Math.max(a, v)),
  mpStub('close'), mpStub('play'), mpStub('prev'), mpStub('next'), mpStub('loop'),
  mpStub('shuffle'), mpStub('vol'), mpStub('save'), null, mpStub('addfile'), mpStub('addurl'),
  mpStub('remove'), mpStub('select'), null);

mpHandlePointer(0.016);
ok('MP 关闭按钮在 K≠1 真实命中', calls.includes('close'), 'calls=' + calls.join(','));

// 进度条中点拖动
S.mx = ((px + 22 + Math.min(212, Math.round(PW * 0.26)) + 26 + (px + PW - 22 - (px + 22 + Math.min(212, Math.round(PW * 0.26)) + 26)) * 0.5)) * K;
S.my = (py + 108 + 5) * K;
S.clicked[0] = false; MP.c0 = false; S.down[0] = true; MP.hover = '';
mpHandlePointer(0.016);
ok('MP 进度条 50% 命中并预览正确', MP.scrubbing && Math.abs(MP.scrubPreview - 60) < 1,
  'scrubbing=' + MP.scrubbing + ' preview=' + MP.scrubPreview);

/* ── 2. Island 坐标公式实测 ─────────────────────────────────────────────── */
const islandSnippet = /const tabs=\['STATUS','MUSIC','TARGET'\];\s*const _ks=[^;]+;\s*const _mx=[^;]+;\s*const _my=[^;]+;/.exec(visual);
ok('Island tab 命中公式存在', !!islandSnippet);
if (islandSnippet) {
  const fn = new Function('S', 'K', islandSnippet[0] + '; return { _mx, _my };');
  const got = fn({ mx: 333, my: 222 }, K);
  ok('Island tab 坐标 = S.mx/K, S.my/K', Math.abs(got._mx - 333 / K) < 1e-6 && Math.abs(got._my - 222 / K) < 1e-6,
    '_mx=' + got._mx.toFixed(2) + ' _my=' + got._my.toFixed(2));
}

/* ── 3. Rise 主题右键索引与全局事件映射一致 ─────────────────────────────── */
ok('事件映射：物理右键 -> clicked[1]', /e\.button===2\?1:\(e\.button===1\?2:0\)/.test(main));
ok('Rise RCLK_ 读取 clicked[1]', /RCLK_\s*=\s*!!\(S\.clicked&&S\.clicked\[1\]\)/.test(rise));
ok('Rise 右键分支统一 clicked[1]', /rclk\s*=\s*!!\(S\.clicked&&S\.clicked\[1\]\)/.test(rise));
ok('Rise 不再误读 clicked[2] 作右键', !/RCLK_|rclk\s*=/.test(rise.split('\n').filter((l) => !/clicked\[1\]|rclkHit|function rclkHit|RCLK_=false|let GX_/.test(l)).join('\n')));

/* ── 4. contextmenu 兜底去重 + S.down[1] 不残留（真实执行 handler） ────── */
const cmBody = /canvas\.addEventListener\('contextmenu',e=>\{([\s\S]*?)\n\}\);/.exec(main);
ok('contextmenu handler 可提取', !!cmBody);
if (cmBody) {
  const handler = new Function('S', 'e', 'performance', 'uiShouldShow', 'canvas', cmBody[1]);
  const st = { clicked: [false, false, false], down: [false, false, false], mx: 0, my: 0 };
  const perf = { now: () => 1000 };
  const env = () => handler(st, { clientX: 120, clientY: 80, pointerId: undefined, preventDefault() {} }, perf, () => true, { setPointerCapture() {} });
  // 场景 A：pointerdown(button=2) 已写 clicked[1]，contextmenu 不再补写
  st.clicked[1] = true; st.__rightDown = true; st.__rightDownAt = 900;
  env();
  ok('pointerdown+contextmenu 不重复消费', st.clicked[1] === true && st.mx === 0, 'mx=' + st.mx);
  // 场景 B：只发 contextmenu（Via/嵌入环境），必须补写 clicked[1]
  st.clicked[1] = false; st.__rightDown = false; st.mx = 0;
  env();
  ok('纯 contextmenu 环境仍可右键', st.clicked[1] === true && st.mx === 120 && st.my === 80);
  // 场景 C：contextmenu 不置 S.down[1]，不产生永久按压
  ok('contextmenu 不污染 S.down[1]', st.down[1] === false);
  // 场景 D：pointerup 丢失超过 1.2s 后 contextmenu 自愈为新一次右键
  st.clicked[1] = false; st.__rightDown = true; st.__rightDownAt = 100; perf.now = () => 5000;
  env();
  ok('丢失 pointerup 后 contextmenu 自愈', st.clicked[1] === true && st.mx === 120);
}
ok('clearAllDrag 释放右键去重标记', /S\.__rightDown\s*=\s*false/.test(core));

/* ── 5. uiPointerHit 与绘制共用 __erosFilter ───────────────────────────── */
const hitFn = makeFn(main, 'function uiPointerHit',
  ['S', 'K', 'CX', 'CY', 'CAT_W', 'CAT_H', 'T', 'BY_CAT', 'settingsHeight', 'uiShouldShow']);
const hit = hitFn(
  { open: true, inScale: 1, cats: [{ x: 100, y: 100, cAnim: 1 }], hudEditor: false },
  1, 0, 0, 200, 40, 30,
  { 0: [{ name: 'A', cAnim: 1 }, { name: 'B', cAnim: 1 }] },
  () => 10,
  () => true
);
global.window = { __erosFilter: (arr) => arr.filter((m) => m.name === 'A') };
ok('搜索激活时命中高度随过滤结果收缩', hit(250, 100 + 40 + 30 + 10 + 2) === true && hit(250, 100 + 40 + 30 + 10 + 30 + 10 + 2) === false);
delete global.window.__erosFilter;

/* ── 6. 渲染看门狗：全模块异常时不再刷新 __drawnAt ───────────────────── */
ok('成功渲染计数在 try 内', /m\.onRender\(dt\);\s*\}\s*rendered\+\+;\s*\}\s*catch \(err\)/.test(main));
ok('__drawnAt 仅在有有效绘制时刷新', /if \(rendered > 0 && W > 0 && H > 0\) S\.__drawnAt = ts;/.test(main));
const guardFn = makeFn(main, 'function uiGuardPointer',
  ['S', 'document', 'uiShouldShow']);
const host = { style: {} };
const guard = guardFn({ open: true, __drawnAt: 900 }, { getElementById: () => host }, () => true);
guard(1000);
ok('有效绘制 100ms 内保持 auto', host.style.pointerEvents === 'auto');
guard(1600);
ok('超过 500ms 无有效绘制收回 none', host.style.pointerEvents === 'none');

console.log('\nSUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL');
process.exit(fail ? 1 : 0);
