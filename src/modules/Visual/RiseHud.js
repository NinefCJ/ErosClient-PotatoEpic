;window.__SXSEG='modules/Visual/RiseHud.js';
/* ═══════════════════════════════════════════════════════════════════════════
 * Rise Interface HUD —— 移植自 LoHJG/rise-potatoepic v2.0.0
 * 上游 rise/src/interface.js + modules/Visual/RiseDirect.js 的 HUD 部分。
 *
 * 原作 Interface 是独立模块，4 模式（Modern/Wurst/Classic/Creida）+ 30 项设置，
 * 由 ImGui 引擎渲染。ErosClient 是 canvas 2D，这里逐值复刻渲染逻辑：
 *   - 活动模块列表（宽度排序 + 淡入淡出 + 滑入动画）
 *   - Modern：主题色 Fade/Breathe/Static、背景、侧边条、Rise 水印 + 版本/用户/XYZ/Seed
 *   - Wurst：白字列表 + Wurst logo 条
 *   - Classic：彩虹/Trans/Fade 配色、左右对齐、时间/FPS/Ping/坐标
 *   - Creida：毛玻璃卡片 + 逐字渐变标题栏 + 时间
 *   - frost 毛玻璃层（DOM backdrop-filter，按游戏框动态定位）
 *   - 3D NameTags（接 erosclient-nametags 通道的投影矩形）
 *
 * 零降级：默认关闭，不替换现有 Interface/ArrayList/LevelInfo/Watermark。
 * 用户开启本模块后自行决定是否关闭旧 HUD 模块，避免重复绘制。
 * ═══════════════════════════════════════════════════════════════════════════ */
try{
(() => {
  'use strict';
  if (typeof register !== 'function') return;

  const RH = {
    mode: 'Modern',
    act: [], spacing: 11, edge: 10, fontS: 18, fontH: 11,
    W: 0, Hh: 0,
    bg: true, side: true, bgA: 110/255, drop: true, glow: 0,
    align: 'Right', cbg: false, cside: false, round: 4,
    blurR: 0, bloomR: 0, d2: 2,
    S: 1, ox: 0, oy: 0
  };
  const EM = new Map();
  const TAG_SMOOTH = new Map();
  const TAG_OUT = [];              // 名牌平滑结果对象池（复用，零每帧分配）
  let nametags = { list: [], w: 0, h: 0, t: 0 };
  let hudState = { xyz: null, seed: null, fps: 0, ping: null, bps: 0, playing: false };
  let tagLastAt = 0;

  /* ── 零降级优化缓存：只缓存重复计算结果，不改变任何输出 ─────────────
   * 1) 设置快照：一帧内设置不会变化，原实现每帧 ~38 次 settings.find 线性扫描
   * 2) 主题色/时钟：原实现每个模块、每个字符都重新取 now() 与主题色
   * 3) 文本宽度：tw() 本身有缓存，但每层都重建 key 字符串；这里再缓存一次
   * 4) frost 签名：JSON.stringify(map) 每帧分配数组与字符串，改为数值滚动哈希
   * 5) NameTags 配置：签名不变就不再 postMessage / querySelectorAll
   */
  const SHOT = new Map();          // Rise Interface 设置快照
  const NTSHOT = new Map();        // Rise NameTags 设置快照
  const TW_CACHE = new Map();      // 本地文本宽度缓存
  let SHOT_READY = false;
  let RNOW = 0;                    // 本帧时钟（acc/blend/rainbow 共用）
  let TC = null;                   // 本帧主题色
  let lastNtSig = null;            // 上次下发的 NameTags 配置签名
  let lastNtAt = 0;                // 上次下发时刻（停用心跳用）
  let ntFrame = null;              // 缓存的游戏 iframe

  function syncSettings(){
    const m = mod('Rise Interface');
    const nt = mod('Rise NameTags');
    /* 设置不变时只做 Map.get 脏检查，不再每帧 clear + 41 次 set */
    let changed = !SHOT_READY;
    if (!changed && m){
      if (SHOT.size !== m.settings.length) changed = true;
      else for (const s of m.settings){
        const v = s.vals ? s.vals[s.v] : s.v;
        if (SHOT.get(s.n) !== v){ changed = true; break; }
      }
    }
    if (!changed && nt){
      if (NTSHOT.size !== nt.settings.length) changed = true;
      else for (const s of nt.settings){
        const v = s.vals ? s.vals[s.v] : s.v;
        if (NTSHOT.get(s.n) !== v){ changed = true; break; }
      }
    }
    if (!changed) return;
    SHOT.clear(); NTSHOT.clear();
    if (m) for (const s of m.settings) SHOT.set(s.n, s.vals ? s.vals[s.v] : s.v);
    if (nt) for (const s of nt.settings) NTSHOT.set(s.n, s.vals ? s.vals[s.v] : s.v);
    SHOT_READY = true;
  }
  try{
    if (document.fonts && document.fonts.addEventListener)
      document.fonts.addEventListener('loadingdone', () => TW_CACHE.clear());
  }catch(_){}

  /* ── 数据：外框页各通道状态 ──────────────────────────────────────────── */
  window.addEventListener('message', (e) => {
    if (!e.data || typeof e.data !== 'object') return;
    const d = e.data;
    if ((e.origin === 'https://www.bilibilitoy.com' || e.origin === 'null' || e.origin === location.origin)) {
      if (d.channel === 'erosclient-nametags' && d.type === 'state') {
        nametags = { list: Array.isArray(d.list) ? d.list : [], w: Number(d.w)||0, h: Number(d.h)||0, t: performance.now() };
      }
      if (d.channel === 'erosclient-levelinfo' && d.type === 'state') {
        hudState.xyz = Number.isFinite(Number(d.x)) ? [d.x, d.y, d.z] : null;
        hudState.seed = d.seed == null ? null : String(d.seed);
        hudState.ping = Number.isFinite(Number(d.ping)) ? Number(d.ping) : null;
        hudState.bps = Number(d.bps) || 0;
        hudState.playing = Boolean(d.playing);
      }
    }
  });

  /* ── 设置读取 ────────────────────────────────────────────────────────── */
  function mod(n){ return getMod(n); }
  function val(n, field, fb){
    const m = mod(n); if (!m) return fb;
    const s = m.settings.find(x => x.n === field);
    if (!s) return fb;
    return s.vals ? (s.vals[s.v] ?? fb) : s.v;
  }
  function flag(n, field, fb){
    if (n === 'Rise NameTags'){
      if (!SHOT_READY) syncSettings();
      const v = NTSHOT.get(field);
      return v === undefined ? fb : Boolean(v);
    }
    const m = mod(n); if (!m) return fb;
    const s = m.settings.find(x => x.n === field);
    return s ? Boolean(s.v) : fb;
  }
  function my(n, fb){
    if (!SHOT_READY) syncSettings();
    const v = SHOT.get(n);
    return v === undefined ? fb : v;
  }
  function myFlag(n, fb){
    if (!SHOT_READY) syncSettings();
    const v = SHOT.get(n);
    return v === undefined ? fb : Boolean(v);
  }

  /* ── 颜色工具（对齐上游 acc/rainbow/blend） ──────────────────────────── */
  function themeC(){
    try { return window.ErosClientThemeColor ? window.ErosClientThemeColor(0) : [255,80,160]; }
    catch (_) { return [255,80,160]; }
  }
  function themeCached(){ if (!TC) TC = themeC(); return TC; }
  function mix(a,b,t){ return [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t]; }
  function acc(x,y){
    const c = themeCached();
    const f = Math.sin((RNOW||performance.now())/600 + x*0.005 + y*0.06)*0.5+0.5;
    if (Array.isArray(c) && c.length>=3) return f<=0.5 ? mix(c[1],c[0],f*2) : mix(c[2],c[1],(f-0.5)*2);
    return mix([255,80,160],[120,180,255],f);
  }
  function blend(){ return Math.sin((RNOW||performance.now())/600)*0.5+0.5; }
  function rainbow(o){
    const h=(Math.ceil(((RNOW||performance.now())+o)/10)%360)/360, s=0.6, v=1;
    const i=Math.floor(h*6), fr=h*6-i;
    const p=v*(1-s), q=v*(1-fr*s), t=v*(1-(1-fr)*s);
    const m=[[v,t,p],[q,v,p],[p,v,t],[p,q,v],[t,p,v],[v,p,q]][i%6];
    return m.map(n=>Math.round(n*255));
  }

  function E(m){
    let e=EM.get(m);
    if(!e){ e={ m, a:0, x:5000, y:0, name:m.name, tag:'', dtag:'', nw:0, tw:0, col:[255,255,255], hasTag:false }; EM.set(m,e); }
    return e;
  }
  function tagOf(m){
    const d = (m.nm&&m.nm.n)||m.name||'';
    return d==='Bloxd' ? 'Blocks' : '';
  }

  function visibleInList(m){
    if (!m || !m.on) return false;
    if (m.name === 'ClickGui' || m.name === 'Rise Interface' || m.name === 'Interface') return false;
    return modVisible ? modVisible(m) : true;
  }

  /* ── frost 毛玻璃层（DOM backdrop-filter，按画布矩形定位） ───────────── */
  let frostLayer=null, frostCells=[], frostSig='';
  function ensureFrost(){
    if (frostLayer && frostLayer.isConnected) return frostLayer;
    frostLayer=document.createElement('div');
    frostLayer.id='eros-rise-frost';
    const st=frostLayer.style;
    st.position='fixed'; st.left='0'; st.top='0'; st.width='0'; st.height='0';
    st.pointerEvents='none'; st.zIndex='2147483640'; st.overflow='visible';
    (document.body||document.documentElement).appendChild(frostLayer);
    frostCells=[];
    return frostLayer;
  }
  function clearFrost(){ if(frostLayer){frostLayer.remove();frostLayer=null;frostCells=[];frostSig='';} }
  function frostRects(rects){
    if (!myFlag('Shaders', true)) return;
    const list = Array.isArray(rects) ? rects : [];
    /* 数值滚动哈希：与 JSON.stringify(map) 等价的"矩形集合指纹"，零数组/字符串分配 */
    let sig = list.length | 0;
    for (let i=0;i<list.length;i++){
      const r=list[i];
      sig = (sig*31 + Math.round(r.x)*7 + Math.round(r.y)*11 + Math.round(r.w)*13 + Math.round(r.h)*17 + Math.round(r.r||0)*19) | 0;
    }
    if (sig===frostSig) return;
    frostSig=sig;
    const layer=ensureFrost();
    while(frostCells.length<list.length){
      const cell=document.createElement('div');
      cell.style.position='absolute'; cell.style.background='rgba(0,0,0,0)';
      layer.appendChild(cell); frostCells.push(cell);
    }
    const blur=Math.max(0,Math.round(RH.blurR));
    for(let i=0;i<frostCells.length;i++){
      const c=frostCells[i], r=list[i];
      if(!r){c.style.display='none';continue;}
      c.style.display='block';
      c.style.left=Math.round(r.x)+'px'; c.style.top=Math.round(r.y)+'px';
      c.style.width=Math.max(1,Math.round(r.w))+'px'; c.style.height=Math.max(1,Math.round(r.h))+'px';
      c.style.borderRadius=Math.max(0,Math.round(r.r||0))+'px';
      const b=Math.max(0,Math.round(Number(r.b)||blur));
      c.style.backdropFilter=b>0?('blur('+b+'px)'):'none';
      c.style.webkitBackdropFilter=b>0?('blur('+b+'px)'):'none';
    }
  }

  /* ── frame：计算活动列表与布局（对齐上游 frame） ────────────────────── */
  function frame(dt){
    syncSettings();
    RNOW = performance.now(); TC = null;
    RH.mode = my('Mode','Modern');
    const mts = my('Modules to Show','Exclude render');
    const suffix = myFlag('Suffix',true);
    const lower = myFlag('Lowercase',false);
    const rmsp = myFlag('Remove Spaces',false);
    const sp = RH.mode==='Classic' ? 10 : 100;
    dt = Math.min(0.05, dt||0.016);

    /* 原实现两次遍历 MODS：一次更新全部 e.a，一次筛 act。
       合并为一次——e.a 更新不依赖其它模块，输出完全等价，少一半循环。 */
    const act=[];
    for (const m of MODS){
      const e=E(m);
      e.a = m.on ? Math.min(10, e.a+dt/sp) : Math.max(0, e.a-dt/sp);
      if (!visibleInList(m)) continue;
      if (mts==='Exclude render' && m.cat==='Visual') continue;
      if (mts==='Only bound' && !m.key) continue;
      act.push(e);
    }

    let fontS=18, fontH=Math.round(0.605*18), edge=10;
    if (RH.mode==='Modern'){
      const fm=my('ArrayList Font','Apple UI');
      if (fm==='Minecraft'){ fontS=15; fontH=9; }
      else { fontS=18; fontH=Math.round(0.605*18); }
      edge=10;
    } else if (RH.mode==='Wurst'){ fontS=15; fontH=10; edge=4; }
    else if (RH.mode==='Classic'){ fontS=15; fontH=11; edge=3; }
    else { fontS=myFlag('Font',true)?18:15; fontH=11; edge=3; }

    for (const e of act){
      e.tag=tagOf(e.m);
      e.hasTag=e.tag!==''&&suffix;
      const baseName=(typeof modName==='function')?modName(e.m):String(e.m.name);
      let n=lower?String(baseName).toLowerCase():String(baseName);
      let t=lower?e.tag.toLowerCase():e.tag;
      n=rmsp?n.replace(/ /g,''):n; t=rmsp?t.replace(/ /g,''):t;
      e.name=n; e.dtag=t;
      e.nw=textW(n,fontS,true); e.tw=e.hasTag?(textW(t,fontS,true)+3):0;
      if (RH.mode==='Creida') e.tw=e.hasTag?e.tw+1:1;
      if (RH.mode==='Wurst'){ e.name=baseName; e.hasTag=false; e.dtag=''; e.nw=String(baseName).length*fontS*0.55; e.tw=0; }
    }
    act.sort((a,b)=>-(a.nw+a.tw)+(b.nw+b.tw));

    const kScale=Math.max(1,(typeof K!=='undefined'?K:1));
    const iw=(typeof W!=='undefined'?W:(window.innerWidth||1920))/kScale;
    const ih=(typeof H!=='undefined'?H:(window.innerHeight||1080))/kScale;
    let ay=0;
    for (const e of act){
      let tx=iw-e.nw-e.tw, ty=ay;
      if (!e.m.on && e.a<10) tx=iw+e.nw+e.tw; else ay+=fontH;
      tx-=edge; ty+=edge;
      if (Math.abs(e.x-tx)<=0.5 && Math.abs(e.y-ty)<=0.5 && (e.a===0||e.a===10)){ e.x=tx; e.y=ty; }
      else { const f=Math.min(1,0.015*dt*60); e.x+=(tx-e.x)*f; e.y+=(ty-e.y)*f; }
    }

    for (const e of act){
      if (RH.mode==='Modern'){
        const cm=my('ArrayList Color Mode','Fade');
        if (cm==='Static') e.col=themeC().slice(0,3);
        else if (cm==='Breathe'){ const c=themeC(); e.col=mix((c[0]||[255,80,160]),(c[1]||c[0]||[255,80,160]),blend()); }
        else e.col=acc(0,e.y);
      } else if (RH.mode==='Classic'){
        const cm=my('ArrayList Color Mode','Rainbow');
        if (cm==='Rainbow') e.col=rainbow(500*act.indexOf(e)/6);
        else if (cm==='Trans') e.col=[[91,206,250],[245,169,184],[255,255,255],[245,169,184]][act.indexOf(e)%4];
        else e.col=acc(0,e.y);
      } else if (RH.mode==='Creida') e.col=acc(e.x,e.y/1.5);
      else e.col=[255,255,255];
    }

    const shaded=myFlag('Shaders',true);
    const bgA=Number(my('Background Alpha',110));
    RH.act=act; RH.spacing=fontH; RH.edge=edge; RH.fontS=fontS; RH.fontH=fontH;
    RH.W=iw; RH.Hh=ih; RH.S=kScale;
    RH.bg=RH.mode==='Modern' ? (my('BackGround','Normal')==='Normal') : false;
    RH.side=RH.mode==='Modern' ? myFlag('Sidebar',true) : false;
    RH.bgA=shaded?bgA/255:150/255;
    RH.drop=myFlag('Drop Shadow',true);
    RH.glow=my('Shader Effect','Shadow')==='Glow'?1:0;
    RH.align=my('ArrayList Alignment','Right');
    RH.cbg=myFlag('Arraylist Background',false);
    RH.cside=myFlag('Arraylist Side Bar',false);
    RH.round=Math.max(0,Number(my('Rounding Radius',5)));
    RH.d2=RH.mode==='Modern'&&fontS===15?3.5:2;
    RH.blurR=0.5*Number(my('Blur Radius',12))*Number(my('Blur Compression',3))*(iw/1920);
    RH.bloomR=0.5*Number(my('Bloom Radius',14))*Number(my('Bloom Compression',2))*(iw/1920);
    return act;
  }

  /* ── 绘制辅助 ────────────────────────────────────────────────────────── */
  function textAt(s,x,y,size,color,bold){
    try{ if(typeof setFont==='function')setFont(size,!!bold); else ctx.font=(bold?'700 ':'400 ')+size+'px "Product Sans",sans-serif'; }catch(_){}
    ctx.textBaseline='top';
    ctx.fillStyle=(typeof rgb==='function')?rgb(color,1):('rgb('+color.map(Math.round).join(',')+')');
    ctx.fillText(String(s),x,y);
  }
  function rectAt(x,y,w,h,color,alpha,r){
    ctx.fillStyle=(typeof rgb==='function')?rgb(color,alpha):'rgba('+color.map(Math.round).join(',')+','+alpha+')';
    if(r>0 && typeof rrPath==='function'){ rrPath(x,y,w,h,r,3); ctx.fill(); }
    else ctx.fillRect(x,y,w,h);
  }
  function textW(s,size,bold){
    const str=String(s), k=(bold?'b':'r')+size+'|'+str;
    const hit=TW_CACHE.get(k);
    if(hit!==undefined) return hit;
    let v;
    if(typeof tw==='function') v=tw(str,size,bold);
    else {
      try{ ctx.font=(bold?'700 ':'400 ')+size+'px "Product Sans",sans-serif'; v=ctx.measureText(str).width; }
      catch(_){ v=str.length*size*0.55; }
    }
    if(TW_CACHE.size>2000) TW_CACHE.clear();
    TW_CACHE.set(k,v);
    return v;
  }
  function haloText(s,x,y,size,color,halo,bold){
    if (RH.drop){
      ctx.save(); ctx.globalAlpha=0.55;
      textAt(s,x+(RH.glow?0.5:0),y,size,RH.glow?color:[0,0,0],bold);
      ctx.restore();
    }
    textAt(s,x,y,size,color,bold);
  }

  /* ── 四模式绘制 ──────────────────────────────────────────────────────── */
  function modern(){
    const W=RH.W, Hh=RH.Hh, sp=RH.spacing;
    const f3=Hh-RH.fontH-1;
    const frostList=[];
    for (const e of RH.act){
      if (e.a===0) continue;
      const rw=e.nw+e.tw+3+RH.d2;
      if (RH.bg){
        if (RH.drop) frostList.push({x:e.x-RH.d2,y:e.y-3,w:rw,h:sp,r:RH.round});
        rectAt(e.x-RH.d2,e.y-3,rw,sp,[0,0,0],RH.bgA,RH.round);
      }
      if (RH.drop && !RH.bg){
        haloText(e.name,e.x,e.y,RH.fontS,e.col,true,true);
        if(e.hasTag) haloText(e.dtag,e.x+e.nw+3,e.y,RH.fontS,[204,204,204],true,true);
      }
      textAt(e.name,e.x,e.y-0.5,RH.fontS,e.col,true);
      if(e.hasTag) textAt(e.dtag,e.x+e.nw+3,e.y-0.5,RH.fontS,[204,204,204],true);
      if(RH.side) rectAt(e.x+e.nw+e.tw+2,e.y-1.5,2,9,e.col,1,0);
    }
    frostRects(frostList);

    /* Rise 水印（逐字渐变） */
    const lg='Eros';
    let j=0;
    const c=themeCached();
    for(let i=0;i<lg.length;i++){
      const t=Math.sin(i*0.095)*0.5+0.5;
      const cc=mix((c[0]||[255,80,160]),(c[1]||c[0]||[255,80,160]),t);
      haloText(lg[i],6+j,6,30,cc,true,true);
      j+=textW(lg[i],30,true)+0.5;
    }
    const ccn=my('Custom Client Name','');
    if(ccn) haloText(ccn,6+textW(lg,30,true)+2,6,18,(c[1]||c[0]||[255,80,160]),true,true);

    const USER='Player';
    const f5=textW('Version:',18,true), f6=textW('6.9.5',18,true), f7=textW('User:',20,true), f8=textW(USER,20,true);
    const f9=W-(f5+f6+f7+f8)-6;
    haloText('Version:',f9,f3,18,[204,204,204],true,true);
    haloText('6.9.5',f9+f5,f3,18,[204,204,204],true,true);
    const f10=f9+f5+f6+5;
    haloText('User:',f10,f3,20,[204,204,204],true,true);
    haloText(USER,f10+f7,f3,18,[204,204,204],true,true);

    const p=hudState.xyz;
    const coord=p?Math.round(p[0])+', '+Math.round(p[1])+', '+Math.round(p[2]):'0, 0, 0';
    haloText('XYZ:',5,f3,18,[204,204,204],true,true);
    const xyz=textW('XYZ:',18,true)+2;
    haloText(coord,5+xyz,f3,18,[204,204,204],true,true);
    if(hudState.seed!=null){
      const seedX=5+xyz+textW(coord,18,true)+10;
      haloText('Seed:',seedX,f3,18,[204,204,204],true,true);
      haloText(String(hudState.seed),seedX+textW('Seed:',18,true)+2,f3,18,[204,204,204],true,true);
    }
  }

  function classic(){
    const Hh=RH.Hh, sp=RH.spacing, f=RH.fontS;
    const left=RH.align==='Left', c0=themeCached();
    let idx=0;
    for(const e of RH.act){
      if(e.a===0)continue;
      let x=e.x, y=e.y;
      if(left){ y=e.y+f+2; x=3+e.a-(RH.cside?8:10); }
      const cm=my('ArrayList Color Mode','Rainbow');
      const col1=cm==='Rainbow'?rainbow(500*idx/6):cm==='Trans'?(c0[0]||[255,80,160]):acc(0,e.y);
      if(RH.cbg) rectAt(x-2,y-2,e.nw+e.tw+4,sp,[0,0,0],RH.bgA,0);
      if(RH.cside){ if(left) rectAt(x-(RH.cbg?2:3),y-2,1,sp,col1,1,0); else rectAt(x+e.nw+e.tw+2,y-2,1,sp,col1,1,0); }
      textAt(e.name,x,y,f,e.col,true);
      if(e.hasTag) textAt(e.dtag,x+e.nw+3,y,f,[204,204,204],true);
      idx++;
    }
    const cm=my('ArrayList Color Mode','Rainbow');
    const k=cm==='Rainbow'?rainbow(1000):(c0[0]||[255,80,160]);
    const name=my('Custom Client Name','Rise')||'Rise';
    const parts=[[name.slice(0,1),k],[name.slice(1),[170,170,170]]];
    const t=new Date(), hh=t.getHours()%12||12, mm=String(t.getMinutes()).padStart(2,'0');
    const TIME=hh+':'+mm+' '+(t.getHours()<12?'AM':'PM');
    if(myFlag('Show Time',false)) parts.push([' [',[170,170,170]],[TIME,[255,255,255]],[']',[170,170,170]]);
    if(myFlag('Show Fps',false)) parts.push([' [',[170,170,170]],[Math.round(hudState.fps||60)+' FPS',[255,255,255]],[']',[170,170,170]]);
    if(myFlag('Show Ping',false)) parts.push([' [',[170,170,170]],[(hudState.ping==null?'--':Math.round(hudState.ping))+'ms',[255,255,255]],[']',[170,170,170]]);
    let wx=3;
    for(const p of parts){ textAt(p[0],wx,3,f,p[1],true); wx+=textW(p[0],f,true); }

    if(myFlag('Show Coordinates',true)){
      const y0=Hh-10, p=hudState.xyz;
      const rows=[['X:',String(p?Math.round(p[0]):0)],['Y:',String(p?Math.round(p[1]):0)],['Z:',String(p?Math.round(p[2]):0)]];
      rows.forEach((r,i)=>{ const y=y0-RH.fontH*(2-i); textAt(r[0],3,y,f,k,true); textAt(' '+r[1],3+textW(r[0],f,true),y,f,[170,170,170],true); });
    }
  }

  function wurst(){
    for(const e of RH.act){ if(e.a===0)continue; textAt(e.name,e.x,e.y,RH.fontS,[255,255,255],true); }
    rectAt(0,10,185,12,[255,255,255],100/255,0);
    textAt('Wurst',2,5.5,13,[0,0,0],true);
    textAt('v6 MC 1.8.9',95,14,15,[0,0,0],true);
  }

  function creida(){
    const f=RH.fontS, frostList=[];
    for(const e of RH.act){
      if(e.a===0)continue;
      const x=e.x-3, y=e.y+1, w=e.nw+e.tw+5;
      if(RH.drop) frostList.push({x:x-1,y:y-2,w:w,h:11,r:0});
      rectAt(x-1,y-2,w,11,[0,0,0],110/255,0);
      rectAt(x+e.nw+e.tw+4,y-2,1,11,e.col,1,0);
      textAt(e.name,x+1,y,f,e.col,true);
      if(e.hasTag) textAt(e.dtag,x+1+e.nw+3,y,f,[204,204,204],true);
    }
    frostRects(frostList);
    const d=new Date();
    const tm=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')+':'+String(d.getSeconds()).padStart(2,'0');
    const s1='Eros Client | 6.9.5 | Player | '+tm;
    const w=textW(s1,f,true)+8;
    frostRects([{x:2,y:3,w:w,h:15,r:4}]);
    rectAt(2,3,w,15,[0,0,0],100/255,4);
    let j=0;
    for(let i=0;i<s1.length;i++){ textAt(s1[i],6+j,8,f,acc(i,i),true); j+=textW(s1[i],f,true); }
  }

  /* ── 3D NameTags（对齐上游 interface.js tags） ──────────────────────── */
  function smoothTags(list){
    const now=performance.now();
    const dt=tagLastAt?Math.min(0.1,(now-tagLastAt)/1000):1/60;
    const a=1-Math.exp(-dt*28); tagLastAt=now;
    const out=TAG_OUT;
    let oi=0;
    for(const t of list){
      const key=t.name||(t.x+','+t.y);
      let s=TAG_SMOOTH.get(key);
      if(!s){ s={x:t.x,y:t.y,w:t.w,h:t.h,at:now}; TAG_SMOOTH.set(key,s); }
      s.x+=(t.x-s.x)*a; s.y+=(t.y-s.y)*a; s.w+=(t.w-s.w)*a; s.h+=(t.h-s.h)*a; s.at=now;
      let o=out[oi];
      if(!o){ o={}; out[oi]=o; }
      o.name=t.name; o.hp=t.hp; o.mate=t.mate; o.boost=!!t.boost;
      o.x=s.x; o.y=s.y; o.w=s.w; o.h=s.h;
      oi++;
    }
    out.length=oi;
    for(const [k,v] of TAG_SMOOTH) if(now-v.at>1000) TAG_SMOOTH.delete(k);
    return out;
  }
  function nametagsDraw(){
    const store=nametags, list=Array.isArray(store.list)?store.list:[];
    if(!list.length||performance.now()-store.t>1500) return;
    const mode=my('NameTag Style','Modern');
    const vw=store.w||window.innerWidth, vh=store.h||window.innerHeight;
    const sc=Math.min(vw/Math.max(1,window.innerWidth),vh/Math.max(1,window.innerHeight));
    const smooth=smoothTags(list);
    const showHealth=flag('Rise NameTags','Show Health',true);
    const showTeam=flag('Rise NameTags','Show Team Tag',false);
    const shortened=flag('Rise NameTags','Shortened Tags',false);

    for(const t of smooth){
      const cx=(t.x+t.w/2)*sc, top=t.y*sc-2*sc;
      let text=t.name||'';
      if(mode==='Classic') text=text+' ['+Math.round(Number(t.hp)||0)+']';
      if(showTeam&&t.mate) text=(shortened?'[TM] ':'[TEAM] ')+text;
      const size=Math.max(11,Math.round(17*sc));
      const twp=textW(text,size,true);
      const pad=2*sc;
      const boxH=size+4*sc+(showHealth&&mode==='Modern'?11*sc:0);
      const boxY=top-boxH+sc;
      const bx=cx-pad-twp/2;

      frostRects([{x:bx,y:boxY,w:twp+pad*2,h:boxH,r:Math.max(1,RH.round)}]);
      rectAt(bx,boxY,twp+pad*2,boxH,t.boost?[89,14,14]:[0,0,0],t.boost?0.9:0.55,Math.max(1,RH.round-1));
      textAt(text,cx-twp/2,boxY+1.5*sc,size,mode==='Modern'?themeCached().slice(0,3):[255,255,255],true);
      if(showHealth&&mode==='Modern'){
        const hp=String(Math.round(Number(t.hp)||0));
        textAt(hp,cx-textW(hp,size-3,true)/2,top-6*sc,size-3,[255,255,255],true);
      }
    }
  }

  /* ── 发送 NameTags 配置到游戏帧 ─────────────────────────────────────── */
  function sendNametagConfig(force){
    const m=mod('Rise NameTags');
    const on=!!(m&&m.on);
    const p=flag('Rise NameTags','Player',true);
    const iv=flag('Rise NameTags','Invisibles',false);
    const an=flag('Rise NameTags','Animals',false);
    const mo=flag('Rise NameTags','Mobs',false);
    const tm=flag('Rise NameTags','Player Teammates',true);
    /* 配置签名不变就不再 postMessage / querySelectorAll。
       原实现每帧都做一次跨 iframe 消息 + DOM 查询，是低配机最大热点。 */
    const sig=(on?1:0)+'|'+(p?1:0)+'|'+(iv?1:0)+'|'+(an?1:0)+'|'+(mo?1:0)+'|'+(tm?1:0);
    if(!force && sig===lastNtSig) return;

    let f=ntFrame;
    if(!f || f.isConnected===false){
      f=null;
      for(const fr of document.querySelectorAll('iframe')){
        try{ if(String(fr.src||'').includes('/toy/potatoepic/')){ f=fr; break; } }catch(_){}
      }
      ntFrame=f;
    }
    if(!f||!f.contentWindow)return;
    lastNtSig=sig; lastNtAt=performance.now();
    const cfg={
      channel:'erosclient-nametags', type:'config',
      enabled:on, player:p, invisibles:iv, animals:an, mobs:mo, teammates:tm
    };
    try{ f.contentWindow.postMessage(cfg,'https://www.bilibilitoy.com'); }catch(_){}
  }

  /* ── 主 onRender ─────────────────────────────────────────────────────── */
  function drawRiseInterface(dt){
    const m=mod('Rise Interface');
    if(!m||!m.on){
      if(frostLayer) clearFrost();
      return;
    }
    const act=frame(dt);
    const sc=Math.max(0.0001,(typeof K!=='undefined'?K:1));
    ctx.save();
    ctx.scale(sc,sc);
    try{
      if(RH.mode==='Modern') modern();
      else if(RH.mode==='Wurst') wurst();
      else if(RH.mode==='Classic') classic();
      else creida();
      if(myFlag('Show Counters',true)){
        if(mod('FPS Counter')&&mod('FPS Counter').on) hudState.fps=hudState.fps||60;
      }
    }catch(_){}
    ctx.restore();

    const nt=mod('Rise NameTags');
    if(nt&&nt.on){
      if(typeof nt.onRenderTick!=='function'){ nt.onRenderTick=sendNametagConfig; }
      sendNametagConfig();
      ctx.save(); ctx.scale(sc,sc);
      try{ nametagsDraw(); }catch(_){}
      ctx.restore();
    } else {
      /* 关闭时按秒发一次停用，避免残留投影（原来每帧取模判断，命中率随帧率漂移） */
      if(performance.now()-lastNtAt>1000) sendNametagConfig(true);
    }
  }

  /* ── 注册：Rise Interface（30 项设置） ──────────────────────────────── */
  register({
    name:'Rise Interface',
    desc:'Rise 原版 HUD：四模式与完整显示设置（移植）',
    cat:'Visual',
    nm:{ l:'riseinterface', ls:'rise interface', n:'Rise Interface', ns:'Rise Interface' },
    alias:['Rise HUD','Rise 界面'],
    settings:[
      {t:'e',n:'Mode',d:'HUD 模式',v:0,vals:['Modern','Wurst','Classic','Creida']},
      {t:'e',n:'ArrayList Color Mode',d:'列表配色',v:1,vals:['Static','Fade','Breathe']},
      {t:'e',n:'ArrayList Font',d:'列表字体',v:0,vals:['Apple UI','Minecraft']},
      {t:'s',n:'Custom Installed Font',d:'自定义字体名',v:'Arial',min:0,max:0,step:1},
      {t:'e',n:'Shader Effect',d:'着色效果',v:1,vals:['Glow','Shadow']},
      {t:'b',n:'Drop Shadow',d:'投影',v:1},
      {t:'b',n:'Sidebar',d:'侧边条',v:1},
      {t:'b',n:'Particles on Kill',d:'击杀粒子',v:1},
      {t:'e',n:'BackGround',d:'列表背景',v:1,vals:['Off','Normal']},
      {t:'s',n:'Custom Client Name',d:'自定义客户端名',v:'',min:0,max:0,step:1},
      {t:'e',n:'ArrayList Alignment',d:'列表对齐',v:0,vals:['Right','Left']},
      {t:'b',n:'Arraylist Side Bar',d:'列表侧栏',v:0},
      {t:'b',n:'Arraylist Background',d:'列表底色',v:0},
      {t:'b',n:'Show Fps',d:'显示 FPS',v:0},
      {t:'b',n:'Show Time',d:'显示时间',v:0},
      {t:'b',n:'Show Ping',d:'显示延迟',v:0},
      {t:'b',n:'Show Coordinates',d:'显示坐标',v:1},
      {t:'b',n:'Font',d:'Creida 字体',v:1},
      {t:'e',n:'Modules to Show',d:'显示哪些模块',v:1,vals:['All','Exclude render','Only bound']},
      {t:'b',n:'Suffix',d:'显示模式后缀',v:1},
      {t:'b',n:'Lowercase',d:'小写显示',v:0},
      {t:'b',n:'Remove Spaces',d:'去空格',v:0},
      {t:'b',n:'Shaders',d:'毛玻璃/着色',v:1},
      {t:'n',n:'Blur Radius',d:'模糊半径',v:12,min:1,max:30,step:1},
      {t:'n',n:'Blur Compression',d:'模糊强度',v:3,min:1,max:10,step:0.1},
      {t:'n',n:'Bloom Radius',d:'泛光半径',v:14,min:1,max:30,step:1},
      {t:'n',n:'Bloom Compression',d:'泛光强度',v:2,min:1,max:10,step:0.1},
      {t:'n',n:'Background Alpha',d:'背景透明度',v:110,min:0,max:255,step:1},
      {t:'n',n:'Rounding Radius',d:'圆角',v:5,min:0,max:20,step:0.5},
      {t:'e',n:'Information Type',d:'信息样式',v:0,vals:['Rise','Traditional']},
      {t:'b',n:'Show in GUI',d:'面板打开时仍显示',v:0},
      {t:'b',n:'Show Counters',d:'显示计数器',v:1}
    ],
    renderOrder:3,
    defaultOn:false,
    onRender:drawRiseInterface,
    onEnable(){},
    onDisable(){ clearFrost(); }
  });

  /* ── 注册：Rise NameTags（3D 投影的开关与样式） ──────────────────────── */
  register({
    name:'Rise NameTags',
    desc:'Rise 风格 3D 名字标签（移植，需配合 Rise Interface）',
    cat:'Visual',
    nm:{ l:'risenametags', ls:'rise name tags', n:'Rise NameTags', ns:'Rise Name Tags' },
    alias:['Rise 名字标签','立体名牌'],
    settings:[
      {t:'e',n:'NameTag Style',d:'名牌样式',v:0,vals:['Modern','Classic']},
      {t:'b',n:'Show Health',d:'显示血量',v:1},
      {t:'b',n:'Show Team Tag',d:'显示队伍标签',v:0},
      {t:'b',n:'Shortened Tags',d:'缩写标签',v:0},
      {t:'b',n:'Player',d:'显示玩家',v:1},
      {t:'b',n:'Invisibles',d:'显示隐身',v:0},
      {t:'b',n:'Animals',d:'显示动物',v:0},
      {t:'b',n:'Mobs',d:'显示生物',v:0},
      {t:'b',n:'Player Teammates',d:'显示队友',v:1}
    ],
    defaultOn:false,
    onEnable(){ syncSettings(); sendNametagConfig(true); },
    onDisable(){ syncSettings(); sendNametagConfig(true); }
  });

  /* ── 诊断出口 ─────────────────────────────────────────────────────────── */
  try{
    window.__erosclientRiseHud={
      report(){
        return {
          mode:RH.mode, active:RH.act.map(e=>({name:e.name,a:Number(e.a.toFixed(2))})),
          settings:['Mode','ArrayList Color Mode','ArrayList Font','Shader Effect','BackGround','Background Alpha','Blur Radius','Bloom Radius'].reduce((o,k)=>{o[k]=my(k,null);return o;},{}),
          nametags:{count:nametags.list.length,age:Math.round(performance.now()-nametags.t)},
          frost:{active:!!frostLayer,cells:frostCells.length},
          upstream:'LoHJG/rise-potatoepic@2.0.0 interface.js'
        };
      },
      setMode(i){ const m=mod('Rise Interface'); const s=m&&m.settings.find(x=>x.n==='Mode'); if(s){s.v=Math.max(0,Math.min(3,Number(i)|0));} syncSettings(); },
      settle(){ const iw=RH.W; for(const [key,e] of EM){ e.a=10; e.x=iw-e.nw-e.tw-RH.edge; e.y=RH.act.indexOf(e)*RH.spacing+RH.edge; } },
      clearFrost
    };
  }catch(_){}
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Visual/RiseHud.js')}catch(_){};try{__SX_ERRS.push('SEG@modules/Visual/RiseHud.js: '+(_e&&_e.message))}catch(_){}}
;try{window.__SX_SEGS.push('modules/Visual/RiseHud.js')}catch(_){}
