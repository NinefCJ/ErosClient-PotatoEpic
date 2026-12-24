;window.__SXSEG='extension/otasign.js';
/* ErosClient OTA 签名基线比对器（严格只读）
 *
 * 数据来源：AlwayswinTeam/PotatoEpicOTASign（公开 baseline.json / overrides.json）。
 * 用途：
 *   1) 内嵌 v128188 的官方 integrity 真值表 {b,f,x,i}，供运行时与自检比对
 *      Integrity.report() 的结果是否结构合规、是否混入外源/内联脚本痕迹；
 *   2) 记录 version / bundleHash / snapshot hash 作为游戏构建漂移哨兵，
 *      显式 checkRemote() 时与远端基线对照，发现更新即可触发逆向同步；
 *   3) 汇总 833 项函数指纹与 1637 项环境 token 的规模元信息，供诊断展示。
 *
 * 硬约束：
 *   - 只读：绝不写回 Integrity.report / reportWithin，绝不修改 hello/host/join 的 ic 包；
 *   - 默认零网络：只有显式调用 checkRemote() 才发起只读 GET，不启动常驻轮询；
 *   - overrides.json 仅作只读观测，绝不把上游注入白名单套用到本客户端的 ic。
 */
(() => {
  'use strict';

  const BASELINE_URL = 'https://raw.githubusercontent.com/AlwayswinTeam/PotatoEpicOTASign/main/baseline.json';
  const OVERRIDES_URL = 'https://raw.githubusercontent.com/AlwayswinTeam/PotatoEpicOTASign/main/overrides.json';

  const EMBEDDED = {
    "version": "57267118414848-v128188",
    "gameBuild": "2026.11.14a",
    "capturedAt": "2026-12-20T01:20:44.965Z",
    "snapshotManifestHash": "2ae90b43f245161b03a16ec67a61905b7b59afc1aa3e4c2d7393ec9bbc9557c3",
    "snapshotContentHash": "fa4e336edd4d969511a19441b1124ebf58c4207c1f22e9870bad113ba52567c9",
    "bundleHash": "6a642457a5dd61943b080d7dbd5292d964c1e925348e31ede08871fcc972d1bc",
    "integrity": {
      "b": "2026.11.14a",
      "f": {
        "index.html": "4d277f795f63d238",
        "js/pack1.js": "2a3192a877c8dcf6",
        "js/blocks.js": "569d185c1cc437ea",
        "js/world.js": "2405c599c6d0eda8",
        "js/mesher.js": "8dc8bcdde6a0e2b1",
        "js/models.js": "646cc398c9aa454d",
        "js/pack2.js": "88efd65b8ca6366c",
        "js/etex.js": "ea6ed77365d6fd7a",
        "js/emodel.js": "162f975c45633e13",
        "js/vmobs.js": "75ec1f467bd9d5c4",
        "js/mobs_animals.js": "6864bae409a549ac",
        "js/mobs_water.js": "cb973a49b4783a1f",
        "js/mobs_hostile.js": "5f658a887037d973",
        "js/mobitems.js": "3871b5a14627f747",
        "js/spawning.js": "b77438476fc58ed4",
        "js/draw2.js": "93d861703673a304",
        "js/blockents.js": "08e90ad30797ad83",
        "js/decor.js": "5ed317458ed2b6a7",
        "js/items3.js": "9f5e2f062d2de569",
        "js/specials.js": "79c9f2dae39f41a2",
        "js/cmdrun.js": "15b303580b6960a0",
        "js/mods_ui.js": "edc87952208b0d15",
        "js/mods_code.js": "3bcbbf69c698b0cb",
        "js/main.js": "ba141fdd35870318",
        "js/touch.js": "142b5f9e216b9158",
        "js/perf.js": "c741cdd52ed03698",
        "js/netconfig.js": "d8fdc540b248363a",
        "js/net.js": "f57aaf770b4f868a",
        "js/telemetry.js": "6e471afd145e5368",
        "js/toy.js": "1e35163b8b438623",
        "js/account.js": "5af8bf2322b332cf",
        "js/capes.js": "f4c717664219ad92",
        "js/skins.js": "c58f471690a6f982",
        "js/social.js": "9f9af9bea22dd046",
        "js/mobile.js": "df53aeeb6de1d182",
        "js/onboard.js": "612a92269742c8c6",
        "js/jing_tex.js": "e36ecf7954a78567",
        "js/companion.js": "76d24c344177c3aa",
        "js/extras.js": "5891dd411b632989",
        "js/cosmetics.js": "658f9a92fee8b140",
        "js/news.js": "70bb488610803ba7",
        "js/checkin.js": "52267cc7e50f46d3",
        "js/shareholders.js": "75eacdc50cf7423e",
        "js/live.js": "1ad18299fb64c455",
        "js/anticheat.js": "de9ebc97dee318e2",
        "js/p2p.js": "99eaa237b18bad6d",
        "js/panorama.js": "be2bfd66bf20a85c",
        "js/potato.js": "9d94a41e7678b185",
        "js/pad.js": "bba7ba71d6d90ec5",
        "js/padnav.js": "37bce5f127f11ef0",
        "js/padui.js": "d4fe1c787dc4f809",
        "js/potui.js": "a15b5f315b80cdd4"
      },
      "x": [],
      "i": [
        "45951c38eda63b80",
        "bb0fb18f21641278",
        "14af6f3f6d33e8a4",
        "99cd362008c98c04",
        "3c46c4a1da297afb",
        "1db162f63f6fa251",
        "ecaa16f1c3765d4b",
        "3a90b63459cf15f8",
        "6ce2dd9ecc133a72",
        "6887e1a9d59c00bd",
        "638f6027b731c67f",
        "88bc9af8391672a8",
        "c46b5dbb8024a1c9",
        "74ae9e6d8c675d76",
        "7a8ef57342c427c2",
        "60930bd13242b159",
        "3b4d5b388c45b256",
        "b8cdf03b09ddadf0",
        "da3d61a79e45a5dd",
        "949fabe7ab50a57a"
      ]
    },
    "functionCount": 833,
    "functionGroups": {
      "XZ": 307,
      "G": 319,
      "P": 59,
      "E": 24,
      "N": 59,
      "U": 65
    },
    "environmentTokens": 1637
  };

  const state = { remote: null, overrides: null, drift: null, lastCompare: null, lastCheckAt: 0 };

  function isObj(v) { return Boolean(v && typeof v === 'object' && !Array.isArray(v)); }

  function deepFreeze(o) {
    if (!o || typeof o !== 'object' || Object.isFrozen(o)) return o;
    Object.keys(o).forEach((k) => deepFreeze(o[k]));
    return Object.freeze(o);
  }
  deepFreeze(EMBEDDED);

  /** 把 Integrity.report() 的结果与官方基线逐项比对；纯函数式，不修改入参。 */
  function compare(report, base) {
    const lb = isObj(base) ? base : EMBEDDED;
    const ref = isObj(lb.integrity) ? lb.integrity : EMBEDDED.integrity;
    const r = isObj(report) ? report : {};
    const rf = isObj(r.f) ? r.f : {};
    const ri = Array.isArray(r.i) ? r.i.map(String) : [];
    const rx = Array.isArray(r.x) ? r.x.slice() : [];
    const issues = [];
    const expectedBuild = String(ref.b || lb.gameBuild || EMBEDDED.gameBuild);
    const actualBuild = r.b == null ? '' : String(r.b);
    const buildOk = actualBuild === expectedBuild;
    if (!buildOk) issues.push('build mismatch: expected ' + expectedBuild + ', got ' + (actualBuild || '<missing>'));

    const refF = isObj(ref.f) ? ref.f : {};
    const missingF = [], mismatchedF = [], unexpectedF = [];
    for (const k of Object.keys(refF)) {
      if (!Object.prototype.hasOwnProperty.call(rf, k)) { missingF.push(k); continue; }
      const actual = String(rf[k]);
      const expected = String(refF[k]);
      if (actual !== expected) mismatchedF.push({ key: k, expected, actual });
    }
    for (const k of Object.keys(rf)) {
      if (!Object.prototype.hasOwnProperty.call(refF, k)) unexpectedF.push(k);
    }
    if (missingF.length) issues.push('missing f entries: ' + missingF.length);
    if (mismatchedF.length) issues.push('mismatched f entries: ' + mismatchedF.length);
    if (unexpectedF.length) issues.push('unexpected f entries: ' + unexpectedF.length);

    const expI = (Array.isArray(ref.i) ? ref.i : []).map(String);
    const expSet = new Set(expI), gotSet = new Set(ri);
    const missingI = expI.filter((h) => !gotSet.has(h));
    const extraI = ri.filter((h) => !expSet.has(h));
    const matchedI = expI.filter((h) => gotSet.has(h)).length;
    if (missingI.length) issues.push('missing i hashes: ' + missingI.length);
    if (extraI.length) issues.push('extra i hashes: ' + extraI.length);
    if (rx.length) issues.push('external script sources in ic.x: ' + rx.length);

    const result = {
      ok: issues.length === 0,
      buildOk, expectedBuild, actualBuild,
      fileCount: Object.keys(rf).length, expectedFileCount: Object.keys(refF).length,
      missingF, mismatchedF, unexpectedF,
      expectedI: expI.length, actualI: ri.length, matchedI, missingI, extraI,
      extraX: rx.length, x: rx,
      issues
    };
    state.lastCompare = { at: Date.now(), ok: result.ok, issues: result.issues.slice() };
    return result;
  }

  /** 比较远端基线与内嵌基线的构建锚点；异常数据一律视为未检出漂移，避免假阳性。 */
  function detectDrift(remote, base) {
    const lb = isObj(base) ? base : EMBEDDED;
    if (!isObj(remote) || typeof remote.version !== 'string') {
      return { checked: false, drift: false, reason: 'no remote baseline' };
    }
    const fields = ['version', 'gameBuild', 'bundleHash', 'snapshotManifestHash', 'snapshotContentHash'];
    const changed = fields.filter((k) => lb[k] && remote[k] && String(remote[k]) !== String(lb[k]));
    return {
      checked: true,
      drift: changed.length > 0 || remote.version !== lb.version,
      changed,
      expectedVersion: lb.version, remoteVersion: remote.version,
      expectedBundle: lb.bundleHash, remoteBundle: remote.bundleHash || null
    };
  }

  /** 显式远端校验：只读 GET baseline + overrides，带超时，失败静默返回 {ok:false}。 */
  function checkRemote(timeoutMs) {
    const limit = Math.max(1000, Math.min(30000, Number(timeoutMs) || 8000));
    if (typeof fetch !== 'function') return Promise.resolve({ ok: false, error: 'fetch unavailable' });
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    const getJson = (url) => fetch(url, {
      cache: 'no-store', credentials: 'omit',
      signal: ctrl ? ctrl.signal : undefined
    }).then((res) => {
      if (!res || !res.ok) throw new Error('HTTP ' + (res && res.status));
      return res.json();
    });
    if (ctrl) timer = setTimeout(() => ctrl.abort(), limit);
    return Promise.all([getJson(BASELINE_URL), getJson(OVERRIDES_URL).catch(() => null)]).then((pair) => {
      const remote = pair[0];
      if (!isObj(remote) || !isObj(remote.integrity) || typeof remote.version !== 'string') {
        throw new Error('malformed baseline');
      }
      state.remote = {
        version: remote.version, gameBuild: remote.gameBuild, bundleHash: remote.bundleHash,
        snapshotManifestHash: remote.snapshotManifestHash, snapshotContentHash: remote.snapshotContentHash,
        integrity: remote.integrity
      };
      state.overrides = pair[1];
      state.drift = detectDrift(remote, EMBEDDED);
      state.lastCheckAt = Date.now();
      return {
        ok: true,
        drift: state.drift,
        remote: { version: remote.version, gameBuild: remote.gameBuild, bundleHash: remote.bundleHash },
        overridesVersion: pair[1] && pair[1].version || null
      };
    }, (err) => ({ ok: false, error: String((err && err.message) || err) })).then((out) => {
      if (timer) clearTimeout(timer);
      return out;
    });
  }

  function status() {
    const f = EMBEDDED.integrity.f || {};
    const i = EMBEDDED.integrity.i || [];
    const x = EMBEDDED.integrity.x || [];
    return {
      source: BASELINE_URL,
      embedded: {
        version: EMBEDDED.version, gameBuild: EMBEDDED.gameBuild, capturedAt: EMBEDDED.capturedAt,
        bundleHash: EMBEDDED.bundleHash, snapshotManifestHash: EMBEDDED.snapshotManifestHash,
        snapshotContentHash: EMBEDDED.snapshotContentHash,
        integrityF: Object.keys(f).length, integrityI: i.length, integrityX: x.length,
        functionCount: EMBEDDED.functionCount, functionGroups: Object.assign({}, EMBEDDED.functionGroups),
        environmentTokens: EMBEDDED.environmentTokens
      },
      remote: state.remote ? {
        version: state.remote.version, gameBuild: state.remote.gameBuild, bundleHash: state.remote.bundleHash
      } : null,
      drift: state.drift,
      overridesVersion: state.overrides ? state.overrides.version : null,
      lastCompare: state.lastCompare,
      lastCheckAt: state.lastCheckAt
    };
  }

  Object.defineProperty(window, '__erosOtaSign', {
    value: Object.freeze({
      BASELINE_URL, OVERRIDES_URL, EMBEDDED,
      compare, detectDrift, checkRemote, status
    }),
    configurable: false, enumerable: false, writable: false
  });
})();
;try{window.__SX_SEGS.push('extension/otasign.js')}catch(_){}
