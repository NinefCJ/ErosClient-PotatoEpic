/* 性能探针验证：确认「零降级」——不关功能、不改画质、不改轮询。
 * 运行：node unified-tools/verify-lowend.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = process.env.EROSCLIENT_ROOT || path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'erosclient-unified', 'src');
let fail = 0;
function eq(label, a, b) {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  console.log((ok ? 'PASS ' : 'FAIL ') + label + ' :: ' + JSON.stringify(a) + (ok ? '' : ' (want ' + JSON.stringify(b) + ')'));
  if (!ok) fail += 1;
}
function read(p) { return fs.readFileSync(path.join(SRC, p), 'utf8'); }
function tryBody(file) {
  const s = read(file);
  let d = 0, open = -1, close = -1;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '{') { if (open < 0) open = i; d++; }
    else if (s[i] === '}') { d--; if (open >= 0 && !d) { close = i; break; } }
  }
  if (open < 0 || close < 0) throw new Error('no try body in ' + file);
  return s.slice(open + 1, close);
}

/* ------------------------------------------------ 1. 探测层只读 */
class CustomEvent { constructor(type, init) { this.type = type; this.detail = init && init.detail; } }
function runProbe(host) {
  const s = read('_preamble.js');
  const a = s.indexOf('0-B. 硬件画像');
  const b = s.indexOf('0. 全局名预占', a);
  if (a < 0 || b < 0) throw new Error('probe block missing');
  const start = s.indexOf('(() => {', a);
  const end = s.lastIndexOf('})();', b) + 5;
  new Function('W', 'document', s.slice(start, end))(host.W, host.doc);
}
function makeHost(cores, mem, renderer) {
  const W = {
    navigator: { hardwareConcurrency: cores, deviceMemory: mem },
    setInterval(fn, ms) { return { fn, ms }; },
    dispatchEvent() { return true; }
  };
  const doc = {
    createElement() { return { getContext() { return {
      getExtension() { return { UNMASKED_RENDERER_WEBGL: 'r' }; },
      getParameter() { return renderer; }
    }; } }; },
    dispatchEvent() { return true; }, addEventListener() {}, getElementById() { return null; }
  };
  return { W, doc };
}

const weak = makeHost(4, 4, 'Intel(R) HD Graphics 3000');
runProbe(weak);
eq('weak hardware detected', weak.W.__erosclientLowEndHardware.weak, true);
eq('weak score', weak.W.__erosclientLowEndHardware.score, 4);
eq('probe does NOT install interval shim', typeof weak.W.__erosclientSetInterval, 'undefined');
eq('probe does NOT set lowEnd state', typeof weak.W.__erosclientLowEnd, 'undefined');

const strong = makeHost(16, 32, 'NVIDIA GeForce RTX 4070');
runProbe(strong);
eq('strong hardware reported', strong.W.__erosclientLowEndHardware.weak, false);

/* ------------------------------------------------ 2. 无降档源码断言 */
const pre = read('_preamble.js');
const guard = read('extension/erosclient-guard.js');
eq('preamble sweep restored', /let sweepLeft = 180;/.test(pre), true);
eq('guard sweep restored', /let sweepLeft = 180;/.test(guard), true);
eq('no timer coarsening in preamble', pre.includes('out = ms <= 300 ? 1000'), false);
eq('no timer coarsening in guard', guard.includes('out = ms <= 300 ? 1000'), false);
eq('no idle setTimeout scheduling', /setTimeout\(\(\)=>requestAnimationFrame\(frame\)/.test(read('ui/main.js')), false);
eq('rAF every frame restored', /function frame\(ts\)\{\s*requestAnimationFrame\(frame\);/.test(read('ui/main.js')), true);
eq('no forced FX=0 in lowend module', /EROSCLIENT_FX = 0;/.test(read('modules/Visual/LowEndBoost.js')), false);
eq('no forced blur removal', /Blur Strength', 0/.test(read('modules/Visual/LowEndBoost.js')), false);

for (const f of ['mods/visual.js', 'mods/gameplay.js', 'extension/potato-game-bridge.js']) {
  eq('original setInterval in ' + f, read(f).includes('__erosclientSetInterval'), false);
}

/* ------------------------------------------------ 3. 模块只读行为 */
const body = tryBody('modules/Visual/LowEndBoost.js');
let def = null;
const fx = { name: 'FxQuality', on: true, settings: [
  { t: 'e', n: 'Quality', v: 0 }, { t: 'n', n: 'Idle Fps', v: 60 },
  { t: 'e', n: 'Resolution', v: 0 }, { t: 'b', n: 'Auto Downgrade', v: 1 }
] };
const cg = { name: 'ClickGui', settings: [{ t: 'n', n: 'Blur Strength', v: 7 }] };
const mods = { FxQuality: fx, ClickGui: cg };
const W = {
  navigator: { hardwareConcurrency: 4, deviceMemory: 4 },
  EROSCLIENT_FX: 1, EROSCLIENT_IDLE_FPS: 60, EROSCLIENT_DPR_SCALE: 1,
  EROSCLIENT_DPR_LEVEL: 1, EROSCLIENT_NO_AUTODPR: 0,
  dispatchEvent() { return true; }
};
const doc = {
  dispatchEvent() { return true; }, addEventListener() {}, getElementById() { return null; },
  createElement() { return { getContext() { return null; } }; }
};
const errors = [];
new Function('window', 'document', 'register', 'getMod', 'CustomEvent', '__SX_ERRS', 'Date', 'setInterval', body)(
  W, doc, d => { def = d; }, n => mods[n] || null, CustomEvent, errors, Date, () => {}
);
eq('module registered', def && def.name, 'LowEndBoost');
eq('profiler off by default', def.defaultOn, false);
eq('settings extended', def.settings.map(s => s.n), ['Profile Render', 'Show HUD', 'HUD Corner', 'Max Rows', 'Warn Pressure']);
def.onInit(def);
eq('fx settings untouched', fx.settings.map(s => s.v), [0, 60, 0, 1]);
eq('blur untouched', cg.settings[0].v, 7);
eq('globals untouched', [W.EROSCLIENT_FX, W.EROSCLIENT_IDLE_FPS, W.EROSCLIENT_DPR_SCALE], [1, 60, 1]);
eq('no module error', errors.length, 0);
eq('perf API available', typeof W.__erosclientPerf, 'function');
const report = W.__erosclientPerf();
eq('report declares no degradation', report.degradation.active, false);
eq('report shows detected weak', report.hardware.detectedWeak, false); // 本 host 未跑 probe
eq('module does not write lowEnd state', typeof W.__erosclientLowEnd, 'undefined');

/* ------------------------------------------------ 4. 无损优化落地 */
const core = read('ui/core.js');
eq('font assignment dedup', core.includes('if(f!==_lastFont){ _lastFont=f; ctx.font=f; }'), true);
eq('font cache invalidated on flush', /function fxFlushCaches\(\)\{[\s\S]{0,240}_lastFont='';/.test(core), true);
eq('font cache invalidated on ctx swap', core.includes("_lastFont='';   // 换了 ctx"), true);
eq('linear gradient cache present', core.includes('_lgGradCache'), true);
eq('text measure cache present', core.includes('measureCache'), true);
const main = read('ui/main.js');
eq('clicked array reused in-place', main.includes('S.clicked[0]=S.clicked[1]=S.clicked[2]=false;'), true);
eq('MODS loop avoids closure', main.includes('for(let mi=0;mi<MODS.length;mi++) MODS[mi].__clicked=false;'), true);
eq('profiler gated in render loop', main.includes('const doProf = !!(prof && prof.on);'), true);
eq('profiler report exists', core.includes('P.report = function ()'), true);

/* ------------------------------------------------ 5. 产物层 */
const u = fs.readFileSync(path.join(ROOT, 'erosclient-1.0.1', 'ErosClient-v1.0.1.user.js'), 'utf8');
eq('build contains perf API', u.includes('__erosclientPerf'), true);
eq('build contains profiler', u.includes('__erosclientProfile'), true);
eq('build has no timer shim', u.includes('__erosclientSetInterval'), false);
eq('build has no forced low quality', u.includes("window.EROSCLIENT_FX = 0;"), false);

console.log('\nLOWEND FAILURES ' + fail);
process.exit(fail ? 1 : 0);
