<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# 智能培训平台

一个功能完整的企业智能培训平台，提供课程制作、学习、考试和AI互动等核心功能。

## 项目概述

智能培训平台是一个基于React + TypeScript开发的企业级培训管理系统，旨在帮助企业高效管理培训资源、提升员工学习体验。

### 核心功能

#### 📚 课程管理
- **课程制作**：支持视频和文档课程创建
- **课程发布**：灵活的部门可见范围设置
- **学习跟踪**：记录学习时长和进度
- **资源管理**：支持多种格式资源上传和管理

#### 📝 考试系统
- **题库管理**：支持单选题、判断题和填空题
- **考试配置**：可设置考试时长、允许次数和及格分数
- **在线考试**：实时答题和自动评分
- **成绩统计**：详细的考试结果分析

#### 🤖 AI互动
- **智能问答**：基于AI的学习助手
- **实时交互**：支持多轮对话
- **个性化推荐**：根据学习情况推荐内容

#### 👤 个人中心
- **学习记录**：查看已完成和进行中的课程
- **考试成绩**：查询历史考试结果
- **消息通知**：接收系统和课程通知
- **个人信息**：管理用户资料

#### 🔧 管理中心
- **课程管理**：编辑、删除和发布课程
- **考试管理**：配置和管理考试
- **用户管理**：管理学员信息和权限
- **数据统计**：查看培训效果统计

## 技术架构

### 前端技术栈
- React 18
- TypeScript
- Tailwind CSS
- Vite

### 后端技术栈
- Node.js
- Express
- PostgreSQL
- TypeORM

### 项目结构
```
smarttrain-2512-v5/
├── pages/                  # 页面组件
│   ├── AdminCenter.tsx     # 管理中心
│   ├── AIInteraction.tsx   # AI互动
│   ├── CourseLearning.tsx  # 课程学习
│   ├── ExamCenter.tsx      # 考试中心
│   ├── Login.tsx           # 登录页面
│   ├── PersonalCenter.tsx  # 个人中心
│   ├── Register.tsx        # 注册页面
│   └── VideoCreation.tsx   # 课程制作
├── src/
│   ├── components/         # 通用组件
│   ├── context/            # React Context
│   ├── utils/              # 工具函数
│   └── logo.png            # 项目logo
├── services/               # API服务
│   ├── apiService.ts       # 核心API服务
│   └── deepseekService.ts  # AI服务
├── backend/                # 后端代码
│   ├── dist/               # 编译输出
│   ├── uploads/            # 文件上传目录
│   └── sql/                # 数据库脚本
├── App.tsx                 # 主应用组件
├── types.ts                # TypeScript类型定义
├── package.json            # 依赖配置
└── vite.config.ts          # Vite配置
```

## 快速开始

### 前提条件
- Node.js 16+  
- PostgreSQL 14+
- Gemini API Key (用于AI功能)

### 本地运行

1. **安装依赖**
   ```bash
   npm install
   ```

2. **配置环境变量**
   ```bash
   # 复制环境变量模板
   cp .env.local.example .env.local
   
   # 编辑.env.local文件，设置以下变量
   # GEMINI_API_KEY=your-gemini-api-key
   # DATABASE_URL=postgresql://username:password@localhost:5432/smarttrain
   ```

3. **初始化数据库**
   ```bash
   # 执行数据库初始化脚本
   psql -U username -d smarttrain -f database-setup-postgres.sql
   ```

4. **启动开发服务器**
   ```bash
   npm run dev
   ```


### 构建生产版本

```bash
npm run build
```

构建产物将生成在 `dist` 目录中。

## 角色权限

| 角色 | 描述 | 可访问功能 |
|------|------|------------|
| 企业管理员 | 最高权限 | 所有功能，包括用户管理 |
| 管理员 | 课程和考试管理 | 课程制作、考试管理、数据分析 |
| 普通学员 | 学习用户 | 课程学习、考试参加、个人中心 |

## API 文档

### 核心API端点

#### 课程管理
- `GET /api/courses` - 获取所有课程
- `POST /api/courses` - 创建课程
- `PUT /api/courses/:id` - 更新课程
- `DELETE /api/courses/:id` - 删除课程

#### 考试管理
- `GET /api/exams` - 获取所有考试
- `POST /api/exams` - 创建考试
- `PUT /api/exams/:id` - 更新考试
- `POST /api/exams/:id/submit` - 提交考试

#### 用户管理
- `POST /api/auth/login` - 用户登录
- `POST /api/auth/register` - 用户注册
- `GET /api/users/me` - 获取当前用户信息

## 数据库设计

### 核心表结构

#### users
- 存储用户基本信息
- 字段：id, name, email, password, avatar, department, role, status

#### courses
- 存储课程信息
- 字段：id, title, thumbnail, duration, author, status, type, resourceUrl

#### exams
- 存储考试信息
- 字段：id, title, courseId, totalQuestions, durationMinutes, allowedAttempts

#### exam_results
- 存储用户考试结果
- 字段：id, examId, userId, score, status, attemptsUsed, dateCompleted

## 部署说明

### 服务器要求
- CPU: 2核以上
- 内存: 4GB以上
- 存储空间: 50GB以上

### 部署步骤

1. **安装依赖**
   ```bash
   npm install
   ```

2. **构建应用**
   ```bash
   npm run build
   ```

3. **配置Nginx**
   ```nginx
   server {
       listen 80;
       server_name your-domain.com;
       
       location / {
           root /path/to/your/app/dist;
           index index.html;
           try_files $uri $uri/ /index.html;
       }
       
       location /api {
           proxy_pass http://localhost:3000;
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
       }
   }
   ```

4. **启动后端服务**
   ```bash
   cd backend
   npm run start
   ```

## 开发指南

### 代码规范
- 使用TypeScript进行类型检查
- 遵循ESLint和Prettier规范
- 组件命名采用PascalCase
- 函数命名采用camelCase

### 提交规范
- feat: 新功能
- fix: 修复bug
- docs: 文档更新
- style: 代码风格
- refactor: 代码重构
- test: 测试相关
- chore: 构建或依赖更新

## 测试

### 单元测试
```bash
npm test
```

### 集成测试
```bash
npm run test:integration
```

## 常见问题

### Q: 如何修改默认头像？
A: 默认头像通过用户姓名生成，可在 `src/utils/nameProcessor.ts` 中自定义生成逻辑。

### Q: 如何添加新的问题类型？
A: 需要修改 `types.ts` 中的 `Question` 接口和相关组件。

### Q: 如何扩展AI模型支持？
A: 可在 `services/deepseekService.ts` 中添加新的AI服务集成。



**前滩31智能培训平台** ©2025 Created by 上海电信