/* ErosClient MV2 MAIN-world injector (isolated world content script).
 * Firefox / Via / 老浏览器 MV2 不支持 content_scripts 的 world:"MAIN"。
 * 本文件在隔离世界运行：①把页面 MAIN world 发出的 chrome.runtime 调用转发给
 * 扩展后台；②按序以 <script src="moz/chrome-extension://..."> 把 ext-bridge 与
 * UI/game bundle 注入页面主世界，保证能 hook 游戏对象并访问 cookie bridge。 */
(function () {
  if (self.__erosPageInjector) return;
  self.__erosPageInjector = true;

  var CH = 'erosclient-ext-runtime';
  var R = (typeof chrome !== 'undefined' && chrome.runtime) ? chrome.runtime
        : ((typeof browser !== 'undefined' && browser.runtime) ? browser.runtime : null);
  if (!R || !R.getURL) return;

  /* MAIN world → 隔离世界 → background → MAIN world */
  window.addEventListener('message', function (e) {
    if (e.source && e.source !== window) return;
    var d = e.data;
    if (!d || d.channel !== CH || d.dir !== 'req' || !d.msg) return;
    var respond = function (res) {
      try {
        window.postMessage({ channel: CH, dir: 'res', id: d.id, res: res }, '*');
      } catch (_) {}
    };
    try {
      R.sendMessage(d.msg, respond);
    } catch (err) {
      respond({ ok: false, error: String(err && err.message || err) });
    }
  });

  /* 顺序注入：bridge 必须先于 bundle 生效 */
  var FILES = ['extension/ext-bridge.js', '__bundle-ui.js', '__bundle-game.js'];
  function injectSeq(i) {
    if (i >= FILES.length) return;
    var s = document.createElement('script');
    s.src = R.getURL(FILES[i]);
    s.async = false;
    s.onload = function () { injectSeq(i + 1); };
    s.onerror = function () { injectSeq(i + 1); };
    (document.documentElement || document.head || document).appendChild(s);
  }
  function start() {
    if (!document.documentElement && !document.head) return false;
    injectSeq(0);
    return true;
  }
  if (!start()) {
    try {
      var mo = new MutationObserver(function () {
        if (start()) mo.disconnect();
      });
      mo.observe(document, { childList: true, subtree: true });
    } catch (_) {}
  }
})();
