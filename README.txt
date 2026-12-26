# ErosClient v1.0.6 — 统一源码与工具链

《土豆史诗》（PotatoEpic）浏览器客户端增强包。一份源码产出油猴脚本与
Chrome / Firefox / Mobile / MV2 四端扩展，并附零基础自动安装器。

## 零基础安装（普通用户只看这一段）
1. 在 Release 下载 ErosClient-v1.0.6-Installer.zip
2. 解压后双击「一键安装.bat」
3. 等待完成，以后从桌面 ErosClient-* 快捷方式启动浏览器进入游戏

## 目录
- src/                              分段源码（userscript / game / ui 的共同来源）
- erosclient-unified/tools/segments.json   版本与分段顺序的唯一真相源（1.0.6）
- unified-tools/                    构建 / 验证 / 冒烟 / 打包 / 安装器生成工具链
- unified-tools/lib/config.js       版本与产物路径派生配置
- erosclient-docs/                  版本说明、接口清单与逆向分析
- build-all.bat / build-all.sh      一键双击入口

## 一键重建（开发者）
    node unified-tools/build.js all
或双击 build-all.bat（Windows）/ 运行 ./build-all.sh（Git Bash / macOS / Linux）

流程：build -> pack（All-Plugins + 安装器）-> smoke -> verify（44 脚本）-> doctor
版本覆盖：node unified-tools/build.js all --version 1.0.6

## 说明
- 扩展二进制骨架（manifest / 字体 / 纹理）体积大，不进仓库；
  通过 EROSCLIENT_BASE 或 segments.json 的 base 字段指向解包后的基准目录。
- 完整文档见 README.md 与 erosclient-docs/。
