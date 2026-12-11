;window.__SXSEG='mods/extension.js';

/* 本文件由以下单元合并而成（构建顺序即下列顺序，与 1.9.28 前的分段构建完全一致）：
 *   - modules/Combat/Extension.js
 *   - modules/Player/Extension.js
 *   - modules/Movement/Extension.js
 *   - modules/Misc/Extension.js
 *
 * 合并只为减少文件数；各单元仍是独立 IIFE，互不共享变量作用域。
 */

/* ===== modules/Combat/Extension.js ===== */
try{

/*
 * Combat 扩展包
 *
 * 已存在的 AimBot / Aura / TriggerBot 走原模块（本次已补设置项），这里只补新增能力。
 * 所有攻击统一走「自己选目标 → game.attack()」，距离与视线由设置项控制，
 * 这样 Reach / KillAura / InfiniteAura 只是同一套参数的不同预设，行为可预测。
 */
(() => {
  'use strict';

  const K = window.ErosClientKit;
  if (!K) {
    return;
  }

  const CHANNEL = 'erosclient-combat';

  /** 目标筛选：敌我 + 距离 + 视线 */
  function pass(ctx, actor, cfg) {
    if (!actor || !actor.__e) {
      return false;
    }

    if (!ctx.bridge.isEnemy(actor, ctx.player)) {
      return false;
    }

    const distance = K.tools.distance(ctx.player, actor.pos);

    if (distance > (cfg.range || 4.5)) {
      return false;
    }

    if (!cfg.walls) {
      const eye = ctx.bridge.eyeVector();

      if (!ctx.bridge.worldLineClear(eye, { x: actor.pos.x, y: actor.pos.y + 1.2, z: actor.pos.z })) {
        return false;
      }
    }

    return true;
  }

  /** 限速攻击：返回本 tick 命中数 */
  function strike(ctx, cfg, marker, pickFilter) {
    const now = performance.now();
    const gap = 1000 / Math.max(1, cfg.cps || 10);
    const state = ctx.bridge.getFeature(marker) || { at: 0 };

    if (now - state.at < gap) {
      return 0;
    }

    const game = ctx.bridge.getGame();

    if (!game || typeof game.attack !== 'function') {
      return 0;
    }

    const targets = [];

    for (const actor of ctx.actors) {
      if (!pass(ctx, actor, cfg)) {
        continue;
      }

      if (pickFilter && !pickFilter(actor)) {
        continue;
      }

      targets.push(actor);
    }

    if (!targets.length) {
      return 0;
    }

    targets.sort((a, b) => K.tools.distance(ctx.player, a.pos) - K.tools.distance(ctx.player, b.pos));

    const limit = Math.max(1, cfg.maxTargets || 1);
    let hits = 0;

    for (const actor of targets.slice(0, limit)) {
      try {
        game.attack(actor.__e);
        hits += 1;
      } catch {

      }
    }

    if (hits) {
      ctx.bridge.provide(marker, { at: now, count: hits });
    }

    return hits;
  }

  /** 记录每个实体最近的位置，供 AntiBot / BackTrack 使用 */
  const history = new WeakMap();

  function track(ctx) {
    const now = performance.now();

    for (const actor of ctx.actors) {
      const entity = actor.__e;
      if (!entity) {
        continue;
      }

      let record = history.get(entity);

      if (!record) {
        record = { last: [actor.pos.x, actor.pos.y, actor.pos.z], movedAt: now, samples: [] };
        history.set(entity, record);
        continue;
      }

      const moved = Math.hypot(
        actor.pos.x - record.last[0],
        actor.pos.y - record.last[1],
        actor.pos.z - record.last[2]
      );

      if (moved > 0.02) {
        record.movedAt = now;
        record.last = [actor.pos.x, actor.pos.y, actor.pos.z];
      }

      record.samples.push({ at: now, x: actor.pos.x, y: actor.pos.y, z: actor.pos.z });

      if (record.samples.length > 40) {
        record.samples.shift();
      }
    }
  }

  K.define({
    channel: CHANNEL,
    category: 'Combat',
    modules: [
      // KillAura 已合并进 Aura（modules/Combat/Aura.js）：
      // 联机出口只有 erosclient-aura.js 的 pick/aim/strike 一条，本文件里的
      // 单机 strike() 路径在服务端模式下完全不结算，留着只会让面板出现
      // 两个"Aura"，同时开两套还会抢目标。原 KillAura 的 CPS / Max Targets /
      // Priority / Aim Smooth 语义已作为设置项并入 Aura。
      {
        id: 'infiniteaura',
        name: 'InfiniteAura',
        desc: 'Extreme range multi-target aura.',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Range', k: 'range', v: 30, min: 10, max: 120, step: 5 },
          { t: 's', n: 'CPS', k: 'cps', v: 20, min: 1, max: 20, step: 1 },
          { t: 's', n: 'Max Targets', k: 'maxTargets', v: 10, min: 1, max: 20, step: 1 },
          { t: 'b', n: 'Through Walls', k: 'walls', v: true },
          { t: 'b', n: 'Only Alive', k: 'alive', v: true },
          { t: 'b', n: 'Auto Rotate', k: 'rotate', v: false }
        ],
        apply(ctx, cfg, dt) {
          if (cfg.rotate) {
            const target = K.tools.pick(ctx.actors, ctx.player, (actor) => pass(ctx, actor, cfg), cfg.range);

            if (target) {
              K.tools.aimAt(ctx.bridge, ctx.player, { x: target.pos.x, y: target.pos.y + 1.5, z: target.pos.z }, 2, dt);
            }
          }

          strike(ctx, cfg, 'infiniteaura', cfg.alive ? (actor) => actor.alive !== false : null);
        }
      },
      {
        id: 'autofire',
        name: 'AutoFire',
        desc: 'Fires automatically when a target is under the crosshair.',
        defaultOn: false,
        settings: [
          { t: 's', n: 'FOV', k: 'fov', v: 6, min: 1, max: 45, step: 1 },
          { t: 's', n: 'Range', k: 'range', v: 8, min: 2, max: 64, step: 1 },
          { t: 's', n: 'Delay', k: 'delay', v: 40, min: 0, max: 500, step: 10 },
          { t: 'b', n: 'Through Walls', k: 'walls', v: false },
          { t: 'b', n: 'Require Left Click', k: 'requireClick', v: false }
        ],
        apply(ctx, cfg, dt) {
          if (cfg.requireClick && !ctx.bridge.physicalLmb) {
            ctx.bridge.requestAutoFire('autofire', false);
            return;
          }

          const eye = ctx.bridge.eyeVector();
          const camera = ctx.camera;
          const limit = Math.cos((Number(cfg.fov) || 6) * Math.PI / 180);
          let hot = false;

          for (const actor of ctx.actors) {
            if (!pass(ctx, actor, cfg)) {
              continue;
            }

            const dx = actor.pos.x - eye.x;
            const dy = actor.pos.y + 1.4 - eye.y;
            const dz = actor.pos.z - eye.z;
            const length = Math.hypot(dx, dy, dz) || 1;
            const forward = camera && camera.getWorldDirection ? camera.getWorldDirection({ x: 0, y: 0, z: 0 }) : null;

            if (!forward) {
              break;
            }

            const dot = (dx * forward.x + dy * forward.y + dz * forward.z) / length;

            if (dot >= limit) {
              hot = true;
              break;
            }
          }

          ctx.bridge.requestAutoFire('autofire', hot);
        },
        onReset(bridge) {
          bridge.requestAutoFire('autofire', false);
        }
      },
      {
        id: 'reach',
        name: 'Reach',
        desc: 'Extends attack range by targeting beyond vanilla reach.',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Range', k: 'range', v: 6, min: 3, max: 32, step: 0.5 },
          { t: 's', n: 'CPS', k: 'cps', v: 10, min: 1, max: 20, step: 1 },
          { t: 'b', n: 'Through Walls', k: 'walls', v: false },
          { t: 'b', n: 'Silent', k: 'silent', v: true },
          { t: 'b', n: 'Only When Clicking', k: 'onClick', v: true },
          // 原 ReachExtend（PlusPack）并入：交互距离与实体选靶射线是同一件事，
          // 之前两个模块共用一个 `reach` 开关，开任意一个就把另一套行为一起带起来。
          { t: 's', n: 'Interact Add', k: 'interactAdd', v: 1, min: 0, max: 4, step: 0.5 },
          { t: 'b', n: 'Entities Too', k: 'entities', v: true }
        ],
        apply(ctx, cfg) {
          if (cfg.onClick && !ctx.bridge.physicalLmb) {
            return;
          }

          strike(ctx, cfg, 'reach');
        }
      },
      {
        id: 'hitbox',
        name: 'HitBox',
        desc: 'Inflates target hitboxes.',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Scale', k: 'scale', v: 1.6, min: 1, max: 4, step: 0.1 },
          { t: 's', n: 'Range', k: 'range', v: 8, min: 2, max: 32, step: 1 },
          { t: 'b', n: 'Grow Height', k: 'growH', v: true },
          { t: 'b', n: 'Grow Width', k: 'growW', v: false },
          { t: 'b', n: 'Restore On Disable', k: 'restore', v: true }
        ],
        apply(ctx, cfg) {
          const game = ctx.bridge.getGame();

          if (!game) {
            return;
          }

          for (const actor of ctx.actors) {
            const entity = actor.__e;
            if (!entity) {
              continue;
            }

            if (cfg.growH) {
              const base = entity.__erosclientBaseH || (entity.__erosclientBaseH = Number(entity.h) || 1.8);
              entity.h = base * (Number(cfg.scale) || 1.6);
            }

            if (cfg.growW && Array.isArray(entity.parts)) {
              const base = entity.__erosclientBaseParts || (entity.__erosclientBaseParts = entity.parts.map((part) => JSON.parse(JSON.stringify(part))));

              entity.parts.forEach((part, index) => {
                const origin = base[index];
                if (!origin || !part) {
                  return;
                }

                for (const key of ['a', 'b']) {
                  if (Array.isArray(part[key]) && Array.isArray(origin[key])) {
                    part[key][0] = origin[key][0] * cfg.scale;
                    part[key][2] = origin[key][2] * cfg.scale;
                  }
                }
              });
            }
          }
        },
        onReset(bridge) {
          const game = bridge.getGame();

          if (!game || !Array.isArray(game.entities)) {
            return;
          }

          for (const entity of game.entities) {
            if (!entity) {
              continue;
            }

            if (entity.__erosclientBaseH) {
              entity.h = entity.__erosclientBaseH;
            }

            if (entity.__erosclientBaseParts) {
              entity.parts = entity.__erosclientBaseParts;
            }
          }
        }
      },
      {
        id: 'antibot',
        name: 'AntiBot',
        desc: 'Filters out non-player and stationary entities.',
        defaultOn: true,
        settings: [
          { t: 'b', n: 'Require Movement', k: 'needMove', v: true },
          { t: 's', n: 'Stationary Ms', k: 'stillMs', v: 1500, min: 200, max: 10000, step: 100 },
          { t: 's', n: 'Min Health', k: 'minHealth', v: 0, min: 0, max: 40, step: 1 },
          { t: 'b', n: 'Ignore Named', k: 'ignoreNamed', v: false },
          { t: 'b', n: 'Ignore Invisible', k: 'ignoreInvisible', v: true }
        ],
        providers: true,
        apply(ctx, cfg) {
          track(ctx);
          const now = performance.now();
          const list = [];

          for (const actor of ctx.actors) {
            const entity = actor.__e;
            if (!entity) {
              continue;
            }

            const record = history.get(entity);

            if (cfg.needMove && record && now - record.movedAt > (Number(cfg.stillMs) || 1500)) {
              continue;
            }

            if (cfg.minHealth && Number(actor.health) < Number(cfg.minHealth)) {
              continue;
            }

            if (cfg.ignoreInvisible && entity.invisible) {
              continue;
            }

            if (cfg.ignoreNamed && typeof entity.name === 'string' && entity.name.length) {
              continue;
            }

            list.push(entity);
          }

          ctx.bridge.provide('antibot', { valid: list, at: now });
        }
      },
      {
        id: 'criticals',
        name: 'Criticals',
        desc: 'Forces critical hits on every attack.',
        defaultOn: false,
        settings: [
          { t: 'e', n: 'Mode', k: 'mode', v: 'Packet', vals: ['Packet', 'Jump', 'Fall'] },
          { t: 's', n: 'Fall Strength', k: 'strength', v: 0.12, min: 0.05, max: 1, step: 0.01 },
          { t: 'b', n: 'Only On Target', k: 'onlyTarget', v: true },
          { t: 'b', n: 'Restore Velocity', k: 'restore', v: true }
        ],
        apply(ctx, cfg) {
          const player = ctx.player;

          if (!player || !player.vel) {
            return;
          }

          if (cfg.onlyTarget) {
            const game = ctx.bridge.getGame();
            if (!game || !game.targetEntity) {
              return;
            }
          }

          if (cfg.mode === 'Jump') {
            const game = ctx.bridge.getGame();
            if (game && game.keys && player.onGround) {
              game.keys.Space = true;
            }

            return;
          }

          // Packet / Fall：伪造一个向下的瞬时速度，命中引擎的暴击判定
          // （引擎条件：attackStrength > .9 && vel[1] < -.05 && !onGround && !inWater）
          if (Number(player.vel[1]) > -0.06) {
            player.__erosclientBaseVy = Number(player.vel[1]) || 0;
            player.vel[1] = -(Number(cfg.strength) || 0.12);
          }
        },
        onReset(bridge) {
          const player = bridge.getPlayer();

          if (player && player.vel && player.__erosclientBaseVy !== undefined) {
            player.vel[1] = player.__erosclientBaseVy;
          }
        }
      },
      {
        id: 'backtrack',
        name: 'BackTrack',
        desc: 'Uses delayed positions for hit checks.',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Delay Ms', k: 'delay', v: 150, min: 50, max: 800, step: 10 },
          { t: 's', n: 'Range', k: 'range', v: 5, min: 2, max: 12, step: 0.5 },
          { t: 'b', n: 'Show Trail', k: 'trail', v: true },
          { t: 'b', n: 'Only While Aiming', k: 'aiming', v: false }
        ],
        apply(ctx, cfg) {
          track(ctx);

          if (cfg.aiming && !ctx.bridge.physicalRmb) {
            return;
          }

          const now = performance.now();
          const delay = Number(cfg.delay) || 150;
          const snapshot = [];

          for (const actor of ctx.actors) {
            const record = history.get(actor.__e);
            if (!record) {
              continue;
            }

            const wanted = now - delay;
            let pick = record.samples[0];

            for (const sample of record.samples) {
              if (sample.at <= wanted) {
                pick = sample;
              }
            }

            if (pick) {
              snapshot.push({ id: actor.__e.netId || 0, x: pick.x, y: pick.y, z: pick.z });
            }
          }

          ctx.bridge.provide('backtrack', { positions: snapshot, at: now });
        }
      },
      {
        id: 'forwardtrack',
        name: 'ForwardTrack',
        desc: 'Predicts target movement for lead aiming.',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Lead Ms', k: 'lead', v: 100, min: 0, max: 500, step: 10 },
          { t: 's', n: 'Range', k: 'range', v: 12, min: 2, max: 64, step: 1 },
          { t: 'b', n: 'Auto Aim', k: 'aim', v: true },
          { t: 's', n: 'Aim Smooth', k: 'smooth', v: 5, min: 1, max: 20, step: 1 },
          { t: 'e', n: 'Aim Point', k: 'point', v: 'Head', vals: ['Head', 'Chest', 'Feet'] }
        ],
        apply(ctx, cfg, dt) {
          track(ctx);

          const lead = (Number(cfg.lead) || 100) / 1000;
          let best = null;
          let bestDistance = Number(cfg.range) || 12;

          for (const actor of ctx.actors) {
            if (!pass(ctx, actor, cfg)) {
              continue;
            }

            const record = history.get(actor.__e);
            if (!record || record.samples.length < 2) {
              continue;
            }

            const last = record.samples[record.samples.length - 1];
            const prev = record.samples[record.samples.length - 2];
            const span = Math.max(1, last.at - prev.at);
            const vx = (last.x - prev.x) / span;
            const vy = (last.y - prev.y) / span;
            const vz = (last.z - prev.z) / span;
            const point = {
              x: last.x + vx * lead * 1000,
              y: last.y + vy * lead * 1000,
              z: last.z + vz * lead * 1000
            };

            const distance = K.tools.distance(ctx.player, point);

            if (distance < bestDistance) {
              bestDistance = distance;
              best = point;
            }
          }

          if (best) {
            ctx.bridge.provide('forwardtrack', { point: best });

            if (cfg.aim) {
              const offset = cfg.point === 'Chest' ? 1.2 : cfg.point === 'Feet' ? 0.2 : 1.6;
              K.tools.aimAt(ctx.bridge, ctx.player, { x: best.x, y: best.y + offset, z: best.z }, cfg.smooth, dt);
            }
          }
        }
      },
      {
        id: 'guntweaks',
        name: 'GunTweaks',
        desc: 'Ammo, recoil, spread and damage overrides for the weapon mod.',
        defaultOn: false,
        settings: [
          { t: 'b', n: 'Infinite Ammo', k: 'inf', v: true },
          { t: 'b', n: 'No Recoil', k: 'recoil', v: true },
          { t: 'b', n: 'No Spread', k: 'spread', v: true },
          { t: 'b', n: 'One Shot', k: 'oneshot', v: false },
          { t: 's', n: 'Damage Scale', k: 'damage', v: 1, min: 1, max: 20, step: 0.5 },
          { t: 'b', n: 'Unlock Attachments', k: 'attachments', v: false }
        ],
        apply(api, cfg) {
          const XZ = window.XZ || self.XZ;

          if (!XZ || typeof XZ.cheat !== 'function') {
            return;
          }

          /* 用游戏侧暴露的共享 state（ext/erosclient-game.js 的 ensureCheatState）：
             ＊它负责保存原始函数并覆写 cheat/cheatSrc/cheatOf 三入口；
             * 这里只写字段，避免与 NoSpread 各写一套互相顶掉。 */
          const shared = (typeof window.__erosclientCheat === 'function') ? window.__erosclientCheat() : null;

          if (!shared) {
            if (!XZ.__erosclientCheat) {
              XZ.__erosclientCheat = {
                cheat: XZ.cheat,
                cheatSrc: XZ.cheatSrc,
                cheatOf: XZ.cheatOf,
                kick: XZ.kick,
                state: {}
              };
              XZ.cheatSrc = () => XZ.__erosclientCheat.state;
              XZ.cheatOf = () => XZ.__erosclientCheat.state;
              XZ.cheat = (world, key) => Boolean(XZ.__erosclientCheat.state[key]);
            }
          }

          const state = shared || XZ.__erosclientCheat.state;

          state.inf = Boolean(cfg.inf);
          state.norecoil = Boolean(cfg.recoil);
          state.nospread = Boolean(cfg.spread);
          state.oneshot = Boolean(cfg.oneshot);

          if (cfg.recoil && typeof XZ.kick === 'function') {
            XZ.kick = () => {};
          } else if (XZ.__erosclientCheat && XZ.__erosclientCheat.kick) {
            XZ.kick = XZ.__erosclientCheat.kick;
          }

          if (cfg.attachments && XZ.skins) {
            api.bridge.provide('guntweaks', { state, at: performance.now() });
          }
        },
        onReset() {
          const XZ = window.XZ || self.XZ;

          if (!XZ || !XZ.__erosclientCheat) {
            return;
          }

          XZ.cheat = XZ.__erosclientCheat.cheat;
          XZ.cheatSrc = XZ.__erosclientCheat.cheatSrc;
          XZ.cheatOf = XZ.__erosclientCheat.cheatOf;

          if (XZ.__erosclientCheat.state) {
            XZ.__erosclientCheat.state.inf = false;
            XZ.__erosclientCheat.state.norecoil = false;
            XZ.__erosclientCheat.state.nospread = false;
            XZ.__erosclientCheat.state.oneshot = false;
          }

          if (XZ.__erosclientCheat.kick) {
            XZ.kick = XZ.__erosclientCheat.kick;
          }
        }
      },
      {
        id: 'bulletpredict',
        name: 'BulletPredict',
        desc: 'Shifts target hitboxes to their predicted position before the hit resolves.',
        settings: [
          { t: 's', n: 'Lead Ms', k: 'lead', v: 120, min: 0, max: 400, step: 5 },
          { t: 's', n: 'Range', k: 'range', v: 16, min: 2, max: 64, step: 1 },
          { t: 's', n: 'Max Lead', k: 'maxLead', v: 3, min: 0.2, max: 8, step: 0.1 },
          { t: 's', n: 'CPS', k: 'cps', v: 12, min: 1, max: 20, step: 1 },
          { t: 'b', n: 'Vertical Lead', k: 'vertical', v: true },
          { t: 'b', n: 'Only Moving Targets', k: 'moving', v: true },
          { t: 'b', n: 'Through Walls', k: 'walls', v: false },
          { t: 'b', n: 'Draw Marker', k: 'marker', v: true }
        ],
        apply(api, cfg) {
          track(api);

          const now = performance.now();
          const leadSec = (Number(cfg.lead) || 120) / 1000;
          const maxLead = Number(cfg.maxLead) || 3;
          const markers = [];
          const shifted = [];

          for (const actor of api.actors) {
            const entity = actor.__e;

            if (!entity || entity.dead) {
              continue;
            }

            // 上一 tick 没还原的，先兜底还原，避免叠加
            if (entity.__bpBase) {
              entity.pos = entity.__bpBase;
              delete entity.__bpBase;
            }

            if (!pass(api, actor, cfg)) {
              continue;
            }

            const record = history.get(entity);

            if (!record || record.samples.length < 2) {
              continue;
            }

            const last = record.samples[record.samples.length - 1];
            const prev = record.samples[record.samples.length - 2];
            const span = Math.max(1, last.at - prev.at);
            let vx = (last.x - prev.x) / span * 1000;
            let vy = (last.y - prev.y) / span * 1000;
            let vz = (last.z - prev.z) / span * 1000;

            if (!cfg.vertical) {
              vy = 0;
            }

            const speed = Math.hypot(vx, vy, vz);

            if (cfg.moving && speed < 0.4) {
              continue;
            }

            let lx = vx * leadSec;
            let ly = vy * leadSec;
            let lz = vz * leadSec;
            const length = Math.hypot(lx, ly, lz);

            if (length > maxLead) {
              const scale = maxLead / length;
              lx *= scale;
              ly *= scale;
              lz *= scale;
            }

            if (length < 0.02) {
              continue;
            }

            // 引擎的命中判定读 entity.pos，把命中盒临时挪到预判点，
            // tick 结束立刻还原，所以渲染看不到这一帧的位移
            const base = [actor.pos.x, actor.pos.y, actor.pos.z];
            entity.__bpBase = base;
            entity.pos = [base[0] + lx, base[1] + ly, base[2] + lz];
            shifted.push(entity);

            if (cfg.marker) {
              markers.push({ x: base[0] + lx, y: base[1] + ly, z: base[2] + lz, distance: speed });
            }
          }

          api.bridge.provide('bulletpredict', { shifted: shifted.length, markers, at: now });

          if (shifted.length) {
            strike(api, cfg, 'bulletpredict');
          }
        },
        applyAfter(api) {
          for (const actor of api.actors) {
            const entity = actor.__e;

            if (entity && entity.__bpBase) {
              entity.pos = entity.__bpBase;
              delete entity.__bpBase;
            }
          }
        },
        onReset(bridge) {
          const game = bridge.getGame();

          if (!game || !Array.isArray(game.entities)) {
            return;
          }

          for (const entity of game.entities) {
            if (entity && entity.__bpBase) {
              entity.pos = entity.__bpBase;
              delete entity.__bpBase;
            }
          }
        }
      }
    ]
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Combat/Extension.js')}catch(_){};__SX_ERRS.push('SEG@modules/Combat/Extension.js: '+(_e&&_e.message));}

/* ===== modules/Player/Extension.js ===== */
try{

/*
 * Player 扩展包
 *
 * ESP2D 的两部分分工：
 *   游戏 iframe 内（apply）算世界坐标 → 投影到 NDC → postMessage 给父页
 *   外层页（render）拿到 NDC → 转屏幕像素 → 画到 core 的 HUD canvas
 * 这样绘制不进游戏渲染管线，对游戏帧率零影响。
 */
(() => {
  'use strict';

  const K = window.ErosClientKit;
  if (!K) {
    return;
  }

  const CHANNEL = 'erosclient-player';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const PARENT_ORIGIN = 'https://www.bilibili.com';
  const ESP_CHANNEL = 'erosclient-esp';

  const inGame = K.inGameFrame();
  const espState = { boxes: [], names: [], at: 0 };

  if (!inGame) {
    window.addEventListener('message', (event) => {
      if (event.origin !== GAME_ORIGIN) {
        return;
      }

      const data = event.data;

      if (!data || data.channel !== ESP_CHANNEL || data.type !== 'frame') {
        return;
      }

      espState.boxes = Array.isArray(data.boxes) ? data.boxes : [];
      espState.names = Array.isArray(data.names) ? data.names : [];
      espState.at = performance.now();
    });
  }

  // ---------------------------------------------------------------------------
  // ESP2D 绘制（外层页）
  // ---------------------------------------------------------------------------

  function drawEsp2D(cfg) {
    if (performance.now() - espState.at > 500) {
      return;
    }

    const width = typeof W === 'number' ? W : window.innerWidth;
    const height = typeof H === 'number' ? H : window.innerHeight;
    const color = [cfg.red ? 255 : 60, cfg.green ? 255 : 255, cfg.blue ? 255 : 110];

    for (const box of espState.boxes) {
      if (!box) {
        continue;
      }

      if (box.distance > cfg.maxDistance) {
        continue;
      }

      const x = (box.x * 0.5 + 0.5) * width;
      const y = (1 - (box.y * 0.5 + 0.5)) * height;
      const h = Math.max(6, box.height * height);
      const w = h * (cfg.ratio || 0.45);
      const left = x - w / 2;
      const top = y - h / 2;

      if (left + w < 0 || left > width || top + h < 0 || top > height) {
        continue;
      }

      if (typeof fillRR === 'function') {
        fillRR(left, top, w, h, 0, color, cfg.alpha / 100, 0);
        rrPath(left, top, w, h, 0, 0);
        ctx.lineWidth = 1;
        ctx.strokeStyle = `rgba(${color[0]},${color[1]},${color[2]},${Math.min(1, cfg.alpha / 60)})`;
        ctx.stroke();
      }

      if (cfg.health && typeof box.health === 'number') {
        const barW = 2;
        const ratio = Math.max(0, Math.min(1, box.health / 20));

        if (typeof fillRR === 'function') {
          fillRR(left - barW - 2, top, barW, h, 0, [30, 30, 30], 0.6, 0);
          fillRR(left - barW - 2, top + h * (1 - ratio), barW, h * ratio, 0, [90, 255, 120], 0.9, 0);
        }
      }

      if (cfg.name && box.name && typeof text === 'function') {
        text(x - tw(box.name, 10, true) / 2, top - 12, box.name, color, cfg.alpha / 100, true, true, 10);
      }

      if (cfg.distanceText && typeof text === 'function') {
        const label = `${Math.round(box.distance)}m`;
        text(x - tw(label, 9) / 2, top + h + 2, label, [220, 220, 220], cfg.alpha / 100, true, false, 9);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 游戏侧辅助
  // ---------------------------------------------------------------------------

  function keysOf(api) {
    const game = api.bridge.getGame();
    return game && game.keys ? game.keys : null;
  }

  K.define({
    channel: CHANNEL,
    category: 'Player',
    modules: [
            {
        id: 'midclick',
        name: 'MidClick Action',
        desc: 'Binds an action to the middle mouse button.',
        settings: [
          { t: 'e', n: 'Action', k: 'action', v: 'Drop Item', vals: ['Drop Item', 'Use Item', 'Attack', 'Jump', 'None'] },
          { t: 'b', n: 'Require Target', k: 'needTarget', v: false },
          { t: 's', n: 'Cooldown Ms', k: 'cooldown', v: 200, min: 0, max: 2000, step: 50 }
        ],
        apply(api, cfg) {
          const state = api.bridge.getFeature('midclick') || { at: 0 };
          const now = performance.now();
          const held = api.input && api.input.held('Mouse1');

          if (!held) {
            return;
          }

          if (now - state.at < (Number(cfg.cooldown) || 200)) {
            return;
          }

          state.at = now;
          api.bridge.provide('midclick', state);

          const game = api.bridge.getGame();
          const keys = keysOf(api);

          if (!game || !keys) {
            return;
          }

          if (cfg.action === 'Jump') {
            keys.Space = true;
            return;
          }

          if (cfg.action === 'Attack') {
            if (cfg.needTarget && !game.targetEntity) {
              return;
            }

            if (game.targetEntity && typeof game.attack === 'function') {
              game.attack(game.targetEntity);
            }

            return;
          }

          if (cfg.action === 'Drop Item' || cfg.action === 'Use Item') {
            keys.KeyQ = true;
          }
        }
      },
      {
        id: 'derp',
        name: 'Derp',
        desc: 'Continuously jitters the camera.',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Yaw Range', k: 'yawRange', v: 25, min: 0, max: 180, step: 1 },
          { t: 's', n: 'Pitch Range', k: 'pitchRange', v: 10, min: 0, max: 90, step: 1 },
          { t: 's', n: 'Speed', k: 'speed', v: 6, min: 0.5, max: 30, step: 0.5 },
          { t: 'e', n: 'Pattern', k: 'pattern', v: 'Random', vals: ['Random', 'Spin', 'Twitch'] },
          { t: 'b', n: 'Only When Idle', k: 'idle', v: false }
        ],
        apply(api, cfg, dt) {
          const player = api.player;

          if (!player) {
            return;
          }

          const state = api.bridge.getFeature('derp') || { phase: Math.random() * Math.PI * 2 };
          const speed = Number(cfg.speed) || 6;
          state.phase += dt * speed;
          api.bridge.provide('derp', state);

          const yawRange = (Number(cfg.yawRange) || 25) * Math.PI / 180;
          const pitchRange = (Number(cfg.pitchRange) || 10) * Math.PI / 180;

          if (cfg.pattern === 'Spin') {
            player.yaw += dt * speed;
            return;
          }

          if (cfg.pattern === 'Twitch') {
            player.yaw += (Math.random() - 0.5) * yawRange;
            player.pitch = api.bridge.clamp(player.pitch + (Math.random() - 0.5) * pitchRange, -1.5, 1.5);
            return;
          }

          player.yaw += Math.sin(state.phase) * yawRange * dt;
          player.pitch = api.bridge.clamp(player.pitch + Math.sin(state.phase * 1.7) * pitchRange * dt, -1.5, 1.5);
        }
      },
      {
        id: 'timer',
        name: 'Timer',
        desc: 'Scales local time-based simulation.',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Speed', k: 'speed', v: 1.2, min: 0.2, max: 5, step: 0.05 },
          { t: 'b', n: 'Attack Cooldown', k: 'attack', v: true },
          { t: 'b', n: 'World Time', k: 'world', v: false },
          { t: 'b', n: 'Restore On Disable', k: 'restore', v: true }
        ],
        apply(api, cfg) {
          const game = api.bridge.getGame();

          if (!game) {
            return;
          }

          const speed = Number(cfg.speed) || 1.2;

          if (cfg.attack && Number.isFinite(game.attackCd)) {
            game.__erosclientTickScale = speed;
          }

          if (cfg.world && Number.isFinite(game.worldTime)) {
            game.worldTime += (speed - 1) * 0.2;
          }
        },
        onReset(bridge) {
          const game = bridge.getGame();

          if (game) {
            game.__erosclientTickScale = undefined;
          }
        }
      },
      {
        id: 'autodisconnect',
        name: 'AutoDisconnect',
        desc: 'Leaves the match on dangerous conditions.',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Health Threshold', k: 'health', v: 6, min: 1, max: 20, step: 0.5 },
          { t: 's', n: 'Enemy Range', k: 'enemyRange', v: 6, min: 1, max: 32, step: 0.5 },
          { t: 's', n: 'Enemy Count', k: 'enemyCount', v: 2, min: 1, max: 10, step: 1 },
          { t: 'b', n: 'Disconnect On Health', k: 'useHealth', v: true },
          { t: 'b', n: 'Disconnect On Enemies', k: 'useEnemies', v: false },
          { t: 'b', n: 'Only Multiplayer', k: 'onlineOnly', v: true }
        ],
        apply(api, cfg) {
          const game = api.bridge.getGame();
          const player = api.player;

          if (!game || !player) {
            return;
          }

          if (cfg.onlineOnly && !game.net && !game.p2pHost && !game.p2pGuest) {
            return;
          }

          let reason = '';

          if (cfg.useHealth && Number(player.health) <= (Number(cfg.health) || 6)) {
            reason = 'low health';
          }

          if (!reason && cfg.useEnemies) {
            let count = 0;

            for (const actor of api.actors) {
              if (!api.bridge.isEnemy(actor, player)) {
                continue;
              }

              if (K.tools.distance(player, actor.pos) <= (Number(cfg.enemyRange) || 6)) {
                count += 1;
              }
            }

            if (count >= (Number(cfg.enemyCount) || 2)) {
              reason = 'enemies nearby';
            }
          }

          if (!reason) {
            return;
          }

          const quit = game.quit || game.disconnect || game.leaveWorld;

          if (typeof quit === 'function') {
            try {
              quit.call(game, reason);
            } catch {

            }
          }
        }
      },
      {
        id: 'norotate',
        name: 'No Rotate',
        desc: 'Cancels forced server-side rotation.',
        defaultOn: false,
        settings: [
          { t: 'b', n: 'Keep Yaw', k: 'yaw', v: true },
          { t: 'b', n: 'Keep Pitch', k: 'pitch', v: true },
          { t: 's', n: 'Tolerance', k: 'tolerance', v: 0.05, min: 0.001, max: 1, step: 0.001 },
          { t: 'b', n: 'Only In Combat', k: 'combat', v: false }
        ],
        apply(api, cfg) {
          const player = api.player;

          if (!player) {
            return;
          }

          const state = api.bridge.getFeature('norotate') || { yaw: player.yaw, pitch: player.pitch };
          const tolerance = Number(cfg.tolerance) || 0.05;
          const dYaw = Math.abs(player.yaw - state.yaw);
          const dPitch = Math.abs(player.pitch - state.pitch);

          if (dYaw > tolerance || dPitch > tolerance) {
            if (cfg.yaw) {
              player.yaw = state.yaw;
            }

            if (cfg.pitch) {
              player.pitch = state.pitch;
            }

            return;
          }

          state.yaw = player.yaw;
          state.pitch = player.pitch;
          api.bridge.provide('norotate', state);
        }
      },
      {
        id: 'teams',
        name: 'Teams',
        desc: 'Marks teammates so other modules skip them.',
        defaultOn: true,
        settings: [
          { t: 'b', n: 'Engine Teams', k: 'engine', v: true },
          { t: 'b', n: 'Ignore Team', k: 'ignore', v: true },
          { t: 'e', n: 'Ally Filter', k: 'allyMode', v: 'Team', vals: ['Off', 'Team'] },
          { t: 'b', n: 'Same Prefix', k: 'samePrefix', v: false },
          { t: 'b', n: 'Use Names', k: 'useNames', v: true }
        ],
        apply(api, cfg) {
          const game = api.bridge.getGame();
          const me = game && game.player ? game.player : null;
          const mg = game && game.mg ? game.mg : null;
          const who = mg && mg.who && typeof mg.who.get === 'function' ? mg.who : null;
          const friends = api.bridge.getFeature('friends');
          const names = new Set(friends && Array.isArray(friends.names) ? friends.names : []);
          const myName = me && typeof me.name === 'string' ? me.name : '';
          // 名字带颜色码 / 大小写不一致时 who.get(name) 直接取不到，队伍表就白建了，
          // myTeam 永远 null，allies 永远空 —— 外面看就是"Teams 模块没用"。
          const normN = (v) => String(v === undefined || v === null ? '' : v)
            .replace(/\u00a7./g, '')
            .replace(/[^0-9A-Za-z_\u4e00-\u9fa5]/g, '')
            .toLowerCase();
          const teamOf = (nm) => {
            if (!who || !nm) {
              return undefined;
            }

            const direct = who.get(nm);

            if (direct !== undefined && direct !== null) {
              return direct;
            }

            const key = normN(nm);

            if (!key) {
              return undefined;
            }

            try {
              for (const pair of who) {
                if (normN(pair[0]) === key) {
                  return pair[1];
                }
              }
            } catch (_) {}

            return undefined;
          };
          const myTeam = teamOf(myName);

          if (String(cfg.allyMode || 'Team') === 'Off') {
            const empty = { allies: [], myTeam: null, at: performance.now() };

            api.bridge.provide('teams', empty);

            try {
              window.__erosclientUiTeams = empty;
            } catch (_) {}

            return;
          }

          const head = cfg.samePrefix && myName ? myName.split(/[_\-|]/)[0].toLowerCase() : '';
          const myTeamId = teamOf(myName);
          const list = [];

          for (const actor of api.actors) {
            const entity = actor.__e;

            if (!entity) {
              continue;
            }

            const name = typeof entity.name === 'string' ? entity.name : '';
            let ally = false;

            if (!ally && cfg.engine !== false && who && myTeamId !== undefined && myTeamId !== null && name) {
              const tid = teamOf(name);

              if (tid !== undefined && tid !== null && tid === myTeamId) {
                ally = true;
              }
            }

            if (!ally && cfg.useNames && name && names.has(name)) {
              ally = true;
            }

            if (!ally && head && name && name.split(/[_\-|]/)[0].toLowerCase() === head) {
              ally = true;
            }

            if (ally && cfg.ignore !== false) {
              list.push(entity);
            }
          }

          const payload = {
            allies: list.map((e) => (e && typeof e.name === 'string' ? e.name : '')),
            myTeam: myTeam === undefined ? null : myTeam,
            at: performance.now()
          };

          api.bridge.provide('teams', payload);

          try {
            window.__erosclientUiTeams = payload;
          } catch (_) {}
        }
      },
      {
        id: 'freecam',
        name: 'FreeCam',
        desc: 'Detaches the camera from the body.',
        defaultOn: false,
        settings: [
          { t: 'e', n: 'Mode', k: 'mode', v: 'Third Person', vals: ['Third Person', 'Orbit', 'Fixed'] },
          { t: 's', n: 'Distance', k: 'distance', v: 3, min: 0.5, max: 16, step: 0.5 },
          { t: 's', n: 'Height', k: 'height', v: 0.4, min: -2, max: 4, step: 0.1 },
          { t: 'b', n: 'Ignore Walls', k: 'walls', v: true },
          { t: 'b', n: 'Restore On Disable', k: 'restore', v: true }
        ],
        apply(api, cfg) {
          const game = api.bridge.getGame();

          if (!game) {
            return;
          }

          if (game.__erosclientPerspective === undefined) {
            game.__erosclientPerspective = Number(game.perspective) || 0;
          }

          if (cfg.mode === 'Fixed') {
            game.perspective = 0;
            return;
          }

          game.perspective = 2;
          game.__erosclientFreeCamDistance = Number(cfg.distance) || 3;
          game.__erosclientFreeCamHeight = Number(cfg.height) || 0.4;
        },
        onReset(bridge) {
          const game = bridge.getGame();

          if (game && game.__erosclientPerspective !== undefined) {
            game.perspective = game.__erosclientPerspective;
          }
        }
      },
      {
        id: 'surround',
        name: 'Surround',
        desc: 'Places blocks around the player.',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Radius', k: 'radius', v: 1, min: 1, max: 3, step: 1 },
          { t: 's', n: 'Delay Ms', k: 'delay', v: 60, min: 0, max: 500, step: 10 },
          { t: 'b', n: 'Only In Combat', k: 'combat', v: true },
          { t: 'b', n: 'Hold Sneak', k: 'sneak', v: true },
          { t: 'e', n: 'Block Source', k: 'source', v: 'Hotbar', vals: ['Hotbar', 'Offhand', 'Any'] }
        ],
        apply(api, cfg) {
          const game = api.bridge.getGame();
          const player = api.player;

          if (!game || !player) {
            return;
          }

          if (cfg.combat && !game.targetEntity) {
            return;
          }

          const place = game.placeBlock || game.place || game.useBlock;

          if (typeof place !== 'function') {
            // 引擎未暴露放置接口：本模块保持静默，不做假动作
            return;
          }

          const state = api.bridge.getFeature('surround') || { at: 0 };
          const now = performance.now();

          if (now - state.at < (Number(cfg.delay) || 60)) {
            return;
          }

          state.at = now;
          api.bridge.provide('surround', state);

          if (cfg.sneak) {
            const keys = keysOf(api);
            if (keys) {
              keys.ShiftLeft = true;
            }
          }

          const radius = Number(cfg.radius) || 1;
          const baseX = Math.floor(player.pos.x);
          const baseY = Math.floor(player.pos.y);
          const baseZ = Math.floor(player.pos.z);

          for (let dx = -radius; dx <= radius; dx += 1) {
            for (let dz = -radius; dz <= radius; dz += 1) {
              if (Math.abs(dx) !== radius && Math.abs(dz) !== radius) {
                continue;
              }

              try {
                place.call(game, baseX + dx, baseY, baseZ + dz);
              } catch {

              }
            }
          }
        }
      }
    ]
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Player/Extension.js')}catch(_){};__SX_ERRS.push('SEG@modules/Player/Extension.js: '+(_e&&_e.message));}

/* ===== modules/Movement/Extension.js ===== */
try{

/*
 * Movement 扩展包
 *
 * PotatoEpic 的移动由引擎在 Game.tick() 内结算，所以速度类模块统一挂在
 * applyAfter（tick 之后）改写 player.vel / keys，否则会被引擎覆盖。
 *
 * 字段依据（来自引擎源码反编译）：player.vel[3]、player.onGround、player.flying、
 * player.inWater、player.sprinting、game.keys[code]。
 */
(() => {
  'use strict';

  const K = window.ErosClientKit;
  if (!K) {
    return;
  }

  const CHANNEL = 'erosclient-movement';

  function keysOf(ctx) {
    const game = ctx.bridge.getGame();
    return game && game.keys ? game.keys : null;
  }

  /** 按 WASD 输入求期望的水平方向（单位向量） */
  function inputDir(ctx, player) {
    const keys = keysOf(ctx);

    if (!keys) {
      return { x: 0, z: 0, active: false };
    }

    const yaw = Number(player.yaw) || 0;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    let x = 0;
    let z = 0;

    if (keys.KeyW) {
      x += fx;
      z += fz;
    }

    if (keys.KeyS) {
      x -= fx;
      z -= fz;
    }

    if (keys.KeyD) {
      x += rx;
      z += rz;
    }

    if (keys.KeyA) {
      x -= rx;
      z -= rz;
    }

    const length = Math.hypot(x, z);

    if (length < 1e-4) {
      return { x: 0, z: 0, active: false };
    }

    return { x: x / length, z: z / length, active: true };
  }

  function ensureVel(player) {
    if (!Array.isArray(player.vel)) {
      return null;
    }

    return player.vel;
  }

  /** 把水平速度设成固定值 */
  function setHorizontal(player, dir, speed) {
    const vel = ensureVel(player);

    if (!vel) {
      return;
    }

    if (!dir.active) {
      return;
    }

    vel[0] = dir.x * speed;
    vel[2] = dir.z * speed;
  }

  K.define({
    channel: CHANNEL,
    category: 'Movement',
    modules: [
      {
        id: 'fly',
        name: 'Fly',
        desc: 'Enables flight with configurable speed.',
        keyCode: 'KeyF',
        keyLabel: 'f',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Speed', k: 'speed', v: 6, min: 0.5, max: 30, step: 0.5 },
          { t: 's', n: 'Vertical', k: 'vertical', v: 4, min: 0, max: 20, step: 0.5 },
          { t: 'e', n: 'Mode', k: 'mode', v: 'Motion', vals: ['Motion', 'Vanilla', 'Glide'] },
          { t: 'b', n: 'Anti Kick', k: 'antiKick', v: true },
          { t: 'b', n: 'Disable In Water', k: 'noWater', v: false },
          { t: 'b', n: 'Auto Disable On Damage', k: 'autoOff', v: false }
        ],
        apply(ctx, cfg) {
          const player = ctx.player;

          if (!player) {
            return;
          }

          if (cfg.noWater && player.inWater) {
            return;
          }

          player.__erosclientFlyBase = player.__erosclientFlyBase || Number(player.flying) || 0;
          player.flying = true;
        },
        applyAfter(ctx, cfg) {
          const player = ctx.player;
          const vel = ensureVel(player);

          if (!vel || player.dead) {
            return;
          }

          if (cfg.mode === 'Glide') {
            if (Number(vel[1]) < 0) {
              vel[1] = -0.08;
            }

            return;
          }

          const dir = inputDir(ctx, player);
          setHorizontal(player, dir, Number(cfg.speed) || 6);

          const keys = keysOf(ctx);
          const up = keys && (keys.Space || keys.KeyE);
          const down = keys && (keys.ShiftLeft || keys.ShiftRight || keys.KeyQ);
          const vertical = Number(cfg.vertical) || 4;

          if (cfg.mode === 'Vanilla') {
            if (up) {
              vel[1] = vertical;
            } else if (down) {
              vel[1] = -vertical;
            }

            return;
          }

          if (up) {
            vel[1] = vertical;
          } else if (down) {
            vel[1] = -vertical;
          } else {
            vel[1] = 0;
          }

          if (cfg.antiKick && player.onGround && vel[1] > 0) {
            vel[1] = Math.min(vel[1], 0.42);
          }
        },
        onReset(bridge) {
          const player = bridge.getPlayer();

          if (player && player.__erosclientFlyBase !== undefined) {
            player.flying = Boolean(player.__erosclientFlyBase);
          }
        }
      },
      {
        id: 'speed',
        name: 'Speed',
        desc: 'Increases movement speed.',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Speed', k: 'speed', v: 7, min: 1, max: 30, step: 0.2 },
          { t: 'e', n: 'Mode', k: 'mode', v: 'Fixed', vals: ['Fixed', 'Multiply'] },
          { t: 's', n: 'Multiplier', k: 'multiplier', v: 1.8, min: 1, max: 5, step: 0.1 },
          { t: 'b', n: 'Only On Ground', k: 'ground', v: false },
          { t: 'b', n: 'In Water Too', k: 'water', v: true }
        ],
        applyAfter(ctx, cfg) {
          const player = ctx.player;

          if (!player || player.dead) {
            return;
          }

          if (cfg.ground && !player.onGround) {
            return;
          }

          if (!cfg.water && player.inWater) {
            return;
          }

          const dir = inputDir(ctx, player);
          const vel = ensureVel(player);

          if (!vel || !dir.active) {
            return;
          }

          if (cfg.mode === 'Multiply') {
            vel[0] *= Number(cfg.multiplier) || 1.8;
            vel[2] *= Number(cfg.multiplier) || 1.8;
            return;
          }

          setHorizontal(player, dir, Number(cfg.speed) || 7);
        }
      },
      {
        id: 'faststop',
        name: 'FastStop',
        desc: 'Instantly cancels horizontal momentum.',
        defaultOn: false,
        settings: [
          { t: 'b', n: 'Only On Ground', k: 'ground', v: true },
          { t: 's', n: 'Threshold', k: 'threshold', v: 0.05, min: 0, max: 2, step: 0.01 },
          { t: 'b', n: 'Keep When Sprinting', k: 'keepSprint', v: false }
        ],
        applyAfter(ctx, cfg) {
          const player = ctx.player;
          const vel = ensureVel(player);

          if (!vel || player.dead) {
            return;
          }

          if (cfg.ground && !player.onGround) {
            return;
          }

          if (cfg.keepSprint && player.sprinting) {
            return;
          }

          const dir = inputDir(ctx, player);

          if (dir.active) {
            return;
          }

          if (Math.hypot(vel[0], vel[2]) > (Number(cfg.threshold) || 0.05)) {
            vel[0] = 0;
            vel[2] = 0;
          }
        }
      },
      {
        id: 'bhop',
        name: 'BHop',
        desc: 'Automatically jumps on landing.',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Speed', k: 'speed', v: 7, min: 1, max: 20, step: 0.2 },
          { t: 's', n: 'Chance', k: 'chance', v: 100, min: 10, max: 100, step: 5 },
          { t: 'b', n: 'Only Forward', k: 'forward', v: true },
          { t: 'b', n: 'Boost Speed', k: 'boost', v: true }
        ],
        applyAfter(ctx, cfg) {
          const player = ctx.player;
          const keys = keysOf(ctx);

          if (!player || !keys || player.dead) {
            return;
          }

          if (!player.onGround) {
            return;
          }

          const dir = inputDir(ctx, player);

          if (cfg.forward && !dir.active) {
            return;
          }

          if (Math.random() * 100 > (Number(cfg.chance) || 100)) {
            return;
          }

          keys.Space = true;

          if (cfg.boost) {
            setHorizontal(player, dir, Number(cfg.speed) || 7);
          }
        }
      },
      {
        id: 'reversestep',
        name: 'ReverseStep',
        desc: 'Snaps down quickly to the ground.',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Speed', k: 'speed', v: 2, min: 0.5, max: 10, step: 0.1 },
          { t: 's', n: 'Max Fall', k: 'maxFall', v: 3, min: 0.5, max: 12, step: 0.5 },
          { t: 'b', n: 'Only Descending', k: 'descend', v: true }
        ],
        applyAfter(ctx, cfg) {
          const player = ctx.player;
          const vel = ensureVel(player);

          if (!vel || player.dead || player.onGround) {
            return;
          }

          if (cfg.descend && Number(vel[1]) >= 0) {
            return;
          }

          if (Math.abs(Number(vel[1])) > (Number(cfg.maxFall) || 3)) {
            return;
          }

          vel[1] = -(Number(cfg.speed) || 2);
        }
      },
      {
        id: 'airspeed',
        name: 'AirSpeed',
        desc: 'Controls horizontal speed while airborne.',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Speed', k: 'speed', v: 6, min: 0.5, max: 20, step: 0.2 },
          { t: 's', n: 'Lift', k: 'lift', v: 0, min: -2, max: 2, step: 0.05 },
          { t: 'b', n: 'Keep Momentum', k: 'keep', v: true },
          { t: 'b', n: 'Only Falling', k: 'falling', v: false }
        ],
        applyAfter(ctx, cfg) {
          const player = ctx.player;
          const vel = ensureVel(player);

          if (!vel || player.dead || player.onGround) {
            return;
          }

          if (cfg.falling && Number(vel[1]) > 0) {
            return;
          }

          const dir = inputDir(ctx, player);

          if (dir.active) {
            setHorizontal(player, dir, Number(cfg.speed) || 6);
          } else if (!cfg.keep && Math.hypot(vel[0], vel[2]) > 0.01) {
            vel[0] *= 0.98;
            vel[2] *= 0.98;
          }

          if (Number(cfg.lift)) {
            vel[1] = Number(vel[1]) + Number(cfg.lift) * 0.05;
          }
        }
      },
      {
        id: 'airjump',
        name: 'AirJump',
        desc: 'Allows jumping mid-air.',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Jump Power', k: 'power', v: 0.42, min: 0.1, max: 2, step: 0.02 },
          { t: 's', n: 'Max Jumps', k: 'maxJumps', v: 3, min: 1, max: 20, step: 1 },
          { t: 's', n: 'Cooldown Ms', k: 'cooldown', v: 300, min: 0, max: 2000, step: 50 },
          { t: 'b', n: 'Reset On Ground', k: 'reset', v: true }
        ],
        apply(ctx, cfg) {
          const player = ctx.player;
          const keys = keysOf(ctx);
          const state = ctx.bridge.getFeature('airjump') || { jumps: 0, at: 0 };

          if (!player || !keys || player.dead) {
            return;
          }

          if (cfg.reset && player.onGround) {
            state.jumps = 0;
            ctx.bridge.provide('airjump', state);
            return;
          }

          const wants = keys.Space;

          if (!wants || player.onGround) {
            return;
          }

          const now = performance.now();

          if (now - state.at < (Number(cfg.cooldown) || 300)) {
            return;
          }

          if (state.jumps >= (Number(cfg.maxJumps) || 3)) {
            return;
          }

          const vel = ensureVel(player);

          if (!vel) {
            return;
          }

          vel[1] = Number(cfg.power) || 0.42;
          state.jumps += 1;
          state.at = now;
          ctx.bridge.provide('airjump', state);
        }
      },
      {
        id: 'autowalk',
        name: 'AutoWalk',
        desc: 'Holds a movement key automatically.',
        defaultOn: false,
        settings: [
          { t: 'e', n: 'Direction', k: 'direction', v: 'Forward', vals: ['Forward', 'Back', 'Left', 'Right'] },
          { t: 'b', n: 'Sprint', k: 'sprint', v: true },
          { t: 'b', n: 'Jump', k: 'jump', v: false },
          { t: 's', n: 'Jump Interval Ms', k: 'jumpEvery', v: 800, min: 100, max: 5000, step: 100 }
        ],
        apply(ctx, cfg) {
          const keys = keysOf(ctx);

          if (!keys) {
            return;
          }

          const code = cfg.direction === 'Back' ? 'KeyS'
            : cfg.direction === 'Left' ? 'KeyA'
              : cfg.direction === 'Right' ? 'KeyD'
                : 'KeyW';

          keys[code] = true;

          if (cfg.sprint) {
            keys.ShiftLeft = true;
          }

          if (cfg.jump) {
            const state = ctx.bridge.getFeature('autowalk') || { at: 0 };
            const now = performance.now();

            if (now - state.at > (Number(cfg.jumpEvery) || 800)) {
              keys.Space = true;
              state.at = now;
              ctx.bridge.provide('autowalk', state);
            }
          }
        }
      },
      {
        id: 'noslowdown',
        name: 'NoSlowdown',
        desc: 'Removes slowdown from water, items and blocks.',
        defaultOn: false,
        settings: [
          { t: 'b', n: 'Water', k: 'water', v: true },
          { t: 'b', n: 'Cobweb', k: 'web', v: true },
          { t: 'b', n: 'Using Item', k: 'item', v: false },
          { t: 's', n: 'Restore Speed', k: 'speed', v: 0, min: 0, max: 10, step: 0.1 }
        ],
        apply(ctx, cfg) {
          const player = ctx.player;

          if (!player) {
            return;
          }

          if (cfg.water) {
            player.inWater = false;
          }

          if (cfg.web) {
            player.inWeb = false;
          }

          if (cfg.item) {
            player.usingItem = false;
          }
        },
        applyAfter(ctx, cfg) {
          if (!Number(cfg.speed)) {
            return;
          }

          const player = ctx.player;
          const dir = inputDir(ctx, player);

          if (dir.active) {
            setHorizontal(player, dir, Number(cfg.speed));
          }
        }
      },
      {
        id: 'phase',
        name: 'Phase',
        desc: 'Moves through solid blocks.',
        defaultOn: false,
        settings: [
          { t: 'e', n: 'Mode', k: 'mode', v: 'NoClip', vals: ['NoClip', 'Sneak', 'Jump'] },
          { t: 's', n: 'Speed', k: 'speed', v: 3, min: 0.5, max: 15, step: 0.5 },
          { t: 'b', n: 'Only Sneaking', k: 'sneakOnly', v: false },
          { t: 'b', n: 'Auto Disable', k: 'autoOff', v: true }
        ],
        apply(ctx, cfg) {
          const player = ctx.player;
          const keys = keysOf(ctx);

          if (!player || player.dead) {
            return;
          }

          if (cfg.sneakOnly && !(keys && keys.ShiftLeft)) {
            return;
          }

          player.noClip = true;
          player.collides = false;
        },
        applyAfter(ctx, cfg) {
          const player = ctx.player;
          const dir = inputDir(ctx, player);
          const vel = ensureVel(player);

          if (!vel || !dir.active) {
            return;
          }

          player.noClip = true;
          player.collides = false;
          setHorizontal(player, dir, Number(cfg.speed) || 3);
        },
        onReset(bridge) {
          const player = bridge.getPlayer();

          if (player) {
            player.noClip = false;
            player.collides = true;
          }
        }
      },
      {
        id: 'longjump',
        name: 'LongJump',
        desc: 'Launches the player forward.',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Power', k: 'power', v: 8, min: 1, max: 30, step: 0.5 },
          { t: 's', n: 'Upward', k: 'upward', v: 0.42, min: 0, max: 2, step: 0.02 },
          { t: 'b', n: 'Only On Ground', k: 'ground', v: true },
          { t: 's', n: 'Cooldown Ms', k: 'cooldown', v: 1000, min: 100, max: 10000, step: 100 }
        ],
        apply(ctx, cfg) {
          const player = ctx.player;

          if (!player || player.dead) {
            return;
          }

          if (cfg.ground && !player.onGround) {
            return;
          }

          const keys = keysOf(ctx);

          if (!keys || !keys.Space) {
            return;
          }

          const state = ctx.bridge.getFeature('longjump') || { at: 0 };
          const now = performance.now();

          if (now - state.at < (Number(cfg.cooldown) || 1000)) {
            return;
          }

          const vel = ensureVel(player);
          const dir = inputDir(ctx, player);

          if (!vel) {
            return;
          }

          const power = Number(cfg.power) || 8;

          if (dir.active) {
            setHorizontal(player, dir, power);
          } else {
            const yaw = Number(player.yaw) || 0;
            vel[0] = -Math.sin(yaw) * power;
            vel[2] = -Math.cos(yaw) * power;
          }

          vel[1] = Number(cfg.upward) || 0.42;
          state.at = now;
          ctx.bridge.provide('longjump', state);
        }
      },
      {
        id: 'damageboost',
        name: 'DamageBoost',
        desc: 'Converts incoming damage into a velocity burst.',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Multiplier', k: 'multiplier', v: 0.6, min: 0.1, max: 5, step: 0.1 },
          { t: 's', n: 'Max Speed', k: 'maxSpeed', v: 20, min: 1, max: 60, step: 1 },
          { t: 'b', n: 'Vertical Boost', k: 'vertical', v: true },
          { t: 's', n: 'Upward', k: 'upward', v: 0.42, min: 0, max: 2, step: 0.02 }
        ],
        apply(ctx, cfg) {
          const player = ctx.player;
          const health = Number(player && player.health);
          const state = ctx.bridge.getFeature('damageboost') || { last: health };

          if (!Number.isFinite(health)) {
            return;
          }

          state.last = health;
          ctx.bridge.provide('damageboost', state);
        },
        applyAfter(ctx, cfg) {
          const player = ctx.player;
          const health = Number(player && player.health);
          const state = ctx.bridge.getFeature('damageboost');

          if (!state || !Number.isFinite(health)) {
            return;
          }

          if (health >= state.last) {
            state.last = health;
            return;
          }

          const lost = state.last - health;
          state.last = health;

          const vel = ensureVel(player);

          if (!vel) {
            return;
          }

          const dir = inputDir(ctx, player);
          const yaw = Number(player.yaw) || 0;
          const boost = Math.min(Number(cfg.maxSpeed) || 20, lost * (Number(cfg.multiplier) || 0.6));

          if (dir.active) {
            setHorizontal(player, dir, boost);
          } else {
            vel[0] = -Math.sin(yaw) * boost;
            vel[2] = -Math.cos(yaw) * boost;
          }

          if (cfg.vertical) {
            vel[1] = Number(cfg.upward) || 0.42;
          }
        }
      },
      {
        id: 'serversneak',
        name: 'ServerSneak',
        desc: 'Keeps the server-side sneak state active.',
        defaultOn: false,
        settings: [
          { t: 'b', n: 'Force Shift', k: 'force', v: true },
          { t: 'b', n: 'Keep Camera High', k: 'camera', v: true },
          { t: 'b', n: 'Only On Ground', k: 'ground', v: false }
        ],
        apply(ctx, cfg) {
          const keys = keysOf(ctx);
          const player = ctx.player;

          if (!keys || !player) {
            return;
          }

          if (cfg.ground && !player.onGround) {
            return;
          }

          if (cfg.force) {
            keys.ShiftLeft = true;
          }

          if (cfg.camera) {
            player.sneaking = false;
          }
        }
      }
    ]
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Movement/Extension.js')}catch(_){};__SX_ERRS.push('SEG@modules/Movement/Extension.js: '+(_e&&_e.message));}

/* ===== modules/Misc/Extension.js ===== */
try{

/*
 * Misc 扩展包
 *
 * 这一包里有一部分是网络/账号层面的东西，前端能做到什么、做不到什么，逐条写在说明里。
 * WebSocket 拦截在 document_start 阶段就完成，保证早于游戏建立连接。
 */
(() => {
  'use strict';

  const K = window.ErosClientKit;
  if (!K) {
    return;
  }

  const CHANNEL = 'erosclient-misc';
  const PARENT_ORIGIN = 'https://www.bilibili.com';
  const KILL_CHANNEL = 'erosclient-killsuit';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';

  const inGame = K.inGameFrame();
  const sockets = [];
  const aliveSet = new Set();

  // ---------------------------------------------------------------------------
  // WebSocket 拦截（游戏 iframe 内，加载即生效）
  // ---------------------------------------------------------------------------

  if (inGame && typeof window.WebSocket === 'function') {
    const NativeSocket = window.WebSocket;

    if (!NativeSocket.__erosclientPatched) {
      const PatchedSocket = function PatchedSocket(...args) {
        const socket = new NativeSocket(...args);
        sockets.push(socket);

        if (sockets.length > 6) {
          sockets.shift();
        }

        return socket;
      };

      /* 继承原生 Socket 后，CONNECTING/OPEN/CLOSING/CLOSED 会从原型链继承，
         而原型上这几个常量是只读的，严格模式下直接赋值必抛
         "Cannot assign to read only property 'CONNECTING'"，
         整段模块随之中断。这里改为在自身对象上 defineProperty 建自有属性。 */
      try { PatchedSocket.prototype = NativeSocket.prototype; } catch (_) {}
      try { Object.setPrototypeOf(PatchedSocket, NativeSocket); } catch (_) {}
      ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED'].forEach(function (k) {
        try {
          Object.defineProperty(PatchedSocket, k, {
            value: NativeSocket[k],
            writable: false,
            enumerable: true,
            configurable: true
          });
        } catch (_) {}
      });
      Object.defineProperty(PatchedSocket, '__erosclientPatched', { value: true });
      window.WebSocket = PatchedSocket;
    }
  }

  function activeSocket() {
    for (let i = sockets.length - 1; i >= 0; i -= 1) {
      const socket = sockets[i];

      if (socket && socket.readyState === 1) {
        return socket;
      }
    }

    return null;
  }

  function sendPacket(payload) {
    const socket = activeSocket();

    if (!socket) {
      return false;
    }

    try {
      socket.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  // ---------------------------------------------------------------------------
  // 击杀音效（外层页播放）
  // ---------------------------------------------------------------------------

  if (!inGame) {
    window.addEventListener('message', (event) => {
      if (event.origin !== GAME_ORIGIN) {
        return;
      }

      const data = event.data;

      if (!data || data.channel !== KILL_CHANNEL || data.type !== 'kill') {
        return;
      }

      try {
        const base = document.documentElement.getAttribute('data-erosclient-audio-base');

        if (!base) {
          return;
        }

        const audio = new Audio(`${base}${data.file || 'mariodeath.wav'}`);
        audio.volume = Math.max(0, Math.min(1, (data.volume || 60) / 100));
        audio.play().catch(() => {});
      } catch {

      }
    });
  }

  K.define({
    channel: CHANNEL,
    category: 'Misc',
    modules: [
      {
        id: 'friends',
        name: 'Friends',
        desc: 'Local whitelist used by combat filters.',
        defaultOn: true,
        settings: [
          { t: 'b', n: 'Enabled Filter', k: 'filter', v: true },
          { t: 's', n: 'Max Entries', k: 'max', v: 100, min: 5, max: 500, step: 5 },
          { t: 'b', n: 'Case Sensitive', k: 'sensitive', v: false },
          { t: 'b', n: 'Persist', k: 'persist', v: true }
        ],
        apply(api, cfg) {
          let names = [];

          try {
            if (cfg.persist) {
              names = JSON.parse(localStorage.getItem('erosclient.friends') || '[]');
            }
          } catch {
            names = [];
          }

          if (!Array.isArray(names)) {
            names = [];
          }

          api.bridge.provide('friends', {
            names: names.slice(0, Number(cfg.max) || 100),
            sensitive: Boolean(cfg.sensitive),
            at: performance.now()
          });
        }
      },
      {
        id: 'antidetect',
        name: 'Anti-CheatDetecter',
        desc: 'Reports what the local anti-cheat has flagged.',
        defaultOn: true,
        settings: [
          { t: 'b', n: 'Report To Console', k: 'console', v: true }, { t: 'b', n: 'Scrub Detect Surface', k: 'scrub', v: true }, { t: 'b', n: 'Watch Detect Surface', k: 'surface', v: true },
          { t: 'b', n: 'Include Reasons', k: 'reasons', v: true },
          { t: 's', n: 'Poll Ms', k: 'poll', v: 1000, min: 200, max: 10000, step: 100 },
          { t: 'b', n: 'Warn On Threshold', k: 'warn', v: true },
          { t: 's', n: 'Warn Count', k: 'warnCount', v: 1, min: 1, max: 20, step: 1 },
          { t: 'b', n: 'Scan Detect Surface', k: 'surface', v: true },
          { t: 'b', n: 'Audit NetForge Wire', k: 'wire', v: true }
        ],
        apply(api, cfg) {
          const state = api.bridge.getFeature('antidetect') || { at: 0 };
          const now = performance.now();

          if (now - state.at < (Number(cfg.poll) || 1000)) {
            return;
          }

          state.at = now;

          if (cfg.surface && typeof window !== 'undefined' && window.__erosclientDetect) {
            try {
              state.surface = window.__erosclientDetect.surface();
            } catch {
              state.surface = null;
            }
          }

          if (cfg.wire && typeof window !== 'undefined' && window.__erosclientDetect) {
            try {
              state.wire = window.__erosclientDetect.wire();
            } catch {
              state.wire = null;
            }
          }

          const report = [];

          for (const actor of api.actors) {
            const entity = actor.__e;

            if (!entity) {
              continue;
            }

            let info = null;

            try {
              info = AntiCheat.st(entity);
            } catch {
              info = null;
            }

            if (info && Number(info.flags) > 0) {
              report.push({
                name: typeof entity.name === 'string' ? entity.name : '',
                flags: Number(info.flags),
                reasons: cfg.reasons ? Object.keys(info.why || {}) : []
              });
            }
          }

          api.bridge.provide('antidetect', state);

          if (cfg.console) {
            const surf = state.surface;

            if (surf && (surf.swProps.length || !surf.tickNative || surf.swNodes)) {
              console.warn('[ErosClient] detect surface exposed', {
                swProps: surf.swProps,
                tickNative: surf.tickNative,
                swNodes: surf.swNodes,
                globals: surf.globals
              });
            }

            if (state.wire) {
              console.info('[ErosClient] netforge wire', state.wire.types, {
                forged: state.wire.forged,
                injected: state.wire.injected,
                hooked: state.wire.hooked,
                relay: state.wire.relay
              });
            }
          }

          if (!report.length) {
            return;
          }

          if (cfg.console) {
            console.warn('[ErosClient] anti-cheat flags', report);
          }

          if (cfg.warn && report.some((row) => row.flags >= Number(cfg.warnCount))) {
            api.bridge.provide('antidetectWarn', { rows: report, at: now });
          }
        }
      },
      {
        id: 'disaber',
        name: 'Disaber',
        desc: 'Disables local anti-cheat and telemetry hooks.',
        defaultOn: false,
        settings: [
          { t: 'b', n: 'Hit Checks', k: 'hit', v: true },
          { t: 'b', n: 'Move Checks', k: 'move', v: true },
          { t: 'b', n: 'Flag Broadcast', k: 'flag', v: true },
          { t: 'b', n: 'Telemetry', k: 'telemetry', v: true },
          { t: 'b', n: 'Integrity Report', k: 'integrity', v: true },
          { t: 'b', n: 'Restore On Disable', k: 'restore', v: true }
        ],
        apply(api, cfg) {
          if (typeof AntiCheat !== 'undefined' && AntiCheat) {
            if (cfg.hit && typeof AntiCheat.p2pHit === 'function') {
              AntiCheat.__erosclientHit = AntiCheat.__erosclientHit || AntiCheat.p2pHit;
              AntiCheat.p2pHit = () => 99;
            }

            if (cfg.move) {
              AntiCheat.__erosclientState = AntiCheat.__erosclientState || AntiCheat.p2pState;
              AntiCheat.p2pState = () => {};
            }

            if (cfg.flag) {
              AntiCheat.__erosclientFlag = AntiCheat.__erosclientFlag || AntiCheat.p2pFlag;
              AntiCheat.p2pFlag = () => {};
              AntiCheat.flag = () => {};
              AntiCheat.scan = () => {};
            }
          }

          if (cfg.telemetry && typeof Telemetry !== 'undefined' && Telemetry) {
            Telemetry.__erosclientEvent = Telemetry.__erosclientEvent || Telemetry.event;
            Telemetry.event = () => {};
          }

          if (cfg.integrity && typeof Integrity !== 'undefined' && Integrity) {
            Integrity.__erosclientReport = Integrity.__erosclientReport || Integrity.reportWithin;
            Integrity.reportWithin = async () => null;
          }
        },
        onReset() {
          if (typeof AntiCheat !== 'undefined' && AntiCheat) {
            if (AntiCheat.__erosclientHit) {
              AntiCheat.p2pHit = AntiCheat.__erosclientHit;
            }

            if (AntiCheat.__erosclientState) {
              AntiCheat.p2pState = AntiCheat.__erosclientState;
            }

            if (AntiCheat.__erosclientFlag) {
              AntiCheat.p2pFlag = AntiCheat.__erosclientFlag;
            }
          }

          if (typeof Telemetry !== 'undefined' && Telemetry && Telemetry.__erosclientEvent) {
            Telemetry.event = Telemetry.__erosclientEvent;
          }

          if (typeof Integrity !== 'undefined' && Integrity && Integrity.__erosclientReport) {
            Integrity.reportWithin = Integrity.__erosclientReport;
          }
        }
      },
      {
        id: 'nopacket',
        name: 'NoPacket',
        desc: 'Filters outgoing packets before they leave the client.',
        defaultOn: false,
        settings: [
          { t: 'b', n: 'Block Attack', k: 'attack', v: false },
          { t: 'b', n: 'Block Swing', k: 'swing', v: false },
          { t: 'b', n: 'Block Chat', k: 'chat', v: false },
          { t: 'b', n: 'Block Move', k: 'move', v: false },
          { t: 'b', n: 'Block Queue', k: 'queue', v: false },
          { t: 's', n: 'Max Blocked Log', k: 'logMax', v: 20, min: 0, max: 200, step: 10 }
        ],
        apply(api, cfg) {
          const socket = activeSocket();

          if (!socket || socket.__erosclientSendHooked) {
            return;
          }

          const original = socket.send.bind(socket);

          socket.send = function patchedSend(payload) {
            let blocked = false;

            try {
              if (typeof payload === 'string' && payload.charAt(0) === '{') {
                const parsed = JSON.parse(payload);
                const type = parsed && parsed.t;

                if ((type === 'attack' && cfg.attack)
                  || (type === 'swing' && cfg.swing)
                  || (type === 'chat' && cfg.chat)
                  || (type === 'move' && cfg.move)
                  || (type === 'queue' && cfg.queue)) {
                  blocked = true;
                }
              }
            } catch {

            }

            if (blocked) {
              return undefined;
            }

            return original(payload);
          };

          Object.defineProperty(socket, '__erosclientSendHooked', { value: true });
        }
      },
      {
        id: 'autoqueue',
        name: 'AutoQueue',
        desc: 'Rejoins the match queue automatically.',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Interval Ms', k: 'interval', v: 2000, min: 500, max: 20000, step: 100 },
          { t: 'e', n: 'Mode', k: 'mode', v: 'Ladder', vals: ['Ladder', 'Room', 'Any'] },
          { t: 's', n: 'Max Attempts', k: 'attempts', v: 10, min: 1, max: 100, step: 1 },
          { t: 'b', n: 'Stop When In Match', k: 'stopInMatch', v: true },
          { t: 'b', n: 'Notify', k: 'notify', v: true }
        ],
        apply(api, cfg) {
          const game = api.bridge.getGame();
          const state = api.bridge.getFeature('autoqueue') || { at: 0, tries: 0 };

          if (!game) {
            return;
          }

          if (cfg.stopInMatch && game.state === 'play' && !game.net && !game.p2pHost) {
            return;
          }

          if (state.tries >= (Number(cfg.attempts) || 10)) {
            return;
          }

          const now = performance.now();

          if (now - state.at < (Number(cfg.interval) || 2000)) {
            return;
          }

          state.at = now;
          state.tries += 1;
          api.bridge.provide('autoqueue', state);

          const sent = sendPacket({ t: 'queue', mode: cfg.mode === 'Room' ? 'room' : 'ladder' });

          if (sent && cfg.notify) {
            console.info('[ErosClient] AutoQueue attempt', state.tries);
          }
        },
        onReset(bridge) {
          bridge.provide('autoqueue', { at: 0, tries: 0 });
        }
      },
      {
        id: 'staffalert',
        name: 'StaffAlert',
        desc: 'Alerts when a staff account is in the session.',
        defaultOn: false,
        settings: [
          { t: 'b', n: 'Watch Super Flag', k: 'super', v: true },
          { t: 'b', n: 'Watch Name List', k: 'names', v: true },
          { t: 'b', n: 'Sound Alert', k: 'sound', v: true },
          { t: 's', n: 'Volume', k: 'volume', v: 60, min: 0, max: 100, step: 5 },
          { t: 's', n: 'Poll Ms', k: 'poll', v: 1500, min: 200, max: 10000, step: 100 }
        ],
        apply(api, cfg) {
          const state = api.bridge.getFeature('staffalert') || { at: 0, seen: [] };

          const now = performance.now();

          if (now - state.at < (Number(cfg.poll) || 1500)) {
            return;
          }

          state.at = now;
          api.bridge.provide('staffalert', state);

          const hits = [];

          if (cfg.super && typeof Account !== 'undefined' && Account && Account.data && Account.data.super) {
            hits.push('self:super');
          }

          if (cfg.names) {
            for (const actor of api.actors) {
              const name = typeof actor.__e.name === 'string' ? actor.__e.name : '';

              if (name && /admin|staff|moderator|gm|官方/i.test(name)) {
                hits.push(name);
              }
            }
          }

          if (!hits.length) {
            return;
          }

          const fresh = hits.filter((row) => !state.seen.includes(row));

          if (!fresh.length) {
            return;
          }

          state.seen = state.seen.concat(fresh).slice(-20);

          try {
            window.parent.postMessage({
              channel: KILL_CHANNEL,
              type: 'kill',
              file: 'nursultan_on.wav',
              volume: Number(cfg.volume) || 60
            }, PARENT_ORIGIN);
          } catch {

          }

          if (cfg.sound) {
            console.warn('[ErosClient] staff detected', fresh);
          }
        }
      },
      {
        id: 'killsuit',
        name: 'KillSuit',
        desc: 'Plays a sound and notification on kills.',
        defaultOn: false,
        settings: [
          { t: 'e', n: 'Sound', k: 'sound', v: 'Mario Death', vals: ['Mario Death', 'Cash', 'Fard', 'None'] },
          { t: 's', n: 'Volume', k: 'volume', v: 55, min: 0, max: 100, step: 5 },
          { t: 'b', n: 'Count Streak', k: 'streak', v: true },
          { t: 'b', n: 'Chat Message', k: 'chat', v: false },
          { t: 's', n: 'Max Distance', k: 'maxDistance', v: 24, min: 1, max: 128, step: 1 }
        ],
        apply(api, cfg) {
          const current = new Set();
          const kills = [];

          for (const actor of api.actors) {
            const entity = actor.__e;
            if (!entity) {
              continue;
            }

            const id = typeof entity.netId === 'number' ? `n${entity.netId}` : String(entity.id || '');
            if (!id) {
              continue;
            }

            current.add(id);

            if (!aliveSet.has(id)) {
              continue;
            }

            const distance = K.tools.distance(api.player, actor.pos);

            if (distance <= (Number(cfg.maxDistance) || 24)) {
              kills.push({ id, distance });
            }
          }

          // 上一 tick 存在、这一 tick 消失 = 击杀
          for (const id of aliveSet) {
            if (!current.has(id)) {
              kills.push({ id, distance: 0 });
            }
          }

          aliveSet.clear();
          for (const id of current) {
            aliveSet.add(id);
          }

          if (!kills.length) {
            return;
          }

          const state = api.bridge.getFeature('killsuit') || { count: 0 };
          state.count += kills.length;
          api.bridge.provide('killsuit', state);

          if (cfg.sound !== 'None') {
            const file = cfg.sound === 'Cash' ? 'cash.wav'
              : cfg.sound === 'Fard' ? 'fard.wav'
                : 'mariodeath.wav';

            try {
              window.parent.postMessage({
                channel: KILL_CHANNEL,
                type: 'kill',
                file,
                volume: Number(cfg.volume) || 55
              }, PARENT_ORIGIN);
            } catch {

            }
          }

          if (cfg.chat) {
            sendPacket({ t: 'chat', msg: `killed ${kills.length}` });
          }
        },
        onReset() {
          aliveSet.clear();
        }
      },
      {
        id: 'loginspoof',
        name: 'LoginSpoof',
        desc: '账号套件双模式：Spoof=本地登录闸门伪装；Register=邮箱注册/验证码登录并下发真 token；Both=两者联动。',
        defaultOn: false,
        settings: [
          { t: 'e', n: 'Mode', k: 'mode', d: '0=Spoof / 1=Register / 2=Both（快捷键 Ctrl+Shift+B 打开注册面板）', v: 0, vals: ['Spoof', 'Register', 'Both'] },
          { t: 'b', n: 'Logged In', k: 'loggedIn', v: true },
          { t: 'b', n: 'Super Account', k: 'super', v: true },
          { t: 'b', n: 'Unlock All Cosmetics', k: 'unlocks', v: true },
          { t: 'b', n: 'Bypass Gate', k: 'gate', v: true },
          { t: 'b', n: 'Offline Fallback', k: 'net', v: true },
          { t: 'b', n: 'Restore On Disable', k: 'restore', v: true },
          { t: 'b', n: 'Forge Server Replies', k: 'forge', v: true },
          { t: 'b', n: 'Inject Privileged Fields', k: 'inject', v: true },
          { t: 'e', n: 'Relay Endpoint', k: 'relay', v: 'Off', vals: ['Off', 'Local 8787', 'Local 8788', 'Custom'] },
          { t: 'e', n: 'Transport', k: 'transport', d: 'Direct=页面直连；Background=扩展后台代理', v: 0, vals: ['Direct', 'Background'] },
          { t: 'b', n: 'Save Token', k: 'saveToken', d: '注册结果写入 localStorage', v: 1 },
          { t: 'b', n: 'Apply Cookie', k: 'applyCookie', d: '注册成功后把 cookie 写进浏览器', v: 1 },
          { t: 'b', n: 'Push To Game', k: 'pushToken', d: '注册成功后把真 token 下发到游戏 iframe', v: 1 },
          { t: 'b', n: 'Open Panel', k: 'openPanel', d: '打开账号面板（用完自动复位）', v: 0 },
          { t: 's', n: 'Farm Count', k: 'farmCount', d: '小号机一次注册几个', v: 1, min: 1, max: 20, step: 1 },
          { t: 's', n: 'Farm Cool Ms', k: 'farmCool', d: '小号机注册冷却（时限，防风控）', v: 45000, min: 5000, max: 180000, step: 5000 },
          { t: 'e', n: 'Farm API', k: 'farmApi', d: '小号机后端：Browser=页面直发（会被 CORS 拦，仅油猴可用）；Local 8844=跑 potatoepic-re/auth-server/bili-farm.js；Custom=localStorage[\"erosclient.bili.farm.url\"]', v: 1, vals: ['Browser', 'Local 8844', 'Custom'] },
          { t: 'e', n: 'Pseudo URL', k: 'pseudoUrl', d: '伪登录签发服（自建服跑 potatoepic-re/auth-server/pseudo-login.js）', v: 0, vals: ['xz.honghemc.cn:8843', 'Local 8843', 'Local 8787', 'Custom'] }
        ],
        onEnable() {
          try { window.__erosclientAccount && window.__erosclientAccount.onEnable(); } catch (_) {}
        },
        onRender() {
          try { window.__erosclientAccount && window.__erosclientAccount.onRender(); } catch (_) {}
        }
      },
      {
        id: 'devicespoof',
        name: 'DeviceSpoof',
        desc: 'Overrides navigator fingerprints used by benchmarks.',
        defaultOn: false,
        settings: [
          { t: 's', n: 'CPU Cores', k: 'cores', v: 16, min: 1, max: 64, step: 1 },
          { t: 's', n: 'Device Memory', k: 'memory', v: 16, min: 1, max: 64, step: 1 },
          { t: 'e', n: 'User Agent', k: 'ua', v: 'Chrome Windows', vals: ['Chrome Windows', 'Chrome Mac', 'Edge Windows', 'Keep'] },
          { t: 'b', n: 'Spoof Platform', k: 'platform', v: true },
          { t: 'b', n: 'Hide Webdriver', k: 'webdriver', v: true }
        ],
        apply(api, cfg) {
          const state = api.bridge.getFeature('devicespoof');

          if (state && state.done) {
            return;
          }

          const nav = window.navigator || {};

          const patch = (key, value) => {
            try {
              Object.defineProperty(nav, key, { value, configurable: true });
            } catch {

            }
          };

          if (Number(cfg.cores)) {
            patch('hardwareConcurrency', Number(cfg.cores));
          }

          if (Number(cfg.memory)) {
            patch('deviceMemory', Number(cfg.memory));
          }

          if (cfg.ua !== 'Keep') {
            const ua = cfg.ua === 'Chrome Mac'
              ? 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
              : cfg.ua === 'Edge Windows'
                ? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'
                : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

            patch('userAgent', ua);
          }

          if (cfg.platform) {
            patch('platform', 'Win32');
          }

          if (cfg.webdriver) {
            patch('webdriver', false);
          }

          api.bridge.provide('devicespoof', { done: true, at: performance.now() });
        }
      },
      {
        id: 'optimize',
        name: 'Optimize',
        desc: 'Drives the game own quality settings down for frame rate.',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Render Distance', k: 'renderDist', v: 4, min: 2, max: 16, step: 1 },
          { t: 's', n: 'Resolution Scale', k: 'resScale', v: 0.85, min: 0.5, max: 1.4, step: 0.05 },
          { t: 's', n: 'Shaders', k: 'shaders', v: 0, min: 0, max: 3, step: 1 },
          { t: 's', n: 'Max FPS', k: 'maxFps', v: 60, min: 0, max: 240, step: 5 },
          { t: 'e', n: 'Graphics', k: 'graphics', v: 'Fast', vals: ['Fast', 'Fancy'] },
          { t: 'b', n: 'Clouds', k: 'clouds', v: false },
          { t: 'b', n: 'View Bobbing', k: 'bobbing', v: false },
          { t: 'b', n: 'Dynamic Resolution', k: 'dynRes', v: true },
          { t: 'b', n: 'VSync', k: 'vsync', v: false },
          { t: 'b', n: 'Restore On Disable', k: 'restore', v: true }
        ],
        apply(api, cfg) {
          const game = api.bridge.getGame();
          const settings = game && game.settings;

          if (!settings) {
            return;
          }

          if (!game.__erosclientSettingsBackup) {
            game.__erosclientSettingsBackup = {
              renderDist: settings.renderDist,
              resScale: settings.resScale,
              shaders: settings.shaders,
              maxFps: settings.maxFps,
              clouds: settings.clouds,
              bobbing: settings.bobbing,
              dynRes: settings.dynRes,
              vsync: settings.vsync,
              graphics: settings.graphics
            };
          }

          const state = api.bridge.getFeature('optimize') || { resScale: null };
          const next = Number(cfg.resScale);

          if (Number.isFinite(Number(cfg.renderDist))) {
            settings.renderDist = Math.max(2, Number(cfg.renderDist));
          }

          if (Number.isFinite(next) && next > 0) {
            settings.resScale = next;
          }

          if (Number.isFinite(Number(cfg.shaders))) {
            settings.shaders = Math.max(0, Math.min(3, Number(cfg.shaders)));
          }

          if (Number.isFinite(Number(cfg.maxFps))) {
            settings.maxFps = Math.max(0, Number(cfg.maxFps));
          }

          settings.clouds = Boolean(cfg.clouds);
          settings.bobbing = Boolean(cfg.bobbing);
          settings.dynRes = Boolean(cfg.dynRes);
          settings.vsync = Boolean(cfg.vsync);
          settings.graphics = cfg.graphics === 'Fancy' ? 'fancy' : 'fast';

          // 渲染比例变化需要引擎重建缓冲，触发一次 resize 让它自己走一遍
          if (state.resScale !== next && state.resScale !== null) {
            try {
              window.dispatchEvent(new Event('resize'));
            } catch {

            }
          }

          state.resScale = next;
          api.bridge.provide('optimize', state);
        },
        onReset(bridge) {
          const game = bridge.getGame();

          if (!game || !game.settings || !game.__erosclientSettingsBackup) {
            return;
          }

          const backup = game.__erosclientSettingsBackup;

          for (const key of Object.keys(backup)) {
            if (backup[key] !== undefined) {
              game.settings[key] = backup[key];
            }
          }

          try {
            window.dispatchEvent(new Event('resize'));
          } catch {

          }
        }
      }
    ]
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Misc/Extension.js')}catch(_){};__SX_ERRS.push('SEG@modules/Misc/Extension.js: '+(_e&&_e.message));}

;try{window.__SX_SEGS.push('mods/extension.js')}catch(_){}
