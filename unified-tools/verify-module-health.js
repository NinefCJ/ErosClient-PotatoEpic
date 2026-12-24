#!/usr/bin/env node
/* 模块列表可用性健康守护：
 * 1) 运行沙箱运行时审计，要求段加载零异常；
 * 2) 断言全部模块具备真实执行体（UI 钩子或 ErosClientKit 绑定）；
 * 3) 断言默认开启模块同样具备执行体；
 * 4) 断言同一模块内设置项无同名/同键冲突（ClickGui 重复行）；
 * 5) 断言核心模块与新增能力均已注册。
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const C = require('./lib/config');

let pass = 0, fail = 0;
const ok = (name, cond, detail) => {
  if (cond) { pass += 1; console.log('PASS ' + name + (detail ? ' :: ' + detail : '')); }
  else { fail += 1; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
};

const tmp = path.join(os.tmpdir(), 'eros-module-health-' + process.pid + '.json');
const r = spawnSync(process.execPath, [path.join(__dirname, 'audit-modules-runtime.js'), '--json', tmp], {
  encoding: 'utf8', cwd: C.ROOT
});
if (r.status !== 0 || !fs.existsSync(tmp)) {
  ok('运行时模块审计可执行', false, (r.stderr || r.stdout || '').slice(0, 300));
  console.log('\nRESULT: PASS ' + pass + ' / FAIL ' + fail);
  process.exit(1);
}
const A = JSON.parse(fs.readFileSync(tmp, 'utf8'));
fs.unlinkSync(tmp);

const hasImpl = (x) => Boolean(
  x.hasOnEnable || x.hasOnRender || x.kitApply || x.kitApplyAfter || x.kitRender
);
ok('全部源码段加载零异常', Array.isArray(A.fails) && A.fails.length === 0, 'SEG_FAILS=' + JSON.stringify(A.fails));
ok('模块总数完整', A.totalMods >= 200 && A.rows.length === A.totalMods, 'MODS=' + A.totalMods);

const noImpl = A.rows.filter((x) => !hasImpl(x));
ok('全部模块具备真实执行体', noImpl.length === 0, 'noImpl=' + noImpl.map((x) => x.name).join(','));

const onNoImpl = A.rows.filter((x) => x.defaultOn && !hasImpl(x));
ok('默认开启模块具备真实执行体', onNoImpl.length === 0, 'onNoImpl=' + onNoImpl.map((x) => x.name).join(','));

const dup = [];
for (const x of A.rows) {
  const byKey = Object.create(null), byName = Object.create(null);
  for (const s of x.settings) {
    const m = s.match(/\(([^)]+)\)$/);
    const key = m ? m[1] : s;
    const name = s.replace(/\([^)]+\)$/, '');
    (byKey[key] = byKey[key] || []).push(name);
    (byName[name] = byName[name] || []).push(key);
  }
  for (const [k, v] of Object.entries(byKey)) if (v.length > 1) dup.push(x.name + ':key=' + k);
  for (const [n, v] of Object.entries(byName)) if (v.length > 1) dup.push(x.name + ':name=' + n);
}
ok('设置项无同名/同键冲突', dup.length === 0, 'dups=' + dup.join(','));

const names = new Set(A.rows.map((x) => x.name));
const need = ['ClickGui', 'Arraylist', 'Aura', 'NoRecoil', 'HotBar', 'ToggleSounds', 'TriggerBot', 'Anti-CheatDetecter', 'ACShield'];
ok('核心模块齐全', need.every((n) => names.has(n)), 'missing=' + need.filter((n) => !names.has(n)).join(','));

const visualSrc = fs.existsSync(path.join(C.SRC, 'mods/visual.js'))
  ? fs.readFileSync(path.join(C.SRC, 'mods/visual.js'), 'utf8') : '';
ok('ClickGui 含 NextGen 风格',
  visualSrc.includes('"NextGen"') && visualSrc.includes("stName==='NextGen'"));

const tb = A.rows.find((x) => x.name === 'TriggerBot');
const fc = tb ? tb.settings.filter((s) => /^Full Charge/.test(s)) : [];
ok('TriggerBot 满蓄力设置唯一', fc.length === 1, fc.join(','));

const ts = A.rows.find((x) => x.name === 'ToggleSounds');
const sound = ts ? ts.settings.filter((s) => /^(Sound|Volume)/.test(s)) : [];
ok('ToggleSounds 音效/音量设置唯一', sound.length === 2, sound.join(','));

const built = fs.existsSync(C.USER) ? fs.readFileSync(C.USER, 'utf8') : '';
ok('构建产物含 OTA 基线与 NextGen/HotBar',
  built.includes('__erosOtaSign') && built.includes('drawNextGenClickGui') && built.includes("name: 'HotBar'"));

console.log('\nRESULT: PASS ' + pass + ' / FAIL ' + fail);
process.exit(fail ? 1 : 0);
