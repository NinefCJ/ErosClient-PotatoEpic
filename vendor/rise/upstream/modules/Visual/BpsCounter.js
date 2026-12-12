
(() => {
  'use strict';

  if (location.hostname === 'www.bilibilitoy.com' && location.pathname.startsWith('/toy/potatoepic/')) {
    return;
  }

  const GAME_ORIGIN = 'https://www.bilibilitoy.com';

  const stale = HUD_LAYOUT.BPSCounter;

  if (typeof hudElement === 'function' && stale && stale.x === 200 && stale.y === 226) {
    stale.y = 246;
    hudSave();
  }

  if (typeof hudElement === 'function' && !HUD_LAYOUT.BPSCounter) {
    const seed = hudElement('BPSCounter', 200, 246, 70, 21);
    HUD_LAYOUT['BPSCounter'] = { x: seed.x, y: seed.y };
    hudSave();
  }
  let speed = '0.00';

  function hudData() {
    if (!window.__RISE_HUD__) {
      window.__RISE_HUD__ = { fps: 0, bps: 0, nametags: [] };
    }

    return window.__RISE_HUD__;
  }

  window.addEventListener('message', (event) => {
    if (event.origin !== GAME_ORIGIN) {
      return;
    }

    const data = event.data;

    if (!data || typeof data !== 'object' || data.channel !== 'rise-levelinfo' || data.type !== 'state') {
      return;
    }

    const value = Number(data.bps);

    speed = Number.isFinite(value) ? value.toFixed(2) : '0.00';
  });

  function draw() {
    const module = getMod('BPS Counter');

    if (!module?.on) {
      return;
    }

    hudData().bps = speed;
  }

  register({
    name: 'BPS Counter',
    desc: 'Displays your blocks per second',
    cat: 'Visual',
    nm: { l: 'bpscounter', ls: 'bps counter', n: 'BPS Counter', ns: 'BPS Counter' },
    disp: '',
    settings: [
      { t: 'b', n: 'Title', d: 'Whether or not to show the title.', v: 0 }
    ],
    renderOrder: 31,
    onRender: draw,
    onEnable() {}
  });
})();
