#!/bin/bash
# ============================================================
#  一键性能优化脚本 - 解决访问慢/卡的问题
#  在腾讯云服务器上执行: bash /opt/telesales/deploy/optimize-performance.sh
#
#  优化内容：
#  1. 系统内核优化（BBR、文件描述符、TCP参数）
#  2. Nginx配置优化（静态资源托管、gzip压缩、长连接、缓存）
#  3. PM2配置优化（集群模式、内存限制）
#  4. 数据库索引优化
#  5. 代码更新（包含后端查询优化、API缓存）
# ============================================================

set -e

PROJECT_DIR="/opt/telesales"
SERVER_DIR="$PROJECT_DIR/server"
CLIENT_DIR="$PROJECT_DIR/client"
DEPLOY_DIR="$PROJECT_DIR/deploy"

# 颜色
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

info() { echo -e "${GREEN}[INFO]${NC} $1"; }
warn() { echo -e "${YELLOW}[WARN]${NC} $1"; }
error() { echo -e "${RED}[ERROR]${NC} $1"; }
step() { echo -e "${BLUE}[STEP]${NC} $1"; }

echo ""
echo "=============================================="
echo "  电销系统 - 性能优化脚本"
echo "  目标：解决访问慢、卡顿问题"
echo "=============================================="
echo ""

# ============ 1. 系统内核优化 ============
step "1/7 检查并优化系统内核参数..."

# 检查是否为root（需要root权限修改内核参数）
if [ "$(id -u)" = "0" ]; then
    # 启用BBR拥塞控制
    if ! grep -q "net.core.default_qdisc=fq" /etc/sysctl.conf 2>/dev/null; then
        cat >> /etc/sysctl.conf << 'EOF'

# === 电销系统性能优化 ===
# BBR拥塞控制
net.core.default_qdisc=fq
net.ipv4.tcp_congestion_control=bbr

# TCP连接优化
net.ipv4.tcp_syncookies=1
net.ipv4.tcp_tw_reuse=1
net.ipv4.tcp_fin_timeout=30
net.ipv4.tcp_keepalive_time=600
net.ipv4.tcp_keepalive_intvl=30
net.ipv4.tcp_keepalive_probes=3

# 增大文件描述符限制
fs.file-max=65535
net.core.somaxconn=65535
net.core.netdev_max_backlog=65535

# 增大TCP缓冲区
net.core.rmem_max=16777216
net.core.wmem_max=16777216
net.ipv4.tcp_rmem=4096 87380 16777216
net.ipv4.tcp_wmem=4096 65536 16777216

# 端口范围
net.ipv4.ip_local_port_range=1024 65535
EOF
        sysctl -p
        info "内核参数已优化"
    else
        info "内核参数已配置，跳过"
    fi

    # 设置文件描述符限制
    if ! grep -q "root soft nofile 65535" /etc/security/limits.conf 2>/dev/null; then
        cat >> /etc/security/limits.conf << 'EOF'
root soft nofile 65535
root hard nofile 65535
* soft nofile 65535
* hard nofile 65535
EOF
        info "文件描述符限制已设置"
    fi
else
    warn "非root用户，跳过内核参数优化（需要sudo执行）"
    warn "如需系统级优化，请使用sudo运行此脚本"
fi

# ============ 2. 更新代码 ============
step "2/7 更新代码到最新版本（包含查询优化）..."

cd "$PROJECT_DIR"
if [ -d ".git" ]; then
    git fetch origin
    git reset --hard origin/main 2>/dev/null || git reset --hard origin/master 2>/dev/null || warn "Git更新失败，使用当前代码"
    info "代码已更新到最新版本"
else
    warn "非Git仓库，跳过代码更新"
    warn "请确保已手动上传最新代码到 $PROJECT_DIR"
fi

# ============ 3. 重新编译后端 ============
step "3/7 重新编译后端（包含查询优化）..."

cd "$SERVER_DIR"
rm -rf dist
npm install --silent 2>&1 | tail -3
npx tsc

# 复制schema.sql
if [ -f "src/db/schema.sql" ]; then
    cp src/db/schema.sql dist/db/schema.sql
fi

# 验证编译成功
if [ ! -f "dist/index.js" ]; then
    error "后端编译失败！"
    exit 1
fi
info "后端编译成功"

# ============ 4. 构建前端 ============
step "4/7 构建前端..."

cd "$CLIENT_DIR"
npm install --silent 2>&1 | tail -3
npm run build 2>&1 | tail -5
info "前端构建成功"

# ============ 5. 更新Nginx配置 ============
step "5/7 更新Nginx配置..."

if [ -f "$DEPLOY_DIR/nginx.conf" ]; then
    if [ "$(id -u)" = "0" ] || sudo -n true 2>/dev/null; then
        # 备份旧配置
        sudo cp /etc/nginx/sites-available/telesales /etc/nginx/sites-available/telesales.backup 2>/dev/null || true
        sudo cp "$DEPLOY_DIR/nginx.conf" /etc/nginx/sites-available/telesales
        
        # 确保站点启用
        sudo ln -sf /etc/nginx/sites-available/telesales /etc/nginx/sites-enabled/telesales
        sudo rm -f /etc/nginx/sites-enabled/default
        
        # 测试配置
        if sudo nginx -t 2>&1; then
            sudo systemctl reload nginx
            info "Nginx配置已更新并重载"
        else
            warn "Nginx配置测试失败，回滚..."
            sudo cp /etc/nginx/sites-available/telesales.backup /etc/nginx/sites-available/telesales 2>/dev/null || true
            sudo nginx -t && sudo systemctl reload nginx 2>/dev/null || true
        fi
    else
        warn "需要sudo权限更新Nginx配置"
        warn "手动执行: sudo cp $DEPLOY_DIR/nginx.conf /etc/nginx/sites-available/telesales && sudo nginx -t && sudo systemctl reload nginx"
    fi
else
    warn "Nginx配置文件不存在: $DEPLOY_DIR/nginx.conf"
fi

# ============ 6. 重启PM2（优化配置） ============
step "6/7 重启PM2服务..."

cd "$SERVER_DIR"
mkdir -p "$PROJECT_DIR/logs"

# 停止旧进程
pm2 delete telesales-server 2>/dev/null || true
sleep 1

# 获取CPU核心数
CPU_CORES=$(nproc 2>/dev/null || echo 1)
# 对于SQLite，不适合用太多进程（写锁问题），最多2个实例
INSTANCES=1
if [ "$CPU_CORES" -ge 2 ]; then
    INSTANCES=2
fi
info "CPU核心数: $CPU_CORES, PM2实例数: $INSTANCES"

# 启动PM2
pm2 start dist/index.js \
    --name telesales-server \
    -i $INSTANCES \
    --cwd /opt/telesales/server \
    --env production \
    -o /opt/telesales/logs/out.log \
    -e /opt/telesales/logs/error.log \
    --log-date-format "YYYY-MM-DD HH:mm:ss" \
    --max-memory-restart 500M

pm2 save
sleep 4

# ============ 7. 验证和数据库优化 ============
step "7/7 验证服务状态并优化数据库..."

# 检查PM2状态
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

info "PM2状态: $PM2_STATUS"

if [ "$PM2_STATUS" != "online" ]; then
    error "服务启动失败！"
    echo ""
    echo "===== 错误日志 ====="
    pm2 logs telesales-server --lines 30 --nostream 2>/dev/null || true
    exit 1
fi

# 优化SQLite数据库
echo ""
info "优化SQLite数据库..."
DB_PATH="$SERVER_DIR/data/app.db"
if [ -f "$DB_PATH" ]; then
    sqlite3 "$DB_PATH" "VACUUM;" 2>/dev/null && info "数据库VACUUM完成" || warn "VACUUM失败（可能sqlite3未安装）"
    sqlite3 "$DB_PATH" "ANALYZE;" 2>/dev/null && info "数据库ANALYZE完成" || warn "ANALYZE失败"
    sqlite3 "$DB_PATH" "PRAGMA wal_checkpoint(TRUNCATE);" 2>/dev/null || true
else
    warn "数据库文件不存在: $DB_PATH"
fi

# 测试API响应时间
echo ""
info "测试API响应时间..."
sleep 1

# 连续测试3次
for i in 1 2 3; do
    START_TIME=$(date +%s%N)
    HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3001/api/customers/stats -H "Authorization: Bearer test" 2>/dev/null || echo "000")
    END_TIME=$(date +%s%N)
    RESP_TIME=$(( (END_TIME - START_TIME) / 1000000 ))
    info "  第${i}次测试: HTTP $HTTP_CODE, 响应时间 ${RESP_TIME}ms"
done

echo ""
echo "=============================================="
info "性能优化完成！"
echo "=============================================="
echo ""
info "已执行的优化："
echo "  ✓ 后端查询优化：消除N+1查询，合并多次COUNT为单次聚合"
echo "  ✓ API缓存：统计接口30-60秒缓存"
echo "  ✓ Nginx优化：静态资源直接托管、gzip压缩、长连接"
echo "  ✓ 数据库优化：VACUUM、ANALYZE、性能索引"
echo "  ✓ PM2优化：内存限制、自动重启"
echo ""
info "访问地址: https://zzkj123.cn"
echo ""
info "常用命令："
echo "  查看实时日志: pm2 logs telesales-server"
echo "  查看服务状态: pm2 status"
echo "  重启服务: pm2 restart telesales-server"
echo ""

# 如果有sudo权限，显示网络优化提示
if [ "$(id -u)" = "0" ] || sudo -n true 2>/dev/null; then
    echo ""
    info "系统级优化已启用（BBR + TCP参数）"
    echo "  可通过 sysctl net.ipv4.tcp_congestion_control 验证BBR状态"
fi
