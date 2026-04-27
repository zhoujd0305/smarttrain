# 智能培训平台部署指南

## 域名配置

- **主域名**: `learning.newbund31.com`
- **证书**: 通配符证书 `*.newbund31.com`

---

## 快速部署

### 1. 服务器准备

确保你的服务器满足以下条件：

- **操作系统**: Ubuntu 20.04+ / CentOS 7+
- **Node.js**: 16.x 或更高版本
- **PostgreSQL**: 14.x 或更高版本
- **Nginx**: 已安装
- **PM2**: 用于进程管理（脚本会自动安装）

### 2. DNS配置

在域名服务商处添加A记录：

```
类型: A
主机: learning
值: 你的服务器公网IP
```

### 3. 上传项目

将项目代码上传到服务器：

```bash
# 本地执行
scp -r /path/to/smarttrain root@your-server-ip:/opt/
```

### 4. 运行部署脚本

```bash
# 登录服务器
cd /opt/smarttrain

# 给脚本执行权限
chmod +x deploy.sh

# 运行部署脚本
sudo ./deploy.sh
```

脚本会自动完成：
- ✅ 安装依赖（Nginx、PM2）
- ✅ 部署SSL证书
- ✅ 构建前端项目
- ✅ 部署后端服务
- ✅ 配置Nginx反向代理
- ✅ 启动后端服务
- ✅ 配置防火墙

### 5. 配置环境变量

部署完成后，编辑后端环境变量：

```bash
sudo nano /var/www/smarttrain/backend/.env
```

修改以下配置：

```bash
# 数据库密码
DB_PASSWORD=你的实际数据库密码

# JWT密钥（生产环境必须修改）
JWT_SECRET=your_random_secret_key_here

# API密钥
GEMINI_API_KEY=your_gemini_api_key
DEEPSEEK_API_KEY=your_deepseek_api_key
```

### 6. 重启服务

```bash
# 重启后端服务
pm2 restart smarttrain-backend

# 重载Nginx
sudo systemctl reload nginx
```

---

## 手动部署步骤

如果自动部署脚本无法使用，可以按以下步骤手动部署：

### 1. 安装Nginx

```bash
sudo apt-get update
sudo apt-get install -y nginx
```

### 2. 部署SSL证书

```bash
# 创建证书目录
sudo mkdir -p /etc/ssl/certs

# 复制证书
sudo cp backend/certs/newbund31.com.pem /etc/ssl/certs/
sudo cp backend/certs/newbund31.com.key /etc/ssl/certs/

# 设置权限
sudo chmod 644 /etc/ssl/certs/newbund31.com.pem
sudo chmod 600 /etc/ssl/certs/newbund31.com.key
```

### 3. 配置Nginx

```bash
# 复制配置文件
sudo cp nginx/smarttrain.conf /etc/nginx/sites-available/smarttrain

# 启用站点
sudo ln -sf /etc/nginx/sites-available/smarttrain /etc/nginx/sites-enabled/smarttrain

# 删除默认站点
sudo rm -f /etc/nginx/sites-enabled/default

# 测试配置
sudo nginx -t

# 重载Nginx
sudo systemctl reload nginx
```

### 4. 构建前端

```bash
# 安装依赖
npm install

# 构建生产版本
npm run build
```

### 5. 部署前端

```bash
# 创建部署目录
sudo mkdir -p /var/www/smarttrain

# 复制构建产物
sudo cp -r dist /var/www/smarttrain/
```

### 6. 部署后端

```bash
cd backend

# 安装依赖
npm install

# 构建TypeScript
npm run build

# 复制到部署目录
sudo mkdir -p /var/www/smarttrain/backend
sudo cp -r . /var/www/smarttrain/backend/

# 确保上传目录存在
sudo mkdir -p /var/www/smarttrain/backend/uploads
```

### 7. 配置环境变量

```bash
sudo nano /var/www/smarttrain/backend/.env
```

参考上面的环境变量配置。

### 8. 启动后端服务

```bash
cd /var/www/smarttrain/backend

# 使用PM2启动
pm2 start dist/app.js --name "smarttrain-backend" --env production

# 保存PM2配置
pm2 save
pm2 startup
```

---

## 配置更新说明

### 已完成的配置更新

#### 1. Nginx配置文件
- 文件位置: `nginx/smarttrain.conf`
- 支持HTTP自动跳转HTTPS
- 配置了API反向代理
- 支持WebSocket/Socket.io
- 配置了Gzip压缩和静态资源缓存

#### 2. 后端CORS配置
- 文件位置: `backend/src/app.ts`
- 添加了生产域名: `https://learning.newbund31.com`
- 支持从环境变量读取CORS_ORIGIN

#### 3. 后端CSP配置
- 文件位置: `backend/src/app.ts`
- 添加了生产域名到CSP白名单
- 支持图片、媒体、iframe等资源加载

#### 4. 前端Vite配置
- 文件位置: `vite.config.ts`
- 开发环境保持原有配置
- 生产环境自动使用域名访问API

---

## 常用命令

### 服务管理

```bash
# 查看后端日志
pm2 logs smarttrain-backend

# 重启后端
pm2 restart smarttrain-backend

# 停止后端
pm2 stop smarttrain-backend

# 重载Nginx
sudo systemctl reload nginx

# 查看Nginx状态
sudo systemctl status nginx
```

### 更新部署

```bash
# 拉取最新代码后
cd /opt/smarttrain

# 重新运行部署脚本
sudo ./deploy.sh
```

---

## 故障排查

### 1. 无法访问网站

```bash
# 检查Nginx状态
sudo systemctl status nginx

# 检查Nginx配置
sudo nginx -t

# 查看Nginx错误日志
sudo tail -f /var/log/nginx/smarttrain-error.log
```

### 2. API请求失败

```bash
# 检查后端服务状态
pm2 status

# 查看后端日志
pm2 logs smarttrain-backend

# 测试后端健康检查
curl https://learning.newbund31.com/health
```

### 3. CORS错误

检查后端 `.env` 文件中的 `CORS_ORIGIN` 配置是否正确：

```bash
CORS_ORIGIN=https://learning.newbund31.com
```

### 4. 证书错误

```bash
# 检查证书文件
sudo ls -la /etc/ssl/certs/newbund31.com.*

# 检查证书有效期
openssl x509 -in /etc/ssl/certs/newbund31.com.pem -noout -dates
```

---

## 安全建议

1. **定期更新证书**: 证书有效期至 2026-12-18，到期前需要续期
2. **配置防火墙**: 只开放 80、443、22 端口
3. **定期备份**: 备份数据库和上传的文件
4. **监控日志**: 定期检查访问日志和错误日志
5. **更新依赖**: 定期更新 npm 依赖包

---

## 访问地址

部署完成后，可以通过以下地址访问：

- **网站**: https://learning.newbund31.com
- **API**: https://learning.newbund31.com/api
- **健康检查**: https://learning.newbund31.com/health

---

## 技术支持

如有问题，请检查：
1. DNS解析是否正确
2. 防火墙是否开放80/443端口
3. SSL证书是否正确部署
4. 后端服务是否正常运行
5. 数据库连接是否正常
