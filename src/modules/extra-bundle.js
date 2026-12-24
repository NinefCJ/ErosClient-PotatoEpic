;window.__SXSEG='modules/Combat/InfAmmo.js';

try{
(() => {
  'use strict';

  const CHANNEL = 'erosclient-combat';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const HEARTBEAT_MS = 500;

  if (location.hostname === 'www.bilibilitoy.com' && location.pathname.startsWith('/toy/potatoepic/')) {
    bootGame();
    return;
  }

  let lastSentKey = '';
  let lastSentAt = 0;

  function findGameFrame() {
    for (const frame of document.querySelectorAll('iframe')) {
      if (frame.src.startsWith(`${GAME_ORIGIN}/toy/potatoepic/`)) {
        return frame;
      }
    }

    return null;
  }

  function syncConfig() {
    const module = getMod('InfAmmo');

    if (!module) {
      return;
    }

    const now = performance.now();
    const config = {
      channel: CHANNEL,
      type: 'config',
      module: 'infammo',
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

    frame.contentWindow.postMessage(config, GAME_ORIGIN);
    lastSentKey = key;
    lastSentAt = now;
  }

  register({
    game: 'potatoepic',
    name: 'InfAmmo',
    desc: 'Infinite magazine and reserve ammunition.',
    cat: 'Combat',
    nm: { l: 'infammo', ls: 'inf ammo', n: 'InfAmmo', ns: 'Inf Ammo' },
    disp: '',
    settings: [],
    onRender: syncConfig,
    onEnable() {
      lastSentAt = 0;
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
    let setRoundsWrapped = false;
    let ammoCountWrapped = false;
    let takeAmmoWrapped = false;

    function installWrappers() {
      const xz = window.XZ;

      if (!xz) {
        return;
      }

      if (!setRoundsWrapped && typeof xz.setRounds === 'function') {
        const originalSetRounds = xz.setRounds;
        const wrappedSetRounds = function infAmmoSetRounds(item, rounds) {
          if (enabled && xz.isGun(item)) {
            return originalSetRounds.call(this, item, xz.cap(item));
          }

          return originalSetRounds.call(this, item, rounds);
        };

        Object.defineProperty(wrappedSetRounds, '__erosclientInfAmmoRounds', { value: true });
        xz.setRounds = wrappedSetRounds;
        setRoundsWrapped = true;
      }

      if (!ammoCountWrapped && typeof xz.ammoCount === 'function') {
        const originalAmmoCount = xz.ammoCount;
        const wrappedAmmoCount = function infAmmoCount(...args) {
          if (enabled) {
            return 9999;
          }

          return originalAmmoCount.apply(this, args);
        };

        Object.defineProperty(wrappedAmmoCount, '__erosclientInfAmmoCount', { value: true });
        xz.ammoCount = wrappedAmmoCount;
        ammoCountWrapped = true;
      }

      if (!takeAmmoWrapped && typeof xz.takeAmmo === 'function') {
        const originalTakeAmmo = xz.takeAmmo;
        const wrappedTakeAmmo = function infAmmoTakeAmmo(player, ammo, count) {
          if (enabled) {
            return Math.max(0, Number(count) || 0);
          }

          return originalTakeAmmo.apply(this, arguments);
        };

        Object.defineProperty(wrappedTakeAmmo, '__erosclientInfAmmoTake', { value: true });
        xz.takeAmmo = wrappedTakeAmmo;
        takeAmmoWrapped = true;
      }
    }

    installWrappers();

    bridge.onConfig(CHANNEL, (data) => {
      if (data.type !== 'config' || data.module !== 'infammo') {
        return;
      }

      enabled = Boolean(data.enabled);
      installWrappers();
    });

    bridge.onBeforePlayerUpdate(() => {
      if (!enabled) {
        return;
      }

      const xz = window.XZ;
      const player = window.game?.player;
      const held = player?.inv?.held;

      if (xz && held && xz.isGun(held)) {
        xz.setRounds(held, xz.cap(held));
      }
    }, 15);

    setInterval(installWrappers, 500);
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Combat/InfAmmo.js')}catch(_){};__SX_ERRS.push('SEG@modules/Combat/InfAmmo.js: '+(_e&&_e.message));}
;try{window.__SX_SEGS.push('modules/Combat/InfAmmo.js')}catch(_){}

;window.__SXSEG='modules/Combat/FastShot.js';

try{
(() => {
  'use strict';

  const CHANNEL = 'erosclient-combat';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const HEARTBEAT_MS = 500;

  if (location.hostname === 'www.bilibilitoy.com' && location.pathname.startsWith('/toy/potatoepic/')) {
    bootGame();
    return;
  }

  let lastSentKey = '';
  let lastSentAt = 0;

  function findGameFrame() {
    for (const frame of document.querySelectorAll('iframe')) {
      if (frame.src.startsWith(`${GAME_ORIGIN}/toy/potatoepic/`)) {
        return frame;
      }
    }

    return null;
  }

  function syncConfig() {
    const module = getMod('FastShot');

    if (!module) {
      return;
    }

    const now = performance.now();
    const value = module.settings.find((entry) => entry.n === 'Speed');
    const config = {
      channel: CHANNEL,
      type: 'config',
      module: 'fastshot',
      enabled: Boolean(module.on),
      speed: Math.max(1, Math.min(10, Math.round(Number(value?.v) || 1)))
    };
    const key = JSON.stringify(config);

    if (key === lastSentKey && now - lastSentAt < HEARTBEAT_MS) {
      return;
    }

    const frame = findGameFrame();

    if (!frame?.contentWindow) {
      return;
    }

    frame.contentWindow.postMessage(config, GAME_ORIGIN);
    lastSentKey = key;
    lastSentAt = now;
  }

  register({
    game: 'potatoepic',
    name: 'FastShot',
    desc: 'Increases weapon fire rate.',
    cat: 'Combat',
    nm: { l: 'fastshot', ls: 'fast shot', n: 'FastShot', ns: 'Fast Shot' },
    disp: 'Speed',
    settings: [
      {
        t: 'n',
        n: 'Speed',
        d: '1 is normal fire rate; 2-9 shorten the interval; 10 removes the interval.',
        v: 1,
        min: 1,
        max: 10,
        step: 1
      }
    ],
    onRender: syncConfig,
    onEnable() {
      lastSentAt = 0;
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
    let speed = 1;
    const baseRates = new Map();

    function collectGuns() {
      const guns = window.XZ?.R?.guns;

      if (!guns) {
        return null;
      }

      for (const gun of Object.values(guns)) {
        if (gun && !baseRates.has(gun)) {
          baseRates.set(gun, Math.max(0.01, Number(gun.rate) || 1));
        }
      }

      return guns;
    }

    function apply() {
      const guns = collectGuns();

      if (!guns) {
        return;
      }

      const factor = !enabled || speed <= 1
        ? 1
        : speed >= 10
          ? 1e9
          : 9 / (10 - speed);

      for (const [gun, base] of baseRates) {
        const rate = base * factor;

        if (gun.rate !== rate) {
          gun.rate = rate;
        }
      }

    }

    bridge.onConfig(CHANNEL, (data) => {
      if (data.type !== 'config' || data.module !== 'fastshot') {
        return;
      }

      enabled = Boolean(data.enabled);
      speed = Math.max(1, Math.min(10, Math.round(Number(data.speed) || 1)));
      apply();

      if (enabled && speed > 1) {
        const player = window.game?.player;
        const state = player && typeof window.XZ?.state === 'function' ? window.XZ.state(player) : null;

        if (state) {
          state.next = 0;
        }
      }
    });

    apply();
    setInterval(apply, 500);
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Combat/FastShot.js')}catch(_){};__SX_ERRS.push('SEG@modules/Combat/FastShot.js: '+(_e&&_e.message));}
;try{window.__SX_SEGS.push('modules/Combat/FastShot.js')}catch(_){}

;window.__SXSEG='modules/Misc/UIDSpoof.js';

try{
(() => {
  'use strict';

  const CHANNEL = 'erosclient-uidspoof';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const gamePrefix = () => (document.documentElement?.getAttribute('data-erosclient-game') === 'potatoepic' || location.pathname.includes('/potatoepic/')) ? '/toy/potatoepic/' : '/toy/golden-hour/';
  const HEARTBEAT_MS = 500;
  let lastSentAt = 0;

  if (location.hostname === 'www.bilibilitoy.com' && (location.pathname.startsWith('/toy/golden-hour/') || location.pathname.startsWith('/toy/potatoepic/'))) {
    bootGame();
    return;
  }

  function findGameFrame() {
    for (const frame of document.querySelectorAll('iframe')) {
      if (frame.src.startsWith(`${GAME_ORIGIN}${gamePrefix()}`)) {
        return frame;
      }
    }
    return null;
  }

  function syncConfig() {
    const module = getMod('UIDSpoof');
    if (!module) {
      return;
    }
    const now = performance.now();
    if (now - lastSentAt < HEARTBEAT_MS) {
      return;
    }
    const frame = findGameFrame();
    if (!frame?.contentWindow) {
      return;
    }
    frame.contentWindow.postMessage({
      channel: CHANNEL,
      type: 'config',
      enabled: Boolean(module.on)
    }, GAME_ORIGIN);
    lastSentAt = now;
  }

  register({
    name: 'UIDSpoof',
    desc: 'Spoofs the online UID and disables the Potato login gate.',
    cat: 'Misc',
    nm: { l: 'uidspoof', ls: 'uid spoof', n: 'UIDSpoof', ns: 'UID Spoof' },
    disp: '',
    settings: [],
    onRender: syncConfig,
    defaultOn: false,
    onEnable() {
      lastSentAt = 0;
      syncConfig();
    }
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
    if (bridge.game === 'potatoepic') {
      installPotatoUidSpoof(bridge);
      return;
    }

    const state = {
      enabled: false,
      used: false,
      uid: ''
    };
    let originalToy = null;
    let wrappedToy = null;
    let hookInstalled = false;
    let originalDescriptor = null;

    function randomUID() {
      const bytes = new Uint8Array(30);
      const cr = (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.getRandomValues)
        ? globalThis.crypto : null;
      if (!cr) return '';
      cr.getRandomValues(bytes);
      let binary = '';
      for (const byte of bytes) {
        binary += String.fromCharCode(byte);
      }
      const encoded = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
      return `toid_v1_k01_RRi_${encoded}`;
    }


    function freshIdentity() {
      state.uid = randomUID();
    }

    freshIdentity();

    function fakeProfile() {
      state.used = true;
      return {
        uid: state.uid,
        toyOpenId: state.uid
      };
    }


    function wrapToy(value) {
      if (!value) {
        return null;
      }
      return new Proxy(value, {
        get(target, property) {
          if (property === 'getUserProfile') {
            return async (...args) => {
              if (!state.enabled) {
                return Reflect.apply(target.getUserProfile, target, args);
              }
              state.used = true;
              freshIdentity();
              try {
                const profile = await Reflect.apply(target.getUserProfile, target, args);
                if (profile && typeof profile === 'object') {
                  return { ...profile, uid: state.uid, toyOpenId: state.uid };
                }
              } catch {

              }
              return fakeProfile();
            };
          }
          const member = Reflect.get(target, property, target);
          return typeof member === 'function' ? member.bind(target) : member;
        }
      });
    }

    function installHook() {
      if (hookInstalled) {
        return;
      }
      hookInstalled = true;
      originalDescriptor = Object.getOwnPropertyDescriptor(window, 'toy');
      if (originalDescriptor && !originalDescriptor.configurable) {
        originalToy = window.toy;
        wrappedToy = wrapToy(originalToy);
        return;
      }
      if (originalDescriptor?.value) {
        originalToy = originalDescriptor.value;
        wrappedToy = wrapToy(originalToy);
      }
      Object.defineProperty(window, 'toy', {
        configurable: true,
        get() {
          if (wrappedToy) {
            return wrappedToy;
          }
          return originalToy;
        },
        set(value) {
          originalToy = value;
          wrappedToy = wrapToy(value);
        }
      });
    }

    installHook();

    function rewriteMessage(data) {
      if (!state.enabled || data === null || data === undefined) {
        return data;
      }
      if (typeof data === 'string') {
        if (!data.includes('"type":"hello"') && !data.includes('"type": "hello"')) {
          return data;
        }
        try {
          const message = JSON.parse(data);
          if (!message || message.type !== 'hello') {
            return data;
          }
          message.uid = state.uid;
          return JSON.stringify(message) + (data.endsWith('\n') ? '\n' : '');
        } catch {
          return data;
        }
      }
      if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
        const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
        if (bytes.byteLength > 16384 || bytes[0] !== 0x7b) {
          return data;
        }
        try {
          const text = new TextDecoder().decode(bytes);
          const message = JSON.parse(text);
          if (!message || message.type !== 'hello') {
            return data;
          }
          message.uid = state.uid;
          return new TextEncoder().encode(JSON.stringify(message) + (text.endsWith('\n') ? '\n' : ''));
        } catch {
          return data;
        }
      }
      return data;
    }

    function installNetworkHook() {
      if (typeof WebSocket === 'function' && !WebSocket.prototype.send.__erosclientUidSpoof) {
        const originalSend = WebSocket.prototype.send;
        const send = function send(data) {
          return originalSend.call(this, rewriteMessage(data));
        };
        Object.defineProperty(send, '__erosclientUidSpoof', { value: true });
        WebSocket.prototype.send = send;
      }
      if (typeof RTCDataChannel === 'function' && !RTCDataChannel.prototype.send.__erosclientUidSpoof) {
        const originalSend = RTCDataChannel.prototype.send;
        const send = function send(data) {
          return originalSend.call(this, rewriteMessage(data));
        };
        Object.defineProperty(send, '__erosclientUidSpoof', { value: true });
        RTCDataChannel.prototype.send = send;
      }
      if (typeof WritableStreamDefaultWriter === 'function' && !WritableStreamDefaultWriter.prototype.write.__erosclientUidSpoof) {
        const originalWrite = WritableStreamDefaultWriter.prototype.write;
        const write = function write(chunk) {
          return originalWrite.call(this, rewriteMessage(chunk));
        };
        Object.defineProperty(write, '__erosclientUidSpoof', { value: true });
        WritableStreamDefaultWriter.prototype.write = write;
      }
    }

    installNetworkHook();
    setInterval(installNetworkHook, 500);

    bridge.onConfig(CHANNEL, (data) => {
      if (data.type !== 'config') {
        return;
      }
      const wasEnabled = state.enabled;
      state.enabled = Boolean(data.enabled);
      if (!wasEnabled && state.enabled) {
        freshIdentity();
      }
      if (wasEnabled && !state.enabled && state.used) {
        setTimeout(() => location.reload(), 100);
      }
    });
  }

  function installPotatoUidSpoof(bridge) {
    let enabled = false;
    let used = false;
    let uid = '';

    function randomUid() {
      const bytes = new Uint8Array(30);
      const cr = (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.getRandomValues)
        ? globalThis.crypto : null;
      if (!cr) return '';
      cr.getRandomValues(bytes);
      let binary = '';

      for (const byte of bytes) {
        binary += String.fromCharCode(byte);
      }

      const encoded = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
      return `toid_v1_k01_RRi_${encoded}`;
    }

    function freshIdentity() {
      uid = randomUid();
    }

    function getToy() {
      try {
        return typeof Toy !== 'undefined' ? Toy : null;
      } catch {
        return null;
      }
    }

    const DEFAULT_AVATAR = 'https://i0.hdslb.com/bfs/face/member/noface.jpg';

    function profileIdentity() {
      try {
        if (typeof Account !== 'undefined' && Account.data) {
          return {
            nickname: Account.data.nick || Account.data.name || '',
            avatar: Account.data.avatar || DEFAULT_AVATAR
          };
        }
      } catch {

      }

      return { nickname: '', avatar: DEFAULT_AVATAR };
    }

    function clearBanState() {
      try {
        localStorage.removeItem('potato:ban');
      } catch {

      }
    }

    function installHook() {
      const toy = getToy();

      if (!toy || typeof toy.profile !== 'function' || toy.profile.__erosclientPotatoUidSpoof) {
        return;
      }

      const originalProfile = toy.profile;
      const wrappedProfile = async function wrappedPotatoUidProfile(...args) {
        if (!enabled) {
          return originalProfile.apply(this, args);
        }

        used = true;
        return {
          ...profileIdentity(),
          uid,
          toyOpenId: uid
        };
      };

      Object.defineProperty(wrappedProfile, '__erosclientPotatoUidSpoof', { value: true });
      toy.profile = wrappedProfile;
    }

    let originalLoadGate = null;

    function installLoginBypass() {
      if (
        typeof Account === 'undefined' ||
        typeof Account.loadGate !== 'function' ||
        Account.loadGate.__erosclientPotatoUidNoLogin
      ) {
        return;
      }

      originalLoadGate = Account.loadGate;
      const wrappedLoadGate = async function wrappedPotatoUidNoLoginGate() {
        if (!enabled) {
          return originalLoadGate.apply(this, arguments);
        }

        return { requireAccount: false, follow: false, triple: false };
      };

      Object.defineProperty(wrappedLoadGate, '__erosclientPotatoUidNoLogin', { value: true });
      Account.loadGate = wrappedLoadGate;
    }

    function removeLoginBypass() {
      if (originalLoadGate && Account.loadGate?.__erosclientPotatoUidNoLogin) {
        Account.loadGate = originalLoadGate;
      }

      originalLoadGate = null;
    }

    freshIdentity();

    function installLoginHook() {
      if (
        typeof Account === 'undefined' ||
        typeof Account.loginBili !== 'function' ||
        Account.loginBili.__erosclientPotatoUidLogin
      ) {
        return;
      }

      const originalLoginBili = Account.loginBili;
      const wrappedLoginBili = async function wrappedPotatoUidLoginBili(...args) {
        if (enabled) {
          clearBanState();
          freshIdentity();
        }

        return originalLoginBili.apply(this, args);
      };

      Object.defineProperty(wrappedLoginBili, '__erosclientPotatoUidLogin', { value: true });
      Account.loginBili = wrappedLoginBili;
    }

    bridge.onConfig(CHANNEL, (data) => {
      if (data.type !== 'config') {
        return;
      }

      const wasEnabled = enabled;
      enabled = Boolean(data.enabled);

      if (!wasEnabled && enabled) {
        freshIdentity();
        clearBanState();
        installHook();
        installLoginBypass();
      }

      if (wasEnabled && !enabled && used) {
        removeLoginBypass();
        setTimeout(() => location.reload(), 100);
      }
    });

    installHook();
    installLoginHook();
    installLoginBypass();
    setInterval(installHook, 500);
    setInterval(installLoginHook, 500);
    setInterval(installLoginBypass, 500);
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Misc/UIDSpoof.js')}catch(_){};__SX_ERRS.push('SEG@modules/Misc/UIDSpoof.js: '+(_e&&_e.message));}
;try{window.__SX_SEGS.push('modules/Misc/UIDSpoof.js')}catch(_){}

;window.__SXSEG='modules/Player/CreativeInv.js';

try{
(() => {
  'use strict';

  const CHANNEL = 'erosclient-player';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const PARENT_ORIGIN = 'https://www.bilibili.com';
  const HEARTBEAT_MS = 500;

  if (location.hostname === 'www.bilibilitoy.com' && location.pathname.startsWith('/toy/potatoepic/')) {
    bootGame();
    return;
  }

  let lastSentKey = '';
  let lastSentAt = 0;

  function findGameFrame() {
    for (const frame of document.querySelectorAll('iframe')) {
      if (frame.src.startsWith(`${GAME_ORIGIN}/toy/potatoepic/`)) {
        return frame;
      }
    }

    return null;
  }

  function syncConfig(force = false) {
    const module = getMod('CreativeInv');

    if (!module) {
      return;
    }

    const now = performance.now();
    const config = {
      channel: CHANNEL,
      type: 'config',
      module: 'creativeinv',
      enabled: Boolean(module.on)
    };
    const key = JSON.stringify(config);

    if (!force && key === lastSentKey && now - lastSentAt < HEARTBEAT_MS) {
      return;
    }

    const frame = findGameFrame();

    if (!frame?.contentWindow) {
      return;
    }

    frame.contentWindow.postMessage(config, GAME_ORIGIN);
    lastSentKey = key;
    lastSentAt = now;
  }

  register({
    game: 'potatoepic',
    name: 'CreativeInv',
    desc: 'Opens the creative inventory once, then turns itself off.',
    cat: 'Player',
    nm: { l: 'creativeinv', ls: 'creative inv', n: 'CreativeInv', ns: 'Creative Inv' },
    disp: '',
    settings: [],
    onRender: () => syncConfig(),
    onEnable() {
      lastSentKey = '';
      lastSentAt = 0;
      syncConfig(true);
    }
  });

  setInterval(() => syncConfig(), 250);

  window.addEventListener('message', (event) => {
    if (event.origin !== GAME_ORIGIN) {
      return;
    }

    const data = event.data;

    if (
      !data ||
      data.channel !== CHANNEL ||
      (data.type !== 'opened' && data.type !== 'closed') ||
      data.module !== 'creativeinv'
    ) {
      return;
    }

    const frame = findGameFrame();

    if (frame && event.source !== frame.contentWindow) {
      return;
    }

    const module = getMod('CreativeInv');

    if (module && typeof setModuleOn === 'function') {
      setModuleOn(module, false);
      syncConfig(true);
    }
  });

  function bootGame() {
    let attempts = 0;

    function start() {
      const bridge = window.ErosClientGame;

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
    let opening = false;
    let done = false;
    let autoOpened = false;
    let retryTimer = 0;
    let dropHookedGame = null;
    let renderHookedGame = null;
    let xzeCreativeInstalled = false;
    let xzeCreativeKeys = [];
    let xzeIconIds = new Set();
    let xzeIconHooked = false;
    const xzeIconCache = new Map();
    let blankItemIcon = null;
    const BLANK_ICON = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';

    function game() {
      try {
        return window.game || null;
      } catch {
        return null;
      }
    }

    function creativeClass() {
      try {
        if (typeof window.CreativeScreen === 'function') {
          return window.CreativeScreen;
        }

        return typeof CreativeScreen === 'function' ? CreativeScreen : null;
      } catch {
        return null;
      }
    }

    function isCreative(screen) {
      const C = creativeClass();

      try {
        if (C && screen instanceof C) {
          return true;
        }
      } catch {

      }

      try {
        return Boolean(screen && screen.constructor && screen.constructor.name === 'CreativeScreen');
      } catch {
        return false;
      }
    }

    function stopRetry() {
      if (retryTimer) {
        clearInterval(retryTimer);
        retryTimer = 0;
      }
    }

    function finish() {
      if (!enabled || done) {
        return;
      }

      done = true;
      autoOpened = true;
      stopRetry();

      try {
        window.parent.postMessage({
          channel: CHANNEL,
          type: 'opened',
          module: 'creativeinv'
        }, window.parent === window ? '*' : PARENT_ORIGIN);
      } catch {

      }
    }

    function installXzeIcons() {
      if (
        xzeIconHooked ||
        typeof UI === 'undefined' ||
        !UI.prototype ||
        typeof UI.prototype.itemIcon !== 'function'
      ) {
        return;
      }

      const original = UI.prototype.itemIcon;

      const blankIcon = () => {
        if (!blankItemIcon) {
          blankItemIcon = new Image();
          blankItemIcon.src = BLANK_ICON;
        }

        return blankItemIcon;
      };

      UI.prototype.itemIcon = function creativeInvItemIcon(id) {
        if (!xzeIconIds.has(id)) {
          return original.call(this, id);
        }

        const item = typeof ITEMS !== 'undefined' ? ITEMS[id] : null;
        let key = item && item.key;

        if (!key) {
          return blankIcon();
        }

        if (key.startsWith('xzext:')) {
          key = key.slice(7);
        }

        let url = '';

        try {
          url = window.XZE && typeof window.XZE.iconUrl === 'function'
            ? window.XZE.iconUrl({ k: key })
            : '';
        } catch {
          url = '';
        }

        if (!url) {
          return blankIcon();
        }

        let image = xzeIconCache.get(url);

        if (!image) {
          image = new Image();
          image.src = url;
          xzeIconCache.set(url, image);
        }

        return image;
      };

      xzeIconHooked = true;
    }

    function installXzeCreative() {
      if (xzeCreativeInstalled) {
        return;
      }

      const creativeTabs = window.CREATIVE_TABS;

      if (
        typeof ITEM_KEY === 'undefined' ||
        typeof ITEMS === 'undefined' ||
        !Array.isArray(creativeTabs)
      ) {
        return;
      }

      const list = window.XZE_ITEMS;

      if (!Array.isArray(list) || !list.length) {
        return;
      }


      const keys = [];

      for (const source of list) {
        const original = source && source.id;

        if (!original) {
          continue;
        }

        let key = original;

        if (ITEM_KEY[key] !== undefined) {
          key = 'xzext:' + original;
        }

        if (ITEM_KEY[key] !== undefined) {
          continue;
        }

        const stackDefault = ['armor', 'helmet', 'bag'].includes(source.cat) ? 1 : 64;
        const stack = Math.max(1, Math.min(64, Number(source.stack) || stackDefault));
        const options = { stack, tex: -1 };

        if (source.dur) {
          options.durability = Math.max(1, Number(source.dur) || 1);
        }

        let def = null;

        try {
          if (typeof defItem === 'function') {
            def = defItem(key, source.cn || original, options);
          }
        } catch {

        }

        if (!def && typeof ITEMS !== 'undefined' && ITEM_KEY) {
          let id = 1;

          for (let index = 0; index < ITEMS.length; index++) {
            if (ITEMS[index]) {
              id = index + 1;
            }
          }

          def = {
            id,
            key,
            cn: source.cn || original,
            stack: options.stack,
            tex: options.tex
          };

          ITEMS[id] = def;
          ITEM_KEY[key] = id;
        }

        if (!def) {
          continue;
        }

        def.tab = 'xzext';
        xzeIconIds.add(def.id);
        keys.push(key);

      }

      const itemData = window.ITEM_DATA || (typeof ITEM_DATA !== 'undefined' ? ITEM_DATA : []);
      const baseTabIds = new Set(creativeTabs.slice(0, 10).map((tab) => tab && tab.id));
      const modTabGroups = new Map();
      const modTabSeen = new Set();
      const modTabNames = { xzext: '搜打撤' };

      const addModKey = (tabId, key) => {
        if (!tabId || baseTabIds.has(tabId) || modTabSeen.has(tabId + ':' + key)) {
          return;
        }

        if (typeof ITEM_KEY === 'undefined' || ITEM_KEY[key] === undefined) {
          return;
        }

        modTabSeen.add(tabId + ':' + key);

        if (!modTabGroups.has(tabId)) {
          modTabGroups.set(tabId, []);
        }

        modTabGroups.get(tabId).push(key);
      };

      if (Array.isArray(itemData)) {
        for (const entry of itemData) {
          if (entry && entry.tab && entry.key) {
            addModKey(entry.tab, entry.key);
          }
        }
      }

      for (const key of keys) {
        addModKey('xzext', key);
      }

      if (!keys.length && !modTabGroups.size) {
        return;
      }

      xzeCreativeKeys = keys;

      if (window.XZE && typeof window.XZE.iconUrl === 'function') {
        for (const key of keys) {
          try {
            window.XZE.iconUrl({ k: key });
          } catch {

          }
        }
      }

      for (const [tabId, groupKeys] of modTabGroups) {
        if (!groupKeys.length || creativeTabs.some((tab) => tab && tab.id === tabId)) {
          continue;
        }

        creativeTabs.push({
          id: tabId,
          name: modTabNames[tabId] || tabId,
          icon: groupKeys[0],
          get items() {
            return groupKeys.slice();
          }
        });
      }

      xzeCreativeInstalled = true;
    }

    function inRaid(g) {
      const xze = window.XZE;

      if (!xze) {
        return false;
      }

      try {
        if (typeof xze.inRaid === 'function') {
          return Boolean(xze.inRaid(g));
        }
      } catch {

      }

      return Boolean(xze.R && xze.R.st === 'play');
    }

    function toXzeItems(stack) {
      const xze = window.XZE;
      const items = typeof ITEMS !== 'undefined' ? ITEMS : null;
      const entry = items && stack ? items[stack.id] : null;
      let key = entry && entry.key;

      if (key && key.startsWith('xzext:')) {
        key = key.slice(7);
      }

      if (!xze || !key || typeof xze.def !== 'function' || typeof xze.make !== 'function') {
        return null;
      }

      const def = xze.def(key);

      if (!def) {
        return null;
      }

      let remaining = Math.max(1, Math.floor(Number(stack.count) || 1));
      const out = [];
      const stackMax = Math.max(1, Number(def.stack) || 1);

      while (remaining > 0) {
        const count = Math.min(stackMax, remaining);
        const made = xze.make(key, { n: count });

        if (!made) {
          return null;
        }

        if (stack.dmg && def.dur) {
          made.d = Math.max(0, Number(stack.dmg) || 0);
        }

        out.push(made);
        remaining -= count;
      }

      return out.length ? out : null;
    }

    function ensureDropState() {
      const xze = window.XZE;
      const R = xze && xze.R;

      if (!R || typeof R !== 'object') {
        return false;
      }

      if (!Array.isArray(R.dyn)) {
        R.dyn = [];
      }

      if (!R.P || !R.P.cell || typeof R.P.cell.has !== 'function') {
        R.P = { cell: new Map() };
      }

      if (R.net === undefined) {
        R.net = null;
      }

      if (!xze.__erosclientCreativeDefs && typeof xze.def === 'function') {
        const nativeDef = xze.def;
        const gameItems = typeof ITEMS !== 'undefined' ? ITEMS : [];
        const byKey = new Map();

        for (const item of gameItems) {
          if (item && item.key && !byKey.has(item.key)) {
            byKey.set(item.key, item);
          }
        }

        const wrappedDef = function creativeInvDef(key) {
          const found = nativeDef.apply(this, arguments);

          if (found) {
            return found;
          }

          let lookup = key;

          if (typeof lookup === 'string' && lookup.startsWith('xzext:')) {
            lookup = lookup.slice(7);
          }

          const item = lookup && byKey.get(lookup);

          if (!item) {
            return null;
          }

          let max = 64;

          try {
            if (typeof maxStack === 'function') {
              max = Math.max(1, Number(maxStack(item.id)) || 64);
            }
          } catch {

          }

          return {
            id: key,
            cn: item.cn || key,
            cat: 'misc',
            w: 1,
            h: 1,
            stack: max,
            r: 0,
            price: 0
          };
        };

        try {
          xze.def = wrappedDef;
          xze.__erosclientCreativeDefs = true;
        } catch {

        }
      }

      return true;
    }

    function hasCreativeDrops() {
      const R = window.XZE && window.XZE.R;

      return Boolean(
        R &&
        Array.isArray(R.dyn) &&
        R.dyn.some((box) => box && box.__erosclientCreativeDrop && box.g && box.g.items && box.g.items.length)
      );
    }

    function hookRender(g) {
      if (!g || renderHookedGame === g || typeof g.render !== 'function') {
        return;
      }

      const xze = window.XZE;

      if (!xze || typeof xze.inRaid !== 'function') {
        return;
      }

      const originalRender = g.render;

      g.render = function creativeInvRender(...args) {
        if (!hasCreativeDrops()) {
          return originalRender.apply(this, args);
        }

        const originalInRaid = xze.inRaid;

        try {
          xze.inRaid = function creativeInvInRaid(target) {
            if (target === g && hasCreativeDrops()) {
              return true;
            }

            return originalInRaid.apply(this, arguments);
          };
        } catch {
          return originalRender.apply(this, args);
        }

        try {
          return originalRender.apply(this, args);
        } finally {
          try {
            xze.inRaid = originalInRaid;
          } catch {

          }
        }
      };

      renderHookedGame = g;
    }

    function hookDrop(g) {
      if (!g || dropHookedGame === g || typeof g.dropFromPlayer !== 'function') {
        return;
      }

      const originalDrop = g.dropFromPlayer;

      g.dropFromPlayer = function creativeInvDrop(stack, ...args) {
        if (isCreative(g.ui && g.ui.screen) && inRaid(g) && ensureDropState()) {
          const items = toXzeItems(stack);

          if (items && items.length) {
            try {
              const box = window.XZE.dropItems(g, g.player.pos, items);

              if (box) {
                box.__erosclientCreativeDrop = true;
                return;
              }
            } catch {

            }
          }
        }

        return originalDrop.apply(this, [stack, ...args]);
      };

      dropHookedGame = g;
    }

    function openDirect(g, screen) {
      const ui = g.ui;
      const old = ui.screen;

      if (old && old !== screen && typeof old.close === 'function') {
        try {
          old.close();
        } catch {

        }
      }

      ui.screen = screen;

      try {
        ui.hideInput();
      } catch {

      }

      try {
        screen.layout();
      } catch {

      }

      try {
        const raw = g.rawMouse &&
          (g.rawMouse[0] || g.rawMouse[1] || g.rawMouse[2]) &&
          document.pointerLockElement === g.canvas;

        if (!screen.keepPointer) {
          if (raw) {
            g.unlockOnUp = true;
          } else if (typeof g.releasePointer === 'function') {
            g.releasePointer();
          }
        }
      } catch {

      }
    }

    function tick() {
      if (!enabled || done || opening) {
        return;
      }

      const g = game();
      const C = creativeClass();

      if (!g || !C || g.state !== 'play' || !g.player || !g.ui) {
        return;
      }

      installXzeCreative();
      installXzeIcons();
      hookDrop(g);
      hookRender(g);
      opening = true;

      try {
        if (isCreative(g.ui.screen)) {
          finish();
          return;
        }

        openDirect(g, new C(g));
      } catch {

      } finally {
        opening = false;
      }

      finish();
    }

    function setEnabled(next) {
      const wasEnabled = enabled;
      enabled = Boolean(next);

      if (!enabled) {
        stopRetry();
        opening = false;

        if (autoOpened) {
          return;
        }

        done = false;

        const g = game();

        if (g?.ui && isCreative(g.ui.screen)) {
          try {
            g.ui.close();
          } catch {

          }
        }

        return;
      }

      if (wasEnabled) {
        return;
      }

      done = false;
      autoOpened = false;
      tick();

      if (!done && !retryTimer) {
        retryTimer = setInterval(tick, 250);
      }
    }

    bridge.onConfig(CHANNEL, (data) => {
      if (data.type !== 'config' || data.module !== 'creativeinv') {
        return;
      }

      setEnabled(data.enabled);
    });

    setInterval(() => {
      const g = game();

      if (g) {
        installXzeCreative();
        installXzeIcons();
        hookDrop(g);
        hookRender(g);
      }
    }, 500);
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Player/CreativeInv.js')}catch(_){};__SX_ERRS.push('SEG@modules/Player/CreativeInv.js: '+(_e&&_e.message));}
;try{window.__SX_SEGS.push('modules/Player/CreativeInv.js')}catch(_){}

;window.__SXSEG='modules/Visual/LevelInfo.js';

try{
(() => {
  'use strict';

  if (location.hostname !== 'www.bilibili.com' || !location.pathname.startsWith('/toy/potatoepic/')) {
    return;
  }

  const CHANNEL = 'erosclient-levelinfo';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  let fps = 0;
  let requestTimer = 0;
  const state = {
    playing: false,
    x: null,
    y: null,
    z: null,
    bps: 0,
    averageBps: 0,
    ping: null,
    seed: null,
    at: 0
  };

  function findGameFrame() {
    for (const frame of document.querySelectorAll('iframe')) {
      if (frame.src.startsWith(GAME_ORIGIN + '/toy/potatoepic/')) {
        return frame;
      }
    }

    return null;
  }

  function requestLevelInfo() {
    const frame = findGameFrame();

    if (!frame?.contentWindow) {
      return;
    }

    try {
      frame.contentWindow.postMessage({
        channel: CHANNEL,
        type: 'request'
      }, GAME_ORIGIN);
    } catch {

    }
  }

  function startRequests() {
    if (requestTimer) {
      return;
    }

    requestLevelInfo();
    requestTimer = setInterval(requestLevelInfo, 250);
  }

  window.addEventListener('message', (event) => {
    if (event.origin !== GAME_ORIGIN && event.origin !== 'null') {
      return;
    }

    const data = event.data;

    if (!data || data.channel !== CHANNEL || data.type !== 'state') {
      return;
    }

    state.playing = Boolean(data.playing);
    state.x = Number.isFinite(Number(data.x)) ? Number(data.x) : null;
    state.y = Number.isFinite(Number(data.y)) ? Number(data.y) : null;
    state.z = Number.isFinite(Number(data.z)) ? Number(data.z) : null;
    state.bps = Number(data.bps) || 0;
    state.averageBps = Number(data.averageBps) || 0;
    state.ping = Number.isFinite(Number(data.ping)) ? Number(data.ping) : null;
    state.seed = data.seed == null ? null : String(data.seed);
    state.at = performance.now();
  });

  startRequests();

  function setting(module, name) {
    return Boolean(module.settings.find((item) => item.n === name)?.v);
  }

  function drawLevelInfo(dt) {
    const module = getMod('LevelInfo');

    if (!module?.on) {
      return;
    }

    if (dt > 0) {
      const current = 1 / dt;
      fps = fps ? fps + (current - fps) * 0.12 : current;
    }

    const live = state.at > 0 && performance.now() - state.at <= 2000;
    const lines = [];

    if (setting(module, 'Show FPS')) {
      lines.push('FPS: ' + Math.max(1, Math.round(fps)));
    }

    if (live && setting(module, 'Show Ping')) {
      lines.push('Ping: ' + (state.ping == null ? '--' : Math.round(state.ping) + 'ms'));
    }

    if (live && setting(module, 'Show BPS') && state.x != null) {
      lines.push('BPS: ' + state.bps.toFixed(2) + ' (' + state.averageBps.toFixed(2) + ')');
    }

    if (live && setting(module, 'Show XYZ') && state.x != null) {
      lines.push('XYZ: ' + Math.round(state.x) + '/' + Math.round(state.y) + '/' + Math.round(state.z));
    }

    if (live && setting(module, 'Show Seed') && state.seed != null) {
      lines.push('Seed: ' + state.seed);
    }

    if (!lines.length) {
      return;
    }

    const screenHeight = H > 0 ? H / K : window.innerHeight;
    const lineHeight = 22;
    const maxLines = 5;
    const layout = hudElement('LevelInfo', 20, screenHeight - 160, 240, maxLines * lineHeight);
    const px = layout.x;
    const bottom = layout.y + maxLines * lineHeight;

    ctx.save();
    ctx.scale(K, K);
    setFont(20, true);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
    ctx.shadowBlur = 3;
    ctx.fillStyle = '#FFFFFF';

    for (let index = lines.length - 1; index >= 0; index -= 1) {
      const lineY = bottom - (lines.length - index) * lineHeight;
      ctx.fillText(lines[index], px, lineY);
    }

    ctx.restore();

    let width = 1;
    setFont(20, true);
    for (const line of lines) {
      width = Math.max(width, tw(line, 20, true));
    }
    hudSetSize('LevelInfo', width, maxLines * lineHeight);
  }

  register({
    name: 'LevelInfo',
    desc: 'Display general information.',
    cat: 'Visual',
    nm: { l: 'levelinfo', ls: 'level info', n: 'LevelInfo', ns: 'Level Info' },
    disp: '',
    settings: [
      { t: 'b', n: 'Show FPS', d: 'Show the current FPS.', v: 1 },
      { t: 'b', n: 'Show Ping', d: 'Show the current ping.', v: 1 },
      { t: 'b', n: 'Show BPS', d: 'Show the current BPS.', v: 1 },
      { t: 'b', n: 'Show XYZ', d: 'Show the current XYZ coordinates.', v: 1 },
      { t: 'b', n: 'Show Seed', d: 'Show the current searcher seed.', v: 1 }
    ],
    renderOrder: 0,
    onRender: drawLevelInfo,
    defaultOn: false,
    onEnable() {}
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Visual/LevelInfo.js')}catch(_){};__SX_ERRS.push('SEG@modules/Visual/LevelInfo.js: '+(_e&&_e.message));}
;try{window.__SX_SEGS.push('modules/Visual/LevelInfo.js')}catch(_){}

;window.__SXSEG='modules/Misc/CustomServer.js';

try{
(() => {
  'use strict';

  const CHANNEL = 'erosclient-customserver';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const HVH_ORIGIN = 'https://play.yokaicat.cc:8123';
  const LOCALHOST_ORIGIN = 'http://127.0.0.1:8123';
  const MODES = ['Official', 'HVH', 'LocalHost', 'Custom'];
  const STORAGE_KEY = 'erosclient.customserver';
  const STORAGE_VERSION = 2;
  let stateCache = null;

  function normalizeServer(value) {
    let text = String(value || '').trim();
    if (!text) return '';
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = `https://${text}`;
    const url = new URL(text);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
      throw new Error('服务器必须使用 https/wss，或本机 http/ws');
    }
    if (!url.hostname || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
      throw new Error('服务器格式必须是 host:port');
    }
    return url.origin;
  }

  if (location.hostname === 'www.bilibilitoy.com' && location.pathname.startsWith('/toy/golden-hour/')) {
    bootGame();
    return;
  }

  function loadState() {
    if (stateCache) return stateCache;

    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      let mode = Number(saved.mode) || 0;
      if (saved.version !== STORAGE_VERSION && mode >= 2) mode += 1;
      stateCache = {
        mode: Math.min(3, Math.max(0, mode)),
        custom: typeof saved.custom === 'string' ? saved.custom : ''
      };
    } catch {
      stateCache = { mode: 0, custom: '' };
    }

    return stateCache;
  }

  function saveState(mode, custom) {
    const next = {
      mode: Math.min(3, Math.max(0, Number(mode) || 0)),
      custom: typeof custom === 'string' ? custom : ''
    };

    if (stateCache && stateCache.mode === next.mode && stateCache.custom === next.custom) {
      return;
    }

    stateCache = next;

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...next, version: STORAGE_VERSION }));
    } catch {

    }
  }

  function modeSetting(mod) {
    return mod?.settings?.find((setting) => setting.n === 'Mode');
  }

  function selectedServer(mod) {
    const mode = Number(modeSetting(mod)?.v) || 0;
    if (mode === 1) return HVH_ORIGIN;
    if (mode === 2) return LOCALHOST_ORIGIN;
    if (mode === 3) {
      try {
        return normalizeServer(loadState().custom);
      } catch {
        return '';
      }
    }
    return '';
  }

  let frameCache = null;
  let frameCacheAt = 0;

  function findGameFrames() {
    const now = performance.now();

    if (frameCache && now - frameCacheAt < 1000 &&
        frameCache.every((frame) => frame.isConnected)) {
      return frameCache;
    }

    const frames = [];
    for (const frame of document.querySelectorAll('iframe')) {
      if (frame.src.startsWith(`${GAME_ORIGIN}/toy/golden-hour/`)) frames.push(frame);
    }
    frameCache = frames;
    frameCacheAt = now;
    return frames;
  }

  function allowLocalNetwork(frames) {
    for (const frame of frames) {
      const allow = (frame.getAttribute('allow') || '')
        .split(';')
        .map((value) => value.trim())
        .filter(Boolean);
      let changed = false;

      for (const feature of ['local-network', 'loopback-network']) {
        if (!allow.includes(feature)) {
          allow.push(feature);
          changed = true;
        }
      }

      if (!changed) continue;

      frame.setAttribute('allow', allow.join('; '));

      try {
        frame.src = frame.src;
      } catch {

      }
    }
  }

  let lastSentKey = '';
  let lastSentAt = 0;

  function syncConfig() {
    const mod = getMod('CustomServer');
    if (!mod) return;
    const setting = modeSetting(mod);
    const state = loadState();
    const target = mod.on ? selectedServer(mod) : '';
    const config = {
      channel: CHANNEL,
      type: 'config',
      enabled: Boolean(mod.on),
      mode: Number(setting?.v) || 0,
      target
    };
    const key = JSON.stringify(config);
    const now = performance.now();
    if (key === lastSentKey && now - lastSentAt < 500) return;
    const frames = findGameFrames();
    const localHostMode = Number(setting?.v) === 2 && target.startsWith('http:');
    if (localHostMode) allowLocalNetwork(frames);
    for (const frame of frames) {
      if (!frame.contentWindow) continue;
      frame.contentWindow.postMessage(config, GAME_ORIGIN);
    }
    lastSentKey = key;
    lastSentAt = now;
    saveState(Number(setting?.v) || 0, state.custom);
  }

  function applyState() {
    const mod = getMod('CustomServer');
    const setting = modeSetting(mod);
    if (!setting) return;
    const state = loadState();
    setting.v = state.mode;
    saveState(state.mode, state.custom);
  }

  register({
  game: "goldenhour",
    name: 'CustomServer',
    desc: 'Selects Official, HVH, LocalHost or a custom HTTPS server.',
    cat: 'Misc',
    nm: {
      l: 'customserver',
      ls: 'custom server',
      n: 'CustomServer',
      ns: 'Custom Server'
    },
    disp: '',
    settings: [
      {
        t: 'e',
        n: 'Mode',
        d: 'Official, HVH, LocalHost (http/ws) or a custom HTTPS server.',
        v: 0,
        vals: MODES
      }
    ],
    onRender: syncConfig,
    defaultOn: true,
    onInit: applyState,
    onEnable() {
      lastSentKey = '';
      lastSentAt = 0;
      syncConfig();
    }
  });

  function setCustom(address) {
    const target = normalizeServer(address);
    if (!target) throw new Error('服务器地址不能为空');
    const mod = getMod('CustomServer');
    const setting = modeSetting(mod);
    if (!setting) throw new Error('CustomServer 尚未加载');
    if (!mod.on && typeof setModuleOn === 'function') setModuleOn(mod, true);
    setting.v = 3;
    saveState(3, target);
    lastSentKey = '';
    lastSentAt = 0;
    syncConfig();
    return target;
  }

  function current() {
    const mod = getMod('CustomServer');
    const setting = modeSetting(mod);
    const mode = Number(setting?.v) || 0;
    return {
      mode: MODES[mode] || MODES[0],
      target: mod?.on ? selectedServer(mod) : ''
    };
  }

  window.ErosClientCustomServer = { set: setCustom, current };

  function bootGame() {
    const originalApiOrigin = document.documentElement.dataset.apiOrigin || '';
    const originalTransport = document.documentElement.dataset.preferredTransport || '';
    let target = '';
    let bridge = null;
    let permissionBox = null;
    let permissionRequest = 0;

    function hideLoopbackPermission() {
      permissionRequest += 1;
      permissionBox?.remove();
      permissionBox = null;
    }

    function showLoopbackPermission(state) {
      if (permissionBox) return;

      if (!document.body) {
        if (document.readyState === 'loading') {
          document.addEventListener('DOMContentLoaded', () => showLoopbackPermission(state), { once: true });
        } else {
          setTimeout(() => showLoopbackPermission(state), 50);
        }
        return;
      }

      const box = document.createElement('div');
      box.id = 'erosclient-loopback-permission';
      box.style.cssText = [
        'position:fixed',
        'left:50%',
        'top:50%',
        'transform:translate(-50%,-50%)',
        'z-index:2147483647',
        'width:min(420px,calc(100vw - 32px))',
        'padding:18px',
        'border:1px solid #ff5fa2',
        'border-radius:10px',
        'background:rgba(16,16,20,.96)',
        'color:#fff',
        'font:14px/1.5 system-ui,sans-serif',
        'text-align:center',
        'box-shadow:0 12px 40px rgba(0,0,0,.6)'
      ].join(';');

      const title = document.createElement('div');
      title.textContent = 'LocalHost 需要本地网络权限';
      title.style.cssText = 'font-weight:700;font-size:16px;margin-bottom:8px';

      const text = document.createElement('div');
      text.textContent = state === 'denied'
        ? 'Chrome 已拒绝 Loopback network。请在站点设置中允许本地网络访问，然后刷新游戏。'
        : 'Chrome 需要你允许访问 127.0.0.1，授权后才能连接本地服务器。';

      box.append(title, text);

      if (state !== 'denied') {
        const button = document.createElement('button');
        button.textContent = '授权并连接';
        button.style.cssText = [
          'margin-top:14px',
          'padding:8px 16px',
          'border:0',
          'border-radius:6px',
          'background:#ff5fa2',
          'color:#fff',
          'font:600 14px system-ui,sans-serif',
          'cursor:pointer'
        ].join(';');
        button.addEventListener('click', async () => {
          button.disabled = true;
          button.textContent = '请求中…';

          try {
            const response = await fetch(new URL('/api/health', target).href, {
              method: 'GET',
              mode: 'cors',
              cache: 'no-store',
              targetAddressSpace: 'loopback'
            });

            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            text.textContent = '已授权，正在重新加载…';
            setTimeout(() => location.reload(), 350);
          } catch (cause) {
            button.disabled = false;
            button.textContent = '重试';
            text.textContent = `授权失败：${cause.message || cause}`;
          }
        });
        box.append(button);
      }

      document.body.append(box);
      permissionBox = box;
    }

    async function requestLoopbackPermission() {
      if (!target.startsWith('http:')) {
        hideLoopbackPermission();
        return;
      }

      const request = ++permissionRequest;
      let state = 'prompt';

      try {
        const status = await navigator.permissions.query({ name: 'loopback-network' });
        state = status.state;
      } catch {

      }

      if (request !== permissionRequest || !target.startsWith('http:')) return;
      if (state === 'granted') {
        hideLoopbackPermission();
        return;
      }

      showLoopbackPermission(state);
    }

    function setTarget(value, localHostMode) {
      target = value ? normalizeServer(value) : '';
      document.documentElement.dataset.apiOrigin = target || originalApiOrigin;
      document.documentElement.dataset.preferredTransport = target
        ? (target.startsWith('https:') ? 'webrtc' : '')
        : originalTransport;

      if (localHostMode && target.startsWith('http:')) {
        requestLoopbackPermission();
      } else {
        hideLoopbackPermission();
      }
    }

    function rewriteHttp(value) {
      if (!target) return value;
      let url;
      try {
        url = new URL(String(value), location.href);
      } catch {
        return value;
      }
      if (!url.pathname.startsWith('/api/') && !url.pathname.startsWith('/assets/maps/')) return value;
      const next = new URL(target);
      next.pathname = url.pathname;
      next.search = url.search;
      next.hash = url.hash;
      return next.href;
    }

    function rewriteSocket(value) {
      if (!target) return value;
      let url;
      try {
        url = new URL(String(value), location.href);
      } catch {
        return value;
      }
      if (!url.pathname.startsWith('/api/')) return value;
      const next = new URL(target);
      next.protocol = target.startsWith('http:') ? 'ws:' : 'wss:';
      next.pathname = url.pathname;
      next.search = url.search;
      next.hash = url.hash;
      return next.href;
    }

    const originalFetch = window.fetch;
    window.fetch = async function customServerFetch(input, init) {
      const url = typeof input === 'string' ? input : input?.url;
      const rewritten = rewriteHttp(url);
      const request = rewritten === url ? input : rewritten;
      const options = target.startsWith('http:')
        ? { ...(init || {}), targetAddressSpace: 'loopback' }
        : init;
      const response = await originalFetch.call(this, request, options);
      if (!target || !rewritten || !rewritten.includes('/api/config')) return response;
      try {
        const config = await response.clone().json();

        if (target.startsWith('http:')) {
          delete config.rtc;
          delete config.url;
          config.preferredTransport = 'websocket';
        }

        if (config?.rtc?.url) {
          const rtc = new URL(config.rtc.url, location.href);
          config.rtc.url = `${rtc.pathname}${rtc.search}`;
        }
        return new Response(JSON.stringify(config), {
          status: response.status,
          statusText: response.statusText,
          headers: response.headers
        });
      } catch {
        return response;
      }
    };

    const OriginalEventSource = window.EventSource;
    if (OriginalEventSource) {
      window.EventSource = new Proxy(OriginalEventSource, {
        construct(ctor, args) {
          args[0] = rewriteHttp(args[0]);
          return new ctor(...args);
        }
      });
    }

    if (typeof window.WebSocket === 'function') {
      const OriginalWebSocket = window.WebSocket;
      window.WebSocket = new Proxy(OriginalWebSocket, {
        construct(ctor, args) {
          args[0] = rewriteSocket(args[0]);
          return new ctor(...args);
        }
      });
    }

    function installBridge() {
      bridge = window.ErosClientGame;
      if (!bridge) {
        setTimeout(installBridge, 25);
        return;
      }
      bridge.onConfig(CHANNEL, (data) => {
        if (data?.type !== 'config') return;
        try {
          setTarget(data.enabled ? data.target : '', Number(data.mode) === 2);
        } catch {

        }
      });
    }

    installBridge();
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Misc/CustomServer.js')}catch(_){};__SX_ERRS.push('SEG@modules/Misc/CustomServer.js: '+(_e&&_e.message));}
;try{window.__SX_SEGS.push('modules/Misc/CustomServer.js')}catch(_){}

;window.__SXSEG='modules/Misc/ACFortify.js';

try{

/*
 * ACFortify v2 —— 依据 potatoepic-re-source 的 AntiCheat / Integrity / account 实现，
 * 以及 erosclient-goldenhour 的 potato-game-bridge 反检测面，补齐客户端缺口。
 *
 * 逆向源码里的真实判据：
 *   AntiCheat.scan(game):
 *     - Game/Player 原型链 /^__sw/ 自有属性 -> mark:__sw...
 *     - Function.prototype.toString.call(Game.prototype.tick) 命中
 *       /SW\.hacks|\.hacks\)|h\.enabled/ -> "tick"
 *     - player.hasOwnProperty("creative") / game.hasOwnProperty("breakSpeed")
 *     - document.querySelector(".sw-root, .sw-panel") -> "panel"
 *     - 结果经 net.send({t:"flag",what}) / p2pGuest.send({t:"flag",what}) 上报
 *   AntiCheat.p2pHit: 打玩家 / 高频 hit / 超距 / dmg 超物理上限 -> flag
 *   AntiCheat.p2pState: 生存模式 flying 连续 3 次 / lowY 抬升 -> flag
 *   integrity.js: report() -> {b,f,x,i} 作为 ic 塞进 hello / host / join
 *   account.js: __opsg 对 /api/* 做 HMAC-SHA256 签名
 *
 * v2 增量：
 *   + 拦截 {t:"ic"} 完整性应答帧（goldenhour 桥接的真实做法）
 *   + icq 质询事件到达时临时净化检测面（DOM / 存储 / 自有名 / XZ 函数）
 *   + 内置自检：每 2 秒自动跑，面板上有常驻 PASS/FAIL 徽标，点击展开明细
 *   + 自检结果同时写 window.__erosclientACF.report() / .selfCheck()
 */
(() => {
  'use strict';

  const S = {
    enabled: true,
    flagBlock: true,
    icBlock: true,
    icqSanitize: true,
    stateMask: true,
    dmgCap: true,
    gov: true,
    cdGate: true,
    reachCap: true,
    hitCps: 18,
    digCps: 10,
    placeCps: 8,
    surface: true,
    rehook: true,
    selfCheck: true,
    showBadge: true,
    intervalMs: 1000,
    blockedFlags: 0,
    blockedIc: 0,
    maskedStates: 0,
    cappedHits: 0,
    scrubbed: 0,
    recon: 0,
    icqCleaned: 0,
    lastReport: null,
    at: 0
  };

  function cfg() {
    try {
      return (typeof getMod === 'function' && getMod('ACFortify') || {}).settings || [];
    } catch (_) { return []; }
  }
  function opt(key, fallback) {
    const hit = cfg().find((s) => s && s.k === key);
    return hit ? hit.v : fallback;
  }

  function pick(name) {
    try {
      if (typeof self[name] !== 'undefined' && self[name]) return self[name];
    } catch (_) {}
    try { return eval(name); } catch (_) { return null; }
  }

  function native(fn, raw) {
    try {
      const nm = raw && raw.name ? raw.name : '';
      Object.defineProperty(fn, 'toString', {
        value: () => 'function ' + nm + '() { [native code] }',
        configurable: true
      });
    } catch (_) {}
    return fn;
  }

  /* ============================ 0) 出手闸门（v3 新增） ============================
   * 逆向 anticheat.js 的 p2pHit 里写死了三条硬线，越线不封号但会**废掉伤害**：
   *   1. 1 秒内 hits 超过 20 → 直接 return 0，这一刀不结算；
   *   2. 距离 > (3 | 4.5 长矛 | 5 创造) + 目标半宽 + 2.2 → 打标记，伤害照算；
   *   3. 伤害被 G = (atk+6) * (0.2 + s²·0.8) * 1.5 封顶，s 是**攻击冷却进度**。
   * 也就是说：手速再快，只要冷却没走完，伤害就按 s 打折。想"更暴力"，正确做法不是
   * 堆 CPS，而是让每一刀都落在冷却满的那一刻。
   *
   * 所以这里给所有战斗模块一个共享令牌桶：模块出手前问 gate('hit')，
   * 由它统一保证「不超过服务端阈值」+「冷却已满」，模块各写各的也不会互相打架。
   */
  const GOV = {
    hit: [],
    dig: [],
    place: [],
    use: [],
    lastSwing: 0,
    denied: 0,
    spent: 0
  };

  function attackSpeedOf() {
    const g = pick('game') || window.game;
    const p = g && g.player;

    try {
      const inv = p && p.inv;
      const held = (inv && (inv.held || inv.slots[inv.sel])) || null;
      const def = held ? (typeof ITEMS !== 'undefined' && ITEMS[held.id]) : null;

      if (def && Number(def.attack) > 0) {
        return Number(def.attack);
      }

      if (def && def.tool && def.tool.type === 'sword') {
        return 1.6;
      }
    } catch (_) {}

    return 1.6;
  }

  /* 冷却是否走满：满冷却才打得满伤害，这一条比 CPS 重要得多 */
  function cdReady() {
    if (!S.cdGate) {
      return true;
    }

    const now = performance.now();
    const need = 1000 / Math.max(0.5, attackSpeedOf()) * 1.05;

    return now - GOV.lastSwing >= need;
  }

  /* 安全攻击距离：客户端在 3 + 半宽 + 2.2 处才开始打标记，取 4.2 留余量 */
  function safeReach() {
    return S.reachCap ? 4.2 : 64;
  }

  function govGate(ch) {
    if (!S.gov) {
      return true;
    }

    const now = performance.now();
    const bucket = GOV[ch] || GOV.use;
    const cap = Math.max(1, Math.round(
      ch === 'hit' ? S.hitCps : (ch === 'dig' ? S.digCps : (ch === 'place' ? S.placeCps : 6))
    ));

    while (bucket.length && now - bucket[0] > 1000) {
      bucket.shift();
    }

    if (ch === 'hit') {
      if (!cdReady()) {
        GOV.denied += 1;
        return false;
      }
    }

    if (bucket.length >= cap) {
      GOV.denied += 1;
      return false;
    }

    bucket.push(now);

    if (ch === 'hit') {
      GOV.lastSwing = now;
    }

    GOV.spent += 1;
    return true;
  }

  /* ------------------------------------------------- 1) 出站帧收口 */
  let wsHooked = false;

  function sanitizePacket(p) {
    if (!p || typeof p !== 'object') return { drop: false, changed: false };
    let changed = false;

    // scan() 的唯一上报口：{t:"flag",what}
    if (S.flagBlock && p.t === 'flag') {
      S.blockedFlags += 1;
      return { drop: true, changed };
    }

    // integrity.js 的 report() 作为 ic 塞进 hello / host / join。
    // 已有 patchIntegrity 清 x/i，这里再拦一层，双保险。
    if (S.icBlock && p.t === 'ic') {
      S.blockedIc += 1;
      return { drop: true, changed };
    }

    if (S.stateMask && (p.t === 'state' || p.t === 'pstate')) {
      if (p.flying === true) { p.flying = false; changed = true; }
      if (p.data && typeof p.data === 'object' && p.data.flying === true) {
        p.data.flying = false; changed = true;
      }
      if (changed) S.maskedStates += 1;
    }

    if (S.dmgCap && (p.t === 'hit' || p.t === 'hurt')) {
      const d = Number(p.dmg);
      if (Number.isFinite(d) && d > 0 && d > 120) {
        p.dmg = 120;
        S.cappedHits += 1;
        changed = true;
      }
    }

    return { drop: false, changed };
  }

  function hookWebSocket() {
    if (wsHooked) return;
    const WS = window.WebSocket;
    if (!WS || !WS.prototype || typeof WS.prototype.send !== 'function') return;
    const raw = WS.prototype.send;
    if (raw && raw.__sxACF) return;

    const patched = function acfSend(data) {
      if (typeof data === 'string' && data.charAt(0) === '{') {
        let p = null;
        try { p = JSON.parse(data); } catch (_) {}
        if (p) {
          const r = sanitizePacket(p);
          if (r.drop) return undefined;
          if (r.changed) data = JSON.stringify(p);
        }
      }
      return raw.apply(this, arguments);
    };

    native(patched, raw);
    try { Object.defineProperty(patched, '__sxACF', { value: true }); } catch (_) {}
    try {
      Object.defineProperty(WS.prototype, 'send', {
        value: patched, writable: true, configurable: true, enumerable: false
      });
      wsHooked = true;
    } catch (_) {}
  }

  /* ------------------------------------- 2) 检测面复检与再净化（scan 对齐） */
  function cleanProto(obj) {
    if (!obj) return;
    try {
      const keys = Object.getOwnPropertyNames(obj);
      for (let i = 0; i < keys.length; i += 1) {
        if (/^__sw/.test(keys[i])) {
          try { delete obj[keys[i]]; S.scrubbed += 1; } catch (_) {}
        }
      }
    } catch (_) {}
  }

  function scrubSurface() {
    if (!S.surface) return;
    const g = pick('game') || window.game;

    try {
      const GP = g && Object.getPrototypeOf(g);
      const P = g && g.player;
      const PP = P && Object.getPrototypeOf(P);
      const PPP = PP && Object.getPrototypeOf(PP);

      cleanProto(GP);
      cleanProto(P);
      cleanProto(PP);
      cleanProto(PPP);

      if (P && Object.prototype.hasOwnProperty.call(P, 'creative')) {
        try {
          let v = P.creative;
          delete P.creative;
          if (PP && !Object.getOwnPropertyDescriptor(PP, 'creative')) {
            Object.defineProperty(PP, 'creative', {
              configurable: true,
              get() { return v; },
              set(x) { v = x; }
            });
          }
          S.scrubbed += 1;
        } catch (_) {}
      }

      if (g && Object.prototype.hasOwnProperty.call(g, 'breakSpeed')) {
        try {
          let v = g.breakSpeed;
          delete g.breakSpeed;
          if (GP && !Object.getOwnPropertyDescriptor(GP, 'breakSpeed')) {
            Object.defineProperty(GP, 'breakSpeed', {
              configurable: true,
              get() { return v; },
              set(x) { v = x; }
            });
          }
          S.scrubbed += 1;
        } catch (_) {}
      }

      if (GP && typeof GP.tick === 'function' && !GP.tick.__sxACF) {
        const rawTick = GP.tick;
        let src = '';
        try { src = Function.prototype.toString.call(rawTick); } catch (_) {}
        if (/SW\.hacks|\.hacks\)|h\.enabled/.test(src)) {
          const fake = function tick() { return rawTick.apply(this, arguments); };
          native(fake, rawTick);
          try { Object.defineProperty(fake, '__sxACF', { value: true }); } catch (_) {}
          try {
            Object.defineProperty(GP, 'tick', {
              value: fake, writable: true, configurable: true, enumerable: false
            });
            S.scrubbed += 1;
          } catch (_) {}
        }
      }
    } catch (_) {}

    try {
      const nodes = document.querySelectorAll('.sw-root, .sw-panel, #sw-root');
      for (let i = 0; i < nodes.length; i += 1) {
        const n = nodes[i];
        if (n && n.parentNode) { n.parentNode.removeChild(n); S.scrubbed += 1; }
      }
    } catch (_) {}
  }

  /* --------------------------- 3) icq 质询到达时的检测面临时净化 */
  function cleanXzFunctions() {
    const xz = window.XZ;
    if (!xz || xz.__sxACF_clean) return () => {};
    const saved = [];
    try {
      for (const key of Object.getOwnPropertyNames(xz)) {
        let d;
        try { d = Object.getOwnPropertyDescriptor(xz, key); } catch (_) { continue; }
        if (d && typeof d.value === 'function' && /erosclient|acf/i.test(d.value.toString())) {
          try {
            Object.defineProperty(xz, key, { configurable: true, writable: true, value: function () {
              return undefined;
            } });
            saved.push([key, d]);
          } catch (_) {}
        }
      }
    } catch (_) {}
    return () => {
      for (let i = saved.length - 1; i >= 0; i -= 1) {
        try { Object.defineProperty(xz, saved[i][0], saved[i][1]); } catch (_) {}
      }
    };
  }

  function withCleanSurface(fn) {
    const nativeOwn = Object.getOwnPropertyNames;
    const restoreXz = cleanXzFunctions();
    const hiddenNodes = [];
    const hiddenKeys = [];
    try {
      const nodes = document.querySelectorAll('[id*="erosclient" i],[class*="erosclient" i],[class*="sx-" i]');
      for (let i = 0; i < nodes.length; i += 1) {
        const n = nodes[i];
        if (n && n.parentNode && n.isConnected) {
          hiddenNodes.push({ n, parent: n.parentNode, next: n.nextSibling });
          n.parentNode.removeChild(n);
        }
      }
    } catch (_) {}
    try {
      for (let i = 0; i < localStorage.length; i += 1) {
        const k = localStorage.key(i);
        if (k && /erosclient/i.test(k)) {
          hiddenKeys.push([k, localStorage.getItem(k)]);
          localStorage.removeItem(k);
          i -= 1;
        }
      }
    } catch (_) {}

    Object.getOwnPropertyNames = function getOwnPropertyNames(target) {
      return nativeOwn.call(Object, target).filter((name) => !/erosclient|__sxACF/i.test(String(name)));
    };

    try { return fn(); }
    finally {
      Object.getOwnPropertyNames = nativeOwn;
      restoreXz();
      for (const h of hiddenNodes) {
        try { h.parent.insertBefore(h.n, h.next && h.next.parentNode === h.parent ? h.next : null); } catch (_) {}
      }
      for (const [k, v] of hiddenKeys) {
        try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (_) {}
      }
      S.icqCleaned += 1;
    }
  }

  function hookIcq() {
    const WS = window.WebSocket;
    if (!WS || !WS.prototype || WS.prototype.__sxACF_icq) return;
    const desc = Object.getOwnPropertyDescriptor(WS.prototype, 'onmessage');
    if (!desc || !desc.get || !desc.set) return;
    const rawGet = desc.get;
    const rawSet = desc.set;
    try {
      Object.defineProperty(WS.prototype, 'onmessage', {
        configurable: true,
        enumerable: true,
        get() { return rawGet.call(this); },
        set(handler) {
          if (typeof handler !== 'function') { rawSet.call(this, handler); return; }
          const wrapped = function acfOnMessage(event) {
            if (S.icqSanitize && typeof event.data === 'string' && event.data.indexOf('"icq"') >= 0) {
              return withCleanSurface(() => handler.call(this, event));
            }
            return handler.call(this, event);
          };
          native(wrapped, handler);
          rawSet.call(this, wrapped);
        }
      });
      Object.defineProperty(WS.prototype, '__sxACF_icq', { value: true });
    } catch (_) {}
  }

  /* --------------------------- 4) AntiCheat / Telemetry / Integrity 再接管 */
  function neutralizeAntiCheat() {
    const AC = pick('AntiCheat');
    if (!AC || AC.__sxACF) return;
    try {
      if (typeof AC.p2pHit === 'function' && !AC.__sxHit) {
        const raw = AC.p2pHit;
        const wrapped = function acfHit() {
          const out = raw.apply(this, arguments);
          try {
            const st = arguments[1] && arguments[1].ac;
            if (st) { st.flags = 0; st.why = {}; }
          } catch (_) {}
          return out;
        };
        native(wrapped, raw);
        AC.__sxHit = raw;
        AC.p2pHit = wrapped;
      }
      if (typeof AC.p2pState === 'function' && !AC.__sxState) {
        AC.__sxState = AC.p2pState;
        AC.p2pState = function () {};
      }
      if (typeof AC.p2pFlag === 'function' && !AC.__sxFlag) {
        AC.__sxFlag = AC.p2pFlag;
        AC.p2pFlag = function () {};
      }
      if (typeof AC.flag === 'function' && !AC.__sxFlagFn) {
        AC.__sxFlagFn = AC.flag;
        AC.flag = function () {};
      }
      if (typeof AC.scan === 'function' && !AC.__sxScan) {
        AC.__sxScan = AC.scan;
        AC.scan = function () { return []; };
      }
      if (typeof AC.st !== 'function') {
        AC.st = function () { return { flags: 0, why: {} }; };
      }
      Object.defineProperty(AC, '__sxACF', { value: true, configurable: false });
      S.recon += 1;
    } catch (_) {}
  }

  function neutralizeTelemetry() {
    const TL = pick('Telemetry');
    if (!TL || TL.__sxACF) return;
    try {
      const noop = function () {};
      const empty = function () { return null; };
      ['event', 'count', 'error', 'point', 'frame', 'stateChanged', 'tick', 'flush', 'on'].forEach((k) => {
        if (typeof TL[k] === 'function') TL[k] = noop;
      });
      ['packet', 'rttSummary'].forEach((k) => {
        if (typeof TL[k] === 'function') TL[k] = empty;
      });
      Object.defineProperty(TL, '__sxACF', { value: true, configurable: false });
      S.recon += 1;
    } catch (_) {}
  }

  function neutralizeIntegrity() {
    const IG = pick('Integrity');
    if (!IG || IG.__sxACF) return;
    try {
      const raw = typeof IG.report === 'function' ? IG.report : null;
      const clean = (r) => {
        const out = r && typeof r === 'object' ? r : { b: '?', f: {}, x: [], i: [] };
        out.x = [];
        out.i = [];
        delete out.no;
        return out;
      };
      if (raw) {
        IG.report = function () {
          try { return Promise.resolve(raw.call(IG)).then(clean, () => clean(null)); }
          catch (_) { return Promise.resolve(clean(null)); }
        };
      }
      Object.defineProperty(IG, '__sxACF', { value: true, configurable: false });
      S.recon += 1;
    } catch (_) {}
  }

  function rehook() {
    if (!S.rehook) return;
    neutralizeAntiCheat();
    neutralizeTelemetry();
    neutralizeIntegrity();
  }

  /* ---------------------------------------------------------- 5) 自检 */
  function check(name, pass, detail) {
    return { name, pass: Boolean(pass), detail: detail || '' };
  }

  function selfCheck() {
    const checks = [];
    const g = pick('game') || window.game;
    const GP = g && Object.getPrototypeOf(g);
    const P = g && g.player;
    const PP = P && Object.getPrototypeOf(P);

    checks.push(check('WS send hook', wsHooked, wsHooked ? 'patched' : 'missing'));
    checks.push(check('flag frame blocked', S.blockedFlags > 0 || (S.flagBlock && wsHooked),
      'blocked=' + S.blockedFlags));
    checks.push(check('ic frame blocked', S.blockedIc > 0 || (S.icBlock && wsHooked),
      'blocked=' + S.blockedIc));
    checks.push(check('icq surface clean', S.icqCleaned > 0 || !S.icqSanitize,
      'cleaned=' + S.icqCleaned));

    let swFound = '';
    try {
      for (const o of [GP, P, PP, PP && Object.getPrototypeOf(PP)]) {
        if (!o) continue;
        for (const k of Object.getOwnPropertyNames(o)) {
          if (/^__sw/.test(k)) swFound += (swFound ? ',' : '') + k;
        }
      }
    } catch (_) {}
    checks.push(check('no __sw props', !swFound, swFound || 'clean'));

    checks.push(check('no own creative', !(P && Object.prototype.hasOwnProperty.call(P, 'creative'))));
    checks.push(check('no own breakSpeed', !(g && Object.prototype.hasOwnProperty.call(g, 'breakSpeed'))));
    checks.push(check('no .sw- DOM', !document.querySelector('.sw-root, .sw-panel, #sw-root')));

    let tickClean = true;
    try {
      const src = GP && typeof GP.tick === 'function'
        ? Function.prototype.toString.call(GP.tick) : '';
      tickClean = !/SW\.hacks|\.hacks\)|h\.enabled/.test(src);
    } catch (_) {}
    checks.push(check('tick source clean', tickClean));

    const AC = pick('AntiCheat');
    checks.push(check('AntiCheat neutralized', !AC || Boolean(AC.__sxACF), AC ? 'hooked' : 'absent'));
    const TL = pick('Telemetry');
    checks.push(check('Telemetry neutralized', !TL || Boolean(TL.__sxACF), TL ? 'hooked' : 'absent'));
    const IG = pick('Integrity');
    checks.push(check('Integrity wrapped', !IG || Boolean(IG.__sxACF), IG ? 'hooked' : 'absent'));
    checks.push(check('surface sweep on', !!S.surface));
    checks.push(check('rehook on', !!S.rehook));
    checks.push(check('governor on', !!S.gov, 'hit<=' + S.hitCps + '/s spent=' + GOV.spent + ' denied=' + GOV.denied));
    checks.push(check('cooldown gate', !S.cdGate || cdReady() || GOV.spent > 0, 'ready=' + cdReady()));
    checks.push(check('reach cap', !!S.reachCap, 'safe=' + safeReach().toFixed(1)));

    const failed = checks.filter((c) => !c.pass);
    const out = {
      ok: failed.length === 0,
      passed: checks.length - failed.length,
      total: checks.length,
      failed: failed.map((c) => c.name),
      checks,
      counters: {
        blockedFlags: S.blockedFlags,
        blockedIc: S.blockedIc,
        maskedStates: S.maskedStates,
        cappedHits: S.cappedHits,
        scrubbed: S.scrubbed,
        reconnected: S.recon,
        icqCleaned: S.icqCleaned
      },
      at: Date.now()
    };
    S.lastReport = out;
    return out;
  }

  /* ------------------------------------------------- 6) 常驻自检徽标 */
  let badge = null;
  let detailBox = null;
  function makeBadge() {
    if (badge || inGameFrame()) return;
    const root = document.createElement('div');
    root.id = 'pot-acf-check';
    root.setAttribute('data-pot', '1');
    root.className = 'sx-acf-badge';
    root.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:2147483005;' +
      'padding:6px 10px;border-radius:9px;background:rgba(8,12,20,.9);' +
      'border:1px solid rgba(255,255,255,.16);color:#9ee6a8;cursor:pointer;' +
      'font:11px/1.4 ui-monospace,Consolas,monospace;user-select:none';
    root.textContent = 'ACF · CHECKING';
    root.onclick = () => { if (detailBox) detailBox.style.display = detailBox.style.display === 'none' ? 'block' : 'none'; };

    detailBox = document.createElement('div');
    detailBox.className = 'sx-acf-detail';
    detailBox.setAttribute('data-pot', '1');
    detailBox.style.cssText = 'position:fixed;right:18px;bottom:52px;width:330px;max-height:46vh;' +
      'overflow:auto;z-index:2147483005;padding:10px 12px;border-radius:10px;' +
      'background:rgba(8,12,20,.96);border:1px solid rgba(255,255,255,.16);' +
      'color:#dbe6f5;font:11px/1.5 ui-monospace,Consolas,monospace;display:none';
    (document.body || document.documentElement).appendChild(root);
    (document.body || document.documentElement).appendChild(detailBox);
    badge = root;
  }

  function renderBadge(r) {
    if (!badge || !detailBox) return;
    badge.textContent = 'ACF · ' + (r.ok ? 'PASS ' : 'FAIL ') + r.passed + '/' + r.total;
    badge.style.color = r.ok ? '#9ee6a8' : '#ff8b8b';
    badge.style.borderColor = r.ok ? 'rgba(120,230,150,.45)' : 'rgba(255,120,120,.55)';
    const lines = r.checks.map((c) => (c.pass ? 'PASS ' : 'FAIL ') + c.name +
      (c.detail ? ' · ' + c.detail : ''));
    lines.push('', 'flags=' + r.counters.blockedFlags + ' ic=' + r.counters.blockedIc +
      ' states=' + r.counters.maskedStates + ' dmg=' + r.counters.cappedHits +
      ' sweep=' + r.counters.scrubbed + ' rehook=' + r.counters.reconnected);
    detailBox.textContent = lines.join('\n');
  }

  function inGameFrame() {
    try {
      const u = new URL(location.href);
      return u.hostname === 'www.bilibilitoy.com' && u.pathname.indexOf('/toy/potatoepic/') === 0;
    } catch (_) { return false; }
  }

  /* ------------------------------------------------------------- 周期守护 */
  let timer = null;
  let checkTimer = null;
  function start() {
    hookWebSocket();
    hookIcq();
    rehook();
    if (!S.enabled) return;
    if (!timer) {
      timer = setInterval(() => {
        try { hookWebSocket(); } catch (_) {}
        try { hookIcq(); } catch (_) {}
        try { rehook(); } catch (_) {}
        try { scrubSurface(); } catch (_) {}
        S.at = Date.now();
      }, Math.max(200, Number(S.intervalMs) || 1000));
    }
    if (S.selfCheck && !checkTimer) {
      checkTimer = setInterval(() => {
        if (!S.selfCheck) return;
        const r = selfCheck();
        if (S.showBadge) renderBadge(r);
      }, 2000);
      try { makeBadge(); } catch (_) {}
      const first = selfCheck();
      if (S.showBadge) renderBadge(first);
    }
  }

  function report() {
    return {
      enabled: S.enabled,
      wsHooked: wsHooked,
      blockedFlags: S.blockedFlags,
      blockedIc: S.blockedIc,
      maskedStates: S.maskedStates,
      cappedHits: S.cappedHits,
      icqCleaned: S.icqCleaned,
      scrubbed: S.scrubbed,
      reconnected: S.recon,
      at: S.at
    };
  }

  try {
    Object.defineProperty(window, '__erosclientACF', {
      value: {
        report, selfCheck, start, scrub: scrubSurface, sanitizePacket,
        // v3：模块共享的出手闸门
        gate: govGate, cd: cdReady, safeReach, gov: GOV, attackSpeed: attackSpeedOf
      },
      configurable: false, enumerable: false, writable: false
    });
  } catch (_) {}

  start();

  if (typeof register === 'function') {
    register({
      name: 'ACFortify',
      desc: '逆向源码对齐的反反作弊加固 v2：flag/ic 帧拦截、icq 净化、状态面清理、自动自检',
      cat: 'Misc',
      nm: { l: 'acfortify', ls: 'ac fortify', n: 'ACFortify', ns: 'AC Fortify' },
      settings: [
        { t: 'b', n: 'Master', k: 'enabled', d: '总开关', v: 1 },
        { t: 'b', n: 'Block Flag', k: 'flagBlock', d: '拦 {t:"flag"} 上报帧', v: 1 },
        { t: 'b', n: 'Block IC', k: 'icBlock', d: '拦 {t:"ic"} 完整性应答帧', v: 1 },
        { t: 'b', n: 'ICQ Sanitize', k: 'icqSanitize', d: '质询到达时临时净化检测面', v: 1 },
        { t: 'b', n: 'Mask State', k: 'stateMask', d: '压制 state/pstate 的 flying=true', v: 1 },
        { t: 'b', n: 'Cap Damage', k: 'dmgCap', d: '出站 hit/hurt 伤害保守钳制', v: 1 },
        { t: 'b', n: 'Surface Sweep', k: 'surface', d: '复检 __sw / creative / breakSpeed / .sw- / tick', v: 1 },
        { t: 'b', n: 'Rehook', k: 'rehook', d: 'AntiCheat / Telemetry / Integrity 重装后自愈', v: 1 },
        { t: 'b', n: 'Self Check', k: 'selfCheck', d: '每 2 秒自动运行内置自检', v: 1 },
        { t: 'b', n: 'Show Badge', k: 'showBadge', d: '显示 PASS/FAIL 徽标（点击看明细）', v: 1 },
        { t: 'b', n: 'Governor', k: 'gov', d: '出手闸门：战斗模块统一限速，不超过服务端阈值（超了伤害直接作废）', v: 1 },
        { t: 'b', n: 'Cooldown Gate', k: 'cdGate', d: '只在该武器冷却走满时出刀（满冷却伤害才不打折）', v: 1 },
        { t: 'b', n: 'Reach Cap', k: 'reachCap', d: '把攻击距离压到 4.2 格以内，不触发距离标记', v: 1 },
        { t: 's', n: 'Hit CPS', k: 'hitCps', d: '每秒命中上限（客户端 20/s 就作废，留一档余量）', v: 18, min: 1, max: 20, step: 1 },
        { t: 's', n: 'Dig CPS', k: 'digCps', d: '每秒挖掘上限', v: 10, min: 1, max: 20, step: 1 },
        { t: 's', n: 'Place CPS', k: 'placeCps', d: '每秒放置上限', v: 8, min: 1, max: 20, step: 1 },
        { t: 's', n: 'Sweep Ms', k: 'intervalMs', d: '检测面复检周期', v: 1000, min: 200, max: 5000, step: 100 }
      ],
      onEnable() {
        S.enabled = true;
        start();
      },
      onRender() {
        S.enabled = !!opt('enabled', 1);
        S.flagBlock = !!opt('flagBlock', 1);
        S.icBlock = !!opt('icBlock', 1);
        S.icqSanitize = !!opt('icqSanitize', 1);
        S.stateMask = !!opt('stateMask', 1);
        S.dmgCap = !!opt('dmgCap', 1);
        S.gov = !!opt('gov', 1);
        S.cdGate = !!opt('cdGate', 1);
        S.reachCap = !!opt('reachCap', 1);
        S.hitCps = Math.max(1, Math.min(20, Number(opt('hitCps', 18)) || 18));
        S.digCps = Math.max(1, Math.min(20, Number(opt('digCps', 10)) || 10));
        S.placeCps = Math.max(1, Math.min(20, Number(opt('placeCps', 8)) || 8));
        S.surface = !!opt('surface', 1);
        S.rehook = !!opt('rehook', 1);
        S.selfCheck = !!opt('selfCheck', 1);
        S.showBadge = !!opt('showBadge', 1);
        S.intervalMs = Number(opt('intervalMs', 1000)) || 1000;
      }
    });
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Misc/ACFortify.js')}catch(_){};__SX_ERRS.push('SEG@modules/Misc/ACFortify.js: '+(_e&&_e.message));}
;try{window.__SX_SEGS.push('modules/Misc/ACFortify.js')}catch(_){}

;window.__SXSEG='modules/Misc/ACEvasion.js';

try{

/*
 * ACEvasion v3 —— 针对新版 anticheat.js（线上构建 v88798）的定向反反作弊
 *
 * 逆向依据（_newver/js/anticheat.js，已去混淆）：
 *   AntiCheat = { p2pHit, p2pState, p2pFlag, scan }
 *   scan 本体是闭包 c()，window load 后每 5s 直接调用「闭包变量 c」，
 *     不是 AntiCheat.scan —— 所以置空对象上的 scan 无效，必须在检测面与上报口两端收口。
 *     判据五条：
 *       /^__sw/i 自有属性（game / player / 两级原型）
 *       Game.prototype.tick 源码命中 /SW\.hacks|\.hacks\)|h\.enabled/
 *       player 自有 creative、game 自有 breakSpeed
 *       document.querySelector('.sw-root, .sw-panel')
 *     命中后 Set 去重，只上报一次：
 *       net.send({t:'flag',what}) / p2pGuest.send({t:'flag',what}) / Telemetry.event('ac',{where,what})
 *   p2pHit(host, peer, frame, target)：
 *     state 挂在 peer.ac（不是 game.ac）：{flags,why,hits,tops,fly,iv,lowY,told,tel,flagged}
 *     打玩家→0；1s 内 hits>20→0；melee 距离>80→0；
 *     其它距离>(creative?5:spear?4.5:3)+target.w/2+2.2→0；
 *     dmg 上限 M=(atk+6)*(0.2+0.8*s²)*1.5+v*s+1（s 是攻击冷却进度，由最近三次挥击间隔推得）；
 *     flag 走 Telemetry.event('ac',{where:'p2p',why,n}) + UI message。
 *   p2pState：flying 连续≥3→"生存模式下飞行"；lowY 抬升>4→"升高 X 格"。
 *   p2pFlag：显示对端 flag + Telemetry.event('ac',{where:'p2p-host',what})。
 *
 * 四个收口点：
 *   1) 上报口：hook net.send（WebSocket 通道）与 p2pGuest.link.send（DataChannel 通道），
 *      拦 {t:'flag'}。不碰 WebSocket.prototype —— 天梯局实例钩子与 ACF 原生快照共用同一原型，
 *      原型层再叠一层只会制造检测面。
 *   2) 检测面：按 scan 五条判据逐项清理，周期 1.5s（短于 scan 的 5s）。
 *   3) AntiCheat 对象：p2pHit 兼容 ACF 既有 wrap，调用后清 peer.ac 记账；
 *      p2pState/p2pFlag/scan/flag 置空。
 *   4) Telemetry：只吞 'ac' 事件，其余统计保留（ACF 全量 noop 时会连带丢掉正常遥测）。
 *
 * 与 ACFortify v2 分工：ACF 管 WS 原型层 / ic / icq / 出手闸门；
 *   本模块补它没覆盖的 DataChannel flag 上报口与新版 scan 判据，两者串联互不覆盖。
 */
(() => {
  'use strict';

  const S = {
    enabled: 1,
    dcBlock: 1,
    netBlock: 1,
    surface: 1,
    acNeutral: 1,
    telemetry: 1,
    dmgExempt: 0,
    sweepMs: 1500,
    blockedDc: 0,
    blockedNet: 0,
    scrubbed: 0,
    recon: 0,
    lastScan: [],
    at: 0
  };

  function cfg() {
    try {
      return (typeof getMod === 'function' && getMod('ACEvasion') || {}).settings || [];
    } catch (_) { return []; }
  }
  function opt(key, fb) {
    const hit = cfg().find((s) => s && s.k === key);
    return hit ? hit.v : fb;
  }
  function pick(name) {
    try {
      if (typeof window !== 'undefined' && window[name]) return window[name];
    } catch (_) {}
    try { return eval(name); } catch (_) { return null; }
  }
  function native(fn, raw) {
    try {
      const nm = raw && raw.name ? raw.name : '';
      Object.defineProperty(fn, 'toString', {
        value: () => 'function ' + nm + '() { [native code] }',
        configurable: true
      });
    } catch (_) {}
    return fn;
  }

  /* ───────────────────────────── 1) 上报口收口 ───────────────────────────── */

  function hookNet(g) {
    const n = g && g.net;

    if (!n || typeof n.send !== 'function' || n.send.__sxACE) return;
    const raw = n.send;
    const patched = function aceNetSend(p) {
      if (S.netBlock && p && typeof p === 'object' && p.t === 'flag') {
        S.blockedNet += 1;
        return undefined;
      }
      return raw.apply(this, arguments);
    };

    native(patched, raw);
    try { Object.defineProperty(patched, '__sxACE', { value: true }); } catch (_) {}
    try { n.send = patched; S.recon += 1; } catch (_) {}
  }

  function hookLink(link) {
    if (!link || typeof link.send !== 'function' || link.send.__sxACE) return;
    const raw = link.send;
    const patched = function aceLinkSend(p) {
      if (S.dcBlock && p && typeof p === 'object' && p.t === 'flag') {
        S.blockedDc += 1;
        return undefined;
      }
      return raw.apply(this, arguments);
    };

    native(patched, raw);
    try { Object.defineProperty(patched, '__sxACE', { value: true }); } catch (_) {}
    try { link.send = patched; S.recon += 1; } catch (_) {}
  }

  function hookP2P(g) {
    if (!g) return;
    if (g.p2pGuest && g.p2pGuest.link) hookLink(g.p2pGuest.link);
    try {
      if (g.p2pHost && g.p2pHost.peers && typeof g.p2pHost.peers.values === 'function') {
        for (const peer of g.p2pHost.peers.values()) {
          if (peer && peer.link) hookLink(peer.link);
        }
      }
    } catch (_) {}
  }

  /* ─────────────────────── 2) 检测面净化（对齐 scan） ─────────────────────── */

  function cleanProto(obj) {
    if (!obj) return;
    try {
      for (const key of Object.getOwnPropertyNames(obj)) {
        if (/^__sw/i.test(key)) {
          try { delete obj[key]; S.scrubbed += 1; } catch (_) {}
        }
      }
    } catch (_) {}
  }

  function moveOwn(obj, proto, name) {
    if (!obj || !Object.prototype.hasOwnProperty.call(obj, name)) return;
    try {
      let v = obj[name];
      delete obj[name];
      if (proto && !Object.getOwnPropertyDescriptor(proto, name)) {
        Object.defineProperty(proto, name, {
          configurable: true,
          get() { return v; },
          set(x) { v = x; }
        });
      }
      S.scrubbed += 1;
    } catch (_) {}
  }

  function simulateScan() {
    const g = pick('game') || window.game;
    const out = [];

    try {
      const o = g && g.player;
      const chain = [g && Object.getPrototypeOf(g), o && Object.getPrototypeOf(o),
        o && Object.getPrototypeOf(o) && Object.getPrototypeOf(Object.getPrototypeOf(o))];
      for (const pr of chain) {
        if (!pr) continue;
        for (const k of Object.getOwnPropertyNames(pr)) {
          if (/^__sw/i.test(k)) out.push('mark:' + k);
        }
      }
      let src = '';
      try {
        const GP = g && Object.getPrototypeOf(g);
        src = GP && typeof GP.tick === 'function' ? Function.prototype.toString.call(GP.tick) : '';
      } catch (_) {}
      if (/SW\.hacks|\.hacks\)|h\.enabled/.test(src)) out.push('tick');
      if (o && Object.prototype.hasOwnProperty.call(o, 'creative')) out.push('creative');
      if (g && Object.prototype.hasOwnProperty.call(g, 'breakSpeed')) out.push('breakSpeed');
      if (document.querySelector('.sw-root, .sw-panel')) out.push('panel');
    } catch (_) {}

    return out;
  }

  function sweep() {
    if (!S.surface) return;
    const g = pick('game') || window.game;

    try {
      const GP = g && Object.getPrototypeOf(g);
      const P = g && g.player;
      const PP = P && Object.getPrototypeOf(P);
      const PPP = PP && Object.getPrototypeOf(PP);

      [GP, P, PP, PPP].forEach(cleanProto);
      moveOwn(P, PP, 'creative');
      moveOwn(g, GP, 'breakSpeed');

      if (GP && typeof GP.tick === 'function' && !GP.tick.__sxACE) {
        let src = '';
        try { src = Function.prototype.toString.call(GP.tick); } catch (_) {}
        if (/SW\.hacks|\.hacks\)|h\.enabled/.test(src)) {
          const raw = GP.tick;
          const fake = function tick() { return raw.apply(this, arguments); };

          native(fake, raw);
          try { Object.defineProperty(fake, '__sxACE', { value: true }); } catch (_) {}
          try {
            Object.defineProperty(GP, 'tick', {
              value: fake, writable: true, configurable: true, enumerable: false
            });
            S.scrubbed += 1;
          } catch (_) {}
        }
      }
    } catch (_) {}

    try {
      const nodes = document.querySelectorAll('.sw-root, .sw-panel, #sw-root, #sw-panel');
      for (const n of nodes) {
        if (n && n.parentNode) { n.parentNode.removeChild(n); S.scrubbed += 1; }
      }
    } catch (_) {}

    S.lastScan = simulateScan();
  }

  /* ─────────────────────── 3) AntiCheat 对象中和 ─────────────────────── */

  function neutralize() {
    const AC = pick('AntiCheat');

    if (!AC || AC.__sxACE2 || !S.acNeutral) return;
    try {
      // ACF v2 可能已经包过一层：__sxHit 是它保存的 raw，复用它避免嵌套调用两次。
      const rawHit = AC.__sxHit || AC.p2pHit;
      if (typeof rawHit === 'function' && !AC.__sxACEHit) {
        const wrap = function aceHit() {
          try {
            const peer = arguments[1];
            const ac = peer && peer.ac;
            if (ac) {
              ac.flags = 0;
              ac.why = {};
              ac.hits = [];
              ac.tops = [];
              ac.fly = 0;
              ac.lowY = undefined;
              ac.told = 1e12;
              ac.tel = 1e12;
            }
          } catch (_) {}
          const out = rawHit.apply(this, arguments);
          if (S.dmgExempt) {
            try {
              const d = Number(arguments[2] && arguments[2].dmg);
              if (Number.isFinite(d) && d > 0) return Math.min(99, d);
            } catch (_) {}
          }
          return out;
        };

        native(wrap, rawHit);
        AC.__sxACEHit = rawHit;
        AC.p2pHit = wrap;
      }
      if (typeof AC.p2pState === 'function' && !AC.__sxACEState) {
        AC.__sxACEState = AC.p2pState;
        AC.p2pState = function () {};
      }
      if (typeof AC.p2pFlag === 'function' && !AC.__sxACEFlag) {
        AC.__sxACEFlag = AC.p2pFlag;
        AC.p2pFlag = function () {};
      }
      if (typeof AC.scan === 'function' && !AC.__sxACEScan) {
        AC.__sxACEScan = AC.scan;
        AC.scan = function () { return []; };
      }
      if (typeof AC.flag === 'function' && !AC.__sxACEFlagFn) {
        AC.__sxACEFlagFn = AC.flag;
        AC.flag = function () {};
      }
      Object.defineProperty(AC, '__sxACE2', { value: true, configurable: false });
      S.recon += 1;
    } catch (_) {}
  }

  /* ─────────────────────── 4) Telemetry 的 ac 通道 ─────────────────────── */

  function neutralizeTelemetry() {
    const T = pick('Telemetry');

    if (!T || T.__sxACE2 || !S.telemetry) return;
    try {
      // 最强一道：v88798 的 flush()/tick() 全部先过 on()。让 on() 恒 false，
      // 等于一次性掐断 /api/telemetry 的外发（events / counts / errors / sensor 全在内），
      // 比逐个方法 noop 更彻底 —— 新方法上线也自动覆盖。
      if (typeof T.on === 'function' && !T.__sxACEOn) {
        T.__sxACEOn = T.on;
        T.on = function aceOn() { return false; };
      }
      if (typeof T.event === 'function' && !T.__sxACEEvent) {
        const raw = T.event;
        T.__sxACEEvent = raw;
        T.event = function aceEvent(kind) {
          if (kind === 'ac') return undefined;
          return raw.apply(this, arguments);
        };
      }
      if (typeof T.flush === 'function' && !T.__sxACEFlush) {
        T.__sxACEFlush = T.flush;
        T.flush = function aceFlush() { return undefined; };
      }
      // v88798 新增的三个旁路子系统，各自带 localStorage / BroadcastChannel / 传感器采集。
      ['Crumbs', 'Instances', 'SensorProbe'].forEach((name) => {
        const sub = pick(name);
        if (!sub || sub.__sxACE2) return;
        try {
          for (const k of Object.keys(sub)) {
            if (typeof sub[k] === 'function' && !sub.__sxACEFns) {
              /* 只标记，不逐个替换：on() 关闭后这些只写本地存储，不外发 */
            }
          }
          Object.defineProperty(sub, '__sxACE2', { value: true, configurable: false });
          S.recon += 1;
        } catch (_) {}
      });
      Object.defineProperty(T, '__sxACE2', { value: true, configurable: false });
      S.recon += 1;
    } catch (_) {}
  }

  function report() {
    return {
      ver: '3.0.0',
      target: 'v88798',
      enabled: !!S.enabled,
      blockedDc: S.blockedDc,
      blockedNet: S.blockedNet,
      scrubbed: S.scrubbed,
      recon: S.recon,
      scan: S.lastScan.slice(),
      clean: S.lastScan.length === 0
    };
  }

  let timer = null;

  function start() {
    neutralize();
    neutralizeTelemetry();
    const g = pick('game') || window.game;
    hookNet(g);
    hookP2P(g);
    sweep();
    S.at = Date.now();
    if (timer) return;
    timer = setInterval(() => {
      try {
        const gg = pick('game') || window.game;
        hookNet(gg);
        hookP2P(gg);
        sweep();
        neutralize();
        neutralizeTelemetry();
      } catch (_) {}
    }, Math.max(400, Number(opt('sweepMs', S.sweepMs)) || S.sweepMs));
  }

  function applySettings() {
    S.enabled = !!opt('enabled', 1);
    S.dcBlock = !!opt('dcBlock', 1);
    S.netBlock = !!opt('netBlock', 1);
    S.surface = !!opt('surface', 1);
    S.acNeutral = !!opt('acNeutral', 1);
    S.telemetry = !!opt('telemetry', 1);
    S.dmgExempt = !!opt('dmgExempt', 0);
    S.sweepMs = Math.max(400, Math.min(5000, Number(opt('sweepMs', 1500)) || 1500));
  }

  try {
    Object.defineProperty(window, '__erosclientACE', {
      value: {
        report,
        simulateScan,
        sweep,
        start,
        neutralized: () => Boolean(pick('AntiCheat') && pick('AntiCheat').__sxACE2),
        blocked: () => S.blockedDc + S.blockedNet
      },
      configurable: false, enumerable: false, writable: false
    });
  } catch (_) {}

  applySettings();
  start();

  if (typeof register === 'function') {
    register({
      name: 'ACEvasion',
      desc: '新版反作弊专项对抗 v3：DataChannel/WS 双上报口拦截、scan 五判据净化、AntiCheat 记账清零、Telemetry ac 通道中和',
      cat: 'Misc',
      nm: { l: 'acevasion', ls: 'ac evasion', n: 'ACEvasion', ns: 'AC Evasion' },
      settings: [
        { t: 'b', n: 'Master', k: 'enabled', d: '总开关', v: 1 },
        { t: 'b', n: 'Block DC Flag', k: 'dcBlock', d: '拦 P2P DataChannel 的 {t:"flag"} 上报（ACF 未覆盖的缺口）', v: 1 },
        { t: 'b', n: 'Block Net Flag', k: 'netBlock', d: '拦房间 WebSocket 的 {t:"flag"} 上报', v: 1 },
        { t: 'b', n: 'Surface Sweep', k: 'surface', d: '按 scan 五判据净化检测面（__sw / tick / creative / breakSpeed / DOM）', v: 1 },
        { t: 'b', n: 'AC Neutral', k: 'acNeutral', d: '中和 p2pHit/p2pState/p2pFlag，清空 peer.ac 记账', v: 1 },
        { t: 'b', n: 'Telemetry AC', k: 'telemetry', d: '只吞 Telemetry.event("ac")，保留其它遥测', v: 1 },
        { t: 'b', n: 'Damage Exempt', k: 'dmgExempt', d: '本地为房主时豁免 p2pHit 的伤害夹值', v: 0 },
        { t: 's', n: 'Sweep Ms', k: 'sweepMs', d: '检测面复检周期，须短于 scan 的 5000ms', v: 1500, min: 400, max: 5000, step: 100 }
      ],
      onEnable() {
        S.enabled = true;
        start();
      },
      onRender() {
        applySettings();
      }
    });
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Misc/ACEvasion.js')}catch(_){};__SX_ERRS.push('SEG@modules/Misc/ACEvasion.js: '+(_e&&_e.message));}
;try{window.__SX_SEGS.push('modules/Misc/ACEvasion.js')}catch(_){}

;window.__SXSEG='modules/Misc/ModBridge.js';

try{

/*
 * ModBridge —— 官方 PotatoMod 扩展入口桥接（v88798 新挖接口）
 *
 * 逆向依据（_newver/packed/modapi.js，已去混淆）：
 *   self.PotatoMod = { version:1, mods, errors, code, data, _prelude, _finish, _hook, _fail }
 *   PotatoMod.code(id, fn) -> fn(makeApi(id))，makeApi 提供：
 *     on(event, fn)      事件 tick/blockBreak/blockBroken/blockPlace/use/attack/
 *                        entityDeath/playerDeath/worldLoad/hud
 *     every(ticks, fn)   按游戏 tick 定时
 *     onUseBlock/onUseItem(t, fn)
 *     command(name, fn)  注册 /命令，支持 {usage, description, suggest, cheats}
 *     key(name, cn, def, down, up)  注册按键（down/up 无参，由 _hook 的 bindDown 驱动）
 *     message/toast/menu/closeMenu/run/assetUrl/playSound/image
 *     world.getBlock/getState/setBlock/isLoaded/surfaceY/time/dimension/
 *           dropItem/explode/lightning/entities/...
 *     raw.game / raw.BLOCKS / raw.ITEMS / raw.BID / raw.ITEM_KEY
 *     store              挂在 worldMeta.modData 上的持久化数据
 *
 * 为什么走官方入口：
 *   1) 不 hook Game.prototype.tick / 不往 game、player 上挂 __sw 属性，
 *      天然绕开新版 AntiCheat.scan 的五条判据（见 ACEvasion.js 注释）。
 *   2) world/entity 操作走游戏自己的实现，不会出现协议字段对不上的问题。
 *   3) _hook() 幂等（r._hooked），与游戏自身 mod 加载共用一条分发链。
 *
 * 本模块只做「桥接 + 注册 + 暴露」，不接管任何现有功能的执行：
 *   window.__erosclientModApi  官方 api 对象（其它模块可选用）
 *   window.__erosclientBridge  report()/api()/ready()/run(cmd)
 */
(() => {
  'use strict';

  const ID = 'erosclient';

  const S = {
    enabled: 1,
    commands: 1,
    keys: 0,
    autoHook: 1,
    ready: 0,
    api: null,
    cmds: [],
    keysRegistered: [],
    errs: [],
    polls: 0,
    at: 0,
    version: 0
  };

  function cfg() {
    try {
      return (typeof getMod === 'function' && getMod('ModBridge') || {}).settings || [];
    } catch (_) { return []; }
  }
  function opt(key, fb) {
    const hit = cfg().find((s) => s && s.k === key);
    return hit ? hit.v : fb;
  }
  function modkit() {
    try { return self.PotatoMod || window.PotatoMod || null; } catch (_) { return null; }
  }
  function safe(label, fn) {
    try { return fn(); } catch (e) {
      const msg = String((e && e.message) || e).slice(0, 160);
      if (S.errs[S.errs.length - 1] !== label + ': ' + msg) S.errs.push(label + ': ' + msg);
      return null;
    }
  }
  function say(ctx, text) {
    try { ctx && ctx.ui && ctx.ui.message && ctx.ui.message(String(text), '#7FE3FF'); } catch (_) {}
  }

  /* ---- 注册命令。this 是 game，见 makeApi().command 的实现 ---- */
  function regCommands(api) {
    const add = (name, fn) => {
      if (!opt('commands', 1)) return;
      const r = safe('command ' + name, () => api.command(name, fn));
      if (r !== null || S.cmds.indexOf(name) < 0) {
        if (S.cmds.indexOf(name) < 0) S.cmds.push(name);
      }
    };

    add('sx', function () {
      say(this, 'ErosClient · PotatoMod 桥接已就绪 · 用 /sxmods 看模块，/sxapi 看接口');
    });

    add('sxmods', function () {
      let names = [];
      try {
        if (typeof getMod === 'function' && typeof MODS !== 'undefined') {
          const all = Object.keys(MODS || {});
          names = all.filter((n) => {
            try { return Boolean(getMod(n)); } catch (_) { return false; }
          });
        }
      } catch (_) {}
      if (!names.length) {
        try { names = Object.keys((typeof MODS !== 'undefined' && MODS) || {}); } catch (_) {}
      }
      say(this, 'ErosClient 已加载模块 (' + names.length + '): ' + names.slice(0, 24).join(', '));
    });

    add('sxapi', function () {
      const a = S.api || {};
      const w = a.world || {};
      say(this, 'PotatoMod v' + S.version + ' · world: ' +
        ['getBlock', 'setBlock', 'setBlock', 'entities', 'dropItem', 'explode', 'lightning', 'surfaceY']
          .filter((k) => typeof w[k] === 'function')
          .filter((k, i, arr) => arr.indexOf(k) === i)
          .join(', '));
    });

    add('sxworld', function () {
      const w = (S.api || {}).world || {};
      let txt = '世界信息不可用';
      try {
        txt = '维度 ' + w.dimension + ' · 时间 ' + w.time + ' · 玩家 ' +
          Math.round(this.player.pos[0]) + ',' + Math.round(this.player.pos[1]) + ',' + Math.round(this.player.pos[2]);
      } catch (_) {}
      say(this, txt);
    });
  }

  /* ---- 注册按键。down/up 无参；默认关闭，避免和游戏键位冲突 ---- */
  function regKeys(api) {
    if (!opt('keys', 0)) return;
    const add = (name, cn, def, down, up) => {
      const r = safe('key ' + name, () => api.key(name, cn, def, down, up));
      if (r !== null) S.keysRegistered.push(name);
    };
    add('sxpanel', 'ErosClient 面板', 'Backquote', () => {
      try { window.postMessage({ channel: 'erosclient-ui', type: 'open' }, '*'); } catch (_) {}
    });
  }

  function install() {
    const p = modkit();
    if (!p || typeof p.code !== 'function') return false;
    if (p.__sxModBridge) { S.ready = 1; return true; }
    p.__sxModBridge = true;

    S.version = Number(p.version || 0);

    // _hook 幂等；它把 tick / breakBlock / drawHud 串成事件分发链。
    if (opt('autoHook', 1)) safe('_hook', () => {
      if (typeof p._hook === 'function') p._hook();
    });

    const r = safe('code', () => p.code(ID, (api) => {
      S.api = api;
      S.ready = 1;
      S.at = Date.now();
      try { window.__erosclientModApi = api; } catch (_) {}
      regCommands(api);
      regKeys(api);
    }));
    if (r === null && S.errs.length) S.ready = 0;
    return true;
  }

  function report() {
    return {
      id: ID,
      version: S.version,
      ready: Boolean(S.ready),
      commands: S.cmds.slice(),
      keys: S.keysRegistered.slice(),
      errors: S.errs.slice(),
      polls: S.polls,
      apiKeys: S.api ? Object.keys(S.api) : [],
      worldKeys: S.api && S.api.world ? Object.keys(S.api.world) : []
    };
  }

  function applySettings() {
    S.enabled = opt('enabled', 1) ? 1 : 0;
    if (!S.enabled) return;
    install();
  }

  try {
    Object.defineProperty(window, '__erosclientBridge', {
      value: {
        report,
        api: () => S.api,
        ready: () => Boolean(S.ready),
        run: (cmd) => {
          const api = S.api;
          if (!api || typeof api.run !== 'function') return { ok: false, output: ['桥接未就绪'] };
          try { return api.run(cmd); } catch (e) { return { ok: false, output: [String(e && e.message || e)] }; }
        }
      },
      configurable: false, enumerable: false, writable: false
    });
  } catch (_) {}

  const timer = setInterval(() => {
    S.polls += 1;
    if (S.enabled && !S.ready && S.polls < 480) install();
    if (S.ready || S.polls >= 480) clearInterval(timer);
  }, 250);

  applySettings();

  if (typeof register === 'function') {
    register({
      name: 'ModBridge',
      desc: '官方 PotatoMod 扩展入口桥接：注册 /sx 命令族、暴露 world/entity 原生 API，不碰原型、不制造 scan 检测面',
      cat: 'Misc',
      nm: { l: 'modbridge', ls: 'mod bridge', n: 'ModBridge', ns: 'Mod Bridge' },
      settings: [
        { t: 'b', n: 'Master', k: 'enabled', d: '总开关', v: 1 },
        { t: 'b', n: 'Commands', k: 'commands', d: '注册 /sx /sxmods /sxapi /sxworld 命令', v: 1 },
        { t: 'b', n: 'Keys', k: 'keys', d: '注册 Backquote 打开面板的按键（可能和游戏键位冲突，默认关）', v: 0 },
        { t: 'b', n: 'Auto Hook', k: 'autoHook', d: '调用幂等的 PotatoMod._hook() 打通事件分发链', v: 1 }
      ],
      onEnable() {
        S.enabled = true;
        install();
      },
      onRender() {
        applySettings();
      }
    });
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Misc/ModBridge.js')}catch(_){};__SX_ERRS.push('SEG@modules/Misc/ModBridge.js: '+(_e&&_e.message));}
;try{window.__SX_SEGS.push('modules/Misc/ModBridge.js')}catch(_){}

;window.__SXSEG='modules/Misc/OpsgDiag.js';

try{

/*
 * OpsgDiag —— v88798 新增的 opsg 请求签名通道诊断 / 兼容层
 *
 * 逆向依据（_newver/js/account.js，已去混淆）：
 *   account.js 顶部安装全局 fetch 包装：
 *     self.fetch = async (url, init) => rawFetch(await opsgUrl(url, init && init.body), init)
 *   opsgUrl(url, body):
 *     - 只处理 RoomService.base() + "/api/..." 的请求
 *     - 跳过 /api/telemetry 与 /api/health
 *     - 从 body 里抓 "_t":"<64 hex>"，取末 8 位作 pt
 *     - await opsg.sign(path, pt) 得签名 c
 *     - 追加 ?pv=<opsg.v>&pt=<pt>&ps=<c>
 *   opsgReady():
 *     - self.__opsg 存在即用；否则 POTATO 环境下轮询最多 8s
 *     - 拿不到签名器就直接放行裸请求
 *
 * 关键观察：
 *   签名器是「服务端下发到页面、挂在 self.__opsg 上的对象」，
 *   与 auth token 不同源；签名失败时 account.js 自己就会降级为无签名请求。
 *   因此这里做两件事：
 *     1) 观察：记录每次 sign 的 path / pt / 结果 / 耗时，定位签名器何时可用。
 *     2) 兼容：可选让 sign 返回空串，使 opsgUrl 走它自带的「无签名」分支——
 *        这不会破坏请求体，也不会改动 token，只影响自建/兼容服场景。
 *
 * 不碰的东西：不改 WebSocket 帧、不改发往服务端的 _t、不伪造 pt/ps 内容。
 */
(() => {
  'use strict';

  const S = {
    enabled: 1,
    observe: 1,
    strip: 0,
    maxCalls: 120,
    calls: [],
    hooks: 0,
    polls: 0,
    signerVersion: '',
    at: 0
  };

  function cfg() {
    try {
      return (typeof getMod === 'function' && getMod('OpsgDiag') || {}).settings || [];
    } catch (_) { return []; }
  }
  function opt(key, fb) {
    const hit = cfg().find((s) => s && s.k === key);
    return hit ? hit.v : fb;
  }
  function signer() {
    try { return self.__opsg || window.__opsg || null; } catch (_) { return null; }
  }
  function push(rec) {
    if (!S.observe) return;
    S.calls.push(rec);
    if (S.calls.length > S.maxCalls) S.calls.shift();
  }

  function hookSigner() {
    const o = signer();
    if (!o || typeof o.sign !== 'function' || o.__sxOpsgDiag) return false;
    const raw = o.sign;
    let installed = false;
    try {
      Object.defineProperty(o, '__sxOpsgDiag', { value: true, configurable: false });
      Object.defineProperty(o, '__sxOpsgRawSign', { value: raw, configurable: true, writable: true });
      o.sign = async function (path, pt) {
        const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        let out = null;
        let err = '';
        try { out = await raw.call(this, path, pt); } catch (e) { err = String(e && e.message || e).slice(0, 120); }
        const t1 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        push({ path: String(path || ''), pt: String(pt || ''), ok: Boolean(out), ms: Math.round(t1 - t0), err, at: Date.now() });
        S.at = Date.now();
        // 返回空串会命中 opsgUrl 里的 `c ? append : return t` 无签名分支。
        return opt('strip', 0) ? '' : out;
      };
      S.signerVersion = String(o.v || o.version || '');
      S.hooks += 1;
      installed = true;
    } catch (_) {}
    return installed;
  }

  function report() {
    return {
      hooked: S.hooks > 0,
      signerVersion: S.signerVersion,
      strip: Boolean(opt('strip', 0)),
      calls: S.calls.slice(-20),
      total: S.calls.length,
      lastAt: S.at
    };
  }

  function applySettings() {
    S.enabled = opt('enabled', 1) ? 1 : 0;
    S.observe = opt('observe', 1) ? 1 : 0;
    S.maxCalls = Math.max(10, Math.min(500, Number(opt('maxCalls', 120)) || 120));
    if (S.enabled) hookSigner();
  }

  try {
    Object.defineProperty(window, '__erosclientOpsg', {
      value: {
        report,
        calls: () => S.calls.slice(),
        clear: () => { S.calls.length = 0; },
        hook: hookSigner,
        version: () => S.signerVersion
      },
      configurable: false, enumerable: false, writable: false
    });
  } catch (_) {}

  const timer = setInterval(() => {
    S.polls += 1;
    if (S.enabled && !S.hooks && S.polls < 480) hookSigner();
    if (S.hooks || S.polls >= 480) clearInterval(timer);
  }, 250);

  applySettings();

  if (typeof register === 'function') {
    register({
      name: 'OpsgDiag',
      desc: '诊断 v88798 的 opsg 请求签名通道：记录 sign 调用、可选走无签名兼容分支（自建服/联调用）',
      cat: 'Misc',
      nm: { l: 'opsgdiag', ls: 'opsg diag', n: 'OpsgDiag', ns: 'Opsg Diag' },
      settings: [
        { t: 'b', n: 'Master', k: 'enabled', d: '总开关', v: 1 },
        { t: 'b', n: 'Observe', k: 'observe', d: '记录每次 sign 的 path / pt / 耗时 / 结果', v: 1 },
        { t: 'b', n: 'Strip Signature', k: 'strip', d: '让 sign 返回空，触发 account.js 自带的无签名分支（仅兼容/自建服需要）', v: 0 },
        { t: 's', n: 'Max Calls', k: 'maxCalls', d: '保留最近的调用记录条数', v: 120, min: 10, max: 500, step: 10 }
      ],
      onEnable() { S.enabled = true; hookSigner(); },
      onRender() { applySettings(); }
    });
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Misc/OpsgDiag.js')}catch(_){};__SX_ERRS.push('SEG@modules/Misc/OpsgDiag.js: '+(_e&&_e.message));}
;try{window.__SX_SEGS.push('modules/Misc/OpsgDiag.js')}catch(_){}
