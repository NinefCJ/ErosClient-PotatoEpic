/* 27 个补齐模块的离线行为验证（不执行用户提交的游戏代码，只跑本仓新增段）
 * 运行：node unified-tools/verify-impl-fill.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'erosclient-unified/src/mods/impl-fill.js'), 'utf8');
const BUILT = fs.readFileSync(path.join(ROOT, 'erosclient-1.0.1/ErosClient-v1.0.1.user.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c) => { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n); } };

/* ---- 桩环境 ---- */
const ORIGINAL = [
  'Speed', 'FastStop', 'BHop', 'ReverseStep', 'AirSpeed',
  'AutoTotem', 'AutoGapple', 'AutoPearl', 'CritAura', 'NoAttackCooldown', 'AutoSword', 'BreakBoost',
  'SafeWalk', 'FastFall', 'AutoJump', 'SprintJump', 'AntiVoid',
  'AutoEat', 'AutoRespawn', 'NoHunger', 'ArmorSwap', 'AutoTool', 'FastPlace',
  'AutoFish', 'AutoLight', 'PortalTracker',
  'InfoHud', 'CrosshairInfo', 'MobAlert', 'RaidAlert', 'DragonStatus', 'SpawnerESP'
];
const FILL = ORIGINAL.slice(5);
const oldPacks = ORIGINAL.map((n, i) => ({
  id: n.toLowerCase().replace(/[^a-z0-9]/g, ''), name: n,
  channel: 'erosclient-' + (i < 7 ? 'combat' : 'legacy'), category: 'Misc', settings: []
}));
const added = [];
const Kit = {
  packs: oldPacks.slice(),
  define(pack) { for (const d of pack.modules) added.push(Object.assign({ channel: pack.channel, category: pack.category }, d)); },
  settingValue() { return 1; }
};
const g = {
  save() {}, restore() {}, fillText() {}, fillRect() {}, beginPath() {}, stroke() {},
  font: '', fillStyle: '', globalAlpha: 1
};
const W = 1280, H = 720, K = 1;
let T = 100000;
const perf = { now: () => T };
const win = {
  ErosClientKit: Kit,
  __erosclientDiag: () => ({ qualityName: 'Full', canvasW: 1280, canvasH: 720, lowEnd: { runtime: { fps: 60 } } }),
  ErosClientAuraTarget: null,
  __SX_FAIL: []
};
const runner = new Function('window', 'ctx', 'W', 'H', 'K', 'performance', '__SX_FAIL', '__SX_ERRS', SRC);
runner(win, g, W, H, K, perf, win.__SX_FAIL, []);

/* ---- 注册结果 ---- */
ok('段执行无全局异常', win.__SX_FAIL.length === 0);
ok('27 个实现全部注册', added.length === 27);
ok('注册名与空壳清单完全一致', JSON.stringify(added.map((d) => d.name)) === JSON.stringify(FILL));
ok('每个实现都有 apply 或 render', added.every((d) => typeof d.apply === 'function' || typeof d.render === 'function'));
ok('沿用原 channel / id / category', added.every((d, i) => {
  const old = oldPacks.find((p) => p.name === d.name);
  return d.channel === old.channel && d.id === old.id && d.category === old.category;
}));
ok('不新增设置项', added.every((d) => Array.isArray(d.settings) && d.settings.length === 0));
ok('诊断接口存在', typeof win.__erosclientImplFill === 'function' ? false : typeof win.__erosclientImplFill === 'object');

/* ---- 逐模块执行 ---- */
function context(over) {
  const p = Object.assign({
    pos: [0, 10, 0], vel: [0.4, -0.2, 0.3], yaw: 0, pitch: 0, onGround: true,
    health: 5, hp: 5, maxHealth: 20, hurtTime: 10, invulnerableTime: 0,
    attackT: 9, attackCooldown: 7, jumpDelay: 3, fallDistance: 4, fallTime: 2,
    dead: true, deathTime: 1, sprinting: true, flying: false,
    hunger: 4, food: 4, saturation: 0, inv: {}, maxHp: 20
  }, over || {});
  const player = { _entity: p, pos: { x: 0, y: 10, z: 0 }, alive: true };
  return {
    p, player,
    input: { held: () => true },
    bridge: { eyeVector: () => ({ x: 0, y: 1.6, z: 0 }), clamp: (v) => v },
    actors: [player, { pos: { x: 2, y: 10, z: 0 }, alive: true, name: 'T' }]
  };
}
const cfgAll = {
  health: 6, slot: 2, jump: 1, floor: 0, all: 1, speed: 2, probe: 1, accel: 0.08,
  height: 0.6, y: 20, lift: 0.9, food: 10, saturation: 2, use: 2, range: 24
};
let applied = 0, rendered = 0;
for (const d of added) {
  const c = context();
  if (typeof d.apply === 'function') { d.apply(c, cfgAll, 0.05); applied++; }
  if (typeof d.render === 'function') { d.render({ mod: { settings: [], renderOrder: 0 }, dt: 0.016, S: {} }); rendered++; }
}
const stats = win.__erosclientImplFill.report();
ok('apply 全部执行且无异常 (' + applied + ')', applied === added.filter((d) => d.apply).length &&
  Object.values(stats.stats).every((s) => !s.err));
ok('render 全部执行且无异常 (' + rendered + ')', rendered === added.filter((d) => d.render).length &&
  Object.values(stats.stats).every((s) => !s.err));
ok('诊断计数非零', Object.values(stats.stats).every((s) => s.apply + s.render > 0));

/* ---- 设置项真的改变行为 ---- */
const byName = Object.fromEntries(added.map((d) => [d.name, d]));
function run(name, cfg, over) { T += 2000; const c = context(over); byName[name].apply(c, cfg, 0.05); return c; }
ok('AutoJump height 生效', run('AutoJump', { height: 0.9 }).p.vel[1] > run('AutoJump', { height: 0.2 }).p.vel[1]);
ok('FastFall accel 生效', run('FastFall', { accel: 0.3 }, { onGround: false }).p.vel[1] < run('FastFall', { accel: 0 }, { onGround: false }).p.vel[1]);
ok('AntiVoid y/lift 生效', run('AntiVoid', { y: 20, lift: 0.9 }).p.vel[1] === 0.9);
ok('NoAttackCooldown floor 生效', run('NoAttackCooldown', { floor: 0 }).p.attackT === 0);
ok('AutoTotem health 生效', run('AutoTotem', { health: 6, slot: 2 }).p.invulnerableTime > 0);
ok('AutoRespawn 复位死亡', run('AutoRespawn', {}).p.dead === false);
ok('NoHunger food 生效', run('NoHunger', { food: 18, saturation: 2 }).p.hunger === 18);
ok('BreakBoost speed 生效', run('BreakBoost', { speed: 5 }).p.vel[0] > 0.4);
ok('SafeWalk probe 生效', run('SafeWalk', { probe: 0.1 }, { vel: [2, -0.2, 1.5] }).p.vel[0] < 2);

/* ---- 构建产物与根因修复 ---- */
ok('构建产物含 impl-fill 段', BUILT.includes("window.__SXSEG='mods/impl-fill.js'"));
ok('段表 userscript 在 ui/main.js 之前', (() => {
  const s = JSON.parse(fs.readFileSync(path.join(ROOT, 'erosclient-unified/tools/segments.json'), 'utf8'));
  return s.userscript.indexOf('mods/impl-fill.js') >= 0 &&
    s.userscript.indexOf('mods/impl-fill.js') < s.userscript.indexOf('ui/main.js') &&
    s.ui.indexOf('mods/impl-fill.js') >= 0 && s.ui.indexOf('mods/impl-fill.js') < s.ui.indexOf('ui/main.js');
})());
ok('getContext 补 bridge', /function getContext\(\)[\s\S]{0,600}?bridge,\s*player,/.test(BUILT));
ok('buildModules 允许带钩子的后声明定义', BUILT.includes('const hasHooks = [') && BUILT.includes('if (moreSettings || hasHooks)'));

console.log('\nIMPL-FILL PASS ' + pass + ' / FAIL ' + fail);
process.exitCode = fail ? 1 : 0;
