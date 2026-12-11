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
      isGameFrameLocation,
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
