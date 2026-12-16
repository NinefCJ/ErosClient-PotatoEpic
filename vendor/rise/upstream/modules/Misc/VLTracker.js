(() => {
  'use strict';

  const CHANNEL = 'rise-vltracker';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const GAME_PREFIX = '/toy/potatoepic/';
  const HEARTBEAT_MS = 500;

  if (location.hostname === 'www.bilibilitoy.com' && location.pathname.startsWith(GAME_PREFIX)) {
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

  function sync(force = false) {
    const module = getMod('VL Tracker');

    if (!module) {
      return;
    }

    const now = performance.now();
    const config = {
      channel: CHANNEL,
      type: 'config',
      enabled: Boolean(module.on)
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
    name: 'VL Tracker',
    desc: 'Announces server integrity queries in the chat.',
    cat: 'Misc',
    nm: { l: 'vltracker', ls: 'vltracker', n: 'VLTracker', ns: 'VLTracker' },
    disp: '',
    settings: [],
    defaultOn: true,
    onRender: () => sync(),
    onEnable() {
      lastKey = '';
      lastAt = 0;
      sync(true);
    }
  });

  setInterval(() => sync(), 250);
})();