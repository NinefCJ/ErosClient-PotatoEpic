
(() => {
  'use strict';

  if (location.hostname === 'www.bilibilitoy.com' && location.pathname.startsWith('/toy/potatoepic/')) {
    return;
  }

  const CHANNEL = 'rise-nametags';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const GAME_PREFIX = '/toy/potatoepic/';
  const SEND_INTERVAL_MS = 100;
  const HEARTBEAT_MS = 500;

  let cachedFrame = null;
  let lastSentKey = '';
  let lastSentAt = 0;
  let lastFilledAt = 0;

  function hudData() {
    if (!window.__RISE_HUD__) {
      window.__RISE_HUD__ = { fps: 0, bps: 0, nametags: null };
    }

    return window.__RISE_HUD__;
  }

  function setting(module, name, fallback) {
    const entry = module.settings.find((value) => value.n === name);

    return entry ? entry.v : fallback;
  }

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

  window.addEventListener('message', (event) => {
    if (event.origin !== GAME_ORIGIN) {
      return;
    }

    const data = event.data;

    if (!data || typeof data !== 'object' || data.channel !== CHANNEL || data.type !== 'state') {
      return;
    }

    const raw = Array.isArray(data.list) ? data.list : [];
    const now = performance.now();

    if (!raw.length && now - lastFilledAt < 250) {
      return;
    }

    if (raw.length) {
      lastFilledAt = now;
    }

    hudData().nametags = Array.isArray(data.vp)
      ? { vp: data.vp, w: data.w, h: data.h, actors: raw, t: now }
      : { vp: null, w: data.w, h: data.h, actors: raw, t: now };
  });

  function draw() {
    const module = getMod('Name Tags');

    if (!module) {
      return;
    }

    const now = performance.now();

    if (now - lastSentAt < SEND_INTERVAL_MS) {
      return;
    }

    const config = {
      channel: CHANNEL,
      type: 'config',
      enabled: Boolean(module.on),
      player: Boolean(setting(module, 'Player', 1)),
      invisibles: Boolean(setting(module, 'Invisibles', 0)),
      animals: Boolean(setting(module, 'Animals', 0)),
      mobs: Boolean(setting(module, 'Mobs', 0)),
      teammates: Boolean(setting(module, 'Player Teammates', 1))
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
    name: 'Name Tags',
    desc: 'Displays name tags above entities',
    cat: 'Visual',
    nm: { l: 'nametags', ls: 'name tags', n: 'Name Tags', ns: 'Name Tags' },
    disp: 'Mode',
    settings: [
      { t: 'e', n: 'Mode', d: 'The style of the name tags.', v: 0, vals: ['Modern', 'Vanilla', 'Classic'] },
      { t: 'b', n: 'Targets', d: 'Only renders the current target.', v: 0 },
      { t: 'b', n: 'Player', d: 'Whether or not to render players.', v: 1, e: '!V("Targets")' },
      { t: 'b', n: 'Invisibles', d: 'Whether or not to render invisible entities.', v: 0, e: '!V("Targets")' },
      { t: 'b', n: 'Animals', d: 'Whether or not to render animals.', v: 0, e: '!V("Targets")' },
      { t: 'b', n: 'Mobs', d: 'Whether or not to render mobs.', v: 0, e: '!V("Targets")' },
      { t: 'b', n: 'Player Teammates', d: 'Whether or not to render teammates.', v: 1, e: '!V("Targets")' },
      { t: 'b', n: 'Show Health', d: 'Whether or not to render the health of the entity.', v: 1 },
      { t: 'b', n: 'Overlays (Bloom/Blur)', d: 'Whether or not to render the bloom and blur overlays.', v: 1 },
      { t: 'b', n: 'Show Team Tag', d: 'Whether or not to render a team tag.', v: 0 },
      { t: 'b', n: 'Shortened Tags', d: 'Whether or not to shorten tags.', v: 0 }
    ],
    renderOrder: 32,
    onRender: draw,
    onEnable() {}
  });
})();
