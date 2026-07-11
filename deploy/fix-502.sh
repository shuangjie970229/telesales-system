#!/bin/bash
# ============================================================
#  紧急修复脚本 - 解决502 Bad Gateway错误
#  在腾讯云服务器上执行: bash /opt/telesales/deploy/fix-502.sh
# ============================================================

set -e

PROJECT_DIR="/opt/telesales"
SERVER_DIR="$PROJECT_DIR/server"
DEPLOY_DIR="$PROJECT_DIR/deploy"

echo ""
echo "=============================================="
echo "  电销系统 - 502错误紧急修复脚本"
echo "=============================================="
echo ""

# ============ 颜色输出 ============
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

info() { echo -e "${GREEN}[INFO]${NC} $1"; }
warn() { echo -e "${YELLOW}[WARN]${NC} $1"; }
error() { echo -e "${RED}[ERROR]${NC} $1"; }

# ============ 1. 检查目录 ============
info "[1/8] 检查项目目录..."
if [ ! -d "$PROJECT_DIR" ]; then
    error "项目目录不存在: $PROJECT_DIR"
    error "请确认项目是否部署在正确位置"
    exit 1
fi
cd "$PROJECT_DIR"
info "  项目目录: $PROJECT_DIR"

# ============ 2. 检查PM2状态 ============
info "[2/8] 检查当前PM2进程状态..."
pm2 list 2>/dev/null || true
echo ""

# ============ 3. 停止并删除旧进程 ============
info "[3/8] 停止旧进程..."
pm2 delete telesales-server 2>/dev/null || true
pm2 delete all 2>/dev/null || true
sleep 1
info "  旧进程已停止"

# ============ 4. 备份数据库 ============
info "[4/8] 备份数据库..."
mkdir -p "$PROJECT_DIR/backups"
DB_PATH="$SERVER_DIR/data/app.db"
if [ -f "$DB_PATH" ]; then
    BACKUP_FILE="$PROJECT_DIR/backups/pre_fix_$(date +%Y%m%d_%H%M%S).db"
    cp "$DB_PATH" "$BACKUP_FILE"
    info "  数据库已备份到: $BACKUP_FILE"
else
    warn "  数据库文件不存在，跳过备份"
fi

# ============ 5. 清理并重新编译后端 ============
info "[5/8] 清理并重新编译后端..."
cd "$SERVER_DIR"

# 清理旧的编译文件
rm -rf dist
info "  已清理旧的dist目录"

# 安装依赖
info "  安装依赖..."
npm install 2>&1 | tail -5

# 编译TypeScript
info "  编译TypeScript..."
npx tsc
if [ ! -f "dist/index.js" ]; then
    error "编译失败！dist/index.js 不存在"
    error "请检查TypeScript代码是否有错误"
    exit 1
fi
info "  TypeScript编译成功"

# 复制schema.sql
if [ -f "src/db/schema.sql" ]; then
    cp src/db/schema.sql dist/db/schema.sql
    info "  已复制schema.sql到dist/db/"
fi

# 验证迁移代码
if grep -q "allMigrations" dist/db/index.js; then
    info "  数据库迁移代码已包含"
else
    warn "  警告: 迁移代码未在编译文件中找到"
fi

# ============ 6. 构建前端 ============
info "[6/8] 构建前端..."
cd "$PROJECT_DIR/client"
npm install 2>&1 | tail -5
npm run build 2>&1 | tail -5
info "  前端构建完成"

# ============ 7. 使用正确配置启动PM2 ============
info "[7/8] 使用正确配置启动服务..."
cd "$SERVER_DIR"
mkdir -p "$PROJECT_DIR/logs"

# 使用绝对路径启动，确保不依赖cwd
pm2 start /opt/telesales/server/dist/index.js \
    --name telesales-server \
    --cwd /opt/telesales/server \
    --env production \
    -o /opt/telesales/logs/out.log \
    -e /opt/telesales/logs/error.log \
    --log-date-format "YYYY-MM-DD HH:mm:ss"

pm2 save
sleep 3

# ============ 8. 健康检查 ============
info "[8/8] 健康检查..."
echo ""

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
echo ""

if [ "$PM2_STATUS" != "online" ]; then
    error "服务启动失败！"
    echo ""
    echo "===== 最近错误日志 ====="
    pm2 logs telesales-server --lines 30 --nostream 2>/dev/null || true
    echo ""
    echo "===== 检查端口占用 ====="
    netstat -tlnp 2>/dev/null | grep 3001 || ss -tlnp 2>/dev/null | grep 3001 || echo "端口3001未被监听"
    echo ""
    error "请根据上面的错误日志排查问题"
    exit 1
fi

# 测试HTTP响应
sleep 2
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3001/ 2>/dev/null || echo "000")
info "后端HTTP状态码: $HTTP_CODE"

if [ "$HTTP_CODE" = "200" ] || [ "$HTTP_CODE" = "401" ]; then
    echo ""
    info "=============================================="
    info "  修复成功！服务已正常运行"
    info "=============================================="
    echo ""
    info "网站地址: https://zzkj123.cn"
    info ""
    info "常用命令:"
    info "  查看日志: pm2 logs telesales-server"
    info "  重启服务: pm2 restart telesales-server"
    info "  停止服务: pm2 stop telesales-server"
    echo ""
else
    warn "服务已启动但HTTP响应异常 ($HTTP_CODE)"
    echo ""
    echo "===== 最近日志 ====="
    pm2 logs telesales-server --lines 20 --nostream 2>/dev/null || true
fi

# 检查Nginx
echo ""
info "检查Nginx状态..."
if nginx -t 2>/dev/null; then
    nginx -s reload 2>/dev/null && info "Nginx已重载" || warn "Nginx重载失败"
else
    warn "Nginx配置有问题，请检查"
fi

echo ""
info "修复脚本执行完成"
echo ""
