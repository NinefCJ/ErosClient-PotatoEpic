#!/usr/bin/env node
/* OTA 签名基线比对器与版本漂移哨兵验证：
 * 源码级只读约束 + 沙箱行为 + 与本地离线逆向样本哈希一致性 + 构建产物包含性。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const C = require('./lib/config');

let pass = 0, fail = 0;
const ok = (name, cond, detail) => {
  if (cond) { pass += 1; console.log('PASS ' + name + (detail ? ' :: ' + detail : '')); }
  else { fail += 1; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
};

const rel = 'extension/otasign.js';
const code = C.readSrc(rel);
const SEGS = C.SEGS;
ok('otasign 段存在', code.length > 1000, 'bytes=' + code.length);
ok('otasign 已纳入 userscript 与 game 段表',
  SEGS.userscript.includes(rel) && SEGS.game.includes(rel));

const executable = code.split('\n').filter((l) => {
  const t = l.trim();
  return t && !t.startsWith('//') && !t.startsWith('*') && !t.startsWith('/*');
}).join('\n');
const writeHints = [
  /Integrity\s*\./, /reportWithin\s*=/, /\bp\.ic\s*=/, /\bic\.x\s*=/, /\bic\.i\s*=/,
  /setInterval\s*\(/, /addEventListener\s*\(/, /XMLHttpRequest/, /^\s*checkRemote\s*\(/m
];
ok('严格只读：无 Integrity/ic 写入、无 DOM/XHR 钩子、无自动轮询',
  writeHints.every((re) => !re.test(executable)));

/* ---------- 沙箱加载单段 ---------- */
const ctx = { window: null, __SX_SEGS: [], setTimeout, clearTimeout, fetch: null };
ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(code, ctx, { filename: rel, timeout: 10000 });
const api = ctx.__erosOtaSign;
ok('沙箱加载并导出 window.__erosOtaSign',
  !!(api && typeof api.compare === 'function' && typeof api.detectDrift === 'function' &&
    typeof api.checkRemote === 'function' && typeof api.status === 'function'));
ok('段标记已登记', ctx.__SX_SEGS.includes(rel));

const E = api.EMBEDDED;
ok('内嵌构建锚点完整',
  E.version === '57267118414848-v128188' && E.gameBuild === '2026.11.14a' &&
  E.bundleHash === '6a642457a5dd61943b080d7dbd5292d964c1e925348e31ede08871fcc972d1bc');
ok('内嵌 integrity 规模正确',
  E.integrity.b === '2026.11.14a' &&
  Object.keys(E.integrity.f).length === 52 && E.integrity.i.length === 20 &&
  Array.isArray(E.integrity.x) && E.integrity.x.length === 0);
ok('内嵌函数指纹/环境 token 元信息正确',
  E.functionCount === 833 && E.environmentTokens === 1637 &&
  E.functionGroups.XZ === 307 && E.functionGroups.G === 319);
ok('EMBEDDED 根对象已冻结', Object.isFrozen(E));

/* ---------- 与本地离线逆向样本交叉核对（.work 被忽略，存在时增强） ---------- */
const samplePath = path.join(C.ROOT, '.work/recheck/report.json');
if (fs.existsSync(samplePath)) {
  const rows = JSON.parse(fs.readFileSync(samplePath, 'utf8'));
  let same = 0, diff = 0;
  for (const row of rows) {
    const exp = E.integrity.f[row.rel];
    if (!exp) { diff += 1; continue; }
    if (exp.startsWith(row.nh)) same += 1; else diff += 1;
  }
  ok('内嵌 f 与本地 v128188 离线样本逐项一致', rows.length === 51 && same === 51 && diff === 0,
    'same=' + same + '/' + rows.length);
}

/* ---------- compare 行为 ---------- */
const validReport = {
  b: E.integrity.b,
  f: Object.assign({}, E.integrity.f),
  x: [],
  i: E.integrity.i.slice()
};
const before = JSON.stringify(validReport);
const good = api.compare(validReport);
ok('compare 官方基线报告 → PASS', good.ok === true && good.fileCount === 52 && good.matchedI === 20);
ok('compare 不修改入参', JSON.stringify(validReport) === before);

const tampered = {
  b: validReport.b, f: Object.assign({}, validReport.f), x: [], i: validReport.i.slice()
};
tampered.f['js/anticheat.js'] = '0000000000000000';
tampered.f['js/injected.js'] = 'deadbeefdeadbeef';
delete tampered.f['js/pack1.js'];
tampered.x.push('chrome-extension://abc/evil.js');
tampered.i.push('1234567890abcdef');
tampered.b = '2099.01.01a';
const bad = api.compare(tampered);
ok('compare 检出 f 篡改/新增/缺失',
  bad.mismatchedF.length === 1 && bad.unexpectedF.length === 1 && bad.missingF.length === 1);
ok('compare 检出 ic.x / ic.i 注入痕迹',
  bad.extraX === 1 && bad.extraI.length === 1 && bad.matchedI === 20);
ok('compare 检出 build 不匹配', bad.buildOk === false && bad.ok === false);
ok('status().lastCompare 有只读诊断记录',
  ctx.__erosOtaSign.status().lastCompare && ctx.__erosOtaSign.status().lastCompare.ok === false);

/* ---------- detectDrift 行为 ---------- */
ok('detectDrift 同版本 → 无漂移',
  api.detectDrift({ version: E.version, bundleHash: E.bundleHash }).drift === false);
const drift = api.detectDrift({ version: '999999-v999999', bundleHash: 'aaaa', gameBuild: '2099.01.01a' });
ok('detectDrift 发现版本与 bundle 漂移',
  drift.drift === true && drift.changed.includes('version') && drift.changed.includes('bundleHash'));
ok('detectDrift 异常输入不产生假阳性',
  api.detectDrift(null).checked === false && api.detectDrift({}).drift === false);

/* ---------- checkRemote 行为（模拟只读 GET） ---------- */
const remoteBase = {
  schemaVersion: 1, version: E.version, gameBuild: E.gameBuild,
  bundleHash: E.bundleHash, integrity: E.integrity
};
ctx.fetch = (url) => Promise.resolve({
  ok: true, status: 200,
  json: () => Promise.resolve(url.indexOf('overrides') >= 0
    ? { schemaVersion: 1, version: E.version, hashOverrides: { f: {}, i: {} }, fingerprintOverrides: {} }
    : remoteBase)
});
api.checkRemote(2000).then((r1) => {
  ok('checkRemote 成功且无漂移', r1.ok === true && r1.drift.drift === false && r1.overridesVersion === E.version);
  ok('status() 暴露远端摘要', ctx.__erosOtaSign.status().remote.version === E.version);

  remoteBase.version = '999999-v999999';
  remoteBase.bundleHash = 'bbbb';
  return api.checkRemote(2000);
}).then((r2) => {
  ok('checkRemote 检出远端更新', r2.ok === true && r2.drift.drift === true);
  ctx.fetch = () => Promise.reject(new Error('offline'));
  return api.checkRemote(1000);
}).then((r3) => {
  ok('checkRemote 离线失败静默返回', r3.ok === false && /offline/.test(r3.error));

  const built = fs.existsSync(C.USER) ? fs.readFileSync(C.USER, 'utf8') : '';
  ok('构建产物包含 otasign 段与诊断出口',
    built.includes(";window.__SXSEG='extension/otasign.js';") && built.includes('__erosOtaSign'));
  console.log('\nRESULT: PASS ' + pass + ' / FAIL ' + fail);
  process.exit(fail ? 1 : 0);
}).catch((e) => {
  console.log('FAIL async chain :: ' + String(e && e.stack || e).slice(0, 500));
  console.log('\nRESULT: PASS ' + pass + ' / FAIL ' + (fail + 1));
  process.exit(1);
});
