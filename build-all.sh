#!/usr/bin/env bash
# ErosClient 一键构建 + 验证入口（Git Bash / macOS / Linux）
# 用法：./build-all.sh [--version 1.0.5]
set -euo pipefail
cd "$(dirname "$0")"

echo "============================================================"
echo "  ErosClient - One-Key Build + Verify"
echo "  Pipeline: build -> pack -> smoke -> verify -> dist -> doctor"
echo "============================================================"

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js not found in PATH. Install Node.js first." >&2
  exit 1
fi
node --version

echo
echo "[onekey] starting pipeline..."
set +e
node unified-tools/build.js all "$@"
rc=$?
set -e

echo
echo "============================================================"
if [ "$rc" -eq 0 ]; then
  echo "  RESULT: OK - all stages passed"
else
  echo "  RESULT: FAILED - see log above (exit $rc)"
fi
echo "============================================================"
exit "$rc"
