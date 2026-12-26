# ErosClient for PotatoEpic

> 仓库：[NinefCJ/ErosClient-PotatoEpic](https://github.com/NinefCJ/ErosClient-PotatoEpic)
> 当前版本：**1.0.6**（版本号唯一来源：`erosclient-unified/tools/segments.json`）

《土豆史诗》（POTATO EPIC · VOXEL SHOOTER，B 站小游戏）的浏览器客户端增强包。
一份源码产出两种形态：**油猴脚本**（桌面 / Via / Kiwi）与**浏览器扩展**（Chrome / Firefox / Mobile / MV2）。

> 重心在枪战系统：散布、冷却、后坐、穿透、爆破局信息。
> 早期按方块生存做的模块仍保留，面板标 **【方块模式】**，排位 / 爆破里不生效。

---

## 目录

- [功能](#功能)
- [安装](#安装)
- [构建](#构建)
- [目录结构](#目录结构)
- [诊断入口](#诊断入口)
- [设计约束](#设计约束)
- [文档](#文档)
- [免责声明](#免责声明)

---

## 功能

### 枪战核心

| 模块 | 作用 |
| --- | --- |
| `AimBot` | 目标锁定 + 平滑/瞬间、头/身/腿、提前量（Predict）、拟人化曲线 |
| `TriggerBot` | 准星覆盖即开火，带提前量与散布门控 |
| `Aura` | 多目标自动开火，优先级/目标数/隐身目标/提前量；**Silent Aim** 可不转向直接按目标 id 结算 |
| `ESP` | 方框、血条、距离、武器与开镜状态、穿墙判定着色 |
| `GunInfo` | 枪名、弹匣/备弹、伤害×弹丸、穿透、射速、实时散布角、后坐与已压角度 |
| `RecoilControl` | 每发反向补 pitch，抵消引擎后坐（gain 可调） |
| `SpreadGate` | 只在散布角 ≤ 目标角半径时出手，这一发必中 |
| `NoSpread` | 零散布，经 `window.__erosclientCheat()` 共享 state 接管三个入口 |
| `NoRecoil` | 兼容旧版的后坐力抑制通道 |
| `FastShot` / `InfAmmo` | 射击间隔压制 / 弹药与换弹旁路 |

### 战场信息

| 模块 | 作用 |
| --- | --- |
| `HitMarker` / `DamageNumbers` / `HitSound` | 命中十字、真实伤害飘字、命中/击杀音效 |
| `ShotTrace` / `PredictImpact` | 已打出子弹弹迹线 / 将要命中的落点预判 |
| `NadePreview` / `NadeTimer` | 投掷物抛物线与倒计时（烟 15s / 闪 2.5–3.8s） |
| `Penetration` | 这一枪能穿几个目标、衰减多少、第一面墙在哪 |
| `ScopeAlert` / `ViewCone` | 敌人开镜预警 / 朝向锥与「正在瞄你」高亮 |
| `KillFeed` / `TeamPanel` / `BombTimer` / `EconAssist` | 击杀流水、存活面板、包点计时、买枪提示 |
| `DeathCam` / `LowAmmoAlert` | 死亡回放式提示 / 弹匣见底预警 |

### 玩家与机动

`GodMode`（含 **Creative Mode** 直调游戏原生创造模式 + NoClip）、`CreativeInv`、`LevelInfo`、
`AutoDodge`、`Speed`、`Fly`、`NoClip`、`KillSound` 等。
ClickGUI 打开键为**右 Shift**（`RightShift`，避开游戏 Tab 比分表与潜行冲突）；开启 `GodMode` 后创背强绑定生效：电脑端按 `G` 打开/关闭创造背包，手机端点右下角「创背」悬浮按钮切换。`UnLock` 覆盖受限武器、枪皮与角色时装（帽子/宠物/前缀/披风/皮肤），`LoginSpoof` 同步伪造全量时装权威数据；如需使用自己的真实 B 站账号，将 `LoginSpoof → Mode` 设为 `Real Account`（读取浏览器已登录 Cookie 并走游戏原生握手，关闭全部本地伪造）。

### 账号、网络与对抗

| 模块 | 作用 |
| --- | --- |
| `AccountSuite` | Cookie 写入桥 + B 站账号三模式（Spoof / Register / Both） |
| `ACFortify` | 反反作弊 v2：flag/ic 帧拦截、检测面清扫、出手闸门、20 项自检徽标 |
| `ACEvasion` | 针对 v88798 新版 `anticheat.js` 的专项对抗：DataChannel/WS 双上报口、scan 五判据净化、`Telemetry` 通道中和 |
| `OpsgDiag` | 诊断新版 `opsg` 请求签名通道（`pv/pt/ps`），可选无签名兼容分支 |
| `ModBridge` | 官方 `self.PotatoMod` 扩展入口桥接：注册 `/sx` 命令族、暴露 world/entity 原生 API |
| `ServerScope` | 服务端权威面观测：上行字段审计、下行预编码改写、host/guest P2P 帧代理 |
| `AutoCheckin` | 每日签到（走官方接口） |

### 视觉与 UI

**ClickGui 八套风格**（`Style` 设置切换）：

| 索引 | 风格 | 说明 |
| --- | --- | --- |
| 0–2 | Modern / **Fatality（默认）** / Vesper | 原有三套；Fatality 对照 `BanCN-Re/FatalityClickGui` 完善：全局搜索、侧栏模块索引+平滑定位、标题栏拖动+位置记忆、toast、指数阻尼动画 |
| 3 | **Samsara** | 移植自 SamsaraUI Opai 界面：五列、Lavender/Light Pink 双色板、弹簧动画、灵动岛通知；**特别维护**，含移动端触摸（拖列/长按展开/双指缩放/双击复位）与 HUD（ArrayList 滑入 + TargetHUD） |
| 4 | Moon | 移植自 MoonUI：Material 3 / HCT 白底、6 组配色种子 |
| 5 | Krs | 移植自 KrsUI：NanoVG 浅色卡片、7 分类 |
| 6 | Astolfo | 移植自 `perzeroo/Astolfo-Like-Clickgui`：彩色分类列、左键拖列/右键展开、模块彩色高亮、布尔/模式/数值三种设置行 |
| 7 | **Rise** | 逐值复刻 `LoHJG/rise-potatoepic`：416×338 面板 + 100px 同心圆侧栏、10 分类、39 主题卡片 + 10 色筛选、7 语言页、脚本页、EXPO/flash 转场、5×5 方块控件 |

Samsara/Moon/Krs 支持 `Opai Color` / `Moon Color` 配色切换，手机端页签分类 + 长按展开设置。
移植规格与来源见 [`erosclient-docs/1.0.0-三套UI接入-Samsara默认.md`](erosclient-docs/1.0.0-三套UI接入-Samsara默认.md)
与 [`erosclient-docs/1.0.0-Astolfo接入与Fatality完善.md`](erosclient-docs/1.0.0-Astolfo接入与Fatality完善.md)。

**Rise Interface HUD**（独立模块，默认关闭，零降级）：4 模式（Modern/Wurst/Classic/Creida）+
30 项设置，复刻 `LoHJG/rise-potatoepic` 的 HUD 语言——主题色 ArrayList、`Eros` 水印、
XYZ/Seed/时间/FPS/Ping、DOM `backdrop-filter` 毛玻璃；配套 `Rise NameTags` 走
`erosclient-nametags` 通道做 3D 包围盒投影名牌（血量/队友/增幅）。中文模块名，
与现有 ArrayList/LevelInfo/Watermark 互不干扰。详见 [`1.0.0-Rise移植.md`](erosclient-docs/1.0.0-Rise移植.md)。

**Rise 续作新模块**（`mods/rise-extra.js`，全部默认关闭、零降级）：从上游最新版本移植 4 个模块——
`Target Info`（8 模式目标信息 HUD：BMS/Compact/Modern/Novoline/Godly/Creida Modern/Exhibition/Wurst）、
`Chat`（自定义聊天渲染，游戏帧 hook `UI.drawChat` + 父帧 canvas 绘制）、
`VL Tracker`（聊天里播报服务端完整性查询 VL）、
`Possessed AI`（附身同队 AI bot + 自身静默；navigator/RTC 伪造、`onmessage` 位置钉扎、`onFired` 镜像、
bomb/roster 同步）。通道统一为 `erosclient-chat` / `erosclient-vltracker` / `erosclient-possessed` /
`erosclient-targethud`，诊断出口 `window.__erosclientRiseExtra`。详见 [`1.0.0-Rise续作模块移植.md`](erosclient-docs/1.0.0-Rise续作模块移植.md)。

灵动岛（轮廓 clip、弹簧动画、FPS Sparkline、Quick Actions）、HUD、
水印、音乐播放器、Offscreen、RangeRing、HitRate 等。

### 方块模式（生存/创造才有意义）

`Nuker` `Scaffold` `OreScanner` `ItemInfo` `ChestStealer` `AutoSort` `AutoEquip` `AutoTrade` `MobAura` `DeathMarker`

---

## 安装

### 零基础一键安装（推荐，v1.0.3 引入，v1.0.6 随包更新）

1. 在 Release 只下载一个文件：`ErosClient-v1.0.6-Installer.zip`。
2. 解压后双击 **`一键安装.bat`**，等待完成即可。

安装器自动完成：下载/定位扩展包 → 解压并剥离顶层目录（保证 `manifest.json` 在扩展根目录）→
为 Chrome / Edge / Brave / Chromium 创建独立 `user-data-dir` 与带 `--load-extension` 的桌面快捷方式并拉起游戏页；
Firefox 写入独立 profile 解除本地签名校验并打开 `about:debugging` 给出载入路径；
同时保存 userscript 作为 Tampermonkey 兜底。macOS / Linux 使用包内 `ErosClient-v1.0.6-Installer.sh`。

> 安装器使用**独立浏览器配置**，不改动原有浏览器的书签、密码与插件；
> 以后玩游戏须从桌面的 `ErosClient-*` 快捷方式启动，否则浏览器会按未签名开发者扩展规则禁用。
> 详见 [`1.0.6-自动安装器`](erosclient-docs/1.0.6-自动安装器.md)。

### 手动安装：油猴脚本

1. 安装 Tampermonkey / Violentmonkey（手机端用 Via 的自带脚本管理）。
2. 打开 `ErosClient-v1.0.6.user.js`（桌面）或 `ErosClient-v1.0.6-Mobile.user.js`（触屏）。
3. 进入 `https://www.bilibili.com/toy/potatoepic` 游戏页。

### 手动安装：浏览器扩展

1. 解压对应 zip（`chrome` / `firefox` / `mobile` / `mv2`）。
2. Chrome：`chrome://extensions` → 开发者模式 → 加载已解压的扩展程序。
3. Firefox：`about:debugging` → 临时载入附加组件。
4. 工具栏图标切换面板；快捷键 `Ctrl+Shift+Y`（工具栏图标被折叠时用这个）。

> 产物包 `ErosClient-v1.0.6-All-Plugins.zip` 含四端扩展 + 双脚本 + 文档。
> 各文件该拿哪个、为什么包里会出现旧版本目录，见 [`erosclient-docs/交付总览.md`](erosclient-docs/交付总览.md)。

---

## 构建

```bash
# 依赖：Node 18+（零第三方 npm 依赖）；Python 3（打包辅助 zip-dir.py，由 CLI 自动调用）
# 一键入口：Windows 双击 build-all.bat（或 erosclient-unified/build.bat 兼容入口）
#           Git Bash / macOS / Linux 执行 ./build-all.sh
# 等价统一 CLI（一个脚本构建/验证/打包所有版本）：
node unified-tools/build.js all                     # build → pack → smoke → verify → dist → doctor
node unified-tools/build.js all --version 1.0.6     # 指定版本跑完整流水线
node unified-tools/build.js build                   # 仅构建当前版本（erosclient-1.0.6/）
node unified-tools/build.js pack                    # 打 All-Plugins 包并生成安装器
node unified-tools/build.js dist                    # 把当前版本 11 个发布资产同步进源码仓库 dist/
node unified-tools/build.js verify                  # 全套验证（46 脚本）
node unified-tools/build.js doctor                  # 版本一致性/硬编码/产物与 dist 副本自检
node unified-tools/build.js list                    # 列出本地版本产物
# 也可单独调用（均从 lib/config.js 派生版本，无硬编码）：
node unified-tools/build-unified.js     # 产出 erosclient-1.0.6/
node unified-tools/verify-unified.js    # 全产物断言
node unified-tools/smoke-unified.js     # 运行时冒烟
node unified-tools/smoke-skins.js       # 四套移植 ClickGui 绘制冒烟（mock ctx 真实跑一帧）
node unified-tools/verify-clickgui-state.js # 全主题画布状态 + 触摸点击同帧回归
node unified-tools/verify-p2p-exploit.js # P2P 信任模型漏洞利用模块（vm 沙箱行为断言）
node unified-tools/verify-net-sniffer.js # WebSocket 发包/收包嗅探模块（只读，vm 沙箱行为断言）
node unified-tools/verify-account-suite.js # 小号机/LoginSpoof 面板与双模式回归（vm 沙箱 + DOM mock）
node unified-tools/verify-loginspoof-fix.js # 游戏帧权威存储/9项配置下发/三模式（43 PASS）
node unified-tools/verify-loginspoof-hardening.js # 401 回填/服务端覆盖保真/gate 与 unlocks 响应伪造/重载（31 PASS）
node unified-tools/verify-loginspoof-cloak.js # 内存覆盖链：/me /update /gift 同步响应伪造，真登录入口放行（33 PASS）
node unified-tools/verify-al-gradient.js # ArrayList 字内渐变流动：逐字上色/兜底/产物级（27 PASS）
node unified-tools/verify-perf-pro.js # 性能探针增强：p95/峰值/占比/趋势/压力/瓶颈/advice/HUD 四角落（61 PASS）
node unified-tools/verify-client-cat.js # Client 分类：7 类/12 模块归位/中文名图标/皮肤兼容/产物（42 PASS）
node unified-tools/verify-lowend.js # 零降级红线：不关功能/不改画质/不改轮询
node unified-tools/verify-visual-extra.js # 9个空壳视觉模块真实绘制接线（58 PASS）
node unified-tools/verify-ui-robustness.js # UI 健壮性：字号/NaN 自愈/右键兜底/坐标守卫（43 PASS）
node unified-tools/verify-net-dump-analyzer.js # 抓包结果分析器判定回归（23 PASS）
node unified-tools/verify-bridge-runtime.js # 后台桥接产物语法 + handler 运行时（37 PASS）
node unified-tools/verify-build-cli.js # 统一工具链：单一版本源/CLI/无硬编码/env 覆盖（25 PASS）
node unified-tools/audit-dups.js        # 重名/同 id 审计
node unified-tools/pack-all-plugins.js  # 打根目录 All-Plugins 包
node unified-tools/gen-installer.js     # 生成一键安装器 zip / ps1 / sh / bat
node unified-tools/stage-dist.js        # 同步当前版本发布资产到 dist/ 并生成 SHA256SUMS.txt
```

**源码仓库内发布副本**：每次一键构建都会自动把当前版本的 11 个发布资产
（双 userscript + 四端扩展包 + All.zip + 四项安装器）同步到 `dist/`，
并生成 `dist/SHA256SUMS.txt`。该目录纳入版本控制，与 GitHub Release 资产逐字节一致；
升版本时由 `stage-dist.js` 精确替换旧副本，`doctor` 对 `dist/` 做 SHA256 一致性自检。

Windows 直接双击根目录 `build-all.bat`；`erosclient-unified/build.bat` 作为兼容入口委托同一条一键流水线。

**构建需要「扩展骨架」**：`manifest.json` 与字体/纹理等二进制资源体积太大，不进仓库。
把任意一版解包后的扩展目录指给构建脚本：

```bash
EROSCLIENT_BASE=/path/to/unpacked-extension node unified-tools/build-unified.js
```

不设置时默认读 `erosclient-<segments.json 里的 base>/`。

运行时证据采集工具：

```bash
# 游戏帧控制台导出：copy(window.__erosclientNetSniff.dump())
node unified-tools/analyze-net-dump.js capture.json --out report.md
# 浏览器内实测后台桥接：artifacts/browser/bridge-lab/index.html（需放进扩展目录后加载）
```

**当前基线**：一键流水线 `build → pack → smoke → verify → dist → doctor` 全绿，
46 个验证脚本 0 FAIL，doctor OK；`verify-rise-lowend.js` 的 CRLF 脆弱断言已修复并从 KNOWN-LEGACY 清单移除。
真机联网抓包与扩展后台实测的操作步骤见
[`1.0.1-真实环境验证指南`](erosclient-docs/1.0.1-真实环境验证指南.md)。

---

## 目录结构

```
.
├── README.md / CONTRIBUTING.md / CHANGELOG.md / .gitignore
├── src/                         统一分段源码（构建真相源）
│   ├── _preamble.js             userscript 头部（元数据 + 错误收集）
│   ├── _shell-mid.js / _shell-end.js   外壳：try 开 / try 收
│   ├── ext/                     游戏侧运行时（枪战、Aura、UI 桥）
│   ├── extension/               erosclient-game / deep / guard / real 等
│   ├── mods/                    面板侧模块声明
│   ├── modules/                 独立下发的模块文件（复制到扩展根目录）
│   └── ui/                      boot / 设置 / 主循环
├── dist/                        当前版本发布资产副本（随构建自动同步，含 SHA256SUMS.txt）
├── build-all.bat / build-all.sh 一键双击入口（委托统一 CLI）
├── erosclient-unified/build.bat 兼容入口（委托根目录 build-all.bat）
├── erosclient-unified/tools/
│   ├── segments.json            段顺序 + 版本号（唯一版本来源）
│   └── build-manifest.json      上次构建的段清单
├── unified-tools/               构建 / 验证 / 冒烟 / 审计 / 合并 / 打包 / 安装器生成
│   ├── lib/config.js            版本与产物路径的唯一派生配置
│   ├── build.js                 统一调度 CLI（all / dist / doctor / list ...）
│   ├── stage-dist.js            发布资产同步进仓库 dist/ 并生成 SHA256SUMS.txt
│   └── gen-installer.js         零基础自动安装器生成器
└── erosclient-docs/               版本说明、接口清单、逆向分析
```

改代码只改 `src/`，每个文件都是一段可独立阅读的 IIFE，头部注明它由哪些原单元拼成、拼接顺序。

---

## 诊断入口

在控制台可用（均为只读观测 / 手动触发）：

| 全局 | 用途 |
| --- | --- |
| `window.__erosclientACE.report()` / `.simulateScan()` | ACEvasion 状态与检测面模拟 |
| `window.__erosclientBridge.report()` / `.run(cmd)` | PotatoMod 桥接状态、官方 api、命令执行 |
| `window.__erosclientModApi` | PotatoMod 官方 api（world/entities/命令/按键） |
| `window.__erosclientOpsg.report()` / `.version()` | opsg 签名调用记录 |
| `window.__erosclientFX.stats()` / `window.__erosclientACF.report()` | 战斗统计 / 反作弊自检 |
| `window.__erosclientAst.report()` | Astolfo ClickGui 列状态与诊断 |
| `window.__erosStatusFresh()` / `window.__erosStatusCaps()` | 游戏状态心跳新鲜度与能力画像门控（Visual / Combat 绘制前提） |
| `window.__erosclientDiag()` | 游戏侧配置合并明细与运行时诊断快照 |

---

## 设计约束

1. **一块 canvas 只能有一个 `clearRect` 持有者**：`erosclient-deep.js` 的 `deepdraw` 是唯一开帧者，其它模块走 `window.__erosclientDeep.onDraw(fn)`。
2. **开枪入口是 `Game.mouseBtn[0]` / `mouseClicked0`**，不是 `g.attack()`（那是近战）。
3. **半自动枪只认扳机边沿**，按住不放只有第一发。
4. **`#hud` 可能被宿主页抹掉**，`core.js` 会自愈重建（手机端 + Via 实测）。
5. **出手频率统一走 `ACF.gate()`**，模块不要各写各的限速。
6. **新增全局名用 `__erosclient*` 前缀**：客户端反作弊会扫 `/^__sw/i`、`.sw-root`、自有 `creative`/`breakSpeed`。
7. **新模块默认关闭且按真实数据门控**：Combat / Visual 全部默认关闭；HUD 仅在 `window.__erosStatusFresh()` 为真且所需字段有真实值时绘制，禁止 0 / 占位假读数。
8. **帧桥目标源按同窗/iframe 分流**：`window.parent === window` 时用 `'*'` 自发自收，iframe 模式保留宿主 origin；写死主站 origin 会导致 userscript 直注静默断链。

---

## 文档

| 文档 | 内容 |
| --- | --- |
| [1.0.6-版本总览](erosclient-docs/1.0.6-版本总览.md) | v1.0.6 正式发版：LoginSpoof Real Account 真实账号模式与全链路可靠性增强 |
| [1.0.6-自动安装器](erosclient-docs/1.0.6-自动安装器.md) | 零基础一键安装流程、原理、参数与浏览器限制说明 |
| [1.0.5-版本总览](erosclient-docs/1.0.5-版本总览.md) | v1.0.5 正式发版：NextGen/HotBar/点号命令/OTA 基线比对、模块健康守护与段守卫 |
| [1.0.5-自动安装器](erosclient-docs/1.0.5-自动安装器.md) | 零基础一键安装流程、原理、参数与浏览器限制说明 |
| [1.0.3-版本总览](erosclient-docs/1.0.3-版本总览.md) | v1.0.3 正式发版：自动安装器、默认关闭与条件门控、帧桥修复与验证基线 |
| [1.0.3-自动安装器](erosclient-docs/1.0.3-自动安装器.md) | v1.0.3 零基础一键安装流程与说明（历史） |
| [1.0.2-版本总览](erosclient-docs/1.0.2-版本总览.md) | v1.0.2 正式发版：版本固化范围、汇集增量、机械性变更与验证基线 |
| [1.0.2-统一构建工具链](erosclient-docs/1.0.2-统一构建工具链.md) | 一个脚本构建所有版本：统一 CLI + 单一配置源、34 处硬编码消除、doctor 自检 |
| [交付总览](erosclient-docs/交付总览.md) | 产物索引、目录说明、各轮变更 |
| [1.0.0-说明](erosclient-docs/1.0.0-说明.md) | 全功能与设置项逐条说明 |
| [1.0.0-接口清单](erosclient-docs/1.0.0-接口清单.md) | 游戏接口速查 |
| [1.0.0-枪战改造](erosclient-docs/1.0.0-枪战改造.md) | 枪械系统逆向与改造 |
| [服务端权威面](erosclient-docs/服务端权威面.md) | 服务端裁决口径、字段审计、预编码旁路 |
| [游戏接口地图](erosclient-docs/游戏接口地图.md) | 全局对象与调用链地图 |
| [1.0.0-反作弊对抗与静默Aura](erosclient-docs/1.0.0-反作弊对抗与静默Aura.md) | v88798 anticheat 全向量、Silent Aim 原理 |
| [1.0.0-接口漏洞挖掘-v88798](erosclient-docs/1.0.0-接口漏洞挖掘-v88798.md) | 账号/房间/官方 Mod 入口挖掘报告 |
| [1.0.0-三套UI接入-Samsara默认](erosclient-docs/1.0.0-三套UI接入-Samsara默认.md) | Samsara / Moon / Krs 移植规格，Samsara 特别维护 |
| [1.0.0-Astolfo接入与Fatality完善](erosclient-docs/1.0.0-Astolfo接入与Fatality完善.md) | Astolfo 彩色列移植；Fatality 对照参考工程补齐搜索/索引/拖动/toast |
| [1.0.0-低配电脑优化](erosclient-docs/1.0.0-低配电脑优化.md) | 零降级优化：无损改动、只读性能探针、逐模块耗时剖析、Rise 三块热点清理与像素校验 |
| [1.0.0-手机端支持与全中文](erosclient-docs/1.0.0-手机端支持与全中文.md) | 悬浮球 'E'、全中文模块/分类、水印 Eros、全屏下 UI 消失修复 |
| [1.0.0-移动端增强与桌面隔离](erosclient-docs/1.0.0-移动端增强与桌面隔离.md) | 悬浮球位置记忆/长按快选、移动端 UI 桌面端零副作用、页签条零空转 |
| [1.0.0-Rise移植](erosclient-docs/1.0.0-Rise移植.md) | Rise-PotatoEpic 全量移植：39 主题/4 模式皮肤、独有模块、命令别名与引擎资源 |
| [1.0.0-Rise续作模块移植](erosclient-docs/1.0.0-Rise续作模块移植.md) | 从上游最新版本移植 Target Info / Chat / VL Tracker / Possessed AI 四模块 |
| [1.0.0-P2P协议漏洞挖掘](erosclient-docs/1.0.0-P2P协议漏洞挖掘.md) | REA 静态逆向：服务端权威面 vs P2P 信任模型，5 处缺口与 P2P Exploit 落地 |
| [1.0.0-服务端协议深入与发包嗅探](erosclient-docs/1.0.0-服务端协议深入与发包嗅探.md) | 服务端拓扑/opsg 签名/权威边界复核，转向 Net Sniffer 运行时发包截取 |
| [1.0.0-小号机与登录伪装修复](erosclient-docs/1.0.0-小号机与登录伪装修复.md) | 修复面板打不开死锁/两模式失效，后台补 bili-http 桥 + GM 跨域降级 |
| [1.0.1-UI健壮性修复](erosclient-docs/1.0.1-UI健壮性修复.md) | 字号塌陷/数值项 NaN 根治/右键失效兜底，NaN 无法自愈的根因分析 |
| [1.0.1-真实环境验证指南](erosclient-docs/1.0.1-真实环境验证指南.md) | 抓包分析器 / 后台桥接实验页操作手册，含收包 hook 与产物语法两处修复 |
| [1.0.1-LoginSpoof与视觉增强](erosclient-docs/1.0.1-LoginSpoof与视觉增强.md) | 两模式失效四根因与权威存储修复；9 个空壳视觉模块接真实绘制 |
| [1.0.1-LoginSpoof深度加固](erosclient-docs/1.0.1-LoginSpoof深度加固.md) | 401 清空/服务端覆盖/gate 空转三条覆盖链；响应伪造、护栏与重载 |
| [1.0.1-LoginSpoof内存覆盖链加固](erosclient-docs/1.0.1-LoginSpoof内存覆盖链加固.md) | took() 内存污染根因；/me /update /gift 网络层 Cloak、身份保真、真登录不受影响 |
| [1.0.1-Client分类独立列表](erosclient-docs/1.0.1-Client分类独立列表.md) | Client（客户端）列表：12 个 ClickGui/界面模块归位、中文名图标与皮肤兼容 |
| [1.0.1-性能探针增强](erosclient-docs/1.0.1-性能探针增强.md) | 剖析器 p95/峰值/占比/趋势/压力/瓶颈、HUD 四角落、advice 分级、零降级红线 |
| [1.0.1-ArrayList字内渐变流动](erosclient-docs/1.0.1-ArrayList字内渐变流动.md) | Gradient Text/Spread 逐字彩虹流动、零回归约束、Edge 真实渲染取证 |

---

## 免责声明

本项目仅用于**学习与研究**：浏览器游戏客户端逆向、脚本注入、渲染与网络行为分析。
请勿用于竞技作弊、商业用途或任何违反游戏服务条款的场景。使用风险自负。
