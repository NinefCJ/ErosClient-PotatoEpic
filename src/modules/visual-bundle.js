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

;window.__SXSEG='modules/Visual/SkinMoon.js';
/* ═══════════════════════════════════════════════════════════════════════════
   ClickGui — Moon 风格（移植自 MoonUI-source · moon-rebase UI 白底版）

   规格取自 UI_ANALYSIS.md（Material 3 / HCT 27 角色，逐值对齐原 Java）：
     白底、分类面板窗口、模块行 rounded(4.5)/直角(0) 两态、开关 23.4x15、
     滑块拇指 11.5x11.5、下拉圆角 5、紫→青渐变阴影。
   动效：开关颜色/位移/尺寸 100ms 线性；面板淡入/缩放 200ms。

   与 ClickGui 主体、Samsara/Vesper 段同处 __erosclientStartUI 作用域，复用
   ctx/S/W/H/K/CX/CY/rgb/lerp/clamp/MODS/BY_CAT/CATS/getMod/setModuleOn/
   _solF/_solLong/uiSetOpen/FX/fxBlur/modName 等。
   ═══════════════════════════════════════════════════════════════════════════ */
try {

/* 原设计字号 8-9px 偏小（用户反馈"过小"），统一在 mFont 里乘 MOON.FONT_K 放大；
 * 行高/开关同步放大，保持比例。设计画布尺寸不变，靠 fit 铺满视口。 */
const MOON = {
  W:1000, H:600, TOP:0, GAP:12, PAD:12, ROW_H:31, ROW_R:5.5,
  CAT_W:170, SW_W:29, SW_H:19, THUMB:14, FONT_K:1.32, SET_H:30
};
const MOON_SEEDS = {
  Seed1:[103,80,164], Seed2:[33,150,180], Seed3:[230,90,140],
  Seed4:[60,170,120], Seed5:[200,140,50], Seed6:[120,110,220]
};
const MST = { cat:0, open:{}, scroll:0, sE:0, drag:null, inited:false, seed:0, map:new Map() };

function moonPal() {
  const cg = getMod('ClickGui');
  let name = 'Seed1';
  try { const s = cg && cg.settings.find(x => x.n==='Moon Color'); if (s && s.vals) name = s.vals[s.v]||'Seed1'; } catch(_){}
  const acc = MOON_SEEDS[name] || MOON_SEEDS.Seed1;
  return {
    acc: acc, acc2: [81,216,239],
    bg:[255,255,255], panel:[248,249,252], panelAlt:[238,240,246],
    text:[28,30,36], textDim:[110,118,128], enabledText: acc,
    line:[224,226,232], field:[240,242,247], shadow:[139,108,255]
  };
}
function mFont(px,bold){ctx.font=(bold?'700 ':'400 ')+Math.round(px*MOON.FONT_K*100)/100+'px "Inter","Product Sans","Segoe UI","Microsoft YaHei",sans-serif';ctx.textBaseline='top';ctx.textAlign='left';}
function mW(s,px,b){mFont(px,b);return ctx.measureText(String(s)).width;}
function mT(x,y,s,c,a,b,px,maxW){
  if(s===undefined||s===null||s===''||a<=0.004)return;
  mFont(px,b);
  if(maxW&&ctx.measureText(String(s)).width>maxW){let z=String(s);while(z.length>1&&ctx.measureText(z+'…').width>maxW)z=z.slice(0,-1);s=z+'…';}
  ctx.globalAlpha=clamp(a,0,1);ctx.fillStyle=rgb(c,1);ctx.fillText(String(s),Math.round(x*2)/2,Math.round(y*2)/2);ctx.globalAlpha=1;
}
function mRR(x,y,w,h,r){if(w<0){x+=w;w=-w;}if(h<0){y+=h;h=-h;}r=Math.max(0,Math.min(r,w/2,h/2));ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();}
function mFill(x,y,w,h,r,c,a){if(w<=0||h<=0||a<=0.002)return;mRR(x,y,w,h,r);ctx.fillStyle=rgb(c,a);ctx.fill();}
function mStroke(x,y,w,h,r,c,a,lw){if(w<=0||h<=0||a<=0.002)return;mRR(x,y,w,h,r);ctx.strokeStyle=rgb(c,a);ctx.lineWidth=lw||1;ctx.stroke();}
function mHit(mx,my,x,y,w,h){return mx>=x&&mx<=x+w&&my>=y&&my<=y+h;}
function mAnim(k,t,dt,rate){const c=MST.map.has(k)?MST.map.get(k):t;const n=c+(t-c)*(1-Math.exp(-rate*dt));MST.map.set(k,n);return n;}

function drawMoonClickGui(a,dt){
  dt=Math.min(0.05,dt||0.016);
  if(!getMod('ClickGui'))return;
  const pal=moonPal();
  const mob=(typeof EROSCLIENT_MOBILE!=='undefined')&&EROSCLIENT_MOBILE;
  // 移植皮肤自带视口 fit，不再乘全局 K（否则在 1200px 宽屏二次缩到 ~0.7，字号发虚）
  const s0=Math.max(0.0001,(S.inScale||0.99));
  const pf=mob?1:Math.min(1,(W-40)/MOON.W,(H-40)/MOON.H);
  const s=s0*pf;
  const gmx=CX+(S.mx-CX)/s,gmy=CY+(S.my-CY)/s;
  const vw=W/s,vh=H/s;
  ctx.save();ctx.translate(CX,CY);ctx.scale(s,s);ctx.translate(-CX,-CY);

  const pw=mob?Math.min(vw-16,560):MOON.W;
  const ph=mob?Math.min(vh-24,620):MOON.H;
  const x0=CX-pw/2,y0=CY-ph/2;
  const railW=mob?44:56;
  const list=(window._solF||((a)=>a))(BY_CAT[MST.cat]||[]);

  MST.sE=mAnim('__mScroll',MST.scroll,dt,18);
  const clk=S.clicked,dn=S.down,long=(typeof window._solLong==='function')&&window._solLong();

  // 背景点击关闭
  if(clk[0]&&!mHit(gmx,gmy,x0,y0,pw,ph)){try{uiSetOpen(false);}catch(_){S.open=false;}ctx.restore();return;}

  // rail 分类
  const bW=mob?34:38,bH=mob?34:38,gap=10;
  const railTop=y0+20;
  let railHit=-1;
  for(let i=0;i<CATS.length;i++){
    const by=railTop+i*(bH+gap);
    if(mHit(gmx,gmy,x0+6,by,bW,bH)){railHit=i;break;}
  }
  if(clk[0]&&railHit>=0){MST.cat=railHit;MST.scroll=0;MST.sE=0;}

  // 内容区滚动（标题单独占一行，内容从标题下方开始，避免 COMBAT 与第一行的字重叠）
  const HEAD_Y=y0+14, CONTENT_TOP=y0+36;
  const cx=x0+railW+MOON.PAD,cy=CONTENT_TOP,cw=pw-railW-MOON.PAD*2,chh=ph-(CONTENT_TOP-y0)-16;
  const rowVH=MOON.ROW_H+6;
  let totalH=0;
  const openRows=[];
  for(const m of list){
    const isOpen=!!MST.open[m.name];
    let h=MOON.ROW_H;
    if(isOpen){const sts=(m.settings||[]).filter(x=>x&&x.t!=='k');h+=sts.length*MOON.SET_H+8;}
    openRows.push({m:m,h:h,open:isOpen});
    totalH+=h+4;
  }
  const maxScroll=Math.max(0,totalH-chh);
  if(MST.scroll>maxScroll)MST.scroll=maxScroll;
  if(S.wheel&&mHit(gmx,gmy,cx,cy,cw,chh))MST.scroll=clamp(MST.scroll+S.wheel*40,0,maxScroll);
  if(dn[0]&&!MST.drag&&mHit(gmx,gmy,cx,cy,cw,chh))MST.drag={y0:gmy,s0:MST.scroll};
  if(MST.drag){if(dn[0])MST.scroll=clamp(MST.drag.s0-(gmy-MST.drag.y0),0,maxScroll);else MST.drag=null;}

  // 行命中：左键开关/调值，右键（桌面）或长按（移动端）展开设置，右键设置项反向切枚举
  if((clk[0]||clk[1])&&mHit(gmx,gmy,cx,cy,cw,chh)){
    let ry=cy-MST.sE;
    for(const r of openRows){
      if(ry>r.h+cy+chh||ry+r.h<cy){ry+=r.h+4;continue;}
      if(mHit(gmx,gmy,cx,ry,cw,MOON.ROW_H)){
        if(clk[1]||long){MST.open[r.m.name]=!MST.open[r.m.name];}
        else{try{setModuleOn(r.m,!r.m.on);}catch(_){r.m.on=!r.m.on;}}
      } else if(r.open){
        let sy=ry+MOON.ROW_H+4;
        for(const st of (r.m.settings||[]).filter(x=>x&&x.t!=='k')){
          if(mHit(gmx,gmy,cx,sy,cw,MOON.SET_H)){
            if(clk[1]){ if(st.t==='e'&&st.vals&&st.vals.length)st.v=((Number(st.v)||0)-1+st.vals.length)%st.vals.length; }
            else moonApply(st,gmx,cx,cw,sy);
          }
          sy+=MOON.SET_H;
        }
      }
      ry+=r.h+4;
    }
  }

  // 绘制面板
  mFill(x0,y0,pw,ph,10,pal.bg,1);
  mStroke(x0,y0,pw,ph,10,pal.line,1,1);
  // rail
  mFill(x0,y0,railW,ph,10,pal.panelAlt,1);
  mFill(x0+railW-1,y0,1,ph,0,pal.line,1);
  for(let i=0;i<CATS.length;i++){
    const by=railTop+i*(bH+gap),on=i===MST.cat;
    if(on)mFill(x0+6,by,bW,bH,8,pal.acc,0.16);
    const ic=['⚔','➤','♟','◉','⚙'][i]||'•';
    mT(x0+6+bW/2-mW(ic,15,false)/2,by+9,ic,on?pal.acc:pal.textDim,1,false,15);
  }
  // 标题（独占一行，内容从 CONTENT_TOP 开始）
  mT(cx,HEAD_Y,(typeof window.__erosclientCatCN==='function'?window.__erosclientCatCN(CATS[MST.cat]||'Combat'):null)||(CATS[MST.cat]||'Combat').toUpperCase(),pal.text,1,true,12);
  // 滚动内容
  ctx.save();ctx.beginPath();ctx.rect(cx,cy,cw,chh);ctx.clip();
  let ry=cy-MST.sE;
  for(const r of openRows){
    const on=!!r.m.on;
    mFill(cx,ry,cw,MOON.ROW_H,4.5,on?pal.acc:[240,242,247],on?0.14:0.7);
    mT(cx+8,ry+7,modName(r.m),on?pal.enabledText:pal.text,1,false,9.3,cw-60);
    mSwitch(cx+cw-32,ry+5,on,on?1:0,pal);
    if(r.open){
      let sy=ry+MOON.ROW_H+4;
      for(const st of (r.m.settings||[]).filter(x=>x&&x.t!=='k')){
        mSetting(st,cx,sy,cw,24,pal);
        sy+=MOON.SET_H;
      }
    }
    ry+=r.h+4;
  }
  ctx.restore();
  if(maxScroll>1){const th=Math.max(20,chh*chh/(chh+maxScroll));mFill(cx+cw-3,cy+(chh-th)*(MST.sE/maxScroll),3,th,1.5,pal.acc,0.5);}
  ctx.restore();
  window.__erosMoonDragBusy=function(){return !!MST.drag;};
  window.__erosMoonScrollBy=function(d){MST.scroll=clamp(MST.scroll+d,0,maxScroll||0);};
}
function mSwitch(x,y,on,t,pal){
  const w=MOON.SW_W,h=MOON.SW_H,r=h/2;
  mFill(x,y,w,h,r,on?pal.acc:[196,200,210],on?1:0.8);
  ctx.beginPath();ctx.arc(x+r+(w-h)*t,y+r,r-2,0,Math.PI*2);ctx.fillStyle=rgb([255,255,255],1);ctx.fill();
}
function mVal(s){if(!s)return'';if(s.t==='b')return s.v?'true':'false';if(s.t==='n')return (Number.isFinite(s.v)?s.v:0).toFixed(1);if(s.t==='e'&&s.vals)return s.vals[s.v]||'';if(s.t==='c'&&Array.isArray(s.v))return '#'+s.v.slice(0,3).map(x=>('0'+Math.round(x).toString(16)).slice(-2)).join('');return String(s.v===undefined?'…':s.v);}
function mSetting(s,x,y,w,h,pal){
  h=h||MOON.SET_H;
  mT(x+9,y+7,s.n||'',pal.textDim,1,false,8,w*0.5);
  const v=mVal(s);
  if(s.t==='b'){mSwitch(x+w-36,y+(h-MOON.SW_H)/2,!!s.v,s.v?1:0,pal);}
  else if(s.t==='n'){
    const min=Number(s.min)||0,max=Number(s.max)||1,f=clamp((Number(s.v)-min)/Math.max(1e-6,max-min),0,1);
    const sx=x+9,sw=w-84;
    mFill(sx,y+h-11,sw,4,2,pal.line,1);
    mFill(sx,y+h-11,sw*f,4,2,pal.acc,1);
    ctx.beginPath();ctx.arc(sx+sw*f,y+h-9,MOON.THUMB/2,0,Math.PI*2);ctx.fillStyle=rgb(pal.acc,1);ctx.fill();
    mT(x+w-62,y+7,v,pal.text,1,false,8,58);
  } else {
    mFill(x+w-136,y+4,128,22,5,pal.field,1);
    mT(x+w-128,y+9,v,pal.text,1,false,8.04,112);
  }
}
function moonApply(s,mx,x,w,y){
  if(s.t==='b')s.v=s.v?0:1;
  else if(s.t==='n'){
    const min=Number.isFinite(s.min)?s.min:0,max=Number.isFinite(s.max)&&s.max>min?s.max:(min+1),step=Number.isFinite(s.step)&&s.step>0?s.step:0.01;
    const sx=x+9,sw=w-84,f=clamp(Number.isFinite((mx-sx)/sw)?(mx-sx)/sw:0,0,1);
    const nv=min+f*(max-min);
    s.v=(typeof snapSetting==='function')?snapSetting(nv,min,max,step,s.v)
      :clamp(Number.isFinite(nv)?Math.round(nv/step)*step:min,min,max);
  } else if(s.t==='e'&&s.vals)s.v=(Number(s.v)+1)%s.vals.length;
  else if(s.t==='c'&&Array.isArray(s.v)){try{S.picker=s;}catch(_){}}
}
window.__erosMoonStyle='Moon';
/* 严格模式块级函数不跨段可见：显式导出到 window 供 drawClickGui 分派 */
window.drawMoonClickGui = drawMoonClickGui;
}catch(_e){try{window.__SX_FAIL.push('modules/Visual/SkinMoon.js');}catch(_){}try{__SX_ERRS.push('SEG@modules/Visual/SkinMoon.js: '+(_e&&_e.message));}catch(_){}}

;window.__SXSEG='modules/Visual/SkinKrs.js';
/* ═══════════════════════════════════════════════════════════════════════════
   ClickGui — Krs 风格（移植自 KrsUI-src · NanoVGTheme / NanoVGClickGuiScreen）

   规格取自 C.kt / KrsView.kt / Model.kt：
     面板顶 #FFFFFFE4 底 #FAFDF0F0、边框顶 rgba(0,0,0,0.13) 底 rgba(0,0,0,0.055)、
     强调 #1A1E24（深墨）、图标 Material Icons、浅色圆角卡片 + 投影。
   分类：Combat/Movement/Player/Level/Exploit/Render/Dev。

   与 ClickGui 主体、Samsara/Vesper/Moon 段同处 __erosclientStartUI 作用域。
   ═══════════════════════════════════════════════════════════════════════════ */
try {

/* 原设计字号 8.5-9.5px 偏小（用户反馈"过小"），在 kFont 统一放大；
 * 行高同步放大保持比例。 */
const KRS={W:960,H:600,NAV:120,GAP:10,ROW:31,R:10,FONT_K:1.3,SET_H:30};
const KRST={cat:0,open:{},scroll:0,sE:0,drag:null,map:new Map()};
function krsPal(){
  return {
    acc:[26,30,36],accSoft:[110,118,128],cyan:[26,30,36],
    pTop:[255,255,255],pBot:[250,253,253],sel:[235,238,242],
    text:[30,34,40],dim:[110,118,128],line:[220,224,230],
    field:[244,246,249],shadow:[0,0,0]
  };
}
function kFont(px,b){ctx.font=(b?'700 ':'500 ')+Math.round(px*KRS.FONT_K*100)/100+'px "Noto Sans SC","Inter","Product Sans","Segoe UI","Microsoft YaHei",sans-serif';ctx.textBaseline='top';ctx.textAlign='left';}
function kW(s,px,b){kFont(px,b);return ctx.measureText(String(s)).width;}
function kT(x,y,s,c,a,b,px,maxW){if(s===undefined||s===null||s===''||a<=0.004)return;kFont(px,b);if(maxW&&ctx.measureText(String(s)).width>maxW){let z=String(s);while(z.length>1&&ctx.measureText(z+'…').width>maxW)z=z.slice(0,-1);s=z+'…';}ctx.globalAlpha=clamp(a,0,1);ctx.fillStyle=rgb(c,1);ctx.fillText(String(s),Math.round(x*2)/2,Math.round(y*2)/2);ctx.globalAlpha=1;}
function kRR(x,y,w,h,r){if(w<0){x+=w;w=-w;}if(h<0){y+=h;h=-h;}r=Math.max(0,Math.min(r,w/2,h/2));ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();}
function kFill(x,y,w,h,r,c,a){if(w<=0||h<=0||a<=0.002)return;kRR(x,y,w,h,r);ctx.fillStyle=rgb(c,a);ctx.fill();}
function kStroke(x,y,w,h,r,c,a,lw){if(w<=0||h<=0||a<=0.002)return;kRR(x,y,w,h,r);ctx.strokeStyle=rgb(c,a);ctx.lineWidth=lw||1;ctx.stroke();}
function kHit(mx,my,x,y,w,h){return mx>=x&&mx<=x+w&&my>=y&&my<=y+h;}
function kAnim(k,t,dt,rate){const c=KRST.map.has(k)?KRST.map.get(k):t;const n=c+(t-c)*(1-Math.exp(-rate*dt));KRST.map.set(k,n);return n;}

function drawKrsClickGui(a,dt){
  dt=Math.min(0.05,dt||0.016);
  if(!getMod('ClickGui'))return;
  const pal=krsPal();
  const mob=(typeof EROSCLIENT_MOBILE!=='undefined')&&EROSCLIENT_MOBILE;
  // 移植皮肤自带视口 fit，不再乘全局 K（否则 1200px 宽屏二次缩到 ~0.7，字号发虚）
  const s0=Math.max(0.0001,(S.inScale||0.99));
  const pf=mob?1:Math.min(1,(W-40)/KRS.W,(H-40)/KRS.H);
  const s=s0*pf;
  const gmx=CX+(S.mx-CX)/s,gmy=CY+(S.my-CY)/s;
  const vw=W/s,vh=H/s;
  ctx.save();ctx.translate(CX,CY);ctx.scale(s,s);ctx.translate(-CX,-CY);

  const pw=mob?Math.min(vw-16,600):KRS.W;
  const ph=mob?Math.min(vh-24,620):KRS.H;
  const x0=CX-pw/2,y0=CY-ph/2;
  const navW=mob?100:KRS.NAV;
  const list=(window._solF||((a)=>a))(BY_CAT[KRST.cat]||[]);
  const clk=S.clicked,dn=S.down,long=(typeof window._solLong==='function')&&window._solLong();

  KRST.sE=kAnim('__kScroll',KRST.scroll,dt,18);
  if(clk[0]&&!kHit(gmx,gmy,x0,y0,pw,ph)){try{uiSetOpen(false);}catch(_){S.open=false;}ctx.restore();return;}

  // 左侧导航
  const navTop=y0+16,navItem=mob?38:42;
  let navHit=-1;
  for(let i=0;i<CATS.length;i++){const ny=navTop+i*navItem;if(kHit(gmx,gmy,x0+8,ny,navW-16,navItem-6)){navHit=i;break;}}
  if(clk[0]&&navHit>=0){KRST.cat=navHit;KRST.scroll=0;KRST.sE=0;}

  const cx=x0+navW+KRS.GAP,cy=y0+16,cw=pw-navW-KRS.GAP*2,chh=ph-32;
  let totalH=0;
  const rows=[];
  for(const m of list){
    const open=!!KRST.open[m.name];
    let h=KRS.ROW;
    if(open){const sts=(m.settings||[]).filter(x=>x&&x.t!=='k');h+=sts.length*KRS.SET_H+8;}
    rows.push({m:m,h:h,open:open});totalH+=h+5;
  }
  const maxScroll=Math.max(0,totalH-chh);
  if(KRST.scroll>maxScroll)KRST.scroll=maxScroll;
  if(S.wheel&&kHit(gmx,gmy,cx,cy,cw,chh))KRST.scroll=clamp(KRST.scroll+S.wheel*40,0,maxScroll);
  if(dn[0]&&!KRST.drag&&kHit(gmx,gmy,cx,cy,cw,chh))KRST.drag={y0:gmy,s0:KRST.scroll};
  if(KRST.drag){if(dn[0])KRST.scroll=clamp(KRST.drag.s0-(gmy-KRST.drag.y0),0,maxScroll);else KRST.drag=null;}

  // 行命中：左键开关/调值，右键（桌面）或长按（移动端）展开设置，右键设置项反向切枚举
  if((clk[0]||clk[1])&&kHit(gmx,gmy,cx,cy,cw,chh)){
    let ry=cy-KRST.sE;
    for(const r of rows){
      if(ry>r.h+cy+chh||ry+r.h<cy){ry+=r.h+5;continue;}
      if(kHit(gmx,gmy,cx,ry,cw,KRS.ROW)){
        if(clk[1]||long)KRST.open[r.m.name]=!KRST.open[r.m.name];
        else{try{setModuleOn(r.m,!r.m.on);}catch(_){r.m.on=!r.m.on;}}
      }else if(r.open){
        let sy=ry+KRS.ROW+4;
        for(const st of (r.m.settings||[]).filter(x=>x&&x.t!=='k')){
          if(kHit(gmx,gmy,cx,sy,cw,KRS.SET_H)){
            if(clk[1]){if(st.t==='e'&&st.vals&&st.vals.length)st.v=((Number(st.v)||0)-1+st.vals.length)%st.vals.length;}
            else kApply(st,gmx,cx,cw);
          }
          sy+=KRS.SET_H;
        }
      }
      ry+=r.h+5;
    }
  }

  // 面板投影
  if(FX()>0){ctx.save();ctx.shadowColor='rgba(0,0,0,0.4)';ctx.shadowBlur=fxBlur(24);ctx.shadowOffsetY=8;kFill(x0,y0,pw,ph,KRS.R,[0,0,0],0.5);ctx.restore();}
  const bg=ctx.createLinearGradient(x0,y0,x0,y0+ph);
  bg.addColorStop(0,rgb(pal.pTop,0.94));bg.addColorStop(1,rgb(pal.pBot,0.96));
  kRR(x0,y0,pw,ph,KRS.R);ctx.fillStyle=bg;ctx.fill();
  kStroke(x0,y0,pw,ph,KRS.R,pal.line,1,1);
  // 导航背景
  kFill(x0,y0,navW,ph,KRS.R,pal.sel,0.6);
  kFill(x0+navW-1,y0,1,ph,0,pal.line,1);
  kT(x0+12,y0+18,'KRS',pal.acc,1,true,13);
  for(let i=0;i<CATS.length;i++){
    const ny=navTop+i*navItem,on=i===KRST.cat;
    if(on)kFill(x0+6,ny,navW-12,navItem-6,7,[255,255,255],0.95);
    const _lbl=(typeof window.__erosclientCatCN==='function'?window.__erosclientCatCN(CATS[i]):null)||CATS[i];
    kT(x0+16,ny+11,_lbl,on?pal.acc:pal.dim,1,on,9.5,navW-24);
  }
  // 内容
  ctx.save();ctx.beginPath();ctx.rect(cx,cy,cw,chh);ctx.clip();
  let ry=cy-KRST.sE;
  for(const r of rows){
    const on=!!r.m.on;
    kFill(cx,ry,cw,KRS.ROW,7,on?pal.sel:[255,255,255],on?1:0.8);
    kStroke(cx,ry,cw,KRS.ROW,7,pal.line,on?0.4:0.7,1);
    kT(cx+10,ry+6,modName(r.m),on?pal.acc:pal.text,1,on,9.5,cw-60);
    kSwitch(cx+cw-34,ry+7,on,on?1:0,pal);
    if(r.open){
      let sy=ry+KRS.ROW+4;
      for(const st of (r.m.settings||[]).filter(x=>x&&x.t!=='k')){kSetting(st,cx,sy,cw,KRS.SET_H,pal);sy+=KRS.SET_H;}
    }
    ry+=r.h+5;
  }
  ctx.restore();
  ctx.restore();
  window.__erosKrsDragBusy=function(){return !!KRST.drag;};
  window.__erosKrsScrollBy=function(d){KRST.scroll=clamp(KRST.scroll+d,0,maxScroll||0);};
}
function kSwitch(x,y,on,t,pal){const w=22,h=11,r=h/2;kFill(x,y,w,h,r,on?pal.acc:[190,196,204],0.9);ctx.beginPath();ctx.arc(x+r+(w-h)*t,y+r,r-2,0,Math.PI*2);ctx.fillStyle=rgb([255,255,255],1);ctx.fill();}
function kVal(s){if(!s)return'';if(s.t==='b')return s.v?'true':'false';if(s.t==='n')return (Number.isFinite(s.v)?s.v:0).toFixed(1);if(s.t==='e'&&s.vals)return s.vals[s.v]||'';if(s.t==='c'&&Array.isArray(s.v))return '#'+s.v.slice(0,3).map(x=>('0'+Math.round(x).toString(16)).slice(-2)).join('');return String(s.v===undefined?'…':s.v);}
function kSetting(s,x,y,w,h,pal){
  kT(x+10,y+6,s.n||'',pal.dim,1,false,8.5,w*0.5);
  const v=kVal(s);
  if(s.t==='b')kSwitch(x+w-36,y+7,!!s.v,s.v?1:0,pal);
  else if(s.t==='n'){
    const min=Number(s.min)||0,max=Number(s.max)||1,f=clamp((Number(s.v)-min)/Math.max(1e-6,max-min),0,1);
    const sx=x+10,sw=w-80;
    kFill(sx,y+11,sw,3,1.5,pal.line,1);kFill(sx,y+11,sw*f,3,1.5,pal.acc,1);
    ctx.beginPath();ctx.arc(sx+sw*f,y+12.5,4.5,0,Math.PI*2);ctx.fillStyle=rgb(pal.acc,1);ctx.fill();
    kT(x+w-64,y+6,v,pal.text,1,false,8.5,58);
  }else{kFill(x+w-130,y+3,120,20,5,pal.field,1);kT(x+w-124,y+8,v,pal.text,1,false,8.5,108);}
}
function kApply(s,mx,x,w){
  if(s.t==='b')s.v=s.v?0:1;
  else if(s.t==='n'){
    const min=Number.isFinite(s.min)?s.min:0,max=Number.isFinite(s.max)&&s.max>min?s.max:(min+1),step=Number.isFinite(s.step)&&s.step>0?s.step:0.01;
    const sx=x+10,sw=w-80,f=clamp(Number.isFinite((mx-sx)/sw)?(mx-sx)/sw:0,0,1);
    const nv=min+f*(max-min);
    s.v=(typeof snapSetting==='function')?snapSetting(nv,min,max,step,s.v)
      :clamp(Number.isFinite(nv)?Math.round(nv/step)*step:min,min,max);
  }else if(s.t==='e'&&s.vals)s.v=(Number(s.v)+1)%s.vals.length;
  else if(s.t==='c'&&Array.isArray(s.v)){try{S.picker=s;}catch(_){}}
}
window.__erosKrsStyle='Krs';
/* 严格模式块级函数不跨段可见：显式导出到 window 供 drawClickGui 分派 */
window.drawKrsClickGui = drawKrsClickGui;
}catch(_e){try{window.__SX_FAIL.push('modules/Visual/SkinKrs.js');}catch(_){}try{__SX_ERRS.push('SEG@modules/Visual/SkinKrs.js: '+(_e&&_e.message));}catch(_){}}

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
  /* 事件映射：物理右键 -> clicked[1]、中键 -> clicked[2]（见 src/ui/main.js pointerdown）。
   * 旧版误把 clicked[2] 当右键，导致 Rise 主题右键反向切枚举失效、中键反而触发右键。 */
  GX_=gx;GY_=gy;TAP_=!!(S.clicked&&S.clicked[0]);RCLK_=!!(S.clicked&&S.clicked[1]);
  /* 侧栏分类命中先于模块行处理，避免被模块行的 TAP_DONE 吞掉 */
  if(TAP_&&gx>=0&&gx<=SB&&gy>=40&&gy<=40+RISE_CATS.length*19.5){
    const ci=clamp(Math.floor((gy-45.5+5)/19.5),0,RISE_CATS.length-1);
    const cy0=45.5+ci*19.5;
    if(gy>=cy0-5&&gy<=cy0+17&&gx<=70)riseSetCat(ci);
  }
  const clk=!!(S.clicked&&S.clicked[0]),rclk=!!(S.clicked&&S.clicked[1]);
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

/* ═══════════════════════════════════════════════════════════════════════════
   ClickGui — NextGen 7.0.0 风格（视觉参考 LoHJG/rise-potatoepic r3.0.1）
   源自 rise/src/nextgen.js：
     · 深色玻璃双栏：PANEL [23,26,33] / SECONDARY [18,20,25] / PILL [32,37,47]
     · 左侧 96u 侧栏 + 7 页胶囊导航（Home / Combat / Movement / Render /
       Utility / Themes / Client），选中态走主题渐变 + 柔和外发光
     · 右侧圆角卡片（9u）网格：卡头 38u、图标字形、开关胶囊、设置行 15u
     · 主题色沿用上游 themes695.json 的 39 套渐变（RISE_THEMES）
     · EXPO / QUINT 动画曲线、顶部微光、hover 渐显
   交互完全落在 ErosClient 既有 canvas 契约上：GX_/GY_/TAP_/clkHit，
   数值写入走 snapSetting，模块开关走 setModuleOn，默认不改变任何模块状态。
   ═══════════════════════════════════════════════════════════════════════════ */
const NG_W = 1030, NG_H = NG_W * 0.75, NG_U = NG_W / 400;
const NG_u = (v) => v * NG_U;
const NG_PANEL = [23, 26, 33], NG_SECOND = [18, 20, 25], NG_TRACK = [23, 26, 33];
const NG_PILL = [32, 37, 47], NG_WHITE = [255, 255, 255];
const NG_EXPO = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const NG_QUINT = (t) => 1 - Math.pow(1 - Math.min(1, t), 5);
const NG_PAGES = [
  { key: 'HOME', label: '首页', tag: 'HOME', ic: '\uF341' },
  { key: 'Combat', label: '战斗', tag: 'COMBAT', ic: '\uF030' },
  { key: 'Movement', label: '移动', tag: 'MOVEMENT', ic: '\uEC82' },
  { key: 'Visual', label: '视觉', tag: 'RENDER', ic: '\uEA9A' },
  { key: 'Misc', label: '杂项', tag: 'UTILITY', ic: '\uF07B' },
  { key: 'THEME', label: '主题', tag: 'THEMES', ic: '\uEB01' },
  { key: 'CLIENT', label: '客户端', tag: 'CLIENT', ic: '\uEB20' }
];
const NG_TAGS = [
  { key: 'Combat', label: 'COMBAT', col: [235, 92, 112] },
  { key: 'Movement', label: 'MOVEMENT', col: [79, 199, 200] },
  { key: 'Visual', label: 'RENDER', col: [164, 126, 255] },
  { key: 'Misc', label: 'UTILITY', col: [246, 184, 96] },
  { key: 'Sandbox', label: 'GHOST', col: [112, 206, 255] },
  { key: 'Client', label: 'CLIENT', col: [180, 186, 204] }
];
const NGST = {
  page: 0, scroll: 0, scrollT: 0, maxScroll: 0,
  ox: 0, oy: 0, drag: null, dragBusy: false,
  open: Object.create(null), hover: '', lastT: 0
};
function ngAcc(y) {
  const c = riseAcc(y || 0);
  return [Math.max(0, Math.min(255, c[0])), Math.max(0, Math.min(255, c[1])), Math.max(0, Math.min(255, c[2]))];
}
function ngFont(px, b) {
  ctx.font = (b ? '700 ' : '400 ') + Math.round(px * 100) / 100 + 'px "Product Sans","Segoe UI","Microsoft YaHei",sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
}
function ngW(s, px, b) { ngFont(px, b); return ctx.measureText(String(s == null ? '' : s)).width; }
function ngT(x, y, s, c, a, b, px, maxW) {
  if (s === undefined || s === null || s === '' || a <= 0.004) return;
  ngFont(px, b);
  let z = String(s);
  if (maxW && ctx.measureText(z).width > maxW) {
    while (z.length > 1 && ctx.measureText(z + '\u2026').width > maxW) z = z.slice(0, -1);
    z += '\u2026';
  }
  ctx.globalAlpha = clamp(a, 0, 1);
  ctx.fillStyle = rgb(c, 1);
  ctx.fillText(z, Math.round(x * 2) / 2, Math.round(y * 2) / 2);
  ctx.globalAlpha = 1;
}
function ngFill(x, y, w, h, r, c, a) { riseFill(x, y, w, h, r, c, a); }
function ngGrad(x, y, w, h, r, c1, c2, a) { riseGrad(x, y, w, h, r, c1, c2, a); }
function ngStroke(x, y, w, h, r, c, a, lw) { riseStroke(x, y, w, h, r, c, a, lw); }
function ngPill(x, y, w, h, r, c, a) { riseFill(x, y, w, h, r, c, a); }
function ngGlow(x, y, w, h, r, c, a) { riseGlow(x, y, w, h, r, c, a); }
function ngHit(x, y, w, h) { return riseHit(GX_, GY_, x, y, w, h); }
function ngHover(x, y, w, h) { return ngHit(x, y, w, h) ? 1 : 0; }
function ngToggle(x, y, on, al, acc) {
  const w = NG_u(16.2), h = NG_u(7.2);
  ngPill(x, y, w, h, h / 2, NG_TRACK, al);
  if (on > 0.002) ngPill(x, y, w, h, h / 2, acc, al * on);
  const knob = on > 0.5 ? NG_TRACK : [242, 244, 248];
  ngPill(x + NG_u(1.27) + NG_u(7.67) * on, y + NG_u(1.27), NG_u(6), NG_u(4.67), NG_u(2.33), knob, al);
}
function ngIconGlyph(key) {
  const hit = NG_TAGS.find((t) => t.key === key);
  return hit ? hit.label.slice(0, 1) : 'E';
}
function ngIconColor(key) {
  const hit = NG_TAGS.find((t) => t.key === key);
  return hit ? hit.col : [180, 186, 204];
}
function ngPageMods(page) {
  const k = NG_PAGES[page] && NG_PAGES[page].key;
  if (k === 'HOME') {
    const all = MODS.slice();
    const q = String(RST.query || (typeof window.__erosSearchQuery === 'function' ? window.__erosSearchQuery() : '') || '').trim().toLowerCase();
    if (!q) return all.slice(0, 120);
    return all.filter((m) => {
      const n = String(modName(m) || '').toLowerCase(), en = String(m.name || '').toLowerCase();
      return n.indexOf(q) >= 0 || en.indexOf(q) >= 0 || (m.__erosHay && m.__erosHay.indexOf(q) >= 0);
    });
  }
  if (k === 'CLIENT') return (BY_CAT[CATS.indexOf('Client')] || []).slice();
  return (BY_CAT[CATS.indexOf(k)] || []).slice();
}
function ngRowLayout(m) {
  const out = [];
  let vy = NG_u(38);
  const ss = (m.settings || []).filter((s) => s && s.vis !== false && s.n !== 'Visible' && s.t !== 'c');
  for (let i = 0; i < ss.length; i++) {
    const s = ss[i];
    const h = NG_u(s.t === 's' ? 22 : 15);
    out.push({ s, y: vy, h, i });
    vy += h;
  }
  return { rows: out, height: Math.max(NG_u(38), vy + NG_u(6)) };
}
function ngSetNum(m, s, v) {
  const mn = Number.isFinite(+s.min) ? +s.min : 0;
  const mx = Number.isFinite(+s.max) ? +s.max : 100;
  const st = (+s.step) > 0 ? +s.step : 0;
  const clean = Number.isFinite(v) ? clamp(v, mn, mx) : mn;
  if (typeof snapSetting === 'function') {
    s.v = snapSetting(clean, mn, mx, st, s.v);
  } else {
    s.v = st ? clamp(Math.round((clean - mn) / st) * st + mn, mn, mx) : clean;
  }
}
function ngDrawSwitchRow(m, s, x, y, w, al, acc) {
  const fs = NG_u(8);
  ngT(x + NG_u(6), y + NG_u(1), s.n, NG_WHITE, 0.86 * al, false, fs, w - NG_u(48));
  const rx = x + w - NG_u(19);
  const on = Number(s.v) ? 1 : 0;
  ngToggle(rx - NG_u(16.2), y + NG_u(0.4), on, al, acc);
  if (ngHit(x + NG_u(2), y - NG_u(2), w - NG_u(4), NG_u(13)) && RISE_TAP()) {
    s.v = on ? 0 : 1;
    RISE_TAP_DONE();
  }
}
function ngDrawEnumRow(m, s, x, y, w, al, acc) {
  const fs = NG_u(8);
  const cur = String((s.vals && s.vals[s.v]) || '');
  ngT(x + NG_u(6), y + NG_u(1), s.n, NG_WHITE, 0.86 * al, false, fs, w - NG_u(70));
  const vw = ngW(cur, fs, false);
  ngT(x + w - NG_u(6) - vw, y + NG_u(1), cur, acc, al, false, fs);
  ngT(x + w - NG_u(4), y + NG_u(0.6), '\u203A', NG_WHITE, 0.52 * al, false, NG_u(10));
  if (ngHit(x + NG_u(2), y - NG_u(2), w - NG_u(4), NG_u(13)) && RISE_TAP()) {
    const dir = rclkHit() ? -1 : 1;
    s.v = ((Number(s.v) || 0) + dir + s.vals.length) % s.vals.length;
    RISE_TAP_DONE();
  }
}
function ngDrawNumRow(m, s, x, y, w, al, acc) {
  const fs = NG_u(8);
  ngT(x + NG_u(6), y + NG_u(1), s.n, NG_WHITE, 0.86 * al, false, fs, w - NG_u(120));
  const sx = x + w - NG_u(104), sw = NG_u(78), sy = y + NG_u(3.2);
  const mn = Number.isFinite(+s.min) ? +s.min : 0;
  const mx = Number.isFinite(+s.max) ? +s.max : 100;
  const sp = (mx - mn) || 1;
  const cur = Number.isFinite(+s.v) ? +s.v : mn;
  const ratio = clamp((cur - mn) / sp, 0, 1);
  ngPill(sx, sy, sw, NG_u(2), NG_u(1), NG_TRACK, al);
  ngPill(sx, sy, Math.max(NG_u(2), sw * ratio), NG_u(2), NG_u(1), acc, al);
  ngPill(sx + sw * ratio - NG_u(2.3), sy - NG_u(1.3), NG_u(4.6), NG_u(4.6), NG_u(2.3), acc, al);
  const digits = String(s.step || '').indexOf('.') >= 0 ? String(s.step).split('.')[1].length : 0;
  const txt = (RST.edit && RST.edit.s === s) ? RST.edit.buf : Number(cur).toFixed(digits);
  ngT(sx + sw + NG_u(4), y + NG_u(1), txt, NG_WHITE, al * (RST.edit && RST.edit.s === s ? 0.55 : 0.86), false, fs);
  if (ngHit(sx - NG_u(3), y - NG_u(2), sw + NG_u(30), NG_u(13)) && RISE_TAP()) {
    if (ngHit(sx + sw + NG_u(4), y - NG_u(2), NG_u(26), NG_u(13))) {
      RST.edit = { s, t: s.t, buf: String(cur) };
    } else {
      const p = clamp((GX_ - sx) / sw, 0, 1);
      ngSetNum(m, s, mn + sp * p);
    }
    RISE_TAP_DONE();
  }
}
function ngDrawStringRow(m, s, x, y, w, al, acc) {
  const fs = NG_u(8);
  ngT(x + NG_u(6), y + NG_u(1), s.n, NG_WHITE, 0.86 * al, false, fs, w - NG_u(70));
  const val = (RST.edit && RST.edit.s === s) ? RST.edit.buf : String(s.v || '');
  ngT(x + w - NG_u(6) - ngW(val, fs, false), y + NG_u(1), val, NG_WHITE, 0.59 * al, false, fs, NG_u(110));
  if (ngHit(x + NG_u(2), y - NG_u(2), w - NG_u(4), NG_u(20)) && RISE_TAP()) {
    RST.edit = { s, t: 's', buf: String(s.v || '') };
    RISE_TAP_DONE();
  }
}
function ngDrawCard(m, x, y, w, acc, dt) {
  const name = modName(m) || m.name || '';
  const key = m.name || name;
  const on = !!m.on;
  const open = NGST.open[key] !== undefined ? NGST.open[key] : !!on;
  const layout = ngRowLayout(m);
  const hh = open ? layout.height : NG_u(38);
  const hov = ngHover(x, y, w, hh);
  ngFill(x, y, w, hh, NG_u(9), [18, 21, 28], 0.94);
  if (hov) ngFill(x, y, w, hh, NG_u(9), [255, 255, 255], 0.035);
  if (on) ngStroke(x, y, w, hh, NG_u(9), acc, 0.22, NG_u(0.6));
  /* 卡头渐变主题条 */
  ngGrad(x, y, w, NG_u(2.2), NG_u(1.1), acc, riseMix(acc, NG_WHITE, 0.45), on ? 0.9 : 0.35);
  /* 模块图标字形块 */
  const ic = ngIconColor(m.cat);
  ngFill(x + NG_u(6), y + NG_u(7), NG_u(24), NG_u(24), NG_u(6), riseMix(ic, NG_SECOND, 0.72), on ? 0.92 : 0.55);
  ngT(x + NG_u(15), y + NG_u(11), ngIconGlyph(m.cat), on ? riseMix(acc, NG_WHITE, 0.45) : NG_WHITE, on ? 0.95 : 0.7, true, NG_u(11));
  /* 标题 / 描述 */
  ngT(x + NG_u(35), y + NG_u(6), name, on ? acc : NG_WHITE, on ? 1 : 0.78, true, NG_u(10), w - NG_u(105));
  ngT(x + NG_u(35), y + NG_u(22), String(m.desc || ''), NG_WHITE, 0.39, false, NG_u(7.5), w - NG_u(105));
  /* 卡头开关胶囊 */
  ngToggle(x + w - NG_u(25), y + NG_u(14), on ? 1 : 0, 1, acc);
  if (ngHit(x + w - NG_u(28), y + NG_u(8), NG_u(24), NG_u(20)) && RISE_TAP()) {
    if (typeof setModuleOn === 'function') setModuleOn(m, !on); else m.on = !on;
    RISE_TAP_DONE();
    return hh;
  }
  if (ngHit(x, y, w - NG_u(30), NG_u(38)) && RISE_TAP()) {
    NGST.open[key] = !open;
    RISE_TAP_DONE();
    return open ? NG_u(38) : layout.height;
  }
  if (!open) return hh;
  /* 设置行：裁剪在卡片内容区内 */
  ctx.save();
  riseRR(x, y + NG_u(34), w, Math.max(0, hh - NG_u(34)), NG_u(9));
  ctx.clip();
  for (let i = 0; i < layout.rows.length; i++) {
    const r = layout.rows[i], s = r.s;
    const ry = y + r.y;
    if (ry > y + hh + NG_u(10) || ry + r.h < y + NG_u(34)) continue;
    if (i > 0) ngFill(x + NG_u(6), ry - NG_u(2.5), w - NG_u(12), NG_u(0.4), 0, NG_WHITE, 0.06);
    if (s.t === 'b') ngDrawSwitchRow(m, s, x, ry, w, 1, acc);
    else if (s.t === 'e' && s.vals) ngDrawEnumRow(m, s, x, ry, w, 1, acc);
    else if (s.t === 'n' || s.t === 'r') ngDrawNumRow(m, s, x, ry, w, 1, acc);
    else if (s.t === 's') ngDrawStringRow(m, s, x, ry, w, 1, acc);
    else if (s.t === 'c' && Array.isArray(s.v)) {
      const col = s.v.slice(0, 3);
      ngFill(x + w - NG_u(24), ry + NG_u(1), NG_u(16), NG_u(9), NG_u(2), col, 1);
    }
  }
  ctx.restore();
  return hh;
}
function ngDrawModulePage(page, acc, dt) {
  const SIDE = NG_u(96), PAGE_X = NG_u(100), CONTENT_X = PAGE_X + NG_u(8);
  const CONTENT_TOP = NG_u(35.5), CONTENT_BOT = NG_H - NG_u(9);
  const mods = ngPageMods(page);
  const single = page === 0 || page === 6;
  const CARD_W = single ? NG_u(283) : (NG_u(283) - NG_u(7)) / 2;
  const GAP = NG_u(7);
  const cols = single ? 1 : 2;
  const pos = [];
  let cy = CONTENT_TOP + NGST.scroll;
  for (let i = 0; i < mods.length; i += cols) {
    let maxH = 0;
    const row = [];
    for (let c = 0; c < cols; c++) {
      const m = mods[i + c];
      if (!m) continue;
      const open = NGST.open[m.name || modName(m)] !== undefined ? NGST.open[m.name || modName(m)] : !!m.on;
      const h = open ? ngRowLayout(m).height : NG_u(38);
      maxH = Math.max(maxH, h);
      row.push({ m, h });
    }
    for (let c = 0; c < row.length; c++) pos.push({ m: row[c].m, x: CONTENT_X + c * (CARD_W + GAP), y: cy, w: CARD_W, h: row[c].h });
    cy += maxH + GAP;
  }
  NGST.maxScroll = Math.max(0, cy - GAP - CONTENT_BOT + NGST.scroll);
  NGST.scrollT = clamp(NGST.scrollT, -NGST.maxScroll, 0);
  NGST.scroll += (NGST.scrollT - NGST.scroll) * 0.22;
  ctx.save();
  riseRR(CONTENT_X - NG_u(3), CONTENT_TOP - NG_u(4), NG_u(283) + NG_u(6), CONTENT_BOT - CONTENT_TOP + NG_u(6), NG_u(6));
  ctx.clip();
  for (let i = 0; i < pos.length; i++) {
    const p = pos[i];
    if (p.y + p.h > CONTENT_TOP - NG_u(6) && p.y < CONTENT_BOT + NG_u(6)) {
      const actual = ngDrawCard(p.m, p.x, p.y, p.w, acc, dt);
      if (Math.abs(actual - p.h) > 1) cy += actual - p.h;
    }
  }
  ctx.restore();
  /* 细滚动条 */
  if (NGST.maxScroll > 1) {
    const trackH = CONTENT_BOT - CONTENT_TOP;
    const th = Math.max(NG_u(8), trackH * trackH / (trackH + NGST.maxScroll));
    const p = clamp(NGST.scroll / NGST.maxScroll, 0, 1);
    ngFill(NG_W - NG_u(5), CONTENT_TOP + (trackH - th) * p, NG_u(1.2), th, NG_u(0.6), NG_WHITE, 0.24);
  }
}
function ngDrawThemePage(acc) {
  const CONTENT_X = NG_u(108), TOP = NG_u(35.5), TWD = (NG_u(283) - NG_u(14)) / 3;
  let y = TOP + NGST.scroll;
  ngT(CONTENT_X, y, 'Rise 主题色板', NG_WHITE, 0.9, true, NG_u(10));
  ngT(CONTENT_X, y + NG_u(14), '共 ' + RISE_THEMES.length + ' 套 · 与上游 themes695.json 同步', NG_WHITE, 0.4, false, NG_u(7.5));
  y += NG_u(30);
  const cols = 3, cw = TWD, ch = NG_u(26), gap = NG_u(7);
  for (let i = 0; i < RISE_THEMES.length; i++) {
    const t = RISE_THEMES[i], cx = CONTENT_X + (i % cols) * (cw + gap), cy = y + Math.floor(i / cols) * (ch + gap);
    if (cy + ch < TOP - 10 || cy > NG_H - NG_u(9) + 10) continue;
    const act = RISE_THEMES[RST.theme] === t;
    const c1 = t.c[0], c2 = t.c[1] || c1;
    if (act) ngGlow(cx, cy, cw, ch, NG_u(6), c1, 0.4);
    ngFill(cx, cy, cw, ch, NG_u(6), act ? [15, 19, 26] : NG_SECOND, 0.95);
    ngGrad(cx, cy, cw, NG_u(17), NG_u(5), c1, c2, 1);
    if (t.rb) {
      const g = ctx.createLinearGradient(cx, cy, cx + cw, cy);
      for (let k = 0; k < 6; k++) g.addColorStop(k / 5, rgb(riseHSB(k / 6, 0.6, 1), 1));
      riseRR(cx, cy, cw, NG_u(17), NG_u(5)); ctx.fillStyle = g; ctx.fill();
    }
    ngT(cx + NG_u(5), cy + NG_u(19), t.n, act ? c1 : NG_WHITE, 1, act, NG_u(8), cw - NG_u(10));
    if (ngHit(cx, cy, cw, ch) && RISE_TAP()) {
      RST.theme = i; RST.selT = i; RISE_TAP_DONE();
    }
  }
  y += Math.ceil(RISE_THEMES.length / cols) * (ch + gap) + NG_u(10);
  NGST.maxScroll = Math.max(0, y - (NG_H - NG_u(9)) + NGST.scroll);
}
function drawNextGenClickGui(a, dt) {
  dt = Math.min(0.05, dt || 0.016);
  if (!getMod('ClickGui')) return;
  const mob = (typeof EROSCLIENT_MOBILE !== 'undefined') && EROSCLIENT_MOBILE;
  const fit = Math.min((W - 20) / NG_W, (H - 20) / NG_H, mob ? 1.6 : 2.35);
  const sc = Math.max(0.2, fit) * Math.max(0.0001, Math.min(1, a * 1.25));
  const ox = Math.round((W - NG_W * sc) / 2 + NGST.ox), oy = Math.round((H - NG_H * sc) / 2 + NGST.oy);
  const gx = (S.mx - ox) / sc, gy = (S.my - oy) / sc;
  GX_ = gx; GY_ = gy; TAP_ = !!(S.clicked && S.clicked[0]); RCLK_ = !!(S.clicked && S.clicked[1]);
  const clk = !!TAP_, dn = !!(S.down && S.down[0]);
  const acc = ngAcc(0);
  const SIDE = NG_u(96), SIDE_Y = NG_u(3.5), NAV_Y = NG_u(40.5);
  const NAV_H = NG_u(16.5), NAV_GAP = NG_u(4.5), NAV_R = NG_u(3.9);
  const NAV_W = SIDE - NG_u(10), NAV_X = NG_u(5);

  /* 顶部拖动条 */
  if (clk && ngHit(0, 0, NG_W, SIDE_Y)) NGST.drag = { sx: S.mx, sy: S.my, ox: NGST.ox, oy: NGST.oy };
  if (NGST.drag && dn) {
    NGST.ox = NGST.drag.ox + (S.mx - NGST.drag.sx);
    NGST.oy = NGST.drag.oy + (S.my - NGST.drag.sy);
    NGST.dragBusy = true;
  }
  if (!dn) { NGST.drag = null; NGST.dragBusy = false; }
  try { window.__erosRiseDragBusy = function () { return !!NGST.drag; }; } catch (_) {}

  ctx.save();
  ctx.globalAlpha = clamp(a, 0, 1);
  ctx.translate(ox, oy); ctx.scale(sc, sc);
  /* 11 层柔和外阴影 */
  ctx.save(); ctx.globalAlpha = clamp(a, 0, 1) * 0.9;
  for (let f = 12; f >= 0; f -= 1) {
    const al = Math.max(0.4, (30 - f * 1.05) / 6) / 255;
    ngFill(-f / 2, -f / 2, NG_W + f, NG_H + f, NG_u(12) * 1.3, [0, 0, 0], al);
  }
  ctx.restore();
  ngFill(0, 0, NG_W, NG_H, NG_u(12), NG_PANEL, 254 / 255);
  ctx.save(); riseRR(1, 1, NG_W - 2, NG_H - 2, NG_u(12) - 1); ctx.clip();

  /* 侧栏背景 + 主题色同心圆（上游 nextgen sidebar 视觉） */
  ngFill(0, 0, SIDE, NG_H, NG_u(12), NG_SECOND, 1);
  ctx.save(); risePath(0, 0, SIDE, NG_H, NG_u(12), 1 << 3 | 1); ctx.clip();
  const cc = RISE_THEMES[RST.theme] ? RISE_THEMES[RST.theme].c[0] : acc;
  for (let l = 0; l <= 8; l++) {
    ctx.beginPath(); ctx.arc(SIDE, NG_H / 2, l * NG_u(25), 0, Math.PI * 2);
    ctx.strokeStyle = rgb(cc, 1 / 255); ctx.lineWidth = NG_u(0.4); ctx.stroke();
  }
  ctx.restore();
  /* 顶部 Rise 徽标 */
  ngGrad(NAV_X, SIDE_Y + NG_u(3), NAV_W, NG_u(18), NG_u(3.9), acc, riseMix(acc, NG_WHITE, 0.35), 0.22);
  ngT(NAV_X + NG_u(8), SIDE_Y + NG_u(6), 'Rise', acc, 1, true, NG_u(12));
  ngT(NAV_X + NAV_W - NG_u(6) - ngW('NEXTGEN', NG_u(6), true), SIDE_Y + NG_u(9), 'NEXTGEN', NG_WHITE, 0.42, true, NG_u(6));
  ngT(NAV_X + NG_u(8), SIDE_Y + NG_u(20), 'ErosClient · v1.0.5', NG_WHITE, 0.34, false, NG_u(6.2));
  /* 7 页胶囊导航 */
  for (let i = 0; i < NG_PAGES.length; i++) {
    const p = NG_PAGES[i], y = NAV_Y + i * (NAV_H + NAV_GAP), act = NGST.page === i;
    const hov = ngHover(NAV_X, y, NAV_W, NAV_H);
    if (act) {
      ngGlow(NAV_X, y, NAV_W, NAV_H, NAV_R, acc, 0.26);
      ngGrad(NAV_X, y, NAV_W, NAV_H, NAV_R, acc, riseMix(acc, NG_WHITE, 0.25), 0.86);
    } else {
      ngFill(NAV_X, y, NAV_W, NAV_H, NAV_R, NG_PILL, 0.78 + hov * 0.22);
    }
    ngT(NAV_X + NG_u(7), y + NG_u(4.3), p.ic, act ? NG_SECOND : acc, act ? 1 : 0.75, true, NG_u(9));
    ngT(NAV_X + NG_u(20), y + NG_u(4.3), p.label, act ? NG_SECOND : NG_WHITE, act ? 1 : 0.8, true, NG_u(8.2));
    ngT(NAV_X + NAV_W - NG_u(5) - ngW(p.tag, NG_u(5.5)), y + NG_u(5.5), p.tag, act ? NG_SECOND : NG_WHITE, act ? 0.7 : 0.28, true, NG_u(5.5));
    if (ngHit(NAV_X, y, NAV_W, NAV_H) && RISE_TAP()) {
      NGST.page = i; NGST.scroll = NGST.scrollT = 0; RST.edit = null;
      RISE_TAP_DONE();
    }
  }
  /* 右侧头部 */
  const head = NG_PAGES[NGST.page];
  ngT(NG_u(108), NG_u(9), head.label, acc, 1, true, NG_u(11));
  ngT(NG_u(108) + ngW(head.label, NG_u(11)) + NG_u(6), NG_u(11.5), head.tag, NG_WHITE, 0.32, true, NG_u(6.5));
  ngT(NG_W - NG_u(8) - ngW('Rise 7.0 · Eros', NG_u(6)), NG_u(12), 'Rise 7.0 \u00b7 Eros', NG_WHITE, 0.35, false, NG_u(6));
  ngFill(NG_u(108), NG_u(30), NG_u(283), NG_u(0.6), 0, NG_WHITE, 0.08);
  /* 模块页搜索条（首页） */
  if (NGST.page === 0) {
    const sx = NG_u(290), sy = NG_u(7), sw = NG_u(101), sh = NG_u(16);
    const q = String(RST.query || '').trim();
    ngFill(sx, sy, sw, sh, NG_u(3.9), NG_PILL, 0.85);
    ngT(sx + NG_u(5), sy + NG_u(4), q || '搜索模块 / Search\u2026', NG_WHITE, q ? 0.9 : 0.35, false, NG_u(7.5), sw - NG_u(10));
    if (ngHit(sx, sy, sw, sh) && RISE_TAP()) { RST.editSearch = true; RISE_TAP_DONE(); }
  }
  /* 内容区 */
  if (NGST.page === 5) ngDrawThemePage(acc);
  else ngDrawModulePage(NGST.page, acc, dt);
  /* 顶部主题微光 */
  ngGrad(0, 0, NG_W, NG_u(1), 0, acc, riseMix(acc, NG_WHITE, 0.6), 0.6);
  ctx.restore();
  ctx.restore();

  try {
    window.__erosclientNextGen = {
      report() {
        return { style: 'NextGen', page: NG_PAGES[NGST.page].label, theme: (RISE_THEMES[RST.theme] || {}).id,
          mods: ngPageMods(NGST.page).length, scroll: NGST.scroll };
      },
      setPage(i) { NGST.page = clamp(Number(i) | 0, 0, NG_PAGES.length - 1); NGST.scroll = NGST.scrollT = 0; },
      setTheme(i) { RST.theme = ((Number(i) | 0) % RISE_THEMES.length + RISE_THEMES.length) % RISE_THEMES.length; RST.selT = RST.theme; },
      pages: NG_PAGES.map((p) => p.label), themes: RISE_THEMES.length
    };
    /* 单独暴露 NextGen 的滚动入口：旧版覆写 __erosRiseScrollBy，
       Rise 主题的滚轮/触屏滚动会错打到 NGST 上，且 NextGen(style=8)
       在 main.js 无分派分支，表现就是「界面滑不动」。 */
    window.__erosNextGenScrollBy = function (d) {
      NGST.scrollT = clamp(NGST.scrollT + d * 150, -NGST.maxScroll, 0);
    };
  } catch (_) {}
}
window.drawNextGenClickGui = drawNextGenClickGui;
window.__erosNextGenStyle = 'NextGen';

} catch (_e) {
  try{window.__SX_FAIL.push('modules/Visual/SkinRise.js');}catch(_){}
  try{__SX_ERRS.push('SEG@modules/Visual/SkinRise.js: '+(_e&&_e.message));}catch(_){}
}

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

;window.__SXSEG='modules/Visual/LowEndBoost.js';
/* ===== modules/Visual/LowEndBoost.js ===== */
try{

/**
 * 性能探针 + 可视化 Profiler HUD（只读诊断 —— 不降功能、不降画质）
 *
 * 设计红线（历史教训）：早期版本会在弱硬件上自动关阴影、关模糊、降分辨率、
 * 降空闲 FPS、粗化轮询——那是「用功能换性能」，已全部撤销且永不回归。
 * 本模块只做不碰功能的两件事：
 *
 *   1. 采集硬件画像 + 实测帧时间，给出诊断出口 __erosclientPerf()；
 *   2. 逐模块耗时剖析（p95/峰值/占比/趋势/预算压力/瓶颈），并可把结果
 *      画成屏上 HUD，让优化「看数据」而不是靠猜。
 *
 * 画质、模糊、分辨率、Idle Fps、轮询间隔、启动扫描全部保持用户/出厂设置。
 * 剖析默认关闭（模块 defaultOn:false），关闭时 render 循环只多读一个布尔值。
 */
(() => {
  'use strict';
  if (typeof register !== 'function') return;

  const num = (v, fb) => (typeof v === 'number' && isFinite(v)) ? v : fb;
  function hardware() {
    return window.__erosclientLowEndHardware || {
      weak: false, cores: 4, mem: 0, renderer: '', weakGpu: false, score: 0
    };
  }
  function reasonText(h) {
    const r = [];
    if (h.cores && h.cores <= 4) r.push('CPU ' + h.cores + ' 线程');
    if (h.mem && h.mem <= 4) r.push('内存 ' + h.mem + 'GB');
    if (h.weakGpu) r.push('核显/软件渲染 ' + (h.renderer || 'unknown'));
    return r.length ? r.join(' + ') : '硬件达到常规档位';
  }
  function profile() {
    return (typeof window.__erosclientProfile === 'object' && window.__erosclientProfile) || null;
  }

  function perfReport() {
    const h = hardware();
    const p = profile();
    const rp = (p && p.on && typeof p.report === 'function') ? p.report() : null;
    const hud = document.getElementById('hud');
    const fps = num(window.ErosClientStatus && window.ErosClientStatus.fps, null);

    /* 诊断建议：只提示瓶颈，绝不自动改任何档位 */
    let advice = 'Profiler 未开启 — 打开本模块并开启 Profile Render 后可定位瓶颈';
    let adviceObj = { bottleneck: null, share: 0, pressure: 0, trend: 0, level: 'idle', text: advice };
    if (rp) {
      const b = rp.bottleneck;
      const share = num(rp.bottleneckShare, 0);
      const pressure = num(rp.pressure, 0);
      const trend = num(rp.trendPct, 0);
      const level = pressure >= 90 || trend >= 25 ? 'critical' : (pressure >= 65 ? 'warn' : 'ok');
      if (b) {
        advice = '瓶颈模块 ' + b + ' 占 ' + share.toFixed(1) + '%；预算压力 ' +
          pressure.toFixed(0) + '%' + (trend ? '，较上一窗口' + (trend > 0 ? '上升' : '下降') + Math.abs(trend).toFixed(0) + '%' : '') +
          (level === 'critical' ? ' — 建议按需调低该项特效或分辨率' : '');
      } else {
        advice = '剖析运行中，暂无模块样本';
      }
      adviceObj = { bottleneck: b, share, pressure, trend, level, text: advice };
    }

    return {
      // 硬件画像只用于诊断，绝不触发任何自动降档
      hardware: {
        cores: h.cores, memGB: h.mem || null, renderer: h.renderer || null,
        weakGpu: !!h.weakGpu, detectedWeak: !!h.weak, score: h.score
      },
      reason: reasonText(h),
      // 降档标记恒为 false：画质完全由 FxQuality / 用户设置决定
      degradation: {
        active: false,
        fx: window.EROSCLIENT_FX,
        idleFps: window.EROSCLIENT_IDLE_FPS,
        dprScale: window.EROSCLIENT_DPR_SCALE,
        dprLevel: window.EROSCLIENT_DPR_LEVEL,
        dprEffective: window.EROSCLIENT_DPR_EFFECTIVE
      },
      runtime: {
        fps: fps,
        profileEnabled: !!(p && p.on),
        profile: rp,
        canvas: hud ? { width: hud.width, height: hud.height, pixels: hud.width * hud.height } : null
      },
      advice: adviceObj
    };
  }
  window.__erosclientPerf = perfReport;
  window.__erosclientLowEndReport = perfReport;
  /* 一行式诊断出口：方便贴日志 / 控制台速查 */
  window.__erosclientPerfLine = function () {
    const r = perfReport();
    const p = r.runtime.profile;
    const fps = r.runtime.fps == null ? '?' : r.runtime.fps;
    if (!p) return 'FPS ' + fps + ' | ' + r.reason + ' | profiler OFF';
    return 'FPS ' + fps + ' | ' + p.totalMsPerFrame.toFixed(2) + 'ms/f | pressure ' +
      p.pressure.toFixed(0) + '% | bottleneck ' + (p.bottleneck || '-') +
      ' (' + p.bottleneckShare.toFixed(0) + '%)';
  };

  /* ---- 可视化 Profiler HUD ---- */
  const cfg = { hud: 1, corner: 0, rows: 6, warn: 65 };
  function sync() {
    const p = profile() || (window.__erosclientProfile = { on: false });
    const mod = (typeof getMod === 'function') ? getMod('LowEndBoost') : null;
    const on = !!(mod && mod.on);
    const gv = (n) => {
      const st = mod && mod.settings && mod.settings.find(s => s && s.n === n);
      return st ? st.v : undefined;
    };
    const profOn = on && !!(gv('Profile Render'));
    p.on = profOn;
    cfg.hud = gv('Show HUD') === undefined ? cfg.hud : !!gv('Show HUD');
    cfg.corner = num(gv('HUD Corner'), cfg.corner);
    cfg.rows = Math.max(3, Math.min(12, Math.round(num(gv('Max Rows'), cfg.rows))));
    cfg.warn = Math.max(20, Math.min(99, Math.round(num(gv('Warn Pressure'), cfg.warn))));
  }

  function drawPerfHud() {
    const D = window.__erosclientDraw;
    if (!D || !window.__erosclientProfile || !window.__erosclientProfile.on || !cfg.hud) return;
    try {
      const ctx = D.ctx();
      if (!ctx) return;
      const sz = (typeof D.size === 'function' ? D.size() : null) || {};
      const W = num(sz.W, 0) || num(window.innerWidth, 1280);
      const H = num(sz.H, 0) || num(window.innerHeight, 720);
      const sc = Math.max(0.7, Math.min(1.15, num(sz.K, 1)));
      const p = window.__erosclientProfile.report();
      const rows = Array.isArray(p.stats) ? p.stats : [];
      const fs = Math.round(12 * sc);
      const lh = Math.round(17 * sc);
      const pad = Math.round(9 * sc);
      const barW = Math.round(88 * sc);
      const boxW = Math.round(232 * sc);
      const shown = rows.slice(0, cfg.rows);
      const boxH = pad * 2 + lh * 3 + Math.max(0, shown.length) * lh;
      const corner = Math.round(num(cfg.corner, 0)) % 4;
      const x = (corner === 1 || corner === 3) ? Math.max(4, W - boxW - 10) : 10;
      const y = (corner === 2 || corner === 3) ? Math.max(4, H - boxH - 10) : 10;
      const accent = (typeof window.ErosClientThemeColor === 'function')
        ? window.ErosClientThemeColor(1) : [120, 220, 255];

      ctx.save();
      D.fillRR(x, y, boxW, boxH, Math.round(6 * sc), [12, 14, 20], 0.82);
      D.fillRR(x, y, Math.round(3 * sc), boxH, Math.round(2 * sc), accent, 0.9);

      const fps = num(window.ErosClientStatus && window.ErosClientStatus.fps, null);
      const pressure = num(p.pressure, 0);
      const pc = pressure >= cfg.warn ? [255, 96, 96] : accent;
      D.text(x + pad, y + pad + lh, 'PROFILER  ' + (fps == null ? '' : fps + ' FPS'), pc, 1, false, true, fs);
      D.text(x + pad, y + pad + lh * 2,
        p.totalMsPerFrame.toFixed(2) + ' ms/f  ·  ' + pressure.toFixed(0) + '% budget',
        [210, 214, 222], 0.92, false, false, fs);
      // 预算压力条（满格=16.7ms）
      const bx = x + pad, by = y + pad + lh * 2 - Math.round(4 * sc);
      const fillW = Math.round(Math.max(0, Math.min(1, pressure / 100)) * barW);
      D.fillRR(bx, by, barW, Math.round(3 * sc), Math.round(2 * sc), [60, 64, 74], 0.9);
      if (fillW > 0) D.fillRR(bx, by, fillW, Math.round(3 * sc), Math.round(2 * sc), pc, 0.95);

      let ry = y + pad + lh * 3;
      for (let i = 0; i < shown.length; i++) {
        const r = shown[i];
        const hot = r.name === p.bottleneck;
        const c = hot ? [255, 168, 96] : [196, 200, 208];
        const name = String(r.name || '?');
        const maxNameW = boxW - pad * 2 - barW - Math.round(34 * sc);
        let label = name;
        if (D.tw(label, fs, false) > maxNameW) {
          while (label.length > 1 && D.tw(label + '…', fs, false) > maxNameW) label = label.slice(0, -1);
          label += '…';
        }
        D.text(x + pad, ry, label, c, 1, false, false, fs);
        const ms = num(r.msPerFrame, 0);
        const msStr = ms.toFixed(2);
        const tw = D.tw(msStr, fs, false);
        D.text(x + boxW - pad - tw, ry, msStr, c, 1, false, false, fs);
        // 占比微条
        const sw = Math.round(Math.max(0, Math.min(1, num(r.share, 0) / 100)) * barW);
        const sy = ry - Math.round(4 * sc);
        const sx = x + boxW - pad - barW;
        D.fillRR(sx, sy, barW, Math.round(2 * sc), Math.round(1 * sc), [50, 54, 64], 0.8);
        if (sw > 0) D.fillRR(sx, sy, sw, Math.round(2 * sc), Math.round(1 * sc), hot ? [255, 168, 96] : accent, 0.9);
        ry += lh;
      }
      ctx.restore();
    } catch (_) { /* HUD 是纯诊断，任何异常都不影响游戏与面板 */ }
  }

  register({
    name: 'LowEndBoost',
    desc: '性能探针 + Profiler HUD：报告硬件/帧时间，剖析逐模块耗时瓶颈；不改任何画质或功能。',
    cat: "Client",
    nm: { l: 'lowendboost', ls: 'low end boost', n: 'LowEndBoost', ns: 'Perf' },
    disp: 'Profiler',
    settings: [
      { t: 'b', n: 'Profile Render', k: 'leprof', d: '开启逐模块 onRender 耗时统计（p95/峰值/占比/趋势）。', v: 0 },
      { t: 'b', n: 'Show HUD', k: 'lehud', d: '屏上绘制 Profiler HUD（仅在剖析开启时有数据）。', v: 1 },
      { t: 'e', n: 'HUD Corner', k: 'lecorner', d: 'HUD 所在角落。', v: 0, vals: ['Top Left', 'Top Right', 'Bottom Left', 'Bottom Right'] },
      { t: 's', n: 'Max Rows', k: 'lerows', d: 'HUD 最多显示的模块行数。', v: 6, min: 3, max: 12, step: 1 },
      { t: 's', n: 'Warn Pressure', k: 'lewarn', d: '预算压力超过该百分比时高亮告警。', v: 65, min: 20, max: 99, step: 1 }
    ],
    defaultOn: false,
    onInit(mod) { sync(); },
    onEnable() { sync(); },
    onDisable() { sync(); },
    onRender() { try { drawPerfHud(); } catch (_) {} }
  });

  document.addEventListener('erosclient:module-toggle', e => {
    if (!e || !e.detail || e.detail.name !== 'LowEndBoost') return;
    try { sync(); } catch (_) {}
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Visual/LowEndBoost.js')}catch(_){};__SX_ERRS.push('SEG@modules/Visual/LowEndBoost.js: '+(_e&&_e.message));}
;try{window.__SX_SEGS.push('modules/Visual/LowEndBoost.js')}catch(_){}
