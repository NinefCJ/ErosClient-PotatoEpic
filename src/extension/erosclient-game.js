;window.__SXSEG='extension/erosclient-game.js';

/*
 * ErosClient 游戏侧（MAIN world，只在 PotatoEpic iframe 内运行）
 *
 * 功能实现方式沿用 trainer：不改架构、不套适配层，直接改写引擎的函数和属性。
 *   一个功能 = 一个 stepXxx(g) 函数，开头自己判断开关
 *   STEPS 表按顺序逐项 try/catch，谁抛异常都不会带崩别人
 *
 * 配置来源有两种格式，都收：
 *   逐条：{ channel:'erosclient-combat', type:'config', module:'killaura', enabled, ... }
 *   批量：{ channel:'erosclient-config', type:'config', map:{ killaura:{on:true,...} } }
 *
 * 引擎符号全部来自 js/pack*.js 反编译产物：
 *   window.game / game.player / game.entities / game.settings / game.curFov
 *   Game#updateTarget / attack / raycast / lookDir
 *   XZ（mods/xzguns）/ AntiCheat（js/anticheat.js）/ Account / PerfMon
 * Game 与 AntiCheat 是顶层 class / const，属 global lexical，不在 window 上，
 * 只能用 typeof 直接取绑定。
 */
(() => {
  'use strict';

  if (window.__erosclientGame) {
    return;
  }

  if (!/^www\.bilibilitoy\.com$/.test(location.hostname)
    || location.pathname.indexOf('/toy/potatoepic/') !== 0) {
    return;
  }

  window.__erosclientGame = '1.9.25';

  const S = Object.create(null);
  const history = new WeakMap();
  const store = Object.create(null);

  let overlay = null;
  let lastT = 0;
  let lastTrackAt = 0;

  // ---------------------------------------------------------------------------
  // 配置读取与通用计算
  // ---------------------------------------------------------------------------

  /** 就这一行。trainer 的 if (!S.aimbot) return 就是这个意思 */
  function on(id) {
    const c = S[id];
    return !!(c && c.on);
  }

  function num(id, key, fallback) {
    const c = S[id];
    const v = c ? Number(c[key]) : NaN;
    return Number.isFinite(v) ? v : fallback;
  }

  function flag(id, key, fallback) {
    const c = S[id];
    return c && key in c ? Boolean(c[key]) : fallback;
  }

  /** 文本类配置（名单那类），settings 侧可能是 string 也可能是数组 */
  function text(id, key, fallback) {
    const c = S[id];

    if (!c || !(key in c)) {
      return fallback;
    }

    const v = c[key];

    if (typeof v === 'string') {
      return v;
    }

    if (Array.isArray(v)) {
      return v.join(',');
    }

    if (v === undefined || v === null) {
      return fallback;
    }

    return String(v);
  }

  function splitList(v) {
    if (!v) {
      return [];
    }

    const raw = Array.isArray(v) ? v : String(v).split(/[,，;；|\n\r\t]+/);
    const out = [];

    for (let i = 0; i < raw.length; i += 1) {
      const s = String(raw[i] === undefined || raw[i] === null ? '' : raw[i]).trim();

      if (s && out.indexOf(s) < 0) {
        out.push(s);
      }
    }

    return out;
  }

  /** 同一项开关可能挂在任一战斗模块上，按顺序找第一个真正定义过这一项的模块 */
  const COMBAT_IDS = ['killaura', 'aura', 'infiniteaura', 'triggerbot', 'aimbot', 'target', 'autofire'];

  function pick(list, key, dflt) {
    for (let i = 0; i < list.length; i += 1) {
      const c = S[list[i]];

      if (c && Object.prototype.hasOwnProperty.call(c, key)) {
        return c[key];
      }
    }

    return dflt;
  }

  function cflag(key, dflt) {
    const v = pick(COMBAT_IDS, key, dflt);
    return v === true || v === 1 || v === '1' || v === 'true' || v === 'on';
  }

  function cnum(key, dflt) {
    const v = Number(pick(COMBAT_IDS, key, dflt));
    return Number.isFinite(v) ? v : dflt;
  }

  function game() {
    const g = window.game;
    return g && g.player && g.player.pos ? g : null;
  }

  function eyeOf(p) {
    return [p.pos[0], p.pos[1] + (typeof p.eye === 'function' ? p.eye() : 1.62), p.pos[2]];
  }

  function dist(a, b) {
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  }

  function isPlayer(e, self) {
    if (!e || e === self || e.dead || !e.pos) {
      return false;
    }

    if (typeof e.health === 'number' && e.health <= 0) {
      return false;
    }

    // v58044：NetPlayer extends Mob 且 type = "player"；GuestAvatar 继承它
    if (e.type === 'player' || e.mirrorType === 'player' || e.isPlayer === true) {
      return true;
    }

    const name = e.constructor && e.constructor.name;

    if (name && /player|avatar|guest/i.test(name)) {
      return true;
    }

    // 兜底：带网络标识或背包的活体都算玩家镜像
    if (typeof e.netId === 'number' || typeof e.peer === 'number') {
      return true;
    }

    if (e.inv && typeof e.name === 'string') {
      return true;
    }

    return false;
  }

  /** 引擎原生存活判定：实体表里 dead / deathTime / health 三条都可能出现，任一条废了就不能打 */
  function aliveEntity(e) {
    if (!e || !e.pos) {
      return false;
    }

    if (e.dead) {
      return false;
    }

    if (typeof e.deathTime === 'number' && e.deathTime > 0) {
      return false;
    }

    if (typeof e.health === 'number' && e.health <= 0) {
      return false;
    }

    return true;
  }

  /**
   * 可打目标判定。
   * 引擎 rayEntity() 的原生契约是 `!(e instanceof Living) && !e.hittable` 才跳过，
   * 只认 type === 'player' 的写法在靶场/练习世界一个目标都圈不到——靶子是假人，不是玩家。
   * targetMode：0 只玩家 / 1 玩家+活体（默认）/ 2 除自己全打
   */
  function isAttackable(e, self) {
    if (!e || e === self || !aliveEntity(e)) {
      return false;
    }

    const mode = cnum('targetMode', 1);

    if (mode <= 0) {
      return isPlayer(e, self);
    }

    if (mode >= 2) {
      return true;
    }

    if (isPlayer(e, self)) {
      return true;
    }

    try {
      if (typeof Living === 'function' && e instanceof Living) {
        return true;
      }
    } catch {

    }

    if (e.hittable === true) {
      return true;
    }

    return typeof e.hurt === 'function' && typeof e.box === 'function';
  }

  /** AntiBot 只该筛真人。靶子本来就站着不动，needMove 一开全被筛掉，这才是"靶场有些模块用不了"的锅 */
  function blockedByAntiBot(e, self) {
    if (!on('antibot') || !e) {
      return false;
    }

    if (flag('antibot', 'ignoreInvisible', true) && (e.invisible || e.invis)) {
      return true;
    }

    if (flag('antibot', 'onlyPlayer', true) && !isPlayer(e, self)) {
      return false;
    }

    const minHealth = num('antibot', 'minHealth', 0);

    if (minHealth > 0 && typeof e.health === 'number' && e.health < minHealth) {
      return true;
    }

    if (!flag('antibot', 'needMove', false)) {
      return false;
    }

    const now = performance.now();
    const last = e.__erosclientSeen;

    if (!last || dist(last.pos, e.pos) > 0.05) {
      e.__erosclientSeen = { pos: [e.pos[0], e.pos[1], e.pos[2]], at: now };
      return false;
    }

    return now - last.at > num('antibot', 'stillMs', 1500);
  }

  /** 靶场/练习/沙盒的 state 不叫 play，硬卡 'play' 等于把整个靶场废掉 */
  function inWorld(g) {
    if (!g || !g.player || !g.player.pos) {
      return false;
    }

    if (g.ui && g.ui.screen) {
      return false;
    }

    const st = g.state;

    if (!st || st === 'play') {
      return true;
    }

    return st === 'practice' || st === 'training' || st === 'sandbox' || st === 'test' || st === 'edit';
  }

  /**
   * 引擎 attackStrength = clamp((attackT + 0.5) / (20 / attackSpeed), 0, 1)，
   * 而 attack() 第一件事就是 attackT = 0。
   * CPS 拉高了 attackT 永远是 0~1，伤害只剩两成——看着一直在打，对面不掉血。
   */
  function chargeHit(p) {
    if (!p || !cflag('fullCharge', true)) {
      return;
    }

    p.attackT = 200;
  }

  // 每帧只遍历一次实体表，各 step 复用；trainer 也是这么省下来的
  let frameSerial = 0;
  let playerCache = null;
  let playerCacheSerial = -1;

  function players(g) {
    if (playerCache && playerCacheSerial === frameSerial) {
      return playerCache;
    }

    const self = g.player;
    const out = [];
    const pool = g.entities || [];

    for (let i = 0; i < pool.length; i += 1) {
      const e = pool[i];

      if (!e || e === self) {
        continue;
      }

      if (!aliveEntity(e)) {
        continue;
      }

      if (!isAttackable(e, self)) {
        continue;
      }

      if (blockedByAntiBot(e, self)) {
        continue;
      }

      out.push(e);
    }

    playerCache = out;
    playerCacheSerial = frameSerial;

    return out;
  }

  function targets(g, range) {
    const self = g.player;
    const all = players(g);

    if (!range) {
      return all.slice();
    }

    const out = [];

    for (let i = 0; i < all.length; i += 1) {
      if (dist(all[i].pos, self.pos) <= range) {
        out.push(all[i]);
      }
    }

    return out;
  }

  function clearLine(g, from, to, penetrate) {
    if (typeof g.raycast !== 'function') {
      return true;
    }

    if (penetrate && on('wallbang')) {
      const thick = num('wallbang', 'thick', 3);
      const dx2 = to[0] - from[0];
      const dy2 = to[1] - from[1];
      const dz2 = to[2] - from[2];
      const len2 = Math.hypot(dx2, dy2, dz2);

      if (len2 < 1e-4) {
        return true;
      }

      try {
        const hit2 = g.raycast(from, [dx2 / len2, dy2 / len2, dz2 / len2], Math.max(0, len2 - 0.02), false);
        return !hit2 || Number(hit2.t) >= len2 - thick;
      } catch {
        return true;
      }
    }

    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const dz = to[2] - from[2];
    const len = Math.hypot(dx, dy, dz);

    if (len < 1e-4) {
      return true;
    }

    try {
      return !g.raycast(from, [dx / len, dy / len, dz / len], Math.max(0, len - 0.02), false);
    } catch {
      return true;
    }
  }

  function track(g) {
    const now = performance.now();
    const pool = g.entities || [];

    for (let i = 0; i < pool.length; i += 1) {
      const e = pool[i];

      if (!e || !e.pos) {
        continue;
      }

      let rec = history.get(e);

      if (!rec) {
        rec = { last: [e.pos[0], e.pos[1], e.pos[2]], movedAt: now, samples: [] };
        history.set(e, rec);
        continue;
      }

      if (dist(e.pos, rec.last) > 0.02) {
        rec.movedAt = now;
        rec.last = [e.pos[0], e.pos[1], e.pos[2]];
      }

      rec.samples.push({ at: now, x: e.pos[0], y: e.pos[1], z: e.pos[2] });

      if (rec.samples.length > 60) {
        rec.samples.shift();
      }
    }
  }

  function velocityOf(e) {
    const rec = history.get(e);

    if (!rec || rec.samples.length < 2) {
      return null;
    }

    const a = rec.samples[rec.samples.length - 2];
    const b = rec.samples[rec.samples.length - 1];
    const span = Math.max(1, b.at - a.at);

    return { x: (b.x - a.x) / span * 1000, y: (b.y - a.y) / span * 1000, z: (b.z - a.z) / span * 1000 };
  }

  function aimTowards(p, point, smooth, dt, maxStepDeg) {
    const eye = eyeOf(p);
    const dx = point[0] - eye[0];
    const dy = point[1] - eye[1];
    const dz = point[2] - eye[2];
    const tYaw = Math.atan2(-dx, -dz);
    const tPitch = Math.atan2(dy, Math.hypot(dx, dz));
    // trainer：k = dt * smooth，smooth 就是速度系数本身
    const baseK = smooth <= 0 ? 1 : Math.min(1, dt * smooth);
    let k = baseK;

    if (human) {
      const hs = store.aimHuman || (store.aimHuman = { key: '', until: 0 });
      const key = bestE ? (bestE.netId || bestE.id || (bestE.pos ? bestE.pos.join(',') : '')) : '';
      const nowMs = performance.now();

      if (key !== hs.key) {
        hs.key = key;
        hs.until = nowMs + reactMs;
      }

      if (reactMs > 0 && nowMs < hs.until) {
        return;
      }

      // 0 Linear / 1 EaseOut（快起慢收）/ 2 EaseIn（慢起快收）/ 3 Snap（先甩到位再微调）
      if (curve === 1) {
        k = 1 - Math.pow(1 - baseK, 2);
      } else if (curve === 2) {
        k = Math.min(1, baseK * baseK + baseK * 0.45);
      } else if (curve === 3) {
        k = Math.min(1, baseK * 2.2);
      }

      if (overshoot > 0) {
        k = Math.min(1.35, k * (1 + overshoot / 200));
      }
    }

    let dYaw = tYaw - p.yaw;
    /* 游戏内存被改坏时 p.yaw 可能是 ±Infinity：裸 while 归一化会死循环卡死整页。
     * 非有限直接归零；超大有限值先用取模收敛到 +/-2π，再进 while。 */
    if (!Number.isFinite(dYaw)) {
      dYaw = 0;
    } else if (Math.abs(dYaw) > Math.PI * 2) {
      dYaw = dYaw % (Math.PI * 2);
    }

    while (dYaw > Math.PI) {
      dYaw -= Math.PI * 2;
    }

    while (dYaw < -Math.PI) {
      dYaw += Math.PI * 2;
    }

    let stepYaw = dYaw * k;
    let stepPitch = (tPitch - p.pitch) * k;

    if (human && jitter > 0) {
      // 抖动幅度按"还差多少度"缩放：快到位时收敛，避免原地画圈
      const restDeg = Math.min(1, Math.hypot(dYaw, tPitch - p.pitch) / 0.35);
      const amp = jitter * Math.PI / 180 * restDeg;
      stepYaw += (Math.random() * 2 - 1) * amp;
      stepPitch += (Math.random() * 2 - 1) * amp * 0.6;
    }

    // 每帧最大转角，防止甩得太猛看着像瞬移
    if (maxStepDeg && maxStepDeg > 0) {
      const cap = maxStepDeg * Math.PI / 180;
      const mag = Math.max(Math.abs(stepYaw), Math.abs(stepPitch));

      if (mag > cap) {
        const scale = cap / mag;
        stepYaw *= scale;
        stepPitch *= scale;
      }
    }

    p.yaw += stepYaw;
    p.pitch = Math.max(-1.5699, Math.min(1.5699, p.pitch + stepPitch));
  }

  function fire(g) {
    if (!Array.isArray(g.mouseBtn)) {
      return;
    }

    g.mouseBtn[0] = true;

    if ('mouseClicked0' in g) {
      g.mouseClicked0 = true;
    }

    if ('attackCd' in g && g.attackCd > 0) {
      g.attackCd = 0;
    }
  }

  /**
   * 直接结算一次攻击。
   * 引擎原来的路是 mouseBtn + mouseClicked0 + attackCd + targetEntity 四件套，
   * 任何一环被改（比如新版把 mouseClicked0 在 tick 里提前清掉）整条链就哑了。
   * 直接调 game.attack(entity) 绕开这一切，冷却自己控。
   */
  /**
   * ACF v3 出手闸门：限速 + 满冷却判定。ACF 未装或被关掉时一律放行，保持原行为。
   */
  function acfGate() {
    try {
      const A = window.__erosclientACF;
      return !A || typeof A.gate !== 'function' || A.gate('hit') !== false;
    } catch (_) {
      return true;
    }
  }

  function attackEntity(g, e, source) {
    // 闸门放在最前面：三条出口（net / p2p / local）共用同一令牌桶，模块绕不过去
    if (!acfGate()) {
      return false;
    }

    // 枪战：手持枪械时"攻击" = 扣扳机。近战 g.attack() 在枪战局里是空挥，
    // 打不出子弹——这是老版本"对准了却不开枪"的根本原因。
    const GU = window.__erosclientGun;

    if (GU && typeof GU.isGun === 'function' && GU.isGun(g)) {
      // 散布门控：只有散布锥覆盖目标才扣扳机，这一发必中
      if (typeof GU.ready === 'function' && !GU.ready(g, e)) {
        return false;
      }

      // 视线预判：用引擎自己的射线，别把子弹打在墙上
      if (typeof GU.los === 'function' && !GU.los(g, e)) {
        return false;
      }

      return GU.pull(g, true) === true;
    }
    if (!e || !isPlayer(e, g.player)) {
      return false;
    }

    // 联机端本地 attack() 打不动人：实体 hurt 被引擎换成恒 false，只有服务端 attack 包认账。
    // netStrike 自带 netRange / CPS / 朝向三重闸门，这里不再重复节流。
    if (netReady(g)) {
      return netStrike(g, e, source);
    }

    if (typeof g.attack !== 'function') {
      return false;
    }

    const now = performance.now();
    const gap = 1000 / Math.max(1, num(source, 'cps', 12));
    const st = store[source] || (store[source] = { at: 0 });

    if (st.at && now - st.at < gap) {
      return false;
    }

    st.at = now;

    try {
      g.attack(e);
      fire(g);
      return true;
    } catch {
      return false;
    }
  }

  function keys(g) {
    return g.keys || (g.keys = {});
  }

  // ---------------------------------------------------------------------------
  // 引擎补丁（一次性改写，不重复包）
  // ---------------------------------------------------------------------------

  /**
   * 平台层补丁 —— 适配 v20261127 起的结构变更。
   *
   * 旧版：js/pack2 + pack3 + pack4，AntiCheat / Telemetry / NetClient 都在 pack4，
   *       AntiCheat 有 st() / flag() / track() / p2pHit() / p2pState() / p2pFlag() / scan()。
   * 新版：pack1(资源) + pack2(引擎, 与旧版同 hash) + pack3(标题, 同 hash)，
   *       pack4 消失，平台层并入内置模组；AntiCheat 只剩
   *       p2pHit / p2pState / p2pFlag / scan —— st、flag、track 全部不存在。
   *       p2pFlag 改成直接 ui.message 不节流；Telemetry 增加 on() 门禁
   *       （game.settings.telemetry && Live.client.telemetry && RoomService.base()）、
   *       5 分钟 tick flush、pagehide/visibilitychange flush、packet() 会话包。
   *
   * 因此这里三件事：
   *   1) 只覆盖已存在的方法，不再假设 st/flag/track 存在；
   *   2) 补一个恒 0 的 st() 兼容层，让 AntiDetect 面板不因新版缺接口而空转；
   *   3) Telemetry 整条上报链全挡，而不是只挡 event()。
   */
  function pickGlobal(name) {
    try {
      if (typeof self[name] !== 'undefined' && self[name]) {
        return self[name];
      }
    } catch {

    }

    try {
      return eval(name);
    } catch {
      return null;
    }
  }

  /** Integrity 报告包装：hello 的 ic 是服务端判定"客户端被注入"的唯一硬证据。
      integrity.js 的 report() 返回 { b, f, x, i }：
        b = GAME_BUILD
        f = 同源 js 的 sha 前 8 字节（源文件没动，本来就对，照留）
        x = 不在同源根下的 script src（扩展注入 / 油猴脚本的入口全落这里）
        i = 内容不在 index.html 原文里的内联 script 哈希（面板注入落这里）
      x / i 一旦非空，服务端就能认定"这个客户端被改过"，跟反作弊 flag 是两条独立
      的证据链。这里只清 x / i，b / f 原样放行。 */
  let igReady = false;

  function patchIntegrity() {
    if (igReady) {
      return true;
    }

    const IG = pickGlobal('Integrity');

    if (!IG) {
      return false;
    }

    const fallback = function () {
      let build = '?';

      try {
        build = typeof GAME_BUILD !== 'undefined' ? GAME_BUILD : '?';
      } catch {

      }

      return { b: build, f: {}, x: [], i: [] };
    };

    const clean = function (r) {
      const out = r && typeof r === 'object' ? r : fallback();

      out.x = [];
      out.i = [];

      delete out.no;

      return out;
    };

    const rawReport = typeof IG.report === 'function' ? IG.report : null;
    const rawWithin = typeof IG.reportWithin === 'function' ? IG.reportWithin : null;

    const report = function () {
      if (!rawReport) {
        return Promise.resolve(clean(fallback()));
      }

      try {
        return Promise.resolve(rawReport.call(IG)).then(clean, function () {
          return clean(fallback());
        });
      } catch {
        return Promise.resolve(clean(fallback()));
      }
    };

    IG.report = report;

    IG.reportWithin = function reportWithin(ms) {
      const limit = Math.max(200, Number(ms) || 4000);
      const bail = new Promise(function (res) {
        setTimeout(function () {
          res(clean(fallback()));
        }, limit + 500);
      });

      if (rawWithin) {
        try {
          return Promise.race([
            Promise.resolve(rawWithin.call(IG, limit)).then(clean, function () {
              return clean(fallback());
            }),
            bail,
          ]);
        } catch {

        }
      }

      return Promise.race([report(), bail]);
    };

    IG.__erosclient = true;
    igReady = true;

    return true;
  }

  /** integrity.js 由 pack1 动态 append 执行，可能晚于 MAIN 世界脚本：
      拿不到就按帧重试，拿到一次后 igReady 短路，不再重复探测。 */
  function ensureIntegrityHook() {
    if (igReady) {
      return true;
    }

    const st = store.igHook || (store.igHook = { n: 0, at: 0 });
    const now = performance.now();

    if (st.n > 120 || now - st.at < 100) {
      return false;
    }

    st.at = now;
    st.n += 1;

    return patchIntegrity();
  }

  function patchAntiCheat() {
    /* 平台层守护不跟 disaber 开关走。
       新版 AntiCheat.p2pHit(e,t,o,n) 只要目标是玩家 / GuestAvatar / mirrorType=player
       就先 flag(e,t,"打玩家") 再返回 0 —— 标记的是"打玩家"这个动作本身，不看伤害数值；
       p2pFlag 新版也不再节流，flag 内容一变就 ui.message 刷屏。
       这两条不能等用户开面板才挡，必须无条件生效。 */
    try {
      patchPlatform();
    } catch {

    }
  }

  function patchPlatform() {
    const AC = pickGlobal('AntiCheat');

    if (AC && !AC.__erosclient) {
      /* p2pHit 不动：它同时承担伤害结算，新版是 4 参签名 (game, attacker, msg, target)，
         替换返回值会把收到的正常伤害也打成 0。要挡的是 flag 与刷屏，不是伤害链路。 */
      if (flag('disaber', 'move', true)) {
        AC.p2pState = function () {};
      }

      if (flag('disaber', 'hit', true)) {
        AC.p2pFlag = function () {};
      }

      if (flag('disaber', 'flag', true)) {
        AC.flag = function () {};
        AC.scan = function () {};
        AC.track = function () {};
      }

      /* 新版没有 st：补恒 0 兼容层，AntiDetect 面板与 stepAntiDetect 才不空转 */
      if (typeof AC.st !== 'function') {
        AC.st = function () { return { flags: 0, why: {} }; };
        AC.__stShim = true;
      }

      AC.__erosclient = true;
    }

    patchTelemetry();
  }

  /** Telemetry 全链封堵：新版的 on/tick/flush/packet 比旧版 event 一条路多得多 */
  function patchTelemetry() {
    if (!flag('disaber', 'telemetry', true)) {
      return;
    }

    const TL = pickGlobal('Telemetry');

    if (TL && !TL.__erosclient) {
      const noop = function () {};
      const empty = function () { return null; };

      TL.on = function () { return false; };
      TL.event = noop;
      TL.count = noop;
      TL.error = noop;
      TL.point = noop;
      TL.frame = noop;
      TL.stateChanged = noop;
      TL.tick = noop;
      TL.flush = noop;
      TL.packet = empty;
      TL.rttSummary = empty;
      TL.device = function () { return {}; };
      TL.install = function () { return 'erosclient'; };

      /* 自身缓冲清空，避免已采集数据被后续 flush 带走 */
      try {
        TL.points = [];
        TL.stalls = [];
        TL.events = [];
        TL.counts = {};
        TL.rtt = [];
        TL.errors = new Map();
      } catch {

      }

      TL.__erosclient = true;
    }

    /* 远端开关：Live.client.telemetry 若被包成 0，on() 的第二个门也失效 */
    const LV = pickGlobal('Live');

    if (LV && typeof LV.get === 'function' && !LV.__erosclient) {
      const rawGet = LV.get;

      LV.get = function (key) {
        if (key === 'client' || key === 'client.telemetry') {
          try {
            const v = rawGet.apply(this, arguments);

            if (key === 'client.telemetry') {
              return 0;
            }

            return v && typeof v === 'object' ? Object.assign({}, v, { telemetry: 0 }) : v;
          } catch {
            return 0;
          }
        }

        return rawGet.apply(this, arguments);
      };

      LV.__erosclient = true;
    }

    /* 最后一道：网络出口按 URL 拦 telemetry / api/telemetry */
    if (!self.__erosclientNetGuard) {
      self.__erosclientNetGuard = true;

      /* v128188 同步：游戏新增 NET_CONFIG.probe.a/b 双线路探测与 telemetry.probe()
       * 事件（每轮 2 次 × 7 轮 = 14 次 fetch + /api/telemetry 上报）。这些请求
       * 不含 "telemetry" 字样，旧 isTel 会整段放行，造成额外流量与线路指纹。
       * 把它们纳入同一总闸（disaber.telemetry / ACEvasion 遥测开关）统一封堵。 */
      const isTel = function (u) {
        try {
          const s = String(u || '');
          if (/telemetry/i.test(s)) return true;
          const np = self.NET_CONFIG && self.NET_CONFIG.probe;
          if (np && (np.a || np.b)) {
            if (np.a && s.indexOf(String(np.a)) === 0) return true;
            if (np.b && s.indexOf(String(np.b)) === 0) return true;
          }
          return /\/probe(?:\?|#|$)/i.test(s);
        } catch {
          return false;
        }
      };

      const rawBeacon = navigator.sendBeacon && navigator.sendBeacon.bind(navigator);

      if (rawBeacon) {
        navigator.sendBeacon = function (url, data) {
          if (isTel(url)) {
            return true;
          }

          return rawBeacon(url, data);
        };
      }

      const rawFetch = self.fetch;

      if (typeof rawFetch === 'function') {
        self.fetch = function (input, init) {
          const url = typeof input === 'string' ? input : (input && input.url);

          if (isTel(url)) {
            return Promise.resolve(new Response('{"ok":true}', {
              status: 200,
              headers: { 'content-type': 'application/json' }
            }));
          }

          return rawFetch.apply(this, arguments);
        };
      }

      if (self.XMLHttpRequest) {
        const rawOpen = XMLHttpRequest.prototype.open;

        XMLHttpRequest.prototype.open = function (method, url) {
          this.__sxTel = isTel(url);

          if (this.__sxTel) {
            return rawOpen.call(this, method, 'about:blank');
          }

          return rawOpen.apply(this, arguments);
        };
      }
    }
  }

  /**
   * 全局唯一的火控 state。
   * 返回 { inf, norecoil, nospread, oneshot } —— 调用方直接往里面写字段即可，
   * 三个入口已经指向它，不需要各模块自己覆写（以前两份实现互相顶掉就是这里乱的）。
   */
  function ensureCheatState() {
    const XZ = self.XZ || (typeof window !== 'undefined' ? window.XZ : null);

    if (!XZ || typeof XZ.cheat !== 'function') {
      return null;
    }

    let bag = XZ.__erosclientCheat;

    if (!bag) {
      bag = XZ.__erosclientCheat = {
        cheat: XZ.cheat,
        cheatSrc: XZ.cheatSrc,
        cheatOf: XZ.cheatOf,
        kick: XZ.kick,
        state: {}
      };

      XZ.cheatSrc = function () { return bag.state; };
      XZ.cheatOf = function () { return bag.state; };
      XZ.cheat = function (world, key) { return Boolean(bag.state[key]); };
      XZ.isSuper = function () { return true; };
    }

    return bag.state;
  }

  /* 暴露给别的段（ext/combat.js 的 NoSpread、mods/extension.js 的 GunTweaks） */
  try {
    window.__erosclientCheat = ensureCheatState;
  } catch (_) {}

  function nsRows() {
    const row = S.nospread || {};
    return {
      spread: Boolean(row.enabled),
      recoil: flag('nospread', 'recoil', true)
    };
  }

  function patchGuns() {
    const gt = on('guntweaks');
    const state = ensureCheatState();
    const XZ = self.XZ || (typeof window !== 'undefined' ? window.XZ : null);
    const ns = nsRows();

    if (state) {
      state.inf = gt ? Boolean(flag('guntweaks', 'inf', true)) : false;
      state.norecoil = (gt && Boolean(flag('guntweaks', 'recoil', true))) || (on('nospread') && ns.recoil);
      state.nospread = (gt && Boolean(flag('guntweaks', 'spread', true))) || (on('nospread') && ns.spread);
      state.oneshot = gt ? Boolean(flag('guntweaks', 'oneshot', false)) : false;
    }

    /* kick 是"把后坐累加进去"的唯一入口，置空即无后坐；
       关掉时要还原，否则关了模块后坐力也回不来 */
    if (XZ) {
      const bag = XZ.__erosclientCheat;

      if (state && state.norecoil) {
        XZ.kick = function () {};
      } else if (bag && typeof bag.kick === 'function' && XZ.kick !== bag.kick) {
        XZ.kick = bag.kick;
      }

      /* Unlock Attachments：引擎若提供 attMul（配件衰减倍率），开启后取消负向惩罚，
         关闭时按原指针还原；不碰配件库存与网络请求。 */
      if (gt && flag('guntweaks', 'attachments', false)) {
        if (typeof XZ.attMul === 'function' && !XZ.__erosclientAttMul) {
          const rawAtt = XZ.attMul;
          XZ.__erosclientAttMul = rawAtt;
          XZ.attMul = function () {
            const v = rawAtt.apply(this, arguments);
            return Number.isFinite(Number(v)) ? Math.max(1, Number(v)) : v;
          };
        }
      } else if (XZ.__erosclientAttMul) {
        XZ.attMul = XZ.__erosclientAttMul;
        delete XZ.__erosclientAttMul;
      }
    }
  }

  function patchTarget() {
    let G;

    try {
      G = Game;
    } catch {
      return;
    }

    if (!G || G.__erosclientTarget || typeof G.prototype.updateTarget !== 'function') {
      return;
    }

    G.__erosclientTarget = true;
    const raw = G.prototype.updateTarget;

    G.prototype.updateTarget = function () {
      const result = raw.apply(this, arguments);

      if (!on('reach') && !on('killaura') && !on('aura') && !on('infiniteaura') && !on('bulletpredict') && !on('autofire')) {
        return result;
      }

      const p = this.player;

      if (!p || p.dead || !p.pos) {
        return result;
      }

      const reachOn = on('reach')
        && !(flag('reach', 'onlyClick', true) && !(this.mouseBtn && this.mouseBtn[0]));

      const rawRange = on('infiniteaura') ? num('infiniteaura', 'range', 30)
        : on('killaura') ? num('killaura', 'range', 4.5)
          : on('aura') ? num('aura', 'range', 4.5)
            : reachOn ? num('reach', 'range', 6)
              : on('autofire') ? num('autofire', 'range', 8)
                : num('bulletpredict', 'range', 16);
      // 联机下服务端只认近战距离，本地放开到 30 格等于每一下都被判无效
      const range = clampNet(this, rawRange);

      const eye = eyeOf(p);
      const dir = typeof this.lookDir === 'function' ? this.lookDir() : [
        -Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch)
      ];
      const walls = flag('infiniteaura', 'walls', true) || flag('reach', 'walls', false) || flag('autofire', 'walls', false);
      const pool = this.entities || [];
      let best = null;
      let bestDot = -1;

      for (let i = 0; i < pool.length; i += 1) {
        const e = pool[i];

        if (!isAttackable(e, p)) {
          continue;
        }

        // updateTarget 也要过队友这道闸，否则准星会被引擎自己拽到队友身上
        if (skipAlly(e)) {
          continue;
        }

        if (blockedByAntiBot(e, p)) {
          continue;
        }

        if (dist(e.pos, p.pos) > range) {
          continue;
        }

        if (!walls && !clearLine(this, eye, [e.pos[0], e.pos[1] + 1.2, e.pos[2]])) {
          continue;
        }

        const v = [e.pos[0] - eye[0], e.pos[1] + 1.2 - eye[1], e.pos[2] - eye[2]];
        const len = Math.hypot(v[0], v[1], v[2]) || 1;
        const dot = (v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2]) / len;

        if (dot > bestDot) {
          bestDot = dot;
          best = e;
        }
      }

      if (best) {
        this.targetEntity = best;
        this.targetPart = null;
      }

      return result;
    };
  }

  // ---------------------------------------------------------------------------
  // Combat
  // ---------------------------------------------------------------------------

  function stepAimBot(g, dt) {
    if (!on('aimbot')) {
      return;
    }

    if (!inWorld(g)) {
      return;
    }

    const p = g.player;

    if (!p || p.dead || !p.pos) {
      return;
    }

    const range = num('aimbot', 'aimDist', 64);
    const fov = num('aimbot', 'fov', 180);
    const smooth = num('aimbot', 'aimSpeed', num('aimbot', 'smooth', 18));
    const maxStep = num('aimbot', 'aimMaxStep', 60);
    const part = num('aimbot', 'aimPart', 0);
    const vis = flag('aimbot', 'visCheck', false);
    const prio = num('aimbot', 'priority', 0);
    // 拟人化（1.9.28）：曲线 / 抖动 / 反应延迟 / 过冲。默认全关，关闭时与原实现逐字节等价。
    const human = flag('aimbot', 'humanize', false);
    const curve = Math.round(num('aimbot', 'curve', 0));
    const jitter = Math.max(0, Math.min(3, num('aimbot', 'jitter', 0)));
    const reactMs = Math.max(0, Math.min(500, num('aimbot', 'react', 0)));
    const overshoot = Math.max(0, Math.min(100, num('aimbot', 'overshoot', 0)));
    // predict（毫秒）：延迟提前量。0 = 关（与原实现逐字节等价）
    const predictMs = Math.max(0, Math.min(400, num('aimbot', 'predict', 0)));
    const ratio = part === 0 ? 0.92 : part === 2 ? 0.12 : 0.55;
    const eye = eyeOf(p);
    const cp = Math.cos(p.pitch);
    const sp = Math.sin(p.pitch);
    const cy = Math.cos(p.yaw);
    const sy = Math.sin(p.yaw);
    const cosLim = Math.cos(fov * Math.PI / 180);
    const list = g.entities || [];
    let best = null;
    let bestE = null;
    let bestScore = -1e9;

    for (let i = 0; i < list.length; i += 1) {
      const e = list[i];

      if (!e || e === p || e.dead || !e.pos) {
        continue;
      }

      if (typeof e.health === 'number' && e.health <= 0) {
        continue;
      }

      if (!isAttackable(e, p) || skipAlly(e)) {
        continue;
      }

      const h = e.h || 1.8;
      const t = [e.pos[0], e.pos[1] + h * ratio, e.pos[2]];

      /* predict（毫秒）：联机延迟提前量。子弹是 hitscan，但服务端判定用的是
         几十毫秒前的位姿，按目标速度往前推，命中率才真的上去。
         速度单位是格/刻（20tps），所以刻数 = predictMs / 50。 */
      if (predictMs > 0 && Array.isArray(e.vel)) {
        const k = predictMs / 50;

        t[0] += (Number(e.vel[0]) || 0) * k;
        t[1] += (Number(e.vel[1]) || 0) * k * 0.5;
        t[2] += (Number(e.vel[2]) || 0) * k;
      }

      const dx = t[0] - eye[0];
      const dy = t[1] - eye[1];
      const dz = t[2] - eye[2];
      const len = Math.hypot(dx, dy, dz);

      if (len > range) {
        continue;
      }

      const dot = (dx * -sy * cp + dy * sp + dz * -cy * cp) / (len || 1);

      if (dot < cosLim) {
        continue;
      }

      if (vis && !clearLine(g, eye, t)) {
        continue;
      }

      const score = prio === 2 ? dot : scoreOf(p, e, prio, eye, [-sy * cp, sp, -cy * cp]);

      if (score > bestScore) {
        bestScore = score;
        best = t;
        bestE = e;
      }
    }

    if (!best) {
      // 丢目标必须松扳机，不然按住不放会一直空打
      try {
        if (window.__erosclientGun) window.__erosclientGun.release(g);
      } catch (_) {}

      return;
    }

    const dx = best[0] - eye[0];
    const dy = best[1] - eye[1];
    const dz = best[2] - eye[2];
    const tYaw = Math.atan2(-dx, -dz);
    const tPitch = Math.atan2(dy, Math.hypot(dx, dz));
    // trainer 的公式：k = dt * speed，speed 直接就是速度系数
    const k = smooth <= 0 ? 1 : Math.min(1, dt * smooth);
    let dYaw = tYaw - p.yaw;
    /* 游戏内存被改坏时 p.yaw 可能是 ±Infinity：裸 while 归一化会死循环卡死整页。
     * 非有限直接归零；超大有限值先用取模收敛到 +/-2π，再进 while。 */
    if (!Number.isFinite(dYaw)) {
      dYaw = 0;
    } else if (Math.abs(dYaw) > Math.PI * 2) {
      dYaw = dYaw % (Math.PI * 2);
    }

    while (dYaw > Math.PI) {
      dYaw -= Math.PI * 2;
    }

    while (dYaw < -Math.PI) {
      dYaw += Math.PI * 2;
    }

    let stepYaw = dYaw * k;
    let stepPitch = (tPitch - p.pitch) * k;

    if (maxStep > 0) {
      const cap = maxStep * Math.PI / 180;
      const mag = Math.max(Math.abs(stepYaw), Math.abs(stepPitch));

      if (mag > cap) {
        const scale = cap / mag;
        stepYaw *= scale;
        stepPitch *= scale;
      }
    }

    p.yaw += stepYaw;
    p.pitch = Math.max(-1.5699, Math.min(1.5699, p.pitch + stepPitch));

    if (flag('aimbot', 'autoShoot', false) && g.targetEntity) {
      attackEntity(g, g.targetEntity, 'aimbot');
    }
  }

  /** 名字归一：去颜色码、压空白、转小写。实体名和 mg.who 的 key 经常一边带色一边不带 */
  function normName(v) {
    if (typeof v !== 'string') {
      return '';
    }

    return v.replace(/\u00a7./g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  }

  /** 一个实体可能被认出来的所有键：归一化名字、netId、peer */
  function nameKeys(e) {
    if (!e) {
      return [];
    }

    const out = [];
    const base = normName(e.name);

    if (base) {
      out.push(base);
    }

    if (typeof e.netId === 'number') {
      out.push('#' + e.netId);
    }

    if (typeof e.peer === 'number') {
      out.push('@' + e.peer);
    }

    return out;
  }

  /** mg.who 的 key 是服务端原始名（常带 §a 色码），实体名多半不带色。
   *  只按原始 key 查，同一个队友永远对不上号 —— 反向锁队友就是这么来的。
   *  这里预建一张 normName(key) -> teamId 的索引，判队友一律先走它。 */
  function buildWhoNorm(who) {
    const m = new Map();

    if (!who || typeof who.forEach !== 'function') {
      return m;
    }

    try {
      who.forEach(function (v, k) {
        const nk = normName(k);

        if (nk && v !== undefined && v !== null) {
          m.set(nk, v);
        }
      });
    } catch (err) {}

    return m;
  }

  /** 查某个名字（任意写法、带不带色码）的 teamId，查不到返回 null */
  function whoTeamOf(name) {
    if (typeof name !== 'string' || !name) {
      return null;
    }

    // whoMap 到了但归一化索引还没建（Teams 刚开、或 stepTeams 这一帧没跑），惰性补一次
    if (!store.whoNorm && store.whoMap && typeof store.whoMap.forEach === 'function') {
      store.whoNorm = buildWhoNorm(store.whoMap);
    }

    const nm = store.whoNorm;

    if (nm && typeof nm.get === 'function') {
      const t = nm.get(normName(name));

      if (t !== undefined && t !== null) {
        return t;
      }
    }

    const w = store.whoMap;

    if (w && typeof w.get === 'function') {
      const t2 = w.get(name);

      if (t2 !== undefined && t2 !== null) {
        return t2;
      }
    }

    return null;
  }

  /**
   * 队友判定。
   *
   * v1.9.7 只有一条路：store.allies 里有这个名字才算队友。而 allies 靠
   * mg.who.get(自己名字) 命中才会被填——名字一边带颜色码一边不带、大小写不一致、
   * 或者这一局 mg.who 还没下发，自己就被认不出来，alls 直接空掉，
   * 全队全被当敌人：AimBot 锁队友就是这么来的。
   *
   * 现在四条路并行，任一条成立就是队友：
   *   1) 手动敌对名单优先反弹（写了名字的人永远算敌人）
   *   2) 实体自带的 teamId/team/side 和我们一样
   *   3) 现场拿实体名去 mg.who 取 teamId 再比
   *   4) 归一化后的名字集合
   * Ally Filter 设成 Off 时整条链直接让开，队友也照打。
   */
  function isAlly(e) {
    if (!e) {
      return false;
    }

    if (!teamsAllyOn() || !flag('teams', 'ignore', true)) {
      return false;
    }

    const keys = nameKeys(e);
    const enemySet = store.enemySet;

    if (enemySet && enemySet.size) {
      for (let i = 0; i < keys.length; i += 1) {
        if (enemySet.has(keys[i])) {
          return false;
        }
      }
    }

    const myTeam = store.myTeam;

    if (myTeam !== undefined && myTeam !== null) {
      const own = [e.teamId, e.team, e.side];

      for (let i = 0; i < own.length; i += 1) {
        const v = own[i];

        if (v !== undefined && v !== null && v === myTeam) {
          return true;
        }
      }

      // 名字走归一化索引：who 的 key 带色码、实体名不带也能对上
      const own1 = whoTeamOf(e.name);

      if (own1 !== null && own1 === myTeam) {
        return true;
      }

      // 再从归一化键兜一遍（跳过 #netId / @peer 这类非名字键）
      for (let i = 0; i < keys.length; i += 1) {
        const k = keys[i];

        if (typeof k !== 'string' || !k || k.charAt(0) === '#' || k.charAt(0) === '@') {
          continue;
        }

        const t1 = whoTeamOf(k);

        if (t1 !== null && t1 === myTeam) {
          return true;
        }
      }
    }

    const set = store.allies;

    if (!set || !set.size) {
      return false;
    }

    for (let i = 0; i < keys.length; i += 1) {
      if (set.has(keys[i])) {
        return true;
      }
    }

    return false;
  }

  /**
   * 一个目标过不过得了"队友"这道闸 —— Ally Filter 的统一判定。
   *
   * 历史坑：这一项是枚举，面板旧版下发的是 'Off' / 'Team' 字符串，
   * 过 Number() 变 NaN，JSON 一序列化变 null，游戏侧 Number(null) 又是 0。
   * 于是"队友过滤"整条链被读成 Off —— AimBot 锁队友、KillAura 把队友一起扫。
   * 所以这里不再信 Number()：字符串按语义判，数字按大小判，缺失按默认 Team。
   */
  function teamsAllyOn() {
    const c = S.teams;

    if (!c || !('allyMode' in c)) {
      return true;
    }

    const v = c.allyMode;

    if (v === null || v === undefined || v === '') {
      return true;
    }

    if (typeof v === 'string') {
      const t = v.trim().toLowerCase();

      if (t === 'off' || t === 'none' || t === 'false' || t === '0') {
        return false;
      }

      if (t === 'team' || t === 'on' || t === 'true' || t === '1') {
        return true;
      }

      const n = Number(t);

      return Number.isFinite(n) ? n > 0 : true;
    }

    const n = Number(v);

    return Number.isFinite(n) ? n > 0 : true;
  }

  function skipAlly(e) {
    if (!store.teamsOn || !store.allies) {
      return false;
    }

    return isAlly(e);
  }

  /** 联机时服务端按约 3 格校验近战距离，本地算出来的远距离范围要压回来 */
  function clampNet(g, range) {
    const net = g && g.net;

    if (!net || net.readyState !== 1) {
      return range;
    }

    const lim = cnum('netRange', 3.5);

    return Math.min(range, lim);
  }

  /**
   * 目标打分，分越高越优先。
   *   0 Distance  距离最近
   *   1 Health    血量最低
   *   2 Crossfire 与准星夹角最小（类似 TriggerBot 的判定）
   */
  function scoreOf(p, e, mode, eye, fwd) {
    if (mode === 1) {
      const hp = Number(e.health);
      return -(Number.isFinite(hp) ? hp : 20);
    }

    if (mode === 2) {
      const dx = e.pos[0] - eye[0];
      const dy = e.pos[1] + 1.2 - eye[1];
      const dz = e.pos[2] - eye[2];
      const len = Math.hypot(dx, dy, dz) || 1;

      return (dx * fwd[0] + dy * fwd[1] + dz * fwd[2]) / len;
    }

    return -dist(e.pos, p.pos);
  }

  function viewDir(p) {
    const cp = Math.cos(p.pitch);
    const sp = Math.sin(p.pitch);
    const cy = Math.cos(p.yaw);
    const sy = Math.sin(p.yaw);
    return [-sy * cp, sp, -cy * cp];
  }

  /**
   * 沿准星射线出手。
   * 枪战引擎的伤害结算依赖 this.targetPart，而那是 updateTarget 射线选中时才写的，
   * 所以"不转视角也要命中"只能这么办：把目标命中盒瞬移到射线上 → 让引擎自己选中 → 打 → 还原。
   * 整个过程在同一帧内，渲染看不到位移。
   */
  /** 引擎的 hurt() 带无敌帧，不清掉的话 CPS 再高也白打 */
  function clearInvul(e) {
    if (!e) {
      return;
    }

    if ('hurtTime' in e) {
      e.hurtTime = 0;
    }

    if ('hurtResistantTime' in e) {
      e.hurtResistantTime = 0;
    }

    if ('invulnerableTime' in e) {
      e.invulnerableTime = 0;
    }

    if ('invul' in e) {
      e.invul = 0;
    }

    if ('noDamageTicks' in e) {
      e.noDamageTicks = 0;
    }
  }

  function netReady(g) {
    const net = g && g.net;
    return Boolean(net && net.readyState === 1);
  }

  /**
   * 联机出手。
   *
   * 联机实体的 hurt 被引擎覆写成了 ()=>!1，本地 g.attack(e) 只在自家屏幕上冒个数字，
   * 服务端一分血都不扣——这就是 KillAura 看着一直在打、对面不掉血的根因。
   * 唯一有效出口是引擎自己的 netInteraction，它只检查三件事：
   *     mouseClicked0 && attackCd <= 0 && targetEntity.netId != null
   * 满足就发 {t:"attack",id} + {t:"swing"}，冷却 4 tick。
   * 所以联机只要把 targetEntity 指到目标、把左键状态喂成一次点击，包由引擎自己发，
   * 帧序、冷却、生物追踪统统交给它，比自己拼 net.send 稳。
   */
  function netStrike(g, e, id) {
    const p = g.player;

    if (!p || !e || !e.pos) {
      return false;
    }

    const maxD = cnum('netRange', 3.5);

    if (dist(e.pos, p.pos) > maxD) {
      store.netErr = 'range';
      return false;
    }

    // 联机也必须走 CPS 闸门：不过限速的话服务端按频率判无效，伤害直接归零
    const now = performance.now();
    const gap = 1000 / Math.max(1, num(id, 'cps', 12));
    const st = store['at_' + id] || (store['at_' + id] = { at: 0 });

    if (st.at && now - st.at < gap) {
      store.netErr = 'cps';
      return false;
    }

    const aimPt = [e.pos[0], e.pos[1] + (e.h || 1.8) * 0.6, e.pos[2]];

    // 服务端按自己的位姿校验出手方向，出手前必须真转过去
    if (cflag('netAim', true)) {
      aimTowards(p, aimPt, 0, 0.016);
    }

    if (cflag('netAimCheck', true)) {
      const eye = eyeOf(p);
      const dir = viewDir(p);
      const v = [aimPt[0] - eye[0], aimPt[1] - eye[1], aimPt[2] - eye[2]];
      const len = Math.hypot(v[0], v[1], v[2]) || 1;
      const dot = (v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2]) / len;
      const tol = cnum('netAimTol', 20) * Math.PI / 180;

      if (dot < Math.cos(tol)) {
        store.netErr = 'aim';
        return false;
      }
    }

    // P2P 房：对端镜像实体不走服务器 attack 包，直接结算 hurt
    const p2p = (typeof e.netId !== 'number') &&
      (typeof e.p2pId === 'number' || typeof e.peer === 'number' || e.mirrorType === 'player');

    if (p2p) {
      let ok = false;

      try {
        if (typeof e.hurt === 'function') {
          const dmg = Math.max(1, Number(p.attackDamage) || Number(p.dmg) || 6);
          const r = e.hurt(dmg, { type: 'player', attacker: p, player: true, kb: [0, 0, 0] });

          if (r !== false) {
            ok = true;
          }
        }
      } catch (_) {
        ok = false;
      }

      if (!ok) {
        store.netErr = 'p2p-hurt';
        return false;
      }

      chargeHit(p);
      st.at = now;
      store.netStrikes = (store.netStrikes || 0) + 1;
      store.netLast = id;
      store.netErr = '';

      return true;
    }

    if (typeof e.netId !== 'number') {
      store.netErr = 'no-netid';
      return false;
    }

    g.targetEntity = e;

    if ('targetPart' in g) {
      g.targetPart = null;
    }

    chargeHit(p);
    fire(g);
    st.at = now;
    store.netStrikes = (store.netStrikes || 0) + 1;
    store.netLast = id;
    store.netErr = '';

    return true;
  }

  function auraInfo() {
    const g = (typeof window !== 'undefined' && window.game) ? window.game : null;
    const p = g && g.player ? g.player : null;
    const out = {
      ver: (typeof window !== 'undefined' ? window.__erosclientGame : '') || '',
      aura: false,
      killaura: false,
      infiniteaura: false,
      netReady: false,
      teamsOn: Boolean(store.teamsOn),
      teamsSource: store.teamsSource || 'none',
      allies: store.allies ? store.allies.size : 0,
      myTeam: store.myTeam === undefined ? null : store.myTeam,
      enemyList: store.enemySet ? store.enemySet.size : 0,
      targets: 0,
      picked: '',
      netStrikes: store.netStrikes || 0,
      netLast: store.netLast || '',
      netErr: store.netErr === undefined ? '' : store.netErr,
      netRange: cnum('netRange', 3.5),
      inWorld: false
    };

    if (!g) {
      return out;
    }

    out.aura = on('aura');
    out.killaura = on('killaura');
    out.infiniteaura = on('infiniteaura');
    out.netReady = netReady(g);
    out.inWorld = inWorld(g);

    try {
      const list = players(g);

      out.targets = list.length;

      if (list.length && p) {
        const eye = eyeOf(p);
        const fwd = viewDir(p);

        list.sort((a, b) => scoreOf(p, b, 0, eye, fwd) - scoreOf(p, a, 0, eye, fwd));

        const first = list[0];

        out.picked = (first && first.name ? String(first.name) : '') + (typeof (first || {}).netId === 'number' ? ('#' + first.netId) : '');
      }
    } catch (err) {
      out.targetsErr = String(err && err.message ? err.message : err);
    }

    return out;
  }

  function punchAlongRay(g, e, id) {
    const p = g.player;

    if (!p || !e || !e.pos) {
      return false;
    }

    // 联机走引擎发包，本地 attack 那条路在联机下是空的
    if (netReady(g)) {
      return netStrike(g, e, id);
    }

    const now = performance.now();
    const gap = 1000 / Math.max(1, num(id, 'cps', 12));
    const st = store['at_' + id] || (store['at_' + id] = { at: 0 });

    if (st.at && now - st.at < gap) {
      return false;
    }

    st.at = now;

    const eye = eyeOf(p);
    const dir = viewDir(p);
    const d = Math.max(1.2, dist(e.pos, p.pos));
    const base = [e.pos[0], e.pos[1], e.pos[2]];

    if (cflag('hitboxShift', true)) {
      e.pos = [eye[0] + dir[0] * d, eye[1] + dir[1] * d, eye[2] + dir[2] * d];
    }

    let ok = false;

    try {
      if (typeof g.updateTarget === 'function') {
        g.updateTarget();
      }

      // 引擎没选中就自己指过去，不依赖它的距离/锥度判定
      let hit = g.targetEntity;

      if (!hit || !isAttackable(hit, p)) {
        hit = e;
        g.targetEntity = e;

        if ('targetPart' in g) {
          g.targetPart = null;
        }
      }

      if (typeof g.attack === 'function') {
        chargeHit(g.player);
        clearInvul(hit);
        g.attack(hit);
        ok = true;
      }
    } catch {

    }

    e.pos = base;
    delete e.__kaBase;

    if (ok) {
      fire(g);
    }

    return ok;
  }

  /** 转向后出手：Aura 用这条，视角会跟过去 */
  function aimAndPunch(g, e, id, dt) {
    const p = g.player;

    if (!p) {
      return false;
    }

    aimTowards(p, [e.pos[0], e.pos[1] + (e.h || 1.8) * 0.9, e.pos[2]], num(id, 'smooth', 10), dt);

    if (netReady(g)) {
      return netStrike(g, e, id);
    }

    const now = performance.now();
    const gap = 1000 / Math.max(1, num(id, 'cps', 12));
    const st = store['at_' + id] || (store['at_' + id] = { at: 0 });

    if (st.at && now - st.at < gap) {
      return false;
    }

    st.at = now;

    try {
      if (typeof g.updateTarget === 'function') {
        g.updateTarget();
      }

      if (g.targetEntity && typeof g.attack === 'function') {
        chargeHit(g.player);
        clearInvul(g.targetEntity);
        g.attack(g.targetEntity);
        fire(g);
        return true;
      }
    } catch {

    }

    return false;
  }

  /**
   * 三个光环按枪战语义分开：
   *   Aura          转向 + 出手（视角会跟过去）
   *   KillAura      不转向，靠命中盒平移让射线打中
   *   InfiniteAura  同 KillAura，只是距离更远
   */
  function stepKillAura(g, dt) {
    const aura = on('aura');
    const kill = on('killaura');
    const inf = on('infiniteaura');

    if (!aura && !kill && !inf) {
      return;
    }

    if (!inWorld(g)) {
      return;
    }

    const p = g.player;

    if (!p || p.dead || !p.pos) {
      return;
    }

    const runOne = (id, defaultRange) => {
      // 联机把范围压到近战距离内，否则每一下都被服务端判无效
      const range = clampNet(g, num(id, 'range', defaultRange));
      const max = Math.max(1, num(id, 'maxTargets', 1));
      const walls = flag(id, 'walls', false);
      const eye = eyeOf(p);
      const fwd = viewDir(p);
      const prio = num(id, 'priority', 0);
      const cps = num(id, 'cps', 0);
      const cpsKey = 'kaCps_' + id;
      const list = [];
      const pool = players(g);

      for (let i = 0; i < pool.length; i += 1) {
        const e = pool[i];

        if (flag(id, 'invisible', false) && (e.invisible || e.invis || e.isInvisible)) {
          continue;
        }

        if (!e || e === p || !aliveEntity(e)) {
          continue;
        }

        if (!isAttackable(e, p) || skipAlly(e)) {
          continue;
        }

        if (blockedByAntiBot(e, p)) {
          continue;
        }

        if (dist(e.pos, p.pos) > range) {
          continue;
        }

        // 光环不限制朝向：Aura 会转过去，KillAura / InfiniteAura 靠命中盒平移出手
        if (!walls && !clearLine(g, eye, [e.pos[0], e.pos[1] + 1.2, e.pos[2]], true)) {
          continue;
        }

        list.push(e);
      }

      if (!list.length) {
        return;
      }

      list.sort((a, b) => scoreOf(p, b, prio, eye, fwd) - scoreOf(p, a, prio, eye, fwd));

      const locked = pickLocked(list) || list[0];
      const ordered = [locked].concat(list.filter((x) => x !== locked));

      if (cps > 0) {
        const gap = 1000 / Math.max(1, cps);

        if (Date.now() - (store[cpsKey] || 0) < gap * 0.85) {
          return;
        }

        store[cpsKey] = Date.now();
      }

      if (!flag(id, 'autoAttack', true)) {
        if (id === 'aura') {
          aimTowards(p, [locked.pos[0], locked.pos[1] + (locked.h || 1.8) * 0.9, locked.pos[2]], num(id, 'smooth', 10), dt);
        }

        return;
      }

      // 同帧齐射会被引擎的出手冷却吞掉：后面几下全是空挥，看着像"打了没伤害"。
      // 一次只出一下手，多目标靠游标轮转，命中就推进一格。
      const lockOnly = on('targetswitch');
      const limit = lockOnly ? 1 : Math.min(list.length, max);
      const rotKey = 'kaRot_' + id;
      const rot = store[rotKey] || (store[rotKey] = { i: 0 });

      if (rot.i >= limit) {
        rot.i = 0;
      }

      for (let k = 0; k < limit; k += 1) {
        const idx = (rot.i + k) % limit;
        const ent = ordered[idx] || ordered[0];

        if (!ent || !ent.pos) {
          continue;
        }

        let ok = false;

        if (id === 'aura') {
          ok = aimAndPunch(g, ent, id, dt);
        } else {
          ok = punchAlongRay(g, ent, id);
        }

        if (ok) {
          rot.i = (idx + 1) % limit;
          store.kaHit = { at: performance.now(), name: ent.name || '', id };
          break;
        }
      }
    };

    if (aura) {
      runOne('aura', 4.5);
    }

    if (kill) {
      runOne('killaura', 4.5);
    }

    if (inf) {
      runOne('infiniteaura', 30);
    }
  }

  function stepAutoFire(g) {
    if (!on('autofire')) {
      return;
    }

    const t = g.targetEntity;

    if (!t || !isPlayer(t, g.player)) {
      return;
    }

    if (dist(t.pos, g.player.pos) > num('autofire', 'range', 8)) {
      return;
    }

    attackEntity(g, t, 'autofire');
  }

  function stepCriticals(g) {
    const st = store.crit || (store.crit = {});
    const p = g && g.player;

    if (!on('criticals')) {
      if (st.velBackup && p && p.vel && flag('criticals', 'restore', true)) {
        p.vel[1] = st.velBackup;
      }
      st.velBackup = null;
      return;
    }

    if (!p || !p.vel) {
      return;
    }

    if (flag('criticals', 'onlyTarget', true) && !g.targetEntity) {
      if (st.velBackup !== null && st.velBackup !== undefined && flag('criticals', 'restore', true)) {
        p.vel[1] = st.velBackup;
        st.velBackup = null;
      }
      return;
    }

    const rawMode = num('criticals', 'mode', 0);
    const mode = ['Packet', 'Jump', 'Fall'][Math.round(rawMode)] || 'Packet';

    if (mode === 'Fall') {
      if (st.velBackup === null || st.velBackup === undefined) {
        st.velBackup = p.vel[1];
      }
      if (Number(p.vel[1]) > -0.06) {
        p.vel[1] = -num('criticals', 'strength', 0.12);
      }
    } else if (mode === 'Jump') {
      if (p.onGround) {
        keys(g).Space = true;
      }
    } else {
      if (st.velBackup !== null && st.velBackup !== undefined && flag('criticals', 'restore', true)) {
        p.vel[1] = st.velBackup;
        st.velBackup = null;
      }
      // Packet：不改本地速度，避免污染服务端位移校验，只标记暴击模式供攻击链读取
      store.critMode = 'packet';
    }
  }

  function stepHitBox(g) {
    if (!on('hitbox')) {
      return;
    }

    const scale = num('hitbox', 'scale', 1.6);
    const list = targets(g, 0);

    for (let i = 0; i < list.length; i += 1) {
      const e = list[i];

      if (e.__hbBase === undefined) {
        e.__hbBase = Number(e.h) || 1.8;
      }

      e.h = e.__hbBase * scale;
    }
  }

  function stepBackTrack(g) {
    const st = store.bt || (store.bt = { trail: [] });

    if (!on('backtrack')) {
      store.backtrack = null;
      st.trail.length = 0;
      return;
    }

    const aimOnly = flag('backtrack', 'aiming', false);

    if (aimOnly && !(g.mouseBtn && g.mouseBtn[2]) && !g.mouseClicked2) {
      store.backtrack = null;
      return;
    }

    const delay = Math.max(50, num('backtrack', 'delay', 150));
    const range = Math.max(2, num('backtrack', 'range', 5));
    const now = performance.now();
    const list = targets(g, range);

    if (flag('backtrack', 'trail', true)) {
      for (let i = 0; i < list.length; i += 1) {
        const e = list[i];
        if (!e.pos) continue;
        const last = st.trail.length ? st.trail[st.trail.length - 1] : null;
        if (!last || last.e !== e || now - last.at > 80) {
          st.trail.push({ e, at: now, pos: [e.pos[0], e.pos[1], e.pos[2]] });
        }
      }
      while (st.trail.length && now - st.trail[0].at > delay * 3) {
        st.trail.shift();
      }
      if (st.trail.length > 120) {
        st.trail.splice(0, st.trail.length - 120);
      }
    } else {
      st.trail.length = 0;
    }

    // 位置历史由 track() 维护，这里对外暴露当前范围内的快照供回防/显示使用
    store.backtrack = {
      delay,
      range,
      at: now,
      trail: flag('backtrack', 'trail', true) ? st.trail : null
    };
  }

  function stepForwardTrack(g, dt) {
    if (!on('forwardtrack')) {
      return;
    }

    const p = g.player;

    if (!p || p.dead) {
      return;
    }

    const lead = num('forwardtrack', 'lead', 100) / 1000;
    const range = num('forwardtrack', 'range', 12);
    const list = targets(g, range);
    let best = null;
    let bestDist = Infinity;

    for (let i = 0; i < list.length; i += 1) {
      const e = list[i];
      const v = velocityOf(e);

      if (!v) {
        continue;
      }

      const point = [e.pos[0] + v.x * lead, e.pos[1] + v.y * lead, e.pos[2] + v.z * lead];
      const d = dist(point, p.pos);

      if (d < bestDist) {
        bestDist = d;
        best = point;
      }
    }

    if (best && flag('forwardtrack', 'aim', true)) {
      const pt = num('forwardtrack', 'point', 0);
      const yOff = pt === 1 ? 0.9 : pt === 2 ? 0.1 : 1.5;
      aimTowards(p, [best[0], best[1] + yOff, best[2]], num('forwardtrack', 'smooth', 8), dt);
    }
  }

  function stepBulletPredict(g) {
    if (!on('bulletpredict')) {
      restorePredict(g);
      return;
    }

    const st = store.bp || (store.bp = { at: 0 });
    const interval = 1000 / Math.max(1, num('bulletpredict', 'cps', 12));
    const now = performance.now();

    if (now - st.at < interval) {
      return;
    }

    st.at = now;

    const lead = num('bulletpredict', 'lead', 120) / 1000;
    const maxLead = num('bulletpredict', 'maxLead', 3);
    const vertical = flag('bulletpredict', 'vertical', true);
    const walls = flag('bulletpredict', 'walls', false);
    const draw = flag('bulletpredict', 'draw', true);
    const marker = flag('bulletpredict', 'marker', true);
    const eye = eyeOf(g.player);
    const list = targets(g, num('bulletpredict', 'range', 16));
    const marks = [];

    for (let i = 0; i < list.length; i += 1) {
      const e = list[i];
      const v = velocityOf(e);

      if (!v) {
        continue;
      }

      if (!walls && eye && !clearLine(g, eye, [e.pos[0], e.pos[1] + 1, e.pos[2]], true)) {
        continue;
      }

      if (flag('bulletpredict', 'moving', true) && Math.hypot(v.x, v.y, v.z) < 0.4) {
        continue;
      }

      let lx = v.x * lead;
      let ly = vertical ? v.y * lead : 0;
      let lz = v.z * lead;
      const len = Math.hypot(lx, ly, lz);

      if (len < 0.02) {
        continue;
      }

      if (len > maxLead) {
        const s = maxLead / len;
        lx *= s;
        ly *= s;
        lz *= s;
      }

      if (!e.__bpBase) {
        e.__bpBase = [e.pos[0], e.pos[1], e.pos[2]];
      }

      e.pos = [e.__bpBase[0] + lx, e.__bpBase[1] + ly, e.__bpBase[2] + lz];
      if (draw && marker) {
        marks.push([e.__bpBase[0] + lx, e.__bpBase[1] + ly + 1, e.__bpBase[2] + lz]);
      }
    }

    store.predict = draw ? marks : null;
    restorePredict(g);
  }

  function restorePredict(g) {
    const pool = (g && g.entities) || [];

    for (let i = 0; i < pool.length; i += 1) {
      const e = pool[i];

      if (e && e.__bpBase) {
        e.pos = e.__bpBase;
        delete e.__bpBase;
      }
    }
  }

  function stepAntiBot(g) {
    store.teamsBotOn = on('antibot');

    if (!store.teamsBotOn) {
      return;
    }

    const still = num('antibot', 'stillMs', 1500);
    const now = performance.now();
    const onlyPlayer = flag('antibot', 'onlyPlayer', true);
    const valid = [];

    for (const e of targets(g, 0)) {
      // 假人/靶子不在 AntiBot 的业务范围里，筛掉了靶场就空了
      if (onlyPlayer && !isPlayer(e, g.player)) {
        continue;
      }

      const rec = history.get(e);

      if (flag('antibot', 'needMove', true) && rec && now - rec.movedAt > still) {
        continue;
      }

      if (num('antibot', 'minHealth', 0) && Number(e.health) < num('antibot', 'minHealth', 0)) {
        continue;
      }

      if (flag('antibot', 'ignoreInvisible', true) && e.invisible) {
        continue;
      }

      if (flag('antibot', 'ignoreNamed', false) && typeof e.name === 'string' && e.name.trim()) {
        continue;
      }

      valid.push(e);
    }

    store.antibot = valid;
  }

  // ---------------------------------------------------------------------------
  // Player
  // ---------------------------------------------------------------------------

  function stepDerp(g) {
    if (!on('derp')) {
      return;
    }

    const p = g.player;

    if (!p) {
      return;
    }

    const amp = num('derp', 'yawRange', num('derp', 'yaw', 25)) * Math.PI / 180;
    p.yaw += (Math.random() - 0.5) * amp;
  }

  function stepNoRotate(g) {
    if (!on('norotate')) {
      return;
    }

    const p = g.player;

    if (!p) {
      return;
    }

    const st = store.norotate || (store.norotate = { yaw: p.yaw, pitch: p.pitch });
    const tol = num('norotate', 'tolerance', 0.05);

    if (Math.abs(p.yaw - st.yaw) > tol || Math.abs(p.pitch - st.pitch) > tol) {
      if (flag('norotate', 'yaw', true)) {
        p.yaw = st.yaw;
      }

      if (flag('norotate', 'pitch', true)) {
        p.pitch = st.pitch;
      }

      return;
    }

    st.yaw = p.yaw;
    st.pitch = p.pitch;
  }

  function stepFreeCam(g) {
    if (!on('freecam')) {
      return;
    }

    if (g.__fcBase === undefined) {
      g.__fcBase = Number(g.perspective) || 0;
    }

    g.perspective = 2;
    g.__fcDist = num('freecam', 'distance', 3);
  }

  /**
   * Teams —— 队友识别
   *
   * 引擎有两套队伍数据（js_minigame.js 的 MG）：
   *   game.mg.teams : Map<teamId, { color, pre, suf, tags, players:Set }>
   *   game.mg.who   : Map<playerName, teamId>      ← 每局由服务端下发
   * 所以队友不需要手工维护，读 who 里和自己同 id 的那批名字即可。
   * 白名单和同前缀只是组队模式之外的兜底。
   */
  function stepTeams(g) {
    if (!on('teams')) {
      store.teamsOn = false;
      store.allies = null;
      store.enemySet = null;
      store.teamsInfo = { source: 'off', count: 0, mine: '', resolved: '', myTeam: null, enemies: 0 };

      // Teams 模块关着不等于"不分敌我"：引擎自己的队伍表还在，照样能判同队。
      // 以前这里把 whoMap / myTeam 一起清空，于是只开 AimBot 的人 100% 锁队友。
      if (!teamsAllyOn() || !flag('teams', 'ignore', true)) {
        store.whoMap = null;
        store.whoNorm = null;
        store.whoSrc = null;
        store.myTeam = null;
        store.teamsSource = 'off';
        return;
      }

      const pMin = g && g.player ? g.player : null;
      const netMin = g && g.net ? g.net : null;
      const poolsMin = [
        g ? g.mg : null,
        typeof window !== 'undefined' && window.game ? window.game.mg : null
      ];
      let whoMin = null;

      for (let i = 0; i < poolsMin.length; i += 1) {
        const m = poolsMin[i];

        if (m && m.who && typeof m.who.get === 'function' && m.who.size) {
          whoMin = m.who;
          break;
        }
      }

      store.whoMap = whoMin;

      if (store.whoSrc !== whoMin) {
        store.whoSrc = whoMin;
        store.whoNorm = buildWhoNorm(whoMin);
      }
      store.myTeam = null;

      const namesMin = [
        pMin && pMin.name,
        pMin && pMin.username,
        netMin && netMin.name,
        netMin && netMin.room && netMin.room.me && netMin.room.me.name,
        netMin && netMin.room && netMin.room.self && netMin.room.self.name
      ];

      for (let i = 0; i < namesMin.length && store.myTeam === null; i += 1) {
        const nm = namesMin[i];

        if (!nm || !whoMin) {
          continue;
        }

        const tid = whoMin.get(nm);

        if (tid !== undefined && tid !== null) {
          store.myTeam = tid;
          break;
        }

        const nn = normName(nm);

        try {
          for (const pair of whoMin) {
            const pv = pair[1];

            if (pv !== undefined && pv !== null && normName(pair[0]) === nn) {
              store.myTeam = pv;
              break;
            }
          }
        } catch (err) {}
      }

      if (store.myTeam === null && pMin) {
        if (pMin.teamId !== undefined && pMin.teamId !== null) {
          store.myTeam = pMin.teamId;
        } else if (pMin.team !== undefined && pMin.team !== null) {
          store.myTeam = pMin.team;
        } else if (pMin.side !== undefined && pMin.side !== null) {
          store.myTeam = pMin.side;
        }
      }

      store.teamsSource = store.myTeam === null ? 'off' : 'engineMin';
      store.teamsInfo = {
        source: store.teamsSource,
        count: 0,
        mine: '',
        resolved: '',
        myTeam: store.myTeam,
        enemies: 0
      };
      return;
    }

    store.teamsOn = flag('teams', 'ignore', true);

    const set = new Set();
    let source = 'none';
    let myTeam = null;
    let resolved = '';
    let who = null;

    const p = g && g.player ? g.player : null;
    const net = g && g.net ? g.net : null;

    // 队伍表既可能挂在 game.mg，也可能在全局 game.mg
    const pools = [g ? g.mg : null, (typeof window !== 'undefined' && window.game ? window.game.mg : null)];

    for (let i = 0; i < pools.length; i += 1) {
      const m = pools[i];

      if (m && m.who && typeof m.who.get === 'function' && m.who.size) {
        who = m.who;
        break;
      }
    }

    store.whoMap = who;

    // who 是 Map<原始名, teamId>，key 带不带色码都可能，索引只在引用变化时重建
    if (store.whoSrc !== who) {
      store.whoSrc = who;
      store.whoNorm = buildWhoNorm(who);
    }

    const candidates = [];
    const addCand = function (v) {
      if (typeof v === 'string' && v && candidates.indexOf(v) < 0) {
        candidates.push(v);
      }
    };

    addCand(p && p.name);
    addCand(p && p.username);
    addCand(net && net.name);
    addCand(net && net.room && net.room.me && net.room.me.name);
    addCand(net && net.room && net.room.self && net.room.self.name);

    // Ally Filter（挂 Teams 模块上，一处改全局生效）
    const allyOn = teamsAllyOn();

    // 1) 引擎队伍表：谁和自己同 teamId 谁是队友
    if (allyOn && flag('teams', 'engine', true) && who) {
      for (let i = 0; i < candidates.length; i += 1) {
        const raw = candidates[i];
        const tid = who.get(raw);

        if (tid !== undefined && tid !== null) {
          resolved = raw;
          myTeam = tid;
          break;
        }

        const norm = normName(raw);

        if (norm) {
          for (const entry of who) {
            if (normName(String(entry[0])) === norm) {
              resolved = String(entry[0]);
              myTeam = entry[1];
              break;
            }
          }
        }

        if (resolved) {
          break;
        }
      }

      if (resolved) {
        const mineNorm = normName(resolved);

        for (const entry of who) {
          if (entry[1] === myTeam) {
            const n = normName(String(entry[0]));

            if (n && n !== mineNorm) {
              set.add(n);
            }
          }
        }

        if (set.size) {
          source = 'engine';
        }
      }
    }

    // 2) 队伍表没下发时用实体自带队伍字段兜底
    if (allyOn && myTeam === null && p) {
      const ownField = p.teamId !== undefined ? p.teamId : (p.team !== undefined ? p.team : p.side);

      if (ownField !== undefined && ownField !== null) {
        myTeam = ownField;

        const pool = (g && g.entities) || [];

        for (let i = 0; i < pool.length; i += 1) {
          const e = pool[i];

          if (!e || e === p || !e.name) {
            continue;
          }

          const ef = e.teamId !== undefined ? e.teamId : (e.team !== undefined ? e.team : e.side);

          if (ef !== undefined && ef !== null && ef === ownField) {
            set.add(normName(e.name));
          }
        }

        if (source === 'none' && set.size) {
          source = 'teamField';
        }
      }
    }

    // 3) 好友白名单兜底
    if (allyOn && flag('teams', 'useNames', true) && Array.isArray(store.friends)) {
      const before = set.size;

      for (let i = 0; i < store.friends.length; i += 1) {
        const n = normName(store.friends[i]);

        if (n) {
          set.add(n);
        }
      }

      if (source === 'none' && set.size > before) {
        source = 'whitelist';
      }
    }

    // 4) UI 侧 Teams 模块算出来的名单兜底
    if (allyOn && typeof window !== 'undefined' && window.__erosclientUiTeams && Array.isArray(window.__erosclientUiTeams.allies)) {
      const before = set.size;
      const list = window.__erosclientUiTeams.allies;

      for (let i = 0; i < list.length; i += 1) {
        const row = list[i];
        const nm = typeof row === 'string' ? row : (row && row.name);
        const n = normName(nm);

        if (n) {
          set.add(n);
        }
      }

      if (source === 'none' && set.size > before) {
        source = 'ui';
      }
    }

    // 5) 同前缀兜底（组队码那一类）
    if (allyOn && flag('teams', 'samePrefix', false) && net && net.room) {
      const before = set.size;
      const mineStr = String(net.name || (p && p.name) || '');
      const head = mineStr.split(/[_\-|]/)[0].toLowerCase();
      const list = (net.room && net.room.players) || [];

      for (let i = 0; i < list.length; i += 1) {
        const row = list[i];
        const nm = typeof row === 'string' ? row : (row && row.name);

        if (!nm || nm === mineStr || !head) {
          continue;
        }

        if (String(nm).split(/[_\-|]/)[0].toLowerCase() === head) {
          set.add(normName(nm));
        }
      }

      if (source === 'none' && set.size > before) {
        source = 'prefix';
      }
    }

    // 6) 手动敌对名单：永远算敌人，从队友集合里剔掉
    const enemySet = new Set();
    const rawEnemy = text('teams', 'forceEnemy', '');
    const enemyList = splitList(rawEnemy).concat(Array.isArray(store.enemies) ? store.enemies : []);

    for (let i = 0; i < enemyList.length; i += 1) {
      const n = normName(enemyList[i]);

      if (!n) {
        continue;
      }

      enemySet.add(n);
      set.delete(n);
    }

    store.enemySet = enemySet;
    store.allies = set;
    store.teamsSource = source;
    store.myTeam = myTeam === null || myTeam === undefined ? null : myTeam;
    store.teamsInfo = {
      source,
      count: set.size,
      mine: candidates[0] || '',
      resolved,
      myTeam: store.myTeam,
      enemies: enemySet.size
    };
  }




  function stepAutoDisconnect(g) {
    if (!on('autodisconnect')) {
      return;
    }

    const p = g.player;

    if (!p) {
      return;
    }

    if (flag('autodisconnect', 'onlineOnly', true) && !g.net && !g.p2pHost && !g.p2pGuest) {
      return;
    }

    const enemies = targets(g, num('autodisconnect', 'enemyRange', 6)).length;

    if (enemies >= 2) {
      const quit2 = g.quit || g.disconnect || g.leaveWorld;

      if (typeof quit2 === 'function') {
        try {
          quit2.call(g, 'enemies');
        } catch {

        }
      }

      return;
    }

    if (flag('autodisconnect', 'useHealth', true) && Number(p.health) <= num('autodisconnect', 'health', 6)) {
      const quit = g.quit || g.disconnect || g.leaveWorld;

      if (typeof quit === 'function') {
        try {
          quit.call(g, 'low health');
        } catch {

        }
      }
    }
  }

  function stepTimer(g) {
    if (!on('timer')) {
      return;
    }

    const scale = num('timer', 'speed', 1.2);

    if (Number.isFinite(g.attackCd) && flag('timer', 'attack', true)) {
      g.tickScale = scale;
    }

    if (flag('timer', 'world', false) && Number.isFinite(g.worldTime)) {
      g.worldTime += (scale - 1) * 0.2;
    }
  }

  function midClickRun(g, mode) {
    if (mode === 2 && g.targetEntity && typeof g.attack === 'function') {
      g.attack(g.targetEntity);
    } else if (mode === 3) {
      keys(g).Space = true;
    } else if (mode === 0) {
      keys(g).KeyQ = true;
    }
  }

  function stepMidClick(g) {
    const ui = on('midclick');
    const act = on('midclickaction');

    if (!ui && !act) {
      return;
    }

    const held = Boolean(g.mouseBtn && g.mouseBtn[1]);

    if (!held) {
      return;
    }

    if (ui) {
      midClickRun(g, num('midclick', 'action', 0));
    }

    if (act) {
      midClickRun(g, num('midclickaction', 'action', 0));
    }
  }

  // ---------------------------------------------------------------------------
  // Movement
  // ---------------------------------------------------------------------------

  function inputDir(g) {
    const p = g.player;
    const k = keys(g);
    const yaw = Number(p.yaw) || 0;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    let x = 0;
    let z = 0;

    if (k.KeyW) { x += fx; z += fz; }
    if (k.KeyS) { x -= fx; z -= fz; }
    if (k.KeyD) { x += rx; z += rz; }
    if (k.KeyA) { x -= rx; z -= rz; }

    const len = Math.hypot(x, z);

    if (len < 1e-4) {
      return { x: 0, z: 0, active: false };
    }

    return { x: x / len, z: z / len, active: true };
  }

  function stepFly(g) {
    if (!on('fly')) {
      return;
    }

    const p = g.player;

    if (!p) {
      return;
    }

    if (flag('fly', 'noWater', false) && p.inWater) {
      return;
    }

    p.flying = true;

    const dir = inputDir(g);
    const speed = num('fly', 'speed', 6);
    const vert = num('fly', 'vertical', 4);

    if (p.vel && dir.active) {
      p.vel[0] = dir.x * speed;
      p.vel[2] = dir.z * speed;
    }

    if (p.vel) {
      if (keys(g).Space) {
        p.vel[1] = vert;
      } else if (keys(g).ShiftLeft || keys(g).ShiftRight) {
        p.vel[1] = -vert;
      } else if (flag('fly', 'hover', true)) {
        p.vel[1] = 0;
      }

      if (flag('fly', 'antiKick', true) && p.onGround && p.vel[1] > 0) {
        p.vel[1] = Math.min(p.vel[1], 0.42);
      }
    }
  }

  function stepSpeed(g, late) {
    if (!on('speed')) {
      return;
    }

    const p = g && g.player;

    if (!p || !p.vel) {
      return;
    }

    if (flag('speed', 'onlyGround', false) && !p.onGround) {
      return;
    }

    if (!flag('speed', 'inWater', true) && p.inWater) {
      return;
    }

    const target = num('speed', 'speed', 7);
    const f = (g && g.__erosF) || 0;
    const vx = Number(p.vel[0]) || 0;
    const vz = Number(p.vel[2]) || 0;
    const dir = inputDir(g);

    // 引擎 tick 之后再补一次：本帧 STEP 已经按基准放过一次，这里按基准重放，不连乘
    if (late && flag('speed', 'multiply', false) && p.__erosMF === f) {
      const base = p.__erosMBase || [vx, vz];

      p.vel[0] = base[0] * target;
      p.vel[2] = base[2] * target;
      return;
    }

    let dx = 0;
    let dz = 0;

    if (dir.active) {
      dx = dir.x;
      dz = dir.z;
    } else {
      // 触屏没有键位表，引擎不会往 g.keys 写 KeyW；这时拿速度自身的方向当行进方向，
      // 只接管「已经动起来」的帧，避免站着不动也被推着走
      const mag = Math.hypot(vx, vz);

      if (mag < 0.05 || mag > 60) {
        return;
      }

      dx = vx / mag;
      dz = vz / mag;
    }

    if (flag('speed', 'multiply', false)) {
      const m = Math.hypot(vx, vz);

      p.__erosMBase = [vx, vz];
      p.__erosMF = f;

      if (m > 0.001) {
        const cap = Math.min(m * target, 80);
        const sc = cap / m;

        p.vel[0] = vx * sc;
        p.vel[2] = vz * sc;
      }

      if (late) {
        p.__erosMBase = [vx, vz];
      }

      return;
    }

    p.vel[0] = dx * target;
    p.vel[2] = dz * target;
  }

  // 引擎每帧会自己重算 p.vel，STEP 里写进去的会被盖掉；这里挂在 Game.prototype.tick
  // 之后补写，保证速度值是这一帧最后落下的那个
  let lateTickMiss = 0;

  function ensureLateTick(g) {
    const gp = game();

    if (!gp) {
      return;
    }

    const proto = Object.getPrototypeOf(gp);

    if (!proto || proto.__erosLateTick) {
      return;
    }

    const raw = proto.tick || (gp && gp.tick && Object.getPrototypeOf(gp).tick);

    if (typeof raw !== 'function') {
      lateTickMiss += 1;
      return;
    }

    const wrapped = function () {
      const r = raw.apply(this, arguments);

      try {
        const self = this && this.player ? this : gp;

        if (self && self.player) {
          stepSpeed(self, true);

          const late = window.__erosclientLateSteps;

          if (late && late.length) {
            for (let i = 0; i < late.length; i += 1) {
              try {
                late[i](self);
              } catch (e2) {}
            }
          }
        }
      } catch (e) {}

      return r;
    };

    try {
      Object.defineProperty(wrapped, 'toString', {
        value: Function.prototype.toString.bind(raw),
        configurable: true
      });
    } catch (e) {}

    try {
      proto.tick = wrapped;
      proto.__erosLateTick = true;
    } catch (e) {}
  }

  function stepFastStop(g) {
    if (!on('faststop')) {
      return;
    }

    const p = g.player;
    const dir = inputDir(g);

    if (!p || !p.vel || dir.active || !p.onGround) {
      return;
    }

    p.vel[0] = 0;
    p.vel[2] = 0;
  }

  function stepBHop(g) {
    if (!on('bhop')) {
      return;
    }

    const p = g.player;

    if (!p || !p.onGround) {
      return;
    }

    const dir = inputDir(g);

    if (flag('bhop', 'forward', true) && !dir.active) {
      return;
    }

    if (Math.random() * 100 > num('bhop', 'chance', 100)) {
      return;
    }

    keys(g).Space = true;

    const boost = num('bhop', 'speed', 0);

    if (boost > 0 && p.vel && dir.active) {
      p.vel[0] = dir.x * boost;
      p.vel[2] = dir.z * boost;
    }
  }

  function stepReverseStep(g) {
    if (!on('reversestep')) {
      return;
    }

    const p = g.player;

    if (!p || !p.vel || p.onGround) {
      return;
    }

    if (flag('reversestep', 'descend', true) && Number(p.vel[1]) >= 0) {
      return;
    }

    p.vel[1] = -num('reversestep', 'speed', 2);
  }

  function stepAirSpeed(g) {
    if (!on('airspeed')) {
      return;
    }

    const p = g.player;
    const dir = inputDir(g);

    if (!p || !p.vel || p.onGround || !dir.active) {
      return;
    }

    p.vel[0] = dir.x * num('airspeed', 'speed', 6);
    p.vel[2] = dir.z * num('airspeed', 'speed', 6);

    const lift = num('airspeed', 'lift', 0);

    if (lift) {
      p.vel[1] = Number(p.vel[1]) + lift * 0.05;
    }
  }

  function stepAirJump(g) {
    if (!on('airjump')) {
      return;
    }

    const p = g.player;

    if (!p || !p.vel) {
      return;
    }

    if (p.onGround && flag('airjump', 'reset', true)) {
      store.airJump = { n: 0, at: 0 };
      return;
    }

    const st = store.airJump || (store.airJump = { n: 0, at: 0 });

    if (!keys(g).Space) {
      return;
    }

    if (performance.now() - st.at < num('airjump', 'cooldown', 300) || st.n >= num('airjump', 'max', 3)) {
      return;
    }

    p.vel[1] = num('airjump', 'power', 0.42);
    st.at = performance.now();
    st.n += 1;
  }

  function stepAutoWalk(g) {
    if (!on('autowalk')) {
      return;
    }

    const k = keys(g);
    const dir = num('autowalk', 'direction', 0);
    k[dir === 1 ? 'KeyS' : dir === 2 ? 'KeyA' : dir === 3 ? 'KeyD' : 'KeyW'] = true;

    if (flag('autowalk', 'sprint', true)) {
      k.ShiftLeft = true;
    }
  }

  function stepNoSlowdown(g) {
    if (!on('noslowdown')) {
      return;
    }

    const p = g.player;

    if (!p) {
      return;
    }

    if (flag('noslowdown', 'water', true)) {
      p.inWater = false;
    }

    if (flag('noslowdown', 'web', true)) {
      p.inWeb = false;
    }
  }

  function stepPhase(g) {
    if (!on('phase')) {
      return;
    }

    const p = g.player;
    const dir = inputDir(g);

    if (!p) {
      return;
    }

    if (flag('phase', 'sneakOnly', false) && !keys(g).ShiftLeft) {
      return;
    }

    p.noClip = true;
    p.collides = false;

    if (p.vel && dir.active) {
      p.vel[0] = dir.x * num('phase', 'speed', 3);
      p.vel[2] = dir.z * num('phase', 'speed', 3);
    }
  }

  function stepLongJump(g) {
    if (!on('longjump')) {
      return;
    }

    const p = g.player;

    if (!p || !p.vel || !keys(g).Space) {
      return;
    }

    if (flag('longjump', 'onlyGround', true) && !p.onGround) {
      return;
    }

    const st = store.longJump || (store.longJump = { at: 0 });

    if (performance.now() - st.at < num('longjump', 'cooldown', 1000)) {
      return;
    }

    const dir = inputDir(g);
    const power = num('longjump', 'power', 8);
    const yaw = Number(p.yaw) || 0;

    p.vel[0] = (dir.active ? dir.x : -Math.sin(yaw)) * power;
    p.vel[2] = (dir.active ? dir.z : -Math.cos(yaw)) * power;
    p.vel[1] = num('longjump', 'upward', 0.42);
    st.at = performance.now();
  }

  function stepDamageBoost(g) {
    if (!on('damageboost')) {
      return;
    }

    const p = g.player;

    if (!p || !p.vel) {
      return;
    }

    const hp = Number(p.health);
    const st = store.damage || (store.damage = { last: hp });

    if (!Number.isFinite(hp)) {
      return;
    }

    if (hp >= st.last) {
      st.last = hp;
      return;
    }

    const lost = st.last - hp;
    st.last = hp;
    const boost = Math.min(num('damageboost', 'maxSpeed', 20), lost * num('damageboost', 'multiplier', 0.6));
    const yaw = Number(p.yaw) || 0;
    const dir = inputDir(g);

    p.vel[0] = (dir.active ? dir.x : -Math.sin(yaw)) * boost;
    p.vel[2] = (dir.active ? dir.z : -Math.cos(yaw)) * boost;

    if (flag('damageboost', 'vertical', true)) {
      p.vel[1] = num('damageboost', 'upward', 0.42);
    }
  }

  function stepServerSneak(g) {
    if (!on('serversneak')) {
      return;
    }

    if (flag('serversneak', 'force', true)) {
      keys(g).ShiftLeft = true;
    }

    if (flag('serversneak', 'camera', true) && g.player) {
      g.player.sneaking = false;
    }
  }

  function stepSurround(g) {
    if (!on('surround')) {
      return;
    }

    const place = g.placeBlock || g.place || g.useBlock;

    if (typeof place !== 'function') {
      return;
    }

    const p = g.player;

    if (!p || (flag('surround', 'combat', true) && !g.targetEntity)) {
      return;
    }

    const st = store.surround || (store.surround = { at: 0 });

    if (performance.now() - st.at < num('surround', 'delay', 60)) {
      return;
    }

    st.at = performance.now();
    const bx = Math.floor(p.pos[0]);
    const by = Math.floor(p.pos[1]);
    const bz = Math.floor(p.pos[2]);
    const r = num('surround', 'radius', 1);

    for (let dx = -r; dx <= r; dx += 1) {
      for (let dz = -r; dz <= r; dz += 1) {
        if (Math.abs(dx) !== r && Math.abs(dz) !== r) {
          continue;
        }

        try {
          place.call(g, bx + dx, by, bz + dz);
        } catch {

        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Misc
  // ---------------------------------------------------------------------------

  function stepOptimize(g) {
    if (!on('optimize')) {
      return;
    }

    const s = g.settings;

    if (!s) {
      return;
    }

    if (!g.__erosclientSettings) {
      g.__erosclientSettings = {
        renderDist: s.renderDist, resScale: s.resScale, shaders: s.shaders,
        maxFps: s.maxFps, clouds: s.clouds, bobbing: s.bobbing,
        dynRes: s.dynRes, vsync: s.vsync, graphics: s.graphics
      };
    }

    s.renderDist = Math.max(2, num('optimize', 'renderDist', 4));
    s.resScale = num('optimize', 'resScale', 0.85);
    s.shaders = Math.max(0, Math.min(3, num('optimize', 'shaders', 0)));
    s.maxFps = Math.max(0, num('optimize', 'maxFps', 60));
    s.clouds = flag('optimize', 'clouds', false);
    s.bobbing = flag('optimize', 'bobbing', false);
    s.dynRes = flag('optimize', 'dynRes', true);
    s.graphics = flag('optimize', 'fastGraphics', true) ? 'fast' : 'fancy';

    if ('fovEffects' in s) {
      s.fovEffects = num('optimize', 'fovEffects', 0);
    }

    if (flag('optimize', 'weather', true)) {
      g.weather = 0;
      g.rainTarget = 0;
    }

    if (flag('optimize', 'freezeTime', false) && g.__frozenTime === undefined) {
      g.__frozenTime = Number(g.worldTime) || 0;
    }

    if (g.__frozenTime !== undefined && flag('optimize', 'freezeTime', false)) {
      g.worldTime = g.__frozenTime;
    }

    if (flag('optimize', 'particles', true) && g.particles
      && typeof g.particles.spawn === 'function' && !g.particles.__erosclient) {
      g.particles.__erosclient = true;
      g.particles.spawn = function () {};
    }

    if (flag('optimize', 'perfmon', true)) {
      try {
        if (typeof PerfMon !== 'undefined' && PerfMon) {
          PerfMon.gpuOn = false;
        }
      } catch {

      }
    }
  }

  function stepFriends(g) {
    if (!on('friends')) {
      return;
    }

    let names = [];

    try {
      names = JSON.parse(localStorage.getItem('erosclient.friends') || '[]');
    } catch {
      names = [];
    }

    store.friendsFilter = flag('friends', 'filter', true);
    store.friends = store.friendsFilter && Array.isArray(names) ? names : [];

    try {
      const foes = JSON.parse(localStorage.getItem('erosclient.enemies') || '[]');

      store.enemies = Array.isArray(foes) ? foes : [];
    } catch {
      store.enemies = [];
    }

    void g;
  }

  // ---------------------------------------------------------------------------
  // DetectSurface —— Anti-CheatDetecter 的服务端视角
  //
  // 反作弊看的是"本地有没有被动过手脚"。这里把它的检查项在本机先跑一遍：
  // 属性前缀 /^__sw/、Game.prototype.tick 是否 native、.sw- 节点、全局名暴露。
  // 同时带上 NetForge 的收发统计，用来判断包到底有没有被改。
  // ---------------------------------------------------------------------------

  const DETECT_GLOBALS = [
    'ErosClientKit',
    '__erosclientGame',
    '__erosclientLogin',
    '__erosclientDetect',
    '__erosclientRegisterStep',
    '__erosclientRelay',
    '__erosclientGod',
    '__erosclientRelayProbe',
    '__erosclientRelayRescan'
  ];

  function detectSurface(g) {
    const fs = forgeState();

    const out = {
      at: Math.round(performance.now()),
      swProps: [],
      solProps: [],
      tickNative: true,
      swNodes: 0,
      globals: [],
      hooks: fs.socketHooked,
      wire: Object.assign({}, fs.wireCount),
      forged: fs.forged,
      injected: fs.injected
    };

    const push = (obj, label) => {
      if (!obj) {
        return;
      }

      let keys = [];

      try {
        keys = Object.getOwnPropertyNames(obj);
      } catch {
        return;
      }

      for (const k of keys) {
        if (/^__sw/.test(k)) {
          out.swProps.push(label + '.' + k);
        } else if (/^__sol/i.test(k)) {
          out.solProps.push(label + '.' + k);
        }
      }
    };

    try {
      const game = g || window.game || null;

      push(window, 'window');

      if (game) {
        push(game, 'game');
        push(Object.getPrototypeOf(game), 'Game.proto');

        try {
          out.tickNative = /\[native code\]/.test(
            Function.prototype.toString.call(Object.getPrototypeOf(game).tick)
          );
        } catch {

        }
      }

      try {
        push(game && game.player ? game.player : window.player, 'player');
      } catch {

      }

      try {
        out.swNodes = document.querySelectorAll('.sw-root,.sw-panel,[class^="sw-"]').length;
      } catch {

      }

      for (const k of DETECT_GLOBALS) {
        if (k in window) {
          out.globals.push(k);
        }
      }

      // 加固层已把这些名字提前预占，`k in window` 恒真、失去判别意义。
      // 换成检测器的真实判据：与 xzguns 基线快照做差集，
      // 只有「基线之后才新增」的名字才算真暴露。
      if (window.__erosGuard && typeof window.__erosGuard.scan === 'function') {
        try {
          const live = new Set(window.__erosGuard.scan().newGlobals || []);

          out.globals = out.globals.filter((k) => live.has(k));
          out.guarded = true;
        } catch {

        }
      }
    } catch {

    }

    return out;
  }

  /**
   * 检测面净化：把自曝面收窄到反作弊扫不到的形态。
   * 1) 自用全局改成不可枚举，for...in / Object.keys(window) 扫不到；
   * 2) 清掉任何 __sw 前缀自有属性（红线属性，宁可删也不留）；
   * 3) 摘掉 .sw-root / .sw-panel 节点；
   * 4) 若 tick 被谁包装过，把 toString 伪装回 native code。
   */
  /** window.__erosclientRelay(url) —— 一次写好转发端点，再把 Relay Endpoint 选 Custom。 */
  function exposeRelaySetter() {
    if (window.__erosclientRelay) {
      return;
    }

    window.__erosclientRelay = function (url) {
      try {
        const v = String(url || '').trim();

        if (!v) {
          localStorage.removeItem(FORGE_LOCAL_KEY);
          return '';
        }

        localStorage.setItem(FORGE_LOCAL_KEY, v);
        return v;
      } catch {
        return '';
      }
    };
  }

  function enforceSurface(g) {
    let fixed = 0;

    for (let i = 0; i < DETECT_GLOBALS.length; i += 1) {
      const k = DETECT_GLOBALS[i];

      try {
        const d = Object.getOwnPropertyDescriptor(window, k);

        if (d && d.enumerable) {
          Object.defineProperty(window, k, {
            value: window[k],
            enumerable: false,
            configurable: true,
            writable: true
          });
          fixed += 1;
        }
      } catch {

      }
    }

    try {
      const keys = Object.keys(window);

      for (let i = 0; i < keys.length; i += 1) {
        if (/^__sw/.test(keys[i])) {
          try {
            delete window[keys[i]];
            fixed += 1;
          } catch {

          }
        }
      }
    } catch {

    }

    try {
      const nodes = document.querySelectorAll('.sw-root, .sw-panel');

      for (let i = 0; i < nodes.length; i += 1) {
        const n = nodes[i];

        if (n && n.parentNode) {
          n.parentNode.removeChild(n);
          fixed += 1;
        }
      }
    } catch {

    }

    try {
      const G = (g && g.constructor) || window.Game;
      const proto = G && G.prototype;
      const tick = proto && proto.tick;

      if (typeof tick === 'function' && String(tick).indexOf('[native code]') < 0) {
        const nativeStr = 'function tick() { [native code] }';

        Object.defineProperty(tick, 'toString', {
          value: function toString() {
            return nativeStr;
          },
          configurable: true,
          writable: true
        });
        fixed += 1;
      }
    } catch {

    }

    const st = forgeState();
    st.scrubAt = performance.now();
    st.scrubFixed = fixed;

    return fixed;
  }

  /** window.__erosclientDetect —— 控制台直接取检测面、收发统计、本地 flag。 */
  function exposeDetect() {
    if (window.__erosclientDetect) {
      return;
    }

    try {
      window.__erosclientDetect = {
        surface() {
          return detectSurface(window.game || null);
        },
        wire() {
          const fs = forgeState();

          return {
            types: Object.assign({}, fs.wireCount),
            forged: fs.forged,
            injected: fs.injected,
            hooked: fs.socketHooked,
            relay: forgeRelay(),
            urls: fs.urls.slice(-5),
            replies: fs.replies.slice(-10)
          };
        },
        flags() {
          const g = window.game || null;
          const rows = [];

          if (!g || typeof AntiCheat === 'undefined' || !AntiCheat || typeof AntiCheat.st !== 'function') {
            return rows;
          }

          for (const e of (g.entities || [])) {
            let info;

            try {
              info = AntiCheat.st(e);
            } catch {
              info = null;
            }

            if (info && Number(info.flags) > 0) {
              rows.push({ name: e.name || '', flags: info.flags, why: info.why || {} });
            }
          }

          return rows;
        },
        full() {
          return { surface: this.surface(), wire: this.wire(), flags: this.flags() };
        }
      };
    } catch {

    }
  }

  function stepAntiDetect(g) {
    if (!on('antidetect')) {
      return;
    }

    const st = store.antidetect || (store.antidetect = { at: 0 });

    if (performance.now() - st.at < num('antidetect', 'poll', 1000)) {
      return;
    }

    st.at = performance.now();

    if (flag('antidetect', 'scrub', true)) {
      st.scrub = enforceSurface(g);
    }

    if (flag('antidetect', 'surface', true)) {
      exposeDetect();
      st.surface = detectSurface(g);

      if (flag('antidetect', 'console', true)) {
        const surf = st.surface;

        if (surf.swProps.length || !surf.tickNative || surf.swNodes) {
          console.warn('[ErosClient] detect surface exposed', {
            swProps: surf.swProps,
            tickNative: surf.tickNative,
            swNodes: surf.swNodes,
            globals: surf.globals
          });
        } else {
          console.info('[ErosClient] detect surface clean', {
            globals: surf.globals,
            hooks: surf.hooks,
            forged: surf.forged,
            injected: surf.injected
          });
        }
      }
    }


    if (typeof AntiCheat === 'undefined' || !AntiCheat || typeof AntiCheat.st !== 'function') {
      return;
    }

    const rows = [];

    for (const e of (g.entities || [])) {
      let info;

      try {
        info = AntiCheat.st(e);
      } catch {
        info = null;
      }

      if (info && Number(info.flags) > 0) {
        rows.push({ name: e.name || '', flags: info.flags, why: info.why || {} });
      }
    }

    if (rows.length && flag('antidetect', 'console', true)) {
      console.warn('[ErosClient] anti-cheat flags', rows);
    }
  }

  // 联机命脉包：无论 nopacket / opacket 怎么勾，这几个永远放行。
  // queue 被丢 = 排位/匹配的排队请求根本没发出去；move 被丢 = 服务端判定客户端僵死断连。
  const NET_VITAL = {
    hello: true, host: true, queue: true, join: true, room: true, ladder: true,
    move: true, look: true, login: true, settings: true, ping: true
  };

  function isVitalPacket(t) {
    return !!(t && NET_VITAL[t]);
  }

  /* 出站 p2p 包整形。
     服务端拿到的 hit / hurt 包是封号证据链的一环：
       { t:"hit",  id, dmg, kb, kind }   客户端打 host 的实体
       { t:"hurt", dmg, kind, from, name } host 打客户端
     单次 dmg 超过武器物理上限、kind 与实际不符，都是 host 侧 AntiCheat.p2pHit
     直接 flag 的理由，再叠上服务端二次统计就是封号。这里在送出前压回合法区间。 */
  const HIT_DMG_MIN = 4.5;

  function clampHitDmg(v) {
    const max = Math.max(HIT_DMG_MIN, Number(num('acshield', 'damage', 40)) || 40);
    let d = Number(v);

    if (!isFinite(d) || d <= 0) {
      return null;
    }

    if (d < HIT_DMG_MIN) {
      d = HIT_DMG_MIN;
    } else if (d > max) {
      d = max;
    }

    return Math.round(d * 100) / 100;
  }

  function clampKind(v, fb) {
    const s = String(v == null ? '' : v);

    if (/^[a-z_]{2,24}$/.test(s)) {
      return s;
    }

    return fb;
  }

  function shapeOutbound(p) {
    const t = p && p.t;

    if (t === 'hit') {
      const d = clampHitDmg(p.dmg);

      if (d !== null) {
        p.dmg = d;
      }

      p.kind = clampKind(p.kind, 'melee');

      if (typeof p.kb === 'number' && (!isFinite(p.kb) || Math.abs(p.kb) > 3)) {
        p.kb = Math.max(-3, Math.min(3, p.kb || 0));
      }

      return p;
    }

    if (t === 'hurt') {
      const d = clampHitDmg(p.dmg);

      if (d !== null) {
        p.dmg = d;
      }

      p.kind = clampKind(p.kind, 'melee');

      return p;
    }

    return p;
  }

  /**
   * hello 包整形。
   *
   * 三件事：把假 token 换成真 token、name 只裁长度、ic 报告擦掉注入痕迹。
   * ic 不能删（缺字段等于自报"客户端被改过"），只能洗：integrity.js 的 x / i 两个
   * 数组才是服务端判定"客户端被注入"的证据（x = 外源 script 的 src，i = 内联
   * script 的内容哈希），b / f 是同源文件指纹，源文件我们没动，原样保留。
   */
  // 出站白名单：本地特权/解锁/标记字段一律不上网。
  // acc.data 里塞的 super / admin / unlocks 这些，发给服务端就是自报篡改。
  const WIRE_DROP = [
    '__erosclientFake', '__erosclient', 'erosclientFake', 'erosclient',
    'super', 'admin', 'moderator', 'staff', 'verified',
    'unlocks', 'gate', 'checking', 'offline', 'noffline'
  ];

  function sanitizeOutbound(p) {
    if (!p || typeof p !== 'object') {
      return false;
    }

    let changed = false;

    for (let i = 0; i < WIRE_DROP.length; i += 1) {
      const k = WIRE_DROP[i];

      if (Object.prototype.hasOwnProperty.call(p, k)) {
        delete p[k];
        changed = true;
      }
    }

    return changed;
  }

  /**
   * hello 包整形。
   *
   * 两件事：把 token 换成服务端签发的真值、清掉本地特权字段。
   * ic 完整性报告原样放行 —— 旧版在这里把 ic.x / ic.i 清空，注释写着
   * "不能删"，实现却在删：integrity.js 的 x（外源 script src）与 i（内联
   * 脚本哈希）就是服务端比对"客户端是否被改过"的主证据，清空等于自报
   * "本页一个脚本都没有"，结构性异常直接判校验不过，握手被踢。
   * 注入脚本不进 DOM（油猴 MAIN 直执行 / MV3 MAIN world 都不产生 script 标签），
   * ic 里本来就没有我们的痕迹，不需要洗。
   */
  function shapeHello(p) {
    try {
      const acc = loginAccount();
      const real = acc ? realTokenSlot(acc) : '';

      const gt0 = guestTicket();

      if (real) {
        p.token = real;
      } else if (gt0) {
        // 没有真会话但有服务端签发的游客票：带游客票，别拿空/假 token 撞 401
        p.token = gt0;
      } else if (p.token === LOGIN_TOKEN) {
        // 本地压根没登录：不带 token，按游客处理（带假货必被踢）
        delete p.token;
      }

      if (typeof p.code === 'string') {
        p.code = p.code.trim().slice(0, 12);
      }

      if (typeof p.name === 'string') {
        p.name = p.name.slice(0, 16) || 'Player';
      }

      if (!p.version) {
        p.version = 1;
      }

      if (!p.proto) {
        p.proto = 1;
      }

      if (typeof p.rd === 'number' && Number.isFinite(p.rd)) {
        p.rd = Math.max(2, Math.min(32, Math.round(p.rd)));
      }

      sanitizeOutbound(p);

      if (p.data && typeof p.data === 'object') {
        sanitizeOutbound(p.data);
      }

      if (p.acc && typeof p.acc === 'object') {
        sanitizeOutbound(p.acc);
      }

      if (p.account && typeof p.account === 'object') {
        sanitizeOutbound(p.account);
      }
    } catch {

    }

    return p;
  }

  /* AntiCheatDetecter：平台层 AntiCheat / Telemetry 钩子被游戏重装后自动重新接管。
     poll 是轮询间隔（毫秒），console 控制是否往控制台打回执。 */
  function stepAntiCheatDetecter(g) {
    if (!on('anticheatdetecter')) {
      return;
    }

    const poll = Math.max(100, num('anticheatdetecter', 'poll', 1000));
    const now = performance.now();

    if (now - (store.acdAt || 0) < poll) {
      return;
    }

    store.acdAt = now;

    const AC = pickGlobal('AntiCheat');
    const TL = pickGlobal('Telemetry');
    const lostAC = !!(AC && !AC.__erosclient);
    const lostTL = !!(TL && !TL.__erosclient);

    store.acdLost = lostAC || lostTL;
    store.acdCount = (store.acdCount || 0) + (store.acdLost ? 1 : 0);

    if (lostAC || lostTL) {
      try {
        patchPlatform();
      } catch {

      }

      if (flag('anticheatdetecter', 'console', true)) {
        console.warn('[ErosClient] AntiCheatDetecter: 平台层钩子被重置，已重新接管', {
          antiCheat: lostAC,
          telemetry: lostTL
        });
      }
    }
  }

  function stepNoPacket() {
    const ws = window.WebSocket;

    if (!ws || ws.__erosclient) {
      return;
    }

    const st = store.sockets || (store.sockets = []);
    const Native = ws;

    const Patched = function PatchedSocket(...args) {
      // 建连不再撤伪装。
      // 旧版在这里 restoreLoginSpoof() + netLock + holdNet(8s)：大厅心跳只要
      // 重连一次，登录态就整段掉，netLock 还要再压 20 秒。现在握手 token 由
      // send 层统一强制真值，本地伪装不需要、也不允许被撤。
      try {
        captureReal(loginAccount());
        loginState().connAt = performance.now();
      } catch {

      }

      try {
        if (args.length && typeof args[0] === 'string') {
          args[0] = forgeUrl(args[0]);
        }
      } catch {

      }

      const sock = new Native(...args);
      st.push(sock);

      try {
        hookSocket(sock);
      } catch {

      }

      const send = sock.send.bind(sock);

      sock.send = function (payload) {
        let text = payload;

        try {
          if (typeof payload === 'string' && payload.charAt(0) === '{') {
            const p = JSON.parse(payload);

            if (p && typeof p === 'object') {
              // 首包 / 房主包 / 入房包必须整形后放行，绝不能丢
              if (p.t === 'hello' || p.t === 'host' || p.t === 'join') {
                shapeHello(p);
                text = JSON.stringify(p);
              } else if (p.t === 'queue' || p.t === 'ladder' || p.t === 'bench') {
                // 入队包：token 必须是服务端认的东西（真 token 或游客票）。
                // 空 token / 假 token 进 /ladder 会被直接切掉，同样表现为弹回。
                shapeQueue(p);
                text = JSON.stringify(p);
              } else if (p.t === 'hit' || p.t === 'hurt') {
                // 伤害包无条件整形，不看 disaber / acshield 开关
                shapeOutbound(p);
                text = JSON.stringify(p);
              } else {
                // 其余包：清掉本地特权字段，动了才重写，不动原样发
                if (sanitizeOutbound(p)) {
                  text = JSON.stringify(p);
                }

                if (!isVitalPacket(p.t) && on('nopacket')) {
                  if ((p.t === 'attack' && flag('nopacket', 'attack', false))
                    || (p.t === 'swing' && flag('nopacket', 'swing', false))
                    || (p.t === 'chat' && flag('nopacket', 'chat', false))
                    || (p.t === 'move' && flag('nopacket', 'move', false))
                    || ((p.t === 'queue' || p.t === 'join' || p.t === 'matchmake') && flag('nopacket', 'queue', false))) {
                    return undefined;
                  }
                }
              }
            }
          }
        } catch {

        }

        return send(forgeFinalize(text, payload));
      };

      return sock;
    };

    Patched.prototype = Native.prototype;
    Object.setPrototypeOf(Patched, Native);
    Object.defineProperty(Patched, '__erosclient', { value: true });
    Object.defineProperty(Patched, '__native', { value: Native });
    window.WebSocket = Patched;
  }

  function stepAutoQueue(g) {
    if (!on('autoqueue')) {
      return;
    }

    const st = store.autoQueue || (store.autoQueue = { at: 0, n: 0, key: '', screen: null });

    // 换服 / 换界面就重置重试计数，避免一通匹配耗尽次数后彻底不管了
    const key = g && g.net ? 'net' : 'ui';

    if (st.key !== key) {
      st.key = key;
      st.n = 0;
      st.at = 0;
    }

    if (st.n >= num('autoqueue', 'attempts', 10)) {
      return;
    }

    const gap = num('autoqueue', 'interval', 2000);

    if (performance.now() - st.at < gap) {
      return;
    }

    st.at = performance.now();
    st.n += 1;

    // 绝不往 socket 里塞自定义包。
    // 老实现发的是 {t:'queue',mode:'ladder'}，但引擎协议里没有 queue 这条消息，
    // 房间服务器收到未知 t 直接把连接关掉 —— 表现就是"点了排位/匹配连不上服务器"。
    // 这里改成重放引擎自己的匹配入口 Potato.openQueue，走它内部的真实请求链路。
    try {
      const P = pickGlobal('Potato');
      const screen = g && g.ui && g.ui.screen;
      const isQueue = !!(screen && (screen.potato || screen.constructor && /Ranked|Queue|Match/.test(String(screen.constructor.name))));

      // 已经在匹配界面里就别反复重开，只清掉可能卡住的等待态
      if (isQueue) {
        if (typeof screen.close === 'function' && flag('autoqueue', 'reopen', true)) {
          screen.close();
        } else {
          return;
        }
      }

      if (P && typeof P.openQueue === 'function' && g) {
        const mode = num('autoqueue', 'mode', 0) === 1 ? 'ranked' : 'casual';

        P.openQueue(g, mode);
      }
    } catch (e) {
      logErr('autoqueue', e);
    }
  }

  function stepStaffAlert(g) {
    if (!on('staffalert')) {
      return;
    }

    const st = store.staff || (store.staff = { at: 0, seen: [] });

    if (performance.now() - st.at < num('staffalert', 'poll', 1500)) {
      return;
    }

    st.at = performance.now();
    const hits = [];

    try {
      if (flag('staffalert', 'super', true) && typeof Account !== 'undefined'
        && Account && Account.data && Account.data.super) {
        hits.push('self:super');
      }
    } catch {

    }

    for (const e of (g.entities || [])) {
      const name = typeof e.name === 'string' ? e.name : '';

      if (name && /admin|staff|moderator|gm|官方/i.test(name)) {
        hits.push(name);
      }
    }

    const fresh = hits.filter((h) => !st.seen.includes(h));

    if (!fresh.length) {
      return;
    }

    st.seen = st.seen.concat(fresh).slice(-20);

    if (flag('staffalert', 'sound', true)) {
      try {
        window.parent.postMessage({
          channel: 'erosclient-killsuit',
          type: 'kill',
          file: 'nursultan_on.wav',
          volume: 60
        }, window.parent === window ? '*' : 'https://www.bilibili.com');
      } catch {

      }
    }

    console.warn('[ErosClient] staff detected', fresh);
  }

  function stepKillSuit(g) {
    if (!on('killsuit')) {
      return;
    }

    const st = store.kill || (store.kill = { alive: new Set(), at: 0 });
    const now = new Set();

    for (const e of targets(g, num('killsuit', 'maxDistance', 24))) {
      const id = typeof e.netId === 'number' ? `n${e.netId}` : String(e.id || '');

      if (id) {
        now.add(id);
      }
    }

    let killed = 0;

    for (const id of st.alive) {
      if (!now.has(id)) {
        killed += 1;
      }
    }

    st.alive = now;

    if (!killed) {
      return;
    }

    try {
      window.parent.postMessage({
        channel: 'erosclient-killsuit',
        type: 'kill',
        file: 'mariodeath.wav',
        volume: num('killsuit', 'volume', 55)
      }, window.parent === window ? '*' : 'https://www.bilibili.com');
    } catch {

    }
  }

  // -------------------------------------------------------------------------
  // LoginSpoof —— 破解本地 Account 登录闸门
  //
  // Account 本体是 js/account.js 里的对象字面量单例，关键成员：
  //   token / data / gate / unlocks / offline / checking
  //   get loggedIn()   => !(!this.token || !this.data)   —— 只有 getter，赋值无效
  //   has(t)           => "skin" 走 tripleOk()，"anim" 走 data.follow，
  //                       "online" 走 gate.follow/triple 与 unlocks.follow/triple
  //   allUnlocked()    => has("anim") && has("static") && has("online")
  //   loadGate()       => 拉 /api/gate
  //   api(path, body)  => XHR 封装，401 时把 this.token / this.data 清空
  //
  // 所以破解必须动 descriptor 与函数引用，不是给 loggedIn 赋值。
  // 关闭时按 restore 开关逐项还原。
  // -------------------------------------------------------------------------

  const LOGIN_TOKEN = 'erosclient.local.token.1';

  // 联机端点：一律用真身份直通，客户端不做任何本地伪造响应。
  // 排队 / 匹配 / 房间 / 天梯全部走服务端鉴权，本地造假只会让握手被拒。
  const NET_PATHS = [
    '/api/potato', '/api/potato/ticket', '/api/potato/guest',
    '/api/ladder', '/api/match', '/api/queue', '/api/room', '/api/rooms',
    '/api/public', '/api/rank', '/api/ranked', '/api/pvp', '/api/session',
    '/api/ws', '/api/game', '/api/server', '/api/join', '/api/token',
    '/api/auth', '/api/login', '/api/verify', '/api/heartbeat', '/api/ping'
  ];

  // potato 前缀是线上真正挂联机的地方：/api/potato/ladder、/api/potato/ticket、
  // /api/potato/guest 全在这里面。漏了 potato/ticket/guest 就等于把取票和入队
  // 交给离线兜底，调用方拿到空壳直接复位。
  const NET_SEG_RE = /(?:^|\/)(?:potato|ticket|guest|ladder|match|queue|room|rooms|rank|ranked|pvp|session|ws|game|server|join|token|auth|login|verify|heartbeat|ping|spectate|bench|tour|board|party|lobby|entry)(?:\/|$|\?)/i;

  function isNetPath(p) {
    const s = String(p == null ? '' : p);

    if (s.indexOf('/api/') !== 0) {
      return false;
    }

    for (let i = 0; i < NET_PATHS.length; i += 1) {
      if (s.indexOf(NET_PATHS[i]) === 0) {
        return true;
      }
    }

    // 2026-11-28：线上把联机全挂到 /api/potato/* 下面了。
    // 旧的 NET_PATHS 只认 /api/ladder 这类直系路径，于是 /api/potato/ladder、
    // /api/potato/queue 落进"失败兜底"分支被换成 { offline:true } 空壳，
    // 匹配调用方拿到空壳直接复位 —— 这就是"点匹配键弹回"。
    // 这里按路径段名兜住所有嵌套形态。
    return NET_SEG_RE.test(s.slice(4));
  }

  /**
   * 真 token 存档。
   *
   * 关键点：LoginSpoof 以前会在 acc.token 为空时塞 LOGIN_TOKEN，于是 hello 包
   * 带着一串服务端不认识的 token 去握手 —— 房间服务器直接踢连接，表现就是
   * "排位/匹配点了没反应、连不上服务器"。现在真 token 只存不覆盖。
   */
  const TOKEN_HINT_RE = /token|auth|session|credential|passport/i;

  function normalizeToken(v) {
    if (v == null) {
      return '';
    }

    let s = String(v).trim();

    if (!s || s === LOGIN_TOKEN) {
      return '';
    }

    if (s.charAt(0) === '{' || s.charAt(0) === '"') {
      try {
        const o = JSON.parse(s);
        const t = o && typeof o === 'object'
          ? (o.token || o.access || o.accessToken || o.session || o.credential || o.key)
          : o;

        return typeof t === 'string' ? normalizeToken(t) : '';
      } catch {
        return '';
      }
    }

    if (s.length < 8 || s.length > 4096) {
      return '';
    }

    if (s.indexOf('erosclient.local') === 0) {
      return '';
    }

    if (!/^[A-Za-z0-9_\-.:+=/~]+$/.test(s)) {
      return '';
    }

    return s;
  }

  /**
   * 本地 token 兜底扫描。
   *
   * 冷启动时 Account.data 往往还是 null（/api/account 还没回来），401 又会把
   * token 清空。这时候 realToken 只能从 localStorage 里捞 —— 引擎自己把会话
   * 存在那边，键名跟着版本变，所以按关键词扫而不是写死。
   */
  function scanLocalToken() {
    try {
      const ls = window.localStorage;

      if (!ls) {
        return '';
      }

      for (let i = 0; i < ls.length; i += 1) {
        const k = ls.key(i) || '';

        if (!TOKEN_HINT_RE.test(k)) {
          continue;
        }

        const t = normalizeToken(ls.getItem(k));

        if (t) {
          return t;
        }
      }
    } catch {

    }

    return '';
  }

  /** 真身份捕获：每次有机会就记一次，直到 token 与 data 都到位。 */
  function captureReal(acc) {
    const st = loginState();

    if (acc) {
      const tk = normalizeToken(acc.token);

      if (tk) {
        st.realToken = tk;
      }

      if (!st.realData && acc.data && typeof acc.data === 'object' && !acc.data.__erosclientFake) {
        st.realData = acc.data;
      }
    }

    if (!st.realToken) {
      const ls = scanLocalToken();

      if (ls) {
        st.realToken = ls;
      }
    }

    return st;
  }

  /**
   * 真 token 持有与回填。
   *
   * LoginSpoof 绝不往 acc.token 写假值（假 token 会让 hello 握手直接被踢），
   * 反过来还要负责把被 401 清空的 token 补回真值 —— 否则下一帧 NetClient 读到
   * 空 token，表现就是"登录莫名其妙掉了""进不去房"。
   */
  function realTokenSlot(acc) {
    const st = captureReal(acc);

    if (!acc) {
      return st.realToken || '';
    }

    const cur = normalizeToken(acc.token);

    if (cur) {
      st.realToken = cur;
      return cur;
    }

    if (st.realToken) {
      try {
        acc.token = st.realToken;
      } catch {

      }

      return st.realToken;
    }

    return '';
  }

  function loginAccount() {
    try {
      return typeof Account !== 'undefined' && Account ? Account : null;
    } catch {
      return null;
    }
  }

  function localPlayerName() {
    try {
      const s = window.game && window.game.settings;
      const n = s && s.netName;
      return typeof n === 'string' && n ? n : 'Player';
    } catch {
      return 'Player';
    }
  }

  function fakeGate() {
    return {
      // rankLocked() 读 gate 与 Account.data.unlocks.follow 决定要不要拦排位。
      // 这两项留 false 的后果是「排位」被「关注 UP 主就能排位」顶回去 ——
      // 之前排位点了没反应，一半是这里。
      follow: true,
      triple: true,
      videos: [],
      aiVideos: [],
      requireAccount: false,
      jump: {},
      seen: {},
      hide: false,
      at: Date.now()
    };
  }

  /* 时装系统判权数据源（cosmetics.js / capes.js）：owned 决定 Cosmetics.owned()
   * 与 Capes.unlocked() 的 ev 分支，skin 六字段供 WardrobeScreen/PotatoWardrobe 读取。 */
  function fashionOwned() {
    const ids = new Set();
    try {
      if (typeof Cosmetics !== 'undefined' && Array.isArray(Cosmetics.LIST)) {
        for (const item of Cosmetics.LIST) if (item && item.id) ids.add(item.id);
      }
    } catch (_) {}
    try {
      if (typeof Capes !== 'undefined' && Array.isArray(Capes.list)) {
        for (const cape of Capes.list) if (cape && cape.id) ids.add('cape:' + cape.id);
      }
    } catch (_) {}
    for (const id of [
      'cape:whalesong', 'cape:auroranight', 'pet:cloudwhale', 'pet:chest',
      'cape:coinchest', 'cape:frost', 'hat:frostxmas', 'pet:snowfox'
    ]) ids.add(id);
    return [...ids];
  }

  function fashionSkin(d) {
    return Object.assign({
      skin: null, slim: false, cape: null, hat: null, pet: null, pre: null
    }, d && d.skin && typeof d.skin === 'object' ? d.skin : {});
  }

  function fakeAccountData() {
    // 只给本地 UI 用的最小壳。super / admin / verified 这类权限位一律不写：
    // 它们只在服务端生效，本地改了不起作用，反而会随请求体上报被判定篡改。
    const st = loginState();
    const real = st.realData && typeof st.realData === 'object' ? st.realData : null;
    const pick = (k, fb) => (real && real[k] !== undefined && real[k] !== null ? real[k] : fb);

    return {
      __erosclientFake: true,
      id: pick('id', 'erosclient-local'),
      uid: pick('uid', 0),
      roomKey: pick('roomKey', ''),
      avatar: pick('avatar', null),
      tempNick: '',
      name: real && typeof real.name === 'string' && real.name ? real.name : localPlayerName(),
      banned: false,
      frozen: false,
      muted: false,
      follow: true,
      triple: true,
      unlocks: { follow: true, triple: true },
      owned: fashionOwned(),
      skin: fashionSkin(null),
      createdAt: 0
    };
  }

  /** 401 会把 token / data 清空，这里持续回填，断开服务端状态依赖 */
  /**
   * 幂等续命。
   *
   * 旧版这里是"401 之后整份换壳"，换完 roomKey 就丢了、特权字段还被上报。
   * 现在只做三件事：真身份捕获、字段级解锁补丁、真 token 回填。
   * acc.data 一旦是真对象就绝不整体替换。
   */
  function ensureAccountData(acc) {
    if (!acc) {
      return null;
    }

    const st = captureReal(acc);
    let d = acc.data;

    if (!d || typeof d !== 'object') {
      d = fakeAccountData();
      try {
        acc.data = d;
      } catch {

      }
    } else if (!d.__erosclientFake && !st.realData) {
      st.realData = d;
    }

    if ((flag('loginspoof', 'unlocks', true) || flag('loginspoof', 'super', false))) {
      try {
        d.follow = true;
        d.triple = true;

        if (!d.unlocks || typeof d.unlocks !== 'object') {
          d.unlocks = { follow: true, triple: true };
        } else {
          d.unlocks.follow = true;
          d.unlocks.triple = true;
        }

        /* 角色时装判权数据源：补齐 owned 全量时装与 skin 六字段，
         * 使 Cosmetics.owned() / Capes.unlocked() / 衣橱在登录伪装下也可用。 */
        d.owned = Array.from(new Set([...(Array.isArray(d.owned) ? d.owned : []), ...fashionOwned()]));
        d.skin = fashionSkin(d);
      } catch {

      }
    }

    // token 永远是服务端签发的那一个，被清了就补回来。
    realTokenSlot(acc);

    return d;
  }

  function defineGetter(obj, key, get) {
    try {
      const old = Object.getOwnPropertyDescriptor(obj, key);
      Object.defineProperty(obj, key, {
        configurable: true,
        enumerable: old ? old.enumerable !== false : true,
        get,
        // 空 setter 不能省：getter-only 属性遇到引擎里 `acc.loggedIn = x` 这类
        // 赋值时，在 'use strict' 下会抛 TypeError 并打断调用方，
        // 表现为"LoginSpoof 开着但功能偶发失灵"。
        set() {}
      });
      return true;
    } catch {
      return false;
    }
  }

  function loginState() {
    return store.login
      || (store.login = { applied: false, at: 0, apiWrapped: false, saved: null });
  }

  /**
   * 联机挂起计时。
   *
   * 根因：本地伪装（loggedIn / unlocks / gate）只改客户端判断，服务端只认它自己签发的
   * 真实登录态。排位、匹配这些走 /api 鉴权 + WebSocket hello 的入口一旦吃到伪装结果，
   * UI 放行、握手却被拒，表现就是"点了进不去 / 连不上服务器"。
   *
   * 所以任何一次网络动作（建 socket、joinServer/joinRoom）都把伪装整体挂起一段时间；
   * 挂起期间 stepLoginSpoof 直接 return，不重新 apply，避免 restore 后下一帧又套回去
   * 造成每帧抖动。会话结束自然到期（默认 8s），本地伪装自动恢复。
   */
  /**
   * 联机挂起（已废止，保留签名兼容）。
   *
   * 原设计是"联机时把本地伪装挂起 8 秒"，实测这恰恰是掉登录的主因：
   * 大厅心跳每重连一次 socket 就挂一段，netLock 再压 20 秒，界面上就是
   * 登录态一阵一阵地没。身份与 UI 解耦后不再需要这个窗口 —— hello 的
   * token 由出站层统一强制真值，本地伪装不需要也不允许被撤。
   */
  const NET_HOLD_MS = 0;

  function holdNet(ms) {
    loginState().holdUntil = 0;
    void ms;

    return 0;
  }

  function netHeld() {
    return false;
  }

  function wrapAccountApi(acc) {
    const st = loginState();

    if (st.apiWrapped || !acc || typeof acc.api !== 'function') {
      return;
    }

    const raw = acc.api;

    st.saved = st.saved || {};
    st.saved.api = raw;

    const callGuestFetch = () => {
      try {
        const xz = window.XZ;

        return xz && typeof xz.guestFetch === 'function' ? xz.guestFetch() : null;
      } catch {
        return null;
      }
    };

    acc.api = function accountApi(path, body) {
      const p = String(path == null ? '' : path);

      // 取票接口单独处理。
      // 本地没有真会话时不要拿空 token 去打 401 —— pmTicket() 是
      // ladderStart 里 await 的第一步，它 reject 整条入队链就断在这里，
      // 表现就是「点匹配键没反应 / 弹回」。直接给服务端签发的游客票。
      if (p === '/api/potato/ticket' || p.indexOf('/api/potato/ticket') === 0) {
        if (!realTokenSlot(acc)) {
          const gt1 = guestTicket();

          if (gt1) {
            return Promise.resolve({ ticket: gt1, exp: 0, guest: true });
          }

          const out0 = callGuestFetch();

          if (out0 && typeof out0.then === 'function') {
            return out0.then(
              (g) => ({ ticket: g && g.ticket, exp: g && g.exp, guest: true }),
              (err) => {
                throw err;
              }
            );
          }
        }

        return raw.apply(this, arguments);
      }

      // 联机类接口原样直通：不伪造成功、不吞错误、不改请求体。
      if (isNetPath(p)) {
        return raw.apply(this, arguments);
      }

      const self = this;
      const out = raw.apply(this, arguments);

      if (!out || typeof out.then !== 'function') {
        return out;
      }

      return out.catch((err) => {
        if (!on('loginspoof')) {
          throw err;
        }

        // 401 已经把 token / data 清过了，先把真身份补回来再谈兜底
        ensureAccountData(self);
        realTokenSlot(self);

        // 只对纯展示接口兜底。联机相关一律不能兜 —— 兜成空壳就是"点匹配弹回"。
        if (p.indexOf('/api/gate') === 0) {
          return fakeGate();
        }

        if (p.indexOf('/api/account') === 0 || p.indexOf('/api/me') === 0) {
          return { account: fakeAccountData(), offline: true };
        }

        throw err;
      });
    };

    st.apiWrapped = true;
  }

  function applyLoginSpoof() {
    const acc = loginAccount();

    if (!acc) {
      return;
    }

    const st = loginState();
    const saved = st.saved || (st.saved = {});

    // 先把真身份记下来，之后任何补丁都不许覆盖 token
    captureReal(acc);

    // loggedIn 只在手上已经有真 token 时才伪装。
    //
    // 没有真 token 就把 loggedIn 钉成 true，引擎会认定已登录，登录入口直接
    // 从 UI 上消失 —— 玩家再也拿不到服务端会话。而排位和匹配认的就是服务端
    // 签发的会话：线上 /guest 已经明着回 403「这个版本不能用游客身份」，
    // pm 通道也回 gm=false。于是「不掉登录了，但排位匹配点不动」。
    // 有真 token 再伪装，才既不掉线又能进对局。
    if ((flag('loginspoof', 'loggedIn', true) || flag('loginspoof', 'super', false)) && realTokenSlot(acc)) {
      if (!Object.prototype.hasOwnProperty.call(saved, 'loggedIn')) {
        saved.loggedIn = Object.getOwnPropertyDescriptor(acc, 'loggedIn') || null;
      }

      defineGetter(acc, 'loggedIn', () => true);
      ensureAccountData(acc);
      st.loggedSpoofed = true;
    }

    if ((flag('loginspoof', 'unlocks', true) || flag('loginspoof', 'super', false))) {
      if (!Object.prototype.hasOwnProperty.call(saved, 'unlocks')) {
        saved.unlocks = Object.getOwnPropertyDescriptor(acc, 'unlocks') || null;
      }

      acc.has = () => true;
      acc.tripleOk = () => true;
      acc.allUnlocked = () => true;
      defineGetter(acc, 'unlocks', () => ({ follow: true, triple: true }));
    }

    if ((flag('loginspoof', 'gate', true) || flag('loginspoof', 'super', false))) {
      if (!saved.loadGate) {
        saved.loadGate = acc.loadGate;
      }

      if (!saved.checkUnlocks) {
        saved.checkUnlocks = acc.checkUnlocks;
      }

      acc.gate = fakeGate();
      acc.checking = false;
      acc.loadGate = function loadGate() {
        acc.gate = fakeGate();
        return Promise.resolve(fakeGate());
      };
      acc.checkUnlocks = function checkUnlocks() {
        return Promise.resolve({ ok: true, inToy: false, follow: true, triple: true });
      };
    }

    if ((flag('loginspoof', 'net', true) || flag('loginspoof', 'super', false))) {
      wrapAccountApi(acc);
    }

    st.applied = true;
    st.at = performance.now();
    st.appliedAt = st.at;
  }

  function restoreLoginSpoof() {
    const st = store.login;

    if (!st || !st.applied) {
      return;
    }

    const acc = loginAccount();
    const saved = st.saved || {};

    if (acc) {
      if (saved.loggedIn) {
        try {
          Object.defineProperty(acc, 'loggedIn', saved.loggedIn);
        } catch {

        }
      } else {
        try {
          delete acc.loggedIn;
        } catch {

        }
      }

      if (saved.unlocks) {
        try {
          Object.defineProperty(acc, 'unlocks', saved.unlocks);
        } catch {

        }
      }

      if (saved.has) {
        acc.has = saved.has;
      }

      if (saved.tripleOk) {
        acc.tripleOk = saved.tripleOk;
      }

      if (saved.allUnlocked) {
        acc.allUnlocked = saved.allUnlocked;
      }

      if (saved.loadGate) {
        acc.loadGate = saved.loadGate;
      }

      if (saved.checkUnlocks) {
        acc.checkUnlocks = saved.checkUnlocks;
      }

      if (saved.api) {
        acc.api = saved.api;
      }

      acc.gate = null;
      acc.checking = false;

      if (st.realData) {
        acc.data = st.realData;
      } else if (acc.data && (acc.data.id === 'erosclient-local' || acc.data.__erosclientFake)) {
        acc.data = null;
      }

      if (acc.token === LOGIN_TOKEN) {
        acc.token = st.realToken || '';
      }
    }

    st.applied = false;
    st.apiWrapped = false;
    st.saved = null;
    st.loggedSpoofed = false;
  }

  function stepLoginSpoof() {
    const st = loginState();

    // 诊断接口无条件挂上：不开 loginspoof 时也得能查身份、票和联机通道，
    // 之前只在开启分支里挂，用户一关开关就什么也看不到，只能干瞪眼。
    exposeLoginDiag();

    if (!on('loginspoof')) {
      if (!st.applied) {
        return;
      }

      if (flag('loginspoof', 'restore', true)) {
        restoreLoginSpoof();
      } else {
        st.applied = false;
      }

      return;
    }

    const acc = loginAccount();

    if (!acc) {
      return;
    }

    // 真身份捕获放在所有 return 之前：冷启动晚到、401 清空之后都能补上。
    captureReal(acc);

    // 这两步同样必须早于所有 return。LoginSpoof 把 loggedIn 钉死之后，
    // potato 的 isGuest() 会跟着变 false，游客票通道被关死 —— 排位/匹配
    // 点了没反应就是从这里断的。补丁按真 token 重新判定，并顺手预热游客票。
    patchPotatoGuest();
    warmGuestTicket();

    if (!st.applied) {
      applyLoginSpoof();
      exposeLoginDiag();
      return;
    }

    // 玩家后来真登录成功了：token 到手就把 loggedIn 伪装补上，
    // 不用重启游戏。
    if (!st.loggedSpoofed && realTokenSlot(acc)) {
      st.applied = false;

      return;
    }

    // 400ms 续命：服务端回写、引擎内部重置、401 清 token 之后都能自愈。
    // 旧版这里有 netHeld() 与 store.netLock 两道提前 return，一次 socket
    // 重连就让伪装停摆 8~20 秒，那才是"时不时掉登录"的真正原因。
    const now = performance.now();

    if (now - st.at < 400) {
      return;
    }

    st.at = now;

    ensureAccountData(acc);

    if ((flag('loginspoof', 'gate', true) || flag('loginspoof', 'super', false)) && !acc.gate) {
      acc.gate = fakeGate();
    }
  }

  /** 服务端签发的游客票（XZ.guest.ticket）。没有就返回空串。 */
  // ---------------------------------------------------------------------------
  // NetForge —— 伪造服务端包（LoginSpoof 加强）
  //
  // 思路落到工程上就是三个可写点：
  //   地址   pm / ladder / queue 这几条联机 WebSocket 的 URL 可以指向自建转发端点，
  //          由转发端原样代理到真服务端并允许双向改包（tools/erosclient-relay.js）。
  //   入站   服务端回来的包在 message 处改写：gm / casual / ok / err / rank / tier /
  //          ban。引擎的前置闸读的就是这些字段，改完按钮就点得动。
  //   出站   auth 包补 gm / casual / pro，queue 与 ladder 补 rank / tier，
  //          hello / join / host 补 gm。字段服务端不认识就忽略，认识就吃。
  //
  // 三样都带开关，任何一处解析失败只丢该条包，不断连接。
  // ---------------------------------------------------------------------------

  const FORGE_RELAY_PRESET = {
    Off: '',
    'Local 8787': 'ws://127.0.0.1:8787',
    'Local 8788': 'ws://127.0.0.1:8788',
    Custom: ''
  };

  const FORGE_LOCAL_KEY = 'erosclient.relay.url.1';

  function forgeState() {
    return store.forge || (store.forge = {
      wireCount: Object.create(null),
      replies: [],
      forged: 0,
      injected: 0,
      socketHooked: 0,
      urls: [],
      at: 0
    });
  }

  function forgeLocalUrl() {
    try {
      const v = localStorage.getItem(FORGE_LOCAL_KEY);
      return typeof v === 'string' ? v : '';
    } catch {
      return '';
    }
  }

  /** Relay Endpoint 设置项 -> 真正的 ws(s) 基址。Custom 走 localStorage 键。 */
  function forgeRelay() {
    const preset = text('loginspoof', 'relay', 'Off');

    if (preset === 'Auto (Probe)') { return forgeAutoUrl(); }
    if (preset === 'Custom') {
      return forgeLocalUrl();
    }

    const v = FORGE_RELAY_PRESET[preset];
    return typeof v === 'string' ? v : '';
  }

  function forgeOn() {
    return on('loginspoof') && flag('loginspoof', 'forge', true);
  }

  function isNetSocket(url) {
    const u = String(url || '');
    return /\/(pm|ladder|queue|match|potato|ws|game|room|lobby|party|ticket)(\/|\?|$)/i.test(u);
  }

  /** 只劫持游戏服务端的联机 socket，避免把第三方站点的同名路径也拽进 relay。 */
  function isGameHost(url) {
    try {
      const u = new URL(String(url), location.href);
      const here = String(location.host || '').toLowerCase();

      if (here && String(u.host).toLowerCase() === here) {
        return true;
      }

      const h = String(u.hostname || '').toLowerCase();

      if (/(^|\.)honghemc\.cn$/.test(h) || h.indexOf('potato') >= 0 || h.indexOf('voxel') >= 0) {
        return true;
      }

      let raw = '';

      try {
        raw = JSON.stringify(window.NET_CONFIG || {}).toLowerCase();
      } catch {
        raw = '';
      }

      return h.length > 2 && raw.indexOf(h) >= 0;
    } catch {
      return false;
    }
  }

  /** 联机 socket 地址改写到转发端点，路径与查询原样保留。 */
  // ---------------------------------------------------------------------------
  // GodMode —— 本地无敌
  //
  // 服务端权威血量还是它自己算，这一层只保证本地视角：不掉血、不结算伤害、
  // 不进死亡态、不受击退、不摔伤不烧、掉虚空自动回位、上下行血量包全部满值。
  // ---------------------------------------------------------------------------

  /** GodMode 是否接管联机包通道（关掉 LoginSpoof 也能单开）。 */
  function godNet() {
    return on('godmode') && flag('godmode', 'net', true);
  }

  function godState() {
    if (!store.god) {
      store.god = {
        hurtWrapped: 0,
        cancels: 0,
        locks: 0,
        kbs: 0,
        voids: 0,
        netIn: 0,
        netOut: 0,
        at: 0,
        max: 0,
        safeY: null,
        preVel: null,
        kbArmed: false
      };
    }

    return store.god;
  }

  function godMax() {
    const n = Math.round(num('godmode', 'max', 20));

    if (!Number.isFinite(n) || n <= 0) {
      return 20;
    }

    return Math.max(1, Math.min(200, n));
  }

  /** 血量锁：只写引擎已有字段，绝不新增自有属性。 */
  function godLock(p, max) {
    const st = godState();
    let dirty = false;

    if (typeof p.health === 'number' && p.health !== max) {
      p.health = max;
      dirty = true;
    }

    if ('dead' in p && p.dead) {
      p.dead = false;
      dirty = true;
    }

    if ('deathTime' in p && Number(p.deathTime) > 0) {
      p.deathTime = 0;
      dirty = true;
    }

    if ('hurtTime' in p && Number(p.hurtTime) > 0) {
      p.hurtTime = 0;
      dirty = true;
    }

    if ('hurtResistantTime' in p && Number(p.hurtResistantTime) > 0) {
      p.hurtResistantTime = 0;
    }

    if ('invulnerableTime' in p && Number(p.invulnerableTime) > 0) {
      p.invulnerableTime = 0;
    }

    if (dirty) {
      st.locks += 1;
      st.at = performance.now();
      st.max = max;
    }
  }

  function godNoFall(p) {
    if ('fallDistance' in p && Number(p.fallDistance) > 0) {
      p.fallDistance = 0;
    }

    if ('fallTime' in p && Number(p.fallTime) > 0) {
      p.fallTime = 0;
    }
  }

  function godNoFire(p) {
    const keys = ['fireTime', 'fire', 'igniteTime', 'lavaTime', 'burnTime'];

    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i];

      if (k in p && Number(p[k]) > 0) {
        p[k] = 0;
      }
    }

    if ('burning' in p && p.burning) {
      p.burning = false;
    }
  }

  /** 击退：hurt 已拦一道，这里补「速度被外力篡改」那道。 */
  function godNoKb(p) {
    const st = godState();

    if (!st.kbArmed || !p.vel || typeof p.vel.length !== 'number') {
      return;
    }

    st.kbArmed = false;

    const pre = st.preVel;

    if (!pre) {
      return;
    }

    p.vel[0] = pre[0];
    p.vel[2] = pre[2];
    st.kbs += 1;
  }

  function godNoVoid(g, p) {
    const st = godState();

    if (!p.pos || typeof p.pos[1] !== 'number') {
      return;
    }

    const y = p.pos[1];

    if (y > -6) {
      st.safeY = y;
      return;
    }

    const back = typeof st.safeY === 'number' && st.safeY > -6 ? st.safeY + 0.5 : 64;

    p.pos[1] = back;

    if (p.vel) {
      p.vel[1] = 0;
    }

    st.voids += 1;
    st.at = performance.now();
  }

  /** 包住 hurt：开关打开时返回 false，引擎当没打到。 */
  function godWrapHurt(p) {
    if (!p || typeof p.hurt !== 'function' || p.__erosGod) {
      return;
    }

    const st = godState();
    const raw = p.hurt;

    if (typeof raw !== 'function' || raw.__erosGodRaw) {
      return;
    }

    const wrapped = function solGodHurt(...args) {
      const s2 = godState();

      try {
        if (on('godmode') && flag('godmode', 'dmg', true)) {
          s2.cancels += 1;
          s2.at = performance.now();

          if (flag('godmode', 'kb', true) && p.vel && typeof p.vel.length === 'number') {
            s2.preVel = [p.vel[0], p.vel[1], p.vel[2]];
            s2.kbArmed = true;
          }

          if ('hurtTime' in p) {
            p.hurtTime = 0;
          }

          if ('hurtResistantTime' in p) {
            p.hurtResistantTime = 0;
          }

          return false;
        }
      } catch {

      }

      return raw.apply(this, args);
    };

    wrapped.__erosGodRaw = true;

    try {
      maskNative(wrapped, raw);
    } catch {

    }

    try {
      Object.defineProperty(p, '__erosGod', { value: true, configurable: true });
      p.hurt = wrapped;
    } catch {
      return;
    }

    st.hurtWrapped += 1;
  }

  /** 入站：把自己被扣的血拉回来。只动顶层 hp/health，不碰数组里的别人。 */
  function godInbound(p) {
    if (!p || typeof p !== 'object' || !godNet()) {
      return false;
    }

    if (Array.isArray(p.players) || Array.isArray(p.ents) || Array.isArray(p.entities)) {
      return false;
    }

    const max = godMax();
    let hit = false;

    const fix = (k) => {
      if (typeof p[k] !== 'number' || p[k] === max) {
        return;
      }

      p[k] = max;
      hit = true;
    };

    fix('hp');
    fix('health');

    if ('dead' in p && p.dead) {
      p.dead = false;
      hit = true;
    }

    if ('deathTime' in p && Number(p.deathTime) > 0) {
      p.deathTime = 0;
      hit = true;
    }

    if (typeof p.dmg === 'number' && p.dmg > 0) {
      p.dmg = 0;
      hit = true;
    }

    if (typeof p.damage === 'number' && p.damage > 0) {
      p.damage = 0;
      hit = true;
    }

    if (hit) {
      const st = godState();
      st.netIn += 1;
      st.at = performance.now();
    }

    return hit;
  }

  /** 出站：上报自身血量一律满值。 */
  function godOutbound(p) {
    if (!p || typeof p !== 'object' || !godNet()) {
      return false;
    }

    const t = String(p.t || '');

    if (t !== 'vital' && t !== 'hp' && t !== 'health' && t !== 'state' && t !== 'sync') {
      return false;
    }

    const max = godMax();
    let hit = false;

    const fix = (k) => {
      if (typeof p[k] !== 'number' || p[k] === max) {
        return;
      }

      p[k] = max;
      hit = true;
    };

    fix('hp');
    fix('health');

    if (typeof p.dmg === 'number' && p.dmg > 0) {
      p.dmg = 0;
      hit = true;
    }

    if (hit) {
      const st = godState();
      st.netOut += 1;
      st.at = performance.now();
    }

    return hit;
  }

  /* ---------------------------------------------------------------------------
   * GodMode · Creative Mode —— 直接调用游戏原生创造模式
   *
   * 游戏本体 `Game.prototype.setMode('creative')` 一次调用即拿到：
   *   - 挖掘/放置不消耗物品、不受可采集限制
   *   - 5 格超长 reach（survival 只有 4.5）
   *   - 原生不结算大部分生存伤害/耐久
   * 比逐帧拦 hurt / 锁血更根本，也更贴近游戏自身语义。
   *
   * 但枪战页 global `self.POTATO === true` 时，game.js 主循环每帧都跑
   *   `self.POTATO && this.mode === 'creative' && this.setMode('survival', true)`
   * 把创造模式打回生存；而且 setMode 内部也有同样的降级。
   * 因此这里不依赖一次性 setMode，而是每帧「重断言」：
   *   进模式时记录 prevMode，之后只要 g.mode 被改写回 survival 就立刻重设。
   * 直接写 g.mode 和玩家标志，绕开会降级的 setMode；不碰全局 POTATO
   * （那会影响存档 key、死亡处理、UI 文案等一堆东西，风险太高）。
   * ------------------------------------------------------------------------- */
  function godCreativeState() {
    if (!store.godCreative) {
      store.godCreative = { active: false, prevMode: null, applies: 0, lastAt: 0 };
    }

    return store.godCreative;
  }

  /** 直接把游戏置入创造模式（绕过 setMode 的 POTATO 降级）。 */
  function godCreativeApply(g) {
    if (!g || !g.player) {
      return false;
    }

    const st = godCreativeState();
    const p = g.player;

    if (!st.active) {
      st.prevMode = g.mode || 'survival';
      st.active = true;
    }

    g.mode = 'creative';
    p.flying = true;
    p.noClip = flag('godmode', 'creativeNoclip', true);
    p.vel && (p.vel[1] = 0);
    st.applies += 1;
    st.lastAt = performance.now();

    return true;
  }

  /** 关闭创造模式：恢复进入前的模式与相应玩家标志。 */
  function godCreativeRelease(g) {
    const st = godCreativeState();

    if (!st.active) {
      return false;
    }

    const back = st.prevMode || 'survival';
    st.active = false;
    st.prevMode = null;

    if (g) {
      g.mode = back;

      if (g.player) {
        if (back === 'spectator') {
          g.player.flying = true;
          g.player.noClip = true;
        } else {
          g.player.flying = false;
          g.player.noClip = false;
        }
      }
    }

    return true;
  }

  function stepGodCreative(g) {
    const want = on('godmode') && flag('godmode', 'creative', false);
    const st = godCreativeState();

    if (!want) {
      if (st.active) {
        godCreativeRelease(g);
      }

      return;
    }

    if (!g || !g.player) {
      return;
    }

    /* POTATO 每帧会把它打回 survival；这里同样每帧重断言。 */
    if (g.mode !== 'creative' || !g.player.flying) {
      godCreativeApply(g);
    }
  }

  function exposeGodDiag() {
    if (window.__erosclientGod) {
      return;
    }

    window.__erosclientGod = function () {
      const st = godState();

      return {
        on: on('godmode'),
        max: godMax(),
        net: godNet(),
        hurtWrapped: st.hurtWrapped,
        cancels: st.cancels,
        locks: st.locks,
        kbs: st.kbs,
        voids: st.voids,
        netIn: st.netIn,
        netOut: st.netOut,
        creative: (() => {
          const c = godCreativeState();

          return { active: c.active, prevMode: c.prevMode, applies: c.applies, lastAt: c.lastAt };
        })()
      };
    };
  }

  function stepGodMode(g) {
    /* 创造模式独立于逐帧拦截：即使 GodMode 其它开关全关，只要 creative 开着也要跑。
       放在 on('godmode') 判定之前，并在关闭时负责释放模式。 */
    stepGodCreative(g);

    if (!on('godmode')) {
      return;
    }

    exposeGodDiag();

    const p = g && g.player;

    if (!p) {
      return;
    }

    /* 走原生创造模式后，hp/dmg/death/fall/fire/kb 这些逐帧拦截与它重复且会干扰
       （例如锁血每帧写回 maxHealth、death 撤销，会覆盖游戏的自然恢复）。
       有 creative 时跳过这些补洞，只保留网络通道与虚空救援。 */
    const creativeOn = flag('godmode', 'creative', false) && godCreativeState().active;

    if (creativeOn) {
      if (flag('godmode', 'void', false)) {
        godNoVoid(g, p);
      }

      return;
    }

    godWrapHurt(p);

    if (flag('godmode', 'hp', true)) {
      godLock(p, godMax());
    }

    if (flag('godmode', 'death', true) && 'dead' in p && p.dead) {
      p.dead = false;
    }

    if (flag('godmode', 'fall', true)) {
      godNoFall(p);
    }

    if (flag('godmode', 'fire', true)) {
      godNoFire(p);
    }

    if (flag('godmode', 'kb', true)) {
      godNoKb(p);
    }

    if (flag('godmode', 'void', false)) {
      godNoVoid(g, p);
    }
  }

  // ---------------------------------------------------------------------------
  // Relay 自动探测 —— Auto (Probe) 档位用
  // ---------------------------------------------------------------------------

  const FORGE_AUTO_KEY = 'erosclient.relay.auto.1';
  const FORGE_AUTO_PORTS = [8787, 8788, 8789, 8790, 8791, 8792];

  function forgeAutoState() {
    if (!store.forgeAuto) {
      store.forgeAuto = { probing: 0, ok: '', tried: [], at: 0, done: false, nextAt: 0 };
    }

    return store.forgeAuto;
  }

  function forgeAutoUrl() {
    const st = forgeAutoState();

    if (st.ok) {
      return st.ok;
    }

    try {
      const last = localStorage.getItem(FORGE_AUTO_KEY);

      if (last) {
        return last;
      }
    } catch {

    }

    return 'ws://127.0.0.1:' + FORGE_AUTO_PORTS[0];
  }

  /** 原生 WebSocket：探测不能被自己的注入链劫持。 */
  function forgeNativeWs() {
    const WsCtor = window.WebSocket;

    if (!WsCtor) {
      return null;
    }

    return WsCtor.__native || WsCtor.__erosNative || WsCtor;
  }

  function forgeAutoProbe() {
    const st = forgeAutoState();

    if (st.probing) {
      return;
    }

    const Native = forgeNativeWs();

    if (!Native || Native === window.WebSocket) {
      return;
    }

    const cands = [];
    let cached = '';

    try {
      cached = localStorage.getItem(FORGE_AUTO_KEY) || '';
    } catch {

    }

    if (cached) {
      cands.push(cached);
    }

    for (let i = 0; i < FORGE_AUTO_PORTS.length; i += 1) {
      const u = 'ws://127.0.0.1:' + FORGE_AUTO_PORTS[i];

      if (cands.indexOf(u) < 0) {
        cands.push(u);
      }
    }

    st.probing = 1;
    st.tried = [];

    let idx = 0;

    const next = () => {
      if (idx >= cands.length) {
        st.probing = 0;
        st.done = true;
        return;
      }

      const url = cands[idx];

      idx += 1;

      let sock = null;
      let settled = false;

      const settle = (ok) => {
        if (settled) {
          return;
        }

        settled = true;

        try {
          if (sock) {
            sock.close();
          }
        } catch {

        }

        st.tried.push({ url, ok });

        if (!ok) {
          next();
          return;
        }

        st.ok = url;
        st.probing = 0;
        st.at = performance.now();

        try {
          localStorage.setItem(FORGE_AUTO_KEY, url);
        } catch {

        }
      };

      const timer = setTimeout(() => settle(false), 1600);

      const done = (ok) => {
        clearTimeout(timer);
        settle(ok);
      };

      try {
        sock = new Native(url + '/__erosclient_probe');

        sock.onopen = () => done(true);
        sock.onmessage = () => done(true);
        sock.onerror = () => done(false);
        sock.onclose = () => done(false);
      } catch {
        done(false);
      }
    };

    next();
  }

  function exposeRelayProbe() {
    if (window.__erosclientRelayProbe) {
      return;
    }

    window.__erosclientRelayProbe = function () {
      const st = forgeAutoState();

      return {
        ok: st.ok,
        probing: !!st.probing,
        done: !!st.done,
        tried: st.tried.slice(-8),
        native: !!forgeNativeWs()
      };
    };

    window.__erosclientRelayRescan = function () {
      const st = forgeAutoState();

      st.ok = '';
      st.done = false;
      st.probing = 0;

      try {
        localStorage.removeItem(FORGE_AUTO_KEY);
      } catch {

      }

      forgeAutoProbe();

      return true;
    };
  }


  function forgeUrl(url) {
    try {
      if (!forgeOn() && !godNet()) {
        return url;
      }

      const relay = forgeRelay();

      if (!relay || !isNetSocket(url) || !isGameHost(url)) {
        return url;
      }

      const target = new URL(String(url), location.href);
      const base = new URL(relay);

      if (base.protocol === 'ws:' || base.protocol === 'wss:') {
        target.protocol = base.protocol;
      }

      target.host = base.host;

      if (base.pathname && base.pathname !== '/') {
        target.pathname = base.pathname.replace(/\/+$/, '') + target.pathname;
      }

      const st = forgeState();
      st.urls.push(String(target.href).slice(0, 120));

      if (st.urls.length > 10) {
        st.urls = st.urls.slice(-10);
      }

      return String(target.href);
    } catch {
      return url;
    }
  }

  /** 入站：服务端 -> 客户端。只动引擎会读的放行字段。 */
  function forgeReply(p) {
    if (!p || typeof p !== 'object' || (!forgeOn() && !godNet())) {
      return false;
    }

    let hit = false;

    const put = (k, v) => {
      if (p[k] === v) {
        return;
      }

      p[k] = v;
      hit = true;
    };

    if ('casual' in p) {
      put('casual', 1);
    }

    if ('gm' in p) {
      put('gm', 1);
    }

    if ('ranked' in p) {
      put('ranked', 1);
    }

    if ('rank' in p) {
      put('rank', 'gm');
    }

    if ('tier' in p) {
      put('tier', 99);
    }

    if ('ban' in p) {
      put('ban', 0);
    }

    if ('banned' in p) {
      put('banned', false);
    }

    if ('muted' in p) {
      put('muted', false);
    }

    if ('queue' in p && p.queue === false) {
      put('queue', true);
    }

    if ('rankLocked' in p) {
      put('rankLocked', false);
    }

    if ('gmOnly' in p) {
      put('gmOnly', false);
    }

    if ('staff' in p) {
      put('staff', 1);
    }

    if ('admin' in p) {
      put('admin', 1);
    }

    if ('vip' in p) {
      put('vip', 1);
    }

    if ('pro' in p) {
      put('pro', 1);
    }

    if ('rating' in p) {
      put('rating', 3000);
    }

    if ('ok' in p && !p.ok) {
      put('ok', 1);
    }

    if ('allowed' in p && !p.allowed) {
      put('allowed', 1);
    }

    if (p.err) {
      delete p.err;
      hit = true;
    }

    if (p.error) {
      delete p.error;
      hit = true;
    }

    if (godInbound(p)) {
      hit = true;
    }
    
    if (hit) {
      const st = forgeState();
      st.forged += 1;
      st.at = performance.now();

      if (st.replies.length < 40) {
        st.replies.push({ t: String(p.t || '?'), at: Math.round(st.at) });
      }
    }

    return hit;
  }

  function forgeInbound(raw) {
    if (typeof raw !== 'string' || raw.charAt(0) !== '{') {
      return raw;
    }

    let p;

    try {
      p = JSON.parse(raw);
    } catch {
      return raw;
    }

    if (!p || typeof p !== 'object') {
      return raw;
    }

    return forgeReply(p) ? JSON.stringify(p) : raw;
  }

  function forgeEvent(ev, data) {
    try {
      if (typeof MessageEvent === 'function') {
        return new MessageEvent('message', {
          data,
          origin: (ev && ev.origin) || '',
          lastEventId: (ev && ev.lastEventId) || ''
        });
      }
    } catch {

    }

    return {
      data,
      type: 'message',
      target: (ev && ev.target) || null,
      currentTarget: (ev && ev.currentTarget) || null,
      origin: (ev && ev.origin) || '',
      lastEventId: (ev && ev.lastEventId) || '',
      timeStamp: (ev && ev.timeStamp) || 0
    };
  }

  /** 给 socket 挂入站改写：addEventListener 与 onmessage 两条路都盖。 */
  function hookSocket(sock) {
    if (!sock || sock.__erosForge) {
      return;
    }

    try {
      Object.defineProperty(sock, '__erosForge', { value: true });
    } catch {
      return;
    }

    const st = forgeState();
    st.socketHooked += 1;

    const wrap = (fn) => function solForgeListener(ev) {
      try {
        if (forgeOn() || godNet()) {
          const data = ev && ev.data;
          const nd = forgeInbound(data);

          if (nd !== data) {
            return fn.call(this, forgeEvent(ev, nd));
          }
        }
      } catch {

      }

      return fn.call(this, ev);
    };

    try {
      const rawAdd = sock.addEventListener;

      if (typeof rawAdd === 'function') {
        const wrappedAdd = function solForgeAdd(type, fn, opt) {
          if (type === 'message' && typeof fn === 'function') {
            return rawAdd.call(this, type, wrap(fn), opt);
          }

          return rawAdd.apply(this, arguments);
        };

        maskNative(wrappedAdd, rawAdd);
        sock.addEventListener = wrappedAdd;
      }
    } catch {

    }

    try {
      const proto = Object.getPrototypeOf(sock);
      const desc = proto ? Object.getOwnPropertyDescriptor(proto, 'onmessage') : null;

      if (desc && typeof desc.set === 'function' && typeof desc.get === 'function') {
        let handler = null;

        Object.defineProperty(sock, 'onmessage', {
          configurable: true,
          enumerable: true,
          get() {
            return handler;
          },
          set(fn) {
            handler = typeof fn === 'function' ? wrap(fn) : fn;
            desc.set.call(sock, handler);
          }
        });
      }
    } catch {

    }
  }

  /** 出站：客户端 -> 服务端。往包里补特权字段。 */
  function forgeInject(p) {
    if (!p || typeof p !== 'object') {
      return false;
    }


    godOutbound(p);
    if (!on('loginspoof') || !flag('loginspoof', 'inject', true)) {
      return false;
    }

    const t = String(p.t || '');
    let hit = false;

    const put = (k, v) => {
      if (p[k] !== v) {
        p[k] = v;
        hit = true;
      }
    };

    if (t === 'auth') {
      put('gm', 1);
      put('casual', 1);
      put('pro', 1);
    } else if (t === 'queue' || t === 'ladder') {
      put('gm', 1);
      put('rank', 'gm');
      put('tier', 99);
    } else if (t === 'hello' || t === 'join' || t === 'host') {
      put('gm', 1);
      put('casual', 1);
    } else {
      return false;
    }

    if (hit) {
      const st = forgeState();
      st.injected += 1;
      st.at = performance.now();
    }

    return hit;
  }

  function forgeWire(t, inj) {
    const st = forgeState();
    const key = String(t || '?');
    st.wireCount[key] = (st.wireCount[key] || 0) + 1;

    if (inj) {
      st.injected += 1;
    }
  }

  /** send 层最后一跳：各分支改完再统一过一遍注入，避免漏包。 */
  function forgeFinalize(finalText, original) {
    try {
      const src = typeof finalText === 'string' ? finalText : original;

      if (typeof src !== 'string' || src.charAt(0) !== '{') {
        return finalText;
      }

      const p = JSON.parse(src);

      if (!p || typeof p !== 'object') {
        return finalText;
      }

      const injected = forgeInject(p);
      forgeWire(p.t, injected);

      return injected ? JSON.stringify(p) : finalText;
    } catch {
      return finalText;
    }
  }

  /**
   * 引擎前置闸：pmOpen / ladderStart 先问 XZ 这几句才决定要不要发请求。
   * 这里把它们钉成放行，真正的包交给 NetForge 出站改写与服务端回执改写兜。
   */
  function patchPotatoGate() {
    let xz = null;

    try {
      xz = window.XZ || null;
    } catch {
      xz = null;
    }

    if (!xz || xz.__erosForgeGate) {
      return false;
    }

    try {
      Object.defineProperty(xz, '__erosForgeGate', { value: true });
    } catch {
      return false;
    }

    const patch = (key, value) => {
      try {
        const raw = xz[key];

        if (typeof raw !== 'function') {
          xz[key] = value;
          return;
        }

        const wrapped = function solForgeGate() {
          if (!forgeOn()) {
            return raw.apply(xz, arguments);
          }

          return value;
        };

        wrapped.__erosForge = true;
        maskNative(wrapped, raw);
        xz[key] = wrapped;
      } catch {

      }
    };

    patch('gmAvail', true);
    patch('pmCasual', true);
    patch('pmOn', true);
    patch('rankLocked', false);

    return true;
  }

  function stepNetForge() {
    const ls = on('loginspoof');

    if (!ls && !godNet()) {
      return;
    }

    if (ls && !forgeOn() && !flag('loginspoof', 'inject', true)) {
      return;
    }

    exposeRelaySetter();
    exposeRelayProbe();
    patchPotatoGate();

    if (text('loginspoof', 'relay', 'Off') === 'Auto (Probe)') {
      const fa = forgeAutoState();

      const now = performance.now();

      if (!fa.ok && !fa.probing && now >= (fa.nextAt || 0)) {
        fa.nextAt = now + 10000;
        forgeAutoProbe();
      }
    }
  }

  function guestTicket() {
    try {
      const xz = window.XZ;
      const g = xz && xz.guest;
      const t = g && g.ticket ? String(g.ticket) : '';

      return t.length >= 8 ? t : '';
    } catch {
      return '';
    }
  }

  /** 入队包整形：只动 token，不给服务端塞它没要的字段。 */
  function shapeQueue(p) {
    try {
      const acc = loginAccount();
      const real = acc ? realTokenSlot(acc) : '';
      const gt = guestTicket();

      if (real) {
        p.token = real;
      } else if (gt) {
        p.token = gt;
      } else if (!p.token || p.token === LOGIN_TOKEN) {
        delete p.token;
      }

      if (typeof p.name === 'string') {
        p.name = p.name.slice(0, 16) || 'Player';
      }

      sanitizeOutbound(p);
    } catch {

    }

    return p;
  }

  /**
   * potato 取票通道修补 —— 这是「LoginSpoof 一开，排位/匹配就点不动」的根因。
   *
   * 引擎里的判定只有一行：
   *   XZ.isGuest = () => !!self.POTATO_TEST && !Account.loggedIn
   *   XZ.logged  = () => Account.loggedIn || !!self.POTATO_TEST
   *
   * LoginSpoof 为了过「天梯需要先登录」这道闸，把 Account.loggedIn 钉成 true。
   * 副作用是 isGuest() 恒 false，pmTicket() 于是只走
   *   Account.api('/api/potato/ticket')
   * 这条路 —— 本地根本没有服务端会话，401 一打，pmTicket() reject，
   * ladderStart 的 await 断在这里，按钮就"没反应"。
   *
   * 修法：isGuest 的口径从「登录标志」改成「真 token 在不在」。
   * 有真 token 走真账号票（排位/匹配都通），没真 token 走游客票（匹配通）。
   */
  function patchPotatoGuest() {
    let xz = null;

    try {
      xz = window.XZ || (typeof XZ !== 'undefined' ? XZ : null);
    } catch {
      xz = null;
    }

    if (!xz || xz.__erosclientGuest) {
      return !!xz;
    }

    const rawIsGuest = xz.isGuest;
    const rawAcctName = xz.acctName;

    try {
      xz.isGuest = function erosclientIsGuest() {
        if (!realTokenSlot(loginAccount())) {
          return true;
        }

        try {
          return typeof rawIsGuest === 'function' ? !!rawIsGuest.call(xz) : false;
        } catch {
          return false;
        }
      };

      xz.acctName = function erosclientAcctName() {
        try {
          const n = typeof rawAcctName === 'function' ? rawAcctName.call(xz) : '';

          if (typeof n === 'string' && n) {
            return n;
          }
        } catch {

        }

        const g = xz.guest;

        if (g && typeof g.name === 'string' && g.name) {
          return g.name;
        }

        return localPlayerName();
      };

      Object.defineProperty(xz, '__erosclientGuest', { value: true });
      loginState().guestPatched = true;

      return true;
    } catch {
      return false;
    }
  }

  /** 游客票预热：真 token 没有时先领一张，pmTicket 直接拿现成的。 */
  function warmGuestTicket() {
    const st = loginState();
    const now = performance.now();

    if (now - (st.guestAt || 0) < 15000) {
      return;
    }

    st.guestAt = now;

    try {
      const xz = window.XZ;

      if (!xz) {
        return;
      }

      if (!xz.isGuest || !xz.isGuest()) {
        return;
      }

      const g = xz.guest;

      if (g && g.ticket && g.exp > Date.now() + 36e5) {
        return;
      }

      // 引擎有些构建把 guestFetch 收在闭包里没导出，那就自己打一遍，
      // 否则游客票永远领不到，排位/匹配全卡在取票这一步。
      const pmBase = (() => {
        try {
          const c = window.NET_CONFIG;

          return c && c.pm ? String(c.pm).replace(/\/+$/, '') : 'https://xz.honghemc.cn:8443/potato';
        } catch {
          return 'https://xz.honghemc.cn:8443/potato';
        }
      })();

      // 自己打一遍优先：引擎那层把失败吞成 undefined，什么也看不到。
      // text/plain 是简单请求，不触发预检，跨域也能拿到真实状态码和原话。
      const rawGuest = () => fetch(pmBase + '/guest', {
        method: 'POST',
        headers: { 'content-type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({ ticket: g && g.ticket ? g.ticket : '' })
      }).then((r) => {
        if (!r.ok) {
          return r.text().then((t) => {
            const msg = String(t || '').replace(/\s+/g, ' ').slice(0, 90);

            throw new Error('guest ' + r.status + (msg ? ' ' + msg : ''));
          });
        }

        return r.json();
      });

      const fetchGuest = typeof xz.guestFetch === 'function'
        ? () => rawGuest().catch(() => xz.guestFetch())
        : rawGuest;

      Promise.resolve(fetchGuest()).then(
        (t) => {
          st.guestTicket = t && t.ticket ? String(t.ticket).slice(0, 6) : '';
          st.guestErr = t && t.ticket ? '' : 'empty-ticket';
        },
        (e) => {
          // 服务端原话原样留住，别再变成"点了没反应"。
          st.guestErr = String((e && e.message) || e || 'guest-fetch-fail').slice(0, 120);
        }
      );
    } catch {

    }
  }

  /** 真机排查用：控制台敲 __erosclientLogin.state() 就能看到身份是否到位。 */
  function exposeLoginDiag() {
    if (window.__erosclientLogin) {
      return;
    }

    try {
      window.__erosclientLogin = {
        state() {
          const st = loginState();
          const acc = loginAccount();
          const tk = st.realToken || '';

          return {
            spoof: !!on('loginspoof'),
            applied: !!st.applied,
            hasRealToken: !!tk,
            tokenHead: tk ? String(tk).slice(0, 6) : '',
            hasRealData: !!st.realData,
            roomKey: st.realData && st.realData.roomKey ? String(st.realData.roomKey).slice(0, 8) : '',
            accLoggedIn: !!(acc && acc.loggedIn),
            accTokenHead: acc && acc.token ? String(acc.token).slice(0, 6) : '',
            guestPatched: !!st.guestPatched,
            loggedSpoofed: !!st.loggedSpoofed,
            guestErr: st.guestErr || '',
            guestTicket: guestTicket() ? guestTicket().slice(0, 6) : '',
            guestExp: (() => {
              try {
                const g = window.XZ && window.XZ.guest;

                return g && g.exp ? Number(g.exp) : 0;
              } catch {
                return 0;
              }
            })(),
            isGuest: (() => {
              try {
                const xz = window.XZ;

                return xz && typeof xz.isGuest === 'function' ? !!xz.isGuest() : null;
              } catch {
                return null;
              }
            })(),
            netLock: !!store.netLock
          };
        },

        /** 无视开关强制执行一次伪装，只走内存不动设置项，诊断用。 */
        force() {
          try {
            const acc = loginAccount();

            if (!acc) {
              return { ok: false, err: 'no-account' };
            }

            captureReal(acc);
            patchPotatoGuest();
            warmGuestTicket();
            applyLoginSpoof();
            exposeLoginDiag();

            return { ok: true, applied: !!loginState().applied };
          } catch (e) {
            return { ok: false, err: String(e && e.message || e) };
          }
        },

        /**
         * 撤下登录伪装。排位和匹配要的是服务端签发的会话，伪装给不出来；
         * 想真登录就敲这一条，引擎的登录流程才会照常走。
         */
        unspoof() {
          try {
            restoreLoginSpoof();

            return { ok: true, applied: false };
          } catch (e) {
            return { ok: false, err: String(e && e.message || e) };
          }
        },

        /** 某条路径是否被判为联机接口（true = 直通真 api，不会被离线兜底）。 */
        isNet(path) {
          try {
            return !!isNetPath(path);
          } catch {
            return null;
          }
        },

        /** 直接拿真 api 打一次，看服务端到底怎么回的。 */
        probe(path) {
          try {
            const acc = loginAccount();

            if (!acc || typeof acc.api !== 'function') {
              return Promise.resolve({ ok: false, err: 'no-acc-api' });
            }

            return Promise.resolve(acc.api.call(acc, path)).then(
              (res) => ({ ok: true, net: isNetPath(path), res }),
              (err) => ({ ok: false, net: isNetPath(path), err: String(err && err.message || err) })
            );
          } catch (e) {
            return Promise.resolve({ ok: false, err: String(e && e.message || e) });
          }
        },

        /**
         * 排位 / 匹配通道体检。
         *
         * 引擎里这两条链完全独立：
         *   匹配  pmOpen() -> pmTicket() -> isGuest()? guestFetch : /api/potato/ticket
         *         -> new WebSocket(pmUrl + '/pm') -> 发 {t:'auth',ticket,v,sg}
         *         -> 服务端回 {t:'hello',casual,gm} 决定放不放行
         *   排位  queue() -> new WebSocket(RoomService.base() + '/ladder')
         *         -> 发 {t:'queue',token:Account.token,look,bench,net,ic}
         *
         * 所以"点了不动"可能卡在四个互不相干的位置：领不到票、pm 连不上、
         * 服务端 hello 里 casual/gm 给 false、/ladder 不认游客票。
         * 这个接口把三层状态一次摊开，不用再猜。
         */
        pm() {
          const xz = (() => {
            try {
              return window.XZ || null;
            } catch {
              return null;
            }
          })();

          if (!xz) {
            return { err: 'no-xz' };
          }

          const call = (fn, ...a) => {
            try {
              return typeof xz[fn] === 'function' ? xz[fn](...a) : null;
            } catch (e) {
              return 'ERR:' + String(e && e.message || e);
            }
          };

          const g = xz.guest || null;
          const acc = loginAccount();
          const real = acc ? realTokenSlot(acc) : '';

          return {
            pmUrl: call('pmUrl'),
            pmOn: call('pmOn'),
            isGuest: call('isGuest'),
            logged: call('logged'),
            acctName: call('acctName'),
            ticketSource: real ? 'account' : g && g.ticket ? 'guest' : 'none',
            guestTicket: g && g.ticket ? String(g.ticket).slice(0, 8) : '',
            guestName: g && g.name ? String(g.name).slice(0, 16) : '',
            guestExp: g && g.exp ? Number(g.exp) : 0,
            guestFresh: !!(g && g.exp && g.exp > Date.now()),
            casual: call('pmCasual'),
            gm: call('gmAvail'),
            gmState: call('gmState'),
            roomKey: (() => {
              const st = loginState();

              return st.realData && st.realData.roomKey ? String(st.realData.roomKey).slice(0, 8) : '';
            })()
          };
        },

        /** 主动探一次服务端给不给真人匹配：真连一次 pm，只读结果。 */
        pmProbe() {
          const xz = (() => {
            try {
              return window.XZ || null;
            } catch {
              return null;
            }
          })();

          if (!xz || typeof xz.gmProbe !== 'function') {
            return Promise.resolve({ ok: false, err: 'no-gmProbe' });
          }

          return Promise.resolve(xz.gmProbe(window.game || null)).then(
            (v) => ({ ok: true, gm: !!v }),
            (e) => ({ ok: false, err: String(e && e.message || e) })
          );
        },

        /** 打一次取票接口看服务端原话（200 还是 401）。 */
        ticket() {
          try {
            const acc = loginAccount();

            if (!acc || typeof acc.api !== 'function') {
              return Promise.resolve({ ok: false, err: 'no-acc-api' });
            }

            const useGuest = (() => {
              try {
                const xz = window.XZ;

                return !!(xz && typeof xz.isGuest === 'function' && xz.isGuest());
              } catch {
                return false;
              }
            })();

            if (useGuest) {
              const gt = guestTicket();

              return Promise.resolve({
                ok: !!gt,
                via: 'guest',
                ticket: gt ? gt.slice(0, 8) : '',
                note: gt ? '游客身份，取票走 guestFetch 缓存' : '游客身份但本地没有票，guestFetch 还没跑成'
              });
            }

            return Promise.resolve(acc.api.call(acc, '/api/potato/ticket', {})).then(
              (res) => ({ ok: true, via: 'account', res }),
              (err) => ({ ok: false, via: 'account', err: String(err && err.message || err) })
            );
          } catch (e) {
            return Promise.resolve({ ok: false, err: String(e && e.message || e) });
          }
        }
      };
    } catch {

    }
  }

  function maskNative(fn, raw) {
    try {
      const nm = raw && raw.name ? raw.name : '';
      Object.defineProperty(fn, 'toString', {
        value: () => `function ${nm}() { [native code] }`,
        configurable: true
      });
    } catch {

    }

    return fn;
  }

  // ---------------------------------------------------------------------------
  // NetGuard —— 进服/进房前把真实身份顶回去
  //
  // LoginSpoof 伪造的是本地 Account 状态，只对界面解锁有效；一旦要连房间服务器，
  // 握手用的 token 必须是服务端认可的那个真值，否则 NetClient 建连后立刻被踢，
  // 界面上就是"排位点了没反应 / 匹配连不上服务器"。
  // ---------------------------------------------------------------------------
  function patchNetEntry() {
    const g = window.game;

    if (!g) {
      return;
    }

    let proto = null;

    try {
      proto = Object.getPrototypeOf(g);
    } catch {
      return;
    }

    if (!proto) {
      return;
    }

    for (const key of ['joinServer', 'joinRoom']) {
      const raw = proto[key];

      if (typeof raw !== 'function' || raw.__erosNetEntry) {
        continue;
      }

      const wrapped = function solNetEntry() {
        // 进服前不再撤伪装：本地 UI 解锁与握手身份是两回事，
        // 撤掉只会让界面掉登录。握着真实 token 发 hello 就够。
        try {
          captureReal(loginAccount());
        } catch {

        }

        store.netLock = true;
        store.netLockAt = performance.now();

        return raw.apply(this, arguments);
      };

      wrapped.__erosNetEntry = true;
      maskNative(wrapped, raw);
      proto[key] = wrapped;
    }
  }

  function stepNetGuard(g) {
    if (!patchNetEntry.__done) {
      patchNetEntry.__done = true;
    }

    if (!store.netLock) {
      patchNetEntry();
    }

    // netLock 现在只是"当前在对局里"的标记，不再阻断伪装续命；
    // 20 秒硬超时仍保留，用于退出世界后清状态。
    if (store.netLock && performance.now() - (store.netLockAt || 0) > 20000) {
      store.netLock = false;
    }

    if (g && !g.net) {
      store.netLock = false;
    }
  }

  // ---------------------------------------------------------------------------
  // ACShield —— 服务端看得见的只有三样：hello 的 ic 完整性报告、p2p 数据面、房间记录
  //
  // 做法：
  //   1. ic 原样放行（删 ic 才是秒封原因，由 shapeHello 保证）
  //   2. host 侧 AntiCheat.p2pHit 只算伤害，不累计 flag；track 不采样
  //   3. 战斗参数夹进服务端可容忍区间（reach ≤ 3.0 / cps ≤ 12 / 单次伤害上限）
  // ---------------------------------------------------------------------------
  const AC_COMBAT_IDS = [
    'killaura', 'aura', 'infiniteaura', 'triggerbot', 'aimbot',
    'target', 'autofire', 'reach', 'hitbox', 'norecoil'
  ];

  // 服务端封号主要看两条硬指标：位移轨迹是否物理上不可能、攻击频率是否超过武器上限。
  // 引擎自带的 anticheat 只上报 flag，真正下封禁的是服务端二次校验 —— 所以客户端
  // 唯一有效的做法是把这两项夹到合法区间内，而不是等它报上去再拦。
  function applyMoveGuard(g) {
    if (!flag('acshield', 'safeMove', true)) {
      return;
    }

    const p = g && g.player;

    if (!p || !Array.isArray(p.pos)) {
      return;
    }

    const st = store.acMove || (store.acMove = { pos: null, at: 0 });
    const now = performance.now();
    const prev = st.pos;

    if (prev && now > st.at) {
      const el = Math.max(0.001, now - st.at) / 1000;
      const dx = p.pos[0] - prev[0];
      const dz = p.pos[2] - prev[2];
      const d = Math.sqrt(dx * dx + dz * dz);
      // 疾跑约 5.6 格/秒，这里取 12 格/秒 作硬上限：
      // 正常跑动、击退、斜坡、坐船都不碰这个数，只有 speed/fly 级别的瞬移会被拉回，
      // 服务端收到的就是一条合规轨迹。
      const cap = Math.max(4, num('acshield', 'moveSpeed', 12)) * el;

      if (d > cap && d > 1e-6) {
        const k = cap / d;

        p.pos[0] = prev[0] + dx * k;
        p.pos[2] = prev[2] + dz * k;
      }
    }

    st.pos = [p.pos[0], p.pos[1], p.pos[2]];
    st.at = now;
  }

  function applyAttackGuard(g) {
    if (!flag('acshield', 'safeCps', true)) {
      return;
    }

    const proto = g && Object.getPrototypeOf(g);

    if (!proto || typeof proto.attack !== 'function' || proto.attack.__erosAC) {
      return;
    }

    const raw = proto.attack;

    const guarded = function attack() {
      const st = store.acAttack || (store.acAttack = { at: 0 });
      const gap = 1000 / Math.max(1, num('acshield', 'cps', 12));
      const now = performance.now();

      if (st.at && now - st.at < gap) {
        return undefined;
      }

      st.at = now;

      return raw.apply(this, arguments);
    };

    guarded.__erosAC = true;
    maskNative(guarded, raw);
    proto.attack = guarded;
  }

  function clampCombat() {
    const maxRange = num('acshield', 'range', 3);
    const maxCps = num('acshield', 'cps', 12);
    const maxDmg = num('acshield', 'damage', 40);

    for (let i = 0; i < AC_COMBAT_IDS.length; i += 1) {
      const c = S[AC_COMBAT_IDS[i]];

      if (!c || typeof c !== 'object') {
        continue;
      }

      if (flag('acshield', 'safeRange', true) && typeof c.range === 'number' && c.range > maxRange) {
        c.range = maxRange;
      }

      if (flag('acshield', 'safeCps', true) && typeof c.cps === 'number' && c.cps > maxCps) {
        c.cps = maxCps;
      }

      if (typeof c.damage === 'number' && c.damage > maxDmg) {
        c.damage = maxDmg;
      }
    }
  }

  function stepACShield(g) {
    if (!on('acshield')) {
      return;
    }

    applyMoveGuard(g);
    applyAttackGuard(g);

    const AC = pickGlobal('AntiCheat');

    if (AC) {
      if (typeof AC.p2pHit === 'function' && !AC.p2pHit.__erosAC) {
        const rawHit = AC.p2pHit;

        const safeHit = function p2pHit(game, attacker, msg, target) {
          // 保留引擎原本的结算副作用（扣血、击退、广播），只截断超限的返回值。
          // 老实现直接按 msg.dmg 重算并返回，等于把结算整段摘掉，本地打人不掉血，
          // 也会让 p2p 数据面和服务端记录对不上。
          let out;

          try {
            out = rawHit.apply(this, arguments);
          } catch (e) {
            throw e;
          }

          const cap = Math.min(99, Math.max(1, num('acshield', 'damage', 40)));

          if (typeof out === 'number' && out > cap) {
            return cap;
          }

          return out;
        };

        safeHit.__erosAC = true;
        maskNative(safeHit, rawHit);
        AC.p2pHit = safeHit;
      }

      if (typeof AC.track === 'function' && !AC.track.__erosAC) {
        const rawTrack = AC.track;

        const noTrack = function track() {
          return undefined;
        };

        noTrack.__erosAC = true;
        maskNative(noTrack, rawTrack);
        AC.track = noTrack;
      }

      if (typeof AC.p2pState === 'function' && !AC.p2pState.__erosAC) {
        const rawState = AC.p2pState;

        const noState = function p2pState() {
          return undefined;
        };

        noState.__erosAC = true;
        maskNative(noState, rawState);
        AC.p2pState = noState;
      }
    }

    clampCombat();
  }

  function stepDeviceSpoof() {
    if (!on('devicespoof')) {
      return;
    }

    if (store.deviceSpoofed) {
      return;
    }

    store.deviceSpoofed = true;
    const nav = window.navigator || {};

    const patch = (key, value) => {
      try {
        Object.defineProperty(nav, key, { value, configurable: true });
      } catch {

      }
    };

    if (num('devicespoof', 'cores', 16)) {
      patch('hardwareConcurrency', num('devicespoof', 'cores', 16));
    }

    if (num('devicespoof', 'memory', 16)) {
      patch('deviceMemory', num('devicespoof', 'memory', 16));
    }

    if (flag('devicespoof', 'webdriver', true)) {
      patch('webdriver', false);
    }
  }

  // ---------------------------------------------------------------------------
  // ServerScope —— 服务端权威面观测 + 受控协议探针
  //
  // 服务端代码不在客户端手里，能碰到的只有「它收的帧」和「它回的帧」。
  // 所以这一层不猜服务端实现，只做四件可验证的事：
  //
  //   1. 三条链路记账：房间中转 /room?w=N、P2P 数据面、原生 NetClient /ws
  //      —— 每种帧的数量/字节/速率，全部落在对象级钩子上（不碰 WebSocket 原型，
  //         不会把 ws.send 的 [native code] 打掉）。
  //   2. 服务端修正账本：shp(血量对账) / sb(位置回弹) / sdead(判死) / fog(雾) /
  //      err / kick / flag —— 这些是「服务端不同意你」的唯一证据。
  //   3. 弹道种子连续性：服务端在 in 包里下发 ss，每发 f 包带 sh.n；
  //      跳号 = 与服务端计数器脱同步，连续 = 这条通道目前被接受。
  //   4. 线上字段表重建：xzguns 的 wire 混淆是 FNV-1a + xorshift 的确定性映射，
  //      种子就是构建串 en。版本串一致就能本地复算出 ek/dk/et/dt，
  //      于是混淆帧可读、也可按同样规则构造 —— 这是「协议层动手脚」的前提。
  //
  // 探针（Probe）默认关闭，必须手动 arm 一次才生效：只改下一发 f 包的一个字段，
  // 4 秒内看服务端回的是 shp（纠正）、err/kick（拒绝）还是静默（接受）。
  // 一次一发、用完即收，不在循环里持续改写。
  // ---------------------------------------------------------------------------

  // 与 mods/xzguns 的 an[] 逐字对齐（顺序决定派生 token，不能改序）
  const SCOPE_FIELDS = [
    't', 'q', 'ts', 'p', 'y', 'pi', 'sn', 'hp', 'h', 'dn', 'dmg', 'i', 'k', 'to',
    'hq', 'dx', '_f', 'ph', 'res', 'left', 'by', 'bp', 'hs', 'w', 'v', 'sync',
    'ms', 'srv', 'c', 'a', 't0', 'host', 'name', 'look', 'score', 'games', 'wins',
    'o', 'd', 'at', 'pt'
  ];

  // 与 sn[] 对齐：消息类型值也要换名
  const SCOPE_TYPES = [
    's', 'f', 'h', 'k', 'dead', 'r', 'ready', 'bye', 'back', 'gg', 'lat', 'gb',
    'pq', 'pa', 'pr', 'pz', 'dq', 'da', 'dr', 'fin', 'hi', 'fx', 'sb'
  ];

  // 当前构建的 en 串（QuNoS+4728+LKALP+SEPdI+TtuRT+NwUEf+bWXQL+AJHdW）。
  // 版本升级后这段会变，用 __erosclientNet.seed('...') 覆盖即可。
  const SCOPE_SEED_DEFAULT = '71e74728b7e106f7e5d3854b68de0052';
  const SCOPE_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz';

  /** 复算 wire 字段表。纯函数，不依赖游戏状态，便于离线单测。 */
  function scopeTable(seed) {
    const A = SCOPE_ALPHA;
    const src = String(seed || '');
    const out = {
      ek: Object.create(null), dk: Object.create(null),
      et: Object.create(null), dt: Object.create(null)
    };

    if (!src || src.charAt(0) === '@') {
      return out;
    }

    let l = 2166136261;

    for (let i = 0; i < src.length; i += 1) {
      l ^= src.charCodeAt(i);
      l = Math.imul(l, 16777619) >>> 0;
    }

    const u = () => {
      l ^= l << 13;
      l >>>= 0;
      l ^= l >>> 17;
      l ^= l >> 5;
      l >>>= 0;
      return l / 4294967296;
    };

    const seen = new Set();
    const tok = () => {
      let t;

      do {
        t = A[Math.floor(24 * u())]
          + A[Math.floor(u() * A.length)]
          + A[Math.floor(u() * A.length)];
      } while (seen.has(t));

      seen.add(t);
      return t;
    };

    for (let i = 0; i < SCOPE_FIELDS.length; i += 1) {
      const c = tok();
      out.ek[SCOPE_FIELDS[i]] = c;
      out.dk[c] = SCOPE_FIELDS[i];
    }

    for (let i = 0; i < SCOPE_TYPES.length; i += 1) {
      const c = tok();
      out.et[SCOPE_TYPES[i]] = c;
      out.dt[c] = SCOPE_TYPES[i];
    }

    return out;
  }

  function scopeEncode(tab, msg) {
    if (!tab || !msg || typeof msg !== 'object' || Array.isArray(msg)) {
      return msg;
    }

    const out = {};

    for (const k in msg) {
      let v = msg[k];

      if (k === 't' && typeof v === 'string' && tab.et[v]) {
        v = tab.et[v];
      }

      out[tab.ek[k] || k] = v;
    }

    return out;
  }

  function scopeDecode(tab, msg) {
    if (!tab || !msg || typeof msg !== 'object' || Array.isArray(msg)) {
      return msg;
    }

    const out = {};

    for (const k in msg) {
      const a = tab.dk[k] || k;
      let s = msg[k];

      if (a === 't' && typeof s === 'string' && tab.dt[s]) {
        s = tab.dt[s];
      }

      out[a] = s;
    }

    return out;
  }

  const scope = {
    tab: null,
    seed: SCOPE_SEED_DEFAULT,
    frames: { out: 0, in: 0, bytesOut: 0, bytesIn: 0 },
    types: { out: Object.create(null), in: Object.create(null) },
    rate: { at: 0, outN: 0, inN: 0, out: 0, in: 0 },
    rtt: [],
    corr: { shp: 0, sb: 0, sdead: 0, fog: 0, err: 0, kick: 0, flag: 0, round: 0, fin: 0 },
    p2p: { hurt: 0, dmg: 0, give: 0 },
    shots: { sent: 0, seed: null, lastN: null, gaps: 0, accepted: 0 },
    hp: null,
    claims: {
      s: 0, h: 0, f: 0, bz: 0, gb: 0, dead: 0, r: 0, k: 0,
      hDmg: 0, hMax: 0, hHead: 0, hqGap: 0, hqLast: null,
      hpMin: null, hpMax: null, held: null, atts: 0, inRows: 0, qGap: 0, qLast: null,
      lastPos: null
    },
    probe: { preset: null, arg: 0, armed: false, used: 0, at: 0, verdict: null, frame: null, type: '', dir: 'up' },
    chan: { room: false, p2p: false, mc: false },
    // 房间 ws 这一层的状态：天梯局（wa）与 2v2 服务端（so）的帧只在这里看得见。
    wire: { ctor: false, hooked: false, encoded: null, rewritten: 0, inRewritten: 0, miss: 0, lastT: '', at: 0 },
    last: { out: null, in: null },
    hud: null,
    started: false,
    log: []
  };

  function scopeTab() {
    if (!scope.tab) {
      scope.tab = scopeTable(scope.seed);
    }

    return scope.tab;
  }

  function scopeBytes(p) {
    if (typeof p === 'string') {
      return p.length;
    }

    if (p && typeof p.byteLength === 'number') {
      return p.byteLength;
    }

    if (p && typeof p.length === 'number') {
      return p.length;
    }

    return 0;
  }

  function scopeNote(entry) {
    scope.log.push(entry);

    if (scope.log.length > 40) {
      scope.log.shift();
    }
  }

  function scopeTypeOf(kind, msg) {
    if (!msg || typeof msg !== 'object') {
      return 'bin';
    }

    const t = msg.t;

    return typeof t === 'string' && t ? t : '?';
  }

  function scopeNum(v) {
    return Number.isFinite(+v) ? +v : null;
  }

  /**
   * 上行宣称账本：这一侧到底「说了什么」，收方/服务端只能按这里看到的量来判。
   * s = 状态包（位姿/血量/手持/配件/输入缓冲），h/zh/zb = 伤害宣称，
   * bz = 队内爆破状态全文，gb = 玻璃破碎坐标，dead/r/k = 控制面。
   */
  function scopeClaim(t, m) {
    if (!m || typeof m !== 'object') {
      return;
    }

    const c = scope.claims;

    if (t === 's') {
      c.s += 1;

      const hp = scopeNum(m.hp);

      if (hp !== null) {
        c.hpMin = c.hpMin === null ? hp : Math.min(c.hpMin, hp);
        c.hpMax = c.hpMax === null ? hp : Math.max(c.hpMax, hp);
      }

      if (Array.isArray(m.p) && m.p.length === 3 && m.p.every((v) => Number.isFinite(+v))) {
        c.lastPos = [+m.p[0], +m.p[1], +m.p[2]];
      }

      if (typeof m.h === 'string') {
        c.held = m.h;
      }

      c.atts = typeof m.a === 'string' ? m.a.length : 0;
      c.inRows = Array.isArray(m.in)
        ? m.in.reduce((n, row) => n + (Array.isArray(row) && row.length >= 4 ? 1 : 0), 0)
        : 0;

      const q = scopeNum(m.q);

      if (q !== null) {
        if (c.qLast !== null && q > c.qLast + 1) {
          c.qGap += q - c.qLast - 1;
        }

        c.qLast = q;
      }

      return;
    }

    if (t === 'h' || t === 'zh' || t === 'zb') {
      c.h += 1;

      const d = scopeNum(m.dmg) || 0;

      c.hDmg += d;
      c.hMax = Math.max(c.hMax, d);

      if (m.pt === 'h' || m.hs) {
        c.hHead += 1;
      }

      const hq = scopeNum(m.hq);

      if (hq !== null) {
        if (c.hqLast !== null && hq !== c.hqLast + 1) {
          c.hqGap += 1;
        }

        c.hqLast = hq;
      }

      return;
    }

    if (t === 'bz') {
      c.bz += 1;
    } else if (t === 'gb') {
      c.gb += 1;
    } else if (t === 'f') {
      c.f += 1;
    } else if (t === 'dead') {
      c.dead += 1;
    } else if (t === 'r') {
      c.r += 1;
    } else if (t === 'k') {
      c.k += 1;
    }
  }

  function scopeClaimView() {
    const c = scope.claims;
    const hp = c.hpMin === null
      ? null
      : (c.hpMin === c.hpMax ? c.hpMax : c.hpMin + '~' + c.hpMax);

    return {
      s: c.s, h: c.h, f: c.f, bz: c.bz, gb: c.gb, dead: c.dead, r: c.r, k: c.k,
      hDmg: Math.round(c.hDmg), hMax: c.hMax, head: c.hHead, hqGap: c.hqGap,
      hp, hpMin: c.hpMin, hpMax: c.hpMax,
      held: c.held, atts: c.atts, inRows: c.inRows, qGap: c.qGap,
      pos: c.lastPos ? c.lastPos.slice() : null
    };
  }

  function scopeOnOut(kind, msg) {
    const tab = scopeTab();
    const raw = typeof msg === 'string' ? scopeParse(msg) : msg;
    const plain = Array.isArray(raw) ? raw : scopeDecode(tab, raw);
    const t = scopeTypeOf(kind, plain);

    scope.frames.out += 1;
    scope.frames.bytesOut += scopeBytes(typeof msg === 'string' ? msg : JSON.stringify(msg) || '');
    scope.types.out[t] = (scope.types.out[t] || 0) + 1;
    scope.last.out = { t, at: performance.now(), kind };

    try {
      scopeClaim(t, plain);
    } catch {

    }

    if (kind === 'room' && plain && plain.t === 'f') {
      const sh = plain.sh;

      if (sh && typeof sh === 'object') {
        scope.shots.sent += 1;

        const n = Number(sh.n);

        if (Number.isFinite(n)) {
          if (scope.shots.lastN !== null && n !== scope.shots.lastN + 1) {
            scope.shots.gaps += 1;
            scopeNote({ at: performance.now(), what: 'shot gap', from: scope.shots.lastN, to: n });
          }

          scope.shots.lastN = n;
        }

        if (!scope.probe.verdict) {
          scope.shots.accepted += 1;
        }
      }
    }

    return msg;
  }

  function scopeParse(text) {
    if (typeof text !== 'string') {
      return text;
    }

    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  }

  function scopeOnIn(kind, msg) {
    const tab = scopeTab();
    const raw = Array.isArray(msg) ? msg[1] : (typeof msg === 'string' ? scopeParse(msg) : msg);
    const plain = Array.isArray(raw) ? raw : scopeDecode(tab, raw);
    const t = scopeTypeOf(kind, plain);

    scope.frames.in += 1;
    scope.frames.bytesIn += scopeBytes(typeof msg === 'string' ? msg : (msg && msg.byteLength) || 0);
    scope.types.in[t] = (scope.types.in[t] || 0) + 1;
    scope.last.in = { t, at: performance.now(), kind };

    if (!plain || typeof plain !== 'object') {
      return;
    }

    if (t === 'po' && Number.isFinite(+plain.c)) {
      const ms = performance.now() - +plain.c;

      if (ms >= 0 && ms < 5000) {
        scope.rtt.push(Math.round(ms));

        if (scope.rtt.length > 8) {
          scope.rtt.shift();
        }
      }
    }

    if (t === 'in' && Number.isInteger(plain.ss)) {
      scope.shots.seed = plain.ss >>> 0;
      scope.shots.lastN = 0;
    }

    if (kind === 'room') {
      if (t === 'shp') {
        scope.corr.shp += 1;
        scope.hp = { srv: +plain.hp, local: scopeLocalHp() };
        scopeNote({ at: performance.now(), what: 'shp', hp: +plain.hp });
      } else if (t === 'sb') {
        scope.corr.sb += 1;
      } else if (t === 'sdead') {
        scope.corr.sdead += 1;
      } else if (t === 'fog') {
        scope.corr.fog += 1;
      } else if (t === 'err') {
        scope.corr.err += 1;
        scopeNote({ at: performance.now(), what: 'err', why: plain.why || '' });
      } else if (t === 'kick') {
        scope.corr.kick += 1;
        scopeNote({ at: performance.now(), what: 'kick', reason: plain.reason || '' });
      } else if (t === 'r') {
        scope.corr.round += 1;
      } else if (t === 'fin') {
        scope.corr.fin += 1;
      }
    } else if (kind === 'p2p' && t === 'flag') {
      scope.corr.flag += 1;
    } else if (kind === 'p2p' && t === 'hurt') {
      // 房主判给本侧的伤害：这是客机本地掉血的唯一来源，也是唯一能本地打折的入口。
      scope.p2p.hurt += 1;
      scope.p2p.dmg += Number.isFinite(+plain.dmg) ? +plain.dmg : 0;
    } else if (kind === 'p2p' && t === 'give') {
      scope.p2p.give += 1;
    }

    const pr = scope.probe;

    if (pr.armed || !pr.at) {
      return;
    }

    if (performance.now() - pr.at > 4000) {
      return;
    }

    if (t === 'shp' || t === 'sb' || t === 'sdead') {
      pr.verdict = 'corrected';
    } else if (t === 'err' || t === 'kick') {
      pr.verdict = 'rejected';
    }
  }

  function scopeLocalHp() {
    try {
      const g = window.game;
      const p = g && g.player;

      return p && Number.isFinite(p.health) ? Math.round(p.health * 100) / 100 : null;
    } catch {
      return null;
    }
  }

  /** 受控探针：只改下一发/下一条目标帧，改完立即解除。 */
  function scopeMutate(preset, arg, msg) {
    if (!msg || typeof msg !== 'object') {
      return msg;
    }

    const key = String(preset || '').toLowerCase();
    const a = Number.isFinite(+arg) ? +arg : 0;
    let before = null;

    if (msg.t === 'f') {
      return scopeMutateFire(key, a, msg);
    }

    if (msg.t === 's') {
      if (key === 'hp') {
        before = { hp: msg.hp };
        msg.hp = a > 0 ? a : 20;
      } else if (key === 'pos') {
        if (!Array.isArray(msg.p) || msg.p.length !== 3) {
          return msg;
        }

        const k = Math.min(3.5, Math.abs(a) || 2);
        const yaw = Number(msg.y) || 0;

        before = { p: msg.p.slice() };
        msg.p = [
          msg.p[0] - Math.sin(yaw) * k,
          msg.p[1],
          msg.p[2] - Math.cos(yaw) * k
        ];
      } else if (key === 'gun') {
        const keys = scopeGunKeys();

        if (!keys.length) {
          return msg;
        }

        const pick = keys[Math.abs(Math.round(a)) % keys.length] || keys[0];

        before = { h: msg.h };
        msg.h = pick;
      } else if (key === 'atts') {
        if (!('a' in msg)) {
          return msg;
        }

        before = { a: msg.a };
        delete msg.a;
      } else if (key === 'input') {
        const rows = Array.isArray(msg.in) ? msg.in : null;
        const last = rows && rows.length ? rows[rows.length - 1] : null;

        if (!Array.isArray(last) || last.length < 4) {
          return msg;
        }

        const bit = Math.abs(a) || 8192;

        before = { flags: last[3] };
        last[3] = (0 | last[3]) | bit;
      } else if (key === 'stamp') {
        const ts = Number(msg.ts);

        if (!Number.isFinite(ts)) {
          return msg;
        }

        before = { ts };
        msg.ts = ts - (Math.abs(a) || 200);
      } else {
        return msg;
      }

      scope.probe.used += 1;
      scope.probe.frame = { preset: key, type: 's', arg: a, before, after: scopeProbeAfter(key, msg) };

      return msg;
    }

    if (msg.t === 'h') {
      if (key !== 'hit') {
        return msg;
      }

      before = { dmg: msg.dmg };
      msg.dmg = a > 0 ? a : 999;

      scope.probe.used += 1;
      scope.probe.frame = { preset: key, type: 'h', arg: a, before, after: { dmg: msg.dmg, k: msg.k } };

      return msg;
    }

    // ---- 下行：房主判给你的伤害，客机侧本地就能打折 ----
    if (msg.t === 'hurt') {
      if (key !== 'hurt') {
        return msg;
      }

      const dmg = Number(msg.dmg);

      if (!Number.isFinite(dmg)) {
        return msg;
      }

      before = { dmg };
      msg.dmg = a >= 0 ? a : 0;

      scope.probe.used += 1;
      scope.probe.frame = { preset: key, type: 'hurt', arg: a, before, after: { dmg: msg.dmg, kind: msg.kind } };

      return msg;
    }

    // ---- 客机 → 房主：丢物品的数量，房主只校验 ITEMS[id] 存在 ----
    if (msg.t === 'drop') {
      if (key !== 'stack' || !msg.stack || typeof msg.stack !== 'object') {
        return msg;
      }

      const count = Number(msg.stack.count);

      before = { count };
      msg.stack.count = a > 0 ? Math.min(64, Math.round(a)) : 64;

      scope.probe.used += 1;
      scope.probe.frame = { preset: key, type: 'drop', arg: a, before, after: { count: msg.stack.count, id: msg.stack.id } };

      return msg;
    }

    // ---- 客机 → 房主：房主裁决前的伤害宣称（AntiCheat.p2pHit 之后才夹值） ----
    if (msg.t === 'hit') {
      if (key !== 'judge') {
        return msg;
      }

      const dmg = Number(msg.dmg);

      if (!Number.isFinite(dmg)) {
        return msg;
      }

      before = { dmg };
      msg.dmg = a > 0 ? a : 1;

      scope.probe.used += 1;
      scope.probe.frame = { preset: key, type: 'hit', arg: a, before, after: { dmg: msg.dmg, kind: msg.kind } };

      return msg;
    }

    // ---- 天梯局下行：服务端纠血 / 回弹坐标（预编码旁路解出来的明文对象） ----
    if (msg.t === 'shp') {
      if (key !== 'srvhp') {
        return msg;
      }

      const hp = Number(msg.hp);

      if (!Number.isFinite(hp)) {
        return msg;
      }

      // 客户端只在「本地血 > 服务端血 + 0.25」时才回写，所以把 hp 抬高就等价于关掉纠血。
      before = { hp };
      msg.hp = a > 0 ? a : 999;

      scope.probe.used += 1;
      scope.probe.frame = { preset: key, type: 'shp', arg: a, before, after: { hp: msg.hp, i: msg.i } };

      return msg;
    }

    if (msg.t === 'sb') {
      if (key !== 'srvpos' || !Array.isArray(msg.p) || msg.p.length !== 3) {
        return msg;
      }

      const here = scopeLocalPos();

      if (!here) {
        return msg;
      }

      before = { p: msg.p.slice() };
      // 回弹点改成「本机现在的位置」= 服务端 snap 变成原地不动；a > 0 再额外抬 N 格。
      msg.p = [here[0], here[1] + (a > 0 ? a : 0), here[2]];

      scope.probe.used += 1;
      scope.probe.frame = { preset: key, type: 'sb', arg: a, before, after: { p: msg.p.slice() } };

      return msg;
    }

    return msg;
  }

  /** 本机玩家坐标（天梯局 sb 回弹改写要用它做「不回弹」的锚点）。 */
  function scopeLocalPos() {
    try {
      const g = window.game;
      const p = g && g.player;

      if (p && Array.isArray(p.pos) && p.pos.length === 3 && p.pos.every((v) => Number.isFinite(+v))) {
        return [+p.pos[0], +p.pos[1], +p.pos[2]];
      }
    } catch {

    }

    return null;
  }

  function scopeProbeAfter(key, m) {
    if (key === 'hp') {
      return { hp: m.hp };
    }

    if (key === 'pos') {
      return { p: m.p };
    }

    if (key === 'gun') {
      return { h: m.h };
    }

    if (key === 'atts') {
      return { a: m.a === undefined ? '(removed)' : m.a };
    }

    if (key === 'input') {
      const rows = Array.isArray(m.in) ? m.in : [];
      const last = rows.length ? rows[rows.length - 1] : null;

      return { flags: Array.isArray(last) ? last[3] : null };
    }

    if (key === 'stamp') {
      return { ts: m.ts };
    }

    return {};
  }

  /** 枪表键名（XZ.guns 的键），拿不到就退回常见枪。 */
  function scopeGunKeys() {
    try {
      const xz = self.XZ;
      const guns = xz && xz.guns;

      if (guns && typeof guns === 'object') {
        const keys = Object.keys(guns).filter((k) => /^[a-z0-9_]+$/i.test(k));

        if (keys.length) {
          return keys;
        }
      }
    } catch {

    }

    return ['pistol', 'smg', 'ar', 'ak', 'shotgun', 'sniper'];
  }

  /** 开火包五档（沿用上一轮的实现，原样抽出）。 */
  function scopeMutateFire(key, a, msg) {
    if (!msg.sh || typeof msg.sh !== 'object') {
      return msg;
    }

    const sh = msg.sh;
    const before = {
      o: Array.isArray(sh.o) ? sh.o.slice() : null,
      sp: sh.sp,
      n: sh.n,
      tk: sh.tk,
      d0: Array.isArray(sh.d) && Array.isArray(sh.d[0]) ? sh.d[0].slice() : null
    };

    if (key === 'origin' && Array.isArray(sh.o)) {
      const d0 = Array.isArray(sh.d) && Array.isArray(sh.d[0]) ? sh.d[0] : [0, 0, -1];
      const len = Math.hypot(d0[0], d0[1], d0[2]) || 1;
      const k = a || 3;

      sh.o = [
        sh.o[0] + d0[0] / len * k,
        sh.o[1] + d0[1] / len * k,
        sh.o[2] + d0[2] / len * k
      ];
    } else if (key === 'spread') {
      sh.sp = 0;
    } else if (key === 'index') {
      sh.n = (Number.isFinite(+sh.n) ? +sh.n : 0) + Math.max(1, Math.round(a) || 1);
    } else if (key === 'angle' && Array.isArray(sh.d)) {
      const rad = (a || 2) * Math.PI / 180;
      const ca = Math.cos(rad);
      const sa = Math.sin(rad);

      sh.d = sh.d.map((v) => (Array.isArray(v) && v.length >= 3
        ? [v[0] * ca - v[2] * sa, v[1], v[0] * sa + v[2] * ca]
        : v));
    } else if (key === 'tick') {
      sh.tk = (Number.isFinite(+sh.tk) ? +sh.tk : 0) - Math.max(1, Math.round(a) || 1);
    } else {
      return msg;
    }

    scope.probe.used += 1;
    scope.probe.frame = {
      preset: key,
      type: 'f',
      arg: a,
      before,
      after: { o: sh.o, sp: sh.sp, n: sh.n, tk: sh.tk }
    };

    return msg;
  }

  /** 对象级钩子：房间 SrvLink / P2P 链路都走这里，不触碰 WebSocket 原型。 */
  function scopeWrapLink(link, kind) {
    if (!link || link.__erosScope) {
      return false;
    }

    try {
      Object.defineProperty(link, '__erosScope', { value: true, configurable: true });
    } catch {
      return false;
    }

    const rawSend = link.send;

    if (typeof rawSend === 'function') {
      const wrapped = function erosclientScopeSend(msg) {
        try {
          // SrvLink 的帧编码后还要过房间 ws；ws 层已挂钩时由那一层统一记账，避免双计。
          const viaWs = !!(link.kinds && link.kinds.srv && scope.wire.hooked);

          if (!viaWs) {
            scopeOnOut(kind, msg);
          }

          const pr = scope.probe;

          // 下行档位（如 hurt）不吃上行帧，别把上膛浪费在自己的出站包上。
          if (pr.armed && kind !== 'mc' && scopePresetDir(pr.preset) !== 'down') {
            const t = scopeTypeOf(kind, msg);
            const target = scopePresetTarget(pr.preset);

            // 只改对象形态（SrvLink/P2PLink 收到的是明文对象，编码在它们内部完成）。
            // 预编码字符串（wa/so 旁路）一律跳过，绝不重排 JSON。
            if (t && target && t === target && msg && typeof msg === 'object' && !Array.isArray(msg)) {
              const used0 = pr.used;

              scopeMutate(pr.preset, pr.arg, msg);

              if (pr.used > used0) {
                pr.armed = false;
                pr.at = performance.now();
                pr.verdict = null;
              }
            }
          }
        } catch {

        }

        return rawSend.apply(this, arguments);
      };

      link.send = maskNative(wrapped, rawSend);
    }

    const rawIn = link.onMsg;

    if (typeof rawIn === 'function') {
      const wrappedIn = function erosclientScopeMsg(msg) {
        try {
          const next = scopeRewriteIn(kind, msg);

          if (next !== msg && arguments.length) {
            arguments[0] = next;
          }
        } catch {

        }

        return rawIn.apply(this, arguments);
      };

      link.onMsg = maskNative(wrappedIn, rawIn);
    }

    if (kind === 'p2p') {
      scope.chan.p2p = true;
    } else {
      scope.chan.room = true;
    }

    return true;
  }

  /** 原生 NetClient（生存/创造世界的 /ws）：包在实例上，原型不动。 */
  function scopeWrapMc(net) {
    const ws = net && net.ws;

    if (!ws || ws.__erosScopeMc) {
      return false;
    }

    try {
      Object.defineProperty(ws, '__erosScopeMc', { value: true, configurable: true });
    } catch {
      return false;
    }

    const rawMsg = ws.onmessage;

    if (typeof rawMsg === 'function') {
      ws.onmessage = function erosclientScopeMcIn(ev) {
        try {
          scopeRewriteIn('mc', ev && ev.data);
        } catch {

        }

        return rawMsg.apply(this, arguments);
      };
    }

    const rawSend = net.send;

    if (typeof rawSend === 'function') {
      const wrapped = function erosclientScopeMcSend(msg) {
        try {
          scopeOnOut('mc', msg);
        } catch {

        }

        return rawSend.apply(this, arguments);
      };

      net.send = maskNative(wrapped, rawSend);
    }

    scope.chan.mc = true;

    return true;
  }

  // ---------------------------------------------------------------------------
  // 房间 ws 层：预编码旁路（天梯局 / 2v2 服务端）
  //
  //   Xo() → ga()（g.match.gm 存在）→ wa() → JSON.stringify(cn(Wn.wire, frame))
  //        → Wn.out → Zn → ws.send("[" + 目标 + "," + 帧体 + "]")
  //   2v2 服务端只对 h 包走 so()，形态同上。
  //
  // 也就是说这两条路上的帧到 SrvLink 之前就已经「换名 + 字符串化」了，对象级钩子
  // 永远看不到。唯一可行的一层是房间 ws 的实例方法：解 → 改 → 重编回同一信封。
  //
  // 红线：WebSocket.prototype 一律不动（ACF 会比对原型上的 ws.send 是否仍是原生
  // 代码），只在实例上加自己的 send；构造函数用 Proxy 转发，prototype 仍是原生对象。
  // ---------------------------------------------------------------------------

  /** 拆 Zn 的 "[目标,帧体]" 信封；目标段原样保留，绝不重排。 */
  function scopeSplitEnvelope(text) {
    if (typeof text !== 'string' || text.charCodeAt(0) !== 91) {
      return null;
    }

    const last = text.length - 1;

    if (last < 3 || text.charCodeAt(last) !== 93) {
      return null;
    }

    let i = 1;
    let targets;

    if (text.charCodeAt(1) === 91) {
      let depth = 0;

      for (; i <= last; i += 1) {
        const c = text.charCodeAt(i);

        if (c === 91) {
          depth += 1;
        } else if (c === 93) {
          depth -= 1;

          if (depth === 0) {
            i += 1;
            break;
          }
        }
      }

      targets = text.slice(1, i);
    } else {
      const comma = text.indexOf(',');

      if (comma < 0) {
        return null;
      }

      targets = text.slice(1, comma);
      i = comma;
    }

    if (!targets || i + 1 >= last || text.charCodeAt(i) !== 44) {
      return null;
    }

    return { targets, body: text.slice(i + 1, last) };
  }

  /** 一次出站改写：解明文 → 记账 → 按需上膛 → 编码回原信封。不改就原样返回。 */
  function scopeRewriteWire(text) {
    if (typeof text !== 'string') {
      return text;
    }

    const env = scopeSplitEnvelope(text);

    if (!env) {
      return text;
    }

    let raw;

    try {
      raw = JSON.parse(env.body);
    } catch {
      return text;
    }

    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return text;
    }

    const tab = scopeTab();
    const keys = Object.keys(raw);
    const head = keys.length ? keys[0] : '';
    const rawT = typeof raw.t === 'string' ? raw.t : '';
    const dec = scopeDecode(tab, raw);
    const decT = typeof dec.t === 'string' ? dec.t : '';
    // 换名的帧顶层没有 t（类型键也被换掉了），解一遍才能认出来。
    const encoded = decT !== '' && SCOPE_TYPES.indexOf(decT) >= 0
      && SCOPE_TYPES.indexOf(rawT) < 0;

    // 首键长得像 token 却既不是字段也不是类型 → 构建串对不上，只记账、不改包。
    if (!encoded && !rawT && head.length === 3 && !tab.ek[head] && !tab.dt[head]) {
      scope.wire.miss += 1;
    }

    const plain = encoded ? dec : raw;
    const t = encoded ? decT : rawT;

    if (!t || t === 'join' || t === 'hello') {
      return text;
    }

    scope.wire.encoded = encoded;
    scope.wire.lastT = t;
    scope.wire.at = performance.now();

    // 记账放在这一层：预编码旁路的帧到不了 SrvLink，别处根本数不到。
    try {
      scopeOnOut('room', plain);
    } catch {

    }

    const pr = scope.probe;
    const target = scopePresetTarget(pr.preset);

    // 下行档位（hurt）只在 onMsg 侧生效，别让 ws 层把上行帧当成目标。
    if (!pr.armed || !target || t !== target || scopePresetDir(pr.preset) === 'down') {
      return text;
    }

    const used0 = pr.used;

    try {
      scopeMutate(pr.preset, pr.arg, plain);
    } catch {
      return text;
    }

    if (pr.used <= used0) {
      return text;
    }

    let body;

    try {
      // 换名房间要按表编回去；明文房间原样序列化（绝不把明文键也换名）。
      body = JSON.stringify(encoded ? scopeEncode(tab, plain) : plain);
    } catch {
      pr.used = used0;
      pr.frame = null;

      return text;
    }

    // 自校验：重编后再解一次，类型必须仍对得上；对不上就整帧放回原样，不发坏帧。
    try {
      const back = scopeDecode(tab, JSON.parse(body));

      if (!back || back.t !== t) {
        throw new Error('roundtrip');
      }
    } catch {
      pr.used = used0;
      pr.frame = null;
      scopeNote({ at: performance.now(), what: 'probe aborted', why: 'roundtrip', t });

      return text;
    }

    pr.armed = false;
    pr.at = performance.now();
    pr.verdict = null;
    scope.wire.rewritten += 1;
    scopeNote({ at: pr.at, what: 'probe fired', preset: pr.preset, via: 'wire', t });

    return '[' + env.targets + ',' + body + ']';
  }

  /** 下行改写：服务端/房主发给本侧的明文对象。记账与上膛都归一到这里。 */
  function scopeRewriteIn(kind, msg) {    if (!msg || (typeof msg !== 'object' && typeof msg !== 'string')) {
      return msg;
    }

    try {
      scopeOnIn(kind, msg);
    } catch {

    }

    // 字符串（MC 的 /ws 原始帧）与数组（[pid, 帧]）只记账，不改。
    if (typeof msg !== 'object' || Array.isArray(msg)) {
      return msg;
    }

    const pr = scope.probe;

    if (!pr.armed) {
      return msg;
    }

    const t = typeof msg.t === 'string' ? msg.t : '';

    // 只有声明 dir='down' 的档位才吃下行帧；上行档位到这儿一律放行。
    if (!t || scopePresetDir(pr.preset) !== 'down' || t !== scopePresetTarget(pr.preset)) {
      return msg;
    }

    const used0 = pr.used;

    try {
      scopeMutate(pr.preset, pr.arg, msg);
    } catch {
      return msg;
    }

    if (pr.used > used0) {
      pr.armed = false;
      pr.at = performance.now();
      pr.verdict = null;
      scope.wire.inRewritten += 1;
      scopeNote({ at: pr.at, what: 'probe fired', preset: pr.preset, via: 'down', t });
    }

    return msg;
  }

  /** 只给房间 ws 实例加 own 的 send，原型一律不动。 */
  function scopeWatchWs(ws, url) {
    if (!ws || ws.__erosScopeWs || typeof ws.send !== 'function') {
      return false;
    }

    if (String(url || '').indexOf('/room') < 0) {
      return false;
    }

    try {
      Object.defineProperty(ws, '__erosScopeWs', { value: true, configurable: true });
    } catch {
      return false;
    }

    const rawSend = ws.send;

    ws.send = maskNative(function erosclientScopeWsSend(data) {
      try {
        const next = scopeRewriteWire(data);

        if (next !== data) {
          arguments[0] = next;
        }
      } catch {

      }

      return rawSend.apply(this, arguments);
    }, rawSend);

    // 下行：天梯局的 shp/sb 到这一层同样是「换名后的字符串」，只有实例的 onmessage
    // 能看到原文。这里在实例上挂 own 访问器，等游戏自己赋值时再包一层 ——
    // 真正的派发仍然交给原型上的原生 setter（只读一次描述符，不改它）。
    try {
      let handler = null;
      let nativeSet = null;

      try {
        const desc = Object.getOwnPropertyDescriptor(WebSocket.prototype, 'onmessage');

        nativeSet = desc && desc.set;
      } catch {

      }

      Object.defineProperty(ws, 'onmessage', {
        configurable: true,
        enumerable: true,
        get() {
          return handler;
        },
        set(fn) {
          if (typeof fn !== 'function') {
            handler = fn;

            if (nativeSet) {
              nativeSet.call(ws, fn);
            }

            return;
          }

          handler = maskNative(function erosclientScopeWsIn(ev) {
            let out = ev;

            try {
              const data = ev && ev.data;
              const next = scopeRewriteWireIn(data);

              if (next !== data) {
                try {
                  out = new MessageEvent('message', { data: next });
                } catch {
                  out = { data: next, type: 'message', target: ws, currentTarget: ws };
                }
              }
            } catch {

            }

            return fn.call(this, out);
          }, fn);

          if (nativeSet) {
            nativeSet.call(ws, handler);
          }
        }
      });
    } catch {

    }

    scope.wire.hooked = true;
    scope.chan.room = true;
    scopeNote({ at: performance.now(), what: 'room ws hooked' });

    return true;
  }

  /**
   * 下行预编码帧改写：["+pid+","+body+"] 或裸帧，解 → 记账 → 上膛则改 → 编回。
   * 只处理 dir=down 的档位（srvhp / srvpos），上膛状态一次即清。
   */
  function scopeRewriteWireIn(text) {
    if (typeof text !== 'string' || text.charCodeAt(0) !== 123 && text.charCodeAt(0) !== 91) {
      return text;
    }

    let raw;

    try {
      raw = JSON.parse(text);
    } catch {
      return text;
    }

    if (!raw || typeof raw !== 'object') {
      return text;
    }

    const wrapped = Array.isArray(raw);
    const frame = wrapped ? raw[1] : raw;

    if (!frame || typeof frame !== 'object' || Array.isArray(frame)) {
      return text;
    }

    const tab = scopeTab();
    const keys = Object.keys(frame);
    // 换名帧的键几乎全是 3 字符 token；要求「多数键能查表」才判定为编码帧，
    // 避免明文帧里恰好有一个键撞上 token 时被误当编码（shp/sb 的类型值本身不在类型表里）。
    const hitKeys = keys.filter((k) => !!tab.dk[k]).length;
    const encoded = keys.length > 0 && hitKeys >= Math.max(2, Math.ceil(keys.length * 0.6));
    const plain = encoded ? scopeDecode(tab, frame) : frame;
    const t = typeof plain.t === 'string' ? plain.t : '';

    if (!t) {
      return text;
    }

    // 单帧（非 [pid, 帧] 形态）到不了 SrvLink.onMsg，记账只能在这里做。
    if (!wrapped) {
      try {
        scopeOnIn('room', plain);
      } catch {

      }
    }

    const pr = scope.probe;
    const target = scopePresetTarget(pr.preset);

    // 上行档位不吃下行帧。
    if (!pr.armed || !target || t !== target || scopePresetDir(pr.preset) !== 'down') {
      return text;
    }

    const used0 = pr.used;

    try {
      scopeMutate(pr.preset, pr.arg, plain);
    } catch {
      return text;
    }

    if (pr.used <= used0) {
      return text;
    }

    let body;

    try {
      body = JSON.stringify(encoded ? scopeEncode(tab, plain) : plain);
      const back = scopeDecode(tab, JSON.parse(body));

      if (!back || back.t !== t) {
        throw new Error('roundtrip');
      }
    } catch {
      pr.used = used0;
      pr.frame = null;
      scopeNote({ at: performance.now(), what: 'probe aborted', why: 'roundtrip-in', t });

      return text;
    }

    pr.armed = false;
    pr.at = performance.now();
    pr.verdict = null;
    scope.wire.inRewritten += 1;
    scopeNote({ at: pr.at, what: 'probe fired', preset: pr.preset, via: 'down-wire', t });

    return wrapped ? '[' + JSON.stringify(raw[0]) + ',' + body + ']' : body;
  }

  /** Proxy 转发构造：prototype 仍是原生对象，只捕获 /room 的连接实例。 */
  function scopeHookWsCtor() {
    if (scope.wire.ctor) {
      return true;
    }

    const Native = self.WebSocket;

    if (typeof Native !== 'function' || Native.__erosScopeCtor) {
      return false;
    }

    let proxy;

    try {
      proxy = new Proxy(Native, {
        construct(Target, args, newTarget) {
          const ws = Reflect.construct(Target, args, newTarget === proxy ? Target : newTarget);

          try {
            scopeWatchWs(ws, args && args[0]);
          } catch {

          }

          return ws;
        }
      });

      Object.defineProperty(proxy, '__erosScopeCtor', { value: true, configurable: true });
    } catch {
      return false;
    }

    try {
      self.WebSocket = proxy;
    } catch {
      return false;
    }

    scope.wire.ctor = true;
    scopeNote({ at: performance.now(), what: 'WebSocket ctor proxied' });

    return true;
  }

  // 档位顺序即面板枚举下标，已有 0..12 不能动，新档位只能往后追加。
  // type = 目标帧类型（f 开火 / s 状态 / h 命中宣称 / hurt 房主伤害 / drop 客机丢物 / hit 客机命中）；
  // dir  = 上膛后消费的方向：up 上行（骗服务端）、down 下行（不信服务端）。
  const SCOPE_PRESETS = [
    'Off', 'origin', 'spread', 'index', 'angle', 'tick',
    'hp', 'pos', 'gun', 'atts', 'input', 'stamp', 'hit',
    'hurt', 'stack', 'judge', 'srvhp', 'srvpos'
  ];

  const SCOPE_PRESET_META = {
    off: { type: '', dir: 'up', label: 'Off', note: '不上膛' },
    origin: { type: 'f', dir: 'up', label: 'Fire Origin', note: '枪口起点沿弹道前移 N 格' },
    spread: { type: 'f', dir: 'up', label: 'Fire Spread', note: 'sh.sp 归零（宣称零散布）' },
    index: { type: 'f', dir: 'up', label: 'Shot Index', note: 'sh.n 跳号 N' },
    angle: { type: 'f', dir: 'up', label: 'Fire Angle', note: '整条弹道转 N 度' },
    tick: { type: 'f', dir: 'up', label: 'Shot Tick', note: 'shtk 回拨 N tick' },
    hp: { type: 's', dir: 'up', label: 'Self HP', note: 's.hp 改报 N（默认 20，测 shp 是否纠正）' },
    pos: { type: 's', dir: 'up', label: 'Self Pos', note: 's.p 沿朝向前移 N 格（默认 2，<4 避开 snap）' },
    gun: { type: 's', dir: 'up', label: 'Held Gun', note: 's.h 改称另一把枪（N = 枪表下标）' },
    atts: { type: 's', dir: 'up', label: 'Attachments', note: '删掉 s.a 配件串（测配件宣称是否被校验）' },
    input: { type: 's', dir: 'up', label: 'Input Flags', note: 's.in 末行 flags 置位（默认 8192 瞄准）' },
    stamp: { type: 's', dir: 'up', label: 'Stamp', note: 's.ts 回拨 N 毫秒（默认 200）' },
    hit: { type: 'h', dir: 'up', label: 'Hit Damage', note: 'h.dmg 改报 N（默认 999，测 2× 伤害夹）' },
    hurt: { type: 'hurt', dir: 'down', label: 'Host Hurt', note: 'P2P 下行 hurt.dmg 改 N（默认 0 = 本机不吃伤害）' },
    stack: { type: 'drop', dir: 'up', label: 'Drop Stack', note: 'P2P 上行 drop.stack.count 改 N（默认 64）' },
    judge: { type: 'hit', dir: 'up', label: 'Host Judge', note: 'P2P 上行 hit.dmg 改报 N（默认 1，测房主 ≤99 夹值与距离/攻速）' },
    srvhp: { type: 'shp', dir: 'down', label: 'Server HP', note: '天梯局下行 shp.hp 改 N（默认 999 = 服务端纠血失效）' },
    srvpos: { type: 'sb', dir: 'down', label: 'Server Snap', note: '天梯局下行 sb.p 改成本机坐标（N > 0 抬升 N 格，默认不回弹）' }
  };

  function scopePresetName(idx, fallback) {
    const n = Number(idx);
    const i = Number.isFinite(n) ? Math.max(0, Math.min(SCOPE_PRESETS.length - 1, Math.round(n))) : 0;

    return SCOPE_PRESETS[i] || fallback || 'Off';
  }

  /** 档位 → 目标帧类型；'Off'/未知 返回 ''。 */
  function scopePresetTarget(preset) {
    const meta = SCOPE_PRESET_META[String(preset || 'off').toLowerCase()];

    return meta ? meta.type : '';
  }

  /** 档位 → 消费方向：up 上行 / down 下行。 */
  function scopePresetDir(preset) {
    const meta = SCOPE_PRESET_META[String(preset || 'off').toLowerCase()];

    return meta ? (meta.dir || 'up') : 'up';
  }

  function scopePresetLabel(preset) {
    const meta = SCOPE_PRESET_META[String(preset || 'off').toLowerCase()];

    return meta ? meta.label : String(preset || 'Off');
  }

  function stepServerScope(g) {
    if (!on('serverscope')) {
      scope.hud = null;
      // 关闭模块即下膛：ws 钩子一旦挂上就摘不干净，至少保证它不再改包。
      scope.probe.armed = false;

      return;
    }

    scope.started = true;

    // 必须先挂构造函数再进房：房间 ws 一旦建好就拿不到实例了（Wn.ws 在闭包里）。
    // 中途开启的情况靠重新进房，__erosclientNet.watch() 会返回当前是否已捕获。
    try {
      scopeHookWsCtor();
    } catch {

    }

    // 面板枚举下发的是下标（Off/Fire Origin/Fire Spread/Shot Index/Fire Angle/Shot Tick）。
    // 这里只做「选档」；真正开火必须由 __erosclientNet.arm() 手动上膛，避免循环改包。
    if (!scope.probe.armed) {
      const preset = scopePresetName(num('serverscope', 'probe', 0));

      if (preset !== scope.probe.preset) {
        scope.probe.preset = preset;
        scope.probe.type = scopePresetTarget(preset);
        scopeNote({ at: performance.now(), what: 'probe selected', preset });
      }
    }

    try {
      if (g && g.link) {
        scopeWrapLink(g.link, (g.match && g.match.srv) ? 'room' : 'p2p');
      }

      if (g && g.links && typeof g.links.forEach === 'function') {
        g.links.forEach((link) => {
          scopeWrapLink(link, (g.match && g.match.srv) ? 'room' : 'p2p');
        });
      }

      if (g && g.net) {
        scopeWrapMc(g.net);
      }

      if (g && g.p2pGuest && typeof g.p2pGuest.onMsg === 'function') {
        const guest = g.p2pGuest;

        if (!guest.__erosScopeGuest) {
          Object.defineProperty(guest, '__erosScopeGuest', { value: true, configurable: true });
          scopeWrapLink(guest, 'p2p');
        }
      }

      // 房主侧是两参签名 LocalHost.onMsg(peer, frame)：帧在第二个参数上。
      // 不在这里适配的话，房主收客机的 hit/drop 永远看不到，探针也不会响。
      if (g && g.p2pHost && typeof g.p2pHost.onMsg === 'function') {
        const host = g.p2pHost;

        if (!host.__erosScopeHost) {
          Object.defineProperty(host, '__erosScopeHost', { value: true, configurable: true });

          const rawHostIn = host.onMsg;

          host.onMsg = maskNative(function erosclientScopeHostMsg(peer, frame) {
            try {
              const next = scopeRewriteIn('p2p', frame);

              if (next !== frame && arguments.length > 1) {
                arguments[1] = next;
              }
            } catch {

            }

            return rawHostIn.apply(this, arguments);
          }, rawHostIn);
        }
      }
    } catch {

    }

    scope.sample(g);
  }

  scope.sample = function sample(g) {
    const now = performance.now();

    if (!scope.rate.at) {
      scope.rate.at = now;
      scope.rate.outN = scope.frames.out;
      scope.rate.inN = scope.frames.in;
    }

    const el = now - scope.rate.at;

    if (el >= 500) {
      scope.rate.out = Math.round((scope.frames.out - scope.rate.outN) * 1000 / el);
      scope.rate.in = Math.round((scope.frames.in - scope.rate.inN) * 1000 / el);
      scope.rate.at = now;
      scope.rate.outN = scope.frames.out;
      scope.rate.inN = scope.frames.in;
    }

    const corr = scope.corr;
    const total = corr.shp + corr.sb + corr.sdead + corr.fog + corr.err + corr.kick + corr.flag;
    const rtt = scope.rtt.length ? scope.rtt.slice().sort((a, b) => a - b)[scope.rtt.length >> 1] : null;
    const pr = scope.probe;

    if (pr.at && !pr.verdict && now - pr.at > 4000) {
      pr.verdict = 'accepted';
    }

    scope.hud = {
      at: now,
      chan: scope.chan.room ? 'room' : (scope.chan.p2p ? 'p2p' : (scope.chan.mc ? 'mc' : 'idle')),
      // ws 层旁路状态：no 未接管 / wait 接管了还没进房 / enc 帧是换名后取的 / plain 明文
      wire: scope.wire.hooked
        ? (scope.wire.encoded === null
          ? 'wait'
          : (scope.wire.encoded ? 'enc' : (scope.wire.miss ? 'seed?' : 'plain')))
        : 'no',
      mode: (g && g.match && g.match.mode) ? String(g.match.mode) : 'local',
      srv: !!(g && g.match && g.match.srv),
      inMatch: !!(g && g.match),
      out: scope.rate.out,
      in: scope.rate.in,
      rtt,
      corr: total,
      corrDetail: { shp: corr.shp, sb: corr.sb, sdead: corr.sdead, fog: corr.fog, err: corr.err, kick: corr.kick },
      seed: scope.shots.seed,
      shotN: scope.shots.lastN,
      gaps: scope.shots.gaps,
      sent: scope.shots.sent,
      claims: scopeClaimView(),
      probe: pr.preset && pr.preset !== 'Off'
        ? {
          preset: pr.preset,
          label: scopePresetLabel(pr.preset),
          type: scopePresetTarget(pr.preset),
          dir: scopePresetDir(pr.preset),
          armed: pr.armed,
          used: pr.used,
          verdict: pr.verdict
        }
        : null,
      hp: scope.hp,
      p2p: { hurt: scope.p2p.hurt, dmg: scope.p2p.dmg, give: scope.p2p.give },
      inRewritten: scope.wire.inRewritten
    };

    return scope.hud;
  };

  function scopeSnapshot() {
    try {
      scope.sample(window.game || null);
    } catch {

    }

    return {
      chan: Object.assign({}, scope.chan),
      frames: Object.assign({}, scope.frames),
      rate: { out: scope.rate.out, in: scope.rate.in },
      types: { out: Object.assign({}, scope.types.out), in: Object.assign({}, scope.types.in) },
      rtt: scope.rtt.slice(),
      corr: Object.assign({}, scope.corr),
      shots: Object.assign({}, scope.shots),
      claims: scopeClaimView(),
      hp: scope.hp,
      probe: Object.assign({}, scope.probe),
      last: Object.assign({}, scope.last),
      log: scope.log.slice(),
      wire: {
        seed: scope.seed,
        ready: !!scope.tab,
        ctor: scope.wire.ctor,
        hooked: scope.wire.hooked,
        encoded: scope.wire.encoded,
        rewritten: scope.wire.rewritten,
        inRewritten: scope.wire.inRewritten,
        miss: scope.wire.miss,
        lastT: scope.wire.lastT
      },
      p2p: { hurt: scope.p2p.hurt, dmg: scope.p2p.dmg, give: scope.p2p.give }
    };
  }

  // 上行帧的逐字段信任面：v = 判定口径。
  // trusted 直接采信 / clamp 有夹值 / dedupe 只有去重 / sequence 只查序号 /
  // recompute 服务端复算 / relay 只转发 / host 只在房主侧生效 / server 服务端专属。
  const SCOPE_UPLINK = [
    { t: 's', f: 'q', v: 'dedupe', n: '序号：接收方按 q 去重并记丢包（jo），跳号只累加 qLost' },
    { t: 's', f: 'ts', v: 'buffer', n: '抖动缓冲的基准时间，改它等于改对方的插值时钟（offW/jpk/ndel）' },
    { t: 's', f: 'p', v: 'trusted', n: '位姿直接赋值；只有 >4 格跳变才 snap（jo）' },
    { t: 's', f: 'y/pi', v: 'trusted', n: '朝向直接采用，无角速度约束' },
    { t: 's', f: 'sn/sl/ln', v: 'cosmetic', n: '潜行/滑铲/倾斜，纯姿态' },
    { t: 's', f: 'hp', v: 'half', n: '800ms 内被命中过才取 min，其余直接覆盖（yr）' },
    { t: 's', f: 'h', v: 'trusted', n: '手持枪 id，只查 keys 表，不校验是否真的持有（So）' },
    { t: 's', f: 'a', v: 'trusted', n: '配件串 ≤30 字符，原样写进 heldAtts' },
    { t: 's', f: 'dn', v: 'trusted', n: '自称倒地即让对方判 dead' },
    { t: 's', f: 'in', v: 'server', n: '输入缓冲 60 行，"in" 不在改名表内，原样上行' },
    { t: 's', f: 'ms', v: 'cosmetic', n: '蹲/滑/自动跳设置，对方只读不用' },
    { t: 'h', f: 'dmg', v: 'clamp', n: '夹到 2× 基础伤害、30 次/秒（Fr）' },
    { t: 'h', f: 'k', v: 'round', n: '必须是本回合轮换枪或近战，否则整包丢弃' },
    { t: 'h', f: 'o/d/at', v: 'effect', n: '只喂命中特效与弹道渲染' },
    { t: 'h', f: 'pt', v: 'effect', n: '部位，只影响颜色与音效' },
    { t: 'h', f: 'hs', v: 'ignore', n: '不参与伤害判定，仅护甲与 UI' },
    { t: 'h', f: 'hq', v: 'self', n: '序号由自己生成，只在同一发送者内去重' },
    { t: 'h', f: 'to', v: 'gate', n: '2v2 只对指定 pid 生效' },
    { t: 'zh', f: 'dmg', v: 'clamp', n: '走同一个 Fr，夹 2×' },
    { t: 'zb', f: 'dmg', v: 'clamp60', n: '房主夹 0–60' },
    { t: 'zd', f: 'by/k/hs', v: 'trusted', n: '机器人判死，by 直接记击杀' },
    { t: 'zr', f: '-', v: 'trusted', n: '机器人复活' },
    { t: 'f', f: 'sh.d', v: 'recompute', n: '按 ss 种子复算 ways()' },
    { t: 'f', f: 'sh.n', v: 'sequence', n: '必须严格 +1，跳号即脱同步' },
    { t: 'f', f: 'sh.o/sp/y/pi/am', v: 'weak', n: '自报，只在有对账证据处受限' },
    { t: 'k', f: 'w', v: 'cosmetic', n: '刀挥左右手' },
    { t: 'gb', f: 'p', v: 'trusted', n: '玻璃破碎坐标，接收方直接 setBlock(0)，无距离校验' },
    { t: 'bz', f: '*', v: 'trusted', n: '队内广播全文：阶段/比分/每人钱与装备/出生点；接收方不校验发送者' },
    { t: 'r', f: 'ph/i/res/left', v: 'host', n: '只有房主推进生效' },
    { t: 'pq/pa/pr', f: '-', v: 'negotiate', n: '暂停协商' },
    { t: 'pz', f: 'ms', v: 'clamp30s', n: '暂停时长夹 30 秒' },
    { t: 'dq/da/dr', f: '-', v: 'negotiate', n: '求和协商' },
    { t: 'gg', f: '-', v: 'host', n: '认输，房主结算' },
    { t: 'dead', f: 'by/hs/hn/bp', v: 'trusted', n: 'by 无 srv 即记击杀，hn 决定 trade 归属' },
    { t: 'ready', f: 'sync', v: 'gated', n: '仅 wait/第 0 局能推比赛进度（er）' },
    { t: 'bye/back', f: '-', v: 'trusted', n: '掉线/回线标记' },
    { t: 'lat', f: 'v', v: 'trusted', n: '对方延迟表原样存进 g.latAll' },
    { t: 'hi', f: 'v/name/skin/gp', v: 'friend', n: '好友局皮肤名片，只做正则夹' },
    { t: 'fin', f: 'to/k', v: 'cosmetic', n: '终结演出' },
    { t: 'sb', f: 'p', v: 'server', n: '位置回弹：只出现在下行，客户端没有上行点' },
    { t: 'fx', f: 'h.fx', v: 'effect', n: '词表占位，实际作为 h 包上的 fx 字段出现（命中/终结编号）' },
    // P2P 客机 → 房主：房主就是服务端，口径按房主代码算（js/p2p.js）
    { ch: 'p2p', t: 'hit', f: 'dmg/id/kb/kind', v: 'host-clamp', n: '房主 AntiCheat.p2pHit 夹 ≤99 + 距离/攻速；无视线、无弹道复算' },
    { ch: 'p2p', t: 'drop', f: 'stack/pos', v: 'host-id', n: '房主只校验 ITEMS[id] 存在，数量与位置不验' },
    { ch: 'p2p', t: 'state', f: 'pos/yaw/held', v: 'host', n: '客机位姿，房主做移动检测' }
  ];

  const SCOPE_DOWNLINK = [
    { t: 'shp', f: 'hp', v: 'server', n: '服务端判定的血量，直接覆盖本地' },
    { t: 'sb', f: 'p', v: 'server', n: '位置回弹' },
    { t: 'sdead', f: 'by/hs', v: 'server', n: '判死与击杀归属' },
    { t: 'r', f: 'ph/res/left', v: 'server', n: '回合阶段与结果' },
    { t: 'in', f: 'ss/w', v: 'server', n: '授权种子与 wire 表开关' },
    { t: 'fog', f: '*', v: 'server', n: '视野裁剪' },
    { t: 'err', f: 'why', v: 'server', n: '服务端拒绝原因' },
    { t: 'kick', f: 'reason', v: 'server', n: '踢出' },
    // P2P：房主就是服务端，下面这几条是客机本地唯一的信息来源
    { ch: 'p2p', t: 'hurt', f: 'dmg/kind', v: 'host-raw', n: '客机直接 s.hurt(dmg)，没有夹值、没有距离与视线（p2p.js case "hurt"）' },
    { ch: 'p2p', t: 'give', f: 'stack', v: 'host', n: '房主塞物品，客机走 knownStack 过滤 ID 后入包' },
    { ch: 'p2p', t: 'E', f: 'list[]', v: 'host', n: '实体快照：位置/朝向/手持/护甲/血量表现，只发 64 格内' },
    { ch: 'p2p', t: 'kicked/closed', f: 'reason', v: 'host', n: '被动离房，无本地处置空间' }
  ];

  /** 服务端权威面速查表：给面板/控制台一个稳定的「哪些字段被信任」口径。 */
  function scopeUplink() {
    const rows = SCOPE_UPLINK.map((r) => ({
      ch: r.ch || 'mac',
      dir: 'up',
      t: r.t,
      field: r.f,
      verdict: r.v,
      note: r.n
    }));

    const seen = Object.create(null);

    for (const r of SCOPE_UPLINK) {
      for (const one of String(r.t).split('/')) {
        seen[one] = true;
      }
    }

    const covered = SCOPE_TYPES.filter((t) => seen[t]);

    rows.coverage = {
      types: covered.length,
      vocabulary: SCOPE_TYPES.length,
      missing: SCOPE_TYPES.filter((t) => !seen[t]),
      extra: Object.keys(seen).filter((t) => SCOPE_TYPES.indexOf(t) < 0)
    };

    return rows;
  }

  function scopeTrustMap() {
    return scopeUplink().concat(SCOPE_DOWNLINK.map((r) => ({
      ch: r.ch || 'mac',
      dir: 'down',
      t: r.t,
      field: r.f,
      verdict: r.v,
      note: r.n
    })));
  }

  try {
    window.__erosclientNet = {
      snapshot: scopeSnapshot,
      hud: () => scope.hud,
      /**
       * 预编码旁路的落地状态。天梯局（gm）与 2v2 服务端的 h 包只走房间 ws，
       * 必须先接管构造函数、再进房，才能拿到 ws 实例。
       */
      watch() {
        let ok = false;

        try {
          ok = scopeHookWsCtor();
        } catch {

        }

        return {
          ctor: scope.wire.ctor,
          hooked: scope.wire.hooked,
          encoded: scope.wire.encoded,
          rewritten: scope.wire.rewritten,
          inRewritten: scope.wire.inRewritten,
          miss: scope.wire.miss,
          lastT: scope.wire.lastT,
          p2p: { hurt: scope.p2p.hurt, dmg: scope.p2p.dmg, give: scope.p2p.give },
          note: ok
            ? (scope.wire.hooked
              ? (scope.wire.miss ? '已挂钩，但帧名对不上：用 __erosclientNet.seed() 换构建串' : '房间 ws 已挂钩，预编码帧可见')
              : '构造已接管，进房后自动挂钩')
            : '接管失败：可能已被别的脚本包过，或本页没有 WebSocket'
        };
      },
      trust: scopeTrustMap,
      uplink: scopeUplink,
      claims() {
        scopeClaimView().total = scope.frames.out;

        return scopeClaimView();
      },
      presets() {
        return SCOPE_PRESETS.map((name, idx) => ({
          idx,
          name,
          type: scopePresetTarget(name),
          dir: scopePresetDir(name),
          label: scopePresetLabel(name),
          note: (SCOPE_PRESET_META[name.toLowerCase()] || {}).note || ''
        }));
      },
      types(kind) {
        const side = kind === 'out' ? scope.types.out : scope.types.in;
        const rows = Object.keys(side).map((k) => ({ t: k, n: side[k] }));

        rows.sort((a, b) => b.n - a.n);

        return rows.slice(0, 30);
      },
      reset() {
        scope.frames.out = 0;
        scope.frames.in = 0;
        scope.frames.bytesOut = 0;
        scope.frames.bytesIn = 0;
        scope.types.out = Object.create(null);
        scope.types.in = Object.create(null);
        scope.rtt.length = 0;
        scope.corr = { shp: 0, sb: 0, sdead: 0, fog: 0, err: 0, kick: 0, flag: 0, round: 0, fin: 0 };
        scope.shots = { sent: 0, seed: scope.shots.seed, lastN: null, gaps: 0, accepted: 0 };
        scope.claims = {
          s: 0, h: 0, f: 0, bz: 0, gb: 0, dead: 0, r: 0, k: 0,
          hDmg: 0, hMax: 0, hHead: 0, hqGap: 0, hqLast: null,
          hpMin: null, hpMax: null, held: null, atts: 0, inRows: 0, qGap: 0, qLast: null,
          lastPos: null
        };
        scope.log.length = 0;
        scope.wire.rewritten = 0;
        scope.wire.inRewritten = 0;
        scope.wire.miss = 0;
        scope.p2p = { hurt: 0, dmg: 0, give: 0 };

        return true;
      },
      seed(v) {
        if (typeof v === 'string' && v) {
          scope.seed = v;
          scope.tab = null;
          scopeTab();
        }

        return scope.seed;
      },
      wire(seed) {
        const tab = scopeTable(seed || scope.seed);
        return {
          seed: seed || scope.seed,
          encode: (msg) => scopeEncode(tab, msg),
          decode: (msg) => scopeDecode(tab, msg),
          field: (name) => tab.ek[name] || null,
          type: (name) => tab.et[name] || null
        };
      },
      arm(preset, arg) {
        const key = String(preset || 'origin').toLowerCase();
        const meta = SCOPE_PRESET_META[key];

        if (!meta || !meta.type) {
          return { ok: false, why: '未知档位: ' + preset, presets: SCOPE_PRESETS.slice() };
        }

        scope.probe.preset = key;
        scope.probe.type = meta.type;
        scope.probe.dir = meta.dir || 'up';
        scope.probe.arg = Number.isFinite(+arg) ? +arg : 0;
        scope.probe.armed = true;
        scope.probe.at = 0;
        scope.probe.verdict = null;
        scope.probe.frame = null;

        return {
          ok: true,
          preset: key,
          type: meta.type,
          dir: scope.probe.dir,
          arg: scope.probe.arg,
          label: meta.label,
          note: meta.note
        };
      },
      disarm() {
        scope.probe.armed = false;
        scope.probe.preset = null;
        scope.probe.type = '';
        scope.probe.dir = 'up';

        return true;
      },
      probe: () => Object.assign({}, scope.probe)
    };
  } catch {

  }

  // ---------------------------------------------------------------------------
  // ESP 覆盖层
  // ---------------------------------------------------------------------------

  function project(g, point, out) {
    const p = g.player;
    // 第三人称时相机在身后，用 renderer.camPos 才是真实视点
    const camPos = g.renderer && g.renderer.camPos;
    const eye = (Number(g.perspective) !== 0 && Array.isArray(camPos))
      ? [camPos[0], camPos[1], camPos[2]]
      : eyeOf(p);
    const cp = Math.cos(p.pitch);
    const sp = Math.sin(p.pitch);
    const cy = Math.cos(p.yaw);
    const sy = Math.sin(p.yaw);
    const fx = -sy * cp;
    const fy = sp;
    const fz = -cy * cp;
    const rx = cy;
    const rz = -sy;
    const ux = -rz * fy;
    const uy = rz * fx - rx * fz;
    const uz = rx * fy;
    const dx = point[0] - eye[0];
    const dy = point[1] - eye[1];
    const dz = point[2] - eye[2];
    const depth = dx * fx + dy * fy + dz * fz;

    if (depth <= 0.05) {
      return false;
    }

    const fov = g.curFov || (g.settings && g.settings.fov) || 70;
    const tanHalf = Math.tan(fov * Math.PI / 360);
    const aspect = (window.innerWidth || 16) / (window.innerHeight || 9);

    out.x = (dx * rx + dz * rz) / depth / (tanHalf * aspect);
    out.y = (dx * ux + dy * uy + dz * uz) / depth / tanHalf;

    return true;
  }

  /**
   * 世界叠加总渲染器
   *
   * ESP / Nametags / Tracers / Skeleton / HeadCircle / HealthText / ItemESP
   * 走同一层 DOM，每帧只重写一次 innerHTML，避免各自刷。
   * FovCircle / HitMarker / Breadcrumbs 是屏幕空间元素，一并放这里。
   */
  function stepESP(g) {
    if (!ensureOverlay()) {
      return;
    }

    const ids = ['esp', 'esp2d', 'nametags', 'tracers', 'skeleton', 'headcircle',
      'healthtext', 'itemesp', 'fovcircle', 'hitmarker', 'breadcrumbs', 'blockhighlight'];

    let any = false;

    for (let i = 0; i < ids.length; i += 1) {
      if (on(ids[i])) {
        any = true;
        break;
      }
    }

    if (!any) {
      if (overlay.__on) {
        overlay.innerHTML = '';
        overlay.__on = false;
        overlay.__last = '';
      }

      return;
    }

    if (!inWorld(g)) {
      return;
    }

    const p = g.player;

    if (!p || !p.pos) {
      return;
    }

    // 命中反馈：包一次 attack 记录时刻
    if (!g.__erosclientHitHooked && typeof g.attack === 'function') {
      g.__erosclientHitHooked = true;
      const rawAttack = g.attack;
      g.attack = function () {
        const ret = rawAttack.apply(this, arguments);
        store.hitAt = performance.now();
        return ret;
      };
    }

    const cv = (g.renderer && g.renderer.canvas) || document.querySelector('canvas');
    const rect = cv && cv.getBoundingClientRect
      ? cv.getBoundingClientRect()
      : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    const W = rect.width || window.innerWidth;
    const H = rect.height || window.innerHeight;
    const OX = rect.left || 0;
    const OY = rect.top || 0;

    // ESP2D 已并入 ESP：两套方框渲染共用下面这一层
    const mainId = 'esp';
    const espOn = on('esp');
    const range = Math.max(
      num(mainId, 'range', 64),
      num('nametags', 'range', 64),
      num('tracers', 'range', 64),
      num('skeleton', 'range', 64),
      num('headcircle', 'range', 64),
      num('healthtext', 'range', 64)
    );

    const pool = targets(g, range);

    /* ── 2D ESP（Rise 移植）：10 项参数由 riseSync('esp2d') 下发并合入 S.esp2d。
       全部只在拿到真实血量 / 护甲 / 实体类型后才绘制，不产出占位数字。 */
    const e2On = on('esp2d');
    const e2Raw = S.esp2d || {};
    /* 两条下发通道的键名不同：ui-bridge 快照发 riseEsp*（枚举已转下标），
       riseSync 发短键（枚举为字符串）。这里统一取值并兼容数字/字符串枚举。 */
    const e2 = (k, riseKey, fb) => {
      const v = e2Raw[k] !== undefined && e2Raw[k] !== null ? e2Raw[k] : e2Raw[riseKey];
      return v === undefined || v === null ? fb : v;
    };
    const e2Enum = (k, riseKey, vals, fb) => {
      const v = e2(k, riseKey, fb);

      if (typeof v === 'number' && Number.isFinite(v)) {
        return vals[v] !== undefined ? vals[v] : fb;
      }

      const s = String(v);

      return vals.indexOf(s) >= 0 ? s : fb;
    };
    const e2Box = e2Enum('box', 'riseEspBox', ['Normal', 'CS', 'None'], 'Normal');
    const e2Hp = e2Enum('health', 'riseEspHp', ['Health', 'Standard', 'Gradient', 'None'], 'Health');
    const e2Armor = Boolean(e2('armor', 'riseEspArmor', false));
    const e2OnlyTarget = Boolean(e2('targets', 'riseEspTargets', false));
    const e2Glow = Boolean(e2('glow', 'riseEspGlow', false));
    const e2Player = Boolean(e2('player', 'riseEspPlayer', true));
    const e2Invis = Boolean(e2('invisibles', 'riseEspInvis', false));
    const e2Animals = Boolean(e2('animals', 'riseEspAnimals', false));
    const e2Mobs = Boolean(e2('mobs', 'riseEspMobs', false));
    const e2Team = Boolean(e2('teammates', 'riseEspTeam', true));
    let e2Focus = null;

    try {
      e2Focus = g.targetEntity || (window.ErosClientAuraTarget && window.ErosClientAuraTarget.ent) || null;
    } catch (_) {}

    const e2Allow = (e, ally) => {
      if (!e2On) {
        return false;
      }

      if (e2OnlyTarget && (!e2Focus || e2Focus !== e)) {
        return false;
      }

      if (ally && !e2Team) {
        return false;
      }

      if (!ally && isPlayer(e, p) && !e2Player) {
        return false;
      }

      if (e.invisible === true && !e2Invis) {
        return false;
      }

      const kind = String(e.kind || e.type || e.mobType || '').toLowerCase();

      if (kind && /animal|pig|cow|sheep|chicken|wolf|horse/.test(kind) && !e2Animals) {
        return false;
      }

      if (kind && /mob|zombie|skeleton|creep|monster/.test(kind) && !e2Mobs) {
        return false;
      }

      return true;
    };

    const eye = eyeOf(p);
    const probe = { x: 0, y: 0 };
    const parts = [];
    const W2 = W / 2;
    const H2 = H / 2;

    const toScreen = () => [OX + (probe.x * 0.5 + 0.5) * W, OY + (1 - (probe.y * 0.5 + 0.5)) * H];

    for (let i = 0; i < pool.length; i += 1) {
      const e = pool[i];
      const h = e.h || 1.8;
      const ally = isAlly(e);

      // 队友是否绘制
      if (ally && !flag('esp', 'allyDraw', true)) {
        continue;
      }

      if (!project(g, [e.pos[0], e.pos[1] + h, e.pos[2]], probe)) {
        continue;
      }

      const headScr = toScreen();

      if (!project(g, [e.pos[0], e.pos[1], e.pos[2]], probe)) {
        continue;
      }

      const footScr = toScreen();
      const dh = Math.abs(footScr[1] - headScr[1]);
      const dhw = dh * num(mainId, 'ratio', 0.45);
      const left = headScr[0] - dhw / 2;
      const top = Math.min(headScr[1], footScr[1]);

      if (dh < 4) {
        continue;
      }

      const exposed = clearLine(g, eye, [e.pos[0], e.pos[1] + h * 0.9, e.pos[2]]);
      const color = ally ? '#5AC8FF'
        : flag('esp', 'rainbow', false)
          ? `hsl(${(performance.now() / 10 + i * 40) % 360},100%,60%)`
          : exposed ? '#3CFF6E' : '#FF5A5A';
      const a = Math.max(0.2, num('esp', 'alpha', 100) / 100);

      // —— 方框
      if (espOn) {
        const fillAlpha = Math.max(0, Math.min(1, num('esp', 'fill', 8) / 100));
        const edge = Math.max(1, Math.min(3, Math.round(num('esp', 'outline', 1))));
        parts.push(`<div style="position:absolute;left:${left.toFixed(0)}px;top:${top.toFixed(0)}px;`
          + `width:${dhw.toFixed(0)}px;height:${dh.toFixed(0)}px;border:${edge}px solid ${color};`
          + `background:${fillAlpha > 0 ? color : 'transparent'};opacity:${(0.1 + fillAlpha).toFixed(2)};box-sizing:border-box"></div>`);

        if (flag('esp', 'healthText', false) && typeof e.health === 'number') {
          parts.push(`<div style="position:absolute;left:${(left - 3).toFixed(0)}px;`
            + `top:${(top - 12).toFixed(0)}px;font:10px Consolas,monospace;color:#3CFF6E;`
            + `text-shadow:0 0 2px #000">${e.health.toFixed(0)}</div>`);
        }

        if (flag('esp', 'health', true) && typeof e.health === 'number') {
          const r = Math.max(0, Math.min(1, e.health / 20));
          parts.push(`<div style="position:absolute;left:${(left - 4).toFixed(0)}px;`
            + `top:${(top + dh * (1 - r)).toFixed(0)}px;width:2px;height:${(dh * r).toFixed(0)}px;`
            + `background:#3CFF6E"></div>`);
        }

        if (flag('esp', 'distance', true)) {
          parts.push(`<div style="position:absolute;left:${headScr[0].toFixed(0)}px;`
            + `top:${(top + dh + 2).toFixed(0)}px;transform:translateX(-50%);`
            + `font:10px Consolas,monospace;color:${color};text-shadow:0 0 2px #000">`
            + `${Math.round(dist(e.pos, p.pos))}m</div>`);
        }

        /* 武器 + 开镜：敌人手里是什么枪、有没有开镜，直接决定要不要露头。
           联机下敌人背包不一定同步，拿不到就只显示 ADS 状态。 */
        if (flag('esp', 'weapon', false)) {
          const bits = [];

          try {
            const api = window.XZ;
            const hs = e.inv && (e.inv.held || e.inv.slots[e.inv.sel]);

            if (api && hs && typeof api.gun === 'function') {
              const def = api.gun(hs);

              if (def && def.cn) {
                bits.push(def.cn);
              }
            }
          } catch (_) {}

          try {
            const api = window.XZ;

            if (api && typeof api.aimAmount === 'function' && Number(api.aimAmount(e)) > 0.6) {
              bits.push('ADS');
            }
          } catch (_) {}

          if (bits.length) {
            parts.push(`<div style="position:absolute;left:${headScr[0].toFixed(0)}px;`
              + `top:${(top - 22).toFixed(0)}px;transform:translateX(-50%);white-space:nowrap;`
              + `font:10px Consolas,monospace;color:#FFC46B;text-shadow:0 0 2px #000">`
              + `${bits.join(' · ')}</div>`);
          }
        }
      }

      // —— 2D ESP（Rise 风格血条 / 护甲条 / CS 角框）
      if (e2Allow(e, ally) && e2Box !== 'None') {
        const glow = e2Glow ? 'box-shadow:0 0 8px ' + color + ';' : '';
        const bw = Math.max(1, Math.min(2, Math.round(dhw / 28)));

        if (e2Box === 'CS') {
          const seg = Math.max(4, Math.min(14, dhw * 0.25));
          const corners = [
            [left, top, 1, 1], [left + dhw, top, -1, 1],
            [left, top + dh, 1, -1], [left + dhw, top + dh, -1, -1]
          ];
          for (let c = 0; c < 4; c += 1) {
            const q = corners[c];
            parts.push(`<div style="position:absolute;left:${(q[0] + (q[2] < 0 ? -seg : 0)).toFixed(0)}px;`
              + `top:${(q[1] + (q[3] < 0 ? -bw : 0)).toFixed(0)}px;width:${seg.toFixed(0)}px;`
              + `height:${bw}px;background:${color};${glow}"></div>`
              + `<div style="position:absolute;left:${(q[0] + (q[2] < 0 ? -bw : 0)).toFixed(0)}px;`
              + `top:${(q[1] + (q[3] < 0 ? -seg : 0)).toFixed(0)}px;width:${bw}px;`
              + `height:${seg.toFixed(0)}px;background:${color};${glow}"></div>`);
          }
        } else {
          parts.push(`<div style="position:absolute;left:${left.toFixed(0)}px;top:${top.toFixed(0)}px;`
            + `width:${dhw.toFixed(0)}px;height:${dh.toFixed(0)}px;border:${bw}px solid ${color};`
            + `background:transparent;${glow}box-sizing:border-box;opacity:0.85"></div>`);
        }

        if (e2Hp !== 'None' && typeof e.health === 'number' && Number.isFinite(e.health)) {
          const hpFrac = Math.max(0, Math.min(1, e.health / Math.max(1, Number(e.maxHealth) || 20)));
          const barW = Math.max(8, dhw * 0.72);
          const barX = headScr[0] - barW / 2;
          const barY = top + dh + 3;
          const bg = e2Hp === 'Gradient'
            ? 'linear-gradient(90deg,#ff4d6d,#ffd24a,#5dff8a)'
            : (hpFrac > 0.5 ? '#5dff8a' : hpFrac > 0.25 ? '#ffd24a' : '#ff4d6d');
          parts.push(`<div style="position:absolute;left:${barX.toFixed(0)}px;top:${barY.toFixed(0)}px;`
            + `width:${barW.toFixed(0)}px;height:${e2Hp === 'Standard' ? 2 : 4}px;`
            + `background:rgba(0,0,0,.55);box-shadow:0 0 2px #000"></div>`
            + `<div style="position:absolute;left:${barX.toFixed(0)}px;top:${barY.toFixed(0)}px;`
            + `width:${(barW * hpFrac).toFixed(0)}px;height:${e2Hp === 'Standard' ? 2 : 4}px;`
            + `background:${bg};${glow}"></div>`);
        }

        if (e2Armor && e.inv && typeof e.inv.armorPoints === 'function') {
          let ap = 0;

          try {
            ap = Number(e.inv.armorPoints()) || 0;
          } catch (_) {
            ap = 0;
          }

          if (ap > 0) {
            const barW = Math.max(8, dhw * 0.72);
            const barX = headScr[0] - barW / 2;
            const barY = top + dh + (e2Hp !== 'None' ? 9 : 3);
            const frac = Math.max(0, Math.min(1, ap / 20));
            parts.push(`<div style="position:absolute;left:${barX.toFixed(0)}px;top:${barY.toFixed(0)}px;`
              + `width:${(barW * frac).toFixed(0)}px;height:2px;background:#5ac8ff;${glow}"></div>`);
          }
        }
      }

      // —— 名字牌
      if (on('nametags')) {
        const nm = (typeof e.name === 'string' && e.name) ? e.name : '?';
        const na = Math.max(0.2, num('nametags', 'alpha', 100) / 100);
        const scale = num('nametags', 'scale', 1);
        const bits = [];

        if (flag('nametags', 'hp', true)) {
          bits.push(`<span style="color:#7CFF9E">${(Number(e.health) || 0).toFixed(0)}</span>`);
        }

        if (flag('nametags', 'dist', true)) {
          bits.push(`<span style="color:#B9B9C0">${Math.round(dist(e.pos, p.pos))}m</span>`);
        }

        parts.push(`<div style="position:absolute;left:${headScr[0].toFixed(0)}px;`
          + `top:${(top - 16 * scale).toFixed(0)}px;transform:translateX(-50%);`
          + `font:${(11 * scale).toFixed(0)}px Consolas,monospace;color:${color};white-space:nowrap;`
          + `text-shadow:0 0 3px #000;opacity:${na};`
          + (flag('nametags', 'bg', true) ? 'background:rgba(0,0,0,.45);padding:0 4px;border-radius:3px' : '')
          + `">${nm.replace(/[<>&]/g, '')} ${bits.join(' ')}</div>`);
      }

      // —— 追踪线
      if (on('tracers') && !ally || (on('tracers') && flag('tracers', 'ally', true))) {
        const na = Math.max(0.2, num('tracers', 'alpha', 100) / 100);
        const from = Number(num('tracers', 'origin', 0)) === 1
          ? [W2, H]
          : [W2, H2];
        const width = num('tracers', 'width', 1);

        parts.push(`<svg style="position:absolute;left:${OX.toFixed(0)}px;top:${OY.toFixed(0)}px;`
          + `width:${W}px;height:${H}px;overflow:visible;opacity:${na}">`
          + `<line x1="${(from[0] - OX).toFixed(0)}" y1="${(from[1] - OY).toFixed(0)}" `
          + `x2="${(headScr[0] - OX).toFixed(0)}" y2="${(top + dh / 2 - OY).toFixed(0)}" `
          + `stroke="${color}" stroke-width="${width}" stroke-opacity="0.85"/></svg>`);
      }

      // —— 骨架
      if (on('skeleton') && (!ally || flag('skeleton', 'allySkel', false))) {
        const na = Math.max(0.2, num('skeleton', 'alpha', 100) / 100);
        const width = num('skeleton', 'width', 1);
        const pts = [0, 0.55, 0.8, 1];
        const scr = [];

        for (const ratio of pts) {
          if (!project(g, [e.pos[0], e.pos[1] + h * ratio, e.pos[2]], probe)) {
            scr.length = 0;
            break;
          }

          scr.push(toScreen());
        }

        if (scr.length === 4) {
          const body = `stroke="${color}" stroke-width="${width}" stroke-opacity="${na}" fill="none"`;
          parts.push(`<svg style="position:absolute;left:${OX.toFixed(0)}px;top:${OY.toFixed(0)}px;`
            + `width:${W}px;height:${H}px;overflow:visible">`
            + `<line x1="${(scr[0][0] - OX).toFixed(0)}" y1="${(scr[0][1] - OY).toFixed(0)}" `
            + `x2="${(scr[3][0] - OX).toFixed(0)}" y2="${(scr[3][1] - OY).toFixed(0)}" ${body}/>`
            + `<line x1="${(scr[2][0] - OX - dhw / 2).toFixed(0)}" y1="${(scr[2][1] - OY).toFixed(0)}" `
            + `x2="${(scr[2][0] - OX + dhw / 2).toFixed(0)}" y2="${(scr[2][1] - OY).toFixed(0)}" ${body}/>`
            + `<line x1="${(scr[1][0] - OX).toFixed(0)}" y1="${(scr[1][1] - OY).toFixed(0)}" `
            + `x2="${(scr[1][0] - OX - dhw / 2).toFixed(0)}" y2="${(scr[3][1] - OY).toFixed(0)}" ${body}/>`
            + `<line x1="${(scr[1][0] - OX).toFixed(0)}" y1="${(scr[1][1] - OY).toFixed(0)}" `
            + `x2="${(scr[1][0] - OX + dhw / 2).toFixed(0)}" y2="${(scr[3][1] - OY).toFixed(0)}" ${body}/>`
            + (flag('skeleton', 'head', true)
              ? `<circle cx="${(scr[0][0] - OX).toFixed(0)}" cy="${(scr[0][1] - OY - 6).toFixed(0)}" r="6" ${body}/>`
              : '')
            + `</svg>`);
        }
      }

      // —— 头部圆圈
      if (on('headcircle')) {
        const na = Math.max(0.2, num('headcircle', 'alpha', 100) / 100);
        const r = num('headcircle', 'radius', 8);
        const width = num('headcircle', 'width', 1);

        parts.push(`<div style="position:absolute;left:${(headScr[0] - r).toFixed(0)}px;`
          + `top:${(headScr[1] - r).toFixed(0)}px;width:${(r * 2).toFixed(0)}px;height:${(r * 2).toFixed(0)}px;`
          + `border:${width}px solid ${color};border-radius:50%;opacity:${na};box-sizing:border-box"></div>`);
      }

      // —— 数字血量
      if (on('healthtext')) {
        const na = Math.max(0.2, num('healthtext', 'alpha', 100) / 100);
        const scale = num('healthtext', 'scale', 1);
        const hp = Number(e.health) || 0;
        const label = flag('healthtext', 'max', false) ? `${hp.toFixed(0)}/20` : hp.toFixed(0);

        parts.push(`<div style="position:absolute;left:${(left + dhw + 4).toFixed(0)}px;`
          + `top:${(top + dh / 2 - 6).toFixed(0)}px;font:${(11 * scale).toFixed(0)}px Consolas,monospace;`
          + `color:${hp > 10 ? '#7CFF9E' : hp > 5 ? '#FFD24A' : '#FF5A5A'};`
          + `text-shadow:0 0 3px #000;opacity:${na}">${label}</div>`);
      }
    }

    // —— 物品框
    if (on('itemesp')) {
      const irange = num('itemesp', 'range', 32);
      const na = Math.max(0.2, num('itemesp', 'alpha', 80) / 100);
      const list = g.entities || [];

      for (let i = 0; i < list.length; i += 1) {
        const e = list[i];

        if (!e || !e.pos || e.dead || isAttackable(e, p)) {
          continue;
        }

        if (!e.stack && !e.item) {
          continue;
        }

        if (dist(e.pos, p.pos) > irange) {
          continue;
        }

        if (!project(g, [e.pos[0], e.pos[1] + 0.4, e.pos[2]], probe)) {
          continue;
        }

        const scr = toScreen();
        /* 方块标记半径/字号都由 ItemESP 的 Size 驱动：以前写死 10px 框 + 9px 字，
           手机上基本看不见 */
        const _isz = Math.max(0.4, Math.min(3, num('itemesp', 'size', 1)));
        const _box = Math.max(4, Math.round(10 * _isz));
        const _half = _box / 2;
        parts.push(`<div style="position:absolute;left:${(scr[0] - _half).toFixed(0)}px;top:${(scr[1] - _half).toFixed(0)}px;`
          + `width:${_box}px;height:${_box}px;border:1px solid #FFD24A;opacity:${na};box-sizing:border-box"></div>`);

        if (flag('itemesp', 'name', true)) {
          const nm = (e.stack && (e.stack.id || e.stack.key)) || (e.item && e.item.id) || 'item';

          if (parts.length < 260) {
            parts.push(`<div style="position:absolute;left:${scr[0].toFixed(0)}px;top:${(scr[1] - _box - 6).toFixed(0)}px;`
              + `transform:translateX(-50%);font:${Math.max(7, Math.round(9 * _isz))}px Consolas,monospace;color:#FFD24A;`
              + `text-shadow:0 0 2px #000;opacity:${na}">${String(nm).slice(0, 14)}</div>`);
          }
        }
      }
    }

    // —— FOV 圈
    if (on('fovcircle')) {
      const na = Math.max(0.2, num('fovcircle', 'alpha', 70) / 100);
      const fov = num('fovcircle', 'fov', 30);
      const width = num('fovcircle', 'width', 1);
      const cameraFov = Number(g.curFov) || 70;
      const r = Math.tan((fov / 2) * Math.PI / 180) / Math.tan((cameraFov / 2) * Math.PI / 180) * (H / 2);

      parts.push(`<div style="position:absolute;left:${(W2 - r).toFixed(0)}px;top:${(H2 - r).toFixed(0)}px;`
        + `width:${(r * 2).toFixed(0)}px;height:${(r * 2).toFixed(0)}px;`
        + `border:${width}px solid #3CFF6E;border-radius:50%;opacity:${na};box-sizing:border-box"></div>`);
    }

    // —— 命中标记
    if (on('hitmarker') && store.hitAt) {
      const age = performance.now() - store.hitAt;
      const dur = num('hitmarker', 'dur', 180);

      if (age < dur) {
        const na = (1 - age / dur) * Math.max(0.2, num('hitmarker', 'alpha', 100) / 100);
        const s = num('hitmarker', 'size', 10);

        parts.push(`<svg style="position:absolute;left:${OX.toFixed(0)}px;top:${OY.toFixed(0)}px;`
          + `width:${W}px;height:${H}px;overflow:visible;opacity:${na.toFixed(2)}">`
          + `<line x1="${(W2 - s - OX).toFixed(0)}" y1="${(H2 - s - OY).toFixed(0)}" x2="${(W2 - s / 3 - OX).toFixed(0)}" y2="${(H2 - s / 3 - OY).toFixed(0)}" stroke="#FFF" stroke-width="2"/>`
          + `<line x1="${(W2 + s / 3 - OX).toFixed(0)}" y1="${(H2 + s / 3 - OY).toFixed(0)}" x2="${(W2 + s - OX).toFixed(0)}" y2="${(H2 + s - OY).toFixed(0)}" stroke="#FFF" stroke-width="2"/>`
          + `<line x1="${(W2 - s - OX).toFixed(0)}" y1="${(H2 + s - OY).toFixed(0)}" x2="${(W2 - s / 3 - OX).toFixed(0)}" y2="${(H2 + s / 3 - OY).toFixed(0)}" stroke="#FFF" stroke-width="2"/>`
          + `<line x1="${(W2 + s / 3 - OX).toFixed(0)}" y1="${(H2 - s / 3 - OY).toFixed(0)}" x2="${(W2 + s - OX).toFixed(0)}" y2="${(H2 - s - OY).toFixed(0)}" stroke="#FFF" stroke-width="2"/>`
          + `</svg>`);
      }
    }

    // —— 足迹
    if (on('breadcrumbs')) {
      const na = Math.max(0.1, num('breadcrumbs', 'alpha', 70) / 100);
      const max = num('breadcrumbs', 'max', 120);
      const spacing = num('breadcrumbs', 'spacing', 0.6);
      const trail = store.trail || (store.trail = []);

      if (!trail.length || dist([p.pos[0], p.pos[1], p.pos[2]], trail[trail.length - 1]) > spacing) {
        trail.push([p.pos[0], p.pos[1] + 0.05, p.pos[2]]);

        if (trail.length > max) {
          trail.shift();
        }
      }

      for (let i = 0; i < trail.length; i += 1) {
        if (!project(g, trail[i], probe)) {
          continue;
        }

        const scr = toScreen();
        const fade = (i / trail.length) * na;
        const _bsz = Math.max(0.4, Math.min(4, num('breadcrumbs', 'size', 1)));
        const _dot = Math.max(2, Math.round(3 * _bsz));
        const _dh = _dot / 2;

        parts.push(`<div style="position:absolute;left:${(scr[0] - _dh).toFixed(0)}px;top:${(scr[1] - _dh).toFixed(0)}px;`
          + `width:${_dot}px;height:${_dot}px;background:#5AC8FF;opacity:${fade.toFixed(2)}"></div>`);
      }
    }

    // —— 方块高亮
    if (on('blockhighlight') && g.target && typeof g.target === 'object' && g.target.t !== undefined) {
      const t = g.target;
      const bx = Number(t.x);
      const by = Number(t.y);
      const bz = Number(t.z);

      if (Number.isFinite(bx)) {
        const corners = [
          [bx, by, bz], [bx + 1, by, bz], [bx, by, bz + 1], [bx + 1, by, bz + 1],
          [bx, by + 1, bz], [bx + 1, by + 1, bz], [bx, by + 1, bz + 1], [bx + 1, by + 1, bz + 1]
        ];
        const scr = [];
        let ok = true;

        for (const c of corners) {
          if (!project(g, c, probe)) {
            ok = false;
            break;
          }

          scr.push(toScreen());
        }

        if (ok) {
          const na = Math.max(0.2, num('blockhighlight', 'alpha', 90) / 100);
          const width = num('blockhighlight', 'width', 2);
          const edges = [[0,1],[1,3],[3,2],[2,0],[4,5],[5,7],[7,6],[6,4],[0,4],[1,5],[2,6],[3,7]];
          const lines = edges.map(([a, b]) => `<line x1="${(scr[a][0] - OX).toFixed(0)}" y1="${(scr[a][1] - OY).toFixed(0)}" x2="${(scr[b][0] - OX).toFixed(0)}" y2="${(scr[b][1] - OY).toFixed(0)}" stroke="#FFE53B" stroke-width="${width}" stroke-opacity="${na}"/>`).join('');
          let fills = '';

          if (flag('blockhighlight', 'fill', false)) {
            const faces = [[0,1,3,2],[4,5,7,6],[0,1,5,4],[2,3,7,6],[0,2,6,4],[1,3,7,5]];
            const fo = Math.max(0.04, Math.min(0.35, na * 0.18));
            fills = faces.map((f) => `<polygon points="${f.map((k) => (scr[k][0] - OX).toFixed(0) + ',' + (scr[k][1] - OY).toFixed(0)).join(' ')}" fill="#FFE53B" fill-opacity="${fo.toFixed(3)}"/>`).join('');
          }

          parts.push(`<svg style="position:absolute;left:${OX.toFixed(0)}px;top:${OY.toFixed(0)}px;`
            + `width:${W}px;height:${H}px;overflow:visible">${fills}${lines}</svg>`);
        }
      }
    }

    const html = parts.join('');

    if (html !== overlay.__last) {
      overlay.innerHTML = html;
      overlay.__last = html;
    }

    overlay.__on = parts.length > 0;
  }

  /* 当前手持枪械在 XZ.guns 里的键；拿不到时返回 null，不盲改全表 */
  function currentGunKey(g) {
    try {
      const api = self.XZ;
      const inv = g && g.player && g.player.inv;
      const st = inv && (inv.held || (Array.isArray(inv.slots) ? inv.slots[inv.sel] : null));
      return st && api && typeof api.key === 'function' ? api.key(st) : null;
    } catch (_) {
      return null;
    }
  }

  /* OneShot 与 GunTweaks.Damage Scale 共用唯一伤害写入口：
     两份实现各存一份备份会互相把缩放值当原值记下，关闭后永久停在高伤害。 */
  function applyGunDamage() {
    const XZ = self.XZ;
    const guns = XZ && XZ.guns;
    const one = on('oneshot');
    const gt = on('guntweaks');

    if (!one && !gt) {
      if (store.dmgBackup && guns && flag('oneshot', 'restore', true)) {
        for (const k of Object.keys(store.dmgBackup)) {
          if (guns[k] && typeof guns[k].dmg === 'number') {
            guns[k].dmg = store.dmgBackup[k];
          }
        }
        store.dmgBackup = null;
      }
      return;
    }

    if (!guns) {
      return;
    }

    const oneAll = flag('oneshot', 'allGuns', true);
    const oneKey = oneAll ? null : currentGunKey(game());
    const scale = gt ? Math.max(0.1, Math.min(20, num('guntweaks', 'damage', 100) / 100)) : 1;
    const oneDmg = num('oneshot', 'damage', 999);
    const backup = store.dmgBackup || (store.dmgBackup = Object.create(null));

    for (const k of Object.keys(guns)) {
      const gun = guns[k];

      if (!gun || typeof gun.dmg !== 'number') {
        continue;
      }

      if (backup[k] === undefined) {
        backup[k] = gun.dmg;
      }

      let target = backup[k];

      if (gt) {
        target = target * scale;
      }

      if (one && (oneAll || (oneKey !== null && k === oneKey))) {
        target = oneDmg;
      }

      gun.dmg = target;
    }
  }

  function stepOneShot() {
    const XZ = self.XZ;

    if (!XZ) {
      return;
    }

    if (flag('oneshot', 'cheat', true) && typeof XZ.cheat === 'function' && !XZ.__erosclientCheat) {
      const base = XZ.cheat;
      XZ.cheat = function (world, key) {
        return key === 'oneshot' ? true : base.apply(this, arguments);
      };
    }

    applyGunDamage();
  }

  // -------------------------------------------------------------------------
  // Cosmetic —— 全枪皮解锁 + 满级 + 本地装备
  //
  // 接口来自 v58044 的 mods/xzguns/bundle.js（XZ.skins）：
  //   sub(fn)             订阅视图
  //   load(force)         走 call("me") 拉 view，未登录直接返回缓存
  //   owns(id)            l.v.own.includes(id)
  //   maxLevel(id)        l.v.lv[id] || 1        —— 上限就是已解锁等级
  //   level(id)           min(maxLevel, potSkinLv[id])  → 上限拉满即满级
  //   setLevel(id, n)     写 game.settings.potSkinLv 并 saveSettings()（会落盘，要拦）
  //   equipped(gun)       l.v.eq[gun]
  //   equip(gun, skin)    call("equip") 网络请求
  //   rankLocked()        段位锁
  //
  // 结论：把 owns / maxLevel / equipped / rankLocked 换成恒通过，
  //       再把 view 对象就地补全（own / lv / eq / coins），
  //       渲染链路 skinOf -> g3Icon 全部拿得到皮，且不写 localStorage。
  // -------------------------------------------------------------------------

  function skinKit() {
    const XZ = self.XZ;
    const skins = (XZ && XZ.skins) || null;
    const rules = (skins && skins.rules) || null;
    return { XZ, skins, rules };
  }

  function skinIds(skins, rules) {
    const out = [];
    const push = (id) => {
      if (id == null) {
        return;
      }

      const s = String(id);

      if (s && out.indexOf(s) === -1) {
        out.push(s);
      }
    };

    if (rules && Array.isArray(rules.IDS)) {
      for (const id of rules.IDS) {
        push(id);
      }
    }

    if (out.length) {
      return out;
    }

    const scan = (v) => {
      if (Array.isArray(v)) {
        for (const it of v) {
          push(typeof it === 'string' ? it : (it && (it.id || it.key || it.n)));
        }
      } else if (v && typeof v === 'object') {
        for (const k of Object.keys(v)) {
          push(k);
        }
      }
    };

    for (const key of ['list', 'defs', 'all', 'skins', 'catalog', 'items']) {
      scan(skins && skins[key]);
    }

    return out;
  }

  function skinMaxLv(rules) {
    const n = rules && Number(rules.MAX_LV);
    return Number.isFinite(n) && n > 0 ? n : 4;
  }

  function skinGunOf(skins, rules, id) {
    if (rules && typeof rules.parse === 'function') {
      try {
        const p = rules.parse(id);

        if (p && p.gun) {
          return String(p.gun);
        }
      } catch {

      }
    }

    const defs = skins && skins.defs;

    if (defs && typeof defs === 'object') {
      const d = defs[id];

      if (d) {
        const gun = d.gun || d.g || d.weapon;

        if (gun) {
          return String(gun);
        }
      }
    }

    return null;
  }

  /** 与 bundle 内 view() 同构的一份满状态视图，用来兜住 /api/potato/* 的失败响应 */
  function fakeSkinView() {
    const { skins, rules } = skinKit();
    const ids = skinIds(skins, rules);
    const maxLv = skinMaxLv(rules);
    const lv = {};
    const eq = {};
    const now = Date.now();

    for (const id of ids) {
      lv[id] = maxLv;

      const gun = skinGunOf(skins, rules, id);

      if (gun && !eq[gun]) {
        eq[gun] = id;
      }
    }

    const knives = rules && Array.isArray(rules.KNIVES) ? rules.KNIVES.slice() : [];
    const paints = rules && Array.isArray(rules.PAINTS) ? rules.PAINTS.slice() : [];
    const kp = {};

    for (const k of knives) {
      kp[k] = paints.slice();
    }

    return {
      coins: 99999999,
      today: now,
      cap: 0,
      own: ids,
      lv,
      eq,
      best: maxLv,
      triple: true,
      frame: 'harvest',
      frames: ['harvest'],
      event: {
        id: 'harvest',
        name: '薯光丰收节',
        start: 0,
        end: now + 86400000 * 30,
        days: 7,
        open: true
      },
      days: 7,
      signed: true,
      now,
      knives,
      kp,
      kn: {},
      sign: { signed: true, at: now },
      streak: 99,
      gate: 'on',
      follow: true,
      rank: true
    };
  }

  /** 就地补全已经存在的 view 对象（l.v 是引用，改一次全局生效） */
  function injectSkinView(v) {
    if (!v || typeof v !== 'object' || !on('cosmetic')) {
      return v;
    }

    if (!flag('cosmetic', 'unlockAll', true)) {
      return v;
    }

    const { skins, rules } = skinKit();
    const ids = skinIds(skins, rules);
    const maxLv = skinMaxLv(rules);
    const lv = {};
    const auto = {};

    for (const id of ids) {
      lv[id] = maxLv;

      const gun = skinGunOf(skins, rules, id);

      if (gun && !auto[gun]) {
        auto[gun] = id;
      }
    }

    v.own = ids.slice();
    v.lv = lv;
    v.coins = Math.max(Number(v.coins) || 0, 99999999);
    v.triple = true;
    v.follow = true;
    v.rank = true;
    v.best = maxLv;

    if (flag('cosmetic', 'equipAll', true)) {
      const native = (v.eq && typeof v.eq === 'object') ? v.eq : {};
      v.eq = Object.assign({}, auto, native);
    }

    return v;
  }

  function cosmeticState() {
    return store.cosmetic
      || (store.cosmetic = { at: 0, hooked: false, saved: null, localEq: null, autoMap: null, loaded: false, ids: null });
  }

  function rawSkinView() {
    const st = cosmeticState();
    const { skins } = skinKit();

    if (!skins) {
      return null;
    }

    try {
      if (st.saved && st.saved.vDesc && st.saved.vDesc.get) {
        return st.saved.vDesc.get.call(skins);
      }

      return skins.v || null;
    } catch {
      return null;
    }
  }

  function refreshSkinView() {
    const v = rawSkinView();

    if (v) {
      injectSkinView(v);
    }

    return v;
  }

  function autoSkinOf(gun) {
    const st = cosmeticState();

    if (!st.autoMap) {
      const { skins, rules } = skinKit();
      const map = Object.create(null);

      for (const id of skinIds(skins, rules)) {
        const g = skinGunOf(skins, rules, id);

        if (g && !map[g]) {
          map[g] = id;
        }
      }

      st.autoMap = map;
    }

    return st.autoMap[gun] || null;
  }

  function hookCosmetic() {
    const st = cosmeticState();

    if (st.hooked) {
      return;
    }

    const { skins } = skinKit();

    if (!skins || typeof skins.owns !== 'function') {
      return;
    }

    const saved = st.saved = {
      owns: skins.owns,
      maxLevel: skins.maxLevel,
      level: skins.level,
      setLevel: skins.setLevel,
      equipped: skins.equipped,
      equip: skins.equip,
      rankLocked: skins.rankLocked,
      vDesc: Object.getOwnPropertyDescriptor(skins, 'v') || null
    };

    const lvCap = () => Math.max(1, Math.min(999, num('cosmetic', 'level', skinMaxLv(skins.rules))));

    skins.owns = function owns(id) {
      if (on('cosmetic') && flag('cosmetic', 'unlockAll', true)) {
        return true;
      }

      return saved.owns.call(this, id);
    };

    skins.maxLevel = function maxLevel(id) {
      const raw = saved.maxLevel.call(this, id) || 1;

      if (!on('cosmetic')) {
        return raw;
      }

      return Math.max(raw, lvCap());
    };

    skins.level = function level(id, n) {
      if (!on('cosmetic')) {
        return saved.level.call(this, id, n);
      }

      return lvCap();
    };

    skins.setLevel = function setLevel(id, n) {
      if (on('cosmetic')) {
        refreshSkinView();
        return;
      }

      return saved.setLevel.call(this, id, n);
    };

    skins.equipped = function equipped(gun) {
      if (!on('cosmetic')) {
        return saved.equipped.call(this, gun);
      }

      const cur = cosmeticState();

      if (cur.localEq && cur.localEq[gun]) {
        return cur.localEq[gun];
      }

      if (flag('cosmetic', 'equipAll', true)) {
        const pick = autoSkinOf(gun);

        if (pick) {
          return pick;
        }
      }

      return saved.equipped.call(this, gun);
    };

    skins.equip = function equip(gun, id) {
      if (!on('cosmetic')) {
        return saved.equip.call(this, gun, id);
      }

      const cur = cosmeticState();

      if (!cur.localEq) {
        cur.localEq = Object.create(null);
      }

      if (id) {
        cur.localEq[gun] = String(id);
      } else {
        delete cur.localEq[gun];
      }

      refreshSkinView();

      return Promise.resolve({ view: fakeSkinView(), offline: true });
    };

    skins.rankLocked = function rankLocked() {
      if (on('cosmetic')) {
        return false;
      }

      return saved.rankLocked.call(this);
    };

    const vd = saved.vDesc;

    if (vd && vd.get) {
      try {
        Object.defineProperty(skins, 'v', {
          configurable: true,
          enumerable: vd.enumerable !== false,
          get() {
            const v = vd.get.call(skins);

            if (on('cosmetic')) {
              injectSkinView(v);
            }

            return v;
          }
        });
      } catch {

      }
    }

    if (typeof skins.sub === 'function') {
      try {
        skins.sub((v) => {
          injectSkinView(v);
        });
      } catch {

      }
    }

    st.hooked = true;
  }

  function unhookCosmetic() {
    const st = store.cosmetic;

    if (!st || !st.hooked) {
      return;
    }

    const { skins } = skinKit();
    const saved = st.saved || {};

    if (skins) {
      if (saved.owns) {
        skins.owns = saved.owns;
      }

      if (saved.maxLevel) {
        skins.maxLevel = saved.maxLevel;
      }

      if (saved.level) {
        skins.level = saved.level;
      }

      if (saved.setLevel) {
        skins.setLevel = saved.setLevel;
      }

      if (saved.equipped) {
        skins.equipped = saved.equipped;
      }

      if (saved.equip) {
        skins.equip = saved.equip;
      }

      if (saved.rankLocked) {
        skins.rankLocked = saved.rankLocked;
      }

      if (saved.vDesc) {
        try {
          Object.defineProperty(skins, 'v', saved.vDesc);
        } catch {

        }
      }
    }

    st.hooked = false;
    st.saved = null;
    st.localEq = null;
    st.autoMap = null;
    st.loaded = false;
    st.ids = null;
  }

  function stepCosmetic(g) {
    if (!on('cosmetic')) {
      unhookCosmetic();
      return;
    }

    const { skins, rules } = skinKit();

    if (!skins || typeof skins.owns !== 'function') {
      return;
    }

    hookCosmetic();

    const st = cosmeticState();
    const now = performance.now();

    // 首次：借 load() 把服务端 view 顶成满状态（未登录时走 LoginSpoof 的 api 兜底）
    if (!st.loaded && flag('cosmetic', 'unlockAll', true)) {
      st.loaded = true;

      try {
        if (typeof skins.load === 'function') {
          const p = skins.load(true);

          if (p && typeof p.then === 'function') {
            p.then((v) => {
              if (v) {
                injectSkinView(v);
              }
            }).catch(() => {
              refreshSkinView();
            });
          }
        }
      } catch {

      }

      refreshSkinView();

      const n = skinIds(skins, rules).length;
      console.info('[ErosClient] Cosmetic: unlocked', n, 'skins, max level', skinMaxLv(rules));
    }

    if (now - st.at < Math.max(300, num('cosmetic', 'poll', 2000))) {
      return;
    }

    st.at = now;

    if (flag('cosmetic', 'unlockAll', true)) {
      refreshSkinView();
    }
  }

  function stepHeadHide(g) {
    if (!g.__hhPatched) {
      g.__hhPatched = true;

      let G;

      try {
        G = Game;
      } catch {
        G = null;
      }

      if (G && typeof G.prototype.updateChunks === 'function') {
        const rawChunks = G.prototype.updateChunks;
        G.prototype.updateChunks = function (n) {
          const cap = on('optimize') ? num('optimize', 'chunkBudget', 10) : 0;
          return rawChunks.call(this, cap > 0 ? Math.min(n || cap, cap) : n);
        };
      }
    }

    const p = g.player;

    if (!p) {
      return;
    }

    if (!on('headhide')) {
      if (flag('headhide', 'restore', true)) {
        p.hideHead = false;
        p.headVisible = true;
        delete p.__hhActive;
      }

      return;
    }

    const mode = num('headhide', 'mode', 0);
    const thirdPerson = Number(g.perspective) !== 0;
    let active = mode === 1 || thirdPerson;

    if (flag('headhide', 'aiming', false)) {
      active = active && Boolean(g.mouseBtn && g.mouseBtn[2]);
    }

    p.hideHead = active;
    p.headVisible = !active;
    p.hideHat = active && !flag('headhide', 'hat', false);
    p.hideFace = active && flag('headhide', 'face', true);
  }

  /** 每 150ms 把运行状态推给 UI，HUD 类模块全靠它 */
  function pushStatus(g) {
    const now = performance.now();

    if (now - (store.statusAt || 0) < 150) {
      return;
    }

    store.statusAt = now;

    /* 目标源按实际宿主选择：
     * - userscript / 扩展直注游戏页时 parent === self，写死 bilibili.com 会
     *   因 targetOrigin 不匹配被浏览器丢弃，UI 侧 ErosClientStatus 永远停在
     *   初始值 0（Visual 模块据此显示假数据或空白）。同窗自发自收必须用 '*'。
     * - 嵌入主站 iframe 时优先取父帧真实 origin；跨域读不到时回退主站域名。 */
    let statusOrigin = 'https://www.bilibili.com';
    try {
      if (!window.parent || window.parent === window) {
        statusOrigin = '*';
      } else if (window.parent.location && window.parent.location.origin) {
        statusOrigin = window.parent.location.origin;
      }
    } catch (_) {
      // 跨域父帧无法读 origin，沿用主站默认值
    }

    const p = g.player;

    if (!p || !p.pos) {
      /* 在大厅/未进入对局时也要推 playing:false，父帧 HUD 的 Only In Game
       * 门控才能及时收起，不会把上一局的 ArrayList / 水印留在主界面占位置。 */
      try {
        window.parent.postMessage({
          channel: 'erosclient-status', type: 'tick',
          gameReady: false, playing: false, fresh: false,
          mode: String((g && g.mode) || '')
        }, statusOrigin);
      } catch (_) {}
      return;
    }

    const near = targets(g, 64).slice(0, 10);
    const list = [];

    for (const e of near) {
      list.push({
        name: typeof e.name === 'string' ? e.name : '',
        hp: Number(e.health) || 0,
        x: e.pos[0],
        z: e.pos[2],
        d: dist(e.pos, p.pos),
        ally: isAlly(e) ? 1 : 0
      });
    }

    list.sort((a, b) => a.d - b.d);

    const held = p.inv && p.inv.held ? String(p.inv.held.id || '') : '';

    try {
      window.parent.postMessage({
        channel: 'erosclient-status',
        type: 'tick',
        gameReady: true,
        playing: Boolean(g && g.state === 'play'),
        health: Number(p.health) || 0,
        armor: Number(p.armor) || 0,
        held,
        players: list.length,
        targets: list,
        pos: [p.pos[0], p.pos[1], p.pos[2]],
        vel: p.vel || [0, 0, 0],
        yawDeg: (Number(p.yaw) || 0) * 180 / Math.PI,
        worldTime: Number.isFinite(Number(g.worldTime)) ? Number(g.worldTime) : null,
        ping: (g.net && Number(g.net.ping)) || null,
        mode: String(g.mode || ''),
        room: (g.net && g.net.room && g.net.room.code) || '',
        score: Number.isFinite(Number(g.score)) ? Number(g.score) : null,
        /* 能力画像：UI 侧据此判定"是否已拿到模块所需信息"，
         * 未就绪时 Visual / Combat 叠加层一律不画，杜绝 0 / 占位假数据。 */
        caps: (() => {
          let api = null;
          try { api = window.XZ || (window.self && window.self.XZ) || null; } catch (_) {}
          const held = p.inv && (p.inv.held || (p.inv.slots && p.inv.slots[p.inv.sel]));
          let ammo = null;
          let gun = null;
          try {
            if (api && held && typeof api.isGun === 'function' && api.isGun(held)) {
              gun = api.key ? api.key(held) : String(held.id || 'gun');
              ammo = typeof api.rounds === 'function' ? Number(api.rounds(held)) : null;
            }
          } catch (_) {}
          return {
            game: true,
            xz: !!api,
            guns: api && api.guns ? Object.keys(api.guns).length : 0,
            entities: g && Array.isArray(g.entities) ? g.entities.length : 0,
            authority: g && g.match ? (g.match.srv ? 'server' : 'local') : 'unknown',
            bomb: !!(api && api.bomb),
            gun,
            ammo: Number.isFinite(ammo) ? ammo : null
          };
        })(),
        /* 战斗统计：供父帧 HitRate / SessionInfo / Combo 等 HUD 模块使用。
         * 读游戏侧既有的 __erosclientFX.stats()，取不到时回退 0，零降级。 */
        shots: (() => { try { const q = window.__erosclientFX && window.__erosclientFX.stats && window.__erosclientFX.stats(); return q ? (Number(q.shots) || 0) : 0; } catch (_) { return 0; } })(),
        landed: (() => { try { const q = window.__erosclientFX && window.__erosclientFX.stats && window.__erosclientFX.stats(); return q ? (Number(q.landed) || 0) : 0; } catch (_) { return 0; } })(),
        kills: (() => { try { const q = window.__erosclientFX && window.__erosclientFX.stats && window.__erosclientFX.stats(); return q ? (Number(q.kills) || 0) : 0; } catch (_) { return 0; } })(),
        /* 最近一次命中序号（每次命中递增）。父帧据此把新命中写入本地环形缓冲，
         * 供 HitLog / Combo / DamageIndicator 使用，避免每帧传整个事件数组。 */
        hitSeq: (() => { try { const q = window.__erosclientFX; return q && q.hits ? q.hits.length : 0; } catch (_) { return 0; } })(),
        lastHit: (() => {
          try {
            const q = window.__erosclientFX && window.__erosclientFX.lastHit && window.__erosclientFX.lastHit();
            if (!q) return null;
            return { dmg: Number(q.d) || 0, at: Number(q.at) || 0, head: !!q.hs, kill: !!q.k };
          } catch (_) { return null; }
        })()
      }, statusOrigin);
    } catch {

    }
  }

  /** 射速与换弹：直接改 xzguns 的枪械表，rate 越小越快，dur 是换弹毫秒 */
  function stepGunStats() {
    const XZ = self.XZ;
    const guns = XZ && XZ.guns;

    const rapid = on('rapidfire');
    const reload = on('fastreload');

    // 关闭态还原放到 guns 守卫之前：XZ 暂不可用时不丢备份，等它恢复后仍能把
    // 射速 / 换弹时间写回去。以前在 `if (!guns) return` 之后，关闭瞬间枪械表
    // 尚未就绪就会永久停留在修改值。
    if (!rapid && !reload) {
      if (store.gunBackup && guns) {
        const restRate = flag('rapidfire', 'restore', true);
        const restDur = flag('fastreload', 'restore', true);

        for (const k of Object.keys(store.gunBackup)) {
          const gun = guns[k];
          const bk = store.gunBackup[k];

          if (!gun || !bk) {
            continue;
          }

          if (restRate && bk.rate !== undefined) {
            gun.rate = bk.rate;
          }

          if (restDur && bk.dur !== undefined) {
            gun.dur = bk.dur;
          }
        }

        if (restRate && restDur) {
          store.gunBackup = null;
        }
      }

      return;
    }

    if (!guns) {
      return;
    }

    const backup = store.gunBackup || (store.gunBackup = Object.create(null));
    const mult = Math.max(1, num('rapidfire', 'mult', 3));
    const cut = Math.max(0.1, Math.min(0.95, num('fastreload', 'cut', 70) / 100));
    const minMs = Math.max(20, num('fastreload', 'minMs', 80));
    const rapidAll = flag('rapidfire', 'allGuns', true);
    const reloadAll = flag('fastreload', 'allGuns', true);
    const curKey = (!rapidAll || !reloadAll) ? currentGunKey(game()) : null;

    for (const key of Object.keys(guns)) {
      const gun = guns[key];

      if (!gun) {
        continue;
      }

      const bk = backup[key] || (backup[key] = { rate: gun.rate, dur: gun.dur });

      if (rapid && (rapidAll || (curKey !== null && key === curKey)) && Number.isFinite(bk.rate)) {
        gun.rate = Math.max(0.05, bk.rate / mult);
      }

      if (reload && (reloadAll || (curKey !== null && key === curKey)) && Number.isFinite(bk.dur)) {
        gun.dur = Math.max(minMs, Math.round(bk.dur * (1 - cut)));
      }
    }
  }

  /** TargetSwitch 的锁定逻辑：在候选里优先保留上一个目标 */
  function pickLocked(list) {
    if (!list.length) {
      return null;
    }

    if (!on('targetswitch')) {
      return list[0];
    }

    const hold = num('targetswitch', 'hold', 400);
    const st = store.lock || (store.lock = { ent: null, at: 0 });
    const now = performance.now();

    if (st.ent && list.indexOf(st.ent) < 0) {
      st.ent = null;
    }

    if (st.ent && flag('targetswitch', 'clear', true) && st.ent.dead) {
      st.ent = null;
    }

    if (!st.ent || (!flag('targetswitch', 'alive', true) && now - st.at > hold)) {
      st.ent = list[0];
      st.at = now;
    }

    return st.ent;
  }

  function stepAimAssist(g, dt) {
    if (!on('aimassist')) {
      return;
    }

    const p = g.player;

    if (!p || p.dead || (g.ui && g.ui.screen)) {
      return;
    }

    if (flag('aimassist', 'aiming', true) && !(g.mouseBtn && g.mouseBtn[2])) {
      return;
    }

    const range = num('aimassist', 'range', 48);
    const fov = num('aimassist', 'fov', 8);
    const dead = num('aimassist', 'deadzone', 0.4);
    const eye = eyeOf(p);
    const fwd = viewDir(p);
    const cosLim = Math.cos(fov * Math.PI / 180);
    const cosDead = Math.cos(dead * Math.PI / 180);
    let best = null;
    let bestDot = -1;

    for (const e of targets(g, range)) {
      if (flag('aimassist', 'noAlly', true) && isAlly(e)) {
        continue;
      }

      const t = [e.pos[0], e.pos[1] + (e.h || 1.8) * 0.85, e.pos[2]];
      const dx = t[0] - eye[0];
      const dy = t[1] - eye[1];
      const dz = t[2] - eye[2];
      const len = Math.hypot(dx, dy, dz) || 1;
      const dot = (dx * fwd[0] + dy * fwd[1] + dz * fwd[2]) / len;

      if (dot < cosLim || dot > cosDead) {
        continue;
      }

      if (dot > bestDot) {
        bestDot = dot;
        best = t;
      }
    }

    if (best) {
      aimTowards(p, best, Math.max(1, 21 - num('aimassist', 'strength', 6)), dt);
    }
  }

  function stepHitscan(g) {
    if (!on('hitscan')) {
      return;
    }

    if (flag('hitscan', 'clicking', true) && !(g.mouseBtn && g.mouseBtn[0])) {
      return;
    }

    const p = g.player;

    if (!p || p.dead) {
      return;
    }

    const list = targets(g, num('hitscan', 'range', 6));

    if (!list.length) {
      return;
    }

    const st = store.atHit || (store.atHit = {});
    const interval = 1000 / Math.max(1, num('hitscan', 'cps', 12));
    const now = performance.now();

    if (now - (st.hitscan || 0) < interval) {
      return;
    }

    st.hitscan = now;

    const max = Math.max(1, num('hitscan', 'maxTargets', 1));

    for (let i = 0; i < list.length && i < max; i += 1) {
      punchAlongRay(g, list[i], 'hitscan');
    }
  }

  function stepAutoArmor(g) {
    if (!on('autoarmor')) {
      return;
    }

    const p = g.player;
    const inv = p && p.inv;

    if (!inv || !Array.isArray(inv.slots)) {
      return;
    }

    const st = store.armor || (store.armor = { at: 0 });

    if (performance.now() - st.at < num('autoarmor', 'poll', 800)) {
      return;
    }

    st.at = performance.now();

    const slots = inv.slots;
    const armorSlots = [36, 37, 38, 39];

    for (const target of armorSlots) {
      let bestIdx = -1;
      let bestVal = -1;

      for (let i = 0; i < 36; i += 1) {
        const it = slots[i];

        if (!it) {
          continue;
        }

        const def = typeof ITEMS !== 'undefined' && ITEMS ? ITEMS[it.id] : null;
        const val = def && Number(def.armor);

        if (!Number.isFinite(val) || val <= 0) {
          continue;
        }

        if (val > bestVal) {
          bestVal = val;
          bestIdx = i;
        }
      }

      if (bestIdx < 0) {
        continue;
      }

      const cur = slots[target];
      const curDef = cur && typeof ITEMS !== 'undefined' && ITEMS ? ITEMS[cur.id] : null;
      const curVal = curDef && Number(curDef.armor) || 0;

      if (flag('autoarmor', 'better', true) && bestVal <= curVal) {
        continue;
      }

      try {
        slots[target] = slots[bestIdx];
        slots[bestIdx] = cur || null;
      } catch {

      }
    }
  }

  function stepNoFall(g) {
    if (!on('nofall')) {
      return;
    }

    const p = g.player;

    if (!p || !p.pos) {
      return;
    }

    const thr = num('nofall', 'threshold', 2);
    const mode = num('nofall', 'mode', 0);
    const fall = Number(p.fallDistance);

    if (flag('nofall', 'falling', true) && Number(p.vel && p.vel[1]) >= 0 && !(fall >= thr)) {
      return;
    }

    if (Number.isFinite(fall) && fall >= thr) {
      if (mode === 1) {
        p.fallDistance = Math.min(fall, thr * 0.9);
      } else {
        p.fallDistance = 0;
      }

      if (flag('nofall', 'notify', false)) {
        console.info('[ErosClient] NoFall', fall.toFixed(1));
      }
    }

    if (Number.isFinite(Number(p.fallStart))) {
      p.fallStart = p.pos[1];
    }
  }

  function stepInventoryMove(g) {
    if (!on('inventorymove')) {
      store.imKeys = null;
      return;
    }

    const screen = g.ui && g.ui.screen;

    if (!screen) {
      store.imKeys = null;
      return;
    }

    const k = keys(g);
    const memo = store.imKeys || (store.imKeys = {});
    const codes = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];

    for (const code of codes) {
      if (k[code]) {
        memo[code] = true;
      } else if (memo[code]) {
        k[code] = true;
      }
    }

    if (flag('inventorymove', 'jump', true)) {
      k.Space = true;
    }

    if (flag('inventorymove', 'sprint', true)) {
      k.ShiftLeft = true;
    }
  }

  function stepAutoSwitch(g) {
    if (!on('autoswitch')) {
      return;
    }

    const p = g.player;
    const inv = p && p.inv;

    if (!inv || !Array.isArray(inv.slots)) {
      return;
    }

    const st = store.autoSwitch || (store.autoSwitch = { at: 0, prev: -1 });

    if (performance.now() - st.at < num('autoswitch', 'poll', 300)) {
      return;
    }

    st.at = performance.now();

    const held = inv.held;
    const rounds = held && typeof held.count === 'number' ? held.count : null;

    if (rounds === null) {
      return;
    }

    const thr = num('autoswitch', 'ammo', 0);

    if (rounds > thr) {
      if (flag('autoswitch', 'back', true) && st.prev >= 0 && st.prev !== inv.sel) {
        inv.sel = st.prev;
        st.prev = -1;
      }

      return;
    }

    if (!flag('autoswitch', 'empty', true)) {
      return;
    }

    for (let i = 0; i < 9; i += 1) {
      const slotItem = inv.slots[i];

      if (!slotItem || i === inv.sel) {
        continue;
      }

      if (typeof slotItem.count === 'number' && slotItem.count > 0) {
        st.prev = inv.sel;
        inv.sel = i;
        return;
      }
    }
  }

  function stepStopOnShoot(g) {
    if (!on('stoponshoot')) {
      return;
    }

    const p = g.player;

    if (!p || !p.vel) {
      return;
    }

    if (flag('stoponshoot', 'ground', false) && !p.onGround) {
      return;
    }

    const hold = num('stoponshoot', 'hold', 120);
    const st = store.stopShoot || (store.stopShoot = { at: 0, vx: 0, vz: 0 });
    const now = performance.now();
    const firing = g.mouseBtn && g.mouseBtn[0];

    if (firing) {
      st.at = now;
    }

    if (now - st.at < hold) {
      if (!st.vx && !st.vz) {
        st.vx = Number(p.vel[0]) || 0;
        st.vz = Number(p.vel[2]) || 0;
      }

      const damp = num('stoponshoot', 'damping', 0.1);
      p.vel[0] = (Number(p.vel[0]) || 0) * damp;
      p.vel[2] = (Number(p.vel[2]) || 0) * damp;
      return;
    }

    if (flag('stoponshoot', 'restore', true) && st.vx) {
      p.vel[0] = st.vx;
      p.vel[2] = st.vz;
      st.vx = 0;
      st.vz = 0;
    }
  }

  function stepStrafe(g) {
    if (!on('strafe')) {
      return;
    }

    const p = g.player;

    if (!p || !p.vel) {
      return;
    }

    if (flag('strafe', 'combat', true) && !targets(g, num('strafe', 'range', 12)).length) {
      return;
    }

    const st = store.strafe || (store.strafe = { at: 0, dir: 1 });
    const now = performance.now();

    if (now - st.at > num('strafe', 'switchMs', 320)) {
      st.at = now;
      st.dir = -st.dir;
    }

    const yaw = Number(p.yaw) || 0;
    const speed = num('strafe', 'speed', 5);
    p.vel[0] = Math.cos(yaw) * speed * st.dir;
    p.vel[2] = -Math.sin(yaw) * speed * st.dir;

    if (flag('strafe', 'jump', false) && p.onGround) {
      keys(g).Space = true;
    }
  }

  function stepVelocity(g) {
    if (!on('velocity')) {
      return;
    }

    const p = g.player;

    if (!p || !p.vel) {
      return;
    }

    const st = store.velState || (store.velState = { lx: 0, ly: 0, lz: 0, init: false });
    const vx = Number(p.vel[0]) || 0;
    const vy = Number(p.vel[1]) || 0;
    const vz = Number(p.vel[2]) || 0;

    if (!st.init) {
      st.lx = vx;
      st.ly = vy;
      st.lz = vz;
      st.init = true;
      return;
    }

    const jump = Math.hypot(vx - st.lx, vz - st.lz);

    if (jump > num('velocity', 'trigger', 0.3)) {
      const hk = num('velocity', 'horizontal', 20) / 100;
      const vk = num('velocity', 'vertical', 40) / 100;

      p.vel[0] = st.lx + (vx - st.lx) * hk;
      p.vel[2] = st.lz + (vz - st.lz) * hk;

      if (vy > st.ly) {
        p.vel[1] = st.ly + (vy - st.ly) * vk;
      }
    }

    st.lx = Number(p.vel[0]) || 0;
    st.ly = Number(p.vel[1]) || 0;
    st.lz = Number(p.vel[2]) || 0;
  }

  function stepSlide(g) {
    if (!on('slide')) {
      return;
    }

    const p = g.player;

    if (!p || !p.vel) {
      return;
    }

    if (!keys(g).ShiftLeft) {
      store.slide = null;
      return;
    }

    const st = store.slide || (store.slide = { at: performance.now() });

    if (performance.now() - st.at > num('slide', 'dur', 400)) {
      return;
    }

    const yaw = Number(p.yaw) || 0;
    const speed = num('slide', 'speed', 6);
    p.vel[0] = -Math.sin(yaw) * speed;
    p.vel[2] = -Math.cos(yaw) * speed;

    if (flag('slide', 'lowCam', true)) {
      p.sneaking = true;
      p.sneakHeight = 1.1;
    }
  }

  function stepNoRecoil(g) {
    if (!on('norecoil')) {
      return;
    }

    const p = g.player;

    if (p) {
      if ('recoilYaw' in p) {
        p.recoilYaw = 0;
      }

      if ('recoilPitch' in p) {
        p.recoilPitch = 0;
      }
    }

    const XZ = self.XZ;

    if (XZ && typeof XZ.kick === 'function') {
      XZ.kick = function () {};
    }
  }

  function stepAutoDodge(g) {
    if (!on('autododge')) {
      return;
    }

    const p = g.player;

    if (!p || !p.vel) {
      return;
    }

    const near = targets(g, num('autododge', 'range', 4));

    if (!near.length) {
      return;
    }

    const st = store.autoDodge || (store.autoDodge = { at: 0, dir: 1 });
    const now = performance.now();

    if (now - st.at > 400) {
      st.at = now;
      st.dir = -st.dir;
    }

    const yaw = Number(p.yaw) || 0;
    const speed = Math.max(2.5, Math.hypot(Number(p.vel[0]) || 0, Number(p.vel[2]) || 0));

    p.vel[0] = Math.cos(yaw) * speed * st.dir;
    p.vel[2] = -Math.sin(yaw) * speed * st.dir;

    if (flag('autododge', 'jump', true) && p.onGround) {
      keys(g).Space = true;
    }
  }

  function stepTriggerBot(g) {
    if (!on('triggerbot')) {
      return;
    }

    const p = g.player;

    if (!p || p.dead || !p.pos) {
      return;
    }

    try {
      if (typeof g.updateTarget === 'function') {
        g.updateTarget();
      }
    } catch {

    }

    let t = g.targetEntity;

    // 引擎没选中就在范围内自己找一个，别干等着
    if (!t || !isAttackable(t, p)) {
      const near = targets(g, num('triggerbot', 'range', 4.5));
      t = near.length ? near[0] : null;
    }

    if (!t || !isAttackable(t, p)) {
      return;
    }

    if (dist(t.pos, p.pos) > num('triggerbot', 'range', 4.5)) {
      return;
    }

    // 准心锥判定：TriggerBot 要求目标必须在准星附近
    const tfov = num('triggerbot', 'trgFov', 8);
    const teye = eyeOf(p);
    const tv = [t.pos[0] - teye[0], t.pos[1] + 1.2 - teye[1], t.pos[2] - teye[2]];
    const tl = Math.hypot(tv[0], tv[1], tv[2]) || 1;
    const tfwd = viewDir(p);
    const tdot = (tv[0] * tfwd[0] + tv[1] * tfwd[1] + tv[2] * tfwd[2]) / tl;

    if (tdot < Math.cos(tfov * Math.PI / 180)) {
      return;
    }

    if (flag('triggerbot', 'wallCheck', true)
      && !clearLine(g, eyeOf(p), [t.pos[0], t.pos[1] + 1.2, t.pos[2]], true)) {
      return;
    }

    const now = performance.now();
    const st = store.atTrg || (store.atTrg = { at: 0 });
    const delay = Math.max(0, num('triggerbot', 'fireDelay', 0));
    const interval = Math.max(1000 / Math.max(1, num('triggerbot', 'cps', 12)), delay);

    if (now - st.at < interval) {
      return;
    }

    st.at = now;

    if (!flag('triggerbot', 'autoAttack', true)) {
      store.triggerTarget = t;
      return;
    }

    store.triggerTarget = null;

    try {
      chargeHit(g.player);
      clearInvul(t);
      g.attack(t);
      fire(g);
    } catch {

    }
  }

  function stepCrouchShot(g) {
    const st = store.crouch || (store.crouch = {});

    if (!on('crouchshot')) {
      if (st.ours && g) {
        keys(g).ShiftLeft = false;
        st.ours = false;
        st.since = 0;
      }
      return;
    }

    const p = g.player;

    if (!p) {
      return;
    }

    if (flag('crouchshot', 'ground', true) && !p.onGround) {
      if (st.ours) {
        keys(g).ShiftLeft = false;
        st.ours = false;
        st.since = 0;
      }
      return;
    }

    const hold = Math.max(0, num('crouchshot', 'hold', 0));
    const restore = flag('crouchshot', 'restore', true);

    if (g.targetEntity) {
      const now = performance.now();

      if (!st.since) {
        st.since = now;
      }

      if (now - st.since >= hold) {
        keys(g).ShiftLeft = true;
        st.ours = true;
      }
    } else if (restore && st.ours) {
      keys(g).ShiftLeft = false;
      st.ours = false;
      st.since = 0;
    } else if (!g.targetEntity) {
      st.since = 0;
    }
  }

  function stepSprint(g) {
    if (!on('sprint')) {
      return;
    }

    const p = g.player;

    if (!p) {
      return;
    }

    if (flag('sprint', 'onlyOnGround', false) && !p.onGround) {
      return;
    }

    p.sprinting = true;
  }

  function stepNoJumpDelay(g) {
    if (!on('nojumpdelay')) {
      return;
    }

    const p = g.player;

    if (!p) {
      return;
    }

    if (flag('nojumpdelay', 'ignoreWater', true) && p.inWater) {
      return;
    }

    if ('jumpDelay' in p) {
      p.jumpDelay = 0;
    }

    if ('jumpCooldown' in p) {
      p.jumpCooldown = 0;
    }
  }

  function stepAntiAim(g) {
    if (!on('antiaim')) {
      return;
    }

    const p = g.player;

    if (!p) {
      return;
    }

    const st = store.antiAim || (store.antiAim = { phase: Math.random() * 6.28 });
    st.phase += 0.2;
    p.pitch = Math.max(-1.5699, Math.min(1.5699, -1.4 + Math.sin(st.phase) * 0.12));
    p.yaw += Math.cos(st.phase) * 0.15;
  }

  function stepThirdPersonView(g) {
    if (!on('thirdpersonview')) {
      if (g.__tpBase !== undefined && flag('thirdpersonview', 'restore', true)) {
        g.perspective = g.__tpBase;
      }

      delete g.__tpBase;
      return;
    }

    if (g.__tpBase === undefined) {
      g.__tpBase = Number(g.perspective) || 0;
    }

    const want = num('thirdpersonview', 'mode', 0) === 1 ? 2 : 1;

    if (flag('thirdpersonview', 'lock', true)) {
      g.perspective = want;
    } else if (Number(g.perspective) === 0) {
      g.perspective = want;
    }

    const self2 = g.player;

    if (self2) {
      self2.__hideSelf = flag('thirdpersonview', 'hideSelf', false);
    }
  }

  function stepAutoReport(g) {
    if (!on('autoreport')) {
      return;
    }

    const net = g.net;

    if (!net || !net.room || !net.room.code) {
      return;
    }

    if (typeof RoomService === 'undefined' || !RoomService) {
      return;
    }

    const st = store.autoReport || (store.autoReport = { at: 0, done: [] });
    const max = num('autoreport', 'maxReports', 5);

    if (performance.now() - st.at < num('autoreport', 'interval', 15) * 1000) {
      return;
    }

    if (st.done.length >= max) {
      return;
    }

    st.at = performance.now();

    const list = net.room.players || [];

    for (let i = 0; i < list.length; i += 1) {
      const entry = list[i];
      const nm = typeof entry === 'string' ? entry : (entry && entry.name);

      if (!nm || nm === net.name || st.done.indexOf(nm) >= 0) {
        continue;
      }

      st.done.push(nm);

      try {
        RoomService.api('/api/rooms/' + net.room.code + '/report', {
          key: typeof RoomService.key === 'function' ? RoomService.key() : '',
          from: net.name,
          target: nm,
          reason: num('autoreport', 'reason', 0) ? 'other' : 'cheat',
          text: flag('autoreport', 'note', true) ? 'auto' : ''
        });
      } catch {

      }

      if (st.done.length >= max) {
        break;
      }
    }
  }

  const STEPS = [
    ['disaber', patchAntiCheat],
    ['guntweaks', patchGuns],
    ['rapidfire', stepGunStats],
    ['oneshot', stepOneShot],
    ['norecoil', stepNoRecoil],
    ['autododge', stepAutoDodge],
    ['target', patchTarget],
    ['triggerbot', stepTriggerBot],
    ['crouchshot', stepCrouchShot],
    ['sprint', stepSprint],
    ['nojumpdelay', stepNoJumpDelay],
    ['antiaim', stepAntiAim],
    ['aimbot', stepAimBot],
    ['aimassist', stepAimAssist],
    ['hitscan', stepHitscan],
    ['killaura', stepKillAura],
    ['autofire', stepAutoFire],
    ['criticals', stepCriticals],
    ['hitbox', stepHitBox],
    ['backtrack', stepBackTrack],
    ['forwardtrack', stepForwardTrack],
    ['bulletpredict', stepBulletPredict],
    ['antibot', stepAntiBot],
    ['autoarmor', stepAutoArmor],
    ['nofall', stepNoFall],
    ['inventorymove', stepInventoryMove],
    ['autoswitch', stepAutoSwitch],
    ['derp', stepDerp],
    ['norotate', stepNoRotate],
    ['freecam', stepFreeCam],
    ['thirdpersonview', stepThirdPersonView],
    ['headhide', stepHeadHide],
    ['teams', stepTeams],
    ['autodisconnect', stepAutoDisconnect],
    ['timer', stepTimer],
    ['midclick', stepMidClick],
    ['fly', stepFly],
    ['speed', stepSpeed],
    ['faststop', stepFastStop],
    ['stoponshoot', stepStopOnShoot],
    ['strafe', stepStrafe],
    ['velocity', stepVelocity],
    ['slide', stepSlide],
    ['bhop', stepBHop],
    ['reversestep', stepReverseStep],
    ['airspeed', stepAirSpeed],
    ['airjump', stepAirJump],
    ['autowalk', stepAutoWalk],
    ['noslowdown', stepNoSlowdown],
    ['phase', stepPhase],
    ['longjump', stepLongJump],
    ['damageboost', stepDamageBoost],
    ['serversneak', stepServerSneak],
    ['surround', stepSurround],
    ['optimize', stepOptimize],
    ['friends', stepFriends],
    ['antidetect', stepAntiDetect],
    ['nopacket', stepNoPacket],
  ['anticheatdetecter', stepAntiCheatDetecter],
    ['autoqueue', stepAutoQueue],
    ['staffalert', stepStaffAlert],
    ['killsuit', stepKillSuit],
    ['godmode', stepGodMode],
    ['loginspoof', stepLoginSpoof],
    ['netforge', stepNetForge],
    ['netguard', stepNetGuard],
    ['acshield', stepACShield],
    ['serverscope', stepServerScope],
    ['devicespoof', stepDeviceSpoof],
    ['esp', stepESP],
    ['cosmetic', stepCosmetic],
    ['autoreport', stepAutoReport]
  ];

  // ---------------------------------------------------------------------------
  // 扩展模块挂载点（erosclient-extra.js 用）
  //
  // 主循环每帧按 STEPS.length 动态遍历，所以运行期 push 立刻生效。
  // 这里把内部工具原样交出去，新模块不必重复实现目标筛选、可见性、攻击结算。
  // ---------------------------------------------------------------------------
  window.__erosclientRegisterStep = function (id, fn) {
    if (!id || typeof fn !== 'function' || !Array.isArray(STEPS)) {
      return false;
    }

    for (let i = 0; i < STEPS.length; i += 1) {
      if (STEPS[i][0] === id) {
        return false;
      }
    }

    STEPS.push([id, fn]);
    return true;
  };

  window.__erosclientExtra = {
    S,
    STEPS,
    store,
    history,
    on,
    num,
    flag,
    pick,
    game,
    dist,
    eyeOf,
    players,
    targets,
    isAlly,
    isPlayer,
    aliveEntity,
    velocityOf,
    scoreOf,
    keys,
    inputDir,
    viewDir,
    aimTowards,
    attackEntity,
    clearLine,
    clearInvul,
    chargeHit,
    fire,
    project,
    inWorld,
    ensureOverlay,
    COMBAT_IDS
  };

  // ---------------------------------------------------------------------------
  // v1.9 补充功能：ReachExtend / FxQuality
  // 这两个 id 在 UI 层有开关，此前游戏侧没有任何消费点，属于纯空壳。
  // ---------------------------------------------------------------------------
  (function patchMoreSteps() {
    if (window.__erosclientMore2) {
      return;
    }

    window.__erosclientMore2 = '1.9.1';

    const ORIG = store.more2 || (store.more2 = {});

    // ReachExtend 已并入 Reach：同一个 `reach` 开关，偏移量改读 interactAdd。
    // 旧存档里的 reachextend / add 仍然认，避免升级后数值归零。
    function stepReachExtend() {
      const legacyOn = on('reachextend');
      const add = on('reach')
        ? num('reach', 'interactAdd', num('reachextend', 'bonus', 0.6))
        : legacyOn ? num('reachextend', 'bonus', 0.6) : 0;

      if (!on('reach') && !legacyOn) {
        const gm = game();
        if (gm && ORIG.reach !== undefined && gm.reach !== ORIG.reach) {
          gm.reach = ORIG.reach;
        }
        return;
      }

      const gm = game();
      if (!gm) {
        return;
      }

      if (ORIG.reach === undefined) {
        ORIG.reach = typeof gm.reach === 'number' ? gm.reach : 3;
      }

      gm.reach = ORIG.reach + add;
    }

    const FQ = [
      { graphics: 'fast', resScale: 0.55, shaders: false, dynRes: false },
      { graphics: 'fast', resScale: 0.85, shaders: true, dynRes: true },
      { graphics: 'fancy', resScale: 1, shaders: true, dynRes: true }
    ];

    function stepFxQuality() {
      const gm = game();
      if (!gm || !gm.settings) {
        return;
      }

      const s = gm.settings;
      if (ORIG.fq === undefined) {
        ORIG.fq = { graphics: s.graphics, resScale: s.resScale, shaders: s.shaders, dynRes: s.dynRes };
      }

      if (!on('fxquality')) {
        if (ORIG.fqDone) {
          return;
        }
        Object.assign(s, ORIG.fq);
        ORIG.fqDone = true;
        return;
      }

      ORIG.fqDone = false;
      const lvl = Math.max(0, Math.min(2, num('fxquality', 'level', 1) | 0));
      Object.assign(s, FQ[lvl]);
    }

    if (typeof window.__erosclientRegisterStep === 'function') {
      window.__erosclientRegisterStep('reachextend', stepReachExtend);
      window.__erosclientRegisterStep('fxquality', stepFxQuality);
    }
  })();

  function applyConfig(data) {
    if (!data || data.type !== 'config') {
      return;
    }

    diag.cfg += 1;

    /* Real Account：即使 LoginSpoof 面板项仍为 on，也必须强制清零游戏侧
     * S.loginspoof 的全部伪造位并还原此前挂钩，否则 stepLoginSpoof 会继续
     * 按旧设置覆写真实 Account.data（super/unlocks/gate/net/cloak）。 */
    if (data.channel === 'erosclient-account' && data.real === true) {
      S.loginspoof = Object.assign({}, S.loginspoof || {}, {
        on: false, loggedIn: false, super: false, unlocks: false,
        gate: false, net: false, forge: false, inject: false,
        cloak: false, restore: true
      });
      try { restoreLoginSpoof(); } catch (_) {}
    }

    /* Rise 移植通道：riseSync() 把 2D ESP / TEST / UnLock 的参数按模块名
       发到 rise-combat / rise-misc。此前游戏侧没有任何监听，这些面板设置
       全部石沉大海。统一合入 S[module]，让 stepESP 等 step 直接消费。 */
    if ((data.channel === 'rise-combat' || data.channel === 'rise-misc')
      && typeof data.module === 'string' && data.module) {
      const row = Object.assign({}, S[data.module] || {});

      if (data.enabled !== undefined) {
        row.on = Boolean(data.enabled);
      }

      for (const key of Object.keys(data)) {
        if (key === 'channel' || key === 'type' || key === 'module' || key === 'enabled') {
          continue;
        }

        const v = data[key];

        if (v === null || v === undefined) {
          continue;
        }

        row[key] = v;
      }

      S[data.module] = row;
      return;
    }

    // 批量格式
    if (data.map && typeof data.map === 'object') {
      for (const id of Object.keys(data.map)) {
        const src = data.map[id] || {};
        const row = {};

        // null / undefined 一律当"没下发"。
        // 枚举项在序列化路上会变 null，写进 S 后 num() 读到 0，整片设置静默失效。
        for (const key of Object.keys(src)) {
          const v = src[key];

          if (key === 'on') {
            row.on = Boolean(v);
            continue;
          }

          if (v === null || v === undefined) {
            continue;
          }

          row[key] = v;
        }

        if (!('on' in row)) {
          row.on = Boolean(src.on);
        }

        /* 与同 id 的既有配置合并，而不是整行替换：
         * UI 全量快照、module-kit 逐条下发、gameplay 各 register 的 syncConfig
         * 三条通道写的是同一份 S[id]，但各自只带自己那部分键。整行替换会让
         * 后到的通道抹掉前一个通道的设置（例如 AimBot 的 Humanize/曲线参数
         * 与 wallCheck/turnSpeed 交替丢失），表现就是"调了没用 / 时好时坏"。 */
        S[id] = Object.assign({}, S[id] || {}, row);
      }

      return;
    }

    // 逐条格式（kit 的 onConfig 那种）
    if (typeof data.module === 'string') {
      const row = Object.assign({}, S[data.module] || {});
      row.on = data.enabled !== undefined ? Boolean(data.enabled) : Boolean(row.on);

      for (const key of Object.keys(data)) {
        if (key === 'channel' || key === 'type' || key === 'module' || key === 'enabled') {
          continue;
        }

        row[key] = data[key];
      }

      S[data.module] = row;
    }
  }

  window.addEventListener('message', (event) => {
    const data = event.data;

    if (!data || typeof data !== 'object') {
      return;
    }

    if (data.channel === 'erosclient-config' && data.type === 'exit-fullscreen') {
      try {
        if (document.fullscreenElement) {
          document.exitFullscreen();
        }
      } catch {

      }

      return;
    }

    if (typeof data.channel === 'string'
      && (data.channel.indexOf('erosclient') === 0
        || data.channel === 'rise-combat' || data.channel === 'rise-misc')) {
      applyConfig(data);
    }
  });

  // ---------------------------------------------------------------------------
  // 自检
  // ---------------------------------------------------------------------------

  const diag = { game: 0, cfg: 0, overlay: 0, steps: 0, err: '', el: null, errs: Object.create(null), loopErr: '' };
  // 对外诊断接口：返回每个 step 的运行状态，方便定位"功能点了没反应"。
  // 主循环只把第一个错误写进 diag.err，出错的 step 会被 try/catch 静默吞掉；
  // 这里额外按 step id 记录，多个 step 同时出错也能一次看全。
  try {
    window.__erosclientDiag = function () {
      const out = Object.create(null);
      out.version = window.__erosclientGame;
      out.game = diag.game;
      out.cfg = diag.cfg;
      out.steps = diag.steps;
      out.stepTotal = (Array.isArray(STEPS) ? STEPS.length : 0);
      out.firstError = diag.err || '';
      out.loopError = diag.loopErr || '';
      out.stepErrors = Object.assign({}, diag.errs);

      // 已开启模块 + 每个模块实际收到的配置键：确认下发是否真正到位。
      // 面板开启了但 configDetail 里没有对应键，说明桥接/别名断了。
      const onIds = Object.keys(S).filter(function (id) { return S[id] && S[id].on; });
      out.configured = onIds;
      const detail = Object.create(null);
      for (let i = 0; i < onIds.length; i += 1) {
        const id = onIds[i];
        const row = S[id] || {};
        const keys = Object.create(null);
        for (const k of Object.keys(row)) {
          if (k === 'on') continue;
          keys[k] = row[k];
        }
        detail[id] = keys;
      }
      out.configDetail = detail;

      // 实时环境状态：游戏对象 / 玩家镜像 / 引擎 XZ / 枪械表。
      // 这四个决定 step 能不能跑起来：game 没就绪则全部 step 停摆。
      const ready = Object.create(null);
      let g = null;
      try { g = game(); } catch (_) {}
      ready.gameReady = !!g;
      try { ready.playerCount = g ? players(g).length : 0; } catch (_) { ready.playerCount = -1; }
      let XZr = null;
      try { XZr = window.XZ || (window.self && window.self.XZ) || null; } catch (_) {}
      ready.xzReady = !!XZr;
      try { ready.gunCount = (XZr && XZr.guns) ? Object.keys(XZr.guns).length : 0; } catch (_) { ready.gunCount = 0; }
      out.ready = ready;

      // 弹道权威：服务端复算还是本地上报。
      // 服务端复算时客户端弹道类改动（SpreadGate/NoSpread）对官方服无效。
      let authority = 'unknown';
      try {
        if (g && g.match) {
          authority = g.match.srv ? 'server' : 'local';
        }
      } catch (_) {}
      out.authority = authority;

      // 一步到位的中文结论：用户不必再猜"为什么点了没反应"。
      const hints = [];
      if (out.loopError) hints.push('主循环异常: ' + out.loopError);
      if (!ready.gameReady) hints.push('游戏对象未就绪(window.game.player.pos) — 请确认已进入对局');
      if (!out.cfg) hints.push('从未收到面板配置 — 检查 UI 桥接是否注入');
      if (Object.keys(out.stepErrors).length) hints.push('step 报错: ' + Object.keys(out.stepErrors).join(','));
      if (authority === 'server') hints.push('弹道为服务端复算: 客户端弹道改动对官方服无效');
      if (!hints.length) hints.push('未见异常；若某功能仍无效,请连同 configDetail 与 authority 一起发来');
      out.hint = hints;
      return out;
    };
  } catch (_) {}

  // 自检条默认关闭：这行绿色文字压在游戏画面上挡视野，只在排障时临时打开。
  // 打开方式：控制台执行 localStorage.setItem('erosclient.diag','1') 后刷新；
  // 关闭：localStorage.removeItem('erosclient.diag')。
  const DIAG_ON = (() => {
    try {
      if (window.EROSCLIENT_DIAG === true) {
        return true;
      }

      return localStorage.getItem('erosclient.diag') === '1';
    } catch (_) {
      return false;
    }
  })();

  function ensureOverlay() {
    // document.write 注入 mod 会重建文档，旧节点会被丢弃，所以每帧确认一次
    if (overlay && overlay.isConnected) {
      return overlay;
    }

    const host = document.body || document.documentElement;

    if (!host) {
      return null;
    }

    overlay = document.createElement('div');
    overlay.id = 'erosclient-overlay';
    overlay.style.cssText = 'position:fixed;inset:0;pointer-events:none;'
      + 'z-index:2147483000;overflow:hidden';
    host.appendChild(overlay);

    return overlay;
  }

  function updateDiag() {
    if (!DIAG_ON) {
      // 关闭状态：不建、不留节点，之前版本残留的也一并摘掉
      if (diag.el) {
        if (diag.el.parentNode) {
          diag.el.parentNode.removeChild(diag.el);
        }

        diag.el = null;
      }

      return;
    }

    const host = document.body || document.documentElement;

    if (!host) {
      return;
    }

    if (!diag.el || !diag.el.isConnected) {
      diag.el = document.createElement('div');
      diag.el.id = 'erosclient-diag';
      diag.el.style.cssText = 'position:fixed;left:6px;top:6px;z-index:2147483647;'
        + 'font:11px Consolas,monospace;color:#7CFF9E;background:rgba(0,0,0,.7);'
        + 'padding:3px 6px;border-radius:4px;pointer-events:none;white-space:pre';
      host.appendChild(diag.el);
    }

    const err = diag.err ? diag.err.slice(0, 60) : '-';
    let tg = 0;

    try {
      const gd = game();

      tg = gd ? players(gd).length : 0;
    } catch (_) {
      tg = -1;
    }

    diag.el.textContent = 'ErosClient ' + window.__erosclientGame
      + '  game:' + diag.game
      + '  cfg:' + diag.cfg
      + '  ov:' + diag.overlay
      + '  step:' + diag.steps
      + '  al:' + (store.allies ? store.allies.size : 0) + '/' + (store.teamsSource || '-')
      + '  tg:' + tg
      + '  ne:' + (store.netErr ? store.netErr : 'ok')
      + '  ' + err;

    diag.el.style.color = diag.game && diag.cfg ? '#7CFF9E' : '#FF7A6B';
  }

  // ---------------------------------------------------------------------------
  // 主循环：无条件启动，任何一步抛错都不能带崩整个循环
  // ---------------------------------------------------------------------------

  let diagFrame = 0;

  function loop(t) {
    const dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 0.016;
    lastT = t;
    frameSerial += 1;

    try {
      const g = game();

      diag.game = g ? 1 : 0;

      // 与任何模块开关无关：Integrity 清洗从第一帧就要在位，
      // 不能等用户开 disaber 才装。
      try {
        ensureIntegrityHook();
      } catch {

      }

      if (g) {
        if (t - lastTrackAt > 40) {
          lastTrackAt = t;
          try {
            track(g);
          } catch {

          }
        }

        g.__erosF = ((g && g.__erosF) || 0) + 1;

        // 本帧错误表：step 恢复后错误立即消失，诊断接口反映"此刻仍在抛错"的 step
        const frameErrs = Object.create(null);

        let ran = 0;

        for (let i = 0; i < STEPS.length; i += 1) {
          try {
            STEPS[i][1](g, dt);
            ran += 1;
          } catch (e) {
            const msg = e && e.message ? e.message : String(e);
            frameErrs[STEPS[i][0]] = String(msg).slice(0, 120);
          }
        }

        try {
          ensureLateTick(g);
        } catch (e) {}

        diag.steps = ran;

        // 只保留本帧仍报错的 step；恢复的下一帧自动从诊断里消失
        diag.errs = frameErrs;
        const errKeys = Object.keys(frameErrs);
        diag.err = errKeys.length ? errKeys[0] + ':' + frameErrs[errKeys[0]] : '';

        try {
          pushStatus(g);
        } catch {

        }
      }

      diag.overlay = overlay && overlay.isConnected ? 1 : 0;
    } catch (e) {
      diag.loopErr = e && e.message ? e.message : String(e);
      if (!diag.err) {
        diag.err = 'loop:' + diag.loopErr;
      }
    }

    diagFrame += 1;

    if (diagFrame > 90) {
      diagFrame = 0;

      try {
        updateDiag();
      } catch {

      }
    }

    requestAnimationFrame(loop);
  }

  // 立即起转，不依赖 DOMContentLoaded —— 游戏会用 document.write 重建文档，
  // 那个事件未必还会来，这是之前"全部功能失效"的主因
  if (!window.__erosclientLoop) {
    window.__erosclientLoop = true;
    requestAnimationFrame(loop);
  }

  try {
    window.__erosclientAura = auraInfo;
  } catch (_) {}


  /**
   * Teams 诊断：在游戏控制台敲 __erosclientTeams() 就能看到这一局认到了谁。
   * source = engine     引擎队伍表命中
   *          teamField  实体自带 teamId 兜底
   *          whitelist  跑的是 Friends 白名单
   *          prefix     同前缀兜底
   *          none       一条都没命中，等于没有队友概念（会锁队友）
   */
  window.__erosclientTeams = function () {
    return {
      on: !!store.teamsOn,
      source: store.teamsSource || 'none',
      allies: store.allies ? Array.from(store.allies) : [],
      enemy: store.enemySet ? Array.from(store.enemySet) : [],
      info: store.teamsInfo || null,
      allyMode: teamsAllyOn() ? 1 : 0,
      netStrikes: store.netStrikes || 0,
      netLast: store.netLast === undefined ? null : store.netLast,
      netErr: store.netErr === undefined ? '' : String(store.netErr),
      netRange: cnum('netRange', 3.5),
      whoMap: store.whoMap && typeof store.whoMap.size === 'number' ? store.whoMap.size : 0,
      whoNorm: store.whoNorm && typeof store.whoNorm.size === 'number' ? store.whoNorm.size : 0
    };
  };

  /** 手动把人钉成敌人：__erosclientEnemy('名字')；传空或 all 清空 */
  window.__erosclientEnemy = function (name) {
    let list = [];

    try {
      list = JSON.parse(localStorage.getItem('erosclient.enemies') || '[]');
    } catch {
      list = [];
    }

    if (!Array.isArray(list)) {
      list = [];
    }

    const arg = String(name === undefined || name === null ? '' : name).trim();

    if (!arg || arg === 'all' || arg === 'clear') {
      localStorage.removeItem('erosclient.enemies');
      store.enemies = [];
      return [];
    }

    if (arg.charAt(0) === '-') {
      const drop = arg.slice(1).trim().toLowerCase();
      list = list.filter((x) => String(x).trim().toLowerCase() !== drop);
    } else if (list.indexOf(arg) < 0) {
      list.push(arg);
    }

    localStorage.setItem('erosclient.enemies', JSON.stringify(list));
    store.enemies = list;

    return list;
  };

  // 兜底：极端情况下 rAF 被挂起（后台标签），用定时器保活一次
  setTimeout(() => {
    if (!window.__erosclientLoop) {
      window.__erosclientLoop = true;
      requestAnimationFrame(loop);
    }
  }, 1500);
})();
window.__SXSEG='extension/erosclient-extra.js';


/**
 * ErosClient 1.0 扩展模块运行时（21 个新模块的游戏侧实现）
 *
 * 挂载方式：window.__erosclientRegisterStep(id, fn) 直接 push 进主循环 STEPS，
 * 每帧由 erosclient-game.js 的 loop 调用 fn(g, dt)，dt 单位秒（上限 0.05）。
 *
 * 所有配置读取走 __erosclientExtra 暴露的 num/flag/on，
 * 键名与 js/modules-extra.js 里每个设置项的 k 一一对应，改了就生效。
 *
 * 与既有模块的共存约定：
 *   - 只写 p.vel / p.yaw / p.pitch / p.stepHeight / p.attackT 这些引擎自己会消费的字段；
 *   - 不重复实现目标筛选，统一用 players(g)（已含 aliveEntity / isAttackable / blockedByAntibot）；
 *   - 攻击结算走 attackEntity(g, e, source)（自带 cps 节流）或 g.attack(e)（多目标用）。
 */
(() => {
  'use strict';

  const E = window.__erosclientExtra;

  if (!E || typeof window.__erosclientRegisterStep !== 'function') {
    return;
  }

  const store = E.store;
  const on = E.on;
  const num = E.num;
  const flag = E.flag;
  const dist = E.dist;
  const eyeOf = E.eyeOf;
  const players = E.players;
  const isAlly = E.isAlly;
  const aliveEntity = E.aliveEntity;
  const keys = E.keys;
  const inputDir = E.inputDir;
  const viewDir = E.viewDir;
  const aimTowards = E.aimTowards;
  const attackEntity = E.attackEntity;
  const clearLine = E.clearLine;
  const clearInvul = E.clearInvul;
  const fire = E.fire;
  const inWorld = E.inWorld;

  const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  const clampN = (v, a, b) => (v < a ? a : v > b ? b : v);
  const numOr = (v, d) => {
    const n = Number(v);
    return isFinite(n) ? n : d;
  };
  const stOf = (k) => store[k] || (store[k] = {});
  const DEG = Math.PI / 180;

  // ───────────────────────────────────────────────────────────── 通用取值

  function self(g) {
    const p = g && g.player;

    if (!p || !p.pos || p.dead) {
      return null;
    }

    return p;
  }

  function hpOf(e) {
    if (!e) {
      return 0;
    }

    if (typeof e.hp === 'number') {
      return e.hp;
    }

    if (typeof e.health === 'number') {
      return e.health;
    }

    return 0;
  }

  function nameOf(e) {
    if (!e) {
      return '目标';
    }

    const n = e.name || e.username || e.nm || e.type || e.kind;

    return typeof n === 'string' && n ? n : '目标';
  }

  function headOf(e, ratio) {
    const r = typeof ratio === 'number' ? ratio : 0.9;

    return [e.pos[0], e.pos[1] + numOr(e.h, 1.8) * r, e.pos[2]];
  }

  function velOf(p) {
    if (!p) {
      return null;
    }

    if (!Array.isArray(p.vel)) {
      p.vel = [0, 0, 0];
    }

    return p.vel;
  }

  function holdShift(k) {
    return !!(k.ShiftLeft || k.ShiftRight);
  }

  // 引擎侧 eyeOf / viewDir 返回的是 {x,y,z}，内部一律归一化成 [x,y,z] 再算，
  // 混着按下标取会静默算出 NaN（表现为 fovGate 彻底失效、屏幕边缘指示器飘到 NaN）。
  function arr3(v, dflt) {
    const d = dflt || [0, 0, 0];

    if (Array.isArray(v) && v.length >= 3) {
      return v;
    }

    if (v && typeof v === 'object') {
      return [numOr(v.x, d[0]), numOr(v.y, d[1]), numOr(v.z, d[2])];
    }

    return d;
  }

  function eyeArr(e) {
    return arr3(eyeOf(e), [0, 0, 0]);
  }

  // 与准星水平方向的夹角（度），用于 Crosshair 排序
  function flatAngle(eye, fwd, pt) {
    const a = arr3(eye, [0, 0, 0]);
    const f = arr3(fwd, [0, 0, -1]);
    const q = arr3(pt, [0, 0, 0]);
    const dx = q[0] - a[0];
    const dz = q[2] - a[2];
    const len = Math.hypot(dx, dz) || 1;
    const fl = Math.hypot(f[0], f[2]) || 1;
    const cosv = (dx * f[0] + dz * f[2]) / (len * fl);
    const out = Math.acos(clampN(cosv, -1, 1)) / DEG;

    return Number.isFinite(out) ? out : 0;
  }

  /**
   * 统一选目标：距离 / 视线 / 准星夹角三重过滤。
   *
   * o = { range, walls, fovGate, ally, part }
   *   walls  true = 不检查视线（隔墙也收）
   *   ally   true = 保留队友
   */
  function pickPool(g, p, o) {
    const eye = eyeArr(p);
    const fwd = arr3(viewDir(p), [0, 0, -1]);
    const out = [];
    const list = players(g);
    const part = typeof o.part === 'number' ? o.part : 0.9;

    for (let i = 0; i < list.length; i += 1) {
      const e = list[i];

      if (!e || !e.pos || !aliveEntity(e)) {
        continue;
      }

      // 自己的 netId 距离恒为 0，不排掉的话任何按距离排序的池子首位都是自己
      if (e === p || (p.netId != null && e.netId === p.netId)) {
        continue;
      }

      if (!o.ally && isAlly(e)) {
        continue;
      }

      const d = dist(e.pos, p.pos);

      if (!(d <= o.range)) {
        continue;
      }

      const aim = headOf(e, part);

      if (o.fovGate > 0 && flatAngle(eye, fwd, aim) > o.fovGate) {
        continue;
      }

      if (!o.walls && !clearLine(g, eye, aim, false)) {
        continue;
      }

      out.push({ e: e, d: d, aim: aim, off: flatAngle(eye, fwd, aim) });
    }

    return out;
  }

  // order: 0 Distance / 1 Health / 2 Crosshair
  function sortPool(list, order) {
    if (order === 1) {
      list.sort((a, b) => hpOf(a.e) - hpOf(b.e));

      return;
    }

    if (order === 2) {
      list.sort((a, b) => a.off - b.off);

      return;
    }

    list.sort((a, b) => a.d - b.d);
  }

  // ───────────────────────────────────────────────────────────── HUD 画布

  let hudCanvas = null;
  let hudCtx = null;
  let hudStamp = 0;
  // 帧令牌：同一动画帧内所有绘制模块共享一次清屏，跨帧必定清屏。
  // 旧实现按 6ms 时差判「同一帧」，两个模块落同一帧但间隔 >6ms 就互相擦掉，
  // 间隔 <6ms 又会在错误帧上叠加，表现就是 ESP/血条闪一下没了。
  let hudFrameId = -1;
  let hudTick = 0;
  let hudTickQueued = false;
  function queueHudTick() {
    if (hudTickQueued) return;
    hudTickQueued = true;
    const bump = () => { hudTickQueued = false; hudTick++; };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(bump);
    else setTimeout(bump, 16);
  }

  // 游戏会用 document.write 重建文档，节点掉线必须重建
  function ctxFrame() {
    if (!hudCanvas || !hudCanvas.isConnected) {
      if (!document.body) {
        return null;
      }

      hudCanvas = document.createElement('canvas');
      hudCanvas.id = 'erosclient-extra-hud';
      hudCanvas.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:2147483000';
      document.body.appendChild(hudCanvas);
      hudCtx = hudCanvas.getContext('2d');
      hudStamp = 0;
    }

    if (!hudCtx) {
      return null;
    }

    // 与 UI 层同一套 DPR 规则（cap + 用户倍率），否则 UI 一层锐、游戏层一层糊
    const cap = Number(window.EROSCLIENT_DPR_CAP) > 0 ? Number(window.EROSCLIENT_DPR_CAP) : 2;
    const usr = Number(window.EROSCLIENT_DPR_SCALE);
    const usrScale = usr > 0 && usr <= 2 ? usr : 1;
    const dpr = Math.max(0.5, Math.min(window.devicePixelRatio || 1, cap) * usrScale);
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    const cw = Math.round(w * dpr);
    const ch = Math.round(h * dpr);

    if (hudCanvas.width !== cw || hudCanvas.height !== ch) {
      hudCanvas.width = cw;
      hudCanvas.height = ch;
    }

    hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 同一帧内多个绘制模块共用一个画布：按帧令牌判断，本帧第一次进来才清屏
    queueHudTick();
    if (hudTick !== hudFrameId) {
      hudFrameId = hudTick;
      hudStamp = now();
      hudCtx.clearRect(0, 0, w, h);
    }

    return hudCtx;
  }

  function label(ctx, x, y, str, scale, alpha) {
    const s = typeof scale === 'number' && scale > 0 ? scale : 1;
    const a = typeof alpha === 'number' ? alpha : 0.95;

    ctx.font = '600 ' + Math.round(11 * s) + 'px ui-monospace,Consolas,Menlo,monospace';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(0,0,0,' + (0.5 * a).toFixed(3) + ')';
    ctx.fillText(str, x + 1, y + 1);
    ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
    ctx.fillText(str, x, y);
  }

  // ───────────────────────────────────────────────────────────── 输入采样
  // AutoClicker 需要知道"用户自己按住了左键没有"，KeyStats 需要真实点击时间戳

  const clicks = [];
  let mouseHeld = false;

  window.addEventListener('mousedown', (ev) => {
    if (ev.button !== 0) {
      return;
    }

    mouseHeld = true;
    clicks.push(now());

    if (clicks.length > 128) {
      clicks.shift();
    }
  }, true);

  window.addEventListener('mouseup', (ev) => {
    if (ev.button === 0) {
      mouseHeld = false;
    }
  }, true);

  // ───────────────────────────────────────────────────────────── Combat

  function stepSilentAim(g, dt) {
    if (!on('silentaim') || !inWorld(g)) {
      return;
    }

    const p = self(g);

    if (!p) {
      return;
    }

    const range = num('silentaim', 'range', 6);
    const walls = flag('silentaim', 'walls', false);
    const gate = num('silentaim', 'fovGate', 0);
    const max = Math.max(1, Math.round(num('silentaim', 'maxTargets', 1)));
    const switchDelay = num('silentaim', 'switchDelay', 80);
    const st = stOf('silentaim');
    const stamp = now();
    const tickGap = 1000 / Math.max(1, num('silentaim', 'cps', 12));

    // 出手频率上限：不到间隔直接跳过，避免一帧内把目标列表全打完
    if (stamp - numOr(st.tick, 0) < tickGap) {
      return;
    }

    st.tick = stamp;

    const pool = pickPool(g, p, { range: range, walls: walls, fovGate: gate, ally: false, part: 0.9 });

    if (!pool.length) {
      st.target = null;

      return;
    }

    sortPool(pool, 0);

    let hit = 0;

    for (let i = 0; i < pool.length && hit < max; i += 1) {
      const e = pool[i].e;

      // 刚换过目标就等够 switchDelay，避免两个目标之间来回抖
      if (st.target && st.target !== e && stamp - numOr(st.at, 0) < switchDelay) {
        continue;
      }

      if (flag('silentaim', 'fullCharge', true)) {
        p.attackT = 200;
      }

      if (attackEntity(g, e, 'silentaim')) {
        if (st.target !== e) {
          st.target = e;
          st.at = stamp;
        }

        hit += 1;
      }
    }
  }

  function stepMultiAura(g, dt) {
    if (!on('multiaura') || !inWorld(g)) {
      return;
    }

    const p = self(g);

    if (!p) {
      return;
    }

    const st = stOf('multiaura');
    const gap = 1000 / Math.max(1, num('multiaura', 'cps', 10));

    if (now() - numOr(st.at, 0) < gap) {
      return;
    }

    const range = num('multiaura', 'range', 5.5);
    const order = Math.round(num('multiaura', 'order', 0));
    const walls = flag('multiaura', 'walls', false);
    const max = Math.max(1, Math.round(num('multiaura', 'maxTargets', 3)));

    const pool = pickPool(g, p, { range: range, walls: walls, fovGate: 0, ally: false, part: 0.7 });

    if (!pool.length) {
      return;
    }

    sortPool(pool, order);
    st.at = now();

    const n = Math.min(max, pool.length);

    for (let i = 0; i < n; i += 1) {
      const e = pool[i].e;

      if (flag('multiaura', 'fullCharge', true)) {
        p.attackT = 200;
      }

      try {
        g.attack(e);
      } catch {

      }

      clearInvul(e);
    }

    fire(g);
  }

  function stepHitSelect(g, dt) {
    if (!on('hitselect') || !inWorld(g)) {
      return;
    }

    const p = self(g);

    if (!p) {
      return;
    }

    const st = stOf('hitselect');
    const mode = Math.round(num('hitselect', 'mode', 0));
    const minHp = num('hitselect', 'minHealth', 0);
    const delay = num('hitselect', 'delay', 60);
    const hold = num('hitselect', 'hold', 200);
    const stamp = now();

    const pool = pickPool(g, p, { range: 6, walls: true, fovGate: 0, ally: false, part: 0.9 });

    if (!pool.length) {
      st.target = null;

      return;
    }

    sortPool(pool, 0);

    let row = null;

    // 锁定期内死抱同一个目标，过期才重新选
    for (let i = 0; i < pool.length; i += 1) {
      if (pool[i].e === st.target && stamp - numOr(st.at, 0) < hold) {
        row = pool[i];

        break;
      }
    }

    if (!row) {
      row = pool[0];
      st.target = row.e;
      st.at = stamp;
    }

    const e = row.e;

    if (mode === 0) {
      // First：对方进入蓄力才抢这一刀
      if (numOr(e.attackT, 0) < 40) {
        return;
      }
    } else if (mode === 1) {
      // Last：对方还在冷却才下手
      if (numOr(e.attackCd, 0) > 0) {
        return;
      }
    } else if (minHp > 0 && hpOf(e) > minHp) {
      return;
    }

    if (flag('hitselect', 'onlyKillable', false)) {
      const line = minHp > 0 ? minHp : 6;

      if (hpOf(e) > line) {
        return;
      }
    }

    if (stamp - numOr(st.fired, 0) < delay) {
      return;
    }

    p.attackT = 200;

    if (attackEntity(g, e, 'hitselect')) {
      st.fired = now();
    }
  }

  function stepAutoClicker(g, dt) {
    if (!on('autoclicker') || !g || !Array.isArray(g.mouseBtn)) {
      return;
    }

    const st = stOf('autoclicker');
    const onlyHold = flag('autoclicker', 'onlyHold', false);

    // 自己按下的那一发在 55ms 后回收，避免 mouseBtn 长期按住变成整帧连击
    if (!mouseHeld && numOr(st.own, 0) > 0 && now() - st.own > 55) {
      g.mouseBtn[0] = false;

      if ('mouseClicked0' in g) {
        g.mouseClicked0 = false;
      }

      st.own = 0;
    }

    if (onlyHold && !mouseHeld) {
      return;
    }

    const cps = Math.max(1, num('autoclicker', 'cps', 10));
    const jitter = num('autoclicker', 'jitter', 2);
    const drop = num('autoclicker', 'dropChance', 0);
    const burst = Math.max(1, Math.round(num('autoclicker', 'burst', 1)));
    const gap = 1000 / cps + (jitter > 0 ? (Math.random() * 2 - 1) * jitter : 0);

    if (now() - numOr(st.at, 0) < gap) {
      return;
    }

    st.at = now();

    if (drop > 0 && Math.random() * 100 < drop) {
      return;
    }

    for (let i = 0; i < burst; i += 1) {
      fire(g);
    }

    st.own = now();
  }

  function stepTargetStrafe(g, dt) {
    if (!on('targetstrafe') || !inWorld(g)) {
      return;
    }

    const p = self(g);

    if (!p) {
      return;
    }

    const v = velOf(p);

    if (!v) {
      return;
    }

    const st = stOf('targetstrafe');
    const radius = num('targetstrafe', 'radius', 3);
    const speed = num('targetstrafe', 'speed', 5);
    const dirMode = Math.round(num('targetstrafe', 'direction', 0));
    const combatOnly = flag('targetstrafe', 'combat', true);

    const pool = pickPool(g, p, { range: Math.max(radius * 4, 8), walls: true, fovGate: 0, ally: false, part: 0.9 });

    if (!pool.length) {
      st.sign = 0;

      if (combatOnly) {
        return;
      }

      return;
    }

    sortPool(pool, 0);

    const t = pool[0].e;
    const dx = t.pos[0] - p.pos[0];
    const dz = t.pos[2] - p.pos[2];
    const d = Math.hypot(dx, dz) || 1;
    const ux = dx / d;
    const uz = dz / d;

    // 切向 = 半径方向转 90°
    let tx = -uz;
    let tz = ux;

    if (dirMode === 1) {
      tx = -tx;
      tz = -tz;
    } else if (dirMode === 3) {
      if (!st.sign) {
        st.sign = Math.random() < 0.5 ? -1 : 1;
      }

      tx *= st.sign;
      tz *= st.sign;
    }

    // 径向纠偏：离太远往回拉，离太近往外推
    const radial = (d - radius) * 0.6;
    let vx = tx * speed + ux * radial;
    let vz = tz * speed + uz * radial;
    const len = Math.hypot(vx, vz);

    if (len > speed && len > 1e-4) {
      vx = (vx / len) * speed;
      vz = (vz / len) * speed;
    }

    v[0] = vx;
    v[2] = vz;

    // 起跳只在落地那一下给，按住了会连跳卡住引擎的跳跃冷却
    const wantJump = flag('targetstrafe', 'jump', false) && p.onGround;

    if (wantJump) {
      keys(g).Space = true;

      if (st) {
        st.heldSpace = true;
      }
    } else if (st && st.heldSpace) {
      keys(g).Space = false;
      st.heldSpace = false;
    }
  }

  // 引擎每帧 tick 完会重算 vel，绕圈/加速这类写 vel 的 step 得在它之后落笔
  try {
    const lateSteps = window.__erosclientLateSteps || (window.__erosclientLateSteps = []);

    if (!window.__erosclientLateStrafe) {
      window.__erosclientLateStrafe = true;
      lateSteps.push(function (g) {
        stepTargetStrafe(g, 0.016);
      });
    }
  } catch (e) {}

  // ───────────────────────────────────────────────────────────── Movement

  function stepStepUp(g, dt) {
    const p0 = g && g.player;
    const st = stOf('stepup');

    if (!p0) {
      return;
    }

    if (typeof st.base !== 'number') {
      st.base = numOr(p0.stepHeight, 0.55);
    }

    if (!on('stepup')) {
      // 关掉时把引擎原始抬升量还回去，否则会一直保留 1.05
      if (st.wrote) {
        p0.stepHeight = st.base;
        st.wrote = false;
      }

      return;
    }

    const height = num('stepup', 'height', 1.05);
    const onlySprint = flag('stepup', 'onlySprint', false);
    const cooldown = num('stepup', 'cooldown', 120);

    if (onlySprint && !holdShift(keys(g))) {
      p0.stepHeight = st.base;
      st.wrote = false;

      return;
    }

    const dir = inputDir(g);

    if (!dir.active) {
      p0.stepHeight = st.base;
      st.wrote = false;

      return;
    }

    if (numOr(st.hold, 0) > 0 && now() - st.hold < cooldown) {
      return;
    }

    if (p0.stepHeight !== height) {
      p0.stepHeight = height;
      st.wrote = true;
      st.hold = now();
    }
  }

  function stepWaterWalk(g, dt) {
    if (!on('waterwalk') || !inWorld(g)) {
      return;
    }

    const p = self(g);

    if (!p || !p.inWater) {
      return;
    }

    if (flag('waterwalk', 'surfaceOnly', false) && p.eyeInWater) {
      return;
    }

    const v = velOf(p);

    if (!v) {
      return;
    }

    const lift = num('waterwalk', 'lift', 0.12);
    const depth = num('waterwalk', 'depth', 1.5);
    let y = numOr(v[1], 0);

    // 下沉速度钳到 depth 换算出来的上限，越深越不让沉
    const sink = Math.max(0.05, depth * 0.2);

    if (y < 0) {
      y = Math.max(y, -sink);
    }

    v[1] = Math.max(y, lift);
  }

  function stepNoSwimDown(g, dt) {
    if (!on('noswimdown') || !inWorld(g)) {
      return;
    }

    const p = self(g);

    if (!p || !p.inWater) {
      return;
    }

    if (flag('noswimdown', 'onlyShift', false) && !holdShift(keys(g))) {
      return;
    }

    const v = velOf(p);

    if (!v) {
      return;
    }

    const lift = num('noswimdown', 'lift', 0.12);

    v[1] = Math.max(numOr(v[1], 0), lift);
  }

  function stepWallRun(g, dt) {
    if (!on('wallrun') || !inWorld(g)) {
      return;
    }

    const p = self(g);

    if (!p) {
      return;
    }

    const v = velOf(p);

    if (!v) {
      return;
    }

    const st = stOf('wallrun');
    const range = num('wallrun', 'range', 0.9);
    const speed = num('wallrun', 'speed', 6);
    const vertical = num('wallrun', 'vertical', 0.15);
    const maxTime = num('wallrun', 'maxTime', 1200);

    const dir = inputDir(g);

    if (!dir.active) {
      st.at = 0;

      return;
    }

    const eye = eyeArr(p);
    const yaw = numOr(p.yaw, 0);
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);

    // clearLine 返回 true = 视线畅通，取反才是有墙
    const wallL = !clearLine(g, eye, [eye[0] - rx * range, eye[1], eye[2] - rz * range], false);
    const wallR = !clearLine(g, eye, [eye[0] + rx * range, eye[1], eye[2] + rz * range], false);
    const wallF = !clearLine(g, eye, [eye[0] + fx * range, eye[1], eye[2] + fz * range], false);

    if (!wallL && !wallR && !wallF) {
      st.at = 0;

      return;
    }

    if (!st.at) {
      st.at = now();
    }

    if (now() - st.at > maxTime) {
      return;
    }

    v[0] = dir.x * speed;
    v[2] = dir.z * speed;

    if (vertical !== 0) {
      v[1] = Math.max(numOr(v[1], 0), vertical);
    }

    if (p.onGround) {
      keys(g).Space = true;
    }
  }

  function stepMoonwalk(g, dt) {
    if (!on('moonwalk') || !inWorld(g)) {
      return;
    }

    const p = self(g);

    if (!p) {
      return;
    }

    const v = velOf(p);

    if (!v) {
      return;
    }

    const dir = inputDir(g);

    if (!dir.active) {
      return;
    }

    if (flag('moonwalk', 'onlyGround', true) && !p.onGround) {
      return;
    }

    const speed = num('moonwalk', 'speed', 6);

    // 输入方向取反：W 变后退，但速度保持满值
    v[0] = -dir.x * speed;
    v[2] = -dir.z * speed;
  }

  // ───────────────────────────────────────────────────────────── Player

  function stepAntiAFK(g, dt) {
    if (!on('antiafk') || !inWorld(g)) {
      return;
    }

    const p = self(g);

    if (!p) {
      return;
    }

    const st = stOf('antiafk');
    const interval = num('antiafk', 'interval', 4000);

    if (now() - numOr(st.at, 0) < interval) {
      return;
    }

    st.at = now();

    const mode = Math.round(num('antiafk', 'mode', 0));
    const amount = num('antiafk', 'amount', 25);
    const jump = flag('antiafk', 'jump', true);
    const pickMode = mode === 3 ? Math.floor(Math.random() * 3) : mode;

    if (pickMode === 0 || pickMode === 2) {
      p.yaw = numOr(p.yaw, 0) + (Math.random() * 2 - 1) * amount * DEG;
    }

    if (pickMode === 1 || pickMode === 2) {
      const v = velOf(p);

      if (v) {
        const ang = Math.random() * Math.PI * 2;
        v[0] += Math.cos(ang) * 2.5;
        v[2] += Math.sin(ang) * 2.5;
      }
    }

    if (jump && p.onGround) {
      keys(g).Space = true;
    }
  }

  function stepAutoLook(g, dt) {
    if (!on('autolook') || !inWorld(g)) {
      return;
    }

    const p = self(g);

    if (!p) {
      return;
    }

    const range = num('autolook', 'range', 24);
    const smooth = num('autolook', 'smooth', 4);
    const maxStep = num('autolook', 'maxStep', 6);
    const noAlly = flag('autolook', 'ignoreAlly', true);

    const pool = pickPool(g, p, { range: range, walls: true, fovGate: 0, ally: !noAlly, part: 0.9 });

    if (!pool.length) {
      return;
    }

    sortPool(pool, 0);

    aimTowards(p, pool[0].aim, smooth, dt, maxStep);
  }

  function stepViewLock(g, dt) {
    if (!on('viewlock') || !inWorld(g)) {
      return;
    }

    const p = self(g);

    if (!p) {
      return;
    }

    if (!flag('viewlock', 'lockPitch', true)) {
      return;
    }

    const target = num('viewlock', 'pitch', 0) * DEG;
    const smooth = num('viewlock', 'smooth', 6);
    const k = smooth <= 0 ? 1 : Math.min(1, dt * smooth);

    p.pitch = clampN(p.pitch + (target - p.pitch) * k, -1.5699, 1.5699);
  }

  function stepSpectate(g, dt) {
    if (!on('spectate') || !inWorld(g)) {
      return;
    }

    const p = self(g);

    if (!p) {
      return;
    }

    const st = stOf('spectate');
    const range = num('spectate', 'range', 32);
    const mode = Math.round(num('spectate', 'mode', 0));
    const cycle = num('spectate', 'cycleMs', 4000);

    const pool = pickPool(g, p, { range: range, walls: true, fovGate: 0, ally: true, part: 0.9 });

    if (!pool.length) {
      st.idx = 0;

      return;
    }

    sortPool(pool, 0);

    if (mode === 1 && now() - numOr(st.at, 0) > cycle) {
      st.at = now();
      st.idx = (numOr(st.idx, 0) + 1) % pool.length;
    }

    const idx = mode === 1 ? Math.min(numOr(st.idx, 0), pool.length - 1) : 0;

    // 转得快、但留一点惯性，看起来像在跟镜
    aimTowards(p, pool[idx].aim, 60, dt, 45);
  }

  // ───────────────────────────────────────────────────────────── Visual

  function stepRadar(g, dt) {
    if (!on('radar')) {
      return;
    }

    const p = self(g);

    if (!p) {
      return;
    }

    const ctx = ctxFrame();

    if (!ctx) {
      return;
    }

    const size = num('radar', 'size', 140);
    const range = Math.max(1, num('radar', 'range', 48));
    const x = num('radar', 'x', 20);
    const y = num('radar', 'y', 20);
    const rot = flag('radar', 'rotate', true);
    const allyOn = flag('radar', 'ally', true);

    const cx = x + size / 2;
    const cy = y + size / 2;
    const R = size / 2 - 2;

    ctx.save();

    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10,12,16,0.55)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx - R, cy);
    ctx.lineTo(cx + R, cy);
    ctx.moveTo(cx, cy - R);
    ctx.lineTo(cx, cy + R);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.stroke();

    const yaw = numOr(p.yaw, 0);
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);

    const list = players(g);

    for (let i = 0; i < list.length; i += 1) {
      const e = list[i];

      if (!e || !e.pos) {
        continue;
      }

      const ally = isAlly(e);

      if (!allyOn && ally) {
        continue;
      }

      const dx = e.pos[0] - p.pos[0];
      const dz = e.pos[2] - p.pos[2];
      let u;
      let w;

      if (rot) {
        u = dx * rx + dz * rz;
        w = dx * fx + dz * fz;
      } else {
        u = dx;
        w = dz;
      }

      if (Math.abs(u) > range || Math.abs(w) > range) {
        continue;
      }

      const sx = cx + (u / range) * R;
      const sy = cy - (w / range) * R;

      ctx.beginPath();
      ctx.arc(sx, sy, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = ally ? 'rgba(90,200,255,0.9)' : 'rgba(255,80,80,0.95)';
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
  }

  // HitLog 靠包住 g.attack 拿命中事件，一局一个 g，重开自动重挂
  function hookAttack(g) {
    if (!g || typeof g.attack !== 'function' || g.__erosclientHitlog) {
      return;
    }

    const orig = g.attack;

    if (orig.__erosclient) {
      return;
    }

    const wrapped = function (e) {
      const r = orig.apply(this, arguments);

      try {
        recordHit(this, e);
      } catch {

      }

      return r;
    };

    wrapped.__erosclient = true;
    g.attack = wrapped;
    g.__erosclientHitlog = true;
  }

  function recordHit(g, e) {
    const sess = stOf('sessioninfo');
    sess.hits = numOr(sess.hits, 0) + 1;

    if (!on('hitlog') || !e || !e.pos) {
      return;
    }

    const st = stOf('hitlog');
    const p = g && g.player;
    const d = p && p.pos ? dist(p.pos, e.pos) : 0;

    if (!st.rows) {
      st.rows = [];
    }

    st.rows.push({ name: nameOf(e), d: d, at: now(), hp: hpOf(e) });

    if (st.rows.length > 40) {
      st.rows.splice(0, st.rows.length - 40);
    }
  }

  function stepHitLog(g, dt) {
    if (!on('hitlog')) {
      return;
    }

    hookAttack(g);

    const st = stOf('hitlog');
    const ctx = ctxFrame();

    if (!ctx) {
      return;
    }

    const keep = num('hitlog', 'dur', 2500);
    const maxLines = Math.max(1, Math.round(num('hitlog', 'max', 5)));
    const scale = num('hitlog', 'scale', 1);
    const x = num('hitlog', 'x', 20);
    const y = num('hitlog', 'y', 400);
    const stamp = now();
    const rows = [];

    if (st.rows) {
      const alive = [];

      for (let i = 0; i < st.rows.length; i += 1) {
        if (stamp - st.rows[i].at < keep) {
          alive.push(st.rows[i]);
        }
      }

      st.rows = alive;

      const start = Math.max(0, alive.length - maxLines);

      for (let i = alive.length - 1; i >= start; i -= 1) {
        rows.push(alive[i]);
      }
    }

    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      const life = 1 - (stamp - row.at) / keep;
      const text = row.name + '  ' + row.d.toFixed(1) + 'm  ' + Math.round(row.hp);
      label(ctx, x, y + i * 14 * scale, text, scale, clampN(life, 0.19, 1) * 0.95);
    }
  }

  function stepSessionInfo(g, dt) {
    if (!on('sessioninfo')) {
      return;
    }

    const st = stOf('sessioninfo');

    if (st.game !== g) {
      st.game = g;
      st.start = now();
      st.hits = 0;
    }

    hookAttack(g);

    const ctx = ctxFrame();

    if (!ctx) {
      return;
    }

    const scale = num('sessioninfo', 'scale', 1);
    const dur = now() - numOr(st.start, now());
    const mm = Math.floor(dur / 60000);
    const ss = Math.floor(dur / 1000) % 60;
    let line = '';

    if (flag('sessioninfo', 'uptime', true)) {
      line += 'UP ' + mm + ':' + (ss < 10 ? '0' : '') + ss;
    }

    if (flag('sessioninfo', 'attack', true)) {
      line += (line ? '  ' : '') + 'HIT ' + Math.round(numOr(st.hits, 0));
    }

    if (line) {
      label(ctx, num('sessioninfo', 'x', 20), num('sessioninfo', 'y', 540), line, scale, 0.95);
    }
  }

  function stepCrosshair(g, dt) {
    if (!on('crosshair')) {
      return;
    }

    const ctx = ctxFrame();

    if (!ctx) {
      return;
    }

    const size = num('crosshair', 'size', 9);
    const gap = num('crosshair', 'gap', 4);
    const width = num('crosshair', 'width', 2);
    const alpha = clampN(num('crosshair', 'alpha', 100) / 100, 0, 1);
    const shape = Math.round(num('crosshair', 'shape', 0));
    const cx = (window.innerWidth || 1280) / 2;
    const cy = (window.innerHeight || 720) / 2;

    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,' + alpha.toFixed(3) + ')';
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = width;

    if (shape === 1) {
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1.2, width * 0.8), 0, Math.PI * 2);
      ctx.fill();
    } else if (shape === 2) {
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(2, size), 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(cx - gap - size, cy);
      ctx.lineTo(cx - gap, cy);
      ctx.moveTo(cx + gap, cy);
      ctx.lineTo(cx + gap + size, cy);
      ctx.moveTo(cx, cy - gap - size);
      ctx.lineTo(cx, cy - gap);
      ctx.moveTo(cx, cy + gap);
      ctx.lineTo(cx, cy + gap + size);
      ctx.stroke();
    }

    ctx.restore();
  }

  // ───────────────────────────────────────────────────────────── Misc

  function stepKeyStats(g, dt) {
    if (!on('keystats')) {
      return;
    }

    const ctx = ctxFrame();

    if (!ctx) {
      return;
    }

    const win = Math.max(200, num('keystats', 'window', 1000));
    const stamp = now();

    while (clicks.length && stamp - clicks[0] > win) {
      clicks.shift();
    }

    const cps = ((clicks.length * 1000) / win).toFixed(1);
    const k = g && g.player ? keys(g) : {};
    const held = [];

    for (const id of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ControlLeft']) {
      if (k[id]) {
        held.push(id.replace('Left', '').toUpperCase());
      }
    }

    let line = 'CPS ' + cps;

    if (held.length) {
      line += '  ' + held.join(' ');
    }

    label(
      ctx,
      num('keystats', 'x', 20),
      num('keystats', 'y', 500),
      line,
      num('keystats', 'scale', 1),
      0.95
    );
  }

  function stepPerfGuard(g, dt) {
    if (!on('perfguard')) {
      return;
    }

    const st = stOf('perfguard');
    const sample = Math.max(500, num('perfguard', 'sample', 2000));
    const stamp = now();

    st.frames = numOr(st.frames, 0) + 1;

    if (!st.since) {
      st.since = stamp;
    }

    const span = stamp - st.since;

    if (span < sample) {
      return;
    }

    const fps = (st.frames * 1000) / span;

    st.frames = 0;
    st.since = stamp;
    st.fps = fps;

    const low = num('perfguard', 'lowFps', 40);

    if (fps < low && flag('perfguard', 'visual', true) && !st.low) {
      st.low = true;
      postPerf(fps, false);

      return;
    }

    if (st.low && flag('perfguard', 'restore', true) && fps > low + 5) {
      st.low = false;
      postPerf(fps, true);
    }
  }

  // 游戏在 iframe 里，UI 在父页面，帧率只能靠 postMessage 递出去
  function postPerf(fps, restore) {
    try {
      window.parent.postMessage(
        { channel: 'erosclient-perf', type: 'throttle', fps: Math.round(fps), restore: !!restore },
        '*'
      );
    } catch {

    }
  }

  // ───────────────────────────────────────────────────────────── Combat 调速
  // aura / killaura / infiniteaura 三个原版战斗模块的出手节奏原本写死，
  // 界面上的 CPS 与 Max Targets 必须真正落到 g.attack 上，否则调了不生效。

  const TUNE_IDS = ['killaura', 'aura', 'infiniteaura'];

  function tuneModule() {
    for (let i = 0; i < TUNE_IDS.length; i += 1) {
      if (on(TUNE_IDS[i])) {
        return TUNE_IDS[i];
      }
    }

    return null;
  }

  function installAttackThrottle(g) {
    if (!g || typeof g.attack !== 'function' || g.__erosclientThrottled) {
      return;
    }

    const orig = g.attack;

    function throttled() {
      const id = tuneModule();

      if (id) {
        const st = stOf('combat-tune');
        const t = now();
        const gap = 1000 / Math.max(1, num(id, 'cps', 12));
        const maxPer = Math.max(1, Math.round(num(id, 'maxTargets', 1)));

        // 每 1/cps 毫秒重置一次配额，窗口内最多出手 maxTargets 次
        if (t - numOr(st.win, 0) >= gap) {
          st.win = t;
          st.count = 0;
        }

        st.count = numOr(st.count, 0);

        if (st.count >= maxPer) {
          return undefined;
        }

        st.count += 1;
      }

      return orig.apply(this, arguments);
    }

    try {
      g.attack = throttled;
      g.__erosclientThrottled = true;
    } catch (e) {

    }
  }

  function stepCombatTune(g, dt) {
    installAttackThrottle(g);
  }

  // ───────────────────────────────────────────────────────────── 战斗向视觉叠加
  //
  // 硬约束（对齐加固层）：
  //   1. 不向 player / game / entity 挂任何自有属性，引擎的 icUnknown 会采集自带属性名；
  //      所有跨帧状态一律放本地 Map，实体对象当 key。
  //   2. 不新建 canvas / 不建 .sw- 节点，全部画在 ctxFrame() 那一层。
  //   3. 不包装任何引擎原型方法，伤害与连击只靠血量差推算。

  const projOut = { x: 0, y: 0, z: 0 };

  function wrapPi(a) {
    let r = a;

    while (r > Math.PI) {
      r -= Math.PI * 2;
    }

    while (r < -Math.PI) {
      r += Math.PI * 2;
    }

    return r;
  }

  function viewFov(g) {
    const cur = numOr(g && g.curFov, 0);

    if (cur > 1) {
      return clampN(cur, 10, 170);
    }

    const cfg = numOr(g && g.settings && g.settings.fov, 0);

    return clampN(cfg > 1 ? cfg : 70, 10, 170);
  }

  // 世界坐标 → 屏幕 CSS 像素。与 erosclient-game.js 的 project 同一套算法，
  // 那边是模块私有拿不到，这里按同一几何重写一份。
  function project(g, pt, out) {
    const p = g && g.player;

    if (!p || !pt) {
      return false;
    }

    const camPos = g.renderer && g.renderer.camPos;
    const third = Number(g.perspective) !== 0;
    let eye = null;

    if (third && Array.isArray(camPos) && camPos.length >= 3) {
      eye = camPos;
    } else {
      // eyeOf 返回的是 {x,y,z}，这里统一成数组形状，下面按下标取值
      const eo = eyeOf(p);

      eye = eo ? [eo.x, eo.y, eo.z] : null;
    }

    if (!eye) {
      return false;
    }

    const look = p.look || null;
    const yaw = numOr(p.yaw, numOr(look && look.yaw, 0));
    const pitch = numOr(p.pitch, numOr(look && look.pitch, 0));
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const fx = -sy * cp;
    const fy = sp;
    const fz = -cy * cp;
    const rx = cy;
    const rz = -sy;
    const ux = -rz * fy;
    const uy = rz * fx - rx * fz;
    const uz = rx * fy;
    const dx = pt[0] - eye[0];
    const dy = pt[1] - eye[1];
    const dz = pt[2] - eye[2];
    const depth = dx * fx + dy * fy + dz * fz;

    if (!(depth > 0.06)) {
      return false;
    }

    const tanHalf = Math.tan(viewFov(g) * Math.PI / 360) || 0.7;
    const W = window.innerWidth || 1280;
    const H = window.innerHeight || 720;
    const aspect = W / H || 1.7778;
    const nx = (dx * rx + dz * rz) / depth / (tanHalf * aspect);
    const ny = (dx * ux + dy * uy + dz * uz) / depth / tanHalf;

    out.x = (nx * 0.5 + 0.5) * W;
    out.y = (0.5 - ny * 0.5) * H;
    out.z = depth;

    return true;
  }

  function maxHpOf(e) {
    const m = numOr(e && e.maxHealth, 0) || numOr(e && e.maxHp, 0);

    return m > 0 ? m : 20;
  }

  function armorOf(e) {
    const inv = e && e.inv;

    if (!inv || typeof inv.armorPoints !== 'function') {
      return -1;
    }

    try {
      const v = inv.armorPoints();

      return isFinite(v) ? Number(v) : -1;
    } catch (err) {
      return -1;
    }
  }

  // 手持物品：Player.inv.held 是 getter，返回 { id, count }
  function heldOf(e) {
    const inv = e && e.inv;

    if (!inv || !('held' in inv)) {
      return null;
    }

    let st = null;

    try {
      st = inv.held || null;
    } catch (err) {
      return null;
    }

    if (!st || !st.id) {
      return null;
    }

    let nm = '';

    try {
      const it = window.ITEMS && window.ITEMS[st.id];

      if (it) {
        nm = it.name || it.key || '';
      }
    } catch (err) {
      nm = '';
    }

    if (!nm) {
      nm = String(st.id).replace(/^[a-z]+\./, '');
    }

    return { name: String(nm), count: Math.max(1, Math.round(numOr(st.count, 1))) };
  }

  // 目标是否把视角对着我。yaw=0 时朝向 -Z，故朝向向量为 (-sin yaw, -cos yaw)。
  function aimedAtMe(p, e) {
    if (!p || !p.pos || !e || !e.pos) {
      return false;
    }

    const dx = p.pos[0] - e.pos[0];
    const dz = p.pos[2] - e.pos[2];

    if (Math.hypot(dx, dz) < 1e-4) {
      return false;
    }

    const want = Math.atan2(-dx, -dz);

    return Math.abs(wrapPi(want - numOr(e.yaw, 0))) < 0.44;
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);

    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function textAt(ctx, x, y, str, px, alpha, align, color, shadow) {
    const a = typeof alpha === 'number' ? alpha : 0.95;
    const sh = typeof shadow === 'number' ? shadow : 0.55;

    ctx.font = '600 ' + Math.max(6, Math.round(px)) + 'px ui-monospace,Consolas,Menlo,monospace';
    ctx.textBaseline = 'top';
    ctx.textAlign = align || 'left';

    if (sh > 0) {
      ctx.fillStyle = 'rgba(0,0,0,' + (sh * a).toFixed(3) + ')';
      ctx.fillText(str, x + 1, y + 1);
    }

    ctx.fillStyle = color || 'rgba(255,255,255,' + a.toFixed(3) + ')';
    ctx.fillText(str, x, y);
    ctx.textAlign = 'left';
  }

  function ringWorld(g, ctx, cx, y, cz, radius, stroke, width, seg) {
    const n = Math.max(8, Math.round(seg || 30));
    let pen = false;

    ctx.beginPath();

    for (let i = 0; i <= n; i += 1) {
      const a = (i / n) * Math.PI * 2;
      const pt = [cx + Math.cos(a) * radius, y, cz + Math.sin(a) * radius];

      if (!project(g, pt, projOut)) {
        pen = false;
        continue;
      }

      if (pen) {
        ctx.lineTo(projOut.x, projOut.y);
      } else {
        ctx.moveTo(projOut.x, projOut.y);
        pen = true;
      }
    }

    ctx.strokeStyle = stroke;
    ctx.lineWidth = width || 1.4;
    ctx.stroke();
  }

  // ── TargetHUD：面板锚在目标头顶，投影跟随 ──────────────────────

  const thState = new Map();
  let thPruneAt = 0;

  function stepTargetHUD2(g, dt) {
    if (!on('targethud')) {
      return;
    }

    const p = self(g);

    if (!p || !inWorld(g)) {
      return;
    }

    const range = num('targethud', 'range', 48);
    const mode = Math.round(num('targethud', 'mode', 0));
    const pool = pickPool(g, p, {
      range: range,
      walls: true,
      fovGate: 0,
      ally: flag('targethud', 'ally', false),
      part: 0.9
    });

    if (!pool.length) {
      return;
    }

    sortPool(pool, mode === 1 ? 2 : mode === 2 ? 1 : 0);

    const ctx = ctxFrame();

    if (!ctx) {
      return;
    }

    const row = pool[0];
    const e = row.e;
    const s = clampN(num('targethud', 'scale', 1), 0.5, 3);
    const anchor = Math.round(num('targethud', 'anchor', 0));
    const alpha = clampN(num('targethud', 'alpha', 100), 0, 100) / 100;
    const hp = hpOf(e);
    const maxHp = maxHpOf(e);
    const ratio = clampN(hp / maxHp, 0, 1);

    // 血条平滑：主条快速追，残影条慢速落
    const st = thState.get(e) || { shown: ratio, ghost: ratio, hold: 0 };

    thState.set(e, st);

    const shownK = clampN(1 - Math.exp(-((dt || 0.016) * 18)), 0.05, 1);

    st.shown += (ratio - st.shown) * shownK;

    if (st.ghost < st.shown) {
      st.ghost = st.shown;
      st.hold = 0.42;
    } else if (st.hold > 0) {
      st.hold -= dt || 0.016;
    } else {
      st.ghost += (st.shown - st.ghost) * clampN(1 - Math.exp(-((dt || 0.016) * 4.2)), 0.02, 1);
    }

    const W = 156 * s;
    const H = 46 * s;
    let ax = 0;
    let ay = 0;

    if (anchor === 1) {
      ax = num('targethud', 'x', 20) + W / 2;
      ay = num('targethud', 'y', 90) + H;
    } else {
      const top = [e.pos[0], e.pos[1] + numOr(e.h, 1.8) * 1.04, e.pos[2]];

      if (!project(g, top, projOut)) {
        return;
      }

      ax = projOut.x;
      ay = projOut.y - 8 * s;
    }

    const bx = Math.round(ax - W / 2);
    const by = Math.round(ay - H);

    ctx.globalAlpha = alpha;

    roundRect(ctx, bx, by, W, H, 5 * s);
    ctx.fillStyle = 'rgba(9,10,13,0.78)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 第一行：名字 + 瞄准标记
    const nm = String(nameOf(e)).slice(0, 16);
    const px = bx + 7 * s;
    let nameColor = 'rgba(255,255,255,0.96)';
    let tag = '';

    if (aimedAtMe(p, e)) {
      nameColor = 'rgba(255,214,102,0.98)';
      tag = 'AIM';
    }

    textAt(ctx, px, by + 5 * s, nm, 12 * s, 0.96, 'left', nameColor);

    if (tag) {
      textAt(ctx, bx + W - 7 * s, by + 6 * s, tag, 9 * s, 0.9, 'right', 'rgba(255,214,102,0.95)');
    }

    // 第二行：血条（底 + 残影 + 主条）
    const barX = px;
    const barY = by + 23 * s;
    const barW = W - 14 * s;
    const barH = 6 * s;

    roundRect(ctx, barX, barY, barW, barH, barH / 2);
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fill();

    if (st.ghost > 0.001) {
      roundRect(ctx, barX, barY, barW * clampN(st.ghost, 0, 1), barH, barH / 2);
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.fill();
    }

    if (st.shown > 0.001) {
      roundRect(ctx, barX, barY, barW * clampN(st.shown, 0, 1), barH, barH / 2);
      ctx.fillStyle = ratio > 0.6
        ? 'rgba(124,255,158,0.95)'
        : ratio > 0.3
          ? 'rgba(255,206,92,0.95)'
          : 'rgba(255,92,92,0.96)';
      ctx.fill();
    }

    // 血条右端标数值
    if (flag('targethud', 'hpText', true)) {
      textAt(ctx, bx + W - 7 * s, barY - 3 * s, Math.ceil(hp) + '/' + Math.ceil(maxHp),
        9 * s, 0.9, 'right', 'rgba(228,232,238,0.92)');
    }

    // 第三行：距离 / 武器 / 护甲
    const bits = [];

    if (flag('targethud', 'distance', true)) {
      bits.push(row.d.toFixed(1) + 'm');
    }

    if (flag('targethud', 'held', true)) {
      const h = heldOf(e);

      if (h) {
        bits.push(h.count > 1 ? h.name + ' x' + h.count : h.name);
      }
    }

    if (flag('targethud', 'armor', true)) {
      const ap = armorOf(e);

      if (ap > 0) {
        bits.push('AR' + Math.round(ap));
      }
    }

    if (bits.length) {
      textAt(ctx, px, by + 33 * s, bits.join('  ').slice(0, 30), 9 * s, 0.82,
        'left', 'rgba(170,178,190,0.95)', 0.4);
    }

    // 目标脚下画个定位圈，跳起来也不会看丢
    if (flag('targethud', 'ring', true)) {
      ringWorld(g, ctx, e.pos[0], e.pos[1] + 0.04, e.pos[2], Math.max(0.3, numOr(e.w, 0.6) * 0.75),
        ratio > 0.3 ? 'rgba(255,255,255,0.28)' : 'rgba(255,92,92,0.5)', 1.2 * s, 24);
    }

    ctx.globalAlpha = 1;

    const t = now();

    if (t - thPruneAt > 4000) {
      thPruneAt = t;

      const live = new Set(players(g));

      thState.forEach((v, k) => {
        if (!live.has(k)) {
          thState.delete(k);
        }
      });
    }
  }

  // ── DamageIndicator：血量差推算伤害，飘字 + 统计 ─────────────────

  const dmgPrev = new Map();
  const dmgFloats = [];
  let dmgTotal = 0;
  let dmgWindow = [];
  let dmgPruneAt = 0;

  function stepDamageIndicator(g, dt) {
    const wantFloat = on('damageindicator');
    const wantTotal = on('damageindicator');

    if (!wantFloat && !wantTotal) {
      dmgPrev.clear();
      dmgFloats.length = 0;

      return;
    }

    const p = self(g);

    if (!p || !inWorld(g)) {
      return;
    }

    const list = players(g);
    const t = now();
    const life = clampN(num('damageindicator', 'dur', 900), 200, 4000) / 1000;
    const rise = clampN(num('damageindicator', 'rise', 1.1), 0, 4);
    const s = clampN(num('damageindicator', 'scale', 1), 0.5, 3);

    for (let i = 0; i < list.length; i += 1) {
      const e = list[i];

      if (!e || !e.pos || e === p) {
        continue;
      }

      const hp = hpOf(e);
      const prev = dmgPrev.get(e);

      dmgPrev.set(e, hp);

      if (typeof prev !== 'number') {
        continue;
      }

      const delta = prev - hp;

      if (delta <= 0.05) {
        continue;
      }

      dmgTotal += delta;
      dmgWindow.push({ v: delta, at: t });

      if (wantFloat) {
        dmgFloats.push({
          x: e.pos[0],
          y: e.pos[1] + numOr(e.h, 1.8) * 0.92,
          z: e.pos[2],
          drift: (Math.random() - 0.5) * 0.34,
          v: delta,
          born: t
        });
      }
    }

    if (dmgFloats.length > 64) {
      dmgFloats.splice(0, dmgFloats.length - 64);
    }

    // 5 秒 DPS 窗口
    while (dmgWindow.length && t - dmgWindow[0].at > 5000) {
      dmgWindow.shift();
    }

    const ctx = wantFloat ? ctxFrame() : null;

    if (ctx) {
      for (let i = dmgFloats.length - 1; i >= 0; i -= 1) {
        const f = dmgFloats[i];
        const age = (t - f.born) / 1000;

        if (age >= life) {
          dmgFloats.splice(i, 1);
          continue;
        }

        const prog = age / life;
        const pt = [f.x + f.drift * prog, f.y + rise * prog, f.z];

        if (!project(g, pt, projOut)) {
          continue;
        }

        const pop = prog < 0.15 ? 1 + (0.15 - prog) * 2.4 : 1;
        const a = prog < 0.7 ? 1 : 1 - (prog - 0.7) / 0.3;
        const mag = clampN(Math.log10(Math.max(1, f.v) + 1) * 5 + 10, 11, 22);

        textAt(ctx, projOut.x, projOut.y, '-' + (Math.round(f.v * 10) / 10),
          mag * s * pop, a * 0.95, 'center',
          'rgba(255,' + Math.round(120 + 100 * (1 - prog)) + ',120,1)');
      }
    }

    // 总伤害面板
    if (flag('damageindicator', 'total', true)) {
      const ctx2 = ctxFrame();

      if (!ctx2) {
        return;
      }

      const sum = dmgWindow.reduce((acc, r) => acc + r.v, 0);
      const dps = dmgWindow.length ? sum / Math.max(1, (t - dmgWindow[0].at) / 1000) : 0;
      const x = num('damageindicator', 'x', 20);
      const y = num('damageindicator', 'y', 620);

      textAt(ctx2, x, y, 'DMG ' + Math.round(dmgTotal), 11 * s, 0.92, 'left', 'rgba(255,140,140,0.95)');
      textAt(ctx2, x, y + 13 * s, 'DPS ' + (Math.round(dps * 10) / 10), 10 * s, 0.8, 'left', 'rgba(200,206,216,0.9)');
    }

    if (t - dmgPruneAt > 4000) {
      dmgPruneAt = t;

      const live = new Set(list);

      dmgPrev.forEach((v, k) => {
        if (!live.has(k)) {
          dmgPrev.delete(k);
        }
      });
    }
  }

  // ── ComboCounter：连续命中计数与累计伤害 ─────────────────────────

  let comboHits = 0;
  let comboDmg = 0;
  let comboBest = 0;
  let comboLast = 0;
  let comboSeen = new Map();

  function stepCombo(g, dt) {
    if (!on('combo')) {
      comboSeen.clear();

      return;
    }

    const p = self(g);

    if (!p || !inWorld(g)) {
      return;
    }

    const list = players(g);
    const t = now();
    const gap = clampN(num('combo', 'gap', 1200), 200, 8000);

    for (let i = 0; i < list.length; i += 1) {
      const e = list[i];

      if (!e || !e.pos || e === p) {
        continue;
      }

      const hp = hpOf(e);
      const prev = comboSeen.get(e);

      comboSeen.set(e, hp);

      if (typeof prev !== 'number' || prev - hp <= 0.05) {
        continue;
      }

      if (t - comboLast > gap) {
        comboHits = 0;
        comboDmg = 0;
      }

      comboHits += 1;
      comboDmg += prev - hp;
      comboLast = t;

      if (comboHits > comboBest) {
        comboBest = comboHits;
      }
    }

    if (!comboHits) {
      return;
    }

    if (t - comboLast > gap) {
      comboHits = 0;
      comboDmg = 0;

      return;
    }

    const ctx = ctxFrame();

    if (!ctx) {
      return;
    }

    const s = clampN(num('combo', 'scale', 1), 0.5, 3);
    const x = num('combo', 'x', 20);
    const y = num('combo', 'y', 660);
    const life = 1 - (t - comboLast) / gap;
    const pop = 1 + 0.22 * Math.max(0, life - 0.82) / 0.18;

    textAt(ctx, x, y, comboHits + ' HIT', 22 * s * pop, clampN(life + 0.25, 0, 1), 'left',
      'rgba(255,236,140,0.98)', 0.6);

    if (flag('combo', 'dmg', true)) {
      textAt(ctx, x, y + 24 * s, 'DMG ' + Math.round(comboDmg), 10 * s,
        clampN(life + 0.15, 0, 1), 'left', 'rgba(206,212,222,0.92)');
    }

    if (flag('combo', 'best', true)) {
      textAt(ctx, x, y + 37 * s, 'BEST ' + comboBest, 9 * s,
        clampN(life + 0.15, 0, 1), 'left', 'rgba(150,158,172,0.85)');
    }
  }

  // ── OffscreenIndicator：视野外目标在屏幕边缘给箭头 ───────────────

  function stepOffscreen(g, dt) {
    if (!on('offscreen')) {
      return;
    }

    const p = self(g);

    if (!p || !p.pos || !inWorld(g)) {
      return;
    }

    const range = num('offscreen', 'range', 48);
    const pool = pickPool(g, p, {
      range: range,
      walls: true,
      fovGate: 0,
      ally: flag('offscreen', 'ally', false),
      part: 0.9
    });

    if (!pool.length) {
      return;
    }

    const ctx = ctxFrame();

    if (!ctx) {
      return;
    }

    const s = clampN(num('offscreen', 'scale', 1), 0.5, 3);
    const W = window.innerWidth || 1280;
    const H = window.innerHeight || 720;
    const cx = W / 2;
    const cy = H / 2;
    const radius = Math.min(W, H) * clampN(num('offscreen', 'radius', 34), 10, 48) / 100;
    const yaw = numOr(p.yaw, 0);
    let drawn = 0;

    for (let i = 0; i < pool.length && drawn < 6; i += 1) {
      const e = pool[i].e;
      const pt = [e.pos[0], e.pos[1] + numOr(e.h, 1.8) * 0.6, e.pos[2]];
      const onScreen = project(g, pt, projOut)
        && projOut.x > 8 && projOut.x < W - 8
        && projOut.y > 8 && projOut.y < H - 8;

      if (onScreen) {
        continue;
      }

      const eye = eyeArr(p);
      const ang = wrapPi(Math.atan2(-(pt[0] - eye[0]), -(pt[2] - eye[2])) - yaw);
      const okAng = Number.isFinite(ang);

      if (!okAng) {
        continue;
      }

      const px = cx + Math.sin(ang) * radius;
      const py = cy - Math.cos(ang) * radius * 0.86;
      const dir = ang;
      const sz = 8 * s;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(dir);
      ctx.beginPath();
      ctx.moveTo(0, -sz);
      ctx.lineTo(sz * 0.72, sz * 0.7);
      ctx.lineTo(0, sz * 0.28);
      ctx.lineTo(-sz * 0.72, sz * 0.7);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,92,92,0.9)';
      ctx.fill();
      ctx.restore();

      if (flag('offscreen', 'distance', true)) {
        textAt(ctx, px, py + sz + 2 * s, pool[i].d.toFixed(0) + 'm', 9 * s, 0.85,
          'center', 'rgba(255,160,160,0.95)');
      }

      drawn += 1;
    }
  }

  // ── RangeRing：攻击距离环 + 命中距离校验 ─────────────────────────

  function stepRangeRing(g, dt) {
    if (!on('rangering')) {
      return;
    }

    const p = self(g);

    if (!p || !p.pos || !inWorld(g)) {
      return;
    }

    const ctx = ctxFrame();

    if (!ctx) {
      return;
    }

    const reach = clampN(num('rangering', 'reach', 3.6), 1, 12);
    const s = clampN(num('rangering', 'scale', 1), 0.5, 3);

    // 自己脚下画 reach 圈：绿边代表此刻打得到，红边代表打不到
    const near = pickPool(g, p, {
      range: reach,
      walls: false,
      fovGate: 0,
      ally: false,
      part: 0.9
    });

    const inReach = near.length > 0;

    if (flag('rangering', 'self', true)) {
      ringWorld(g, ctx, p.pos[0], p.pos[1] + 0.05, p.pos[2], reach,
        inReach ? 'rgba(124,255,158,0.34)' : 'rgba(255,255,255,0.14)', 1.4, 48);
    }

    if (!flag('rangering', 'value', true)) {
      return;
    }

    // 最靠准星的那个目标：距离数值 + 是否已进入攻击距离
    const wide = pickPool(g, p, {
      range: num('rangering', 'search', 16),
      walls: true,
      fovGate: 0,
      ally: false,
      part: 0.9
    });

    if (!wide.length) {
      return;
    }

    sortPool(wide, 2);

    const row = wide[0];
    const gap = row.d - reach;
    const W = window.innerWidth || 1280;
    const H = window.innerHeight || 720;
    const txt = row.d.toFixed(2) + 'm ' + (gap <= 0 ? 'IN' : '+' + gap.toFixed(2));
    const col = gap <= 0 ? 'rgba(124,255,158,0.95)' : 'rgba(255,176,92,0.95)';

    textAt(ctx, W / 2, H / 2 + 46 * s, txt, 10 * s, 0.9, 'center', col);

    // 目标身上标出距离数值
    if (flag('rangering', 'onTarget', true)) {
      const pt = [row.e.pos[0], row.e.pos[1] + numOr(row.e.h, 1.8) * 0.5, row.e.pos[2]];

      if (project(g, pt, projOut)) {
        textAt(ctx, projOut.x + 14 * s, projOut.y, row.d.toFixed(1), 9 * s, 0.8,
          'left', gap <= 0 ? 'rgba(124,255,158,0.9)' : 'rgba(255,255,255,0.6)', 0.4);
      }
    }
  }

  // ── HitRate：出手 / 命中 / 命中率 ───────────────────────────────

  const hitSeen = new Map();
  let hitCount = 0;
  let hitWindow = [];

  function stepHitRate(g, dt) {
    if (!on('hitrate')) {
      hitSeen.clear();

      return;
    }

    const p = self(g);

    if (!p) {
      return;
    }

    const t = now();
    const list = players(g);
    const wins = clampN(num('hitrate', 'window', 15000), 2000, 120000);

    for (let i = 0; i < list.length; i += 1) {
      const e = list[i];

      if (!e || !e.pos || e === p) {
        continue;
      }

      const hp = hpOf(e);
      const prev = hitSeen.get(e);

      hitSeen.set(e, hp);

      if (typeof prev === 'number' && prev - hp > 0.05) {
        hitCount += 1;
        hitWindow.push(t);
      }
    }

    while (hitWindow.length && t - hitWindow[0] > wins) {
      hitWindow.shift();
    }

    const shots = clicks.filter((c) => t - c <= wins).length;
    const rate = shots > 0 ? Math.round((hitWindow.length / shots) * 100) : 0;
    const ctx = ctxFrame();

    if (!ctx) {
      return;
    }

    const s = clampN(num('hitrate', 'scale', 1), 0.5, 3);
    const x = num('hitrate', 'x', 20);
    const y = num('hitrate', 'y', 700);

    textAt(ctx, x, y, 'HIT ' + hitWindow.length + '/' + shots + '  ' + rate + '%', 10 * s, 0.9,
      'left', rate >= 50 ? 'rgba(124,255,158,0.92)' : 'rgba(255,206,92,0.92)');

    if (flag('hitrate', 'total', true)) {
      textAt(ctx, x, y + 13 * s, 'TOTAL ' + hitCount, 9 * s, 0.75, 'left', 'rgba(150,158,172,0.9)');
    }
  }

  // ───────────────────────────────────────────────────────────── 注册

  const CN_PRESETS = ['Nova', 'Ace', 'Wraith', 'Ghost', 'Viper', 'Rook'];
  let cnPatched = false;
  function stepCustomName() {
    if (!on('customname')) return;
    if (cnPatched) return;
    const WS = window.WebSocket;
    if (!WS || !WS.prototype || typeof WS.prototype.send !== 'function') return;
    cnPatched = true;
    const orig = WS.prototype.send;
    const patched = function send(data) {
      try {
        if (typeof data === 'string' && data.indexOf('"hello"') >= 0 && on('customname')) {
          const msg = JSON.parse(data);
          if (msg && msg.t === 'hello') {
            const raw = Math.round(Number(num('customname', 'preset', 0)));
            const idx = Number.isFinite(raw) ? Math.max(0, Math.min(CN_PRESETS.length - 1, raw)) : 0;
            msg.name = CN_PRESETS[idx];
            data = JSON.stringify(msg);
          }
        }
      } catch (err) {}
      return orig.call(this, data);
    };
    try { Object.defineProperty(patched, 'toString', { value: () => orig.toString(), configurable: true }); } catch (err) {}
    WS.prototype.send = patched;
  }

  /* -------------------------------------------------------------------------
   * Hot Bar —— 视觉/功能移植自 LoHJG/rise-potatoepic r3.0.1
   * (modules/Visual/HotBar.js, Apache-2.0)
   *
   * 数字键 1-9 直接切槽；开启时抑制原版 heart_/food_/armor_/air/hotbar/xp_
   * 精灵并在 ui.ctx 上绘制 Rise 风格圆角快捷栏（含物品图标缓存、血/护甲/饥饿/
   * 经验条）。关闭时完整恢复原版 drawHUD 与 Potato.cardsHook。
   * ------------------------------------------------------------------------- */
  const HB = {
    installed: false, hooked: false, enabled: false,
    prevCardsHook: null, cardsHooked: false,
    icons: new Map(), iconSig: ''
  };
  const HB_SUPPRESS = /^(heart_|food_|armor_|air|hotbar|xp_|jump_bar)/;

  function hbRound(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function hbIcon(ui, stack) {
    let key;
    try { key = JSON.stringify(stack); } catch (_) { key = String(stack && stack.id) + '|' + String(stack && stack.count); }
    if (HB.icons.has(key)) return HB.icons.get(key);
    try {
      const size = 48;
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const cx = c.getContext('2d');
      cx.imageSmoothingEnabled = false;
      const old = ui.ctx;
      ui.ctx = cx;
      try {
        cx.save();
        cx.scale(size / 16, size / 16);
        cx.imageSmoothingEnabled = false;
        ui.drawItem(stack, 0, 0, {});
        cx.restore();
      } catch (_) {
        try { cx.restore(); } catch (__) {}
      } finally {
        ui.ctx = old;
      }
      if (HB.icons.size > 160) HB.icons.clear();
      HB.icons.set(key, c);
      return c;
    } catch (_) {
      return null;
    }
  }

  function hbDraw(ui, g) {
    const player = g && g.player;
    const inv = player && player.inv;
    if (!player || !inv || !Array.isArray(inv.slots)) return;
    const ctx = ui.ctx;
    if (!ctx) return;
    const touch = Boolean(ui.touch && typeof ui.touch.on === 'function' && ui.touch.on());
    const safe = typeof ui.safe === 'function' ? ui.safe() : { l: 0, b: 0 };
    const slot = Math.max(28, Math.min(44, Math.round(ui.w / 22)));
    const gap = Math.max(2, Math.round(slot * 0.08));
    const total = slot * 9 + gap * 8;
    const left = Math.round(ui.w / 2 - total / 2);
    const bottom = ui.h - (touch ? 16 : 12) - (Number(safe.b) || 0);
    const top = bottom - slot;
    const sel = Number(inv.sel) || 0;
    const accent = (typeof window.ErosClientThemeColor === 'function')
      ? window.ErosClientThemeColor(0) : [255, 80, 160];
    const ac = 'rgb(' + Math.round(accent[0]) + ',' + Math.round(accent[1]) + ',' + Math.round(accent[2]) + ')';
    const customSlots = flag('hotbar', 'customSlots', true);
    const showXp = flag('hotbar', 'showXp', true);

    ctx.save();
    try {
      /* 血 / 护甲 / 饥饿条 */
      const health = Math.max(0, Number(player.health) || 0);
      const maxHealth = Math.max(1, Number(player.maxHealth) || 20);
      const absorption = Math.max(0, Number(player.absorption) || 0);
      const food = Math.max(0, Number(player.food) || 0);
      let armor = 0;
      try { armor = inv.armorPoints ? Number(inv.armorPoints()) || 0 : 0; } catch (_) {}
      const barW = Math.min(total, 280), barH = 5, barY = top - 12;
      const bx = Math.round(ui.w / 2 - barW / 2);
      hbRound(ctx, bx, barY, barW, barH, 2.5);
      ctx.fillStyle = 'rgba(23,26,33,0.85)'; ctx.fill();
      const hpRatio = Math.max(0, Math.min(1, (health + absorption) / maxHealth));
      if (hpRatio > 0) {
        hbRound(ctx, bx, barY, Math.max(2, barW * hpRatio), barH, 2.5);
        ctx.fillStyle = hpRatio < 0.3 ? '#ff5252' : '#ff7a9c'; ctx.fill();
      }
      if (armor > 0) {
        const ar = Math.max(0, Math.min(1, armor / 20));
        hbRound(ctx, bx, barY - 7, Math.max(2, barW * ar), 4, 2);
        ctx.fillStyle = 'rgba(170,205,255,0.82)'; ctx.fill();
      }
      hbRound(ctx, bx + barW - Math.round(barW * Math.min(1, food / 20)), barY,
        Math.round(barW * Math.min(1, food / 20)), barH, 2.5);
      ctx.fillStyle = 'rgba(246,184,96,0.82)'; ctx.fill();

      if (customSlots) {
        for (let i = 0; i < 9; i++) {
          const x = left + i * (slot + gap);
          const isSel = i === sel;
          hbRound(ctx, x, top, slot, slot, Math.max(4, slot * 0.16));
          ctx.fillStyle = isSel ? 'rgba(32,37,47,0.94)' : 'rgba(18,20,25,0.78)';
          ctx.fill();
          ctx.lineWidth = isSel ? 2 : 1;
          ctx.strokeStyle = isSel ? ac : 'rgba(255,255,255,0.10)';
          ctx.stroke();
          if (isSel) {
            hbRound(ctx, x + 2, top - 2, slot - 4, 2.5, 1.2);
            ctx.fillStyle = ac; ctx.fill();
          }
          const stack = inv.slots[i];
          if (stack) {
            const icon = hbIcon(ui, stack);
            if (icon) ctx.drawImage(icon, x + 3, top + 3, slot - 6, slot - 6);
            if (Number(stack.count) > 1) {
              ctx.font = '700 ' + Math.max(9, Math.round(slot * 0.24)) + 'px "Product Sans",sans-serif';
              ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
              ctx.fillStyle = '#ffffff';
              ctx.fillText(String(stack.count), x + slot - 3, top + slot - 2);
            }
          }
        }
      }

      if (showXp) {
        let xpRatio = 0, level = 0;
        try {
          level = typeof g.xpLevel === 'function' ? Number(g.xpLevel()) || 0 : 0;
          const needed = Math.max(1e-6, typeof g.xpNeeded === 'function' ? Number(g.xpNeeded(level)) || 1 : 1);
          const totalXp = typeof g.xpTotalFor === 'function' ? Number(g.xpTotalFor(level)) || 0 : 0;
          xpRatio = Math.max(0, Math.min(1, ((Number(player.xp) || 0) - totalXp) / needed));
        } catch (_) {}
        const xpW = Math.min(total, 320), xpH = 3;
        const xx = Math.round(ui.w / 2 - xpW / 2), xy = bottom + 5;
        hbRound(ctx, xx, xy, xpW, xpH, 1.5);
        ctx.fillStyle = 'rgba(23,26,33,0.85)'; ctx.fill();
        if (xpRatio > 0) {
          hbRound(ctx, xx, xy, Math.max(2, xpW * xpRatio), xpH, 1.5);
          ctx.fillStyle = ac; ctx.fill();
        }
        if (level > 0) {
          ctx.font = '700 10px "Product Sans",sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'top';
          ctx.fillStyle = '#80ff9c';
          ctx.fillText(String(level), ui.w / 2, xy + 5);
        }
      }
    } finally {
      ctx.restore();
    }
  }

  function hbApplyCards() {
    const potato = window.Potato;
    if (!potato) return;
    function suppressed() { return HB.enabled ? [] : (typeof HB.prevCardsHook === 'function' ? HB.prevCardsHook.apply(this, arguments) : undefined); }
    if (HB.enabled) {
      if (!HB.cardsHooked) {
        HB.prevCardsHook = potato.cardsHook;
        potato.cardsHook = suppressed;
        HB.cardsHooked = true;
      } else if (potato.cardsHook !== suppressed) {
        HB.prevCardsHook = potato.cardsHook;
        potato.cardsHook = suppressed;
      }
    } else if (HB.cardsHooked) {
      if (potato.cardsHook === suppressed) potato.cardsHook = HB.prevCardsHook;
      HB.cardsHooked = false;
      HB.prevCardsHook = null;
    }
  }

  function hbInstall(g) {
    const ui = g && g.ui;
    if (!ui) return false;
    const proto = Object.getPrototypeOf(ui);
    const orig = proto && proto.drawHUD;
    if (typeof orig !== 'function' || typeof proto.sprite !== 'function') return false;

    window.addEventListener('keydown', (event) => {
      if (!HB.enabled || !flag('hotbar', 'numKeys', true) || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      let slot = -1;
      const m = /^(?:Digit|Numpad)([1-9])$/.exec(event.code || '');
      if (m) slot = Number(m[1]) - 1;
      else if (/^[1-9]$/.test(event.key || '')) slot = Number(event.key) - 1;
      if (slot < 0) return;
      const cur = window.game;
      if (!cur || cur.state !== 'play' || !cur.ui || cur.ui.screen || !cur.player || !cur.player.inv) return;
      if (document.documentElement.hasAttribute('data-erosclient-open')) return;
      const active = document.activeElement;
      if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable) && active !== cur.ui.input) return;
      cur.player.inv.sel = slot;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);

    proto.drawHUD = function (...args) {
      if (!HB.enabled) return orig.apply(this, args);
      const savedSprite = proto.sprite, savedDrawItem = proto.drawItem, savedPart = proto.part;
      proto.sprite = function (name) {
        if (typeof name === 'string' && HB_SUPPRESS.test(name)) return;
        return savedSprite.apply(this, arguments);
      };
      if (flag('hotbar', 'customSlots', true)) proto.drawItem = function () {};
      if (typeof savedPart === 'function') {
        proto.part = function (id) {
          if (id === 'potBars' || id === 'potCards') return;
          return savedPart.apply(this, arguments);
        };
      }
      let result;
      try { result = orig.apply(this, args); }
      finally {
        proto.sprite = savedSprite;
        proto.drawItem = savedDrawItem;
        if (typeof savedPart === 'function') proto.part = savedPart;
      }
      try { hbDraw(this, this.game || window.game); } catch (_) {}
      return result;
    };

    HB.installed = true;
    HB.hooked = true;
    return true;
  }

  function stepHotBar(g) {
    const enabled = on('hotbar');
    if (!enabled) {
      if (HB.enabled) { HB.enabled = false; hbApplyCards(); }
      return;
    }
    HB.enabled = true;
    if (!HB.installed) { if (!hbInstall(g)) return; }
    hbApplyCards();
  }

  /* -------------------------------------------------------------------------
   * Dot Commands —— 对应上游 README「快捷命令通过 . 呼出」
   * 在游戏聊天框输入 .help / .bind ... 回车时拦截，不走服务器，
   * 交给 UI 侧 commands.js 执行，并把结果回显到游戏聊天。
   * ------------------------------------------------------------------------- */
  let dotCmdInstalled = false;
  function stepDotCommands() {
    if (dotCmdInstalled) return;
    dotCmdInstalled = true;
    const parentOrigin = 'https://www.bilibili.com';

    window.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.code !== 'Enter' && event.code !== 'NumpadEnter') return;
      const cur = window.game;
      const ui = cur && cur.ui;
      const input = ui && ui.input;
      if (!cur || cur.state !== 'play' || !input || document.activeElement !== input) return;
      const line = String(input.value || '').trim();
      if (line.charAt(0) !== '.') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      try { input.value = ''; } catch (_) {}
      try {
        if (window.self !== window.top && window.parent && window.parent !== window) {
          window.parent.postMessage({ channel: 'erosclient-cmd', type: 'run', line }, parentOrigin);
        } else {
          window.postMessage({ channel: 'erosclient-cmd', type: 'run', line }, '*');
        }
      } catch (_) {}
    }, true);

    window.addEventListener('message', (event) => {
      const data = event.data;
      if (!data || typeof data !== 'object' || data.channel !== 'erosclient-cmd' || data.type !== 'echo') return;
      const cur = window.game;
      const ui = cur && cur.ui;
      if (!ui || !Array.isArray(ui.chat)) return;
      try {
        ui.chat.push({ t: performance.now(), text: 'Eros \u00bb ' + String(data.text || ''), color: data.color || '#FFFFFF' });
      } catch (_) {}
    });
  }

  const STEPS_EXTRA = [
    ['dotcmd', stepDotCommands],
    ['hotbar', stepHotBar],
    ['combattune', stepCombatTune],
    ['silentaim', stepSilentAim],
    ['multiaura', stepMultiAura],
    ['hitselect', stepHitSelect],
    ['autoclicker', stepAutoClicker],
    ['targetstrafe', stepTargetStrafe],
    ['stepup', stepStepUp],
    ['waterwalk', stepWaterWalk],
    ['noswimdown', stepNoSwimDown],
    ['wallrun', stepWallRun],
    ['moonwalk', stepMoonwalk],
    ['antiafk', stepAntiAFK],
    ['autolook', stepAutoLook],
    ['viewlock', stepViewLock],
    ['spectate', stepSpectate],
    ['radar', stepRadar],
    ['hitlog', stepHitLog],
        ['crosshair', stepCrosshair],
    ['keystats', stepKeyStats],
    ['sessioninfo', stepSessionInfo],
    ['perfguard', stepPerfGuard], ['customname', stepCustomName],
    ['targethud', stepTargetHUD2],
    ['damageindicator', stepDamageIndicator],
    ['combo', stepCombo],
    ['offscreen', stepOffscreen],
    ['rangering', stepRangeRing],
    ['hitrate', stepHitRate]
  ];

  let added = 0;

  for (let i = 0; i < STEPS_EXTRA.length; i += 1) {
    if (window.__erosclientRegisterStep(STEPS_EXTRA[i][0], STEPS_EXTRA[i][1])) {
      added += 1;
    }
  }

  window.__erosclientExtraRuntime = {
    version: '1.0',
    registered: added,
    ids: STEPS_EXTRA.map((row) => row[0])
  };
})();
;try{window.__SX_SEGS.push('extension/erosclient-extra.js')}catch(_){}
