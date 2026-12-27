/* 创背自研屏幕专项验证：覆盖「游戏本体无 CreativeScreen 类」的真实场景。
 * 离线样本 _newver/js（pack1/pack2/potato/extras）仅保留 typeof CreativeScreen
 * 引用与 CREATIVE_TABS 注册残留，并无 CreativeScreen 类定义；此前验证脚本
 * 自行伪造了 frameWin.CreativeScreen，掩盖了该结构性缺陷。本脚本不提供该类，
 * 以真实 ITEMS / CREATIVE_TABS / UI 管线驱动 ErosCreativeScreen。 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const C = require('./lib/config');

const ROOT = path.join(__dirname, '..');
let pass = 0;
let fail = 0;

function ok(name, cond, extra) {
  if (cond) { pass += 1; console.log('PASS ' + name); }
  else { fail += 1; console.log('FAIL ' + name + (extra ? ' | ' + extra : '')); }
}

console.log('=== A. 游戏样本证据与源码断言 ===');
const pack1 = fs.readFileSync(path.join(ROOT, '..', '_newver', 'js', 'pack1.js'), 'utf8');
const pack2 = fs.readFileSync(path.join(ROOT, '..', '_newver', 'js', 'pack2.js'), 'utf8');
const potato = fs.readFileSync(path.join(ROOT, '..', '_newver', 'js', 'potato.js'), 'utf8');
ok('游戏样本无 CreativeScreen 类定义',
  !/class\s+CreativeScreen\b/.test(pack1 + pack2 + potato)
  && !/(?:window|self|globalThis)\.CreativeScreen\s*=/.test(pack1 + pack2 + potato));
ok('游戏样本存在 CREATIVE_TABS 与 UI.screen.draw 管线',
  pack1.includes('CREATIVE_TABS') && pack2.includes('this.screen&&this.screen.draw(this)')
  && potato.includes('typeof CreativeScreen&&t instanceof CreativeScreen'));

const src = C.readSrc('modules/creative-inv.js');
ok('自研 ErosCreativeScreen 已实现', src.includes('function ErosCreativeScreen(g)')
  && src.includes('this.__erosCreativeInv = true')
  && src.includes('function openScreen(g)') && src.includes('openDirect(g, opened.screen)'));
ok('无原生类时回退自研屏幕', src.includes("return { screen: new ErosCreativeScreen(g), kind: 'eros' };")
  && !src.includes('if (!g || !C ||'));
ok('诊断输出原生类与自研屏幕状态', src.includes('nativeCreativeScreen: Boolean(creativeClass())')
  && src.includes("sc.__erosCreativeInv ? 'eros' : 'native'"));

console.log('=== B. 无 CreativeScreen 运行时闭环 ===');
const GAME_ORIGIN = 'https://www.bilibilitoy.com';
const PARENT_ORIGIN = 'https://www.bilibili.com';
const listeners = { game: [], parent: [] };
const timers = { game: [], parent: [] };
let clock = 1000;
let frameLocalGod = { name: 'GodMode', on: false };
let parentGod = { name: 'GodMode', on: false };
let panelOpen = false;

const ITEMS = {};
const itemKeys = [
  'stone', 'dirt', 'oak_plank', 'oak_log', 'cobblestone', 'brick', 'glass', 'gold_ore',
  'diamond_pickaxe', 'iron_axe', 'diamond_sword', 'bow', 'arrow', 'shears',
  'apple', 'bread', 'cooked_beef', 'golden_apple',
  'redstone', 'redstone_torch', 'piston', 'lever', 'tnt', 'dispenser'
].concat(Array.from({ length: 70 }, (_, i) => 'block_type_' + i));
itemKeys.forEach((k) => { ITEMS[k] = { key: k, cn: k, block: true }; });

const CREATIVE_TABS = [
  { id: 'building', name: '建筑方块', icon: 'stone' },
  { id: 'tools', name: '工具武器', icon: 'diamond_pickaxe' },
  { id: 'food', name: '食物', icon: 'apple' },
  { id: 'redstone', name: '红石', icon: 'redstone' }
];
function creativeTabItems(id) {
  if (id === 'tools') return itemKeys.filter((k) => /_(pickaxe|axe|sword|bow|arrow|shears)$/.test(k));
  if (id === 'food') return itemKeys.filter((k) => /^(apple|bread|cooked_|golden_)/.test(k));
  if (id === 'redstone') return itemKeys.filter((k) => /^redstone|^(piston|lever|tnt|dispenser)$/.test(k));
  return itemKeys.filter((k) => !/_(pickaxe|axe|sword|bow|arrow|shears)$|^(apple|bread|cooked_|golden_|redstone|piston|lever|tnt|dispenser)/.test(k));
}
function maxStack(id) { return id === 'diamond_sword' ? 1 : 64; }

function makeCtx() {
  const calls = { items: [], text: [] };
  const ctx = {
    save() {}, restore() {},
    fillRect() {}, strokeRect() {},
    fillText(t) { calls.text.push(String(t)); },
    beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}
  };
  return { ctx, calls };
}

const drawn = [];
const { ctx, calls } = makeCtx();
const gameObj = {
  state: 'play',
  player: { pos: [0, 64, 0], inv: { sel: 0, slots: new Array(50).fill(null), changed() {} } },
  canvas: {},
  ui: {
    w: 960, h: 540, ctx, img: { slot: { width: 18, height: 18 } },
    screen: null,
    sprite() {},
    drawItem(stack, x, y) { drawn.push({ id: stack.id, count: stack.count, x, y }); },
    hideInput() {},
    close() { if (this.screen && this.screen.close) this.screen.close(); this.screen = null; }
  }
};

const parentWin = {
  location: { origin: PARENT_ORIGIN, hostname: 'www.bilibili.com', pathname: '/toy/potatoepic/' },
  addEventListener(type, fn) { if (type === 'message' || type === 'keydown' || type === 'keyup') listeners.parent.push({ type, fn }); },
  postMessage() {}
};
parentWin.parent = parentWin;

const parentProxy = {
  location: { origin: PARENT_ORIGIN },
  postMessage(data, target) { deliver('parent', 'message', { origin: GAME_ORIGIN, source: frameWin, data }); }
};
const frameWin = {
  location: { origin: GAME_ORIGIN, hostname: 'www.bilibilitoy.com', pathname: '/toy/potatoepic/' },
  parent: parentProxy,
  game: gameObj,
  ITEMS, CREATIVE_TABS, creativeTabItems, maxStack,
  addEventListener(type, fn) { if (type === 'message' || type === 'keydown' || type === 'keyup') listeners.game.push({ type, fn }); },
  postMessage(data, target) {
    if (target !== GAME_ORIGIN) throw new Error('bad frame targetOrigin: ' + target);
    deliver('game', 'message', { origin: PARENT_ORIGIN, source: parentProxy, data });
  }
};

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
  const sandbox = {
    window: win, location: win.location, document,
    performance: { now: () => clock },
    ErosClientGames: {
      FRAME_ORIGIN: GAME_ORIGIN,
      isGameFrameLocation: (loc) => Boolean(loc && loc.origin === GAME_ORIGIN && String(loc.pathname || '').startsWith('/toy/potatoepic/')),
      isGameFrame: (f) => Boolean(f && f.contentWindow === frameWin)
    },
    Image: function Image() {},
    setInterval: (fn) => { timers[isParent ? 'parent' : 'game'].push(fn); return timers[isParent ? 'parent' : 'game'].length; },
    clearInterval: () => {},
    setTimeout: (fn) => { fn(); return 0; },
    clearTimeout: () => {},
    console,
    register() {},
    getMod(n) { return n === 'GodMode' ? (isParent ? parentGod : frameLocalGod) : null; },
    setModuleOn(mod, on) { mod.on = Boolean(on); }
  };
  if (!isParent) {
    sandbox.ITEMS = ITEMS;
    sandbox.CREATIVE_TABS = CREATIVE_TABS;
    sandbox.creativeTabItems = creativeTabItems;
    sandbox.maxStack = maxStack;
  }
  sandbox.globalThis = sandbox;
  return sandbox;
}

vm.runInNewContext(src, makeSandbox(parentWin, true), { filename: 'CreativeInv-parent.js' });
vm.runInNewContext(src, makeSandbox(frameWin, false), { filename: 'CreativeInv-game.js' });

frameLocalGod.on = true;
parentGod.on = true;
timers.parent.slice().forEach((fn) => fn());
timers.game.slice().forEach((fn) => fn());

const api = frameWin.__erosclientCreativeInv;
ok('游戏帧无原生 CreativeScreen 仍挂创背 API', Boolean(api) && api.mode === 'game'
  && typeof api.diag === 'function');

function pressG() {
  clock += 400;
  let prevented = false;
  const ev = {
    type: 'keydown', code: 'KeyG', key: 'g', repeat: false, isComposing: false,
    preventDefault() { prevented = true; }, stopPropagation() {}
  };
  deliver('game', 'keydown', ev);
  return prevented;
}

ok('GodMode 开启后按 G 打开自研创造背包', pressG() === true
  && Boolean(gameObj.ui.screen && gameObj.ui.screen.__erosCreativeInv),
  JSON.stringify(api.diag()));

const sc = gameObj.ui.screen;
ok('自研屏幕识别为自研类型且诊断正确', api.diag().creativeKind === 'eros'
  && api.diag().nativeCreativeScreen === false && api.diag().itemCount === itemKeys.length);

sc.draw(gameObj.ui);
ok('绘制走原生 UI.ctx 管线且物品槽已记录', sc.slotRects.length > 0
  && sc.tabRects.length === CREATIVE_TABS.length && drawn.length > 0,
  'slots=' + sc.slotRects.length + ' tabs=' + sc.tabRects.length + ' drawn=' + drawn.length);
ok('标题与操作提示已绘制', calls.text.some((t) => t.includes('创造背包'))
  && calls.text.some((t) => t.includes('滚轮翻页')));

const firstSlot = sc.slotRects[0];
sc.mouseDown(gameObj.ui, firstSlot.x + 2, firstSlot.y + 2, 0);
ok('左键点击物品写入手持槽（64 个）',
  gameObj.player.inv.slots[0] && gameObj.player.inv.slots[0].id === firstSlot.id
  && gameObj.player.inv.slots[0].count === maxStack(firstSlot.id),
  JSON.stringify(gameObj.player.inv.slots[0]));

const secondSlot = sc.slotRects[1];
sc.mouseDown(gameObj.ui, secondSlot.x + 2, secondSlot.y + 2, 2);
ok('右键点击另一物品只给 1 个', gameObj.player.inv.slots[0]
  && gameObj.player.inv.slots[0].id === secondSlot.id
  && gameObj.player.inv.slots[0].count === 1,
JSON.stringify(gameObj.player.inv.slots[0]));

const page0 = sc.page;
sc.wheel(gameObj.ui, { deltaY: 120 });
ok('滚轮翻页', sc.page !== page0, 'page=' + sc.page);
sc.wheel(gameObj.ui, { deltaY: -120 });
ok('反向滚轮回到首屏', sc.page === page0);

const prevTab = sc.tab;
const tabRect = sc.tabRects[1];
sc.mouseDown(gameObj.ui, tabRect.x + 2, tabRect.y + 2, 0);
ok('点击分类标签切换物品列表', sc.tab === 1 && sc.tab !== prevTab && sc.page === 0);

sc.mouseDown(gameObj.ui, sc.hotbarRects[3].x + 2, sc.hotbarRects[3].y + 2, 0);
ok('点击热键栏切换选中槽', gameObj.player.inv.sel === 3);

ok('再按 G 关闭自研创造背包', pressG() === true && gameObj.ui.screen === null);

ok('再次按 G 可重复打开', pressG() === true && Boolean(gameObj.ui.screen && gameObj.ui.screen.__erosCreativeInv));

const opened = gameObj.ui.screen;
opened.key(gameObj.ui, { code: 'Escape', preventDefault() {} });
ok('按 Escape 关闭创造背包', gameObj.ui.screen === null && opened.closed === true);

pressG();
frameLocalGod.on = false;
parentGod.on = false;
timers.parent.slice().forEach((fn) => fn());
timers.game.slice().forEach((fn) => fn());
ok('GodMode 关闭自动收起自研背包', gameObj.ui.screen === null, JSON.stringify(api.diag()));

console.log('\n=== RESULT pass=' + pass + ' fail=' + fail + ' ===');
process.exit(fail ? 1 : 0);
