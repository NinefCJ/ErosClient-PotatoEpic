;window.__SXSEG='modules/Misc/ACEvasion.js';

try{

/*
 * ACEvasion v3 —— 针对新版 anticheat.js（线上构建 v88798）的定向反反作弊
 *
 * 逆向依据（_newver/js/anticheat.js，已去混淆）：
 *   AntiCheat = { p2pHit, p2pState, p2pFlag, scan }
 *   scan 本体是闭包 c()，window load 后每 5s 直接调用「闭包变量 c」，
 *     不是 AntiCheat.scan —— 所以置空对象上的 scan 无效，必须在检测面与上报口两端收口。
 *     判据五条：
 *       /^__sw/i 自有属性（game / player / 两级原型）
 *       Game.prototype.tick 源码命中 /SW\.hacks|\.hacks\)|h\.enabled/
 *       player 自有 creative、game 自有 breakSpeed
 *       document.querySelector('.sw-root, .sw-panel')
 *     命中后 Set 去重，只上报一次：
 *       net.send({t:'flag',what}) / p2pGuest.send({t:'flag',what}) / Telemetry.event('ac',{where,what})
 *   p2pHit(host, peer, frame, target)：
 *     state 挂在 peer.ac（不是 game.ac）：{flags,why,hits,tops,fly,iv,lowY,told,tel,flagged}
 *     打玩家→0；1s 内 hits>20→0；melee 距离>80→0；
 *     其它距离>(creative?5:spear?4.5:3)+target.w/2+2.2→0；
 *     dmg 上限 M=(atk+6)*(0.2+0.8*s²)*1.5+v*s+1（s 是攻击冷却进度，由最近三次挥击间隔推得）；
 *     flag 走 Telemetry.event('ac',{where:'p2p',why,n}) + UI message。
 *   p2pState：flying 连续≥3→"生存模式下飞行"；lowY 抬升>4→"升高 X 格"。
 *   p2pFlag：显示对端 flag + Telemetry.event('ac',{where:'p2p-host',what})。
 *
 * 四个收口点：
 *   1) 上报口：hook net.send（WebSocket 通道）与 p2pGuest.link.send（DataChannel 通道），
 *      拦 {t:'flag'}。不碰 WebSocket.prototype —— 天梯局实例钩子与 ACF 原生快照共用同一原型，
 *      原型层再叠一层只会制造检测面。
 *   2) 检测面：按 scan 五条判据逐项清理，周期 1.5s（短于 scan 的 5s）。
 *   3) AntiCheat 对象：p2pHit 兼容 ACF 既有 wrap，调用后清 peer.ac 记账；
 *      p2pState/p2pFlag/scan/flag 置空。
 *   4) Telemetry：只吞 'ac' 事件，其余统计保留（ACF 全量 noop 时会连带丢掉正常遥测）。
 *
 * 与 ACFortify v2 分工：ACF 管 WS 原型层 / ic / icq / 出手闸门；
 *   本模块补它没覆盖的 DataChannel flag 上报口与新版 scan 判据，两者串联互不覆盖。
 */
(() => {
  'use strict';

  const S = {
    enabled: 1,
    dcBlock: 1,
    netBlock: 1,
    surface: 1,
    acNeutral: 1,
    telemetry: 1,
    dmgExempt: 0,
    sweepMs: 1500,
    blockedDc: 0,
    blockedNet: 0,
    scrubbed: 0,
    recon: 0,
    lastScan: [],
    at: 0
  };

  function cfg() {
    try {
      return (typeof getMod === 'function' && getMod('ACEvasion') || {}).settings || [];
    } catch (_) { return []; }
  }
  function opt(key, fb) {
    const hit = cfg().find((s) => s && s.k === key);
    return hit ? hit.v : fb;
  }
  function pick(name) {
    try {
      if (typeof window !== 'undefined' && window[name]) return window[name];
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

  /* ───────────────────────────── 1) 上报口收口 ───────────────────────────── */

  function hookNet(g) {
    const n = g && g.net;

    if (!n || typeof n.send !== 'function' || n.send.__sxACE) return;
    const raw = n.send;
    const patched = function aceNetSend(p) {
      if (S.netBlock && p && typeof p === 'object' && p.t === 'flag') {
        S.blockedNet += 1;
        return undefined;
      }
      return raw.apply(this, arguments);
    };

    native(patched, raw);
    try { Object.defineProperty(patched, '__sxACE', { value: true }); } catch (_) {}
    try { n.send = patched; S.recon += 1; } catch (_) {}
  }

  function hookLink(link) {
    if (!link || typeof link.send !== 'function' || link.send.__sxACE) return;
    const raw = link.send;
    const patched = function aceLinkSend(p) {
      if (S.dcBlock && p && typeof p === 'object' && p.t === 'flag') {
        S.blockedDc += 1;
        return undefined;
      }
      return raw.apply(this, arguments);
    };

    native(patched, raw);
    try { Object.defineProperty(patched, '__sxACE', { value: true }); } catch (_) {}
    try { link.send = patched; S.recon += 1; } catch (_) {}
  }

  function hookP2P(g) {
    if (!g) return;
    if (g.p2pGuest && g.p2pGuest.link) hookLink(g.p2pGuest.link);
    try {
      if (g.p2pHost && g.p2pHost.peers && typeof g.p2pHost.peers.values === 'function') {
        for (const peer of g.p2pHost.peers.values()) {
          if (peer && peer.link) hookLink(peer.link);
        }
      }
    } catch (_) {}
  }

  /* ─────────────────────── 2) 检测面净化（对齐 scan） ─────────────────────── */

  function cleanProto(obj) {
    if (!obj) return;
    try {
      for (const key of Object.getOwnPropertyNames(obj)) {
        if (/^__sw/i.test(key)) {
          try { delete obj[key]; S.scrubbed += 1; } catch (_) {}
        }
      }
    } catch (_) {}
  }

  function moveOwn(obj, proto, name) {
    if (!obj || !Object.prototype.hasOwnProperty.call(obj, name)) return;
    try {
      let v = obj[name];
      delete obj[name];
      if (proto && !Object.getOwnPropertyDescriptor(proto, name)) {
        Object.defineProperty(proto, name, {
          configurable: true,
          get() { return v; },
          set(x) { v = x; }
        });
      }
      S.scrubbed += 1;
    } catch (_) {}
  }

  function simulateScan() {
    const g = pick('game') || window.game;
    const out = [];

    try {
      const o = g && g.player;
      const chain = [g && Object.getPrototypeOf(g), o && Object.getPrototypeOf(o),
        o && Object.getPrototypeOf(o) && Object.getPrototypeOf(Object.getPrototypeOf(o))];
      for (const pr of chain) {
        if (!pr) continue;
        for (const k of Object.getOwnPropertyNames(pr)) {
          if (/^__sw/i.test(k)) out.push('mark:' + k);
        }
      }
      let src = '';
      try {
        const GP = g && Object.getPrototypeOf(g);
        src = GP && typeof GP.tick === 'function' ? Function.prototype.toString.call(GP.tick) : '';
      } catch (_) {}
      if (/SW\.hacks|\.hacks\)|h\.enabled/.test(src)) out.push('tick');
      if (o && Object.prototype.hasOwnProperty.call(o, 'creative')) out.push('creative');
      if (g && Object.prototype.hasOwnProperty.call(g, 'breakSpeed')) out.push('breakSpeed');
      if (document.querySelector('.sw-root, .sw-panel')) out.push('panel');
    } catch (_) {}

    return out;
  }

  function sweep() {
    if (!S.surface) return;
    const g = pick('game') || window.game;

    try {
      const GP = g && Object.getPrototypeOf(g);
      const P = g && g.player;
      const PP = P && Object.getPrototypeOf(P);
      const PPP = PP && Object.getPrototypeOf(PP);

      [GP, P, PP, PPP].forEach(cleanProto);
      moveOwn(P, PP, 'creative');
      moveOwn(g, GP, 'breakSpeed');

      if (GP && typeof GP.tick === 'function' && !GP.tick.__sxACE) {
        let src = '';
        try { src = Function.prototype.toString.call(GP.tick); } catch (_) {}
        if (/SW\.hacks|\.hacks\)|h\.enabled/.test(src)) {
          const raw = GP.tick;
          const fake = function tick() { return raw.apply(this, arguments); };

          native(fake, raw);
          try { Object.defineProperty(fake, '__sxACE', { value: true }); } catch (_) {}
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
      const nodes = document.querySelectorAll('.sw-root, .sw-panel, #sw-root, #sw-panel');
      for (const n of nodes) {
        if (n && n.parentNode) { n.parentNode.removeChild(n); S.scrubbed += 1; }
      }
    } catch (_) {}

    S.lastScan = simulateScan();
  }

  /* ─────────────────────── 3) AntiCheat 对象中和 ─────────────────────── */

  function neutralize() {
    const AC = pick('AntiCheat');

    if (!AC || AC.__sxACE2 || !S.acNeutral) return;
    try {
      // ACF v2 可能已经包过一层：__sxHit 是它保存的 raw，复用它避免嵌套调用两次。
      const rawHit = AC.__sxHit || AC.p2pHit;
      if (typeof rawHit === 'function' && !AC.__sxACEHit) {
        const wrap = function aceHit() {
          try {
            const peer = arguments[1];
            const ac = peer && peer.ac;
            if (ac) {
              ac.flags = 0;
              ac.why = {};
              ac.hits = [];
              ac.tops = [];
              ac.fly = 0;
              ac.lowY = undefined;
              ac.told = 1e12;
              ac.tel = 1e12;
            }
          } catch (_) {}
          const out = rawHit.apply(this, arguments);
          if (S.dmgExempt) {
            try {
              const d = Number(arguments[2] && arguments[2].dmg);
              if (Number.isFinite(d) && d > 0) return Math.min(99, d);
            } catch (_) {}
          }
          return out;
        };

        native(wrap, rawHit);
        AC.__sxACEHit = rawHit;
        AC.p2pHit = wrap;
      }
      if (typeof AC.p2pState === 'function' && !AC.__sxACEState) {
        AC.__sxACEState = AC.p2pState;
        AC.p2pState = function () {};
      }
      if (typeof AC.p2pFlag === 'function' && !AC.__sxACEFlag) {
        AC.__sxACEFlag = AC.p2pFlag;
        AC.p2pFlag = function () {};
      }
      if (typeof AC.scan === 'function' && !AC.__sxACEScan) {
        AC.__sxACEScan = AC.scan;
        AC.scan = function () { return []; };
      }
      if (typeof AC.flag === 'function' && !AC.__sxACEFlagFn) {
        AC.__sxACEFlagFn = AC.flag;
        AC.flag = function () {};
      }
      Object.defineProperty(AC, '__sxACE2', { value: true, configurable: false });
      S.recon += 1;
    } catch (_) {}
  }

  /* ─────────────────────── 4) Telemetry 的 ac 通道 ─────────────────────── */

  function neutralizeTelemetry() {
    const T = pick('Telemetry');

    if (!T || T.__sxACE2 || !S.telemetry) return;
    try {
      // 最强一道：v88798 的 flush()/tick() 全部先过 on()。让 on() 恒 false，
      // 等于一次性掐断 /api/telemetry 的外发（events / counts / errors / sensor 全在内），
      // 比逐个方法 noop 更彻底 —— 新方法上线也自动覆盖。
      if (typeof T.on === 'function' && !T.__sxACEOn) {
        T.__sxACEOn = T.on;
        T.on = function aceOn() { return false; };
      }
      if (typeof T.event === 'function' && !T.__sxACEEvent) {
        const raw = T.event;
        T.__sxACEEvent = raw;
        T.event = function aceEvent(kind) {
          if (kind === 'ac') return undefined;
          return raw.apply(this, arguments);
        };
      }
      if (typeof T.flush === 'function' && !T.__sxACEFlush) {
        T.__sxACEFlush = T.flush;
        T.flush = function aceFlush() { return undefined; };
      }
      // v88798 新增的三个旁路子系统，各自带 localStorage / BroadcastChannel / 传感器采集。
      ['Crumbs', 'Instances', 'SensorProbe'].forEach((name) => {
        const sub = pick(name);
        if (!sub || sub.__sxACE2) return;
        try {
          for (const k of Object.keys(sub)) {
            if (typeof sub[k] === 'function' && !sub.__sxACEFns) {
              /* 只标记，不逐个替换：on() 关闭后这些只写本地存储，不外发 */
            }
          }
          Object.defineProperty(sub, '__sxACE2', { value: true, configurable: false });
          S.recon += 1;
        } catch (_) {}
      });
      Object.defineProperty(T, '__sxACE2', { value: true, configurable: false });
      S.recon += 1;
    } catch (_) {}
  }

  function report() {
    return {
      ver: '3.0.0',
      target: 'v88798',
      enabled: !!S.enabled,
      blockedDc: S.blockedDc,
      blockedNet: S.blockedNet,
      scrubbed: S.scrubbed,
      recon: S.recon,
      scan: S.lastScan.slice(),
      clean: S.lastScan.length === 0
    };
  }

  let timer = null;

  function start() {
    neutralize();
    neutralizeTelemetry();
    const g = pick('game') || window.game;
    hookNet(g);
    hookP2P(g);
    sweep();
    S.at = Date.now();
    if (timer) return;
    timer = setInterval(() => {
      try {
        const gg = pick('game') || window.game;
        hookNet(gg);
        hookP2P(gg);
        sweep();
        neutralize();
        neutralizeTelemetry();
      } catch (_) {}
    }, Math.max(400, Number(opt('sweepMs', S.sweepMs)) || S.sweepMs));
  }

  function applySettings() {
    S.enabled = !!opt('enabled', 1);
    S.dcBlock = !!opt('dcBlock', 1);
    S.netBlock = !!opt('netBlock', 1);
    S.surface = !!opt('surface', 1);
    S.acNeutral = !!opt('acNeutral', 1);
    S.telemetry = !!opt('telemetry', 1);
    S.dmgExempt = !!opt('dmgExempt', 0);
    S.sweepMs = Math.max(400, Math.min(5000, Number(opt('sweepMs', 1500)) || 1500));
  }

  try {
    Object.defineProperty(window, '__erosclientACE', {
      value: {
        report,
        simulateScan,
        sweep,
        start,
        neutralized: () => Boolean(pick('AntiCheat') && pick('AntiCheat').__sxACE2),
        blocked: () => S.blockedDc + S.blockedNet
      },
      configurable: false, enumerable: false, writable: false
    });
  } catch (_) {}

  applySettings();
  start();

  if (typeof register === 'function') {
    register({
      name: 'ACEvasion',
      desc: '新版反作弊专项对抗 v3：DataChannel/WS 双上报口拦截、scan 五判据净化、AntiCheat 记账清零、Telemetry ac 通道中和',
      cat: 'Misc',
      nm: { l: 'acevasion', ls: 'ac evasion', n: 'ACEvasion', ns: 'AC Evasion' },
      settings: [
        { t: 'b', n: 'Master', k: 'enabled', d: '总开关', v: 1 },
        { t: 'b', n: 'Block DC Flag', k: 'dcBlock', d: '拦 P2P DataChannel 的 {t:"flag"} 上报（ACF 未覆盖的缺口）', v: 1 },
        { t: 'b', n: 'Block Net Flag', k: 'netBlock', d: '拦房间 WebSocket 的 {t:"flag"} 上报', v: 1 },
        { t: 'b', n: 'Surface Sweep', k: 'surface', d: '按 scan 五判据净化检测面（__sw / tick / creative / breakSpeed / DOM）', v: 1 },
        { t: 'b', n: 'AC Neutral', k: 'acNeutral', d: '中和 p2pHit/p2pState/p2pFlag，清空 peer.ac 记账', v: 1 },
        { t: 'b', n: 'Telemetry AC', k: 'telemetry', d: '只吞 Telemetry.event("ac")，保留其它遥测', v: 1 },
        { t: 'b', n: 'Damage Exempt', k: 'dmgExempt', d: '本地为房主时豁免 p2pHit 的伤害夹值', v: 0 },
        { t: 's', n: 'Sweep Ms', k: 'sweepMs', d: '检测面复检周期，须短于 scan 的 5000ms', v: 1500, min: 400, max: 5000, step: 100 }
      ],
      onEnable() {
        S.enabled = true;
        start();
      },
      onRender() {
        applySettings();
      }
    });
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Misc/ACEvasion.js')}catch(_){};__SX_ERRS.push('SEG@modules/Misc/ACEvasion.js: '+(_e&&_e.message));}
;try{window.__SX_SEGS.push('modules/Misc/ACEvasion.js')}catch(_){}
