;window.__SXSEG='modules/Visual/SkinAstolfo.js';
/* ═══════════════════════════════════════════════════════════════════════════
   ClickGui — Astolfo 风格（移植自 github.com/perzeroo/Astolfo-Like-Clickgui）

   原作是 Minecraft GuiScreen + AWT Color，规格逐值取自：
     AstolfoClickGui.java  : 分类列起始 x=4、step=120、列宽 100、头高 18
     AstolfoCategoryPanel  : 底 #181A17、左键拖动列、右键 open、底部 2px 彩条 + 2px 彩框
     AstolfoModuleButton   : 行高 18、未展开内条 x+2..x+w-2 用分类色(开)/#232623(关)、
                             左键 toggle、右键展开设置、名字右对齐小写
     AstolfoBooleanButton  : 行高 9、开时 x+3..x+w-3 分类色
     AstolfoModeButton     : “name > value”，左键 nextMode / 右键 prevMode
     AstolfoNumberButton   : 进度条按 (v-min)/(max-min)，拖动按 clamp((mx-x)/w,0,1) 取值
   原作八类色谱映射到本地六类：Combat/Movement/Player/Visual/Misc/Sandbox。

   与 ClickGui 主体、Fatality/Vesper/Samsara 段同处 __erosclientStartUI 作用域，复用
   ctx/S/W/H/K/CX/CY/rgb/lerp/lerpC/clamp/setFont/text/tw/fillRR/CORNER_TOP/CORNER_BOTTOM/MODS/
   BY_CAT/CATS/getMod/setModuleOn/_solF/_solLong/modName/uiSetOpen/EROSCLIENT_MOBILE。
   ═══════════════════════════════════════════════════════════════════════════ */
try {

/* 原作八类颜色：COMBAT E64D3A / MOVEMENT 2ECD6F / PLAYER 8E45AE / WORLD E65F00
   EXPLOIT 3398D9 / MISC F29D11 / RENDER 3601CE / TARGETS yellow.brighter() */
const AST_COLORS = {
  Combat:[230,77,58], Movement:[46,205,111], Player:[142,69,174],
  Visual:[230,95,0], Misc:[242,157,17], Sandbox:[51,152,217], Client:[54,1,206],
  /* 兜底：多出来的分类按序取色 */
  Render:[54,1,206], Targets:[255,235,59]
};
const AST_FALLBACK = [[230,77,58],[46,205,111],[142,69,174],[230,95,0],[242,157,17],[51,152,217],[54,1,206],[255,235,59]];

const AST = {
  DESIGN_W: 720, DESIGN_H: 540,
  COL_W: 100, COL_STEP: 120, COL_X: 4, HEAD_H: 18,
  MOD_H: 18, SET_H: 11, SET_STEP: 13,
  BG:[24,26,23], OFF:[35,38,35], TEXT:[255,255,255]
};

const AST_STATE = {
  cols: [],          // {x,y,cat,open,drag,mods:[{mod,open,setY:[],h}]}
  inited: false,
  drag: null,        // 正在拖的列
  setDrag: null,     // 正在拖的数值设置
  map: new Map(),    // 动画 key -> 值
  layout: null       // 设计坐标 -> 屏幕坐标映射
};

function astColor(cat, i) {
  return AST_COLORS[cat] || AST_FALLBACK[(i || 0) % AST_FALLBACK.length];
}
function astAnim(k, target, dt, rate) {
  const cur = AST_STATE.map.has(k) ? AST_STATE.map.get(k) : target;
  const next = cur + (target - cur) * (1 - Math.exp(-Math.max(0.001, rate || 16) * Math.min(0.05, dt || 0.016)));
  AST_STATE.map.set(k, next);
  return next;
}
function astFont(px, bold) {
  ctx.font = (bold ? '700 ' : '400 ') + Math.round(px * 100) / 100 + 'px "Segoe UI","Microsoft YaHei",sans-serif';
  ctx.textBaseline = 'top'; ctx.textAlign = 'left';
}
function astW(s, px, bold) { astFont(px, bold); return ctx.measureText(String(s)).width; }
function astT(x, y, s, c, a, bold, px, maxW) {
  if (s === undefined || s === null || s === '' || a <= 0.004) return;
  astFont(px, bold);
  let str = String(s);
  if (maxW && ctx.measureText(str).width > maxW) {
    while (str.length > 1 && ctx.measureText(str + '…').width > maxW) str = str.slice(0, -1);
    str += '…';
  }
  ctx.globalAlpha = clamp(a, 0, 1);
  ctx.fillStyle = rgb(c, 1);
  ctx.fillText(str, Math.round(x * 2) / 2, Math.round(y * 2) / 2);
  ctx.globalAlpha = 1;
}
function astRR(x, y, w, h, r) {
  if (w < 0) { x += w; w = -w; }
  if (h < 0) { y += h; h = -h; }
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
function astFill(x, y, w, h, r, c, a) {
  if (w <= 0 || h <= 0 || a <= 0.002) return;
  astRR(x, y, w, h, r); ctx.fillStyle = rgb(c, a); ctx.fill();
}
function astHit(mx, my, x, y, w, h) { return mx >= x && mx <= x + w && my >= y && my <= y + h; }
function astVal(s) {
  if (!s) return '';
  if (s.t === 'b') return s.v ? 'on' : 'off';
  if (s.t === 'n') { const v = Number(s.v) || 0; return (Number(s.step) >= 1 ? String(Math.round(v)) : v.toFixed(2)); }
  if (s.t === 'e' && s.vals) return s.vals[s.v] || '';
  if (s.t === 'c' && Array.isArray(s.v)) return '#' + s.v.slice(0, 3).map(v => ('0' + Math.round(v).toString(16)).slice(-2)).join('');
  return String(s.v === undefined ? '…' : s.v);
}
function astSettings(mod) { return (mod.settings || []).filter(s => s && s.vis !== false && s.t !== 'k'); }
function astColHeight(col) {
  let h = AST.HEAD_H;
  for (const e of col.mods) h += AST.MOD_H + (e.open ? astSettings(e.mod).length * AST.SET_STEP + 2 : 0) + 1;
  return Math.max(h + 2, AST.HEAD_H + 20);
}

/* BY_CAT 在 core.js 里是 CATS.map(...) 得到的【数组】，键是数字索引；
   早期版本误用 BY_CAT[col.cat]（字符串键）导致取不到模块，astSyncCols
   每帧又把 mods 清空成 []，表现就是「分类标题有、模块列表全空」。
   这里统一用数字索引 ci，字符串键仅作为 mock/兼容兜底。 */
function astCatMods(col) {
  if (typeof BY_CAT !== 'undefined' && BY_CAT) {
    const byIdx = BY_CAT[col.ci];
    if (byIdx && byIdx.length) return byIdx;
    const byName = BY_CAT[col.cat];
    if (byName && byName.length) return byName;
  }
  return (typeof MODS !== 'undefined' && MODS) ? MODS : [];
}

function astInit() {
  const cats = (typeof CATS !== 'undefined') ? CATS : ['Combat','Movement','Player','Visual','Misc','Sandbox'];
  AST_STATE.cols = cats.map((cat, i) => ({
    x: AST.COL_X + i * AST.COL_STEP, y: 4, cat: cat, ci: i, color: astColor(cat, i),
    open: true, drag: null, offX: 0, offY: 0,
    mods: []
  }));
  for (const col of AST_STATE.cols) {
    col.mods = astCatMods(col).map(mod => ({ mod: mod, open: false }));
  }
  AST_STATE.inited = true;
}

function astSyncCols() {
  for (const col of AST_STATE.cols) {
    const raw = astCatMods(col);
    const names = raw.map(m => m.name).join('|');
    if (col._sig === names) continue;
    col._sig = names;
    col.mods = raw.map(mod => ({ mod: mod, open: false }));
  }
}

function astApply(s, mx, x, w, y) {
  if (!s) return;
  if (s.t === 'b') { s.v = s.v ? 0 : 1; return; }
  if (s.t === 'n') {
    const min = Number.isFinite(s.min) ? s.min : 0, max = Number.isFinite(s.max) && s.max > min ? s.max : (min + 1), step = Number.isFinite(s.step) && s.step > 0 ? s.step : 0.01;
    const sx = x + 3, sw = Math.max(1, w - 6);
    const f = clamp(Number.isFinite((mx - sx) / sw) ? (mx - sx) / sw : 0, 0, 1);
    const nv = min + f * (max - min);
    s.v = (typeof snapSetting === 'function') ? snapSetting(nv, min, max, step, s.v)
      : clamp(Number.isFinite(nv) ? Math.round(nv / step) * step : min, min, max);
    return;
  }
  if (s.t === 'e' && s.vals) { s.v = (Number(s.v) + 1) % s.vals.length; return; }
  if (s.t === 'c' && Array.isArray(s.v)) { try { S.picker = s; } catch (_) {} }
}

function drawAstolfoClickGui(a, dt) {
  dt = Math.min(0.05, dt || 0.016);
  if (!getMod('ClickGui')) return;
  const mob = (typeof EROSCLIENT_MOBILE !== 'undefined') && EROSCLIENT_MOBILE;
  if (!AST_STATE.inited) astInit();
  astSyncCols();

  // 搜索：走全局 __erosFilter（与 Fatality 共用一套 Ctrl+F 搜索栏）
  const filter = (typeof window.__erosFilter === 'function') ? window.__erosFilter : null;

  // 设计坐标 -> 屏幕：桌面等比缩放；手机按屏宽 fit，整块面板可拖列
  let designW = AST.DESIGN_W;
  let designH = AST.DESIGN_H;
  const scale = Math.max(0.28, Math.min((W - 16) / designW, (H - 16) / designH, mob ? 1 : 1.35));
  const ox = Math.round((W - designW * scale) / 2);
  const oy = Math.round((H - designH * scale) / 2);
  const gmx = (S.mx - ox) / scale;
  const gmy = (S.my - oy) / scale;
  const clk = S.clicked, dn = S.down;
  const long = (typeof window._solLong==='function') && window._solLong();

  ctx.save();
  ctx.globalAlpha = clamp(a, 0, 1);
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);

  // 背景点击关闭（点在所有列之外）
  let anyHit = false;
  for (const col of AST_STATE.cols) {
    const cx = col.x + col.offX, cy = col.y + col.offY;
    if (astHit(gmx, gmy, cx, cy, AST.COL_W, astColHeight(col))) { anyHit = true; break; }
  }
  if (clk[0] && !anyHit) { try { uiSetOpen(false); } catch (_) { S.open = false; } ctx.restore(); return; }

  // 左键拖列：按下列头记基线；右键/长按切 open
  if (!dn[0]) AST_STATE.drag = null;
  for (const col of AST_STATE.cols) {
    const cx = col.x + col.offX, cy = col.y + col.offY;
    const headHit = astHit(gmx, gmy, cx, cy, AST.COL_W, AST.HEAD_H);
    if (clk[0] && headHit) {
      AST_STATE.drag = { col: col, mx: gmx, my: gmy, x: col.offX, y: col.offY };
    }
    // 桌面右键 = clicked[1]；移动端长按等价于右键（只触发一次，不能判断两遍）
    if ((!mob && clk[1]) || (mob && long)) {
      if (headHit) col.open = !col.open;
    }
  }
  if (AST_STATE.drag && dn[0]) {
    const d = AST_STATE.drag;
    d.col.offX = d.x + (gmx - d.mx);
    d.col.offY = d.y + (gmy - d.my);
  }

  if (!dn[0]) AST_STATE.setDrag = null;

  for (const col of AST_STATE.cols) {
    const cx = col.x + col.offX, cy = col.y + col.offY;
    const list = filter ? filter(col.mods.map(m => m.mod)) : col.mods.map(m => m.mod);
    const listSet = new Set(list.map(m => m.name));
    const openAnim = astAnim('col_' + col.cat, col.open ? 1 : 0, dt, 18);

    // 计算模块行 y（展开的设置行也占高）
    let acc = cy + AST.HEAD_H;
    const rows = [];
    for (const entry of col.mods) {
      const mod = entry.mod;
      if (!listSet.has(mod.name)) continue;
      const sts = astSettings(mod);
      const rowH = AST.MOD_H + (entry.open ? sts.length * AST.SET_STEP + 2 : 0);
      rows.push({ entry: entry, mod: mod, y: acc, h: rowH, sts: sts });
      acc += rowH + 1;
    }
    const bottom = Math.max(acc + 1, cy + AST.HEAD_H + 20);

    // 列容器：底 #181A17 + 底部 2px 彩条 + 2px 彩框（整块）
    astFill(cx, cy, AST.COL_W, AST.HEAD_H, 0, AST.BG, 1);
    const _catLabel=(typeof window.__erosclientCatCN==='function'?window.__erosclientCatCN(col.cat):null)||col.cat.toLowerCase();
    astT(cx + 4, cy + (AST.HEAD_H - 10) / 2, _catLabel, AST.TEXT, 0.96, false, 10, AST.COL_W - 8);
    if (openAnim > 0.02) {
      ctx.save();
      ctx.globalAlpha = clamp(openAnim, 0, 1);
      // 模块区背景
      astFill(cx, cy + AST.HEAD_H, AST.COL_W, bottom - cy - AST.HEAD_H, 0, AST.BG, 1);
      for (const row of rows) {
        const mod = row.mod;
        const rowY = row.y;
        const on = !!mod.on;
        // 未展开：内条用分类色(开)/#232623(关)；展开：纯底色
        if (!row.entry.open) {
          astFill(cx + 2, rowY, AST.COL_W - 2, AST.MOD_H, 0, on ? col.color : AST.OFF, 1);
        } else {
          astFill(cx + 2, rowY, AST.COL_W - 2, AST.MOD_H, 0, AST.BG, 1);
        }
        const modLabel = (typeof modName === 'function' ? modName(mod) : String(mod.name).toLowerCase());
        astT(cx + AST.COL_W - astW(modLabel, 9, false) - 4,
          rowY + (AST.MOD_H - 9) / 2, modLabel, AST.TEXT, 0.98, false, 9);

        // 模块点击：左键 toggle，右键/长按展开设置
        if (astHit(gmx, gmy, cx, rowY, AST.COL_W, AST.MOD_H)) {
          if (clk[0] && mod.name !== 'ClickGui') { try { setModuleOn(mod, !mod.on); } catch (_) { mod.on = !mod.on; } }
          else if (clk[0] && mod.name === 'ClickGui') { try { uiSetOpen(false); } catch (_) { S.open = false; } }
          if (clk[1] || (mob && long)) row.entry.open = !row.entry.open;
        }

        if (row.entry.open) {
          let sy = rowY + AST.MOD_H + 1;
          for (const st of row.sts) {
            const isSet = astHit(gmx, gmy, cx, sy, AST.COL_W, AST.SET_STEP);
            if (st.t === 'b' || st.t === 'n') {
              astFill(cx + 2, sy + 1, AST.COL_W - 4, AST.SET_H, 0, AST.BG, 1);
              if (st.t === 'b' && st.v) astFill(cx + 3, sy + 1, AST.COL_W - 6, AST.SET_H, 0, col.color, 1);
              if (st.t === 'n') {
                const min = Number(st.min) || 0, max = Number(st.max) || 1;
                const pct = clamp((Number(st.v) - min) / Math.max(1e-6, max - min), 0, 1);
                const endX = cx + 3 + pct * (AST.COL_W - 6);
                if (endX > cx + 3) astFill(cx + 3, sy + 1, endX - cx - 3, AST.SET_H, 0, col.color, 1);
              }
              if (isSet && clk[0]) astApply(st, gmx, cx, AST.COL_W, sy);
              if (st.t === 'n' && isSet && clk[0]) AST_STATE.setDrag = st;
              if (st.t === 'n' && AST_STATE.setDrag === st && dn[0]) astApply(st, gmx, cx, AST.COL_W, sy);
            } else {
              astT(cx + 4, sy + 1, (st.n || '') + ' > ' + astVal(st), AST.TEXT, 0.94, false, 9, AST.COL_W - 8);
              if (isSet && clk[0]) astApply(st, gmx, cx, AST.COL_W, sy);
              if (isSet && clk[1]) { st.v = (Number(st.v) - 1 + (st.vals ? st.vals.length : 1)) % (st.vals ? st.vals.length : 1); }
            }
            sy += AST.SET_STEP;
          }
        }
      }
      // 底部 2px 彩条 + 2px 彩框
      astFill(cx, bottom - 2, AST.COL_W, 2, 0, col.color, 1);
      ctx.strokeStyle = rgb(col.color, 1);
      ctx.lineWidth = 2;
      ctx.strokeRect(cx, cy, AST.COL_W, bottom - cy);
      ctx.restore();
    }
  }

  ctx.restore();

  // 暴露给输入层：拖列/调值时不能抢滚动；列几何供诊断
  try {
    window.__erosAstDragBusy = function () { return !!(AST_STATE.drag || AST_STATE.setDrag); };
    window.__erosAstScrollBy = function (d) { for (const c of AST_STATE.cols) c.offY = clamp(c.offY + d, -AST.DESIGN_H, AST.DESIGN_H); };
    window.__erosclientAst = {
      report: function () {
        return {
          style: 'Astolfo', cols: AST_STATE.cols.map(c => ({ cat: c.cat, open: c.open, mods: c.mods.length })),
          dragging: !!(AST_STATE.drag || AST_STATE.setDrag), scale: scale
        };
      }
    };
  } catch (_) {}
}
window.__erosAstStyle = 'Astolfo';
/* 严格模式块级函数不跨段可见：显式导出到 window 供 drawClickGui 分派 */
window.drawAstolfoClickGui = drawAstolfoClickGui;
} catch (_e) {
  try { window.__SX_FAIL.push('modules/Visual/SkinAstolfo.js'); } catch (_) {}
  try { __SX_ERRS.push('SEG@modules/Visual/SkinAstolfo.js: ' + (_e && _e.message)); } catch (_) {}
}
