/* ===== 仅 userscript 外壳：UI 侧 try 的收尾 + 启动 =====
 * 闭合顺序：__erosclientStartUI 的 try/catch → 函数的 } → _preamble IIFE 的 })();
 */
    } catch (e) {
      __SX_ERRS.push('FATAL@' + window.__SXSEG + ': ' + (e && e.message));
    }
    __sxReport();
    setTimeout(__sxOkToast, 300);
  }

  (function __sxBoot() {
    if (document.documentElement) {
      __erosclientStartUI();
    } else {
      var n = 0;
      var tk = setInterval(function () {
        if (document.documentElement || ++n > 800) {
          clearInterval(tk);
          __erosclientStartUI();
        }
      }, 8);
    }
    /* 持续跟随：有错误就出、清空了就自动消失，不再是一次性快照 */
    setInterval(__sxReport, 1500);
  })();

  }
})();
