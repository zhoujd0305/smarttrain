# 前滩31智能培训平台 - 服务器部署指南

## 一、准备工作

### 1. 服务器要求
- **操作系统**: Ubuntu 20.04/22.04 LTS 或 CentOS 7/8
- **内存**: 建议 2GB 以上
- **域名**: 已解析到服务器IP (learning.newbund31.com)
- **证书**: SSL 证书文件 (newbund31.com.pem 和 newbund31.com.key)

### 2. 本地准备
确保以下文件已准备好：
- `dist/` 文件夹（前端编译后的静态文件）
- `backend/` 文件夹（后端代码）
- `nginx.conf`（Nginx 配置文件）
- `deploy.sh`（部署脚本）

---

## 二、上传文件到服务器

### 方法1：使用 SCP 命令

```bash
# 压缩本地文件
cd /mnt/data/smarttrain-260122-v1.2
tar -czvf smarttrain-deploy.tar.gz dist backend nginx.conf deploy.sh

# 上传到服务器（替换 your-server-ip 为你的服务器IP）
scp smarttrain-deploy.tar.gz root@your-server-ip:/tmp/

# 登录服务器解压
ssh root@your-server-ip
cd /tmp
tar -xzvf smarttrain-deploy.tar.gz
```

### 方法2：使用 Git

```bash
# 在服务器上克隆代码
git clone <your-repo-url> /var/www/smarttrain
cd /var/www/smarttrain

# 本地编译后上传 dist 文件夹
scp -r dist root@your-server-ip:/var/www/smarttrain/
```

---

## 三、服务器部署步骤

### 步骤1：登录服务器

```bash
ssh root@your-server-ip
```

### 步骤2：创建项目目录

```bash
mkdir -p /var/www/smarttrain
mkdir -p /var/log/nginx
```

### 步骤3：移动文件到正确位置

```bash
# 移动前端文件
mv /tmp/dist /var/www/smarttrain/

# 移动后端文件
mv /tmp/backend /var/www/smarttrain/

# 确保证书文件存在
ls -la /var/www/smarttrain/backend/certs/
# 应该看到: newbund31.com.pem 和 newbund31.com.key
```

### 步骤4：安装 Nginx

```bash
# Ubuntu/Debian
apt update
apt install -y nginx

# CentOS/RHEL
yum install -y epel-release
yum install -y nginx
```

### 步骤5：配置 Nginx

```bash
# 复制配置文件
cp /tmp/nginx.conf /etc/nginx/sites-available/smarttrain

# 创建软链接（Ubuntu/Debian）
ln -sf /etc/nginx/sites-available/smarttrain /etc/nginx/sites-enabled/

# 删除默认配置（可选）
rm -f /etc/nginx/sites-enabled/default

# CentOS/RHEL 配置路径不同
# cp /tmp/nginx.conf /etc/nginx/conf.d/smarttrain.conf
```

### 步骤6：测试 Nginx 配置

```bash
nginx -t
```

如果显示以下信息，说明配置正确：
```
nginx: the configuration file /etc/nginx/nginx.conf syntax is ok
nginx: configuration file /etc/nginx/nginx.conf test is successful
```

### 步骤7：启动 Nginx

```bash
systemctl restart nginx
systemctl enable nginx
systemctl status nginx
```

---

## 四、后端服务部署

### 步骤1：安装 Node.js 和 PM2

```bash
# 安装 Node.js (使用 NodeSource)
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs

# 验证安装
node -v  # 应显示 v20.x.x
npm -v   # 应显示 10.x.x

# 安装 PM2
npm install -g pm2
```

### 步骤2：安装后端依赖

```bash
cd /var/www/smarttrain/backend
npm install
```

### 步骤3：配置环境变量

```bash
# 创建 .env 文件
cat > .env << 'EOF'
NODE_ENV=production
PORT=3002
HTTPS_PORT=8921
DB_HOST=localhost
DB_PORT=3306
DB_NAME=smarttrain
DB_USER=your_db_user
DB_PASSWORD=your_db_password
JWT_SECRET=your_jwt_secret
GEMINI_API_KEY=your_gemini_api_key
EOF
```

### 步骤4：使用 PM2 启动后端

```bash
# 启动服务
pm2 start ecosystem-ts.config.js --env production

# 查看状态
pm2 status

# 查看日志
pm2 logs

# 保存 PM2 配置
pm2 save
pm2 startup
```

---

## 五、防火墙配置

```bash
# Ubuntu/Debian (UFW)
ufw allow 'Nginx Full'
ufw allow 8921/tcp  # 后端 API 端口（内部使用）
ufw enable

# CentOS/RHEL (firewalld)
firewall-cmd --permanent --add-service=http
firewall-cmd --permanent --add-service=https
firewall-cmd --reload
```

---

## 六、验证部署

### 1. 检查 Nginx

```bash
# 查看 Nginx 状态
systemctl status nginx

# 查看 Nginx 错误日志
tail -f /var/log/nginx/smarttrain-error.log

# 查看 Nginx 访问日志
tail -f /var/log/nginx/smarttrain-access.log
```

### 2. 检查后端服务

```bash
# 查看 PM2 状态
pm2 status

# 查看后端日志
pm2 logs smarttrain-backend

# 测试 API 健康检查
curl https://localhost:8921/health -k
```

### 3. 浏览器访问

打开浏览器访问：
- **网站**: https://learning.newbund31.com
- **API 测试**: https://learning.newbund31.com/api/users/health

---

## 七、常见问题

### 问题1：Nginx 启动失败

```bash
# 检查配置文件语法
nginx -t

# 查看详细错误
journalctl -xeu nginx

# 检查端口占用
netstat -tlnp | grep 80
netstat -tlnp | grep 443
```

### 问题2：后端无法连接

```bash
# 检查后端是否运行
pm2 status

# 检查端口监听
netstat -tlnp | grep 8921

# 测试本地连接
curl https://localhost:8921/health -k
```

### 问题3：证书错误

```bash
# 检查证书文件
openssl x509 -in /var/www/smarttrain/backend/certs/newbund31.com.pem -text -noout

# 检查证书权限
chmod 644 /var/www/smarttrain/backend/certs/newbund31.com.pem
chmod 600 /var/www/smarttrain/backend/certs/newbund31.com.key
```

### 问题4：权限问题

```bash
# 修复文件权限
chown -R www-data:www-data /var/www/smarttrain/dist
chown -R root:root /var/www/smarttrain/backend

# CentOS
chown -R nginx:nginx /var/www/smarttrain/dist
```

---

## 八、更新部署

### 更新前端

```bash
# 本地重新编译
npm run build

# 上传到服务器
scp -r dist root@your-server-ip:/var/www/smarttrain/

# 无需重启 Nginx，直接生效
```

### 更新后端

```bash
# 登录服务器
ssh root@your-server-ip

# 进入后端目录
cd /var/www/smarttrain/backend

# 拉取最新代码（如果使用 Git）
git pull

# 或者重新上传代码

# 安装依赖
npm install

# 重启服务
pm2 restart smarttrain-backend

# 查看日志
pm2 logs
```

---

## 九、备份建议

```bash
# 备份脚本
#!/bin/bash
BACKUP_DIR="/backup/smarttrain/$(date +%Y%m%d_%H%M%S)"
mkdir -p $BACKUP_DIR

# 备份后端代码
cp -r /var/www/smarttrain/backend $BACKUP_DIR/

# 备份前端
cp -r /var/www/smarttrain/dist $BACKUP_DIR/

# 备份 Nginx 配置
cp /etc/nginx/sites-available/smarttrain $BACKUP_DIR/

# 备份数据库（需要安装 mysql-client）
mysqldump -u root -p smarttrain > $BACKUP_DIR/database.sql

echo "备份完成: $BACKUP_DIR"
```

---

## 十、联系支持

如果遇到问题，请检查以下日志：
1. Nginx 错误日志: `/var/log/nginx/smarttrain-error.log`
2. 后端应用日志: `pm2 logs`
3. 系统日志: `journalctl -xe`
