#!/bin/bash
# ============================================================
# 服务器初始化脚本 - 在你的服务器上执行（非 TRAE 环境）
# 功能：安装 Nginx + certbot，申请 SSL 证书，配置反向代理
# ============================================================

set -e

DOMAIN="zzkj123.cn"
EMAIL="18703455523@qq.com"

echo "===== 1. 安装 Nginx 和 Certbot ====="
apt update -y
apt install -y nginx certbot python3-certbot-nginx

echo "===== 2. 关闭 3001 端口的外部访问 ====="
# 确保 3001 端口只对本机开放
ufw deny 3001 2>/dev/null || true
ufw allow 80/tcp 2>/dev/null || true
ufw allow 443/tcp 2>/dev/null || true
ufw allow 22/tcp 2>/dev/null || true

echo "===== 3. 创建 certbot 验证目录 ====="
mkdir -p /var/www/certbot

echo "===== 4. 先配置 HTTP-only Nginx（用于 certbot 验证） ====="
cat > /etc/nginx/conf.d/zzkj123.conf << 'EOF'
server {
    listen 80;
    server_name zzkj123.cn www.zzkj123.cn;
    
    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }
    
    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
EOF

nginx -t && systemctl reload nginx
echo "HTTP 配置已生效，可以先通过 http://zzkj123.cn 访问验证"

echo "===== 5. 申请 Let's Encrypt SSL 证书 ====="
echo "请确保域名 DNS 已解析到本服务器 IP，且 80 端口可外部访问"
read -p "按回车继续申请证书..." 

certbot --nginx -d ${DOMAIN} -d www.${DOMAIN} \
  --email ${EMAIL} \
  --agree-tos \
  --no-eff-email \
  --non-interactive

echo "===== 6. 证书申请成功，部署完整 Nginx 配置 ====="
# certbot 会自动修改 nginx 配置添加 SSL
# 这里我们用完整配置替换

cat > /etc/nginx/conf.d/zzkj123.conf << 'NGINXEOF'
# HTTP -> HTTPS 重定向
server {
    listen 80;
    server_name zzkj123.cn www.zzkj123.cn;
    
    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }
    
    location / {
        return 301 https://$host$request_uri;
    }
}

# HTTPS 主服务
server {
    listen 443 ssl http2;
    server_name zzkj123.cn www.zzkj123.cn;

    ssl_certificate     /etc/letsencrypt/live/zzkj123.cn/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/zzkj123.cn/privkey.pem;

    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 10m;

    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    client_max_body_size 50m;

    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml image/svg+xml;
    gzip_min_length 1000;

    location /uploads/ {
        proxy_pass http://127.0.0.1:3001;
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    location /api/ {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_connect_timeout 10s;
        proxy_send_timeout 30s;
        proxy_read_timeout 30s;
    }

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
NGINXEOF

nginx -t && systemctl reload nginx

echo "===== 7. 设置证书自动续期 ====="
# certbot 已自动创建定时任务，这里确认一下
systemctl status certbot.timer 2>/dev/null || echo "请手动添加 crontab: 0 3 * * * certbot renew --quiet"

echo ""
echo "===== 部署完成 ====="
echo "HTTPS 访问: https://zzkj123.cn"
echo "HTTP 自动重定向到 HTTPS"
echo "3001 端口仅本机可访问"
echo ""
echo "Cloudflare 配置建议:"
echo "  SSL/TLS 模式: Full (strict)"
echo "  Always Use HTTPS: 开启"
echo "  橙云代理: 可选（对大陆速度提升有限）"
