/* wire-lab —— 离线复算 xzguns 房间协议的字段表
 *
 * 背景：
 *   mods/xzguns 运行时在 WebSocket 上用一层「字段换名」的 wire 混淆：
 *     cn(table, msg)  → 出站：真实字段名换 token，t 的值也换 token
 *     ln(table, msg)  → 入站：反着换回来
 *   表的生成是确定性的：FNV-1a(seed) → xorshift → 从 50 字符字母表里取 3 字符，
 *   seed 就是构建串 en（QuNoS+4728+LKALP+SEPdI+TtuRT+NwUEf+bWXQL+AJHdW）。
 *
 *   所以「混淆」只是换名，不是加密：版本串一致就能在离线复算出同一张表，
 *   于是抓到的帧可读，也能按同一规则构造出服务端认识的帧。
 *
 * 用法：
 *   node unified-tools/wire-lab.js                     打印当前构建的字段表
 *   node unified-tools/wire-lab.js --selftest          表结构 + 编解码往返自检
 *   node unified-tools/wire-lab.js --seed <32hex>      换构建串
 *   node unified-tools/wire-lab.js --decode '<json>'   把 wire 帧解成明文
 *   node unified-tools/wire-lab.js --encode '<json>'   把明文帧编成 wire
 *   node unified-tools/wire-lab.js --capture <file>    逐行解 jsonl 里的 WS 帧
 *   node unified-tools/wire-lab.js --trust             打印上行帧逐字段信任表
 *
 * 注意：解码只对「服务端把 w 位置 1」的房间生效（join 后 onmessage 里 Wn.wire = c.w ? un : null）。
 * 未开混淆的房间本来就是明文，解出来会原样返回。
 */
'use strict';
const C = require('./lib/config');

const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'erosclient-unified', 'src', 'extension', 'erosclient-game.js');
const DEFAULT_SEED = '71e74728b7e106f7e5d3854b68de0052';

function loadTableFactory() {
  const s = fs.readFileSync(SRC, 'utf8');
  const start = s.indexOf('const SCOPE_FIELDS');
  const end = s.indexOf('function scopeEncode');

  if (start < 0 || end < 0 || end <= start) {
    throw new Error('SCOPE_FIELDS / scopeTable 未在源码中找到（源码结构变了？）');
  }

  // 只取常量 + scopeTable，保证测的就是产物里跑的那份实现
  const block = s.slice(start, end);

  return new Function(block + '\nreturn scopeTable;')();
}

function argOf(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
}

/** 上行信任表也直接从源码取，保证文档/工具/产物三处口径一致。 */
function loadUplink() {
  const s = fs.readFileSync(SRC, 'utf8');
  const start = s.indexOf('const SCOPE_UPLINK');
  const end = s.indexOf('const SCOPE_DOWNLINK');

  if (start < 0 || end < 0 || end <= start) {
    throw new Error('SCOPE_UPLINK 未在源码中找到（源码结构变了？）');
  }

  return new Function(s.slice(start, end) + '\nreturn SCOPE_UPLINK;')();
}

function printTrust(tab) {
  const rows = loadUplink();
  const vocab = Object.keys(tab.et);
  const seen = new Set();

  console.log('上行帧逐字段信任表（v = 判定口径）\n');
  let last = null;

  for (const r of rows) {
    if (r.t !== last) {
      console.log('');
      last = r.t;
    }

    for (const one of String(r.t).split('/')) seen.add(one);

    console.log('  ' + r.t.padEnd(9) + r.f.padEnd(16) + r.v.padEnd(11) + r.n);
  }

  const missing = vocab.filter((t) => !seen.has(t));
  const extra = [...seen].filter((t) => vocab.indexOf(t) < 0);

  console.log('\n覆盖：' + (vocab.length - missing.length) + ' / ' + vocab.length + ' 类');
  console.log('未覆盖：' + (missing.length ? missing.join(', ') : '（无）'));
  console.log('词表外（明文上行）：' + (extra.length ? extra.join(', ') : '（无）'));
}

function encode(tab, msg) {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return msg;
  const out = {};
  for (const k of Object.keys(msg)) {
    let v = msg[k];
    if (k === 't' && typeof v === 'string' && tab.et[v]) v = tab.et[v];
    out[tab.ek[k] || k] = v;
  }
  return out;
}

function decode(tab, msg) {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return msg;
  const out = {};
  for (const k of Object.keys(msg)) {
    const a = tab.dk[k] || k;
    let v = msg[k];
    if (a === 't' && typeof v === 'string' && tab.dt[v]) v = tab.dt[v];
    out[a] = v;
  }
  return out;
}

function selftest(tab) {
  let fails = 0;
  const ok = (label, cond, detail) => {
    console.log((cond ? 'PASS ' : 'FAIL ') + label + (detail ? ' :: ' + detail : ''));
    if (!cond) fails += 1;
  };

  const fields = Object.keys(tab.ek);
  const types = Object.keys(tab.et);
  const codes = Object.keys(tab.dk);
  const tCodes = Object.keys(tab.dt);

  ok('field count', fields.length === 41, String(fields.length));
  ok('type count', types.length === 23, String(types.length));
  ok('field codes unique', codes.length === fields.length, codes.length + '/' + fields.length);
  ok('type codes unique', tCodes.length === types.length, tCodes.length + '/' + types.length);

  const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz';
  const shape = (c) => c.length === 3 && [...c].every((ch) => ALPHA.indexOf(ch) >= 0);

  ok('all field codes 3-char from alphabet', codes.every(shape));
  ok('all type codes 3-char from alphabet', tCodes.every(shape));

  const frame = {
    t: 's',
    i: 7,
    p: [1.5, 64, -3.25],
    y: 1.2,
    pi: -0.3,
    hp: 88,
    sn: 1,
    h: 'gun_ak',
    res: ['h']
  };

  const wire = encode(tab, frame);
  const back = decode(tab, wire);
  ok('round trip', JSON.stringify(back) === JSON.stringify(frame), JSON.stringify(wire));
  ok('t key + value both tokenised',
    wire.t === undefined && wire[tab.ek.t] === tab.et.s,
    tab.ek.t + '=' + wire[tab.ek.t]);
  ok('unknown field preserved', encode(tab, { t: 'gg', ss: 123 }).ss === 123);

  // 换一个种子必须换出另一张表：证明表是 seed 的函数，不是写死的
  const other = loadTableFactory()('0'.repeat(32));
  ok('seed changes table', other.ek.i !== tab.ek.i, other.ek.i + ' vs ' + tab.ek.i);
  ok('seed @ disables table', Object.keys(loadTableFactory()('@dev').ek).length === 0);

  console.log('\nFAILURES: ' + fails);
  return fails;
}

function printTable(tab, seed) {
  console.log('seed: ' + seed);
  console.log('\n-- 字段（明文 → wire） --');
  const rows = Object.keys(tab.ek).map((k) => [k, tab.ek[k]]);
  for (let i = 0; i < rows.length; i += 4) {
    console.log(rows.slice(i, i + 4).map(([k, v]) => (k + '=' + v).padEnd(14)).join(''));
  }
  console.log('\n-- 消息类型（明文 → wire） --');
  const tr = Object.keys(tab.et).map((k) => [k, tab.et[k]]);
  for (let i = 0; i < tr.length; i += 6) {
    console.log(tr.slice(i, i + 6).map(([k, v]) => (k + '=' + v).padEnd(12)).join(''));
  }
}

function main() {
  const seed = argOf('--seed', DEFAULT_SEED);
  const table = loadTableFactory();
  const tab = table(seed);

  if (!Object.keys(tab.ek).length) {
    console.log('seed 无效（空表）：' + seed);
    process.exit(2);
  }

  if (process.argv.includes('--selftest')) {
    process.exit(selftest(tab) ? 1 : 0);
  }

  if (process.argv.includes('--trust')) {
    printTrust(tab);
    return;
  }

  const dec = argOf('--decode', null);
  if (dec) {
    const parsed = JSON.parse(dec);
    console.log(JSON.stringify(decode(tab, Array.isArray(parsed) ? parsed[1] : parsed), null, 2));
    return;
  }

  const enc = argOf('--encode', null);
  if (enc) {
    console.log(JSON.stringify(encode(tab, JSON.parse(enc)), null, 2));
    return;
  }

  const cap = argOf('--capture', null);
  if (cap) {
    const lines = fs.readFileSync(cap, 'utf8').split(/\r?\n/).filter(Boolean);
    for (const line of lines) {
      let row;
      try { row = JSON.parse(line); } catch { continue; }
      const data = row.data !== undefined ? row.data : row.msg;
      if (typeof data !== 'string' || data.charAt(0) !== '{' && data.charAt(0) !== '[') {
        console.log('[skip] ' + String(data).slice(0, 60));
        continue;
      }
      let payload;
      try { payload = JSON.parse(data); } catch { console.log('[skip] ' + data.slice(0, 60)); continue; }
      const body = Array.isArray(payload) ? payload[1] : payload;
      console.log(JSON.stringify({ dir: row.dir || row.kind || '?', plain: decode(tab, body) }));
    }
    return;
  }

  printTable(tab, seed);
}

main();
