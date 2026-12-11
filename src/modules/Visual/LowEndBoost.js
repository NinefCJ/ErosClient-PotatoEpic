/* ===== modules/Visual/LowEndBoost.js ===== */
try{

/**
 * 性能探针（只读）—— 不降功能、不降画质
 *
 * 上一版会在弱硬件上自动关阴影、关模糊、降分辨率、降空闲 FPS、粗化轮询。
 * 那是「用功能换性能」，已经全部撤销。本版只做两件不碰功能的事：
 *
 *   1. 采集硬件画像 + 实测帧时间，给出诊断出口 __erosclientPerf()；
 *   2. 可选开启「模块耗时剖析」，逐模块统计 onRender 的平均/峰值耗时，
 *      让优化有依据，而不是靠猜去删特效。默认关闭，零开销。
 *
 * 画质、模糊、分辨率、Idle Fps、轮询间隔、启动扫描全部保持用户/出厂设置。
 */
(() => {
  'use strict';
  if (typeof register !== 'function') return;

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

  window.__erosclientPerf = function () {
    const h = hardware();
    const p = (typeof window.__erosclientProfile === 'object' && window.__erosclientProfile) || {};
    const hud = document.getElementById('hud');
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
        fps: (window.ErosClientStatus && window.ErosClientStatus.fps) || null,
        profileEnabled: !!p.on,
        profile: p.on && typeof p.report === 'function' ? p.report() : null,
        canvas: hud ? { width: hud.width, height: hud.height, pixels: hud.width * hud.height } : null
      }
    };
  };
  window.__erosclientLowEndReport = window.__erosclientPerf;

  register({
    name: 'LowEndBoost',
    desc: '性能探针（只读）：报告硬件与帧时间，可选逐模块耗时剖析；不改任何画质或功能。',
    cat: 'Visual',
    nm: { l: 'lowendboost', ls: 'low end boost', n: 'LowEndBoost', ns: 'Perf' },
    disp: 'Profiler',
    settings: [
      { t: 'b', n: 'Profile Render', k: 'leprof', d: '开启逐模块 onRender 耗时统计（仅在诊断时用，平时关）。', v: 0 }
    ],
    defaultOn: false,
    onInit(mod) {
      const p = window.__erosclientProfile || (window.__erosclientProfile = { on: false });
      const hit = mod.settings.find(s => s && s.n === 'Profile Render');
      p.on = !!(hit && hit.v);
    },
    onEnable() { try { window.__erosclientProfile.on = true; } catch (_) {} },
    onDisable() { try { window.__erosclientProfile.on = false; } catch (_) {} }
  });

  document.addEventListener('erosclient:module-toggle', e => {
    if (!e || !e.detail || e.detail.name !== 'LowEndBoost') return;
    const mod = typeof getMod === 'function' ? getMod('LowEndBoost') : null;
    try { window.__erosclientProfile.on = !!(mod && mod.on); } catch (_) {}
  });
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Visual/LowEndBoost.js')}catch(_){};__SX_ERRS.push('SEG@modules/Visual/LowEndBoost.js: '+(_e&&_e.message));}
;try{window.__SX_SEGS.push('modules/Visual/LowEndBoost.js')}catch(_){}
