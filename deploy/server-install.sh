#!/bin/bash
# ============================================================
#  服务器端一键部署脚本
#  在腾讯云网页终端中执行：
#  bash <(curl -fsSL https://raw.githubusercontent.com/USER/REPO/main/deploy/server-install.sh)
#
#  或手动下载后执行：
#  wget -O install.sh <URL> && bash install.sh
# ============================================================

set -e

APP_DIR="/opt/telesales"
DB_PATH="$APP_DIR/server/data/app.db"
CURRENT_USER=$(whoami)

echo "============================================"
echo "  电销系统 - 服务器端部署"
echo "  服务器: $(hostname)"
echo "  用户: $CURRENT_USER"
echo "============================================"

# ============ 1. 安装 Node.js ============
echo "[1/8] 安装 Node.js 22..."
if command -v node &> /dev/null; then
    echo "  Node.js 已安装: $(node -v)"
else
    curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
    sudo apt-get install -y nodejs sqlite3
    echo "  Node.js 安装完成: $(node -v)"
fi

# ============ 2. 安装 PM2 ============
echo "[2/8] 安装 PM2..."
if command -v pm2 &> /dev/null; then
    echo "  PM2 已安装"
else
    sudo npm install -g pm2
fi

# ============ 3. 安装 Nginx ============
echo "[3/8] 安装 Nginx..."
if command -v nginx &> /dev/null; then
    echo "  Nginx 已安装"
else
    sudo apt-get update && sudo apt-get install -y nginx
fi

# ============ 4. 创建目录 ============
echo "[4/8] 创建目录..."
sudo mkdir -p $APP_DIR/{server,client,deploy,logs,backups/snapshots}
sudo chown -R $CURRENT_USER:$CURRENT_USER $APP_DIR

# ============ 5. 克隆/更新代码 ============
echo "[5/8] 获取代码..."
cd $APP_DIR
if [ -d ".git" ]; then
    echo "  更新现有仓库..."
    git pull origin main 2>/dev/null || git pull origin master 2>/dev/null || echo "  [WARN] git pull 失败，使用现有代码"
else
    echo "  请输入 GitHub 仓库地址（按回车使用默认）："
    read -r REPO_URL
    if [ -z "$REPO_URL" ]; then
        echo "  [ERROR] 需要提供 GitHub 仓库地址"
        echo "  用法: bash install.sh <github-repo-url>"
        exit 1
    fi
    git clone "$REPO_URL" .
fi

# ============ 6. 构建后端 ============
echo "[6/8] 构建后端..."
cd $APP_DIR/server
npm install 2>&1 | tail -3
npm run build 2>&1 | tail -3

# ============ 7. 构建前端 ============
echo "[7/8] 构建前端..."
cd $APP_DIR/client
npm install 2>&1 | tail -3
npm run build 2>&1 | tail -3

# ============ 8. 启动应用 + 配置 Nginx ============
echo "[8/8] 启动应用..."
cp $APP_DIR/deploy/ecosystem.config.js $APP_DIR/server/
cd $APP_DIR/server
pm2 start ecosystem.config.js --update-env 2>/dev/null || pm2 restart telesales-server --update-env
pm2 save 2>/dev/null
pm2 startup systemd -u $CURRENT_USER --hp /home/$CURRENT_USER 2>/dev/null || true

# 配置 Nginx
echo "  配置 Nginx..."
NGINX_CONF="/etc/nginx/sites-available/telesales"
sudo cp $APP_DIR/deploy/nginx-http.conf $NGINX_CONF
sudo ln -sf $NGINX_CONF /etc/nginx/sites-enabled/telesales
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t 2>&1 && sudo systemctl reload nginx

# 健康检查
sleep 2
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3001/ 2>/dev/null || echo "000")
if [ "$HTTP_CODE" = "200" ] || [ "$HTTP_CODE" = "401" ]; then
    echo ""
    echo "============================================"
    echo "  部署成功！"
    echo "============================================"
    echo "  访问地址: http://$(curl -s ifconfig.me)"
    echo "  管理命令: pm2 status / pm2 logs"
    echo "============================================"
else
    echo "  [WARN] 应用可能未正常启动 (HTTP $HTTP_CODE)"
    echo "  检查日志: pm2 logs telesales-server"
fi
