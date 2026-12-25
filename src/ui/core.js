;window.__SXSEG='ui/core.js';

/* 本文件由以下单元合并而成（构建顺序即下列顺序，与 1.9.28 前的分段构建完全一致）：
 *   - extension/boot.js
 *   - js/status-bus.js
 *   - js/core.js
 *   - js/mobile-shell.js
 *
 * 合并只为减少文件数；各单元仍是独立 IIFE，互不共享变量作用域。
 */

/* ===== extension/boot.js ===== */
/*
 * 视觉层引导（隔离世界，外层 B 站页）
 *
 * 只做三件事：注入字体、建 #erosclient-root + #hud、把 Tab/Escape 分发给 page.js。
 * 必须排在 core.js 之前同步执行，否则 core.js 取不到 #hud。
 */
(() => {
  'use strict';

  /* 以前这里是 `if (document.getElementById('erosclient-root')) return;`。
   * 只要宿主页留下一个空的 #erosclient-root（二次注入、宿主页重建 DOM、手机端
   * 页面重排都会出现），boot 就整体退出，#hud 永远不建，core.js 第一句
   * canvas.getContext 立刻 FATAL。改成缺什么补什么，绝不整体退出。 */
  const _hasRoot = !!document.getElementById('erosclient-root');
  const _hasHud = !!document.getElementById('hud');

  if (_hasRoot && _hasHud) {
    return;
  }

  const root = document.documentElement;

  if (!root) {
    return;
  }

  function url(path) {
    try {
      return chrome.runtime.getURL(path);
    } catch {
      return '';
    }
  }

  const FACES = [
    ['Product Sans', 400, 'Product-Sans.ttf'],
    ['Product Sans', 700, 'Product-Sans-Bold.ttf'],
    ['Mojangles', 400, 'Mojangles.ttf'],
    ['Mojangles', 700, 'Mojangles-Bold.ttf'],
    ['Tenacity Icons', 400, 'Tenacity-Icons.ttf']
  ];

  // userscript 场景没有 chrome.runtime，字体由构建脚本以 data URI 内联进来
  let rules = window.__EROSCLIENT_INLINE_FONTS || '';

  if (!rules) {
    rules = FACES.map(([family, weight, file]) => {
      const src = url(`assets/fonts/${file}`);
      return src ? `@font-face{font-family:"${family}";font-weight:${weight};font-display:block;src:url("${src}") format("truetype")}` : '';
    }).filter(Boolean).join('\n');
  }

  if (rules && !document.getElementById('erosclient-fonts')) {
    const style = document.createElement('style');
    style.id = 'erosclient-fonts';
    style.textContent = rules;
    (document.head || root).append(style);
  }

  const host = document.getElementById('erosclient-root') || document.createElement('div');
  host.id = 'erosclient-root';
  host.tabIndex = -1;
  host.style.display = 'block';
  host.style.pointerEvents = 'none';

  /* 防作弊 guard 会把所有非 gl/ui 的 canvas 改名成 id="ui"——靠 id 认画布不可靠：
     外壳 CSS 的 canvas#hud 会失配，画布掉进普通文档流、被前面的孤儿画布顶下去，
     命中坐标整体偏移，右键/滚轮/开关全部点空。改用 guard 不会剥掉的 class 做锚点。 */
  const _oldHud = host.querySelector('canvas.erosclient-hud') || host.querySelector('canvas#hud');
  if (_oldHud) {
    _oldHud.classList.add('erosclient-hud');
  } else {
    const canvas = document.createElement('canvas');
    canvas.id = 'hud';
    canvas.classList.add('erosclient-hud');
    host.append(canvas);
  }

  if (!host.isConnected) {
    (document.body || root).append(host);
  }

  const hint = document.createElement('div');
  hint.id = 'hint';
  hint.textContent = 'RShift';
  // 提示条必须脱离文档流并挂进 #erosclient-root：裸 div 挂 body 会参与文档流，
  // 把页面撑出一整行、多出滚动条，那块区域还跟着吃鼠标点击。
  hint.style.cssText =
    'position:fixed;left:50%;bottom:14px;transform:translateX(-50%);' +
    'padding:4px 10px;border-radius:6px;background:rgba(0,0,0,.55);' +
    'color:#fff;font:12px/16px system-ui,sans-serif;z-index:1;opacity:.85;' +
    'pointer-events:none;';
  (host || document.body || root).append(hint);

  function inTypingTarget(el) {
    if (!el || el === document.body) return false;
    const tag = String(el.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable === true;
  }

  /* ClickGUI 开关改为右 Shift（RightShift）：避开游戏 Tab 比分表与 E 交互键。
   * keydown/keyup 都在捕获阶段拦掉，防止游戏 keys.ShiftRight 状态残留卡住潜行。 */
  function isRightShift(ev) {
    return ev.code === 'ShiftRight' || (ev.key === 'Shift' && ev.location === 2);
  }

  window.addEventListener('keydown', (event) => {
    // 长按自动重复直接丢掉：按住右 Shift 不放以前会连发几十次开关，面板看起来就是狂闪
    if (event.repeat || event.isComposing) {
      return;
    }
    const isPanelKey = isRightShift(event);
    if (!isPanelKey && event.key !== 'Escape') {
      return;
    }
    // 聊天框/输入框里按右 Shift 仍走原生输入，不抢
    if (isPanelKey && inTypingTarget(document.activeElement)) {
      return;
    }

    const keyName = isPanelKey ? 'ShiftRight' : event.key;
    const request = new CustomEvent('erosclient:key', {
      detail: { key: keyName, keyCode: event.keyCode, handled: false }
    });

    window.dispatchEvent(request);

    // 右 Shift 兼作 ClickGUI 开关：无论 UI 层是否消费，都要拦掉，避免触发游戏潜行/右探头
    if (isPanelKey || request.detail.handled) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);

  window.addEventListener('keyup', (event) => {
    if (!isRightShift(event)) return;
    if (inTypingTarget(document.activeElement)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
})();

/* ===== js/status-bus.js ===== */
/*
 * 状态总线（UI 侧）
 *
 * 游戏侧每 150ms 把一份运行状态 postMessage 过来，这里收下来挂在 window.ErosClientStatus。
 * 所有 HUD 类模块都读它，不各自去要数据。
 *
 * 字段：
 *   fps / tps / ping / health / armor / held / players / targets
 *   pos:[x,y,z] / vel:[x,y,z] / yaw / yawDeg / cps / uptime / mode / room
 */
(() => {
  'use strict';

  if (window.ErosClientStatus) {
    return;
  }

  window.__erosclientBootAt = performance.now();

  const state = {
    fps: 0,
    tps: 20,
    ping: null,
    health: 0,
    armor: 0,
    held: '',
    players: 0,
    targets: [],
    pos: [0, 0, 0],
    vel: [0, 0, 0],
    yaw: 0,
    yawDeg: 0,
    cps: 0,
    uptime: 0,
    mode: '',
    room: '',
    shots: 0,
    landed: 0,
    kills: 0,
    hitSeq: 0,
    lastHit: null,
    score: null,
    worldTime: null,
    caps: null,
    gameReady: false,
    playing: false,
    fresh: false,
    at: 0
  };

  window.ErosClientStatus = state;

  /* 统一新鲜度门控：Visual / Combat 绘制层据此判断"是否已拿到所需信息"。
   * 未收到游戏侧 pushStatus 心跳、或心跳过期时返回 false，调用方直接跳过绘制，
   * 不做 0 / 占位 / 伪造数据显示。 */
  window.__erosStatusFresh = function (maxAge) {
    const ttl = Number.isFinite(Number(maxAge)) ? Number(maxAge) : 1200;
    return Boolean(state.fresh && state.at && performance.now() - state.at <= ttl);
  };
  window.__erosStatusCaps = function () {
    return window.__erosStatusFresh() ? (state.caps || null) : null;
  };

  /* 父帧 HUD 专用「Only In Game」门控：
   * 游戏侧 gates 只作用于 iframe 内模块，父帧 canvas 上的 ArrayList / Watermark /
   * DynamicIsland / MusicPlayer / Notifications 以前在大厅也照画不误，占满主界面。
   * 这里统一读模块自己的 Only In Game 开关（默认 true）+ 游戏帧 playing 心跳，
   * 未进入对局或心跳过期时一律不画，杜绝大厅堆满无用的叠加层。 */
  window.__erosHudInGame = function (modName, fallback) {
    let only = fallback === undefined ? true : !!fallback;
    try {
      if (typeof getMod === 'function' && modName) {
        const m = getMod(modName);
        const s = m && m.settings ? m.settings.find((x) => x && x.n === 'Only In Game') : null;
        if (s) only = !!s.v;
      }
    } catch (_) {}
    if (!only) return true;
    return Boolean(state.playing && window.__erosStatusFresh(1500));
  };

  window.addEventListener('message', (event) => {
    const data = event.data;

    if (!data || data.channel !== 'erosclient-status' || data.type !== 'tick') {
      return;
    }

    for (const key of Object.keys(state)) {
      if (key === 'at') {
        continue;
      }

      if (data[key] !== undefined) {
        state[key] = data[key];
      }
    }

    /* 命中事件消费：游戏侧只传 hitSeq + lastHit（避免高频传数组），
     * 父帧据此维护 HitLog / Combo / DamageIndicator 的本地环形缓冲。 */
    try {
      const seq = Number(data.hitSeq);
      if (Number.isFinite(seq) && seq > (state._lastHitSeq || 0)) {
        state._lastHitSeq = seq;
        const hit = data.lastHit;
        if (hit && Number.isFinite(Number(hit.dmg))) {
          const now = performance.now();
          const entry = { t: Date.now(), dmg: Number(hit.dmg), head: !!hit.head, kill: !!hit.kill };
          const log = window.__erosclientHitLog || (window.__erosclientHitLog = []);
          log.push(entry);
          while (log.length > 40) log.shift();
          window.__erosclientDamageFloats = window.__erosclientDamageFloats || [];
          window.__erosclientDamageFloats.push({
            t: entry.t, x: (window.innerWidth || 1280) / 2,
            y: (window.innerHeight || 720) / 2 - 30, dmg: entry.dmg
          });
          while (window.__erosclientDamageFloats.length > 24) window.__erosclientDamageFloats.shift();
          window.__erosclientDamageTotal = (window.__erosclientDamageTotal || 0) + entry.dmg;
          const cb = window.__erosclientCombo || (window.__erosclientCombo = { count: 0, dmg: 0, best: 0, t: 0 });
          if (now - cb.t > 1200) { cb.count = 0; cb.dmg = 0; }
          cb.count += 1;
          cb.dmg += entry.dmg;
          cb.best = Math.max(cb.best || 0, cb.count);
          cb.t = now;
        }
      }
    } catch (_) {}

    state.fresh = state.gameReady !== false;
    state.at = performance.now();
  });

  // FPS 自己算，比游戏报的更准
  let frames = 0;
  let mark = performance.now();

  function tick() {
    frames += 1;
    const now = performance.now();

    if (now - mark >= 500) {
      state.fps = Math.round((frames * 1000) / (now - mark));
      frames = 0;
      mark = now;
    }

    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
})();

/* ===== js/core.js ===== */
const clamp=(v,a,b)=>v<a?a:(v>b?b:v);
/* NaN 安全 clamp：普通 clamp(NaN,a,b) 因两个比较都为 false 会原样返回 NaN，
 * 数值设置项一旦被写成 NaN（step=0 / 坐标污染 / 浮点除零）就永久无法自愈，
 * 表现为「拖一下设置项数值就变 NaN、字号跟着塌成几像素」。这里显式兜底。
 * fb 省略时回退到下界 a。 */
const clampN=(v,a,b,fb)=>Number.isFinite(v)?clamp(v,a,b):(fb===undefined?a:fb);
/* 数值设置项写入：round(v/step)*step 在 step 无效或 v 非有限时产出 NaN，
 * 统一走这里——step 非法时退化成不取整、v 非法时回退到 cur（点击前的值）。 */
const snapSetting=(v,min,max,step,cur)=>{
  min=Number.isFinite(min)?min:0;
  max=Number.isFinite(max)&&max>min?max:(min+1);
  const st=Number.isFinite(step)&&step>0?step:0;
  if(!Number.isFinite(v)) return Number.isFinite(cur)?clamp(cur,min,max):min;
  const r=st>0?Math.round(v/st)*st:v;
  return clampN(Math.round(r*1e4)/1e4,min,max,Number.isFinite(cur)?clamp(cur,min,max):min);
};
/* 数值设置项安全写入：任何坐标/几何/步长污染都不允许把 setting.v 写成 NaN，
 * 同时把 min/max/step 自愈为有限数，避免下一帧继续用脏参数计算而永久卡住拖动。 */
function setSliderValue(st,nv){
  if(!st) return;
  const min=Number.isFinite(+st.min)?+st.min:0;
  const max=Number.isFinite(+st.max)&&(+st.max>min)?+st.max:(min+1);
  const step=Number.isFinite(+st.step)&&(+st.step>0)?+st.step:0;
  const cur=Number.isFinite(+st.v)?clamp(+st.v,min,max):min;
  st.min=min; st.max=max; st.step=step;
  st.v=snapSetting(nv,min,max,step,cur);
  if(!Number.isFinite(st.v)) st.v=cur;
}
/* 统一释放所有主题的拖动会话：指针在 iframe 外松开 / 面板关闭 / 窗口失焦时，
 * 若只清 S.dragSetting 而漏掉 FT_STATE.drag / VST.drag / SST.dragSetting，
 * 下一帧会继续吃住按压状态，表现为「滑块拖一次后就再也拖不动」。 */
function clearAllDrag(){
  /* 右键按压/兜底去重标记也一并释放，防止嵌入环境 pointerup 丢失后
   * contextmenu 的右键点击被重复消费或永久吞掉 */
  try{ S.__rightDown=false; }catch(_){}
  try{ S.dragSetting=null; S.pickerDrag=null; }catch(_){}
  try{ if(typeof FT_STATE!=='undefined'&&FT_STATE){ FT_STATE.drag=null; FT_STATE.winDrag=null; } }catch(_){}
  try{ if(typeof VST!=='undefined'&&VST&&VST.drag&&VST.drag.kind!=='scroll') VST.drag=null; }catch(_){}
  try{ if(typeof SST!=='undefined'&&SST) SST.dragSetting=null; }catch(_){}
}
const lerp=(a,b,t)=>a+t*(b-a);
const animate=(target,cur,speed)=>{speed=clamp(speed,0,1);return cur+(target-cur)*speed;};
class Ease{
  constructor(){this.p=0;}
  outExpo(){return 1-Math.pow(2,-8*this.p);}
  outBack(){const c1=1.70158,c3=c1+1;return 1+c3*Math.pow(this.p-1,3)+c1*Math.pow(this.p-1,2);}
  outElastic(){const t=(this.p-1)*(this.p-1);return 1-t*t*Math.cos(this.p*Math.PI*2.25);}
  inc(v){this.p+=v;if(this.p>=1)this.p=1;}
  dec(v){this.p-=v;if(this.p<=0)this.p=0;}
}

const rgb=(c,a=1)=>`rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${clamp(a,0,1)})`;
const lerpC=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
// ===== 性能层：EROSCLIENT_FX 0=关阴影 0.5=半档 1=满档(默认) =====
window.EROSCLIENT_FX = window.EROSCLIENT_FX === undefined ? 1 : Number(window.EROSCLIENT_FX);
const FX=()=>{const v=Number(window.EROSCLIENT_FX);return isFinite(v)?Math.max(0,Math.min(2,v)):1;};
const fxBlur=v=>Math.round(v*FX());

// 径向光斑：同坐标/半径/颜色只建一次渐变，绘制时按 alpha 叠加
const _radialCache=new Map();
function radialFade(x,y,r,color,alpha){
  if(alpha<=0.002||r<=0) return;
  const key=(((x|0)*73856093)^((y|0)*19349663)^((r|0)*83492791)^(((color[0]|0)>>2)*2654435761)^(((color[1]|0)>>2)*40503)^(((color[2]|0)>>2)*32771))>>>0;
  let g=_radialCache.get(key);
  if(!g){
    if(_radialCache.size>384) _radialCache.clear();
    g=ctx.createRadialGradient(x,y,2,x,y,r);
    g.addColorStop(0,rgb(color,1)); g.addColorStop(1,rgb(color,0));
    _radialCache.set(key,g);
  }
  ctx.save();
  ctx.globalAlpha=clamp(alpha,0,1);
  ctx.fillStyle=g;
  ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
  ctx.restore();
}

function hsv2rgb(h,s,v){
  const i=Math.floor(h*6),f=h*6-i,p=v*(1-s),q=v*(1-f*s),t=v*(1-(1-f)*s);
  let r,g,b;
  switch(i%6){case 0:r=v;g=t;b=p;break;case 1:r=q;g=v;b=p;break;case 2:r=p;g=v;b=t;break;
    case 3:r=p;g=q;b=v;break;case 4:r=t;g=p;b=v;break;default:r=v;g=p;b=q;}
  return [r*255,g*255,b*255];
}
function rgb2hsv(r,g,b){
  r/=255;g/=255;b/=255;
  const mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;
  let h=0;
  if(d){ if(mx===r) h=((g-b)/d+(g<b?6:0)); else if(mx===g) h=(b-r)/d+2; else h=(r-g)/d+4; }
  return [h/6, mx?d/mx:0, mx];
}
/* Client = ClickGui 专属列表：GUI 本体、界面呈现与界面性能优化模块集中在此，
 * 与游戏内功能（Combat/Movement/Player）和世界视觉（Visual）分开，便于查找。
 * 放在末尾追加，保证既有分类的数字索引 0..5 不变（皮肤/外壳按索引消费）。 */
const CATS=["Combat","Movement","Player","Visual","Misc","Sandbox","Client"];
/*
 * Legacy 分层：这些模块从 Minecraft 客户端继承而来，游戏侧（erosclient-game.js
 * 的 STEPS / STEPS_EXTRA / flag/num 消费表）没有任何实现。点开它们不会有任何
 * 效果 —— 自动钓鱼、挖矿、搭桥、末影珍珠、末影龙、刷怪笼这类机制在枪战游戏里
 * 根本不存在。默认从面板与 Arraylist 隐藏，避免把 201 个开关堆成一堵墙。
 * 通过设置里的 Show Legacy Modules 可以全部调回来查看。
 */
const LEGACY_NAMES=[
  "EconAssist","BombTimer","TeamPanel","Interface","ToggleSounds","AutoTotem","AutoGapple",
  "AutoPearl","CritAura","NoAttackCooldown","AutoSword","BreakBoost","SafeWalk","FastFall",
  "AutoJump","SprintJump","AntiVoid","AutoEat","AutoRespawn","NoHunger","ArmorSwap","AutoTool",
  "FastPlace","AutoFish","AutoLight","PortalTracker","InfoHud","CrosshairInfo","MobAlert",
  "RaidAlert","DragonStatus","SpawnerESP","AutoTrade","AutoCheckin","MobAura","OreScanner",
  "ItemInfo","DeathMarker","ChestStealer","AutoSort","AutoEquip","Nuker","Scaffold"
];
const LEGACY_SET=Object.create(null);
LEGACY_NAMES.forEach(n=>{LEGACY_SET[(String(n).toLowerCase().replace(/[^a-z0-9]/g,''))]=1;});
const LEGACY_KEY='erosclient.showLegacy';
let _showLegacyState=(()=>{try{return localStorage.getItem(LEGACY_KEY)==='1';}catch(_){return false;}})();
function showLegacy(){return _showLegacyState;}
function setShowLegacy(v){
  _showLegacyState=Boolean(v);
  try{localStorage.setItem(LEGACY_KEY,_showLegacyState?'1':'0');}catch(_){}
  // 同步到 ClickGui 设置项，让面板里显示的状态与真值一致
  try{
    const cg=BY_NAME.ClickGui;
    const st=cg&&cg.settings&&cg.settings.find(s=>s&&s.n==='Show Legacy Modules');
    if(st){st.v=_showLegacyState?1:0;if('bs' in st)st.bs=st.v?1:0;}
  }catch(_){}
  try{buildModules();}catch(_){}
  return _showLegacyState;
}
try{window.__erosclientShowLegacy=setShowLegacy;}catch(_){}
// buildModules 重建后把持久化的开关值写回 ClickGui 设置项，避免显示回弹到默认 0
function syncLegacySetting(){
  try{
    const cg=BY_NAME.ClickGui;
    const st=cg&&cg.settings&&cg.settings.find(s=>s&&s.n==='Show Legacy Modules');
    if(st){st.v=_showLegacyState?1:0;if('bs' in st)st.bs=st.v?1:0;}
  }catch(_){}
}
const RAW_MODULES=[];
/* 上游 LoHJG/solstice-goldenhour: 游戏身份导出，供 Aura/commands 等模块判定当前站点 */
const __SX_ACTIVE_GAME=(()=>{try{const a=document.documentElement?.getAttribute('data-erosclient-game');if(a==='goldenhour'||a==='potatoepic')return a;const q=location.pathname;if(q.includes('/golden-hour/'))return 'goldenhour';if(q.includes('/potatoepic/'))return 'potatoepic';}catch(_){}return 'unknown';})();
try{window.ErosClientGameId=__SX_ACTIVE_GAME;}catch(_){}

function register(def){RAW_MODULES.push(def);}
let MODS=[],BY_NAME={},BY_CAT=[],RENDER_MODS=[];
const norm=x=>x.toLowerCase().replace(/[\s_]/g,'');

function buildModules(){
  /* 模块级去重：同一模块被 modules-more / settings-plus / K.define 多次声明时，
     合并设置项并保留带 onEnable/onRender/apply 的那一份。之前只做设置项去重，
     后声明的空壳会把带钩子的定义从 BY_NAME 里顶掉 —— LoginSpoof 开关点了没反应就是这么来的。 */
  (() => {
    const byKey = Object.create(null), out = [];
    for (const m of RAW_MODULES) {
      const ids = [m.name, m.nm && m.nm.l, m.nm && m.nm.n, m.nm && m.nm.ns]
        .filter((x) => typeof x === "string" && x).map(norm);
      if (!ids.length) { out.push(m); continue; }
      let hit = null;
      for (const id of ids) { if (byKey[id]) { hit = byKey[id]; break; } }
      if (!hit) {
        hit = Object.assign({}, m);
        if (!Array.isArray(hit.settings)) hit.settings = [];
        out.push(hit);
      } else {
        /* 设置更全的那一份提供钩子，基础那份保留 name/cat/顺序。
         * 补实现段（mods/impl-fill.js）注册的是「同 id、带 apply/onRender、settings 为空」
         * 的定义；只看 settings 长度会把它整份丢掉，模块又变回空壳。带钩子的后声明
         * 定义同样参与钩子合并，且只在 hit 缺该钩子时补，不会覆盖已有实现。 */
        const moreSettings = (m.settings || []).length > (hit.settings || []).length;
        const hasHooks = ["onEnable", "onRender", "onDisable", "onInit", "apply", "render"]
          .some((h) => typeof m[h] !== "undefined");
        if (moreSettings || hasHooks) {
          for (const h of ["onEnable", "onRender", "onDisable", "onInit", "apply", "render", "key", "keyCode"]) {
            if (typeof m[h] !== "undefined" && typeof hit[h] === "undefined") hit[h] = m[h];
          }
          if (!hit.desc && m.desc) hit.desc = m.desc;
        }
        const seen = Object.create(null);
        for (const st of hit.settings || []) seen[st.k || norm(st.n || "")] = 1;
        for (const st of m.settings || []) {
          const k = st.k || norm(st.n || "");
          if (seen[k]) continue;
          seen[k] = 1;
          (hit.settings = hit.settings || []).push(st);
        }
        if (m.defaultOn) hit.defaultOn = true;
      }
      for (const id of ids) byKey[id] = hit;
    }
    RAW_MODULES.length = 0;
    for (const m of out) RAW_MODULES.push(m);
  })();
  MODS=RAW_MODULES.map(m=>({
    name:m.name, desc:m.desc, cat:m.cat, nm:m.nm, disp:m.disp,
    on:false, cAnim:0, cScale:0, showSettings:false, animList:0, key:m.key||0,
    settings:[{t:'b',n:'Visible',d:'Whether the module is visible in the Arraylist',v:1,bs:1,
               sliderEase:0,enumSlide:0,enumExtended:false,isDragging:false,vis:true}]
      .concat((m.settings||[]).map(s=>{
        const t=s.t==='s'?'n':s.t;
        const o={...s,t,bs:s.t==='b'?s.v:0,sliderEase:0,enumSlide:0,enumExtended:false,isDragging:false,vis:true};
        if(t==='n'){
          if(!Number.isFinite(+o.min)) o.min=0;
          if(!Number.isFinite(+o.max)) o.max=Math.max(1,(+o.v||1));
          if(!(+o.max>+o.min)) o.max=(+o.min)+1;
          if(!Number.isFinite(+o.step)||+o.step<=0) o.step=(+o.max-+o.min)/100;
          if(!Number.isFinite(+o.v)) o.v=+o.min;
          if(+o.v<+o.min) o.v=+o.min;
          if(+o.v>+o.max) o.v=+o.max;
        }
        return o;
      })),
    anim:0, onEnable:m.onEnable||function(){}, onRender:m.onRender||null, renderOrder:m.renderOrder||0,
    defaultOn:!!m.defaultOn, onInit:m.onInit||null
  }));
  // 同模块内键名重复的设置项只留第一个：补丁层多处补同一个键，会让 UI 上多项抢同一个键，拖哪个都像没生效
  MODS.forEach(m=>{
    const seen=Object.create(null);
    m.settings=m.settings.filter(s=>{
      const k=s&&s.k;
      if(!k) return true;
      if(seen[k]) return false;
      seen[k]=1;
      return true;
    });
    /* 空壳项：只丢「没名字 / 类型不认识 / 枚举没有 vals」的项。
     * 上一版这里写的是 (s.k||s.t==='b'||s.vals)，把所有没有 k 的数字项全删了 ——
     * Arraylist 的 Scale/Opacity/Max Rows、DynamicIsland 的 Size/Offset/Glow
     * 都是按名字读（alSet/idCfg），根本没有 k，结果设置页里整片消失，
     * 运行时只能吃默认值，看着就是"ArrayList 显示不了模块 / 灵动岛调不动"。 */
    const OK_T={b:1,n:1,s:1,e:1,c:1};
    m.settings=m.settings.filter(s=>s
      &&typeof s.t==='string'&&OK_T[s.t]
      &&s.n&&String(s.n).length>0
      &&(s.t!=='e'||(Array.isArray(s.vals)&&s.vals.length>0)));
  });
  // 给每个模块打 legacy 标记：name / nm.l / nm.n 任一命中即对号入座
  MODS.forEach(m=>{
    const ids=[m.name,m.nm&&m.nm.l,m.nm&&m.nm.n].filter(Boolean)
      .map(x=>String(x).toLowerCase().replace(/[^a-z0-9]/g,''));
    m.legacy=ids.some(id=>LEGACY_SET[id]);
    m.available=!m.legacy;
  });
  BY_NAME={};
  MODS.forEach(m=>{ BY_NAME[m.name]=m; BY_NAME[norm(m.name)]=m; if(m.nm&&m.nm.n){BY_NAME[m.nm.n]=m;BY_NAME[norm(m.nm.n)]=m;} });
  const legacyOn=showLegacy();
  BY_CAT=CATS.map(c=>MODS.filter(m=>m.cat===c&&(legacyOn||!m.legacy)));
  RENDER_MODS=MODS.filter(m=>m.onRender&&(legacyOn||!m.legacy)).sort((x,y)=>x.renderOrder-y.renderOrder);
  MODS.forEach(m=>{ if(m.defaultOn){m.on=true;m.animList=1;m.cScale=1;} if(m.onInit) m.onInit(m); });
  try{syncLegacySetting();}catch(_){}
  try{window.dispatchEvent(new CustomEvent('erosclient:modules-rebuilt'));}catch(_){}
}

function setModuleOn(mod,enabled){
  if(!mod) return;
  const next=Boolean(enabled);
  if(mod.on===next) return;
  mod.on=next;
  document.dispatchEvent(new CustomEvent('erosclient:module-toggle',{detail:{name:mod.name,enabled:next}}));
}

const getMod=n=>BY_NAME[n];
let NOW_MS=0;

const measureCache=new Map();
const clearMeasure=()=>measureCache.clear();
if(document.fonts){
  if(document.fonts&&document.fonts.addEventListener){document.fonts.addEventListener('loadingdone',clearMeasure);}
  document.fonts.ready.then(clearMeasure);
  setTimeout(clearMeasure,200);
  setTimeout(clearMeasure,600);
  setTimeout(clearMeasure,1500);
}
function sxFontName(){
  try{
    if(typeof window.__erosclientUiFont==='function'){
      var v=window.__erosclientUiFont();
      if(v) return v;
    }
  }catch(_){}
  return 'Product Sans';
}
/* 字体字符串去重：一次 GUI 重绘会调用 setFont 几百次，绝大多数相邻调用参数相同。
   ctx.font 是状态赋值，重复写同样的值仍要走浏览器字体解析；这里只在字符串真的
   变化时写一次。canvas 改 width/height 会重置整个 2D 状态，resize() 里会清掉缓存，
   所以不会把旧字体带到新位图上。绘制结果逐像素不变。 */
let _lastFont='';
function setFont(px,bold,icons){
  /* 中文回退链：Product Sans 不含汉字，旧链直接落到 system-ui 的 CJK 回退字形，
   * 在 iPadOS / Android 上字面视觉高度明显偏小。显式列出各平台黑体，
   * 保证 ArrayList 的中文字形与拉丁字形同 em 对齐，不再发虚发小。 */
  const f = icons? `400 ${px}px "Tenacity Icons", monospace`
                 : `${bold?'700':'400'} ${px}px "${sxFontName()}", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", system-ui, sans-serif`;
  if(f!==_lastFont){ _lastFont=f; ctx.font=f; }
  if(ctx.textBaseline!=='top') ctx.textBaseline='top';
}
function tw(str,px,bold,icons){
  const k=(icons?'i':(bold?'b':'r'))+px+'|'+(icons?'':sxFontName())+'|'+str;
  let v=measureCache.get(k);
  if(v===undefined){
    setFont(px,bold,icons);v=ctx.measureText(str).width;
    if(measureCache.size>4000) measureCache.clear();
    measureCache.set(k,v);
  }
  return v;
}
const TH=18;
function text(x,y,str,color,alpha,shadow,bold,px,icons){
  if(alpha<=0.002||!str) return;
  setFont(px,bold,icons);
  if(shadow){
    ctx.fillStyle=rgb([color[0]*0.25,color[1]*0.25,color[2]*0.25],alpha*1);
    ctx.fillText(str,x+1,y+1);
  }
  ctx.fillStyle=rgb(color,alpha);
  ctx.fillText(str,x,y);
}

const CORNER_TOP=1,CORNER_BOTTOM=2;
function rrPath(x,y,w,h,r,flags){
  if(w<0){x+=w;w=-w;} if(h<0){y+=h;h=-h;}
  r=Math.min(r,w/2,h/2);
  const tl=(flags&CORNER_TOP)?r:0, tr=(flags&CORNER_TOP)?r:0;
  const br=(flags&CORNER_BOTTOM)?r:0, bl=(flags&CORNER_BOTTOM)?r:0;
  ctx.beginPath();
  ctx.moveTo(x+tl,y);
  ctx.lineTo(x+w-tr,y); if(tr) ctx.quadraticCurveTo(x+w,y,x+w,y+tr);
  ctx.lineTo(x+w,y+h-br); if(br) ctx.quadraticCurveTo(x+w,y+h,x+w-br,y+h);
  ctx.lineTo(x+bl,y+h); if(bl) ctx.quadraticCurveTo(x,y+h,x,y+h-bl);
  ctx.lineTo(x,y+tl); if(tl) ctx.quadraticCurveTo(x,y,x+tl,y);
  ctx.closePath();
}
function fillRR(x,y,w,h,r,color,alpha,flags){
  if(alpha<=0.002||w<=0||h<=0) return;
  rrPath(x,y,w,h,r,flags||0);
  ctx.fillStyle=rgb(color,alpha); ctx.fill();
}
const _lgGradCache=new Map();
function fillGradRR(x,y,w,h,r,c1,c2,alpha,flags){
  if(alpha<=0.002||w<=0||h<=0) return;
  rrPath(x,y,w,h,r,flags||0);
  const qa=Math.round(clamp(alpha,0,1)*20)/20;
  const k=[x|0,y|0,w|0,h|0,c1[0]|0,c1[1]|0,c1[2]|0,c2[0]|0,c2[1]|0,c2[2]|0,qa].join(',');
  let g=_lgGradCache.get(k);
  if(!g){
    if(_lgGradCache.size>512) _lgGradCache.clear();
    g=ctx.createLinearGradient(x,y,x+w,y+h);
    g.addColorStop(0,rgb(c1,qa)); g.addColorStop(1,rgb(c2,qa));
    _lgGradCache.set(k,g);
  }
  ctx.fillStyle=g; ctx.fill();
}
const _gfCache=new Map();
function gradFade(x,y,w,h,c1,c2,a1,a2){
  if(h<=0||a1<=0.002) return;
  const q1=Math.round(clamp(a1,0,1)*20)/20, q2=Math.round(clamp(a2,0,1)*20)/20;
  const k=[y|0,h|0,c1[0]|0,c1[1]|0,c1[2]|0,q1,q2].join(',');
  let g=_gfCache.get(k);
  if(!g){
    if(_gfCache.size>256) _gfCache.clear();
    g=ctx.createLinearGradient(0,y,0,y+h);
    g.addColorStop(0,rgb(c1,q2)); g.addColorStop(1,rgb(c1,q1));
    _gfCache.set(k,g);
  }
  ctx.fillStyle=g; ctx.fillRect(x,y,w,h);
}
function glowRect(x,y,w,h,r,color,alpha,blur){
  const b=fxBlur(blur);
  if(FX()<=0||b<=0||alpha<=0.002||w<=0||h<=0){ return fillRR(x,y,w,h,r,color,alpha,0); }
  ctx.save();
  ctx.shadowColor=rgb(color,alpha); ctx.shadowBlur=b;
  fillRR(x,y,w,h,r,[0,0,0],0.001,0);
  ctx.restore();
}

/* ============ #hud canvas：拿不到就自己造，绝不返回 null ============
 * 真实事故（Via / Android，dpr 3.5）：boot.js 建过 #erosclient-root，但 #hud 在
 * core.js 执行时已经不在文档里（宿主页重建 DOM / 二次注入时 early-return），
 * 于是 `canvas.getContext` 直接 FATAL，整份 UI 报废，面板永远出不来。
 *
 * 现在的顺序：找 → 没有就在 #erosclient-root 里补一个 → 连 root 都没有就连 root 一起补
 * → DOM 完全不可用时退到离屏 canvas（面板画不出来，但模块逻辑照常跑、不抛异常）。
 */
function ensureHudCanvas(){
  let el=null;
  // 先按稳定 class 找，再退回 id（老页面/未改名场景）
  try{ el=document.querySelector('#erosclient-root>canvas.erosclient-hud'); }catch(_){ el=null; }
  /* 单套 HUD 兜底：脚本重复注入 / 两个来源各建一块 canvas 时，
   * 画面会叠出两套 ArrayList。保留 DOM 顺序里的第一块作为唯一绘制宿主，
   * 其余全部移出文档（不是 display:none —— 留着还会被 guard 扫到当覆盖层）。 */
  try{
    const all=document.querySelectorAll('canvas.erosclient-hud');
    if(all&&all.length>1){
      for(let i=all.length-1;i>=0;i--){
        if(i===0) continue;
        const dup=all[i];
        if(dup.parentNode) dup.parentNode.removeChild(dup);
      }
    }
  }catch(_){}
  if(!el){ try{ el=document.getElementById('hud'); }catch(_){ el=null; } }
  if(el){
    try{ el.classList.add('erosclient-hud'); }catch(_){ }
    if(!el.parentNode){ try{ (document.getElementById('erosclient-root')||document.body).appendChild(el); }catch(_){} }
    return el;
  }
  try{
    let host=document.getElementById('erosclient-root');
    if(!host){
      host=document.createElement('div');
      host.id='erosclient-root';
      host.tabIndex=-1;
      host.style.display='block';
      host.style.pointerEvents='none';
      (document.body||document.documentElement).appendChild(host);
    }
    el=document.createElement('canvas');
    el.id='hud';
    el.classList.add('erosclient-hud');
    host.appendChild(el);
    return el;
  }catch(_){}
  try{ return document.createElement('canvas'); }catch(_){ return null; }
}
/* 连 2d context 都拿不到时用空壳顶上：所有绘图调用变成空操作，
   属性读写照收。总比整段 UI 抛错、连模块开关都点不到强。 */
function stubCtx(){
  const grad={addColorStop:function(){}};
  const base=function(){};
  return new Proxy(base,{
    get:function(_t,k){
      if(k==='canvas') return canvas;
      if(k==='measureText') return function(){ return {width:0,actualBoundingBoxAscent:0,actualBoundingBoxDescent:0}; };
      if(k==='createLinearGradient'||k==='createRadialGradient'||k==='createPattern') return function(){ return grad; };
      if(k==='getImageData') return function(){ return {data:[0,0,0,0],width:1,height:1}; };
      if(k==='isPointInPath') return function(){ return false; };
      if(k==='createImageData') return function(){ return {data:[],width:1,height:1}; };
      if(typeof k==='symbol') return undefined;
      return base;
    },
    set:function(){ return true; }
  });
}

let canvas=ensureHudCanvas();
let ctx=null;
try{
  if(canvas){
    ctx=canvas.getContext('2d',{alpha:true,desynchronized:window.EROSCLIENT_DESYNC===true})
      ||canvas.getContext('2d',{alpha:true})
      ||canvas.getContext('2d');
  }
}catch(_){ ctx=null; }
if(!ctx) ctx=stubCtx();

/* ============ 覆盖层必须是「视口大小 + 最顶层」 ============
 * 真实事故：boot 只给 #erosclient-root 设了 display:block 和 pointer-events，
 * 没有 position / 宽高 / z-index。于是它是一个普通文档流里的 div，canvas 也是
 * 流内元素，位置取决于页面内容高度 —— 面板画在视口下方，鼠标点下去落到的
 * 却是游戏页面本身。表现就是：
 *   1. 打开 GUI 还能点到背后的东西（覆盖层根本不在视口里，没挡住）；
 *   2. 模块行点不动（绘制坐标与命中坐标不在同一个位置）；
 *   3. 关闭面板时 canvas 默认 pointer-events:auto，反过来又挡住游戏。
 *
 * 这里用 !important 注入定位，避免与宿主页的通用 div 样式打架；
 * pointer-events 故意**不写 root**，那一条仍由 uiSyncVisibility / uiGuardPointer
 * 内联控制（内联优先级更高，写了会被它们覆盖）。
 * canvas 的 pointer-events 反过来交给 CSS：关闭时 none（点击穿透给游戏），
 * 只有 html[data-erosclient-open] 存在时才 auto（UI 自己收事件）。
 */
(function injectShellCss(){
  try{
    if(document.getElementById('erosclient-shell-css')) return;
    const st=document.createElement('style');
    st.id='erosclient-shell-css';
    st.textContent = [
      '#erosclient-root{position:fixed!important;left:0!important;top:0!important;',
      'width:100vw!important;height:100vh!important;margin:0!important;padding:0!important;',
      'border:0!important;background:transparent!important;z-index:2147482000!important;',
      'overflow:hidden!important;transform:none!important;filter:none!important;',
      'transition:none!important;animation:none!important}',
      /* 锚点用 class 而非 #hud：guard 会重命名 canvas id，选择器必须跟着稳。
         同时盖住 data-pot 孤儿画布（默认 300x150、排在 hud 前面会顶偏 hud 并偷点击）。 */
      '#erosclient-root>canvas[data-pot="1"]:not(.erosclient-hud){display:none!important}',
      '#erosclient-root>canvas.erosclient-hud{position:absolute!important;left:0!important;top:0!important;',
      'display:block!important;pointer-events:none!important;touch-action:none!important;',
      'z-index:1!important}',
      'html[data-erosclient-open] #erosclient-root>canvas.erosclient-hud{pointer-events:auto!important;cursor:default}',
      'html[data-erosclient-open] #erosclient-root>canvas.erosclient-hud{cursor:default}',
      // hint 的 pointer-events 留给 main.js 内联控制：桌面端必须 none，否则底部多一条吃鼠标的横条

      '@media (pointer:fine){#erosclient-root>#hint{display:none!important}}',
      '#erosclient-gun-hud{z-index:2147482400!important}'
    ].join('');
    (document.head||document.documentElement).appendChild(st);
  }catch(_){}

  /* 绘制原语出口：settings.js 里注册的 HUD 模块（Radar / HitLog / Combo 等）
   * 处在独立 IIFE，拿不到本作用域的 text/tw/fillRR/ctx/clamp。这里只读导出，
   * 不改动任何既有原语行为。尺寸走 __erosclientRealUI.state() 的 getter，
   * 保证始终取当前帧值而不是导出瞬间的快照。 */
  try {
    if (!window.__erosclientDraw) {
      window.__erosclientDraw = {
        text, tw, fillRR, fillGradRR, gradFade, rgb, clamp, clampN, rrPath,
        ctx: () => ctx,
        canvas: () => canvas,
        size: () => {
          const q = (window.__erosclientRealUI && window.__erosclientRealUI.state)
            ? window.__erosclientRealUI.state() : null;
          if (!q) return { W: 0, H: 0, CX: 0, CY: 0, K: 1 };
          return { W: q.w || 0, H: q.h || 0, CX: q.w / 2, CY: q.h / 2,
            K: Number(window.EROSCLIENT_MOBILE) ? 1 : Math.min(1, (q.w || 0) / 1680) };
        },
        status: () => window.ErosClientStatus || null
      };
    }
  } catch (_) {}
})();

/* #hud 被宿主页抹掉后自动补回：core 只在这儿拿引用，补回时把 ctx 一起重接，
   尺寸交给 resize() 重设（改 width/height 会自动清空位图，正好）。 */
let _hudWatch=null;
function hudWatchdog(){
  if(_hudWatch) return;
  _hudWatch=setInterval(function(){
    try{
      if(canvas && canvas.isConnected) return;
      const next=ensureHudCanvas();
      if(!next||next===canvas) return;
      canvas=next;
      ctx=next.getContext('2d')||stubCtx();
      _lastFont='';   // 换了 ctx，2D 状态默认全丢，字体缓存必须跟着失效
      W=0; H=0; DPR=1;
      resize();
    }catch(_){}
  },1200);
}
hudWatchdog();

let W=0,H=0,DPR=1,CX=0,CY=0,K=1;
const bgImg=document.getElementById('bg');

const S={
  // 初始必须为关：以前默认 true，page.js 稍后才置 false，首帧会闪一下面板
  open:false,
  ease:new Ease(),
  anim:0,
  inScale:0,
  wheel:0,
  mx:0,my:0,
  down:[false,false,false],
  clicked:[false,false,false],
  cats:[],
  dragCat:null, dragOff:{x:0,y:0},
  dragSetting:null,
  picker:null, pickerDrag:null,
  tooltip:'', tipAlpha:1, clickAnim:1, bindBool:null, binding:null,
  hintKilled:false,
  hudEditor:false,
  longClick:false,
  longClickAt:0
};

/* ===================== UI 可见性单一入口 =====================
 * 面板消失但鼠标还被覆盖层抓着的根因：S.open 有多处裸写（main.js 旧 Tab 分支、
 * ClickGui 模块行、page.js setOpen），只有 page.js 那条会同步 data-erosclient-open
 * 和 #erosclient-root 的 pointer-events。任何绕过同步的写法都会让 DOM 状态和 S.open
 * 脱节，于是「界面没了但页面点不动、滚不动」。现在只允许走 uiSetOpen/uiToggle，
 * 并且 frame() 里加了看门狗兜底。
 */
let _uiVisible=null;
function uiShouldShow(){
  return Boolean(S.open||S.hudEditor);
}
function uiSyncVisibility(){
  const show=uiShouldShow();
  const hostEl=document.getElementById('erosclient-root');
  const rootEl=document.documentElement;
  if(hostEl){
    hostEl.style.display='block';
    // 关的时候必须是 none，否则整个视口都被覆盖层吃掉鼠标事件
    hostEl.style.pointerEvents=show?'auto':'none';
    hostEl.style.cursor=S.hudEditor?'move':'';
  }
  if(rootEl){
    if(show) rootEl.setAttribute('data-erosclient-open','');
    else rootEl.removeAttribute('data-erosclient-open');
  }
  if(show&&_uiVisible!==true){
    requestAnimationFrame(()=>{
      try{ hostEl&&hostEl.focus({preventScroll:true}); }catch(_){ }
    });
  }
  if(!show&&_uiVisible===true&&hostEl){
    try{ hostEl.blur(); }catch(_){ }
  }
  _uiVisible=show;
  return show;
}
function uiSetOpen(next){
  const v=Boolean(next);
  if(v&&!S.open){
    // 重新打开时把动画复位，否则 inScale 残留旧值会闪一帧
    S.ease.p=0;
    S.wheel=0;
  }
  if(!v){
    S.down=[false,false,false];
    try{ clearAllDrag(); }catch(_){ S.dragSetting=null; }
    S.picker=null;
    S.clicked=[false,false,false];
    // Show Legacy Modules 开关在面板里被改动后，关闭面板时同步真值并重建分类，
    // 让下一次打开立刻反映（不重建会保留旧的 BY_CAT 过滤结果）
    try{
      const cg=BY_NAME.ClickGui;
      const st=cg&&cg.settings&&cg.settings.find(s=>s&&s.n==='Show Legacy Modules');
      const want=Boolean(st&&st.v);
      if(want!==_showLegacyState) setShowLegacy(want);
    }catch(_){}
  }
  S.open=v;
  uiSyncVisibility();
  return S.open;
}
let _uiLastToggle=0;
function uiToggle(){
  // 一次按键可能被 boots/page/main 多个监听器各触发一遍，80ms 内只认第一次，
  // 否则面板开了立刻又关，看起来就是闪一下或者直接不出来
  const t=(typeof performance!=='undefined'&&performance.now)?performance.now():Date.now();
  if(t-_uiLastToggle<80) return S.open;
  _uiLastToggle=t;

  return uiSetOpen(!S.open);
}

/* ── 对外真接口（1.9.15 新增，唯一入口）──────────────────────────────────
 * S / uiSetOpen / uiToggle / uiSyncVisibility 都是上面这个 try 块里的块级声明，
 * 不挂 window 的话外部一律拿不到：手机外壳的胶囊、zpatch 段的悬浮球
 * 全走 window.__erosclientCore.setOpen -> typeof uiSetOpen 直接 ReferenceError
 * -> 兜底 'none' -> 点了没任何反应。这就是「手机上点功能打不开」的根。
 * 只在这里交一次，谁都别再猜。
 */
try {
  window.__erosclientRealUI = {
    version: '1.9.15',
    state: function () {
      return {
        open: Boolean(S.open),
        hudEditor: Boolean(S.hudEditor),
        mobile: EROSCLIENT_MOBILE,
        w: W, h: H,
        catW: CAT_W, catH: CAT_H, rowH: T,
        top: mobileCardTop(),
        cat: EROSCLIENT_ACTIVE_CAT,
        catN: CATS.length,
        dprCap: (Number(window.EROSCLIENT_DPR_CAP) || 2)
      };
    },
    setOpen: function (v) { try { return uiSetOpen(v); } catch (_) { return Boolean(S.open); } },
    toggle: function () { try { return uiToggle(); } catch (_) { return Boolean(S.open); } },
    sync: function () { try { uiSyncVisibility(); } catch (_) { } },
    setCat: function (i) { try { erosclientSetActiveCat(i); } catch (_) { } },
    relayout: function () { try { if (EROSCLIENT_MOBILE) mobileLayoutCats(); } catch (_) { } }
  };
  if (!window.__erosclientCore) window.__erosclientCore = window.__erosclientRealUI;
  window.__zpOpen = window.__erosclientRealUI.setOpen;
  window.__zpToggle = window.__erosclientRealUI.toggle;
} catch (_) { }

const HUD_LAYOUT_KEY='erosclient.hud.layout';
const HUD_ELEMENTS={};
let HUD_LAYOUT={};
try{
  HUD_LAYOUT=JSON.parse(localStorage.getItem(HUD_LAYOUT_KEY)||'{}')||{};
}catch{
  HUD_LAYOUT={};
}

function hudElement(name,defX,defY,w,h){
  const stored=HUD_LAYOUT[name]||{};
  const x=Number(stored.x),y=Number(stored.y);
  const element={
    x:Number.isFinite(x)?x:defX,
    y:Number.isFinite(y)?y:defY,
    w,h
  };
  HUD_ELEMENTS[name]=element;
  return element;
}

function hudSetSize(name,w,h){
  const element=HUD_ELEMENTS[name];
  if(element){element.w=w;element.h=h;}
}

function hudSave(){
  try{
    localStorage.setItem(HUD_LAYOUT_KEY,JSON.stringify(HUD_LAYOUT));
  }catch{

  }
}

/* ===================== 触屏适配（Android / Via + 油猴） =====================
 * 桌面版的前提在手机上都失效：6 个分类横向排开共 6*(200+40)=1440px 必然溢出，
 * 而整块画布又按 K=min(1,W/1680) 缩放（手机 W=390 时只剩 23%，面板小到点不动）。
 * 所以触屏环境改成：整块不缩放（K=1），分类变「顶部页签 + 单张满宽卡片」，
 * 非当前分类挪到 y=-20000 屏幕外，卡片内部靠单指拖动滚动（见 main.js 的触摸段）。
 *
 * 移动端检测（2026-12 重写）——多重信号，任一命中即为移动端：
 *   1) 显式覆盖（最高优先级）：外层注入 window.EROSCLIENT_MOBILE = true/false；
 *      URL 参数 ?erosmobile=1 / =0；localStorage['erosclient.mobile'] = '1'/'0'。
 *      这样即便某些 WebView 的 UA / 媒体查询全部失效，用户也能一行代码强制。
 *   2) UA 关键字（含 iPadOS 桌面 UA、鸿蒙、Via/微信内嵌的常见串）。
 *   3) 触摸能力：maxTouchPoints > 0 或 'ontouchstart' in window，配合粗指针。
 *   4) 视口启发式：窄屏（≤820 CSS px）且具备触摸能力。
 * 任何一步异常都不会让检测整体失败——最坏退回桌面布局，而不是白屏。
 */
const EROSCLIENT_MOBILE = (() => {
  /* 1) 显式覆盖 —— 外层注入 / URL / 本地存储，优先级从高到低 */
  try {
    const forced = window.EROSCLIENT_MOBILE;
    if (forced === true || forced === '1' || forced === 1) {
      if (window.__erosclientMobileForced == null) window.__erosclientMobileForced = true;
      return true;
    }
    if (forced === false || forced === '0' || forced === 0) {
      if (window.__erosclientMobileForced == null) window.__erosclientMobileForced = false;
      return false;
    }
  } catch (_) {}
  try {
    const q = String((location && location.search) || '');
    if (/[?&]erosmobile=1(?:&|$)/.test(q)) return true;
    if (/[?&]erosmobile=0(?:&|$)/.test(q)) return false;
  } catch (_) {}
  try {
    const saved = localStorage.getItem('erosclient.mobile');
    if (saved === '1') return true;
    if (saved === '0') return false;
  } catch (_) {}

  /* 2) UA 关键字 */
  let touch = false;
  try {
    const ua = String((navigator && navigator.userAgent) || '');
    if (/Android|iPhone|iPod|iPad|Mobile|HarmonyOS|OpenHarmony|Windows Phone|IEMobile|BlackBerry|Opera Mini|Mobile Safari/i.test(ua)) return true;
  } catch (_) {}

  /* 3) 触摸能力 + 粗指针 */
  try {
    touch = (Number(navigator.maxTouchPoints) > 0) || ('ontouchstart' in window);
    let coarse = false;
    if (window.matchMedia) {
      try {
        coarse = window.matchMedia('(pointer:coarse)').matches ||
          window.matchMedia('(any-pointer:coarse)').matches;
      } catch (_) {}
    }
    if (touch && coarse) return true;
  } catch (_) {}

  /* 4) 视口启发式：具备触摸能力且窄屏 */
  try {
    const vw = Number(window.innerWidth) || 0;
    if (touch && vw > 0 && vw <= 820) return true;
  } catch (_) {}

  return false;
})();
/* 平板/iPad 判定：iPadOS Safari 的 UA 伪装为 Macintosh，不能只看 UA；
 * 用「移动判定 + 粗指针 + 短边 ≥700px」组合识别，支持外层显式覆盖。 */
const EROSCLIENT_TABLET = (() => {
  try {
    if (window.EROSCLIENT_TABLET === true || window.EROSCLIENT_TABLET === '1') return EROSCLIENT_MOBILE || true;
    if (window.EROSCLIENT_TABLET === false || window.EROSCLIENT_TABLET === '0') return false;
  } catch (_) {}
  if (!EROSCLIENT_MOBILE) return false;
  try {
    const ua = String((navigator && navigator.userAgent) || '');
    if (/iPad|Tablet|Pad\b|PlayBook|Silk/i.test(ua)) return true;
  } catch (_) {}
  try {
    let coarse = false;
    if (window.matchMedia) {
      coarse = window.matchMedia('(pointer:coarse)').matches ||
        window.matchMedia('(any-pointer:coarse)').matches;
    }
    const short = Math.min(Number(window.innerWidth) || 0, Number(window.innerHeight) || 0);
    return coarse && short >= 700;
  } catch (_) {
    return false;
  }
})();

/* 对外暴露最终判定（覆盖外层注入的原值），并提供运行时诊断/强制入口 */
window.EROSCLIENT_MOBILE = EROSCLIENT_MOBILE;
window.EROSCLIENT_TABLET = EROSCLIENT_TABLET;
window.__erosclientIsTablet = () => EROSCLIENT_TABLET;
window.__erosclientDetectMobile = () => ({
  mobile: EROSCLIENT_MOBILE,
  tablet: EROSCLIENT_TABLET,
  forced: window.__erosclientMobileForced || null,
  ua: (typeof navigator !== 'undefined' && navigator.userAgent) || '',
  maxTouchPoints: (typeof navigator !== 'undefined' && navigator.maxTouchPoints) || 0,
  coarse: !!(window.matchMedia && (() => { try { return window.matchMedia('(pointer:coarse)').matches; } catch (_) { return false; } })()),
  vw: window.innerWidth || 0
});

/* 手机默认压一档画质：Via 实测 dpr=2.75，1476x528 的画布每帧 clearRect + 全量重绘
   直接把帧率打穿，面板拖不动、看着像卡死。平板/iPad 性能足够且屏幕大，保留原生 2x。 */
if (EROSCLIENT_MOBILE && !(Number(window.EROSCLIENT_DPR_CAP) > 0)) {
  window.EROSCLIENT_DPR_CAP = EROSCLIENT_TABLET ? 2 : 1.5;
}

/* 视口高度不足 620px 时也按紧凑布局处理（分屏、横屏手机） */
const EROSCLIENT_COMPACT = EROSCLIENT_MOBILE || (typeof innerHeight === 'number' && innerHeight < 620);

let CAT_W = 200, CAT_H = 30, CAT_GAP = 40;
const MOBILE_MARGIN = 10;
let EROSCLIENT_ACTIVE_CAT = 0;

/* iOS 刘海/灵动岛安全区探测：CSS env() 在 JS 里读不到，放一个隐藏探针读 offsetHeight。
 * 用户显式设置 window.EROSCLIENT_SAFE_TOP 时以用户值为准，不自动覆盖。 */
let _safeProbe = null;
function probeSafeArea() {
  if (!EROSCLIENT_MOBILE || (Number(window.EROSCLIENT_SAFE_TOP) > 0)) return;
  try {
    if (!_safeProbe) {
      _safeProbe = document.createElement('div');
      _safeProbe.setAttribute('data-pot', '1');
      _safeProbe.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none;z-index:-1';
      (document.body || document.documentElement).appendChild(_safeProbe);
    }
    const h = Number(_safeProbe.offsetHeight) || 0;
    if (h > 0) window.EROSCLIENT_SAFE_TOP = h;
  } catch (_) {}
}
probeSafeArea();
window.addEventListener('resize', probeSafeArea);
window.addEventListener('orientationchange', () => setTimeout(probeSafeArea, 120));

function mobileSafeTop() {
  const v = Number(window.EROSCLIENT_SAFE_TOP);
  return Number.isFinite(v) && v >= 0 ? v : 8;
}
function mobileCardTop() {
  /* 页签条由 mobile-shell.js 用 HTML 画在顶部（条高 52px + 安全区，见 BAR_H），
     卡片让出它的高度+2px 呼吸位，避免顶部一行被遮住 */
  return mobileSafeTop() + (EROSCLIENT_MOBILE ? 54 : 0);
}
function catContentH(i) {
  let h = CAT_H;
  const _raw = (typeof BY_CAT !== 'undefined' && BY_CAT[i]) || [];
  /* 高度必须跟绘制用同一份数组，否则搜索结果一出来滚动上限就错 */
  const mods = (typeof window.__erosFilter === 'function') ? window.__erosFilter(_raw) : _raw;
  for (const m of mods) h += T + m.cAnim * settingsHeight(m);
  return h;
}
function mobileLayoutCats() {
  if (!EROSCLIENT_MOBILE) return;
  W = Math.max(1, W || window.innerWidth);
  /* 视口高度必须参与算行高：Via 横屏 / 游戏 iframe 半浮层实测 innerHeight 只有 264，
     固定 38px 行高一屏只塞得下 4~5 行，模块等于点不到（点到的全是滚动） */
  const _vh = Math.max(120, Math.round((Number(H) > 0 ? Number(H) : 0) || window.innerHeight || 600));
  const _tight = _vh < 460;
  /* 平板/iPad：卡片居中限宽，避免 1024~1366px 横屏下模块行被拉成一条过长的细线 */
  const _mx = EROSCLIENT_TABLET ? Math.max(12, Math.round((W - 760) / 2)) : MOBILE_MARGIN;
  CAT_W = EROSCLIENT_TABLET ? Math.min(760, Math.max(320, W - 24)) : Math.max(180, Math.round(W - MOBILE_MARGIN * 2));
  CAT_H = EROSCLIENT_TABLET ? 48 : (_tight ? 36 : 42);
  CAT_GAP = 10;
  T = EROSCLIENT_TABLET ? 44 : (_tight ? 34 : 38);  /* 触屏行高：30px 太细，一行只有拇指面积的 1/3 */
  const top = mobileCardTop();
  for (let i = 0; i < CATS.length; i++) {
    const cp = S.cats[i];
    if (!cp) continue;
    const act = (i === EROSCLIENT_ACTIVE_CAT);
    cp.x = _mx;
    cp.y = act ? top : -20000;
    cp.extended = act;
    cp.wasExtended = act;
    if (!act) { cp.yOffset = 0; cp.scrollEase = 0; }
  }
}
function erosclientSetActiveCat(i) {
  const n = Number(i);
  if (!Number.isFinite(n)) return;
  EROSCLIENT_ACTIVE_CAT = Math.max(0, Math.min(CATS.length - 1, n | 0));
  mobileLayoutCats();
}
/* 手机外壳（HTML 页签 / 悬浮球）用的对外接口 */
window.__erosclientSetCat = erosclientSetActiveCat;
window.__erosclientActiveCat = () => EROSCLIENT_ACTIVE_CAT;
window.__erosclientCatCount = () => CATS.length;
window.__erosclientCatNames = () => (typeof window.__erosclientCatCN === 'function' ? CATS.map(c => window.__erosclientCatCN(c)) : CATS.slice());
window.__erosclientIsMobile = () => EROSCLIENT_MOBILE;
window.__erosclientRelayout = () => { if (EROSCLIENT_MOBILE) { mobileLayoutCats(); } };


function resetCats(){
  S.cats=[];
  if(EROSCLIENT_MOBILE){
    for(let i=0;i<CATS.length;i++){
      S.cats.push({
        x:MOBILE_MARGIN, y:-20000,
        extended:false, wasExtended:false, dragging:false,
        yOffset:0, scrollEase:0
      });
    }
    mobileLayoutCats();
    return;
  }
  const cx=W/2, startX=cx-(CATS.length*(CAT_W+CAT_GAP))/2;
  for(let i=0;i<CATS.length;i++){
    S.cats.push({
      x:Math.round((startX+i*(CAT_W+CAT_GAP))/2)*2,
      y:Math.round((CAT_GAP*2)/2)*2,
      extended:true, wasExtended:true, dragging:false,
      yOffset:0, scrollEase:0
    });
  }
}
/* ClickGui 的整体缩放。取不到模块（极早期）就当 1，绝不让 resize 抛错 */
function uiScaleK(){
  try{
    const c=(typeof getMod==='function')?getMod('ClickGui'):null;
    if(!c||!c.settings) return 1;
    let s=null;
    for(let i=0;i<c.settings.length;i++){ const x=c.settings[i]; if(x&&x.n==='Scale'){ s=x; break; } }
    const v=Number(s?s.v:1);
    return clamp(Number.isFinite(v)&&v>0?v:1,0.6,1.6);
  }catch(_){ return 1; }
}
function resize(){
  // canvas 极端情况下拿不到（宿主页连 document 都不给完整）：直接跳过，别让 resize 抛错
  if(!canvas){ W=window.innerWidth||0; H=window.innerHeight||0; return; }
  // DPR 上限：默认跟随屏幕。压到 1.5 时 175%/200% 缩放的屏采样率不足，整屏发虚，
  // 所以出厂给 2；老机器把 EROSCLIENT_DPR_CAP 设成 1.5 或 1.25 即可。
  const cap = Number(window.EROSCLIENT_DPR_CAP) > 0 ? Number(window.EROSCLIENT_DPR_CAP) : 2;
  const lvl = Number(window.EROSCLIENT_DPR_LEVEL);
  // FxQuality 模块写入的分辨率倍率，未设置时为 1（不干预）
  const usr = Number(window.EROSCLIENT_DPR_SCALE);
  const scale = usr > 0 && usr <= 2 ? usr : 1;
  const nextDpr=Math.max(0.5, Math.min(window.devicePixelRatio||1,cap) * (lvl>0&&lvl<=1?lvl:1) * scale);
  // 实际生效倍率暴露出来（面板/水印可读），避免四处相乘后用户看不到真实值
  window.EROSCLIENT_DPR_EFFECTIVE = nextDpr;
  const nextW=window.innerWidth, nextH=window.innerHeight;
  const pw=Math.floor(nextW*nextDpr), ph=Math.floor(nextH*nextDpr);
  // 尺寸/DPR 都没变就别重设 canvas：改 width/height 会清空位图，视觉上就是闪一下白，
  // 而 FxQuality 的 250ms 轮询会反复叫 resize，以前这里每次都清屏
  if(canvas.width===pw&&canvas.height===ph&&W===nextW&&H===nextH){ return; }
  const sizeChanged=(W!==nextW||H!==nextH);
  DPR=nextDpr; W=nextW; H=nextH;
  canvas.width=pw; canvas.height=ph;
  canvas.style.width=W+'px'; canvas.style.height=H+'px';
  ctx.setTransform(DPR,0,0,DPR,0,0);
  CX=W/2; CY=H/2;
  /* 面板整体缩放：ClickGui 的 Scale 直接并进 K。
   * K 同时用于绘制坐标系与命中测试（gmx=S.mx/K），所以改一个值两边一起变，
   * 不会出现"画得小了但点还是老位置"。
   * 手机端不乘：mobileLayoutCats 是按 W 像素算卡片宽度的，与 K 无关，
   * 乘上去只会让文字与卡片脱节。 */
  K=(EROSCLIENT_MOBILE?1:Math.min(1,W/1680))*(EROSCLIENT_MOBILE?1:uiScaleK());
  // K 是绘制与命中测试的公共分母，绝不能是 0/NaN：否则 gmx/gmy 全塌成 NaN，
  // 拖动数值项写出 NaN、右键坐标失效（Astolfo/Rise 自带 fit 也依赖有限坐标）。
  if(!Number.isFinite(K)||K<=0) K=1;
  // 只有视口尺寸变了才重置分类位置；单纯换 DPR 不该把用户拖好的位置弹回去
  if(sizeChanged||!S.cats.length){ resetCats(); }
  // 变换矩阵变了，旧渐变按老 transform 建的，必须重建
  fxFlushCaches();
}
window.addEventListener('resize',resize);

const inside=(px,py,r)=>px>=r.x&&py>=r.y&&px<r.w&&py<r.h;
let T=30;

function settingsHeight(mod){
  let h=0;
  for(const st of mod.settings){
    if(!st.vis) continue;
    h+=T;
    if(st.t==='e'&&st.enumSlide>0.001) h+=T*st.vals.length*st.enumSlide;
  }
  return h;
}

// 统一清缓存：径向渐变 / 线性渐变 / 纵向渐变 / 文本宽度。
// 换档位或改 DPR 后调用，避免旧参数建的渐变继续生效。
/* ===== 可选模块耗时剖析 =====
 * 默认关闭；开启后每个 RENDER_MODS.onRender 记一次耗时，按 2 秒窗口滚动。
 * 目的：把「优化」从猜（关阴影/降分辨率）变成看数据——先知道哪个模块真的慢。
 *
 * 增强（逻辑强化，仍默认关、关闭零开销）：
 *  - 逐模块记录 count/sum/max 与近期样本，report 除均值 msPerFrame 外还给出
 *    p95 / peak / share(占比) / count / jitter，识别「偶发尖峰」还是「持续慢」；
 *  - 多窗口趋势：保留最近若干窗口的 totalMsPerFrame，report 给出 trendPct 与
 *    pressure(相对 16.7ms 预算的占用)，并标记 bottleneck 瓶颈模块；
 *  - 全部数值 NaN 兜底；关闭时不调用 sample，仅 render 循环多读一个布尔值。
 * 兼容：msPerFrame / totalMsPerFrame / frames / sampleMs / top[].name 全部保留。
 */
(() => {
  const P = window.__erosclientProfile || (window.__erosclientProfile = { on: false });
  const nowFn = () => (typeof performance !== 'undefined' && performance && performance.now ? performance.now() : Date.now());
  const WINDOW_MS = 2000;
  const HISTORY_MAX = 8;
  const SAMPLE_MAX = 240; // 每模块每窗口最多留 240 个样本，避免长会话内存增长
  const num = (v, fb) => (typeof v === 'number' && isFinite(v)) ? v : fb;
  const pct = (v) => Math.round(num(v, 0) * 1000) / 1000;

  let acc = Object.create(null);      // name -> {sum, count, max, samples:[]}
  let frames = 0;
  let windowStart = nowFn();
  let last = Object.create(null);
  let lastFrames = 0;
  let history = [];                   // 已完成窗口的 totalMsPerFrame

  function slot(bucket, name) {
    let e = bucket[name];
    if (!e) e = bucket[name] = { sum: 0, count: 0, max: 0, samples: [] };
    return e;
  }
  function totalOf(bucket) {
    let t = 0;
    for (const k in bucket) {
      if (!Object.prototype.hasOwnProperty.call(bucket, k)) continue;
      t += num(bucket[k].sum, 0);
    }
    return t;
  }
  function rowsOf(bucket, n) {
    const rows = [];
    const total = totalOf(bucket);
    for (const k in bucket) {
      if (!Object.prototype.hasOwnProperty.call(bucket, k)) continue;
      const e = bucket[k];
      const c = Math.max(1, num(e.count, 0));
      const avg = num(e.sum, 0) / c;
      const peak = num(e.max, avg);
      const samples = Array.isArray(e.samples) && e.samples.length ? e.samples.slice().sort((a, b) => a - b) : [avg];
      const p95 = samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.95))];
      rows.push({
        name: k,
        msPerFrame: pct(avg),
        p95: pct(num(p95, avg)),
        peak: pct(peak),
        jitter: pct(peak - avg),
        share: total > 0 ? pct((num(e.sum, 0) / total) * 100) : 0,
        count: c
      });
    }
    rows.sort((a, b) => b.msPerFrame - a.msPerFrame);
    return { rows, total: pct(total / Math.max(1, n)) };
  }

  P.begin = function () {
    const t = nowFn();
    if (t - windowStart >= WINDOW_MS) {
      const completed = pct(totalOf(acc) / Math.max(1, frames));
      history.push(completed);
      if (history.length > HISTORY_MAX) history.shift();
      last = acc; lastFrames = frames;
      acc = Object.create(null); frames = 0; windowStart = t;
    }
  };
  P.sample = function (name, ms) {
    if (!name) return;
    const v = num(ms, null);
    if (v === null || v < 0) return;
    const e = slot(acc, String(name));
    e.sum += v; e.count += 1;
    if (v > e.max) e.max = v;
    if (e.samples.length < SAMPLE_MAX) e.samples.push(v);
  };
  P.end = function () { frames += 1; };
  P.reset = function () {
    acc = Object.create(null); frames = 0; last = Object.create(null);
    lastFrames = 0; history = []; windowStart = nowFn();
  };
  P.report = function () {
    // 始终优先展示「正在积累的当前窗口」，让 HUD 实时反映最近帧；
    // 仅在刚滚动完、当前窗口尚无样本时才回退到上一完整窗口，避免报告为空。
    // （原实现一旦滚动过就永远返回 last，导致 HUD 滞后一整个窗口，已修正。）
    const useLast = frames === 0 && lastFrames > 0;
    const src = useLast ? last : acc;
    const n = Math.max(1, useLast ? lastFrames : frames);
    const { rows, total } = rowsOf(src, n);
    const elapsed = Math.max(1, nowFn() - windowStart);
    // 趋势：当前窗口 total 相对最近一个已完成窗口的变化率（正=耗时上升=更慢）。
    // 用「当前 vs 上一完整窗口」而非「两个完整窗口」，滚动后无需再等 2 秒才有趋势。
    let trendPct = 0;
    if (history.length >= 1) {
      const prev = num(history[history.length - 1], 0);
      if (prev > 0) trendPct = pct(((total - prev) / prev) * 100);
    }
    const cpuMs = total;
    return {
      sampleMs: Math.round(elapsed),
      frames: n,
      top: rows.slice(0, 12).map(r => ({ name: r.name, msPerFrame: r.msPerFrame })),
      totalMsPerFrame: total,
      // ---- 增强字段（top 保持旧形状，明细放 stats）----
      stats: rows.slice(0, 12),
      bottleneck: rows.length ? rows[0].name : null,
      bottleneckShare: rows.length ? rows[0].share : 0,
      peakMsPerFrame: pct(rows.reduce((m, r) => Math.max(m, r.peak), 0)),
      trendPct,
      pressure: pct((cpuMs / 16.7) * 100),   // 相对 60FPS 预算的占用百分比
      history: history.slice()
    };
  };
})();

function fxFlushCaches(){
  _radialCache.clear();
  _lgGradCache.clear();
  _gfCache.clear();
  measureCache.clear();
  // canvas 位图重建会重置 2D 状态（font/textBaseline 回到默认），缓存的字体串必须失效
  _lastFont='';
}

/* ===================== 模块搜索（1.9.14） =====================
 * 面板模块一多，手机端翻列表就是灾难。这里做三件事：
 *  1) 全模块索引（名字 / 描述 / 分类 / 设置项名与描述）+ 关键词过滤，
 *     三套主题（Modern / Fatality / Vesper）共用同一份过滤结果；
 *  2) 搜索条与入口按钮走 DOM，不吃画布事件，输入时不会漏给快捷键；
 *  3) 过滤只改「绘制用的数组」与高度计算，不动 MODS / BY_CAT 本体，
 *     关掉搜索立刻回到原样。
 * 过滤结果是缓存的：查询词变了才重建，其余帧零分配。
 */
let __erosSQ = '';
let __erosSCacheQ = null;
let __erosSCacheMap = null;
let __erosSInited = false;
let __erosSBar = null, __erosSInput = null, __erosSBtn = null, __erosSCnt = null;

function __erosHay(m) {
  if (m.__erosHay !== undefined) return m.__erosHay;
  let h = '' + (m.name || '');
  if (m.desc) h += ' ' + m.desc;
  if (m.description) h += ' ' + m.description;
  if (m.cat) h += ' ' + m.cat;
  if (m.settings && m.settings.length) {
    for (let i = 0; i < m.settings.length; i++) {
      const s = m.settings[i];
      if (!s) continue;
      h += ' ' + (s.n || s.name || '') + ' ' + (s.d || s.desc || '');
    }
  }
  h = h.toLowerCase();
  try { m.__erosHay = h; } catch (_) { }
  return h;
}
function __erosHit(m) {
  return !__erosSQ || __erosHay(m).indexOf(__erosSQ) >= 0;
}

window.__erosSearchQuery = function () { return __erosSQ; };
window.__erosSearchActive = function () { return !!__erosSQ; };
window.__erosFilter = function (arr) {
  if (!arr || !arr.length) return arr || [];
  if (!__erosSQ) return arr;
  if (__erosSCacheQ !== __erosSQ) { __erosSCacheQ = __erosSQ; __erosSCacheMap = new Map(); }
  let r = __erosSCacheMap.get(arr);
  if (r === undefined) { r = arr.filter(__erosHit); __erosSCacheMap.set(arr, r); }
  return r;
};
window.__erosSearchCount = function () {
  if (!__erosSQ) return 0;
  try {
    const all = (typeof MODS !== 'undefined') ? MODS : [];
    return window.__erosFilter(all).length;
  } catch (_) { return 0; }
};
/* 手机端滚动上限：可视高度从卡片顶一直算到屏幕底部，和绘制侧的裁剪保持一致，
 * 否则「能滚但滚不到底 / 明明有内容却顶住不动」两种情况必出其一。 */
window.__erosMaxScroll = function (i) {
  const contentH = (typeof catContentH === 'function') ? catContentH(i) : CAT_H;
  if (!EROSCLIENT_MOBILE) return Math.max(0, contentH - T * 2);
  const top = mobileCardTop();
  const vh = Math.max(T, (H || window.innerHeight || 600) - top - 14);
  return Math.max(0, contentH - vh);
};

function __erosSetQuery(q) {
  q = String(q == null ? '' : q).trim().toLowerCase();
  if (q === __erosSQ) return;
  __erosSQ = q;
  if (__erosSCnt) __erosSCnt.textContent = q ? String(window.__erosSearchCount()) : '';
  // 当前分类没有命中就跳到第一个有命中的分类，避免「搜了什么都看不到」
  if (q) {
    try {
      const cats = (typeof CATS !== 'undefined') ? CATS : [];
      const cur = (typeof EROSCLIENT_ACTIVE_CAT === 'number') ? EROSCLIENT_ACTIVE_CAT : 0;
      const curArr = (typeof BY_CAT !== 'undefined' && BY_CAT[cur]) ? BY_CAT[cur] : [];
      if (!window.__erosFilter(curArr).length) {
        for (let i = 0; i < cats.length; i++) {
          const a = (typeof BY_CAT !== 'undefined' && BY_CAT[i]) ? BY_CAT[i] : [];
          if (window.__erosFilter(a).length) {
            if (typeof window.__erosclientSetCat === 'function') window.__erosclientSetCat(i);
            break;
          }
        }
      }
    } catch (_) { }
  }
  // 列表长度变了，滚动位置必须归零，不然会停在越界处看着像空列表
  try { (S.cats || []).forEach(function (c) { if (c) { c.scrollEase = 0; c.yOffset = 0; } }); } catch (_) { }
  try { if (typeof window.__erosVsResetScroll === 'function') window.__erosVsResetScroll(); } catch (_) { }
}
window.__erosSetQuery = __erosSetQuery;

function __erosSvg() {
  return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="rgba(255,255,255,.92)" ' +
    'stroke-width="2.1" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.3"></circle>' +
    '<line x1="15.4" y1="15.4" x2="20.2" y2="20.2"></line></svg>';
}
function __erosMkBtn() {
  const b = document.createElement('div');
  b.id = 'erosclient-search-btn';
  b.setAttribute('data-erosclient-ui', '1');
  b.style.cssText = 'position:fixed;z-index:2147483002;right:10px;' +
    'bottom:calc(env(safe-area-inset-bottom, 0px) + 74px);width:40px;height:40px;border-radius:50%;' +
    'background:rgba(16,16,18,.84);border:1px solid rgba(255,255,255,.20);box-sizing:border-box;' +
    'box-shadow:0 3px 12px rgba(0,0,0,.5);display:none;align-items:center;justify-content:center;' +
    'cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;' +
    'user-select:none;-webkit-user-select:none;padding:0;margin:0;';
  b.innerHTML = __erosSvg();
  return b;
}
function __erosMkBar() {
  const wrap = document.createElement('div');
  wrap.id = 'erosclient-search-bar';
  wrap.setAttribute('data-erosclient-ui', '1');
  wrap.style.cssText = 'position:fixed;z-index:2147483003;left:8px;right:8px;' +
    /* 手机端底部居中还有一颗「打开面板」按钮，搜索条压上去会把它盖死，所以抬高让位 */
    'bottom:calc(env(safe-area-inset-bottom, 0px) + ' + (EROSCLIENT_MOBILE ? '72' : '10') + 'px);height:44px;display:none;align-items:center;' +
    'gap:8px;padding:0 10px;box-sizing:border-box;border-radius:12px;background:rgba(14,14,16,.96);' +
    'border:1px solid rgba(255,255,255,.18);box-shadow:0 6px 22px rgba(0,0,0,.55);' +
    'touch-action:manipulation;';

  const ic = document.createElement('div');
  ic.style.cssText = 'flex:0 0 auto;display:flex;align-items:center;';
  ic.innerHTML = __erosSvg();

  const inp = document.createElement('input');
  inp.type = 'text';
  inp.id = 'erosclient-search-input';
  inp.setAttribute('inputmode', 'search');
  inp.setAttribute('enterkeyhint', 'search');
  inp.setAttribute('autocomplete', 'off');
  inp.setAttribute('autocorrect', 'off');
  inp.setAttribute('autocapitalize', 'off');
  inp.setAttribute('spellcheck', 'false');
  inp.placeholder = '搜索模块 / 设置项…';
  inp.style.cssText = 'flex:1 1 auto;min-width:0;height:100%;background:transparent;border:0;outline:none;' +
    'color:#fff;font:400 16px/1 system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;padding:0;margin:0;' +
    'appearance:none;-webkit-appearance:none;';

  const cnt = document.createElement('span');
  cnt.style.cssText = 'flex:0 0 auto;color:rgba(255,255,255,.55);font:400 12px/1 system-ui,sans-serif;min-width:14px;text-align:right;';

  const cls = document.createElement('div');
  cls.setAttribute('data-act', 'clear');
  cls.style.cssText = 'flex:0 0 auto;width:24px;height:24px;border-radius:50%;display:flex;align-items:center;' +
    'justify-content:center;color:rgba(255,255,255,.8);font:400 16px/1 system-ui,sans-serif;cursor:pointer;' +
    '-webkit-tap-highlight-color:transparent;';
  cls.textContent = '×';

  wrap.appendChild(ic); wrap.appendChild(inp); wrap.appendChild(cnt); wrap.appendChild(cls);

  // 输入框与整个条都不许把事件漏给页面/快捷键监听
  const swallow = function (ev) { ev.stopPropagation(); };
  ['touchstart', 'touchmove', 'touchend', 'pointerdown', 'pointerup', 'click', 'keydown', 'keyup'].forEach(function (t) {
    wrap.addEventListener(t, swallow, false);
  });
  inp.addEventListener('input', function () { __erosSetQuery(inp.value); }, false);
  inp.addEventListener('keyup', function (ev) {
    if (ev.key === 'Enter' || ev.keyCode === 13) { try { inp.blur(); } catch (_) { } }
  }, false);
  cls.addEventListener('click', function (ev) {
    ev.preventDefault(); ev.stopPropagation();
    inp.value = ''; __erosSetQuery('');
    try { inp.focus(); } catch (_) { }
  }, false);

  return wrap;
}
function __erosSEnsure() {
  if (__erosSInited) return true;
  if (typeof document === 'undefined' || !document.body) return false;
  __erosSInited = true;
  try {
    __erosSBtn = __erosMkBtn();
    __erosSBar = __erosMkBar();
    __erosSInput = __erosSBar.querySelector('#erosclient-search-input');
    __erosSCnt = __erosSBar.children[2];
    __erosSBtn.addEventListener('click', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      window.__erosToggleSearch();
    }, false);
    __erosSBtn.addEventListener('touchend', function (ev) {
      // Via 合成事件下 click 偶尔不派发，补一条 touchend 兜底（带自身去抖）
      ev.preventDefault(); ev.stopPropagation();
      const now = Date.now();
      if (now - (__erosSBtn.__last || 0) < 240) return;
      __erosSBtn.__last = now;
      window.__erosToggleSearch();
    }, false);
    document.body.appendChild(__erosSBtn);
    document.body.appendChild(__erosSBar);
  } catch (_) {
    __erosSInited = false;
    return false;
  }
  return true;
}
window.__erosSearchOpen = function () {
  return !!(__erosSBar && __erosSBar.style.display === 'flex');
};
window.__erosToggleSearch = function (force) {
  if (!__erosSEnsure()) return false;
  const want = (typeof force === 'boolean') ? force : !window.__erosSearchOpen();
  if (want) {
    __erosSBar.style.display = 'flex';
    __erosSBtn.innerHTML = '<span style="font-size:20px;line-height:1;color:rgba(255,255,255,.92)">×</span>';
    if (__erosSInput) {
      try { __erosSInput.focus(); __erosSInput.setSelectionRange(0, 999); } catch (_) { }
    }
  } else {
    __erosSBar.style.display = 'none';
    if (__erosSInput) __erosSInput.value = '';
    __erosSetQuery('');
    __erosSBtn.innerHTML = __erosSvg();
    if (__erosSInput) { try { __erosSInput.blur(); } catch (_) { } }
  }
  return want;
};
/* 每帧同步：面板不可见时入口按钮也一起收起来，面板一关搜索词清掉，
 * 免得下次打开还是上次的过滤结果、用户以为模块丢了。 */
window.__erosSyncSearch = function (show) {
  if (!__erosSEnsure()) return;
  if (!__erosSBtn) return;
  const vis = !!show;
  const cur = __erosSBtn.style.display;
  const want = vis ? 'flex' : 'none';
  if (cur !== want) __erosSBtn.style.display = want;
  if (!vis && window.__erosSearchOpen()) window.__erosToggleSearch(false);
};

/* ===== js/mobile-shell.js ===== */
/**
 * ErosClient · 手机外壳（HTML 页签条）
 *
 * core.js 的 mobileLayoutCats() 把非当前分类挪到 y=-20000 屏幕外，并给卡片让出
 * 顶部 48px（见 mobileCardTop()），注释里写着"页签条由 mobile-shell.js 用 HTML 画在顶部"。
 * 但这个文件此前**从来没存在过** —— 于是手机上 shell=false、没有分类页签，
 * 面板打开后只能看到第 0 个分类，其余分类无从切换。
 *
 * 这里补上：一根横向可滑动的页签条，读写全走 core 暴露的 window 接口
 * （__erosclientCatNames / __erosclientSetCat / __erosclientActiveCat），不碰任何内部变量。
 *
 * 显示条件：EROSCLIENT_MOBILE 且 #erosclient-root 带 data-erosclient-open（面板打开）。
 * 面板关闭时整条 display:none，绝不挡住游戏触摸。
 */
(() => {
  'use strict';

  if (window.__erosclientMobileShell) {
    return;
  }

  /* 桌面端零副作用：不建节点、不注册 resize/orientationchange、不起 paint 轮询。
     顶部页签条只是触屏机的分类切换入口，桌面上原有 GUI 已自带分类导航。 */
  const _barMobile = (typeof window.__erosclientIsMobile === 'function')
    ? window.__erosclientIsMobile()
    : (typeof EROSCLIENT_MOBILE !== 'undefined' && EROSCLIENT_MOBILE);
  if (!_barMobile) {
    window.__erosclientMobileShell = {
      el: () => null, rebuild() {}, paint() {}, mobile: false
    };
    return;
  }

  const BAR_ID = 'erosclient-mobile-shell';
  /* 页签触摸目标加大到 40px，条高随之 46→52；mobileCardTop() 让出的高度同步 +6px */
  const BAR_H = 52;

  function api() {
    return {
      mobile: typeof window.__erosclientIsMobile === 'function' ? window.__erosclientIsMobile() : false,
      names: typeof window.__erosclientCatNames === 'function' ? window.__erosclientCatNames() : null,
      active: typeof window.__erosclientActiveCat === 'function' ? window.__erosclientActiveCat() : 0,
      set: typeof window.__erosclientSetCat === 'function' ? window.__erosclientSetCat : null,
      relayout: typeof window.__erosclientRelayout === 'function' ? window.__erosclientRelayout : null
    };
  }

  function styleBar(el) {
    el.style.cssText = [
      'position:fixed',
      'left:0',
      'right:0',
      'top:0',
      /* iPadOS 刘海/灵动岛：高度必须把 env(safe-area-inset-top) 加进来，
         否则固定 52px 会被顶部 padding 吃掉，40px 页签按钮被裁到不可点。 */
      'height:calc(' + BAR_H + 'px + env(safe-area-inset-top, 0px))',
      'box-sizing:border-box',
      'padding:calc(env(safe-area-inset-top, 0px) + 4px) 6px 4px 6px',
      'display:none',
      'align-items:center',
      'gap:6px',
      'overflow-x:auto',
      'overflow-y:hidden',
      'white-space:nowrap',
      '-webkit-overflow-scrolling:touch',
      'scrollbar-width:none',
      'background:linear-gradient(180deg, rgba(10,12,18,.92), rgba(10,12,18,.72))',
      'border-bottom:1px solid rgba(120,170,255,.18)',
      'z-index:2147483000',
      'pointer-events:auto',
      'user-select:none',
      '-webkit-user-select:none',
      'touch-action:pan-x'
    ].join(';');
  }

  function styleTab(el) {
    /* 触摸目标 40px：34px 在手机上偏小、拇指容易点空。BAR_H 同步加到 52，
       按钮仍完整落在页签条内（含上下 4px padding），命中面积提升 ~18% 且不挤压画布。
       必须返回 cssText 字符串：build() 用 `styleTab(b)+';'+IDLE` 拼接，若只设置
       el.style 而不返回，拼出来就是 "undefined;..." → 几何样式全被浏览器丢弃。 */
    const tablet = (typeof window.__erosclientIsTablet === 'function') && window.__erosclientIsTablet();
    const css = [
      'flex:0 0 auto',
      'height:' + (tablet ? '44px' : '40px'),
      'min-width:' + (tablet ? '56px' : '44px'),
      'padding:0 12px',
      'border-radius:9px',
      'border:1px solid rgba(120,170,255,.22)',
      'background:rgba(24,28,40,.85)',
      'color:#c8d4ec',
      'font:600 ' + (tablet ? '14px/44px' : '13px/40px') + ' system-ui,-apple-system,"Segoe UI",sans-serif',
      'letter-spacing:.03em',
      'text-align:center',
      'pointer-events:auto',
      'touch-action:manipulation'
    ].join(';');
    if (el) el.style.cssText = css;
    return css;
  }

  const ACTIVE = [
    'border-color:rgba(120,190,255,.85)',
    'background:linear-gradient(180deg, rgba(64,140,255,.55), rgba(40,90,200,.45))',
    'color:#fff',
    'box-shadow:0 0 10px rgba(80,150,255,.35)'
  ].join(';');

  const IDLE = [
    'border-color:rgba(120,170,255,.22)',
    'background:rgba(24,28,40,.85)',
    'color:#c8d4ec',
    'box-shadow:none'
  ].join(';');

  let bar = null;
  let tabs = [];
  let lastActive = -1;
  let lastOpen = null;

  function paint() {
    if (!bar) {
      return;
    }

    const a = api();
    const open = document.documentElement.hasAttribute('data-erosclient-open');

    if (open !== lastOpen) {
      bar.style.display = open ? 'flex' : 'none';
      lastOpen = open;
    }

    if (!open) {
      return;
    }

    const idx = Number(a.active) || 0;

    if (idx !== lastActive) {
      lastActive = idx;

      for (let i = 0; i < tabs.length; i += 1) {
        const on = i === idx;
        /* 只改状态色，不能用 cssText 整体覆盖：ACTIVE/IDLE 只有边框/背景/颜色/阴影，
           整体覆盖会把 height/min-width/font/padding 全抹掉 → 按钮高度塌陷成不可点。
           用 setProperty 逐项设置，基础几何样式（styleTab）保持不动。 */
        const st = tabs[i].style;
        if (on) {
          st.setProperty('border-color', 'rgba(120,190,255,.85)', 'important');
          st.setProperty('background', 'linear-gradient(180deg, rgba(64,140,255,.55), rgba(40,90,200,.45))', 'important');
          st.setProperty('color', '#fff', 'important');
          st.setProperty('box-shadow', '0 0 10px rgba(80,150,255,.35)', 'important');
        } else {
          st.setProperty('border-color', 'rgba(120,170,255,.22)', 'important');
          st.setProperty('background', 'rgba(24,28,40,.85)', 'important');
          st.setProperty('color', '#c8d4ec', 'important');
          st.setProperty('box-shadow', 'none', 'important');
        }

        if (on && bar.scrollWidth > bar.clientWidth) {
          const t = tabs[i];
          const left = t.offsetLeft - 8;

          if (left < bar.scrollLeft || left + t.offsetWidth > bar.scrollLeft + bar.clientWidth) {
            bar.scrollLeft = Math.max(0, left);
          }
        }
      }
    }
  }

  function build() {
    const a = api();

    if (!a.mobile || !a.names || !a.names.length) {
      return false;
    }

    if (document.getElementById(BAR_ID)) {
      bar = document.getElementById(BAR_ID);
      tabs = Array.prototype.slice.call(bar.children);
      return true;
    }

    bar = document.createElement('div');
    bar.id = BAR_ID;
    styleBar(bar);

    tabs = a.names.map((name, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = String(name);
      b.setAttribute('data-cat', String(i));
      b.style.cssText = styleTab(b) + ';' + IDLE;  // styleTab 现返回 cssText 字符串
      /* Via / 老 WebView 合成触摸下 click 常常不派发（侧边搜索按钮早已因此补过
         touchend 兜底）。这里同样走「click + touchend 双通道 + 240ms 自身去抖」：
         两条通道都到时第二次被去抖吃掉，只有一条到时也能正常切分类。 */
      const pickTab = (ev) => {
        if (ev) { ev.preventDefault(); ev.stopPropagation(); }
        const set = api().set;
        if (typeof set === 'function') set(i);
        lastActive = -1;
        paint();
      };
      b.addEventListener('click', pickTab, { passive: false });
      b.addEventListener('touchend', (ev) => {
        const now = Date.now();
        if (now - (b.__lastTouch || 0) < 240) return;
        b.__lastTouch = now;
        pickTab(ev);
      }, { passive: false });
      bar.appendChild(b);
      return b;
    });

    (document.body || document.documentElement).appendChild(bar);

    lastOpen = null;
    paint();

    return true;
  }

  /* core.js 之后才可用，用短轮询等它就绪；400 次 ≈ 20s 后放弃（非手机环境永远等不到） */
  let tries = 0;
  const boot = setInterval(() => {
    tries += 1;

    if (build()) {
      clearInterval(boot);
    } else if (tries > 400) {
      clearInterval(boot);
    }
  }, 50);

  /* 面板开关改属性观察（即时且零空转），功能不减反增：
     以前 400ms 轮询才响应，现在属性一变立刻重画。分类切换走 tab click，
     视口旋转/尺寸变化走下面两个监听，均不依赖轮询。 */
  try {
    const obs = new MutationObserver(() => { paint(); });
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-erosclient-open']
    });
  } catch (_) {
    /* 极老 WebView 无 MutationObserver 时退回原轮询，保证功能不缺失 */
    setInterval(paint, 400);
  }
  window.addEventListener('resize', () => { lastActive = -1; paint(); });
  window.addEventListener('orientationchange', () => {
    setTimeout(() => {
      const rl = api().relayout;

      if (typeof rl === 'function') {
        rl();
      }

      lastActive = -1;
      paint();
    }, 120);
  });

  window.__erosclientMobileShell = {
    el: () => bar,
    rebuild: () => {
      if (bar && bar.parentNode) {
        bar.parentNode.removeChild(bar);
      }

      bar = null;
      tabs = [];
      lastActive = -1;
      lastOpen = null;
      build();
    },
    paint
  };
})();

/* ===== js/fullscreen-host.js =====
 * 全屏下 UI 消失的根因与修复
 * ------------------------------------------------------------------
 * 根因：浏览器进入全屏(Element.requestFullscreen / webkitRequestFullscreen)后，
 * 只有全屏元素及其子树会被合成显示，document.body 上的其它兄弟节点一律不渲染。
 * 我们的 #erosclient-root（含 #hud 画布）挂在 body 上，于是游戏一全屏，
 * GUI/HUD 全部消失——Via 等移动浏览器注入脚本时尤其明显。
 *
 * 修复：探测到 fullscreenElement 后，把本客户端所有宿主节点 reparent 进去；
 * 退出全屏再移回 body。全程不改 CSS（仍是 100vw/100vh + 高 z-index），
 * 只换挂载点。带 webkit 前缀 + 事件 + 定时兜底三条保险。
 * ================================================================== */
(() => {
  'use strict';

  if (window.__erosclientFullscreenHost) {
    return;
  }

  /* 移动端专属：桌面端不 hook 全局 requestFullscreen、不注册全屏事件、不起 400ms 轮询。
     桌面浏览器全屏时画布仍在 body 正常合成，无需 reparent；避免给桌面引入全局原型改写。 */
  const _fsMobile = (typeof window.__erosclientIsMobile === 'function')
    ? window.__erosclientIsMobile()
    : (typeof EROSCLIENT_MOBILE !== 'undefined' && EROSCLIENT_MOBILE);
  if (!_fsMobile) {
    window.__erosclientFullscreenHost = {
      sync() {}, get element() { return null; }, get placed() { return null; }, mobile: false
    };
    return;
  }

  const IDS = [
    'erosclient-root',
    'erosclient-mobile-shell',
    'erosclient-fab',
    'erosclient-gun-hud',
    'erosclient-plus-hud'
  ];

  function fullscreenEl() {
    try {
      return document.fullscreenElement || document.webkitFullscreenElement ||
        document.mozFullScreenElement || document.msFullscreenElement || null;
    } catch (_) {
      return null;
    }
  }

  /* 记住每个宿主的"正常父节点"（body/html），退全屏时归位 */
  const home = Object.create(null);
  let placed = null;

  function reparent(el, target) {
    if (!el || el.parentNode === target) {
      return;
    }

    if (!home[el.id] && (el.parentNode === document.body || el.parentNode === document.documentElement)) {
      home[el.id] = el.parentNode;
    }

    try {
      target.appendChild(el);
    } catch (_) { }
  }

  function sync() {
    const fs = fullscreenEl();

    if (fs && fs !== document.documentElement && fs !== document.body) {
      if (placed !== fs) {
        for (let i = 0; i < IDS.length; i += 1) {
          reparent(document.getElementById(IDS[i]), fs);
        }

        placed = fs;

        /* 全屏元素尺寸可能与视口不同，强制重算画布与手机布局 */
        try {
          window.dispatchEvent(new Event('resize'));
        } catch (_) { }

        try {
          const rl = window.__erosclientRelayout;
          if (typeof rl === 'function') {
            rl();
          }
        } catch (_) { }

        try {
          const sh = window.__erosclientMobileShell;
          if (sh && typeof sh.paint === 'function') {
            sh.paint();
          }
        } catch (_) { }
      }

      return;
    }

    if (placed) {
      for (let i = 0; i < IDS.length; i += 1) {
        const el = document.getElementById(IDS[i]);
        const back = el && home[el.id];

        if (el && back && el.parentNode !== back) {
          try {
            back.appendChild(el);
          } catch (_) { }
        }
      }

      placed = null;

      try {
        window.dispatchEvent(new Event('resize'));
      } catch (_) { }
    }
  }

  ['fullscreenchange', 'webkitfullscreenchange', 'mozfullscreenchange', 'MSFullscreenChange'].forEach((evt) => {
    document.addEventListener(evt, () => setTimeout(sync, 0), true);
  });

  /* 游戏可能重写 requestFullscreen；包装原型方法，调用后下一拍重挂载 */
  (function hookFs() {
    const proto = Element.prototype;
    const methods = ['requestFullscreen', 'webkitRequestFullscreen', 'mozRequestFullScreen', 'msRequestFullscreen'];

    for (let i = 0; i < methods.length; i += 1) {
      const name = methods[i];
      const raw = proto[name];

      if (typeof raw !== 'function' || raw.__erosclientFsHooked) {
        continue;
      }

      const patched = function () {
        const out = raw.apply(this, arguments);
        setTimeout(sync, 0);
        setTimeout(sync, 60);
        return out;
      };

      patched.__erosclientFsHooked = true;

      try {
        patched.toString = raw.toString.bind(raw);
      } catch (_) { }

      try {
        proto[name] = patched;
      } catch (_) { }
    }
  })();

  /* 有些 WebView 不派发事件（或事件早于脚本注入），定时兜底 */
  setInterval(sync, 400);

  window.__erosclientFullscreenHost = {
    sync,
    get element() { return fullscreenEl(); },
    get placed() { return placed; }
  };
})();

/* ===== js/mobile-fab.js =====
 * 手机版悬浮球：右下角一个 'E'，点击开关 ClickGui，可拖动。
 * 仅移动端出现；桌面完全不建节点。自身 pre-stamp data-pot，避免被游戏的
 * DOM 守卫误判成游戏元素而改 id。
 * ================================================================ */
(() => {
  'use strict';

  if (window.__erosclientFab) {
    return;
  }

  const FAB_ID = 'erosclient-fab';
  const isMobile = (typeof window.__erosclientIsMobile === 'function')
    ? window.__erosclientIsMobile()
    : (typeof EROSCLIENT_MOBILE !== 'undefined' && EROSCLIENT_MOBILE);
  const isTablet = (typeof window.__erosclientIsTablet === 'function')
    ? window.__erosclientIsTablet() : false;
  const FAB_SIZE = isTablet ? 64 : 52;

  if (!isMobile) {
    window.__erosclientFab = { el: () => null, show() {}, mobile: false };
    return;
  }

  if (document.getElementById(FAB_ID)) {
    window.__erosclientFab = { el: () => document.getElementById(FAB_ID), show(v) {
      const n = document.getElementById(FAB_ID);
      if (n) n.style.display = v ? '' : 'none';
    }, mobile: true };
    return;
  }

  const fab = document.createElement('div');
  fab.id = FAB_ID;
  fab.setAttribute('data-pot', '1');
  fab.textContent = 'E';
  fab.setAttribute('role', 'button');
  fab.setAttribute('aria-label', '打开 ErosClient 菜单');
  fab.style.cssText = [
    'position:fixed',
    'right:14px',
    'bottom:calc(16px + env(safe-area-inset-bottom, 0px))',
    'width:' + FAB_SIZE + 'px',
    'height:' + FAB_SIZE + 'px',
    'line-height:' + FAB_SIZE + 'px',
    'text-align:center',
    'border-radius:50%',
    'background:linear-gradient(145deg,rgba(88,132,255,.92),rgba(48,84,196,.92))',
    'border:1px solid rgba(190,214,255,.75)',
    'box-shadow:0 4px 16px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.35)',
    'color:#fff',
    'font:700 ' + (isTablet ? '28px' : '24px') + '/' + FAB_SIZE + 'px "Product Sans",system-ui,sans-serif',
    'z-index:2147482800',
    'pointer-events:auto',
    'touch-action:none',
    'user-select:none',
    '-webkit-user-select:none',
    '-webkit-tap-highlight-color:transparent',
    'transition:opacity .18s,transform .12s'
  ].join(';');

  (document.body || document.documentElement).appendChild(fab);

  /* 拖动 + 点击消抖：位移超阈值算拖动，不算点击；长按触发快捷菜单 */
  let startX = 0, startY = 0, baseX = 0, baseY = 0, moved = false, dragging = false;
  let longTimer = null, longFired = false;
  const LONG_MS = 480;
  const POS_KEY = 'erosclient.fab.pos';

  /* 长按快捷菜单：分类快速切换 + 面板开关，移动端专属 DOM，桌面端不创建 */
  let quick = null;
  function buildQuick() {
    if (quick || !isMobile) return quick;
    quick = document.createElement('div');
    quick.id = 'erosclient-fab-quick';
    quick.setAttribute('data-pot', '1');
    quick.style.cssText = [
      'position:fixed', 'display:none', 'z-index:2147482799',
      'padding:6px', 'border-radius:12px', 'gap:4px',
      'background:rgba(12,16,26,.94)', 'border:1px solid rgba(120,170,255,.35)',
      'box-shadow:0 6px 24px rgba(0,0,0,.5)',
      'flex-wrap:wrap', 'max-width:220px', 'touch-action:manipulation',
      /* 横屏小窗（innerHeight 仅 264px）时 7 个按钮会溢出屏幕：限高 + 内部滚动，
         保证任何按钮都能滚到、点到，不会因看不见而无法切换分类 */
      'max-height:calc(100vh - 96px)', 'overflow-y:auto', 'overscroll-behavior:contain',
      '-webkit-overflow-scrolling:touch', 'scrollbar-width:none',
      'user-select:none', '-webkit-user-select:none'
    ].join(';');
    (document.body || document.documentElement).appendChild(quick);
    return quick;
  }
  function quickButtons() {
    const q = buildQuick();
    if (!q) return;
    q.textContent = '';
    const names = (typeof window.__erosclientCatNames === 'function')
      ? window.__erosclientCatNames() : [];
    const mk = (label, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.setAttribute('data-pot', '1');
      const bh = isTablet ? 46 : 40;
      b.style.cssText = [
        'flex:0 0 auto', 'min-width:' + (isTablet ? '54px' : '44px'), 'height:' + bh + 'px', 'padding:0 10px',
        'border-radius:9px', 'border:1px solid rgba(120,170,255,.25)',
        'background:rgba(30,38,56,.95)', 'color:#dce6ff',
        'font:600 ' + (isTablet ? '14px/' + bh + 'px' : '13px/40px') + ' system-ui,sans-serif',
        'touch-action:manipulation'
      ].join(';');
      /* 双通道必须在 fire() 内部共享去抖：iOS 触摸后还会合成 click，
         旧版只在 touchend 记时间戳，合成的 click 会再调一次 fn() →
         「面板」按钮瞬间开又关，表现正是手机端点了展不开。 */
      let lastFire = 0;
      const fire = (ev) => {
        const now = Date.now();
        if (now - lastFire < 400) return;
        lastFire = now;
        if (ev) { ev.preventDefault(); ev.stopPropagation(); }
        try { fn(); } catch (_) {}
        hideQuick();
      };
      b.addEventListener('click', fire, { passive: false });
      b.addEventListener('touchend', fire, { passive: false });
      q.appendChild(b);
    };
    mk('面板', () => {
      const core = window.__erosclientCore;
      if (core && typeof core.toggle === 'function') core.toggle();
    });
    for (let i = 0; i < names.length; i += 1) {
      const idx = i;
      mk(String(names[i]), () => {
        /* setOpen 走 uiSetOpen 唯一入口，会同步 data-erosclient-open，
           避免直接裸写 S.open 导致页签条/画布可见性不一致 */
        const core = window.__erosclientCore;
        if (core && typeof core.setOpen === 'function') core.setOpen(true);
        const set = window.__erosclientSetCat;
        if (typeof set === 'function') set(idx);
      });
    }
  }
  function showQuick() {
    const q = buildQuick();
    if (!q) return;
    quickButtons();
    const r = fab.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth;
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const qw = q.offsetWidth || 200, qh = q.offsetHeight || 60;
    let x = Math.min(r.left, Math.max(4, vw - qw - 4));
    let y = r.top - qh - 8;
    if (y < 4) y = Math.min(vh - qh - 4, r.bottom + 8);
    q.style.left = Math.max(4, x) + 'px';
    q.style.top = Math.max(4, y) + 'px';
    q.style.display = 'flex';
  }
  function hideQuick() {
    if (quick) quick.style.display = 'none';
  }
  function savePos(x, y) {
    try { localStorage.setItem(POS_KEY, JSON.stringify({ x, y })); } catch (_) {}
  }
  function restorePos() {
    let p = null;
    try { p = JSON.parse(localStorage.getItem(POS_KEY) || 'null'); } catch (_) {}
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
    const vw = window.innerWidth || document.documentElement.clientWidth;
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const size = FAB_SIZE;
    const x = Math.max(2, Math.min(Math.max(2, vw - size - 2), p.x));
    const y = Math.max(2, Math.min(Math.max(2, vh - size - 2), p.y));
    fab.style.left = x + 'px';
    fab.style.top = y + 'px';
    fab.style.right = 'auto';
    fab.style.bottom = 'auto';
  }
  restorePos();
  window.addEventListener('resize', () => {
    const vw = window.innerWidth || document.documentElement.clientWidth;
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const size = FAB_SIZE;
    const x = parseFloat(fab.style.left), y = parseFloat(fab.style.top);
    if (Number.isFinite(x)) fab.style.left = Math.max(2, Math.min(Math.max(2, vw - size - 2), x)) + 'px';
    if (Number.isFinite(y)) fab.style.top = Math.max(2, Math.min(Math.max(2, vh - size - 2), y)) + 'px';
    hideQuick();
  });

  function pointOf(e) {
    if (e.touches && e.touches.length) {
      return { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }

    if (e.changedTouches && e.changedTouches.length) {
      return { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
    }

    return { x: e.clientX, y: e.clientY };
  }

  /* iOS Safari / iPadOS 在 touchend 后会合成 mousedown/mouseup。
   * 旧版两个通道都直接驱动 onStart/onEnd，于是一次轻点执行两次 core.toggle()：
   * 面板刚展开就被合成鼠标关掉，用户看到的正是「手机端不能展开」。
   * 触摸通道打时间戳，900ms 内忽略合成鼠标通道；touchend 非 passive 阻断默认合成。 */
  let lastTouchAt = 0;
  function fromSyntheticMouse(e) {
    return e && /^mouse/.test(String(e.type || '')) && Date.now() - lastTouchAt < 900;
  }

  function onStart(e) {
    if (fromSyntheticMouse(e)) return;
    if (e && /^touch/.test(String(e.type || ''))) lastTouchAt = Date.now();
    const p = pointOf(e);
    startX = p.x;
    startY = p.y;
    baseX = fab.offsetLeft;
    baseY = fab.offsetTop;
    moved = false;
    dragging = true;
    longFired = false;
    hideQuick();
    fab.style.transform = 'scale(.94)';
    clearTimeout(longTimer);
    longTimer = setTimeout(() => {
      if (dragging && !moved) {
        longFired = true;
        showQuick();
      }
    }, LONG_MS);
  }

  function onMove(e) {
    if (!dragging || fromSyntheticMouse(e)) {
      return;
    }

    const p = pointOf(e);
    const dx = p.x - startX;
    const dy = p.y - startY;

    if (Math.abs(dx) + Math.abs(dy) > 6) {
      moved = true;
      clearTimeout(longTimer);
    }

    if (!moved) {
      return;
    }

    e.preventDefault();

    const vw = window.innerWidth || document.documentElement.clientWidth;
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const size = FAB_SIZE;
    let x = baseX + dx;
    let y = baseY + dy;
    x = Math.max(2, Math.min(vw - size - 2, x));
    y = Math.max(2, Math.min(vh - size - 2, y));

    /* 从 right/bottom 定位切到 left/top，避免拖动后再 resize 弹回右下角 */
    fab.style.left = x + 'px';
    fab.style.top = y + 'px';
    fab.style.right = 'auto';
    fab.style.bottom = 'auto';
    syncCreativeBtn();
  }

  function onEnd(e) {
    if (!dragging || fromSyntheticMouse(e)) {
      return;
    }

    dragging = false;
    clearTimeout(longTimer);
    fab.style.transform = '';

    if (moved) {
      /* 拖动结束落盘，下次进入恢复到用户放的位置；scaled by resize 时再夹取 */
      const x = parseFloat(fab.style.left);
      const y = parseFloat(fab.style.top);
      if (Number.isFinite(x) && Number.isFinite(y)) savePos(x, y);
      syncCreativeBtn();
      return;
    }

    /* 长按已弹出菜单时不重复触发面板开关 */
    if (longFired) {
      longFired = false;
      return;
    }

    /* 菜单已展开时，单击球体先收起菜单，避免误触 */
    if (quick && quick.style.display === 'flex') {
      hideQuick();
      return;
    }

    try {
      const core = window.__erosclientCore;
      if (core && typeof core.toggle === 'function') {
        core.toggle();
      } else if (typeof window.__zpToggle === 'function') {
        window.__zpToggle();
      }
    } catch (_) { }
  }

  fab.addEventListener('touchstart', onStart, { passive: true });
  fab.addEventListener('touchmove', onMove, { passive: false });
  fab.addEventListener('touchend', (e) => {
    if (dragging && !moved && e.cancelable) e.preventDefault();
    onEnd(e);
  }, { passive: false });
  fab.addEventListener('touchcancel', onEnd, { passive: true });
  fab.addEventListener('mousedown', (e) => { e.preventDefault(); onStart(e); });
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onEnd);

  /* 手机端创背打开按钮：强绑定 GodMode，仅上帝模式开启且存在游戏帧时出现，
   * 点击直接向游戏帧发一次性 open 命令切换原生创造背包。跟随 FAB 定位，
   * click/touchend 共享 400ms 去抖，规避 iOS 合成点击二次触发。 */
  const CREATIVE_ID = 'erosclient-creative-btn';
  const cb = document.createElement('button');
  cb.id = CREATIVE_ID;
  cb.type = 'button';
  cb.setAttribute('data-pot', '1');
  cb.textContent = '创背';
  cb.setAttribute('aria-label', '打开创造背包');
  cb.style.cssText = [
    'position:fixed', 'display:none',
    'width:' + (isTablet ? 58 : 48) + 'px',
    'height:' + (isTablet ? 46 : 40) + 'px',
    'padding:0', 'border-radius:12px',
    'background:linear-gradient(145deg,rgba(85,196,148,.94),rgba(38,140,104,.94))',
    'border:1px solid rgba(180,255,220,.7)',
    'box-shadow:0 4px 12px rgba(0,0,0,.42)',
    'color:#fff', 'font:700 ' + (isTablet ? '15px' : '13px') + '/1 system-ui,sans-serif',
    'z-index:2147482801', 'pointer-events:auto',
    'touch-action:manipulation', 'user-select:none', '-webkit-user-select:none',
    '-webkit-tap-highlight-color:transparent'
  ].join(';');
  (document.body || document.documentElement).appendChild(cb);

  function positionCreativeBtn() {
    const r = fab.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth;
    const w = isTablet ? 58 : 48;
    const h = isTablet ? 46 : 40;
    const left = Math.max(4, Math.min(Math.max(4, vw - w - 4), r.left + (FAB_SIZE - w) / 2));
    const top = Math.max(4, r.top - h - 8);
    cb.style.left = left + 'px';
    cb.style.top = top + 'px';
  }

  let lastCreativeFire = 0;
  function fireCreative(ev) {
    const now = Date.now();
    if (now - lastCreativeFire < 400) return;
    lastCreativeFire = now;
    if (ev) { ev.preventDefault(); ev.stopPropagation(); }
    try {
      const api = window.__erosclientCreativeInv;
      if (api && typeof api.enableAndOpen === 'function') api.enableAndOpen();
      else {
        const god = typeof getMod === 'function' ? getMod('GodMode') : null;
        if (god && god.on) {
          const mod = typeof getMod === 'function' ? getMod('CreativeInv') : null;
          if (mod && typeof setModuleOn === 'function') setModuleOn(mod, true);
        }
      }
    } catch (_) {}
  }
  cb.addEventListener('click', fireCreative, { passive: false });
  cb.addEventListener('touchend', fireCreative, { passive: false });

  function syncCreativeBtn() {
    const api = window.__erosclientCreativeInv;
    let on = false;
    if (api && typeof api.isGodOn === 'function') on = Boolean(api.isGodOn());
    else {
      const god = typeof getMod === 'function' ? getMod('GodMode') : null;
      on = Boolean(god && god.on);
    }
    const hasFrame = !api || typeof api.hasFrame !== 'function' || api.hasFrame();
    const visible = isMobile && on && hasFrame;
    cb.style.display = visible ? 'block' : 'none';
    if (visible) positionCreativeBtn();
  }
  try { document.addEventListener('erosclient:module-toggle', syncCreativeBtn); } catch (_) {}

  /* 面板打开时半透明，避免挡住右下角的设置行；关闭后恢复。
   * 由 250ms 常驻轮询改为属性观察：属性一变立刻更新（比轮询快至多 250ms），
   * 且面板静止时零定时器空转，移动端更省电。老 WebView 无 MO 时退回轮询。 */
  function syncFabOpacity() {
    const open = document.documentElement.hasAttribute('data-erosclient-open');
    fab.style.opacity = open ? '0.28' : '1';
    syncCreativeBtn();
  }
  syncFabOpacity();
  setInterval(syncCreativeBtn, 250);
  try {
    const op = new MutationObserver(syncFabOpacity);
    op.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-erosclient-open']
    });
  } catch (_) {
    setInterval(syncFabOpacity, 250);
  }

  window.__erosclientFab = {
    el: () => fab,
    show(v) { fab.style.display = v ? '' : 'none'; }
  };
})();

;try{window.__SX_SEGS.push('ui/core.js')}catch(_){}
