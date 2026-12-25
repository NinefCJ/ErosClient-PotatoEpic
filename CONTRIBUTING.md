# Contributing

先读这一页再动代码。这个项目的构建是「段表驱动」的：**源文件顺序决定运行顺序**，改错顺序比改错代码更容易出问题。

---

## 1. 环境

| 工具 | 版本 | 用途 |
|---|---|---|
| Node.js | ≥ 18 | 构建 / 打包 / 安装器生成 / 验证 / 冒烟 / 审计（零第三方 npm 依赖） |
| Python | ≥ 3.8 | 仅打包辅助 `unified-tools/zip-dir.py`，由 Node CLI 自动调用 |

```bash
git clone https://github.com/NinefCJ/ErosClient-PotatoEpic.git
cd ErosClient-PotatoEpic
node unified-tools/build.js all         # 一键跑完 build → pack → smoke → verify → dist → doctor
```

Windows 可直接双击根目录 `build-all.bat`（Git Bash / macOS / Linux 用 `./build-all.sh`）；
`erosclient-unified/build.bat` 为兼容入口，委托同一条流水线。

### 扩展骨架

构建需要一份解包后的扩展目录（`manifest.json` + 字体/纹理等二进制资源），仓库不带这些：

```bash
EROSCLIENT_BASE=/path/to/unpacked-extension node unified-tools/build-unified.js
# Windows PowerShell:  $env:EROSCLIENT_BASE="D:\ext"; node unified-tools/build-unified.js
```

---

## 2. 构建链路

```
src/**_preamble.js  +  segments.userscript[*]  →  ErosClient-v<v>.user.js（桌面）
                                               →  ErosClient-v<v>-Mobile.user.js
segments.ui[*]                                 →  __bundle-ui.js（扩展 UI 世界）
segments.game[*]                               →  __bundle-game.js（游戏世界）
modules/ 下 STANDALONE 里的文件                →  直接复制进扩展根目录
```

- **版本号只有一个来源**：`erosclient-unified/tools/segments.json` 的 `version`；
  `unified-tools/lib/config.js` 负责把版本与产物路径派生给所有脚本。改版本只改这一处。
- `segments.json` 的三个列表 `userscript` / `ui` / `game` 就是拼接顺序。
  同一文件出现在多个列表是正常的（例如 `ext/plus-aura.js` 同时在 userscript 与 game）。

---

## 3. 加一个新模块

### 3.1 声明（面板侧）

在 `src/mods/gameplay.js`（枪战/移动/玩家）或 `src/mods/visual.js`（HUD）里追加：

```js
REG({
  name: 'MyModule',
  desc: '一句话说清它做什么、数据从哪来',
  cat: 'Combat',
  settings: [
    B('Enabled', 'enabled', '总开关', 1),
    N('Range', 'range', 32, 4, 128, 4, '作用距离（格）')
  ]
});
```

`REG` / `B` / `N` / `E` 的定义在文件顶部。**模块 id = `name` 小写去掉非字母数字**，
设置项的键 `k` 必须与运行时的 `flag('<id>', '<k>')` / `num('<id>', '<k>')` 逐字一致。

### 3.2 运行时（游戏侧）

需要读游戏对象时才写运行时，放进 `src/ext/combat.js`（枪战）或 `src/ext/erosclient-deep.js`（方块）：

```js
function stepMyModule(g) {
  if (!on('mymodule') || !inWorld(g)) return;
  // ... 只算数据，别在这里清画布
}

STEPS.push(['mymodule', stepMyModule]);   // 在文件末尾的 STEPS 数组里登记
```

### 3.3 要画东西

**不要新建 canvas**。挂到唯一开帧者上：

```js
window.__erosclientDeep.onDraw((ctx, g) => {
  // 这块 canvas 已经 clearRect 过了，直接画
});
```

### 3.4 默认关闭与真实数据门控（强制）

- 新增 **Combat / Visual** 模块一律 `defaultOn: false`；仅 Client 分类的界面基础模块可默认开启。
- HUD 绘制必须先过 `window.__erosStatusFresh()`（心跳未到或过期 >1200ms 直接 return），
  再检查本模块所需字段确实有游戏侧真实值；禁止输出 `0`、`—`、`solo` 等占位假读数。
- 设置项键 `k` 必须与运行时 `flag('<id>', '<k>')` / `num('<id>', '<k>')` 逐字一致，
  并跑 `node unified-tools/audit-config-coverage.js` 核对 UI 键与游戏侧消费键无失配。
- 帧桥发送按同窗 / iframe 分流：同窗用 `'*'`，iframe 保留宿主 origin，不要写死主站域名。

### 3.5 加完自检

- 在 `unified-tools/verify-unified.js` 的模块名列表里加一行断言；
- 跑 `node unified-tools/build.js all`（一键 build → pack → smoke → verify → dist → doctor）；
- 确认 `audit-dups.js` 没有重名、`doctor` 无硬编码残留。

---

## 4. 硬性约束

| 约束 | 原因 |
|---|---|
| 一块 canvas 只有一个 `clearRect` 持有者 | 多个 step 各自开帧会互相擦掉（1.9.28 前的真实事故） |
| 开枪走 `Game.mouseBtn[0]` / `mouseClicked0` | `g.attack()` 是近战，枪械局里是空挥 |
| 半自动枪必须给扳机留边沿 | 引擎只认 `trig` 的 false→true 变化 |
| 出手频率统一走 `window.__erosclientACF.gate(ch)` | 各模块各写限速 → 总频率顶穿服务端阈值 |
| 联机不要直接改 `p.inv.slots` | 会脱同步；走 `ContainerScreen.quickMove/set` + `changed()` |
| 新增全局名用 `__erosclient*` 前缀 | 客户端的反作弊会扫 `/^__sw/i`、`.sw-root`、自有 `creative`/`breakSpeed` |
| 不给 GC 制造垃圾：热路径不 `new` 数组/闭包 | 手机端 411×688、dpr 1.5 下会明显掉帧 |

---

## 5. 代码风格

- 2 空格缩进；`'use strict'`；每个文件是一个 IIFE。
- **注释写「为什么」不写「是什么」**。踩过的坑、被谁覆盖、为什么不能用某种写法 —— 这些必须留。
- 中文注释可以直接写，术语保留英文原名（`spreadNow`、`pen`、`ping`…）。
- 不引第三方库。现有代码零依赖，构建脚本只依赖 Node 内置模块。
- 不要提交 `node_modules`、构建产物、备份目录。

---

## 6. 提交规范

```
<type>(<scope>): <一句话>

type: feat | fix | refactor | docs | build | test | chore
scope: gun | combatfx | deep | ui | acf | build | docs
```

例：

```
feat(combatfx): 增加穿透预判，按 pen 与 0.7 衰减标注可命中序列
fix(ui): #hud 被宿主页抹掉后自愈重建，修手机端 FATAL@core.js
build: 构建脚本改为相对仓库根，支持 EROSCLIENT_BASE
```

一个 PR 只做一件事。重构与功能不要混在同一个提交里 —— 合并过一次源码之后尤其重要。

---

## 7. 提交前检查清单

- [ ] `node unified-tools/build.js all`（或 `build-all.bat` / `./build-all.sh`）全绿，doctor OK
- [ ] `audit-dups.js` → 无 DUPLICATE NAMES / IDS；`audit-config-coverage.js` 无新增失配键
- [ ] `name:` 全局重名 0（新模块尤其容易撞到历史模块名）
- [ ] 新模块在 `segments.json` 对应列表里登记；Combat / Visual 默认关闭且有真实数据门控
- [ ] 改动说明写进 `erosclient-docs/` 对应版本文档；大改动同步进 `CHANGELOG.md`
- [ ] 没有把产出的 `erosclient-<version>/`、`*.zip` 或 `artifacts/*.json` 加进 git

---

## 8. 不要做的事

- 不要 `rm -rf` / 通配删除任何目录；要清理就逐个文件删。
- 不要为了「看起来整洁」重排 `segments.json` 的顺序 —— 那是运行顺序。
- 不要改 `modules/` 下 STANDALONE 文件的**文件名**，扩展按路径加载它们。
- 不要把服务端签名密钥、账号 token、抓包里的个人数据提交进仓库。
- 不要提交针对具体玩家/房间的自动化脚本。

---

## 9. 报告问题

开 issue 请附：

1. 客户端版本与形态（userscript / 扩展、桌面 / 手机）；
2. 诊断条原文（出错时屏幕顶部那条 `ErosClient 诊断 · seg=…`）；
3. 复现步骤，以及当时手持武器与游戏模式（对枪 / 爆破 / 排位 …）；
4. `window.__erosclientFX.stats()` 与 `window.__erosclientACF.report()` 的输出（控制台）。
