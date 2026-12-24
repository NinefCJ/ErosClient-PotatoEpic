/* 全仓库第三轮审计加固专项验证
 * 覆盖：看门狗 __drawnAt 启动误放行、非有限 dYaw 死循环、扩展桥接 pending 泄漏。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const C = require('./lib/config');

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' | ' + extra : '')); }
}
function read(p) { return fs.readFileSync(path.join(C.ROOT, p), 'utf8'); }
const main = read('src/ui/main.js');
const game = read('src/extension/erosclient-game.js');
const bridge = read('src/extension/ext-bridge.js');

/* ── 1. 看门狗真实执行 ── */
const guardSrc = main.slice(main.indexOf('function uiGuardPointer(ts){'), main.indexOf('let lastTs=0;'));
const guardFn = vm.runInNewContext('(' + guardSrc.trim() + ')', { Number, Boolean });
const host = { style: { pointerEvents: 'none', display: 'none' } };
const doc = { getElementById: (id) => (id === 'erosclient-root' ? host : null) };
const S0 = { open: true, hudEditor: false };
const ctx1 = { document: doc, S: S0, uiShouldShow: () => true, Number, Boolean };
const g1 = vm.runInNewContext('(' + guardSrc.trim() + ')', ctx1);

g1(120); // 页面启动 120ms，尚未画出任何帧
ok('首 500ms 未绘制不误放行鼠标', host.style.pointerEvents === 'none', host.style.pointerEvents);
S0.__drawnAt = 100;
g1(120);
ok('真实绘制后 500ms 内放行鼠标', host.style.pointerEvents === 'auto', host.style.pointerEvents);
g1(1200);
ok('超过 500ms 未重绘收回鼠标', host.style.pointerEvents === 'none', host.style.pointerEvents);
S0.open = false;
g1(1200);
ok('面板关闭时覆盖层不拦鼠标', host.style.pointerEvents === 'auto', host.style.pointerEvents);
S0.open = true;
S0.__drawnAt = 'not-a-number';
g1(600);
ok('非法 __drawnAt 不误放行', host.style.pointerEvents === 'none', host.style.pointerEvents);
ok('诊断输出容忍未初始化 __drawnAt', /Number\.isFinite\(S\.__drawnAt\)\?Math\.round/.test(main));

/* ── 2. dYaw 非有限死循环防护 ── */
const normCount = (game.match(/if \(!Number\.isFinite\(dYaw\)\)/g) || []).length;
const whileCount = (game.match(/while \(dYaw > Math\.PI\)/g) || []).length;
ok('两处角度 while 归一化均有非有限防护', normCount === 2 && whileCount === 2,
  'guards=' + normCount + ' loops=' + whileCount);
function normYaw(tYaw, yaw) {
  let dYaw = tYaw - yaw;
  if (!Number.isFinite(dYaw)) dYaw = 0;
  else if (Math.abs(dYaw) > Math.PI * 2) dYaw = dYaw % (Math.PI * 2);
  while (dYaw > Math.PI) dYaw -= Math.PI * 2;
  while (dYaw < -Math.PI) dYaw += Math.PI * 2;
  return dYaw;
}
for (const bad of [Infinity, -Infinity, NaN]) {
  const v = normYaw(0.4, bad);
  ok('p.yaw=' + bad + ' 不进入死循环', v === 0, String(v));
}
for (const big of [1e9, -1e9]) {
  const v = normYaw(0.4, big);
  ok('p.yaw=' + big + ' 快速取模收敛', Number.isFinite(v) && Math.abs(v) <= Math.PI, String(v));
}
ok('正常角度归一化不变', Math.abs(normYaw(0.4, 0.1) - 0.3) < 1e-9);

/* ── 3. 扩展桥接超时回收真实执行 ── */
let post = [], listener = null, timeouts = [];
const win = { postMessage(m) { post.push(m); }, addEventListener(t, fn) { if (t === 'message') listener = fn; } };
const ctx = {
  self: {}, document: { currentScript: { src: 'moz-extension://abc/extension/ext-bridge.js' } },
  window: win,
  setTimeout: (fn, ms) => { const o = { fn, ms, cleared: false }; timeouts.push(o); return o; },
  clearTimeout: (o) => { if (o) o.cleared = true; },
  Object, JSON, String, Number, Boolean, Error
};
vm.runInNewContext(bridge, ctx);
const calls = [];
ctx.self.chrome.runtime.sendMessage({ ok: 1 }, (r) => calls.push(r));
ok('桥接请求发出且注册超时', post.length === 1 && timeouts.length === 1 && calls.length === 0);
listener({ source: win, data: { channel: 'erosclient-ext-runtime', dir: 'res', id: post[0].id, res: { ok: true } } });
ok('正常响应消费并清除超时', calls.length === 1 && calls[0].ok === true && timeouts[0].cleared === true);
ctx.self.chrome.runtime.sendMessage({ ok: 2 }, (r) => calls.push(r));
timeouts[1].fn();
ok('后台丢包 15s 后回调超时并自愈', calls.length === 2 && calls[1].ok === false && calls[1].error === 'bridge timeout');
ok('getURL 指向扩展包根目录资源', ctx.self.chrome.runtime.getURL('__bundle-ui.js') === 'moz-extension://abc/__bundle-ui.js');

/* ── 4. 构建产物同步 ── */
for (const rel of [C.USER_REL]) {
  if (!fs.existsSync(path.join(C.ROOT, rel))) continue;
  const b = read(rel);
  ok('用户脚本产物含看门狗守卫', /Number\.isFinite\(S\.__drawnAt\)/.test(b));
  ok('用户脚本产物含 dYaw 防护', /if \(!Number\.isFinite\(dYaw\)\)/.test(b));
}

console.log('\nSUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL');
process.exit(fail ? 1 : 0);
