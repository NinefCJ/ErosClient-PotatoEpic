# Solstice v1.0.0 统一源码

本包为统一分段源码 + 构建工具链，可独立重建全部产物。

## 目录
- `src/` — 34 个分段源文件（userscript / game bundle / ui bundle 的共同来源）
- `solstice-unified/tools/segments.json` — **版本真相源**（version=1.0.0）与分段顺序
- `unified-tools/` — build / verify / smoke / pack / audit 工具链
- `zip-solstice-1926.py` — 打包依赖
- `solstice-docs/` — 文档

## 重建
```bash
node unified-tools/build-unified.js      # 产出 solstice-1.0.0/
node unified-tools/verify-unified.js     # 全产物验证
node unified-tools/smoke-unified.js      # 运行时冒烟
node unified-tools/audit-dups.js         # 重名/id 审计
node unified-tools/pack-all-plugins.js   # 打 All-Plugins 包
```

注意：扩展二进制骨架（manifest/字体/纹理等）不在仓库内，构建脚本通过 SOLSTICE_BASE 环境变量或 segments.json 的 base 字段指向解包后的基准目录。
