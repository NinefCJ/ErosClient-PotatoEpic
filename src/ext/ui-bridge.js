;window.__SXSEG='ext/ui-bridge.js';

/* 本文件由以下单元合并而成（构建顺序即下列顺序，与 1.9.28 前的分段构建完全一致）：
 *   - extension/page.js
 *   - extension/panel-bridge.js
 *   - extension/action-bridge.js
 *
 * 合并只为减少文件数；各单元仍是独立 IIFE，互不共享变量作用域。
 */

/* ===== extension/page.js ===== */
(() => {
  'use strict';

  const host = document.getElementById('erosclient-root');

  if (!host || typeof S === 'undefined') {
    return;
  }

  const EVENTS = {
    open: 'erosclient:ui:open',
    close: 'erosclient:ui:close',
    toggle: 'erosclient:ui:toggle'
  };

  /* 真正的状态切换与 DOM 同步都在 js/core.js：
   *   uiSetOpen(next) / uiToggle() / uiSyncVisibility()
   * 这里只做事件路由，不再自己维护一份 visible 状态，
   * 避免出现「page.js 认为已关闭、S.open 还是 true」这类分叉。
   */
  const sync = typeof uiSyncVisibility === 'function' ? uiSyncVisibility : () => {};
  const setOpen = typeof uiSetOpen === 'function'
    ? uiSetOpen
    : (open) => { S.open = Boolean(open); };
  const toggle = typeof uiToggle === 'function'
    ? uiToggle
    : () => setOpen(!S.open);

  setOpen(false);
  sync();

  document.addEventListener(EVENTS.open, () => setOpen(true));
  document.addEventListener(EVENTS.close, () => setOpen(false));
  document.addEventListener(EVENTS.toggle, () => toggle());
  document.addEventListener('erosclient:hud-editor', () => sync());

  window.addEventListener('erosclient:key', (event) => {
    const detail = event.detail;

    if (!detail) {
      return;
    }

    if (detail.key === 'Tab' || detail.key === 'Insert') {
      if (!S.binding && !S.bindBool) {
        toggle();
      }

      detail.handled = true;
      return;
    }

    if (detail.key === 'Escape') {
      if (S.binding) {
        const mod = S.binding;
        mod.key = 0;
        window.ErosClient?.saveModuleBind?.(mod);
        S.binding = null;
        detail.handled = true;
        return;
      }

      if (S.bindBool) {
        S.bindBool.key = detail.keyCode === 27 ? 0 : detail.keyCode;
        S.bindBool = null;
        detail.handled = true;
        return;
      }

      if (S.picker) {
        S.picker = null;
        detail.handled = true;
        return;
      }

      if (S.open) {
        setOpen(false);
        detail.handled = true;
      }
    }
  });

  // 对外统一入口，任何模块想开关面板都走这里
  window.ErosClientUI = {
    get open() { return Boolean(S.open); },
    set open(v) { setOpen(v); },
    toggle,
    sync
  };
})();

/* ===== extension/panel-bridge.js ===== */
/*
 * 面板 → 游戏 配置桥
 *
 * 面板那套是原版 ErosClient 的 Canvas GUI，模块实体都在 MODS 里（43 个 kit 模块
 * 加 19 个独立模块）。这里统一拍平成 { 模块id: { on, ...设置 } } 发给游戏 iframe，
 * 游戏侧 erosclient-game.js 的 applyConfig 直接吃批量格式。
 */
(() => {
  'use strict';

  const CHANNEL = 'erosclient-config';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';

  if (window.__erosclientBridge) {
    return;
  }

  window.__erosclientBridge = true;

  function camel(text) {
    return String(text)
      .replace(/[^A-Za-z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : ''))
      .replace(/^[A-Z]/, (c) => c.toLowerCase());
  }

  /* 与 module-kit.findGameFrame() 对齐：userscript 直接注入游戏页（@match 就是
   * /toy/potatoepic/*）时页面上根本没有子 iframe，旧版这里只会 return null，
   * push() 于是永远不发配置 —— UI 点了开关，游戏侧 S[mod].on 纹丝不动，
   * 表现就是「油猴脚本版无法开关模块」。当前窗即游戏页时目标就是 window 自己，
   * postMessage 用 '*'（同窗自发自收，游戏侧 erosclient-game.js 的 message
   * 监听会接住），与 module-kit 的自发自收分支完全一致。 */
  function gameFrame() {
    try {
      if (typeof ErosClientGames !== 'undefined'
        && ErosClientGames.isGameFrameLocation(location)) {
        return { contentWindow: window };
      }
    } catch {

    }

    // 兜底：某些油猴注入点 ErosClientGames 尚未就绪，但地址本身就是游戏页
    try {
      const u = new URL(location.href);
      if (u.origin === GAME_ORIGIN && u.pathname.indexOf('/toy/potatoepic/') === 0) {
        return { contentWindow: window };
      }
    } catch {

    }

    for (const frame of document.querySelectorAll('iframe')) {
      try {
        const u = new URL(frame.src, location.href);

        if (u.origin === GAME_ORIGIN && u.pathname.indexOf('/toy/potatoepic/') === 0) {
          return frame;
        }
      } catch {

      }
    }

    return null;
  }

  /** 同窗自发自收不能用 GAME_ORIGIN 当 targetOrigin（源不匹配会被丢弃）。 */
  function frameOrigin(frame) {
    return frame && frame.contentWindow === window ? '*' : GAME_ORIGIN;
  }

  // 模块名归一化后与游戏侧历史读取的 id 不一致时，用别名补齐，避免开关和设置读不到。
  const LEGACY_ID = {
    anticheatdetecter: 'antidetect',
    midclickaction: 'midclick',
    autopearl: 'autopeal',
    killsound: 'killsuit',
    unlock: 'cosmetic',
    thirdperson: 'thirdpersonview',
    bullettracers: 'tracers',
    // 1.9.28 合并：旧配置键仍然打到合并后的模块上，避免升级后开关"回弹"
    esp: 'esp2d',
    targethud: ['targethud2', 'targetinfo'],
    reach: 'reachextend',
    sessioninfo: 'sessiontimer',
    // 面板名 LowAmmoAlert，游戏侧读 lowammo —— 缺这条别名时开关/设置永远吃默认值
    lowammoalert: 'lowammo'
  };

  /**
   * 枚举项在面板里存的是值字符串（'Off' / 'Team'），Number() 一转就是 NaN，
   * JSON 序列化后变 null；游戏侧 Number(null) 又是 0。
   * 结果就是所有枚举型设置静默坍到第 0 项 —— Ally Filter 无论如何都等于 Off，
   * AimBot / KillAura 把队友一起锁死。枚举一律按下标下发，游戏侧只认数字。
   */
  function enumIndex(st) {
    const vals = Array.isArray(st.vals) ? st.vals : null;
    const raw = st.v;

    if (!vals || !vals.length) {
      const n0 = Number(raw);
      return Number.isFinite(n0) ? n0 : 0;
    }

    const top = vals.length - 1;

    if (typeof raw === 'number' && Number.isFinite(raw)) {
      return Math.max(0, Math.min(top, Math.round(raw)));
    }

    const str = String(raw);

    for (let i = 0; i < vals.length; i += 1) {
      if (String(vals[i]) === str) {
        return i;
      }
    }

    const low = str.toLowerCase();

    for (let i = 0; i < vals.length; i += 1) {
      if (String(vals[i]).toLowerCase() === low) {
        return i;
      }
    }

    const n1 = Number(str);

    return Number.isFinite(n1) ? Math.max(0, Math.min(top, Math.round(n1))) : 0;
  }

  function snapshot() {
    if (typeof MODS === 'undefined' || !Array.isArray(MODS)) {
      return null;
    }

    const map = Object.create(null);

    for (const mod of MODS) {
      const id = String(mod.name).toLowerCase().replace(/[^a-z0-9]/g, '');
      const row = { on: Boolean(mod.on) };

      for (const st of mod.settings || []) {
        if (st.n === 'Visible') {
          continue;
        }

        const key = st.k || camel(st.n);

        if (st.t === 'b') {
          row[key] = Boolean(st.v);
        } else if (st.t === 'e') {
          row[key] = enumIndex(st);
        } else {
          const n = Number(st.v);
          row[key] = Number.isFinite(n) ? n : 0;
        }
      }

      map[id] = row;

      const alias = LEGACY_ID[id];

      if (alias) {
        for (const a of [].concat(alias)) {
          map[a] = row;
        }
      }
    }

    return map;
  }

  function exitFullscreen() {
    const frame = gameFrame();

    if (!frame) {
      return;
    }

    try {
      frame.contentWindow.postMessage({ channel: CHANNEL, type: 'exit-fullscreen' }, frameOrigin(frame));
    } catch {

    }
  }

  let last = '';
  let lastOpen = null;
  /* 心跳重发：与 module-kit 的 HEARTBEAT_MS 对齐。
     旧版只在 payload 变化时 postMessage；油猴脚本直接注入游戏页时，
     若游戏侧 message 监听还没注册，首条 config 发出即丢，之后 payload 不变
     就再也不发 —— UI 开关游戏侧永远收不到。每 1s 强制重发一次兜底。 */
  const HEARTBEAT_MS = 1000;
  let lastBeat = 0;

  function push() {
    const frame = gameFrame();

    if (!frame) {
      return;
    }

    if (typeof S !== 'undefined' && S.open !== lastOpen) {
      lastOpen = S.open;

      if (S.open) {
        exitFullscreen();
        last = '';
      }
    }

    const map = snapshot();

    if (!map) {
      return;
    }

    const payload = JSON.stringify(map);
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const beat = now - lastBeat > HEARTBEAT_MS;

    if (beat) {
      lastBeat = now;
    }

    if (!beat && payload === last) {
      return;
    }

    last = payload;

    try {
      frame.contentWindow.postMessage({ channel: CHANNEL, type: 'config', map }, frameOrigin(frame));
    } catch {

    }
  }

  setInterval(push, 300);
})();

/* ===== extension/action-bridge.js ===== */
// ErosClient 360 桥接：把扩展后台的 runtime 消息转成 UI 层可识别的 DOM 事件。
// 运行世界：ISOLATED（与 page.js 同世界，因此可直接派发 document 事件）。
(() => {
  'use strict';
  if (window.__erosclientActionBridge) return;
  window.__erosclientActionBridge = true;

  function fire(name) {
    try {
      document.dispatchEvent(new CustomEvent(name, { bubbles: false }));
    } catch (e) {
      const ev = document.createEvent('Event');
      ev.initEvent(name, false, false);
      document.dispatchEvent(ev);
    }
  }

  const onMessage = (msg) => {
    if (!msg || msg.channel !== 'erosclient') return;
    if (msg.type === 'erosclient/ui/toggle') fire('erosclient:ui:toggle');
    else if (msg.type === 'erosclient/ui/open') fire('erosclient:ui:open');
    else if (msg.type === 'erosclient/ui/close') fire('erosclient:ui:close');
  };

  try {
    if (typeof browser !== 'undefined' && browser.runtime && browser.runtime.onMessage) {
      browser.runtime.onMessage.addListener(onMessage);
    } else if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener(onMessage);
    }
  } catch (e) {}

  // 快捷键兜底：Ctrl+Shift+Y 与图标点击等效（360 工具栏图标被折叠时可用）
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && (e.key === 'Y' || e.key === 'y' || e.keyCode === 89)) {
      fire('erosclient:ui:toggle');
    }
  }, true);
})();

;try{window.__SX_SEGS.push('ext/ui-bridge.js')}catch(_){}
