#!/bin/bash
# ============================================================
#  快速更新 - 应用前端缓存优化
#  在腾讯云香港服务器上执行
# ============================================================

set -e

PROJECT_DIR="/opt/telesales"

echo "===== 1. 重新构建前端（应用缓存优化） ====="
cd $PROJECT_DIR/client
npm run build

echo "===== 2. 重新编译后端 ====="
cd $PROJECT_DIR/server
rm -rf dist
npm install --silent
npx tsc
cp src/db/schema.sql dist/db/schema.sql

echo "===== 3. 重启PM2 ====="
pm2 delete telesales-server 2>/dev/null || true
sleep 1

cd $PROJECT_DIR/server
mkdir -p $PROJECT_DIR/logs
pm2 start dist/index.js \
    --name telesales-server \
    --cwd /opt/telesales/server \
    --env production \
    -o /opt/telesales/logs/out.log \
    -e /opt/telesales/logs/error.log \
    --max-memory-restart 500M

pm2 save
sleep 3

echo "===== 4. 重载Nginx ====="
sudo nginx -t && sudo nginx -s reload 2>/dev/null || nginx -t && nginx -s reload

echo ""
echo "===== 更新完成！====="
echo "  前端缓存优化已生效："
echo "  ✓ 页面切换不重复请求（内存缓存）"
echo "  ✓ 刷新页面数据不丢失（localStorage持久化）"
echo "  ✓ SWR策略：先显示缓存再后台更新"
echo "  ✓ 登录后自动预加载常用数据"
echo ""
pm2 status
