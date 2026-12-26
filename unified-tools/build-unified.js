/* 从 erosclient-unified/src 构建 ErosClient v1.9.28 全部产物。
 *
 * v1.9.28 相比 1.9.27 的构建变化：
 *   1. UI / game bundle 改成「按 segments.json 全量重拼」，不再往旧 bundle 里追加代码。
 *      追加式注入只能带新文件，源码里已经合并掉的重复模块（Radar/ESP/两个 Aura …）
 *      会原样留在旧 bundle 里，等于没合并。
 *   2. 合并后的断言写进 verify-unified.js：同名模块只能出现一次。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

// 仓库根 = 本文件所在目录的上一级。以前这里写死 H:/Opencode/Workspace/1，
// clone 到别处就构建不了，上 GitHub 必须先改掉。
const C = require('./lib/config');

const ROOT = C.ROOT;
const UNIFIED = C.UNIFIED;
const SRC = C.SRC;
const TOOLS = C.TOOLS;

const SEGS = C.SEGS;

/* 版本号单一来源：统一配置模块（segments.json，可被 EROSCLIENT_VERSION 覆盖）。
 * 改版本只改 segments.json 一处，build/verify/smoke 一起跟。 */
const VERSION = C.VERSION;

const OUT = C.OUT;
// 扩展骨架（manifest + 字体/纹理等二进制资源）不进仓库：
//   EROSCLIENT_BASE 指到任意一版解包后的扩展目录即可，默认 erosclient-<base>。
const BASE = process.env.EROSCLIENT_BASE || path.join(ROOT, 'erosclient-' + (SEGS.base || '1.9.27'));
const TMP = path.join(require('os').tmpdir(), 'erosclient_build_' + VERSION.replace(/\./g, ''));
// Python 只用来打 zip（保持与历史产物一致的压缩参数），可用 PYTHON 覆盖
const PY = process.env.PYTHON || 'python';
const ZIPPY = path.join(__dirname, 'zip-dir.py');

// 增量目录（旧版本名的那份）补进根目录的文件，构建结束时打进 build-manifest.json 便于核对
const MERGED = [];

/* 合并后独立投放文件由 12 个收拢为 5 个（扩展包内文件数同样下降）：
 *   - modules/account-bundle.js / modules/extra-bundle.js 替代原 11 个 modules/*
 *   - extension/erosclient-altkey-deep.js 替代原 altkey + deep
 *   - page-injector / ext-bridge 为 MV2 MAIN world 注入桥，必须独立投放 */
const STANDALONE = [
  'modules/account-bundle.js',
  'modules/extra-bundle.js',
  'extension/erosclient-altkey-deep.js',
  'extension/page-injector.js',
  'extension/ext-bridge.js'
];

function mkdir(p) { fs.mkdirSync(p, { recursive: true }); }
function rm(p) { if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true }); }
function read(p) { return fs.readFileSync(p, 'utf8'); }
function write(p, s) { mkdir(path.dirname(p)); fs.writeFileSync(p, s, 'utf8'); }
function src(p) { return read(path.join(SRC, p)); }
function zip(dir, out) { execFileSync(PY, [ZIPPY, dir, out], { stdio: 'inherit' }); }
function unzip(zipPath, dest) {
  mkdir(dest);
  execFileSync('unzip', ['-q', '-o', zipPath, '-d', dest], { stdio: 'inherit' });
}

const userOrder = SEGS.userscript;
const gameOrder = SEGS.game;
const uiOrder = SEGS.ui;

/* ------------------------------------------------------------ userscript */
function buildUserscript(mobile) {
  let s = src('_preamble.js');
  s = s.replace(/^\/\/ @version\s+.*$/m, '// @version        ' + VERSION);

  if (mobile) {
    s = s.replace(/^\/\/ @name\s+.*$/m, '// @name         ErosClient Mobile - PotatoEpic');
    s = s.replace(/^\/\/ @description.*$/m,
      '// @description  手机版（Via / 触屏浏览器）· viewport 引导 · 触摸优化 · 账号双模式 · 深水包 · ACF v2 自检');
    /* 移动端引导层：viewport / 平台强信号 / 触摸手势。
     * 插在顶层 IIFE 去重标记之后、加固层之前，document-start 尽早生效。
     * 桌面脚本不含此段——这是 Mobile 变体与桌面变体的实质差异。 */
    const boot = src('_mobile-bootstrap.js');
    const anchor = 'window.__EROSCLIENT_TOP = true;';
    if (s.indexOf(anchor) < 0) throw new Error('preamble anchor not found for mobile bootstrap');
    s = s.replace(anchor, anchor + '\n\n  /* ---- ErosClient 移动端引导层（仅 Mobile 变体）---- */\n  ' + boot);
  } else {
    s = s.replace(/^\/\/ @description.*$/m,
      '// @description  PotatoEpic 统一源码版 · 账号双模式 · 深水包 · 模块合并重写 · ACF v2 自检');
  }

  return s + userOrder.map(src).join('');
}

/* ---------------------------------------------------------------- bundles */
function bundleBody(paths) {
  const chunks = [];

  for (const p of paths) {
    let s = src(p);
    s = s.replace(/^;window\.__SXSEG='[^']+';\s*\n?/, '');
    s = s.replace(/^;try\{window\.__SX_SEGS\.push\('[^']+'\)\}catch\(_\)\{\}\s*$/gm, '');
    if (!/^\/\* ={3,}/.test(s)) s = '/* ===== ' + p + ' ===== */\n' + s;
    chunks.push(s.trimEnd() + '\n');
  }

  return chunks.join('\n');
}

/* --------------------------------------------------------------- manifest */
/* 四套扩展包面向不同运行时，旧版全部沿用同一份 1.9.27 MV3 骨架，导致：
 *   - firefox：about:debugging 临时载入时禁用 service_worker，报
 *     "background.service_worker is currently disabled. Add background.scripts."；
 *   - mv2：manifest_version=2 却残留 MV3 键（action / host_permissions /
 *     world:"MAIN" / 对象式 web_accessible_resources），安装校验失败；
 *   - mobile：Via 等移动浏览器仅支持 MV2，MV3 service_worker 无法加载；
 *   - chrome：manifest 指向 320B 的 stub background.js，cookie bridge 未启用。
 * 这里按目标运行时生成严格合法的 manifest；MV2 三端统一走 MAIN world 注入桥。 */
function normalizeManifest(j, variant) {
  const mv2 = variant !== 'chrome';
  const add = ['https://passport.bilibili.com/*', 'https://api.bilibili.com/*', 'http://127.0.0.1:8844/*'];
  const hp = Array.isArray(j.host_permissions) ? j.host_permissions.slice() : [];
  for (const h of add) if (!hp.includes(h)) hp.push(h);
  const perms = Array.isArray(j.permissions) ? j.permissions.slice() : [];
  if (!perms.includes('cookies')) perms.push('cookies');

  if (mv2) {
    j.manifest_version = 2;
    if (j.action) {
      j.browser_action = Object.assign({}, j.action);
      delete j.action;
    }
    for (const h of hp) if (!perms.includes(h)) perms.push(h);
    delete j.host_permissions;
    j.background = { scripts: ['background-360-mv2.js'], persistent: false };
    const war = [];
    for (const item of (Array.isArray(j.web_accessible_resources) ? j.web_accessible_resources : [])) {
      const list = typeof item === 'string' ? [item]
        : (item && Array.isArray(item.resources) ? item.resources : []);
      for (const r of list) if (!war.includes(r)) war.push(r);
    }
    for (const r of ['extension/ext-bridge.js', '__bundle-ui.js', '__bundle-game.js']) {
      if (!war.includes(r)) war.push(r);
    }
    j.web_accessible_resources = war;
    j.content_scripts = (Array.isArray(j.content_scripts) ? j.content_scripts : []).map((cs) => {
      const out = Object.assign({}, cs);
      delete out.world;
      out.js = ['extension/page-injector.js'];
      return out;
    });
  } else {
    j.manifest_version = 3;
    if (!hp.includes('https://*.bilibilitoy.com/*')) hp.push('https://*.bilibilitoy.com/*');
    j.host_permissions = hp;
    j.background = { service_worker: 'background-360.js' };
    for (const cs of (j.content_scripts || [])) {
      if (Array.isArray(cs.js) && cs.js.includes('__bundle-ui.js')) cs.world = 'MAIN';
    }
    /* Windows Chrome：游戏实际跑在 bilibilitoy.com 的跨域 iframe 中，
     * 若只匹配 bilibili.com，__bundle-game.js 根本不会注入游戏帧，
     * 于是 GodMode 开了但 G 键监听、CreativeScreen 直开全部缺席。
     * 单独给游戏帧注入 game bundle，避免 __bundle-ui.js 二次注入重复建 UI。 */
    const gameFrame = {
      matches: ['https://www.bilibilitoy.com/toy/potatoepic/*'],
      js: ['__bundle-game.js'],
      run_at: 'document_start',
      all_frames: true,
      world: 'MAIN'
    };
    const has = (j.content_scripts || []).some((cs) =>
      Array.isArray(cs.matches) && cs.matches.includes(gameFrame.matches[0])
      && Array.isArray(cs.js) && cs.js.includes('__bundle-game.js'));
    if (!has) j.content_scripts = (j.content_scripts || []).concat([gameFrame]);
  }
  j.permissions = perms;
  j.version = VERSION;
  return j;
}
function patchManifest(text, variant) {
  let j;
  try { j = JSON.parse(text); } catch (_) { return text; }
  return JSON.stringify(normalizeManifest(j, variant), null, 2) + '\n';
}

const COOKIE_BRIDGE = `
// ErosClient cookie bridge —— AccountSuite 的 Cookie 写入通道
(function () {
  if (self.__erosCookieBridge) return;
  self.__erosCookieBridge = true;
  var api = (typeof chrome !== 'undefined' && chrome.cookies)
    ? chrome.cookies
    : ((typeof browser !== 'undefined' && browser.cookies) ? browser.cookies : null);
  function reply(res, obj) { try { res(obj); } catch (e) {} }
  // 后台 HTTP 转发：Register 模式的 Background transport 必须走这里，
  // 页面直发 passport.bilibili.com 会被 CORS 拦；本地 8844 后端会被混合内容拦。
  function httpBridge(msg, res) {
    var url = String(msg.url || '');
    var method = String(msg.method || 'GET');
    var body = (msg.body === undefined || msg.body === null) ? undefined : String(msg.body);
    if (!/^https?:\\/\\//.test(url)) { reply(res, { ok: false, error: 'bad url' }); return true; }
    var init = {
      method: method,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Referer': 'https://passport.bilibili.com/' },
      credentials: 'include'
    };
    if (method !== 'GET' && body !== undefined) init.body = body;
    try {
      var p = (typeof fetch === 'function') ? fetch(url, init) : Promise.reject(new Error('no fetch'));
      p.then(function (r) { return r.text(); })
        .then(function (text) { reply(res, { ok: true, text: text }); })
        .catch(function (e) { reply(res, { ok: false, error: String(e && e.message || e) }); });
    } catch (e) {
      reply(res, { ok: false, error: String(e && e.message || e) });
    }
    return true;
  }
  function listener(msg, sender, res) {
    if (!msg) return false;
    if (msg.type === 'erosclient-bili-http') return httpBridge(msg, res);
    /* Real Account 模式：读取浏览器已登录的 B 站 Cookie，交给游戏原生 loginBili 握手 */
    if (msg.type === 'erosclient-cookie-get') {
      var dom = String(msg.domain || '.bilibili.com');
      var url = 'https://' + dom.replace(/^\\.+/, '') + '/';
      if (!api || !api.getAll) { reply(res, { ok: false, cookies: [] }); return true; }
      api.getAll({ url: url }, function (list) {
        var out = [];
        for (var i = 0; i < (list || []).length; i += 1) {
          var c = list[i];
          if (!c || !c.name) continue;
          out.push({ name: c.name, value: c.value, domain: c.domain, path: c.path, secure: !!c.secure });
        }
        reply(res, { ok: true, cookies: out });
      });
      return true;
    }
    if (msg.type !== 'erosclient-cookie-set') return false;
    if (!api || !api.set) { reply(res, { ok: false, count: -1 }); return false; }
    var cookies = Array.isArray(msg.cookies) ? msg.cookies : [];
    var domains = Array.isArray(msg.domains) && msg.domains.length ? msg.domains : ['.bilibili.com'];
    var count = 0;
    var jobs = [];
    for (var i = 0; i < cookies.length; i += 1) {
      var c = cookies[i];
      if (!c || !c.name || !c.value) continue;
      var url = 'https://' + String(domains[0]).replace(/^\\.+/, '') + '/';
      var data = { url: url, name: c.name, value: c.value, path: '/', secure: Boolean(c.secure) };
      if (c.expires) data.expirationDate = Number(c.expires);
      if (domains.length > 1) data.domain = domains[0];
      jobs.push(new Promise(function (resolve) {
        api.set(data, function () { count += 1; resolve(); });
      }));
    }
    Promise.all(jobs).then(function () { reply(res, { ok: true, count: count }); });
    return true;
  }
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener(listener);
  } else if (typeof browser !== 'undefined' && browser.runtime && browser.runtime.onMessage) {
    browser.runtime.onMessage.addListener(listener);
  }
})();
`;

function patchBackground(s) {
  /* 小号机后端在 127.0.0.1:8844：扩展后台有 host_permissions，页面直发会被混合内容/CORS 拦。
   * COOKIE_BRIDGE 同时提供 erosclient-cookie-set（写 Cookie）与 erosclient-bili-http
   * （Register 模式 Background transport 的 HTTP 转发）——后者原项目漏实现，导致
   * Register 两条路都不通：Background 无 handler、Direct 被 CORS 拦。 */
  s = s.replace("if (!ALLOW.includes(url)) {",
    "if (!ALLOW.includes(url)" +
    " && !/^http:\\/\\/127\\.0\\.0\\.1:8844\\/api\\/bili\\//.test(url)" +
    " && !/^https:\\/\\/passport\\.bilibili\\.com\\/x\\/passport-login\\//.test(url)) {");
  s = s.replace("headers: { 'Content-Type': 'application/x-www-form-urlencoded' },",
    "headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Referer': 'https://passport.bilibili.com/' },");
  if (s.indexOf('erosclient-bili-http') >= 0) return s;
  return s + '\n' + COOKIE_BRIDGE;
}
function walk(dir, cb) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walk(p, cb); else cb(p);
  }
}

/* ------------------------------------------------------------------ main */
function main() {
  rm(TMP); rm(OUT); mkdir(TMP); mkdir(OUT);

  write(path.join(OUT, 'ErosClient-v' + VERSION + '.user.js'), buildUserscript(false));
  write(path.join(OUT, 'ErosClient-v' + VERSION + '-Mobile.user.js'), buildUserscript(true));

  const variants = ['chrome', 'firefox', 'mobile', 'mv2'];

  for (const v of variants) {
    const dest = path.join(TMP, v);
    rm(dest);
    unzip(path.join(BASE, 'Solstice-v1.9.27-' + v + '.zip'), dest);

    // 基础包带了两份顶层目录，成因是历史上「叠加式打包」：
    //   Solstice-v1.9.24-<v>/  完整扩展（40 个文件，含 manifest.json）
    //   Solstice-v1.9.25-<v>/  只是这一版新增/改动的文件（21 个，无 manifest）
    // 后来的 1.9.25/1.9.26/1.9.27 包都是「上一版整包 + 新版增量目录」同时打进去，
    // 所以每版解压都能看到两个旧版本名。
    // 以前这里只留带 manifest 的目录、把另一份直接删掉，结果 cookie-writer.html/js、
    // protocol.js、token-login.js、Seed2Item.html、rise/* 全被丢掉，而 manifest 的
    // web_accessible_resources 还在引用 cookie-writer —— 装上去就是个坏包。
    // 正确做法是按增量语义「叠加」：manifest 目录作根，其余目录里的文件补进去。
    const top = 'ErosClient-v' + VERSION + '-' + v;
    const dirs = fs.readdirSync(dest)
      .filter((n) => fs.statSync(path.join(dest, n)).isDirectory())
      .sort();

    if (dirs.length) {
      const keep = dirs.find((n) => fs.existsSync(path.join(dest, n, 'manifest.json'))) || dirs[dirs.length - 1];
      const keepRoot = path.join(dest, keep);

      for (const n of dirs) {
        if (n === keep) continue;

        const overlay = path.join(dest, n);
        const added = [];

        walk(overlay, (p) => {
          const rel = path.relative(overlay, p);
          const target = path.join(keepRoot, rel);

          fs.mkdirSync(path.dirname(target), { recursive: true });
          // 根目录那份是完整扩展，增量只补它没有的文件；同名文件以根目录为准。
          if (!fs.existsSync(target)) {
            fs.copyFileSync(p, target);
            added.push(rel);
          }
        });

        rm(overlay);

        if (added.length) {
          console.log('  overlay ' + v + ' <- ' + n + ': +' + added.length + ' file(s)');
          MERGED.push({ variant: v, from: n, files: added });
        }
      }

      if (keep !== top) {
        fs.renameSync(keepRoot, path.join(dest, top));
      }
    }

    const files = [];
    walk(dest, (p) => files.push(p));

    const roots = new Set();

    for (const p of files) {
      const base = path.basename(p);

      if (base === 'manifest.json') {
        write(p, patchManifest(read(p), v));
        roots.add(path.dirname(p));
      } else if (base === 'background-360.js' || base === 'background-360-mv2.js') {
        write(p, patchBackground(read(p)));
      } else if (base === '__bundle-ui.js') {
        write(p, bundleBody(uiOrder));
      } else if (base === '__bundle-game.js') {
        write(p, bundleBody(gameOrder));
      }
    }

    for (const r of roots) {
      for (const rel of STANDALONE) {
        write(path.join(r, rel), src(rel));
      }

      /* Rise UI 引擎资源（vendor/rise）：用 LoHJG/rise-potatoepic v2.0.0 的完整
       * 引擎覆盖 1.9.27 骨架里那份旧版。包含 app.js / interface.js / imgui.js /
       * wasm loader / 5 个字体 / 39 套主题 / flags、keycolors 数据。
       * 只覆盖资源，不改动 manifest（骨架已声明 web_accessible_resources: rise/*）。 */
      const riseVendor = path.join(UNIFIED, 'vendor', 'rise');
      const riseDest = path.join(r, 'rise');
      if (fs.existsSync(riseVendor)) {
        mkdir(riseDest);
        (function walkRise(dir) {
          for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
            const from = path.join(dir, ent.name);
            const to = path.join(riseDest, path.relative(riseVendor, from));
            if (ent.isDirectory()) { mkdir(to); walkRise(from); }
            else if (fs.statSync(from).size) fs.copyFileSync(from, to);
          }
        })(riseVendor);
      }
    }

    zip(dest, path.join(OUT, 'ErosClient-v' + VERSION + '-' + v + '.zip'));
  }

  const allDir = path.join(TMP, 'all');
  mkdir(allDir);

  for (const v of variants) {
    fs.copyFileSync(path.join(OUT, 'ErosClient-v' + VERSION + '-' + v + '.zip'),
      path.join(allDir, 'ErosClient-v' + VERSION + '-' + v + '.zip'));
  }

  zip(allDir, path.join(OUT, 'ErosClient-v' + VERSION + '-All.zip'));

  /* 只有构建版本 == 版本源(segments.json)时，才更新源目录里的 build-manifest.json。
   * 用 --version 构建测试/历史版本时不得污染这份正式版本记录。 */
  if (VERSION === C.SEGS.version) {
    write(path.join(UNIFIED, 'tools', 'build-manifest.json'), JSON.stringify({
      version: VERSION, userscript: userOrder, game: gameOrder, ui: uiOrder, merged: MERGED
    }, null, 2) + '\n');
  }

  /* 文档放进产物目录：OUT 每次构建都会重建，所以文档的正本放在 erosclient-docs/，
     这里每次拷一份过去，避免改完文档又被下一次构建删掉。 */
  const DOCS = path.join(ROOT, 'erosclient-docs');

  if (fs.existsSync(DOCS)) {
    for (const name of fs.readdirSync(DOCS)) {
      if (!/\.md$/i.test(name)) continue;
      // 产物目录里放全套文档：仅带版本号的那份以前会漏掉 服务端权威面 / 游戏接口地图
      fs.copyFileSync(path.join(DOCS, name), path.join(OUT, name));
    }
  }

  console.log('BUILD OK ' + VERSION);
  console.log('userscript segments:', userOrder.length);
  console.log('game segments:', gameOrder.length, 'ui segments:', uiOrder.length);
}

try { main(); } catch (e) { console.error('BUILD FAIL', e); process.exit(1); }
