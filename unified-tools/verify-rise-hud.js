/* Rise HUD 三件套专项验证：
 * 1. Rise Interface HUD（4 模式 + 30 项设置）落地
 * 2. frost 毛玻璃层（DOM backdrop-filter）
 * 3. NameTags 3D 投影通道（游戏帧桥接 + 外框绘制）
 */
'use strict';
const fs = require('fs');
const C = require('./lib/config');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let fails = 0, passes = 0;
function ok(name, cond) {
  if (cond) { passes++; console.log('PASS ' + name); }
  else { fails++; console.log('FAIL ' + name); }
}
function read(p) { return (p.includes("/src/") || p.startsWith("src/")) ? C.readSrc(p) : fs.readFileSync(path.join(ROOT, p), 'utf8'); }

const SEGS = JSON.parse(read('erosclient-unified/tools/segments.json'));
const hud = read('erosclient-unified/src/modules/Visual/RiseHud.js');
const bridge = read('erosclient-unified/src/extension/potato-game-bridge.js');
const pre = read('erosclient-unified/src/_preamble.js');
const built = read(C.USER_REL);

/* 1. 接线 */
ok('hud in userscript segments', C.hasSegment('userscript', 'modules/Visual/RiseHud.js'));
ok('hud in ui segments', C.hasSegment('ui', 'modules/Visual/RiseHud.js'));
ok('hud segment marker', hud.includes("window.__SXSEG='modules/Visual/RiseHud.js'"));
ok('hud whitelist global', pre.includes("'__erosclientRiseHud'"));
ok('built has hud module', built.includes("name:'Rise Interface'"));

/* 2. Interface HUD 四模式 + 30 项设置 */
ok('register Rise Interface', hud.includes("name:'Rise Interface'"));
ok('four modes', /vals:\['Modern','Wurst','Classic','Creida'\]/.test(hud));
for (const s of ['Mode','ArrayList Color Mode','ArrayList Font','Shader Effect','Drop Shadow','Sidebar','BackGround','ArrayList Alignment','Arraylist Side Bar','Arraylist Background','Show Fps','Show Time','Show Ping','Show Coordinates','Suffix','Lowercase','Remove Spaces','Shaders','Blur Radius','Blur Compression','Bloom Radius','Bloom Compression','Background Alpha','Rounding Radius','Information Type']) {
  ok('setting ' + s, hud.includes("n:'" + s + "'"));
}
for (const fn of ['function modern()','function wurst()','function classic()','function creida()']) {
  ok('render ' + fn.slice(9,-2), hud.includes(fn));
}
ok('theme watermark Eros', hud.includes("const lg='Eros'"));
ok('custom client name', hud.includes("my('Custom Client Name'"));
ok('xyz + seed info', hud.includes("hudState.xyz") && hud.includes("hudState.seed"));
ok('CN module names via modName', hud.includes("e.m.name") && hud.includes("modName"));

/* 3. frost 毛玻璃 */
ok('frost layer element', hud.includes("frostLayer.id='eros-rise-frost'"));
ok('backdrop-filter blur', hud.includes('backdropFilter') && hud.includes('webkitBackdropFilter'));
ok('frost respects Shaders toggle', hud.includes("myFlag('Shaders', true)"));
ok('frost cleared on disable', hud.includes('clearFrost(); }'));
ok('frost diagnostics', hud.includes('frost:{active:'));

/* 4. NameTags 3D 投影通道（游戏帧） */
ok('bridge nametags channel', bridge.includes("channel: 'erosclient-nametags'"));
ok('bridge nametags config handler', bridge.includes("data.channel === 'erosclient-nametags' && data.type === 'config'"));
ok('bridge nameTagConfig', bridge.includes('let nameTagConfig'));
ok('bridge 8-corner projection', bridge.includes('nameTagCorners[7]') && bridge.includes('projectNameTag'));
ok('bridge frustum cull', bridge.includes('<= 0.06'));
ok('bridge posts nametags', bridge.includes('postNameTags(now)'));
ok('bridge animal filter', bridge.includes('NAME_TAG_ANIMALS'));
ok('bridge hp/team/boost', bridge.includes('mate:') && bridge.includes('boost:') && bridge.includes('hp:'));

/* 5. NameTags 外框绘制 */
ok('hud receives nametags channel', hud.includes("d.channel === 'erosclient-nametags'"));
ok('hud smoothTags', hud.includes('function smoothTags(list)'));
ok('hud nametagsDraw', hud.includes('function nametagsDraw()'));
ok('hud send nametag config', hud.includes('sendNametagConfig()'));
ok('register Rise NameTags', hud.includes("name:'Rise NameTags'"));
ok('nametag settings', hud.includes("n:'NameTag Style'") && hud.includes("n:'Show Health'") && hud.includes("n:'Player Teammates'"));

/* 6. 诊断出口 */
ok('diagnostics report', hud.includes('window.__erosclientRiseHud=') && hud.includes('report(){'));
ok('setMode diagnostic', hud.includes('setMode(i)'));
ok('zero-degrade default off', hud.includes("name:'Rise Interface'") && /defaultOn:false/.test(hud.slice(hud.indexOf("name:'Rise Interface'"), hud.indexOf("name:'Rise NameTags'"))));

console.log('\nRISE HUD FAILURES ' + fails + ' / PASS ' + passes);
process.exit(fails ? 1 : 0);
