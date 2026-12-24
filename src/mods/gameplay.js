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

;window.__SXSEG='mods/gameplay.js';

/* 本文件由以下单元合并而成（构建顺序即下列顺序，与 1.9.28 前的分段构建完全一致）：
 *   - modules/Combat/AimBot.js
 *   - modules/Combat/GunPack.js
 *   - modules/Combat/CombatFx.js
 *   - modules/Combat/TriggerBot.js
 *   - modules/Combat/NoRecoil.js
 *   - modules/Combat/Aura.js
 *   - modules/Combat/CrouchShot.js
 *   - modules/Combat/OneShot.js
 *   - modules/Combat/GunStats.js
 *   - modules/Combat/Extras.js
 *   - modules/Movement/Sprint.js
 *   - modules/Movement/NoJumpDelay.js
 *   - modules/Movement/CombatMove.js
 *   - modules/Player/AntiAim.js
 *   - modules/Player/ThirdPersonView.js
 *   - modules/Player/HeadHide.js
 *   - modules/Player/Extras.js
 *   - modules/Player/ESP.js
 *   - modules/Player/CustomName.js
 *
 * 合并只为减少文件数；各单元仍是独立 IIFE，互不共享变量作用域。
 */

/* ===== modules/Combat/AimBot.js ===== */
try{



(() => {
  'use strict';

  if (ErosClientGames.isGameFrameLocation(location)) {
    bootGame();
  }

  const CHANNEL = 'erosclient-combat';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const MIN_SEND_INTERVAL_MS = 100;
  const HEARTBEAT_MS = 500;

  let lastSentKey = '';
  let lastSentAt = 0;

  function findGameFrame() {
    // 全部代码已经跑在游戏 iframe 里，配置直接发给自己，省掉跨 frame 一跳
    if (ErosClientGames.isGameFrameLocation(location)) {
      return { contentWindow: window };
    }

    for (const frame of document.querySelectorAll('iframe')) {
      if (ErosClientGames.isGameFrame(frame)) {
        return frame;
      }
    }

    return null;
  }

  function setting(module, name, fallback) {
    const value = module.settings.find((entry) => entry.n === name);
    return value ? value.v : fallback;
  }

  function syncConfig() {
    const module = getMod('AimBot');

    if (!module) {
      return;
    }

    const now = performance.now();

    if (now - lastSentAt < MIN_SEND_INTERVAL_MS) {
      return;
    }

    const config = {
      channel: CHANNEL,
      type: 'config',
      module: 'aimbot',
      enabled: Boolean(module.on),
      smooth: Math.max(1, Math.min(20, Number(setting(module, 'Aim Smooth', 4)))),
      wallCheck: Boolean(setting(module, 'Wall Check', true)),
      rightClick: Boolean(setting(module, 'Right Click', false)),
      range: Math.max(1, Math.min(128, Number(setting(module, 'Hit Range', 64)) || 64)),
      turnSpeed: Math.max(1, Math.min(120, Number(setting(module, 'Turn Speed', 30)) || 30)),
      lead: Math.max(0, Math.min(1, Number(setting(module, 'Lead', 0)) || 0)),
      walls: Boolean(setting(module, 'Wall Check', true))
    };
    const key = JSON.stringify(config);

    if (key === lastSentKey && now - lastSentAt < HEARTBEAT_MS) {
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
    name: 'AimBot',
    desc: 'Smoothly aims at enemy heads.',
    cat: "Combat",
    nm: { l: 'aimbot', ls: 'aim bot', n: 'AimBot', ns: 'Aim Bot' },
    disp: '',
    settings: [
      {
        t: 'n',
        n: 'Aim Smooth',
        d: 'Higher values make the aim smoother and slower.',
        v: 4.0,
        min: 1.0,
        max: 20.0,
        step: 0.1
      },
      { t: 'b', n: 'Wall Check', d: 'Only aim at targets that are not behind walls.', v: 1 },
      { t: 'b', n: 'Right Click', d: 'Only aim while holding the right mouse button.', v: 0 },
      // 拟人化（1.9.28）：游戏侧 stepAimBot 已经按这四个键跑曲线/抖动/延迟，
      // 之前只存在于游戏侧、面板无入口，属于"有实现没开关"。
      { t: 'b', n: 'Humanize', d: '拟人化移动：缓动曲线 + 微抖 + 反应延迟，关掉就是原来的线性插值。', v: 0 },
      { t: 'e', n: 'Curve', d: 'Linear 匀速 / EaseOut 快起慢收 / EaseIn 慢起快收 / Snap 先甩到位', v: 0, vals: ['Linear', 'EaseOut', 'EaseIn', 'Snap'] },
      { t: 'n', n: 'Jitter', d: '到位过程中的手抖幅度（度），越接近目标收敛越多', v: 0.2, min: 0, max: 3, step: 0.1 },
      { t: 'n', n: 'React', d: '换目标后的反应延迟（毫秒）', v: 0, min: 0, max: 500, step: 10 },
      { t: 'n', n: 'Overshoot', d: '过冲比例（%），模拟手先带过头再回收', v: 0, min: 0, max: 100, step: 5 },
      { t: 'n', n: 'Predict', d: '延迟提前量（毫秒）：按目标速度往前推，补偿服务端看到旧位姿造成的空枪', v: 60, min: 0, max: 400, step: 10 }
    ],
    onRender: syncConfig,
    onEnable() {}
  });

  function bootGame() {
    let attempts = 0;

    function start() {
      const bridge = window.ErosClientGame;

      if (!bridge) {
        if (attempts++ < 100) {
          setTimeout(start, 25);
        }

        return;
      }

      installGame(bridge);
    }

    start();
  }

  function installGame(bridge) {
    let config = {
      enabled: false,
      smooth: 4,
      wallCheck: true,
      rightClick: false
    };

    bridge.onConfig('erosclient-combat', (data) => {
      if (data.type !== 'config' || data.module !== 'aimbot') {
        return;
      }

      const smooth = Number(data.smooth);
      const aimRange = Number(data.range);
      const turnSpeed = Number(data.turnSpeed);
      const lead = Number(data.lead);

      config = {
        enabled: Boolean(data.enabled),
        smooth: Number.isFinite(smooth) ? bridge.clamp(smooth, 1, 20) : 4,
        wallCheck: data.wallCheck !== false,
        rightClick: Boolean(data.rightClick),
        range: Number.isFinite(aimRange) && aimRange > 0 ? bridge.clamp(aimRange, 1, 128) : 64,
        turnSpeed: Number.isFinite(turnSpeed) && turnSpeed > 0 ? bridge.clamp(turnSpeed, 1, 120) : 30,
        lead: Number.isFinite(lead) ? bridge.clamp(lead, 0, 1) : 0,
        walls: data.walls !== false
      };
    });

    const lastHead = new Map();

    bridge.onBeforePlayerUpdate((dt) => {
      if (!config.enabled) {
        return;
      }

      const context = bridge.getContext();

      if (!context) {
        return;
      }

      const { player, camera, input, actors } = context;
      const aura = bridge.getFeature('aura');
      const syntheticAds = Boolean(aura?.isSyntheticAds?.());
      const rightHeld = bridge.physicalRmb || (input.held?.('Mouse2') && !syntheticAds);

      if (config.rightClick && !rightHeld) {
        return;
      }

      const forward = player.pos.clone();
      const head = player.pos.clone();
      const projected = player.pos.clone();
      camera.getWorldDirection(forward);

      const eye = camera.position;
      let best = null;
      let bestScore = Infinity;

      for (const actor of actors) {
        if (!bridge.isEnemy(actor, player)) {
          continue;
        }

        bridge.headPoint(actor, head);

        const headDist = Math.hypot(head.x - eye.x, head.y - eye.y, head.z - eye.z);

        if (config.range > 0 && headDist > config.range) {
          continue;
        }

        if (config.lead > 0) {
          const prev = lastHead.get(actor);

          if (prev) {
            const gain = config.lead * 30;
            head.x += bridge.clamp((head.x - prev.x) * gain, -3, 3);
            head.y += bridge.clamp((head.y - prev.y) * gain, -3, 3);
            head.z += bridge.clamp((head.z - prev.z) * gain, -3, 3);
          }

          lastHead.set(actor, { x: head.x, y: head.y, z: head.z });
        }

        const dx = head.x - eye.x;
        const dy = head.y - eye.y;
        const dz = head.z - eye.z;

        if (dx * forward.x + dy * forward.y + dz * forward.z <= 0.1) {
          continue;
        }

        projected.copy(head).project(camera);

        if (
          !Number.isFinite(projected.x) ||
          !Number.isFinite(projected.y) ||
          !Number.isFinite(projected.z) ||
          projected.z < -1 ||
          projected.z > 1 ||
          Math.abs(projected.x) > 1.25 ||
          Math.abs(projected.y) > 1.25
        ) {
          continue;
        }

        const score = projected.x * projected.x + projected.y * projected.y;

        if (score < bestScore) {
          bestScore = score;
          best = { x: head.x, y: head.y, z: head.z };
        }
      }

      if (!best) {
        return;
      }

      if ((config.wallCheck || config.walls) && !bridge.worldLineClear(eye, best)) {
        return;
      }

      const dx = best.x - eye.x;
      const dy = best.y - eye.y;
      const dz = best.z - eye.z;
      const recoilYaw = Number(player.recoilYaw) || 0;
      const recoilPitch = Number(player.recoilPitch) || 0;
      const targetYaw = Math.atan2(-dx, -dz) - recoilYaw;
      const targetPitch = Math.atan2(dy, Math.hypot(dx, dz)) - recoilPitch;
      const frameDt = Number.isFinite(dt) ? bridge.clamp(dt, 1 / 240, 0.1) : 1 / 60;
      const factor = 1 - Math.exp(-((Number(config.turnSpeed) || 30) / bridge.clamp(config.smooth, 1, 20)) * frameDt);

      player.yaw += bridge.wrapAngle(targetYaw - player.yaw) * factor;
      player.pitch = bridge.clamp(player.pitch + (targetPitch - player.pitch) * factor, -1.5, 1.5);

      input.mx = 0;
      input.my = 0;
    }, 40);
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Combat/AimBot.js')}catch(_){};__SX_ERRS.push('SEG@modules/Combat/AimBot.js: '+(_e&&_e.message));}

/* ===== modules/Combat/GunPack.js ===== */
/**
 * ErosClient · 枪战包（GunPack）
 *
 * 《土豆史诗》是体素枪战：子弹是 hitscan（射线），一切精度问题都是"散布角"。
 * 引擎里 `XZ.spreadNow()` 返回的就是当前散布角度，`XZ.R.trace()` 就是射线本体。
 * 这一包只做枪战局真正有用的三件事，游戏侧实现在 extension/erosclient-gun.js。
 *
 * 键名必须与 erosclient-gun.js 里的 num('<id>','<k>') / flag('<id>','<k>') 逐字一致。
 */
(() => {
  'use strict';

  const REG = (typeof register === 'function')
    ? register
    : (typeof window !== 'undefined' && typeof window.register === 'function' ? window.register : null);

  if (!REG) {
    return;
  }

  const B = (n, k, d, v) => ({ t: 'b', n, k, d, v: v ? 1 : 0 });
  const N = (n, k, v, min, max, step, d) => ({ t: 's', n, k, d, v, min, max, step });
  const E = (n, k, vals, v, d) => ({ t: 'e', n, k, d, v: v || 0, vals });

  /* ── 枪械信息 ───────────────────────────────────────────────────────── */
  REG({
    name: 'GunInfo',
    desc: '右下角常驻枪械面板：枪名、弹匣/备弹、单发伤害×弹丸数、穿透、射速、实时散布角、后坐与已压角度。',
    cat: 'Visual',
    settings: [
      B('Damage', 'dmg', '显示伤害与穿透', 1),
      B('Spread', 'spread', '显示实时散布角与射速', 1),
      B('Recoil', 'recoil', '显示后坐力与已压下的角度', 1),
      N('Size', 'size', 1, 0.5, 2.5, 0.05, '面板字号缩放'),
      B('Authority', 'authority', '显示当前房的弹道权威（服务端复算 / 本地上报）', 1),
      B('Gate', 'gate', '显示 SpreadGate 实测散布锥角与收放状态（无实测数据时自动隐藏）', 1)
    ]
  });

  /* ── 压枪 ───────────────────────────────────────────────────────────── */
  REG({
    name: 'RecoilControl',
    desc: '每发检测弹匣减少，立刻反向补 pitch，抵消引擎逐帧加上的后坐力（gain=100% 等于完全压平）。',
    cat: 'Combat',
    settings: [
      E('Mode', 'mode', ['Open Loop', 'Closed Loop'], 1, 'Open 按 recoilOf 理论值每发补；Closed 每帧吃掉引擎实际上抬量（更贴合官方服）'),
      N('Gain', 'gain', 100, 0, 150, 5, 'Open Loop 的补偿强度（100 = 完全抵消）'),
      N('Closed Gain', 'gainx', 60, 0, 150, 5, 'Closed Loop 的补偿强度。别给 100 以上，会把玩家自己的抬枪也吃掉'),
      N('Max Per Shot', 'max', 12, 1, 30, 1, '单次最多补多少度，防止高后坐枪把准星拽到地板'),
      B('Hold Only', 'holdonly', '只在按住扳机时补偿（关掉会跟你的鼠标抬枪打架，不建议）', 1)
    ]
  });

  /* ── 散布门控 ───────────────────────────────────────────────────────── */
  REG({
    name: 'SpreadGate',
    desc: '只在"散布角 ≤ 目标角半径"时才允许出手：这一发必中。连发会升温、跑动会加大散布，门控会自动等收敛。',
    cat: 'Combat',
    settings: [
      B('Enabled', 'enabled', '总开关', 1),
      N('Tolerance', 'tol', 1.15, 1, 2.5, 0.05, '容差倍数。1.0 = 锥内才打；1.15 默认；越大越敢开枪、越容易擦边'),
      N('Pulse Ms', 'pulse', 70, 30, 200, 5, '点射脉冲宽度：半自动枪靠它制造扳机边沿')
    ]
  });

  /* ── 单机零点散布 ─────────────────────────────────────────────────── */
  REG({
    name: 'NoSpread',
    desc: '零散布（客户端侧）。走 window.__erosclientCheat() 共享 state 接管 XZ.cheat/cheatSrc/cheatOf 三个入口（只写 cheatOf 在联机恒 false）。生效范围看房型：P2P/本地房服务端认上报方向→有效；官方服（match.srv）弹道由服务端按 shotSeed 复算→无效，那种房请用 SpreadGate 等散布收敛。与 GunTweaks 的 No Spread 是"或"关系。',
    cat: 'Combat',
    settings: [
      B('No Spread', 'enabled', '零散布（仅单机/训练场）', 0),
      B('No Recoil', 'recoil', '同时压掉后坐力', 1)
    ]
  });
})();

/* ===== modules/Combat/CombatFx.js ===== */
/**
 * ErosClient · 枪战反馈与信息包（CombatFX UI 声明）
 *
 * 全部绘制/判定都在 extension/erosclient-combatfx.js，共用 deepdraw 那块 canvas。
 * 键名必须与运行时的 num('<id>','<k>') / flag('<id>','<k>') 逐字一致。
 */
(() => {
  'use strict';

  const REG = (typeof register === 'function')
    ? register
    : (typeof window !== 'undefined' && typeof window.register === 'function' ? window.register : null);

  if (!REG) {
    return;
  }

  const B = (n, k, d, v) => ({ t: 'b', n, k, d, v: v ? 1 : 0 });
  const N = (n, k, v, min, max, step, d) => ({ t: 's', n, k, d, v, min, max, step });
  const E = (n, k, vals, v, d) => ({ t: 'e', n, k, d, v: v || 0, vals });

  /* ── 命中标记 ───────────────────────────────────────────────────────── */
  REG({
    name: 'HitMarker',
    desc: '准星中心画命中十字：普通命中白、击杀红并放大，可叠加"击杀"文字。',
    cat: 'Visual',
    settings: [
      B('Enabled', 'enabled', '总开关', 1),
      B('Kill Text', 'text', '击杀时额外显示文字', 1),
      N('Size', 'size', 8, 4, 30, 1, '十字大小（像素）'),
      N('Duration', 'dur', 260, 60, 800, 20, '显示时长（毫秒）')
    ]
  });

  /* ── 伤害数字 ───────────────────────────────────────────────────────── */
  REG({
    name: 'DamageNumbers',
    desc: '命中点向上飘伤害值（取血量真实减少量，不是弹道理论值），击杀时放大变红。',
    cat: 'Visual',
    settings: [
      B('Enabled', 'enabled', '总开关', 1),
      N('Size', 'size', 12, 8, 24, 1, '字号'),
      N('Rise', 'rise', 26, 6, 80, 2, '上飘距离（像素）')
    ]
  });

  /* ── 弹道回显 ───────────────────────────────────────────────────────── */
  REG({
    name: 'ShotTrace',
    desc: '弹迹线（区别于 Tracers 的玩家射线、BulletTracers 的旧声明）：每发用引擎射线 XZ.R.trace 重算落点，从枪口画到命中点。',
    cat: 'Visual',
    settings: [
      B('Enabled', 'enabled', '总开关', 1),
      N('Life', 'life', 400, 200, 1500, 50, '弹道停留时间（毫秒）'),
      N('Width', 'width', 1.4, 0.8, 3, 0.2, '线宽'),
      B('Warm Color', 'color', '暖色（默认冷蓝）', 0)
    ]
  });

  /* ── 开镜预警 ───────────────────────────────────────────────────────── */
  REG({
    name: 'ScopeAlert',
    desc: '敌人开镜（XZ.aimAmount > 0.6）时在头顶画橙色标记与距离——开镜的敌人最危险。',
    cat: 'Combat',
    settings: [
      B('Enabled', 'enabled', '总开关', 1),
      N('Size', 'size', 1, 0.4, 3, 0.05, '标记整体大小（圆环/引线/文字一起缩放）'),
      N('Range', 'range', 64, 8, 200, 4, '只标记这个距离内的开镜敌人'),
      B('Distance', 'text', '标记上带距离', 1)
    ]
  });

  /* ── 朝向锥 ─────────────────────────────────────────────────────────── */
  REG({
    name: 'ViewCone',
    desc: '从每个敌人头部画其朝向扇形；你落在他半锥角内且中间无墙时变红标"瞄你"——判断谁在架你最直接。',
    cat: 'Combat',
    settings: [
      B('Enabled', 'enabled', '总开关', 1),
      N('FOV', 'fov', 60, 10, 160, 5, '扇形张角（度），引擎默认视场约 60~70'),
      N('Size', 'size', 1, 0.4, 3, 0.05, '文字大小（扇形长度另见 Length）'),
      N('Length', 'length', 8, 3, 24, 1, '扇形长度（格）'),
      N('Range', 'range', 48, 4, 128, 2, '只分析这个距离内的敌人'),
      B('Require LOS', 'alert', '"瞄你"还要求中间没有实心墙挡着', 1),
      B('Label', 'text', '变红时显示"瞄你 Nm"', 1)
    ]
  });

  /* ── 击杀流水 ───────────────────────────────────────────────────────── */
  REG({
    name: 'KillFeed',
    desc: '屏幕右侧击杀流水：谁打死谁。数据来自 hurt/die 事件与 game.stats.kills，不是猜的。',
    cat: 'Visual',
    settings: [
      B('Enabled', 'enabled', '总开关', 1),
      N('Size', 'size', 11, 9, 18, 1, '字号')
    ]
  });

  /* ── 弹药 HUD ───────────────────────────────────────────────────────── */
  REG({
    name: 'AmmoHUD',
    desc: '右下角弹匣/备弹/换弹状态，附本局命中率（命中数 ÷ 实际出膛弹数）。',
    cat: 'Visual',
    settings: [
      B('Enabled', 'enabled', '总开关', 1),
      B('Reserve', 'reserve', '显示背包备弹总数', 1),
      B('Accuracy', 'accuracy', '显示命中率统计', 1),
      N('Size', 'size', 12, 9, 20, 1, '字号')
    ]
  });

  /* ── 命中音效 ───────────────────────────────────────────────────────── */
  REG({
    name: 'HitSound',
    desc: '命中/击杀时短促提示音（WebAudio 合成，不加载外部音频）。',
    cat: 'Combat',
    settings: [
      B('Enabled', 'enabled', '总开关', 1)
    ]
  });

  /* ── 经济辅助 ───────────────────────────────────────────────────────── */
  REG({
    name: 'EconAssist',
    desc: '购买阶段显示余额与已买装备；可自动按预设买枪（XZ.bomb.preset），只买一次、主武器已有就不动手。',
    cat: 'Misc',
    settings: [
      B('Enabled', 'enabled', '显示经济信息', 1),
      B('Auto Buy', 'auto', '购买阶段自动买枪', 0),
      E('Preset', 'preset', ['Eco', 'Half', 'Full'], 2, 'Eco 只护甲 / Half 冲锋枪+甲 / Full 主武器+重甲+拆弹器'),
      N('Size', 'size', 11, 9, 18, 1, '字号')
    ]
  });

  /* ── 包点计时 ───────────────────────────────────────────────────────── */
  REG({
    name: 'BombTimer',
    desc: '爆破局顶部计时（XZ.bomb.leftMs），剩余 ≤10 秒变红，附地图名、阶段与最近包点距离。',
    cat: 'Misc',
    settings: [
      B('Enabled', 'enabled', '总开关', 1),
      N('Size', 'size', 1, 0.5, 2.5, 0.05, '计时面板整体大小'),
      B('Buy Hint', 'buyhint', '购买阶段额外提示剩余秒数', 1)
    ]
  });

  /* ── 落点预判 ───────────────────────────────────────────────────────── */
  REG({
    name: 'PredictImpact',
    desc: '沿视线用引擎射线预判这一枪会打在哪，落点画标记。与 ShotTrace 的区别：那是已打出去的弹迹，这是将要打到的点。',
    cat: 'Combat',
    settings: [
      B('Enabled', 'enabled', '总开关', 1),
      N('Range', 'range', 64, 8, 200, 4, '预判距离上限（格）'),
      E('Style', 'style', ['Cross', 'Box', 'Dot'], 0, '十字 / 方框 / 圆点'),
      N('Size', 'size', 6, 3, 16, 1, '标记大小（像素）'),
      N('Interval', 'interval', 70, 40, 300, 10, '重算间隔（毫秒）')
    ]
  });

  /* ── 手雷抛物线 ─────────────────────────────────────────────────────── */
  REG({
    name: 'NadePreview',
    desc: '手持投掷物时按引擎自己的物理（vel[1]-=.05、vel*=.99）预测抛物线，虚线画弹道、落点画圈。',
    cat: 'Combat',
    settings: [
      B('Enabled', 'enabled', '总开关', 1),
      N('Step', 'step', 2, 1, 6, 1, '每段积分几刻，越大线越粗、算得越省'),
      N('Interval', 'interval', 90, 60, 300, 10, '重算间隔（毫秒）')
    ]
  });

  /* ── 阵营面板 ───────────────────────────────────────────────────────── */
  REG({
    name: 'TeamPanel',
    desc: '爆破局左右两栏存活面板：我方/敌方存活数、血量、K/D，数据来自 XZ.bomb.P() 的玩家表。',
    cat: 'Misc',
    settings: [
      B('Enabled', 'enabled', '总开关', 1),
      B('Show Stats', 'stats', '显示血量与 K/D', 1),
      N('Size', 'size', 10, 8, 16, 1, '字号')
    ]
  });

  /* ── 穿透预判 ───────────────────────────────────────────────────────── */
  REG({
    name: 'Penetration',
    desc: '沿视线排出这一枪能命中的目标并标序号与伤害倍率。引擎规则：每穿一个实体 pen-1、伤害×0.7，pen 归零即停；墙不穿（只穿人）。',
    cat: 'Combat',
    settings: [
      B('Enabled', 'enabled', '总开关', 1),
      B('Summary', 'summary', '左下角显示“穿透 N · 可命中 x/y”', 1),
      N('Range', 'range', 40, 8, 120, 4, '分析距离（格）'),
      N('Size', 'size', 10, 8, 18, 1, '字号'),
      N('Interval', 'interval', 90, 60, 300, 10, '重算间隔（毫秒）')
    ]
  });

  /* ── 投掷物计时 ─────────────────────────────────────────────────────── */
  REG({
    name: 'NadeTimer',
    desc: '投出投掷物后在落点标记倒计时：烟雾 15s（半径 4.2 格按视距折算成圈）、闪光致盲 2.5~3.8s、手雷只标落地。',
    cat: 'Combat',
    settings: [
      B('Enabled', 'enabled', '总开关', 1),
      N('Size', 'size', 10, 8, 18, 1, '字号')
    ]
  });

  /* ── 死亡相机 ───────────────────────────────────────────────────────── */
  REG({
    name: 'DeathCam',
    desc: '死亡后 6 秒内显示击杀者名字、距离、伤害与相对方向箭头（数据来自被打中的 hurt 事件）。',
    cat: 'Combat',
    settings: [
      B('Enabled', 'enabled', '总开关', 1),
      N('Size', 'size', 13, 9, 22, 1, '字号')
    ]
  });

  /* ── 低弹预警 ───────────────────────────────────────────────────────── */
  REG({
    name: 'LowAmmoAlert',
    desc: '弹匣低于阈值（默认 25%）时响一次提示音并提示，跨过阈值才响，不会每帧叫。',
    cat: 'Combat',
    settings: [
      B('Enabled', 'enabled', '总开关', 1),
      N('Threshold %', 'ratio', 25, 5, 60, 5, '弹匣低于这个百分比就报警'),
      B('Toast', 'text', '同时在屏幕提示剩余弹数', 1)
    ]
  });
})();

/* ===== modules/Combat/TriggerBot.js ===== */
try{



(() => {
  'use strict';

  if (ErosClientGames.isGameFrameLocation(location)) {
    bootGame();
  }

  const CHANNEL = 'erosclient-combat';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const MIN_SEND_INTERVAL_MS = 100;
  const HEARTBEAT_MS = 500;

  let lastSentKey = '';
  let lastSentAt = 0;

  function findGameFrame() {
    // 全部代码已经跑在游戏 iframe 里，配置直接发给自己，省掉跨 frame 一跳
    if (ErosClientGames.isGameFrameLocation(location)) {
      return { contentWindow: window };
    }

    for (const frame of document.querySelectorAll('iframe')) {
      if (ErosClientGames.isGameFrame(frame)) {
        return frame;
      }
    }

    return null;
  }

  function setting(module, name, fallback) {
    const value = module.settings.find((entry) => entry.n === name);
    return value ? value.v : fallback;
  }

  function syncConfig() {
    const module = getMod('TriggerBot');

    if (!module) {
      return;
    }

    const now = performance.now();

    if (now - lastSentAt < MIN_SEND_INTERVAL_MS) {
      return;
    }

    const config = {
      channel: CHANNEL,
      type: 'config',
      module: 'triggerbot',
      enabled: Boolean(module.on),
      wallCheck: Boolean(setting(module, 'Wall Check', true)),
      fov: Math.max(5, Math.min(180, Number(setting(module, 'Fov', 90)) || 90)),
      netRange: Math.max(1, Math.min(140, Number(setting(module, 'Net Range', 140)) || 140)),
      fireDelay: Math.max(0, Math.min(500, Number(setting(module, 'Fire Interval', 0)) || 0)),
      walls: Boolean(setting(module, 'Wall Check', true))
    };
    const key = JSON.stringify(config);

    if (key === lastSentKey && now - lastSentAt < HEARTBEAT_MS) {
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
    name: 'TriggerBot',
    desc: 'Automatically fires when an enemy is under the crosshair.',
    cat: "Combat",
    nm: { l: 'triggerbot', ls: 'trigger bot', n: 'TriggerBot', ns: 'Trigger Bot' },
    disp: '',
    settings: [
      { t: 'b', n: 'Wall Check', d: 'Only auto-fire when the target is not behind a wall.', v: 1 },
      { t: 's', n: 'Predict', d: '延迟提前量（毫秒）：准星判定按目标预测位置算，联机补偿更准', k: 'predict', v: 60, min: 0, max: 400, step: 10 }
    ],
    onRender: syncConfig,
    onEnable() {}
  });

  function bootGame() {
    let attempts = 0;

    function start() {
      const bridge = window.ErosClientGame;

      if (!bridge) {
        if (attempts++ < 100) {
          setTimeout(start, 25);
        }

        return;
      }

      installGame(bridge);
    }

    start();
  }

  function installGame(bridge) {
    let enabled = false;
    let wallCheck = true;
    let fov = 90;
    let netRange = 140;
    let fireDelay = 0;
    let walls = true;
    let lastFireAt = 0;

    bridge.onConfig('erosclient-combat', (data) => {
      if (data.type !== 'config' || data.module !== 'triggerbot') {
        return;
      }

      enabled = Boolean(data.enabled);
      wallCheck = data.wallCheck !== false;
      walls = data.walls !== false;
      fov = Number.isFinite(Number(data.fov)) && Number(data.fov) > 0 ? bridge.clamp(Number(data.fov), 5, 180) : 90;
      netRange = Number.isFinite(Number(data.netRange)) && Number(data.netRange) > 0 ? bridge.clamp(Number(data.netRange), 1, 140) : 140;
      fireDelay = Number.isFinite(Number(data.fireDelay)) ? bridge.clamp(Number(data.fireDelay), 0, 500) : 0;

      if (!enabled) {
        bridge.requestAutoFire('trigger', false);
      }
    });

    bridge.onBeforeArsenalUpdate(() => {
      if (!enabled) {
        bridge.requestAutoFire('trigger', false);
        return;
      }

      const context = bridge.getContext();

      if (!context) {
        bridge.requestAutoFire('trigger', false);
        return;
      }

      const { player, camera, actors } = context;
      const forward = player.pos.clone();
      camera.getWorldDirection(forward);

      const eye = camera.position;
      let bestT = Infinity;

      for (const actor of actors) {
        if (!bridge.isEnemy(actor, player)) {
          continue;
        }

        const height = Number(actor.e?.h) > 0.2 ? Number(actor.e.h) : 1.8;
        const x = actor.pos.x;
        const y = actor.pos.y;
        const z = actor.pos.z;
        const toX = x - eye.x;
        const toY = y + height * 0.5 - eye.y;
        const toZ = z - eye.z;
        const toLen = Math.hypot(toX, toY, toZ) || 1;

        if (fov < 180) {
          const dot = (toX * forward.x + toY * forward.y + toZ * forward.z) / toLen;

          if (dot < Math.cos((fov * Math.PI) / 180)) {
            continue;
          }
        }

        const t = bridge.rayAabb(
          eye.x, eye.y, eye.z,
          forward.x, forward.y, forward.z,
          x - 0.4, y + 0.05, z - 0.4,
          x + 0.4, y + height, z + 0.4,
          netRange
        );

        if (t !== null && t < bestT) {
          bestT = t;
        }
      }

      if (bestT === Infinity) {
        bridge.requestAutoFire('trigger', false);
        return;
      }

      if (wallCheck || walls) {
        const hit = {
          x: eye.x + forward.x * bestT,
          y: eye.y + forward.y * bestT,
          z: eye.z + forward.z * bestT
        };

        if (!bridge.worldLineClear(eye, hit)) {
          bridge.requestAutoFire('trigger', false);
          return;
        }
      }

      if (fireDelay > 0 && performance.now() - lastFireAt < fireDelay) {
        return;
      }

      lastFireAt = performance.now();
      bridge.requestAutoFire('trigger', true);
    }, 10);
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Combat/TriggerBot.js')}catch(_){};__SX_ERRS.push('SEG@modules/Combat/TriggerBot.js: '+(_e&&_e.message));}

/* ===== modules/Combat/NoRecoil.js ===== */
try{

(() => {
  'use strict';

  /* 游戏帧直注（扩展形式）也必须完成 register，否则面板里看不到 NoRecoil，
   * 而游戏侧 on('norecoil') 仍在消费 —— 开关永远无法打开。bootGame 保持先跑，
   * register 完成后再按原语义退出，不执行父帧跨 frame 逻辑。 */
  const GAME_FRAME_BOOT = location.hostname === 'www.bilibilitoy.com' && (location.pathname.startsWith('/toy/golden-hour/') || location.pathname.startsWith('/toy/potatoepic/'));
  if (GAME_FRAME_BOOT) bootGame();

  const CHANNEL = 'erosclient-combat';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const gamePrefix = () => (document.documentElement?.getAttribute('data-erosclient-game') === 'potatoepic' || location.pathname.includes('/potatoepic/')) ? '/toy/potatoepic/' : '/toy/golden-hour/';
  const HEARTBEAT_MS = 500;

  let lastSentKey = '';
  let lastSentAt = 0;

  function findGameFrame() {
    for (const frame of document.querySelectorAll('iframe')) {
      if (frame.src.startsWith(`${GAME_ORIGIN}${gamePrefix()}`)) {
        return frame;
      }
    }

    return null;
  }

  function syncConfig() {
    const module = getMod('NoRecoil');

    if (!module) {
      return;
    }

    const now = performance.now();
    const config = {
      channel: CHANNEL,
      type: 'config',
      module: 'norecoil',
      enabled: Boolean(module.on)
    };
    const key = JSON.stringify(config);

    if (key === lastSentKey && now - lastSentAt < HEARTBEAT_MS) {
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
    name: 'NoRecoil',
    desc: 'Removes weapon recoil, spread and camera shake.',
    cat: "Combat",
    nm: { l: 'norecoil', ls: 'no recoil', n: 'NoRecoil', ns: 'No Recoil' },
    disp: '',
    settings: [],
    onRender: syncConfig,
    onEnable() {}
  });
  if (GAME_FRAME_BOOT) return;

  function bootGame() {
    let attempts = 0;

    function start() {
      const bridge = window.ErosClientGame;

      if (!bridge) {
        if (attempts++ < 100) {
          setTimeout(start, 25);
        }

        return;
      }

      installGame(bridge);
    }

    start();
  }

  function installGame(bridge) {
    if (bridge.game === 'potatoepic') {
      installPotatoNoRecoil(bridge);
      return;
    }

    bridge.setRecoilSuppressed('norecoil', false);

    bridge.onConfig('erosclient-combat', (data) => {
      if (data.type !== 'config' || data.module !== 'norecoil') {
        return;
      }

      bridge.setRecoilSuppressed('norecoil', Boolean(data.enabled));
    });

    bridge.onBeforePlayerUpdate(() => {
      if (!bridge.isRecoilSuppressed()) {
        return;
      }

      const player = bridge.getGH()?.debug?.player;

      if (!player) {
        return;
      }

      player.recoilPitch = 0;
      player.recoilYaw = 0;
      player.shake = 0;
      player.gunShake = 0;
      player.kickPitch = 0;
      player.kickRoll = 0;
      player.kickPS = 0;
      player.kickRS = 0;
    }, 30);

    function installWrappers() {
      const debug = bridge.getGH()?.debug;

      if (!debug) {
        return;
      }

      const recoil = debug.arsenal?.recoil;

      if (recoil && typeof recoil.step === 'function' && !recoil.step.__erosclientNoRecoilWrapped) {
        const originalStep = recoil.step;
        const wrappedStep = function wrappedNoRecoilStep(dt, player) {
          if (!bridge.isRecoilSuppressed()) {
            return originalStep.call(this, dt, player);
          }

          const pitch = player.pitch;
          const yaw = player.yaw;
          const result = originalStep.call(this, dt, player);

          player.pitch = pitch;
          player.yaw = yaw;
          this.rp = 0;
          this.rvp = 0;
          this.ry = 0;
          this.rvy = 0;
          this.lp = pitch;
          this.ly = yaw;

          if (this.cam) {
            this.cam.pitch = 0;
            this.cam.yaw = 0;
            this.cam.roll = 0;
            this.cam.fov = 0;
            this.cam.back = 0;
            this.cam.up = 0;
          }

          if (this.wk) {
            this.wk.back = 0;
            this.wk.up = 0;
            this.wk.side = 0;
            this.wk.pitch = 0;
            this.wk.yaw = 0;
            this.wk.roll = 0;
          }

          return result;
        };

        Object.defineProperty(wrappedStep, '__erosclientNoRecoilWrapped', { value: true });
        recoil.step = wrappedStep;
      }

      const viewmodel = debug.ctx?.vm || debug.vm;

      if (viewmodel && typeof viewmodel.kick === 'function' && !viewmodel.kick.__erosclientNoRecoilWrapped) {
        const originalKick = viewmodel.kick;
        const wrappedKick = function wrappedNoRecoilKick(...args) {
          if (bridge.isRecoilSuppressed()) {
            return;
          }

          return originalKick.apply(this, args);
        };

        Object.defineProperty(wrappedKick, '__erosclientNoRecoilWrapped', { value: true });
        viewmodel.kick = wrappedKick;
      }
    }

    installWrappers();
    setInterval(installWrappers, 500);
  }

  function installPotatoNoRecoil(bridge) {
    let enabled = false;
    let game = null;
    let aimYaw = null;
    let aimPitch = null;

    function isShotgun(args) {
      const xz = window.XZ;
      const held = window.game?.player?.inv?.held;

      if (args) {
        for (const value of args) {
          if (typeof value !== 'string' || typeof xz?.gun !== 'function') {
            continue;
          }

          const gun = xz.gun(value);

          if (gun && Number(gun.pellets) > 1) {
            return true;
          }
        }
      }

      if (held && typeof xz?.gun === 'function') {
        const gun = xz.gun(held);
        return Boolean(gun && Number(gun.pellets) > 1);
      }

      return false;
    }

    function wrapMethod(object, name, marker, replacement) {
      if (!object || typeof object[name] !== 'function' || object[name][marker]) {
        return;
      }

      const original = object[name];
      const wrapped = function wrappedPotatoNoRecoil(...args) {
        if (!enabled) {
          return original.apply(this, args);
        }

        if (name === 'spreadNow' && isShotgun(args)) {
          return original.apply(this, args);
        }

        return replacement(original, this, args);
      };

      Object.defineProperty(wrapped, marker, { value: true });
      object[name] = wrapped;
    }

    function installHooks() {
      const next = window.game;

      if (next) {
        game = next;

        const renderer = game.renderer;

        if (renderer) {
          wrapMethod(renderer, 'setCamera', '__erosclientNoRecoilCamera', (original, context, args) => {
            if (window.ErosClientAuraSilent) {
              return original.apply(context, args);
            }

            if (Number.isFinite(aimYaw)) args[1] = aimYaw;
            if (Number.isFinite(aimPitch)) args[2] = aimPitch;
            return original.apply(context, args);
          });
        }

        if (typeof game.render === 'function') {
          wrapMethod(game, 'render', '__erosclientNoRecoilRender', (original, context, args) => {
            if (window.ErosClientAuraSilent) {
              return original.apply(context, args);
            }

            const player = game.player;
            const yaw = player?.yaw;
            const pitch = player?.pitch;
            const result = original.apply(context, args);

            if (player) {
              player.yaw = yaw;
              player.pitch = pitch;
            }

            return result;
          });
        }
      }

      for (const xz of [window.XZ, window.XZGUNS]) {
        if (!xz || typeof xz !== 'object') continue;

        wrapMethod(xz, 'kick', '__erosclientNoRecoilPotato', (original, context, args) => undefined);
        wrapMethod(xz, 'shake', '__erosclientNoRecoilPotato', (original, context, args) => undefined);
        wrapMethod(xz, 'recoilOf', '__erosclientNoRecoilPotato', (original, context, args) => 0);
        wrapMethod(xz, 'spreadNow', '__erosclientNoRecoilPotato', (original, context, args) => 0);
        wrapMethod(xz, 'shakeNow', '__erosclientNoRecoilPotato', (original, context, args) => null);
      }
    }

    function frame() {
      if (game?.player && enabled && !window.ErosClientAuraSilent) {
        aimYaw = game.player.yaw;
        aimPitch = game.player.pitch;
      }

      requestAnimationFrame(frame);
    }

    bridge.onConfig('erosclient-combat', (data) => {
      if (data.type !== 'config' || data.module !== 'norecoil') {
        return;
      }

      enabled = Boolean(data.enabled);
      installHooks();
    });

    installHooks();
    setInterval(installHooks, 500);
    requestAnimationFrame(frame);
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Combat/NoRecoil.js')}catch(_){};__SX_ERRS.push('SEG@modules/Combat/NoRecoil.js: '+(_e&&_e.message));}

/* ===== modules/Combat/Aura.js ===== */
try{


(() => {
  'use strict';

  const CHANNEL = 'erosclient-combat';

  /* 同上：游戏帧直注时先 bootGame，注册 Aura 后再退出，避免面板缺项。 */
  const GAME_FRAME_BOOT = location.hostname === 'www.bilibilitoy.com' && (location.pathname.startsWith('/toy/golden-hour/') || location.pathname.startsWith('/toy/potatoepic/'));
  if (GAME_FRAME_BOOT) bootGame();

  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const gamePrefix = () => (document.documentElement?.getAttribute('data-erosclient-game') === 'potatoepic' || location.pathname.includes('/potatoepic/')) ? '/toy/potatoepic/' : '/toy/golden-hour/';
  const potato = window.ErosClientGameId === 'potatoepic' || location.pathname.includes('/potatoepic/');
  const MIN_SEND_INTERVAL_MS = 100;
  const HEARTBEAT_MS = 500;

  let lastSentKey = '';
  let lastSentAt = 0;
  let cachedFrame = null;

  function findGameFrame() {
    if (cachedFrame?.isConnected &&
        cachedFrame.src.startsWith(`${GAME_ORIGIN}${gamePrefix()}`)) {
      return cachedFrame;
    }

    cachedFrame = null;

    for (const frame of document.querySelectorAll('iframe')) {
      if (frame.src.startsWith(`${GAME_ORIGIN}${gamePrefix()}`)) {
        cachedFrame = frame;
        return frame;
      }
    }

    return null;
  }

  function setting(module, name, fallback) {
    const value = module.settings.find((entry) => entry.n === name);
    return value ? value.v : fallback;
  }

  function syncConfig() {
    const module = getMod('Aura');

    if (!module) {
      return;
    }

    const now = performance.now();

    if (now - lastSentAt < MIN_SEND_INTERVAL_MS) {
      return;
    }

    const modeSetting = module.settings.find((entry) => entry.n === 'Mode');
    const modeValue = modeSetting?.vals?.[modeSetting.v];
    const mode = potato
      ? (['Single', 'Multi', 'Switch'].includes(modeValue) ? modeValue : 'Switch')
      : (modeValue === 'Single' ? 'Single' : 'Switch');
    const range = Math.max(0, Math.min(potato ? 1000 : 120, Number(setting(module, 'Range', 20)) || 0));
    const config = {
      channel: CHANNEL,
      type: 'config',
      module: 'aura',
      enabled: Boolean(module.on),
      mode,
      range
    };

    if (potato) {
      config.attackThroughWalls = Boolean(setting(module, 'Attack through walls', true));
      config.randomAimPoint = Boolean(setting(module, 'Random aim point', false));
      config.moveFix = Boolean(setting(module, 'Move Fix', false));
    } else {
      config.wallCheck = Boolean(setting(module, 'Wall Check', true));
      config.ads = Boolean(setting(module, 'ADS', false));
    }
    const key = JSON.stringify(config);

    if (key === lastSentKey && now - lastSentAt < HEARTBEAT_MS) {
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

  const settings = [
    {
      t: 'e',
      n: 'Mode',
      d: 'Switch cycles between targets; Single stays on one target until it is lost.',
      v: 0,
      vals: ['Switch', 'Single']
    },
    {
      t: 'n',
      n: 'Range',
      d: 'The range at which to attack enemies.',
      v: 20,
      min: 0,
      max: potato ? 1000 : 120,
      step: 0.5
    }
  ];

  if (potato) {
    const auraMode = settings.find((entry) => entry.n === 'Mode');

    if (auraMode) {
      auraMode.d = 'Single stays on one target; Multi fires one shot at every target in range; Switch cycles after each attack.';
      auraMode.v = 2;
      auraMode.vals = ['Single', 'Multi', 'Switch'];
    }

    settings.push(
      {
        t: 'b',
        n: 'Attack through walls',
        d: 'Whether or not to attack through walls',
        v: 1
      },
      {
        t: 'b',
        n: 'Random aim point',
        d: 'Aims at a random point inside the head AABB each shot.',
        v: 0
      },
      {
        t: 'b',
        n: 'Move Fix',
        d: 'Keeps your movement direction while aura rotates, like Rise movement correction.',
        v: 0
      },
      // 以下四项原属 KillAura（已合并进 Aura）：游戏侧 erosclient-aura 的
      // pick/aim/strike 本来就认这些键，只是面板此前没挂出来，属于"有实现没入口"。
      {
        t: 'n',
        n: 'Max Targets',
        d: '多目标轮转时的目标数（服务端一帧只吃一发，按游标轮流出枪）。',
        v: 1,
        min: 1,
        max: 12,
        step: 1
      },
      {
        t: 'e',
        n: 'Priority',
        d: '先打谁：Distance 最近 / Health 残血 / Angle 准星最正。',
        v: 0,
        vals: ['Distance', 'Health', 'Angle']
      },
      {
        t: 'n',
        n: 'CPS',
        d: '出手频率上限，联机时受服务端攻击节奏约束。',
        v: 8,
        min: 1,
        max: 20,
        step: 1
      },
      {
        t: 'b',
        n: 'Invisible',
        d: '隐身目标也打。',
        v: 0
      },
      {
        t: 's',
        n: 'Predict',
        d: '延迟提前量（毫秒）：按目标速度往前推，补偿服务端旧位姿',
        k: 'predict',
        v: 60,
        min: 0,
        max: 400,
        step: 10
      }
    );
  } else {
    settings.push(
      {
        t: 'b',
        n: 'Wall Check',
        d: 'Only attack targets that are not behind walls.',
        v: 1
      },
      {
        t: 'b',
        n: 'ADS',
        d: 'Silently request ADS on the server while attacking.',
        v: 0
      }
    );
  }

  register({
    name: 'Aura',
    desc: 'Automatically attacks nearby enemies.',
    cat: "Combat",
    nm: { l: 'aura', ls: 'aura', n: 'Aura', ns: 'Aura' },
    disp: 'Mode',
    settings,
    onRender: syncConfig,
    onEnable() {}
  });
  if (GAME_FRAME_BOOT) return;

  function bootGame() {
    let attempts = 0;

    function start() {
      const bridge = window.ErosClientGame;

      if (!bridge) {
        if (attempts++ < 100) {
          setTimeout(start, 25);
        }

        return;
      }

      installGame(bridge);
    }

    start();
  }

  function installGame(bridge) {
    if (bridge.game === 'potatoepic') {
      installPotatoAura(bridge);
      return;
    }

    let config = {
      enabled: false,
      mode: 'Switch',
      range: 20,
      wallCheck: true,
      ads: false
    };
    let target = null;
    let singleTarget = null;
    let syntheticAds = false;
    const lastAttacks = new WeakMap();
    const remoteTracks = new WeakMap();
    const LEAD_SECONDS = 0.1;
    let latestSnapshot = null;
    let latestSnapshotPlayers = new Map();
    let aimScratch = null;
    let cachedAim = null;

    function currentSnapshot() {
      const snapshot = bridge.getRawSnapshot?.();

      if (!snapshot?.players) {
        return latestSnapshot;
      }

      if (!latestSnapshot ||
          (Number(snapshot.tick) || 0) >= (Number(latestSnapshot.tick) || 0) ||
          (Number(snapshot.time) || 0) > (Number(latestSnapshot.time) || 0)) {
        latestSnapshot = snapshot;
        latestSnapshotPlayers.clear();

        for (const player of snapshot.players) {
          latestSnapshotPlayers.set(player.id, player);
        }
      }

      return latestSnapshot;
    }

    function releaseAds() {
      if (!syntheticAds) {
        return;
      }

      syntheticAds = false;

      if (bridge.physicalRmb) {
        return;
      }

      bridge.getGH()?.debug?.input?.keys?.delete('Mouse2');
    }

    function setAds(wanted) {
      const input = bridge.getGH()?.debug?.input;

      if (!wanted || !input?.keys) {
        releaseAds();
        return;
      }

      if (bridge.physicalRmb) {
        syntheticAds = false;
        return;
      }

      if (!input.keys.has('Mouse2')) {
        input.keys.add('Mouse2');
        syntheticAds = true;
      }
    }

    function applySilentAds() {
      if (!syntheticAds) {
        return;
      }

      const debug = bridge.getGH()?.debug;
      const player = debug?.player;
      const arsenal = debug?.arsenal;

      if (player) {
        player.adsK = 0;
        player.zoom = 1;
      }

      if (arsenal) {
        arsenal.ads = 0;
        arsenal.adsHeld = false;
      }
    }

    function rawPlayer(actor) {
      currentSnapshot();

      if (!latestSnapshot || !actor || actor.id === undefined) {
        return null;
      }

      return latestSnapshotPlayers.get(actor.id) || null;
    }

    function rawSelf() {
      currentSnapshot();

      const debug = bridge.getGH()?.debug;
      const player = debug?.player;

      if (!player || !latestSnapshot) {
        return null;
      }

      return latestSnapshotPlayers.get(player.id) || null;
    }

    function rawSelfEye() {
      const me = rawSelf();

      if (!me) {
        return null;
      }

      const eyeHeight = me.sliding ? 0.72 : me.crouch ? 1 : 1.62;
      return { x: me.x, y: me.y + eyeHeight, z: me.z };
    }

    function rawHeight(player) {
      return player.sliding ? 0.95 : player.crouch ? 1.2 : 1.8;
    }

    function rawHeadPoint(actor, out) {
      const player = rawPlayer(actor);

      if (!player || player.alive === false || !actor?.pos || typeof bridge.headPoint !== 'function') {
        return false;
      }

      bridge.headPoint(actor, out);

      out.set(
        player.x + (out.x - actor.pos.x),
        player.y + (out.y - actor.pos.y),
        player.z + (out.z - actor.pos.z)
      );
      return true;
    }

    function isRemoteActor(actor) {
      return Boolean(
        actor &&
        document.body.classList.contains('online-session') &&
        actor.isPlayer !== true &&
        !actor.char &&
        !Array.isArray(actor.hit)
      );
    }

    function remoteLeadOffset(actor) {
      if (!isRemoteActor(actor) || !actor.pos) {
        return null;
      }

      const now = performance.now();
      const previous = remoteTracks.get(actor);

      if (!previous) {
        remoteTracks.set(actor, {
          x: actor.pos.x,
          y: actor.pos.y,
          z: actor.pos.z,
          time: now,
          vx: 0,
          vy: 0,
          vz: 0
        });
        return null;
      }

      const dt = (now - previous.time) / 1000;
      const mx = actor.pos.x - previous.x;
      const my = actor.pos.y - previous.y;
      const mz = actor.pos.z - previous.z;

      if (dt >= 0.004 && dt <= 0.25) {
        if (Math.hypot(mx, my, mz) > 3.5) {
          previous.vx = 0;
          previous.vy = 0;
          previous.vz = 0;
        } else {
          const vx = Math.max(-18, Math.min(18, mx / dt));
          const vy = Math.max(-18, Math.min(18, my / dt));
          const vz = Math.max(-18, Math.min(18, mz / dt));
          previous.vx = previous.vx * 0.6 + vx * 0.4;
          previous.vy = previous.vy * 0.6 + vy * 0.4;
          previous.vz = previous.vz * 0.6 + vz * 0.4;
        }

        previous.x = actor.pos.x;
        previous.y = actor.pos.y;
        previous.z = actor.pos.z;
        previous.time = now;
      }

      return {
        x: previous.vx * LEAD_SECONDS,
        y: previous.vy * LEAD_SECONDS,
        z: previous.vz * LEAD_SECONDS
      };
    }

    function targetValid(context) {
      const raw = rawPlayer(target);

      return Boolean(
        target &&
        context &&
        target.alive !== false &&
        (!raw || raw.alive !== false) &&
        context.actors.includes(target) &&
        bridge.isEnemy(target, context.player)
      );
    }

    function aimPoint(actor, eye, debug) {
      const range = Number(config.range) || 0;
      const rangeSq = range * range;
      const raw = rawPlayer(actor);
      const lead = raw ? null : remoteLeadOffset(actor);
      const point = aimScratch || (aimScratch = debug.player.pos.clone());

      if (!rawHeadPoint(actor, point)) {
        bridge.headPoint(actor, point);

        if (lead) {
          point.x += lead.x;
          point.y += lead.y;
          point.z += lead.z;
        }
      }

      let dx = point.x - eye.x;
      let dy = point.y - eye.y;
      let dz = point.z - eye.z;

      if (dx * dx + dy * dy + dz * dz <= rangeSq) {
        const visible = !config.wallCheck || bridge.worldLineClear(eye, point);

        if (visible) {
          return { x: point.x, y: point.y, z: point.z };
        }
      }

      if (raw) {
        point.set(raw.x, raw.y + rawHeight(raw) * 0.55, raw.z);
      } else {
        const height = Number(actor.e?.h) > 0.2 ? Number(actor.e.h) : 1.8;
        point.set(actor.pos.x, actor.pos.y + height * 0.55, actor.pos.z);

        if (lead) {
          point.x += lead.x;
          point.y += lead.y;
          point.z += lead.z;
        }
      }

      dx = point.x - eye.x;
      dy = point.y - eye.y;
      dz = point.z - eye.z;

      if (
        dx * dx + dy * dy + dz * dz <= rangeSq &&
        (!config.wallCheck || bridge.worldLineClear(eye, point))
      ) {
        return { x: point.x, y: point.y, z: point.z };
      }

      return null;
    }

    function selectTarget(context) {
      const { player, camera, debug, actors } = context;
      const eye = rawSelfEye() || camera.position;
      const range = Number(config.range) || 0;
      const rangeSq = range * range;
      const head = aimScratch || (aimScratch = player.pos.clone());
      const candidates = [];

      for (const actor of actors) {
        if (!bridge.isEnemy(actor, player)) {
          continue;
        }

        const raw = rawPlayer(actor);

        if (raw && raw.alive === false) {
          continue;
        }

        if (!rawHeadPoint(actor, head)) {
          bridge.headPoint(actor, head);
        }

        const dx = head.x - eye.x;
        const dy = head.y - eye.y;
        const dz = head.z - eye.z;
        const distance = dx * dx + dy * dy + dz * dz;

        if (distance > rangeSq) {
          continue;
        }

        candidates.push({ actor, distance });
      }

      if (candidates.length === 0) {
        return null;
      }

      if (config.mode === 'Single') {
        candidates.sort((left, right) => left.distance - right.distance);

        if (singleTarget) {
          const currentIndex = candidates.findIndex((entry) => entry.actor === singleTarget);

          if (currentIndex > 0) {
            const [current] = candidates.splice(currentIndex, 1);
            candidates.unshift(current);
          }
        }
      } else {
        candidates.sort((left, right) => {
          const leftTime = lastAttacks.get(left.actor) || 0;
          const rightTime = lastAttacks.get(right.actor) || 0;

          if (leftTime !== rightTime) {
            return leftTime - rightTime;
          }

          return left.distance - right.distance;
        });
      }

      for (const candidate of candidates) {
        const point = aimPoint(candidate.actor, eye, debug);

        if (!point) {
          continue;
        }

        if (config.mode === 'Single') {
          singleTarget = candidate.actor;
        }

        return { actor: candidate.actor, point };
      }

      return null;
    }

    function applyAura() {
      if (!config.enabled) {
        target = null;
        singleTarget = null;
        cachedAim = null;
        releaseAds();
        bridge.requestAutoFire('aura', false);
        return;
      }

      const context = bridge.getContext();

      if (!context) {
        target = null;
        singleTarget = null;
        cachedAim = null;
        releaseAds();
        bridge.requestAutoFire('aura', false);
        return;
      }

      const selected = selectTarget(context);

      if (!selected) {
        target = null;
        cachedAim = null;

        if (config.mode === 'Single') {
          singleTarget = null;
        }

        releaseAds();
        bridge.requestAutoFire('aura', false);
        return;
      }

      target = selected.actor;
      cachedAim = {
        actor: selected.actor,
        point: selected.point,
        tick: Number(currentSnapshot()?.tick) || 0
      };
      setAds(config.ads);
      applySilentAds();
      bridge.requestAutoFire('aura', true);
    }

    function resolveShot(eye, dir) {
      const auto = Boolean(bridge.hasAutoFireRequest?.('aura'));

      if (!config.enabled || !target || !bridge.active || bridge.uiOpen) {
        bridge.requestAutoFire('aura', false);
        return auto ? false : null;
      }

      const context = bridge.getContext();

      if (!targetValid(context)) {
        target = null;
        bridge.requestAutoFire('aura', false);
        return auto ? false : null;
      }

      const camera = bridge.getGH()?.debug?.gfx?.camera;
      const thirdPerson = bridge.getFeature('thirdperson');
      const rawOrigin = rawSelfEye();
      const shotTick = Number(currentSnapshot()?.tick) || 0;
      const origin = rawOrigin || thirdPerson?.getEye?.() || eye || camera?.position;

      if (!origin) {
        bridge.requestAutoFire('aura', false);
        return auto ? false : null;
      }

      const point = cachedAim && cachedAim.actor === target &&
        cachedAim.tick === (Number(currentSnapshot()?.tick) || 0)
        ? cachedAim.point
        : aimPoint(target, origin, bridge.getGH().debug);

      if (!point) {
        bridge.requestAutoFire('aura', false);
        return auto ? false : null;
      }

      const dx = point.x - origin.x;
      const dy = point.y - origin.y;
      const dz = point.z - origin.z;
      const length = Math.hypot(dx, dy, dz);

      if (length < 1e-4) {
        bridge.requestAutoFire('aura', false);
        return auto ? false : null;
      }

      const out = dir && typeof dir.clone === 'function'
        ? dir.clone()
        : bridge.getGH().debug.player.pos.clone();

      out.x = dx / length;
      out.y = dy / length;
      out.z = dz / length;
      if (shotTick > 0) bridge.setShotSnapshot?.(rawOrigin || origin, shotTick);
      return out;
    }

    function canFireNow() {
      if (!config.enabled || !target) {
        return false;
      }

      const debug = bridge.getGH()?.debug;
      const arsenal = debug?.arsenal;

      if (!arsenal || arsenal.state !== 'ready' || arsenal.cool > 0) {
        return false;
      }

      if ((arsenal.pumpWait || 0) > 0 || debug.player?.mode === 'mantle') {
        return false;
      }

      return (arsenal.slot?.ammo || 0) > 0;
    }

    function installSprintLock() {
      const arsenal = bridge.getGH()?.debug?.arsenal;

      if (!arsenal) {
        return;
      }

      if (
        typeof arsenal.blocksSprint === 'function' &&
        !arsenal.blocksSprint.__erosclientAuraSprintUnlock
      ) {
        const originalBlocksSprint = arsenal.blocksSprint;
        const wrappedBlocksSprint = function wrappedAuraBlocksSprint(...args) {
          if (!config.enabled) {
            return originalBlocksSprint.apply(this, args);
          }

          const sinceFire = this.sinceFire;
          this.sinceFire = 999;

          try {
            return originalBlocksSprint.apply(this, args);
          } finally {
            this.sinceFire = sinceFire;
          }
        };

        Object.defineProperty(wrappedBlocksSprint, '__erosclientAuraSprintUnlock', { value: true });
        arsenal.blocksSprint = wrappedBlocksSprint;
      }

      if (!arsenal.__erosclientAuraSprintLockPatched) {
        try {
          let storedSprintLock = Number(arsenal.sprintLock) || 0;

          Object.defineProperty(arsenal, 'sprintLock', {
            configurable: true,
            enumerable: true,
            get() {
              return config.enabled ? 0 : storedSprintLock;
            },
            set(value) {
              storedSprintLock = Number(value) || 0;
            }
          });

          Object.defineProperty(arsenal, '__erosclientAuraSprintLockPatched', { value: true });
        } catch {

        }
      }
    }

    bridge.onConfig('erosclient-combat', (data) => {
      if (data.type !== 'config' || data.module !== 'aura') {
        return;
      }

      const range = Number(data.range);
      const mode = data.mode === 'Single' ? 'Single' : 'Switch';

      if (config.mode !== mode) {
        singleTarget = null;
      }

      config = {
        enabled: Boolean(data.enabled),
        mode,
        range: Number.isFinite(range) ? bridge.clamp(range, 0, bridge.game === 'potatoepic' ? 1000 : 120) : 20,
        wallCheck: data.wallCheck !== false,
        ads: Boolean(data.ads)
      };

      bridge.setRecoilSuppressed('aura', config.enabled);

      if (!config.enabled) {
        target = null;
        singleTarget = null;
        cachedAim = null;
        releaseAds();
        bridge.requestAutoFire('aura', false);
      }
    });

    bridge.onBeforePlayerUpdate(applyAura, 20);

    bridge.onAfterArsenalUpdate(applySilentAds, 20);

    bridge.onWorldMove((context) => {
      if (!syntheticAds || !context.input || !(context.input.buttons & 8)) {
        return;
      }

      if (context.localInput === context.input) {
        context.localInput = { ...context.input };
      }

      context.localInput.buttons &= ~8;
    }, 20);

    bridge.onCombatFire((actor, eye, dir) => {
      const auto = Boolean(bridge.hasAutoFireRequest?.('aura'));

      if (!config.enabled || !bridge.active || bridge.uiOpen) {
        return auto ? false : null;
      }

      if (!target) {
        return auto ? false : null;
      }

      const redirected = resolveShot(eye, dir);

      if (!redirected) {
        if (auto) {
          bridge.requestAutoFire('aura', false);
          return false;
        }

        return null;
      }

      lastAttacks.set(target, performance.now());
      return redirected;
    }, 10);

    bridge.provide('aura', {
      isSyntheticAds: () => syntheticAds,
      getTarget: () => target,
      canFireNow,
      getAimPoint: (eye) => {
        if (!target) {
          return null;
        }

        const debug = bridge.getGH()?.debug;
        return debug ? aimPoint(target, eye, debug) : null;
      }
    });

    bridge.onReset(() => {
      releaseAds();
        bridge.requestAutoFire('aura', false);
    });

    installSprintLock();
    setInterval(installSprintLock, 500);
  }

  function installPotatoAura(bridge) {
    let enabled = false;
    let config = {
      mode: 'Switch',
      range: 20,
      attackThroughWalls: true,
      randomAimPoint: false,
      moveFix: false
    };
    let target = null;
    let singleTarget = null;
    let aimScratch = null;
    let randomAimEpoch = 0;
    const randomAimCache = new WeakMap();
    let renderAim = null;
    let aimPoint = null;
    let aimYaw = null;
    let aimPitch = null;
    let aimStamp = 0;
    let multiVolley = false;
    let originalGetBlock = null;
    let propsPlayer = null;
    let actualPlayerYaw = 0;
    let moveFixState = null;
    let clientMoveFixState = null;
    let netTickInstalled = false;
    let fireHooksInstalled = false;
    let auraMouseForced = false;
    let auraMouseSaved = false;
    let auraMouseGame = null;
    let triggerHookInstalled = false;
    let renderHookInstalled = false;

    function playerOrigin(player) {
      try {
        const actual = window.game?.player;
        const eye = typeof window.XZ?.eyeOf === 'function'
          ? window.XZ.eyeOf(actual || player)
          : null;

        if (eye && eye.every(Number.isFinite)) {
          return { x: eye[0], y: eye[1], z: eye[2] };
        }
      } catch {

      }

      const pos = player?.pos;
      const height = Math.max(0.2, Number(player?.e?.h) || 1.8);

      return {
        x: Number(pos?.[0] ?? pos?.x) || 0,
        y: (Number(pos?.[1] ?? pos?.y) || 0) + height * 0.9,
        z: Number(pos?.[2] ?? pos?.z) || 0
      };
    }

    function randomHeadAim(actor) {
      if (!config.randomAimPoint || !actor) {
        return null;
      }

      const key = actor._entity || actor;
      const cached = randomAimCache.get(key);
      const box = typeof bridge.headBox === 'function' ? bridge.headBox(actor) : null;

      if (!box || box.length < 6 || !box.every((value) => Number.isFinite(Number(value)))) {
        return null;
      }

      let placement = cached && cached.epoch === randomAimEpoch ? cached : null;

      if (!placement) {
        const random = () => (Math.random() + Math.random()) * 0.5;
        placement = {
          epoch: randomAimEpoch,
          u: random(),
          v: random(),
          w: random()
        };
        randomAimCache.set(key, placement);
      }

      const inset = 0.04;
      const minX = Number(box[0]) + inset;
      const minY = Number(box[1]) + inset;
      const minZ = Number(box[2]) + inset;
      const maxX = Number(box[3]) - inset;
      const maxY = Number(box[4]) - inset;
      const maxZ = Number(box[5]) - inset;

      return {
        x: minX + placement.u * Math.max(0, maxX - minX),
        y: minY + placement.v * Math.max(0, maxY - minY),
        z: minZ + placement.w * Math.max(0, maxZ - minZ)
      };
    }

    function validTarget(context, actor, eye) {
      if (!actor || actor.alive === false || !bridge.isEnemy(actor, context.player)) {
        return null;
      }

      const point = aimScratch || (aimScratch = context.player.pos.clone());
      bridge.headPoint(actor, point);

      const randomHead = randomHeadAim(actor);

      if (randomHead) {
        point.set(randomHead.x, randomHead.y, randomHead.z);
      }

      const dx = point.x - eye.x;
      const dy = point.y - eye.y;
      const dz = point.z - eye.z;
      const distance = Math.hypot(dx, dy, dz);

      if (distance > config.range) {
        return null;
      }

      if (!config.attackThroughWalls && !bridge.worldLineClear(eye, point)) {
        return null;
      }

      return { actor, point: { x: point.x, y: point.y, z: point.z }, distance };
    }

    function selectTarget(context) {
      const eye = playerOrigin(context.player);

      if (config.mode === 'Single' && target) {
        const current = validTarget(context, target, eye);

        if (current) {
          return current;
        }
      }

      let best = null;

      for (const actor of context.actors) {
        const candidate = validTarget(context, actor, eye);

        if (candidate && (!best || candidate.distance < best.distance)) {
          best = candidate;
        }
      }

      return best;
    }

    function targetAngles(eye, point) {
      const dx = point.x - eye.x;
      const dy = point.y - eye.y;
      const dz = point.z - eye.z;

      return {
        yaw: Math.atan2(-dx, -dz),
        pitch: Math.max(-1.5, Math.min(1.5, Math.atan2(dy, Math.hypot(dx, dz))))
      };
    }

    function clearFireAim() {
      aimYaw = null;
      aimPitch = null;

      if (originalGetBlock) {
        try {
          window.game.world.getBlock = originalGetBlock;
        } catch {

        }

        originalGetBlock = null;
      }
    }

    function movementYaw(yaw, forward, strafe) {
      let angle = (Number(yaw) || 0) * 180 / Math.PI;

      if (forward < 0) {
        angle += 180;
      }

      let factor = 1;

      if (forward < 0) {
        factor = -0.5;
      } else if (forward > 0) {
        factor = 0.5;
      }

      if (strafe > 0) {
        angle -= 90 * factor;
      }

      if (strafe < 0) {
        angle += 90 * factor;
      }

      return angle;
    }

    function angleDistance(a, b) {
      let difference = (a - b) % 360;

      if (difference > 180) {
        difference -= 360;
      }

      if (difference < -180) {
        difference += 360;
      }

      return Math.abs(difference);
    }

    function applyMoveFix(input, fromYaw, toYaw) {
      const forward = Number(input?.fwd) || 0;
      const strafe = Number(input?.strafe) || 0;

      if (!forward && !strafe) {
        return input;
      }

      const wanted = movementYaw(fromYaw, forward, strafe);
      let best = Infinity;
      let bestForward = forward;
      let bestStrafe = strafe;

      for (let candidateForward = -1; candidateForward <= 1; candidateForward++) {
        for (let candidateStrafe = -1; candidateStrafe <= 1; candidateStrafe++) {
          if (!candidateForward && !candidateStrafe) {
            continue;
          }

          const angle = movementYaw(toYaw, candidateForward, candidateStrafe);
          const distance = angleDistance(wanted, angle);

          if (distance < best) {
            best = distance;
            bestForward = candidateForward;
            bestStrafe = candidateStrafe;
          }
        }
      }

      return {
        ...input,
        fwd: bestForward,
        strafe: bestStrafe
      };
    }

    function installMoveFixHook(game) {
      if (!game || typeof game.readInput !== 'function') {
        return;
      }

      const originalReadInput = game.readInput;

      if (originalReadInput.__erosclientMoveFix) {
        return;
      }

      const wrapped = function auraReadInput(...args) {
        const input = originalReadInput.apply(this, args);

        if (!config.moveFix) {
          return input;
        }

        if (moveFixState) {
          return applyMoveFix(input, moveFixState.fromYaw, moveFixState.toYaw);
        }

        if (!renderAim || !Number(input?.fwd) && !Number(input?.strafe)) {
          return input;
        }

        const player = window.game?.player;

        if (!player) {
          return input;
        }

        const fromYaw = player === propsPlayer
          ? actualPlayerYaw
          : Number(player.yaw) || 0;
        clientMoveFixState = {
          fromYaw,
          toYaw: renderAim.yaw
        };

        return applyMoveFix(input, fromYaw, renderAim.yaw);
      };

      try {
        Object.defineProperty(wrapped, '__erosclientMoveFix', { value: true });
      } catch {

      }

      game.readInput = wrapped;
    }

    function installClientMoveFix(player) {
      if (!player || typeof player.tick !== 'function' || player.tick.__erosclientMoveFix) {
        return;
      }

      const originalTick = player.tick;

      const wrapped = function auraPlayerTick(...args) {
        const state = clientMoveFixState;
        const jumping = Boolean(args[0]?.jump);
        clientMoveFixState = null;

        if (!config.moveFix || (!state && !(jumping && renderAim))) {
          return originalTick.apply(this, args);
        }

        const oldYaw = aimYaw;
        aimYaw = state ? state.toYaw : renderAim.yaw;

        try {
          return originalTick.apply(this, args);
        } finally {
          aimYaw = oldYaw;
        }
      };

      try {
        Object.defineProperty(wrapped, '__erosclientMoveFix', { value: true });
      } catch {

      }

      player.tick = wrapped;
    }

    function installProps(player) {
      if (propsPlayer === player || !player || Object.getOwnPropertyDescriptor(player, 'yaw')?.get) {
        return;
      }

      const yawDescriptor = Object.getOwnPropertyDescriptor(player, 'yaw');
      const pitchDescriptor = Object.getOwnPropertyDescriptor(player, 'pitch');

      if ((yawDescriptor && !yawDescriptor.configurable) || (pitchDescriptor && !pitchDescriptor.configurable)) {
        return;
      }

      let actualYaw = Number(player.yaw) || 0;
      let actualPitch = Number(player.pitch) || 0;
      actualPlayerYaw = actualYaw;

      try {
        Object.defineProperty(player, 'yaw', {
          configurable: true,
          enumerable: yawDescriptor?.enumerable ?? true,
          get() {
            return aimYaw === null ? actualYaw : aimYaw;
          },
          set(value) {
            actualYaw = Number(value) || 0;
            actualPlayerYaw = actualYaw;
          }
        });

        Object.defineProperty(player, 'pitch', {
          configurable: true,
          enumerable: pitchDescriptor?.enumerable ?? true,
          get() {
            return aimPitch === null ? actualPitch : aimPitch;
          },
          set(value) {
            actualPitch = Number(value) || 0;
          }
        });

        propsPlayer = player;
      } catch {

      }
    }

    function beginFireAim() {
      if (multiVolley || !renderAim || !aimPoint) {
        return;
      }

      if (config.attackThroughWalls && !originalGetBlock && window.game?.world?.getBlock) {
        originalGetBlock = window.game.world.getBlock;

        try {
          window.game.world.getBlock = function auraGetBlock() {
            return 0;
          };
        } catch {
          originalGetBlock = null;
        }
      }

      aimYaw = renderAim.yaw;
      aimPitch = renderAim.pitch;
      const stamp = ++aimStamp;

      queueMicrotask(() => {
        if (stamp === aimStamp) {
          clearFireAim();
        }
      });
    }

    function installNetTickHook() {
      if (netTickInstalled) {
        return;
      }

      const z = window.XZE;

      if (!z?.Net || typeof z.Net.tick !== 'function') {
        return;
      }

      const original = z.Net.tick;

      z.Net.tick = function auraNetTick(...args) {
        const game = args[0];

        if (
          !enabled ||
          !target ||
          !renderAim ||
          !game?.player ||
          game.player !== window.game?.player
        ) {
          return original.apply(this, args);
        }

        installProps(game.player);
        installMoveFixHook(game);

        const oldYaw = aimYaw;
        const oldPitch = aimPitch;
        const oldMoveFix = moveFixState;
        const fromYaw = propsPlayer === game.player
          ? actualPlayerYaw
          : Number(game.player.yaw) || 0;
        moveFixState = config.moveFix
          ? { fromYaw, toYaw: renderAim.yaw }
          : null;
        aimYaw = renderAim.yaw;
        aimPitch = renderAim.pitch;

        try {
          return original.apply(this, args);
        } finally {
          aimYaw = oldYaw;
          aimPitch = oldPitch;
          moveFixState = oldMoveFix;
        }
      };

      try {
        Object.defineProperty(z.Net.tick, '__erosclientAuraNetTick', { value: true });
      } catch {

      }

      netTickInstalled = true;
    }

    function installTriggerHook(game) {
      if (triggerHookInstalled || !game || typeof game.handleInteraction !== 'function') {
        return;
      }

      triggerHookInstalled = true;
      const originalInteraction = game.handleInteraction;

      game.handleInteraction = function auraInteraction(...args) {
        const result = originalInteraction.apply(this, args);
        const xz = window.XZ;

        if (
          enabled &&
          target &&
          aimPoint &&
          renderAim &&
          this.player &&
          typeof xz?.trigger === 'function'
        ) {
          try {
            xz.trigger(this, true);

            const player = this.player;
            const gun = typeof xz.gun === 'function'
              ? xz.gun(player?.inv?.held)
              : null;
            const state = typeof xz.state === 'function'
              ? xz.state(player)
              : null;

            if (!multiVolley && gun && !gun.auto && state) {
              state.edge = true;
            }
          } catch {

          }
        }

        return result;
      };
    }

    function currentAimInjection() {
      if (!enabled || !target) {
        return null;
      }

      const aim = window.ErosClientAuraAimPoint;

      if (!aim || !aim.point || !aim.origin) {
        return null;
      }

      if (performance.now() - Number(aim.at || 0) > 150) {
        return null;
      }

      return aim;
    }

    function installFireHooks(xz) {
      if (fireHooksInstalled || !xz) {
        return;
      }

      fireHooksInstalled = true;

      if (typeof xz.trace === 'function' && !xz.trace.__erosclientAuraTrace) {
        const originalTrace = xz.trace;
        const wrappedTrace = function auraTrace(game, shooter, origin, direction, ...rest) {
          const aim = currentAimInjection();

          if (aim && game?.player && shooter === game.player) {
            const dx = aim.point.x - origin[0];
            const dy = aim.point.y - origin[1];
            const dz = aim.point.z - origin[2];
            const length = Math.hypot(dx, dy, dz);

            if (length > 0.001) {
              direction = [dx / length, dy / length, dz / length];
            }
          }

          return originalTrace.call(this, game, shooter, origin, direction, ...rest);
        };

        Object.defineProperty(wrappedTrace, '__erosclientAuraTrace', { value: true });
        xz.trace = wrappedTrace;
      }

      if (typeof xz.tracer === 'function' && !xz.tracer.__erosclientAuraTracer) {
        const originalTracer = xz.tracer;
        const wrappedTracer = function auraTracer(game, origin, endpoint, ...rest) {
          const aim = currentAimInjection();

          if (aim && game?.player) {
            endpoint = [aim.point.x, aim.point.y, aim.point.z];
          }

          return originalTracer.call(this, game, origin, endpoint, ...rest);
        };

        Object.defineProperty(wrappedTracer, '__erosclientAuraTracer', { value: true });
        xz.tracer = wrappedTracer;
      }

      if (typeof xz.fireSoundOf === 'function' && !xz.fireSoundOf.__erosclientAuraFireSound) {
        const originalFireSoundOf = xz.fireSoundOf;
        const wrappedFireSoundOf = function auraFireSoundOf(stack) {
          if (
            !multiVolley &&
            enabled &&
            target &&
            aimPoint &&
            renderAim &&
            window.game?.state === 'play' &&
            stack === window.game?.player?.inv?.held
          ) {
            beginFireAim();
          }

          return originalFireSoundOf.apply(this, arguments);
        };

        Object.defineProperty(wrappedFireSoundOf, '__erosclientAuraFireSound', { value: true });
        xz.fireSoundOf = wrappedFireSoundOf;
      }

      if (typeof xz.spreadNow === 'function' && !xz.spreadNow.__erosclientAuraSpread) {
        const originalSpread = xz.spreadNow;
        const wrappedSpread = function auraSpread(...args) {
          if (enabled && target && aimPoint && aimYaw !== null) {
            const key = args[1];
            const gun = key && typeof xz.gun === 'function' ? xz.gun(key) : null;

            if (gun && Number(gun.pellets) > 1) {
              const eye = playerOrigin(window.game?.player);
              const distance = Math.hypot(
                aimPoint.x - eye.x,
                aimPoint.y - eye.y,
                aimPoint.z - eye.z
              );
              const angle = Math.atan2(0.12, Math.max(1, distance)) * 180 / Math.PI;

              return Math.max(0.05, Math.min(0.8, angle * 0.8));
            }

            return 0;
          }

          return originalSpread.apply(this, args);
        };

        Object.defineProperty(wrappedSpread, '__erosclientAuraSpread', { value: true });
        xz.spreadNow = wrappedSpread;
      }

      const originalFired = xz.onFired;
      const wrappedFired = function auraFired(game, player, ...args) {
        try {
          return originalFired?.apply(this, arguments);
        } finally {
          if (player !== game?.player) {
            return;
          }

          randomAimEpoch++;
          clearFireAim();
          setFireHeld(false);

          const state = typeof xz.state === 'function' ? xz.state(player) : null;
          const gun = typeof xz.gun === 'function' ? xz.gun(player.inv?.held) : null;

          if (!multiVolley && enabled && target && gun && !gun.auto && state) {
            state.edge = true;
          }

          if (multiVolley) {
            if (state) {
              state.next = 1e9;
              state.edge = false;
            }

            return;
          }

          if (config.mode !== 'Multi' || !enabled || !target) {
            return;
          }

          const context = bridge.getContext();

          if (!context) {
            return;
          }

          const eye = playerOrigin(context.player);
          const fired = target;
          const seen = new Set([fired]);
          const candidates = [];

          for (const actor of context.actors) {
            if (seen.has(actor)) {
              continue;
            }

            const candidate = validTarget(context, actor, eye);

            if (candidate) {
              seen.add(actor);
              candidates.push(candidate);
            }
          }

          candidates.sort((left, right) => left.distance - right.distance);

          multiVolley = true;

          try {
            for (const candidate of candidates) {
              if (gun && typeof xz.rounds === 'function' && xz.rounds(player.inv.held) <= 0) {
                break;
              }

              const angles = targetAngles(eye, candidate.point);
              aimYaw = angles.yaw;
              aimPitch = angles.pitch;

              if (state) {
                state.next = 0;
              }

              const wasAuto = gun ? gun.auto : false;
              let autoChanged = false;

              try {
                if (gun) {
                  gun.auto = false;
                  autoChanged = true;
                }

                xz.trigger(game, true);
                xz.playerTick(game);
              } finally {
                if (autoChanged) {
                  gun.auto = wasAuto;
                }

                xz.trigger(game, false);
              }
            }

            if (state) {
              state.next = 1e9;
              state.edge = false;
            }

            const rate = Math.max(0.01, Number(gun?.rate) || 1);

            queueMicrotask(() => {
              const nextState = typeof xz.state === 'function' ? xz.state(player) : null;

              if (nextState) {
                nextState.next = (Number(game?.tickCount) || 0) + 20 / rate;
                nextState.edge = false;
              }
            });
          } finally {
            multiVolley = false;
            clearFireAim();
            setFireHeld(false);
          }
        }
      };

      Object.defineProperty(wrappedFired, '__erosclientAuraFired', { value: true });
      xz.onFired = wrappedFired;
    }

    function installRenderHook(game) {
      if (renderHookInstalled || !game || typeof game.drawMob !== 'function') {
        return;
      }

      renderHookInstalled = true;
      const originalDrawMob = game.drawMob;

      game.drawMob = function drawMobAura(entity, ...args) {
        if (entity !== this.player || !renderAim) {
          return originalDrawMob.call(this, entity, ...args);
        }

        const yaw = this.player.yaw;
        const pitch = this.player.pitch;
        const bodyYaw = this.player.bodyYaw;
        const prevBodyYaw = this.player.prevBodyYaw;

        this.player.yaw = renderAim.yaw;
        this.player.pitch = renderAim.pitch;
        this.player.bodyYaw = renderAim.yaw;
        this.player.prevBodyYaw = renderAim.yaw;

        try {
          return originalDrawMob.call(this, entity, ...args);
        } finally {
          this.player.yaw = yaw;
          this.player.pitch = pitch;
          this.player.bodyYaw = bodyYaw;
          this.player.prevBodyYaw = prevBodyYaw;
        }
      };
    }

    function setFireHeld(wanted) {
      const xz = window.XZ;

      if (!xz || typeof xz.trigger !== 'function') {
        return;
      }

      try {
        xz.trigger(window.game, wanted);
      } catch {

      }
    }

    function setAuraMouseHeld(wanted) {
      const game = window.game;

      if (!game || !Array.isArray(game.mouseBtn)) {
        return;
      }

      if (!wanted) {
        if (auraMouseForced) {
          if (auraMouseGame?.mouseBtn) {
            auraMouseGame.mouseBtn[0] = auraMouseSaved;
          }

          auraMouseForced = false;
          auraMouseGame = null;
        }

        return;
      }

      if (auraMouseForced && auraMouseGame === game) {
        game.mouseBtn[0] = true;
        return;
      }

      if (auraMouseForced && auraMouseGame?.mouseBtn) {
        auraMouseGame.mouseBtn[0] = auraMouseSaved;
      }

      auraMouseGame = game;
      auraMouseSaved = Boolean(game.mouseBtn[0]);
      auraMouseForced = true;
      game.mouseBtn[0] = true;
    }

    bridge.onConfig(CHANNEL, (data) => {
      if (data.type !== 'config' || data.module !== 'aura') {
        return;
      }

      const range = Number(data.range);
      const mode = ['Single', 'Multi', 'Switch'].includes(data.mode) ? data.mode : 'Switch';

      if (config.mode !== mode && mode !== 'Single') {
        singleTarget = null;
      }

      config = {
        mode,
        range: Number.isFinite(range) ? bridge.clamp(range, 0, 1000) : 20,
        attackThroughWalls: data.attackThroughWalls !== false,
        randomAimPoint: data.randomAimPoint === true,
        moveFix: data.moveFix === true
      };
      enabled = Boolean(data.enabled);
      randomAimEpoch++;

      if (!enabled) {
        target = null;
        singleTarget = null;
        renderAim = null;
        aimPoint = null;
        window.ErosClientAuraTarget = null;
        window.ErosClientAuraAimPoint = null;
        setAuraMouseHeld(false);
        clearFireAim();
        setFireHeld(false);
      }
    });

    bridge.onBeforePlayerUpdate(() => {
      if (!enabled) {
        target = null;
        singleTarget = null;
        renderAim = null;
        aimPoint = null;
        window.ErosClientAuraTarget = null;
        window.ErosClientAuraAimPoint = null;
        setAuraMouseHeld(false);
        setFireHeld(false);
        return;
      }

      const context = bridge.getContext();

      if (!context) {
        target = null;
        singleTarget = null;
        renderAim = null;
        aimPoint = null;
        window.ErosClientAuraTarget = null;
        window.ErosClientAuraAimPoint = null;
        setAuraMouseHeld(false);
        setFireHeld(false);
        return;
      }

      const eye = playerOrigin(context.player);
      const selected = selectTarget(context);

      if (!selected) {
        target = null;
        renderAim = null;
        aimPoint = null;
        window.ErosClientAuraTarget = null;
        window.ErosClientAuraAimPoint = null;
        setAuraMouseHeld(false);
        setFireHeld(false);

        if (config.mode === 'Single') {
          singleTarget = null;
        }

        return;
      }

      target = selected.actor;
      aimPoint = selected.point;
      window.ErosClientAuraTarget = selected.actor;
      window.ErosClientAuraTargetAt = performance.now();
      window.ErosClientAuraAimPoint = {
        origin: { x: eye.x, y: eye.y, z: eye.z },
        point: { x: selected.point.x, y: selected.point.y, z: selected.point.z },
        at: performance.now()
      };

      if (config.mode === 'Single') {
        singleTarget = target;
      }

      const angles = targetAngles(eye, selected.point);
      renderAim = {
        yaw: angles.yaw,
        pitch: angles.pitch,
        at: performance.now()
      };
      installRenderHook(window.game);
      installProps(window.game?.player);
      installMoveFixHook(window.game);
      installClientMoveFix(window.game?.player);
      installTriggerHook(window.game);
      installFireHooks(window.XZ);
      installNetTickHook();
      setAuraMouseHeld(true);
    });

    setInterval(installNetTickHook, 500);
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Combat/Aura.js')}catch(_){};__SX_ERRS.push('SEG@modules/Combat/Aura.js: '+(_e&&_e.message));}

/* ===== modules/Combat/CrouchShot.js ===== */
try{
(() => {
  'use strict';

  if (location.hostname === 'www.bilibilitoy.com' && location.pathname.startsWith('/toy/golden-hour/')) {
    bootGame();
    return;
  }

  const CHANNEL = 'erosclient-combat';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const HEARTBEAT_MS = 500;

  let lastSentKey = '';
  let lastSentAt = 0;

  function findGameFrame() {
    for (const frame of document.querySelectorAll('iframe')) {
      if (frame.src.startsWith(`${GAME_ORIGIN}/toy/golden-hour/`)) {
        return frame;
      }
    }

    return null;
  }

  function syncConfig() {
    const module = getMod('CrouchShot');

    if (!module) {
      return;
    }

    const now = performance.now();
    const config = {
      channel: CHANNEL,
      type: 'config',
      module: 'crouchshot',
      enabled: Boolean(module.on)
    };
    const key = JSON.stringify(config);

    if (key === lastSentKey && now - lastSentAt < HEARTBEAT_MS) {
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
  game: "goldenhour",
    name: 'CrouchShot',
    desc: 'Crouches before firing and releases after the shot.',
    cat: 'Combat',
    nm: { l: 'crouchshot', ls: 'crouch shot', n: 'CrouchShot', ns: 'Crouch Shot' },
    disp: '',
    settings: [],
    onRender: syncConfig,
    onEnable() {
      syncConfig();
    }
  });

  setInterval(syncConfig, 250);

  function bootGame() {
    let attempts = 0;

    function start() {
      const bridge = window.ErosClientGame;

      if (!bridge) {
        if (attempts++ < 100) {
          setTimeout(start, 25);
        }

        return;
      }

      installGame(bridge);
    }

    start();
  }

  function installGame(bridge) {
    let enabled = false;
    let owned = false;
    const suppressedShifts = new Set();

    function input() {
      return bridge.getGH()?.debug?.input;
    }

    function firing() {
      const target = input();

      return Boolean(
        bridge.physicalLmb ||
        target?.keys?.has('Mouse0') ||
        target?.down?.has('Mouse0')
      );
    }

    function weaponState() {
      const debug = bridge.getGH()?.debug;
      const arsenal = debug?.arsenal;
      const player = debug?.player;

      if (!arsenal || !player || !player.alive) {
        return null;
      }

      return { arsenal, player };
    }

    function canUseWeapon(state) {
      const { arsenal, player } = state;

      if (arsenal.state !== 'ready' && arsenal.state !== 'pump') {
        return false;
      }

      if ((arsenal.slot?.ammo || 0) <= 0) {
        return false;
      }

      if ((arsenal.pumpWait || 0) > 0 || player.mode === 'mantle') {
        return false;
      }

      return true;
    }

    function stopSprint() {
      const target = input();

      if (!target?.keys) {
        return;
      }

      for (const code of ['ShiftLeft', 'ShiftRight']) {
        if (target.keys.has(code)) {
          suppressedShifts.add(code);
          target.keys.delete(code);
          target.down?.delete(code);
        }
      }
    }

    function restoreSprint() {
      const target = input();

      if (target?.keys && suppressedShifts.size) {
        if (suppressedShifts.has('ShiftLeft') && bridge.physicalShiftLeft) {
          target.keys.add('ShiftLeft');
        }

        if (suppressedShifts.has('ShiftRight') && bridge.physicalShiftRight) {
          target.keys.add('ShiftRight');
        }
      }

      suppressedShifts.clear();
    }

    function press() {
      const target = input();

      if (!target?.keys) {
        return;
      }

      if (
        target.keys.has('KeyC') ||
        target.keys.has('ControlLeft') ||
        target.keys.has('ControlRight')
      ) {
        return;
      }

      target.keys.add('KeyC');
      owned = true;
    }

    function releaseCrouch() {
      const target = input();

      if (owned) {
        target?.keys?.delete('KeyC');
      }

      owned = false;
    }

    function release() {
      releaseCrouch();
      restoreSprint();
    }

    function update() {
      if (!enabled) {
        release();
        return;
      }

      if (!firing()) {
        release();
        return;
      }

      const state = weaponState();

      if (!state || !canUseWeapon(state)) {
        release();
        return;
      }

      const { arsenal } = state;

      if ((arsenal.sprintLock || 0) > 0 || (arsenal.cool || 0) > 0) {
        stopSprint();
        releaseCrouch();
        return;
      }

      stopSprint();
      press();
    }

    function releaseAfterShot() {
      if (!enabled) {
        return;
      }

      queueMicrotask(release);
    }

    bridge.onConfig('erosclient-combat', (data) => {
      if (data.type !== 'config' || data.module !== 'crouchshot') {
        return;
      }

      enabled = Boolean(data.enabled);

      if (!enabled) {
        release();
      }
    });

    bridge.onBeforePlayerUpdate(() => update(), 25);
    bridge.onBeforeArsenalUpdate(() => update(), 25);
    bridge.onCombatFire(() => {
      releaseAfterShot();
      return null;
    }, 25);

    bridge.onReset(release);
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Combat/CrouchShot.js')}catch(_){};__SX_ERRS.push('SEG@modules/Combat/CrouchShot.js: '+(_e&&_e.message));}

/* ===== modules/Combat/OneShot.js ===== */
try{

/*
 * OneShot —— 一击必杀（Combat）
 *
 * 两条路一起走：
 *   1) 覆写 XZ 的 cheat 判定，让 xzguns 自己的 oneshot 分支生效（本地权威世界是 1e5 伤害）
 *   2) 直接把 XZ.guns 里每把枪的 dmg 抬到设定值，不依赖上面那条分支
 * 只在本地权威（单机 / 靶场 / 自己开房当房主）成立，服务器模式伤害由服务端算。
 */
(() => {
  'use strict';

  register({
    name: 'OneShot',
    desc: 'Kills targets in one hit where damage is local',
    cat: 'Combat',
    nm: { l: 'oneshot', ls: 'oneshot', n: 'OneShot', ns: 'OneShot' },
    disp: '',
    settings: [
      { t: 's', n: 'Damage', k: 'damage', d: '写进枪械表的伤害值', v: 999, min: 20, max: 9999, step: 10 },
      { t: 'b', n: 'All Guns', k: 'allGuns', d: '所有枪械一起改，关掉只改手持', v: 1 },
      { t: 'b', n: 'Cheat Flag', k: 'cheat', d: '同时打开 xzguns 的 oneshot 判定', v: 1 },
      { t: 'b', n: 'Restore On Disable', k: 'restore', d: '关闭时还原原始伤害', v: 1 }
    ]
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Combat/OneShot.js')}catch(_){};__SX_ERRS.push('SEG@modules/Combat/OneShot.js: '+(_e&&_e.message));}

/* ===== modules/Combat/GunStats.js ===== */
try{

/*
 * 枪械本体参数（Combat）
 *
 * 这两个是真正属于枪战系统的：xzguns 的枪械表里 rate 是射速系数（越小越快），
 * dur 是换弹时长（毫秒）。直接改表，本地立刻生效。
 *
 * 字段来源：mods/xzguns/bundle.js
 *   rifle:    { dmg:12, rate:1, cap:5, kind:"mag", dur:500 }
 *   revolver: { dmg:8,  rate:2, cap:6, kind:"round", dur:500 }
 */
(() => {
  'use strict';

  register({
    name: 'RapidFire',
    desc: 'Raises fire rate',
    cat: 'Combat',
    nm: { l: 'rapidfire', ls: 'rapidfire', n: 'RapidFire', ns: 'RapidFire' },
    disp: '',
    settings: [
      { t: 's', n: 'Multiplier', k: 'mult', d: '射速倍数，越大越快', v: 3, min: 1, max: 10, step: 0.5 },
      { t: 'b', n: 'All Guns', k: 'allGuns', d: '所有枪一起改', v: 1 },
      { t: 'b', n: 'Restore On Disable', k: 'restore', v: 1 }
    ]
  });

  register({
    name: 'FastReload',
    desc: 'Shortens reload time',
    cat: 'Combat',
    nm: { l: 'fastreload', ls: 'fastreload', n: 'FastReload', ns: 'FastReload' },
    disp: '',
    settings: [
      { t: 's', n: 'Cut Percent', k: 'cut', d: '缩短百分比', v: 70, min: 10, max: 95, step: 5 },
      { t: 's', n: 'Min Ms', k: 'minMs', d: '最短换弹时间', v: 80, min: 20, max: 500, step: 10 },
      { t: 'b', n: 'All Guns', k: 'allGuns', v: 1 },
      { t: 'b', n: 'Restore On Disable', k: 'restore', v: 1 }
    ]
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Combat/GunStats.js')}catch(_){};__SX_ERRS.push('SEG@modules/Combat/GunStats.js: '+(_e&&_e.message));}

/* ===== modules/Combat/Extras.js ===== */
try{

/*
 * Combat 实战扩展
 *
 * Wallbang     忽略方块遮挡，隔墙判定
 * AimAssist    温和吸附，比 AimBot 自然，只在举枪时生效
 * TargetSwitch 目标锁定保持，防止在人堆里来回跳
 * Hitscan      必中：把命中盒拉到射线上再结算
 */
(() => {
  'use strict';

  register({
    name: 'Wallbang',
    desc: 'Ignores blocks between you and the target',
    cat: 'Combat',
    nm: { l: 'wallbang', ls: 'wallbang', n: 'Wallbang', ns: 'Wallbang' },
    disp: '',
    settings: [
      { t: 's', n: 'Max Thickness', k: 'thick', d: '允许穿过的方块厚度（格）', v: 3, min: 1, max: 16, step: 0.5 }
    ]
  });

  register({
    name: 'AimAssist',
    desc: 'Gentle aim magnetism while aiming',
    cat: 'Combat',
    nm: { l: 'aimassist', ls: 'aimassist', n: 'AimAssist', ns: 'AimAssist' },
    disp: '',
    settings: [
      { t: 's', n: 'FOV', k: 'fov', d: '只在这么宽的锥里吸', v: 8, min: 1, max: 45, step: 1 },
      { t: 's', n: 'Strength', k: 'strength', d: '吸附力度，越大越快', v: 6, min: 1, max: 20, step: 1 },
      { t: 's', n: 'Range', k: 'range', v: 48, min: 4, max: 128, step: 2 },
      { t: 's', n: 'Deadzone', k: 'deadzone', d: '锥中心多少度内不吸', v: 0.4, min: 0, max: 5, step: 0.1 },
      { t: 'b', n: 'Only While Aiming', k: 'aiming', d: '举枪时才生效', v: 1 },
      { t: 'b', n: 'Ignore Teammates', k: 'noAlly', v: 1 }
    ]
  });

  register({
    name: 'TargetSwitch',
    desc: 'Keeps the current target for a while',
    cat: 'Combat',
    nm: { l: 'targetswitch', ls: 'targetswitch', n: 'TargetSwitch', ns: 'TargetSwitch' },
    disp: '',
    settings: [
      { t: 's', n: 'Hold Ms', k: 'hold', d: '锁定保持多久', v: 400, min: 0, max: 3000, step: 50 },
      { t: 'b', n: 'Only Alive', k: 'alive', d: '目标没死就不换', v: 1 },
      { t: 'b', n: 'Clear On Death', k: 'clear', d: '目标死亡立刻解锁', v: 1 }
    ]
  });

  register({
    name: 'Hitscan',
    desc: 'Forces the shot to land',
    cat: 'Combat',
    nm: { l: 'hitscan', ls: 'hitscan', n: 'Hitscan', ns: 'Hitscan' },
    disp: '',
    settings: [
      { t: 's', n: 'Range', k: 'range', v: 6, min: 1, max: 32, step: 0.5 },
      { t: 's', n: 'CPS', k: 'cps', v: 12, min: 1, max: 20, step: 1 },
      { t: 'b', n: 'Only While Clicking', k: 'clicking', d: '按住左键才生效', v: 1 },
      { t: 's', n: 'Max Targets', k: 'maxTargets', v: 1, min: 1, max: 6, step: 1 }
    ]
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Combat/Extras.js')}catch(_){};__SX_ERRS.push('SEG@modules/Combat/Extras.js: '+(_e&&_e.message));}

/* ===== modules/Movement/Sprint.js ===== */
try{



(() => {
  'use strict';

  if (ErosClientGames.isGameFrameLocation(location)) {
    bootGame();
  }

  const CHANNEL = 'erosclient-movement';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const MIN_SEND_INTERVAL_MS = 100;
  const HEARTBEAT_MS = 500;

  let lastSentKey = '';
  let lastSentAt = 0;

  function findGameFrame() {
    // 全部代码已经跑在游戏 iframe 里，配置直接发给自己，省掉跨 frame 一跳
    if (ErosClientGames.isGameFrameLocation(location)) {
      return { contentWindow: window };
    }

    for (const frame of document.querySelectorAll('iframe')) {
      if (ErosClientGames.isGameFrame(frame)) {
        return frame;
      }
    }

    return null;
  }

  function setting(module, name, fallback) {
    const value = module.settings.find((entry) => entry.n === name);
    return value ? value.v : fallback;
  }

  function syncConfig() {
    const module = getMod('Sprint');

    if (!module) {
      return;
    }

    const now = performance.now();

    if (now - lastSentAt < MIN_SEND_INTERVAL_MS) {
      return;
    }

    const config = {
      channel: CHANNEL,
      type: 'config',
      module: 'sprint',
      enabled: Boolean(module.on)
    };
    const key = JSON.stringify(config);

    if (key === lastSentKey && now - lastSentAt < HEARTBEAT_MS) {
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
    name: 'Sprint',
    desc: 'Automatically sprints.',
    cat: "Movement",
    nm: { l: 'sprint', ls: 'sprint', n: 'Sprint', ns: 'Sprint' },
    disp: '',
    settings: [],
    onRender: syncConfig,
    onEnable() {}
  });

  function bootGame() {
    let attempts = 0;

    function start() {
      const bridge = window.ErosClientGame;

      if (!bridge) {
        if (attempts++ < 100) {
          setTimeout(start, 25);
        }

        return;
      }

      installGame(bridge);
    }

    start();
  }

  function installGame(bridge) {
    let enabled = false;
    let synthetic = false;

    function release() {
      if (!synthetic) {
        return;
      }

      synthetic = false;

      if (bridge.physicalShiftLeft) {
        return;
      }

      bridge.getGH()?.debug?.input?.keys?.delete('ShiftLeft');
    }

    function setSprint(wanted) {
      const input = bridge.getGH()?.debug?.input;

      if (!wanted || !input?.keys) {
        release();
        return;
      }

      if (bridge.physicalShiftLeft || bridge.physicalShiftRight) {
        if (synthetic && !bridge.physicalShiftLeft) {
          input.keys.delete('ShiftLeft');
        }

        synthetic = false;
        return;
      }

      if (!input.keys.has('ShiftLeft')) {
        input.keys.add('ShiftLeft');
        synthetic = true;
      }
    }

    bridge.onConfig('erosclient-movement', (data) => {
      if (data.type !== 'config' || data.module !== 'sprint') {
        return;
      }

      enabled = Boolean(data.enabled);

      if (!enabled) {
        release();
      }
    });

    bridge.onBeforePlayerUpdate(() => {
      if (!enabled) {
        release();
        return;
      }

      const context = bridge.getContext();

      if (!context) {
        release();
        return;
      }

      const input = context.input;
      const code = (name) => Boolean(input.keys?.has(name) || input.touchKeys?.has(name));
      const touchForward = Number(input.touchForward) || 0;
      const touchRight = Number(input.touchRight) || 0;
      const forward = code('KeyW') || code('ArrowUp') || touchForward > 0.2;
      const back = code('KeyS') || code('ArrowDown') || touchForward < -0.2;
      const left = code('KeyA') || code('ArrowLeft') || touchRight < -0.2;
      const right = code('KeyD') || code('ArrowRight') || touchRight > 0.2;

      setSprint(forward || back || left || right);
    }, 10);

    bridge.onReset(release);
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Movement/Sprint.js')}catch(_){};__SX_ERRS.push('SEG@modules/Movement/Sprint.js: '+(_e&&_e.message));}

/* ===== modules/Movement/NoJumpDelay.js ===== */
try{



(() => {
  'use strict';

  if (ErosClientGames.isGameFrameLocation(location)) {
    bootGame();
  }

  const CHANNEL = 'erosclient-movement';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const HEARTBEAT_MS = 500;

  let lastSentKey = '';
  let lastSentAt = 0;

  function findGameFrame() {
    // 全部代码已经跑在游戏 iframe 里，配置直接发给自己，省掉跨 frame 一跳
    if (ErosClientGames.isGameFrameLocation(location)) {
      return { contentWindow: window };
    }

    for (const frame of document.querySelectorAll('iframe')) {
      if (ErosClientGames.isGameFrame(frame)) {
        return frame;
      }
    }

    return null;
  }

  function syncConfig() {
    const module = getMod('NoJumpDelay');

    if (!module) {
      return;
    }

    const now = performance.now();
    const config = {
      channel: CHANNEL,
      type: 'config',
      module: 'nojumpdelay',
      enabled: Boolean(module.on)
    };
    const key = JSON.stringify(config);

    if (key === lastSentKey && now - lastSentAt < HEARTBEAT_MS) {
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
    name: 'NoJumpDelay',
    desc: 'Removes the delay between jumps',
    cat: "Movement",
    nm: { l: 'nojumpdelay', ls: 'no jump delay', n: 'NoJumpDelay', ns: 'No Jump Delay' },
    disp: '',
    settings: [],
    onRender: syncConfig,
    onEnable() {}
  });

  function bootGame() {
    let attempts = 0;

    function start() {
      const bridge = window.ErosClientGame;

      if (!bridge) {
        if (attempts++ < 100) {
          setTimeout(start, 25);
        }

        return;
      }

      installGame(bridge);
    }

    start();
  }

  function installGame(bridge) {
    let enabled = false;
    let managed = false;
    let pressed = false;

    function restore() {
      if (!managed) {
        return;
      }

      managed = false;
      pressed = false;

      if (bridge.physicalSpace) {
        bridge.getGH()?.debug?.input?.keys?.add('Space');
      }
    }

    bridge.onConfig('erosclient-movement', (data) => {
      if (data.type !== 'config' || data.module !== 'nojumpdelay') {
        return;
      }

      enabled = Boolean(data.enabled);

      if (!enabled) {
        restore();
      }
    });

    bridge.onBeforePlayerUpdate(() => {
      if (!enabled) {
        restore();
        return;
      }

      const context = bridge.getContext();

      if (!context) {
        restore();
        return;
      }

      const { player, input } = context;

      if (!bridge.physicalSpace) {
        managed = false;
        pressed = false;
        return;
      }

      const online = document.body.classList.contains('online-session');

      if (!player.e?.onGround) {
        input.keys?.delete('Space');
        input.down?.delete('Space');
        input.touchDown?.delete('Space');
        managed = true;
        pressed = false;
        return;
      }

      if (pressed) {
        input.keys?.delete('Space');
        input.down?.delete('Space');
        pressed = false;
        managed = true;
        return;
      }

      if (online && bridge.latestOnlineJumpHeld) {
        input.keys?.delete('Space');
        input.down?.delete('Space');
        managed = true;
        return;
      }

      input.keys?.add('Space');
      input.down?.add('Space');
      pressed = true;
      managed = true;
    }, 10);

    bridge.onReset(restore);
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Movement/NoJumpDelay.js')}catch(_){};__SX_ERRS.push('SEG@modules/Movement/NoJumpDelay.js: '+(_e&&_e.message));}

/* ===== modules/Movement/CombatMove.js ===== */
try{

/*
 * Movement 实战扩展（枪战向）
 *
 * StopOnShoot  开火瞬间水平急停，枪战里提升首发的关键
 * Strafe       战斗走位，A/D 交替横移保持速度
 * Velocity     削减受伤击退
 * Slide        滑步：保持速度并压低身位
 */
(() => {
  'use strict';

  register({
    name: 'StopOnShoot',
    desc: 'Cancels momentum the moment you fire',
    cat: 'Movement',
    nm: { l: 'stoponshoot', ls: 'stoponshoot', n: 'StopOnShoot', ns: 'StopOnShoot' },
    disp: '',
    settings: [
      { t: 's', n: 'Hold Ms', k: 'hold', d: '开火后保持静止多久', v: 120, min: 0, max: 600, step: 10 },
      { t: 's', n: 'Damping', k: 'damping', d: '速度削减到多少（0.1=剩一成）', v: 0.1, min: 0, max: 1, step: 0.05 },
      { t: 'b', n: 'Only On Ground', k: 'ground', v: 0 },
      { t: 'b', n: 'Restore After', k: 'restore', d: '静止后恢复原速', v: 1 }
    ]
  });

  register({
    name: 'Strafe',
    desc: 'Combat strafing pattern',
    cat: 'Movement',
    nm: { l: 'strafe', ls: 'strafe', n: 'Strafe', ns: 'Strafe' },
    disp: '',
    settings: [
      { t: 's', n: 'Speed', k: 'speed', v: 5, min: 1, max: 15, step: 0.5 },
      { t: 's', n: 'Switch Ms', k: 'switchMs', d: '多久换一次方向', v: 320, min: 80, max: 2000, step: 20 },
      { t: 'b', n: 'Only In Combat', k: 'combat', d: '附近有敌人才走位', v: 1 },
      { t: 's', n: 'Combat Range', k: 'range', v: 12, min: 2, max: 40, step: 1 },
      { t: 'b', n: 'Auto Jump', k: 'jump', v: 0 }
    ]
  });

  register({
    name: 'Velocity',
    desc: 'Reduces knockback taken',
    cat: 'Movement',
    nm: { l: 'velocity', ls: 'velocity', n: 'Velocity', ns: 'Velocity' },
    disp: '',
    settings: [
      { t: 's', n: 'Horizontal', k: 'horizontal', d: '水平击退保留比例', v: 20, min: 0, max: 100, step: 5 },
      { t: 's', n: 'Vertical', k: 'vertical', d: '垂直击退保留比例', v: 40, min: 0, max: 100, step: 5 },
      { t: 's', n: 'Trigger Speed', k: 'trigger', d: '速度突变超过多少才处理', v: 0.3, min: 0.05, max: 2, step: 0.05 },
      { t: 'b', n: 'Cancel Only', k: 'cancelOnly', d: '只削减不放大', v: 1 }
    ]
  });

  register({
    name: 'Slide',
    desc: 'Slides forward when sneaking',
    cat: 'Movement',
    nm: { l: 'slide', ls: 'slide', n: 'Slide', ns: 'Slide' },
    disp: '',
    settings: [
      { t: 's', n: 'Speed', k: 'speed', v: 6, min: 1, max: 20, step: 0.5 },
      { t: 's', n: 'Duration Ms', k: 'dur', v: 400, min: 100, max: 2000, step: 50 },
      { t: 's', n: 'Cooldown Ms', k: 'cd', v: 800, min: 200, max: 5000, step: 100 },
      { t: 'b', n: 'Keep Camera Low', k: 'lowCam', d: '滑行时压低视角', v: 1 }
    ]
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Movement/CombatMove.js')}catch(_){};__SX_ERRS.push('SEG@modules/Movement/CombatMove.js: '+(_e&&_e.message));}

/* ===== modules/Player/AntiAim.js ===== */
try{



(() => {
  'use strict';

  if (ErosClientGames.isGameFrameLocation(location)) {
    bootGame();
  }

  const CHANNEL = 'erosclient-combat';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const HEARTBEAT_MS = 500;

  let lastSentKey = '';
  let lastSentAt = 0;

  function findGameFrame() {
    // 全部代码已经跑在游戏 iframe 里，配置直接发给自己，省掉跨 frame 一跳
    if (ErosClientGames.isGameFrameLocation(location)) {
      return { contentWindow: window };
    }

    for (const frame of document.querySelectorAll('iframe')) {
      if (ErosClientGames.isGameFrame(frame)) {
        return frame;
      }
    }

    return null;
  }

  function syncConfig() {
    const module = getMod('AntiAim');

    if (!module) {
      return;
    }

    const now = performance.now();
    const modeSetting = module.settings.find((entry) => entry.n === 'Mode');
    const config = {
      channel: CHANNEL,
      type: 'config',
      module: 'antiaim',
      enabled: Boolean(module.on),
      mode: modeSetting?.vals?.[modeSetting.v] || 'Jiggle'
    };
    const key = JSON.stringify(config);

    if (key === lastSentKey && now - lastSentAt < HEARTBEAT_MS) {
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
    name: 'AntiAim',
    desc: 'Jiggles or points your server-side view away from enemies.',
    cat: "Player",
    nm: { l: 'antiaim', ls: 'anti aim', n: 'AntiAim', ns: 'Anti Aim' },
    disp: 'Mode',
    settings: [
      { t: 'e', n: 'Mode', d: 'The anti-aim style.', v: 0, vals: ['Jiggle', 'Yaw'] }
    ],
    onRender: syncConfig,
    onEnable() {
      syncConfig();
    }
  });

  setInterval(syncConfig, 250);

  function bootGame() {
    let attempts = 0;

    function start() {
      const bridge = window.ErosClientGame;

      if (!bridge) {
        if (attempts++ < 100) {
          setTimeout(start, 25);
        }

        return;
      }

      installGame(bridge);
    }

    start();
  }

  function installGame(bridge) {
    let enabled = false;
    let mode = 'Jiggle';
    let lastAngles = null;
    let jiggleSide = 1;
    let nextJiggle = 0;

    function anglesToPoint(eye, point) {
      const dx = point.x - eye.x;
      const dy = point.y - eye.y;
      const dz = point.z - eye.z;

      return {
        yaw: Math.atan2(-dx, -dz),
        pitch: Math.atan2(dy, Math.hypot(dx, dz))
      };
    }

    function antiAngles(player, actors) {
      const enemy = bridge.nearestEnemy(player, actors);

      if (!enemy) {
        return {
          yaw: bridge.wrapAngle(player.yaw + Math.PI),
          pitch: -1.0
        };
      }

      const dx = enemy.pos.x - player.pos.x;
      const dz = enemy.pos.z - player.pos.z;
      const towardYaw = Math.atan2(-dx, -dz);

      return {
        yaw: bridge.wrapAngle(towardYaw + Math.PI),
        pitch: -1.0
      };
    }

    function jiggleAngles(player) {
      const now = performance.now();

      if (now >= nextJiggle) {
        jiggleSide = -jiggleSide;
        nextJiggle = now + 35 + Math.random() * 25;
      }

      return {
        yaw: bridge.wrapAngle(player.yaw + jiggleSide * 0.6),
        pitch: bridge.clamp(player.pitch - 0.2, -1.5, 1.5)
      };
    }

    function spoofFor(player, camera, actors) {
      const aura = bridge.getFeature('aura');
      let angles;

      if (aura?.getTarget?.() && aura.canFireNow?.()) {
        const point = aura.getAimPoint?.(camera.position);

        if (point) {
          angles = anglesToPoint(camera.position, point);
        }
      }

      if (!angles) {
        angles = mode === 'Jiggle' ? jiggleAngles(player) : antiAngles(player, actors);
      }

      lastAngles = angles;
      return angles;
    }

    bridge.onConfig('erosclient-combat', (data) => {
      if (data.type === 'config' && data.module === 'antiaim') {
        enabled = Boolean(data.enabled);
        mode = data.mode === 'Yaw' ? 'Yaw' : 'Jiggle';

        if (!enabled) {
          lastAngles = null;
          nextJiggle = 0;
        }
      }
    });

    bridge.provide('antiaim', {
      getAngles: () => lastAngles
    });

    bridge.onWorldMove((context) => {
      if (!enabled || !document.body.classList.contains('online-session')) {
        return;
      }

      const game = bridge.getContext();

      if (!game || !context.input) {
        return;
      }

      const spoof = spoofFor(game.player, game.camera, game.actors);

      if (!spoof) {
        return;
      }

      if (context.localInput === context.input) {
        context.localInput = { ...context.input };
      }

      const input = context.input;
      const localYaw = Number(input.yaw) || 0;
      const localPitch = Number(input.pitch) || 0;
      const forward = Number(input.forward) || 0;
      const right = Number(input.right) || 0;
      const worldX = -Math.sin(localYaw) * forward + Math.cos(localYaw) * right;
      const worldZ = -Math.cos(localYaw) * forward - Math.sin(localYaw) * right;
      const sin = Math.sin(spoof.yaw);
      const cos = Math.cos(spoof.yaw);

      input.yaw = spoof.yaw;
      input.pitch = spoof.pitch;
      input.forward = -sin * worldX - cos * worldZ;
      input.right = cos * worldX - sin * worldZ;

      queueMicrotask(() => {
        if (input.yaw !== spoof.yaw || input.pitch !== spoof.pitch) {
          return;
        }

        input.yaw = localYaw;
        input.pitch = localPitch;
        input.forward = forward;
        input.right = right;
      });
    }, 30);
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Player/AntiAim.js')}catch(_){};__SX_ERRS.push('SEG@modules/Player/AntiAim.js: '+(_e&&_e.message));}

/* ===== modules/Player/ThirdPersonView.js ===== */
try{

/*
 * ThirdPersonView —— 第三人称视角（Player）
 *
 * 引擎自带的视角切换：(perspective + 1) % 3，
 * 0 第一人称、1 背后、2 正面（js_companion.js 里 2 会把朝向取反）。
 * 本模块只是把它锁在指定档位，切换逻辑在 erosclient-game.js 的 stepThirdPersonView。
 */
(() => {
  'use strict';

  register({
    name: 'ThirdPersonView',
    desc: 'Forces third person camera',
    cat: 'Player',
    nm: { l: 'thirdpersonview', ls: 'thirdpersonview', n: 'ThirdPersonView', ns: 'ThirdPersonView' },
    disp: '',
    settings: [
      { t: 'e', n: 'Mode', k: 'mode', d: '背后 / 正面', v: 0, vals: ['Back', 'Front'] },
      { t: 'b', n: 'Lock', k: 'lock', d: '锁住视角，防止被 F5 切回', v: 1 },
      { t: 'b', n: 'Aim Through Camera', k: 'cameraAim', d: '允许光环类模块在第三人称下转视角', v: 1 },
      { t: 'b', n: 'Hide Self Model', k: 'hideSelf', d: '正面视角时隐藏自己模型', v: 0 },
      { t: 'b', n: 'Restore On Disable', k: 'restore', d: '关闭时还原进入前的视角', v: 1 }
    ]
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Player/ThirdPersonView.js')}catch(_){};__SX_ERRS.push('SEG@modules/Player/ThirdPersonView.js: '+(_e&&_e.message));}

/* ===== modules/Player/HeadHide.js ===== */
try{

/*
 * HeadHide —— 隐藏自己头部（Player）
 *
 * 用途：第三人称或正面视角时，自己的头盔/头模型会挡住准星，这个模块把它藏掉。
 *
 * 实现：包 Game.prototype.drawMob，画到自己时跳过头部那一段绘制。
 * 引擎里 drawMob 负责单个实体的模型绘制，判定目标是 game.player 即可。
 * 如果某个版本没有 drawMob，会退化为设置 player.hideHead / player.headVisible 标记。
 */
(() => {
  'use strict';

  register({
    name: 'HeadHide',
    desc: 'Hides your own head model',
    cat: 'Player',
    nm: { l: 'headhide', ls: 'headhide', n: 'HeadHide', ns: 'HeadHide' },
    disp: '',
    settings: [
      { t: 'e', n: 'Mode', k: 'mode', d: '生效视角', v: 0, vals: ['Third Person', 'Always'] },
      { t: 'b', n: 'Keep Hat', k: 'hat', d: '保留帽子只藏头', v: 0 },
      { t: 'b', n: 'Hide Face Layer', k: 'face', d: '连第二层皮肤一起藏', v: 1 },
      { t: 'b', n: 'Only While Aiming', k: 'aiming', d: '只在举枪时藏', v: 0 },
      { t: 'b', n: 'Restore On Disable', k: 'restore', d: '关闭时恢复', v: 1 }
    ]
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Player/HeadHide.js')}catch(_){};__SX_ERRS.push('SEG@modules/Player/HeadHide.js: '+(_e&&_e.message));}

/* ===== modules/Player/Extras.js ===== */
try{

/*
 * Player 实战扩展
 *
 * AutoArmor      自动穿护甲，扫描背包里 armor 值最高的
 * NoFall         免疫摔落伤害
 * InventoryMove  背包打开时仍可移动
 * AutoSwitch     主武器打空自动切备用
 */
(() => {
  'use strict';

  register({
    name: 'AutoArmor',
    desc: 'Equips the best armor in inventory',
    cat: 'Player',
    nm: { l: 'autoarmor', ls: 'autoarmor', n: 'AutoArmor', ns: 'AutoArmor' },
    disp: '',
    settings: [
      { t: 's', n: 'Poll Ms', k: 'poll', v: 800, min: 200, max: 5000, step: 100 },
      { t: 'b', n: 'Only If Better', k: 'better', d: '只换更好的', v: 1 },
      { t: 'b', n: 'Include Boots', k: 'boots', v: 1 },
      { t: 'b', n: 'Include Helmet', k: 'helmet', v: 1 }
    ]
  });

  register({
    name: 'NoFall',
    desc: 'Prevents fall damage',
    cat: 'Player',
    nm: { l: 'nofall', ls: 'nofall', n: 'NoFall', ns: 'NoFall' },
    disp: '',
    settings: [
      { t: 'e', n: 'Mode', k: 'mode', v: 0, vals: ['Reset', 'Clamp', 'Packet'] },
      { t: 's', n: 'Threshold', k: 'threshold', d: '离地多高开始处理', v: 2, min: 0, max: 10, step: 0.5 },
      { t: 'b', n: 'Only When Falling', k: 'falling', v: 1 },
      { t: 'b', n: 'Notify', k: 'notify', d: '触发时控制台提示', v: 0 }
    ]
  });

  register({
    name: 'InventoryMove',
    desc: 'Keeps you moving with the inventory open',
    cat: 'Player',
    nm: { l: 'inventorymove', ls: 'inventorymove', n: 'InventoryMove', ns: 'InventoryMove' },
    disp: '',
    settings: [
      { t: 'b', n: 'Sprint', k: 'sprint', d: '背包里也能疾跑', v: 1 },
      { t: 'b', n: 'Jump', k: 'jump', v: 1 },
      { t: 'b', n: 'Keep Speed', k: 'keepSpeed', d: '不受 UI 减速影响', v: 1 }
    ]
  });

  register({
    name: 'AutoSwitch',
    desc: 'Switches to a backup weapon when empty',
    cat: 'Player',
    nm: { l: 'autoswitch', ls: 'autoswitch', n: 'AutoSwitch', ns: 'AutoSwitch' },
    disp: '',
    settings: [
      { t: 'b', n: 'On Empty', k: 'empty', d: '打空自动换', v: 1 },
      { t: 's', n: 'Ammo Threshold', k: 'ammo', d: '剩几发就换', v: 0, min: 0, max: 10, step: 1 },
      { t: 'b', n: 'Switch Back', k: 'back', d: '装满后换回来', v: 1 },
      { t: 's', n: 'Poll Ms', k: 'poll', v: 300, min: 100, max: 3000, step: 50 }
    ]
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Player/Extras.js')}catch(_){};__SX_ERRS.push('SEG@modules/Player/Extras.js: '+(_e&&_e.message));}

/* ===== modules/Player/ESP.js ===== */
try{

/*
 * ESP（Player）
 *
 * 设置项与游戏侧 stepESP 读取的键一一对应，面板上调立刻生效。
 * 绘制在游戏 iframe 的覆盖层里，跟游戏画面同帧，第三人称也对得上。
 *
 * 游戏侧读取的键（extension/erosclient-game.js → stepESP）：
 *   range / ratio / health / distance / rainbow / alpha / allyDraw
 *
 * 名称、骨骼、追踪线是独立模块（Nametags / Skeleton / Tracers），不在这里。
 */
(() => {
  'use strict';

  register({
    name: 'ESP',
    desc: 'Boxes with health and distance',
    cat: 'Player',
    nm: { l: 'esp', ls: 'esp', n: 'ESP', ns: 'ESP' },
    disp: '',
    settings: [
      { t: 's', n: 'Range', k: 'range', d: '多远以内的玩家才画', v: 64, min: 4, max: 200, step: 2 },
      { t: 's', n: 'Box Ratio', k: 'ratio', d: '框宽相对高度的比例', v: 0.45, min: 0.2, max: 1, step: 0.05 },
      { t: 'b', n: 'Health Bar', k: 'health', d: '左侧血条', v: 1 },
      { t: 'b', n: 'Distance', k: 'distance', d: '框下显示距离', v: 1 },
      { t: 'b', n: 'Weapon', k: 'weapon', d: '框上显示敌人武器与开镜状态（联机背包未同步时只显示 ADS）', v: 1 },
      { t: 'b', n: 'Rainbow', k: 'rainbow', d: '彩虹色循环', v: 0 },
      { t: 'b', n: 'Draw Teammate', k: 'allyDraw', d: '队友也画（蓝色）', v: 1 },
      { t: 's', n: 'Alpha', k: 'alpha', d: '整体不透明度', v: 100, min: 20, max: 100, step: 5 },
      // 原 ESP2D 并入：同一个方框渲染器，之前是两个模块抢一层画，
      // 键名还不一样（range/maxDistance、alpha 语义一为边框一为填充）。
      { t: 's', n: 'Fill', k: 'fill', d: '框内填充不透明度（0=只画边框）', v: 8, min: 0, max: 100, step: 2 },
      { t: 'b', n: 'Health Text', k: 'healthText', d: '框上直接标血量数值', v: 0 },
      { t: 's', n: 'Outline', k: 'outline', d: '边框粗细', v: 1, min: 1, max: 3, step: 1 }
    ]
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Player/ESP.js')}catch(_){};__SX_ERRS.push('SEG@modules/Player/ESP.js: '+(_e&&_e.message));}

/* ===== modules/Player/CustomName.js ===== */
try{

(() => {
  'use strict';

  if (ErosClientGames.isGameFrameLocation(location)) {
    bootGame();
  }

  const CHANNEL = 'erosclient-player';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const HEARTBEAT_MS = 500;

  let lastSentKey = '';
  let lastSentAt = 0;

  function findGameFrame() {
    // 全部代码已经跑在游戏 iframe 里，配置直接发给自己，省掉跨 frame 一跳
    if (ErosClientGames.isGameFrameLocation(location)) {
      return { contentWindow: window };
    }

    for (const frame of document.querySelectorAll('iframe')) {
      if (ErosClientGames.isGameFrame(frame)) {
        return frame;
      }
    }

    return null;
  }

  function syncConfig() {
    const module = getMod('CustomName');

    if (!module) {
      return;
    }

    const now = performance.now();
    const config = {
      channel: CHANNEL,
      type: 'config',
      module: 'customname',
      enabled: Boolean(module.on)
    };
    const key = JSON.stringify(config);

    if (key === lastSentKey && now - lastSentAt < HEARTBEAT_MS) {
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
    name: 'CustomName',
    desc: 'Allows you to customize your operator callsign.',
    cat: 'Player',
    nm: { l: 'customname', ls: 'custom name', n: 'CustomName', ns: 'Custom Name' },
    disp: '',
    settings: [],
    onRender: syncConfig,
    onEnable() {}
  });

  function bootGame() {
    let attempts = 0;

    function start() {
      const bridge = window.ErosClientGame;

      if (!bridge) {
        if (attempts++ < 100) {
          setTimeout(start, 25);
        }

        return;
      }

      installGame(bridge);
    }

    start();
  }

  function installGame(bridge) {
    const storageKey = 'erosclient.customname';
    let enabled = false;
    let customName = '';
    let fallbackName = '匿名干员';
    let observer = null;
    let timer = 0;
    let originalConnect = null;

    try {
      customName = localStorage.getItem(storageKey) || '';
    } catch {

    }

    function normalizedName() {
      const value = String(customName || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 32);
      return value || '匿名干员';
    }

    function saveName(value) {
      customName = String(value || '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 32);

      try {
        localStorage.setItem(storageKey, customName);
      } catch {

      }
    }

    function installInput() {
      if (!enabled) {
        return;
      }

      const existing = document.getElementById('online-name');

      if (!existing) {
        return;
      }

      if (existing.tagName === 'INPUT') {
        if (document.activeElement !== existing && existing.value !== customName) {
          existing.value = customName || fallbackName || '匿名干员';
        }

        return;
      }

      fallbackName = existing.textContent?.trim() || fallbackName || '匿名干员';

      const input = document.createElement('input');
      input.id = 'online-name';
      input.type = 'text';
      input.maxLength = 32;
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.className = `${existing.className || ''} erosclient-custom-name`.trim();
      input.value = customName || fallbackName || '匿名干员';
      input.style.cssText = [
        'width: 100%',
        'min-width: 90px',
        'max-width: 180px',
        'padding: 0',
        'border: 0',
        'border-bottom: 1px solid currentColor',
        'background: transparent',
        'color: inherit',
        'font: inherit',
        'text-align: right',
        'outline: none'
      ].join(';');

      input.addEventListener('input', () => {
        saveName(input.value);
      });

      existing.replaceWith(input);
    }

    function restoreInput() {
      const input = document.getElementById('online-name');

      if (!input || input.tagName !== 'INPUT') {
        return;
      }

      const strong = document.createElement('strong');
      strong.id = 'online-name';
      strong.setAttribute('data-toy-name', '');
      strong.textContent = fallbackName || '匿名干员';
      input.replaceWith(strong);
    }

    function startObserver() {
      if (observer || !document.body) {
        return;
      }

      observer = new MutationObserver(installInput);
      observer.observe(document.body, { childList: true, subtree: true });
      timer = setInterval(installInput, 300);
    }

    function stopObserver() {
      observer?.disconnect();
      observer = null;

      if (timer) {
        clearInterval(timer);
        timer = 0;
      }
    }

    function patchConnection() {
      const url = new URL('client/net.js', location.href).href;

      import(url).then(({ Connection }) => {
        if (!enabled || !Connection?.prototype) {
          return;
        }

        if (!originalConnect) {
          originalConnect = Connection.prototype.connect;

          Connection.prototype.connect = function connectWithCustomName(hello, config) {
            if (enabled && hello) {
              return originalConnect.call(this, { ...hello, name: normalizedName() }, config);
            }

            return originalConnect.call(this, hello, config);
          };
        }
      }).catch(() => {

      });
    }

    function unpatchConnection() {
      if (!originalConnect) {
        return;
      }

      const url = new URL('client/net.js', location.href).href;

      import(url).then(({ Connection }) => {
        if (enabled || !Connection?.prototype) {
          return;
        }

        Connection.prototype.connect = originalConnect;
        originalConnect = null;
      }).catch(() => {

      });
    }

    function setEnabled(next) {
      if (enabled === next) {
        return;
      }

      enabled = next;

      if (enabled) {
        startObserver();
        installInput();
        patchConnection();
      } else {
        stopObserver();
        restoreInput();
        unpatchConnection();
      }
    }

    bridge.onConfig('erosclient-player', (data) => {
      if (data.type === 'config' && data.module === 'customname') {
        setEnabled(Boolean(data.enabled));
      }
    });
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Player/CustomName.js')}catch(_){};__SX_ERRS.push('SEG@modules/Player/CustomName.js: '+(_e&&_e.message));}

;try{window.__SX_SEGS.push('mods/gameplay.js')}catch(_){}
