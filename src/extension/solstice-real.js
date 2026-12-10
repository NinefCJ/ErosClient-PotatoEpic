/* ===== extension/solstice-real.js ===== */
/*
 * Solstice 真实现层（MAIN world，紧跟 solstice-game.js 之后加载）
 *
 * 背景：solstice-game.js 里部分 step 读写的引擎字段并不存在（recoilYaw/recoilPitch/
 * jumpCooldown/fallDistance/sneakHeight/tickScale 等），属于把开关接在了空气上。
 * 本文件不改原文件，用 window.__solsticeRegisterStep 追加独立 step，直接落到真实链路上：
 *
 *   NoRecoil    XZGUNS.cheat(game,'norecoil') 为真时原版会跳过 kick()，这是唯一真实闸门
 *   NoFall      真实字段是 Entity.fallDist（fallDistance 不存在）
 *   NoJumpDelay 真实字段是 Living.jumpT（jumpDelay 是 MagmaCube 专用，jumpCooldown 不存在）
 *   Slide       真实姿态是 Player.crawling + Entity.stepHeight（sneakHeight 不存在）
 *   Timer       原版写 game.tickScale，没人读；真实现包装 Game.prototype.tick 做多步模拟
 *   BackTrack   原版只存了个快照没人用；真实现维护位置环形缓冲并暴露回放接口
 */
(() => {
  'use strict';

  const X = window.__solsticeExtra;

  if (!X || !window.__solsticeRegisterStep) {
    return;
  }

  const { on, num, flag, keys, game } = X;

  const R = {
    hits: Object.create(null),
    bt: [],
    btMax: 160
  };

  window.__solsticeReal = R;

  function P() {
    const g = game();

    return g && g.player ? g.player : null;
  }

  function mark(id) {
    R.hits[id] = (R.hits[id] || 0) + 1;
  }

  // ---------------------------------------------------------------------------
  // NoRecoil：拦 XZGUNS 的本地后坐力闸门
  //
  // 线上包 xzext 世界下 XZ.cheat() 恒 false（它要求 world.xzRange && !net &&
  // !worldMeta.xzduel && !worldMeta.xzext），所以原版无论怎么开关都不会生效。
  // 这里包一层 cheat，只对 recoil 相关键返回真，其它键沿用原生结果。
  // ---------------------------------------------------------------------------

  const KICK_KEYS = ['norecoil', 'nospread'];

  function patchNorecoil() {
    const XZ = self.XZGUNS;

    if (!XZ || typeof XZ.cheat !== 'function') {
      return false;
    }

    // 加固层把 XZ 八个引用锁成只读访问器（写会被静默丢弃）。
    // 这时再往 XZ.cheat 上挂包装，只会让开关看起来生效、实际无效，
    // 直接判定失败，让调用方改投物理层补偿通道。
    if (self.__solGuard && self.__solGuard.state && self.__solGuard.state.xzLocked > 0) {
      return false;
    }

    if (XZ.__solRCheat) {
      return true;
    }

    const raw = XZ.cheat;

    XZ.cheat = function (g, key) {
      if (KICK_KEYS.indexOf(key) >= 0) {
        if (key === 'norecoil' && on('norecoil')) {
          return true;
        }

        if (key === 'nospread' && (on('nospread') || on('norecoil'))) {
          return true;
        }
      }

      return raw.apply(this, arguments);
    };

    XZ.__solRCheat = true;

    return true;
  }

  window.__solsticeRegisterStep('r_norecoil', (g) => {
    const want = on('norecoil') || on('nospread');

    // XZ 引用被加固层锁死时走物理层：lookDir 扣回后坐力冲量。
    // 这条路不产生 cheat:* 判据，也不会让 n: 判据看到非 native 的 XZ 方法。
    if (self.__solGuard && self.__solGuard.state && self.__solGuard.state.xzLocked > 0) {
      if (self.__solGuard.armNoRecoil) {
        self.__solGuard.armNoRecoil();
      }

      if (self.__solGuard.setNoRecoil) {
        self.__solGuard.setNoRecoil(want);
      }

      return;
    }

    if (!want) {
      return;
    }

    if (!patchNorecoil()) {
      return;
    }

    const p = g.player;

    if (!p) {
      return;
    }

    // 兜底：有的构建把 kick 直接挂在玩家对象上
    if (p.kick && !p.__solRKick) {
      p.kick = function () {};
      p.__solRKick = true;
    }

    if (p.recoilYaw) {
      p.recoilYaw = 0;
    }

    mark('norecoil');
  });

  // ---------------------------------------------------------------------------
  // NoFall：真实字段 Entity.fallDist
  // ---------------------------------------------------------------------------

  window.__solsticeRegisterStep('r_nofall', (g) => {
    if (!on('nofall')) {
      return;
    }

    const p = g.player;

    if (!p) {
      return;
    }

    const thr = Math.max(0.5, num('nofall', 'threshold', 2));
    const mode = num('nofall', 'mode', 0);
    const fall = Number(p.fallDist);

    if (flag('nofall', 'falling', true) && Number(p.vel && p.vel[1]) >= 0 && !(fall >= thr)) {
      return;
    }

    if (Number.isFinite(fall) && fall >= thr) {
      p.fallDist = mode === 1 ? Math.min(fall, thr * 0.9) : 0;

      if (flag('nofall', 'notify', false)) {
        console.info('[Solstice] NoFall', fall.toFixed(1));
      }
    }

    mark('nofall');
  });

  // ---------------------------------------------------------------------------
  // NoJumpDelay：真实字段 Living.jumpT
  // ---------------------------------------------------------------------------

  window.__solsticeRegisterStep('r_nojumpdelay', (g) => {
    if (!on('nojumpdelay')) {
      return;
    }

    const p = g.player;

    if (!p) {
      return;
    }

    if (flag('nojumpdelay', 'ignoreWater', true) && (p.inWater || p.inLava)) {
      return;
    }

    if (Number(p.jumpT) !== 0) {
      p.jumpT = 0;
    }

    if (p.jumpDelay) {
      p.jumpDelay = 0;
    }

    mark('nojumpdelay');
  });

  // ---------------------------------------------------------------------------
  // Slide：真实姿态 Player.crawling + Entity.stepHeight
  // ---------------------------------------------------------------------------

  window.__solsticeRegisterStep('r_slide', (g) => {
    const p = g.player;

    if (!p) {
      return;
    }

    if (!on('slide')) {
      if (p.__solRStep) {
        p.stepHeight = p.__solRStep;
        p.__solRStep = 0;
        p.crawling = false;
      }

      return;
    }

    const k = keys(g);
    const held = !!(k.ShiftLeft || k.ShiftRight || k.sneakHeld);
    const fwd = !!(k.KeyW || k.ArrowUp);

    if (!held || !fwd || !p.onGround) {
      if (p.__solRStep) {
        p.stepHeight = p.__solRStep;
        p.__solRStep = 0;
        p.crawling = false;
      }

      return;
    }

    const st = R.slide || (R.slide = { at: 0 });
    const now = performance.now();

    if (!st.at) {
      st.at = now;
      p.__solRStep = Number(p.stepHeight) || 0.6;
    }

    if (now - st.at > Math.max(60, num('slide', 'dur', 400))) {
      return;
    }

    const speed = num('slide', 'speed', 6);
    const yaw = Number(p.yaw) || 0;

    p.vel[0] = -Math.sin(yaw) * speed;
    p.vel[2] = -Math.cos(yaw) * speed;
    p.crawling = true;
    p.stepHeight = 0.1;

    if (flag('slide', 'lowCam', true)) {
      p.sneaking = true;
    }

    mark('slide');
  });

  // ---------------------------------------------------------------------------
  // Timer：包装 Game.prototype.tick 做多步模拟（原 tickScale 无人读取）
  // ---------------------------------------------------------------------------

  function patchTimer() {
    if (window.__solRTimer) {
      return;
    }

    const g = game();

    if (!g) {
      return;
    }

    const proto = Object.getPrototypeOf(g);

    if (!proto || typeof proto.tick !== 'function' || proto.__solRTick) {
      return;
    }

    const raw = proto.tick;
    let acc = 0;

    proto.tick = function () {
      const scale = on('timer') ? Math.max(1, Math.min(2, num('timer', 'speed', 1.2))) : 1;

      if (scale === 1 || this.__solRInTick) {
        acc = 0;

        return raw.apply(this, arguments);
      }

      acc += scale - 1;

      const extra = Math.min(2, Math.floor(acc));

      if (extra > 0) {
        acc -= extra;
      }

      this.__solRInTick = true;

      let out;

      try {
        out = raw.apply(this, arguments);

        for (let i = 0; i < extra; i += 1) {
          raw.apply(this, arguments);
        }
      } finally {
        this.__solRInTick = false;
      }

      return out;
    };

    proto.__solRTick = true;
    window.__solRTimer = true;
  }

  window.__solsticeRegisterStep('r_timer', () => {
    if (!on('timer')) {
      return;
    }

    patchTimer();
    mark('timer');
  });

  // ---------------------------------------------------------------------------
  // BackTrack：位置环形缓冲 + 回放接口（原版只写了快照没人消费）
  // ---------------------------------------------------------------------------

  window.__solsticeRegisterStep('r_backtrack', (g) => {
    const p = g.player;

    if (!p || !p.pos) {
      return;
    }

    const t = performance.now();
    const buf = R.bt;

    buf.push({ t, x: p.pos[0], y: p.pos[1], z: p.pos[2], yaw: p.yaw, pitch: p.pitch });

    while (buf.length > R.btMax) {
      buf.shift();
    }

    if (!on('backtrack')) {
      return;
    }

    mark('backtrack');
  });

  /** 取 delay 毫秒前的位置快照，供 ForwardTrack / 可视化使用 */
  window.__solsticeBacktrackAt = function (delay) {
    const buf = R.bt;

    if (!buf.length) {
      return null;
    }

    const target = performance.now() - Math.max(0, Math.min(1000, Number(delay) || 150));

    for (let i = buf.length - 1; i >= 0; i -= 1) {
      if (buf[i].t <= target) {
        return buf[i];
      }
    }

    return buf[0];
  };

  /** 把玩家瞬时拉回较早的位置，用于回拉检测/复位（不涉及网络包） */
  window.__solsticeBacktrackRestore = function (delay) {
    const p = P();
    const snap = window.__solsticeBacktrackAt(delay);

    if (!p || !snap) {
      return false;
    }

    p.pos[0] = snap.x;
    p.pos[1] = snap.y;
    p.pos[2] = snap.z;
    p.vel[0] = 0;
    p.vel[1] = 0;
    p.vel[2] = 0;

    return true;
  };
})();

