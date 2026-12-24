/* 统一构建配置 —— 版本与产物路径的唯一真相源。
 *
 * 设计目标：升版本只改 erosclient-unified/tools/segments.json 一处；
 * 所有构建/验证/生成脚本都从这里派生版本与路径，不再写死 1.0.x。
 *
 * 版本解析优先级：
 *   1) 环境变量 EROSCLIENT_VERSION（统一 CLI 的 --version 会设置它）
 *   2) segments.json 的 version 字段
 *   3) '1.0.0' 兜底
 *
 * 注意：本模块只解析路径与版本，不执行任何构建动作；被 require 无副作用。
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = process.env.EROSCLIENT_ROOT || path.resolve(__dirname, '..', '..');
const UNIFIED = path.join(ROOT, 'erosclient-unified');
const TOOLS = path.join(UNIFIED, 'tools');
const SRC = path.join(UNIFIED, 'src');
const DOCS = path.join(ROOT, 'erosclient-docs');

const SEGS_PATH = path.join(TOOLS, 'segments.json');
const SEGS = JSON.parse(fs.readFileSync(SEGS_PATH, 'utf8'));

/* 版本：env 覆盖 > segments.json > 兜底。去掉可能的 v 前缀与空白。 */
function normalizeVersion(v) {
  return String(v == null ? '' : v).trim().replace(/^v/i, '');
}
const VERSION = normalizeVersion(process.env.EROSCLIENT_VERSION || SEGS.version || '1.0.0');

/* 产物目录名与脚本名前缀（所有脚本共用，消除各自硬编码） */
const OUT_NAME = 'erosclient-' + VERSION;
const OUT = path.join(ROOT, OUT_NAME);
const USER_PREFIX = 'ErosClient-v' + VERSION;
/* 相对 ROOT 的路径：供内部会自行 path.join(ROOT, p) 的脚本的 read() 使用 */
const OUT_REL = OUT_NAME;
const USER_REL = path.join(OUT_NAME, USER_PREFIX + '.user.js');
const MOBILE_REL = path.join(OUT_NAME, USER_PREFIX + '-Mobile.user.js');
/* 绝对路径：供直接 fs.readFileSync / execFileSync 使用 */
const USER = path.join(OUT, USER_PREFIX + '.user.js');
const MOBILE = path.join(OUT, USER_PREFIX + '-Mobile.user.js');
const VARIANTS = ['chrome', 'firefox', 'mobile', 'mv2'];

function asset(variant) { return path.join(OUT, USER_PREFIX + '-' + variant + '.zip'); }
function allZip() { return path.join(OUT, USER_PREFIX + '-All.zip'); }
function allPluginsZip() { return path.join(ROOT, USER_PREFIX + '-All-Plugins.zip'); }
function assetName(variant) { return USER_PREFIX + '-' + variant + '.zip'; }
function userName() { return USER_PREFIX + '.user.js'; }
function mobileName() { return USER_PREFIX + '-Mobile.user.js'; }

/* 源码合并兼容层：segments.json 的 bundles 表记录「合并后文件 -> 原段路径列表」。
 * 历史验证/诊断脚本仍按原段路径读取单段源码，readSrc 优先读磁盘实体文件，
 * 缺失时按 ;window.__SXSEG='<orig>'; 标记从所属合并文件中精确切回原段内容，
 * 保证合并只减少文件数，不改变任何单元的可审计性与构建产物字节序。 */
const BUNDLE_OF = Object.create(null);
for (const [bundle, items] of Object.entries(SEGS.bundles || {})) {
  for (const item of items) {
    if (item !== bundle) BUNDLE_OF[item] = bundle;
  }
}
function normSrc(rel) {
  return String(rel || '').replace(/\\/g, '/').replace(/^(?:erosclient-unified\/)?src\//, '');
}
function hasSrc(rel) {
  const p = normSrc(rel);
  return fs.existsSync(path.join(SRC, p)) || Boolean(BUNDLE_OF[p]);
}
/* 段表成员判断（兼容合并前原段路径）：原路径直挂、或所属合并文件在该段表中均算命中 */
function hasSegment(listName, rel) {
  const p = normSrc(rel);
  const list = SEGS[listName] || [];
  if (list.includes(p)) return true;
  const b = BUNDLE_OF[p];
  return Boolean(b && list.includes(b));
}
function readSrc(rel) {
  const p = normSrc(rel);
  const direct = path.join(SRC, p);
  if (fs.existsSync(direct)) return fs.readFileSync(direct, 'utf8');
  const bundle = BUNDLE_OF[p];
  if (!bundle) throw new Error('source segment not found: ' + rel);
  const text = fs.readFileSync(path.join(SRC, bundle), 'utf8');
  const marker = ";window.__SXSEG='" + p + "';";
  const start = text.indexOf(marker);
  if (start < 0) throw new Error('segment marker missing: ' + p + ' in ' + bundle);
  let end = text.indexOf(";window.__SXSEG='", start + marker.length);
  if (end < 0) end = text.length;
  return text.slice(start, end).replace(/\s*$/, '') + '\n';
}

/* 让子脚本以某个版本重新解析路径：设置 env 后重新 require 本模块（清缓存）。
 * 统一 CLI 通过子进程 env 传递版本，通常无需调用此函数；此处供高阶用法。 */
function forVersion(v) {
  process.env.EROSCLIENT_VERSION = normalizeVersion(v);
  delete require.cache[require.resolve(__filename)];
  return require(__filename);
}

module.exports = {
  ROOT, UNIFIED, TOOLS, SRC, DOCS, SEGS_PATH, SEGS, BUNDLE_OF,
  VERSION, OUT_NAME, OUT, OUT_REL, USER_PREFIX, USER, MOBILE, USER_REL, MOBILE_REL, VARIANTS,
  asset, allZip, allPluginsZip, assetName, userName, mobileName,
  hasSrc, readSrc, hasSegment,
  normalizeVersion, forVersion
};
