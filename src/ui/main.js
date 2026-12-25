;window.__SXSEG='ui/main.js';

/* 本文件由以下单元合并而成（构建顺序即下列顺序，与 1.9.28 前的分段构建完全一致）：
 *   - js/main.js
 *   - js/commands.js
 *
 * 合并只为减少文件数；各单元仍是独立 IIFE，互不共享变量作用域。
 */

/* ===== js/main.js ===== */
// 命中检测：只有鼠标落在分类面板区域内才把事件交给 UI，其余放行给页面
function uiPointerHit(x,y){
  if(!uiShouldShow()) return false;
  if(S.hudEditor) return true;
  const s=Math.max(0.0001,S.inScale*K);
  const gx=CX+(x-CX)/s, gy=CY+(y-CY)/s;
  const cats=S.cats||[];
  for(let i=0;i<cats.length;i++){
    const cp=cats[i];
    if(!cp) continue;
    if(gx<cp.x-2||gx>cp.x+CAT_W+2) continue;
    let contentH=CAT_H;
    const _raw=(typeof BY_CAT!=='undefined'&&BY_CAT[i])||[];
    /* 与 catContentH/绘制使用同一份过滤结果：全局搜索激活时若不套
     * __erosFilter，命中区域会比实际画出来的卡片高出一截，吞掉面板外的点击。 */
    const mods=(typeof window.__erosFilter==='function')?window.__erosFilter(_raw):_raw;
    for(const m of mods) contentH+=T+m.cAnim*settingsHeight(m);
    if(gy>=cp.y-2&&gy<=cp.y+contentH+6) return true;
  }
  return false;
}

canvas.addEventListener('contextmenu',e=>{
  if(!uiShouldShow()) return;
  e.preventDefault();
  /* 右键兜底：部分浏览器/嵌入环境（Via、跨域 iframe）右键只发 contextmenu，
   * 不发 pointerdown，于是 clicked[1] 永远不来 —— Astolfo/Fatality/Vesper
   * 等靠右键展开设置主题的"右键没反应"就是这么来的。
   * 关键：pointerdown(button=2) 已经写过 clicked[1] 时不能再补一次，否则
   * 跨帧到达的 contextmenu 会让同一次右键被消费两遍（刚展开又立刻折叠）；
   * 也不要置 S.down[1]=true —— contextmenu 是松开后的通知而非按压，
   * 置真后不会再有 pointerup 清它，会永久污染按压状态。
   * 用时间戳自愈：嵌入环境若丢了 pointerup，1.2s 后视为新的一次右键。 */
  const fresh=Boolean(S.__rightDown)&&(performance.now()-(S.__rightDownAt||0))<1200;
  if(!fresh){
    S.mx=e.clientX; S.my=e.clientY;
    S.clicked[1]=true;
  }
  S.__rightDown=false;
});
/* ============ 触屏：单指拖动滚动分类卡片，双指不抢第一根手指 ============ */
let __touchScroll=null;
/* 桌面鼠标拖动滚动（仅 Rise/NextGen；Fatality 在自己绘制里处理以避开滑条/窗口拖动） */
let __mouseScroll=null;
function __globalFromClient(cx,cy){
  const s=Math.max(0.0001,S.inScale*K);
  return {gx:CX+(cx-CX)/s, gy:CY+(cy-CY)/s};
}
canvas.addEventListener('pointerdown',e=>{
  if(!uiShouldShow()) return;
  e.preventDefault();
  if(e.pointerType&&e.pointerType!=='mouse'){
    // 触屏一律交给下面的 touch 通道：Via 的 pointerup 常常不来，
    // 两条通道同时收事件会让一次点击被消费两遍（开关开了又关）
    return;
  }
  const b=e.button===2?1:(e.button===1?2:0);
  S.mx=e.clientX; S.my=e.clientY;
  S.down[b]=true; S.clicked[b]=true;
  __mouseScroll = b === 0 ? { y: e.clientY, startY: e.clientY, active: false, style: __cgStyleIdx() } : null;
  if(b===1){ S.__rightDown=true; S.__rightDownAt=performance.now(); }
  try{canvas.setPointerCapture(e.pointerId);}catch(_){}
});
window.addEventListener('pointermove',e=>{
  S.mx=e.clientX; S.my=e.clientY;
  if (__mouseScroll && S.down[0] && S.open && (__mouseScroll.style === 7 || __mouseScroll.style === 8)) {
    const dy = e.clientY - __mouseScroll.y;
    __mouseScroll.y = e.clientY;
    if (!__mouseScroll.active && Math.abs(e.clientY - __mouseScroll.startY) > 8 && !__dragBusy()) {
      __mouseScroll.active = true;
      S.down[0] = false; S.clicked[0] = false;
      try { clearAllDrag(); } catch (_) {}
    }
    if (__mouseScroll.active) {
      const s = Math.max(0.0001, S.inScale * K);
      __scrollDispatch(-dy / s, s);
      return;
    }
  }
  if(!__touchScroll) return;
  const cp=S.cats&&S.cats[__touchScroll.i];
  if(!cp) return;
  const s=Math.max(0.0001,S.inScale*K);
  const dy=(e.clientY-__touchScroll.y)/s;
  if(!__touchScroll.moved&&Math.abs(dy)<7) return;
  __touchScroll.moved=true;
  // 一旦开始拖动就作废这次点击，否则松手会被判成点到了模块行/滑条
  S.down[0]=false; S.clicked[0]=false; try{ clearAllDrag(); }catch(_){ S.dragSetting=null; S.pickerDrag=null; }
  const contentH=(typeof catContentH==='function')?catContentH(__touchScroll.i):CAT_H;
  const maxScroll=Math.max(0,contentH-T*2);
  const v=Math.max(0,Math.min(maxScroll,__touchScroll.base-dy));
  cp.scrollEase=v;
  cp.yOffset=v;
});
window.addEventListener('pointerup',e=>{
  __touchScroll=null; __mouseScroll=null;
  const b=e.button===2?1:(e.button===1?2:0);
  if(b!==0&&b!==1&&b!==2){
    /* 某些嵌入环境 pointerup 的 button 为 -1/undefined；只按 b 清会漏掉
     * S.down[0]，按压与拖动会话卡住，滑块下一次就接不住拖动。 */
    S.down=[false,false,false];
    try{ clearAllDrag(); }catch(_){}
    return;
  }
  if(b===1) S.__rightDown=false;
  S.down[b]=false; S.pickerDrag=null;
  if(!S.down[0]&&!S.down[2]){ try{ clearAllDrag(); }catch(_){} }
});
window.addEventListener('pointercancel',()=>{
  __touchScroll=null; __mouseScroll=null;
  S.down=[false,false,false];
  try{ clearAllDrag(); }catch(_){}
});
/* ============ 触屏直通层（Via / 安卓）
 * pointer 事件在 Via 的合成触摸里不可靠：pointerdown 到了、pointerup 常常不来，
 * 结果 S.clicked[0] 永远等不到一次有效点击 —— 这就是"面板能看不能点"。
 * 这里直接用 touch 三件套，按下就把点击打进队列（下一帧被消费），
 * 移动超阈值才算拖动并立刻撤销按压状态，避免松手被误判成点到别的行。
 */
let __tap=null;
let __tclk=[false,false,false];
const __TAP_TOL=8;

function __ftGeom(){
  const g=window.__erosclientFt;
  return (S.open&&g&&g.ready)?g:null;
}

/* ── 触屏（1.9.14 重写）─────────────────────────────────────────────────
 * 旧版三个硬伤：
 *  1) touchstart 就把 __tclk[0] 置真，touchmove 位移不足阈值直接 return，
 *     手指在列表上向下一拖、点击队列还挂着，松手那一帧就是「点一下功能就打开」；
 *  2) touchmove 一超过 8px 立刻把 S.down[0] 置假，而三套主题的拖动滚动都靠
 *     down 驱动（Modern 的 cp.dragging / Fatality 的 FT_STATE.dragging /
 *     Vesper 的 VST.drag），于是整块列表拖不动；
 *  3) 没有长按入口，设置类折叠项在手机端根本点不开。
 * 新版：位移过阈值先撤销点击、保住按压、按当前主题分发滚动；
 *       按住不动 520ms 触发长按（长按后再移动不滚动，防止切开关时列表乱跑）。
 */
const __LONG_MS = 520;
let __longTimer = null;

function __stopLong() {
  if (__longTimer) { clearTimeout(__longTimer); __longTimer = null; }
}
function __cgStyleIdx() {
  try {
    const cg = getMod('ClickGui');
    if (!cg || !cg.settings) return 0;
    const st = cg.settings.find(s => s && s.n === 'Style');
    return (st && typeof st.v === 'number') ? st.v : 0;
  } catch (_) { return 0; }
}
/* 正在调值（滑条 / 取色器 / Vesper 抽屉滑条）时不能抢滚动，否则拖滑条会把列表一起带走 */
function __dragBusy() {
  if (S.dragSetting || S.pickerDrag) return true;
  /* 默认 Fatality 主题的滑条与标题栏窗口拖动挂在 FT_STATE.drag / FT_STATE.winDrag；
   * 旧版漏判它，手指刚拖动数值滑块或拖窗口就被撤销按压、改去滚列表，
   * 表现就是「滑块拖一下就再也拖不动」/「窗口拖不动反而在滚内容」。 */
  try {
    if (typeof FT_STATE !== 'undefined' && FT_STATE &&
        (FT_STATE.drag || FT_STATE.winDrag)) return true;
  } catch (_) {}
  if (typeof window.__erosVsDragBusy === 'function') {
    try { if (window.__erosVsDragBusy()) return true; } catch (_) { }
  }
  if (typeof window.__erosRiseDragBusy === 'function') {
    try { if (window.__erosRiseDragBusy()) return true; } catch (_) { }
  }
  // 四套移植 UI 的滑条/取色器/列拖动：调值或拖列时不能抢滚动
  ['__erosSamDragBusy','__erosMoonDragBusy','__erosKrsDragBusy','__erosAstDragBusy'].forEach(function (k) {
    if (typeof window[k] === 'function') { try { if (window[k]()) S.__skinDragBusy = true; } catch (_) {} }
  });
  if (S.__skinDragBusy) { S.__skinDragBusy = false; return true; }
  return false;
}
/* 统一滚动分派：delta > 0 一律表示「向下浏览」（内容上移、scroll 增大）。
 * 滚轮 / 触屏 / 鼠标拖动先换算成这一语义再进来，彻底消除各主题正负号不一致、
 * 以及 Fatality 滚轮向下被 clamp 到 0、NextGen 无入口导致的「滑不动」。 */
function __scrollDispatch(delta, s) {
  if (!Number.isFinite(delta) || !delta) return;
  const d = delta;
  /* 1.9.18：Config 面板开着时滚动先给它，别让分类卡片跟着滚 */
  if (typeof window.__erosCfgScrollBy === 'function' && window.__erosCfgScrollBy(d)) return;
  const style = __cgStyleIdx();
  if (style === 3) {
    if (typeof window.__erosSamScrollBy === 'function') { window.__erosSamScrollBy(d); return; }
  } else if (style === 4) {
    if (typeof window.__erosMoonScrollBy === 'function') { window.__erosMoonScrollBy(d); return; }
  } else if (style === 5) {
    if (typeof window.__erosKrsScrollBy === 'function') { window.__erosKrsScrollBy(d); return; }
  } else if (style === 6) {
    if (typeof window.__erosAstScrollBy === 'function') { window.__erosAstScrollBy(d); return; }
  } else if (style === 7) {
    if (typeof window.__erosRiseScrollBy === 'function') { window.__erosRiseScrollBy(-d); return; }
  } else if (style === 8) {
    if (typeof window.__erosNextGenScrollBy === 'function') { window.__erosNextGenScrollBy(-d); return; }
  } else if (style === 2) {
    if (typeof window.__erosVsScrollBy === 'function') { window.__erosVsScrollBy(d); return; }
  } else if (style === 1) {
    const g = __ftGeom();
    /* d 已按全局缩放 s 换算成设计增量；这里换回屏幕像素再按 Fatality 自身缩放换算 */
    if (g) { S.__ftScroll = (S.__ftScroll || 0) + d * (s || 1) / (g.win.s || 1); return; }
  }
  // Modern：沿用「在分类卡片内纵向拖动 = 滚动该分类」，统一按增量累加
  const p = __globalFromClient(__tap ? __tap.x : S.mx, __tap ? __tap.y : S.my);
  const cats = S.cats || [];
  let hit = -1;
  for (let i = 0; i < cats.length; i++) {
    const cp = cats[i];
    if (!cp) continue;
    if (p.gx < cp.x - 2 || p.gx > cp.x + CAT_W + 2) continue;
    const contentH = (typeof catContentH === 'function') ? catContentH(i) : CAT_H;
    if (p.gy >= cp.y - 2 && p.gy <= cp.y + contentH + 6) { hit = i; break; }
  }
  if (hit < 0) {
    /* 手机端只有一张满宽卡片：手指落在卡片外的空白区（下方大片空屏 / 侧边留白）
       也该能滚当前分类，否则用起来就是「拖不动」。横向与顶部仍做限制，
       免得在顶部页签条上误滚列表。 */
    try {
      const act = (typeof window.__erosclientActiveCat === 'function') ? window.__erosclientActiveCat() : -1;
      const ac = (act >= 0) ? cats[act] : null;
      if (ac && p.gx >= ac.x - 2 && p.gx <= ac.x + CAT_W + 2 && p.gy >= ac.y - 2) hit = act;
    } catch (_) { }
  }
  if (hit < 0) return;
  const cp = cats[hit];
  if (!__tap) __tap = { x: S.mx, y: S.my, lastY: S.my, moved: true, lock: false, style: style, sol: null };
  if (!__tap.sol || __tap.sol.i !== hit) {
    __tap.sol = {
      i: hit,
      base: cp.scrollEase || 0,
      applied: 0,
      max: (typeof window.__erosMaxScroll === 'function')
        ? window.__erosMaxScroll(hit)
        : Math.max(0, (typeof catContentH === 'function' ? catContentH(hit) : CAT_H) - T * 2)
    };
  }
  __tap.sol.applied += d;
  const v = Math.max(0, Math.min(__tap.sol.max, __tap.sol.base + __tap.sol.applied));
  cp.scrollEase = v; cp.yOffset = v;
}

canvas.addEventListener('touchstart', e => {
  if (!uiShouldShow()) return;
  const t = e.touches && e.touches[0];
  if (!t) return;
  // Samsara TargetHUD 双击复位：面板关闭时独立记点，不依赖 __tap（关闭态不建 __tap）
  if (!S.open && e.touches.length === 1) {
    const now = Date.now();
    if (S.__lastTapAt && now - S.__lastTapAt < 300 &&
        Math.abs(t.clientX - (S.__lastTapX || 0)) < 30 &&
        Math.abs(t.clientY - (S.__lastTapY || 0)) < 30) {
      try { if (typeof window.__erosSamTargetReset === 'function') window.__erosSamTargetReset(); } catch (_) {}
      S.__lastTapAt = 0;
    } else {
      S.__lastTapAt = now; S.__lastTapX = t.clientX; S.__lastTapY = t.clientY;
    }
  }
  // 第二根手指：直接判定为「这一下不是点击」，避免双指时误开模块
  if (e.touches && e.touches.length > 1) {
    __stopLong();
    __tclk[0] = false; __tclk[1] = false; __tclk[2] = false;
    S.down[0] = false;
    // Samsara HUD 双指缩放：记录初始指距，touchmove 里按比值缩放 TargetHUD
    if (e.touches.length >= 2 && !S.open) {
      const a = e.touches[0], b = e.touches[1];
      S.__pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1 };
    }
    if (!__tap) {
      __tap = { x: t.clientX, y: t.clientY, lastY: t.clientY, moved: true, lock: true, style: __cgStyleIdx(), sol: null };
    } else {
      __tap.moved = true; __tap.lock = true;
    }
    return;
  }
  if (!S.open || __tap) return;
  e.preventDefault();
  S.mx = t.clientX; S.my = t.clientY;
  S.down[0] = true;
  __tclk[0] = true; __tclk[1] = false; __tclk[2] = false;
  __tap = { x: t.clientX, y: t.clientY, lastY: t.clientY, moved: false, lock: false, style: __cgStyleIdx(), sol: null };
  __stopLong();
  __longTimer = setTimeout(function () {
    __longTimer = null;
    if (!__tap || __tap.moved || __tap.lock) return;
    __tap.lock = true;
    S.longClick = true;
    S.longClickAt = Date.now();
    __tclk[0] = false; __tclk[1] = false; __tclk[2] = false;   // 长按不吃单击
    try { if (navigator.vibrate) navigator.vibrate(16); } catch (_) { }
  }, __LONG_MS);
}, { passive: false });

window.addEventListener('touchmove', e => {
  // Samsara TargetHUD 双指缩放（面板关闭时，避免与 ClickGUI 滚动冲突）
  if (S.__pinch && e.touches && e.touches.length >= 2) {
    const a = e.touches[0], b = e.touches[1];
    const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1;
    const mul = d / S.__pinch.d;
    if (Math.abs(mul - 1) > 0.02) {
      try { if (typeof window.__erosSamHudScale === 'function') window.__erosSamHudScale(mul); } catch (_) {}
      S.__pinch.d = d;
    }
    e.preventDefault();
    return;
  }
  if (!__tap) return;
  const t = e.touches && e.touches[0];
  if (!t) return;
  const dy = t.clientY - __tap.lastY;
  __tap.lastY = t.clientY;
  S.mx = t.clientX; S.my = t.clientY;
  const total = Math.abs(t.clientX - __tap.x) + Math.abs(t.clientY - __tap.y);
  if (!__tap.moved && total < __TAP_TOL) return;
  if (!S.open) return;
  e.preventDefault();
  if (__tap.lock) return;                 // 长按已触发：只跟位置，不滚动
  __stopLong();
  __tap.moved = true;
  __tclk[0] = false; __tclk[1] = false; __tclk[2] = false;   // 拖过阈值不算点按
  if (__dragBusy()) {
    // 手指按在滑条 / 取色器上：这是调值，按压必须留着，否则手机端滑条只能点不能拖
    S.down[0] = true;
    return;
  }
  // 接管滚动的三种主题都不需要「按住」状态：Modern/Vesper/Fatality 各自算位移，
  // 留着 down 反而会让各主题的拖动逻辑跟我抢滚动量
  S.down[0] = false;
  S.dragSetting = null;
  S.pickerDrag = null;
  const s = Math.max(0.0001, S.inScale * K);
  // 手指向上(dy<0) = 向下浏览：统一取负号
  __scrollDispatch(-dy / s, s);
}, { passive: false });

function __tapEnd() {
  const tap = __tap;
  __stopLong();
  __tap = null;
  S.__pinch = null;
  S.down[0] = false;
  S.pickerDrag = null;
  if (!S.down[2]) { try{ clearAllDrag(); }catch(_){ S.dragSetting = null; } }
  if (!tap) return;
}
canvas.addEventListener('touchend', __tapEnd, { passive: false });
canvas.addEventListener('touchcancel', __tapEnd, { passive: false });

canvas.addEventListener('wheel',e=>{
  if(!uiShouldShow()) return;
  /* 非 Modern 皮肤（Samsara/Moon/Krs/Astolfo/Rise/Vesper/Fatality）面板不在 S.cats 里，
     uiPointerHit 永远为 false，旧版在这里直接 return —— 桌面滚轮对这些主题完全失效。
     改为按当前 Style 走皮肤自己的 scrollBy（与触屏 __scrollDispatch 同一条路径）。
     Modern 仍沿用 S.wheel + uiPointerHit 门，保持「面板外放行页面滚动」的行为。 */
  const style=__cgStyleIdx();
  if(style>0){
    e.preventDefault();
    const s=Math.max(0.0001,S.inScale*K);
    // 滚轮向下(deltaY>0) = 向下浏览：与触屏共用同一增量语义
    __scrollDispatch(e.deltaY / s, s);
    return;
  }
  // 面板外滚动直接放行，让页面自己滚：以前无条件 preventDefault，整个网页被锁住滚不动
  if(!uiPointerHit(e.clientX,e.clientY)&&!S.down[0]) return;
  e.preventDefault();
  const d=e.deltaY;
  S.wheel=d>0?1:(d<0?-1:0);
},{passive:false});

function isTypingEl(el){
  if(!el||el===document.body) return false;
  const t=String(el.tagName||'').toUpperCase();
  return t==='INPUT'||t==='TEXTAREA'||t==='SELECT'||el.isContentEditable===true;
}
window.addEventListener('keydown',e=>{
  // 长按的自动重复一律丢掉：以前按住一下就是几十次 keydown，面板开-关-开-关地闪
  if(e.repeat||e.isComposing) return;
  if(!document.getElementById('erosclient-root')) return;
  const isToggleKey=(e.code==='ShiftRight'||(e.key==='Shift'&&e.location===2));
  if(isToggleKey&&!isTypingEl(document.activeElement)){
    e.preventDefault();
    // 统一走 uiToggle，禁止裸写 S.open：裸写不会同步 data-erosclient-open 和
    // pointer-events，面板关掉之后鼠标还被覆盖层抓着就是这个原因
    // 右 Shift 兼作 ClickGUI 开关（避开游戏 Tab 比分表 / E 交互键）
    if(!S.binding){ uiToggle(); killHint(); }
    return;
  }
  if(e.key==='Escape'){
    e.preventDefault();
    if(S.binding){ S.binding.key=e.key==='Escape'?0:(e.code||e.key); if(window.ErosClient?.saveModuleBind) window.ErosClient.saveModuleBind(S.binding); S.binding=null; return; }
    if(S.bindBool){ S.bindBool.key=e.keyCode===27?0:e.keyCode; S.bindBool=null; return; }
    if(S.picker){ S.picker=null; return; }
    if(S.open){ uiSetOpen(false); return; }
  }
});
window.addEventListener('blur',()=>{ S.down=[false,false,false]; try{ clearAllDrag(); }catch(_){} });

function killHint(){
  if(S.hintKilled) return;
  S.hintKilled=true;
  const h=document.getElementById('hint');
  if(!h) return;
  // 只加 class 不删节点的旧写法会把块状 div 永久留在页面上，这里直接摘掉。
  h.classList.add('gone');
  h.style.display='none';
  h.style.visibility='hidden';
  h.style.pointerEvents='none';
  if(h.parentNode) h.parentNode.removeChild(h);
}
const hintEl=document.getElementById('hint');
if(hintEl){
  // 提示条只在触屏上开放点击（点它开面板）；桌面端必须彻底 none，
  // 否则屏幕底部多出一条整宽、吃鼠标的横条。
  const coarse=matchMedia('(pointer:coarse)').matches;
  hintEl.style.pointerEvents=coarse?'auto':'none';
  if(coarse){ hintEl.addEventListener('click',()=>{ uiToggle(); }); }
  // 触屏上这是唯一的面板入口，不能 11 秒后就删掉（以前删了之后手机上再也打不开）
  if(!coarse) setTimeout(killHint,11000);
}

/* 鼠标畅通看门狗
 * S.open 为真但这一帧没画出来（模块异常、被更高层挡住、画布尺寸为 0），
 * 就立刻把 #erosclient-root 的 pointer-events 收回 none，页面点击/滚动马上恢复。
 * 只有「真画出来了」的 500ms 内才允许覆盖层拦鼠标。
 */
function uiGuardPointer(ts){
  const host=document.getElementById('erosclient-root');
  if(!host) return;
  const show=uiShouldShow();
  /* __drawnAt 未初始化时必须判为「尚未画出」：rAF 的 ts 是页面启动以来的毫秒数，
   * 首 500ms 内 ts-0 < 500 会误放行 pointer-events，哪怕全部模块首帧抛错。 */
  const painted=Number.isFinite(S.__drawnAt)&&(ts-S.__drawnAt)<500&&(ts-S.__drawnAt)>=0;
  const want=(show&&(!S.open||painted))?'auto':'none';
  if(host.style.pointerEvents!==want) host.style.pointerEvents=want;
  if(host.style.display!=='block') host.style.display='block';
}

let lastTs=0;
let lastPaint=0, ftAcc=0, ftN=0;
// 面板关闭时的 HUD 限帧，读数来自 FxQuality 模块的 Idle Fps
const idleFps=()=>{const v=Number(window.EROSCLIENT_IDLE_FPS);return v>=10?Math.min(240,v):30;};
// 主循环保持每帧 rAF：空闲限帧只决定「画不画」，不改变回调频率。
// 曾试过用 setTimeout 代替空闲帧的 rAF，实测会把 60fps 的 HUD 掉到约 38fps，
// 属于用功能换性能，已撤销。
function frame(ts){
  requestAnimationFrame(frame);
  NOW_MS=ts;
  let dt=(ts-lastTs)/1000; lastTs=ts;
  if(!isFinite(dt)||dt<=0) dt=0.016;
  dt=Math.min(dt,0.05);
  /* 面板缩放的看门狗：ClickGui 的 Scale 并进了 K，但设置项变化没有事件，
     不主动重建的话要等 FxQuality 的轮询才生效（而且它可能被关掉）。
     这里每帧比一次，变化才 resize —— 一次浮点比较，可以忽略。 */
  {
    const ks = (typeof uiScaleK === 'function') ? uiScaleK() : 1;
    if (S.__uiScale !== ks) { S.__uiScale = ks; try { resize(); } catch (_) {} }
  }

  const active = S.open || S.hudEditor;
  // 可见性看门狗：谁改了 S.open / S.hudEditor 都由这里把 DOM 状态拉回一致，
  // 保证「面板关掉就一定要把 pointer-events 关掉」，不会把鼠标锁死
  const visKey=(S.open?1:0)|(S.hudEditor?2:0);
  if(S.__visKey!==visKey){ S.__visKey=visKey; uiSyncVisibility(); }

  /* 触摸点击必须在「本帧渲染之前」兑现。
   * 旧代码把 __tclk -> S.clicked 放在渲染之后，于是所有 8 套 ClickGui 主题
   * 第一帧看到的都是 false，第二帧才收到点击：手机上出现整帧延迟，快速连点
   * 还会把两次点击排到相邻两帧，看起来就是「点了没反应 / 要点两下」。
   * 鼠标点击由 pointerdown 直接写 S.clicked，这里只做队列 OR，不能覆盖。 */
  if(__tclk[0]||__tclk[1]||__tclk[2]){
    S.clicked[0]=Boolean(S.clicked[0]||__tclk[0]);
    S.clicked[1]=Boolean(S.clicked[1]||__tclk[1]);
    S.clicked[2]=Boolean(S.clicked[2]||__tclk[2]);
    __tclk[0]=__tclk[1]=__tclk[2]=false;
  }

  // 空闲限帧：面板关着且动画已收敛时，画布刷新压到 Idle Fps，游戏帧不受影响
  const idleGap = 1000/idleFps();
  if (!active && S.ease.p<=0 && ts-lastPaint < idleGap-1.5) { S.clicked[0]=S.clicked[1]=S.clicked[2]=false; S.wheel=0; return; }
  lastPaint = ts;

  // 自适应降档：持续掉帧且面板开着，把画布 DPR 压到 0.75 再观察
  ftAcc += dt*1000; ftN++;
  if (ftN>=90) {
    const avg = ftAcc/ftN;
    ftAcc = 0; ftN = 0;
    // Quality=Auto 时按实测帧时间在满档与半档之间来回切
    if (window.EROSCLIENT_FX_AUTO) {
      const cur = Number(window.EROSCLIENT_FX);
      const lv = isFinite(cur) ? cur : 1;
      if (avg > 26 && lv > 0.5) { window.EROSCLIENT_FX = 0.5; fxFlushCaches(); }
      else if (avg < 19 && lv < 1) { window.EROSCLIENT_FX = 1; fxFlushCaches(); }
    }
    if (!window.EROSCLIENT_NO_AUTODPR) {
      const rawLvl = Number(window.EROSCLIENT_DPR_LEVEL);
      const curLvl = isFinite(rawLvl) && rawLvl > 0 && rawLvl <= 1 ? rawLvl : 1;
      if (avg > 26 && active && curLvl > 0.75) {
        // 掉帧：降一档到 0.75，不连环再降
        window.EROSCLIENT_DPR_LEVEL = 0.75;
        resize();
      } else if (avg < 20 && curLvl < 1) {
        // 帧时间恢复就必须升回满档，否则压下去一次就永久发虚
        window.EROSCLIENT_DPR_LEVEL = 1;
        resize();
      }
    }
  }

  const e=S.ease;
  // easing 的 p 一旦被 NaN 污染（异常 dt / 外部写入），整帧缩放会塌成 NaN，
  // 命中坐标与字号全废。这里兜一次，保证 p 永远有限。
  if(!Number.isFinite(e.p)) e.p=0;
  if(S.open) e.inc(dt*18/10); else e.dec(dt*2*18/10);

  const animMode=(getMod('ClickGui').settings.find(s=>s.n==='Animation')||{v:1}).v;
  let inScale=animMode===1?(S.open?e.outElastic():e.outBack()):clamp(e.outExpo(),0,0.996);
  if(!Number.isFinite(inScale)) inScale=1;
  if(e.p>=1) inScale=0.996;
  S.anim=lerp(0,1,e.outExpo());
  S.inScale=inScale;

  const a=S.anim, s=Math.max(0.0001,inScale*K);
  getMod('ClickGui').on=S.open;

  // 没有任何需要画的东西时整帧跳过：清屏 + 全量重绘在 1080p 下不便宜
  let visible = S.open || S.hudEditor;
  if (!visible) {
    for (const m of MODS) {
      if (m.on && m.onRender) { visible = true; break; }
    }
  }

  if (visible) {
    ctx.clearRect(0,0,W,H);
    /* 逐模块耗时剖析：默认关闭时只多读一个布尔值，零分配、不触碰绘制路径。
       打开后才用 performance.now() 包住每个 onRender，用来定位真正慢的模块。 */
    const prof = window.__erosclientProfile;
    const doProf = !!(prof && prof.on);
    if (doProf && prof.begin) prof.begin();
    // 单个模块抛错不能连累后面的模块，更不能让这一帧画到一半就断
    let rendered=0;
    for (let mi=0; mi<RENDER_MODS.length; mi++) {
      const m = RENDER_MODS[mi];
      try {
        if (doProf) {
          const t0=performance.now();
          m.onRender(dt);
          prof.sample(m.name, performance.now()-t0);
        } else {
          m.onRender(dt);
        }
        rendered++;
      }
      catch (err) {
        const msg = (m && m.name ? m.name : '?') + ': ' + String((err && err.message) || err);
        S.__renderErr = msg;
        if (!S.__renderErrs) S.__renderErrs = [];
        if (S.__renderErrs.length < 12) S.__renderErrs.push(msg);
      }
    }
    if (doProf && prof.end) prof.end();
    /* 看门狗时间戳只在「确实画出了内容」时刷新：若全部模块抛错或画布尺寸为 0，
     * 不刷新 __drawnAt，500ms 后 uiGuardPointer 自动把 pointer-events 收回 none，
     * 页面点击/滚动立即恢复。此前无条件刷新导致看门狗对模块异常完全失效。 */
    if (rendered > 0 && W > 0 && H > 0) S.__drawnAt = ts;
  }

  // 鼠标畅通看门狗：只有这一帧真的把面板画出来了，才允许覆盖层吃鼠标事件
  uiGuardPointer(ts);

  // 点击只在当前帧可见；下一帧开始前由上面的队列块重新装填。
  S.clicked[0]=S.clicked[1]=S.clicked[2]=false;
  S.wheel=0;
  if(!S.down[0]&&!S.down[2]){ try{ clearAllDrag(); }catch(_){ S.dragSetting=null; } }
  S.longClick=false;                 // 长按标记只活一帧，别污染下一帧判定
  try{ if(typeof window.__erosSyncSearch==='function') window.__erosSyncSearch(S.open); }catch(_){}
  for(let mi=0;mi<MODS.length;mi++) MODS[mi].__clicked=false;
}

// 现场自检：控制台执行 __erosclientDiag() 就能看到面板/画质/鼠标状态
window.__erosclientDiag = function(){
  const host=document.getElementById('erosclient-root');
  const fx=getMod('FxQuality');
  const q=fx&&fx.settings?fx.settings.find(s=>s.n==='Quality'):null;
  return {
    open:S.open,
    hudEditor:S.hudEditor,
    drawnAgoMs:Number.isFinite(S.__drawnAt)?Math.round((typeof performance!=='undefined'?performance.now():0)-S.__drawnAt):null,
    pointerEvents:host?host.style.pointerEvents:null,
    display:host?host.style.display:null,
    canvasW:typeof W!=='undefined'?W:null,
    canvasH:typeof H!=='undefined'?H:null,
    qualityIndex:q?q.v:null,
    qualityName:q?q.vals[q.v]:null,
    fxGlobal:window.EROSCLIENT_FX,
    fxAuto:window.EROSCLIENT_FX_AUTO,
    lowEnd:(typeof window.__erosclientPerf==='function')?window.__erosclientPerf():null,
    renderErr:S.__renderErr||null,
    renderErrs:S.__renderErrs||null
  };
};

/* Ctrl/⌘ + F 开关搜索条：PC 端不用去摸右上角那颗按钮 */
window.addEventListener('keydown',e=>{
  if(!(e.ctrlKey||e.metaKey)) return;
  if(!(e.key==='f'||e.key==='F')) return;
  if(!S.open) return;
  e.preventDefault();
  try{ if(typeof window.__erosToggleSearch==='function') window.__erosToggleSearch(); }catch(_){}
},true);





buildModules();
resize();
requestAnimationFrame(frame);

/* ===== js/commands.js ===== */
(() => {
  'use strict';

  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const CONFIG_KEY = 'erosclient.configs';
  const DEFAULT_KEY = 'erosclient.config.default';
  const BIND_KEY = 'erosclient.binds';
  const CONFIG_VERSION = 1;
  const COMMANDS = [
    {
      name: 'help',
      aliases: ['?'],
      description: 'Displays a list of available commands',
      usage: '.help [command]'
    },
    {
      name: 'bind',
      aliases: ['binds', 'keybind', 'b'],
      description: 'Binds a module to a key',
      usage: '.bind [module] [key]'
    },
    {
      name: 'config',
      aliases: ['configs', 'cfg', 'settings', 'c'],
      description: 'Manage configurations',
      usage: '.config <load/save/list/delete/default> [name]'
    },
    {
      name: 'transfer',
      aliases: ['server', 'srv'],
      description: 'Force-connects to a server (ws/wss auto-select)',
      usage: '.transfer ip[:port]'
    }
  ];

  /* 上游 LoHJG/solstice-goldenhour: CustomServer 控制台命令，PotatoEpic 站点不注册 */
  const POTATO = (() => {
    try {
      return window.ErosClientGameId === 'potatoepic' || location.pathname.includes('/potatoepic/');
    } catch (_) { return false; }
  })();

  /* transfer / server 命令已在 COMMANDS 全局注册，PotatoEpic 与非 PotatoEpic 共用同一入口。 */
  const NAMED_KEYS = {
    space: 'Space',
    shift: 'ShiftLeft',
    lshift: 'ShiftLeft',
    rshift: 'ShiftRight',
    ctrl: 'ControlLeft',
    control: 'ControlLeft',
    alt: 'AltLeft',
    tab: 'Tab',
    enter: 'Enter',
    return: 'Enter',
    backspace: 'Backspace',
    delete: 'Delete',
    del: 'Delete',
    insert: 'Insert',
    ins: 'Insert',
    home: 'Home',
    end: 'End',
    pageup: 'PageUp',
    pagedown: 'PageDown',
    up: 'ArrowUp',
    down: 'ArrowDown',
    left: 'ArrowLeft',
    right: 'ArrowRight',
    capslock: 'CapsLock',
    escape: 'Escape',
    esc: 'Escape',
    '`': 'Backquote',
    '-': 'Minus',
    '=': 'Equal',
    '[': 'BracketLeft',
    ']': 'BracketRight',
    '\\': 'Backslash',
    ';': 'Semicolon',
    "'": 'Quote',
    ',': 'Comma',
    '.': 'Period',
    '/': 'Slash'
  };
  const KEY_LABELS = {
    Space: 'Space',
    ShiftLeft: 'Shift',
    ShiftRight: 'RShift',
    ControlLeft: 'Ctrl',
    ControlRight: 'RCtrl',
    AltLeft: 'Alt',
    AltRight: 'RAlt',
    Tab: 'Tab',
    Enter: 'Enter',
    Backspace: 'Backspace',
    Delete: 'Delete',
    Insert: 'Insert',
    Home: 'Home',
    End: 'End',
    PageUp: 'PageUp',
    PageDown: 'PageDown',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
    CapsLock: 'CapsLock',
    Escape: 'Escape',
    Backquote: '`',
    Minus: '-',
    Equal: '=',
    BracketLeft: '[',
    BracketRight: ']',
    Backslash: '\\',
    Semicolon: ';',
    Quote: "'",
    Comma: ',',
    Period: '.',
    Slash: '/'
  };
  const LEGACY_KEYS = {
    27: 'Escape',
    32: 'Space',
    45: 'Insert',
    9: 'Tab',
    13: 'Enter',
    8: 'Backspace',
    46: 'Delete',
    36: 'Home',
    35: 'End',
    33: 'PageUp',
    34: 'PageDown',
    37: 'ArrowLeft',
    38: 'ArrowUp',
    39: 'ArrowRight',
    40: 'ArrowDown',
    16: 'ShiftLeft',
    17: 'ControlLeft',
    18: 'AltLeft'
  };

  let lastLoaded = '';
  let lastTrigger = '';
  let lastTriggerAt = 0;

  function cmdEcho(args, color) {
    try {
      if (typeof window.__erosClientCmdEcho === 'function') {
        window.__erosClientCmdEcho(args.map((a) => (typeof a === 'string' ? a : String(a))).join(' '), color);
      }
    } catch (_) {}
  }

  function log(...args) {
    console.log('%c[ErosClient]', 'color:#ff5fa2;font-weight:bold', ...args);
    cmdEcho(args, '#ff8fc4');
  }

  function warn(...args) {
    console.warn('%c[ErosClient]', 'color:#ffb347;font-weight:bold', ...args);
    cmdEcho(args, '#ffb347');
  }

  function error(...args) {
    console.error('%c[ErosClient]', 'color:#ff4d4d;font-weight:bold', ...args);
    cmdEcho(args, '#ff6b6b');
  }

  function readJson(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key) || 'null') || fallback;
    } catch {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      error(`Failed to write localStorage: ${e.message}`);
      return false;
    }
  }

  /* 纯文本配置键的安全读写：DEFAULT_KEY 等标量键原先直接访问 localStorage，
   * 在隐私模式 / 禁用第三方存储 / 跨域 iframe 下 getItem 会抛 SecurityError，
   * 导致启动路径（1351 行 loadDefaultConfig）整条链崩溃、界面打不开。
   * 统一走 try 兜底：读失败返回默认、写失败静默忽略，绝不让存储异常中断功能。 */
  function readText(key, fallback = '') {
    try {
      const v = localStorage.getItem(key);
      return v === null || v === undefined ? fallback : v;
    } catch (_) {
      return fallback;
    }
  }
  function writeText(key, value) {
    try {
      localStorage.setItem(key, String(value));
      return true;
    } catch (_) {
      return false;
    }
  }
  function removeText(key) {
    try {
      localStorage.removeItem(key);
      return true;
    } catch (_) {
      return false;
    }
  }

  function commandInfo(name) {
    const lower = String(name || '').toLowerCase();
    return COMMANDS.find((command) => command.name === lower || command.aliases.includes(lower));
  }

  function moduleByName(name) {
    const lower = String(name || '').toLowerCase();
    return MODS.find((mod) => mod.name.toLowerCase() === lower) ||
      MODS.find((mod) => mod.nm?.n?.toLowerCase() === lower) ||
      null;
  }

  function normalizeCode(value) {
    if (typeof value === 'string') {
      if (value.startsWith('Key') || value.startsWith('Digit') || value.startsWith('F') ||
          value.startsWith('Arrow') || value.startsWith('Numpad') || KEY_LABELS[value]) {
        return value;
      }
    }

    if (typeof value === 'number') {
      return LEGACY_KEYS[value] || `KeyCode${value}`;
    }

    return String(value || '');
  }

  function keyFromEvent(event) {
    return event.code || normalizeCode(event.keyCode);
  }

  function parseKey(input) {
    if (input === undefined || input === null) {
      return null;
    }

    const raw = String(input).trim();

    if (!raw) {
      return null;
    }

    const lower = raw.toLowerCase();

    if (lower === 'none' || lower === '0') {
      return 0;
    }

    if (NAMED_KEYS[lower]) {
      return NAMED_KEYS[lower];
    }

    if (/^f(?:[1-9]|1[0-9]|2[0-4])$/i.test(raw)) {
      return raw.toUpperCase();
    }

    if (/^key[a-z]$/i.test(raw)) {
      return `Key${raw.slice(-1).toUpperCase()}`;
    }

    if (/^digit[0-9]$/i.test(raw)) {
      return `Digit${raw.slice(-1)}`;
    }

    if (/^numpad[0-9]$/i.test(raw)) {
      return `Numpad${raw.slice(-1)}`;
    }

    if (/^num[0-9]$/i.test(raw)) {
      return `Numpad${raw.slice(-1)}`;
    }

    if (/^[a-z]$/i.test(raw)) {
      return `Key${raw.toUpperCase()}`;
    }

    if (/^[0-9]$/.test(raw)) {
      return `Digit${raw}`;
    }

    return null;
  }

  function keyLabel(key) {
    if (!key || key === 0) {
      return 'None';
    }

    const code = normalizeCode(key);

    if (KEY_LABELS[code]) {
      return KEY_LABELS[code];
    }

    if (code.startsWith('Key') && code.length === 4) {
      return code.slice(3);
    }

    if (code.startsWith('Digit') && code.length === 6) {
      return code.slice(5);
    }

    return code;
  }

  function keyMatches(key, code) {
    if (!key || !code) {
      return false;
    }

    const stored = normalizeCode(key);

    // 右 Shift 已专属 ClickGUI，左右 Shift 必须区分，避免与游戏潜行键互相误触发
    if (stored === 'ShiftLeft' || stored === 'ShiftRight') {
      return code === stored;
    }

    if (stored === 'ControlLeft' || stored === 'ControlRight') {
      return code === 'ControlLeft' || code === 'ControlRight';
    }

    if (stored === 'AltLeft' || stored === 'AltRight') {
      return code === 'AltLeft' || code === 'AltRight';
    }

    return stored === code;
  }

  function saveBinds() {
    const binds = {};

    for (const mod of MODS) {
      if (mod.key) {
        binds[mod.name] = mod.key;
      }
    }

    writeJson(BIND_KEY, binds);
  }

  function loadBinds() {
    const binds = readJson(BIND_KEY, {});

    for (const [name, key] of Object.entries(binds)) {
      const mod = moduleByName(name);

      if (mod) {
        mod.key = key;
      }
    }
  }

  function saveModuleBind(mod) {
    if (mod) {
      saveBinds();
    }
  }

  function triggerBound(code) {
    if (!code || code === 'Tab' || code === 'Escape' || code === 'ShiftRight') {
      return;
    }

    if (S.open || S.hudEditor || S.binding || S.bindBool) {
      return;
    }

    const now = performance.now();

    if (code === lastTrigger && now - lastTriggerAt < 80) {
      return;
    }

    lastTrigger = code;
    lastTriggerAt = now;

    for (const mod of MODS) {
      if (mod.name === 'ClickGui') {
        continue;
      }

      if (keyMatches(mod.key, code)) {
        setModuleOn(mod, !mod.on);
      }
    }
  }

  function commandHelp(name) {
    if (name) {
      const command = commandInfo(name);

      if (!command) {
        error(`The command '${name}' does not exist.`);
        return;
      }

      log(`Command: ${command.name}`);
      log(`- ${command.description}`);
      log(`- Usage: ${command.usage}`);
      log(`- Aliases: ${command.aliases.join(', ') || 'none'}`);
      return;
    }

    console.table(COMMANDS.map((command) => ({
      Command: command.name,
      Aliases: command.aliases.join(', '),
      Description: command.description
    })));
    log('Use help <command> for more information.');
  }

  function commandBind(moduleName, keyName) {
    if (!moduleName) {
      const list = MODS
        .filter((mod) => mod.key)
        .map((mod) => ({
          Module: mod.name,
          Key: keyLabel(mod.key)
        }));

      if (list.length === 0) {
        log('No binds.');
        return;
      }

      console.table(list);
      log('Use bind <module> <key> to bind a module.');
      return;
    }

    const mod = moduleByName(moduleName);

    if (!mod) {
      error(`The module '${moduleName}' does not exist.`);
      return;
    }

    if (keyName === undefined) {
      log(`${mod.name} is currently bound to ${keyLabel(mod.key)}.`);
      return;
    }

    const key = parseKey(keyName);

    if (key === null) {
      error(`Unknown key '${keyName}'.`);
      return;
    }

    mod.key = key;
    saveBinds();
    log(`${mod.name} is now bound to ${keyLabel(key)}.`);
  }

  function readConfigs() {
    const configs = readJson(CONFIG_KEY, {});
    return configs && typeof configs === 'object' ? configs : {};
  }

  function writeConfigs(configs) {
    return writeJson(CONFIG_KEY, configs);
  }

  function serializeModule(mod) {
    return {
      name: mod.name,
      enabled: Boolean(mod.on),
      key: mod.key || 0,
      settings: mod.settings.map((setting) => ({
        name: setting.n,
        type: setting.t,
        value: setting.t === 'c'
          ? (Array.isArray(setting.v) ? setting.v.slice() : setting.v)
          : setting.t === 'e'
            ? (setting.vals?.[setting.v] ?? setting.v)
            : setting.v
      }))
    };
  }

  /* ClickGui 默认主题从 Vesper(v:3) 改为 Fatality(v:1) 的一次性迁移标记。
   * 存档按主题名字符串恢复，老用户的 "Vesper" 会覆盖新默认值；首次加载时把它
   * 纠到 Fatality 并打标，之后完全不干预 —— 用户主动切到任意主题（含 Vesper）
   * 都会保留。localStorage 不可用时视为已迁移，避免反复尝试。 */
  const CG_STYLE_MIG_KEY = 'erosclient.cg.fatality.default';
  function cgStyleMigrated() {
    try { return localStorage.getItem(CG_STYLE_MIG_KEY) === '1'; } catch (_) { return true; }
  }
  function markCgStyleMigrated() {
    try { localStorage.setItem(CG_STYLE_MIG_KEY, '1'); } catch (_) {}
  }

  function applySetting(setting, entry, modName) {
    if (!setting || !entry) {
      return;
    }

    if (setting.t === 'e') {
      let index = Number(entry.value);

      if (typeof entry.value === 'string' && Array.isArray(setting.vals)) {
        index = setting.vals.indexOf(entry.value);
        /* 历史默认主题 Vesper → Fatality：仅首次加载、仅 ClickGui Style、仅当读到
         * 的正是历史默认 "Vesper" 时迁移；用户自选的其他主题一律原样恢复。 */
        if (modName === 'ClickGui' && setting.n === 'Style'
          && index >= 0 && setting.vals[index] === 'Vesper' && !cgStyleMigrated()) {
          const fi = setting.vals.indexOf('Fatality');
          if (fi >= 0) index = fi;
          markCgStyleMigrated();
        }
      }

      if (Number.isInteger(index) && index >= 0 && index < setting.vals.length) {
        setting.v = index;
      }
    } else if (setting.t === 'b') {
      setting.v = entry.value ? 1 : 0;
      setting.bs = setting.v;
    } else if (setting.t === 'n') {
      const value = Number(entry.value);

      if (Number.isFinite(value)) {
        setting.v = value;
      }
    } else if (setting.t === 'c') {
      if (Array.isArray(entry.value)) {
        setting.v = entry.value.slice();
      }
    }
  }

  function applyConfig(config, quiet = false) {
    if (!config || !Array.isArray(config.modules)) {
      error('Invalid configuration.');
      return false;
    }

    for (const entry of config.modules) {
      const mod = moduleByName(entry.name);

      if (!mod) {
        continue;
      }

      if (Array.isArray(entry.settings)) {
        for (const stored of entry.settings) {
          applySetting(mod.settings.find((setting) => setting.n === stored.name), stored, mod.name);
        }
      }

      if (entry.key !== undefined) {
        mod.key = entry.key;
      }

      if (mod.name !== 'ClickGui') {
        setModuleOn(mod, Boolean(entry.enabled));
      }
    }

    saveBinds();

    return true;
  }

  function loadConfig(name, quiet = false) {
    const configs = readConfigs();
    const config = configs[name];

    if (!config) {
      error(`The configuration '${name}' does not exist.`);
      return false;
    }

    if (!applyConfig(config, quiet)) {
      return false;
    }

    lastLoaded = name;

    if (!quiet) {
      log(`Loaded configuration ${name}.`);
    }

    return true;
  }

  function saveConfig(name, overwrite = false, quiet = false) {
    const target = String(name || lastLoaded || '').trim();

    if (!target) {
      error('No configuration name provided and no configuration loaded.');
      return false;
    }

    const configs = readConfigs();

    if (configs[target] && lastLoaded !== target && !overwrite) {
      warn(`Configuration '${target}' already exists. Use config save ${target} overwrite.`);
      return false;
    }

    configs[target] = {
      version: CONFIG_VERSION,
      name: target,
      savedAt: Date.now(),
      modules: MODS.map(serializeModule)
    };

    if (!writeConfigs(configs)) {
      return false;
    }

    lastLoaded = target;

    if (!quiet) {
      log(`Saved configuration ${target}.`);
    }

    return true;
  }

  function listConfigs() {
    const configs = readConfigs();
    const names = Object.keys(configs).sort();
    const defaultName = readText(DEFAULT_KEY);

    if (names.length === 0) {
      log('No configurations.');
      return;
    }

    console.table(names.map((name) => ({
      Name: name,
      Default: name === defaultName ? 'yes' : '',
      Saved: new Date(configs[name].savedAt || 0).toLocaleString()
    })));
  }

  function deleteConfig(name) {
    const configs = readConfigs();

    if (!configs[name]) {
      error(`The configuration '${name}' does not exist.`);
      return;
    }

    delete configs[name];
    writeConfigs(configs);

    if (readText(DEFAULT_KEY) === name) {
      removeText(DEFAULT_KEY);
    }

    log(`Deleted configuration ${name}.`);
  }

  function setDefaultConfig(name) {
    if (!name) {
      removeText(DEFAULT_KEY);
      log('Cleared the default configuration.');
      return;
    }

    if (!readConfigs()[name]) {
      error(`The configuration '${name}' does not exist.`);
      return;
    }

    writeText(DEFAULT_KEY, name);
    log(`Set the default configuration to ${name}.`);
  }

  function commandConfig(action, name, extra) {
    if (!action) {
      error(COMMANDS.find((command) => command.name === 'config').usage);
      return;
    }

    const verb = String(action).toLowerCase();

    if (verb === 'load' || verb === 'l') {
      if (!name) {
        error('Usage: config load <name>');
        return;
      }

      loadConfig(name);
    } else if (verb === 'save' || verb === 's') {
      saveConfig(name, extra === 'overwrite');
    } else if (verb === 'list') {
      listConfigs();
    } else if (verb === 'delete' || verb === 'del') {
      if (!name) {
        error('Usage: config delete <name>');
        return;
      }

      deleteConfig(name);
    } else if (verb === 'default' || verb === 'd') {
      setDefaultConfig(name);
    } else {
      error(COMMANDS.find((command) => command.name === 'config').usage);
    }
  }

  function parseLine(line) {
    let text = String(line || '').trim();

    if (text.startsWith('.')) {
      text = text.slice(1);
    }

    const parts = [];
    const pattern = /"([^"]*)"|'([^']*)'|(\S+)/g;
    let match;

    while ((match = pattern.exec(text))) {
      parts.push(match[1] ?? match[2] ?? match[3]);
    }

    return parts;
  }

  function commandServer(address) {
    if (!address) {
      const current = window.ErosClientCustomServer?.current?.();
      if (current) {
        log(`CustomServer: ${current.mode}${current.target ? ` · ${current.target}` : ''}`);
      } else {
        error('CustomServer is not loaded.');
      }
      return;
    }

    try {
      const target = window.ErosClientCustomServer?.set(address);
      if (!target) throw new Error('CustomServer is not loaded.');
      log(`CustomServer set to ${target} (Custom mode).`);
    } catch (cause) {
      error(cause.message || String(cause));
    }
  }

  function execute(line) {
    const parts = parseLine(line);

    if (parts.length === 0) {
      return;
    }

    const command = commandInfo(parts[0]);

    if (!command) {
      error(`The command '${parts[0]}' does not exist.`);
      return;
    }

    if (command.name === 'help') {
      commandHelp(parts[1]);
    } else if (command.name === 'bind') {
      commandBind(parts[1], parts[2]);
    } else if (command.name === 'config') {
      commandConfig(parts[1], parts[2], parts[3]);
    } else if (command.name === 'server' || command.name === 'transfer') {
      commandServer(parts.slice(1).join(' '));
    }
  }

  function isGameSource(source) {
    for (const frame of document.querySelectorAll('iframe')) {
      if (
        ErosClientGames.isGameFrame(frame) &&
        frame.contentWindow === source
      ) {
        return true;
      }
    }

    return false;
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat || S.open || S.hudEditor || S.binding || S.bindBool) {
      return;
    }

    const target = event.target;

    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
    ) {
      return;
    }

    triggerBound(keyFromEvent(event));
  }, true);

  window.addEventListener('message', (event) => {
    if (event.origin !== GAME_ORIGIN || !isGameSource(event.source)) {
      return;
    }

    const data = event.data;

    if (data?.channel === 'erosclient-key' && data.type === 'down') {
      triggerBound(normalizeCode(data.code || data.key));
    }
  });

  loadBinds();

  const defaultConfig = readText(DEFAULT_KEY);

  if (defaultConfig && readConfigs()[defaultConfig]) {
    loadConfig(defaultConfig, true);
  }

  window.ErosClient = {
    help: commandHelp,
    bind: commandBind,
    config: commandConfig,
    server: commandServer,
    execute,
    saveModuleBind,
    commands: COMMANDS.map((command) => command.name)
  };
  window.sol = execute;
  /* Rise-PotatoEpic 命令族兼容：上游把控制台前缀从 sol 改为 Rise，
   * 这里挂同一执行入口，Rise("help") / Rise("bind Aura R") 与 sol(...) 等价。 */
  try { window.Rise = execute; } catch (_) {}

  /* 点号命令桥（对应上游 r3.0.1「快捷命令通过 . 呼出」）：
   * 游戏聊天输入 .help / .bind ... 回车时由游戏侧拦截并投递 type:'run'，
   * 这里调用 execute() 并把 log/error 回显到游戏聊天。 */
  window.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || typeof data !== 'object' || data.channel !== 'erosclient-cmd') return;
    if (data.type !== 'run') return;
    const target = event.source === window ? '*' : GAME_ORIGIN;
    window.__erosClientCmdEcho = (text, color) => {
      try {
        const w = event.source && event.source.postMessage ? event.source : window;
        w.postMessage({ channel: 'erosclient-cmd', type: 'echo', text: String(text).slice(0, 400), color }, target);
      } catch (_) {}
    };
    try { execute(data.line); }
    finally { window.__erosClientCmdEcho = null; }
  });

  if (!POTATO) {
    window.ErosClient.server = commandServer;
    if (typeof window.server === 'undefined') {
      window.server = commandServer;
    }
  }

  if (typeof window.help === 'undefined') {
    window.help = commandHelp;
  }

  if (typeof window.bind === 'undefined') {
    window.bind = commandBind;
  }

  if (typeof window.config === 'undefined') {
    window.config = commandConfig;
  }

  if (!window.__erosclientConsoleHint) {
    window.__erosclientConsoleHint = true;
    console.log(
      POTATO
        ? '%c[ErosClient]%c Console commands: sol("help") / Rise("help") | sol("bind Aura R") | sol("config save main")'
        : '%c[ErosClient]%c Console commands: sol("help") / Rise("help") | sol("bind Aura R") | sol("config save main") | sol("server ip:port")',
      'color:#ff5fa2;font-weight:bold',
      'color:inherit'
    );
  }
})();

;try{window.__SX_SEGS.push('ui/main.js')}catch(_){}

;window.__SXSEG='ext/ui-bridge.js';

/* 本文件由以下单元合并而成（构建顺序即下列顺序，与 1.9.28 前的分段构建完全一致）：
 *   - extension/page.js
 *   - extension/panel-bridge.js
 *   - extension/action-bridge.js
 *
 * 合并只为减少文件数；各单元仍是独立 IIFE，互不共享变量作用域。
 */

/* ===== extension/page.js ===== */
(() => {
  'use strict';

  const host = document.getElementById('erosclient-root');

  if (!host || typeof S === 'undefined') {
    return;
  }

  const EVENTS = {
    open: 'erosclient:ui:open',
    close: 'erosclient:ui:close',
    toggle: 'erosclient:ui:toggle'
  };

  /* 真正的状态切换与 DOM 同步都在 js/core.js：
   *   uiSetOpen(next) / uiToggle() / uiSyncVisibility()
   * 这里只做事件路由，不再自己维护一份 visible 状态，
   * 避免出现「page.js 认为已关闭、S.open 还是 true」这类分叉。
   */
  const sync = typeof uiSyncVisibility === 'function' ? uiSyncVisibility : () => {};
  const setOpen = typeof uiSetOpen === 'function'
    ? uiSetOpen
    : (open) => { S.open = Boolean(open); };
  const toggle = typeof uiToggle === 'function'
    ? uiToggle
    : () => setOpen(!S.open);

  setOpen(false);
  sync();

  document.addEventListener(EVENTS.open, () => setOpen(true));
  document.addEventListener(EVENTS.close, () => setOpen(false));
  document.addEventListener(EVENTS.toggle, () => toggle());
  document.addEventListener('erosclient:hud-editor', () => sync());

  window.addEventListener('erosclient:key', (event) => {
    const detail = event.detail;

    if (!detail) {
      return;
    }

    if (detail.key === 'ShiftRight') {
      if (!S.binding && !S.bindBool) {
        toggle();
      }

      detail.handled = true;
      return;
    }

    if (detail.key === 'Escape') {
      if (S.binding) {
        const mod = S.binding;
        mod.key = 0;
        window.ErosClient?.saveModuleBind?.(mod);
        S.binding = null;
        detail.handled = true;
        return;
      }

      if (S.bindBool) {
        S.bindBool.key = detail.keyCode === 27 ? 0 : detail.keyCode;
        S.bindBool = null;
        detail.handled = true;
        return;
      }

      if (S.picker) {
        S.picker = null;
        detail.handled = true;
        return;
      }

      if (S.open) {
        setOpen(false);
        detail.handled = true;
      }
    }
  });

  // 对外统一入口，任何模块想开关面板都走这里
  window.ErosClientUI = {
    get open() { return Boolean(S.open); },
    set open(v) { setOpen(v); },
    toggle,
    sync
  };
})();

/* ===== extension/panel-bridge.js ===== */
/*
 * 面板 → 游戏 配置桥
 *
 * 面板那套是原版 ErosClient 的 Canvas GUI，模块实体都在 MODS 里（43 个 kit 模块
 * 加 19 个独立模块）。这里统一拍平成 { 模块id: { on, ...设置 } } 发给游戏 iframe，
 * 游戏侧 erosclient-game.js 的 applyConfig 直接吃批量格式。
 */
(() => {
  'use strict';

  const CHANNEL = 'erosclient-config';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';

  if (window.__erosclientBridge) {
    return;
  }

  window.__erosclientBridge = true;

  function camel(text) {
    return String(text)
      .replace(/[^A-Za-z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : ''))
      .replace(/^[A-Z]/, (c) => c.toLowerCase());
  }

  /* 与 module-kit.findGameFrame() 对齐：userscript 直接注入游戏页（@match 就是
   * /toy/potatoepic/*）时页面上根本没有子 iframe，旧版这里只会 return null，
   * push() 于是永远不发配置 —— UI 点了开关，游戏侧 S[mod].on 纹丝不动，
   * 表现就是「油猴脚本版无法开关模块」。当前窗即游戏页时目标就是 window 自己，
   * postMessage 用 '*'（同窗自发自收，游戏侧 erosclient-game.js 的 message
   * 监听会接住），与 module-kit 的自发自收分支完全一致。 */
  function gameFrame() {
    try {
      if (typeof ErosClientGames !== 'undefined'
        && ErosClientGames.isGameFrameLocation(location)) {
        return { contentWindow: window };
      }
    } catch {

    }

    // 兜底：某些油猴注入点 ErosClientGames 尚未就绪，但地址本身就是游戏页
    try {
      const u = new URL(location.href);
      if (u.origin === GAME_ORIGIN && u.pathname.indexOf('/toy/potatoepic/') === 0) {
        return { contentWindow: window };
      }
    } catch {

    }

    for (const frame of document.querySelectorAll('iframe')) {
      try {
        const u = new URL(frame.src, location.href);

        if (u.origin === GAME_ORIGIN && u.pathname.indexOf('/toy/potatoepic/') === 0) {
          return frame;
        }
      } catch {

      }
    }

    return null;
  }

  /** 同窗自发自收不能用 GAME_ORIGIN 当 targetOrigin（源不匹配会被丢弃）。 */
  function frameOrigin(frame) {
    return frame && frame.contentWindow === window ? '*' : GAME_ORIGIN;
  }

  // 模块名归一化后与游戏侧历史读取的 id 不一致时，用别名补齐，避免开关和设置读不到。
  const LEGACY_ID = {
    anticheatdetecter: 'antidetect',
    midclickaction: 'midclick',
    autopearl: 'autopeal',
    killsound: 'killsuit',
    unlock: 'cosmetic',
    thirdperson: 'thirdpersonview',
    bullettracers: 'tracers',
    // 1.9.28 合并：旧配置键仍然打到合并后的模块上，避免升级后开关"回弹"
    esp: 'esp2d',
    targethud: ['targethud2', 'targetinfo'],
    reach: 'reachextend',
    sessioninfo: 'sessiontimer',
    // 面板名 LowAmmoAlert，游戏侧读 lowammo —— 缺这条别名时开关/设置永远吃默认值
    lowammoalert: 'lowammo'
  };

  /**
   * 枚举项在面板里存的是值字符串（'Off' / 'Team'），Number() 一转就是 NaN，
   * JSON 序列化后变 null；游戏侧 Number(null) 又是 0。
   * 结果就是所有枚举型设置静默坍到第 0 项 —— Ally Filter 无论如何都等于 Off，
   * AimBot / KillAura 把队友一起锁死。枚举一律按下标下发，游戏侧只认数字。
   */
  function enumIndex(st) {
    const vals = Array.isArray(st.vals) ? st.vals : null;
    const raw = st.v;

    if (!vals || !vals.length) {
      const n0 = Number(raw);
      return Number.isFinite(n0) ? n0 : 0;
    }

    const top = vals.length - 1;

    if (typeof raw === 'number' && Number.isFinite(raw)) {
      return Math.max(0, Math.min(top, Math.round(raw)));
    }

    const str = String(raw);

    for (let i = 0; i < vals.length; i += 1) {
      if (String(vals[i]) === str) {
        return i;
      }
    }

    const low = str.toLowerCase();

    for (let i = 0; i < vals.length; i += 1) {
      if (String(vals[i]).toLowerCase() === low) {
        return i;
      }
    }

    const n1 = Number(str);

    return Number.isFinite(n1) ? Math.max(0, Math.min(top, Math.round(n1))) : 0;
  }

  function snapshot() {
    if (typeof MODS === 'undefined' || !Array.isArray(MODS)) {
      return null;
    }

    const map = Object.create(null);

    for (const mod of MODS) {
      const id = String(mod.name).toLowerCase().replace(/[^a-z0-9]/g, '');
      const row = { on: Boolean(mod.on) };

      for (const st of mod.settings || []) {
        if (st.n === 'Visible') {
          continue;
        }

        const key = st.k || camel(st.n);

        if (st.t === 'b') {
          row[key] = Boolean(st.v);
        } else if (st.t === 'e') {
          row[key] = enumIndex(st);
        } else {
          const n = Number(st.v);
          row[key] = Number.isFinite(n) ? n : 0;
        }
      }

      map[id] = row;

      const alias = LEGACY_ID[id];

      if (alias) {
        for (const a of [].concat(alias)) {
          map[a] = row;
        }
      }
    }

    return map;
  }

  function exitFullscreen() {
    const frame = gameFrame();

    if (!frame) {
      return;
    }

    try {
      frame.contentWindow.postMessage({ channel: CHANNEL, type: 'exit-fullscreen' }, frameOrigin(frame));
    } catch {

    }
  }

  let last = '';
  let lastOpen = null;
  /* 心跳重发：与 module-kit 的 HEARTBEAT_MS 对齐。
     旧版只在 payload 变化时 postMessage；油猴脚本直接注入游戏页时，
     若游戏侧 message 监听还没注册，首条 config 发出即丢，之后 payload 不变
     就再也不发 —— UI 开关游戏侧永远收不到。每 1s 强制重发一次兜底。 */
  const HEARTBEAT_MS = 1000;
  let lastBeat = 0;

  function push() {
    const frame = gameFrame();

    if (!frame) {
      return;
    }

    if (typeof S !== 'undefined' && S.open !== lastOpen) {
      lastOpen = S.open;

      if (S.open) {
        exitFullscreen();
        last = '';
      }
    }

    const map = snapshot();

    if (!map) {
      return;
    }

    const payload = JSON.stringify(map);
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const beat = now - lastBeat > HEARTBEAT_MS;

    if (beat) {
      lastBeat = now;
    }

    if (!beat && payload === last) {
      return;
    }

    last = payload;

    try {
      frame.contentWindow.postMessage({ channel: CHANNEL, type: 'config', map }, frameOrigin(frame));
    } catch {

    }
  }

  setInterval(push, 300);
})();

/* ===== extension/action-bridge.js ===== */
// ErosClient 360 桥接：把扩展后台的 runtime 消息转成 UI 层可识别的 DOM 事件。
// 运行世界：ISOLATED（与 page.js 同世界，因此可直接派发 document 事件）。
(() => {
  'use strict';
  if (window.__erosclientActionBridge) return;
  window.__erosclientActionBridge = true;

  function fire(name) {
    try {
      document.dispatchEvent(new CustomEvent(name, { bubbles: false }));
    } catch (e) {
      const ev = document.createEvent('Event');
      ev.initEvent(name, false, false);
      document.dispatchEvent(ev);
    }
  }

  const onMessage = (msg) => {
    if (!msg || msg.channel !== 'erosclient') return;
    if (msg.type === 'erosclient/ui/toggle') fire('erosclient:ui:toggle');
    else if (msg.type === 'erosclient/ui/open') fire('erosclient:ui:open');
    else if (msg.type === 'erosclient/ui/close') fire('erosclient:ui:close');
  };

  try {
    if (typeof browser !== 'undefined' && browser.runtime && browser.runtime.onMessage) {
      browser.runtime.onMessage.addListener(onMessage);
    } else if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener(onMessage);
    }
  } catch (e) {}

  // 快捷键兜底：Ctrl+Shift+Y 与图标点击等效（360 工具栏图标被折叠时可用）
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && (e.key === 'Y' || e.key === 'y' || e.keyCode === 89)) {
      fire('erosclient:ui:toggle');
    }
  }, true);
})();

;try{window.__SX_SEGS.push('ext/ui-bridge.js')}catch(_){}
