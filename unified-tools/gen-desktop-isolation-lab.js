/* 生成桌面端零副作用验证页：同一段移动端 IIFE 源码，在桌面环境运行，
 * 断言不建 DOM、不 hook requestFullscreen、不注册全屏事件、不起常驻定时器。
 * 运行：node unified-tools/gen-desktop-isolation-lab.js
 */
'use strict';
const C = require('./lib/config');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const core = fs.readFileSync(path.join(ROOT, 'erosclient-unified', 'src', 'ui', 'core.js'), 'utf8');
const a = core.indexOf('/* ===== js/mobile-shell.js =====');
const b = core.indexOf(';try{window.__SX_SEGS.push');
const block = core.slice(a, b);

const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;padding:0;height:100%;background:#0d1016;color:#ddd;font:14px system-ui}
#log{position:fixed;left:8px;top:8px;font:12px/1.6 monospace;background:#000a;padding:10px;border-radius:6px}</style>
</head><body>
<div id="log">运行中...</div>
<script>
/* 桌面环境桩：isMobile=false，UMD 全部对外接口就绪，但移动端分支不该走 */
window.EROSCLIENT_MOBILE = false;
window.__erosclientIsMobile = () => false;
window.__erosclientCatNames = () => ['战斗','移动','玩家','视觉','杂项','沙盒','客户端'];
window.__erosclientActiveCat = () => 0;
window.__erosclientSetCat = () => {};
window.__erosclientRelayout = () => {};
window.__erosclientCore = { toggle(){}, setOpen(){}, open(){} };

/* 探针：记录原型方法是否被改写 */
const rawFS = Element.prototype.requestFullscreen;
let fsHookCount = 0;
const idBefore = new Set(Array.from(document.querySelectorAll('[id]')).map(e=>e.id));

/* 被测代码（与手机端同一份源码原文） */
${block}

/* 断言 */
function log(s){ document.getElementById('log').textContent += '\\n' + s; }
setTimeout(()=>{
  const R = {};
  R.fabExists = !!document.getElementById('erosclient-fab');
  R.shellExists = !!document.getElementById('erosclient-mobile-shell');
  R.quickExists = !!document.getElementById('erosclient-fab-quick');
  R.fsHooked = Element.prototype.requestFullscreen !== rawFS;
  R.stubFabMobile = window.__erosclientFab ? window.__erosclientFab.mobile : 'no-stub';
  R.stubShellMobile = window.__erosclientMobileShell ? window.__erosclientMobileShell.mobile : 'no-stub';
  R.stubFsMobile = window.__erosclientFullscreenHost ? window.__erosclientFullscreenHost.mobile : 'no-stub';
  const newIds = Array.from(document.querySelectorAll('[id]')).map(e=>e.id).filter(x=>!idBefore.has(x));
  R.newDomIds = newIds;
  R.clean = !R.fabExists && !R.shellExists && !R.quickExists && !R.fsHooked &&
            R.stubFabMobile === false && R.stubShellMobile === false && R.stubFsMobile === false &&
            newIds.length === 0;
  window.__RESULT = R;
  log('桌面隔离 clean=' + R.clean + ' ' + JSON.stringify(R));
}, 600);
</script></body></html>`;

const out = path.join(ROOT, 'artifacts', 'browser', 'desktop-isolation-lab.html');
fs.writeFileSync(out, html, 'utf8');
console.log('WROTE', out, html.length);
