;window.__SXSEG='extension/games-map.js';
/*
 * 游戏页路由（最小实现）
 *
 * 单游戏之后这里只判断一件事：某个 frame / 当前 window 是不是 PotatoEpic。
 * 19 个独立模块文件在开头会拿它做双分支判断，缺了会直接抛 ReferenceError，
 * 模块就不会注册到面板上 —— 之前自瞄"用不了"就是栽在这。
 */
(() => {
  'use strict';

  const FRAME_ORIGIN = 'https://www.bilibilitoy.com';
  const FRAME_PREFIX = '/toy/potatoepic/';
  /* 2026-12-24 实测线上 iframe 构建号：v81341 -> v128188。
   * 路由只依赖前缀，不锁定构建号；此常量供诊断与版本同步自检使用。
   * v128188 的 sandbox 收窄（不再 allow-popups / allow-top-navigation-by-user-activation），
   * 并新增 NET_CONFIG.probe.a/b 双线路遥测探针与 450 万活动外观。 */
  const KNOWN_BUILD = 'v128188';

  function toUrl(value) {
    try {
      if (value instanceof URL) return value;
      if (typeof value === 'string') return new URL(value);
      if (value && typeof value.href === 'string') return new URL(value.href);
    } catch {

    }

    return null;
  }

  function srcOf(value) {
    if (!value) return null;
    if (typeof value === 'string') return value;
    if (value instanceof URL) return value.href;
    if (typeof value.src === 'string') return value.src;
    if (typeof value.href === 'string') return value.href;
    return null;
  }

  function isGameFrameLocation(value) {
    const url = toUrl(value || (typeof location !== 'undefined' ? location : null));

    return Boolean(url && url.origin === FRAME_ORIGIN && url.pathname.indexOf(FRAME_PREFIX) === 0);
  }

  function isGameFrame(value) {
    return isGameFrameLocation(srcOf(value));
  }

  function isGamePage(value) {
    const url = toUrl(value || (typeof location !== 'undefined' ? location : null));

    return Boolean(url && url.pathname.indexOf('/toy/potatoepic') === 0);
  }

  Object.defineProperty(window, 'ErosClientGames', {
    value: Object.freeze({
      FRAME_ORIGIN,
      FRAME_PREFIX,
      KNOWN_BUILD,
      isGameFrameLocation,
      isGameFrame,
      isKnownBuild: (value) => String(srcOf(value) || '').indexOf('-' + KNOWN_BUILD + '/') >= 0,
      isGameFrame,
      isGamePage,
      current: () => (isGamePage() ? 'potatoepic' : isGameFrameLocation() ? 'potatoepic-frame' : null)
    }),
    configurable: false,
    enumerable: false,
    writable: false
  });
})();
;try{window.__SX_SEGS.push('extension/games-map.js')}catch(_){}
