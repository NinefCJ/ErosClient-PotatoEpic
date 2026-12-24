;window.__SXSEG='extension/erosclient-altkey.js';

try{
/* ═══════════════════════════════════════════════════════════════════════════
   erosclient-altkey — 游戏帧内的 Alt 键转发

   问题：UI 层跑在 https://www.bilibili.com/toy/potatoepic*（ISOLATED），
        游戏跑在 https://www.bilibilitoy.com/toy/potatoepic/*（MAIN, all_frames）。
        两者跨源。玩家点进游戏画面后键盘焦点在游戏帧文档里，父页收不到
        keydown，MusicPlayer 的 Alt 唤起在游戏里就按不出来。

   做法：在本帧（MAIN world）抓 keydown/keyup，把「单按 Alt」这一件事用
        postMessage 递给父页，由 UI 层 MusicPlayer 的 message 监听接手。
        只转发不拦截（不 preventDefault），避免影响游戏自己的 Alt 组合。

   消息：{ channel:'erosclient-key', type:'alt', phase:'down'|'other'|'up', t }
        phase='other' 表示 Alt 按下期间又按了别的键 → UI 侧判定为组合键不放行。
   ═══════════════════════════════════════════════════════════════════════════ */
(function(){
  var P=null;
  try{ if(window.parent&&window.parent!==window) P=window.parent; }catch(_){ P=null; }
  if(!P) return;                       // 顶层窗口无需转发，UI 层自己就能收到

  var down=false;

  function post(phase){
    try{ P.postMessage({channel:'erosclient-key',type:'alt',phase:phase,t:Date.now()},'*'); }catch(_){}
  }
  function isAlt(e){
    var k=e&&e.key, c=e&&e.code;
    return k==='Alt'||c==='AltLeft'||c==='AltRight';
  }

  window.addEventListener('keydown',function(e){
    if(isAlt(e)){
      if(!down){ down=true; post('down'); }
      return;
    }
    if(down) post('other');
  },true);

  window.addEventListener('keyup',function(e){
    if(isAlt(e)){ post('up'); down=false; }
  },true);

  window.addEventListener('blur',function(){ down=false; },true);
  try{ window.addEventListener('pagehide',function(){ down=false; },true); }catch(_){}
})();
}catch(_e){try{ if(window.__SX_FAIL&&window.__SX_FAIL.push) window.__SX_FAIL.push('extension/erosclient-altkey.js'); }catch(_){}}
;try{window.__SX_SEGS.push('extension/erosclient-altkey.js')}catch(_){}

;window.__SXSEG='extension/erosclient-deep.js';

/**
 * ErosClient 1.0.0 · 深水包运行时（DeepPack 游戏侧）
 *
 * 设计约束（踩过的坑都写在这）：
 *   1. 一块 canvas 只能有一处 clearRect。多个 step 各自 ctxFrame() 会互相擦掉，
 *      所以这里拆成「逻辑 step」+「唯一绘制 step(deepdraw)」。
 *   2. 不重复实现玩家目标筛选，玩家池走 __erosclientExtra.players(g)；生物走 g.entities。
 *   3. 每个 step 都包 try/catch：单步抛错只停自己，不打断主循环。
 *   4. 所有模块 id 与 modules/Plus/DeepPack.js 的 name 小写严格一致。
 */
(() => {
  'use strict';

  const E = window.__erosclientExtra;

  if (!E || typeof window.__erosclientRegisterStep !== 'function') {
    return;
  }

  const store = E.store;
  const on = E.on;
  const num = E.num;
  const flag = E.flag;
  const dist = E.dist;
  const eyeOf = E.eyeOf;
  const inWorld = E.inWorld;
  const project = E.project;
  const clearLine = E.clearLine;

  const stOf = (k) => store[k] || (store[k] = {});
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  const numOr = (v, d) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : d;
  };

  /* ACF v3 出手闸门：ACF 未装 / 被关掉 / 没就绪时一律放行，保持原行为 */
  function acfGate(ch) {
    try {
      const A = window.__erosclientACF;
      return !A || typeof A.gate !== 'function' || A.gate(ch) !== false;
    } catch (_) {
      return true;
    }
  }

  const acfHit = () => acfGate('hit');
  const acfDig = () => acfGate('dig');
  const acfPlace = () => acfGate('place');

  /* ─────────────────────────────────────────────── canvas + 基础绘制 */

  let cv = null;
  let cx = null;

  function beginFrame() {
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    const dpr = Math.max(0.5, Math.min(window.devicePixelRatio || 1, 2));

    if (cv && cv.isConnected && cx) {
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }

      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx.clearRect(0, 0, w, h);
      return cx;
    }

    if (!document.body) {
      return null;
    }

    cv = document.createElement('canvas');
    cv.id = 'erosclient-deep-hud';
    cv.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:2147482000';
    document.body.appendChild(cv);
    cx = cv.getContext('2d');
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return cx;
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function textAt(ctx, x, y, str, size, alpha, align, color) {
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.font = '600 ' + Math.max(8, Math.round(size)) + 'px Consolas, "Microsoft YaHei", monospace';
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(0,0,0,0.72)';
    ctx.fillText(str, x + 1, y + 1);
    ctx.fillStyle = color || 'rgba(255,255,255,0.95)';
    ctx.fillText(str, x, y);
    ctx.restore();
  }

  function toast(msg, ms) {
    const st = stOf('deepToast');
    st.text = String(msg);
    st.until = nowMs() + (ms || 3500);
  }

  function viewport(g) {
    const c = (g.renderer && g.renderer.canvas) || document.querySelector('canvas');
    const rect = c && c.getBoundingClientRect ? c.getBoundingClientRect() : null;

    return {
      ox: rect ? rect.left : 0,
      oy: rect ? rect.top : 0,
      w: (rect && rect.width) || window.innerWidth || 1280,
      h: (rect && rect.height) || window.innerHeight || 720
    };
  }

  const probe = { x: 0, y: 0 };

  function toScreen(g, point, vp) {
    if (!project(g, point, probe)) {
      return null;
    }

    return [vp.ox + (probe.x * 0.5 + 0.5) * vp.w, vp.oy + (1 - (probe.y * 0.5 + 0.5)) * vp.h];
  }

  /* ───────────────────────────────────────────────────────── 商店 */

  const GEAR = /(helmet|chestplate|leggings|boots|sword|axe|pickaxe|shovel|bow|crossbow|shield|trident|spear)$/;

  function itemDefById(id) {
    try {
      if (typeof ITEMS === 'undefined' || !ITEMS) {
        return null;
      }

      return ITEMS[id] || null;
    } catch (_) {
      return null;
    }
  }

  function itemDefByKey(key) {
    try {
      if (typeof ITEM_KEY === 'undefined' || !ITEM_KEY) {
        return null;
      }

      return itemDefById(ITEM_KEY[key]);
    } catch (_) {
      return null;
    }
  }

  function itemName(key) {
    const def = itemDefByKey(key);
    return (def && def.cn) || key;
  }

  function invCount(p, key) {
    if (!p || !p.inv || !Array.isArray(p.inv.slots)) {
      return 0;
    }

    let id;

    try {
      id = typeof ITEM_KEY !== 'undefined' && ITEM_KEY ? ITEM_KEY[key] : undefined;
    } catch (_) {
      id = undefined;
    }

    if (id === undefined || id === null) {
      return 0;
    }

    let total = 0;

    for (let i = 0; i < p.inv.slots.length; i += 1) {
      const slot = p.inv.slots[i];

      if (slot && slot.count && slot.id === id) {
        total += slot.count;
      }
    }

    return total;
  }

  function wantOffer(o, filter) {
    if (!o || !o.r) {
      return false;
    }

    const key = String(o.r);

    if (filter === 1) {
      return key === 'emerald';
    }

    if (filter === 2) {
      return GEAR.test(key);
    }

    if (filter === 3) {
      const def = itemDefByKey(key);
      return Boolean(def && def.food);
    }

    return true;
  }

  function canAfford(p, o) {
    if (!o) {
      return false;
    }

    if (invCount(p, o.a) < numOr(o.an, 1)) {
      return false;
    }

    if (o.b && invCount(p, o.b) < numOr(o.bn, 1)) {
      return false;
    }

    return true;
  }

  function stepAutoTrade(g) {
    // 注意：交易界面打开时 inWorld() 为 false，所以这里不能过 inWorld 闸门
    if (!on('autotrade')) {
      return;
    }

    const scr = g.ui && g.ui.screen;

    if (!scr || typeof scr.trade !== 'function' || typeof scr.pick !== 'function' || !scr.v) {
      return;
    }

    if (typeof scr.v.offers !== 'function') {
      return;
    }

    const st = stOf('autotrade');
    const now = nowMs();

    if (now < numOr(st.next, 0)) {
      return;
    }

    if (scr !== st.scr) {
      st.scr = scr;
      st.done = 0;
    }

    const max = Math.max(1, Math.round(num('autotrade', 'max', 20)));

    if ((st.done || 0) >= max) {
      return;
    }

    const filter = Math.round(num('autotrade', 'filter', 0));
    const minUses = Math.round(num('autotrade', 'minUses', 1));
    const afford = flag('autotrade', 'afford', true);
    const dry = flag('autotrade', 'dry', false);
    const offers = scr.v.offers() || [];
    let pickIdx = -1;

    for (let i = 0; i < offers.length; i += 1) {
      const o = offers[i];

      if (!o || (o.used || 0) >= numOr(o.uses, 1)) {
        continue;
      }

      if (numOr(o.uses, 1) - (o.used || 0) < minUses) {
        continue;
      }

      if (!wantOffer(o, filter)) {
        continue;
      }

      if (afford && !canAfford(g.player, o)) {
        continue;
      }

      pickIdx = i;
      break;
    }

    if (pickIdx < 0) {
      if (flag('autotrade', 'close', false) && g.ui && typeof g.ui.close === 'function') {
        g.ui.close();
        toast('AutoTrade：没有可成交的报价，已关闭界面');
      }
      return;
    }

    const offer = offers[pickIdx];
    const label = itemName(offer.r) + ' ×' + numOr(offer.rn, 1);

    if (dry) {
      toast('AutoTrade(dry)：' + label + ' ← ' + itemName(offer.a) + '×' + numOr(offer.an, 1)
        + (offer.b ? ' + ' + itemName(offer.b) + '×' + numOr(offer.bn, 1) : ''));
      st.next = now + 900;
      return;
    }

    if (scr.sel !== pickIdx) {
      scr.pick(pickIdx);
    }

    if (typeof scr.update === 'function') {
      scr.update();
    }

    if (!scr.out) {
      // pick() 已经把材料挪进付款格：立刻再 pick 一次让它还回去，避免背包被"吃掉"
      scr.pick(pickIdx);
      st.next = now + 800;
      return;
    }

    scr.trade();
    st.done = (st.done || 0) + 1;
    st.next = now + Math.max(60, num('autotrade', 'interval', 260));
    toast('AutoTrade：' + label + '（' + st.done + '/' + max + '）', 1400);
  }

  /* ───────────────────────────────────────────────────────── 签到 */

  function stepAutoCheckin(g) {
    if (!on('autocheckin')) {
      return;
    }

    const st = stOf('autocheckin');
    const now = Date.now();

    if (st.busy) {
      return;
    }

    if (!st.next) {
      st.next = now + 8000;
      return;
    }

    if (now < st.next) {
      return;
    }

    if (!flag('autocheckin', 'claim', true)) {
      st.next = now + 3600e3;
      return;
    }

    let acc = null;

    try {
      acc = typeof Account !== 'undefined' ? Account : null;
    } catch (_) {
      acc = null;
    }

    if (!acc || typeof acc.api !== 'function' || !acc.loggedIn) {
      st.next = now + 5 * 60e3;
      return;
    }

    st.busy = true;

    Promise.resolve(acc.api('/api/account/checkin/claim', {})).then((res) => {
      const msg = (res && (res.reward || res.message)) || 'ok';
      st.last = msg;
      st.okAt = Date.now();

      if (flag('autocheckin', 'notify', true)) {
        toast('签到：' + msg, 5000);
      }

      try {
        if (typeof Checkin !== 'undefined' && Checkin && typeof Checkin.load === 'function' && g) {
          Checkin.load(g, true);
        }
      } catch (_) {}

      st.next = Date.now() + Math.max(1, num('autocheckin', 'interval', 6)) * 3600e3;
    }).catch((err) => {
      st.last = 'err:' + ((err && (err.message || err.code)) || 'unknown');
      st.next = Date.now() + Math.max(5, num('autocheckin', 'retry', 30)) * 60e3;
    }).then(() => {
      st.busy = false;
    });
  }

  /* ───────────────────────────────────────────────────────── 生物 */

  const HOSTILE = new Set([
    'zombie', 'husk', 'drowned', 'skeleton', 'stray', 'bogged', 'wither_skeleton', 'zombie_villager',
    'creeper', 'spider', 'cave_spider', 'silverfish', 'endermite', 'slime', 'magma_cube',
    'enderman', 'witch', 'blaze', 'ghast', 'guardian', 'elder_guardian', 'shulker', 'phantom',
    'pillager', 'vindicator', 'evoker', 'ravager', 'vex', 'hoglin', 'zoglin', 'piglin', 'piglin_brute',
    'wither', 'warden', 'breeze', 'zombified_piglin'
  ]);

  function isPlayerEntity(e) {
    try {
      return E.isPlayer ? Boolean(E.isPlayer(e)) : Boolean(e && e.isPlayer);
    } catch (_) {
      return false;
    }
  }

  function isItemEntity(e) {
    try {
      return typeof ItemEntity === 'function' && e instanceof ItemEntity;
    } catch (_) {
      return false;
    }
  }

  function isMob(e, hostileOnly) {
    if (!e || !e.pos || e.dead || e.deathTime > 0) {
      return false;
    }

    if (isPlayerEntity(e) || isItemEntity(e)) {
      return false;
    }

    if (typeof e.health !== 'number' || e.health <= 0) {
      return false;
    }

    const type = String(e.type || e.kind || '');

    if (!type) {
      return false;
    }

    if (type === 'item' || type === 'arrow' || type === 'xp' || type === 'experience_orb') {
      return false;
    }

    return hostileOnly ? HOSTILE.has(type) : true;
  }

  function stepMobAura(g, dt) {
    if (!on('mobaura') || !inWorld(g)) {
      return;
    }

    const p = g.player;

    if (!p || p.dead || p.deathTime > 0 || !p.pos) {
      return;
    }

    const st = stOf('mobaura');
    const now = nowMs();
    const cps = Math.max(1, num('mobaura', 'cps', 6));

    if (now - numOr(st.at, 0) < 1000 / cps) {
      return;
    }

    const range = Math.max(1, num('mobaura', 'range', 4.5));
    const walls = flag('mobaura', 'walls', false);
    const hostile = flag('mobaura', 'hostile', true);
    const maxHp = num('mobaura', 'maxHp', 0);
    const max = Math.max(1, Math.round(num('mobaura', 'maxTargets', 1)));
    const eye = eyeOf(p);
    const pool = g.entities || [];
    const list = [];

    for (let i = 0; i < pool.length; i += 1) {
      const e = pool[i];

      if (!isMob(e, hostile)) {
        continue;
      }

      if (maxHp > 0 && e.health > maxHp) {
        continue;
      }

      const d = dist(e.pos, p.pos);

      if (d > range) {
        continue;
      }

      const h = numOr(e.h, 1.8);
      const aim = [e.pos[0], e.pos[1] + h * 0.8, e.pos[2]];

      if (!walls && !clearLine(g, eye, aim)) {
        continue;
      }

      list.push({ e, d, aim });
    }

    if (!list.length) {
      return;
    }

    list.sort((a, b) => a.d - b.d);

    if (flag('mobaura', 'rotate', true) && typeof E.aimTowards === 'function') {
      E.aimTowards(p, list[0].aim, 32, dt, 45);
    }

    const dmg = num('mobaura', 'damage', 3);
    const knockFrom = [p.pos[0], p.pos[2]];
    let hits = 0;

    for (let i = 0; i < list.length && hits < max; i += 1) {
      const e = list[i].e;

      // ACF v3 出手闸门：和玩家 Aura / AimBot 共用同一令牌桶，别各打各的把总频率顶超
      if (!acfHit()) {
        break;
      }

      try {
        if (typeof e.hurt === 'function'
          && e.hurt(dmg, { type: 'player', attacker: p, player: p, knockFrom, knock: 0.4, hop: true })) {
          hits += 1;
        }
      } catch (_) {}
    }

    if (hits > 0) {
      st.at = now;

      try {
        if (typeof p.swing === 'function') {
          p.swing();
        }
      } catch (_) {}
    }
  }

  /* ───────────────────────────────────────────────────────── 矿脉 */

  let oreIds = null;
  let oreNames = null;

  function buildOreTables() {
    if (oreIds) {
      return;
    }

    oreIds = { all: new Set(), valuable: new Set(), diamond: new Set() };
    oreNames = {};

    let table = null;

    try {
      table = typeof BLOCKS !== 'undefined' ? BLOCKS : null;
    } catch (_) {
      table = null;
    }

    if (!table) {
      return;
    }

    for (let id = 0; id < table.length; id += 1) {
      const def = table[id];

      if (!def || !def.key) {
        continue;
      }

      const key = String(def.key);

      if (!/_ore$/.test(key) && key !== 'ancient_debris') {
        continue;
      }

      oreIds.all.add(id);
      oreNames[id] = def.cn || key;

      if (/diamond_ore$/.test(key)) {
        oreIds.diamond.add(id);
        oreIds.valuable.add(id);
      } else if (/emerald_ore$|gold_ore$|lapis_ore$|ancient_debris$|iron_ore$|copper_ore$|redstone_ore$/.test(key)) {
        oreIds.valuable.add(id);
      }
    }
  }

  function stepOreScan(g) {
    if (!on('orescanner') || !inWorld(g)) {
      return;
    }

    const p = g.player;

    if (!p || !p.pos || !g.world || typeof g.world.getBlock !== 'function') {
      return;
    }

    buildOreTables();

    if (!oreIds || oreIds.all.size === 0) {
      return;
    }

    const mode = Math.round(num('orescanner', 'ores', 0));
    const set = mode === 2 ? oreIds.diamond : mode === 1 ? oreIds.all : oreIds.valuable;
    const radius = Math.max(1, Math.round(num('orescanner', 'radius', 14)));
    const depth = Math.max(1, Math.round(num('orescanner', 'depth', 16)));
    const budget = Math.max(200, Math.round(num('orescanner', 'budget', 3000)));
    const st = stOf('orescanner');
    const ex = radius * 2 + 1;
    const ey = depth * 2 + 1;
    const total = ex * ey * ex;

    if (st.dim !== total) {
      st.dim = total;
      st.cursor = 0;
      st.found = new Map();
      st.list = [];
    }

    const baseX = Math.floor(p.pos[0]);
    const baseY = Math.floor(p.pos[1] + 1);
    const baseZ = Math.floor(p.pos[2]);
    let scanned = 0;

    while (scanned < budget && numOr(st.cursor, 0) < total) {
      const idx = st.cursor;
      st.cursor += 1;
      scanned += 1;

      const dx = (idx % ex) - radius;
      const dz = (Math.floor(idx / ex) % ex) - radius;
      const dy = (Math.floor(idx / (ex * ex)) % ey) - depth;
      const x = baseX + dx;
      const y = baseY + dy;
      const z = baseZ + dz;

      let id = 0;

      try {
        id = g.world.getBlock(x, y, z);
      } catch (_) {
        id = 0;
      }

      if (set.has(id)) {
        st.found.set(x + ',' + y + ',' + z, { x, y, z, id });
      }
    }

    if (numOr(st.cursor, 0) >= total) {
      st.list = Array.from(st.found.values());
      st.found = new Map();
      st.cursor = 0;
      st.cycleAt = nowMs();
    }
  }

  /* ───────────────────────────────────────────────────────── 物品 */

  const ARMOR_NAMES = ['头盔', '胸甲', '护腿', '靴子'];

  function stackInfo(stack) {
    const def = itemDefById(stack.id);

    if (!def) {
      return null;
    }

    const dura = numOr(def.durability, 0);
    const dmg = numOr(stack.dmg, 0);
    const left = dura > 0 ? Math.max(0, dura - dmg) : 0;

    return {
      name: def.cn || def.key || String(stack.id),
      count: numOr(stack.count, 1),
      dura,
      left,
      ratio: dura > 0 ? clamp(left / dura, 0, 1) : 1,
      ench: Array.isArray(stack.e) ? stack.e : []
    };
  }

  function enchName(key) {
    try {
      if (typeof ENCH !== 'undefined' && ENCH && ENCH[key]) {
        return ENCH[key].cn || ENCH[key].key || key;
      }
    } catch (_) {}

    return key;
  }

  /* ───────────────────────────────────────────────────── 唯一绘制步 */

  function drawToast(ctx) {
    const st = store.deepToast;

    if (!st || !st.text || nowMs() > st.until) {
      return;
    }

    const left = nowMs() - (st.until - 3500);
    const alpha = clamp(1 - Math.max(0, left - 2800) / 700, 0, 1);
    const w = Math.min(560, Math.max(180, String(st.text).length * 8.2 + 28));
    const ww = window.innerWidth || 1280;
    const hh = window.innerHeight || 720;

    ctx.save();
    ctx.globalAlpha = alpha;
    roundRect(ctx, ww / 2 - w / 2, hh - 98, w, 26, 6);
    ctx.fillStyle = 'rgba(10,12,16,0.84)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,200,255,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    textAt(ctx, ww / 2, hh - 92, st.text, 12, alpha, 'center', 'rgba(190,225,255,0.98)');
  }

  function drawOres(g, ctx) {
    if (!on('orescanner')) {
      return;
    }

    const st = store.orescanner;
    const list = (st && st.list) || [];

    if (!list.length) {
      return;
    }

    const p = g.player;
    const vp = viewport(g);
    const style = Math.round(num('orescanner', 'style', 0));
    const maxLabels = Math.max(4, Math.round(num('orescanner', 'max', 40)));
    const scale = clamp(num('orescanner', 'scale', 1), 0.6, 3);
    const showDist = flag('orescanner', 'dist', true);
    const mode = Math.round(num('orescanner', 'ores', 0));
    const radius = num('orescanner', 'radius', 14);
    const depth = num('orescanner', 'depth', 16);
    const rows = [];

    for (let i = 0; i < list.length; i += 1) {
      const o = list[i];
      const center = [o.x + 0.5, o.y + 0.5, o.z + 0.5];
      const d = dist(center, p.pos);

      if (d > radius * 1.7 + depth) {
        continue;
      }

      const scr = toScreen(g, center, vp);

      if (!scr) {
        continue;
      }

      rows.push({ o, d, sx: scr[0], sy: scr[1] });
    }

    rows.sort((a, b) => a.d - b.d);

    for (let i = 0; i < rows.length && i < maxLabels; i += 1) {
      const row = rows[i];
      const nm = oreNames[row.o.id] || 'ore';
      const color = mode === 2 || /钻石|diamond/.test(nm) ? 'rgba(120,235,255,0.95)'
        : /绿宝石|emerald/.test(nm) ? 'rgba(120,255,170,0.95)'
          : 'rgba(255,205,120,0.9)';
      const label = nm + (showDist ? ' ' + row.d.toFixed(0) + 'm' : '');

      if (style === 1) {
        const w = 10 * scale;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.strokeRect(row.sx - w / 2, row.sy - w / 2, w, w);
        ctx.restore();
        textAt(ctx, row.sx + w / 2 + 3, row.sy - w / 2, label, 10 * scale, 0.9, 'left', color);
      } else if (style === 2) {
        ctx.save();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(row.sx, row.sy, 2.2 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        textAt(ctx, row.sx, row.sy, label, 10 * scale, 0.92, 'center', color);
      }
    }
  }

  function drawItem(g, ctx) {
    if (!on('iteminfo')) {
      return;
    }

    const p = g.player;

    if (!p || !p.inv || !Array.isArray(p.inv.slots)) {
      return;
    }

    const held = p.inv.slots[numOr(p.inv.sel, 0)];
    const info = held && held.count ? stackInfo(held) : null;
    const scale = clamp(num('iteminfo', 'scale', 1), 0.6, 2.4);
    const ww = window.innerWidth || 1280;
    const hh = window.innerHeight || 720;
    const anchor = Math.round(num('iteminfo', 'anchor', 0));
    const mx = Math.max(0, num('iteminfo', 'x', 14));
    const my = Math.max(0, num('iteminfo', 'y', 74));
    const showDura = flag('iteminfo', 'dura', true);
    const showEnch = flag('iteminfo', 'ench', true);
    const showArmor = flag('iteminfo', 'armor', true);
    const bg = flag('iteminfo', 'bg', true);

    const lines = [];
    let title = '空手';

    if (info) {
      title = info.name + (info.count > 1 ? ' ×' + info.count : '');

      if (showDura && info.dura > 0) {
        lines.push({ text: '耐久 ' + info.left + '/' + info.dura, ratio: info.ratio, dura: true });
      }

      if (showEnch && info.ench.length) {
        for (let i = 0; i < info.ench.length && i < 6; i += 1) {
          const row = info.ench[i];
          const k = Array.isArray(row) ? row[0] : (row && row.key);
          const lv = Array.isArray(row) ? row[1] : (row && row.lvl);

          if (!k) {
            continue;
          }

          lines.push({ text: enchName(k) + (lv > 1 ? ' Lv' + lv : '') });
        }
      }
    }

    const armor = [];

    if (showArmor) {
      for (let i = 0; i < 4; i += 1) {
        const st = p.inv.slots[36 + i];
        armor.push({ label: ARMOR_NAMES[i], info: st && st.count ? stackInfo(st) : null });
      }
    }

    const lineH = 13 * scale;
    const W = 178 * scale;
    const H = (info ? 30 : 22) * scale + lines.length * lineH + (showArmor ? 4 * lineH + 6 : 0);
    const x = anchor === 1 || anchor === 3 ? ww - W - mx : mx;
    const y = anchor === 2 || anchor === 3 ? hh - H - my : my;

    if (bg) {
      ctx.save();
      roundRect(ctx, x, y, W, H, 5 * scale);
      ctx.fillStyle = 'rgba(9,10,13,0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    textAt(ctx, x + 7 * scale, y + 5 * scale, title, 12 * scale, 0.96, 'left',
      info ? 'rgba(255,255,255,0.96)' : 'rgba(170,175,190,0.8)');

    let cy = y + 21 * scale;

    for (let i = 0; i < lines.length; i += 1) {
      const ln = lines[i];

      if (ln.dura) {
        const barW = W - 14 * scale;
        const barH = 4 * scale;
        ctx.save();
        roundRect(ctx, x + 7 * scale, cy, barW, barH, barH / 2);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fill();
        roundRect(ctx, x + 7 * scale, cy, barW * clamp(ln.ratio, 0, 1), barH, barH / 2);
        ctx.fillStyle = ln.ratio > 0.5 ? 'rgba(124,255,158,0.9)'
          : ln.ratio > 0.22 ? 'rgba(255,206,92,0.92)' : 'rgba(255,92,92,0.94)';
        ctx.fill();
        ctx.restore();
        textAt(ctx, x + W - 7 * scale, cy - 8 * scale, ln.text, 9 * scale, 0.72, 'right', 'rgba(200,205,215,0.9)');
        cy += lineH + 4 * scale;
      } else {
        textAt(ctx, x + 7 * scale, cy, ln.text, 10 * scale, 0.82, 'left', 'rgba(150,220,255,0.92)');
        cy += lineH;
      }
    }

    if (!showArmor) {
      return;
    }

    cy += 2 * scale;

    for (let i = 0; i < armor.length; i += 1) {
      const row = armor[i];
      const sinfo = row.info;

      if (!sinfo) {
        textAt(ctx, x + 7 * scale, cy, row.label + ' —', 9 * scale, 0.42, 'left', 'rgba(190,195,205,0.55)');
      } else if (sinfo.dura > 0) {
        textAt(ctx, x + 7 * scale, cy, row.label, 9 * scale, 0.7, 'left', 'rgba(190,195,205,0.8)');
        const trackW = W - 52 * scale;
        ctx.save();
        roundRect(ctx, x + 42 * scale, cy + 1.5 * scale, trackW, 3 * scale, 1.5 * scale);
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        ctx.fill();
        roundRect(ctx, x + 42 * scale, cy + 1.5 * scale, trackW * clamp(sinfo.ratio, 0, 1), 3 * scale, 1.5 * scale);
        ctx.fillStyle = sinfo.ratio > 0.5 ? 'rgba(124,255,158,0.85)'
          : sinfo.ratio > 0.22 ? 'rgba(255,206,92,0.88)' : 'rgba(255,92,92,0.9)';
        ctx.fill();
        ctx.restore();
      } else {
        textAt(ctx, x + 7 * scale, cy, row.label + ' ✓', 9 * scale, 0.6, 'left', 'rgba(150,220,255,0.85)');
      }

      cy += lineH;
    }
  }

  function drawDeath(g, ctx) {
    if (!on('deathmarker')) {
      return;
    }

    const st = store.deathmarker;

    if (!st || !st.pos) {
      return;
    }

    const p = g.player;
    const d = dist(st.pos, p.pos);
    const vp = viewport(g);
    const scr = toScreen(g, [st.pos[0], st.pos[1] + 1.2, st.pos[2]], vp);

    if (scr) {
      const sx = scr[0];
      const sy = scr[1];

      ctx.save();
      ctx.fillStyle = 'rgba(255,92,92,0.92)';
      ctx.beginPath();
      ctx.moveTo(sx, sy - 6);
      ctx.lineTo(sx + 6, sy);
      ctx.lineTo(sx, sy + 6);
      ctx.lineTo(sx - 6, sy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      if (flag('deathmarker', 'dist', true)) {
        textAt(ctx, sx, sy + 9, '死亡点 ' + d.toFixed(0) + 'm', 10, 0.9, 'center', 'rgba(255,150,150,0.95)');
      }

      return;
    }

    if (!flag('deathmarker', 'arrow', true)) {
      return;
    }

    const ww = window.innerWidth || 1280;
    const hh = window.innerHeight || 720;
    const cxs = vp.ox + vp.w / 2;
    const cys = vp.oy + vp.h / 2;
    const ang = Math.atan2(st.pos[2] - p.pos[2], st.pos[0] - p.pos[0]);
    const r = Math.min(vp.w, vp.h) * 0.36;
    const ax = cxs + Math.cos(ang) * r;
    const ay = cys + Math.sin(ang) * r;

    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang);
    ctx.fillStyle = 'rgba(255,92,92,0.85)';
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-6, 6);
    ctx.lineTo(-6, -6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    if (flag('deathmarker', 'dist', true)) {
      textAt(ctx, clamp(ax, 40, ww - 40), clamp(ay - 16, 16, hh - 20), d.toFixed(0) + 'm', 10, 0.8, 'center', 'rgba(255,150,150,0.9)');
    }
  }

  /* ───────────────────────────────────────────── 容器搬运 / 整理 / 穿甲
   *
   * 这三个都走游戏自己的 ContainerScreen 路径，不直接改 p.inv.slots：
   *   - quickMove 就是 shift-click 的实现，联机会经 changed() 正常同步；
   *   - sortNow 就是界面上那个「整理」按钮；
   *   - 只有 AutoEquip 的「升级换甲」必须直接写槽位（原版没有这个操作），
   *     所以它只在 !g.net 时开，联机一律跳过，避免背包脱同步。
   */

  function containerScreen(g) {
    const scr = g && g.ui && g.ui.screen;

    if (!scr || !Array.isArray(scr.slots) || !scr.slots.length) {
      return null;
    }

    if (typeof scr.quickMove !== 'function') {
      return null;
    }

    return scr;
  }

  function slotStack(s) {
    try {
      return s && typeof s.get === 'function' ? s.get() : null;
    } catch (_) {
      return null;
    }
  }

  function stackLabel(stack) {
    if (!stack) {
      return '?';
    }

    const def = itemDefById(stack.id);

    return ((def && def.cn) || ('#' + stack.id)) + (stack.count > 1 ? ' ×' + stack.count : '');
  }

  function syncScreen(scr) {
    if (scr && typeof scr.changed === 'function') {
      try {
        scr.changed();
      } catch (_) {}
    }
  }

  function stepChestSteal(g) {
    if (!on('cheststealer')) {
      return;
    }

    const scr = containerScreen(g);

    if (!scr) {
      return;
    }

    const list = scr.slots;
    const wantOutput = flag('cheststealer', 'output', false);
    const minCount = Math.max(1, Math.round(num('cheststealer', 'minCount', 1)));
    const st = stOf('cheststealer');
    const now = nowMs();

    // 容器侧槽位：group === 'container'（箱子/末影箱/漏斗），外加可选的结果格
    let pick = null;

    for (let i = 0; i < list.length; i += 1) {
      const s = list[i];

      if (!s || s.group !== 'container') {
        continue;
      }

      const stack = slotStack(s);

      if (!stack) {
        continue;
      }

      if (wantOutput && s.output) {
        pick = s;

        break;
      }

      if (!s.output && (stack.count || 1) >= minCount) {
        pick = s;

        break;
      }
    }

    if (!pick) {
      const done = (st.done || 0) > 0;

      st.done = 0;

      if (done && flag('cheststealer', 'close', false) && g.ui && typeof g.ui.close === 'function') {
        g.ui.close();
        toast('ChestStealer：容器已搬空，界面已关闭');
      }

      return;
    }

    if (now < numOr(st.next, 0)) {
      return;
    }

    if (scr !== st.scr) {
      st.scr = scr;
      st.done = 0;
    }

    const max = Math.max(1, Math.round(num('cheststealer', 'max', 36)));

    if ((st.done || 0) >= max) {
      return;
    }

    const stack = slotStack(pick);

    try {
      if (pick.output) {
        // takeOutput 需要一个带 .cursor 的 UI 上下文；第三个参数 true 走「一直取到满」分支
        scr.takeOutput({ cursor: null }, pick, true);
      } else {
        scr.quickMove(pick);
      }
    } catch (_) {
      return;
    }

    syncScreen(scr);
    st.done = (st.done || 0) + 1;
    st.next = now + Math.max(30, Math.round(num('cheststealer', 'interval', 90)));

    if (flag('cheststealer', 'notify', false)) {
      toast('ChestStealer：' + stackLabel(stack) + '（' + st.done + '/' + max + '）', 1200);
    }
  }

  function stepAutoSort(g) {
    if (!on('autosort')) {
      return;
    }

    const scr = containerScreen(g);

    if (!scr || typeof scr.sortNow !== 'function') {
      return;
    }

    const st = stOf('autosort');
    const now = nowMs();

    if (scr !== st.scr) {
      st.scr = scr;
      st.opened = false;
      st.next = 0;
    }

    const run = () => {
      try {
        scr.sortNow();
      } catch (_) {
        return;
      }

      if (flag('autosort', 'notify', false)) {
        toast('AutoSort：已整理', 1200);
      }
    };

    if (!st.opened) {
      st.opened = true;

      if (flag('autosort', 'onOpen', true)) {
        run();

        return;
      }
    }

    const iv = Math.max(0, Math.round(num('autosort', 'interval', 0)));

    if (iv > 0 && now >= numOr(st.next, 0)) {
      run();
      st.next = now + iv;
    }
  }

  /* 护甲评分：护甲点数为主，韧性作小数位，同分时耐久高的赢 */
  function armorScore(stack) {
    const def = stack ? itemDefById(stack.id) : null;
    const ar = def && def.armor;

    if (!ar || !ar.slot && ar.slot !== 0) {
      return -1;
    }

    const points = numOr(ar.points, 0);
    const tough = numOr(ar.tough, 0);
    const left = def.durability ? Math.max(0, def.durability - numOr(stack.dmg, 0)) : 1;

    return points * 1000 + tough * 10 + Math.min(left, 9) / 10;
  }

  function stepAutoEquip(g) {
    if (!on('autoequip')) {
      return;
    }

    const scr = containerScreen(g);
    const p = g.player;

    if (!scr || !p || !p.inv || !Array.isArray(p.inv.slots)) {
      return;
    }

    // 只认带 armorSlot 的界面（背包/工作台），否则玩家槽拿不到索引
    const armorSlots = [];
    const bagSlots = [];

    for (let i = 0; i < scr.slots.length; i += 1) {
      const s = scr.slots[i];

      if (!s || s.output) {
        continue;
      }

      if (typeof s.armorSlot === 'number') {
        armorSlots.push(s);
      } else if (s.group === 'main' || s.group === 'hotbar') {
        bagSlots.push(s);
      }
    }

    if (!armorSlots.length) {
      return;
    }

    const st = stOf('autoequip');
    const now = nowMs();

    if (now < numOr(st.next, 0)) {
      return;
    }

    st.next = now + Math.max(100, Math.round(num('autoequip', 'interval', 400)));

    const notify = flag('autoequip', 'notify', false);
    const doFill = flag('autoequip', 'fill', true);
    const doUpgrade = flag('autoequip', 'upgrade', false) && !g.net;

    for (let t = 0; t < armorSlots.length; t += 1) {
      const slot = armorSlots[t];
      const cur = slotStack(slot);

      if (!cur && doFill) {
        // 空槽：找一个同部位候选，走 quickMove（原版 shift-click 会自动进护甲槽）
        let cand = null;

        for (let i = 0; i < bagSlots.length; i += 1) {
          const stack = slotStack(bagSlots[i]);
          const def = stack ? itemDefById(stack.id) : null;

          if (def && def.armor && def.armor.slot === slot.armorSlot) {
            cand = bagSlots[i];

            break;
          }
        }

        if (!cand) {
          continue;
        }

        const stack = slotStack(cand);

        try {
          scr.quickMove(cand);
        } catch (_) {
          continue;
        }

        syncScreen(scr);

        if (notify) {
          toast('AutoEquip：装备 ' + stackLabel(stack), 1400);
        }

        return;
      }

      if (cur && doUpgrade) {
        const curScore = armorScore(cur);
        let best = null;
        let bestScore = curScore;

        for (let i = 0; i < bagSlots.length; i += 1) {
          const stack = slotStack(bagSlots[i]);
          const def = stack ? itemDefById(stack.id) : null;

          if (!def || !def.armor || def.armor.slot !== slot.armorSlot) {
            continue;
          }

          const score = armorScore(stack);

          if (score > bestScore) {
            best = bagSlots[i];
            bestScore = score;
          }
        }

        if (!best) {
          continue;
        }

        const next = slotStack(best);

        try {
          slot.set(next);
          best.set(cur);
        } catch (_) {
          continue;
        }

        syncScreen(scr);

        if (notify) {
          toast('AutoEquip：升级 ' + stackLabel(next), 1600);
        }

        return;
      }
    }
  }

  /* ─────────────────────────────────────────── 暴力挖掘 / 自动垫脚（单机）
   *
   * 这两个是"暴力"模块，但必须限定在单机/本地房间：
   *   - 联机下客户端 g.breakBlock() 只改本地世界，服务端不认，等于自欺欺人；
   *   - g.netBreak() 是"别人挖方块"的视觉广播，不是自己挖，用了会脱同步；
   *   - 放置走 placeAt 也一样，联机需要 use 包带 block pos，绕过去就是脱同步。
   * 所以联机环境直接不动作并提示一次，避免"看起来在挖其实没挖"。
   */

  function soloOnly(g, id, label) {
    if (g && (g.net || g.p2pGuest)) {
      const st = stOf(id);

      if (!st.warned) {
        st.warned = 1;
        toast(label + '：联机环境已禁用（客户端改动服务端不认，只会脱同步）');
      }

      return false;
    }

    return true;
  }

  function fluidSet() {
    try {
      return typeof IS_FLUID !== 'undefined' && IS_FLUID ? IS_FLUID : null;
    } catch (_) {
      return null;
    }
  }

  let nukerKey = '';
  let nukerOffsets = [];

  function nukerShape(radius, shape) {
    const r = Math.max(1, Math.round(radius));
    const key = r + ':' + shape;

    if (key === nukerKey) {
      return nukerOffsets;
    }

    const out = [];

    for (let dx = -r; dx <= r; dx += 1) {
      for (let dy = -r; dy <= r; dy += 1) {
        for (let dz = -r; dz <= r; dz += 1) {
          if (shape === 2 && dy !== -1) {
            continue;
          }

          if (shape === 0 && dx * dx + dy * dy + dz * dz > r * r) {
            continue;
          }

          out.push([dx, dy, dz]);
        }
      }
    }

    // 由近到远：先挖脚下的，视觉上更像人挖
    out.sort((a, b) => (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) - (b[0] * b[0] + b[1] * b[1] + b[2] * b[2]));

    nukerKey = key;
    nukerOffsets = out;

    return out;
  }

  function stepNuker(g) {
    if (!on('nuker') || !inWorld(g)) {
      return;
    }

    if (!soloOnly(g, 'nuker', 'Nuker')) {
      return;
    }

    const p = g.player;
    const w = g.world;

    if (!p || !p.pos || !w || typeof w.getBlock !== 'function' || typeof g.breakBlock !== 'function') {
      return;
    }

    const radius = Math.max(1, Math.round(num('nuker', 'radius', 3)));
    const budget = Math.max(1, Math.round(num('nuker', 'budget', 6)));
    const shape = Math.round(num('nuker', 'shape', 0));
    const instant = flag('nuker', 'instant', false);
    const oresOnly = flag('nuker', 'ores', false);
    const allowFluid = flag('nuker', 'fluids', false);
    const fluids = allowFluid ? null : fluidSet();
    const list = nukerShape(radius, shape);
    const st = stOf('nuker');

    const cx = Math.floor(p.pos[0]);
    const cy = Math.floor(p.pos[1]);
    const cz = Math.floor(p.pos[2]);

    let broke = 0;
    let cursor = Math.max(0, st.cursor | 0) % Math.max(1, list.length);

    for (let n = 0; n < list.length && broke < budget; n += 1) {
      const off = list[(cursor + n) % list.length];
      const x = cx + off[0];
      const y = cy + off[1];
      const z = cz + off[2];

      let id = 0;

      try {
        id = w.getBlock(x, y, z);
      } catch (_) {
        continue;
      }

      if (!id) {
        continue;
      }

      if (fluids && fluids[id]) {
        continue;
      }

      let def = null;

      try {
        def = typeof BLOCKS !== 'undefined' && BLOCKS ? BLOCKS[id] : null;
      } catch (_) {
        def = null;
      }

      if (!def || (Number(def.hardness) < 0)) {
        continue;
      }

      if (oresOnly && !(/_ore$/.test(def.key || '') || def.key === 'ancient_debris')) {
        continue;
      }

      // 每挖一块都要过闸门：ACF 没装时 gate 恒真，行为等同裸调
      if (!acfDig()) {
        break;
      }

      try {
        g.breakBlock(x, y, z, instant, true);
        broke += 1;
      } catch (_) {}
    }

    st.cursor = (cursor + Math.max(1, broke)) % Math.max(1, list.length);

    if (broke > 0) {
      st.done = (st.done || 0) + broke;
    }
  }

  function stepScaffold(g) {
    if (!on('scaffold') || !inWorld(g)) {
      return;
    }

    if (!soloOnly(g, 'scaffold', 'Scaffold')) {
      return;
    }

    const p = g.player;

    if (!p || !p.pos) {
      return;
    }

    const st = stOf('scaffold');
    const now = nowMs();

    if (now < numOr(st.next, 0)) {
      return;
    }

    if (flag('scaffold', 'falling', true)) {
      const onGround = p.onGround === true || p.ground === true;

      if (onGround) {
        return;
      }
    }

    const inv = p.inv;

    if (!inv || !Array.isArray(inv.slots)) {
      return;
    }

    const stack = inv.slots[typeof inv.sel === 'number' ? inv.sel : 0];

    if (!stack || !stack.id) {
      return;
    }

    let item = null;
    let bid = null;

    try {
      item = typeof ITEMS !== 'undefined' && ITEMS ? ITEMS[stack.id] : null;
      bid = item && typeof BID !== 'undefined' && BID ? BID[item.key] : null;
    } catch (_) {
      bid = null;
    }

    // 手上不是方块就别动：BID 只收录能当方块放的物品
    if (!item || bid === null || bid === undefined) {
      return;
    }

    const w = g.world;

    if (!w || typeof w.getBlock !== 'function' || typeof g.placeAt !== 'function') {
      return;
    }

    const bx = Math.floor(p.pos[0]);
    const bz = Math.floor(p.pos[2]);
    const reach = Math.max(1, Math.round(num('scaffold', 'reach', 3)));

    for (let d = 1; d <= reach; d += 1) {
      const by = Math.floor(p.pos[1]) - d;

      let cur = 0;

      try {
        cur = w.getBlock(bx, by, bz);
      } catch (_) {
        return;
      }

      if (cur) {
        // 下面已经有方块撑着，这一格往上都不用补
        return;
      }

      if (!acfPlace()) {
        return;
      }

      try {
        g.placeAt(bx, by, bz, bid, 0, stack, false);
      } catch (_) {
        return;
      }

      st.next = now + Math.max(40, Math.round(num('scaffold', 'delay', 120)));
      st.placed = (st.placed || 0) + 1;

      return;
    }
  }

  /* 外部绘制钩子：deepdraw 是这块 canvas 的唯一清屏者，其它模块想画东西
     必须挂到这里，不能自己再开一块 canvas 各自 clearRect（会互相擦掉）。 */
  const DRAW_HOOKS = [];

  function addDrawHook(fn) {
    if (typeof fn === 'function' && DRAW_HOOKS.indexOf(fn) < 0) {
      DRAW_HOOKS.push(fn);
    }
  }

  function stepDraw(g) {
    if (!inWorld(g) || !g.player) {
      return;
    }

    const ctx = beginFrame();

    if (!ctx) {
      return;
    }

    drawOres(g, ctx);
    drawItem(g, ctx);
    drawDeath(g, ctx);

    for (let i = 0; i < DRAW_HOOKS.length; i += 1) {
      try {
        DRAW_HOOKS[i](ctx, g);
      } catch (_) {}
    }

    drawToast(ctx);
  }

  /* ───────────────────────────────────────────────── 死亡记录（逻辑） */

  function stepDeathTrack(g) {
    if (!on('deathmarker')) {
      return;
    }

    const p = g.player;

    if (!p || !p.pos) {
      return;
    }

    const st = stOf('deathmarker');
    const dead = Boolean(p.dead || p.deathTime > 0);

    if (dead && !st.wasDead) {
      st.pos = [p.pos[0], p.pos[1], p.pos[2]];

      if (flag('deathmarker', 'chat', true)) {
        toast('死亡点已记录：' + st.pos.map((v) => Math.round(v)).join(', '), 6000);
      }
    }

    st.wasDead = dead;

    if (!st.pos) {
      return;
    }

    if (dist(st.pos, p.pos) <= Math.max(1, num('deathmarker', 'clear', 6))) {
      st.pos = null;
    }
  }

  /* ───────────────────────────────────────────────────── 注册（唯一 id） */

  const STEPS = [
    ['autotrade', stepAutoTrade],
    ['autocheckin', stepAutoCheckin],
    ['mobaura', stepMobAura],
    ['orescanner', stepOreScan],
    ['cheststealer', stepChestSteal],
    ['autosort', stepAutoSort],
    ['autoequip', stepAutoEquip],
    ['nuker', stepNuker],
    ['scaffold', stepScaffold],
    ['deathmarker', stepDeathTrack],
    ['deepdraw', stepDraw]
  ];

  const guard = (fn) => (g, dt) => {
    try {
      fn(g, dt);
    } catch (_) {}
  };

  let added = 0;

  for (let i = 0; i < STEPS.length; i += 1) {
    if (window.__erosclientRegisterStep(STEPS[i][0], guard(STEPS[i][1]))) {
      added += 1;
    }
  }

  window.__erosclientDeep = {
    version: '1.0',
    registered: added,
    ids: STEPS.map((row) => row[0]),
    toast,
    onDraw: addDrawHook,
    ctx: () => cx
  };
})();
