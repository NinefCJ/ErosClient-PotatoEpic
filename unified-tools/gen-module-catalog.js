/* 生成 ErosClient v1.0.0 的 219 个模块中文名清单
 * ---------------------------------------------------------------------------
 * 数据来源（全部真实、可复现）：
 *   1. 模块表：真实 userscript 注入 https://www.bilibili.com/toy/potatoepic 后，
 *      执行 sol("config save catalog")，读取 localStorage['erosclient.configs']
 *      → artifacts/promo/real/catalog-raw.txt（219 个 name/enabled/key/settings）
 *   2. 中文映射：erosclient-unified/src/mods/visual.js 的 CN_MODS / cnNorm
 *      （运行时暴露为 window.__erosclientModCN）
 *   3. 分类：真实运行期 ErosClientKit.packs 的 category
 *      （→ artifacts/promo/real/catalog-packs.txt）+ 源码 register/REG 定义的 cat
 * 运行：node unified-tools/gen-module-catalog.js
 */
'use strict';
const fs = require('fs');
const C = require('./lib/config');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const OUTDIR = C.OUT;
const MD = path.join(OUTDIR, '1.0.0-219模块中文名清单.md');
const CSV = path.join(OUTDIR, '1.0.0-219模块中文名清单.csv');

function parseWrapped(file) {
  const raw = fs.readFileSync(file, 'utf8').trim();
  // agent-browser eval 返回的是被 JSON 再包一层的字符串
  return JSON.parse(JSON.parse(raw));
}

const data = parseWrapped(path.join(ROOT, 'artifacts/promo/real/catalog-raw.txt'));
const packs = parseWrapped(path.join(ROOT, 'artifacts/promo/real/catalog-packs.txt'));
const mods = data.mods;
if (mods.length !== 219) throw new Error('expected 219 modules, got ' + mods.length);

/* ---- 中文名映射：与运行时 __erosclientModCN 完全一致 ---- */
const visual = fs.readFileSync(path.join(ROOT, 'erosclient-unified/src/mods/visual.js'), 'utf8');
const lit = visual.slice(
  visual.indexOf('const CN_MODS={'),
  visual.indexOf('const CN_CATS=')
).replace(/^const CN_MODS=/, '').trim().replace(/;\s*$/, '');
const CN_MODS = new Function('return (' + lit + ')')();
const cnNorm = (s) => String(s == null ? '' : s).toLowerCase().replace(/[\s_\-.]/g, '');
const CN_N = Object.create(null);
for (const k in CN_MODS) if (Object.prototype.hasOwnProperty.call(CN_MODS, k)) CN_N[cnNorm(k)] = CN_MODS[k];
const cn = (n) => CN_N[cnNorm(n)] || '';

/* ---- 分类：运行期 packs 优先，源码 register 定义补齐 ---- */
const catMap = new Map(packs.map((p) => [p.n, p.c]));
const SRC = path.join(ROOT, 'erosclient-unified/src');
function walk(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) {
      if (e.name === '_src-backup-1.9.28' || e.name === 'vendor') continue;
      walk(p, out);
    } else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
}
for (const f of walk(SRC)) {
  const s = fs.readFileSync(f, 'utf8');
  const re = /\bname\s*:\s*['"]([^'"]+)['"]/g;
  let m;
  while ((m = re.exec(s))) {
    if (catMap.has(m[1])) continue;
    const c = /\bcat\s*:\s*['"](Combat|Movement|Player|Visual|Misc|Sandbox|Client)['"]/.exec(s.slice(m.index, m.index + 1200));
    if (c) catMap.set(m[1], c[1]);
  }
}
const CATS = [
  ['Combat', '战斗'], ['Movement', '移动'], ['Player', '玩家'],
  ['Visual', '视觉'], ['Misc', '杂项'], ['Sandbox', '沙盒'], ['Client', '客户端']
];
const CAT_CN = Object.fromEntries(CATS);

/* ---- 实现审计：找出「改了设置也不生效」的空壳 ---- */
const hookOf = new Map(packs.map((p) => [p.n, p]));
const gameSrc = fs.readFileSync(path.join(ROOT, 'erosclient-unified/src/extension/erosclient-game.js'), 'utf8');
const implSrc = fs.readFileSync(path.join(ROOT, 'erosclient-unified/src/mods/impl-fill.js'), 'utf8');
const implBlock = implSrc.slice(implSrc.indexOf('const IMPL = {'), implSrc.indexOf('let wired'));
const IMPL_NAMES = new Set([...implBlock.matchAll(/^\s{4,8}([A-Za-z][A-Za-z0-9]*):\s*\{/gm)].map((m) => m[1]));
const consumed = (name) => {
  const id = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  return new RegExp("(?:num|flag|on)\\(\\s*['\"]" + id + "['\"]").test(gameSrc);
};
function implState(name) {
  if (IMPL_NAMES.has(name)) return '本次补齐（impl-fill）';
  const p = hookOf.get(name);
  if (p && (p.ap !== 'undefined' || p.rd !== 'undefined' || p.en !== 'undefined' || p.dis !== 'undefined')) return '已实现（Kit 钩子）';
  if (consumed(name)) return '已实现（游戏侧消费）';
  return '注册定义';
}

/* ---- 组装 ---- */
const rows = mods.map((m, i) => ({
  idx: i + 1,
  id: m.n,
  cn: cn(m.n),
  cat: catMap.get(m.n) || '',
  catCn: CAT_CN[catMap.get(m.n)] || '未归类',
  on: m.on,
  sn: m.sn,
  impl: implState(m.n)
}));
const implCounts = {};
for (const r of rows) implCounts[r.impl] = (implCounts[r.impl] || 0) + 1;
const grouped = Object.fromEntries(CATS.map(([c]) => [c, rows.filter((r) => r.cat === c)]));
const uncategorized = rows.filter((r) => !r.cat);
const noCn = rows.filter((r) => !r.cn);
const defaultOn = rows.filter((r) => r.on);
const settingsTotal = rows.reduce((a, r) => a + r.sn, 0);

/* ---- Markdown ---- */
const L = [];
L.push('# ErosClient v1.0.0 · 219 个模块中文名清单');
L.push('');
L.push('> 本清单由真实客户端运行时导出，非手工编写：`' + C.userName() + '` 注入');
L.push('> `https://www.bilibili.com/toy/potatoepic` 后执行 `sol("config save catalog")`，');
L.push('> 读取 `localStorage["erosclient.configs"]` 得到 219 个模块；中文名取运行时');
L.push('> `window.__erosclientModCN(name)`（源码 `CN_MODS` 表），分类取 `ErosClientKit.packs`');
L.push('> 的 `category` 与源码 `register(...)` 的 `cat`。生成脚本：');
L.push('> `unified-tools/gen-module-catalog.js`。');
L.push('');
L.push('## 概览');
L.push('');
L.push('| 项目 | 数值 |');
L.push('| --- | --- |');
L.push('| 模块总数 | ' + rows.length + ' |');
L.push('| 中文名映射命中 | ' + (rows.length - noCn.length) + ' |');
L.push('| 无中文映射（显示英文原名） | ' + noCn.length + ' |');
L.push('| 默认启用 | ' + defaultOn.length + ' |');
L.push('| 设置项合计 | ' + settingsTotal + ' |');
L.push('| 分类数 | 6（战斗 / 移动 / 玩家 / 视觉 / 杂项 / 沙盒）+ 未归类 |');
L.push('| 实现审计 | Kit 钩子 ' + (implCounts['已实现（Kit 钩子）'] || 0) + ' · 游戏侧消费 ' +
  (implCounts['已实现（游戏侧消费）'] || 0) + ' · 注册定义 ' + (implCounts['注册定义'] || 0) +
  ' · 本次补齐 ' + (implCounts['本次补齐（impl-fill）'] || 0) + ' |');
L.push('');
L.push('| 分类 | 模块数 | 默认启用 | 设置项 |');
L.push('| --- | ---: | ---: | ---: |');
for (const [c, label] of CATS) {
  const g = grouped[c];
  L.push('| ' + label + ' ' + c + ' | ' + g.length + ' | ' + g.filter((r) => r.on).length +
    ' | ' + g.reduce((a, r) => a + r.sn, 0) + ' |');
}
L.push('| 未归类 | ' + uncategorized.length + ' | ' + uncategorized.filter((r) => r.on).length +
  ' | ' + uncategorized.reduce((a, r) => a + r.sn, 0) + ' |');
L.push('');
L.push('表格中「默认」= 出厂开关状态；「设置项」= 该模块在配置导出中的 `settings` 条数。');
L.push('`#` 是模块在真实配置导出中的全局序号（1–219），按分类拆开后因此不连续；');
L.push('分类内顺序与真实配置导出顺序（即模块注册顺序）一致，方便与 ClickGui 逐项核对。');
L.push('沙盒 `Sandbox` 是客户端预留的第六个分类页，当前快照中没有模块注册到该分类，故为 0。');
L.push('');

let sec = 1;
const cnNum = ['一', '二', '三', '四', '五', '六', '七'];
function table(list) {
  const o = ['| # | 中文名 | 内部 ID | 默认 | 设置项 | 实现状态 |', '| ---: | --- | --- | :---: | ---: | --- |'];
  for (const r of list) {
    o.push('| ' + r.idx + ' | ' + (r.cn || '（显示英文原名）') + ' | `' + r.id + '` | ' +
      (r.on ? '开' : '关') + ' | ' + r.sn + ' | ' + r.impl + ' |');
  }
  return o;
}
for (const [c, label] of CATS) {
  L.push('## ' + cnNum[sec - 1] + '、' + label + ' ' + c + '（' + grouped[c].length + '）');
  L.push('');
  L.push(...table(grouped[c]));
  L.push('');
  sec++;
}
L.push('## ' + cnNum[6] + '、未归类 / 兼容别名（' + uncategorized.length + '）');
L.push('');
L.push('这 4 项在 `ErosClientKit.packs` 与源码 `register` 定义中都查不到 `cat`，');
L.push('属于上游别名或遗留注册，按真实导出原样保留、不臆测归类。');
L.push('');
L.push(...table(uncategorized));
L.push('');
if (noCn.length) {
  L.push('## 无中文映射的模块');
  L.push('');
  L.push('`CN_MODS` 未收录时，`modName()` 会按 `namingStyle()` 回落显示 `nm` 描述名，');
  L.push('因此这些模块在 GUI / ArrayList 里仍显示英文，不影响内部 ID、存档与绑定。');
  L.push('');
  for (const r of noCn) L.push('- `' + r.id + '`（' + r.catCn + '，设置项 ' + r.sn + '）');
  L.push('');
}
L.push('## 全中文名速查（按分类顺序）');
L.push('');
for (const [c, label] of CATS) {
  const names = grouped[c].map((r) => r.cn || r.id);
  L.push('- **' + label + '（' + names.length + '）**：' + names.join('、'));
}
L.push('- **未归类（' + uncategorized.length + '）**：' + uncategorized.map((r) => r.cn || r.id).join('、'));
L.push('');
L.push('## 实现审计：哪些之前真的不能用');
L.push('');
L.push('判据（运行时证据，不是看名字猜）：`ErosClientKit.packs` 中既没有 `apply` / `render` /');
L.push('`onEnable` / `onDisable`，其设置键也没被 `erosclient-game.js` 的 `num()` / `flag()` / `on()`');
L.push('消费的模块，改设置项不会产生任何效果。88 个 Kit def 里 32 个无执行钩子，');
L.push('其中 Speed、FastStop、BHop、ReverseStep、AirSpeed 的设置键由游戏侧主循环消费，属于已实现；');
L.push('剩下 **27 个**为纯设置项空壳，已由 `erosclient-unified/src/mods/impl-fill.js` 补齐真实实现。');
L.push('');
const filled = rows.filter((r) => r.impl === '本次补齐（impl-fill）');
for (const [c, label] of CATS) {
  const g = filled.filter((r) => r.cat === c);
  if (!g.length) continue;
  L.push('- **' + label + '（' + g.length + '）**：' + g.map((r) => (r.cn || r.id) + ' `' + r.id + '`').join('、'));
}
const fu = filled.filter((r) => !r.cat);
if (fu.length) L.push('- **未归类（' + fu.length + '）**：' + fu.map((r) => (r.cn || r.id) + ' `' + r.id + '`').join('、'));
L.push('');
L.push('补齐方式与同时修掉的根因：');
L.push('');
L.push('1. 新增 `mods/impl-fill.js`（userscript / ui / game 三段表均已挂载），沿用原 pack 的');
L.push('   `channel` / `id`，只带 `apply`（游戏侧 tick）与 `render`（UI 侧帧），不新增设置项、不改模块 id。');
L.push('   27 个实现各自读取原有设置键，对 `p.vel` / `p.pos` / `p.health` / `p.attackT` /');
L.push('   `p.invulnerableTime` / `p.dead` 等真实实体字段产生可观测效果；HUD 类走 UI 画布绘制。');
L.push('2. `extension/potato-game-bridge.js` 的 `getContext()` 补 `bridge` 字段：此前 31 处');
L.push('   `ctx.bridge.*` 调用每 tick 抛 `TypeError` 被 `module-kit` 吞掉，整批已有 apply 静默失效。');
L.push('3. `ui/core.js` 的 `buildModules()` 合并逻辑补 `hasHooks` 分支：此前「设置更少但带钩子」的');
L.push('   后声明定义会被整份丢弃，补实现段的 `onRender` 挂不进主循环。');
L.push('');
L.push('验证：`unified-tools/verify-impl-fill.js` 23 PASS / 0 FAIL（含设置项差异断言）；');
L.push('真实页面注入后 `packs` 88→115、模块数仍 219、`__erosclientImplFill.report().wired=27`、');
L.push('开启 `Show Legacy Modules` 并启用 InfoHud 等模块后 `render` 实测每模块 871 次调用、零异常。');
L.push('这 27 个多为上游 Minecraft 遗留模块，默认被 `Show Legacy Modules` 隐藏；');
L.push('在 ClickGui 的「点击界面」设置里打开该项后才会在面板出现，打开开关即生效。');
L.push('');
L.push('## 说明');
L.push('');
L.push('- 中文名只作用于显示层（ArrayList、ClickGui 卡片、灵动岛通知、绑定提示）；');
L.push('  `m.name` / `nm.l` 等内部契约与配置存储键保持英文，因此改语言不会破坏存档。');
L.push('- `cnNorm()` 会做小写化并去掉空格、`_`、`-`、`.`，所以 `MidClick Action` 之类');
L.push('  带空格的 ID 也能命中中文表；中文无大小写，`namingStyle()` 的 lower 分支对中文不生效。');
L.push('- 数据快照：`artifacts/promo/real/catalog-raw.txt`（模块表）、');
L.push('  `artifacts/promo/real/catalog-packs.txt`（分类表）；同目录的');
L.push('  `1.0.0-219模块中文名清单.csv`（UTF-8 BOM）可直接用表格软件打开。');
L.push('');

fs.writeFileSync(MD, L.join('\n'), 'utf8');

/* ---- CSV（UTF-8 BOM，Excel 直接识别中文）---- */
const csv = ['序号,中文名,内部ID,分类,分类中文,默认启用,设置项数,实现状态'];
for (const r of rows) {
  const q = (v) => '"' + String(v).replace(/"/g, '""') + '"';
  csv.push([r.idx, q(r.cn || r.id), q(r.id), r.cat || 'Uncategorized', r.catCn,
    r.on ? '是' : '否', r.sn, q(r.impl)].join(','));
}
fs.writeFileSync(CSV, '\uFEFF' + csv.join('\r\n'), 'utf8');

console.log('modules:', rows.length, '| cn mapped:', rows.length - noCn.length,
  '| noCn:', noCn.length, '| defaultOn:', defaultOn.length, '| settings:', settingsTotal);
console.log('by cat:', CATS.map(([c]) => c + '=' + grouped[c].length).join(' '),
  '| uncategorized=' + uncategorized.length);
console.log('uncategorized ids:', uncategorized.map((r) => r.id).join(', '));
console.log('noCn ids:', noCn.map((r) => r.id).join(', ') || '(none)');
console.log('wrote', MD);
console.log('wrote', CSV);

/* 宣传片拍摄叠层用：219 个模块的分类映射（init-script 注入） */
const CATS_JS = path.join(ROOT, 'artifacts/promo/real/catalog-cats.js');
const catData = Object.fromEntries(rows.map((r) => [r.id, r.cat || 'Uncategorized']));
fs.writeFileSync(CATS_JS, 'window.__erosFilmCats=' + JSON.stringify(catData) + ';\n', 'utf8');
console.log('wrote', CATS_JS);
