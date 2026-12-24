/* analyze-net-dump.js 专项验证：
 * 用合成抓包样本覆盖 CONFIRMED / REJECTED / 新帧型 / rx=0 警告 / 多份合并，
 * 确认分析器不会误判真实抓包结论。
 */
'use strict';
const C = require('./lib/config');
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');

let fails = 0, passes = 0;
function ok(name, cond, detail) {
  if (cond) { passes++; console.log('PASS ' + name + (detail ? ' :: ' + detail : '')); }
  else { fails++; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}
const ROOT = path.resolve(__dirname, '..');
const ANALYZER = path.join(__dirname, 'analyze-net-dump.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eros-ns-an-'));

function run(obj) {
  const p = path.join(tmp, 'dump-' + Math.random().toString(36).slice(2) + '.json');
  fs.writeFileSync(p, JSON.stringify(obj), 'utf8');
  const r = cp.spawnSync(process.execPath, [ANALYZER, p], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('exit=' + r.status + ' stderr=' + r.stderr);
  return r.stdout;
}

console.log('=== 场景 1：ic 缺失（静态结论应被运行时确认） ===');
const helloNoIc = {
  enabled: true, cfg: { enabled: true, capture: true }, sockets: 2, hooked: 4,
  tx: 3, rx: 2, txBytes: 200, rxBytes: 180,
  lastUrl: 'wss://xz.honghemc.cn:8443/ws',
  types: {
    hello: { tx: 1, rx: 0, sampleCount: 1,
      sample: { dir: 'tx', shape: { t: 'string', name: 'string' },
        sample: { t: 'hello', name: 'probe', version: 1, proto: 1, room: 'ABC', key: 'kk', rd: 10 } } },
    room: { tx: 0, rx: 1, sampleCount: 1,
      sample: { dir: 'rx', shape: {}, sample: { t: 'room', name: 'x', code: 'ABC', isOwner: true, sponsorText: 'hi' } } }
  },
  handshake: [{ dir: 'tx', t: 'hello', sample: { t: 'hello', name: 'probe', room: 'ABC', key: 'kk', rd: 10 } }],
  recent: []
};
const out1 = run(helloNoIc);
ok('健康度统计', out1.includes('出站帧 tx :: 3 / 200 chars') && out1.includes('入站帧 rx :: 2 / 180 chars'));
ok('ic 运行时确认', out1.includes('[CONFIRMED] ic 恒为空'));
ok('握手字段展示', out1.includes('<字段不存在>'));
ok('可疑 isOwner 命中', out1.includes('[WARN] 字段 isOwner'));
ok('可疑 sponsorText 命中', out1.includes('[WARN] 字段 sponsorText'));
ok('无 signal 警告', out1.includes('[WARN] 未观察到 signal 帧'));

console.log('\n=== 场景 2：ic 有效（静态结论应被推翻） ===');
const helloWithIc = JSON.parse(JSON.stringify(helloNoIc));
helloWithIc.handshake[0].sample.ic = 'attest-abc';
helloWithIc.types.hello.sample.sample.ic = 'attest-abc';
const out2 = run(helloWithIc);
ok('ic 非空被拒绝', out2.includes('[REJECTED] ic 非空'));
ok('ic 值可读', out2.includes('attest-abc'));
ok('不再报 CONFIRMED', !out2.includes('[CONFIRMED] ic 恒为空'));

console.log('\n=== 场景 3：P2P 定向信令 ===');
const p2p = JSON.parse(JSON.stringify(helloNoIc));
p2p.types.signal = { tx: 2, rx: 3, sampleCount: 2,
  sample: { dir: 'tx', shape: {}, sample: { t: 'signal', to: 'peer-1', data: { type: 'offer' } } } };
p2p.types.joined = { tx: 0, rx: 1, sampleCount: 1,
  sample: { dir: 'rx', shape: {}, sample: { t: 'joined', host: 'host-1' } } };
p2p.handshake.push({ dir: 'tx', t: 'host', sample: { t: 'host', code: 'ABC', name: 'Host' } });
const out3 = run(p2p);
ok('signal 帧识别', out3.includes('[INFO] signal 帧结构'));
ok('to 定向识别', out3.includes('[INFO] 房主→访客定向信令'));
ok('joined.host 识别', out3.includes('[INFO] joined.host'));
ok('host 握手识别', out3.includes('握手 host/tx'));

console.log('\n=== 场景 4：只有 tx（旧产物症状） ===');
const txOnly = JSON.parse(JSON.stringify(helloNoIc));
txOnly.rx = 0; txOnly.rxBytes = 0; txOnly.types.room.rx = 0;
const out4 = run(txOnly);
ok('rx=0 警告', out4.includes('[WARN] 仅抓到出站帧'));
ok('给出修复提示', out4.includes('addEventListener'));

console.log('\n=== 场景 5：未知帧型 ===');
const withNew = JSON.parse(JSON.stringify(helloNoIc));
withNew.types['adminbulk'] = { tx: 1, rx: 0, sampleCount: 1,
  sample: { dir: 'tx', shape: {}, sample: { t: 'adminbulk', targets: ['a'], op: 'kick' } } };
const out5 = run(withNew);
ok('新帧型上报', out5.includes('[NEW] 未知帧型 adminbulk'));
ok('样本输出', out5.includes('adminbulk'));

console.log('\n=== 场景 6：多份采样合并（数组输入） ===');
const fileA = path.join(tmp, 'a.json');
fs.writeFileSync(fileA, JSON.stringify([helloNoIc, p2p]));
const r6 = cp.spawnSync(process.execPath, [ANALYZER, fileA], { encoding: 'utf8' });
ok('数组输入解析成功', r6.status === 0, String(r6.stderr).slice(0, 120));
ok('采样份数=2', r6.stdout.includes('采样份数: 2'));
ok('tx 合并=6', r6.stdout.includes('出站帧 tx :: 6'));
ok('跨样本 signal 可见', r6.stdout.includes('[INFO] signal 帧结构'));

console.log('\n=== 场景 7：错误输入 ===');
const bad = cp.spawnSync(process.execPath, [ANALYZER], { input: 'not-json', encoding: 'utf8' });
ok('非法 JSON 退出码', bad.status === 2);
const empty = cp.spawnSync(process.execPath, [ANALYZER], { input: '', encoding: 'utf8' });
ok('空输入退出码', empty.status === 2);

console.log('\nRESULT: PASS ' + passes + ' / FAIL ' + fails);
process.exit(fails ? 1 : 0);
