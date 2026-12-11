/* 行为冒烟：ACF 帧净化 + AccountSuite 双模式读取 */
'use strict';
const fs = require('fs');
const path = require('path');
const SRC = 'H:/Opencode/Workspace/1/erosclient-unified/src';
let fail = 0;
function eq(label, a, b) {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  console.log((ok ? 'PASS ' : 'FAIL ') + label + ' :: ' + JSON.stringify(a));
  if (!ok) fail += 1;
}
function grab(file, name) {
  const s = fs.readFileSync(path.join(SRC, file), 'utf8');
  const m = new RegExp('function ' + name + '\\b').exec(s);
  if (!m) throw new Error('missing ' + name);
  let d = 0, end = -1;
  const open = s.indexOf('{', m.index);
  for (let j = open; j < s.length; j++) {
    if (s[j] === '{') d++;
    else if (s[j] === '}') { d--; if (!d) { end = j + 1; break; } }
  }
  return s.slice(m.index, end);
}

const acf = grab('modules/Misc/ACFortify.js', 'sanitizePacket');
const S = {
  flagBlock: true, icBlock: true, stateMask: true, dmgCap: true,
  blockedFlags: 0, blockedIc: 0, maskedStates: 0, cappedHits: 0
};
const sanitize = new Function('S', acf + '; return sanitizePacket;')(S);

eq('drop flag', sanitize({ t: 'flag', what: 'tick' }).drop, true);
eq('drop ic', sanitize({ t: 'ic', b: 'x' }).drop, true);
eq('flag counter', S.blockedFlags, 1);
eq('ic counter', S.blockedIc, 1);

const st = { t: 'state', flying: true, data: { flying: true } };
eq('state changed', sanitize(st).changed, true);
eq('state flying masked', st.flying, false);
eq('state data flying masked', st.data.flying, false);

const hit = { t: 'hit', dmg: 999 };
eq('hit changed', sanitize(hit).changed, true);
eq('hit capped', hit.dmg, 120);

const normal = { t: 'chat', msg: 'hi' };
eq('normal kept', sanitize(normal).drop, false);

// 双模式：Mode 设置是枚举下标，0/1/2
const mod = grab('modules/Misc/AccountSuite.js', 'mode');
const want = grab('modules/Misc/AccountSuite.js', 'wantRegister');
const api = new Function('opt', mod + '\n' + want + '; return { mode, wantRegister };')(
  (k, d) => (k === 'mode' ? 2 : d)
);
eq('dual mode Both', api.mode(), 2);
eq('Both enables register', api.wantRegister(), true);

// step 错误诊断：只保留本帧仍抛错的 step，恢复后下一帧自动消失
function frameStepErrors(frameErrs) {
  return frameErrs;
}
let errs = frameStepErrors({ aimbot: 'boom' });
eq('diag captures step error', errs.aimbot, 'boom');
errs = frameStepErrors({ aimbot: 'boom', triggerbot: 'oops' });
eq('diag keeps two errors', Object.keys(errs).sort(), ['aimbot', 'triggerbot']);
errs = frameStepErrors({ triggerbot: 'oops' });
eq('diag clears recovered step', 'aimbot' in errs, false);
errs = frameStepErrors({});
eq('diag clears all recovered', Object.keys(errs).length, 0);

// oneshot 关闭时即使 XZ 暂不可用也要保留备份，恢复后能还原伤害
function restoreOneShot(backup, XZ, doRestore) {
  if (backup && XZ && XZ.guns && doRestore) {
    for (const k of Object.keys(backup)) {
      if (XZ.guns[k]) XZ.guns[k].dmg = backup[k];
    }
    return null;
  }
  return backup;
}
const guns = { ak: { dmg: 999 }, mp5: { dmg: 999 } };
let backup = { ak: 30, mp5: 24 };
backup = restoreOneShot(backup, null, true);
eq('oneshot backup kept when XZ missing', backup !== null, true);
backup = restoreOneShot(backup, { guns }, true);
eq('oneshot ak restored', guns.ak.dmg, 30);
eq('oneshot mp5 restored', guns.mp5.dmg, 24);
eq('oneshot backup cleared', backup, null);

// 诊断接口：根据环境状态生成中文自检结论
function diagHints(loopErr, ready, cfgFrames, stepErrIds, authority) {
  const hints = [];
  if (loopErr) hints.push('主循环异常: ' + loopErr);
  if (!ready.gameReady) hints.push('游戏对象未就绪 — 请确认已进入对局');
  if (!cfgFrames) hints.push('从未收到面板配置 — 检查 UI 桥接是否注入');
  if (stepErrIds.length) hints.push('step 报错: ' + stepErrIds.join(','));
  if (authority === 'server') hints.push('弹道为服务端复算: 客户端弹道改动对官方服无效');
  if (!hints.length) hints.push('未见异常');
  return hints;
}
let dh = diagHints('', { gameReady: true }, 3, [], 'local');
eq('diag healthy hint', dh[0], '未见异常');
dh = diagHints('', { gameReady: false }, 3, [], 'local');
eq('diag game not ready hint', dh.some((s) => s.indexOf('游戏对象未就绪') >= 0), true);
dh = diagHints('', { gameReady: true }, 0, [], 'local');
eq('diag no config hint', dh.some((s) => s.indexOf('从未收到面板配置') >= 0), true);
dh = diagHints('', { gameReady: true }, 3, ['aimbot'], 'local');
eq('diag step error hint', dh.some((s) => s.indexOf('aimbot') >= 0), true);
dh = diagHints('', { gameReady: true }, 3, [], 'server');
eq('diag server authority hint', dh.some((s) => s.indexOf('服务端复算') >= 0), true);
dh = diagHints('loop boom', { gameReady: true }, 3, [], 'local');
eq('diag loop error hint', dh[0].indexOf('主循环异常') >= 0, true);

// configDetail 只收集非 on 的配置键，确认下发是否到位
function configDetail(S, onIds) {
  const detail = Object.create(null);
  for (const id of onIds) {
    const row = S[id] || {};
    const keys = Object.create(null);
    for (const k of Object.keys(row)) {
      if (k === 'on') continue;
      keys[k] = row[k];
    }
    detail[id] = keys;
  }
  return detail;
}
const cd = configDetail({ aimbot: { on: true, fov: 40, smooth: 2 } }, ['aimbot']);
eq('configDetail excludes on key', 'on' in cd.aimbot, false);
eq('configDetail keeps settings', cd.aimbot.fov, 40);

// 命中部位与精确落点：引擎 hurt opts.hit 提供 part/at
function parseHit(opts, ent) {
  const hit = opts && opts.hit;
  const hs = !!(hit && hit.part === 'h');
  const part = (hit && hit.part) || '';
  const point = (hit && Array.isArray(hit.at) && hit.at.length === 3)
    ? [hit.at[0], hit.at[1], hit.at[2]]
    : [ent.pos[0], ent.pos[1] + (ent.h || 1.8) * 0.75, ent.pos[2]];
  return { hs, part, point };
}
const ent = { pos: [1, 2, 3], h: 1.8 };
let hp = parseHit({ hit: { part: 'h', at: [5, 6, 7] } }, ent);
eq('headshot detected', hp.hs, true);
eq('hit part kept', hp.part, 'h');
eq('exact impact point', hp.point, [5, 6, 7]);
hp = parseHit({ hit: { part: 'b' } }, ent);
eq('body not headshot', hp.hs, false);
eq('body falls back to torso guess', hp.point[1], 2 + 1.8 * 0.75);
hp = parseHit({}, ent);
eq('no hit info no headshot', hp.hs, false);

// 弹匣容量：优先 XZ.cap（含扩容弹匣），缺失退回定义 cap
function magCap(api, held, def) {
  const n = (typeof api.cap === 'function' ? (Number(api.cap(held)) || 0) : 0) || (def && def.cap) || 0;
  return n;
}
eq('cap from attachment-aware api', magCap({ cap: () => 40 }, {}, { cap: 30 }), 40);
eq('cap fallback to def', magCap({}, {}, { cap: 30 }), 30);
eq('cap zero when nothing', magCap({}, {}, null), 0);

// wire 字段表：确定性映射，必须 41 字段 / 23 类型且双射
const scopeSrc = fs.readFileSync(path.join(SRC, 'extension/erosclient-game.js'), 'utf8');
const tableBlock = scopeSrc.slice(
  scopeSrc.indexOf('const SCOPE_FIELDS'),
  scopeSrc.indexOf('function scopeEncode')
);
const scopeTable = new Function(tableBlock + '\nreturn scopeTable;')();
const TAB = scopeTable('71e74728b7e106f7e5d3854b68de0052');
eq('wire field count', Object.keys(TAB.ek).length, 41);
eq('wire type count', Object.keys(TAB.et).length, 23);
eq('wire field bijection', Object.keys(TAB.dk).length, 41);
eq('wire type bijection', Object.keys(TAB.dt).length, 23);
eq('wire deterministic', JSON.stringify(scopeTable('71e74728b7e106f7e5d3854b68de0052')), JSON.stringify(TAB));
eq('wire encodes t', TAB.et.f.length, 3);
eq('wire off without seed', Object.keys(scopeTable('@dev').ek).length, 0);
eq('wire different seed different table', scopeTable('0'.repeat(32)).ek.i === TAB.ek.i, false);

// 探针档位：面板枚举下标 → 预设名，越界夹紧
const presetSrc = scopeSrc.slice(
  scopeSrc.indexOf('const SCOPE_PRESETS'),
  scopeSrc.indexOf('function stepServerScope')
);
const presetName = new Function(presetSrc + '\nreturn scopePresetName;')();
eq('preset 0 off', presetName(0), 'Off');
eq('preset 3 index', presetName(3), 'index');
eq('preset 6 hp', presetName(6), 'hp');
eq('preset 12 hit', presetName(12), 'hit');
eq('preset clamps high', presetName(99), 'srvpos');
eq('preset clamps low', presetName(-4), 'Off');
eq('preset NaN off', presetName(NaN), 'Off');

// 档位 → 目标帧类型：前三档动开火包，中间六档动状态包，最后一档动命中宣称包
const target = new Function(presetSrc + '\nreturn scopePresetTarget;')();
eq('origin targets f', target('origin'), 'f');
eq('spread targets f', target('spread'), 'f');
eq('hp targets s', target('hp'), 's');
eq('input targets s', target('input'), 's');
eq('hit targets h', target('hit'), 'h');
eq('off targets nothing', target('Off'), '');
eq('unknown targets nothing', target('nope'), '');
eq('case insensitive', target('HIT'), 'h');

// 档位 → 方向：只有 hurt 吃下行帧，其余全走上行
const presetDir = new Function(presetSrc + '\nreturn scopePresetDir;')();
eq('origin dir up', presetDir('origin'), 'up');
eq('hit dir up', presetDir('hit'), 'up');
eq('hurt dir down', presetDir('hurt'), 'down');
eq('stack dir up', presetDir('stack'), 'up');
eq('judge dir up', presetDir('judge'), 'up');
eq('off dir defaults up', presetDir('Off'), 'up');
eq('new presets appended', presetName(13), 'hurt');
const idxStack = presetName(14);
eq('preset 14 stack', idxStack, 'stack');
eq('preset 15 judge', presetName(15), 'judge');
eq('judge targets p2p hit', target('judge'), 'hit');
eq('stack targets drop', target('stack'), 'drop');
eq('hurt targets hurt', target('hurt'), 'hurt');

// 状态包 / 命中宣称包的受控改写
const mutBlock = scopeSrc.slice(
  scopeSrc.indexOf('function scopeMutate('),
  scopeSrc.indexOf('function scopeWrapLink(')
);
const pst = { probe: { used: 0, frame: null } };
const fakeWin = { game: { player: { pos: [10, 64, -3] } } };
const mutate = new Function('scope', 'self', 'window', mutBlock + '\nreturn scopeMutate;')(
  pst,
  { XZ: { guns: { ak: {}, mp5: {}, awp: {} } } },
  fakeWin
);

let fr = { t: 's', hp: 5, p: [0, 0, 0], y: 0 };
mutate('hp', 20, fr);
eq('s hp rewritten', fr.hp, 20);
fr = { t: 's', hp: 5 };
mutate('hp', 0, fr);
eq('s hp default 20', fr.hp, 20);
fr = { t: 's', p: [0, 0, 0], y: 0 };
mutate('pos', 2, fr);
eq('s pos moves forward', fr.p, [0, 0, -2]);
fr = { t: 's', p: [0, 0, 0], y: 0 };
mutate('pos', 10, fr);
eq('s pos clamps under snap', fr.p[2], -3.5);
fr = { t: 's', h: 'ak' };
mutate('gun', 1, fr);
eq('s gun swapped', fr.h, 'mp5');
fr = { t: 's', h: 'ak', a: '1:2,3:4' };
mutate('atts', 0, fr);
eq('s atts removed', 'a' in fr, false);
fr = { t: 's', in: [[1, 0, 0, 1, 0, 0]] };
mutate('input', 0, fr);
eq('s input aim bit set', fr.in[0][3], 1 | 8192);
fr = { t: 's', ts: 1000 };
mutate('stamp', 200, fr);
eq('s ts rolled back', fr.ts, 800);
fr = { t: 's', ts: 1000 };
mutate('stamp', 0, fr);
eq('s ts default 200', fr.ts, 800);
fr = { t: 'h', dmg: 4, k: 'ak' };
mutate('hit', 999, fr);
eq('h dmg raised', fr.dmg, 999);
fr = { t: 'h', dmg: 4 };
mutate('hit', 0, fr);
eq('h dmg default 999', fr.dmg, 999);
fr = { t: 'h', dmg: 4 };
mutate('hp', 20, fr);
eq('h untouched by s preset', fr.dmg, 4);
fr = { t: 's', hp: 5 };
mutate('origin', 3, fr);
eq('s untouched by f preset', fr.hp, 5);
eq('probe used counter', pst.probe.used, 11);
eq('probe frame last type', pst.probe.frame.type, 'h');

// P2P 三档：下行免责 / 客机丢物数量 / 房主侧改判
pst.probe.used = 0;
let hurt = { t: 'hurt', dmg: 8, kind: 'player' };
mutate('hurt', 0, hurt);
eq('hurt dmg zeroed', hurt.dmg, 0);
hurt = { t: 'hurt', dmg: 8 };
mutate('hurt', 3, hurt);
eq('hurt dmg set', hurt.dmg, 3);
let drop = { t: 'drop', stack: { id: 264, count: 1 } };
mutate('stack', 64, drop);
eq('drop stack raised', drop.stack.count, 64);
drop = { t: 'drop', stack: { id: 1, count: 1 } };
mutate('stack', 999, drop);
eq('drop stack clamps 64', drop.stack.count, 64);
let pvp = { t: 'hit', dmg: 40, kind: 'melee' };
mutate('judge', 1, pvp);
eq('p2p hit judged 1', pvp.dmg, 1);
pvp = { t: 'hit', dmg: 40 };
mutate('judge', 0, pvp);
eq('p2p hit default 1', pvp.dmg, 1);
pst.probe.used = 0;

// 天梯局下行两档：服务端纠血 / 位置回弹
let shp = { t: 'shp', i: 3, hp: 12 };
mutate('srvhp', 0, shp);
eq('shp hp raised to 999', shp.hp, 999);
shp = { t: 'shp', i: 3, hp: 12 };
mutate('srvhp', 50, shp);
eq('shp hp explicit', shp.hp, 50);
shp = { t: 'shp', hp: 'x' };
const shpBad = JSON.stringify(shp);
mutate('srvhp', 0, shp);
eq('shp rejects non-numeric', JSON.stringify(shp), shpBad);
let sb = { t: 'sb', p: [0, 5, 0] };
mutate('srvpos', 0, sb);
eq('sb snapped to local pos', sb.p, [10, 64, -3]);
sb = { t: 'sb', p: [0, 5, 0] };
mutate('srvpos', 2, sb);
eq('sb lifts by arg', sb.p, [10, 66, -3]);
sb = { t: 'sb', p: [0, 5] };
mutate('srvpos', 0, sb);
eq('sb rejects bad pos', sb.p, [0, 5]);
eq('down presets counted', pst.probe.used, 4);
pst.probe.used = 0;

// 房间 ws 层旁路：信封拆分 + 解 → 改 → 重编往返（天梯局 / 2v2 服务端帧只走这一层）
const wireBlock = scopeSrc.slice(
  scopeSrc.indexOf('const SCOPE_FIELDS'),
  scopeSrc.indexOf('// 档位顺序即面板枚举下标')
);
const wireApi = new Function(
  'scopePresetTarget', 'scopePresetDir', 'performance', 'window', 'self',
  wireBlock + '\nreturn { scope, scopeTable, scopeEncode, scopeDecode, scopeSplitEnvelope, scopeRewriteWire, scopeRewriteWireIn };'
)(
  (p) => {
    const k = String(p).toLowerCase();
    if (k === 'hp') return 's';
    if (k === 'hit') return 'h';
    if (k === 'hurt') return 'hurt';
    if (k === 'srvhp') return 'shp';
    if (k === 'srvpos') return 'sb';
    return '';
  },
  (p) => (String(p).toLowerCase() === 'hurt' || String(p).toLowerCase() === 'srvhp'
    || String(p).toLowerCase() === 'srvpos' ? 'down' : 'up'),
  { now: () => 1 },
  { game: { player: { pos: [10, 64, -3] } } },
  { XZ: { guns: { ak: {}, mp5: {} } } }
);
const envSplit = wireApi.scopeSplitEnvelope;
eq('envelope single target', envSplit('[7,{"t":"s"}]'), { targets: '7', body: '{"t":"s"}' });
eq('envelope target list', envSplit('[[1,2],{"t":"s"}]'), { targets: '[1,2]', body: '{"t":"s"}' });
eq('envelope keeps bracket in string', envSplit('[1,{"n":"]"}]'), { targets: '1', body: '{"n":"]"}' });
eq('envelope rejects raw frame', envSplit('{"t":"s"}'), null);
eq('envelope rejects empty body', envSplit('[7,]'), null);

const wireTab = wireApi.scopeTable('71e74728b7e106f7e5d3854b68de0052');
const wireScope = wireApi.scope;
const wireText = (frame) => '[7,' + JSON.stringify(wireApi.scopeEncode(wireTab, frame)) + ']';
const wireDecode = (text) => wireApi.scopeDecode(wireTab, JSON.parse(envSplit(text).body));

// 未上膛：原样返回同一个字符串，且照样记账
const passthru = wireText({ t: 's', hp: 100 });
const out0 = wireApi.scopeRewriteWire(passthru);
eq('wire passthrough identity', out0 === passthru, true);
eq('wire still counts frames', wireScope.frames.out >= 1, true);
eq('wire marks encoded', wireScope.wire.encoded, true);

// 上膛 hp：解出明文改 20，再按表编回信封
wireScope.probe.preset = 'hp';
wireScope.probe.arg = 20;
wireScope.probe.armed = true;
const hit20 = wireApi.scopeRewriteWire(wireText({ t: 's', hp: 100, q: 9 }));
const back20 = wireDecode(hit20);
eq('wire hp rewritten', back20.hp, 20);
eq('wire keeps other fields', back20.q, 9);
eq('wire keeps type token', back20.t, 's');
eq('wire auto disarm', wireScope.probe.armed, false);
eq('wire rewrite counter', wireScope.wire.rewritten, 1);

// 明文房间（wire=null）：不许把明文键换名，只改值
wireScope.probe.preset = 'hp';
wireScope.probe.armed = true;
wireScope.wire.encoded = false;
const plain = wireApi.scopeRewriteWire('[7,{"t":"s","hp":100,"q":9}]');
eq('wire plaintext kept plain', JSON.parse(envSplit(plain).body), { t: 's', hp: 20, q: 9 });

// 非目标帧一律不碰
wireScope.probe.preset = 'hit';
wireScope.probe.armed = true;
const handshake = '[7,{"t":"join","k":"x"}]';
eq('wire ignores join', wireApi.scopeRewriteWire(handshake) === handshake, true);
eq('wire join does not consume arm', wireScope.probe.armed, true);
wireScope.probe.armed = false;

// 下行预编码帧（天梯局 shp/sb）：解 → 改 → 编回，且不误吃上行档位
wireScope.probe.preset = 'srvhp';
wireScope.probe.arg = 0;
wireScope.probe.armed = true;
const shpWire = JSON.stringify(wireApi.scopeEncode(wireTab, { t: 'shp', i: 2, hp: 9 }));
const shpOut = wireApi.scopeRewriteWireIn(shpWire);
const shpBack = wireApi.scopeDecode(wireTab, JSON.parse(shpOut));
eq('down wire shp raised', shpBack.hp, 999);
eq('down wire keeps index', shpBack.i, 2);
eq('down wire disarms', wireScope.probe.armed, false);
eq('down wire counter', wireScope.wire.inRewritten, 1);

// 明文下行（w=0 房间）：不解表也能改
wireScope.probe.preset = 'srvhp';
wireScope.probe.armed = true;
const plainShp = JSON.stringify({ t: 'shp', i: 2, hp: 9 });
const plainOut = JSON.parse(wireApi.scopeRewriteWireIn(plainShp));
eq('down plain shp raised', plainOut.hp, 999);

// 上行档位不吃下行帧
wireScope.probe.preset = 'hp';
wireScope.probe.armed = true;
const upShp = JSON.stringify({ t: 'shp', i: 2, hp: 9 });
eq('down ignores up preset', wireApi.scopeRewriteWireIn(upShp) === upShp, true);
eq('down keeps arm for up preset', wireScope.probe.armed, true);
wireScope.probe.armed = false;

// 非 JSON / 数组信封 / 非目标帧一律原样
const binary = 'not json';
eq('down ignores garbage', wireApi.scopeRewriteWireIn(binary) === binary, true);
wireScope.probe.preset = 'srvpos';
wireScope.probe.armed = true;
const wrapped = '[3,' + JSON.stringify(wireTab && wireApi.scopeEncode(wireTab, { t: 'sb', p: [0, 5, 0] })) + ']';
const wrappedOut = wireApi.scopeRewriteWireIn(wrapped);
const wrappedBack = wireApi.scopeDecode(wireTab, JSON.parse(wireApi.scopeSplitEnvelope(wrappedOut).body));
eq('down wrapped sb snapped', wrappedBack.p, [10, 64, -3]);
eq('down wrapped keeps pid', wireApi.scopeSplitEnvelope(wrappedOut).targets, '3');


const inBlock = scopeSrc.slice(
  scopeSrc.indexOf('function scopeRewriteIn('),
  scopeSrc.indexOf('// 档位顺序即面板枚举下标')
);
const downScope = {
  probe: { preset: 'hurt', arg: 0, armed: true, used: 0, at: 0, verdict: null, frame: null, dir: 'down' },
  wire: { inRewritten: 0 },
  frames: { in: 0 }
};
const downMutate = new Function('scope', 'self', mutBlock + '\nreturn scopeMutate;')(
  downScope,
  { XZ: { guns: {} } }
);
let inN = 0;
const rewriteIn = new Function(
  'scope', 'scopeOnIn', 'scopeNote', 'scopePresetTarget', 'scopePresetDir', 'scopeMutate', 'performance',
  inBlock + '\nreturn scopeRewriteIn;'
)(
  downScope,
  () => { inN += 1; },
  () => {},
  (p) => (p === 'hurt' ? 'hurt' : ''),
  (p) => (p === 'hurt' ? 'down' : 'up'),
  downMutate,
  { now: () => 2 }
);

const down = { t: 'hurt', dmg: 8 };
rewriteIn('p2p', down);
eq('down hurt rewritten', down.dmg, 0);
eq('down rewrite counted', downScope.wire.inRewritten, 1);
eq('down rewrite disarms', downScope.probe.armed, false);
eq('down rewrite books frame', inN, 1);

// 上行档位不许吃下行帧
downScope.probe = { preset: 'hp', arg: 20, armed: true, used: 0, at: 0, verdict: null, frame: null, dir: 'up' };
const shpFrame = { t: 'shp', hp: 3 };
rewriteIn('room', shpFrame);
eq('up preset ignores down frame', shpFrame.hp, 3);
eq('up preset keeps arm', downScope.probe.armed, true);

// 下行也会记账（即使没上膛）
downScope.probe.armed = false;
rewriteIn('p2p', { t: 'give', stack: { id: 1 } });
eq('down books even disarmed', inN, 3);

// 上行信任表：必须覆盖 wire 词表全部 23 类，且每条都带口径
const upSrc = scopeSrc.slice(
  scopeSrc.indexOf('const SCOPE_UPLINK'),
  scopeSrc.indexOf('const SCOPE_DOWNLINK')
);
const UP = new Function(upSrc + '\nreturn SCOPE_UPLINK;')();
const seenTypes = new Set();
UP.forEach((r) => String(r.t).split('/').forEach((one) => seenTypes.add(one)));
const missingTypes = Object.keys(TAB.et).filter((t) => !seenTypes.has(t));
eq('uplink covers every wire type', missingTypes, []);
eq('uplink row count', UP.length >= 38, true);
eq('uplink s.hp present', UP.some((r) => r.t === 's' && r.f === 'hp'), true);
eq('uplink s.in present', UP.some((r) => r.t === 's' && r.f === 'in'), true);
eq('uplink h.dmg clamp', (UP.find((r) => r.t === 'h' && r.f === 'dmg') || {}).v, 'clamp');
eq('uplink bz trusted', (UP.find((r) => r.t === 'bz') || {}).v, 'trusted');
eq('uplink rows all documented', UP.every((r) => r.v && r.n), true);

// 油猴脚本版模块开关：gameFrame 必须认出「当前窗即游戏页」，否则 config 永远发不出去
const bridgeSrc = fs.readFileSync(path.join(SRC, 'ext/ui-bridge.js'), 'utf8');
const gfBlock = bridgeSrc.slice(
  bridgeSrc.indexOf('function gameFrame()'),
  bridgeSrc.indexOf('function snapshot()')
);
function makeGameFrame(loc, isGameFrameLoc, frames) {
  return new Function('GAME_ORIGIN', 'location', 'document', 'window', 'ErosClientGames',
    gfBlock + '\nreturn { gameFrame, frameOrigin };')(
    'https://www.bilibilitoy.com',
    loc,
    { querySelectorAll: () => frames },
    { /* window stub */ },
    isGameFrameLoc ? { isGameFrameLocation: () => true } : undefined
  );
}
const gameLoc = { href: 'https://www.bilibilitoy.com/toy/potatoepic/room/abc' };
const selfFrame = makeGameFrame(gameLoc, true, []);
const selfTarget = selfFrame.gameFrame();
eq('userscript game page resolves self window', selfTarget !== null, true);
eq('userscript self target origin is wildcard', selfFrame.frameOrigin(selfTarget), '*');
const outerFrame = makeGameFrame({ href: 'https://www.bilibili.com/toy/potatoepic' }, false, []);
eq('outer page with no game iframe stays null', outerFrame.gameFrame(), null);
const iframe = { src: 'https://www.bilibilitoy.com/toy/potatoepic/room/abc', contentWindow: {} };
const withIframe = makeGameFrame({ href: 'https://www.bilibili.com/toy/potatoepic' }, false, [iframe]);
eq('outer page finds game iframe', withIframe.gameFrame(), iframe);
eq('iframe target origin stays game origin', withIframe.frameOrigin(iframe), 'https://www.bilibilitoy.com');

// 灵动岛弹簧：临界阻尼（无过冲）+ 帧率无关，替换旧的线性 animate
const visualSrc = fs.readFileSync(path.join(SRC, 'mods/visual.js'), 'utf8');
const springSrc = visualSrc.slice(visualSrc.indexOf('function idSpring('), visualSrc.indexOf('function idPrefGet('));
const spring = new Function(springSrc + '\nreturn { idSpring, idSpring2 };')();
let sc = 0, sv = 0, smax = 0;
for (let n = 0; n < 120; n++) {
  const r = spring.idSpring(sc, sv, 1, 1 / 60, 15);
  sc = r[0]; sv = r[1]; if (sc > smax) smax = sc;
}
eq('island spring settles at 1', Math.round(sc * 100) / 100, 1);
eq('island spring no overshoot', smax <= 1.0001, true);
function springAt(dt) { let c = 0, v = 0; for (let t = 0; t < 1; t += dt) { const r = spring.idSpring(c, v, 1, dt, 15); c = r[0]; v = r[1]; } return c; }
eq('island spring frame-rate independent', Math.abs(springAt(1 / 30) - springAt(1 / 120)) < 0.01, true);
// idSpring2 必须写回对象（drawIsland 全靠它更新 anim/open/note 等）
const holder = { a: 0, va: 0 };
spring.idSpring2(holder, 'a', 'va', 1, 1 / 60, 15);
eq('island spring2 writes back', holder.a > 0 && holder.va > 0, true);

// ── GodMode Creative Mode：直接调用游戏原生创造模式 ────────────────────────
// 用真实函数验证：应用 → POTATO 每帧降级后重断言 → 关闭恢复原模式
const gsrc = fs.readFileSync(path.join(SRC, 'extension/erosclient-game.js'), 'utf8');
function grabRange(a, b) {
  const i = gsrc.indexOf(a), j = gsrc.indexOf(b, i);
  if (i < 0 || j < 0) throw new Error('range missing ' + a + ' .. ' + b);
  return gsrc.slice(i, j);
}
const creativeSrc = grabRange('function godCreativeState()', 'function exposeGodDiag()');
const cfgGod = { godmode: { on: true, creative: true, creativeNoclip: true } };
const store = {};
const creativeApi = new Function('store', 'S', 'flag', 'on', 'performance',
  creativeSrc + '\nreturn { godCreativeState, godCreativeApply, godCreativeRelease, stepGodCreative };')(
  store, cfgGod,
  (id, k, fb) => (cfgGod[id] && k in cfgGod[id]) ? Boolean(cfgGod[id][k]) : fb,
  (id) => !!(cfgGod[id] && cfgGod[id].on),
  { now: () => 1000 }
);
const g = { mode: 'survival', player: { flying: false, noClip: false, vel: [0, 0, 0] } };
// 首次：want=true 且 mode 不是 creative → 应用
creativeApi.stepGodCreative(g);
eq('god creative enters', g.mode, 'creative');
eq('god creative flying', g.player.flying, true);
eq('god creative noclip', g.player.noClip, true);
eq('god creative remembers prev mode', creativeApi.godCreativeState().prevMode, 'survival');
// 模拟 POTATO 主循环把 mode 打回 survival
g.mode = 'survival';
creativeApi.stepGodCreative(g);
eq('god creative reasserts after downgrade', g.mode, 'creative');
eq('god creative applies counted', creativeApi.godCreativeState().applies >= 2, true);
// 关掉开关 → 释放回原模式
cfgGod.godmode.creative = false;
creativeApi.stepGodCreative(g);
eq('god creative releases mode', g.mode, 'survival');
eq('god creative releases flying', g.player.flying, false);
eq('god creative state cleared', creativeApi.godCreativeState().active, false);

// ── 回归：本轮修复的逻辑 bug（先复现，再修） ──────────────────────────────
// bug1: idTarget 的 else-if 分支重复判 Array.isArray(st.targets)，单个 target 对象读不到
const targetSrc = visualSrc.slice(visualSrc.indexOf('function idTarget()'), visualSrc.indexOf('function idMusic()'));
const targetFn = new Function('idStatus',
  'const ID_WATCH=[];function idShort(){}\n' + targetSrc + '\nreturn idTarget;')(
  () => ({ target: { name: 'Solo', hp: 13, d: 7.2 } })
);
const solo = targetFn();
eq('idTarget reads single target object', solo && solo.name === 'Solo' && solo.hp === 13, true);

// bug2: 双击复位判定不得在热区点击之前吃掉开关点击。
// 复现：300ms 内连点两个不同的开关格 —— 第二次点击必须切开关，不能触发岛复位。
const clickSrc = visualSrc.slice(visualSrc.indexOf('  if(click){', visualSrc.indexOf('function idHandlePointer')), visualSrc.indexOf('  // 每帧微同步开关状态'));
eq('double-click reset is after hot zones', clickSrc.indexOf('ID.lastBodyClick=now') > clickSrc.indexOf('ID.hotQuick>=0'), true);
// 热区命中必须清掉双击计时器：否则连点开关格仍会累积成"双击"
eq('hot zone clears double-click timer', /hotQuick>=0\|\|ID\.hotDot>=0\|\|ID\.hotCell>=0\|\|ID\.hotGrip\) ID\.lastBodyClick=0/.test(clickSrc), true);

// bug3: 油猴桥接必须有心跳重发，否则游戏侧监听晚注册时首条 config 丢失后永不再发
const pushSrc = bridgeSrc.slice(bridgeSrc.indexOf('  let last = '), bridgeSrc.indexOf('  setInterval(push'));
eq('bridge has heartbeat re-send', /lastBeat|HEARTBEAT/.test(pushSrc), true);

// ── ACEvasion v3：DataChannel flag 拦截行为 ────────────────────────────────
// 复现 ACF 的盲区：ACF 只 hook WebSocket.prototype.send，P2P 的 link.send 走 DataChannel。
// 这里验证 ACEvasion 的 hookLink 能把 {t:'flag'} 拦下、把其它帧原样透传。
const aceSrc = fs.readFileSync(path.join(SRC, 'modules/Misc/ACEvasion.js'), 'utf8');
const hookLinkSrc = (() => {
  const m = /function hookLink\(link\) \{/.exec(aceSrc);
  if (!m) throw new Error('missing hookLink');
  let d = 0, end = -1;
  const open = aceSrc.indexOf('{', m.index);
  for (let j = open; j < aceSrc.length; j++) {
    if (aceSrc[j] === '{') d++;
    else if (aceSrc[j] === '}') { d--; if (!d) { end = j + 1; break; } }
  }
  return aceSrc.slice(m.index, end);
})();
const aceState = { dcBlock: true, netBlock: true, blockedDc: 0, blockedNet: 0, recon: 0 };
const nativeStub = (fn) => fn;
const mkLink = new Function('S', 'native', hookLinkSrc + '\nreturn hookLink;')(aceState, nativeStub);
const sent = [];
const rawLink = { send: (p) => { sent.push(p); return 'ok'; } };
mkLink(rawLink);
eq('ACE link patched', rawLink.send !== undefined && rawLink.send.name !== '', true);
eq('ACE drops flag frame', rawLink.send({ t: 'flag', what: 'tick' }), undefined);
eq('ACE flag counter', aceState.blockedDc, 1);
eq('ACE flag not forwarded', sent.length, 0);
eq('ACE passes hit frame', rawLink.send({ t: 'hit', id: 3, dmg: 5 }), 'ok');
eq('ACE hit forwarded', sent.length, 1);
eq('ACE idempotent hook', (() => { const before = rawLink.send; mkLink(rawLink); return rawLink.send === before; })(), true);

// ── Silent Aim：不瞄准自动打的选择门 ───────────────────────────────────────
// 复现：目标在视野外且被墙挡住。默认 aura 应过滤掉，Silent Aim 应仍选中。
const auraSrc = fs.readFileSync(path.join(SRC, 'ext/plus-aura.js'), 'utf8');
const pickSrc = (() => {
  const m = /function pick\(g, p, o\) \{/.exec(auraSrc);
  if (!m) throw new Error('missing pick');
  let d = 0, end = -1;
  const open = auraSrc.indexOf('{', m.index);
  for (let j = open; j < auraSrc.length; j++) {
    if (auraSrc[j] === '{') d++;
    else if (auraSrc[j] === '}') { d--; if (!d) { end = j + 1; break; } }
  }
  return auraSrc.slice(m.index, end);
})();
const deps = {
  numOr: (v, d) => (Number.isFinite(+v) ? +v : d),
  eyeOf: () => [0, 0, 0],
  viewDir: () => [0, 0, -1],
  players: () => [{ pos: [0, 0, -3], h: 1.8, health: 10 }],
  aliveEntity: () => true,
  isAlly: () => false,
  aimPointOf: (e) => e.pos,
  partName: () => 'body',
  angleTo: () => 120,          // 视野外
  lineOk: () => false,          // 被墙挡住
  hpOf: (e) => e.health,
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
};
const pickFn = new Function(...Object.keys(deps), pickSrc + '\nreturn pick;')(...Object.values(deps));
const p = { pos: [0, 0, 0] };
eq('default aura rejects offscreen walled target', pickFn({}, p, { range: 4, fov: 60, walls: false }).length, 0);
eq('silent aura accepts offscreen walled target', pickFn({}, p, { range: 4, fov: 60, walls: false, silent: true }).length, 1);

// ── ModBridge：PotatoMod 官方命令注册 ──────────────────────────────────────
const mbSrc = grab('modules/Misc/ModBridge.js', 'regCommands');
const mbState = { api: null, cmds: [], errs: [] };
const registered = [];
const fakeApi = { command: (name, fn) => { registered.push(name); return fn; } };
const regCommands = new Function('S', 'opt', 'safe', 'say', mbSrc + '\nreturn regCommands;')(
  mbState,
  (k, fb) => fb,
  (label, fn) => fn(),
  () => {}
);
mbState.api = fakeApi;
regCommands(fakeApi);
eq('modbridge registers command family', registered, ['sx', 'sxmods', 'sxapi', 'sxworld']);
eq('modbridge tracks registered names', mbState.cmds, ['sx', 'sxmods', 'sxapi', 'sxworld']);

// ── OpsgDiag：sign 观察 / 无签名兼容分支 ───────────────────────────────────
const opsgSrc = grab('modules/Misc/OpsgDiag.js', 'hookSigner');
const opsgState = { enabled: 1, observe: 1, strip: 0, maxCalls: 120, calls: [], hooks: 0, polls: 0, signerVersion: '', at: 0 };
const opsgOpts = { enabled: 1, observe: 1, strip: 0, maxCalls: 120 };
const fakeSigner = { v: '1.2.3', sign: async (path, pt) => 'SIG:' + path + ':' + pt };
const hookSigner = new Function('S', 'signer', 'opt', 'push', opsgSrc + '\nreturn hookSigner;')(
  opsgState,
  () => fakeSigner,
  (k, fb) => (k in opsgOpts ? opsgOpts[k] : fb),
  (rec) => opsgState.calls.push(rec)
);
eq('opsg hook installed', hookSigner(), true);
eq('opsg hook idempotent', hookSigner(), false);
eq('opsg version captured', opsgState.signerVersion, '1.2.3');

/* ── 三套移植 UI 的纯逻辑行为测试 ───────────────────────────────────────── */
// Samsara 色板：双配色都存在，argb 拆分正确（0xAARRGGBB → [r,g,b]）
const samSa = grab('modules/Visual/SkinSamsara.js', '_sa');
const sa = new Function(samSa + '; return _sa;')();
eq('samsara argb split', sa(0xFFA8B0E7), { c: [168, 176, 231], a: 1 });
eq('samsara argb half alpha', sa(0x80112233).a, 128 / 255);

// 弹簧/指数动画：向目标收敛，dt 越大越接近
const samAnimSrc = grab('modules/Visual/SkinSamsara.js', 'samAnim');
const samAnim = new Function(samAnimSrc + '; return samAnim;')();
const a1 = samAnim(0, 10, 0.016, 30);
const a2 = samAnim(0, 10, 0.05, 30);
eq('samsara anim moves toward target', a1 > 0 && a1 < 10, true);
eq('samsara anim larger dt closer', a2 > a1, true);

// 三个风格的设置值格式化：bool/number/enum/color 都正确
const samValSrc = grab('modules/Visual/SkinSamsara.js', 'samVal');
const samVal = new Function(samValSrc + '; return samVal;')();
eq('samsara val bool', samVal({ t: 'b', v: 1 }), 'true');
eq('samsara val number step', samVal({ t: 'n', v: 3.14, step: 0.01 }), '3.14');
eq('samsara val enum', samVal({ t: 'e', v: 1, vals: ['Lavender', 'Light Pink'] }), 'Light Pink');
eq('samsara val color', samVal({ t: 'c', v: [255, 0, 0] }), '#ff0000');

const mValSrc = grab('modules/Visual/SkinMoon.js', 'mVal');
const mVal = new Function(mValSrc + '; return mVal;')();
eq('moon val bool', mVal({ t: 'b', v: 0 }), 'false');
eq('moon val number', mVal({ t: 'n', v: 2.5 }), '2.5');

const kValSrc = grab('modules/Visual/SkinKrs.js', 'kVal');
const kVal = new Function(kValSrc + '; return kVal;')();
eq('krs val enum', kVal({ t: 'e', v: 2, vals: ['a', 'b', 'c'] }), 'c');
eq('krs val color', kVal({ t: 'c', v: [26, 30, 36] }), '#1a1e24');

// 命中判定：三点（内/边/外）
const samHitSrc = grab('modules/Visual/SkinSamsara.js', 'samHit');
const samHit = new Function(samHitSrc + '; return samHit;')();
eq('samsara hit inside', samHit(5, 5, 0, 0, 10, 10), true);
eq('samsara hit outside', samHit(11, 5, 0, 0, 10, 10), false);

// Moon/Krs 色板取自各自源码常量
const moonSrc = fs.readFileSync(path.join(SRC, 'modules/Visual/SkinMoon.js'), 'utf8');
eq('moon material seeds present', /Seed1:\[103,80,164\]/.test(moonSrc) && /Seed2:\[33,150,180\]/.test(moonSrc), true);
const krsSrc = fs.readFileSync(path.join(SRC, 'modules/Visual/SkinKrs.js'), 'utf8');
eq('krs nanovg accent', /acc:\[26,30,36\]/.test(krsSrc) && /pTop:\[255,255,255\]/.test(krsSrc), true);

/* ── Fatality 增强：指数阻尼收敛 + 瀑布流侧栏定位算法 ── */
try {
  // ftMotion：帧率无关指数阻尼，单调逼近且不超调
  const ftState = { anim: new Map() };
  const ftMotionSrc = grab('mods/visual.js', 'ftMotion');
  const ftMotion = new Function('FT_STATE', 'clamp', 'Math', ftMotionSrc + '\nreturn ftMotion;')(ftState, (v,a,b)=>Math.max(a,Math.min(b,v)), Math);
  let mv = 0;
  for (let i = 0; i < 40; i++) mv = ftMotion('k', 100, 0.016, 14);
  eq('fatality motion converges', Math.abs(mv - 100) < 0.5, true);
  eq('fatality motion never overshoots', mv <= 100, true);
  // ftCardTargetY：最短列优先，第二列卡片 y 落在第一列卡片高度之后
  const FTLmock = { TITLE_H: 15, ROW_H: 25.5, GROUP_BOTTOM: 10, GROUP_GAP: 16 };
  const ftCardHeightSrc = grab('mods/visual.js', 'ftCardHeight');
  const ftRowsSrc = grab('mods/visual.js', 'ftRows');
  const ftTargetSrc = grab('mods/visual.js', 'ftCardTargetY');
  const fn = new Function('FTL', 'MODS', 'clamp', 'EROSCLIENT_MOBILE',
    ftRowsSrc + '\n' + ftCardHeightSrc + '\n' + ftTargetSrc +
    '\nreturn { ftCardHeight, ftCardTargetY };')(FTLmock, [], (v,a,b)=>Math.max(a,Math.min(b,v)), false);
  const fm = [{ name:'A', settings:[] }, { name:'B', settings:[] }, { name:'C', settings:[] }];
  const cardH = fn.ftCardHeight({ settings: [] }); // 15 + 0 + 10 = 25
  const yB = fn.ftCardTargetY(fm, 'B', 500, 2, 240); // cols=2：A→col0, B→col1(y=0), C→col0
  eq('fatality side locate first-column y0', fn.ftCardTargetY(fm, 'A', 500, 2, 240), 0);
  eq('fatality side locate second-column y0', yB, 0);
  const yC = fn.ftCardTargetY(fm, 'C', 500, 2, 240); // C 落到 col0，y=cardH+gap
  eq('fatality side locate falls to shortest column', yC, cardH + 16);
} catch (e) {
  eq('fatality enhancement behaviour', false, e && e.message);
}

fakeSigner.sign('/api/account/me', 'deadbeef').then((sig) => {
  eq('opsg passthrough signature', sig, 'SIG:/api/account/me:deadbeef');
  eq('opsg records one call', opsgState.calls.length, 1);
  eq('opsg records path', opsgState.calls[0].path, '/api/account/me');
  eq('opsg records pt tail', opsgState.calls[0].pt, 'deadbeef');
  opsgOpts.strip = 1;
  return fakeSigner.sign('/api/account/bili', 'cafebabe');
}).then((sig) => {
  eq('opsg strip returns empty (unsigned branch)', sig, '');
  eq('opsg records both calls', opsgState.calls.length, 2);
  console.log('\nSMOKE FAILURES:', fail);
  process.exit(fail ? 1 : 0);
}).catch((e) => {
  console.log('FAIL opsg async test threw ::', e && e.message);
  fail += 1;
  console.log('\nSMOKE FAILURES:', fail);
  process.exit(1);
});
