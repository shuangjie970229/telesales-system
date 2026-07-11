#!/bin/bash
# ============================================================
# 一键更新脚本 - 在腾讯云服务器上执行
# 用法: bash /opt/telesales/deploy/update.sh
# 特性: 自动迁移数据库，启动失败自动回滚
# ============================================================

set -e

PROJECT_DIR="/opt/telesales"
SERVER_DIR="$PROJECT_DIR/server"
BACKUP_DIR="$SERVER_DIR/dist.backup"

echo "===== 1. 拉取最新代码 ====="
cd $PROJECT_DIR
git pull origin main 2>/dev/null || git pull origin master 2>/dev/null || echo "Git pull跳过（非Git仓库或无网络）"

echo "===== 2. 安装后端依赖 ====="
cd $SERVER_DIR
npm install --silent

echo "===== 3. 备份当前后端（防回滚） ====="
if [ -d "$SERVER_DIR/dist" ]; then
  rm -rf $BACKUP_DIR
  cp -r $SERVER_DIR/dist $BACKUP_DIR
  echo "已备份到 dist.backup"
fi

echo "===== 4. 编译后端 ====="
cd $SERVER_DIR
# 先清除旧的 dist
rm -rf dist
npx tsc
echo "编译完成，检查输出文件..."
ls -la dist/index.js 2>/dev/null || { echo "❌ 编译失败: dist/index.js 不存在"; exit 1; }
ls -la dist/db/index.js 2>/dev/null || { echo "❌ 编译失败: dist/db/index.js 不存在"; exit 1; }

# 复制非 TS 资源文件到 dist
cp src/db/schema.sql dist/db/schema.sql
echo "已复制 schema.sql 到 dist/db/"

# 验证迁移代码确实在编译后的文件中
if grep -q "allMigrations" dist/db/index.js; then
  echo "✅ 迁移代码已正确编译"
else
  echo "❌ 迁移代码未编译到 dist/db/index.js，请检查"
  exit 1
fi

echo "===== 5. 构建前端 ====="
cd $PROJECT_DIR/client
npm install --silent
npm run build

echo "===== 6. 停止旧进程 ====="
pm2 delete telesales-server 2>/dev/null || true
sleep 1

echo "===== 7. 启动后端（使用绝对路径） ====="
cd $SERVER_DIR
mkdir -p $PROJECT_DIR/logs
pm2 start /opt/telesales/server/dist/index.js \
  --name telesales-server \
  --cwd /opt/telesales/server \
  --env production \
  -o /opt/telesales/logs/out.log \
  -e /opt/telesales/logs/error.log \
  --log-date-format "YYYY-MM-DD HH:mm:ss"
pm2 save

echo "===== 8. 健康检查（等待 5 秒） ====="
sleep 5

PM2_STATUS=$(pm2 jlist 2>/dev/null | python3 -c "
import sys,json
try:
  data = json.load(sys.stdin)
  for p in data:
    if p.get('name') == 'telesales-server':
      print(p.get('pm2_env',{}).get('status','unknown'))
      break
except:
  print('error')
" 2>/dev/null)

if [ "$PM2_STATUS" != "online" ]; then
  echo "❌ 后端启动失败！状态: $PM2_STATUS"
  echo "错误日志:"
  pm2 logs telesales-server --lines 20 --nostream

  echo ""
  echo "===== 自动回滚 ====="
  pm2 delete telesales-server 2>/dev/null || true
  if [ -d "$BACKUP_DIR" ]; then
    rm -rf $SERVER_DIR/dist
    cp -r $BACKUP_DIR $SERVER_DIR/dist
    pm2 start /opt/telesales/server/dist/index.js \
      --name telesales-server \
      --cwd /opt/telesales/server
    echo "已回滚到上一版本"
  fi
  exit 1
fi

echo "===== 9. 重载 Nginx ====="
sudo nginx -t && sudo nginx -s reload 2>/dev/null || nginx -t && nginx -s reload

echo "===== 10. 验证 ====="
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3001)
echo "后端 HTTP: $HTTP_CODE"

if [ "$HTTP_CODE" != "200" ] && [ "$HTTP_CODE" != "401" ]; then
  echo "⚠️ 后端返回异常，检查日志: pm2 logs telesales-server --lines 30"
else
  echo ""
  echo "===== 部署成功 ====="
  echo "网站: https://zzkj123.cn"
fi
