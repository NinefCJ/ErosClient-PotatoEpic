

(function defineRiseProtocol() {
  'use strict';

  const CHANNEL = 'rise';
  const PROTOCOL_VERSION = 1;

  const POTATO_EPIC = Object.freeze({
    target: Object.freeze({
      href: 'https://www.bilibili.com/toy/potatoepic/index.html',
      hostname: 'www.bilibili.com',
      pathname: '/toy/potatoepic/index.html'
    }),
    game: Object.freeze({
      origin: 'https://www.bilibilitoy.com',
      pathPrefix: '/toy/potatoepic/',
      parentOrigin: 'https://www.bilibili.com',
      channel: 'rise-game'
    })
  });

  const TARGETS = Object.freeze([POTATO_EPIC]);

  function targetSpec(value) {
    let url;

    try {
      if (value instanceof URL) {
        url = value;
      } else if (typeof value === 'string') {
        url = new URL(value);
      } else if (value && typeof value.href === 'string') {
        url = new URL(value.href);
      } else {
        return null;
      }
    } catch {
      return null;
    }

    if (url.protocol !== 'https:' || url.hostname !== 'www.bilibili.com') {
      return null;
    }

    return TARGETS.find((entry) => entry.target.pathname === url.pathname) || null;
  }

  const CURRENT_TARGET = targetSpec(globalThis.location?.href) || POTATO_EPIC;
  const TARGET = CURRENT_TARGET.target;
  const GAME = CURRENT_TARGET.game;

  const MESSAGES = Object.freeze({
    GET_STATE: 'rise/ui/get-state',
    OPEN: 'rise/ui/open',
    CLOSE: 'rise/ui/close',
    TOGGLE: 'rise/ui/toggle'
  });

  const UI_EVENTS = Object.freeze({
    OPEN: 'rise:ui:open',
    CLOSE: 'rise:ui:close',
    TOGGLE: 'rise:ui:toggle'
  });

  function isTargetLocation(value) {
    return targetSpec(value) !== null;
  }

  function isExtensionMessage(data) {
    return Boolean(
      data &&
      typeof data === 'object' &&
      data.channel === CHANNEL &&
      data.protocol === PROTOCOL_VERSION &&
      data.source === 'rise-extension' &&
      typeof data.type === 'string'
    );
  }

  function extensionMessage(type, payload) {
    const message = {
      channel: CHANNEL,
      protocol: PROTOCOL_VERSION,
      source: 'rise-extension',
      type
    };

    if (payload !== undefined) {
      message.payload = payload;
    }

    return message;
  }

  Object.defineProperty(globalThis, 'RiseProtocol', {
    value: Object.freeze({
      CHANNEL,
      PROTOCOL_VERSION,
      TARGET,
      MESSAGES,
      UI_EVENTS,
      GAME,
      isTargetLocation,
      isExtensionMessage,
      extensionMessage
    }),
    configurable: false,
    enumerable: false,
    writable: false
  });
})();
