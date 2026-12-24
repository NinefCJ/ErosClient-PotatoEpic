/* 生成手机悬浮球 + 全屏重挂载的真实浏览器测试页 */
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
<style>
  html,body{margin:0;padding:0;height:100%;background:#10131a;color:#ddd;font:14px system-ui}
  #stage{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:12px}
  #game{width:80vw;height:60vh;background:linear-gradient(135deg,#243,#326);border:2px solid #4a6;
        display:flex;align-items:center;justify-content:center;border-radius:10px;position:relative}
  #game h2{margin:0;font-size:20px}
  button{font:14px system-ui;padding:8px 16px;border-radius:8px;border:1px solid #68a;background:#258;color:#fff;cursor:pointer}
  .log{position:fixed;left:8px;top:8px;font:12px/1.5 monospace;background:#000a;padding:8px;border-radius:6px;max-width:46vw}
</style></head><body>
<div id="stage">
  <div id="game"><h2>游戏容器（点按钮进入全屏）</h2></div>
  <button id="fsbtn">requestFullscreen</button>
  <button id="fsxbtn">exitFullscreen</button>
  <div class="log" id="log">未开始</div>
</div>
<script>
/* ---- 最小环境桩：模拟客户端宿主节点与对外接口 ---- */
const core = document.createElement('div'); core.id='erosclient-root';
core.style.cssText='position:fixed;inset:0;z-index:2147482000;pointer-events:none';
const hud = document.createElement('canvas'); hud.id='hud'; hud.width=800; hud.height=600;
hud.style.cssText='position:absolute;left:0;top:0;pointer-events:none';
core.appendChild(hud); document.body.appendChild(core);

const shell = document.createElement('div'); shell.id='erosclient-mobile-shell';
shell.style.cssText='position:fixed;left:0;top:0;width:100%;height:46px;background:#123;z-index:2147483000';
shell.textContent='战斗 移动 玩家 视觉 杂项 沙盒 客户端'; document.body.appendChild(shell);

window.EROSCLIENT_MOBILE = true;
window.__erosclientIsMobile = () => true;
let toggleCount = 0;
window.__erosclientCore = { toggle(){ toggleCount++; window.__toggled = toggleCount; } };
window.__erosclientRelayout = () => {};
window.__erosclientCatNames = () => ['战斗','移动','玩家','视觉','杂项','沙盒','客户端'];
window.__erosclientMobileShell = { paint(){} };
window.__erosclientCatCN = (e)=>({Combat:'战斗',Movement:'移动',Player:'玩家',Visual:'视觉',Misc:'杂项',Sandbox:'沙盒',Client:'客户端'}[e]||e);
/* 模拟 gun/plus hud 宿主 */
const gh=document.createElement('div'); gh.id='erosclient-gun-hud'; document.body.appendChild(gh);
const ph=document.createElement('div'); ph.id='erosclient-plus-hud'; document.body.appendChild(ph);

/* ---- 被测代码（源码原文） ---- */
${block}

/* ---- 测试驱动 ---- */
function log(s){ document.getElementById('log').textContent += '\\n' + s; }
window.__RESULT = {};
setTimeout(()=>{
  const fab = document.getElementById('erosclient-fab');
  window.__RESULT.fabExists = !!fab;
  window.__RESULT.fabText = fab ? fab.textContent : null;
  window.__RESULT.fabMobile = fab ? getComputedStyle(fab).position : null;
  const r = fab ? fab.getBoundingClientRect() : null;
  window.__RESULT.fabInViewport = !!(r && r.width>0 && r.left>=0 && r.top>=0);
  /* 点击悬浮球应 toggle */
  if(fab){ fab.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,clientX:r.left+26,clientY:r.top+26}));
           window.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,clientX:r.left+26,clientY:r.top+26})); }
  window.__RESULT.toggleAfterClick = window.__toggled||0;
  /* 进入全屏：自动化环境无用户手势，真实 requestFullscreen 会被拒。
     这里用可写桩模拟 fullscreenElement + 派发 fullscreenchange，
     走的是与真实浏览器完全相同的 sync() 重挂载代码路径。 */
  const g = document.getElementById('game');
  let _fsEl = null;
  Object.defineProperty(document, 'fullscreenElement', { configurable:true, get(){ return _fsEl; } });
  window.__enterFs = ()=>{
    _fsEl = g;
    document.dispatchEvent(new Event('fullscreenchange'));
    setTimeout(()=>{
      const fs = document.fullscreenElement;
      const rootInFs = !!(fs && fs.contains(document.getElementById('erosclient-root')));
      const fabInFs = !!(fs && fs.contains(document.getElementById('erosclient-fab')));
      const shellInFs = !!(fs && fs.contains(document.getElementById('erosclient-mobile-shell')));
      const ghInFs = !!(fs && fs.contains(document.getElementById('erosclient-gun-hud')));
      const phInFs = !!(fs && fs.contains(document.getElementById('erosclient-plus-hud')));
      window.__RESULT.fullscreen = { rootInFs, fabInFs, shellInFs, ghInFs, phInFs, fsEl: fs?fs.id:null };
      log('全屏宿主: root='+rootInFs+' fab='+fabInFs+' shell='+shellInFs+' gun='+ghInFs+' plus='+phInFs);
      window.__fsTestsDone = true;
    }, 120);
  };
  window.__exitFs = ()=>{
    _fsEl = null;
    document.dispatchEvent(new Event('fullscreenchange'));
    setTimeout(()=>{
      const root = document.getElementById('erosclient-root');
      const fab = document.getElementById('erosclient-fab');
      window.__RESULT.restored = {
        root: root.parentNode===document.body,
        fab: fab.parentNode===document.body
      };
      log('退出后归位 body: root='+window.__RESULT.restored.root+' fab='+window.__RESULT.restored.fab);
      window.__RESULT.done = true;
    }, 120);
  };
  document.getElementById('fsbtn').onclick = window.__enterFs;
  document.getElementById('fsxbtn').onclick = window.__exitFs;
  log('悬浮球: exists='+window.__RESULT.fabExists+' text='+window.__RESULT.fabText+' clickToggle='+window.__RESULT.toggleAfterClick);
  window.__RESULT.ready = true;
}, 100);
</script></body></html>`;

const out = path.join(ROOT, 'artifacts', 'browser', 'mobile-fab-lab.html');
fs.writeFileSync(out, html, 'utf8');
console.log('WROTE', out, html.length);
