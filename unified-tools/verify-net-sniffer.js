/* Net Sniffer 专项验证：
 * A. 静态接线：段表 / 模块注册 / defaultOn / 中文映射 / 白名单 / 产物 / 端点证据
 * B. 行为断言：vm 沙箱真实跑双帧模块，mock WebSocket 构造函数与 send/message 监听，
 *    验帧分类、字段画像、握手捕获、环形缓冲、只读无改写
 *    （javascript-testing-patterns：状态断言 + 错误路径 + mock 外部依赖）
 */
'use strict';
const C = require('./lib/config');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let fails = 0, passes = 0;
function ok(name, cond, detail) {
  if (cond) { passes++; console.log('PASS ' + name + (detail ? ' :: ' + detail : '')); }
  else { fails++; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}
function read(p) { return (p.includes("/src/") || p.startsWith("src/")) ? C.readSrc(p) : fs.readFileSync(path.join(ROOT, p), 'utf8'); }

const SEGS = JSON.parse(read('erosclient-unified/tools/segments.json'));
const mod = read('erosclient-unified/src/mods/net-sniffer.js');
const visual = read('erosclient-unified/src/mods/visual.js');
const pre = read('erosclient-unified/src/_preamble.js');
const guard = read('erosclient-unified/src/extension/erosclient-guard.js');

/* ---------------- A. 静态接线 ---------------- */
console.log('=== A. 静态接线 ===');
ok('segment in userscript', C.hasSegment('userscript', 'mods/net-sniffer.js'));
ok('segment in ui', C.hasSegment('ui', 'mods/net-sniffer.js'));
ok('segment marker', mod.includes("window.__SXSEG='mods/net-sniffer.js'"));
ok('segment footer', mod.includes("window.__SX_SEGS.push('mods/net-sniffer.js')"));
ok('module registered', mod.includes("name: 'Net Sniffer'"));
ok('default off', (mod.match(/defaultOn: false/g) || []).length === 1);
ok('channel erosclient prefix', mod.includes("NS_CH = 'erosclient-netsniff'"));
ok('no __sw surface', !/name\s*=\s*['"]__sw/.test(mod));
ok('game-side bridge', mod.includes('bridge.onConfig(NS_CH') && mod.includes('NS_IS_GAME'));
ok('CN map both tables', (visual.match(/'Net Sniffer':'网络嗅探'/g) || []).length === 2);
ok('whitelist preamble+guard', pre.includes("'__erosclientNetSniff'") && guard.includes("'__erosclientNetSniff'"));
for (const key of ['enabled', 'capture', 'maxFrames', 'maxSample']) {
  ok('has setting ' + key, mod.includes("k: '" + key + "'"));
}
ok('ws constructor hook', mod.includes('window.WebSocket = NsWS'));
ok('tx send hook', mod.includes('ws.send = patched'));
ok('rx addEventListener hook', mod.includes("ws.addEventListener('message', onMsg)"));
ok('rx fallback onmessage hook', mod.includes('ws.onmessage = patchedMsg'));
ok('read-only no mutation of packet', !/packet\.\w+\s*=/.test(mod));

/* ---------------- B. 行为断言（vm 沙箱） ---------------- */
function boot() {
  const cfgCallbacks = [];
  const sockets = [];
  function NativeWS(url) {
    this.url = url;
    this.sent = [];
    this._msgHandlers = [];
    this.send = function (data) { this.sent.push(data); };
    this.onmessage = null;
    /* 真实 WebSocket 的 EventTarget 行为：游戏随后覆盖 onmessage 不影响已注册 listener */
    this.addEventListener = function (name, fn) {
      if (name === 'message') this._msgHandlers.push(fn);
    };
    this.emitMessage = function (data) {
      this._msgHandlers.forEach((fn) => fn({ data }));
      if (typeof this.onmessage === 'function') this.onmessage({ data });
    };
    sockets.push(this);
  }
  const posted = [];
  const sandbox = {
    console, Date, JSON, Math, Set, Map, Object, Array, Number, String, Boolean, RegExp,
    performance: { now: () => 1000 },
    location: {
      hostname: 'www.bilibilitoy.com',
      pathname: '/toy/potatoepic/57267118414848-v93852/index.html',
      href: 'https://www.bilibilitoy.com/toy/potatoepic/x/index.html'
    },
    document: { querySelectorAll: () => [] },
    setInterval: () => 1, clearInterval: () => {}, setTimeout: () => 1,
    addEventListener: () => {}, removeEventListener: () => {},
    WebSocket: NativeWS,
    __SX_FAIL: [], __SX_ERRS: [],
    register: () => {}
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  sandbox.parent = { postMessage: (d) => { posted.push(d); } };
  sandbox.ErosClientGame = {
    game: 'potatoepic',
    onConfig: (ch, cb) => { if (ch === 'erosclient-netsniff') cfgCallbacks.push(cb); }
  };
  vm.createContext(sandbox);
  vm.runInContext(mod, sandbox, { filename: 'net-sniffer.js' });
  return {
    sandbox, sockets, posted, cfgCallbacks,
    sniff: sandbox.__erosclientNetSniff,
    apply: (cfg) => { cfgCallbacks.forEach((cb) => cb({ type: 'config', ...cfg })); }
  };
}

console.log('\n=== 行为 1：沙箱启动与诊断出口 ===');
const b = boot();
ok('no segment error', b.sandbox.__SX_FAIL.length === 0 && b.sandbox.__SX_ERRS.length === 0,
  JSON.stringify(b.sandbox.__SX_ERRS));
ok('diagnostic export present', !!b.sniff && typeof b.sniff.report === 'function');
ok('diagnostic dump present', !!b.sniff && typeof b.sniff.dump === 'function');
ok('config callback registered', b.cfgCallbacks.length === 1);
ok('default disabled', b.sniff && b.sniff.CFG.enabled === false);

console.log('\n=== 行为 2：默认关闭时不抓取 ===');
b.sniff.record('tx', JSON.stringify({ t: 'hello', name: 'x' }));
ok('no record when disabled', b.sniff.report().tx === 0 && b.sniff.report().rx === 0);

console.log('\n=== 行为 3：开启后帧分类与字段画像 ===');
b.apply({ enabled: true, capture: true, maxFrames: 50, maxSample: 5 });
ok('enabled via config', b.sniff.CFG.enabled === true);
const hello = { t: 'hello', name: 'probe', version: 1, proto: 1, room: 'ABC', key: 'aaaa', rd: 10, ic: null };
b.sniff.record('tx', JSON.stringify(hello));
b.sniff.record('rx', JSON.stringify({ t: 'login', eid: 1, x: 10, y: 64, z: 20 }));
b.sniff.record('tx', JSON.stringify({ t: 'tick', look: [180, 0], keys: { f: true } }));
b.sniff.record('tx', JSON.stringify({ t: 'attack', id: 42 }));
b.sniff.record('rx', JSON.stringify({ t: 'pos', x: 10, y: 64, z: 20 }));
const rep = b.sniff.report();
ok('tx/rx counters', rep.tx === 3 && rep.rx === 2, 'tx=' + rep.tx + ' rx=' + rep.rx);
ok('type buckets built', !!rep.types.hello && !!rep.types.login && !!rep.types.tick && !!rep.types.attack && !!rep.types.pos);
ok('hello shape captured', rep.types.hello.sample && rep.types.hello.sample.sample.name === 'probe');
ok('handshake captured', rep.handshake.some((h) => h.t === 'hello') && rep.handshake.some((h) => h.t === 'login'));
ok('tick keys shape', rep.types.tick.sample.shape.keys !== undefined);
ok('recent frames present', Array.isArray(rep.recent) && rep.recent.length === 5);

console.log('\n=== 行为 4：二进制帧与安全字符串 ===');
b.sniff.record('rx', { byteLength: 128 });
const rep2 = b.sniff.report();
ok('binary classified', !!rep2.types.binary, Object.keys(rep2.types).join(','));
b.sniff.record('tx', 'not-json-text');
ok('text classified', !!b.sniff.report().types.text);

console.log('\n=== 行为 5：环形缓冲上限 ===');
const c = boot();
c.apply({ enabled: true, capture: true, maxFrames: 20, maxSample: 2 });
for (let i = 0; i < 60; i += 1) c.sniff.record('tx', JSON.stringify({ t: 'tick', i }));
const crep = c.sniff.report();
ok('ring buffer capped', crep.recent.length <= 40, 'recent=' + crep.recent.length);
ok('sample cap respected', crep.types.tick.sampleCount <= 2);
ok('tx counter not capped', crep.tx === 60, 'tx=' + crep.tx);

console.log('\n=== 行为 6：WebSocket 构造拦截 ===');
const d = boot();
ok('socket not yet hooked', d.sniff.report().sockets === 0);
d.apply({ enabled: true, capture: true });
d.sniff.scanSockets();
/* 通过被替换的 window.WebSocket 创建实例 */
const inst = new d.sandbox.window.WebSocket('wss://xz.honghemc.cn:8443/ws');
ok('constructor hooked new socket', d.sniff.report().sockets >= 1, 'sockets=' + d.sniff.report().sockets);
inst.send(JSON.stringify({ t: 'hello', name: 'probe' }));
ok('send intercepted', d.sniff.report().tx === 1, 'tx=' + d.sniff.report().tx);
/* rx hook：构造时 onmessage 为 null，独立 listener 仍须收到后续消息 */
ok('rx listener registered at construction', inst._msgHandlers.length === 1,
  'handlers=' + inst._msgHandlers.length);
inst.onmessage = function () {}; /* 模拟游戏在构造后覆盖 onmessage */
inst.emitMessage(JSON.stringify({ t: 'joined', host: 'probe', peers: 2 }));
ok('rx captured despite onmessage overwrite', d.sniff.report().rx === 1,
  'rx=' + d.sniff.report().rx);
ok('rx type bucket built', !!d.sniff.report().types.joined);
ok('rx handshake captured', d.sniff.report().handshake.some((h) => h.t === 'joined' && h.dir === 'rx'));

console.log('\n=== 行为 7：只读性（帧内容不被改写） ===');
const packet = { t: 'attack', id: 42, dmg: 12 };
const before = JSON.stringify(packet);
b.sniff.record('tx', packet);
ok('packet untouched', JSON.stringify(packet) === before);

console.log('\nRESULT: PASS ' + passes + ' / FAIL ' + fails);
process.exit(fails ? 1 : 0);
