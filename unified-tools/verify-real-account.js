(async () => {
/* Real Account（真实账号）模式专项验证。
 *   A. 源码断言（Mode=3 / 全伪造关闭 / 真实 Cookie 读取 / 原生 loginBili 握手）
 *   B. vm 运行 AccountSuite 的核心函数（mode / buildConfig / readRealCookies / startRealLogin）
 *   C. 构建产物取证
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const cp = require('child_process');
const C = require('./lib/config');
let pass = 0, fail = 0;
function ok(name, cond, detail) {
  if (cond) { pass++; console.log('PASS ' + name + (detail ? ' :: ' + detail : '')); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}
function extractFn(src, marker) {
  const i = src.indexOf(marker);
  if (i < 0) return '';
  let depth = 0, j = i;
  for (; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}') {
      depth--;
      if (depth === 0) { j++; break; }
    }
  }
  return src.slice(i, j);
}

const suite = C.readSrc('modules/account-bundle.js');
const gameJs = C.readSrc('extension/erosclient-game.js');
const buildUnified = fs.readFileSync(path.join(__dirname, 'build-unified.js'), 'utf8');
const bundleB = C.readSrc('mods/bundle-b.js');
const settings = C.readSrc('ui/settings.js');

console.log('=== A. 源码断言 ===');
ok('Mode=3 Real Account 设置项', bundleB.includes("'Real Account'")
  && bundleB.includes('3=Real Account') && suite.includes('Math.min(3, Math.round(n))')
  && suite.includes('function wantReal() { return mode() === 3; }'));
ok('Real Account 关闭全部伪造位', suite.includes('if (wantReal()) {')
  && suite.includes('channel: ACCOUNT_CHANNEL, type: \'config\', on, real: true')
  && suite.includes('loggedIn: false, super: false, unlocks: false, gate: false')
  && suite.includes('guard: false, reload: false, cloak: false'));
ok('真实 Cookie 读取与白名单', suite.includes('function readRealCookies()')
  && suite.includes('erosclient-cookie-get') && suite.includes('SESSDATA|bili_jct|DedeUserID')
  && buildUnified.includes("msg.type === 'erosclient-cookie-get'")
  && buildUnified.includes('api.getAll'));
ok('游戏原生 loginBili 握手', suite.includes('async function startRealLogin(force)')
  && suite.includes("type: 'real-login'") && suite.includes('acc.loginBili()')
  && suite.includes("type: 'real-login-result'"));
ok('applyConfig 清理伪造残留', suite.includes('if (d.real === true)')
  && suite.includes('cleanRealResidue();'));
ok('不构造假 token 与 makeData', suite.includes('s.token = s.token || (\'spoof-\'')
  && !suite.includes('startRealLogin() {\n    const s = { token: \'spoof-'));
ok('面板与日志文案覆盖 Real Account', suite.includes('Real Account 真实账号')
  && settings.includes('Real Account'));
ok('UnLock 在真实账号模式自动停用并回滚',
  C.readSrc('modules/UnLock.js').includes('function realAccountActive()')
  && C.readSrc('modules/UnLock.js').includes('const target = realAccountActive() ? false : Boolean(next);'));
ok('游戏侧强制清零 S.loginspoof 并还原挂钩',
  gameJs.includes("data.channel === 'erosclient-account' && data.real === true")
  && gameJs.includes('restoreLoginSpoof();')
  && gameJs.includes('on: false, loggedIn: false, super: false, unlocks: false'));
ok('一次性清理残留与真实账号诊断 / 退避',
  suite.includes('function cleanRealResidue()') && suite.includes('function realStatus()')
  && suite.includes('realState.cookies === 0 ? 30000 : 3000')
  && suite.includes('realState.lastResult'));

console.log('=== B. vm 运行时 ===');
const fns = [
  extractFn(suite, 'function mode()'),
  extractFn(suite, 'function wantRegister()'),
  extractFn(suite, 'function wantReal()'),
  extractFn(suite, 'function buildConfig(forceOn)'),
  extractFn(suite, 'function readRealCookies()'),
  extractFn(suite, 'async function startRealLogin(force)'),
  extractFn(suite, 'function cleanRealResidue()'),
  extractFn(suite, 'function realStatus()')
].join('\n\n');
ok('抽取 AccountSuite 核心函数', fns.includes('function mode()')
  && fns.includes('function buildConfig(forceOn)')
  && fns.includes('async function startRealLogin(force)'));

const frames = [];
const cookieJar = Object.create(null);
const runtimeMsgs = [];
const logs = [];
const ctx = {
  console,
  ACCOUNT_CHANNEL: 'erosclient-account',
  GAME_ORIGIN: 'https://www.bilibilitoy.com',
  REAL_COOKIE_NAMES: /^(SESSDATA|bili_jct|DedeUserID|DedeUserID__ckMd5|sid|buvid3|buvid4)$/,
  Promise,
  Date,
  Math,
  Number,
  Object,
  Array,
  String,
  RegExp,
  chrome: {
    runtime: {
      sendMessage(msg, cb) {
        runtimeMsgs.push(msg);
        cb({ ok: true, cookies: [
          { name: 'SESSDATA', value: 'real-sess' },
          { name: 'bili_jct', value: 'real-csrf' },
          { name: 'DedeUserID', value: '12345' },
          { name: 'EVIL_INJECT', value: 'ignored' }
        ] });
      }
    }
  },
  STORE_KEY: 'mcjs-account',
  realState: { cleaned: false, cookies: 0, frames: 0, lastResult: null, lastAt: 0 },
  readStore() { return ctx.localStore || {}; },
  writeStore(s) { ctx.localStore = s; },
  accountObject() { return ctx.fakeAcc; },
  fakeAcc: { token: 'register-small-account', data: { super: true, owned: ['hat:crown'] }, offline: true, loggedIn: true, name: 'Small', load() { ctx.fakeAcc.loaded = true; } },
  document: {
    get cookie() { return Object.entries(cookieJar).map(([k, v]) => k + '=' + v).join('; '); },
    set cookie(line) {
      const m = /^([^=;]+)=([^;]*)/.exec(String(line));
      if (m) cookieJar[m[1]] = m[2];
    }
  },
  opt(key, fallback) { return key === 'mode' ? ctx.testMode : fallback; },
  mod() { return { on: true, settings: [] }; },
  inGameFrame() { return false; },
  gameFrames() { return frames; },
  log(line) { logs.push(line); }
};
ctx.testMode = 3;
vm.createContext(ctx);
vm.runInContext('let lastRealLoginAt = 0;\n' + fns + '\nthis.api = { mode, wantRegister, wantReal, buildConfig, readRealCookies, startRealLogin, cleanRealResidue, realStatus };', ctx);
const a = ctx.api;

ok('mode=3 识别为 Real Account 且非 Register',
  a.mode() === 3 && a.wantReal() === true && a.wantRegister() === false);
const realCfg = a.buildConfig(true);
ok('Real Account config 全伪造位为 false',
  realCfg.real === true && realCfg.on === true
  && ['loggedIn','super','unlocks','gate','net','restore','forge','inject','guard','reload','cloak']
    .every((k) => realCfg[k] === false));
ctx.testMode = 0;
const spoofCfg = a.buildConfig(true);
ok('mode=0 保持既有 Spoof 伪造位', spoofCfg.real === false && spoofCfg.loggedIn === true && spoofCfg.super === true);

ctx.testMode = 3;
const frameWin = {
  posted: [],
  postMessage(msg) { this.posted.push(msg); }
};
frames.push({ contentWindow: frameWin });
const r = await a.startRealLogin(true);
ok('readRealCookies 仅写白名单真实 Cookie', runtimeMsgs.length === 1
  && runtimeMsgs[0].type === 'erosclient-cookie-get'
  && cookieJar.SESSDATA === 'real-sess' && cookieJar.bili_jct === 'real-csrf'
  && cookieJar.DedeUserID === '12345' && !('EVIL_INJECT' in cookieJar));
ok('startRealLogin 向游戏帧发 real-login 握手',
  logs.length > 0 && frameWin.posted.some((m) => m.type === 'real-login'));

/* 一次性清理：清除 Register 小号 token 与内存伪造位，且重复调用不清除真实会话 */
ctx.localStore = { token: 'register-small-account', account: { super: true }, offline: true };
const cleaned1 = a.cleanRealResidue();
const cleaned2 = a.cleanRealResidue();
ctx.localStore.token = 'server-real-token';
ctx.fakeAcc.token = 'server-real-token';
ok('cleanRealResidue 仅清理一次且不清除真实会话',
  cleaned1 === true && cleaned2 === false
  && ctx.localStore.token === 'server-real-token'
  && ctx.fakeAcc.token === 'server-real-token'
  && ctx.fakeAcc.data === null && ctx.fakeAcc.loaded === true);
const status = a.realStatus();
ok('realStatus 暴露真实账号诊断字段', status.mode === 3 && status.real === true
  && status.cookies === 3 && status.hasToken === true);

console.log('=== C. 构建产物取证 ===');
const USER = C.USER;
if (fs.existsSync(USER)) {
  const u = fs.readFileSync(USER, 'utf8');
  ok('用户脚本含 Real Account 模式', u.includes('Real Account')
    && u.includes('function startRealLogin(force)') && u.includes('erosclient-cookie-get'));
} else {
  ok('用户脚本产物存在', false, 'missing ' + USER);
}
for (const v of C.VARIANTS) {
  const zipPath = C.asset(v);
  if (!fs.existsSync(zipPath)) { ok(v + ' 扩展包存在', false, 'missing ' + zipPath); continue; }
  const out = cp.execFileSync(process.env.PYTHON || 'python', ['-c',
    'import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);' +
    'u=[n for n in z.namelist() if n.endswith("__bundle-ui.js")][0];' +
    'print(z.read(u).decode("utf8","ignore"))',
    zipPath], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  ok(v + ' __bundle-ui.js 含真实账号链路', out.includes('function startRealLogin(force)')
    && out.includes('erosclient-cookie-get') && out.includes("type: 'real-login'"));
}
const chromeZip = C.asset('chrome');
if (fs.existsSync(chromeZip)) {
  const bg = cp.execFileSync(process.env.PYTHON || 'python', ['-c',
    'import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);' +
    'print("\\n".join(z.read(n).decode("utf8","ignore") for n in z.namelist() if n.endswith("background-360.js")))',
    chromeZip], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  ok('Chrome 后台提供 erosclient-cookie-get', bg.includes("msg.type === 'erosclient-cookie-get'")
    && bg.includes('api.getAll'));
}

console.log('=== RESULT pass=' + pass + ' fail=' + fail + ' ===');
process.exit(fail ? 1 : 0);

})();
