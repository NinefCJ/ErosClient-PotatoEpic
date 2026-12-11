/* 打 All-Plugins：只装当前版本，结构固定
 *
 *   extensions/ErosClient-v<ver>-<variant>.zip   ×4
 *   userscripts/ErosClient-v<ver>[-Mobile].user.js ×2
 *   1.0.0-说明.md / 服务端权威面.md / 游戏接口地图.md / 1.0.0-接口清单.md / 1.0.0-枪战改造.md
 *
 * 历史包（根目录那两个 105MB / 3MB 的 ErosClient-All-*.zip）是所有版本堆在一起，
 * 这里不再复刻那条路径 —— 版本一多，包就没法看了。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = process.env.EROSCLIENT_ROOT || path.resolve(__dirname, '..');
const UNIFIED = path.join(ROOT, 'erosclient-unified');
const VERSION = JSON.parse(fs.readFileSync(path.join(UNIFIED, 'tools', 'segments.json'), 'utf8')).version;
const OUT = path.join(ROOT, 'erosclient-' + VERSION);
const STAGE = path.join(require('os').tmpdir(), 'erosclient_allplugins_' + VERSION.replace(/\./g, ''));
const PY = process.env.PYTHON || 'python';
const ZIPPY = path.join(ROOT, 'zip-erosclient-1926.py');

function rm(p) { if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true }); }
function cp(a, b) { fs.mkdirSync(path.dirname(b), { recursive: true }); fs.copyFileSync(a, b); }

rm(STAGE);
fs.mkdirSync(path.join(STAGE, 'extensions'), { recursive: true });
fs.mkdirSync(path.join(STAGE, 'userscripts'), { recursive: true });

const put = [];
for (const v of ['chrome', 'firefox', 'mobile', 'mv2']) {
  const src = path.join(OUT, 'ErosClient-v' + VERSION + '-' + v + '.zip');
  cp(src, path.join(STAGE, 'extensions', path.basename(src)));
  put.push('extensions/' + path.basename(src));
}

for (const n of ['ErosClient-v' + VERSION + '.user.js', 'ErosClient-v' + VERSION + '-Mobile.user.js']) {
  cp(path.join(OUT, n), path.join(STAGE, 'userscripts', n));
  put.push('userscripts/' + n);
}

const DOCS = path.join(ROOT, 'erosclient-docs');
for (const name of fs.readdirSync(DOCS).sort()) {
  if (!/\.md$/i.test(name)) continue;
  cp(path.join(DOCS, name), path.join(STAGE, name));
  put.push(name);
}

const out = path.join(ROOT, 'ErosClient-v' + VERSION + '-All-Plugins.zip');
execFileSync(PY, [ZIPPY, STAGE, out], { stdio: 'inherit' });

const size = (fs.statSync(out).size / 1048576).toFixed(2);
console.log('ALL-PLUGINS ' + out + ' ' + size + ' MiB, ' + put.length + ' entries');
