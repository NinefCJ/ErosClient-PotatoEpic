/* 仓库 bug 审查专项验证：
 *  1. main.js 启动/配置路径的 DEFAULT_KEY 存储访问全部走 try 兜底
 *     （隐私模式/禁用第三方存储/跨域 iframe 下不再抛 SecurityError 中断启动）
 *  2. verify-rise-lowend.js 的 CRLF 脆弱断言已修复，KNOWN_LEGACY 清单清空
 *
 * 运行：node unified-tools/verify-storage-guard.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const C = require('./lib/config');
const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
function ok(name, cond, detail) {
  if (cond) { pass++; console.log('PASS ' + name + (detail ? ' :: ' + detail : '')); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}
function read(p) { return (p.includes("/src/") || p.startsWith("src/")) ? C.readSrc(p) : fs.readFileSync(path.join(ROOT, p), 'utf8'); }
const main = read('erosclient-unified/src/ui/main.js');
const build = read('unified-tools/build.js');
const riseLow = read('unified-tools/verify-rise-lowend.js');

console.log('=== A. DEFAULT_KEY 存储安全 helper ===');
ok('readText helper 存在且带 try 兜底',
  /function readText\(key, fallback = ''\) \{[\s\S]{0,200}try \{[\s\S]{0,200}catch \(_\) \{[\s\S]{0,40}return fallback/.test(main));
ok('writeText helper 存在且带 try 兜底',
  /function writeText\(key, value\) \{[\s\S]{0,160}try \{[\s\S]{0,160}catch \(_\) \{[\s\S]{0,40}return false/.test(main));
ok('removeText helper 存在且带 try 兜底',
  /function removeText\(key\) \{[\s\S]{0,160}try \{[\s\S]{0,160}catch \(_\) \{[\s\S]{0,40}return false/.test(main));

console.log('\n=== B. 无直接 localStorage 访问 DEFAULT_KEY ===');
const directAccess = main.match(/localStorage\.(getItem|setItem|removeItem)\(DEFAULT_KEY\)/g) || [];
ok('无直接 localStorage.DEFAULT_KEY 访问', directAccess.length === 0, '残留 ' + directAccess.length + ' 处');
ok('启动路径用 readText', /const defaultConfig = readText\(DEFAULT_KEY\);/.test(main));
ok('listConfigs 用 readText', /const defaultName = readText\(DEFAULT_KEY\);/.test(main));
ok('setDefaultConfig 用 writeText', /writeText\(DEFAULT_KEY, name\);/.test(main));
ok('删除配置用 removeText', (main.match(/removeText\(DEFAULT_KEY\);/g) || []).length >= 2);

/* 行为级：在 vm 沙箱里用「抛异常的 localStorage」验证 helper 不中断 */
console.log('\n=== C. 行为级：存储不可用时 helper 不抛 ===');
const vm = require('vm');
function extractFn(src, name) {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) return null;
  let depth = 0, started = false, j = i;
  for (; j < src.length; j++) {
    const ch = src[j];
    if (ch === '{') { depth++; started = true; }
    else if (ch === '}') { depth--; if (started && depth === 0) { j++; break; } }
  }
  return src.slice(i, j);
}
const helpers = ['readText', 'writeText', 'removeText'].map(n => extractFn(main, n)).filter(Boolean);
ok('成功抽取 3 个 helper', helpers.length === 3, 'got ' + helpers.length);
if (helpers.length === 3) {
  const throwingStorage = {
    getItem() { throw new Error('SecurityError: storage disabled'); },
    setItem() { throw new Error('QuotaExceededError'); },
    removeItem() { throw new Error('SecurityError'); }
  };
  const sandbox = { localStorage: throwingStorage };
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(helpers.join('\n') + '\nthis.__rt=readText;this.__wt=writeText;this.__rm=removeText;', sandbox, { filename: 'storage-helpers.js' });
  let threw = false;
  let r;
  try {
    r = {
      read: sandbox.__rt('k', 'FALLBACK'),
      write: sandbox.__wt('k', 'v'),
      remove: sandbox.__rm('k')
    };
  } catch (_) { threw = true; }
  ok('存储抛异常时 helper 不中断', !threw);
  ok('readText 返回 fallback', r && r.read === 'FALLBACK', r && r.read);
  ok('writeText 返回 false', r && r.write === false, r && r.write);
  ok('removeText 返回 false', r && r.remove === false, r && r.remove);
}

console.log('\n=== D. 脆弱断言修复与 KNOWN_LEGACY 清空 ===');
ok('rise-lowend 断言归一 CRLF', /hud\.replace\(\/\\r\\n\/g, '\\n'\)/.test(riseLow) && /const hudN = hud\.replace/.test(riseLow));
ok('KNOWN_LEGACY 清单已清空', /const KNOWN_LEGACY_FAIL = new Set\(\[\]\);/.test(build));
ok('build.js 不再特判 verify-rise-lowend', !/new Set\(\['verify-rise-lowend\.js'\]\)/.test(build));

console.log('\n=== E. 产物级 ===');
const U = read(C.USER_REL), M = read(C.MOBILE_REL);
for (const [n, s] of [['user.js', U], ['Mobile', M]]) {
  ok(n + ' 含 readText helper', s.includes('function readText(key, fallback'));
  ok(n + ' 无直接 DEFAULT_KEY localStorage 访问', !/localStorage\.(getItem|setItem|removeItem)\(DEFAULT_KEY\)/.test(s));
}

console.log('\nRESULT: PASS ' + pass + ' / FAIL ' + fail);
if (fail) process.exitCode = 1;
