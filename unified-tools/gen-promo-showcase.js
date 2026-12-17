/* 生成 ErosClient 宣传片展示页 / 实测录屏台
 * ---------------------------------------------------------------------------
 * GUI 部分直接注入真实 SkinRise.js（与构建产物同源），不是重画或 AI 生成；
 * 背景（方块游戏场景）与 HUD 装饰为宣传片用的模拟画面，用于呈现"游戏内"氛围。
 * 提供 window.__promo 控制接口，供 agent-browser 录屏时逐步驱动。
 * 运行：node unified-tools/gen-promo-showcase.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'artifacts', 'promo');
const skin = fs.readFileSync(path.join(ROOT, 'erosclient-unified', 'src', 'modules', 'Visual', 'SkinRise.js'), 'utf8');

const html = `<!doctype html><html><head><meta charset="utf-8">
<title>ErosClient · Promo Showcase</title>
<style>
  html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#05070c}
  #c{display:block;width:100vw;height:100vh}
</style></head><body>
<canvas id="c" width="1600" height="900"></canvas>
<script>
/* ============ 真实皮肤所需的宿主环境（与 gen-rise-lab.js 同源，扩展模块集） ============ */
const cv=document.getElementById('c');
const ctx=cv.getContext('2d');
const W=1600,H=900,K=1,CX=800,CY=450;
const S={mx:800,my:450,clicked:[false,false,false],down:[false,false,false],inScale:1,anim:1};
const clamp=(v,a,b)=>v<a?a:(v>b?b:v);
const rgb=(c,a=1)=>'rgba('+Math.round(c[0])+','+Math.round(c[1])+','+Math.round(c[2])+','+clamp(a,0,1)+')';
const MODS=[
  {name:'Aura',desc:'Automatically attacks nearby targets',on:true,cat:'Combat',settings:[{n:'Mode',t:'e',v:0,vals:['Single','Multi']},{n:'Range',t:'n',v:20,min:1,max:100,step:1},{n:'Auto Block',t:'b',v:1}]},
  {name:'AimBot',desc:'Aims at the closest target',on:false,cat:'Combat',settings:[{n:'Smooth',t:'n',v:4,min:1,max:20,step:0.1},{n:'FOV',t:'n',v:30,min:1,max:180,step:1}]},
  {name:'KillAura',desc:'Attacks without aiming',on:true,cat:'Combat',settings:[{n:'Range',t:'n',v:6,min:1,max:12,step:0.5}]},
  {name:'Velocity',desc:'Reduces knockback taken',on:false,cat:'Combat',settings:[{n:'Horizontal',t:'n',v:0,min:0,max:100,step:1}]},
  {name:'Speed',desc:'Increases movement speed',on:true,cat:'Movement',settings:[{n:'Multiplier',t:'n',v:2,min:1,max:10,step:0.1},{n:'Mode',t:'e',v:0,vals:['Vanilla','Strafe']}]},
  {name:'Flight',desc:'Allows free movement in air',on:false,cat:'Movement',settings:[{n:'Speed',t:'n',v:2,min:0.1,max:10,step:0.1}]},
  {name:'NoFall',desc:'Prevents fall damage',on:true,cat:'Movement',settings:[]},
  {name:'ESP',desc:'Highlights entities through walls',on:true,cat:'Visual',settings:[{n:'Box',t:'b',v:1},{n:'NameTags',t:'b',v:1},{n:'Health',t:'b',v:0}]},
  {name:'ClickGui',desc:'The style of the ClickGui.',on:true,cat:'Visual',settings:[{n:'Style',t:'e',v:7,vals:['Modern','Fatality','Vesper','Samsara','Moon','Krs','Astolfo','Rise']}]},
  {name:'NameTags',desc:'3D projected name tags',on:true,cat:'Visual',settings:[{n:'Scale',t:'n',v:1,min:0.5,max:3,step:0.1}]},
  {name:'Fullbright',desc:'Brightens the world',on:false,cat:'Visual',settings:[]},
  {name:'AutoLogin',desc:'Restores the saved session',on:true,cat:'Player',settings:[{n:'Mode',t:'e',v:0,vals:['Cookie','Token']}]},
  {name:'NoClip',desc:'Passes through blocks',on:false,cat:'Player',settings:[]},
  {name:'ToggleSounds',desc:'Plays a sound on toggle',on:true,cat:'Misc',settings:[]},
  {name:'UnLock',desc:'Unlocks extra options',on:false,cat:'Misc',settings:[]},
  {name:'UnGrab',desc:'Releases pointer capture',on:false,cat:'Misc',settings:[]},
  {name:'Sandbox',desc:'Sandbox utilities',on:false,cat:'Sandbox',settings:[]}
];
const CATS=['Combat','Movement','Player','Visual','Misc','Sandbox','Client'];
const BY_CAT=CATS.map(c=>MODS.filter(m=>m.cat===c));
const CN={'Aura':'光环','AimBot':'自动瞄准','KillAura':'静默光环','Velocity':'防击退','Speed':'速度','Flight':'飞行',
  'NoFall':'防摔落','ESP':'透视','ClickGui':'点击界面','NameTags':'名牌','Fullbright':'夜视','AutoLogin':'自动登录',
  'NoClip':'穿墙','ToggleSounds':'开关音效','UnLock':'解锁','UnGrab':'释放指针','Sandbox':'沙盒'};
function modName(m){return CN[m.name]||m.name;}
function getMod(n){return MODS.find(m=>m.name===n)||null;}
function setModuleOn(m,v){m.on=!!v;}
function uiSetOpen(){}
const EROSCLIENT_MOBILE=false;
window.__erosclientCatCN=(c)=>({Combat:'战斗',Movement:'移动',Player:'玩家',Visual:'视觉',Misc:'杂项',Sandbox:'沙盒',Client:'客户端'}[c]||c);
window.__erosclientFPS=60;
window.__SX_FAIL=[];
function _solLong(){return false;}

/* ============ 注入真实 SkinRise.js ============ */
try{
${skin}
}catch(e){window.__PROMO_ERR='inject:'+e.message;}

/* ============ 宣传片：模拟游戏画面（方块世界） ============ */
const ACC=[110,180,255];
let scene={t:0, theme:0};
function drawGameScene(t){
  // 天空：暮色蓝紫 -> 地平线暖光
  const sky=ctx.createLinearGradient(0,0,0,H);
  sky.addColorStop(0,'#080d1c'); sky.addColorStop(.42,'#172a49');
  sky.addColorStop(.62,'#3b4d72'); sky.addColorStop(.72,'#6d6a86'); sky.addColorStop(1,'#101827');
  ctx.fillStyle=sky; ctx.fillRect(0,0,W,H);
  // 光晕
  const gl=ctx.createRadialGradient(800,600,20,800,600,620);
  gl.addColorStop(0,'rgba(255,190,140,.30)'); gl.addColorStop(.4,'rgba(140,160,255,.10)'); gl.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=gl; ctx.fillRect(0,0,W,H);
  // 远景方块山（两层视差）
  function ridge(baseY,amp,step,color,off){
    ctx.fillStyle=color;
    for(let x=-40;x<W+40;x+=step){
      const n=Math.abs(Math.sin((x+off)*0.0061)+Math.cos((x+off)*0.0027)*0.7);
      const h=amp*(0.35+n*0.65);
      ctx.fillRect(x,baseY-h,step+1,h+200);
    }
  }
  ridge(560,150,46,'#1a2742',t*2.2);
  ridge(610,110,38,'#22314f',t*4.1);
  // 地面透视网格
  const hy=620;
  const gr=ctx.createLinearGradient(0,hy,0,H);
  gr.addColorStop(0,'rgba(18,28,46,.85)'); gr.addColorStop(1,'rgba(6,10,18,.98)');
  ctx.fillStyle=gr; ctx.fillRect(0,hy,W,H-hy);
  ctx.strokeStyle='rgba(120,180,255,.10)'; ctx.lineWidth=1;
  for(let i=-14;i<=14;i++){
    ctx.beginPath(); ctx.moveTo(800+i*26,hy); ctx.lineTo(800+i*190,H); ctx.stroke();
  }
  for(let j=1;j<=9;j++){
    const y=hy+(H-hy)*(j/9)*(j/9);
    ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(W,y); ctx.stroke();
  }
  // 场景中的方块实体 + ESP 线框（体现透视模块）
  const ents=[[330,520,66],[1230,470,78],[520,660,54],[1080,680,58]];
  for(let i=0;i<ents.length;i++){
    const [ex,ey,sz]=ents[i];
    const bob=Math.sin(t*0.0016+i*1.7)*6;
    const y=ey+bob;
    ctx.fillStyle='rgba(30,44,70,.95)'; ctx.fillRect(ex-sz/2,y-sz,sz,sz);
    ctx.fillStyle='rgba(52,74,112,.9)'; ctx.fillRect(ex-sz/2,y-sz,sz,7);
    ctx.fillStyle='rgba(20,30,50,.9)'; ctx.fillRect(ex-sz/2,y-sz,7,sz);
    // ESP 方框
    ctx.strokeStyle='rgba('+ACC.join(',')+',.62)'; ctx.lineWidth=1.6;
    ctx.strokeRect(ex-sz/2-5,y-sz-5,sz+10,sz+10);
    // 名牌
    ctx.fillStyle='rgba('+ACC.join(',')+',.9)';
    ctx.font='600 12px system-ui'; ctx.textAlign='center';
    ctx.fillText('实体 '+(i+1),ex,y-sz-14);
  }
  // 飘动光粒
  for(let i=0;i<46;i++){
    const px=(i*137.5+t*0.012*(1+i%3))%(W+80)-40;
    const py=(i*89.3+Math.sin(t*0.0009+i)*26)%620;
    const a=.12+.28*Math.abs(Math.sin(t*0.0013+i*1.3));
    ctx.fillStyle='rgba(180,215,255,'+a+')';
    ctx.fillRect(px,py,2,2);
  }
  // 准星
  ctx.strokeStyle='rgba(230,240,255,.55)'; ctx.lineWidth=1.4;
  ctx.beginPath();ctx.moveTo(792,450);ctx.lineTo(808,450);ctx.moveTo(800,442);ctx.lineTo(800,458);ctx.stroke();
  // 暗角
  const vg=ctx.createRadialGradient(800,450,300,800,450,1000);
  vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(0,0,0,.62)');
  ctx.fillStyle=vg;ctx.fillRect(0,0,W,H);
}

/* ============ 宣传片：HUD 装饰（品牌 + 中文 ArrayList） ============ */
let hud={brand:true, list:true, caption:'', captionOn:false, poster:false, accent:[110,180,255]};
function drawOverlay(t){
  const A=hud.accent;
  if(hud.brand){
    ctx.textAlign='left';
    ctx.fillStyle='rgba(255,255,255,.96)';
    ctx.font='700 40px "Product Sans",system-ui,sans-serif';
    ctx.fillText('Eros',48,74);
    ctx.fillStyle='rgba('+A.join(',')+',.95)';
    ctx.fillRect(48,88,54,3);
    ctx.fillStyle='rgba(190,210,240,.62)';
    ctx.font='500 13px system-ui';
    ctx.fillText('CLIENT  ·  v1.0.0  ·  Rise',48,112);
  }
  if(hud.list){
    const on=MODS.filter(m=>m.on&&m.name!=='ClickGui');
    ctx.textAlign='right';
    let y=70;
    for(let i=0;i<Math.min(on.length,9);i++){
      const m=on[i];
      ctx.font='600 15px system-ui';
      const txt=modName(m);
      const w=ctx.measureText(txt).width;
      ctx.fillStyle='rgba(8,12,20,.55)';
      ctx.fillRect(W-32-w-16,y-17,w+16,23);
      ctx.fillStyle='rgba('+A.join(',')+',.9)';
      ctx.fillRect(W-28,y-17,3,23);
      ctx.fillStyle='rgba(235,243,255,.95)';
      ctx.fillText(txt,W-36,y);
      y+=25;
    }
  }
  // 左下角模拟状态（标题卡模式下隐去，保持封面干净）
  if(!hud.poster){
    ctx.textAlign='left';
    ctx.fillStyle='rgba(200,220,245,.45)';
    ctx.font='500 12px ui-monospace,monospace';
    ctx.fillText('60 fps   ·   potatoepic   ·   ErosClient',48,H-38);
  }
}
/* 字幕必须在 GUI 之后绘制（最上层），否则会被面板盖住 */
function drawCaption(){
  if(!hud.captionOn||!hud.caption) return;
  const A=hud.accent;
  ctx.textAlign='center';
  const c=hud.caption;
  ctx.font='600 24px system-ui';
  const w=ctx.measureText(c).width;
  ctx.fillStyle='rgba(6,10,18,.88)';
  ctx.fillRect(800-w/2-28,H-96,w+56,50);
  ctx.fillStyle='rgba('+A.join(',')+',.95)';
  ctx.fillRect(800-w/2-28,H-96,4,50);
  ctx.fillStyle='rgba(240,246,255,.97)';
  ctx.fillText(c,800,H-62);
}
/* 标题卡（片头/封面）：大品牌字 + 特性行，GUI 与 ArrayList 隐去 */
function drawPoster(){
  if(!hud.poster) return;
  const A=hud.accent;
  ctx.fillStyle='rgba(4,7,14,.46)'; ctx.fillRect(0,0,W,H);
  ctx.textAlign='center';
  ctx.fillStyle='rgba(255,255,255,.98)';
  ctx.font='800 132px "Product Sans",system-ui,sans-serif';
  ctx.fillText('Eros',800,420);
  ctx.fillStyle='rgba('+A.join(',')+',.95)';
  ctx.fillRect(710,446,180,5);
  ctx.fillStyle='rgba(220,232,250,.86)';
  ctx.font='600 28px system-ui';
  ctx.fillText('PotatoEpic  ·  客户端 v1.0.0',800,506);
  ctx.fillStyle='rgba(180,205,240,.60)';
  ctx.font='500 18px system-ui';
  ctx.fillText('8 套 ClickGui   ·   39 套主题   ·   全中文   ·   移动端支持   ·   零降级优化',800,556);
}

/* ============ 帧循环 ============ */
let guiAlpha=1, guiVisible=true, running=true;
function frame(now){
  scene.t=now;
  ctx.setTransform(1,0,0,1,0,0);
  ctx.clearRect(0,0,W,H);
  drawGameScene(now);
  drawOverlay(now);
  if(guiVisible){
    try{ drawRiseClickGui(guiAlpha,0.016); }catch(e){ window.__PROMO_ERR='draw:'+e.message; }
  }
  drawCaption();
  drawPoster();
  // 消费一次性点击
  if(S.clicked[0]||S.clicked[2]){ S.clicked=[false,false,false]; }
  if(S.down[0]) S.down[0]=false;
  if(running) requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* ============ 录屏 / 截图控制接口 ============ */
window.__promo={
  setTheme(i){ try{window.__erosclientRise.setTheme(i);}catch(e){} },
  setCat(i){ try{window.__erosclientRise.setCat(i);}catch(e){} },
  setMode(i){ try{window.__erosclientRise.setMode(i);}catch(e){} },
  expand(n,on){ try{window.__erosclientRise.expand(n,on);}catch(e){} },
  click(x,y){ S.mx=x;S.my=y;S.clicked=[true,false,false]; },
  move(x,y){ S.mx=x;S.my=y; },
  caption(s){ hud.caption=String(s||'');hud.captionOn=!!s; },
  accent(c){ hud.accent=c;ACC.splice(0,3,c[0],c[1],c[2]); },
  brand(v){ hud.brand=!!v; }, list(v){ hud.list=!!v; },
  poster(v){ hud.poster=!!v; if(v){hud.captionOn=false;} },
  gui(v){ guiVisible=!!v; },
  report(){ return window.__erosclientRise?window.__erosclientRise.report():null; },
  themes(){ return window.__erosclientRise?window.__erosclientRise.themes.map(t=>t.n):[]; }
};
/* 页面内置时间轴：录屏时无需逐条 CLI 驱动，避免命令开销把时间轴拉长。
   全部状态切换走真实 __promo 接口，画面仍是真实 SkinRise.js 渲染。 */
window.__promo.playTimeline=function(){
  const P=window.__promo;
  const steps=[
    [0,()=>{P.gui(false);P.brand(false);P.list(false);P.poster(true);P.caption('');}],
    [2500,()=>{P.poster(false);P.brand(true);P.list(true);P.caption('ErosClient · 游戏内实测');}],
    [4500,()=>{P.gui(true);P.setCat(1);P.expand('Aura',true);P.setTheme(4);P.caption('Rise ClickGui · 战斗分类');}],
    [6500,()=>{P.click(700,300);}],
    [7500,()=>{P.setCat(4);P.expand('ESP',true);P.setTheme(0);P.accent([190,120,255]);P.caption('透视 / 名牌 / 39 套皮肤');}],
    [10500,()=>{P.setCat(8);P.caption('主题库 · 点击颜色筛选');}],
    [13500,()=>{P.setTheme(17);}],
    [14300,()=>{P.setTheme(22);}],
    [15100,()=>{P.setTheme(9);}],
    [15900,()=>{P.setTheme(0);}],
    [16700,()=>{P.setCat(1);P.setTheme(4);P.accent([110,180,255]);P.caption('全中文模块与设置');}],
    [19000,()=>{P.gui(false);P.caption('8 套 ClickGui · 零降级优化 · 移动端支持');}]
  ];
  steps.forEach(([ms,fn])=>setTimeout(()=>{try{fn();}catch(e){}},ms));
  window.__PROMO_TIMELINE_END=21000;
  return steps.length;
};
window.__PROMO_READY=true;
</script></body></html>`;

fs.mkdirSync(OUT, { recursive: true });
const outPath = path.join(OUT, 'showcase.html');
fs.writeFileSync(outPath, html, 'utf8');
console.log('WROTE', outPath, html.length);
