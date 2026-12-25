/* 按键绑定专项验证：ClickGUI = 右 Shift；创背 = G。
 *   A. 源码断言（core / main / creative-inv）
 *   B. vm 执行 core.js 的 keydown/keyup 捕获块（右 Shift 区分、输入框豁免、状态防残留）
 *   C. vm 执行 main.js 的 keyMatches（左右 Shift 精确区分）
 *   D. 构建产物取证（用户脚本 + 4 个扩展变体）
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const cp = require('child_process');
const C = require('./lib/config');
let pass = 0, fail = 0;
function ok(name, cond, detail) {
  if (cond) { pass++; console.log('PASS ' + name + (detail ? ' :: ' + detail : '')); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}

const core = C.readSrc('ui/core.js');
const main = C.readSrc('ui/main.js');
const creative = C.readSrc('modules/Player/CreativeInv.js');

console.log('=== A. 源码断言 ===');
ok('ClickGUI 提示改为 RShift',
  core.includes("hint.textContent = 'RShift'") && !core.includes("hint.textContent = 'Tab'"));
ok('ClickGUI 右 Shift 捕获 keydown/keyup',
  core.includes('function isRightShift(ev)')
  && core.includes("ev.code === 'ShiftRight' || (ev.key === 'Shift' && ev.location === 2)")
  && core.includes("const keyName = isPanelKey ? 'ShiftRight' : event.key")
  && (core.match(/window\.addEventListener\('keyup'/g) || []).length >= 1
  && !core.includes('const isTab =') && !core.includes('const isInsert ='));
ok('main.js 同步右 Shift 开关与事件分派',
  main.includes("const isToggleKey=(e.code==='ShiftRight'||(e.key==='Shift'&&e.location===2))")
  && main.includes("if (detail.key === 'ShiftRight')")
  && main.includes("code === 'ShiftRight'")
  && !main.includes("detail.key === 'Tab' || detail.key === 'Insert'"));
ok('左右 Shift 键位精确区分', main.includes('return code === stored;'));
ok('创背按键改为 KeyG，移除 KeyE',
  creative.includes("'KeyG'") && creative.includes("!== 'g'")
  && !creative.includes("'KeyE'") && !creative.includes("电脑按 E"));

console.log('=== B. core.js 右 Shift 捕获块运行时 ===');
const start = core.indexOf('  /* ClickGUI 开关改为右 Shift');
const end = core.indexOf('\n})();', start);
const block = start >= 0 && end > start ? core.slice(start, end) : '';
ok('抽取 core 按键捕获块', block.includes('function isRightShift(ev)')
  && block.includes("addEventListener('keydown'") && block.includes("addEventListener('keyup'"),
  block.length + ' chars');

const listeners = { keydown: [], keyup: [] };
const dispatched = [];
let activeElement = null;
const document = { get activeElement() { return activeElement; } };
const window = {
  addEventListener(type, fn) { if (listeners[type]) listeners[type].push(fn); },
  dispatchEvent(ev) { dispatched.push(ev); }
};
class CustomEvent {
  constructor(type, init) { this.type = type; this.detail = init && init.detail; }
}
const itStart = core.indexOf('  function inTypingTarget(el) {');
const itEnd = core.indexOf('\n  }\n', itStart) + 5;
const inTypingSrc = core.slice(itStart, itEnd);
ok('抽取 inTypingTarget', inTypingSrc.includes('function inTypingTarget(el)'));
vm.runInContext(inTypingSrc + '\n' + block, vm.createContext({ window, document, CustomEvent, console }));

function fire(type, props) {
  let prevented = false, stopped = false;
  const ev = Object.assign({
    repeat: false, isComposing: false, keyCode: 0,
    preventDefault() { prevented = true; },
    stopImmediatePropagation() { stopped = true; }
  }, props);
  for (const fn of listeners[type]) fn(ev);
  return { prevented, stopped };
}
function lastKey() {
  return dispatched.length ? dispatched[dispatched.length - 1].detail.key : '';
}

ok('右 Shift code=ShiftRight 触发面板开关并拦截',
  fire('keydown', { code: 'ShiftRight', key: 'Shift', location: 2 }).prevented === true
  && lastKey() === 'ShiftRight');
ok('右 Shift key=Shift/location=2 兼容触发',
  fire('keydown', { code: '', key: 'Shift', location: 2 }).prevented === true
  && lastKey() === 'ShiftRight');
ok('左 Shift 不触发面板开关',
  fire('keydown', { code: 'ShiftLeft', key: 'Shift', location: 1 }).prevented === false
  && lastKey() === 'ShiftRight');
ok('Tab 不再打开 ClickGUI（归还游戏比分表）',
  fire('keydown', { code: 'Tab', key: 'Tab' }).prevented === false
  && lastKey() === 'ShiftRight');
ok('Insert 不再打开 ClickGUI',
  fire('keydown', { code: 'Insert', key: 'Insert' }).prevented === false
  && lastKey() === 'ShiftRight');
activeElement = { tagName: 'INPUT', isContentEditable: false };
ok('输入框内右 Shift 不抢占',
  fire('keydown', { code: 'ShiftRight', key: 'Shift', location: 2 }).prevented === false
  && lastKey() === 'ShiftRight');
activeElement = null;
ok('右 Shift keyup 同样拦截，避免游戏 ShiftRight 状态残留',
  fire('keyup', { code: 'ShiftRight', key: 'Shift', location: 2 }).prevented === true
  && fire('keyup', { code: 'ShiftRight', key: 'Shift', location: 2 }).stopped === true);
ok('左 Shift keyup 不拦截（不影响游戏潜行）',
  fire('keyup', { code: 'ShiftLeft', key: 'Shift', location: 1 }).prevented === false);

console.log('=== C. keyMatches 左右 Shift 精确匹配 ===');
const ms = main.indexOf('  function keyMatches(key, code) {');
const me = main.indexOf('\n  function saveBinds()', ms);
const keyMatchesSrc = ms >= 0 && me > ms ? main.slice(ms, me) : '';
ok('抽取 keyMatches', keyMatchesSrc.includes('return code === stored;'));
const kmCtx = { normalizeCode: (k) => k };
vm.createContext(kmCtx);
vm.runInContext(keyMatchesSrc + '\nthis.keyMatches = keyMatches;', kmCtx);
ok('ShiftRight 绑定只匹配右 Shift', kmCtx.keyMatches('ShiftRight', 'ShiftRight') === true
  && kmCtx.keyMatches('ShiftRight', 'ShiftLeft') === false);
ok('ShiftLeft 绑定只匹配左 Shift', kmCtx.keyMatches('ShiftLeft', 'ShiftLeft') === true
  && kmCtx.keyMatches('ShiftLeft', 'ShiftRight') === false);

console.log('=== D. 构建产物取证 ===');
const USER = C.USER;
if (fs.existsSync(USER)) {
  const u = fs.readFileSync(USER, 'utf8');
  ok('用户脚本含右 Shift 面板键与 G 键创背',
    u.includes("hint.textContent = 'RShift'") && u.includes('ShiftRight')
    && u.includes("'KeyG'") && !u.includes("'KeyE'"));
} else {
  ok('用户脚本产物存在', false, 'missing ' + USER);
}

for (const v of C.VARIANTS) {
  const zipPath = C.asset(v);
  if (!fs.existsSync(zipPath)) { ok(v + ' 扩展包存在', false, 'missing ' + zipPath); continue; }
  const out = cp.execFileSync(process.env.PYTHON || 'python', ['-c',
    'import zipfile,sys,base64;z=zipfile.ZipFile(sys.argv[1]);' +
    'u=[n for n in z.namelist() if n.endswith("__bundle-ui.js")][0];' +
    'g=[n for n in z.namelist() if n.endswith("__bundle-game.js")][0];' +
    'print("UI|"+base64.b64encode(z.read(u)).decode());' +
    'print("GAME|"+base64.b64encode(z.read(g)).decode())',
    zipPath], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const lines = out.trim().split('\n');
  const uiJs = Buffer.from(lines[0].slice(3), 'base64').toString('utf8');
  const gameJs = Buffer.from(lines[1].slice(5), 'base64').toString('utf8');
  ok(v + ' __bundle-ui.js 用右 Shift 开面板',
    uiJs.includes('isRightShift') && uiJs.includes('ShiftRight')
    && !uiJs.includes('const isTab =') && !uiJs.includes("detail.key === 'Tab'"));
  ok(v + ' __bundle-game.js 用 G 键开创背',
    gameJs.includes("'KeyG'") && !gameJs.includes("'KeyE'"));
}

console.log('=== RESULT pass=' + pass + ' fail=' + fail + ' ===');
process.exit(fail ? 1 : 0);
