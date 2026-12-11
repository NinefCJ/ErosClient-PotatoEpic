;window.__SXSEG='mods/misc.js';

/* 本文件由以下单元合并而成（构建顺序即下列顺序，与 1.9.28 前的分段构建完全一致）：
 *   - modules/Misc/ToggleSounds.js
 *   - modules/Misc/UnLock.js
 *   - modules/Misc/Cosmetic.js
 *   - modules/Misc/AutoDodge.js
 *   - modules/Misc/KillSound.js
 *
 * 合并只为减少文件数；各单元仍是独立 IIFE，互不共享变量作用域。
 */

/* ===== modules/Misc/ToggleSounds.js ===== */
try{

(() => {
  'use strict';

  const SOUNDS = {
    Smooth: {
      on: 'smooth_on.wav',
      off: 'smooth_off.wav'
    },
    Celestial: {
      on: 'celestial_on.wav',
      off: 'celestial_off.wav'
    },
    Nursultan: {
      on: 'nursultan_on.wav',
      off: 'nursultan_off.wav'
    }
  };

  function setting(name, fallback) {
    const module = getMod('ToggleSounds');
    const value = module?.settings.find((entry) => entry.n === name);
    return value ? value.v : fallback;
  }

  document.addEventListener('erosclient:module-toggle', (event) => {
    const module = getMod('ToggleSounds');

    if (!module?.on || !event.detail?.name) {
      return;
    }

    const soundSetting = module.settings.find((entry) => entry.n === 'Sound');
    const name = soundSetting?.vals?.[soundSetting.v] || 'Celestial';
    const sound = SOUNDS[name];

    if (!sound) {
      return;
    }

    const base = document.documentElement?.getAttribute('data-erosclient-audio-base');

    if (!base) {
      return;
    }

    const file = event.detail.enabled ? sound.on : sound.off;
    const audio = new Audio(`${base}${file}`);
    const volume = Number(setting('Volume', 1));

    audio.volume = clamp(Number.isFinite(volume) ? volume : 1, 0, 1);
    audio.play().catch(() => {});
  });

  register({
    name: 'ToggleSounds',
    desc: 'Plays a sound on module toggle',
    cat: 'Misc',
    nm: { l: 'togglesounds', ls: 'toggle sounds', n: 'ToggleSounds', ns: 'Toggle Sounds' },
    disp: 'Sound',
    settings: [
      {
        t: 'e',
        n: 'Sound',
        d: 'The sound to play on module toggle',
        v: 1,
        vals: ['Smooth', 'Celestial', 'Nursultan']
      },
      {
        t: 'n',
        n: 'Volume',
        d: 'The volume of the sound',
        v: 1.0,
        min: 0.0,
        max: 1.0,
        step: 0.1
      }
    ],
    defaultOn: true,
    onEnable() {}
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Misc/ToggleSounds.js')}catch(_){};__SX_ERRS.push('SEG@modules/Misc/ToggleSounds.js: '+(_e&&_e.message));}

/* ===== modules/Misc/UnLock.js ===== */
try{
(() => {
  'use strict';

  if (location.hostname === 'www.bilibilitoy.com' && (location.pathname.startsWith('/toy/golden-hour/') || location.pathname.startsWith('/toy/potatoepic/'))) {
    bootGame();
    return;
  }

  const CHANNEL = 'erosclient-misc';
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
    const module = getMod('UnLock');

    if (!module) {
      return;
    }

    const now = performance.now();
    const config = {
      channel: CHANNEL,
      type: 'config',
      module: 'unlock',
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
    name: 'UnLock',
    desc: 'Unlocks gated weapons and cosmetics.',
    cat: 'Misc',
    nm: { l: 'unlock', ls: 'un lock', n: 'UnLock', ns: 'Un Lock' },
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
    if (bridge.game === 'potatoepic') {
      installPotatoUnlock(bridge);
      return;
    }

    let enabled = false;
    let timer = 0;
    let originalCanUse = null;
    let originalProfile = null;
    let originalWriteProfile = null;
    const names = ['ar', 'smg', 'shotgun', 'pistol', 'm200'];

    function game() {
      return window.GH?.debug?.ctx;
    }

    function profileApi() {
      return window.GHProgress;
    }

    function mergeProgress(next) {
      const current = profileApi()?.readProfile?.();

      if (!current?.weapons || !next?.weapons) {
        return next;
      }

      let total = 0;

      for (const name of names) {
        const existing = current.weapons[name];
        const weapon = next.weapons[name] || (next.weapons[name] = { kills: 0, headshots: 0 });

        weapon.kills = Math.max(Number(weapon.kills) || 0, Number(existing?.kills) || 0);
        weapon.headshots = Math.max(Number(weapon.headshots) || 0, Number(existing?.headshots) || 0);
        total += weapon.kills;
      }

      next.kills = Math.max(total, Number(next.kills) || 0, Number(current.kills) || 0);
      next.matches = Math.max(0, Number(next.matches) || 0, Number(current.matches) || 0);
      next.wins = Math.max(0, Number(next.wins) || 0, Number(current.wins) || 0);
      next.xp = Math.max(0, Number(next.xp) || 0, Number(current.xp) || 0);
      return next;
    }

    function installProfileGuard() {
      if (originalWriteProfile) {
        return;
      }

      const api = profileApi();

      if (typeof api?.writeProfile !== 'function') {
        return;
      }

      originalWriteProfile = api.writeProfile;
      api.writeProfile = function guardedWriteProfile(profile) {
        return originalWriteProfile.call(this, mergeProgress(profile));
      };
    }

    function removeProfileGuard() {
      const api = profileApi();

      if (originalWriteProfile && api?.writeProfile) {
        api.writeProfile = originalWriteProfile;
      }

      originalWriteProfile = null;
    }

    function allProfile(profile) {
      const weapons = profile?.weapons;

      if (!weapons) {
        return null;
      }

      const names = ['ar', 'smg', 'shotgun', 'pistol', 'm200'];
      let total = 0;
      let changed = false;

      for (const name of names) {
        const weapon = weapons[name] || (weapons[name] = { kills: 0, headshots: 0 });
        const kills = Math.max(300, Number(weapon.kills) || 0);
        const headshots = Math.max(300, Number(weapon.headshots) || 0);

        if (weapon.kills !== kills || weapon.headshots !== headshots) {
          weapon.kills = kills;
          weapon.headshots = headshots;
          changed = true;
        }

        total += kills;
      }

      if (profile.kills !== total) {
        profile.kills = total;
        changed = true;
      }

      if ((profile.matches || 0) < 1) {
        profile.matches = 1;
        changed = true;
      }

      if ((profile.wins || 0) < 1) {
        profile.wins = 1;
        changed = true;
      }

      return changed ? profile : null;
    }

    function refreshMenus() {
      const menus = game()?.hud?.menus;

      if (!menus) {
        return;
      }

      if (menus.page === 'gunsmith' && typeof menus._gsRender === 'function') {
        menus._gsRender(false);
      }

      if (menus.page === 'main' && typeof menus._refreshMain === 'function') {
        menus._refreshMain();
      }
    }

    function applyProfile() {
      installProfileGuard();

      const api = profileApi();
      const profile = api?.readProfile?.();

      if (!profile) {
        return;
      }

      if (!originalProfile) {
        originalProfile = JSON.parse(JSON.stringify(profile));
      }

      const next = allProfile(profile);

      if (!next) {
        return;
      }

      api.writeProfile(next);

      try {
        api.persist?.(api.profileKey, next);
      } catch {

      }

      refreshMenus();
    }

    function restoreProfile() {
      if (!originalProfile) {
        return;
      }

      const api = profileApi();
      const profile = originalProfile;
      originalProfile = null;

      if (!api?.writeProfile) {
        return;
      }

      api.writeProfile(profile);

      try {
        api.persist?.(api.profileKey, profile);
      } catch {

      }

      refreshMenus();
    }

    function unlockWeapons() {
      const url = new URL('client/toy-weapons.js', location.href).href;

      import(url).then(({ ToyWeaponAccess }) => {
        if (!enabled || !ToyWeaponAccess?.prototype) {
          return;
        }

        const prototype = ToyWeaponAccess.prototype;

        if (!originalCanUse) {
          originalCanUse = prototype.canUse;
        }

        prototype.canUse = function canUseAll() {
          return true;
        };

        refreshMenus();
      }).catch(() => {

      });
    }

    function relockWeapons() {
      if (!originalCanUse) {
        return;
      }

      const url = new URL('client/toy-weapons.js', location.href).href;

      import(url).then(({ ToyWeaponAccess }) => {
        if (enabled || !ToyWeaponAccess?.prototype) {
          return;
        }

        ToyWeaponAccess.prototype.canUse = originalCanUse;
        originalCanUse = null;
        refreshMenus();
      }).catch(() => {

      });
    }

    function startTimer() {
      if (timer) {
        return;
      }

      timer = setInterval(() => {
        if (enabled) {
          applyProfile();
          refreshMenus();
        }
      }, 1000);
    }

    function stopTimer() {
      if (timer) {
        clearInterval(timer);
        timer = 0;
      }
    }

    function setEnabled(next) {
      if (enabled === next) {
        return;
      }

      enabled = next;

      if (enabled) {
        installProfileGuard();
        unlockWeapons();
        applyProfile();
        startTimer();
      } else {
        stopTimer();
        removeProfileGuard();
        relockWeapons();
        restoreProfile();
      }
    }

    bridge.onConfig('erosclient-misc', (data) => {
      if (data.type === 'config' && data.module === 'unlock') {
        setEnabled(Boolean(data.enabled));
      }
    });
  }

  function installPotatoUnlock(bridge) {
    let enabled = false;
    let timer = 0;
    let originalHas = null;
    let originalCheckUnlocks = null;
    let originalAllUnlocked = null;
    let previousUnlocks = null;
    let previousOwned = null;
    let previousSuper;
    let skinObject = null;
    let originalSkinOwns = null;
    let originalViewDescriptor = null;
    let originalSkinEquip = null;
    let originalSkinEquipAll = null;
    let unlockedToken = '';
    let lastAutoEquipKey = '';
    let lastAttempt = 0;

    function account() {
      try {
        return typeof Account !== 'undefined' ? Account : null;
      } catch {
        return null;
      }
    }

    function localUnlock() {
      const acc = account();

      if (!acc?.data) {
        return;
      }

      const rules = self.PotatoSkinRules;
      const owned = new Set(Array.isArray(acc.data.owned) ? acc.data.owned : []);

      try {
        for (const item of (typeof Cosmetics !== 'undefined' ? Cosmetics.LIST : [])) {
          if (item?.id) {
            owned.add(item.id);
          }
        }
      } catch {

      }

      try {
        for (const cape of (typeof Capes !== 'undefined' ? Capes.list : [])) {
          if (cape?.id) {
            owned.add('cape:' + cape.id);
          }
        }
      } catch {

      }

      if (rules) {
        for (const id of rules.IDS || []) owned.add(id);
        for (const id of rules.XZP_IDS || []) owned.add(id);

        for (const gun of rules.BLOSSOM_GUNS || []) {
          owned.add('blossom:' + gun);
        }

        for (const reward of rules.BEV_RW || []) {
          if (reward?.id) {
            owned.add(reward.id);
          }
        }
      }

      acc.data.owned = [...owned];
      acc.data.super = true;
      acc.data.unlocks = {
        ...(acc.data.unlocks || {}),
        follow: true,
        triple: true,
        ai: true
      };
      acc.save?.();
    }

    function sendAutoEquip(gun, skin) {
      const acc = account();

      if (!enabled || !acc || typeof acc.api !== 'function' || !acc.token) {
        return;
      }

      try {
        const request = acc.api('/api/potato/equip', {
          gun,
          skin: skin || null
        });

        if (request && typeof request.catch === 'function') {
          request.catch(() => {});
        }
      } catch {

      }
    }

    function syncStoredEquips() {
      const acc = account();

      if (!enabled || !acc || typeof acc.api !== 'function' || !acc.token) {
        return;
      }

      let raw = '';

      try {
        raw = localStorage.getItem('potato_skins_sup') || '';
      } catch {
        return;
      }

      if (!raw || raw === lastAutoEquipKey) {
        return;
      }

      let data = null;

      try {
        data = JSON.parse(raw);
      } catch {
        return;
      }

      if (!data || typeof data !== 'object') {
        return;
      }

      lastAutoEquipKey = raw;

      for (const [gun, skin] of Object.entries(data)) {
        if (gun === 'kn' || gun === 'knife') {
          continue;
        }

        if (skin === null || typeof skin === 'string') {
          sendAutoEquip(gun, skin);
        }
      }

      const knife = data.kn || data.knife;

      if (knife && typeof knife === 'object' && knife.key) {
        try {
          const request = acc.api('/api/potato/knife', {
            knife: knife.key,
            paint: knife.paint || null
          });

          if (request && typeof request.catch === 'function') {
            request.catch(() => {});
          }
        } catch {

        }
      }
    }

    function installAutoEquip(skins) {
      if (typeof skins.equip === 'function' && !skins.equip.__erosclientAutoEquip) {
        originalSkinEquip = skins.equip;

        const wrapped = function autoEquip(gun, skin, ...args) {
          if (!enabled) {
            return originalSkinEquip.apply(this, [gun, skin, ...args]);
          }

          const acc = account();
          const nativeApi = acc && acc.api;
          let result;

          if (acc && typeof nativeApi === 'function') {
            acc.api = function autoEquipApi(path, body, ...rest) {
              if (
                path === '/api/potato/equip' &&
                body &&
                body.gun === gun &&
                (body.skin || null) === (skin || null)
              ) {
                return Promise.resolve({ view: null });
              }

              return nativeApi.apply(this, [path, body, ...rest]);
            };
          }

          try {
            result = originalSkinEquip.apply(this, [gun, skin, ...args]);
          } finally {
            if (acc && nativeApi) {
              acc.api = nativeApi;
            }
          }

          sendAutoEquip(gun, skin);

          try {
            lastAutoEquipKey = localStorage.getItem('potato_skins_sup') || '';
          } catch {

          }

          return result;
        };

        Object.defineProperty(wrapped, '__erosclientAutoEquip', { value: true });
        skins.equip = wrapped;
      }

      if (typeof skins.equipAll === 'function' && !skins.equipAll.__erosclientAutoEquip) {
        originalSkinEquipAll = skins.equipAll;

        const wrappedAll = function autoEquipAll(skin, ...args) {
          if (!enabled) {
            return originalSkinEquipAll.apply(this, [skin, ...args]);
          }

          const acc = account();
          const nativeApi = acc && acc.api;
          let result;

          if (acc && typeof nativeApi === 'function') {
            acc.api = function autoEquipAllApi(path, body, ...rest) {
              if (
                path === '/api/potato/equip' &&
                body &&
                body.gun === '*' &&
                (body.skin || null) === (skin || null)
              ) {
                return Promise.resolve({ view: null });
              }

              return nativeApi.apply(this, [path, body, ...rest]);
            };
          }

          try {
            result = originalSkinEquipAll.apply(this, [skin, ...args]);
          } finally {
            if (acc && nativeApi) {
              acc.api = nativeApi;
            }
          }

          sendAutoEquip('*', skin);

          try {
            lastAutoEquipKey = localStorage.getItem('potato_skins_sup') || '';
          } catch {

          }

          return result;
        };

        Object.defineProperty(wrappedAll, '__erosclientAutoEquip', { value: true });
        skins.equipAll = wrappedAll;
      }
    }

    function unlockSkinView(skins) {
      if (!skins || skins.__erosclientUnlockView || skinObject === skins) {
        return;
      }

      const rules = self.PotatoSkinRules;

      if (!rules) {
        return;
      }

      skinObject = skins;
      originalSkinOwns = skins.owns;
      originalViewDescriptor = Object.getOwnPropertyDescriptor(skins, 'v');

      const owns = function ownsUnlocked(id) {
        if (enabled) {
          return true;
        }

        return originalSkinOwns.call(this, id);
      };

      Object.defineProperty(owns, '__erosclientUnlockView', { value: true });
      skins.owns = owns;

      const originalGet = originalViewDescriptor?.get;

      try {
      Object.defineProperty(skins, 'v', {
        configurable: true,
        get() {
          const base = originalGet ? originalGet.call(this) : {};

          if (!enabled) {
            return base;
          }

          const allOwn = [...new Set([
            ...(rules.IDS || []),
            ...(rules.XZP_IDS || []),
            ...(rules.BLOSSOM_GUNS || []).map((gun) => 'blossom:' + gun),
            ...(rules.BEV_RW || []).map((reward) => reward.id)
          ])];
          const knives = [...new Set([...(rules.KNIVES || []), ...(rules.BEV_RW || [])
            .map((reward) => reward.id)
            .filter((id) => String(id).startsWith('knife_'))])];
          const paints = rules.PAINTS || [];
          const kp = Object.fromEntries(knives.map((knife) => [knife, paints.slice()]));
          const rewards = (rules.BEV_RW || []).map((reward) => ({
            id: reward.id,
            k: reward.k,
            n: reward.n,
            have: reward.n,
            got: true,
            done: true,
            can: false
          }));

          return {
            ...base,
            own: [...new Set([...(base.own || []), ...allOwn])],
            knives: [...new Set([...(base.knives || []), ...knives])],
            kp: { ...(base.kp || {}), ...kp },
            sets: [...new Set([...(base.sets || []), ...Object.keys(rules.SETS || {})])],
            ev: base.ev
              ? { ...base.ev, un: true, rw: rewards, can: 0 }
              : base.ev
          };
        }
      });
      } catch {

      }

      installAutoEquip(skins);

      try {
        Object.defineProperty(skins, '__erosclientUnlockView', { value: true });
      } catch {

      }
    }

    function installPatches() {
      const acc = account();

      if (!acc) {
        return;
      }

      localUnlock();
      unlockSkinView(window.XZ?.skins);
      syncStoredEquips();

      if (typeof acc.has === 'function' && !acc.has.__erosclientPotatoUnlock) {
        originalHas = acc.has;
        const wrappedHas = function wrappedPotatoUnlockHas(name) {
          if (!enabled) {
            return originalHas.call(this, name);
          }

          return true;
        };

        Object.defineProperty(wrappedHas, '__erosclientPotatoUnlock', { value: true });
        acc.has = wrappedHas;
      }

      if (typeof acc.checkUnlocks === 'function' && !acc.checkUnlocks.__erosclientPotatoUnlock) {
        originalCheckUnlocks = acc.checkUnlocks;
        const wrappedCheckUnlocks = async function wrappedPotatoUnlockCheck(...args) {
          if (!enabled) {
            return originalCheckUnlocks.apply(this, args);
          }

          localUnlock();
          return { inToy: false, forced: true };
        };

        Object.defineProperty(wrappedCheckUnlocks, '__erosclientPotatoUnlock', { value: true });
        acc.checkUnlocks = wrappedCheckUnlocks;
      }

      if (typeof acc.allUnlocked === 'function' && !acc.allUnlocked.__erosclientPotatoUnlock) {
        originalAllUnlocked = acc.allUnlocked;
        const wrappedAllUnlocked = function wrappedPotatoUnlockAll() {
          return enabled ? true : originalAllUnlocked.call(this);
        };

        Object.defineProperty(wrappedAllUnlocked, '__erosclientPotatoUnlock', { value: true });
        acc.allUnlocked = wrappedAllUnlocked;
      }
    }

    function restorePatches() {
      const acc = account();

      if (!acc) {
        return;
      }

      if (originalHas && acc.has?.__erosclientPotatoUnlock) {
        acc.has = originalHas;
      }

      if (originalCheckUnlocks && acc.checkUnlocks?.__erosclientPotatoUnlock) {
        acc.checkUnlocks = originalCheckUnlocks;
      }

      if (originalAllUnlocked && acc.allUnlocked?.__erosclientPotatoUnlock) {
        acc.allUnlocked = originalAllUnlocked;
      }

      if (previousUnlocks && acc.data) {
        acc.data.unlocks = previousUnlocks;
      }

      if (acc.data) {
        if (previousOwned === null) {
          delete acc.data.owned;
        } else {
          acc.data.owned = previousOwned;
        }

        if (previousSuper === undefined) {
          delete acc.data.super;
        } else {
          acc.data.super = previousSuper;
        }

        acc.save?.();
      }

      if (skinObject && originalSkinOwns) {
        skinObject.owns = originalSkinOwns;
      }

      if (skinObject && originalViewDescriptor) {
        Object.defineProperty(skinObject, 'v', originalViewDescriptor);
      }

      if (skinObject && originalSkinEquip) {
        skinObject.equip = originalSkinEquip;
      }

      if (skinObject && originalSkinEquipAll) {
        skinObject.equipAll = originalSkinEquipAll;
      }

      if (skinObject) {
        try {
          delete skinObject.__erosclientUnlockView;
        } catch {

        }
      }

      skinObject = null;
      originalSkinOwns = null;
      originalViewDescriptor = null;
      originalSkinEquip = null;
      originalSkinEquipAll = null;
      lastAutoEquipKey = '';
      previousOwned = null;
      previousSuper = undefined;

      originalHas = null;
      originalCheckUnlocks = null;
      originalAllUnlocked = null;
      previousUnlocks = null;
      unlockedToken = '';
      lastAttempt = 0;
    }

    async function unlockServer() {
      const acc = account();

      if (!enabled || !acc?.token) {
        return;
      }

      if (acc.token === unlockedToken && acc.data?.unlocks?.triple) {
        return;
      }

      const now = Date.now();

      if (now - lastAttempt < 5000) {
        return;
      }

      lastAttempt = now;

      let gate = {};

      try {
        gate = await acc.api('/api/gate');
      } catch {

      }

      const videos = Array.isArray(gate?.videos) ? gate.videos : [];

      try {
        const result = await acc.api('/api/account/unlocks', {
          follow: true,
          triple: true,
          ai: true,
          videos,
          tv: videos[0] || null,
          any: true
        });

        if (result?.account) {
          acc.took?.(result);
        } else {
          localUnlock();
        }

        unlockedToken = acc.token;
      } catch {

      }
    }

    function startTimer() {
      if (timer) {
        return;
      }

      timer = setInterval(() => {
        if (!enabled) {
          return;
        }

        installPatches();
        unlockServer();
      }, 1000);
    }

    function stopTimer() {
      if (timer) {
        clearInterval(timer);
        timer = 0;
      }
    }

    function setEnabled(next) {
      if (enabled === next) {
        return;
      }

      if (next) {
        const acc = account();
        previousUnlocks = acc?.data ? { ...(acc.data.unlocks || {}) } : null;
        previousOwned = acc?.data && Array.isArray(acc.data.owned) ? acc.data.owned.slice() : null;
        previousSuper = acc?.data ? acc.data.super : undefined;
        enabled = true;
        installPatches();
        unlockServer();
        startTimer();
      } else {
        enabled = false;
        stopTimer();
        restorePatches();
      }
    }

    bridge.onConfig('erosclient-misc', (data) => {
      if (data.type === 'config' && data.module === 'unlock') {
        setEnabled(Boolean(data.enabled));
      }
    });
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Misc/UnLock.js')}catch(_){};__SX_ERRS.push('SEG@modules/Misc/UnLock.js: '+(_e&&_e.message));}

/* ===== modules/Misc/Cosmetic.js ===== */
try{

/*
 * Cosmetic —— 枪皮等级与解锁（Misc）
 *
 * 接口来自 v58044 的 mods/xzguns/bundle.js：
 *   skins.setLevel(id, n)  写 settings.potSkinLv[id]，n >= maxLevel 时删键，随后 saveSettings()
 *   skins.level(id, n)     Math.min(n, settings.potSkinLv[id] || 1)
 *   skins.equipped(id)     l.v && l.v.eq && l.v.eq[id]
 *   skins.equip(gun, skin) 走 call("equip")，是网络请求
 *
 * 所以等级是纯本地的，随便改；装备要过服务端，能不能成看服务端脸色。
 */
(() => {
  'use strict';

  register({
    name: 'Cosmetic',
    desc: 'Unlocks and maxes gun skin levels',
    cat: 'Misc',
    nm: { l: 'cosmetic', ls: 'cosmetic', n: 'Cosmetic', ns: 'Cosmetic' },
    disp: '',
    settings: [
      { t: 'b', n: 'Unlock All Skins', k: 'unlockAll', d: 'owns() 恒为真，全部枪皮可见可选', v: 1 },
      { t: 's', n: 'Max Level', k: 'level', d: '所有皮肤拉到该等级（受 rules.MAX_LV 上限）', v: 4, min: 1, max: 999, step: 1 },
      { t: 'b', n: 'Auto Equip', k: 'equipAll', d: '每把枪自动挂上已解锁皮肤', v: 1 },
      { t: 's', n: 'Poll Ms', k: 'poll', d: '满状态刷新间隔', v: 2000, min: 300, max: 10000, step: 100 }
    ]
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Misc/Cosmetic.js')}catch(_){};__SX_ERRS.push('SEG@modules/Misc/Cosmetic.js: '+(_e&&_e.message));}

/* ===== modules/Misc/AutoDodge.js ===== */
try{

(() => {
  'use strict';

  if (ErosClientGames.isGameFrameLocation(location)) {
    bootGame();
  }

  const CHANNEL = 'erosclient-misc';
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

  function setting(module, name, fallback) {
    const value = module.settings.find((entry) => entry.n === name);
    return value ? value.v : fallback;
  }

  function syncConfig() {
    const module = getMod('AutoDodge');

    if (!module) {
      return;
    }

    const now = performance.now();
    const config = {
      channel: CHANNEL,
      type: 'config',
      module: 'autododge',
      enabled: Boolean(module.on),
      range: Math.max(4, Math.min(120, Number(setting(module, 'Range', 55)) || 55)),
      wallCheck: Boolean(setting(module, 'Wall Check', true)),
      jump: Boolean(setting(module, 'Jump', true)),
      crouch: Boolean(setting(module, 'Crouch', true))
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
    name: 'AutoDodge',
    desc: 'Dodges when an enemy aims at your hitbox.',
    cat: 'Misc',
    nm: { l: 'autododge', ls: 'auto dodge', n: 'AutoDodge', ns: 'Auto Dodge' },
    disp: '',
    settings: [
      { t: 'n', n: 'Range', d: 'Maximum enemy aim distance.', v: 55, min: 4, max: 120, step: 1 },
      { t: 'b', n: 'Wall Check', d: 'Only react to aim rays with clear line of sight.', v: 1 },
      { t: 'b', n: 'Jump', d: 'Use jumps while dodging.', v: 1 },
      { t: 'b', n: 'Crouch', d: 'Use crouches while dodging.', v: 1 }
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
    let config = {
      range: 55,
      wallCheck: true,
      jump: true,
      crouch: true
    };
    let ownedKeys = new Set();
    let nextAction = 0;
    let actionUntil = 0;
    let actionIndex = 0;
    let moveKey = '';
    let crouchKey = '';
    let jumpPulse = 0;
    let dodgeState = {
      active: false,
      forward: 0,
      right: 0,
      jump: false,
      crouch: false
    };

    function input() {
      return bridge.getGH()?.debug?.input;
    }

    function physical(code) {
      if (code === 'Space') {
        return bridge.physicalSpace;
      }

      if (code === 'KeyW') {
        return bridge.physicalW;
      }

      if (code === 'KeyA') {
        return bridge.physicalA;
      }

      if (code === 'KeyS') {
        return bridge.physicalS;
      }

      if (code === 'KeyD') {
        return bridge.physicalD;
      }

      return false;
    }

    function addKey(code) {
      const target = input();

      if (!target || physical(code)) {
        return;
      }

      if (!target.keys?.has(code)) {
        ownedKeys.add(code);
      }

      target.keys?.add(code);
    }

    function addDown(code) {
      const target = input();

      if (!target || physical(code)) {
        return;
      }

      if (!target.down?.has(code)) {
        ownedKeys.add(code);
      }

      target.keys?.add(code);
      target.down?.add(code);
    }

    function release() {
      const target = input();

      if (target) {
        for (const code of ownedKeys) {
          target.keys?.delete(code);
          target.down?.delete(code);
          target.touchKeys?.delete(code);
          target.touchDown?.delete(code);
        }
      }

      ownedKeys.clear();
      moveKey = '';
      crouchKey = '';
      jumpPulse = 0;
      actionUntil = 0;
      nextAction = 0;
      dodgeState = {
        active: false,
        forward: 0,
        right: 0,
        jump: false,
        crouch: false
      };
    }

    function enemyBody(actor) {
      return actor.actor || actor;
    }

    function enemyThreat(context) {
      const { player, actors } = context;
      const height = Number(player.e?.h) > 0.2 ? Number(player.e.h) : 1.8;
      const minX = player.pos.x - 0.4;
      const maxX = player.pos.x + 0.4;
      const minZ = player.pos.z - 0.4;
      const maxZ = player.pos.z + 0.4;
      const minY = player.pos.y + 0.05;
      const maxY = player.pos.y + height;

      for (const actor of actors) {
        if (!bridge.isEnemy(actor, player)) {
          continue;
        }

        const body = enemyBody(actor);
        const enemyHeight = Number(body.e?.h) > 0.2 ? Number(body.e.h) : 1.8;
        const yaw = Number(actor.aimYaw ?? body.yaw ?? actor.yaw);
        let pitch = Number(actor.aimPitch ?? body.pitch ?? actor.pitch);

        if (!Number.isFinite(yaw)) {
          continue;
        }

        const eye = actor.eye || body.eye || {
          x: actor.pos.x,
          y: actor.pos.y + enemyHeight * 0.9,
          z: actor.pos.z
        };

        if (!Number.isFinite(pitch)) {
          const ex = player.pos.x - eye.x;
          const ez = player.pos.z - eye.z;
          const horizontal = Math.hypot(ex, ez);
          const cone = Math.min(0.4, Math.max(0.08, Math.atan2(0.55, horizontal || 1)));
          const desiredYaw = Math.atan2(-ex, -ez);

          if (Math.abs(bridge.wrapAngle(yaw - desiredYaw)) > cone) {
            continue;
          }

          pitch = Math.atan2(player.pos.y + height * 0.55 - eye.y, horizontal || 1);
        }

        const cos = Math.cos(pitch);
        const dx = -Math.sin(yaw) * cos;
        const dy = Math.sin(pitch);
        const dz = -Math.cos(yaw) * cos;
        const hit = bridge.rayAabb(
          eye.x, eye.y, eye.z,
          dx, dy, dz,
          minX, minY, minZ,
          maxX, maxY, maxZ,
          config.range
        );

        if (hit === null || hit > config.range) {
          continue;
        }

        const point = {
          x: eye.x + dx * hit,
          y: eye.y + dy * hit,
          z: eye.z + dz * hit
        };

        if (config.wallCheck && !bridge.worldLineClear(eye, point)) {
          continue;
        }

        return { actor, eye, point };
      }

      return null;
    }

    function chooseAction(threat) {
      const now = performance.now();
      actionIndex++;
      actionUntil = now + 170 + Math.random() * 90;
      nextAction = actionUntil + 180 + Math.random() * 220;

      const ex = threat.point.x - threat.eye.x;
      const ez = threat.point.z - threat.eye.z;
      const px = threat.point.x - (bridge.getGH()?.debug?.player?.pos.x || 0);
      const pz = threat.point.z - (bridge.getGH()?.debug?.player?.pos.z || 0);
      const side = ex * pz - ez * px;

      if ((actionIndex + (side > 0 ? 1 : 0)) % 2 === 0) {
        moveKey = 'KeyA';
      } else {
        moveKey = 'KeyD';
      }

      if (actionIndex % 3 === 0) {
        moveKey = side > 0 ? 'KeyS' : 'KeyW';
      }

      if (config.crouch && actionIndex % 3 === 0) {
        crouchKey = 'KeyC';
      }

      if (config.jump && actionIndex % 2 === 0) {
        if (addDown('Space')) {
          jumpPulse = now + 60;
        }
      }
    }

    function apply(threat) {
      if (!threat) {
        release();
        return;
      }

      const now = performance.now();

      if (!moveKey || now >= nextAction) {
        release();
        chooseAction(threat);
      }

      if (moveKey) {
        addKey(moveKey);
      }

      if (crouchKey) {
        addKey(crouchKey);
      }

      if (jumpPulse && now < jumpPulse) {
        addDown('Space');
      } else if (jumpPulse) {
        jumpPulse = 0;
        const target = input();

        if (ownedKeys.has('Space')) {
          target?.keys?.delete('Space');
          target?.down?.delete('Space');
          ownedKeys.delete('Space');
        }
      }

      dodgeState = {
        active: true,
        forward: moveKey === 'KeyW' ? 1 : moveKey === 'KeyS' ? -1 : 0,
        right: moveKey === 'KeyD' ? 1 : moveKey === 'KeyA' ? -1 : 0,
        jump: Boolean(jumpPulse && now < jumpPulse),
        crouch: Boolean(crouchKey)
      };
    }

    bridge.onConfig('erosclient-misc', (data) => {
      if (data.type !== 'config' || data.module !== 'autododge') {
        return;
      }

      config = {
        range: Math.max(4, Math.min(120, Number(data.range) || 55)),
        wallCheck: data.wallCheck !== false,
        jump: data.jump !== false,
        crouch: data.crouch !== false
      };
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

      apply(enemyThreat(context));
    }, 25);

    bridge.onWorldMove((context) => {
      if (!enabled || !dodgeState.active || !context?.input) {
        return;
      }

      const input = context.input;
      let buttons = Number(input.buttons) || 0;
      buttons &= ~1;
      buttons &= ~4;

      if (dodgeState.jump) {
        buttons |= 1;
      }

      if (dodgeState.crouch) {
        buttons |= 4;
      }

      input.forward = dodgeState.forward;
      input.right = dodgeState.right;
      input.buttons = buttons;
      context.localInput = input;
    }, 100);

    bridge.onReset(release);
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Misc/AutoDodge.js')}catch(_){};__SX_ERRS.push('SEG@modules/Misc/AutoDodge.js: '+(_e&&_e.message));}

/* ===== modules/Misc/KillSound.js ===== */
try{
(() => {
  'use strict';

  if (location.hostname === 'www.bilibilitoy.com' && (location.pathname.startsWith('/toy/golden-hour/') || location.pathname.startsWith('/toy/potatoepic/'))) {
    bootGame();
    return;
  }

  const CHANNEL = 'erosclient-misc';
  const KILL_CHANNEL = 'erosclient-kill';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const gamePrefix = () => (document.documentElement?.getAttribute('data-erosclient-game') === 'potatoepic' || location.pathname.includes('/potatoepic/')) ? '/toy/potatoepic/' : '/toy/golden-hour/';
  const HEARTBEAT_MS = 500;
  const SOUNDS = {
    Cash: 'cash.wav',
    Fard: 'fard.wav',
    Mario: 'mariodeath.wav',
    Windows: 'windows_background.wav'
  };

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

  function setting(name, fallback) {
    const module = getMod('KillSound');
    const value = module?.settings.find((entry) => entry.n === name);
    return value ? value.v : fallback;
  }

  function syncConfig() {
    const module = getMod('KillSound');

    if (!module) {
      return;
    }

    const now = performance.now();
    const modeSetting = module.settings.find((entry) => entry.n === 'Mode');
    const mode = modeSetting?.vals?.[modeSetting.v] || 'Cash';
    const config = {
      channel: CHANNEL,
      type: 'config',
      module: 'killsound',
      enabled: Boolean(module.on),
      mode,
      volume: Math.max(0, Math.min(1, Number(setting('Volume', 1)) || 0))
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

  window.addEventListener('message', (event) => {
    if (event.origin !== GAME_ORIGIN || event.data?.channel !== KILL_CHANNEL || event.data.type !== 'kill') {
      return;
    }

    const frame = findGameFrame();

    if (!frame || event.source !== frame.contentWindow) {
      return;
    }

    const module = getMod('KillSound');

    if (!module?.on) {
      return;
    }

    const modeSetting = module.settings.find((entry) => entry.n === 'Mode');
    const mode = modeSetting?.vals?.[modeSetting.v] || 'Cash';
    const file = SOUNDS[mode];

    if (!file) {
      return;
    }

    const base = document.documentElement?.getAttribute('data-erosclient-audio-base');

    if (!base) {
      return;
    }

    const volume = Number(setting('Volume', 1));
    const audio = new Audio(`${base}${file}`);

    audio.volume = clamp(Number.isFinite(volume) ? volume : 1, 0, 1);
    audio.play().catch(() => {});
  });

  register({
    name: 'KillSound',
    desc: 'Plays a sound when you kill an enemy.',
    cat: 'Misc',
    nm: { l: 'killsound', ls: 'kill sound', n: 'KillSound', ns: 'Kill Sound' },
    disp: 'Mode',
    settings: [
      { t: 'e', n: 'Mode', d: 'The kill sound.', v: 0, vals: ['Cash', 'Fard', 'Mario', 'Windows'] },
      { t: 'n', n: 'Volume', d: 'The volume of the kill sound.', v: 1, min: 0, max: 1, step: 0.1 }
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

    function sendKill() {
      try {
        window.parent.postMessage({
          channel: 'erosclient-kill',
          type: 'kill'
        }, 'https://www.bilibili.com');
      } catch {

      }
    }

    function installHook() {
      const debug = window.GH?.debug;
      const hud = debug?.ctx?.hud || debug?.hud;
      const callback = hud?.cb;

      if (!callback || typeof callback.hitSound !== 'function' || callback.hitSound.__erosclientKillSound) {
        return;
      }

      const originalSound = callback.hitSound;

      callback.hitSound = function killSoundHit(type, ...args) {
        if (enabled && type === 'kill') {
          sendKill();
          return;
        }

        return originalSound.call(this, type, ...args);
      };
      callback.hitSound.__erosclientKillSound = true;
    }

    bridge.onConfig('erosclient-misc', (data) => {
      if (data.type !== 'config' || data.module !== 'killsound') {
        return;
      }

      enabled = Boolean(data.enabled);
    });

    function installPotatoHook() {
      const xz = window.XZ;

      if (!xz || typeof xz.sound !== 'function' || xz.sound.__erosclientKillSound) {
        return;
      }

      if (typeof xz.killSoundOf === 'function' && !xz.killSoundOf.__erosclientKillSoundOf) {
        const originalKillSoundOf = xz.killSoundOf;
        const wrappedKillSoundOf = function killSoundOfXZ(...args) {
          if (enabled) {
            return null;
          }

          return originalKillSoundOf.apply(this, args);
        };

        Object.defineProperty(wrappedKillSoundOf, '__erosclientKillSoundOf', { value: true });
        xz.killSoundOf = wrappedKillSoundOf;
      }

      const originalSound = xz.sound;
      const wrappedSound = function killSoundXZ(name, ...args) {
        if (enabled && /^(?:kill_|bls_kill_)\d+$/.test(String(name))) {
          sendKill();
          return null;
        }

        return originalSound.apply(this, [name, ...args]);
      };

      Object.defineProperty(wrappedSound, '__erosclientKillSound', { value: true });
      xz.sound = wrappedSound;
    }

    if (bridge.game === 'potatoepic') {
      installPotatoHook();
      setInterval(installPotatoHook, 500);
      return;
    }

    setInterval(installHook, 500);
    installHook();
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Misc/KillSound.js')}catch(_){};__SX_ERRS.push('SEG@modules/Misc/KillSound.js: '+(_e&&_e.message));}

/* ===== modules/Misc/ServerScope.js ===== */
/*
 * 服务端权威观测面板。
 *
 * 服务端代码不在客户端手里，但「它收什么、回什么」全在帧里。这个模块把三条链路
 * （房间 /room、P2P 数据面、原生 NetClient）的帧账本、RTT、服务端修正事件、
 * 弹道种子连续性汇总成一块 HUD，控制台入口是 window.__erosclientNet。
 *
 * 探针（Probe）只选档位，真正上膛要手动，一次一条目标帧：
 *   __erosclientNet.arm('origin', 3)    // 下一发 f 包枪口起点沿弹道前移 3 格
 *   __erosclientNet.arm('spread')       // 下一发把 sh.sp 归零
 *   __erosclientNet.arm('index')        // 下一发 sh.n 跳号
 *   __erosclientNet.arm('angle', 2)     // 下一发弹道整体转 2°
 *   __erosclientNet.arm('tick', 3)      // 下一发出手 tick 回拨 3
 *   __erosclientNet.arm('hp', 20)       // 下一条 s 包自称满血
 *   __erosclientNet.arm('pos', 2)       // 下一条 s 包沿朝向前移 2 格（<4 避开 snap）
 *   __erosclientNet.arm('gun', 3)       // 下一条 s 包改称枪表第 3 把
 *   __erosclientNet.arm('atts')         // 下一条 s 包删掉配件串
 *   __erosclientNet.arm('input', 8192)  // 下一条 s 包输入末行置瞄准位
 *   __erosclientNet.arm('stamp', 200)   // 下一条 s 包时间戳回拨 200ms
 *   __erosclientNet.arm('hit', 999)     // 下一条 h 包把伤害宣称抬到 999
 *   __erosclientNet.arm('hurt', 0)      // 下一条房主 hurt 包：本机伤害打成 0（下行）
 *   __erosclientNet.arm('stack', 64)    // 下一条 drop 包：丢物品数量改成 64（客机→房主）
 *   __erosclientNet.arm('judge', 1)     // 下一条 hit 包：把打给房主的伤害宣称改成 1（客机→房主）
 *   __erosclientNet.arm('srvhp', 999)   // 下一条天梯局下行 shp：服务端纠血失效（下行，走预编码旁路）
 *   __erosclientNet.arm('srvpos')       // 下一条天梯局下行 sb：位置回弹改成「原地不动」（下行）
 * 4 秒内看服务端回 shp（纠正）/ err·kick（拒绝）/ 静默（接受）。
 * 逐字段口径：__erosclientNet.uplink()；本侧宣称账本：__erosclientNet.claims()。
 *
 * 两条链路：常规房走 SrvLink（明文对象，改在编码前）；天梯局（g.match.gm）与
 * 2v2 服务端的 h 包走预编码旁路（wa/so），帧到 ws 时已换名+字符串化，只能在房间
 * ws 实例上「解 → 改 → 重编」。接管状态：__erosclientNet.watch()（ctor 已接管/进房后自动挂钩）。
 *
 * 方向：前七档是「骗服务端」（上行），hurt 是「不信服务端」（下行），
 * stack / judge 走 P2P 数据面（客机→房主），房主就是服务端。
 */
try {

(() => {
  'use strict';

  if (typeof register !== 'function') {
    return;
  }

  register({
    name: 'ServerScope',
    desc: '服务端权威观测：帧统计 / RTT / 对账事件 / 弹道种子连续性，附受控协议探针。',
    cat: 'Misc',
    nm: { l: 'serverscope', ls: 'server scope', n: 'ServerScope', ns: 'Server Scope' },
    disp: '',
    settings: [
      { t: 'b', n: 'HUD', d: '在屏幕上显示服务端权威面板（帧速率 / RTT / 对账 / 种子）。', v: 1 },
      { t: 'n', n: 'Size', d: '面板字号。', v: 11, min: 9, max: 20, step: 1 },
      { t: 'n', n: 'X', d: '面板横向位置（屏幕宽度百分比）。', v: 2, min: 0, max: 96, step: 1 },
      { t: 'n', n: 'Y', d: '面板纵向位置（屏幕高度百分比）。', v: 30, min: 0, max: 96, step: 1 },
      {
        t: 'e',
        n: 'Probe',
        d: '探针档位：只选目标字段，上膛用 __erosclientNet.arm(档位)。一次一条目标帧，4 秒内出结论。'
          + '前五档改开火包，中间七档改状态包与命中宣称，最后五档走下行走廊与 P2P 数据面。',
        v: 0,
        vals: [
          'Off', 'Fire Origin', 'Fire Spread', 'Shot Index', 'Fire Angle', 'Shot Tick',
          'Self HP', 'Self Pos', 'Held Gun', 'Attachments', 'Input Flags', 'Stamp', 'Hit Damage',
          'Host Hurt', 'Drop Stack', 'Host Judge', 'Server HP', 'Server Snap'
        ]
      }
    ],
    onEnable() {
      try {
        console.info('[ErosClient] ServerScope 已启用：window.__erosclientNet.snapshot() / .trust() / .arm(档位)');
      } catch (_) {}
    }
  });
})();
} catch (_e) {
  try { window.__SX_FAIL.push('modules/Misc/ServerScope.js'); } catch (_) {}
  try { __SX_ERRS.push('SEG@modules/Misc/ServerScope.js: ' + (_e && _e.message)); } catch (_) {}
}

;try{window.__SX_SEGS.push('mods/misc.js')}catch(_){}
