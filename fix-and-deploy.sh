#!/bin/bash
# 完整的修复和部署脚本

set -e

echo "=========================================="
echo "前滩31智能培训平台 - 修复并部署"
echo "=========================================="

# 颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# 检查是否以 root 权限运行
if [ "$EUID" -ne 0 ]; then
    echo -e "${RED}请使用 sudo 运行此脚本${NC}"
    exit 1
fi

# 项目目录
PROJECT_DIR="/var/www/smarttrain"
BACKEND_DIR="$PROJECT_DIR/backend"
DIST_DIR="$PROJECT_DIR/dist"
CERTS_DIR="$BACKEND_DIR/certs"
NGINX_CONF="/etc/nginx/sites-available/smarttrain"
NGINX_ENABLED="/etc/nginx/sites-enabled/smarttrain"

echo -e "${YELLOW}步骤 1: 检查文件结构${NC}"

# 检查 dist 文件夹
if [ ! -d "$DIST_DIR" ]; then
    if [ -d "/mnt/data/smarttrain-260122-v1.2/dist" ]; then
        echo "复制 dist 文件夹..."
        cp -r /mnt/data/smarttrain-260122-v1.2/dist "$PROJECT_DIR/"
    else
        echo -e "${RED}错误: dist 文件夹不存在${NC}"
        exit 1
    fi
fi

# 检查 backend 文件夹
if [ ! -d "$BACKEND_DIR" ]; then
    if [ -d "/mnt/data/smarttrain-260122-v1.2/backend" ]; then
        echo "复制 backend 文件夹..."
        cp -r /mnt/data/smarttrain-260122-v1.2/backend "$PROJECT_DIR/"
    else
        echo -e "${RED}错误: backend 文件夹不存在${NC}"
        exit 1
    fi
fi

# 检查证书文件
if [ ! -f "$CERTS_DIR/newbund31.com.pem" ] || [ ! -f "$CERTS_DIR/newbund31.com.key" ]; then
    echo -e "${RED}错误: 证书文件不存在于 $CERTS_DIR${NC}"
    exit 1
fi

echo -e "${GREEN}文件结构检查通过${NC}"

echo -e "${YELLOW}步骤 2: 配置 Nginx${NC}"

# 创建 Nginx 配置文件
cat > $NGINX_CONF << 'EOF'
# Nginx 配置文件 - 前滩31智能培训平台

# HTTP 服务器 - 重定向到 HTTPS
server {
    listen 80;
    server_name learning.newbund31.com;
    return 301 https://$server_name$request_uri;
}

# HTTPS 服务器
server {
    listen 443 ssl http2;
    server_name learning.newbund31.com;

    # SSL 证书配置
    ssl_certificate /var/www/smarttrain/backend/certs/newbund31.com.pem;
    ssl_certificate_key /var/www/smarttrain/backend/certs/newbund31.com.key;

    # SSL 安全配置
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384;
    ssl_prefer_server_ciphers off;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 1d;

    # 日志配置
    access_log /var/log/nginx/smarttrain-access.log;
    error_log /var/log/nginx/smarttrain-error.log;

    # Gzip 压缩
    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_proxied expired no-cache no-store private auth;
    gzip_types
        text/plain
        text/css
        text/xml
        text/javascript
        application/javascript
        application/xml+rss
        application/json
        font/truetype
        font/opentype
        application/vnd.ms-fontobject
        image/svg+xml;

    # 前端静态文件目录
    root /var/www/smarttrain/dist;
    index index.html;

    # 缓存静态资源
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
        add_header X-Content-Type-Options nosniff;
    }

    # 处理前端路由（单页应用）
    location / {
        try_files $uri $uri/ /index.html;
        add_header Cache-Control "no-cache";
    }

    # API 代理 - 转发到后端 Node.js 服务
    location /api/ {
        proxy_pass https://localhost:8921;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
        proxy_buffering on;
        proxy_buffer_size 4k;
        proxy_buffers 8 4k;
    }

    # Socket.io 代理（WebSocket 支持）
    location /socket.io/ {
        proxy_pass https://localhost:8921;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_connect_timeout 7d;
        proxy_send_timeout 7d;
        proxy_read_timeout 7d;
    }

    # 上传文件代理
    location /uploads/ {
        proxy_pass https://localhost:8921;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        client_max_body_size 500M;
        proxy_request_buffering off;
        proxy_buffering off;
    }

    # 健康检查
    location /health {
        proxy_pass https://localhost:8921/health;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        access_log off;
    }

    # 安全响应头
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
}
EOF

# 创建软链接
rm -f $NGINX_ENABLED
ln -s $NGINX_CONF $NGINX_ENABLED

# 删除默认配置
rm -f /etc/nginx/sites-enabled/default

echo -e "${GREEN}Nginx 配置完成${NC}"

echo -e "${YELLOW}步骤 3: 测试 Nginx 配置${NC}"
nginx -t
if [ $? -eq 0 ]; then
    echo -e "${GREEN}Nginx 配置测试通过${NC}"
else
    echo -e "${RED}Nginx 配置测试失败${NC}"
    exit 1
fi

echo -e "${YELLOW}步骤 4: 重启 Nginx${NC}"
systemctl restart nginx
systemctl enable nginx
echo -e "${GREEN}Nginx 重启完成${NC}"

echo -e "${YELLOW}步骤 5: 检查后端服务${NC}"
if ! command -v pm2 &> /dev/null; then
    echo -e "${YELLOW}安装 PM2...${NC}"
    npm install -g pm2
fi

echo -e "${YELLOW}步骤 6: 安装后端依赖${NC}"
cd $BACKEND_DIR
npm install

echo ""
echo "=========================================="
echo -e "${GREEN}Nginx 部署完成！${NC}"
echo "=========================================="
echo ""
echo "项目目录: $PROJECT_DIR"
echo "前端目录: $DIST_DIR"
echo "后端目录: $BACKEND_DIR"
echo ""
echo "下一步: 启动后端服务"
echo "  cd $BACKEND_DIR"
echo "  pm2 start ecosystem-ts.config.js --env production"
echo ""
echo "访问地址:"
echo "  - HTTP:  http://learning.newbund31.com (自动重定向到 HTTPS)"
echo "  - HTTPS: https://learning.newbund31.com"
echo ""
echo "常用命令:"
echo "  - 查看 Nginx 状态: systemctl status nginx"
echo "  - 查看 Nginx 日志: tail -f /var/log/nginx/smarttrain-error.log"
echo "  - 查看后端日志: pm2 logs"
echo "=========================================="
