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
    defaultOn: false,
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

      /* v128188 同步：450 万次游玩礼包（星海鲸歌 / 极光披风 / 云鲸）、
       * 搜打撤图鉴奖励（宝箱 / 金币宝箱披风）、圣诞签到（霜华披风 / 圣诞帽 / 雪狐）。
       * 正常由 Cosmetics.LIST / Capes.list 动态带入；这里做显式兜底，
       * 避免活动数据尚未加载或旧 rules 缓存导致新外观不可见。 */
      for (const id of [
        'cape:whalesong', 'cape:auroranight', 'pet:cloudwhale',
        'pet:chest', 'cape:coinchest',
        'cape:frost', 'hat:frostxmas', 'pet:snowfox',
        'thanks450'
      ]) {
        owned.add(id);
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
        defaultOn: false,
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
            }, window.parent === window ? '*' : PARENT_ORIGIN);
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
              }, window.parent === window ? '*' : PARENT_ORIGIN);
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
          { t: 'b', n: 'Guard Account Store', k: 'guard', d: '守护 mcjs-account：抵御 401 清空与服务端 account 覆盖', v: 1 },
          { t: 'b', n: 'Cloak Account Sync', k: 'cloak', d: '网络层伪造 /me /update /gift 同步响应，阻止服务端把内存伪装冲掉（不碰真登录签发）', v: 1 },
          { t: 'b', n: 'Reload To Apply', k: 'reload', d: '启用时重载游戏帧，让 Account.load() 立即读取伪装登录态', v: 0 },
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

;window.__SXSEG='mods/plus.js';

/* 本文件由以下单元合并而成（构建顺序即下列顺序，与 1.9.28 前的分段构建完全一致）：
 *   - modules/Misc/AutoReport.js
 *   - modules/Plus/PlusPack.js
 *
 * 合并只为减少文件数；各单元仍是独立 IIFE，互不共享变量作用域。
 */

/* ===== modules/Misc/AutoReport.js ===== */
try{

/*
 * AutoReport —— 自动举报对面玩家
 *
 * 依据 v58044 源码：房间举报接口是 RoomService.api("/api/rooms/{code}/report")，
 * 参数 { key, from, target, reason, text }，reason 取值 cheat / abuse / grief / other。
 * 只有 P2P 房间模式（game.net.room）才有这个入口，天梯排位没有对应接口。
 *
 * 这里只声明界面，执行在 extension/erosclient-game.js 的 stepAutoReport。
 */
(() => {
  'use strict';

  register({
    name: 'AutoReport',
    desc: 'Reports players in the current room',
    cat: 'Misc',
    nm: { l: 'autoreport', ls: 'autoreport', n: 'AutoReport', ns: 'AutoReport' },
    disp: '',
    settings: [
      { t: 's', n: 'Interval Sec', k: 'interval', d: '两次举报之间的间隔', v: 15, min: 5, max: 120, step: 1 },
      { t: 's', n: 'Max Reports', k: 'maxReports', d: '单局最多举报几个', v: 5, min: 1, max: 20, step: 1 },
      { t: 'e', n: 'Reason', k: 'reason', d: '举报原因', v: 0, vals: ['Cheat', 'Other'] },
      { t: 'b', n: 'Include Note', k: 'note', d: '附带一句说明', v: 1 }
    ]
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Misc/AutoReport.js')}catch(_){};__SX_ERRS.push('SEG@modules/Misc/AutoReport.js: '+(_e&&_e.message));}

/* ===== modules/Plus/PlusPack.js ===== */
try{

/*
 * ErosClient Plus —— 客户端功能扩展包（UI 侧声明）
 *
 * 走独立通道 erosclient-plus，与既有 erosclient-combat / erosclient-config / erosclient-esp
 * 完全隔离：本包只负责把开关与设置下发到游戏 iframe，实际执行在
 * extension/erosclient-plus.js 里按 step 挂载。
 *
 * 设置项格式与 register()/settings-plus.js 严格一致：
 *   { t:'b'|'s'|'e', n:显示名, k:配置键, d:说明, v:默认, min,max,step, vals }
 * 配置键 k 必须与 erosclient-plus.js 里 num(id,'键',默认) 的键逐字相同。
 */
(() => {
  'use strict';

  const K = window.ErosClientKit;

  if (!K || typeof K.define !== 'function') {
    return;
  }

  if (window.__erosclientPlusPack) {
    return;
  }

  window.__erosclientPlusPack = '1.5';

  const CH = 'erosclient-plus';

  // ---------------------------------------------------------------------------
  // Combat
  // ---------------------------------------------------------------------------

  K.define({
    channel: CH,
    category: 'Combat',
    modules: [
      {
        id: 'autototem',
        name: 'AutoTotem',
        desc: '血量低于阈值自动把不死图腾换到副手或主手',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Trigger HP', k: 'health', v: 10, min: 1, max: 20, step: 1 },
          { t: 'b', n: 'Offhand', k: 'slot', v: true, d: '开=副手，关=主手' }
        ]
      },
      {
        id: 'autogapple',
        name: 'AutoGapple',
        desc: '低血自动切出面金苹果并进食',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Trigger HP', k: 'health', v: 14, min: 1, max: 20, step: 1 }
        ]
      },
      {
        id: 'autopeal',
        name: 'AutoPearl',
        desc: '低血自动甩末影珍珠脱离',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Trigger HP', k: 'health', v: 8, min: 1, max: 20, step: 1 }
        ]
      },
      // ReachExtend / StepUp 已合并进各自的同名模块（Combat/Extension.js 的 Reach、
      // js/modules-extra.js 的 StepUp）：id 相同会让面板出现两个入口，
      // 且旧版两边共用一套配置键，开一个等于同时开两个。
      {
        id: 'critaura',
        name: 'CritAura',
        desc: '落地即起跳，保持每次挥击都吃跳跃暴击',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Jump Velocity', k: 'jump', v: 0.42, min: 0.2, max: 0.6, step: 0.02 }
        ]
      },
      {
        id: 'noattackcooldown',
        name: 'NoAttackCooldown',
        desc: '攻击冷却压到指定下限，抬高每秒挥击上限',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Cooldown Floor', k: 'floor', v: 0, min: 0, max: 10, step: 1 }
        ]
      },
      {
        id: 'autosword',
        name: 'AutoSword',
        desc: '自动切到背包里伤害最高的武器',
        defaultOn: false,
        settings: [
          { t: 'b', n: 'Always Best', k: 'all', v: true, d: '开=总是拿最强，关=仅比当前更强时换' }
        ]
      },
      {
        id: 'breakboost',
        name: 'BreakBoost',
        desc: '挖掘速度倍率，一次判定挖掉多倍进度',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Multiplier', k: 'speed', v: 3, min: 1, max: 20, step: 1 }
        ]
      }
    ]
  });

  // ---------------------------------------------------------------------------
  // Movement
  // ---------------------------------------------------------------------------

  K.define({
    channel: CH,
    category: 'Movement',
    modules: [
      {
        id: 'safewalk',
        name: 'SafeWalk',
        desc: '走到方块边缘自动刹停，不会踩空',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Probe Distance', k: 'probe', v: 0.45, min: 0.2, max: 1.2, step: 0.05 }
        ]
      },
      {
        id: 'fastfall',
        name: 'FastFall',
        desc: '下落过程持续加速，快速落地',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Accel', k: 'accel', v: 0.08, min: 0.01, max: 0.4, step: 0.01 }
        ]
      },
      {
        id: 'autojump',
        name: 'AutoJump',
        desc: '正前方有障碍自动起跳翻越',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Jump Velocity', k: 'height', v: 0.42, min: 0.2, max: 0.6, step: 0.02 }
        ]
      },
      {
        id: 'sprintjump',
        name: 'SprintJump',
        desc: '起跳时强制保持疾跑，保留加速加成',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Jump Velocity', k: 'height', v: 0.42, min: 0.2, max: 0.6, step: 0.02 }
        ]
      },
      {
        id: 'antivoid',
        name: 'AntiVoid',
        desc: '掉到设定高度以下自动上拉，防止掉出世界',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Trigger Y', k: 'y', v: -60, min: -128, max: 64, step: 1 },
          { t: 's', n: 'Lift', k: 'lift', v: 1.4, min: 0.4, max: 3, step: 0.1 }
        ]
      }
    ]
  });

  // ---------------------------------------------------------------------------
  // Player
  // ---------------------------------------------------------------------------

  K.define({
    channel: CH,
    category: 'Player',
    modules: [
      {
        id: 'autoeat',
        name: 'AutoEat',
        desc: '饥饿值低于阈值自动切出食物进食',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Trigger Food', k: 'food', v: 14, min: 1, max: 20, step: 1 }
        ]
      },
      {
        id: 'autorespawn',
        name: 'AutoRespawn',
        desc: '死亡后自动重生，不用点确认',
        defaultOn: false,
        settings: []
      },
      {
        id: 'nohunger',
        name: 'NoHunger',
        desc: '冻结饥饿、饱和与消耗值',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Lock Food', k: 'food', v: 20, min: 0, max: 20, step: 1 },
          { t: 's', n: 'Lock Saturation', k: 'saturation', v: 20, min: 0, max: 20, step: 1 }
        ]
      },
      {
        id: 'armorswap',
        name: 'ArmorSwap',
        desc: '自动把护甲值最高的四件装备到身上',
        defaultOn: false,
        settings: []
      },
      {
        id: 'autotool',
        name: 'AutoTool',
        desc: '挖掘时自动换到对应材质最高等级的工具',
        defaultOn: false,
        settings: []
      },
      {
        id: 'fastplace',
        name: 'FastPlace',
        desc: '放置与使用冷却归零，连续摆放不卡手',
        defaultOn: false,
        settings: [
          { t: 'b', n: 'Clear Use Cooldown', k: 'use', v: true }
        ]
      }
    ]
  });

  // ---------------------------------------------------------------------------
  // Misc
  // ---------------------------------------------------------------------------

  K.define({
    channel: CH,
    category: 'Misc',
    modules: [
      /* Nuker / Scaffold 已合并到 Plus/DeepPack.js（真实实现在 extension/erosclient-deep.js：
         breakBlock / placeAt + ACF 闸门 + 单机限定）。这里不再重复声明，
         否则同 id 会有两套设置项互相覆盖。 */
      {
        id: 'autofish',
        name: 'AutoFish',
        desc: '手持鱼竿自动循环收放杆',
        defaultOn: false,
        settings: []
      },
      {
        id: 'autolight',
        name: 'AutoLight',
        desc: '周围过暗自动插火把',
        defaultOn: false,
        settings: []
      },
      {
        id: 'portaltracker',
        name: 'PortalTracker',
        desc: '记录走过的传送门坐标并显示在 HUD',
        defaultOn: false,
        settings: []
      }
    ]
  });

  // ---------------------------------------------------------------------------
  // Visual（文本 HUD 类，画在游戏 iframe 内的 #erosclient-plus-hud）
  // ---------------------------------------------------------------------------

  K.define({
    channel: CH,
    category: 'Visual',
    modules: [
      {
        id: 'infohud',
        name: 'InfoHud',
        desc: '显示坐标、维度、帧率与血量',
        defaultOn: false,
        settings: []
      },
      {
        id: 'crosshairinfo',
        name: 'CrosshairInfo',
        desc: '显示准星指向的方块或实体',
        defaultOn: false,
        settings: []
      },
      {
        id: 'mobalert',
        name: 'MobAlert',
        desc: '列出附近敌对生物与距离',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Range', k: 'range', v: 18, min: 4, max: 48, step: 1 }
        ]
      },
      {
        id: 'raidalert',
        name: 'RaidAlert',
        desc: '袭击进行中时在 HUD 提示',
        defaultOn: false,
        settings: []
      },
      {
        id: 'dragonstatus',
        name: 'DragonStatus',
        desc: '显示末影龙剩余血量与存活状态',
        defaultOn: false,
        settings: []
      },
      {
        id: 'spawneresp',
        name: 'SpawnerESP',
        desc: '列出附近刷怪笼坐标与距离',
        defaultOn: false,
        settings: [
          { t: 's', n: 'Range', k: 'range', v: 32, min: 8, max: 64, step: 4 }
        ]
      }
    ]
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Plus/PlusPack.js')}catch(_){};__SX_ERRS.push('SEG@modules/Plus/PlusPack.js: '+(_e&&_e.message));}

;try{window.__SX_SEGS.push('mods/plus.js')}catch(_){}

;window.__SXSEG='modules/Plus/DeepPack.js';

/**
 * ErosClient 1.0.0 · 深水包（DeepPack）
 *
 * 这些模块的共同点：都需要读游戏内部对象（shader/商店/世界方块/背包/签到接口），
 * 光靠 HUD 层拿不到数据，所以游戏侧实现在 extension/erosclient-deep.js，
 * 这里只负责把开关与设置挂进面板。
 *
 * 键名约定：游戏侧一律 num('<id>', '<k>') / flag('<id>', '<k>') 读取，
 * 与下面的 k 逐字对应；id 由 name 小写去符号得到（core.js 的 norm）。
 */
(() => {
  'use strict';

  const REG = (typeof register === 'function')
    ? register
    : (typeof window !== 'undefined' && typeof window.register === 'function' ? window.register : null);

  if (!REG) {
    return;
  }

  const B = (n, k, d, v) => ({ t: 'b', n, k, d, v: v ? 1 : 0 });
  const N = (n, k, v, min, max, step, d) => ({ t: 's', n, k, d, v, min, max, step });
  const E = (n, k, vals, v, d) => ({ t: 'e', n, k, d, v: v || 0, vals });

  /* ── 商店 ───────────────────────────────────────────────────────────── */
  REG({
    name: 'AutoTrade',
    desc: '【方块模式】打开村民交易界面时自动兑换：按筛选条件挑报价、验得起才动手，完成后自动收手。',
    cat: 'Misc',
    settings: [
      E('Filter', 'filter', ['Any', 'Emeralds', 'Gear', 'Food'], 0, 'Any 有货就换 / Emeralds 只换绿宝石 / Gear 只换装备 / Food 只换食物'),
      N('Max Trades', 'max', 20, 1, 200, 1, '本次界面最多成交几笔'),
      N('Interval', 'interval', 260, 60, 2000, 20, '两笔之间的间隔（毫秒），太快会和服务端记账抢跑'),
      N('Min Uses', 'minUses', 1, 0, 12, 1, '报价剩余次数低于该值就跳过'),
      B('Affordable Only', 'afford', '先核对背包材料够不够，不够不挪动物品', 1),
      B('Dry Run', 'dry', '只把将要成交的报价打到面板，不真的换', 0),
      B('Close When Done', 'close', '没有可换的报价时自动关闭界面', 0)
    ]
  });

  /* ── 签到 ───────────────────────────────────────────────────────────── */
  REG({
    name: 'AutoCheckin',
    desc: '【方块模式】登录状态下自动领取每日签到奖励（走官方 /api/account/checkin/claim，不伪造）。',
    cat: 'Misc',
    settings: [
      B('Auto Claim', 'claim', '到点自动领', 1),
      N('Interval', 'interval', 6, 1, 24, 1, '两次尝试之间的小时数'),
      B('Notify', 'notify', '领取结果写到聊天栏', 1),
      N('Retry', 'retry', 30, 5, 120, 5, '失败后的重试间隔（分钟）')
    ]
  });

  /* ── 生物 ───────────────────────────────────────────────────────────── */
  REG({
    name: 'MobAura',
    desc: '【方块模式】自动攻击范围内的怪物（PvE 专用，和玩家 Aura 分开算，可各自开关）。',
    cat: 'Combat',
    settings: [
      N('Range', 'range', 4.5, 1, 24, 0.5, '索敌距离'),
      N('CPS', 'cps', 6, 1, 20, 1, '每秒出手次数'),
      N('Max Targets', 'maxTargets', 1, 1, 8, 1, '每轮命中的怪物数'),
      N('Damage', 'damage', 3, 1, 20, 0.5, '每次结算的伤害（生物伤害在客户端算）'),
      B('Hostile Only', 'hostile', '只打敌对生物，放过动物与村民', 1),
      B('Rotate', 'rotate', '出手时把视角转过去（看起来更自然）', 1),
      B('Through Walls', 'walls', '隔墙也打', 0),
      N('Max HP', 'maxHp', 0, 0, 200, 5, '只打血量不高于该值的怪（0=不限）')
    ]
  });

  /* ── 矿脉 ───────────────────────────────────────────────────────────── */
  REG({
    name: 'OreScanner',
    desc: '【方块模式】分帧扫描周围的矿石方块，在屏幕上标出位置与距离（不修改世界，纯显示）。',
    cat: 'Visual',
    settings: [
      N('Radius', 'radius', 14, 4, 48, 1, '水平扫描半径（格）'),
      N('Depth', 'depth', 16, 1, 64, 1, '上下扫描范围（格）'),
      E('Ores', 'ores', ['Valuable', 'All Ores', 'Diamond Only'], 0, 'Valuable=钻石/绿宝石/金/铁等值钱矿'),
      E('Style', 'style', ['Label', 'Box', 'Dot'], 0, '标记样式'),
      N('Budget', 'budget', 3000, 500, 12000, 500, '每帧最多扫描多少方块，越小越不卡'),
      N('Max Labels', 'max', 40, 4, 200, 4, '同屏最多画几个标记'),
      B('Distance', 'dist', '标记上带距离', 1),
      N('Scale', 'scale', 1, 0.6, 3, 0.1, '文字倍率')
    ]
  });

  /* ── 手持信息 ───────────────────────────────────────────────────────── */
  REG({
    name: 'ItemInfo',
    desc: '【方块模式】常驻显示手持物品详情：中文名、数量、耐久条、附魔列表，以及四件护甲耐久。',
    cat: 'Visual',
    settings: [
      E('Anchor', 'anchor', ['Top Left', 'Top Right', 'Bottom Left', 'Bottom Right'], 0, '面板停靠的屏幕角'),
      N('X', 'x', 14, 0, 2000, 2, '距离边缘的横向偏移'),
      N('Y', 'y', 74, 0, 2000, 2, '距离边缘的纵向偏移'),
      N('Scale', 'scale', 1, 0.6, 2.4, 0.1, '整体缩放'),
      B('Durability', 'dura', '显示耐久条与数值', 1),
      B('Enchants', 'ench', '列出附魔与等级', 1),
      B('Armor', 'armor', '底部显示四件护甲耐久', 1),
      B('Background', 'bg', '半透明底板', 1)
    ]
  });

  /* ── 死亡点 ─────────────────────────────────────────────────────────── */
  REG({
    name: 'DeathMarker',
    desc: '【方块模式】记录上次死亡坐标，屏幕边缘指方向 + 实时距离，走近自动清除。',
    cat: 'Misc',
    settings: [
      N('Clear Range', 'clear', 6, 1, 32, 1, '走到这个距离以内就认为已到达并清除标记'),
      B('Distance', 'dist', '显示剩余距离', 1),
      B('Arrow', 'arrow', '目标在视野外时屏幕边缘画箭头', 1),
      B('Chat', 'chat', '死亡时把坐标打到聊天栏', 1)
    ]
  });

  /* ── 箱子搬运 ───────────────────────────────────────────────────────── */
  REG({
    name: 'ChestStealer',
    desc: '【方块模式】打开箱子/末影箱/运输矿车等容器时，按间隔把容器侧的物品 shift-click 到背包（走游戏自己的 quickMove，联机不脱同步）。',
    cat: 'Misc',
    settings: [
      N('Interval', 'interval', 90, 30, 600, 10, '两格之间的间隔（毫秒）。太快会跟服务端抢跑'),
      N('Max Moves', 'max', 36, 1, 108, 1, '本次界面最多搬几格'),
      N('Min Count', 'minCount', 1, 1, 64, 1, '堆叠数量低于该值就不搬'),
      B('Include Output', 'output', '连熔炉/工作台的结果格一起取（takeOutput 路径）', 0),
      B('Close When Done', 'close', '容器搬空后自动关界面', 0),
      B('Notify', 'notify', '每搬一格在聊天栏报一次物品名', 0)
    ]
  });

  /* ── 自动整理 ───────────────────────────────────────────────────────── */
  REG({
    name: 'AutoSort',
    desc: '【方块模式】打开背包/箱子时自动调用游戏自带的整理逻辑（等价于点界面上那个「整理」按钮）。',
    cat: 'Misc',
    settings: [
      B('On Open', 'onOpen', '每次界面打开时整理一次', 1),
      N('Repeat', 'interval', 0, 0, 5000, 100, '界面开着时每隔多少毫秒再整理一次（0=不重复）'),
      B('Notify', 'notify', '整理后在聊天栏提示', 0)
    ]
  });

  /* ── 自动穿甲 ───────────────────────────────────────────────────────── */
  REG({
    name: 'AutoEquip',
    desc: '【方块模式】打开背包时自动补齐空护甲槽；单机/本地房间下还会把更差的护甲换成更强的（按护甲点数比）。',
    cat: 'Player',
    settings: [
      B('Fill Empty', 'fill', '空槽自动补上（shift-click 路径）', 1),
      B('Upgrade', 'upgrade', '已有护甲更差时换掉（仅单机，联机自动跳过）', 0),
      N('Interval', 'interval', 400, 100, 3000, 50, '两次检查之间的间隔（毫秒）'),
      B('Notify', 'notify', '换装结果写到聊天栏', 0)
    ]
  });

  /* ── 暴力挖掘 ───────────────────────────────────────────────────────── */
  REG({
    name: 'Nuker',
    desc: '【方块模式】按形状批量挖掉周围方块（单机/本地房间）。每刀都过 ACF 的挖掘闸门，不会把频率顶穿服务端阈值。',
    cat: 'Player',
    settings: [
      N('Radius', 'radius', 3, 1, 6, 1, '挖掘半径（格）'),
      N('Budget', 'budget', 6, 1, 32, 1, '每个逻辑帧最多挖几块，越小越不卡'),
      E('Shape', 'shape', ['Sphere', 'Cube', 'Layer'], 0, 'Sphere 球形 / Cube 立方 / Layer 只挖脚下一层'),
      B('Instant', 'instant', '跳过掉落与耐久消耗（清理用，等同创造模式手感）', 0),
      B('Ores Only', 'ores', '只挖矿石（含远古残骸）', 0),
      B('Allow Fluids', 'fluids', '连水/岩浆一起挖（默认跳过）', 0)
    ]
  });

  /* ── 自动垫脚 ───────────────────────────────────────────────────────── */
  REG({
    name: 'Scaffold',
    desc: '【方块模式】腾空时自动在脚下垫一块手持方块（单机/本地房间）。放置频率同样受 ACF 闸门约束。',
    cat: 'Player',
    settings: [
      N('Reach', 'reach', 3, 1, 6, 1, '向下最多找几格补块'),
      N('Delay', 'delay', 120, 40, 500, 10, '两次放置的最小间隔（毫秒）'),
      B('Only Falling', 'falling', '只在腾空/下落时补，站在地上不动', 1),
      B('Center', 'center', '优先补在玩家正下方（否则补在身体占位格）', 1)
    ]
  });
})();
