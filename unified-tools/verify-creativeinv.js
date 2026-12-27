/* 创背（CreativeInv / 创造背包）专项验证。
 *   A. 段表与源码静态断言（用户脚本 / 扩展 ui+game 三路均包含）
 *   B. vm 双帧真实执行：GodMode 强绑定 → 电脑 G 键切换 → 手机按钮切换
 *      → ClickGUI 打开时屏蔽 → GodMode 关闭自动收起并禁用
 *   C. 已构建产物的扩展与用户脚本取证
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

const SEGS = C.SEGS;
const rel = 'modules/creative-inv.js';
const src = C.readSrc('modules/Player/CreativeInv.js');

console.log('=== A. 段表与源码 ===');
for (const list of ['userscript', 'ui', 'game']) {
  ok('段表 ' + list + ' 含创背', (SEGS[list] || []).includes(rel));
}
ok('原段路径仍可经兼容层切回', C.readSrc('modules/Player/CreativeInv.js').includes("__SXSEG='modules/Player/CreativeInv.js'"));
ok('extra-bundle 不再重复包含创背',
  !(SEGS.bundles['modules/extra-bundle.js'] || []).includes('modules/Player/CreativeInv.js'));
ok('注册 CreativeInv 模块', src.includes("name: 'CreativeInv'") && src.includes("module: 'creativeinv'"));
ok('不依赖 window.ErosClientGame', !/const\s+bridge\s*=\s*window\.ErosClientGame/.test(src)
  && !/bridge\.onConfig/.test(src));
ok('游戏帧自承载 config 监听', src.includes("data.channel !== CHANNEL") && src.includes('setEnabled(data.enabled, god, data.uiOpen)'));
ok('父页帧路由走 ErosClientGames', src.includes('ErosClientGames.isGameFrame(frame)'));
ok('parentTargetOrigin 兼容同源与跨域', src.includes('function parentTargetOrigin()')
  && src.includes("}, parentTargetOrigin());"));
ok('原生/自研创造背包直开与回执', src.includes('function openScreen(g)')
  && src.includes('openDirect(g, opened.screen)')
  && src.includes("type: 'opened'") && src.includes('syncConfig(true);'));
ok('强绑定 GodMode：config 下发 god/uiOpen 且禁用独立开启',
  src.includes('enabled: godOn') && src.includes('god: godOn')
  && src.includes('uiOpen: isUiOpen()') && src.includes('function isGodOn()')
  && src.includes('function syncMirror()') && src.includes('if (!isGodOn()) return false;')
  && src.includes('if (!isGodOn()) {'));
ok('电脑端 G 键监听（父页 + 游戏帧捕获，含 keyup 兜底）',
  src.includes('function onParentG(e)')
  && src.includes("window.addEventListener('keydown', onParentG, true)")
  && src.includes("window.addEventListener('keyup', onParentG, true)")
  && src.includes("window.addEventListener('keydown', onGameKey, true)")
  && src.includes("window.addEventListener('keyup', onGameKey, true)")
  && src.includes('function onGameKey(e)') && src.includes("'KeyG'")
  && src.includes('function toggleOnce()') && src.includes('if (!effectiveGod()) return;'));
ok('Windows Chrome 游戏帧无条件兜底监听', src.includes('function onFallbackG(e)')
  && src.includes("window.addEventListener('keydown', onFallbackG, true)")
  && src.includes("window.addEventListener('keyup', onFallbackG, true)"));
ok('同窗 GodMode 双来源与游戏自带输入框豁免',
  src.includes('function localGodOn()') && src.includes('function effectiveGod()')
  && src.includes('function isGameFrameHere()') && src.includes('mode: \'game\'')
  && src.includes('ae === g.ui.input') && src.includes('diag: () =>'));
ok('手机端 open 命令与公开入口', src.includes('function sendOpen()')
  && src.includes('function enableAndOpen()') && src.includes('window.__erosclientCreativeInv')
  && src.includes("if (data.type === 'open')") && src.includes('function openOnce()')
  && src.includes('isGodOn,'));

const core = C.readSrc('ui/core.js');
const bootstrap = C.readSrc('_mobile-bootstrap.js');
const preamble = C.readSrc('_preamble.js');
const guard = C.readSrc('extension/erosclient-guard.js');
ok('手机端创背按钮 DOM 与 GodMode 门控', core.includes("'erosclient-creative-btn'")
  && core.includes('function syncCreativeBtn()') && core.includes('function fireCreative(ev)')
  && core.includes("api.isGodOn") && core.includes("getMod('GodMode')")
  && core.includes('isMobile && on && hasFrame'));
ok('移动 bootstrap 触控样式覆盖创背按钮', bootstrap.includes('#erosclient-creative-btn'));
ok('全局名白名单收录 __erosclientCreativeInv',
  preamble.includes("'__erosclientCreativeInv'") && guard.includes("'__erosclientCreativeInv'"));

console.log('=== B. 双帧运行时闭环（GodMode 强绑定 + G 键 + 手机按钮） ===');
const PARENT_ORIGIN = 'https://www.bilibili.com';
const GAME_ORIGIN = 'https://www.bilibilitoy.com';
const listeners = { parent: [], game: [] };
const timers = { parent: [], game: [] };
const registry = Object.create(null);
let parentMod = null;
let godMod = { name: 'GodMode', on: false };
let frameLocalGod = { name: 'GodMode', on: false };
let frameDoc = null;
let clock = 1000;
let panelOpen = false;

const parentWin = {
  location: { origin: PARENT_ORIGIN, hostname: 'www.bilibili.com', pathname: '/toy/potatoepic/' },
  parent: null,
  addEventListener(type, fn) { if (type === 'message' || type === 'keydown' || type === 'keyup') listeners.parent.push({ type, fn }); },
  postMessage() {}
};
parentWin.parent = parentWin;

const parentProxy = {
  location: { origin: PARENT_ORIGIN },
  postMessage(data, target) {
    if (target !== '*' && target !== PARENT_ORIGIN) throw new Error('bad parent targetOrigin: ' + target);
    deliver('parent', 'message', { origin: GAME_ORIGIN, source: frameWin, data });
  }
};
const frameWin = {
  location: { origin: GAME_ORIGIN, hostname: 'www.bilibilitoy.com', pathname: '/toy/potatoepic/' },
  parent: parentProxy,
  addEventListener(type, fn) { if (type === 'message' || type === 'keydown' || type === 'keyup') listeners.game.push({ type, fn }); },
  postMessage(data, target) {
    if (target !== GAME_ORIGIN) throw new Error('bad frame targetOrigin: ' + target);
    deliver('game', 'message', { origin: PARENT_ORIGIN, source: parentProxy, data });
  }
};

class CreativeScreen {
  constructor(g) { this.g = g; this.laidOut = false; }
  layout() { this.laidOut = true; }
}
frameWin.CreativeScreen = CreativeScreen;

const gameObj = {
  state: 'play',
  player: { pos: [0, 64, 0] },
  canvas: {},
  ui: { screen: null, hideInput() {}, close() { this.screen = null; } }
};
frameWin.game = gameObj;

function deliver(side, type, event) {
  for (const item of listeners[side].slice()) {
    if (item.type !== type) continue;
    try { item.fn(event); } catch (e) { console.log('LISTENER_ERR ' + side + ': ' + e.message); }
  }
}

function makeSandbox(win, isParent) {
  const document = {
    activeElement: null,
    documentElement: {
      getAttribute: (a) => (a === 'data-erosclient-open' && panelOpen ? '1' : null),
      hasAttribute: (a) => a === 'data-erosclient-open' && panelOpen
    },
    querySelectorAll: () => (isParent ? [{ src: GAME_ORIGIN + '/toy/potatoepic/v128188/', contentWindow: frameWin }] : [])
  };
  if (!isParent) frameDoc = document;
  const sandbox = {
    window: win,
    location: win.location,
    document,
    performance: { now: () => clock },
    ErosClientGames: {
      FRAME_ORIGIN: GAME_ORIGIN,
      isGameFrameLocation: (loc) => loc && loc.origin === GAME_ORIGIN && String(loc.pathname || '').startsWith('/toy/potatoepic/'),
      isGameFrame: (f) => Boolean(f && f.contentWindow === frameWin)
    },
    Image: function Image() {},
    setInterval: (fn) => { timers[isParent ? 'parent' : 'game'].push(fn); return timers[isParent ? 'parent' : 'game'].length; },
    clearInterval: () => {},
    setTimeout: (fn) => { fn(); return 0; },
    clearTimeout: () => {},
    console,
    register(def) { registry[def.name] = def; if (def.name === 'CreativeInv') parentMod = def; },
    getMod(n) { return n === 'GodMode' ? (isParent ? godMod : frameLocalGod) : (registry[n] || null); },
    setModuleOn(mod, on) { mod.on = Boolean(on); }
  };
  sandbox.globalThis = sandbox;
  return sandbox;
}

vm.runInNewContext(src, makeSandbox(parentWin, true), { filename: 'CreativeInv-parent.js' });
vm.runInNewContext(src, makeSandbox(frameWin, false), { filename: 'CreativeInv-game.js' });

function parentTick() { for (const fn of timers.parent.slice()) fn(); }
function pressG() {
  clock += 400;
  let prevented = false;
  deliver('game', 'keydown', {
    type: 'keydown', code: 'KeyG', key: 'g', repeat: false, isComposing: false,
    preventDefault() { prevented = true; }, stopPropagation() {}
  });
  return prevented;
}

ok('父页注册 CreativeInv 且归属 Player', Boolean(parentMod) && parentMod.cat === 'Player');

/* 1. GodMode 关闭：不可独立开创背 */
godMod.on = false;
parentMod.on = true;
parentMod.onEnable();
parentTick();
ok('GodMode 关闭时 CreativeInv 被拉回 off', parentMod.on === false);
ok('GodMode 关闭时不自动弹出创造背包', !(gameObj.ui.screen instanceof CreativeScreen));
ok('GodMode 关闭时按 G 无效', pressG() === false && !(gameObj.ui.screen instanceof CreativeScreen));

/* 2. GodMode 开启：待命，由 G 键 / 手机按钮呼出 */
godMod.on = true;
parentTick();
ok('GodMode 开启时镜像模块自动跟随 on', parentMod.on === true);
ok('GodMode 开启仅下发待命状态不自动弹背包', !(gameObj.ui.screen instanceof CreativeScreen));
ok('电脑端按 G 打开原生创造背包', pressG() === true
  && gameObj.ui.screen instanceof CreativeScreen && gameObj.ui.screen.laidOut);
ok('电脑端再按 G 关闭创造背包', pressG() === true && gameObj.ui.screen === null);
ok('电脑端再按 G 可重复打开', pressG() === true && gameObj.ui.screen instanceof CreativeScreen);

/* 3. ClickGUI 打开时 keydown 不抢占；keyup 兜底可恢复 Chrome 吞掉 keydown 的情况 */
panelOpen = true;
parentTick();
ok('ClickGUI 打开时 G 键 keydown 不拦截也不切换', pressG() === false
  && gameObj.ui.screen instanceof CreativeScreen);
clock += 400;
let upPrevented = false;
deliver('game', 'keyup', {
  type: 'keyup', code: 'KeyG', key: 'g', repeat: false, isComposing: false,
  preventDefault() { upPrevented = true; }, stopPropagation() {}
});
ok('Chrome keydown 被吞时 keyup 兜底可切换背包', upPrevented === true && gameObj.ui.screen === null);
panelOpen = false;
parentTick();

/* 4. 手机端悬浮按钮公开入口（从背包关闭态开始） */
gameObj.ui.screen = null;
const api = parentWin.__erosclientCreativeInv;
ok('手机端公开入口已挂载且强绑定 GodMode', Boolean(api) && typeof api.enableAndOpen === 'function'
  && typeof api.isGodOn === 'function' && api.isGodOn() === true && api.hasFrame() === true);
ok('手机端点按钮打开创造背包', api.enableAndOpen() === true
  && gameObj.ui.screen instanceof CreativeScreen);
ok('手机端再点按钮关闭创造背包', api.enableAndOpen() === true && gameObj.ui.screen === null);
ok('手机端按钮可重复呼出', api.enableAndOpen() === true
  && gameObj.ui.screen instanceof CreativeScreen);

/* 5. GodMode 关闭：自动收起背包并禁用一切呼出入口 */
godMod.on = false;
parentTick();
ok('GodMode 关闭自动收起已打开的创造背包', gameObj.ui.screen === null);
ok('GodMode 关闭后镜像模块自动 off 且按钮入口失效',
  parentMod.on === false && api.enableAndOpen() === false && api.open() === false);
ok('GodMode 关闭后按 G 无效', pressG() === false && gameObj.ui.screen === null);

console.log('=== C. 同窗 userscript 形态与游戏输入框焦点 ===');
/* userscript 的 UI 链只在游戏 iframe 启动，没有父页 config 发送端；
 * 此时 GodMode 在同窗可见，G 键与手机按钮必须靠 localGodOn() 生效。 */
frameLocalGod.on = true;
gameObj.ui.input = { tagName: 'INPUT', isContentEditable: false };
frameDoc.activeElement = gameObj.ui.input;
gameObj.ui.screen = null;
ok('同窗 GodMode 且焦点在游戏自带输入框时按 G 可打开',
  pressG() === true && gameObj.ui.screen instanceof CreativeScreen);
const gameApi = frameWin.__erosclientCreativeInv;
ok('同窗游戏侧公开入口与诊断可用', Boolean(gameApi) && gameApi.mode === 'game'
  && typeof gameApi.diag === 'function' && gameApi.diag().god === true);
ok('同窗手机按钮入口可切换背包', gameApi.enableAndOpen() === true && gameObj.ui.screen === null);
frameDoc.activeElement = null;
frameLocalGod.on = false;

console.log('=== D. 构建产物取证 ===');
const USER = C.USER;
if (fs.existsSync(USER)) {
  const u = fs.readFileSync(USER, 'utf8');
  ok('用户脚本含完整创背实现', u.includes("name: 'CreativeInv'")
    && u.includes('openDirect(g, opened.screen)')
    && u.includes('class ErosCreativeScreen extends Base')
    && u.includes('function CanvasErosCreativeScreen(g)'));
  ok('用户脚本含手机端创背按钮', u.includes('erosclient-creative-btn') && u.includes('function openOnce()'));
  ok('用户脚本含 GodMode 强绑定与 G 键', u.includes('function onGameKey(e)')
    && u.includes('godBound') && u.includes('api.isGodOn')
    && u.includes('function localGodOn()') && u.includes('ae === g.ui.input')
    && u.includes('function onFallbackG(e)'));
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
  ok(v + ' __bundle-ui.js 注册创背', uiJs.includes("name: 'CreativeInv'") && uiJs.includes("channel: CHANNEL"));
  ok(v + ' __bundle-ui.js 含手机端创背按钮与 GodMode 门控', uiJs.includes('erosclient-creative-btn')
    && uiJs.includes('window.__erosclientCreativeInv') && uiJs.includes('api.isGodOn')
    && uiJs.includes("getMod('GodMode')"));
  ok(v + ' __bundle-game.js 具备游戏侧安装、自研屏幕与 G 键',
    gameJs.includes('openDirect(g, opened.screen)')
    && gameJs.includes('class ErosCreativeScreen extends Base')
    && gameJs.includes('function CanvasErosCreativeScreen(g)')
    && gameJs.includes("data.module !== 'creativeinv'") && gameJs.includes('function onGameKey(e)')
    && gameJs.includes('godBound') && gameJs.includes('function localGodOn()')
    && gameJs.includes('ae === g.ui.input') && gameJs.includes('function onFallbackG(e)'));
}

console.log('=== RESULT pass=' + pass + ' fail=' + fail + ' ===');
process.exit(fail ? 1 : 0);
