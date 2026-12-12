;window.__SXSEG='modules/Visual/SkinRise.js';
/* ═══════════════════════════════════════════════════════════════════════════
   ClickGui — Rise 风格（移植自 github.com/LoHJG/rise-potatoepic v2.0.0）

   原作是 ImGui(WebGL2) 引擎 rise/src/app.js + interface.js，视觉规格取自源码：
     PW=416 PH=338 PR=12 SB=100（面板宽高 / 圆角 / 侧栏宽）
     CATS = SEARCH COMBAT MOVEMENT PLAYER RENDER EXPLOIT GHOST SCRIPT THEME LANGUAGE
     主题 = rise/data/themes695.json（39 套），双色渐变 + 关键字标签
     四种模式 = Modern / Wurst / Classic / Creida（原作 Interface 设置 Mode）

   本段把这套视觉复刻到 ErosClient 的 canvas 2D 皮肤体系：不加载 3.1MB wasm，
   但模式、主题、分类、搜索、设置编辑与开关交互全部对齐原作行为。源码与 wasm
   资源完整保留在 erosclient-unified/vendor/rise/ 供核对与二次开发。

   与 ClickGui 主体、其它皮肤同处 __erosclientStartUI 作用域，复用
   ctx/S/W/H/K/CX/CY/rgb/clamp/MODS/BY_CAT/CATS/getMod/setModuleOn/uiSetOpen/
   modName/EROSCLIENT_MOBILE 等。全中文显示走 modName() 与 CAT_CN。
   ═══════════════════════════════════════════════════════════════════════════ */
try {

/* Rise 原作主题表（themes695.json 全 39 套，c=渐变色对/三色，k=关键字标签） */
const RISE_THEMES = [
  {id:'AUBERGINE',n:'茄紫',c:[[170,7,107],[97,4,95]],k:['紫','红']},
  {id:'AQUA',n:'水青',c:[[185,250,255],[79,199,200]],k:['青']},
  {id:'BANANA',n:'香蕉',c:[[253,236,177],[255,255,255]],k:['黄']},
  {id:'BLEND',n:'交融',c:[[71,148,253],[71,253,160]],k:['青','绿']},
  {id:'BLOSSOM',n:'绽放',c:[[226,208,249],[49,119,115]],k:['粉','灰']},
  {id:'BUBBLEGUM',n:'泡泡糖',c:[[243,145,216],[152,165,243]],k:['粉','紫']},
  {id:'CANDY_CANE',n:'拐杖糖',c:[[255,0,0],[255,255,255]],k:['红']},
  {id:'CHERRY',n:'樱桃',c:[[187,55,125],[251,211,233]],k:['红','紫','粉']},
  {id:'CHRISTMAS',n:'圣诞',c:[[255,64,64],[255,255,255],[64,255,64]],k:['红','绿']},
  {id:'CORAL',n:'珊瑚',c:[[244,168,150],[52,133,151]],k:['粉','橙','深蓝']},
  {id:'DIGITAL_HORIZON',n:'数字地平线',c:[[95,195,228],[229,93,135]],k:['青','红','粉']},
  {id:'EXPRESS',n:'表达',c:[[173,83,137],[60,16,83]],k:['紫','粉']},
  {id:'LIME_WATER',n:'青柠水',c:[[18,255,247],[179,255,171]],k:['青','绿']},
  {id:'LUSH',n:'繁茂',c:[[168,224,99],[86,171,47]],k:['绿','深绿']},
  {id:'HALOGEN',n:'卤素',c:[[255,65,108],[255,75,43]],k:['红','橙']},
  {id:'HYPER',n:'超频',c:[[236,110,173],[52,148,230]],k:['粉','深蓝','青']},
  {id:'MAGIC',n:'魔法',c:[[74,0,224],[142,45,226]],k:['深蓝','紫']},
  {id:'MAY',n:'五月',c:[[238,79,238],[253,219,245]],k:['粉','紫']},
  {id:'ORANGE_JUICE',n:'橙汁',c:[[252,74,26],[247,183,51]],k:['橙','黄']},
  {id:'PASTEL',n:'柔和',c:[[243,155,178],[207,196,243]],k:['粉']},
  {id:'PUMPKIN',n:'南瓜',c:[[241,166,98],[255,216,169],[227,139,42]],k:['橙']},
  {id:'SATIN',n:'缎面',c:[[215,60,67],[140,23,39]],k:['红']},
  {id:'SNOWY_SKY',n:'雪空',c:[[1,171,179],[234,234,234],[18,232,232]],k:['青','灰']},
  {id:'STEEL_FADE',n:'钢灰',c:[[66,134,244],[55,59,68]],k:['深蓝','灰']},
  {id:'SUNDAE',n:'圣代',c:[[206,74,126],[122,44,77]],k:['粉','紫','红']},
  {id:'SUNKIST',n:'阳光',c:[[242,201,76],[242,153,74]],k:['黄','橙']},
  {id:'WATER',n:'水',c:[[12,232,199],[12,163,232]],k:['青','深蓝']},
  {id:'LEGACY',n:'传承',c:[[112,206,255],[112,206,255]],k:['青','深蓝']},
  {id:'WINTER',n:'冬日',c:[[255,255,255],[255,255,255]],k:['灰']},
  {id:'PEONY',n:'牡丹',c:[[226,208,249],[207,171,255]],k:['粉','灰']},
  {id:'SHADOW',n:'影',c:[[97,131,255],[206,212,255]],k:['青']},
  {id:'WOOD',n:'木',c:[[79,109,81],[170,139,87],[240,235,206]],k:['深绿']},
  {id:'CREIDA',n:'Creida',c:[[78,82,112],[78,82,112]],k:['灰']},
  {id:'CREIDA_TWO',n:'Creida 二',c:[[154,202,235],[127,187,230]],k:['灰']},
  {id:'GOTHIC',n:'哥特',c:[[31,30,30],[196,190,190]],k:['灰']},
  {id:'SEN',n:'Rue',c:[[234,118,176],[31,30,30]],k:['粉']},
  {id:'PURPLE',n:'紫',c:[[82,67,145],[82,67,145]],k:[]},
  {id:'ROSE',n:'玫瑰',c:[[255,120,160],[200,40,90]],k:['粉','红']},
  {id:'MINT',n:'薄荷',c:[[120,240,200],[40,180,160]],k:['青','绿']}
];
/* 侧栏：Rise 原作 10 类；本客户端 6 类映射到原作类别名，额外给搜索/主题页 */
const RISE_CATS = [
  {key:'SEARCH',label:'搜索'},
  {key:'Combat',label:'战斗'},
  {key:'Movement',label:'移动'},
  {key:'Player',label:'玩家'},
  {key:'Visual',label:'视觉'},
  {key:'Misc',label:'杂项'},
  {key:'Sandbox',label:'沙盒'},
  {key:'THEME',label:'主题'}
];
const CAT_CN = {Combat:'战斗',Movement:'移动',Player:'玩家',Visual:'视觉',Misc:'杂项',Sandbox:'沙盒'};
const RISE_MODES = ['Modern','Wurst','Classic','Creida'];
const MODE_CN = {Modern:'现代',Wurst:'Wurst',Classic:'经典',Creida:'Creida'};

const RST = {
  cat:1, open:{}, search:'', theme:3, filter:-1, mode:0,
  scroll:0, sE:0, drag:null, inited:false, map:new Map(), anim:1
};

function risePal() {
  const t = RISE_THEMES[RST.theme] || RISE_THEMES[0];
  const mode = RISE_MODES[RST.mode] || 'Modern';
  const p = {
    acc: t.c[0], acc2: t.c[t.c.length - 1],
    text: [240,240,244], dim: [160,162,172],
    line: [255,255,255], bg: [16,17,22], panel: [26,27,34], field: [36,38,48]
  };
  if (mode === 'Wurst') { p.bg=[20,22,20]; p.panel=[30,33,29]; p.field=[42,46,40]; p.text=[225,235,220]; p.dim=[150,165,145]; }
  if (mode === 'Classic') { p.bg=[12,12,16]; p.panel=[22,22,28]; p.acc=[255,80,160]; p.acc2=[120,180,255]; }
  if (mode === 'Creida') { p.bg=[30,31,38]; p.panel=[42,44,52]; p.acc=[78,82,112]; p.acc2=[78,82,112]; }
  return p;
}
function riseFont(px, bold) {
  ctx.font = (bold?'700 ':'400 ') + Math.round(px*100)/100 + 'px "Product Sans","Segoe UI","Microsoft YaHei",sans-serif';
  ctx.textBaseline='top'; ctx.textAlign='left';
}
function riseW(s,px,b){ riseFont(px,b); return ctx.measureText(String(s)).width; }
function riseT(x,y,s,c,a,b,px,maxW){
  if(s===undefined||s===null||s===''||a<=0.004)return;
  riseFont(px,b);
  let z=String(s);
  if(maxW&&ctx.measureText(z).width>maxW){while(z.length>1&&ctx.measureText(z+'…').width>maxW)z=z.slice(0,-1);z+='…';}
  ctx.globalAlpha=clamp(a,0,1); ctx.fillStyle=rgb(c,1);
  ctx.fillText(z,Math.round(x*2)/2,Math.round(y*2)/2); ctx.globalAlpha=1;
}
function riseRR(x,y,w,h,r){
  if(w<0){x+=w;w=-w;} if(h<0){y+=h;h=-h;}
  r=Math.max(0,Math.min(r,w/2,h/2));
  ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);
  ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);
  ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();
}
function riseFill(x,y,w,h,r,c,a){if(w<=0||h<=0||a<=0.002)return;riseRR(x,y,w,h,r);ctx.fillStyle=rgb(c,a);ctx.fill();}
function riseStroke(x,y,w,h,r,c,a,lw){if(w<=0||h<=0||a<=0.002)return;riseRR(x,y,w,h,r);ctx.strokeStyle=rgb(c,a);ctx.lineWidth=lw||1;ctx.stroke();}
function riseGrad(x,y,w,h,r,c1,c2,a){
  if(w<=0||h<=0||a<=0.002)return;
  riseRR(x,y,w,h,r);
  const g=ctx.createLinearGradient(x,y,x+w,y+h);
  g.addColorStop(0,rgb(c1,a));g.addColorStop(1,rgb(c2,a));
  ctx.fillStyle=g;ctx.fill();
}
function riseHit(mx,my,x,y,w,h){return mx>=x&&mx<=x+w&&my>=y&&my<=y+h;}
function riseAnim(k,t,dt,rate){
  const c=RST.map.has(k)?RST.map.get(k):t;
  const n=c+(t-c)*(1-Math.exp(-(rate||14)*Math.min(0.05,dt||0.016)));
  RST.map.set(k,n);return n;
}
function riseCatMods(key){
  if(key==='SEARCH'){
    const q=(RST.search||'').trim().toLowerCase();
    if(!q)return [];
    return MODS.filter(m=>{
      const n=String(modName(m)||'').toLowerCase();
      const en=String(m.name||'').toLowerCase();
      return n.includes(q)||en.includes(q);
    });
  }
  const i=CATS.indexOf(key);
  if(i<0)return [];
  return BY_CAT[i]||[];
}
function riseVal(s){
  if(!s)return '';
  if(s.t==='b')return s.v?'开':'关';
  if(s.t==='n')return Number(s.v).toFixed(Number(s.step)<1?1:0);
  if(s.t==='e'&&s.vals)return s.vals[s.v]||'';
  if(s.t==='s')return String(s.v||'');
  if(s.t==='c'&&Array.isArray(s.v))return '#'+s.v.slice(0,3).map(x=>('0'+Math.round(x).toString(16)).slice(-2)).join('');
  return '…';
}

function drawRiseClickGui(a,dt){
  dt=Math.min(0.05,dt||0.016);
  const cg=getMod('ClickGui'); if(!cg)return;
  const mob=(typeof EROSCLIENT_MOBILE!=='undefined')&&EROSCLIENT_MOBILE;
  const pal=risePal();
  // Rise 设计画布，整体缩放铺满视口（与 Rise 原作 416x338 等比）
  const DW=mob?560:760, DH=mob?760:520;
  const scale=Math.min((W*0.94)/DW,(H*0.90)/DH,1.35)*Math.max(0.0001,S.inScale);
  const cx=(W-DW*scale)/2, cy=(H-DH*scale)/2;
  const X=(v)=>cx+v*scale, Y=(v)=>cy+v*scale, Z=(v)=>v*scale;
  const mx=S.mx,my=S.my;
  ctx.save();
  ctx.globalAlpha=clamp(a,0,1);
  // 主面板
  riseFill(X(0),Y(0),Z(DW),Z(DH),Z(12),pal.bg,0.96);
  riseStroke(X(0),Y(0),Z(DW),Z(DH),Z(12),pal.line,0.10,1);
  // 标题栏：渐变条 + 品牌
  riseGrad(X(0),Y(0),Z(DW),Z(3),Z(12),pal.acc,pal.acc2,0.95);
  riseT(X(16),Y(12),'Eros',pal.text,1,true,13*scale);
  riseT(X(56),Y(13),MODE_CN[RISE_MODES[RST.mode]]||'现代',pal.dim,0.85,false,9*scale);
  // 侧栏
  const SW=100, sh=DH-30;
  riseFill(X(6),Y(26),Z(SW-8),Z(sh),Z(8),pal.panel,0.75);
  let sy=Y(34);
  for(let i=0;i<RISE_CATS.length;i++){
    const c=RISE_CATS[i], on=RST.cat===i;
    const h=Z(26), yy=sy+i*h;
    if(riseHit(mx,my,X(6),yy,Z(SW-8),h)){
      riseFill(X(8),yy+Z(1),Z(SW-12),h-Z(2),Z(6),pal.acc,on?0.30:0.14);
    }
    if(on){riseFill(X(8),yy+Z(1),Z(2.5),h-Z(2),Z(1),pal.acc,1);}
    riseT(X(15),yy+Z(7),c.label,on?pal.acc:pal.text,on?1:0.75,on,9.4*scale,Z(SW-28));
  }
  // 搜索框
  if(RST.cat===0){
    riseFill(X(112),Y(26),Z(DW-124),Z(28),Z(6),pal.field,0.85);
    riseT(X(119),Y(33),RST.search||'输入模块名 / 英文名…',RST.search?pal.text:pal.dim,1,false,9*scale,Z(DW-145));
  }
  // 内容区裁剪
  const bx=X(112),by=Y(RST.cat===0?62:30),bw=Z(DW-124),bh=Z(DH-(RST.cat===0?76:44));
  ctx.save();
  riseRR(bx,by,bw,bh,Z(8)); ctx.clip();
  let mods=[];
  if(RST.cat===RISE_CATS.length-1){
    // 主题页：39 套主题 + 4 模式，点击切换
    const cols=3, cw=(bw-Z(16))/cols;
    for(let i=0;i<RISE_THEMES.length;i++){
      const t=RISE_THEMES[i];
      const col=i%cols,row=Math.floor(i/cols);
      const x=bx+Z(8)+col*cw, y=by+Z(8)+row*Z(46)-Z(RST.scroll);
      if(y>by+bh||y+Z(42)<by)continue;
      const on=RST.theme===i;
      riseFill(x,y,cw-Z(6),Z(40),Z(6),t.c[0],on?0.95:0.55);
      riseGrad(x,y,cw-Z(6),Z(6),Z(6),t.c[0],t.c[t.c.length-1],1);
      riseT(x+Z(6),y+Z(13),t.n,[255,255,255],1,true,9*scale,cw-Z(18));
      if(riseHit(mx,my,x,y,cw-Z(6),Z(40))&&S.clicked[0]){
        RST.theme=i;
      }
    }
    // 模式切换：主题页顶部一行
    for(let i=0;i<RISE_MODES.length;i++){
      const x=bx+Z(8)+i*Z(80),y=by+Z(8)+Math.ceil(RISE_THEMES.length/3)*Z(46)-Z(RST.scroll);
      riseFill(x,y,Z(76),Z(30),Z(6),pal.field,RST.mode===i?0.95:0.6);
      riseT(x+Z(8),y+Z(9),MODE_CN[RISE_MODES[i]],RST.mode===i?pal.acc:pal.text,1,false,9*scale);
      if(riseHit(mx,my,x,y,Z(76),Z(30))&&S.clicked[0])RST.mode=i;
    }
    RST.scroll=clamp(RST.scroll,0,Math.max(0,Math.ceil(RISE_THEMES.length/3)*Z(46)+Z(46)-bh));
  } else {
    mods=riseCatMods(RISE_CATS[RST.cat].key);
    let ry=by+Z(6)-Z(RST.scroll);
    for(let i=0;i<mods.length;i++){
      const m=mods[i];
      const h=Z(25), open=!!RST.open[m.name];
      const x=bx+Z(6), w=bw-Z(12);
      // 卡片
      riseFill(x,ry,w,h, Z(5), m.on?pal.acc:pal.field, m.on?0.30:0.55);
      riseStroke(x,ry,w,h,Z(5),m.on?pal.acc:pal.line,m.on?0.55:0.07,1);
      // 开关
      const swX=x+w-Z(32), swY=ry+Z(6), swW=Z(22), swH=Z(13);
      const t=riseAnim('sw|'+m.name,m.on?1:0,dt,12);
      riseFill(swX,swY,swW,swH,swH/2,m.on?pal.acc:[120,124,136],0.9);
      ctx.beginPath();
      ctx.arc(swX+swH/2+(swW-swH)*t,swY+swH/2,swH/2-Z(1.5),0,Math.PI*2);
      ctx.fillStyle=rgb([255,255,255],1);ctx.fill();
      // 名字（中文）
      riseT(x+Z(9),ry+Z(6),modName(m),m.on?pal.text:pal.dim,1,m.on,9.4*scale,w-Z(52));
      // 点击：开关区域 / 卡片区域展开
      if(riseHit(mx,my,swX,swY,swW,swH)&&S.clicked[0]){
        try{setModuleOn(m,!m.on);}catch(_){m.on=!m.on;}
      } else if(riseHit(mx,my,x,ry,w,h)&&S.clicked[0]){
        RST.open[m.name]=!RST.open[m.name];
      }
      ry+=h;
      // 设置展开
      if(open){
        const ss=(m.settings||[]).filter(s=>s.vis!==false&&s.n!=='Visible');
        for(let si=0;si<ss.length;si++){
          const s=ss[si], sh2=Z(22);
          riseFill(x+Z(6),ry,w-Z(12),sh2,Z(4),pal.field,0.42);
          riseT(x+Z(12),ry+Z(5),s.n||'',pal.dim,1,false,8.2*scale,(w-Z(24))*0.5);
          const vx=x+w-Z(16)-riseW(riseVal(s),8.2*scale,false);
          riseT(vx,ry+Z(5),riseVal(s),pal.acc,1,true,8.2*scale,Z(80));
          if(riseHit(mx,my,x+Z(6),ry,w-Z(12),sh2)&&S.clicked[0]){
            if(s.t==='b')s.v=s.v?0:1;
            else if(s.t==='e'&&s.vals)s.v=(Number(s.v)+1)%s.vals.length;
            else if(s.t==='n'){
              const min=Number(s.min)||0,max=Number(s.max)||1,step=Number(s.step)||0.01;
              let v=Number(s.v)+(S.clicked[1]?-step:step);
              s.v=clamp(Math.round(v/step)*step,min,max);
            } else if(s.t==='s'&&typeof prompt==='function'){
              const nv=prompt(s.n,String(s.v||'')); if(nv!==null)s.v=nv;
            }
          }
          ry+=sh2+Z(2);
        }
      }
      ry+=Z(4);
    }
    const total=ry-by+Z(RST.scroll);
    RST.scroll=clamp(RST.scroll,0,Math.max(0,total-bh));
  }
  ctx.restore();
  // 滚动条
  const maxS=Math.max(1,(RST.cat===RISE_CATS.length-1)?Math.ceil(RISE_THEMES.length/3)*Z(46)+Z(46)-bh:(mods.length*Z(31)-bh));
  const th=Math.max(Z(24),bh*(bh/(bh+maxS)));
  const ty=by+(bh-th)*(RST.scroll/maxS);
  riseFill(bx+bw-Z(4),ty,Z(3),th,Z(1.5),pal.acc,0.65);
  // 底栏提示
  riseT(X(120),Y(DH-20),'左键开关 / 展开 · 右键减少数值 · 滚轮滚动',pal.dim,0.7,false,8*scale);
  ctx.restore();

  // 暴露给输入层与诊断
  try{
    window.__erosRiseDragBusy=function(){return false;};
    window.__erosRiseScrollBy=function(d){RST.scroll=clamp(RST.scroll+d,-DH,DH);};
    window.__erosclientRise={
      report:function(){
        return {style:'Rise',mode:RISE_MODES[RST.mode],theme:RISE_THEMES[RST.theme]?RISE_THEMES[RST.theme].id:'?',
          cat:RISE_CATS[RST.cat].label,search:RST.search,mods:(riseCatMods(RISE_CATS[RST.cat].key)||[]).length};
      },
      setTheme:function(i){RST.theme=((Number(i)|0)%RISE_THEMES.length+RISE_THEMES.length)%RISE_THEMES.length;},
      setMode:function(i){RST.mode=((Number(i)|0)%RISE_MODES.length+RISE_MODES.length)%RISE_MODES.length;},
      themes:RISE_THEMES.map(t=>({id:t.id,n:t.n})),modes:RISE_MODES.slice()
    };
  }catch(_){}
}
window.__erosRiseStyle='Rise';
} catch (_e) {
  try{window.__SX_FAIL.push('modules/Visual/SkinRise.js');}catch(_){}
  try{__SX_ERRS.push('SEG@modules/Visual/SkinRise.js: '+(_e&&_e.message));}catch(_){}
}
