(() => {
  'use strict';

  const CHANNEL = 'rise-possessed';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const GAME_PREFIX = '/toy/potatoepic/';
  const HEARTBEAT_MS = 500;
  const LOOP_MS = 50;
  const TOP_BENCH = 2147483647;
  const TOP_CORES = 2147483647;
  const BOT_NAME = '土豆味小哲';

  if (location.hostname === 'www.bilibilitoy.com' && location.pathname.startsWith(GAME_PREFIX)) {
    bootGame();
    return;
  }

  let cachedFrame = null;
  let lastKey = '';
  let lastAt = 0;

  function findGameFrame() {
    if (cachedFrame?.isConnected && String(cachedFrame.src).startsWith(GAME_ORIGIN + GAME_PREFIX)) {
      return cachedFrame;
    }

    cachedFrame = null;

    for (const frame of document.querySelectorAll('iframe')) {
      if (String(frame.src).startsWith(GAME_ORIGIN + GAME_PREFIX)) {
        cachedFrame = frame;
        return frame;
      }
    }

    return null;
  }

  function syncConfig(force = false) {
    const module = getMod('Possessed AI');

    if (!module) {
      return;
    }

    const now = performance.now();
    const renameSetting = module.settings.find((entry) => entry.n === 'Rename');
    const nameSetting = module.settings.find((entry) => entry.n === 'Name');
    const renameName = String(nameSetting && nameSetting.v != null ? nameSetting.v : '').trim() || BOT_NAME;
    const config = {
      channel: CHANNEL,
      type: 'config',
      enabled: Boolean(module.on),
      rename: Boolean(renameSetting ? renameSetting.v : 0),
      renameName
    };
    const key = JSON.stringify(config);

    if (!force && key === lastKey && now - lastAt < HEARTBEAT_MS) {
      return;
    }

    const frame = findGameFrame();

    if (!frame?.contentWindow) {
      return;
    }

    frame.contentWindow.postMessage(config, GAME_ORIGIN);
    lastKey = key;
    lastAt = now;
  }

  register({
    game: 'potatoepic',
    name: 'Possessed AI',
    desc: 'Possesses a same-team AI bot while keeping your own body silent.',
    cat: 'Misc',
    nm: { l: 'possessedai', ls: 'possessedai', n: 'PossessedAI', ns: 'PossessedAI' },
    disp: '',
    settings: [
      { t: 'b', n: 'Rename', d: 'Renames the possessed bot.', v: 1 },
      { t: 's', n: 'Name', d: 'The name to rename the possessed bot to.', v: '土豆味小哲', e: "!V('Rename')" }
    ],
    defaultOn: false,
    onRender: () => syncConfig(),
    onEnable() {
      lastKey = '';
      lastAt = 0;
      syncConfig(true);
    }
  });

  setInterval(() => syncConfig(), 250);

  function bootGame() {
    let attempts = 0;

    function start() {
      const bridge = window.RiseGame;

      if (!bridge) {
        if (attempts++ < 200) {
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
    let spoofOn = false;
    let spoofUndo = [];
    let frozen = null;
    let possessed = null;
    let matchId = null;
    let onMessageHooked = false;
    let onFiredHooked = false;
    let duelSendHooked = false;
    let actionUntil = 0;
    let dummy = null;
    let ownName = '';
    let posGuard = null;
    let nadeDelta = null;
    let bombEngine = null;
    let bombRulesHooked = false;
    let rosterKey = '';
    let renameOn = true;
    let renameName = BOT_NAME;

    let gameTickHooked = false;
    const pinned = new Set();

    function duelState() {
      const state = window.XZ?.duel;
      return state && typeof state === 'object' ? state : null;
    }

    function gameInstance() {
      try {
        return window.game || null;
      } catch {

      }

      return null;
    }

    function fakeConnection() {
      return {
        type: 'ethernet',
        effectiveType: '4g',
        downlink: 10000,
        downlinkMax: 10000,
        uplink: 10000,
        rtt: 1,
        saveData: false,
        onchange: null,
        addEventListener() {},
        removeEventListener() {},
        dispatchEvent() {
          return true;
        }
      };
    }

    function patchStats(report) {
      try {
        const entries = [];

        if (report && typeof report.forEach === 'function') {
          report.forEach((value) => entries.push(value));
        }

        for (const entry of entries) {
          if (!entry || typeof entry !== 'object') {
            continue;
          }

          if ('currentRoundTripTime' in entry) {
            entry.currentRoundTripTime = 0.001;
          }

          if ('roundTripTime' in entry) {
            entry.roundTripTime = 0.001;
          }

          if ('totalRoundTripTime' in entry) {
            entry.totalRoundTripTime = 0.001;
          }
        }
      } catch {

      }

      return report;
    }

    function captureNatives() {
      try {
        const cores = Object.getOwnPropertyDescriptor(Navigator.prototype, 'hardwareConcurrency');
        const conn = Object.getOwnPropertyDescriptor(Navigator.prototype, 'connection')
          || Object.getOwnPropertyDescriptor(Navigator.prototype, 'webkitConnection');
        const send = WebSocket.prototype.send;
        const dcSend = typeof RTCDataChannel === 'function' && RTCDataChannel.prototype ? RTCDataChannel.prototype.send : null;
        const rtc = window.RTCPeerConnection || window.webkitRTCPeerConnection;
        const stats = rtc && rtc.prototype && typeof rtc.prototype.getStats === 'function' ? rtc.prototype.getStats : null;
        return { cores, conn, send, dcSend, rtc, stats };
      } catch {

      }

      return { cores: null, conn: null, send: null, dcSend: null, rtc: null, stats: null };
    }

    const natives = captureNatives();

    function restoreNatives() {
      try {
        if (natives.cores) {
          Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', natives.cores);
        } else {
          delete Navigator.prototype.hardwareConcurrency;
        }
      } catch {

      }

      try {
        if (natives.conn) {
          Object.defineProperty(Navigator.prototype, 'connection', natives.conn);
        } else {
          delete Navigator.prototype.connection;
        }

        delete Navigator.prototype.webkitConnection;
      } catch {

      }

      try {
        if (natives.send) {
          WebSocket.prototype.send = natives.send;
        }
      } catch {

      }

      try {
        if (natives.dcSend && typeof RTCDataChannel === 'function' && RTCDataChannel.prototype) {
          RTCDataChannel.prototype.send = natives.dcSend;
        }
      } catch {

      }

      try {
        if (natives.rtc && natives.stats) {
          natives.rtc.prototype.getStats = natives.stats;
        }
      } catch {

      }
    }

    function applySpoof() {
      if (spoofOn) {
        return;
      }

      spoofOn = true;

      try {
        Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', {
          configurable: true,
          get: () => TOP_CORES
        });
      } catch {

      }

      try {
        const fake = fakeConnection();

        Object.defineProperty(Navigator.prototype, 'connection', {
          configurable: true,
          get: () => fake
        });
        Object.defineProperty(Navigator.prototype, 'webkitConnection', {
          configurable: true,
          get: () => fake
        });
      } catch {

      }

      try {
        const proto = WebSocket.prototype;
        const originalSend = natives.send || proto.send;

        proto.send = function risePossessedSend(data) {
          if (shouldDropAction(data)) {
            return undefined;
          }

          data = rewritePossessedPacket(data);

          try {
            if (typeof data === 'string' && data.indexOf('"bench"') !== -1) {
              const message = JSON.parse(data);

              if (message && typeof message === 'object') {
                if ('bench' in message) {
                  message.bench = TOP_BENCH;
                }

                if ('net' in message) {
                  message.net = 'ethernet';
                }

                if ('cores' in message) {
                  message.cores = TOP_CORES;
                }

                data = JSON.stringify(message);
              }
            }
          } catch {

          }

          return originalSend.call(this, data);
        };
      } catch {

      }

      try {
        const RTC = natives.rtc;
        const originalStats = natives.stats;

        if (RTC && originalStats) {
          RTC.prototype.getStats = function risePossessedStats(...args) {
            const result = originalStats.apply(this, args);

            if (result && typeof result.then === 'function') {
              return result.then(patchStats);
            }

            return patchStats(result);
          };
        }
      } catch {

      }

      try {
        if (natives.dcSend && typeof RTCDataChannel === 'function' && RTCDataChannel.prototype) {
          RTCDataChannel.prototype.send = function risePossessedDcSend(data) {
            if (shouldDropAction(data)) {
              return undefined;
            }

            return natives.dcSend.call(this, rewritePossessedPacket(data));
          };
        }
      } catch {

      }
    }

    function messageOfFrame(parsed) {
      if (Array.isArray(parsed)) {
        if (parsed.length === 2 && parsed[1] && typeof parsed[1] === 'object' && !Array.isArray(parsed[1]) && (typeof parsed[0] === 'number' || Array.isArray(parsed[0]))) {
          return parsed[1];
        }

        if (parsed.length === 2 && parsed[0] && typeof parsed[0] === 'object' && !Array.isArray(parsed[0])) {
          return parsed[0];
        }

        if (parsed.length === 1 && parsed[0] && typeof parsed[0] === 'object' && !Array.isArray(parsed[0])) {
          return parsed[0];
        }

        return null;
      }

      return parsed && typeof parsed === 'object' ? parsed : null;
    }

    function isActionShape(message) {
      if (!message || typeof message !== 'object' || Array.isArray(message)) {
        return false;
      }

      const keys = Object.keys(message);

      if (keys.length < 2 || keys.length > 3) {
        return false;
      }

      let types = 0;
      let numbers = 0;
      let nested = 0;

      for (const key of keys) {
        const value = message[key];

        if (typeof value === 'string') {
          types += 1;
        } else if (typeof value === 'number') {
          numbers += 1;
        } else if (value && typeof value === 'object' && !Array.isArray(value)) {
          nested += 1;
        } else {
          return false;
        }
      }

      return types === 1 && numbers === 1 && nested <= 1;
    }

    function isDamageReportMessage(message) {
      if (!message || typeof message !== 'object' || Array.isArray(message)) {
        return false;
      }

      const keys = Object.keys(message);

      if (keys.length < 4 || keys.length > 8) {
        return false;
      }

      let tag = false;
      let numbers = 0;
      let bools = 0;
      let arrays = 0;

      for (const key of keys) {
        const value = message[key];

        if (value === 'zh' || value === 'zb') {
          tag = true;
        } else if (typeof value === 'number') {
          numbers += 1;
        } else if (typeof value === 'boolean') {
          bools += 1;
        } else if (value === null || typeof value === 'string') {

        } else if (Array.isArray(value) && value.length === 3 && value.every((n) => typeof n === 'number')) {
          arrays += 1;
        } else {
          return false;
        }
      }

      return tag && numbers === 1 && bools === 1 && arrays <= 3;
    }

    function isPositionPacket(message) {
      if (!message || typeof message !== 'object' || Array.isArray(message)) {
        return false;
      }

      const keys = Object.keys(message);

      if (keys.length < 2 || keys.length > 6) {
        return false;
      }

      let arrays = 0;

      for (const key of keys) {
        const value = message[key];

        if (Array.isArray(value)) {
          if (value.length === 3 && value.every((n) => typeof n === 'number' && Number.isFinite(n))) {
            arrays += 1;
          } else {
            return false;
          }
        } else if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
          return false;
        }
      }

      return arrays >= 1;
    }

    function ownNames() {
      const names = new Set();

      try {
        const g = gameInstance();
        const player = g && g.player;

        if (player && typeof player.name === 'string' && player.name) {
          names.add(player.name);
        }

        const state = duelState();

        if (state && state.meInfo && typeof state.meInfo.name === 'string' && state.meInfo.name) {
          names.add(state.meInfo.name);
        }

        if (state && state.match && Array.isArray(state.match.players)) {
          const me = state.match.players.find((entry) => entry && entry.pid === state.match.pid);

          if (me && typeof me.name === 'string' && me.name) {
            names.add(me.name);
          }
        }

        if (ownName) {
          names.add(ownName);
        }

        const xz = window.XZ;

        if (xz && typeof xz.acctName === 'function') {
          const account = xz.acctName();

          if (typeof account === 'string' && account) {
            names.add(account);
          }
        }

        if (!state || !state.meInfo || !state.meInfo.name) {
          const account = xz && typeof xz.acctName === 'function' ? xz.acctName() : '';
          names.add(typeof account === 'string' && account ? account : '你');
        }
      } catch {

      }

      return names;
    }

    function creditName() {
      if (renameOn) {
        return renameName;
      }

      if (possessed && typeof possessed.name === 'string' && possessed.name) {
        return possessed.name;
      }

      const state = duelState();

      if (state && Array.isArray(state.bots)) {
        const team = teamOf(state);

        for (const bot of state.bots) {
          if (bot && !bot.net && typeof bot.name === 'string' && bot.name && bot.team === team) {
            return bot.name;
          }
        }
      }

      return null;
    }

    function scrubNames(value, names, target) {
      if (typeof value === 'string') {
        return names.has(value) ? target : value;
      }

      if (Array.isArray(value)) {
        for (let index = 0; index < value.length; index += 1) {
          value[index] = scrubNames(value[index], names, target);
        }

        return value;
      }

      if (!value || typeof value !== 'object') {
        return value;
      }

      for (const key of Object.keys(value)) {
        if (names.has(key) && !(target in value)) {
          const entry = value[key];
          delete value[key];
          value[target] = entry;
        }
      }

      for (const key of Object.keys(value)) {
        value[key] = scrubNames(value[key], names, target);
      }

      return value;
    }
    function rewritePossessedPacket(data) {
      if (!enabled || typeof data !== 'string') {
        return data;
      }

      try {
        const parsed = JSON.parse(data);
        let layout = 0;
        let message = null;

        if (Array.isArray(parsed)) {
          if (parsed.length === 2 && parsed[1] && typeof parsed[1] === 'object' && !Array.isArray(parsed[1]) && (typeof parsed[0] === 'number' || Array.isArray(parsed[0]))) {
            message = parsed[1];
            layout = 2;
          } else if (parsed.length === 2 && parsed[0] && typeof parsed[0] === 'object' && !Array.isArray(parsed[0])) {
            message = parsed[0];
            layout = 1;
          }
        } else if (parsed && typeof parsed === 'object') {
          message = parsed;
          layout = 3;
        }

        if (!message) {
          return data;
        }

        let changed = false;

        const target = creditName();

        if (target) {
          const names = ownNames();

          if (names.size) {
            const before = JSON.stringify(message);
            scrubNames(message, names, target);

            if (JSON.stringify(message) !== before) {
              changed = true;
            }
          }

          if (!message.bot && isDamageReportMessage(message)) {
            message.bot = 1;
            message.by = target;
            changed = true;
          }
        }

        if (possessed && Array.isArray(frozen) && isPositionPacket(message)) {
          const g = gameInstance();
          const player = g && g.player;

          if (player && Array.isArray(player.pos)) {
            const delta = [
              Number(frozen[0]) - Number(player.pos[0]),
              Number(frozen[1]) - Number(player.pos[1]),
              Number(frozen[2]) - Number(player.pos[2])
            ];

            if (delta.some((value) => Math.abs(value) > 0.0001)) {
              const keys = Object.keys(message);
              let arrays = 0;

              for (const key of keys) {
                if (Array.isArray(message[key]) && message[key].length === 3) {
                  arrays += 1;
                }
              }

              let shift = delta;

              if (arrays === 2) {
                nadeDelta = delta;
              } else if (arrays === 1 && keys.length === 4 && Array.isArray(nadeDelta)) {
                shift = nadeDelta;
              }

              for (const key of keys) {
                const value = message[key];

                if (Array.isArray(value) && value.length === 3 && value.every((n) => typeof n === 'number' && Number.isFinite(n))) {
                  message[key] = [value[0] + shift[0], value[1] + shift[1], value[2] + shift[2]];
                  break;
                }
              }

              changed = true;
            }
          }
        }

        if (!changed) {
          return data;
        }

        if (layout === 1) {
          return JSON.stringify([message, parsed[1]]);
        }

        if (layout === 2) {
          return JSON.stringify([parsed[0], message]);
        }

        return JSON.stringify(message);
      } catch {

      }

      return data;
    }
    function shouldDropAction(data) {
      if (typeof data !== 'string' || performance.now() > actionUntil) {
        return false;
      }

      try {
        return isActionShape(messageOfFrame(JSON.parse(data)));
      } catch {

      }

      return false;
    }

    function revertSpoof() {
      if (!spoofOn) {
        return;
      }

      spoofOn = false;
      restoreNatives();
    }

    function ensureSpoof() {
      if (!enabled) {
        return;
      }

      try {
        if (spoofOn && navigator.hardwareConcurrency === TOP_CORES) {
          return;
        }
      } catch {

      }

      spoofOn = false;
      applySpoof();
    }
    function pinPosition(pos) {
      if (!pos || typeof pos !== 'object' || pinned.has(pos)) {
        return;
      }

      try {
        pinned.add(pos);
        Object.defineProperty(pos, '__risePossPin', { value: true, configurable: true });
        pos.map = function risePossMap(callback, thisArg) {
          const source = enabled && frozen ? frozen : Array.prototype.slice.call(this);
          return Array.prototype.map.call(source, callback, thisArg);
        };
      } catch {

      }
    }

    function guardPosition(player) {
      if (!player || (posGuard && posGuard.player === player)) {
        return;
      }

      releaseGuard();

      const guard = { player, props: [] };

      for (const key of ['pos', 'prev', 'vel']) {
        try {
          const desc = Object.getOwnPropertyDescriptor(player, key);
          const value = player[key];

          if (!value || typeof value !== 'object') {
            continue;
          }

          Object.defineProperty(player, key, {
            configurable: true,
            enumerable: desc ? Boolean(desc.enumerable) : true,
            get() {
              return value;
            },
            set() {}
          });

          guard.props.push({ key, desc, value });
        } catch {

        }
      }

      if (guard.props.length) {
        posGuard = guard;
      }
    }

    function releaseGuard() {
      if (!posGuard) {
        return;
      }

      const guard = posGuard;
      posGuard = null;

      for (const prop of guard.props) {
        try {
          if (prop.desc) {
            Object.defineProperty(guard.player, prop.key, prop.desc);
          } else {
            delete guard.player[prop.key];
          }
        } catch {

        }
      }
    }

    function unpinAll() {
      for (const pos of pinned) {
        try {
          delete pos.map;
          delete pos.__risePossPin;
        } catch {

        }
      }

      pinned.clear();
    }

    function inspectIncoming(event) {
      try {
        const data = event && event.data;

        if (typeof data !== 'string' || data.charAt(0) !== '{') {
          return;
        }

        const parsed = JSON.parse(data);

        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return;
        }

        const keys = Object.keys(parsed);

        if (keys.length !== 2) {
          return;
        }

        let hasType = false;
        let point = null;

        for (const key of keys) {
          const value = parsed[key];

          if (typeof value === 'string') {
            if (hasType) {
              return;
            }

            hasType = true;
          } else if (Array.isArray(value) && value.length === 3 && value.every((n) => Number.isFinite(n))) {
            if (point) {
              return;
            }

            point = value;
          } else {
            return;
          }
        }

        if (hasType && point) {
          frozen = point.slice();
          return true;
        }
      } catch {

      }

      return false;
    }

    function hookOnMessage() {
      if (onMessageHooked || typeof WebSocket !== 'function') {
        return;
      }

      try {
        const proto = WebSocket.prototype;
        const desc = Object.getOwnPropertyDescriptor(proto, 'onmessage');

        if (!desc || typeof desc.set !== 'function' || typeof desc.get !== 'function') {
          return;
        }

        Object.defineProperty(proto, 'onmessage', {
          configurable: true,
          enumerable: true,
          get() {
            return desc.get.call(this);
          },
          set(handler) {
            if (typeof handler !== 'function') {
              return desc.set.call(this, handler);
            }

            const wrapped = function risePossOnMessage(event) {
              if (!enabled) {
                return handler.call(this, event);
              }

              const teleport = inspectIncoming(event);

              if (!teleport || !possessed) {
                return handler.call(this, event);
              }

              const g = gameInstance();
              const player = g && g.player;

              if (!player) {
                return handler.call(this, event);
              }

              const keep = {
                pos: player.pos,
                prev: player.prev,
                vel: player.vel,
                potV: player.potV,
                fallDist: player.fallDist,
                potSlide: player.potSlide
              };

              try {
                return handler.call(this, event);
              } finally {
                player.pos = keep.pos;
                player.prev = keep.prev;
                player.vel = keep.vel;
                player.potV = keep.potV;
                player.fallDist = keep.fallDist;
                player.potSlide = keep.potSlide;
              }
            };

            return desc.set.call(this, wrapped);
          }
        });

        onMessageHooked = true;
      } catch {

      }
    }

    function mirrorShot(gameArg, shooter) {
      try {
        const bot = possessed;

        if (!bot || !shooter || shooter !== gameArg?.player) {
          return;
        }

        const pos = shooter.pos;

        if (!Array.isArray(pos)) {
          return;
        }

        const yaw = Number(shooter.yaw) || 0;
        const pitch = Number(shooter.pitch) || 0;
        const cp = Math.cos(pitch);
        const dx = -Math.sin(yaw) * cp;
        const dy = -Math.sin(pitch);
        const dz = Math.cos(yaw) * cp;
        const eye = [Number(pos[0]), Number(pos[1]) + 1.62, Number(pos[2])];
        const range = 32;

        bot.shot = [
          eye[0] + dx * range,
          eye[1] + dy * range,
          eye[2] + dz * range
        ];
      } catch {

      }
    }

    function hookOnFired() {
      if (onFiredHooked) {
        return;
      }

      const xz = window.XZ;

      if (!xz || typeof xz.onFired !== 'function') {
        return;
      }

      const original = xz.onFired;

      xz.onFired = function risePossOnFired(...args) {
        const argsGame = args[0];
        const shooter = args[1];

        if (enabled && possessed && shooter && argsGame && shooter === argsGame.player) {
          actionUntil = performance.now() + 150;
        }

        const result = original.apply(this, args);

        if (enabled) {
          mirrorShot(argsGame, shooter);
        }

        return result;
      };

      onFiredHooked = true;
    }

    function hookDuelSend() {
      if (duelSendHooked) {
        return;
      }

      const xz = window.XZ;

      if (!xz || typeof xz.duelSend !== 'function') {
        return;
      }

      const original = xz.duelSend;

      xz.duelSend = function risePossDuelSend(message, ...rest) {
        if (enabled && possessed && message && message.t === 'k') {
          return false;
        }

        return original.apply(this, [message, ...rest]);
      };

      duelSendHooked = true;
    }

    function removeDummy() {
      if (!dummy) {
        return;
      }

      const g = gameInstance();

      if (g && Array.isArray(g.entities)) {
        const index = g.entities.indexOf(dummy);

        if (index !== -1) {
          g.entities.splice(index, 1);
        }
      }

      dummy = null;
    }

    function syncDummy(g) {
      if (!dummy || !Array.isArray(frozen)) {
        return;
      }

      const px = frozen.slice();
      dummy.pos = px;
      dummy.prev = px.slice();
      dummy.netPos = px.slice();
      dummy.vel = [0, 0, 0];
      dummy.lerpN = 0;
      dummy.dead = false;
      dummy.deathTime = 0;
      dummy.invisible = false;
      dummy.yaw = 0;
      dummy.netYaw = 0;
      dummy.netHead = 0;
      dummy.pitch = 0;
      dummy.netPitch = 0;
    }

    function ensureDummy(g) {
      if (dummy) {
        syncDummy(g);
        return;
      }

      const PlayerCtor = typeof NetPlayer === 'function' ? NetPlayer : null;

      if (!PlayerCtor || !g || !Array.isArray(g.entities) || !Array.isArray(frozen)) {
        return;
      }

      try {
        const entity = new PlayerCtor(g, Number(frozen[0]), Number(frozen[1]), Number(frozen[2]), ownName);
        entity.remote = true;
        entity.alwaysTick = true;
        entity.persistent = false;
        entity.xzDuel = true;
        entity.xzMate = true;
        entity.isSavedEntity = () => false;
        entity.maxHealth = 20;
        entity.health = 20;
        entity.look = null;

        if (typeof netEntityTick === 'function') {
          entity.tick = netEntityTick;
        }

        entity.hurt = function risePossDummyHurt() {
          return false;
        };

        dummy = entity;
        syncDummy(g);
        g.entities.push(entity);
      } catch {

      }
    }

    function teamOf(state) {
      return state.myTeam || (state.host ? 'h' : 'g');
    }

    function validBot(bot, state) {
      return Boolean(bot && bot.e && !bot.net && bot.team === teamOf(state));
    }

    function pickBot(state) {
      if (!Array.isArray(state.bots)) {
        return null;
      }

      if (possessed && state.bots.indexOf(possessed) !== -1 && validBot(possessed, state) && !possessed.dead) {
        return possessed;
      }

      const candidates = state.bots.filter((bot) => validBot(bot, state) && !bot.dead);

      if (!candidates.length) {
        return null;
      }

      return candidates[Math.floor(Math.random() * candidates.length)];
    }

    function nameBot(bot) {
      if (!renameOn) {
        return;
      }

      try {
        if (bot.name !== renameName && !bot.__risePossOriginalName) {
          bot.__risePossOriginalName = bot.name;
        }

        bot.name = renameName;

        if (bot.e) {
          bot.e.name = renameName;
        }
      } catch {

      }
    }

    function revertBotNames(state, keep) {
      if (!state || !Array.isArray(state.bots)) {
        return;
      }

      for (const bot of state.bots) {
        if (!bot || bot === keep || !bot.__risePossOriginalName || bot.name === bot.__risePossOriginalName) {
          continue;
        }

        const original = bot.__risePossOriginalName;

        try {
          bot.name = original;

          if (bot.e) {
            bot.e.name = original;
          }
        } catch {

        }

        delete bot.__risePossOriginalName;
      }
    }

    function applyMirror(player, bot) {
      const e = bot.e;

      if (!e) {
        return;
      }

      const pos = player.pos;

      if (!Array.isArray(pos)) {
        return;
      }

      const x = Number(pos[0]);
      const y = Number(pos[1]);
      const z = Number(pos[2]);
      const yaw = Number(player.yaw) || 0;
      const pitch = Number(player.pitch) || 0;
      const px = [x, y, z];

      bot.dead = false;
      bot.respawnAt = 0;
      bot.vx = 0;
      bot.vz = 0;
      bot.way = [];
      bot.goalT = Infinity;
      bot.mode = 'hunt';
      bot.lastSeen = null;
      bot.guess = null;
      bot.seen = 0;
      bot.next = Infinity;
      bot.relT = Infinity;
      bot.mag = 0;
      bot.burst = 0;
      bot.crouch = Boolean(player.sneaking);
      bot.pos = px.slice();
      bot.yaw = yaw;
      bot.ty = y;

      e.pos = px.slice();
      e.prev = px.slice();
      e.netPos = px.slice();
      e.vel = [0, 0, 0];
      e.lerpN = 0;
      e.dead = false;
      e.deathTime = 0;
      e.invisible = true;
      e.yaw = yaw;
      e.netYaw = yaw;
      e.netHead = yaw;
      e.pitch = pitch;
      e.netPitch = pitch;
      e.sneaking = Boolean(player.sneaking);

      if (Number.isFinite(player.health)) {
        e.health = Number(player.health);
      }

      if (Number.isFinite(player.maxHealth)) {
        e.maxHealth = Number(player.maxHealth);
      }

      const held = player.inv ? player.inv.held : null;

      if (held) {
        try {
          const key = window.XZ?.key ? window.XZ.key(held) : null;

          if (key) {
            bot.gun = key;
          }
        } catch {

        }
      }

      try {
        e.heldId = held ?? null;
        e.hand = held ? { id: held, count: 1, dmg: 0 } : null;
      } catch {

      }
    }

    function patchBombEngine(engine) {
      if (!engine || typeof engine !== 'object') {
        return;
      }

      bombEngine = engine;
      rosterKey = '';

      if (typeof engine.kill === 'function' && !engine.__risePossKill) {
        const originalKill = engine.kill;

        engine.kill = function risePossKill(seat, event) {
          try {
            if (enabled && event && typeof event === 'object' && typeof event.kn === 'string' && ownNames().has(event.kn)) {
              const target = creditName();

              if (!target) {
                return undefined;
              }

              event = Object.assign({}, event, { kn: target });

              let present = false;

              try {
                const G = this && this.G;
                const P = G && G.P;
                present = Boolean(P && typeof P.has === 'function' && P.has(String(target).slice(0, 24)));
              } catch {

              }

              if (!present) {
                rosterKey = '';
                syncBombRoster(duelState());
              }
            }
          } catch {

          }

          return originalKill.call(this, seat, event);
        };

        try {
          Object.defineProperty(engine, '__risePossKill', { value: true });
        } catch {

        }
      }

      if (typeof engine.bots === 'function' && !engine.__risePossBots) {
        const originalBots = engine.bots;

        engine.bots = function risePossBots(seat, list) {
          try {
            if (enabled && possessed && Array.isArray(list)) {
              const g = gameInstance();
              const player = g && g.player;
              const pos = player && player.pos;

              if (Array.isArray(pos)) {
                const name = possessed.name;
                const yaw = Number(player.yaw) || 0;

                list = list.map((row) => {
                  if (Array.isArray(row) && row[0] === name) {
                    return [row[0], Number(pos[0]), Number(pos[1]), Number(pos[2]), yaw, row[5], row[6], row[7], row[8]];
                  }

                  return row;
                });
              }
            }
          } catch {

          }

          return originalBots.call(this, seat, list);
        };

        try {
          Object.defineProperty(engine, '__risePossBots', { value: true });
        } catch {

        }
      }

      if (typeof engine.hit === 'function' && !engine.__risePossHit) {
        const originalHit = engine.hit;

        engine.hit = function risePossHit(seat, event, arg) {
          try {
            if (enabled && event && typeof event === 'object' && event.bot && typeof event.by === 'string' && ownNames().has(event.by)) {
              const target = creditName();

              if (!target) {
                return undefined;
              }

              event = Object.assign({}, event, { by: target });
            }
          } catch {

          }

          return originalHit.call(this, seat, event, arg);
        };

        try {
          Object.defineProperty(engine, '__risePossHit', { value: true });
        } catch {

        }
      }
    }

    function hookGameTick() {
      if (gameTickHooked) {
        return;
      }

      let ctor = null;

      try {
        const instance = window.game;
        ctor = instance && instance.constructor ? instance.constructor : window.Game || null;
      } catch {

      }

      if (!ctor || !ctor.prototype || typeof ctor.prototype.tick !== 'function') {
        return;
      }

      const original = ctor.prototype.tick;

      ctor.prototype.tick = function risePossGameTick(...args) {
        const result = original.apply(this, args);

        if (enabled) {
          try {
            possessTick();
          } catch {

          }
        }

        return result;
      };

      gameTickHooked = true;
    }

    function hookBombRules() {
      if (bombRulesHooked) {
        return;
      }

      const rules = window.BombRules;

      if (!rules || typeof rules.create !== 'function') {
        return;
      }

      const originalCreate = rules.create;

      rules.create = function risePossCreate(...args) {
        const engine = originalCreate.apply(this, args);

        try {
          patchBombEngine(engine);
        } catch {

        }

        try {
          if (enabled) {
            possessTick();
          }
        } catch {

        }

        return engine;
      };

      try {
        Object.defineProperty(rules, '__risePossCreate', { value: true });
      } catch {

      }

      bombRulesHooked = true;
    }

    function rosterOutOfSync(list) {
      try {
        const G = bombEngine && bombEngine.G;
        const P = G && G.P;

        if (!P || typeof P.get !== 'function') {
          return false;
        }

        for (const row of list) {
          const entry = P.get(row[0]);

          if (!entry || entry.gone || entry.team !== row[1]) {
            return true;
          }
        }
      } catch {

      }

      return false;
    }

    function alignRosterAlive(state) {
      try {
        const G = bombEngine && bombEngine.G;
        const P = G && G.P;

        if (!P || typeof P.get !== 'function' || !Array.isArray(state.bots)) {
          return;
        }

        for (const bot of state.bots) {
          if (!bot || bot.dead) {
            continue;
          }

          const entry = P.get(String(bot.name));

          if (entry && entry.bot && !entry.alive) {
            entry.alive = true;
          }
        }
      } catch {

      }
    }

    function syncBombRoster(state) {
      if (!bombEngine || typeof bombEngine.roster !== 'function' || !state || !Array.isArray(state.bots)) {
        return;
      }

      const list = state.bots.map((bot) => [String(bot.name), bot.team === 'h' ? 'h' : 'g']);
      const key = JSON.stringify(list);

      if (key === rosterKey && !rosterOutOfSync(list)) {
        return;
      }

      rosterKey = key;

      try {
        bombEngine.roster(1, list);
      } catch {

      }

      alignRosterAlive(state);
    }

    function patchBotHurt(bot) {
      const e = bot && bot.e;

      if (!e || e.__risePossHurt || typeof e.hurt !== 'function') {
        return;
      }

      const original = e.hurt;

      const wrapped = function risePossBotHurt(dmg, opts) {
        try {
          const g = gameInstance();

          if (enabled && possessed && opts && opts.attacker && g && opts.attacker === g.player && Array.isArray(frozen)) {
            if (opts.hit && Array.isArray(opts.hit.o)) {
              opts.hit.o = [Number(frozen[0]), Number(frozen[1]) + 1.62, Number(frozen[2])];
            }

            opts.knockFrom = [Number(frozen[0]), Number(frozen[1]), Number(frozen[2])];
          }
        } catch {

        }

        return original.apply(this, arguments);
      };

      try {
        e.hurt = wrapped;
        e.__risePossHurt = true;
      } catch {

      }
    }

    function possessTick() {
      if (!enabled) {
        return;
      }

      const state = duelState();
      const g = gameInstance();
      const player = g && g.player;

      if (!state || !player || !Array.isArray(player.pos)) {
        return;
      }

      ensureSpoof();

      if (state.match && state.match.id !== matchId) {
        matchId = state.match.id;
        frozen = null;
      }

      if (!ownName) {
        ownName = String(player.name || (state.meInfo && state.meInfo.name) || '');
      }

      if (!frozen) {
        frozen = player.pos.slice();
      }

      pinPosition(player.pos);

      if (state.st !== 'play') {
        releaseGuard();
        return;
      }

      guardPosition(player);

      if (!state.host || !Array.isArray(state.bots)) {
        return;
      }

      ensureDummy(g);

      for (const candidate of state.bots) {
        patchBotHurt(candidate);
      }

      syncBombRoster(state);

      const bot = pickBot(state);

      if (!bot) {
        possessed = null;
        return;
      }

      if (renameOn) {
        revertBotNames(state, bot);
      } else {
        revertBotNames(state, null);
      }

      possessed = bot;
      nameBot(bot);
      syncBombRoster(state);
      applyMirror(player, bot);
    }

    hookOnMessage();
    setInterval(() => {
      hookOnMessage();
      hookOnFired();
      hookDuelSend();
      hookGameTick();
      hookBombRules();
      possessTick();
    }, LOOP_MS);

    bridge.onBeforePlayerUpdate(() => {
      if (enabled) {
        possessTick();
      }
    });

    bridge.onConfig(CHANNEL, (data) => {
      if (!data || data.type !== 'config') {
        return;
      }

      const nextName = typeof data.renameName === 'string' && data.renameName.trim() ? data.renameName.trim().slice(0, 24) : BOT_NAME;

      if (nextName !== renameName) {
        renameName = nextName;
        revertBotNames(duelState(), null);

        if (enabled) {
          possessTick();
        }
      }

      const nextRename = data.rename !== false;

      if (nextRename !== renameOn) {
        renameOn = nextRename;

        if (!renameOn) {
          revertBotNames(duelState(), null);
          syncBombRoster(duelState());
        } else if (enabled) {
          possessTick();
        }
      }

      const next = Boolean(data.enabled);

      if (next === enabled) {
        return;
      }

      enabled = next;

      if (enabled) {
        applySpoof();
        hookOnFired();
        hookDuelSend();
        hookGameTick();
        hookBombRules();
        possessTick();
        return;
      }

      revertSpoof();
      releaseGuard();
      removeDummy();
      unpinAll();
      rosterKey = '';
      frozen = null;
      possessed = null;
      matchId = null;
      ownName = '';
      actionUntil = 0;
    });
  }
})();
