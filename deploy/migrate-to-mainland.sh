#!/bin/bash
# ============================================================
#  电销系统 - 大陆服务器一键部署脚本
#  在新的大陆服务器上执行
#  使用方法: bash migrate-to-mainland.sh
# ============================================================

set -e

INSTALL_DIR="/opt/telesales"
DOMAIN="zzkj123.cn"
NODE_VERSION="20"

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
echo "  电销系统 - 大陆服务器一键部署"
echo "  目标目录: $INSTALL_DIR"
echo "=============================================="
echo ""

# 检查是否为root
if [ "$(id -u)" != "0" ]; then
    error "请使用root或sudo执行此脚本"
    echo "  sudo bash $0"
    exit 1
fi

# ============ 1. 安装基础依赖 ============
step "1/8 安装系统依赖..."

# 检测系统类型
if [ -f /etc/debian_version ]; then
    # Debian/Ubuntu
    apt-get update -y
    apt-get install -y curl wget git nginx sqlite3 python3 build-essential
    info "Debian/Ubuntu依赖安装完成"
elif [ -f /etc/redhat-release ]; then
    # CentOS/RHEL
    yum install -y curl wget git nginx sqlite python3 gcc-c++ make
    info "CentOS/RHEL依赖安装完成"
else
    warn "未识别的系统，请手动安装 curl wget git nginx sqlite3"
fi

# ============ 2. 安装 Node.js ============
step "2/8 安装 Node.js $NODE_VERSION..."

if command -v node &> /dev/null; then
    NODE_VER=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
    if [ "$NODE_VER" -ge "18" ]; then
        info "Node.js已安装: $(node -v)"
    else
        warn "Node.js版本过低($(node -v))，需要v18+"
    fi
else
    info "安装Node.js..."
    curl -fsSL "https://deb.nodesource.com/setup_${NODE_VERSION}.x" | bash -
    apt-get install -y nodejs 2>/dev/null || {
        # 使用nvm安装
        curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash
        export NVM_DIR="$HOME/.nvm"
        [ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
        nvm install $NODE_VERSION
        nvm use $NODE_VERSION
    }
fi

# ============ 3. 安装 PM2 ============
step "3/8 安装PM2..."

if command -v pm2 &> /dev/null; then
    info "PM2已安装: $(pm2 -v)"
else
    npm install -g pm2
    info "PM2安装完成"
fi

# ============ 4. 创建目录 ============
step "4/8 创建目录结构..."

mkdir -p $INSTALL_DIR
mkdir -p $INSTALL_DIR/logs
mkdir -p $INSTALL_DIR/backups
mkdir -p /var/www/certbot

# ============ 5. 检查备份文件 ============
step "5/8 检查备份文件..."

BACKUP_FILE="/tmp/telesales_full_backup.tar.gz"

if [ -f "$BACKUP_FILE" ]; then
    info "找到备份文件，开始恢复..."
    
    cd $INSTALL_DIR
    tar xzf $BACKUP_FILE
    
    # 确保数据目录存在
    mkdir -p $INSTALL_DIR/server/data
    mkdir -p $INSTALL_DIR/server/uploads
    
    info "数据恢复完成"
else
    warn "未找到备份文件: $BACKUP_FILE"
    warn "请先从香港服务器传输备份文件到 /tmp/"
    warn ""
    warn "在香港服务器执行:"
    warn "  cd /opt/telesales && pm2 stop telesales-server"
    warn "  tar czf /tmp/telesales_full_backup.tar.gz --exclude='node_modules' --exclude='client/dist' --exclude='server/dist' server/data server/uploads deploy/ server/src client/src server/package.json server/package-lock.json server/tsconfig.json client/package.json client/package-lock.json client/vite.config.ts client/tsconfig.json client/index.html client/public"
    warn "  scp /tmp/telesales_full_backup.tar.gz root@本服务器IP:/tmp/"
    warn ""
    
    # 创建基础目录结构
    mkdir -p $INSTALL_DIR/server/src
    mkdir -p $INSTALL_DIR/server/data
    mkdir -p $INSTALL_DIR/server/uploads
    mkdir -p $INSTALL_DIR/client/src
    mkdir -p $INSTALL_DIR/client/public
    mkdir -p $INSTALL_DIR/deploy
    
    warn "请上传代码后重新运行此脚本"
fi

# ============ 6. 构建项目 ============
step "6/8 构建后端和前端..."

cd $INSTALL_DIR/server

if [ -f "package.json" ]; then
    info "安装后端依赖..."
    npm install --silent
    
    if [ -d "src" ]; then
        info "编译后端..."
        rm -rf dist
        npx tsc
        if [ -f "src/db/schema.sql" ]; then
            cp src/db/schema.sql dist/db/schema.sql
        fi
        info "后端编译完成"
    fi
else
    warn "server/package.json不存在，跳过后端构建"
fi

cd $INSTALL_DIR/client

if [ -f "package.json" ]; then
    info "安装前端依赖..."
    npm install --silent
    
    info "构建前端..."
    npm run build
    info "前端构建完成"
else
    warn "client/package.json不存在，跳过前端构建"
fi

# ============ 7. 配置Nginx ============
step "7/8 配置Nginx..."

if [ -f "$INSTALL_DIR/deploy/nginx.conf" ]; then
    cp $INSTALL_DIR/deploy/nginx.conf /etc/nginx/sites-available/telesales
    ln -sf /etc/nginx/sites-available/telesales /etc/nginx/sites-enabled/telesales
    rm -f /etc/nginx/sites-enabled/default
    
    if nginx -t 2>&1; then
        systemctl enable nginx
        systemctl restart nginx
        info "Nginx配置完成"
    else
        warn "Nginx配置测试失败，请检查"
    fi
else
    warn "Nginx配置文件不存在，使用默认配置"
fi

# ============ 8. 启动服务 ============
step "8/8 启动PM2服务..."

cd $INSTALL_DIR/server

if [ -f "dist/index.js" ]; then
    # 停止旧进程
    pm2 delete telesales-server 2>/dev/null || true
    sleep 1
    
    # 启动服务
    pm2 start dist/index.js \
        --name telesales-server \
        --cwd $INSTALL_DIR/server \
        --env production \
        -o $INSTALL_DIR/logs/out.log \
        -e $INSTALL_DIR/logs/error.log \
        --log-date-format "YYYY-MM-DD HH:mm:ss" \
        --max-memory-restart 500M
    
    pm2 save
    
    # 设置开机自启
    pm2 startup 2>/dev/null | tail -1 | bash 2>/dev/null || true
    
    sleep 3
    
    # 检查状态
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
    
    if [ "$PM2_STATUS" = "online" ]; then
        info "服务启动成功！"
        
        # 优化数据库
        if [ -f "data/app.db" ]; then
            sqlite3 data/app.db "VACUUM;" 2>/dev/null
            sqlite3 data/app.db "ANALYZE;" 2>/dev/null
            info "数据库优化完成"
        fi
    else
        error "服务启动失败，请检查日志:"
        pm2 logs telesales-server --lines 20 --nostream
    fi
else
    error "dist/index.js不存在，请先确保代码已上传并构建"
fi

# ============ 完成 ============
echo ""
echo "=============================================="
info "部署脚本执行完成！"
echo "=============================================="
echo ""
echo "  项目目录: $INSTALL_DIR"
echo "  日志目录: $INSTALL_DIR/logs"
echo ""
echo "  下一步操作："
echo ""
echo "  1. 如果还没备案，先完成ICP备案"
echo "     备案期间可以用 http://服务器IP 访问测试"
echo ""
echo "  2. 配置SSL证书（备案后）:"
echo "     sudo apt install certbot python3-certbot-nginx"
echo "     sudo certbot --nginx -d $DOMAIN -d www.$DOMAIN"
echo ""
echo "  3. 修改DNS解析指向本服务器IP"
echo ""
echo "  常用命令:"
echo "    查看状态: pm2 status"
echo "    查看日志: pm2 logs telesales-server"
echo "    重启服务: pm2 restart telesales-server"
echo "    停止服务: pm2 stop telesales-server"
echo ""
