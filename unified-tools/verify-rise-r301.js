#!/usr/bin/env node
/* Rise-PotatoEpic r3.0.1 移植专项验证
 *
 * 覆盖：
 *   1. NextGen 7.0.0 视觉参考（侧栏 7 页、圆角卡片、玻璃配色、EXPO 动画、39 主题）
 *   2. HotBar 功能差集（模块注册、默认关闭、数字键直选、原版条抑制、Rise 风格重绘）
 *   3. 点号快捷命令（.help/.bind/.config/.transfer 与游戏聊天拦截回显）
 *   4. 构造产物同步（user.js / 扩展 bundle）
 */
'use strict';
const fs = require('fs');
const path = require('path');
const C = require('./lib/config');

let pass = 0, fail = 0;
const ok = (name, cond, detail) => {
  if (cond) { pass += 1; console.log('PASS ' + name + (detail ? ' :: ' + detail : '')); }
  else { fail += 1; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
};

const visual = C.readSrc('mods/visual.js');
const skin = C.readSrc('modules/Visual/SkinRise.js');
const bundleA = C.readSrc('mods/bundle-a.js');
const game = C.readSrc('extension/erosclient-game.js');
const main = C.readSrc('ui/main.js');
const user = fs.readFileSync(C.USER, 'utf8');

console.log('=== 1. NextGen 7.0.0 视觉参考 ===');
ok('Style 枚举含 NextGen', visual.includes('"Astolfo","Rise","NextGen"'));
ok('ClickGui 分派 NextGen', visual.includes("stName==='NextGen'&&typeof window.drawNextGenClickGui==='function'"));
ok('NextGen 绘制函数导出', skin.includes('window.drawNextGenClickGui = drawNextGenClickGui;'));
ok('NextGen 画布基准 1030x772.5', skin.includes('const NG_W = 1030, NG_H = NG_W * 0.75, NG_U = NG_W / 400;'));
ok('NextGen 玻璃配色对齐上游',
  skin.includes('NG_PANEL = [23, 26, 33]')
  && skin.includes('NG_SECOND = [18, 20, 25]')
  && skin.includes('NG_PILL = [32, 37, 47]'));
ok('NextGen EXPO / QUINT 动画曲线', skin.includes('NG_EXPO') && skin.includes('NG_QUINT'));
ok('NextGen 7 页胶囊导航',
  skin.includes("key: 'HOME'") && skin.includes("tag: 'COMBAT'")
  && skin.includes("tag: 'MOVEMENT'") && skin.includes("tag: 'RENDER'")
  && skin.includes("tag: 'UTILITY'") && skin.includes("tag: 'THEMES'")
  && skin.includes("tag: 'CLIENT'"));
ok('NextGen 卡片几何对齐上游',
  skin.includes('NG_u(12)') && skin.includes('NG_u(9)')
  && skin.includes('NG_u(38)') && skin.includes('NG_u(7)'));
ok('NextGen 主题色板复用 39 套 RISE_THEMES',
  skin.includes('RISE_THEMES.length') && skin.includes('RISE_THEMES[RST.theme]'));
ok('NextGen 诊断出口与滚动桥',
  skin.includes('window.__erosclientNextGen') && skin.includes('window.__erosRiseScrollBy'));

console.log('\n=== 2. HotBar 功能差集 ===');
ok('HotBar 模块注册且默认关闭',
  /name: 'HotBar'[\s\S]{0,400}defaultOn: false/.test(bundleA));
ok('HotBar 快照 id 与游戏侧 on(hotbar) 对齐',
  bundleA.includes("channel: 'erosclient-hotbar', type: 'config', module: 'hotbar'")
  && game.includes("on('hotbar')"));
ok('HotBar 设置项含 Show XP Bar / Custom Slots / Number Keys',
  bundleA.includes("k: 'showXp'") && bundleA.includes("k: 'customSlots'") && bundleA.includes("k: 'numKeys'"));
ok('HotBar 父帧与游戏帧均注册', bundleA.includes("if (typeof register === 'function') {\n  register({\n    game: 'potatoepic',\n    name: 'HotBar'"));
ok('HotBar 游戏侧抑制原版条', game.includes('HB_SUPPRESS = /^(heart_|food_|armor_|air|hotbar|xp_|jump_bar)/'));
ok('HotBar 数字键 1-9 直选槽位', game.includes('/^(?:Digit|Numpad)([1-9])$/') && game.includes('cur.player.inv.sel = slot;'));
ok('HotBar Rise 风格槽位与经验条重绘', game.includes('function hbDraw(ui, g)') && game.includes('if (showXp)'));
ok('HotBar cardsHook 可逆恢复', game.includes('function hbApplyCards()') && game.includes('HB.prevCardsHook'));
ok('HotBar 已挂入主循环 STEPS_EXTRA', game.includes("['hotbar', stepHotBar]"));

console.log('\n=== 3. 点号快捷命令 ===');
ok('游戏聊天拦截 . 开头回车', game.includes("if (line.charAt(0) !== '.') return;") && game.includes('stopImmediatePropagation()'));
ok('点号命令桥投递 run / echo',
  game.includes("channel: 'erosclient-cmd', type: 'run', line")
  && game.includes("data.channel !== 'erosclient-cmd' || data.type !== 'echo'")
  && main.includes("data.channel !== 'erosclient-cmd'"));
ok('命令表对齐上游别名与 transfer',
  main.includes("aliases: ['binds', 'keybind', 'b']")
  && main.includes("aliases: ['configs', 'cfg', 'settings', 'c']")
  && main.includes("name: 'transfer',")
  && main.includes("command.name === 'server' || command.name === 'transfer'"));
ok('命令输出回显到游戏聊天',
  main.includes('__erosClientCmdEcho') && game.includes("'Eros \\u00bb '"));
ok('dotcmd 已挂入主循环 STEPS_EXTRA', game.includes("['dotcmd', stepDotCommands]"));

console.log('\n=== 4. 构建产物同步 ===');
ok('user.js 含 NextGen', user.includes('drawNextGenClickGui') && user.includes('"Astolfo","Rise","NextGen"'));
ok('user.js 含 HotBar 与点号命令',
  user.includes("name: 'HotBar'") && user.includes("['hotbar', stepHotBar]")
  && user.includes("['dotcmd', stepDotCommands]"));
for (const v of C.VARIANTS) {
  const zip = C.asset(v);
  if (!fs.existsSync(zip)) { ok(v + ' 扩展产物存在', false); continue; }
  const out = require('child_process').execFileSync('python', ['-c',
    'import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);print("\\n".join(z.read(n).decode("utf-8", "ignore") for n in z.namelist() if n.endswith("__bundle-ui.js") or n.endswith("__bundle-game.js")))',
    zip], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  ok(v + ' bundle 含 NextGen / HotBar / dotcmd',
    out.includes('drawNextGenClickGui') && out.includes("name: 'HotBar'") && out.includes('erosclient-cmd'));
}

console.log('\nRESULT: PASS ' + pass + ' / FAIL ' + fail);
process.exit(fail ? 1 : 0);
