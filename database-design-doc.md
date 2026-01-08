# 智能培训平台数据库设计文档

## 1. 数据库概述

本文档描述了智能培训平台后端使用的MySQL数据库设计，包括数据库名称、表结构、字段定义、约束关系等。

## 2. 数据库连接配置

| 配置项 | 值 | 说明 |
|-------|-----|------|
| 数据库名称 | smarttrain | 项目使用的数据库名称 |
| 主机 | localhost | 数据库服务器地址 |
| 端口 | 3306 | MySQL默认端口 |
| 用户名 | root | 数据库用户名 |
| 密码 | Ljx125800! | 数据库密码（实际使用时请修改） |

## 3. 表设计

### 3.1 users表

**表名**：users
**说明**：存储用户信息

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

### 3.2 courses表

**表名**：courses
**说明**：存储课程信息

| 字段名 | 数据类型 | 约束 | 描述 |
|--------|----------|------|------|
| id | UUID | PRIMARY KEY | 课程ID |
| title | VARCHAR(255) | NOT NULL | 课程标题 |
| thumbnail | VARCHAR(255) | NOT NULL | 缩略图URL |
| duration | VARCHAR(20) | NOT NULL | 时长 |
| author | VARCHAR(100) | NOT NULL | 作者 |
| progress | FLOAT | NOT NULL, DEFAULT 0 | 进度（0-100） |
| status | ENUM('published', 'draft', 'processing') | NOT NULL, DEFAULT 'draft' | 状态 |
| department | VARCHAR(100) | | 所属部门 |
| description | TEXT | | 课程描述 |
| resourceUrl | VARCHAR(255) | | 资源URL |
| type | ENUM('video', 'document') | NOT NULL | 资源类型 |
| fileId | UUID | FOREIGN KEY | 关联的文件ID |
| createdAt | DATETIME | NOT NULL | 创建时间 |
| updatedAt | DATETIME | NOT NULL | 更新时间 |

### 3.3 exams表

**表名**：exams
**说明**：存储考试信息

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

### 3.4 questions表

**表名**：questions
**说明**：存储考试题目信息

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

### 3.5 notifications表

**表名**：notifications
**说明**：存储通知信息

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

### 3.6 files表

**表名**：files
**说明**：存储文件信息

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

## 4. 表关系图

```
┌───────────┐     ┌───────────┐     ┌───────────┐
│   users   │     │  courses  │     │   files   │
└───────────┘     └───────────┘     └───────────┘
       │                 │                 │
       │                 │ 1:N             │ N:1
       │                 ▼                 │
       │           ┌───────────┐           │
       │           │   exams   │           │
       │           └───────────┘           │
       │                 │                 │
       │                 │ 1:N             │
       │                 ▼                 │
       │           ┌───────────┐           │
       │           │ questions │           │
       │           └───────────┘           │
       │                                   │
       │ 1:N                               │
       ▼                                   ▼
┌───────────┐                       ┌───────────┐
│notifications│                       │  courses  │
└───────────┘                       └───────────┘
```

## 5. 数据库初始化脚本

### 5.1 创建数据库

```sql
CREATE DATABASE IF NOT EXISTS smarttrain CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE smarttrain;
```

### 5.2 创建表

```sql
-- 创建users表
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  avatar VARCHAR(255),
  department VARCHAR(100),
  role ENUM('ADMIN', 'EMPLOYEE') NOT NULL DEFAULT 'EMPLOYEE',
  status ENUM('active', 'suspended') NOT NULL DEFAULT 'active',
  lastActive DATETIME,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 创建files表
CREATE TABLE IF NOT EXISTS files (
  id VARCHAR(36) PRIMARY KEY,
  filename VARCHAR(255) NOT NULL,
  path VARCHAR(255) NOT NULL,
  mimetype VARCHAR(100) NOT NULL,
  size BIGINT NOT NULL,
  url VARCHAR(255) NOT NULL,
  status ENUM('active', 'deleted') NOT NULL DEFAULT 'active',
  version INT NOT NULL DEFAULT 1,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 创建courses表
CREATE TABLE IF NOT EXISTS courses (
  id VARCHAR(36) PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  thumbnail VARCHAR(255) NOT NULL,
  duration VARCHAR(20) NOT NULL,
  author VARCHAR(100) NOT NULL,
  progress FLOAT NOT NULL DEFAULT 0,
  status ENUM('published', 'draft', 'processing') NOT NULL DEFAULT 'draft',
  department VARCHAR(100),
  description TEXT,
  resourceUrl VARCHAR(255),
  type ENUM('video', 'document') NOT NULL,
  fileId VARCHAR(36),
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (fileId) REFERENCES files(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 创建exams表
CREATE TABLE IF NOT EXISTS exams (
  id VARCHAR(36) PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  courseId VARCHAR(36) NOT NULL,
  score FLOAT,
  totalQuestions INT NOT NULL,
  status ENUM('pending', 'completed', 'draft', 'failed') NOT NULL DEFAULT 'pending',
  dateCompleted DATETIME,
  durationMinutes INT NOT NULL,
  allowedAttempts INT NOT NULL DEFAULT 3,
  attemptsUsed INT NOT NULL DEFAULT 0,
  deadline DATETIME NOT NULL,
  passingScore FLOAT NOT NULL DEFAULT 60,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (courseId) REFERENCES courses(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 创建questions表
CREATE TABLE IF NOT EXISTS questions (
  id VARCHAR(36) PRIMARY KEY,
  examId VARCHAR(36) NOT NULL,
  text TEXT NOT NULL,
  type ENUM('single_choice', 'true_false', 'fill_in_the_blank') NOT NULL,
  options JSON NOT NULL DEFAULT '[]',
  correctAnswer VARCHAR(255) NOT NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (examId) REFERENCES exams(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 创建notifications表
CREATE TABLE IF NOT EXISTS notifications (
  id VARCHAR(36) PRIMARY KEY,
  userId VARCHAR(36) NOT NULL,
  type ENUM('course', 'system', 'reminder', 'chat') NOT NULL,
  title VARCHAR(255) NOT NULL,
  content TEXT NOT NULL,
  read TINYINT(1) NOT NULL DEFAULT 0,
  sender VARCHAR(100),
  avatar VARCHAR(255),
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### 5.3 插入初始数据

```sql
-- 插入初始管理员用户
INSERT INTO users (id, name, email, password, role) VALUES 
('admin-001', '管理员', 'admin@example.com', '$2a$10$e9f8e4b5d3c2b1a0a9b8c7d6e5f4e3d2c1b0a9b8c7d6e5f4e3d2c1b0a9b8c7d6', 'ADMIN');

-- 插入初始部门数据
INSERT INTO users (id, name, email, password, department, role) VALUES 
('user-001', '张三', 'zhangsan@example.com', '$2a$10$e9f8e4b5d3c2b1a0a9b8c7d6e5f4e3d2c1b0a9b8c7d6e5f4e3d2c1b0a9b8c7d6', 'Human Resources', 'EMPLOYEE'),
('user-002', '李四', 'lisi@example.com', '$2a$10$e9f8e4b5d3c2b1a0a9b8c7d6e5f4e3d2c1b0a9b8c7d6e5f4e3d2c1b0a9b8c7d6', 'IT', 'EMPLOYEE'),
('user-003', '王五', 'wangwu@example.com', '$2a$10$e9f8e4b5d3c2b1a0a9b8c7d6e5f4e3d2c1b0a9b8c7d6e5f4e3d2c1b0a9b8c7d6', 'Sales', 'EMPLOYEE');
```

## 6. 数据库使用说明

### 6.1 使用MySQL命令行创建数据库

1. 登录MySQL：
   ```bash
   mysql -u root -p
   ```

2. 执行初始化脚本：
   ```bash
   source /path/to/database-init.sql
   ```

### 6.2 使用MySQL Workbench创建数据库

1. 打开MySQL Workbench，连接到本地MySQL服务器
2. 点击"File" -> "Open SQL Script"，选择数据库初始化脚本
3. 点击"Execute"按钮执行脚本

### 6.3 配置后端连接

确保后端配置文件（.env）中的数据库连接信息与本地数据库一致：

```env
DB_HOST=localhost
DB_PORT=3306
DB_NAME=smarttrain
DB_USER=root
DB_PASSWORD=your_password
```

## 7. 注意事项

1. 确保MySQL版本为8.0或以上，支持JSON数据类型和ENUM类型
2. 数据库字符集使用utf8mb4，支持中文和表情符号
3. 密码使用bcrypt加密存储，示例中的密码为占位符，实际使用时请生成真实的bcrypt密码
4. 定期备份数据库，防止数据丢失
5. 生产环境中，建议创建专用的数据库用户，避免使用root用户

## 8. 维护与优化

1. 定期优化表结构，使用`OPTIMIZE TABLE`命令
2. 为频繁查询的字段创建索引
3. 监控数据库性能，使用`EXPLAIN`命令分析查询语句
4. 定期清理过期数据，特别是日志和临时数据
5. 考虑使用读写分离，提高系统性能

## 9. 版本历史

| 版本 | 日期 | 描述 |
|------|------|------|
| 1.0 | 2025-12-02 | 初始版本，包含users、courses、exams、questions、notifications、files表 |

---

**说明**：本文档基于智能培训平台后端代码生成，实际使用时请根据最新的代码调整。