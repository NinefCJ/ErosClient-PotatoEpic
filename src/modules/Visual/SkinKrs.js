;window.__SXSEG='modules/Visual/SkinKrs.js';
/* ═══════════════════════════════════════════════════════════════════════════
   ClickGui — Krs 风格（移植自 KrsUI-src · NanoVGTheme / NanoVGClickGuiScreen）

   规格取自 C.kt / KrsView.kt / Model.kt：
     面板顶 #FFFFFFE4 底 #FAFDF0F0、边框顶 rgba(0,0,0,0.13) 底 rgba(0,0,0,0.055)、
     强调 #1A1E24（深墨）、图标 Material Icons、浅色圆角卡片 + 投影。
   分类：Combat/Movement/Player/Level/Exploit/Render/Dev。

   与 ClickGui 主体、Samsara/Vesper/Moon 段同处 __erosclientStartUI 作用域。
   ═══════════════════════════════════════════════════════════════════════════ */
try {

/* 原设计字号 8.5-9.5px 偏小（用户反馈"过小"），在 kFont 统一放大；
 * 行高同步放大保持比例。 */
const KRS={W:960,H:600,NAV:120,GAP:10,ROW:31,R:10,FONT_K:1.3,SET_H:30};
const KRST={cat:0,open:{},scroll:0,sE:0,drag:null,map:new Map()};
function krsPal(){
  return {
    acc:[26,30,36],accSoft:[110,118,128],cyan:[26,30,36],
    pTop:[255,255,255],pBot:[250,253,253],sel:[235,238,242],
    text:[30,34,40],dim:[110,118,128],line:[220,224,230],
    field:[244,246,249],shadow:[0,0,0]
  };
}
function kFont(px,b){ctx.font=(b?'700 ':'500 ')+Math.round(px*KRS.FONT_K*100)/100+'px "Noto Sans SC","Inter","Product Sans","Segoe UI","Microsoft YaHei",sans-serif';ctx.textBaseline='top';ctx.textAlign='left';}
function kW(s,px,b){kFont(px,b);return ctx.measureText(String(s)).width;}
function kT(x,y,s,c,a,b,px,maxW){if(s===undefined||s===null||s===''||a<=0.004)return;kFont(px,b);if(maxW&&ctx.measureText(String(s)).width>maxW){let z=String(s);while(z.length>1&&ctx.measureText(z+'…').width>maxW)z=z.slice(0,-1);s=z+'…';}ctx.globalAlpha=clamp(a,0,1);ctx.fillStyle=rgb(c,1);ctx.fillText(String(s),Math.round(x*2)/2,Math.round(y*2)/2);ctx.globalAlpha=1;}
function kRR(x,y,w,h,r){if(w<0){x+=w;w=-w;}if(h<0){y+=h;h=-h;}r=Math.max(0,Math.min(r,w/2,h/2));ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();}
function kFill(x,y,w,h,r,c,a){if(w<=0||h<=0||a<=0.002)return;kRR(x,y,w,h,r);ctx.fillStyle=rgb(c,a);ctx.fill();}
function kStroke(x,y,w,h,r,c,a,lw){if(w<=0||h<=0||a<=0.002)return;kRR(x,y,w,h,r);ctx.strokeStyle=rgb(c,a);ctx.lineWidth=lw||1;ctx.stroke();}
function kHit(mx,my,x,y,w,h){return mx>=x&&mx<=x+w&&my>=y&&my<=y+h;}
function kAnim(k,t,dt,rate){const c=KRST.map.has(k)?KRST.map.get(k):t;const n=c+(t-c)*(1-Math.exp(-rate*dt));KRST.map.set(k,n);return n;}

function drawKrsClickGui(a,dt){
  dt=Math.min(0.05,dt||0.016);
  if(!getMod('ClickGui'))return;
  const pal=krsPal();
  const mob=(typeof EROSCLIENT_MOBILE!=='undefined')&&EROSCLIENT_MOBILE;
  // 移植皮肤自带视口 fit，不再乘全局 K（否则 1200px 宽屏二次缩到 ~0.7，字号发虚）
  const s0=Math.max(0.0001,(S.inScale||0.99));
  const pf=mob?1:Math.min(1,(W-40)/KRS.W,(H-40)/KRS.H);
  const s=s0*pf;
  const gmx=CX+(S.mx-CX)/s,gmy=CY+(S.my-CY)/s;
  const vw=W/s,vh=H/s;
  ctx.save();ctx.translate(CX,CY);ctx.scale(s,s);ctx.translate(-CX,-CY);

  const pw=mob?Math.min(vw-16,600):KRS.W;
  const ph=mob?Math.min(vh-24,620):KRS.H;
  const x0=CX-pw/2,y0=CY-ph/2;
  const navW=mob?100:KRS.NAV;
  const list=(window._solF||((a)=>a))(BY_CAT[KRST.cat]||[]);
  const clk=S.clicked,dn=S.down,long=(typeof window._solLong==='function')&&window._solLong();

  KRST.sE=kAnim('__kScroll',KRST.scroll,dt,18);
  if(clk[0]&&!kHit(gmx,gmy,x0,y0,pw,ph)){try{uiSetOpen(false);}catch(_){S.open=false;}ctx.restore();return;}

  // 左侧导航
  const navTop=y0+16,navItem=mob?38:42;
  let navHit=-1;
  for(let i=0;i<CATS.length;i++){const ny=navTop+i*navItem;if(kHit(gmx,gmy,x0+8,ny,navW-16,navItem-6)){navHit=i;break;}}
  if(clk[0]&&navHit>=0){KRST.cat=navHit;KRST.scroll=0;KRST.sE=0;}

  const cx=x0+navW+KRS.GAP,cy=y0+16,cw=pw-navW-KRS.GAP*2,chh=ph-32;
  let totalH=0;
  const rows=[];
  for(const m of list){
    const open=!!KRST.open[m.name];
    let h=KRS.ROW;
    if(open){const sts=(m.settings||[]).filter(x=>x&&x.t!=='k');h+=sts.length*KRS.SET_H+8;}
    rows.push({m:m,h:h,open:open});totalH+=h+5;
  }
  const maxScroll=Math.max(0,totalH-chh);
  if(KRST.scroll>maxScroll)KRST.scroll=maxScroll;
  if(S.wheel&&kHit(gmx,gmy,cx,cy,cw,chh))KRST.scroll=clamp(KRST.scroll+S.wheel*40,0,maxScroll);
  if(dn[0]&&!KRST.drag&&kHit(gmx,gmy,cx,cy,cw,chh))KRST.drag={y0:gmy,s0:KRST.scroll};
  if(KRST.drag){if(dn[0])KRST.scroll=clamp(KRST.drag.s0-(gmy-KRST.drag.y0),0,maxScroll);else KRST.drag=null;}

  // 行命中：左键开关/调值，右键（桌面）或长按（移动端）展开设置，右键设置项反向切枚举
  if((clk[0]||clk[1])&&kHit(gmx,gmy,cx,cy,cw,chh)){
    let ry=cy-KRST.sE;
    for(const r of rows){
      if(ry>r.h+cy+chh||ry+r.h<cy){ry+=r.h+5;continue;}
      if(kHit(gmx,gmy,cx,ry,cw,KRS.ROW)){
        if(clk[1]||long)KRST.open[r.m.name]=!KRST.open[r.m.name];
        else{try{setModuleOn(r.m,!r.m.on);}catch(_){r.m.on=!r.m.on;}}
      }else if(r.open){
        let sy=ry+KRS.ROW+4;
        for(const st of (r.m.settings||[]).filter(x=>x&&x.t!=='k')){
          if(kHit(gmx,gmy,cx,sy,cw,KRS.SET_H)){
            if(clk[1]){if(st.t==='e'&&st.vals&&st.vals.length)st.v=((Number(st.v)||0)-1+st.vals.length)%st.vals.length;}
            else kApply(st,gmx,cx,cw);
          }
          sy+=KRS.SET_H;
        }
      }
      ry+=r.h+5;
    }
  }

  // 面板投影
  if(FX()>0){ctx.save();ctx.shadowColor='rgba(0,0,0,0.4)';ctx.shadowBlur=fxBlur(24);ctx.shadowOffsetY=8;kFill(x0,y0,pw,ph,KRS.R,[0,0,0],0.5);ctx.restore();}
  const bg=ctx.createLinearGradient(x0,y0,x0,y0+ph);
  bg.addColorStop(0,rgb(pal.pTop,0.94));bg.addColorStop(1,rgb(pal.pBot,0.96));
  kRR(x0,y0,pw,ph,KRS.R);ctx.fillStyle=bg;ctx.fill();
  kStroke(x0,y0,pw,ph,KRS.R,pal.line,1,1);
  // 导航背景
  kFill(x0,y0,navW,ph,KRS.R,pal.sel,0.6);
  kFill(x0+navW-1,y0,1,ph,0,pal.line,1);
  kT(x0+12,y0+18,'KRS',pal.acc,1,true,13);
  for(let i=0;i<CATS.length;i++){
    const ny=navTop+i*navItem,on=i===KRST.cat;
    if(on)kFill(x0+6,ny,navW-12,navItem-6,7,[255,255,255],0.95);
    const _lbl=(typeof window.__erosclientCatCN==='function'?window.__erosclientCatCN(CATS[i]):null)||CATS[i];
    kT(x0+16,ny+11,_lbl,on?pal.acc:pal.dim,1,on,9.5,navW-24);
  }
  // 内容
  ctx.save();ctx.beginPath();ctx.rect(cx,cy,cw,chh);ctx.clip();
  let ry=cy-KRST.sE;
  for(const r of rows){
    const on=!!r.m.on;
    kFill(cx,ry,cw,KRS.ROW,7,on?pal.sel:[255,255,255],on?1:0.8);
    kStroke(cx,ry,cw,KRS.ROW,7,pal.line,on?0.4:0.7,1);
    kT(cx+10,ry+6,modName(r.m),on?pal.acc:pal.text,1,on,9.5,cw-60);
    kSwitch(cx+cw-34,ry+7,on,on?1:0,pal);
    if(r.open){
      let sy=ry+KRS.ROW+4;
      for(const st of (r.m.settings||[]).filter(x=>x&&x.t!=='k')){kSetting(st,cx,sy,cw,KRS.SET_H,pal);sy+=KRS.SET_H;}
    }
    ry+=r.h+5;
  }
  ctx.restore();
  ctx.restore();
  window.__erosKrsDragBusy=function(){return !!KRST.drag;};
  window.__erosKrsScrollBy=function(d){KRST.scroll=clamp(KRST.scroll+d,0,maxScroll||0);};
}
function kSwitch(x,y,on,t,pal){const w=22,h=11,r=h/2;kFill(x,y,w,h,r,on?pal.acc:[190,196,204],0.9);ctx.beginPath();ctx.arc(x+r+(w-h)*t,y+r,r-2,0,Math.PI*2);ctx.fillStyle=rgb([255,255,255],1);ctx.fill();}
function kVal(s){if(!s)return'';if(s.t==='b')return s.v?'true':'false';if(s.t==='n')return (Number.isFinite(s.v)?s.v:0).toFixed(1);if(s.t==='e'&&s.vals)return s.vals[s.v]||'';if(s.t==='c'&&Array.isArray(s.v))return '#'+s.v.slice(0,3).map(x=>('0'+Math.round(x).toString(16)).slice(-2)).join('');return String(s.v===undefined?'…':s.v);}
function kSetting(s,x,y,w,h,pal){
  kT(x+10,y+6,s.n||'',pal.dim,1,false,8.5,w*0.5);
  const v=kVal(s);
  if(s.t==='b')kSwitch(x+w-36,y+7,!!s.v,s.v?1:0,pal);
  else if(s.t==='n'){
    const min=Number(s.min)||0,max=Number(s.max)||1,f=clamp((Number(s.v)-min)/Math.max(1e-6,max-min),0,1);
    const sx=x+10,sw=w-80;
    kFill(sx,y+11,sw,3,1.5,pal.line,1);kFill(sx,y+11,sw*f,3,1.5,pal.acc,1);
    ctx.beginPath();ctx.arc(sx+sw*f,y+12.5,4.5,0,Math.PI*2);ctx.fillStyle=rgb(pal.acc,1);ctx.fill();
    kT(x+w-64,y+6,v,pal.text,1,false,8.5,58);
  }else{kFill(x+w-130,y+3,120,20,5,pal.field,1);kT(x+w-124,y+8,v,pal.text,1,false,8.5,108);}
}
function kApply(s,mx,x,w){
  if(s.t==='b')s.v=s.v?0:1;
  else if(s.t==='n'){
    const min=Number.isFinite(s.min)?s.min:0,max=Number.isFinite(s.max)&&s.max>min?s.max:(min+1),step=Number.isFinite(s.step)&&s.step>0?s.step:0.01;
    const sx=x+10,sw=w-80,f=clamp(Number.isFinite((mx-sx)/sw)?(mx-sx)/sw:0,0,1);
    const nv=min+f*(max-min);
    s.v=(typeof snapSetting==='function')?snapSetting(nv,min,max,step,s.v)
      :clamp(Number.isFinite(nv)?Math.round(nv/step)*step:min,min,max);
  }else if(s.t==='e'&&s.vals)s.v=(Number(s.v)+1)%s.vals.length;
  else if(s.t==='c'&&Array.isArray(s.v)){try{S.picker=s;}catch(_){}}
}
window.__erosKrsStyle='Krs';
/* 严格模式块级函数不跨段可见：显式导出到 window 供 drawClickGui 分派 */
window.drawKrsClickGui = drawKrsClickGui;
}catch(_e){try{window.__SX_FAIL.push('modules/Visual/SkinKrs.js');}catch(_){}try{__SX_ERRS.push('SEG@modules/Visual/SkinKrs.js: '+(_e&&_e.message));}catch(_){}}
