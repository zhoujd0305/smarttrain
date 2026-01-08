# 智能培训平台项目设计文档

## 1. 项目概述

### 1.1 项目背景
智能培训平台是一个基于Web的企业培训管理系统，旨在提供高效、便捷的在线学习和考试解决方案。系统支持课程制作、课程学习、在线考试、AI互动等功能，帮助企业提升培训效率和员工学习体验。

### 1.2 项目目标
- 提供完整的在线培训解决方案
- 支持多种媒体格式的课程资源
- 实现高效的学习进度跟踪
- 提供灵活的考试管理功能
- 集成AI互动，增强学习体验
- 支持多角色管理和权限控制

### 1.3 适用范围
- 企业内部培训
- 在线教育机构
- 政府部门培训
- 各类组织的知识管理

## 2. 技术栈

### 2.1 前端技术
| 技术 | 版本 | 用途 |
|------|------|------|
| React | 19.2.0 | 前端框架 |
| TypeScript | ~5.8.2 | 类型安全 |
| Vite | ^6.2.0 | 构建工具 |
| Tailwind CSS | ^3.4.0 | 样式框架 |
| fetch API | - | HTTP客户端 |
| @google/genai | ^1.30.0 | Google Gemini AI集成 |
| openai | ^6.9.1 | OpenAI API集成 |

### 2.2 后端技术
| 技术 | 版本 | 用途 |
|------|------|------|
| Node.js | - | 运行环境 |
| Express | ^5.1.0 | Web框架 |
| TypeScript | ^5.9.3 | 类型安全 |
| Sequelize | ^6.37.7 | ORM框架 |
| MySQL | 8.x | 关系型数据库 |
| Minio | ^8.0.6 | 对象存储服务 |
| JWT | ^9.0.2 | 身份验证 |
| bcryptjs | ^3.0.3 | 密码加密 |
| cors | ^2.8.5 | 跨域资源共享 |
| helmet | ^8.1.0 | 安全中间件 |
| express-rate-limit | ^8.2.1 | 限流中间件 |
| multer | ^2.0.2 | 文件上传中间件 |
| uuid | ^13.0.0 | UUID生成 |

### 2.3 开发工具
| 工具 | 用途 |
|------|------|
| VS Code | 代码编辑器 |
| Git | 版本控制 |
| Postman | API测试 |
| MySQL Workbench | 数据库管理 |
| ts-node-dev | ^2.0.0 | TypeScript开发服务器 |

## 3. 系统架构

### 3.1 整体架构
系统采用前后端分离的架构设计，前端和后端通过RESTful API进行通信。后端采用分层架构，包括控制器、服务层、数据访问层等。系统还集成了Minio对象存储服务，用于存储课程资源文件。

```
+------------------+     +------------------+     +------------------+
|     前端应用     |     |     后端服务     |     |     外部服务     |
|   (React + TS)   |     |  (Express + TS)  |     |                  |
+------------------+     +------------------+     +------------------+
        |                        |                          |
        |          RESTful API   |                          |
        |<---------------------->|                          |
        |                        |                          |
        |                        |         Minio API        |
        |                        |<------------------------>|  Minio对象存储
        |                        |                          |
        |                        |                          |
        |                        |      MySQL Connector     |
        |                        |<------------------------>|  MySQL数据库
+------------------+     +------------------+     +------------------+
```

### 3.2 前端架构

#### 3.2.1 前端目录结构
```
d:\31\smarttrain-2511-v0/
├── pages/                 # 页面组件
│   ├── AIInteraction.tsx      # AI互动页面
│   ├── AdminCenter.tsx        # 管理中心页面
│   ├── CourseLearning.tsx     # 课程学习页面
│   ├── ExamCenter.tsx         # 考试中心页面
│   ├── Login.tsx              # 登录页面
│   ├── PersonalCenter.tsx     # 个人中心页面
│   ├── Register.tsx           # 注册页面
│   └── VideoCreation.tsx      # 课程制作页面
├── services/              # 服务层
│   ├── apiService.ts          # API调用服务
│   └── deepseekService.ts     # DeepSeek AI服务
├── src/                   # 核心代码
│   ├── context/               # 上下文管理
│   │   └── AuthContext.tsx    # 认证上下文
│   ├── index.css              # 全局样式
│   └── logo.png               # 系统logo
├── App.tsx                # 主应用组件
├── index.tsx              # 应用入口
├── types.ts               # TypeScript类型定义
├── vite.config.ts         # Vite配置
├── tailwind.config.js     # Tailwind CSS配置
├── tsconfig.json          # TypeScript配置
└── package.json           # 项目依赖
```

#### 3.2.2 前端核心模块
- **页面组件**：课程制作、课程学习、考试中心、AI互动、管理中心、个人中心、登录/注册
- **服务层**：API调用、AI服务、文件上传
- **状态管理**：基于React Context的认证状态管理
- **工具函数**：通用工具、格式转换

### 3.3 后端架构

#### 3.3.1 后端目录结构
```
d:\31\smarttrain-2511-v0/backend/
├── src/                   # 核心代码
│   ├── config/                # 配置文件
│   │   └── minio.ts           # Minio配置
│   ├── controllers/           # 控制器
│   │   ├── CourseController.ts     # 课程控制器
│   │   ├── DashboardController.ts  # 仪表盘控制器
│   │   ├── DepartmentController.ts # 部门控制器
│   │   ├── ExamController.ts       # 考试控制器
│   │   ├── FileController.ts       # 文件控制器
│   │   ├── NotificationController.ts # 通知控制器
│   │   └── UserController.ts        # 用户控制器
│   ├── middleware/            # 中间件
│   │   ├── auth.ts            # 认证中间件
│   │   └── upload.ts          # 文件上传中间件
│   ├── models/                # 数据模型
│   │   ├── Course.ts          # 课程模型
│   │   ├── Department.ts      # 部门模型
│   │   ├── Exam.ts            # 考试模型
│   │   ├── File.ts            # 文件模型
│   │   ├── Notification.ts    # 通知模型
│   │   ├── Question.ts        # 题目模型
│   │   ├── User.ts            # 用户模型
│   │   ├── UserCourseRecord.ts # 用户课程记录模型
│   │   └── index.ts           # 数据库连接
│   ├── routes/                # 路由定义
│   │   ├── courseRoutes.ts        # 课程路由
│   │   ├── dashboardRoutes.ts     # 仪表盘路由
│   │   ├── departmentRoutes.ts    # 部门路由
│   │   ├── examRoutes.ts          # 考试路由
│   │   ├── fileRoutes.ts          # 文件路由
│   │   ├── notificationRoutes.ts  # 通知路由
│   │   └── userRoutes.ts          # 用户路由
│   ├── services/              # 服务层
│   │   └── minioService.ts    # Minio服务
│   ├── utils/                 # 工具函数
│   │   └── initializeData.ts  # 初始化数据
│   └── app.ts                 # 应用入口
├── uploads/               # 本地文件存储目录
├── sql/                   # SQL初始化脚本
├── .env                   # 环境变量
├── create-admin.js        # 管理员创建脚本
├── tsconfig.json          # TypeScript配置
└── package.json           # 项目依赖
```

#### 3.3.2 后端核心模块
- **路由层**：处理HTTP请求，分发到对应的控制器
- **控制器层**：处理业务逻辑，调用服务层
- **服务层**：实现核心业务逻辑
- **数据访问层**：与数据库交互
- **中间件层**：处理认证、授权、日志等横切关注点
- **配置层**：管理系统配置

## 4. 核心功能模块

### 4.1 认证与授权模块

#### 4.1.1 功能描述
认证与授权模块负责用户的登录、注册、身份验证和权限管理，确保只有授权用户能够访问系统资源。

#### 4.1.2 实现路径
1. 用户通过登录页面提交用户名和密码
2. 后端验证用户凭据，生成JWT令牌
3. 前端存储令牌，用于后续API请求的身份验证
4. 后端使用中间件验证令牌的有效性
5. 基于用户角色控制资源访问权限

#### 4.1.3 核心组件
- **登录页面**：`Login.tsx`
- **注册页面**：`Register.tsx`
- **认证上下文**：`AuthContext.tsx`
- **认证中间件**：`auth.ts`
- **用户控制器**：`UserController.ts`

### 4.2 课程管理模块

#### 4.2.1 功能描述
课程管理模块负责课程的创建、编辑、发布、删除等功能，支持视频和文档两种类型的课程资源。

#### 4.2.2 实现路径
1. 课程制作页面提供表单，用户可以填写课程基本信息
2. 支持上传视频或文档资源，上传到Minio对象存储
3. 保存课程信息到数据库
4. 支持课程状态管理（草稿、发布、处理中）
5. 课程学习页面展示已发布的课程，支持视频播放和文档预览

#### 4.2.3 核心组件
- `VideoCreation.tsx`：课程制作页面
- `CourseLearning.tsx`：课程学习页面
- `CourseController.ts`：课程控制器
- `Course.ts`：课程模型

### 4.3 考试管理模块

#### 4.3.1 功能描述
考试管理模块负责考试的创建、编辑、发布、答题、评分等功能，支持多种题型和考试配置。

#### 4.3.2 实现路径
1. 支持在课程制作时关联创建考试
2. 考试包含多种题型：单选题、判断题、填空题
3. 支持配置考试时长、允许尝试次数、及格分数
4. 学员可以在线答题，系统自动评分
5. 支持查看考试结果和历史记录

#### 4.3.3 核心组件
- `ExamCenter.tsx`：考试中心页面
- `ExamController.ts`：考试控制器
- `Exam.ts`：考试模型
- `Question.ts`：题目模型

### 4.4 AI互动模块

#### 4.4.1 功能描述
AI互动模块提供基于AI的学习辅助功能，包括问答、学习建议、内容生成等。

#### 4.4.2 实现路径
1. 集成DeepSeek API，提供AI问答功能
2. 支持上下文对话，保存对话历史
3. 提供学习建议，基于学习行为分析
4. 支持内容生成，如课程大纲、考试题目等

#### 4.4.3 核心组件
- `AIInteraction.tsx`：AI互动页面
- `deepseekService.ts`：DeepSeek API服务

### 4.5 管理中心模块

#### 4.5.1 功能描述
管理中心模块提供系统管理功能，包括课程管理、用户管理、考试管理等。

#### 4.5.2 实现路径
1. 支持查看和编辑所有课程
2. 支持查看和管理用户
3. 支持查看和管理考试
4. 提供数据统计和分析

#### 4.5.3 核心组件
- `AdminCenter.tsx`：管理中心页面

### 4.6 个人中心模块

#### 4.6.1 功能描述
个人中心模块提供用户个人信息管理、学习历史、考试记录等功能。

#### 4.6.2 实现路径
1. 支持查看和编辑个人信息
2. 展示学习历史和进度
3. 展示考试记录和成绩
4. 提供学习建议和推荐课程

#### 4.6.3 核心组件
- `PersonalCenter.tsx`：个人中心页面

## 5. API设计

### 5.1 认证与授权API

| API端点 | HTTP方法 | 描述 | 认证要求 | 请求体 | 响应 |
|---------|----------|------|----------|--------|------|
| `/api/users/register` | POST | 用户注册 | 无 | `{ name, email, password, department, role? }` | `{ message, user, token }` |
| `/api/users/login` | POST | 用户登录 | 无 | `{ email, password }` | `{ message, user, token }` |
| `/api/users/profile` | GET | 获取用户信息 | JWT | 无 | `{ user }` |
| `/api/users/profile` | PUT | 更新用户信息 | JWT | `{ name, department, avatar }` | `{ message, user }` |
| `/api/users/stats` | GET | 获取用户统计信息 | JWT | 无 | `{ totalLearningHours, coursesCompleted, avgExamScore, learningRank }` |
| `/api/users/` | GET | 获取所有用户 | JWT + ADMIN | 无 | `[users]` |
| `/api/users/:id` | GET | 获取指定用户 | JWT + ADMIN | 无 | `{ user }` |
| `/api/users/:id` | PUT | 更新指定用户 | JWT + ADMIN | `{ name, email, department, role, is_active, is_lock }` | `{ message, user }` |
| `/api/users/:id` | DELETE | 删除指定用户 | JWT + ADMIN | 无 | `{ message }` |

### 5.2 课程管理API

#### 5.2.1 课程基本操作

| API端点 | HTTP方法 | 描述 | 认证要求 | 请求体 | 响应 |
|---------|----------|------|----------|--------|------|
| `/api/courses` | GET | 获取所有课程 | JWT | 无 | `[courses]` |
| `/api/courses/:id` | GET | 获取课程详情 | JWT | 无 | `{ course }` |
| `/api/courses` | POST | 创建课程 | JWT | `{ title, thumbnail, duration, author, status, description, resourceUrl, type, fileId }` | `{ message, course }` |
| `/api/courses/:id` | PUT | 更新课程 | JWT | `{ title, thumbnail, duration, author, status, description, resourceUrl, type, fileId }` | `{ message, course }` |
| `/api/courses/:id` | DELETE | 删除课程 | JWT | 无 | `{ message }` |
| `/api/courses/department/:department` | GET | 获取部门课程 | JWT | 无 | `[courses]` |
| `/api/courses/type/:type` | GET | 获取课程类型 | JWT | 无 | `[courses]` |
| `/api/courses/:id/progress` | PUT | 更新学习进度 | JWT | `{ progress }` | `{ message, course }` |

#### 5.2.2 课程资源管理

| API端点 | HTTP方法 | 描述 | 认证要求 | 请求体 | 响应 |
|---------|----------|------|----------|--------|------|
| `/api/files/upload` | POST | 上传文件 | JWT | `FormData` | `{ message, file }` |
| `/api/files` | GET | 获取文件列表 | JWT | 无 | `[files]` |
| `/api/files/:id` | GET | 获取文件详情 | JWT | 无 | `{ file }` |
| `/api/files/:id` | DELETE | 删除文件 | JWT | 无 | `{ message }` |
| `/api/files/:id/url` | GET | 生成临时访问链接 | JWT | 无 | `{ url }` |

### 5.3 考试管理API

#### 5.3.1 考试基本操作

| API端点 | HTTP方法 | 描述 | 认证要求 | 请求体 | 响应 |
|---------|----------|------|----------|--------|------|
| `/api/exams` | GET | 获取所有考试 | JWT | 无 | `[exams]` |
| `/api/exams/:id` | GET | 获取考试详情 | JWT | 无 | `{ exam }` |
| `/api/exams` | POST | 创建考试 | JWT | `{ title, courseId, totalQuestions, status, durationMinutes, allowedAttempts, passingScore }` | `{ message, exam }` |
| `/api/exams/:id` | PUT | 更新考试 | JWT | `{ title, courseId, totalQuestions, status, durationMinutes, allowedAttempts, passingScore, score, dateCompleted, attemptsUsed }` | `{ message, exam }` |
| `/api/exams/:id` | DELETE | 删除考试 | JWT | 无 | `{ message }` |
| `/api/exams/course/:courseId` | GET | 获取课程考试 | JWT | 无 | `[exams]` |
| `/api/exams/course/:courseId` | DELETE | 删除课程考试 | JWT | 无 | `{ message }` |

#### 5.3.2 考试答题操作

| API端点 | HTTP方法 | 描述 | 认证要求 | 请求体 | 响应 |
|---------|----------|------|----------|--------|------|
| `/api/exams/:id/submit` | POST | 提交考试 | JWT | `{ answers }` | `{ message, score, passed }` |
| `/api/exams/:id/result` | GET | 获取考试结果 | JWT | 无 | `{ exam, result }` |
| `/api/exams/generate` | POST | 生成考试题目 | JWT | `{ courseId, totalQuestions }` | `{ message, questions }` |

### 5.4 部门管理API

| API端点 | HTTP方法 | 描述 | 认证要求 | 请求体 | 响应 |
|---------|----------|------|----------|--------|------|
| `/api/departments` | GET | 获取所有部门 | JWT | 无 | `[departments]` |
| `/api/departments/:id` | GET | 获取部门详情 | JWT | 无 | `{ department }` |
| `/api/departments` | POST | 创建部门 | JWT + ADMIN | `{ name, parent_id, sort }` | `{ message, department }` |
| `/api/departments/:id` | PUT | 更新部门 | JWT + ADMIN | `{ name, parent_id, sort }` | `{ message, department }` |
| `/api/departments/:id` | DELETE | 删除部门 | JWT + ADMIN | 无 | `{ message }` |

### 5.5 通知管理API

| API端点 | HTTP方法 | 描述 | 认证要求 | 请求体 | 响应 |
|---------|----------|------|----------|--------|------|
| `/api/notifications` | GET | 获取用户通知 | JWT | 无 | `[notifications]` |
| `/api/notifications/:id` | GET | 获取通知详情 | JWT | 无 | `{ notification }` |
| `/api/notifications/:id/read` | PUT | 标记通知已读 | JWT | 无 | `{ message, notification }` |
| `/api/notifications/read-all` | PUT | 标记所有通知已读 | JWT | 无 | `{ message }` |
| `/api/notifications/:id` | DELETE | 删除通知 | JWT | 无 | `{ message }` |
| `/api/notifications/clear-all` | DELETE | 清空所有通知 | JWT | 无 | `{ message }` |

### 5.6 仪表盘API

| API端点 | HTTP方法 | 描述 | 认证要求 | 请求体 | 响应 |
|---------|----------|------|----------|--------|------|
| `/api/dashboard/stats` | GET | 获取仪表盘统计信息 | JWT | 无 | `{ totalCourses, totalExams, totalUsers, activeUsers }` |
| `/api/dashboard/course-stats` | GET | 获取课程统计信息 | JWT | 无 | `{ courseStats }` |
| `/api/dashboard/exam-stats` | GET | 获取考试统计信息 | JWT | 无 | `{ examStats }` |

## 6. 数据库设计

### 6.1 数据库概述
系统使用MySQL数据库，采用关系型数据模型，包含用户表、课程表、考试表、题目表、通知表、文件表、部门表等。

### 6.2 数据库表结构

#### 6.2.1 用户表（users）
| 字段名 | 数据类型 | 约束 | 描述 |
|--------|----------|------|------|
| id | VARCHAR(36) | PRIMARY KEY | 用户ID |
| name | VARCHAR(100) | NOT NULL | 用户名 |
| email | VARCHAR(100) | NOT NULL UNIQUE | 邮箱 |
| password | VARCHAR(255) | NOT NULL | 密码哈希 |
| salt | VARCHAR(255) | NOT NULL | 密码盐值 |
| avatar | VARCHAR(255) | NOT NULL DEFAULT | 头像URL |
| department | VARCHAR(100) | NOT NULL | 部门 |
| role | ENUM('ADMIN', 'EMPLOYEE') | NOT NULL DEFAULT 'EMPLOYEE' | 角色 |
| is_active | BOOLEAN | NOT NULL DEFAULT true | 是否激活 |
| is_lock | BOOLEAN | NOT NULL DEFAULT false | 是否锁定 |
| lastActive | DATETIME | NULL | 最后活跃时间 |
| createdAt | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP | 创建时间 |
| updatedAt | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP | 更新时间 |

#### 6.2.2 课程表（courses）
| 字段名 | 数据类型 | 约束 | 描述 |
|--------|----------|------|------|
| id | VARCHAR(36) | PRIMARY KEY | 课程ID |
| title | VARCHAR(255) | NOT NULL | 课程标题 |
| thumbnail | VARCHAR(255) | NOT NULL | 缩略图URL |
| duration | VARCHAR(50) | NOT NULL | 时长 |
| author | VARCHAR(100) | NOT NULL | 作者 |
| status | ENUM('draft', 'published', 'processing') | NOT NULL DEFAULT 'draft' | 状态 |
| description | TEXT | NULL | 课程描述 |
| resourceUrl | VARCHAR(255) | NULL | 资源URL |
| type | ENUM('video', 'document') | NOT NULL | 资源类型 |
| fileId | VARCHAR(36) | NULL | 关联文件ID |
| createdAt | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP | 创建时间 |
| updatedAt | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP | 更新时间 |

#### 6.2.3 考试表（exams）
| 字段名 | 数据类型 | 约束 | 描述 |
|--------|----------|------|------|
| id | VARCHAR(36) | PRIMARY KEY | 考试ID |
| title | VARCHAR(255) | NOT NULL | 考试标题 |
| courseId | VARCHAR(36) | NOT NULL FOREIGN KEY | 关联课程ID |
| score | FLOAT | NULL | 得分 |
| totalQuestions | INT | NOT NULL | 总题目数 |
| status | ENUM('pending', 'completed', 'failed') | NOT NULL DEFAULT 'pending' | 状态 |
| dateCompleted | DATETIME | NULL | 完成时间 |
| durationMinutes | INT | NOT NULL | 考试时长（分钟） |
| allowedAttempts | INT | NOT NULL DEFAULT 3 | 允许尝试次数 |
| attemptsUsed | INT | NOT NULL DEFAULT 0 | 已尝试次数 |
| deadline | DATETIME | NOT NULL | 截止时间 |
| passingScore | FLOAT | NOT NULL DEFAULT 60 | 及格分数 |
| createdAt | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP | 创建时间 |
| updatedAt | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP | 更新时间 |

#### 6.2.4 题目表（questions）
| 字段名 | 数据类型 | 约束 | 描述 |
|--------|----------|------|------|
| id | VARCHAR(36) | PRIMARY KEY | 题目ID |
| examId | VARCHAR(36) | NOT NULL FOREIGN KEY | 关联考试ID |
| text | TEXT | NOT NULL | 题目内容 |
| type | ENUM('single', 'multiple', 'judgment', 'fill') | NOT NULL | 题目类型 |
| options | JSON | NOT NULL DEFAULT '{}' | 选项 |
| correctAnswer | VARCHAR(255) | NOT NULL | 正确答案 |
| createdAt | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP | 创建时间 |
| updatedAt | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP | 更新时间 |

#### 6.2.5 文件表（files）
| 字段名 | 数据类型 | 约束 | 描述 |
|--------|----------|------|------|
| id | VARCHAR(36) | PRIMARY KEY | 文件ID |
| filename | VARCHAR(255) | NOT NULL | 文件名 |
| originalName | VARCHAR(255) | NOT NULL | 原始文件名 |
| path | VARCHAR(255) | NOT NULL | 文件路径 |
| mimetype | VARCHAR(100) | NOT NULL | MIME类型 |
| size | BIGINT | NOT NULL | 文件大小 |
| url | VARCHAR(255) | NOT NULL | 文件URL |
| status | VARCHAR(50) | NOT NULL | 文件状态 |
| version | INT | NOT NULL DEFAULT 1 | 文件版本 |
| bucketName | VARCHAR(100) | NOT NULL | 存储桶名称 |
| etag | VARCHAR(100) | NULL | 文件ETag |
| courseId | VARCHAR(36) | NULL | 关联课程ID |
| resourceType | VARCHAR(50) | NULL | 资源类型 |
| duration | VARCHAR(50) | NULL | 时长 |
| createdAt | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP | 创建时间 |
| updatedAt | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP | 更新时间 |

#### 6.2.6 部门表（departments）
| 字段名 | 数据类型 | 约束 | 描述 |
|--------|----------|------|------|
| id | VARCHAR(36) | PRIMARY KEY | 部门ID |
| name | VARCHAR(100) | NOT NULL | 部门名称 |
| parent_id | VARCHAR(36) | NULL | 父部门ID |
| sort | INT | NOT NULL DEFAULT 0 | 排序 |
| createdAt | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP | 创建时间 |
| updatedAt | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP | 更新时间 |

#### 6.2.7 通知表（notifications）
| 字段名 | 数据类型 | 约束 | 描述 |
|--------|----------|------|------|
| id | VARCHAR(36) | PRIMARY KEY | 通知ID |
| userId | VARCHAR(36) | NOT NULL FOREIGN KEY | 关联用户ID |
| type | ENUM('system', 'course', 'exam', 'message') | NOT NULL | 通知类型 |
| title | VARCHAR(255) | NOT NULL | 通知标题 |
| content | TEXT | NOT NULL | 通知内容 |
| read | BOOLEAN | NOT NULL DEFAULT false | 是否已读 |
| sender | VARCHAR(100) | NULL | 发送者 |
| avatar | VARCHAR(255) | NULL | 发送者头像 |
| createdAt | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP | 创建时间 |
| updatedAt | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP | 更新时间 |

#### 6.2.8 用户课程记录表（user_course_records）
| 字段名 | 数据类型 | 约束 | 描述 |
|--------|----------|------|------|
| id | VARCHAR(36) | PRIMARY KEY | 记录ID |
| userId | VARCHAR(36) | NOT NULL FOREIGN KEY | 用户ID |
| courseId | VARCHAR(36) | NOT NULL FOREIGN KEY | 课程ID |
| progress | INT | NOT NULL DEFAULT 0 | 学习进度 |
| status | ENUM('not_started', 'in_progress', 'completed') | NOT NULL DEFAULT 'not_started' | 学习状态 |
| lastAccessed | DATETIME | NULL | 最后访问时间 |
| completedAt | DATETIME | NULL | 完成时间 |
| createdAt | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP | 创建时间 |
| updatedAt | DATETIME | NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP | 更新时间 |

### 6.3 数据库关系图
```
+-----------+      +-----------+      +-----------+      +-----------+
|   users   |      |  courses  |      |   exams   |      | questions |
+-----------+      +-----------+      +-----------+      +-----------+
| id        |<-----| author    |      | id        |<-----| examId    |
| name      |      | id        |<-----| courseId  |      | text      |
| email     |      | title     |      | title     |      | type      |
| password  |      | thumbnail |      | score     |      | options   |
| avatar    |      | duration  |      | status    |      | correctAns|
| department|      | status    |      | deadline  |      +-----------+
| role      |      | type      |      +-----------+
| is_active |      | fileId    |<----+
| is_lock   |      +-----------+     |
+-----------+                        |
        |                            |
        |                            |
        v                            v
+-----------+      +-----------+  +-----------+
| departments |      | user_course_records |  |   files   |
+-----------+      +-----------+  +-----------+
| id        |      | id        |  | id        |
| name      |      | userId    |  | filename  |
| parent_id |      | courseId  |  | url       |
| sort      |      | progress  |  | courseId  |
+-----------+      | status    |  | mimetype  |
                   +-----------+  +-----------+
                        |
                        |
                        v
                  +-----------+
                  | notifications |
                  +-----------+
                  | id        |
                  | userId    |
                  | type      |
                  | title     |
                  | content   |
                  | read      |
                  +-----------+
```

## 7. 前端设计

### 7.1 页面布局
系统采用经典的后台管理系统布局，包含：
- **顶部导航栏**：logo、主要功能导航、用户信息
- **侧边栏**：详细功能菜单（可选，根据权限动态显示）
- **主内容区**：功能模块展示
- **页脚**：版权信息

### 7.2 主要页面

#### 7.2.1 登录/注册页面
- **登录页面**：包含邮箱、密码输入框，记住我选项，忘记密码链接，登录按钮，注册链接
- **注册页面**：包含姓名、邮箱、密码、确认密码、部门选择，注册按钮，登录链接

#### 7.2.2 课程制作页面
- 课程基本信息表单
- 资源上传区域
- 考试配置选项
- 保存和发布按钮

#### 7.2.3 课程学习页面
- 课程列表展示
- 课程详情查看
- 视频播放器
- 文档预览器
- 学习进度跟踪

#### 7.2.4 考试中心页面
- 考试列表展示
- 考试详情查看
- 在线答题界面
- 考试结果展示

#### 7.2.5 AI互动页面
- 聊天输入框
- 聊天历史展示
- AI功能菜单

#### 7.2.6 管理中心页面
- 课程管理列表
- 考试管理列表
- 用户管理列表
- 数据统计图表

#### 7.2.7 个人中心页面
- 个人信息展示
- 学习历史记录
- 考试成绩查询
- 通知消息

### 7.3 组件设计

#### 7.3.1 通用组件
- **认证上下文**：`AuthContext` - 管理用户认证状态
- **API服务**：封装fetch API，处理请求和响应
- **文件上传组件**：处理文件选择和上传
- **视频播放器**：支持视频播放和进度跟踪
- **文档预览器**：支持文档在线预览

#### 7.3.2 表单组件
- **Input**：输入框，支持验证和错误提示
- **Select**：下拉选择，支持单选和多选
- **Checkbox**：复选框，支持单个和多个选择
- **Radio**：单选框，支持组选择
- **Textarea**：文本域，支持多行输入

## 8. 核心功能实现逻辑

### 8.1 认证流程

#### 8.1.1 登录流程
1. 用户在登录页面输入邮箱和密码
2. 前端调用`/api/users/login` API
3. 后端验证用户凭据，生成JWT令牌
4. 前端存储令牌到localStorage
5. 前端更新认证状态，跳转到主页面

#### 8.1.2 注册流程
1. 用户在注册页面输入个人信息
2. 前端验证表单数据
3. 前端调用`/api/users/register` API
4. 后端创建用户，生成JWT令牌
5. 前端存储令牌到localStorage
6. 前端更新认证状态，跳转到主页面

#### 8.1.3 授权流程
1. 前端发送API请求时，在请求头中添加Authorization字段，值为Bearer {token}
2. 后端使用认证中间件验证令牌
3. 验证成功，继续处理请求
4. 验证失败，返回401或403状态码

### 8.2 课程资源上传流程
1. 用户在前端选择文件并点击上传
2. 前端将文件通过FormData发送到后端`/api/files/upload`
3. 后端使用multer中间件接收文件
4. 后端调用Minio服务上传文件到对象存储
5. Minio服务返回文件URL
6. 后端保存文件信息到数据库
7. 后端返回文件信息给前端
8. 前端保存文件ID和URL到课程信息中

### 8.3 课程学习流程
1. 用户登录系统
2. 进入课程学习页面，调用`/api/courses`获取课程列表
3. 浏览课程列表，选择感兴趣的课程
4. 点击课程，进入课程详情页，调用`/api/courses/:id`获取课程详情
5. 前端根据课程类型选择对应的播放器（视频播放器或文档预览器）
6. 用户开始学习，系统记录学习进度
7. 学习完成后，用户可以参加课程关联的考试

### 8.4 在线考试流程
1. 用户进入考试中心，调用`/api/exams`获取考试列表
2. 选择要参加的考试，点击开始考试
3. 前端调用`/api/exams/:id`获取考试详情和题目
4. 系统展示题目，计时开始
5. 用户答题，前端保存答案
6. 用户提交答案，前端调用`/api/exams/:id/submit`
7. 后端自动评分，返回考试结果
8. 前端展示考试结果和详细解析
9. 更新考试状态和成绩

### 8.5 AI互动流程
1. 用户进入AI互动页面
2. 在输入框中输入问题
3. 前端将问题发送到后端`/api/ai/chat`
4. 后端调用DeepSeek API获取AI回复
5. 后端返回AI回复给前端
6. 前端展示AI回复，保存对话历史
7. 用户可以继续提问，系统基于上下文生成回复

## 9. 安全设计

### 9.1 认证与授权
- 使用JWT进行身份验证，令牌有效期为7天
- 密码采用bcryptjs加密存储，使用盐值增强安全性
- 基于角色的访问控制（RBAC），限制用户对资源的访问
- 敏感操作需要权限验证

### 9.2 数据安全
- 数据库连接使用加密
- 敏感数据传输使用HTTPS
- 定期数据备份
- 数据访问日志记录
- 防止SQL注入攻击，使用Sequelize的参数化查询

### 9.3 接口安全
- 实现API限流，防止恶意请求
- 使用CORS限制跨域请求，只允许指定域名访问
- 输入参数验证和过滤，防止XSS攻击
- 使用Helmet设置安全HTTP头，如Content-Security-Policy、X-Content-Type-Options等
- 配置Content Security Policy (CSP)，允许iframe访问指定域名

### 9.4 内容安全
- 上传文件类型验证，只允许指定类型的文件
- 文件上传目录限制，防止路径遍历攻击
- 上传文件名重命名，防止恶意文件名
- 限制文件大小，防止DOS攻击

## 10. 部署与运维

### 10.1 部署架构
- **前端**：静态文件部署在CDN或Web服务器
- **后端**：Node.js应用部署在服务器或容器
- **数据库**：MySQL部署在独立服务器或云服务
- **对象存储**：Minio部署在独立服务器或使用云服务

### 10.2 环境变量配置
系统使用环境变量管理配置，主要包括：
- **服务器配置**：PORT、NODE_ENV
- **数据库配置**：DB_HOST、DB_PORT、DB_NAME、DB_USER、DB_PASSWORD
- **JWT配置**：JWT_SECRET、JWT_EXPIRES_IN
- **Minio配置**：MINIO_ENDPOINT、MINIO_PORT、MINIO_ACCESS_KEY、MINIO_SECRET_KEY、MINIO_BUCKET、MINIO_USE_SSL
- **CORS配置**：CORS_ORIGIN

### 10.3 日志管理
- 系统日志记录：记录系统运行状态和错误信息
- 访问日志记录：记录API请求和响应
- 错误日志记录：记录系统错误和异常
- 日志轮转和归档：定期归档日志，防止日志文件过大

### 10.4 监控与告警
- 系统运行状态监控：监控CPU、内存、磁盘使用率
- 数据库性能监控：监控查询响应时间、连接数、慢查询
- API请求监控：监控API请求量、响应时间、错误率
- 错误告警机制：当系统出现错误或异常时，发送告警通知

### 10.5 部署脚本
- **前端构建脚本**：`npm run build` - 构建前端静态文件
- **后端构建脚本**：`npm run build` - 编译TypeScript代码
- **后端启动脚本**：`npm run start` - 启动生产服务器
- **开发服务器脚本**：`npm run dev` - 启动开发服务器

## 11. 未来规划

### 11.1 功能扩展
- 支持更多媒体格式，如音频、PDF、PPT等
- 实现学习路径推荐，基于用户学习行为
- 添加社交学习功能，支持用户间互动
- 支持离线学习，允许用户下载课程资源
- 集成更多AI功能，如自动课程生成、智能答疑等
- 支持多语言，满足国际化需求
- 添加学习证书功能，支持课程完成后颁发证书

### 11.2 技术升级
- 前端框架升级：考虑使用Next.js进行服务端渲染
- 后端架构优化：引入微服务架构，提高系统可扩展性
- 数据库性能优化：考虑使用Redis缓存热点数据
- 引入容器化部署：使用Docker和Kubernetes管理部署
- 实现CI/CD流程，自动化构建和部署

### 11.3 性能优化
- 前端性能优化：代码分割、懒加载、图片优化
- 后端API性能优化：数据库索引优化、查询优化
- 资源加载优化：使用CDN加速静态资源加载
- 缓存策略优化：合理使用浏览器缓存和服务器缓存

## 12. 结论

智能培训平台是一个功能完整、架构清晰的在线培训解决方案，采用现代技术栈，支持多种功能模块，提供良好的用户体验。系统设计考虑了安全性、可扩展性和可维护性，能够满足不同规模组织的培训需求。

通过不断的功能扩展和技术升级，系统将能够更好地适应未来的培训需求，为用户提供更优质的学习体验。系统的前后端分离架构和RESTful API设计，使得系统具有良好的可扩展性和可集成性，能够与其他系统进行无缝集成。

系统的安全设计考虑了多种安全威胁，包括认证授权、数据安全、接口安全和内容安全，确保系统能够安全稳定地运行。部署和运维设计考虑了系统的可靠性和可维护性，能够支持系统的长期运行和演进。

智能培训平台的设计和实现，将为企业和组织提供一个高效、便捷、安全的在线培训解决方案，帮助他们提升培训效率和员工学习体验，促进知识传播和人才培养。