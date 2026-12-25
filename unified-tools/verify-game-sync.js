/* 专项验证：游戏 v128188 逆向同步 + 扩展直注模块可用性
 *
 * 覆盖：
 *   1. 双线路遥测探针封堵（NET_CONFIG.probe.a/b 与 /probe?r= 被 isTel 识别，
 *      不放行普通游戏 URL 与 ErosClient 自身 __erosclient_probe）
 *   2. Net Sniffer 只读 HTTP 探针分类（probe:a / probe:b / telemetry）与开关门控
 *   3. games-map 已知构建号 v128188 与 isKnownBuild 判定
 *   4. Cosmetic 新活动外观 ID 兜底（thanks450 / 450 万礼包 / 搜打撤 / 圣诞签到）
 *   5. 运行时模块可用性：Aura / NoRecoil 在扩展直注下完成注册，MISSED_MODULES = 0
 *   6. 构建产物同步断言（用户脚本 + 扩展 bundle）
 */
'use strict';
const fs = require('fs');
const vm = require('vm');
const cp = require('child_process');
const path = require('path');
const C = require('./lib/config');

let pass = 0, fail = 0;
const ok = (label, cond, detail) => {
  if (cond) { pass += 1; console.log('PASS ' + label + (detail ? ' :: ' + detail : '')); }
  else { fail += 1; console.log('FAIL ' + label + (detail ? ' :: ' + detail : '')); }
};
const read = (p) => (p.includes('/src/') || p.startsWith('src/')) ? C.readSrc(p) : fs.readFileSync(path.join(C.ROOT, p), 'utf8');

function grab(code, startPat, open, close) {
  const i = code.indexOf(startPat);
  if (i < 0) throw new Error('marker missing: ' + startPat);
  const a = code.indexOf(open, i + startPat.length - 1);
  let d = 0;
  for (let j = a; j < code.length; j++) {
    if (code[j] === open) d++;
    else if (code[j] === close) { d--; if (d === 0) return code.slice(i, j + 1); }
  }
  throw new Error('unbalanced block: ' + startPat);
}

const game = read('src/extension/erosclient-game.js');
const netSniff = read('src/mods/bundle-a.js');
const cosmetic = read('src/modules/unlock.js');
const gameplay = read('src/mods/gameplay.js');
const gamesMap = read('src/extension/games-map.js');

/* 1. isTel 沙箱实测 */
const isTelSrc = grab(game, 'const isTel = function (u) {', '{', '}');
const telCtx = vm.createContext({
  self: {
    NET_CONFIG: {
      rooms: 'https://xz.honghemc.cn:8443',
      probe: {
        a: 'https://xz.honghemc.cn:8443/probe',
        b: 'https://xz2.honghemc.cn:8443/probe'
      }
    }
  }
});
vm.runInContext(isTelSrc + '\nglobalThis.__isTel = isTel;', telCtx);
const isTel = telCtx.__isTel;
ok('v128188 封堵 /api/telemetry', isTel('https://xz.honghemc.cn:8443/api/telemetry') === true);
ok('v128188 封堵 NET_CONFIG.probe.a', isTel('https://xz.honghemc.cn:8443/probe?r=abc123') === true);
ok('v128188 封堵 NET_CONFIG.probe.b', isTel('https://xz2.honghemc.cn:8443/probe?r=xyz789') === true);
ok('v128188 兜底封堵任意 /probe?r=', isTel('https://backup.example.com/probe?r=1') === true);
ok('放行自身 __erosclient_probe', isTel('https://xz.honghemc.cn:8443/__erosclient_probe') === false);
ok('放行游戏主页面', isTel('https://www.bilibilitoy.com/toy/potatoepic/57267118414848-v128188/index.html') === false);
ok('放行房间 WebSocket', isTel('wss://xz.honghemc.cn:8443/ws') === false);
ok('NET_CONFIG 缺失时仍不误拦', (() => {
  const c = vm.createContext({ self: {} });
  vm.runInContext(isTelSrc + '\nglobalThis.__isTel = isTel;', c);
  return c.__isTel('https://example.com/game.js') === false && c.__isTel('https://example.com/probe?r=1') === true;
})());

/* 2. Net Sniffer HTTP 探针分类与记录 */
const httpKindSrc = grab(netSniff, 'function httpKind(rawUrl) {', '{', '}');
const recordHttpSrc = grab(netSniff, 'function recordHttp(kind, url, status, ms, err) {', '{', '}');
const nsCtx = vm.createContext({
  window: { NET_CONFIG: telCtx.self.NET_CONFIG },
  CFG: { enabled: true, http: true },
  S: { http: [], httpTypes: Object.create(null) },
  Date
});
vm.runInContext(httpKindSrc + '\n' + recordHttpSrc, nsCtx);
ok('Net Sniffer 分类 probe:a', nsCtx.httpKind('https://xz.honghemc.cn:8443/probe?r=1') === 'probe:a');
ok('Net Sniffer 分类 probe:b', nsCtx.httpKind('https://xz2.honghemc.cn:8443/probe?r=2') === 'probe:b');
ok('Net Sniffer 分类 telemetry', nsCtx.httpKind('https://xz.honghemc.cn:8443/api/telemetry') === 'telemetry');
ok('Net Sniffer 忽略普通资源', nsCtx.httpKind('https://www.bilibilitoy.com/toy/potatoepic/js/potato.js') === '');
nsCtx.recordHttp('probe:a', 'https://xz.honghemc.cn:8443/probe?r=1', 200, 12);
nsCtx.recordHttp('probe:b', 'https://xz2.honghemc.cn:8443/probe?r=2', 502, 30, 'bad gateway');
ok('Net Sniffer 记录双线路与失败计数', nsCtx.S.http.length === 2
  && nsCtx.S.httpTypes['probe:a'].ok === 1 && nsCtx.S.httpTypes['probe:b'].err === 1);
nsCtx.CFG.http = false;
nsCtx.recordHttp('probe:a', 'https://xz.honghemc.cn:8443/probe?r=3', 200, 5);
ok('Capture HTTP 关闭时不记录', nsCtx.S.http.length === 2);
ok('Net Sniffer 设置项含 Capture HTTP', /\{ t: 'b', n: 'Capture HTTP', k: 'http'/.test(netSniff));
ok('Net Sniffer 为只读观测（不改 fetch 返回）', /return p;\s*\};\s*\}/.test(netSniff));

/* 3. games-map 已知构建号 */
const gmCtx = vm.createContext({ window: {}, location: { href: 'https://www.bilibili.com/toy/potatoepic', pathname: '/toy/potatoepic' } });
vm.runInContext(gamesMap, gmCtx);
ok('games-map KNOWN_BUILD = v128188', gmCtx.window.ErosClientGames.KNOWN_BUILD === 'v128188');
ok('isKnownBuild 识别 v128188', gmCtx.window.ErosClientGames.isKnownBuild('https://www.bilibilitoy.com/toy/potatoepic/57267118414848-v128188/index.html') === true);
ok('isKnownBuild 不误判 v81341', gmCtx.window.ErosClientGames.isKnownBuild('https://www.bilibilitoy.com/toy/potatoepic/57267118414848-v81341/index.html') === false);

/* 4. Cosmetic 新外观兜底 */
for (const id of ['cape:whalesong', 'cape:auroranight', 'pet:cloudwhale', 'pet:chest', 'cape:coinchest', 'cape:frost', 'hat:frostxmas', 'pet:snowfox', 'thanks450']) {
  ok('Cosmetic 兜底 ' + id, cosmetic.includes("'" + id + "'"));
}

/* 5. 扩展直注模块注册与覆盖 */
ok('Aura 游戏帧直注仍完成 register', /const GAME_FRAME_BOOT = location\.hostname/.test(gameplay)
  && /name: 'Aura'[\s\S]{0,260}\}\);\s*if \(GAME_FRAME_BOOT\) return;/.test(gameplay));
ok('NoRecoil 游戏帧直注仍完成 register', /name: 'NoRecoil'[\s\S]{0,260}\}\);\s*if \(GAME_FRAME_BOOT\) return;/.test(gameplay));

const auditOut = cp.execFileSync(process.execPath, [path.join(__dirname, 'audit-modules-runtime.js'), '--json', path.join(C.ROOT, 'artifacts', 'module-audit.json')], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
const audit = JSON.parse(fs.readFileSync(path.join(C.ROOT, 'artifacts', 'module-audit.json'), 'utf8'));
ok('运行时模块数 >= 214', audit.totalMods >= 214, 'total=' + audit.totalMods);
ok('Aura / NoRecoil 在运行时 MODS 内', ['Aura', 'NoRecoil'].every((n) => audit.rows.some((r) => r.name === n)));
ok('Combat / Visual 默认关闭数 = 0',
  audit.rows.filter((r) => r.cat === 'Combat' && r.defaultOn).length === 0
  && audit.rows.filter((r) => r.cat === 'Visual' && r.defaultOn).length === 0);
const covOut = cp.execFileSync(process.execPath, [path.join(__dirname, 'audit-config-coverage.js')], { encoding: 'utf8' });
ok('MISSED_MODULES = 0', /^MISSED_MODULES 0 \[\]/m.test(covOut), covOut.split('\n')[0]);

/* 6. 构建产物同步 */
const user = fs.readFileSync(C.USER, 'utf8');
ok('用户脚本含探针封堵', user.includes('return /\\/probe(?:\\?|#|$)/i.test(s);'));
ok('用户脚本含 GAME_FRAME_BOOT 修复', (user.match(/if \(GAME_FRAME_BOOT\) return;/g) || []).length >= 2);
ok('用户脚本含 v128188 构建', user.includes("KNOWN_BUILD = 'v128188'"));
ok('用户脚本含 Cosmetic 新外观兜底', user.includes("'cape:whalesong'") && user.includes("'hat:frostxmas'"));
for (const v of ['chrome', 'firefox', 'mobile', 'mv2']) {
  const zip = C.asset(v);
  if (!fs.existsSync(zip)) { ok(v + ' 扩展产物存在', false); continue; }
  const list = cp.execFileSync('python', ['-c',
    'import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);print("\\n".join(n for n in z.namelist() if n.endswith("__bundle-ui.js") or n.endswith("__bundle-game.js")))',
    zip], { encoding: 'utf8' }).trim().split(/\r?\n/).filter(Boolean);
  let all = '';
  for (const n of list) {
    all += cp.execFileSync('python', ['-c',
      'import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);sys.stdout.write(z.read(sys.argv[2]).decode("utf8","ignore"))',
      zip, n], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  }
  ok(v + ' bundle 含探针封堵与新外观', all.includes('/\\/probe(?:\\?|#|$)/i.test(s)') && all.includes("'cape:whalesong'"));
}

console.log('\nSUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL');
if (fail) process.exit(1);
