#!/bin/bash
# ============================================================
#  从 TRAE 热更新到远程服务器（不丢失数据）
#  在 TRAE 终端执行：bash deploy/hot-update-from-trae.sh
#
#  安全机制：
#  1. 更新前自动备份数据库 + 代码快照
#  2. 解压时严格排除 data/uploads 目录
#  3. PM2 使用绝对路径启动，避免路径问题
#  4. 健康检查失败时显示错误日志
#  5. 保留最近 5 个代码快照 + 10 个数据库备份
# ============================================================

# ===== 配置区（与首次部署一致）=====
SERVER_IP="your-server-ip"          # ← 服务器 IP
SERVER_USER="ubuntu"                 # ← SSH 用户名
SSH_PORT="22"                        # ← SSH 端口
APP_DIR="/opt/telesales"             # ← 服务器部署目录
# ===================================

set -e

LOCAL_DIR="$(cd "$(dirname "$0")/.." && pwd)"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")

echo "============================================"
echo "  热更新（零数据丢失）"
echo "  服务器: $SERVER_USER@$SERVER_IP"
echo "  时间戳: $TIMESTAMP"
echo "============================================"

# ============ 1. 检查连接 ============
echo "[1/7] 检查连接..."
if ! ssh -p $SSH_PORT -o ConnectTimeout=5 "$SERVER_USER@$SERVER_IP" "echo ok" &>/dev/null; then
    echo "  [ERROR] 无法连接服务器"
    exit 1
fi
echo "  连接正常"

# ============ 2. 打包代码（严格排除数据文件）============
echo "[2/7] 打包代码（排除 data/uploads）..."
TAR_FILE="/tmp/telesales_update_$(date +%s).tar.gz"
cd "$LOCAL_DIR"
tar czf "$TAR_FILE" \
    --exclude='node_modules' \
    --exclude='.git' \
    --exclude='server/data' \
    --exclude='server/uploads' \
    --exclude='server/dist' \
    --exclude='client/dist' \
    --exclude='*.log' \
    --exclude='backups' \
    server/ client/ deploy/
echo "  打包完成: $(du -h "$TAR_FILE" | cut -f1)"

# ============ 3. 上传 ============
echo "[3/7] 上传代码..."
scp -P $SSH_PORT "$TAR_FILE" "$SERVER_USER@$SERVER_IP:/tmp/telesales_update.tar.gz"
echo "  上传完成"

# ============ 4. 远程：备份代码 + 备份数据库 + 更新 + 重载 ============
echo "[4/7] 远程执行安全更新..."
ssh -p $SSH_PORT "$SERVER_USER@$SERVER_IP" bash << REMOTE_SCRIPT
set -e
APP_DIR="$APP_DIR"
DB_PATH="\$APP_DIR/server/data/app.db"
BACKUP_DIR="\$APP_DIR/backups"
SNAPSHOT_DIR="\$APP_DIR/backups/snapshots"
TIMESTAMP="$TIMESTAMP"

mkdir -p "\$BACKUP_DIR" "\$SNAPSHOT_DIR" "\$APP_DIR/logs"

# --- 4a. 备份当前代码快照（用于回滚）---
echo "  [备份] 代码快照..."
cd \$APP_DIR
if [ -d "server/src" ]; then
    tar czf "\$SNAPSHOT_DIR/code_\${TIMESTAMP}.tar.gz" \
        --exclude='node_modules' \
        --exclude='server/data' \
        --exclude='server/uploads' \
        --exclude='server/dist' \
        --exclude='client/dist' \
        --exclude='backups' \
        --exclude='*.log' \
        server/ client/ deploy/ 2>/dev/null || true
    echo "  [备份] 代码快照: code_\${TIMESTAMP}.tar.gz"
    ls -t \$SNAPSHOT_DIR/code_*.tar.gz 2>/dev/null | tail -n +6 | xargs rm -f 2>/dev/null || true
fi

# --- 4b. 备份数据库 ---
echo "  [备份] 数据库..."
if [ -f "\$DB_PATH" ]; then
    cp "\$DB_PATH" "\$BACKUP_DIR/pre_update_\${TIMESTAMP}.db" 2>/dev/null || sqlite3 "\$DB_PATH" ".backup '\$BACKUP_DIR/pre_update_\${TIMESTAMP}.db'"
    gzip "\$BACKUP_DIR/pre_update_\${TIMESTAMP}.db" 2>/dev/null || true
    echo "  [备份] 数据库: pre_update_\${TIMESTAMP}.db.gz"
    ls -t \$BACKUP_DIR/pre_update_*.db.gz 2>/dev/null | tail -n +11 | xargs rm -f 2>/dev/null || true
fi

# --- 4c. 解压新代码（不覆盖 data/uploads）---
echo "  [更新] 解压代码..."
cd \$APP_DIR
tar xzf /tmp/telesales_update.tar.gz
rm -f /tmp/telesales_update.tar.gz

# 复制PM2配置到server目录
cp \$APP_DIR/deploy/ecosystem.config.js \$APP_DIR/server/ecosystem.config.js

# --- 4d. 安装依赖 ---
echo "  [更新] 安装依赖..."
cd \$APP_DIR/server
npm install 2>&1 | tail -2
cd \$APP_DIR/client
npm install 2>&1 | tail -2

# --- 4e. 构建（清理旧dist再编译）---
echo "  [更新] 构建后端..."
cd \$APP_DIR/server
rm -rf dist
npx tsc
if [ -f "src/db/schema.sql" ]; then
    cp src/db/schema.sql dist/db/schema.sql
fi
echo "  [更新] 构建前端..."
cd \$APP_DIR/client
npm run build 2>&1 | tail -2

# --- 4f. 停止旧进程，重新启动（使用绝对路径）---
echo "  [重载] 重启PM2..."
pm2 delete telesales-server 2>/dev/null || true
sleep 1

cd \$APP_DIR/server
pm2 start dist/index.js \
    --name telesales-server \
    --cwd /opt/telesales/server \
    --env production \
    -o /opt/telesales/logs/out.log \
    -e /opt/telesales/logs/error.log \
    --log-date-format "YYYY-MM-DD HH:mm:ss"

pm2 save 2>/dev/null
sleep 3

# --- 4g. 健康检查 ---
PM2_STATUS=\$(pm2 jlist 2>/dev/null | python3 -c "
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
echo "  PM2状态: \$PM2_STATUS"

if [ "\$PM2_STATUS" != "online" ]; then
    echo "  [ERROR] 服务启动失败！显示错误日志："
    pm2 logs telesales-server --lines 30 --nostream 2>/dev/null || true
    exit 1
fi

sleep 2
HTTP_CODE=\$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3001/ 2>/dev/null || echo "000")
if [ "\$HTTP_CODE" = "200" ] || [ "\$HTTP_CODE" = "401" ]; then
    echo "  [完成] 应用启动成功 (HTTP \$HTTP_CODE)"
    echo "[\$(date '+%Y-%m-%d %H:%M:%S')] 更新成功 \$TIMESTAMP (HTTP \$HTTP_CODE)" >> \$APP_DIR/logs/update.log
else
    echo "  [警告] 应用可能未正常启动 (HTTP \$HTTP_CODE)"
    echo "  错误日志："
    pm2 logs telesales-server --lines 20 --nostream 2>/dev/null || true
    echo "[\$(date '+%Y-%m-%d %H:%M:%S')] 更新失败 \$TIMESTAMP (HTTP \$HTTP_CODE)" >> \$APP_DIR/logs/update.log
fi

# Nginx重载
nginx -t 2>/dev/null && nginx -s reload 2>/dev/null || true
REMOTE_SCRIPT

# ============ 5. 清理 ============
echo "[5/7] 清理临时文件..."
rm -f "$TAR_FILE"

# ============ 6. 完成提示 ============
echo "[6/7] 完成"
echo ""
echo "============================================"
echo "  热更新完成！"
echo "  访问地址: https://zzkj123.cn"
echo "  时间戳: $TIMESTAMP（回滚时使用）"
echo "============================================"
echo ""
echo "如遇问题，在服务器上执行修复："
echo "  ssh -p $SSH_PORT $SERVER_USER@$SERVER_IP"
echo "  bash $APP_DIR/deploy/fix-502.sh"
echo ""
echo "查看日志："
echo "  pm2 logs telesales-server"
echo ""
