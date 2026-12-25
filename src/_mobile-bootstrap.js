/* =============================================================================
 * ErosClient · 移动端引导层（仅注入 -Mobile.user.js / mobile 扩展）
 * -----------------------------------------------------------------------------
 * 移动端不友好的三个结构性根因，且都无法靠"桌面脚本 + 几个 patch"解决：
 *
 *   1) viewport：Via / QQ 浏览器 / WebView 注入用户脚本时，页面常常缺
 *      viewport-fit=cover 或仍是 980px 布局视口，导致 CSS 像素被缩放、
 *      悬浮球/页签定位漂移、文字发虚。这里在 document-start 尽早强制
 *      一条 width=device-width 的 viewport。
 *   2) 平台判定：移动 WebView 的 UA 千奇百怪（iPadOS 桌面 UA、Via 自定义串、
 *      微信内嵌等）。核心检测已做多重信号，这里再给 Mobile 专用脚本一个
 *      明确的"我是移动端"提示，但只在确实具备触摸能力时设置，避免桌面误装
 *      Mobile 脚本后整体错乱。
 *   3) 触摸体验：禁用双击缩放 / 长按选中 / 触摸高亮，这些在 ClickGui 的
 *      拖动、长按快捷菜单上会与移动浏览器的默认手势抢事件。
 *
 * 本层是纯增量、可重复执行安全（单次 IIFE + 幂等 DOM 操作），桌面脚本不含它。
 * ========================================================================== */
(function () {
  'use strict';
  try {
    /* ---- 1. viewport：尽早写入，head 还没建就挂到 documentElement ---- */
    var VP = 'width=device-width,initial-scale=1,maximum-scale=1,minimum-scale=1,user-scalable=no,viewport-fit=cover';
    function ensureViewport() {
      var head = document.head || document.getElementsByTagName('head')[0];
      var host = head || document.documentElement;
      if (!host) return false;
      var meta = document.querySelector('meta[name="viewport"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.setAttribute('name', 'viewport');
        host.appendChild(meta);
      }
      /* 只在缺 viewport-fit 或被锁成固定宽度时覆盖，尊重页面已有合理设置 */
      var cur = meta.getAttribute('content') || '';
      if (cur.indexOf('viewport-fit') < 0 || /width\s*=\s*\d{3,}/.test(cur)) {
        meta.setAttribute('content', VP);
      }
      /* 根元素标记：core.js / CSS 可据此启用移动专属样式 */
      try { document.documentElement.setAttribute('data-erosmobile', '1'); } catch (_) {}
      return true;
    }
    if (!ensureViewport()) {
      var vpLeft = 60;
      var vpTimer = setInterval(function () {
        if (ensureViewport() || --vpLeft <= 0) clearInterval(vpTimer);
      }, 16);
    }

    /* ---- 2. 平台提示：仅当确有触摸能力时，给核心检测一个强信号 ---- */
    var hasTouch = false;
    try {
      hasTouch = (Number(navigator.maxTouchPoints) > 0) ||
        ('ontouchstart' in window) ||
        /Android|iPhone|iPod|iPad|Mobile|HarmonyOS|OpenHarmony/i.test(String(navigator.userAgent || ''));
    } catch (_) {}
    if (hasTouch && window.EROSCLIENT_MOBILE !== false) {
      /* core.js 会把它当最高优先级显式覆盖；URL ?erosmobile=0 / 外层注入 false 仍可翻盘 */
      window.EROSCLIENT_MOBILE = true;
      window.__erosclientMobileForced = 'bootstrap';
    }

    /* ---- 3. 触摸手势：只作用于本客户端的宿主，不碰游戏 canvas ---- */
    function applyTouchCSS() {
      var css = 'html[data-erosmobile="1"] #erosclient-root,' +
        'html[data-erosmobile="1"] #erosclient-mobile-shell,' +
        'html[data-erosmobile="1"] #erosclient-fab,' +
        'html[data-erosmobile="1"] #erosclient-creative-btn{' +
        '-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;' +
        '-webkit-tap-highlight-color:transparent;touch-action:manipulation}';
      var st = document.getElementById('erosclient-mobile-touchcss');
      if (st) return true;
      st = document.createElement('style');
      st.id = 'erosclient-mobile-touchcss';
      st.setAttribute('data-pot', '1');
      st.appendChild(document.createTextNode(css));
      var head = document.head || document.getElementsByTagName('head')[0];
      (head || document.documentElement).appendChild(st);
      return true;
    }
    if (!applyTouchCSS()) {
      var cssLeft = 60;
      var cssTimer = setInterval(function () {
        if (document.head && applyTouchCSS() || --cssLeft <= 0) clearInterval(cssTimer);
      }, 16);
    }
  } catch (_) { /* 引导层任何异常都不能挡住主程序 */ }
})();
