;window.__SXSEG='mods/visual.js';

/* 本文件由以下单元合并而成（构建顺序即下列顺序，与 1.9.28 前的分段构建完全一致）：
 *   - modules/Visual/Interface.js
 *   - modules/Visual/ClickGui.js
 *   - modules/Visual/ClickGuiFatality.js
 *   - modules/Visual/ClickGuiVesper.js
 *   - modules/Visual/Watermark.js
 *   - modules/Visual/MusicPlayer.js
 *   - modules/Visual/DynamicIsland.js
 *   - modules/Visual/FxQuality.js
 *   - modules/Visual/HudEditor.js
 *   - modules/Visual/Arraylist.js
 *   - modules/Visual/Hud.js
 *   - modules/Visual/Hud2.js
 *   - modules/Visual/Overlay.js
 *   - modules/Visual/Keystrokes.js
 *   - modules/Visual/Notifications.js
 *   - modules/Visual/BulletTracers.js
 *
 * 合并只为减少文件数；各单元仍是独立 IIFE，互不共享变量作用域。
 */

/* ===== modules/Visual/Interface.js ===== */
try{
/* ===== 全中文显示名映射（不碰内部 id / 存储键）=====
 * 只用于"给人看的"地方：ArrayList、GUI 卡片、灵动岛通知、绑定提示。
 * 内部契约一律继续用 m.name / nm.l，故存档、过滤、搜索键不变。
 * 中文无大小写，namingStyle 的 lower 分支对中文不再生效（这是显示层语义）。
 */
const CN_MODS={
  ACEvasion:'反作弊规避',ACFortify:'反作弊加固','Aim Info':'瞄准信息',AimAssist:'瞄准辅助',
  AimBot:'自动瞄准',AirJump:'空中跳跃',AirSpeed:'空中加速',AmmoHUD:'弹药显示',
  'Anti-CheatDetecter':'反作弊检测',AntiAFK:'防挂机',AntiAim:'反向瞄准',AntiBot:'反机器人',
  AntiVoid:'防虚空',Armor:'护甲显示',ArmorSwap:'护甲切换',Arraylist:'模块列表',Aura:'光环',
  AutoArmor:'自动穿甲',AutoCheckin:'自动签到',AutoClicker:'自动点击',AutoDisconnect:'自动断线',
  AutoDodge:'自动闪避',AutoEat:'自动进食',AutoEquip:'自动装备',AutoFire:'自动开火',
  AutoFish:'自动钓鱼',AutoGapple:'自动金苹果',AutoJump:'自动跳跃',AutoLight:'自动照明',
  AutoLook:'自动看向',AutoPearl:'自动珍珠',AutoQueue:'自动排队',AutoReport:'自动举报',
  AutoRespawn:'自动重生',AutoSort:'自动整理',AutoSwitch:'自动切换',AutoSword:'自动换剑',
  AutoTool:'自动工具',AutoTotem:'自动图腾',AutoTrade:'自动交易',AutoWalk:'自动行走',
  BackTrack:'回溯',BHop:'连跳',BlockHighlight:'方块高亮',BombTimer:'炸弹计时',
  Breadcrumbs:'足迹',BreakBoost:'破坏加速',BulletPredict:'弹道预测',BulletTracers:'子弹轨迹',
  Celestial:'天体',ChestStealer:'箱子窃取',ClickGui:'点击界面',Combo:'连击',Compass:'指南针',
  Coordinates:'坐标',Cosmetic:'装饰',CPS:'CPS 显示',CreativeInv:'创造背包',CritAura:'暴击光环',
  Criticals:'暴击',Crosshair:'准星',CrosshairInfo:'准星信息',CrouchShot:'蹲伏射击',
  CustomName:'自定义名称',CustomServer:'自定义服务器',DamageBoost:'伤害增强',
  DamageIndicator:'伤害指示',DamageNumbers:'伤害数字',DeathCam:'死亡视角',DeathMarker:'死亡标记',
  Derp:'抽风',DeviceSpoof:'设备伪装','Direction Arrow':'方向箭头',Disaber:'缴械',
  DragonStatus:'巨龙状态',DynamicIsland:'灵动岛',EconAssist:'经济辅助',Effects:'药水效果',
  ESP:'透视',Example:'示例',Fard:'丢弃物',FastFall:'快速下落',FastPlace:'快速放置',
  FastReload:'快速装填',FastShot:'快速射击',FastStop:'急停',Fly:'飞行',ForwardTrack:'前置追踪',
  FovCircle:'视场圈',FPS:'帧率显示','FPS Graph':'帧率图表',FreeCam:'自由视角',Friends:'好友',
  FxQuality:'画质',GodMode:'上帝模式',GunInfo:'枪械信息',GunTweaks:'枪械调整',
  HeadCircle:'头部圈',HeadHide:'隐藏头部',Health:'血量显示',HealthText:'血量文字',
  'Held Item':'手持物品',HitBox:'命中盒',HitLog:'命中记录',HitMarker:'命中标记',
  HitRate:'命中率',Hitscan:'瞬时命中',HitSelect:'命中选择',HitSound:'命中音效',
  HudEditor:'界面编辑器',InfAmmo:'无限弹药',InfiniteAura:'无限光环',InfoHud:'信息面板',
  Interface:'界面',InventoryMove:'背包移动',ItemESP:'物品透视',ItemInfo:'物品信息',
  KeyStats:'按键统计',Keystrokes:'按键显示',KillFeed:'击杀提示',KillSound:'击杀音效',
  KillAura:'自动攻击',CookieLogin:'Cookie 登录',TEST:'测试模块',TargetHUD:'目标信息','Rise TargetHUD':'Rise 目标信息',
  '2D ESP':'二维透视','BPS Counter':'每秒点击',
  'Target Info':'目标详情',Chat:'自定义聊天','VL Tracker':'完整性追踪','Possessed AI':'附身 AI','P2P Exploit':'P2P 协议增强','Net Sniffer':'网络嗅探',
  KillSuit:'击杀套装',LevelInfo:'等级信息',LoginSpoof:'登录伪装',LongJump:'长跳',
  LowAmmoAlert:'低弹药提醒',LowEndBoost:'性能探针',Memory:'内存显示','MidClick Action':'中键动作',
  MobAlert:'生物提醒',MobAura:'生物光环',ModBridge:'模块桥',Moonwalk:'月球漫步',
  MultiAura:'多重光环',Music:'音乐',MusicPlayer:'音乐播放器',NadePreview:'投掷物预览',
  NadeTimer:'手雷计时',Nametags:'名牌','Net Graph':'网络图表','No Rotate':'禁止旋转',
  NoAttackCooldown:'无视攻击冷却',NoFall:'防摔',NoHunger:'无饥饿',NoJumpDelay:'无跳跃延迟',
  NoPacket:'无封包',NoRecoil:'无后坐力',NoSlowdown:'无减速',NoSpread:'无散射',
  NoSwimDown:'不下沉',Notifications:'通知',Nuker:'挖掘机',Nursultan:'努尔苏丹',
  Offscreen:'离屏渲染',OneShot:'一击必杀',OpsgDiag:'签名诊断',Optimize:'优化',
  OreScanner:'矿石扫描',Penetration:'穿透',PerfGuard:'性能守卫',Phase:'穿墙',Ping:'延迟显示',
  'Player Count':'玩家数量','Player List':'玩家列表',PortalTracker:'传送门追踪',
  PredictImpact:'落点预测',Radar:'雷达',RaidAlert:'突袭提醒',RangeRing:'距离环',
  RapidFire:'快速连发',Reach:'攻击距离',RecoilControl:'后坐力控制',ReverseStep:'反向台阶',
  SafeWalk:'安全行走',Scaffold:'搭桥',ScopeAlert:'瞄准镜提醒',Score:'计分板',
  'Server Info':'服务器信息',ServerScope:'服务器范围',ServerSneak:'服务器潜行',
  SessionInfo:'会话信息',ShotTrace:'弹道轨迹',SilentAim:'静默瞄准',Skeleton:'骨骼透视',
  Slide:'滑铲',Smooth:'平滑',SpawnerESP:'刷怪笼透视',Spectate:'旁观',Speed:'速度',
  'Speed Meter':'速度计',SpreadGate:'散布闸门',Sprint:'疾跑',SprintJump:'疾跑跳',
  StaffAlert:'管理提醒',StepUp:'自动上台阶',StopOnShoot:'射击急停',Strafe:'侧移',
  Surround:'环绕',TargetHUD:'目标信息','Rise TargetHUD':'Rise 目标信息','Target Info':'目标详情','P2P Exploit':'P2P 协议增强','Net Sniffer':'网络嗅探',TargetStrafe:'目标绕圈',TargetSwitch:'目标切换',
  TeamPanel:'队伍面板',Teams:'队伍',ThirdPersonView:'第三人称',Timer:'计时器',
  ToggleSounds:'切换音效',Tracers:'追踪线',TriggerBot:'自动扳机',UIDSpoof:'UID 伪装',
  UnLock:'解锁',Velocity:'速度控制',ViewCone:'视野锥',ViewLock:'视角锁定',
  Wallbang:'穿墙射击',WallRun:'爬墙',Watermark:'水印',WaterWalk:'水上行走',
  'Windows Background':'窗口背景','World Time':'世界时间'
};
const CN_CATS={Combat:'战斗',Movement:'移动',Player:'玩家',Visual:'视觉',Misc:'杂项',Sandbox:'沙盒',Client:'客户端'};
function cnNorm(s){ return String(s==null?'':s).toLowerCase().replace(/[\s_\-.]/g,''); }
const CN_MODS_N=Object.create(null);
for (const _k in CN_MODS) if (Object.prototype.hasOwnProperty.call(CN_MODS,_k)) CN_MODS_N[cnNorm(_k)]=CN_MODS[_k];
window.__erosclientCatCN=(en)=>CN_CATS[en]||en;
window.__erosclientModCN=(name)=>CN_MODS_N[cnNorm(name)]||'';

function modName(m){
  if(!m) return '';
  const key=m.name||(m.nm&&m.nm.n);
  const cn=CN_MODS_N[cnNorm(key)];
  if(cn) return cn;                          // 命中中文表：所有显示面统一中文
  if(!m.nm) return String(m.name||'');       // 少数运行期对象没有 nm 描述，这里兜底，避免整帧名字渲染崩掉
  const st=namingStyle();
  const k=['l','ls','n','ns'][st]||'ns';
  let v=m.nm[k]||m.nm.ns||m.name;
  if(st<=1) v=v.toLowerCase();
  return v;
}

const THEMES={
  Trans:[[91,206,250],[245,169,184],[255,255,255],[245,169,184]],
  Rainbow:[],
  Bubblegum:[[255,99,202],[255,195,195],[146,245,255],[249,255,148],[135,255,176]],
  Watermelon:[[255,70,70],[139,0,0],[144,238,144],[34,139,34],[204,255,204]],
  Sunset:[[213,32,0],[239,118,39],[255,154,86],[255,255,255],[209,98,164],[181,86,144]],
  Poison:[[115,222,70],[67,201,89],[41,230,94],[12,210,83],[87,211,72],[57,210,124]],
  Custom:[]
};
const THEME_NAMES=["Trans","Rainbow","Bubblegum","Watermelon","Sunset","Poison","Custom"];

function iSet(n){const im=BY_NAME['Interface'];return im&&im.settings.find(s=>s.n===n);}

function namingStyle(){const s=iSet('Naming');return s? s.v:3;}
function themeName(){const s=iSet('Theme');return s? THEME_NAMES[s.v]||'Sunset':'Sunset';}
function colorSpeed(){const s=iSet('Color Speed');return s? s.v:3;}
function saturation(){const s=iSet('Saturation');return s? s.v:1;}
function customColors(){
  const im=BY_NAME['Interface'];
  const cnt=(im.settings.find(s=>s.n==='Colors')||{v:3}).v;
  const out=[];
  for(let i=1;i<=cnt;i++){const s=im.settings.find(x=>x.n==='Color '+i); if(s) out.push(s.v.slice(0,3));}
  return out.length?out:[[255,255,255]];
}
function modernThemed(index){
  const th=themeName();
  if(th==='Rainbow'){
    const sec=colorSpeed();
    const hue=((Math.floor(NOW_MS)+Math.floor(index))%(Math.floor(sec*1000)))/(sec*1000);
    return hsv2rgb(hue,saturation(),1);
  }
  const cols=th==='Custom'?customColors():(THEMES[th]||THEMES.Sunset);
  if(!cols.length) return [255,255,255];
  const time=10000/colorSpeed();
  const angle=((Math.floor(NOW_MS)+Math.floor(index))%Math.max(1,Math.floor(time)));
  const seg=time/cols.length;
  const si=Math.floor(angle/seg);
  const f=angle/seg-si;
  return lerpC(cols[si%cols.length],cols[(si+1)%cols.length],f);
}

function riseStyleEnabled(){
  const cg = BY_NAME.ClickGui;
  const st = cg && cg.settings && cg.settings.find((s) => s.n === 'Style');
  return Boolean(st && st.vals && st.vals[st.v] === 'Rise');
}

function riseThemeColor(index = 0){
  const list = window.RISE_THEMES || [];
  if (!list.length) return [255, 80, 160];

  const saved = Number(S && S.riseTheme);
  const theme = list[Number.isInteger(saved) && saved >= 0 && saved < list.length ? saved : 0];
  const raw = theme && Array.isArray(theme.c) && theme.c.length ? theme.c : [[255, 80, 160]];
  const cols = raw.length === 1 ? [raw[0], raw[0]] : raw;

  const time = 10000 / colorSpeed();
  const angle = (Math.floor(NOW_MS) + Math.floor(index)) % Math.max(1, Math.floor(time));
  const seg = time / cols.length;
  const si = Math.floor(angle / seg);
  const f = angle / seg - si;

  return lerpC(cols[si % cols.length], cols[(si + 1) % cols.length], f);
}

function themed(index = 0){
  return riseStyleEnabled() ? riseThemeColor(index) : modernThemed(index);
}

window.ErosClientThemeColor = (index = 0) => themed(index);

function uiFont(){
  const f=iSet('Font');
  const v=f? (f.vals[f.v]||'Product Sans') : 'Product Sans';
  return v==='Mojangles'?'Mojangles':'Product Sans';
}

register({
  name:"Interface",
  desc:"Customize the visuals!",
  cat: "Client",
  nm:{l:"interface",ls:"interface",n:"Interface",ns:"Interface"},
  disp:"",
  settings:[
    {t:"e",n:"Naming",d:"The style of the module names.",v:0,vals:["lowercase","lower spaced","Normal","Spaced"]},
    {t:"e",n:"Theme",d:"The mode of the interface.",v:0,vals:["Trans","Rainbow","Bubblegum","Watermelon","Sunset","Poison","Custom"]},
    {t:"e",n:"Font",d:"The font of the interface.",v:0,vals:["Mojangles","Product Sans"]},
    {t:"n",n:"Colors",d:"The amount of colors in the interface.",v:3.0,min:1.0,max:6.0,step:1.0},
    {t:"c",n:"Color 1",d:"The first color of the interface.",v:[255,0,0,255]},
    {t:"c",n:"Color 2",d:"The second color of the interface.",v:[255,127,0,255]},
    {t:"c",n:"Color 3",d:"The third color of the interface.",v:[255,214,0,255]},
    {t:"c",n:"Color 4",d:"The fourth color of the interface.",v:[0,255,0,255]},
    {t:"c",n:"Color 5",d:"The fifth color of the interface.",v:[0,0,255,255]},
    {t:"c",n:"Color 6",d:"The sixth color of the interface.",v:[139,0,255,255]},
    {t:"n",n:"Color Speed",d:"The speed of the color change.",v:3.0,min:0.01,max:20.0,step:0.01},
    {t:"n",n:"Saturation",d:"The saturation of the interface.",v:1.0,min:0.0,max:1.0,step:0.01},
    {t:"b",n:"Slot Easing",d:"Eases the selection of slots",v:1},
    {t:"n",n:"Easing Speed",d:"The speed of the slot easing",v:20.0,min:0.1,max:20.0,step:0.01}
  ],
  defaultOn:true,
  onInit(m){
    const th=m.settings.find(s=>s.n==='Theme'); if(th) th.v=4;
    const nm=m.settings.find(s=>s.n==='Naming'); if(nm) nm.v=3;
    const ft=m.settings.find(s=>s.n==='Font'); if(ft) ft.v=1;
  },
  onEnable(){}
});
/* 各模块段与本段不在同一 IIFE，裸引用 themed/uiFont/iSet 等会 ReferenceError，
   统一镜像到 window，让其它段的裸标识符解析到全局对象属性 */
try{
  window.themed=themed; window.uiFont=uiFont; window.__erosclientUiFont=uiFont; window.iSet=iSet;
  window.modName=modName; window.namingStyle=namingStyle; window.themeName=themeName;
  window.colorSpeed=colorSpeed; window.saturation=saturation; window.customColors=customColors;
  window.THEMES=THEMES; window.THEME_NAMES=THEME_NAMES;
}catch(_){}
}catch(_e){try{window.__SX_FAIL.push('modules/Visual/Interface.js')}catch(_){};__SX_ERRS.push('SEG@modules/Visual/Interface.js: '+(_e&&_e.message));}

/* ===== modules/Visual/ClickGui.js ===== */
try{

function drawDim(a,s){
  if(a<=0.0005) return;
  ctx.fillStyle=`rgba(0,0,0,${0.38*a})`;
  ctx.fillRect(0,0,W,H);
  const c=themed(0);
  const firstH=lerp(H,H-H/3,s);
  gradFade(0,firstH,W,H-firstH,c,c,0.4*s,0);
}

let _lastBgFilter='';
/* ── 手机端交互辅助（1.9.14）──────────────────────────────────────────────
 * _solF    : 搜索过滤，core.js 段还没加载时退回原数组
 * _solLong : 长按判定，时间窗跟 main.js 的 __LONG_MS 保持一致
 * 三套主题共用同一份过滤结果，保证搜索出来的东西在哪套皮肤下都一样
 */
function _solF(arr){
  const a=arr||[];
  return (typeof window.__erosFilter==='function')?window.__erosFilter(a):a;
}
function _solLong(){ return !!(S.longClick&&(Date.now()-(S.longClickAt||0))<520); }
/* ── Config 面板（1.9.18）──────────────────────────────────────────────────
 * 三套主题共用一份数据层 + 一套行布局：
 *   Modern(ErosClient)  : 独立浮层，顶部 保存 / 加载 / 导出，下方现有 config
 *   Fatality / Vesper : 分类栏新增 Config 页，内容同 保存 / 加载 / 导出 + 列表
 * 数据键与 js/commands.js 完全同一份（erosclient.configs），
 * 保存 / 加载 / 删除全部走 window.ErosClient.execute('config ...')，
 * 不另写一套序列化，避免两套格式打架。
 * 交互：单击行 = 加载并选中 · 长按行 = 删除 · 长按「加载」= 粘贴导入
 * ───────────────────────────────────────────────────────────────────────── */
const CFG_KEY = 'erosclient.configs';
const CFG_LAST = 'erosclient.config.last';
const CFG_UI = {
  open: false,        // Modern 浮层是否展开
  scroll: 0, sEase: 0, maxScroll: 0,
  sel: -1, toast: '', toastAt: 0, pageAt: 0,
  drag: null, armed: '', hot: -1
};

function cfgCleanName(v) {
  return String(v == null ? '' : v).trim()
    .replace(/[^\w\u4e00-\u9fa5.\-]/g, '_')
    .slice(0, 32);
}
function cfgReadAll() {
  try {
    const raw = localStorage.getItem(CFG_KEY);
    const o = raw ? JSON.parse(raw) : {};
    return (o && typeof o === 'object') ? o : {};
  } catch (_) { return {}; }
}
function cfgList() {
  const o = cfgReadAll(), out = [];
  for (const k in o) {
    if (!Object.prototype.hasOwnProperty.call(o, k)) continue;
    const v = o[k] || {};
    out.push({
      name: String(v.name || k),
      savedAt: Number(v.savedAt || 0),
      count: Array.isArray(v.modules) ? v.modules.length : 0
    });
  }
  out.sort((a, b) => b.savedAt - a.savedAt);
  return out;
}
function cfgActive() {
  try { return localStorage.getItem(CFG_LAST) || ''; } catch (_) { return ''; }
}
function cfgSetActive(n) {
  try {
    if (n) localStorage.setItem(CFG_LAST, n);
    else localStorage.removeItem(CFG_LAST);
  } catch (_) { }
}
function cfgExec(cmd) {
  try {
    if (window.ErosClient && typeof window.ErosClient.execute === 'function') {
      window.ErosClient.execute(cmd);
      return true;
    }
  } catch (_) { }
  return false;
}
function cfgToast(msg) {
  CFG_UI.toast = String(msg || '');
  CFG_UI.toastAt = Date.now();
}
function cfgFmtTime(ms) {
  const d = new Date(Number(ms) || 0);
  const p = (n) => (n < 10 ? '0' + n : '' + n);
  if (!ms) return '--';
  return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

function cfgSaveNow(name) {
  const n = cfgCleanName(name);
  if (!n) { cfgToast('配置名不能为空'); return false; }
  if (!cfgExec('config save ' + n + ' overwrite')) { cfgToast('保存失败：命令系统未就绪'); return false; }
  cfgSetActive(n);
  cfgToast('已保存 ' + n);
  return true;
}
function cfgLoadNow(name) {
  const n = cfgCleanName(name);
  if (!n) return false;
  if (!cfgExec('config load ' + n)) { cfgToast('加载失败：命令系统未就绪'); return false; }
  cfgSetActive(n);
  cfgToast('已加载 ' + n);
  return true;
}
function cfgDeleteNow(name) {
  const n = cfgCleanName(name);
  if (!n) return false;
  if (!cfgExec('config delete ' + n)) { cfgToast('删除失败：命令系统未就绪'); return false; }
  if (cfgActive() === n) cfgSetActive('');
  cfgToast('已删除 ' + n);
  return true;
}

/* ── 导出：把该配置的原样 JSON 复制到剪贴板 ── */
function cfgCopyText(txt) {
  const s = String(txt == null ? '' : txt);
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(s);
      return true;
    }
  } catch (_) { }
  try {
    const ta = document.createElement('textarea');
    ta.setAttribute('data-erosclient-ui', '1');
    ta.value = s;
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;width:8px;height:8px;opacity:0;';
    (document.body || document.documentElement).appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, s.length);
    const ok = document.execCommand('copy');
    ta.remove();
    return !!ok;
  } catch (_) { }
  return false;
}
function cfgExport(name) {
  const n = cfgCleanName(name);
  const all = cfgReadAll();
  if (!n || !all[n]) { cfgToast('先点一个配置再导出'); return null; }
  const txt = JSON.stringify(all[n], null, 2);
  const ok = cfgCopyText(txt);
  cfgToast(ok ? ('已导出 ' + n + '（已复制到剪贴板）') : ('已导出 ' + n + '（复制失败，已打印到控制台）'));
  if (!ok) { try { console.log('[ErosClient][config] ' + n + '\n' + txt); } catch (_) { } }
  return txt;
}
/* ── 导入：认 {modules:[...]} / {configs:{...}} / {name:{modules:[...]}} 三种形状 ── */
function cfgImport(text) {
  let data = null;
  try { data = JSON.parse(String(text == null ? '' : text)); } catch (_) { cfgToast('JSON 解析失败'); return false; }
  if (!data || typeof data !== 'object') { cfgToast('JSON 里没有配置'); return false; }
  const all = cfgReadAll();
  let n = 0;
  const put = (name, val) => {
    if (!val || typeof val !== 'object' || !Array.isArray(val.modules)) return;
    const key = cfgCleanName(name || val.name || ('import-' + Date.now()));
    if (!key) return;
    all[key] = {
      version: Number(val.version || 1),
      name: key,
      savedAt: Number(val.savedAt || Date.now()),
      modules: val.modules
    };
    n += 1;
  };
  if (Array.isArray(data.modules)) put(data.name || ('import-' + Date.now()), data);
  else if (data.configs && typeof data.configs === 'object') {
    for (const k in data.configs) put(k, data.configs[k]);
  } else {
    for (const k in data) put(k, data[k]);
  }
  if (!n) { cfgToast('没找到可导入的配置'); return false; }
  let ok = false;
  try { localStorage.setItem(CFG_KEY, JSON.stringify(all)); ok = true; } catch (_) { }
  if (!ok) { cfgToast('写入失败（存储已满或被禁）'); return false; }
  cfgToast('已导入 ' + n + ' 个配置');
  return true;
}

/* ── 文本输入面板（canvas 打不了字，配置名 / 粘贴 JSON 都走 DOM） ── */
let __cfgDom = null;
function cfgDomClose() {
  try {
    if (__cfgDom && __cfgDom.parentNode) __cfgDom.parentNode.removeChild(__cfgDom);
  } catch (_) { }
  __cfgDom = null;
}
function cfgDomPrompt(title, initial, multiline, cb) {
  cfgDomClose();
  try {
    const host = document.createElement('div');
    host.setAttribute('data-erosclient-ui', '1');
    host.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483005;'
      + 'background:rgba(0,0,0,.66);display:flex;align-items:center;justify-content:center;'
      + 'padding:16px;box-sizing:border-box;';

    const box = document.createElement('div');
    box.style.cssText = 'width:100%;max-width:440px;background:#141416;'
      + 'border:1px solid rgba(255,255,255,.18);border-radius:14px;'
      + 'box-shadow:0 14px 44px rgba(0,0,0,.7);padding:14px;box-sizing:border-box;';

    const ttl = document.createElement('div');
    ttl.textContent = String(title || '');
    ttl.style.cssText = 'color:#eaeaea;font:600 14px/1.4 -apple-system,system-ui,"Segoe UI",Roboto,sans-serif;'
      + 'margin:0 0 10px;';

    const inp = document.createElement(multiline ? 'textarea' : 'input');
    if (!multiline) inp.type = 'text';
    inp.value = String(initial == null ? '' : initial);
    inp.style.cssText = 'width:100%;box-sizing:border-box;background:#1c1c1f;color:#fff;'
      + 'border:1px solid rgba(255,255,255,.16);border-radius:10px;padding:11px 12px;'
      + 'font:16px/1.4 -apple-system,system-ui,"Segoe UI",Roboto,sans-serif;outline:none;resize:none;'
      + (multiline ? 'height:140px;' : '');

    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:10px;margin-top:12px;';

    const mk = (label, primary) => {
      const b = document.createElement('div');
      b.textContent = label;
      b.style.cssText = 'flex:1;height:40px;line-height:40px;text-align:center;border-radius:10px;'
        + 'border:1px solid rgba(255,255,255,.16);'
        + 'background:' + (primary ? '#2f6df6' : '#202024') + ';color:#fff;'
        + 'font:600 13.5px -apple-system,system-ui,"Segoe UI",Roboto,sans-serif;'
        + 'cursor:pointer;user-select:none;touch-action:manipulation;';
      return b;
    };
    const btnCancel = mk('取消', false);
    const btnOk = mk('确定', true);

    btnCancel.onclick = () => cfgDomClose();
    btnOk.onclick = () => {
      const v = inp.value;
      cfgDomClose();
      try { cb(v); } catch (_) { }
    };
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !multiline) { e.preventDefault(); btnOk.onclick(); }
      if (e.key === 'Escape') { e.preventDefault(); cfgDomClose(); }
    });
    host.addEventListener('pointerdown', (e) => {
      if (e.target === host) cfgDomClose();
    });

    row.appendChild(btnCancel);
    row.appendChild(btnOk);
    box.appendChild(ttl);
    box.appendChild(inp);
    box.appendChild(row);
    host.appendChild(box);
    (document.body || document.documentElement).appendChild(host);
    __cfgDom = host;
    setTimeout(() => { try { inp.focus(); inp.select(); } catch (_) { } }, 40);
  } catch (_) { cfgDomClose(); }
}
function cfgImportPrompt() {
  const go = (txt) => {
    if (txt && String(txt).indexOf('"modules"') >= 0) { cfgImport(txt); return; }
    cfgDomPrompt('导入配置：粘贴 JSON', '', true, (v) => { if (v) cfgImport(v); });
  };
  try {
    if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
      navigator.clipboard.readText().then(go).catch(() => go(''));
      return;
    }
  } catch (_) { }
  go('');
}

/* ── 动作分发 ── */
function cfgDoAction(kind) {
  const items = cfgList();
  const sel = (CFG_UI.sel >= 0 && CFG_UI.sel < items.length) ? items[CFG_UI.sel] : null;
  if (kind === 'save') {
    const d = new Date();
    const p = (n) => (n < 10 ? '0' + n : '' + n);
    const def = cfgActive() || ('cfg-' + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()));
    cfgDomPrompt('保存配置（同名覆盖）', def, false, (v) => { if (v) cfgSaveNow(v); });
    return;
  }
  if (kind === 'load') {
    if (!sel) { cfgToast('先点一个配置'); return; }
    cfgLoadNow(sel.name);
    return;
  }
  if (kind === 'export') {
    if (!sel) { cfgToast('先点一个配置'); return; }
    cfgExport(sel.name);
    return;
  }
  if (kind === 'import') { cfgImportPrompt(); return; }
}

function cfgHit(mx, my, x, y, w, h) {
  return mx >= x && mx <= x + w && my >= y && my <= y + h;
}
function cfgFit(str, size, bold, maxW) {
  let s = String(str == null ? '' : str);
  try {
    if (tw(s, size, bold) <= maxW) return s;
    while (s.length > 1 && tw(s + '…', size, bold) > maxW) s = s.slice(0, -1);
    return s + '…';
  } catch (_) { return s; }
}
function cfgPageActive() { return (Date.now() - (CFG_UI.pageAt || 0)) < 260; }

/* ── 共用列表页：三套主题都调这一个，只换配色 ──
 * o = { x,y,w,h,f,gmx,gmy,dt,colors:{bg,field,accent,text,dim,stroke} }
 * 返回 true 表示这一帧有交互被吃掉
 */
function cfgDrawBody(o) {
  const f = o.f || 1;
  const x = o.x, y = o.y, w = o.w, h = o.h;
  const C = o.colors || {};
  const cText = C.text || [238, 238, 242];
  const cDim = C.dim || [150, 150, 158];
  const cField = C.field || [34, 34, 38];
  const cAccent = C.accent || [64, 118, 255];
  const cBg = C.bg || [22, 22, 25];
  const cStroke = C.stroke || [255, 255, 255];

  CFG_UI.pageAt = Date.now();

  const pad = Math.round(10 * f);
  const gap = Math.round(8 * f);
  const btnH = Math.round(Math.max(30, 32 * f));
  const btnGap = Math.round(7 * f);
  const btnW = (w - pad * 2 - btnGap * 2) / 3;
  const rowH = Math.round(Math.max(32, 34 * f));
  const fsBtn = Math.round(12.5 * f * 10) / 10;
  const fsRow = Math.round(13.5 * f * 10) / 10;
  const fsSub = Math.round(10.5 * f * 10) / 10;
  const fsTip = Math.round(10 * f * 10) / 10;
  const rad = Math.round(7 * f);

  fillRR(x, y, w, h, Math.round(10 * f), cBg, 1, 0);
  fillRR(x, y, w, 1, 0, cStroke, 0.10, 0);

  const acts = [['save', '保存'], ['load', '加载'], ['export', '导出']];
  const btnY = y + pad;
  let hitBtn = -1;
  for (let i = 0; i < 3; i++) {
    const bx = x + pad + i * (btnW + btnGap);
    const hot = cfgHit(o.gmx, o.gmy, bx, btnY, btnW, btnH);
    if (hot) hitBtn = i;
    fillRR(bx, btnY, btnW, btnH, rad, i === 0 ? cAccent : cField, hot ? 0.84 : 1, 0);
    setFont(fsBtn, true);
    const lw = tw(acts[i][1], fsBtn, true);
    text(bx + (btnW - lw) / 2, btnY + (btnH - fsBtn) / 2 - 1, acts[i][1],
      [255, 255, 255], i === 0 ? 1 : 0.9, false, false, fsBtn);
  }

  const items = cfgList();
  const tipH = Math.round(16 * f);
  const listY = btnY + btnH + gap;
  const listH = Math.max(24, h - (listY - y) - pad - tipH);
  const totalH = items.length * rowH;
  const maxScroll = Math.max(0, totalH - listH);
  CFG_UI.maxScroll = maxScroll;

  /* 竖向拖动 / 滚轮 */
  const down = !!(S && S.down && S.down[0]);
  if (o.gmy >= listY && o.gmy <= listY + listH) {
    if (!CFG_UI.drag && down) CFG_UI.drag = { y: o.gmy, s: CFG_UI.scroll };
    else if (CFG_UI.drag && down) CFG_UI.scroll = clamp(CFG_UI.drag.s - (o.gmy - CFG_UI.drag.y), 0, maxScroll);
  }
  if (!down) CFG_UI.drag = null;
  if (S && S.wheel) {
    if (cfgHit(o.gmx, o.gmy, x, listY, w, listH)) {
      CFG_UI.scroll = clamp(CFG_UI.scroll + S.wheel * 0.7, 0, maxScroll);
      S.wheel = 0;
    }
  }
  CFG_UI.scroll = clamp(CFG_UI.scroll, 0, maxScroll);
  CFG_UI.sEase += (CFG_UI.scroll - CFG_UI.sEase) * Math.min(1, (o.dt || 0.016) * 15);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x + pad - 2, listY, w - pad * 2 + 4, listH);
  ctx.clip();

  let hitRow = -1;
  const nowActive = cfgActive();
  for (let i = 0; i < items.length; i++) {
    const ry = listY + i * rowH - CFG_UI.sEase;
    if (ry + rowH < listY - 4 || ry > listY + listH + 4) continue;
    const rx = x + pad, rw = w - pad * 2;
    const hot = cfgHit(o.gmx, o.gmy, rx, ry, rw, rowH - 2) && o.gmy >= listY && o.gmy <= listY + listH;
    if (hot) hitRow = i;
    const isSel = CFG_UI.sel === i;
    const isAct = nowActive === items[i].name;
    fillRR(rx, ry, rw, rowH - 2, rad, isSel ? cAccent : cField, isSel ? 0.30 : (hot ? 0.95 : 0.60), 0);
    if (isAct) fillRR(rx, ry + 7 * f, Math.max(2, 2 * f), rowH - 2 - 14 * f, 1, cAccent, 1, 0);
    setFont(fsRow, true);
    text(rx + 11 * f, ry + (rowH - 2 - fsRow) / 2 - 1,
      cfgFit(items[i].name, fsRow, true, rw - 86 * f), cText, 1, false, false, fsRow);
    setFont(fsSub, false);
    const sub = cfgFmtTime(items[i].savedAt);
    text(rx + rw - 10 * f - tw(sub, fsSub, false), ry + (rowH - 2 - fsSub) / 2, sub, cDim, 0.9, false, false, fsSub);
  }
  ctx.restore();

  if (!items.length) {
    setFont(fsRow, false);
    const empty = '还没有配置，点「保存」建一个';
    text(x + (w - tw(empty, fsRow, false)) / 2, listY + listH / 2 - fsRow / 2, empty, cDim, 0.85, false, false, fsRow);
  }

  /* 滚动条 */
  if (maxScroll > 0) {
    const barW = Math.max(2, 3 * f);
    const barX = x + w - barW - Math.round(3 * f);
    const barH = Math.max(22, listH * (listH / totalH));
    const barY = listY + (listH - barH) * clamp(CFG_UI.sEase / maxScroll, 0, 1);
    fillRR(barX, listY, barW, listH, barW / 2, cStroke, 0.05, 0);
    fillRR(barX, barY, barW, barH, barW / 2, cStroke, 0.16, 0);
  }

  /* 底部提示 */
  setFont(fsTip, false);
  text(x + pad, y + h - pad - fsTip + 1, '点行 = 加载 · 长按行 = 删除 · 长按「加载」= 导入',
    cDim, 0.75, false, false, fsTip);

  /* 交互 */
  if (hitBtn >= 0) {
    if (S && S.clicked && S.clicked[0]) {
      S.clicked[0] = false;
      cfgDoAction(acts[hitBtn][0]);
      return true;
    }
    if (down && window._solLong()) {
      const key = 'b' + hitBtn;
      if (CFG_UI.armed !== key) {
        CFG_UI.armed = key;
        if (hitBtn === 1) cfgImportPrompt();
      }
    }
  }
  if (!down) CFG_UI.armed = '';
  if (hitRow >= 0) {
    if (S && S.clicked && S.clicked[0]) {
      CFG_UI.sel = hitRow;
      cfgLoadNow(items[hitRow].name);
      S.clicked[0] = false;
      return true;
    }
    if (down && window._solLong()) {
      const key = 'r' + hitRow;
      if (CFG_UI.armed !== key) {
        CFG_UI.armed = key;
        cfgDeleteNow(items[hitRow].name);
        CFG_UI.sel = -1;
      }
    }
  }
  return false;
}

/* ── Toast ── */
function cfgDrawToast(cx, cy, cw, f) {
  if (!CFG_UI.toast) return;
  const age = Date.now() - CFG_UI.toastAt;
  if (age > 2400) { CFG_UI.toast = ''; return; }
  const alpha = age < 180 ? age / 180 : (age > 2000 ? (2400 - age) / 400 : 1);
  const fs = Math.round(12 * f * 10) / 10;
  setFont(fs, false);
  const bw = tw(CFG_UI.toast, fs, false) + 24 * f;
  const bh = 26 * f;
  const bx = cx + (cw - bw) / 2, by = cy + 8 * f;
  fillRR(bx, by, bw, bh, 6 * f, [14, 14, 16], 0.94 * alpha, 0);
  fillRR(bx, by, bw, 1, 0, [255, 255, 255], 0.12 * alpha, 0);
  text(bx + 12 * f, by + (bh - fs) / 2 - 1, CFG_UI.toast, [255, 255, 255], alpha, false, false, fs);
}

/* ── Modern(ErosClient) 浮层几何 ── */
function cfgSolRect() {
  const mob = (typeof EROSCLIENT_MOBILE !== 'undefined') && EROSCLIENT_MOBILE;
  if (mob) {
    const top = (window.EROSCLIENT_SAFE_TOP || 0) + 44;
    return { x: 8, y: top, w: W - 16, h: Math.max(220, H - top - 16), f: clamp(W / 380, 0.85, 1.25) };
  }
  const w = Math.min(W * 0.30, 430), h = Math.min(H * 0.64, 480);
  return { x: Math.max(20, W * 0.05), y: (H - h) / 2, w: w, h: h, f: 1 };
}
/* 入口药丸：手机端左下（悬浮球在右下），桌面右上 */
function cfgSolButtonRect() {
  const mob = (typeof EROSCLIENT_MOBILE !== 'undefined') && EROSCLIENT_MOBILE;
  const bw = Math.round(mob ? 64 : 78), bh = Math.round(mob ? 26 : 28);
  if (mob) return { x: 10, y: H - bh - 14, w: bw, h: bh };
  return { x: W - bw - 20, y: 16, w: bw, h: bh };
}
function cfgSolColors() {
  return {
    bg: [22, 22, 25],
    field: [36, 36, 41],
    accent: [58, 112, 255],
    text: [238, 238, 242],
    dim: [148, 148, 156],
    stroke: [255, 255, 255]
  };
}
/* 前置：吞掉面板范围内的点击，别让分类卡片 / 模块行跟着响应 */
function cfgSolHit(gmx, gmy) {
  const r = cfgSolRect();
  if (!cfgHit(gmx, gmy, r.x, r.y, r.w, r.h)) return;
  if (S && S.clicked && S.clicked[0]) S.clicked[0] = false;
  if (S && S.wheel) S.wheel = 0;
}
/* 绘制入口药丸 + 浮层 + toast */
function cfgSolDraw(dt, gmx, gmy) {
  const br = cfgSolButtonRect();
  const hot = cfgHit(gmx, gmy, br.x, br.y, br.w, br.h);
  fillRR(br.x, br.y, br.w, br.h, 6, CFG_UI.open ? [58, 112, 255] : [26, 26, 30],
    CFG_UI.open ? 0.96 : (hot ? 0.96 : 0.80), 0);
  fillRR(br.x, br.y, br.w, 1, 0, [255, 255, 255], 0.14, 0);
  const fsb = 11;
  setFont(fsb, true);
  const lbl = 'CONFIG';
  text(br.x + (br.w - tw(lbl, fsb, true)) / 2, br.y + (br.h - fsb) / 2 - 1, lbl,
    [255, 255, 255], 0.95, false, false, fsb);
  if (S && S.clicked && S.clicked[0] && hot) {
    S.clicked[0] = false;
    CFG_UI.open = !CFG_UI.open;
    CFG_UI.scroll = 0;
    CFG_UI.sEase = 0;
  }

  if (!CFG_UI.open) { cfgDrawToast(0, 0, W, 1); return; }

  const r = cfgSolRect();
  cfgDrawBody({
    x: r.x, y: r.y, w: r.w, h: r.h, f: r.f,
    gmx: gmx, gmy: gmy, dt: dt,
    colors: cfgSolColors()
  });
  cfgDrawToast(r.x, r.y, r.w, r.f);
}

/* ── 双击开模块 / 长按开设置 的统一去抖 ──
 * cfgArmed(name, fn)：
 *   同一个 name 在 340ms 内被调用两次 → 判定双击，执行 fn()
 *   只调用一次 → 记账后返回
 * CFG_UI.armed 由 drawClickGui 每帧在抬手时清空，长按用它做单次触发
 */
const CFG_DBL = { name: '', at: 0 };
function cfgArmed(name, fn) {
  const t = Date.now();
  if (typeof fn === 'function' && CFG_DBL.name === name && (t - CFG_DBL.at) < 340) {
    CFG_DBL.name = '';
    CFG_DBL.at = 0;
    try { fn(); } catch (_) { }
    return 'dbl';
  }
  CFG_DBL.name = name;
  CFG_DBL.at = t;
  return 'once';
}

/* 供 main.js 的分派钩子：返回 true 表示本帧滚动已由 Config 面板接管 */
window.__erosCfgScrollBy = function (dy) {
  if (!(CFG_UI.open || cfgPageActive())) return false;
  CFG_UI.scroll = clamp(CFG_UI.scroll + Number(dy || 0), 0, CFG_UI.maxScroll || 0);
  return true;
};
window.__erosCfgOpen = function () { return !!CFG_UI.open; };

/* ── 兼容 Fatality 顶栏旧引用：window.ErosClientConfig ── */
try {
  window.ErosClientConfig = {
    active: cfgActive,
    list: cfgList,
    save: cfgSaveNow,
    load: cfgLoadNow,
    remove: cfgDeleteNow,
    export: cfgExport,
    import: cfgImport,
    ui: CFG_UI
  };
} catch (_) { }

/* 1.9.18 对外暴露：面板状态与列表页绘制入口（main.js 滚动钩子 / 主题段 / 调试共用） */
try {
  window.__erosCfgUI = CFG_UI;
  window.__erosCfgList = cfgList;
  window.__erosCfgPageActive = cfgPageActive;
  window.__erosCfgSave = cfgSaveNow;
  window.__erosCfgLoad = cfgLoadNow;
  window.__erosCfgImport = cfgImport;
  window.__erosCfgExport = cfgExport;
  window.__erosCfgDrawBody = cfgDrawBody;
  window.__erosCfgDoAction = cfgDoAction;
  window.__erosCfgArmed = cfgArmed;
} catch (_) { }

function drawClickGui(dt){
  const a=S.anim, s=Math.max(0.0001,S.inScale*K);
  const cg=getMod('ClickGui'); if(cg) cg.on=S.open;
  // 主题联动：GUI 的 Style 切到 Vesper 时水印同名样式自动跟随，切走时回落 ErosClient
  try{
    const _wmMod=getMod('Watermark');
    if(cg&&_wmMod&&_wmMod.settings){
      const _cgSt=cg.settings.find(x=>x.n==='Style');
      const _wmSt=_wmMod.settings.find(x=>x.n==='Style');
      if(_cgSt&&_wmSt&&_wmSt.vals&&_wmSt.vals.length){
        const _now=_cgSt.vals[_cgSt.v|0]||'Modern';
        if(window.__vsLinked!==_now){
          window.__vsLinked=_now;
          const _vi=_wmSt.vals.indexOf(_now);
          if(_vi>=0) _wmSt.v=_vi;
          else if(_wmSt.vals[_wmSt.v|0]==='Vesper') _wmSt.v=_wmSt.vals.indexOf('ErosClient');
        }
      }
    }
  }catch(_){}
  // Fatality 风格整块交给兄弟文件独立绘制（左侧分类栏 + 单/多列卡片），
  // 这里必须早退，否则下面那套分类卡片会叠在同一张画布上，两套交互抢同一次点击
  {
    const stSet=cg?cg.settings.find(x=>x.n==='Style'):null;
    const stName=stSet?(stSet.vals[stSet.v]||'Modern'):'Modern';
    try{ window.__ftProbe={hit:(window.__ftProbe?window.__ftProbe.hit+1:1), style:stName, ftType:(typeof drawFatalityClickGui), anim:a}; }catch(_){}
    if(stName==='Fatality'&&typeof window.drawFatalityClickGui==='function'){
      if(a>0.0005){ try{ drawDim(a,Math.min(1,S.inScale)); }catch(_dd){} }
      try{ window.drawFatalityClickGui(a,dt||0.016); }catch(_fe){ try{ window.__ftErr=String((_fe&&_fe.stack)||_fe); }catch(__){} }
      return;
    }
    // Vesper：与 Fatality 同样整块交给兄弟段绘制，这里必须早退
    if(stName==='Vesper'&&typeof window.drawVesperClickGui==='function'){
      if(a>0.0005){ try{ drawDim(a,Math.min(1,S.inScale)); }catch(_vd){} }
      try{ window.drawVesperClickGui(a,dt||0.016); }catch(_ve){ try{ window.__vsErr=String((_ve&&_ve.stack)||_ve); }catch(__){} }
      return;
    }
    // 三套新移植 UI（Samsara / Moon / Krs）：各自独立绘制整块面板，同样必须早退，
    // 否则会和下面 Modern 那套分类卡片叠在同一张画布、两套交互抢同一次点击。
    if(stName==='Samsara'&&typeof window.drawSamsaraClickGui==='function'){
      if(a>0.0005){ try{ drawDim(a,Math.min(1,S.inScale)); }catch(_sd){} }
      try{ window.drawSamsaraClickGui(a,dt||0.016); }catch(_se){ try{ window.__samsaraErr=String((_se&&_se.stack)||_se); }catch(__){} }
      return;
    }
    if(stName==='Moon'&&typeof window.drawMoonClickGui==='function'){
      if(a>0.0005){ try{ drawDim(a,Math.min(1,S.inScale)); }catch(_md){} }
      try{ window.drawMoonClickGui(a,dt||0.016); }catch(_me){ try{ window.__moonErr=String((_me&&_me.stack)||_me); }catch(__){} }
      return;
    }
    if(stName==='Krs'&&typeof window.drawKrsClickGui==='function'){
      if(a>0.0005){ try{ drawDim(a,Math.min(1,S.inScale)); }catch(_kd){} }
      try{ window.drawKrsClickGui(a,dt||0.016); }catch(_ke){ try{ window.__krsErr=String((_ke&&_ke.stack)||_ke); }catch(__){} }
      return;
    }
    // Astolfo：彩色分类列 + 左键拖列 / 右键展开，独立绘制后早退
    if(stName==='Astolfo'&&typeof window.drawAstolfoClickGui==='function'){
      if(a>0.0005){ try{ drawDim(a,Math.min(1,S.inScale)); }catch(_ad){} }
      try{ window.drawAstolfoClickGui(a,dt||0.016); }catch(_ae){ try{ window.__astolfoErr=String((_ae&&_ae.stack)||_ae); }catch(__){} }
      return;
    }
    // Rise：移植自 LoHJG/rise-potatoepic v2.0.0 的 ImGui 风格皮肤（canvas 复刻）
    if(stName==='Rise'&&typeof window.drawRiseClickGui==='function'){
      if(a>0.0005){ try{ drawDim(a,Math.min(1,S.inScale)); }catch(_rd){} }
      try{ window.drawRiseClickGui(a,dt||0.016); }catch(_re){ try{ window.__riseErr=String((_re&&_re.stack)||_re); }catch(__){} }
      return;
    }
    // NextGen：视觉参考 LoHJG/rise-potatoepic r3.0.1 的 NextGen 7.0.0 皮肤
    if(stName==='NextGen'&&typeof window.drawNextGenClickGui==='function'){
      if(a>0.0005){ try{ drawDim(a,Math.min(1,S.inScale)); }catch(_nd){} }
      try{ window.drawNextGenClickGui(a,dt||0.016); }catch(_ne){ try{ window.__nextGenErr=String((_ne&&_ne.stack)||_ne); }catch(__){} }
      return;
    }
  }
  if(bgImg){
    // 整页 img 挂 backdrop blur 很贵，而且逐帧写 style 会让合成器不停重建图层，
    // 表现出来就是面板连着背景一起抖。只在数值真的变了才写，关到底就把滤镜摘掉。
    const bs=cg?(cg.settings.find(x=>x.n==='Blur Strength')||{v:7}).v:7;
    const px=a*bs;
    const nextFilter=px<=0.05?'':`blur(${px.toFixed(2)}px)`;
    if(nextFilter!==_lastBgFilter){
      _lastBgFilter=nextFilter;
      bgImg.style.filter=nextFilter;
    }
  }
  if(a<=0.0001) return;
  drawDim(a,S.inScale);
  const isOpen=S.open;
  const gmx=CX+(S.mx-CX)/s, gmy=CY+(S.my-CY)/s;
  /* 1.9.18：抬手就释放长按锁；Config 浮层打开时先吞掉面板内的点击 */
  if(!(S.down&&S.down[0])) CFG_UI.armed='';
  if(CFG_UI.open) cfgSolHit(gmx,gmy);
  let tooltip='';

  ctx.save();
  ctx.translate(CX,CY); ctx.scale(s,s); ctx.translate(-CX,-CY);

  const _smob=(typeof EROSCLIENT_MOBILE!=='undefined')&&EROSCLIENT_MOBILE;
  const _lng=window._solLong();
  for(let i=0;i<CATS.length;i++){
    const cp=S.cats[i], mods=(window._solF||((a)=>a))(BY_CAT[i]);
    /* 手机端分类不是自由浮窗，位置由 core 的 mobileLayoutCats 固定：
       1) 非当前分类整块不画——原来的 !extended 分支会把 scrollEase 写成
          contentH-CAT_H，切页签回来时卡片内容会凭空滚到最底；
       2) 当前分类每帧把坐标钉回页签条下方，防止任何残留偏移把它拖离屏幕。 */
    if(_smob){
      cp.dragging=false; S.dragCat=null;
      cp.x=MOBILE_MARGIN;
      cp.y=(typeof EROSCLIENT_ACTIVE_CAT!=='undefined'&&i===EROSCLIENT_ACTIVE_CAT)?mobileCardTop():-20000;
      if(!cp.extended) continue;
    }
    if(cp.dragging){
      if(S.down[0]){
        const g=S.dragGrab;
        cp.x=clamp(g.x+(S.mx-g.sx)/s, CX-CX/s, CX+(W-CX)/s-CAT_W);
        cp.y=clamp(g.y+(S.my-g.sy)/s, CY-CY/s, CY+(H-CY)/s-CAT_H);
      } else {
        cp.x=Math.round(cp.x); cp.y=Math.round(cp.y);
        cp.dragging=false; S.dragCat=null;
      }
    }
    let contentH=CAT_H;
    for(const m of mods) contentH+=T+m.cAnim*settingsHeight(m);

    const catRect={x:cp.x,y:cp.y,w:cp.x+CAT_W,h:cp.y+CAT_H};
    const catWindow={x:cp.x,y:cp.y,w:cp.x+CAT_W,h:cp.y+(-cp.yOffset)+contentH};
    /* 手机端可视高度：卡片顶到底边留 10px 为止。以前裁剪到 H*2，一张面板能画到屏幕
     * 外两倍高，滚动上限却按 contentH-T*2 算，两头对不上就表现为「列表占满整屏还滚不动」。*/
    const _clipBottom=_smob?Math.max(catRect.h+CAT_H+2,(H||window.innerHeight||600)-10):H*2;
    const _maxS=_smob
      ?Math.max(0,contentH-Math.max(T,_clipBottom-(catRect.h+1.5)))
      :Math.max(0,contentH-T*2);
    cp.maxScroll=_maxS;

    if(isOpen&&cp.extended&&S.wheel!==0&&inside(gmx,gmy,catWindow)){
      cp.scrollEase+=S.wheel*CAT_H;
      cp.scrollEase=clamp(cp.scrollEase,0,_maxS);
      S.wheel=0;
    }
    if(!cp.extended){ cp.scrollEase=contentH-CAT_H; cp.wasExtended=false; }
    else if(!cp.wasExtended){ cp.scrollEase=0; cp.wasExtended=true; }
    cp.scrollEase=clamp(cp.scrollEase,0,_maxS);
    cp.yOffset=animate(cp.scrollEase,cp.yOffset,dt*10.5);

    ctx.save();
    ctx.beginPath();
    ctx.rect(catRect.x,catRect.h+1.5,CAT_W,Math.max(0,_clipBottom-(catRect.h+1.5)));
    ctx.clip();

    if(!mods.length&&typeof window.__erosSearchActive==='function'&&window.__erosSearchActive()){
      text(cp.x+CAT_W/2,CAT_H+24,'无匹配模块',[168,168,172],a*0.9,true,false,16);
    }

    let moduleY=-cp.yOffset;
    let modIndex=0;
    for(const mod of mods){
      const endMod=(modIndex===mods.length-1);
      const radius=endMod?15*(1-mod.cAnim):0;
      const modTop=catRect.y+CAT_H+moduleY;
      const modRect={x:cp.x,y:modTop,w:cp.x+CAT_W,h:modTop+T};
      mod.cAnim=clamp(animate(mod.showSettings?1:0,mod.cAnim,dt*12.5),0,1);

      if(mod.cAnim>0.001){
        let sIndex=0;
        const ST=mod.settings;
        for(const st of ST){
          if(!st.vis){ st.sliderEase=0; st.enumSlide=0; sIndex++; continue; }
          const endSetting=(sIndex===ST.length-1);
          const setPad=endSetting?(-2*a):0;
          const r2=endMod?(((sIndex===ST.length-1)?15:15*(1-mod.cAnim))):0;
          const rgbC=themed(moduleY*2);

          if(st.t==='b'){
            moduleY=lerp(moduleY,moduleY+T,mod.cAnim);
            let rect={x:cp.x,y:catRect.y+CAT_H+moduleY+setPad,w:cp.x+CAT_W,h:catRect.y+CAT_H+moduleY+T};
            rect.y=Math.floor(rect.y);
            if(rect.y<modRect.y) rect.y=modRect.y;
            if(rect.y>catRect.y+0.5){
              fillRR(rect.x,rect.y,rect.w-rect.x,rect.h-rect.y,r2,[30,30,30],a,CORNER_BOTTOM);
              if(inside(gmx,gmy,rect)&&isOpen&&cp.extended){
                tooltip=st.d;
                if(S.clicked[0]&&!S.picker&&mod.showSettings) st.v=st.v?0:1;
                if(S.clicked[2]&&!S.picker) { S.bindBool=st; }
              }
              st.bs=animate(st.v?1:0,st.bs,dt*10);
              const cY=rect.y+((rect.h-rect.y)-TH)/2;
              const bRect={x:rect.w-23.5,y:cY-2.5,w:rect.w-5,h:cY+17.5};
              const gx2=(bRect.x+bRect.w)/2, gy2=(bRect.y+bRect.h)/2;
              const sc=lerpC([15,15,15],rgbC,st.bs);
              radialFade(gx2,gy2,13,sc,0.55*a*mod.cAnim);

              if(st.bs>0.01){
                const topY=Math.max(bRect.y,modRect.h);
                ctx.save();
                ctx.beginPath();
                ctx.rect(bRect.x,topY,(bRect.w-bRect.x)*st.bs,bRect.h-topY);
                ctx.clip();
                const cs=1.3*a, ox=gx2-4*a, oy=gy2-1*a;
                ctx.strokeStyle=rgb(rgbC,mod.cAnim*a);
                ctx.lineWidth=1;
                ctx.beginPath(); ctx.moveTo(ox,oy); ctx.lineTo(ox+3*cs,oy+3*cs); ctx.lineTo(ox+7*cs,oy-3*cs); ctx.stroke();
                ctx.restore();
              }
              text(rect.x+5,cY,st.n,[255,255,255],a,true,false,18);
            }
          }
          else if(st.t==='n'||st.t==='s'){
            moduleY=lerp(moduleY,moduleY+T,mod.cAnim);
            let bg={x:cp.x,y:catRect.y+CAT_H+moduleY,w:cp.x+CAT_W,h:catRect.y+CAT_H+moduleY+T};
            bg.y=Math.floor(bg.y);
            if(bg.y<modRect.y) bg.y=modRect.y;
            let rect={x:cp.x+7,y:bg.y,w:cp.x+CAT_W-7,h:bg.h};
            rect.y=Math.floor(rect.y);
            if(rect.y<modRect.y) rect.y=modRect.y;
            if(bg.y>catRect.y+0.5){
              fillRR(bg.x,bg.y,bg.w-bg.x,bg.h-bg.y,r2,[30,30,30],a,CORNER_BOTTOM);
              const span=Math.max(1e-6,Number.isFinite(rect.w-rect.x)?(rect.w-rect.x):1);
              const sMin=Number.isFinite(+st.min)?+st.min:0;
              const sMax=Number.isFinite(+st.max)&&(+st.max>sMin)?+st.max:(sMin+1);
              const sSpan=Math.max(1e-6,sMax-sMin);
              const sliderPos=clampN(((Number.isFinite(+st.v)?+st.v:sMin)-sMin)/sSpan*span,0,span,sMin);
              st.sliderEase=clampN(animate(sliderPos,Number.isFinite(st.sliderEase)?st.sliderEase:sliderPos,dt*10),0,span,sliderPos);
              if(inside(gmx,gmy,rect)&&isOpen&&cp.extended){
                tooltip=st.d;
                if(S.down[0]||S.down[2]) S.dragSetting=st;
              }
              if(S.dragSetting===st&&S.down[0]&&isOpen){
                /* 坐标或几何被污染时保持原值，绝不把 NaN 写进 st.v（否则下一帧
                 * sliderPos/sliderEase 全 NaN，滑块既显示 0.00 又永远接不住拖动）。 */
                const nv=Number.isFinite(gmx)?clampN(((gmx-rect.x)/span)*sSpan+sMin,sMin,sMax,sMin):(Number.isFinite(+st.v)?+st.v:sMin);
                setSliderValue(st,nv);
              }
              else if(S.dragSetting===st&&S.down[2]&&isOpen){
                const rndRaw=(getMod('ClickGui').settings.find(x=>x.n==='Midclick Rounding')||{v:1}).v;
                const rnd=(Number.isFinite(rndRaw)&&rndRaw>0)?rndRaw:1;
                const nv=Number.isFinite(gmx)?clampN(((gmx-rect.x)/span)*sSpan+sMin,sMin,sMax,sMin):(Number.isFinite(+st.v)?+st.v:sMin);
                setSliderValue(st,snapSetting(nv,sMin,sMax,rnd,st.v));
              }
              const over=inside(gmx,gmy,rect);
              S.clickAnim=animate((S.down[0]&&over)?0.6:1,S.clickAnim,dt*10);
              const sbMinY=rect.h-(rect.h-rect.y)/8;
              const sbMaxY=rect.h;
              const barY=sbMaxY-4;
              const sliderRect={x:rect.x,y:barY-4.5,w:rect.x+(st.sliderEase),h:sbMaxY-6.5};
              fillRR(sliderRect.x,sliderRect.y,sliderRect.w-sliderRect.x,sliderRect.h-sliderRect.y,15,rgbC,a,3);
              let cpx=sliderRect.w-2.25;
              if(st.v<=st.min+0.83) cpx=sliderRect.w+2.25;
              const cpy=(sliderRect.y+sliderRect.h)/2;
              ctx.fillStyle=rgb(rgbC,a);
              ctx.beginPath(); ctx.arc(cpx,cpy,5.5*S.clickAnim*a,0,Math.PI*2); ctx.fill();
              ctx.save();
              ctx.shadowColor=rgb(rgbC,0.9*a); ctx.shadowBlur=fxBlur(8);
              fillRR(sliderRect.x,sliderRect.y,sliderRect.w-sliderRect.x,sliderRect.h-sliderRect.y,15,rgbC,a*0.55,3);
              ctx.restore();

              const val=(Number.isFinite(st.v)?st.v:0).toFixed(2);
              text(bg.w-5-tw(val,18),bg.y+2.5,val,[170,170,170],a,true,false,18);
              text(bg.x+5,bg.y+2.5,st.n,[255,255,255],a,true,false,18);
            }
          }
          else if(st.t==='c'){
            moduleY=lerp(moduleY,moduleY+T,mod.cAnim);
            let rect={x:cp.x,y:catRect.y+CAT_H+moduleY+setPad,w:cp.x+CAT_W,h:catRect.y+CAT_H+moduleY+T};
            rect.y=Math.floor(rect.y);
            if(rect.y<modRect.y) rect.y=modRect.y;
            if(rect.y>catRect.y+0.5){
              fillRR(rect.x,rect.y,rect.w-rect.x,rect.h-rect.y,0,[30,30,30],a,0);
              if(inside(gmx,gmy,rect)&&isOpen&&cp.extended){
                tooltip=st.d;
                if(S.clicked[0]&&!S.picker&&mod.showSettings){
                  const [h0,s0,v0]=rgb2hsv(st.v[0],st.v[1],st.v[2]);
                  S.picker={st:h0,s:s0,v:v0,target:st,justOpened:true};
                }
              }
              const cY=rect.y+((rect.h-rect.y)-TH)/2;
              text(rect.x+5,cY,st.n,[255,255,255],a,true,false,18);
              fillRR(rect.w-20,rect.y+5,15,(rect.h-rect.y)-10,0,st.v,a,0);
            }
          }
          else if(st.t==='e'){
            moduleY=lerp(moduleY,moduleY+T,mod.cAnim);
            let rect={x:cp.x,y:catRect.y+CAT_H+moduleY+setPad,w:cp.x+CAT_W,h:catRect.y+CAT_H+moduleY+T};
            rect.y=Math.floor(rect.y);
            if(rect.y<modRect.y) rect.y=modRect.y;

            st.enumSlide=clamp(animate((st.enumExtended&&mod.showSettings)?1:0,st.enumSlide,dt*10),0,1);
            if(st.enumSlide>0.001){
              for(let j=0;j<st.vals.length;j++){
                moduleY=lerp(moduleY,moduleY+T,st.enumSlide);
                const r2r={x:cp.x,y:catRect.y+CAT_H+moduleY+setPad,w:cp.x+CAT_W,h:catRect.y+CAT_H+moduleY+T};
                if(r2r.y>catRect.y+0.5){
                  fillRR(r2r.x,r2r.y,r2r.w-r2r.x,r2r.h-r2r.y,r2,[20,20,20],a,CORNER_BOTTOM);
                  if(st.v===j) fillRR(r2r.x,r2r.y,1.5,T,rgbC,a,0);
                  if(inside(gmx,gmy,r2r)&&S.clicked[0]&&isOpen&&!S.picker&&mod.showSettings) st.v=j;
                  const cy2=r2r.y+((r2r.h-r2r.y)-TH)/2;
                  text(r2r.x+5,cy2,st.vals[j],[255,255,255],a,true,false,18);
                }
              }
            }
            if(rect.y>catRect.y+0.5){
              fillRR(rect.x,rect.y,rect.w-rect.x,rect.h-rect.y,r2,[30,30,30],a,CORNER_BOTTOM);
              if(inside(gmx,gmy,rect)&&isOpen&&cp.extended){
                tooltip=st.d;
                if(S.clicked[0]&&!S.picker&&mod.showSettings) st.v=(st.v+1)%st.vals.length;
                else if(S.clicked[1]&&!S.picker&&mod.showSettings) st.enumExtended=!st.enumExtended;
              }
              const cY=rect.y+((rect.h-rect.y)-TH)/2;
              const val=st.vals[st.v]||'';
              text(rect.w-5-tw(val,18),cY,val,[170,170,170],a,true,false,18);
              text(rect.x+5,cY,st.n,[255,255,255],a,true,false,18);
            }
          }
          sIndex++;
        }
      }

      if(modRect.y>catRect.y+0.5){
        const c1=themed(moduleY*2);
        fillRR(modRect.x,modRect.y,CAT_W,T,radius,[40,40,40],a,CORNER_BOTTOM);

        mod.cScale=clamp(animate(mod.on?1:0,mod.cScale,dt*10),0,1);
        if(mod.cScale>0){
          const c2=themed(modRect.y+CAT_W);
          fillGradRR(modRect.x,modRect.y,CAT_W,T,radius,c1,c2,a*mod.cScale,CORNER_BOTTOM);
        }
        const nm2=modName(mod);
        const cRectCentreX=modRect.x+((CAT_W)-tw(nm2,18,false))/2;
        const cRectCentreY=modRect.y+((T)-TH)/2;
        const col=mod.on?[255,255,255]:[180,180,180];
        text(cRectCentreX,cRectCentreY,nm2,col,a,true,false,18);

        if(_smob&&mod.name!=='ClickGui'){
          const chW=30,chH=15;
          const chX=modRect.x+CAT_W-chW-12,chY=modRect.y+(T-chH)/2;
          const k=clamp(animate(mod.on?1:0,(mod.__chipA||0),dt*12),0,1);
          mod.__chipA=k;
          const cc=[Math.round(64+191*k),Math.round(64+191*k),Math.round(68+187*k)];
          fillRR(chX,chY,chW,chH,chH/2,cc,a,0);
          fillRR(chX+1.6+k*(chW-chH+1.4),chY+1.6,chH-3.2,chH-3.2,(chH-3.2)/2,[16,16,18],a,0);
        }

        if(inside(gmx,gmy,modRect)&&cp.extended&&isOpen){
          if(inside(gmx,gmy,catWindow)) tooltip=mod.desc;
          /* 1.9.18 交互重排：
             长按（模块行或它的滑块）= 展开/收起该模块设置
             连点两下（含点滑块）= 切模块开关
             单击只记账，340ms 内没等到第二击就作废，手指微抖不会误开模块
             ClickGui 自身保持单击即收起面板，免得把面板锁死 */
          if(_lng&&!S.picker&&mod.name!=='ClickGui'){
            if(CFG_UI.armed!=='L:'+mod.name){
              CFG_UI.armed='L:'+mod.name;
              mod.showSettings=!mod.showSettings;
              S.clicked[0]=false;
            }
          } else if(S.clicked[0]&&!S.picker){
            if(mod.name==='ClickGui'){
              // 以前这里直接把 S.open 取反，绕过了 uiSetOpen 的 DOM 同步：
              // 面板关掉了，data-erosclient-open 和 pointer-events 还挂在开的状态，
              // 整个页面就被覆盖层吃掉鼠标。统一走 uiToggle。
              uiToggle();
              S.clicked[0]=false;
            } else {
              // 单击即切换。之前这里走 cfgArmed() 双击确认，结果用户点一下什么都没发生，
              // 看起来就是「GUI 打不开模块」。防误触交给「拖动滚动会作废点击」那条。
              setModuleOn(mod,!mod.on);
            }
          } else if(S.clicked[1]&&!S.picker){
            mod.showSettings=!mod.showSettings;
          } else if(S.clicked[2]&&!S.picker){
            S.binding=mod;
          }
        }
      }
      if(modRect.y>catRect.y-T){
        gradFade(modRect.x,modRect.h,CAT_W,10*mod.cAnim*a,[0,0,0],[0,0,0],0.55*a,0);
      }
      moduleY+=T;
      modIndex++;
    }
    ctx.restore();

    /* 手机端不再响应「点分类卡片 = 收起」：catRect 罩住整张满宽卡，
       点任意模块都会顺手把整块分类折叠掉，面板瞬间变空白。切分类走顶部页签。 */
    if(inside(gmx,gmy,catRect)&&S.clicked[1]) cp.extended=!cp.extended;

    catRect.h+=1.5;
    fillRR(catRect.x,catRect.y,CAT_W,catRect.h-catRect.y+1.5,15,[24,24,24],a,CORNER_TOP);

    const lower=(namingStyle()===0||namingStyle()===1);
    const catName=(typeof window.__erosclientCatCN==='function'?window.__erosclientCatCN(CATS[i]):null)||(lower?CATS[i].toLowerCase():CATS[i]);
    const cRectCentreY=catRect.y+((catRect.h-catRect.y)-TH)/2;
    const cRectCentreX=catRect.x+((CAT_W)-tw(catName,20.7,true))/2;

    const ICONS={Combat:'c',Movement:'f',Visual:'d',Player:'e',Misc:'a',Client:'g'};
    text(catRect.x+10,cRectCentreY,ICONS[CATS[i]]||'B',[255,255,255],a,true,false,20.7,true);
    text(cRectCentreX,cRectCentreY,catName,[255,255,255],a,true,true,20.7);

    if(!_smob&&!cp.dragging&&inside(gmx,gmy,catRect)&&S.clicked[0]&&isOpen){
      cp.dragging=true; S.dragCat=i;
      S.dragGrab={x:catRect.x,y:catRect.y,sx:S.mx,sy:S.my};
    }
  }

  if(tooltip&&!_smob){
    S.tipAlpha=animate((S.down[0]||S.down[2])?0:1,S.tipAlpha,dt*10);
    const th2=tw(tooltip,14.4,false)*0+14.4;
    const textW=tw(tooltip,14.4,false);
    const pad=2.5, off=8;
    let tr={x:gmx+off-pad,y:gmy+th2/2-th2-pad,w:gmx+off+textW+pad*2,h:gmy+th2/2+pad};
    const ccx=(tr.x+tr.w)/2, ccy=(tr.y+tr.h)/2;
    tr={x:ccx-(ccx-tr.x)*S.tipAlpha,y:ccy-(ccy-tr.y)*S.tipAlpha,
        w:ccx+(tr.w-ccx)*S.tipAlpha,h:ccy+(tr.h-ccy)*S.tipAlpha};
    fillRR(tr.x,tr.y,tr.w-tr.x,tr.h-tr.y,0,[20,20,20],a*S.tipAlpha,0);
    text(tr.x+pad,tr.y+pad,tooltip,[255,255,255],a*S.tipAlpha,true,false,14.4*S.tipAlpha);
  } else {
    S.tipAlpha=1;
  }
  if(S.binding||S.bindBool){
    const tip="Currently binding "+(S.binding?modName(S.binding):S.bindBool.n)+"... Press ESC to unbind.";
    const textW=tw(tip,14.4,false);
    const pad=2.5, off=8;
    fillRR(gmx+off-pad,gmy+7.2-14.4-pad,textW+5,14.4+5,0,[20,20,20],a,0);
    text(gmx+off-pad+pad,gmy+7.2-14.4-pad+pad,tip,[255,255,255],a,true,false,14.4);
  }

  cfgSolDraw(dt,gmx,gmy);
  drawPicker(a,dt);
  ctx.restore();
}

function drawPicker(a,dt){
  const p=S.picker; if(!p) return;
  /* 手机窄屏：400x400 会横向溢出屏外（W=390 时左缘 -5、右缘 395），按屏宽/屏高收窄，内部排版比例不变 */
  const _mob=(typeof EROSCLIENT_MOBILE!=='undefined')&&EROSCLIENT_MOBILE;
  const ww=_mob?Math.max(240,Math.min(400,(W||400)-24)):400;
  const wh=_mob?Math.max(300,Math.min(ww+110,(H||700)-100)):400;
  const wx=_mob?Math.round(((W||400)-ww)/2):CX-ww/2;
  const wy=_mob?Math.max(12,Math.min(CY-wh/2,(H||700)-wh-14)):Math.min(CY,H-wh-10);
  const gmx=CX+(S.mx-CX)/Math.max(0.0001,(S.inScale*K)), gmy=CY+(S.my-CY)/Math.max(0.0001,(S.inScale*K));

  fillRR(wx,wy,ww,wh,2,[15,15,15],1,0);
  fillRR(wx,wy,ww,30,2,[28,28,28],1,1);
  setFont(14,false);
  ctx.fillStyle='rgba(255,255,255,0.92)';
  ctx.fillText('Color Picker',wx+10,wy+8);
  ctx.fillStyle='rgba(255,255,255,0.55)';
  ctx.fillText('×',wx+ww-20,wy+7);

  const sx=wx+10, sy=wy+40, sw=ww-20, sh=_mob?Math.max(140,wh-116):280;
  const base=hsv2rgb(p.st,1,1);
  ctx.fillStyle=rgb(base,1); ctx.fillRect(sx,sy,sw,sh);
  let g=ctx.createLinearGradient(sx,0,sx+sw,0);
  g.addColorStop(0,'rgba(255,255,255,1)'); g.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=g; ctx.fillRect(sx,sy,sw,sh);
  g=ctx.createLinearGradient(0,sy,0,sy+sh);
  g.addColorStop(0,'rgba(0,0,0,0)'); g.addColorStop(1,'rgba(0,0,0,1)');
  ctx.fillStyle=g; ctx.fillRect(sx,sy,sw,sh);
  ctx.strokeStyle='rgba(255,255,255,0.85)'; ctx.lineWidth=1.5;
  ctx.beginPath(); ctx.arc(sx+p.s*sw,sy+(1-p.v)*sh,5,0,Math.PI*2); ctx.stroke();

  const hy=sy+sh+14, hh=16;
  for(let i=0;i<sw;i++){
    ctx.fillStyle=rgb(hsv2rgb(i/sw,1,1),1);
    ctx.fillRect(sx+i,hy,1,hh);
  }
  ctx.strokeStyle='rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.arc(sx+p.st*sw,hy+hh/2,5,0,Math.PI*2); ctx.stroke();

  const col=hsv2rgb(p.st,p.s,p.v);
  fillRR(wx+10,hy+hh+14,44,26,2,col,1,0);
  setFont(13,false);
  ctx.fillStyle='rgba(255,255,255,0.75)';
  const hex='#'+col.map(x=>Math.round(x).toString(16).padStart(2,'0')).join('').toUpperCase();
  ctx.fillText(hex,wx+64,hy+hh+18);

  const btn={x:wx+ww-84,y:hy+hh+14,w:wx+ww-10,h:hy+hh+40};
  const over=inside(gmx,gmy,btn);
  fillRR(btn.x,btn.y,btn.w-btn.x,btn.h-btn.y,3,[over?70:54,over?70:54,over?70:54],1,0);
  ctx.fillStyle='rgba(255,255,255,0.9)';
  ctx.fillText('Close',btn.x+18,btn.y+6);

  const inSV=inside(gmx,gmy,{x:sx,y:sy,w:sx+sw,h:sy+sh});
  const inHue=inside(gmx,gmy,{x:sx,y:hy,w:sx+sw,h:hy+hh});
  if(S.down[0]&&inSV){ p.s=clamp((gmx-sx)/sw,0,1); p.v=clamp(1-(gmy-sy)/sh,0,1); }
  if(S.down[0]&&inHue){ p.st=clamp((gmx-sx)/sw,0,1); }
  if(S.pickerDrag==='sv'&&S.down[0]){ p.s=clamp((gmx-sx)/sw,0,1); p.v=clamp(1-(gmy-sy)/sh,0,1); }
  if(S.pickerDrag==='hue'&&S.down[0]){ p.st=clamp((gmx-sx)/sw,0,1); }
  if(S.clicked[0]&&inSV) S.pickerDrag='sv';
  if(S.clicked[0]&&inHue) S.pickerDrag='hue';
  if(S.clicked[0]&&over){ S.picker=null; S.pickerDrag=null; }
  if(!p.justOpened&&S.clicked[0]&&!inside(gmx,gmy,{x:wx,y:wy,w:wx+ww,h:wy+wh})&&!inSV&&!inHue){
    S.picker=null; S.pickerDrag=null;
  }
  p.justOpened=false;
  const rgbv=hsv2rgb(p.st,p.s,p.v);
  p.target.v=[Math.round(rgbv[0]),Math.round(rgbv[1]),Math.round(rgbv[2]),255];
}

register({
  name:"ClickGui",
  desc:"A customizable GUI for toggling modules.",
  cat: "Client",
  nm:{l:"clickgui",ls:"click gui",n:"ClickGui",ns:"Click Gui"},
  disp:"Style",
  settings:[
    {t:"e",n:"Style",d:"The style of the ClickGui.",v:1,vals:["Modern","Fatality","Vesper","Samsara","Moon","Krs","Astolfo","Rise","NextGen"]},
    {t:"e",n:"Opai Color",d:"Samsara 配色（Lavender / Light Pink）。",v:0,vals:["Lavender","Light Pink"]},
    {t:"e",n:"Moon Color",d:"Moon 配色种子（Material 3 / HCT）。",v:0,vals:["Seed1","Seed2","Seed3","Seed4","Seed5","Seed6"]},
    {t:"e",n:"Animation",d:"The animation of the ClickGui.",v:1,vals:["Zoom","Bounce"]},
    {t:"n",n:"Blur Strength",d:"The strength of the blur.",v:7.0,min:0.0,max:20.0,step:0.1},
    {t:"n",n:"Midclick Rounding",d:"The value to round to when middle-clicking a NumberSetting.",v:1.0,min:0.01,max:1.0,step:0.01},
    {t:"n",n:"Scale",d:"面板整体缩放 0.6~1.6（绘制与命中同步缩放；手机端不生效）",v:1.0,min:0.6,max:1.6,step:0.05},
    {t:"b",n:"Show Legacy Modules",d:"显示 Minecraft 遗留模块（枪战游戏里无实现，默认隐藏）",v:0}
  ],
  key:45,
  renderOrder:0,
  onRender:drawClickGui,
  onEnable(){}
});
/* 跨段共享：严格模式块级函数只在 ClickGui.js 段内可见，显式导出 */
window._solF=_solF;window._solLong=_solLong;
}catch(_e){try{window.__SX_FAIL.push('modules/Visual/ClickGui.js')}catch(_){};__SX_ERRS.push('SEG@modules/Visual/ClickGui.js: '+(_e&&_e.message));}

/* ===== modules/Visual/ClickGuiFatality.js ===== */
/* ===== modules/Visual/ClickGuiFatality.js ===== */
/* ═══════════════════════════════════════════════════════════════════════════
   ClickGui — Fatality 风格（移植自 github.com/BanCN-Re/FatalityClickGui）

   配色 / 尺寸直接取自 FaTheme.java：
     WINDOW #151515 · HEADER #1C1C1C · GROUP #1C1C1C · FIELD #161616
     ACCENT #FF615A · LABEL #E4E4E4 · MUTED #666666
     窗口 744x540 · HEADER 40 · FOOTER 22 · SIDEBAR 98 · ROW_H 25.5
     FIELD 72x19 · CHECK 10.5 · CHIP 17.5x9 · MIN_COL 188
   布局用参考里的三列瀑布流，左侧分类栏 + 底部工具条。
   ═══════════════════════════════════════════════════════════════════════════ */

const FT = {
  W: 744, H: 540, RADIUS: 4, HEADER: 40, FOOTER: 22, SIDEBAR: 98,
  PAD: 10, COL_GAP: 13.5, GROUP_GAP: 16, GROUP_R: 3.5,
  TITLE_H: 15, GROUP_BOTTOM: 10,
  ROW_H: 25.5, ROW_PAD: 15, FIELD_W: 72, FIELD_H: 19, SLIDER_H: 13, FIELD_R: 2.5,
  CHECK: 10.5, CHIP_W: 17.5, CHIP_H: 9, MIN_COL: 188
};

const FTC = {
  window:[21,21,21], headerTop:[25,25,25], header:[28,28,28], footer:[28,28,28], divider:[17,17,17],
  group:[28,28,28], groupBorder:[34,34,34], field:[22,22,22], fieldHover:[25,25,25], tabActive:[34,34,34],
  logo:[242,240,245], title:[237,237,237], label:[228,228,228], labelHover:[244,244,244], muted:[102,102,102],
  fieldText:[104,104,104], fieldTextHover:[149,149,149],
  tabText:[102,102,102], tabTextHover:[154,154,154], tabTextActive:[234,234,234],
  icon:[106,106,106], iconHover:[210,210,210], iconFaint:[68,68,68], tick:[246,246,246], chevron:[202,202,202],
  accent:[255,97,90], accentDim:[138,58,54], sideText:[102,102,102], sideTextEnabled:[156,156,156], sideTextActive:[237,237,237]
};

const FT_ICONS = { Combat: 'c', Movement: 'f', Visual: 'd', Player: 'e', Misc: 'a', Client: 'g' };

const FT_STATE = {
  cat: 0,
  scroll: 0,
  scrollEase: 0,
  style: 0,
  anim: new Map(),
  drag: null,
  lastContent: 0,
  ready: false,
  /* BanCN-Re 参考：侧栏模块索引 + 点击平滑定位；窗口拖拽/缩放与位置记忆 */
  sideActive: null,     // 当前高亮的模块名
  sideScroll: 0,        // 侧栏自身的滚动
  sideMax: 0,
  win: { x: null, y: null, w: 744, h: 540 }, // 设计坐标下的窗口位置/尺寸（null=居中默认）
  winDrag: null,        // {mode:'move'|'resize', mx,my, x,y,w,h}
  toast: '', toastAt: 0
};
function ftToast(msg){ FT_STATE.toast = String(msg||''); FT_STATE.toastAt = (typeof performance!=='undefined'?performance.now():Date.now()); }

/* 帧率无关的指数阻尼（参考 FaMotion.toward：1 - exp(-dt*speed)，不超调） */
function ftMotion(key, target, dt, speed) {
  const cur = FT_STATE.anim.has(key) ? FT_STATE.anim.get(key) : target;
  const n = cur + (target - cur) * (1 - Math.exp(-Math.max(0, Math.min(0.1, dt)) * (speed || 14)));
  FT_STATE.anim.set(key, Math.abs(target - n) < 0.001 ? target : n);
  return FT_STATE.anim.get(key);
}

/* 触屏（Via / 安卓）：不缩放整块面板，改用「大控件 + 单列瀑布流 + 窄侧栏」重排，
   744x540 若是直接缩到手机宽度，字号只剩 5px，点都点不到。 */
const FT_MOBILE = (() => {
  try {
    if (window.__erosclientIsMobile === true) return true;
    const ua = String((navigator && navigator.userAgent) || '');
    if (/Android|iPhone|iPad|iPod|HarmonyOS|Mobile/i.test(ua)) return true;
    if (typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches) return true;
  } catch (_) {}
  return false;
})();

function ftMobileMetrics() {
  const sw = (typeof W === 'number' && W > 0) ? W : 400;
  const sh = (typeof H === 'number' && H > 0) ? H : 760;
  const winW = Math.max(292, Math.min(sw - 10, 720));
  const winH = Math.max(320, Math.min(sh - 26, 900));
  const side = winW < 360 ? 64 : 76;
  return {
    W: winW, H: winH, RADIUS: 6, HEADER: 36, FOOTER: 20, SIDEBAR: side,
    PAD: 8, COL_GAP: 10, GROUP_GAP: 10, GROUP_R: 6,
    TITLE_H: 32, GROUP_BOTTOM: 6,
    ROW_H: 36, ROW_PAD: 8, FIELD_W: 96, FIELD_H: 24, SLIDER_H: 18, FIELD_R: 4,
    CHECK: 17, CHIP_W: 34, CHIP_H: 18, MIN_COL: 150,
    TAB_STEP: 46, TAB_H: 40, TAB_GAP: 10, TAB_FONT: 12, FSCALE: 1
  };
}

let FTL = FT;

/* 手机点触目标不能照抄桌面的 24px 高 */
function ftTabStep() { return FTL.TAB_STEP || 26; }
function ftTabH() { return FTL.TAB_H || 24; }
function ftTabGap() { return FTL.TAB_GAP || 8; }

function ftAnim(key, target, dt, speed) {
  const current = FT_STATE.anim.has(key) ? FT_STATE.anim.get(key) : 0;
  const next = animate(target, current, clamp(dt * (speed || 14), 0, 1));
  FT_STATE.anim.set(key, next);
  return next;
}

function ftFit(text, px, bold, max) {
  let str = String(text || '');

  if (tw(str, px, bold) <= max) {
    return str;
  }

  while (str.length > 1 && tw(`${str}...`, px, bold) > max) {
    str = str.slice(0, -1);
  }

  return `${str}...`;
}

/* 模块在 Fatality 面板里显示的行（第一个是 Visible，做成标题栏上的眼睛） */
function ftRows(mod) {
  const mob=(typeof EROSCLIENT_MOBILE!=='undefined')&&EROSCLIENT_MOBILE;
  /* 手机端给标题栏加展开/收起：Fatality 一张卡片展开就是半屏，不能让所有卡都摊开 */
  if(mob&&mod.showSettings===false) return [];
  return mod.settings.filter((setting, index) => index > 0 && setting.vis);
}

/* 眼睛图标：直接画，别指望图标字体里有对应字形 */
function ftEye(x, y, open, color, alpha) {
  ctx.save();
  ctx.strokeStyle = rgb(color, alpha);
  ctx.fillStyle = rgb(color, alpha);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y + 3.4);
  ctx.quadraticCurveTo(x + 4, y - 0.6, x + 8, y + 3.4);
  ctx.quadraticCurveTo(x + 4, y + 7.4, x, y + 3.4);
  ctx.closePath();
  if (open) {
    ctx.fill();
    ctx.fillStyle = rgb([20, 20, 20], alpha);
    ctx.beginPath();
    ctx.arc(x + 4, y + 3.4, 1.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 0.6, y + 6.6);
    ctx.lineTo(x + 7.4, y + 0.6);
    ctx.stroke();
  }
  ctx.restore();
}

/* 下拉箭头 */
function ftChevron(x, y, color, alpha) {
  ctx.save();
  ctx.strokeStyle = rgb(color, alpha);
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 2.4, y + 2.4);
  ctx.lineTo(x + 4.8, y);
  ctx.stroke();
  ctx.restore();
}

function ftCardHeight(mod) {
  return FTL.TITLE_H + ftRows(mod).length * FTL.ROW_H + FTL.GROUP_BOTTOM;
}

/* 侧栏模块索引：点击某模块 → 算出它在瀑布流里的 y，平滑滚过去。
   与 drawContent 用同一套列分配算法（最短列优先），保证定位落点准确。 */
function ftCardTargetY(mods, targetName, contentW, cols, colW) {
  if (!mods || !mods.length) return 0;
  const heights = new Array(cols).fill(0);
  for (const mod of mods) {
    let col = 0;
    for (let i = 1; i < cols; i += 1) {
      if (heights[i] < heights[col] - 0.5) col = i;
    }
    if (mod.name === targetName) return heights[col];
    heights[col] += ftCardHeight(mod) + FTL.GROUP_GAP;
  }
  return 0;
}

/* ── 绘制 ──────────────────────────────────────────────────────────────── */

function drawFatalityClickGui(a, dt) {
  const cg = getMod('ClickGui');

  if (!cg) {
    return;
  }

  const styleSetting = cg.settings.find((s) => s.n === 'Style');
  const styleName = styleSetting ? (styleSetting.vals[styleSetting.v] || 'Sol') : 'Sol';
  const targetStyle = styleName === 'Fatality' ? 1 : 0;
  const blend = ftAnim('__style', targetStyle, dt, 16);

  if (targetStyle === 0 && blend < 0.02) {
    FT_STATE.ready = false;
    FT_STATE.scroll = 0;
    FT_STATE.scrollEase = 0;
    return;
  }

  /* 桌面：744x540 设计尺寸等比缩放；手机：1:1 重排，绝不缩字 */
  FTL = FT_MOBILE ? ftMobileMetrics() : FT;

  let s = 1;
  let winW = FTL.W;
  let winH = FTL.H;

  if (!FT_MOBILE) {
    s = Math.max(0.35, Math.min((W * 0.90) / FTL.W, (H * 0.82) / FTL.H, 1.5));
    winW = FTL.W * s;
    winH = FTL.H * s;
    /* 参考项目：窗口位置记忆。松手时存 localStorage，重开还原；尺寸仍按屏幕自适应。 */
    try {
      if (!FT_STATE.win._loaded) {
        const saved = JSON.parse(localStorage.getItem('erosclient-ft-layout') || 'null');
        if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
          FT_STATE.win.x = saved.x;
          FT_STATE.win.y = saved.y;
        }
        FT_STATE.win._loaded = true;
      }
    } catch (_) {}
  }

  /* 默认居中；若拖动/还原过则用设计坐标位置（乘 s 换回屏幕像素） */
  let ox, oy;
  if (!FT_MOBILE && FT_STATE.win.x != null && FT_STATE.win.y != null) {
    ox = Math.round(FT_STATE.win.x * s);
    oy = Math.round(FT_STATE.win.y * s);
  } else {
    ox = Math.round((W - winW) / 2);
    oy = Math.round((H - winH) / 2);
    if (!FT_MOBILE) { FT_STATE.win.x = ox / s; FT_STATE.win.y = oy / s; }
  }
  /* 保证窗口不会被拖出屏幕：标题栏至少留 80px 可见 */
  ox = clamp(ox, -(winW - 80), W - 80);
  oy = clamp(oy, 0, Math.max(0, H - FTL.HEADER * s - 4));
  const alpha = a * blend;

  if (alpha <= 0.005) {
    return;
  }

  const gmx = (S.mx - ox) / s;
  const gmy = (S.my - oy) / s;
  const hits = (x, y, w, h) => gmx >= x && gmx <= x + w && gmy >= y && gmy <= y + h;

  /* 给预览/测试用的几何信息 */
  FT_STATE.dbg = { ox, oy, s, sliders: [] };

  if (!S.down[0]) {
    FT_STATE.drag = null;
    FT_STATE.listDrag = null;
    /* 窗口拖动结束：把设计坐标位置持久化（参考项目 saveLayout） */
    if (FT_STATE.winDrag && !FT_MOBILE) {
      try { localStorage.setItem('erosclient-ft-layout', JSON.stringify({ x: FT_STATE.win.x, y: FT_STATE.win.y, cat: FT_STATE.cat })); } catch (_) {}
    }
    FT_STATE.winDrag = null;
  }

  /* 标题栏拖动移动窗口：gmy 落在 header 内、且不在最右侧 config 文字上 */
  if (!FT_MOBILE) {
    const inHeader = gmx >= 0 && gmx <= FTL.W && gmy >= 0 && gmy <= FTL.HEADER;
    if (S.clicked[0] && inHeader) {
      FT_STATE.winDrag = { mx: S.mx, my: S.my, x: FT_STATE.win.x, y: FT_STATE.win.y };
    }
    if (FT_STATE.winDrag && S.down[0]) {
      FT_STATE.win.x = FT_STATE.winDrag.x + (S.mx - FT_STATE.winDrag.mx) / s;
      FT_STATE.win.y = FT_STATE.winDrag.y + (S.my - FT_STATE.winDrag.my) / s;
      /* clamp 同绘制：标题栏留 80px */
      const maxX = (W - 80) / s, minX = -(winW - 80) / s;
      const maxY = (H - FTL.HEADER * s - 4) / s;
      FT_STATE.win.x = clamp(FT_STATE.win.x, minX, maxX);
      FT_STATE.win.y = clamp(FT_STATE.win.y, 0, maxY);
    }
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(ox, oy);
  ctx.scale(s, s);

  const X = 0;
  const Y = 0;

  /* 廉价投影：两层递减圆角矩形，不用 shadowBlur（软件光栅下太贵） */
  for (let i = 2; i >= 1; i -= 1) {
    fillRR(X - i * 2, Y - i * 2, FTL.W + i * 4, FTL.H + i * 4, FTL.RADIUS + i * 2, [0, 0, 0], 0.06, CORNER_TOP | CORNER_BOTTOM);
  }

  fillRR(X, Y, FTL.W, FTL.H, FTL.RADIUS, FTC.window, 1, CORNER_TOP | CORNER_BOTTOM);

  /* ── header ── */
  fillRR(X, Y, FTL.W, FTL.HEADER, FTL.RADIUS, FTC.header, 1, CORNER_TOP);
  fillRR(X, Y, FTL.W, 1, 0, FTC.headerTop, 1, 0);

  setFont(17, true);
  text(FTL.PAD + 2, Y + (FTL.HEADER - 17) / 2, 'Eros', FTC.logo, 1, false, true, 17);

  setFont(9.5, false);
  const tag = 'FATALITY STYLE';
  const tagW = tw(tag, 9.5, false);
  fillRR(FTL.PAD + 2 + tw('Eros', 17, true) + 8, Y + (FTL.HEADER - 13) / 2, tagW + 10, 13, 2, FTC.accentDim, 0.9, 0);
  text(FTL.PAD + 2 + tw('Eros', 17, true) + 13, Y + (FTL.HEADER - 13) / 2 + 2.5, tag, [255, 220, 216], 0.95, false, false, 9.5);

  const cfg = window.ErosClientConfig;
  const cfgName = cfg && typeof cfg.active === 'function' ? cfg.active() : 'Default';
  setFont(10, false);
  const cfgLabel = `config: ${cfgName}`;
  const cfgW = tw(cfgLabel, 10, false);
  text(FTL.W - FTL.PAD - cfgW, Y + (FTL.HEADER - 10) / 2, cfgLabel, FTC.muted, 0.95, false, false, 10);

  /* ── sidebar ── */
  const sideY = FTL.HEADER;
  const sideH = FTL.H - FTL.HEADER - FTL.FOOTER;
  fillRR(X + FTL.SIDEBAR - 1, sideY, 1, sideH, 0, FTC.divider, 1, 0);

  const tabStep = ftTabStep();
  const tabH = ftTabH();
  const tabF = FTL.TAB_FONT || 11;
  const tabIconX = FTL.SIDEBAR < 70 ? 9 : 11;
  const tabTextX = FTL.SIDEBAR < 70 ? 24 : 26;

  for (let i = 0; i < CATS.length + 1; i += 1) {
    const tabY = sideY + ftTabGap() + i * tabStep;
    const tabActive = FT_STATE.cat === i;
    const hover = hits(2, tabY, FTL.SIDEBAR - 4, tabH);
    const act = ftAnim(`tab${i}`, tabActive ? 1 : 0, dt, 18);

    if (tabActive) {
      fillRR(4, tabY, FTL.SIDEBAR - 8, tabH, 3, FTC.tabActive, 1, 0);
      fillRR(4, tabY + tabH * 0.22, 2, tabH * 0.56, 1, FTC.accent, 1, 0);
    } else if (hover) {
      fillRR(4, tabY, FTL.SIDEBAR - 8, tabH, 3, FTC.field, 0.7, 0);
    }

    const iconColor = lerpC(FTC.icon, FTC.accent, act);
    const labelColor = lerpC(hover ? FTC.tabTextHover : FTC.tabText, FTC.tabTextActive, act);

    text(tabIconX, tabY + (tabH - tabF - 1) / 2, (i < CATS.length ? (FT_ICONS[CATS[i]] || 'B') : 'C'), iconColor, 1, false, false, tabF + 2, true);
    text(tabTextX, tabY + (tabH - tabF) / 2, (i < CATS.length ? CATS[i] : 'Config'), labelColor, 1, false, tabActive, tabF);

    if (S.clicked[0] && hover) {
      FT_STATE.cat = i;
      FT_STATE.scroll = 0;
      FT_STATE.scrollEase = 0;
    }
  }

  /* 侧栏底部：启用计数 */
  const onCount = MODS.filter((m) => m.on).length;
  setFont(9, false);
  text(11, Y + FTL.H - FTL.FOOTER - 46, `${onCount} active`, FTC.sideTextEnabled, 0.9, false, false, 9);
  text(11, Y + FTL.H - FTL.FOOTER - 32, `${MODS.length} modules`, FTC.sideText, 0.85, false, false, 9);
  text(11, Y + FTL.H - FTL.FOOTER - 18, 'beta', FTC.accent, 0.85, false, true, 9);

  /* ── content ── */
  const contentX = FTL.SIDEBAR + FTL.PAD;
  const contentW = FTL.W - FTL.SIDEBAR - FTL.PAD * 2;
  const contentTop = sideY + FTL.PAD;
  const contentH = sideH - FTL.PAD * 2;

  /* 全局搜索（Ctrl+F / 右上角搜索栏）：与其余 style 共用同一套 __erosFilter，
     让 BanCN-Re 参考项目里的「按名称与配置实时过滤」在 Fatality 里也生效。 */
  const rawMods = BY_CAT[FT_STATE.cat] || [];
  const mods = (typeof window.__erosFilter === 'function') ? window.__erosFilter(rawMods) : rawMods;
  const cols = Math.max(1, Math.floor((contentW + FTL.COL_GAP) / (FTL.MIN_COL + FTL.COL_GAP)));
  const colW = (contentW - (cols - 1) * FTL.COL_GAP) / cols;
  const colHeights = new Array(cols).fill(0);
  const cards = [];

  for (const mod of mods) {
    const h = ftCardHeight(mod);
    let col = 0;

    for (let i = 1; i < cols; i += 1) {
      if (colHeights[i] < colHeights[col] - 0.5) {
        col = i;
      }
    }

    cards.push({ mod, x: contentX + col * (colW + FTL.COL_GAP), y: contentTop + colHeights[col], w: colW, h });
    colHeights[col] += h + FTL.GROUP_GAP;
  }

  const totalH = Math.max(...colHeights, contentH);
  const maxScroll = Math.max(0, totalH - contentH);

  /* ── 侧栏模块索引（BanCN-Re 参考：当前分类模块实时列出 + 点击平滑定位）──
     位置在分类 tabs 下方、底部统计上方；x 在侧栏内，不与内容卡片重叠。 */
  if (FT_STATE.cat < CATS.length && mods.length) {
    const idxTop = sideY + ftTabGap() + (CATS.length + 1) * tabStep + 8;
    const idxBottom = Y + FTL.H - FTL.FOOTER - 54;
    const idxAvail = Math.max(0, idxBottom - idxTop);
    const idxRow = FT_MOBILE ? 30 : 14;
    const visibleN = Math.max(0, Math.floor(idxAvail / idxRow));
    FT_STATE.sideMax = Math.max(0, mods.length - visibleN);
    if (S.wheel !== 0 && hits(2, idxTop, FTL.SIDEBAR - 4, idxAvail)) {
      FT_STATE.sideScroll = clamp(FT_STATE.sideScroll + S.wheel, 0, FT_STATE.sideMax);
      S.wheel = 0;
    }
    FT_STATE.sideScroll = clamp(FT_STATE.sideScroll, 0, FT_STATE.sideMax);
    try {
      ctx.save();
      ctx.beginPath();
      ctx.rect(2, idxTop - 2, FTL.SIDEBAR - 4, idxAvail + 4);
      ctx.clip();
      let iy = idxTop;
      setFont(FT_MOBILE ? 11 : 9, false);
      for (let i = FT_STATE.sideScroll | 0; i < Math.min(mods.length, (FT_STATE.sideScroll | 0) + visibleN + 1); i += 1) {
        const m = mods[i];
        const active = FT_STATE.sideActive === m.name;
        if (active) {
          fillRR(4, iy - 1, FTL.SIDEBAR - 8, idxRow - 1, 2, FTC.tabActive, 1, 0);
          fillRR(4, iy + (idxRow - 1) * 0.22, 2, (idxRow - 1) * 0.56, 1, FTC.accent, 1, 0);
        }
        const c = active ? FTC.sideTextActive
          : (m.on ? FTC.sideTextEnabled : FTC.sideText);
        text(FT_MOBILE ? 12 : 11, iy + (idxRow - 10) / 2, ftFit(modName ? modName(m) : m.name, FT_MOBILE ? 11 : 9, false, FTL.SIDEBAR - 16), c, 1, false, false, FT_MOBILE ? 11 : 9);
        if (S.clicked[0] && hits(2, iy - 1, FTL.SIDEBAR - 4, idxRow)) {
          FT_STATE.sideActive = m.name;
          const targetY = ftCardTargetY(mods, m.name, contentW, cols, colW);
          FT_STATE.scroll = clamp(targetY, 0, maxScroll);
          ftToast(modName ? modName(m) : m.name);
        }
        iy += idxRow;
      }
      ctx.restore();
    } catch (_) {}
  }

  /* 桌面按住内容区上下拖动 = 滚动列表；滑条/窗口拖动优先占用按压状态。
   * 超过阈值才清 clicked[0]，避免按下滑条第一帧就丢掉调值点击。 */
  if (S.down[0] && !FT_STATE.drag && !FT_STATE.winDrag &&
      gmx > contentX - 4 && gmy > contentTop - 4 && gmy < contentTop + contentH + 4) {
    if (!FT_STATE.listDrag) FT_STATE.listDrag = { y: gmy, s: FT_STATE.scroll };
  } else {
    FT_STATE.listDrag = null;
  }
  if (FT_STATE.listDrag && S.down[0]) {
    const off = gmy - FT_STATE.listDrag.y;
    if (Math.abs(off) > 3) {
      FT_STATE.scroll = FT_STATE.listDrag.s - off;
      S.clicked[0] = false;
    }
  }

  if (typeof S.__ftScroll === 'number' && S.__ftScroll !== 0) {
    FT_STATE.scroll += S.__ftScroll;
    S.__ftScroll = 0;
  }

  if (S.wheel !== 0 && gmx > contentX - 4 && gmy > contentTop - 4 && gmy < contentTop + contentH + 4) {
    FT_STATE.scroll += S.wheel * 34;
    S.wheel = 0;
  }

  FT_STATE.scroll = clamp(FT_STATE.scroll, 0, maxScroll);

  if (gmy > contentTop - 4 && gmy < contentTop + contentH + 4 && gmx > contentX - 4) {
    const barW = 3;
    const barX = FTL.W - 5;
    const barH = Math.max(24, contentH * (contentH / totalH));
    const barY = contentTop + (contentH - barH) * (maxScroll > 0 ? clamp(FT_STATE.scroll / maxScroll, 0, 1) : 0);
    fillRR(barX, contentTop, barW, contentH, 1.5, [255, 255, 255], 0.04, 0);
    fillRR(barX, barY, barW, barH, 1.5, [255, 255, 255], 0.12, 0);
  }

  FT_STATE.scroll = clamp(FT_STATE.scroll, -20, maxScroll + 20);
  FT_STATE.scrollEase = animate(clamp(FT_STATE.scroll, 0, maxScroll), FT_STATE.scrollEase, clamp(dt * 14, 0, 1));

  /* 输入层要知道面板和内容区的真实屏幕坐标，才能区分「点」和「拖动滚动」 */
  try {
    window.__erosclientFt = {
      ready: true,
      mobile: FT_MOBILE,
      win: { x: ox, y: oy, w: winW, h: winH, s },
      content: { x: ox + contentX * s, y: oy + contentTop * s, w: contentW * s, h: contentH * s },
      scroll: FT_STATE.scroll,
      maxScroll,
      dragging: Boolean(FT_STATE.drag),
      cat: FT_STATE.cat
    };
  } catch (_) {}

  ctx.save();
  ctx.beginPath();
  ctx.rect(contentX - 2, contentTop - 2, contentW + 8, contentH + 4);
  ctx.clip();

  /* 1.9.18：CATS 之后多出来的一页就是 Config 页，整页交给共用列表渲染 */
  if (FT_STATE.cat >= CATS.length) {
    cfgDrawBody({
      x: contentX, y: contentTop, w: contentW, h: contentH,
      f: clamp(contentW / 430, 0.9, 1.15),
      gmx: gmx, gmy: gmy, dt: dt,
      colors: {
        bg: FTC.group, field: FTC.field, accent: FTC.accent,
        text: FTC.tabText, dim: FTC.muted, stroke: FTC.icon
      }
    });
    cfgDrawToast(contentX, contentTop, contentW, 1);
  } else
  for (const card of cards) {
    const y = card.y - FT_STATE.scrollEase;
    if (y > contentTop + contentH + 30 || y + card.h < contentTop - 30) {
      continue;
    }
    drawFtCard(card, y, dt, gmx, gmy);
  }

  ctx.restore();

  /* ── footer ── */
  const footY = FTL.H - FTL.FOOTER;
  fillRR(X, footY, FTL.W, FTL.FOOTER, 0, FTC.footer, 1, 0);
  fillRR(X, footY, FTL.W, 1, 0, FTC.divider, 1, 0);

  setFont(9, false);
  const footTip = FT_MOBILE ? '拖动滚动  ·  长按 = 右键  ·  点标题开关' : 'INSERT toggle  ·  drag header to move  ·  wheel scroll';
  text(FTL.PAD + 2, footY + (FTL.FOOTER - 9) / 2 - 0.5, footTip, FTC.muted, 0.9, false, false, 9);
  const footRight = FT_STATE.cat >= CATS.length ? ('Config · ' + cfgList().length) : (CATS[FT_STATE.cat] + ' · ' + mods.length);
  text(FTL.W - FTL.PAD - tw(footRight, 9, false), footY + (FTL.FOOTER - 9) / 2 - 0.5, footRight, FTC.sideText, 0.9, false, false, 9);

  /* 参考项目的 Config Save Toast：点侧栏索引 / 保存配置时短暂浮出 */
  if (FT_STATE.toast) {
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const age = now - FT_STATE.toastAt;
    if (age < 2200) {
      const ta = ftMotion('__toast', 1, dt, 10) * clamp((2200 - age) / 300, 0, 1);
      setFont(10, false);
      const tw2 = tw(FT_STATE.toast, 10, false);
      const tx = (FTL.W - tw2) / 2, ty = footY - 26;
      fillRR(tx - 12, ty - 5, tw2 + 24, 22, 3, [12, 12, 12], 0.96 * ta, 0);
      fillRR(tx - 12, ty - 5, tw2 + 24, 1, 0, FTC.accent, ta, 0);
      text(tx, ty, ftFit(FT_STATE.toast, 10, false, tw2), FTC.label, ta, false, false, 10);
    } else {
      FT_STATE.toast = '';
      FT_STATE.anim.set('__toast', 0);
    }
  }

  /* ── 颜色选择器沿用 Sol 的 ── */
  if (typeof drawPicker === 'function') {
    drawPicker(1, dt);
  }

  ctx.restore();

  FT_STATE.ready = true;
}

function drawFtCard(card, y, dt, gmx, gmy) {
  const mod = card.mod;
  const x = card.x;
  const w = card.w;
  const hoverCard = gmx >= x && gmx <= x + w && gmy >= y && gmy <= y + card.h;
  const onAnim = ftAnim(`on_${mod.name}`, mod.on ? 1 : 0, dt, 16);

  fillRR(x, y, w, card.h, FTL.GROUP_R, FTC.group, 1, 0);
  fillRR(x, y, w, 1, 0, FTC.groupBorder, hoverCard ? 0.9 : 0.5, 0);

  /* 标题栏：名字 + 眼睛 + 开关 chip */
  const nameX = x + 9;
  const nameY = y + (FTL.TITLE_H - 13) / 2;
  const chipX = x + w - 9 - FTL.CHIP_W;
  const chipY = y + (FTL.TITLE_H - FTL.CHIP_H) / 2;
  const eyeX = chipX - 20;

  setFont(11, true);
  const label = modName ? modName(mod) : mod.name;
  text(nameX, nameY, ftFit(label, 11, true, w - 70), mod.on ? FTC.title : lerpC(FTC.label, FTC.title, 0.35), 1, false, true, 11);

  /* 眼睛（Visible） */
  const vis = mod.settings[0];
  let handled = false;
  if (vis) {
    const eyeTop = y + (FTL.TITLE_H - 8) / 2;
    const eyeHover = gmx >= eyeX - 6 && gmx <= eyeX + 14 && gmy >= eyeTop - 6 && gmy <= eyeTop + 12;
    ftEye(eyeX, eyeTop, Boolean(vis.v), eyeHover ? FTC.iconHover : (vis.v ? FTC.icon : FTC.iconFaint), 1);

    if (S.clicked[0] && eyeHover) {
      vis.v = vis.v ? 0 : 1;
      handled = true;
    }
  }

  /* 开关 chip */
  const chipFill = lerpC(FTC.field, FTC.accent, onAnim);
  fillRR(chipX, chipY, FTL.CHIP_W, FTL.CHIP_H, FTL.CHIP_H / 2, chipFill, 1, 0);
  const knobX = lerp(chipX + 1.2, chipX + FTL.CHIP_W - FTL.CHIP_H + 1.2, onAnim);
  fillRR(knobX, chipY + 1.2, FTL.CHIP_H - 2.4, FTL.CHIP_H - 2.4, FTL.CHIP_H / 2, [246, 246, 246], 1, 0);

  /* 行 */
  const rows = ftRows(mod);
  let rowY = y + FTL.TITLE_H + 2;

  for (const setting of rows) {
    drawFtRow(mod, setting, x, rowY, w, dt, gmx, gmy);
    rowY += FTL.ROW_H;
  }

  const inTitle = gmy >= y - 1 && gmy <= y + FTL.TITLE_H + 2;

  /* 1.9.18：长按标题 = 展开/收起设置，连点两下 = 切开关 */
  if (!handled && hoverCard && inTitle) {
    if (window._solLong() && mod.name !== 'ClickGui') {
      if (CFG_UI.armed !== 'L:' + mod.name) {
        CFG_UI.armed = 'L:' + mod.name;
        mod.showSettings = (mod.showSettings === false);
      }
    } else if (S.clicked[0]) {
      if (mod.name === 'ClickGui') {
        try { uiToggle(); } catch (_) { S.open = false; }
      } else {
        setModuleOn(mod, !mod.on);
      }
    } else if (S.clicked[1]) {
      S.binding = mod;
    }
  }
}

function drawFtRow(mod, setting, x, y, w, dt, gmx, gmy) {
  const padX = 9;
  const hover = gmx >= x && gmx <= x + w && gmy >= y && gmy <= y + FTL.ROW_H;
  const labelX = x + padX;
  const rightX = x + w - padX;
  const labelW = Math.max(40, w - padX * 2 - FTL.FIELD_W - 10);

  if (hover) {
    fillRR(x, y, w, FTL.ROW_H - 1, 0, [255, 255, 255], 0.022, 0);
  }

  setFont(10, false);
  text(labelX, y + (FTL.ROW_H - 11) / 2, ftFit(setting.n, 10, false, labelW), hover ? FTC.labelHover : FTC.label, 0.92, false, false, 10);

  /* ── 布尔 ── */
  if (setting.t === 'b') {
    const box = FTL.CHECK;
    const bx = rightX - box;
    const by = y + (FTL.ROW_H - box) / 2 - 0.5;
    const tick = ftAnim(`chk_${mod.name}_${setting.n}`, setting.v ? 1 : 0, dt, 18);

    fillRR(bx, by, box, box, 2, setting.v ? FTC.accent : FTC.field, 1, 0);
    if (!setting.v) {
      ctx.strokeStyle = rgb([70, 70, 70], 0.9);
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, box - 1, box - 1);
    }

    if (tick > 0.02) {
      const cx = bx + box / 2;
      const cy = by + box / 2;
      ctx.save();
      ctx.strokeStyle = rgb(FTC.tick, tick);
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 2.6 * tick, cy + 0.2);
      ctx.lineTo(cx - 0.6 * tick, cy + 2.4 * tick);
      ctx.lineTo(cx + 2.8 * tick, cy - 2.6 * tick);
      ctx.stroke();
      ctx.restore();
    }

    if (hover && S.clicked[0]) setting.v = setting.v ? 0 : 1;
    return;
  }

  /* ── 数字 ── */
  if (setting.t === 'n') {
    const trackX = rightX - FTL.FIELD_W;
    const trackW = Math.max(1e-6, Number.isFinite(FTL.FIELD_W) ? FTL.FIELD_W : 1);
    const trackY = y + FTL.ROW_H / 2 - FTL.SLIDER_H / 2 + 2;
    /* 任何脏 min/max/v 都在绘制前归一，避免 pct=NaN 让 fillRR 收到 NaN 宽度、
     * 进而整帧绘制中断、后续帧再也点不到滑块。 */
    const sMin = Number.isFinite(+setting.min) ? +setting.min : 0;
    const sMax = Number.isFinite(+setting.max) && (+setting.max > sMin) ? +setting.max : (sMin + 1);
    const sStep = Number.isFinite(+setting.step) && (+setting.step > 0) ? +setting.step : 0;
    const sCur = Number.isFinite(+setting.v) ? clamp(+setting.v, sMin, sMax) : sMin;
    setting.min = sMin; setting.max = sMax; setting.step = sStep; setting.v = sCur;
    const span = Math.max(0.0001, sMax - sMin);
    const pct = clampN((sCur - sMin) / span, 0, 1, 0);

    fillRR(trackX, trackY, trackW, FTL.SLIDER_H, 2, FTC.field, 1, 0);
    fillRR(trackX, trackY, Math.max(2, trackW * pct), FTL.SLIDER_H, 2, FTC.accentDim, 0.85, 0);
    fillRR(trackX + Math.max(0, trackW * pct - 1.5), trackY - 1, 3, FTL.SLIDER_H + 2, 1.5, FTC.accent, 1, 0);

    setFont(9, false);
    const _vv = Number.isFinite(setting.v) ? setting.v : 0;
    const value = setting.step >= 1 ? String(Math.round(_vv)) : _vv.toFixed(2);
    const valueW = tw(value, 9, false);
    const handleX = trackX + Math.max(0, trackW * pct - 1.5);
    let valueX = trackX + trackW - 4 - valueW;

    if (Math.abs(valueX + valueW / 2 - handleX) < valueW / 2 + 4) {
      valueX = trackX + 4;
    }

    text(valueX, trackY + 2.5, value, FTC.fieldText, 1, false, false, 9);

    if (FT_STATE.dbg) {
      FT_STATE.dbg.sliders.push({ key: `${mod.name}.${setting.n}`, x: trackX, y: trackY, w: trackW, setting });
    }

    const onTrack = gmx >= trackX - 2 && gmx <= trackX + trackW + 2 &&
      gmy >= trackY - 3 && gmy <= trackY + FTL.SLIDER_H + 3;

    if (S.clicked[0] && onTrack) {
      FT_STATE.drag = setting;
    }

    if (FT_STATE.drag === setting && S.down[0]) {
      const nx = clampN((gmx - trackX) / trackW, 0, 1, 0);
      setSliderValue(setting, sMin + nx * span);
    }

    if (hover && S.wheel !== 0) {
      const step = Number.isFinite(setting.step) && setting.step > 0 ? setting.step : 0;
      setSliderValue(setting, setting.v + S.wheel * step);
      S.wheel = 0;
    }

    return;
  }

  /* ── 枚举 ── */
  if (setting.t === 'e') {
    const fw = FTL.FIELD_W;
    const fx = rightX - fw;
    const fy = y + (FTL.ROW_H - FTL.FIELD_H) / 2;
    const value = setting.vals[setting.v] || '';

    fillRR(fx, fy, fw, FTL.FIELD_H, FTL.FIELD_R, hover ? FTC.fieldHover : FTC.field, 1, 0);
    setFont(9, false);
    text(fx + 5, fy + 5, ftFit(value, 9, false, fw - 16), hover ? FTC.fieldTextHover : FTC.fieldText, 1, false, false, 9);
    ftChevron(fx + fw - 11, fy + 7.5, FTC.chevron, hover ? 0.9 : 0.6);

    if (hover && S.clicked[0]) setting.v = (setting.v + 1) % setting.vals.length;
    if (hover && S.clicked[1]) setting.v = (setting.v - 1 + setting.vals.length) % setting.vals.length;
    return;
  }

  /* ── 颜色 ── */
  if (setting.t === 'c') {
    const sw = 26;
    const sx = rightX - sw;
    const sy = y + (FTL.ROW_H - 12) / 2;
    const value = Array.isArray(setting.v) ? setting.v : [255, 255, 255, 255];

    fillRR(sx, sy, sw, 12, 2, [value[0], value[1], value[2]], 1, 0);
    ctx.strokeStyle = rgb([60, 60, 60], hover ? 1 : 0.7);
    ctx.lineWidth = 1;
    ctx.strokeRect(sx + 0.5, sy + 0.5, sw - 1, 11);

    if (hover && S.clicked[0]) {
      const [h0, s0, v0] = rgb2hsv(value[0], value[1], value[2]);
      S.picker = { st: h0, s: s0, v: v0, target: setting, justOpened: true };
    }
    return;
  }
}

;try{window.__SX_SEGS.push('modules/Visual/ClickGuiVesper.js')}catch(_){};

/* ===== modules/Visual/ClickGuiVesper.js ===== */
/* ===== modules/Visual/ClickGuiVesper.js ===== */
/* ═══════════════════════════════════════════════════════════════════════════
   ClickGui — Vesper 风格（由 output\vesper-gui 的实机采样移植到 canvas）

   色板（取自 vc::themeColor / menuTextCol / Menu Theme.Colour）：
     ACCENT #9646F0 → #E15AC8 · TEXT #DED8E4 · BG0 #0B0910 · BG1 #14111D · BG2 #1B1726
   尺寸：窗口 760x470 · 顶栏 46 · 左侧 rail 54 · 卡片 44 · 卡片圆角 10
         卡片双列网格 · 右侧设置抽屉 246 · 顶栏标题字距 2.5
   桌面按屏幕等比缩放；手机端 1:1 重排（单列满宽，不缩字）。
   本段与 ClickGui 主体、ClickGuiFatality 段同处一个作用域，直接复用
   ctx / S / W / H / K / CX / CY / rgb / lerp / clamp / MODS / BY_CAT / CATS。
   ═══════════════════════════════════════════════════════════════════════════ */

const VSP = {
  W: 760, H: 470, TOP: 46, RAIL: 54, PAD: 18,
  CARD_H: 44, GAP: 10, DRAWER: 246, R: 14, HEAD: 34, CHIP: 26, CHIP_H: 14
};

const VSC = {
  a1: [150, 70, 240], a2: [225, 90, 200],
  text: [222, 216, 228], dim: [124, 118, 138], faint: [86, 80, 98],
  bg0: [11, 9, 16], bg1: [20, 17, 29], bg2: [27, 23, 38], bg3: [34, 29, 48],
  white: [255, 255, 255]
};

const VST = {
  cat: 0, scroll: 0, sEase: 0, drawer: -1, dW: 0, dScroll: 0,
  drag: null, picker: null, map: new Map(), inited: false
};

function vsAnim(key, target, dt, speed) {
  const has = VST.map.has(key);
  const cur = has ? VST.map.get(key) : target;
  const nx = cur + (target - cur) * clamp(dt * speed, 0, 1);
  VST.map.set(key, nx);
  return nx;
}
function vsEased(key, dt) {
  const cur = VST.map.has(key) ? VST.map.get(key) : null;
  return cur === null ? 0 : cur;
}

function vsFont(px, bold) {
  ctx.font = (bold ? '700 ' : '400 ') + (Math.round(px * 100) / 100) + 'px "Product Sans","Segoe UI","Microsoft YaHei",system-ui,sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
}
function vsW(str, px, bold) {
  vsFont(px, bold);
  return ctx.measureText(str).width;
}
function vsT(x, y, str, c, alpha, bold, px) {
  if (str === undefined || str === null || str === '' || alpha <= 0.004) return 0;
  vsFont(px, bold);
  const w = ctx.measureText(str).width;
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.fillStyle = rgb(c, 1);
  ctx.fillText(String(str), Math.round(x * 2) / 2, Math.round(y * 2) / 2);
  ctx.globalAlpha = 1;
  return w;
}
function vsTS(x, y, str, c, alpha, bold, px, gap) {
  let cx = x;
  vsFont(px, bold);
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.fillStyle = rgb(c, 1);
  for (let i = 0; i < str.length; i++) {
    ctx.fillText(str[i], cx, Math.round(y * 2) / 2);
    cx += ctx.measureText(str[i]).width + gap;
  }
  ctx.globalAlpha = 1;
  return cx - x - gap;
}
function vsRR(x, y, w, h, r) {
  if (w < 0) { x += w; w = -w; }
  if (h < 0) { y += h; h = -h; }
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
function vsFill(x, y, w, h, r, c, alpha) {
  if (w <= 0 || h <= 0 || alpha <= 0.002) return;
  vsRR(x, y, w, h, r);
  ctx.fillStyle = rgb(c, alpha);
  ctx.fill();
}
function vsStroke(x, y, w, h, r, c, alpha, lw) {
  if (w <= 0 || h <= 0 || alpha <= 0.002) return;
  vsRR(x, y, w, h, r);
  ctx.strokeStyle = rgb(c, alpha);
  ctx.lineWidth = lw || 1;
  ctx.stroke();
}
function vsGrad(x, y, w, h, r, vertical) {
  if (w <= 0 || h <= 0) return null;
  vsRR(x, y, w, h, r);
  const g = vertical
    ? ctx.createLinearGradient(x, y, x, y + h)
    : ctx.createLinearGradient(x, y, x + w, y);
  g.addColorStop(0, rgb(VSC.a1, 1));
  g.addColorStop(1, rgb(VSC.a2, 1));
  return g;
}
function vsFillGrad(x, y, w, h, r, alpha, vertical) {
  const g = vsGrad(x, y, w, h, r, vertical);
  if (!g || alpha <= 0.002) return;
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.globalAlpha = 1;
}
function vsStrokeGrad(x, y, w, h, r, alpha, lw) {
  const g = vsGrad(x, y, w, h, r);
  if (!g || alpha <= 0.002) return;
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.strokeStyle = g;
  ctx.lineWidth = lw || 1;
  ctx.stroke();
  ctx.globalAlpha = 1;
}
function vsHit(mx, my, x, y, w, h) {
  return mx >= x && mx <= x + w && my >= y && my <= y + h;
}

/* rail 图标：纯路径，不依赖字体字形 */
function vsIcon(k, cx, cy, size, c, alpha) {
  const h = size / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.strokeStyle = rgb(c, 1);
  ctx.fillStyle = rgb(c, 1);
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (k === 0) {                       // Combat：交叉双刀
    ctx.beginPath();
    ctx.moveTo(-h * 0.66, h * 0.66); ctx.lineTo(h * 0.6, -h * 0.6);
    ctx.moveTo(-h * 0.18, -h * 0.7); ctx.lineTo(h * 0.7, h * 0.18);
    ctx.stroke();
  } else if (k === 1) {                // Movement：上箭头
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.78); ctx.lineTo(h * 0.72, h * 0.12);
    ctx.lineTo(0, -h * 0.1); ctx.lineTo(-h * 0.72, h * 0.12);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-h * 0.42, h * 0.62); ctx.lineTo(h * 0.42, h * 0.62); ctx.stroke();
  } else if (k === 2) {                // Player：头与肩
    ctx.beginPath(); ctx.arc(0, -h * 0.42, h * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, h * 0.72, h * 0.72, Math.PI * 1.12, Math.PI * 1.88); ctx.fill();
  } else if (k === 3) {                // Visual：眼睛
    ctx.beginPath(); ctx.ellipse(0, 0, h * 0.82, h * 0.46, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, h * 0.19, 0, Math.PI * 2); ctx.fill();
  } else if (k === 4) {                // Misc：三横
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(-h * 0.66, i * h * 0.48); ctx.lineTo(h * 0.66, i * h * 0.48); ctx.stroke();
    }
  } else {                             // Sandbox：方块
    ctx.strokeRect(-h * 0.62, -h * 0.62, h * 1.24, h * 1.24);
    ctx.beginPath(); ctx.moveTo(-h * 0.62, 0); ctx.lineTo(h * 0.62, 0); ctx.stroke();
  }
  ctx.restore();
}

/* 开关：Vesper 的 sw2，26x14，开态走紫→粉渐变 */
function vsSwitch(x, y, on, t) {
  const w = VSP.CHIP, h = VSP.CHIP_H, r = h / 2;
  const kx = x + r + (w - h) * clamp(t, 0, 1);
  if (t > 0.01) {
    const g = ctx.createLinearGradient(x, y, x + w, y);
    g.addColorStop(0, rgb(VSC.a1, 1));
    g.addColorStop(1, rgb(VSC.a2, 1));
    ctx.globalAlpha = clamp(t, 0, 1);
    ctx.fillStyle = g;
    vsRR(x, y, w, h, r); ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (t < 0.99) vsFill(x, y, w, h, r, VSC.white, 0.1 * (1 - t) + 0.06);
  ctx.beginPath(); ctx.arc(kx, y + h / 2, h / 2 - 2, 0, Math.PI * 2);
  ctx.fillStyle = rgb(VSC.white, 0.92); ctx.fill();
}

function vsNumFmt(v, step) {
  if (step >= 1) return String(Math.round(v));
  return (Math.round(v * 100) / 100).toFixed(2).replace(/0$/, '');
}
function vsSnap(v, min, max, step) {
  min = Number.isFinite(min) ? min : 0;
  max = Number.isFinite(max) && max > min ? max : (min + 1);
  const st = Number.isFinite(step) && step > 0 ? step : 0.01;
  if (!Number.isFinite(v)) return min;
  let x = Math.round((v - min) / st) * st + min;
  x = Math.round(x * 1e4) / 1e4;
  return clampN(x, min, max, min);
}
function vsSetOn(mod, v) {
  try { setModuleOn(mod, v); } catch (_) { mod.on = v; }
}
/* 触屏滚动入口：main.js 的 touchmove 直接驱这里，不靠 S.down 的按住状态——
 * Vesper 自己的拖动逻辑要求「按在卡片空白处起手」，卡片铺满内容区时等于滚不动。 */
window.__erosVsScrollBy = function (d) {
  VST.scroll = clamp(VST.scroll + d, 0, VST.maxScroll || 0);
  VST.sEase = VST.scroll;
};
window.__erosVsDragBusy = function () {
  return !!(VST.drag && VST.drag.kind && VST.drag.kind !== 'scroll');
};
window.__erosVsResetScroll = function () {
  VST.scroll = 0; VST.sEase = 0; VST.drag = null; VST.dScroll = 0;
};

function drawVesperClickGui(a, dt) {
  dt = Math.min(0.05, dt || 0.016);
  const cg = getMod('ClickGui');
  if (!cg) return;
  const mob = (typeof EROSCLIENT_MOBILE !== 'undefined') && EROSCLIENT_MOBILE;

  let pw = VSP.W, ph = VSP.H, pf = 1;
  if (mob) {
    pw = Math.min(W - 16, 620);
    ph = Math.min(H - 32, 640);
  } else {
    pf = Math.min(1, (W - 36) / VSP.W, (H - 36) / VSP.H);
  }
  const s = Math.max(0.0001, (S.inScale || 0.99) * K) * pf;
  const gmx = CX + (S.mx - CX) / s, gmy = CY + (S.my - CY) / s;

  const wantD = VST.drawer >= 0 ? (mob ? Math.min(pw * 0.74, VSP.DRAWER) : VSP.DRAWER) : 0;
  VST.dW = vsAnim('__vsdW', wantD, dt, 15);
  VST.sEase = vsAnim('__vsScroll', VST.scroll, dt, 14);

  ctx.save();
  ctx.translate(CX, CY); ctx.scale(s, s); ctx.translate(-CX, -CY);

  const x0 = CX - pw / 2, y0 = CY - ph / 2;
  const railW = mob ? 46 : VSP.RAIL;
  const contentX = x0 + railW + VSP.PAD;
  const contentW = pw - railW - VSP.PAD * 2;
  const viewTop = y0 + VSP.TOP + 6;
  const viewH = ph - VSP.TOP - 14;

  const list = (window._solF||((a)=>a))((BY_CAT && BY_CAT[VST.cat]) ? BY_CAT[VST.cat] : []);
  const cols = contentW >= 420 ? 2 : 1;
  const cw = (contentW - (cols - 1) * VSP.GAP) / cols;
  const rows = Math.max(1, Math.ceil(list.length / cols));
  const contentH = VSP.HEAD + rows * (VSP.CARD_H + VSP.GAP);
  const maxScroll = Math.max(0, contentH - viewH);
  VST.maxScroll = maxScroll;          // 触屏滚动要用同一个上限
  if (VST.scroll > maxScroll) VST.scroll = maxScroll;
  if (VST.scroll < 0) VST.scroll = 0;

  const dW = VST.dW;
  const dX = x0 + pw - dW;
  const inPanel = vsHit(gmx, gmy, x0, y0, pw, ph);
  const inContent = vsHit(gmx, gmy, contentX, viewTop, contentW, viewH);
  const inDrawer = dW > 4 && vsHit(gmx, gmy, dX, y0 + VSP.TOP, dW, ph - VSP.TOP);
  const closeBr = { x: x0 + pw - 34, y: y0 + 13, w: 20, h: 20 };

  /* ── 输入：先算命中，同帧生效 ───────────────────────────── */
  const clk = S.clicked, dn = S.down;

  // 关闭按钮
  if (clk[0] && vsHit(gmx, gmy, closeBr.x - 3, closeBr.y - 3, 26, 26)) {
    try { uiSetOpen(false); } catch (_) { S.open = false; }
    VST.drawer = -1; VST.picker = null; VST.drag = null;
    ctx.restore();
    return;
  }

  // rail
  const railPad = mob ? 8 : 11;
  const btn = mob ? 30 : 34;
  const railGap = mob ? 6 : 9;
  const railTotal = (CATS.length + 1) * btn + CATS.length * railGap;
  const railTop = y0 + VSP.TOP + Math.max(12, (ph - VSP.TOP - railTotal) / 2);
  let railHit = -1;
  for (let i = 0; i < CATS.length + 1; i++) {
    const by = railTop + i * (btn + railGap);
    if (vsHit(gmx, gmy, x0 + (railW - btn) / 2, by, btn, btn)) { railHit = i; break; }
  }
  if (railHit >= 0 && clk[0]) {
    VST.cat = railHit; VST.scroll = 0; VST.sEase = 0;
    VST.map.set('__vsScroll', 0);
    VST.drawer = -1; VST.picker = null;
  }

  // 抽屉：面板内点空白处收起（行内交互在 vsDrawerRows 里处理）
  if (!inDrawer && VST.drawer >= 0 && clk[0] && inPanel && !inContent) {
    // 面板内点击抽屉外空白：收起
    VST.drawer = -1; VST.picker = null;
  }

  // 内容区：滚轮
  if (S.wheel && !inDrawer) {
    if (inContent || inPanel) VST.scroll = clamp(VST.scroll + S.wheel * 48, 0, maxScroll);
  }

  // 内容区：卡片点击（抽屉打开时右侧被遮，只判未被遮挡区域）
  let cardHit = -1, chevHit = -1, rowIdx = -1;
  if (!inDrawer && vsHit(gmx, gmy, contentX, viewTop, contentW, viewH)) {
    const top = viewTop + VSP.HEAD - VST.sEase;
    for (let i = 0; i < list.length; i++) {
      const cI = i % cols, rI = Math.floor(i / cols);
      const cx = contentX + cI * (cw + VSP.GAP);
      const cy = top + rI * (VSP.CARD_H + VSP.GAP);
      if (cy > viewTop + viewH || cy + VSP.CARD_H < viewTop) continue;
      if (vsHit(gmx, gmy, cx, cy, cw, VSP.CARD_H)) {
        rowIdx = i;
        /* 开关占 [cx+cw-13-CHIP, cx+cw-13]，chevron 单独放在其左侧 15px 处。
           旧代码用 gmx>cx+cw-30 判 chevron，热区正好压在开关右半边，
           导致「点开关打开设置、设置箭头和开关叠在一起」。 */
        const swX = cx + cw - 13 - VSP.CHIP;
        const chX = swX - 15;
        if (gmx >= swX) cardHit = i;                                   // 开关：切模块
        else if (gmx >= chX - 8 && gmx <= chX + 8) chevHit = i;         // 箭头：开设置
        else cardHit = i;                                              // 卡片其余：切模块
        break;
      }
    }
  }

  if (clk[0] && cardHit >= 0) {
    const m = list[cardHit];
    /* 1.9.18：长按卡片 = 开/关抽屉（也就是设置面板），连点两下 = 切开关 */
    if (window._solLong()) {
      const mi = MODS.indexOf(m);
      VST.drawer = (VST.drawer === mi) ? -1 : mi;
      VST.dScroll = 0; VST.picker = null; VST.drag = null;
    } else {
      // 单击即切换；长按已经用于开抽屉，不需要再靠双击区分
      vsSetOn(m, !m.on);
    }
  }
  if (clk[0] && chevHit >= 0) {
    const m = list[chevHit];
    const mi = MODS.indexOf(m);
    VST.drawer = (VST.drawer === mi) ? -1 : mi;
    VST.dScroll = 0; VST.picker = null; VST.drag = null;
  }

  // 内容区空白处拖动滚动
  /* 手机端允许从卡片上起手滚动（卡片铺满内容区，要求空白处起手等于不能滚） */
  const _vsStart = mob || (cardHit < 0 && chevHit < 0 && rowIdx < 0);
  if (dn[0] && !inDrawer && !VST.drag && inContent && _vsStart) {
    VST.drag = { kind: 'scroll', y0: gmy, s0: VST.scroll };
  }
  if (VST.drag && VST.drag.kind === 'scroll') {
    if (dn[0]) {
      VST.scroll = clamp(VST.drag.s0 - (gmy - VST.drag.y0), 0, maxScroll);
    } else {
      VST.drag = null;
    }
  }
  // 滑条 / 取色器拖动收尾
  if (VST.drag && VST.drag.kind !== 'scroll' && !dn[0]) VST.drag = null;

  /* ── 绘制 ─────────────────────────────────────────────── */
  // 面板投影
  if (FX() > 0) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.62)';
    ctx.shadowBlur = fxBlur(30);
    ctx.shadowOffsetY = 10;
    vsRR(x0, y0, pw, ph, VSP.R); ctx.fillStyle = 'rgba(0,0,0,0.9)'; ctx.fill();
    ctx.restore();
  }
  const bgG = ctx.createLinearGradient(x0, y0, x0, y0 + ph);
  bgG.addColorStop(0, rgb([22, 18, 32], 1));
  bgG.addColorStop(0.62, rgb(VSC.bg1, 1));
  bgG.addColorStop(1, rgb(VSC.bg0, 1));
  vsRR(x0, y0, pw, ph, VSP.R); ctx.fillStyle = bgG; ctx.fill();
  vsStroke(x0, y0, pw, ph, VSP.R, VSC.white, 0.11, 1);

  // 顶栏（颜色要 clamp 在圆角内）
  ctx.save();
  vsRR(x0, y0, pw, ph, VSP.R); ctx.clip();
  vsFill(x0, y0, pw, VSP.TOP, 0, VSC.white, 0.028);
  vsFill(x0, y0 + VSP.TOP - 1, pw, 1, 0, VSC.white, 0.09);
  ctx.restore();

  // logo 方块 + 标题
  const lx = x0 + 17, ly = y0 + 14, ls = 18;
  vsFillGrad(lx, ly, ls, ls, 6, 1, false);
  vsT(lx + ls / 2 - vsW('V', 11, true) / 2, ly + 3.2, 'V', VSC.white, 1, true, 11);
  vsTS(lx + ls + 10, y0 + 15, 'VESPER', VSC.text, 0.96, true, 13, 2.4);

  const curCat = VST.cat >= CATS.length ? 'CONFIG' : (CATS[VST.cat] || 'Combat');
  const rightTip = 'erosclient · ' + curCat.toUpperCase();
  const tw2 = vsW(rightTip, 9.5, false);
  vsT(closeBr.x - 14 - tw2, y0 + 18, rightTip, VSC.dim, 0.9, false, 9.5);

  // 关闭 ×
  const chOver = vsHit(gmx, gmy, closeBr.x - 3, closeBr.y - 3, 26, 26);
  if (chOver) vsFill(closeBr.x, closeBr.y, 20, 20, 6, VSC.white, 0.1);
  ctx.save();
  ctx.strokeStyle = rgb(VSC.text, chOver ? 0.95 : 0.5);
  ctx.lineWidth = 1.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(closeBr.x + 6, closeBr.y + 6); ctx.lineTo(closeBr.x + 14, closeBr.y + 14);
  ctx.moveTo(closeBr.x + 14, closeBr.y + 6); ctx.lineTo(closeBr.x + 6, closeBr.y + 14);
  ctx.stroke();
  ctx.restore();

  // rail 背景
  ctx.save();
  vsRR(x0, y0, pw, ph, VSP.R); ctx.clip();
  vsFill(x0, y0 + VSP.TOP, railW, ph - VSP.TOP, 0, [0, 0, 0], 0.26);
  vsFill(x0 + railW - 1, y0 + VSP.TOP, 1, ph - VSP.TOP, 0, VSC.white, 0.06);
  ctx.restore();

  for (let i = 0; i < CATS.length + 1; i++) {
    const by = railTop + i * (btn + railGap);
    const bx = x0 + (railW - btn) / 2;
    const on = i === VST.cat;
    const hov = vsHit(gmx, gmy, bx, by, btn, btn);
    const acc = vsAnim('__vsRail' + i, on ? 1 : 0, dt, 14);
    if (acc > 0.01) vsFillGrad(bx, by, btn, btn, 9, acc, true);
    else if (hov) vsFill(bx, by, btn, btn, 9, VSC.white, 0.06);
    if (i < CATS.length) {
      vsIcon(i, bx + btn / 2, by + btn / 2, btn * 0.5,
        acc > 0.5 ? VSC.white : (hov ? VSC.text : VSC.dim), acc > 0.5 ? 0.98 : 0.85);
    } else {
      vsT(bx + btn / 2 - vsW('C', 12, true) / 2, by + btn / 2 - 6, 'C',
        acc > 0.5 ? VSC.white : (hov ? VSC.text : VSC.dim), acc > 0.5 ? 0.98 : 0.85, true, 12);
    }
    if (acc > 0.02) {
      // 选中指示条
      vsFillGrad(x0 + 1, by + btn * 0.28, 2.5, btn * 0.44, 1.5, acc, true);
    }
  }

  // 内容区（裁剪后可滚动）
  ctx.save();
  vsRR(contentX - 2, viewTop, contentW + 4, viewH, 8); ctx.clip();

  const tStart = viewTop - VST.sEase;
  const catCount = list.length;
  const onCount = list.filter(m => m.on).length;
  vsT(contentX, tStart + 7, curCat, VSC.text, 0.96, true, 16);
  vsT(contentX + vsW(curCat, 16, true) + 9, tStart + 11,
    (VST.cat >= CATS.length ? (cfgList().length + ' 个配置') : (onCount + '/' + catCount + ' on')),
    VSC.dim, 0.95, false, 10.5);
  vsT(contentX + contentW - vsW('settings ▸', 10, false), tStart + 11, 'settings ▸', VSC.faint, 0.9, false, 10);

  /* 1.9.18：Config 页 —— 保存 / 加载 / 导出 在上，配置列表在下 */
  if (VST.cat >= CATS.length) {
    cfgDrawBody({
      x: contentX, y: viewTop + Math.round(VSP.HEAD * 0.55),
      w: contentW, h: viewH - Math.round(VSP.HEAD * 0.55),
      f: clamp(contentW / 430, 0.9, 1.15),
      gmx: gmx, gmy: gmy, dt: dt,
      colors: {
        bg: [18, 18, 22], field: [40, 40, 47], accent: [126, 106, 255],
        text: VSC.text, dim: VSC.dim, stroke: VSC.white
      }
    });
    cfgDrawToast(contentX, viewTop, contentW, 1);
  }

  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    const cI = i % cols, rI = Math.floor(i / cols);
    const cx = contentX + cI * (cw + VSP.GAP);
    const cy = tStart + VSP.HEAD + rI * (VSP.CARD_H + VSP.GAP);
    if (cy > viewTop + viewH + 2 || cy + VSP.CARD_H < viewTop - 2) continue;

    const hov = (rowIdx === i);
    const openDrawer = VST.drawer === MODS.indexOf(m);
    const tOn = vsAnim('__vsC' + i + '_' + VST.cat, m.on ? 1 : 0, dt, 12);
    const tHov = vsAnim('__vsH' + i + '_' + VST.cat, hov ? 1 : 0, dt, 18);

    vsFill(cx, cy, cw, VSP.CARD_H, 10, VSC.white, 0.042 + 0.045 * tHov);
    if (tOn > 0.01) {
      vsFillGrad(cx, cy, cw, VSP.CARD_H, 10, 0.11 * tOn + 0.06 * tHov, false);
      vsStrokeGrad(cx, cy, cw, VSP.CARD_H, 10, 0.30 * tOn, 1);
    } else {
      vsStroke(cx, cy, cw, VSP.CARD_H, 10, VSC.white, 0.055 + 0.04 * tHov, 1);
    }
    if (openDrawer) vsStrokeGrad(cx, cy, cw, VSP.CARD_H, 10, 0.7, 1.2);
    // 左侧色条
    if (tOn > 0.02) vsFillGrad(cx + 1, cy + 10, 2.5, VSP.CARD_H - 20, 1.5, tOn, true);

    const nameC = tOn > 0.5 ? VSC.white : VSC.text;
    vsT(cx + 13, cy + 12.5, m.name, nameC, 0.94 + 0.05 * tOn, tOn > 0.5, 12.5);

    // 描述（高度够才画）
    const desc = String(m.desc || '');
    if (desc) {
      /* 描述需在 chevron 热区左边缘（cx+cw-13-CHIP-15-8）之前收尾 */
      const maxW = cw - 13 - VSP.CHIP - 15 - 8 - 6;
      let d = desc;
      vsFont(10, false);
      if (ctx.measureText(d).width > maxW) {
        while (d.length > 3 && ctx.measureText(d + '…').width > maxW) d = d.slice(0, -1);
        d += '…';
      }
      vsT(cx + 13, cy + 27, d, VSC.dim, 0.72, false, 10);
    }

    // 开关
    vsSwitch(cx + cw - 13 - VSP.CHIP, cy + (VSP.CARD_H - VSP.CHIP_H) / 2, m.on, tOn);

    // chevron（hover 才明显）
    const chA = 0.34 + 0.5 * tHov + (openDrawer ? 0.5 : 0);
    ctx.save();
    ctx.strokeStyle = rgb(VSC.text, clamp(chA, 0, 1));
    ctx.lineWidth = 1.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const chx = cx + cw - 13 - VSP.CHIP - 15 + (openDrawer ? 2 : 0), chy = cy + VSP.CARD_H / 2;
    ctx.beginPath();
    if (openDrawer) { ctx.moveTo(chx + 4, chy - 2.5); ctx.lineTo(chx + 1.5, chy); ctx.lineTo(chx + 4, chy + 2.5); }
    else { ctx.moveTo(chx, chy - 2.5); ctx.lineTo(chx + 2.5, chy); ctx.lineTo(chx, chy + 2.5); }
    ctx.stroke();
    ctx.restore();
  }

  if (!list.length) {
    vsT(contentX, tStart + VSP.HEAD + 6, 'no modules in this category', VSC.faint, 0.8, false, 11);
  }

  // 滚动条
  if (maxScroll > 0.5) {
    const sbH = Math.max(24, viewH * (viewH / contentH));
    const sbY = viewTop + (viewH - sbH) * (VST.sEase / maxScroll);
    vsFill(contentX + contentW + 4, viewTop, 2, viewH, 1, VSC.white, 0.045);
    vsFillGrad(contentX + contentW + 4, sbY, 2, sbH, 1, 0.55, true);
  }
  ctx.restore();

  // 底部提示条
  const hintH = 22;
  ctx.save();
  vsRR(x0, y0, pw, ph, VSP.R); ctx.clip();
  vsFill(x0 + railW, y0 + ph - hintH, pw - railW, hintH, 0, [0, 0, 0], 0.28);
  vsFill(x0 + railW, y0 + ph - hintH, pw - railW, 1, 0, VSC.white, 0.06);
  ctx.restore();
  vsT(x0 + railW + VSP.PAD, y0 + ph - hintH + 6.5,
    'WHEEL / DRAG  scroll      ◂ ▸  card toggles module      ▸  opens settings',
    VSC.faint, 0.95, false, 9.5);

  /* ── 设置抽屉 ─────────────────────────────────────────── */
  if (dW > 2) {
    const mi = VST.drawer;
    const m = MODS[mi];
    const dy = y0 + VSP.TOP, dh = ph - VSP.TOP;
    ctx.save();
    vsRR(x0, y0, pw, ph, VSP.R); ctx.clip();
    vsFill(dX, dy, dW, dh, 0, VSC.bg2, 0.985);
    vsFill(dX, dy, 1, dh, 0, VSC.white, 0.1);
    // 抽屉头
    vsFill(dX + 1, dy, dW - 1, 44, 0, VSC.bg3, 0.75);
    vsFill(dX + 1, dy + 44, dW - 1, 1, 0, VSC.white, 0.08);
    if (m) {
      vsT(dX + 14, dy + 11, m.name, VSC.text, 0.97, true, 13);
      vsT(dX + 14, dy + 28, 'SETTINGS', VSC.faint, 0.95, false, 8.5);
      // 抽屉关闭
      const cbx = dX + dW - 26, cby = dy + 13;
      const hcb = vsHit(gmx, gmy, cbx - 3, cby - 3, 22, 22);
      if (hcb) vsFill(cbx - 2, cby - 2, 18, 18, 5, VSC.white, 0.1);
      ctx.save();
      ctx.strokeStyle = rgb(VSC.text, hcb ? 0.95 : 0.5);
      ctx.lineWidth = 1.3; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cbx + 4, cby + 4); ctx.lineTo(cbx + 11, cby + 11);
      ctx.moveTo(cbx + 11, cby + 4); ctx.lineTo(cbx + 4, cby + 11);
      ctx.stroke();
      ctx.restore();
      if (hcb && clk[0]) { VST.drawer = -1; VST.picker = null; VST.drag = null; }
    }
    // 设置列表
    if (m) {
      ctx.save();
      vsRR(dX + 1, dy + 45, dW - 2, dh - 45, 0); ctx.clip();
      vsDrawerRows(m, dt, gmx, gmy, dX, dW, dy + 45, dh - 45);
      ctx.restore();
    }
    ctx.restore();
  }

  ctx.restore();
}

/* 抽屉设置行：绘制 + 命中，返回被点中的设置项名（供调试） */
function vsDrwLayout(m, dW) {
  // 每项高度；c 类打开 picker 时额外 96
  let y = 0;
  const rows = [];
  m.settings.forEach((st, idx) => {
    if (st.vis === false) return;
    let h = 34;
    if ((st.t === 'n' || st.t === 's')) h = 42;
    if (st.t === 'c') h = 42;
    const hasPick = VST.picker && VST.picker.set === st;
    if (hasPick) h += 96;
    rows.push({ st: st, idx: idx, y: y, h: h, hasPick: hasPick });
    y += h;
  });
  return { rows: rows, total: y };
}

function vsDrawerRows(m, dt, gmx, gmy, dX, dW, top, avail) {
  const lay = vsDrwLayout(m, dW);
  const maxS = Math.max(0, lay.total + 14 - avail);
  VST.dScroll = clamp(VST.dScroll, 0, maxS);
  // 滚轮在抽屉内
  if (S.wheel && vsHit(gmx, gmy, dX, top, dW, avail)) {
    VST.dScroll = clamp(VST.dScroll + S.wheel * 44, 0, maxS);
  }
  const pad = 14, innerW = dW - pad * 2;
  const clk = S.clicked, dn = S.down;

  for (const r of lay.rows) {
    const ry = top + r.y - VST.dScroll + 6;
    if (ry > top + avail + 4 || ry + r.h < top - 4) continue;
    const st = r.st;
    const over = vsHit(gmx, gmy, dX + 6, ry, dW - 12, r.h);
    // 分隔线
    vsFill(dX + pad, ry + r.h - 1, innerW, 1, 0, VSC.white, 0.05);

    if (st.t === 'b') {
      const tOn = vsAnim('__vsB' + r.idx, st.v ? 1 : 0, dt, 14);
      vsT(dX + pad, ry + 10, st.n, VSC.text, 0.9, false, 11.5);
      vsSwitch(dX + dW - pad - VSP.CHIP, ry + 10, st.v, tOn);
      if (clk[0] && over) { st.v = st.v ? 0 : 1; if ('bs' in st) st.bs = st.v ? 1 : 0; }
    } else if (st.t === 'e') {
      const vals = st.vals || [];
      const cur = vals[st.v] !== undefined ? String(vals[st.v]) : '?';
      vsT(dX + pad, ry + 10, st.n, VSC.text, 0.9, false, 11.5);
      // 值胶囊
      const vw = Math.max(34, vsW(cur, 10, false) + 16);
      const vx = dX + dW - pad - vw;
      if (over) vsFill(vx, ry + 7, vw, 19, 6, VSC.white, 0.09);
      else vsFill(vx, ry + 7, vw, 19, 6, VSC.white, 0.055);
      vsT(vx + (vw - vsW(cur, 10, false)) / 2, ry + 11.5, cur, VSC.text, 0.92, false, 10);
      if (clk[0] && over && vals.length) st.v = (st.v + 1) % vals.length;
    } else if ((st.t === 'n' || st.t === 's')) {
      const min = Number.isFinite(+st.min) ? +st.min : 0;
      const max = Number.isFinite(+st.max) && (+st.max > min) ? +st.max : (min + 1);
      const step = Number.isFinite(+st.step) && (+st.step > 0) ? +st.step : 0.1;
      const cur = clampN(Number(st.v), min, max, min);
      st.min = min; st.max = max; st.step = step; st.v = cur;
      const frac = clampN((cur - min) / Math.max(1e-6, max - min), 0, 1, 0);
      vsT(dX + pad, ry + 8, st.n, VSC.text, 0.9, false, 11.5);
      const vtxt = vsNumFmt(cur, step);
      vsT(dX + dW - pad - vsW(vtxt, 10.5, false), ry + 8.5, vtxt, VSC.dim, 0.95, false, 10.5);
      const bx = dX + pad, bw = Math.max(1e-6, Number.isFinite(innerW) ? innerW : 1), by = ry + 27, bh = 4;
      vsFill(bx, by, bw, bh, 2, VSC.white, 0.09);
      if (frac > 0.001) vsFillGrad(bx, by, bw * frac, bh, 2, 1, false);
      ctx.beginPath();
      ctx.arc(bx + bw * frac, by + bh / 2, 4, 0, Math.PI * 2);
      ctx.fillStyle = rgb(VSC.white, 0.95); ctx.fill();
      // 拖动
      const hitBar = vsHit(gmx, gmy, bx - 4, by - 10, bw + 8, bh + 20);
      if (dn[0] && (clk[0] && hitBar || (VST.drag && VST.drag.kind === 'num' && VST.drag.set === st))) {
        if (clk[0] && hitBar) VST.drag = { kind: 'num', set: st, bx: bx, bw: bw };
        const nv = min + clampN((gmx - bx) / bw, 0, 1, 0) * (max - min);
        st.v = vsSnap(nv, min, max, step);
        if ('sliderEase' in st) st.sliderEase = clampN((st.v - min) / Math.max(1e-6, max - min), 0, 1, 0);
      }
      if (S.wheel && over) {
        st.v = vsSnap(cur + (S.wheel > 0 ? step : -step), min, max, step);
      }
    } else if (st.t === 'c') {
      const col = Array.isArray(st.v) ? st.v : [255, 255, 255, 255];
      vsT(dX + pad, ry + 12, st.n, VSC.text, 0.9, false, 11.5);
      const swx = dX + dW - pad - 34, swy = ry + 10, sww = 34, swh = 16;
      const isOpen = VST.picker && VST.picker.set === st;
      vsFill(swx, swy, sww, swh, 6, [col[0], col[1], col[2]], 1);
      vsStroke(swx, swy, sww, swh, 6, VSC.white, isOpen ? 0.6 : 0.22, 1);
      if (clk[0] && vsHit(gmx, gmy, swx - 4, swy - 6, sww + 8, swh + 12)) {
        if (isOpen) VST.picker = null;
        else {
          const hsv = rgb2hsv(col[0], col[1], col[2]);
          VST.picker = { set: st, h: hsv[0], s: hsv[1], v: hsv[2] };
        }
      }
      if (isOpen) {
        const p = VST.picker;
        const px = dX + pad, py = ry + 36, pw2 = innerW, ph2 = 62;
        // SV 方块
        const g1 = ctx.createLinearGradient(px, py, px + pw2, py);
        g1.addColorStop(0, 'rgba(255,255,255,1)');
        const base = hsv2rgb(p.h, 1, 1);
        g1.addColorStop(1, rgb(base, 1));
        ctx.fillStyle = g1;
        vsRR(px, py, pw2, ph2, 5); ctx.fill();
        const g2 = ctx.createLinearGradient(px, py, px, py + ph2);
        g2.addColorStop(0, 'rgba(0,0,0,0)');
        g2.addColorStop(1, 'rgba(0,0,0,1)');
        ctx.fillStyle = g2;
        vsRR(px, py, pw2, ph2, 5); ctx.fill();
        ctx.beginPath();
        ctx.arc(px + p.s * pw2, py + (1 - p.v) * ph2, 4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.96)'; ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1; ctx.stroke();
        // Hue 条
        const hy = py + ph2 + 8;
        const gh = ctx.createLinearGradient(px, hy, px + pw2, hy);
        for (let i = 0; i <= 6; i++) {
          const cc = hsv2rgb(i / 6, 1, 1);
          gh.addColorStop(i / 6, rgb(cc, 1));
        }
        ctx.fillStyle = gh;
        vsRR(px, hy, pw2, 9, 4); ctx.fill();
        ctx.beginPath();
        ctx.arc(px + p.h * pw2, hy + 4.5, 4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.96)'; ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.stroke();
        vsT(px, hy + 14, 'click-drag · right of card = colour', VSC.faint, 0.8, false, 8.5);

        // 拖动
        const inSV = vsHit(gmx, gmy, px, py, pw2, ph2);
        const inHue = vsHit(gmx, gmy, px, hy - 5, pw2, 19);
        if (clk[0]) {
          if (inSV) VST.drag = { kind: 'sv' };
          else if (inHue) VST.drag = { kind: 'hue' };
        }
        if (dn[0] && VST.drag) {
          if (VST.drag.kind === 'sv' || inSV) {
            if (VST.drag.kind !== 'sv' && inSV) VST.drag = { kind: 'sv' };
            if (VST.drag.kind === 'sv') {
              p.s = clamp((gmx - px) / pw2, 0, 1);
              p.v = clamp(1 - (gmy - py) / ph2, 0, 1);
            }
          }
          if (VST.drag.kind === 'hue' || inHue) {
            if (VST.drag.kind !== 'hue' && inHue) VST.drag = { kind: 'hue' };
            if (VST.drag.kind === 'hue') p.h = clamp((gmx - px) / pw2, 0, 1);
          }
          const rgbv = hsv2rgb(p.h, p.s, p.v);
          st.v = [Math.round(rgbv[0]), Math.round(rgbv[1]), Math.round(rgbv[2]), 255];
        }
      }
    } else if (st.t === 'k' || st.key !== undefined) {
      vsT(dX + pad, ry + 10, st.n, VSC.text, 0.9, false, 11.5);
      const kv = st.v ? String.fromCharCode(st.v) : 'NONE';
      vsT(dX + dW - pad - vsW(kv, 10.5, false), ry + 10.5, kv, VSC.dim, 0.95, false, 10.5);
    } else {
      vsT(dX + pad, ry + 10, st.n, VSC.dim, 0.7, false, 11);
    }
  }

  // 抽屉滚动条
  if (maxS > 0.5) {
    const sbH = Math.max(22, (avail - 10) * (avail / (lay.total + 14)));
    const sbY = top + (avail - sbH) * (VST.dScroll / maxS);
    vsFill(dX + dW - 3, top, 2, avail, 1, VSC.white, 0.05);
    vsFillGrad(dX + dW - 3, sbY, 2, sbH, 1, 0.5, true);
  }
}

/* 皮肤分派统一走 window：严格模式块级函数声明不跨段可见 */
window.drawFatalityClickGui = drawFatalityClickGui;
window.drawVesperClickGui = drawVesperClickGui;

/* ===== modules/Visual/Watermark.js ===== */
try{
/* 受限上下文（扩展隔离世界 / 无 DOM 沙箱）可能没有 Image 构造器：
 * 给一个 inert 占位对象，让整段仍能注册，7 Days 风格自然降级而非整段抛错。 */
const sevenImg=(typeof Image==='function')
  ? new Image()
  : { complete:false, naturalWidth:0, naturalHeight:0, src:'', addEventListener(){} };
let sevenTimer=0;
let sevenGlowSprite=null;
let sevenGlowSize=0;
function loadSeven(){
  const src=document.documentElement?.getAttribute('data-erosclient-seven')||'';
  if(src&&sevenImg.src!==src){
    sevenImg.src=src;
  }
}
sevenImg.addEventListener('load',()=>{
  if(sevenTimer){clearInterval(sevenTimer);sevenTimer=0;}
});
loadSeven();
sevenTimer=setInterval(loadSeven,500);

function sevenGlow(width){
  const radius=width*.525;
  const thickness=100;
  const outer=radius+thickness;
  const size=Math.ceil(outer*2+2);
  if(sevenGlowSprite&&sevenGlowSize===size){
    return sevenGlowSprite;
  }
  const canvas=document.createElement('canvas');
  canvas.width=size;
  canvas.height=size;
  const g=canvas.getContext('2d');
  const center=size/2;
  const edge=radius/outer;
  const gradient=g.createRadialGradient(center,center,0,center,center,outer);
  gradient.addColorStop(0,'rgba(255,0,0,.36)');
  gradient.addColorStop(edge,'rgba(255,0,0,.36)');
  gradient.addColorStop(edge+.1*(1-edge),'rgba(255,0,0,.28)');
  gradient.addColorStop(edge+.25*(1-edge),'rgba(255,0,0,.16)');
  gradient.addColorStop(edge+.5*(1-edge),'rgba(255,0,0,.06)');
  gradient.addColorStop(edge+.75*(1-edge),'rgba(255,0,0,.015)');
  gradient.addColorStop(1,'rgba(255,0,0,0)');
  g.fillStyle=gradient;
  g.beginPath();
  g.arc(center,center,outer,0,Math.PI*2);
  g.fill();
  sevenGlowSprite=canvas;
  sevenGlowSize=size;
  return canvas;
}

function drawWatermark(dt){
  /* 大厅同样显示：Only In Game 默认关，用户可在设置里开回仅对局显示 */
  if(typeof window.__erosHudInGame==='function'&&!window.__erosHudInGame('Watermark',false)) return;
  ctx.save(); ctx.scale(K,K);
  const wm=getMod('Watermark');
  wm.anim=clamp(animate(wm.on?1:0,wm.anim,dt*10),0,1);
  if(wm.anim<0.01){ ctx.restore(); return; }
  const layout=hudElement('Watermark',20,20,200,45);
  const scS=wm.settings.find(s=>s.n==='Scale'), opS=wm.settings.find(s=>s.n==='Opacity'),
        oxS=wm.settings.find(s=>s.n==='Offset X'), oyS=wm.settings.find(s=>s.n==='Offset Y');
  const wmScale=clamp(Number(scS?scS.v:1)||1,0.4,2);
  const wmAlpha=clamp(opS?Number(opS.v):1,0,1);
  const px=lerp(layout.x-220,layout.x,wm.anim)+Number(oxS?oxS.v:0),
        py=lerp(layout.y-220,layout.y,wm.anim)+Number(oyS?oyS.v:0);

  const stS=wm.settings.find(s=>s.n==='Style');
  const style=stS?(stS.vals[stS.v]||'ErosClient'):'ErosClient';
  if(style==='7 Days'){
    if(!sevenImg.complete||!sevenImg.naturalWidth){ loadSeven(); ctx.restore(); return; }
    const w=Math.max(1,Math.round(sevenImg.naturalWidth/10*wmScale));
    const h=Math.max(1,Math.round(sevenImg.naturalHeight/10*wmScale));
    hudSetSize('Watermark',w,h);
    if(wmGlow()){
      const glow=sevenGlow(w);
      const size=glow.width;
      ctx.globalAlpha=wm.anim*wmAlpha;
      ctx.drawImage(glow,px+w/2-size/2,py+h/2-size/2,size,size);
      ctx.globalAlpha=wmAlpha;
    }
    ctx.globalAlpha=wm.anim*wmAlpha;
    ctx.drawImage(sevenImg,px,py,w,h);
    ctx.globalAlpha=1;
    ctx.restore();
    return;
  }

  if(style==='Vesper'){
    const gS=wm.settings.find(s=>s.n==='Glow'), gOn=gS?gS.v===1:true;
    const c1=[152,72,242], c2=[228,92,204];
    const word='vesper', sub='Eros';
    const size=44*wmScale;
    ctx.globalAlpha=wmAlpha;
    setFont(size,true);
    const cs=[]; let vx=px;
    for(let i=0;i<word.length;i++){
      const ch=word[i], t=word.length>1?i/(word.length-1):0;
      const c=[Math.round(lerp(c1[0],c2[0],t)),Math.round(lerp(c1[1],c2[1],t)),Math.round(lerp(c1[2],c2[2],t))];
      const cw=tw(ch,size,true);
      cs.push({ch,c,x:vx,w:cw});
      vx+=cw;
    }
    if(gOn){
      ctx.save();
      for(const q of cs){
        ctx.shadowColor=rgb(q.c,0.9*wm.anim); ctx.shadowBlur=fxBlur(size/3.2);
        ctx.fillStyle=rgb(q.c,0.95); ctx.fillText(q.ch,q.x,py);
      }
      ctx.restore();
    }
    for(const q of cs){
      ctx.fillStyle=rgb([q.c[0]*0.22,q.c[1]*0.18,q.c[2]*0.3],0.9);
      ctx.fillText(q.ch,q.x+3,py+3);
    }
    for(const q of cs){
      ctx.fillStyle=rgb(q.c,1); ctx.fillText(q.ch,q.x,py);
    }
    const sx=vx+10, ssz=size*0.26;
    ctx.fillStyle=rgb([222,216,228],0.22);
    ctx.fillRect(sx,py+size*0.10,1,size*0.62);
    setFont(ssz,false);
    ctx.fillStyle=rgb([222,216,228],0.62);
    ctx.fillText(sub,sx+8,py+size*0.40);
    hudSetSize('Watermark',Math.round(sx+8+tw(sub,ssz,false)-px),Math.round(size));
    ctx.globalAlpha=1;
    ctx.restore();
    return;
  }

  const glowS=wm.settings.find(s=>s.n==='Glow');
  const glow=glowS?glowS.v===1:true;
  const text='Eros', size=45*wmScale;
  ctx.globalAlpha=wmAlpha;
  const chars=[]; let x=px;
  setFont(size,true);
  for(let i=0;i<text.length;i++){
    const ch=text[i], c=themed(i*100);
    chars.push({ch,x,c,w:tw(ch,size,true)});
    x+=tw(ch,size,true);
  }
  if(glow){
    ctx.save();
    for(const q of chars){
      ctx.shadowColor=rgb(q.c,0.85*wm.anim); ctx.shadowBlur=fxBlur(size/4);
      ctx.fillStyle=rgb(q.c,0.9);
      ctx.fillText(q.ch,q.x,py);
    }
    ctx.restore();
  }
  hudSetSize('Watermark',x-px,size);
  for(const q of chars){
    ctx.fillStyle=rgb([q.c[0]*0.25,q.c[1]*0.25,q.c[2]*0.25],0.925);
    ctx.fillText(q.ch,q.x+3.25,py+3.25);
  }
  for(const q of chars){
    ctx.fillStyle=rgb(q.c,1);
    ctx.fillText(q.ch,q.x,py);
  }
  ctx.restore();
}
function wmGlow(){const s=getMod('Watermark').settings.find(x=>x.n==='Glow');return s?s.v===1:true;}

register({
  name:"Watermark",
  desc:"Displays a watermark on the screen",
  cat: "Client",
  nm:{l:"watermark",ls:"watermark",n:"Watermark",ns:"Watermark"},
  disp:"Style",
  settings:[
    {t:"e",n:"Style",d:"The style of the watermark.",v:0,vals:["ErosClient","7 Days","Vesper"]},
    {t:"b",n:"Glow",d:"Enables glow",v:1},
    {t:"n",n:"Scale",d:"Watermark size",v:0.7,min:0.4,max:2.0,step:0.05},
    {t:"n",n:"Opacity",d:"Watermark opacity",v:0.6,min:0.0,max:1.0,step:0.05},
    {t:"n",n:"Offset X",d:"Shift left (-) / right (+)",v:0,min:-200,max:200,step:1},
    {t:"n",n:"Offset Y",d:"Shift up (-) / down (+)",v:0,min:-200,max:200,step:1}
  ],
  renderOrder:2,
  onRender:drawWatermark,
  defaultOn:true,
  onEnable(){}
});
}catch(_e){try{window.__SX_FAIL.push('modules/Visual/Watermark.js')}catch(_){};__SX_ERRS.push('SEG@modules/Visual/Watermark.js: '+(_e&&_e.message));}

/* ===== modules/Visual/MusicPlayer.js ===== */
try{
/* ═══════════════════════════════════════════════════════════════════════════
   MusicPlayer — ErosClient 内置音乐播放器（Alt 唤出）

   参考：samuelgonzalez082012-dev/Sleeve-App 的唱片式方封面 + 波形进度 + 极简
        控制排布；beststoryilove/Harmonia-MusicPlayer 的玻璃卡片与胶囊按钮。

   形态：Alt 单击开合（Alt+其它键不触发，按住 600ms 以上不触发）。
   布局：左侧方形封面（按曲目 hash 生成渐变唱片，非图片，避免额外资源）；
        右侧 NOW PLAYING 标题 + 曲名跑马灯 + 玻璃进度条 + 六枚几何控件；
        底部曲目列表（滚轮 / 拖动滚动，点击切歌）。
   音频：单个 HTMLAudioElement + 可选 WebAudio 分析器（Spectrum=Real 时才接
        createMediaElementSource，Simulated 走解析式伪频谱，任何内核都不会被
        CORS 污染成静音）。
   跨段落共享：window.ErosClientMusic 暴露 state 与 play/pause/next/prev/toggle/
        open/close/add 等 API，供 DynamicIsland 读取与代行控制。
   ═══════════════════════════════════════════════════════════════════════════ */

const MP_PREF='erosclient.music.prefs';
const MP_LIST='erosclient.music.list';

const MP={
  open:false,
  anim:0,          // 模块开关动画
  openAnim:0,      // 面板开合动画
  c0:false,        // 上一帧 clicked[0]，做边沿检测
  d0:false,
  playlist:[],
  idx:-1,
  playing:false,
  t:0, dur:0,
  vol:0.65, muted:false,
  repeat:0, shuffle:false,
  spectrum:'Simulated',
  scroll:0, scrollEase:0,
  scrubbing:false,
  hover:'',
  toast:'', toastT:0,
  err:'',
  marquee:0,
  beat:0,
  listHot:-1
};

const MP_HIT=44;                 // 控件热区半径（逻辑像素）
MP.scrubPreview=0;
MP.rowRects=[];
MP.btnRects=[];
MP.toolRects=[];
MP.listRect=null;

// HSV→RGB（封面按曲目 hash 取色，不依赖外部图片）
function hsv2rgb(h,s,v){
  h=((h%360)+360)%360;
  const c=v*s, x=c*(1-Math.abs((h/60)%2-1)), m=v-c;
  let r=0,g=0,b=0;
  if(h<60){r=c;g=x;} else if(h<120){r=x;g=c;}
  else if(h<180){g=c;b=x;} else if(h<240){g=x;b=c;}
  else if(h<300){r=x;b=c;} else {r=c;b=x;}
  return [Math.round((r+m)*255),Math.round((g+m)*255),Math.round((b+m)*255)];
}

function mpFxBlur(n){
  try{ if(typeof fxBlur==='function') return fxBlur(n); }catch(_){}
  return n;
}

const MP_BUILTIN=[
  {name:'Celestial',        artist:'ErosClient Audio', file:'celestial_on.wav'},
  {name:'Smooth',           artist:'ErosClient Audio', file:'smooth_on.wav'},
  {name:'Nursultan',        artist:'ErosClient Audio', file:'nursultan_on.wav'},
  {name:'Windows Background',artist:'ErosClient Audio', file:'windows_background.wav'},
  {name:'Fard',             artist:'ErosClient Audio', file:'fard.wav'}
];

function mpAudioBase(){
  try{
    const b=document.documentElement&&document.documentElement.getAttribute('data-erosclient-audio-base');
    return b||'';
  }catch(_){ return ''; }
}

function mpUrl(tr){
  if(!tr) return '';
  if(tr.builtin) return mpAudioBase()+tr.builtin;
  return tr.url||'';
}

/* ── 状态持久化 ─────────────────────────────────────────────────────────── */
function mpSavePref(){
  try{
    localStorage.setItem(MP_PREF,JSON.stringify({
      vol:MP.vol,muted:MP.muted,repeat:MP.repeat,shuffle:MP.shuffle,spectrum:MP.spectrum
    }));
  }catch(_){}
}
function mpSaveList(){
  try{
    const out=MP.playlist.filter(t=>!t.local&&!t.builtin).map(t=>({name:t.name,artist:t.artist,url:t.url}));
    localStorage.setItem(MP_LIST,JSON.stringify(out));
  }catch(_){}
}
function mpLoad(){
  try{
    const p=JSON.parse(localStorage.getItem(MP_PREF)||'{}')||{};
    if(Number.isFinite(+p.vol)) MP.vol=clamp(+p.vol,0,1);
    MP.muted=!!p.muted;
    MP.repeat=Number.isFinite(+p.repeat)?clamp(+p.repeat,0,2)|0:0;
    MP.shuffle=!!p.shuffle;
    MP.spectrum=p.spectrum==='Real'?'Real':'Simulated';
  }catch(_){}
  try{
    const l=JSON.parse(localStorage.getItem(MP_LIST)||'[]');
    if(Array.isArray(l)){
      MP.playlist=l.filter(x=>x&&x.url).map(x=>({
        name:String(x.name||'Track'),artist:String(x.artist||'External'),url:String(x.url)
      }));
    }
  }catch(_){}
  if(!MP.playlist.length){
    MP.playlist=MP_BUILTIN.map(b=>({name:b.name,artist:b.artist,builtin:b.file}));
  }
  if(MP.idx<0&&MP.playlist.length) MP.idx=0;
}
mpLoad();

/* ── 音频引擎 ───────────────────────────────────────────────────────────── */
let mpEl=null, mpCtx=null, mpAnalyser=null, mpFreq=null, mpGain=null, mpGraphOk=false;
const MP_FFT=128;

function mpAudio(){
  if(mpEl) return mpEl;
  try{
    mpEl=new Audio();
    mpEl.preload='auto';
    mpEl.crossOrigin='anonymous';
    mpEl.volume=MP.muted?0:MP.vol;
    mpEl.addEventListener('timeupdate',()=>{ if(!MP.scrubbing&&mpEl) MP.t=mpEl.currentTime||0; });
    mpEl.addEventListener('durationchange',()=>{ if(mpEl&&Number.isFinite(mpEl.duration)){ MP.dur=mpEl.duration; const cur=MP.playlist[MP.idx]; if(cur&&!cur.dur) cur.dur=mpEl.duration; } });
    mpEl.addEventListener('play',()=>{ MP.playing=true; });
    mpEl.addEventListener('pause',()=>{ MP.playing=false; });
    mpEl.addEventListener('error',()=>{
      MP.playing=false;
      mpToast('无法播放：'+((MP.playlist[MP.idx]&&MP.playlist[MP.idx].name)||'未知音轨'));
    });
    mpEl.addEventListener('ended',()=>{
      if(MP.repeat===2){ try{ mpEl.currentTime=0; mpEl.play(); }catch(_){} return; }
      if(MP.repeat===0&&MP.idx===MP.playlist.length-1&&!MP.shuffle){ MP.playing=false; return; }
      mpNext();
    });
  }catch(_){ mpEl=null; }
  return mpEl;
}

function mpGraph(){
  if(mpGraphOk) return true;
  const a=mpAudio();
  if(!a) return false;
  const C=window.AudioContext||window.webkitAudioContext;
  if(!C) return false;
  try{
    if(!mpCtx) mpCtx=new C();
    const src=mpCtx.createMediaElementSource(a);
    mpAnalyser=mpCtx.createAnalyser();
    mpAnalyser.fftSize=MP_FFT*2;
    mpAnalyser.smoothingTimeConstant=0.82;
    mpGain=mpCtx.createGain();
    mpGain.gain.value=MP.muted?0:MP.vol;
    src.connect(mpAnalyser);
    mpAnalyser.connect(mpGain);
    mpGain.connect(mpCtx.destination);
    mpFreq=new Uint8Array(mpAnalyser.frequencyBinCount);
    mpGraphOk=true;
    return true;
  }catch(_){
    mpGraphOk=false;
    return false;
  }
}

function mpApplyVol(){
  const v=MP.muted?0:MP.vol;
  try{ if(mpEl) mpEl.volume=v; }catch(_){}
  try{ if(mpGain) mpGain.gain.value=v; }catch(_){}
}

/* ── 播放控制 ───────────────────────────────────────────────────────────── */
function mpToast(msg){
  MP.toast=String(msg||'');
  MP.toastT=performance.now();
}

function mpSelect(i,autoplay){
  const a=mpAudio();
  if(!a||!MP.playlist.length) return;
  MP.idx=((i%MP.playlist.length)+MP.playlist.length)%MP.playlist.length;
  const tr=MP.playlist[MP.idx];
  const u=mpUrl(tr);
  if(!u){ mpToast('音轨地址不可用'); return; }
  try{ a.src=u; a.load(); }catch(_){}
  MP.t=0; MP.dur=Number(tr.dur)||0;
  try{
    if(mpCtx&&mpCtx.state==='suspended') mpCtx.resume();
  }catch(_){}
  if(autoplay!==false){
    const p=a.play();
    if(p&&p.catch) p.catch(()=>{ MP.playing=false; mpToast('浏览器阻止了播放，再点一次'); });
  }else{
    MP.playing=false;
  }
}

function mpPlayPause(){
  const a=mpAudio();
  if(!a) return;
  if(!a.src||MP.idx<0){ mpSelect(MP.idx<0?0:MP.idx,true); return; }
  if(a.paused){
    try{
      if(MP.spectrum==='Real') mpGraph();
      if(mpCtx&&mpCtx.state==='suspended') mpCtx.resume();
    }catch(_){}
    const p=a.play();
    if(p&&p.catch) p.catch(()=>mpToast('播放被拒绝，先点一下页面'));
  }else{
    try{ a.pause(); }catch(_){}
  }
}

function mpNext(){
  if(!MP.playlist.length) return;
  let n;
  if(MP.shuffle&&MP.playlist.length>1){
    do{ n=Math.floor(Math.random()*MP.playlist.length); }while(n===MP.idx);
  }else{
    n=(MP.idx+1)%MP.playlist.length;
  }
  mpSelect(n,true);
}

function mpPrev(){
  if(!MP.playlist.length) return;
  const a=mpAudio();
  if(a&&(a.currentTime||0)>3){ try{ a.currentTime=0; MP.t=0; return; }catch(_){} }
  let n;
  if(MP.shuffle&&MP.playlist.length>1){
    do{ n=Math.floor(Math.random()*MP.playlist.length); }while(n===MP.idx);
  }else{
    n=(MP.idx-1+MP.playlist.length)%MP.playlist.length;
  }
  mpSelect(n,true);
}

function mpCycleRepeat(){
  MP.repeat=(MP.repeat+1)%3;
  mpSavePref();
  mpToast(['循环：关','循环：列表','循环：单曲'][MP.repeat]);
}

function mpToggleShuffle(){
  MP.shuffle=!MP.shuffle;
  mpSavePref();
  mpToast(MP.shuffle?'随机播放：开':'随机播放：关');
}

function mpVol(delta){
  MP.vol=clamp(MP.vol+delta,0,1);
  MP.muted=false;
  mpApplyVol();
  mpSavePref();
  mpToast('音量 '+Math.round(MP.vol*100)+'%');
}

function mpAddFiles(){
  let inp=document.getElementById('erosclient-music-file');
  if(!inp){
    inp=document.createElement('input');
    inp.type='file';
    inp.id='erosclient-music-file';
    inp.accept='audio/*';
    inp.multiple=true;
    inp.style.display='none';
    inp.addEventListener('change',()=>{
      const fs=inp.files;
      let n=0;
      if(fs) for(let i=0;i<fs.length;i++){
        const f=fs[i];
        try{
          MP.playlist.push({name:f.name.replace(/\.[^.]+$/,''),artist:'本地文件',url:URL.createObjectURL(f),local:true});
          n++;
        }catch(_){}
      }
      mpSaveList();
      mpToast(n?('已添加 '+n+' 首'):'没有可用的音频文件');
      inp.value='';
    });
    try{ document.body.appendChild(inp); }catch(_){}
  }
  try{ inp.click(); }catch(_){ mpToast('当前环境不支持文件选择'); }
}

function mpAddUrl(){
  let u='';
  try{ u=window.prompt('音频直链（.mp3 / .ogg / .wav）','')||''; }catch(_){ u=''; }
  u=String(u).trim();
  if(!u) return;
  if(!/^https?:\/\//i.test(u)&&!/^blob:/i.test(u)&&!/^data:/i.test(u)){ mpToast('只接受 http(s) / blob / data 链接'); return; }
  const nm=u.split('/').pop().split('?')[0].replace(/\.[^.]+$/,'')||'External';
  MP.playlist.push({name:nm,artist:'External',url:u});
  mpSaveList();
  mpToast('已加入列表');
}

function mpRemoveCur(){
  if(MP.idx<0||!MP.playlist.length) return;
  MP.playlist.splice(MP.idx,1);
  mpSaveList();
  if(!MP.playlist.length){ MP.idx=-1; MP.playing=false; const a=mpAudio(); if(a){ try{a.pause();a.removeAttribute('src');}catch(_){} } mpToast('列表已清空'); return; }
  if(MP.idx>=MP.playlist.length) MP.idx=MP.playlist.length-1;
  mpSelect(MP.idx,false);
  mpToast('已移除');
}

function mpOpen(){
  if(S.open) uiSetOpen(false);
  if(S.hudEditor){ S.hudEditor=false; uiSyncVisibility&&uiSyncVisibility(); }
  MP.open=true;
  S.musicOpen=true;
  MP.openAnim=0;
  if(MP.idx<0&&MP.playlist.length) mpSelect(0,false);
  try{ window.dispatchEvent(new CustomEvent('erosclient:music-open')); }catch(_){}
}
function mpClose(){
  MP.open=false;
  S.musicOpen=false;
  MP.scrubbing=false;
  try{ window.dispatchEvent(new CustomEvent('erosclient:music-close')); }catch(_){}
}
function mpToggle(){ MP.open?mpClose():mpOpen(); }

/* ── 跨段共享 API（DynamicIsland 用） ───────────────────────────────────── */
window.ErosClientMusic={
  state:MP,
  toggle:mpToggle,
  open:mpOpen,
  close:mpClose,
  play:mpPlayPause,
  next:mpNext,
  prev:mpPrev,
  select:mpSelect,
  addFiles:mpAddFiles,
  addUrl:mpAddUrl,
  isOpen:()=>MP.open,
  track:()=>MP.playlist[MP.idx]||null,
  progress:()=>{
    const d=MP.dur||0;
    return d>0?clamp((MP.t||0)/d,0,1):0;
  }
};

/* ── 键盘 ───────────────────────────────────────────────────────────────── */
let mpAltDown=false, mpAltOther=false, mpAltAt=0;
window.addEventListener('keydown',(e)=>{
  const k=e.key, c=e.code;
  try{ if(S&&S.binding) return; }catch(_){}   // 正在绑定按键时不抢 Alt
  if(k==='Alt'||c==='AltLeft'||c==='AltRight'){
    MP.lastLocal=performance.now();
    if(!mpAltDown){ mpAltDown=true; mpAltOther=false; mpAltAt=performance.now(); }
    try{ e.preventDefault(); }catch(_){}
    return;
  }
  if(mpAltDown) mpAltOther=true;
  if(!MP.open||S.binding) return;
  if(k===' '||c==='Space'){ try{e.preventDefault();}catch(_){} mpPlayPause(); return; }
  if(k==='ArrowRight'){ try{e.preventDefault();}catch(_){} mpNext(); return; }
  if(k==='ArrowLeft'){ try{e.preventDefault();}catch(_){} mpPrev(); return; }
  if(k==='ArrowUp'){ try{e.preventDefault();}catch(_){} mpVol(0.05); return; }
  if(k==='ArrowDown'){ try{e.preventDefault();}catch(_){} mpVol(-0.05); return; }
  if(k==='Escape'){ try{e.preventDefault();}catch(_){} mpClose(); return; }
},true);

window.addEventListener('keyup',(e)=>{
  const k=e.key, c=e.code;
  if(k==='Alt'||c==='AltLeft'||c==='AltRight'){
    const held=performance.now()-mpAltAt;
    if(mpAltDown&&!mpAltOther&&held<600) mpToggle();
    mpAltDown=false;
    try{ e.preventDefault(); }catch(_){}
  }
},true);

// 焦点在游戏 iframe 里时 Alt 可能被外层吞掉，再补一层捕获（同源时才有意义）
try{
  window.addEventListener('blur',()=>{ mpAltDown=false; },true);
}catch(_){}

/* 跨源场景：游戏帧（bilibilitoy.com）与 UI 页（bilibili.com）不同源，游戏里按 Alt
   父页收不到 keydown，由 extension/erosclient-altkey.js 在游戏侧转发过来。 */
try{
  window.addEventListener('message',(e)=>{
    const d=e&&e.data;
    if(!d||d.channel!=='erosclient-key'||d.type!=='alt') return;
    try{ if(S&&S.binding) return; }catch(_){}
    if(d.phase==='down'){
      if(performance.now()-(+MP.lastLocal||-1e9)<300) return;  // 本地已收到，忽略转发
      if(!mpAltDown){ mpAltDown=true; mpAltOther=false; mpAltAt=performance.now(); }
    }else if(d.phase==='other'){
      if(mpAltDown) mpAltOther=true;
    }else if(d.phase==='up'){
      const held=performance.now()-mpAltAt;
      if(mpAltDown&&!mpAltOther&&held<600) mpToggle();
      mpAltDown=false;
    }
  },false);
}catch(_){}

/* ═════════════════════════════════════════════════════════════════════════
   绘制
   ═════════════════════════════════════════════════════════════════════════ */

function mpAccent(){
  let a=[150,90,255], b=[80,200,255];
  try{
    if(typeof themed==='function'){
      const a1=themed(0), a2=themed(2);
      if(Array.isArray(a1)&&a1.length>=3) a=a1;
      if(Array.isArray(a2)&&a2.length>=3) b=a2;
    }
  }catch(_){}
  return [a,b];
}

// 四角独立圆角（core 的 rrPath 只支持上下对称）
function mpRR(x,y,w,h,r){
  r=Math.max(0,Math.min(r,w/2,h/2));
  ctx.beginPath();
  ctx.moveTo(x+r,y);
  ctx.lineTo(x+w-r,y); ctx.quadraticCurveTo(x+w,y,x+w,y+r);
  ctx.lineTo(x+w,y+h-r); ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  ctx.lineTo(x+r,y+h); ctx.quadraticCurveTo(x,y+h,x,y+h-r);
  ctx.lineTo(x,y+r); ctx.quadraticCurveTo(x,y,x+r,y);
  ctx.closePath();
}

function mpFill(x,y,w,h,r,color,alpha){
  if(alpha<=0.002||w<=0||h<=0) return;
  mpRR(x,y,w,h,r);
  ctx.fillStyle=rgb(color,clamp(alpha,0,1));
  ctx.fill();
}

function mpGlass(x,y,w,h,r,base,alpha,accent){
  // 底：垂直渐深
  const g=ctx.createLinearGradient(x,y,x,y+h);
  g.addColorStop(0,rgb([base[0]+18,base[1]+14,base[2]+30],alpha));
  g.addColorStop(.55,rgb([base[0]+8,base[1]+6,base[2]+16],alpha));
  g.addColorStop(1,rgb([base[0],base[1],base[2]],alpha));
  mpRR(x,y,w,h,r);
  ctx.fillStyle=g; ctx.fill();
  // 顶部内高光
  const hg=ctx.createLinearGradient(x,y,x,y+h*0.34);
  hg.addColorStop(0,rgb([255,255,255],alpha*0.16));
  hg.addColorStop(1,rgb([255,255,255],0));
  mpRR(x,y,w,h,r);
  ctx.fillStyle=hg; ctx.fill();
  // 边缘
  ctx.save();
  mpRR(x+.5,y+.5,w-1,h-1,Math.max(0,r-.5));
  ctx.lineWidth=1;
  ctx.strokeStyle=rgb([255,255,255],alpha*0.13);
  ctx.stroke();
  mpRR(x+1.5,y+1.5,w-3,h-3,Math.max(0,r-1.5));
  ctx.strokeStyle=rgb(accent,alpha*0.10);
  ctx.stroke();
  ctx.restore();
}

/* 几何图标：不依赖图标字体，任何内核都画得出来 */
function mpIcon(cx,cy,s,kind,color,alpha,lw){
  if(alpha<=0.004) return;
  ctx.save();
  ctx.translate(cx,cy);
  ctx.strokeStyle=rgb(color,alpha);
  ctx.fillStyle=rgb(color,alpha);
  ctx.lineWidth=lw||Math.max(1.4,s*0.14);
  ctx.lineCap='round';
  ctx.lineJoin='round';
  const u=s/2;
  if(kind==='play'){
    ctx.beginPath(); ctx.moveTo(-u*0.55,-u*0.85); ctx.lineTo(u*0.9,0); ctx.lineTo(-u*0.55,u*0.85); ctx.closePath(); ctx.fill();
  }else if(kind==='pause'){
    const bw=Math.max(1.6,u*0.34), gap=u*0.34;
    ctx.fillRect(-gap-bw/2,-u*0.82,bw,u*1.64);
    ctx.fillRect(gap-bw/2,-u*0.82,bw,u*1.64);
  }else if(kind==='prev'||kind==='next'){
    const dir=kind==='next'?1:-1;
    ctx.save(); ctx.scale(dir,1);
    ctx.beginPath(); ctx.moveTo(-u*0.7,-u*0.8); ctx.lineTo(u*0.5,0); ctx.lineTo(-u*0.7,u*0.8); ctx.closePath(); ctx.fill();
    ctx.fillRect(-u*0.95,-u*0.85,Math.max(1.6,u*0.26),u*1.7);
    ctx.restore();
  }else if(kind==='loop'){
    ctx.beginPath();
    ctx.arc(0,0,u*0.76,Math.PI*0.72,Math.PI*2.05);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(u*0.30,-u*0.86); ctx.lineTo(u*0.86,-u*0.60); ctx.lineTo(u*0.42,-u*0.16);
    ctx.stroke();
  }else if(kind==='shuffle'){
    ctx.beginPath();
    ctx.moveTo(-u*0.9,-u*0.5); ctx.lineTo(-u*0.2,-u*0.5); ctx.lineTo(u*0.5,u*0.55); ctx.lineTo(u*0.9,u*0.55);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-u*0.9,u*0.55); ctx.lineTo(-u*0.2,u*0.55); ctx.lineTo(u*0.05,u*0.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(u*0.32,u*0.62); ctx.lineTo(u*0.9,u*0.55); ctx.lineTo(u*0.32,u*0.16);
    ctx.stroke();
  }else if(kind==='vol'){
    ctx.beginPath();
    ctx.moveTo(-u*0.9,-u*0.32); ctx.lineTo(-u*0.42,-u*0.32); ctx.lineTo(-u*0.02,-u*0.78);
    ctx.lineTo(-u*0.02,u*0.78); ctx.lineTo(-u*0.42,u*0.32); ctx.lineTo(-u*0.9,u*0.32);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(u*0.0,0,u*0.5,-Math.PI*0.35,Math.PI*0.35); ctx.stroke();
  }else if(kind==='plus'){
    ctx.beginPath(); ctx.moveTo(-u*0.7,0); ctx.lineTo(u*0.7,0); ctx.moveTo(0,-u*0.7); ctx.lineTo(0,u*0.7); ctx.stroke();
  }else if(kind==='x'){
    ctx.beginPath(); ctx.moveTo(-u*0.6,-u*0.6); ctx.lineTo(u*0.6,u*0.6); ctx.moveTo(u*0.6,-u*0.6); ctx.lineTo(-u*0.6,u*0.6); ctx.stroke();
  }else if(kind==='note'){
    ctx.beginPath(); ctx.ellipse(-u*0.25,u*0.5,u*0.38,u*0.30,-0.35,0,Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(u*0.12,u*0.5); ctx.lineTo(u*0.12,-u*0.75); ctx.lineTo(u*0.72,-u*0.55); ctx.stroke();
  }
  ctx.restore();
}

/* 唱片封面：曲目 hash → 色相，画同心弧 + 中心宝丽来方块 */
function mpHue(tr){
  let h=0; const s=(tr&&tr.name)||'erosclient';
  for(let i=0;i<s.length;i++) h=(h*31+s.charCodeAt(i))%360;
  return h;
}

function mpCover(x,y,s,alpha,tr){
  if(alpha<=0.004) return;
  const hue=mpHue(tr);
  const [ac]=mpAccent();
  ctx.save();
  mpRR(x,y,s,s,s*0.12); ctx.clip();
  // 底
  const g=ctx.createLinearGradient(x,y,x+s,y+s);
  g.addColorStop(0,rgb(hsv2rgb((hue+220)%360,0.62,0.42),alpha));
  g.addColorStop(.5,rgb(hsv2rgb((hue+280)%360,0.70,0.28),alpha));
  g.addColorStop(1,rgb([9,8,14],alpha));
  ctx.fillStyle=g; ctx.fillRect(x,y,s,s);
  // 弧带
  const cx=x+s/2, cy=y+s/2;
  for(let i=0;i<3;i++){
    ctx.beginPath();
    const r0=s*(0.18+i*0.11);
    ctx.arc(cx,cy,r0,MP.marquee*0.5+i*1.9,MP.marquee*0.5+i*1.9+Math.PI*1.25);
    ctx.lineWidth=s*0.035;
    ctx.strokeStyle=rgb(hsv2rgb((hue+i*40)%360,0.75,0.95),alpha*(0.55-i*0.13));
    ctx.stroke();
  }
  // 中心圆盘 + 音符
  ctx.beginPath(); ctx.arc(cx,cy,s*0.155,0,Math.PI*2);
  ctx.fillStyle=rgb([12,10,18],alpha*0.86); ctx.fill();
  ctx.beginPath(); ctx.arc(cx,cy,s*0.155,0,Math.PI*2);
  ctx.strokeStyle=rgb([255,255,255],alpha*0.20); ctx.lineWidth=1; ctx.stroke();
  mpIcon(cx,cy,s*0.115,'note',[235,232,245],alpha*0.92,1.6);
  // 左上高光
  const hg=ctx.createLinearGradient(x,y,x,y+s*0.5);
  hg.addColorStop(0,rgb([255,255,255],alpha*0.18));
  hg.addColorStop(1,rgb([255,255,255],0));
  ctx.fillStyle=hg; ctx.fillRect(x,y,s,s*0.5);
  ctx.restore();
  // 圆角外框
  ctx.save();
  mpRR(x+.5,y+.5,s-1,s-1,s*0.12);
  ctx.strokeStyle=rgb([255,255,255],alpha*0.14); ctx.lineWidth=1; ctx.stroke();
  ctx.restore();
}

/* 频谱：Simulated 解析式，Real 走 analyser */
function mpBars(n){
  const out=new Array(n);
  if(MP.spectrum==='Real'&&mpAnalyser&&mpFreq){
    try{
      mpAnalyser.getByteFrequencyData(mpFreq);
      for(let i=0;i<n;i++){
        const k=Math.floor(Math.pow(i/n,1.35)*(mpFreq.length-1));
        out[i]=(mpFreq[k]||0)/255;
      }
      return out;
    }catch(_){}
  }
  const t=performance.now()/1000;
  const seed=mpHue(MP.playlist[MP.idx]||null)/57;
  for(let i=0;i<n;i++){
    const f=i/n;
    const env=Math.pow(1-f,0.75);
    const a=Math.sin(t*2.2+f*9.4+seed)*0.5+0.5;
    const b=Math.sin(t*5.7-f*5.1+seed*1.7)*0.5+0.5;
    const bass=Math.sin(t*1.6)*0.5+0.5;
    const base=(a*0.55+b*0.45)*(0.42+0.58*env);
    out[i]=clamp(base*(MP.playing?(0.55+0.45*bass):0.16),0,1);
  }
  return out;
}

function mpFmt(s){
  s=Math.max(0,Math.floor(s||0));
  const m=Math.floor(s/60), r=s%60;
  return (m<10?'0':'')+m+':'+(r<10?'0':'')+r;
}

/* 跑马灯：超过宽度时循环滚动 */
function mpMarquee(str,px,bold,maxW,alpha,color){
  const w=tw(str,px,bold);
  if(alpha<=0.004||!str) return;
  if(w<=maxW){ text(0,0,str,color,alpha,false,bold,px); return; }
  const gap=px*2.2;
  const total=w+gap;
  const off=(MP.marquee*46)%total;
  ctx.save();
  ctx.beginPath(); ctx.rect(0,-px*0.2,maxW,px*1.6); ctx.clip();
  text(-off,0,str,color,alpha,false,bold,px);
  text(-off+total,0,str,color,alpha,false,bold,px);
  ctx.restore();
}

/* ── 主绘制 ─────────────────────────────────────────────────────────────── */
function drawMusic(dt){
  /* 大厅不显示：遵循模块自己的 Only In Game 开关 */
  if(typeof window.__erosHudInGame==='function'&&!window.__erosHudInGame('MusicPlayer',true)) return;
  dt=Math.min(dt||0.016,0.05);
  MP.marquee+=dt*(MP.playing?1:0.35);
  const mm=getMod('MusicPlayer');
  if(!mm) return;
  mm.anim=clamp(animate(mm.on?1:0,mm.anim,dt*9),0,1);
  MP.anim=mm.anim;
  MP.openAnim=clamp(animate(MP.open?1:0,MP.openAnim,dt*11),0,1);
  if(MP.anim<0.01||!MP.open&&MP.openAnim<0.01){
    if(MP.toastT&&performance.now()-MP.toastT>2400){ MP.toast=''; MP.toastT=0; }
    return;
  }
  // 与 GUI 互斥：GUI 被右 Shift 打开时收起播放器
  if(MP.open&&S.open) mpClose();

  const A=MP.openAnim;
  const LW=W/K, LH=H/K;
  MP.rowRects=[]; MP.btnRects=[]; MP.toolRects=[];
  ctx.save();
  ctx.scale(K,K);

  const [ac,ac2]=mpAccent();
  const PW=Math.min(880,LW-24), PH=Math.min(486,LH-24);
  const px=(LW-PW)/2, py=(LH-PH)/2+lerp(18,0,A);
  const a=clamp(A,0,1)*MP.anim;

  // 背景暗幕
  ctx.fillStyle=rgb([5,4,9],0.52*A);
  ctx.fillRect(0,0,LW,LH);

  // 卡片
  ctx.save();
  ctx.globalAlpha=a;
  mpGlass(px,py,PW,PH,18,[13,11,20],0.97,ac);

  // 顶栏
  const top=py+0;
  text(px+22,py+18,'NOW PLAYING',[200,196,214],0.5*a,false,true,11);
  { // 右上实时状态
    const st=MP.playing?'PLAYING':'PAUSED';
    const sw=tw(st,10,true);
    text(px+PW-22-sw-14,py+18,st,MP.playing?ac2:[170,166,182],0.8*a,false,true,10);
    ctx.beginPath(); ctx.arc(px+PW-22-sw-4,py+24,3,0,Math.PI*2);
    ctx.fillStyle=rgb(MP.playing?ac2:[120,116,132],(0.55+0.45*(MP.playing?(Math.sin(performance.now()/240)*0.5+0.5):0))*a);
    ctx.fill();
  }
  // 关闭按钮
  const closeR=13, closeC=[px+PW-22-closeR,py+22+closeR-13];
  {
    const hov=MP.hover==='close';
    mpFill(px+PW-22-26,py+13,26,26,8,hov?[255,90,110]:[255,255,255],hov?0.16*a:0.07*a);
    mpIcon(px+PW-22-13,py+26,13,'x',hov?[255,120,135]:[210,206,222],0.9*a,1.6);
  }

  const leftW=Math.min(212,Math.round(PW*0.26));
  const cx0=px+22, cy0=py+44;
  const tr=MP.playlist[MP.idx]||null;

  // 封面
  mpCover(cx0,cy0,leftW,a,tr);

  // 封面下：频谱
  const spY=cy0+leftW+14;
  {
    const bh=44, n=22, bars=mpBars(n);
    const bw=(leftW-(n-1)*3)/n;
    for(let i=0;i<n;i++){
      const h=Math.max(2,bars[i]*bh);
      const g=ctx.createLinearGradient(0,spY+bh,0,spY+bh-h);
      g.addColorStop(0,rgb(ac,0.85*a));
      g.addColorStop(1,rgb(ac2,0.55*a));
      mpRR(cx0+i*(bw+3),spY+bh-h,bw,h,Math.min(2.5,bw/2));
      ctx.fillStyle=g; ctx.fill();
    }
  }

  // 右侧信息区
  const rx=cx0+leftW+26, rw=px+PW-22-rx;

  // 曲名
  ctx.save();
  ctx.translate(rx,py+46);
  mpMarquee(tr?tr.name:'未选择音轨',23,true,rw-8,0.98*a,[240,238,248]);
  ctx.restore();
  // 艺术家
  text(rx,py+80,tr&&tr.artist?tr.artist:'—',[168,164,184],0.85*a,false,false,12);

  // 进度条
  const seekY=py+108, seekH=8;
  const dur=MP.dur||(tr&&tr.dur)||0;
  const prog=dur>0?clamp((MP.t||0)/dur,0,1):0;
  {
    mpFill(rx,seekY,rw,seekH,seekH/2,[255,255,255],0.10*a);
    if(prog>0){
      const g=ctx.createLinearGradient(rx,0,rx+rw,0);
      g.addColorStop(0,rgb(ac,0.95*a));
      g.addColorStop(1,rgb(ac2,0.95*a));
      mpRR(rx,seekY,Math.max(seekH,rw*prog),seekH,seekH/2);
      ctx.fillStyle=g; ctx.fill();
      // 光点
      ctx.beginPath(); ctx.arc(rx+rw*prog,seekY+seekH/2,5,0,Math.PI*2);
      ctx.fillStyle=rgb([255,255,255],0.95*a); ctx.fill();
      ctx.beginPath(); ctx.arc(rx+rw*prog,seekY+seekH/2,9,0,Math.PI*2);
      ctx.fillStyle=rgb(ac2,0.16*a); ctx.fill();
    }
    text(rx,seekY+15,mpFmt(MP.scrubbing?MP.scrubPreview:MP.t),[150,146,166],0.8*a,false,false,11);
    const ds=mpFmt(dur);
    text(rx+rw-tw(ds,11,false),seekY+15,ds,[150,146,166],0.8*a,false,false,11);
  }

  // 控件排
  const btnY=py+168;
  const btnS=19, gap=52;
  const cxC=rx+rw/2;
  const btns=[
    {k:'shuffle',x:cxC-gap*2.5},
    {k:'prev',x:cxC-gap*1.5},
    {k:'play',x:cxC,big:true},
    {k:'next',x:cxC+gap*1.5},
    {k:'loop',x:cxC+gap*2.5},
    {k:'vol',x:cxC+gap*3.6}
  ];
  MP.btnRects=[];
  for(const b of btns){
    const big=!!b.big;
    const r=big?21:15;
    const cy=btnY+(big?0:1);
    const hov=MP.hover===b.k;
    let active=false, col=[228,224,240], al=0.86;
    if(b.k==='shuffle') active=MP.shuffle;
    if(b.k==='loop') active=MP.repeat>0;
    if(b.k==='vol'){ active=MP.muted; col=MP.muted?[255,120,135]:[228,224,240]; }
    if(active) col=ac2;
    if(big){
      // 大播放键：渐变胶囊
      const g=ctx.createLinearGradient(b.x-r,cy-r,b.x+r,cy+r);
      g.addColorStop(0,rgb(ac,0.95*a));
      g.addColorStop(1,rgb(ac2,0.95*a));
      ctx.beginPath(); ctx.arc(b.x,cy,r,0,Math.PI*2);
      ctx.fillStyle=g; ctx.fill();
      ctx.beginPath(); ctx.arc(b.x,cy,r,0,Math.PI*2);
      ctx.strokeStyle=rgb([255,255,255],0.35*a); ctx.lineWidth=1; ctx.stroke();
      ctx.save();
      ctx.shadowColor=rgb(ac2,0.55*a); ctx.shadowBlur=mpFxBlur(16);
      ctx.beginPath(); ctx.arc(b.x,cy,r-0.5,0,Math.PI*2);
      ctx.fillStyle=rgb([0,0,0],0.001); ctx.fill();
      ctx.restore();
      mpIcon(b.x+(MP.playing?0:1.2),cy,big?17:14,MP.playing?'pause':'play',[16,12,24],0.94*a,2);
    }else{
      if(hov||active) mpFill(b.x-r,cy-r,r*2,r*2,r,[255,255,255],hov?0.10*a:0.05*a);
      mpIcon(b.x,cy,btnS,b.k,col,al*a,1.7);
      if(b.k==='loop'&&MP.repeat===2) text(b.x+11,cy-16,'1',ac2,0.95*a,false,true,9);
      if(b.k==='vol'){
        // 音量小条
        const vw=34;
        mpFill(b.x-vw/2,cy+r+7,vw,3,1.5,[255,255,255],0.14*a);
        mpFill(b.x-vw/2,cy+r+7,vw*(MP.muted?0:MP.vol),3,1.5,ac2,0.8*a);
      }
    }
    MP.btnRects.push({k:b.k,x:b.x-MP_HIT/2,y:cy-(big?r+4:r+2),w:MP_HIT,h:(big?r*2+8:r*2+4)});
  }

  // 列表
  const listY=py+206, listH=py+PH-20-listY;
  {
    mpFill(px+22,listY,PW-44,listH,12,[0,0,0],0.22*a);
    const rowH=32;
    const visible=Math.max(1,Math.floor((listH-10)/rowH));
    const maxScroll=Math.max(0,MP.playlist.length-visible);
    MP.scrollEase=lerp(MP.scrollEase,clamp(MP.scroll,0,maxScroll),Math.min(1,dt*14));
    const total=MP.playlist.length;
    const start=Math.floor(MP.scrollEase);
    for(let i=0;i<visible+1;i++){
      const idx=start+i;
      if(idx>=total) break;
      const yy=listY+6+(idx-MP.scrollEase)*rowH;
      if(yy+rowH<listY||yy>listY+listH) continue;
      const it=MP.playlist[idx];
      const isCur=idx===MP.idx;
      const hov=MP.listHot===idx;
      if(isCur){
        const g=ctx.createLinearGradient(px+22,0,px+PW-22,0);
        g.addColorStop(0,rgb(ac,0.22*a));
        g.addColorStop(1,rgb(ac,0.02*a));
        mpRR(px+26,yy,PW-52,rowH-4,8);
        ctx.fillStyle=g; ctx.fill();
        mpFill(px+26,yy,3,rowH-4,1.5,ac2,0.95*a);
      }else if(hov){
        mpFill(px+26,yy,PW-52,rowH-4,8,[255,255,255],0.05*a);
      }
      const num=String(idx+1);
      text(px+40,yy+9,(idx+1<10?'0':'')+num,isCur?ac2:[120,116,134],(isCur?0.9:0.6)*a,false,false,11);
      const nmx=px+62, nmMax=PW-44-62-22-72;
      ctx.save();
      ctx.translate(nmx,yy+7);
      const nw=tw(it.name,13,isCur);
      if(nw>nmMax){
        const off=(MP.marquee*30)%(nw+40);
        ctx.beginPath(); ctx.rect(0,-2,nmMax,20); ctx.clip();
        text(-off,0,it.name,isCur?[245,243,252]:[206,202,220],0.95*a,false,isCur,13);
      }else{
        text(0,0,it.name,isCur?[245,243,252]:[206,202,220],0.95*a,false,isCur,13);
      }
      ctx.restore();
      const dstr=it.dur?mpFmt(it.dur):'';
      if(dstr) text(px+PW-44-tw(dstr,11,false),yy+9,dstr,[130,126,144],0.7*a,false,false,11);
      MP.rowRects=MP.rowRects||[];
      MP.rowRects.push({idx,y:yy,h:rowH-4});
    }
    if(MP.playlist.length>visible){
      // 滚动条
      const trackH=listH-12;
      const th=Math.max(18,trackH*visible/MP.playlist.length);
      const tp=trackH-th;
      const off=maxScroll>0?(MP.scrollEase/maxScroll)*tp:0;
      mpFill(px+PW-30,listY+6,trackH*0+3,3,1.5,[255,255,255],0);
      mpFill(px+PW-28,listY+6,3,trackH,1.5,[255,255,255],0.08*a);
      mpFill(px+PW-28,listY+6+off,3,th,1.5,ac2,0.55*a);
    }
  }
  MP.listRect={x:px+22,y:listY,w:PW-44,h:listH};

  // 底栏按钮：+ 文件 / + 链接 / 移除
  const by=py+PH-30;
  const tools=[
    {k:'addfile',label:'+ 文件',x:px+22},
    {k:'addurl',label:'+ 链接',x:px+22+96},
    {k:'remove',label:'移除当前',x:px+22+192}
  ];
  MP.toolRects=[];
  for(const t of tools){
    const w=84, hh=22;
    const hov=MP.hover===t.k;
    mpFill(t.x,by-hh/2,w,hh,7,hov?[255,255,255]:[255,255,255],hov?0.12*a:0.055*a);
    text(t.x+12,by-hh/2+6,t.label,hov?[240,238,250]:[186,182,202],0.92*a,false,false,11);
    MP.toolRects.push({k:t.k,x:t.x,y:by-hh/2,w,h:hh});
  }
  // 计数
  {
    const s=MP.playlist.length+' 首 · 音量 '+Math.round((MP.muted?0:MP.vol)*100)+'%';
    const sw=tw(s,11,false);
    text(px+PW-22-sw,by-6,s,[140,136,158],0.75*a,false,false,11);
  }

  ctx.restore(); // 卡片 alpha

  // toast
  if(MP.toast&&MP.toastT){
    const age=(performance.now()-MP.toastT)/1000;
    if(age>2.6){ MP.toast=''; MP.toastT=0; }
    else{
      const al=clamp(age<0.18?age/0.18:1,0,1)*clamp((2.6-age)/0.5,0,1);
      const tw0=tw(MP.toast,12,false)+28;
      mpRoundToast(LW/2-tw0/2,LH-92,tw0,30,MP.toast,al,ac2);
    }
  }

  ctx.restore();

  mpHandlePointer(dt);
}

function mpRoundToast(x,y,w,h,msg,al,ac2){
  mpGlass(x,y,w,h,h/2,[18,16,26],0.95*al,ac2);
  text(x+14,y+h/2-7,msg,[236,233,246],0.95*al,false,false,12);
}

/* ── 指针交互 ───────────────────────────────────────────────────────────── */
function mpHandlePointer(dt){
  if(!MP.open){ MP.listHot=-1; return; }
  /* MusicPlayer 绘制用 ctx.scale(K,K) 的左上角坐标系（LW=W/K, LH=H/K），
   * 命中必须同为 S.mx/K、S.my/K；误用中心缩放 CX+(S.mx-CX)/K 会偏移
   * CX*(1-1/K)（1280 宽约 200px），K≠1 时所有按钮/列表/进度条都点不到。 */
  const ks=Math.max(1e-6,Number.isFinite(K)?K:1);
  const mx=S.mx/ks, my=S.my/ks;
  const down=S.down&&S.down[0];
  const c0=!!(S.clicked&&S.clicked[0]);
  const click=c0&&!MP.c0;
  MP.c0=c0;

  const hit=(r)=>r&&mx>=r.x&&mx<r.x+r.w&&my>=r.y&&my<r.y+r.h;

  MP.hover='';
  MP.listHot=-1;
  if(MP.listRect&&hit(MP.listRect)){
    for(const r of (MP.rowRects||[])){
      if(my>=r.y&&my<r.y+r.h){ MP.listHot=r.idx; break; }
    }
  }
  if(MP.toolRects) for(const t of MP.toolRects) if(hit(t)) MP.hover=t.k;
  if(MP.btnRects) for(const b of MP.btnRects) if(Math.abs(mx-b.x)<22&&Math.abs(my-b.y)<22) MP.hover=b.k;
  // 关闭按钮热区
  {
    const LW=W/K, LH=H/K;
    const PW=Math.min(880,LW-24), PH=Math.min(486,LH-24);
    const px=(LW-PW)/2, py=(LH-PH)/2;
    if(mx>px+PW-48&&mx<px+PW-18&&my>py+13&&my<py+39) MP.hover='close';
    // 进度条拖动
    const rx=px+22+Math.min(212,Math.round(PW*0.26))+26, rw=px+PW-22-rx;
    const seekY=py+108;
    if(my>seekY-8&&my<seekY+18&&mx>rx-6&&mx<rx+rw+6){
      if(down){
        const dur=MP.dur||0;
        if(dur>0){
          MP.scrubbing=true;
          const p=clamp((mx-rx)/rw,0,1);
          MP.scrubPreview=p*dur;
          try{ const a=mpAudio(); if(a&&a.src){ a.currentTime=p*dur; MP.t=p*dur; } }catch(_){}
        }
      }
    }
    if(MP.scrubbing&&!down) MP.scrubbing=false;
  }

  if(click){
    if(MP.hover==='close'){ mpClose(); return; }
    if(MP.hover){
      const k=MP.hover;
      if(k==='play'){ mpPlayPause(); return; }
      if(k==='prev'){ mpPrev(); return; }
      if(k==='next'){ mpNext(); return; }
      if(k==='loop'){ mpCycleRepeat(); return; }
      if(k==='shuffle'){ mpToggleShuffle(); return; }
      if(k==='vol'){ MP.muted=!MP.muted; mpApplyVol(); mpSavePref(); mpToast(MP.muted?'静音':'取消静音'); return; }
      if(k==='addfile'){ mpAddFiles(); return; }
      if(k==='addurl'){ mpAddUrl(); return; }
      if(k==='remove'){ mpRemoveCur(); return; }
    }
    if(MP.listHot>=0){ mpSelect(MP.listHot,true); return; }
  }

  // 列表滚动（滚轮）
  if(S.wheel&&MP.listRect&&hit(MP.listRect)){
    MP.scroll=clamp(MP.scroll+S.wheel*2,0,Math.max(0,MP.playlist.length-4));
    S.wheel=0;
  }
}

/* ── 模块注册 ───────────────────────────────────────────────────────────── */
register({
  name:'MusicPlayer',
  desc:'Alt opens the built-in music player',
  cat: "Client",
  nm:{l:'musicplayer',ls:'musicplayer',n:'MusicPlayer',ns:'MusicPlayer'},
  disp:'Style',
  settings:[
    {t:'n',n:'Volume',d:'Default playback volume',v:65,min:0,max:100,step:1},
    {t:'e',n:'Spectrum',d:'Real needs WebAudio (may mute CORS streams)',v:0,vals:['Simulated','Real']},
    {t:'b',n:'Start Open',d:'Open the player when the module is enabled',v:0},
    {t:'b',n:'Auto Play',d:'Start playing when a track is selected',v:1}
  ],
  renderOrder:900,
  onRender:drawMusic,
  defaultOn:false,
  onEnable(){},
  onInit(){}
});

// 设置项与 MP 状态同步（播放器内部状态是权威，设置项只是入口）
const __mpMod=getMod('MusicPlayer');
if(__mpMod){
  document.addEventListener('erosclient:module-toggle',(e)=>{
    const d=e&&e.detail;
    if(!d||d.name!=='MusicPlayer') return;
    if(d.enabled){
      const st=__mpMod.settings.find(s=>s.n==='Start Open');
      if(st&&st.v) mpOpen();
    }else{
      mpClose();
    }
  });
}

window.__erosclientMusicTick=function(){
  const m=getMod('MusicPlayer');
  if(!m) return;
  const v=m.settings.find(s=>s.n==='Volume');
  if(v&&Math.abs((+v.v/100)-MP.vol)>0.001&&!MP.__volSync){ MP.vol=clamp(+v.v/100,0,1); mpApplyVol(); }
  const sp=m.settings.find(s=>s.n==='Spectrum');
  if(sp){ const want=sp.vals&&sp.vals[sp.v]==='Real'?'Real':'Simulated'; if(want!==MP.spectrum){ MP.spectrum=want; if(want==='Real') mpGraph(); } }
};
setInterval(()=>{ try{ window.__erosclientMusicTick(); }catch(_){} },600);

}catch(_e){try{window.__SX_FAIL.push('modules/Visual/MusicPlayer.js')}catch(_){};__SX_ERRS.push('SEG@modules/Visual/MusicPlayer.js: '+(_e&&_e.message));}

/* ===== modules/Visual/DynamicIsland.js ===== */
try{
/* ═══════════════════════════════════════════════════════════════════════════
   DynamicIsland — 灵动岛（Visual 模块，可开关 / 可缩放 / 可拖动）

   参考：beststoryilove/Harmonia-MusicPlayer 的 fab-island 胶囊玻璃件
        （ensureLens / applyLensGlass / applyLensGel / moveLensToItem 那套
         「玻璃透镜 + 内容克隆 + 位置吸附」的思路）。

   本实现与其差异（也是适配点）：
     · Harmonia 是 DOM 元素 + CSS backdrop-filter；本客户端是 canvas 单帧
       渲染，所以用三段渐变 + 内高光 + 边缘描边模拟同样的玻璃折射观感，
       不引入任何 DOM 节点，不影响游戏帧与命中判定。
     · Harmonia 的 items 是静态标签（MV/分享/PIP/歌词/发现/设置）；这里换成
       运行时内容源：Targethud（目标血量/距离/装备）、Music（曲名/进度/
       频谱）、Status（FPS/TPS/Ping/坐标），三源按优先级自动轮换。
     · 新增模块开关入口：岛右侧一列「开关点」，每个点对应一个 Visual
       模块的 on 状态，点击即切；展开后给出 6 格开关网格。
     · 大小可调：Size 设置项（50~200）+ 右下手柄拖拽，拖拽直接写回设置项，
       旧存档不依赖索引，靠名称查找。

   数据源：window.ErosClientStatus / S.status 等多路探测（Targethud 代行）；
          window.ErosClientMusic（Music 联动，无则自动降级）。
   ═══════════════════════════════════════════════════════════════════════════ */

const ID_LS='erosclient.island.layout';

const ID={
  anim:0,
  open:0,          // 展开动画 0..1
  expanded:false,
  hover:false,
  c0:false,
  dragging:false,
  dragDX:0, dragDY:0,
  resizing:false,
  resizeBase:0,
  offX:0, offY:0,   // 运行时偏移（设置项 Init X/Y 作种子）
  seedX:0, seedY:0,
  toggles:[],       // [{id,name,on}]
  hotDot:-1,
  hotCell:-1,
  hotBody:false,
  hotGrip:false,
  marquee:0,
  glow:0,
  cur:0,            // 当前内容源：0 status 1 music 2 target
  curT:0,
  manualOpen:false,
  dotR:0, dotGap:0, dotX:0,
  cells:null, grip:null,
  lastMX:null, lastMY:null,
  x:0, y:0, w:0, h:0, // 上一帧几何（命中用）
  pulse:0,
  tabs:null,          // 展开态源切换 tab 的命中矩形
  hotTab:-1,
  pin:0,              // 0=Auto 1=Status 2=Music 3=Target
  flash:null,         // 刚被切换的开关格（点击反馈）
  noteAnim:1, noteKey:'', // 通知入场动画 0..1
  notes:[],           // 见 ID_NOTES 的别名（兼容旧引用）
  /* 丝滑动画：临界阻尼弹簧速度项（帧率无关、不过冲、 settling 快） */
  vOpen:0, vAnim:0, vNote:0, vPulse:0,
  hoverA:0, vHover:0,  // hover 强度（平滑亮起/熄灭）
  swapA:1, vSwap:0,    // 内容源切换：0→1 的淡入淡出，消除文字突变
  lastSrc:0,           // 上一次内容源，用于触发 swap 动画
  fpsHist:[],          // FPS 迷你走势图（功能扩展）
  fpsAt:0,
  quick:null,          // 展开态快捷动作命中区
  hotQuick:-1          // 当前 hover 的快捷动作
};

/* 临界阻尼弹簧（Game Programming Gems 4，稳定、无过冲、帧率无关）。
   替代裸 animate(cur+(target-cur)*speed)：后者在掉帧时会跳、恢复时会抖。 */
function idSpring(cur, vel, target, dt, omega){
  omega=omega||16;
  const f=1+2*dt*omega, oo=omega*omega, hoo=dt*oo, hhoo=dt*hoo;
  const inv=1/(f+hhoo);
  const nx=(f*cur+dt*vel+hhoo*target)*inv;
  const nv=(vel+hoo*(target-cur))*inv;
  return [nx,nv];
}
function idSpring2(obj,key,velKey,target,dt,omega){
  const r=idSpring(obj[key],obj[velKey]||0,target,dt,omega);
  obj[key]=r[0]; obj[velKey]=r[1];
  return r[0];
}

/* 模块开关通知：灵动岛最该做的事就是"回应操作"。
   1.8 秒后自动退回常规内容，最多留最近 3 条。 */
const ID_NOTES=[];
try{
  document.addEventListener('erosclient:module-toggle',(ev)=>{
    const d=ev&&ev.detail;
    if(!d||!d.name||d.name==='DynamicIsland') return;
    try{ idPushNote(d.name,!!d.enabled); }catch(_){}
    try{ ID.flash={id:d.name,at:performance.now()}; }catch(_){}
  });
}catch(_){}

function idPrefGet(){
  try{ return JSON.parse(localStorage.getItem(ID_LS)||'{}')||{}; }catch(_){ return {}; }
}
function idPrefSet(o){
  try{ localStorage.setItem(ID_LS,JSON.stringify(o)); }catch(_){}
}

/* ── 数据源探测 ─────────────────────────────────────────────────────────── */
function idStatus(){
  const cands=[];
  try{ if(window.ErosClientStatus) cands.push(window.ErosClientStatus); }catch(_){}
  try{ if(window.__erosclientStatus) cands.push(window.__erosclientStatus); }catch(_){}
  try{ if(typeof S!=='undefined'&&S){
    if(S.status) cands.push(S.status);
    if(S.__status) cands.push(S.__status);
    if(S.stat) cands.push(S.stat);
    if(S.bus) cands.push(S.bus);
  } }catch(_){}
  for(const c of cands){ if(c&&typeof c==='object') return c; }
  return null;
}

function idTarget(){
  const st=idStatus();
  if(!st) return null;
  let arr=null;
  if(Array.isArray(st.targets)) arr=st.targets;
  /* 旧分支错写成 Array.isArray(st.targets)，被上面的 if 抢先命中后永远不可达，
     单一 target 对象（targethud 只给一个目标时）读不到 → 灵动岛目标源永远为空。 */
  else if(st.target&&typeof st.target==='object') arr=[st.target];
  else if(Array.isArray(st.tg)) arr=st.tg;
  if(!arr||!arr.length) return null;
  let best=null;
  for(const t of arr){
    if(!t||t.ally) continue;
    const d=Number.isFinite(+t.d)?+t.d:999;
    if(!best||d<best.d) best={name:String(t.name||'Target'),hp:+t.hp||0,d:d,held:t.held||t.item||''};
  }
  return best;
}

function idMusic(){
  try{ return window.ErosClientMusic||null; }catch(_){ return null; }
}

/* ── 模块开关采集 ───────────────────────────────────────────────────────── */
const ID_WATCH=['Arraylist','Watermark','Keystrokes','Hud','Notifications','MusicPlayer','DynamicIsland','Interface','ESP','Tracers'];

function idSyncToggles(){
  const out=[];
  try{
    for(const nm of ID_WATCH){
      const m=getMod(nm);
      if(!m) continue;
      if(nm==='DynamicIsland') continue;
      out.push({id:nm,label:idShort(nm),on:!!m.on});
    }
  }catch(_){}
  // 不足 6 个时用其余已启用 Visual 模块补位
  if(out.length<6&&Array.isArray(MODS)){
    for(const m of MODS){
      if(out.length>=6) break;
      if(!m||m.cat!=='Visual'||m.name==='DynamicIsland') continue;
      if(out.some(o=>o.id===m.name)) continue;
      out.push({id:m.name,label:idShort(m.name),on:!!m.on});
    }
  }
  ID.toggles=out.slice(0,8);
}

function idShort(n){
  return String(n).replace(/[^A-Za-z0-9]/g,'').slice(0,7);
}

/* ── 设置读取 ───────────────────────────────────────────────────────────── */
function idCfg(){
  const m=getMod('DynamicIsland');
  const get=(n,d)=>{ try{ const s=m&&m.settings&&m.settings.find(x=>x.n===n); return s?s.v:d; }catch(_){ return d; } };
  const enumAt=(n,fb)=>{ try{ const s=m&&m.settings&&m.settings.find(x=>x.n===n); if(!s) return fb; return (s.vals&&s.vals[s.v])||fb; }catch(_){ return fb; } };
  return {
    size:clamp(+get('Size',100)||100,50,200),
    style:enumAt('Style','Classic'),
    anchor:enumAt('Anchor','Top Center'),
    offX:+get('Offset X',0)||0,
    offY:+get('Offset Y',0)||0,
    alpha:clamp((+get('Opacity',100)||100)/100,0.15,1),
    glow:clamp((+get('Glow',70)||70)/100,0,1),
    glass:clamp((+get('Glass',80)||80)/100,0,1),
    showTarget:!!get('Show Target',1),
    showMusic:!!get('Show Music',1),
    showStatus:!!get('Show Status',1),
    showToggles:!!get('Show Toggles',1),
    showSpectrum:!!get('Show Spectrum',1),
    expand:!!get('Expand on Target',1),
    marquee:!!get('Marquee',1),
    shader:enumAt('Shader','Aurora'),
    source:enumAt('Source','Auto'),
    notes:!!get('Notifications',1),
    ring:!!get('Progress Ring',1),
    dots:(()=>{ const v=+get('Toggle Dots',4); return Number.isFinite(v)?clamp(v,0,4):4; })(),
    snap:!!get('Snap to Anchor',1),
    clickAction:enumAt('Click Action','Expand'),
    sparkline:!!get('FPS Sparkline',1),
    quickAct:!!get('Quick Actions',1)
  };
}

function idSetSetting(name,value){
  try{
    const m=getMod('DynamicIsland');
    if(!m||!m.settings) return;
    const s=m.settings.find(x=>x.n===name);
    if(!s) return;
    s.v=value;
  }catch(_){}
}

/* ── 几何 ───────────────────────────────────────────────────────────────── */
function idGeom(cfg,expand){
  const LW=W/K, LH=H/K;
  const k=cfg.size/100;
  // 折叠基准
  const ch=Math.round(34*k);
  const cw=Math.round(Math.min(320,190*k+(cfg.showToggles?Math.min(cfg.dots,ID.toggles.length)*7:0)));
  // 展开基准
  const ew=Math.round(Math.min(432,Math.max(312,380*k)));
  const eh=Math.round(218*k);
  let w=Math.round(lerp(cw,ew,expand));
  let h=Math.round(lerp(ch,eh,expand));
  /* 极小窗口 / 超大 Size 时先收缩，保证整块岛都在视口内 */
  const safeW=Math.max(72,LW-20), safeH=Math.max(26,LH-20);
  if(w>safeW){ const r=safeW/w; w=safeW; h=Math.max(26,Math.round(h*r)); }
  if(h>safeH){ const r=safeH/h; h=safeH; w=Math.max(72,Math.round(w*r)); }
  let x,y;
  const ax=cfg.anchor;
  if(ax==='Top Left'){ x=16; y=14; }
  else if(ax==='Top Right'){ x=LW-w-16; y=14; }
  else if(ax==='Bottom Center'){ x=(LW-w)/2; y=LH-h-16; }
  else { x=(LW-w)/2; y=12; }
  x+=cfg.offX+ID.offX;
  y+=cfg.offY+ID.offY;
  /* 完整内收：内容绝不能跑到边界外（旧值是 -20%..80%，展开态会溢出左右/上下） */
  const mx=10, my=10;
  x=clamp(x,mx,Math.max(mx,LW-w-mx));
  y=clamp(y,my,Math.max(my,LH-h-my));
  return {x,y,w,h,ch,cw,k,expand};
}

function idRadius(style,h){
  if(style==='Orb') return h*0.42;
  if(style==='Fluid') return h*0.5;
  return h*0.5;
}

/* 超椭圆（Orb/Fluid 用，比纯圆角更"活"） */
function idShape(x,y,w,h,r,style){
  r=Math.max(0,Math.min(r,w/2,h/2));
  /* Orb / Fluid 用真椭圆，不再只是"圆角矩形半径大一点"。
     内部小控件不传 style，仍走原来的圆角矩形，避免文字衬底也变成椭圆。 */
  if(style==='Orb'||style==='Fluid'){
    ctx.beginPath();
    ctx.ellipse(x+w/2,y+h/2,Math.max(1,w/2),Math.max(1,h/2),0,0,Math.PI*2);
    ctx.closePath();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(x+r,y);
  ctx.lineTo(x+w-r,y);
  ctx.quadraticCurveTo(x+w,y,x+w,y+r);
  ctx.lineTo(x+w,y+h-r);
  ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  ctx.lineTo(x+r,y+h);
  ctx.quadraticCurveTo(x,y+h,x,y+h-r);
  ctx.lineTo(x,y+r);
  ctx.quadraticCurveTo(x,y,x+r,y);
  ctx.closePath();
}

/* 内容护栏：岛内一切文字/频谱/开关/欣喜若狂的辉光都只能画在岛体轮廓里。
   以前 idGlass 自己 clip 完就 restore 了，后面的 idCompact/idExpanded
   全裸画：Orb/Fluid 是椭圆，文字在左右两端会捅出椭圆边界；开关点的光晕
   dr*3.2、通知灯 r*2.1 也会越过岛缘。这里统一收口，配一层轻微内缩，
   连描边锯齿都盖住。调用方 ctx.save() → idClipContent() → ... → ctx.restore()。 */
function idClipContent(g,cfg){
  const inset=1.2;
  idShape(g.x+inset,g.y+inset,g.w-inset*2,g.h-inset*2,
    Math.max(0,idRadius(cfg.style,g.h)-inset),cfg.style);
  ctx.clip();
}

/* ── 玻璃件 ─────────────────────────────────────────────────────────────── */
function idGlass(g,cfg,alpha,accent,accent2){
  const {x,y,w,h}=g;
  const r=idRadius(cfg.style,h);
  ctx.save();
  // 外投影
  ctx.shadowColor='rgba(0,0,0,'+(0.42*alpha).toFixed(3)+')';
  const blur=(typeof fxBlur==='function')?fxBlur(h*0.32):h*0.32;
  ctx.shadowBlur=blur;
  ctx.shadowOffsetY=h*0.10;
  idShape(x,y,w,h,r,cfg.style);
  ctx.fillStyle='rgba(10,9,16,'+(0.72*alpha).toFixed(3)+')';
  ctx.fill();
  ctx.restore();

  ctx.save();
  idShape(x,y,w,h,r,cfg.style); ctx.clip();

  // 主渐变体
  const base=ctx.createLinearGradient(x,y,x,y+h);
  base.addColorStop(0,'rgba(30,27,44,'+(0.96*alpha).toFixed(3)+')');
  base.addColorStop(0.5,'rgba(16,14,24,'+(0.96*alpha).toFixed(3)+')');
  base.addColorStop(1,'rgba(8,7,13,'+(0.97*alpha).toFixed(3)+')');
  ctx.fillStyle=base; ctx.fillRect(x,y,w,h);

  /* 斜向折射带：左上亮、中段透明、右下微亮。平面渐变加这一层才有玻璃的"厚度"。 */
  if(cfg.glass>0.05){
    const rg=ctx.createLinearGradient(x,y,x+w,y+h);
    rg.addColorStop(0,'rgba(255,255,255,'+(0.11*alpha*cfg.glass).toFixed(3)+')');
    rg.addColorStop(0.42,'rgba(255,255,255,0)');
    rg.addColorStop(0.72,'rgba(255,255,255,'+(0.045*alpha*cfg.glass).toFixed(3)+')');
    rg.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=rg; ctx.fillRect(x,y,w,h);
  }

  // 极光着色（Shader=Aurora：两团缓慢漂移的柔光）
  if(cfg.shader==='Aurora'&&cfg.glass>0.05){
    const t=performance.now()/1000;
    const g1=ctx.createRadialGradient(
      x+w*(0.22+0.08*Math.sin(t*0.5)),y+h*(0.2+0.1*Math.cos(t*0.42)),0,
      x+w*0.3,y+h*0.3,w*0.55
    );
    g1.addColorStop(0,rgb(accent,0.30*alpha*cfg.glass));
    g1.addColorStop(1,rgb(accent,0));
    ctx.fillStyle=g1; ctx.fillRect(x,y,w,h);
    const g2=ctx.createRadialGradient(
      x+w*(0.82+0.06*Math.cos(t*0.63)),y+h*(0.85+0.08*Math.sin(t*0.37)),0,
      x+w*0.8,y+h*0.8,w*0.6
    );
    g2.addColorStop(0,rgb(accent2,0.24*alpha*cfg.glass));
    g2.addColorStop(1,rgb(accent2,0));
    ctx.fillStyle=g2; ctx.fillRect(x,y,w,h);
  }

  // 内高光带
  const hl=ctx.createLinearGradient(x,y,x,y+h*0.55);
  hl.addColorStop(0,'rgba(255,255,255,'+(0.18*alpha).toFixed(3)+')');
  hl.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=hl; ctx.fillRect(x,y,w,h*0.55);

  // 底部内阴影：玻璃下缘的自然压暗，展开态比折叠态更明显
  const shY=y+h*(ID.open>0.5?0.58:0.7);
  const sh=ctx.createLinearGradient(0,shY,0,y+h);
  sh.addColorStop(0,'rgba(0,0,0,0)');
  sh.addColorStop(1,'rgba(0,0,0,'+(0.34*alpha).toFixed(3)+')');
  ctx.fillStyle=sh; ctx.fillRect(x,shY,w,y+h-shY);

  // 边框内侧 1px 亮线（模拟 lens 折射边）
  ctx.lineWidth=1;
  ctx.strokeStyle='rgba(255,255,255,'+(0.10*alpha).toFixed(3)+')';
  idShape(x+0.5,y+0.5,w-1,h-1,r,cfg.style);
  ctx.stroke();

  // 环绕流光：沿上边缘滑行的高光段
  {
    const p=(performance.now()/2600)%1;
    const sx=x+w*(p*1.4-0.2), sw=w*0.28;
    const lg=ctx.createLinearGradient(sx,0,sx+sw,0);
    lg.addColorStop(0,rgb(accent2,0));
    lg.addColorStop(0.5,rgb(accent2,0.55*alpha*cfg.glow));
    lg.addColorStop(1,rgb(accent2,0));
    ctx.fillStyle=lg;
    ctx.fillRect(x,y+1,w,1.6);
  }
  ctx.restore();

  // 外圈光晕（播放/目标时呼吸）
  const pulse=ID.pulse;
  if(cfg.glow>0.02&&pulse>0.01){
    ctx.save();
    ctx.shadowColor=rgb(accent2,0.55*pulse*alpha*cfg.glow);
    ctx.shadowBlur=(typeof fxBlur==='function')?fxBlur(h*0.55):h*0.55;
    idShape(x+1,y+1,w-2,h-2,r-1,cfg.style);
    ctx.strokeStyle=rgb(accent2,0.32*pulse*alpha*cfg.glow);
    ctx.lineWidth=1.4;
    ctx.stroke();
    ctx.restore();
  }
  // Neon 双层描边
  if(cfg.style==='Neon'){
    ctx.save();
    idShape(x+2,y+2,w-4,h-4,r-2,cfg.style);
    ctx.strokeStyle=rgb(accent,0.45*alpha);
    ctx.lineWidth=1; ctx.stroke();
    ctx.restore();
  }
}

/* ── 频谱小条 ───────────────────────────────────────────────────────────── */
/* ── 频谱 ────────────────────────────────────────────────────────────────
 * 折叠态用 idBars（解析式，轻），展开态用 idWave（吃 mpBars 的真实/模拟数组）。
 * 两套分开是为了展开时能拿到真实 FFT：mpBars() 每次都要 getByteFrequencyData，
 * 20 根柱子挤在 44px 的药丸里根本看不出来，白花性能。
 */
function idBars(x,y,h,count,alpha,accent,accent2,playing){
  const t=performance.now()/1000;
  const gap=1.6, bw=2.2;
  for(let i=0;i<count;i++){
    const ph=t*(2.4+i*0.31)+i*0.9;
    let v=playing?(0.35+0.65*Math.abs(Math.sin(ph))*Math.abs(Math.cos(ph*0.7))):0.12;
    const hh=Math.max(1.6,h*v);
    const g=ctx.createLinearGradient(0,y+h,0,y+h-hh);
    g.addColorStop(0,rgb(accent,0.9*alpha));
    g.addColorStop(1,rgb(accent2,0.75*alpha));
    ctx.fillStyle=g;
    ctx.fillRect(x+i*(bw+gap),y+h-hh,bw,hh);
  }
}

function idWave(x,y,w,h,arr,alpha,accent,accent2){
  const n=arr.length;
  if(!n) return;
  const bw=Math.max(1.4,(w-(n-1)*1.4)/n);
  for(let i=0;i<n;i++){
    const v=clamp(arr[i],0,1);
    const hh=Math.max(1.5,h*v);
    const g=ctx.createLinearGradient(0,y+h,0,y+h-hh);
    g.addColorStop(0,rgb(accent,0.85*alpha));
    g.addColorStop(1,rgb(accent2,0.75*alpha));
    ctx.fillStyle=g;
    const bx=x+i*(bw+1.4);
    const r=Math.min(bw/2,hh/2);
    idShape(bx,y+h-hh,bw,hh,r);
    ctx.fillStyle=g; ctx.fill();
    /* 顶端反光点：频谱柱不再是纯色长方块，展开态一眼就能看出"有光" */
    ctx.fillStyle=rgb([255,255,255],0.34*alpha);
    ctx.beginPath();
    ctx.arc(bx+bw/2,y+h-hh+Math.min(1.4,r*0.7),Math.max(0.6,Math.min(1.1,bw*0.28)),0,Math.PI*2);
    ctx.fill();
  }
}

/* 折叠态的进度环（音乐进度 / 血量），比纯文字直读得多 */
function idRing(cx,cy,r,pct,alpha,accent,accent2,width){
  ctx.save();
  ctx.lineWidth=Math.max(1.6,width);
  ctx.strokeStyle=rgb([120,116,140],0.35*alpha);
  ctx.beginPath(); ctx.arc(cx,cy,r,0,Math.PI*2); ctx.stroke();
  if(pct>0.001){
    const g=ctx.createLinearGradient(cx-r,cy-r,cx+r,cy+r);
    g.addColorStop(0,rgb(accent,0.95*alpha));
    g.addColorStop(1,rgb(accent2,0.95*alpha));
    ctx.strokeStyle=g;
    ctx.lineCap='round';
    const end=-Math.PI/2+Math.PI*2*clamp(pct,0,1);
    ctx.beginPath();
    ctx.arc(cx,cy,r,-Math.PI/2,end);
    ctx.stroke();
    /* 进度末端光点：即使只有 1% 也能看清环走到哪 */
    ctx.fillStyle=rgb(accent2,0.95*alpha);
    ctx.beginPath();
    ctx.arc(cx+Math.cos(end)*r,cy+Math.sin(end)*r,Math.max(1.5,width*0.55),0,Math.PI*2);
    ctx.fill();
  }
  ctx.restore();
}

/* ── FPS 迷你走势图（展开态底部，功能扩展）───────────────────────────────
 * 环形缓冲里是最近 N 次采样的 fps；画成带填充的面积线，一眼看出卡顿。
 * 数据来自 idStatus().fps，无数据时画一条平静的呼吸基线。 */
function idSparkline(x,y,w,h,alpha,accent,accent2){
  const arr=ID.fpsHist;
  ctx.save();
  ctx.beginPath(); ctx.rect(x,y,w,h); ctx.clip();
  const base=y+h;
  // 60fps 为满格，上限 clamp 到 120 避免抖动把曲线弹出
  const pts=[];
  const n=arr.length;
  for(let i=0;i<n;i++){
    const px=x+(n<=1?0:(i/(n-1))*w);
    const v=clamp((arr[i]||0)/60,0,1.4);
    pts.push([px,base-clamp(v,0,1.15)*h]);
  }
  if(pts.length>1){
    ctx.beginPath();
    ctx.moveTo(pts[0][0],base);
    for(const p of pts) ctx.lineTo(p[0],p[1]);
    ctx.lineTo(pts[pts.length-1][0],base);
    ctx.closePath();
    const gd=ctx.createLinearGradient(0,y,0,base);
    gd.addColorStop(0,rgb(accent2,0.24*alpha));
    gd.addColorStop(1,rgb(accent2,0));
    ctx.fillStyle=gd; ctx.fill();
    ctx.beginPath();
    for(let i=0;i<pts.length;i++){ i?ctx.lineTo(pts[i][0],pts[i][1]):ctx.moveTo(pts[i][0],pts[i][1]); }
    ctx.strokeStyle=rgb(accent2,0.85*alpha); ctx.lineWidth=1.2; ctx.stroke();
  }else{
    const p=0.5+0.5*Math.sin(performance.now()/600);
    ctx.beginPath(); ctx.moveTo(x,base-h*0.2*p); ctx.lineTo(x+w,base-h*0.2*p);
    ctx.strokeStyle=rgb(accent2,0.28*alpha); ctx.lineWidth=1; ctx.stroke();
  }
  ctx.restore();
}

/* ── 通知（灵动岛的"灵魂"）────────────────────────────────────────────────
 * 模块被开关时，岛先短暂显示 "XXX  ON/OFF"，1.8 秒后再回到常规内容。
 * 这条比任何静态信息都重要：它是"你在操作、系统在回应"的唯一反馈。
 */
function idPushNote(name,on){
  ID_NOTES.push({text:String(name).replace(/([a-z])([A-Z])/g,'$1 $2').slice(0,24),on:!!on,at:performance.now()});
  if(ID_NOTES.length>3) ID_NOTES.shift();
}

function idNoteNow(){
  const t=performance.now();
  while(ID_NOTES.length&&t-ID_NOTES[0].at>1800) ID_NOTES.shift();
  return ID_NOTES.length?ID_NOTES[ID_NOTES.length-1]:null;
}

/* ── 内容：折叠态 ───────────────────────────────────────────────────────── */
function idCompact(g,cfg,alpha,accent,accent2,src,tg,mu,note){
  const {x,y,w,h}=g;
  const pad=Math.max(8,h*0.24);
  let cx=x+pad;
  const cy=y+h/2;

  /* ① 左：通知图标 > 频谱 > 呼吸点 */
  if(note){
    const na=ID.noteAnim===undefined?1:ID.noteAnim;
    ctx.save();
    ctx.globalAlpha*=na;
    ctx.translate((1-na)*10,0);
    const r=h*0.17;
    ctx.beginPath(); ctx.arc(cx+r,cy,r,0,Math.PI*2);
    ctx.fillStyle=rgb(note.on?accent2:[170,120,140],0.95*alpha); ctx.fill();
    ctx.beginPath(); ctx.arc(cx+r,cy,r*2.1,0,Math.PI*2);
    ctx.fillStyle=rgb(note.on?accent2:[170,120,140],0.14*alpha); ctx.fill();
    cx+=r*2+pad*0.8;
    ctx.restore();
  }else if(cfg.showSpectrum&&(src===1||src===2)){
    idBars(cx,cy-h*0.28,h*0.56,5,alpha,accent,accent2,src===1&&mu&&mu.state&&mu.state.playing);
    cx+=5*(2.2+1.6)+pad*0.8;
  }else{
    const p=0.55+0.45*Math.sin(performance.now()/700);
    ctx.beginPath(); ctx.arc(cx+h*0.14,cy,h*0.12,0,Math.PI*2);
    ctx.fillStyle=rgb(accent2,(0.45+0.5*p)*alpha); ctx.fill();
    ctx.beginPath(); ctx.arc(cx+h*0.14,cy,h*0.24,0,Math.PI*2);
    ctx.fillStyle=rgb(accent2,0.14*alpha*p); ctx.fill();
    cx+=h*0.14*2+pad*0.8;
  }

  /* ② 右：进度环（音乐/目标） + 开关点 */
  let rightLimit=x+w-pad;
  if(cfg.showToggles&&ID.toggles.length){
    const maxDots=Math.max(0,Math.min(4,Math.round(cfg.dots)));
    const dots=ID.toggles.slice(0,maxDots);
    const dr=Math.max(2.4,h*0.075);
    const dgap=dr*2.2+4;
    const totW=dots.length*dgap;
    rightLimit=x+w-pad-totW;
    for(let i=0;i<dots.length;i++){
      const t=dots[i];
      const dx=x+w-pad-totW+dr+i*dgap;
      const hov=ID.hotDot===i;
      ctx.beginPath(); ctx.arc(dx,cy,dr*(hov?1.45:1),0,Math.PI*2);
      ctx.fillStyle=rgb(t.on?accent2:[110,106,124],(t.on?0.95:0.5)*alpha);
      ctx.fill();
      if(t.on){
        ctx.beginPath(); ctx.arc(dx,cy,dr*3.2,0,Math.PI*2);
        ctx.fillStyle=rgb(accent2,0.13*alpha); ctx.fill();
      }
      if(hov){
        /* 提示条画进岛内，不再漂到岛外（旧逻辑放在 y+h+6 / y-22，
           是上一版「内容越界」投诉的主要来源）。范围也 clamp 在岛体内。 */
        const lw=tw(t.label,9,true)+12;
        const tx=clamp(dx-lw/2,x+4,Math.max(x+4,x+w-lw-4));
        const ty=y+2;
        idShape(tx,ty,Math.min(lw,w-8),Math.min(16,h-4),5);
        ctx.fillStyle='rgba(12,10,19,'+(0.95*alpha)+')'; ctx.fill();
        ctx.save(); ctx.beginPath(); ctx.rect(tx,ty,Math.min(lw,w-8),Math.min(16,h-4)); ctx.clip();
        text(tx+6,ty+3,t.label,[236,233,246],0.95*alpha,false,true,9);
        ctx.restore();
      }
    }
    ID.dotX=x+w-pad-totW+dr;
    ID.dotGap=dgap;
    ID.dotR=dr;
  }

  /* 环：只在没有通知时显示，避免和通知争空间 */
  if(!note&&cfg.ring&&src===1&&mu&&mu.state&&mu.state.dur>0){
    const r=h*0.26;
    const rx=rightLimit-r-pad*0.2;
    const pct=clamp((mu.state.t||0)/mu.state.dur,0,1);
    idRing(rx,cy,r,pct,alpha,accent,accent2,Math.max(1.6,h*0.075));
    rightLimit=rx-r-pad*0.6;
  }else if(!note&&cfg.ring&&src===2&&tg){
    const r=h*0.26;
    const rx=rightLimit-r-pad*0.2;
    idRing(rx,cy,r,clamp(tg.hp/20,0,1),alpha,[255,110,130],accent2,Math.max(1.6,h*0.075));
    rightLimit=rx-r-pad*0.6;
  }

  /* ③ 主体文字 */
  ctx.save();
  ctx.beginPath(); ctx.rect(cx-2,y,Math.max(10,rightLimit-cx-4),h); ctx.clip();
  let main='',sub='';
  let c1=[238,236,248],c2=[150,146,168];
  if(note){
    main=note.text;
    sub=note.on?'ON':'OFF';
    c1=note.on?[240,244,255]:[200,196,214];
    c2=note.on?accent2:[190,140,160];
    alpha*=ID.noteAnim===undefined?1:ID.noteAnim;
  }else if(src===2&&tg){
    main=tg.name;
    sub=(Number.isFinite(tg.d)?tg.d.toFixed(1):'--')+'m  '+Math.round(tg.hp)+'hp';
    c2=[255,120,140];
  }else if(src===1&&mu&&mu.state){
    const st=mu.state, tr=(st.playlist&&st.playlist[st.idx])||null;
    main=tr?tr.name:'Music';
    const d=st.dur||0;
    const pct=d>0?Math.round(clamp((st.t||0)/d,0,1)*100):0;
    sub=(st.playing?'▶ ':'|| ')+pct+'%';
    c2=st.playing?accent2:[150,146,168];
  }else{
    const st=idStatus()||{};
    main='ErosClient';
    sub=(st.fps?Math.round(st.fps)+' fps':'v'+(window.__erosclientGame||''));
    if(st.ping) sub+='  '+Math.round(st.ping)+'ms';
  }
  const fs=Math.max(9,h*0.34);
  const twm=tw(main,fs,true);
  const avail=Math.max(20,rightLimit-cx-4);
  if(twm>avail&&cfg.marquee){
    const total=twm+fs*2;
    const off=(ID.marquee*40)%total;
    ctx.beginPath(); ctx.rect(cx-2,y,avail,h); ctx.clip();
    text(cx-off,cy-fs*0.46,main,c1,0.97*alpha,false,true,fs);
    text(cx-off+total,cy-fs*0.46,main,c1,0.97*alpha,false,true,fs);
  }else{
    text(cx,cy-fs*0.46,main,c1,0.97*alpha,false,true,fs);
  }
  if(sub){
    const fs2=Math.max(7,fs*0.62);
    text(cx,cy+fs*0.62,sub,c2,0.82*alpha,false,false,fs2);
  }
  ctx.restore();
}

/* ── 内容：展开态 ───────────────────────────────────────────────────────── */
function idExpanded(g,cfg,alpha,accent,accent2,tg,mu,note){
  const {x,y,w,h,k}=g;
  const pad=Math.round(14*k);

  /* ① 顶行：标题 + 源 tab */
  text(x+pad,y+Math.round(9*k),'EROSCLIENT ISLAND',[188,184,206],0.5*alpha,false,true,Math.round(8.5*k));
  const tabs=['STATUS','MUSIC','TARGET'];
  const _ks=Math.max(1e-6,Number.isFinite(K)?K:1);
  const _mx=S.mx/_ks;
  const _my=S.my/_ks;
  const tabFs=Math.max(7,Math.round(8*k));
  const tabH=Math.round(15*k);
  let tabX=x+w-pad;
  ID.tabs=[];
  for(let i=tabs.length-1;i>=0;i--){
    const label=tabs[i];
    const twd=tw(label,tabFs,true)+Math.round(12*k);
    const bx=Math.max(x+Math.round(96*k),tabX-twd);
    const active=(ID.pin===i+1);
    const hov=(_mx>=bx&&_mx<=bx+twd&&_my>=y+Math.round(5*k)&&_my<=y+Math.round(5*k)+tabH);
    idShape(bx,y+Math.round(5*k),twd,tabH,Math.round(tabH/2));
    if(active){
      const gr=ctx.createLinearGradient(bx,0,bx+twd,0);
      gr.addColorStop(0,rgb(accent,0.35*alpha));
      gr.addColorStop(1,rgb(accent2,0.28*alpha));
      ctx.fillStyle=gr; ctx.fill();
    }else{
      ctx.fillStyle='rgba(255,255,255,'+((hov?0.13:0.06)*alpha).toFixed(3)+')'; ctx.fill();
    }
    text(bx+Math.round(6*k),y+Math.round(5*k)+tabH/2+tabFs*0.36,label,
      active?[245,245,255]:[176,172,196],(active?0.98:0.8)*alpha,active,true,tabFs);
    ID.tabs.push({x:bx,y:y+Math.round(5*k),w:twd,h:tabH,src:i+1,index:i});
    tabX=bx-Math.round(5*k);
  }

  /* ② 通知横幅（有通知就整块替换主卡） */
  const midY=y+Math.round(26*k);
  const midH=Math.round(58*k);

  if(note){
    const na=ID.noteAnim===undefined?1:ID.noteAnim;
    ctx.save();
    ctx.globalAlpha*=na;
    ctx.translate((1-na)*Math.round(18*k),0);
    idShape(x+pad,midY,w-pad*2,midH,Math.round(11*k));
    const gr=ctx.createLinearGradient(x+pad,midY,x+pad+w-pad*2,midY+midH);
    gr.addColorStop(0,rgb(note.on?accent2:accent,0.20*alpha));
    gr.addColorStop(1,'rgba(255,255,255,'+(0.03*alpha).toFixed(3)+')');
    ctx.fillStyle=gr; ctx.fill();

    const fs=Math.max(11,Math.round(15*k));
    ctx.save();
    ctx.beginPath(); ctx.rect(x+pad*1.6,midY,w-pad*3.2,midH); ctx.clip();
    text(x+pad*1.6,midY+midH*0.40,note.text,[244,242,252],0.98*alpha,true,true,fs);
    ctx.restore();
    text(x+pad*1.6,midY+midH*0.74,note.on?'MODULE ENABLED':'MODULE DISABLED',
      note.on?accent2:[220,150,170],0.9*alpha,false,false,Math.max(8,Math.round(9*k)));

    /* 右侧状态灯泡 */
    const br=Math.round(11*k);
    const bx=x+w-pad*1.6-br, by=midY+midH/2;
    ctx.beginPath(); ctx.arc(bx,by,br,0,Math.PI*2);
    ctx.fillStyle=rgb(note.on?accent2:[190,110,130],0.95*alpha); ctx.fill();
    ctx.beginPath(); ctx.arc(bx,by,br*2.1,0,Math.PI*2);
    ctx.fillStyle=rgb(note.on?accent2:[190,110,130],0.16*alpha); ctx.fill();
    ctx.restore();
  }else{
    /* 主信息卡 */
    idShape(x+pad,midY,w-pad*2,midH,Math.round(11*k));
    ctx.fillStyle='rgba(255,255,255,'+(0.045*alpha).toFixed(3)+')'; ctx.fill();

    let main='ErosClient',sub='',pct=-1,tag='';
    if(tg){
      main=tg.name;
      sub=Math.round(tg.hp)+' hp   ·   '+(Number.isFinite(tg.d)?tg.d.toFixed(1)+' m':'-- m');
      pct=clamp(tg.hp/20,0,1);
      tag=tg.held?String(tg.held).slice(0,10):'TARGET';
    }else if(mu&&mu.state&&mu.state.playlist&&mu.state.playlist.length){
      const st=mu.state, tr=st.playlist[st.idx]||null;
      main=tr?tr.name:'Music';
      const d=st.dur||0;
      pct=d>0?clamp((st.t||0)/d,0,1):0;
      sub=(tr&&tr.artist?tr.artist+'   ·   ':'')+(st.playing?'PLAYING':'PAUSED');
      tag=st.playing?'LIVE':'IDLE';
    }else{
      const st=idStatus()||{};
      main='ErosClient';
      sub=[st.fps?Math.round(st.fps)+' fps':'',st.ping?Math.round(st.ping)+' ms':'',st.tps?Math.round(st.tps)+' tps':''].filter(Boolean).join('   ·   ')||'ready';
      tag='SYSTEM';
    }

    const fs=Math.max(10,Math.round(14*k));
    const textW=w-pad*2-Math.round(46*k);
    ctx.save();
    ctx.beginPath(); ctx.rect(x+pad*1.6,midY,textW,midH); ctx.clip();
    text(x+pad*1.6,midY+midH*0.30,main,[242,240,250],0.97*alpha,true,true,fs);
    text(x+pad*1.6,midY+midH*0.62,sub,[164,160,182],0.85*alpha,false,false,Math.max(8,Math.round(9.5*k)));
    ctx.restore();

    /* 右上角小标签 */
    if(tag){
      const tfs=Math.max(7,Math.round(7.5*k));
      const twd=tw(tag,tfs,true)+Math.round(8*k);
      const tagX=x+w-pad-Math.round(10*k)-twd;
      idShape(tagX,midY+Math.round(6*k),twd,Math.round(12*k),Math.round(6*k));
      ctx.fillStyle='rgba(255,255,255,'+(0.07*alpha).toFixed(3)+')'; ctx.fill();
      text(tagX+Math.round(4*k),midY+Math.round(6*k)+Math.round(9*k),tag,
        [200,196,220],0.85*alpha,false,true,tfs);
    }

    /* 进度条 / 血条 */
    if(pct>=0){
      const bw=w-pad*3.2, bx=x+pad*1.6, by=midY+midH-Math.round(9*k);
      idShape(bx,by,bw,Math.round(3.6*k),Math.round(2*k));
      ctx.fillStyle='rgba(255,255,255,'+(0.12*alpha).toFixed(3)+')'; ctx.fill();
      const gr=ctx.createLinearGradient(bx,0,bx+bw,0);
      gr.addColorStop(0,rgb(accent,0.95*alpha));
      gr.addColorStop(1,rgb(accent2,0.95*alpha));
      idShape(bx,by,Math.max(3,bw*pct),Math.round(3.6*k),Math.round(2*k));
      ctx.fillStyle=gr; ctx.fill();
    }

    /* 频谱（音乐时才画真数据，其它源给一条低幅呼吸线，纯装饰但有生命感） */
    if(cfg.showSpectrum){
      const wy=midY+midH-Math.round(30*k), wh=Math.round(16*k);
      const wx=x+pad*1.6, ww=w-pad*3.2;
      if(mu&&mu.state&&mu.state.playlist&&mu.state.playlist.length&&typeof mpBars==='function'){
        let arr=null;
        try{ arr=mpBars(22); }catch(_){ arr=null; }
        if(arr&&arr.length) idWave(wx,wy,ww,wh,arr,alpha*0.9,accent,accent2);
        else idBars(wx,wy+wh,wh*0.8,16,alpha*0.7,accent,accent2,false);
      }else{
        const t=performance.now()/1000;
        const arr=[];
        for(let i=0;i<22;i++) arr.push(0.10+0.16*Math.abs(Math.sin(t*1.6+i*0.55)));
        idWave(wx,wy,ww,wh,arr,alpha*0.7,accent,accent2);
      }
    }
  }

  /* ③ 开关网格 4×2 */
  const gy=midY+midH+Math.round(10*k);
  const cols=4, rows=2;
  const gapx=Math.round(7*k), gapy=Math.round(7*k);
  const cw=(w-pad*2-gapx*(cols-1))/cols;
  const chh=Math.max(Math.round(20*k),Math.min(Math.round(30*k),(h-gy-pad-gapy*(rows-1))/rows));
  ID.cells=[];
  const list=ID.toggles.slice(0,cols*rows);
  for(let i=0;i<list.length;i++){
    const c=i%cols, r=(i/cols)|0;
    const bx=x+pad+c*(cw+gapx), by=gy+r*(chh+gapy);
    const t=list[i];
    const hov=ID.hotCell===i;
    const lit=ID.flash&&ID.flash.id===t.id&&performance.now()-ID.flash.at<420;
    /* hover / 刚点过：先垫一层灯光，鼠标落点和操作反馈都更明确。
       hoverA 是弹簧平滑后的 hover 强度，避免光晕瞬亮瞬灭。 */
    if(hov||lit){
      ctx.save();
      ctx.globalAlpha*=0.55+0.45*(ID.hoverA||0);
      ctx.shadowColor=rgb(t.on?accent2:accent,0.42*alpha);
      ctx.shadowBlur=fxBlur(9*k);
      idShape(bx,by,cw,chh,Math.round(8*k));
      ctx.fillStyle='rgba(0,0,0,0.002)'; ctx.fill();
      ctx.restore();
    }
    idShape(bx,by,cw,chh,Math.round(8*k));
    if(t.on){
      const gr=ctx.createLinearGradient(bx,by,bx+cw,by+chh);
      gr.addColorStop(0,rgb(accent,(0.34+(lit?0.3:0))*alpha));
      gr.addColorStop(1,rgb(accent2,(0.16+(lit?0.2:0))*alpha));
      ctx.fillStyle=gr; ctx.fill();
      idShape(bx+0.5,by+0.5,cw-1,chh-1,Math.round(8*k));
      ctx.strokeStyle=rgb(accent2,(0.55+(lit?0.4:0))*alpha); ctx.lineWidth=1; ctx.stroke();
    }else{
      ctx.fillStyle='rgba(255,255,255,'+((hov?0.12:0.05)*alpha).toFixed(3)+')'; ctx.fill();
      idShape(bx+0.5,by+0.5,cw-1,chh-1,Math.round(8*k));
      ctx.strokeStyle='rgba(255,255,255,'+(0.08*alpha).toFixed(3)+')'; ctx.lineWidth=1; ctx.stroke();
    }
    const dr=Math.max(2,2.2*k);
    ctx.beginPath(); ctx.arc(bx+Math.round(8*k),by+chh/2,dr,0,Math.PI*2);
    ctx.fillStyle=rgb(t.on?accent2:[110,106,124],(t.on?0.95:0.55)*alpha); ctx.fill();
    text(bx+Math.round(14*k),by+chh/2+Math.round(3*k),t.label,t.on?[242,240,250]:[170,166,186],(t.on?0.95:0.72)*alpha,false,t.on,Math.max(7,Math.round(7.5*k)));
    ID.cells.push({x:bx,y:by,w:cw,h:chh,id:t.id,index:i});
  }

  /* ④ 底部：FPS 走势图 + 快捷动作 + 状态文字 */
  {
    const st=idStatus()||{};
    const lineY=y+h-Math.round(14*k);
    const sparkW=cfg.sparkline?Math.round(58*k):0;
    if(cfg.sparkline){
      idSparkline(x+pad,lineY-Math.round(2*k),sparkW,Math.round(11*k),alpha,accent,accent2);
    }
    /* 快捷动作三个小圆钮：音乐播放/暂停、折叠、切源。都画在岛内、命中也在岛内。 */
    ID.quick=[];
    if(cfg.quickAct&&ID.open>=0.9){
      const acts=[
        {id:'music',gl:'♫',fn:()=>{ try{ window.ErosClientMusic&&window.ErosClientMusic.play(); }catch(_){} }},
        {id:'fold',gl:'–',fn:()=>{ ID.manualOpen=false; }},
        {id:'source',gl:'⇄',fn:()=>{ ID.pin=(ID.pin+1)%4; idSetSetting('Source',['Auto','Status','Music','Target'][ID.pin]); ID.curT=performance.now(); }}
      ];
      const br=Math.round(7*k), bgap=Math.round(4*k)*2+br*2;
      const bx0=x+w-pad-br-(acts.length-1)*bgap;
      for(let i=0;i<acts.length;i++){
        const ax=bx0+i*bgap, ay=lineY+br-Math.round(2*k);
        const hov=ID.hotQuick===i;
        ctx.beginPath(); ctx.arc(ax,ay,br*(hov?1.18:1),0,Math.PI*2);
        ctx.fillStyle=rgb(hov?accent2:[120,116,142],(hov?0.9:0.42)*alpha); ctx.fill();
        ctx.save(); ctx.globalAlpha=(hov?0.98:0.7)*alpha;
        text(ax-br,ay-Math.round(5*k),acts[i].gl,[240,238,250],1,false,true,Math.max(8,Math.round(9*k)));
        ctx.restore();
        ID.quick.push({x:ax-br-2,y:ay-br-2,w:br*2+4,h:br*2+4,fn:acts[i].fn});
      }
    }
    const bits=[];
    if(st.fps) bits.push(Math.round(st.fps)+' fps');
    if(st.ping) bits.push(Math.round(st.ping)+' ms');
    if(st.tps) bits.push(Math.round(st.tps)+' tps');
    if(st.players) bits.push(Math.round(st.players)+' p');
    const s=bits.length?bits.join('   ·   '):('v'+(window.__erosclientGame||'1.0.0'));
    const tx=x+pad+sparkW+(sparkW?Math.round(6*k):0);
    const maxW=Math.max(0,(ID.quick.length?(ID.quick[0].x-Math.round(8*k)):(x+w-pad))-tx);
    /* 文字基线在 y+h-8k、top 对齐后向下铺开，clip 必须一直盖到岛底，
       否则正好把整行裁没（旧值高度 16k 会在这里截断）。 */
    ctx.save(); ctx.beginPath(); ctx.rect(tx,lineY-Math.round(10*k),maxW,Math.round(22*k)); ctx.clip();
    text(tx,y+h-Math.round(8*k),s,[138,134,160],0.7*alpha,false,true,Math.max(7,Math.round(7.5*k)));
    ctx.restore();
  }

  /* ⑤ 右下缩放手柄 */
  {
    const gx=x+w-Math.round(13*k), gyy=y+h-Math.round(13*k);
    const a2=(ID.hotGrip||ID.resizing)?0.85:0.32;
    ctx.save();
    ctx.strokeStyle=rgb(accent2,a2*alpha);
    ctx.lineWidth=1.3;
    for(let i=0;i<3;i++){
      const d=i*Math.round(3.4*k);
      ctx.beginPath();
      ctx.moveTo(gx+d,gyy+Math.round(4*k));
      ctx.lineTo(gx+Math.round(4*k),gyy+d);
      ctx.stroke();
    }
    ctx.restore();
    ID.grip={x:gx-Math.round(6*k),y:gyy-Math.round(6*k),w:Math.round(18*k),h:Math.round(18*k)};
  }
}

/* ── 主绘制 ─────────────────────────────────────────────────────────────── */
function drawIsland(dt){
  /* 大厅不显示：遵循模块自己的 Only In Game 开关 */
  if(typeof window.__erosHudInGame==='function'&&!window.__erosHudInGame('DynamicIsland',true)) return;
  dt=Math.min(dt||0.016,0.05);
  const m=getMod('DynamicIsland');
  if(!m) return;
  /* 临界阻尼弹簧：进出场不再有线性 lerp 的「尾巴拖沓」，也不会因掉帧跳变 */
  idSpring2(ID,'anim','vAnim',m.on?1:0,dt,13);
  ID.anim=clamp(ID.anim,0,1);
  if(ID.anim<0.01){
    ID.cells=null; ID.grip=null; ID.tabs=null; ID.quick=null;
    ID.x=0; ID.y=0; ID.w=0; ID.h=0;
    if(performance.now()-ID.curT>1000) idSyncToggles();
    return;
  }

  const cfg=idCfg();
  ID.marquee+=dt;

  /* FPS 走势采样（每 180ms 一格，环形缓冲固定 48 格） */
  try{
    const now=performance.now();
    if(now-ID.fpsAt>180){
      ID.fpsAt=now;
      const st=idStatus()||{};
      const f=Number(st.fps);
      ID.fpsHist.push(Number.isFinite(f)?f:0);
      if(ID.fpsHist.length>48) ID.fpsHist.shift();
    }
  }catch(_){}

  const tg=cfg.showTarget?idTarget():null;
  const mu=cfg.showMusic?idMusic():null;
  const playing=!!(mu&&mu.state&&mu.state.playing);

  /* 内容源：Source 设置优先（Auto 时按 目标 > 音乐 > 状态） */
  let want;
  if(cfg.source==='Target') want=2;
  else if(cfg.source==='Music') want=1;
  else if(cfg.source==='Status') want=0;
  else want=tg?2:(mu&&mu.state&&mu.state.playlist&&mu.state.playlist.length?1:0);
  if(want!==ID.cur){
    ID.lastSrc=ID.cur; ID.cur=want; ID.curT=performance.now();
    ID.swapA=0; ID.vSwap=0;   // 源切换触发一次 0→1 淡入，文字不再瞬切
  }
  ID.srcName=['STATUS','MUSIC','TARGET'][ID.cur]||'STATUS';
  idSpring2(ID,'swapA','vSwap',1,dt,10);
  ID.swapA=clamp(ID.swapA,0,1);

  const note=cfg.notes?idNoteNow():null;
  /* 通知出现时从 0 淡入并轻微滑入，1.8 秒后随 note 一起退场（弹簧收尾更干净） */
  const nk=note?(note.text+'/'+note.at):'';
  if(note&&ID.noteKey!==nk){ ID.noteKey=nk; ID.noteAnim=0; ID.vNote=0; }
  if(!note){ ID.noteKey=''; }
  idSpring2(ID,'noteAnim','vNote',note?1:0,dt,14);
  ID.noteAnim=clamp(ID.noteAnim,0,1);

  /* 展开：通知 > 目标（可关）> 手动。弹簧让展开/收起有惯性但不过冲 */
  const autoExpand=!!(cfg.expand&&tg);
  const targetOpen=autoExpand?1:0;
  const goal=(note||ID.manualOpen)?1:targetOpen;
  idSpring2(ID,'open','vOpen',goal,dt,15);
  ID.open=clamp(ID.open,0,1);
  if(!ID.manualOpen&&!targetOpen&&!note&&ID.open<0.02) ID.expanded=false;

  idSpring2(ID,'pulse','vPulse',(playing||tg||note)?1:0.35,dt,5);

  const g=idGeom(cfg,ID.open);
  ID.x=g.x; ID.y=g.y; ID.w=g.w; ID.h=g.h;

  let accent=[150,90,255], accent2=[80,200,255];
  try{
    if(typeof themed==='function'){
      const a1=themed(0), a2=themed(2);
      if(Array.isArray(a1)&&a1.length>=3) accent=a1;
      if(Array.isArray(a2)&&a2.length>=3) accent2=a2;
    }
  }catch(_){}

  /* 音乐面板打开时让位 */
  let hide=0;
  try{ if(window.ErosClientMusic&&window.ErosClientMusic.isOpen&&window.ErosClientMusic.isOpen()) hide=1; }catch(_){}
  const alpha=cfg.alpha*ID.anim*(1-hide*0.86);
  if(alpha<0.02){
    /* 岛已淡出/被音乐面板遮蔽：清掉上一帧的命中区，
       否则透明岛仍能响应点击（幽灵开关），且 hover 光晕残留。 */
    ID.cells=null; ID.grip=null; ID.tabs=null; ID.quick=null; ID.hotDot=-1; ID.hotCell=-1; ID.hotQuick=-1;
    ID.hover=false;
    idHandlePointer(cfg,g);
    return;
  }

  ctx.save();
  ctx.scale(K,K);

  const drop=(1-ID.anim);
  ctx.save();
  ctx.translate(0,-drop*24);

  idGlass(g,cfg,alpha,accent,accent2);

  /* 全局内容护栏：一切内容必须留在岛体轮廓内，从根上消灭越界 */
  ctx.save();
  idClipContent(g,cfg);

  /* 源切换的淡入：swapA 0→1 时整体轻微淡入并回落，避免文字硬跳 */
  const swapAlpha=alpha*(0.62+0.38*ID.swapA);

  /* hover 强度弹簧（开关格光晕平滑亮起/熄灭，不再瞬亮瞬灭） */
  idSpring2(ID,'hoverA','vHover',ID.hover?1:0,dt,18);

  ctx.save();
  if(ID.open<0.5){
    ID.cells=null; ID.grip=null; ID.tabs=null; ID.quick=null;
    idCompact(g,cfg,swapAlpha,accent,accent2,ID.cur,tg,mu,note);
  }else{
    ID.dotR=0;
    idExpanded(g,cfg,swapAlpha,accent,accent2,tg,mu,note);
  }
  ctx.restore();

  ctx.restore(); // content clip
  ctx.restore(); // drop
  ctx.restore(); // scale

  /* tab 点击：在指针处理之前消费掉，避免又被"展开/收起"逻辑吃掉 */
  if(S.clicked[0]&&ID.tabs&&ID.tabs.length&&ID.open>=0.5){
    const _iks=Math.max(1e-6,Number.isFinite(K)?K:1);
    const mx=S.mx/_iks, my=S.my/_iks;
    for(let i=0;i<ID.tabs.length;i++){
      const t=ID.tabs[i];
      if(mx>=t.x&&mx<=t.x+t.w&&my>=t.y&&my<=t.y+t.h){
        ID.pin=(ID.pin===t.src)?0:t.src;
        idSetSetting('Source',['Auto','Status','Music','Target'][ID.pin]);
        ID.curT=performance.now();
        S.clicked[0]=false;
        break;
      }
    }
  }

  idHandlePointer(cfg,g);
}

/* ── 指针 ───────────────────────────────────────────────────────────────── */
function idHandlePointer(cfg,g){
  const _pks=Math.max(1e-6,Number.isFinite(K)?K:1);
  const mx=S.mx/_pks, my=S.my/_pks;
  const down=S.down&&S.down[0];
  const click=!!S.clicked[0]&&!ID.c0;
  ID.c0=!!S.clicked[0];

  const inBox=(r)=>r&&mx>=r.x&&mx<=r.x+r.w&&my>=r.y&&my<=r.y+r.h;
  const inIsland=mx>=g.x-2&&mx<=g.x+g.w+2&&my>=g.y-2&&my<=g.y+g.h+2;
  ID.hover=inIsland;

  // 热区
  ID.hotDot=-1; ID.hotCell=-1; ID.hotGrip=false; ID.hotQuick=-1;
  if(inIsland){
    if(g.expand<0.5){
      if(ID.dotR>0){
        for(let i=0;i<Math.min(4,ID.toggles.length);i++){
          const dx=ID.dotX+i*ID.dotGap;
          if(Math.abs(mx-dx)<8&&Math.abs(my-(g.y+g.h/2))<g.h/2){ ID.hotDot=i; break; }
        }
      }
    }else{
      if(ID.quick) for(let i=0;i<ID.quick.length;i++){ if(inBox(ID.quick[i])){ ID.hotQuick=i; break; } }
      if(ID.hotQuick<0&&ID.cells) for(let i=0;i<ID.cells.length;i++){ if(inBox(ID.cells[i])){ ID.hotCell=i; break; } }
    }
    if(inBox(ID.grip)) ID.hotGrip=true;
  }

  // 缩放拖拽
  if(ID.hotGrip&&down&&!ID.resizing){
    ID.resizing=true; ID.resizeBase=cfg.size;
    ID.resizeStartY=my;
    ID.resizing0=g.k;
  }
  if(ID.resizing){
    if(down){
      const dy=(my-ID.resizeStartY);
      const nv=clamp(Math.round((ID.resizeBase+dy*1.6)/5)*5,50,200);
      if(nv!==Math.round(cfg.size)){
        idSetSetting('Size',nv);
        ID.resizeDirty=true;
      }
    }else{
      ID.resizing=false;
      idPrefSet(Object.assign(idPrefGet(),{size:idCfg().size}));
    }
  }

  // 面板拖动（非缩放手柄、非开关热区、非快捷动作）
  if(inIsland&&down&&!ID.hotGrip&&ID.hotDot<0&&ID.hotCell<0&&ID.hotQuick<0&&!ID.dragging&&!ID.resizing){
    ID.dragPend=true; ID.dragDX=mx; ID.dragDY=my;
  }
  if(ID.dragPend&&down){
    if(Math.abs(mx-ID.dragDX)>4||Math.abs(my-ID.dragDY)>4){
      ID.dragging=true; ID.dragPend=false;
    }
  }
  if(ID.dragging){
    if(down){
      ID.offX+=mx-(ID.lastMX==null?mx:ID.lastMX);
      ID.offY+=my-(ID.lastMY==null?my:ID.lastMY);
    }else{
      ID.dragging=false;
      let nx=Math.round(idCfg().offX+ID.offX), ny=Math.round(idCfg().offY+ID.offY);
      /* 吸附：离哪个锚点近就归位到哪个，避免岛停在半空中压住准星 */
      if(cfg.snap){
        const LW=W/K, LH=H/K;
        const cx=g.x+g.w/2, cy=g.y+g.h/2;
        const cand=[[LW/2,12+g.h/2],[16+g.w/2,14+g.h/2],[LW-16-g.w/2,14+g.h/2],[LW/2,LH-16-g.h/2]];
        let best=null,bd=Infinity;
        for(const p of cand){
          const d=(p[0]-cx)*(p[0]-cx)+(p[1]-cy)*(p[1]-cy);
          if(d<bd){ bd=d; best=p; }
        }
        const lim=Math.max(LW,LH)*0.22;
        if(best&&bd<lim*lim){ nx=Math.round(nx+(best[0]-cx)); ny=Math.round(ny+(best[1]-cy)); }
      }
      idSetSetting('Offset X',nx);
      idSetSetting('Offset Y',ny);
      ID.offX=0; ID.offY=0;
    }
  }
  ID.lastMX=mx; ID.lastMY=my;
  if(!down){ ID.dragPend=false; }

  if(click){
    if(!inIsland){
      if(ID.manualOpen){ ID.manualOpen=false; }
      return;
    }
    if(ID.dragging) return;
    /* 快捷动作（音乐/折叠/切源）、开关点、网格块、缩放手柄优先消费点击。
       旧实现把双击复位判定放在这些热区之前，且先写 ID.lastBodyClick —— 
       于是 320ms 内连点两个不同开关格，第二次点击被当成「双击岛体」直接复位
       位置/尺寸并 return，开关根本没切换。热区点击先走，并清掉双击计时器。 */
    if(ID.hotQuick>=0||ID.hotDot>=0||ID.hotCell>=0||ID.hotGrip) ID.lastBodyClick=0;
    if(ID.hotQuick>=0){
      const q=ID.quick&&ID.quick[ID.hotQuick];
      if(q&&typeof q.fn==='function'){ try{ q.fn(); }catch(_){} }
      return;
    }
    if(ID.hotDot>=0){
      const t=ID.toggles[ID.hotDot];
      /* setModuleOn 收的是模块对象，不是名字字符串。
         以前传 t.id，mod.on 写到字符串上被静默吞掉，岛上的开关点全是摆设。 */
      const tm=t&&getMod(t.id);
      if(tm){ try{ setModuleOn(tm,!tm.on); }catch(_){ try{ tm.on=!tm.on; }catch(__){} } idSyncToggles(); }
      return;
    }
    if(ID.hotCell>=0){
      const c=ID.cells[ID.hotCell];
      const cm=c&&getMod(c.id);
      if(cm){ try{ setModuleOn(cm,!cm.on); }catch(_){ try{ cm.on=!cm.on; }catch(__){} } idSyncToggles(); }
      return;
    }
    if(ID.hotGrip) return;
    /* 到这里才是不带热区的主体点击：双击岛体复位位置、尺寸回出厂值。 */
    const now=performance.now();
    if(now-(ID.lastBodyClick||0)<320){
      ID.offX=0; ID.offY=0; ID.lastBodyClick=0;
      idSetSetting('Offset X',0); idSetSetting('Offset Y',0); idSetSetting('Size',100);
      try{ idPushNote('Island Reset',true); }catch(_){}
      return;
    }
    ID.lastBodyClick=now;
    // 主体：默认折叠→展开；也可配置成轮换内容源 / 开关整个面板
    if(g.expand<0.5){
      if(cfg.clickAction==='Cycle Source'){
        ID.pin=(ID.pin+1)%4;
        idSetSetting('Source',['Auto','Status','Music','Target'][ID.pin]);
        ID.curT=performance.now();
      }else if(cfg.clickAction==='Toggle Panel'){
        try{ uiToggle(); }catch(_){}
      }else{
        ID.manualOpen=true;
      }
    }else{
      ID.manualOpen=false;
    }
  }

  // 每帧微同步开关状态（低频）
  if(performance.now()-ID.curT>1200) idSyncToggles();
}

/* ── 注册 ───────────────────────────────────────────────────────────────── */
register({
  name:'DynamicIsland',
  desc:'Harmonia-style dynamic island: target, music, toggles',
  cat: "Client",
  nm:{l:'dynamicisland',ls:'dynamicisland',n:'DynamicIsland',ns:'DynamicIsland'},
  disp:'Style',
  settings:[
    {t:'n',n:'Size',d:'Island scale, percent',v:100,min:50,max:200,step:5},
    {t:'e',n:'Style',d:'Shape family',v:0,vals:['Classic','Orb','Fluid','Neon']},
    {t:'e',n:'Shader',d:'Interior light',v:0,vals:['Aurora','Flat']},
    {t:'e',n:'Anchor',d:'Screen anchor',v:0,vals:['Top Center','Top Left','Top Right','Bottom Center']},
    {t:'e',n:'Source',d:'内容源：Auto 按 目标>音乐>状态 自动切；展开态还能点顶部 TARGET/MUSIC/STATUS 临时锁定',v:0,vals:['Auto','Status','Music','Target']},
    {t:'n',n:'Offset X',d:'Horizontal offset',v:0,min:-400,max:400,step:1},
    {t:'n',n:'Offset Y',d:'Vertical offset',v:0,min:-400,max:400,step:1},
    {t:'n',n:'Opacity',d:'Overall opacity %',v:100,min:15,max:100,step:1},
    {t:'n',n:'Glow',d:'Outer glow strength',v:70,min:0,max:100,step:1},
    {t:'n',n:'Glass',d:'Glass refraction strength',v:80,min:0,max:100,step:1},
    {t:'b',n:'Show Target',d:'Use targethud data as source',v:1},
    {t:'b',n:'Show Music',d:'Use music player as source',v:1},
    {t:'b',n:'Show Status',d:'Fallback to fps/ping',v:1},
    {t:'b',n:'Show Toggles',d:'Show module toggle dots',v:1},
    {t:'b',n:'Show Spectrum',d:'Show mini spectrum',v:1},
    {t:'b',n:'Expand on Target',d:'Auto expand when a target exists',v:1},
    {t:'b',n:'Marquee',d:'Scroll long labels',v:1},
    {t:'b',n:'Notifications',d:'模块开关时在岛上短暂显示 NAME ON/OFF（1.8s）',v:1},
    {t:'b',n:'Progress Ring',d:'折叠态显示音乐进度环 / 目标血量环',v:1},
    {t:'n',n:'Toggle Dots',d:'折叠态右侧显示几个模块开关点（0~4）',v:4,min:0,max:4,step:1},
    {t:'b',n:'Snap to Anchor',d:'拖动松手后吸附到最近的边角锚点',v:1},
    {t:'e',n:'Click Action',d:'折叠态点主体：展开 / 轮换内容源 / 开关面板；双击岛体复位位置和大小',v:0,vals:['Expand','Cycle Source','Toggle Panel']},
    {t:'b',n:'FPS Sparkline',d:'展开态底部画最近 FPS 走势面积图',v:1},
    {t:'b',n:'Quick Actions',d:'展开态底部显示 音乐/折叠/切源 三个快捷钮（均在岛内）',v:1}
  ],
  renderOrder:940,
  onRender:drawIsland,
  defaultOn:false,
  onInit(){ idSyncToggles(); }
});

idSyncToggles();
setInterval(()=>{ try{ idSyncToggles(); }catch(_){} },1500);

window.ErosClientIsland={
  state:ID,
  sync:idSyncToggles,
  toggles:()=>ID.toggles,
  isOpen:()=>!!ID.manualOpen,
  toggle:()=>{ ID.manualOpen=!ID.manualOpen; },
  setSize:(v)=>{ idSetSetting('Size',clamp(Math.round(v),50,200)); },
  /* 面板外也能验证岛上的开关点确实切到了模块（传的是模块对象，不是名字字符串） */
  toggleModule:(name)=>{
    const m=getMod(name);
    if(!m) return null;
    setModuleOn(m,!m.on);
    idSyncToggles();
    return !!m.on;
  },
  reset:()=>{
    ID.offX=0; ID.offY=0; ID.lastBodyClick=0;
    idSetSetting('Offset X',0); idSetSetting('Offset Y',0); idSetSetting('Size',100);
  },
  /* 其它模块/控制台也能往岛上推一条提示：ErosClientIsland.notify('已同步', true) */
  notify:(text,on)=>{ try{ idPushNote(String(text==null?'':text).slice(0,24),on!==false); }catch(_){} },
  geometry:()=>({x:ID.x,y:ID.y,w:ID.w,h:ID.h,open:ID.open,anim:ID.anim})
};

}catch(_e){try{window.__SX_FAIL.push('modules/Visual/DynamicIsland.js')}catch(_){};__SX_ERRS.push('SEG@modules/Visual/DynamicIsland.js: '+(_e&&_e.message));}

/* ===== modules/Visual/FxQuality.js ===== */
try{

/**
 * FxQuality —— 性能档位切换（UI 层生效，不依赖游戏层）
 *
 * 把之前写死的三项性能参数做成面板可选项：
 *   Quality        -> window.EROSCLIENT_FX        1 / 0.5 / 0 / Auto
 *   Idle Fps       -> window.EROSCLIENT_IDLE_FPS  面板关闭时 HUD 刷新上限
 *   Resolution     -> window.EROSCLIENT_DPR_SCALE 画布分辨率倍率
 *   Auto Downgrade -> window.EROSCLIENT_NO_AUTODPR 掉帧时是否自动压分辨率
 *
 * 选择结果存 localStorage['erosclient.fx.q']，刷新后自动回读。
 */
(() => {
  'use strict';
  if (typeof register !== 'function') return;

  // v3 键：出厂档位从「最低画质」改成「满特效」，必须换键重新判定。
  // 老键里的值就是旧出厂值（quality=2 / idleFps=30），无条件继承会让老用户升级后
  // 依然是低画质、看着像没修好，因此只继承「用户真正动过」的老存档。
  const STORE_KEY = 'erosclient.fx.q3';
  const MIGRATE = [
    { k: 'erosclient.fx.q2', d: { quality: 2, idleFps: 30, resolution: 0, autoDowngrade: 1 } },
    { k: 'erosclient.fx.q', d: { quality: 0, idleFps: 60, resolution: 0, autoDowngrade: 0 } }
  ];
  const FX_VALUES = [1, 0.5, 0, 1];
  const RES_VALUES = [1, 0.9, 0.75, 0.6];
  // 出厂必须是满特效：quality=2 映射到 FX_VALUES[2]=0，阴影/光晕/模糊整体退化成
  // 纯色圆角矩形，用户看到的就是「模块全糊了、没光效」。要省显卡让用户自己往下调。
  const DEFAULTS = { quality: 0, idleFps: 60, resolution: 0, autoDowngrade: 1 };

  const idx = (v, fallback) => {
    const n = Math.round(Number(v));
    return isFinite(n) ? Math.max(0, Math.min(3, n)) : fallback;
  };
  const fps = v => {
    const n = Math.round(Number(v));
    return isFinite(n) ? Math.max(10, Math.min(144, n)) : 30;
  };

  function loadStore() {
    try {
      let raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (!raw || typeof raw !== 'object') {
        // 逐级回落老键：内容与那一代的出厂值完全一致 = 用户没动过，丢弃走新出厂；
        // 有任意一项不同 = 用户自己调过，整体继承下来。
        raw = null;
        for (const m of MIGRATE) {
          let old = null;
          try { old = JSON.parse(localStorage.getItem(m.k) || 'null'); } catch (e) {}
          if (!old || typeof old !== 'object') continue;
          const touched =
            Math.round(Number(old.quality)) !== m.d.quality ||
            Math.round(Number(old.idleFps)) !== m.d.idleFps ||
            Math.round(Number(old.resolution)) !== m.d.resolution ||
            (old.autoDowngrade ? 1 : 0) !== m.d.autoDowngrade;
          if (touched) {
            raw = { quality: old.quality, idleFps: old.idleFps, resolution: old.resolution, autoDowngrade: old.autoDowngrade };
            break;
          }
        }
      }
      if (raw && typeof raw === 'object') {
        return {
          quality: idx(raw.quality, DEFAULTS.quality),
          idleFps: fps(raw.idleFps),
          resolution: idx(raw.resolution, DEFAULTS.resolution),
          autoDowngrade: raw.autoDowngrade ? 1 : 0
        };
      }
    } catch (e) {}
    return Object.assign({}, DEFAULTS);
  }

  function saveStore(o) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(o)); } catch (e) {}
  }

  let target = null;
  const applied = { quality: -1, idleFps: -1, resolution: -1, autoDowngrade: -1 };

  function readSetting(name) {
    if (!target) return undefined;
    const st = target.settings.find(s => s.n === name);
    return st ? st.v : undefined;
  }

  function push() {
    const mod = (typeof getMod === 'function' ? getMod('FxQuality') : null) || target;
    if (!mod) return;
    target = mod;

    const enabled = !!mod.on;
    // 读不到设置值时也按最低档走，绝不再回落到 Full
    const quality = enabled ? idx(readSetting('Quality'), DEFAULTS.quality) : DEFAULTS.quality;
    const idleFps = enabled ? fps(readSetting('Idle Fps')) : 30;
    const resolution = enabled ? idx(readSetting('Resolution'), 0) : 0;
    const autoDowngrade = enabled ? (readSetting('Auto Downgrade') ? 1 : 0) : 1;

    if (quality === applied.quality && idleFps === applied.idleFps &&
        resolution === applied.resolution && autoDowngrade === applied.autoDowngrade) {
      return;
    }

    const first = applied.quality === -1;
    const resolutionChanged = resolution !== applied.resolution;
    const autoChanged = autoDowngrade !== applied.autoDowngrade;
    const fxChanged = quality !== applied.quality;

    applied.quality = quality;
    applied.idleFps = idleFps;
    applied.resolution = resolution;
    applied.autoDowngrade = autoDowngrade;

    const auto = quality === 3;
    window.EROSCLIENT_FX = auto ? 1 : FX_VALUES[quality];
    window.EROSCLIENT_FX_AUTO = auto ? 1 : 0;
    window.EROSCLIENT_IDLE_FPS = idleFps;
    window.EROSCLIENT_DPR_SCALE = RES_VALUES[resolution];
    window.EROSCLIENT_NO_AUTODPR = autoDowngrade ? 0 : 1;

    if (autoChanged) {
      // 开关一改就立即回满档：以前只在打开时置 1，关掉不清，用户看到的现象就是
      // 「Auto Downgrade 关了画面还是糊的」。
      window.EROSCLIENT_DPR_LEVEL = 1;
      if (typeof resize === 'function') { try { resize(); } catch (e) {} }
    }

    if (!first && (resolutionChanged || (autoChanged && autoDowngrade))) {
      if (typeof resize === 'function') { try { resize(); } catch (e) {} }
    }
    if (fxChanged || resolutionChanged) {
      if (typeof fxFlushCaches === 'function') { try { fxFlushCaches(); } catch (e) {} }
    }

    if (enabled) saveStore({ quality, idleFps, resolution, autoDowngrade });
  }

  function restore(mod) {
    const st = loadStore();
    const put = (n, v) => {
      const s = mod.settings.find(x => x.n === n);
      if (s) s.v = v;
    };
    put('Quality', st.quality);
    put('Idle Fps', st.idleFps);
    put('Resolution', st.resolution);
    put('Auto Downgrade', st.autoDowngrade);
  }

  // 首帧之前就把档位写进全局：不等 250ms 轮询，面板/画布第一帧就是出厂档位
  (function seed() {
    const st = loadStore();
    const auto = st.quality === 3;
    window.EROSCLIENT_FX = auto ? 1 : (FX_VALUES[st.quality] === undefined ? 0 : FX_VALUES[st.quality]);
    window.EROSCLIENT_FX_AUTO = auto ? 1 : 0;
    window.EROSCLIENT_IDLE_FPS = st.idleFps;
    window.EROSCLIENT_DPR_SCALE = RES_VALUES[st.resolution];
    window.EROSCLIENT_NO_AUTODPR = st.autoDowngrade ? 0 : 1;
  })();

  register({
    name: 'FxQuality',
    desc: '性能档位：满特效 / 半档 / 低档 / 自动，运行中随时切。',
    cat: "Client",
    nm: { l: 'fxquality', ls: 'fxq', n: 'FxQuality', ns: 'FxQ' },
    disp: 'Quality',
    settings: [
      { t: 'e', n: 'Quality', k: 'quality', d: '阴影与发光强度。默认 Full（满特效）。Auto 按实测帧时间自动在满档与半档间切。', v: 0, vals: ['Full', 'Balanced', 'Low', 'Auto'] },
      { t: 's', n: 'Idle Fps', k: 'idleFps', d: '面板关闭时 HUD 的刷新上限。', v: 60, min: 10, max: 144, step: 5 },
      { t: 'e', n: 'Resolution', k: 'resolution', d: '画布分辨率倍率，越低越省显卡。', v: 0, vals: ['Native', '90%', '75%', '60%'] },
      { t: 'b', n: 'Auto Downgrade', k: 'autoDowngrade', d: '持续掉帧时自动把分辨率压到 75%。', v: 1 }
    ],
    defaultOn: true,
    onInit(mod) {
      restore(mod);
      target = mod;
      push();
    },
    onEnable() { push(); }
  });

  document.addEventListener('erosclient:module-toggle', e => {
    if (e && e.detail && e.detail.name === 'FxQuality') push();
  });
  setInterval(push, 250);
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Visual/FxQuality.js')}catch(_){};__SX_ERRS.push('SEG@modules/Visual/FxQuality.js: '+(_e&&_e.message));}

/* ===== modules/Visual/HudEditor.js ===== */
try{

(() => {
  'use strict';

  const ELEMENTS = ['Watermark', 'Keystrokes'];

  // 上游 LoHJG/solstice-goldenhour: PotatoEpic 站点额外提供 TargetHUD 拖动项
  try {
    const game = document.documentElement?.getAttribute('data-erosclient-game') ||
      (location.pathname.includes('/potatoepic/') ? 'potatoepic' : '');

    if (game === 'potatoepic') {
      ELEMENTS.push('TargetHUD');
    }
  } catch (_) {}
  let snap = 0;
  let drag = null;
  let wasDragging = false;

  function setEditorState(active) {
    if (S.hudEditor === active) {
      return;
    }

    S.hudEditor = active;

    if (active) {
      S.open = false;
      S.down = [false, false, false];
      S.clicked = [false, false, false];
    } else {
      drag = null;
      wasDragging = false;
    }

    document.dispatchEvent(new Event('erosclient:hud-editor'));
  }

  function ensureElements() {
    if (!HUD_ELEMENTS.Watermark) {
      hudElement('Watermark', 20, 20, 200, 45);
    }

    if (!HUD_ELEMENTS.Keystrokes) {
      hudElement('Keystrokes', 100, 100, 140, 140);
    }

    if (ELEMENTS.includes('TargetHUD') && !HUD_ELEMENTS.TargetHUD) {
      hudElement('TargetHUD', 380, 463, 240, 74);
    }
  }

  function drawBox(name, element, active) {
    const color = active ? themed(0) : [255, 255, 255];
    const alpha = active ? 0.9 : 0.55;

    ctx.strokeStyle = rgb(color, alpha);
    ctx.lineWidth = 1;
    ctx.strokeRect(element.x, element.y, element.w, element.h);

    setFont(14, false);
    ctx.fillStyle = rgb(color, alpha);
    ctx.fillText(name, element.x + 4, element.y + 4);
  }

  function draw(dt) {
    const module = getMod('HudEditor');
    const active = Boolean(module?.on);

    if (active !== S.hudEditor) {
      setEditorState(active);
    }

    if (!active) {
      return;
    }

    ensureElements();

    ctx.save();
    ctx.scale(K, K);
    const AW = W / K;
    const AH = H / K;
    const mx = S.mx / K;
    const my = S.my / K;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fillRect(0, 0, AW, AH);

    if (snap > 0) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();

      for (let x = 0; x <= AW; x += snap) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, AH);
      }

      for (let y = 0; y <= AH; y += snap) {
        ctx.moveTo(0, y);
        ctx.lineTo(AW, y);
      }

      ctx.stroke();
    }

    if (S.clicked[0] && !drag) {
      for (const name of ELEMENTS) {
        const element = HUD_ELEMENTS[name];

        if (
          element &&
          mx >= element.x &&
          mx <= element.x + element.w &&
          my >= element.y &&
          my <= element.y + element.h
        ) {
          drag = {
            name,
            dx: mx - element.x,
            dy: my - element.y
          };
          wasDragging = true;
          break;
        }
      }
    }

    if (drag && S.down[0]) {
      const element = HUD_ELEMENTS[drag.name];

      if (element) {
        let x = mx - drag.dx;
        let y = my - drag.dy;

        if (snap > 0) {
          x = Math.round(x / snap) * snap;
          y = Math.round(y / snap) * snap;
        }

        element.x = clamp(x, 0, Math.max(0, AW - element.w));
        element.y = clamp(y, 0, Math.max(0, AH - element.h));
        HUD_LAYOUT[drag.name] = { x: element.x, y: element.y };
      }
    } else if (drag && !S.down[0]) {
      drag = null;
    }

    if (!S.down[0] && wasDragging) {
      hudSave();
      wasDragging = false;
    }

    for (const name of ELEMENTS) {
      const element = HUD_ELEMENTS[name];

      if (element) {
        drawBox(name, element, drag?.name === name);
      }
    }

    setFont(18, true);
    ctx.textAlign = 'center';
    ctx.fillStyle = rgb([255, 255, 255], 0.9);
    ctx.fillText('HUD EDITOR', AW / 2, 24);

    setFont(13, false);
    ctx.fillStyle = rgb([255, 255, 255], 0.6);
    ctx.fillText(`Snap: ${snap}px  •  Drag elements  •  TAB snap  •  ESC exit`, AW / 2, 44);
    ctx.restore();
  }

  window.addEventListener('keydown', (event) => {
    if (!getMod('HudEditor')?.on) {
      return;
    }

    if (event.key === 'Tab') {
      event.preventDefault();
      event.stopImmediatePropagation();

      if (event.shiftKey) {
        snap = snap <= 0 ? 100 : snap - 5;
      } else {
        snap += 5;

        if (snap > 100) {
          snap = 0;
        }
      }

      return;
    }

    if (event.key === 'Tab' || event.code === 'Tab') {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      setModuleOn(getMod('HudEditor'), false);
    }
  }, true);

  register({
    name: 'HudEditor',
    desc: 'Shows the hud editor on screen',
    cat: "Client",
    nm: { l: 'hudeditor', ls: 'hud editor', n: 'HudEditor', ns: 'Hud Editor' },
    disp: '',
    settings: [],
    renderOrder: 20,
    onRender: draw,
    onEnable() {}
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Visual/HudEditor.js')}catch(_){};__SX_ERRS.push('SEG@modules/Visual/HudEditor.js: '+(_e&&_e.message));}

/* ===== modules/Visual/Arraylist.js ===== */
try{
/* ===================== ArrayList（1.9.17 重写）=====================
 * 旧实现为什么一条都不显示：
 *   const list = MODS.filter(m=>modVisible(m)&&(!bound||m.key!==0))
 *                    .sort(按宽度降序).slice(0, maxRows);   ← 先截断
 *   for (const p of prepared) { if (m.animList<0.01) continue; }  ← 再按启用状态丢弃
 *   宽度最大的 8 条几乎全是未启用的长名模块（ThirdPersonView / FovCircle / BlockHighlight…），
 *   它们的 animList 恒为 0，被逐条 continue；真正启用的模块排在 8 名之外根本没进 prepare。
 *   结果：ArrayList 开着、Visible 全 1、画面上却什么都没有。
 * 现在：启用 → 可见 → 量宽 → 排序 → 截断，顺序反过来了；
 *   行距改成固定步进，动画只作用在透明度与入场位移上，淡出时不会顶行、也不会丢行；
 *   手机竖屏自动截断超长名字；Scale 默认 0.5。
 * ================================================================ */
/* 通用尺寸：所有视觉模块的 Scale 都走这里取，缺省 1。
 * 0.4~3 的区间是对着手机小屏与 4K 两端试出来的：再小看不清、再大直接糊出屏幕。 */
function visScaleOf(name, fallback){
  const c=typeof getMod==='function'?getMod(name):null;
  if(!c||!c.settings) return fallback===undefined?1:fallback;
  let s=null;
  for(let i=0;i<c.settings.length;i++){ const x=c.settings[i]; if(x&&/^(Scale|Size)$/i.test(String(x.n))){ s=x; break; } }
  const v=Number(s?s.v:(fallback===undefined?1:fallback));
  return clamp(Number.isFinite(v)&&v>0?v:(fallback===undefined?1:fallback),0.4,3);
}

window.visScaleOf = visScaleOf;
function alCfg(){ return getMod('Arraylist'); }
/* 存档里 Visible 可能是 true / 1 / 2（老版本、导入配置、手动改 JSON 都有），
 * 严格 ===1 会把这些模块全部判成「隐藏」，ArrayList 开着却一条都不画。 */
function modVisible(m){ return !!(m && m.settings && m.settings[0] && m.settings[0].v); }
function alSet(n,cfg){
  const c=cfg||alCfg();
  if(!c||!c.settings) return null;
  for(let i=0;i<c.settings.length;i++){ if(c.settings[i].n===n) return c.settings[i]; }
  return null;
}
function modDisplayText(m){
  if(!m.disp) return '';
  const s=m.settings.find(x=>x.n===m.disp);
  let v='';
  if(s&&s.t==='e') v=(s.vals&&s.vals[s.v])||'';
  if(namingStyle()<=1) v=v.toLowerCase();
  return v;
}
/* ── ArrayList 字内渐变流动（Gradient Text）──────────────────────────────
 * 现代客户端的招牌效果：每个字符按主题色逐字上色，配合 themed() 内置的时间
 * 偏移形成"颜色沿文字流动"。实现要点：
 *  - 只上色不改字体/字号/量宽，命中 rect 仍用整串 tw()，绝不破坏点击与排版；
 *  - 关闭时 (grad=false) 完全回退到单行 fillText，零视觉/性能回归；
 *  - 逐字符 x 用 tw() 累加，与量宽同源，字符不会挤位或错位；
 *  - 全部颜色经 rgb()/themed() 的既有兜底，非有限值不会吐出 NaN 颜色。
 * ─────────────────────────────────────────────────────────────────────── */
/* 逐字 advance 缓存：渐变每帧对整串逐字填充，旧实现每个字符调用两次 tw(prefix)
 * （构造前缀字符串 + 拼 Map key + 查表），20 字模块名 = 40 次查表/帧；更糟的是
 * 每帧新前缀 key 会把 core 的 measureCache 撑到 4000 上限触发 clear，下一帧全部
 * 重新 measureText —— 这是 ArrayList 成为最耗时模块的主因。
 * 现在按 text|fs|字体 缓存整串的逐字 advance 数组，首次按「前缀差」生成（与整串
 * tw() 同源、kern 字体下不错位），命中后整串零 measure、零字符串分配。
 * 模块名固定、字号/字体变化时 key 自然变化，不会读到陈旧宽度。 */
const alAdvCache=new Map();
function alAdvances(text,fs){
  const key=fs+'|'+sxFontName()+'|'+text;
  let a=alAdvCache.get(key);
  if(a) return a;
  a=new Float64Array(text.length);
  let prev=0;
  for(let i=0;i<text.length;i++){
    const w=tw(text.slice(0,i+1),fs,true);
    a[i]=w-prev;  // 前缀差 = 该字符在此处的真实 advance（含 kern）
    prev=w;
  }
  if(alAdvCache.size>600) alAdvCache.clear();
  alAdvCache.set(key,a);
  return a;
}
function alGradientText(text,x,y,fs,alpha,seed,spread){
  if(!text) return;
  let cursor=Number.isFinite(x)?x:0;
  const a=clampN(alpha,0,1,1);
  const sd=Number.isFinite(seed)?seed:0;
  const sp=clamp(Number.isFinite(spread)&&spread>0?spread:3,0.5,24);
  const yv=Number.isFinite(y)?y:0;
  const adv=alAdvances(text,fs);
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    let c=themed(sd+i*sp);
    /* themed() 理论上总返回有限三元组，但主题色配置被改脏时兜底成浅灰，
     * 绝不让 NaN 流进 rgba()（NaN 颜色会让整帧绘制静默失败）。 */
    if(!c||!Number.isFinite(c[0])||!Number.isFinite(c[1])||!Number.isFinite(c[2])) c=[220,220,220];
    ctx.fillStyle=rgb(c,a);
    ctx.fillText(ch,cursor,yv);
    /* 光标用缓存好的逐字 advance 推进，等价于原前缀差，与整串 tw() 同源。 */
    cursor+=adv[i];
  }
}
/* 中文/日文/韩文字形在 canvas 里视觉高度普遍低于拉丁大写字母：
 * 同一 px 下 Product Sans 的 "A" 接近满 em，而汉字的字面框在 iPadOS/Android
 * 回退黑体上只剩 ~0.78em，于是「模块列表 / 水印」看起来比英文小一号。
 * 这里按行内容给 CJK 行统一乘 1.18 补偿，量宽/绘制/命中共用同一个 lineFs，
 * 既不会再出现中文偏小，也不会让命中框与文字脱节。 */
const AL_CJK=/[\u2E80-\u9FFF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7AF]/;
function alLineFs(baseFs,text){
  const f=Number(baseFs);
  if(!Number.isFinite(f)||f<=0) return 16;
  return AL_CJK.test(String(text||'')) ? Math.round(f*1.18*100)/100 : f;
}
/* 单向截断：超宽就往回砍字符，末尾补省略号，保证手机窄屏也读得到名字 */
function alFit(text,maxW,fs){
  if(!text) return '';
  if(tw(text,fs,true)<=maxW) return text;
  let s=text;
  while(s.length>1&&tw(s+'\u2026',fs,true)>maxW) s=s.slice(0,-1);
  return s+'\u2026';
}

/* Scale 历史默认值判定：0.5 / 0.8 / 0.85 都是过去几版的默认值。
 * 只用于「一次性存档迁移」（把旧存档里的历史默认改写成新默认 1.0），
 * 绝不参与逐帧绘制：0.5/0.8/0.85 在当前 GUI 的 0.2~2.0 定义域里是合法刻度，
 * 逐帧把它们强行归一会让滑块数值与实际字号脱节（用户一拖到这些刻度就"弹回"）。 */
function alIsLegacyScale(v){
  const n=Number(v);
  return !Number.isFinite(n)||n<=0
    ||Math.abs(n-0.5)<1e-6||Math.abs(n-0.8)<1e-6||Math.abs(n-0.85)<1e-6;
}
/* ── ArrayList 字号持久化：彻底断开"回弹"闭环 ────────────────────────────
 * 旧实现两个失效点：
 *   1) alMigrateScale 只改内存 setting.v 并打 v4 标记，不写回 localStorage['erosclient.configs']；
 *      下次刷新 ui/main.js 的 loadConfig(defaultConfig) 又把 0.5/0.85 灌回内存 → 字号回弹。
 *   2) 逐帧 alIsLegacyScale 侦测把用户合法拖到的 0.5/0.8/0.85 强制拉回 1.0 → 滑块弹回。
 * 现在：v5 一次性把 configs 里所有历史默认 Scale 改成 1.0 并落盘；
 *       用户自选字号独立写入 erosclient.al.scale，每次启动优先于任何存档默认值恢复。 */
const AL_SCALE_KEY='erosclient.al.scale';
let _alScaleMig=null, _alScaleStored=null;
function alValidScale(v){
  const n=Number(v);
  return Number.isFinite(n)&&n>=0.2&&n<=2?n:null;
}
function alPersistScale(v){
  const n=alValidScale(v);
  if(n===null||_alScaleStored===n) return;
  _alScaleStored=n;
  try{ localStorage.setItem(AL_SCALE_KEY,String(n)); }catch(_){}
}
function alMigrateScale(){
  if(_alScaleMig!==null) return;
  _alScaleMig=true;
  try{
    let done=false;
    try{ done=localStorage.getItem('erosclient.al.v6')==='1'; }catch(_){}
    if(!done){
      const s=alSet('Scale');
      if(s&&alIsLegacyScale(s.v)) s.v=1.0;
      /* 把默认配置与各存档中的历史默认 Scale 一次性改掉并落盘，刷新不再灌回旧值 */
      try{
        const raw=localStorage.getItem('erosclient.configs');
        if(raw){
          const cfgs=JSON.parse(raw);
          let dirty=false;
          if(cfgs&&typeof cfgs==='object'){
            for(const key of Object.keys(cfgs)){
              const c=cfgs[key];
              if(!c||!Array.isArray(c.modules)) continue;
              for(const m of c.modules){
                if(!m||String(m.name).toLowerCase()!=='arraylist'||!Array.isArray(m.settings)) continue;
                for(const st of m.settings){
                  if(st&&st.name==='Scale'&&alIsLegacyScale(st.value)){ st.value=1.0; dirty=true; }
                }
              }
            }
          }
          if(dirty) localStorage.setItem('erosclient.configs',JSON.stringify(cfgs));
        }
      }catch(_){}
      /* v6：清理 v5 之前落在独立字号键里的历史默认值 0.5/0.8/0.85，
       * 否则用户即使升到新版，独立键仍把屏幕字号压到 20px 下限，中文依旧偏小。
       * 非历史默认（用户特意拖到 0.35 / 1.4 等）一律原样保留。 */
      let savedScale=null;
      try{ savedScale=localStorage.getItem(AL_SCALE_KEY); }catch(_){}
      if(savedScale!==null&&alIsLegacyScale(savedScale)){
        try{ localStorage.setItem(AL_SCALE_KEY,'1.0'); }catch(_){}
        savedScale='1.0';
      }
      try{ localStorage.setItem('erosclient.al.v6','1'); }catch(_){}
    }
    /* 用户最后一次自选字号优先于任何默认配置，跨刷新稳定恢复 */
    let saved=null;
    try{ saved=alValidScale(localStorage.getItem(AL_SCALE_KEY)); }catch(_){}
    const s=alSet('Scale');
    if(saved!==null&&s){ s.v=saved; _alScaleStored=saved; }
  }catch(_){}
}

function drawArrayList(dt){
  const cfg=alCfg();
  if(!cfg) return;
  /* 大厅同样显示：Only In Game 默认关，用户可在设置里开回仅对局显示 */
  if(typeof window.__erosHudInGame==='function'&&!window.__erosHudInGame('Arraylist',false)) return;
  for(const m of MODS) m.animList=clamp(animate(m.on?1:0,m.animList,dt*12),0,1);
  if(!cfg.on) return;
  alMigrateScale();

  const dispS=alSet('Display',cfg), visS=alSet('Visibility',cfg), rmS=alSet('Render Mode',cfg),
        glS=alSet('Glow',cfg), gstS=alSet('Glow Strength',cfg),
        scS=alSet('Scale',cfg), opS=alSet('Opacity',cfg),
        oxS=alSet('Offset X',cfg), oyS=alSet('Offset Y',cfg), mrS=alSet('Max Rows',cfg),
        sortS=alSet('Sort By',cfg), cntS=alSet('Show Count',cfg), alignS=alSet('Align',cfg),
        gradS=alSet('Gradient Text',cfg), gradSpreadS=alSet('Gradient Spread',cfg);
  const enumVal=(s,fb)=>s&&s.vals?(s.vals[s.v]||fb):fb;
  const mode=enumVal(dispS,'Split');
  const bound=enumVal(visS,'All')==='Bound';
  const renderMode=rmS?!!rmS.v:true;
  const glow=glS?!!glS.v:true;
  const glowStrength=Number(gstS?gstS.v:1)*100;
  /* Scale 读值兜底：NaN / <=0 / 非有限回默认 1.0，不做历史值逐帧改写。
   * 历史默认已由 alMigrateScale 一次性写回存档；用户拖到的任意合法刻度
   * （含 0.5/0.8/0.85）都原样生效并即时落盘，滑块数值与屏幕字号始终一致，
   * 刷新后由 erosclient.al.scale 恢复，不再出现「调完又弹回去」。 */
  const _scRaw=Number(scS?scS.v:1.0);
  let scale=clamp(Number.isFinite(_scRaw)&&_scRaw>0?_scRaw:1.0,0.2,2);
  if(scS&&(!Number.isFinite(_scRaw)||_scRaw<=0)) scS.v=1.0;
  alPersistScale(scale);
  /* 0% 不透明度会让整列消失，看着跟"模块显示不了"一模一样；保底留 5% */
  const alpha=clampN(opS?Number(opS.v):1,0.05,1,1);
  const ox=Number(oxS?oxS.v:0)||0, oy=Number(oyS?oyS.v:0)||0;
  /* 0 = 不限行。默认 64，避免"开了 20 个模块只显示 12 个"的旧症状。 */
  const _mr=Number(mrS?mrS.v:64);
  const maxRows=(Number.isFinite(_mr)&&_mr===0)?Infinity:Math.max(1,Math.round(Number.isFinite(_mr)&&_mr>0?_mr:64));
  const sortMode=enumVal(sortS,'Length');
  const showCount=cntS?!!cntS.v:false;
  const align=enumVal(alignS,'Right');
  /* 字内渐变：默认开；spread 兜底 3，非有限/≤0 回退 3。关闭时走单行 fillText。 */
  const grad=gradS?!!gradS.v:true;
  const gradSpread=clampN(gradSpreadS?Number(gradSpreadS.v):3,0.5,24,3);
  const MOBILE=!!window.EROSCLIENT_MOBILE;
  /* 字号按屏幕 CSS 像素给定，再除以 K 换算回逻辑坐标：
   * 绘制在 ctx.scale(K,K) 里进行，屏幕实际字号 = FS × K ≈ SCREEN_FS。
   * 旧代码 FS=max(13,25*scale) 是逻辑值，K≈0.64 时屏幕只剩 ~13px（用户实测 15px）；
   * v1.0.4 抬到 25px/20px 后中文在 iPad 回退黑体上仍偏小，实测反馈依旧。
   * 现在屏幕目标字号 SCREEN_FS=clamp(30*scale,24,56)：
   *   scale 默认 1.0 → 屏幕 30px（中文行再乘 1.18 → ~35px）；
   *   下限 24px，最大 56px。CJK 行用 alLineFs() 单独补偿并共用同一量宽/命中 fs。 */
  const KSAFE=(Number.isFinite(K)&&K>0.05)?K:1;
  const SCREEN_FS=clamp(30*scale,24,56);
  const FS=SCREEN_FS/KSAFE;
  const LH=MOBILE?Math.max(FS+2,Math.round(FS*1.12)):Math.max(FS+1,Math.round(FS*1.06));

  ctx.save(); ctx.scale(K,K); ctx.translate(ox,oy); ctx.globalAlpha=alpha;
  const AW=W/K, gmx=S.mx/K, gmy=S.my/K;

  /* ① 唯一筛选条件：模块 on。用户明确要求「只要打开了就显示」。
   * 删掉了三处造成漏显的旧过滤：
   *   - animList<=0.004：刚开启的模块要等好几帧淡入才进列表，看着像"开了没反应"；
   *   - modVisible(m)：老存档 Visible=0/false 就把模块藏掉，与"开即显示"冲突；
   *   - bound && key===0：没绑键的模块被 Visibility=Bound 排除。
   * Bound 现在只影响排序优先级（已绑定置顶），不再删行。 */
  const live=[], boundLive=[];
  const now=Date.now();
  for(let i=0;i<MODS.length;i++){
    const m=MODS[i];
    if(m.on&&!m.__alWasOn) m.__alOnAt=now;
    m.__alWasOn=m.on;
    if(!m.on) continue;
    live.push(m);
    if(m.key!==0) boundLive.push(m);
  }

  /* ② 量宽 + 截断 */
  const rightPad=(mode==='Bar'||mode==='Split')?7:0;
  const maxTextW=Math.max(24,AW-10-rightPad-6);
  const prepared=live.map(m=>{
    const raw=modName(m)||m.name||'';
    const dTxt=renderMode?modDisplayText(m):'';
    let name=raw, suff=dTxt?(' '+dTxt):'';
    const lineFs=alLineFs(FS,raw+suff);
    let nameW=tw(name,lineFs,true);
    let suffW=suff?tw(suff,lineFs,true):0;
    let w=nameW+suffW;
    if(w>maxTextW){
      if(suff&&nameW<maxTextW){
        let s=suff;
        while(s.length>2&&tw(name+s,lineFs,true)>maxTextW) s=s.slice(0,-1);
        suff=s+'\u2026';
        suffW=tw(suff,lineFs,true);
        w=nameW+suffW;
      }else{
        name=alFit(name,maxTextW,lineFs); suff='';
        nameW=tw(name,lineFs,true); suffW=0; w=nameW;
      }
    }
    /* 量宽结果缓存到 prepared，排位阶段直接复用；排序按名字长度也预存 nl，
     * 避免比较器里对每个比较都重算 String(...).length。 */
    return {m:m,name:name,suff:suff,w:w,nameW:nameW,suffW:suffW,nl:raw.length,lineFs:lineFs};
  });

  /* ③ 先排序再截断。5 种排列方式：
   *   Length（默认）= 模块名称字符数降序，即用户要的「按名称长度排列」；
   *   Width = 像素宽度降序；Name = 字母序；Recent = 最近启用优先；
   *   Category = 按分类分组、组内按名称长度。
   * Bound 模式下已绑键模块置顶，只影响顺序，不再删行。 */
  prepared.sort((a,b)=>{
    if(bound&&((a.m.key!==0)?1:0)!==((b.m.key!==0)?1:0)) return (b.m.key!==0)?1:-1;
    if(sortMode==='Name') return String(a.name).localeCompare(String(b.name));
    if(sortMode==='Recent') return ((b.m.__alOnAt||0)-(a.m.__alOnAt||0))||(b.nl-a.nl);
    if(sortMode==='Category') return String(a.m.cat||'').localeCompare(String(b.m.cat||''))||(b.nl-a.nl);
    if(sortMode==='Width') return b.w-a.w;
    return b.nl-a.nl||(b.w-a.w);
  });
  if(prepared.length>maxRows) prepared.length=maxRows;

  /* ④ 排位：固定行距，动画只影响透明度与横向入场 */
  const topPad=MOBILE?(Number(window.EROSCLIENT_SAFE_TOP)||0):0;
  let y=topPad+5;
  const rows=[];
  for(let i=0;i<prepared.length;i++){
    const p=prepared[i];
    const a=clamp(p.m.animList,0,1);
    if(a<=0.004) continue;
    const color=themed(y*2);
    /* 宽度在 prepared 阶段已量过，直接复用，排位阶段零 measureText */
    const nameW=p.nameW, suffW=p.suffW, lineFs=p.lineFs;
    const lh=MOBILE?Math.max(lineFs+2,Math.round(lineFs*1.12)):Math.max(lineFs+1,Math.round(lineFs*1.06));
    /* 左对齐时从左缘滑入，右对齐时从右缘滑入；两种都用同一个 a */
    const tx=align==='Left'
      ? lerp(-nameW-suffW-14,10,a)
      : lerp(AW+14,AW-10-rightPad-nameW-suffW,a);
    rows.push({
      m:p.m, name:p.name, suff:p.suff, color:color,
      tx:tx, nameW:nameW, suffW:suffW, y:y, anim:a, lh:lh, lineFs:lineFs,
      rect:{x:tx-3, y:y, w:tx+nameW+suffW+4, h:y+lh-1}
    });
    y+=lh;
  }

  /* ⑤ 画：两个模糊半径与行无关，提到循环外只算一次 */
  const shadowBlurBase=fxBlur(10);
  const glowBlur=Math.min(18,glowStrength*0.16);
  for(let i=0;i<rows.length;i++){
    const r=rows[i], rect=r.rect;
    if(mode==='Outline') fillRR(rect.x,rect.y,rect.w-rect.x,rect.h-rect.y,0,[0,0,0],0.4*r.anim,0);

    ctx.save();
    ctx.shadowColor='rgba(0,0,0,'+(0.55*r.anim)+')';
    ctx.shadowBlur=shadowBlurBase;
    if(glow&&mode!=='Bar'&&mode!=='Split'){
      ctx.shadowColor=rgb(r.color,0.5*r.anim);
      ctx.shadowBlur=glowBlur;
    }
    setFont(r.lineFs,true);
    if(grad && r.name){
      /* 字内彩虹流动：seed 用行序号 i*3.7，逐字按 gradSpread 递增相位。
       * 量宽/命中 rect 仍用整串 tw()（见 ④），这里只是分字符上色，不位移。 */
      alGradientText(r.name,r.tx,r.y,r.lineFs,r.anim,i*3.7,gradSpread);
    }else{
      ctx.fillStyle=rgb(r.color,r.anim);
      ctx.fillText(r.name,r.tx,r.y);
    }
    if(r.suff){
      ctx.fillStyle=rgb([229,229,229],r.anim);
      ctx.fillText(r.suff,r.tx+r.nameW,r.y);
    }
    ctx.restore();

    if(mode==='Split'){
      const lx=rect.w+2, ly=r.y+4, lh=Math.max(3,r.lh-8);
      fillRR(lx,ly,4,lh,3,r.color,r.anim,0);
      if(glow){
        ctx.save();
        ctx.shadowColor=rgb(r.color,0.7*r.anim);
        ctx.shadowBlur=glowBlur;
        fillRR(lx,ly,4,lh,3,r.color,r.anim,0);
        ctx.restore();
      }
    }else if(mode==='Bar'){
      ctx.save();
      ctx.fillStyle=rgb(r.color,r.anim);
      ctx.fillRect(rect.w-2,r.y,4,r.lh-2);
      ctx.restore();
    }

    if(gmx>=rect.x&&gmx<=rect.w&&gmy>=r.y&&gmy<r.y+r.lh){
      fillRR(rect.x,rect.y,rect.w-rect.x,r.lh-1,0,[255,255,255],0.1,0);
      if(S.clicked[0]&&!S.picker&&!r.m.__clicked){
        setModuleOn(r.m,!r.m.on);
        r.m.__clicked=true;
      }
    }
  }

  /* Outline 描边同坐标系，ctx.restore 统一放在末尾 */
  if(mode==='Outline'&&rows.length){
    ctx.lineWidth=2;
    for(let i=0;i<rows.length;i++){
      const r=rows[i], R=r.rect.w+2, L=r.rect.x, T2=r.y, B=r.y+LH-2;
      ctx.strokeStyle=rgb(r.color,r.anim);
      ctx.beginPath();
      ctx.moveTo(R,T2); ctx.lineTo(R,B);
      const nx=rows[i+1];
      if(!nx||nx.rect.x>=L){ ctx.moveTo(L,T2); ctx.lineTo(L,B); }
      if(i===0){ ctx.moveTo(L,T2); ctx.lineTo(R,T2); }
      if(!nx){ ctx.moveTo(L,B); ctx.lineTo(R,B); }
      else if(nx.rect.x-L>2){ ctx.moveTo(L,B); ctx.lineTo(nx.rect.x-1,B); }
      ctx.stroke();
    }
  }
  if(showCount&&rows.length){
    const fs=Math.max(9,FS*0.58);
    const label=live.length+' / '+MODS.length+' active';
    const lx=align==='Left'?10:AW-10-tw(label,fs,false);
    text(lx,y+2,label,[168,166,186],0.68*alpha,false,false,fs);
  }
  ctx.restore();
  /* 对外快照：面板外/验证脚本也能确认"到底筛出了哪些模块"，不用靠肉眼看 */
  window.__erosALRows=rows.slice();
  window.__erosALLive=live.slice();
}

register({
  name:"Arraylist",
  desc:"Displays a list of modules",
  cat: "Client",
  nm:{l:"arraylist",ls:"array list",n:"Arraylist",ns:"Array List"},
  disp:"Display",
  settings:[
    {t:"n",n:"Blur Strength",d:"The strength of the blur.",v:0.0,min:0.0,max:10.0,step:0.1},
    {t:"e",n:"Display",d:"Outline style",v:2,vals:["Outline","Bar","Split","None"]},
    {t:"e",n:"Visibility",d:"Bound 仅把已绑键模块置顶；不再隐藏任何开启的模块",v:0,vals:["All","Bound"]},
    {t:"b",n:"Render Mode",d:"Renders the module mode next to the module name",v:1},
    {t:"b",n:"Glow",d:"Enables glow",v:1},
    {t:"n",n:"Glow Strength",d:"The strength of the glow",v:1.0,min:0.5,max:1.0,step:0.1},
    {t:"n",n:"Scale",d:"列表字号（屏幕像素，1.0 = 30px，下限 24px；中文行额外 ×1.18 补偿字形）",v:1.0,min:0.2,max:2.0,step:0.05},
    {t:"b",n:"Gradient Text",d:"逐字彩虹流动（字内渐变，随主题色流动）",v:1},
    {t:"n",n:"Gradient Spread",d:"相邻字符的色相差（越大过渡越快）",v:3.0,min:0.5,max:24.0,step:0.5},
    {t:"n",n:"Opacity",d:"List opacity",v:1.0,min:0.0,max:1.0,step:0.05},
    {t:"n",n:"Offset X",d:"Shift left (-) / right (+)",v:0,min:-200,max:200,step:1},
    {t:"n",n:"Offset Y",d:"Shift up (-) / down (+)",v:0,min:-300,max:300,step:1},
    {t:"n",n:"Max Rows",d:"最多显示行数（0 = 不限）",v:64,min:0,max:200,step:1},
    {t:"e",n:"Sort By",d:"Length 按名称长度 / Width 按像素宽 / Name 按字母 / Recent 最近启用 / Category 按分类",v:0,vals:["Length","Width","Name","Recent","Category"]},
    {t:"e",n:"Align",d:"列表贴左还是贴右",v:0,vals:["Right","Left"]},
    {t:"b",n:"Show Count",d:"列表底部显示 启用数/模块总数",v:0}
  ],
  renderOrder:1,
  onRender:drawArrayList,
  defaultOn:true,
  onEnable(){}
});
window.__erosArrayList={
  rows:()=> (window.__erosALRows||[]).map(r=>({name:r.name,mode:r.suff,anim:r.anim})),
  live:()=> (window.__erosALLive||[]).map(m=>m.name)
};
}catch(_e){try{window.__SX_FAIL.push('modules/Visual/Arraylist.js')}catch(_){};__SX_ERRS.push('SEG@modules/Visual/Arraylist.js: '+(_e&&_e.message));}

/* ===== modules/Visual/Hud.js ===== */
try{

/*
 * HUD 模态组（Visual）
 *
 * 20 个纯信息类模块，全部画在 core.js 的 canvas 上，数据来自 js/status-bus.js。
 * 每个模块两个通用设置：X / Y 偏移，位置自己调。
 *
 * 依赖的全局原语（core.js 提供）：ctx / W / H / text / tw / fillRR / rgb / clamp
 */
(() => {
  'use strict';

  const K = window.ErosClientKit;

  if (!K) {
    return;
  }

  function st() {
    return window.ErosClientStatus || { fps: 0, pos: [0, 0, 0], vel: [0, 0, 0], targets: [], players: 0 };
  }
  function freshSt() {
    if (typeof window.__erosStatusFresh !== 'function' || !window.__erosStatusFresh()) return null;
    return st();
  }

  function sv(mod, key, fallback) {
    const hit = (mod.settings || []).find((s) => (s.k || s.n) === key);
    return hit ? hit.v : fallback;
  }

  function at(mod, dx, dy) {
    return [sv(mod, 'x', dx), sv(mod, 'y', dy)];
  }

  function label(x, y, tag, value, color, mod) {
    const c = color || [60, 255, 110];
    const a = Number(sv(mod, 'alpha', 100)) / 100;
    const pre = tag ? tag + ' ' : '';

    text(x, y, pre, [200, 200, 205], a, true, true, 13);
    text(x + (pre ? tw(pre, 13, true) : 0), y, String(value), c, a, true, true, 13);
  }

  function bar(x, y, w, h, ratio, color, alpha) {
    fillRR(x, y, w, h, 0, [20, 20, 22], 0.7, 0);
    fillRR(x, y, w * clamp(ratio, 0, 1), h, 0, color, alpha === undefined ? 0.9 : alpha, 0);
  }

  const POS = [
    { t: 's', n: 'X', k: 'x', v: 10, min: 0, max: 1600, step: 2 },
    { t: 's', n: 'Y', k: 'y', v: 200, min: 0, max: 900, step: 2 },
    { t: 's', n: 'Alpha', k: 'alpha', v: 100, min: 20, max: 100, step: 5 }
  ];

  function withPos(extra, dy) {
    return [
      { t: 's', n: 'X', k: 'x', v: 10, min: 0, max: 1600, step: 2 },
      { t: 's', n: 'Y', k: 'y', v: dy || 200, min: 0, max: 900, step: 2 },
      { t: 's', n: 'Alpha', k: 'alpha', v: 100, min: 20, max: 100, step: 5 }
    ].concat(extra || []);
  }

  K.define({
    channel: 'erosclient-visual',
    category: 'Visual',
    modules: [
      {
        id: 'fpshud', name: 'FPS', desc: 'Frame rate readout',
        settings: withPos([{ t: 'e', n: 'Style', k: 'style', v: 0, vals: ['Text', 'Bar'] }], 200),
        render({ mod }) {
          const s = freshSt();
          if (!s) return;
          const p = at(mod, 10, 200);

          if (Number(sv(mod, 'style', 0)) === 1) {
            bar(p[0], p[1], 80, 4, Math.min(1, s.fps / 240), s.fps >= 60 ? [60, 255, 110] : [255, 200, 60]);
            label(p[0], p[1] - 14, 'FPS', s.fps, s.fps >= 60 ? [60, 255, 110] : [255, 200, 60], mod);
            return;
          }

          label(p[0], p[1], 'FPS', s.fps, s.fps >= 60 ? [60, 255, 110] : [255, 200, 60], mod);
        }
      },
      {
        id: 'coords', name: 'Coordinates', desc: 'Position readout',
        settings: withPos([{ t: 'b', n: 'Show Facing', k: 'facing', v: 1 }], 220),
        render({ mod }) {
          const s = freshSt();
          if (!s) return;
          const p = at(mod, 10, 220);
          const pos = s.pos || [0, 0, 0];

          label(p[0], p[1], 'XYZ', `${pos[0].toFixed(1)} ${pos[1].toFixed(1)} ${pos[2].toFixed(1)}`, [127, 212, 255], mod);

          if (sv(mod, 'facing', 1)) {
            const dirs = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE'];
            const idx = Math.round((((s.yawDeg || 0) % 360) + 360) % 360 / 45) % 8;
            label(p[0], p[1] + 16, 'Facing', dirs[idx], [200, 200, 205], mod);
          }
        }
      },
      {
        id: 'pinghud', name: 'Ping', desc: 'Network latency',
        settings: withPos([], 240),
        render({ mod }) {
          const s = freshSt();
          if (!s) return;
          const p = at(mod, 10, 240);
          const ms = s.ping;
          if (ms == null) return;
          const color = ms == null ? [140, 140, 145] : ms < 80 ? [60, 255, 110] : ms < 150 ? [255, 210, 74] : [255, 122, 107];

          label(p[0], p[1], 'PING', ms == null ? '—' : ms + 'ms', color, mod);
        }
      },
      {
        id: 'playercount', name: 'Player Count', desc: 'Players in session',
        settings: withPos([], 260),
        render({ mod }) {
          const s = freshSt();
          if (!s) return;
          const p = at(mod, 10, 260);
          label(p[0], p[1], 'PLAYERS', `${s.players || 0}`, [200, 200, 205], mod);
        }
      },
            {
        id: 'speedmeter', name: 'Speed Meter', desc: 'Blocks per second',
        settings: withPos([], 300),
        render({ mod }) {
          const s = freshSt();
          if (!s) return;
          const p = at(mod, 10, 300);
          const v = s.vel || [0, 0, 0];
          const sp = Math.hypot(v[0], v[2]) * 20;   // 20 TPS
          label(p[0], p[1], 'SPEED', sp.toFixed(1) + ' b/s', [127, 212, 255], mod);
        }
      },
      {
        id: 'cpshud', name: 'CPS', desc: 'Clicks per second',
        settings: withPos([], 320),
        render({ mod }) {
          const s = freshSt();
          if (!s) return;
          const p = at(mod, 10, 320);
          label(p[0], p[1], 'CPS', s.cps || 0, [255, 210, 74], mod);
        }
      },
      {
        id: 'healthhud', name: 'Health', desc: 'Health bar',
        settings: withPos([{ t: 'b', n: 'Show Number', k: 'num', v: 1 }], 340),
        render({ mod }) {
          const s = freshSt();
          if (!s) return;
          const p = at(mod, 10, 340);
          const hp = Number(s.health) || 0;
          if (hp <= 0) return;
          const color = hp > 14 ? [60, 255, 110] : hp > 7 ? [255, 210, 74] : [255, 90, 90];

          bar(p[0], p[1], 100, 5, hp / 20, color);

          if (sv(mod, 'num', 1)) {
            label(p[0], p[1] - 14, 'HP', hp.toFixed(0), color, mod);
          }
        }
      },
      {
        id: 'armorhud', name: 'Armor', desc: 'Armor bar',
        settings: withPos([], 360),
        render({ mod }) {
          const s = freshSt();
          if (!s) return;
          const p = at(mod, 10, 360);
          const ar = Number(s.armor) || 0;

          if (ar <= 0) {
            return;
          }

          bar(p[0], p[1], 100, 5, ar / 20, [140, 190, 255]);
          label(p[0], p[1] - 14, 'ARMOR', ar.toFixed(0), [140, 190, 255], mod);
        }
      },
      {
        id: 'helditem', name: 'Held Item', desc: 'Current item name',
        settings: withPos([], 380),
        render({ mod }) {
          const s = freshSt();
          if (!s) return;
          const p = at(mod, 10, 380);

          if (!s.held) {
            return;
          }

          label(p[0], p[1], 'HELD', s.held, [200, 200, 205], mod);
        }
      },
            {
        id: 'compass', name: 'Compass', desc: 'Heading strip',
        settings: withPos([
          { t: 's', n: 'Width', k: 'w', v: 220, min: 80, max: 600, step: 10 }
        ], 30),
        render({ mod }) {
          const s = freshSt();
          if (!s) return;
          const p = at(mod, 10, 30);
          const width = Number(sv(mod, 'w', 220));
          const yaw = ((s.yawDeg || 0) % 360 + 360) % 360;
          const names = { 0: 'S', 45: 'SW', 90: 'W', 135: 'NW', 180: 'N', 225: 'NE', 270: 'E', 315: 'SE' };
          const a = Number(sv(mod, 'alpha', 100)) / 100;

          fillRR(p[0], p[1], width, 16, 0, [12, 12, 14], 0.55 * a, 0);

          for (let deg = 0; deg < 360; deg += 15) {
            let diff = deg - yaw;

            while (diff > 180) diff -= 360;
            while (diff < -180) diff += 360;

            if (Math.abs(diff) > 90) {
              continue;
            }

            const x = p[0] + width / 2 + (diff / 90) * (width / 2);
            const mark = names[deg];
            text(x - (mark ? tw(mark, 11, true) / 2 : 0), p[1] + 2, mark || '·',
              mark ? [200, 200, 205] : [90, 90, 95], a, true, Boolean(mark), 11);
          }

          fillRR(p[0] + width / 2 - 1, p[1], 2, 16, 0, [60, 255, 110], a, 0);
        }
      },
                  {
        id: 'directionarrow', name: 'Direction Arrow', desc: 'Points to nearest target',
        settings: [
          { t: 's', n: 'X Offset', k: 'x', v: 60, min: 0, max: 800, step: 5 },
          { t: 's', n: 'Y Offset', k: 'y', v: 60, min: 0, max: 500, step: 5 },
          { t: 's', n: 'Size', k: 'size', v: 14, min: 6, max: 40, step: 1 },
          { t: 's', n: 'Alpha', k: 'alpha', v: 100, min: 20, max: 100, step: 5 }
        ],
        render({ mod }) {
          const s = freshSt();
          if (!s) return;
          const list = s.targets || [];

          if (!list.length) {
            return;
          }

          const cx = W / 2 + Number(sv(mod, 'x', 60));
          const cy = H / 2 + Number(sv(mod, 'y', 60));
          const size = Number(sv(mod, 'size', 14));
          const a = Number(sv(mod, 'alpha', 100)) / 100;
          const t = list[0];
          const pos = s.pos || [0, 0, 0];
          const angle = Math.atan2(t.z - pos[2], t.x - pos[0]);

          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(angle);
          ctx.fillStyle = rgb([255, 120, 120], a);
          ctx.beginPath();
          ctx.moveTo(size, 0);
          ctx.lineTo(-size * 0.6, size * 0.6);
          ctx.lineTo(-size * 0.6, -size * 0.6);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      },
      {
        id: 'memoryhud', name: 'Memory', desc: 'JS heap usage',
        settings: withPos([], 520),
        render({ mod }) {
          if (typeof window.__erosStatusFresh !== 'function' || !window.__erosStatusFresh()) return;
          const p = at(mod, 10, 520);
          const mem = performance.memory;
          if (!mem || !Number.isFinite(Number(mem.usedJSHeapSize))) return;
          const mb = mem ? (mem.usedJSHeapSize / 1048576).toFixed(0) : '—';
          label(p[0], p[1], 'MEM', mb + ' MB', [180, 180, 190], mod);
        }
      },
      {
        id: 'fpsgraph', name: 'FPS Graph', desc: 'Rolling frame rate graph',
        settings: [
          { t: 's', n: 'X', k: 'x', v: 10, min: 0, max: 1600, step: 2 },
          { t: 's', n: 'Y', k: 'y', v: 540, min: 0, max: 900, step: 2 },
          { t: 's', n: 'Width', k: 'w', v: 120, min: 40, max: 400, step: 10 },
          { t: 's', n: 'Height', k: 'h', v: 34, min: 16, max: 120, step: 2 },
          { t: 's', n: 'Alpha', k: 'alpha', v: 100, min: 20, max: 100, step: 5 }
        ],
        render({ mod }) {
          const s = freshSt();
          if (!s) return;
          const x = Number(sv(mod, 'x', 10));
          const y = Number(sv(mod, 'y', 540));
          const w = Number(sv(mod, 'w', 120));
          const h = Number(sv(mod, 'h', 34));
          const a = Number(sv(mod, 'alpha', 100)) / 100;
          const g = window.__erosclientFpsHist || (window.__erosclientFpsHist = []);
          const fps = Number(s.fps) || 0;
          if (!Number.isFinite(Number(s.fps))) return;

          if (!g.length || performance.now() - (window.__fpsAt || 0) > 200) {
            window.__fpsAt = performance.now();
            g.push(fps);

            if (g.length > w) {
              g.shift();
            }
          }

          fillRR(x, y, w, h, 0, [10, 10, 12], 0.55 * a, 0);
          ctx.save();
          ctx.strokeStyle = rgb([60, 255, 110], a);
          ctx.lineWidth = 1;
          ctx.beginPath();

          for (let i = 0; i < g.length; i += 1) {
            const px = x + i;
            const py = y + h - Math.min(h, (g[i] / 240) * h);

            if (i === 0) {
              ctx.moveTo(px, py);
            } else {
              ctx.lineTo(px, py);
            }
          }

          ctx.stroke();
          ctx.restore();
        }
      },
      {
        id: 'servername', name: 'Server Info', desc: 'Mode and room code',
        settings: withPos([], 560),
        render({ mod }) {
          const s = freshSt();
          if (!s) return;
          const p = at(mod, 10, 560);
          if (!s.mode && !s.room) return;
          const txt = (s.mode || '') + (s.room ? ' / ' + s.room : '');
          label(p[0], p[1], 'SERVER', txt, [200, 200, 205], mod);
        }
      },
      {
        id: 'potioneffects', name: 'Effects', desc: 'Active status effect count',
        settings: withPos([], 580),
        render({ mod }) {
          const s = freshSt();
          if (!s) return;
          const p = at(mod, 10, 580);
          const list = s.effects || [];

          if (!list.length) {
            return;
          }

          label(p[0], p[1], 'FX', list.join(' '), [180, 220, 255], mod);
        }
      }
    ]
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Visual/Hud.js')}catch(_){};__SX_ERRS.push('SEG@modules/Visual/Hud.js: '+(_e&&_e.message));}

/* ===== modules/Visual/Hud2.js ===== */
try{

/*
 * HUD 补充组（Visual 第二批）
 *
 * 再加五个信息模块，凑齐 Visual 分类的规模。
 * 同样读 window.ErosClientStatus，同样画在 core 的 canvas 上。
 */
(() => {
  'use strict';

  const K = window.ErosClientKit;

  if (!K) {
    return;
  }

  function st() {
    return window.ErosClientStatus || { targets: [], pos: [0, 0, 0] };
  }
  function freshSt() {
    if (typeof window.__erosStatusFresh !== 'function' || !window.__erosStatusFresh()) return null;
    return st();
  }

  function sv(mod, key, fallback) {
    const hit = (mod.settings || []).find((s) => (s.k || s.n) === key);
    return hit ? hit.v : fallback;
  }

  function panel(x, y, w, h, alpha) {
    fillRR(x, y, w, h, 3, [10, 10, 12], (alpha === undefined ? 0.6 : alpha), 0);
  }

  K.define({
    channel: 'erosclient-visual2',
    category: 'Visual',
    modules: [
      {
        id: 'playerlist', name: 'Player List', desc: 'Nearby players with distance',
        settings: [
          { t: 's', n: 'X', k: 'x', v: 10, min: 0, max: 1600, step: 2 },
          { t: 's', n: 'Y', k: 'y', v: 620, min: 0, max: 900, step: 2 },
          { t: 's', n: 'Alpha', k: 'alpha', v: 90, min: 20, max: 100, step: 5 },
          { t: 's', n: 'Max Lines', k: 'max', v: 6, min: 1, max: 16, step: 1 }
        ],
        render({ mod }) {
          const s = freshSt();
          if (!s) return;
          const list = (s.targets || []).slice(0, Number(sv(mod, 'max', 6)));
          const x = Number(sv(mod, 'x', 10));
          const y = Number(sv(mod, 'y', 620));
          const a = Number(sv(mod, 'alpha', 90)) / 100;

          if (!list.length) {
            return;
          }

          panel(x - 4, y - 4, 150, 18 * list.length + 8, 0.55 * a);

          for (let i = 0; i < list.length; i += 1) {
            const t = list[i];
            const color = t.ally ? [90, 200, 255] : [255, 110, 110];
            text(x, y + i * 18, String(t.name || '?').slice(0, 14), color, a, true, false, 12);
            text(x + 110, y + i * 18, (Number(t.d) || 0).toFixed(0) + 'm', [190, 190, 195], a, true, false, 12);
          }
        }
      },
      {
        id: 'scorehud', name: 'Score', desc: 'Session score and kills',
        settings: [
          { t: 's', n: 'X', k: 'x', v: 10, min: 0, max: 1600, step: 2 },
          { t: 's', n: 'Y', k: 'y', v: 700, min: 0, max: 900, step: 2 },
          { t: 's', n: 'Alpha', k: 'alpha', v: 100, min: 20, max: 100, step: 5 }
        ],
        render({ mod }) {
          const s = freshSt();
          if (!s) return;
          const x = Number(sv(mod, 'x', 10));
          const y = Number(sv(mod, 'y', 700));
          const a = Number(sv(mod, 'alpha', 100)) / 100;
          if (s.score == null) return;
          const mine = Number(s.score) || 0;

          panel(x - 4, y - 4, 96, 22, 0.5 * a);
          text(x, y, 'SCORE', [170, 170, 178], a, true, false, 11);
          text(x + 52, y, String(mine), [60, 255, 110], a, true, true, 13);
        }
      },
      {
        id: 'worldtime', name: 'World Time', desc: 'In game clock',
        settings: [
          { t: 's', n: 'X', k: 'x', v: 10, min: 0, max: 1600, step: 2 },
          { t: 's', n: 'Y', k: 'y', v: 730, min: 0, max: 900, step: 2 },
          { t: 's', n: 'Alpha', k: 'alpha', v: 100, min: 20, max: 100, step: 5 },
          { t: 'b', n: '24 Hour', k: 'h24', v: 1 }
        ],
        render({ mod }) {
          const s = freshSt();
          if (!s) return;
          const x = Number(sv(mod, 'x', 10));
          const y = Number(sv(mod, 'y', 730));
          const a = Number(sv(mod, 'alpha', 100)) / 100;
          if (s.worldTime == null) return;
          const ticks = Number(s.worldTime) || 0;
          const hours = Math.floor((ticks / 1000 + 6) % 24);
          const mins = Math.floor((ticks % 1000) / 1000 * 60);
          const twelve = !sv(mod, 'h24', 1);
          const hh = twelve ? ((hours % 12) || 12) : hours;
          const suffix = twelve ? (hours < 12 ? ' AM' : ' PM') : '';
          const label = String(hh).padStart(2, '0') + ':' + String(mins).padStart(2, '0') + suffix;

          panel(x - 4, y - 4, 84, 20, 0.5 * a);
          text(x, y, 'TIME', [170, 170, 178], a, true, false, 11);
          text(x + 40, y, label, [200, 220, 255], a, true, false, 12);
        }
      },
      {
        id: 'aiminfo', name: 'Aim Info', desc: 'Angle to current target',
        settings: [
          { t: 's', n: 'X', k: 'x', v: 10, min: 0, max: 1600, step: 2 },
          { t: 's', n: 'Y', k: 'y', v: 760, min: 0, max: 900, step: 2 },
          { t: 's', n: 'Alpha', k: 'alpha', v: 100, min: 20, max: 100, step: 5 }
        ],
        render({ mod }) {
          const s = freshSt();
          if (!s) return;
          const list = s.targets || [];
          const x = Number(sv(mod, 'x', 10));
          const y = Number(sv(mod, 'y', 760));
          const a = Number(sv(mod, 'alpha', 100)) / 100;

          if (!list.length) {
            return;
          }

          const t = list[0];
          const pos = s.pos || [0, 0, 0];
          const deg = Math.atan2(t.x - pos[0], -(t.z - pos[2])) * 180 / Math.PI;
          const diff = ((deg - (s.yawDeg || 0) + 540) % 360) - 180;

          panel(x - 4, y - 4, 120, 20, 0.5 * a);
          text(x, y, 'ANGLE', [170, 170, 178], a, true, false, 11);
          text(x + 46, y, diff.toFixed(1) + '°', Math.abs(diff) < 10 ? [60, 255, 110] : [255, 190, 90], a, true, false, 12);
        }
      },
      {
        id: 'netgraph', name: 'Net Graph', desc: 'Ping history',
        settings: [
          { t: 's', n: 'X', k: 'x', v: 10, min: 0, max: 1600, step: 2 },
          { t: 's', n: 'Y', k: 'y', v: 790, min: 0, max: 900, step: 2 },
          { t: 's', n: 'Width', k: 'w', v: 110, min: 40, max: 300, step: 10 },
          { t: 's', n: 'Height', k: 'h', v: 26, min: 12, max: 80, step: 2 },
          { t: 's', n: 'Alpha', k: 'alpha', v: 100, min: 20, max: 100, step: 5 }
        ],
        render({ mod }) {
          const s = freshSt();
          if (!s) return;
          const x = Number(sv(mod, 'x', 10));
          const y = Number(sv(mod, 'y', 790));
          const w = Number(sv(mod, 'w', 110));
          const h = Number(sv(mod, 'h', 26));
          const a = Number(sv(mod, 'alpha', 100)) / 100;
          const hist = window.__erosclientPingHist || (window.__erosclientPingHist = []);
          if (s.ping == null || !Number.isFinite(Number(s.ping))) return;
          const ping = Number(s.ping);

          if (Number.isFinite(ping) && performance.now() - (window.__pingAt || 0) > 300) {
            window.__pingAt = performance.now();
            hist.push(ping);

            if (hist.length > w) {
              hist.shift();
            }
          }

          panel(x, y, w, h, 0.55 * a);

          if (hist.length < 2) {
            return;
          }

          ctx.save();
          ctx.strokeStyle = rgb([255, 210, 74], a);
          ctx.lineWidth = 1;
          ctx.beginPath();

          for (let i = 0; i < hist.length; i += 1) {
            const px = x + i;
            const py = y + h - Math.min(h, (hist[i] / 300) * h);

            if (i === 0) {
              ctx.moveTo(px, py);
            } else {
              ctx.lineTo(px, py);
            }
          }

          ctx.stroke();
          ctx.restore();
        }
      }
    ]
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Visual/Hud2.js')}catch(_){};__SX_ERRS.push('SEG@modules/Visual/Hud2.js: '+(_e&&_e.message));}

/* ===== modules/Visual/Overlay.js ===== */
try{

/*
 * 世界叠加类 Visual（第二批，10 个）
 *
 * 这些模块没有 render —— 它们不是画在 HUD 画布上的，而是由游戏侧的
 * stepWorldOverlay 按实体投影画到 DOM 覆盖层里（跟 ESP 同一层）。
 * 这里只声明界面与开关，配置通过 panel-bridge 下发。
 */
(() => {
  'use strict';

  const COMMON = [
    { t: 's', n: 'Range', k: 'range', v: 64, min: 4, max: 200, step: 2 },
    { t: 's', n: 'Alpha', k: 'alpha', v: 100, min: 20, max: 100, step: 5 }
  ];

  register({
    name: 'Nametags',
    desc: 'Names above players',
    cat: 'Visual',
    nm: { l: 'nametags', ls: 'nametags', n: 'Nametags', ns: 'Nametags' },
    disp: '',
    settings: COMMON.concat([
      { t: 'b', n: 'Show Health', k: 'hp', v: 1 },
      { t: 'b', n: 'Show Distance', k: 'dist', v: 1 },
      { t: 'b', n: 'Background', k: 'bg', v: 1 },
      { t: 's', n: 'Scale', k: 'scale', v: 1, min: 0.6, max: 2, step: 0.05 }
    ])
  });

  register({
    name: 'Tracers',
    desc: 'Lines from screen center to players',
    cat: 'Visual',
    nm: { l: 'tracers', ls: 'tracers', n: 'Tracers', ns: 'Tracers' },
    disp: '',
    settings: COMMON.concat([
      { t: 'e', n: 'Origin', k: 'origin', v: 0, vals: ['Center', 'Bottom'] },
      { t: 's', n: 'Width', k: 'width', v: 1, min: 1, max: 5, step: 1 },
      { t: 'b', n: 'Teammate Color', k: 'ally', v: 1 }
    ])
  });

  register({
    name: 'Skeleton',
    desc: 'Stick figure through players',
    cat: 'Visual',
    nm: { l: 'skeleton', ls: 'skeleton', n: 'Skeleton', ns: 'Skeleton' },
    disp: '',
    settings: COMMON.concat([
      { t: 's', n: 'Width', k: 'width', v: 1, min: 1, max: 4, step: 1 },
      { t: 'b', n: 'Head Circle', k: 'head', v: 1 },
      { t: 'b', n: 'Teammate Skeleton', k: 'allySkel', v: 0 }
    ])
  });

  register({
    name: 'HeadCircle',
    desc: 'Circle on the head',
    cat: 'Visual',
    nm: { l: 'headcircle', ls: 'headcircle', n: 'HeadCircle', ns: 'HeadCircle' },
    disp: '',
    settings: COMMON.concat([
      { t: 's', n: 'Radius', k: 'radius', v: 8, min: 3, max: 30, step: 1 },
      { t: 's', n: 'Width', k: 'width', v: 1, min: 1, max: 4, step: 1 }
    ])
  });

  register({
    name: 'HealthText',
    desc: 'Numeric health beside players',
    cat: "Client",
    nm: { l: 'healthtext', ls: 'healthtext', n: 'HealthText', ns: 'HealthText' },
    disp: '',
    settings: COMMON.concat([
      { t: 'b', n: 'Show Max', k: 'max', v: 0 },
      { t: 's', n: 'Scale', k: 'scale', v: 1, min: 0.6, max: 2, step: 0.05 }
    ])
  });

  register({
    name: 'BlockHighlight',
    desc: 'Outlines the targeted block',
    cat: 'Visual',
    nm: { l: 'blockhighlight', ls: 'blockhighlight', n: 'BlockHighlight', ns: 'BlockHighlight' },
    disp: '',
    settings: [
      { t: 's', n: 'Width', k: 'width', v: 2, min: 1, max: 5, step: 1 },
      { t: 's', n: 'Alpha', k: 'alpha', v: 90, min: 20, max: 100, step: 5 },
      { t: 'b', n: 'Fill', k: 'fill', v: 0 }
    ]
  });

  /* HitMarker 已合并到 modules/Combat/CombatFx.js：旧实现只有 size/dur/alpha 三个
     设置项、没有命中判定；现在的版本挂钩 Living.prototype.hurt，真实命中/击杀才触发，
     并吸收了 Size / Duration 两个参数。
     Tracers 保持原样（玩家射线），新的弹道线叫 BulletTracers，两者语义不同。 */

  register({
    name: 'FovCircle',
    desc: 'Circle showing aim FOV',
    cat: 'Visual',
    nm: { l: 'fovcircle', ls: 'fovcircle', n: 'FovCircle', ns: 'FovCircle' },
    disp: '',
    settings: [
      { t: 's', n: 'Fov Deg', k: 'fov', v: 30, min: 2, max: 180, step: 1 },
      { t: 's', n: 'Width', k: 'width', v: 1, min: 1, max: 4, step: 1 },
      { t: 's', n: 'Alpha', k: 'alpha', v: 70, min: 20, max: 100, step: 5 }
    ]
  });

  register({
    name: 'Breadcrumbs',
    desc: 'Trail of your own path',
    cat: 'Visual',
    nm: { l: 'breadcrumbs', ls: 'breadcrumbs', n: 'Breadcrumbs', ns: 'Breadcrumbs' },
    disp: '',
    settings: [
      { t: 's', n: 'Size', k: 'size', v: 1, min: 0.4, max: 4, step: 0.05 },
      { t: 's', n: 'Max Points', k: 'max', v: 120, min: 20, max: 400, step: 10 },
      { t: 's', n: 'Spacing', k: 'spacing', v: 0.6, min: 0.2, max: 3, step: 0.1 },
      { t: 's', n: 'Alpha', k: 'alpha', v: 70, min: 10, max: 100, step: 5 }
    ]
  });

  register({
    name: 'ItemESP',
    desc: 'Boxes around dropped items',
    cat: 'Visual',
    nm: { l: 'itemesp', ls: 'itemesp', n: 'ItemESP', ns: 'ItemESP' },
    disp: '',
    settings: [
      { t: 's', n: 'Size', k: 'size', v: 1, min: 0.4, max: 3, step: 0.05 },
      { t: 's', n: 'Range', k: 'range', v: 32, min: 4, max: 128, step: 2 },
      { t: 's', n: 'Alpha', k: 'alpha', v: 80, min: 20, max: 100, step: 5 },
      { t: 'b', n: 'Show Name', k: 'name', v: 1 }
    ]
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Visual/Overlay.js')}catch(_){};__SX_ERRS.push('SEG@modules/Visual/Overlay.js: '+(_e&&_e.message));}

/* ===== modules/Visual/Keystrokes.js ===== */
try{

(() => {
  'use strict';

  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const keys = {
    w: false,
    a: false,
    s: false,
    d: false,
    space: false,
    playing: false
  };
  const anim = {
    w: 0,
    a: 0,
    s: 0,
    d: 0,
    space: 0
  };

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

  window.addEventListener('message', (event) => {
    if (event.origin !== GAME_ORIGIN || !isGameSource(event.source)) {
      return;
    }

    const data = event.data;

    if (!data || data.channel !== 'erosclient-input' || data.type !== 'state') {
      return;
    }

    keys.w = Boolean(data.w);
    keys.a = Boolean(data.a);
    keys.s = Boolean(data.s);
    keys.d = Boolean(data.d);
    keys.space = Boolean(data.space);
    keys.playing = Boolean(data.playing);
  });

  function setting(name, fallback) {
    const module = getMod('Keystrokes');
    const value = module?.settings.find((entry) => entry.n === name);
    return value ? value.v : fallback;
  }

  function draw(dt) {
    if (!getMod('Keystrokes')?.on || !keys.playing) {
      return;
    }

    const useColor = Boolean(setting('Use Interface Color', true));
    const speed = Math.min(1, dt * 10);

    for (const key of Object.keys(anim)) {
      anim[key] += ((keys[key] ? 1 : 0) - anim[key]) * speed;
    }

    ctx.save();
    ctx.scale(K, K);
    const layout = hudElement('Keystrokes', 100, 100, 140, 140);
    const x = layout.x;
    const y = layout.y;
    /* 尺寸全部由一个 Scale 驱动：键帽 40px 是基准，pad/圆角/字号跟着一起走，
       否则只放大键帽不放大间距会互相顶在一起 */
    const _ks = (window.visScaleOf || (() => 1))('Keystrokes');
    const size = Math.round(40 * _ks);
    const pad = Math.max(2, Math.round(5 * _ks));
    const rounding = Math.max(3, Math.round(8 * _ks));

    function drawKey(keyX, keyY, keyW, keyH, label, pressed) {
      const amount = clamp(pressed, 0, 1);

      fillRR(keyX, keyY, keyW, keyH, rounding, [0, 0, 0], 150 / 255, CORNER_TOP | CORNER_BOTTOM);

      if (amount > 0.01) {
        const color = useColor ? themed(keyX + keyY * 5) : [255, 255, 255];
        const innerW = keyW * amount;
        const innerH = keyH * amount;

        fillRR(
          keyX + (keyW - innerW) / 2,
          keyY + (keyH - innerH) / 2,
          innerW,
          innerH,
          rounding * amount,
          color,
          (200 / 255) * amount,
          CORNER_TOP | CORNER_BOTTOM
        );
      }

      if (!label) {
        return;
      }

      ctx.save();
      setFont(Math.max(8, Math.round(20 * _ks)), true);
      const metrics = ctx.measureText(label);
      const textHeight = Math.max(
        20,
        Math.ceil((metrics.actualBoundingBoxAscent || 20) + (metrics.actualBoundingBoxDescent || 0))
      );
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = rgb([255, 255, 255], 1);
      ctx.fillText(label, keyX + keyW / 2, keyY + keyH / 2 - textHeight / 2);
      ctx.restore();
    }

    const _step = size + pad;
    drawKey(x + _step, y + pad, size, size, 'W', anim.w);
    drawKey(x + pad, y + _step + pad, size, size, 'A', anim.a);
    drawKey(x + _step, y + _step + pad, size, size, 'S', anim.s);
    drawKey(x + _step * 2, y + _step + pad, size, size, 'D', anim.d);
    drawKey(x + pad, y + _step * 2 + pad, size * 3 + pad * 2, size, '', anim.space);

    ctx.restore();
  }

  register({
    name: 'Keystrokes',
    desc: 'Shows keystrokes on screen',
    cat: "Client",
    nm: { l: 'keystrokes', ls: 'keystrokes', n: 'Keystrokes', ns: 'Keystrokes' },
    disp: '',
    settings: [
      { t: 'b', n: 'Use Interface Color', d: 'Whether or not to use the interface color', v: 1 },
      { t: 's', n: 'Scale', d: '键帽整体大小（0.4~3，键帽/间距/字号一起缩放）', v: 1, min: 0.4, max: 3, step: 0.05 }
    ],
    renderOrder: 0,
    onRender: draw,
    onEnable() {}
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Visual/Keystrokes.js')}catch(_){};__SX_ERRS.push('SEG@modules/Visual/Keystrokes.js: '+(_e&&_e.message));}

/* ===== modules/Visual/Notifications.js ===== */
try{

(() => {
  'use strict';

  const notifications = [];
  let joined = false;

  function setting(name, fallback) {
    const module = getMod('Notifications');
    const value = module?.settings.find((entry) => entry.n === name);
    return value ? value.v : fallback;
  }

  function add(message, duration = 3) {
    const module = getMod('Notifications');

    if (!module?.on) {
      return;
    }

    notifications.push({
      message,
      time: 0,
      duration: Math.max(0.5, duration),
      anim: 0
    });

    if (setting('Limit notifications', false)) {
      const max = Math.max(1, Math.round(Number(setting('Max notifications', 6)) || 6));

      if (notifications.length > max) {
        notifications.splice(0, notifications.length - max);
      }
    }
  }

  document.addEventListener('erosclient:module-toggle', (event) => {
    const detail = event.detail;

    if (!detail?.name) {
      return;
    }

    if (detail.name === 'Notifications') {
      if (!detail.enabled) {
        notifications.length = 0;
      }

      return;
    }

    if (!setting('Show on toggle', true)) {
      return;
    }

    add(`${detail.name} was ${detail.enabled ? 'enabled' : 'disabled'}`, 3);
  });

  function draw(dt) {
    const module = getMod('Notifications');
  /* 大厅不显示：遵循模块自己的 Only In Game 开关 */
  if(typeof window.__erosHudInGame==='function'&&!window.__erosHudInGame('Notifications',true)) return;

    if (!module?.on) {
      return;
    }

    if (!joined) {
      joined = true;

      if (setting('Show on join', true)) {
        const game = (() => {
          try {
            return document.documentElement?.getAttribute('data-erosclient-game') || '';
          } catch (_) { return ''; }
        })();
        add(`Connected to ${game === 'potatoepic' ? 'Potato Epic' : game === 'goldenhour' ? 'GOLDEN HOUR' : 'EROSCLIENT'}`, 6);
      }
    }

    for (const notification of notifications) {
      notification.time += dt;
      const target = notification.time < notification.duration ? 1 : 0;
      notification.anim += (target - notification.anim) * Math.min(1, dt * 9);
    }

    for (let index = notifications.length - 1; index >= 0; index -= 1) {
      if (notifications[index].time > notifications[index].duration + 1) {
        notifications.splice(index, 1);
      }
    }

    const limit = setting('Limit notifications', false);
    const max = Math.max(1, Math.round(Number(setting('Max notifications', 6)) || 6));
    const visible = limit ? notifications.slice(-max) : notifications;

    if (visible.length === 0) {
      return;
    }

    ctx.save();
    ctx.scale(K, K);
    const AW = W / K;
    const AH = H / K;
    let y = AH - 10;

    for (let index = visible.length - 1; index >= 0; index -= 1) {
      const notification = visible[index];
      const anim = clamp(notification.anim, 0, 1);

      if (anim <= 0.01) {
        continue;
      }

      /* 整块通知跟着 Scale 走：字号、最小宽度、内边距、行高全部乘同一个系数，
         只放大字号会让文字顶出面板 */
      const _ns = (window.visScaleOf || (() => 1))('Notifications');
      const fontSize = Math.max(8, Math.round(20 * _ns));
      const minW = Math.round(200 * _ns);
      const padX = Math.round(50 * _ns);
      const padY = Math.round(30 * _ns);
      setFont(fontSize, false);
      const metrics = ctx.measureText(notification.message);
      const textHeight = Math.max(
        fontSize,
        Math.ceil((metrics.actualBoundingBoxAscent || fontSize) + (metrics.actualBoundingBoxDescent || 0))
      );
      const boxWidth = Math.max(minW, tw(notification.message, fontSize, false) + padX);
      const boxHeight = textHeight + padY;
      const bodyHeight = boxHeight - 10;
      const x = lerp(AW + boxWidth, AW - 10 - boxWidth, anim);
      const progress = clamp(notification.time / notification.duration, 0, 1);
      const progressWidth = Math.min(boxWidth, boxWidth * progress + 6);

      y -= boxHeight * anim;
      const color = themed(y * 2);

      fillRR(x, y, boxWidth, bodyHeight, 5, [0, 0, 0], 0.7 * anim, CORNER_TOP | CORNER_BOTTOM);

      ctx.save();
      ctx.shadowColor = rgb(color, 1);
      ctx.shadowBlur = fxBlur(24);
      fillRR(x, y, progressWidth, bodyHeight, 5, color, 0.7 * anim, CORNER_TOP | CORNER_BOTTOM);
      ctx.restore();

      ctx.save();
      setFont(fontSize, false);
      ctx.textBaseline = 'top';
      ctx.fillStyle = rgb([255, 255, 255], anim);
      ctx.fillText(notification.message, x + 10, y + 10);
      ctx.restore();
    }

    ctx.restore();
  }

  register({
    name: 'Notifications',
    desc: 'Shows notifications on module toggle and other events',
    cat: "Client",
    nm: { l: 'notifications', ls: 'notifications', n: 'Notifications', ns: 'Notifications' },
    disp: 'Style',
    settings: [
      { t: 's', n: 'Scale', d: '通知整体大小（0.4~3，字号/内边距/最小宽度一起缩放）', v: 1, min: 0.4, max: 3, step: 0.05 },
      { t: 'e', n: 'Style', d: 'The style of the notifications', v: 0, vals: ['Solaris'] },
      { t: 'b', n: 'Show on toggle', d: 'Show a notification when a module is toggled', v: 1 },
      { t: 'b', n: 'Show on join', d: 'Show a notification when you join a server', v: 1 },
      { t: 'b', n: 'Limit notifications', d: 'Limit the number of notifications shown at one time', v: 0 },
      { t: 'n', n: 'Max notifications', d: 'The maximum number of notifications shown at one time', v: 6, min: 1, max: 25, step: 1 }
    ],
    renderOrder: 2,
    onRender: draw,
    defaultOn: false,
    onEnable() {}
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Visual/Notifications.js')}catch(_){};__SX_ERRS.push('SEG@modules/Visual/Notifications.js: '+(_e&&_e.message));}

/* ===== modules/Visual/BulletTracers.js ===== */
try{
(() => {
  'use strict';

  if (location.hostname === 'www.bilibilitoy.com' && location.pathname.startsWith('/toy/golden-hour/')) {
    bootGame();
    return;
  }

  const CHANNEL = 'erosclient-tracer';
  const GAME_ORIGIN = 'https://www.bilibilitoy.com';
  const HEARTBEAT_MS = 500;

  let lastSentKey = '';
  let lastSentAt = 0;

  function findGameFrame() {
    for (const frame of document.querySelectorAll('iframe')) {
      if (frame.src.startsWith(`${GAME_ORIGIN}/toy/golden-hour/`)) {
        return frame;
      }
    }

    return null;
  }

  function themeColor(index = 0) {
    try {
      const color = window.ErosClientThemeColor?.(index);

      if (Array.isArray(color) && color.length >= 3) {
        return color.slice(0, 3).map((value) => Math.max(0, Math.min(255, Number(value) || 0)));
      }
    } catch {

    }

    return index === 1 ? [64, 39, 22] : [255, 154, 86];
  }

  function syncConfig() {
    const module = getMod('BulletTracers');

    if (!module) {
      return;
    }

    const now = performance.now();
    const color = themeColor(0);
    const config = {
      channel: CHANNEL,
      type: 'config',
      enabled: Boolean(module.on),
      color,
      color2: color.map((value) => Math.round(value * 0.25))
    };
    const key = JSON.stringify(config);

    if (key === lastSentKey && now - lastSentAt < HEARTBEAT_MS) {
      return;
    }

    const frame = findGameFrame();

    if (!frame?.contentWindow) {
      return;
    }

    frame.contentWindow.postMessage(config, GAME_ORIGIN);
    lastSentKey = key;
    lastSentAt = now;
  }

  register({
  game: "goldenhour",
    name: 'BulletTracers',
    desc: 'Draws glowing bullet tracers from your head to the impact point.',
    cat: 'Visual',
    nm: { l: 'bullettracers', ls: 'bullet tracers', n: 'BulletTracers', ns: 'Bullet Tracers' },
    disp: '',
    settings: [],
    onRender: syncConfig,
    onEnable() {
      syncConfig();
    }
  });

  setInterval(syncConfig, 250);

  function bootGame() {
    let attempts = 0;

    function start() {
      const bridge = window.ErosClientGame;

      if (!bridge) {
        if (attempts++ < 100) {
          setTimeout(start, 25);
        }

        return;
      }

      installGame(bridge);
    }

    start();
  }

    function installGame(bridge) {
      let enabled = false;
      let color = [255, 154, 86];
      let color2 = [64, 39, 22];
      let scene = null;
      let geometry = null;
      let up = null;
      let templateMaterial = null;
      let prewarm = null;
      let prewarmFrames = 0;
      let prewarmDone = false;
      let tracers = [];

    function installScene() {
      const debug = bridge.getGH()?.debug;
      const next = debug?.gfx?.scene;

      if (!next || next === scene) {
        return;
      }

      if (prewarm) {
        prewarm.removeFromParent();
        prewarm = null;
        prewarmFrames = 0;
      }

      prewarmDone = false;
      scene = next;
    }

    function installGeometry() {
      const three = bridge.getGH()?.three;

      if (!three || geometry) {
        return;
      }

      up = new three.Vector3(0, 1, 0);
      geometry = new three.CylinderGeometry(1, 1, 1, 24, 1, false);
      geometry.translate(0, 0.5, 0);
    }

    function createMaterial() {
      const three = bridge.getGH()?.three;

      if (!three) {
        return null;
      }

      return new three.ShaderMaterial({
        uniforms: {
          uColorA: { value: new three.Color(color[0] / 255, color[1] / 255, color[2] / 255) },
          uColorB: { value: new three.Color(color2[0] / 255, color2[1] / 255, color2[2] / 255) },
          uOpacity: { value: 0.95 }
        },
        vertexShader: 'varying float vT; void main() { vT = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform vec3 uColorA; uniform vec3 uColorB; uniform float uOpacity; varying float vT; void main() { vec3 c = mix(uColorA, uColorB, clamp(vT, 0.0, 1.0)); gl_FragColor = vec4(c, uOpacity); }',
        transparent: true,
        blending: three.NormalBlending,
        depthWrite: false,
        toneMapped: false,
        side: three.DoubleSide
      });
    }

    function ensurePrewarm() {
      const three = bridge.getGH()?.three;
      installScene();
      installGeometry();

      if (!three || !scene || !geometry) {
        return;
      }

      if (!templateMaterial) {
        templateMaterial = createMaterial();
      }

      if (!templateMaterial || prewarm || prewarmDone) {
        return;
      }

      prewarm = new three.Mesh(geometry, templateMaterial);
      prewarm.position.set(0, -1000, 0);
      prewarm.scale.set(0.001, 0.001, 0.001);
      prewarm.frustumCulled = false;
      prewarm.renderOrder = 29;
      scene.add(prewarm);
      prewarmFrames = 2;

      const gfx = bridge.getGH()?.debug?.gfx;
      if (gfx?.renderer?.compile && gfx?.camera) {
        try {
          gfx.renderer.compile(prewarm, gfx.camera);
        } catch {

        }
      }
    }

    function clear() {
      for (const tracer of tracers) {
        for (const mesh of tracer.meshes) {
          mesh.removeFromParent();
          mesh.material.dispose();
        }
      }

      tracers = [];
    }

    function spawn(origin, endpoint) {
      const three = bridge.getGH()?.three;

      if (!three || !scene || !geometry) {
        return;
      }

      const dx = endpoint.x - origin.x;
      const dy = endpoint.y - origin.y;
      const dz = endpoint.z - origin.z;
      const length = Math.hypot(dx, dy, dz);

      if (length < 0.05) {
        return;
      }

      const direction = new three.Vector3(dx / length, dy / length, dz / length);
      const quaternion = new three.Quaternion().setFromUnitVectors(up, direction);
      const material = templateMaterial ? templateMaterial.clone() : createMaterial();

      if (!material) {
        return;
      }

      const mesh = new three.Mesh(geometry, material);

      mesh.position.copy(origin);
      mesh.quaternion.copy(quaternion);
      mesh.scale.set(0.016, length, 0.016);
      mesh.frustumCulled = false;
      mesh.renderOrder = 30;
      mesh.userData.maxOpacity = 0.95;
      scene.add(mesh);
      tracers.push({ meshes: [mesh], age: 0, hold: 3, fade: 1, life: 4 });
    }

    function rayAabbDistance(origin, direction, actor, maxDistance) {
      const body = actor.actor || actor;
      const parts = Array.isArray(body.hit)
        ? body.hit
        : Array.isArray(actor.hit) ? actor.hit : [];
      let best = maxDistance;

      for (const part of parts) {
        if (!part?.a || !part?.b) {
          continue;
        }

        const hit = bridge.rayAabb(
          origin.x, origin.y, origin.z,
          direction.x, direction.y, direction.z,
          Math.min(part.a.x, part.b.x),
          Math.min(part.a.y, part.b.y),
          Math.min(part.a.z, part.b.z),
          Math.max(part.a.x, part.b.x),
          Math.max(part.a.y, part.b.y),
          Math.max(part.a.z, part.b.z),
          best
        );

        if (hit !== null && hit < best) {
          best = hit;
        }
      }

      if (best === maxDistance) {
        const pos = body.pos || actor.pos;
        const height = Number(body.e?.h) > 0.2 ? Number(body.e.h) : 1.8;

        if (pos) {
          const hit = bridge.rayAabb(
            origin.x, origin.y, origin.z,
            direction.x, direction.y, direction.z,
            pos.x - 0.38, pos.y + 0.05, pos.z - 0.38,
            pos.x + 0.38, pos.y + height, pos.z + 0.38,
            best
          );

          if (hit !== null && hit < best) {
            best = hit;
          }
        }
      }

      return best;
    }

    function impactPoint(origin, direction, maxDistance) {
      let wall = maxDistance;
      const end = {
        x: origin.x + direction.x * maxDistance,
        y: origin.y + direction.y * maxDistance,
        z: origin.z + direction.z * maxDistance
      };

      if (!bridge.worldLineClear(origin, end)) {
        let low = 0;
        let high = maxDistance;

        for (let i = 0; i < 10; i += 1) {
          const mid = (low + high) * 0.5;
          const point = {
            x: origin.x + direction.x * mid,
            y: origin.y + direction.y * mid,
            z: origin.z + direction.z * mid
          };

          if (bridge.worldLineClear(origin, point)) {
            low = mid;
          } else {
            high = mid;
          }
        }

        wall = Math.max(0, low - 0.02);
      }

      let actorHit = wall;
      const context = bridge.getContext();

      if (context) {
        for (const actor of context.actors) {
          if (!actor || actor === context.player || actor.alive === false || actor.isK9) {
            continue;
          }

          const hit = rayAabbDistance(origin, direction, actor, actorHit);

          if (hit < actorHit) {
            actorHit = hit;
          }
        }
      }

      const distance = Math.min(wall, actorHit);
      return {
        x: origin.x + direction.x * distance,
        y: origin.y + direction.y * distance,
        z: origin.z + direction.z * distance
      };
    }

    function update(dt) {
      if (prewarm) {
        prewarmFrames -= 1;

        if (prewarmFrames <= 0) {
          prewarm.removeFromParent();
          prewarm = null;
          prewarmDone = true;
        }
      }

      const step = Math.max(0, Math.min(Number(dt) || 0, 0.05));

      for (let i = tracers.length - 1; i >= 0; i -= 1) {
        const tracer = tracers[i];
        tracer.age += step;

        if (tracer.age >= tracer.life) {
          for (const mesh of tracer.meshes) {
            mesh.removeFromParent();
            mesh.material.dispose();
          }

          tracers.splice(i, 1);
          continue;
        }

        const fade = tracer.age <= tracer.hold
          ? 1
          : Math.max(0, 1 - (tracer.age - tracer.hold) / tracer.fade);

        for (const mesh of tracer.meshes) {
          mesh.material.uniforms.uOpacity.value = mesh.userData.maxOpacity * fade;
        }
      }
    }

    bridge.onConfig('erosclient-tracer', (data) => {
      if (data.type !== 'config') {
        return;
      }

      enabled = Boolean(data.enabled);

      if (Array.isArray(data.color) && data.color.length >= 3) {
        color = data.color.slice(0, 3).map((value) => Math.max(0, Math.min(255, Number(value) || 0)));
      }

      if (Array.isArray(data.color2) && data.color2.length >= 3) {
        color2 = data.color2.slice(0, 3).map((value) => Math.max(0, Math.min(255, Number(value) || 0)));
      }

      if (templateMaterial) {
        templateMaterial.uniforms.uColorA.value.set(color[0] / 255, color[1] / 255, color[2] / 255);
        templateMaterial.uniforms.uColorB.value.set(color2[0] / 255, color2[1] / 255, color2[2] / 255);
      }

      if (!enabled) {
        clear();
      }
    });

    bridge.onCombatFire((actor, eye, direction) => {
      if (!enabled) {
        return null;
      }

      const context = bridge.getContext();

      if (!context || !context.player || actor !== context.player || !context.player.alive) {
        return null;
      }

      installScene();
      installGeometry();
      ensurePrewarm();

      if (!scene || !geometry || !eye || !direction) {
        return null;
      }

      const origin = {
        x: eye.x,
        y: eye.y + 0.04,
        z: eye.z
      };
      const length = Math.hypot(direction.x, direction.y, direction.z);

      if (length < 1e-5) {
        return null;
      }

      const normalized = {
        x: direction.x / length,
        y: direction.y / length,
        z: direction.z / length
      };
      const endpoint = impactPoint(origin, normalized, 120);

      spawn(origin, endpoint);
      return null;
    }, 60);

    bridge.onBeforePlayerUpdate(update, 60);

    bridge.onReset(clear);
    setInterval(ensurePrewarm, 500);
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Visual/BulletTracers.js')}catch(_){};__SX_ERRS.push('SEG@modules/Visual/BulletTracers.js: '+(_e&&_e.message));}

;try{window.__SX_SEGS.push('mods/visual.js')}catch(_){}
