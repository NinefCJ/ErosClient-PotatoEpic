;window.__SXSEG='modules/Player/CreativeInv.js';

try{
(() => {
  'use strict';

  const CHANNEL = 'erosclient-player';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const PARENT_ORIGIN = 'https://www.bilibili.com';
  const HEARTBEAT_MS = 500;

  function parentTargetOrigin() {
    if (window.parent === window) return '*';
    try {
      const o = window.parent.location && window.parent.location.origin;
      if (o) return o;
    } catch (_) {

    }

    return PARENT_ORIGIN;
  }

  /* 同窗直接读 GodMode 状态，不依赖 postMessage config。
   * userscript 的 UI 链只在游戏 iframe 启动（_shell-mid 顶层 return），
   * 此时父页 config 发送端根本不存在；游戏帧必须能本地判定 GodMode，
   * 否则 godBound 永远为 false，G 键与手机按钮都失效。 */
  function localGodOn() {
    try {
      if (typeof getMod === 'function') {
        const m = getMod('GodMode');
        if (m && typeof m.on === 'boolean') return Boolean(m.on);
      }
    } catch (_) {}
    try {
      if (typeof window.__erosclientGod === 'function') {
        const d = window.__erosclientGod();
        if (d && typeof d.on === 'boolean') return Boolean(d.on);
      }
    } catch (_) {}
    return false;
  }

  function isGameFrameHere() {
    try {
      if (typeof ErosClientGames !== 'undefined' && ErosClientGames.isGameFrameLocation) {
        return ErosClientGames.isGameFrameLocation(location);
      }
    } catch (_) {}
    return location.hostname === 'www.bilibilitoy.com' && location.pathname.startsWith('/toy/potatoepic/');
  }

  if (isGameFrameHere()) {
    bootGame();
    return;
  }

  let lastSentKey = '';
  let lastSentAt = 0;
  let lastParentKey = 0;

  /* 创背强绑定 GodMode：GodMode 是唯一总开关，
   * CreativeInv 模块仅作为面板镜像显示，不能独立开启。 */
  function isGodOn() {
    try {
      const god = getMod('GodMode');
      if (god && typeof god.on === 'boolean') return Boolean(god.on);
    } catch (_) {}
    return localGodOn();
  }

  function isUiOpen() {
    try {
      return document.documentElement.hasAttribute('data-erosclient-open');
    } catch {
      return false;
    }
  }

  function isTyping() {
    try {
      const ae = document.activeElement;
      return Boolean(ae && (/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName || '') || ae.isContentEditable));
    } catch {
      return false;
    }
  }

  function syncMirror() {
    const inv = getMod('CreativeInv');
    if (!inv || typeof setModuleOn !== 'function') return;
    if (isGodOn()) {
      if (!inv.on) setModuleOn(inv, true);
    } else if (inv.on) {
      setModuleOn(inv, false);
    }
  }

  function findGameFrame() {
    if (typeof ErosClientGames !== 'undefined' && ErosClientGames.isGameFrameLocation(location)) {
      return { contentWindow: window };
    }

    for (const frame of document.querySelectorAll('iframe')) {
      const hit = typeof ErosClientGames !== 'undefined'
        ? ErosClientGames.isGameFrame(frame)
        : String(frame.src || '').startsWith(`${GAME_ORIGIN}/toy/potatoepic/`);

      if (hit) {
        return frame;
      }
    }

    return null;
  }

  function syncConfig(force = false) {
    const godOn = isGodOn();
    const now = performance.now();
    const config = {
      channel: CHANNEL,
      type: 'config',
      module: 'creativeinv',
      enabled: godOn,
      god: godOn,
      uiOpen: isUiOpen()
    };
    const key = JSON.stringify(config);

    if (!force && key === lastSentKey && now - lastSentAt < HEARTBEAT_MS) {
      return;
    }

    const frame = findGameFrame();

    if (!frame?.contentWindow) {
      return;
    }

    frame.contentWindow.postMessage(config, frame.contentWindow === window ? '*' : GAME_ORIGIN);
    lastSentKey = key;
    lastSentAt = now;
  }

  register({
    game: 'potatoepic',
    name: 'CreativeInv',
    desc: '绑定 GodMode：开启上帝模式后，电脑按 G、手机点「创背」按钮即可打开/关闭创造背包。',
    cat: 'Player',
    nm: { l: 'creativeinv', ls: 'creative inv', n: 'CreativeInv', ns: 'Creative Inv' },
    disp: '',
    settings: [],
    onRender: () => { syncMirror(); syncConfig(); },
    onEnable() {
      if (!isGodOn()) {
        if (typeof setModuleOn === 'function') setModuleOn(this, false);
        return;
      }
      lastSentKey = '';
      lastSentAt = 0;
      syncConfig(true);
    }
  });

  setInterval(() => { syncMirror(); syncConfig(); }, 250);

  /* 手机端悬浮按钮与电脑端 G 键的统一入口：仅 GodMode 开启时生效，
   * 发送一次性 open 命令，由游戏帧做打开/关闭切换。 */
  function sendOpen() {
    if (!isGodOn()) return false;
    const frame = findGameFrame();

    if (!frame?.contentWindow) {
      return false;
    }

    frame.contentWindow.postMessage({
      channel: CHANNEL,
      type: 'open',
      module: 'creativeinv'
    }, frame.contentWindow === window ? '*' : GAME_ORIGIN);
    return true;
  }

  function enableAndOpen() {
    if (!isGodOn()) return false;
    return sendOpen();
  }

  window.__erosclientCreativeInv = {
    mode: 'parent',
    open: sendOpen,
    enableAndOpen,
    hasFrame: () => Boolean(findGameFrame()),
    isOn: () => isGodOn(),
    isGodOn,
    isUiOpen,
    diag: () => ({
      mode: 'parent', god: isGodOn(), localGod: localGodOn(),
      uiOpen: isUiOpen(), hasFrame: Boolean(findGameFrame())
    })
  };

  /* 电脑端 G 键：焦点在父页文档时直接发 open 命令；焦点在游戏 iframe 内时
   * 由游戏帧自己的 keydown 监听接手（iframe 内的按键不会冒泡到父页）。
   * Windows Chrome 下 keydown 偶发被吞或 data-erosclient-open 状态滞后，
   * 因此补 keyup 兜底，并允许 G 键先关面板再发一次 open。 */
  function onParentG(e) {
    if (!isGodOn()) return;
    if (e.repeat || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
    if ((e.code || '') !== 'KeyG' && String(e.key || '').toLowerCase() !== 'g') return;
    if (isTyping()) return;

    if (isUiOpen() && e.type === 'keydown') {
      try {
        if (typeof CustomEvent === 'function') {
          document.dispatchEvent(new CustomEvent('erosclient:key', { detail: { key: 'Escape' } }));
        }
      } catch (_) {}
    }

    try { e.preventDefault(); e.stopPropagation(); } catch (_) {}
    const now = performance.now();
    if (now - lastParentKey < 350) return;
    lastParentKey = now;
    sendOpen();
  }
  window.addEventListener('keydown', onParentG, true);
  window.addEventListener('keyup', onParentG, true);

  window.addEventListener('message', (event) => {
    if (event.origin !== GAME_ORIGIN && event.origin !== location.origin) {
      return;
    }

    const data = event.data;

    if (
      !data ||
      data.channel !== CHANNEL ||
      (data.type !== 'opened' && data.type !== 'closed') ||
      data.module !== 'creativeinv'
    ) {
      return;
    }

    const frame = findGameFrame();

    if (frame && event.source !== frame.contentWindow) {
      return;
    }

    /* 强绑定下 GodMode 仍是总开关，背包打开/关闭不收起 GodMode 与镜像模块，
     * 保证 G 键和手机端「创背」按钮可持续使用。 */
    syncConfig(true);
  });

  /* 自承载消息通道：扩展 content_scripts 的游戏帧没有 window.ErosClientGame，
   * 用户脚本则有 potato-game-bridge。两种形态都直接监听 postMessage 配置，
   * 避免等待 5s 桥超时后静默失效。 */
  function bootGame() {
    installGame();
  }

  function installGame() {
    let enabled = false;
    let opening = false;
    let done = false;
    let autoOpened = false;
    let retryTimer = 0;
    let dropHookedGame = null;
    let renderHookedGame = null;
    let xzeCreativeInstalled = false;
    let xzeCreativeKeys = [];
    let xzeIconIds = new Set();
    let xzeIconHooked = false;
    let godBound = false;
    let uiOpen = false;
    let lastGameKey = 0;
    let lastOpenError = '';
    let lastCreativeKind = '';
    const xzeIconCache = new Map();
    let blankItemIcon = null;
    const BLANK_ICON = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';

    function game() {
      try {
        return window.game || null;
      } catch {
        return null;
      }
    }

    function creativeClass() {
      try {
        if (typeof window.CreativeScreen === 'function') {
          return window.CreativeScreen;
        }

        return typeof CreativeScreen === 'function' ? CreativeScreen : null;
      } catch {
        return null;
      }
    }

    /* 当前游戏版本（含 v128188 离线样本）只保留了对 CreativeScreen 的
     * typeof 引用与 CREATIVE_TABS 物品注册残留，并没有定义 CreativeScreen 类；
     * 原版 Game.prototype.setMode 在 POTATO 枪战页还会把 creative 强制打回
     * survival，UI.prototype.open 也会把 CreativeScreen 降级为普通背包。
     * 因此当原生 CreativeScreen 不存在时，挂载自实现的创造背包 Screen，
     * 直接接入游戏 UI 的 screen.draw/screen.mouseDown/screen.wheel 管线。 */
    function CanvasErosCreativeScreen(g) {
      this.game = g;
      this.__erosCreativeInv = true;
      this.gw = 468;
      this.gh = 316;
      this.cols = 9;
      this.rows = 5;
      this.perPage = this.cols * this.rows;
      this.page = 0;
      this.tab = 0;
      this.tabRects = [];
      this.slotRects = [];
      this.hotbarRects = [];
      this.closeRect = null;
      this.items = [];
      this.closed = false;
      this.tabs = buildCreativeTabs();
      this.refreshItems();
    }

    function safeItems() {
      try {
        return (typeof ITEMS !== 'undefined' && ITEMS && typeof ITEMS === 'object') ? ITEMS : null;
      } catch {
        return null;
      }
    }

    function buildCreativeTabs() {
      const items = safeItems();
      const all = items ? Object.keys(items).filter((id) => Boolean(items[id])) : [];

      try {
        if (typeof CREATIVE_TABS !== 'undefined' && Array.isArray(CREATIVE_TABS) && CREATIVE_TABS.length) {
          const tabs = CREATIVE_TABS.map((t) => ({
            id: t && t.id,
            name: (t && t.name) || String(t && t.id || 'Tab'),
            ids: (typeof creativeTabItems === 'function' && t && t.id)
              ? Array.from(creativeTabItems(t.id) || [])
              : []
          })).filter((t) => t.ids.length);

          if (tabs.length) return tabs;
        }
      } catch {

      }

      const groups = [
        { id: 'building', name: '方块', match: /_(block|plank|log|stone|dirt|sand|brick|wool|slab|stairs|glass|ore)$/ },
        { id: 'tools', name: '工具', match: /_(pickaxe|axe|shovel|hoe|sword|bow|arrow|shears|rod)$/ },
        { id: 'food', name: '食物', match: /^(apple|bread|cooked_|raw_|golden_|melon|carrot|potato|beef|chicken|pork|fish)/ },
        { id: 'redstone', name: '红石', match: /redstone|repeater|comparator|piston|lever|button|torch|tnt|dispenser/ },
        { id: 'other', name: '全部', match: null }
      ];

      return groups.map((g) => ({
        id: g.id,
        name: g.name,
        ids: g.match ? all.filter((id) => {
          try { return g.match.test(String(items[id].key || id)); } catch { return false; }
        }) : all
      })).filter((t) => t.ids.length);
    }

    function maxStackSafe(id) {
      try {
        if (typeof maxStack === 'function') {
          const n = Number(maxStack(id));
          if (Number.isFinite(n) && n > 0) return Math.min(64, Math.floor(n));
        }
      } catch {

      }

      return 64;
    }

    CanvasErosCreativeScreen.prototype.refreshItems = function () {
      const items = safeItems();
      const tab = this.tabs[this.tab];
      const ids = tab ? tab.ids : (items ? Object.keys(items) : []);
      this.items = ids.filter((id) => Boolean(items && items[id]));
      const pages = Math.max(1, Math.ceil(this.items.length / this.perPage));

      if (this.page >= pages) this.page = pages - 1;
    };

    CanvasErosCreativeScreen.prototype.layout = function () {
      const ui = this.game && this.game.ui;

      if (!ui) return;
      this.x = Math.floor((ui.w - this.gw) / 2);
      this.y = Math.floor((ui.h - this.gh) / 2);
    };

    CanvasErosCreativeScreen.prototype.draw = function (ui) {
      const c = ui && ui.ctx;

      if (!c) return;
      const x = this.x || 0;
      const y = this.y || 0;

      this.tabRects = [];
      this.slotRects = [];
      this.hotbarRects = [];

      c.save();
      c.fillStyle = 'rgba(16, 19, 28, 0.94)';
      c.fillRect(x, y, this.gw, this.gh);
      c.strokeStyle = '#6ea8ff';
      c.lineWidth = 2;
      c.strokeRect(x + 1, y + 1, this.gw - 2, this.gh - 2);

      c.fillStyle = '#e8f0ff';
      c.font = 'bold 12px "Microsoft YaHei", "PingFang SC", sans-serif';
      c.textBaseline = 'middle';
      c.fillText('创造背包 · ErosClient', x + 10, y + 14);

      this.closeRect = { x: x + this.gw - 24, y: y + 4, w: 20, h: 18 };
      c.fillStyle = 'rgba(190, 60, 60, 0.75)';
      c.fillRect(this.closeRect.x, this.closeRect.y, this.closeRect.w, this.closeRect.h);
      c.fillStyle = '#ffffff';
      c.fillText('×', this.closeRect.x + 6, this.closeRect.y + 9);

      let tx = x + 8;

      for (let i = 0; i < this.tabs.length; i += 1) {
        const t = this.tabs[i];
        const w = Math.max(38, t.name.length * 12 + 14);

        if (tx + w > x + this.gw - 28) break;
        const r = { x: tx, y: y + 26, w, h: 18, tab: i };

        this.tabRects.push(r);
        c.fillStyle = i === this.tab ? '#3b74d6' : 'rgba(255,255,255,0.10)';
        c.fillRect(r.x, r.y, r.w, r.h);
        c.strokeStyle = i === this.tab ? '#8fc0ff' : 'rgba(255,255,255,0.18)';
        c.lineWidth = 1;
        c.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
        c.fillStyle = '#f4f7ff';
        c.fillText(t.name, r.x + 7, r.y + 9);
        tx += w + 4;
      }

      const gx = x + 9;
      const gy = y + 52;
      const cell = 18;
      const gap = 2;
      const start = this.page * this.perPage;
      const pageItems = this.items.slice(start, start + this.perPage);

      for (let i = 0; i < this.perPage; i += 1) {
        const col = i % this.cols;
        const row = Math.floor(i / this.cols);
        const px = gx + col * (cell + gap);
        const py = gy + row * (cell + gap);

        if (ui.img && ui.img.slot && typeof ui.sprite === 'function') ui.sprite('slot', px, py);
        else {
          c.fillStyle = 'rgba(255,255,255,0.08)';
          c.fillRect(px, py, cell, cell);
          c.strokeStyle = 'rgba(255,255,255,0.22)';
          c.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
        }

        const id = pageItems[i];

        if (id) {
          this.slotRects.push({ x: px, y: py, w: cell, h: cell, id });
          try { ui.drawItem({ id, count: 1, dmg: 0 }, px + 1, py + 1); } catch (_) {}
        }
      }

      const hy = y + this.gh - 40;

      for (let i = 0; i < 9; i += 1) {
        const px = gx + i * (cell + gap);
        const py = hy;

        if (ui.img && ui.img.slot && typeof ui.sprite === 'function') ui.sprite('slot', px, py);
        else {
          c.fillStyle = 'rgba(255,255,255,0.08)';
          c.fillRect(px, py, cell, cell);
          c.strokeStyle = 'rgba(255,255,255,0.22)';
          c.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
        }

        this.hotbarRects.push({ x: px, y: py, w: cell, h: cell, idx: i });
        const stack = this.game.player && this.game.player.inv && this.game.player.inv.slots[i];

        if (stack) {
          try { ui.drawItem(stack, px + 1, py + 1); } catch (_) {}
        }
      }

      const pages = Math.max(1, Math.ceil(this.items.length / this.perPage));

      c.fillStyle = '#aebbd4';
      c.font = '11px "Microsoft YaHei", "PingFang SC", sans-serif';
      c.fillText('左键 +' + '64 / 右键 +1 · 滚轮翻页 · G 或 Esc 关闭 · 第 '
        + (this.page + 1) + '/' + pages + ' 页 · 共 ' + this.items.length + ' 件',
      gx, y + this.gh - 11);
      c.restore();
    };

    CanvasErosCreativeScreen.prototype.hit = function (rects, x, y) {
      for (let i = 0; i < rects.length; i += 1) {
        const r = rects[i];

        if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return r;
      }

      return null;
    };

    CanvasErosCreativeScreen.prototype.give = function (id, count) {
      const inv = this.game && this.game.player && this.game.player.inv;

      if (!inv || !Array.isArray(inv.slots) || !safeItems()[id]) return false;
      const n = Math.max(1, Math.min(maxStackSafe(id), Number(count) || 1));
      const sel = Math.max(0, Math.min(8, Number(inv.sel) || 0));
      const cur = inv.slots[sel];

      if (cur && cur.id === id && typeof cur.count === 'number') {
        cur.count = Math.min(maxStackSafe(id), cur.count + n);
      } else {
        inv.slots[sel] = { id, count: n, dmg: 0 };
      }

      try { if (typeof inv.changed === 'function') inv.changed(); } catch (_) {}
      return true;
    };

    CanvasErosCreativeScreen.prototype.mouseDown = function (ui, x, y, button) {
      if (this.closeRect && this.hit([this.closeRect], x, y)) {
        try { this.game.ui.close(); } catch (_) {}
        return;
      }

      const tab = this.hit(this.tabRects, x, y);

      if (tab) {
        this.tab = tab.tab;
        this.page = 0;
        this.refreshItems();
        return;
      }

      const slot = this.hit(this.slotRects, x, y);

      if (slot) {
        this.give(slot.id, button === 2 ? 1 : maxStackSafe(slot.id));
        return;
      }

      const hotbar = this.hit(this.hotbarRects, x, y);

      if (hotbar && this.game.player && this.game.player.inv) {
        this.game.player.inv.sel = hotbar.idx;
      }
    };

    CanvasErosCreativeScreen.prototype.wheel = function (ui, e) {
      const pages = Math.max(1, Math.ceil(this.items.length / this.perPage));

      if (pages <= 1) return;
      const dir = e && e.deltaY > 0 ? 1 : -1;

      this.page = (this.page + dir + pages) % pages;
    };

    CanvasErosCreativeScreen.prototype.key = function (ui, e) {
      if (e && (e.code === 'Escape' || e.code === 'KeyG')) {
        try { e.preventDefault(); } catch (_) {}
        try { this.game.ui.close(); } catch (_) {}
      }
    };

    CanvasErosCreativeScreen.prototype.close = function () {
      this.closed = true;
    };

    function hitRects(rects, x, y) {
      for (let i = 0; i < rects.length; i += 1) {
        const r = rects[i];

        if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return r;
      }

      return null;
    }

    /* 基于游戏原生 ContainerScreen 的创造背包：直接复用 drawSlots / clickSlot /
     * takeOutput / quickMove / key 与 slot.creative 的「无限取物」语义，
     * 只补分类标签、翻页、关闭按钮与每页物品槽。ContainerScreen 不可用时
     * 退回上面的 CanvasErosCreativeScreen。 */
    let ContainerCreativeClass = null;
    function getContainerCreativeClass() {
      if (ContainerCreativeClass) return ContainerCreativeClass;
      const Base = (typeof ContainerScreen === 'function') ? ContainerScreen : null;

      if (!Base) return null;

      ContainerCreativeClass = class ErosCreativeScreen extends Base {
        constructor(g) {
          super(g, 'inventory', 468, 316, '创造背包');
          this.__erosCreativeInv = true;
          this.cols = 9;
          this.rows = 5;
          this.perPage = this.cols * this.rows;
          this.page = 0;
          this.tab = 0;
          this.tabRects = [];
          this.closeRect = null;
          this.items = [];
          this.closed = false;
          this.tabs = buildCreativeTabs();
          this.refreshCreativeItems();
          this.addPlayerSlots(170, 242);
        }

        refreshCreativeItems() {
          const items = safeItems();
          const tab = this.tabs[this.tab];
          const ids = tab ? tab.ids : (items ? Object.keys(items) : []);

          this.items = ids.filter((id) => Boolean(items && items[id]));
          const pages = Math.max(1, Math.ceil(this.items.length / this.perPage));

          if (this.page >= pages) this.page = pages - 1;
          this.slots = this.slots.filter((s) => s.group !== 'container');
          const start = this.page * this.perPage;
          const pageItems = this.items.slice(start, start + this.perPage);

          for (let i = 0; i < pageItems.length; i += 1) {
            const id = pageItems[i];

            this.slots.push({
              x: 8 + 18 * (i % this.cols),
              y: 52 + 18 * Math.floor(i / this.cols),
              group: 'container',
              idx: i,
              creative: true,
              output: true,
              get: () => ({ id, count: maxStackSafe(id), dmg: 0 }),
              set: () => {},
              accept: () => false,
              onTake: () => {}
            });
          }
        }

        drawBase(ui) {
          try { ui.dim(.6); } catch (_) {}
          const c = ui && ui.ctx;

          if (!c) return;
          this.tabRects = [];
          c.save();
          c.fillStyle = 'rgba(18, 20, 28, 0.96)';
          c.fillRect(this.x, this.y, this.gw, this.gh);
          c.strokeStyle = '#6ea8ff';
          c.lineWidth = 2;
          c.strokeRect(this.x + 1, this.y + 1, this.gw - 2, this.gh - 2);

          try {
            if (typeof Font !== 'undefined' && Font && typeof Font.draw === 'function') {
              Font.draw(c, '创造背包 · ErosClient', this.x + 10, this.y + 6, '#e8f0ff', false);
            } else {
              c.fillStyle = '#e8f0ff';
              c.font = 'bold 12px "Microsoft YaHei", "PingFang SC", sans-serif';
              c.textBaseline = 'middle';
              c.fillText('创造背包 · ErosClient', this.x + 10, this.y + 13);
            }
          } catch (_) {}

          this.closeRect = { x: this.x + this.gw - 24, y: this.y + 4, w: 20, h: 18 };
          c.fillStyle = 'rgba(190, 60, 60, 0.78)';
          c.fillRect(this.closeRect.x, this.closeRect.y, this.closeRect.w, this.closeRect.h);
          c.fillStyle = '#ffffff';
          c.font = '12px "Microsoft YaHei", sans-serif';
          c.textBaseline = 'middle';
          c.fillText('×', this.closeRect.x + 6, this.closeRect.y + 9);

          let tx = this.x + 8;

          for (let i = 0; i < this.tabs.length; i += 1) {
            const t = this.tabs[i];
            const w = Math.max(38, t.name.length * 12 + 14);

            if (tx + w > this.x + this.gw - 28) break;
            const r = { x: tx, y: this.y + 26, w, h: 18, tab: i };

            this.tabRects.push(r);
            c.fillStyle = i === this.tab ? '#3b74d6' : 'rgba(255,255,255,0.10)';
            c.fillRect(r.x, r.y, r.w, r.h);
            c.strokeStyle = i === this.tab ? '#8fc0ff' : 'rgba(255,255,255,0.18)';
            c.lineWidth = 1;
            c.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
            c.fillStyle = '#f4f7ff';
            c.fillText(t.name, r.x + 7, r.y + 9);
            tx += w + 4;
          }

          const pages = Math.max(1, Math.ceil(this.items.length / this.perPage));

          c.fillStyle = '#aebbd4';
          c.font = '11px "Microsoft YaHei", "PingFang SC", sans-serif';
          c.textBaseline = 'middle';
          c.fillText('左键取一组 / Shift+左键填满背包 / 数字键取到热键栏 / 滚轮翻页 / G 或 Esc 关闭 · 第 '
            + (this.page + 1) + '/' + pages + ' 页 · 共 ' + this.items.length + ' 件',
          this.x + 8, this.y + this.gh - 11);
          c.restore();
        }

        mouseDown(ui, x, y, button, shift) {
          if (this.closeRect && hitRects([this.closeRect], x, y)) {
            try { this.game.ui.close(); } catch (_) {}
            return;
          }

          const tab = hitRects(this.tabRects, x, y);

          if (tab) {
            this.tab = tab.tab;
            this.page = 0;
            this.refreshCreativeItems();
            return;
          }

          const slot = this.slotAt(x, y);

          if (slot && slot.creative) {
            const st = slot.get();

            if (shift) {
              try { this.takeOutput(ui, slot, true); } catch (_) {}
            } else if (button === 2 && st) {
              ui.cursor = { ...st, count: 1 };
            } else {
              super.mouseDown(ui, x, y, button, shift);
            }

            return;
          }

          super.mouseDown(ui, x, y, button, shift);
        }

        quickMove(slot) {
          if (slot && slot.creative) {
            try { this.takeOutput(this.game.ui, slot, true); } catch (_) {}
            return;
          }

          return super.quickMove(slot);
        }

        wheel(ui, e) {
          const pages = Math.max(1, Math.ceil(this.items.length / this.perPage));

          if (pages <= 1) return;
          const dir = e && e.deltaY > 0 ? 1 : -1;

          this.page = (this.page + dir + pages) % pages;
          this.refreshCreativeItems();
        }

        key(ui, e) {
          if (e && (e.code === 'Escape' || e.code === 'KeyG')) {
            try { e.preventDefault(); } catch (_) {}
            try { this.game.ui.close(); } catch (_) {}
            return true;
          }

          try { return super.key(ui, e); } catch (_) { return false; }
        }

        changed() {
          try {
            const inv = this.game.player && this.game.player.inv;

            if (inv && typeof inv.changed === 'function') inv.changed();
          } catch (_) {}
        }

        close() {
          this.closed = true;
        }
      };

      return ContainerCreativeClass;
    }

    function openScreen(g) {
      const C = creativeClass();

      if (C) {
        try {
          return { screen: new C(g), kind: 'native' };
        } catch (err) {
          lastOpenError = String(err && err.message || err);
        }
      }

      const CC = getContainerCreativeClass();

      if (CC) {
        try {
          return { screen: new CC(g), kind: 'eros-container' };
        } catch (err) {
          lastOpenError = String(err && err.message || err);
        }
      }

      return { screen: new CanvasErosCreativeScreen(g), kind: 'eros-canvas' };
    }

    function isCreative(screen) {
      try {
        if (screen && screen.__erosCreativeInv === true) {
          return true;
        }
      } catch {

      }

      const C = creativeClass();

      try {
        if (C && screen instanceof C) {
          return true;
        }
      } catch {

      }

      try {
        return Boolean(screen && screen.constructor && screen.constructor.name === 'CreativeScreen');
      } catch {
        return false;
      }
    }

    function stopRetry() {
      if (retryTimer) {
        clearInterval(retryTimer);
        retryTimer = 0;
      }
    }

    function finish() {
      if (!enabled || done) {
        return;
      }

      done = true;
      autoOpened = true;
      stopRetry();

      try {
        window.parent.postMessage({
          channel: CHANNEL,
          type: 'opened',
          module: 'creativeinv'
        }, parentTargetOrigin());
      } catch {

      }
    }

    function installXzeIcons() {
      if (
        xzeIconHooked ||
        typeof UI === 'undefined' ||
        !UI.prototype ||
        typeof UI.prototype.itemIcon !== 'function'
      ) {
        return;
      }

      const original = UI.prototype.itemIcon;

      const blankIcon = () => {
        if (!blankItemIcon) {
          blankItemIcon = new Image();
          blankItemIcon.src = BLANK_ICON;
        }

        return blankItemIcon;
      };

      UI.prototype.itemIcon = function creativeInvItemIcon(id) {
        if (!xzeIconIds.has(id)) {
          return original.call(this, id);
        }

        const item = typeof ITEMS !== 'undefined' ? ITEMS[id] : null;
        let key = item && item.key;

        if (!key) {
          return blankIcon();
        }

        if (key.startsWith('xzext:')) {
          key = key.slice(7);
        }

        let url = '';

        try {
          url = window.XZE && typeof window.XZE.iconUrl === 'function'
            ? window.XZE.iconUrl({ k: key })
            : '';
        } catch {
          url = '';
        }

        if (!url) {
          return blankIcon();
        }

        let image = xzeIconCache.get(url);

        if (!image) {
          image = new Image();
          image.src = url;
          xzeIconCache.set(url, image);
        }

        return image;
      };

      xzeIconHooked = true;
    }

    function installXzeCreative() {
      if (xzeCreativeInstalled) {
        return;
      }

      const creativeTabs = window.CREATIVE_TABS;

      if (
        typeof ITEM_KEY === 'undefined' ||
        typeof ITEMS === 'undefined' ||
        !Array.isArray(creativeTabs)
      ) {
        return;
      }

      const list = window.XZE_ITEMS;

      if (!Array.isArray(list) || !list.length) {
        return;
      }


      const keys = [];

      for (const source of list) {
        const original = source && source.id;

        if (!original) {
          continue;
        }

        let key = original;

        if (ITEM_KEY[key] !== undefined) {
          key = 'xzext:' + original;
        }

        if (ITEM_KEY[key] !== undefined) {
          continue;
        }

        const stackDefault = ['armor', 'helmet', 'bag'].includes(source.cat) ? 1 : 64;
        const stack = Math.max(1, Math.min(64, Number(source.stack) || stackDefault));
        const options = { stack, tex: -1 };

        if (source.dur) {
          options.durability = Math.max(1, Number(source.dur) || 1);
        }

        let def = null;

        try {
          if (typeof defItem === 'function') {
            def = defItem(key, source.cn || original, options);
          }
        } catch {

        }

        if (!def && typeof ITEMS !== 'undefined' && ITEM_KEY) {
          let id = 1;

          for (let index = 0; index < ITEMS.length; index++) {
            if (ITEMS[index]) {
              id = index + 1;
            }
          }

          def = {
            id,
            key,
            cn: source.cn || original,
            stack: options.stack,
            tex: options.tex
          };

          ITEMS[id] = def;
          ITEM_KEY[key] = id;
        }

        if (!def) {
          continue;
        }

        def.tab = 'xzext';
        xzeIconIds.add(def.id);
        keys.push(key);

      }

      const itemData = window.ITEM_DATA || (typeof ITEM_DATA !== 'undefined' ? ITEM_DATA : []);
      const baseTabIds = new Set(creativeTabs.slice(0, 10).map((tab) => tab && tab.id));
      const modTabGroups = new Map();
      const modTabSeen = new Set();
      const modTabNames = { xzext: '搜打撤' };

      const addModKey = (tabId, key) => {
        if (!tabId || baseTabIds.has(tabId) || modTabSeen.has(tabId + ':' + key)) {
          return;
        }

        if (typeof ITEM_KEY === 'undefined' || ITEM_KEY[key] === undefined) {
          return;
        }

        modTabSeen.add(tabId + ':' + key);

        if (!modTabGroups.has(tabId)) {
          modTabGroups.set(tabId, []);
        }

        modTabGroups.get(tabId).push(key);
      };

      if (Array.isArray(itemData)) {
        for (const entry of itemData) {
          if (entry && entry.tab && entry.key) {
            addModKey(entry.tab, entry.key);
          }
        }
      }

      for (const key of keys) {
        addModKey('xzext', key);
      }

      if (!keys.length && !modTabGroups.size) {
        return;
      }

      xzeCreativeKeys = keys;

      if (window.XZE && typeof window.XZE.iconUrl === 'function') {
        for (const key of keys) {
          try {
            window.XZE.iconUrl({ k: key });
          } catch {

          }
        }
      }

      for (const [tabId, groupKeys] of modTabGroups) {
        if (!groupKeys.length || creativeTabs.some((tab) => tab && tab.id === tabId)) {
          continue;
        }

        creativeTabs.push({
          id: tabId,
          name: modTabNames[tabId] || tabId,
          icon: groupKeys[0],
          get items() {
            return groupKeys.slice();
          }
        });
      }

      xzeCreativeInstalled = true;
    }

    function inRaid(g) {
      const xze = window.XZE;

      if (!xze) {
        return false;
      }

      try {
        if (typeof xze.inRaid === 'function') {
          return Boolean(xze.inRaid(g));
        }
      } catch {

      }

      return Boolean(xze.R && xze.R.st === 'play');
    }

    function toXzeItems(stack) {
      const xze = window.XZE;
      const items = typeof ITEMS !== 'undefined' ? ITEMS : null;
      const entry = items && stack ? items[stack.id] : null;
      let key = entry && entry.key;

      if (key && key.startsWith('xzext:')) {
        key = key.slice(7);
      }

      if (!xze || !key || typeof xze.def !== 'function' || typeof xze.make !== 'function') {
        return null;
      }

      const def = xze.def(key);

      if (!def) {
        return null;
      }

      let remaining = Math.max(1, Math.floor(Number(stack.count) || 1));
      const out = [];
      const stackMax = Math.max(1, Number(def.stack) || 1);

      while (remaining > 0) {
        const count = Math.min(stackMax, remaining);
        const made = xze.make(key, { n: count });

        if (!made) {
          return null;
        }

        if (stack.dmg && def.dur) {
          made.d = Math.max(0, Number(stack.dmg) || 0);
        }

        out.push(made);
        remaining -= count;
      }

      return out.length ? out : null;
    }

    function ensureDropState() {
      const xze = window.XZE;
      const R = xze && xze.R;

      if (!R || typeof R !== 'object') {
        return false;
      }

      if (!Array.isArray(R.dyn)) {
        R.dyn = [];
      }

      if (!R.P || !R.P.cell || typeof R.P.cell.has !== 'function') {
        R.P = { cell: new Map() };
      }

      if (R.net === undefined) {
        R.net = null;
      }

      if (!xze.__erosclientCreativeDefs && typeof xze.def === 'function') {
        const nativeDef = xze.def;
        const gameItems = typeof ITEMS !== 'undefined' ? ITEMS : [];
        const byKey = new Map();

        for (const item of gameItems) {
          if (item && item.key && !byKey.has(item.key)) {
            byKey.set(item.key, item);
          }
        }

        const wrappedDef = function creativeInvDef(key) {
          const found = nativeDef.apply(this, arguments);

          if (found) {
            return found;
          }

          let lookup = key;

          if (typeof lookup === 'string' && lookup.startsWith('xzext:')) {
            lookup = lookup.slice(7);
          }

          const item = lookup && byKey.get(lookup);

          if (!item) {
            return null;
          }

          let max = 64;

          try {
            if (typeof maxStack === 'function') {
              max = Math.max(1, Number(maxStack(item.id)) || 64);
            }
          } catch {

          }

          return {
            id: key,
            cn: item.cn || key,
            cat: 'misc',
            w: 1,
            h: 1,
            stack: max,
            r: 0,
            price: 0
          };
        };

        try {
          xze.def = wrappedDef;
          xze.__erosclientCreativeDefs = true;
        } catch {

        }
      }

      return true;
    }

    function hasCreativeDrops() {
      const R = window.XZE && window.XZE.R;

      return Boolean(
        R &&
        Array.isArray(R.dyn) &&
        R.dyn.some((box) => box && box.__erosclientCreativeDrop && box.g && box.g.items && box.g.items.length)
      );
    }

    function hookRender(g) {
      if (!g || renderHookedGame === g || typeof g.render !== 'function') {
        return;
      }

      const xze = window.XZE;

      if (!xze || typeof xze.inRaid !== 'function') {
        return;
      }

      const originalRender = g.render;

      g.render = function creativeInvRender(...args) {
        if (!hasCreativeDrops()) {
          return originalRender.apply(this, args);
        }

        const originalInRaid = xze.inRaid;

        try {
          xze.inRaid = function creativeInvInRaid(target) {
            if (target === g && hasCreativeDrops()) {
              return true;
            }

            return originalInRaid.apply(this, arguments);
          };
        } catch {
          return originalRender.apply(this, args);
        }

        try {
          return originalRender.apply(this, args);
        } finally {
          try {
            xze.inRaid = originalInRaid;
          } catch {

          }
        }
      };

      renderHookedGame = g;
    }

    function hookDrop(g) {
      if (!g || dropHookedGame === g || typeof g.dropFromPlayer !== 'function') {
        return;
      }

      const originalDrop = g.dropFromPlayer;

      g.dropFromPlayer = function creativeInvDrop(stack, ...args) {
        if (isCreative(g.ui && g.ui.screen) && inRaid(g) && ensureDropState()) {
          const items = toXzeItems(stack);

          if (items && items.length) {
            try {
              const box = window.XZE.dropItems(g, g.player.pos, items);

              if (box) {
                box.__erosclientCreativeDrop = true;
                return;
              }
            } catch {

            }
          }
        }

        return originalDrop.apply(this, [stack, ...args]);
      };

      dropHookedGame = g;
    }

    function openDirect(g, screen) {
      const ui = g.ui;
      const old = ui.screen;

      if (old && old !== screen && typeof old.close === 'function') {
        try {
          old.close();
        } catch {

        }
      }

      ui.screen = screen;

      try {
        ui.hideInput();
      } catch {

      }

      try {
        screen.layout();
      } catch {

      }

      try {
        const raw = g.rawMouse &&
          (g.rawMouse[0] || g.rawMouse[1] || g.rawMouse[2]) &&
          document.pointerLockElement === g.canvas;

        if (!screen.keepPointer) {
          if (raw) {
            g.unlockOnUp = true;
          } else if (typeof g.releasePointer === 'function') {
            g.releasePointer();
          }
        }
      } catch {

      }
    }

    function tick() {
      if (!enabled || done || opening) {
        return;
      }

      const g = game();

      if (!g || g.state !== 'play' || !g.player || !g.ui) {
        return;
      }

      installXzeCreative();
      installXzeIcons();
      hookDrop(g);
      hookRender(g);
      opening = true;

      try {
        if (isCreative(g.ui.screen)) {
          finish();
          return;
        }

        const opened = openScreen(g);

        openDirect(g, opened.screen);
        lastCreativeKind = opened.kind;
        lastOpenError = '';
      } catch (err) {
        lastOpenError = String(err && err.message || err);
      } finally {
        opening = false;
      }

      if (isCreative(g.ui.screen)) finish();
    }

    function closeIfOpen() {
      stopRetry();
      opening = false;
      done = false;
      autoOpened = false;
      const g = game();

      if (g?.ui && isCreative(g.ui.screen)) {
        try {
          g.ui.close();
        } catch {

        }
      }
    }

    /* 跨帧 config 与同窗 GodMode 双来源：userscript 只在游戏 iframe 启动 UI 链，
     * 没有父页发 config，必须能读同窗 GodMode，否则 G 键永远失效。 */
    function effectiveGod() {
      return godBound || localGodOn();
    }

    /* 强绑定 GodMode：只更新待命状态，不再「开关一开就自动弹背包」；
     * 呼出统一走电脑端 G 键或手机端「创背」按钮。GodMode 关闭时自动收起。 */
    function setEnabled(next, god, panelOpen) {
      const local = localGodOn();
      godBound = Boolean(god) || local;
      uiOpen = Boolean(panelOpen);
      /* 同窗 GodMode 优先于可能滞后的跨帧 config，避免过期 enabled:false 误关背包。 */
      enabled = (Boolean(next) && godBound) || local;

      if (!enabled) {
        closeIfOpen();
      }
    }

    function openOnce() {
      if (!effectiveGod()) return;
      enabled = true;
      done = false;
      autoOpened = false;
      opening = false;
      stopRetry();
      tick();

      if (!done && !retryTimer) {
        retryTimer = setInterval(tick, 250);
      }
    }

    /* G 键 / 手机按钮统一切换：背包已打开时按一次关闭，否则打开。 */
    function toggleOnce() {
      const g = game();

      if (g?.ui && isCreative(g.ui.screen)) {
        closeIfOpen();
        return;
      }

      openOnce();
    }

    /* 游戏 iframe 内的 G 键不会冒泡到父文档，因此在游戏帧捕获阶段直接接手；
     * 仅在 GodMode 开启、ClickGUI 关闭、对局中且非输入态时拦截。
     * 游戏常把焦点留在自带的 g.ui.input 上（聊天/按键采集），不能把它当文本输入排除。 */
    function onGameKey(e) {
      if (!effectiveGod() || (uiOpen && e.type === 'keydown')) return;
      if (e.repeat || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
      if ((e.code || '') !== 'KeyG' && String(e.key || '').toLowerCase() !== 'g') return;

      const g = game();

      try {
        const ae = document.activeElement;
        if (ae && (/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName || '') || ae.isContentEditable)
          && !(g && g.ui && ae === g.ui.input)) return;
      } catch {

      }

      if (!g || g.state !== 'play' || !g.player || !g.ui) return;

      try { e.preventDefault(); e.stopPropagation(); } catch (_) {}
      const now = performance.now();
      if (now - lastGameKey < 350) return;
      lastGameKey = now;
      toggleOnce();
    }

    window.addEventListener('keydown', onGameKey, true);
    window.addEventListener('keyup', onGameKey, true);

    /* 同窗 userscript 形态下父页 API 未挂载，这里补一份游戏侧入口供手机按钮与控制台使用。 */
    window.__erosclientCreativeInv = {
      mode: 'game',
      open: () => { if (!effectiveGod()) return false; toggleOnce(); return true; },
      enableAndOpen: () => { if (!effectiveGod()) return false; toggleOnce(); return true; },
      hasFrame: () => true,
      isOn: effectiveGod,
      isGodOn: effectiveGod,
      isUiOpen: () => uiOpen,
      diag: () => {
        const g = game();
        const sc = g && g.ui && g.ui.screen;

        return {
          mode: 'game', god: effectiveGod(), localGod: localGodOn(),
          godBound, uiOpen, state: g && g.state,
          activeTag: (document.activeElement && document.activeElement.tagName) || '',
          screen: (sc && sc.constructor && sc.constructor.name) || '',
          creativeKind: sc && isCreative(sc)
            ? (sc.__erosCreativeInv
              ? ((typeof ContainerScreen === 'function' && sc instanceof ContainerScreen)
                ? 'eros-container' : 'eros-canvas')
              : 'native')
            : lastCreativeKind,
          nativeCreativeScreen: Boolean(creativeClass()),
          containerScreenReady: Boolean(getContainerCreativeClass()),
          itemCount: safeItems() ? Object.keys(safeItems()).length : 0,
          lastOpenError
        };
      }
    };

    window.addEventListener('message', (event) => {
      if (event.origin !== PARENT_ORIGIN && event.origin !== location.origin) {
        return;
      }

      if (window.parent !== window && event.source !== window.parent) {
        return;
      }

      const data = event.data;

      if (!data || data.channel !== CHANNEL || data.module !== 'creativeinv') {
        return;
      }

      if (data.type === 'open') {
        toggleOnce();
        return;
      }

      if (data.type !== 'config') {
        return;
      }

      const god = data.god != null ? data.god : data.enabled;
      setEnabled(data.enabled, god, data.uiOpen);
    });

    setInterval(() => {
      const g = game();

      if (g) {
        installXzeCreative();
        installXzeIcons();
        hookDrop(g);
        hookRender(g);
        if (!effectiveGod() && g.ui && isCreative(g.ui.screen)) closeIfOpen();
      }
    }, 500);
  }

  /* Windows Chrome 兜底：当扩展帧判定与实际游戏上下文不一致、installGame()
   * 未挂载时，只要当前窗口持有 window.game 且 GodMode 开启，就直接响应 G 键。
   * 已安装游戏侧 __erosclientCreativeInv 的上下文跳过，避免双触发。 */
  let lastFallbackG = 0;
  function onFallbackG(e) {
    if (e.repeat || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
    if ((e.code || '') !== 'KeyG' && String(e.key || '').toLowerCase() !== 'g') return;
    const api = window.__erosclientCreativeInv;
    if (api && api.mode === 'game') return;
    if (!localGodOn()) return;

    let g = null;
    try { g = window.game || null; } catch (_) { return; }
    if (!g || g.state !== 'play' || !g.player || !g.ui) return;

    let C = null;
    try {
      C = typeof window.CreativeScreen === 'function'
        ? window.CreativeScreen
        : (typeof CreativeScreen === 'function' ? CreativeScreen : null);
    } catch (_) {}
    if (!C) return;

    try { e.preventDefault(); e.stopPropagation(); } catch (_) {}
    const now = performance.now();
    if (now - lastFallbackG < 350) return;
    lastFallbackG = now;

    try {
      const ui = g.ui;
      if (ui.screen && ui.screen instanceof C) {
        if (typeof ui.close === 'function') ui.close();
        else ui.screen = null;
      } else {
        if (ui.screen && typeof ui.screen.close === 'function') ui.screen.close();
        const screen = new C(g);
        ui.screen = screen;
        if (typeof ui.hideInput === 'function') ui.hideInput();
        if (typeof screen.layout === 'function') screen.layout();
      }
    } catch (_) {}
  }
  window.addEventListener('keydown', onFallbackG, true);
  window.addEventListener('keyup', onFallbackG, true);
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Player/CreativeInv.js')}catch(_){};__SX_ERRS.push('SEG@modules/Player/CreativeInv.js: '+(_e&&_e.message));}
;try{window.__SX_SEGS.push('modules/Player/CreativeInv.js')}catch(_){}
