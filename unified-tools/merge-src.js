/* 源码整合：把 80+ 个段文件按「同层相邻」合并成约 30 个可维护单元。
 *
 * 原则：
 *   1. 只合并 segments 列表里**相邻**的段 —— 拼接顺序完全不变，构建产物功能等价。
 *   2. 每个源文件开头的 `;window.__SXSEG='x';` 与末尾的 __SX_SEGS.push 行会被剥掉，
 *      只在合并文件的头尾各留一份，诊断条里的"当前段"才有意义。
 *   3. STANDALONE 列表里的文件（DeepPack / AccountSuite / ACFortify / …）不改名不合并，
 *      它们会被单独复制到扩展根目录，文件名有外部语义。
 *   4. _shell-mid.js / _shell-end.js / _preamble.js 是 userscript 外壳，保持独立。
 *   5. 原文件先整份备份到 _src-backup-1.9.28/，验证通过后由调用方决定是否删除。
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = require('./lib/config').ROOT;
const SRC = path.join(ROOT, 'erosclient-unified/src');
const TOOLS = path.join(ROOT, 'erosclient-unified/tools');
const BACK = path.join(ROOT, 'erosclient-unified/_src-backup-1.9.28');

const SEGS = JSON.parse(fs.readFileSync(path.join(TOOLS, 'segments.json'), 'utf8'));

/* ---------------------------------------------------------------- 分组 */
/* 用段名描述，脚本自己去找序号 —— 比手写下标可靠 */
const GROUPS = [
  { out: 'ext/combat.js', members: ['extension/erosclient-gun.js', 'extension/erosclient-combatfx.js'] },
  { out: 'ext/plus-aura.js', members: ['extension/erosclient-plus.js', 'extension/erosclient-aura.js'] },
  {
    out: 'ui/core.js',
    members: ['extension/boot.js', 'js/status-bus.js', 'js/core.js', 'js/mobile-shell.js']
  },
  {
    out: 'mods/gameplay.js',
    members: [
      'modules/Combat/AimBot.js', 'modules/Combat/GunPack.js', 'modules/Combat/CombatFx.js',
      'modules/Combat/TriggerBot.js', 'modules/Combat/NoRecoil.js', 'modules/Combat/Aura.js',
      'modules/Combat/CrouchShot.js', 'modules/Combat/OneShot.js', 'modules/Combat/GunStats.js',
      'modules/Combat/Extras.js',
      'modules/Movement/Sprint.js', 'modules/Movement/NoJumpDelay.js', 'modules/Movement/CombatMove.js',
      'modules/Player/AntiAim.js', 'modules/Player/ThirdPersonView.js', 'modules/Player/HeadHide.js',
      'modules/Player/Extras.js', 'modules/Player/ESP.js', 'modules/Player/CustomName.js'
    ]
  },
  {
    out: 'mods/visual.js',
    members: [
      'modules/Visual/Interface.js', 'modules/Visual/ClickGui.js', 'modules/Visual/ClickGuiFatality.js',
      'modules/Visual/ClickGuiVesper.js', 'modules/Visual/Watermark.js', 'modules/Visual/MusicPlayer.js',
      'modules/Visual/DynamicIsland.js', 'modules/Visual/FxQuality.js', 'modules/Visual/HudEditor.js',
      'modules/Visual/Arraylist.js', 'modules/Visual/Hud.js', 'modules/Visual/Hud2.js',
      'modules/Visual/Overlay.js', 'modules/Visual/Keystrokes.js', 'modules/Visual/Notifications.js',
      'modules/Visual/BulletTracers.js'
    ]
  },
  {
    out: 'mods/misc.js',
    members: [
      'modules/Misc/ToggleSounds.js', 'modules/Misc/UnLock.js', 'modules/Misc/Cosmetic.js',
      'modules/Misc/AutoDodge.js', 'modules/Misc/KillSound.js'
    ]
  },
  {
    out: 'mods/extension.js',
    members: [
      'modules/Combat/Extension.js', 'modules/Player/Extension.js',
      'modules/Movement/Extension.js', 'modules/Misc/Extension.js'
    ]
  },
  { out: 'mods/plus.js', members: ['modules/Misc/AutoReport.js', 'modules/Plus/PlusPack.js'] },
  {
    out: 'ui/settings.js',
    members: [
      'js/settings-plus.js', 'js/modules-extra.js', 'js/settings-extra.js',
      'js/modules-more.js', 'js/modules-gap.js', 'js/augment.js'
    ]
  },
  { out: 'ui/main.js', members: ['js/main.js', 'js/commands.js'] },
  {
    out: 'ext/ui-bridge.js',
    members: ['extension/page.js', 'extension/panel-bridge.js', 'extension/action-bridge.js']
  }
];

/* ---------------------------------------------------------------- 工具 */
function read(p) {
  return fs.readFileSync(path.join(SRC, p), 'utf8');
}

function stripGlue(text) {
  return text
    .replace(/^;window\.__SXSEG='[^']+';\s*\n?/, '')
    .replace(/^;try\{window\.__SX_SEGS\.push\('[^']+'\)\}catch\(_\)\{\}\s*$/gm, '')
    .replace(/^\s+$/, '');
}

function backup(list) {
  fs.mkdirSync(BACK, { recursive: true });

  for (const p of list) {
    const to = path.join(BACK, p);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(path.join(SRC, p), to);
  }
}

/* ---------------------------------------------------------------- 执行 */
const allMembers = [];

for (const g of GROUPS) {
  for (const m of g.members) {
    if (SEGS.userscript.indexOf(m) < 0) {
      throw new Error('段不在 userscript 列表里: ' + m);
    }
    allMembers.push(m);
  }
}

backup(allMembers.concat(['extension/erosclient-deep.js']));

const merged = [];

for (const g of GROUPS) {
  /* 顺序校验：成员必须在 userscript 里严格递增且相邻 */
  const idx = g.members.map((m) => SEGS.userscript.indexOf(m));
  const sorted = idx.slice().sort((a, b) => a - b);

  if (idx.join(',') !== sorted.join(',')) {
    throw new Error('组内顺序与段表不一致: ' + g.out);
  }

  for (let i = 1; i < idx.length; i += 1) {
    if (idx[i] !== idx[i - 1] + 1) {
      throw new Error('组内成员不相邻: ' + g.out + ' @' + g.members[i]);
    }
  }

  const parts = [];

  for (const m of g.members) {
    parts.push('/* ===== ' + m + ' ===== */\n' + stripGlue(read(m)).trimEnd() + '\n');
  }

  const body = ";window.__SXSEG='" + g.out + "';\n\n"
    + '/* 本文件由以下单元合并而成（构建顺序即下列顺序，与 1.9.28 前的分段构建完全一致）：\n'
    + g.members.map((m) => ' *   - ' + m).join('\n')
    + '\n *\n * 合并只为减少文件数；各单元仍是独立 IIFE，互不共享变量作用域。\n */\n\n'
    + parts.join('\n')
    + "\n;try{window.__SX_SEGS.push('" + g.out + "')}catch(_){}\n";

  fs.mkdirSync(path.dirname(path.join(SRC, g.out)), { recursive: true });
  fs.writeFileSync(path.join(SRC, g.out), body, 'utf8');
  merged.push(g);
  console.log('MERGED', g.out, '<-', g.members.length, 'units');
}

/* ---------------------------------------------------------------- 段表更新 */
function rewriteList(list) {
  const out = [];

  for (const p of list) {
    const g = merged.find((row) => row.members.indexOf(p) >= 0);

    if (g) {
      if (out[out.length - 1] !== g.out) {
        out.push(g.out);
      }
    } else if (out[out.length - 1] !== p) {
      out.push(p);
    }
  }

  return out;
}

for (const key of ['userscript', 'ui', 'game']) {
  SEGS[key] = rewriteList(SEGS[key]);
}

/* game 列表里 plus/aura 合了，altkey 保持独立 —— 校验一下顺序仍合理 */
SEGS.note = '合并后段表；每个 ext/ mods/ ui/ 文件都由若干原单元拼成，见文件头注释。';

fs.writeFileSync(path.join(TOOLS, 'segments.json'), JSON.stringify(SEGS, null, 2) + '\n');

console.log('\nuserscript', SEGS.userscript.length, 'ui', SEGS.ui.length, 'game', SEGS.game.length);
console.log('backup ->', BACK);
