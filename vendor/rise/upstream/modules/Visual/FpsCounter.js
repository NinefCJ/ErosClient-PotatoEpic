
(() => {
  'use strict';

  if (location.hostname === 'www.bilibilitoy.com' && location.pathname.startsWith('/toy/potatoepic/')) {
    return;
  }

  const HUD_API = () => {
    if (!window.__RISE_HUD__) {
      window.__RISE_HUD__ = { fps: 0, bps: 0, nametags: [] };
    }

    return window.__RISE_HUD__;
  };

  if (typeof hudElement === 'function' && !HUD_LAYOUT.FPSCounter) {
    const seed = hudElement('FPSCounter', 200, 200, 60, 21);
    HUD_LAYOUT['FPSCounter'] = { x: seed.x, y: seed.y };
    hudSave();
  }
  let frames = 0;
  let since = 0;
  let fps = 0;

  function draw() {
    const module = getMod('FPS Counter');

    if (!module?.on) {
      return;
    }

    const now = performance.now();

    if (!since) {
      since = now;
    }

    frames += 1;

    if (now - since >= 500) {
      fps = Math.round((frames * 1000) / (now - since));
      frames = 0;
      since = now;
    }

    HUD_API().fps = fps;
  }

  register({
    name: 'FPS Counter',
    desc: 'Displays your frames per second',
    cat: 'Visual',
    nm: { l: 'fpscounter', ls: 'fps counter', n: 'FPS Counter', ns: 'FPS Counter' },
    disp: '',
    settings: [
      { t: 'b', n: 'Title', d: 'Whether or not to show the title.', v: 0 }
    ],
    renderOrder: 30,
    onRender: draw,
    onEnable() {}
  });
})();
