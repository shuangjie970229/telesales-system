#!/bin/bash
# ============================================================
# 一键更新脚本 - 在腾讯云服务器上执行
# 用法: bash /opt/telesales/update.sh
# ============================================================

set -e

PROJECT_DIR="/opt/telesales"

echo "===== 1. 拉取最新代码 ====="
cd $PROJECT_DIR
git pull origin main

echo "===== 2. 编译后端 ====="
cd $PROJECT_DIR/server
npm install --silent
npx tsc
cp src/db/schema.sql dist/db/schema.sql 2>/dev/null || true

echo "===== 3. 构建前端 ====="
cd $PROJECT_DIR/client
npm install --silent
npm run build

echo "===== 4. 重启后端进程 ====="
pm2 restart telesales-server

echo "===== 5. 验证 ====="
sleep 2
curl -s -o /dev/null -w "HTTPS: %{http_code}, 耗时 %{time_total}s\n" https://zzkj123.cn
curl -s -H "Accept-Encoding: gzip" -o /dev/null -w "gzip压缩后: %{size_download} bytes\n" https://zzkj123.cn/api/stores

echo ""
echo "===== 更新完成 ====="
