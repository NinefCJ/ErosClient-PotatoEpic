/* 生成"移动端友好"真实浏览器测试台：
 * 直接加载构建产物 ErosClient-v1.0.2-Mobile.user.js 的引导层 + 检测结果，
 * 用真实 Edge/WebView 内核验证 viewport / 平台检测 / 悬浮球 / 全屏重挂载 / 触摸事件。
 * 运行：node unified-tools/gen-mobile-friendly-lab.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'erosclient-unified', 'src');
const OUT = path.join(ROOT, 'erosclient-1.0.2');

const boot = fs.readFileSync(path.join(SRC, '_mobile-bootstrap.js'), 'utf8');
const core = fs.readFileSync(path.join(SRC, 'ui', 'core.js'), 'utf8');
/* 抽三段被测源码：检测块 + 外壳三段 */
const detect = core.slice(
  core.indexOf('const EROSCLIENT_MOBILE = (() => {'),
  core.indexOf('/* 手机默认压一档画质')
);
const shell = core.slice(
  core.indexOf('/* ===== js/mobile-shell.js ====='),
  core.indexOf(';try{window.__SX_SEGS.push')
);

const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<title>ErosClient 移动端友好测试台</title>
<style>
  html,body{margin:0;padding:0;height:100%;background:#0d1016;color:#dce3f0;font:14px system-ui}
  #game{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:14px;
        background:radial-gradient(circle at 50% 30%,#2a3a5a,#11151f)}
  #game h1{margin:0;font-size:22px;color:#8fb4ff}
  .btn{font:14px system-ui;padding:10px 18px;border-radius:8px;border:1px solid #5a7cff;background:#28407a;color:#fff;cursor:pointer}
  #report{position:fixed;left:8px;top:8px;right:8px;z-index:2147483500;background:#06090fe8;border:1px solid #345;
          border-radius:8px;padding:10px 12px;font:12px/1.5 ui-monospace,monospace;max-height:52vh;overflow:auto;white-space:pre-wrap}
  .ok{color:#6f6} .no{color:#f77}
</style></head><body>
<div id="game">
  <h1>PotatoEpic 画面（模拟）</h1>
  <button class="btn" id="fsbtn">进入全屏</button>
  <button class="btn" id="fsxbtn">退出全屏</button>
</div>
<div id="report">初始化中…</div>
<script>
/* ===== 宿主桩：客户端节点 + 对外接口 ===== */
const root=document.createElement('div'); root.id='erosclient-root';
root.style.cssText='position:fixed;inset:0;pointer-events:none'; document.body.appendChild(root);
const hud=document.createElement('canvas'); hud.id='hud'; hud.width=800; hud.height=600; root.appendChild(hud);
/* shell 由被测的 mobile-shell.js 自己创建，这里不能预置同名空节点
   （否则 build() 走"已存在"分支复用空节点 → 页签永远为 0）。
   gun/plus HUD 只是全屏 reparent 的宿主桩，预置无妨。 */
['erosclient-gun-hud','erosclient-plus-hud'].forEach(id=>{
  const d=document.createElement('div'); d.id=id; document.body.appendChild(d);
});
window.__erosclientCore={toggle(){window.__toggle=(window.__toggle||0)+1},setOpen(v){
  document.documentElement.toggleAttribute('data-erosclient-open',!!v)}};
window.__erosclientRelayout=()=>{};
window.__erosclientCatNames=()=>['战斗','移动','玩家','视觉','杂项','沙盒','客户端'];
window.__erosclientSetCat=(i)=>{window.__cat=i};
window.__erosclientActiveCat=()=>window.__cat||0;
let _fs=null;

/* ===== 被测1：移动端引导层（源码原文） ===== */
${boot}

/* ===== 被测2：移动端检测（源码原文） ===== */
${detect}
window.EROSCLIENT_MOBILE = EROSCLIENT_MOBILE;
window.__erosclientIsMobile = () => EROSCLIENT_MOBILE;
window.__erosclientDetectMobile = () => ({ mobile: EROSCLIENT_MOBILE, ua: navigator.userAgent,
  maxTouchPoints: navigator.maxTouchPoints||0, forced: window.__erosclientMobileForced||null });

/* ===== 被测3：外壳三段（源码原文） ===== */
${shell}

/* ===== 测试驱动 ===== */
function line(label, cond, extra){ return (cond?'<span class="ok">PASS</span>':'<span class="no">FAIL</span>')+' '+label+(extra?' :: '+extra:''); }
setTimeout(()=>{
  const out=[];
  let np=0, nf=0;
  function add(label, cond, extra){
    if(cond) np++; else nf++;
    out.push(line(label, cond, extra));
  }
  const meta=document.querySelector('meta[name=viewport]');
  add('viewport meta 存在', !!meta, meta?meta.getAttribute('content'):'无');
  add('viewport-fit=cover', meta && /viewport-fit=cover/.test(meta.getAttribute('content')||''));
  add('html[data-erosmobile] 标记', document.documentElement.getAttribute('data-erosmobile')==='1');
  add('触摸 CSS 注入', !!document.getElementById('erosclient-mobile-touchcss'));
  const det=window.__erosclientDetectMobile?window.__erosclientDetectMobile():{};
  add('移动检测生效', typeof det.mobile==='boolean' && det.mobile===true, JSON.stringify(det));

  const fab=document.getElementById('erosclient-fab');
  add('悬浮球存在', !!fab, fab?('text='+fab.textContent):'无');
  add('悬浮球文本 E', fab && fab.textContent.trim()==='E');
  const r=fab?fab.getBoundingClientRect():null;
  add('悬浮球在视口内', !!(r&&r.width>0&&r.left>=0&&r.top>=0));
  if(fab){
    fab.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,clientX:r.left+26,clientY:r.top+26}));
    window.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,clientX:r.left+26,clientY:r.top+26}));
  }
  add('点击悬浮球开关面板', (window.__toggle||0)===1, 'toggle='+(window.__toggle||0));
  /* shell 用 50ms 短轮询 build，稍等再断言，避免时序假阴性 */
  setTimeout(()=>{
    const shellEl=document.getElementById('erosclient-mobile-shell');
    add('页签条存在', !!shellEl);
    const tabs=shellEl?shellEl.querySelectorAll('button'):[];
    add('页签数量=6', tabs.length===6, 'n='+tabs.length);
    // Via 合成触摸：只发 touchend、不发 click，页签必须仍能切换
    if(tabs[2]){
      window.__cat=-1;
      tabs[2].dispatchEvent(new TouchEvent('touchend',{bubbles:true,cancelable:true}));
      add('页签纯touch可切换(Via)', window.__cat===2, 'cat='+window.__cat);
    } else add('页签纯touch可切换(Via)', false, 'no tab');
    // 触摸目标尺寸：页签 >=40px
    add('页签触摸目标>=40px', !!(tabs[0]&&parseFloat(tabs[0].style.height)>=40),
        tabs[0]?tabs[0].style.height:'n/a');
    finalize();
  }, 500);
  function finalize(){
    window.__PASSED=np; window.__FAILED=nf;
    render(); window.__READY=true;
  }

  /* 全屏：用可写桩模拟 fullscreenElement，走与真实浏览器相同的 sync() 路径 */
  Object.defineProperty(document,'fullscreenElement',{configurable:true,get(){return _fs;}});
  const game=document.getElementById('game');
  window.__enterFs=()=>{ _fs=game; document.dispatchEvent(new Event('fullscreenchange'));
    setTimeout(()=>{
      const ids=['erosclient-root','erosclient-fab','erosclient-mobile-shell','erosclient-gun-hud','erosclient-plus-hud'];
      const all=ids.every(id=>{const e=document.getElementById(id);return e&&game.contains(e)});
      add('全屏重挂载 5/5', all);
      finalize();
    },100);
  };
  window.__exitFs=()=>{ _fs=null; document.dispatchEvent(new Event('fullscreenchange'));
    setTimeout(()=>{
      const back=document.getElementById('erosclient-root').parentNode===document.body;
      add('退出全屏归位 body', back); finalize();
    },100);
  };
  document.getElementById('fsbtn').onclick=window.__enterFs;
  document.getElementById('fsxbtn').onclick=window.__exitFs;

  function render(){ document.getElementById('report').innerHTML=out.join('\\n')+'\\n\\nPASS='+np+' FAIL='+nf; }
},120);
</script></body></html>`;

const outPath = path.join(ROOT, 'artifacts', 'browser', 'mobile-friendly-lab.html');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, html, 'utf8');
console.log('WROTE', outPath, html.length);
