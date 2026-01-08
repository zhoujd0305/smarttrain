# 服务器配置文档

## 1. 环境变量配置

### 1.1 基本配置

| 变量名 | 描述 | 默认值 | 示例值 |
|--------|------|--------|--------|
| PORT | HTTP服务器端口 | 3002 | 3002 |
| HTTPS_PORT | HTTPS服务器端口 | 3443 | 3443 |
| NODE_ENV | 运行环境 | development | production |

### 1.2 数据库配置

| 变量名 | 描述 | 默认值 | 示例值 |
|--------|------|--------|--------|
| DB_HOST | 数据库主机 | localhost | localhost |
| DB_PORT | 数据库端口 | 3306 | 3306 |
| DB_NAME | 数据库名称 | smarttrain | smarttrain |
| DB_USER | 数据库用户名 | root | root |
| DB_PASSWORD | 数据库密码 | - | your_password |

### 1.3 JWT配置

| 变量名 | 描述 | 默认值 | 示例值 |
|--------|------|--------|--------|
| JWT_SECRET | JWT密钥 | your_jwt_secret_key | your_secure_jwt_secret |
| JWT_EXPIRES_IN | JWT过期时间 | 7d | 30d |

### 1.4 API配置

| 变量名 | 描述 | 默认值 | 示例值 |
|--------|------|--------|--------|
| API_BASE_URL | API基础URL | https://localhost:3443 | https://yourdomain.com |

### 1.5 MinIO配置

| 变量名 | 描述 | 默认值 | 示例值 |
|--------|------|--------|--------|
| MINIO_ENDPOINT | MinIO端点 | localhost | localhost |
| MINIO_PORT | MinIO端口 | 9000 | 9000 |
| MINIO_ACCESS_KEY | MinIO访问密钥 | minioadmin | your_access_key |
| MINIO_SECRET_KEY | MinIO密钥 | minioadmin | your_secret_key |
| MINIO_BUCKET | MinIO存储桶 | smarttrain | your_bucket |
| MINIO_USE_SSL | 是否使用SSL | false | true |
| MINIO_REGION | MinIO区域 | us-east-1 | us-east-1 |

## 2. HTTPS配置

### 2.1 开发环境配置

#### 2.1.1 生成自签名证书

```bash
mkdir -p certs
openssl req -x509 -nodes -days 365 -newkey rsa:2048 -keyout certs/key.pem -out certs/cert.pem -subj "/C=US/ST=State/L=City/O=Organization/OU=Unit/CN=localhost"
```

#### 2.1.2 配置服务器

服务器代码已配置为自动检测环境，并在开发环境中同时启动HTTP和HTTPS服务器：

- HTTP服务器运行在PORT配置的端口上
- HTTPS服务器运行在HTTPS_PORT配置的端口上

### 2.2 生产环境配置

在生产环境中，建议使用：

1. **Let's Encrypt** 获取免费SSL证书
2. **Nginx** 或 **Apache** 作为反向代理
3. 配置证书自动续期

#### 2.2.1 使用Let's Encrypt获取证书

```bash
sudo apt update
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d yourdomain.com
```

#### 2.2.2 配置Nginx反向代理

```nginx
server {
    listen 80;
    server_name yourdomain.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name yourdomain.com;
    
    ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;
    ssl_trusted_certificate /etc/letsencrypt/live/yourdomain.com/chain.pem;
    
    location / {
        proxy_pass http://localhost:3002;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

## 3. 安全性配置

### 3.1 Helmet安全头

服务器使用Helmet中间件配置了以下安全头：

- **Content-Security-Policy (CSP)**：限制资源来源
- **Strict-Transport-Security (HSTS)**：强制使用HTTPS
- **X-Content-Type-Options**：防止MIME类型嗅探
- **X-Frame-Options**：防止点击劫持
- **X-XSS-Protection**：防止XSS攻击
- **Referrer-Policy**：控制Referrer头

### 3.2 CORS配置

CORS配置限制允许的来源，默认允许：

- http://localhost:3000
- https://localhost:3000
- http://localhost:3002
- https://localhost:3002
- http://localhost:3443
- https://localhost:3443

### 3.3 速率限制

服务器配置了速率限制，默认：

- 窗口大小：15分钟
- 每个IP的最大请求数：100

## 4. 性能优化

### 4.1 响应压缩

服务器使用`compression`中间件启用了响应压缩，减少了传输数据大小，提高了传输速度。

### 4.2 静态文件服务

静态文件从`uploads`目录提供，配置了适当的缓存策略。

## 5. 证书管理

### 5.1 证书存储

- 开发环境：`/certs/`目录
- 生产环境：建议存储在`/etc/ssl/certs/`或Let's Encrypt默认目录

### 5.2 证书备份

定期备份证书文件，建议：

1. 将证书备份到安全的位置
2. 加密存储备份文件
3. 建立证书更新的监控机制

### 5.3 证书自动续期

对于Let's Encrypt证书，配置自动续期：

```bash
sudo certbot renew --dry-run
```

并设置cron作业：

```bash
sudo crontab -e
# 添加以下行
0 3 * * * /usr/bin/certbot renew --quiet
```

## 6. 部署建议

### 6.1 开发环境

1. 确保Node.js和npm已安装
2. 安装依赖：`npm install`
3. 生成自签名证书（参见2.1.1）
4. 启动开发服务器：`npm run dev`

### 6.2 生产环境

1. 使用PM2或Forever管理进程
2. 配置反向代理（Nginx/Apache）
3. 设置环境变量
4. 配置日志管理
5. 启用监控和警报

### 6.3 PM2配置示例

```bash
npm install -g pm2
pm run build
pm run start:prod
pm2 startup
pm2 save
```

## 7. 监控和维护

### 7.1 日志管理

建议使用日志管理工具，如：

- Winston
- Bunyan
- ELK Stack

### 7.2 性能监控

建议监控：

- 服务器CPU和内存使用情况
- 数据库性能
- API响应时间
- 错误率

### 7.3 定期维护

1. 更新依赖包
2. 检查证书有效期
3. 优化数据库
4. 备份数据
5. 审查安全日志

## 8. 故障排查

### 8.1 常见问题

1. **HTTPS连接失败**：
   - 检查证书是否有效
   - 确认HTTPS端口是否开放
   - 检查防火墙设置

2. **数据库连接失败**：
   - 确认数据库服务是否运行
   - 检查数据库凭证是否正确
   - 确认数据库主机和端口是否可访问

3. **API调用失败**：
   - 检查CORS配置
   - 确认API_BASE_URL是否正确
   - 检查网络连接

### 8.2 调试命令

```bash
# 检查服务器日志
npm run dev

# 测试HTTP连接
curl -I http://localhost:3002/health

# 测试HTTPS连接
curl -k -I https://localhost:3443/health

# 检查证书信息
openssl x509 -in certs/cert.pem -text -noout
```

## 9. 更新日志

| 日期 | 版本 | 更新内容 |
|------|------|----------|
| 2025-12-12 | 1.0 | 初始版本，包含HTTPS配置和安全性增强 |
