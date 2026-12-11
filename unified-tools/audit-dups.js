/* Audit module registrations across the unified source tree and report duplicates. */
const fs = require('fs');
const path = require('path');

const root = 'H:/Opencode/Workspace/1/erosclient-unified/src';

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, out);
    else if (ent.name.endsWith('.js')) out.push(p);
  }
  return out;
}

function matchBlock(src, startIdx) {
  let depth = 0;
  for (let i = startIdx; i < src.length; i++) {
    const c = src[i];
    if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (!depth) return src.slice(startIdx, i + 1);
    }
  }
  return null;
}

const files = walk(root);
const mods = [];

for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  const re = /name:\s*'([A-Za-z0-9_ ]{3,32})'/g;
  let m;
  while ((m = re.exec(src))) {
    const open = src.lastIndexOf('{', m.index);
    if (open < 0) continue;
    const blk = matchBlock(src, open);
    if (!blk || blk.length > 60000) continue;
    const looksLikeModule = /settings\s*:/.test(blk) || /onEnable\s*[:(]/.test(blk) || /defaultOn/.test(blk);
    if (!looksLikeModule) continue;
    const keys = [...blk.matchAll(/k:\s*'([A-Za-z0-9_]+)'/g)].map((x) => x[1]);
    const idm = /id:\s*'([A-Za-z0-9_]+)'/.exec(blk);
    const catm = /cat:\s*'([^']+)'/.exec(blk);
    mods.push({
      file: f.replace(root + '/', ''),
      name: m[1],
      id: idm ? idm[1] : null,
      cat: catm ? catm[1] : null,
      keys,
      len: blk.length
    });
  }
}

const byName = {};
const byId = {};
for (const mod of mods) {
  (byName[mod.name] = byName[mod.name] || []).push(mod);
  if (mod.id) (byId[mod.id] = byId[mod.id] || []).push(mod);
}

console.log('TOTAL REGISTRATIONS:', mods.length);

console.log('\n=== DUPLICATE NAMES ===');
let dupNames = 0;
for (const [name, arr] of Object.entries(byName)) {
  if (arr.length < 2) continue;
  dupNames++;
  console.log('--', name, 'x' + arr.length);
  for (const a of arr) {
    console.log('     ', a.file.padEnd(40), 'id=' + (a.id || '-'), 'keys=' + a.keys.length, 'len=' + a.len);
  }
}

console.log('\n=== DUPLICATE IDS ===');
let dupIds = 0;
for (const [id, arr] of Object.entries(byId)) {
  if (arr.length < 2) continue;
  dupIds++;
  console.log('--', id, 'x' + arr.length, arr.map((a) => a.file + '/' + a.name).join(' | '));
}

console.log('\nSUMMARY dupNames=' + dupNames + ' dupIds=' + dupIds);

console.log('\n=== ALL MODULES ===');
for (const mod of mods) {
  console.log(
    (mod.name || '-').padEnd(20),
    (mod.id || '-').padEnd(20),
    (mod.cat || '-').padEnd(12),
    mod.file.padEnd(40),
    'keys=' + mod.keys.length
  );
}
