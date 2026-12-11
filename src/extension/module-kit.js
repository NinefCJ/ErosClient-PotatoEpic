;window.__SXSEG='extension/module-kit.js';


/*
 * ErosClient 模块运行时（MAIN world）
 *
 * 解决的问题：
 *   原框架每个模块各装一个 onBeforePlayerUpdate 回调、各跑一个 setInterval 下发配置。
 *   15 个模块 = 每 tick 15 次 getContext()，每次都要遍历整张实体表 →
 *   20 TPS 下每秒钟近万次实体遍历，这是实测卡顿的主因。
 *
 * 本文件把三件事收拢成一份：
 *   1. 声明式模块定义（define），一个文件可挂一批模块
 *   2. 单 tick 单 hook 统一分派，getContext() 每 tick 只算一次并由全部模块共用
 *   3. 集中式配置同步，只在值真正变化时 postMessage
 *
 * 同一份文件在外层页与游戏 iframe 内都会被加载，靠 isGameFrame() 分叉。
 */
(() => {
  'use strict';

  if (window.ErosClientKit) {
    return;
  }

  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const SYNC_INTERVAL_MS = 200;
  const HEARTBEAT_MS = 1000;

  function inGameFrame() {
    return typeof ErosClientGames !== 'undefined' && ErosClientGames.isGameFrameLocation(location);
  }

  const packs = [];
  const configs = new Map();
  const bound = new Set();
  let gameBridge = null;

  // ---------------------------------------------------------------------------
  // 工具
  // ---------------------------------------------------------------------------

  function camel(text) {
    return String(text)
      .replace(/[^A-Za-z0-9]+(.)?/g, (_, chr) => (chr ? chr.toUpperCase() : ''))
      .replace(/^[A-Z]/, (chr) => chr.toLowerCase());
  }

  /** 设置项的配置键：显式 k 优先，否则由 n 派生 */
  function keyOf(setting) {
    return setting.k || camel(setting.n);
  }

  function settingValue(def, name, fallback) {
    const mod = typeof getMod === 'function' ? getMod(def.name) : null;
    if (!mod) {
      return fallback;
    }

    const hit = mod.settings.find((entry) => entry.n === name);
    return hit ? hit.v : fallback;
  }

  function findGameFrame() {
    if (typeof ErosClientGames !== 'undefined' && ErosClientGames.isGameFrameLocation(location)) {
      return { contentWindow: window };
    }

    for (const frame of document.querySelectorAll('iframe')) {
      if (typeof ErosClientGames !== 'undefined' && ErosClientGames.isGameFrame(frame)) {
        return frame;
      }
    }

    return null;
  }

  /** 把一个模块的当前设置 + 开关状态拍平成 config 包 */
  function buildConfig(def) {
    const mod = typeof getMod === 'function' ? getMod(def.name) : null;
    const payload = { channel: def.channel, type: 'config', module: def.id };

    if (mod) {
      payload.enabled = Boolean(mod.on);
      for (const setting of mod.settings) {
        if (!setting.k && setting.t === 'b' && setting.n === 'Visible') {
          continue;
        }

        payload[keyOf(setting)] = setting.v;
      }
    } else {
      payload.enabled = Boolean(def.defaultOn);
    }

    return payload;
  }

  // ---------------------------------------------------------------------------
  // define
  // ---------------------------------------------------------------------------

  /**
   * 声明一个模块包。
   * pack = {
   *   channel: 'erosclient-combat',
   *   category: 'Combat',
   *   modules: [{
   *     id: 'example', name: 'Example', desc: '...',
   *     settings: [{t:'b'|'s'|'e', n:'显示名', k:'配置键', v, min,max,step, vals}],
   *     defaultOn: false, renderAlways: false, key: 'KeyR'  (可选，绑定切换热键)
   *     apply(ctx, cfg, dt)   // 游戏侧每 tick
   *     render(ctx, dt)       // UI 侧每帧（HUD 类模块用）
   *     onEnable(), onDisable()
   *   }]
   * }
   */
  function define(pack) {
    if (!pack || !Array.isArray(pack.modules)) {
      return;
    }

    const channel = pack.channel || 'erosclient-ext';
    const category = pack.category || 'Misc';

    for (const raw of pack.modules) {
      const def = Object.assign({}, raw, { channel, category });
      packs.push(def);

      // UI 与游戏逻辑现在同处一个上下文，两边都要装
      const settings = (def.settings || []).slice();
      const definition = {
        name: def.name,
        desc: def.desc || '',
        cat: def.cat || category,
        nm: def.nm || { n: def.name },
        disp: def.disp || '',
        settings,
        defaultOn: Boolean(def.defaultOn),
        key: def.keyCode || 0
      };

      if (typeof def.render === 'function') {
        definition.onRender = function renderWrapper(dt) {
          const mod = typeof getMod === 'function' ? getMod(def.name) : null;

          if (!mod) {
            return;
          }

          if (!mod.on && !def.renderAlways) {
            return;
          }

          try {
            def.render({ mod, dt, S: typeof S !== 'undefined' ? S : null });
          } catch {

          }
        };
      }

      if (typeof register === 'function') {
        register(definition);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // UI 侧：集中同步
  // ---------------------------------------------------------------------------

  function startUiSync() {
    let lastSent = {};
    let lastBeat = 0;

    setInterval(() => {
      const frame = findGameFrame();

      if (!frame) {
        return;
      }

      const now = performance.now();
      const beat = now - lastBeat > HEARTBEAT_MS;
      if (beat) {
        lastBeat = now;
      }

      for (const def of packs) {
        const payload = buildConfig(def);
        const key = JSON.stringify(payload);

        if (!beat && lastSent[def.id] === key) {
          continue;
        }

        lastSent[def.id] = key;

        try {
          frame.contentWindow.postMessage(payload, frame.contentWindow === window ? '*' : GAME_ORIGIN);
        } catch {

        }
      }
    }, SYNC_INTERVAL_MS);

    // 热键切换
    window.addEventListener('keydown', (event) => {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) {
        return;
      }

      for (const def of packs) {
        const code = def.keyCode;

        if (!code) {
          continue;
        }

        if (event.code === code || event.key === def.keyLabel) {
          const mod = typeof getMod === 'function' ? getMod(def.name) : null;

          if (mod && !(typeof S !== 'undefined' && S.binding)) {
            if (typeof setModuleOn === 'function') {
              setModuleOn(mod, !mod.on);
            } else {
              mod.on = !mod.on;
            }

            event.preventDefault();
          }

          return;
        }
      }
    }, true);
  }

  // ---------------------------------------------------------------------------
  // 游戏侧：单 hook 分派
  // ---------------------------------------------------------------------------

  function startGameRuntime(bridge) {
    if (gameBridge === bridge) {
      return;
    }

    gameBridge = bridge;

    const channels = new Set(packs.map((def) => def.channel));

    for (const channel of channels) {
      bridge.onConfig(channel, (data) => {
        if (!data || data.type !== 'config') {
          return;
        }

        configs.set(data.module, data);
      });
    }

    // 全部模块共用一个 tick 回调，getContext 每 tick 只解一次
    bridge.onBeforePlayerUpdate((dt) => {
      if (!configs.size) {
        return;
      }

      let context = null;

      for (const def of packs) {
        const cfg = configs.get(def.id);

        if (!cfg || !cfg.enabled || typeof def.apply !== 'function') {
          continue;
        }

        if (!context) {
          context = bridge.getContext();

          if (!context) {
            return;
          }
        }

        try {
          def.apply(context, cfg, dt || 0.05);
        } catch {

        }
      }
    });

    bridge.onReset(() => {
      for (const def of packs) {
        if (typeof def.onReset === 'function') {
          try {
            def.onReset(bridge);
          } catch {

          }
        }
      }
    });

    // tick 后阶段：移动/速度类模块要在引擎算完这一 tick 之后再改写状态
    if (packs.some((def) => typeof def.applyAfter === 'function')) {
      bridge.onAfterArsenalUpdate(() => {
        let context = null;

        for (const def of packs) {
          const cfg = configs.get(def.id);

          if (!cfg || !cfg.enabled || typeof def.applyAfter !== 'function') {
            continue;
          }

          if (!context) {
            context = bridge.getContext();

            if (!context) {
              return;
            }
          }

          try {
            def.applyAfter(context, cfg, 0.05);
          } catch {

          }
        }
      });
    }
  }

  function startGameSide() {
    const attempt = () => {
      if (window.ErosClientGame) {
        startGameRuntime(window.ErosClientGame);
        return;
      }

      setTimeout(attempt, 100);
    };

    attempt();
  }

  // ---------------------------------------------------------------------------
  // 公共工具（供模块实现使用）
  // ---------------------------------------------------------------------------

  const tools = {
    /** 眼睛位置（V3） */
    eye(bridge) {
      return bridge.eyeVector();
    },

    /** 目标点到自己的距离 */
    distance(player, point) {
      const p = player.pos;
      return Math.hypot(point.x - p.x, point.y - p.y, point.z - p.z);
    },

    /** 按优先级选最近且通过过滤的目标 */
    pick(actors, player, filter, maxDistance) {
      let best = null;
      let bestDistance = maxDistance || Infinity;

      for (const actor of actors) {
        if (!actor || !actor.__e || actor.alive === false) {
          continue;
        }

        if (filter && !filter(actor)) {
          continue;
        }

        const d = tools.distance(player, actor.pos);

        if (d < bestDistance) {
          bestDistance = d;
          best = actor;
        }
      }

      return best;
    },

    /** 把朝向朝目标推进一步 */
    aimAt(bridge, player, target, smooth, dt) {
      const eye = bridge.eyeVector();
      const dx = target.x - eye.x;
      const dy = target.y - eye.y;
      const dz = target.z - eye.z;
      const yaw = Math.atan2(-dx, -dz);
      const pitch = Math.atan2(dy, Math.hypot(dx, dz));
      const factor = 1 - Math.exp(-(30 / Math.max(1, smooth)) * Math.min(0.1, dt));

      player.yaw += bridge.wrapAngle(yaw - player.yaw) * factor;
      player.pitch = bridge.clamp(
        player.pitch + (pitch - player.pitch) * factor,
        -1.5699,
        1.5699
      );
    },

    /** 视线是否通畅 */
    visible(bridge, from, to) {
      return bridge.worldLineClear(from, to);
    }
  };

  Object.defineProperty(window, 'ErosClientKit', {
    value: Object.freeze({
      define,
      tools,
      get packs() {
        return packs.slice();
      },
      inGameFrame,
      settingValue,
      buildConfig
    }),
    configurable: false,
    enumerable: false,
    writable: false
  });

  if (inGameFrame()) {
    startGameSide();
    startUiSync();   /* v1.9：UI 与游戏同窗时配置靠自发自收，必须也起同步 */
  } else {
    startUiSync();
  }
})();
;try{window.__SX_SEGS.push('extension/module-kit.js')}catch(_){}
