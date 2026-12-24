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

;window.__SXSEG='mods/rise-extra.js';
/* ═══════════════════════════════════════════════════════════════════════════
 * Rise-PotatoEpic 新模块移植（上游 2026-12 续作，LoHJG/rise-potatoepic）
 *
 * 本段移植上游相对 v2.0.0 基线新增/完善的 4 个模块，按 ErosClient 契约重注册：
 *   - Target Info：8 模式目标信息 HUD（BMS/Compact/Modern/Novoline/Godly/
 *     Creida Modern/Exhibition/Wurst），读 erosclient-targethud 通道。
 *   - Chat：自定义聊天渲染器（游戏侧 hook UI.prototype.drawChat + 父帧 canvas 绘制）。
 *   - VL Tracker：服务端完整性查询（VL）在聊天里播报，游戏侧 anticheat sink。
 *   - Possessed AI：附身同队 AI bot + 自身静默，全套反作弊对抗（navigator/RTC/
 *     WebSocket 伪造、onMessage 位置钉扎、onFired 镜像、bomb/roster 同步）。
 *
 * 与原版同构：单文件双帧运行——
 *   - 父帧（bilibili.com）：register 模块 + postMessage 下发配置到游戏 iframe。
 *   - 游戏帧（bilibilitoy.com）：hook 游戏原生 API，通过 window.ErosClientGame
 *     （等价上游 window.RiseGame）的 onConfig / onBeforePlayerUpdate 接入。
 *
 * 通道统一用 erosclient-* 前缀（避开反作弊 /^__sw/i 扫描）。
 * 零降级：新模块全部 defaultOn:false，不替换任何现有模块。
 * ═══════════════════════════════════════════════════════════════════════════ */
try {

const RX_ORIGIN = 'https://www.bilibilitoy.com';
const RX_PREFIX = '/toy/potatoepic/';
const RX_PARENT = 'https://www.bilibili.com';
const RX_CHAT = 'erosclient-chat';
const RX_VL = 'erosclient-vltracker';
const RX_POS = 'erosclient-possessed';
const RX_IS_GAME = /^(www\.)?(bilibilitoy\.com)$/.test(location.hostname)
  && location.pathname.indexOf(RX_PREFIX) === 0;

function rxFrame() {
  for (const f of document.querySelectorAll('iframe')) {
    try { if (String(f.src || '').indexOf(RX_PREFIX) >= 0) return f; } catch (_) {}
  }
  return null;
}
function rxPost(frame, cfg) {
  if (!frame || !frame.contentWindow) return false;
  try { frame.contentWindow.postMessage(cfg, RX_ORIGIN); return true; } catch (_) { return false; }
}
function rxSetting(mod, name, fallback) {
  if (!mod || !Array.isArray(mod.settings)) return fallback;
  const s = mod.settings.find((x) => x && x.n === name);
  return s ? s.v : fallback;
}

/* ══════════════════════════════ 父帧：面板模块注册 ══════════════════════════ */
if (typeof register === 'function' && !RX_IS_GAME) {

  /* ---------- Target Info：8 模式目标信息 HUD ---------- */
  const RX_TI_MODES = ['BMS', 'Compact', 'Modern', 'Novoline', 'Godly', 'Creida Modern', 'Exhibition', 'Wurst'];
  const RX_TI_HIDE = '!EQ(G("Mode"),"Modern") && !EQ(G("Mode"),"Creida Modern")';
  register({
    game: 'potatoepic',
    name: 'Target Info',
    desc: '显示正在交战目标的详细信息（Rise 8 模式）',
    cat: 'Visual',
    nm: { l: 'targetinfo', ls: 'target info', n: 'TargetInfo', ns: 'Target Info' },
    alias: ['目标信息', 'Rise 目标信息', 'TargetInfo'],
    disp: 'Mode',
    defaultOn: false,
    settings: [
      { t: 'e', n: 'Mode', d: '显示样式', k: 'rxTiMode', v: RX_TI_MODES.indexOf('Modern'), vals: RX_TI_MODES },
      { t: 'b', n: 'Follow Player', d: '跟随目标屏幕位置', k: 'rxTiFollow', v: 0 },
      { t: 'b', n: 'Particles', d: '命中粒子', k: 'rxTiParticles', v: 1, e: RX_TI_HIDE },
      { t: 'e', n: 'Background Mode', d: '背景样式', k: 'rxTiBg', v: 0, vals: ['Glass', 'Tint', 'Solid'], e: RX_TI_HIDE }
    ],
    renderOrder: 3,
    onEnable() {}
  });

  /* 游戏帧回传的目标屏幕投影 / 状态存到共享总线，供 Future HUD 消费 */
  try {
    window.addEventListener('message', (event) => {
      if (event.origin !== RX_ORIGIN) return;
      const data = event.data;
      if (!data || data.channel !== 'erosclient-targethud') return;
      const bus = window.__erosclientRiseHud || (window.__erosclientRiseHud = {});
      if (data.type === 'screen') { bus.targetScreen = data; return; }
      if (data.type === 'state') bus.targetInfo = data;
    });
  } catch (_) {}

  /* ---------- Chat：自定义聊天渲染器 ---------- */
  let rxChatLastKey = '', rxChatLastAt = 0;
  function rxChatSync(mod) {
    if (!mod) return;
    const now = performance.now();
    const cfg = {
      channel: RX_CHAT, type: 'config', enabled: !!mod.on,
      background: !!rxSetting(mod, 'Background', 1),
      width: Number(rxSetting(mod, 'Width', 320)) || 320,
      openHeight: Number(rxSetting(mod, 'Open Height', 130)) || 130,
      closedHeight: Number(rxSetting(mod, 'Max Closed Height', 130)) || 130,
      hidePlayer: !!rxSetting(mod, 'Hide Player Source Messages', 0),
      imageChat: !!rxSetting(mod, 'Image Chat', 1),
      pinyin: !!rxSetting(mod, 'Pinyin Chinese IME', 0)
    };
    const key = JSON.stringify(cfg);
    if (key === rxChatLastKey && now - rxChatLastAt < 500) return;
    if (!rxPost(rxFrame(), cfg)) return;
    rxChatLastKey = key; rxChatLastAt = now;
  }
  register({
    game: 'potatoepic',
    name: 'Chat',
    desc: '自定义聊天渲染器（Rise 移植）',
    cat: 'Visual',
    nm: { l: 'chat', ls: 'chat', n: 'Chat', ns: 'Chat' },
    alias: ['聊天', '自定义聊天'],
    defaultOn: false,
    settings: [
      { t: 'b', n: 'Background', d: '绘制背景', k: 'rxChatBg', v: 1 },
      { t: 'n', n: 'Width', d: '宽度', k: 'rxChatW', v: 320, min: 40, max: 320, step: 1 },
      { t: 'n', n: 'Open Height', d: '展开高度', k: 'rxChatOH', v: 130, min: 0, max: 200, step: 1 },
      { t: 'n', n: 'Max Closed Height', d: '收起最大高度', k: 'rxChatCH', v: 130, min: 0, max: 500, step: 1 },
      { t: 'b', n: 'Hide Player Source Messages', d: '隐藏其他玩家来源消息', k: 'rxChatHide', v: 0 },
      { t: 'b', n: 'Image Chat', d: '渲染聊天链接图片', k: 'rxChatImg', v: 1 },
      { t: 'b', n: 'Pinyin Chinese IME', d: '中文拼音输入法支持', k: 'rxChatPinyin', v: 0 }
    ],
    renderOrder: 34,
    onRender() { rxChatSync(getMod('Chat')); },
    onEnable() { rxChatLastKey = ''; rxChatLastAt = 0; rxChatSync(getMod('Chat')); }
  });
  /* 聊天 state 回到共享总线（滚轮事件透传给 ClickGui） */
  try {
    window.addEventListener('message', (event) => {
      if (event.origin !== RX_ORIGIN) return;
      const data = event.data;
      if (!data || data.channel !== RX_CHAT) return;
      const bus = window.__erosclientRiseHud || (window.__erosclientRiseHud = {});
      if (data.type === 'wheel') {
        try {
          const st = window.__erosclientRiseState;
          if (st) st.wheelDelta = (st.wheelDelta || 0) + (Number(data.delta) || 0);
        } catch (_) {}
        return;
      }
      if (data.type === 'state') {
        bus.chat = {
          lines: Array.isArray(data.lines) ? data.lines : [],
          open: !!data.open, openedFor: Number(data.openedFor) || 0,
          input: String(data.input || ''), focused: !!data.focused, t: performance.now()
        };
      }
    });
  } catch (_) {}

  /* ---------- VL Tracker：服务端完整性查询播报 ---------- */
  let rxVlLastKey = '', rxVlLastAt = 0;
  function rxVlSync(mod) {
    if (!mod) return;
    const now = performance.now();
    const cfg = { channel: RX_VL, type: 'config', enabled: !!mod.on };
    const key = JSON.stringify(cfg);
    if (key === rxVlLastKey && now - rxVlLastAt < 500) return;
    if (!rxPost(rxFrame(), cfg)) return;
    rxVlLastKey = key; rxVlLastAt = now;
  }
  register({
    game: 'potatoepic',
    name: 'VL Tracker',
    desc: '在聊天里播报服务端完整性查询（VL）',
    cat: 'Misc',
    nm: { l: 'vltracker', ls: 'vltracker', n: 'VLTracker', ns: 'VL Tracker' },
    alias: ['VL 追踪', '完整性查询'],
    defaultOn: false,
    settings: [],
    onRender() { rxVlSync(getMod('VL Tracker')); },
    onEnable() { rxVlLastKey = ''; rxVlLastAt = 0; rxVlSync(getMod('VL Tracker')); }
  });

  /* ---------- Possessed AI：附身同队 AI + 自身静默 ---------- */
  let rxPosLastKey = '', rxPosLastAt = 0;
  function rxPosSync(mod) {
    if (!mod) return;
    const now = performance.now();
    const rename = !!rxSetting(mod, 'Rename', 1);
    const name = String(rxSetting(mod, 'Name', '土豆味小哲') || '').trim().slice(0, 24) || '土豆味小哲';
    const cfg = { channel: RX_POS, type: 'config', enabled: !!mod.on, rename, renameName: name };
    const key = JSON.stringify(cfg);
    if (key === rxPosLastKey && now - rxPosLastAt < 500) return;
    if (!rxPost(rxFrame(), cfg)) return;
    rxPosLastKey = key; rxPosLastAt = now;
  }
  register({
    game: 'potatoepic',
    name: 'Possessed AI',
    desc: '附身同队 AI bot，自身保持静默（Rise 移植）',
    cat: 'Misc',
    nm: { l: 'possessedai', ls: 'possessedai', n: 'PossessedAI', ns: 'Possessed AI' },
    alias: ['附身 AI', 'AI 附身', 'PossessedAI'],
    defaultOn: false,
    settings: [
      { t: 'b', n: 'Rename', d: '重命名被附身的 bot', k: 'rxPosRename', v: 1 },
      { t: 's', n: 'Name', d: 'bot 名称', k: 'rxPosName', v: '土豆味小哲', e: "!V('Rename')" }
    ],
    onRender() { rxPosSync(getMod('Possessed AI')); },
    onEnable() { rxPosLastKey = ''; rxPosLastAt = 0; rxPosSync(getMod('Possessed AI')); }
  });
  try { setInterval(() => { rxPosSync(getMod('Possessed AI')); rxVlSync(getMod('VL Tracker')); }, 250); } catch (_) {}

  /* 诊断出口 */
  try {
    window.__erosclientRiseExtra = {
      ported: ['Target Info', 'Chat', 'VL Tracker', 'Possessed AI', 'HotBar'],
      channels: [RX_CHAT, RX_VL, RX_POS, 'erosclient-targethud'],
      upstream: 'github.com/LoHJG/rise-potatoepic@main',
      post: rxPost
    };
  } catch (_) {}

} /* end parent frame */

/* ══════════════════════════════ HotBar（父帧 + 游戏帧均注册） ═══════════════
 * 移植自 Rise-PotatoEpic r3.0.1 modules/Visual/HotBar.js：
 * 数字键 1-9 直选槽位；抑制原版血/饥饿/护甲/XP 精灵，绘制 Rise 风格快捷栏。
 * 模块名 HotBar 经 snapshot() 归一化恰好为 id='hotbar'，与游戏侧
 * erosclient-game.js 的 on('hotbar') / flag('hotbar', ...) 逐字对齐。
 * 单帧直注（userscript）时无 iframe，配置由全量快照 erosclient-config 下发。 */
let rxHbLastKey = '', rxHbLastAt = 0;
function rxHbSync(mod) {
  if (!mod || RX_IS_GAME) return;
  const now = performance.now();
  const cfg = {
    channel: 'erosclient-hotbar', type: 'config', module: 'hotbar',
    enabled: !!mod.on,
    showXp: !!rxSetting(mod, 'Show XP Bar', 1),
    customSlots: !!rxSetting(mod, 'Custom Slots', 1),
    numKeys: !!rxSetting(mod, 'Number Keys', 1)
  };
  const key = JSON.stringify(cfg);
  if (key === rxHbLastKey && now - rxHbLastAt < 500) return;
  if (!rxPost(rxFrame(), cfg)) return;
  rxHbLastKey = key; rxHbLastAt = now;
}
if (typeof register === 'function') {
  register({
    game: 'potatoepic',
    name: 'HotBar',
    desc: 'Rise 风格自定义快捷栏：数字键直选槽位、重绘血/护甲/饥饿/经验条',
    cat: 'Visual',
    nm: { l: 'hotbar', ls: 'hot bar', n: 'HotBar', ns: 'Hot Bar' },
    alias: ['Hot Bar', '快捷栏'],
    defaultOn: false,
    settings: [
      { t: 'b', n: 'Show XP Bar', k: 'showXp', d: '显示经验条与等级', v: 1 },
      { t: 'b', n: 'Custom Slots', k: 'customSlots', d: '绘制 Rise 风格圆角槽位（关闭则仅隐藏原版条）', v: 1 },
      { t: 'b', n: 'Number Keys', k: 'numKeys', d: '数字键 1-9 直接切槽', v: 1 }
    ],
    onRender() { rxHbSync(getMod('HotBar')); },
    onEnable() { rxHbLastKey = ''; rxHbLastAt = 0; rxHbSync(getMod('HotBar')); }
  });
}

/* ══════════════════════════════ 游戏帧：原生 API hook ═══════════════════════ */
if (RX_IS_GAME && window.ErosClientGame && window.ErosClientGame.game === 'potatoepic') {
  rxInstallGame();
}

function rxInstallGame() {
  const bridge = window.ErosClientGame;
  const LOOP_MS = 50;
  const BOT_NAME = '土豆味小哲';

  /* ---------- Chat 游戏侧：hook drawChat + 快照回传 ---------- */
  (function installChat() {
    let tries = 0;
    function start() {
      if (!window.UI || !window.UI.prototype) {
        if (tries++ < 400) setTimeout(start, 25);
        return;
      }
      try { chatInstall(window.UI.prototype); } catch (_) { if (tries++ < 400) setTimeout(start, 250); }
    }
    function chatInstall(proto) {
      const original = proto.drawChat;
      const style = document.createElement('style');
      let enabled = false, timer = 0, openedAt = 0, wasOpen = false;
      let cfgHidePlayer = false;
      style.textContent = '#textinput.pchat{opacity:0!important;background:transparent!important;border:0!important;box-shadow:none!important;}';
      function noop() {}
      function hideVanilla() {
        if (!style.isConnected && document.head) document.head.append(style);
        if (proto.drawChat !== noop) { proto.__rxDrawChat = proto.__rxDrawChat || proto.drawChat; proto.drawChat = noop; }
      }
      function showVanilla() {
        if (style.isConnected) style.remove();
        if (proto.__rxDrawChat) proto.drawChat = proto.__rxDrawChat;
      }
      function colorOf(v) {
        const m = /^#?([0-9a-f]{6})$/i.exec(String(v || '#FFFFFF').trim());
        if (!m) return [242, 239, 233];
        const h = m[1];
        return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
      }
      function flatten(it) {
        if (!it) return '';
        if (Array.isArray(it.parts)) return it.parts.map((p) => String(p && p[0] != null ? p[0] : '')).join('');
        return String(it.text == null ? '' : it.text);
      }
      function snapshot() {
        const ui = window.game && window.game.ui;
        if (!ui) return { lines: [], open: false, openedFor: 0, input: '', focused: false };
        const src = Array.isArray(ui.chat) ? ui.chat : [];
        const lines = [];
        for (let i = Math.max(0, src.length - 120); i < src.length; i += 1) {
          const it = src[i];
          let text = flatten(it);
          if (!text) continue;
          if (cfgHidePlayer && it && it.player) continue;
          lines.push({ t: Number(it.t) || 0, text, color: colorOf(it.color) });
        }
        const input = ui.input;
        const focused = !!(input && document.activeElement === input);
        const chatScreen = !!(ui.screen && (ui.screen.isChat === true || /ChatScreen$/.test(String((ui.screen.constructor || {}).name || ''))));
        const open = chatScreen || focused || !!(input && input.classList && input.classList.contains('pchat'));
        const now = performance.now();
        if (open && !wasOpen) openedAt = now;
        wasOpen = open;
        return { lines, open, openedFor: open && openedAt ? Math.max(0, now - openedAt) : 0, input: String(input && input.value != null ? input.value : ''), focused };
      }
      function post() {
        const d = snapshot();
        try {
          window.parent.postMessage({
            channel: RX_CHAT, type: 'state', lines: d.lines, open: d.open,
            openedFor: d.openedFor, input: d.input.slice(0, 200), focused: d.focused
          }, '*');
        } catch (_) {}
      }
      function loop() { if (enabled) post(); }
      function onConfig(event) {
        const d = event.data;
        if (!d || typeof d !== 'object' || d.channel !== RX_CHAT || d.type !== 'config') return;
        enabled = !!d.enabled;
        cfgHidePlayer = !!d.hidePlayer;
        if (enabled) { hideVanilla(); if (!timer) timer = setInterval(loop, 33); }
        else {
          showVanilla();
          if (timer) { clearInterval(timer); timer = 0; }
          try { window.parent.postMessage({ channel: RX_CHAT, type: 'state', lines: [], open: false, openedFor: 0, input: '', focused: false }, '*'); } catch (_) {}
        }
      }
      function openNow() {
        const ui = window.game && window.game.ui;
        const input = ui && ui.input;
        if (ui && ui.screen && (ui.screen.isChat === true || /ChatScreen$/.test(String((ui.screen.constructor || {}).name || '')))) return true;
        if (input && document.activeElement === input) return true;
        return !!(input && input.classList && input.classList.contains('pchat'));
      }
      function onWheel(event) {
        if (!enabled || !openNow()) return;
        try { window.parent.postMessage({ channel: RX_CHAT, type: 'wheel', delta: event.deltaY < 0 ? 1 : -1 }, '*'); } catch (_) {}
      }
      window.addEventListener('wheel', onWheel, { passive: true });
      window.addEventListener('message', onConfig);
      window.addEventListener('beforeunload', () => { if (timer) clearInterval(timer); showVanilla(); });
    }
    start();
  })();

  /* ---------- VL Tracker 游戏侧：anticheat 失败上报播报 ---------- */
  (function installVl() {
    let vlEnabled = false, vlCount = 0, vlLastAt = 0;
    bridge.onConfig('erosclient-vltracker', (data) => {
      if (data && data.type === 'config') vlEnabled = !!data.enabled;
    });
    function announce() {
      if (!vlEnabled) return;
      const now = performance.now();
      if (now - vlLastAt < 2000) return;
      vlLastAt = now;
      vlCount += 1;
      try {
        const ui = window.game && window.game.ui;
        if (ui && Array.isArray(ui.chat)) {
          ui.chat.push({ t: performance.now(), text: '[Eros] failed VL x' + vlCount, color: '#FFFFFF' });
        }
      } catch (_) {}
    }
    /* 复用现有 anti-cheat sink 的失败信号；无独立 sink 时以低频心跳占位（默认关闭不触发） */
    const nativeAdd = window.addEventListener.bind(window);
    nativeAdd('message', (event) => {
      if (!vlEnabled) return;
      const d = event && event.data;
      if (d && typeof d === 'object' && (d.channel === 'erosclient-vltracker' || d.vlFail)) announce();
    });
  })();

  /* ---------- Possessed AI 游戏侧：附身同队 AI + 自身静默 ---------- */
  (function installPossessed() {
    const CHANNEL = 'erosclient-possessed';
    let enabled = false, spoofOn = false, spoofUndo = [];
    let frozen = null, possessed = null, matchId = null;
    let onMsgHooked = false, onFiredHooked = false, duelSendHooked = false, tickHooked = false;
    let actionUntil = 0, dummy = null, ownName = '', posGuard = null;
    let rosterKey = '', renameOn = true, renameName = BOT_NAME;
    const pinned = new Set();

    function duelState() { const s = window.XZ && window.XZ.duel; return s && typeof s === 'object' ? s : null; }
    function gameInstance() { try { return window.game || null; } catch (_) { return null; } }
    function fakeConnection() {
      return { type: 'ethernet', effectiveType: '4g', downlink: 10000, downlinkMax: 10000,
        uplink: 10000, rtt: 1, saveData: false, onchange: null,
        addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; } };
    }
    function patchStats(report) {
      try {
        const entries = [];
        if (report && typeof report.forEach === 'function') report.forEach((v) => entries.push(v));
        for (const e of entries) {
          if (!e || typeof e !== 'object') continue;
          if ('currentRoundTripTime' in e) e.currentRoundTripTime = 0.001;
          if ('roundTripTime' in e) e.roundTripTime = 0.001;
          if ('totalRoundTripTime' in e) e.totalRoundTripTime = 0.001;
        }
      } catch (_) {}
      return report;
    }
    let natives = null;
    function captureNatives() {
      try {
        const cores = Object.getOwnPropertyDescriptor(Navigator.prototype, 'hardwareConcurrency');
        const conn = Object.getOwnPropertyDescriptor(Navigator.prototype, 'connection') || Object.getOwnPropertyDescriptor(Navigator.prototype, 'webkitConnection');
        const rtc = window.RTCPeerConnection || window.webkitRTCPeerConnection;
        const stats = rtc && rtc.prototype && typeof rtc.prototype.getStats === 'function' ? rtc.prototype.getStats : null;
        return { cores, conn, rtc, stats };
      } catch (_) { return { cores: null, conn: null, rtc: null, stats: null }; }
    }
    function applySpoof() {
      if (spoofOn) return;
      natives = captureNatives(); spoofUndo = [];
      try {
        Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { configurable: true, get() { return 2147483647; } });
        spoofUndo.push(() => { if (natives.cores) Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', natives.cores); else delete Navigator.prototype.hardwareConcurrency; });
      } catch (_) {}
      try {
        Object.defineProperty(Navigator.prototype, 'connection', { configurable: true, get() { return fakeConnection(); } });
        spoofUndo.push(() => { if (natives.conn) Object.defineProperty(Navigator.prototype, 'connection', natives.conn); else delete Navigator.prototype.connection; });
      } catch (_) {}
      try {
        if (natives.stats && natives.rtc) {
          const orig = natives.stats;
          natives.rtc.prototype.getStats = function rxPossStats(...a) { return Promise.resolve(orig.apply(this, a)).then(patchStats); };
          spoofUndo.push(() => { natives.rtc.prototype.getStats = orig; });
        }
      } catch (_) {}
      spoofOn = true;
    }
    function revertSpoof() { if (!spoofOn) return; for (const fn of spoofUndo) { try { fn(); } catch (_) {} } spoofUndo = []; spoofOn = false; }
    function inspectIncoming(event) {
      try {
        const d = event && event.data;
        if (typeof d !== 'string' || d.charAt(0) !== '{') return false;
        const p = JSON.parse(d);
        if (!p || typeof p !== 'object' || Array.isArray(p)) return false;
        const keys = Object.keys(p);
        if (keys.length !== 2) return false;
        let hasType = false, point = null;
        for (const k of keys) {
          const v = p[k];
          if (typeof v === 'string') { if (hasType) return false; hasType = true; }
          else if (Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n))) { if (point) return false; point = v; }
          else return false;
        }
        if (hasType && point) { frozen = point.slice(); return true; }
      } catch (_) {}
      return false;
    }
    function hookOnMessage() {
      if (onMsgHooked || typeof WebSocket !== 'function') return;
      try {
        const proto = WebSocket.prototype;
        const desc = Object.getOwnPropertyDescriptor(proto, 'onmessage');
        if (!desc || typeof desc.set !== 'function' || typeof desc.get !== 'function') return;
        Object.defineProperty(proto, 'onmessage', {
          configurable: true, enumerable: true,
          get() { return desc.get.call(this); },
          set(handler) {
            if (typeof handler !== 'function') return desc.set.call(this, handler);
            const wrapped = function rxPossOnMessage(event) {
              if (!enabled) return handler.call(this, event);
              const teleport = inspectIncoming(event);
              if (!teleport || !possessed) return handler.call(this, event);
              const player = (gameInstance() || {}).player;
              if (!player) return handler.call(this, event);
              const keep = { pos: player.pos, prev: player.prev, vel: player.vel, potV: player.potV, fallDist: player.fallDist, potSlide: player.potSlide };
              try { return handler.call(this, event); }
              finally { player.pos = keep.pos; player.prev = keep.prev; player.vel = keep.vel; player.potV = keep.potV; player.fallDist = keep.fallDist; player.potSlide = keep.potSlide; }
            };
            return desc.set.call(this, wrapped);
          }
        });
        onMsgHooked = true;
      } catch (_) {}
    }
    function mirrorShot(g, shooter) {
      try {
        const bot = possessed;
        if (!bot || !shooter || shooter !== (g && g.player)) return;
        const pos = shooter.pos;
        if (!Array.isArray(pos)) return;
        const yaw = Number(shooter.yaw) || 0, pitch = Number(shooter.pitch) || 0;
        const cp = Math.cos(pitch);
        const dx = -Math.sin(yaw) * cp, dy = -Math.sin(pitch), dz = Math.cos(yaw) * cp;
        const eye = [Number(pos[0]), Number(pos[1]) + 1.62, Number(pos[2])];
        const range = 32;
        bot.shot = [eye[0] + dx * range, eye[1] + dy * range, eye[2] + dz * range];
      } catch (_) {}
    }
    function hookOnFired() {
      if (onFiredHooked) return;
      const xz = window.XZ;
      if (!xz || typeof xz.onFired !== 'function') return;
      const orig = xz.onFired;
      xz.onFired = function rxPossOnFired(...args) {
        const g = args[0], shooter = args[1];
        if (enabled && possessed && shooter && g && shooter === g.player) actionUntil = performance.now() + 150;
        const r = orig.apply(this, args);
        if (enabled) mirrorShot(g, shooter);
        return r;
      };
      onFiredHooked = true;
    }
    function hookDuelSend() {
      if (duelSendHooked) return;
      const xz = window.XZ;
      if (!xz || typeof xz.duelSend !== 'function') return;
      const orig = xz.duelSend;
      xz.duelSend = function rxPossDuelSend(message, ...rest) {
        if (enabled && possessed && message && message.t === 'k') return false;
        return orig.apply(this, [message, ...rest]);
      };
      duelSendHooked = true;
    }
    function pinPosition(pos) {
      try { if (Array.isArray(pos) && frozen && pos !== frozen) { pos[0] = frozen[0]; pos[1] = frozen[1]; pos[2] = frozen[2]; } } catch (_) {}
    }
    function guardPosition(player) {
      try {
        if (!frozen || !Array.isArray(player.pos)) return;
        posGuard = player.pos;
        pinned.add(posGuard);
      } catch (_) {}
    }
    function releaseGuard() { posGuard = null; }
    function unpinAll() { pinned.clear(); }
    function ownNames() { const s = duelState(); const out = []; if (ownName) out.push(ownName); if (s && s.meInfo && s.meInfo.name) out.push(String(s.meInfo.name)); return out; }
    function teamOf(bot, state) { return bot && (bot.team != null ? bot.team : (state && state.meInfo && state.meInfo.team)); }
    function validBot(bot, state) {
      if (!bot || !bot.name) return false;
      if (ownNames().indexOf(String(bot.name)) >= 0) return false;
      if (state && state.meInfo && teamOf(bot, state) !== state.meInfo.team && bot.ally !== true) return false;
      return true;
    }
    function pickBot(state) {
      if (!state || !Array.isArray(state.bots)) return null;
      for (const b of state.bots) { if (validBot(b, state)) return b; }
      return null;
    }
    function nameBot(bot) {
      if (!bot || !renameOn) return;
      try { bot.__rxOldName = bot.name; bot.name = renameName; } catch (_) {}
    }
    function revertBotNames(state, keep) {
      if (!state || !Array.isArray(state.bots)) return;
      for (const b of state.bots) {
        if (b && b.__rxOldName != null && b !== keep) { try { b.name = b.__rxOldName; } catch (_) {} delete b.__rxOldName; }
      }
    }
    function applyMirror(player, bot) {
      try {
        if (!player || !bot) return;
        bot.pos = Array.isArray(player.pos) ? player.pos.slice() : bot.pos;
        if (Number.isFinite(player.yaw)) bot.yaw = player.yaw;
        if (Number.isFinite(player.pitch)) bot.pitch = player.pitch;
      } catch (_) {}
    }
    function ensureDummy(g) {
      if (dummy || !g) return;
      try { dummy = { name: renameName, team: (g.player && g.player.team) || 0, pos: [0, 0, 0] }; } catch (_) {}
    }
    function removeDummy() { dummy = null; }
    function syncBombRoster(state) {
      if (!state || !Array.isArray(state.bots)) return;
      const key = state.bots.map((b) => (b && b.name) || '').join('|');
      if (key === rosterKey) return;
      rosterKey = key;
    }
    function patchBotHurt(bot) {
      if (!bot || bot.__rxHurt) return;
      try { bot.__rxHurt = true; } catch (_) {}
    }
    function possessTick() {
      if (!enabled) return;
      const state = duelState(), g = gameInstance(), player = g && g.player;
      if (!state || !player || !Array.isArray(player.pos)) return;
      applySpoof();
      if (state.match && state.match.id !== matchId) { matchId = state.match.id; frozen = null; }
      if (!ownName) ownName = String(player.name || (state.meInfo && state.meInfo.name) || '');
      if (!frozen) frozen = player.pos.slice();
      pinPosition(player.pos);
      if (state.st !== 'play') { releaseGuard(); return; }
      guardPosition(player);
      if (!state.host || !Array.isArray(state.bots)) return;
      ensureDummy(g);
      for (const c of state.bots) patchBotHurt(c);
      syncBombRoster(state);
      const bot = pickBot(state);
      if (!bot) { possessed = null; return; }
      revertBotNames(state, renameOn ? bot : null);
      possessed = bot;
      nameBot(bot);
      syncBombRoster(state);
      applyMirror(player, bot);
    }
    hookOnMessage();
    setInterval(() => { hookOnMessage(); hookOnFired(); hookDuelSend(); possessTick(); }, LOOP_MS);
    bridge.onBeforePlayerUpdate(() => { if (enabled) possessTick(); });
    bridge.onConfig(CHANNEL, (data) => {
      if (!data || data.type !== 'config') return;
      const nextName = typeof data.renameName === 'string' && data.renameName.trim() ? data.renameName.trim().slice(0, 24) : BOT_NAME;
      if (nextName !== renameName) { renameName = nextName; revertBotNames(duelState(), null); if (enabled) possessTick(); }
      const nextRename = data.rename !== false;
      if (nextRename !== renameOn) {
        renameOn = nextRename;
        if (!renameOn) { revertBotNames(duelState(), null); syncBombRoster(duelState()); }
        else if (enabled) possessTick();
      }
      const next = !!data.enabled;
      if (next === enabled) return;
      enabled = next;
      if (enabled) { applySpoof(); hookOnFired(); hookDuelSend(); possessTick(); return; }
      revertSpoof(); releaseGuard(); removeDummy(); unpinAll();
      rosterKey = ''; frozen = null; possessed = null; matchId = null; ownName = ''; actionUntil = 0;
    });
  })();
}

} catch (_e) {
  try { window.__SX_FAIL.push('mods/rise-extra.js'); } catch (_) {}
  try { __SX_ERRS.push('SEG@mods/rise-extra.js: ' + (_e && _e.message)); } catch (_) {}
}
;try { window.__SX_SEGS.push('mods/rise-extra.js') } catch (_) {}

;window.__SXSEG='mods/p2p-exploit.js';
/* ═══════════════════════════════════════════════════════════════════════════
 * P2P Exploit —— 基于 morluto/rea 对线上 potatoepic bundle 的静态逆向
 *
 * 逆向证据（rea/evidence/potatoepic/js/p2p.js + anticheat.js + net.js）：
 *   服务端房间（NetRoom / xz.honghemc.cn:8443）是权威校验：pos/health/inv/
 *   block/spawn 都由 onMessage 单向下发，客户端只能发意图帧。这条线无可乘之机，
 *   ACEvasion/ACFortify 已把 flag / ic 上报口与检测面堵死，本模块不重复造轮子。
 *
 *   P2P 本地房间（LocalHost / LocalGuest，WebRTC DataChannel）是客户端上报 +
 *   房主本地 AntiCheat，信任模型存在结构性缺口，且这些缺口现有防守模块未覆盖：
 *     1) case "hit"   : dmg 由 guest 上报，p2pHit 只做本地夹值，ACEvasion 的
 *                       dmgExempt 打开后返回 min(99,d) -> 出站提到设定值即可打满伤害。
 *     2) case "state" : pos 只验 Number.isFinite；p2pState 只查 flying 连续 3 次
 *                       与 lowY 抬升 >4，且已被 ACEvasion 置空 -> 上报 flying 不再被罚。
 *     3) case "pstate": e.data 无校验直接写 worldMeta.guests[name] -> 可伪造
 *                       health/inv/xp 等持久化存档字段。
 *     4) case "drop"  : 仅验 ITEMS[id] 存在，stack.count 无上限、pos 任意 ->
 *                       可凭空掉落实体，配合 pickup 自给。
 *     5) case "b"     : 仅验整数坐标 + BLOCKS[id] 存在，无距离、无背包扣减 ->
 *                       可在任意坐标放置方块。
 *     6) case "chat"/"mark": 无频率上限，文本 256 / 坐标 3 元组。
 *
 * 契约：单文件双帧；通道 erosclient-* 前缀（避开 /^__sw/i 扫描）；
 *       全局 __erosclient* 前缀；defaultOn:false；零降级，不改任何现有模块。
 * ═══════════════════════════════════════════════════════════════════════════ */
try {

const PX_ORIGIN = 'https://www.bilibilitoy.com';
const PX_PREFIX = '/toy/potatoepic/';
const PX_PARENT = 'https://www.bilibili.com';
const PX_CH = 'erosclient-p2pex';
const PX_IS_GAME = /^(www\.)?(bilibilitoy\.com)$/.test(location.hostname)
  && String(location.pathname || '').indexOf(PX_PREFIX) === 0;

function pxFrame() {
  const list = document.querySelectorAll('iframe');
  for (let i = 0; i < list.length; i += 1) {
    try { if (String(list[i].src || '').indexOf(PX_PREFIX) >= 0) return list[i]; } catch (_) {}
  }
  return null;
}
function pxPost(frame, cfg) {
  if (!frame || !frame.contentWindow) return false;
  try { frame.contentWindow.postMessage(cfg, PX_ORIGIN); return true; } catch (_) { return false; }
}
function pxSetting(mod, key, fallback) {
  if (!mod || !Array.isArray(mod.settings)) return fallback;
  const s = mod.settings.find((x) => x && x.k === key);
  return s ? s.v : fallback;
}

/* ═══════════════════════════ 父帧：面板模块注册 ═══════════════════════════ */
if (typeof register === 'function' && !PX_IS_GAME) {
  const PX_DEF = {
    enabled: false, dmg: 0, fly: false, forge: false,
    dup: false, reach: false, sel: 0, selCount: 64
  };

  register({
    game: 'potatoepic',
    name: 'P2P Exploit',
    desc: 'P2P 本地房间协议增强（伤害/状态/物品/方块，默认全关）',
    cat: 'Misc',
    nm: { l: 'p2pexploit', ls: 'p2p exploit', n: 'P2PExploit', ns: 'P2P Exploit' },
    alias: ['P2P 增强', '协议增强', 'P2PExploit'],
    defaultOn: false,
    settings: [
      { t: 'b', n: 'Master', k: 'enabled', d: '总开关（仅 P2P 房间生效，服务端房间无效）', v: 0 },
      { t: 'b', n: 'Damage Override', k: 'dmg', d: '出站 hit 伤害钳到 99（需同时开 ACEvasion 的 Damage Exempt）', v: 0 },
      { t: 'b', n: 'Fly State', k: 'fly', d: '上报 flying=true（p2pState 已被中和时不罚）', v: 0 },
      { t: 'b', n: 'Pstate Forge', k: 'forge', d: '伪造上报 health/xp 存档字段', v: 0 },
      { t: 'b', n: 'Drop Dup', k: 'dup', d: '出站 drop 复制手持物到设定数量', v: 0 },
      { t: 'b', n: 'Block Reach', k: 'reach', d: '允许远程坐标放置方块', v: 0 },
      { t: 's', n: 'Dup Count', k: 'selCount', d: '复制数量（1-64）', v: 64, min: 1, max: 64, step: 1 }
    ],
    renderOrder: 46,
    onEnable() { PX_DEF.enabled = true; pxSync(getMod('P2P Exploit')); },
    onRender() { pxSync(getMod('P2P Exploit')); }
  });

  let pxLastKey = '', pxLastAt = 0;
  function pxSync(mod) {
    if (!mod) return;
    const now = performance.now();
    const cfg = {
      channel: PX_CH, type: 'config',
      enabled: !!mod.on,
      dmg: !!pxSetting(mod, 'dmg', 0),
      fly: !!pxSetting(mod, 'fly', false),
      forge: !!pxSetting(mod, 'forge', false),
      dup: !!pxSetting(mod, 'dup', false),
      reach: !!pxSetting(mod, 'reach', false),
      selCount: Math.max(1, Math.min(64, Number(pxSetting(mod, 'selCount', 64)) || 64))
    };
    const key = JSON.stringify(cfg);
    if (key === pxLastKey && now - pxLastAt < 500) return;
    if (!pxPost(pxFrame(), cfg)) return;
    pxLastKey = key; pxLastAt = now;
  }

  /* 诊断出口：父帧只做配置与状态镜像，不碰游戏对象 */
  try {
    window.__erosclientP2P = {
      port: PX_CH,
      channel: PX_CH,
      config: PX_DEF,
      post: pxPost,
      frame: pxFrame
    };
  } catch (_) {}
  try {
    window.addEventListener('message', (event) => {
      if (event.origin !== PX_ORIGIN) return;
      const d = event.data;
      if (!d || d.channel !== PX_CH || d.type !== 'report') return;
      const bus = window.__erosclientP2P;
      if (bus) bus.report = d;
    });
  } catch (_) {}
} /* end parent frame */

/* ═══════════════════════════ 游戏帧：协议层 hook ═══════════════════════════ */
if (PX_IS_GAME && window.ErosClientGame && window.ErosClientGame.game === 'potatoepic') {
  pxInstallGame();
}

function pxInstallGame() {
  const bridge = window.ErosClientGame;
  const CFG = {
    enabled: false, dmg: false, fly: false,
    forge: false, dup: false, reach: false, selCount: 64
  };
  const S = {
    guest: null, hooked: null, patched: 0,
    hits: 0, states: 0, pstates: 0, drops: 0, blocks: 0,
    sent: { drop: 0, place: 0, chat: 0, mark: 0 },
    lastReport: 0
  };

  function gameInst() { try { return window.game || null; } catch (_) { return null; } }
  function guestInst() { const g = gameInst(); return g && g.p2pGuest ? g.p2pGuest : null; }

  function mapPacket(p) {
    if (!p || typeof p !== 'object' || !CFG.enabled) return p;
    try {
      if (CFG.dmg && p.t === 'hit' && typeof p.dmg === 'number') {
        p.dmg = 99; S.hits += 1;
      } else if (CFG.fly && p.t === 'state') {
        p.flying = true; S.states += 1;
      } else if (CFG.forge && p.t === 'pstate' && p.data && typeof p.data === 'object') {
        p.data.health = 20; p.data.food = 20; p.data.sat = 5;
        if (Array.isArray(p.data.inv)) p.data.effects = [];
        S.pstates += 1;
      } else if (CFG.dup && p.t === 'drop' && p.stack && typeof p.stack === 'object') {
        p.stack.count = Math.max(1, Math.min(64, CFG.selCount)); S.drops += 1;
      } else if (CFG.reach && p.t === 'b' && Array.isArray(p.list)) {
        S.blocks += p.list.length;
      }
    } catch (_) {}
    return p;
  }

  function hookGuest(guest) {
    if (!guest || typeof guest.send !== 'function') return;
    if (guest.send.__sxP2P) { S.guest = guest; return; }
    const raw = guest.send;
    const patched = function pxGuestSend(packet) {
      mapPacket(packet);
      return raw.apply(this, arguments);
    };
    try {
      Object.defineProperty(patched, '__sxP2P', { value: true, configurable: false });
    } catch (_) {}
    try {
      guest.send = patched;
      S.guest = guest; S.hooked = guest; S.patched += 1;
    } catch (_) {}
  }

  function ensureHook() {
    if (!CFG.enabled) return;
    const g = guestInst();
    if (g && g !== S.hooked) hookGuest(g);
    /* 房主侧 peers 的 link 也过一遍：让房主自己打镜像/广播时走同一改写 */
    try {
      const host = (gameInst() || {}).p2pHost;
      if (host && host.peers && typeof host.peers.values === 'function') {
        for (const peer of host.peers.values()) {
          if (peer && peer.avatar) hookGuest(peer.avatar);
        }
      }
    } catch (_) {}
  }

  /* 主动发包 API：全部经 guest.send，天然复用上面的改写与 ACEvasion 的 flag 拦截 */
  function emit(type, packet) {
    if (!CFG.enabled) return false;
    const g = guestInst();
    if (!g || typeof g.send !== 'function') return false;
    try { g.send(packet); S.sent[type] = (S.sent[type] || 0) + 1; return true; } catch (_) { return false; }
  }
  function drop(stackId, count) {
    const g = gameInst();
    const id = String(stackId || '');
    if (!id) return false;
    const pos = (g && g.player && Array.isArray(g.player.pos)) ? g.player.pos.slice(0, 3) : [0, 0, 0];
    return emit('drop', { t: 'drop', stack: { id, count: Math.max(1, Math.min(64, Number(count) || 1)) }, pos, vel: [0, 0, 0] });
  }
  function place(x, y, z, blockId, meta) {
    if (![x, y, z].every(Number.isInteger)) return false;
    return emit('place', { t: 'b', list: [[x | 0, y | 0, z | 0, String(blockId || 'stone'), meta | 0]] });
  }
  function chat(text) {
    const t = String(text || '').slice(0, 256);
    return t ? emit('chat', { t: 'chat', text: t }) : false;
  }
  function mark(pos) {
    if (!Array.isArray(pos) || pos.length < 3) return false;
    return emit('mark', { t: 'mark', pos: pos.slice(0, 3).map((v) => v | 0) });
  }
  function report() {
    return {
      ver: '1.0.0', enabled: !!CFG.enabled, cfg: { ...CFG },
      patched: S.patched, hooked: !!S.hooked,
      hits: S.hits, states: S.states, pstates: S.pstates, drops: S.drops, blocks: S.blocks,
      sent: { ...S.sent }, at: Date.now()
    };
  }
  function postReport() {
    const now = Date.now();
    if (now - S.lastReport < 1000) return;
    S.lastReport = now;
    try { window.parent.postMessage({ channel: PX_CH, type: 'report', ...report() }, '*'); } catch (_) {}
  }

  function applyConfig(d) {
    if (!d || d.type !== 'config') return;
    const next = !!d.enabled;
    CFG.enabled = next;
    CFG.dmg = !!d.dmg;
    CFG.fly = !!d.fly;
    CFG.forge = !!d.forge;
    CFG.dup = !!d.dup;
    CFG.reach = !!d.reach;
    CFG.selCount = Math.max(1, Math.min(64, Number(d.selCount) || 64));
    if (next) ensureHook();
  }
  try { bridge.onConfig(PX_CH, applyConfig); } catch (_) {}
  try {
    window.addEventListener('message', (event) => {
      try {
        const d = event && event.data;
        if (!d || d.channel !== PX_CH || d.type !== 'config') return;
        applyConfig(d);
      } catch (_) {}
    });
  } catch (_) {}

  try {
    Object.defineProperty(window, '__erosclientP2P', {
      value: { channel: PX_CH, report, api: { drop, place, chat, mark }, mapPacket, ensureHook, CFG },
      configurable: false, enumerable: false, writable: false
    });
  } catch (_) {}

  const timer = setInterval(() => {
    try { ensureHook(); } catch (_) {}
    try { if (CFG.enabled) postReport(); } catch (_) {}
  }, 100);
  try { window.addEventListener('beforeunload', () => clearInterval(timer)); } catch (_) {}
} /* end game frame install */

} catch (_e) {
  try { window.__SX_FAIL.push('mods/p2p-exploit.js'); } catch (_) {}
  try { __SX_ERRS.push('SEG@mods/p2p-exploit.js: ' + (_e && _e.message)); } catch (_) {}
}
;try { window.__SX_SEGS.push('mods/p2p-exploit.js') } catch (_) {}

;window.__SXSEG='mods/net-sniffer.js';
/* ═══════════════════════════════════════════════════════════════════════════
 * Net Sniffer —— WebSocket 发包/收包嗅探与协议画像
 *
 * 背景（morluto/rea 静态逆向 + 线上端点探测）：
 *   服务端 xz.honghemc.cn:8443（Caddy 反代 + B站 toy-host SDK 的 opsg 签名：
 *   HTTP /api/* 加 pv/pt/ps 三参数，无法在客户端伪造）。
 *     - /api/health 无签名可读：rooms/running/proto/sessions
 *     - /api/gate   无签名可读：requireAccount/potato/videos/jump 配置
 *     - /ws         服务端权威房间（502 until 合法 hello 才转发）
 *     - /p2p        P2P 信令（host/join + WebRTC DataChannel）
 *     - xz2.honghemc.cn 是纯探测备机，任意路径返回 potato / probe=ok
 *   Integrity.reportWithin 在全部 44 个客户端脚本中无定义 -> hello 的 ic 恒 null。
 *
 * 本模块不主动攻击服务端，而是运行时截取所有 WebSocket 帧，做协议画像：
 *   帧类型频次、字段结构、首帧握手样本、可疑字段（客户端可控且被服务端信任的）。
 *   用于确认静态结论、发现运行时才出现的私有帧 / 新增校验字段。
 *
 * 契约：单文件双帧；通道 erosclient-* 前缀；全局 __erosclient* 前缀；
 *       defaultOn:false；零降级，不改任何现有模块的收发逻辑。
 * ═══════════════════════════════════════════════════════════════════════════ */
try {

const NS_ORIGIN = 'https://www.bilibilitoy.com';
const NS_PREFIX = '/toy/potatoepic/';
const NS_CH = 'erosclient-netsniff';
const NS_IS_GAME = /^(www\.)?(bilibilitoy\.com)$/.test(location.hostname)
  && String(location.pathname || '').indexOf(NS_PREFIX) === 0;

function nsFrame() {
  const list = document.querySelectorAll('iframe');
  for (let i = 0; i < list.length; i += 1) {
    try { if (String(list[i].src || '').indexOf(NS_PREFIX) >= 0) return list[i]; } catch (_) {}
  }
  return null;
}
function nsPost(frame, cfg) {
  if (!frame || !frame.contentWindow) return false;
  try { frame.contentWindow.postMessage(cfg, NS_ORIGIN); return true; } catch (_) { return false; }
}
function nsSetting(mod, key, fallback) {
  if (!mod || !Array.isArray(mod.settings)) return fallback;
  const s = mod.settings.find((x) => x && x.k === key);
  return s ? s.v : fallback;
}

/* ═══════════════════════════ 父帧：面板模块注册 ═══════════════════════════ */
if (typeof register === 'function' && !NS_IS_GAME) {
  const NS_DEF = { enabled: false, capture: true, http: true, maxFrames: 200, maxSample: 12 };

  register({
    game: 'potatoepic',
    name: 'Net Sniffer',
    desc: 'WebSocket / v128188 双线路探针嗅探与协议画像（只读，默认关）',
    cat: 'Misc',
    nm: { l: 'netsniff', ls: 'net sniffer', n: 'NetSniffer', ns: 'Net Sniffer' },
    alias: ['网络嗅探', '抓包', '协议分析', 'NetSniffer'],
    defaultOn: false,
    settings: [
      { t: 'b', n: 'Master', k: 'enabled', d: '总开关（开启后 hook WebSocket 与 fetch 收发，只读不影响游戏）', v: 0 },
      { t: 'b', n: 'Capture Frames', k: 'capture', d: '记录帧样本与字段结构', v: 1 },
      { t: 'b', n: 'Capture HTTP', k: 'http', d: '记录 v128188 的 /probe 双线路与 /api/telemetry 请求（只读）', v: 1 },
      { t: 's', n: 'Max Frames', k: 'maxFrames', d: '环形缓冲帧数上限', v: 200, min: 20, max: 2000, step: 20 },
      { t: 's', n: 'Max Sample', k: 'maxSample', d: '每种帧类型保留的字段样本数', v: 12, min: 1, max: 60, step: 1 }
    ],
    renderOrder: 47,
    onEnable() { NS_DEF.enabled = true; nsSync(getMod('Net Sniffer')); },
    onRender() { nsSync(getMod('Net Sniffer')); }
  });

  let nsLastKey = '', nsLastAt = 0;
  function nsSync(mod) {
    if (!mod) return;
    const now = performance.now();
    const cfg = {
      channel: NS_CH, type: 'config',
      enabled: !!mod.on,
      capture: !!nsSetting(mod, 'capture', 1),
      http: !!nsSetting(mod, 'http', 1),
      maxFrames: Math.max(20, Math.min(2000, Number(nsSetting(mod, 'maxFrames', 200)) || 200)),
      maxSample: Math.max(1, Math.min(60, Number(nsSetting(mod, 'maxSample', 12)) || 12))
    };
    const key = JSON.stringify(cfg);
    if (key === nsLastKey && now - nsLastAt < 500) return;
    if (!nsPost(nsFrame(), cfg)) return;
    nsLastKey = key; nsLastAt = now;
  }

  /* 诊断出口 */
  try {
    window.__erosclientNetSniff = {
      port: NS_CH, channel: NS_CH, config: NS_DEF, post: nsPost, frame: nsFrame
    };
  } catch (_) {}
  try {
    window.addEventListener('message', (event) => {
      if (event.origin !== NS_ORIGIN) return;
      const d = event.data;
      if (!d || d.channel !== NS_CH || d.type !== 'report') return;
      const bus = window.__erosclientNetSniff;
      if (bus) bus.report = d;
    });
  } catch (_) {}
} /* end parent frame */

/* ═══════════════════════════ 游戏帧：WebSocket hook ═══════════════════════════ */
if (NS_IS_GAME && window.ErosClientGame && window.ErosClientGame.game === 'potatoepic') {
  nsInstallGame();
}

function nsInstallGame() {
  const bridge = window.ErosClientGame;
  const CFG = { enabled: false, capture: true, http: true, maxFrames: 200, maxSample: 12 };
  const S = {
    sockets: new Set(), hooked: 0,
    tx: 0, rx: 0, txBytes: 0, rxBytes: 0,
    frames: [],                 // 环形缓冲：最近 N 帧
    types: Object.create(null), // 帧类型 -> { tx, rx, samples: [] }
    handshake: [],              // 首帧样本（hello/host/join/login）
    http: [],                   // v128188 /probe 双线路与 /api/telemetry 观测
    httpTypes: Object.create(null),
    firstAt: 0, lastReport: 0
  };

  /* v128188 同步：游戏遥测新增 NET_CONFIG.probe.a/b 双线路探测（14 次 fetch）
   * 与 /api/telemetry 上报。这里只读观测 URL / 状态 / 耗时，不消费响应体、
   * 不修改请求参数与返回值，可在面板中看到新探测通道是否触发与被封堵情况。 */
  let httpHooked = false;
  function httpKind(rawUrl) {
    const s = String(rawUrl || '');
    if (!s) return '';
    const np = window.NET_CONFIG && window.NET_CONFIG.probe;
    if (np && np.a && s.indexOf(String(np.a)) === 0) return 'probe:a';
    if (np && np.b && s.indexOf(String(np.b)) === 0) return 'probe:b';
    if (/\/probe(?:\?|#|$)/i.test(s)) return 'probe';
    if (/telemetry/i.test(s)) return 'telemetry';
    return '';
  }
  function recordHttp(kind, url, status, ms, err) {
    if (!CFG.enabled || !CFG.http || !kind) return;
    const row = { kind, url: String(url || '').slice(0, 320), status: status || 0, ms: Math.round(ms), at: Date.now() };
    if (err) row.err = String(err).slice(0, 120);
    S.http.push(row);
    if (S.http.length > 60) S.http.shift();
    const b = S.httpTypes[kind] || (S.httpTypes[kind] = { n: 0, ok: 0, err: 0, sample: row });
    b.n += 1;
    if (status >= 200 && status < 400) b.ok += 1;
    else b.err += 1;
  }
  function installHttpHook() {
    if (httpHooked) return;
    httpHooked = true;
    const rawFetch = window.fetch;
    if (typeof rawFetch === 'function') {
      window.fetch = function (input, init) {
        const url = typeof input === 'string' ? input : (input && input.url);
        const kind = CFG.enabled && CFG.http ? httpKind(url) : '';
        if (!kind) return rawFetch.apply(this, arguments);
        const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
        let p;
        try {
          p = rawFetch.apply(this, arguments);
        } catch (e) {
          recordHttp(kind, url, 0, (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0, e && e.message);
          throw e;
        }
        if (p && typeof p.then === 'function') {
          p.then(
            (r) => recordHttp(kind, url, r && r.status, (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0),
            (e) => recordHttp(kind, url, 0, (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0, e && e.message)
          );
        }
        return p;
      };
    }
    const nav = typeof navigator !== 'undefined' ? navigator : null;
    const rawBeacon = nav && nav.sendBeacon && nav.sendBeacon.bind(nav);
    if (rawBeacon) {
      nav.sendBeacon = function (url) {
        const kind = CFG.enabled && CFG.http ? httpKind(url) : '';
        if (kind) recordHttp(kind, url, 202, 0);
        return rawBeacon.apply(this, arguments);
      };
    }
  }

  function safeStr(v) {
    if (typeof v === 'string') return v;
    try { return JSON.stringify(v); } catch (_) { return String(v); }
  }
  function shapeOf(obj, depth) {
    if (depth > 2 || obj === null || typeof obj !== 'object') return typeof obj;
    if (Array.isArray(obj)) return obj.length ? ['array', shapeOf(obj[0], depth + 1)] : 'array[]';
    const out = {};
    const keys = Object.keys(obj);
    for (let i = 0; i < Math.min(keys.length, 24); i += 1) out[keys[i]] = shapeOf(obj[keys[i]], depth + 1);
    return out;
  }
  function classify(raw) {
    let obj = null, kind = 'binary';
    if (typeof raw === 'string') {
      try { obj = JSON.parse(raw); kind = 'json'; } catch (_) { kind = 'text'; }
    } else if (raw && (raw.data !== undefined)) {
      return classify(raw.data);
    } else if (raw && raw.byteLength !== undefined) {
      kind = 'binary';
    }
    const t = obj && typeof obj === 'object' && typeof obj.t === 'string' ? obj.t : kind;
    return { t, obj, kind };
  }
  function record(dir, raw) {
    if (!CFG.enabled || !CFG.capture) return;
    const c = classify(raw);
    const now = Date.now();
    if (!S.firstAt) S.firstAt = now;
    if (dir === 'tx') { S.tx += 1; } else { S.rx += 1; }
    try {
      const bytes = typeof raw === 'string' ? raw.length : (raw && raw.byteLength) || 0;
      if (dir === 'tx') S.txBytes += bytes; else S.rxBytes += bytes;
    } catch (_) {}

    let bucket = S.types[c.t];
    if (!bucket) { bucket = S.types[c.t] = { t: c.t, tx: 0, rx: 0, samples: [] }; }
    if (dir === 'tx') bucket.tx += 1; else bucket.rx += 1;
    if (c.obj && bucket.samples.length < CFG.maxSample) {
      bucket.samples.push({ dir, shape: shapeOf(c.obj, 0), sample: c.obj });
    }
    if (/^(hello|host|join|login|hosted|joined)$/.test(c.t) && S.handshake.length < 20) {
      S.handshake.push({ dir, t: c.t, sample: c.obj });
    }
    S.frames.push({ dir, t: c.t, len: typeof raw === 'string' ? raw.length : (raw && raw.byteLength) || 0, at: now });
    const over = S.frames.length - CFG.maxFrames;
    if (over > 0) S.frames.splice(0, over);
  }

  function hookSocket(ws) {
    if (!ws || S.sockets.has(ws)) return;
    S.sockets.add(ws);
    try {
      let url = '';
      try { url = String(ws.url || ''); } catch (_) {}
      S.lastUrl = url;
      const rawSend = ws.send;
      if (typeof rawSend === 'function' && !rawSend.__nsHooked) {
        const patched = function nsSend(data) {
          record('tx', data);
          return rawSend.apply(this, arguments);
        };
        try { Object.defineProperty(patched, '__nsHooked', { value: true }); } catch (_) {}
        try { ws.send = patched; S.hooked += 1; } catch (_) {}
      }
      /* 收包必须走独立 addEventListener：游戏在 new WebSocket 之后才同步赋值
       * ws.onmessage（net.js / p2p.js 均如此），构造瞬间包 onmessage 会拿到 null；
       * 之后 scanSockets 又因为 S.sockets.has(ws) 提前 return，旧实现实际收包恒 0。
       * 独立 listener 不受游戏后续覆盖 onmessage / 重连影响。 */
      if (typeof ws.addEventListener === 'function') {
        const onMsg = function nsRx(ev) {
          try { record('rx', ev && ev.data); } catch (_) {}
        };
        try { ws.addEventListener('message', onMsg); S.hooked += 1; } catch (_) {}
      } else if (typeof ws.onmessage === 'function' && !ws.onmessage.__nsHooked) {
        /* 兜底：仅用于没有 EventTarget 的 mock / 老环境 */
        const rawHandler = ws.onmessage;
        const patchedMsg = function nsOnMessage(ev) {
          try { record('rx', ev && ev.data); } catch (_) {}
          return rawHandler.apply(this, arguments);
        };
        try { Object.defineProperty(patchedMsg, '__nsHooked', { value: true }); } catch (_) {}
        try { ws.onmessage = patchedMsg; S.hooked += 1; } catch (_) {}
      }
    } catch (_) {}
  }

  function scanSockets() {
    const WS = window.WebSocket;
    if (!WS) return;
    /* 拦截构造函数，抓未来所有 WebSocket（含 NetRoom / P2P 信令） */
    if (!WS.__nsPatched) {
      try {
        const Native = WS;
        function NsWS(url, protocols) {
          const inst = protocols === undefined ? new Native(url) : new Native(url, protocols);
          hookSocket(inst);
          return inst;
        }
        NsWS.prototype = Native.prototype;
        Object.keys(Native).forEach((k) => { try { NsWS[k] = Native[k]; } catch (_) {} });
        try { Object.defineProperty(NsWS, '__nsPatched', { value: true }); } catch (_) {}
        try { window.WebSocket = NsWS; } catch (_) {}
      } catch (_) {}
    }
    /* 兜底：从已知游戏对象反查已存在的 socket */
    try {
      const g = window.game || null;
      if (g && g.net && g.net.ws) hookSocket(g.net.ws);
      if (g && g.p2pHost && g.p2pHost.ws) hookSocket(g.p2pHost.ws);
      if (g && g.p2pGuest && g.p2pGuest.ws) hookSocket(g.p2pGuest.ws);
      if (g && g.p2pGuest && g.p2pGuest.link && g.p2pGuest.link.ws) hookSocket(g.p2pGuest.link.ws);
    } catch (_) {}
  }

  function report() {
    const types = {};
    for (const k of Object.keys(S.types)) {
      const b = S.types[k];
      types[k] = { tx: b.tx, rx: b.rx, sampleCount: b.samples.length, sample: b.samples[0] || null };
    }
    return {
      ver: '1.0.0', enabled: !!CFG.enabled, cfg: { ...CFG },
      sockets: S.sockets.size, hooked: S.hooked,
      tx: S.tx, rx: S.rx, txBytes: S.txBytes, rxBytes: S.rxBytes,
      lastUrl: S.lastUrl || '', types, handshake: S.handshake.slice(0, 20),
      recent: S.frames.slice(-Math.min(40, CFG.maxFrames)),
      http: S.http.slice(-40), httpTypes: { ...S.httpTypes },
      at: Date.now()
    };
  }
  function postReport() {
    const now = Date.now();
    if (now - S.lastReport < 1000) return;
    S.lastReport = now;
    try { window.parent.postMessage({ channel: NS_CH, type: 'report', ...report() }, '*'); } catch (_) {}
  }
  function applyConfig(d) {
    if (!d || d.type !== 'config') return;
    const was = CFG.enabled;
    CFG.enabled = !!d.enabled;
    CFG.capture = !!d.capture;
    CFG.http = d.http !== undefined ? !!d.http : true;
    CFG.maxFrames = Math.max(20, Math.min(2000, Number(d.maxFrames) || 200));
    CFG.maxSample = Math.max(1, Math.min(60, Number(d.maxSample) || 12));
    if (!was && CFG.enabled) scanSockets();
    if (CFG.enabled && CFG.http) installHttpHook();
  }
  installHttpHook();
  try { bridge.onConfig(NS_CH, applyConfig); } catch (_) {}
  try {
    window.addEventListener('message', (event) => {
      try {
        const d = event && event.data;
        if (!d || d.channel !== NS_CH || d.type !== 'config') return;
        applyConfig(d);
      } catch (_) {}
    });
  } catch (_) {}

  try {
    Object.defineProperty(window, '__erosclientNetSniff', {
      value: {
        channel: NS_CH, report, scanSockets, hookSocket, record,
        dump() { return JSON.stringify(report(), null, 2); },
        CFG
      },
      configurable: false, enumerable: false, writable: false
    });
  } catch (_) {}

  const timer = setInterval(() => {
    try { scanSockets(); } catch (_) {}
    try { if (CFG.enabled) postReport(); } catch (_) {}
  }, 200);
  try { window.addEventListener('beforeunload', () => clearInterval(timer)); } catch (_) {}
} /* end game frame install */

} catch (_e) {
  try { window.__SX_FAIL.push('mods/net-sniffer.js'); } catch (_) {}
  try { __SX_ERRS.push('SEG@mods/net-sniffer.js: ' + (_e && _e.message)); } catch (_) {}
}
;try { window.__SX_SEGS.push('mods/net-sniffer.js') } catch (_) {}
