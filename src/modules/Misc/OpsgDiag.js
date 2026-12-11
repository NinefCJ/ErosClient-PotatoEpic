;window.__SXSEG='modules/Misc/OpsgDiag.js';

try{

/*
 * OpsgDiag —— v88798 新增的 opsg 请求签名通道诊断 / 兼容层
 *
 * 逆向依据（_newver/js/account.js，已去混淆）：
 *   account.js 顶部安装全局 fetch 包装：
 *     self.fetch = async (url, init) => rawFetch(await opsgUrl(url, init && init.body), init)
 *   opsgUrl(url, body):
 *     - 只处理 RoomService.base() + "/api/..." 的请求
 *     - 跳过 /api/telemetry 与 /api/health
 *     - 从 body 里抓 "_t":"<64 hex>"，取末 8 位作 pt
 *     - await opsg.sign(path, pt) 得签名 c
 *     - 追加 ?pv=<opsg.v>&pt=<pt>&ps=<c>
 *   opsgReady():
 *     - self.__opsg 存在即用；否则 POTATO 环境下轮询最多 8s
 *     - 拿不到签名器就直接放行裸请求
 *
 * 关键观察：
 *   签名器是「服务端下发到页面、挂在 self.__opsg 上的对象」，
 *   与 auth token 不同源；签名失败时 account.js 自己就会降级为无签名请求。
 *   因此这里做两件事：
 *     1) 观察：记录每次 sign 的 path / pt / 结果 / 耗时，定位签名器何时可用。
 *     2) 兼容：可选让 sign 返回空串，使 opsgUrl 走它自带的「无签名」分支——
 *        这不会破坏请求体，也不会改动 token，只影响自建/兼容服场景。
 *
 * 不碰的东西：不改 WebSocket 帧、不改发往服务端的 _t、不伪造 pt/ps 内容。
 */
(() => {
  'use strict';

  const S = {
    enabled: 1,
    observe: 1,
    strip: 0,
    maxCalls: 120,
    calls: [],
    hooks: 0,
    polls: 0,
    signerVersion: '',
    at: 0
  };

  function cfg() {
    try {
      return (typeof getMod === 'function' && getMod('OpsgDiag') || {}).settings || [];
    } catch (_) { return []; }
  }
  function opt(key, fb) {
    const hit = cfg().find((s) => s && s.k === key);
    return hit ? hit.v : fb;
  }
  function signer() {
    try { return self.__opsg || window.__opsg || null; } catch (_) { return null; }
  }
  function push(rec) {
    if (!S.observe) return;
    S.calls.push(rec);
    if (S.calls.length > S.maxCalls) S.calls.shift();
  }

  function hookSigner() {
    const o = signer();
    if (!o || typeof o.sign !== 'function' || o.__sxOpsgDiag) return false;
    const raw = o.sign;
    let installed = false;
    try {
      Object.defineProperty(o, '__sxOpsgDiag', { value: true, configurable: false });
      Object.defineProperty(o, '__sxOpsgRawSign', { value: raw, configurable: true, writable: true });
      o.sign = async function (path, pt) {
        const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        let out = null;
        let err = '';
        try { out = await raw.call(this, path, pt); } catch (e) { err = String(e && e.message || e).slice(0, 120); }
        const t1 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        push({ path: String(path || ''), pt: String(pt || ''), ok: Boolean(out), ms: Math.round(t1 - t0), err, at: Date.now() });
        S.at = Date.now();
        // 返回空串会命中 opsgUrl 里的 `c ? append : return t` 无签名分支。
        return opt('strip', 0) ? '' : out;
      };
      S.signerVersion = String(o.v || o.version || '');
      S.hooks += 1;
      installed = true;
    } catch (_) {}
    return installed;
  }

  function report() {
    return {
      hooked: S.hooks > 0,
      signerVersion: S.signerVersion,
      strip: Boolean(opt('strip', 0)),
      calls: S.calls.slice(-20),
      total: S.calls.length,
      lastAt: S.at
    };
  }

  function applySettings() {
    S.enabled = opt('enabled', 1) ? 1 : 0;
    S.observe = opt('observe', 1) ? 1 : 0;
    S.maxCalls = Math.max(10, Math.min(500, Number(opt('maxCalls', 120)) || 120));
    if (S.enabled) hookSigner();
  }

  try {
    Object.defineProperty(window, '__erosclientOpsg', {
      value: {
        report,
        calls: () => S.calls.slice(),
        clear: () => { S.calls.length = 0; },
        hook: hookSigner,
        version: () => S.signerVersion
      },
      configurable: false, enumerable: false, writable: false
    });
  } catch (_) {}

  const timer = setInterval(() => {
    S.polls += 1;
    if (S.enabled && !S.hooks && S.polls < 480) hookSigner();
    if (S.hooks || S.polls >= 480) clearInterval(timer);
  }, 250);

  applySettings();

  if (typeof register === 'function') {
    register({
      name: 'OpsgDiag',
      desc: '诊断 v88798 的 opsg 请求签名通道：记录 sign 调用、可选走无签名兼容分支（自建服/联调用）',
      cat: 'Misc',
      nm: { l: 'opsgdiag', ls: 'opsg diag', n: 'OpsgDiag', ns: 'Opsg Diag' },
      settings: [
        { t: 'b', n: 'Master', k: 'enabled', d: '总开关', v: 1 },
        { t: 'b', n: 'Observe', k: 'observe', d: '记录每次 sign 的 path / pt / 耗时 / 结果', v: 1 },
        { t: 'b', n: 'Strip Signature', k: 'strip', d: '让 sign 返回空，触发 account.js 自带的无签名分支（仅兼容/自建服需要）', v: 0 },
        { t: 's', n: 'Max Calls', k: 'maxCalls', d: '保留最近的调用记录条数', v: 120, min: 10, max: 500, step: 10 }
      ],
      onEnable() { S.enabled = true; hookSigner(); },
      onRender() { applySettings(); }
    });
  }
})();
}catch(_e){try{window.__SX_FAIL.push('modules/Misc/OpsgDiag.js')}catch(_){};__SX_ERRS.push('SEG@modules/Misc/OpsgDiag.js: '+(_e&&_e.message));}
;try{window.__SX_SEGS.push('modules/Misc/OpsgDiag.js')}catch(_){}
