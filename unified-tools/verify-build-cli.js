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

/* F. 外围设施一致性：文档版本、一键入口、过期脚本清理 */
const ROOT = C.ROOT;
const readRoot = (f) => fs.existsSync(path.join(ROOT, f)) ? fs.readFileSync(path.join(ROOT, f), 'utf8') : '';
const V = C.SEGS.version;
const readme = readRoot('README.md');
const readmeTxt = readRoot('README.txt');
const changelog = readRoot('CHANGELOG.md');
const contributing = readRoot('CONTRIBUTING.md');
const gitignore = readRoot('.gitignore');
const legacyBat = readRoot(path.join('erosclient-unified', 'build.bat'));

ok('README.md 版本与版本源一致', readme.includes('当前版本：**' + V + '**'));
ok('README.md 标注一键安装器', readme.includes('ErosClient-v' + V + '-Installer.zip') && readme.includes('一键安装.bat'));
ok('README.md 默认主题为 Fatality', /Fatality（默认）/.test(readme));
ok('README.txt 已脱离 Solstice 旧文案', readmeTxt.includes('ErosClient v' + V) && !readmeTxt.includes('solstice-unified'));
ok('CHANGELOG.md 含当前版本发版段', changelog.includes('## ' + V + '（正式发版）'));
ok('CONTRIBUTING.md 指向统一一键流水线', contributing.includes('build.js all') && !contributing.includes('zip-erosclient-1926.py'));
ok('一键入口齐全', ['build-all.bat', 'build-all.sh', path.join('erosclient-unified', 'build.bat')].every((f) => fs.existsSync(path.join(ROOT, f))));
ok('兼容入口委托统一流水线', legacyBat.includes('build-all.bat'));
ok('zip 工具已统一收拢', fs.existsSync(path.join(TOOLS, 'zip-dir.py')) && !fs.existsSync(path.join(ROOT, 'zip-erosclient-1926.py')) && !fs.existsSync(path.join(ROOT, 'zip-solstice-1926.py')));
ok('版本文档齐全', [V + '-版本总览.md', V + '-自动安装器.md', '交付总览.md'].every((f) => fs.existsSync(path.join(ROOT, 'erosclient-docs', f))));
ok('gitignore 忽略动态审计输出', gitignore.includes('artifacts/*.json'));

console.log('\nRESULT: PASS ' + pass + ' / FAIL ' + fail);
process.exit(fail ? 1 : 0);
