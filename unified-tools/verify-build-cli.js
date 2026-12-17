/* 统一构建工具链自检：单一版本源 + CLI 调度 + 无硬编码 + 版本可覆盖。
 * 运行：node unified-tools/verify-build-cli.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const C = require('./lib/config');

let pass = 0, fail = 0;
function ok(label, cond, detail) {
  if (cond) { pass++; console.log('PASS ' + label); }
  else { fail++; console.log('FAIL ' + label + (detail ? ' :: ' + detail : '')); }
}
const TOOLS = __dirname;

/* A. 配置模块是唯一版本源 */
ok('config 读 segments.version', C.VERSION === C.SEGS.version, C.VERSION + ' vs ' + C.SEGS.version);
ok('OUT_NAME 由 VERSION 派生', C.OUT_NAME === 'erosclient-' + C.VERSION);
ok('USER_PREFIX 由 VERSION 派生', C.USER_PREFIX === 'ErosClient-v' + C.VERSION);
ok('USER 路径含 OUT 与前缀', C.USER.indexOf(C.OUT) === 0 && path.basename(C.USER) === C.USER_PREFIX + '.user.js');
ok('相对路径供 read() 使用', C.USER_REL === path.join(C.OUT_NAME, C.USER_PREFIX + '.user.js'));
ok('VARIANTS 四端齐全', C.VARIANTS.join(',') === 'chrome,firefox,mobile,mv2');

/* B. 统一 CLI 存在且命令齐全 */
const cli = fs.readFileSync(path.join(TOOLS, 'build.js'), 'utf8');
for (const cmd of ['build', 'pack', 'verify', 'smoke', 'gen', 'all', 'onekey', 'list', 'doctor']) {
  ok('CLI 命令 ' + cmd, new RegExp("case '" + cmd + "'").test(cli));
}
/* B2. all/onekey 是完整一键流水线，不再需要分步执行 */
const allBody = (cli.match(/function cmdAll\(version\) \{[\s\S]*?\n\}/) || [''])[0];
for (const step of ['cmdBuild', 'cmdPack', 'cmdSmoke', 'cmdVerify', 'cmdDoctor']) {
  ok('all 串联 ' + step, allBody.includes(step));
}
ok('CLI 支持 --version', cli.includes("'--version'") && cli.includes('EROSCLIENT_VERSION'));

/* C. 可执行代码无写死版本/盘符（注释与一次性工具豁免） */
const EXEMPT = new Set(['build.js', 'extract-unified.js', 'verify-build-cli.js']);
const pinned = [];
const re = /erosclient-\d+\.\d+\.\d+|ErosClient-v\d+\.\d+\.\d+|H:[\\/]Opencode/;
for (const f of fs.readdirSync(TOOLS).filter((x) => x.endsWith('.js') && !EXEMPT.has(x))) {
  for (const line of fs.readFileSync(path.join(TOOLS, f), 'utf8').split('\n')) {
    const t = line.trim();
    if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) continue;
    if (re.test(line)) { pinned.push(f); break; }
  }
}
ok('无硬编码残留', pinned.length === 0, pinned.join(', '));

/* D. 关键脚本改由 config 派生 */
for (const f of ['build-unified.js', 'pack-all-plugins.js', 'verify-unified.js',
                 'verify-al-gradient.js', 'verify-client-cat.js', 'verify-perf-pro.js',
                 'smoke-unified.js', 'gen-module-catalog.js']) {
  ok(f + ' 引用 config', fs.readFileSync(path.join(TOOLS, f), 'utf8').includes("require('./lib/config')"));
}

/* E2. 测试版本构建不得污染源目录的 build-manifest.json */
const bmSrc = fs.readFileSync(path.join(TOOLS, '..', 'erosclient-unified', 'tools', 'build-manifest.json'), 'utf8');
ok('manifest 版本与版本源一致', JSON.parse(bmSrc).version === C.SEGS.version);
ok('build 脚本仅在正式版本更新 manifest',
  /if \(VERSION === C\.SEGS\.version\)/.test(fs.readFileSync(path.join(TOOLS, 'build-unified.js'), 'utf8')));

/* E. env 覆盖真实生效（子进程） */
const r = spawnSync(process.execPath, ['-e',
  "const C=require(" + JSON.stringify(path.join(TOOLS, 'lib', 'config.js')) + ");console.log(C.VERSION+'|'+C.USER_PREFIX)"],
  { cwd: C.ROOT, encoding: 'utf8', env: Object.assign({}, process.env, { EROSCLIENT_VERSION: '7.7.7' }) });
ok('env 覆盖版本', (r.stdout || '').trim() === '7.7.7|ErosClient-v7.7.7', (r.stdout || '').trim());

console.log('\nRESULT: PASS ' + pass + ' / FAIL ' + fail);
process.exit(fail ? 1 : 0);
