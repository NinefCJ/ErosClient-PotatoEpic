;window.__SXSEG='modules/Misc/ModBridge.js';

try{

/*
 * ModBridge —— 官方 PotatoMod 扩展入口桥接（v88798 新挖接口）
 *
 * 逆向依据（_newver/packed/modapi.js，已去混淆）：
 *   self.PotatoMod = { version:1, mods, errors, code, data, _prelude, _finish, _hook, _fail }
 *   PotatoMod.code(id, fn) -> fn(makeApi(id))，makeApi 提供：
 *     on(event, fn)      事件 tick/blockBreak/blockBroken/blockPlace/use/attack/
 *                        entityDeath/playerDeath/worldLoad/hud
 *     every(ticks, fn)   按游戏 tick 定时
 *     onUseBlock/onUseItem(t, fn)
 *     command(name, fn)  注册 /命令，支持 {usage, description, suggest, cheats}
 *     key(name, cn, def, down, up)  注册按键（down/up 无参，由 _hook 的 bindDown 驱动）
 *     message/toast/menu/closeMenu/run/assetUrl/playSound/image
 *     world.getBlock/getState/setBlock/isLoaded/surfaceY/time/dimension/
 *           dropItem/explode/lightning/entities/...
 *     raw.game / raw.BLOCKS / raw.ITEMS / raw.BID / raw.ITEM_KEY
 *     store              挂在 worldMeta.modData 上的持久化数据
 *
 * 为什么走官方入口：
 *   1) 不 hook Game.prototype.tick / 不往 game、player 上挂 __sw 属性，
 *      天然绕开新版 AntiCheat.scan 的五条判据（见 ACEvasion.js 注释）。
 *   2) world/entity 操作走游戏自己的实现，不会出现协议字段对不上的问题。
 *   3) _hook() 幂等（r._hooked），与游戏自身 mod 加载共用一条分发链。
 *
 * 本模块只做「桥接 + 注册 + 暴露」，不接管任何现有功能的执行：
 *   window.__erosclientModApi  官方 api 对象（其它模块可选用）
 *   window.__erosclientBridge  report()/api()/ready()/run(cmd)
 */
(() => {
  'use strict';

  const ID = 'erosclient';

  const S = {
    enabled: 1,
    commands: 1,
    keys: 0,
    autoHook: 1,
    ready: 0,
    api: null,
    cmds: [],
    keysRegistered: [],
    errs: [],
    polls: 0,
    at: 0,
    version: 0
  };

  function cfg() {
    try {
      return (typeof getMod === 'function' && getMod('ModBridge') || {}).settings || [];
    } catch (_) { return []; }
  }
  function opt(key, fb) {
    const hit = cfg().find((s) => s && s.k === key);
    return hit ? hit.v : fb;
  }
  function modkit() {
    try { return self.PotatoMod || window.PotatoMod || null; } catch (_) { return null; }
  }
  function safe(label, fn) {
    try { return fn(); } catch (e) {
      const msg = String((e && e.message) || e).slice(0, 160);
      if (S.errs[S.errs.length - 1] !== label + ': ' + msg) S.errs.push(label + ': ' + msg);
      return null;
    }
  }
  function say(ctx, text) {
    try { ctx && ctx.ui && ctx.ui.message && ctx.ui.message(String(text), '#7FE3FF'); } catch (_) {}
  }

  /* ---- 注册命令。this 是 game，见 makeApi().command 的实现 ---- */
  function regCommands(api) {
    const add = (name, fn) => {
      if (!opt('commands', 1)) return;
      const r = safe('command ' + name, () => api.command(name, fn));
      if (r !== null || S.cmds.indexOf(name) < 0) {
        if (S.cmds.indexOf(name) < 0) S.cmds.push(name);
      }
    };

    add('sx', function () {
      say(this, 'ErosClient v1.0.0 · PotatoMod 桥接已就绪 · 用 /sxmods 看模块，/sxapi 看接口');
    });

    add('sxmods', function () {
      let names = [];
      try {
        if (typeof getMod === 'function' && typeof MODS !== 'undefined') {
          const all = Object.keys(MODS || {});
          names = all.filter((n) => {
            try { return Boolean(getMod(n)); } catch (_) { return false; }
          });
        }
      } catch (_) {}
      if (!names.length) {
        try { names = Object.keys((typeof MODS !== 'undefined' && MODS) || {}); } catch (_) {}
      }
      say(this, 'ErosClient 已加载模块 (' + names.length + '): ' + names.slice(0, 24).join(', '));
    });

    add('sxapi', function () {
      const a = S.api || {};
      const w = a.world || {};
      say(this, 'PotatoMod v' + S.version + ' · world: ' +
        ['getBlock', 'setBlock', 'setBlock', 'entities', 'dropItem', 'explode', 'lightning', 'surfaceY']
          .filter((k) => typeof w[k] === 'function')
          .filter((k, i, arr) => arr.indexOf(k) === i)
          .join(', '));
    });

    add('sxworld', function () {
      const w = (S.api || {}).world || {};
      let txt = '世界信息不可用';
      try {
        txt = '维度 ' + w.dimension + ' · 时间 ' + w.time + ' · 玩家 ' +
          Math.round(this.player.pos[0]) + ',' + Math.round(this.player.pos[1]) + ',' + Math.round(this.player.pos[2]);
      } catch (_) {}
      say(this, txt);
    });
  }

  /* ---- 注册按键。down/up 无参；默认关闭，避免和游戏键位冲突 ---- */
  function regKeys(api) {
    if (!opt('keys', 0)) return;
    const add = (name, cn, def, down, up) => {
      const r = safe('key ' + name, () => api.key(name, cn, def, down, up));
      if (r !== null) S.keysRegistered.push(name);
    };
    add('sxpanel', 'ErosClient 面板', 'Backquote', () => {
      try { window.postMessage({ channel: 'erosclient-ui', type: 'open' }, '*'); } catch (_) {}
    });
  }

  function install() {
    const p = modkit();
    if (!p || typeof p.code !== 'function') return false;
    if (p.__sxModBridge) { S.ready = 1; return true; }
    p.__sxModBridge = true;

    S.version = Number(p.version || 0);

    // _hook 幂等；它把 tick / breakBlock / drawHud 串成事件分发链。
    if (opt('autoHook', 1)) safe('_hook', () => {
      if (typeof p._hook === 'function') p._hook();
    });

    const r = safe('code', () => p.code(ID, (api) => {
      S.api = api;
      S.ready = 1;
      S.at = Date.now();
      try { window.__erosclientModApi = api; } catch (_) {}
      regCommands(api);
      regKeys(api);
    }));
    if (r === null && S.errs.length) S.ready = 0;
    return true;
  }

  function report() {
    return {
      id: ID,
      version: S.version,
      ready: Boolean(S.ready),
      commands: S.cmds.slice(),
      keys: S.keysRegistered.slice(),
      errors: S.errs.slice(),
      polls: S.polls,
      apiKeys: S.api ? Object.keys(S.api) : [],
      worldKeys: S.api && S.api.world ? Object.keys(S.api.world) : []
    };
  }

  function applySettings() {
    S.enabled = opt('enabled', 1) ? 1 : 0;
    if (!S.enabled) return;
    install();
  }

  try {
    Object.defineProperty(window, '__erosclientBridge', {
      value: {
        report,
        api: () => S.api,
        ready: () => Boolean(S.ready),
        run: (cmd) => {
          const api = S.api;
          if (!api || typeof api.run !== 'function') return { ok: false, output: ['桥接未就绪'] };
          try { return api.run(cmd); } catch (e) { return { ok: false, output: [String(e && e.message || e)] }; }
        }
      },
      configurable: false, enumerable: false, writable: false
    });
  } catch (_) {}

  const timer = setInterval(() => {
    S.polls += 1;
    if (S.enabled && !S.ready && S.polls < 480) install();
    if (S.ready || S.polls >= 480) clearInterval(timer);
  }, 250);

  applySettings();

  if (typeof register === 'function') {
    register({
      name: 'ModBridge',
      desc: '官方 PotatoMod 扩展入口桥接：注册 /sx 命令族、暴露 world/entity 原生 API，不碰原型、不制造 scan 检测面',
      cat: 'Misc',
      nm: { l: 'modbridge', ls: 'mod bridge', n: 'ModBridge', ns: 'Mod Bridge' },
      settings: [
        { t: 'b', n: 'Master', k: 'enabled', d: '总开关', v: 1 },
        { t: 'b', n: 'Commands', k: 'commands', d: '注册 /sx /sxmods /sxapi /sxworld 命令', v: 1 },
        { t: 'b', n: 'Keys', k: 'keys', d: '注册 Backquote 打开面板的按键（可能和游戏键位冲突，默认关）', v: 0 },
        { t: 'b', n: 'Auto Hook', k: 'autoHook', d: '调用幂等的 PotatoMod._hook() 打通事件分发链', v: 1 }
      ],
      onEnable() {
        S.enabled = true;
        install();
      },
      onRender() {
        applySettings();
      }
    });
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Misc/ModBridge.js')}catch(_){};__SX_ERRS.push('SEG@modules/Misc/ModBridge.js: '+(_e&&_e.message));}
;try{window.__SX_SEGS.push('modules/Misc/ModBridge.js')}catch(_){}
