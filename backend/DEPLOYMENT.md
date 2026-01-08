# 服务器部署文档

## 1. 系统要求

### 1.1 硬件要求

| 配置项 | 最低要求 | 推荐要求 |
|--------|----------|----------|
| CPU | 2核 | 4核 |
| 内存 | 4GB | 8GB |
| 存储 | 50GB | 100GB SSD |
| 网络 | 100Mbps | 1Gbps |

### 1.2 软件要求

| 软件 | 版本 |
|------|------|
| Node.js | >= 16.x |
| npm | >= 8.x |
| MySQL | >= 8.0 |
| Git | >= 2.0 |

## 2. 部署准备

### 2.1 环境检查

1. 检查Node.js版本：
   ```bash
   node -v
   ```

2. 检查npm版本：
   ```bash
   npm -v
   ```

3. 检查MySQL版本：
   ```bash
   mysql --version
   ```

### 2.2 数据库准备

1. 创建数据库：
   ```bash
   mysql -u root -p
   CREATE DATABASE smarttrain;
   CREATE USER 'smarttrain'@'localhost' IDENTIFIED BY 'your_password';
   GRANT ALL PRIVILEGES ON smarttrain.* TO 'smarttrain'@'localhost';
   FLUSH PRIVILEGES;
   EXIT;
   ```

2. 导入初始数据（如果有）：
   ```bash
   mysql -u smarttrain -p smarttrain < sql/init.sql
   ```

### 2.3 代码获取

1. 克隆代码仓库：
   ```bash
   git clone <repository-url>
   cd smarttrain-2512-v5/backend
   ```

2. 安装依赖：
   ```bash
   npm install
   ```

## 3. 环境配置

### 3.1 环境变量设置

1. 复制示例配置文件：
   ```bash
   cp .env.example .env
   ```

2. 编辑 `.env` 文件，配置环境变量：
   ```bash
   nano .env
   ```

3. 主要配置项说明：
   - `PORT`: HTTP服务器端口
   - `HTTPS_PORT`: HTTPS服务器端口
   - `NODE_ENV`: 运行环境（development/production）
   - `DB_*`: 数据库连接信息
   - `JWT_*`: JWT配置
   - `API_BASE_URL`: API基础URL
   - `MINIO_*`: MinIO配置

### 3.2 HTTPS配置

#### 3.2.1 开发环境

1. 生成自签名证书：
   ```bash
   mkdir -p certs
   openssl req -x509 -nodes -days 365 -newkey rsa:2048 -keyout certs/key.pem -out certs/cert.pem -subj "/C=US/ST=State/L=City/O=Organization/OU=Unit/CN=localhost"
   ```

#### 3.2.2 生产环境

1. 使用Let's Encrypt获取证书：
   ```bash
   sudo apt update
   sudo apt install certbot python3-certbot-nginx
   sudo certbot --nginx -d yourdomain.com
   ```

2. 配置证书自动续期：
   ```bash
   sudo crontab -e
   # 添加以下行
   0 3 * * * /usr/bin/certbot renew --quiet
   ```

## 4. 构建和启动

### 4.1 开发环境

1. 启动开发服务器：
   ```bash
   npm run dev
   ```

2. 服务器将同时启动：
   - HTTP: http://localhost:3002
   - HTTPS: https://localhost:3443

### 4.2 生产环境

1. 构建项目：
   ```bash
   npm run build
   ```

2. 启动生产服务器：
   ```bash
   npm run start:prod
   ```

3. 使用PM2管理进程：
   ```bash
   npm install -g pm2
   pm2 start dist/app.js --name smarttrain-backend
   pm2 startup
   pm2 save
   ```

4. PM2常用命令：
   ```bash
   pm2 status          # 查看进程状态
   pm2 logs            # 查看日志
   pm2 restart <name>  # 重启进程
   pm2 stop <name>     # 停止进程
   pm2 delete <name>   # 删除进程
   ```

## 5. 反向代理配置

### 5.1 Nginx配置

1. 安装Nginx：
   ```bash
   sudo apt update
   sudo apt install nginx
   ```

2. 创建Nginx配置文件：
   ```bash
   sudo nano /etc/nginx/sites-available/smarttrain
   ```

3. 添加以下配置：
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
       
       # SSL优化配置
       ssl_protocols TLSv1.2 TLSv1.3;
       ssl_prefer_server_ciphers off;
       ssl_ciphers "ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305:DHE-RSA-AES128-GCM-SHA256:DHE-RSA-AES256-GCM-SHA384";
       ssl_session_timeout 1d;
       ssl_session_cache shared:SSL:10m;
       ssl_session_tickets off;
       ssl_stapling on;
       ssl_stapling_verify on;
       
       location / {
           proxy_pass http://localhost:3002;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection 'upgrade';
           proxy_set_header Host $host;
           proxy_cache_bypass $http_upgrade;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
       }
       
       # 静态文件缓存
       location ~* \.(jpg|jpeg|png|gif|ico|css|js|pdf)$ {
           proxy_pass http://localhost:3002;
           expires 30d;
           add_header Cache-Control "public, max-age=2592000";
       }
   }
   ```

4. 启用配置：
   ```bash
   sudo ln -s /etc/nginx/sites-available/smarttrain /etc/nginx/sites-enabled/
   sudo nginx -t
   sudo systemctl restart nginx
   ```

### 5.2 Apache配置

1. 安装Apache：
   ```bash
   sudo apt update
   sudo apt install apache2
   ```

2. 启用必要模块：
   ```bash
   sudo a2enmod proxy proxy_http proxy_wstunnel ssl rewrite headers
   ```

3. 创建Apache配置文件：
   ```bash
   sudo nano /etc/apache2/sites-available/smarttrain.conf
   ```

4. 添加以下配置：
   ```apache
   <VirtualHost *:80>
       ServerName yourdomain.com
       Redirect permanent / https://yourdomain.com/
   </VirtualHost>

   <VirtualHost *:443>
       ServerName yourdomain.com
       
       SSLEngine on
       SSLCertificateFile /etc/letsencrypt/live/yourdomain.com/fullchain.pem
       SSLCertificateKeyFile /etc/letsencrypt/live/yourdomain.com/privkey.pem
       SSLCertificateChainFile /etc/letsencrypt/live/yourdomain.com/chain.pem
       
       ProxyPreserveHost On
       ProxyPass / http://localhost:3002/
       ProxyPassReverse / http://localhost:3002/
       
       RewriteEngine on
       RewriteCond %{HTTP:Upgrade} websocket [NC]
       RewriteCond %{HTTP:Connection} upgrade [NC]
       RewriteRule ^/?(.*) "ws://localhost:3002/$1" [P,L]
       
       RequestHeader set X-Forwarded-Proto "https"
       RequestHeader set X-Forwarded-SSL "on"
       
       # 静态文件缓存
       <FilesMatch "\.(jpg|jpeg|png|gif|ico|css|js|pdf)$">
           Header set Cache-Control "public, max-age=2592000"
       </FilesMatch>
   </VirtualHost>
   ```

5. 启用配置：
   ```bash
   sudo a2ensite smarttrain.conf
   sudo apache2ctl configtest
   sudo systemctl restart apache2
   ```

## 6. 安全性配置

### 6.1 防火墙设置

1. 配置UFW防火墙：
   ```bash
   sudo ufw allow 22/tcp
   sudo ufw allow 80/tcp
   sudo ufw allow 443/tcp
   sudo ufw enable
   sudo ufw status
   ```

2. 配置iptables：
   ```bash
   sudo iptables -A INPUT -p tcp --dport 22 -j ACCEPT
   sudo iptables -A INPUT -p tcp --dport 80 -j ACCEPT
   sudo iptables -A INPUT -p tcp --dport 443 -j ACCEPT
   sudo iptables -A INPUT -m state --state ESTABLISHED,RELATED -j ACCEPT
   sudo iptables -A INPUT -i lo -j ACCEPT
   sudo iptables -A INPUT -j DROP
   ```

### 6.2 系统安全加固

1. 禁用root远程登录：
   ```bash
   sudo nano /etc/ssh/sshd_config
   # 设置 PermitRootLogin no
   sudo systemctl restart sshd
   ```

2. 设置强密码策略：
   ```bash
   sudo apt install libpam-pwquality
   sudo nano /etc/security/pwquality.conf
   # 设置 minlen = 12
   # 设置 ucredit = -1
   # 设置 lcredit = -1
   # 设置 dcredit = -1
   # 设置 ocredit = -1
   ```

3. 定期更新系统：
   ```bash
   sudo apt update && sudo apt upgrade -y
   ```

## 7. 监控和日志

### 7.1 日志管理

1. 查看应用日志：
   ```bash
   # 使用PM2
   pm2 logs smarttrain-backend
   
   # 使用系统日志
   sudo journalctl -u smarttrain-backend.service
   ```

2. 配置日志轮转：
   ```bash
   sudo nano /etc/logrotate.d/smarttrain
   ```

   添加以下内容：
   ```
   /var/log/smarttrain/*.log {
       daily
       missingok
       rotate 30
       compress
       delaycompress
       notifempty
       create 0644 www-data www-data
       sharedscripts
       postrotate
           pm2 restart smarttrain-backend > /dev/null 2>&1 || true
       endscript
   }
   ```

### 7.2 性能监控

1. 安装监控工具：
   ```bash
   sudo apt install htop atop iotop
   ```

2. 使用Prometheus + Grafana监控：
   - 安装Prometheus：https://prometheus.io/docs/prometheus/latest/installation/
   - 安装Grafana：https://grafana.com/docs/grafana/latest/setup-grafana/installation/debian/
   - 配置Node.js指标导出：https://github.com/siimon/prom-client

### 7.3 警报配置

1. 配置邮件警报：
   ```bash
   sudo apt install postfix
   ```

2. 使用监控工具配置警报：
   - Grafana警报：https://grafana.com/docs/grafana/latest/alerting/
   - Prometheus Alertmanager：https://prometheus.io/docs/alerting/latest/alertmanager/

## 8. 备份和恢复

### 8.1 数据库备份

1. 创建备份脚本：
   ```bash
   nano backup.sh
   ```

   添加以下内容：
   ```bash
   #!/bin/bash
   DATE=$(date +%Y%m%d_%H%M%S)
   BACKUP_DIR="/mnt/backup/mysql"
   DB_NAME="smarttrain"
   DB_USER="smarttrain"
   
   mkdir -p $BACKUP_DIR
   mysqldump -u $DB_USER -p $DB_NAME > $BACKUP_DIR/$DB_NAME_$DATE.sql
   
   # 保留最近30天的备份
   find $BACKUP_DIR -name "$DB_NAME_*.sql" -mtime +30 -delete
   ```

2. 设置定时备份：
   ```bash
   chmod +x backup.sh
   sudo crontab -e
   # 添加以下行，每天凌晨2点备份
   0 2 * * * /path/to/backup.sh
   ```

### 8.2 代码和配置备份

1. 备份代码和配置：
   ```bash
   tar -czf smarttrain_backup_$(date +%Y%m%d).tar.gz /path/to/smarttrain-2512-v5/backend /etc/nginx/sites-available/smarttrain /etc/letsencrypt
   ```

2. 备份到远程服务器：
   ```bash
   rsync -avz /path/to/backup/ user@remote-server:/path/to/remote/backup/
   ```

### 8.3 恢复流程

1. 恢复数据库：
   ```bash
   mysql -u smarttrain -p smarttrain < /mnt/backup/mysql/smarttrain_20251212_020000.sql
   ```

2. 恢复代码和配置：
   ```bash
   tar -xzf smarttrain_backup_20251212.tar.gz -C /
   sudo systemctl restart nginx
   pm2 restart smarttrain-backend
   ```

## 9. 故障排查

### 9.1 常见问题

1. **服务器启动失败**：
   - 检查端口是否被占用：`lsof -i :3002`
   - 检查数据库连接：`mysql -u smarttrain -p -h localhost smarttrain`
   - 检查日志：`pm2 logs smarttrain-backend`

2. **HTTPS连接失败**：
   - 检查证书是否有效：`openssl x509 -in /etc/letsencrypt/live/yourdomain.com/fullchain.pem -text -noout`
   - 检查Nginx配置：`sudo nginx -t`
   - 检查防火墙设置：`sudo ufw status`

3. **数据库连接失败**：
   - 检查MySQL服务状态：`sudo systemctl status mysql`
   - 检查数据库凭证：`.env` 文件中的 DB_* 配置
   - 检查数据库权限：`SHOW GRANTS FOR 'smarttrain'@'localhost';`

4. **API响应缓慢**：
   - 检查服务器负载：`htop`
   - 检查数据库性能：`mysqladmin -u root -p status`
   - 检查慢查询日志：`sudo nano /etc/mysql/mysql.conf.d/mysqld.cnf`，启用 `slow_query_log = 1`

### 9.2 调试命令

| 命令 | 用途 |
|------|------|
| `pm2 logs` | 查看应用日志 |
| `nginx -t` | 测试Nginx配置 |
| `mysqladmin status` | 查看MySQL状态 |
| `lsof -i :3002` | 检查端口占用 |
| `curl -I https://yourdomain.com/health` | 测试HTTPS连接 |
| `openssl s_client -connect yourdomain.com:443` | 测试SSL证书 |

## 10. 版本更新

### 10.1 代码更新

1. 拉取最新代码：
   ```bash
   git pull origin main
   ```

2. 安装新依赖：
   ```bash
   npm install
   ```

3. 构建项目：
   ```bash
   npm run build
   ```

4. 重启服务器：
   ```bash
   pm2 restart smarttrain-backend
   ```

### 10.2 数据库迁移

1. 如果有数据库变更，运行迁移：
   ```bash
   npm run migrate
   ```

2. 手动迁移（如果需要）：
   ```bash
   mysql -u smarttrain -p smarttrain < sql/migration.sql
   ```

## 11. 最佳实践

### 11.1 安全性

1. 定期更新依赖：
   ```bash
   npm audit fix
   ```

2. 定期更换密钥和密码
3. 启用双因素认证
4. 限制服务器访问IP
5. 定期审查日志

### 11.2 性能优化

1. 使用CDN加速静态资源
2. 配置数据库索引
3. 优化查询语句
4. 使用缓存机制
5. 启用GZIP压缩

### 11.3 可靠性

1. 配置高可用方案
2. 定期测试备份和恢复流程
3. 制定灾难恢复计划
4. 定期进行负载测试
5. 监控关键指标

## 12. 技术支持

### 12.1 联系方式

- 开发团队：
- 运维团队：
- 紧急联系人：

### 12.2 文档资源

- 项目文档：
- API文档：
- 数据库文档：

## 13. 更新日志

| 日期 | 版本 | 更新内容 |
|------|------|----------|
| 2025-12-12 | 1.0 | 初始版本，包含HTTPS配置和部署指南 |
