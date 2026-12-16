(() => {
  'use strict';

  const CHANNEL = 'rise-chat';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const GAME_PREFIX = '/toy/potatoepic/';
  const HEARTBEAT_MS = 500;
  const SEND_INTERVAL_MS = 120;
  const MAX_LINES = 120;

  if (location.hostname === 'www.bilibilitoy.com' && location.pathname.startsWith(GAME_PREFIX)) {
    bootGame();

    return;
  }

  let cachedFrame = null;
  let lastSentKey = '';
  let lastSentAt = 0;

  function hudData() {
    if (!window.__RISE_HUD__) {
      window.__RISE_HUD__ = { fps: 0, bps: 0, nametags: [], chat: null };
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

  function draw() {
    const module = getMod('Chat');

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
      background: Boolean(setting(module, 'Background', 1)),
      width: Number(setting(module, 'Width', 320)) || 320,
      openHeight: Number(setting(module, 'Open Height', 130)) || 0,
      closedHeight: Number(setting(module, 'Max Closed Height', 130)) || 0,
      fade: Number(setting(module, 'Message disappearance speed', 5000)) || 0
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
    if (event.origin !== GAME_ORIGIN) {
      return;
    }

    const data = event.data;

    if (!data || typeof data !== 'object' || data.channel !== CHANNEL) {
      return;
    }

    if (data.type === 'wheel') {
      const st = window.__rise && window.__rise.st;

      if (st) {
        st.wheelDelta = (st.wheelDelta || 0) + (Number(data.delta) || 0);
      }

      return;
    }

    if (data.type !== 'state') {
      return;
    }

    hudData().chat = {
      lines: Array.isArray(data.lines) ? data.lines : [],
      open: Boolean(data.open),
      openedFor: Number(data.openedFor) || 0,
      input: String(data.input || ''),
      focused: Boolean(data.focused),
      t: performance.now()
    };
  });

  register({
    game: 'potatoepic',
    name: 'Chat',
    desc: 'Renders a custom chat',
    cat: 'Visual',
    nm: { l: 'chat', ls: 'chat', n: 'Chat', ns: 'Chat' },
    disp: 'Width',
    settings: [
      { t: 'b', n: 'Background', d: 'Whether or not to render the background.', v: 1 },
      { t: 'n', n: 'Width', d: 'The width of the chat.', v: 320, min: 40, max: 320, step: 1 },
      { t: 'n', n: 'Open Height', d: 'The height of the chat while open.', v: 130, min: 0, max: 200, step: 1 },
      { t: 'n', n: 'Max Closed Height', d: 'The maximum height while closed.', v: 130, min: 0, max: 500, step: 1 },
      { t: 'n', n: 'Message disappearance speed', d: 'How long messages stay visible.', v: 5000, min: 0, max: 5000, step: 1 },
      { t: 'b', n: 'Hide Player Source Messages', d: 'Hides messages that come from another player.', v: 0 },
      { t: 'b', n: 'Image Chat', d: 'Renders images from links in chat.', v: 1 },
      { t: 'b', n: 'Pinyin Chinese IME', d: 'Chinese IME support for the chat input.', v: 0 }
    ],
    renderOrder: 34,
    onRender: draw,
    onEnable() {
      lastSentKey = '';
      lastSentAt = 0;
      draw();
    }
  });

  function bootGame() {
    let tries = 0;

    function start() {
      if (!window.UI || !window.UI.prototype) {
        if (tries++ < 400) {
          setTimeout(start, 25);
        }

        return;
      }

      try {
        installGame();
      } catch (error) {
        if (tries++ < 400) {
          setTimeout(start, 250);
        }
      }
    }

    start();
  }

  function installGame() {
    const proto = window.UI.prototype;
    const originalDrawChat = proto.drawChat;
    const style = document.createElement('style');
    let enabled = false;
    let timer = 0;
    let openedAt = 0;
    let wasOpen = false;

    style.textContent = [
      '#textinput.pchat {',
      '  opacity: 0 !important;',
      '  background: transparent !important;',
      '  border: 0 !important;',
      '  box-shadow: none !important;',
      '}'
    ].join('\n');

    function noopChat() {}

    function hideVanilla() {
      if (!style.isConnected && document.head) {
        document.head.append(style);
      }

      if (proto.drawChat !== noopChat) {
        proto.__riseDrawChat = proto.__riseDrawChat || proto.drawChat;
        proto.drawChat = noopChat;
      }
    }

    function showVanilla() {
      if (style.isConnected) {
        style.remove();
      }

      if (proto.__riseDrawChat) {
        proto.drawChat = proto.__riseDrawChat;
      }
    }

    function colorOf(value) {
      const text = String(value || '#FFFFFF').trim();
      const match = /^#?([0-9a-f]{6})$/i.exec(text);

      if (!match) {
        return [242, 239, 233];
      }

      const hex = match[1];

      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16)
      ];
    }

    function flatten(item) {
      if (!item) {
        return '';
      }

      if (Array.isArray(item.parts)) {
        return item.parts.map((part) => String(part?.[0] ?? '')).join('');
      }

      return String(item.text ?? '');
    }

    function snapshot() {
      const game = window.game;
      const ui = game?.ui;

      if (!ui) {
        return { lines: [], open: false, openedFor: 0, input: '', focused: false };
      }

      const source = Array.isArray(ui.chat) ? ui.chat : [];
      const lines = [];

      for (let index = Math.max(0, source.length - MAX_LINES); index < source.length; index += 1) {
        const item = source[index];
        const text = flatten(item);

        if (!text) {
          continue;
        }

        const born = Number(item.t) || 0;

        lines.push({
          t: born,
          at: Date.now() - Math.max(0, performance.now() - (born || performance.now())),
          text,
          color: colorOf(item.color)
        });
      }

      const input = ui.input;
      const focused = Boolean(input && document.activeElement === input);
      const chatScreen = Boolean(ui.screen && (ui.screen.isChat === true || /ChatScreen$/.test(String(ui.screen.constructor?.name || ''))));
      const open = chatScreen || focused || Boolean(input && input.classList && input.classList.contains('pchat'));
      const now = performance.now();

      if (open && !wasOpen) {
        openedAt = now;
      }

      wasOpen = open;

      return {
        lines,
        open,
        openedFor: open && openedAt ? Math.max(0, now - openedAt) : 0,
        input: String(input?.value ?? ''),
        focused
      };
    }

    function post() {
      const data = snapshot();

      try {
        window.parent.postMessage({
          channel: CHANNEL,
          type: 'state',
          lines: data.lines,
          open: data.open,
          openedFor: data.openedFor,
          input: data.input.slice(0, 200),
          focused: data.focused
        }, '*');
      } catch {

      }
    }

    function loop() {
      if (!enabled) {
        return;
      }

      post();
    }

    function onConfig(event) {
      const data = event.data;

      if (!data || typeof data !== 'object' || data.channel !== CHANNEL || data.type !== 'config') {
        return;
      }

      enabled = Boolean(data.enabled);

      if (enabled) {
        hideVanilla();

        if (!timer) {
          timer = setInterval(loop, 33);
        }
      } else {
        showVanilla();

        if (timer) {
          clearInterval(timer);
          timer = 0;
        }

        try {
          window.parent.postMessage({
            channel: CHANNEL,
            type: 'state',
            lines: [],
            open: false,
            openedFor: 0,
            input: '',
            focused: false
          }, '*');
        } catch {

        }
      }
    }

    function openNow() {
      const ui = window.game?.ui;
      const input = ui?.input;

      if (ui?.screen && (ui.screen.isChat === true || /ChatScreen$/.test(String(ui.screen.constructor?.name || '')))) {
        return true;
      }

      if (input && document.activeElement === input) {
        return true;
      }

      return Boolean(input && input.classList && input.classList.contains('pchat'));
    }

    function onWheel(event) {
      if (!enabled || !openNow()) {
        return;
      }

      try {
        window.parent.postMessage({
          channel: CHANNEL,
          type: 'wheel',
          delta: event.deltaY < 0 ? 1 : -1
        }, '*');
      } catch {

      }
    }

    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('message', onConfig);
    window.addEventListener('beforeunload', () => {
      if (timer) {
        clearInterval(timer);
      }

      showVanilla();
    });

    if (proto.drawChat !== noopChat) {
      proto.__riseDrawChat = originalDrawChat;
    }
  }
})();