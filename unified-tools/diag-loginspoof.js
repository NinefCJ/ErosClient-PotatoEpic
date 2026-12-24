/* LoginSpoof 失效根因诊断资产（javascript-testing-patterns）
 * 复现三件事：
 *  1) 游戏 Account 是模块内 const，window.Account / window.eval('Account') 均拿不到
 *  2) 现有 installToken 只写 token，不构造 data -> loggedIn 恒 false
 *  3) wantPush 要求 mode===2，Spoof/Register 模式都不推送 token
 */
'use strict';
const C = require('./lib/config');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const suite = fs.readFileSync(path.join(ROOT, 'src/modules/Misc/AccountSuite.js'), 'utf8');

console.log('=== 静态证据 ===');
const checks = {
  'accountObject 查 window.Account': suite.includes("typeof window.Account !== 'undefined'"),
  'accountObject 查 window.eval': suite.includes("window.eval('Account')"),
  'installToken 设置 acc.data': /acc\.data\s*=\s*token\.account|acc\.data\s*=\s*\{\s*mid/.test(suite),
  'installToken 写 localStorage mcjs-account': suite.includes("mcjs-account"),
  'wantPush 仅限 Both 模式': suite.includes("mode() === 2"),
  'pushToken 在 pseudoLogin 中调用': /pseudoLogin[\s\S]*?wantPush\(\)/.test(suite),
  'Spoof 按钮调 installGameToken': suite.includes('const ok = installGameToken(r)')
};
for (const k of Object.keys(checks)) console.log((checks[k] ? 'YES ' : 'NO  ') + k);

console.log('\n=== 行为复现：模块内 const 取不到 ===');
const sandbox = {
  console, Date, JSON, Math, Object, Array, Number, String, Boolean, RegExp, Promise,
  TextEncoder, Uint8Array, DataView,
  location: { origin: 'https://www.bilibilitoy.com', href: 'https://www.bilibilitoy.com/toy/potatoepic/1/index.html', pathname: '/toy/potatoepic/1/index.html' },
  localStorage: (() => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; })(),
  document: { querySelectorAll: () => [], addEventListener: () => {} },
  window: null, getMod: () => null,
  addEventListener: () => {}, setInterval: () => 1, clearInterval: () => {},
  chrome: undefined, browser: undefined
};
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox;
sandbox.parent = { postMessage: () => {} };
vm.createContext(sandbox);
/* 模拟游戏脚本用模块内 const 声明 Account */
vm.runInContext('(function(){ const Account = {token:"",data:null,loggedIn:true}; })();', sandbox);
vm.runInContext(suite, sandbox, { filename: 'AccountSuite.js' });
let accViaWindow = null, accViaEval = null;
try { accViaWindow = vm.runInContext('(typeof window.Account!=="undefined"&&window.Account)||null', sandbox); } catch (e) {}
try { accViaEval = vm.runInContext("window.eval('Account')||null", sandbox); } catch (e) {}
console.log('window.Account =', accViaWindow);
console.log("window.eval('Account') =", accViaEval);
console.log('=> accountObject() 返回 null，installToken 直接 false');

console.log('\n=== 行为复现：只写 token 不写 data ===');
const fakeAcc = { token: '', data: null, get loggedIn() { return !(!this.token || !this.data); } };
fakeAcc.token = 'tok-abc';
console.log('仅设 token 后 loggedIn =', fakeAcc.loggedIn, '(期望 true，实际 false)');
fakeAcc.data = { uid: 1, name: 'pseudo' };
console.log('补 data 后 loggedIn =', fakeAcc.loggedIn);

console.log('\n结论：需要 (a) 从 localStorage 权威恢复 / 注入内存，(b) 构造 data 并写 mcjs-account，');
console.log('      (c) 让 Spoof/Register 模式也下发 token，而不是仅 Both。');
