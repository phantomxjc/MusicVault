#!/bin/bash
# 导出 ro/musicvault 容器里的音源文件到当前目录 exported/
# 在能访问 NAS 音源目录的环境执行，或按需修改 SRC_DIR。
SRC_DIR="${1:-/vol3/1000/RO/data/sources}"
OUT_DIR="./exported"

mkdir -p "$OUT_DIR"
if [ ! -d "$SRC_DIR" ]; then
  echo "音源目录不存在：$SRC_DIR"
  echo "用法：bash export_sources.sh <音源目录>"
  exit 1
fi

count=0
for f in "$SRC_DIR"/*.js; do
  [ -e "$f" ] || continue
  cp -f "$f" "$OUT_DIR/"
  echo "导出 $(basename "$f")"
  count=$((count + 1))
done

echo "完成，共导出 $count 个音源到 $OUT_DIR"
