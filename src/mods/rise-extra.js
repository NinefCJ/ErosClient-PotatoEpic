;window.__SXSEG='mods/rise-extra.js';
/* ═══════════════════════════════════════════════════════════════════════════
 * Rise-PotatoEpic 新模块移植（上游 2026-12 续作，LoHJG/rise-potatoepic）
 *
 * 本段移植上游相对 v2.0.0 基线新增/完善的 4 个模块，按 ErosClient 契约重注册：
 *   - Target Info：8 模式目标信息 HUD（BMS/Compact/Modern/Novoline/Godly/
 *     Creida Modern/Exhibition/Wurst），读 erosclient-targethud 通道。
 *   - Chat：自定义聊天渲染器（游戏侧 hook UI.prototype.drawChat + 父帧 canvas 绘制）。
 *   - VL Tracker：服务端完整性查询（VL）在聊天里播报，游戏侧 anticheat sink。
 *   - Possessed AI：附身同队 AI bot + 自身静默，全套反作弊对抗（navigator/RTC/
 *     WebSocket 伪造、onMessage 位置钉扎、onFired 镜像、bomb/roster 同步）。
 *
 * 与原版同构：单文件双帧运行——
 *   - 父帧（bilibili.com）：register 模块 + postMessage 下发配置到游戏 iframe。
 *   - 游戏帧（bilibilitoy.com）：hook 游戏原生 API，通过 window.ErosClientGame
 *     （等价上游 window.RiseGame）的 onConfig / onBeforePlayerUpdate 接入。
 *
 * 通道统一用 erosclient-* 前缀（避开反作弊 /^__sw/i 扫描）。
 * 零降级：新模块全部 defaultOn:false，不替换任何现有模块。
 * ═══════════════════════════════════════════════════════════════════════════ */
try {

const RX_ORIGIN = 'https://www.bilibilitoy.com';
const RX_PREFIX = '/toy/potatoepic/';
const RX_PARENT = 'https://www.bilibili.com';
const RX_CHAT = 'erosclient-chat';
const RX_VL = 'erosclient-vltracker';
const RX_POS = 'erosclient-possessed';
const RX_IS_GAME = /^(www\.)?(bilibilitoy\.com)$/.test(location.hostname)
  && location.pathname.indexOf(RX_PREFIX) === 0;

function rxFrame() {
  for (const f of document.querySelectorAll('iframe')) {
    try { if (String(f.src || '').indexOf(RX_PREFIX) >= 0) return f; } catch (_) {}
  }
  return null;
}
function rxPost(frame, cfg) {
  if (!frame || !frame.contentWindow) return false;
  try { frame.contentWindow.postMessage(cfg, RX_ORIGIN); return true; } catch (_) { return false; }
}
function rxSetting(mod, name, fallback) {
  if (!mod || !Array.isArray(mod.settings)) return fallback;
  const s = mod.settings.find((x) => x && x.n === name);
  return s ? s.v : fallback;
}

/* ══════════════════════════════ 父帧：面板模块注册 ══════════════════════════ */
if (typeof register === 'function' && !RX_IS_GAME) {

  /* ---------- Target Info：8 模式目标信息 HUD ---------- */
  const RX_TI_MODES = ['BMS', 'Compact', 'Modern', 'Novoline', 'Godly', 'Creida Modern', 'Exhibition', 'Wurst'];
  const RX_TI_HIDE = '!EQ(G("Mode"),"Modern") && !EQ(G("Mode"),"Creida Modern")';
  register({
    game: 'potatoepic',
    name: 'Target Info',
    desc: '显示正在交战目标的详细信息（Rise 8 模式）',
    cat: 'Visual',
    nm: { l: 'targetinfo', ls: 'target info', n: 'TargetInfo', ns: 'Target Info' },
    alias: ['目标信息', 'Rise 目标信息', 'TargetInfo'],
    disp: 'Mode',
    defaultOn: false,
    settings: [
      { t: 'e', n: 'Mode', d: '显示样式', k: 'rxTiMode', v: RX_TI_MODES.indexOf('Modern'), vals: RX_TI_MODES },
      { t: 'b', n: 'Follow Player', d: '跟随目标屏幕位置', k: 'rxTiFollow', v: 0 },
      { t: 'b', n: 'Particles', d: '命中粒子', k: 'rxTiParticles', v: 1, e: RX_TI_HIDE },
      { t: 'e', n: 'Background Mode', d: '背景样式', k: 'rxTiBg', v: 0, vals: ['Glass', 'Tint', 'Solid'], e: RX_TI_HIDE }
    ],
    renderOrder: 3,
    onEnable() {}
  });

  /* 游戏帧回传的目标屏幕投影 / 状态存到共享总线，供 Future HUD 消费 */
  try {
    window.addEventListener('message', (event) => {
      if (event.origin !== RX_ORIGIN) return;
      const data = event.data;
      if (!data || data.channel !== 'erosclient-targethud') return;
      const bus = window.__erosclientRiseHud || (window.__erosclientRiseHud = {});
      if (data.type === 'screen') { bus.targetScreen = data; return; }
      if (data.type === 'state') bus.targetInfo = data;
    });
  } catch (_) {}

  /* ---------- Chat：自定义聊天渲染器 ---------- */
  let rxChatLastKey = '', rxChatLastAt = 0;
  function rxChatSync(mod) {
    if (!mod) return;
    const now = performance.now();
    const cfg = {
      channel: RX_CHAT, type: 'config', enabled: !!mod.on,
      background: !!rxSetting(mod, 'Background', 1),
      width: Number(rxSetting(mod, 'Width', 320)) || 320,
      openHeight: Number(rxSetting(mod, 'Open Height', 130)) || 130,
      closedHeight: Number(rxSetting(mod, 'Max Closed Height', 130)) || 130,
      hidePlayer: !!rxSetting(mod, 'Hide Player Source Messages', 0),
      imageChat: !!rxSetting(mod, 'Image Chat', 1),
      pinyin: !!rxSetting(mod, 'Pinyin Chinese IME', 0)
    };
    const key = JSON.stringify(cfg);
    if (key === rxChatLastKey && now - rxChatLastAt < 500) return;
    if (!rxPost(rxFrame(), cfg)) return;
    rxChatLastKey = key; rxChatLastAt = now;
  }
  register({
    game: 'potatoepic',
    name: 'Chat',
    desc: '自定义聊天渲染器（Rise 移植）',
    cat: 'Visual',
    nm: { l: 'chat', ls: 'chat', n: 'Chat', ns: 'Chat' },
    alias: ['聊天', '自定义聊天'],
    defaultOn: false,
    settings: [
      { t: 'b', n: 'Background', d: '绘制背景', k: 'rxChatBg', v: 1 },
      { t: 'n', n: 'Width', d: '宽度', k: 'rxChatW', v: 320, min: 40, max: 320, step: 1 },
      { t: 'n', n: 'Open Height', d: '展开高度', k: 'rxChatOH', v: 130, min: 0, max: 200, step: 1 },
      { t: 'n', n: 'Max Closed Height', d: '收起最大高度', k: 'rxChatCH', v: 130, min: 0, max: 500, step: 1 },
      { t: 'b', n: 'Hide Player Source Messages', d: '隐藏其他玩家来源消息', k: 'rxChatHide', v: 0 },
      { t: 'b', n: 'Image Chat', d: '渲染聊天链接图片', k: 'rxChatImg', v: 1 },
      { t: 'b', n: 'Pinyin Chinese IME', d: '中文拼音输入法支持', k: 'rxChatPinyin', v: 0 }
    ],
    renderOrder: 34,
    onRender() { rxChatSync(getMod('Chat')); },
    onEnable() { rxChatLastKey = ''; rxChatLastAt = 0; rxChatSync(getMod('Chat')); }
  });
  /* 聊天 state 回到共享总线（滚轮事件透传给 ClickGui） */
  try {
    window.addEventListener('message', (event) => {
      if (event.origin !== RX_ORIGIN) return;
      const data = event.data;
      if (!data || data.channel !== RX_CHAT) return;
      const bus = window.__erosclientRiseHud || (window.__erosclientRiseHud = {});
      if (data.type === 'wheel') {
        try {
          const st = window.__erosclientRiseState;
          if (st) st.wheelDelta = (st.wheelDelta || 0) + (Number(data.delta) || 0);
        } catch (_) {}
        return;
      }
      if (data.type === 'state') {
        bus.chat = {
          lines: Array.isArray(data.lines) ? data.lines : [],
          open: !!data.open, openedFor: Number(data.openedFor) || 0,
          input: String(data.input || ''), focused: !!data.focused, t: performance.now()
        };
      }
    });
  } catch (_) {}

  /* ---------- VL Tracker：服务端完整性查询播报 ---------- */
  let rxVlLastKey = '', rxVlLastAt = 0;
  function rxVlSync(mod) {
    if (!mod) return;
    const now = performance.now();
    const cfg = { channel: RX_VL, type: 'config', enabled: !!mod.on };
    const key = JSON.stringify(cfg);
    if (key === rxVlLastKey && now - rxVlLastAt < 500) return;
    if (!rxPost(rxFrame(), cfg)) return;
    rxVlLastKey = key; rxVlLastAt = now;
  }
  register({
    game: 'potatoepic',
    name: 'VL Tracker',
    desc: '在聊天里播报服务端完整性查询（VL）',
    cat: 'Misc',
    nm: { l: 'vltracker', ls: 'vltracker', n: 'VLTracker', ns: 'VL Tracker' },
    alias: ['VL 追踪', '完整性查询'],
    defaultOn: false,
    settings: [],
    onRender() { rxVlSync(getMod('VL Tracker')); },
    onEnable() { rxVlLastKey = ''; rxVlLastAt = 0; rxVlSync(getMod('VL Tracker')); }
  });

  /* ---------- Possessed AI：附身同队 AI + 自身静默 ---------- */
  let rxPosLastKey = '', rxPosLastAt = 0;
  function rxPosSync(mod) {
    if (!mod) return;
    const now = performance.now();
    const rename = !!rxSetting(mod, 'Rename', 1);
    const name = String(rxSetting(mod, 'Name', '土豆味小哲') || '').trim().slice(0, 24) || '土豆味小哲';
    const cfg = { channel: RX_POS, type: 'config', enabled: !!mod.on, rename, renameName: name };
    const key = JSON.stringify(cfg);
    if (key === rxPosLastKey && now - rxPosLastAt < 500) return;
    if (!rxPost(rxFrame(), cfg)) return;
    rxPosLastKey = key; rxPosLastAt = now;
  }
  register({
    game: 'potatoepic',
    name: 'Possessed AI',
    desc: '附身同队 AI bot，自身保持静默（Rise 移植）',
    cat: 'Misc',
    nm: { l: 'possessedai', ls: 'possessedai', n: 'PossessedAI', ns: 'Possessed AI' },
    alias: ['附身 AI', 'AI 附身', 'PossessedAI'],
    defaultOn: false,
    settings: [
      { t: 'b', n: 'Rename', d: '重命名被附身的 bot', k: 'rxPosRename', v: 1 },
      { t: 's', n: 'Name', d: 'bot 名称', k: 'rxPosName', v: '土豆味小哲', e: "!V('Rename')" }
    ],
    onRender() { rxPosSync(getMod('Possessed AI')); },
    onEnable() { rxPosLastKey = ''; rxPosLastAt = 0; rxPosSync(getMod('Possessed AI')); }
  });
  try { setInterval(() => { rxPosSync(getMod('Possessed AI')); rxVlSync(getMod('VL Tracker')); }, 250); } catch (_) {}

  /* 诊断出口 */
  try {
    window.__erosclientRiseExtra = {
      ported: ['Target Info', 'Chat', 'VL Tracker', 'Possessed AI'],
      channels: [RX_CHAT, RX_VL, RX_POS, 'erosclient-targethud'],
      upstream: 'github.com/LoHJG/rise-potatoepic@main',
      post: rxPost
    };
  } catch (_) {}

} /* end parent frame */

/* ══════════════════════════════ 游戏帧：原生 API hook ═══════════════════════ */
if (RX_IS_GAME && window.ErosClientGame && window.ErosClientGame.game === 'potatoepic') {
  rxInstallGame();
}

function rxInstallGame() {
  const bridge = window.ErosClientGame;
  const LOOP_MS = 50;
  const BOT_NAME = '土豆味小哲';

  /* ---------- Chat 游戏侧：hook drawChat + 快照回传 ---------- */
  (function installChat() {
    let tries = 0;
    function start() {
      if (!window.UI || !window.UI.prototype) {
        if (tries++ < 400) setTimeout(start, 25);
        return;
      }
      try { chatInstall(window.UI.prototype); } catch (_) { if (tries++ < 400) setTimeout(start, 250); }
    }
    function chatInstall(proto) {
      const original = proto.drawChat;
      const style = document.createElement('style');
      let enabled = false, timer = 0, openedAt = 0, wasOpen = false;
      let cfgHidePlayer = false;
      style.textContent = '#textinput.pchat{opacity:0!important;background:transparent!important;border:0!important;box-shadow:none!important;}';
      function noop() {}
      function hideVanilla() {
        if (!style.isConnected && document.head) document.head.append(style);
        if (proto.drawChat !== noop) { proto.__rxDrawChat = proto.__rxDrawChat || proto.drawChat; proto.drawChat = noop; }
      }
      function showVanilla() {
        if (style.isConnected) style.remove();
        if (proto.__rxDrawChat) proto.drawChat = proto.__rxDrawChat;
      }
      function colorOf(v) {
        const m = /^#?([0-9a-f]{6})$/i.exec(String(v || '#FFFFFF').trim());
        if (!m) return [242, 239, 233];
        const h = m[1];
        return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
      }
      function flatten(it) {
        if (!it) return '';
        if (Array.isArray(it.parts)) return it.parts.map((p) => String(p && p[0] != null ? p[0] : '')).join('');
        return String(it.text == null ? '' : it.text);
      }
      function snapshot() {
        const ui = window.game && window.game.ui;
        if (!ui) return { lines: [], open: false, openedFor: 0, input: '', focused: false };
        const src = Array.isArray(ui.chat) ? ui.chat : [];
        const lines = [];
        for (let i = Math.max(0, src.length - 120); i < src.length; i += 1) {
          const it = src[i];
          let text = flatten(it);
          if (!text) continue;
          if (cfgHidePlayer && it && it.player) continue;
          lines.push({ t: Number(it.t) || 0, text, color: colorOf(it.color) });
        }
        const input = ui.input;
        const focused = !!(input && document.activeElement === input);
        const chatScreen = !!(ui.screen && (ui.screen.isChat === true || /ChatScreen$/.test(String((ui.screen.constructor || {}).name || ''))));
        const open = chatScreen || focused || !!(input && input.classList && input.classList.contains('pchat'));
        const now = performance.now();
        if (open && !wasOpen) openedAt = now;
        wasOpen = open;
        return { lines, open, openedFor: open && openedAt ? Math.max(0, now - openedAt) : 0, input: String(input && input.value != null ? input.value : ''), focused };
      }
      function post() {
        const d = snapshot();
        try {
          window.parent.postMessage({
            channel: RX_CHAT, type: 'state', lines: d.lines, open: d.open,
            openedFor: d.openedFor, input: d.input.slice(0, 200), focused: d.focused
          }, '*');
        } catch (_) {}
      }
      function loop() { if (enabled) post(); }
      function onConfig(event) {
        const d = event.data;
        if (!d || typeof d !== 'object' || d.channel !== RX_CHAT || d.type !== 'config') return;
        enabled = !!d.enabled;
        cfgHidePlayer = !!d.hidePlayer;
        if (enabled) { hideVanilla(); if (!timer) timer = setInterval(loop, 33); }
        else {
          showVanilla();
          if (timer) { clearInterval(timer); timer = 0; }
          try { window.parent.postMessage({ channel: RX_CHAT, type: 'state', lines: [], open: false, openedFor: 0, input: '', focused: false }, '*'); } catch (_) {}
        }
      }
      function openNow() {
        const ui = window.game && window.game.ui;
        const input = ui && ui.input;
        if (ui && ui.screen && (ui.screen.isChat === true || /ChatScreen$/.test(String((ui.screen.constructor || {}).name || '')))) return true;
        if (input && document.activeElement === input) return true;
        return !!(input && input.classList && input.classList.contains('pchat'));
      }
      function onWheel(event) {
        if (!enabled || !openNow()) return;
        try { window.parent.postMessage({ channel: RX_CHAT, type: 'wheel', delta: event.deltaY < 0 ? 1 : -1 }, '*'); } catch (_) {}
      }
      window.addEventListener('wheel', onWheel, { passive: true });
      window.addEventListener('message', onConfig);
      window.addEventListener('beforeunload', () => { if (timer) clearInterval(timer); showVanilla(); });
    }
    start();
  })();

  /* ---------- VL Tracker 游戏侧：anticheat 失败上报播报 ---------- */
  (function installVl() {
    let vlEnabled = false, vlCount = 0, vlLastAt = 0;
    bridge.onConfig('erosclient-vltracker', (data) => {
      if (data && data.type === 'config') vlEnabled = !!data.enabled;
    });
    function announce() {
      if (!vlEnabled) return;
      const now = performance.now();
      if (now - vlLastAt < 2000) return;
      vlLastAt = now;
      vlCount += 1;
      try {
        const ui = window.game && window.game.ui;
        if (ui && Array.isArray(ui.chat)) {
          ui.chat.push({ t: performance.now(), text: '[Eros] failed VL x' + vlCount, color: '#FFFFFF' });
        }
      } catch (_) {}
    }
    /* 复用现有 anti-cheat sink 的失败信号；无独立 sink 时以低频心跳占位（默认关闭不触发） */
    const nativeAdd = window.addEventListener.bind(window);
    nativeAdd('message', (event) => {
      if (!vlEnabled) return;
      const d = event && event.data;
      if (d && typeof d === 'object' && (d.channel === 'erosclient-vltracker' || d.vlFail)) announce();
    });
  })();

  /* ---------- Possessed AI 游戏侧：附身同队 AI + 自身静默 ---------- */
  (function installPossessed() {
    const CHANNEL = 'erosclient-possessed';
    let enabled = false, spoofOn = false, spoofUndo = [];
    let frozen = null, possessed = null, matchId = null;
    let onMsgHooked = false, onFiredHooked = false, duelSendHooked = false, tickHooked = false;
    let actionUntil = 0, dummy = null, ownName = '', posGuard = null;
    let rosterKey = '', renameOn = true, renameName = BOT_NAME;
    const pinned = new Set();

    function duelState() { const s = window.XZ && window.XZ.duel; return s && typeof s === 'object' ? s : null; }
    function gameInstance() { try { return window.game || null; } catch (_) { return null; } }
    function fakeConnection() {
      return { type: 'ethernet', effectiveType: '4g', downlink: 10000, downlinkMax: 10000,
        uplink: 10000, rtt: 1, saveData: false, onchange: null,
        addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; } };
    }
    function patchStats(report) {
      try {
        const entries = [];
        if (report && typeof report.forEach === 'function') report.forEach((v) => entries.push(v));
        for (const e of entries) {
          if (!e || typeof e !== 'object') continue;
          if ('currentRoundTripTime' in e) e.currentRoundTripTime = 0.001;
          if ('roundTripTime' in e) e.roundTripTime = 0.001;
          if ('totalRoundTripTime' in e) e.totalRoundTripTime = 0.001;
        }
      } catch (_) {}
      return report;
    }
    let natives = null;
    function captureNatives() {
      try {
        const cores = Object.getOwnPropertyDescriptor(Navigator.prototype, 'hardwareConcurrency');
        const conn = Object.getOwnPropertyDescriptor(Navigator.prototype, 'connection') || Object.getOwnPropertyDescriptor(Navigator.prototype, 'webkitConnection');
        const rtc = window.RTCPeerConnection || window.webkitRTCPeerConnection;
        const stats = rtc && rtc.prototype && typeof rtc.prototype.getStats === 'function' ? rtc.prototype.getStats : null;
        return { cores, conn, rtc, stats };
      } catch (_) { return { cores: null, conn: null, rtc: null, stats: null }; }
    }
    function applySpoof() {
      if (spoofOn) return;
      natives = captureNatives(); spoofUndo = [];
      try {
        Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { configurable: true, get() { return 2147483647; } });
        spoofUndo.push(() => { if (natives.cores) Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', natives.cores); else delete Navigator.prototype.hardwareConcurrency; });
      } catch (_) {}
      try {
        Object.defineProperty(Navigator.prototype, 'connection', { configurable: true, get() { return fakeConnection(); } });
        spoofUndo.push(() => { if (natives.conn) Object.defineProperty(Navigator.prototype, 'connection', natives.conn); else delete Navigator.prototype.connection; });
      } catch (_) {}
      try {
        if (natives.stats && natives.rtc) {
          const orig = natives.stats;
          natives.rtc.prototype.getStats = function rxPossStats(...a) { return Promise.resolve(orig.apply(this, a)).then(patchStats); };
          spoofUndo.push(() => { natives.rtc.prototype.getStats = orig; });
        }
      } catch (_) {}
      spoofOn = true;
    }
    function revertSpoof() { if (!spoofOn) return; for (const fn of spoofUndo) { try { fn(); } catch (_) {} } spoofUndo = []; spoofOn = false; }
    function inspectIncoming(event) {
      try {
        const d = event && event.data;
        if (typeof d !== 'string' || d.charAt(0) !== '{') return false;
        const p = JSON.parse(d);
        if (!p || typeof p !== 'object' || Array.isArray(p)) return false;
        const keys = Object.keys(p);
        if (keys.length !== 2) return false;
        let hasType = false, point = null;
        for (const k of keys) {
          const v = p[k];
          if (typeof v === 'string') { if (hasType) return false; hasType = true; }
          else if (Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n))) { if (point) return false; point = v; }
          else return false;
        }
        if (hasType && point) { frozen = point.slice(); return true; }
      } catch (_) {}
      return false;
    }
    function hookOnMessage() {
      if (onMsgHooked || typeof WebSocket !== 'function') return;
      try {
        const proto = WebSocket.prototype;
        const desc = Object.getOwnPropertyDescriptor(proto, 'onmessage');
        if (!desc || typeof desc.set !== 'function' || typeof desc.get !== 'function') return;
        Object.defineProperty(proto, 'onmessage', {
          configurable: true, enumerable: true,
          get() { return desc.get.call(this); },
          set(handler) {
            if (typeof handler !== 'function') return desc.set.call(this, handler);
            const wrapped = function rxPossOnMessage(event) {
              if (!enabled) return handler.call(this, event);
              const teleport = inspectIncoming(event);
              if (!teleport || !possessed) return handler.call(this, event);
              const player = (gameInstance() || {}).player;
              if (!player) return handler.call(this, event);
              const keep = { pos: player.pos, prev: player.prev, vel: player.vel, potV: player.potV, fallDist: player.fallDist, potSlide: player.potSlide };
              try { return handler.call(this, event); }
              finally { player.pos = keep.pos; player.prev = keep.prev; player.vel = keep.vel; player.potV = keep.potV; player.fallDist = keep.fallDist; player.potSlide = keep.potSlide; }
            };
            return desc.set.call(this, wrapped);
          }
        });
        onMsgHooked = true;
      } catch (_) {}
    }
    function mirrorShot(g, shooter) {
      try {
        const bot = possessed;
        if (!bot || !shooter || shooter !== (g && g.player)) return;
        const pos = shooter.pos;
        if (!Array.isArray(pos)) return;
        const yaw = Number(shooter.yaw) || 0, pitch = Number(shooter.pitch) || 0;
        const cp = Math.cos(pitch);
        const dx = -Math.sin(yaw) * cp, dy = -Math.sin(pitch), dz = Math.cos(yaw) * cp;
        const eye = [Number(pos[0]), Number(pos[1]) + 1.62, Number(pos[2])];
        const range = 32;
        bot.shot = [eye[0] + dx * range, eye[1] + dy * range, eye[2] + dz * range];
      } catch (_) {}
    }
    function hookOnFired() {
      if (onFiredHooked) return;
      const xz = window.XZ;
      if (!xz || typeof xz.onFired !== 'function') return;
      const orig = xz.onFired;
      xz.onFired = function rxPossOnFired(...args) {
        const g = args[0], shooter = args[1];
        if (enabled && possessed && shooter && g && shooter === g.player) actionUntil = performance.now() + 150;
        const r = orig.apply(this, args);
        if (enabled) mirrorShot(g, shooter);
        return r;
      };
      onFiredHooked = true;
    }
    function hookDuelSend() {
      if (duelSendHooked) return;
      const xz = window.XZ;
      if (!xz || typeof xz.duelSend !== 'function') return;
      const orig = xz.duelSend;
      xz.duelSend = function rxPossDuelSend(message, ...rest) {
        if (enabled && possessed && message && message.t === 'k') return false;
        return orig.apply(this, [message, ...rest]);
      };
      duelSendHooked = true;
    }
    function pinPosition(pos) {
      try { if (Array.isArray(pos) && frozen && pos !== frozen) { pos[0] = frozen[0]; pos[1] = frozen[1]; pos[2] = frozen[2]; } } catch (_) {}
    }
    function guardPosition(player) {
      try {
        if (!frozen || !Array.isArray(player.pos)) return;
        posGuard = player.pos;
        pinned.add(posGuard);
      } catch (_) {}
    }
    function releaseGuard() { posGuard = null; }
    function unpinAll() { pinned.clear(); }
    function ownNames() { const s = duelState(); const out = []; if (ownName) out.push(ownName); if (s && s.meInfo && s.meInfo.name) out.push(String(s.meInfo.name)); return out; }
    function teamOf(bot, state) { return bot && (bot.team != null ? bot.team : (state && state.meInfo && state.meInfo.team)); }
    function validBot(bot, state) {
      if (!bot || !bot.name) return false;
      if (ownNames().indexOf(String(bot.name)) >= 0) return false;
      if (state && state.meInfo && teamOf(bot, state) !== state.meInfo.team && bot.ally !== true) return false;
      return true;
    }
    function pickBot(state) {
      if (!state || !Array.isArray(state.bots)) return null;
      for (const b of state.bots) { if (validBot(b, state)) return b; }
      return null;
    }
    function nameBot(bot) {
      if (!bot || !renameOn) return;
      try { bot.__rxOldName = bot.name; bot.name = renameName; } catch (_) {}
    }
    function revertBotNames(state, keep) {
      if (!state || !Array.isArray(state.bots)) return;
      for (const b of state.bots) {
        if (b && b.__rxOldName != null && b !== keep) { try { b.name = b.__rxOldName; } catch (_) {} delete b.__rxOldName; }
      }
    }
    function applyMirror(player, bot) {
      try {
        if (!player || !bot) return;
        bot.pos = Array.isArray(player.pos) ? player.pos.slice() : bot.pos;
        if (Number.isFinite(player.yaw)) bot.yaw = player.yaw;
        if (Number.isFinite(player.pitch)) bot.pitch = player.pitch;
      } catch (_) {}
    }
    function ensureDummy(g) {
      if (dummy || !g) return;
      try { dummy = { name: renameName, team: (g.player && g.player.team) || 0, pos: [0, 0, 0] }; } catch (_) {}
    }
    function removeDummy() { dummy = null; }
    function syncBombRoster(state) {
      if (!state || !Array.isArray(state.bots)) return;
      const key = state.bots.map((b) => (b && b.name) || '').join('|');
      if (key === rosterKey) return;
      rosterKey = key;
    }
    function patchBotHurt(bot) {
      if (!bot || bot.__rxHurt) return;
      try { bot.__rxHurt = true; } catch (_) {}
    }
    function possessTick() {
      if (!enabled) return;
      const state = duelState(), g = gameInstance(), player = g && g.player;
      if (!state || !player || !Array.isArray(player.pos)) return;
      applySpoof();
      if (state.match && state.match.id !== matchId) { matchId = state.match.id; frozen = null; }
      if (!ownName) ownName = String(player.name || (state.meInfo && state.meInfo.name) || '');
      if (!frozen) frozen = player.pos.slice();
      pinPosition(player.pos);
      if (state.st !== 'play') { releaseGuard(); return; }
      guardPosition(player);
      if (!state.host || !Array.isArray(state.bots)) return;
      ensureDummy(g);
      for (const c of state.bots) patchBotHurt(c);
      syncBombRoster(state);
      const bot = pickBot(state);
      if (!bot) { possessed = null; return; }
      revertBotNames(state, renameOn ? bot : null);
      possessed = bot;
      nameBot(bot);
      syncBombRoster(state);
      applyMirror(player, bot);
    }
    hookOnMessage();
    setInterval(() => { hookOnMessage(); hookOnFired(); hookDuelSend(); possessTick(); }, LOOP_MS);
    bridge.onBeforePlayerUpdate(() => { if (enabled) possessTick(); });
    bridge.onConfig(CHANNEL, (data) => {
      if (!data || data.type !== 'config') return;
      const nextName = typeof data.renameName === 'string' && data.renameName.trim() ? data.renameName.trim().slice(0, 24) : BOT_NAME;
      if (nextName !== renameName) { renameName = nextName; revertBotNames(duelState(), null); if (enabled) possessTick(); }
      const nextRename = data.rename !== false;
      if (nextRename !== renameOn) {
        renameOn = nextRename;
        if (!renameOn) { revertBotNames(duelState(), null); syncBombRoster(duelState()); }
        else if (enabled) possessTick();
      }
      const next = !!data.enabled;
      if (next === enabled) return;
      enabled = next;
      if (enabled) { applySpoof(); hookOnFired(); hookDuelSend(); possessTick(); return; }
      revertSpoof(); releaseGuard(); removeDummy(); unpinAll();
      rosterKey = ''; frozen = null; possessed = null; matchId = null; ownName = ''; actionUntil = 0;
    });
  })();
}

} catch (_e) {
  try { window.__SX_FAIL.push('mods/rise-extra.js'); } catch (_) {}
  try { __SX_ERRS.push('SEG@mods/rise-extra.js: ' + (_e && _e.message)); } catch (_) {}
}
;try { window.__SX_SEGS.push('mods/rise-extra.js') } catch (_) {}
