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
    cat: 'Visual',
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
