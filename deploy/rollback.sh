#!/bin/bash
# ============================================================
#  服务器端回滚脚本
#  功能：恢复到上一个版本的代码 + 数据库
#  用法（在服务器上执行）：
#    bash /opt/telesales/deploy/rollback.sh              # 回滚到最近一次
#    bash /opt/telesales/deploy/rollback.sh 20260710_120000  # 回滚到指定时间戳
# ============================================================

set -e

APP_DIR="/opt/telesales"
DB_PATH="$APP_DIR/server/data/app.db"
BACKUP_DIR="$APP_DIR/backups"
SNAPSHOT_DIR="$APP_DIR/backups/snapshots"
LOG_FILE="$APP_DIR/logs/update.log"
TARGET_TS="${1:-}"  # 可选：指定回滚的时间戳

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] [ROLLBACK] $1" | tee -a "$LOG_FILE"; }

log "========== 开始回滚 =========="

# ============ 1. 找到回滚目标 ============
log "[1/5] 查找回滚目标..."

if [ -n "$TARGET_TS" ]; then
    # 指定时间戳
    CODE_SNAPSHOT="$SNAPSHOT_DIR/code_${TARGET_TS}.tar.gz"
    DB_BACKUP="$BACKUP_DIR/pre_update_${TARGET_TS}.db.gz"
else
    # 最近一次备份
    CODE_SNAPSHOT=$(ls -t "$SNAPSHOT_DIR"/code_*.tar.gz 2>/dev/null | head -1)
    DB_BACKUP=$(ls -t "$BACKUP_DIR"/pre_update_*.db.gz 2>/dev/null | head -1)
fi

if [ -z "$CODE_SNAPSHOT" ] && [ -z "$DB_BACKUP" ]; then
    log "  [ERROR] 没有找到任何备份，无法回滚"
    log "  可用代码快照:"
    ls -lht "$SNAPSHOT_DIR"/code_*.tar.gz 2>/dev/null | head -5
    log "  可用数据库备份:"
    ls -lht "$BACKUP_DIR"/pre_update_*.db.gz 2>/dev/null | head -5
    exit 1
fi

log "  代码快照: ${CODE_SNAPSHOT:-无}"
log "  数据库备份: ${DB_BACKUP:-无}"

# ============ 2. 备份当前（可能损坏的）状态 ============
log "[2/5] 备份当前状态..."
CURRENT_TS=$(date +"%Y%m%d_%H%M%S")
if [ -f "$DB_PATH" ]; then
    cp "$DB_PATH" "$BACKUP_DIR/before_rollback_${CURRENT_TS}.db"
    log "  当前数据库已备份: before_rollback_${CURRENT_TS}.db"
fi

# ============ 3. 恢复代码 ============
log "[3/5] 恢复代码..."
if [ -n "$CODE_SNAPSHOT" ] && [ -f "$CODE_SNAPSHOT" ]; then
    cd "$APP_DIR"
    tar xzf "$CODE_SNAPSHOT"
    log "  代码已恢复: $(basename $CODE_SNAPSHOT)"
else
    log "  [WARN] 没有代码快照，跳过代码恢复"
fi

# ============ 4. 恢复数据库 ============
log "[4/5] 恢复数据库..."
if [ -n "$DB_BACKUP" ] && [ -f "$DB_BACKUP" ]; then
    gunzip -c "$DB_BACKUP" > "$DB_PATH"
    log "  数据库已恢复: $(basename $DB_BACKUP)"
else
    log "  [WARN] 没有数据库备份，跳过数据库恢复"
fi

# ============ 5. 重新构建 + 重启 ============
log "[5/5] 重新构建并重启..."

# 重新安装依赖（代码版本可能不同）
cd "$APP_DIR/server"
npm install 2>&1 | tail -2
npm run build 2>&1 | tail -2

cd "$APP_DIR/client"
npm install 2>&1 | tail -2
npm run build 2>&1 | tail -2

# 重启应用
cd "$APP_DIR/server"
pm2 restart telesales-server --update-env
sleep 2

# 健康检查
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3001/ 2>/dev/null || echo "000")
if [ "$HTTP_CODE" = "200" ] || [ "$HTTP_CODE" = "401" ]; then
    log "  回滚成功 (HTTP $HTTP_CODE)"
    log "========== 回滚完成 =========="
    echo ""
    echo "回滚完成！访问 http://localhost:3001 验证"
    echo ""
    echo "如需回滚到更早的版本，查看可用备份："
    echo "  ls -lht $SNAPSHOT_DIR/"
    echo "  ls -lht $BACK_DIR/pre_update_*.db.gz"
    echo ""
    echo "指定时间戳回滚："
    echo "  bash $APP_DIR/deploy/rollback.sh 20260710_120000"
else
    log "  [ERROR] 回滚后应用仍无法启动 (HTTP $HTTP_CODE)"
    log "  请检查日志：pm2 logs telesales-server --lines 30"
    echo ""
    echo "可用备份列表："
    ls -lht "$SNAPSHOT_DIR"/code_*.tar.gz 2>/dev/null | head -5
    ls -lht "$BACKUP_DIR"/pre_update_*.db.gz 2>/dev/null | head -5
fi
