/* ===== 仅 userscript 外壳：游戏侧 try 的收尾 + UI 侧 try 的开头 =====
 *
 * 这一段是「壳」，不是功能。扩展版本的 __bundle-ui.js / __bundle-game.js 是平铺拼接
 * （原始 1.9.2x 产物就是这样，node --check 通过），里面既没有 __SX_ERRS 也没有
 * __erosclientStartUI，塞进壳会直接 ReferenceError。所以壳只进 userscript。
 *
 * 结构对照：
 *   _preamble.js            末尾 try {          ← 游戏侧外壳打开
 *   ... game 段 ...
 *   _shell-mid.js           } catch (GAME@) + __erosclientStartUI() 开头 try {   ← 本文
 *   ... ui 段 ...
 *   _shell-end.js           } catch (FATAL@) + __sxReport + __sxBoot + 两级闭合
 */
  } catch (e) {
    __SX_ERRS.push('GAME@' + window.__SXSEG + ': ' + (e && e.message));
  }

  var __sxStarted = false;
  function __erosclientStartUI() {
    if (__sxStarted) return;
    __sxStarted = true;
    try {
