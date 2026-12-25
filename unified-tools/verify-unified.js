/* v1.9.28 全产物验证：
 *   - 版本 / manifest / 文件完整性
 *   - 所有 JS 语法（node --check）
 *   - 合并后的模块唯一性断言（同名模块只能出现一次）
 *   - 已删除模块彻底消失
 *   - All.zip 与各变体逐字节一致
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const C = require('./lib/config');

const VERSION = C.VERSION;
const ROOT = C.ROOT;
const OUT = C.OUT;
const UNIFIED = C.UNIFIED;
const TMP = path.join(require('os').tmpdir(), 'erosclient_verify_' + VERSION.replace(/\./g, ''));
const USER = C.USER;
const MOBILE = C.MOBILE;

let fails = 0;

function ok(label, cond, detail) {
  if (cond) {
    console.log('PASS ' + label + (detail ? ' :: ' + detail : ''));
  } else {
    fails += 1;
    console.log('FAIL ' + label + (detail ? ' :: ' + detail : ''));
  }
}

function read(p) { return fs.readFileSync(p, 'utf8'); }
function count(hay, needle) { return hay.split(needle).length - 1; }

function checkSyntax(file) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
    return true;
  } catch (e) {
    console.log('  syntax error in ' + file + ': ' + String(e.stderr || e.message).slice(0, 400));
    return false;
  }
}

function unzip(zipPath, dest) {
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  execFileSync('unzip', ['-q', '-o', zipPath, '-d', dest], { stdio: 'inherit' });
}

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}

/* ------------------------------------------------------------- userscript */
const u = read(USER);
const m = read(MOBILE);

ok('userscript version', new RegExp('@version\\s+' + VERSION.replace(/\./g, '\\.')).test(u));
ok('mobile version', new RegExp('@version\\s+' + VERSION.replace(/\./g, '\\.')).test(m));
ok('userscript syntax', checkSyntax(USER));
ok('mobile syntax', checkSyntax(MOBILE));

for (const name of ['AutoTrade', 'AutoCheckin', 'MobAura', 'OreScanner', 'ItemInfo', 'DeathMarker',
  'ChestStealer', 'AutoSort', 'AutoEquip', 'Nuker', 'Scaffold', 'GunInfo', 'RecoilControl', 'SpreadGate',
  'HitMarker', 'DamageNumbers', 'ShotTrace', 'ScopeAlert', 'BombTimer',
  'ViewCone', 'KillFeed', 'AmmoHUD', 'HitSound', 'EconAssist', 'NoSpread',
  'PredictImpact', 'NadePreview', 'TeamPanel', 'Penetration', 'NadeTimer', 'DeathCam', 'LowAmmoAlert']) {
  ok('module ' + name, u.includes("name: '" + name + "'"));
}

ok('deep runtime present', u.includes('__erosclientDeep') && u.includes('erosclient-deep'));
for (const id of ['cheststealer', 'autosort', 'autoequip', 'nuker', 'scaffold']) {
  ok('deep step ' + id, u.includes("['" + id + "', step"));
}
ok('acf selfcheck present', u.includes('__erosclientACF'));
ok('userscript serverscope', u.includes("name: 'ServerScope'") && u.includes('window.__erosclientNet'));
ok('userscript wire table', u.includes('function scopeTable(') && u.includes("'71e74728b7e106f7e5d3854b68de0052'"));
ok('acf governor present', u.includes('governor on') && u.includes("gate: govGate"));
ok('gun runtime present', u.includes('__erosclientGun') && u.includes('spreadNow') && u.includes('XZGUNS'));
ok('gun trigger wired', u.includes('GU.pull(g, true)') || u.includes('GU.pull(g, true) === true'));
ok('gun release on lost target', (u.match(/__erosclientGun\.release/g) || []).length >= 2);
ok('gun pulse step', u.includes("['gunpulse', stepPulse]"));
const fx = [
  ['fx runtime', "window.__erosclientFX"],
  ['fx draw hook', "__erosclientDeep.onDraw(drawAll)"],
  ['fx hurt hook', 'Proto.hurt = wrapped'],
  ['fx bomb timer', "bomb.leftMs"],
  ['fx scope alert', "aimAmount(e)"],
  ['fx tracer trace', "R.trace(g, p, eye, dir"],
  ['fx view cone', 'aimingAtMe'],
  ['fx kill feed', 'pushFeed'],
  ['fx ammo hud', 'ammoCount(p, ammoKey)'],
  ['fx econ preset', 'bomb.preset(preset)'],
  ['fx no spread', 'cheatOf(g)'],
  ['fx impact predict', 'st.impact'],
  ['fx nade sim', 'vel[1] -= 0.05'],
  ['fx team panel', 'bomb.P()'],
  ['fx stage cn', '购买阶段'],
  ['fx penetration', 'rayAabb'],
  ['fx nade timer', 'nadeMarks'],
  ['fx death cam', 'lastHitBy'],
  ['fx low ammo', 'lowWarned']
];
for (const [n2, pat] of fx) ok(n2, u.includes(pat));
ok('aimbot predict', u.includes("num('aimbot', 'predict', 0)") && u.includes('predictMs'));
ok('aura predict', u.includes("num(id, 'predict', 0)"));
ok('triggerbot predict', u.includes("num('triggerbot', 'predict', 0)"));
ok('esp weapon tag', u.includes("flag('esp', 'weapon', false)") && u.includes('ADS'));
/* 画布锚点从 #hud 升级为 .erosclient-hud：防作弊 guard 会把 canvas id 改成 ui，
   旧的 canvas#hud 选择器失配导致画布掉出文档流、命中整体偏移。两种锚点都放行。 */
const hudAnchor = u.includes('canvas.erosclient-hud{position:absolute!important') || u.includes('canvas#hud{position:absolute!important');
ok('overlay fixed css', u.includes("#erosclient-root{position:fixed!important") && (u.includes('html[data-erosclient-open] #erosclient-root>canvas.erosclient-hud{pointer-events:auto') || u.includes('html[data-erosclient-open] #erosclient-root>canvas#hud{pointer-events:auto')));
ok('hud pointer none by default', hudAnchor && u.includes('pointer-events:none!important'));
/* 真实页面命中回归：guard 会把 canvas id 改成 ui，旧 #hud 锚点失配后画布下移 154px，
   鼠标/滚轮全部偏移。稳定锚点、孤儿画布隐藏、非 Modern wheel 分发都必须留在产物里。 */
ok('guard-safe hud class anchor',
  u.includes("canvas.erosclient-hud")
  && u.includes("classList.add('erosclient-hud')")
  && u.includes("document.querySelector('#erosclient-root>canvas.erosclient-hud')")
  && u.includes("document.getElementById('hud')"));
ok('guard orphan canvas hidden',
  u.includes('canvas[data-pot="1"]:not(.erosclient-hud){display:none!important')
  && u.includes('#erosclient-root>canvas.erosclient-hud{position:absolute!important;left:0!important;top:0!important'));
ok('non-modern wheel dispatch',
  u.includes('const style=__cgStyleIdx();')
  && (u.match(/__scrollDispatch\(e\.deltaY \/ s, s\)/g) || []).length >= 1
  && u.includes('__scrollDispatch(-dy / s, s)')
  && u.includes('if(!uiPointerHit(e.clientX,e.clientY)&&!S.down[0]) return;'));
/* 8 套主题共享 frame()：触摸点击必须在 onRender 之前兑现，否则所有主题
   第一帧都读不到点击，表现为手机端慢一拍 / 快速连点丢点击。 */
ok('touch click same-frame dispatch', (() => {
  /* 断言必须针对 main.js 的 frame()：点击兑现在该函数体内、RENDER_MODS 循环之前。
   * 不能用「全文件第一个 m.onRender」——皮肤文件里也有同名调用，位置更早会让
   * 正确实现被误判。这里取点击兑现之后的第一个渲染循环做相对位置判断。 */
  const mark = 'S.clicked[0]=Boolean(S.clicked[0]||__tclk[0]);';
  const at = u.indexOf(mark);
  if (at < 0) return false;
  const render = u.indexOf('m.onRender(dt)', at);
  const loop = u.lastIndexOf('RENDER_MODS', at);
  return render > at && loop > 0 && loop < at
    && (render - at) < 20000
    && !u.includes('触摸事件可能发生在本帧清零之后');
})());
ok('module row single click', (u.match(/setModuleOn\(mod,!mod\.on\)/g) || []).length >= 1 && !u.includes('cfgArmed(mod.name,function(){ setModuleOn'));
ok('vesper single click', u.includes('vsSetOn(m, !m.on)'));
ok('arraylist scale default', u.includes('v:1.0,min:0.2,max:2.0'));
ok('hint kept on touch', u.includes('if(!coarse) setTimeout(killHint,11000)'));
/* 视觉尺寸可调：每个视觉模块都要有自己的 Scale/Size，且运行时真的读它 */
const scalable = [
  ['Keystrokes', "(window.visScaleOf || (() => 1))('Keystrokes')"],
  ['Notifications', "(window.visScaleOf || (() => 1))('Notifications')"],
  ['ItemESP', "num('itemesp', 'size', 1)"],
  ['Breadcrumbs', "num('breadcrumbs', 'size', 1)"],
  ['ScopeAlert', "num('scopealert', 'size', 1)"],
  ['ViewCone', "num('viewcone', 'size', 1)"],
  ['BombTimer', "num('bombtimer', 'size', 1)"],
  ['GunInfo', "num('guninfo', 'size', 1)"]
];
for (const [name, pat] of scalable) ok('scale ' + name, u.includes(pat));
ok('gui scale in K', u.includes('uiScaleK()') && u.includes('S.__uiScale !== ks'));
/* 灵动岛：通知 / 源切换 / 真频谱 / 进度环 */
ok('island notes', u.includes('const ID_NOTES') && u.includes('idPushNote'));
ok('island real spectrum', u.includes('mpBars(22)') && u.includes('function idWave('));
ok('island source tabs', u.includes("['STATUS','MUSIC','TARGET']") && u.includes('ID.pin'));
ok('island ring', u.includes('function idRing(') && u.includes("'Progress Ring'"));
ok('island settings', u.includes("'Toggle Dots'") && u.includes("'Notifications'") && u.includes("'Source'"));
ok('island expanded height', u.includes('Math.round(218*k)'));
/* NoSpread 必须走共享 cheat state（只写 cheatOf 在联机无效） */
ok('cheat state shared', u.includes('window.__erosclientCheat = ensureCheatState') && u.includes('window.__erosclientCheat()'));
ok('nospread uses shared state', u.includes("state.nospread = true") && u.includes("bag0.state.nospread = false"));
ok('guntweaks OR nospread', u.includes("state.nospread = (gt && Boolean(flag('guntweaks', 'spread', true))) || (on('nospread') && ns.spread)")
  && u.includes('spread: Boolean(row.enabled)'));
ok('shot authority badge', u.includes("authority = 'SRV'") && u.includes('弹道：服务端复算'));
ok('nospread room caveat', u.includes('match.srv') && u.includes('SpreadGate'));
/* 官方服那套：SpreadGate 三判据 + RecoilControl 闭环 */
ok('gate single criterion', u.includes('const cone = Math.atan2(hw, d) * DEG;') && u.includes("srv ? 0.95 : 1"));
/* GunPack 段必须自带 E 定义（RecoilControl 的 Mode 下拉用 E） */
ok('gunpack defines E', (() => { const i = u.indexOf("window.__SXSEG='mods/gameplay.js'"); const j = u.indexOf('window.__SXSEG=', i + 10); const seg = u.slice(i, j > 0 ? j : u.length); const g = seg.indexOf('===== modules/Combat/GunPack.js ====='); const c = seg.indexOf('===== modules/Combat/CombatFx.js ====='); return seg.slice(g, c); })().includes('const E = (n, k, vals') && (() => { const i = u.indexOf("window.__SXSEG='mods/gameplay.js'"); const j = u.indexOf('window.__SXSEG=', i + 10); const seg = u.slice(i, j > 0 ? j : u.length); const g = seg.indexOf('===== modules/Combat/GunPack.js ====='); const c = seg.indexOf('===== modules/Combat/CombatFx.js ====='); return seg.slice(g, c); })().includes("E('Mode'"));
ok('no dangling E in gunpack', (() => { const i = u.indexOf("window.__SXSEG='mods/gameplay.js'"); const j = u.indexOf('window.__SXSEG=', i + 10); const seg = u.slice(i, j > 0 ? j : u.length); const g = seg.indexOf('===== modules/Combat/GunPack.js ====='); const c = seg.indexOf('===== modules/Combat/CombatFx.js ====='); return seg.slice(g, c); })().indexOf('const E = (n, k, vals') >= 0);
ok('farm auto pipeline', u.includes('function farmAuto') && u.includes('function farmOne') && u.includes('makeMailbox'));
ok('farm token pool', u.includes('erosclient.bilireg.pool') && u.includes('function poolStats'));
ok('pseudo login client', u.includes('function pseudoLogin') && u.includes('function pseudoBase') && u.includes('installGameToken'));
ok('farm panel buttons', u.includes('小号机全自动') && u.includes('伪登录 8843'));
ok('pseudo url enum', u.includes('pseudoUrl') && u.includes('xz.honghemc.cn:8843'));
/* 第十一轮修复：模块去重 / LoginSpoof / 小号机后端 / 灵动岛边界 */
ok('module dedup in core', u.includes('模块级去重') && u.includes('RAW_MODULES.length = 0'));
ok('loginspoof single def', (fs.readFileSync(path.join(UNIFIED, 'src', 'ui/settings.js'), 'utf8').match(/def\(\s*'LoginSpoof'/g) || []).length === 1);
ok('account suite in ui bundle', (() => { const j = JSON.parse(fs.readFileSync(path.join(UNIFIED, 'tools/segments.json'), 'utf8')); return C.hasSegment('ui', 'modules/Misc/AccountSuite.js'); })());
ok('farm api backend', u.includes('farmApi') && u.includes('/api/bili/farm') && u.includes('farmViaApi'));
ok('island inside bounds', u.includes('完整内收') && u.includes('x=clamp(x,mx,Math.max(mx,LW-w-mx))') && u.includes('ctx.rect(cx-2,y,avail,h)'));
ok('background localhost proxy', (() => { const z = fs.readFileSync(path.join(OUT, 'ErosClient-v' + VERSION + '-chrome.zip')); const zlib = require('zlib'); for (let i = 0; i < z.length - 30; i++) { if (z[i] === 0x50 && z[i + 1] === 0x4b && z[i + 2] === 0x03 && z[i + 3] === 0x04) { const m = z.readUInt16LE(i + 8), cs = z.readUInt32LE(i + 18), nl = z.readUInt16LE(i + 26), el = z.readUInt16LE(i + 28), name = z.slice(i + 30, i + 30 + nl).toString('utf8'); if (name.endsWith('background-360.js')) { const raw = z.slice(i + 30 + nl + el, i + 30 + nl + el + cs); const t = (m === 8 ? zlib.inflateRawSync(raw) : raw).toString('utf8'); return t.includes('8844') && t.includes('Referer') && t.includes('passport.bilibili.com'); } i += 30 + nl + el + cs - 1; } } return false; })());
ok('recoil closed loop', u.includes("'Closed Loop'") && u.includes('st.base = p.pitch'));
ok('recoil hold only', u.includes("'holdonly'") && u.includes('aimLocked'));
ok('guninfo gate badge', u.includes('✓可打'));
ok('arraylist scale improved', u.includes('v:1.0,min:0.2,max:2.0'));
/* 第十二轮：ArrayList 空列表根因 + 灵动岛开关/视觉增强 */
ok('setting filter keeps bare nums', u.includes('const OK_T={b:1,n:1,s:1,e:1,c:1};')
  && u.includes("s.t!=='e'||(Array.isArray(s.vals)&&s.vals.length>0)"));
ok('arraylist truthy visible', u.includes('function modVisible(m){ return !!(m && m.settings && m.settings[0] && m.settings[0].v); }'));
ok('arraylist open-equals-show (no anim/visible/bound filter)',
  !u.includes('if(m.animList<=0.004) continue;') && !u.includes('if(!modVisible(m)) continue;') && !u.includes('if(bound&&m.key===0) continue;'));
ok('arraylist sort align count', u.includes('"Sort By",d:"Length') && u.includes('"Align",d:"列表贴左') && u.includes('"Show Count"'));
ok('arraylist snapshot api', u.includes('window.__erosArrayList=') && u.includes('window.__erosALRows=rows.slice()'));
ok('island toggle passes module object', u.includes('setModuleOn(tm,!tm.on)') && u.includes('setModuleOn(cm,!cm.on)')
  && !u.includes('setModuleOn(t.id,!t.on)'));
ok('island snap and click action', u.includes("'Snap to Anchor'") && u.includes("'Click Action'") && u.includes("'Island Reset'"));
ok('island visual depth', u.includes('ctx.ellipse(x+w/2,y+h/2') && u.includes('斜向折射带') && u.includes('底部内阴影'));
ok('island note animation', u.includes('noteAnim:1, noteKey:') && u.includes("idSpring2(ID,'noteAnim','vNote'"));
ok('island notify api', u.includes('notify:(text,on)=>') && u.includes('toggleModule:(name)=>'));
/* 第十三轮：灵动岛护栏 / 丝滑弹簧 / 新功能 / 油猴开关 */
ok('island content clip', u.includes('function idClipContent(') && u.includes('idClipContent(g,cfg);')
  && u.includes('ctx.restore(); // content clip'));
ok('island tooltip inside', u.includes('提示条画进岛内') && u.includes('const tx=clamp(dx-lw/2,x+4')
  && !u.includes('const ty=(y+h+6+16<=LHs-6)?(y+h+6):(y-22)'));
ok('island springs', u.includes('function idSpring(') && u.includes('function idSpring2(')
  && u.includes("idSpring2(ID,'open','vOpen'") && u.includes("idSpring2(ID,'anim','vAnim'")
  && u.includes("idSpring2(ID,'pulse','vPulse'"));
ok('island no lerp animate in drawIsland', !u.includes('ID.anim=clamp(animate(m.on?1:0'));
ok('island source swap fade', u.includes("idSpring2(ID,'swapA','vSwap',1") && u.includes('const swapAlpha=alpha*'));
ok('island fps sparkline', u.includes('function idSparkline(') && u.includes('ID.fpsHist.push(') && u.includes("'FPS Sparkline'"));
ok('island quick actions', u.includes('ID.quick=[]') && u.includes("'Quick Actions'") && u.includes('ID.hotQuick>=0'));
ok('island hover spring', u.includes("idSpring2(ID,'hoverA','vHover'"));
ok('userscript self-post game frame', u.includes('function gameFrame()')
  && u.includes('ErosClientGames.isGameFrameLocation(location)')
  && u.includes('u.origin === GAME_ORIGIN && u.pathname.indexOf(\'/toy/potatoepic/\') === 0')
  && u.includes('function frameOrigin(frame)')
  && u.includes("frame.contentWindow === window ? '*' : GAME_ORIGIN"));
/* 第十四轮：4 个逻辑 bug 回归（产物级） */
ok('bugfix idTarget single target', u.includes("else if(st.target&&typeof st.target==='object') arr=[st.target];")
  && !u.includes('else if(st.target&&Array.isArray(st.targets)) arr=st.targets;'));
ok('bugfix double-click after hot zones', (() => {
  const a = u.indexOf('if(ID.hotQuick>=0||ID.hotDot>=0||ID.hotCell>=0||ID.hotGrip) ID.lastBodyClick=0');
  const b = u.indexOf('ID.lastBodyClick=now');
  return a > 0 && b > a;
})());
ok('bugfix bridge heartbeat', u.includes('const HEARTBEAT_MS = 1000;')
  && u.includes('if (!beat && payload === last)') && u.includes('lastBeat = now;'));
ok('bugfix transparent clears hot zones', u.includes('ID.cells=null; ID.grip=null; ID.tabs=null; ID.quick=null; ID.hotDot=-1; ID.hotCell=-1; ID.hotQuick=-1;'));
/* 第十五轮：GodMode 直接调用游戏原生创造模式 */
ok('godmode creative functions', u.includes('function godCreativeState()')
  && u.includes('function godCreativeApply(') && u.includes('function godCreativeRelease(')
  && u.includes('function stepGodCreative('));
ok('godmode creative reasserts POTATO downgrade', u.includes("g.mode !== 'creative'")
  && u.includes('POTATO') && u.includes('stepGodCreative(g);'));
ok('godmode creative bypasses setMode', u.includes('直接写 g.mode 和玩家标志，绕开会降级的 setMode')
  && u.includes("g.mode = 'creative'"));
ok('godmode creative settings', u.includes("B('Creative Mode', 'creative'")
  && u.includes("B('Creative NoClip', 'creativeNoclip'"));
ok('godmode creative skips redundant guards', u.includes('const creativeOn = flag(\'godmode\', \'creative\', false) && godCreativeState().active')
  && u.includes('if (creativeOn)'));

/* 第十六轮：ACEvasion v3 —— 新版 v88798 反作弊对抗 */
ok('acevasion module present', u.includes('window.__SXSEG=\'modules/Misc/ACEvasion.js\'')
  && u.includes('ACEvasion'));
ok('acevasion targets v88798', u.includes("target: 'v88798'") && u.includes("ver: '3.0.0'"));
ok('acevasion dual report hook', u.includes('function hookNet(g)') && u.includes('function hookLink(link)')
  && u.includes('p.t === \'flag\''));
ok('acevasion DataChannel peers', u.includes('g.p2pHost.peers.values()') && u.includes('g.p2pGuest.link'));
ok('acevasion scan five vectors', u.includes('/^__sw/i.test(key)') && u.includes("'mark:' + k")
  && u.includes("'creative'") && u.includes("'breakSpeed'") && u.includes('.sw-root, .sw-panel'));
ok('acevasion uses closure not scan attr', u.includes('不是 AntiCheat.scan')
  && u.includes('function simulateScan()'));
ok('acevation clears peer.ac ledger', u.includes('peer.ac') && u.includes('ac.flags = 0')
  && u.includes('ac.hits = []') && u.includes('ac.lowY = undefined'));
ok('acevasion telemetry on false', u.includes('T.on = function aceOn() { return false; }')
  && u.includes('T.flush = function aceFlush()'));
ok('acevasion new telemetry subsystems', u.includes("'Crumbs', 'Instances', 'SensorProbe'")
  && u.includes('/api/telemetry'));
ok('acevasion native disguise', u.includes('function native(fn, raw)') && u.includes('[native code]'));
ok('acevasion exposed diag', u.includes("'__erosclientACE'") && u.includes('simulateScan'));

/* 第十七轮：Silent Aim —— 不瞄准自动打 */
ok('aura silent setting', u.includes("n: 'Silent Aim', k: 'silent'")
  && u.includes('不瞄准自动打'));
ok('aura silent swing setting', u.includes("n: 'Silent Swing', k: 'silentSwing'"));
ok('aura pick silent bypass', u.includes('const silent = !!o.silent;')
  && u.includes('if (!silent && fov < 180 && ang > fov)')
  && u.includes('if (!silent && !walls && !lineOk'));
ok('aura silent skips aim gate', u.includes("const silent = flag(id, 'silent', false);")
  && u.includes('if (!silent) {') && u.includes('const off = aim(g, p, primary, id, dt, instant);'));
ok('aura silent multi-target', u.includes('if (!silent && aim(g, p, e, id, dt, instant) > 8)'));
ok('aura quiet swing', u.includes('const quietSwing = silent && flag(id, \'silentSwing\', true);')
  && u.includes('if (!quietSwing && flag(id, \'swing\', true))'));
ok('aura protocol no look', u.includes("net.send({ t: 'attack', id: nid })")
  && u.includes('服务端按 id 结算，不需要挥击上下文'));
ok('acevasion docs', fs.existsSync(path.join(ROOT, 'erosclient-docs', '1.0.0-反作弊对抗与静默Aura.md')));

/* 第十八轮：PotatoMod 官方桥接 + opsg 签名诊断（v88798 新挖接口） */
ok('modbridge module present', u.includes("window.__SXSEG='modules/Misc/ModBridge.js'")
  && u.includes("name: 'ModBridge'"));
ok('modbridge official entry', u.includes("self.PotatoMod || window.PotatoMod")
  && u.includes("p.code(ID, (api) =>") && u.includes("p._hook()"));
ok('modbridge commands', u.includes("add('sx', function ()") && u.includes("add('sxmods', function ()")
  && u.includes("add('sxapi', function ()") && u.includes("add('sxworld', function ()"));
ok('modbridge world api exposure', u.includes("window.__erosclientModApi = api")
  && u.includes('worldKeys: S.api && S.api.world ? Object.keys(S.api.world) : []'));
ok('modbridge diag', u.includes("'__erosclientBridge'") && u.includes('ready: () => Boolean(S.ready)'));
ok('opsgdiag module present', u.includes("window.__SXSEG='modules/Misc/OpsgDiag.js'")
  && u.includes("name: 'OpsgDiag'"));
ok('opsgdiag hooks signer', u.includes("self.__opsg || window.__opsg")
  && u.includes("'__sxOpsgRawSign'") && u.includes("o.sign = async function (path, pt)"));
ok('opsgdiag strip branch', u.includes("opt('strip', 0) ? '' : out")
  && u.includes('无签名分支'));
ok('opsgdiag records sign', u.includes('S.calls.push(rec)')
  && u.includes('path: String(path || \'\'), pt: String(pt || \'\')'));
ok('opsgdiag diag', u.includes("'__erosclientOpsg'") && u.includes('version: () => S.signerVersion'));
ok('sexploits docs', fs.existsSync(path.join(ROOT, 'erosclient-docs', '1.0.0-接口漏洞挖掘-v88798.md')));

/* 三套移植 UI（Samsara 默认 / Moon / Krs）作为 ClickGui style */
ok('three ui skins present',
  u.includes("window.__SXSEG='modules/Visual/SkinSamsara.js'")
  && u.includes("window.__SXSEG='modules/Visual/SkinMoon.js'")
  && u.includes("window.__SXSEG='modules/Visual/SkinKrs.js'"));
ok('clickgui style has four skins',
  u.includes('vals:["Modern","Fatality","Vesper","Samsara","Moon","Krs","Astolfo","Rise","NextGen"]')
  && u.includes('v:1,vals:["Modern","Fatality","Vesper","Samsara","Moon","Krs","Astolfo","Rise","NextGen"]'));
ok('clickgui default theme is Fatality', u.includes('v:1,vals:["Modern","Fatality"'));
ok('rise ui skin present', u.includes("window.__SXSEG='modules/Visual/SkinRise.js'")
  && u.includes('drawRiseClickGui') && u.includes('RISE_THEMES') && u.includes('__erosclientRise'));
ok('clickgui dispatches rise', u.includes("stName==='Rise'&&typeof window.drawRiseClickGui==='function'"));
ok('rise modules present', u.includes("window.__SXSEG='mods/rise.js'")
  && u.includes('CookieLogin') && u.includes('BPS Counter') && u.includes('__erosclientRiseModules'));
ok('astolfo ui skin present', u.includes("window.__SXSEG='modules/Visual/SkinAstolfo.js'")
  && u.includes('drawAstolfoClickGui') && u.includes('AST_COLORS') && u.includes('__erosclientAst'));
ok('clickgui dispatches astolfo', u.includes("stName==='Astolfo'&&typeof window.drawAstolfoClickGui==='function'"));
ok('fatality search wired', u.includes("(typeof window.__erosFilter === 'function') ? window.__erosFilter(rawMods) : rawMods"));
ok('fatality side index + smooth locate', u.includes('ftCardTargetY') && u.includes('FT_STATE.sideActive')
  && u.includes('FT_STATE.sideScroll'));
ok('fatality window move + persist', u.includes("localStorage.getItem('erosclient-ft-layout')")
  && u.includes("localStorage.setItem('erosclient-ft-layout'") && u.includes('FT_STATE.winDrag'));
ok('fatality toast + exponential motion', u.includes('ftToast(') && u.includes('Math.exp(-Math.max(0, Math.min(0.1, dt))'));
ok('clickgui dispatches three skins',
  u.includes("stName==='Samsara'&&typeof window.drawSamsaraClickGui==='function'")
  && u.includes("stName==='Moon'&&typeof window.drawMoonClickGui==='function'")
  && u.includes("stName==='Krs'&&typeof window.drawKrsClickGui==='function'"));
/* 严格模式块级函数跨段不可见：皮肤入口与共享工具必须显式挂 window */
ok('skin dispatch exports on window',
  u.includes('window.drawRiseClickGui = drawRiseClickGui;')
  && u.includes('window.drawSamsaraClickGui = drawSamsaraClickGui;')
  && u.includes('window.drawMoonClickGui = drawMoonClickGui;')
  && u.includes('window.drawKrsClickGui = drawKrsClickGui;')
  && u.includes('window.drawAstolfoClickGui = drawAstolfoClickGui;')
  && u.includes('window.drawFatalityClickGui = drawFatalityClickGui;')
  && u.includes('window.drawVesperClickGui = drawVesperClickGui;'));
ok('shared helpers exported on window',
  u.includes('window._solF=_solF;window._solLong=_solLong;')
  && u.includes('window.visScaleOf = visScaleOf;'));
ok('samsara opai palette dual', u.includes('SAMSARA_PAL') && u.includes("'Light Pink'") && u.includes('Lavender:'));
ok('samsara island bus', u.includes('window.__erosSamsaraIsland = {') && u.includes('toggle(label, on)'));
ok('samsara hud support', u.includes('samDrawHud') && u.includes('hudMod = getMod(\'Hud\')') && u.includes('act.sort'));
ok('samsara mobile touch', u.includes('__erosSamHudScale') && u.includes('__erosSamTargetReset')
  && u.includes('samHit(gmx, gmy, col.x, col.y, SAM.COL_W, SAM.HEADER_H)'));
ok('moon material seeds', u.includes('MOON_SEEDS') && u.includes('moonPal()') && u.includes('__erosMoonScrollBy'));
ok('krs nanovg palette', u.includes('krsPal()') && u.includes('[26,30,36]') && u.includes('__erosKrsScrollBy'));
ok('touch dispatch four skins', u.includes('style === 3') && u.includes('style === 4')
  && u.includes('style === 5') && u.includes('style === 6'));
ok('pinch hud scale wired', u.includes('__erosSamHudScale') && u.includes('Math.hypot(a.clientX - b.clientX'));
ok('ui skins docs', fs.existsSync(path.join(ROOT, 'erosclient-docs', '1.0.0-三套UI接入-Samsara默认.md')));

ok('nospread step', u.includes("['nospread', stepNoSpread]") && u.includes('cheatOf(g)'));
ok('hud self-heal present', u.includes('ensureHudCanvas') && u.includes('stubCtx'));
ok('mobile shell present', u.includes("BAR_ID = 'erosclient-mobile-shell'") && u.includes('__erosclientMobileShell'));
ok('boot hud idempotent', u.includes("document.getElementById('hud')") && !u.includes("if (document.getElementById('erosclient-root')) {\n    return;"));
ok('account suite present', u.includes('loginspoof') && u.includes('passport.bilibili.com'));

/* 第十三轮：枪战游戏模块分层 —— 43 个 MC 遗留死开关默认隐藏 */
ok('legacy layer defined', u.includes('const LEGACY_NAMES=[')
  && u.includes('"AutoFish"') && u.includes('"Nuker"') && u.includes('"Scaffold"')
  && u.includes('"DragonStatus"') && u.includes('"PortalTracker"'));
ok('legacy flagged on modules', u.includes('m.legacy=ids.some(id=>LEGACY_SET[id]);')
  && u.includes('m.available=!m.legacy;'));
ok('legacy hidden from panel by default', u.includes('BY_CAT=CATS.map(c=>MODS.filter(m=>m.cat===c&&(legacyOn||!m.legacy)))')
  && u.includes('RENDER_MODS=MODS.filter(m=>m.onRender&&(legacyOn||!m.legacy))'));
ok('legacy toggle exposed', u.includes('window.__erosclientShowLegacy=setShowLegacy')
  && u.includes("'Show Legacy Modules'"));
ok('legacy persistence', u.includes("const LEGACY_KEY='erosclient.showLegacy'")
  && u.includes('_showLegacyState=Boolean(v)'));
ok('legacy setting sync after rebuild', u.includes('try{syncLegacySetting();}catch(_){}')
  && u.includes('if(want!==_showLegacyState) setShowLegacy(want);'));

/* 第十四轮：配置 id 断链 —— LowAmmoAlert 面板名与游戏侧读取 id 对齐 */
ok('lowammo id alias', u.includes('lowammoalert:') && u.includes("'lowammo'"));
ok('no duplicate bullettracers alias', (u.match(/bullettracers:/g) || []).length === 1);

/* 第十五轮：step 错误诊断对外可见 —— 排查"功能点了没反应" */
const gsrc = fs.readFileSync(path.join(UNIFIED, 'src', 'extension', 'erosclient-game.js'), 'utf8');
ok('diag api exposed', gsrc.includes('window.__erosclientDiag = function ()')
  && gsrc.includes('out.stepErrors = Object.assign({}, diag.errs)')
  && gsrc.includes('out.configured ='));
ok('diag per-step errors', gsrc.includes('frameErrs[STEPS[i][0]]')
  && gsrc.includes('diag.errs = frameErrs')
  && gsrc.includes('const errKeys = Object.keys(frameErrs)'));
ok('diag loop error separate', gsrc.includes('diag.loopErr =') && gsrc.includes('out.loopError'));

/* 第十八轮：诊断接口一键自检 —— 环境就绪 / 配置送达 / 弹道权威 / 中文结论 */
ok('diag stepTotal', gsrc.includes('out.stepTotal = (Array.isArray(STEPS) ? STEPS.length : 0);'));
ok('diag configDetail delivered keys', gsrc.includes('out.configDetail = detail;')
  && gsrc.includes('detail[id] = keys;')
  && gsrc.includes("if (k === 'on') continue;"));
ok('diag ready environment', gsrc.includes('out.ready = ready;')
  && gsrc.includes('ready.gameReady = !!g;')
  && gsrc.includes('ready.playerCount')
  && gsrc.includes('ready.xzReady = !!XZr;')
  && gsrc.includes('ready.gunCount'));
ok('diag shot authority', gsrc.includes("out.authority = authority;")
  && gsrc.includes("authority = g.match.srv ? 'server' : 'local';"));
ok('diag chinese hints', gsrc.includes('out.hint = hints;')
  && gsrc.includes('游戏对象未就绪')
  && gsrc.includes('弹道为服务端复算'));

/* 第十九轮：深挖游戏源码后的增强 —— 精准命中反馈 / 真实弹匣 / 引擎接口汇总 */
const cfx = fs.readFileSync(path.join(UNIFIED, 'src', 'ext', 'combat.js'), 'utf8');
ok('hit part headshot detected', cfx.includes("const hs = !!(hit && hit.part === 'h');")
  && cfx.includes('const part = (hit && hit.part)'));
ok('hit exact point from engine', cfx.includes('Array.isArray(hit.at) && hit.at.length === 3')
  && cfx.includes('? [hit.at[0], hit.at[1], hit.at[2]]'));
ok('hitmarker headshot gold marker', cfx.includes("head ? 'rgba(255,205,70,0.98)'")
  && cfx.includes("big ? '击杀' : '爆头'"));
ok('damage numbers part coloring', cfx.includes("h.hs ? 'rgba(255,205,70,0.98)'")
  && cfx.includes("h.part === 'l'"));
ok('headshot sound kind', cfx.includes("const head = kind === 'head';")
  && cfx.includes("dead ? 'kill' : (hs ? 'head' : 'hit')"));
ok('ammo cap uses XZ.cap (attachments)', cfx.includes('typeof api.cap === \'function\' ? numOr(api.cap(held), 0) : 0'));
ok('game api accessor exposed', cfx.includes('window.__erosclientGameAPI = function ()')
  && cfx.includes("const capKeys = ['gun', 'isGun', 'isAmmo', 'cap', 'rounds', 'setRounds'")
  && cfx.includes('out.gun = {')
  && cfx.includes('out.shot = api.lastShot;'));
ok('fx stats headshot count', cfx.includes('heads: FX.hits.filter((h) => h.hs).length'));

/* 第十六轮：oneshot 关闭态还原不因 XZ 暂不可用而丢失备份。
   现由 applyGunDamage 统一持有 store.dmgBackup：guns 不存在时直接 return，
   备份不清空，XZ 恢复后的下一帧仍能把原伤害写回。 */
ok('oneshot restore before XZ guard', (() => {
  const i = gsrc.indexOf('function applyGunDamage()');
  const block = gsrc.slice(i, i + 1400);
  const off = block.indexOf("if (!one && !gt)");
  const backup = block.indexOf('store.dmgBackup');
  const gunGuard = block.indexOf('if (!guns)');
  return off >= 0 && backup >= 0 && gunGuard > off
    && gsrc.slice(gsrc.indexOf('function stepOneShot()'), gsrc.indexOf('function stepOneShot()') + 700).includes('applyGunDamage();');
})());
ok('rapidfire restore before guns guard', (() => {
  const i = gsrc.indexOf('function stepGunStats()');
  const block = gsrc.slice(i, i + 1300);
  const off = block.indexOf('if (!rapid && !reload)');
  const guard = block.indexOf('if (!guns) {', block.indexOf('store.gunBackup = null;'));
  const firstGuard = block.indexOf('if (!guns) {');
  return off >= 0 && firstGuard > off && guard >= 0;
})());

/* 合并断言（userscript） */
ok('no KillAura module', !u.includes("id: 'killaura'") && !u.includes("name: 'KillAura'"));
ok('no ESP2D module', !u.includes("id: 'esp2d'") && !u.includes("name: 'ESP2D'"));
ok('no ReachExtend module', !u.includes("name: 'ReachExtend'"));
ok('no TargetInfo module', !u.includes("name: 'TargetInfo'"));
ok('no TargetHUD2 module', !u.includes("name: 'TargetHUD2'"));
ok('no Session Timer module', !u.includes("name: 'Session Timer'"));
ok('single Radar module', count(u, "name: 'Radar'") === 1, 'n=' + count(u, "name: 'Radar'"));
ok('single TargetHUD module', count(u, "name: 'TargetHUD'") === 1, 'n=' + count(u, "name: 'TargetHUD'"));
ok('single Crosshair module', count(u, "name: 'Crosshair'") === 1, 'n=' + count(u, "name: 'Crosshair'"));
ok('single ESP module', count(u, "name: 'ESP'") === 1, 'n=' + count(u, "name: 'ESP'"));
ok('single StepUp module', count(u, "name: 'StepUp'") === 1, 'n=' + count(u, "name: 'StepUp'"));
ok('single Reach module', count(u, "name: 'Reach'") === 1, 'n=' + count(u, "name: 'Reach'"));
ok('single Aura module', count(u, "name: 'Aura'") === 1, 'n=' + count(u, "name: 'Aura'"));

/* 段清单 */
const segs = JSON.parse(read(path.join(UNIFIED, 'tools', 'segments.json')));
ok('segment lists unique', new Set(segs.userscript).size === segs.userscript.length
  && new Set(segs.ui).size === segs.ui.length, 'u=' + segs.userscript.length + ' ui=' + segs.ui.length);
ok('no erosclient-extra segment', !segs.userscript.includes('extension/erosclient-extra.js')
  && !segs.game.includes('extension/erosclient-extra.js'));

/* --------------------------------------------------------------- variants */
unzip(path.join(OUT, 'ErosClient-v' + VERSION + '-All.zip'), path.join(TMP, 'all'));

for (const v of ['chrome', 'firefox', 'mobile', 'mv2']) {
  const zp = path.join(OUT, 'ErosClient-v' + VERSION + '-' + v + '.zip');
  ok(v + ' zip exists', fs.existsSync(zp));
  const dest = path.join(TMP, v);
  unzip(zp, dest);
  const files = walk(dest);

  const mf = files.find((p) => path.basename(p) === 'manifest.json');
  let mj = null;
  try { mj = JSON.parse(read(mf)); } catch (_) {}
  ok(v + ' manifest', !!mj && mj.version === VERSION);

  const uiB = files.find((p) => path.basename(p) === '__bundle-ui.js');
  const gB = files.find((p) => path.basename(p) === '__bundle-game.js');
  ok(v + ' ui bundle syntax', checkSyntax(uiB));
  ok(v + ' game bundle syntax', checkSyntax(gB));

  // 单一顶层目录：包里不许再出现旧版本名（1.9.24 / 1.9.25 …）的目录，
  // 那条历史是「整包 + 增量目录」叠加打包留下的，1.9.28 起改成合并。
  {
    const tops = fs.readdirSync(dest).filter((n) => fs.statSync(path.join(dest, n)).isDirectory());
    ok(v + ' single top dir', tops.length === 1 && tops[0] === 'ErosClient-v' + VERSION + '-' + v, tops.join(','));
    ok(v + ' no legacy version dir', !tops.some((n) => /ErosClient-v1\.9\.(2[0-7])/.test(n)));
  }

  // manifest 里声明的每个具体文件都必须真的在包里（cookie-writer 那次就是被目录去重删掉的）
  if (mj) {
    const root = path.join(dest, 'ErosClient-v' + VERSION + '-' + v);
    const rel = new Set(files.map((p) => path.relative(root, p).split(path.sep).join('/')));
    const wanted = [];
    for (const g of (mj.web_accessible_resources || [])) {
      for (const r of (g.resources || [])) if (!r.includes('*')) wanted.push(r);
    }
    for (const cs of (mj.content_scripts || [])) {
      for (const r of (cs.js || []).concat(cs.css || [])) wanted.push(r);
    }
    if (mj.background && mj.background.service_worker) wanted.push(mj.background.service_worker);
    const missing = wanted.filter((r) => !rel.has(r));
    ok(v + ' manifest refs present', missing.length === 0, missing.join(','));
  }

  const uiSrc = read(uiB);
  ok(v + ' deep pack in ui', uiSrc.includes("name: 'AutoTrade'") && uiSrc.includes("name: 'OreScanner'"));
  ok(v + ' no esp2d in ui', !uiSrc.includes("id: 'esp2d'") && !uiSrc.includes("name: 'ESP2D'"));
  ok(v + ' no targetinfo in ui', !uiSrc.includes("name: 'TargetInfo'"));
  ok(v + ' no killaura in ui', !uiSrc.includes("id: 'killaura'"));
  ok(v + ' solo targethud', count(uiSrc, "name: 'TargetHUD'") === 1, 'n=' + count(uiSrc, "name: 'TargetHUD'"));

  const gSrc = read(gB);
  ok(v + ' deep runtime in game', gSrc.includes('__erosclientDeep'));
  ok(v + ' game has humanized aim', gSrc.includes("num('aimbot', 'jitter'") && gSrc.includes('EaseOut'));
  ok(v + ' game no targetinfo step', !gSrc.includes("['targetinfo'"));
  ok(v + ' game targethud step', gSrc.includes("['targethud', stepTargetHUD2]"));

  // ServerScope：服务端权威观测 + wire 字段表复算 + 上行信任表 + 受控探针
  ok(v + ' serverscope step', gSrc.includes("['serverscope', stepServerScope]"));
  ok(v + ' serverscope wire table', gSrc.includes('SCOPE_SEED_DEFAULT') && gSrc.includes('function scopeTable('));
  ok(v + ' serverscope trust map', gSrc.includes('function scopeTrustMap(') && gSrc.includes("t: 'shp'"));
  ok(v + ' serverscope uplink table',
    gSrc.includes('const SCOPE_UPLINK') && gSrc.includes('const SCOPE_DOWNLINK')
    && gSrc.includes('function scopeUplink('));
  ok(v + ' serverscope probe', gSrc.includes('function scopeMutate(') && gSrc.includes("key === 'origin'"));
  ok(v + ' serverscope probe s target', gSrc.includes("key === 'hp'") && gSrc.includes("key === 'gun'")
    && gSrc.includes("key === 'input'") && gSrc.includes("key === 'stamp'"));
  ok(v + ' serverscope probe h target', gSrc.includes("msg.t === 'h'") && gSrc.includes("key !== 'hit'"));
  ok(v + ' serverscope preset target map',
    gSrc.includes('SCOPE_PRESET_META') && gSrc.includes('function scopePresetTarget('));
  ok(v + ' serverscope claim ledger', gSrc.includes('function scopeClaim(') && gSrc.includes('function scopeClaimView('));
  ok(v + ' serverscope api', gSrc.includes('window.__erosclientNet')
    && gSrc.includes('uplink: scopeUplink') && gSrc.includes('claims()'));
  ok(v + ' serverscope hud draw', gSrc.includes('function drawNet(') && gSrc.includes('drawNet(ctx, g);'));
  ok(v + ' serverscope hud claims line', gSrc.includes("'上行 s'") && gSrc.includes('dmg峰'));
  // 预编码旁路（天梯局 wa / 2v2 服务端 so）：只能在房间 ws 实例上解-改-重编
  ok(v + ' serverscope wire envelope', gSrc.includes('function scopeSplitEnvelope(')
    && gSrc.includes('function scopeRewriteWire('));
  ok(v + ' serverscope ws instance hook', gSrc.includes('function scopeWatchWs(')
    && gSrc.includes('Object.defineProperty(ws, \'__erosScopeWs\''));
  ok(v + ' serverscope ws ctor proxy', gSrc.includes('function scopeHookWsCtor(')
    && gSrc.includes('new Proxy(Native') && gSrc.includes('Reflect.construct(Target, args'));
  ok(v + ' serverscope never patches prototype', !gSrc.includes('WebSocket.prototype.send =')
    && !gSrc.includes('WebSocket.prototype.onmessage'));
  ok(v + ' serverscope step hooks ws', /scope\.started = true;[\s\S]{0,200}scopeHookWsCtor\(\);/.test(gSrc));
  ok(v + ' serverscope wire state exposed', gSrc.includes('wire: {') && gSrc.includes('lastT: scope.wire.lastT'));
  ok(v + ' serverscope watch api', gSrc.includes('watch() {') && gSrc.includes('scopeHookWsCtor();'));
  // 下行面：P2P 房主判的伤害只有客机本地这一个处置点，三档探针覆盖上/下行两侧
  ok(v + ' serverscope down rewrite', gSrc.includes('function scopeRewriteIn(')
    && gSrc.includes("via: 'down'"));
  ok(v + ' serverscope down hooked in link', gSrc.includes('scopeRewriteIn(kind, msg)')
    && !gSrc.includes('scopeOnIn(kind, arguments[0])'));
  ok(v + ' serverscope preset dir', gSrc.includes('function scopePresetDir(')
    && gSrc.includes("dir: 'down'") && gSrc.includes("dir: 'up'"));
  ok(v + ' serverscope p2p probe targets', gSrc.includes("msg.t === 'hurt'")
    && gSrc.includes("msg.t === 'drop'") && gSrc.includes("msg.t === 'hit'"));
  ok(v + ' serverscope p2p ledger', gSrc.includes('p2p: { hurt: 0, dmg: 0, give: 0 }')
    && gSrc.includes("kind === 'p2p' && t === 'hurt'"));
  ok(v + ' serverscope downlink p2p rows', gSrc.includes("ch: 'p2p', t: 'hurt'")
    && gSrc.includes('host-raw'));
  ok(v + ' serverscope hud down line', gSrc.includes("'下行 hurt '") && gSrc.includes('hud.probe.dir'));
  // 天梯局下行面：shp/sb 是预编码字符串，只能在 ws 实例 onmessage 上解-改-重编
  ok(v + ' serverscope down wire rewrite', gSrc.includes('function scopeRewriteWireIn(')
    && gSrc.includes("via: 'down-wire'"));
  ok(v + ' serverscope ws onmessage own accessor', gSrc.includes("Object.defineProperty(ws, 'onmessage'")
    && gSrc.includes('nativeSet.call(ws, handler)'));
  ok(v + ' serverscope host two arg onMsg', gSrc.includes('function erosclientScopeHostMsg(peer, frame)')
    && gSrc.includes('arguments[1] = next'));
  ok(v + ' serverscope srvhp/srvpos presets', gSrc.includes("key !== 'srvhp'")
    && gSrc.includes("key !== 'srvpos'") && gSrc.includes('function scopeLocalPos('));
  ok(v + ' serverscope ui 18 presets', uiSrc.includes("'Host Hurt'")
    && uiSrc.includes("'Drop Stack'") && uiSrc.includes("'Host Judge'")
    && uiSrc.includes("'Server HP'") && uiSrc.includes("'Server Snap'"));
  ok(v + ' ui serverscope module', uiSrc.includes("name: 'ServerScope'")
    && count(uiSrc, "name: 'ServerScope'") === 1, 'n=' + count(uiSrc, "name: 'ServerScope'"));
  ok(v + ' ui serverscope probe enum', uiSrc.includes("'Self HP'") && uiSrc.includes("'Hit Damage'")
    && uiSrc.includes("'Input Flags'"));

  /* 源码合并后：独立段收拢进 bundle，仍以 __SXSEG / __SX_FAIL 段标记保留可审计性 */
  const checkSeg = (bundle, orig) => {
    const f = files.find((p) => p.replace(/\\/g, '/').endsWith('/' + bundle));
    return Boolean(f && read(f).includes(orig) && checkSyntax(f));
  };
  ok(v + ' deep file present', checkSeg('extension/erosclient-altkey-deep.js', 'extension/erosclient-deep.js'));
  ok(v + ' acf file present', checkSeg('modules/extra-bundle.js', 'modules/Misc/ACFortify.js'));
  ok(v + ' account file present', checkSeg('modules/account-bundle.js', 'modules/Misc/AccountSuite.js'));

  const bg = files.find((p) => /background.*\.js$/.test(path.basename(p)));
  ok(v + ' cookie bridge', !!bg && read(bg).includes('erosclient-cookie-set'));
  ok(v + ' bili-http bridge', !!bg && read(bg).includes('erosclient-bili-http')
    && read(bg).includes('passport.bilibili.com'));
  /* 背景脚本必须语法有效：\/ 少一层转义会让 // 吞掉整行，字符串匹配看不出来 */
  const bgFiles = files.filter((p) => /background.*\.js$/.test(path.basename(p)));
  ok(v + ' all background js syntax', bgFiles.length > 0 && bgFiles.every(checkSyntax),
    bgFiles.map((p) => path.basename(p)).join(','));
  ok(v + ' bridge regex intact', !!bg && read(bg).includes('/^https?:\\/\\//.test(url)')
    && read(bg).includes('replace(/^\\.+/, \'\')'));

  const allCopy = path.join(TMP, 'all', 'ErosClient-v' + VERSION + '-' + v + '.zip');
  ok(v + ' all.zip identical', fs.existsSync(allCopy)
    && Buffer.compare(fs.readFileSync(zp), fs.readFileSync(allCopy)) === 0);
}

/* 统一源码回构一致性
 * 构建侧 buildUserscript() 是 preamble + userOrder.map(src).join('')，**不剥离 glue**，
 * 所以这里也必须原样拼接；早先按 bundleBody 去剥反而会假失败。 */
const rebuilt = read(path.join(UNIFIED, 'src', '_preamble.js'))
  + segs.userscript.map((p) => read(path.join(UNIFIED, 'src', p))).join('');
const norm = (s) => s.replace(/@version\s+[\d.]+/, '@version X').replace(/@description[^\n]*/g, '');
ok('userscript rebuilt from source', norm(rebuilt) === norm(u), 'len ' + rebuilt.length + ' vs ' + u.length);

console.log('\nFAILURES: ' + fails);
process.exit(fails ? 1 : 0);
