;window.__SXSEG='ext/plus-aura.js';

/* 本文件由以下单元合并而成（构建顺序即下列顺序，与 1.9.28 前的分段构建完全一致）：
 *   - extension/solstice-plus.js
 *   - extension/solstice-aura.js
 *
 * 合并只为减少文件数；各单元仍是独立 IIFE，互不共享变量作用域。
 */

/* ===== extension/solstice-plus.js ===== */
/*
 * Solstice Plus — PotatoEpic 客户端功能扩展层
 * version 1.5
 *
 * 设计约束：
 *   1. 零侵入。不修改 solstice-game.js / solstice-extra.js 一个字符，全部通过
 *      window.__solsticeRegisterStep + window.__solsticeExtra 挂载。
 *   2. 引擎契约全部按线上 v20261125-214612-97e9 实测签名写：
 *        Game.prototype.attack(entity)              直接结算，内部无距离校验
 *        Game.prototype.reach()                     方块交互距离
 *        Game.prototype.rayEntity(eye,dir,maxDist)  实体选靶射线
 *        Game.prototype.breakBlock(x,y,z,flag)
 *        World.prototype.getBlock(x,y,z) -> blockId
 *        Inventory { slots[41], sel, held }   slots[40] = 副手
 *        Player { pos[x,y,z], vel[3], yaw, pitch, onGround, health, food,
 *                 saturation, exhaustion, deathTime, inv, stepHeight, sprinting }
 *   3. 每一个功能对应一个 stepXxx(g)，由主循环逐项 try/catch 调用，
 *      单个功能抛出异常不会影响其它功能。
 */
(() => {
  'use strict';

  if (window.__solsticePlus) {
    return;
  }

  // 只在游戏 iframe 里挂载；父页由 modules/ 那一层负责
  if (window === window.top && !/bilibilitoy\.com$/.test(location.hostname)) {
    return;
  }

  window.__solsticePlus = '1.5';

  // ---------------------------------------------------------------------------
  // 客户端指纹：分辨率/版本一变就记录，方便判断功能是否跑在新版引擎上
  // ---------------------------------------------------------------------------

  const CLIENT = {
    ver: String(window.POTATO_VER || ''),
    mod: Number((window.PotatoMod || {}).version || 0),
    href: String(location.href || ''),
    scans: 0
  };

  window.__solsticeClient = CLIENT;

  function probeClient() {
    const v = String(window.POTATO_VER || '');

    if (v && v !== CLIENT.ver) {
      CLIENT.ver = v;
      CLIENT.href = String(location.href || '');
      CLIENT.scans += 1;
    }

    CLIENT.mod = Number((window.PotatoMod || {}).version || 0);
  }

  // ---------------------------------------------------------------------------
  // 配置通道：solstice-plus
  //   UI 侧 modules/Plus/PlusPack.js 每 200ms 下发一次 config 包，
  //   这里直接收，不依赖 solstice-game.js 的 store 实现细节。
  // ---------------------------------------------------------------------------

  const CFG = Object.create(null);

  window.addEventListener('message', (event) => {
    const d = event.data;

    if (!d || d.channel !== 'solstice-plus' || d.type !== 'config' || !d.module) {
      return;
    }

    CFG[d.module] = d;
  });

  // ---------------------------------------------------------------------------
  // 全局表引用
  // ---------------------------------------------------------------------------

  const itemsTable = () => (typeof ITEMS !== 'undefined' && ITEMS ? ITEMS : null);
  const blocksTable = () => (typeof BLOCKS !== 'undefined' && BLOCKS ? BLOCKS : null);

  function stackKey(st) {
    if (!st) {
      return '';
    }

    const T = itemsTable();
    const it = T && T[st.id];

    return String((it && (it.key || it.cn)) || '').toLowerCase();
  }

  function findSlot(p, names, exact) {
    const inv = p && p.inv;

    if (!inv || !Array.isArray(inv.slots)) {
      return -1;
    }

    for (let i = 0; i < inv.slots.length; i += 1) {
      const st = inv.slots[i];

      if (!st) {
        continue;
      }

      const k = stackKey(st);

      if (!k) {
        continue;
      }

      for (let n = 0; n < names.length; n += 1) {
        if (exact ? k === names[n] : k.indexOf(names[n]) >= 0) {
          return i;
        }
      }
    }

    return -1;
  }

  function swapSlot(p, from, to) {
    const inv = p && p.inv;

    if (!inv || !Array.isArray(inv.slots) || from < 0 || to < 0 || from === to) {
      return false;
    }

    if (!inv.slots[from] && !inv.slots[to]) {
      return false;
    }

    const a = inv.slots[from];
    inv.slots[to] = a;
    inv.slots[from] = null;

    return true;
  }

  function heldItem(g) {
    const p = g && g.player;
    const inv = p && p.inv;
    const st = inv && inv.held;

    if (!st) {
      return null;
    }

    const T = itemsTable();

    return (T && T[st.id]) || null;
  }

  function blockAt(g, x, y, z) {
    const w = g && g.world;

    if (!w || typeof w.getBlock !== 'function') {
      return null;
    }

    const id = w.getBlock(Math.floor(x), Math.floor(y), Math.floor(z));
    const B = blocksTable();

    return { id, def: B ? B[id] : null };
  }

  function solidAt(g, x, y, z) {
    const b = blockAt(g, x, y, z);

    if (!b || !b.id) {
      return false;
    }

    return b.def ? Boolean(b.def.solid) : true;
  }

  function px(p) {
    return p && Array.isArray(p.pos) ? p.pos : null;
  }

  function velOf(p) {
    return p && Array.isArray(p.vel) ? p.vel : null;
  }

  function yawOf(p) {
    return Number(p && p.yaw) || 0;
  }

  function forward(p) {
    const yaw = yawOf(p);

    return { x: -Math.sin(yaw), z: -Math.cos(yaw) };
  }

  // ---------------------------------------------------------------------------
  // 引擎补丁（一次性，幂等）
  // ---------------------------------------------------------------------------

  const patched = Object.create(null);

  function patchProto(g, name, build) {
    if (!g || patched[name]) {
      return;
    }

    let proto = Object.getPrototypeOf(g);

    while (proto && proto !== Object.prototype) {
      const d = Object.getOwnPropertyDescriptor(proto, name);

      if (d && typeof d.value === 'function') {
        const base = d.value;

        try {
          proto[name] = build(base);
          patched[name] = true;
        } catch {

        }

        return;
      }

      proto = Object.getPrototypeOf(proto);
    }
  }

  // ---------------------------------------------------------------------------
  // HUD 文本层（Visual 系列共用）
  // ---------------------------------------------------------------------------

  let hud = null;
  let hudLines = [];

  function ensureHud() {
    if (hud && hud.isConnected) {
      return hud;
    }

    if (!document.body) {
      return null;
    }

    hud = document.createElement('div');
    hud.id = 'solstice-plus-hud';
    hud.style.cssText = [
      'position:fixed',
      'right:10px',
      'top:64px',
      'z-index:2147483001',
      'pointer-events:none',
      'font:11px/1.5 ui-monospace,Consolas,monospace',
      'color:#cfe9ff',
      'text-shadow:0 0 3px #000,0 1px 2px #000',
      'white-space:pre',
      'max-width:46vw'
    ].join(';');
    document.body.appendChild(hud);

    return hud;
  }

  function flushHud() {
    const el = ensureHud();

    if (!el) {
      return;
    }

    el.textContent = hudLines.join('\n');
    el.style.display = hudLines.length ? 'block' : 'none';
  }

  // ---------------------------------------------------------------------------
  // 主安装
  // ---------------------------------------------------------------------------

  function install(X) {
    if (X.__plusBound) {
      return;
    }

    X.__plusBound = true;

    const on = (id) => {
      const c = CFG[id];

      return Boolean(c && c.enabled);
    };

    const num = (id, key, fb) => {
      const c = CFG[id];
      const v = c ? c[key] : undefined;

      return typeof v === 'number' ? v : fb;
    };

    const flag = (id, key, fb) => {
      const c = CFG[id];
      const v = c ? c[key] : undefined;

      return typeof v === 'boolean' ? v : fb;
    };

    const reg = window.__solsticeRegisterStep;

    // 每个 step 自带一层 catch，主循环那层 catch 只做兜底
    const guard = (fn) => function (g, dt) {
      try {
        return fn(g, dt);
      } catch {
        return undefined;
      }
    };

    const add = (id, fn) => {
      try {
        reg(id, guard(fn));
      } catch {

      }
    };

    // =========================================================================
    // Combat
    // =========================================================================

    // 1. AutoTotem —— 血量低于阈值自动把不死图腾换到副手/主手
    add('autototem', (g) => {
      if (!on('autototem')) {
        return;
      }

      const p = g && g.player;

      if (!p || typeof p.health !== 'number') {
        return;
      }

      const thr = num('autototem', 'health', 10);

      if (p.health > thr) {
        return;
      }

      const idx = findSlot(p, ['totem']);

      if (idx < 0) {
        return;
      }

      const slot = num('autototem', 'slot', 0);
      const dst = slot === 0 ? 40 : (p.inv && p.inv.sel) || 0;

      if (idx === dst) {
        return;
      }

      swapSlot(p, idx, dst);
    });

    // 2. AutoGapple —— 低血自动吃金苹果
    add('autogapple', (g) => {
      if (!on('autogapple')) {
        return;
      }

      const p = g && g.player;

      if (!p || typeof p.health !== 'number') {
        return;
      }

      const thr = num('autogapple', 'health', 14);

      if (p.health > thr) {
        return;
      }

      const idx = findSlot(p, ['golden_apple', 'apple']);

      if (idx < 0) {
        return;
      }

      if (!swapSlot(p, idx, p.inv.sel)) {
        return;
      }

      if ('useCd' in g) {
        g.useCd = 0;
      }
    });

    // 3. AutoPearl —— 低血/被追自动甩末影珍珠
    add('autopeal', (g) => {
      if (!on('autopeal')) {
        return;
      }

      const p = g && g.player;

      if (!p || typeof p.health !== 'number') {
        return;
      }

      if (p.health > num('autopeal', 'health', 8)) {
        return;
      }

      const idx = findSlot(p, ['ender_pearl', 'pearl']);

      if (idx < 0) {
        return;
      }

      if (!swapSlot(p, idx, p.inv.sel)) {
        return;
      }

      if ('useCd' in g) {
        g.useCd = 0;
      }
    });

    // 4. Reach —— 拉长方块交互距离，可选同时拉长实体选靶射线
    add('reach', (g) => {
      if (!on('reach')) {
        return;
      }

      patchProto(g, 'reach', (base) => function reachPatched() {
        const v = base.apply(this, arguments);

        if (!on('reach')) {
          return v;
        }

        return v + num('reach', 'interactAdd', num('reach', 'add', 1));
      });

      if (flag('reach', 'entities', true)) {
        patchProto(g, 'rayEntity', (base) => function rayEntityPatched(eye, dir, maxDist) {
          let m = maxDist;

          if (on('reach')) {
            m = Math.max(Number(m) || 3, 3 + num('reach', 'interactAdd', num('reach', 'add', 1)));
          }

          return base.call(this, eye, dir, m);
        });
      }
    });

    // 5. CritAura —— 落地即起跳，让每次挥击都吃跳跃暴击判定
    add('critaura', (g) => {
      if (!on('critaura')) {
        return;
      }

      const p = g && g.player;
      const v = velOf(p);

      if (!p || !v) {
        return;
      }

      if (!p.onGround) {
        return;
      }

      v[1] = num('critaura', 'jump', 0.42);
    });

    // 6. NoAttackCooldown —— 攻击冷却归零，抬 CPS 上限
    add('noattackcooldown', (g) => {
      if (!on('noattackcooldown') || !('attackCd' in g)) {
        return;
      }

      g.attackCd = Math.min(Number(g.attackCd) || 0, num('noattackcooldown', 'floor', 0));
    });

    // 7. AutoSword —— 挥击前自动切到背包里伤害最高的武器
    add('autosword', (g) => {
      if (!on('autosword')) {
        return;
      }

      const p = g && g.player;
      const inv = p && p.inv;

      if (!inv || !Array.isArray(inv.slots)) {
        return;
      }

      const T = itemsTable();

      if (!T) {
        return;
      }

      let best = -1;
      let bestDmg = 0;

      for (let i = 0; i < 36; i += 1) {
        const st = inv.slots[i];

        if (!st) {
          continue;
        }

        const it = T[st.id];
        const dmg = it && typeof it.attack === 'number' ? it.attack : 0;

        if (dmg > bestDmg) {
          bestDmg = dmg;
          best = i;
        }
      }

      if (best < 0 || best === inv.sel || bestDmg <= 1) {
        return;
      }

      if (flag('autosword', 'all', true)) {
        const cur = inv.held;
        const curDef = cur && T[cur.id];
        const curDmg = curDef && typeof curDef.attack === 'number' ? curDef.attack : 0;

        if (bestDmg <= curDmg) {
          return;
        }
      }

      swapSlot(p, best, inv.sel);
    });

    // 8. BreakBoost —— 挖掘速度倍率（breakSpeed 钩子）
    add('breakboost', (g) => {
      if (!on('breakboost')) {
        return;
      }

      const mul = num('breakboost', 'speed', 3);

      patchProto(g, 'breakSpeed', (base) => function breakSpeedPatched() {
        const v = base.apply(this, arguments);

        if (!on('breakboost')) {
          return v;
        }

        return v * mul;
      });
    });

    // =========================================================================
    // Movement
    // =========================================================================

    // 9. SafeWalk —— 走到平台边缘自动刹住
    add('safewalk', (g) => {
      if (!on('safewalk')) {
        return;
      }

      const p = g && g.player;
      const pos = px(p);
      const v = velOf(p);

      if (!p || !pos || !v || !p.onGround) {
        return;
      }

      const f = forward(p);
      const probe = num('safewalk', 'probe', 0.45);

      if (solidAt(g, pos[0] + f.x * probe, pos[1] - 1.2, pos[2] + f.z * probe)) {
        return;
      }

      v[0] = 0;
      v[2] = 0;
    });

    // 10. FastFall —— 下落加速
    add('fastfall', (g) => {
      if (!on('fastfall')) {
        return;
      }

      const p = g && g.player;
      const v = velOf(p);

      if (!p || !v || p.onGround) {
        return;
      }

      if (v[1] >= 0) {
        return;
      }

      v[1] -= num('fastfall', 'accel', 0.08);
    });

    // 11. AutoJump —— 前方有障碍自动起跳
    add('autojump', (g) => {
      if (!on('autojump')) {
        return;
      }

      const p = g && g.player;
      const pos = px(p);
      const v = velOf(p);

      if (!p || !pos || !v || !p.onGround) {
        return;
      }

      const f = forward(p);

      if (!solidAt(g, pos[0] + f.x * 0.7, pos[1] + 0.2, pos[2] + f.z * 0.7)) {
        return;
      }

      v[1] = num('autojump', 'height', 0.42);
    });

    // 12. StepUp —— 抬高台阶高度，一格半落差直接走上去
    add('stepup', (g) => {
      if (!on('stepup')) {
        return;
      }

      const p = g && g.player;

      if (!p) {
        return;
      }

      const h = num('stepup', 'height', 1.2);

      if (p.stepHeight !== h) {
        p.stepHeight = h;
      }
    });

    // 13. SprintJump —— 疾跑状态起跳，保留疾跑加成
    add('sprintjump', (g) => {
      if (!on('sprintjump')) {
        return;
      }

      const p = g && g.player;
      const v = velOf(p);

      if (!p || !v || !p.onGround) {
        return;
      }

      p.sprinting = true;

      if (v[1] >= 0) {
        v[1] = num('sprintjump', 'height', 0.42);
      }
    });

    // 14. AntiVoid —— 掉出世界自动往上拉
    add('antivoid', (g) => {
      if (!on('antivoid')) {
        return;
      }

      const p = g && g.player;
      const pos = px(p);
      const v = velOf(p);

      if (!pos || !v) {
        return;
      }

      const floor = num('antivoid', 'y', -60);

      if (pos[1] > floor) {
        return;
      }

      v[1] = num('antivoid', 'lift', 1.4);
    });

    // =========================================================================
    // Player
    // =========================================================================

    // 15. AutoEat —— 饥饿值低于阈值自动进食
    add('autoeat', (g) => {
      if (!on('autoeat')) {
        return;
      }

      const p = g && g.player;

      if (!p || typeof p.food !== 'number') {
        return;
      }

      if (p.food > num('autoeat', 'food', 14)) {
        return;
      }

      const idx = findSlot(p, [
        'golden_apple', 'apple', 'bread', 'cooked_beef', 'cooked_porkchop',
        'cooked_chicken', 'cooked_mutton', 'cooked_rabbit', 'baked_potato',
        'carrot', 'melon_slice', 'cookie', 'beef', 'porkchop', 'chicken',
        'mutton', 'rabbit', 'cod', 'salmon', 'potato', 'stew', 'cake'
      ]);

      if (idx < 0 || idx >= 36) {
        return;
      }

      if (!swapSlot(p, idx, p.inv.sel)) {
        return;
      }

      if ('useCd' in g) {
        g.useCd = 0;
      }
    });

    // 16. AutoRespawn —— 死亡后自动重生
    add('autorespawn', (g) => {
      if (!on('autorespawn')) {
        return;
      }

      const p = g && g.player;

      if (!p || !(p.deathTime > 0)) {
        return;
      }

      if (typeof g.respawn === 'function') {
        g.respawn();
        return;
      }

      if (typeof g.playerRespawn === 'function') {
        g.playerRespawn();
      }
    });

    // 17. NoHunger —— 冻结饥饿与消耗
    add('nohunger', (g) => {
      if (!on('nohunger')) {
        return;
      }

      const p = g && g.player;

      if (!p) {
        return;
      }

      if ('food' in p) {
        p.food = num('nohunger', 'food', 20);
      }

      if ('saturation' in p) {
        p.saturation = num('nohunger', 'saturation', 20);
      }

      if ('exhaustion' in p) {
        p.exhaustion = 0;
      }

      if ('foodTimer' in p) {
        p.foodTimer = 0;
      }
    });

    // 18. ArmorSwap —— 按护甲值自动穿最好的四件
    add('armorswap', (g) => {
      if (!on('armorswap')) {
        return;
      }

      const p = g && g.player;
      const inv = p && p.inv;

      if (!inv || !Array.isArray(inv.slots)) {
        return;
      }

      const T = itemsTable();

      if (!T) {
        return;
      }

      // 36..39 为护甲槽，按槽位规格逐件替换
      for (let slot = 36; slot <= 39; slot += 1) {
        const cur = inv.slots[slot];
        const curDef = cur && T[cur.id];
        const curArmor = curDef && typeof curDef.armor === 'number' ? curDef.armor : 0;

        let best = -1;
        let bestArmor = curArmor;

        for (let i = 0; i < 36; i += 1) {
          const st = inv.slots[i];

          if (!st) {
            continue;
          }

          const it = T[st.id];
          const armor = it && typeof it.armor === 'number' ? it.armor : 0;

          if (armor > bestArmor) {
            bestArmor = armor;
            best = i;
          }
        }

        if (best >= 0) {
          swapSlot(p, best, slot);
        }
      }
    });

    // 19. AutoTool —— 挖掘时自动换最合适的工具
    add('autotool', (g) => {
      if (!on('autotool')) {
        return;
      }

      const brk = g && g.breaking;

      if (!brk || !brk.pos) {
        return;
      }

      const p = g.player;
      const inv = p && p.inv;

      if (!inv || !Array.isArray(inv.slots)) {
        return;
      }

      const B = blocksTable();
      const T = itemsTable();

      if (!B || !T || !brk.id) {
        return;
      }

      const def = B[brk.id];
      const want = def && def.tool ? def.tool : null;

      if (!want) {
        return;
      }

      let best = -1;
      let bestTier = -1;

      for (let i = 0; i < 36; i += 1) {
        const st = inv.slots[i];

        if (!st) {
          continue;
        }

        const it = T[st.id];
        const t = it && it.tool;

        if (!t || t.type !== want) {
          continue;
        }

        const tier = typeof t.level === 'number' ? t.level : 0;

        if (tier > bestTier) {
          bestTier = tier;
          best = i;
        }
      }

      if (best >= 0 && best !== inv.sel) {
        swapSlot(p, best, inv.sel);
      }
    });

    // 20. FastPlace —— 放置冷却归零
    add('fastplace', (g) => {
      if (!on('fastplace')) {
        return;
      }

      if ('placeCd' in g) {
        g.placeCd = 0;
      }

      if ('useCd' in g && flag('fastplace', 'use', true)) {
        g.useCd = 0;
      }
    });

    // =========================================================================
    // Misc
    // =========================================================================

    // 21. Nuker —— 半径内方块逐一破坏
    add('nuker', (g) => {
      if (!on('nuker') || typeof g.breakBlock !== 'function') {
        return;
      }

      const p = g && g.player;
      const pos = px(p);

      if (!pos) {
        return;
      }

      const r = Math.max(1, Math.floor(num('nuker', 'range', 3)));
      const perTick = Math.max(1, Math.floor(num('nuker', 'perTick', 4)));
      const onlyOre = flag('nuker', 'ore', false);
      const B = blocksTable();

      let done = 0;

      for (let dx = -r; dx <= r && done < perTick; dx += 1) {
        for (let dy = -r; dy <= r && done < perTick; dy += 1) {
          for (let dz = -r; dz <= r && done < perTick; dz += 1) {
            const x = Math.floor(pos[0]) + dx;
            const y = Math.floor(pos[1]) + dy;
            const z = Math.floor(pos[2]) + dz;
            const b = blockAt(g, x, y, z);

            if (!b || !b.id) {
              continue;
            }

            if (onlyOre) {
              const key = String((b.def && b.def.key) || '');

              if (!/ore|diamond|gold|iron|emerald|ancient|quartz/i.test(key)) {
                continue;
              }
            } else if (b.def && b.def.hardness === -1) {
              continue;
            }

            try {
              g.breakBlock(x, y, z, false);
              done += 1;
            } catch {
              return;
            }
          }
        }
      }
    });

    // 22. Scaffold —— 脚下悬空自动垫方块
    add('scaffold', (g) => {
      if (!on('scaffold') || typeof g.placeAt !== 'function') {
        return;
      }

      const p = g && g.player;
      const pos = px(p);

      if (!p || !pos) {
        return;
      }

      if (solidAt(g, pos[0], pos[1] - 1.2, pos[2])) {
        return;
      }

      const idx = findSlot(p, ['dirt', 'cobblestone', 'stone', 'planks', 'wool', 'netherrack', 'end_stone', 'sand']);

      if (idx < 0) {
        return;
      }

      if (!swapSlot(p, idx, p.inv.sel)) {
        return;
      }

      const st = p.inv.held;
      const x = Math.floor(pos[0]);
      const y = Math.floor(pos[1] - 1);
      const z = Math.floor(pos[2]);

      try {
        g.placeAt(x, y, z, st.id, 0, st);
      } catch {
        try {
          g.placeAt(x, y, z, st.id);
        } catch {

        }
      }

      if ('placeCd' in g) {
        g.placeCd = 0;
      }
    });

    // 23. AutoFish —— 手持鱼竿自动循环收杆
    add('autofish', (g) => {
      if (!on('autofish')) {
        return;
      }

      const it = heldItem(g);

      if (!it || String(it.key || '').indexOf('fishing_rod') < 0) {
        return;
      }

      if ('useCd' in g) {
        g.useCd = Math.min(Number(g.useCd) || 0, 0);
      }

      if ('useClicked' in g) {
        g.useClicked = false;
      }
    });

    // 24. AutoLight —— 周围过暗自动插火把
    add('autolight', (g) => {
      if (!on('autolight') || typeof g.placeAt !== 'function') {
        return;
      }

      const p = g && g.player;
      const pos = px(p);

      if (!pos) {
        return;
      }

      const idx = findSlot(p, ['torch', 'lantern']);

      if (idx < 0) {
        return;
      }

      if (!swapSlot(p, idx, p.inv.sel)) {
        return;
      }

      const st = p.inv.held;
      const x = Math.floor(pos[0]);
      const z = Math.floor(pos[2]);
      const y = Math.floor(pos[1]);

      if (!solidAt(g, x, y - 1, z) || solidAt(g, x, y, z)) {
        return;
      }

      try {
        g.placeAt(x, y, z, st.id, 0, st);
      } catch {

      }
    });

    // 25. PortalTracker —— 记录并显示玩家走过的传送门坐标
    add('portaltracker', (g) => {
      if (!on('portaltracker')) {
        return;
      }

      const p = g && g.player;
      const pos = px(p);

      if (!pos) {
        return;
      }

      const b = blockAt(g, pos[0], pos[1], pos[2]);
      const key = String((b && b.def && b.def.key) || '');

      if (key.indexOf('portal') < 0 && key.indexOf('nether_portal') < 0) {
        return;
      }

      const sig = Math.floor(pos[0]) + ',' + Math.floor(pos[1]) + ',' + Math.floor(pos[2]);

      if (portalSeen[sig]) {
        return;
      }

      portalSeen[sig] = true;
      portalList.unshift('[传送门] ' + sig + '  dim=' + String(g.dim || g.worldMeta && g.worldMeta.dim || '?'));

      if (portalList.length > 6) {
        portalList.pop();
      }
    });

    // =========================================================================
    // Visual（全部为只读扫描 + 文本 HUD，不改渲染管线）
    // =========================================================================

    // 26. InfoHud —— 坐标/维度/血量/FPS
    add('infohud', (g) => {
      if (!on('infohud')) {
        return;
      }

      const p = g && g.player;
      const pos = px(p);

      if (!pos) {
        return;
      }

      const now = performance.now();
      const dt = now - fpsState.at;

      fpsState.frames += 1;
      fpsState.at = now;

      if (dt >= 500) {
        fpsState.value = Math.round((fpsState.frames * 1000) / Math.max(1, dt));
        fpsState.frames = 0;
      }

      const fps = fpsState.value;

      hudLines.push(
        'XYZ  ' + pos.map((n) => Math.round(n)).join(' / '),
        'DIM  ' + String(g.dim || '?') + '   FPS ' + fps,
        'HP   ' + (Math.round((Number(p.health) || 0) * 10) / 10) + ' / ' + (p.maxHealth || 20)
      );
    });

    // 27. CrosshairInfo —— 准星指向的方块/实体
    add('crosshairinfo', (g) => {
      if (!on('crosshairinfo')) {
        return;
      }

      const t = g && g.target;
      const te = g && g.targetEntity;

      if (te) {
        const nm = String((te.type || te.name || 'entity'));

        hudLines.push('准星  实体 ' + nm + (te.health !== undefined ? '  HP ' + Math.round(te.health) : ''));
        return;
      }

      if (t && t.pos) {
        const b = blockAt(g, t.pos[0], t.pos[1], t.pos[2]);
        const nm = String((b && b.def && (b.def.cn || b.def.key)) || 'block#' + (b && b.id));

        hudLines.push('准星  ' + nm + '  @' + t.pos.join(','));
      }
    });

    // 28. MobAlert —— 附近敌对生物提示
    add('mobalert', (g) => {
      if (!on('mobalert')) {
        return;
      }

      const p = g && g.player;
      const pos = px(p);
      const list = Array.isArray(g && g.entities) ? g.entities : null;

      if (!pos || !list) {
        return;
      }

      const range = num('mobalert', 'range', 18);
      const out = [];

      for (let i = 0; i < list.length && out.length < 5; i += 1) {
        const e = list[i];

        if (!e || e === p || e.dead || !Array.isArray(e.pos)) {
          continue;
        }

        if (typeof Player !== 'undefined' && e instanceof Player) {
          continue;
        }

        if (!e.type && !e.kind) {
          continue;
        }

        const d = Math.hypot(e.pos[0] - pos[0], e.pos[1] - pos[1], e.pos[2] - pos[2]);

        if (d > range) {
          continue;
        }

        out.push((e.type || 'mob') + ' ' + Math.round(d) + 'm');
      }

      if (out.length) {
        hudLines.push('[敌对] ' + out.join('  '));
      }
    });

    // 29. RaidAlert —— 袭击进行中提示
    add('raidalert', (g) => {
      if (!on('raidalert')) {
        return;
      }

      const raids = g && (g.raids || g.raidBars);

      if (!raids) {
        return;
      }

      let n = 0;

      try {
        n = typeof raids.size === 'number' ? raids.size : Object.keys(raids).length;
      } catch {
        n = 0;
      }

      if (n > 0) {
        hudLines.push('[袭击] 进行中 x' + n);
      }
    });

    // 30. DragonStatus —— 末影龙状态
    add('dragonstatus', (g) => {
      if (!on('dragonstatus')) {
        return;
      }

      const dr = g && (g.dragon || g.enderDragon);
      const list = Array.isArray(g && g.entities) ? g.entities : null;
      const d = dr || (list ? list.find((e) => e && String(e.type || '').indexOf('dragon') >= 0) : null);

      if (!d) {
        return;
      }

      hudLines.push('[末影龙] HP ' + Math.round(Number(d.health) || 0) + (d.deathTime > 0 ? ' 已死亡' : ' 存活'));
    });

    // 31. SpawnerESP —— 附近刷怪笼坐标
    add('spawneresp', (g) => {
      if (!on('spawneresp')) {
        return;
      }

      const p = g && g.player;
      const pos = px(p);
      const be = g && g.world && g.world.blockEntities;

      if (!pos || !be) {
        return;
      }

      const range = num('spawneresp', 'range', 32);
      const out = [];

      try {
        be.forEach((ent, key) => {
          if (out.length >= 4) {
            return;
          }

          const kind = String((ent && (ent.type || ent.kind || ent.id)) || key || '');

          if (kind.indexOf('spawner') < 0) {
            return;
          }

          if (ent && Array.isArray(ent.pos)) {
            const d = Math.hypot(ent.pos[0] - pos[0], ent.pos[1] - pos[1], ent.pos[2] - pos[2]);

            if (d <= range) {
              out.push('刷怪笼 ' + Math.round(d) + 'm @' + ent.pos.map((n) => Math.round(n)).join(','));
            }
          }
        });
      } catch {

      }

      for (let i = 0; i < out.length; i += 1) {
        hudLines.push(out[i]);
      }
    });

    // -------------------------------------------------------------------------
    // HUD 汇总：所有 Visual step 往 hudLines 里 push，这里统一落盘一次
    // -------------------------------------------------------------------------

    add('plus-hud', () => {
      probeClient();

      if (hudLines.length) {
        flushHud();
      } else if (hud && hud.isConnected) {
        hud.style.display = 'none';
      }

      // 顺序保证：采集步在本步之前，这里清空给下一帧用
      hudLines = [];
    });

    window.__solsticePlusReady = true;
  }

  const portalSeen = Object.create(null);
  const portalList = [];

  const fpsState = { at: typeof performance !== 'undefined' ? performance.now() : 0, frames: 0, value: 0 };

  let waitCount = 0;

  function boot() {
    const X = window.__solsticeExtra;
    const reg = window.__solsticeRegisterStep;

    if (X && typeof reg === 'function') {
      install(X);
      return;
    }

    waitCount += 1;

    if (waitCount > 1200) {
      return;
    }

    setTimeout(boot, 100);
  }

  boot();
})();

/* ===== extension/solstice-aura.js ===== */
/**
 * Solstice 1.9.4 · Aura / 战斗模块联机实现（MAIN world）
 *
 * 为什么要单独一层：
 *   1.9.3 及之前的 combat 出口只有 Game.prototype.attack()（见 solstice-game.js 的
 *   punchAlongRay / attackEntity）。那是单机路径：本地扣血、本地击退、本地广播，
 *   服务端一帧都收不到。联机里 g.net 存在时，实体 hurt 已被替换成 () => !1
 *   （js__net.js spawn()：s.hurt = () => !1），所以本地打出去连自己都看不见伤害，
 *   表现就是"aura 开了没反应"。
 *
 * 引擎真正的联机出口只有一条，在 js__net.js 的 netInteraction 里：
 *
 *     if ('player' === u) return !1;                     // 客户端本地不发
 *     if (!this.mouseBtn[0] && !this.mouseClicked0) { swing(); return; }
 *     else if (this.targetEntity) {
 *         this.mouseClicked0 && this.attackCd <= 0 && null != s.netId && !i
 *           && (n.send({ t: 'attack', id: s.netId }),
 *               n.send({ t: 'swing' }),
 *               t.swing(),
 *               t.attackT = 0,
 *               this.attackCd = 4);
 *     }
 *
 *   即：必须 targetEntity 有 netId、mouseClicked0 为真、attackCd <= 0。
 *   伤害结算在服务端，客户端只负责"选谁、什么时候、朝哪"。
 *
 * 本模块因此分成三层：
 *   [选]  pick()     —— 目标池复用 __solsticeExtra.players(g)（含 aliveEntity /
 *                       isAttackable / blockedByAntiBot），再叠范围、视线、视野、排序。
 *   [转]  aim()      —— 用 __solsticeExtra.aimTowards 把 yaw/pitch 压到目标头/躯干，
 *                       服务端按 move 包里的位姿校验朝向，所以必须真的转。
 *   [打]  strike()   —— 三路出口，按上下文自动选：
 *                       P1 联机服务器：net.send({t:'attack',id}) + {t:'swing'} + swing()
 *                       P2 P2P 主机：  target.hurt(dmg, {type:'player', attacker, player, kb})
 *                       P3 单机：      g.attack(target)
 *
 * 联机额外闸门（全部有默认值，UI 没声明也能跑）：
 *   netRange   服务端距离，默认 3.0（js__anticheat.js 近战上限 3 + 体积）
 *   netCps     发包频率，默认 6（引擎 attackCd=4 → 5 CPS 是原生节奏）
 *   charge     满蓄力出手，默认 true（attackStrength 满值才不会吃伤害折扣）
 *   swing      发 swing 包，默认 true（不发的话服务端没有挥击上下文）
 *   lockTime   锁人时长 ms，默认 0（0 = 每帧重选）
 *
 * 反作弊约束（js__anticheat.js 每 5s 扫描）：
 *   - 不往 player / game 上写任何自有 creative / breakSpeed 属性；
 *   - 不写 /^__sw/ 前缀的属性名；
 *   - 不创建 .sw-root / .sw-panel 节点；
 *   - 本模块不包装任何引擎原型函数，纯调用，无需 maskFn；
 *   - 每个 step 独立 try/catch，异常只死自己。
 */
(() => {
  'use strict';

  const E = window.__solsticeExtra;

  if (!E || typeof window.__solsticeRegisterStep !== 'function') {
    return;
  }

  if (window.__solsticeAuraNet) {
    return;
  }

  window.__solsticeAuraNet = '1.9.4';

  const store = E.store || (E.store = {});
  const S = E.S;
  const on = E.on;
  const num = E.num;
  const flag = E.flag;
  const dist = E.dist;
  const eyeOf = E.eyeOf;
  const players = E.players;
  const isAlly = E.isAlly;
  const aliveEntity = E.aliveEntity;
  const viewDir = E.viewDir;
  const aimTowards = E.aimTowards;
  const clearLine = E.clearLine;
  const inWorld = E.inWorld;

  const now = () => {
    try {
      const t = typeof performance !== 'undefined' && performance.now ? performance.now() : NaN;

      return isFinite(t) ? t : Date.now();
    } catch {
      return Date.now();
    }
  };

  const clampN = (v, a, b) => (v < a ? a : v > b ? b : v);
  const numOr = (v, d) => {
    const n = Number(v);

    return isFinite(n) ? n : d;
  };
  const stOf = (k) => store[k] || (store[k] = {});
  const DEG = Math.PI / 180;

  // ───────────────────────────────────────────────────────────── 上下文

  /**
   * 当前是否真的连着服务器。
   * NetClient 的连通状态只体现在两处（js__net.js）：
   *   send(t){ 1===this.ws.readyState && this.ws.send(JSON.stringify(t)) }
   *   close()/fail(){ this.closed = !0 }
   * 所以看 ws.readyState === 1（WebSocket.OPEN）和 closed 就够了，没有 open 字段。
   */
  function netOf(g) {
    const n = g && g.net;

    if (!n || typeof n.send !== 'function') {
      return null;
    }

    if (n.closed === true) {
      return null;
    }

    const ws = n.ws;

    if (ws && ws.readyState !== 1) {
      return null;
    }

    return n;
  }

  /** 目标在协议里的实体 id，拿不到就是不能走服务器路径 */
  function netIdOf(e) {
    if (!e) {
      return null;
    }

    if (typeof e.netId === 'number') {
      return e.netId;
    }

    if (typeof e.netId === 'string' && e.netId) {
      return e.netId;
    }

    if (typeof e.id === 'number' && e.remote) {
      return e.id;
    }

    return null;
  }

  function self(g) {
    const p = g && g.player;

    if (!p || !p.pos || p.dead || p.deathTime > 0) {
      return null;
    }

    return p;
  }

  function hpOf(e) {
    if (!e) {
      return 0;
    }

    if (typeof e.health === 'number') {
      return e.health;
    }

    if (typeof e.hp === 'number') {
      return e.hp;
    }

    return 0;
  }

  /** 目标躯干中心，比 pos 高半个身位，服务端距离校验用的就是这一带 */
  function torsoOf(e) {
    const h = numOr(e.h, 1.8);

    return [e.pos[0], e.pos[1] + h * 0.5, e.pos[2]];
  }

  /** 部位编号 → 名字：0 躯干 1 头 2 脚 */
  function partName(v) {
    const n = Number(v) | 0;

    return n === 1 ? 'head' : n === 2 ? 'feet' : 'body';
  }

  /** 瞄准点：head=头，body=躯干 */

  function aimPointOf(e, part, leadMs) {
    const h = numOr(e.h, 1.8);
    const pt = part === 'head'
      ? [e.pos[0], e.pos[1] + h * 0.9, e.pos[2]]
      : (part === 'feet'
        ? [e.pos[0], e.pos[1] + h * 0.15, e.pos[2]]
        : [e.pos[0], e.pos[1] + h * 0.62, e.pos[2]]);

    /* 延迟提前量：子弹是 hitscan，但联机下服务端看到的是几十毫秒前的位姿。
       按目标速度 × leadMs 把瞄准点往前推，等于替服务端"预判"。
       速度单位是格/刻（20tps），所以刻数 = leadMs / 50。 */
    const lead = numOr(leadMs, 0);

    if (lead > 0 && e.vel) {
      const k = lead / 50;

      pt[0] += numOr(e.vel[0], 0) * k;
      pt[1] += numOr(e.vel[1], 0) * k * 0.5;
      pt[2] += numOr(e.vel[2], 0) * k;
    }

    return pt;
  }

  /** 眼睛到目标的角度差（度），用于视野过滤和"是否真的对准了" */
  function angleTo(eye, fwd, pt) {
    const dx = pt[0] - eye[0];
    const dy = pt[1] - eye[1];
    const dz = pt[2] - eye[2];
    const len = Math.hypot(dx, dy, dz) || 1;
    const cosv = (dx * fwd[0] + dy * fwd[1] + dz * fwd[2]) / len;

    return Math.acos(clampN(cosv, -1, 1)) / DEG;
  }

  // ───────────────────────────────────────────────────────────── 选目标

  /**
   * 从引擎实体池里挑。
   *
   * o = { range, walls, fov, max, priority }
   *   priority 0=最近 1=残血 2=准星最正
   */
  function pick(g, p, o) {
    const range = numOr(o.range, 3);
    const walls = !!o.walls;
    const fov = numOr(o.fov, 180);
    const limit = Math.max(1, Math.round(numOr(o.max, 1)));
    const prio = Math.round(numOr(o.priority, 0));
    const eye = eyeOf(p);
    const fwd = viewDir(p);

    let pool = [];

    try {
      pool = players(g) || [];
    } catch {
      pool = [];
    }

    const list = [];

    for (let i = 0; i < pool.length; i += 1) {
      const e = pool[i];

      if (!e || e === p || !e.pos) {
        continue;
      }

      if (!aliveEntity(e) || e.dead || e.deathTime > 0) {
        continue;
      }

      if (isAlly && isAlly(e)) {
        continue;
      }

      if (e.mode === 'spectator' || e.mode === 'creative') {
        continue;
      }

      if (e.invisible && !flag('aura', 'invisible', false)) {
        continue;
      }

      const d = dist(e.pos, p.pos);

      if (d > range) {
        continue;
      }

      const pt = aimPointOf(e, partName(o.part), o.predict);
      const ang = angleTo(eye, fwd, pt);

      if (fov < 180 && ang > fov) {
        continue;
      }

      if (!walls && !lineOk(g, eye, pt)) {
        continue;
      }

      list.push({ e, d, ang, hp: hpOf(e) });
    }

    if (list.length === 0) {
      return [];
    }

    if (prio === 1) {
      list.sort((a, b) => a.hp - b.hp || a.d - b.d);
    } else if (prio === 2) {
      list.sort((a, b) => a.ang - b.ang || a.d - b.d);
    } else {
      list.sort((a, b) => a.d - b.d);
    }

    return list.slice(0, limit).map((it) => it.e);
  }

  /** 视线检查，引擎 raycast 不在就放行 */
  function lineOk(g, from, to) {
    try {
      if (typeof clearLine === 'function') {
        return clearLine(g, from, to, false) !== false;
      }
    } catch {
      return true;
    }

    return true;
  }

  // ───────────────────────────────────────────────────────────── 出手节奏

  /**
   * 满蓄力判定：引擎 attackStrength(t = 0.5) = clamp((attackT + t) / (20 / attackSpeed), 0, 1)
   * 剑 1.6 → 12.5 tick 满；手 4 → 5 tick 满。
   * 服务端用它算伤害，没满就出手等于自带伤害折扣，所以默认等满。
   */
  function charged(g, p) {
    let speed = 4;

    try {
      speed = Number(g.attackSpeed ? g.attackSpeed() : 4) || 4;
    } catch {
      speed = 4;
    }

    const need = 20 / Math.max(0.5, speed);
    const at = Number(p.attackT) || 0;

    return at >= need - 0.05;
  }

  /** 频率门：联机和单机分开记时，避免互相吃冷却 */
  function rateOk(key, cps) {
    const t = now();
    const gap = 1000 / Math.max(0.5, cps);
    const st = stOf(key);
    // 首次出手不该被冷却挡住：未记时按 -Infinity 处理，而不是按 0（页面刚起时 now 可能小于 gap）
    const prev = isFinite(st.at) ? st.at : -Infinity;

    if (t - prev < gap) {
      return false;
    }

    st.at = t;

    return true;
  }

  // ───────────────────────────────────────────────────────────── 出手出口

  /**
   * P1：服务器路径。这是联机唯一有效的攻击出口。
   * 只发两个包，不碰引擎本地状态（attackCd / mouseClicked0 留给原版交互）。
   */
  function netStrike(g, p, e, id) {
    const net = netOf(g);
    const nid = netIdOf(e);

    if (!net || nid === null) {
      return false;
    }

    const cps = numOr(num(id, 'netCps', num(id, 'cps', 8)), 8);

    if (!rateOk('auraNet', cps)) {
      return false;
    }

    let ok = false;

    try {
      net.send({ t: 'attack', id: nid });

      if (flag(id, 'swing', true)) {
        net.send({ t: 'swing' });
      }

      // send() 不返回结果，socket 掉线时是静默丢弃，靠 readyState 复核
      ok = !(net.ws && net.ws.readyState !== 1);
    } catch {
      ok = false;
    }

    if (ok) {
      try {
        if (typeof p.swing === 'function') {
          p.swing();
        }
      } catch {
        /* 动画失败不影响发包 */
      }

      // 本地蓄力归零：手臂动画 + 下一轮 attackStrength 重新起算
      try {
        p.attackT = 0;
      } catch {
        /* 只读就跳过 */
      }

      const st = stOf('auraNetStat');
      st.sent = (st.sent || 0) + 1;
      st.lastId = nid;
      st.lastAt = now();
    }

    return ok;
  }

  /** P2：P2P 主机路径。GuestAvatar 的 hurt 覆写会把伤害转成 hurt 包发给对端 */
  function p2pStrike(g, p, e, id) {
    if (!e || typeof e.hurt !== 'function') {
      return false;
    }

    const cps = numOr(num(id, 'netCps', num(id, 'cps', 8)), 8);

    if (!rateOk('auraP2P', cps)) {
      return false;
    }

    const dmg = Math.max(1, numOr(num(id, 'damage', 6), 6));

    let ok = false;

    try {
      ok = e.hurt(dmg, {
        type: 'player',
        attacker: p,
        player: true,
        kb: clampN(numOr(num(id, 'kb', 0.4), 0.4), 0, 3),
        knockFrom: p.pos,
      }) !== false;
    } catch {
      ok = false;
    }

    return ok;
  }

  /** P3：单机路径。走引擎自己的 attack()，扣血/击退/广播全部由引擎做 */
  function localStrike(g, p, e, id) {
    const cps = numOr(num(id, 'cps', 10), 10);

    if (!rateOk('auraLocal', cps)) {
      return false;
    }

    let ok = false;

    try {
      if (typeof g.attack !== 'function') {
        return false;
      }

      // 引擎 attack() 只打 this.targetEntity，且伤害强度依赖 this.targetPart。
      // 这里必须无条件写：Game 实例上该字段可能是 undefined 而非缺失，
      // 用 'in' 判断会在原型链没有该字段时静默跳过，导致 attack() 打空。
      g.targetEntity = e;
      g.targetPart = null;

      g.attack(e);
      ok = true;
    } catch {
      ok = false;
    }

    return ok;
  }

  /** P2P 对端实体：p2p 层建的 GuestAvatar，id 只在房间内有效 */
  function isP2PEntity(e) {
    if (!e) {
      return false;
    }

    if (e.p2pId !== undefined && e.p2pId !== null) {
      return true;
    }

    if (e.mirrorType === 'player') {
      return true;
    }

    return false;
  }

  /**
   * 按上下文自动选出口。
   * 顺序很关键：P2P 房间里的对端实体 id 只在房间内有效，先给 p2p；
   * 官方服务器的 NetPlayer 才发 attack 包。
   */
  /**
   * ACF v3 出手闸门（所有战斗模块共用）。
   * 逆向 anticheat.js 的 p2pHit：1 秒内超过 20 刀直接作废伤害，且伤害被攻击冷却
   * 进度 s 二次打折。所以"更暴力"的正解是满冷却出刀 + 不越线，而不是堆 CPS。
   * ACF 没装 / 被关掉时返回 true，保持原行为。
   */
  function acfHit() {
    try {
      const A = typeof window !== 'undefined' ? window.__solsticeACF : null;
      return !A || typeof A.gate !== 'function' || A.gate('hit') !== false;
    } catch (_) {
      return true;
    }
  }

  /** ACF 给出的安全攻击距离；没装就返回 Infinity（不干预） */
  function acfReach() {
    try {
      const A = typeof window !== 'undefined' ? window.__solsticeACF : null;
      const v = A && typeof A.safeReach === 'function' ? Number(A.safeReach()) : NaN;
      return Number.isFinite(v) && v > 0 ? v : Infinity;
    } catch (_) {
      return Infinity;
    }
  }

  function strike(g, p, e, id) {
    // 闸门放在最外层：三条出口（net / p2p / local）共享同一条限速，模块调哪个都绕不过
    if (!acfHit()) {
      return false;
    }

    // 枪战：手持枪械时出手 = 扣扳机（近战 g.attack 在枪战局打不出子弹）
    const GU = window.__solsticeGun;

    if (GU && typeof GU.isGun === 'function' && GU.isGun(g)) {
      if (typeof GU.ready === 'function' && !GU.ready(g, e)) {
        return false;
      }

      if (typeof GU.los === 'function' && !GU.los(g, e)) {
        return false;
      }

      return GU.pull(g, true) === true;
    }

    const net = netOf(g);

    if (isP2PEntity(e)) {
      return p2pStrike(g, p, e, id);
    }

    if (net && netIdOf(e) !== null) {
      return netStrike(g, p, e, id);
    }

    if (e && typeof e.hurt === 'function' && e.remote === true && e.netId === undefined) {
      return p2pStrike(g, p, e, id);
    }

    return localStrike(g, p, e, id);
  }

  // ───────────────────────────────────────────────────────────── 转向

  /**
   * 转到位再打。
   * aimTowards 的 smooth=0 是瞬转，联机下发包前用瞬转，保证 move 包位姿与 attack 包一致；
   * 非联机场景允许配置平滑，看起来自然一些。
   */
  function aim(g, p, e, id, dt, instant) {
    // predict（毫秒）：联机延迟提前量。hitscan 没有飞行时间，但服务端看到的是
    // 几十毫秒前的位姿，按目标速度往前推才是真的"打得到"。
    const pt = aimPointOf(e, partName(num(id, 'part', 0)), num(id, 'predict', 0));
    const smooth = instant ? 0 : numOr(num(id, 'smooth', 10), 10);

    try {
      aimTowards(p, pt, smooth, dt);
    } catch {
      return false;
    }

    // 转完立刻用新位姿算差角，没对准就不出手（服务端按位姿校验）
    const eye = eyeOf(p);
    const fwd = viewDir(p);

    return angleTo(eye, fwd, pt);
  }

  // ───────────────────────────────────────────────────────────── 主步骤

  /**
   * aura / killaura / infiniteaura 统一入口。
   *
   * 与 1.9.3 的区别：
   *   - 联机时不再用 g.attack()（打不动），改发 attack + swing 协议包；
   *   - 不再把目标命中盒瞬移到射线上（那会污染 netPos 同步，联机下必然拉回抖动），
   *     改为真转视角，服务端看得懂；
   *   - 出手前过 charge 门，伤害按满蓄力算。
   */
  function stepAuraNet(g, dt) {
    // KillAura 已并入 Aura：继续保留这个 id 会让同一份配置被跑两遍（双倍出手）
    const ids = ['aura', 'infiniteaura'];
    let any = false;

    for (let i = 0; i < ids.length; i += 1) {
      if (on(ids[i])) {
        any = true;
        break;
      }
    }

    if (!any || !inWorld(g)) {
      return;
    }

    const p = self(g);

    if (!p) {
      return;
    }

    const net = netOf(g);
    const st = stOf('auraNetLock');
    const t = now();

    for (let i = 0; i < ids.length; i += 1) {
      const id = ids[i];

      if (!on(id)) {
        continue;
      }

      // 联机与单机的距离口径不同：服务端只认 reach 附近，单机可以按配置放
      const netRange = numOr(num(id, 'netRange', 3), 3);
      // ACF 距离上限：客户端在 3 + 半宽 + 2.2 才开始记'距离'标记，越线伤害照算但会被记账
      const range = Math.min(
        net ? Math.min(numOr(num(id, 'range', 4.5), 4.5), netRange) : numOr(num(id, 'range', 4.5), 4.5),
        acfReach()
      );

      const walls = flag(id, 'walls', false);
      const max = numOr(num(id, 'maxTargets', 1), 1);
      const prio = numOr(num(id, 'priority', 0), 0);

      let list = pick(g, p, { range, walls, max, priority: prio, part: num(id, 'part', 0), predict: num(id, 'predict', 0) });

      if (list.length === 0) {
        st.target = null;

        // 丢目标松扳机
        try {
          if (window.__solsticeGun) window.__solsticeGun.release(g);
        } catch (_) {}

        continue;
      }

      // 锁定：lockTime > 0 时保持同一目标，避免多目标之间来回跳
      const lockMs = numOr(num(id, 'lockTime', 0), 0);
      const rotStore = stOf('auraRot');
      let primary = list[0];

      if (lockMs > 0 && st.target && st.until > t && list.indexOf(st.target) >= 0) {
        primary = st.target;
      } else if (lockMs > 0) {
        st.target = primary;
        st.until = t + lockMs;
      } else if (max > 1 && list.length > 1) {
        // 多目标：服务端频率门决定同一时刻只能出一发，锁死第一个目标等于 maxTargets 白设。
        // 按"出手一次换一个"的游标轮转，两个目标都能吃到伤害。
        primary = list[(rotStore[id] || 0) % list.length];
      }

      const instant = !!net;
      const off = aim(g, p, primary, id, dt, instant);

      // 转未到位（>6 度）就先不打，让服务端看到的位姿是准的
      if (off > 6) {
        continue;
      }

      const autoAttack = flag(id, 'autoAttack', true);

      // 非 aura 家族（killaura/infiniteaura）以前靠命中盒平移，联机下改成真出手
      if (!autoAttack && id === 'aura') {
        continue;
      }

      if (flag(id, 'charge', true) && !charged(g, p)) {
        continue;
      }

      const hitOne = strike(g, p, primary, id);

      if (hitOne && max > 1 && list.length > 1) {
        rotStore[id] = ((rotStore[id] || 0) + 1) % list.length;
      }

      if (max > 1) {
        for (let k = 1; k < list.length; k += 1) {
          const e = list[k];

          if (!e || e === primary) {
            continue;
          }

          if (aim(g, p, e, id, dt, instant) > 8) {
            continue;
          }

          strike(g, p, e, id);
        }
      }
    }
  }

  /**
   * triggerbot：准星已经压在目标上就出手。
   * 联机同样走 netStrike，别再用 attack()。
   */
  function stepTriggerNet(g, dt) {
    if (!on('triggerbot') || !inWorld(g)) {
      return;
    }

    const p = self(g);

    if (!p) {
      return;
    }

    const net = netOf(g);
    const fov = numOr(num('triggerbot', 'fov', 3), 3);
    const eye = eyeOf(p);
    const fwd = viewDir(p);
    const range = Math.min(
      net ? numOr(num('triggerbot', 'netRange', 3), 3) : numOr(num('triggerbot', 'range', 4), 4),
      acfReach()
    );
    const walls = flag('triggerbot', 'walls', false);

    let list = [];

    try {
      list = players(g) || [];
    } catch {
      return;
    }

    for (let i = 0; i < list.length; i += 1) {
      const e = list[i];

      if (!e || e === p || !e.pos || !aliveEntity(e) || e.dead) {
        continue;
      }

      if (isAlly && isAlly(e)) {
        continue;
      }

      if (dist(e.pos, p.pos) > range) {
        continue;
      }

      const pt = aimPointOf(e, 'body', num('triggerbot', 'predict', 0));

      if (angleTo(eye, fwd, pt) > fov) {
        continue;
      }

      if (!walls && !lineOk(g, eye, pt)) {
        continue;
      }

      if (flag('triggerbot', 'charge', true) && !charged(g, p)) {
        continue;
      }

      strike(g, p, e, 'triggerbot');
      break;
    }
  }

  /**
   * aimbot 联机辅助：只做提前量与追踪，攻击交给 aura/triggerbot。
   * 提前量按目标速度 × 飞行时间，近战飞行时间近似 0，所以主要给远程用。
   */
  function stepAimNet(g, dt) {
    if (!on('aimbot') || !inWorld(g)) {
      return;
    }

    const p = self(g);

    if (!p) {
      return;
    }

    const range = numOr(num('aimbot', 'range', 32), 32);
    const walls = flag('aimbot', 'walls', false);
    const pool = pick(g, p, { range, walls, max: 1, priority: num('aimbot', 'priority', 2), part: 1 });

    if (pool.length === 0) {
      return;
    }

    const e = pool[0];
    const eye = eyeOf(p);
    const pt = aimPointOf(e, 'head');
    const lead = numOr(num('aimbot', 'lead', 0), 0);

    if (lead > 0 && Array.isArray(e.vel)) {
      const d = dist(e.pos, p.pos);
      const tt = d / Math.max(4, numOr(num('aimbot', 'speed', 32), 32));

      pt[0] += e.vel[0] * tt * lead;
      pt[1] += e.vel[1] * tt * lead;
      pt[2] += e.vel[2] * tt * lead;
    }

    try {
      aimTowards(p, pt, numOr(num('aimbot', 'smooth', 14), 14), dt);
    } catch {
      /* 无目标抖动 */
    }

    void eye;
  }

  // ───────────────────────────────────────────────────────────── 状态查询

  /** 当前引擎实例，__solsticeExtra.game 可能是函数也可能是对象 */
  function curGame() {
    try {
      const g = typeof E.game === 'function' ? E.game() : E.game;

      return g && g.entities ? g : null;
    } catch {
      return null;
    }
  }

  /** 给 UI / 调试用：当前联机状态与发包计数 */
  function expose() {
    const st = stOf('auraNetStat');
    const g = curGame();

    return {
      ver: '1.9.4',
      net: !!netOf(g),
      sent: st.sent || 0,
      lastId: st.lastId === undefined ? null : st.lastId,
      lastAt: st.lastAt || 0,
      charged: g && g.player ? charged(g, g.player) : false,
    };
  }

  // ───────────────────────────────────────────────────────────── 注册

  const pushed = [];

  const push = (id, fn) => {
    try {
      if (window.__solsticeRegisterStep(id, fn)) {
        pushed.push(id);
      }
    } catch {
      /* 注册失败不影响其他 */
    }
  };

  push('aura-net', (g, dt) => {
    try {
      stepAuraNet(g, dt);
    } catch (err) {
      const st = stOf('auraNetErr');
      st.last = String(err && err.message ? err.message : err);
      st.at = now();
    }
  });

  push('trigger-net', (g, dt) => {
    try {
      stepTriggerNet(g, dt);
    } catch (err) {
      const st = stOf('auraNetErr');
      st.lastT = String(err && err.message ? err.message : err);
    }
  });

  push('aim-net', (g, dt) => {
    try {
      stepAimNet(g, dt);
    } catch {
      /* 追踪失败静默 */
    }
  });

  try {
    window.__solsticeAuraStatus = expose;
  } catch {
    /* 暴露失败无所谓 */
  }

  void S;
  void pushed;
})();

;try{window.__SX_SEGS.push('ext/plus-aura.js')}catch(_){}
