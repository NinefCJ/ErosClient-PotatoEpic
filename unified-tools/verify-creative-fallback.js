/* 创背 ContainerScreen 方案专项验证。
 * 直接加载 _newver/packed/ui.js 中真实的 ContainerScreen 类定义，
 * 在无 CreativeScreen 的游戏形态下验证 ErosCreativeScreen 继承复用
 * drawSlots/takeOutput/quickMove/key 与 slot.creative 无限取物语义；
 * 另测无 ContainerScreen 时的 Canvas 兜底路径。 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const C = require('./lib/config');

const ROOT = path.join(__dirname, '..');
const UI_SRC = path.join(ROOT, '..', '_newver', 'packed', 'ui.js');
let pass = 0;
let fail = 0;

function ok(name, cond, extra) {
  if (cond) { pass += 1; console.log('PASS ' + name); }
  else { fail += 1; console.log('FAIL ' + name + (extra ? ' | ' + extra : '')); }
}

console.log('=== A. 游戏源码证据与产物断言 ===');
const uiSrc = fs.readFileSync(UI_SRC, 'utf8');
const csStart = uiSrc.indexOf('class ContainerScreen');
const csEnd = uiSrc.indexOf('class CraftingScreen', csStart);
const containerSrc = uiSrc.slice(csStart, csEnd);

ok('真实 ContainerScreen 类定义可定位', csStart > 0 && csEnd > csStart
  && containerSrc.includes('e.creative||e.trash')
  && containerSrc.includes('takeOutput(t,e,s)')
  && containerSrc.includes('drawSlots(t)'));
ok('游戏样本无 CreativeScreen 类定义',
  !/class\s+CreativeScreen\b/.test(uiSrc)
  && !/class\s+CreativeScreen\b/.test(fs.readFileSync(path.join(ROOT, '..', '_newver', 'js', 'pack2.js'), 'utf8')));

const src = C.readSrc('modules/creative-inv.js');
ok('基于 ContainerScreen 的 ErosCreativeScreen 已实现',
  src.includes('class ErosCreativeScreen extends Base')
  && src.includes('getContainerCreativeClass')
  && src.includes('this.refreshCreativeItems()')
  && src.includes('this.addPlayerSlots(170, 242)'));
ok('复用 slot.creative / takeOutput / quickMove / key',
  src.includes('creative: true') && src.includes('output: true')
  && src.includes('this.takeOutput(ui, slot, true)')
  && src.includes('super.mouseDown(ui, x, y, button, shift)')
  && src.includes('return super.key(ui, e)'));
ok('保留 Canvas 兜底与三重打开顺序',
  src.includes("kind: 'native'") && src.includes("kind: 'eros-container'")
  && src.includes("kind: 'eros-canvas'")
  && src.includes('function CanvasErosCreativeScreen(g)'));

console.log('=== B. 真实 ContainerScreen 运行时闭环 ===');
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
  { id: 'building', name: '建筑方块' },
  { id: 'tools', name: '工具武器' },
  { id: 'food', name: '食物' },
  { id: 'redstone', name: '红石' }
];
function creativeTabItems(id) {
  if (id === 'tools') return itemKeys.filter((k) => /_(pickaxe|axe|sword|bow|arrow|shears)$/.test(k));
  if (id === 'food') return itemKeys.filter((k) => /^(apple|bread|cooked_|golden_)/.test(k));
  if (id === 'redstone') return itemKeys.filter((k) => /^redstone|^(piston|lever|tnt|dispenser)$/.test(k));
  return itemKeys.filter((k) => !/_(pickaxe|axe|sword|bow|arrow|shears)$|^(apple|bread|cooked_|golden_|redstone|piston|lever|tnt|dispenser)/.test(k));
}
function maxStack(id) { return id === 'diamond_sword' ? 1 : 64; }
function sameKind(a, b) { return Boolean(a && b && a.id === b.id); }
function enchLevel() { return 0; }
function bindingsFor(g, code) {
  return ({ Key1: ['hotbar.1'], Key3: ['hotbar.3'], KeyF: ['drop'], KeyQ: ['swapOffhand'] })[code] || [];
}
const Font = {
  draw(ctx, text, x, y) { ctx.fillText(String(text), x, y); },
  center(ctx, text, x, y) { ctx.fillText(String(text), x, y); },
  width() { return 40; }
};
const Sound = { init() {}, click() {} };

const drawn = [];
const textLog = [];
const ctx = {
  save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
  fillRect() {}, strokeRect() {}, drawImage() {},
  fillText(t) { textLog.push(String(t)); }
};
const gameObj = {
  state: 'play',
  player: {
    pos: [0, 64, 0],
    creative: false,
    inv: {
      sel: 0,
      slots: new Array(50).fill(null),
      add(stack) {
        const cap = maxStack(stack.id);
        for (let i = 0; i < 36; i += 1) {
          const s = this.slots[i];
          if (s && s.id === stack.id && s.count < cap) {
            const n = Math.min(stack.count, cap - s.count);
            s.count += n;
            stack.count -= n;
            if (!stack.count) return 0;
          }
        }
        for (let i = 0; i < 36; i += 1) {
          if (!this.slots[i]) {
            const n = Math.min(stack.count, cap);
            this.slots[i] = { id: stack.id, count: n, dmg: 0 };
            stack.count -= n;
            if (!stack.count) return 0;
          }
        }
        return stack.count;
      },
      changed() {}
    }
  },
  canvas: {},
  ui: {
    w: 960, h: 540, ctx, img: { slot: { width: 18, height: 18 } },
    mouse: { x: 0, y: 0, down: false, button: -1 },
    cursor: null,
    screen: null,
    dim() {},
    sprite() {},
    drawItem(stack, x, y) { if (stack) drawn.push({ id: stack.id, count: stack.count, x, y }); },
    tooltip() {},
    tipLines(s) { return [s.id]; },
    hideInput() {},
    close() { if (this.screen && this.screen.close) this.screen.close(); this.screen = null; }
  }
};

function deliver(side, type, event) {
  for (const item of listeners[side].slice()) {
    if (item.type !== type) continue;
    try { item.fn(event); } catch (e) { console.log('LISTENER_ERR ' + side + ': ' + e.message); }
  }
}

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
  ITEMS, CREATIVE_TABS, creativeTabItems, maxStack, sameKind, enchLevel, bindingsFor, Font, Sound,
  addEventListener(type, fn) { if (type === 'message' || type === 'keydown' || type === 'keyup') listeners.game.push({ type, fn }); },
  postMessage(data, target) {
    if (target !== GAME_ORIGIN) throw new Error('bad frame targetOrigin: ' + target);
    deliver('game', 'message', { origin: PARENT_ORIGIN, source: parentProxy, data });
  }
};

const realContainerCtx = vm.createContext({
  ITEMS, maxStack, sameKind, enchLevel, Font, Sound, bindingsFor, console, performance
});
vm.runInContext(containerSrc + '\nthis.ContainerScreen = ContainerScreen;', realContainerCtx);
frameWin.ContainerScreen = realContainerCtx.ContainerScreen;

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
    sandbox.sameKind = sameKind;
    sandbox.enchLevel = enchLevel;
    sandbox.bindingsFor = bindingsFor;
    sandbox.Font = Font;
    sandbox.Sound = Sound;
    sandbox.ContainerScreen = frameWin.ContainerScreen;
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
ok('游戏帧无 CreativeScreen 仍挂创背 API', Boolean(api) && api.mode === 'game'
  && typeof api.diag === 'function');

function pressG() {
  clock += 400;
  let prevented = false;
  deliver('game', 'keydown', {
    type: 'keydown', code: 'KeyG', key: 'g', repeat: false, isComposing: false,
    preventDefault() { prevented = true; }, stopPropagation() {}
  });
  return prevented;
}

ok('按 G 打开基于 ContainerScreen 的创造背包', pressG() === true
  && Boolean(gameObj.ui.screen && gameObj.ui.screen.__erosCreativeInv)
  && gameObj.ui.screen instanceof frameWin.ContainerScreen,
JSON.stringify(api.diag()));

const sc = gameObj.ui.screen;
ok('诊断区分 eros-container 与原生类状态', api.diag().creativeKind === 'eros-container'
  && api.diag().nativeCreativeScreen === false && api.diag().containerScreenReady === true
  && api.diag().itemCount === itemKeys.length);

const containerSlots = sc.slots.filter((s) => s.group === 'container');
const playerSlots = sc.slots.filter((s) => s.group === 'main' || s.group === 'hotbar');
ok('45 个创造槽具备 creative/output 标记', containerSlots.length === 45
  && containerSlots.every((s) => s.creative === true && s.output === true && typeof s.onTake === 'function'));
ok('36 个玩家槽由原生 addPlayerSlots 生成', playerSlots.length === 36, playerSlots.length);

sc.draw(gameObj.ui);
ok('复用原生 drawBase/drawSlots 管线', drawn.length > 0
  && sc.tabRects.length === CREATIVE_TABS.length
  && textLog.some((t) => t.includes('创造背包'))
  && textLog.some((t) => t.includes('Shift+左键填满背包')),
'drawn=' + drawn.length + ' tabs=' + sc.tabRects.length);

const firstSlot = containerSlots[0];
gameObj.ui.mouse.x = firstSlot.x + sc.x + 4;
gameObj.ui.mouse.y = firstSlot.y + sc.y + 4;
sc.mouseDown(gameObj.ui, gameObj.ui.mouse.x, gameObj.ui.mouse.y, 0, false);
ok('左键取满栈物品到 cursor（原生 takeOutput）',
  gameObj.ui.cursor && gameObj.ui.cursor.id === firstSlot.get().id
  && gameObj.ui.cursor.count === maxStack(firstSlot.get().id),
JSON.stringify(gameObj.ui.cursor));
gameObj.ui.cursor = null;

sc.mouseDown(gameObj.ui, gameObj.ui.mouse.x, gameObj.ui.mouse.y, 2, false);
ok('右键取 1 个物品', gameObj.ui.cursor && gameObj.ui.cursor.count === 1);
gameObj.ui.cursor = null;

sc.mouseDown(gameObj.ui, gameObj.ui.mouse.x, gameObj.ui.mouse.y, 0, true);
const filled = gameObj.player.inv.slots.filter(Boolean).length;
ok('Shift+左键经 takeOutput 填满玩家背包', filled > 10, 'filled=' + filled);

const secondSlot = containerSlots[1];
sc.key(gameObj.ui, { code: 'Key3', preventDefault() {} });
ok('数字键复用 ContainerScreen.key 的 slot.creative 分支',
  gameObj.player.inv.slots[2] && gameObj.player.inv.slots[2].id === firstSlot.get().id
  && gameObj.player.inv.slots[2].count === maxStack(firstSlot.get().id),
JSON.stringify(gameObj.player.inv.slots[2]));

const page0 = sc.page;
sc.wheel(gameObj.ui, { deltaY: 120 });
ok('滚轮翻页并重建创造槽', sc.page !== page0 && sc.slots.filter((s) => s.group === 'container').length > 0);
sc.wheel(gameObj.ui, { deltaY: -120 });
ok('反向滚轮回到首屏', sc.page === page0);

const tabRect = sc.tabRects[1];
sc.mouseDown(gameObj.ui, tabRect.x + 2, tabRect.y + 2, 0, false);
ok('点击分类标签切换物品列表', sc.tab === 1 && sc.page === 0);

ok('再按 G 关闭创造背包', pressG() === true && gameObj.ui.screen === null);
ok('再次按 G 可重复打开', pressG() === true && Boolean(gameObj.ui.screen && gameObj.ui.screen.__erosCreativeInv));

const opened = gameObj.ui.screen;
opened.key(gameObj.ui, { code: 'Escape', preventDefault() {} });
ok('按 Escape 关闭创造背包', gameObj.ui.screen === null && opened.closed === true);

pressG();
frameLocalGod.on = false;
parentGod.on = false;
timers.parent.slice().forEach((fn) => fn());
timers.game.slice().forEach((fn) => fn());
ok('GodMode 关闭自动收起创造背包', gameObj.ui.screen === null, JSON.stringify(api.diag()));

console.log('=== C. 无 ContainerScreen 的 Canvas 兜底 ===');
listeners.game.length = 0;
timers.game.length = 0;
delete frameWin.ContainerScreen;
const cSandbox = makeSandbox(frameWin, false);
delete cSandbox.ContainerScreen;
cSandbox.setInterval = () => 0;
cSandbox.getMod = () => frameLocalGod;
frameLocalGod.on = true;
vm.runInNewContext(src, cSandbox, { filename: 'CreativeInv-canvas.js' });
pressG();
const cDiag = frameWin.__erosclientCreativeInv.diag();
ok('无 ContainerScreen 时诊断回退到 Canvas 实现', cDiag.containerScreenReady === false
  && cDiag.creativeKind === 'eros-canvas'
  && Boolean(gameObj.ui.screen && gameObj.ui.screen.__erosCreativeInv), JSON.stringify(cDiag));

console.log('\n=== RESULT pass=' + pass + ' fail=' + fail + ' ===');
process.exit(fail ? 1 : 0);
