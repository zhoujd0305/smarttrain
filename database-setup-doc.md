# 智能培训平台数据库设置文档

## 1. 数据库基本信息

### 1.1 MySQL 配置（旧）

| 配置项 | 取值 | 说明 |
|-------|------|------|
| 数据库名称 | `smarttrain` | 项目主数据库 |
| 数据库类型 | MySQL | 关系型数据库 |
| 主机地址 | `localhost` | 本地开发环境 |
| 端口号 | `3306` | MySQL默认端口 |
| 用户名 | `root` | 数据库管理员用户 |
| 密码 | `Ljx125800!` | 数据库密码 |
| 字符集 | `utf8mb4` | 支持全Unicode字符 |
| 排序规则 | `utf8mb4_unicode_ci` | 不区分大小写的Unicode排序 |

### 1.2 PostgreSQL 配置（新）

| 配置项 | 取值 | 说明 |
|-------|------|------|
| 数据库名称 | `smarttrain` | 项目主数据库 |
| 数据库类型 | PostgreSQL 18 | 关系型数据库 |
| 主机地址 | `localhost` | 本地开发环境 |
| 端口号 | `5432` | PostgreSQL默认端口 |
| 用户名 | `root` | 数据库管理员用户 |
| 密码 | `Ljx125800!` | 数据库密码 |
| 字符集 | `UTF8` | 支持全Unicode字符 |
| 排序规则 | `en_US.utf8` | 不区分大小写的Unicode排序 |
| 所有者 | `postgres` | 数据库所有者 |
| 扩展 | `uuid-ossp` | 用于生成UUID |

## 2. 数据库表结构

### 2.1 用户表 (`users`)

| 字段名 | 数据类型 | 约束 | 描述 |
|-------|---------|------|------|
| `id` | `UUID` | `PRIMARY KEY, DEFAULT UUIDV4` | 用户唯一标识 |
| `name` | `VARCHAR(100)` | `NOT NULL` | 用户名 |
| `email` | `VARCHAR(100)` | `NOT NULL, UNIQUE, isEmail` | 邮箱地址 |
| `password` | `VARCHAR(255)` | `NOT NULL` | 加密后的密码 |
| `avatar` | `VARCHAR(255)` | `NOT NULL, DEFAULT 'https://via.placeholder.com/150'` | 用户头像URL |
| `department` | `VARCHAR(100)` | `NOT NULL` | 所属部门 |
| `role` | `ENUM('ADMIN', 'EMPLOYEE')` | `NOT NULL, DEFAULT 'EMPLOYEE'` | 用户角色 |
| `status` | `ENUM('active', 'suspended')` | `NOT NULL, DEFAULT 'active'` | 账户状态 |
| `lastActive` | `DATE` | `NULL` | 最后活跃时间 |
| `createdAt` | `DATETIME` | `NOT NULL, DEFAULT CURRENT_TIMESTAMP` | 创建时间 |
| `updatedAt` | `DATETIME` | `NOT NULL, DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | 更新时间 |

### 2.2 课程表 (`courses`)

| 字段名 | 数据类型 | 约束 | 描述 |
|-------|---------|------|------|
| `id` | `UUID` | `PRIMARY KEY, DEFAULT UUIDV4` | 课程唯一标识 |
| `title` | `VARCHAR(255)` | `NOT NULL` | 课程标题 |
| `thumbnail` | `VARCHAR(255)` | `NOT NULL` | 课程缩略图URL |
| `duration` | `VARCHAR(50)` | `NOT NULL` | 课程时长 |
| `author` | `VARCHAR(100)` | `NOT NULL` | 课程作者 |
| `progress` | `INTEGER` | `NOT NULL, DEFAULT 0, min:0, max:100` | 课程进度 |
| `status` | `ENUM('published', 'draft', 'processing')` | `NOT NULL, DEFAULT 'draft'` | 课程状态 |
| `department` | `VARCHAR(100)` | `NULL` | 所属部门 |
| `description` | `TEXT` | `NULL` | 课程描述 |
| `resourceUrl` | `VARCHAR(255)` | `NULL` | 资源URL |
| `type` | `ENUM('video', 'document')` | `NOT NULL` | 课程类型 |
| `fileId` | `UUID` | `NULL, FOREIGN KEY (fileId) REFERENCES files(id) ON DELETE SET NULL` | 关联文件ID |
| `createdAt` | `DATETIME` | `NOT NULL, DEFAULT CURRENT_TIMESTAMP` | 创建时间 |
| `updatedAt` | `DATETIME` | `NOT NULL, DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | 更新时间 |

### 2.3 考试表 (`exams`)

| 字段名 | 数据类型 | 约束 | 描述 |
|-------|---------|------|------|
| `id` | `UUID` | `PRIMARY KEY, DEFAULT UUIDV4` | 考试唯一标识 |
| `title` | `VARCHAR(255)` | `NOT NULL` | 考试标题 |
| `courseId` | `UUID` | `NOT NULL, FOREIGN KEY (courseId) REFERENCES courses(id)` | 关联课程ID |
| `score` | `FLOAT` | `NULL` | 考试分数 |
| `totalQuestions` | `INTEGER` | `NOT NULL` | 题目总数 |
| `status` | `ENUM('pending', 'completed', 'draft', 'failed')` | `NOT NULL, DEFAULT 'pending'` | 考试状态 |
| `dateCompleted` | `DATE` | `NULL` | 完成日期 |
| `durationMinutes` | `INTEGER` | `NOT NULL` | 考试时长（分钟） |
| `allowedAttempts` | `INTEGER` | `NOT NULL, DEFAULT 3` | 允许尝试次数 |
| `attemptsUsed` | `INTEGER` | `NOT NULL, DEFAULT 0` | 已使用尝试次数 |
| `deadline` | `DATE` | `NOT NULL` | 截止日期 |
| `passingScore` | `FLOAT` | `NOT NULL, DEFAULT 60` | 及格分数 |
| `createdAt` | `DATETIME` | `NOT NULL, DEFAULT CURRENT_TIMESTAMP` | 创建时间 |
| `updatedAt` | `DATETIME` | `NOT NULL, DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | 更新时间 |

### 2.4 题目表 (`questions`)

| 字段名 | 数据类型 | 约束 | 描述 |
|-------|---------|------|------|
| `id` | `UUID` | `PRIMARY KEY, DEFAULT UUIDV4` | 题目唯一标识 |
| `examId` | `UUID` | `NOT NULL, FOREIGN KEY (examId) REFERENCES exams(id)` | 关联考试ID |
| `text` | `TEXT` | `NOT NULL` | 题目内容 |
| `type` | `ENUM('single_choice', 'true_false', 'fill_in_the_blank')` | `NOT NULL` | 题目类型 |
| `options` | `JSON` | `NOT NULL, DEFAULT []` | 选项列表（JSON格式） |
| `correctAnswer` | `VARCHAR(255)` | `NOT NULL` | 正确答案 |
| `createdAt` | `DATETIME` | `NOT NULL, DEFAULT CURRENT_TIMESTAMP` | 创建时间 |
| `updatedAt` | `DATETIME` | `NOT NULL, DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | 更新时间 |

### 2.5 通知表 (`notifications`)

| 字段名 | 数据类型 | 约束 | 描述 |
|-------|---------|------|------|
| `id` | `UUID` | `PRIMARY KEY, DEFAULT UUIDV4` | 通知唯一标识 |
| `userId` | `UUID` | `NOT NULL, FOREIGN KEY (userId) REFERENCES users(id)` | 关联用户ID |
| `type` | `ENUM('course', 'system', 'reminder', 'chat')` | `NOT NULL` | 通知类型 |
| `title` | `VARCHAR(255)` | `NOT NULL` | 通知标题 |
| `content` | `TEXT` | `NOT NULL` | 通知内容 |
| `read` | `BOOLEAN` | `NOT NULL, DEFAULT false` | 是否已读 |
| `sender` | `VARCHAR(100)` | `NULL` | 发送者 |
| `avatar` | `VARCHAR(255)` | `NULL` | 发送者头像 |
| `createdAt` | `DATETIME` | `NOT NULL, DEFAULT CURRENT_TIMESTAMP` | 创建时间 |
| `updatedAt` | `DATETIME` | `NOT NULL, DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | 更新时间 |

### 2.6 文件表 (`files`)

| 字段名 | 数据类型 | 约束 | 描述 |
|-------|---------|------|------|
| `id` | `UUID` | `PRIMARY KEY, DEFAULT UUIDV4` | 文件唯一标识 |
| `filename` | `VARCHAR(255)` | `NOT NULL` | 文件名 |
| `path` | `VARCHAR(255)` | `NOT NULL` | 文件存储路径 |
| `mimetype` | `VARCHAR(100)` | `NOT NULL` | 文件MIME类型 |
| `size` | `BIGINT` | `NOT NULL` | 文件大小（字节） |
| `url` | `VARCHAR(255)` | `NOT NULL` | 文件访问URL |
| `status` | `ENUM('active', 'deleted')` | `NOT NULL, DEFAULT 'active'` | 文件状态 |
| `version` | `INTEGER` | `NOT NULL, DEFAULT 1` | 文件版本 |
| `createdAt` | `DATETIME` | `NOT NULL, DEFAULT CURRENT_TIMESTAMP` | 创建时间 |
| `updatedAt` | `DATETIME` | `NOT NULL, DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | 更新时间 |

## 3. 表关系图

```
┌─────────────────┐     ┌─────────────────┐
│     users       │     │ notifications   │
├─────────────────┤     ├─────────────────┤
│ id (PK)         │────▶│ userId (FK)     │
│ name            │     │ type            │
│ email           │     │ title           │
│ password        │     │ content         │
│ ...             │     │ ...             │
└─────────────────┘     └─────────────────┘

┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│    courses      │     │      exams      │     │    questions    │
├─────────────────┤     ├─────────────────┤     ├─────────────────┤
│ id (PK)         │────▶│ courseId (FK)   │────▶│ examId (FK)     │
│ title           │     │ title           │     │ text            │
│ thumbnail       │     │ score           │     │ type            │
│ ...             │     │ ...             │     │ options         │
│ fileId (FK)     │     └─────────────────┘     │ ...             │
└──────────┬──────┘                             └─────────────────┘
           │
           ▼
┌─────────────────┐
│      files      │
├─────────────────┤
│ id (PK)         │
│ filename        │
│ path            │
│ mimetype        │
│ ...             │
└─────────────────┘
```

## 4. 数据库初始化脚本

### 4.1 创建数据库

```sql
CREATE DATABASE IF NOT EXISTS `smarttrain` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `smarttrain`;
```

### 4.2 创建用户表

```sql
CREATE TABLE IF NOT EXISTS `users` (
  `id` VARCHAR(36) NOT NULL PRIMARY KEY,
  `name` VARCHAR(100) NOT NULL,
  `email` VARCHAR(100) NOT NULL UNIQUE,
  `password` VARCHAR(255) NOT NULL,
  `avatar` VARCHAR(255) NOT NULL DEFAULT 'https://via.placeholder.com/150',
  `department` VARCHAR(100) NOT NULL,
  `role` ENUM('ADMIN', 'EMPLOYEE') NOT NULL DEFAULT 'EMPLOYEE',
  `status` ENUM('active', 'suspended') NOT NULL DEFAULT 'active',
  `lastActive` DATE NULL,
  `createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### 4.3 创建文件表

```sql
CREATE TABLE IF NOT EXISTS `files` (
  `id` VARCHAR(36) NOT NULL PRIMARY KEY,
  `filename` VARCHAR(255) NOT NULL,
  `path` VARCHAR(255) NOT NULL,
  `mimetype` VARCHAR(100) NOT NULL,
  `size` BIGINT NOT NULL,
  `url` VARCHAR(255) NOT NULL,
  `status` ENUM('active', 'deleted') NOT NULL DEFAULT 'active',
  `version` INTEGER NOT NULL DEFAULT 1,
  `createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### 4.4 创建课程表

```sql
CREATE TABLE IF NOT EXISTS `courses` (
  `id` VARCHAR(36) NOT NULL PRIMARY KEY,
  `title` VARCHAR(255) NOT NULL,
  `thumbnail` VARCHAR(255) NOT NULL,
  `duration` VARCHAR(50) NOT NULL,
  `author` VARCHAR(100) NOT NULL,
  `progress` INTEGER NOT NULL DEFAULT 0,
  `status` ENUM('published', 'draft', 'processing') NOT NULL DEFAULT 'draft',
  `department` VARCHAR(100) NULL,
  `description` TEXT NULL,
  `resourceUrl` VARCHAR(255) NULL,
  `type` ENUM('video', 'document') NOT NULL,
  `fileId` VARCHAR(36) NULL,
  `createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`fileId`) REFERENCES `files`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### 4.5 创建考试表

```sql
CREATE TABLE IF NOT EXISTS `exams` (
  `id` VARCHAR(36) NOT NULL PRIMARY KEY,
  `title` VARCHAR(255) NOT NULL,
  `courseId` VARCHAR(36) NOT NULL,
  `score` FLOAT NULL,
  `totalQuestions` INTEGER NOT NULL,
  `status` ENUM('pending', 'completed', 'draft', 'failed') NOT NULL DEFAULT 'pending',
  `dateCompleted` DATE NULL,
  `durationMinutes` INTEGER NOT NULL,
  `allowedAttempts` INTEGER NOT NULL DEFAULT 3,
  `attemptsUsed` INTEGER NOT NULL DEFAULT 0,
  `deadline` DATE NOT NULL,
  `passingScore` FLOAT NOT NULL DEFAULT 60,
  `createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`courseId`) REFERENCES `courses`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### 4.6 创建题目表

```sql
CREATE TABLE IF NOT EXISTS `questions` (
  `id` VARCHAR(36) NOT NULL PRIMARY KEY,
  `examId` VARCHAR(36) NOT NULL,
  `text` TEXT NOT NULL,
  `type` ENUM('single_choice', 'true_false', 'fill_in_the_blank') NOT NULL,
  `options` JSON NOT NULL DEFAULT '[]',
  `correctAnswer` VARCHAR(255) NOT NULL,
  `createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`examId`) REFERENCES `exams`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### 4.7 创建通知表

```sql
CREATE TABLE IF NOT EXISTS `notifications` (
  `id` VARCHAR(36) NOT NULL PRIMARY KEY,
  `userId` VARCHAR(36) NOT NULL,
  `type` ENUM('course', 'system', 'reminder', 'chat') NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `content` TEXT NOT NULL,
  `read` BOOLEAN NOT NULL DEFAULT false,
  `sender` VARCHAR(100) NULL,
  `avatar` VARCHAR(255) NULL,
  `createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`userId`) REFERENCES `users`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

## 5. 数据库连接配置

### 5.1 后端配置文件

后端使用Sequelize ORM连接数据库，配置信息位于 `backend/.env` 文件中：

```env
# Database Configuration
DB_NAME=smarttrain
DB_USER=root
DB_PASSWORD=Ljx125800!
DB_HOST=localhost
DB_PORT=3306
```

### 5.2 连接代码示例

```typescript
// backend/src/models/index.ts
import { Sequelize } from 'sequelize';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables
const envPath = path.resolve(__dirname, '../../.env');
dotenv.config({ path: envPath });

const sequelize = new Sequelize(
  process.env.DB_NAME || 'smarttrain',
  process.env.DB_USER || 'root',
  process.env.DB_PASSWORD || 'Ljx125800!',
  {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306'),
    dialect: 'mysql',
    logging: process.env.NODE_ENV === 'development' ? console.log : false,
    dialectOptions: {
      timezone: '+08:00',
    },
    timezone: '+08:00',
  }
);

export default sequelize;
```

## 6. 数据库使用说明

### 6.1 启动数据库服务

确保MySQL服务已启动：

```bash
# Windows
net start mysql

# Linux/macOS
sudo service mysql start
```

### 6.2 运行初始化脚本

#### 6.2.1 MySQL 初始化（旧）

使用MySQL客户端运行初始化脚本：

```bash
mysql -u root -p < database-setup.sql
```

#### 6.2.2 PostgreSQL 初始化（新）

使用PostgreSQL客户端运行初始化脚本：

```bash
psql -U postgres -f database-setup-postgres.sql
```

### 6.3 验证连接

启动后端服务后，Sequelize会自动测试数据库连接：

```bash
cd backend
npm run dev
```

如果连接成功，将看到以下日志：
```
Database connection has been established successfully.
Database synced successfully.
```

### 6.4 数据库迁移

后端使用Sequelize的自动同步功能，启动时会自动创建或更新表结构：

```typescript
// 自动同步表结构（开发环境）
await sequelize.sync({
  alter: true, // 更新现有表结构
  logging: console.log
});
```

## 7. 维护与优化

### 7.1 定期备份

#### 7.1.1 MySQL 备份与恢复（旧）

```bash
# 备份整个数据库
mysqldump -u root -p smarttrain > smarttrain_backup.sql

# 恢复数据库
mysql -u root -p smarttrain < smarttrain_backup.sql
```

#### 7.1.2 PostgreSQL 备份与恢复（新）

```bash
# 备份整个数据库
pg_dump -U postgres smarttrain > smarttrain_backup.sql

# 恢复数据库
psql -U postgres -d smarttrain < smarttrain_backup.sql
```

### 7.2 索引优化

根据查询需求，可以为频繁查询的字段添加索引：

```sql
-- 为courses表的title字段添加索引
CREATE INDEX idx_courses_title ON courses(title);

-- 为exams表的courseId字段添加索引
CREATE INDEX idx_exams_courseId ON exams(courseId);
```

### 7.3 数据清理

定期清理过期数据或软删除标记为deleted的数据：

```sql
-- 清理已删除的文件
DELETE FROM files WHERE status = 'deleted' AND updatedAt < DATE_SUB(NOW(), INTERVAL 30 DAY);
```

## 8. 常见问题与解决方案

### 8.1 连接失败

**问题**：无法连接到数据库

**MySQL 解决方案**：
1. 检查MySQL服务是否正在运行
2. 验证数据库名称、用户名和密码是否正确
3. 确保MySQL允许远程连接（如果使用非本地连接）
4. 检查防火墙设置，确保3306端口已开放

**PostgreSQL 解决方案**：
1. 检查PostgreSQL服务是否正在运行
2. 验证数据库名称、用户名和密码是否正确
3. 确保PostgreSQL允许远程连接（如果使用非本地连接）
4. 检查防火墙设置，确保5432端口已开放
5. 检查`pg_hba.conf`文件中的访问控制配置

### 8.2 表结构不匹配

**问题**：应用程序报错，提示表结构不匹配

**解决方案**：
1. 确保已运行最新的初始化脚本
2. 检查Sequelize模型定义是否与数据库表结构一致
3. 重启后端服务，让Sequelize自动同步表结构
4. 对于PostgreSQL，确保`uuid-ossp`扩展已安装

### 8.3 性能问题

**问题**：查询速度慢

**MySQL 解决方案**：
1. 为频繁查询的字段添加索引
2. 优化SQL查询，避免全表扫描
3. 考虑使用缓存机制
4. 定期清理无用数据

**PostgreSQL 解决方案**：
1. 为频繁查询的字段添加索引
2. 优化SQL查询，利用PostgreSQL的执行计划
3. 配置PostgreSQL的并行查询参数
4. 考虑使用向量索引（PostgreSQL 18新特性）
5. 利用PostgreSQL的JSONB增强功能优化JSON数据查询
6. 定期VACUUM和ANALYZE表
7. 考虑使用分区表优化大数据量查询

## 9. 版本历史

| 版本 | 日期 | 变更内容 |
|------|------|----------|
| 1.0 | 2025-12-02 | 初始版本，包含完整的数据库设计和初始化脚本 |

## 10. 相关文档

- [后端设计文档](backend-design-doc.md)
- [API接口文档](api-doc.md)
- [项目架构文档](architecture-doc.md)

---

**文档作者**：智能培训平台开发团队  
**创建日期**：2025-12-02  
**最后更新**：2025-12-02