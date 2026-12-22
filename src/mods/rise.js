;window.__SXSEG='mods/rise.js';
/* ═══════════════════════════════════════════════════════════════════════════
 * Rise-PotatoEpic 模块移植（LoHJG/rise-potatoepic v2.0.0, Apache-2.0）
 *
 * Rise 原版是独立客户端，模块跑在自己的 register/getMod + rise-* channel 上。
 * 本段把 Rise 独有、ErosClient 尚缺的模块按 ErosClient 契约重新注册：
 *   - CookieLogin：B站 token → cookie 注入（移植自 modules/Misc/CookieLogin.js）
 *   - TEST：开发者整蛊模块（移植自 modules/Misc/TEST.js，配置走 rose 通道）
 *   - TargetHUD / 2D ESP / BPS Counter：Rise UI 风格的 HUD 显示模块
 *   - KillAura 别名：Rise 的 KillAura 等价于 ErosClient 的 Aura，补 alias 便于搜索
 *
 * 与 Rise 原版同名的功能（AimBot/TriggerBot/NoRecoil/InfAmmo/FastShot/FastStop/
 * Flight/Speed/GodMode/CreativeInv/UIDSpoof/DeviceSpoof/KillSound/ESP/Keystrokes/
 * NameTags/HudEditor/FpsCounter/ToggleSounds）ErosClient 已实现，不重复注册。
 * ═══════════════════════════════════════════════════════════════════════════ */
try {

/* ---------- 通用：向游戏 iframe / 同窗直注同步 rise 风格配置 ---------- */
const RISE_GAME_ORIGIN='https://www.bilibilitoy.com';
function riseIsGameLocation(){
  try{
    if(typeof ErosClientGames!=='undefined'&&ErosClientGames.isGameFrameLocation(location))return true;
    const u=new URL(location.href);
    return u.origin===RISE_GAME_ORIGIN&&u.pathname.indexOf('/toy/potatoepic/')===0;
  }catch(_){return false;}
}
function riseFindFrame(){
  // 与 ui-bridge.js / module-kit.js 对齐：userscript 直注游戏页时没有子 iframe，
  // 目标窗口就是 window 自己；否则 riseSync 永远不发，2D ESP / TEST 的参数全部失效。
  if(riseIsGameLocation())return {contentWindow:window,same:true};
  for(const f of document.querySelectorAll('iframe')){
    try{if(String(f.src||'').includes('/toy/potatoepic/'))return {contentWindow:f.contentWindow,same:false};}catch(_){}
  }
  return null;
}
function riseTarget(){
  const f=riseFindFrame();
  return f&&f.contentWindow?{win:f.contentWindow,origin:f.same?'*':RISE_GAME_ORIGIN}:null;
}
function riseSync(mod,moduleKey,extra){
  const t=riseTarget(); if(!t)return;
  const cfg={channel:'rise-combat',type:'config',module:moduleKey,enabled:!!(mod&&mod.on)};
  if(extra)Object.assign(cfg,extra);
  try{t.win.postMessage(cfg,t.origin);}catch(_){}
}

/* ---------- CookieLogin：token 文件注入 Bilibili cookie ---------- */
function riseCookieFromToken(token){
  const lists=[
    token&&token.cookie_info&&token.cookie_info.cookies,
    token&&token.raw&&token.raw.data&&token.raw.data.cookie_info&&token.raw.data.cookie_info.cookies,
    token&&token.raw&&token.raw.cookie_info&&token.raw.cookie_info.cookies,
    token&&token.cookies,
    Array.isArray(token)?token:null
  ];
  return lists.find(Array.isArray)||null;
}
function riseApplyCookies(list){
  if(!Array.isArray(list))return 0;
  let n=0;
  for(const c of list){
    if(!c||!c.name)continue;
    try{
      let domain=c.domain||'.bilibili.com';
      const pair=encodeURIComponent(c.name)+'='+encodeURIComponent(String(c.value||''));
      const parts=['path='+(c.path||'/'),'domain='+domain];
      if(c.expires)parts.push('expires='+new Date(c.expires*1000).toUTCString());
      if(c.httpOnly)parts.push('httponly');
      document.cookie=pair+'; '+parts.join('; ');
      n++;
    }catch(_){}
  }
  return n;
}
register({
  name:'CookieLogin',
  desc:'从 token 文件注入 Bilibili 登录 cookie（Rise 移植）',
  cat:'Misc',
  nm:{l:'cookielogin',ls:'cookie login',n:'CookieLogin',ns:'Cookie Login'},
  alias:['Cookie 登录','Rise Cookie'],
  settings:[{
    t:'s',n:'Token JSON',d:'粘贴 B站 token 文件的 JSON 内容（含 cookie_info.cookies）',
    k:'riseCookieToken',v:'',min:0,max:0,step:1
  }],
  onEnable(){
    try{
      const m=getMod('CookieLogin'); if(!m)return;
      const s=m.settings.find(x=>x.n==='Token JSON');
      if(!s||!s.v)return;
      let token=null;
      try{token=JSON.parse(s.v);}catch(_){return;}
      riseApplyCookies(riseCookieFromToken(token));
    }catch(_){}
  }
});

/* ---------- TEST：Rise 开发者整蛊模块（Jail range / Kill AI / Funny AI） ---------- */
function riseSyncTest(){
  const m=getMod('TEST'); if(!m)return;
  const g=n=>{const s=m.settings.find(x=>x.n===n);return s?!!s.v:false;};
  const r=m.settings.find(x=>x.n==='Jail range');
  riseSync(m,'test',{
    range:Math.max(1,Math.min(1000,Math.round(Number(r&&r.v)||32))),
    killAI:g('Kill AI'),jailCell:g('Jail cell'),funnyAI:g('Funny AI')
  });
}
register({
  name:'TEST',
  desc:'Rise 开发者整蛊模块：牢笼 / 击杀 AI / 滑稽 AI',
  cat:'Misc',
  nm:{l:'test',ls:'test',n:'TEST',ns:'TEST'},
  alias:['Rise TEST','Rise 测试'],
  settings:[
    {t:'b',n:'Kill AI',d:'房主时击杀全部 AI',k:'riseTestKillAI',v:1},
    {t:'b',n:'Jail cell',d:'在范围内生成牢笼',k:'riseTestJail',v:1},
    {t:'b',n:'Funny AI',d:'让 AI 无敌并绕房主旋转',k:'riseTestFunny',v:0},
    {t:'n',n:'Jail range',d:'作用半径',k:'riseTestRange',v:32,min:1,max:1000,step:1}
  ],
  onRender:riseSyncTest,
  onEnable(){riseSyncTest();}
});

/* ---------- TargetHUD：Rise 风格目标信息 HUD ---------- */
const RISE_TH_HIT={x:0,y:0,t:0};
register({
  name:'Rise TargetHUD',
  desc:'显示正在交战目标的信息（Rise 移植）',
  cat:'Visual',
  nm:{l:'risetargethud',ls:'rise target hud',n:'Rise TargetHUD',ns:'Rise Target HUD'},
  alias:['Rise 目标信息','TargetHUD'],
  settings:[
    {t:'n',n:'X Offset',d:'水平偏移',k:'riseThx',v:100,min:-400,max:400,step:1},
    {t:'n',n:'Y Offset',d:'垂直偏移',k:'riseThy',v:100,min:-400,max:400,step:1},
    {t:'n',n:'Font Size',d:'字号',k:'riseThFont',v:20,min:1,max:40,step:1},
    {t:'b',n:'Health Calculation',d:'计算显示血量',k:'riseThHp',v:0}
  ],
  renderOrder:1,
  onRender(dt){
    const m=getMod('Rise TargetHUD'); if(!m||!m.on)return;
    if(typeof window.__erosStatusFresh!=='function'||!window.__erosStatusFresh())return;
    let st=null;
    try{st=window.__erosclientAuraStatus&&window.__erosclientAuraStatus();}catch(_){}
    const target=st&&(st.target||st.current||st.name);
    if(!target)return;
    const status=window.ErosClientStatus||{};
    const list=Array.isArray(status.targets)?status.targets:[];
    const name=typeof target==='string'?target:(target.name||'目标');
    let hit=null;
    for(let i=0;i<list.length;i++){
      if(list[i]&&String(list[i].name||'')===String(name)){hit=list[i];break;}
    }
    if(!hit&&list.length&&typeof target!=='string'&&target.pos){
      let bd=Infinity;
      for(let i=0;i<list.length;i++){
        const t=list[i]; if(!t)continue;
        const d=Math.hypot((t.x||0)-target.pos[0],(t.z||0)-target.pos[2]);
        if(d<bd){bd=d;hit=t;}
      }
    }
    const showHp=(m.settings.find(x=>x.n==='Health Calculation')||{v:0}).v;
    const sub=hit
      ? ((showHp?(Number(hit.hp)||0)+' HP · ':'')+'距离 '+(Number(hit.d)||0).toFixed(1)+'m')
      : '目标锁定中';
    const ox=(m.settings.find(x=>x.n==='X Offset')||{v:100}).v;
    const oy=(m.settings.find(x=>x.n==='Y Offset')||{v:100}).v;
    const fs=(m.settings.find(x=>x.n==='Font Size')||{v:20}).v;
    const x=CX+ox, y=CY+oy;
    try{
      ctx.save();
      ctx.font='700 '+fs+'px "Product Sans","Segoe UI","Microsoft YaHei",sans-serif';
      ctx.textBaseline='top';
      const w=Math.max(130,Math.max(ctx.measureText(String(name)).width,ctx.measureText(sub).width*0.72)+24);
      ctx.fillStyle='rgba(20,20,26,.72)';
      ctx.fillRect(x-8,y-6,w,fs+30);
      ctx.fillStyle='rgba(255,90,160,.95)';
      ctx.fillRect(x-8,y-6,w,3);
      ctx.fillStyle='#f2f2f6';
      ctx.fillText(String(name),x,y+2);
      ctx.font='400 '+(fs*0.7)+'px "Product Sans","Segoe UI",sans-serif';
      ctx.fillStyle='rgba(200,200,210,.9)';
      ctx.fillText(sub,x,y+fs+4);
      ctx.restore();
    }catch(_){}
  }
});

/* ---------- 2D ESP：Rise 风格血条/护甲条 ---------- */
function riseSyncEsp2d(){
  const m=getMod('2D ESP'); if(!m)return;
  const v=n=>{const s=m.settings.find(x=>x.n===n);return s?(s.t==='b'?!!s.v:s.vals?s.vals[s.v]:s.v):null;};
  riseSync(m,'esp2d',{
    box:v('Box'),health:v('Health Bar Mode'),armor:v('Armor Bar'),
    targets:v('Targets'),player:v('Player'),invisibles:v('Invisibles'),
    animals:v('Animals'),mobs:v('Mobs'),teammates:v('Player Teammates'),glow:v('Glow')
  });
}
register({
  name:'2D ESP',
  desc:'玩家周围显示 2D 血条与护甲条（Rise 移植）',
  cat:'Visual',
  nm:{l:'esp2d',ls:'esp2d',n:'2D ESP',ns:'2D ESP'},
  alias:['Rise ESP2D','二维透视'],
  settings:[
    {t:'e',n:'Box',d:'框样式',k:'riseEspBox',v:0,vals:['Normal','CS','None']},
    {t:'e',n:'Health Bar Mode',d:'血条样式',k:'riseEspHp',v:0,vals:['Health','Standard','Gradient','None']},
    {t:'b',n:'Armor Bar',d:'显示护甲条',k:'riseEspArmor',v:0},
    {t:'b',n:'Targets',d:'只显示当前目标',k:'riseEspTargets',v:0},
    {t:'b',n:'Player',d:'显示玩家',k:'riseEspPlayer',v:1},
    {t:'b',n:'Invisibles',d:'显示隐身',k:'riseEspInvis',v:0},
    {t:'b',n:'Animals',d:'显示动物',k:'riseEspAnimals',v:0},
    {t:'b',n:'Mobs',d:'显示生物',k:'riseEspMobs',v:0},
    {t:'b',n:'Player Teammates',d:'显示队友',k:'riseEspTeam',v:1},
    {t:'b',n:'Glow',d:'发光框',k:'riseEspGlow',v:0}
  ],
  onRender:riseSyncEsp2d,
  onEnable(){riseSyncEsp2d();}
});

/* ---------- BPS Counter：Rise 原作 BPSCounter ---------- */
let riseBpsClicks=0, riseBpsAcc=0, riseBpsVal=0;
try{
  window.addEventListener('mousedown',()=>{riseBpsClicks++;},{passive:true});
  window.addEventListener('touchstart',()=>{riseBpsClicks++;},{passive:true});
}catch(_){}
register({
  name:'BPS Counter',
  desc:'显示每秒点击次数（Rise 移植）',
  cat:'Visual',
  nm:{l:'bpscounter',ls:'bps counter',n:'BPS Counter',ns:'BPS Counter'},
  alias:['BPS','每秒点击'],
  settings:[{t:'n',n:'X Offset',d:'水平偏移',k:'riseBpsX',v:200,min:-400,max:400,step:1},
            {t:'n',n:'Y Offset',d:'垂直偏移',k:'riseBpsY',v:246,min:-400,max:400,step:1}],
  renderOrder:2,
  onRender(dt){
    const m=getMod('BPS Counter'); if(!m||!m.on)return;
    if(typeof window.__erosStatusFresh!=='function'||!window.__erosStatusFresh())return;
    riseBpsAcc+=dt||0.016;
    if(riseBpsAcc>=1){riseBpsVal=riseBpsClicks/riseBpsAcc;riseBpsClicks=0;riseBpsAcc=0;}
    const ox=(m.settings.find(x=>x.n==='X Offset')||{v:200}).v;
    const oy=(m.settings.find(x=>x.n==='Y Offset')||{v:246}).v;
    try{
      ctx.save();
      ctx.font='700 14px "Product Sans","Segoe UI",sans-serif';ctx.textBaseline='top';
      ctx.fillStyle='rgba(255,255,255,.92)';
      ctx.fillText(riseBpsVal.toFixed(2)+' BPS',CX+ox,CY+oy);
      ctx.restore();
    }catch(_){}
  }
});

/* ---------- KillAura 别名：与原版 Rise 模块名对齐（实现复用 Aura） ----------
 * 不单独 register：ErosClient 的 Aura 已是 Rise KillAura 的等价实现，
 * 重复注册会被 buildModules 的去重合并，还会在源码审计里制造噪声。
 * 这里在启动时把 Rise 的名称/别名挂到 Aura 定义上，让搜索与显示都能命中。 */
try{
  const _aura=getMod('Aura');
  if(_aura){
    const _names=['KillAura','Kill Aura','AimAura','ForceField','Force Field','killaura'];
    if(!Array.isArray(_aura.alias))_aura.alias=[];
    for(const _n of _names)if(_aura.alias.indexOf(_n)<0)_aura.alias.push(_n);
  }
}catch(_){}

/* ---------- UnLock：解锁受限武器与外观（Rise 移植） ----------
 * 上游 modules/Misc/UnLock.js 通过 rise-misc 通道把 enabled 同步到游戏帧，
 * 游戏内 hook ToyWeaponAccess.canUse / GHProgress 档案。ErosClient 的账号解锁
 * 与 LoginSpoof/AccountSuite 已覆盖同一权威面，这里只做通道同步与总开关，
 * 避免在游戏帧里重复钩住同一批私有 API。 */
function riseSyncUnlock(){
  const m=getMod('UnLock'); if(!m)return;
  const mode=m.settings.find(x=>x.n==='Mode');
  const cfg={channel:'rise-misc',type:'config',module:'unlock',enabled:!!m.on,
    mode:mode&&mode.vals?mode.vals[mode.v||0]:'全部'};
  const t=riseTarget(); if(!t)return;
  try{t.win.postMessage(cfg,t.origin);}catch(_){}
}
register({
  name:'UnLock',
  desc:'解锁受限武器与外观（Rise 移植）',
  cat:'Misc',
  nm:{l:'unlock',ls:'un lock',n:'UnLock',ns:'Un Lock'},
  alias:['解锁','Rise 解锁'],
  settings:[
    {t:'e',n:'Mode',d:'解锁范围',k:'riseUnlockMode',v:0,vals:['全部','仅武器','仅外观']}
  ],
  onRender:riseSyncUnlock,
  onEnable(){riseSyncUnlock();}
});

/* ---------- ToggleSounds：切换模块时播放音效（Rise 移植） ---------- */
register({
  name:'ToggleSounds',
  desc:'切换模块时播放 Rise 音效（Rise 移植）',
  cat:'Misc',
  nm:{l:'togglesounds',ls:'toggle sounds',n:'ToggleSounds',ns:'Toggle Sounds'},
  alias:['切换音效','Rise 音效'],
  defaultOn:false,
  settings:[
    {t:'e',n:'Sound',d:'音效包',k:'riseToggleSound',v:1,vals:['Smooth','Celestial','Nursultan']},
    {t:'n',n:'Volume',d:'音量',k:'riseToggleVol',v:1,min:0,max:1,step:0.1}
  ],
  onEnable(){}
});

/* ---------- 诊断出口 ---------- */
try{
  window.__erosclientRiseModules={
    ported:['CookieLogin','TEST','Rise TargetHUD','2D ESP','BPS Counter','UnLock','ToggleSounds'],
aliases:['KillAura -> Aura'],
    upstream:'github.com/LoHJG/rise-potatoepic@main',
    version:'2.0.0',
    sync:riseSync
  };
}catch(_){}
} catch (_e) {
  try{window.__SX_FAIL.push('mods/rise.js');}catch(_){}
  try{__SX_ERRS.push('SEG@mods/rise.js: '+(_e&&_e.message));}catch(_){}
}
;try{window.__SX_SEGS.push('mods/rise.js')}catch(_){}
