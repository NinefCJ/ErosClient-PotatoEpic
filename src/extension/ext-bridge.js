/* ErosClient MAIN-world chrome.runtime compatibility bridge (MV2 only).
 * Firefox MV2 / Via 页面主世界没有 chrome.runtime；__bundle-ui.js 依赖
 * chrome.runtime.getURL（字体/资源）与 chrome.runtime.sendMessage（cookie bridge /
 * 后台 HTTP 转发）。本文件提供等价实现，实际消息由 page-injector.js 转发。 */
(function () {
  if (self.__erosExtBridge) return;
  self.__erosExtBridge = true;

  var CH = 'erosclient-ext-runtime';
  var cur = document.currentScript && document.currentScript.src || '';
  var base = cur.replace(/\/extension\/ext-bridge\.js(?:\?.*)?$/, '/');
  var seq = 0;
  var pending = Object.create(null);

  function getURL(path) {
    var p = String(path || '').replace(/^\/+/, '');
    return base ? base + p : '';
  }
  var TIMEOUT_MS = 15000;
  function settle(id, res) {
    var cb = pending[id];
    if (!cb) return;
    delete pending[id];
    try { clearTimeout(cb.__t); } catch (_) {}
    try { cb(res); } catch (_) {}
  }
  function sendMessage(msg, cb) {
    var id = ++seq;
    if (typeof cb === 'function') {
      cb.__t = setTimeout(function () {
        settle(id, { ok: false, error: 'bridge timeout' });
      }, TIMEOUT_MS);
      pending[id] = cb;
    }
    try {
      window.postMessage({ channel: CH, dir: 'req', id: id, msg: msg }, '*');
    } catch (e) {
      settle(id, { ok: false, error: String(e) });
    }
  }
  window.addEventListener('message', function (e) {
    if (e.source && e.source !== window) return;
    var d = e.data;
    if (!d || d.channel !== CH || d.dir !== 'res') return;
    settle(d.id, d.res);
  });

  var host = self.chrome || (self.chrome = {});
  if (!host.runtime) {
    host.runtime = { getURL: getURL, sendMessage: sendMessage, lastError: null };
  } else {
    if (!host.runtime.getURL) host.runtime.getURL = getURL;
    if (!host.runtime.sendMessage) host.runtime.sendMessage = sendMessage;
    if (host.runtime.lastError === undefined) host.runtime.lastError = null;
  }
})();
