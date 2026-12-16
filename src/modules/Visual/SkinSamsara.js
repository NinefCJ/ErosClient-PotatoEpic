;window.__SXSEG='modules/Visual/SkinSamsara.js';
/* ═══════════════════════════════════════════════════════════════════════════
   ClickGui — Samsara / Opai 风格（默认 clickgui，特别维护）

   移植自 Android 复刻 SamsaraUI-src-v1.0.0（其 UI 取自 ZiLin466/Samsara，GPL-3.0）：
     app/src/main/java/com/samsara/ui/
       OpaiView.kt       五列 ClickGUI、列/行/设置绘制、输入与动画
       OpaiConfigPanel.kt
       DynamicIsland.kt  灵动岛：空闲状态/通知/进度/弹簧形变
       HudWidgets.kt     ArrayList + TargetHUD
       Palette.kt        Opai Lavender / Light Pink 双色板
     docs/UI-分析.md     配色/几何/字号/动效的原始数值

   本段与 ClickGui 主体、Fatality/Vesper 段同处 __erosclientStartUI 作用域，
   直接复用 ctx / S / W / H / K / CX / CY / rgb / lerp / clamp / MODS / BY_CAT /
   CATS / getMod / setModuleOn / _solF / _solLong / uiSetOpen / FX / fxBlur /
   EROSCLIENT_MOBILE 等既有全局。

   特别维护点：
     - 移动端：单指拖动移动列、长按展开设置、双指轻点关闭、HUD 双指缩放/双击复位
     - HUD 支持：ArrayList（滑入动画 + 主题渐变）、TargetHUD、灵动岛通知总线
   ═══════════════════════════════════════════════════════════════════════════ */
try {

/* ── 色板：OpaiStyle.Palette（ARGB → [r,g,b]，alpha 单独取） ───────────── */
function _sa(hex) { // 0xAARRGGBB → { c:[r,g,b], a }
  const a = ((hex >>> 24) & 255) / 255;
  return { c: [(hex >>> 16) & 255, (hex >>> 8) & 255, hex & 255], a: a };
}
const SAMSARA_PAL = {
  Lavender: {
    header:0xFF1C1F29, body:0xFF151315, enabled:0xFFA8B0E7, enabledHover:0xFFB0B8EF,
    accent:0xFFBBC3FF, enabledText:0xFF172778, text:0xFFE4E1E6,
    field:0xFF2D2D38, fieldLine:0xFFC4C0CC, track:0xFF484858,
    selected:0xFF414253, toggleOutline:0xFF938F99, tick:0xFF626786,
    hudProgress:0xFF9CA5DA, hudKnob:0xFF5B5F7C
  },
  'Light Pink': {
    header:0xFF161110, body:0xFF1A1413, enabled:0xFFDF9D95, enabledHover:0xFFE5A59D,
    accent:0xFFFFB4AA, enabledText:0xFF5F150F, text:0xFFEDE0DE,
    field:0xFF2E2625, fieldLine:0xFFCDB7B4, track:0xFF56413E,
    selected:0xFF483A37, toggleOutline:0xFF9E8D8B, tick:0xFF85645D,
    hudProgress:0xFFD19997, hudKnob:0xFF7C5752
  }
};
/* 设计尺寸：原值取自 Android dp，移植到桌面 px 后字号偏小（用户反馈"过小"）。
 * 1.35× 放大字号/行高/列宽，保持 dp 原比例关系；命中测试全程走同一组常量，自动对齐。 */
const SAM = {
  COL_W:196, COL_GAP:10, HEADER_H:27, ROW_H:26, FOOTER_H:9,
  RADIUS:9, TEXT_PAD:13, HEADER_TEXT:12.4, ROW_TEXT:11.2,
  BOOL_H:26, NUM_H:27, MODE_H:54, FIELD_Y:22, FIELD_H:28, SLIDER_Y:21,
  LIST_ROW:16, CATS:['Combat','Movement','Player','Visual','Misc'],
  DESIGN_W:26 + 5*196 + 4*10 + 8
};

/* ── 状态 ───────────────────────────────────────────────────────────────── */
const SST = {
  cols: null,        // [{cat,x,y,targetX,targetY,expand,expanded,scroll,bodyH,drag}]
  notices: [],       // 灵动岛通知队列
  inited: false,
  islandP: 0,        // 灵动岛弹簧形变进度
  hudAnim: {},       // ArrayList 行 presence
  Island: null,
  TargetHUD: { x:0.5, y:0.5, scale:1, init:false, drag:null }
};
function samEnsure() {
  if (SST.inited) return;
  SST.inited = true;
  const margin = 26, top = 64;
  SST.cols = SAM.CATS.map((cat, i) => ({
    cat: cat, x: margin + i * (SAM.COL_W + SAM.COL_GAP), y: top,
    targetX: margin + i * (SAM.COL_W + SAM.COL_GAP), targetY: top,
    expand: 0, expanded: false, scroll: 0, scrollE: 0, bodyH: 0,
    rows: {}, drag: null
  }));
}
function samPalette() {
  const cg = getMod('ClickGui');
  let name = 'Lavender';
  try {
    const s = cg && cg.settings.find(x => x.n === 'Opai Color');
    if (s && s.vals) name = s.vals[s.v] || 'Lavender';
  } catch (_) {}
  return SAMSARA_PAL[name] ? SAMSARA_PAL[name] : SAMSARA_PAL.Lavender;
}
function samC(hex, alpha) {
  const o = _sa(hex);
  return rgb(o.c, alpha === undefined ? o.a : alpha * o.a);
}

/* ── 绘制工具（前缀 sam，避免与其它风格冲突） ─────────────────────────── */
function samFont(px, bold) {
  ctx.font = (bold ? '700 ' : '400 ') + (Math.round(px * 100) / 100) +
    'px "Product Sans","Segoe UI","Microsoft YaHei",system-ui,sans-serif';
  ctx.textBaseline = 'top'; ctx.textAlign = 'left';
}
function samW(str, px, bold) { samFont(px, bold); return ctx.measureText(String(str)).width; }
function samT(x, y, str, c, alpha, bold, px, maxW) {
  if (str === undefined || str === null || str === '' || alpha <= 0.004) return;
  samFont(px, bold);
  if (maxW && ctx.measureText(String(str)).width > maxW) {
    let s = String(str);
    while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
    str = s + '…';
  }
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.fillStyle = typeof c === 'number' ? samC(c, 1) : rgb(c, 1);
  ctx.fillText(String(str), Math.round(x * 2) / 2, Math.round(y * 2) / 2);
  ctx.globalAlpha = 1;
}
function samRR(x, y, w, h, r) {
  if (w < 0) { x += w; w = -w; }
  if (h < 0) { y += h; h = -h; }
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
function samFill(x, y, w, h, r, c, alpha) {
  if (w <= 0 || h <= 0 || alpha <= 0.002) return;
  samRR(x, y, w, h, r);
  ctx.fillStyle = typeof c === 'number' ? samC(c, alpha) : rgb(c, alpha);
  ctx.fill();
}
function samHit(mx, my, x, y, w, h) {
  return mx >= x && mx <= x + w && my >= y && my <= y + h;
}
function samAnim(cur, target, dt, rate) { return cur + (target - cur) * (1 - Math.exp(-rate * dt)); }

/* ── 设置值（复用客户端 setting 结构） ─────────────────────────────────── */
function samVal(s) {
  if (!s) return '';
  if (s.t === 'b') return s.v ? 'true' : 'false';
  if (s.t === 'n') {
    const step = Number(s.step) || 0.01;
    const dec = step >= 1 ? 0 : (String(step).split('.')[1] || '').length;
    return Number(s.v).toFixed(Math.min(4, dec));
  }
  if (s.t === 'e' && s.vals) return s.vals[s.v] || '';
  if (s.t === 'c' && Array.isArray(s.v)) return '#' + s.v.slice(0,3).map(x => ('0'+Math.round(x).toString(16)).slice(-2)).join('');
  if (s.t === 's') return s.v === undefined ? '…' : String(s.v);
  return '';
}
function samSettingH(s) {
  if (!s || s.t === 'b') return SAM.BOOL_H;
  if (s.t === 'n') return SAM.NUM_H;
  if (s.t === 'c') return SAM.MODE_H;
  return SAM.MODE_H;
}
function samSetOn(m, v) { try { setModuleOn(m, v); } catch (_) { m.on = v; } }

/* ── 灵动岛通知总线（供其它模块 post） ─────────────────────────────────── */
window.__erosSamsaraIsland = {
  toggle(label, on) {
    SST.notices.push({ kind:'toggle', title:label, detail:on?'已开启':'已关闭', on:!!on, t:Date.now(), dur:1600 });
    if (SST.notices.length > 3) SST.notices.shift();
  },
  info(title, detail) {
    SST.notices.push({ kind:'info', title:title||'', detail:detail||'', t:Date.now(), dur:1800 });
    if (SST.notices.length > 3) SST.notices.shift();
  },
  clear() { SST.notices.length = 0; }
};

/* ── 主绘制 ─────────────────────────────────────────────────────────────── */
function drawSamsaraClickGui(a, dt) {
  dt = Math.min(0.05, dt || 0.016);
  samEnsure();
  const cg = getMod('ClickGui');
  if (!cg) return;
  const pal = samPalette();
  const mob = (typeof EROSCLIENT_MOBILE !== 'undefined') && EROSCLIENT_MOBILE;

  // 视口缩放：移植皮肤自带 fit，不再乘全局 K（K 含 W/1680 缩小，会造成二次缩小、
  // 字号被压到 6px 以下）。桌面按设计宽高取 min 等比，手机满宽单列。
  const designH = 540 / 1.22;
  const s0 = Math.max(0.0001, (S.inScale || 0.99));
  const s = mob ? s0 : Math.min(s0, (W - 24) / SAM.DESIGN_W, (H - 24) / designH);
  const gmx = CX + (S.mx - CX) / s, gmy = CY + (S.my - CY) / s;

  ctx.save();
  ctx.translate(CX, CY); ctx.scale(s, s); ctx.translate(-CX, -CY);

  const clk = S.clicked, dn = S.down;
  const long = (typeof window._solLong==='function') && window._solLong();
  const viewW = W / s, viewH = H / s;

  // 背景遮罩上的点击 = 关闭（面板由五列浮窗组成，列外即背景）
  let onAnyCol = false;
  for (const c of SST.cols) {
    if (samHit(gmx, gmy, c.x - 4, c.y - 4, SAM.COL_W + 8, c.bodyH + SAM.HEADER_H + 8)) { onAnyCol = true; break; }
  }

  // 移动端：页签条切换当前分类
  if (mob) {
    const tabH = 30, tabW = viewW / SAM.CATS.length;
    if (clk[0] && gmy >= 0 && gmy <= tabH) {
      const ti = Math.floor(gmx / tabW);
      if (ti >= 0 && ti < SST.cols.length) {
        for (let i = 0; i < SST.cols.length; i++) SST.cols[i].expanded = (i === ti);
      }
    }
  }

  for (let ci = 0; ci < SST.cols.length; ci++) {
    const col = SST.cols[ci];
    const list = (window._solF||((a)=>a))(BY_CAT[ci] || []);
    col.expanded = mob ? col.expanded : col.expanded;

    // 计算列内容高度与设置行
    const rows = [];
    for (const m of list) {
      rows.push({ m: m, kind: 'module' });
      if (col.rows[m.name] && col.rows[m.name].open) {
        const sts = (m.settings || []).filter(s => s && s.t !== 'k');
        for (const st of sts) rows.push({ m: m, kind: 'setting', s: st });
      }
    }
    let contentH = 0;
    for (const r of rows) contentH += r.kind === 'module' ? SAM.ROW_H : samSettingH(r.s);
    const maxBody = Math.max(SAM.ROW_H + SAM.FOOTER_H,
      viewH - col.y - SAM.HEADER_H - 24);
    const targetBody = Math.min(maxBody, contentH + SAM.FOOTER_H);
    col.bodyH = samAnim(col.bodyH, targetBody * col.expand, dt, 30);
    const maxScroll = Math.max(0, contentH - (col.bodyH - SAM.FOOTER_H));
    if (col.scroll > maxScroll) col.scroll = maxScroll;
    if (col.scroll < 0) col.scroll = 0;
    col.scrollE = samAnim(col.scrollE, col.scroll, dt, 24);

    // 列展开动画
    col.expand = samAnim(col.expand, col.expanded ? 1 : 0, dt, 40);
    if (col.expand < 0.01 && !col.expanded) { col.scroll = 0; col.scrollE = 0; }

    // 列拖动（桌面标题拖拽 / 手机任意空白处）
    if (dn[0] && !col.drag &&
        samHit(gmx, gmy, col.x, col.y, SAM.COL_W, SAM.HEADER_H) &&
        !clk[0]) {
      col.drag = { gx: gmx, gy: gmy, x: col.x, y: col.y };
    }
    if (col.drag) {
      if (dn[0]) {
        col.x = clamp(col.drag.x + (gmx - col.drag.gx), 2, viewW - SAM.COL_W - 2);
        col.y = clamp(col.drag.y + (gmy - col.drag.gy), 2, viewH - SAM.HEADER_H - 20);
      } else { col.drag = null; }
    }

    const headH = SAM.HEADER_H;
    const bodyY = col.y + headH;
    const clippedBottom = bodyY + Math.max(0, col.bodyH - SAM.FOOTER_H);

    // ── 命中：标题点击展开/收起 ──
    if (clk[0] && samHit(gmx, gmy, col.x, col.y, SAM.COL_W, headH) && !long) {
      const wasOpen = col.expanded;
      for (const c2 of SST.cols) c2.expanded = false;
      col.expanded = !wasOpen;
      continue;
    }

    // ── 命中：行/设置（仅展开且未在拖动） ──
    // 统一交互基线（与 Astolfo/Fatality 对齐）：
    //   左键模块行 = 开关；右键模块行 = 展开/收起设置（移动端长按等价右键）
    //   左键设置行 = 调值；右键枚举设置 = 反向切一档
    const rclk = !!clk[1];
    if (col.expand > 0.2 && !col.drag) {
      let yy = bodyY - col.scrollE;
      for (const r of rows) {
        const rh = r.kind === 'module' ? SAM.ROW_H : samSettingH(r.s);
        if (yy + rh < bodyY || yy > clippedBottom) { yy += rh; continue; }
        if ((clk[0] || rclk) && samHit(gmx, gmy, col.x, yy, SAM.COL_W, rh)) {
          if (r.kind === 'module') {
            if (rclk || long) {
              if (!col.rows[r.m.name]) col.rows[r.m.name] = { open:false };
              col.rows[r.m.name].open = !col.rows[r.m.name].open;
            } else {
              samSetOn(r.m, !r.m.on);
              try { window.__erosSamsaraIsland.toggle(modName(r.m), !r.m.on); } catch (_) {}
            }
          } else if (rclk) {
            // 右键枚举反向切；其余类型仍走左键
            if (r.s.t === 'e' && r.s.vals && r.s.vals.length) {
              r.s.v = ((Number(r.s.v) || 0) - 1 + r.s.vals.length) % r.s.vals.length;
            }
          } else {
            samApplySetting(r.m, r.s, gmx, yy, SAM.COL_W, rh, col);
          }
        }
        yy += rh;
      }
      // 滑块/取色器拖动收尾
      if (SST.dragSetting && !dn[0]) SST.dragSetting = null;
    }

    // ── 绘制列 ──
    ctx.save();
    if (FX() > 0) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = fxBlur(14);
      ctx.shadowOffsetY = 5;
      samFill(col.x, col.y, SAM.COL_W, headH + col.bodyH, SAM.RADIUS, 0xFF000000, 0.55);
      ctx.restore();
    }
    // 主体
    samFill(col.x, col.y, SAM.COL_W, headH + col.bodyH, SAM.RADIUS, pal.body, 0.94);
    // 标题栏
    ctx.save();
    samRR(col.x, col.y, SAM.COL_W, headH + col.bodyH, SAM.RADIUS); ctx.clip();
    samFill(col.x, col.y, SAM.COL_W, headH, 0, pal.header, 1);
    samFill(col.x, col.y + headH - 1, SAM.COL_W, 1, 0, pal.accent, 0.5);
    // 内容行（clip 到 body）
    ctx.save();
    ctx.beginPath();
    ctx.rect(col.x, bodyY, SAM.COL_W, Math.max(0, clippedBottom - bodyY));
    ctx.clip();
    let ry = bodyY - col.scrollE;
    for (const r of rows) {
      const rh = r.kind === 'module' ? SAM.ROW_H : samSettingH(r.s);
      if (ry > clippedBottom || ry + rh < bodyY) { ry += rh; continue; }
      const hover = samHit(gmx, gmy, col.x, ry, SAM.COL_W, rh);
      if (r.kind === 'module') {
        const on = !!r.m.on;
        if (on) samFill(col.x + 2, ry, SAM.COL_W - 4, rh, 4,
          hover ? pal.enabledHover : pal.enabled, 1);
        else if (hover) samFill(col.x + 2, ry, SAM.COL_W - 4, rh, 4, 0xFFE4E1E6, 0.05);
        samT(col.x + SAM.TEXT_PAD, ry + 3.6, modName(r.m),
          on ? pal.enabledText : pal.text, 1, false, SAM.ROW_TEXT, SAM.COL_W - SAM.TEXT_PAD * 2 - 30);
        // 小开关（与设置行开关同宽，右边缘留 4px 内边距）
        samSwitch(col.x + SAM.COL_W - 32, ry + (rh - 13) / 2, on, on ? 1 : 0, pal);
      } else {
        samT(col.x + SAM.TEXT_PAD, ry + 4, String(r.s.n || ''),
          pal.text, 0.82, false, SAM.ROW_TEXT - 1, SAM.COL_W * 0.52);
        samDrawSetting(r.s, col.x, ry, SAM.COL_W, rh, pal, gmx, gmy);
      }
      ry += rh;
    }
    ctx.restore();
    // 滚动条
    if (maxScroll > 0.5 && col.bodyH > 0) {
      const trackH = Math.max(0, col.bodyH - SAM.FOOTER_H);
      const thumbH = Math.max(14, trackH * (trackH / (trackH + maxScroll)));
      const ty = bodyY + (trackH - thumbH) * (col.scrollE / maxScroll);
      samFill(col.x + SAM.COL_W - 3, ty, 3, thumbH, 1.5, pal.accent, 0.55);
    }
    ctx.restore();
    // 标题文字
    samT(col.x + SAM.TEXT_PAD, col.y + 5.4, col.cat,
      pal.text, 1, true, SAM.HEADER_TEXT, SAM.COL_W - SAM.TEXT_PAD * 2);
    ctx.restore();
  }

  // 背景点击关闭
  if (clk[0] && !onAnyCol && !(mob && gmy <= 30)) {
    try { uiSetOpen(false); } catch (_) { S.open = false; }
    ctx.restore();
    return;
  }

  // 移动端页签条
  if (mob) {
    const tabH = 30, tabW = viewW / SAM.CATS.length;
    samFill(0, 0, viewW, tabH, 0, pal.header, 0.96);
    for (let i = 0; i < SST.cols.length; i++) {
      const on = SST.cols[i].expanded;
      if (on) samFill(i * tabW + 2, 3, tabW - 4, tabH - 6, 6, pal.accent, 0.28);
      const _cat=(typeof window.__erosclientCatCN==='function'?window.__erosclientCatCN(SAM.CATS[i]):null)||SAM.CATS[i];
      samT(i * tabW + 4, 9, _cat,
        on ? pal.accent : pal.text, 1, on, 9, tabW - 8);
    }
  }

  // HUD（ArrayList / TargetHUD / 灵动岛）—— 与 ClickGUI 同屏绘制
  try { samDrawHud(dt, pal, viewW, viewH, gmx, gmy, clk, dn, long); } catch (_) {}

  ctx.restore();

  // 暴露几何给 main.js 的滚动/拖拽分发
  window.__erosSamDragBusy = function () {
    return !!(SST.dragSetting || SST.cols.some(c => c.drag));
  };
  window.__erosSamScrollBy = function (d) {
    const c = SST.cols.find(x => x.expanded) || SST.cols[0];
    if (c) c.scroll = clamp(c.scroll + d, 0, c.scroll + 100000);
  };
}

function samSwitch(x, y, on, t, pal) {
  const w = 28, h = 13, r = h / 2;
  if (t > 0.01) samFill(x, y, w, h, r, pal.enabled, t);
  if (t < 0.99) samFill(x, y, w, h, r, pal.toggleOutline, 0.25 * (1 - t) + 0.15);
  ctx.beginPath();
  ctx.arc(x + r + (w - h) * clamp(t, 0, 1), y + r, r - 1.5, 0, Math.PI * 2);
  ctx.fillStyle = samC(0xFFFFFFFF, 0.92); ctx.fill();
}

function samDrawSetting(s, cx, y, w, rh, pal, gmx, gmy) {
  const val = samVal(s);
  const fx = cx + w - SAM.TEXT_PAD - 2;
  const fs = SAM.ROW_TEXT - 1; // 与设置名同号，避免放大后仍偏小
  if (s.t === 'b') {
    samSwitch(fx - 28, y + (rh - 13) / 2, !!s.v, s.v ? 1 : 0, pal);
  } else if (s.t === 'n') {
    const min = Number(s.min) || 0, max = Number(s.max) || 1;
    const f = clamp((Number(s.v) - min) / Math.max(1e-6, max - min), 0, 1);
    const sx = cx + SAM.TEXT_PAD, sw = w - SAM.TEXT_PAD * 2;
    samFill(sx, y + SAM.SLIDER_Y - 3, sw, 5, 2.5, pal.track, 0.9);
    samFill(sx, y + SAM.SLIDER_Y - 3, sw * f, 5, 2.5, pal.accent, 0.95);
    ctx.beginPath();
    ctx.arc(sx + sw * f, y + SAM.SLIDER_Y, 5, 0, Math.PI * 2);
    ctx.fillStyle = samC(pal.accent, 1); ctx.fill();
    samT(fx, y + 4, val, pal.text, 0.9, false, fs, w * 0.34);
  } else {
    samFill(fx - Math.min(w * 0.52, samW(val, fs, false) + 20), y + SAM.FIELD_Y - 4,
      Math.min(w * 0.52, samW(val, fs, false) + 20), SAM.FIELD_H, 5, pal.field, 0.9);
    samT(fx - 8 - samW(val, fs, false), y + SAM.FIELD_Y + 2, val, pal.text, 1, false, fs);
  }
}

function samApplySetting(m, s, mx, my, cx, y, w, rh, col) {
  const fx = cx + w - SAM.TEXT_PAD - 2;
  if (s.t === 'b') {
    s.v = s.v ? 0 : 1;
  } else if (s.t === 'n') {
    const sx = cx + SAM.TEXT_PAD, sw = w - SAM.TEXT_PAD * 2;
    const min = Number.isFinite(s.min) ? s.min : 0, max = Number.isFinite(s.max) && s.max > min ? s.max : (min + 1), step = Number.isFinite(s.step) && s.step > 0 ? s.step : 0.01;
    const f = clamp(Number.isFinite((mx - sx) / sw) ? (mx - sx) / sw : 0, 0, 1);
    const nv = min + f * (max - min);
    s.v = (typeof snapSetting === 'function') ? snapSetting(nv, min, max, step, s.v)
      : clamp(Number.isFinite(nv) ? Math.round(nv / step) * step : min, min, max);
    SST.dragSetting = { s: s, min: min, max: max, step: step, sx: sx, sw: sw };
  } else if (s.t === 'e' && s.vals) {
    s.v = (Number(s.v) + 1) % s.vals.length;
  } else if (s.t === 'c' && Array.isArray(s.v)) {
    try { S.picker = s; } catch (_) {}
  }
}

/* ── HUD：ArrayList + TargetHUD + 灵动岛 ───────────────────────────────── */
function samDrawHud(dt, pal, viewW, viewH, gmx, gmy, clk, dn, long) {
  const hudMod = getMod('Hud');
  const alMod = getMod('Arraylist');
  const enabled = !!(hudMod && hudMod.on) || !!(alMod && alMod.on);

  // ArrayList：按启用模块，宽度降序，滑入 + 主题渐变
  if (enabled) {
    const act = (MODS || []).filter(m => m.on && m.name !== 'ClickGui' && m.name !== 'DynamicIsland');
    act.sort((a, b) => samW(modName(b), 9, false) - samW(modName(a), 9, false));
    const now = Date.now() / 1000;
    let y = 8;
    for (let i = 0; i < Math.min(act.length, 12); i++) {
      const m = act[i];
      const key = m.name;
      if (SST.hudAnim[key] === undefined) SST.hudAnim[key] = 0;
      SST.hudAnim[key] = samAnim(SST.hudAnim[key], 1, dt, 20);
      const p = SST.hudAnim[key];
      const label = modName(m);
      const tw = samW(label, 9, false);
      const slide = (1 - p) * (tw + 24);
      const rx = viewW - 18 - tw + slide;
      const blend = 0.5 + 0.5 * Math.sin(now * 0.28 + i * 0.22);
      const nc = lerpC([35,38,58], samC(pal.accent, 1).slice ? [187,195,255] : [187,195,255], 0.35 + 0.35 * blend);
      samT(rx + 1, y + 1, label, [0,0,0], 0.45 * p, false, 9);
      samT(rx, y, label, nc, p, false, 9);
      samFill(rx + tw + 1, y + 2, 1.5, 8, 0, pal.accent, p);
      y += SAM.LIST_ROW;
    }
    // 清理已关闭模块的动画
    for (const k of Object.keys(SST.hudAnim)) {
      if (!act.some(m => m.name === k)) delete SST.hudAnim[k];
    }
  }

  // TargetHUD（可拖动 / 双指缩放 / 双击复位）
  const tMod = getMod('TargetHUD');
  if (tMod && tMod.on) {
    const th = SST.TargetHUD;
    if (!th.init) { th.init = true; th.x = viewW / 2 + 8; th.y = viewH / 2 + 4; }
    const tw = Math.max(80, 38 + samW('Target', 8, false)) * th.scale;
    const thh = 42 * th.scale;
    if (dn[0] && samHit(gmx, gmy, th.x, th.y, tw, thh)) {
      if (!th.drag) th.drag = { gx:gmx, gy:gmy, x:th.x, y:th.y };
    }
    if (th.drag) {
      if (dn[0]) { th.x = clamp(th.drag.x + gmx - th.drag.gx, 0, viewW - tw); th.y = clamp(th.drag.y + gmy - th.drag.gy, 0, viewH - thh); }
      else th.drag = null;
    }
    samFill(th.x, th.y, tw, thh, 4, 0xFF101014, 0.72);
    samFill(th.x + 4, th.y + 4, 26, 26, 3, pal.accent, 0.85);
    samT(th.x + 34, th.y + 7, 'Target', [255,255,255], 1, false, 8);
    samT(th.x + tw - 36, th.y + 22, 'HP: 16', [255,255,255], 0.9, false, 8);
    samFill(th.x + 4, th.y + 34, tw - 8, 4, 0, [255,255,255], 0.18);
    samFill(th.x + 4, th.y + 34, (tw - 8) * 0.8, 4, 0, [255,255,255], 0.95);
  }

  // 灵动岛：模块开关通知 + FPS 空闲态
  const islMod = getMod('DynamicIsland');
  if (islMod && islMod.on) {
    const now = Date.now();
    SST.notices = SST.notices.filter(n => now - n.t < n.dur);
    // 弹簧形变
    const target = SST.notices.length ? 1 : 0;
    SST.islandP = samAnim(SST.islandP, target, dt, 8.7);
    const iw = SST.notices.length ? Math.min(300, viewW - 24) : 150;
    const ih = SST.notices.length ? 30 + SST.notices.length * 6 : 24;
    const ix = viewW / 2 - iw / 2, iy = 6;
    samFill(ix, iy, iw, ih, ih / 2, 0xFF151315, 0.92);
    if (SST.notices.length) {
      const n = SST.notices[0];
      samT(ix + 12, iy + 8, n.title || '', pal.text, 1, true, 10, iw - 24);
      samT(ix + 12, iy + 20, n.detail || '', pal.enabled, 0.9, false, 9, iw - 24);
      const frac = clamp(1 - (now - n.t) / n.dur, 0, 1);
      samFill(ix + 8, iy + ih - 3, (iw - 16) * frac, 2, 1, pal.hudProgress, 0.9);
    } else {
      const fpsTxt = (typeof window.__erosclientFPS === 'number' ? window.__erosclientFPS : 60) + ' fps';
      samT(ix + 10, iy + 7, '●', pal.accent, 1, false, 8);
      samT(ix + 24, iy + 7, fpsTxt, pal.text, 0.9, false, 9, iw - 32);
    }
  }
}

/* 双击复位 / 多指缩放入口（main.js 在 touchend 检测后调用） */
window.__erosSamTargetReset = function () {
  const th = SST.TargetHUD; th.scale = 1;
  th.x = (typeof W !== 'undefined' ? W : 800) / 2 + 8;
  th.y = (typeof H !== 'undefined' ? H : 600) / 2 + 4;
};
window.__erosSamHudScale = function (mul) {
  const th = SST.TargetHUD; th.scale = clamp(th.scale * mul, 0.5, 3);
};
window.__erosSamStyle = 'Samsara';
/* 严格模式块级函数不跨段可见：显式导出到 window 供 drawClickGui 分派 */
window.drawSamsaraClickGui = drawSamsaraClickGui;

} catch (_e) {
  try { window.__SX_FAIL.push('modules/Visual/SkinSamsara.js'); } catch (_) {}
  try { __SX_ERRS.push('SEG@modules/Visual/SkinSamsara.js: ' + (_e && _e.message)); } catch (_) {}
}
