#!/bin/bash
# 部署脚本 - 在服务器上执行

set -e

echo "===== 开始部署 ====="

# 1. 构建前端
echo "[1/5] 构建前端..."
cd /workspace/telesales-system/client
npm install
npm run build

# 2. 构建后端
echo "[2/5] 构建后端..."
cd /workspace/telesales-system/server
npm install
npx tsc

# 3. 创建日志目录
echo "[3/5] 创建日志目录..."
mkdir -p /workspace/telesales-system/logs

# 4. 重启 PM2
echo "[4/5] 重启服务..."
pm2 delete telesales-server 2>/dev/null || true
pm2 start /workspace/telesales-system/deploy/ecosystem.config.js
pm2 save

# 5. 重载 Nginx
echo "[5/5] 重载 Nginx..."
nginx -t && nginx -s reload

echo "===== 部署完成 ====="
echo "访问 http://zzkj123.cn 查看应用"
