;window.__SXSEG='modules/Misc/AccountSuite.js';

try{

/*
 * AccountSuite —— LoginSpoof + BiliRegister 合并后的双模式账号模块。
 *
 * 面板里仍然只有一个模块：LoginSpoof（保持 id 不变，旧存档与配置键兼容）。
 *   Mode=0 Spoof    : 只走原有本地登录闸门伪装（原 LoginSpoof 行为）
 *   Mode=1 Register : 只走邮箱验证码注册 / 登录，产出真 token
 *   Mode=2 Both     : 注册成功后把 cookie 写进浏览器，并把真 token 推送到游戏 iframe，
 *                     再由游戏侧的 LoginSpoof 用真 token 完成伪装
 *   Mode=3 Real     : 读取浏览器已登录的真实 B 站 Cookie，走游戏原生 loginBili 握手，
 *                     关闭全部本地伪造位，Account.data 由服务端 /api/account/me 权威下发
 *
 * 注册接口与 Node 版 B站小号注册机逐条对齐：MD5、encodeParam、signParams、commonParams。
 * Cookie 写入逻辑取自 erosclient-goldenhour/modules/Misc/CookieLogin.js。
 */
(() => {
  'use strict';

  const APPKEY = 'bb3101000e232e27';
  const SECRET = '36efcfed79309338ced0380abd824ac1';
  const URL_SEND = 'https://passport.bilibili.com/x/passport-login/email/send';
  const URL_LOGIN = 'https://passport.bilibili.com/x/passport-login/login/email';
  const URL_ZONE = 'https://api.bilibili.com/x/web-interface/zone';
  const TOKEN_KEY = 'erosclient.bilireg.token';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const ACCOUNT_CHANNEL = 'erosclient-account';
  const PARENT_ORIGIN = 'https://www.bilibili.com';

  /* ------------------------------------------------------------------ MD5 */
  function md5(input) {
    const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input);
    const len = bytes.length;
    const bitLen = len * 8;
    const padded = new Uint8Array((Math.floor((len + 8) / 64) + 1) * 64);
    padded.set(bytes);
    padded[len] = 0x80;
    const dv = new DataView(padded.buffer);
    dv.setUint32(padded.length - 8, bitLen >>> 0, true);
    dv.setUint32(padded.length - 4, Math.floor(bitLen / 4294967296), true);

    const S = [
      7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
      5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
      4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
      6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
    ];
    const K = new Uint32Array(64);
    for (let i = 0; i < 64; i += 1) {
      K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0;
    }

    let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
    const M = new Uint32Array(16);

    for (let off = 0; off < padded.length; off += 64) {
      for (let j = 0; j < 16; j += 1) M[j] = dv.getUint32(off + j * 4, true);
      let A = a0, B = b0, C = c0, D = d0;
      for (let i = 0; i < 64; i += 1) {
        let F, g;
        if (i < 16) { F = (B & C) | (~B & D); g = i; }
        else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
        else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
        else { F = C ^ (B | ~D); g = (7 * i) % 16; }
        const tmp = (A + F + K[i] + M[g]) >>> 0;
        const rot = ((tmp << S[i]) | (tmp >>> (32 - S[i]))) >>> 0;
        A = D; D = C; C = B; B = (B + rot) >>> 0;
      }
      a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0;
      c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
    }

    const out = new Uint8Array(16);
    const ov = new DataView(out.buffer);
    ov.setUint32(0, a0, true); ov.setUint32(4, b0, true);
    ov.setUint32(8, c0, true); ov.setUint32(12, d0, true);
    return Array.from(out).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  function encodeParam(value) {
    let out = '';
    for (const b of new TextEncoder().encode(String(value))) {
      if ((b >= 0x30 && b <= 0x39) || (b >= 0x41 && b <= 0x5a) ||
          (b >= 0x61 && b <= 0x7a) ||
          b === 0x2d || b === 0x2e || b === 0x5f || b === 0x7e) {
        out += String.fromCharCode(b);
      } else if (b === 0x20) {
        out += '+';
      } else {
        out += '%' + b.toString(16).toUpperCase().padStart(2, '0');
      }
    }
    return out;
  }

  function signParams(params, secret) {
    const query = Object.keys(params).sort()
      .map((k) => encodeParam(k) + '=' + encodeParam(params[k])).join('&');
    return md5(query + (secret || SECRET));
  }

  function commonParams(email) {
    return {
      actionKey: 'appkey',
      appkey: APPKEY,
      build: '6040000',
      channel: 'master',
      device: 'phone',
      disable_rcmd: '0',
      mobi_app: 'android',
      platform: 'android',
      statistics: JSON.stringify({ appId: 1, platform: 3, version: '6.4.0' }),
      ts: String(Math.floor(Date.now() / 1000)),
      email: String(email || '')
    };
  }

  function failHint(json) {
    const code = json && json.code;
    if (code === -404) return '返回 -404：国内 IP 会被拦，请挂海外代理/VPN 后重试';
    if (code === -3) return '返回 -3 签名错误：参数编码或 appkey/secret 不匹配';
    if (code === -400) return '返回 -400 请求错误：参数缺失或被风控（可能需要验证码/设备信息）';
    if (code === -105) return '返回 -105：验证码错误或已过期';
    if (code === -1) return '返回 -1：账号被风控，需人工验证';
    return '接口返回 code=' + code + '：' + (((json || {}).message) || '');
  }

  /* ------------------------------------------------------------- settings */
  function mod() {
    try {
      return (typeof getMod === 'function' && getMod('LoginSpoof')) || null;
    } catch (_) {
      return null;
    }
  }
  function opt(key, fallback) {
    const m = mod();
    const hit = m && (m.settings || []).find((s) => s && s.k === key);
    return hit ? hit.v : fallback;
  }
  function mode() {
    const n = Number(opt('mode', 0));
    return Number.isFinite(n) ? Math.max(0, Math.min(3, Math.round(n))) : 0;
  }
  function wantRegister() { return mode() >= 1 && mode() <= 2; }
  function wantReal() { return mode() === 3; }
  /* 修复：原实现 `mode()===2` 让 Spoof/Register 两种模式拿到的 token 永远不下发，
   * 这正是「两个模式都不可以」的直接原因之一。只要 Push To Game 打开，三种模式都下发。 */
  function wantPush() { return !!opt('pushToken', 1); }

  /* ------------------------------------------------------------- transport */
  /* 三级跨域通道：扩展 runtime 消息 -> 油猴 GM.xmlHttpRequest -> 明确失败。
   * 之前只有扩展一条，油猴脚本下 Register 模式必失败（无 background）。 */
  function gmFetch(url, method, body) {
    return new Promise((resolve, reject) => {
      const gm = (typeof GM !== 'undefined' && GM.xmlHttpRequest) ||
                 (typeof GM_xmlhttpRequest === 'function' ? GM_xmlhttpRequest : null);
      if (!gm) { reject(new Error('NO_GM')); return; }
      try {
        gm({
          method: method || 'GET',
          url: url,
          data: (body === undefined || body === null) ? undefined : String(body),
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Referer': 'https://passport.bilibili.com/' },
          timeout: 20000,
          onload: (r) => { if (r && r.status >= 200 && r.status < 300) resolve(String(r.responseText || '')); else reject(new Error('GM HTTP ' + (r && r.status))); },
          onerror: (e) => { reject(new Error((e && e.error) || 'GM network error')); },
          ontimeout: () => { reject(new Error('GM timeout')); }
        });
      } catch (e) { reject(e); }
    });
  }

  function backgroundFetch(url, method, body) {
    return new Promise((resolve, reject) => {
      let rt = null;
      try {
        rt = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) ||
             (typeof browser !== 'undefined' && browser.runtime && browser.runtime.sendMessage);
      } catch (_) {}
      if (!rt) {
        /* 没有扩展后台：退回油猴 GM 跨域（若有），否则明确失败 */
        gmFetch(url, method, body).then(resolve, (e) => {
          reject(new Error('无扩展后台且无 GM 跨域能力：' + (e && e.message ? e.message : e)));
        });
        return;
      }
      try {
        rt({ type: 'erosclient-bili-http', url, method, body }, (res) => {
          const err = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.lastError)
            ? chrome.runtime.lastError.message : null;
          if (err) { reject(new Error(err)); return; }
          if (!res || !res.ok) { reject(new Error((res && res.error) || 'background fetch failed')); return; }
          resolve(res.text || '');
        });
      } catch (e) { reject(e); }
    });
  }

  async function request(url, params) {
    const body = Object.keys(params).map((k) => encodeParam(k) + '=' + encodeParam(params[k])).join('&');
    let text = '';
    // 枚举 v 是 vals 的数字下标：0=Direct，1=Background
    if (Number(opt('transport', 0)) === 1) {
      try {
        text = await backgroundFetch(url, 'POST', body);
      } catch (e) {
        throw new Error('后台代理不可用：' + (e && e.message ? e.message : e));
      }
    } else {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 20000);
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body,
          credentials: 'omit',
          signal: ctl.signal
        });
        text = await res.text();
      } finally {
        clearTimeout(timer);
      }
    }
    try { return JSON.parse(text); }
    catch (_) { throw new Error('HTTP 响应不是 JSON：' + String(text).slice(0, 200)); }
  }

  async function checkRegion() {
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 10000);
      let text;
      try {
        const res = await fetch(URL_ZONE, { signal: ctl.signal, credentials: 'omit' });
        text = await res.text();
      } finally { clearTimeout(timer); }
      const j = JSON.parse(text);
      const d = (j && j.data) || {};
      return { country: d.country || '?', ip: d.addr || '?', code: d.country_code };
    } catch (_) { return null; }
  }

  /* ------------------------------------------------------------------- API */
  const state = { captchaKey: '', sendRes: null, lastResult: null };

  async function sendCode(email) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ''))) throw new Error('邮箱格式不对');
    const params = commonParams(email);
    params.sign = signParams(params);
    const json = await request(URL_SEND, params);
    state.sendRes = json;
    if (json.code !== 0) throw new Error(failHint(json));
    state.captchaKey = (json.data && json.data.captcha_key) || '';
    return {
      isNew: !!(json.data && json.data.is_new === true),
      recaptchaUrl: (json.data && json.data.recaptcha_url) || '',
      raw: json
    };
  }

  async function login(email, code) {
    if (!/^\d{4,8}$/.test(String(code || '').trim())) throw new Error('验证码格式不对（4-8 位数字）');
    const params = commonParams(email);
    params.code = String(code).trim();
    params.captcha_key = state.captchaKey || '';
    params.sign = signParams(params);
    const json = await request(URL_LOGIN, params);
    if (json.code !== 0) throw new Error(failHint(json));
    const data = json.data || {};
    const token = data.token_info || {};
    const result = {
      email: String(email || ''),
      is_new: !!data.is_new,
      mid: token.mid,
      access_token: token.access_token,
      refresh_token: token.refresh_token,
      fast_login_token: token.fast_login_token,
      expires_in: token.expires_in,
      cookie_info: data.cookie_info,
      cookies: (data.cookie_info && data.cookie_info.cookies) || data.cookies || [],
      domains: (data.cookie_info && data.cookie_info.domains) || data.domains || [],
      raw: json,
      at: Date.now()
    };
    state.lastResult = result;
    try {
      if (opt('saveToken', 1)) localStorage.setItem(TOKEN_KEY, JSON.stringify(result));
    } catch (_) {}
    if (wantPush()) pushToken(result);
    if (opt('applyCookie', 1)) applyCookies(result);
    return result;
  }

  /* ------------------------------------------------------- cookie / token */
  function cookiesFromToken(token) {
    const lists = [
      token && token.cookie_info && token.cookie_info.cookies,
      token && token.raw && token.raw.data && token.raw.data.cookie_info && token.raw.data.cookie_info.cookies,
      token && token.raw && token.raw.cookie_info && token.raw.cookie_info.cookies,
      token && token.cookies,
      Array.isArray(token) ? token : null
    ];
    const list = lists.find(Array.isArray);
    if (!list) return [];
    return list.filter((c) => c && typeof c.name === 'string' && typeof c.value === 'string')
      .map((c) => ({
        name: c.name,
        value: c.value,
        expires: Number(c.expires) || 0,
        httpOnly: Boolean(c.http_only || c.httpOnly),
        secure: Boolean(c.secure)
      }));
  }

  function domainsFromToken(token) {
    const lists = [
      token && token.cookie_info && token.cookie_info.domains,
      token && token.raw && token.raw.data && token.raw.data.cookie_info && token.raw.data.cookie_info.domains,
      token && token.domains
    ];
    const list = lists.find(Array.isArray);
    return list && list.length
      ? list.filter((d) => typeof d === 'string')
      : ['.bilibili.com'];
  }

  function writeDirect(cookies) {
    let n = 0;
    for (const c of cookies) {
      try {
        let line = c.name + '=' + c.value + '; path=/; domain=.bilibili.com';
        if (c.expires) line += '; expires=' + new Date(c.expires * 1000).toUTCString();
        if (c.secure) line += '; secure';
        document.cookie = line;
        n += 1;
      } catch (_) {}
    }
    return n;
  }

  function writeViaExtension(cookies, domains) {
    return new Promise((resolve) => {
      let rt = null;
      try {
        rt = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) ||
             (typeof browser !== 'undefined' && browser.runtime && browser.runtime.sendMessage);
      } catch (_) {}
      if (!rt) { resolve(-1); return; }
      try {
        rt({ type: 'erosclient-cookie-set', cookies, domains }, (res) => {
          resolve(res && res.ok ? Number(res.count) || 0 : -1);
        });
      } catch (_) { resolve(-1); }
    });
  }

  async function applyCookies(token) {
    const cookies = cookiesFromToken(token);
    const domains = domainsFromToken(token);
    if (!cookies.length) return { count: 0, via: 'none' };
    const viaExtension = await writeViaExtension(cookies, domains);
    if (viaExtension >= 0) return { count: viaExtension, via: 'extension' };
    return { count: writeDirect(cookies), via: 'document.cookie' };
  }

  function gameFrames() {
    const out = [];
    try {
      for (const f of document.querySelectorAll('iframe')) {
        try {
          const u = new URL(f.src, location.href);
          if (u.origin === GAME_ORIGIN && u.pathname.indexOf('/toy/potatoepic/') === 0) out.push(f);
        } catch (_) {}
      }
    } catch (_) {}
    return out;
  }

  function buildConfig(forceOn) {
    const m = mod();
    const on = typeof forceOn === 'boolean' ? forceOn : !!m && !!m.on;
    /* Real Account：关闭全部本地伪造位，让 Account.data 完全由服务端 /api/account/me 决定 */
    if (wantReal()) {
      return {
        channel: ACCOUNT_CHANNEL, type: 'config', on, real: true,
        loggedIn: false, super: false, unlocks: false, gate: false,
        net: false, restore: false, forge: false, inject: false,
        guard: false, reload: false, cloak: false
      };
    }
    return {
      channel: ACCOUNT_CHANNEL, type: 'config', on, real: false,
      loggedIn: !!opt('loggedIn', 1), super: !!opt('super', 1),
      unlocks: !!opt('unlocks', 1), gate: !!opt('gate', 1),
      net: !!opt('net', 1), restore: !!opt('restore', 1),
      forge: !!opt('forge', 1), inject: !!opt('inject', 1),
      guard: !!opt('guard', 1), reload: !!opt('reload', 0),
      cloak: !!opt('cloak', 1)
    };
  }

  function pushConfig(forceOn) {
    if (!mod()) return 0;
    const msg = buildConfig(forceOn);
    const key = JSON.stringify(msg);
    if (key === pushConfig._last) return pushConfig._n || 0;
    pushConfig._last = key;
    let n = 0;
    for (const f of gameFrames()) {
      try { f.contentWindow.postMessage(msg, GAME_ORIGIN); n += 1; } catch (_) {}
    }
    pushConfig._n = n;
    return n;
  }

  function pushToken(token) {
    const control = token && token.type === 'rearm';
    let n = 0;
    for (const f of gameFrames()) {
      try {
        const msg = control
          ? { channel: ACCOUNT_CHANNEL, type: 'rearm' }
          : { channel: ACCOUNT_CHANNEL, type: 'token', token };
        f.contentWindow.postMessage(msg, GAME_ORIGIN);
        n += 1;
      } catch (_) {}
    }
    return n;
  }

  /* ------------------------------------------------- Real Account（真实账号） */
  const REAL_COOKIE_NAMES = /^(SESSDATA|bili_jct|DedeUserID|DedeUserID__ckMd5|sid|buvid3|buvid4)$/;
  let lastRealLoginAt = 0;
  const realState = { cleaned: false, cookies: 0, frames: 0, lastResult: null, lastAt: 0 };

  /* 一次性清理此前 Spoof / Register 模式留下的本地凭据与内存伪造位，
   * 避免小号 token 或 data.super 在 Real Account 下继续覆盖真实身份。 */
  function cleanRealResidue() {
    if (realState.cleaned) return false;
    realState.cleaned = true;
    try { localStorage.removeItem('erosclient.gate.spoof'); } catch (_) {}
    try {
      const s = readStore();
      if (s && (s.token || s.account || s.offline)) {
        s.token = '';
        s.account = null;
        s.offline = false;
        writeStore(s);
      }
    } catch (_) {}
    const acc = accountObject();
    if (acc) {
      try {
        acc.token = '';
        acc.data = null;
        acc.offline = false;
        if (typeof acc.load === 'function') acc.load();
      } catch (_) {}
    }
    return true;
  }

  function realStatus() {
    const acc = accountObject();
    return {
      mode: mode(), real: wantReal(),
      cookies: realState.cookies, frames: realState.frames,
      lastResult: realState.lastResult, lastAt: realState.lastAt,
      loggedIn: Boolean(acc && acc.loggedIn),
      name: (acc && acc.name) || '',
      hasToken: Boolean(acc && acc.token)
    };
  }

  /* 从浏览器已登录的 bilibili.com 读取真实 Cookie（需扩展 cookies 权限），
   * 写回当前页 document.cookie，使 Toy.profile() 能识别真实 B 站身份。 */
  function readRealCookies() {
    if (inGameFrame()) return Promise.resolve(0);
    return new Promise((resolve) => {
      const rt = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage)
        || (typeof browser !== 'undefined' && browser.runtime && browser.runtime.sendMessage) || null;
      if (!rt) { resolve(0); return; }
      try {
        rt({ type: 'erosclient-cookie-get', domain: '.bilibili.com' }, (res) => {
          const list = res && Array.isArray(res.cookies) ? res.cookies : [];
          let n = 0;
          for (const c of list) {
            if (!c || !REAL_COOKIE_NAMES.test(c.name) || !c.value) continue;
            try {
              document.cookie = c.name + '=' + c.value + '; domain=.bilibili.com; path=/';
              n += 1;
            } catch (_) {}
          }
          resolve(n);
        });
      } catch (_) { resolve(0); }
    });
  }

  /* 同步真实 Cookie 并让游戏帧调用原生 Account.loginBili()：
   * Toy.profile() -> toyOpenId -> /api/account/bili -> 服务端签发真 token。
   * 全程不构造本地假 token，不写 makeData，不覆盖服务端 Account.data。 */
  async function startRealLogin(force) {
    const now = Date.now();
    const gap = force ? 0 : (realState.cookies === 0 ? 30000 : 3000);
    if (now - lastRealLoginAt < gap) return { cookies: realState.cookies, frames: 0 };
    lastRealLoginAt = now;
    const cookies = await readRealCookies();
    realState.cookies = cookies;
    realState.lastAt = now;
    if (!cookies) {
      log('[真实账号] 浏览器未登录 B 站（未读到 SESSDATA），请先在 bilibili.com 登录；30s 后重试');
      return { cookies: 0, frames: 0 };
    }
    let frames = 0;
    for (const f of gameFrames()) {
      try {
        f.contentWindow.postMessage({ channel: ACCOUNT_CHANNEL, type: 'real-login' }, GAME_ORIGIN);
        frames += 1;
      } catch (_) {}
    }
    realState.frames = frames;
    log('[真实账号] 同步 ' + cookies + ' 项 B 站 Cookie，向 ' + frames + ' 个游戏帧发起原生 loginBili 握手');
    return { cookies, frames };
  }

  /* 游戏帧重载后会重新执行本段，但父帧 pushConfig 的去重键没变，不会再次下发。
   * 因此游戏帧启动后主动 config-request，父帧按当前设置立即回推。 */
  if (!inGameFrame()) {
    window.addEventListener('message', (e) => {
      try {
        if (!e.data || typeof e.data !== 'object') return;
        if (e.data.channel !== ACCOUNT_CHANNEL) return;
        if (e.data.type === 'pong') {
          try { log('[游戏帧] ' + JSON.stringify(e.data.state)); } catch (_) {}
          return;
        }
        if (e.data.type === 'real-login-result') {
          realState.lastResult = {
            ok: Boolean(e.data.ok), name: e.data.name || '',
            loggedIn: Boolean(e.data.loggedIn), reason: e.data.reason || ''
          };
          log('[真实账号] 握手' + (e.data.ok
            ? '成功：' + (e.data.name || '已登录')
            : '失败：' + (e.data.reason || 'unknown')));
          if (e.data.ok) {
            try { pushConfig(true); } catch (_) {}
          }
          return;
        }
        if (e.data.type !== 'config-request') return;
        const msg = buildConfig(undefined);
        if (e.source && typeof e.source.postMessage === 'function') {
          e.source.postMessage(msg, GAME_ORIGIN);
        }
        for (const f of gameFrames()) {
          try { f.contentWindow.postMessage(msg, GAME_ORIGIN); } catch (_) {}
        }
      } catch (_) {}
    });
  }


  /* =================================================================
   * 小号机全自动 —— 临时邮箱 -> 验证码 -> 注册/登录 -> 令牌池
   *
   * 流程：gen mailbox -> sendCode -> poll inbox -> 提取验证码 -> login
   *       -> 令牌入池（带 expires_in 时限）-> 可选写 cookie / 推游戏
   *
   * 时限两层：
   *   1. 注册冷却 coolMs：连续注册的间隔，防风控（默认 45s）
   *   2. 令牌有效期 expires_in：B站签发的秒数，过期自动标记并可轮换
   * ================================================================= */
  const POOL_KEY = 'erosclient.bilireg.pool';

  function loadPool() {
    try {
      const raw = localStorage.getItem(POOL_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) { return []; }
  }
  function savePool(arr) {
    try { localStorage.setItem(POOL_KEY, JSON.stringify(arr)); } catch (_) {}
  }
  function poolAdd(tok) {
    const arr = loadPool();
    arr.push(Object.assign({}, tok, {
      at: Date.now(),
      expAt: Date.now() + (Number(tok.expires_in) || 30 * 86400) * 1000
    }));
    savePool(arr);
    return arr;
  }
  function poolValid() {
    const now = Date.now();
    return loadPool().filter((t) => !t.expAt || t.expAt > now);
  }
  function poolStats() {
    const all = loadPool();
    const now = Date.now();
    const live = all.filter((t) => !t.expAt || t.expAt > now);
    const soon = live.filter((t) => t.expAt && t.expAt - now < 3 * 86400 * 1000);
    return { total: all.length, live: live.length, dead: all.length - live.length, soon: soon.length };
  }

  /* -------- 临时邮箱：mail.tm（主）+ 1secmail（备） -------- */
  function randStr(n) {
    const A = 'abcdefghijklmnopqrstuvwxyz0123456789';
    let o = '';
    for (let i = 0; i < n; i += 1) o += A[Math.floor(Math.random() * A.length)];
    return o;
  }

  async function jfetch(url, opts) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 15000);
    try {
      const res = await fetch(url, Object.assign({ signal: ctl.signal }, opts || {}));
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch (_) {}
      return { ok: res.ok, status: res.status, text, json };
    } finally { clearTimeout(timer); }
  }

  async function mailtmCreate() {
    const domains = await jfetch('https://api.mail.tm/domains');
    const list = domains.json && domains.json['hydra:member'];
    const dom = list && list[0] ? list[0].domain : 'indigobook.com';
    const address = randStr(10) + '@' + dom;
    const password = randStr(12) + 'A1!';
    const acc = await jfetch('https://api.mail.tm/accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address, password })
    });
    if (!acc.ok) throw new Error('mail.tm 建号失败 ' + acc.status + ' ' + String(acc.text).slice(0, 80));
    const tok = await jfetch('https://api.mail.tm/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address, password })
    });
    const token = tok.json && tok.json.token;
    if (!token) throw new Error('mail.tm 取 token 失败');
    return {
      provider: 'mail.tm',
      address,
      async poll() {
        const r = await jfetch('https://api.mail.tm/messages', {
          headers: { Authorization: 'Bearer ' + token }
        });
        const arr = (r.json && r.json['hydra:member']) || [];
        return arr.map((m) => ({ id: m.id, from: (m.from && m.from.address) || '', subject: m.subject || '', intro: m.intro || '' }));
      },
      async read(id) {
        const r = await jfetch('https://api.mail.tm/messages/' + id, {
          headers: { Authorization: 'Bearer ' + token }
        });
        const j = r.json || {};
        return String(j.text || j.intro || '') + String.fromCharCode(10) + String(j.html || '');
      }
    };
  }

  async function secmailCreate() {
    const r = await jfetch('https://www.1secmail.com/api/v1/?action=genRandomMailbox&count=1');
    const address = r.json && r.json[0] ? String(r.json[0]) : '';
    if (!address) throw new Error('1secmail 建号失败');
    const parts = address.split('@');
    return {
      provider: '1secmail',
      address,
      async poll() {
        const q = await jfetch('https://www.1secmail.com/api/v1/?action=getMessages&login=' +
          encodeURIComponent(parts[0]) + '&domain=' + encodeURIComponent(parts[1]));
        return (q.json || []).map((m) => ({ id: m.id, from: m.from || '', subject: m.subject || '', intro: m.intro || '' }));
      },
      async read(id) {
        const q = await jfetch('https://www.1secmail.com/api/v1/?action=readMessage&login=' +
          encodeURIComponent(parts[0]) + '&domain=' + encodeURIComponent(parts[1]) + '&id=' + encodeURIComponent(id));
        const j = q.json || {};
        return String(j.textBody || j.htmlBody || '') + String.fromCharCode(10) + String(j.body || '');
      }
    };
  }

  async function makeMailbox() {
    try { return await mailtmCreate(); }
    catch (e1) {
      try { return await secmailCreate(); }
      catch (e2) {
        throw new Error('临时邮箱都不可用：' + (e1 && e1.message) + ' / ' + (e2 && e2.message));
      }
    }
  }

  function extractCode(text) {
    const s = String(text || '');
    const m = s.match(/验证码[^0-9]{0,20}(\d{4,8})/) || s.match(/(\d{6})/) || s.match(/(\d{4,8})/);
    return m ? m[1] : '';
  }

  const farmState = { running: false, done: 0, fail: 0, last: 0 };

  /** 全自动一轮：建临时邮 -> 发码 -> 收码 -> 注册/登录 -> 入池 */
  async function farmOne(log) {
    const say = typeof log === 'function' ? log : () => {};
    const box = await makeMailbox();
    say('邮箱 ' + box.provider + ' -> ' + box.address);
    const sent = await sendCode(box.address);
    say('验证码已发 · is_new=' + sent.isNew);

    let code = '';
    for (let i = 0; i < 40; i += 1) {
      await new Promise((r) => setTimeout(r, 3000));
      const msgs = await box.poll();
      const hit = msgs.find((m) => /bili|验证|register|code/i.test(m.subject + m.intro)) || msgs[0];
      if (hit) {
        const body = await box.read(hit.id);
        code = extractCode(body);
        if (code) { say('取到验证码 ' + code); break; }
      }
      if (i % 4 === 3) say('等待验证码… ' + (i + 1) * 3 + 's');
    }
    if (!code) throw new Error('60s 内没等到验证码');

    const r = await login(box.address, code);
    poolAdd(r);
    say('注册成功 · mid=' + r.mid + ' · expires_in=' + r.expires_in + 's');
    return r;
  }

  /** 全自动 N 个，带冷却时限 */
  /* -------- 小号机后端：默认走本地服务，避开浏览器 CORS / UA 限制 -------- */
  function farmApiBase() {
    const v = Number(opt('farmApi', 1));
    if (v === 1) return 'http://127.0.0.1:8844';
    if (v === 2) {
      try { return String(localStorage.getItem('erosclient.bili.farm.url') || '').replace(/\/+$/, ''); }
      catch (_) { return ''; }
    }
    return '';
  }

  /** 本地服务可用时整条链在后端跑；失败明确报错，不静默降级到必被 CORS 拦的直连 */
  async function farmViaApi(count, coolMs, say) {
    const base = farmApiBase();
    if (!base) return null;
    const url = base + '/api/bili/farm';
    const payload = JSON.stringify({ count: count, coolMs: coolMs });
    let text = '';
    /* 本地 HTTP 后端在 https 页面里会被混合内容拦，扩展后台优先；没有后台再直连。 */
    let bg = false;
    try {
      bg = !!(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) ||
           !!(typeof browser !== 'undefined' && browser.runtime && browser.runtime.sendMessage);
    } catch (_) { bg = false; }
    if (bg || Number(opt('transport', 0)) === 1) {
      text = await backgroundFetch(url, 'POST', payload);
    } else {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 300000);
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload, credentials: 'omit', signal: ctl.signal
        });
        text = await res.text();
      } finally { clearTimeout(timer); }
    }
    let j = null;
    try { j = JSON.parse(text); } catch (_) { throw new Error('小号机后端响应不是 JSON：' + String(text).slice(0, 120)); }
    if (!j || j.ok === false) throw new Error('小号机后端失败：' + ((j && j.error) || 'unknown'));
    (j.log || []).forEach((line) => say(line));
    return { done: j.done, fail: j.fail, stats: j.stats, viaApi: true };
  }
  /* 后端自检：返回 { ok, detail }。面板按钮先探一下，避免「点了没反应」。 */
  async function farmProbe() {
    const base = farmApiBase();
    if (!base) return { ok: false, detail: '当前是 Browser 模式（无后端）' };
    try {
      let text = '';
      const bg = !!(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) ||
                  !!(typeof browser !== 'undefined' && browser.runtime && browser.runtime.sendMessage);
      const url = base + '/api/bili/health';
      if (bg) {
        text = await backgroundFetch(url, 'GET', undefined);
      } else {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 4000);
        try {
          const res = await fetch(url, { signal: ctl.signal, credentials: 'omit' });
          text = await res.text();
        } finally { clearTimeout(timer); }
      }
      return { ok: true, detail: base + ' 可达', body: String(text).slice(0, 120) };
    } catch (e) {
      return {
        ok: false,
        detail: base + ' 不可达（' + (e && e.message ? e.message : e) + '）',
        hint: '启动后端：node potatoepic-re/auth-server/bili-farm.js，或把 Farm API 切到 Browser'
      };
    }
  }

  async function farmAuto(count, coolMs, log) {
    if (farmState.running) throw new Error('小号机正在跑，等它结束');
    const say0 = typeof log === 'function' ? log : () => {};
    if (farmApiBase()) {
      say0('走小号机后端 ' + farmApiBase() + '（Node 版签名，与参考文件一致）');
      try { return await farmViaApi(count, coolMs, say0); }
      catch (e) {
        /* 后端没跑是「小号机用不了」的最常见原因：给出可操作指引而不是一句失败。 */
        const msg = String(e && e.message ? e.message : e);
        throw new Error('后端模式失败：' + msg +
          '。请确认已运行 node potatoepic-re/auth-server/bili-farm.js（默认 127.0.0.1:8844），' +
          '或在设置里把 Farm API 切到 Browser / Custom。');
      }
    }
    farmState.running = true;
    farmState.done = 0;
    farmState.fail = 0;
    const say = typeof log === 'function' ? log : () => {};
    const n = Math.max(1, Math.min(20, Number(count) || 1));
    const cool = Math.max(5000, Number(coolMs) || 45000);
    try {
      for (let i = 0; i < n; i += 1) {
        if (i > 0) {
          say('冷却 ' + Math.round(cool / 1000) + 's（时限，防风控）…');
          await new Promise((r) => setTimeout(r, cool));
        }
        try {
          await farmOne((m) => say('[' + (i + 1) + '/' + n + '] ' + m));
          farmState.done += 1;
          farmState.last = Date.now();
        } catch (e) {
          farmState.fail += 1;
          say('[' + (i + 1) + '/' + n + '] 失败：' + (e && e.message ? e.message : e));
        }
      }
    } finally { farmState.running = false; }
    const st = poolStats();
    say('小号机结束：成功 ' + farmState.done + ' 失败 ' + farmState.fail +
      ' · 池内有效 ' + st.live + '/' + st.total + ' · 快过期 ' + st.soon);
    return { done: farmState.done, fail: farmState.fail, stats: st };
  }

  /* =================================================================
   * 伪登录 —— 对接自建签发服务（默认 :8843）
   *
   * 服务端配合：potatoepic-re/auth-server/pseudo-login.js
   *   POST /api/account/bili  {openId,nickname,avatar,device} -> {token,account,code}
   *   POST /api/account/code  {code,device}                    -> {token,account}
   *   POST /api/potato/ticket {_t}                             -> {ticket,exp}
   *   GET  /api/gate                                          -> 全放行 gate
   *
   * 官方服不认假 openId（回「异常账号」），伪登录只对自建/私有服有效。
   * ================================================================= */
  function pseudoBase() {
    const PRE = [
      'https://xz.honghemc.cn:8843',
      'http://127.0.0.1:8843',
      'http://127.0.0.1:8787'
    ];
    const m = mod();
    const hit = m && (m.settings || []).find((s) => s && s.k === 'pseudoUrl');
    const idx = Number(hit && hit.v) || 0;
    if (idx === 3) {
      try {
        const c = String(localStorage.getItem('erosclient.pseudo.url') || '').trim();
        if (c) return c.replace(/\/+$/, '');
      } catch (_) {}
      return PRE[0];
    }
    return PRE[idx] || PRE[0];
  }

  async function pseudoLogin(name, openId) {
    const base = pseudoBase();
    const nick = String(name || 'Player' + Math.floor(1000 + Math.random() * 9000)).slice(0, 16);
    const oid = String(openId || ('pseudo-' + randStr(12)));
    const device = 'Windows · Chrome';
    const body = JSON.stringify({ openId: oid, nickname: nick, avatar: '', device });
    const r = await jfetch(base + '/api/account/bili', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body
    });
    if (!r.ok || !r.json || r.json.error) {
      throw new Error('伪登录失败 ' + r.status + ' ' + ((r.json && r.json.error) || String(r.text).slice(0, 80)));
    }
    const j = r.json;
    const result = {
      email: 'pseudo@' + oid,
      is_new: true,
      mid: j.account && j.account.uid,
      access_token: j.token,
      refresh_token: '',
      fast_login_token: '',
      expires_in: Number(j.expires_in) || 30 * 86400,
      cookies: [],
      domains: [],
      pseudo: true,
      account: j.account,
      code: j.code || '',
      raw: j,
      at: Date.now()
    };
    state.lastResult = result;
    try {
      if (opt('saveToken', 1)) localStorage.setItem(TOKEN_KEY, JSON.stringify(result));
    } catch (_) {}
    poolAdd(result);
    if (wantPush()) pushToken(result);
    return result;
  }

  /** 把任意 token 注入游戏 Account（真 token / 伪 token 通用） */
  function installGameToken(tok) {
    if (!tok) return false;
    /* 主路径：postMessage 推到游戏帧，由游戏侧的 installToken 写权威存储。
     * 父帧 window.Account 通常不存在（游戏在跨域 iframe），只作为旧环境兜底。 */
    const pushed = pushToken(tok);
    let acc = null;
    try {
      if (typeof window.Account !== 'undefined' && window.Account) acc = window.Account;
    } catch (_) {}
    let local = false;
    if (acc) {
      try {
        const t = tok.access_token || tok.token || '';
        if (t) acc.token = t;
        if (tok.account && typeof tok.account === 'object') acc.data = tok.account;
        else if (tok.mid != null) {
          acc.data = acc.data || {};
          acc.data.uid = tok.mid;
          acc.data.name = tok.email || acc.data.name || 'Player';
        }
        try { acc.offline = false; } catch (_) {}
        if (typeof acc.save === 'function') acc.save();
        local = true;
      } catch (_) {}
    }
    return pushed > 0 || local;
  }

  const api = {
    md5, encodeParam, signParams, commonParams, failHint,
    checkRegion, sendCode, login, applyCookies, pushToken,
    cookiesFromToken, domainsFromToken, mode, wantRegister, wantReal,
    readRealCookies, startRealLogin, realStatus, cleanRealResidue,
    loadPool, savePool, poolAdd, poolValid, poolStats, farmOne, farmAuto, farmState, farmApiBase, farmProbe,
    makeMailbox, extractCode, pseudoLogin, pseudoBase, installGameToken,
    reloadGame() {
      let n = 0;
      for (const f of gameFrames()) {
        try { f.contentWindow.postMessage({ channel: ACCOUNT_CHANNEL, type: 'reload' }, GAME_ORIGIN); n += 1; } catch (_) {}
      }
      return n;
    },
    get token() { return state.lastResult; },
    loadToken() {
      try {
        const raw = localStorage.getItem(TOKEN_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (_) { return null; }
    },
    clearToken() {
      try { localStorage.removeItem(TOKEN_KEY); } catch (_) {}
      state.lastResult = null;
    },
    /* 稳定的公开入口：快捷键 / 消息 / 面板按钮 / 验证脚本都走这里。
     * 旧版面板只在 onRender 里被惰性触发，且 onRender 只对「开启的模块」调用，
     * 模块默认关闭 -> 面板永远建不出来 -> 表现为「小号机界面打不开」。 */
    openPanel() { return togglePanel(true); },
    closePanel() { return togglePanel(false); },
    toggle() { return togglePanel(); },
    isPanelOpen() {
      const p = buildPanel();
      return !!p && p.style.display !== 'none';
    },
    /* 每次都查 openPanel 设置项并自动复位，不再依赖模块 on 状态或渲染可见性。
     * onEnable / onRender 两条都挂：模块一开就响应，面板开着时每帧也响应。 */
    consumeOpenPanel() {
      const m = mod();
      if (!m) return false;
      const hit = (m.settings || []).find((s) => s && s.k === 'openPanel');
      if (hit && hit.v) {
        hit.v = 0;
        try { if ('bs' in hit) hit.bs = 0; } catch (_) {}
        togglePanel(true);
        return true;
      }
      return false;
    },
    onEnable() {
      // 预先建好面板并默认隐藏，保证 DOM 一定存在；openPanel 由 consumeOpenPanel 兑现
      try { buildPanel(); } catch (_) {}
      this.consumeOpenPanel();
      /* 把 9 个本地伪装开关下发到游戏帧；Real Account 模式下全为 false。 */
      try { pushConfig(true); } catch (_) {}
      if (wantReal()) { try { startRealLogin(true); } catch (_) {} }
    },
    onDisable() {
      try { pushConfig(false); } catch (_) {}
    },
    onRender() {
      this.consumeOpenPanel();
      try { pushConfig(true); } catch (_) {}
      if (wantReal()) { try { startRealLogin(false); } catch (_) {} }
    }
  };

  try {
    Object.defineProperty(window, '__erosclientAccount', {
      value: api, configurable: false, enumerable: false, writable: false
    });
  } catch (_) {}

  /* ----------------------------------------------------------- game frame */
  function inGameFrame() {
    try {
      const u = new URL(location.href);
      return u.origin === GAME_ORIGIN && u.pathname.indexOf('/toy/potatoepic/') === 0;
    } catch (_) { return false; }
  }

  if (inGameFrame()) {
    const gstate = { applied: 0, at: 0, mid: null, store: 0, live: 0 };
    /* 游戏 Account 是模块内 const（account.js: `const Account={...}`），既不是
     * window.Account，window.eval 在严格模块作用域也取不到。真正的登录态权威源是
     * localStorage['mcjs-account'] = {token, account, offline, bili}；游戏启动时
     * Account.load() 从这里读，loggedIn = token && data 双非空。
     * 因此写入路径必须「先写存储，再尽力同步内存」，而不是反过来。 */
    const STORE_KEY = 'mcjs-account';
    function accountObject() {
      const paths = [
        () => (typeof window.Account !== 'undefined' && window.Account) || null,
        () => { try { return window.eval('Account') || null; } catch (_) { return null; } },
        () => { try { return (typeof Account !== 'undefined' && Account) || null; } catch (_) { return null; } },
        () => { try { return window.game && window.game.account || null; } catch (_) { return null; } }
      ];
      for (const p of paths) { try { const a = p(); if (a && typeof a === 'object') return a; } catch (_) {} }
      return null;
    }
    function fashionOwned() {
      const ids = new Set();
      try {
        if (typeof Cosmetics !== 'undefined' && Array.isArray(Cosmetics.LIST)) {
          for (const x of Cosmetics.LIST) if (x && x.id) ids.add(x.id);
        }
      } catch (_) {}
      try {
        if (typeof Capes !== 'undefined' && Array.isArray(Capes.list)) {
          for (const x of Capes.list) if (x && x.id) ids.add('cape:' + x.id);
        }
      } catch (_) {}
      for (const id of [
        'cape:whalesong', 'cape:auroranight', 'pet:cloudwhale', 'pet:chest',
        'cape:coinchest', 'cape:frost', 'hat:frostxmas', 'pet:snowfox'
      ]) ids.add(id);
      return [...ids];
    }
    function fashionSkin(d) {
      return Object.assign({
        skin: null, slim: false, cape: null, hat: null, pet: null, pre: null
      }, d && d.skin && typeof d.skin === 'object' ? d.skin : {});
    }
    function makeData(token) {
      if (token && token.account && typeof token.account === 'object') {
        const d = Object.assign({}, token.account);
        /* 满足 gate 全放行与 super 判定（account.js has()/tripleOk()） */
        d.super = true;
        d.unlocks = Object.assign({}, d.unlocks || {}, { follow: true, triple: true, anim: true });
        /* 时装系统判权数据源：Cosmetics.owned() / Capes.unlocked() 读 owned/super，
         * WardrobeScreen / PotatoWardrobe 读 skin 六字段；补齐但不覆盖已选外观 */
        d.owned = Array.from(new Set([...(Array.isArray(d.owned) ? d.owned : []), ...fashionOwned()]));
        d.skin = fashionSkin(d);
        if (token.mid != null && d.uid == null) d.uid = token.mid;
        if (!d.name) d.name = token.email || 'Player';
        return d;
      }
      const uid = token && token.mid != null ? token.mid : (Date.now() % 100000000);
      return {
        uid, id: uid, name: (token && token.email) || 'Player',
        super: true, unlocks: { follow: true, triple: true, anim: true },
        owned: fashionOwned(),
        skin: fashionSkin(null),
        settings: {}
      };
    }
    function readStore() {
      try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch (_) { return {}; }
    }
    function writeStore(s) {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); return true; } catch (_) { return false; }
    }
    function installToken(token) {
      if (!token) return false;
      const access = token.access_token || token.token || '';
      const data = makeData(token);
      if (!access) return false;
      /* 1) 权威存储：即使拿不到 Account 对象引用也能生效（重载后 load() 读取） */
      const s = readStore();
      s.token = access;
      s.account = data;
      s.offline = false;
      if (token.account && token.account.bili) s.bili = token.account.bili;
      const stored = writeStore(s);
      if (stored) gstate.store += 1;
      /* 2) 尽力同步内存对象（能拿到引用时立即生效，无需重载） */
      const acc = accountObject();
      if (acc) {
        try {
          acc.token = access;
          if ('access_token' in acc) acc.access_token = access;
          if (token.refresh_token && 'refresh_token' in acc) acc.refresh_token = token.refresh_token;
          if (token.fast_login_token && 'fast_login_token' in acc) acc.fast_login_token = token.fast_login_token;
          acc.data = data;
          acc.offline = false;
          if (typeof acc.applySettings === 'function') { try { acc.applySettings(); } catch (_) {} }
          if (typeof acc.save === 'function') { try { acc.save(); } catch (_) {} }
          gstate.live += 1;
        } catch (_) {}
      }
      gstate.applied += 1;
      gstate.at = Date.now();
      gstate.mid = token.mid || (data && data.uid) || null;
      gstate.data = data;
      return stored || gstate.live > 0;
    }
    function rearm() {
      /* 已存在的登录态：从存储回填内存（供模块开启时调用） */
      const s = readStore();
      if (!s.token || !s.account) return false;
      return installToken({ access_token: s.token, account: s.account, mid: s.account.uid });
    }
    /* 本地伪装本体：父帧 9 个设置项（loggedIn/super/unlocks/gate/net/forge/inject）
     * 原先没有任何代码消费，全部是死配置。这里在游戏帧统一兑现。
     * 全部通过权威存储 + 内存兜底实现，不依赖能否拿到模块内 const Account。 */
    const cfg = { on: false, loggedIn: true, super: true, unlocks: true, gate: true,
      net: true, forge: true, inject: true, restore: true, guard: true, reload: false, cloak: true };
    const backup = { store: null, applied: false };
    const guardState = { snap: null, hooks: 0, reloads: 0, blocked: 0, restored: 0,
      tookGuard: 0, meForged: 0, updateForged: 0, giftForged: 0, me401: 0 };
    function fakeAccount() {
      const uid = 100000000 + Math.floor(Date.now() % 899999999);
      return {
        uid, id: uid, mid: uid, name: 'ErosClient', nick: 'ErosClient',
        super: !!cfg.super, offline: !!cfg.net,
        unlocks: { follow: true, triple: true, anim: true },
        settings: {}
      };
    }
    /* ------------------------------------------------------------------
     * 反覆盖护栏。account.js 有三条路径会冲掉本地伪装：
     *   1) api() 收到 401 -> token/data 清空后 save()
     *   2) took() 用服务端 account 覆盖 data（update/unlocks/checkin/gift）
     *   3) logout / remove 清空存储
     * Account 是游戏模块内 const，拿不到引用；唯一可靠锚点是 mcjs-account 的
     * Storage 写入口。写入瞬间做保真合并，不替换真实 token。
     * ---------------------------------------------------------------- */
    function remember(s) {
      if (!s || typeof s !== 'object') return;
      try { guardState.snap = JSON.parse(JSON.stringify(s)); } catch (_) {}
    }
    function guardStore(s) {
      const out = (s && typeof s === 'object') ? Object.assign({}, s) : {};
      if (!cfg.on || !cfg.guard) return out;
      if (out.token && out.account && typeof out.account === 'object') {
        const d = Object.assign({}, out.account);
        if (cfg.super) d.super = true;
        if (cfg.unlocks) d.unlocks = Object.assign({}, d.unlocks || {}, { follow: true, triple: true, anim: true });
        out.account = d;
        remember(out);
        return out;
      }
      if (cfg.loggedIn && guardState.snap) {
        const snap = guardState.snap;
        const d = Object.assign({}, snap.account || {}, out.account || {});
        if (cfg.super) d.super = true;
        if (cfg.unlocks) d.unlocks = Object.assign({}, d.unlocks || {}, { follow: true, triple: true, anim: true });
        guardState.restored += 1;
        return {
          token: out.token || snap.token || ('spoof-' + Date.now().toString(36)),
          account: d, offline: !!cfg.net,
          bili: out.bili !== undefined ? out.bili : snap.bili
        };
      }
      guardState.blocked += 1;
      return out;
    }
    function fakeGate() {
      /* account.js loadGate(): requireAccount/follow/triple 全 false 时，
       * mods_ui.js modsGate() 直接放行，无需 Toy.following/Toy.triple。 */
      return {
        requireAccount: false, follow: false, triple: false,
        videos: [], aiVideos: [], jump: {}, sponsorText: '', sponsorSeconds: 0
      };
    }
    /* took(t) 契约（account.js:3050）：t.token 覆盖 token、t.account 覆盖内存 data，
     * 再 save() 触发 Storage guard。服务端同步类接口一律返回「自带 super/unlocks 的
     * account」，让 took() 把服务端响应回填成伪装态，而不是冲掉内存里的伪装。
     * 保留真实 id/uid：bvOnce() 会比对 /api/account/me 的 account.id，若变化则
     * reload 循环，必须让伪造响应与本地身份一致。 */
    function spoofAccount() {
      const s = readStore();
      const src = (s.account && typeof s.account === 'object') ? s.account : null;
      /* 以存储里的真实 account 为底，避免 fakeAccount() 注入的 nick/mid/offline
       * 等虚假字段干扰 biliHere() 昵称比对与 bvOnce() 身份判定。 */
      const d = src ? Object.assign({}, src) : fakeAccount();
      if (cfg.super) d.super = true;
      if (cfg.unlocks) d.unlocks = Object.assign({}, d.unlocks || {}, {
        follow: true, triple: true, anim: true
      });
      if (d.id == null && d.uid != null) d.id = d.uid;
      if (d.uid == null && d.id != null) d.uid = d.id;
      return d;
    }
    function fakeUnlocks() {
      /* checkUnlocks() 把本响应的 account 交给 took()；必须自带 super/unlocks。 */
      return { account: spoofAccount(), days: 0, today: false, ok: true };
    }
    /* 自动同步类 took() 入口。刻意「不」伪造 /api/account/bili 与 /api/account/code：
     * 那是 Register 模式拿真 token 的登录入口，伪造会让真注册失效。 */
    function fakeMe() {
      guardState.meForged += 1;
      return { account: spoofAccount(), ok: true };
    }
    function fakeUpdate() {
      guardState.updateForged += 1;
      return { account: spoofAccount(), ok: true };
    }
    function fakeGift() {
      guardState.giftForged += 1;
      /* mods_ui.js: `t.account && Account.took({account:t.account}), !t.fresh && return`
       * fresh:false 让弹窗逻辑直接返回，既回填伪装 account 又不触发礼物动画副作用。 */
      return { account: spoofAccount(), fresh: false, ok: true };
    }
    function fakeReply(kind) {
      if (kind === 'gate') return fakeGate();
      if (kind === 'unlocks') return fakeUnlocks();
      if (kind === 'me') return fakeMe();
      if (kind === 'update') return fakeUpdate();
      if (kind === 'gift') return fakeGift();
      return null;
    }
    function jsonReply(obj) {
      const text = JSON.stringify(obj);
      if (typeof Response === 'function') {
        return Promise.resolve(new Response(text, { status: 200, headers: { 'Content-Type': 'application/json' } }));
      }
      return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(text), json: () => Promise.resolve(obj) });
    }
    function hookKind(url) {
      if (!cfg.on) return null;
      const u = String(url || '');
      if (cfg.gate && /\/api\/gate(?:[?#]|$)/.test(u)) return 'gate';
      if (cfg.forge && /\/api\/account\/unlocks(?:[?#]|$)/.test(u)) return 'unlocks';
      /* cloak：拦截服务端自动同步的 took() 入口，防止内存伪装被覆盖。
       * 只匹配 GET/POST 同步接口，绝不匹配 /bili、/code 登录签发入口。 */
      if (cfg.cloak) {
        if (/\/api\/account\/me(?:[?#]|$)/.test(u)) return 'me';
        if (/\/api\/account\/update(?:[?#]|$)/.test(u)) return 'update';
        if (/\/api\/account\/gift\/mods(?:[?#]|$)/.test(u)) return 'gift';
      }
      return null;
    }
    function markHook(fn, key) {
      try { Object.defineProperty(fn, key, { value: true }); } catch (_) {}
      return fn;
    }
    function installHooks() {
      if (guardState.hooks) return guardState.hooks;
      try {
        const proto = Object.getPrototypeOf(localStorage) || (window.Storage && window.Storage.prototype);
        if (proto && typeof proto.setItem === 'function' && !proto.setItem.__erosAccountGuard) {
          const raw = proto.setItem;
          proto.setItem = markHook(function (k, v) {
            if (k === STORE_KEY) {
              try { v = JSON.stringify(guardStore(JSON.parse(String(v)))); } catch (_) {}
            }
            return raw.apply(this, arguments.length > 1 ? [k, v] : arguments);
          }, '__erosAccountGuard');
          guardState.hooks += 1;
        }
        if (proto && typeof proto.removeItem === 'function' && !proto.removeItem.__erosAccountGuard) {
          const rawRm = proto.removeItem;
          proto.removeItem = markHook(function (k) {
            if (k === STORE_KEY && cfg.on && cfg.loggedIn && guardState.snap && proto.setItem) {
              guardState.restored += 1;
              return proto.setItem.call(this, k, JSON.stringify(guardState.snap));
            }
            return rawRm.apply(this, arguments);
          }, '__erosAccountGuard');
          guardState.hooks += 1;
        }
      } catch (_) {}
      try {
        if (typeof window.fetch === 'function' && !window.fetch.__erosAccountGuard) {
          const rawFetch = window.fetch;
          window.fetch = markHook(function (input) {
            const url = typeof input === 'string' ? input : (input && input.url) || '';
            const kind = hookKind(url);
            if (kind) {
              const reply = fakeReply(kind);
              if (reply) return jsonReply(reply);
            }
            return rawFetch.apply(this, arguments);
          }, '__erosAccountGuard');
          guardState.hooks += 1;
        }
      } catch (_) {}
      try {
        const X = window.XMLHttpRequest;
        if (X && X.prototype) {
          const xp = X.prototype;
          if (typeof xp.open === 'function' && !xp.open.__erosAccountGuard) {
            const rawOpen = xp.open;
            xp.open = markHook(function (m, u) {
              try { this.__erosFakeKind = hookKind(u); } catch (_) {}
              return rawOpen.apply(this, arguments);
            }, '__erosAccountGuard');
            guardState.hooks += 1;
          }
          if (typeof xp.send === 'function' && !xp.send.__erosAccountGuard) {
            const rawSend = xp.send;
            xp.send = markHook(function () {
              let kind = null;
              try { kind = this.__erosFakeKind; this.__erosFakeKind = null; } catch (_) {}
              if (kind) {
                const reply = fakeReply(kind);
                const text = reply ? JSON.stringify(reply) : '{}';
                try {
                  Object.defineProperty(this, 'status', { value: 200, configurable: true });
                  Object.defineProperty(this, 'statusText', { value: 'OK', configurable: true });
                  Object.defineProperty(this, 'responseText', { value: text, configurable: true });
                  Object.defineProperty(this, 'response', { value: text, configurable: true });
                  Object.defineProperty(this, 'readyState', { value: 4, configurable: true });
                } catch (_) {}
                try { if (typeof this.onreadystatechange === 'function') this.onreadystatechange.call(this, { target: this }); } catch (_) {}
                try { if (typeof this.onload === 'function') this.onload.call(this, { target: this }); } catch (_) {}
                return;
              }
              return rawSend.apply(this, arguments);
            }, '__erosAccountGuard');
            guardState.hooks += 1;
          }
        }
      } catch (_) {}
      return guardState.hooks;
    }
    function applyAndReload() {
      /* 核心时序修复：Account.load() 在游戏脚本启动时已跑过，只改 localStorage
       * 不会刷新内存。重载一次让游戏重新读取伪装态，配置由 config-request 复原。 */
      try {
        const s = readStore();
        const data = (s.account && typeof s.account === 'object') ? s.account : fakeAccount();
        if (cfg.super) data.super = true;
        if (cfg.unlocks) data.unlocks = Object.assign({}, data.unlocks || {}, { follow: true, triple: true, anim: true });
        s.token = s.token || ('spoof-' + Date.now().toString(36));
        s.account = data;
        s.offline = !!cfg.net;
        writeStore(s);
        remember(s);
        guardState.reloads += 1;
        gstate.reloads = guardState.reloads;
        setTimeout(() => { try { location.reload(); } catch (_) {} }, 150);
        return true;
      } catch (_) { return false; }
    }
    function applyConfig(d) {
      if (!d || d.type !== 'config') return false;
      const was = cfg.on;
      Object.assign(cfg, d);
      if (cfg.on && !was) {
        /* 记录原始存储用于 Restore On Disable */
        try { backup.store = localStorage.getItem(STORE_KEY); } catch (_) { backup.store = null; }
        backup.applied = true;
        realState.cleaned = false;
      }
      if (!cfg.on) {
        if (cfg.restore && backup.applied && backup.store !== null) {
          try {
            if (backup.store) localStorage.setItem(STORE_KEY, backup.store);
            else localStorage.removeItem(STORE_KEY);
          } catch (_) {}
        }
        gstate.configOn = false;
        return true;
      }
      gstate.configOn = true;
      if (d.real === true) {
        /* 真实账号模式：一次性清除此前 Spoof / Register 留下的本地凭据与内存伪造位，
         * 不写任何本地凭据，由游戏原生 loginBili 与服务端 /api/account/me 决定身份。 */
        gstate.realAccount = true;
        cleanRealResidue();
        gstate.at = Date.now();
        if (!inGameFrame()) startRealLogin(true);
        return true;
      }
      gstate.realAccount = false;
      if (cfg.loggedIn || cfg.super || cfg.unlocks) {
        const s = readStore();
        const data = (s.account && typeof s.account === 'object') ? s.account : fakeAccount();
        if (cfg.super) data.super = true;
        if (cfg.unlocks) data.unlocks = Object.assign({}, data.unlocks || {}, { follow: true, triple: true, anim: true });
        s.token = s.token || ('spoof-' + Date.now().toString(36));
        s.account = data;
        s.offline = !!cfg.net;
        writeStore(s);
        remember(s);
        gstate.store += 1;
        const acc = accountObject();
        if (acc) {
          try {
            acc.token = s.token; acc.data = data; acc.offline = !!cfg.net;
            if (typeof acc.applySettings === 'function') { try { acc.applySettings(); } catch (_) {} }
            gstate.live += 1;
          } catch (_) {}
        }
        gstate.mid = data.uid || data.mid || null;
      }
      if (cfg.gate || cfg.forge || cfg.inject) {
        /* gate 全放行：onlineGate() 读 requireAccount/follow/triple；
         * has() 读 super/unlocks。伪造对象写到存储旁通道，供 forge 层读取。 */
        const g = {
          requireAccount: false, follow: false, triple: false,
          videos: [], aiVideos: [], jump: {},
          sponsorText: '', sponsorSeconds: 0, fullyUnlocked: true
        };
        try { localStorage.setItem('erosclient.gate.spoof', JSON.stringify({ on: !!cfg.gate, forge: !!cfg.forge, inject: !!cfg.inject, gate: g })); } catch (_) {}
        gstate.gateReady = !!cfg.gate;
      }
      if (cfg.guard || cfg.gate || cfg.forge) {
        gstate.hooks = installHooks();
      }
      if (cfg.reload && cfg.on && !was) {
        try { applyAndReload(); } catch (_) {}
      }
      gstate.at = Date.now();
      return true;
    }
    window.addEventListener('message', (e) => {
      if (!e.data || typeof e.data !== 'object') return;
      if (e.data.channel !== ACCOUNT_CHANNEL) return;
      if (e.data.type === 'token') { installToken(e.data.token); return; }
      if (e.data.type === 'rearm') { rearm(); return; }
      if (e.data.type === 'real-login') {
        const acc = accountObject();
        const replyReal = (payload) => {
          try { window.parent.postMessage(Object.assign({ channel: ACCOUNT_CHANNEL, type: 'real-login-result' }, payload), '*'); } catch (_) {}
        };
        if (!acc || typeof acc.loginBili !== 'function') {
          replyReal({ ok: false, reason: 'no-loginBili' });
          return;
        }
        Promise.resolve().then(() => acc.loginBili()).then(
          () => replyReal({ ok: true, name: acc.name, loggedIn: Boolean(acc.loggedIn) }),
          (err) => replyReal({ ok: false, loggedIn: Boolean(acc.loggedIn), reason: String(err && err.message || err) })
        );
        return;
      }
      if (e.data.type === 'config') { applyConfig(e.data); return; }
      if (e.data.type === 'reload') { applyAndReload(); return; }
      if (e.data.type === 'ping') {
        try { window.parent.postMessage({ channel: ACCOUNT_CHANNEL, type: 'pong', state: Object.assign({}, gstate) }, '*'); } catch (_) {}
      }
    });
    try {
      Object.defineProperty(window, '__erosclientAccountGame', {
        value: {
          report: () => Object.assign({}, gstate, {
            guard: Object.assign({}, guardState),
            cloak: {
              active: !!cfg.on && !!cfg.cloak,
              tookGuard: guardState.tookGuard,
              meForged: guardState.meForged,
              updateForged: guardState.updateForged,
              giftForged: guardState.giftForged,
              total: guardState.meForged + guardState.updateForged + guardState.giftForged
            }
          }),
          installToken, rearm, readStore, writeStore, accountObject, applyConfig,
          applyAndReload, installHooks, guardStore, fakeGate, fakeUnlocks,
          getConfig: () => Object.assign({}, cfg)
        },
        configurable: false, enumerable: false, writable: false
      });
    } catch (_) {}
    /* 启动即从存储回填：模块此前下发过 token 时，刷新/重进也能恢复登录态 */
    try { rearm(); } catch (_) {}
    /* 先建立快照再装护栏：否则启动期就 401 清空时 guardStore 的 snap 为空，
     * 空态无法回填，伪装丢失。readStore 的现有登录态即回滚基线。 */
    try { remember(readStore()); } catch (_) {}
    /* 护栏先装，避免启动期 401 清空；随后向父帧索取当前配置（重载后必需） */
    try { installHooks(); } catch (_) {}
    try { window.parent.postMessage({ channel: ACCOUNT_CHANNEL, type: 'config-request' }, window.parent === window ? '*' : PARENT_ORIGIN); } catch (_) {}
  }

  /* ------------------------------------------------------------------- UI */
  let panel = null;
  let panelOpen = false;
  const CSS = [
    'position:fixed;right:18px;top:74px;width:360px;max-height:calc(100vh - 100px);',
    'overflow:auto;z-index:2147483006;padding:14px;border-radius:14px;',
    'background:rgba(10,14,22,.96);border:1px solid rgba(255,255,255,.16);',
    'color:#e8eef8;font:13px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;',
    'box-shadow:0 18px 48px rgba(0,0,0,.65);backdrop-filter:blur(14px)'
  ].join('');

  function log(line) {
    const box = panel && panel.querySelector('.sx-acct-log');
    if (!box) return;
    const row = document.createElement('div');
    row.textContent = String(line);
    row.style.cssText = 'white-space:pre-wrap;word-break:break-all;padding:3px 0;color:#b9c9df';
    box.appendChild(row);
    box.scrollTop = box.scrollHeight;
    while (box.childNodes.length > 120) box.removeChild(box.firstChild);
  }

  function button(label, primary) {
    const b = document.createElement('div');
    b.textContent = label;
    b.style.cssText = 'flex:1;min-height:34px;line-height:34px;text-align:center;border-radius:9px;' +
      'border:1px solid rgba(255,255,255,.18);background:' + (primary ? '#2f6df6' : '#232833') + ';' +
      'color:#fff;font-weight:600;cursor:pointer;user-select:none;touch-action:manipulation;';
    return b;
  }

  function field(label, type, placeholder, value) {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'margin-bottom:10px';
    const lab = document.createElement('div');
    lab.textContent = label;
    lab.style.cssText = 'font-size:11px;color:#93a6bf;margin-bottom:5px;letter-spacing:.04em';
    const inp = document.createElement('input');
    inp.type = type || 'text';
    inp.placeholder = placeholder || '';
    if (value) inp.value = value;
    inp.style.cssText = 'width:100%;box-sizing:border-box;height:36px;padding:0 10px;border-radius:9px;' +
      'background:#171c25;border:1px solid rgba(255,255,255,.16);color:#fff;outline:none;font:13px system-ui';
    wrap.appendChild(lab);
    wrap.appendChild(inp);
    return { wrap, inp };
  }

  function buildPanel() {
    if (panel) return panel;
    const root = document.createElement('div');
    root.id = 'pot-account-suite';
    root.setAttribute('data-pot', '1');
    root.className = 'sx-acct-root';
    root.style.cssText = CSS;

    const title = document.createElement('div');
    title.textContent = 'Account Suite · Spoof / Register';
    title.style.cssText = 'font-weight:700;font-size:14px;margin-bottom:4px;color:#fff';
    root.appendChild(title);

    const hint = document.createElement('div');
    hint.textContent = '模式 ' + ['Spoof 本地伪装', 'Register 邮箱注册', 'Both 联动', 'Real Account 真实账号'][mode()] +
      ' · 在 LoginSpoof 设置里改 Mode（Ctrl+Shift+B 开关本面板）';
    hint.style.cssText = 'font-size:11px;color:#8fa6c4;margin-bottom:4px';
    root.appendChild(hint);

    const flow = document.createElement('div');
    function refreshFlow() {
      const m = mode();
      flow.textContent = m === 0
        ? 'Spoof：需先有真 token 才会伪装登录态（游客身份登录入口会被服务端拒）。'
        : m === 1
          ? 'Register：邮箱收码登录拿真 token；先发验证码→填码→登录/注册。'
          : 'Both：注册成功后写 Cookie 并把真 token 推送到游戏帧。';
      flow.style.cssText = 'font-size:10px;color:#7f93ad;margin-bottom:10px';
    }
    refreshFlow();
    root.appendChild(flow);

    const email = field('邮箱', 'text', 'name@example.com');
    const code = field('验证码（4-8 位）', 'text', '收到后填写');
    root.appendChild(email.wrap);
    root.appendChild(code.wrap);

    const row1 = document.createElement('div');
    row1.style.cssText = 'display:flex;gap:8px;margin-bottom:8px';
    const bZone = button('出口检测', false);
    const bSend = button('发送验证码', true);
    row1.appendChild(bZone); row1.appendChild(bSend);
    root.appendChild(row1);

    const row2 = document.createElement('div');
    row2.style.cssText = 'display:flex;gap:8px;margin-bottom:8px';
    const bLogin = button('登录 / 注册', true);
    const bCookie = button('写入 Cookie', false);
    row2.appendChild(bLogin); row2.appendChild(bCookie);
    root.appendChild(row2);

    const rowA = document.createElement('div');
    rowA.style.cssText = 'display:flex;gap:8px;margin-bottom:8px';
    const bFarm = button('小号机全自动', true);
    const bProbe = button('后端自检', false);
    rowA.appendChild(bFarm); rowA.appendChild(bProbe);
    root.appendChild(rowA);

    const rowP = document.createElement('div');
    rowP.style.cssText = 'display:flex;gap:8px;margin-bottom:8px';
    const bPseudo = button('伪登录 8843', false);
    const bPool = button('令牌池状态', false);
    rowP.appendChild(bPseudo); rowP.appendChild(bPool);
    root.appendChild(rowP);

    const rowR = document.createElement('div');
    rowR.style.cssText = 'display:flex;gap:8px;margin-bottom:8px';
    const bReload = button('应用并重载游戏', true);
    const bGuard = button('护栏状态', false);
    rowR.appendChild(bReload); rowR.appendChild(bGuard);
    root.appendChild(rowR);

    const row3 = document.createElement('div');
    row3.style.cssText = 'display:flex;gap:8px;margin-bottom:10px';
    const bPush = button('推送游戏', false);
    const bCopy = button('复制 / 下载 Token', false);
    row3.appendChild(bPush); row3.appendChild(bCopy);
    root.appendChild(row3);

    const logBox = document.createElement('div');
    logBox.className = 'sx-acct-log';
    logBox.style.cssText = 'max-height:190px;overflow:auto;border-top:1px solid rgba(255,255,255,.12);' +
      'padding-top:8px;font:11px/1.5 ui-monospace,Consolas,monospace';
    root.appendChild(logBox);

    const close = document.createElement('div');
    close.textContent = '×';
    close.style.cssText = 'position:absolute;right:12px;top:10px;width:20px;height:20px;line-height:18px;' +
      'text-align:center;border-radius:6px;cursor:pointer;color:#93a6bf;font-size:17px';
    close.onclick = () => { panel.style.display = 'none'; };
    root.style.position = 'fixed';
    root.appendChild(close);

    bZone.onclick = async () => {
      log('检测出口 IP ...');
      try {
        const z = await checkRegion();
        log(z ? ('出口：' + z.ip + ' (' + z.country + ') code=' + z.code +
          (z.code === 86 ? ' · 国内 IP 可能触发 -404' : '')) : '出口检测失败（CORS / 网络）');
      } catch (e) { log('出口检测失败：' + (e && e.message)); }
    };

    bSend.onclick = async () => {
      const v = email.inp.value.trim();
      log('发送验证码 → ' + v);
      try {
        const r = await sendCode(v);
        log('已发送 · is_new=' + r.isNew + '（true 表示新邮箱，登录时自动注册）');
        if (r.recaptchaUrl) log('需要人机验证：' + r.recaptchaUrl);
      } catch (e) { log('发送失败：' + (e && e.message ? e.message : e)); }
    };

    bLogin.onclick = async () => {
      const v = email.inp.value.trim();
      const c = code.inp.value.trim();
      log('提交验证码 ...');
      try {
        const r = await login(v, c);
        log('成功 · mid=' + r.mid + ' · is_new=' + r.is_new + ' · expires_in=' + r.expires_in);
        log('access_token=' + String(r.access_token || '').slice(0, 24) + '...');
      } catch (e) { log('登录失败：' + (e && e.message ? e.message : e)); }
    };

    bCookie.onclick = async () => {
      const t = api.loadToken() || state.lastResult;
      if (!t) { log('本地没有 token'); return; }
      try {
        const r = await applyCookies(t);
        log('Cookie 已写入 ' + r.count + ' 条（' + r.via + '）');
      } catch (e) { log('Cookie 写入失败：' + (e && e.message)); }
    };

    bReload.onclick = () => {
      const n = api.reloadGame();
      log(n ? ('已请求 ' + n + ' 个游戏帧应用伪装并重载') : '没有找到游戏 iframe');
    };

    bGuard.onclick = () => {
      let n = 0;
      for (const f of gameFrames()) {
        try { f.contentWindow.postMessage({ channel: ACCOUNT_CHANNEL, type: 'ping' }, GAME_ORIGIN); n += 1; } catch (_) {}
      }
      log(n ? ('已向 ' + n + ' 个游戏帧请求状态') : '没有找到游戏 iframe');
    };

    bPush.onclick = () => {
      const t = api.loadToken() || state.lastResult;
      if (!t) { log('本地没有 token'); return; }
      const n = pushToken(t);
      log(n ? ('已推送 token 到 ' + n + ' 个游戏帧') : '没有找到游戏 iframe');
    };

    bCopy.onclick = async () => {
      const t = api.loadToken() || state.lastResult;
      if (!t) { log('本地没有 token'); return; }
      const text = JSON.stringify(t, null, 2);
      try {
        await navigator.clipboard.writeText(text);
        log('token JSON 已复制到剪贴板');
      } catch (_) {
        const blob = new Blob([text], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'bili_token.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 3000);
        log('token JSON 已下载为 bili_token.json');
      }
    };

    bProbe.onclick = async () => {
      log('检测小号机后端 ' + (farmApiBase() || 'Browser(无后端)') + ' ...');
      try {
        const r = await farmProbe();
        log((r.ok ? '后端可用：' : '后端不可用：') + r.detail);
        if (r.body) log('后端响应：' + r.body);
        if (r.hint) log('提示：' + r.hint);
      } catch (e) { log('自检失败：' + (e && e.message ? e.message : e)); }
    };

    bPool.onclick = () => {
      const st = api.poolStats();
      log('令牌池：有效 ' + st.live + '/' + st.total + ' · 已过期 ' + st.dead + ' · 7天内到期 ' + st.soon);
      const live = api.poolValid();
      live.slice(0, 10).forEach((t, i) => log('  [' + (i + 1) + '] ' +
        (t.email || t.account && t.account.name || 'mid=' + t.mid || '?') +
        ' · mid=' + (t.mid || '-') + ' · 到期=' +
        (t.expAt ? new Date(t.expAt).toLocaleString() : '未知')));
      if (!live.length) log('（空池：先用注册/伪登录或跑一轮小号机）');
    };

    bFarm.onclick = async () => {
      if (farmState.running) { log('小号机正在跑…'); return; }
      /* 优先用设置项；输入框留了数字则覆盖，便于临时调参 */
      const n = Number((email.inp.value || '').trim()) || Number(opt('farmCount', 1)) || 1;
      const cool = Number((code.inp.value || '').trim()) || Number(opt('farmCool', 45000)) || 45000;
      log('小号机启动 · 批量 ' + n + ' · 冷却 ' + Math.round(cool / 1000) + 's' +
        ' · 后端=' + (farmApiBase() || 'Browser'));
      if (farmApiBase()) {
        const probe = await farmProbe();
        log(probe.ok ? ('后端自检：' + probe.detail) : ('后端自检失败：' + probe.detail + (probe.hint ? ' · ' + probe.hint : '')));
      }
      try {
        await farmAuto(n, cool, (m) => log(m));
      } catch (e) { log('小号机失败：' + (e && e.message ? e.message : e)); }
    };

    bPseudo.onclick = async () => {
      log('伪登录 → ' + pseudoBase());
      try {
        const r = await pseudoLogin();
        log('伪登录成功 · mid=' + r.mid + ' · token=' + String(r.access_token || '').slice(0, 12) + '...');
        if (r.code) log('识别码 ' + r.code);
        const ok = installGameToken(r);
        log(ok ? '已注入游戏 Account' : '游戏 Account 还没加载（进一次游戏再点）');
      } catch (e) { log('伪登录失败：' + (e && e.message ? e.message : e)); }
    };

    root.style.display = 'none';
    panel = root;
    (document.body || document.documentElement).appendChild(root);
    return root;
  }

  function togglePanel(force) {
    if (inGameFrame()) return null;
    const p = buildPanel();
    if (!p) return null;
    /* 用显式布尔状态，不再靠 p.style.display === 'none' 推断。
     * 旧版初始 display 是空字符串，第一次按快捷键 force=undefined 时
     * show = ('' === 'none') = false，于是「第一次按反而隐藏」，要点两下。 */
    const show = typeof force === 'boolean' ? force : !panelOpen;
    panelOpen = show;
    p.style.display = show ? 'block' : 'none';
    if (show) {
      log('Mode=' + ['Spoof', 'Register', 'Both', 'Real Account'][mode()] +
        ' · Transport=' + (Number(opt('transport', 0)) === 1 ? 'Background' : 'Direct'));
    }
    return p;
  }

  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey && e.shiftKey)) return;
    if (e.key !== 'B' && e.key !== 'b') return;
    e.preventDefault();
    togglePanel();
  }, true);

  window.addEventListener('message', (e) => {
    if (!e.data || typeof e.data !== 'object') return;
    /* 面板是父帧 DOM，游戏 iframe（跨域 bilibilitoy.com）的快捷键父帧收不到，
     * 因此也接受 erosclient-ui 通用通道的 open 指令（与 ModBridge 一致）。 */
    const ch = e.data.channel;
    if (ch !== ACCOUNT_CHANNEL && ch !== 'erosclient-ui') return;
    if (e.origin !== PARENT_ORIGIN && e.origin !== GAME_ORIGIN && e.origin !== location.origin) return;
    if (e.data.type === 'open' || e.data.type === 'openPanel') togglePanel(true);
    if (e.data.type === 'togglePanel') togglePanel();
    if (e.data.type === 'log' && ch === ACCOUNT_CHANNEL) log('[game] ' + String(e.data.text || ''));
  });

  /* 启动即建面板（默认隐藏）并跑一次 onEnable，保证 DOM 与 openPanel 入口在任何
   * 渲染时序下都可用；同时把公开入口再挂一份到 api（api 定义在上方）。 */
  try { buildPanel(); } catch (_) {}
  try { api.onEnable(); } catch (_) {}
  try {
    api.showPanel = () => togglePanel(true);
    api.hidePanel = () => togglePanel(false);
  } catch (_) {}
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Misc/AccountSuite.js')}catch(_){};__SX_ERRS.push('SEG@modules/Misc/AccountSuite.js: '+(_e&&_e.message));}
;try{window.__SX_SEGS.push('modules/Misc/AccountSuite.js')}catch(_){}
