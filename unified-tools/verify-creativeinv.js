/* 创背（CreativeInv / 创造背包）专项验证。
 *   A. 段表与源码静态断言（用户脚本 / 扩展 ui+game 三路均包含）
 *   B. vm 双帧真实执行：父页开启 → postMessage config → 游戏帧打开 CreativeScreen
 *      → opened 回执 → 父页自动关闭开关 → 再次开启可重复打开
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
ok('游戏帧自承载 config 监听', src.includes("data.channel !== CHANNEL") && src.includes('setEnabled(data.enabled)'));
ok('父页帧路由走 ErosClientGames', src.includes('ErosClientGames.isGameFrame(frame)'));
ok('parentTargetOrigin 兼容同源与跨域', src.includes('function parentTargetOrigin()')
  && src.includes("}, parentTargetOrigin());"));
ok('原生创造背包直开与回执', src.includes('openDirect(g, new C(g))')
  && src.includes("type: 'opened'") && src.includes('setModuleOn(module, false)'));
ok('手机端 open 命令与公开入口', src.includes('function sendOpen()')
  && src.includes('function enableAndOpen()') && src.includes('window.__erosclientCreativeInv')
  && src.includes("if (data.type === 'open')") && src.includes('function openOnce()'));

const core = C.readSrc('ui/core.js');
const bootstrap = C.readSrc('_mobile-bootstrap.js');
const preamble = C.readSrc('_preamble.js');
const guard = C.readSrc('extension/erosclient-guard.js');
ok('手机端创背按钮 DOM 与状态门控', core.includes("'erosclient-creative-btn'")
  && core.includes('function syncCreativeBtn()') && core.includes('function fireCreative(ev)')
  && core.includes('window.__erosclientCreativeInv'));
ok('移动 bootstrap 触控样式覆盖创背按钮', bootstrap.includes('#erosclient-creative-btn'));
ok('全局名白名单收录 __erosclientCreativeInv',
  preamble.includes("'__erosclientCreativeInv'") && guard.includes("'__erosclientCreativeInv'"));

console.log('=== B. 双帧运行时闭环 ===');
const PARENT_ORIGIN = 'https://www.bilibili.com';
const GAME_ORIGIN = 'https://www.bilibilitoy.com';
const listeners = { parent: [], game: [] };
const registry = Object.create(null);
let parentMod = null;
let setModuleOnCalls = 0;

const parentWin = {
  location: { origin: PARENT_ORIGIN, hostname: 'www.bilibili.com', pathname: '/toy/potatoepic/' },
  parent: null,
  addEventListener(type, fn) { if (type === 'message') listeners.parent.push(fn); },
  postMessage() {}
};
parentWin.parent = parentWin;

const parentProxy = {
  location: { origin: PARENT_ORIGIN },
  postMessage(data, target) {
    if (target !== '*' && target !== PARENT_ORIGIN) throw new Error('bad parent targetOrigin: ' + target);
    deliver('parent', { origin: GAME_ORIGIN, source: frameWin, data });
  }
};
const frameWin = {
  location: { origin: GAME_ORIGIN, hostname: 'www.bilibilitoy.com', pathname: '/toy/potatoepic/' },
  parent: parentProxy,
  addEventListener(type, fn) { if (type === 'message') listeners.game.push(fn); },
  postMessage(data, target) {
    if (target !== GAME_ORIGIN) throw new Error('bad frame targetOrigin: ' + target);
    deliver('game', { origin: PARENT_ORIGIN, source: parentProxy, data });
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
  ui: { screen: null, hideInput() {} }
};
frameWin.game = gameObj;

function deliver(side, event) {
  for (const fn of listeners[side].slice()) {
    try { fn(event); } catch (e) { console.log('LISTENER_ERR ' + side + ': ' + e.message); }
  }
}

function makeSandbox(win, isParent) {
  const document = {
    documentElement: { getAttribute: () => null },
    querySelectorAll: () => (isParent ? [{ src: GAME_ORIGIN + '/toy/potatoepic/v128188/', contentWindow: frameWin }] : [])
  };
  const sandbox = {
    window: win,
    location: win.location,
    document,
    performance: { now: () => Date.now() },
    ErosClientGames: {
      FRAME_ORIGIN: GAME_ORIGIN,
      isGameFrameLocation: (loc) => loc && loc.origin === GAME_ORIGIN && String(loc.pathname || '').startsWith('/toy/potatoepic/'),
      isGameFrame: (f) => Boolean(f && f.contentWindow === frameWin)
    },
    Image: function Image() {},
    setInterval: () => 0,
    clearInterval: () => {},
    setTimeout: (fn) => { fn(); return 0; },
    clearTimeout: () => {},
    console,
    register(def) { registry[def.name] = def; if (def.name === 'CreativeInv') parentMod = def; },
    getMod(n) { return registry[n] || null; },
    setModuleOn(mod, on) { setModuleOnCalls++; mod.on = Boolean(on); }
  };
  sandbox.globalThis = sandbox;
  return sandbox;
}

vm.runInNewContext(src, makeSandbox(parentWin, true), { filename: 'CreativeInv-parent.js' });
vm.runInNewContext(src, makeSandbox(frameWin, false), { filename: 'CreativeInv-game.js' });

ok('父页注册 CreativeInv', Boolean(parentMod) && parentMod.cat === 'Player');
parentMod.on = true;
if (typeof parentMod.onEnable === 'function') parentMod.onEnable();
ok('开启后向游戏帧下发 config', listeners.game.length >= 1);
ok('游戏帧直接打开 CreativeScreen', gameObj.ui.screen instanceof CreativeScreen,
  'screen=' + (gameObj.ui.screen && gameObj.ui.screen.constructor.name));
ok('CreativeScreen.layout 已调用', Boolean(gameObj.ui.screen && gameObj.ui.screen.laidOut));
ok('opened 回执将模块自动关回 off', parentMod.on === false && setModuleOnCalls >= 1);

parentMod.on = true;
if (typeof parentMod.onEnable === 'function') parentMod.onEnable();
ok('关闭后可再次开启创背', gameObj.ui.screen instanceof CreativeScreen && parentMod.on === false);

const api = parentWin.__erosclientCreativeInv;
ok('手机端公开入口已挂载', Boolean(api) && typeof api.enableAndOpen === 'function'
  && typeof api.isOn === 'function' && typeof api.hasFrame === 'function');
ok('手机端 isOn 与游戏帧检测', api.isOn() === false && api.hasFrame() === true);
gameObj.ui.screen = null;
ok('手机端按钮一键呼出创背', api.enableAndOpen() === true
  && gameObj.ui.screen instanceof CreativeScreen && parentMod.on === false);
gameObj.ui.screen = null;
ok('手机端按钮可重复呼出', api.enableAndOpen() === true
  && gameObj.ui.screen instanceof CreativeScreen);

console.log('=== C. 构建产物取证 ===');
const USER = C.USER;
if (fs.existsSync(USER)) {
  const u = fs.readFileSync(USER, 'utf8');
  ok('用户脚本含完整创背实现', u.includes("name: 'CreativeInv'") && u.includes('openDirect(g, new C(g))'));
  ok('用户脚本含手机端创背按钮', u.includes('erosclient-creative-btn') && u.includes('function openOnce()'));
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
  ok(v + ' __bundle-ui.js 含手机端创背按钮', uiJs.includes('erosclient-creative-btn')
    && uiJs.includes('window.__erosclientCreativeInv'));
  ok(v + ' __bundle-game.js 具备游戏侧安装', gameJs.includes('openDirect(g, new C(g))')
    && gameJs.includes("data.module !== 'creativeinv'"));
}

console.log('=== RESULT pass=' + pass + ' fail=' + fail + ' ===');
process.exit(fail ? 1 : 0);
