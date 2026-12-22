;window.__SXSEG='ext/combat.js';

/* 本文件由以下单元合并而成（构建顺序即下列顺序，与 1.9.28 前的分段构建完全一致）：
 *   - extension/erosclient-gun.js
 *   - extension/erosclient-combatfx.js
 *
 * 合并只为减少文件数；各单元仍是独立 IIFE，互不共享变量作用域。
 */

/* ===== extension/erosclient-gun.js ===== */
/**
 * ErosClient · 枪战核心（GunCore）
 *
 * 之前几版的功能是按"体素生存"做的（挖矿/垫脚/穿甲/交易），在《土豆史诗》这种
 * 枪战局里全是废的。真正决定枪战强弱的是四件事，这个文件只做这四件事：
 *
 *   1. 能不能开枪 —— 引擎的开火入口是 Game.mouseBtn[0] / mouseClicked0，
 *      不是 g.attack(entity)（那是近战）。所以"对准了却打不出子弹"是老模块的
 *      根本问题：pull() 直接把扳机按住，两条路径（单机 fireDue / 联机输入上报）
 *      都走这个字段。
 *   2. 打不打得中 —— 枪械是 hitscan + 一切"散布"（spreadNow 返回角度）。
 *      子弹落点 = 视线方向 ± 散布角，所以只要"散布角 ≤ 目标角半径"，
 *      这一发必中。这就是 spread gate（踩线而不越线）。
 *   3. 会不会打墙 —— XZ.R.trace 就是引擎自己的射线，拿它做视线预判，
 *      比任何自写 AABB 都准，还能用 gun.pen 判断能不能穿透。
 *   4. 后坐力 —— kick() 把 recoil 累加到 u.up，随后逐帧加到 pitch 上。
 *      每发检测弹匣减少 → 立刻反向补 pitch，等于自动压枪。
 *
 * 数据源（全部来自 mods/xzguns 的公开对象，不是内存 hack）：
 *   window.XZ        - 枪械 API：gun/key/isGun/rounds/setRounds/spreadNow/
 *                      recoilOf/rangeOf/aimAmount/adsOf/bloomOf/ammoCount/attMul
 *   window.XZGUNS    - 静态表：guns{ cn,dmg,pellets,rate,cap,pen,spread,recoil,kind,range }
 *   window.XZ.R      - 内部：trace / lastShot / cheatOf
 *   window.PotatoShot- 联机量化：q5() / ways()
 *
 * 任何一个不存在（换了版本 / 未装枪械 mod）都静默降级，不影响其它模块。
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
  const eyeOf = E.eyeOf;
  const inWorld = E.inWorld;
  const dist = E.dist;

  const stOf = (k) => store[k] || (store[k] = {});

  /* 本文件自己的运行时状态（不是设置项） */
  const RT = { pulling: false, hold: false };
  const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  const numOr = (v, d) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : d;
  };
  const DEG = 180 / Math.PI;

  /* ───────────────────────────────────────────────────────────── 数据源 */

  function XZ() {
    try {
      return window.XZ || null;
    } catch (_) {
      return null;
    }
  }

  function gunTable() {
    try {
      return (window.XZGUNS && window.XZGUNS.guns) || null;
    } catch (_) {
      return null;
    }
  }

  function held(g) {
    const p = g && g.player;
    const inv = p && p.inv;

    if (!inv) {
      return null;
    }

    try {
      if (inv.held) {
        return inv.held;
      }

      const sel = typeof inv.sel === 'number' ? inv.sel : 0;

      return inv.slots ? inv.slots[sel] || null : null;
    } catch (_) {
      return null;
    }
  }

  /** 当前手持是否枪械；返回枪械静态定义或 null */
  function defOf(g) {
    const api = XZ();
    const stack = held(g);

    if (!api || !stack) {
      return null;
    }

    try {
      if (typeof api.isGun === 'function' && !api.isGun(stack)) {
        return null;
      }

      const byStack = typeof api.gun === 'function' ? api.gun(stack) : null;

      if (byStack) {
        return byStack;
      }

      const key = typeof api.key === 'function' ? api.key(stack) : null;
      const table = gunTable();

      return key && table ? table[key] || null : null;
    } catch (_) {
      return null;
    }
  }

  function isGun(g) {
    return Boolean(defOf(g));
  }

  function adsOf(g) {
    const api = XZ();
    const p = g && g.player;

    try {
      const v = api && typeof api.aimAmount === 'function' ? Number(api.aimAmount(p)) : 0;

      return Number.isFinite(v) ? v : 0;
    } catch (_) {
      return 0;
    }
  }

  /** 当前散布角（度），已含移动/腾空/连发升温 */
  function spreadDeg(g) {
    const api = XZ();
    const stack = held(g);

    if (!api || !stack || typeof api.spreadNow !== 'function') {
      return 0;
    }

    try {
      const v = Number(api.spreadNow(g && g.player, stack, adsOf(g) > 0.6));

      return Number.isFinite(v) ? Math.max(0, v) : 0;
    } catch (_) {
      return 0;
    }
  }

  /** 目标在视线上张开的角半径（度）。halfWidth 是目标半径（格） */
  function coneDeg(g, e, halfWidth) {
    const p = g && g.player;

    if (!p || !e || !p.pos || !e.pos) {
      return 0;
    }

    let d = 0;

    try {
      d = typeof dist === 'function' ? dist(e.pos, p.pos) : 0;
    } catch (_) {
      d = 0;
    }

    if (!(d > 0.05)) {
      return 90;
    }

    const w = halfWidth > 0 ? halfWidth : Math.max(0.25, numOr(e.w, 0.6) * 0.5);

    return Math.atan2(w, d) * DEG;
  }

  /**
   * 散布门控：这一发是否"必中"。
   * 判据：当前散布角 ≤ 目标角半径 × 容差。容差 1.0 = 严格（锥内）；
   * 1.6 = 放宽（容许边缘），由设置项给。
   */
  /**
   * 官方服友好版散布门控。
   *
   * 为什么官方服必须靠这个：服务端用 rng(seed, ++n) 复算散布，客户端把
   * nospread 写死也没用（见文档第十一节）。但两边算的是同一组方向，
   * 所以"散布锥能盖住目标"这件事在本地判断就是精确的 —— 这一发一定会中。
   *
   * Mode：
   *   Auto   官方服（match.srv）按 Strict 走，P2P/本地按 Relaxed
   *   Strict 只打"必中"，tol 固定 1.0
   *   Relaxed 允许 1.3 倍锥（贴脸/霰弹用）
   *   Off    只做节流，不做散布判定
   */
  /**
   * 散布门控 —— 只一条判据。
   *
   *   散布角 ≤ 目标在视线上张开的角半径 × 容差
   *
   * spreadNow() 已经把「连发升温 / 移动 / 腾空 ×1.5」全算进去了，所以这一条
   * 同时管住了节奏：连发到锥盖不住目标就自然停火，等 bloom 回落。
   *
   * 半径用实体真实宽度的一半（头部约占 1/4，所以打头时实际更严），不做外推 ——
   * 外推是 AimBot 的活，门控只看"现在这一发能不能盖住目标"。
   * 官方服（g.match.srv）服务端按同一 seed 复算方向，两边一致，容差再自动收 5%。
   */
  function ready(g, e) {
    if (!flag('spreadgate', 'enabled', true) || !isGun(g)) {
      return true;
    }

    if (!e || !e.pos) {
      return true;
    }

    const sp = spreadDeg(g);
    const hw = Math.max(0.12, numOr(e.w, 0.6) * 0.5);
    const eye = typeof eyeOf === 'function' ? eyeOf(g.player) : null;

    if (!eye) {
      return true;
    }

    const dx = e.pos[0] - eye[0];
    const dy = (e.pos[1] + numOr(e.h, 1.8) * 0.5) - eye[1];
    const dz = e.pos[2] - eye[2];
    const d = Math.hypot(dx, dy, dz);

    if (!(d > 0.2)) {
      return true;
    }

    const cone = Math.atan2(hw, d) * DEG;
    const srv = Boolean(g && g.match && g.match.srv);
    const tol = Math.max(1, numOr(num('spreadgate', 'tol', 1.15), 1.15)) * (srv ? 0.95 : 1);

    const ok = sp <= cone * tol;

    /* 结果给 GunInfo / 诊断用 */
    const st = stOf('spreadgate');
    st.sp = sp;
    st.cone = cone;
    st.ok = ok;
    st.d = d;

    return ok;
  }

  /** 引擎射线预判：途中有没有墙挡住，以及能不能穿透 */
  function los(g, e) {
    const api = XZ();
    const p = g && g.player;

    if (!api || !p || !e || !e.pos) {
      return true;
    }

    const R = api.R;

    if (!R || typeof R.trace !== 'function' || typeof eyeOf !== 'function') {
      return true;
    }

    try {
      const def = defOf(g);
      const stack = held(g);
      const key = typeof api.key === 'function' ? api.key(stack) : '';

      const eye = eyeOf(p);
      const from = e.pos;
      const d = [from[0] - eye[0], (from[1] + numOr(e.h, 1.8) * 0.5) - eye[1], from[2] - eye[2]];
      const len = Math.hypot(d[0], d[1], d[2]);

      if (!(len > 0.001)) {
        return true;
      }

      const dir = [d[0] / len, d[1] / len, d[2] / len];
      const pen = numOr(def && def.pen, 1);
      const dmg = numOr(def && def.dmg, 1);
      const range = typeof api.rangeOf === 'function' ? numOr(api.rangeOf(stack), 200) : 200;

      const hit = R.trace(g, p, eye, dir, pen, dmg, range, key);

      // trace 返回"子弹走到的距离"：≥ 目标距离说明射线能到人身上
      return !(Number.isFinite(hit) && hit < len - 0.35);
    } catch (_) {
      return true;
    }
  }

  /* ───────────────────────────────────────────────────────────── 扳机 */

  /**
   * 按住/点一下扳机。
   * 引擎读 Game.mouseBtn[0]（持续）与 Game.mouseClicked0（单击）；
   * xzguns 的 fireDue 与 net.js 的出站都吃这两个字段，所以这是唯一通用入口。
   * hold=true 时保持按住，release() 松开。
   */
  function pull(g, hold) {
    if (!g) {
      return false;
    }

    if (!isGun(g)) {
      return false;
    }

    const now = nowMs();

    // 半自动枪只认 trig 的 false→true 边沿：上一发脉冲还没结束就不要再按，
    // 否则 trig 一直是 true，引擎永远不产生新边沿，点射枪就变成哑巴。
    if (!hold && RT.pulling && now < numOr(RT.clearAt, 0)) {
      return true;
    }

    RT.pulling = true;
    RT.hold = Boolean(hold);
    RT.lastPull = now;
    RT.clearAt = hold ? now + 60000 : now + Math.max(30, Math.round(num('spreadgate', 'pulse', 70)));

    try {
      if (!Array.isArray(g.mouseBtn)) {
        g.mouseBtn = [false, false, true];
      }

      g.mouseBtn[0] = true;
      g.mouseClicked0 = true;
    } catch (_) {
      return false;
    }

    return true;
  }

  /** 脉冲结束就松开，给下一发留出边沿；hold 模式不松手 */
  function stepPulse(g) {
    if (!RT.pulling) {
      return;
    }

    if (RT.hold) {
      // 按住模式也要看门狗：调用方（自瞄/扳机）突然关掉或丢帧时，
      // 没人再 pull 就自动松手，否则会一直空打到弹匣见底。
      if (nowMs() - numOr(RT.lastPull, 0) > 250) {
        release(g);

        return;
      }

      try {
        g.mouseBtn[0] = true;
        g.mouseClicked0 = true;
      } catch (_) {}

      return;
    }

    if (nowMs() >= numOr(RT.clearAt, 0)) {
      release(g);
    }
  }
  function release(g) {
    RT.pulling = false;
    RT.hold = false;

    if (!g) {
      return;
    }

    try {
      if (Array.isArray(g.mouseBtn)) {
        g.mouseBtn[0] = false;
      }

      g.mouseClicked0 = false;
    } catch (_) {}
  }

  /* ───────────────────────────────────────────────────────────── 后坐力 */

  /**
   * 压枪：xzguns 的 kick() 把 recoil 累加到 u.up，逐帧加到 pitch 上：
   *     pitch += (t - e) * n      // n = 度→弧度
   * 所以每发检测"弹匣数减少"就立刻补回 recoil*度→弧度*gain，
   * 抵消量与实际累加量同量纲，gain=1 即完整压枪。
   */
  function stepRecoil(g) {
    if (!on('recoilcontrol') || !inWorld(g)) {
      return;
    }

    const api = XZ();
    const p = g && g.player;
    const stack = held(g);

    if (!api || !p || !stack) {
      return;
    }

    const def = defOf(g);

    if (!def) {
      return;
    }

    const st = stOf('recoilcontrol');
    const gain = Math.max(0, Math.min(1.5, numOr(num('recoilcontrol', 'gain', 100), 100) / 100));
    const gx = Math.max(0, Math.min(1.5, numOr(num('recoilcontrol', 'gainx', 60), 60) / 100));

    /* ── 闭环模式：直接吃掉"引擎把视线上抬了多少" ──
       只在按住扳机时生效（Hold Only），并且自瞄锁着目标时跳过 ——
       那时 pitch 每一帧都被自瞄重写成目标角度，闭环会把自瞄的修正当成后坐吃掉。 */
    if (Math.round(num('recoilcontrol', 'mode', 1)) === 1) {
      const holding = Boolean(g.mouseBtn && g.mouseBtn[0]);
      const holdOnly = flag('recoilcontrol', 'holdonly', true);
      const aimLocked = Boolean(g.targetEntity);

      if ((holdOnly && !holding) || aimLocked || gx <= 0) {
        st.base = null;
        st.up = 0;

        return;
      }

      if (typeof p.pitch !== 'number') {
        return;
      }

      if (st.base === null || st.base === undefined) {
        st.base = p.pitch;

        return;
      }

      let up = p.pitch - st.base;

      if (up > 0.0004) {
        const maxStep = Math.max(0.4, numOr(num('recoilcontrol', 'max', 12), 12)) / DEG;
        const eat = Math.min(up, maxStep) * gx;

        p.pitch = Math.max(-Math.PI / 2 + 0.002, Math.min(Math.PI / 2 - 0.002, p.pitch - eat));
        st.base = p.pitch;
        st.up += eat * DEG;
        st.comp = st.up;
      } else if (up < -0.0004) {
        /* 玩家自己往下压/往上抬：基准跟随，别跟人抢鼠标 */
        st.base = p.pitch;
      }

      return;
    }

    /* ── 开环模式（旧行为，保留）：每发按 recoilOf 补一次 ── */
    st.base = null;

    const rounds = typeof api.rounds === 'function' ? numOr(api.rounds(stack), 0) : 0;

    if (st.rounds === undefined) {
      st.rounds = rounds;

      return;
    }

    if (rounds >= st.rounds) {
      st.rounds = rounds;

      return;
    }

    // 弹匣减少 = 刚刚打出一发（或换弹后重置，用 rounds 回升过滤掉）
    st.rounds = rounds;
    st.shots = (st.shots || 0) + 1;
    st.at = nowMs();

    if (gain <= 0) {
      return;
    }

    let recoil = 0;

    try {
      recoil = numOr(api.recoilOf(stack, adsOf(g) > 0.6), 0);
    } catch (_) {
      recoil = 0;
    }

    if (!(recoil > 0)) {
      return;
    }

    const maxStep = Math.max(0.4, numOr(num('recoilcontrol', 'max', 12), 12));
    const step = Math.min(recoil, maxStep) * gain / DEG;

    try {
      p.pitch = Math.max(-Math.PI / 2 + 0.002, Math.min(Math.PI / 2 - 0.002, p.pitch - step));
      st.comp = (st.comp || 0) + step * DEG;
    } catch (_) {}
  }

  /* ─────────────────────────────────────────────────────────── 枪械 HUD */

  let hud = null;

  function ensureHud() {
    if (hud && hud.isConnected) {
      return hud;
    }

    if (!document.body) {
      return null;
    }

    hud = document.createElement('div');
    hud.id = 'erosclient-gun-hud';
    hud.style.cssText = [
      'position:fixed',
      'right:12px',
      'bottom:96px',
      'z-index:2147482500',
      'pointer-events:none',
      'padding:8px 10px',
      'border-radius:8px',
      'background:rgba(8,10,16,.82)',
      'border:1px solid rgba(120,170,255,.22)',
      'color:#dbe6ff',
      'font:600 ' + Math.max(7, Math.round(11 * Math.max(0.5, Math.min(2.5, num('guninfo', 'size', 1))))) + 'px/1.45 ui-monospace,Consolas,monospace',
      'white-space:pre',
      'letter-spacing:.02em',
      'display:none'
    ].join(';');
    document.body.appendChild(hud);

    return hud;
  }

  function stats(g) {
    const api = XZ();
    const stack = held(g);
    const def = defOf(g);

    if (!def) {
      return null;
    }

    /* 弹道权威：官方服（g.match.srv）用服务端下发的 shotSeed 复算，
       P2P / 本地房没有 seed，服务端认客户端上报的方向。 */
    let authority = 'LOCAL';

    try {
      if (g && g.match && g.match.srv) {
        authority = 'SRV';
      } else if (g && (g.net || g.p2pGuest)) {
        authority = 'P2P';
      }
    } catch (_) {
      authority = 'LOCAL';
    }

    const out = {
      authority,
      name: def.cn || (api && api.key ? api.key(stack) : '?'),
      mag: typeof api.rounds === 'function' ? numOr(api.rounds(stack), 0) : 0,
      cap: numOr(def.cap, 0),
      dmg: numOr(def.dmg, 0),
      pellets: numOr(def.pellets, 1),
      pen: numOr(def.pen, 0),
      rate: numOr(def.rate, 0),
      spread: spreadDeg(g),
      ads: adsOf(g),
      reserve: 0
    };

    try {
      if (api && typeof api.ammoCount === 'function' && def.ammo) {
        out.reserve = numOr(api.ammoCount(g.player, def.ammo), 0);
      }
    } catch (_) {}

    return out;
  }

  function stepHud(g) {
    if (!on('guninfo')) {
      if (hud) {
        hud.style.display = 'none';
      }

      return;
    }

    const el = ensureHud();

    if (!el) {
      return;
    }

    if (!inWorld(g)) {
      el.style.display = 'none';

      return;
    }

    const s = stats(g);

    if (!s) {
      el.style.display = 'none';

      return;
    }

    const st = stOf('guninfo');
    const now = nowMs();

    if (now < numOr(st.next, 0)) {
      return;
    }

    st.next = now + 120;
    el.style.display = 'block';
    el.style.fontSize = Math.max(7, Math.round(11 * Math.max(0.5, Math.min(2.5, num('guninfo', 'size', 1))))) + 'px';

    const lines = [];
    lines.push(s.name + (s.ads > 0.6 ? '  [ADS]' : ''));

    if (flag('guninfo', 'authority', true) && s.authority !== 'LOCAL') {
      lines.push(s.authority === 'SRV' ? '弹道：服务端复算' : '弹道：本地上报');
    }
    lines.push('弹匣 ' + s.mag + '/' + s.cap + (s.reserve ? '  备弹 ' + s.reserve : ''));

    if (flag('guninfo', 'dmg', true)) {
      lines.push('伤害 ' + (s.pellets > 1 ? s.dmg + '×' + s.pellets : s.dmg)
        + '  穿透 ' + s.pen.toFixed(1));
    }

    if (flag('guninfo', 'spread', true)) {
      const gs = stOf('spreadgate');
      let gate = '';

      if (flag('guninfo', 'gate', true) && gs && typeof gs.cone === 'number') {
        gate = '  锥 ' + gs.cone.toFixed(2) + '° ' + (gs.ok ? '✓可打' : '✗收');
      }

      lines.push('散布 ' + s.spread.toFixed(2) + '°' + gate + '  射速 ' + s.rate.toFixed(1) + '/s');
    }

    if (flag('guninfo', 'recoil', true)) {
      let rc = 0;

      try {
        rc = numOr(XZ().recoilOf(held(g), s.ads > 0.6), 0);
      } catch (_) {
        rc = 0;
      }

      const shot = stOf('recoilcontrol');
      lines.push('后坐 ' + rc.toFixed(1) + (shot.comp ? '  已压 ' + shot.comp.toFixed(1) + '°' : ''));
    }

    el.textContent = lines.join('\n');
  }

  /* ───────────────────────────────────────────── 单机零点散布/无后坐
   *
   * xzguns 自己就带 cheat 钩子：fire() 里 `cheat(...,'nospread') ? 0 : spreadNow(...)`，
   * kick 也看 `cheat(...,'norecoil')`。但 cheat 的实现是——
   *   !!(game && (!game.net && !决斗局) && cheatOf(game)[name])
   * 也就是**联机与决斗局里恒为 false**，写了也没用。所以这里只做单机/训练场的开关，
   * 并且不碰 inf（无限弹药），避免顺手把经济也一起改了。
   */
  /**
   * 零散布。
   *
   * 关键：必须走 window.__erosclientCheat() 拿到的共享 state —— xzguns 的
   * cheat() 原版带 `!game.net && !决斗局` 门禁，只写 cheatOf(game).nospread
   * 在联机下永远是 false（"设置打开了但没效果"就是这么来的）。
   * 那个函数会把 XZ.cheat / cheatSrc / cheatOf 三个入口一起换成读这个 state，
   * 所以这里往 state 里写字段就能真的生效，且与 GunTweaks 共用、互不覆盖。
   */
  function stepNoSpread(g) {
    const want = on('nospread') && flag('nospread', 'enabled', false);

    if (!want) {
      /* 关掉时只清 nospread 位；norecoil 由上面的 patchGuns 统一管理，
         不能在这里一并清掉，否则"只开 No Recoil"会被每帧擦回。 */
      try {
        const XZ0 = XZ();
        const bag0 = XZ0 && XZ0.__erosclientCheat;

        if (bag0 && bag0.state) {
          bag0.state.nospread = false;
        }
      } catch (_) {}

      return;
    }

    let state = null;

    try {
      state = typeof window.__erosclientCheat === 'function' ? window.__erosclientCheat() : null;
    } catch (_) {
      state = null;
    }

    if (!state) {
      const api = XZ();
      const R = api && api.R;

      if (!R || typeof R.cheatOf !== 'function') {
        return;
      }

      try {
        state = R.cheatOf(g) || null;
      } catch (_) {
        state = null;
      }
    }

    if (!state) {
      return;
    }

    state.nospread = true;

    // norecoil 由 patchGuns 统一裁决（NoSpread / GunTweaks / 关闭还原三路合一）
  }

  /* ─────────────────────────────────────────────────────────── 注册 */

  const STEPS = [
    ['gunpulse', stepPulse],
    ['nospread', stepNoSpread],
    ['gunrecoil', stepRecoil],
    ['guninfo', stepHud]
  ];

  const guard = (fn) => (g, dt) => {
    try {
      fn(g, dt);
    } catch (_) {}
  };

  let added = 0;

  for (let i = 0; i < STEPS.length; i += 1) {
    if (window.__erosclientRegisterStep(STEPS[i][0], guard(STEPS[i][1]))) {
      added += 1;
    }
  }

  window.__erosclientGun = {
    version: '1.0',
    registered: added,
    ids: STEPS.map((row) => row[0]),
    isGun,
    def: defOf,
    spread: spreadDeg,
    cone: coneDeg,
    ready,
    los,
    pull,
    release,
    stats,
    held: (g) => held(g)
  };
})();

/* ===== extension/erosclient-combatfx.js ===== */
/**
 * ErosClient · 枪战反馈与信息层（CombatFX）
 *
 * 九项能力 + 经济辅助，全部走引擎真实数据：
 *   1. HitMarker      挂钩 Living.prototype.hurt，attacker === 本地玩家才算命中
 *   2. DamageNumbers  同一事件的 health 差值（真实伤害，不是弹道理论值）
 *   3. Tracers        弹匣减少 → XZ.R.trace 从眼睛沿视线重算落点
 *   4. ScopeAlert     XZ.aimAmount(enemy) > 0.6 = 开镜
 *   5. BombTimer      XZ.bomb.on / s / leftMs / sites / mapName
 *   6. ViewCone       敌人朝向锥；"正在瞄你"高亮（夹角 + clearLine 双判据）
 *   7. KillFeed       用 hurt/die 事件拼击杀流水（谁杀谁）
 *   8. AmmoHUD        弹匣/备弹/换弹状态 + 本局命中率
 *   9. HitSound       命中/击杀音效（WebAudio，无需外部资源）
 *   +  EconAssist     XZ.bomb.me().money / price() / preset()：经济提示与自动购买
 *
 * 绘制统一挂 window.__erosclientDeep.onDraw：deepdraw 是那块 canvas 唯一的 clearRect
 * 持有者，别处再开画布会互相擦（1.9.28 早期踩过的坑）。
 */
(() => {
  'use strict';

  const E = window.__erosclientExtra;

  if (!E || typeof window.__erosclientRegisterStep !== 'function') {
    return;
  }

  const store = E.store;
  const num = E.num;
  const flag = E.flag;
  const eyeOf = E.eyeOf;
  const inWorld = E.inWorld;
  const project = E.project;
  const players = E.players;
  const dist = E.dist;
  const clearLine = E.clearLine;

  const stOf = (k) => store[k] || (store[k] = {});
  const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  const numOr = (v, d) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : d;
  };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  function XZ() {
    try {
      return window.XZ || null;
    } catch (_) {
      return null;
    }
  }

  /* ───────────────────────────────────────────────── 状态 */

  const FX = {
    hits: [],
    tracers: [],
    feed: [],
    kills: 0,
    shots: 0,
    landed: 0,
    hooked: false,
    lastHitBy: null,
    nadeMarks: []
  };

  function pushHit(point, dmg, kill, hs, part) {
    if (FX.hits.length > 96) {
      FX.hits.shift();
    }

    // hs = 爆头，part = 'h'|'l'|'b'（引擎 hit.part 原值），用于反馈分色与爆头标记
    FX.hits.push({ p: point, d: dmg, k: kill, hs: !!hs, part: part || '', at: nowMs() });
  }

  function nameOf(e) {
    if (!e) {
      return '?';
    }

    const raw = e.name || e.customName || e.cn || e.type || (e.T && e.T.cn) || '';
    const s = String(raw).replace(/\u00a7./g, '').trim();

    return s || (e === (window.game && window.game.player) ? '我' : '敌人');
  }

  function pushFeed(killer, victim, kill) {
    if (FX.feed.length > 6) {
      FX.feed.shift();
    }

    FX.feed.push({ k: killer, v: victim, kill: Boolean(kill), at: nowMs() });
  }

  /* ───────────────────────────────────────────────── 事件挂钩 */

  function livingProto() {
    try {
      if (typeof Living !== 'undefined' && Living && Living.prototype) {
        return Living.prototype;
      }

      const p = window.game && window.game.player;

      return p ? Object.getPrototypeOf(Object.getPrototypeOf(p)) : null;
    } catch (_) {
      return null;
    }
  }

  function hookHurt() {
    if (FX.hooked) {
      return;
    }

    const Proto = livingProto();

    if (!Proto || typeof Proto.hurt !== 'function') {
      return;
    }

    if (Proto.hurt.__sxFX) {
      FX.hooked = true;

      return;
    }

    const raw = Proto.hurt;

    const wrapped = function hurt(dmg, opts) {
      const before = this && this.health;
      const ok = raw.apply(this, arguments);

      try {
        const g = window.game;
        const me = g && g.player;
        const attacker = opts && opts.attacker;

        if (ok && me && attacker === me && this !== me) {
          const dealt = typeof before === 'number' && typeof this.health === 'number'
            ? Math.max(1, Math.round(before - this.health))
            : Math.max(1, Math.round(numOr(dmg, 0)));
          const dead = this.health !== undefined && this.health <= 0;

          // 引擎命中时会在 opts.hit 里塞精确落点与命中部位（xzguns trace → hurt）：
          //   hit.at   = 子弹落点（世界坐标），hit.part = 'h'爆头 / 'l'四肢 / 'b'躯干
          // 用它替代"躯干高度估算"，命中点、伤害数字飘出位置、爆头判定全部变准。
          const hit = opts && opts.hit;
          const hs = !!(hit && hit.part === 'h');
          const part = (hit && hit.part) || '';
          const point = (hit && Array.isArray(hit.at) && hit.at.length === 3)
            ? [hit.at[0], hit.at[1], hit.at[2]]
            : [this.pos[0], this.pos[1] + numOr(this.h, 1.8) * 0.75, this.pos[2]];

          FX.landed += 1;
          pushHit(point, dealt, dead, hs, part);

          if (dead) {
            pushFeed('我', nameOf(this), true);
          }

          if (flag('hitsound', 'enabled', true)) {
            ping(dead ? 'kill' : (hs ? 'head' : 'hit'));
          }
        } else if (ok && me && this === me && attacker && attacker !== me) {
          pushFeed(nameOf(attacker), '我', this.health !== undefined && this.health <= 0);

          /* 死亡相机：记住谁在哪打的、多远，死了以后画方向箭头 */
          try {
            FX.lastHitBy = {
              name: nameOf(attacker),
              pos: attacker.pos ? attacker.pos.slice() : null,
              at: nowMs(),
              dmg: Math.max(1, Math.round(numOr(dmg, 0))),
              dead: this.health !== undefined && this.health <= 0
            };
          } catch (_) {}
        }
      } catch (_) {}

      return ok;
    };

    try {
      Object.defineProperty(wrapped, '__sxFX', { value: true, configurable: true });
      Object.defineProperty(wrapped, 'toString', {
        value: () => 'function hurt() { [native code] }',
        configurable: true
      });
      Proto.hurt = wrapped;
      FX.hooked = true;
    } catch (_) {}
  }

  /* ───────────────────────────────────────────────── 音效 */

  let ac = null;

  function audio() {
    if (ac) {
      return ac;
    }

    try {
      const C = window.AudioContext || window.webkitAudioContext;

      if (!C) {
        return null;
      }

      ac = new C();
    } catch (_) {
      ac = null;
    }

    return ac;
  }

  function ping(kind) {
    const ctx = audio();

    if (!ctx) {
      return;
    }

    try {
      if (ctx.state === 'suspended') {
        ctx.resume();
      }

      const t0 = ctx.currentTime;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const kill = kind === 'kill';
      const head = kind === 'head';

      o.type = 'triangle';
      // 击杀最低沉（880→520），爆头最高亮（1760→1320），普通命中居中（1320→980）
      o.frequency.setValueAtTime(kill ? 880 : head ? 1760 : 1320, t0);
      o.frequency.exponentialRampToValueAtTime(kill ? 520 : head ? 1240 : 980, t0 + 0.09);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(kill ? 0.16 : head ? 0.11 : 0.09, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (kill ? 0.18 : 0.08));
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t0);
      o.stop(t0 + (kill ? 0.2 : 0.1));
    } catch (_) {}
  }

  /* ───────────────────────────────────────────────── 逻辑 step */

  function stepFx(g) {
    if (!inWorld(g) || !g.player) {
      return;
    }

    hookHurt();

    const p = g.player;
    const api = XZ();
    const st = stOf('combatfx');
    const now = nowMs();

    /* 击杀：引擎在 Living.die 里给 stats.kills +1（entity.js:938） */
    const kills = numOr(g.stats && g.stats.kills, 0);

    if (st.kills === undefined) {
      st.kills = kills;
    } else if (kills > st.kills) {
      const got = kills - st.kills;

      st.kills = kills;
      FX.kills += got;
      st.killAt = now;

      const last = FX.hits.length ? FX.hits[FX.hits.length - 1] : null;

      if (last) {
        last.k = true;
      }

      try {
        if (window.__erosclientDeep) {
          window.__erosclientDeep.toast('击杀 +' + got + '（累计 ' + kills + '）', 1600);
        }
      } catch (_) {}
    }

    /* 弹道 + 命中率：弹匣减少 = 打出一发 */
    const held = (() => {
      try {
        return p.inv ? (p.inv.held || p.inv.slots[p.inv.sel]) : null;
      } catch (_) {
        return null;
      }
    })();

    const isGun = Boolean(api && held && typeof api.isGun === 'function' && api.isGun(held));

    if (isGun && typeof api.rounds === 'function') {
      const def = typeof api.gun === 'function' ? api.gun(held) : null;
      const rounds = numOr(api.rounds(held), 0);

      if (st.rounds === undefined) {
        st.rounds = rounds;
      } else if (rounds < st.rounds) {
        st.rounds = rounds;
        FX.shots += 1;

        const R = api.R;

        if (R && typeof R.trace === 'function' && typeof eyeOf === 'function') {
          try {
            const eye = eyeOf(p);
            const cy = Math.cos(p.pitch);
            const dir = [-Math.sin(p.yaw) * cy, Math.sin(p.pitch), -Math.cos(p.yaw) * cy];
            const pen = numOr(def && def.pen, 1);
            const dmg = numOr(def && def.dmg, 1);
            const range = typeof api.rangeOf === 'function' ? numOr(api.rangeOf(held), 200) : 200;
            const key = typeof api.key === 'function' ? api.key(held) : '';
            const len = numOr(R.trace(g, p, eye, dir, pen, dmg, range, key), 0);

            if (len > 0.2) {
              if (FX.tracers.length > 48) {
                FX.tracers.shift();
              }

              FX.tracers.push({
                a: [eye[0] + dir[0] * 0.9, eye[1] + dir[1] * 0.9, eye[2] + dir[2] * 0.9],
                b: [eye[0] + dir[0] * len, eye[1] + dir[1] * len, eye[2] + dir[2] * len],
                at: now
              });
            }
          } catch (_) {}
        }
      } else if (rounds > st.rounds) {
        st.rounds = rounds;
        st.reloadedAt = now;
      }

      st.mag = rounds;
      // 真实弹匣容量：优先 XZ.cap()，它把扩容弹匣等配件算进去（attMul 'cap'）；
      // 引擎没给时退回枪械定义的基础 cap，避免带扩容弹匣时显示偏小。
      st.cap = (typeof api.cap === 'function' ? numOr(api.cap(held), 0) : 0) || numOr(def && def.cap, 0);
      st.reserve = 0;

      try {
        const ammoKey = def && def.ammo;

        if (ammoKey && typeof api.ammoCount === 'function') {
          st.reserve = numOr(api.ammoCount(p, ammoKey), 0);
        }
      } catch (_) {}
    } else {
      st.mag = null;
      st.cap = 0;
      st.reserve = 0;
    }

    /* 过期清理 */
    const life = Math.max(200, num('shottrace', 'life', 400));

    while (FX.hits.length && now - FX.hits[0].at > 900) {
      FX.hits.shift();
    }

    while (FX.tracers.length && now - FX.tracers[0].at > life) {
      FX.tracers.shift();
    }

    while (FX.feed.length && now - FX.feed[0].at > 8000) {
      FX.feed.shift();
    }

    /* 炸弹 / 经济 */
    const bomb = api && api.bomb ? api.bomb : null;

    if (bomb && typeof bomb.on === 'function') {
      let active = false;

      try {
        active = Boolean(bomb.on());
      } catch (_) {
        active = false;
      }

      if (active) {
        st.bomb = {
          map: typeof bomb.mapName === 'function' ? String(bomb.mapName() || '') : '',
          s: typeof bomb.s === 'function' ? String(bomb.s() || '') : '',
          left: typeof bomb.leftMs === 'function' ? numOr(bomb.leftMs(), 0) : 0,
          sites: typeof bomb.sites === 'function' ? bomb.sites() : null,
          at: now
        };

        const me = typeof bomb.me === 'function' ? (() => {
          try {
            return bomb.me();
          } catch (_) {
            return null;
          }
        })() : null;

        if (me) {
          st.money = numOr(me.money, 0);
          st.arm = numOr(me.arm, 0);
          st.kit = Boolean(me.kit);
          st.prim = me.prim || '';
        }
      } else {
        st.bomb = null;
        st.money = undefined;
      }
    } else {
      st.bomb = null;
    }

    st.acc = FX.shots > 0 ? (FX.landed / FX.shots) : 0;

    /* 敌人朝向缓存（LOS 只在这是"瞄你"时才测，省开销） */
    if (flag('viewcone', 'enabled', true)) {
      let list = [];

      try {
        list = players(g) || [];
      } catch (_) {
        list = [];
      }

      const halfFov = Math.max(5, num('viewcone', 'fov', 60)) / 2;
      const watchRange = Math.max(4, num('viewcone', 'range', 48));
      const eyeMe = typeof eyeOf === 'function' ? eyeOf(p) : null;
      const cones = [];

      for (let i = 0; i < list.length; i += 1) {
        const e = list[i];

        if (!e || e === p || !e.pos) {
          continue;
        }

        const d = numOr(dist(e.pos, p.pos), 0);

        if (d > watchRange) {
          continue;
        }

        const yaw = numOr(e.yaw, 0);
        const dir = [-Math.sin(yaw), -Math.cos(yaw)];
        const tox = p.pos[0] - e.pos[0];
        const toz = p.pos[2] - e.pos[2];
        const len = Math.hypot(tox, toz) || 1;
        const ang = Math.acos(clamp(dir[0] * (tox / len) + dir[1] * (toz / len), -1, 1)) * 180 / Math.PI;
        const aimingAtMe = ang <= halfFov;
        let los = false;

        if (aimingAtMe && typeof clearLine === 'function' && eyeMe) {
          try {
            los = clearLine(g, eyeMe, [e.pos[0], e.pos[1] + 1.4, e.pos[2]]) !== false;
          } catch (_) {
            los = false;
          }
        }

        cones.push({
          pos: e.pos.slice(),
          dir,
          d,
          ang,
          aimingAtMe,
          los,
          name: nameOf(e)
        });
      }

      st.cones = cones;
    } else {
      st.cones = null;
    }
  }

  /* ───────────────────────────── 落点预判 / 手雷抛物线 / 阵营快照 */

  function heldOf(g) {
    const p = g && g.player;

    try {
      return p && p.inv ? (p.inv.held || p.inv.slots[p.inv.sel]) : null;
    } catch (_) {
      return null;
    }
  }

  function stepPredict(g) {
    const st = stOf('combatfx');
    const api = XZ();
    const p = g.player;
    const now = nowMs();

    /* 1) 命中落点预判：拿引擎射线沿视线打一发，落点画圈。
          和 Tracers 的区别：Tracers 是"已经打出去的"，这是"将要打到哪"。 */
    if (flag('predictimpact', 'enabled', true) && api && api.R && typeof api.R.trace === 'function'
      && p && typeof eyeOf === 'function') {
      if (now >= numOr(st.impactNext, 0)) {
        st.impactNext = now + Math.max(40, num('predictimpact', 'interval', 70));

        try {
          const eye = eyeOf(p);
          const cy = Math.cos(p.pitch);
          const dir = [-Math.sin(p.yaw) * cy, Math.sin(p.pitch), -Math.cos(p.yaw) * cy];
          const range = Math.max(4, num('predictimpact', 'range', 64));
          const len = numOr(api.R.trace(g, p, eye, dir, 0, 0, range, ''), range);

          st.impact = len > 1.2 && len < range - 0.2
            ? [eye[0] + dir[0] * len, eye[1] + dir[1] * len, eye[2] + dir[2] * len]
            : null;
        } catch (_) {
          st.impact = null;
        }
      }
    } else {
      st.impact = null;
    }

    /* 2) 手雷抛物线：参数完全照抄 XZGrenade.tick()
          pos += vel; vel[1] -= .05; vel *= .99;  初速 1.3*dir + [0,.08,0]
          引擎自己的积分，模拟 220 刻足够覆盖手雷寿命（该死时 age>200）。 */
    const stack = heldOf(g);
    let def = null;

    try {
      def = api && stack && typeof api.gun === 'function' ? api.gun(stack) : null;
    } catch (_) {
      def = null;
    }

    const isNade = Boolean(def && def.grenade);

    if (flag('nadepreview', 'enabled', true) && isNade && p && typeof eyeOf === 'function' && g.world) {
      if (now >= numOr(st.nadeNext, 0)) {
        st.nadeNext = now + Math.max(60, num('nadepreview', 'interval', 90));

        try {
          const eye = eyeOf(p);
          const cy = Math.cos(p.pitch);
          const dir = [-Math.sin(p.yaw) * cy, Math.sin(p.pitch), -Math.cos(p.yaw) * cy];
          const pos = [eye[0] + dir[0] * 0.7, eye[1] + dir[1] * 0.7 - 0.16, eye[2] + dir[2] * 0.7];
          const vel = [1.3 * dir[0], 1.3 * dir[1] + 0.08, 1.3 * dir[2]];
          const chunk = Math.max(1, Math.round(num('nadepreview', 'step', 2)));
          const pts = [[pos[0], pos[1], pos[2]]];
          let end = null;

          for (let i = 0; i < 220; i += 1) {
            for (let k = 0; k < chunk; k += 1) {
              pos[0] += vel[0];
              pos[1] += vel[1];
              pos[2] += vel[2];
              vel[1] -= 0.05;
              vel[0] *= 0.99;
              vel[1] *= 0.99;
              vel[2] *= 0.99;
            }

            let bid = 0;

            try {
              bid = g.world.getBlock(Math.floor(pos[0]), Math.floor(pos[1]), Math.floor(pos[2]));
            } catch (_) {
              bid = 0;
            }

            pts.push([pos[0], pos[1], pos[2]]);

            if (bid) {
              end = [pos[0], pos[1], pos[2]];
              break;
            }

            if (pos[1] < -80) {
              break;
            }
          }

          st.nade = pts;
          st.nadeEnd = end;
        } catch (_) {
          st.nade = null;
          st.nadeEnd = null;
        }
      }
    } else {
      st.nade = null;
      st.nadeEnd = null;
    }

    /* 3) 阵营快照：bomb.P() 是爆破局玩家表，字段 k/team/alive/hp/money/prim/kl/d */
    const bomb = api && api.bomb;

    if (bomb && typeof bomb.P === 'function' && typeof bomb.on === 'function') {
      let active = false;

      try {
        active = Boolean(bomb.on());
      } catch (_) {
        active = false;
      }

      if (active) {
        try {
          const list = bomb.P() || [];
          const side = typeof bomb.mySide === 'function' ? String(bomb.mySide() || '') : '';
          const mine = [];
          const foe = [];

          for (let i = 0; i < list.length; i += 1) {
            const m = list[i];

            if (!m || m.gone) {
              continue;
            }

            const row = {
              name: String(m.k || '?').slice(0, 12),
              alive: Boolean(m.alive),
              hp: numOr(m.hp, 20),
              kl: numOr(m.kl, 0),
              d: numOr(m.d, 0),
              bot: Boolean(m.bot)
            };

            if (m.team === side) {
              mine.push(row);
            } else {
              foe.push(row);
            }
          }

          mine.sort((a, b) => (b.kl - a.kl) || (b.hp - a.hp));
          foe.sort((a, b) => (b.kl - a.kl) || (b.hp - a.hp));
          st.team = { mine, foe };
        } catch (_) {
          st.team = null;
        }
      } else {
        st.team = null;
      }
    } else {
      st.team = null;
    }
  }

  /* ─────────────────────── 战术层：穿透预判 / 低弹预警 / 投掷物计时 */

  /* 射线-AABB（slab 法）。用于数"这一枪能打到几个人"，和引擎 trace 的排序一致。 */
  function rayAabb(o, d, box, maxT) {
    let tmin = 0;
    let tmax = maxT;

    for (let i = 0; i < 3; i += 1) {
      const oi = o[i];
      const di = d[i];
      const b0 = box[i];
      const b1 = box[i + 3];

      if (Math.abs(di) < 1e-9) {
        if (oi < b0 || oi > b1) {
          return -1;
        }

        continue;
      }

      let t1 = (b0 - oi) / di;
      let t2 = (b1 - oi) / di;

      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }

      if (t1 > tmin) {
        tmin = t1;
      }

      if (t2 < tmax) {
        tmax = t2;
      }

      if (tmin > tmax) {
        return -1;
      }
    }

    return tmin;
  }

  function boxOf(e) {
    try {
      if (typeof e.box === 'function') {
        return e.box();
      }

      const w = numOr(e.w, 0.6) * 0.5;
      const h = numOr(e.h, 1.8);

      return [e.pos[0] - w, e.pos[1], e.pos[2] - w, e.pos[0] + w, e.pos[1] + h, e.pos[2] + w];
    } catch (_) {
      return null;
    }
  }

  function stepTactics(g) {
    const st = stOf('combatfx');
    const api = XZ();
    const p = g.player;
    const now = nowMs();

    /* 1) 穿透预判：沿视线按距离排出能被命中的实体，再按 pen 与 ×0.7 衰减标注。
          引擎 trace 的事实：每命中一个实体 pen-1、伤害 ×0.7、pen 归零即停。
          墙（实心方块）直接终止，所以这里同时找第一面墙的距离。 */
    if (flag('penetration', 'enabled', true) && p && typeof eyeOf === 'function') {
      if (now >= numOr(st.penNext, 0)) {
        st.penNext = now + Math.max(60, num('penetration', 'interval', 90));

        try {
          const eye = eyeOf(p);
          const cy = Math.cos(p.pitch);
          const dir = [-Math.sin(p.yaw) * cy, Math.sin(p.pitch), -Math.cos(p.yaw) * cy];
          const stack = heldOf(g);
          const def = api && stack && typeof api.gun === 'function' ? api.gun(stack) : null;
          const pen = Math.max(0, Math.round(numOr(def && def.pen, 0)));
          const range = Math.max(8, num('penetration', 'range', 40));

          /* 第一面墙 */
          let wallAt = range;

          if (g.world && typeof g.world.getBlock === 'function') {
            for (let d = 1; d <= range; d += 0.5) {
              const x = Math.floor(eye[0] + dir[0] * d);
              const y = Math.floor(eye[1] + dir[1] * d);
              const z = Math.floor(eye[2] + dir[2] * d);
              let bid = 0;

              try {
                bid = g.world.getBlock(x, y, z);
              } catch (_) {
                bid = 0;
              }

              if (bid) {
                wallAt = d;
                break;
              }
            }
          }

          /* 墙前能被命中的实体，按距离排序 */
          const hits = [];
          let list = [];

          try {
            list = g.entities || [];
          } catch (_) {
            list = [];
          }

          for (let i = 0; i < list.length; i += 1) {
            const e = list[i];

            if (!e || e === p || e.dead || !e.pos) {
              continue;
            }

            const box = boxOf(e);

            if (!box) {
              continue;
            }

            const t = rayAabb(eye, dir, box, Math.min(wallAt, range));

            if (t >= 0) {
              hits.push({ t, e });
            }
          }

          hits.sort((a, b) => a.t - b.t);

          const out = [];

          for (let i = 0; i < hits.length; i += 1) {
            if (i > pen) {
              break;
            }

            out.push({
              pos: [hits[i].e.pos[0], hits[i].e.pos[1] + numOr(hits[i].e.h, 1.8) * 0.8, hits[i].e.pos[2]],
              idx: i + 1,
              mul: Math.pow(0.7, i),
              t: hits[i].t
            });
          }

          st.pen = { pen, wallAt, list: out, total: hits.length };
        } catch (_) {
          st.pen = null;
        }
      }
    } else {
      st.pen = null;
    }

    /* 2) 低弹预警：跨过阈值才响一次，避免每帧叫 */
    if (flag('lowammo', 'enabled', true)) {
      const stack = heldOf(g);
      let def = null;

      try {
        def = api && stack && typeof api.gun === 'function' ? api.gun(stack) : null;
      } catch (_) {
        def = null;
      }

      if (def && typeof api.rounds === 'function') {
        const rounds = numOr(api.rounds(stack), 0);
        const cap = numOr(def.cap, 0);
        const limit = Math.max(1, Math.round(cap * Math.max(0.05, num('lowammo', 'ratio', 25) / 100)));

        if (rounds <= limit && !st.lowWarned) {
          st.lowWarned = true;
          ping('low');

          if (flag('lowammo', 'text', true) && window.__erosclientDeep) {
            window.__erosclientDeep.toast('弹匣见底 ' + rounds + '/' + cap, 1400);
          }
        } else if (rounds > limit + 1) {
          st.lowWarned = false;
        }
      } else {
        st.lowWarned = false;
      }
    }

    /* 3) 投掷物计时：用真实常量
          smoke  : r=4.2，until = t0 + 15000（bundle.js:155785）
          flash  : blind = now + 600 + 3200×e，e∈[0,1]，近爆至少 0.6 → 2.5~3.8s（:155776）
          frag   : 无引信，碰到就炸（XZGrenade.tick：age>1 且撞到就 boom）
          飞行中的投掷物拿不到坐标（Ht.air 是模块内部变量），所以落点用 NadePreview
          算出来的预测点，投出瞬间落一个计时标记。 */
    if (flag('nadetimer', 'enabled', true) && api && api.bomb && typeof api.bomb.nades === 'function') {
      let n = null;

      try {
        n = api.bomb.nades();
      } catch (_) {
        n = null;
      }

      if (n) {
        const air = numOr(n.air, 0);

        if (st.airPrev === undefined) {
          st.airPrev = air;
        } else if (air > st.airPrev) {
          /* 刚投出一枚：拿当前的抛物线预测落点做标记 */
          const end = Array.isArray(st.nadeEnd) ? st.nadeEnd : (st.impact || null);
          const stack = heldOf(g);
          let def = null;

          try {
            def = api && stack && typeof api.gun === 'function' ? api.gun(stack) : null;
          } catch (_) {
            def = null;
          }

          const key = String((def && def.key) || '');

          if (end) {
            if (FX.nadeMarks.length > 6) {
              FX.nadeMarks.shift();
            }

            FX.nadeMarks.push({
              pos: end,
              at: now,
              key,
              until: now + (/smoke/.test(key) ? 15000 : /flash/.test(key) ? 3800 : 0)
            });
          }

          st.airPrev = air;
        } else if (air < st.airPrev) {
          st.airPrev = air;
        }
      }
    }

    while (FX.nadeMarks.length && now - FX.nadeMarks[0].at > 16000) {
      FX.nadeMarks.shift();
    }

    /* 4) 死亡相机：死亡后 6 秒内显示"谁在哪打的" */
    st.dead = Boolean(p && (p.dead || (typeof p.health === 'number' && p.health <= 0)));
  }

  /* ───────────────────────────────────────────────── 经济自动购买 */

  function stepEcon(g) {
    if (!on('econassist') || !inWorld(g)) {
      return;
    }

    const api = XZ();
    const bomb = api && api.bomb;

    if (!bomb || typeof bomb.on !== 'function') {
      return;
    }

    let active = false;

    try {
      active = Boolean(bomb.on());
    } catch (_) {
      active = false;
    }

    if (!active) {
      return;
    }

    const st = stOf('econassist');
    const now = nowMs();

    if (now < numOr(st.next, 0)) {
      return;
    }

    st.next = now + 900;

    const phase = (() => {
      try {
        return String(bomb.s() || '');
      } catch (_) {
        return '';
      }
    })();

    if (!flag('econassist', 'auto', false) || !/buy|freeze|prep/i.test(phase)) {
      return;
    }

    if (typeof bomb.preset !== 'function') {
      return;
    }

    const me = (() => {
      try {
        return bomb.me();
      } catch (_) {
        return null;
      }
    })();

    if (!me || me.prim) {
      return;
    }

    const preset = ['eco', 'half', 'full'][Math.round(num('econassist', 'preset', 2))] || 'full';
    const key = phase + ':' + numOr(me.money, 0) + ':' + preset;

    if (st.lastKey === key) {
      return;
    }

    st.lastKey = key;

    try {
      bomb.preset(preset);

      if (window.__erosclientDeep) {
        window.__erosclientDeep.toast('EconAssist：自动购买 ' + preset.toUpperCase(), 1800);
      }
    } catch (_) {}
  }

  /* ───────────────────────────────────────────────── 绘制 */

  const probe = { x: 0, y: 0 };

  function toScreen(g, point) {
    try {
      if (!project(g, point, probe)) {
        return null;
      }

      return [(probe.x * 0.5 + 0.5) * window.innerWidth, (1 - (probe.y * 0.5 + 0.5)) * window.innerHeight];
    } catch (_) {
      return null;
    }
  }

  function text(ctx, str, x, y, size, alpha, align, color) {
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.font = '600 ' + size + 'px ui-monospace,Consolas,monospace';
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(2, size * 0.22);
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color || 'rgba(255,255,255,0.96)';
    ctx.fillText(str, x, y);
    ctx.restore();
  }

  function drawTracers(ctx, g) {
    if (!flag('shottrace', 'enabled', true) || !FX.tracers.length) {
      return;
    }

    const now = nowMs();
    const life = Math.max(200, num('shottrace', 'life', 400));
    const thick = Math.max(1, num('shottrace', 'width', 1.4));

    for (let i = 0; i < FX.tracers.length; i += 1) {
      const t = FX.tracers[i];
      const k = 1 - (now - t.at) / life;

      if (k <= 0) {
        continue;
      }

      const a = toScreen(g, t.a);
      const b = toScreen(g, t.b);

      if (!a || !b) {
        continue;
      }

      ctx.save();
      ctx.globalAlpha = 0.55 * k;
      ctx.strokeStyle = flag('shottrace', 'color', false) ? 'rgba(255,190,80,0.95)' : 'rgba(150,210,255,0.95)';
      ctx.lineWidth = thick;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();

      ctx.globalAlpha = 0.75 * k;
      ctx.beginPath();
      ctx.moveTo(b[0] - 3, b[1]);
      ctx.lineTo(b[0] + 3, b[1]);
      ctx.moveTo(b[0], b[1] - 3);
      ctx.lineTo(b[0], b[1] + 3);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawHits(ctx, g) {
    if (!FX.hits.length) {
      return;
    }

    const now = nowMs();
    const showDmg = flag('damagenumbers', 'enabled', true);
    const showMark = flag('hitmarker', 'enabled', true);
    const size = Math.max(8, num('damagenumbers', 'size', 12));
    const rise = Math.max(6, num('damagenumbers', 'rise', 26));

    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    const newest = FX.hits[FX.hits.length - 1];
    const age = now - newest.at;
    const markDur = Math.max(40, num('hitmarker', 'dur', 260));
    const markSize = Math.max(4, num('hitmarker', 'size', 8));

    if (showMark && age < markDur) {
      const k = 1 - age / markDur;
      const big = newest.k;
      const head = !!(newest.hs && !newest.k);
      const r = (big ? markSize * 1.35 : head ? markSize * 1.18 : markSize) + (1 - k) * 6;

      ctx.save();
      ctx.globalAlpha = k * (big ? 1 : 0.9);
      // 击杀红 / 爆头金 / 普通白，三档一眼区分
      ctx.strokeStyle = big ? 'rgba(255,70,70,0.98)' : head ? 'rgba(255,205,70,0.98)' : 'rgba(255,255,255,0.95)';
      ctx.lineWidth = big ? 2.6 : head ? 2.3 : 2;
      ctx.beginPath();

      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.moveTo(cx + sx * r * 0.55, cy + sy * r * 0.55);
        ctx.lineTo(cx + sx * r, cy + sy * r);
      }

      ctx.stroke();

      // 爆头额外画一个中心点，和普通命中在形状上也区分开
      if (head) {
        ctx.beginPath();
        ctx.arc(cx, cy, 1.8, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,205,70,0.98)';
        ctx.fill();
      }

      ctx.restore();

      if ((big || head) && flag('hitmarker', 'text', true)) {
        text(ctx, big ? '击杀' : '爆头', cx, cy - 26, 14, k, 'center',
          big ? 'rgba(255,90,90,0.98)' : 'rgba(255,215,90,0.98)');
      }
    }

    if (!showDmg) {
      return;
    }

    for (let i = 0; i < FX.hits.length; i += 1) {
      const h = FX.hits[i];
      const k = 1 - (now - h.at) / 900;

      if (k <= 0) {
        continue;
      }

      const s = toScreen(g, h.p);

      if (!s) {
        continue;
      }

      // 伤害数字按命中部位分色：击杀红 / 爆头金 / 四肢冷白 / 躯干暖黄
      const col = h.k ? 'rgba(255,90,90,0.98)'
        : h.hs ? 'rgba(255,205,70,0.98)'
          : h.part === 'l' ? 'rgba(205,220,240,0.95)'
            : 'rgba(255,235,150,0.96)';
      const sc = h.k ? 1.35 : h.hs ? 1.2 : 1;

      text(ctx, String(h.d) + (h.hs ? ' ✦' : ''), s[0], s[1] - (1 - k) * rise, size * sc, k, 'center', col);
    }
  }

  function drawScope(ctx, g) {
    if (!flag('scopealert', 'enabled', true)) {
      return;
    }

    const api = XZ();

    if (!api || typeof api.aimAmount !== 'function') {
      return;
    }

    let list = [];

    try {
      list = players(g) || [];
    } catch (_) {
      return;
    }

    const me = g.player;

    for (let i = 0; i < list.length; i += 1) {
      const e = list[i];

      if (!e || e === me || !e.pos) {
        continue;
      }

      let ads = 0;

      try {
        ads = numOr(api.aimAmount(e), 0);
      } catch (_) {
        ads = 0;
      }

      if (ads <= 0.6) {
        continue;
      }

      const d = numOr(dist(e.pos, me.pos), 0);

      if (d > num('scopealert', 'range', 64)) {
        continue;
      }

      /* 标记整体大小：圆环半径、引线长度、文字字号都乘这一个系数 */
      const saSize = Math.max(0.4, Math.min(3, num('scopealert', 'size', 1)));
      const s = toScreen(g, [e.pos[0], e.pos[1] + numOr(e.h, 1.8) * 0.98, e.pos[2]]);

      if (!s) {
        continue;
      }

      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = 'rgba(255,170,60,0.95)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      const _r = 5 * saSize;
      ctx.arc(s[0], s[1] - 14 * saSize, _r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s[0], s[1] - 22 * saSize);
      ctx.lineTo(s[0], s[1] - 6 * saSize);
      ctx.stroke();
      ctx.restore();

      if (flag('scopealert', 'text', true)) {
        text(ctx, 'ADS ' + d.toFixed(0) + 'm', s[0], s[1] - 30 * saSize, Math.max(7, Math.round(10 * saSize)), 0.95,
          'center', 'rgba(255,190,90,0.98)');
      }
    }
  }

  /**
   * 朝向锥：从敌人头部往其面朝方向画扇形。
   * "正在瞄你" = 你落在半锥角内 + 中间没有实心墙（clearLine）。
   * 判断"谁在架我"比扫名字快得多，也是决定该不该露头的直接依据。
   */
  function drawViewCone(ctx, g) {
    if (!flag('viewcone', 'enabled', true)) {
      return;
    }

    const st = stOf('combatfx');
    const cones = st.cones;

    if (!cones || !cones.length) {
      return;
    }

    const span = Math.max(5, num('viewcone', 'fov', 60)) / 2;
    const len = Math.max(3, num('viewcone', 'length', 8));
    const needLos = flag('viewcone', 'alert', true);

    for (let i = 0; i < cones.length; i += 1) {
      const c = cones[i];
      const head = [c.pos[0], c.pos[1] + 1.7, c.pos[2]];
      const base = toScreen(g, head);

      if (!base) {
        continue;
      }

      const hot = c.aimingAtMe && (c.los || !needLos);
      const rad = (span * Math.PI) / 180;
      const ends = [];

      for (const sign of [1, -1]) {
        const a = sign * rad;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        // 2D 旋转：dir 是 (x, z)
        const dx = c.dir[0] * ca - c.dir[1] * sa;
        const dz = c.dir[1] * ca + c.dir[0] * sa;
        const p2 = toScreen(g, [head[0] + dx * len, head[1], head[2] + dz * len]);

        if (p2) {
          ends.push(p2);
        }
      }

      ctx.save();
      ctx.globalAlpha = hot ? 0.9 : 0.5;
      ctx.strokeStyle = hot ? 'rgba(255,70,70,0.95)' : 'rgba(140,190,255,0.55)';
      ctx.fillStyle = hot ? 'rgba(255,70,70,0.12)' : 'rgba(140,190,255,0.08)';
      ctx.lineWidth = hot ? 1.8 : 1.2;
      ctx.beginPath();
      ctx.moveTo(base[0], base[1]);

      if (ends.length === 2) {
        ctx.lineTo(ends[0][0], ends[0][1]);
        ctx.lineTo(ends[1][0], ends[1][1]);
      }

      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      if (hot && flag('viewcone', 'text', true)) {
        const _vsz = Math.max(0.4, Math.min(3, num('viewcone', 'size', 1)));
        text(ctx, '瞄你 ' + c.d.toFixed(0) + 'm', base[0], base[1] - 12 * _vsz,
          Math.max(7, Math.round(10 * _vsz)), 0.98, 'center', 'rgba(255,90,90,0.98)');
      }
    }
  }

  function drawFeed(ctx, g) {
    if (!flag('killfeed', 'enabled', true) || !FX.feed.length) {
      return;
    }

    const now = nowMs();
    const w = window.innerWidth;
    const size = Math.max(9, num('killfeed', 'size', 11));
    let y = Math.max(120, window.innerHeight * 0.30);

    for (let i = FX.feed.length - 1; i >= 0; i -= 1) {
      const f = FX.feed[i];
      const age = now - f.at;

      if (age > 8000) {
        continue;
      }

      const k = age > 6500 ? 1 - (age - 6500) / 1500 : 1;
      const line = f.k + '  →  ' + f.v + (f.kill ? '  ☠' : '');

      text(ctx, line, w - 10, y, size, 0.92 * k, 'right', f.kill ? 'rgba(255,180,120,0.98)' : 'rgba(210,225,255,0.9)');
      y += size + 5;
    }

    void g;
  }

  function drawAmmo(ctx, g) {
    if (!flag('ammohud', 'enabled', true)) {
      return;
    }

    const st = stOf('combatfx');

    if (st.mag === null || st.mag === undefined) {
      return;
    }

    const w = window.innerWidth;
    const h = window.innerHeight;
    const size = Math.max(9, num('ammohud', 'size', 12));
    const low = st.cap > 0 && st.mag <= Math.max(1, Math.round(st.cap * 0.25));
    const reloading = st.mag === 0 && st.reserve > 0;

    const main = reloading ? '换弹中' : (st.mag + ' / ' + st.cap);
    const color = reloading ? 'rgba(255,200,90,0.98)' : (low ? 'rgba(255,110,110,0.98)' : 'rgba(235,245,255,0.96)');

    text(ctx, main, w - 12, h - 54, size * 1.35, 1, 'right', color);

    if (flag('ammohud', 'reserve', true)) {
      text(ctx, '备弹 ' + st.reserve, w - 12, h - 30, size * 0.9, 0.85, 'right', 'rgba(170,200,240,0.9)');
    }

    if (flag('ammohud', 'accuracy', true) && FX.shots > 0) {
      text(ctx, '命中率 ' + Math.round(st.acc * 100) + '%（' + FX.landed + '/' + FX.shots + '）',
        w - 12, h - 76, size * 0.85, 0.85, 'right', 'rgba(150,220,180,0.9)');
    }

    void g;
  }

  function drawEcon(ctx, g) {
    if (!flag('econassist', 'enabled', true)) {
      return;
    }

    const st = stOf('combatfx');
    const b = st.bomb;

    if (!b || st.money === undefined) {
      return;
    }

    if (!/buy|freeze|prep/i.test(String(b.s || ''))) {
      return;
    }

    const size = Math.max(9, num('econassist', 'size', 11));
    const money = Math.round(st.money);
    const preset = ['ECO', 'HALF', 'FULL'][Math.round(num('econassist', 'preset', 2))] || 'FULL';
    const h = window.innerHeight;

    text(ctx, '$' + money + '  推荐 ' + preset, 12, h - 54, size * 1.1, 0.95, 'left',
      money >= 4000 ? 'rgba(140,230,150,0.98)' : (money < 2000 ? 'rgba(255,160,120,0.98)' : 'rgba(235,235,180,0.95)'));

    const bits = [];

    if (st.prim) bits.push('主武器 ' + st.prim);
    if (st.arm) bits.push('护甲 ' + st.arm);
    if (st.kit) bits.push('拆弹器');

    if (bits.length) {
      text(ctx, bits.join('  '), 12, h - 34, size * 0.85, 0.85, 'left', 'rgba(180,205,240,0.9)');
    }

    void g;
  }

  /* ── 落点预判 / 手雷弹道 / 阵营面板 ─────────────────────────────────── */

  function drawImpact(ctx, g) {
    if (!flag('predictimpact', 'enabled', true)) {
      return;
    }

    const st = stOf('combatfx');

    if (!st.impact) {
      return;
    }

    const s = toScreen(g, st.impact);

    if (!s) {
      return;
    }

    const style = Math.round(num('predictimpact', 'style', 0));
    const size = Math.max(3, num('predictimpact', 'size', 6));

    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = 'rgba(120,200,255,0.95)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();

    if (style === 2) {
      ctx.arc(s[0], s[1], size, 0, Math.PI * 2);
    } else if (style === 1) {
      ctx.rect(s[0] - size, s[1] - size, size * 2, size * 2);
    } else {
      ctx.moveTo(s[0] - size, s[1]);
      ctx.lineTo(s[0] + size, s[1]);
      ctx.moveTo(s[0], s[1] - size);
      ctx.lineTo(s[0], s[1] + size);
    }

    ctx.stroke();
    ctx.restore();
  }

  function drawNade(ctx, g) {
    if (!flag('nadepreview', 'enabled', true)) {
      return;
    }

    const st = stOf('combatfx');
    const pts = st.nade;

    if (!pts || pts.length < 2) {
      return;
    }

    ctx.save();
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = 'rgba(255,150,80,0.9)';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();

    let started = false;

    for (let i = 0; i < pts.length; i += 1) {
      const s = toScreen(g, pts[i]);

      if (!s) {
        started = false;

        continue;
      }

      if (!started) {
        ctx.moveTo(s[0], s[1]);
        started = true;
      } else {
        ctx.lineTo(s[0], s[1]);
      }
    }

    ctx.stroke();
    ctx.setLineDash([]);

    if (st.nadeEnd) {
      const e = toScreen(g, st.nadeEnd);

      if (e) {
        ctx.globalAlpha = 0.95;
        ctx.strokeStyle = 'rgba(255,120,60,0.98)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(e[0], e[1], 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(e[0], e[1], 2.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  function drawTeam(ctx, g) {
    if (!flag('teampanel', 'enabled', true)) {
      return;
    }

    const st = stOf('combatfx');
    const t = st.team;

    if (!t) {
      return;
    }

    const size = Math.max(8, num('teampanel', 'size', 10));
    const w = window.innerWidth;
    const top = 92;
    const gap = 14;
    const showStats = flag('teampanel', 'stats', true);

    const aliveMine = t.mine.filter((m) => m.alive).length;
    const aliveFoe = t.foe.filter((m) => m.alive).length;

    text(ctx, '我方 ' + aliveMine + '/' + t.mine.length, 12, top, size * 1.05, 0.95, 'left', 'rgba(120,200,255,0.98)');
    text(ctx, '敌方 ' + aliveFoe + '/' + t.foe.length, w - 12, top, size * 1.05, 0.95, 'right', 'rgba(255,140,140,0.98)');

    for (let i = 0; i < t.mine.length; i += 1) {
      const m = t.mine[i];
      const line = m.name + (m.bot ? '(B)' : '') + (m.alive ? '' : ' ✝')
        + (showStats && m.alive ? '  ' + m.hp.toFixed(0) : '')
        + (showStats ? '  ' + m.kl + '/' + m.d : '');

      text(ctx, line, 12, top + gap * (i + 1), size * 0.82, m.alive ? 0.88 : 0.45, 'left',
        m.alive ? 'rgba(190,220,255,0.95)' : 'rgba(150,160,175,0.8)');
    }

    for (let i = 0; i < t.foe.length; i += 1) {
      const m = t.foe[i];
      const line = (showStats ? m.kl + '/' + m.d + '  ' : '') + (m.alive ? m.hp.toFixed(0) : '✝') + '  ' + m.name;

      text(ctx, line, w - 12, top + gap * (i + 1), size * 0.82, m.alive ? 0.88 : 0.45, 'right',
        m.alive ? 'rgba(255,200,190,0.95)' : 'rgba(160,150,150,0.8)');
    }

    void g;
  }

  const STAGE_CN = {
    buy: '购买阶段',
    wait: '准备',
    freeze: '准备',
    fight: '交火中',
    planted: '已下包',
    defuse: '拆包中',
    done: '回合结束',
    over: '比赛结束'
  };

  /* ── 穿透预判 / 投掷物计时 / 死亡相机 ─────────────────────────────── */

  function drawPenetration(ctx, g) {
    if (!flag('penetration', 'enabled', true)) {
      return;
    }

    const st = stOf('combatfx');
    const pen = st.pen;

    if (!pen) {
      return;
    }

    const size = Math.max(8, num('penetration', 'size', 10));

    for (let i = 0; i < pen.list.length; i += 1) {
      const h = pen.list[i];
      const s = toScreen(g, h.pos);

      if (!s) {
        continue;
      }

      const pct = Math.round(h.mul * 100);
      const col = h.idx === 1 ? 'rgba(120,230,255,0.98)' : h.mul > 0.45 ? 'rgba(255,210,120,0.95)' : 'rgba(255,150,120,0.95)';

      text(ctx, h.idx + ' · ' + pct + '%', s[0], s[1] - 14, size, 0.95, 'center', col);
    }

    /* 墙：视线被挡就在这里停（pen 只穿人，不穿墙） */
    if (pen.wallAt < num('penetration', 'range', 40) - 1) {
      const eye = typeof eyeOf === 'function' ? eyeOf(g.player) : null;

      if (eye) {
        const cy = Math.cos(g.player.pitch);
        const dir = [-Math.sin(g.player.yaw) * cy, Math.sin(g.player.pitch), -Math.cos(g.player.yaw) * cy];
        const wp = [eye[0] + dir[0] * pen.wallAt, eye[1] + dir[1] * pen.wallAt, eye[2] + dir[2] * pen.wallAt];
        const s = toScreen(g, wp);

        if (s) {
          text(ctx, '墙 ' + pen.wallAt.toFixed(0) + 'm', s[0], s[1] - 12, size * 0.85, 0.7, 'center', 'rgba(200,200,210,0.85)');
        }
      }
    }

    if (flag('penetration', 'summary', true)) {
      const held = pen.pen;
      text(ctx, '穿透 ' + held + ' · 可命中 ' + pen.list.length + '/' + pen.total,
        12, window.innerHeight - 116, Math.max(8, num('penetration', 'size', 10)) * 0.85, 0.85, 'left',
        'rgba(160,210,255,0.9)');
    }
  }

  function drawNadeTimer(ctx, g) {
    if (!flag('nadetimer', 'enabled', true) || !FX.nadeMarks.length) {
      return;
    }

    const now = nowMs();
    const size = Math.max(8, num('nadetimer', 'size', 10));

    for (let i = 0; i < FX.nadeMarks.length; i += 1) {
      const m = FX.nadeMarks[i];
      const s = toScreen(g, m.pos);

      if (!s) {
        continue;
      }

      const elapsed = now - m.at;
      const smoke = /smoke/.test(m.key);
      const flash = /flash/.test(m.key);
      const total = m.until > m.at ? m.until - m.at : 0;
      const left = total > 0 ? Math.max(0, total - elapsed) / 1000 : 0;
      const color = smoke ? 'rgba(200,210,225,0.95)' : flash ? 'rgba(255,255,180,0.98)' : 'rgba(255,150,90,0.95)';

      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(s[0], s[1], smoke ? 10 : 7, 0, Math.PI * 2);
      ctx.stroke();

      if (smoke) {
        /* 真实半径 4.2 格，按当前视距折算成屏幕半径，直观看出覆盖范围 */
        const d = Math.max(1, Math.hypot(m.pos[0] - g.player.pos[0], m.pos[2] - g.player.pos[2]));
        const r = Math.min(120, (4.2 / d) * window.innerHeight * 0.55);

        ctx.globalAlpha = 0.18;
        ctx.fillStyle = 'rgba(210,215,230,0.9)';
        ctx.beginPath();
        ctx.arc(s[0], s[1], r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      const label = smoke ? (left.toFixed(0) + 's') : flash ? ('致盲 ' + Math.min(3.8, left).toFixed(1) + 's') : '落地';

      text(ctx, label, s[0], s[1] - 16, size, 0.95, 'center', color);
    }
  }

  function drawDeathCam(ctx, g) {
    if (!flag('deathcam', 'enabled', true)) {
      return;
    }

    const st = stOf('combatfx');

    if (!st.dead) {
      return;
    }

    const hit = FX.lastHitBy;

    if (!hit || nowMs() - hit.at > 6000) {
      return;
    }

    const p = g.player;
    const w = window.innerWidth;
    const cx = w / 2;
    const cy = window.innerHeight * 0.36;
    const size = Math.max(10, num('deathcam', 'size', 13));

    let dist = 0;
    let bearing = 0;

    if (hit.pos && p && p.pos) {
      const dx = hit.pos[0] - p.pos[0];
      const dz = hit.pos[2] - p.pos[2];

      dist = Math.hypot(dx, dz);
      bearing = Math.atan2(-dx, -dz);
    }

    text(ctx, '被 ' + hit.name + ' 击杀', cx, cy, size * 1.2, 0.98, 'center', 'rgba(255,120,120,0.98)');

    if (dist > 0.5) {
      text(ctx, '距离 ' + dist.toFixed(0) + 'm · 伤害 ' + hit.dmg, cx, cy + size * 1.5, size * 0.85, 0.9, 'center',
        'rgba(235,225,225,0.92)');
    }

    /* 方向：相对于你死亡瞬间的朝向，画一个箭头 */
    if (hit.pos && p) {
      const rel = ((bearing - p.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      const r = size * 3.4;
      const ax = cx + Math.sin(rel) * r;
      const ay = cy + size * 3.6 + (1 - Math.cos(rel)) * r * 0.35;

      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = 'rgba(255,130,130,0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy + size * 3.6, r, -Math.PI / 2 + rel - 0.35, -Math.PI / 2 + rel + 0.35);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(cx + Math.sin(rel) * (r + 5), cy + size * 3.6 + (1 - Math.cos(rel)) * (r + 5) * 0.35);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawBomb(ctx, g) {
    if (!flag('bombtimer', 'enabled', true)) {
      return;
    }

    const st = stOf('combatfx');
    const b = st.bomb;

    if (!b) {
      return;
    }

    const sec = Math.max(0, b.left) / 1000;
    const mm = Math.floor(sec / 60);
    const ss = Math.floor(sec % 60);
    const clock = mm + ':' + (ss < 10 ? '0' : '') + ss;
    const w = window.innerWidth;

    const _bt = Math.max(0.5, Math.min(2.5, num('bombtimer', 'size', 1)));
    text(ctx, clock, w / 2, 30 * _bt, Math.round(22 * _bt), 1, 'center',
      sec <= 10 ? 'rgba(255,80,80,0.99)' : 'rgba(255,255,255,0.95)');

    const stageCn = STAGE_CN[String(b.s || '').toLowerCase()] || String(b.s || '');
    const label = [b.map || '', stageCn].filter(Boolean).join(' · ');

    if (label) {
      text(ctx, label, w / 2, 52 * _bt, Math.round(11 * _bt), 0.85, 'center', 'rgba(200,215,255,0.9)');
    }

    /* 买枪阶段提示：还剩几秒可以买，过了这段时间出门就是空手 */
    if (flag('bombtimer', 'buyhint', true) && String(b.s || '').toLowerCase() === 'buy') {
      const left = Math.max(0, Math.ceil(b.left / 1000));

      text(ctx, '购买阶段 · 剩 ' + left + 's', w / 2, 84, 12, 0.95, 'center', 'rgba(140,230,150,0.98)');
    }

    const sites = b.sites;

    if (sites && g.player && g.player.pos) {
      let best = null;

      for (const key in sites) {
        const s = sites[key];

        if (!s || !Array.isArray(s.pos)) {
          continue;
        }

        const d = Math.hypot(s.pos[0] - g.player.pos[0], s.pos[2] - g.player.pos[2]);

        if (!best || d < best.d) {
          best = { d, key, s };
        }
      }

      if (best) {
        text(ctx, '最近包点 ' + (best.s.cn || best.key) + ' ' + best.d.toFixed(0) + 'm',
          w / 2, 68, 10, 0.8, 'center', 'rgba(170,210,255,0.9)');
      }
    }
  }

  function drawNet(ctx, g) {
    if (!flag('serverscope', 'hud', true)) {
      return;
    }

    const api = window.__erosclientNet;

    if (!api || typeof api.hud !== 'function') {
      return;
    }

    const hud = api.hud();

    if (!hud || (!hud.inMatch && hud.chan === 'idle')) {
      return;
    }

    const w = window.innerWidth;
    const h = window.innerHeight;
    const size = Math.max(9, num('serverscope', 'size', 11));
    const px = clamp(num('serverscope', 'x', 2), 0, 96) * w / 100;
    const py = clamp(num('serverscope', 'y', 30), 0, 96) * h / 100;

    const head = 'SRV ' + hud.chan + ' · ' + hud.mode + (hud.srv ? ' · 权威' : '')
      + (hud.wire === 'enc' ? ' · wire' : (hud.wire === 'no' ? '' : ' · ' + hud.wire));
    const l2 = '↑' + hud.out + '/s  ↓' + hud.in + '/s  RTT ' + (hud.rtt === null || hud.rtt === undefined ? '--' : hud.rtt + 'ms');
    const l3 = 'seed ' + (hud.seed === null || hud.seed === undefined ? '--' : hud.seed)
      + '  发#' + (hud.shotN === null || hud.shotN === undefined ? '--' : hud.shotN)
      + '  跳号 ' + hud.gaps;
    const l4 = '对账 shp ' + hud.corrDetail.shp + ' · sb ' + hud.corrDetail.sb
      + ' · dead ' + hud.corrDetail.sdead + ' · fog ' + hud.corrDetail.fog;

    const lines = [head, l2, l3, l4];
    const cm = hud.claims;

    if (cm && (cm.s || cm.h || cm.f || cm.bz)) {
      let l5 = '上行 s' + cm.s + ' h' + cm.h + ' f' + cm.f + ' bz' + cm.bz;

      if (cm.hp) {
        l5 += ' · 自称hp ' + cm.hp;
      }

      if (cm.hMax) {
        l5 += ' · dmg峰 ' + cm.hMax;
      }

      if (cm.held) {
        l5 += ' · ' + cm.held;
      }

      lines.push(l5);
    }

    let probeLine = '';

    if (hud.probe) {
      const v = hud.probe.verdict || (hud.probe.armed ? 'armed' : '待发');
      const dir = hud.probe.dir === 'down' ? '↓' : '↑';

      probeLine = '探针 ' + hud.probe.preset + (hud.probe.type ? '(' + dir + hud.probe.type + ')' : '') + ' → ' + v;
      lines.push(probeLine);
    }

    if (hud.p2p && (hud.p2p.hurt || hud.inRewritten)) {
      lines.push('下行 hurt ' + hud.p2p.hurt + ' 共 ' + Math.round(hud.p2p.dmg)
        + ' 点 · give ' + hud.p2p.give
        + (hud.inRewritten ? ' · 已改 ↓' + hud.inRewritten : ''));
    }

    let longest = 0;

    for (const s of lines) {
      longest = Math.max(longest, s.length);
    }

    const pad = 7;
    const lh = size * 1.45;
    const boxW = longest * size * 0.56 + pad * 2;
    const boxH = lines.length * lh + pad * 2;

    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = 'rgba(8,10,16,0.62)';
    ctx.strokeStyle = 'rgba(120,170,255,0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();

    if (ctx.roundRect) {
      ctx.roundRect(px, py, boxW, boxH, 6);
    } else {
      ctx.rect(px, py, boxW, boxH);
    }

    ctx.fill();
    ctx.stroke();
    ctx.restore();

    const verdictColor = (verdict) => {
      if (verdict === 'accepted') return 'rgba(140,235,170,0.98)';
      if (verdict === 'rejected') return 'rgba(255,120,120,0.98)';
      if (verdict === 'corrected') return 'rgba(255,205,110,0.98)';
      return 'rgba(170,200,240,0.92)';
    };

    for (let i = 0; i < lines.length; i += 1) {
      const y = py + pad + lh * (i + 0.5);
      const color = i === 0
        ? 'rgba(150,205,255,0.98)'
        : (i === 4 ? verdictColor(hud.probe && hud.probe.verdict) : 'rgba(215,228,245,0.94)');

      text(ctx, lines[i], px + pad, y, size, i === 0 ? 1 : 0.92, 'left', color);
    }

    void g;
  }

  function drawAll(ctx, g) {
    if (!inWorld(g) || !g.player) {
      return;
    }

    drawNade(ctx, g);
    drawNadeTimer(ctx, g);
    drawPenetration(ctx, g);
    drawDeathCam(ctx, g);
    drawViewCone(ctx, g);
    drawImpact(ctx, g);
    drawTeam(ctx, g);
    drawTracers(ctx, g);
    drawScope(ctx, g);
    drawHits(ctx, g);
    drawFeed(ctx, g);
    drawAmmo(ctx, g);
    drawNet(ctx, g);
    drawEcon(ctx, g);
    drawBomb(ctx, g);
  }

  /* ───────────────────────────────────────────────── 注册 */

  const STEPS = [
    ['combatfx', stepFx],
    ['econassist', stepEcon],
    ['predictimpact', stepPredict],
    ['tactics', stepTactics]
  ];

  const guard = (fn) => (g, dt) => {
    try {
      fn(g, dt);
    } catch (_) {}
  };

  let added = 0;

  for (let i = 0; i < STEPS.length; i += 1) {
    if (window.__erosclientRegisterStep(STEPS[i][0], guard(STEPS[i][1]))) {
      added += 1;
    }
  }

  try {
    if (window.__erosclientDeep && typeof window.__erosclientDeep.onDraw === 'function') {
      window.__erosclientDeep.onDraw(drawAll);
    }
  } catch (_) {}

  window.__erosclientFX = {
    version: '1.2',
    registered: added,
    hits: FX.hits,
    tracers: FX.tracers,
    feed: FX.feed,
    lastHit: () => (FX.hits.length ? FX.hits[FX.hits.length - 1] : null),
    stats: () => ({
      shots: FX.shots,
      landed: FX.landed,
      kills: FX.kills,
      heads: FX.hits.filter((h) => h.hs).length,
      acc: FX.shots > 0 ? FX.landed / FX.shots : 0
    })
  };

  /* ───────────────────────────────────────────────── 引擎功能接口汇总
   *
   * 深入游戏源码（mods/xzguns 运行时）后，把散落在 self.XZ 上的枪械/弹道接口
   * 统一收纳成一个稳定入口，所有字段都做能力探测，引擎换代也不抛错：
   *
   *   XZ.gun(item)      → 枪械定义（dmg/rate/cap/spread/recoil/pen/range/head…）
   *   XZ.cap(item)      → 真实弹匣容量（含扩容弹匣 attMul 'cap'）
   *   XZ.rounds(item)   → 当前弹匣余弹，XZ.setRounds(item,n) 可写
   *   XZ.spreadNow(p,i,ads) → 此刻实时散布（含移动/跳跃/开镜/bloom）
   *   XZ.recoilOf(item,ads) → 后坐力，XZ.rangeOf → 有效射程
   *   XZ.zoomOf / scopeOf   → 瞄具倍率 / 是否狙击镜
   *   XZ.quiet / laser      → 消音 / 激光
   *   XZ.attIn(item,slot)   → 某槽位配件；XZ.attMul(item,fx) → 配件系数
   *   XZ.lastShot           → 最近一次射击 { at,o,ds,sp,y,pi,am,n }
   *   XZ.aimAmount(entity)  → 该实体开镜程度 0~1（ScopeAlert / 瞄我判定）
   */
  try {
    window.__erosclientGameAPI = function () {
      const api = XZ();
      const g = window.game || null;
      const p = g && g.player;
      const out = { ready: false, caps: {}, gun: null, shot: null, scene: null };

      if (!api) {
        return out;
      }

      const capKeys = ['gun', 'isGun', 'isAmmo', 'cap', 'rounds', 'setRounds', 'spreadOf',
        'spreadNow', 'recoilOf', 'rangeOf', 'zoomOf', 'scopeOf', 'attMul', 'attIn', 'slotsOf',
        'optic', 'quiet', 'laser', 'adsTime', 'slowOf', 'heatAt', 'bloomOf', 'aimAmount', 'key'];
      for (const k of capKeys) {
        out.caps[k] = typeof api[k] === 'function';
      }

      out.ready = !!(g && p);

      try {
        if (p && p.inv) {
          const item = p.inv.held || p.inv.slots[p.inv.sel];

          if (item && api.isGun && api.isGun(item)) {
            out.gun = {
              key: api.key ? api.key(item) : null,
              rounds: api.rounds ? api.rounds(item) : null,
              cap: api.cap ? api.cap(item) : null,
              spread: api.spreadNow ? api.spreadNow(p, item, false) : null,
              recoil: api.recoilOf ? api.recoilOf(item, false) : null,
              range: api.rangeOf ? api.rangeOf(item) : null,
              zoom: api.zoomOf ? api.zoomOf(item) : null,
              scope: api.scopeOf ? api.scopeOf(item) : null,
              quiet: api.quiet ? api.quiet(item) : null,
              laser: api.laser ? api.laser(item) : null,
              adsTime: api.adsTime ? api.adsTime(item) : null,
              slots: api.slotsOf ? api.slotsOf(item) : null
            };
          }
        }
      } catch (_) {}

      try {
        if (api.lastShot) {
          out.shot = api.lastShot;
        }
      } catch (_) {}

      try {
        out.scene = {
          tick: g && g.tickCount,
          entities: g && Array.isArray(g.entities) ? g.entities.length : 0,
          authority: g && g.match ? (g.match.srv ? 'server' : 'local') : 'unknown',
          mode: g && g.mode,
          net: !!(g && g.net)
        };
      } catch (_) {}

      return out;
    };
  } catch (_) {}
})();

;try{window.__SX_SEGS.push('ext/combat.js')}catch(_){}
