/* 静态审计：找出「面板里有、但游戏侧没有消费点」的模块。 */
'use strict';
const fs = require('fs');
const path = require('path');
const SRC = 'H:/Opencode/Workspace/1/erosclient-unified/src';

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
}

const files = walk(SRC);
const mods = [];
const consumers = new Set();
const steps = new Set();

for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  const rel = path.relative(SRC, f).replace(/\\/g, '/');

  // register({ name: 'X', ... }) / REG({ ... })
  const rr = /\{\s*name:\s*'([^']+)'/g;
  let m;
  while ((m = rr.exec(s))) {
    const at = m.index;
    let d = 0, end = -1;
    const open = s.indexOf('{', at);
    for (let j = open; j < s.length; j++) {
      if (s[j] === '{') d++;
      else if (s[j] === '}') { d--; if (!d) { end = j + 1; break; } }
    }
    const b = s.slice(at, end);
    const l = (b.match(/\bn(l|s):\s*'([^']+)'/) || [])[2];
    mods.push({
      name: m[1], id: l || m[1].toLowerCase().replace(/[\s_]/g, ''),
      rel,
      render: /onRender\s*[:(]/.test(b),
      enable: /onEnable\s*[:(]/.test(b),
      apply: /\bapply\s*[:(]/.test(b)
    });
  }

  // 所有 (on|flag|num|text|settingValue|getMod)('id', 'key') 的消费
  const cr = /\b(?:on|flag|num|text|settingValue|getMod)\(\s*'([a-z0-9_-]{2,40})'/g;
  while ((m = cr.exec(s))) consumers.add(m[1]);
  const sr = /__erosclientRegisterStep\(\s*'([a-z0-9_-]{2,40})'/g;
  while ((m = sr.exec(s))) steps.add(m[1]);
}

const seen = new Set();
const uniq = mods.filter((x) => {
  const k = x.name.toLowerCase();
  if (seen.has(k)) return false;
  seen.add(k);
  return true;
});

const dead = uniq.filter((x) => !x.render && !x.apply && !consumers.has(x.id) && !consumers.has(x.name.toLowerCase()));
console.log('modules:', uniq.length, 'consumers:', consumers.size, 'steps:', steps.size);
console.log('\n== 无渲染且无游戏侧消费点（疑似无法使用）==');
for (const x of dead) console.log(String(x.id).padEnd(22), x.name.padEnd(22), x.rel);
console.log('\n== 有 onRender 但无消费点（UI 渲染类，正常）==');
for (const x of uniq.filter((x) => x.render && !consumers.has(x.id))) console.log(x.name.padEnd(22), x.rel);
