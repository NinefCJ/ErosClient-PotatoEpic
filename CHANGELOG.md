# Changelog

版本号唯一来源：`erosclient-unified/tools/segments.json` 的 `version`。
本文件记录对外可感知的变更；构建/验证基线见 [`README.md`](README.md)。

---

## 1.0.0

统一源码重构后的首个基线版本。旧版本目录（1.9.25–1.9.28）保留作逆向参考，
产物从 1.0.0 起按 `segments.json` 统一生成。

### 最近更新（本次交付）

- **8 套 ClickGui 皮肤派发修复**：strict IIFE + `try{}` 块级函数声明不会自动导出，导致
  Fatality/Vesper/Samsara/Moon/Krs/Astolfo/Rise 全部回落 Modern。改为显式导出
  `window.draw*ClickGui` / `_solF` / `_solLong` / `visScaleOf` 并修正 `riseStyleEnabled()` 枚举索引，
  8 套主题各自渲染。`smoke-skins` 全绿。
- **27 个空壳模块补齐**（`src/mods/impl-fill.js`）：AutoTotem / AutoGapple / AutoPearl /
  CritAura / NoAttackCooldown / AutoSword / BreakBoost / SafeWalk / FastFall / AutoJump /
  SprintJump / AntiVoid / AutoEat / AutoRespawn / NoHunger / ArmorSwap / AutoTool / FastPlace /
  AutoFish / AutoLight / PortalTracker / InfoHud / CrosshairInfo / MobAlert / RaidAlert /
  DragonStatus / SpawnerESP 从"只有设置无执行体"落地为真实逻辑：游戏侧注册 step、UI 侧 pack
  `apply/render`。`getContext()` 补 `bridge` 字段修复 31 处静默 `TypeError`，
  `buildModules()` 允许带钩子的后声明定义。诊断 `__erosclientImplFill.report()`，`verify-impl-fill` 23 PASS。
- **219 模块中文名清单**：新增 `1.0.0-219模块中文名清单.md/.csv`（214 项已映射中文名、6 大分类、
  实现状态审计），由 `gen-module-catalog.js` 从真实配置快照生成。
- **真实页面 ClickGui 命中/滚轮修复**：线上防作弊 guard 会把非 `gl/ui` 的 canvas 统一改名成
  `id="ui"`，旧外壳 CSS 只认 `canvas#hud` 因而失配；HUD 画布掉回文档流后被 300×150 孤儿画布
  顶到 `y=154`，点击和滚轮整体偏移。改用 `.erosclient-hud` class 作为稳定锚点，隐藏
  `canvas[data-pot="1"]:not(.erosclient-hud)`，并把 HUD 固定回 `[0,0]`。桌面滚轮旧逻辑只认
  Modern 的 `S.cats`，非 Modern 主题（Samsara/Astolfo/Moon/Krs/Rise/Vesper/Fatality）事件被
  `uiPointerHit()` 丢弃；现在 `Style>0` 统一走 `__scrollDispatch`，与触摸滚动共用分发路径。
  Edge 真实页面验证：`elementFromPoint` 命中 `canvas.erosclient-hud`，Samsara 右键展开设置、
  滚轮滚动列表；新增产物级回归断言防止再次回归。
- 模块段表 userscript 36 → 40，本版构建全绿（verify / smoke / impl-fill FAIL 0）。

> **全量更名 Solstice → ErosClient**：本项目自 1.0.0 起正式更名为 **ErosClient**。
> 对外品牌、产物前缀（`ErosClient-v1.0.0-*`）、目录（`erosclient-unified` / `erosclient-docs`）、
> 以及 123 个内部全局标识符（`__solstice*` → `__erosclient*`）与 80 个缩写标识符
> （`__solXxx` → `__erosXxx`）、消息 channel、DOM id、localStorage 键全部同步更名。
> GitHub 仓库地址保持 `NinefCJ/ErosClient-PotatoEpic` 不变。
> 上游出处（如 `LoHJG/rise-potatoepic`）按历史事实保留原名。

### 新增

- **移动端友好重做**（`1.0.0-移动端友好重做.md`）：
  - `-Mobile.user.js` 不再是全量拷贝——新增 `src/_mobile-bootstrap.js` 引导层，仅 Mobile 变体注入：强制 `viewport-fit=cover` 的 device-width viewport、仅在有触摸能力时给平台判定强信号、给客户端宿主注入触摸手势优化（禁双击缩放/长按选中/点击高亮），桌面脚本不含此层。
  - 移动端检测改为多重信号（显式覆盖窗口注入 / URL `?erosmobile=1|0` / localStorage / UA 扩展 / 触摸能力 + 粗指针 / 窄屏启发式），覆盖 iPadOS 桌面 UA、Via、微信内嵌、老 WebView；新增诊断出口 `__erosclientDetectMobile()`。
  - 修复线上外壳域名 bug：`IS_GAME` 现在同时接受 `bilibili.com` 与 `bilibilitoy.com`（www 可选）、路径带不带尾斜杠均可——此前从 `www.bilibili.com/toy/potatoepic` 进入时整条 UI 链不启动。
  - 悬浮球透明度改 `MutationObserver` 事件驱动（零降级，响应更快且省电，老 WebView 保留轮询回退）。
- **移动端触摸友好化（第二轮）**（`1.0.0-移动端触摸友好化.md`）：
  - 修复 Via 等 WebView 合成触摸下 `click` 不派发导致顶部分类页签、悬浮球长按快捷菜单"看得见点不动"——两处补 `click + touchend` 双通道 + 240ms 去抖（复用侧边搜索按钮成熟模式）。真机复现页签 `__cat=-1→2`、快捷菜单 `toggle=0→1`。
  - 修复隐藏 bug：`styleTab()` 未返回 cssText，导致 `styleTab(b)+';'+IDLE` 变成 `"undefined;..."`、页签几何样式（height/min-width/padding/font）从未生效；`paint()` 又用 `cssText` 整体覆盖抹掉样式。改为 `styleTab` 返回 cssText、`paint` 用 `setProperty` 逐项改状态色。
  - 触摸目标放大：页签 34→40px（min-width 44px）、页签条 46→52px、卡片让位 48→54px、快捷菜单按钮 34→40px；快捷菜单加 `max-height` + 内部滚动，横屏小窗不再溢出。
  - 验证 `verify-mobile-friendly.js` 扩至 59 PASS，Edge 安卓 UA 实测 13/13 PASS。
- **Rise-PotatoEpic 全量移植**（`LoHJG/rise-potatoepic` v2.0.0）：ClickGui 新增第 8 套皮肤
  `Rise`，**逐值对照上游 `app.js`/`interface.js` 复刻**：416×338 面板 + 100px 同心圆侧栏、
  10 分类、38px 模块行 + 5×5 方块控件、39 主题卡片 + 10 色筛选、7 语言页、脚本页、
  EXPO/flash 转场、标题栏拖动；39 主题 + 4 模式（Modern/Wurst/Classic/Creida）+ 中文分类与模块名；
  Rise 独有模块 `CookieLogin` / `TEST` / `Rise TargetHUD` / `2D ESP` / `BPS Counter` /
  `UnLock` / `ToggleSounds` 落地，`KillAura` 作为 alias 指向已有 `Aura`；
  `Rise("help")` 命令别名与 `sol(...)` 等价。ImGui/wasm 引擎与 39 主题数据完整 vendor
  到 `erosclient-unified/vendor/rise/`，随 4 个扩展包分发。
  详见 `erosclient-docs/1.0.0-Rise移植.md`。
- **Rise Interface HUD + frost 毛玻璃 + NameTags 3D 投影**（补移植上游 `RiseDirect.js`/`interface.js`）：
  新增独立 `Rise Interface` 模块，逐值复刻 4 模式（Modern/Wurst/Classic/Creida）与 30 项设置，
  含主题色 ArrayList、`Eros` 水印、XYZ/Seed/时间/FPS/Ping、自定义客户端名，中文模块名；
  DOM `backdrop-filter` 毛玻璃层按 HUD 矩形动态定位、随 Shaders 开关；
  `erosclient-nametags` 通道把游戏帧 8 角点 3D 包围盒投影成屏幕名牌（血量/队友/增幅）。
  三块均默认关闭、零降级，不替换现有 HUD 模块；诊断 `__erosclientRiseHud.*`。
- **删除悼念段落**：README/CHANGELOG 中 Solstice-GoldenHour 悼念词已移除，仅保留上游事实引用。
- **手机悬浮球**：右下角蓝色圆形 'E' 按钮，点击开关 ClickGui、可拖动、面板打开时半透明；
  仅移动端创建，touch/mouse 双通道。`window.__erosclientFab` 可诊断/隐藏。
- **全中文显示**：新增 `CN_MODS`（180+）/ `CN_CATS`（6）显示层映射，`modName()` 统一出口覆盖
  ArrayList、Samsara/Moon/Krs/Astolfo 卡片与灵动岛；分类标题、手机页签同步中文。
  内部 id / 存储键 / 过滤搜索索引保持英文，**已有配置不丢**。Astolfo 原本绕过 `modName`
  直接渲染 `mod.name` 的漏网点一并修正。诊断 `__erosclientModCN()` / `__erosclientCatCN()`。
- **全屏 UI 修复**：游戏进入全屏后只合成 fullscreenElement 子树，挂在 body 的画布随之消失。
  现监听 fullscreenchange（含 webkit/moz/ms）+ 包装 requestFullscreen + 400ms 兜底，
  把 5 个宿主节点 reparent 进全屏元素、退出归位。Via 等移动注入场景适用。
  诊断 `window.__erosclientFullscreenHost`。**仅移动端启用**，桌面端不改写全局原型。
- **移动端桌面隔离**：悬浮球 / 顶部页签条 / 全屏重挂载三个模块全部移动端门控，
  桌面浏览器上零 DOM、零全局事件、零原型 hook、零常驻轮询；诊断桩带 `mobile:false`。
- **悬浮球增强**：拖动位置写入 `localStorage['erosclient.fab.pos']` 并在旋转后夹取回视口；
  短按切面板、拖动不误触、长按（≥480ms）弹出含「面板 + 6 分类」的快捷菜单，
  选分类走 `setOpen(true)` 唯一入口同步可见性。菜单同样仅移动端创建。

### 变更

- **水印文字 → Eros**：主水印与 Vesper 副标题的 `erosclient` 改为 `Eros`，Fatality 头部 logo 同步；
  `Style` 枚举值 `ErosClient` 保留（样式联动按该字符串索引，改值会破坏切换）。
- **页签条零空转**：面板可见性由 400ms 轮询改为 `MutationObserver` 监听 `data-erosclient-open`，
  即时响应且无轮询开销；无 MutationObserver 的极老 WebView 自动退回原轮询，功能不减。

- **GodMode → Creative Mode**：直接调用游戏原生 `Game.prototype.setMode('creative')`，
  不掉血/不耗物品/5 格距离；对 POTATO 枪战页每帧把创造打回生存的行为自动重断言。
  配套 `Creative NoClip`。
- **Aura → Silent Aim**：不转向、不播挥臂，按目标 id 直发结算（`attack{id}` / P2P `hit{id}`）。
  配套 `Silent Swing` / `Silent Range`。原理见 `erosclient-docs/1.0.0-反作弊对抗与静默Aura.md`。
- **ACEvasion**：针对线上构建 v88798 的 `anticheat.js` 专项对抗。
  新版 `scan` 走闭包变量而非 `AntiCheat.scan`，置空属性无效——改为拦截
  DataChannel/WS 双上报口 + 按五判据清检测面 + `Telemetry.on()=false` + 中和 `peer.ac` 记账。
- **ModBridge**：桥接官方 `self.PotatoMod.code()`，注册 `/sx /sxmods /sxapi /sxworld`
  命令族，暴露 `window.__erosclientModApi`（world/entities/命令/按键）与 `window.__erosclientBridge`。
  官方入口不制造 `AntiCheat.scan` 检测面。
- **OpsgDiag**：诊断 v88798 新增的 `opsg` 请求签名通道（`pv/pt/ps`），记录 `sign()` 调用，
  可选无签名兼容分支（自建服/联调）。
- **ServerScope**：服务端权威面观测——上行字段审计、下行天梯局预编码改写、
  WS 实例 Proxy 构造陷阱、host/guest P2P 帧代理。
- **灵动岛**：轮廓 clip 根治越界、临界阻尼弹簧动画、FPS Sparkline、Quick Actions、
  透明态热区回收；油猴版桥接改为当前窗自发自收 + 心跳重发。
- **ClickGui 交互基线推广**：把右键展开/收起模块设置从 Astolfo/Fatality/Vesper
  推广到 Samsara/Moon/Krs（桌面右键 = 移动端长按，右键枚举设置反向切一档）。
  四套移植 UI 字号同步放大 ~1.32×、移除「全局 K + 自带 fit」双重缩小，
  修复 Moon 标题与首行重叠；浏览器实测右键展开 4/4 通过。
  详见 `erosclient-docs/1.0.0-ClickGui交互与尺寸修复.md`。
- **Astolfo 模块列表接入**：修正 `BY_CAT[col.cat]`（字符串键）为数字索引 `col.ci`；
  真实 `BY_CAT` 是 `CATS.map(...)` 数组，旧写法取空且 `astSyncCols` 每帧覆盖 `mods`，
  导致只剩分类标题、模块全空。浏览器实测每列模块数 3/2/1/2/1。
- **Vesper 按钮分离**：设置箭头 chevron 从模块开关上方移到开关左侧，点击热区同步分离
  （开关 `gmx>=swX` 切模块，箭头热区开设置），新增 `verify-vesper-geom.js` 几何回归断言。

### 性能（零降级）

- **撤销所有"用功能换性能"的改动**：自动关阴影、摘除背景模糊、降到 60% 分辨率、
  空闲 12fps、轮询放宽到 1.5s、启动扫描缩到 45 帧、空闲帧改 setTimeout —— 全部回退。
  画质、刷新率、轮询、扫描恢复出厂/用户设置，功能一点不少。
- 保留语义不变的优化：`setFont` 字体串去重（canvas 重建/ctx 替换时失效）、
  `S.clicked`/`__tclk` 原地清零、`MODS.forEach` 改索引循环；原有渐变/文本宽度缓存保留。
- 新增**只读性能探针**：`__erosclientPerf()` 报硬件画像与实际画质/DPR/帧率，
  `degradation.active` 恒为 false；`LowEndBoost` 改为默认关闭的诊断模块，
  可选逐模块 `onRender` 耗时剖析（2 秒窗口，关闭时零开销），用数据定位真正瓶颈。
- 字体去重经浏览器逐像素校验：3,840,000 字节差异 0，画面完全一致；
  耗时 1.58ms vs 1.63ms 在噪声内，不计为提速。GUI 绘制本身仅 0.87ms/帧，
  远低于 16.7ms 预算，这也是撤销降档的依据。详见
  `erosclient-docs/1.0.0-低配电脑优化.md`。
- **Rise 三块新功能的零降级优化**：Interface HUD / frost / NameTags 只做计算层去重——
  设置快照 + 脏检查替代每帧 38 次 `settings.find`、frost 数值哈希替代 `JSON.stringify`、
  NameTags 配置签名去重替代每帧跨 iframe `postMessage`、本地文本宽度缓存、
  8 个向量复用消除每实体 16 次分配、`MODS` 双遍历合并。600 帧基线：`find 22808→0`、
  `stringify 1800→0`、`post 600→1`、`measure 11400→19`；`fillText=19200` / `fillRect=2400`
  前后完全相同，Edge 固定双时钟逐像素对比 `DIFF 0/558000`。新增 `verify-rise-lowend.js`
  （28 PASS）与 `bench-rise-lowend.js`，全套 10 个验证脚本全绿。

### 修复

- `hookNet`/`hookLink` 把 `__sxACE` 标记打在 `send` 上却检查宿主对象，导致重复包装；改为检查 `send.__sxACE`。
- `idTarget()` 单目标分支死代码、双击复位误伤热区、无心跳、透明态幽灵热区。
- 构建脚本旧双顶层目录误删：改为「manifest 目录为根，其他目录只补缺」，`build-manifest.json` 记录 `merged`。

### 验证

`verify FAILURES 0` · `smoke SMOKE FAILURES 0` · `smoke-skins 0` · `vesper-geom 0` ·
`audit dupNames=0 dupIds=0` · `verify-lowend LOWEND FAILURES 0（40/40，零降级反向断言）`。
userscript 段 31 → 36。未做真机联网实测。

---

## 1.9.28

- 合并前的最后一套版本目录；源码已并入统一段表，仅作逆向参考保留。
- 服务端权威面与枪战改造成果迁入 `erosclient-docs/`。

## 1.9.25 – 1.9.27

- 分段源码合并期：userscript 与四端扩展从多套目录收敛到单一 `src/` + `segments.json`。
- 建立 build / verify / smoke / audit 工具链与「一块 canvas 一个 clearRect 持有者」等硬约束。
