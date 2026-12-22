;window.__SXSEG='extension/potato-game-bridge.js';

try{
(() => {
  'use strict';

  if (window.ErosClientGame?.game === 'potatoepic') {
    return;
  }

  const PARENT_ORIGIN = 'https://www.bilibili.com';
  /* 同窗直注（userscript / 扩展注入游戏页）时 parent === self：
   * 向自己 postMessage 若沿用 bilibili.com 会被浏览器按 targetOrigin 丢弃，
   * 同时自己的消息在接收端也会因 event.origin 不是 PARENT_ORIGIN 被拒。
   * 结果就是 levelinfo / nametags / 配置双向静默断链，Visual 大面积无数据。 */
  const SELF_HOSTED = !window.parent || window.parent === window;
  function parentTargetOrigin() {
    if (SELF_HOSTED) return '*';
    try {
      const o = window.parent.location && window.parent.location.origin;
      if (o) return o;
    } catch (_) {}
    return PARENT_ORIGIN;
  }
  function allowedParentOrigin(origin) {
    return origin === location.origin || (!SELF_HOSTED && origin === PARENT_ORIGIN);
  }
  const configHandlers = new Map();
  const frameCallbacks = [];
  const autoFireRequests = new Set();
  let game = null;
  let gfx = null;
  let hookedGame = null;
  let lastFrameAt = 0;

  function makeVector(x = 0, y = 0, z = 0) {
    return {
      x,
      y,
      z,
      set(nx, ny, nz) {
        this.x = nx;
        this.y = ny;
        this.z = nz;
        return this;
      },
      copy(vector) {
        this.x = Number(vector?.x) || 0;
        this.y = Number(vector?.y) || 0;
        this.z = Number(vector?.z) || 0;
        return this;
      },
      clone() {
        return makeVector(this.x, this.y, this.z);
      },
      project(camera) {
        camera.project(this, this);
        return this;
      }
    };
  }

  function vectorFrom(array) {
    return makeVector(Number(array?.[0]) || 0, Number(array?.[1]) || 0, Number(array?.[2]) || 0);
  }

  function entityPosition(entity) {
    const alpha = Number.isFinite(Number(game?.frameA)) ? Number(game.frameA) : 1;
    const position = typeof entity?.ipos === 'function' ? entity.ipos(alpha) : entity?.pos;
    return vectorFrom(position);
  }

  function entityAimPoint(entity) {
    const position = entityPosition(entity);
    const height = Math.max(0.2, Number(entity?.h) || 1.8);

    let minY = position.y;
    let maxY = position.y + height;

    const box = entityBox(entity);
    if (box) {
      minY = Number(box[1]);
      maxY = Number(box[4]);
    }

    if (!Number.isFinite(minY) || !Number.isFinite(maxY) || maxY <= minY) {
      minY = position.y;
      maxY = position.y + height;
    }

    return makeVector(
      position.x,
      minY + (maxY - minY) * 0.78,
      position.z
    );
  }

  function entityBox(entity) {
    if (typeof entity?.box !== 'function') return null;

    let box;
    try {
      box = entity.box();
    } catch {
      return null;
    }

    if (!Array.isArray(box) || box.length < 6) return null;
    if (!box.every((value) => Number.isFinite(Number(value)))) return null;

    const position = entityPosition(entity);
    const source = entity.pos;
    const dx = position.x - (Number(source?.[0]) || 0);
    const dy = position.y - (Number(source?.[1]) || 0);
    const dz = position.z - (Number(source?.[2]) || 0);

    return [
      Number(box[0]) + dx,
      Number(box[1]) + dy,
      Number(box[2]) + dz,
      Number(box[3]) + dx,
      Number(box[4]) + dy,
      Number(box[5]) + dz
    ];
  }

  function isAlive(entity) {
    if (!entity || entity.dead || Number(entity.deathTime) > 0 || entity.invisible) {
      return false;
    }

    return !(typeof entity.hasEffect === 'function' && entity.hasEffect('invisibility'));
  }

  function playerProxy(entity) {
    return {
      _entity: entity,
      get pos() {
        return entityPosition(entity);
      },
      get yaw() {
        return Number(entity.yaw) || 0;
      },
      set yaw(value) {
        entity.yaw = value;
      },
      get pitch() {
        return Number(entity.pitch) || 0;
      },
      set pitch(value) {
        entity.pitch = value;
      },
      get team() {
        return 0;
      },
      get alive() {
        return isAlive(entity);
      },
      get e() {
        return { h: Number(entity.h) || 1.8 };
      },
      get box() {
        return entityBox(entity);
      },
      get recoilYaw() {
        return Number(entity.recoilYaw) || 0;
      },
      set recoilYaw(value) {
        entity.recoilYaw = Number(value) || 0;
      },
      get recoilPitch() {
        return Number(entity.recoilPitch) || 0;
      },
      set recoilPitch(value) {
        entity.recoilPitch = Number(value) || 0;
      },
      get shake() {
        return Number(entity.shake) || 0;
      },
      set shake(value) {
        entity.shake = Number(value) || 0;
      },
      get gunShake() {
        return Number(entity.gunShake) || 0;
      },
      set gunShake(value) {
        entity.gunShake = Number(value) || 0;
      },
      get kickPitch() {
        return Number(entity.kickPitch) || 0;
      },
      set kickPitch(value) {
        entity.kickPitch = Number(value) || 0;
      },
      get kickRoll() {
        return Number(entity.kickRoll) || 0;
      },
      set kickRoll(value) {
        entity.kickRoll = Number(value) || 0;
      },
      get kickPS() {
        return Number(entity.kickPS) || 0;
      },
      set kickPS(value) {
        entity.kickPS = Number(value) || 0;
      },
      get kickRS() {
        return Number(entity.kickRS) || 0;
      },
      set kickRS(value) {
        entity.kickRS = Number(value) || 0;
      }
    };
  }

  function actorProxy(entity) {
    return {
      _entity: entity,
      get pos() {
        return entityPosition(entity);
      },
      get team() {
        return 1;
      },
      get alive() {
        return isAlive(entity);
      },
      get e() {
        return { h: Number(entity.h) || 1.8 };
      },
      get box() {
        return entityBox(entity);
      },
      get name() {
        const raw = entity.name ?? entity.rawName ?? entity.displayName ?? entity.customName ?? entity.type ?? 'Target';
        return String(raw).replace(/\u00a7./g, '').slice(0, 64);
      },
      get type() {
        return entity.type || 'player';
      },
      get health() {
        const peerHealth = Number(entity.peer?.state?.health);
        if (Number.isFinite(peerHealth)) return peerHealth;

        const value = Number(entity.health);
        return Number.isFinite(value) ? value : 20;
      },
      get maxHealth() {
        const value = Number(entity.maxHealth ?? entity.maxHp);
        return Number.isFinite(value) && value > 0 ? value : 20;
      },
      get absorption() {
        const value = Number(entity.absorption);
        return Number.isFinite(value) ? value : 0;
      },
      get hurtTime() {
        const value = Number(entity.hurtTime);
        return Number.isFinite(value) ? value : 0;
      },
      get look() {
        return entity.look || null;
      },
      get isK9() {
        return false;
      }
    };
  }

  function cameraProxy() {
    return {
      get position() {
        const position = game?.renderer?.camPos;
        if (position) return vectorFrom(position);
        return vectorFrom([
          game?.player?.pos?.[0],
          Number(game?.player?.pos?.[1] || 0) + 1.62,
          game?.player?.pos?.[2]
        ]);
      },
      getWorldDirection(out = makeVector()) {
        if (game?.lookDir) {
          const direction = game.lookDir();
          return out.set(direction[0], direction[1], direction[2]);
        }
        const yaw = Number(game?.player?.yaw) || 0;
        const pitch = Number(game?.player?.pitch) || 0;
        const cos = Math.cos(pitch);
        return out.set(-Math.sin(yaw) * cos, Math.sin(pitch), -Math.cos(yaw) * cos);
      },
      project(point, out = point) {
        const matrix = game?.renderer?.vp;
        if (!matrix) {
          out.x = Infinity;
          out.y = Infinity;
          out.z = -2;
          return out;
        }
        const x = Number(point.x) || 0;
        const y = Number(point.y) || 0;
        const z = Number(point.z) || 0;
        const cx = matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12];
        const cy = matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13];
        const cz = matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14];
        const cw = matrix[3] * x + matrix[7] * y + matrix[11] * z + matrix[15];
        if (!Number.isFinite(cw) || Math.abs(cw) < 1e-8) {
          out.x = Infinity;
          out.y = Infinity;
          out.z = -2;
          return out;
        }
        out.x = cx / cw;
        out.y = cy / cw;
        out.z = cz / cw;
        return out;
      }
    };
  }

  function remoteActors(player) {
    const actors = [player];
    const seen = new Set();
    for (const entity of game?.entities || []) {
      if (!entity || entity === game.player || entity.dead || Number(entity.deathTime) > 0) {
        continue;
      }
      if (entity.type !== 'player' && entity.xzDummy !== true) {
        continue;
      }
      if (seen.has(entity)) continue;
      seen.add(entity);
      actors.push(actorProxy(entity));
    }
    return actors;
  }

  function ensureGfx() {
    if (gfx) return gfx;
    const render = (...args) => game.render(...args);
    gfx = { camera: cameraProxy(), render };
    const originalRender = game.render;
    gfx.render = (...args) => originalRender.apply(game, args);
    game.render = (...args) => gfx.render(...args);
    return gfx;
  }

  let targetHudShotId = 0;
  let targetHudShotDamage = 0;
  let targetHudShotTarget = '';

  function targetHudTargetId(entity) {
    return String(entity?.id ?? entity?.runtimeId ?? entity?.name ?? '');
  }

  function installXZHooks() {
    const xz = window.XZ;

    if (!xz || typeof xz.onFired !== 'function' || xz.onFired.__erosclientTargetHud) {
      return;
    }

    const original = xz.onFired;

    const wrapped = function erosclientTargetHudFired(firedGame, player, ...args) {
      try {
        const target = window.ErosClientAuraTarget;
        const entity = target?._entity;

        if (firedGame?.player === player && entity) {
          const gun = typeof xz.gun === 'function' ? xz.gun(player.inv?.held) : null;
          const damage = Number(gun?.dmg ?? gun?.damage) || 0;

          if (damage > 0) {
            targetHudShotId++;
            targetHudShotDamage = damage
              * (Number(gun.head) || 2)
              * Math.max(1, Number(gun.pellets) || 1);
            targetHudShotTarget = targetHudTargetId(entity);
          }
        }
      } catch {

      }

      // 统一开火钩子：Aura silent aim / CrouchShot / BulletTracers 都挂在这里
      try {
        const yaw = Number(player?.yaw) || 0;
        const pitch = Number(player?.pitch) || 0;
        const cp = Math.cos(pitch);
        const dir = makeVector(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
        const fired = runFireHooks(player, eyeVector(), dir);
        if (fired.cancelled) {
          return { point: eyeVector(), actor: null, head: false, dist: 0, any: false };
        }
        if (fired.direction && fired.direction !== dir && arguments.length > 2) {
          arguments[2] = [fired.direction.x, fired.direction.y, fired.direction.z];
        }
      } catch (_) {}

      return original.apply(this, arguments);
    };

    Object.defineProperty(wrapped, '__erosclientTargetHud', { value: true });
    xz.onFired = wrapped;
  }

  function installGameHooks() {
    const next = window.game;
    if (!next || next === hookedGame) return;
    if (game && game !== next) {
      for (const cb of resetHooks) {
        try { cb(); } catch (_) {}
      }
    }
    game = next;
    hookedGame = next;
    gfx = null;
    ensureGfx();
  }

  function applyAutoFire() {
    if (!game?.mouseBtn) return;
    if (autoFireRequests.size) {
      game.mouseBtn[0] = true;
      game.mouseClicked0 = true;
    } else if (!game.rawMouse?.[0]) {
      game.mouseBtn[0] = false;
    }
  }

  function requestAutoFire(id, enabled) {
    if (typeof id !== 'string') return;
    if (enabled) autoFireRequests.add(id);
    else autoFireRequests.delete(id);
    applyAutoFire();
  }

  function rayAabb(ox, oy, oz, dx, dy, dz, minX, minY, minZ, maxX, maxY, maxZ, maxDistance) {
    let near = 0;
    let far = Number(maxDistance) || Infinity;
    const origin = [ox, oy, oz];
    const direction = [dx, dy, dz];
    const min = [minX, minY, minZ];
    const max = [maxX, maxY, maxZ];

    for (let axis = 0; axis < 3; axis++) {
      const o = origin[axis];
      const d = direction[axis];
      if (Math.abs(d) < 1e-9) {
        if (o < min[axis] || o > max[axis]) return null;
        continue;
      }
      let t1 = (min[axis] - o) / d;
      let t2 = (max[axis] - o) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      if (t1 > near) near = t1;
      if (t2 < far) far = t2;
      if (near > far) return null;
    }
    return near >= 0 ? near : null;
  }

  const hudHeadCache = new Map();
  const hudHeadLoading = new Set();
  let lastHudAt = 0;
  let lastHudHiddenAt = 0;
  let lastHudHeadKey = '';
  let lastHudHeadSentAt = 0;
  let lastLevelInfoAt = 0;
  let lastLevelTick = -1;
  let lastLevelTickPos = null;
  let levelBps = 0;
  const levelBpsHistory = [];

  function cleanTargetName(entity) {
    const raw = entity?.name ?? entity?.rawName ?? entity?.displayName ?? entity?.customName ?? entity?.type ?? 'Target';
    return String(raw).replace(/\u00a7./g, '').slice(0, 64);
  }

  function targetSkin(actor) {
    const entity = actor?._entity;
    if (!entity) return '';

    const own = entity.look?.skin || entity.skinId || (typeof entity.skin === 'string' ? entity.skin : null);
    if (own) return String(own);

    if (entity.type !== 'player') {
      return String(game?.player?.look?.skin || '');
    }

    return '';
  }

  function ensureHudHead(skin) {
    let skins = null;

    try {
      skins = typeof Skins !== 'undefined' ? Skins : window.Skins;
    } catch {

    }

    if (!skins) {
      try {
        skins = window.eval('Skins');
      } catch {

      }
    }

    if (!skin || hudHeadCache.has(skin) || hudHeadLoading.has(skin) || typeof skins?.load !== 'function') {
      return;
    }

    hudHeadLoading.add(skin);

    Promise.resolve(skins.load(skin)).then((source) => {
      const canvas = document.createElement('canvas');
      canvas.width = 8;
      canvas.height = 8;
      const context = canvas.getContext('2d');
      if (!context) return;
      context.imageSmoothingEnabled = false;
      context.drawImage(source, 8, 8, 8, 8, 0, 0, 8, 8);
      hudHeadCache.set(skin, canvas.toDataURL('image/png'));
    }).catch(() => {

    }).finally(() => {
      hudHeadLoading.delete(skin);
    });
  }

  function postLevelInfo(now) {
    try {
      if (window.parent === window) return;

      if (now - lastLevelInfoAt < 33) return;
      lastLevelInfoAt = now;

      const player = game?.player;
      const position = player?.pos;
      let x = null;
      let y = null;
      let z = null;
      let bps = 0;
      let averageBps = 0;

      if (position && Number.isFinite(Number(position[0]))) {
        x = Number(position[0]);
        y = Number(position[1]);
        z = Number(position[2]);

        const tick = Number(game?.tickCount);

        if (Number.isFinite(tick)) {
          if (lastLevelTickPos && tick !== lastLevelTick) {
            const tickDelta = Math.max(1, tick - lastLevelTick);
            const distance = Math.hypot(x - lastLevelTickPos[0], z - lastLevelTickPos[2]);
            levelBps = distance / tickDelta * 20;
            levelBpsHistory.push({ at: now, bps: levelBps });

            while (levelBpsHistory.length && now - levelBpsHistory[0].at > 1000) {
              levelBpsHistory.shift();
            }
          }

          lastLevelTick = tick;
          lastLevelTickPos = [x, y, z];
          bps = levelBps;
        } else if (lastLevelTickPos) {
          const elapsed = Math.max(0.001, Math.min(0.5, (now - lastLevelInfoAt) / 1000));
          const distance = Math.hypot(x - lastLevelTickPos[0], z - lastLevelTickPos[2]);
          bps = distance / elapsed;
          lastLevelTickPos = [x, y, z];
        } else {
          lastLevelTickPos = [x, y, z];
        }

        if (levelBpsHistory.length) {
          let total = 0;

          for (const sample of levelBpsHistory) {
            total += sample.bps;
          }

          averageBps = total / levelBpsHistory.length;
        }
      } else {
        lastLevelTick = -1;
        lastLevelTickPos = null;
        levelBps = 0;
        levelBpsHistory.length = 0;
      }

      let seed = null;

      try {
        const R = window.XZE?.R;

        if (R && R.st === 'play' && R.seed != null) {
          seed = String(R.seed);
        }
      } catch {

      }

      let ping = null;

      try {
        let telemetry = null;

        try {
          telemetry = typeof Telemetry !== 'undefined' ? Telemetry : null;
        } catch {

        }

        if (!telemetry) {
          telemetry = window.Telemetry || null;
        }

        const samples = telemetry?.rtt;

        if (Array.isArray(samples) && samples.length) {
          ping = Math.round(samples[samples.length - 1]);
        }
      } catch {

      }

      window.parent.postMessage({
        channel: 'erosclient-levelinfo',
        type: 'state',
        playing: game?.state === 'play',
        x,
        y,
        z,
        bps,
        averageBps,
        ping,
        seed
      }, parentTargetOrigin());
    } catch {

    }
  }

  function postTargetHud(now) {
    if (window.parent === window) return;

    if (now - lastHudAt < 33) return;
    lastHudAt = now;

    const actor = window.ErosClientAuraTarget;
    const targetAt = Number(window.ErosClientAuraTargetAt) || 0;
    const fresh = Boolean(
      actor &&
      game?.state === 'play' &&
      !game.ui?.screen &&
      now - targetAt < 500
    );

    if (!fresh) {
      if (now - lastHudHiddenAt < 120) return;
      lastHudHiddenAt = now;
      window.parent.postMessage({
        channel: 'erosclient-targethud',
        type: 'state',
        hasTarget: false
      }, parentTargetOrigin());
      return;
    }

    lastHudHiddenAt = 0;
    const entity = actor._entity;
    const skin = targetSkin(actor);
    const headKey = skin || 'default';
    ensureHudHead(skin);

    const head = hudHeadCache.get(headKey) || hudHeadCache.get(skin) || null;
    let sendHead = null;

    if (head && (headKey !== lastHudHeadKey || now - lastHudHeadSentAt > 2000)) {
      sendHead = head;
      lastHudHeadKey = headKey;
      lastHudHeadSentAt = now;
    }

    const health = Number(actor.health);
    const maxHealth = Number(actor.maxHealth) || 20;
    const healthKnown = Number.isFinite(Number(entity?.peer?.state?.health)) ||
      Number.isFinite(Number(entity?.health));
    const localHealth = Number(game?.player?.health) || 0;

    window.parent.postMessage({
      channel: 'erosclient-targethud',
      type: 'state',
      hasTarget: true,
      at: now,
      id: String(entity?.id ?? entity?.runtimeId ?? entity?.name ?? headKey),
      name: entity?.type === 'player' ? cleanTargetName(entity) : 'Mob',
      health: Number.isFinite(health) ? health : maxHealth,
      healthKnown,
      maxHealth,
      localHealth,
      absorption: Number(actor.absorption) || 0,
      hurtTime: Number(actor.hurtTime) || 0,
      lastDamage: targetHudShotTarget === targetHudTargetId(entity) ? targetHudShotDamage : 0,
      damageId: targetHudShotTarget === targetHudTargetId(entity) ? targetHudShotId : 0,
      headKey,
      head: sendHead,
      status: localHealth >= health ? 'Winning' : 'Losing'
    }, parentTargetOrigin());
  }

  /* ── Rise 3D NameTags 投影通道 ──────────────────────────────────────────
   * 上游 LoHJG/rise-potatoepic 的 NameTags 走 rise-nametags 通道：游戏帧把
   * 每个实体的 3D 包围盒 8 角点用相机 VP 矩阵投影成屏幕矩形，外框 canvas 再画
   * 名字/血条。这里按 ErosClient 契约复刻，通道前缀改为 erosclient-nametags。
   * 只在启用时投影，默认关闭 -> 零降级。 */
  const NAME_TAG_ANIMALS = /^(pig|cow|sheep|chicken|rabbit|horse|donkey|mule|llama|cat|ocelot|wolf|fox|bee|turtle|frog|tadpole|axolotl|panda|polar_bear|mooshroom|parrot|bat|squid|glow_squid|dolphin|cod|salmon|pufferfish|tropical_fish|goat|camel|sniffer|allay)$/;
  let nameTagConfig = { enabled: false, player: true, invisibles: false, animals: false, mobs: false, teammates: true };
  let lastNameTagsAt = 0;
  const nameTagCorners = Array.from({ length: 8 }, () => [0, 0, 0]);
  /* 零降级优化：8 个向量与投影输出复用。原实现每个实体的每个角点都要
     makeVector + clone 两次对象分配（8×2=16 次/实体/100ms），低配机 GC 抖动明显。
     向量每次 set() 覆盖为世界坐标，投影写回同一对象，输出逐字段不变。 */
  const nameTagVectors = Array.from({ length: 8 }, () => makeVector());
  const nameTagProj = [0, 0];
  const nameKindCache = new Map();

  function projectNameTag(vec, camera, vw, vh, out) {
    const dx = vec.x - camera.position.x;
    const dy = vec.y - camera.position.y;
    const dz = vec.z - camera.position.z;
    const forward = camera.forward || camera.direction || { x: 0, y: 0, z: 1 };
    if (dx * forward.x + dy * forward.y + dz * forward.z <= 0.06) return false;
    if (typeof vec.project === 'function') vec.project(camera);
    else camera.project(vec, vec);
    if (!Number.isFinite(vec.x) || !Number.isFinite(vec.y)) return false;
    out[0] = (vec.x * 0.5 + 0.5) * vw;
    out[1] = (-vec.y * 0.5 + 0.5) * vh;
    return true;
  }

  function postNameTags(now) {
    if (window.parent === window || !nameTagConfig.enabled) return;
    if (now - lastNameTagsAt < 100) return;
    lastNameTagsAt = now;

    try {
      const vw = Number(window.innerWidth) || 1;
      const vh = Number(window.innerHeight) || 1;
      const list = [];
      const gh = game?.state === 'play' ? getGH() : null;
      const camera = gh?.debug?.gfx?.camera;
      const player = gh?.debug?.player;

      if (camera && player?.pos && Array.isArray(gh?.debug?.match?.actors)) {
        for (const actor of gh.debug.match.actors) {
          if (!actor?.pos || actor === player) continue;
          const type = String(actor.type || 'player');
          const isPlayer = type === 'player' || actor._entity?.xzDummy === true;
          let isAnimal = nameKindCache.get(type);
          if (isAnimal === undefined){
            isAnimal = NAME_TAG_ANIMALS.test(type);
            nameKindCache.set(type, isAnimal);
          }
          if (isPlayer) isAnimal = false;
          if (isPlayer && !nameTagConfig.player) continue;
          if (isAnimal && !nameTagConfig.animals) continue;
          if (!isPlayer && !isAnimal && !(nameTagConfig.mobs)) continue;
          if (actor._entity?.invisible === true && !nameTagConfig.invisibles) continue;
          if (isPlayer && Number(actor.team) === Number(player.team) && !nameTagConfig.teammates) continue;

          const bounds = Array.isArray(actor.box) && actor.box.length >= 6
            ? actor.box
            : null;
          const ax = Number(actor.pos.x) || 0;
          const ay = Number(actor.pos.y) || 0;
          const az = Number(actor.pos.z) || 0;
          const ah = Number(actor.e?.h) > 0.2 ? Number(actor.e.h) : 1.8;
          const minX = bounds ? bounds[0] : ax - 0.35;
          const minY = bounds ? bounds[1] : ay + 0.01;
          const minZ = bounds ? bounds[2] : az - 0.35;
          const maxX = bounds ? bounds[3] : ax + 0.35;
          const maxY = bounds ? bounds[4] : ay + ah + 0.02;
          const maxZ = bounds ? bounds[5] : az + 0.35;
          nameTagCorners[0][0]=minX;nameTagCorners[0][1]=minY;nameTagCorners[0][2]=minZ;
          nameTagCorners[1][0]=minX;nameTagCorners[1][1]=minY;nameTagCorners[1][2]=maxZ;
          nameTagCorners[2][0]=minX;nameTagCorners[2][1]=maxY;nameTagCorners[2][2]=minZ;
          nameTagCorners[3][0]=minX;nameTagCorners[3][1]=maxY;nameTagCorners[3][2]=maxZ;
          nameTagCorners[4][0]=maxX;nameTagCorners[4][1]=minY;nameTagCorners[4][2]=minZ;
          nameTagCorners[5][0]=maxX;nameTagCorners[5][1]=minY;nameTagCorners[5][2]=maxZ;
          nameTagCorners[6][0]=maxX;nameTagCorners[6][1]=maxY;nameTagCorners[6][2]=minZ;
          nameTagCorners[7][0]=maxX;nameTagCorners[7][1]=maxY;nameTagCorners[7][2]=maxZ;

          let left=Infinity, top=Infinity, right=-Infinity, bottom=-Infinity, behind=false;
          for (let i = 0; i < 8; i++) {
            const c = nameTagCorners[i];
            nameTagVectors[i].set(c[0], c[1], c[2]);
            if (!projectNameTag(nameTagVectors[i], camera, vw, vh, nameTagProj)) { behind = true; break; }
            const px = nameTagProj[0], py = nameTagProj[1];
            if (px < left) left = px;
            if (px > right) right = px;
            if (py < top) top = py;
            if (py > bottom) bottom = py;
          }
          if (behind || !Number.isFinite(left) || right-left < 1 || bottom-top < 2) continue;

          list.push({
            name: String(actor.name || ''),
            hp: Number(actor.health) || 0,
            maxHp: Math.max(1, Number(actor.maxHealth) || 20),
            alive: actor.alive !== false,
            invis: actor._entity?.invisible === true,
            kind: isPlayer ? 'player' : isAnimal ? 'animal' : 'mob',
            mate: Number(actor.team) === Number(player.team),
            boost: Boolean(actor._entity?.effects?.damageBoost || actor._entity?.boost === true),
            x: left, y: top, w: right-left, h: bottom-top
          });
        }
      }

      window.parent.postMessage({
        channel: 'erosclient-nametags',
        type: 'state',
        list,
        w: vw,
        h: vh
      }, parentTargetOrigin());
    } catch {
      /* 投影失败不能影响游戏帧 */
    }
  }

  let lastInputAt = 0;

  function postInputState(now) {
    if (window.parent === window || now - lastInputAt < 50) {
      return;
    }

    lastInputAt = now;
    const keys = game?.keys || {};
    const playing = Boolean(game?.state === 'play' && !game?.ui?.screen);
    const w = Boolean(keys.KeyW || keys.w || keys.ArrowUp);
    const a = Boolean(keys.KeyA || keys.a || keys.ArrowLeft);
    const s = Boolean(keys.KeyS || keys.s || keys.ArrowDown);
    const d = Boolean(keys.KeyD || keys.d || keys.ArrowRight);
    const space = Boolean(keys.Space || keys[' '] || keys.space);

    window.parent.postMessage({
      channel: 'erosclient-input',
      type: 'state',
      w: playing && w,
      a: playing && a,
      s: playing && s,
      d: playing && d,
      space: playing && space,
      playing
    }, parentTargetOrigin());
  }

  function runFrame(now) {
    const dt = lastFrameAt ? Math.min(0.1, Math.max(0, (now - lastFrameAt) / 1000)) : 1 / 60;
    lastFrameAt = now;
    postLevelInfo(now);
    postTargetHud(now);
    postInputState(now);
    postNameTags(now);

    if (game?.state === 'play' && !game.ui?.screen) {
      for (const callback of frameCallbacks) {
        try {
          callback(dt);
        } catch (_) {}
      }

      const ctx = getContext();
      if (ctx) {
        for (const cb of worldHooks) {
          try { cb(ctx, dt); } catch (_) {}
        }
      }
    }
    requestAnimationFrame(runFrame);
  }

  function getGH() {
    if (!game || !isAlive(game.player)) return null;
    const player = playerProxy(game.player);
    return {
      ready: true,
      G: { state: game.state === 'play' ? 'playing' : game.state },
      debug: {
        gfx: ensureGfx(),
        player,
        match: { actors: remoteActors(player) }
      }
    };
  }

  function getContext() {
    if (!game || !isAlive(game.player)) return null;
    const player = playerProxy(game.player);
    return {
      /* Kit 游戏侧模块统一约定 ctx.bridge 存在（31 处 ctx.bridge.* 调用，
       * 见 mods/extension.js）。缺这个字段时 apply() 每 tick 抛 TypeError
       * 被 module-kit 的 catch 吞掉，整批模块静默失效。bridge 常量在本文件
       * 末尾定义，getContext 只在启动后的帧循环里被调用，闭包引用安全。 */
      bridge,
      player,
      camera: cameraProxy(),
      input: {
        mx: 0,
        my: 0,
        buttons: inputButtons(),
        held(name) {
          if (name === 'Mouse2') return Boolean(game.mouseBtn?.[2]);
          if (name === 'Mouse0') return Boolean(game.mouseBtn?.[0]);
          return Boolean(game.keys?.[name]);
        }
      },
      actors: remoteActors(player)
    };
  }

  function onConfig(channel, callback) {
    if (typeof channel !== 'string' || typeof callback !== 'function') return;
    let handlers = configHandlers.get(channel);
    if (!handlers) configHandlers.set(channel, handlers = new Set());
    handlers.add(callback);
  }

  function onBeforePlayerUpdate(callback) {
    if (typeof callback === 'function') frameCallbacks.push(callback);
    installGameHooks();
  }

  function onBeforeArsenalUpdate(callback) {
    if (typeof callback === 'function') frameCallbacks.push(callback);
    installGameHooks();
  }

  function isEnemy(actor, player) {
    return Boolean(
      actor &&
      player &&
      actor !== player &&
      actor._entity !== game?.player &&
      actor._entity?.xzMate !== true &&
      actor.alive !== false
    );
  }

  function headPoint(actor, out = makeVector()) {
    const entity = actor?._entity;
    if (!entity) return out.set(0, 0, 0);

    const head = headBox(actor);
    if (head) {
      return out.set(
        (head[0] + head[3]) * 0.5,
        (head[1] + head[4]) * 0.5,
        (head[2] + head[5]) * 0.5
      );
    }

    const aim = entityAimPoint(entity);
    return out.set(aim.x, aim.y, aim.z);
  }

  function headBox(actor) {
    const entity = actor?._entity;
    if (!entity) return null;

    const box = entityBox(entity);
    const position = entityPosition(entity);
    const height = Math.max(0.2, Number(entity?.h) || 1.8);

    let minX;
    let minY;
    let minZ;
    let maxX;
    let maxY;
    let maxZ;

    if (box) {
      [minX, minY, minZ, maxX, maxY, maxZ] = box;
    } else {
      const half = 0.3;
      minX = position.x - half;
      minZ = position.z - half;
      maxX = position.x + half;
      maxZ = position.z + half;
      minY = position.y;
      maxY = position.y + height;
    }

    const width = maxX - minX;
    const depth = maxZ - minZ;
    const halfWidth = Math.min(0.25, width * 0.5);
    const halfDepth = Math.min(0.25, depth * 0.5);
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const headMinY = Math.max(minY, maxY - 0.4);

    return [
      cx - halfWidth,
      headMinY,
      cz - halfDepth,
      cx + halfWidth,
      maxY,
      cz + halfDepth
    ];
  }

  function worldLineClear(origin, end) {
    if (!game?.raycast) return true;
    const dx = end.x - origin.x;
    const dy = end.y - origin.y;
    const dz = end.z - origin.z;
    const distance = Math.hypot(dx, dy, dz);
    if (distance < 0.01) return true;
    try {
      const hit = game.raycast(
        [origin.x, origin.y, origin.z],
        [dx / distance, dy / distance, dz / distance],
        distance,
        false,
        true
      );
      return !hit || Number(hit.t) >= distance - 0.1;
    } catch {
      return true;
    }
  }

  /* ---- 兼容层：把 erosclient-goldenhour 的 game-key-bridge API 补齐到土豆桥上 ----
     客户端里 AimBot / Aura / NoRecoil / AntiAim / AutoDodge / BulletTracers 等模块
     早先是按 game-key-bridge 的 API 写的，原来土豆桥缺这些方法，于是开关点了没反应。 */
  const features = new Map();
  const resetHooks = new Set();
  const fireHooks = new Set();
  const worldHooks = new Set();
  const recoilSuppressors = new Set();
  let shotSnapshot = null;

  function onReset(cb) { if (typeof cb === 'function') resetHooks.add(cb); }
  function onWorldMove(cb) { if (typeof cb === 'function') worldHooks.add(cb); }
  function onCombatFire(cb) { if (typeof cb === 'function') fireHooks.add(cb); }
  function hasAutoFireRequest(src) { return autoFireRequests.has(src); }
  function setRecoilSuppressed(src, wanted) {
    if (wanted) recoilSuppressors.add(src); else recoilSuppressors.delete(src);
  }
  function isRecoilSuppressed() { return recoilSuppressors.size > 0; }
  function provide(name, value) { features.set(name, value); }
  function getFeature(name) { return name === undefined ? null : (features.get(name) || null); }
  function setShotSnapshot(s) { shotSnapshot = s; }
  function getRawSnapshot() { return shotSnapshot; }

  function getGame() { return game; }
  function getPlayer() {
    return game && game.player ? playerProxy(game.player) : null;
  }
  function eyeVector() {
    const p = getPlayer();
    if (!p || !p.pos) return makeVector();
    const pos = p.pos;
    const height = p.e && Number(p.e.h) > 0.2 ? Number(p.e.h) : 1.8;
    return makeVector(pos.x, pos.y + height - 0.14, pos.z);
  }
  function worldBlocked(a, b) { return !worldLineClear(a, b); }
  function nearestEnemy(player, actors) {
    if (!player || !Array.isArray(actors)) return null;
    let best = null;
    let bestDistance = Infinity;
    for (const actor of actors) {
      if (!isEnemy(actor, player)) continue;
      const d = Math.hypot(
        actor.pos.x - player.pos.x,
        actor.pos.y - player.pos.y,
        actor.pos.z - player.pos.z
      );
      if (d < bestDistance) { bestDistance = d; best = actor; }
    }
    return best;
  }

  function runFireHooks(player, eye, direction) {
    let dir = direction;
    let cancelled = false;
    for (const cb of fireHooks) {
      try {
        const ret = cb(player, eye, dir);
        if (ret === false) cancelled = true;
        else if (ret) dir = ret;
      } catch (_) {}
    }
    return { cancelled, direction: dir };
  }

  function inputButtons() {
    const keys = game && game.keys ? game.keys : {};
    let buttons = 0;
    if (keys.KeyW || keys.ArrowUp || keys.w) buttons |= 1;
    if (keys.Space || keys.space) buttons |= 2;
    if (keys.KeyS || keys.ArrowDown || keys.s) buttons |= 4;
    if (keys.ShiftLeft || keys.ShiftRight) buttons |= 8;
    if (keys.ControlLeft || keys.ControlRight || keys.KeyC || keys.c) buttons |= 16;
    return buttons;
  }

  const bridge = {
    game: 'potatoepic',
    active: true,
    onConfig,
    onBeforePlayerUpdate,
    onBeforeArsenalUpdate,
    onAfterArsenalUpdate(cb) { if (typeof cb === 'function') frameCallbacks.push(cb); },
    onWorldMove,
    onCombatFire,
    onReset,
    requestAutoFire,
    hasAutoFireRequest,
    rayAabb,
    getContext,
    getGH,
    getGame,
    getPlayer,
    eyeVector,
    isEnemy,
    nearestEnemy,
    headPoint,
    headBox,
    worldLineClear,
    worldBlocked,
    provide,
    getFeature,
    V3: makeVector,
    setShotSnapshot,
    getRawSnapshot,
    setRecoilSuppressed,
    isRecoilSuppressed,
    clamp(value, min, max) {
      const number = Number(value);
      return Math.max(min, Math.min(max, Number.isFinite(number) ? number : min));
    },
    wrapAngle(value) {
      let angle = Number(value) || 0;
      while (angle > Math.PI) angle -= Math.PI * 2;
      while (angle < -Math.PI) angle += Math.PI * 2;
      return angle;
    }
  };

  Object.defineProperties(bridge, {
    physicalRmb: { get() { return Boolean(game?.mouseBtn?.[2]); } },
    physicalLmb: { get() { return Boolean(game?.mouseBtn?.[0]); } },
    physicalW: { get() { return !!(game?.keys?.KeyW || game?.keys?.w || game?.keys?.ArrowUp); } },
    physicalA: { get() { return !!(game?.keys?.KeyA || game?.keys?.a || game?.keys?.ArrowLeft); } },
    physicalS: { get() { return !!(game?.keys?.KeyS || game?.keys?.s || game?.keys?.ArrowDown); } },
    physicalD: { get() { return !!(game?.keys?.KeyD || game?.keys?.d || game?.keys?.ArrowRight); } },
    physicalShiftLeft: { get() { return !!(game?.keys?.ShiftLeft || game?.keys?.shift); } },
    physicalShiftRight: { get() { return !!(game?.keys?.ShiftRight || game?.keys?.shift); } },
    physicalSpace: { get() { return !!(game?.keys?.Space || game?.keys?.space || game?.keys?.[' ']); } },
    uiOpen: { get() { return Boolean(game?.ui?.screen); } },
    latestOnlineJumpHeld: { get() { return !!(game?.keys?.Space || game?.keys?.space); } }
  });

  window.addEventListener('message', (event) => {
    if (!allowedParentOrigin(event.origin) || !event.data || typeof event.data !== 'object') {
      return;
    }
    const data = event.data;

    if (data.channel === 'erosclient-levelinfo' && data.type === 'request') {
      postLevelInfo(performance.now());
      return;
    }

    /* 外框页打开 Rise 风格 NameTags 后下发投影配置 */
    if (data.channel === 'erosclient-nametags' && data.type === 'config') {
      nameTagConfig = {
        enabled: Boolean(data.enabled),
        player: data.player !== false,
        invisibles: Boolean(data.invisibles),
        animals: Boolean(data.animals),
        mobs: Boolean(data.mobs),
        teammates: data.teammates !== false
      };
      return;
    }

    const handlers = configHandlers.get(data.channel);
    if (!handlers) return;
    for (const callback of handlers) {
      try {
        callback(data);
      } catch {

      }
    }
  });

  function installAntiCheatSink() {
    if (typeof WebSocket !== 'function' || WebSocket.__erosclientIcSink) {
      return;
    }

    const NativeWebSocket = WebSocket;
    const cleanXz = new Map();
    let cleanXzObject = null;

    function captureCleanXz() {
      const xz = window.XZ;

      if (!xz) {
        return;
      }

      if (cleanXzObject !== xz) {
        cleanXzObject = xz;
        cleanXz.clear();

        for (const key of Object.getOwnPropertyNames(xz)) {
          let value;

          try {
            value = xz[key];
          } catch {
            continue;
          }

          if (typeof value === 'function') {
            cleanXz.set(key, value);
          }
        }
      }

      if (typeof window.__erosclientOnFiredBase === 'function') {
        cleanXz.set('onFired', window.__erosclientOnFiredBase);
      }
    }

    function withCleanXzFunctions() {
      const xz = window.XZ;

      if (!xz || xz !== cleanXzObject) {
        return () => {};
      }

      const saved = [];

      for (const [key, clean] of cleanXz) {
        let descriptor;

        try {
          descriptor = Object.getOwnPropertyDescriptor(xz, key);
        } catch {
          continue;
        }

        if (!descriptor || descriptor.value === clean) {
          continue;
        }

        try {
          Object.defineProperty(xz, key, {
            configurable: true,
            writable: true,
            value: clean
          });
          saved.push([key, descriptor]);
        } catch {

        }
      }

      return () => {
        for (let index = saved.length - 1; index >= 0; index--) {
          const [key, descriptor] = saved[index];

          try {
            Object.defineProperty(xz, key, descriptor);
          } catch {

          }
        }
      };
    }

    function isDetectionKey(key) {
      return typeof key === 'string' && /^(?:pre|n|ref|mark|dom|xz|prop|data|cheat|dev):/.test(key);
    }

    function isIcqEvent(event) {
      if (typeof event?.data !== 'string' || !event.data.includes('"icq"')) {
        return false;
      }

      return true;
    }

    function withCleanFindings(handler, thisArg, event) {
      const nativeSlice = Array.prototype.slice;
      const nativeJoin = Array.prototype.join;
      const nativeOwnNames = Object.getOwnPropertyNames;
      const restoreXz = withCleanXzFunctions();
      const hiddenDom = [];
      const hiddenStorage = [];
      const erosclientName = /erosclient/i;

      try {
        for (const element of document.querySelectorAll('[id*="erosclient" i], [class*="erosclient" i]')) {
          const parent = element.parentNode;

          if (!parent || !element.isConnected) {
            continue;
          }

          hiddenDom.push({ element, parent, next: element.nextSibling });
          parent.removeChild(element);
        }
      } catch {

      }

      try {
        for (let index = 0; index < localStorage.length; index++) {
          const key = localStorage.key(index);

          if (!key || !erosclientName.test(key)) {
            continue;
          }

          hiddenStorage.push([key, localStorage.getItem(key)]);
          localStorage.removeItem(key);
          index--;
        }
      } catch {

      }

      Object.getOwnPropertyNames = function getOwnPropertyNames(target) {
        return nativeOwnNames.call(Object, target)
          .filter((name) => typeof name !== 'string' || !erosclientName.test(name));
      };

      Array.prototype.slice = function slice(start, end) {
        const result = nativeSlice.call(this, start, end);

        if (Array.isArray(result) && result.length && result.every(isDetectionKey)) {
          return result.filter((key) => !isDetectionKey(key));
        }

        return result;
      };

      Array.prototype.join = function join(separator) {
        if (Array.isArray(this) && this.length && this.every(isDetectionKey)) {
          return '';
        }

        return nativeJoin.call(this, separator);
      };

      try {
        return handler.call(thisArg, event);
      } finally {
        Array.prototype.slice = nativeSlice;
        Array.prototype.join = nativeJoin;
        Object.getOwnPropertyNames = nativeOwnNames;

        for (const { element, parent, next } of hiddenDom) {
          try {
            parent.insertBefore(element, next && next.parentNode === parent ? next : null);
          } catch {

          }
        }

        for (const [key, value] of hiddenStorage) {
          try {
            if (value === null) {
              localStorage.removeItem(key);
            } else {
              localStorage.setItem(key, value);
            }
          } catch {

          }
        }

        restoreXz();
      }
    }

    const nativeOnMessage = Object.getOwnPropertyDescriptor(NativeWebSocket.prototype, 'onmessage');
    const messageHandlers = new WeakMap();

    if (nativeOnMessage?.get && nativeOnMessage?.set) {
      try {
        Object.defineProperty(NativeWebSocket.prototype, 'onmessage', {
          configurable: true,
          enumerable: true,
          get() {
            return messageHandlers.get(this) ?? nativeOnMessage.get.call(this);
          },
          set(handler) {
            if (typeof handler !== 'function') {
              messageHandlers.delete(this);
              nativeOnMessage.set.call(this, handler);
              return;
            }

            messageHandlers.set(this, handler);
            nativeOnMessage.set.call(this, function onMessage(event) {
              if (!isIcqEvent(event)) {
                return handler.call(this, event);
              }

              return withCleanFindings(handler, this, event);
            });
          }
        });
      } catch {

      }
    }

    const PatchedWebSocket = function ErosClientWebSocket(...args) {
      const socket = new NativeWebSocket(...args);
      const nativeSend = socket.send;

      Object.defineProperty(socket, 'send', {
        configurable: true,
        value: function send(data) {
          if (typeof data === 'string' && data.includes('"ic"')) {
            try {
              if (JSON.parse(data)?.t === 'ic') {
                return undefined;
              }
            } catch {

            }
          }

          return nativeSend.call(socket, data);
        }
      });

      return socket;
    };

    PatchedWebSocket.prototype = NativeWebSocket.prototype;

    for (const key of ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED']) {
      if (key in NativeWebSocket) {
        PatchedWebSocket[key] = NativeWebSocket[key];
      }
    }

    try {
      Object.setPrototypeOf(PatchedWebSocket, NativeWebSocket);
    } catch {

    }

    Object.defineProperty(PatchedWebSocket, '__erosclientIcSink', { value: true });
    window.WebSocket = PatchedWebSocket;
    captureCleanXz();
    setInterval(captureCleanXz, 5);
  }
  // ACF 统一接管 WebSocket 检测面，桥接不再替换 WebSocket。

  window.ErosClientGame = bridge;
  installGameHooks();
  setInterval(installGameHooks, 250);
  window.requestAnimationFrame(runFrame);
})();
}catch(_e){try{window.__SX_FAIL.push('extension/potato-game-bridge.js')}catch(_){};__SX_ERRS.push('SEG@extension/potato-game-bridge.js: '+(_e&&_e.message));}
;try{window.__SX_SEGS.push('extension/potato-game-bridge.js')}catch(_){}
