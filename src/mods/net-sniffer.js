;window.__SXSEG='mods/net-sniffer.js';
/* ═══════════════════════════════════════════════════════════════════════════
 * Net Sniffer —— WebSocket 发包/收包嗅探与协议画像
 *
 * 背景（morluto/rea 静态逆向 + 线上端点探测）：
 *   服务端 xz.honghemc.cn:8443（Caddy 反代 + B站 toy-host SDK 的 opsg 签名：
 *   HTTP /api/* 加 pv/pt/ps 三参数，无法在客户端伪造）。
 *     - /api/health 无签名可读：rooms/running/proto/sessions
 *     - /api/gate   无签名可读：requireAccount/potato/videos/jump 配置
 *     - /ws         服务端权威房间（502 until 合法 hello 才转发）
 *     - /p2p        P2P 信令（host/join + WebRTC DataChannel）
 *     - xz2.honghemc.cn 是纯探测备机，任意路径返回 potato / probe=ok
 *   Integrity.reportWithin 在全部 44 个客户端脚本中无定义 -> hello 的 ic 恒 null。
 *
 * 本模块不主动攻击服务端，而是运行时截取所有 WebSocket 帧，做协议画像：
 *   帧类型频次、字段结构、首帧握手样本、可疑字段（客户端可控且被服务端信任的）。
 *   用于确认静态结论、发现运行时才出现的私有帧 / 新增校验字段。
 *
 * 契约：单文件双帧；通道 erosclient-* 前缀；全局 __erosclient* 前缀；
 *       defaultOn:false；零降级，不改任何现有模块的收发逻辑。
 * ═══════════════════════════════════════════════════════════════════════════ */
try {

const NS_ORIGIN = 'https://www.bilibilitoy.com';
const NS_PREFIX = '/toy/potatoepic/';
const NS_CH = 'erosclient-netsniff';
const NS_IS_GAME = /^(www\.)?(bilibilitoy\.com)$/.test(location.hostname)
  && String(location.pathname || '').indexOf(NS_PREFIX) === 0;

function nsFrame() {
  const list = document.querySelectorAll('iframe');
  for (let i = 0; i < list.length; i += 1) {
    try { if (String(list[i].src || '').indexOf(NS_PREFIX) >= 0) return list[i]; } catch (_) {}
  }
  return null;
}
function nsPost(frame, cfg) {
  if (!frame || !frame.contentWindow) return false;
  try { frame.contentWindow.postMessage(cfg, NS_ORIGIN); return true; } catch (_) { return false; }
}
function nsSetting(mod, key, fallback) {
  if (!mod || !Array.isArray(mod.settings)) return fallback;
  const s = mod.settings.find((x) => x && x.k === key);
  return s ? s.v : fallback;
}

/* ═══════════════════════════ 父帧：面板模块注册 ═══════════════════════════ */
if (typeof register === 'function' && !NS_IS_GAME) {
  const NS_DEF = { enabled: false, capture: true, maxFrames: 200, maxSample: 12 };

  register({
    game: 'potatoepic',
    name: 'Net Sniffer',
    desc: 'WebSocket 发包/收包嗅探与协议画像（只读，默认关）',
    cat: 'Misc',
    nm: { l: 'netsniff', ls: 'net sniffer', n: 'NetSniffer', ns: 'Net Sniffer' },
    alias: ['网络嗅探', '抓包', '协议分析', 'NetSniffer'],
    defaultOn: false,
    settings: [
      { t: 'b', n: 'Master', k: 'enabled', d: '总开关（开启后 hook WebSocket 收发，只读不影响游戏）', v: 0 },
      { t: 'b', n: 'Capture Frames', k: 'capture', d: '记录帧样本与字段结构', v: 1 },
      { t: 's', n: 'Max Frames', k: 'maxFrames', d: '环形缓冲帧数上限', v: 200, min: 20, max: 2000, step: 20 },
      { t: 's', n: 'Max Sample', k: 'maxSample', d: '每种帧类型保留的字段样本数', v: 12, min: 1, max: 60, step: 1 }
    ],
    renderOrder: 47,
    onEnable() { NS_DEF.enabled = true; nsSync(getMod('Net Sniffer')); },
    onRender() { nsSync(getMod('Net Sniffer')); }
  });

  let nsLastKey = '', nsLastAt = 0;
  function nsSync(mod) {
    if (!mod) return;
    const now = performance.now();
    const cfg = {
      channel: NS_CH, type: 'config',
      enabled: !!mod.on,
      capture: !!nsSetting(mod, 'capture', 1),
      maxFrames: Math.max(20, Math.min(2000, Number(nsSetting(mod, 'maxFrames', 200)) || 200)),
      maxSample: Math.max(1, Math.min(60, Number(nsSetting(mod, 'maxSample', 12)) || 12))
    };
    const key = JSON.stringify(cfg);
    if (key === nsLastKey && now - nsLastAt < 500) return;
    if (!nsPost(nsFrame(), cfg)) return;
    nsLastKey = key; nsLastAt = now;
  }

  /* 诊断出口 */
  try {
    window.__erosclientNetSniff = {
      port: NS_CH, channel: NS_CH, config: NS_DEF, post: nsPost, frame: nsFrame
    };
  } catch (_) {}
  try {
    window.addEventListener('message', (event) => {
      if (event.origin !== NS_ORIGIN) return;
      const d = event.data;
      if (!d || d.channel !== NS_CH || d.type !== 'report') return;
      const bus = window.__erosclientNetSniff;
      if (bus) bus.report = d;
    });
  } catch (_) {}
} /* end parent frame */

/* ═══════════════════════════ 游戏帧：WebSocket hook ═══════════════════════════ */
if (NS_IS_GAME && window.ErosClientGame && window.ErosClientGame.game === 'potatoepic') {
  nsInstallGame();
}

function nsInstallGame() {
  const bridge = window.ErosClientGame;
  const CFG = { enabled: false, capture: true, maxFrames: 200, maxSample: 12 };
  const S = {
    sockets: new Set(), hooked: 0,
    tx: 0, rx: 0, txBytes: 0, rxBytes: 0,
    frames: [],                 // 环形缓冲：最近 N 帧
    types: Object.create(null), // 帧类型 -> { tx, rx, samples: [] }
    handshake: [],              // 首帧样本（hello/host/join/login）
    firstAt: 0, lastReport: 0
  };

  function safeStr(v) {
    if (typeof v === 'string') return v;
    try { return JSON.stringify(v); } catch (_) { return String(v); }
  }
  function shapeOf(obj, depth) {
    if (depth > 2 || obj === null || typeof obj !== 'object') return typeof obj;
    if (Array.isArray(obj)) return obj.length ? ['array', shapeOf(obj[0], depth + 1)] : 'array[]';
    const out = {};
    const keys = Object.keys(obj);
    for (let i = 0; i < Math.min(keys.length, 24); i += 1) out[keys[i]] = shapeOf(obj[keys[i]], depth + 1);
    return out;
  }
  function classify(raw) {
    let obj = null, kind = 'binary';
    if (typeof raw === 'string') {
      try { obj = JSON.parse(raw); kind = 'json'; } catch (_) { kind = 'text'; }
    } else if (raw && (raw.data !== undefined)) {
      return classify(raw.data);
    } else if (raw && raw.byteLength !== undefined) {
      kind = 'binary';
    }
    const t = obj && typeof obj === 'object' && typeof obj.t === 'string' ? obj.t : kind;
    return { t, obj, kind };
  }
  function record(dir, raw) {
    if (!CFG.enabled || !CFG.capture) return;
    const c = classify(raw);
    const now = Date.now();
    if (!S.firstAt) S.firstAt = now;
    if (dir === 'tx') { S.tx += 1; } else { S.rx += 1; }
    try {
      const bytes = typeof raw === 'string' ? raw.length : (raw && raw.byteLength) || 0;
      if (dir === 'tx') S.txBytes += bytes; else S.rxBytes += bytes;
    } catch (_) {}

    let bucket = S.types[c.t];
    if (!bucket) { bucket = S.types[c.t] = { t: c.t, tx: 0, rx: 0, samples: [] }; }
    if (dir === 'tx') bucket.tx += 1; else bucket.rx += 1;
    if (c.obj && bucket.samples.length < CFG.maxSample) {
      bucket.samples.push({ dir, shape: shapeOf(c.obj, 0), sample: c.obj });
    }
    if (/^(hello|host|join|login|hosted|joined)$/.test(c.t) && S.handshake.length < 20) {
      S.handshake.push({ dir, t: c.t, sample: c.obj });
    }
    S.frames.push({ dir, t: c.t, len: typeof raw === 'string' ? raw.length : (raw && raw.byteLength) || 0, at: now });
    const over = S.frames.length - CFG.maxFrames;
    if (over > 0) S.frames.splice(0, over);
  }

  function hookSocket(ws) {
    if (!ws || S.sockets.has(ws)) return;
    S.sockets.add(ws);
    try {
      let url = '';
      try { url = String(ws.url || ''); } catch (_) {}
      S.lastUrl = url;
      const rawSend = ws.send;
      if (typeof rawSend === 'function' && !rawSend.__nsHooked) {
        const patched = function nsSend(data) {
          record('tx', data);
          return rawSend.apply(this, arguments);
        };
        try { Object.defineProperty(patched, '__nsHooked', { value: true }); } catch (_) {}
        try { ws.send = patched; S.hooked += 1; } catch (_) {}
      }
      /* 收包必须走独立 addEventListener：游戏在 new WebSocket 之后才同步赋值
       * ws.onmessage（net.js / p2p.js 均如此），构造瞬间包 onmessage 会拿到 null；
       * 之后 scanSockets 又因为 S.sockets.has(ws) 提前 return，旧实现实际收包恒 0。
       * 独立 listener 不受游戏后续覆盖 onmessage / 重连影响。 */
      if (typeof ws.addEventListener === 'function') {
        const onMsg = function nsRx(ev) {
          try { record('rx', ev && ev.data); } catch (_) {}
        };
        try { ws.addEventListener('message', onMsg); S.hooked += 1; } catch (_) {}
      } else if (typeof ws.onmessage === 'function' && !ws.onmessage.__nsHooked) {
        /* 兜底：仅用于没有 EventTarget 的 mock / 老环境 */
        const rawHandler = ws.onmessage;
        const patchedMsg = function nsOnMessage(ev) {
          try { record('rx', ev && ev.data); } catch (_) {}
          return rawHandler.apply(this, arguments);
        };
        try { Object.defineProperty(patchedMsg, '__nsHooked', { value: true }); } catch (_) {}
        try { ws.onmessage = patchedMsg; S.hooked += 1; } catch (_) {}
      }
    } catch (_) {}
  }

  function scanSockets() {
    const WS = window.WebSocket;
    if (!WS) return;
    /* 拦截构造函数，抓未来所有 WebSocket（含 NetRoom / P2P 信令） */
    if (!WS.__nsPatched) {
      try {
        const Native = WS;
        function NsWS(url, protocols) {
          const inst = protocols === undefined ? new Native(url) : new Native(url, protocols);
          hookSocket(inst);
          return inst;
        }
        NsWS.prototype = Native.prototype;
        Object.keys(Native).forEach((k) => { try { NsWS[k] = Native[k]; } catch (_) {} });
        try { Object.defineProperty(NsWS, '__nsPatched', { value: true }); } catch (_) {}
        try { window.WebSocket = NsWS; } catch (_) {}
      } catch (_) {}
    }
    /* 兜底：从已知游戏对象反查已存在的 socket */
    try {
      const g = window.game || null;
      if (g && g.net && g.net.ws) hookSocket(g.net.ws);
      if (g && g.p2pHost && g.p2pHost.ws) hookSocket(g.p2pHost.ws);
      if (g && g.p2pGuest && g.p2pGuest.ws) hookSocket(g.p2pGuest.ws);
      if (g && g.p2pGuest && g.p2pGuest.link && g.p2pGuest.link.ws) hookSocket(g.p2pGuest.link.ws);
    } catch (_) {}
  }

  function report() {
    const types = {};
    for (const k of Object.keys(S.types)) {
      const b = S.types[k];
      types[k] = { tx: b.tx, rx: b.rx, sampleCount: b.samples.length, sample: b.samples[0] || null };
    }
    return {
      ver: '1.0.0', enabled: !!CFG.enabled, cfg: { ...CFG },
      sockets: S.sockets.size, hooked: S.hooked,
      tx: S.tx, rx: S.rx, txBytes: S.txBytes, rxBytes: S.rxBytes,
      lastUrl: S.lastUrl || '', types, handshake: S.handshake.slice(0, 20),
      recent: S.frames.slice(-Math.min(40, CFG.maxFrames)),
      at: Date.now()
    };
  }
  function postReport() {
    const now = Date.now();
    if (now - S.lastReport < 1000) return;
    S.lastReport = now;
    try { window.parent.postMessage({ channel: NS_CH, type: 'report', ...report() }, '*'); } catch (_) {}
  }
  function applyConfig(d) {
    if (!d || d.type !== 'config') return;
    const was = CFG.enabled;
    CFG.enabled = !!d.enabled;
    CFG.capture = !!d.capture;
    CFG.maxFrames = Math.max(20, Math.min(2000, Number(d.maxFrames) || 200));
    CFG.maxSample = Math.max(1, Math.min(60, Number(d.maxSample) || 12));
    if (!was && CFG.enabled) scanSockets();
  }
  try { bridge.onConfig(NS_CH, applyConfig); } catch (_) {}
  try {
    window.addEventListener('message', (event) => {
      try {
        const d = event && event.data;
        if (!d || d.channel !== NS_CH || d.type !== 'config') return;
        applyConfig(d);
      } catch (_) {}
    });
  } catch (_) {}

  try {
    Object.defineProperty(window, '__erosclientNetSniff', {
      value: {
        channel: NS_CH, report, scanSockets, hookSocket, record,
        dump() { return JSON.stringify(report(), null, 2); },
        CFG
      },
      configurable: false, enumerable: false, writable: false
    });
  } catch (_) {}

  const timer = setInterval(() => {
    try { scanSockets(); } catch (_) {}
    try { if (CFG.enabled) postReport(); } catch (_) {}
  }, 200);
  try { window.addEventListener('beforeunload', () => clearInterval(timer)); } catch (_) {}
} /* end game frame install */

} catch (_e) {
  try { window.__SX_FAIL.push('mods/net-sniffer.js'); } catch (_) {}
  try { __SX_ERRS.push('SEG@mods/net-sniffer.js: ' + (_e && _e.message)); } catch (_) {}
}
;try { window.__SX_SEGS.push('mods/net-sniffer.js') } catch (_) {}
