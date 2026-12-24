/* 复现：Via 合成触摸下 click 不派发，页签/快捷菜单按钮是否失效 */
'use strict';
const C = require('./lib/config');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'erosclient-unified', 'src');
const core = fs.readFileSync(path.join(SRC, 'ui', 'core.js'), 'utf8');
const shell = core.slice(
  core.indexOf('/* ===== js/mobile-shell.js ====='),
  core.indexOf(';try{window.__SX_SEGS.push')
);

const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>touch-click repro</title></head><body>
<div id="report">init</div>
<script>
const root=document.createElement('div');root.id='erosclient-root';
root.style.cssText='position:fixed;inset:0;pointer-events:none';document.body.appendChild(root);
window.__erosclientCore={toggle(){window.__toggle=(window.__toggle||0)+1},setOpen(v){document.documentElement.toggleAttribute('data-erosclient-open',!!v)}};
window.__erosclientRelayout=()=>{};
window.__erosclientCatNames=()=>['战斗','移动','玩家','视觉','杂项','沙盒'];
window.__erosclientSetCat=(i)=>{window.__cat=i};
window.__erosclientActiveCat=()=>window.__cat||0;
window.EROSCLIENT_MOBILE=true;window.__erosclientIsMobile=()=>true;
// 只需要外壳段（页签+FAB），不跑引导层
${shell}
window.__RESULT={};
setTimeout(()=>{
  const R={};
  // 打开面板，让页签可见
  document.documentElement.setAttribute('data-erosclient-open','1');
  window.__erosclientMobileShell.paint();
  // ---- 1) 页签：只发 touchend（Via 合成触摸，无 click）----
  const tabs=document.querySelectorAll('#erosclient-mobile-shell button');
  R.tabCount=tabs.length;
  window.__cat=-1;
  if(tabs[2]){
    tabs[2].dispatchEvent(new TouchEvent('touchend',{bubbles:true,cancelable:true}));
  }
  R.tabTouchOnly=window.__cat; // 期望=2，若仍 -1 则失效
  // 再用 click 做对照
  window.__cat=-1;
  if(tabs[3]) tabs[3].dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));
  R.tabClickOnly=window.__cat; // 对照应=3
  // ---- 2) 快捷菜单按钮：长按 FAB 弹出，再只发 touchend ----
  const fab=document.getElementById('erosclient-fab');
  R.hasFab=!!fab;
  // 触发 showQuick：直接模拟长按——start 后等 >480ms
  if(fab){
    const r=fab.getBoundingClientRect();
    fab.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,cancelable:true,
      touches:[new Touch({identifier:1,target:fab,clientX:25,clientY:25})]}));
  }
  setTimeout(()=>{
    const q=document.getElementById('erosclient-fab-quick');
    R.quickExists=!!q;
    R.quickDisplay=q?q.style.display:'none';
    const qbtns=q?q.querySelectorAll('button'):[];
    R.quickBtnCount=qbtns.length;
    window.__toggle=0; window.__cat=-1;
    if(qbtns[0]) qbtns[0].dispatchEvent(new TouchEvent('touchend',{bubbles:true,cancelable:true}));
    R.quickTouchOnly_toggle=window.__toggle; // '面板'按钮应触发 toggle=1
    window.__RESULT=R;
    document.getElementById('report').textContent=JSON.stringify(R,null,2);
  },560);
},400);
</script></body></html>`;
const out = path.join(ROOT, 'artifacts', 'browser', 'touch-click-repro.html');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html, 'utf8');
console.log('WROTE', out, html.length);
