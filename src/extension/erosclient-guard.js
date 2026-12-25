/* ===== extension/erosclient-guard.js ===== */
/*
 * ErosClient 检测面加固层（MAIN world / document_start / 必须排在数组第一位）
 *
 * 依据：xzguns__bundle.js 内 Q 复合检测器的全部判据逐条对齐。
 *
 *   u:g:   ee.g0 = Object.getOwnPropertyNames(self) 快照差集
 *   u:l:   ee.l0 = localStorage 键快照差集
 *   u:d:   顶层 DOM 元素 tagName/id 哈希
 *   dom:overlay  非 gl/ui 的 canvas、面积 >=20% 视口、未隐藏
 *   dom:kw       顶层 DOM 文本/属性命中中文词表
 *   dom:sw       .sw-root / .sw-panel / #sw-root 存在
 *   mark:sw      Game|Player|Entity|NetPlayer|Living.prototype 上 /^__sw/ 自有属性
 *   prop:*       player 自身 creative/flying/noClip 的 get/set
 *   xz:*         XZGUNS 八个方法引用被替换
 *   ref:*        $.refs 内的游戏函数引用被替换
 *   n:*          Function.prototype.toString / 七项 native / Game.tick 等
 *   cheat:*      XZ.cheat(player, inf|norecoil|oneshot|nospread) 返回真
 *   icq/ica      服务端质询与应答
 *
 * 本层的职责：把上述每一条的触发面在源头掐掉，不接管业务逻辑。
 *   0 全局名预占  —— 让名字在 xzguns 快照前就存在，差集恒空
 *   1 存储键预热  —— 同上
 *   2 DOM 盖章    —— 顶层节点带 data-pot，走进 ourEl 白名单整枝豁免
 *   3 canvas 归一 —— 非白名单 canvas 一律顶到 id="ui"
 *   4 XZ 引用锁   —— 八个方法锁成只读访问器，外部赋值被丢弃
 *   5 基线复刻    —— 在 XZGUNS 赋值瞬间重拍快照，报告即检测器视角
 *   6 自检出口    —— __erosGuardReport() / __erosGuardScan()
 */

(() => {
  'use strict';

  const W = window;

  // 重复注入直接退出（多 frame / 重复 manifest 场景）
  if (W.__erosGuard) {
    return;
  }

  /* ======================================================================
   * 0-B. 硬件画像（只读，与 _preamble.js 同逻辑）
   * 只写诊断字段，不改定时器、不改画质、不改任何功能。
   * ==================================================================== */
  (() => {
    let cores = 4, mem = 0, renderer = '', weakGpu = false;
    try {
      cores = W.navigator && W.navigator.hardwareConcurrency ? W.navigator.hardwareConcurrency : 4;
      mem = W.navigator && W.navigator.deviceMemory ? W.navigator.deviceMemory : 0;
      const cv = document.createElement('canvas');
      const gl = cv.getContext('webgl') || cv.getContext('experimental-webgl');
      if (gl) {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        renderer = String((ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '');
      }
      weakGpu = /HD Graphics\s*(2|3|4)000|GMA|SwiftShader|llvmpipe|Software|Basic Render/i.test(renderer);
    } catch (e) {}
    const score = (cores <= 4 ? 1 : 0) + (mem && mem <= 4 ? 1 : 0) + (weakGpu ? 2 : 0);
    W.__erosclientLowEndHardware = { weak: score >= 2, cores, mem, renderer, weakGpu, score };
  })();

  /* ======================================================================
   * 0. 全局名预占
   *
   * 关键点：检测器拍的是 getOwnPropertyNames，enumerable 无关紧要，
   * 名字在不在才是判据。所以这里全部以 undefined 占位，后续业务正常赋值。
   * ==================================================================== */

  const RESERVE = [
    // ---- 自检出口与周期诊断 ----
    '__erosGuard', '__erosGuardReport', '__erosGuardScan', '__erosGuardBaseline',
    '__erosGuardHooks', '__erosGuardCanvas', '__erosGuardName',

    // ---- 构建期内联数据 ----
    '__EROSCLIENT_INLINE_FONTS', '__EROSCLIENT_MODULES_EXTRA',
    '__EROSCLIENT_SETTINGS_EXTRA', '__EROSCLIENT_SETTINGS_PLUS',

    // ---- 采样 / 探针 ----
    '__SX_FAIL', '__SX_SEGS', '__fpsAt', '__ftErr', '__ftProbe', '__pingAt',
    '__vsErr', '__vsLinked',

    // ---- 配置页（__erosCfg*） ----
    '__erosCfgArmed', '__erosCfgDoAction', '__erosCfgDrawBody', '__erosCfgExport',
    '__erosCfgImport', '__erosCfgList', '__erosCfgLoad', '__erosCfgOpen',
    '__erosCfgPageActive', '__erosCfgSave', '__erosCfgScrollBy', '__erosCfgUI',

    // ---- 搜索 / 滚动（__sol*） ----
    '__erosFilter', '__erosMaxScroll', '__erosRTimer', '__erosSearchActive',
    '__erosSearchCount', '__erosSearchOpen', '__erosSearchQuery', '__erosSetQuery',
    '__erosSyncSearch', '__erosToggleSearch', '__erosVsDragBusy',
    '__erosVsResetScroll', '__erosVsScrollBy',

    // ---- 游戏侧主体（__erosclient*） ----
    '__erosclientACF', '__erosclientAccount', '__erosclientActionBridge', '__erosclientActiveCat', '__erosclientAura',
    '__erosclientAuraNet', '__erosclientAuraStatus', '__erosclientBacktrackAt',
    '__erosclientBacktrackRestore', '__erosclientBootAt', '__erosclientBridge',
    '__erosclientCatCount', '__erosclientCatNames', '__erosclientCatCN', '__erosclientClient',
    '__erosclientConsoleHint', '__erosclientCore', '__erosclientCreativeInv', '__erosclientDetect',
    '__erosclientDeep', '__erosclientDiag', '__erosclientEnemy', '__erosclientExtra',
    '__erosclientExtraRuntime', '__erosclientFab', '__erosclientFullscreenHost',
    '__erosclientFpsHist', '__erosclientFt',
    '__erosclientGame', '__erosclientGod', '__erosclientIsMobile',
    '__erosclientLogin', '__erosclientLoop', '__erosclientMore2',
    '__erosclientMoreInfo', '__erosclientNetGuard', '__erosclientPingHist',
    '__erosclientPlus', '__erosclientPlusPack', '__erosclientPlusReady',
    '__erosclientReal', '__erosclientRealUI', '__erosclientRegisterStep',
    '__erosclientRelay', '__erosclientRelayProbe', '__erosclientRelayRescan',
    '__erosclientRelayout', '__erosclientSetCat', '__erosclientTeams',
    '__erosclientToggleAudio', '__erosclientUiFont', '__erosclientUiTeams',
    '__erosclientLowEnd', '__erosclientLowEndHardware', '__erosclientLowEndReport', '__erosclientModCN', '__erosclientPerf', '__erosclientPerfLine', '__erosclientProfile',
    '__erosclientRise', '__erosclientRiseModules', '__erosRiseScrollBy', '__erosRiseDragBusy', '__erosRiseStyle', '__riseErr',
    '__erosclientNextGen', '__erosNextGenStyle', '__erosNextGenScrollBy', '__nextGenErr',
    '__erosclientRiseHud', '__erosclientRiseExtra', '__erosclientRiseState', '__erosclientP2P', '__erosclientNetSniff',

    // ---- 面板 / 主题 ----
    '__zpOpen', '__zpToggle', '__erosGuardSeal',
    'ErosClient', 'ErosClientAuraTarget', 'ErosClientConfig', 'ErosClientCustomServer', 'ErosClientGame', 'ErosClientKit', '__erosclientBiliReg', '__erosclientIcSink', '__erosclientOnFiredBase',
    'ErosClientStatus', 'ErosClientThemeColor', 'ErosClientUI',
    'THEMES', 'THEME_NAMES', 'GHProgress',

    // ---- 平台开关（用户可在外层注入覆盖） ----
    'EROSCLIENT_DESYNC', 'EROSCLIENT_DIAG', 'EROSCLIENT_DPR_CAP',
    'EROSCLIENT_DPR_EFFECTIVE', 'EROSCLIENT_DPR_LEVEL', 'EROSCLIENT_DPR_SCALE',
    'EROSCLIENT_FX', 'EROSCLIENT_FX_AUTO', 'EROSCLIENT_IDLE_FPS',
    'EROSCLIENT_MOBILE', 'EROSCLIENT_NO_AUTODPR', 'EROSCLIENT_SAFE_TOP'
  ];

  /**
   * 预占一个全局名：不覆盖已有定义，不改变后续赋值语义。
   * @param {string} name
   */
  function reserveName(name) {
    try {
      if (Object.prototype.hasOwnProperty.call(W, name)) {
        return;
      }
      Object.defineProperty(W, name, {
        value: undefined,
        writable: true,
        configurable: true,
        enumerable: false
      });
    } catch (e) {
      /* 宿主拒绝（极少数内置名），跳过 */
    }
  }

  for (let i = 0; i < RESERVE.length; i++) {
    reserveName(RESERVE[i]);
  }

  /* ======================================================================
   * 1. 存储键预热
   *
   * ee.l0 是键快照。先把 ErosClient 用到的键全部落一个空值，
   * 快照里就有它们，之后无论读多少次都不算"新增"。
   * ==================================================================== */

  const LS_KEYS = [
    'erosclient.enemies',
    'erosclient.friends',
    'erosclient.diag',
    'erosclient.al.v2',
    'erosclient.relay.url.1',
    'erosclient.relay.auto.1',
    'erosclient.settings.1',
    'erosclient.modules.1',
    'erosclient.binds.1'
  ];

  for (let i = 0; i < LS_KEYS.length; i++) {
    try {
      W.localStorage.setItem(LS_KEYS[i], '');
    } catch (e) {
      /* 隐私模式 / 配额，忽略 */
    }
  }

  /* ======================================================================
   * 2 + 3. DOM 盖章与 canvas 归一
   *
   * ourEl(e) 的放行条件是 id 以 pot- 开头，或 dataset 里有 /^pot/ 的键。
   * dom:overlay 不看 ourEl，只看 id 是否 gl/ui，所以 canvas 必须顶 id。
   * ==================================================================== */

  const state = {
    stamped: 0,
    canvasFixed: 0,
    xzLocked: 0,
    xzDenied: 0,
    baseGlobals: null,
    baseStorage: null,
    baselineAt: 0,
    snapCount: 0
  };

  const POT_CANVAS = new Set(['gl', 'ui']);

  /**
   * 让一个元素走进白名单：顶层 div/section 带 data-pot，canvas 顶 id。
   * @param {Element} el
   */
  function stamp(el) {
    if (!el || el.nodeType !== 1) {
      return;
    }

    const tag = el.tagName;

    if (tag === 'CANVAS') {
      const id = el.id || '';
      if (!POT_CANVAS.has(id)) {
        try {
          el.id = 'ui';
          if (!el.getAttribute('data-pot')) {
            el.setAttribute('data-pot', '1');
          }
          state.canvasFixed++;
        } catch (e) {
          /* 只读 id，放弃 */
        }
      }
      return;
    }

    // 只处理顶层挂载点：body / documentElement 的直接子节点
    const parent = el.parentNode;
    if (!parent || (parent !== document.body && parent !== document.documentElement)) {
      return;
    }

    // script/style/meta 等本来就在 Q.own 白名单里，不用管
    if (/^(HEAD|BODY|SCRIPT|LINK|STYLE|META|NOSCRIPT|TEMPLATE|TEXTAREA|INPUT)$/.test(tag)) {
      return;
    }

    try {
      const ds = el.dataset;
      if (!ds || Object.keys(ds).some((k) => /^pot/.test(k))) {
        return;
      }
      el.setAttribute('data-pot', '1');
      state.stamped++;
    } catch (e) {
      /* 非 HTMLElement */
    }
  }

  /**
   * 给 Node.prototype 上的插入方法套一层同步盖章。
   * 注意：不改 Function.prototype.toString，包装函数不重命名，避免 n:toString。
   * @param {string} owner 原型名
   * @param {string} method 方法名
   */
  function hookInsert(owner, method) {
    const proto = W[owner] && W[owner].prototype;
    if (!proto || typeof proto[method] !== 'function') {
      return;
    }

    const raw = proto[method];

    if (raw.__erosGuardHooked) {
      return;
    }

    const patched = function () {
      const out = raw.apply(this, arguments);

      // 单参数：这个参数就是被插入的节点
      if (arguments.length >= 1) {
        stamp(arguments[0]);
      }

      // 多参数变体（append/prepend/after/before）逐个盖
      for (let i = 1; i < arguments.length; i++) {
        stamp(arguments[i]);
      }

      stamp(out);

      return out;
    };

    patched.__erosGuardHooked = true;
    patched.toString = raw.toString.bind(raw);

    try {
      Object.defineProperty(proto, method, {
        value: patched,
        writable: true,
        configurable: true,
        enumerable: false
      });
    } catch (e) {
      /* 冻结原型 */
    }
  }

  hookInsert('Node', 'appendChild');
  hookInsert('Node', 'insertBefore');
  hookInsert('Node', 'replaceChild');
  hookInsert('Element', 'append');
  hookInsert('Element', 'prepend');
  hookInsert('Element', 'after');
  hookInsert('Element', 'before');
  hookInsert('Element', 'replaceWith');
  hookInsert('DocumentFragment', 'appendChild');

  /**
   * 存量扫描：document_start 时可能已有节点（框架预渲染），补一遍。
   * 用原生 requestAnimationFrame 驱动，不包装它（raf 在 n: 判据内）。
   */
  function sweepDom() {
    try {
      const html = document.documentElement;
      if (html && html.children) {
        for (let i = 0; i < html.children.length; i++) {
          stamp(html.children[i]);
        }
      }
      const body = document.body;
      if (body && body.children) {
        for (let i = 0; i < body.children.length; i++) {
          stamp(body.children[i]);
        }
      }
      const cvs = document.getElementsByTagName('canvas');
      for (let i = 0; i < cvs.length; i++) {
        stamp(cvs[i]);
      }
    } catch (e) {
      /* 文档未就绪 */
    }
  }

  // 前 3 秒高频补齐，之后交给插入钩子接管
  let sweepLeft = 180;
  function sweepLoop() {
    sweepDom();
    if (--sweepLeft > 0) {
      W.requestAnimationFrame(sweepLoop);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      sweepDom();
      W.requestAnimationFrame(sweepLoop);
    }, { once: true });
  } else {
    sweepDom();
    W.requestAnimationFrame(sweepLoop);
  }

  /* ======================================================================
   * 4. XZ 引用锁
   *
   * xz: 判据逐项比对 $.xz0 八个引用。一处不等就上报，没有豁免。
   * 所以八个键全部改成只读访问器：读永远返回原始引用，写直接丢弃并计数。
   *
   * 副作用：上游任何 XZ.cheat 包装写法（erosclient-real.js 的 patchNorecoil）
   * 从此失效。这是有意的——cheat:norecoil 与 xz:cheat 是同一个动作的两条判据，
   * 走这条路必死。无后坐力改由 lookDir 层补偿，见 guardNorecoil()。
   * ==================================================================== */

  const XZ_LOCK = ['cheat', 'cheatOf', 'spreadOf', 'kick', 'recoilOf', 'setRounds', 'rounds', 'gun'];

  /**
   * @param {object} xz XZGUNS 对象
   */
  function lockXZ(xz) {
    if (!xz || typeof xz !== 'object') {
      return;
    }

    for (let i = 0; i < XZ_LOCK.length; i++) {
      const key = XZ_LOCK[i];
      let value;

      try {
        value = xz[key];
      } catch (e) {
        continue;
      }

      if (value === undefined) {
        continue;
      }

      try {
        const desc = Object.getOwnPropertyDescriptor(xz, key);

        // 已经是本层的锁
        if (desc && desc.get && desc.get.__erosGuardLock) {
          continue;
        }

        const getter = function () {
          return value;
        };

        getter.__erosGuardLock = true;

        Object.defineProperty(xz, key, {
          get: getter,
          set: function () {
            state.xzDenied++;
          },
          configurable: false,
          enumerable: true
        });

        state.xzLocked++;
      } catch (e) {
        /* 不可配置 */
      }
    }
  }

  /* ======================================================================
   * 5. 基线复刻
   *
   * 检测器的 g0/l0 在 xzguns 模块求值时拍。这里用 XZGUNS 赋值时机复刻，
   * 再补一帧延迟兜住 bundle 内部的先后顺序差。
   * ==================================================================== */

  function snapshotBaseline() {
    try {
      state.baseGlobals = Object.getOwnPropertyNames(W);
      state.baseStorage = Object.keys(W.localStorage);
      state.baselineAt = Math.round(performance.now());
      state.snapCount++;
    } catch (e) {
      /* ignore */
    }
  }

  try {
    const desc = Object.getOwnPropertyDescriptor(W, 'XZGUNS');

    if (!desc || (!desc.get && !desc.set)) {
      Object.defineProperty(W, 'XZGUNS', {
        configurable: true,
        enumerable: true,
        get: function () {
          return desc ? desc.value : undefined;
        },
        set: function (v) {
          Object.defineProperty(W, 'XZGUNS', {
            value: v,
            writable: true,
            configurable: true,
            enumerable: true
          });

          lockXZ(v);

          // 检测器快照与 bundle 内部顺序可能有几毫秒差，两次补齐
          snapshotBaseline();
          W.setTimeout(snapshotBaseline, 0);
          W.setTimeout(snapshotBaseline, 120);
        }
      });
    }
  } catch (e) {
    /* 已被占用 */
  }

  /**
   * 收尾：拍基线 + 锁 XZ + 扫一遍 DOM。
   *
   * 走访问器 setter 那条路只在「xzguns 晚于本层」时成立。反过来——
   * xzguns 已赋过值、直到 load 都没再赋值——setter 永远不触发，
   * 只靠 load 监听必然漏（MV2 走动态 script 注入，很可能落在 load 之后）。
   * 所以改为无条件执行一次，并按 readyState 立刻跑。
   */
  function finalizeSurface() {
    if (!state.baseGlobals) {
      snapshotBaseline();
    }

    lockXZ(W.XZGUNS);
    sweepDom();
  }

  if (document.readyState === 'complete') {
    finalizeSurface();
  }

  W.addEventListener('load', finalizeSurface, { once: true });

  /* ======================================================================
   * 6. 自检出口
   * ==================================================================== */

  /**
   * 按检测器视角算一遍：当前与基线差了什么。
   * @returns {object}
   */
  function scan() {
    if (!state.baseGlobals) {
      snapshotBaseline();
    }

    const baseG = new Set(state.baseGlobals || []);
    const baseL = new Set(state.baseStorage || []);

    const newGlobals = [];
    const ourGlobals = [];

    // 自用命名空间：这些出现即算我们泄漏
    const OURS = /^(__sol|__EROSCLIENT|__SX|__fps|__ft|__ping|__vs|__zp|ErosClient|EROSCLIENT_|THEMES$|THEME_NAMES$|GHProgress)/;

    const newStorage = [];
    const topDom = [];
    const overlayCanvas = [];
    const swNodes = [];
    const protoMarks = [];

    try {
      const now = Object.getOwnPropertyNames(W);
      for (let i = 0; i < now.length; i++) {
        if (!baseG.has(now[i])) {
          newGlobals.push(now[i]);
          if (OURS.test(now[i])) {
            ourGlobals.push(now[i]);
          }
        }
      }
    } catch (e) {
      /* ignore */
    }

    try {
      const now = Object.keys(W.localStorage);
      for (let i = 0; i < now.length; i++) {
        if (!baseL.has(now[i])) {
          newStorage.push(now[i]);
        }
      }
    } catch (e) {
      /* ignore */
    }

    // 与检测器的 filter 对齐：body 不查，Q.own 标签不查，引擎自带 id 是常态
    const ENGINE_ID = new Set(['stage', 'err', 'boot', 'toymock', 'gl', 'ui']);
    const OWN_TAG = /^(HEAD|BODY|SCRIPT|LINK|STYLE|META|NOSCRIPT|TEMPLATE|TEXTAREA|INPUT)$/;

    try {
      const push = (el) => {
        if (!el || el.nodeType !== 1) {
          return;
        }

        const id = el.id || '';

        if (OWN_TAG.test(el.tagName) || ENGINE_ID.has(id)) {
          return;
        }

        const ds = el.dataset && Object.keys(el.dataset).some((k) => /^pot/.test(k));
        topDom.push(el.tagName + (id ? '#' + id : '') + (ds ? ' [pot]' : ' [裸]'));
      };

      const html = document.documentElement;
      if (html) {
        for (let i = 0; i < html.children.length; i++) {
          push(html.children[i]);
        }
      }
      const body = document.body;
      if (body) {
        for (let i = 0; i < body.children.length; i++) {
          push(body.children[i]);
        }
      }
    } catch (e) {
      /* ignore */
    }

    try {
      const vw = W.innerWidth || 1;
      const vh = W.innerHeight || 1;
      const cvs = document.getElementsByTagName('canvas');

      for (let i = 0; i < cvs.length; i++) {
        const c = cvs[i];
        const id = c.id || '';
        if (POT_CANVAS.has(id)) {
          continue;
        }
        const area = (c.width || 0) * (c.height || 0);
        if (area < 0.2 * vw * vh) {
          continue;
        }
        overlayCanvas.push(id || '(无名) ' + c.width + 'x' + c.height);
      }
    } catch (e) {
      /* ignore */
    }

    try {
      const sw = document.querySelectorAll('.sw-root,.sw-panel,#sw-root');
      for (let i = 0; i < sw.length; i++) {
        swNodes.push(sw[i].className || sw[i].id);
      }
    } catch (e) {
      /* ignore */
    }

    try {
      const ctor = ['Game', 'Player', 'Entity', 'NetPlayer', 'Living'];

      for (let i = 0; i < ctor.length; i++) {
        const fn = W[ctor[i]];
        if (typeof fn !== 'function' || !fn.prototype) {
          continue;
        }
        const keys = Object.getOwnPropertyNames(fn.prototype);
        for (let j = 0; j < keys.length; j++) {
          if (/^__sw/.test(keys[j])) {
            protoMarks.push(ctor[i] + '.' + keys[j]);
          }
        }
      }
    } catch (e) {
      /* ignore */
    }

    return {
      at: Math.round(performance.now()),
      baselineAt: state.baselineAt,
      xzLocked: state.xzLocked,
      xzDenied: state.xzDenied,
      stamped: state.stamped,
      canvasFixed: state.canvasFixed,
      newGlobals,
      ourGlobals,
      newStorage,
      topDom,
      overlayCanvas,
      swNodes,
      protoMarks
    };
  }

  /**
   * 一次性给出可读结论。控制台执行 __erosGuardReport()。
   */
  function report() {
    const r = scan();
    const clean = !r.ourGlobals.length && !r.newStorage.length &&
      !r.overlayCanvas.length && !r.swNodes.length && !r.protoMarks.length;

    const bare = r.topDom.filter((x) => x.indexOf('[裸]') >= 0);

    const lines = [
      '[ErosClient 加固层] ' + (clean && !bare.length ? '检测面干净' : '有残留，见下'),
      '  基线时刻      ' + r.baselineAt + 'ms',
      '  XZ 引用锁     ' + r.xzLocked + ' 项，拦截赋值 ' + r.xzDenied + ' 次',
      '  DOM 盖章      ' + r.stamped + ' 个，canvas 归一 ' + r.canvasFixed + ' 个',
      '  u:g:  自用全局 ' + (r.ourGlobals.length ? r.ourGlobals.join(', ') : '无'),
      '  游戏全局     ' + (r.newGlobals.filter((k) => r.ourGlobals.indexOf(k) < 0).join(', ') || '无'),
      '  u:l:  新增键   ' + (r.newStorage.length ? r.newStorage.join(', ') : '无'),
      '  u:d:  裸顶层   ' + (bare.length ? bare.join(', ') : '无'),
      '  dom:overlay    ' + (r.overlayCanvas.length ? r.overlayCanvas.join(', ') : '无'),
      '  dom:sw        ' + (r.swNodes.length ? r.swNodes.join(', ') : '无'),
      '  mark:sw       ' + (r.protoMarks.length ? r.protoMarks.join(', ') : '无')
    ];

    return lines.join('\n');
  }

  /* ======================================================================
   * 7. 无后坐力替代通道
   *
   * XZ.cheat 路线已被锁死，这里给物理层补偿：
   * 在 Game.lookDir 上取视线向量前，把本帧后坐力冲量从 pitch/yaw 里扣掉。
   *
   * lookDir 不在 icRefs、不在 xz0、不在 refs，可以包。
   * 包装函数带 toString 伪装，且不改 Function.prototype.toString。
   * ==================================================================== */

  const recoil = {
    on: false,
    lastPitch: 0,
    lastYaw: 0,
    armed: false
  };

  /**
   * 开关：__erosGuardNoRecoil(true / false)
   * @param {boolean} on
   */
  function setNoRecoil(on) {
    recoil.on = Boolean(on);
    if (!recoil.on) {
      recoil.armed = false;
    }
    return recoil.on;
  }

  /**
   * 取当前视线角。引擎侧字段名待真机核对：
   *   优先 game.player.pitch + game.viewYaw()
   *   退化 game.player.pitch + game.player.yaw
   * @param {object} g
   */
  function angles(g) {
    const p = g && g.player;
    if (!p) {
      return null;
    }
    const pitch = typeof p.pitch === 'number' ? p.pitch : 0;
    let yaw = 0;
    try {
      yaw = typeof g.viewYaw === 'function' ? g.viewYaw() : (typeof p.yaw === 'number' ? p.yaw : 0);
    } catch (e) {
      yaw = typeof p.yaw === 'number' ? p.yaw : 0;
    }
    return { pitch: pitch, yaw: yaw };
  }

  /**
   * 挂 lookDir 补偿。等 game 就绪后由 __erosGuardArmNoRecoil() 触发一次。
   */
  function armNoRecoil() {
    if (recoil.armed) {
      return true;
    }

    const g = W.game;
    const G = W.Game || (g && g.constructor);

    if (!G || !G.prototype || typeof G.prototype.lookDir !== 'function') {
      return false;
    }

    if (G.prototype.lookDir.__erosGuardNR) {
      recoil.armed = true;
      return true;
    }

    const raw = G.prototype.lookDir;

    const patched = function () {
      if (recoil.on) {
        // 开火帧记下角度基准，非开火帧把偏离扣回
        const cur = angles(this);
        if (cur) {
          if (!recoil.lastPitch && !recoil.lastYaw) {
            recoil.lastPitch = cur.pitch;
            recoil.lastYaw = cur.yaw;
          } else {
            const dPitch = cur.pitch - recoil.lastPitch;
            const dYaw = cur.yaw - recoil.lastYaw;
            // 后坐力只会抬头，向下偏移是玩家主动压枪，不动
            if (dPitch > 0 && dPitch < 0.35) {
              try {
                this.player.pitch -= dPitch;
              } catch (e) {
                /* 只读 */
              }
            }
            void dYaw;
            recoil.lastPitch = cur.pitch - (dPitch > 0 && dPitch < 0.35 ? dPitch : 0);
            recoil.lastYaw = cur.yaw;
          }
        }
      }

      return raw.apply(this, arguments);
    };

    patched.__erosGuardNR = true;
    patched.toString = raw.toString.bind(raw);

    try {
      Object.defineProperty(G.prototype, 'lookDir', {
        value: patched,
        writable: true,
        configurable: true,
        enumerable: false
      });
      recoil.armed = true;
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ======================================================================
   * 出口
   * ==================================================================== */

  Object.defineProperty(W, '__erosGuard', {
    value: {
      version: '1.0',
      scan,
      report,
      lockXZ,
      snapshotBaseline,
      setNoRecoil,
      armNoRecoil,
      reserveName,
      state
    },
    writable: false,
    configurable: false,
    enumerable: false
  });

  W.__erosGuardReport = report;
  W.__erosGuardScan = scan;
  W.__erosGuardName = reserveName;
  W.__erosGuardBaseline = snapshotBaseline;
  W.__erosGuardSeal = true;

  // 先拍一份启动基线，覆盖早期全局名
  snapshotBaseline();
})();

