#!/bin/bash
# ============================================================
#  从 TRAE 热更新到远程服务器（不丢失数据）
#  在 TRAE 终端执行：bash deploy/hot-update-from-trae.sh
#
#  安全机制：
#  1. 更新前自动备份数据库 + 代码快照
#  2. 解压时严格排除 data/uploads 目录
#  3. PM2 reload 零停机重启
#  4. 健康检查失败时提示回滚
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
    # 保留最近 5 个代码快照
    ls -t \$SNAPSHOT_DIR/code_*.tar.gz 2>/dev/null | tail -n +6 | xargs rm -f 2>/dev/null || true
fi

# --- 4b. 备份数据库 ---
echo "  [备份] 数据库..."
if [ -f "\$DB_PATH" ]; then
    sqlite3 "\$DB_PATH" ".backup '\$BACKUP_DIR/pre_update_\${TIMESTAMP}.db'"
    gzip "\$BACKUP_DIR/pre_update_\${TIMESTAMP}.db"
    echo "  [备份] 数据库: pre_update_\${TIMESTAMP}.db.gz"
    # 保留最近 10 个数据库备份
    ls -t \$BACKUP_DIR/pre_update_*.db.gz 2>/dev/null | tail -n +11 | xargs rm -f 2>/dev/null || true
fi

# --- 4c. 解压新代码（不覆盖 data/uploads）---
echo "  [更新] 解压代码..."
cd \$APP_DIR
tar xzf /tmp/telesales_update.tar.gz
rm -f /tmp/telesales_update.tar.gz

# --- 4d. 安装依赖 ---
echo "  [更新] 安装依赖..."
cd \$APP_DIR/server
npm install 2>&1 | tail -2
cd \$APP_DIR/client
npm install 2>&1 | tail -2

# --- 4e. 构建 ---
echo "  [更新] 构建后端..."
cd \$APP_DIR/server
npm run build 2>&1 | tail -2
echo "  [更新] 构建前端..."
cd \$APP_DIR/client
npm run build 2>&1 | tail -2

# --- 4f. 热重载（零停机）---
echo "  [重载] PM2 reload..."
cd \$APP_DIR/server
pm2 reload ecosystem.config.js --update-env 2>/dev/null || pm2 restart telesales-server --update-env
pm2 save 2>/dev/null

# --- 4g. 健康检查 ---
sleep 2
HTTP_CODE=\$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3001/ 2>/dev/null || echo "000")
if [ "\$HTTP_CODE" = "200" ] || [ "\$HTTP_CODE" = "401" ]; then
    echo "  [完成] 应用启动成功 (HTTP \$HTTP_CODE)"
    echo "[\$(date '+%Y-%m-%d %H:%M:%S')] 更新成功 \$TIMESTAMP (HTTP \$HTTP_CODE)" >> \$APP_DIR/logs/update.log
else
    echo "  [警告] 应用可能未正常启动 (HTTP \$HTTP_CODE)"
    echo "[\$(date '+%Y-%m-%d %H:%M:%S')] 更新失败 \$TIMESTAMP (HTTP \$HTTP_CODE)" >> \$APP_DIR/logs/update.log
    echo "  检查日志: pm2 logs telesales-server --lines 20"
    echo "  如需回滚: bash \$APP_DIR/deploy/rollback.sh"
fi
REMOTE_SCRIPT

# ============ 5. 清理 ============
echo "[5/7] 清理临时文件..."
rm -f "$TAR_FILE"

# ============ 6. 完成提示 ============
echo "[6/7] 完成"
echo ""
echo "============================================"
echo "  热更新完成！"
echo "  访问地址: http://$SERVER_IP:3001"
echo "  时间戳: $TIMESTAMP（回滚时使用）"
echo "============================================"
echo ""
echo "如遇问题，在服务器上执行回滚："
echo "  ssh -p $SSH_PORT $SERVER_USER@$SERVER_IP"
echo "  bash $APP_DIR/deploy/rollback.sh"
echo ""
echo "查看可用备份："
echo "  ssh -p $SSH_PORT $SERVER_USER@$SERVER_IP"
echo "  ls -lht $APP_DIR/backups/snapshots/"
echo "  ls -lht $APP_DIR/backups/pre_update_*.db.gz"
echo ""
