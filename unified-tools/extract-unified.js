/* 从 1.9.26 产物反拆出统一源码树，并记录每个产物的段顺序。 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = require('./lib/config').ROOT;
const SRC = path.join(ROOT, 'erosclient-unified', 'src');
const OUT = path.join(ROOT, 'erosclient-unified', 'tools');
const USER = path.join(ROOT, 'erosclient-1.9.26', 'Solstice-v1.9.26.user.js');
const GAME = path.join(ROOT, 'erosclient-1.9.26', '_ref', 'extension', '__bundle-game.js');
const UI = path.join(ROOT, 'erosclient-1.9.26', '_ref', 'js', '__bundle-ui.js');

fs.mkdirSync(SRC, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

function read(p) { return fs.readFileSync(p, 'utf8'); }
function write(p, s) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, s, 'utf8');
}

const user = read(USER);
const marker = /;window\.__SXSEG='([^']+)';/g;
const hits = [];
let m;
while ((m = marker.exec(user))) hits.push({ path: m[1], at: m.index, end: m.index + m[0].length });

const userOrder = [];
write(path.join(SRC, '_preamble.js'), user.slice(0, hits[0].at));
for (let i = 0; i < hits.length; i += 1) {
  const stop = i + 1 < hits.length ? hits[i + 1].at : user.length;
  const body = user.slice(hits[i].at, stop);
  write(path.join(SRC, hits[i].path), body);
  userOrder.push(hits[i].path);
}

/* 扩展 bundle：按 /* ===== path ===== *\/ 拆段；只取统一源码里尚不存在的。 */
function bundlePaths(file) {
  const text = read(file);
  const re = /\/\* ={3,} ([^*]+?) ={3,} \*\//g;
  const out = [];
  while ((m = re.exec(text))) out.push({ path: m[1].trim(), at: m.index, end: m.index + m[0].length });
  return { text, list: out };
}

function addMissing(file) {
  const { text, list } = bundlePaths(file);
  for (let i = 0; i < list.length; i += 1) {
    const p = list[i].path;
    if (!/^[\w/-]+\.js$/.test(p)) continue;
    const target = path.join(SRC, p);
    if (fs.existsSync(target)) continue;
    const stop = i + 1 < list.length ? list[i + 1].at : text.length;
    write(target, text.slice(list[i].at, stop));
  }
  return list.map((x) => x.path).filter((p) => /^[\w/-]+\.js$/.test(p));
}

const gameOrder = addMissing(GAME);
const uiOrder = addMissing(UI);

const manifest = {
  version: '1.9.27',
  source: 'Solstice-v1.9.26.user.js + 1.9.26 extension bundles',
  preamble: '_preamble.js',
  userscript: userOrder,
  game: gameOrder,
  ui: uiOrder
};
write(path.join(OUT, 'segments.json'), JSON.stringify(manifest, null, 2) + '\n');

/* 回构校验：userscript 必须与源文件逐字节一致 */
const rebuilt = user.slice(0, hits[0].at) + userOrder.map((p) => read(path.join(SRC, p))).join('');
console.log('segments  :', userOrder.length, 'userscript /', gameOrder.length, 'game /', uiOrder.length, 'ui');
console.log('rebuild   :', rebuilt === user ? 'BYTE IDENTICAL' : 'MISMATCH len=' + rebuilt.length + ' vs ' + user.length);
console.log('source    :', SRC);
