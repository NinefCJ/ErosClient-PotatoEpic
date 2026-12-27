# Changelog

版本号唯一来源：`erosclient-unified/tools/segments.json` 的 `version`。
本文件记录对外可感知的变更；构建/验证基线见 [`README.md`](README.md)。

---

## 1.0.6（正式发版）

版本号唯一来源 `erosclient-unified/tools/segments.json` 由 `1.0.5` 升为 `1.0.6`，
产物目录 `erosclient-1.0.6/`、文件名 `ErosClient-v1.0.6-*`，tag `v1.0.6` 与 Release 同步发布
（11 个资产，大小/SHA256 与本地构建一致）。**主特性：LoginSpoof 账号套件**。总览见 `erosclient-docs/1.0.6-版本总览.md`。

标记约定：`[+]` 新增功能 · `[-]` 删除的功能 · `[*]` 在原有基础上增强的功能。

### [+] 新增功能
- `LoginSpoof → Mode=3 Real Account`：读取浏览器已登录的真实 B 站 Cookie（扩展 `cookies` 权限 + 后台 `erosclient-cookie-get` 白名单），向游戏帧发 `real-login` 触发原生 `Account.loginBili()` 完成 `Toy.profile() → /api/account/bili` 握手，由服务端签发真 token 与权威 `Account.data`；`UnLock` 在该模式下自动停用并回滚。
- 真实账号诊断入口 `window.__erosclientAccount.realStatus()`；扩展后台 `COOKIE_BRIDGE` 补齐 `erosclient-cookie-get`。
- 创背 `CreativeInv` 与 `GodMode` 强绑定，电脑端按 `G` 打开/关闭，手机端 `#erosclient-creative-btn` 悬浮按钮呼出；创背与 UnLock 均拆为独立段补齐扩展版游戏侧注入。
- `UnLock` 依据角色时装系统逆向成果 Hook 判权链，全解锁 12 件基础时装、17 件披风与活动外观并广播合法联机 `look` 包。
- 源码仓库 `dist/` 存放当前版本 11 个发布资产与 `SHA256SUMS.txt`，随一键构建自动同步；Chrome MV3 manifest 补 `bilibilitoy.com` 游戏帧 MAIN world `__bundle-game.js` 注入。
- `verify-creativeinv.js`、`verify-keybinds.js`、`verify-fashion-modules.js`、`verify-real-account.js`、`verify-creative-fallback.js` 专项验证纳入一键流水线（55 / 27 / 28 / 24 / 23 PASS）。

### [-] 删除的功能
- 移除 `CreativeInv` 独立开启与「开一次自动关开关」语义：改由 `GodMode` 强绑定并通过 `G` 键 / 手机悬浮按钮切换。
- ClickGUI 开关由 `Tab`/`Insert` 改为右 Shift（归还游戏比分表）；创造背包按键由 `E` 改为 `G`（归还游戏右探头）。

### [*] 原有基础上增强的功能
- Real Account 可靠性：游戏侧 `applyConfig` 识别 `real:true` 后强制清零 `S.loginspoof` 并调用 `restoreLoginSpoof()`；切换时 `cleanRealResidue()` 一次性清理先前 Spoof / Register 的本地凭据与内存伪造位，不清除真实会话；未登录 B 站 30s 退避、握手成功回显并重推 config。
- 按键绑定：右 Shift 捕获阶段同时拦 `keydown`/`keyup` 防状态残留、模块键位精确区分左右 Shift；创背 `G` 键补 `keyup` 兜底、父页面板打开态自动关闭后下发 `open`、游戏帧 `window.game` 无条件兜底监听（修复 Windows Chrome 开启 GodMode 后按 G 无响应）。
- 修复默认 `Fatality` 主题 ClickGUI 滑不动：统一 `__scrollDispatch(delta, s)` 符号约定，补齐 Fatality/Rise/NextGen 拖动滚动与 NextGen 独立滚动出口。
- `.gitattributes` 将 `dist/**` 与 `ErosClient-v*.user.js` 标记为 `binary`，防止换行符转换破坏与 Release 的 SHA256 一致性。
- 创背 `CreativeInv` 结构性修复：离线游戏样本仅保留 `typeof CreativeScreen` 引用与 `CREATIVE_TABS` 注册残留、并无 `CreativeScreen` 类定义，且 `Game.prototype.setMode` 在枪战页把 `creative` 强制打回 `survival`、`UI.prototype.open` 会降级 `CreativeScreen`，导致此前依赖原生类的创背始终打不开；现新增继承游戏原生 `ContainerScreen` 的 `ErosCreativeScreen`：复用 `drawSlots / takeOutput / quickMove / key` 与 `slot.creative` 无限取物语义，45 个创造槽标记 `creative:true, output:true`，配合原生 `addPlayerSlots` 的 36 个玩家槽；支持分类标签、滚轮翻页、左键取满栈 / 右键取 1 / Shift+左键填满背包 / 数字键取到热键栏，缺 `ContainerScreen` 时回退 Canvas 自绘版，`diag()` 暴露 `nativeCreativeScreen / containerScreenReady / creativeKind / itemCount / lastOpenError`。
- Arraylist 与 Watermark 默认打开且大厅同样显示：`Watermark` 恢复 `defaultOn:true`，两者 `Only In Game` 默认关闭（门控 fallback=false），大厅与对局均常显，可在设置里重新打开 `Only In Game` 仅对局显示；默认开启核心模块 8 → 9 项；`verify-v105-hud-mobile.js` 同步更新断言（58 PASS）。
- 一键验证基线扩至 50 个脚本，全量 0 FAIL，`doctor` OK；运行时模块 216 项，0 无执行体、0 段加载异常。

---

## 1.0.5（正式发版）

版本号唯一来源 `erosclient-unified/tools/segments.json` 由 `1.0.4` 升为 `1.0.5`，
产物目录 `erosclient-1.0.5/`、文件名 `ErosClient-v1.0.5-*`，tag `v1.0.5` 与 Release 同步发布
（11 个资产，大小/SHA256 与本地构建一致）。总览见 `erosclient-docs/1.0.5-版本总览.md`。

标记约定：`[+]` 新增功能 · `[-]` 删除的功能 · `[*]` 在原有基础上增强的功能。

### [+] 新增功能
- ArrayList 逐行 CJK 字形补偿（`alLineFs`，中文/假名/韩文行 ×1.18）与跨 iOS/Android/Windows 的中文字体回退链。
- 父帧统一 `Only In Game` 门控 `window.__erosHudInGame` 与游戏心跳 `playing` 字段，大厅与心跳过期自动收起叠加层。
- 平板/iPad 判定 `EROSCLIENT_TABLET`、iOS 安全区探针与页签条安全区高度自适应。
- `verify-v105-hud-mobile.js`、`verify-creativeinv.js`、`verify-clickgui-scroll.js`、`verify-keybinds.js`、`verify-fashion-modules.js`、`verify-real-account.js` 专项验证纳入一键流水线（创背含双帧闭环与手机端按钮取证，滚动含 8 主题方向验证与 Fatality 拖动闭环，按键含右 Shift/G 键验证，时装含 UnLock/LoginSpoof 双模块全解锁闭环，真实账号含 Cookie 白名单、原生握手、一次性清理与诊断 24 PASS）。
- 源码仓库内新增 `dist/` 发布副本：当前版本 11 个发布资产与 `SHA256SUMS.txt` 纳入版本控制，与 GitHub Release 逐字节一致。
- 依据游戏角色时装系统逆向成果增强 `UnLock`：Hook `Cosmetics.owned/has`、`Capes.unlocked`、`Account.took`、`NetClient.sendLook`，全解锁 12 件基础时装、17 件披风与活动外观，并广播合法联机 `look` 包；UnLock 拆为独立段纳入 `userscript` / `ui` / `game`，补齐扩展版游戏侧判权。
- `LoginSpoof` 伪造 `Account.data.owned` / `skin` 全量角色时装数据源（含活动兜底与六字段默认外观），`Unlock All Cosmetics` 开关统一驱动。
- `LoginSpoof → Mode=3 Real Account`：读取浏览器已登录的真实 B 站 Cookie（扩展 `cookies` 权限 + `erosclient-cookie-get` 白名单），触发游戏原生 `Account.loginBili()` 完成 `Toy.profile() → /api/account/bili` 握手，关闭全部本地伪造位，`Account.data` 完全由服务端 `/api/account/me` 决定；`UnLock` 在该模式下自动停用并回滚，不覆盖服务端权威身份。
- 增强 `Real Account` 模式可靠性：游戏侧 `applyConfig` 识别 `real:true` 后强制清零 `S.loginspoof` 全部伪造位并调用 `restoreLoginSpoof()`，避免 `LoginSpoof` 面板开启时旧伪装继续覆写真实 `Account.data`；切换时一次性清理先前 Spoof/Register 的本地凭据（含邮箱小号 token）与内存伪造位；新增 `window.__erosclientAccount.realStatus()` 诊断、未登录 B 站 30s 退避、握手成功回显并重推 config。
- Fatality 按住内容区上下拖动滚动（`FT_STATE.listDrag`）；Rise / NextGen 桌面鼠标拖动滚动。
- 手机端创背打开按钮 `#erosclient-creative-btn`：绑定 `GodMode`，上帝模式开启且存在游戏帧时显示在 `E` 悬浮球上方，点击切换原生创造背包，跟随悬浮球拖动定位，click/touchend 共享 400ms 去抖。
- 电脑端按 `G` 键直接打开/关闭创造背包（父页与游戏帧捕获阶段双端接管，仅 GodMode 开启、ClickGUI 关闭、对局中且非输入态时生效）。

### [-] 删除的功能
- 移除 `erosclient.al.v5` 旧迁移标记，升级为 `v6` 并清理独立字号键残留的历史默认值 0.5 / 0.8 / 0.85。
- 移除 `CreativeInv` 独立开启与「开一次自动关开关」语义：现由 `GodMode` 强绑定并通过 `E` 键 / 手机悬浮按钮切换。

### [*] 原有基础上增强的功能
- ArrayList 屏幕目标字号 25→30px（下限 20→24px，上限 48→56px），中文行量宽/渐变绘制/行高/命中框同源使用逐行 `lineFs`。
- `Watermark` / `MusicPlayer` / `DynamicIsland` / `Notifications` / `ToggleSounds` 改为默认关闭；核心引擎模块与受大厅门控的 Arraylist 保持默认开启。
- 修复 iOS / iPadOS 触摸后合成鼠标导致的悬浮球双次切换（手机端展不开）：900ms 合成鼠标屏蔽、touchend 阻断默认合成、快捷菜单 click/touchend 共享 400ms 去抖。
- 平板适配：FAB 52→64px、页签 40→44px、卡片居中限宽 760px、行高 44px、DPR 上限 2x。
- 创背 `CreativeInv` 拆为独立段并纳入 `userscript` / 扩展 `ui` / 扩展 `game` 三段，补齐 Chrome/MV3、MV2、Firefox Mobile 扩展版此前完全缺失的创造背包功能；游戏帧改为自承载 `postMessage` 配置与一次性 `open` 命令，不再依赖 `window.ErosClientGame` 桥，父页帧路由改用 `ErosClientGames.isGameFrame`，`opened` 回执按真实父 origin 发送。
- 创背与 `GodMode` 强绑定：`GodMode` 为唯一总开关，`CreativeInv` 面板项作为镜像自动跟随；config 增加 `god` / `uiOpen` 门控，GodMode 关闭时自动收起已打开的创造背包并禁用 `E` 键与手机按钮；打开背包后不再收起开关，可反复切换。
- 修复电脑端 `E` 键无响应：userscript 同窗形态新增 `localGodOn()` 双来源判定（不再依赖并不存在的父页 config 通道）；游戏自带 `g.ui.input` 不再被误判为文本输入态；游戏帧补挂 `__erosclientCreativeInv` 入口与 `diag()` 诊断；帧判定统一走 `ErosClientGames.isGameFrameLocation`。
- `verify-creativeinv.js` 扩展至 55 PASS，覆盖 GodMode 强绑定、`G` 键开关、同窗 userscript 形态与游戏输入框焦点、Chrome `keyup` 兜底与游戏帧无条件兜底、手机按钮切换；`verify-extension-manifest.js` 新增 Chrome 游戏帧注入断言。
- 按键绑定调整以避开游戏冲突：ClickGUI 开关由 `Tab`/`Insert` 改为**右 Shift**（`RightShift`），捕获阶段同时拦截 `keydown`/`keyup` 防止游戏 `keys.ShiftRight` 状态残留，模块键位绑定精确区分左右 Shift；创造背包按键由 `E` 改为 `G`。新增 `verify-keybinds.js`（27 PASS）纳入一键流水线。
- 修复 Windows Chrome 开启 `GodMode` 后按 `G` 无响应：Chrome MV3 manifest 补齐 `bilibilitoy.com` 游戏帧的 MAIN world `__bundle-game.js` 注入与 `host_permissions`（此前游戏帧缺失游戏侧 bundle，G 键监听与 `GodMode` 判定均不存在）；创背 `G` 键补 `keyup` 兜底、父页面板打开态自动关闭后下发 `open` 命令，以及游戏帧 `window.game` 无条件兜底监听。
- 修复默认 `Fatality` 主题 ClickGUI 滑不动：统一 `__scrollDispatch(delta, s)` 符号约定（`delta > 0` 为向下浏览），按各主题 scroll 存储方向分派；滑条拖动 `FT_STATE.drag` 与标题栏拖窗口 `FT_STATE.winDrag` 优先，位移超过 3px 才作废点击。
- NextGen 滚动出口独立为 `window.__erosNextGenScrollBy`，不再覆写 `window.__erosRiseScrollBy`；`__dragBusy()` 纳入 `FT_STATE.winDrag` 与 `__erosRiseDragBusy()`，避免拖窗口/调值被抢滚动。
- 一键流水线扩为 `build → pack → smoke → verify → dist → doctor`：每次构建自动同步当前版本发布资产进 `dist/` 并精确清理过期副本，`doctor` 增加 `dist/` SHA256 一致性自检；支持 `node unified-tools/build.js dist` 单独执行。
- `UnLock` 的 `localUnlock()` 补齐 `Account.data.skin` 六字段默认键且不覆盖已选外观；`LoginSpoof` 的 `makeData` / `fakeAccountData` / `ensureAccountData` 注入与时装判权同源的 `owned` / `skin`，服务端响应覆盖后由 `Account.took` 自动重断言。
- 扩展后台 `COOKIE_BRIDGE` 在 `erosclient-cookie-set` 之外补齐 `erosclient-cookie-get`；`LoginSpoof` 模式枚举与面板文案扩展至 4 项。
- 一键验证基线扩至 49 个脚本，全量 0 FAIL，`doctor` OK；216 运行时模块 0 无执行体、0 段加载异常。

---

## 1.0.4（正式发版）

版本号唯一来源 `erosclient-unified/tools/segments.json` 由 `1.0.3` 升为 `1.0.4`，
产物目录 `erosclient-1.0.4/`、文件名 `ErosClient-v1.0.4-*`，tag `v1.0.4` 与 Release 同步发布
（11 个资产，大小/SHA256 与本地构建一致）。总览见 `erosclient-docs/1.0.4-版本总览.md`。

标记约定：`[+]` 新增功能 · `[-]` 删除的功能 · `[*]` 在原有基础上增强的功能。

### [+] 新增功能
- NextGen 7.0.0 ClickGui：`ClickGui → Style` 新增 `NextGen`，7 页玻璃侧栏 + 圆角卡片 + EXPO/QUINT 缓动 + 39 套 `RISE_THEMES` 复用，对齐 `LoHJG/rise-potatoepic r3.0.1` 视觉。
- `HotBar` 模块（默认关闭）：数字键 1-9 直选槽位、抑制原版血/护甲/饥饿/XP 精灵并重绘 Rise 风格快捷栏，关闭时可逆恢复。
- 游戏聊天点号快捷命令：`.help` / `.bind` / `.config` / `.transfer` 拦截执行并回显到聊天，不发包到服务器。
- 只读 OTA 签名基线比对器与版本漂移哨兵 `window.__erosOtaSign`：内嵌 `v128188` 官方 `integrity` 真值（52 个 `f` + 20 个 `i`）与构建锚点，提供 `compare()` / `detectDrift()` / `checkRemote()` / `status()`；零主动联网、不写回 `ic`、不套用上游 `overrides`。
- `verify-module-health.js` 模块可用性健康守护纳入一键流水线。

### [-] 删除的功能
- 删除 `ToggleSounds` 冗余二次注册与无人读取的 `riseToggleSound` / `riseToggleVol` 设置键，消除面板重复「Sound / Volume」行。
- 删除 `TriggerBot` 的死设置 `Full Charge(charge)`，保留游戏侧实际读取的 `fullCharge`。

### [*] 原有基础上增强的功能
- `Watermark` 增加 `Image` 构造器守卫、`UIDSpoof` 两处增加 `globalThis.crypto` 守卫，段加载异常 `SEG_FAILS` 2 → 0，扩展隔离世界兼容性增强。
- 一键验证基线扩至 43 个脚本（纳入 NextGen 渲染、r3.0.1 移植、OTA 基线与模块健康专项），全量 0 FAIL，`doctor` OK。
- 模块列表 215 项全量接线审计：0 无执行体、0 默认开启无执行体、0 设置项同名/同键冲突。
- NextGen 侧栏与全部外围文档、自动安装器产物同步至 `1.0.4`。

---

## 1.0.3（正式发版）

版本号唯一来源 `erosclient-unified/tools/segments.json` 由 `1.0.2` 升为 `1.0.3`，
产物目录 `erosclient-1.0.3/`、文件名 `ErosClient-v1.0.3-*`，tag `v1.0.3` 与 Release 同步发布
（11 个资产，大小/SHA256 与本地构建一致）。总览见 `erosclient-docs/1.0.3-版本总览.md`。

### 零基础自动安装器（本版主打）
- 新增 `unified-tools/gen-installer.js`，生成 `Installer.zip`（`一键安装.bat` + UTF-8 BOM `Installer.ps1` + `Installer.sh` + 中文使用说明）、`QuickInstall.bat` 等 4 个安装器产物，纳入一键流水线 `pack` / `verify` / `doctor`。
- 用户只需下载 1 个 zip、解压、双击 `一键安装.bat`：同目录/Release 取包 → 解压剥离顶层目录 → Chromium 独立 `user-data-dir` + `--load-extension` 桌面快捷方式并自动拉起游戏页；Firefox 独立 profile + `about:debugging` 两步载入指引；兜底保存 userscript。不改动用户原有浏览器配置。详见 `erosclient-docs/1.0.3-自动安装器.md`。

### Combat / Visual 默认关闭与条件显示
- 修复同窗直注帧桥写死主站 origin 导致 `ErosClientStatus` / `NameTags` / `LevelInfo` / 门控表长期为空的根因；同窗改 `'*'`，iframe 保留宿主校验。
- `applyConfig` 改为与现有 `S[id]` 合并，消除三通道配置互相抹除；状态总线新增 `fresh` / `caps` / `score` / `worldTime` 与 `__erosStatusFresh()` / `__erosStatusCaps()` 门控。
- Combat 46 / Visual 55 全部默认关闭；20 个状态 HUD kit、Rise TargetHUD、BPS Counter 仅在取得真实心跳与所需字段后绘制；移除 7 个 Minecraft 遗留假 HUD。`verify-condition-gates.js` 31 PASS。

### 面板参数真实生效
- `rise.js` 同步通道支持同窗自发自收，游戏侧接收 `rise-combat` / `rise-misc`；`stepESP` 实现 2D ESP 10 项参数并兼容双通道键名。
- Combat 25+ 项设置键对齐（NoSpread / CrouchShot / OneShot / RapidFire / FastReload / Hitscan / AntiBot / Criticals / BackTrack / ForwardTrack / GunTweaks / BulletPredict / TriggerBot）；OneShot 与 GunTweaks.Damage 合并唯一 `applyGunDamage()`，消除双备份污染；`patchGuns` 关闭态还原 cheat state 与 `attMul`。
- Visual：`HeadCircle.range`、`BlockHighlight.fill`、`GunInfo.Gate` 生效。`verify-feature-enhance.js` 50 PASS，`audit-config-coverage.js` 量化覆盖。

### 扩展 manifest 与外围设施
- 四端扩展 manifest 按目标运行时规范化（chrome MV3，firefox/mobile/mv2 严格 MV2）+ `page-injector.js` / `ext-bridge.js` MAIN world 注入桥，`verify-extension-manifest.js` 75 PASS。
- 统一一键入口 `build-all.bat` / `build-all.sh`，`erosclient-unified/build.bat` 委托同一流水线；将根目录过期 `zip-*-1926.py` 收拢为 `unified-tools/zip-dir.py`；`README.txt` / `README.md` / `CONTRIBUTING.md` 同步至 1.0.3；`doctor` 与 `verify-build-cli.js` 增加外围设施一致性自检。
- 验证基线：一键 `build → pack → smoke → verify → doctor` 全绿，35 个验证脚本 0 FAIL；`verify-rise-lowend.js` 的 CRLF 脆弱断言已修复并移出 KNOWN-LEGACY。

---

## 1.0.2（正式发版）

版本号唯一来源 `erosclient-unified/tools/segments.json` 由 `1.0.1` 升为 `1.0.2`。把此前多轮增量正式打包为一个对外版本：产物目录 `erosclient-1.0.2/`、文件名 `ErosClient-v1.0.2-*`，全部验证/工具脚本的产物路径与源码用户可见版本号同步。新建独立 tag `v1.0.2` 与 Release（不覆盖 v1.0.1）。通用 1.0.2 总览见 `erosclient-docs/1.0.2-版本总览.md`。

本版汇集 1.0.1 基线之后的全部对外增量：

### Client 独立分类（ClickGui 相关模块归位）
- `CATS` 6 类扩为 7 类，末尾追加 `Client`，既有索引 0..5 不变；12 个界面类模块由 Visual 迁入。
- 中文名/图标/Rise 客户端页/Astolfo 分类色表补齐；全皮肤兼容。详见 `1.0.1-Client分类独立列表.md`。

### 性能探针增强（Profiler Pro）
- 剖析器新增 p95/峰值/抖动/占比/瓶颈/压力/趋势/历史，修正窗口滞后缺陷；Profiler HUD 四角落可调；advice 分级；严守零降级红线。详见 `1.0.1-性能探针增强.md`。

### ArrayList 字内渐变流动
- Gradient Text/Spread 逐字彩虹流动，脏数据全兜底、零回归；Edge 真实渲染 distinct=8/8。详见 `1.0.1-ArrayList字内渐变流动.md`。

### LoginSpoof 内存覆盖链加固（Cloak）
- 网络层伪造 `/me` `/update` `/gift` 的 `took()` 同步响应，根治内存污染；真登录入口放行。详见 `1.0.1-LoginSpoof内存覆盖链加固.md`。

### 验证基线
- 全套 21 个验证脚本 FAIL 0；产物语法检查通过；Edge headless 真实 Canvas 渲染取证（Client 分类、Profiler HUD、ArrayList 渐变）均 PASS。

### 统一构建工具链（1.0.2 增量）
- 新增 `unified-tools/build.js` 统一 CLI（build/pack/verify/smoke/gen/all/list/doctor）+ `unified-tools/lib/config.js` 唯一配置源。
- 23 个脚本改为从 config 派生版本与路径，消除 34 处版本硬编码与 8 处盘符写死；升版本只需改 `segments.json`。
- `--version` 可构建任意版本并全链路传递；doctor 自检版本一致性/硬编码/产物完整性。
- 新增 `verify-build-cli.js`（25 PASS）；统一入口重建产物 sha256 与改造前一致（零回归）。
- 已知（1.0.2 时）：`verify-rise-lowend.js` 的源码行断言为历史失败，CLI 标为 KNOWN-LEGACY；已于 1.0.3 归一换行修复并移出清单。详见 `erosclient-docs/1.0.2-统一构建工具链.md`。

---

## 1.0.1

### Client 分类：ClickGui 相关模块独立列表（1.0.1 增量，最新）

- `CATS` 由 6 类扩为 7 类：末尾追加 `Client`（客户端），既有分类数字索引 0..5 不变。
- 12 个界面类模块由 Visual 迁入 Client：ClickGui / Interface / Arraylist / Watermark / HudEditor /
  Notifications / FxQuality / LowEndBoost / MusicPlayer / DynamicIsland / Keystrokes / HealthText。
  ESP / Tracers / 战斗移动玩家类模块保持原分类。
- 中文名（`Client:'客户端'`）、Modern/Fatality 图标、Rise 客户端页、Astolfo 分类色表全部补齐；
  Moon/Krs/Astolfo 按全局 CATS 动态循环自动支持，Samsara 沿用其固有 5 类布局。
- 同步 5 处验证/展示脚本的分类数组。新增 `verify-client-cat.js`（42 PASS）+
  `artifacts/browser/client-cat-lab.html`（Edge headless 真实渲染 cats=7/mods=12/PASS=true）。
  全套 21 个验证脚本 FAIL 0。文档：`erosclient-docs/1.0.1-Client分类独立列表.md`。

### 性能探针增强 / Profiler Pro（1.0.1 增量）

- 剖析器统计逻辑强化：逐模块新增 p95/峰值/抖动/占比、瓶颈标记、相对 16.7ms 预算的压力、
  多窗口趋势与历史；`top` 保持旧形状兼容。修正「一旦滚动就恒返回上一窗口」导致 HUD 滞后 2 秒的缺陷，
  改为当前窗口优先；样本数/history 有界，NaN 全兜底，新增 reset 出口。
- `LowEndBoost` 诊断出口增强：`__erosclientPerf()` 新增分级建议 advice（idle/ok/warn/critical，
  只提示不自动降档），新增一行式 `__erosclientPerfLine()`。
- 新增屏上 **Profiler HUD**：FPS / ms-per-frame / 压力条 / Top-N 模块耗时与占比微条 / 瓶颈橙色高亮 /
  四角落可调 / 超长名截断 / 压力告警配色；关闭剖析或 HUD 时零绘制。新增 4 项设置。
- 新增 `__erosclientPerfLine` 到 preamble 预占与 guard 白名单。
- 新增 `verify-perf-pro.js`（61 PASS）。零降级红线保持（无 FX=0 / 无关模糊 / 无 timer 粗化）。
  文档：`erosclient-docs/1.0.1-性能探针增强.md`。

### ArrayList 字内渐变流动（1.0.1 增量）

- 视觉与 UI 增强：ArrayList 新增 **Gradient Text**（默认开）与 **Gradient Spread**（默认 3）。
  每行文字改为逐字按 `themed(seed+i*spread)` 上色，配合主题内置时间偏移形成"彩虹沿文字流动"，
  与 Interface 7 套主题及 Rise 主题联动。
- 零回归：只上色不改字体/字号/量宽，命中 rect 仍用整串 `tw()`；关闭时完全回退单行
  `fillText`；字号 13px 下限未动；脏数据（NaN alpha/seed/spread/x/y、`themed` 结果含 NaN）
  内部兜底，绝不吐 NaN 颜色破坏整帧。
- 新增 `verify-al-gradient.js`（27 PASS）+ `artifacts/browser/al-gradient-lab.html`；
  Edge headless 真实渲染取证 `distinct=8/8`。全套 19 个验证脚本 FAIL 0。
  文档：`erosclient-docs/1.0.1-ArrayList字内渐变流动.md`。

### LoginSpoof 内存覆盖链加固（1.0.1 增量）

- **"伪装仍失效"的根因层修复**：`Account.took()` 先用服务端 account 覆盖内存 `Account.data`
  再 `save()`，`has()`/`loggedIn` 读的是内存，旧的 `Storage.setItem` 护栏挡不住内存污染。
  逆向定位三条自动 took() 覆盖链：`refresh()`→`/api/account/me`（打开账号页/BV 换号）、
  `settingsChanged()`→`/api/account/update`（改设置后 4s）、`ModsScreen`→`/api/account/gift/mods`。
- 新增 **Cloak Account Sync**（`cloak`，默认开）：网络层伪造上述三条同步响应，返回自带
  `super=true` 与 `unlocks.{follow,triple,anim}=true` 的账号；`spoofAccount()` 以真实 account
  为底并保真 `id/uid`，避免 `bvOnce()` 身份变化触发 reload 循环；`gift` 用 `fresh:false` 回填
  账号而不弹礼物动画。启动期先建存储快照再装护栏，堵住早期 401 空态无法回填的窗口。
- **严格不碰真登录**：`/api/account/bili` 与 `/api/account/code` 签发入口不伪造，Register 模式
  仍能拿真 token。新增 `report().cloak` 自检计数，面板"护栏状态"可见。
- 新增 `verify-loginspoof-cloak.js`（33 PASS），旧 hardening 31 PASS / fix 43 PASS 全回归。
  文档：`erosclient-docs/1.0.1-LoginSpoof内存覆盖链加固.md`。

本次发版把 1.0.0 基线之后的所有增量一次性发布：ClickGui 八套主题触摸点击同帧修复、
P2P 协议信任模型漏洞挖掘与 Exploit 模块、服务端协议深入 + 只读发包嗅探、
小号机 / LoginSpoof 面板与双模式全面修复。版本号唯一来源 `segments.json` 升为 1.0.1，
全部验证/工具脚本的产物路径同步到 `erosclient-1.0.1/`。全套回归 FAIL 0。

### UI 健壮性修复（1.0.1 增量）

- **数值设置项变 NaN —— 根治**：`clamp(NaN)` 因两个比较都为 false 会原样返回 NaN，
  `Math.round(v/step)*step` 在 step=0/缺失或坐标被污染时也产出 NaN，且一旦写入就永久无法自愈。
  core.js 新增 `clampN`（NaN 兜底）与 `snapSetting`（数值写入统一入口），把 Modern/Fatality/Vesper
  以及 Samsara/Moon/Krs/Astolfo/Rise 五套皮肤的全部数值写入点改为安全实现；显示层 `toFixed` 加
  NaN 兜底。`resize()` 给全局 `K`、frame 给 `e.p`/`inScale` 加有限性守卫，切断坐标污染链。
- **ArrayList 字号特别小**：`Scale` 拖到下限 0.2 时 `FS=25*0.2=5px`。给 FS 加 13px 硬下限，
  Scale 读值三重兜底（NaN/≤0/非有限回默认 0.85），绘制与量宽共用同一 FS 保证排版/命中不错位。
- **Astolfo 等主题右键打开设置失效**：浏览器实测皮肤层右键逻辑正常，根因在输入层——部分环境
  （Via / 跨域 iframe）右键只发 `contextmenu` 不发 `pointerdown`，`clicked[1]` 永不置位。
  `contextmenu` 处理器补上坐标同步 + `clicked[1]` 兜底。
- 新增 `verify-ui-robustness.js`（43 PASS），并用 Edge headless 实测四套皮肤右键与字号。
  全套 12 个验证脚本 FAIL 0。诊断脚本 `diag-ui-font.js` / `diag-nan.js` 留作根因复现资产。

### 真实环境验证工具链（1.0.1 增量）

- **Net Sniffer 收包恒 0 —— 修复**：构造 WebSocket 时 `onmessage` 尚未赋值，包裹无效；兜底扫描又因
  `sockets.has(ws)` 提前返回，导致服务端→客户端帧一条都抓不到。改用独立 `addEventListener('message')`，
  不受游戏覆盖 `onmessage` 影响。`verify-net-sniffer.js` 升至 46 PASS。
- **发布产物背景桥接整段语法错误 —— 修复**：`build-unified.js` 中 `COOKIE_BRIDGE` 模板字符串与
  `patchBackground` 普通字符串的正则少一层转义，`\/` 求值成 `/` 后 `//` 吞掉整行，
  `background-360*.js` 语法错误，`erosclient-bili-http` / `erosclient-cookie-set` 两个 handler
  在旧产物里从未注册。已修正转义层级。
- **验证盲区补齐**：`verify-unified.js` 增加四种变体全部 `background*.js` 的语法断言与正则形态断言；
  新增 `verify-bridge-runtime.js`（37 PASS），对模板求值后的真实产物在 vm 中注册 listener 并断言
  GET/POST/非法 URL/异常路径/Cookie 写入/通道隔离。
- **新增抓包分析器**：`analyze-net-dump.js` + `verify-net-dump-analyzer.js`（23 PASS），把游戏帧
  `window.__erosclientNetSniff.dump()` 转成结构化判定，核对 hello/host/join 的 `ic`、P2P 定向信令、
  客户端可控信任面与未知帧型。
- **新增浏览器实验页**：`artifacts/browser/bridge-lab/index.html`，在扩展页内实测两个后台 handler，
  已按真实返回契约（`text` 字段）判定。
- 完整操作步骤见 [`1.0.1-真实环境验证指南`](erosclient-docs/1.0.1-真实环境验证指南.md)。

### LoginSpoof 两模式修复 + 视觉功能增强（1.0.1 增量）

- **LoginSpoof 两个模式都没用 —— 四根因修复**：
  1) 游戏 Account 是模块内 `const`，`window.Account` / `window.eval` 都拿不到，改为以
  `localStorage['mcjs-account']` 为权威源写入；
  2) 只写 token 不写 data 导致 `loggedIn` 恒 false，改为构造含 super/unlocks 的完整 data；
  3) `wantPush` 原仅限 Both 模式，改为三模式统一下发；
  4) 9 个本地伪装设置项（loggedIn/super/unlocks/gate/net/restore/forge/inject）原无人消费，
  新增 config 帧在游戏帧兑现，含 Restore On Disable。
  新增 `verify-loginspoof-fix.js`（43 PASS）。
- **9 个空壳视觉模块接真实绘制**：Radar / HitLog / KeyStats / SessionInfo / DamageIndicator /
  Combo / Offscreen / RangeRing / HitRate 此前只有 settings、onRender 为 null。core.js 只读导出
  绘制原语 `__erosclientDraw`，settings.js 挂 9 个渲染器；游戏侧 status tick 增加
  shots/landed/kills/hitSeq/lastHit，父帧据此维护命中环形缓冲与连击状态。全部 NaN 兜底、
  异常隔离、零降级。新增 `verify-visual-extra.js`（58 PASS）。
- 修正 `verify-unified.js` 触摸点击断言：改用点击兑现之后的 RENDER_MODS 循环定位，
  避免皮肤文件的同名 `m.onRender` 造成误判。
  全套 16 个验证脚本 FAIL 0。详见 [`1.0.1-LoginSpoof与视觉增强`](erosclient-docs/1.0.1-LoginSpoof与视觉增强.md)。
- **LoginSpoof 深度加固**：继续逆向确认三条覆盖链 —— `api()` 401 清空 `token/data`、
  `took()` 用服务端 account 覆盖伪装字段、gate 伪造只写游戏不读的旁通道。新增 Storage
  写入护栏（401 回填 + 服务端字段保真注入）、fetch/XHR 双路径伪造 `/api/gate` 与
  `/api/account/unlocks`、游戏帧 `config-request` 与父帧回推、`Reload To Apply` 设置与
  「应用并重载游戏」面板按钮，解决 `Account.load()` 已执行导致的内存态不同步。
  修复解锁字段合并顺序（服务端显式 false 曾盖掉伪装值）。
  新增 `verify-loginspoof-hardening.js`（31 PASS）。全套 17 个验证脚本 FAIL 0。
  详见 [`1.0.1-LoginSpoof深度加固`](erosclient-docs/1.0.1-LoginSpoof深度加固.md)。

## 1.0.0

统一源码重构后的首个基线版本。旧版本目录（1.9.25–1.9.28）保留作逆向参考，
产物从 1.0.0 起按 `segments.json` 统一生成。

### 最近更新（本次交付）

- **小号机 / LoginSpoof 全面修复与增强**：定位并修复「面板打不开 + 两个模式都用不了」的
  多重根因——① 面板 DOM 只在 `onRender` 里惰性创建，而 `onRender` 只对开启的模块调用，
  模块默认关闭形成死锁；② `togglePanel` 初始 `display=''` 导致第一次按快捷键反而隐藏；
  ③ 无任何 `erosclient-account/open` 消息发送方，游戏 iframe 快捷键父帧也收不到。
  修复：启动即建面板（默认隐藏）、`onEnable`+`onRender` 双双兑现 `openPanel`（模块关闭也能开、
  开后自动复位）、显式 `panelOpen` 状态、公开 `openPanel/closePanel/toggle/isPanelOpen` 入口、
  接受 `erosclient-ui` 通用 open 通道。模式失效根因：Register 的 Background transport 依赖
  `erosclient-bili-http` 消息，而扩展后台只实现了 cookie 桥、从无该 handler；Direct 又被 CORS 拦，
  两条路都不通。修复：后台 `COOKIE_BRIDGE` 增补 `erosclient-bili-http` 转发（含 passport Referer/
  本地 8844 放行）+ 油猴 `GM.xmlHttpRequest` 三级降级；面板加模式说明、后端自检、令牌池状态按钮，
  小号机启动前自动探活并给可操作指引。新增 `verify-account-suite.js`（34 PASS），产物级新增
  `bili-http bridge` 断言，全套回归 FAIL 0。文档见 `erosclient-docs/1.0.0-小号机与登录伪装修复.md`。
- **Net Sniffer：WebSocket 发包/收包嗅探模块（默认关闭，只读）**：深入服务端后确认
  `/ws` 权威房间无漏洞、`/api/*` 有平台级 `opsg` 签名（`pv/pt/ps`，来自 B站 toy-host SDK）
  无法伪造；`xz2` 是纯探测备机；`hello.ic` 因 `Integrity` 全程未定义而恒为 null（完整性证明空设）。
  转向网络发包层，落地只读嗅探模块：hook WebSocket 构造与 send/onmessage，覆盖 `/ws` 与 `/p2p`
  信令，按帧类型做频次/字段画像/握手捕获/环形缓冲，`__erosclientNetSniff.dump()` 导出 JSON。
  新增 `verify-net-sniffer.js`（42 PASS），全套回归 FAIL 0。文档见
  `erosclient-docs/1.0.0-服务端协议深入与发包嗅探.md`。
- **P2P Exploit：信任模型漏洞利用模块（默认关闭）**：深挖 `p2p.js` / `anticheat.js` /
  `net.js`，区分两类房间信任模型——服务端房间（`xz.honghemc.cn:8443`）onMessage 单向权威
  下发 pos/health/inv/block，无客户端可乘之机；P2P 房间（LocalHost/LocalGuest，WebRTC
  DataChannel）是客户端上报 + 房主本地 AntiCheat，现有 ACEvasion/ACFortify 只覆盖 flag 拦截
  与检测面净化，进攻面空白。新模块 `src/mods/p2p-exploit.js` 收口 5 个缺口：`hit.dmg` 钳到 99、
  `state.flying` 上报、`pstate` 伪造 health/food/inv、`drop` 复制手持物、`b` 远程放块；另提供
  drop/place/chat/mark 主动发包 API。全部 `defaultOn:false`、`erosclient-p2pex` 通道、
  `__erosclientP2P` 白名单、双帧桥接、零降级。`verify-p2p-exploit.js`（39 PASS）用 vm 沙箱
  真实跑模块，覆盖改写/错误路径/产物；验证中发现并修复 `drop` 复制误用 `S.selCount` 的 NaN bug。
  细节见 `erosclient-docs/1.0.0-P2P协议漏洞挖掘.md`。
- **ClickGui 全主题触摸点击同帧修复**：`frame()` 旧顺序在 `m.onRender(dt)` 后才把
  `__tclk` 队列写入 `S.clicked`，于是 Modern/Fatality/Vesper/Samsara/Moon/Krs/Astolfo/Rise
  八套主题第一帧全部读到 `false`，触摸点击统一慢一帧，快速连点被排到相邻帧，表现成
  「点了没反应 / 要点两下」。改为渲染前 OR 兑现队列、帧末统一清零，鼠标点击不受影响；
  新增 `verify-clickgui-state.js`（30 PASS）与产物级断言，重建后全套验证 FAIL 0。
- **游戏 v93852 REA 静态证据**：用 `morluto/rea` 解析 iframe 入口与 17 个核心 JS，
  产出 81 findings / 293006 AST nodes；确认本地贴图捕获端点、`mods/xzguns/maps/*.webp`、
  `potato:*` / `mcjs-*` 状态键、`client.telemetry` / `client.announceMin` 与反馈 API。
  作为后续「截图回放 / 地图识别 / 房间状态 HUD / 遥测诊断」新功能的证据基线。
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
