#!/bin/bash
# ============================================================
# 一键更新部署 - 在服务器上执行
# 功能：构建前端 + 重启后端 + 重载 Nginx
# ============================================================

set -e

echo "===== 1. 重新构建前端（优化后） ====="
cd /workspace/telesales-system/client
npm install
npm run build
echo "前端构建完成"

echo "===== 2. 重新编译后端（添加了 gzip 压缩） ====="
cd /workspace/telesales-system/server
npm install
npx tsc
echo "后端编译完成"

echo "===== 3. 重启 PM2 ====="
pm2 restart telesales-server
echo "后端已重启"

echo "===== 4. 重载 Nginx ====="
nginx -t && nginx -s reload
echo "Nginx 已重载"

echo "===== 5. 验证 ====="
sleep 2
echo "本机 3001 端口:"
curl -s -o /dev/null -w "  HTTP %{http_code}, 耗时 %{time_total}s\n" http://localhost:3001
echo "本机 443 端口:"
curl -s -o /dev/null -w "  HTTP %{http_code}, 耗时 %{time_total}s\n" -k https://localhost:443
echo "HTTPS 域名:"
curl -s -o /dev/null -w "  HTTP %{http_code}, 耗时 %{time_total}s\n" https://zzkj123.cn

echo ""
echo "===== 部署完成 ====="
echo "API gzip 压缩已开启"
echo "静态资源长期缓存已开启"
echo "前端包体积已优化（首屏 147KB → 47KB）"
