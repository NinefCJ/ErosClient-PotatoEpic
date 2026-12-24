/* 后台桥接运行时验证（javascript-testing-patterns）
 *
 * 把 build-unified.js 里的 COOKIE_BRIDGE 原样抽出来，在 vm 沙箱里用 mock chrome
 * 真实注册 listener 并发送消息，验证 erosclient-bili-http / erosclient-cookie-set
 * 两个 handler 的行为，而不是只做源码字符串匹配。
 */
'use strict';
const C = require('./lib/config');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let fails = 0, passes = 0;
function ok(name, cond, detail) {
  if (cond) { passes++; console.log('PASS ' + name + (detail ? ' :: ' + detail : '')); }
  else { fails++; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}
const ROOT = path.resolve(__dirname, '..');
const buildSrc = fs.readFileSync(path.join(ROOT, 'unified-tools/build-unified.js'), 'utf8');

const start = buildSrc.indexOf('const COOKIE_BRIDGE = `');
const end = buildSrc.indexOf('`;', start);
if (start < 0 || end < 0) { console.error('未找到 COOKIE_BRIDGE 定义'); process.exit(2); }
const templateSrc = buildSrc.slice(start + 'const COOKIE_BRIDGE = `'.length, end);
/* 关键：必须验证模板字符串求值后的真实产物，直接跑原始字面量会漏掉 \\/ 少转义的 bug */
const evalCtx = vm.createContext({});
let bridge;
try { bridge = vm.runInContext('`' + templateSrc + '`', evalCtx); }
catch (e) { console.error('COOKIE_BRIDGE 模板求值失败: ' + e.message); process.exit(2); }
try { new vm.Script(bridge); }
catch (e) { console.error('COOKIE_BRIDGE 产物语法错误: ' + e.message); process.exit(2); }

console.log('=== A. 静态接线 ===');
ok('产物语法有效', true);
ok('正则未被注释吞掉', bridge.includes('/^https?:\\/\\//.test(url)'));
ok('cookie 域名正则有效', bridge.includes("replace(/^\\.+/, '')"));
ok('bridge 含 bili-http handler', bridge.indexOf("msg.type === 'erosclient-bili-http'") >= 0);
ok('bridge 含 cookie-set handler', bridge.indexOf("msg.type !== 'erosclient-cookie-set'") >= 0);
ok('Referer 头正确', bridge.includes("'Referer': 'https://passport.bilibili.com/'"));
ok('credentials include', bridge.includes("credentials: 'include'"));
ok('返回字段是 text', bridge.includes('reply(res, { ok: true, text: text })'));

/* ---------- 沙箱 ---------- */
function boot(opts) {
  opts = opts || {};
  const calls = { fetch: [], cookieSet: [], replies: [] };
  let listener = null;
  const sandbox = {
    console, Promise, Boolean, String, Number, Array, Object, RegExp, Error, Math, JSON, setTimeout,
    fetch: opts.omitFetch ? undefined : (opts.fetch || function (url, init) {
      calls.fetch.push({ url, init });
      return Promise.resolve({ status: 200, text: () => Promise.resolve('{"code":0,"data":{}}') });
    }),
    chrome: {
      runtime: {
        onMessage: { addListener: (fn) => { listener = fn; calls.listenerCount = (calls.listenerCount || 0) + 1; } },
        sendMessage: () => {},
        lastError: null
      },
      cookies: opts.noCookies ? undefined : {
        set: (data, cb) => { calls.cookieSet.push(data); cb && cb(); }
      }
    }
  };
  sandbox.self = sandbox;
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(bridge, sandbox, { filename: 'COOKIE_BRIDGE' });
  return { sandbox, calls, listener, send: (msg) => new Promise((resolve) => {
    const ret = listener(msg, {}, (res) => { calls.replies.push(res); resolve(res); });
    if (ret === false) resolve(null);
  }) };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

(async function run() {
  console.log('\n=== A2. patchBackground 产物语法 ===');
const pbStart = buildSrc.indexOf('function patchBackground(s) {');
const pbEnd = buildSrc.indexOf('function walk(dir, cb) {', pbStart);
const pbCtx = vm.createContext({ COOKIE_BRIDGE: bridge });
vm.runInContext(buildSrc.slice(pbStart, pbEnd), pbCtx, { filename: 'patchBackground' });
const patchedBg = pbCtx.patchBackground([
  'function probe(url) {',
  '  if (!ALLOW.includes(url)) {',
  '    return false;',
  '  }',
  "  var opts = { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, mode: 'cors' };",
  '  return opts;',
  '}'
].join('\n'));
let pbSyntax = true, pbErr = '';
try { new vm.Script(patchedBg); } catch (e) { pbSyntax = false; pbErr = e.message; }
ok('patchBackground 产物语法有效', pbSyntax, pbErr);
ok('本地后端放行', patchedBg.includes('/^http:\\/\\/127\\.0\\.0\\.1:8844\\/api\\/bili\\//'));
ok('passport 放行', patchedBg.includes('/^https:\\/\\/passport\\.bilibili\\.com\\/x\\/passport-login\\//'));
ok('Referer 已注入', patchedBg.includes("'Referer': 'https://passport.bilibili.com/'"));

console.log('\n=== B. HTTP 转发 ===');
  const b = boot();
  ok('listener 注册一次', b.calls.listenerCount === 1 && typeof b.listener === 'function');

  const okRes = await b.send({ type: 'erosclient-bili-http', url: 'https://api.bilibili.com/x/web-interface/nav', method: 'GET' });
  await tick();
  ok('GET 返回 ok', !!(okRes && okRes.ok === true), JSON.stringify(okRes));
  ok('返回 text 字段', !!(okRes && typeof okRes.text === 'string' && okRes.text.includes('"code":0')));
  ok('fetch URL 正确', b.calls.fetch[0].url === 'https://api.bilibili.com/x/web-interface/nav');
  ok('Referer 注入', b.calls.fetch[0].init.headers.Referer === 'https://passport.bilibili.com/');
  ok('Content-Type 注入', b.calls.fetch[0].init.headers['Content-Type'] === 'application/x-www-form-urlencoded');
  ok('credentials include', b.calls.fetch[0].init.credentials === 'include');
  ok('GET 无 body', b.calls.fetch[0].init.body === undefined);

  const badRes = await b.send({ type: 'erosclient-bili-http', url: 'ftp://example.com/x', method: 'GET' });
  ok('非法 URL 被拒', !!(badRes && badRes.ok === false && badRes.error === 'bad url'), JSON.stringify(badRes));
  ok('非法 URL 不发起 fetch', b.calls.fetch.length === 1);

  const postRes = await b.send({ type: 'erosclient-bili-http', url: 'https://passport.bilibili.com/x/passport-login/web/login', method: 'POST', body: 'a=1&b=2' });
  await tick();
  ok('POST 返回 ok', !!(postRes && postRes.ok === true));
  ok('POST body 透传', b.calls.fetch[1].init.body === 'a=1&b=2');
  ok('POST method 正确', b.calls.fetch[1].init.method === 'POST');

  console.log('\n=== C. 错误路径 ===');
  const c = boot({ fetch: () => Promise.reject(new Error('network down')) });
  const errRes = await c.send({ type: 'erosclient-bili-http', url: 'https://api.bilibili.com/x', method: 'GET' });
  await tick();
  ok('fetch 失败被捕获', !!(errRes && errRes.ok === false && String(errRes.error).includes('network down')), JSON.stringify(errRes));

  const noFetch = boot({ omitFetch: true });
  const nfRes = await noFetch.send({ type: 'erosclient-bili-http', url: 'https://api.bilibili.com/x', method: 'GET' });
  await tick();
  ok('无 fetch 环境返回 no fetch', !!(nfRes && nfRes.ok === false && String(nfRes.error).includes('no fetch')), JSON.stringify(nfRes));

  console.log('\n=== D. Cookie 写入 ===');
  const d = boot();
  const cookieRes = await d.send({ type: 'erosclient-cookie-set', cookies: [{ name: 'erosclient_probe', value: '1' }], domains: ['.bilibili.com'] });
  await tick();
  ok('cookie 返回 ok', !!(cookieRes && cookieRes.ok === true && cookieRes.count === 1), JSON.stringify(cookieRes));
  ok('cookie URL 构造', d.calls.cookieSet[0].url === 'https://bilibili.com/');
  ok('cookie name/value', d.calls.cookieSet[0].name === 'erosclient_probe' && d.calls.cookieSet[0].value === '1');
  ok('cookie path secure', d.calls.cookieSet[0].path === '/' && d.calls.cookieSet[0].secure === false);

  const exp = boot();
  await exp.send({ type: 'erosclient-cookie-set', cookies: [{ name: 'erosclient_probe', value: '1', expires: 1 }], domains: ['.bilibili.com'] });
  await tick();
  ok('过期时间透传', exp.calls.cookieSet[0].expirationDate === 1);

  const skip = boot();
  const skipRes = await skip.send({ type: 'erosclient-cookie-set', cookies: [{ name: 'bad', value: '' }], domains: ['.bilibili.com'] });
  await tick();
  ok('空 value 被跳过', !!(skipRes && skipRes.ok === true && skipRes.count === 0), JSON.stringify(skipRes));

  const nc = boot({ noCookies: true });
  const ncRes = await nc.send({ type: 'erosclient-cookie-set', cookies: [{ name: 'x', value: '1' }] });
  ok('无 cookies API 降级', !!(ncRes && ncRes.ok === false && ncRes.count === -1), JSON.stringify(ncRes));

  console.log('\n=== E. 通道隔离 ===');
  const e = boot();
  const other = e.listener({ type: 'erosclient-unrelated' }, {}, () => {});
  ok('无关消息返回 false', other === false);
  ok('无关消息不触发 fetch', e.calls.fetch.length === 0);

  const dup = boot();
  vm.runInContext(bridge, dup.sandbox, { filename: 'COOKIE_BRIDGE-2' });
  ok('重复注入有 guard', dup.calls.listenerCount === 1);

  console.log('\nRESULT: PASS ' + passes + ' / FAIL ' + fails);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('验证异常: ' + (e && e.stack || e)); process.exit(2); });
