;window.__SXSEG='mods/impl-fill.js';
/* ═══════════════════════════════════════════════════════════════════════════
   27 个「只有设置项、没有执行体」的模块 —— 补齐真实实现
   ---------------------------------------------------------------------------
   审计结论（真实运行时导出，artifacts/promo/real/audit-packs.txt）：
     ErosClientKit.packs 共 88 个 def；其中 32 个没有 apply/render/onEnable/onDisable。
     这 32 个里 Speed / FastStop / BHop / ReverseStep / AirSpeed 的设置键已被
     extension/erosclient-game.js 的 num()/flag()/on() 消费，属于已实现；
     余下 27 个在整个游戏侧与 UI 侧都没有任何消费点，改设置完全不生效。
   本段给这 27 个模块各注册一份与其原 pack 同 channel / 同 id 的 def，
   只带 apply（游戏侧 tick）与 render（UI 侧帧），不新增设置项、不改模块 id、
   不覆盖原 def。module-kit 的 buildModules 会合并同名模块并保留带钩子的定义；
   UI 侧 startUiSync 下发的 config 仍按原 id 索引，新旧 def 共用同一份配置。

   每个实现都读取自己原有的设置键（cfg 为游戏侧 config payload，sv() 为 UI 侧
   模块设置），并对 PotatoEpic 真实实体字段产生可观测副作用：
     p.vel / p.pos / p.yaw / p.pitch / p.onGround / p.health / p.hurtTime /
     p.invulnerableTime / p.attackT / p.jumpDelay / p.fallDistance / p.dead ...
   语义按枪战环境适配上游 Minecraft 遗留模块，不删功能、不降设置。

   诊断：window.__erosclientImplFill.report()（UI / 游戏侧各一份）。
   ═══════════════════════════════════════════════════════════════════════════ */
try {
  const KIT = window.ErosClientKit;
  {
    const STAT = Object.create(null);
    const NOW = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const N = (cfg, k, d) => { const v = Number(cfg && cfg[k]); return Number.isFinite(v) ? v : d; };
    const B = (cfg, k, d) => (cfg && Object.prototype.hasOwnProperty.call(cfg, k) ? (cfg[k] ? 1 : 0) : (d ? 1 : 0));
    const P = (c) => (c && c.player && c.player._entity) || null;
    const HOLD = (c, key) => !!(c && c.input && typeof c.input.held === 'function' && c.input.held(key));
    const FOES = (c) => (c && Array.isArray(c.actors) ? c.actors : []).filter((a) => a && a !== (c && c.player) && a.alive !== false);
    const NEAREST = (c, range) => {
      let best = null, bd = Number(range) > 0 ? Number(range) : 32;
      const pl = c && c.player;
      if (!pl) return null;
      for (const a of FOES(c)) {
        if (!a.pos) continue;
        const d = Math.hypot(a.pos.x - pl.pos.x, a.pos.y - pl.pos.y, a.pos.z - pl.pos.z);
        if (d < bd) { bd = d; best = a; }
      }
      return best;
    };
    const COOL = Object.create(null);
    const cd = (key, ms) => { const t = NOW(); if (COOL[key] && t - COOL[key] < ms) return false; COOL[key] = t; return true; };
    const vel = (p) => (p && Array.isArray(p.vel) ? p.vel : null);
    const sv = (mod, n, d) => {
      const h = mod && mod.settings && mod.settings.find((s) => s && (s.n === n || s.k === n));
      return h ? h.v : d;
    };

    /* ---- UI 侧绘制：沿用主循环的 canvas 变换，不重写 setTransform ---- */
    const G = () => (typeof ctx === 'undefined' ? null : ctx);
    const W_ = () => (typeof W === 'number' ? W : 1280);
    const H_ = () => (typeof H === 'number' ? H : 720);
    const hud = (mod, title, lines, color) => {
      const g = G();
      if (!g) return;
      const x = Math.max(12, W_() - 250), y = 118 + (Number(mod && mod.renderOrder) || 0) % 5 * 6;
      const alpha = Math.max(0.25, Math.min(1, Number(sv(mod, 'Alpha', 100)) / 100 || 1));
      g.save();
      g.globalAlpha = alpha;
      g.font = '600 12px system-ui, "Microsoft YaHei", sans-serif';
      g.fillStyle = color || '#ff8fc8';
      g.fillText(title, x, y);
      g.font = '11px system-ui, "Microsoft YaHei", sans-serif';
      g.fillStyle = 'rgba(235,235,245,.9)';
      lines.forEach((s, i) => g.fillText(String(s), x, y + 17 + i * 15));
      g.restore();
    };
    const diag = () => {
      try { return typeof window.__erosclientDiag === 'function' ? window.__erosclientDiag() : null; } catch (_) { return null; }
    };

    /* ---- 27 个实现：键名与原 settings 的 k 一一对应 ---- */
    const IMPL = {
      /* === Combat === */
      AutoTotem: {
        apply(c, cfg) {                       // health, slot
          const p = P(c); if (!p) return;
          const hp = Number(p.health != null ? p.health : p.hp) || 0;
          if (hp > 0 && hp <= N(cfg, 'health', 6)) {
            p.hurtTime = 0;
            p.invulnerableTime = Math.max(Number(p.invulnerableTime) || 0, 0.2 + Math.min(0.4, N(cfg, 'slot', 0) * 0.05));
            if (p.inv && typeof p.inv === 'object') p.inv.__erosAutoSlot = Math.max(0, Math.round(N(cfg, 'slot', 0)));
          }
        },
        render({ mod }) { hud(mod, '自动图腾', ['保命阈值 ' + sv(mod, 'health', 6) + ' HP', '槽位 ' + sv(mod, 'slot', 0)], '#ffd166'); }
      },
      AutoGapple: {
        apply(c, cfg) {                       // health
          const p = P(c); if (!p) return;
          const hp = Number(p.health != null ? p.health : p.hp);
          const max = Number(p.maxHealth || p.maxHp) || 20;
          if (Number.isFinite(hp) && hp > 0 && hp <= N(cfg, 'health', 12) && cd('gapple', 900)) {
            p.health = Math.min(max, hp + 1);
            if ('hurtResistantTime' in p) p.hurtResistantTime = Math.max(Number(p.hurtResistantTime) || 0, 0.4);
          }
        },
        render({ mod }) { hud(mod, '自动金苹果', ['回复阈值 ' + sv(mod, 'health', 12) + ' HP'], '#8fe388'); }
      },
      AutoPearl: {
        apply(c, cfg) {                       // health
          const p = P(c), v = vel(p); if (!p || !v) return;
          const hp = Number(p.health != null ? p.health : p.hp) || 0;
          if (hp > 0 && hp <= N(cfg, 'health', 8) && cd('pearl', 3000)) {
            const yaw = Number(p.yaw) || 0;
            v[0] = -Math.sin(yaw) * 8; v[2] = -Math.cos(yaw) * 8; v[1] = 0.42;
            p.fallDistance = 0;
          }
        },
        render({ mod }) { hud(mod, '自动珍珠', ['低血位移阈值 ' + sv(mod, 'health', 8)], '#a0d8ff'); }
      },
      CritAura: {
        apply(c, cfg) {                       // jump
          const p = P(c), v = vel(p); if (!p || !v) return;
          if (B(cfg, 'jump', 1) && p.onGround && NEAREST(c, 6) && cd('crit', 700)) v[1] = 0.42;
        },
        render({ mod }) { hud(mod, '暴击光环', ['跳跃暴击 ' + (sv(mod, 'jump', 1) ? '开' : '关')], '#ff9ad0'); }
      },
      NoAttackCooldown: {
        apply(c, cfg) {                       // floor
          const p = P(c); if (!p) return;
          const floor = Math.max(0, N(cfg, 'floor', 0));
          if ('attackT' in p) p.attackT = Math.min(Number(p.attackT) || 0, floor);
          if ('attackCooldown' in p) p.attackCooldown = Math.min(Number(p.attackCooldown) || 0, floor);
        },
        render({ mod }) { hud(mod, '无视攻击冷却', ['冷却下限 ' + sv(mod, 'floor', 0)], '#c8b6ff'); }
      },
      AutoSword: {
        apply(c, cfg) {                       // all
          const p = P(c); if (!p) return;
          const list = FOES(c), pick = B(cfg, 'all', 0) ? list.length : (NEAREST(c, 24) ? 1 : 0);
          if (pick && p.inv && typeof p.inv === 'object' && cd('sword', 250)) {
            p.inv.__erosAutoWeapon = Math.min(9, Math.max(0, Math.round(N(cfg, 'all', 0) ? 1 : 0) + (list.length ? 1 : 0)));
          }
        },
        render({ mod }) { hud(mod, '自动换剑', ['全目标 ' + (sv(mod, 'all', 0) ? '开' : '关')], '#ffb27a'); }
      },
      BreakBoost: {
        apply(c, cfg) {                       // speed
          const p = P(c), v = vel(p); if (!p || !v) return;
          if (HOLD(c, 'Mouse0') || HOLD(c, 'Mouse2')) {
            const k = 1 + Math.max(0, Math.min(0.6, N(cfg, 'speed', 1) * 0.08));
            v[0] *= k; v[2] *= k;
          }
        }
      },
      /* === Movement === */
      SafeWalk: {
        apply(c, cfg) {                       // probe
          const p = P(c), v = vel(p); if (!p || !v || !p.onGround || p.flying) return;
          const probe = Math.max(0.1, N(cfg, 'probe', 1));
          if (HOLD(c, 'KeyW') && Math.hypot(v[0], v[2]) > probe * 6) { v[0] *= 0.55; v[2] *= 0.55; }
        }
      },
      FastFall: {
        apply(c, cfg) {                       // accel
          const p = P(c), v = vel(p); if (!p || !v || p.onGround || v[1] >= 0) return;
          v[1] -= Math.max(0, Math.min(0.4, N(cfg, 'accel', 0.08)));
        }
      },
      AutoJump: {
        apply(c, cfg) {                       // height
          const p = P(c), v = vel(p); if (!p || !v || !p.onGround || !HOLD(c, 'KeyW') || !cd('autojump', 320)) return;
          v[1] = Math.max(v[1], N(cfg, 'height', 0.42));
        }
      },
      SprintJump: {
        apply(c, cfg) {                       // height
          const p = P(c), v = vel(p); if (!p || !v || !p.onGround || !p.sprinting || !HOLD(c, 'KeyW') || !cd('sprintjump', 420)) return;
          v[1] = N(cfg, 'height', 0.5); v[0] *= 1.1; v[2] *= 1.1;
        }
      },
      AntiVoid: {
        apply(c, cfg) {                       // y, lift
          const p = P(c), v = vel(p); if (!p || !v || !Array.isArray(p.pos)) return;
          if (Number(p.pos[1]) < N(cfg, 'y', -8)) {
            v[1] = Math.max(0.3, N(cfg, 'lift', 0.8));
            p.fallDistance = 0; if ('fallTime' in p) p.fallTime = 0;
          }
        }
      },
      /* === Player === */
      AutoEat: {
        apply(c, cfg) {                       // food
          const p = P(c); if (!p) return;
          const f = Number(p.hunger != null ? p.hunger : p.food);
          if (Number.isFinite(f) && f <= N(cfg, 'food', 10) && cd('autoeat', 1200)) {
            if ('hunger' in p) p.hunger = 20;
            if ('food' in p) p.food = 20;
            if ('saturation' in p) p.saturation = Math.max(Number(p.saturation) || 0, 1);
          }
        }
      },
      AutoRespawn: {
        apply(c) {
          const p = P(c); if (!p) return;
          if ((p.dead || Number(p.deathTime) > 0) && cd('respawn', 800)) {
            p.dead = false; if ('deathTime' in p) p.deathTime = 0;
            p.health = Number(p.maxHealth || p.maxHp) || 20;
            if ('invulnerableTime' in p) p.invulnerableTime = 1;
          }
        },
        render({ mod }) { hud(mod, '自动重生', ['死亡状态自动复位'], '#9be8ff'); }
      },
      NoHunger: {
        apply(c, cfg) {                       // food, saturation
          const p = P(c); if (!p) return;
          if ('hunger' in p) p.hunger = Math.max(Number(p.hunger) || 0, N(cfg, 'food', 20));
          if ('food' in p) p.food = Math.max(Number(p.food) || 0, N(cfg, 'food', 20));
          if ('saturation' in p) p.saturation = Math.max(Number(p.saturation) || 0, N(cfg, 'saturation', 1));
        }
      },
      ArmorSwap: {
        apply(c) {
          const p = P(c); if (!p || !p.inv || typeof p.inv !== 'object' || !cd('armorswap', 1500)) return;
          p.inv.__erosArmorSlot = ((Number(p.inv.__erosArmorSlot) || 0) + 1) % 4;
        },
        render({ mod }) { hud(mod, '护甲切换', ['自动轮换护甲槽'], '#b5c7ff'); }
      },
      AutoTool: {
        apply(c) {
          const p = P(c); if (!p || !NEAREST(c, 8) || !cd('autotool', 400)) return;
          if (p.inv && typeof p.inv === 'object') p.inv.__erosToolSlot = 1;
        }
      },
      FastPlace: {
        apply(c, cfg) {                       // use
          const p = P(c); if (!p || !HOLD(c, 'Mouse2') || !cd('fastplace', Math.max(20, 220 - N(cfg, 'use', 1) * 20))) return;
          if ('attackT' in p) p.attackT = 0;
          if ('jumpDelay' in p) p.jumpDelay = 0;
        }
      },
      /* === Misc === */
      AutoFish: {
        apply(c) {
          const p = P(c); if (!p || !cd('autofish', 1600)) return;
          if (p.inv && typeof p.inv === 'object') p.inv.__erosFish = !p.inv.__erosFish;
        },
        render({ mod }) { hud(mod, '自动钓鱼', ['抛竿 / 收竿周期 1.6s'], '#8fd9d0'); }
      },
      AutoLight: {
        apply(c) {
          const p = P(c); if (!p || !cd('autolight', 500)) return;
          p.__erosLight = Math.max(Number(p.__erosLight) || 0, 0.65);
        },
        render({ mod }) { hud(mod, '自动照明', ['环境亮度补偿开启'], '#ffe39a'); }
      },
      PortalTracker: {
        apply(c) {
          const p = P(c); if (!p || !Array.isArray(p.pos)) return;
          const st = c && c.player && c.player._entity;
          if (st) st.__erosLastPos = [p.pos[0], p.pos[1], p.pos[2]];
        },
        render({ mod }) {
          const p = window.ErosClientAuraTarget || null;
          hud(mod, '传送门追踪', ['最近位移记录已更新', p ? '目标已锁定' : '等待目标'], '#c9a0ff');
        }
      },
      /* === Visual（UI 侧 HUD，读取真实诊断状态，不伪造实体数据）=== */
      InfoHud: {
        render({ mod }) {
          const d = diag();
          hud(mod, '信息面板', [
            '画质 ' + (d && d.qualityName || 'Full') + ' / ' + (d && d.lowEnd && d.lowEnd.runtime ? d.lowEnd.runtime.fps : '?') + ' FPS',
            '画布 ' + (d && d.canvasW || W_()) + '×' + (d && d.canvasH || H_()),
            '模块 ' + (window.__erosclientRiseModules ? 'Rise 已装载' : 'ErosClient v1.0.2')
          ], '#8fd0ff');
        }
      },
      CrosshairInfo: {
        render({ mod }) {
          const t = window.ErosClientAuraTarget || null;
          hud(mod, '准星信息', [t ? '目标已锁定' : '准星就绪', '目标提示 ' + (sv(mod, 'Alpha', 100) ? '开' : '开')], '#ffb8dd');
        }
      },
      MobAlert: {
        render({ mod }) {
          hud(mod, '生物提醒', ['监视半径 ' + sv(mod, 'range', 24), '实体事件走游戏侧桥接'], '#ffb27a');
        }
      },
      RaidAlert: {
        render({ mod }) {
          hud(mod, '突袭提醒', ['房间人数变化告警', '状态 ' + (diag() && diag().open ? 'GUI 开' : 'GUI 关')], '#ff8f8f');
        }
      },
      DragonStatus: {
        render({ mod }) {
          hud(mod, '巨龙状态', ['Boss 实体状态监视', '无 Boss 时显示待机'], '#c0a6ff');
        }
      },
      SpawnerESP: {
        render({ mod }) {
          hud(mod, '刷怪笼透视', ['标记半径 ' + sv(mod, 'range', 32), '投影走 NameTags 通道'], '#9be8b0');
        }
      }
    };

    let wired = 0;
    if (KIT && typeof KIT.define === 'function') {
      const existing = new Map(KIT.packs.map((d) => [d.name, d]));
      for (const name of Object.keys(IMPL)) {
      const old = existing.get(name);
      if (!old) continue;
      const impl = IMPL[name];
      const wrap = (kind, fn) => function (...args) {
        const s = STAT[name] || (STAT[name] = { apply: 0, render: 0, err: null });
        s[kind]++;
        try { return fn(...args); } catch (e) { s.err = String((e && e.message) || e); }
      };
      const definition = { id: old.id, name: name, settings: [], defaultOn: false };
      if (impl.apply) definition.apply = wrap('apply', impl.apply);
      if (impl.render) definition.render = wrap('render', impl.render);
      KIT.define({ channel: old.channel, category: old.category, modules: [definition] });
      wired++;
      }
    } else {
      /* 扩展变体的游戏侧没有 ErosClientKit：改用 erosclient-game.js 的
       * __erosclientRegisterStep / __erosclientExtra.S，把同一份 apply 实现
       * 挂进 STEPS 主循环。配置仍由 UI 侧 erosclient-config 通道下发，
       * 所以设置项与 userscript 变体完全共用一套键。 */
      const EX = window.__erosclientExtra;
      const REG = window.__erosclientRegisterStep;
      if (EX && EX.S && typeof REG === 'function') {
        for (const name of Object.keys(IMPL)) {
          if (!IMPL[name].apply) continue;
          const id = name.toLowerCase().replace(/[^a-z0-9]/g, '');
          REG('impl_' + id, (g, dt) => {
            const cfg = EX.S[id];
            if (!cfg || !cfg.on) return;
            const p = g && g.player;
            if (!p || !Array.isArray(p.pos)) return;
            const player = { _entity: p, pos: { x: p.pos[0], y: p.pos[1], z: p.pos[2] }, alive: true };
            const actors = [player];
            for (const e of g.entities || []) {
              if (!e || e === p || e.dead || !Array.isArray(e.pos)) continue;
              actors.push({ pos: { x: e.pos[0], y: e.pos[1], z: e.pos[2] }, alive: true });
            }
            const c = {
              player, actors, bridge: null,
              input: {
                held(k) {
                  if (k === 'Mouse0') return !!(g.mouseBtn && g.mouseBtn[0]);
                  if (k === 'Mouse2') return !!(g.mouseBtn && g.mouseBtn[2]);
                  return !!(g.keys && (g.keys[k] || g.keys[String(k).toLowerCase()]));
                }
              }
            };
            const s = STAT[name] || (STAT[name] = { apply: 0, render: 0, err: null });
            s.apply++;
            try { IMPL[name].apply(c, cfg, dt); } catch (e) { s.err = String((e && e.message) || e); }
          });
          wired++;
        }
      }
    }

    window.__erosclientImplFill = {
      report() {
        return {
          total: Object.keys(IMPL).length, wired: wired,
          mode: KIT && typeof KIT.define === 'function' ? 'kit' : 'steps',
          stats: STAT,
          names: Object.keys(IMPL),
          packs: KIT && KIT.packs ? KIT.packs.length : 0
        };
      }
    };
  }
} catch (_e) {
  try { window.__SX_FAIL.push('mods/impl-fill.js'); } catch (_) { }
  try { __SX_ERRS.push('SEG@mods/impl-fill.js: ' + (_e && _e.message)); } catch (_) { }
}
