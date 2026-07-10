#!/bin/bash
# SQLite 数据库自动备份脚本
# 配合 crontab 使用：每天凌晨 3 点备份
# crontab -e
# 0 3 * * * /opt/telesales/backup.sh

DB_PATH="/opt/telesales/server/data/app.db"
BACKUP_DIR="/opt/telesales/backups"
KEEP_DAYS=30

mkdir -p "$BACKUP_DIR"

TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="$BACKUP_DIR/app_db_$TIMESTAMP.db"

# 使用 SQLite 的 .backup 命令（在线备份，不锁库）
sqlite3 "$DB_PATH" ".backup '$BACKUP_FILE'"

# 压缩
gzip "$BACKUP_FILE"

# 清理旧备份
find "$BACKUP_DIR" -name "app_db_*.db.gz" -mtime +$KEEP_DAYS -delete

echo "[$(date)] 备份完成: ${BACKUP_FILE}.gz"
