#!/usr/bin/env node
/* Net Sniffer 抓包结果分析器
 *
 * 用途：把游戏帧 window.__erosclientNetSniff.dump() 导出的 JSON 做成结构化判定，
 *      用运行时证据核对静态逆向结论（REA）并发现新帧 / 可疑字段。
 *
 * 用法：
 *   node unified-tools/analyze-net-dump.js dump.json
 *   cat dump.json | node unified-tools/analyze-net-dump.js
 *   node unified-tools/analyze-net-dump.js dump.json --out report.md
 *
 * 输入接受三种形态：
 *   1. dump() 的 JSON 字符串（游戏帧 report 对象）
 *   2. 父帧 window.__erosclientNetSniff.report（同结构）
 *   3. 上述对象的数组（多次采样，会合并统计）
 *
 * 判定标记：CONFIRMED / REJECTED / NEW / WARN / INFO
 */
'use strict';
const C = require('./lib/config');
const fs = require('fs');
const path = require('path');

const argv = process.argv.slice(2);
let inputFile = null, outFile = null;
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i] === '--out' && i + 1 < argv.length) outFile = argv[++i];
  else if (!inputFile) inputFile = argv[i];
}

let raw;
try {
  raw = inputFile
    ? fs.readFileSync(path.resolve(inputFile), 'utf8')
    : fs.readFileSync(0, 'utf8');
} catch (e) {
  console.error('读取输入失败: ' + e.message);
  process.exit(2);
}
if (!raw || !raw.trim()) {
  console.error('输入为空。请先在游戏帧执行 window.__erosclientNetSniff.dump() 并保存输出。');
  process.exit(2);
}

let parsed;
try { parsed = JSON.parse(raw); } catch (e) {
  console.error('JSON 解析失败: ' + e.message);
  process.exit(2);
}
const reports = Array.isArray(parsed) ? parsed : [parsed];
const valid = reports.filter((r) => r && typeof r === 'object' && r.cfg);
if (!valid.length) {
  console.error('未找到有效 report（缺少 cfg 字段）。');
  process.exit(2);
}

const L = [];
const say = (s) => { L.push(String(s)); };
const tag = (k, name, detail) => say('[' + k + '] ' + name + (detail ? ' :: ' + detail : ''));

/* ---------- 合并统计 ---------- */
const merged = {
  enabled: valid.some((r) => r.enabled),
  sockets: Math.max(0, ...valid.map((r) => Number(r.sockets) || 0)),
  hooked: Math.max(0, ...valid.map((r) => Number(r.hooked) || 0)),
  tx: valid.reduce((a, r) => a + (Number(r.tx) || 0), 0),
  rx: valid.reduce((a, r) => a + (Number(r.rx) || 0), 0),
  txBytes: valid.reduce((a, r) => a + (Number(r.txBytes) || 0), 0),
  rxBytes: valid.reduce((a, r) => a + (Number(r.rxBytes) || 0), 0),
  lastUrl: valid.map((r) => r.lastUrl).filter(Boolean).slice(-1)[0] || '',
  types: Object.create(null),
  handshake: [],
  recent: []
};
for (const r of valid) {
  for (const k of Object.keys(r.types || {})) {
    const b = r.types[k];
    const m = merged.types[k] || (merged.types[k] = { tx: 0, rx: 0, samples: [] });
    m.tx += Number(b.tx) || 0;
    m.rx += Number(b.rx) || 0;
    if (b.sample && m.samples.length < 5) m.samples.push(b.sample);
  }
  if (Array.isArray(r.handshake)) merged.handshake.push(...r.handshake);
  if (Array.isArray(r.recent)) merged.recent.push(...r.recent);
}

/* ---------- 报告 ---------- */
say('# Net Sniffer 运行时抓包分析');
say('');
say('生成时间: ' + new Date().toISOString());
say('采样份数: ' + valid.length);
say('');

say('## 1. 采集健康度');
tag(merged.enabled ? 'INFO' : 'WARN', 'Master 开关', merged.enabled ? 'enabled=true' : 'enabled=false（未抓到任何帧）');
tag(merged.sockets > 0 ? 'INFO' : 'WARN', 'WebSocket 实例数', String(merged.sockets));
tag(merged.hooked > 0 ? 'INFO' : 'WARN', 'hook 计数', String(merged.hooked));
tag(merged.tx > 0 ? 'INFO' : 'WARN', '出站帧 tx', String(merged.tx) + ' / ' + merged.txBytes + ' chars');
tag(merged.rx > 0 ? 'INFO' : 'WARN', '入站帧 rx', String(merged.rx) + ' / ' + merged.rxBytes + ' chars');
if (merged.tx > 0 && merged.rx === 0) {
  tag('WARN', '仅抓到出站帧', 'rx=0 —— 检查是否使用了修复前的产物（v1.0.1 早期构建），或游戏未收到任何服务端帧');
}
tag('INFO', '最后连接 URL', merged.lastUrl || '(未记录)');
say('');

/* ---------- 帧型画像 ---------- */
say('## 2. 帧类型分布');
const typeNames = Object.keys(merged.types).sort((a, b) =>
  (merged.types[b].tx + merged.types[b].rx) - (merged.types[a].tx + merged.types[a].rx));
for (const k of typeNames) {
  const b = merged.types[k];
  say('- `' + k + '` tx=' + b.tx + ' rx=' + b.rx + ' 样本=' + b.samples.length);
}
say('');

/* ---------- 握手帧与 ic 结论 ---------- */
say('## 3. 握手帧与完整性证明（ic）');
const handshakeTypes = ['hello', 'host', 'join'];
const hs = merged.handshake.filter((h) => handshakeTypes.includes(h.t));
if (!hs.length) {
  tag('WARN', '未捕获握手帧', '需要开启模块后重新进入房间 / 重新开房');
} else {
  const seen = Object.create(null);
  for (const h of hs) {
    const s = h.sample || {};
    const key = h.t + '/' + h.dir;
    if (seen[key]) continue;
    seen[key] = true;
    const hasIc = Object.prototype.hasOwnProperty.call(s, 'ic');
    tag('INFO', '握手 ' + key,
      '字段=' + Object.keys(s).join(',') +
      ' | ic=' + (hasIc ? JSON.stringify(s.ic) : '<字段不存在>'));
  }
  const icFrames = hs.filter((h) => {
    const s = h.sample || {};
    return Object.prototype.hasOwnProperty.call(s, 'ic') && s.ic !== null && s.ic !== undefined;
  });
  if (!icFrames.length) {
    tag('CONFIRMED', 'ic 恒为空', '所有握手帧均无有效 ic —— 静态结论「Integrity 未定义、ic 恒 void 0」在运行时成立');
  } else {
    tag('REJECTED', 'ic 非空', '发现 ' + icFrames.length + ' 帧携带有效 ic，静态结论需修订；检查 Integrity 是否由新脚本注入');
  }
  const rooms = hs.filter((h) => h.t === 'hello' && (h.sample || {}).room);
  if (rooms.length) tag('INFO', 'hello 带 room', '服务端房间模式（逻辑权威在服务端），key=' +
    String((rooms[rooms.length - 1].sample || {}).key || '(空)'));
}
say('');

/* ---------- P2P 信令 ---------- */
say('## 4. P2P 信令字段');
const sig = merged.types.signal;
if (!sig) {
  tag('WARN', '未观察到 signal 帧', '未进入 P2P 房间，或抓包时 P2P 链路未建立');
} else {
  const samples = (sig.samples || []).map((x) => x.sample || {});
  const withTo = samples.filter((s) => Object.prototype.hasOwnProperty.call(s, 'to'));
  tag('INFO', 'signal 帧结构', '样本字段=' + JSON.stringify(Object.keys(samples[0] || {})));
  if (withTo.length) tag('INFO', '房主→访客定向信令', '存在 to 字段，服务端按 to 转发（可核对是否校验 sender 身份）');
  else tag('WARN', '未见 to 字段', '样本不足或只有访客→房主方向');
  for (const t of ['host', 'join', 'joined', 'leave']) {
    if (merged.types[t]) {
      const s0 = (merged.types[t].samples || [])[0];
      const s = s0 && s0.sample ? s0.sample : {};
      tag('INFO', 'P2P 帧 ' + t, 'dir统计 tx=' + merged.types[t].tx + ' rx=' + merged.types[t].rx +
        ' 字段=' + Object.keys(s).join(','));
    }
  }
  const joined = merged.types.joined;
  if (joined && joined.samples.some((x) => Object.prototype.hasOwnProperty.call(x.sample || {}, 'host'))) {
    tag('INFO', 'joined.host', '服务端下发房主身份，客户端应视为权威字段');
  }
}
say('');

/* ---------- 可疑字段 ---------- */
say('## 5. 客户端可控 / 服务端信任面');
const SUSPECT = ['isOwner', 'sponsorText', 'sponsorSeconds', 'host', 'code', 'key', 'name', 'rd', 'token'];
const found = Object.create(null);
for (const k of typeNames) {
  for (const s of merged.types[k].samples) {
    for (const f of Object.keys(s.sample || {})) {
      if (SUSPECT.includes(f)) (found[f] || (found[f] = [])).push(k);
    }
  }
}
for (const f of Object.keys(found)) {
  tag('WARN', '字段 ' + f, '出现于帧型 ' + Array.from(new Set(found[f])).join(','));
}
if (!Object.keys(found).length) tag('INFO', '无样本字段命中', '样本不足，无法评估信任面');
say('');

/* ---------- 新帧型 ---------- */
say('## 6. 未在静态证据中登记的帧型');
const KNOWN = new Set(['hello', 'host', 'join', 'joined', 'signal', 'leave', 'room', 'error', 'login', 'tick',
  'pos', 'attack', 'chat', 'kick', 'welcome', 'state', 'world', 'ping', 'pong', 'binary', 'text',
  'proxy', 'stats', 'eid', 'preset', 'item', 'drop', 'place', 'hurt', 'dead', 'respawn']);
const unknown = typeNames.filter((k) => !KNOWN.has(k));
if (unknown.length) {
  for (const k of unknown) tag('NEW', '未知帧型 ' + k,
    '样本=' + JSON.stringify((merged.types[k].samples[0] || {}).sample || null).slice(0, 300));
} else {
  tag('INFO', '无新帧型', '全部帧型均在已知集合内');
}
say('');

say('## 7. 下一步');
say('- 若 `ic` 判定为 CONFIRMED，P2P 侧「无完整性证明」信任缺口坐实，可直接用于 P2P Exploit 的入站信任面说明。');
say('- 若出现 NEW 帧型，把上面的样本字段补进 erosclient-docs 的接口清单，再评估是否可构造。');
say('- 若 rx=0，先换用含 addEventListener 收包修复的产物重新抓一次。');

const text = L.join('\n') + '\n';
if (outFile) {
  try {
    fs.writeFileSync(path.resolve(outFile), text, 'utf8');
    console.log('报告已写入: ' + path.resolve(outFile));
  } catch (e) {
    console.error('写入失败: ' + e.message);
    process.exit(3);
  }
} else {
  process.stdout.write(text);
}
