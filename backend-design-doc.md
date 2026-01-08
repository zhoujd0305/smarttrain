# 后端开发设计方案

## 1. 项目概述

本项目是一个智能培训平台的后端服务，提供课程管理、考试管理、用户管理等功能。后端采用 Node.js + Express + TypeScript + Sequelize + MySQL 技术栈。

## 2. 目录结构

```
backend/
├── src/
│   ├── controllers/         # 控制器层，处理业务逻辑
│   │   ├── CourseController.ts
│   │   ├── ExamController.ts
│   │   ├── NotificationController.ts
│   │   └── UserController.ts
│   ├── middleware/          # 中间件
│   │   └── auth.ts
│   ├── models/              # 数据模型层
│   │   ├── Course.ts
│   │   ├── Exam.ts
│   │   ├── Notification.ts
│   │   ├── Question.ts
│   │   ├── User.ts
│   │   └── index.ts         # 数据库连接和模型初始化
│   ├── routes/              # 路由层
│   │   ├── courseRoutes.ts
│   │   ├── examRoutes.ts
│   │   ├── notificationRoutes.ts
│   │   └── userRoutes.ts
│   └── app.ts               # 应用入口
├── sql/
│   └── init.sql             # 数据库初始化脚本
├── .env                     # 环境变量配置
├── package-lock.json
├── package.json
└── tsconfig.json
```

## 3. 数据库设计

### 3.1 数据模型关系

- **User** 可以创建多个 **Course**
- **Course** 可以关联一个 **Exam**
- **Exam** 包含多个 **Question**
- **User** 可以接收多个 **Notification**

### 3.2 表结构设计

#### 3.2.1 users 表

| 字段名 | 数据类型 | 约束 | 描述 |
|--------|----------|------|------|
| id | UUID | PRIMARY KEY | 用户ID |
| name | VARCHAR(100) | NOT NULL | 用户名 |
| email | VARCHAR(255) | NOT NULL, UNIQUE | 邮箱 |
| password | VARCHAR(255) | NOT NULL | 密码（加密存储） |
| avatar | VARCHAR(255) | | 头像URL |
| department | VARCHAR(100) | | 部门 |
| role | ENUM('ADMIN', 'EMPLOYEE') | NOT NULL, DEFAULT 'EMPLOYEE' | 角色 |
| status | ENUM('active', 'suspended') | NOT NULL, DEFAULT 'active' | 状态 |
| lastActive | DATETIME | | 最后活跃时间 |
| createdAt | DATETIME | NOT NULL | 创建时间 |
| updatedAt | DATETIME | NOT NULL | 更新时间 |

#### 3.2.2 courses 表

| 字段名 | 数据类型 | 约束 | 描述 |
|--------|----------|------|------|
| id | UUID | PRIMARY KEY | 课程ID |
| title | VARCHAR(255) | NOT NULL | 课程标题 |
| thumbnail | VARCHAR(255) | | 缩略图URL |
| duration | VARCHAR(20) | NOT NULL | 时长 |
| author | VARCHAR(100) | NOT NULL | 作者 |
| progress | FLOAT | NOT NULL, DEFAULT 0 | 进度（0-100） |
| status | ENUM('published', 'draft', 'processing') | NOT NULL, DEFAULT 'draft' | 状态 |
| department | VARCHAR(100) | | 所属部门 |
| description | TEXT | | 课程描述 |
| resourceUrl | VARCHAR(255) | | 资源URL |
| type | ENUM('video', 'document') | NOT NULL | 资源类型 |
| createdAt | DATETIME | NOT NULL | 创建时间 |
| updatedAt | DATETIME | NOT NULL | 更新时间 |

#### 3.2.3 exams 表

| 字段名 | 数据类型 | 约束 | 描述 |
|--------|----------|------|------|
| id | UUID | PRIMARY KEY | 考试ID |
| title | VARCHAR(255) | NOT NULL | 考试标题 |
| courseId | UUID | NOT NULL, FOREIGN KEY | 关联课程ID |
| score | FLOAT | | 分数 |
| totalQuestions | INT | NOT NULL | 总题数 |
| status | ENUM('pending', 'completed', 'draft', 'failed') | NOT NULL, DEFAULT 'pending' | 状态 |
| dateCompleted | DATETIME | | 完成时间 |
| durationMinutes | INT | NOT NULL | 考试时长（分钟） |
| allowedAttempts | INT | NOT NULL, DEFAULT 3 | 允许尝试次数 |
| attemptsUsed | INT | NOT NULL, DEFAULT 0 | 已使用尝试次数 |
| deadline | DATETIME | NOT NULL | 截止日期 |
| passingScore | FLOAT | NOT NULL, DEFAULT 60 | 及格分数 |
| createdAt | DATETIME | NOT NULL | 创建时间 |
| updatedAt | DATETIME | NOT NULL | 更新时间 |

#### 3.2.4 questions 表

| 字段名 | 数据类型 | 约束 | 描述 |
|--------|----------|------|------|
| id | UUID | PRIMARY KEY | 题目ID |
| examId | UUID | NOT NULL, FOREIGN KEY | 关联考试ID |
| text | TEXT | NOT NULL | 题目内容 |
| type | ENUM('single_choice', 'true_false', 'fill_in_the_blank') | NOT NULL | 题目类型 |
| options | JSON | NOT NULL, DEFAULT '[]' | 选项（填空题为空数组） |
| correctAnswer | VARCHAR(255) | NOT NULL | 正确答案 |
| createdAt | DATETIME | NOT NULL | 创建时间 |
| updatedAt | DATETIME | NOT NULL | 更新时间 |

#### 3.2.5 notifications 表

| 字段名 | 数据类型 | 约束 | 描述 |
|--------|----------|------|------|
| id | UUID | PRIMARY KEY | 通知ID |
| userId | UUID | NOT NULL, FOREIGN KEY | 接收用户ID |
| type | ENUM('course', 'system', 'reminder', 'chat') | NOT NULL | 通知类型 |
| title | VARCHAR(255) | NOT NULL | 通知标题 |
| content | TEXT | NOT NULL | 通知内容 |
| read | TINYINT(1) | NOT NULL, DEFAULT false | 是否已读 |
| sender | VARCHAR(100) | | 发送者 |
| avatar | VARCHAR(255) | | 发送者头像 |
| createdAt | DATETIME | NOT NULL | 创建时间 |
| updatedAt | DATETIME | NOT NULL | 更新时间 |

## 4. API 接口设计

### 4.1 课程管理 API

| 路由 | 方法 | 功能 | 认证 |
|------|------|------|------|
| /api/courses | GET | 获取所有课程 | 无需 |
| /api/courses/:id | GET | 获取单个课程 | 无需 |
| /api/courses/department/:department | GET | 按部门获取课程 | 无需 |
| /api/courses/type/:type | GET | 按类型获取课程 | 无需 |
| /api/courses | POST | 创建课程 | 需认证 |
| /api/courses/:id | PUT | 更新课程 | 需认证 |
| /api/courses/:id | DELETE | 删除课程 | 需认证 |
| /api/courses/:id/progress | PUT | 更新课程进度 | 需认证 |

### 4.2 考试管理 API

| 路由 | 方法 | 功能 | 认证 |
|------|------|------|------|
| /api/exams | GET | 获取所有考试 | 无需 |
| /api/exams/:id | GET | 获取单个考试 | 无需 |
| /api/exams/course/:courseId | GET | 按课程获取考试 | 无需 |
| /api/exams | POST | 创建考试 | 需认证 |
| /api/exams/:id | PUT | 更新考试 | 需认证 |
| /api/exams/:id | DELETE | 删除考试 | 需认证 |
| /api/exams/course/:courseId | DELETE | 按课程删除考试 | 需认证 |
| /api/exams/:id/submit | POST | 提交考试 | 需认证 |
| /api/exams/:id/result | GET | 获取考试结果 | 需认证 |
| /api/exams/generate | POST | 生成考试 | 需认证 |

### 4.3 用户管理 API

| 路由 | 方法 | 功能 | 认证 |
|------|------|------|------|
| /api/users | GET | 获取所有用户 | 需认证 |
| /api/users/:id | GET | 获取单个用户 | 需认证 |
| /api/users | POST | 创建用户 | 需认证 |
| /api/users/:id | PUT | 更新用户 | 需认证 |
| /api/users/:id | DELETE | 删除用户 | 需认证 |

### 4.4 通知管理 API

| 路由 | 方法 | 功能 | 认证 |
|------|------|------|------|
| /api/notifications | GET | 获取所有通知 | 需认证 |
| /api/notifications/:id | GET | 获取单个通知 | 需认证 |
| /api/notifications | POST | 创建通知 | 需认证 |
| /api/notifications/:id | PUT | 更新通知 | 需认证 |
| /api/notifications/:id | DELETE | 删除通知 | 需认证 |

### 4.5 健康检查 API

| 路由 | 方法 | 功能 | 认证 |
|------|------|------|------|
| /health | GET | 健康检查 | 无需 |

## 5. 实现情况

### 5.1 已实现的功能

#### 5.1.1 数据库连接与模型
- ✅ 数据库连接配置
- ✅ 数据模型定义（Course, Exam, Question, Notification, User）
- ✅ 模型关联配置
- ✅ 数据库自动同步（开发环境）

#### 5.1.2 课程管理
- ✅ 获取所有课程
- ✅ 获取单个课程
- ✅ 按部门获取课程
- ✅ 按类型获取课程
- ✅ 创建课程
- ✅ 更新课程
- ✅ 删除课程
- ✅ 更新课程进度

#### 5.1.3 考试管理
- ✅ 获取所有考试（已修复，包含questions字段）
- ✅ 获取单个考试（包含questions字段）
- ✅ 按课程获取考试
- ✅ 创建考试（包含questions）
- ✅ 更新考试（包含questions）
- ✅ 删除考试
- ✅ 按课程删除考试
- ✅ 提交考试
- ✅ 获取考试结果
- ✅ 生成考试（mock实现）

#### 5.1.4 用户管理
- ✅ 基本CRUD操作框架

#### 5.1.5 通知管理
- ✅ 基本CRUD操作框架

### 5.2 对接数据库情况

| 模型 | 已对接数据库 | 备注 |
|------|--------------|------|
| Course | ✅ | 完整实现 |
| Exam | ✅ | 完整实现 |
| Question | ✅ | 完整实现 |
| User | ✅ | 基础实现 |
| Notification | ✅ | 基础实现 |

### 5.3 待实现功能

1. **用户认证与授权**
   - JWT认证完整实现
   - 角色权限控制

2. **用户管理**
   - 密码加密与验证
   - 用户注册与登录
   - 用户信息更新

3. **通知管理**
   - 通知推送机制
   - 通知状态更新

4. **考试生成**
   - 基于AI的智能出题
   - 题目自动生成逻辑

5. **文件上传与资源管理**
   - 课程资源上传功能（使用multer库）
   - 文件存储与管理
   - 资源URL生成与访问控制
   - 资源版本管理
   - 资源预览功能

6. **数据分析**
   - 学习进度分析
   - 考试成绩分析

## 6. 技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| Node.js | 18+ | 运行环境 |
| Express | 4.x | Web框架 |
| TypeScript | 5.x | 类型系统 |
| Sequelize | 6.x | ORM框架 |
| MySQL | 8.x | 数据库 |
| JWT | 8.x | 认证机制 |
| dotenv | 16.x | 环境变量管理 |
| ts-node-dev | 2.x | 开发热重载 |
| helmet | 7.x | 安全中间件 |
| cors | 2.x | 跨域中间件 |
| express-rate-limit | 7.x | 限流中间件 |

## 7. 部署与运行

### 7.1 开发环境

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run dev
```

### 7.2 生产环境

```bash
# 编译TypeScript
npm run build

# 启动生产服务器
npm start
```

## 8. 环境变量配置

| 变量名 | 描述 | 默认值 |
|--------|------|--------|
| PORT | 服务器端口 | 3002 |
| NODE_ENV | 运行环境 | development |
| DB_HOST | 数据库主机 | localhost |
| DB_PORT | 数据库端口 | 3306 |
| DB_NAME | 数据库名称 | smarttrain |
| DB_USER | 数据库用户名 | root |
| DB_PASSWORD | 数据库密码 | - |
| JWT_SECRET | JWT密钥 | your_jwt_secret_key |
| JWT_EXPIRES_IN | JWT过期时间 | 7d |
| GEMINI_API_KEY | Gemini API密钥 | - |

## 9. 监控与日志

- 开发环境：控制台日志
- 生产环境：待实现（建议使用 Winston 或 Pino）

## 10. 安全措施

- ✅ 输入验证
- ✅ 防止SQL注入（Sequelize ORM）
- ✅ 防止XSS攻击（helmet中间件）
- ✅ 跨域资源共享（CORS配置）
- ✅ 速率限制（express-rate-limit中间件）
- ✅ 环境变量加密（敏感信息不硬编码）

## 11. 课程资源访问问题分析与解决方案

### 11.1 问题描述
用户反映之前发布的课程资源现在无法查看，具体表现为：
- 文档显示"该文件可能已被移至别处、修改或删除"
- 视频资源无法播放
- 资源URL失效

### 11.2 根本原因
通过代码审查，发现了以下问题：

1. **前端临时URL问题**：
   - 在`VideoCreation.tsx`的`processFile`函数中，使用`URL.createObjectURL(file)`创建本地预览URL
   - 这种URL只在当前浏览器会话中有效，页面刷新或关闭后就会失效
   - 前端将这个临时URL直接保存到数据库中，导致资源无法长期访问

2. **后端缺少文件上传功能**：
   - 后端没有实现真正的文件上传API
   - 没有文件存储机制，无法保存用户上传的课程资源
   - 没有生成持久化的资源URL

3. **数据库设计缺陷**：
   - `courses`表的`resourceUrl`字段只存储URL字符串，没有关联实际的文件存储
   - 缺少文件元数据管理（大小、类型、上传时间等）
   - 缺少文件版本控制

### 11.3 解决方案

#### 11.3.1 前端改进
- 实现真正的文件上传功能，将文件发送到后端
- 不再使用`URL.createObjectURL`创建临时URL
- 等待后端返回持久化的资源URL后再保存到数据库

#### 11.3.2 后端改进
1. **添加文件上传功能**：
   - 使用`multer`库处理文件上传
   - 配置文件存储路径和命名规则
   - 实现文件上传API

2. **实现文件存储管理**：
   - 选择合适的存储方案（本地存储或云存储）
   - 实现文件元数据管理
   - 实现文件访问控制

3. **改进数据库设计**：
   - 添加`files`表，存储文件元数据
   - 建立`courses`与`files`的关联关系
   - 添加文件版本控制字段

4. **实现资源URL生成**：
   - 生成持久化的资源访问URL
   - 实现URL签名和过期控制
   - 实现资源预览功能

#### 11.3.3 数据库设计改进

**新增`files`表**：

| 字段名 | 数据类型 | 约束 | 描述 |
|--------|----------|------|------|
| id | UUID | PRIMARY KEY | 文件ID |
| filename | VARCHAR(255) | NOT NULL | 原始文件名 |
| path | VARCHAR(255) | NOT NULL | 存储路径 |
| mimetype | VARCHAR(100) | NOT NULL | 文件类型 |
| size | BIGINT | NOT NULL | 文件大小（字节） |
| url | VARCHAR(255) | NOT NULL | 访问URL |
| status | ENUM('active', 'deleted') | NOT NULL, DEFAULT 'active' | 文件状态 |
| version | INT | NOT NULL, DEFAULT 1 | 文件版本 |
| createdAt | DATETIME | NOT NULL | 创建时间 |
| updatedAt | DATETIME | NOT NULL | 更新时间 |

**修改`courses`表**：
- 添加`fileId`字段，关联`files`表
- 可选：保留`resourceUrl`字段作为冗余，或替换为`fileId`

### 11.4 实施计划

1. **后端开发**：
   - 安装并配置`multer`库
   - 实现文件上传API
   - 实现文件存储管理
   - 改进数据库设计

2. **前端开发**：
   - 修改文件上传逻辑，使用真实的文件上传API
   - 等待后端返回持久化URL
   - 更新资源访问逻辑

3. **测试与验证**：
   - 测试文件上传和资源访问功能
   - 验证资源URL的持久性
   - 测试不同类型资源的访问

## 12. 总结

目前后端服务已经实现了核心功能，包括课程管理和考试管理的完整CRUD操作，并且已经对接了数据库。用户管理和通知管理的基本框架已经搭建完成，但还需要进一步完善。

后续开发将重点关注以下功能：
1. 用户认证与授权
2. 文件上传与资源管理（解决当前课程资源无法访问的问题）
3. 基于AI的考试生成
4. 数据分析功能

通过实施上述解决方案，可以彻底解决课程资源无法查看的问题，确保用户上传的资源能够长期稳定访问。