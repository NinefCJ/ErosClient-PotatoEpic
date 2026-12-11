/* 把 goldenhour 的模块源包成 ErosClient 统一源码段。 */
'use strict';
const fs = require('fs');
const path = require('path');
const GOLDEN = 'C:/Users/Admin/AppData/Local/Temp/golden';
const SRC = 'H:/Opencode/Workspace/1/erosclient-unified/src';

const FILES = [
  'extension/potato-game-bridge.js',
  'modules/Combat/InfAmmo.js',
  'modules/Combat/FastShot.js',
  'modules/Misc/UIDSpoof.js',
  'modules/Misc/CustomServer.js',
  'modules/Player/CreativeInv.js',
  'modules/Visual/LevelInfo.js',
  'modules/Visual/TargetHUD.js'
];

for (const rel of FILES) {
  const src = fs.readFileSync(path.join(GOLDEN, rel), 'utf8').replace(/\r\n/g, '\n');
  const target = path.join(SRC, rel);
  let body = src.trimEnd();

  // 桥接段的反作弊 WebSocker 替换与 ACF 的 proto.send 钩子冲突，
  // 统一由 ACF 负责；这里只保留桥接 API。
  if (rel === 'extension/potato-game-bridge.js') {
    body = body.replace(/\n\s*installAntiCheatSink\(\);/, '\n  // ACF 统一接管 WebSocket 检测面，桥接不再替换 WebSocket。');
  }

  const out = [
    ';window.__SXSEG=\'' + rel + '\';',
    '',
    'try{',
    body,
    '}catch(_e){try{window.__SX_FAIL.push(\'' + rel + '\')}catch(_){};__SX_ERRS.push(\'SEG@' + rel + ': \'+(_e&&_e.message));}',
    ';try{window.__SX_SEGS.push(\'' + rel + '\')}catch(_){}',
    ''
  ].join('\n');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, out, 'utf8');
  console.log('port', rel, out.length, 'bytes');
}
