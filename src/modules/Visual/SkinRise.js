;window.__SXSEG='modules/Visual/SkinRise.js';
/* ═══════════════════════════════════════════════════════════════════════════
   ClickGui — Rise 风格（github.com/LoHJG/rise-potatoepic v2.0.0 忠实复刻）

   视觉规格逐值取自上游 rise/src/app.js 与 rise/src/interface.js：
     PW=416 PH=338 PR=12 面板圆角 SB=100 侧栏宽 BGC=[23,26,33] SECC=[18,20,25]
     侧栏 9 圈同心圆（圆心 (SB,PH/2)，半径 l*25，主题色 1/255）
     标题 Rise 32px + 6.9.5 16px；分类 y=45.5+i*19.5，图标 17px + 文字 16px
     模块行 x=108 w=283 h=38，黑 50/255 圆角 6，名字 20px 描述 15px
     控件：布尔 5x5 圆角 2.5、模式 "name: value"、数值 100px 滑轨 + 5x5 滑块
     搜索框居中 x=SB+(PW-SB)/2 y=17；滚动条 x=PW-4 宽 1 白 60/255
     主题页：颜色筛选 5 列 chip、主题卡 3 列（渐变 30px + 名字 16px）
     语言页：7 语言行高 46；脚本页：配置卡 86x86 step 96.45
     动画：EXPO 300ms 开合、catAnim 200ms、行高 EXPO、切类 flash 400ms

   本段在 canvas 2D 上复刻这套语言，不加载 3.1MB wasm；中文显示走 modName()
   与 CAT_CN，内部 id/存储键保持英文。全中文、移动端门控、桌面零副作用不变。
   上游源码与 wasm 资源保留在 erosclient-unified/vendor/rise/ 供核对。
   ═══════════════════════════════════════════════════════════════════════════ */
try {

/* 上游 themes695.json 全 39 套（id / 中文名 / 真实渐变色 / 关键字标签） */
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
  {id:'TEST',n:'彩虹',c:[[255,0,0],[0,255,0],[0,0,255]],k:['红','绿','深蓝'],rb:1},
  {id:'NORD',n:'北欧',c:[[143,188,187],[163,190,140],[236,239,244]],k:['青','绿','灰']}
];
/* 上游 keycolors.json 的 10 个筛选色，中文标签 */
const RISE_KC=[
  {n:'红',c:[255,50,50]},{n:'橙',c:[255,128,50]},{n:'黄',c:[255,255,50]},
  {n:'黄绿',c:[128,255,50]},{n:'深绿',c:[50,128,50]},{n:'青',c:[50,200,255]},
  {n:'深蓝',c:[50,100,200]},{n:'紫',c:[128,50,255]},{n:'粉',c:[255,128,255]},
  {n:'灰',c:[100,100,110]}
];
/* 上游 CATS 10 类；本地 6 类 + 搜索/脚本/主题/语言四页 */
const RISE_CATS=[
  {key:'SEARCH',label:'搜索',ic:'⌕'},
  {key:'Combat',label:'战斗',ic:'⚔'},
  {key:'Movement',label:'移动',ic:'➤'},
  {key:'Player',label:'玩家',ic:'☻'},
  {key:'Visual',label:'视觉',ic:'◈'},
  {key:'Misc',label:'杂项',ic:'✦'},
  {key:'Sandbox',label:'沙盒',ic:'☽'},
  {key:'SCRIPT',label:'脚本',ic:'≡'},
  {key:'THEME',label:'主题',ic:'◐'},
  {key:'LANGUAGE',label:'语言',ic:'文'},
  {key:'Client',label:'客户端',ic:'▤'}
];
const CAT_CN={Combat:'战斗',Movement:'移动',Player:'玩家',Visual:'视觉',Misc:'杂项',Sandbox:'沙盒',Client:'客户端'};
const RISE_MODES=['Modern','Wurst','Classic','Creida'];
const MODE_CN={Modern:'现代',Wurst:'Wurst',Classic:'经典',Creida:'Creida'};
const RISE_LANGS=[
  ['en_US','English (United States)','英语（美国）'],
  ['fr_FR','French (France)','法语（法国）'],
  ['es_ES','Spanish (Spain)','西班牙语（西班牙）'],
  ['sv_SE','Swedish (Sweden)','瑞典语（瑞典）'],
  ['pl_PL','Polish (Poland)','波兰语（波兰）'],
  ['ru_RU','Russian (Russia)','俄语（俄罗斯）'],
  ['zh_ZH','Chinese (China)','简体中文']
];
/* 上游设计常量（app.js L137-138 / L682-686） */
const RISE={PW:416,PH:338,PR:12,SB:100,BGC:[23,26,33],SECC:[18,20,25],GRAY:[204,204,204],G170:[170,170,170]};
const EXPO=x=>x>=1?1:1-Math.pow(2,-10*x);
const QINT=x=>x>=1?1:1-Math.pow(1-x,5);
const RST={
  cat:0, query:'', theme:3, filter:-1, mode:0, lang:6,
  open:Object.create(null), map:new Map(),
  scroll:0,scrollT:0,maxScroll:0, tScroll:0,tScrollT:0,tMax:0,
  ox:0,oy:0, drag:null, dragVal:null, flash:0, prev:null,
  edit:null, editSearch:false, rowH:new Map(), thA:new Map(),
  chA:RISE_KC.map(()=>1), ba:RISE_KC.map(()=>0), selT:3, slA:0,
  hoverRow:'', inited:false, lastT:0, dragBusy:false
};

function riseMix(a,b,t){return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];}
function riseHSB(h,s,v){const i=Math.floor(h*6),f=h*6-i,p=v*(1-s),q=v*(1-f*s),t=v*(1-(1-f)*s);const r=[[v,t,p],[q,v,p],[p,v,t],[p,q,v],[t,p,v],[v,p,q]][i%6];return [r[0]*255,r[1]*255,r[2]*255];}
function riseAcc(y){
  const t=RISE_THEMES[RST.theme]||RISE_THEMES[0];
  if(t.rb)return riseHSB((Math.ceil((performance.now()+(y||0)*10)/10)%360)/360,0.6,1);
  const c=t.c,f=Math.sin(performance.now()/600+(y||0)*0.06)*0.5+0.5;
  if(c.length>=3)return f<=0.5?riseMix(c[1],c[0],f*2):riseMix(c[2],c[1],(f-0.5)*2);
  return riseMix(c[0],c[1],f);
}
const riseDk=c=>[c[0]*0.7,c[1]*0.7,c[2]*0.7];
function riseFont(px,b){ctx.font=(b?'700 ':'400 ')+Math.round(px*100)/100+'px "Product Sans","Segoe UI","Microsoft YaHei",sans-serif';ctx.textBaseline='top';ctx.textAlign='left';}
function riseW(s,px,b){riseFont(px,b);return ctx.measureText(String(s)).width;}
function riseT(x,y,s,c,a,b,px,maxW){
  if(s===undefined||s===null||s===''||a<=0.004)return;
  riseFont(px,b);
  let z=String(s);
  if(maxW&&ctx.measureText(z).width>maxW){while(z.length>1&&ctx.measureText(z+'…').width>maxW)z=z.slice(0,-1);z+='…';}
  ctx.globalAlpha=clamp(a,0,1);ctx.fillStyle=rgb(c,1);
  ctx.fillText(z,Math.round(x*2)/2,Math.round(y*2)/2);ctx.globalAlpha=1;
}
function risePath(x,y,w,h,r,f){
  r=Math.max(0,Math.min(r,w/2,h/2));
  const tl=f&(1<<3),tr=f&(1<<2),br=f&(1<<1),bl=f&1;
  ctx.beginPath();
  ctx.moveTo(x+(tl?r:0),y);ctx.lineTo(x+w-(tr?r:0),y);
  if(tr)ctx.quadraticCurveTo(x+w,y,x+w,y+r); else ctx.lineTo(x+w,y);
  ctx.lineTo(x+w,y+h-(br?r:0));
  if(br)ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h); else ctx.lineTo(x+w,y+h);
  ctx.lineTo(x+(bl?r:0),y+h);
  if(bl)ctx.quadraticCurveTo(x,y+h,x,y+h-r); else ctx.lineTo(x,y+h);
  ctx.lineTo(x,y+(tl?r:0));
  if(tl)ctx.quadraticCurveTo(x,y,x+r,y); else ctx.lineTo(x,y);
  ctx.closePath();
}
function riseRR(x,y,w,h,r){risePath(x,y,w,h,r,15);}
function riseFill(x,y,w,h,r,c,a,f){if(w<=0||h<=0||a<=0.002)return;risePath(x,y,w,h,r,f===undefined?15:f);ctx.fillStyle=rgb(c,a);ctx.fill();}
function riseStroke(x,y,w,h,r,c,a,lw){if(w<=0||h<=0||a<=0.002)return;riseRR(x,y,w,h,r);ctx.strokeStyle=rgb(c,a);ctx.lineWidth=lw||1;ctx.stroke();}
function riseGrad(x,y,w,h,r,c1,c2,a){
  if(w<=0||h<=0||a<=0.002)return;
  riseRR(x,y,w,h,r);const g=ctx.createLinearGradient(x,y,x+w,y);
  g.addColorStop(0,rgb(c1,a));g.addColorStop(1,rgb(c2,a));ctx.fillStyle=g;ctx.fill();
}
function riseGlow(x,y,w,h,r,c,a){
  if(w<=0||h<=0||a<=0.004)return;
  ctx.save();ctx.shadowColor=rgb(c,1);ctx.shadowBlur=Math.max(4,Math.min(16,h*0.7));
  riseFill(x,y,w,h,r,c,a);ctx.restore();
}
function riseHit(mx,my,x,y,w,h){return mx>=x&&mx<=x+w&&my>=y&&my<=y+h;}
function riseAnim(k,t,dt,rate){
  const c=RST.map.has(k)?RST.map.get(k):t;
  const n=c+(t-c)*(1-Math.exp(-Math.max(0.001,rate||14)*Math.min(0.05,dt||0.016)));
  RST.map.set(k,n);return n;
}
function riseVal(s){
  if(!s)return '';
  const t=s.t;
  if(t==='b')return s.v?'开':'关';
  if(t==='n')return (Number.isFinite(s.v)?s.v:0).toFixed(Number(s.step)<1?1:0);
  if(t==='e'&&s.vals)return s.vals[s.v]||'';
  if(t==='s')return String(s.v||'');
  if(t==='c'&&Array.isArray(s.v))return '#'+s.v.slice(0,3).map(x=>('0'+Math.round(x).toString(16)).slice(-2)).join('');
  return '…';
}
function riseRowMods(key){
  if(key==='SEARCH'){
    const q=String(RST.query||window.__erosSearchQuery&&window.__erosSearchQuery()||'').trim().toLowerCase();
    if(!q)return [];
    return MODS.filter(m=>{
      const n=String(modName(m)||'').toLowerCase(),en=String(m.name||'').toLowerCase();
      return n.indexOf(q)>=0||en.indexOf(q)>=0||(m.__erosHay&&m.__erosHay.indexOf(q)>=0);
    });
  }
  const i=CATS.indexOf(key);
  return i<0?[]:(BY_CAT[i]||[]);
}
/* RST.cat 是 RISE_CATS 的数字索引：0 搜索 / 7 脚本 / 8 主题 / 9 语言 */
function riseKind(){return RST.cat===0?'search':RST.cat===8?'theme':RST.cat===9?'lang':RST.cat===7?'script':'cat';}
/* 上游 vlay/vH/rowH：布尔/模式/数值/范围 14px，字符串 28px，缩进 hb=10 */
function riseVlay(m,y0){
  const out=[];let vy=y0+39;
  const ss=(m.settings||[]).filter(s=>s&&s.vis!==false&&s.n!=='Visible'&&s.t!=='c');
  for(const s of ss){
    const h=s.t==='s'?28:14;
    out.push({s,y:vy,h,ind:s.n&&/^(Title|Description)$/.test(s.n)?10:0});
    vy+=h;
  }
  return out;
}
function riseRowH(m){
  let s=0;for(const it of riseVlay(m,0))s+=it.h;
  return Math.max(37,38+s-1);
}
function riseCfgList(){
  try{
    const raw=JSON.parse(localStorage.getItem('erosclient.configs')||'{}');
    if(!raw||typeof raw!=='object')return [];
    return Object.keys(raw).map(n=>({name:n,at:Number(raw[n]&&raw[n].savedAt)||0})).sort((a,b)=>a.name.localeCompare(b.name));
  }catch(_){return [];}
}
/* 上游 setCat 在切到 THEME 时调用 themeSnap()：把可见主题卡的 x/y/op 瞬间定位，
   否则首帧动画从 0 开始，整页空白。 */
function riseThemeSnap(){
  const TWD=(RISE.PW-RISE.SB-29)/3,SB=RISE.SB;
  const vis=RISE_THEMES.filter(t=>RST.filter<0||(t.k||[]).indexOf(RISE_KC[RST.filter].n)>=0);
  RISE_THEMES.forEach(t=>{
    let a=RST.thA.get(t.id);
    if(!a){a={x:{v:0,t:0,el:999,ms:500},y:{v:0,t:0,el:999,ms:500},op:{v:255,t:255,el:999,ms:500}};RST.thA.set(t.id,a);}
    const j=vis.indexOf(t);
    if(j>=0){const p=themePlace(j,TWD,SB);a.x.v=a.x.t=p[0];a.y.v=a.y.t=p[1];a.op.v=a.op.t=255;}
    else a.op.v=a.op.t=0;
  });
  RISE_KC.forEach((_,i)=>{RST.chA[i]=RST.filter<0||RST.filter===i?1:0;RST.ba[i]=RST.filter===i?1:0;});
}
function riseSetCat(id){
  if(RST.cat===id)return;
  RST.prev={cat:RST.cat,mods:riseRowMods(RISE_CATS[RST.cat].key),scroll:RST.scroll};
  RST.flash=performance.now();RST.cat=id;
  RST.scroll=RST.scrollT=0;RST.tScroll=RST.tScrollT=0;
  if(id===8){RST.filter=-1;riseThemeSnap();}   // 8 = THEME
  RST.edit=null;RST.editSearch=id===0;         // 0 = SEARCH
}

/* 上游 keydown：搜索/数值/字符串就地编辑。仅面板开且 Rise 皮肤激活时拦截 */
if(!window.__erosRiseKeys){
  window.__erosRiseKeys=true;
  window.addEventListener('keydown',function(e){
    try{
      if(!window.__erosRiseActive||!RST||!RST.edit&&!RST.editSearch)return;
      if(e.key==='Escape'){RST.edit=null;RST.editSearch=false;e.preventDefault();return;}
      if(RST.edit){
        const ed=RST.edit;
        if(e.key==='Enter'){riseCommit(ed);RST.edit=null;e.preventDefault();return;}
        if(e.key==='Backspace'){ed.buf=ed.buf.slice(0,-1);e.preventDefault();return;}
        if(e.key.length===1&&!e.ctrlKey&&!e.metaKey&&e.altKey!==true){
          if(ed.t==='n'&&!/[0-9.\-]/.test(e.key)){e.preventDefault();return;}
          ed.buf+=e.key;e.preventDefault();
        }
        return;
      }
      if(RST.editSearch){
        if(e.key==='Backspace'){RST.query=RST.query.slice(0,-1);e.preventDefault();return;}
        if(e.key.length===1&&!e.ctrlKey&&!e.metaKey&&!/[A-Za-z0-9\u4e00-\u9fa5 ]/.test(e.key)===false){RST.query+=e.key;e.preventDefault();}
      }
    }catch(_){}
  },true);
}
function riseCommit(ed){
  if(!ed||!ed.s)return;
  const s=ed.s;
  if(ed.t==='s'){s.v=ed.buf;return;}
  const v=parseFloat(ed.buf);
  if(!isFinite(v))return;
  const mn=Number.isFinite(+s.min)?+s.min:0,mx=Number.isFinite(+s.max)?+s.max:100;
  s.v=clamp(v,mn,mx);
}

function drawRiseClickGui(a,dt){
  dt=Math.min(0.05,dt||0.016);
  if(!getMod('ClickGui'))return;
  const mob=(typeof EROSCLIENT_MOBILE!=='undefined')&&EROSCLIENT_MOBILE;
  try{window.__erosRiseActive=true;}catch(_){}
  const PW=RISE.PW,PH=RISE.PH,SB=RISE.SB;
  const fit=Math.min((W-20)/PW,(H-20)/PH,mob?1.6:2.35);
  const sc=Math.max(0.2,fit)*Math.max(0.0001,Math.min(1,a*1.25));
  const ox=Math.round((W-PW*sc)/2+RST.ox),oy=Math.round((H-PH*sc)/2+RST.oy);
  const gx=(S.mx-ox)/sc,gy=(S.my-oy)/sc;
  GX_=gx;GY_=gy;TAP_=!!(S.clicked&&S.clicked[0]);RCLK_=!!(S.clicked&&S.clicked[2]);
  /* 侧栏分类命中先于模块行处理，避免被模块行的 TAP_DONE 吞掉 */
  if(TAP_&&gx>=0&&gx<=SB&&gy>=40&&gy<=40+RISE_CATS.length*19.5){
    const ci=clamp(Math.floor((gy-45.5+5)/19.5),0,RISE_CATS.length-1);
    const cy0=45.5+ci*19.5;
    if(gy>=cy0-5&&gy<=cy0+17&&gx<=70)riseSetCat(ci);
  }
  const clk=!!(S.clicked&&S.clicked[0]),rclk=!!(S.clicked&&S.clicked[2]);
  const dn=!!(S.down&&S.down[0]);
  const long=(typeof window._solLong==='function')&&window._solLong();
  const acc0=riseAcc(0);
  const k=riseKind();

  /* 拖拽标题栏（上游 p.y<=15） */
  if(clk&&riseHit(gx,gy,0,0,PW,15))RST.drag={sx:S.mx,sy:S.my,ox:RST.ox,oy:RST.oy};
  if(RST.drag&&dn){RST.ox=RST.drag.ox+(S.mx-RST.drag.sx);RST.oy=RST.drag.oy+(S.my-RST.drag.sy);RST.dragBusy=true;}
  if(!dn){RST.drag=null;RST.dragBusy=false;}
  try{window.__erosRiseDragBusy=function(){return !!RST.drag;};}catch(_){}

  ctx.save();
  ctx.globalAlpha=clamp(a,0,1);
  ctx.translate(ox,oy);ctx.scale(sc,sc);

  /* 上游 dropShadow：11 层柔和外阴影 */
  ctx.save();ctx.globalAlpha=clamp(a,0,1)*0.9;
  for(let f=9;f>=0;f-=0.5){
    const al=Math.max(0.5,(30-f*1.2)/5.5)/255;
    riseFill(-f/2,-f/2,PW+f,PH+f,RISE.PR*1.3,[0,0,0],al);
  }
  ctx.restore();
  /* 主面板 BGC 圆角 12 */
  riseFill(0,0,PW,PH,RISE.PR,RISE.BGC,254/255);

  ctx.save();
  riseRR(1,1,PW-2,PH-2,RISE.PR-1);ctx.clip();

  /* 上游 setCat 用 200ms 旧 rows 定格 + 200ms 淡入；canvas 版直接绘制新页，
     再叠 flash 覆盖层得到同样的转场观感（前一页内容不会空白）。 */
  if(RST.flash&&performance.now()-RST.flash>400)RST.flash=0;
  screen(k,dt,sc);

  /* 切类 flash 覆盖：200ms 淡出 + 200ms 淡入 */
  if(RST.flash){
    const el=performance.now()-RST.flash;
    if(el<=400){
      const inner=el<200?255-el*(255/200):(el-200)*(255/200);
      riseFill(0,0,PW,PH,RISE.PR,RISE.BGC,(255-Math.max(0,Math.min(255,inner)))/255*0.85);
    }
  }
  ctx.restore();

  /* 侧栏（上游 sidebar）：9 圈同心圆 + Rise 标题 + 10 分类 */
  riseSidebar(dt,acc0);

  /* 标题栏顶部微光：上游拖动区视觉提示 */
  riseFill(0,0,PW,1.5,0,acc0,0.55);
  ctx.restore();

  /* 诊断出口 */
  try{
    window.__erosRiseDragBusy=function(){return !!RST.drag;};
    window.__erosRiseScrollBy=function(d){
      const kk=riseKind();
      if(kk==='theme'||kk==='lang'||kk==='script')RST.tScrollT=clamp(RST.tScrollT+d*60,-(RST.tMax+30),30);
      else RST.scrollT=clamp(RST.scrollT+d*60,-(RST.maxScroll+30),30);
    };
    window.__erosclientRise={
      report:function(){
        return {style:'Rise',mode:RISE_MODES[RST.mode],theme:(RISE_THEMES[RST.theme]||{}).id,
          cat:RISE_CATS[RST.cat].label,kind:riseKind(),filter:RST.filter,search:RST.query,
          mods:riseRowMods(RISE_CATS[RST.cat].key).length,scroll:RST.scroll};
      },
      setTheme:function(i){RST.theme=((Number(i)|0)%RISE_THEMES.length+RISE_THEMES.length)%RISE_THEMES.length;RST.selT=RST.theme;},
      setMode:function(i){RST.mode=((Number(i)|0)%RISE_MODES.length+RISE_MODES.length)%RISE_MODES.length;},
      setCat:function(i){riseSetCat(clamp(Number(i)|0,0,RISE_CATS.length-1));},
      expand:function(name,on){RST.open[String(name)]=on!==false;},
      themes:RISE_THEMES.map(t=>({id:t.id,n:t.n})),modes:RISE_MODES.slice(),cats:RISE_CATS.map(c=>c.label)
    };
  }catch(_){}
}
window.__erosRiseStyle='Rise';

/* ───────────────────────── 侧栏 ───────────────────────── */
function riseSidebar(dt,acc0){
  const PW=RISE.PW,PH=RISE.PH,SB=RISE.SB;
  const a=1;
  risePath(0,0,SB,PH,RISE.PR,1<<3|1);ctx.fillStyle=rgb(RISE.SECC,a);ctx.fill();
  /* 上游 9 圈同心圆：圆心 (SB,PH/2)，半径 l*50/2，主题色 1/255 —— 极淡，只在侧栏隐约可见 */
  const cc=(RISE_THEMES[RST.theme]||RISE_THEMES[0]).c[0];
  ctx.save();
  risePath(0,0,SB,PH,RISE.PR,1<<3|1);ctx.clip();
  for(let l=0;l<=8;l++){
    ctx.beginPath();ctx.arc(SB,PH/2,l*50/2,0,Math.PI*2);
    ctx.fillStyle=rgb(cc,2/255);ctx.fill();
  }
  ctx.restore();
  /* 标题 Rise 32px + 6.9.5 16px */
  const ly=24.75-(0.6059*42)/2;
  riseT(14,ly+2,'Rise',[255,255,255],1,false,32);
  riseT(14+riseW('Rise',32)+0.4,ly,'6.9.5',cc,0.9,false,16);
  /* 分类：y=45.5+i*19.5，激活 dk(AP(y)) 背景 + 圆角 5 */
  const px=10;
  for(let i=0;i<RISE_CATS.length;i++){
    const c=RISE_CATS[i],y=45.5+i*19.5,act=RST.cat===i;
    const ca=riseAnim('cat'+i,act?255:0,dt,200);
    const lw=riseW(c.label,16),iw=riseW(c.ic,17,true);
    const pw=lw+8+iw+8,pa=ca/255;
    if(pa>0.004){
      riseGlow(px,y-5,pw,14,5,riseDk(riseAcc(y)),pa*0.55);
      riseFill(px,y-5.5,pw,15,5,riseDk(riseAcc(y)),pa);
    }
    const ix=px+ca/80+3;
    riseT(ix,y,c.ic,act?[255,255,255]:RISE.G170,Math.min(act?255:200,255)/255,true,17);
    riseT(ix+4+iw,y,c.label,act?[255,255,255]:RISE.G170,Math.min(act?255:200,255)/255,false,16);
  }
  if((S.clicked&&S.clicked[0])&&gxIn(S.mx,S.my)){
    /* 命中由 draw 末尾统一处理，这里只负责绘制 */
  }
}

/* ───────────────────────── 屏幕分发 ───────────────────────── */
function screen(k,dt,sc){
  if(k==='theme')themeScreen(dt);
  else if(k==='lang')langScreen();
  else if(k==='script')scriptScreen();
  else{
    drawRows(dt);
    if(k==='search')searchBox();
    scrollbar(k==='search'?35:7,RISE.PH-(k==='search'?42:14),-RST.scroll,RST.maxScroll);
  }
  if(k==='theme'||k==='lang'||k==='script')scrollbar(7,RISE.PH-14,-RST.tScroll,RST.tMax);
}

/* ───────────────────────── 模块列表 ───────────────────────── */
let RISE_ROWS=[];
function drawRows(dt){
  const k=riseKind(),PW=RISE.PW;
  const top=k==='search'?35:7;
  RISE_ROWS=[];
  let y=top+RST.scroll,total=0;
  const mods=riseRowMods(RISE_CATS[RST.cat].key);
  for(const m of mods){
    const hKey=m.name||'';
    const target=riseRowH(m);
    const hh=riseAnim('rh|'+hKey,RST.open[hKey]?target:38,dt,300);
    const al=riseAnim('ra|'+hKey,RST.open[hKey]?255:0,dt,RST.open[hKey]?150:300);
    const r={m,y,h:hh,al};RISE_ROWS.push(r);
    let vis=y+hh>0&&y<RISE.PH;
    if(vis)rowDraw(r,dt);
    y+=hh+7;total+=hh+7;
  }
  RST.maxScroll=Math.max(0,total-(k==='search'?RISE.PH-37:RISE.PH-7));
  RISE_SCROLL_CLAMP();
}
function RISE_SCROLL_CLAMP(){
  RST.scrollT=Math.min(0,Math.max(-RST.maxScroll,RST.scrollT));
  const ks=1-Math.pow(0.99,16);
  RST.scroll+=(RST.scrollT-RST.scroll)*ks;
}
function rowDraw(r,dt){
  const x=108,y=r.y,h=r.h,PW=RISE.PW,m=r.m,on=!!m.on;
  const name=modName(m)||m.name||'';
  const hov=G_HOVER(x,y,283,38);
  riseFill(x,y,283,h,6,[0,0,0],50/255);
  if(hov>0.01)riseFill(x,y,283,h,6,[0,0,0],hov/255);
  if(riseKind()==='search')riseT(x+riseW(name,20)+10,y+10,'('+(CAT_CN[m.cat]||m.cat||'')+')',[255,255,255],64/255,false,15);
  const col=on?riseAcc(y):[255,255,255];
  riseT(x+6,y+8,name,col,on?1:200/255,false,20,PW-x-90);
  riseT(x+6,y+25,String(m.desc||''),[255,255,255],70/255,false,15,PW-x-90);
  if(r.al<=1)return;
  const al=r.al/255;
  for(const it of riseVlay(m,y)){
    const s=it.s,vy=it.y,vx=x+6+it.ind,a=Math.max(al-(it.ind?40/255:0),0);
    if(a<=0.004)continue;
    const t=s.t;
    if(t==='b'){
      riseT(vx,vy,s.n,[255,255,255],(220/255)*a,false,16);
      const d0=vx+riseW(s.n,16)+3;
      riseFill(d0+2.5,vy,5,5,2.5,RISE.BGC,a);
      const sz=riseAnim('bx|'+(m.name||'')+'|'+s.n,s.v?5:0,dt,100);
      if(sz>0.2)riseFill(d0-sz/2+5,vy-sz/2+2.5,sz,sz,sz/2,RISE_THEMES[RST.theme].c[0],a);
      if((clkHit(vx-2,vy-4,riseW(s.n,16)+18,14))&&RISE_TAP()){s.v=s.v?0:1;RISE_TAP_DONE();}
    }else if(t==='e'&&s.vals){
      riseT(vx,vy,s.n+':',[255,255,255],(220/255)*a,false,16);
      riseT(vx+riseW(s.n+':',16)+2,vy,String(s.vals[s.v]||''),[255,255,255],(220/255)*a,false,16);
      if(clkHit(vx-2,vy-4,riseW(s.n,16)+riseW(String(s.vals[s.v]||''),16)+30,14)&&RISE_TAP()){
        s.v=((Number(s.v)||0)+(rclkHit()?-1:1)+s.vals.length)%s.vals.length;RISE_TAP_DONE();
      }
    }else if(t==='n'||t==='r'){
      const f=riseW(s.n,16)+7;
      riseT(vx,vy,s.n,[255,255,255],(220/255)*a,false,16);
      riseFill(vx+f,vy+1.5,100,2,1,RISE.BGC,a);
      const mn=Number.isFinite(+s.min)?+s.min:0,mx=Number.isFinite(+s.max)?+s.max:100,sp=(mx-mn)||1;
      const cur=t==='r'?(+s.v||mn):(+s.v||mn);
      const az=clamp((cur-mn)/sp,0,1)*100;
      riseFill(vx+f,vy+1.5,az,2,1,RISE_THEMES[RST.theme].c[0],a);
      riseFill(vx+f+az-2.5,vy,5,5,2.5,RISE_THEMES[RST.theme].c[0],a);
      const txt=RST.edit&&RST.edit.s===s?RST.edit.buf:(t==='n'?(Number.isFinite(s.v)?s.v:0).toFixed(Number(s.step)<1?1:0):String(s.v));
      riseT(vx+f+105,vy,txt,[255,255,255],a*(RST.edit&&RST.edit.s===s?0.5:1),false,16);
      if(clkHit(vx+f,vy-4,125,14)){
        if(RISE_TAP()){
          if(clkHit(vx+f+105,vy-4,22,14)){RST.edit={s,t,buf:String(s.v)};}
          else{const raw=(GX()-(vx+f))/100;const p=clamp(Number.isFinite(raw)?raw:0,0,1);
            s.v=(typeof snapSetting==='function')?snapSetting(mn+sp*p,mn,mx,(+s.step)>0?+s.step:0,s.v)
              :clamp(Number.isFinite(s.v)?Math.round((mn+sp*p)/((+s.step)||1))*((+s.step)||1):mn,mn,mx);}
          RISE_TAP_DONE();
        }
      }
    }else if(t==='s'){
      riseT(vx,vy,s.n,[255,255,255],(220/255)*a,false,16);
      riseT(vx,vy+14,RST.edit&&RST.edit.s===s?RST.edit.buf:String(s.v||''),[255,255,255],a*0.45,false,16);
      if(clkHit(vx-2,vy-4,283,34)&&RISE_TAP()){RST.edit={s,t,buf:String(s.v||'')};RISE_TAP_DONE();}
    }
  }
}

/* ───────────────────────── 搜索框 ───────────────────────── */
function searchBox(){
  const PW=RISE.PW,cx=RISE.SB+(PW-RISE.SB)/2,y=17;
  const q=RST.query||(typeof window.__erosSearchQuery==='function'?window.__erosSearchQuery():'');
  const fo=RST.editSearch;
  if(!q)riseT(cx-riseW('输入模块名 / 英文名…',20)/2,y,'输入模块名 / 英文名…',[255,255,255],fo?0.3:0.2,false,20);
  else riseT(cx-riseW(q,20)/2,y,q,[255,255,255],1,false,20);
  if(fo)riseT(cx+(q?riseW(q,20)/2:-riseW('输入模块名 / 英文名…',20)/2),y-1,'|',[255,255,255],(Math.sin(performance.now()/150)+1)/2,false,18);
}

/* ───────────────────────── 滚动条 ───────────────────────── */
function scrollbar(y0,hh,sc,mx){
  if(mx<=0.5)return;
  const th=Math.max(12,hh*hh/(hh+mx));
  const p=clamp(sc/mx,0,1);
  riseFill(RISE.PW-4,y0+(hh-th)*p,1,th,0.5,[255,255,255],60/255);
}

/* ───────────────────────── 主题页 ───────────────────────── */
function themeScreen(dt){
  const PW=RISE.PW,SB=RISE.SB,TWD=(PW-SB-29)/3,d7=(PW-SB-43)/5;
  const tip='点击颜色筛选主题，再次点击取消';
  riseT(PW-20-riseW(tip,16),20+RST.tScroll,tip,[255,255,255],128/255,false,16);
  const vis=()=>RISE_THEMES.filter(t=>RST.filter<0||(t.k||[]).indexOf(RISE_KC[RST.filter].n)>=0);
  RISE_THEMES.forEach(t=>{
    let aa=RST.thA.get(t.id);
    if(!aa){aa={x:{v:0,t:0,from:0,el:0,ms:500},y:{v:0,t:0,from:0,el:0,ms:500},op:{v:0,t:0,from:0,el:0,ms:500}};RST.thA.set(t.id,aa);}
    const j=vis().indexOf(t);
    if(j>=0){const p=themePlace(j,TWD,SB);thStep(aa.x,p[0],dt);thStep(aa.y,p[1],dt);thStep(aa.op,255,dt);}
    else{thStep(aa.op,0,dt);}
  });
  RISE_KC.forEach((kc,i)=>{
    const x=SB+7+(7+d7)*(i%5),y=44+RST.tScroll+Math.floor(i/5)*24;
    riseStepG(RST.chA,i,RST.filter<0||RST.filter===i?1:0,dt);
    riseStepG(RST.ba,i,RST.filter===i?1:0,dt);
    if(RST.ba[i]>0.004){
      riseGlow(x,y,d7,17,5,kc.c,RST.ba[i]*0.6);
      riseFill(x+0.5,y+0.5,d7-1,16,4,kc.c,RST.ba[i]);
    }
    riseFill(x,y,d7,17,5,[18,21,30],1);
    riseFill(x+0.5,y+0.5,d7-1,16,4,kc.c,1);
    const dim=1-RST.chA[i];
    if(dim>0.004)riseFill(x,y,d7,17,5,[25,25,25],dim*128/255);
    riseT(x+2,y+3,kc.n,[255,255,255],0.85,false,11);
    if(clkHit(x,y,d7,17)&&RISE_TAP()){RST.filter=RST.filter===i?-1:i;RISE_TAP_DONE();}
  });
  RISE_THEMES.forEach(t=>{
    const aa=RST.thA.get(t.id);if(!aa||aa.op.v<=0.5)return;
    const al=aa.op.v/255,x=aa.x.v,y=aa.y.v+RST.tScroll,act=RISE_THEMES[RST.theme]===t;
    const c=t.c.length>=3?[t.c[0],t.c[1],t.c[2]]:[t.c[0],t.c[1]];
    if(act){riseGlow(x,y,TWD,50,10,c[0],0.45*al);RST.slA=riseAnim('slA',1,dt,500);}else RST.slA=riseAnim('slA',0,dt,500);
    riseFill(x,y,TWD,50,10,act?[15,19,26]:[18,21,30],al);
    riseGrad(x,y,TWD,30,9,c[0],c[1],al);
    if(t.rb){const g=ctx.createLinearGradient(x,y,x+TWD,y);for(let i=0;i<6;i++)g.addColorStop(i/5,rgb(riseHSB(i/6,0.6,1),1));riseRR(x,y,TWD,30,9);ctx.fillStyle=g;ctx.fill();}
    riseFill(x,y+30,TWD,10,0,act?[15,19,26]:[18,21,30],al);
    riseT(x+TWD/2-riseW(t.n,16)/2,y+37,t.n,act?c[0]:[255,255,255],al,false,16);
    if(clkHit(x,y,TWD,50)&&RISE_TAP()){RST.theme=RISE_THEMES.indexOf(t);RST.selT=RST.theme;RISE_TAP_DONE();}
  });
  /* 界面模式（上游 Interface Mode）：主题页底部一排 */
  const my=104+Math.ceil(vis().length/3)*57+8+RST.tScroll;
  for(let i=0;i<RISE_MODES.length;i++){
    const x=SB+7+i*(TWD+7),on=RST.mode===i;
    riseFill(x,my,TWD,26,6,on?riseAcc(i*40):[18,21,30],on?0.55:0.85);
    riseT(x+TWD/2-riseW(MODE_CN[RISE_MODES[i]],16)/2,my+7,MODE_CN[RISE_MODES[i]],on?[255,255,255]:RISE.G170,1,false,16);
    if(clkHit(x,my,TWD,26)&&RISE_TAP()){RST.mode=i;RISE_TAP_DONE();}
  }
  RST.tMax=Math.max(0,57*Math.max(0,Math.ceil(vis().length/3)-3)+60);
  RISE_TSCROLL_CLAMP();
}
function themePlace(j,TWD,SB){return [SB+7+(7+TWD)*(j%3),104+Math.floor(j/3)*57];}
function thStep(o,t,dt){o.el=Math.min(o.ms,o.el+dt*1000);o.from=o.from===undefined?o.v:o.from;const p=o.ms<=0?1:o.el/o.ms;o.v=o.t===t?t:o.v+(t-o.v)*(1-Math.pow(1-Math.min(1,p),5));o.t=t;}
function riseStepG(arr,i,t,dt){arr[i]+=(t-arr[i])*(1-Math.pow(1-Math.min(1,dt*2),5));}

/* ───────────────────────── 语言页 ───────────────────────── */
function langScreen(){
  const SB=RISE.SB,PW=RISE.PH;
  RISE_LANGS.forEach((l,i)=>{
    const y=(i+1)*46+RST.tScroll;
    riseFill(SB+8,y,285,38,6,[0,0,0],50/255);
    const on=i===RST.lang;
    riseT(SB+18,y+9,l[1],on?riseAcc(0):[255,255,255],on?1:1,false,20);
    riseT(SB+18,y+24,l[2],[255,255,255],100/255,false,17);
    /* 国旗位：上游 15x15 贴图，这里用色块+首字代替，保持布局 */
    riseFill(SB+18+riseW(l[1],20)+25,y+5,15,15,3,on?riseAcc(0):RISE.G170,0.75);
    riseT(SB+20+riseW(l[1],20)+25,y+8,l[0].slice(0,1).toUpperCase(),[255,255,255],1,false,10);
    if(clkHit(SB+8,y,285,38)&&RISE_TAP()){RST.lang=i;RISE_TAP_DONE();}
  });
  RST.tMax=200;RISE_TSCROLL_CLAMP();
}
function RISE_TSCROLL_CLAMP(){
  RST.tScrollT=Math.min(0,Math.max(-RST.tMax,RST.tScrollT));
  const ks=1-Math.pow(0.99,16);RST.tScroll+=(RST.tScrollT-RST.tScroll)*ks;
}

/* ───────────────────────── 脚本 / 配置页 ───────────────────────── */
function scriptScreen(){
  const SB=RISE.SB,hx=SB+10,cw=86,stp=96.45;
  const cfgs=riseCfgList(),secs=[
    {title:'推荐配置',labels:[['Eros','默认配置'],['Rise','画质增强'],['LowEnd','性能优先']],cfg:false},
    {title:'我的配置',labels:cfgs.map(c=>[c.name,'点击加载']),cfg:true}
  ];
  let y=10+RST.tScroll;
  riseFill(hx,y,RISE.PW-SB-20,110,10,[0,0,0],100/255);y+=130;
  for(const s of secs){
    riseT(hx,y,s.title,[255,255,255],1,false,18);
    riseT(hx+riseW(s.title,18)+5,y,String(s.labels.length),RISE_THEMES[RST.theme].c[0],1,false,18);
    const cy=y+10+0.6059*18;
    if(s.labels.length===0)riseT(hx,cy+8,'暂无配置',[255,255,255],90/255,false,16);
    for(let i=0;i<s.labels.length;i++){
      const cx=hx+i*stp;
      if(cx+cw<hx-10||cx>RISE.PW-14)continue;
      riseFill(cx,cy,cw,cw,8,[0,0,0],50/255);
      if(clkHit(cx,cy,cw,cw))riseFill(cx,cy,cw,cw,8,[0,0,0],75/255);
      riseT(cx+cw/2-riseW(s.labels[i][0],20)/2,cy+41,s.labels[i][0],[255,255,255],220/255,false,20);
      riseT(cx+cw/2-riseW(s.labels[i][1],16)/2,cy+41+0.6059*20+5,s.labels[i][1],[255,255,255],130/255,false,16);
    }
    y+=20+cw+10+0.6059*18;
  }
  RST.tMax=Math.max(0,y-RST.tScroll-7-RISE.PH+14);RISE_TSCROLL_CLAMP();
}

/* ───────────────────────── 命中辅助（点击只在按下当帧消费一次） ───────────────────────── */
let GX_=0,GY_=0,TAP_=false,RCLK_=false;
function GX(){return GX_;}function GY(){return GY_;}
function clkHit(x,y,w,h){return riseHit(GX_,GY_,x,y,w,h);}
function rclkHit(){return RCLK_;}
function RISE_TAP(){return TAP_;}
function RISE_TAP_DONE(){TAP_=false;}
function G_HOVER(x,y,w,h){return riseHit(GX_,GY_,x,y,w,h)?20:0;}
function gxIn(){return false;}
/* 严格模式块级函数不跨段可见：显式导出到 window 供 drawClickGui 分派 */
window.drawRiseClickGui = drawRiseClickGui;

} catch (_e) {
  try{window.__SX_FAIL.push('modules/Visual/SkinRise.js');}catch(_){}
  try{__SX_ERRS.push('SEG@modules/Visual/SkinRise.js: '+(_e&&_e.message));}catch(_){}
}
