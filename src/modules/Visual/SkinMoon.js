;window.__SXSEG='modules/Visual/SkinMoon.js';
/* ═══════════════════════════════════════════════════════════════════════════
   ClickGui — Moon 风格（移植自 MoonUI-source · moon-rebase UI 白底版）

   规格取自 UI_ANALYSIS.md（Material 3 / HCT 27 角色，逐值对齐原 Java）：
     白底、分类面板窗口、模块行 rounded(4.5)/直角(0) 两态、开关 23.4x15、
     滑块拇指 11.5x11.5、下拉圆角 5、紫→青渐变阴影。
   动效：开关颜色/位移/尺寸 100ms 线性；面板淡入/缩放 200ms。

   与 ClickGui 主体、Samsara/Vesper 段同处 __erosclientStartUI 作用域，复用
   ctx/S/W/H/K/CX/CY/rgb/lerp/clamp/MODS/BY_CAT/CATS/getMod/setModuleOn/
   _solF/_solLong/uiSetOpen/FX/fxBlur/modName 等。
   ═══════════════════════════════════════════════════════════════════════════ */
try {

/* 原设计字号 8-9px 偏小（用户反馈"过小"），统一在 mFont 里乘 MOON.FONT_K 放大；
 * 行高/开关同步放大，保持比例。设计画布尺寸不变，靠 fit 铺满视口。 */
const MOON = {
  W:1000, H:600, TOP:0, GAP:12, PAD:12, ROW_H:31, ROW_R:5.5,
  CAT_W:170, SW_W:29, SW_H:19, THUMB:14, FONT_K:1.32, SET_H:30
};
const MOON_SEEDS = {
  Seed1:[103,80,164], Seed2:[33,150,180], Seed3:[230,90,140],
  Seed4:[60,170,120], Seed5:[200,140,50], Seed6:[120,110,220]
};
const MST = { cat:0, open:{}, scroll:0, sE:0, drag:null, inited:false, seed:0, map:new Map() };

function moonPal() {
  const cg = getMod('ClickGui');
  let name = 'Seed1';
  try { const s = cg && cg.settings.find(x => x.n==='Moon Color'); if (s && s.vals) name = s.vals[s.v]||'Seed1'; } catch(_){}
  const acc = MOON_SEEDS[name] || MOON_SEEDS.Seed1;
  return {
    acc: acc, acc2: [81,216,239],
    bg:[255,255,255], panel:[248,249,252], panelAlt:[238,240,246],
    text:[28,30,36], textDim:[110,118,128], enabledText: acc,
    line:[224,226,232], field:[240,242,247], shadow:[139,108,255]
  };
}
function mFont(px,bold){ctx.font=(bold?'700 ':'400 ')+Math.round(px*MOON.FONT_K*100)/100+'px "Inter","Product Sans","Segoe UI","Microsoft YaHei",sans-serif';ctx.textBaseline='top';ctx.textAlign='left';}
function mW(s,px,b){mFont(px,b);return ctx.measureText(String(s)).width;}
function mT(x,y,s,c,a,b,px,maxW){
  if(s===undefined||s===null||s===''||a<=0.004)return;
  mFont(px,b);
  if(maxW&&ctx.measureText(String(s)).width>maxW){let z=String(s);while(z.length>1&&ctx.measureText(z+'…').width>maxW)z=z.slice(0,-1);s=z+'…';}
  ctx.globalAlpha=clamp(a,0,1);ctx.fillStyle=rgb(c,1);ctx.fillText(String(s),Math.round(x*2)/2,Math.round(y*2)/2);ctx.globalAlpha=1;
}
function mRR(x,y,w,h,r){if(w<0){x+=w;w=-w;}if(h<0){y+=h;h=-h;}r=Math.max(0,Math.min(r,w/2,h/2));ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();}
function mFill(x,y,w,h,r,c,a){if(w<=0||h<=0||a<=0.002)return;mRR(x,y,w,h,r);ctx.fillStyle=rgb(c,a);ctx.fill();}
function mStroke(x,y,w,h,r,c,a,lw){if(w<=0||h<=0||a<=0.002)return;mRR(x,y,w,h,r);ctx.strokeStyle=rgb(c,a);ctx.lineWidth=lw||1;ctx.stroke();}
function mHit(mx,my,x,y,w,h){return mx>=x&&mx<=x+w&&my>=y&&my<=y+h;}
function mAnim(k,t,dt,rate){const c=MST.map.has(k)?MST.map.get(k):t;const n=c+(t-c)*(1-Math.exp(-rate*dt));MST.map.set(k,n);return n;}

function drawMoonClickGui(a,dt){
  dt=Math.min(0.05,dt||0.016);
  if(!getMod('ClickGui'))return;
  const pal=moonPal();
  const mob=(typeof EROSCLIENT_MOBILE!=='undefined')&&EROSCLIENT_MOBILE;
  // 移植皮肤自带视口 fit，不再乘全局 K（否则在 1200px 宽屏二次缩到 ~0.7，字号发虚）
  const s0=Math.max(0.0001,(S.inScale||0.99));
  const pf=mob?1:Math.min(1,(W-40)/MOON.W,(H-40)/MOON.H);
  const s=s0*pf;
  const gmx=CX+(S.mx-CX)/s,gmy=CY+(S.my-CY)/s;
  const vw=W/s,vh=H/s;
  ctx.save();ctx.translate(CX,CY);ctx.scale(s,s);ctx.translate(-CX,-CY);

  const pw=mob?Math.min(vw-16,560):MOON.W;
  const ph=mob?Math.min(vh-24,620):MOON.H;
  const x0=CX-pw/2,y0=CY-ph/2;
  const railW=mob?44:56;
  const list=(window._solF||((a)=>a))(BY_CAT[MST.cat]||[]);

  MST.sE=mAnim('__mScroll',MST.scroll,dt,18);
  const clk=S.clicked,dn=S.down,long=(typeof window._solLong==='function')&&window._solLong();

  // 背景点击关闭
  if(clk[0]&&!mHit(gmx,gmy,x0,y0,pw,ph)){try{uiSetOpen(false);}catch(_){S.open=false;}ctx.restore();return;}

  // rail 分类
  const bW=mob?34:38,bH=mob?34:38,gap=10;
  const railTop=y0+20;
  let railHit=-1;
  for(let i=0;i<CATS.length;i++){
    const by=railTop+i*(bH+gap);
    if(mHit(gmx,gmy,x0+6,by,bW,bH)){railHit=i;break;}
  }
  if(clk[0]&&railHit>=0){MST.cat=railHit;MST.scroll=0;MST.sE=0;}

  // 内容区滚动（标题单独占一行，内容从标题下方开始，避免 COMBAT 与第一行的字重叠）
  const HEAD_Y=y0+14, CONTENT_TOP=y0+36;
  const cx=x0+railW+MOON.PAD,cy=CONTENT_TOP,cw=pw-railW-MOON.PAD*2,chh=ph-(CONTENT_TOP-y0)-16;
  const rowVH=MOON.ROW_H+6;
  let totalH=0;
  const openRows=[];
  for(const m of list){
    const isOpen=!!MST.open[m.name];
    let h=MOON.ROW_H;
    if(isOpen){const sts=(m.settings||[]).filter(x=>x&&x.t!=='k');h+=sts.length*MOON.SET_H+8;}
    openRows.push({m:m,h:h,open:isOpen});
    totalH+=h+4;
  }
  const maxScroll=Math.max(0,totalH-chh);
  if(MST.scroll>maxScroll)MST.scroll=maxScroll;
  if(S.wheel&&mHit(gmx,gmy,cx,cy,cw,chh))MST.scroll=clamp(MST.scroll+S.wheel*40,0,maxScroll);
  if(dn[0]&&!MST.drag&&mHit(gmx,gmy,cx,cy,cw,chh))MST.drag={y0:gmy,s0:MST.scroll};
  if(MST.drag){if(dn[0])MST.scroll=clamp(MST.drag.s0-(gmy-MST.drag.y0),0,maxScroll);else MST.drag=null;}

  // 行命中：左键开关/调值，右键（桌面）或长按（移动端）展开设置，右键设置项反向切枚举
  if((clk[0]||clk[1])&&mHit(gmx,gmy,cx,cy,cw,chh)){
    let ry=cy-MST.sE;
    for(const r of openRows){
      if(ry>r.h+cy+chh||ry+r.h<cy){ry+=r.h+4;continue;}
      if(mHit(gmx,gmy,cx,ry,cw,MOON.ROW_H)){
        if(clk[1]||long){MST.open[r.m.name]=!MST.open[r.m.name];}
        else{try{setModuleOn(r.m,!r.m.on);}catch(_){r.m.on=!r.m.on;}}
      } else if(r.open){
        let sy=ry+MOON.ROW_H+4;
        for(const st of (r.m.settings||[]).filter(x=>x&&x.t!=='k')){
          if(mHit(gmx,gmy,cx,sy,cw,MOON.SET_H)){
            if(clk[1]){ if(st.t==='e'&&st.vals&&st.vals.length)st.v=((Number(st.v)||0)-1+st.vals.length)%st.vals.length; }
            else moonApply(st,gmx,cx,cw,sy);
          }
          sy+=MOON.SET_H;
        }
      }
      ry+=r.h+4;
    }
  }

  // 绘制面板
  mFill(x0,y0,pw,ph,10,pal.bg,1);
  mStroke(x0,y0,pw,ph,10,pal.line,1,1);
  // rail
  mFill(x0,y0,railW,ph,10,pal.panelAlt,1);
  mFill(x0+railW-1,y0,1,ph,0,pal.line,1);
  for(let i=0;i<CATS.length;i++){
    const by=railTop+i*(bH+gap),on=i===MST.cat;
    if(on)mFill(x0+6,by,bW,bH,8,pal.acc,0.16);
    const ic=['⚔','➤','♟','◉','⚙'][i]||'•';
    mT(x0+6+bW/2-mW(ic,15,false)/2,by+9,ic,on?pal.acc:pal.textDim,1,false,15);
  }
  // 标题（独占一行，内容从 CONTENT_TOP 开始）
  mT(cx,HEAD_Y,(typeof window.__erosclientCatCN==='function'?window.__erosclientCatCN(CATS[MST.cat]||'Combat'):null)||(CATS[MST.cat]||'Combat').toUpperCase(),pal.text,1,true,12);
  // 滚动内容
  ctx.save();ctx.beginPath();ctx.rect(cx,cy,cw,chh);ctx.clip();
  let ry=cy-MST.sE;
  for(const r of openRows){
    const on=!!r.m.on;
    mFill(cx,ry,cw,MOON.ROW_H,4.5,on?pal.acc:[240,242,247],on?0.14:0.7);
    mT(cx+8,ry+7,modName(r.m),on?pal.enabledText:pal.text,1,false,9.3,cw-60);
    mSwitch(cx+cw-32,ry+5,on,on?1:0,pal);
    if(r.open){
      let sy=ry+MOON.ROW_H+4;
      for(const st of (r.m.settings||[]).filter(x=>x&&x.t!=='k')){
        mSetting(st,cx,sy,cw,24,pal);
        sy+=MOON.SET_H;
      }
    }
    ry+=r.h+4;
  }
  ctx.restore();
  if(maxScroll>1){const th=Math.max(20,chh*chh/(chh+maxScroll));mFill(cx+cw-3,cy+(chh-th)*(MST.sE/maxScroll),3,th,1.5,pal.acc,0.5);}
  ctx.restore();
  window.__erosMoonDragBusy=function(){return !!MST.drag;};
  window.__erosMoonScrollBy=function(d){MST.scroll=clamp(MST.scroll+d,0,maxScroll||0);};
}
function mSwitch(x,y,on,t,pal){
  const w=MOON.SW_W,h=MOON.SW_H,r=h/2;
  mFill(x,y,w,h,r,on?pal.acc:[196,200,210],on?1:0.8);
  ctx.beginPath();ctx.arc(x+r+(w-h)*t,y+r,r-2,0,Math.PI*2);ctx.fillStyle=rgb([255,255,255],1);ctx.fill();
}
function mVal(s){if(!s)return'';if(s.t==='b')return s.v?'true':'false';if(s.t==='n')return (Number.isFinite(s.v)?s.v:0).toFixed(1);if(s.t==='e'&&s.vals)return s.vals[s.v]||'';if(s.t==='c'&&Array.isArray(s.v))return '#'+s.v.slice(0,3).map(x=>('0'+Math.round(x).toString(16)).slice(-2)).join('');return String(s.v===undefined?'…':s.v);}
function mSetting(s,x,y,w,h,pal){
  h=h||MOON.SET_H;
  mT(x+9,y+7,s.n||'',pal.textDim,1,false,8,w*0.5);
  const v=mVal(s);
  if(s.t==='b'){mSwitch(x+w-36,y+(h-MOON.SW_H)/2,!!s.v,s.v?1:0,pal);}
  else if(s.t==='n'){
    const min=Number(s.min)||0,max=Number(s.max)||1,f=clamp((Number(s.v)-min)/Math.max(1e-6,max-min),0,1);
    const sx=x+9,sw=w-84;
    mFill(sx,y+h-11,sw,4,2,pal.line,1);
    mFill(sx,y+h-11,sw*f,4,2,pal.acc,1);
    ctx.beginPath();ctx.arc(sx+sw*f,y+h-9,MOON.THUMB/2,0,Math.PI*2);ctx.fillStyle=rgb(pal.acc,1);ctx.fill();
    mT(x+w-62,y+7,v,pal.text,1,false,8,58);
  } else {
    mFill(x+w-136,y+4,128,22,5,pal.field,1);
    mT(x+w-128,y+9,v,pal.text,1,false,8.04,112);
  }
}
function moonApply(s,mx,x,w,y){
  if(s.t==='b')s.v=s.v?0:1;
  else if(s.t==='n'){
    const min=Number.isFinite(s.min)?s.min:0,max=Number.isFinite(s.max)&&s.max>min?s.max:(min+1),step=Number.isFinite(s.step)&&s.step>0?s.step:0.01;
    const sx=x+9,sw=w-84,f=clamp(Number.isFinite((mx-sx)/sw)?(mx-sx)/sw:0,0,1);
    const nv=min+f*(max-min);
    s.v=(typeof snapSetting==='function')?snapSetting(nv,min,max,step,s.v)
      :clamp(Number.isFinite(nv)?Math.round(nv/step)*step:min,min,max);
  } else if(s.t==='e'&&s.vals)s.v=(Number(s.v)+1)%s.vals.length;
  else if(s.t==='c'&&Array.isArray(s.v)){try{S.picker=s;}catch(_){}}
}
window.__erosMoonStyle='Moon';
/* 严格模式块级函数不跨段可见：显式导出到 window 供 drawClickGui 分派 */
window.drawMoonClickGui = drawMoonClickGui;
}catch(_e){try{window.__SX_FAIL.push('modules/Visual/SkinMoon.js');}catch(_){}try{__SX_ERRS.push('SEG@modules/Visual/SkinMoon.js: '+(_e&&_e.message));}catch(_){}}
