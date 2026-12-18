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
    /* 单一 HUD 宿主：HUD 必须画在游戏 iframe 内，浏览器顶层标签页不应出现。
     * preamble 的 IS_GAME 对「外层 B 站页(顶层)」与「游戏 iframe」同时成立，
     * 两个 frame 都会执行本文件；若都启动 UI 链，就会各建一块 #hud、各画一套
     * ArrayList/ClickGui（用户实测看到浏览器标签页与游戏各一套）。
     * 约定：只在 iframe 启动 UI；顶层直接 return，只跑上面的 game 段。
     * 判定用 window===window.top 的引用比较，不读跨源属性：
     *   - 顶层：top 是自己 → 相等 → return（不建 HUD）
     *   - 同源 iframe：top 非自己 → 不等 → 继续
     *   - 跨域 iframe：读 top 抛 SecurityError → catch → 继续（正说明在 iframe）
     * 扩展版本来就把 UI bundle 注入顶层、game bundle 注入 iframe，不受此门控影响。 */
    try { if (window === window.top) return; } catch (_) { /* 跨域取 top 失败 = 在 iframe 内，继续启动 UI */ }
    __sxStarted = true;
    try {
