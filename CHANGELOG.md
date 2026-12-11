# Changelog

版本号唯一来源：`erosclient-unified/tools/segments.json` 的 `version`。
本文件记录对外可感知的变更；构建/验证基线见 [`README.md`](README.md)。

---

## 1.0.0

统一源码重构后的首个基线版本。旧版本目录（1.9.25–1.9.28）保留作逆向参考，
产物从 1.0.0 起按 `segments.json` 统一生成。

> **全量更名 Solstice → ErosClient**：本项目自 1.0.0 起正式更名为 **ErosClient**。
> 对外品牌、产物前缀（`ErosClient-v1.0.0-*`）、目录（`erosclient-unified` / `erosclient-docs`）、
> 以及 123 个内部全局标识符（`__solstice*` → `__erosclient*`）与 80 个缩写标识符
> （`__solXxx` → `__erosXxx`）、消息 channel、DOM id、localStorage 键全部同步更名。
> GitHub 仓库地址保持 `NinefCJ/ErosClient-PotatoEpic` 不变。
> 上游出处（如 `LoHJG/solstice-goldenhour`）与悼念段落按历史事实保留原名。

### 新增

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

### 修复

- `hookNet`/`hookLink` 把 `__sxACE` 标记打在 `send` 上却检查宿主对象，导致重复包装；改为检查 `send.__sxACE`。
- `idTarget()` 单目标分支死代码、双击复位误伤热区、无心跳、透明态幽灵热区。
- 构建脚本旧双顶层目录误删：改为「manifest 目录为根，其他目录只补缺」，`build-manifest.json` 记录 `merged`。

### 验证

`verify FAILURES 0` · `smoke SMOKE FAILURES 0` · `audit dupNames=0 dupIds=0`。
userscript 段 28 → 31。未做真机联网实测。

---

## 1.9.28

- 合并前的最后一套版本目录；源码已并入统一段表，仅作逆向参考保留。
- 服务端权威面与枪战改造成果迁入 `erosclient-docs/`。

## 1.9.25 – 1.9.27

- 分段源码合并期：userscript 与四端扩展从多套目录收敛到单一 `src/` + `segments.json`。
- 建立 build / verify / smoke / audit 工具链与「一块 canvas 一个 clearRect 持有者」等硬约束。
