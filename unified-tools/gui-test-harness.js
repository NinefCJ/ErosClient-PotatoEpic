/* GUI 实验室：生成一份可在真实浏览器渲染的测试页。
 * 目标：① 量化四套 ClickGui 的实测字号/面板尺寸（验证“过小”）
 *      ② 模拟桌面右键 clicked[1]，验证“右键展开设置”是否生效
 * 产物：artifacts/browser/gui-lab/index.html
 */
'use strict';
const fs = require('fs');
const path = require('path');
const SRC = 'H:/Opencode/Workspace/1/erosclient-unified/src';
const OUT = 'H:/Opencode/Workspace/1/artifacts/browser/gui-lab';
fs.mkdirSync(OUT, { recursive: true });

function moduleBody(file) {
  let s = fs.readFileSync(path.join(SRC, file), 'utf8');
  s = s.replace(/;?\s*window\.__SXSEG='[^']*';/, '');
  const t1 = s.indexOf('try {'), t2 = s.indexOf('try{');
  const tStart = t1 >= 0 ? t1 : t2;
  const braceOpen = s.indexOf('{', tStart);
  if (braceOpen < 0) throw new Error('no try opener in ' + file);
  let d = 0, close = -1;
  for (let j = braceOpen; j < s.length; j++) {
    if (s[j] === '{') d++;
    else if (s[j] === '}') { d--; if (!d) { close = j; break; } }
  }
  return s.slice(braceOpen + 1, close);
}

const SKINS = [
  { key: 'samsara', label: 'Samsara', draw: 'drawSamsaraClickGui',
    export: `return { draw: drawSamsaraClickGui,
      inspect: function(){
        var cols=[];
        for(var i=0;i<SST.cols.length;i++){
          var c=SST.cols[i]; var rows=[];
          for(var k in c.rows){ rows.push({name:k,open:c.rows[k].open}); }
          cols.push({cat:c.cat,expanded:c.expanded,expand:Math.round(c.expand*100)/100,bodyH:Math.round(c.bodyH),rows:rows});
        }
        return {cols:cols};
      },
      forceOpen: function(i){ SST.cols[i].expanded=true; SST.cols[i].expand=1; },
      hit: function(){ var c=SST.cols[0]; return {col:0,px:c.x+SAM.COL_W/2,py:c.y+SAM.HEADER_H+SAM.ROW_H/2}; } };` },
  { key: 'moon', label: 'Moon', draw: 'drawMoonClickGui',
    export: `return { draw: drawMoonClickGui,
      inspect: function(){ return { cat: MST.cat, open: JSON.parse(JSON.stringify(MST.open)), scroll: Math.round(MST.scroll) }; },
      forceOpen: function(i){ MST.cat=i; },
      hit: function(){ var pw=Math.min(W-16,560), ph=Math.min(H-24,620), x0=CX-pw/2, y0=CY-ph/2, cx=x0+(W<700?44:56)+12, cy=y0+36; return {col:0,px:cx+80,py:cy+12}; } };` },
  { key: 'krs', label: 'Krs', draw: 'drawKrsClickGui',
    export: `return { draw: drawKrsClickGui,
      inspect: function(){ return { cat: KRST.cat, open: JSON.parse(JSON.stringify(KRST.open)), scroll: Math.round(KRST.scroll) }; },
      forceOpen: function(i){ KRST.cat=i; },
      hit: function(){ var pw=Math.min(W-16,600), ph=Math.min(H-24,620), x0=CX-pw/2, y0=CY-ph/2, cx=x0+(W<700?100:120)+10, cy=y0+16; return {col:0,px:cx+80,py:cy+12}; } };` },
  { key: 'astolfo', label: 'Astolfo', draw: 'drawAstolfoClickGui',
    export: `return { draw: drawAstolfoClickGui,
      inspect: function(){
        var cols=[];
        for(var i=0;i<AST_STATE.cols.length;i++){
          var c=AST_STATE.cols[i]; var mods=[];
          for(var j=0;j<c.mods.length;j++){ mods.push({name:c.mods[j].mod.name,open:c.mods[j].open}); }
          cols.push({cat:c.cat,open:c.open,mods:mods});
        }
        return {cols:cols};
      },
      forceOpen: function(i){ AST_STATE.cols[i].open=true; },
      hit: function(){ var c=AST_STATE.cols[0]; return {col:0,px:c.x+50,py:c.y+AST.HEAD_H+9}; } };` }
];

const inject = SKINS.map(sk => {
  const body = moduleBody('modules/Visual/' + ({samsara:'SkinSamsara',moon:'SkinMoon',krs:'SkinKrs',astolfo:'SkinAstolfo'}[sk.key]) + '.js');
  const argNames = ['ctx','S','W','H','CX','CY','K','CATS','MODS','BY_CAT','rgb','lerp','lerpC','clamp','getMod','setModuleOn','_solF','_solLong','uiSetOpen','modName','FX','fxBlur','EROSCLIENT_MOBILE','setFont','tw','text','fillRR','CORNER_TOP','CORNER_BOTTOM','drawDim','window','__SX_ERRS','Map','Set','Date','Math','Number','String','Array','Object','JSON'];
  return `window.__skins['${sk.key}'] = (function(){\n  var factory = new Function(${JSON.stringify(argNames.join(','))}, ${JSON.stringify(body + '\n' + sk.export)});\n  return factory.apply(null, GLOBALS);\n})();`;
}).join('\n');

const html = `<!DOCTYPE html><html lang="zh"><head><meta charset="utf-8">
<title>ErosClient GUI Lab</title>
<style>
 html,body{margin:0;padding:0;background:#111;color:#ddd;font:14px system-ui;}
 #stage{position:relative;width:1200px;height:800px;margin:12px auto;background:#222;}
 canvas{display:block;width:1200px;height:800px;}
 .bar{display:flex;gap:8px;justify-content:center;margin:8px;}
 button{padding:6px 14px;background:#333;color:#eee;border:1px solid #555;border-radius:6px;cursor:pointer;}
 button.on{background:#5c6bc0;}
 #RESULT{white-space:pre-wrap;font:12px/1.5 Consolas,monospace;background:#000;padding:12px;margin:12px auto;max-width:1160px;}
</style></head><body>
<div class="bar" id="bar"></div>
<div id="stage"><canvas id="cv" width="1200" height="800"></canvas></div>
<pre id="RESULT">running...</pre>
<script>
var W=1200,H=800,CX=600,CY=400,K=1;
var cv=document.getElementById('cv'), ctx=cv.getContext('2d');
var S={inScale:1,mx:800,my:700,clicked:[false,false,false],down:[false,false,false],wheel:0,longClick:false,longClickAt:0,picker:null,dragSetting:null,open:true,anim:1};
var CATS=['Combat','Movement','Player','Visual','Misc','Sandbox','Client'];
function mkMod(name,on){return {name:name,on:on,cat:'Combat',nm:{l:name.toLowerCase(),ls:name,n:name,ns:name},settings:[{t:'b',n:'Enabled',v:1},{t:'n',n:'Range',v:3,min:1,max:10,step:0.5},{t:'e',n:'Mode',v:0,vals:['A','B','C']},{t:'c',n:'Color',v:[255,0,0]}]};}
var MODS=[mkMod('Aura',true),mkMod('ESP',false),mkMod('AimBot',true),mkMod('TriggerBot',false),mkMod('ClickGui',true),mkMod('Hud',true),mkMod('Arraylist',true),mkMod('DynamicIsland',true),mkMod('TargetHUD',true)];
/* BY_CAT 必须与真实 core.js 一致：CATS.map(...) 得到的数组，键是数字索引。
   此前这里给数组额外挂了字符串键（BY_CAT['Combat']），掩盖了 Astolfo
   误用字符串键取模块导致列表全空的真实 bug——务必保持纯数组。 */
var BY_CAT=[MODS.slice(0,3),MODS.slice(3,5),MODS.slice(5,6),MODS.slice(6,8),MODS.slice(8,9),MODS.slice(0,2)];
function rgb(c,a){return 'rgba('+Math.round(c[0])+','+Math.round(c[1])+','+Math.round(c[2])+','+(a===undefined?1:a)+')';}
function lerpC(a,b,t){return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];}
function lerp(a,b,t){return a+(b-a)*t;}
function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
var CORNER_TOP=1,CORNER_BOTTOM=2;
function setFont(px,bold){ctx.font=(bold?'700 ':'400 ')+px+'px "Segoe UI","Microsoft YaHei",sans-serif';}
function tw(s,px,bold){setFont(px,bold);return ctx.measureText(String(s)).width;}
function text(x,y,s,c,a,b,b2,px){setFont(px||9,b);ctx.fillStyle=typeof c==='number'?rgb([200,200,200],a):rgb(c,a);ctx.fillText(String(s),x,y);}
function fillRR(x,y,w,h,r,c,a){if(w<=0||h<=0)return;ctx.fillStyle=rgb(c||[0,0,0],a===undefined?1:a);ctx.fillRect(x,y,w,h);}
function drawDim(){}
var getMod=function(n){return MODS.find(function(m){return m.name===n;})||null;};
var setModuleOn=function(m,v){m.on=!!v;};
var _solF=function(a){return a||[];};
var _solLong=function(){return false;};
var uiSetOpen=function(v){S.open=v;};
function modName(m){return m&&m.nm?m.nm.ns:(m?m.name:'');}
var FX=function(){return 1;},fxBlur=function(x){return x;},EROSCLIENT_MOBILE=false;
var __SX_ERRS=[];
var mockWindow={};
var GLOBALS=[ctx,S,W,H,CX,CY,K,CATS,MODS,BY_CAT,rgb,lerp,lerpC,clamp,getMod,setModuleOn,_solF,_solLong,uiSetOpen,modName,FX,fxBlur,EROSCLIENT_MOBILE,setFont,tw,text,fillRR,CORNER_TOP,CORNER_BOTTOM,drawDim,mockWindow,__SX_ERRS,Map,Set,Date,Math,Number,String,Array,Object,JSON];
window.__skins={};
${inject}
var order=['samsara','moon','krs','astolfo'], labels={samsara:'Samsara',moon:'Moon',krs:'Krs',astolfo:'Astolfo'};
var current='samsara';
function reset(){S.clicked=[false,false,false];S.down=[false,false,false];S.mx=800;S.my=700;S.wheel=0;S.longClick=false;}
function draw(key,dt){ctx.clearRect(0,0,W,H);ctx.save();try{window.__skins[key].draw(1,dt||0.016);}catch(e){ctx.restore();return String(e&&e.stack||e);}ctx.restore();return null;}
function drawMany(key,n){var err=null;for(var i=0;i<n;i++){var e=draw(key,0.05);if(e)err=e;}return err;}
function render(){drawMany(current,6);}
function testRightClick(key){
  var sk=window.__skins[key];
  reset();
  drawMany(key,8);   // 先跑几帧让列/状态初始化
  sk.forceOpen(0);
  drawMany(key,6);
  var before=sk.inspect();
  var hp=sk.hit(0,0);
  // 把点击坐标换算到皮肤期望的 S.mx/S.my（Samsara/Moon/Krs 走视口缩放反算）
  var s=Math.max(0.0001,S.inScale*K);
  var mx,my;
  if(key==='samsara'){mx=CX+(hp.px-CX)*s;my=CY+(hp.py-CY)*s;}
  else if(key==='moon'||key==='krs'){mx=CX+(hp.px-CX)*s;my=CY+(hp.py-CY)*s;}
  else {var designW=720,designH=540,sc=Math.max(0.28,Math.min((W-16)/designW,(H-16)/designH,1.35));mx=Math.round((W-designW*sc)/2)+hp.px*sc;my=Math.round((H-designH*sc)/2)+hp.py*sc;}
  S.mx=mx;S.my=my;
  S.clicked[1]=true;S.down[1]=true;
  var err=draw(key,0.016);
  S.clicked[1]=false;S.down[1]=false;
  var after=sk.inspect();
  function firstToggle(b,a){
    if(b.cols&&a.cols){
      for(var i=0;i<a.cols.length;i++){
        var bc=b.cols[i]||{},ac=a.cols[i]||{};
        // Samsara: rows[] ; Astolfo: mods[]
        var arr=ac.rows||ac.mods||[], barr=bc.rows||bc.mods||[];
        for(var j=0;j<arr.length;j++){
          var bv=(barr[j]&&barr[j].open), av=arr[j].open;
          if(!!bv!==!!av) return {from:!!bv,to:!!av,name:arr[j].name};
        }
      }
    }
    if(b.open&&a.open){for(var k in a.open){if(!!b.open[k]!==!!a.open[k])return {from:!!b.open[k],to:!!a.open[k],name:k};}}
    return null;
  }
  var changed=firstToggle(before,after);
  return {style:labels[key],rightClickOpensSettings:!!changed,change:changed,err:err,clickAt:{x:Math.round(mx),y:Math.round(my)}};
}
function testFontSize(key){
  var sk=window.__skins[key];
  var sizes=[];
  var realFillText=ctx.fillText;
  ctx.fillText=function(txt,x,y){var f=String(ctx.font);var i=f.indexOf('px');if(i>0){var j=i-1;while(j>0&&/[0-9.]/.test(f.charAt(j)))j--;var num=f.slice(j+1,i);if(num)sizes.push(parseFloat(num));}return realFillText.apply(ctx,arguments);};
  reset();draw(key,0.016);
  ctx.fillText=realFillText;
  var min=Math.min.apply(null,sizes),max=Math.max.apply(null,sizes);
  return {style:labels[key],fontMin:Math.round(min*100)/100,fontMax:Math.round(max*100)/100};
}
function testAstModules(){
  // 用纯数组 BY_CAT（与真实 core.js 一致）验证 Astolfo 每列是否真的接入了模块。
  // 修复前 astSyncCols 每帧用 BY_CAT[col.cat] 字符串键取空数组并覆盖 mods -> 全 0。
  var sk=window.__skins.astolfo;
  reset();drawMany('astolfo',6);
  var ins=sk.inspect();
  return ins.cols.map(function(c){return {cat:c.cat,mods:c.mods.length};});
}
function runAll(){
  var out={viewport:W+'x'+H,astModules:testAstModules(),rightClick:order.map(testRightClick),fontSize:order.map(testFontSize),errors:__SX_ERRS};
  document.getElementById('RESULT').textContent=JSON.stringify(out,null,2);
  window.__RESULT=out;
  return out;
}
var bar=document.getElementById('bar');
order.forEach(function(k){var b=document.createElement('button');b.textContent=labels[k];b.id='btn-'+k;if(k===current)b.className='on';b.onclick=function(){current=k;order.forEach(function(x){document.getElementById('btn-'+x).className=(x===k?'on':'');});render();};bar.appendChild(b);});
var rb=document.createElement('button');rb.textContent='重跑测试';rb.onclick=runAll;bar.appendChild(rb);
window.__lab={draw:draw,drawMany:drawMany,render:render,testRightClick:testRightClick,testFontSize:testFontSize,runAll:runAll,S:S,skins:window.__skins,setCurrent:function(k){current=k;render();}};
render();
runAll();
</script></body></html>`;

fs.writeFileSync(path.join(OUT, 'index.html'), html, 'utf8');
console.log('WROTE', path.join(OUT, 'index.html'));
