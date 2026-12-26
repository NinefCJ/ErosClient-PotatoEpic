;window.__SXSEG='modules/Misc/UnLock.js';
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
    desc: 'Unlocks gated weapons, gun skins and character cosmetics (hat/pet/prefix/cape/skin).',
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
    let origCosOwned = null;
    let origCosHas = null;
    let origCapeUnlocked = null;
    let origAccountTook = null;
    let origSendLook = null;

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
      /* 时装系统逆向：WardrobeScreen / PotatoWardrobe 读 Account.data.skin 的
       * skin/slim/cape/hat/pet/pre 六个字段；补齐默认键但不覆盖用户已选外观。 */
      acc.data.skin = Object.assign({
        skin: null, slim: false, cape: null, hat: null, pet: null, pre: null
      }, acc.data.skin && typeof acc.data.skin === 'object' ? acc.data.skin : {});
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

    /* 角色时装判权链逆向（cosmetics.js / capes.js / skins.js / account.js）：
     * Cosmetics.owned/has、Capes.unlocked 是衣橱 locked 标记的唯一来源；
     * Account.took 在 /api/account/me 响应后覆盖内存态，会把本地解锁冲掉；
     * NetClient.sendLook 广播的 look 由对端 onMessage 做格式/合法 id 校验。
     * 这里只改内存态判权与广播，不调用 Account.update，不污染服务端账号。 */
    function fashionCatalog() {
      const cos = typeof Cosmetics !== 'undefined' ? Cosmetics : null;
      const capes = typeof Capes !== 'undefined' ? Capes : null;
      const cosIds = cos && Array.isArray(cos.LIST)
        ? cos.LIST.map((x) => x && x.id).filter(Boolean) : [];
      const capeIds = capes && Array.isArray(capes.list)
        ? capes.list.map((x) => x && x.id).filter(Boolean) : [];
      return { ids: cosIds.concat(capeIds.map((id) => 'cape:' + id)), capeIds };
    }

    function installFashionPatches() {
      const cos = typeof Cosmetics !== 'undefined' ? Cosmetics : null;
      const capes = typeof Capes !== 'undefined' ? Capes : null;
      const acc = account();
      const Net = typeof NetClient !== 'undefined' ? NetClient : null;

      if (cos && typeof cos.owned === 'function' && !cos.owned.__erosclientFashionUnlock) {
        origCosOwned = cos.owned;
        const wrapped = function () {
          if (!enabled) return origCosOwned.apply(this, arguments);
          const base = origCosOwned.apply(this, arguments);
          return Array.from(new Set(fashionCatalog().ids.concat(Array.isArray(base) ? base : [])));
        };
        Object.defineProperty(wrapped, '__erosclientFashionUnlock', { value: true });
        cos.owned = wrapped;
      }

      if (cos && typeof cos.has === 'function' && !cos.has.__erosclientFashionUnlock) {
        origCosHas = cos.has;
        const wrapped = function (id) {
          if (!enabled) return origCosHas.apply(this, arguments);
          return fashionCatalog().ids.includes(id) || origCosHas.apply(this, arguments);
        };
        Object.defineProperty(wrapped, '__erosclientFashionUnlock', { value: true });
        cos.has = wrapped;
      }

      if (capes && typeof capes.unlocked === 'function' && !capes.unlocked.__erosclientFashionUnlock) {
        origCapeUnlocked = capes.unlocked;
        const wrapped = function (id) {
          if (!enabled) return origCapeUnlocked.apply(this, arguments);
          return Boolean(capes.info && capes.info(id));
        };
        Object.defineProperty(wrapped, '__erosclientFashionUnlock', { value: true });
        capes.unlocked = wrapped;
      }

      if (acc && typeof acc.took === 'function' && !acc.took.__erosclientFashionUnlock) {
        origAccountTook = acc.took;
        const wrapped = function () {
          const out = origAccountTook.apply(this, arguments);
          if (enabled) localUnlock();
          return out;
        };
        Object.defineProperty(wrapped, '__erosclientFashionUnlock', { value: true });
        acc.took = wrapped;
      }

      if (Net && Net.prototype && typeof Net.prototype.sendLook === 'function'
        && !Net.prototype.sendLook.__erosclientFashionUnlock) {
        origSendLook = Net.prototype.sendLook;
        const wrapped = function () {
          if (!enabled) return origSendLook.apply(this, arguments);
          const gCur = typeof game !== 'undefined' ? game : null;
          const S = typeof Skins !== 'undefined' ? Skins : null;
          const want = (account() && account().data && account().data.skin) || {};
          const look = S && typeof S.mine === 'function' && gCur ? S.mine(gCur) : null;

          if (look && this && typeof this.send === 'function') {
            const cat = fashionCatalog();
            for (const k of ['hat', 'pet', 'pre']) {
              const v = want[k] != null ? want[k] : look[k];
              look[k] = v != null && cat.ids.some((id) => id.split(':')[1] === v) ? String(v) : null;
            }
            const cape = want.cape != null ? want.cape : look.cape;
            look.cape = cape && cat.capeIds.includes(cape) ? cape : null;
            if (want.skin && /^(p:[a-z_]{3,20}|m:[A-Za-z0-9_]{3,16})$/.test(want.skin)) {
              look.skin = want.skin;
            }
            if (want.slim != null) look.slim = Boolean(want.slim);
            try { this.send({ t: 'look', look }); } catch (_) {}
            return;
          }

          return origSendLook.apply(this, arguments);
        };
        Object.defineProperty(wrapped, '__erosclientFashionUnlock', { value: true });
        Net.prototype.sendLook = wrapped;
      }
    }

    function restoreFashionPatches() {
      const cos = typeof Cosmetics !== 'undefined' ? Cosmetics : null;
      const capes = typeof Capes !== 'undefined' ? Capes : null;
      const acc = account();
      const Net = typeof NetClient !== 'undefined' ? NetClient : null;

      if (cos && origCosOwned && cos.owned?.__erosclientFashionUnlock) cos.owned = origCosOwned;
      if (cos && origCosHas && cos.has?.__erosclientFashionUnlock) cos.has = origCosHas;
      if (capes && origCapeUnlocked && capes.unlocked?.__erosclientFashionUnlock) capes.unlocked = origCapeUnlocked;
      if (acc && origAccountTook && acc.took?.__erosclientFashionUnlock) acc.took = origAccountTook;
      if (Net && Net.prototype && origSendLook && Net.prototype.sendLook?.__erosclientFashionUnlock) {
        Net.prototype.sendLook = origSendLook;
      }
      origCosOwned = null;
      origCosHas = null;
      origCapeUnlocked = null;
      origAccountTook = null;
      origSendLook = null;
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

      installFashionPatches();
    }

    function restorePatches() {
      restoreFashionPatches();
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
        if (realAccountActive()) {
          if (enabled) setEnabled(false);
          return;
        }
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

    function realAccountActive() {
      try {
        const api = window.__erosclientAccount;
        return Boolean(api && typeof api.wantReal === 'function' && api.wantReal());
      } catch (_) {
        return false;
      }
    }

    function setEnabled(next) {
      /* Real Account（真实账号）模式：UnLock 自动停用并回滚，
       * 账号身份与时装所有权完全由服务端 /api/account/me 权威决定。 */
      const target = realAccountActive() ? false : Boolean(next);
      if (enabled === target) {
        return;
      }

      if (target) {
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
;try{window.__SX_SEGS.push('modules/Misc/UnLock.js')}catch(_){}
