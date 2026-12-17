/* 生成 Rise 皮肤浏览器测试台：把真实 SkinRise.js 注入最小 canvas 环境，
 * 验证渲染无异常、主题/模式切换、中文显示与诊断出口。 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const skin = fs.readFileSync(path.join(ROOT, 'erosclient-unified', 'src', 'modules', 'Visual', 'SkinRise.js'), 'utf8');

const html = `<!doctype html><html><head><meta charset="utf-8"><title>Rise Skin Lab</title>
<style>body{margin:0;background:#0c0d12;color:#eee;font-family:system-ui}canvas{display:block}</style></head><body>
<canvas id="c" width="900" height="620"></canvas>
<pre id="log" style="position:absolute;right:8px;bottom:8px;font:11px monospace;color:#0f0;background:#000a;padding:6px"></pre>
<script>
window.__RESULT={errors:[]};
const cv=document.getElementById('c');
const ctx=cv.getContext('2d');
const W=900,H=620,K=1,CX=450,CY=310;
const S={mx:0,my:0,clicked:[false,false,false],inScale:1,anim:1};
const clamp=(v,a,b)=>v<a?a:(v>b?b:v);
const rgb=(c,a=1)=>'rgba('+Math.round(c[0])+','+Math.round(c[1])+','+Math.round(c[2])+','+clamp(a,0,1)+')';
const MODS=[
  {name:'ClickGui',desc:'The style of the ClickGui.',on:true,cat:'Visual',settings:[{n:'Style',t:'e',v:7,vals:['Modern','Fatality','Vesper','Samsara','Moon','Krs','Astolfo','Rise']}]},
  {name:'Aura',desc:'Automatically attacks nearby targets',on:true,cat:'Combat',settings:[{n:'Mode',t:'e',v:0,vals:['Single','Multi']},{n:'Range',t:'n',v:20,min:1,max:100,step:1},{n:'Auto Block',t:'b',v:1}]},
  {name:'AimBot',desc:'Aims at the closest target',on:false,cat:'Combat',settings:[{n:'Smooth',t:'n',v:4,min:1,max:20,step:0.1},{n:'FOV',t:'n',v:30,min:1,max:180,step:1}]},
  {name:'ESP',desc:'Highlights entities through walls',on:true,cat:'Visual',settings:[{n:'Box',t:'b',v:1}]},
  {name:'Speed',desc:'Increases movement speed',on:false,cat:'Movement',settings:[{n:'Multiplier',t:'n',v:2,min:1,max:10,step:0.1}]},
  {name:' creativity ',desc:'Test module',on:false,cat:'Misc',settings:[]}
];
const CATS=['Combat','Movement','Player','Visual','Misc','Sandbox','Client'];
const BY_CAT=CATS.map((c,i)=>MODS.filter(m=>m.cat===c));
function modName(m){const CN={Aura:'光环',AimBot:'自动瞄准',ESP:'透视',Speed:'速度'};return CN[m.name]||m.name;}
function getMod(n){return MODS.find(m=>m.name===n)||null;}
function setModuleOn(m,v){m.on=!!v;}
function uiSetOpen(){}
const EROSCLIENT_MOBILE=false;
window.__SX_FAIL=[];
const __SX_ERRS=[];
try{
${skin}
}catch(e){window.__RESULT.errors.push('inject:'+e.message);}
function log(s){document.getElementById('log').textContent+=s+'\\n';}
window.__RESULT.skinLoaded = typeof drawRiseClickGui==='function';
try{
  // 先画一帧让诊断出口注入，再切到“战斗”分类展示模块行/开关/设置
  drawRiseClickGui(1,0.016);
  if(window.__erosclientRise&&typeof window.__erosclientRise.setCat==='function')window.__erosclientRise.setCat(1);
  if(window.__erosclientRise&&typeof window.__erosclientRise.expand==='function')window.__erosclientRise.expand('Aura',true);
  if(window.__erosclientRise&&typeof window.__erosclientRise.setCat==='function')window.__erosclientRise.setCat(8);
  for(let i=0;i<6;i++){
    S.mx=250+i*30;S.my=200;
    drawRiseClickGui(1,0.016);
  }
  window.__RESULT.drew=true;
}catch(e){window.__RESULT.errors.push('draw:'+e.message);window.__RESULT.drawStack=e.stack;}
window.__RESULT.rep = window.__erosclientRise ? window.__erosclientRise.report() : null;
window.__RESULT.themeCount = window.__erosclientRise ? window.__erosclientRise.themes.length : 0;
window.__RESULT.modeCount = window.__erosclientRise ? window.__erosclientRise.modes.length : 0;
// 切主题与模式后重画
try{
  window.__erosclientRise.setTheme(5);
  window.__erosclientRise.setMode(2);
  drawRiseClickGui(1,0.016);
  window.__RESULT.afterSwitch=window.__erosclientRise.report();
}catch(e){window.__RESULT.errors.push('switch:'+e.message);}
log('loaded='+window.__RESULT.skinLoaded+' drew='+window.__RESULT.drew+' themes='+window.__RESULT.themeCount+' modes='+window.__RESULT.modeCount);
log('errors='+JSON.stringify(window.__RESULT.errors));
</script></body></html>`;

const out = path.join(ROOT, 'artifacts', 'browser', 'rise-skin-lab.html');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html, 'utf8');
console.log('written', out, html.length);
