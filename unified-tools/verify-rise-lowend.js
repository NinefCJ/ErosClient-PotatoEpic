/* Rise 三块移植功能的低配机零降级验证
 * 运行：node unified-tools/verify-rise-lowend.js
 * 证明：(1) 功能/绘制调用不变；(2) 每帧热点调用显著下降；(3) 投影数学等价。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = process.env.EROSCLIENT_ROOT || path.resolve(__dirname, '..');
const SRC0 = path.join(ROOT, 'erosclient-unified', 'src');
const SRC = fs.existsSync(path.join(SRC0, 'modules', 'Visual', 'RiseHud.js'))
  ? SRC0 : path.join(ROOT, 'src');
let fail = 0;
function ok(label, cond, detail) {
  const good = !!cond;
  console.log((good ? 'PASS ' : 'FAIL ') + label + (detail !== undefined && !good ? ' :: ' + detail : ''));
  if (!good) fail++;
}
function read(p) { return fs.readFileSync(path.join(SRC, p), 'utf8'); }

/* ------------------------------------------------ 1. 源码优化标记 */
const hud = read('modules/Visual/RiseHud.js');
const bridge = read('extension/potato-game-bridge.js');
/* 断言对换行符敏感：源码是 CRLF（Git 自动转换），旧断言写死 \n 导致永远失败。
 * 统一把 \r\n 归一为 \n 再比对，兼容 CRLF/LF 两种检出，消除脆弱空白断言。 */
const hudN = hud.replace(/\r\n/g, '\n');
ok('RiseHud settings snapshot', hudN.includes('function syncSettings()') && hudN.includes('syncSettings();\n    RNOW'));
ok('RiseHud snapshot dirty-check', hud.includes('if (!changed) return;'));
ok('RiseHud text width cache', hud.includes('const TW_CACHE = new Map()') && hud.includes('const hit=TW_CACHE.get(k)'));
ok('RiseHud frame clock/theme cache', hud.includes('RNOW = performance.now(); TC = null;') && hud.includes('function themeCached()'));
ok('RiseHud frost numeric hash', hud.includes('sig = (sig*31') && !hud.includes('JSON.stringify(list.map'));
ok('RiseHud nametag config dedup', hud.includes('if(!force && sig===lastNtSig) return;'));
ok('RiseHud iframe cached', hud.includes('let f=ntFrame;') && hud.includes('ntFrame=f;'));
ok('RiseHud tag object pool', hud.includes('const TAG_OUT = []') && hud.includes('out.length=oi;'));
ok('RiseHud single MODS pass', hud.includes('合并为一次——e.a 更新不依赖其它模块'));
ok('bridge vector pool', bridge.includes('const nameTagVectors = Array.from({ length: 8 }, () => makeVector());'));
ok('bridge vector reuse in loop', bridge.includes('nameTagVectors[i].set(c[0], c[1], c[2]);'));
ok('bridge no per-corner allocation', !bridge.includes('projectNameTag(makeVector(c[0]'));
ok('bridge animal kind cache', bridge.includes('nameKindCache.get(type)') && bridge.includes('nameKindCache.set(type, isAnimal)'));

/* ------------------------------------------------ 2. 运行时零降级对照 */
const snap = require('./bench-rise-lowend.js');
ok('RiseHud renders without error', snap.errors.length === 0, JSON.stringify(snap.errors));
ok('no settings.find per frame', snap.calls.find === 0, snap.calls.find);
ok('no JSON.stringify per frame', snap.calls.stringify === 0, snap.calls.stringify);
ok('no postMessage per frame', snap.calls.post <= 2, snap.calls.post);
ok('measureText cached', snap.calls.measure < 60, snap.calls.measure);
ok('text still drawn', snap.calls.fillText > 1000 && snap.calls.fillRect > 0, JSON.stringify(snap.calls));

const basePath = path.join(ROOT, 'artifacts', 'bench-rise-before.json');
if (fs.existsSync(basePath)) {
  const base = JSON.parse(fs.readFileSync(basePath, 'utf8'));
  ok('pixels: fillText unchanged', snap.calls.fillText === base.calls.fillText, snap.calls.fillText + ' vs ' + base.calls.fillText);
  ok('pixels: fillRect unchanged', snap.calls.fillRect === base.calls.fillRect, snap.calls.fillRect + ' vs ' + base.calls.fillRect);
  ok('diagnostics unchanged', JSON.stringify([snap.mode, snap.active, snap.nametags, snap.frost]) ===
    JSON.stringify([base.mode, base.active, base.nametags, base.frost]));
  ok('find calls reduced', snap.calls.find * 10 <= base.calls.find, snap.calls.find + ' vs ' + base.calls.find);
  ok('stringify calls reduced', snap.calls.stringify * 10 <= base.calls.stringify, snap.calls.stringify + ' vs ' + base.calls.stringify);
  ok('post calls reduced', snap.calls.post * 10 <= base.calls.post, snap.calls.post + ' vs ' + base.calls.post);
  ok('measure calls reduced', snap.calls.measure * 10 <= base.calls.measure, snap.calls.measure + ' vs ' + base.calls.measure);
}

/* ------------------------------------------------ 3. 投影数学等价 */
function makeVector(x = 0, y = 0, z = 0) {
  return { x, y, z,
    set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; return this; },
    clone() { return makeVector(this.x, this.y, this.z); },
    project(camera) { camera.project(this, this); return this; }
  };
}
function oldProject(point, camera, vw, vh) {
  const dx = point.x - camera.position.x;
  const dy = point.y - camera.position.y;
  const dz = point.z - camera.position.z;
  const forward = camera.forward || camera.direction || { x: 0, y: 0, z: 1 };
  if (dx * forward.x + dy * forward.y + dz * forward.z <= 0.06) return null;
  const p = point.clone ? point.clone() : makeVector(point.x, point.y, point.z);
  if (typeof p.project === 'function') p.project(camera);
  else camera.project(p, p);
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
  return [(p.x * 0.5 + 0.5) * vw, (-p.y * 0.5 + 0.5) * vh];
}
const a = bridge.indexOf('function projectNameTag(');
const b = bridge.indexOf('function postNameTags(', a);
ok('projectNameTag source found', a >= 0 && b > a);
const newProject = new Function('makeVector', bridge.slice(a, b) + '\nreturn projectNameTag;')(makeVector);
const camera = {
  position: { x: 1.5, y: 64, z: -8 },
  forward: { x: 0, y: 0, z: 1 },
  project(p, out) {
    const d = p.z + 20;
    if (d <= 0.01) { out.x = NaN; out.y = NaN; return out; }
    out.x = p.x / d * 0.9; out.y = p.y / d * 0.9;
    return out;
  }
};
let seed = 12345;
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
let mismatches = 0, checked = 0;
for (let i = 0; i < 400; i++) {
  const p = makeVector((rnd() - 0.5) * 80, (rnd() - 0.5) * 80, (rnd() - 0.5) * 80);
  const vw = 1920, vh = 1080;
  const old = oldProject(p, camera, vw, vh);
  const out = [0, 0];
  const got = newProject(p, camera, vw, vh, out);
  const same = (old === null && got === false) ||
    (old !== null && got === true && Math.abs(old[0] - out[0]) < 1e-9 && Math.abs(old[1] - out[1]) < 1e-9);
  checked++;
  if (!same) mismatches++;
}
ok('projection math identical (' + checked + ' cases)', mismatches === 0, mismatches + ' mismatches');

console.log('\nRISE-LOWEND FAILURES ' + fail);
process.exit(fail ? 1 : 0);
