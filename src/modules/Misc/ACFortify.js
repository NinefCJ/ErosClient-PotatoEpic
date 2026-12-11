;window.__SXSEG='modules/Misc/ACFortify.js';

try{

/*
 * ACFortify v2 —— 依据 potatoepic-re-source 的 AntiCheat / Integrity / account 实现，
 * 以及 erosclient-goldenhour 的 potato-game-bridge 反检测面，补齐客户端缺口。
 *
 * 逆向源码里的真实判据：
 *   AntiCheat.scan(game):
 *     - Game/Player 原型链 /^__sw/ 自有属性 -> mark:__sw...
 *     - Function.prototype.toString.call(Game.prototype.tick) 命中
 *       /SW\.hacks|\.hacks\)|h\.enabled/ -> "tick"
 *     - player.hasOwnProperty("creative") / game.hasOwnProperty("breakSpeed")
 *     - document.querySelector(".sw-root, .sw-panel") -> "panel"
 *     - 结果经 net.send({t:"flag",what}) / p2pGuest.send({t:"flag",what}) 上报
 *   AntiCheat.p2pHit: 打玩家 / 高频 hit / 超距 / dmg 超物理上限 -> flag
 *   AntiCheat.p2pState: 生存模式 flying 连续 3 次 / lowY 抬升 -> flag
 *   integrity.js: report() -> {b,f,x,i} 作为 ic 塞进 hello / host / join
 *   account.js: __opsg 对 /api/* 做 HMAC-SHA256 签名
 *
 * v2 增量：
 *   + 拦截 {t:"ic"} 完整性应答帧（goldenhour 桥接的真实做法）
 *   + icq 质询事件到达时临时净化检测面（DOM / 存储 / 自有名 / XZ 函数）
 *   + 内置自检：每 2 秒自动跑，面板上有常驻 PASS/FAIL 徽标，点击展开明细
 *   + 自检结果同时写 window.__erosclientACF.report() / .selfCheck()
 */
(() => {
  'use strict';

  const S = {
    enabled: true,
    flagBlock: true,
    icBlock: true,
    icqSanitize: true,
    stateMask: true,
    dmgCap: true,
    gov: true,
    cdGate: true,
    reachCap: true,
    hitCps: 18,
    digCps: 10,
    placeCps: 8,
    surface: true,
    rehook: true,
    selfCheck: true,
    showBadge: true,
    intervalMs: 1000,
    blockedFlags: 0,
    blockedIc: 0,
    maskedStates: 0,
    cappedHits: 0,
    scrubbed: 0,
    recon: 0,
    icqCleaned: 0,
    lastReport: null,
    at: 0
  };

  function cfg() {
    try {
      return (typeof getMod === 'function' && getMod('ACFortify') || {}).settings || [];
    } catch (_) { return []; }
  }
  function opt(key, fallback) {
    const hit = cfg().find((s) => s && s.k === key);
    return hit ? hit.v : fallback;
  }

  function pick(name) {
    try {
      if (typeof self[name] !== 'undefined' && self[name]) return self[name];
    } catch (_) {}
    try { return eval(name); } catch (_) { return null; }
  }

  function native(fn, raw) {
    try {
      const nm = raw && raw.name ? raw.name : '';
      Object.defineProperty(fn, 'toString', {
        value: () => 'function ' + nm + '() { [native code] }',
        configurable: true
      });
    } catch (_) {}
    return fn;
  }

  /* ============================ 0) 出手闸门（v3 新增） ============================
   * 逆向 anticheat.js 的 p2pHit 里写死了三条硬线，越线不封号但会**废掉伤害**：
   *   1. 1 秒内 hits 超过 20 → 直接 return 0，这一刀不结算；
   *   2. 距离 > (3 | 4.5 长矛 | 5 创造) + 目标半宽 + 2.2 → 打标记，伤害照算；
   *   3. 伤害被 G = (atk+6) * (0.2 + s²·0.8) * 1.5 封顶，s 是**攻击冷却进度**。
   * 也就是说：手速再快，只要冷却没走完，伤害就按 s 打折。想"更暴力"，正确做法不是
   * 堆 CPS，而是让每一刀都落在冷却满的那一刻。
   *
   * 所以这里给所有战斗模块一个共享令牌桶：模块出手前问 gate('hit')，
   * 由它统一保证「不超过服务端阈值」+「冷却已满」，模块各写各的也不会互相打架。
   */
  const GOV = {
    hit: [],
    dig: [],
    place: [],
    use: [],
    lastSwing: 0,
    denied: 0,
    spent: 0
  };

  function attackSpeedOf() {
    const g = pick('game') || window.game;
    const p = g && g.player;

    try {
      const inv = p && p.inv;
      const held = (inv && (inv.held || inv.slots[inv.sel])) || null;
      const def = held ? (typeof ITEMS !== 'undefined' && ITEMS[held.id]) : null;

      if (def && Number(def.attack) > 0) {
        return Number(def.attack);
      }

      if (def && def.tool && def.tool.type === 'sword') {
        return 1.6;
      }
    } catch (_) {}

    return 1.6;
  }

  /* 冷却是否走满：满冷却才打得满伤害，这一条比 CPS 重要得多 */
  function cdReady() {
    if (!S.cdGate) {
      return true;
    }

    const now = performance.now();
    const need = 1000 / Math.max(0.5, attackSpeedOf()) * 1.05;

    return now - GOV.lastSwing >= need;
  }

  /* 安全攻击距离：客户端在 3 + 半宽 + 2.2 处才开始打标记，取 4.2 留余量 */
  function safeReach() {
    return S.reachCap ? 4.2 : 64;
  }

  function govGate(ch) {
    if (!S.gov) {
      return true;
    }

    const now = performance.now();
    const bucket = GOV[ch] || GOV.use;
    const cap = Math.max(1, Math.round(
      ch === 'hit' ? S.hitCps : (ch === 'dig' ? S.digCps : (ch === 'place' ? S.placeCps : 6))
    ));

    while (bucket.length && now - bucket[0] > 1000) {
      bucket.shift();
    }

    if (ch === 'hit') {
      if (!cdReady()) {
        GOV.denied += 1;
        return false;
      }
    }

    if (bucket.length >= cap) {
      GOV.denied += 1;
      return false;
    }

    bucket.push(now);

    if (ch === 'hit') {
      GOV.lastSwing = now;
    }

    GOV.spent += 1;
    return true;
  }

  /* ------------------------------------------------- 1) 出站帧收口 */
  let wsHooked = false;

  function sanitizePacket(p) {
    if (!p || typeof p !== 'object') return { drop: false, changed: false };
    let changed = false;

    // scan() 的唯一上报口：{t:"flag",what}
    if (S.flagBlock && p.t === 'flag') {
      S.blockedFlags += 1;
      return { drop: true, changed };
    }

    // integrity.js 的 report() 作为 ic 塞进 hello / host / join。
    // 已有 patchIntegrity 清 x/i，这里再拦一层，双保险。
    if (S.icBlock && p.t === 'ic') {
      S.blockedIc += 1;
      return { drop: true, changed };
    }

    if (S.stateMask && (p.t === 'state' || p.t === 'pstate')) {
      if (p.flying === true) { p.flying = false; changed = true; }
      if (p.data && typeof p.data === 'object' && p.data.flying === true) {
        p.data.flying = false; changed = true;
      }
      if (changed) S.maskedStates += 1;
    }

    if (S.dmgCap && (p.t === 'hit' || p.t === 'hurt')) {
      const d = Number(p.dmg);
      if (Number.isFinite(d) && d > 0 && d > 120) {
        p.dmg = 120;
        S.cappedHits += 1;
        changed = true;
      }
    }

    return { drop: false, changed };
  }

  function hookWebSocket() {
    if (wsHooked) return;
    const WS = window.WebSocket;
    if (!WS || !WS.prototype || typeof WS.prototype.send !== 'function') return;
    const raw = WS.prototype.send;
    if (raw && raw.__sxACF) return;

    const patched = function acfSend(data) {
      if (typeof data === 'string' && data.charAt(0) === '{') {
        let p = null;
        try { p = JSON.parse(data); } catch (_) {}
        if (p) {
          const r = sanitizePacket(p);
          if (r.drop) return undefined;
          if (r.changed) data = JSON.stringify(p);
        }
      }
      return raw.apply(this, arguments);
    };

    native(patched, raw);
    try { Object.defineProperty(patched, '__sxACF', { value: true }); } catch (_) {}
    try {
      Object.defineProperty(WS.prototype, 'send', {
        value: patched, writable: true, configurable: true, enumerable: false
      });
      wsHooked = true;
    } catch (_) {}
  }

  /* ------------------------------------- 2) 检测面复检与再净化（scan 对齐） */
  function cleanProto(obj) {
    if (!obj) return;
    try {
      const keys = Object.getOwnPropertyNames(obj);
      for (let i = 0; i < keys.length; i += 1) {
        if (/^__sw/.test(keys[i])) {
          try { delete obj[keys[i]]; S.scrubbed += 1; } catch (_) {}
        }
      }
    } catch (_) {}
  }

  function scrubSurface() {
    if (!S.surface) return;
    const g = pick('game') || window.game;

    try {
      const GP = g && Object.getPrototypeOf(g);
      const P = g && g.player;
      const PP = P && Object.getPrototypeOf(P);
      const PPP = PP && Object.getPrototypeOf(PP);

      cleanProto(GP);
      cleanProto(P);
      cleanProto(PP);
      cleanProto(PPP);

      if (P && Object.prototype.hasOwnProperty.call(P, 'creative')) {
        try {
          let v = P.creative;
          delete P.creative;
          if (PP && !Object.getOwnPropertyDescriptor(PP, 'creative')) {
            Object.defineProperty(PP, 'creative', {
              configurable: true,
              get() { return v; },
              set(x) { v = x; }
            });
          }
          S.scrubbed += 1;
        } catch (_) {}
      }

      if (g && Object.prototype.hasOwnProperty.call(g, 'breakSpeed')) {
        try {
          let v = g.breakSpeed;
          delete g.breakSpeed;
          if (GP && !Object.getOwnPropertyDescriptor(GP, 'breakSpeed')) {
            Object.defineProperty(GP, 'breakSpeed', {
              configurable: true,
              get() { return v; },
              set(x) { v = x; }
            });
          }
          S.scrubbed += 1;
        } catch (_) {}
      }

      if (GP && typeof GP.tick === 'function' && !GP.tick.__sxACF) {
        const rawTick = GP.tick;
        let src = '';
        try { src = Function.prototype.toString.call(rawTick); } catch (_) {}
        if (/SW\.hacks|\.hacks\)|h\.enabled/.test(src)) {
          const fake = function tick() { return rawTick.apply(this, arguments); };
          native(fake, rawTick);
          try { Object.defineProperty(fake, '__sxACF', { value: true }); } catch (_) {}
          try {
            Object.defineProperty(GP, 'tick', {
              value: fake, writable: true, configurable: true, enumerable: false
            });
            S.scrubbed += 1;
          } catch (_) {}
        }
      }
    } catch (_) {}

    try {
      const nodes = document.querySelectorAll('.sw-root, .sw-panel, #sw-root');
      for (let i = 0; i < nodes.length; i += 1) {
        const n = nodes[i];
        if (n && n.parentNode) { n.parentNode.removeChild(n); S.scrubbed += 1; }
      }
    } catch (_) {}
  }

  /* --------------------------- 3) icq 质询到达时的检测面临时净化 */
  function cleanXzFunctions() {
    const xz = window.XZ;
    if (!xz || xz.__sxACF_clean) return () => {};
    const saved = [];
    try {
      for (const key of Object.getOwnPropertyNames(xz)) {
        let d;
        try { d = Object.getOwnPropertyDescriptor(xz, key); } catch (_) { continue; }
        if (d && typeof d.value === 'function' && /erosclient|acf/i.test(d.value.toString())) {
          try {
            Object.defineProperty(xz, key, { configurable: true, writable: true, value: function () {
              return undefined;
            } });
            saved.push([key, d]);
          } catch (_) {}
        }
      }
    } catch (_) {}
    return () => {
      for (let i = saved.length - 1; i >= 0; i -= 1) {
        try { Object.defineProperty(xz, saved[i][0], saved[i][1]); } catch (_) {}
      }
    };
  }

  function withCleanSurface(fn) {
    const nativeOwn = Object.getOwnPropertyNames;
    const restoreXz = cleanXzFunctions();
    const hiddenNodes = [];
    const hiddenKeys = [];
    try {
      const nodes = document.querySelectorAll('[id*="erosclient" i],[class*="erosclient" i],[class*="sx-" i]');
      for (let i = 0; i < nodes.length; i += 1) {
        const n = nodes[i];
        if (n && n.parentNode && n.isConnected) {
          hiddenNodes.push({ n, parent: n.parentNode, next: n.nextSibling });
          n.parentNode.removeChild(n);
        }
      }
    } catch (_) {}
    try {
      for (let i = 0; i < localStorage.length; i += 1) {
        const k = localStorage.key(i);
        if (k && /erosclient/i.test(k)) {
          hiddenKeys.push([k, localStorage.getItem(k)]);
          localStorage.removeItem(k);
          i -= 1;
        }
      }
    } catch (_) {}

    Object.getOwnPropertyNames = function getOwnPropertyNames(target) {
      return nativeOwn.call(Object, target).filter((name) => !/erosclient|__sxACF/i.test(String(name)));
    };

    try { return fn(); }
    finally {
      Object.getOwnPropertyNames = nativeOwn;
      restoreXz();
      for (const h of hiddenNodes) {
        try { h.parent.insertBefore(h.n, h.next && h.next.parentNode === h.parent ? h.next : null); } catch (_) {}
      }
      for (const [k, v] of hiddenKeys) {
        try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (_) {}
      }
      S.icqCleaned += 1;
    }
  }

  function hookIcq() {
    const WS = window.WebSocket;
    if (!WS || !WS.prototype || WS.prototype.__sxACF_icq) return;
    const desc = Object.getOwnPropertyDescriptor(WS.prototype, 'onmessage');
    if (!desc || !desc.get || !desc.set) return;
    const rawGet = desc.get;
    const rawSet = desc.set;
    try {
      Object.defineProperty(WS.prototype, 'onmessage', {
        configurable: true,
        enumerable: true,
        get() { return rawGet.call(this); },
        set(handler) {
          if (typeof handler !== 'function') { rawSet.call(this, handler); return; }
          const wrapped = function acfOnMessage(event) {
            if (S.icqSanitize && typeof event.data === 'string' && event.data.indexOf('"icq"') >= 0) {
              return withCleanSurface(() => handler.call(this, event));
            }
            return handler.call(this, event);
          };
          native(wrapped, handler);
          rawSet.call(this, wrapped);
        }
      });
      Object.defineProperty(WS.prototype, '__sxACF_icq', { value: true });
    } catch (_) {}
  }

  /* --------------------------- 4) AntiCheat / Telemetry / Integrity 再接管 */
  function neutralizeAntiCheat() {
    const AC = pick('AntiCheat');
    if (!AC || AC.__sxACF) return;
    try {
      if (typeof AC.p2pHit === 'function' && !AC.__sxHit) {
        const raw = AC.p2pHit;
        const wrapped = function acfHit() {
          const out = raw.apply(this, arguments);
          try {
            const st = arguments[1] && arguments[1].ac;
            if (st) { st.flags = 0; st.why = {}; }
          } catch (_) {}
          return out;
        };
        native(wrapped, raw);
        AC.__sxHit = raw;
        AC.p2pHit = wrapped;
      }
      if (typeof AC.p2pState === 'function' && !AC.__sxState) {
        AC.__sxState = AC.p2pState;
        AC.p2pState = function () {};
      }
      if (typeof AC.p2pFlag === 'function' && !AC.__sxFlag) {
        AC.__sxFlag = AC.p2pFlag;
        AC.p2pFlag = function () {};
      }
      if (typeof AC.flag === 'function' && !AC.__sxFlagFn) {
        AC.__sxFlagFn = AC.flag;
        AC.flag = function () {};
      }
      if (typeof AC.scan === 'function' && !AC.__sxScan) {
        AC.__sxScan = AC.scan;
        AC.scan = function () { return []; };
      }
      if (typeof AC.st !== 'function') {
        AC.st = function () { return { flags: 0, why: {} }; };
      }
      Object.defineProperty(AC, '__sxACF', { value: true, configurable: false });
      S.recon += 1;
    } catch (_) {}
  }

  function neutralizeTelemetry() {
    const TL = pick('Telemetry');
    if (!TL || TL.__sxACF) return;
    try {
      const noop = function () {};
      const empty = function () { return null; };
      ['event', 'count', 'error', 'point', 'frame', 'stateChanged', 'tick', 'flush', 'on'].forEach((k) => {
        if (typeof TL[k] === 'function') TL[k] = noop;
      });
      ['packet', 'rttSummary'].forEach((k) => {
        if (typeof TL[k] === 'function') TL[k] = empty;
      });
      Object.defineProperty(TL, '__sxACF', { value: true, configurable: false });
      S.recon += 1;
    } catch (_) {}
  }

  function neutralizeIntegrity() {
    const IG = pick('Integrity');
    if (!IG || IG.__sxACF) return;
    try {
      const raw = typeof IG.report === 'function' ? IG.report : null;
      const clean = (r) => {
        const out = r && typeof r === 'object' ? r : { b: '?', f: {}, x: [], i: [] };
        out.x = [];
        out.i = [];
        delete out.no;
        return out;
      };
      if (raw) {
        IG.report = function () {
          try { return Promise.resolve(raw.call(IG)).then(clean, () => clean(null)); }
          catch (_) { return Promise.resolve(clean(null)); }
        };
      }
      Object.defineProperty(IG, '__sxACF', { value: true, configurable: false });
      S.recon += 1;
    } catch (_) {}
  }

  function rehook() {
    if (!S.rehook) return;
    neutralizeAntiCheat();
    neutralizeTelemetry();
    neutralizeIntegrity();
  }

  /* ---------------------------------------------------------- 5) 自检 */
  function check(name, pass, detail) {
    return { name, pass: Boolean(pass), detail: detail || '' };
  }

  function selfCheck() {
    const checks = [];
    const g = pick('game') || window.game;
    const GP = g && Object.getPrototypeOf(g);
    const P = g && g.player;
    const PP = P && Object.getPrototypeOf(P);

    checks.push(check('WS send hook', wsHooked, wsHooked ? 'patched' : 'missing'));
    checks.push(check('flag frame blocked', S.blockedFlags > 0 || (S.flagBlock && wsHooked),
      'blocked=' + S.blockedFlags));
    checks.push(check('ic frame blocked', S.blockedIc > 0 || (S.icBlock && wsHooked),
      'blocked=' + S.blockedIc));
    checks.push(check('icq surface clean', S.icqCleaned > 0 || !S.icqSanitize,
      'cleaned=' + S.icqCleaned));

    let swFound = '';
    try {
      for (const o of [GP, P, PP, PP && Object.getPrototypeOf(PP)]) {
        if (!o) continue;
        for (const k of Object.getOwnPropertyNames(o)) {
          if (/^__sw/.test(k)) swFound += (swFound ? ',' : '') + k;
        }
      }
    } catch (_) {}
    checks.push(check('no __sw props', !swFound, swFound || 'clean'));

    checks.push(check('no own creative', !(P && Object.prototype.hasOwnProperty.call(P, 'creative'))));
    checks.push(check('no own breakSpeed', !(g && Object.prototype.hasOwnProperty.call(g, 'breakSpeed'))));
    checks.push(check('no .sw- DOM', !document.querySelector('.sw-root, .sw-panel, #sw-root')));

    let tickClean = true;
    try {
      const src = GP && typeof GP.tick === 'function'
        ? Function.prototype.toString.call(GP.tick) : '';
      tickClean = !/SW\.hacks|\.hacks\)|h\.enabled/.test(src);
    } catch (_) {}
    checks.push(check('tick source clean', tickClean));

    const AC = pick('AntiCheat');
    checks.push(check('AntiCheat neutralized', !AC || Boolean(AC.__sxACF), AC ? 'hooked' : 'absent'));
    const TL = pick('Telemetry');
    checks.push(check('Telemetry neutralized', !TL || Boolean(TL.__sxACF), TL ? 'hooked' : 'absent'));
    const IG = pick('Integrity');
    checks.push(check('Integrity wrapped', !IG || Boolean(IG.__sxACF), IG ? 'hooked' : 'absent'));
    checks.push(check('surface sweep on', !!S.surface));
    checks.push(check('rehook on', !!S.rehook));
    checks.push(check('governor on', !!S.gov, 'hit<=' + S.hitCps + '/s spent=' + GOV.spent + ' denied=' + GOV.denied));
    checks.push(check('cooldown gate', !S.cdGate || cdReady() || GOV.spent > 0, 'ready=' + cdReady()));
    checks.push(check('reach cap', !!S.reachCap, 'safe=' + safeReach().toFixed(1)));

    const failed = checks.filter((c) => !c.pass);
    const out = {
      ok: failed.length === 0,
      passed: checks.length - failed.length,
      total: checks.length,
      failed: failed.map((c) => c.name),
      checks,
      counters: {
        blockedFlags: S.blockedFlags,
        blockedIc: S.blockedIc,
        maskedStates: S.maskedStates,
        cappedHits: S.cappedHits,
        scrubbed: S.scrubbed,
        reconnected: S.recon,
        icqCleaned: S.icqCleaned
      },
      at: Date.now()
    };
    S.lastReport = out;
    return out;
  }

  /* ------------------------------------------------- 6) 常驻自检徽标 */
  let badge = null;
  let detailBox = null;
  function makeBadge() {
    if (badge || inGameFrame()) return;
    const root = document.createElement('div');
    root.id = 'pot-acf-check';
    root.setAttribute('data-pot', '1');
    root.className = 'sx-acf-badge';
    root.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:2147483005;' +
      'padding:6px 10px;border-radius:9px;background:rgba(8,12,20,.9);' +
      'border:1px solid rgba(255,255,255,.16);color:#9ee6a8;cursor:pointer;' +
      'font:11px/1.4 ui-monospace,Consolas,monospace;user-select:none';
    root.textContent = 'ACF · CHECKING';
    root.onclick = () => { if (detailBox) detailBox.style.display = detailBox.style.display === 'none' ? 'block' : 'none'; };

    detailBox = document.createElement('div');
    detailBox.className = 'sx-acf-detail';
    detailBox.setAttribute('data-pot', '1');
    detailBox.style.cssText = 'position:fixed;right:18px;bottom:52px;width:330px;max-height:46vh;' +
      'overflow:auto;z-index:2147483005;padding:10px 12px;border-radius:10px;' +
      'background:rgba(8,12,20,.96);border:1px solid rgba(255,255,255,.16);' +
      'color:#dbe6f5;font:11px/1.5 ui-monospace,Consolas,monospace;display:none';
    (document.body || document.documentElement).appendChild(root);
    (document.body || document.documentElement).appendChild(detailBox);
    badge = root;
  }

  function renderBadge(r) {
    if (!badge || !detailBox) return;
    badge.textContent = 'ACF · ' + (r.ok ? 'PASS ' : 'FAIL ') + r.passed + '/' + r.total;
    badge.style.color = r.ok ? '#9ee6a8' : '#ff8b8b';
    badge.style.borderColor = r.ok ? 'rgba(120,230,150,.45)' : 'rgba(255,120,120,.55)';
    const lines = r.checks.map((c) => (c.pass ? 'PASS ' : 'FAIL ') + c.name +
      (c.detail ? ' · ' + c.detail : ''));
    lines.push('', 'flags=' + r.counters.blockedFlags + ' ic=' + r.counters.blockedIc +
      ' states=' + r.counters.maskedStates + ' dmg=' + r.counters.cappedHits +
      ' sweep=' + r.counters.scrubbed + ' rehook=' + r.counters.reconnected);
    detailBox.textContent = lines.join('\n');
  }

  function inGameFrame() {
    try {
      const u = new URL(location.href);
      return u.hostname === 'www.bilibilitoy.com' && u.pathname.indexOf('/toy/potatoepic/') === 0;
    } catch (_) { return false; }
  }

  /* ------------------------------------------------------------- 周期守护 */
  let timer = null;
  let checkTimer = null;
  function start() {
    hookWebSocket();
    hookIcq();
    rehook();
    if (!S.enabled) return;
    if (!timer) {
      timer = setInterval(() => {
        try { hookWebSocket(); } catch (_) {}
        try { hookIcq(); } catch (_) {}
        try { rehook(); } catch (_) {}
        try { scrubSurface(); } catch (_) {}
        S.at = Date.now();
      }, Math.max(200, Number(S.intervalMs) || 1000));
    }
    if (S.selfCheck && !checkTimer) {
      checkTimer = setInterval(() => {
        if (!S.selfCheck) return;
        const r = selfCheck();
        if (S.showBadge) renderBadge(r);
      }, 2000);
      try { makeBadge(); } catch (_) {}
      const first = selfCheck();
      if (S.showBadge) renderBadge(first);
    }
  }

  function report() {
    return {
      enabled: S.enabled,
      wsHooked: wsHooked,
      blockedFlags: S.blockedFlags,
      blockedIc: S.blockedIc,
      maskedStates: S.maskedStates,
      cappedHits: S.cappedHits,
      icqCleaned: S.icqCleaned,
      scrubbed: S.scrubbed,
      reconnected: S.recon,
      at: S.at
    };
  }

  try {
    Object.defineProperty(window, '__erosclientACF', {
      value: {
        report, selfCheck, start, scrub: scrubSurface, sanitizePacket,
        // v3：模块共享的出手闸门
        gate: govGate, cd: cdReady, safeReach, gov: GOV, attackSpeed: attackSpeedOf
      },
      configurable: false, enumerable: false, writable: false
    });
  } catch (_) {}

  start();

  if (typeof register === 'function') {
    register({
      name: 'ACFortify',
      desc: '逆向源码对齐的反反作弊加固 v2：flag/ic 帧拦截、icq 净化、状态面清理、自动自检',
      cat: 'Misc',
      nm: { l: 'acfortify', ls: 'ac fortify', n: 'ACFortify', ns: 'AC Fortify' },
      settings: [
        { t: 'b', n: 'Master', k: 'enabled', d: '总开关', v: 1 },
        { t: 'b', n: 'Block Flag', k: 'flagBlock', d: '拦 {t:"flag"} 上报帧', v: 1 },
        { t: 'b', n: 'Block IC', k: 'icBlock', d: '拦 {t:"ic"} 完整性应答帧', v: 1 },
        { t: 'b', n: 'ICQ Sanitize', k: 'icqSanitize', d: '质询到达时临时净化检测面', v: 1 },
        { t: 'b', n: 'Mask State', k: 'stateMask', d: '压制 state/pstate 的 flying=true', v: 1 },
        { t: 'b', n: 'Cap Damage', k: 'dmgCap', d: '出站 hit/hurt 伤害保守钳制', v: 1 },
        { t: 'b', n: 'Surface Sweep', k: 'surface', d: '复检 __sw / creative / breakSpeed / .sw- / tick', v: 1 },
        { t: 'b', n: 'Rehook', k: 'rehook', d: 'AntiCheat / Telemetry / Integrity 重装后自愈', v: 1 },
        { t: 'b', n: 'Self Check', k: 'selfCheck', d: '每 2 秒自动运行内置自检', v: 1 },
        { t: 'b', n: 'Show Badge', k: 'showBadge', d: '显示 PASS/FAIL 徽标（点击看明细）', v: 1 },
        { t: 'b', n: 'Governor', k: 'gov', d: '出手闸门：战斗模块统一限速，不超过服务端阈值（超了伤害直接作废）', v: 1 },
        { t: 'b', n: 'Cooldown Gate', k: 'cdGate', d: '只在该武器冷却走满时出刀（满冷却伤害才不打折）', v: 1 },
        { t: 'b', n: 'Reach Cap', k: 'reachCap', d: '把攻击距离压到 4.2 格以内，不触发距离标记', v: 1 },
        { t: 's', n: 'Hit CPS', k: 'hitCps', d: '每秒命中上限（客户端 20/s 就作废，留一档余量）', v: 18, min: 1, max: 20, step: 1 },
        { t: 's', n: 'Dig CPS', k: 'digCps', d: '每秒挖掘上限', v: 10, min: 1, max: 20, step: 1 },
        { t: 's', n: 'Place CPS', k: 'placeCps', d: '每秒放置上限', v: 8, min: 1, max: 20, step: 1 },
        { t: 's', n: 'Sweep Ms', k: 'intervalMs', d: '检测面复检周期', v: 1000, min: 200, max: 5000, step: 100 }
      ],
      onEnable() {
        S.enabled = true;
        start();
      },
      onRender() {
        S.enabled = !!opt('enabled', 1);
        S.flagBlock = !!opt('flagBlock', 1);
        S.icBlock = !!opt('icBlock', 1);
        S.icqSanitize = !!opt('icqSanitize', 1);
        S.stateMask = !!opt('stateMask', 1);
        S.dmgCap = !!opt('dmgCap', 1);
        S.gov = !!opt('gov', 1);
        S.cdGate = !!opt('cdGate', 1);
        S.reachCap = !!opt('reachCap', 1);
        S.hitCps = Math.max(1, Math.min(20, Number(opt('hitCps', 18)) || 18));
        S.digCps = Math.max(1, Math.min(20, Number(opt('digCps', 10)) || 10));
        S.placeCps = Math.max(1, Math.min(20, Number(opt('placeCps', 8)) || 8));
        S.surface = !!opt('surface', 1);
        S.rehook = !!opt('rehook', 1);
        S.selfCheck = !!opt('selfCheck', 1);
        S.showBadge = !!opt('showBadge', 1);
        S.intervalMs = Number(opt('intervalMs', 1000)) || 1000;
      }
    });
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Misc/ACFortify.js')}catch(_){};__SX_ERRS.push('SEG@modules/Misc/ACFortify.js: '+(_e&&_e.message));}
;try{window.__SX_SEGS.push('modules/Misc/ACFortify.js')}catch(_){}
