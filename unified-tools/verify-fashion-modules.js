/* 依据角色时装系统逆向成果增强 UnLock / LoginSpoof 的专项验证。
 *   A. 源码断言（UnLock 五处 Hook + LoginSpoof 数据面）
 *   B. vm 运行 installPotatoUnlock（全解锁 / look 广播 / 服务端覆盖不回弹 / 回滚）
 *   C. vm 运行 LoginSpoof makeData（owned/skin 全量时装）
 *   D. 构建产物取证
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const cp = require('child_process');
const C = require('./lib/config');
const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
function ok(name, cond, detail) {
  if (cond) { pass++; console.log('PASS ' + name + (detail ? ' :: ' + detail : '')); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}
function extractFn(src, marker) {
  const i = src.indexOf(marker);
  if (i < 0) return '';
  let depth = 0, j = i;
  for (; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}') {
      depth--;
      if (depth === 0) { j++; break; }
    }
  }
  return src.slice(i, j);
}

const bundleB = C.readSrc('modules/UnLock.js');
const bundleA = C.readSrc('mods/bundle-a.js');
const accountBundle = C.readSrc('modules/account-bundle.js');
const gameJs = C.readSrc('extension/erosclient-game.js');
const settings = C.readSrc('ui/settings.js');

console.log('=== A. 源码断言 ===');
for (const list of ['userscript', 'ui', 'game']) {
  ok('段表 ' + list + ' 含 UnLock', (C.SEGS[list] || []).includes('modules/unlock.js'));
}
ok('UnLock 五处时装判权 Hook',
  bundleB.includes('cos.owned = wrapped') && bundleB.includes('cos.has = wrapped')
  && bundleB.includes('capes.unlocked = wrapped') && bundleB.includes('acc.took = wrapped')
  && bundleB.includes('Net.prototype.sendLook = wrapped')
  && bundleB.includes('__erosclientFashionUnlock'));
ok('UnLock 安装与回滚接线', bundleB.includes('installFashionPatches();')
  && bundleB.includes('restoreFashionPatches();')
  && bundleB.includes('acc.data.skin = Object.assign({'));
ok('UnLock 描述覆盖角色时装', bundleA.includes('角色时装') && bundleB.includes('character cosmetics'));
ok('LoginSpoof 权威数据补 owned/skin', accountBundle.includes('function fashionOwned()')
  && accountBundle.includes('function fashionSkin(d)')
  && accountBundle.includes('d.owned = Array.from(new Set(')
  && accountBundle.includes('d.skin = fashionSkin(d)'));
ok('游戏侧 LoginSpoof 补 owned/skin', gameJs.includes('function fashionOwned()')
  && gameJs.includes('function fashionSkin(d)')
  && gameJs.includes('owned: fashionOwned()')
  && gameJs.includes('d.skin = fashionSkin(d)'));
ok('设置项说明覆盖时装数据', settings.includes('伪造 Account.data.owned/skin 全量角色时装数据'));

console.log('=== B. UnLock vm 运行时 ===');
const unlockFn = extractFn(bundleB, 'function installPotatoUnlock(bridge) {');
ok('抽取 installPotatoUnlock', unlockFn.length > 10000, unlockFn.length + ' chars');
const COS_IDS = [
  'hat:straw', 'hat:tophat', 'hat:crown', 'pet:snowman', 'pre:potato',
  'cape:penguin', 'cape:penguinwalk', 'cape:goldapple', 'pet:lantern',
  'hat:chef', 'cape:smeltery', 'cape:fireworks'
];
const CAPE_IDS = [
  'potato', 'sakura', 'starry', 'ocean', 'sunset', 'lava', 'nebula',
  'admender', 'admaurora', 'admriver', 'admgold', 'admvoid',
  'penguin', 'penguinwalk', 'goldapple', 'smeltery', 'fireworks'
];
const storage = Object.create(null);
const localStorage = {
  getItem: (k) => (k in storage ? storage[k] : null),
  setItem: (k, v) => { storage[k] = String(v); },
  removeItem: (k) => { delete storage[k]; }
};
const sentLooks = [];
const sandbox = {
  localStorage, console, performance: { now: () => 1000 },
  setInterval: () => 1, clearInterval: () => {}, setTimeout: (fn) => { fn(); return 1; },
  __SX_FAIL: [], __SX_ERRS: [], __SX_SEGS: []
};
sandbox.window = sandbox;
sandbox.self = sandbox;
sandbox.globalThis = sandbox;

const Cosmetics = {
  LIST: COS_IDS.map((id) => ({ id, kind: id.split(':')[0] })),
  owned() {
    return Array.isArray(sandbox.Account.data && sandbox.Account.data.owned)
      ? sandbox.Account.data.owned : [];
  },
  has(id) { return this.owned().includes(id); },
  mine() { return { hat: 'straw', pet: null, pre: null }; }
};
const Capes = {
  list: CAPE_IDS.map((id) => ({ id, admin: id.startsWith('adm'), ev: ['penguin','penguinwalk','goldapple','smeltery','fireworks'].includes(id), anim: ['sunset','lava','nebula'].includes(id) || id.startsWith('adm') })),
  info(id) { return this.list.find((x) => x.id === id) || null; },
  unlocked(id) {
    const n = this.info(id);
    if (!n) return false;
    if (n.ev) return Cosmetics.owned().includes('cape:' + id);
    if (n.admin) return Boolean(sandbox.Account.data && sandbox.Account.data.super);
    return sandbox.Account.has(n.anim ? 'anim' : 'static');
  },
  of() { return sandbox.Account.data && sandbox.Account.data.skin && sandbox.Account.data.skin.cape || null; }
};
const Account = {
  token: '',
  data: { id: 1, name: 'Tester', super: false, owned: ['hat:straw'], skin: { hat: 'straw' } },
  has(kind) { return Boolean(this.data && this.data.super) && ['anim','static','skin','online','jing'].includes(kind); },
  allUnlocked() { return false; },
  checkUnlocks() { return Promise.resolve({ ok: true }); },
  save() { storage['mcjs-account'] = JSON.stringify({ token: this.token, account: this.data }); },
  took(res) { if (res && res.account) this.data = res.account; this.save(); return res; }
};
const Skins = {
  mine(g) {
    const look = (Account.data && Account.data.skin) || {};
    return Object.assign({ skin: null, slim: false, cape: Capes.of(g, g && g.player) }, Cosmetics.mine(g), {
      hat: look.hat || null, pet: look.pet || null, pre: look.pre || null,
      skin: look.skin || null, slim: !!look.slim
    });
  }
};
function NetClient() {}
NetClient.prototype.send = function (obj) { sentLooks.push(obj); };
NetClient.prototype.sendLook = function () { this.send({ t: 'look', look: Skins.mine(sandbox.game) }); };
const game = { state: 'play', player: {}, net: null };
Object.assign(sandbox, { Cosmetics, Capes, Account, Skins, NetClient, game });
game.net = new NetClient();
vm.createContext(sandbox);
vm.runInContext(unlockFn, sandbox, { filename: 'installPotatoUnlock.js' });

let configHandler = null;
const bridge = { game: 'potatoepic', onConfig(ch, fn) { if (ch === 'erosclient-misc') configHandler = fn; } };
sandbox.installPotatoUnlock(bridge);
ok('注册 erosclient-misc 配置监听', typeof configHandler === 'function');

ok('注入前：高级时装与管理员披风未解锁',
  Cosmetics.has('hat:crown') === false && Capes.unlocked('admvoid') === false);
configHandler({ type: 'config', module: 'unlock', enabled: true });
ok('UnLock 开启：全量 owned + super + skin 六字段',
  COS_IDS.every((id) => Account.data.owned.includes(id))
  && CAPE_IDS.every((id) => Account.data.owned.includes('cape:' + id))
  && Account.data.super === true
  && ['skin','slim','cape','hat','pet','pre'].every((k) => k in Account.data.skin));
ok('UnLock 开启：Cosmetics.has / Capes.unlocked 全通过',
  COS_IDS.every((id) => Cosmetics.has(id)) && CAPE_IDS.every((id) => Capes.unlocked(id)));

Account.data.skin = { hat: 'crown', pet: 'snowman', pre: 'potato', cape: 'admvoid', skin: 'p:steve', slim: true };
game.net.sendLook();
const lastLook = sentLooks[sentLooks.length - 1];
ok('NetClient.sendLook 广播合法外观包', lastLook && lastLook.t === 'look' && lastLook.look
  && lastLook.look.hat === 'crown' && lastLook.look.cape === 'admvoid'
  && lastLook.look.pet === 'snowman' && /^p:[a-z_]{3,20}$/.test(lastLook.look.skin));

Account.took({ account: { id: 1, name: 'Tester', super: false, owned: ['hat:straw'], skin: { hat: 'straw' } } });
ok('服务端 /api/account/me 覆盖后自动重断言',
  Account.data.super === true && Account.data.owned.includes('hat:crown')
  && ['skin','slim','cape','hat','pet','pre'].every((k) => k in Account.data.skin)
  && Capes.unlocked('admvoid') === true);

configHandler({ type: 'config', module: 'unlock', enabled: false });
ok('UnLock 关闭：判权与 owned/super 完全回滚',
  Cosmetics.has('hat:crown') === false && Capes.unlocked('admvoid') === false
  && Account.data.super === false);

console.log('=== C. LoginSpoof makeData vm 运行时 ===');
const ab = C.readSrc('modules/account-bundle.js');
const fashionFns = extractFn(ab, 'function fashionOwned()') + '\n'
  + extractFn(ab, 'function fashionSkin(d)') + '\n'
  + extractFn(ab, 'function makeData(token)');
const abCtx = { Cosmetics, Capes, Date, Object, Array, Set };
vm.createContext(abCtx);
vm.runInContext(fashionFns + '\nthis.makeData = makeData;', abCtx);
const made = abCtx.makeData({ access_token: 'tok', mid: 4242, email: 'tester' });
ok('makeData 注入全量时装 owned 与 skin 六字段',
  made.super === true && COS_IDS.every((id) => made.owned.includes(id))
  && CAPE_IDS.every((id) => made.owned.includes('cape:' + id))
  && ['skin','slim','cape','hat','pet','pre'].every((k) => k in made.skin));
const made2 = abCtx.makeData({ account: { id: 7, name: 'Real', owned: ['hat:straw'], skin: { hat: 'tophat' } } });
ok('makeData 保留真实数据并补齐不覆盖已选外观',
  made2.id === 7 && made2.name === 'Real' && made2.skin.hat === 'tophat'
  && made2.owned.includes('hat:crown'));

console.log('=== D. 构建产物取证 ===');
const USER = C.USER;
if (fs.existsSync(USER)) {
  const u = fs.readFileSync(USER, 'utf8');
  ok('用户脚本含 UnLock/LoginSpoof 时装增强', u.includes('__erosclientFashionUnlock')
    && u.includes('function fashionOwned()') && u.includes('d.skin = fashionSkin(d)'));
} else {
  ok('用户脚本产物存在', false, 'missing ' + USER);
}
for (const v of C.VARIANTS) {
  const zipPath = C.asset(v);
  if (!fs.existsSync(zipPath)) { ok(v + ' 扩展包存在', false, 'missing ' + zipPath); continue; }
  const out = cp.execFileSync(process.env.PYTHON || 'python', ['-c',
    'import zipfile,sys,base64;z=zipfile.ZipFile(sys.argv[1]);' +
    'u=[n for n in z.namelist() if n.endswith("__bundle-ui.js")][0];' +
    'g=[n for n in z.namelist() if n.endswith("__bundle-game.js")][0];' +
    'print("UI|"+base64.b64encode(z.read(u)).decode());' +
    'print("GAME|"+base64.b64encode(z.read(g)).decode())',
    zipPath], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const lines = out.trim().split('\n');
  const uiJs = Buffer.from(lines[0].slice(3), 'base64').toString('utf8');
  const gameBundle = Buffer.from(lines[1].slice(5), 'base64').toString('utf8');
  ok(v + ' __bundle-ui.js 含 LoginSpoof 时装数据', uiJs.includes('function fashionOwned()')
    && uiJs.includes('d.owned = Array.from(new Set('));
  ok(v + ' __bundle-game.js 含 UnLock 时装 Hook', gameBundle.includes('__erosclientFashionUnlock')
    && gameBundle.includes('function fashionOwned()'));
}

console.log('=== RESULT pass=' + pass + ' fail=' + fail + ' ===');
process.exit(fail ? 1 : 0);
