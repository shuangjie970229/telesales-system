#!/bin/bash
# ============================================================
#  服务器端安全更新脚本（在服务器上执行）
#  功能：拉取最新代码 → 备份数据库 → 重新构建 → 热重载
#  用法：bash /opt/telesales/remote-update.sh
# ============================================================

set -e

APP_DIR="/opt/telesales"
DB_PATH="$APP_DIR/server/data/app.db"
BACKUP_DIR="$APP_DIR/backups"
LOG_FILE="$APP_DIR/logs/update.log"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")

mkdir -p "$BACKUP_DIR" "$APP_DIR/logs"

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "$LOG_FILE"; }

log "========== 开始安全更新 =========="

# ============ 1. 备份数据库 ============
log "[1/7] 备份数据库..."
if [ -f "$DB_PATH" ]; then
    BACKUP_FILE="$BACKUP_DIR/pre_update_$TIMESTAMP.db"
    sqlite3 "$DB_PATH" ".backup '$BACKUP_FILE'"
    gzip "$BACKUP_FILE"
    log "  数据库已备份: ${BACKUP_FILE}.gz"
    # 只保留最近 10 个备份
    ls -t "$BACKUP_DIR"/pre_update_*.db.gz 2>/dev/null | tail -n +11 | xargs rm -f 2>/dev/null || true
else
    log "  [WARN] 数据库文件不存在（首次部署可忽略）"
fi

# 同时备份 uploads 目录（仅保留最近 1 份）
if [ -d "$APP_DIR/server/uploads" ]; then
    log "  备份上传文件..."
    tar czf "$BACKUP_DIR/uploads_$TIMESTAMP.tar.gz" -C "$APP_DIR/server" uploads/ 2>/dev/null || true
    ls -t "$BACKUP_DIR"/uploads_*.tar.gz 2>/dev/null | tail -n +2 | xargs rm -f 2>/dev/null || true
fi

# ============ 2. 记录当前版本（用于回滚）============
log "[2/7] 记录当前版本..."
PREV_COMMIT_FILE="$APP_DIR/.current_commit"
if [ -d "$APP_DIR/.git" ]; then
    git -C "$APP_DIR" rev-parse HEAD > "$PREV_COMMIT_FILE.prev" 2>/dev/null || true
    log "  当前版本: $(cat "$PREV_COMMIT_FILE.prev" 2>/dev/null || echo 'unknown')"
fi

# ============ 3. 拉取最新代码 ============
log "[3/7] 拉取最新代码..."
cd "$APP_DIR"
if [ -d ".git" ]; then
    git fetch origin
    git merge origin/main --no-edit 2>/dev/null || git merge origin/master --no-edit 2>/dev/null || {
        log "  [ERROR] Git 合并冲突，更新中止"
        log "  手动解决：cd $APP_DIR && git status"
        exit 1
    }
    log "  当前版本: $(git rev-parse --short HEAD)"
else
    log "  [WARN] 非 Git 仓库，跳过拉取（请使用 deploy-from-trae.sh 部署）"
fi

# ============ 4. 安装依赖 ============
log "[4/7] 安装依赖..."
cd "$APP_DIR/server"
npm install --production=false 2>&1 | tail -3
cd "$APP_DIR/client"
npm install 2>&1 | tail -3

# ============ 5. 构建 ============
log "[5/7] 构建前后端..."
cd "$APP_DIR/server"
npm run build 2>&1 | tail -3
cd "$APP_DIR/client"
npm run build 2>&1 | tail -3

# ============ 6. 热重载（零停机）============
log "[6/7] 热重载应用..."
# PM2 reload 实现零停机重启：新进程启动成功后再关闭旧进程
pm2 reload ecosystem.config.js --update-env 2>/dev/null || {
    log "  reload 失败，尝试 restart..."
    pm2 restart telesales-server --update-env
}
pm2 save

# ============ 7. 健康检查 ============
log "[7/7] 健康检查..."
sleep 2
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3001/ 2>/dev/null || echo "000")
if [ "$HTTP_CODE" = "200" ] || [ "$HTTP_CODE" = "401" ]; then
    log "  应用启动成功 (HTTP $HTTP_CODE)"
    log "========== 更新完成 =========="
    log ""
else
    log "  [ERROR] 应用启动失败 (HTTP $HTTP_CODE)，正在回滚..."
    bash "$APP_DIR/deploy/rollback.sh"
    exit 1
fi
