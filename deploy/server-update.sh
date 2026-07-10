#!/bin/bash
# ============================================================
#  服务器端热更新脚本（在服务器上执行）
#  功能：拉取最新代码 → 备份数据 → 重新构建 → 热重载
#  用法：bash /opt/telesales/deploy/server-update.sh
# ============================================================

set -e

APP_DIR="/opt/telesales"
DB_PATH="$APP_DIR/server/data/app.db"
BACKUP_DIR="$APP_DIR/backups"
SNAPSHOT_DIR="$APP_DIR/backups/snapshots"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")

mkdir -p "$BACKUP_DIR" "$SNAPSHOT_DIR" "$APP_DIR/logs"

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "$APP_DIR/logs/update.log"; }

log "========== 开始安全更新 =========="

# ============ 1. 备份代码快照 ============
log "[1/8] 备份代码快照..."
cd $APP_DIR
if [ -d "server/src" ]; then
    tar czf "$SNAPSHOT_DIR/code_${TIMESTAMP}.tar.gz" \
        --exclude='node_modules' \
        --exclude='server/data' \
        --exclude='server/uploads' \
        --exclude='server/dist' \
        --exclude='client/dist' \
        --exclude='backups' \
        --exclude='*.log' \
        server/ client/ deploy/ 2>/dev/null || true
    ls -t $SNAPSHOT_DIR/code_*.tar.gz 2>/dev/null | tail -n +6 | xargs rm -f 2>/dev/null || true
    log "  代码快照: code_${TIMESTAMP}.tar.gz"
fi

# ============ 2. 备份数据库 ============
log "[2/8] 备份数据库..."
if [ -f "$DB_PATH" ]; then
    sqlite3 "$DB_PATH" ".backup '$BACKUP_DIR/pre_update_${TIMESTAMP}.db'"
    gzip "$BACKUP_DIR/pre_update_${TIMESTAMP}.db"
    ls -t $BACKUP_DIR/pre_update_*.db.gz 2>/dev/null | tail -n +11 | xargs rm -f 2>/dev/null || true
    log "  数据库: pre_update_${TIMESTAMP}.db.gz"
fi

# ============ 3. 拉取最新代码 ============
log "[3/8] 拉取最新代码..."
cd $APP_DIR
git fetch origin
git merge origin/main --no-edit 2>/dev/null || git merge origin/master --no-edit 2>/dev/null || {
    log "  [WARN] git merge 失败，尝试 reset"
    git reset --hard origin/main 2>/dev/null || git reset --hard origin/master 2>/dev/null || true
}
log "  当前版本: $(git rev-parse --short HEAD 2>/dev/null || echo 'unknown')"

# ============ 4. 安装依赖 ============
log "[4/8] 安装依赖..."
cd $APP_DIR/server && npm install 2>&1 | tail -2
cd $APP_DIR/client && npm install 2>&1 | tail -2

# ============ 5. 构建 ============
log "[5/8] 构建后端..."
cd $APP_DIR/server && npm run build 2>&1 | tail -2
log "[6/8] 构建前端..."
cd $APP_DIR/client && npm run build 2>&1 | tail -2

# ============ 7. 热重载 ============
log "[7/8] 热重载..."
cd $APP_DIR/server
pm2 reload ecosystem.config.js --update-env 2>/dev/null || pm2 restart telesales-server --update-env
pm2 save 2>/dev/null

# ============ 8. 健康检查 ============
log "[8/8] 健康检查..."
sleep 2
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3001/ 2>/dev/null || echo "000")
if [ "$HTTP_CODE" = "200" ] || [ "$HTTP_CODE" = "401" ]; then
    log "  更新成功 (HTTP $HTTP_CODE)"
    log "========== 更新完成 =========="
    echo ""
    echo "访问地址: http://$(curl -s ifconfig.me)"
    echo "时间戳: $TIMESTAMP（回滚时使用）"
    echo "如需回滚: bash $APP_DIR/deploy/rollback.sh"
else
    log "  [WARN] 应用可能未正常启动 (HTTP $HTTP_CODE)"
    log "  检查日志: pm2 logs telesales-server --lines 20"
    log "  如需回滚: bash $APP_DIR/deploy/rollback.sh"
fi
