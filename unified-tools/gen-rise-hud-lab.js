/* 生成 Rise Interface HUD 浏览器测试台：注入真实 RiseHud.js，
 * 验证四模式渲染无异常、frost 层、NameTags 投影与诊断出口。 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const mod = fs.readFileSync(path.join(ROOT, 'erosclient-unified', 'src', 'modules', 'Visual', 'RiseHud.js'), 'utf8');

const html = `<!doctype html><html><head><meta charset="utf-8"><title>Rise HUD Lab</title>
<style>body{margin:0;background:#223;color:#eee;font-family:system-ui}canvas{display:block}</style></head><body>
<canvas id="c" width="900" height="620"></canvas>
<pre id="log" style="position:absolute;left:8px;bottom:8px;font:11px monospace;color:#0f0;background:#000a;padding:6px"></pre>
<script>
window.__RESULT={errors:[]};
const cv=document.getElementById('c');
const ctx=cv.getContext('2d');
const W=900,H=620,K=1,CX=450,CY=310,NOW_MS=1000;
const S={mx:0,my:0,clicked:[false,false,false],inScale:1,anim:1,open:false};
const clamp=(v,a,b)=>v<a?a:(v>b?b:v);
const lerp=(a,b,t)=>a+(b-a)*t;
const rgb=(c,a=1)=>'rgba('+Math.round(c[0])+','+Math.round(c[1])+','+Math.round(c[2])+','+clamp(a,0,1)+')';
const lerpC=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
const CORNER_TOP=1,CORNER_BOTTOM=2;
function rrPath(x,y,w,h,r,flags){r=Math.min(r,w/2,h/2);ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();}
function fillRR(x,y,w,h,r,c,a,flags){ctx.globalAlpha=a;rrPath(x,y,w,h,r||0,flags||0);ctx.fillStyle=rgb(c,1);ctx.fill();ctx.globalAlpha=1;}
function setFont(px,bold){ctx.font=(bold?'700 ':'400 ')+px+'px "Segoe UI",sans-serif';ctx.textBaseline='top';}
function tw(str,px,bold){ctx.font=(bold?'700 ':'400 ')+px+'px "Segoe UI",sans-serif';return ctx.measureText(String(str)).width;}
const HUD_ELEMENTS={};
function hudElement(n,x,y,w,h){return HUD_ELEMENTS[n]={x,y,w,h};}
function hudSetSize(n,w,h){if(HUD_ELEMENTS[n]){HUD_ELEMENTS[n].w=w;HUD_ELEMENTS[n].h=h;}}
const THEMES=[[255,99,202],[120,180,255],[255,200,80]];
function ErosClientThemeColor(){return THEMES[Math.floor(Date.now()/900)%3];}
window.ErosClientThemeColor=ErosClientThemeColor;
const MODS=[
  {name:'Aura',desc:'光环',on:true,cat:'Combat',key:'KeyR',settings:[{n:'Visible',t:'b',v:1},{n:'Mode',t:'e',v:0,vals:['Single','Multi']}]},
  {name:'AimBot',desc:'自动瞄准',on:true,cat:'Combat',key:0,settings:[{n:'Visible',t:'b',v:1},{n:'Smooth',t:'n',v:4}]},
  {name:'ESP',desc:'透视',on:true,cat:'Visual',key:0,settings:[{n:'Visible',t:'b',v:1}]},
  {name:'Speed',desc:'速度',on:true,cat:'Movement',key:0,settings:[{n:'Visible',t:'b',v:1},{n:'Mode',t:'e',v:0,vals:['Normal']}]},
  {name:'Flight',desc:'飞行',on:true,cat:'Movement',key:0,settings:[{n:'Visible',t:'b',v:1}]}
];
function register(def){MODS.push(def);}
function getMod(n){return MODS.find(m=>m.name===n)||null;}
function modVisible(m){if(!m||!m.settings||!m.settings[0])return true;if(m.settings[0].n==='Visible')return !!m.settings[0].v;return true;}
function modName(m){const CN={Aura:'光环',AimBot:'自动瞄准',ESP:'透视',Speed:'速度',Flight:'飞行'};return CN[m.name]||m.name;}
function setModuleOn(m,v){m.on=!!v;}
window.__SX_FAIL=[];
const __SX_ERRS=[];
const __SX_SEGS=[];
try{
${mod}
}catch(e){window.__RESULT.errors.push('inject:'+e.message);window.__RESULT.stack=e.stack;}
function log(s){document.getElementById('log').textContent+=s+'\\n';}
window.__RESULT.injectOK=MODS.length>=2;
// 开启模块
try{
  const ri=getMod('Rise Interface'); if(ri)ri.on=true;
  const nt=getMod('Rise NameTags'); if(nt)nt.on=true;
}catch(e){window.__RESULT.errors.push('enable:'+e.message);}
// 模拟 LevelInfo + NameTags 消息
try{
  window.dispatchEvent(new MessageEvent('message',{data:{channel:'erosclient-levelinfo',type:'state',x:12,y:64,z:-30,ping:42,bps:8.5,seed:'123456',playing:true},origin:'https://www.bilibilitoy.com'}));
  const list=[];
  for(let i=0;i<3;i++)list.push({name:'玩家'+i,hp:15+i*2,mate:i===1,boost:i===0,x:300+i*90,y:150,w:40,h:90});
  window.dispatchEvent(new MessageEvent('message',{data:{channel:'erosclient-nametags',type:'state',list:list,w:900,h:620},origin:'https://www.bilibilitoy.com'}));
}catch(e){window.__RESULT.errors.push('msg:'+e.message);}
// 四模式逐一绘制
window.__RESULT.modeShots={};
try{
  const ri=getMod('Rise Interface');
  const modeS=ri.settings.find(s=>s.n==='Mode');
  const vmap={Modern:0,Wurst:1,Classic:2,Creida:3};
  const modes=['Creida','Classic','Wurst','Modern'];
  for(const name of modes){
    modeS.v=vmap[name];
    ctx.clearRect(0,0,W,H);
    if(window.__erosclientRiseHud)window.__erosclientRiseHud.clearFrost();
    if(window.__erosclientRiseHud)window.__erosclientRiseHud.settle();
    ri.onRender(1/60);
    window.__RESULT.modeShots[name]=true;
  }
  // 最终停在 Modern (v=0)
  modeS.v=0;
  ctx.clearRect(0,0,W,H);
  if(window.__erosclientRiseHud)window.__erosclientRiseHud.clearFrost();
  if(window.__erosclientRiseHud)window.__erosclientRiseHud.settle();
  ri.onRender(1/60);
  window.__RESULT.drewAll=true;
}catch(e){window.__RESULT.errors.push('draw:'+e.message);window.__RESULT.drawStack=e.stack;}
window.__RESULT.report=window.__erosclientRiseHud?window.__erosclientRiseHud.report():null;
log('injectOK='+window.__RESULT.injectOK+' drewAll='+window.__RESULT.drewAll+' modes='+Object.keys(window.__RESULT.modeShots).join(','));
log('report='+JSON.stringify(window.__RESULT.report));
log('errors='+JSON.stringify(window.__RESULT.errors));
document.title='DONE errors='+window.__RESULT.errors.length;
</script></body></html>`;

const out = path.join(ROOT, 'artifacts', 'browser', 'rise-hud-lab.html');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html, 'utf8');
console.log('written', out, html.length);
