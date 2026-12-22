/* 配置键覆盖审计：对比 UI 快照键与游戏侧真实消费键。
 *
 *   node unified-tools/audit-config-coverage.js [--json out.json]
 *
 * 输出三类问题：
 *   - MISSED_MODULE: 游戏侧 on(<id>) 读取但 UI 快照没有该 id（模块永远关）
 *   - UI_ONLY_KEY:   UI 提供设置键但游戏侧没有对应消费（调了没用）
 *   - GAME_ONLY_KEY: 游戏侧读取但 UI 不提供（永远默认值）
 */
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const C = require('./lib/config');

const ROOT = path.resolve(__dirname, '..');
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const camel = (s) => String(s || '').replace(/[^A-Za-z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : '')).replace(/^[A-Z]/, (c) => c.toLowerCase());

/* 1. 运行时取 MODS（复用 audit-modules-runtime 的沙箱） */
const child = require('child_process');
const auditPath = path.join(ROOT, 'artifacts', 'module-audit.json');
if (!fs.existsSync(auditPath)) {
  child.execFileSync(process.execPath, [path.join(__dirname, 'audit-modules-runtime.js'), '--json', auditPath], { stdio: 'inherit' });
}
const audit = JSON.parse(fs.readFileSync(auditPath, 'utf8'));

/* 2. 扫描游戏侧消费点 */
const GAME_FILES = [
  'src/extension/erosclient-game.js',
  'src/extension/erosclient-deep.js',
  'src/ext/combat.js',
  'src/ext/plus-aura.js'
].map((f) => path.join(ROOT, f)).filter((f) => fs.existsSync(f));
const consumed = Object.create(null);
const pat = /\b(?:on|num|flag|text|cnum|cflag)\(\s*'([A-Za-z0-9_]+)'(?:\s*,\s*'([A-Za-z0-9_]+)')?/g;
for (const file of GAME_FILES) {
  const txt = fs.readFileSync(file, 'utf8');
  let m;
  while ((m = pat.exec(txt)) !== null) {
    const id = m[1];
    const key = m[2];
    if (!consumed[id]) consumed[id] = new Set();
    if (key) consumed[id].add(key);
  }
  pat.lastIndex = 0;
}

/* 3. LEGACY_ID 别名表（src/ext/ui-bridge.js） */
const bridge = fs.readFileSync(path.join(ROOT, 'src', 'ext', 'ui-bridge.js'), 'utf8');
const aliasBlock = bridge.match(/const LEGACY_ID\s*=\s*\{([\s\S]*?)\};/);
const aliases = Object.create(null);
if (aliasBlock) {
  const re = /^\s*([a-z0-9]+)\s*:\s*(?:'([a-z0-9]+)'|\[([^\]]+)\])/gm;
  let m;
  while ((m = re.exec(aliasBlock[1])) !== null) {
    aliases[m[1]] = m[2] ? [m[2]] : (m[3].match(/'([a-z0-9]+)'/g) || []).map((x) => x.replace(/'/g, ''));
  }
}

/* 4. UI 快照模拟 */
const uiIds = Object.create(null);
const uiKeys = Object.create(null);
for (const r of audit.rows) {
  const id = norm(r.name);
  const keys = new Set();
  for (const s of r.settings) {
    const m = s.match(/^(.*)\(([^()]*)\)$/);
    keys.add(m ? m[2] : camel(s));
  }
  uiIds[id] = r;
  const targets = [id].concat(aliases[id] || []);
  for (const t of targets) {
    if (!uiKeys[t]) uiKeys[t] = { keys: new Set(), source: [] };
    for (const k of keys) uiKeys[t].keys.add(k);
    uiKeys[t].source.push(r.name + (t !== id ? ' -> ' + t : ''));
  }
}

const report = { missedModules: [], uiOnly: [], gameOnly: [], byCat: {} };
for (const id of Object.keys(consumed)) {
  if (!uiKeys[id]) report.missedModules.push({ id, keys: [...consumed[id]], source: 'game' });
}
for (const r of audit.rows) {
  const id = norm(r.name);
  const targets = [id].concat(aliases[id] || []);
  const gkeys = new Set();
  for (const t of targets) {
    for (const k of (consumed[t] || [])) gkeys.add(k);
  }
  const ukeys = new Set();
  for (const s of r.settings) {
    const m = s.match(/^(.*)\(([^()]*)\)$/);
    ukeys.add(m ? m[2] : camel(s));
  }
  const uiOnly = [...ukeys].filter((k) => k !== '*' && !gkeys.has(k));
  const gameOnly = [...gkeys].filter((k) => k !== '*' && !ukeys.has(k));
  if (uiOnly.length || gameOnly.length) {
    report.byCat[r.cat] = report.byCat[r.cat] || [];
    report.byCat[r.cat].push({ name: r.name, id, targets, uiOnly, gameOnly, hasKit: !!(r.kitApply || r.kitApplyAfter || r.kitRender) });
  }
}

const arg = process.argv.indexOf('--json');
if (arg > -1 && process.argv[arg + 1]) fs.writeFileSync(process.argv[arg + 1], JSON.stringify(report, null, 2), 'utf8');

console.log('MISSED_MODULES', report.missedModules.length, JSON.stringify(report.missedModules.map((x) => x.id)));
for (const cat of ['Combat', 'Visual', 'Movement', 'Player', 'Misc', 'Sandbox', 'Client']) {
  const rows = report.byCat[cat] || [];
  console.log('\n=== ' + cat + ' (' + rows.length + ' with key gaps) ===');
  for (const r of rows) {
    console.log(' ' + r.name.padEnd(22) + ' UI_ONLY=' + (r.uiOnly.join(',') || '-') + '  GAME_ONLY=' + (r.gameOnly.join(',') || '-'));
  }
}
