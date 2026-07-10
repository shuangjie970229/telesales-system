#!/bin/bash
# ============================================================
#  电销系统 — 腾讯云一键部署脚本
#  在服务器上执行：bash deploy.sh
# ============================================================

set -e

APP_DIR="/opt/telesales"
LOG_DIR="$APP_DIR/logs"
NODE_VERSION="22"

echo "============================================"
echo "  电销系统部署脚本 (腾讯云)"
echo "============================================"

# ============ 1. 安装 Node.js ============
if ! command -v node &> /dev/null; then
    echo "[1/8] 安装 Node.js $NODE_VERSION ..."
    curl -fsSL https://deb.nodesource.com/setup_$NODE_VERSION.x | sudo -E bash -
    sudo apt-get install -y nodejs
else
    echo "[1/8] Node.js 已安装: $(node -v)"
fi

# ============ 2. 安装 Nginx ============
if ! command -v nginx &> /dev/null; then
    echo "[2/8] 安装 Nginx ..."
    sudo apt-get update && sudo apt-get install -y nginx
else
    echo "[2/8] Nginx 已安装"
fi

# ============ 3. 安装 PM2 ============
if ! command -v pm2 &> /dev/null; then
    echo "[3/8] 安装 PM2 ..."
    sudo npm install -g pm2
else
    echo "[3/8] PM2 已安装"
fi

# ============ 4. 创建应用目录 ============
echo "[4/8] 创建目录结构 ..."
sudo mkdir -p $APP_DIR/{server,client/dist,uploads,logs,ssl}
sudo chown -R $USER:$USER $APP_DIR

# ============ 5. 构建后端 ============
echo "[5/8] 构建后端 ..."
cd $APP_DIR/server
npm install
npm run build

# ============ 6. 构建前端 ============
echo "[6/8] 构建前端 ..."
cd $APP_DIR/client
npm install
npm run build

# ============ 7. 配置 PM2 开机自启 ============
echo "[7/8] 配置 PM2 ..."
cd $APP_DIR/server
pm2 start ecosystem.config.js || pm2 restart telesales-server
pm2 save
pm2 startup systemd -u $USER --hp /home/$USER

# ============ 8. 配置 Nginx ============
echo "[8/8] 配置 Nginx ..."
NGINX_CONF="$APP_DIR/nginx.conf"
if [ -f "$NGINX_CONF" ]; then
    sudo cp "$NGINX_CONF" /etc/nginx/sites-available/telesales
    sudo ln -sf /etc/nginx/sites-available/telesales /etc/nginx/sites-enabled/telesales
    sudo rm -f /etc/nginx/sites-enabled/default
    sudo nginx -t && sudo systemctl reload nginx
    echo "Nginx 配置完成"
else
    echo "[WARN] 未找到 nginx.conf，请手动配置 Nginx"
fi

echo ""
echo "============================================"
echo "  部署完成！"
echo "============================================"
echo ""
echo "后续步骤："
echo "  1. 上传 SSL 证书到 $APP_DIR/ssl/"
echo "  2. 修改 /etc/nginx/sites-available/telesales 中的域名"
echo "  3. 在腾讯云安全组开放 80/443 端口"
echo "  4. 完成域名 ICP 备案"
echo ""
echo "查看应用状态：pm2 status"
echo "查看日志：pm2 logs telesales-server"
echo ""
