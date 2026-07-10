#!/bin/bash
# ============================================================
#  从 TRAE 一键部署到远程服务器（前后端 + Nginx）
#  在 TRAE 终端执行：bash deploy/deploy-from-trae.sh
# ============================================================

# ===== 配置区（按实际情况修改）=====
SERVER_IP="your-server-ip"          # ← 服务器 IP
SERVER_USER="ubuntu"                 # ← SSH 用户名
SSH_PORT="22"                        # ← SSH 端口
APP_DIR="/opt/telesales"             # ← 服务器部署目录
DOMAIN=""                            # ← 域名（没有就留空，用 IP 访问）
# ===================================

set -e

LOCAL_DIR="$(cd "$(dirname "$0")/.." && pwd)"
echo "============================================"
echo "  从 TRAE 部署到远程服务器"
echo "  服务器: $SERVER_USER@$SERVER_IP:$SSH_PORT"
echo "  域名: ${DOMAIN:-（未配置，用 IP 访问）}"
echo "  本地路径: $LOCAL_DIR"
echo "============================================"

# ============ 1. 检查 SSH 连接 ============
echo "[1/6] 检查 SSH 连接..."
if ! ssh -p $SSH_PORT -o ConnectTimeout=5 "$SERVER_USER@$SERVER_IP" "echo ok" &>/dev/null; then
    echo "  [ERROR] 无法连接服务器，请检查 IP/端口/密钥配置"
    exit 1
fi
echo "  SSH 连接正常"

# ============ 2. 打包代码（排除数据文件）============
echo "[2/6] 打包代码..."
TAR_FILE="/tmp/telesales_deploy_$(date +%s).tar.gz"
cd "$LOCAL_DIR"
tar czf "$TAR_FILE" \
    --exclude='node_modules' \
    --exclude='.git' \
    --exclude='server/data' \
    --exclude='server/uploads' \
    --exclude='server/dist' \
    --exclude='client/dist' \
    --exclude='*.log' \
    server/ client/ deploy/
echo "  打包完成: $(du -h "$TAR_FILE" | cut -f1)"

# ============ 3. 上传到服务器 ============
echo "[3/6] 上传代码到服务器..."
ssh -p $SSH_PORT "$SERVER_USER@$SERVER_IP" "sudo mkdir -p $APP_DIR && sudo chown $SERVER_USER:$SERVER_USER $APP_DIR"
scp -P $SSH_PORT "$TAR_FILE" "$SERVER_USER@$SERVER_IP:/tmp/telesales_deploy.tar.gz"
echo "  上传完成"

# ============ 4. 远程执行部署 ============
echo "[4/6] 远程构建并启动..."
ssh -p $SSH_PORT "$SERVER_USER@$SERVER_IP" bash << REMOTE_SCRIPT
set -e
APP_DIR="$APP_DIR"
DOMAIN="$DOMAIN"

# 解压代码
cd \$APP_DIR
tar xzf /tmp/telesales_deploy.tar.gz
rm -f /tmp/telesales_deploy.tar.gz

# 安装 Node.js（首次部署）
if ! command -v node &> /dev/null; then
    echo "  安装 Node.js 22..."
    curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
    sudo apt-get install -y nodejs sqlite3
fi

# 安装 PM2
if ! command -v pm2 &> /dev/null; then
    sudo npm install -g pm2
fi

# 安装 Nginx
if ! command -v nginx &> /dev/null; then
    sudo apt-get update && sudo apt-get install -y nginx
fi

# 构建后端
echo "  构建后端..."
cd \$APP_DIR/server
npm install 2>&1 | tail -3
npm run build 2>&1 | tail -3

# 构建前端
echo "  构建前端..."
cd \$APP_DIR/client
npm install 2>&1 | tail -3
npm run build 2>&1 | tail -3

# 复制 PM2 配置
cp \$APP_DIR/deploy/ecosystem.config.js \$APP_DIR/server/

# 启动/重启应用
cd \$APP_DIR/server
pm2 start ecosystem.config.js --update-env 2>/dev/null || pm2 restart telesales-server --update-env
pm2 save 2>/dev/null
pm2 startup systemd -u $SERVER_USER --hp /home/$SERVER_USER 2>/dev/null || true

# ============ 配置 Nginx ============
echo "  配置 Nginx..."
NGINX_CONF="/etc/nginx/sites-available/telesales"

if [ -n "\$DOMAIN" ]; then
    # 有域名：用 HTTPS 配置
    echo "  使用域名配置: \$DOMAIN"

    # 检查 SSL 证书是否存在
    if [ -f "/etc/nginx/ssl/telesales.crt" ] && [ -f "/etc/nginx/ssl/telesales.key" ]; then
        echo "  SSL 证书已存在，使用 HTTPS 配置"
        sudo tee \$NGINX_CONF > /dev/null << 'NGINX_EOF'
server {
    listen 80;
    server_name DOMAIN_PLACEHOLDER;
    return 301 https://\$host\$request_uri;
}
server {
    listen 443 ssl http2;
    server_name DOMAIN_PLACEHOLDER;

    ssl_certificate     /etc/nginx/ssl/telesales.crt;
    ssl_certificate_key /etc/nginx/ssl/telesales.key;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_ciphers         HIGH:!aNULL:!MD5;
    ssl_session_cache   shared:SSL:10m;
    ssl_session_timeout 10m;

    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    client_max_body_size 50m;

    location /uploads/ {
        alias /opt/telesales/server/uploads/;
        expires 30d;
        add_header Cache-Control "public";
    }

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
        proxy_read_timeout 60s;
        proxy_send_timeout 60s;
    }

    location ~* \\.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)\$ {
        proxy_pass http://127.0.0.1:3001;
        proxy_cache_valid 200 1y;
        add_header Cache-Control "public, immutable";
    }
}
NGINX_EOF
        # 替换域名占位符
        sudo sed -i "s/DOMAIN_PLACEHOLDER/\$DOMAIN/g" \$NGINX_CONF
    else
        echo "  [WARN] SSL 证书不存在，先用 HTTP 配置"
        echo "  后续上传证书后重新部署即可自动切换 HTTPS"
        sudo tee \$NGINX_CONF > /dev/null << 'NGINX_EOF'
server {
    listen 80;
    server_name DOMAIN_PLACEHOLDER;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    client_max_body_size 50m;

    location /uploads/ {
        alias /opt/telesales/server/uploads/;
        expires 30d;
    }

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 60s;
        proxy_send_timeout 60s;
    }

    location ~* \\.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)\$ {
        proxy_pass http://127.0.0.1:3001;
        proxy_cache_valid 200 1y;
        add_header Cache-Control "public, immutable";
    }
}
NGINX_EOF
        sudo sed -i "s/DOMAIN_PLACEHOLDER/\$DOMAIN/g" \$NGINX_CONF
    fi
else
    # 无域名：用 IP 访问的 HTTP 配置
    echo "  使用 IP 配置（无域名）"
    sudo cp \$APP_DIR/deploy/nginx-http.conf \$NGINX_CONF
fi

# 启用站点
sudo ln -sf \$NGINX_CONF /etc/nginx/sites-enabled/telesales
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t 2>&1 && sudo systemctl reload nginx
echo "  Nginx 配置完成"

# 健康检查
sleep 2
HTTP_CODE=\$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3001/ 2>/dev/null || echo "000")
if [ "\$HTTP_CODE" = "200" ] || [ "\$HTTP_CODE" = "401" ]; then
    echo "  应用启动成功 (HTTP \$HTTP_CODE)"
else
    echo "  [WARN] 应用可能未正常启动 (HTTP \$HTTP_CODE)，检查日志: pm2 logs"
fi
REMOTE_SCRIPT

# ============ 5. 清理本地临时文件 ============
echo "[5/6] 清理临时文件..."
rm -f "$TAR_FILE"

# ============ 6. 完成提示 ============
echo "[6/6] 完成"
echo ""
echo "============================================"
echo "  部署完成！"
echo "============================================"
if [ -n "$DOMAIN" ]; then
    echo "  访问地址: http://$DOMAIN"
    echo "  （上传 SSL 证书后重新部署即可启用 HTTPS）"
else
    echo "  访问地址: http://$SERVER_IP"
fi
echo ""
echo "后续更新代码只需在 TRAE 中执行:"
echo "  bash deploy/hot-update-from-trae.sh"
echo ""
echo "服务器上查看状态:"
echo "  ssh -p $SSH_PORT $SERVER_USER@$SERVER_IP"
echo "  pm2 status"
echo "  pm2 logs telesales-server"
echo ""
