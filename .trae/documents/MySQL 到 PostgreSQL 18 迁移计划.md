# MySQL 到 PostgreSQL 18 迁移计划

## 1. 迁移概述

将智能培训平台从 MySQL 8.x 迁移到 PostgreSQL 18，确保数据无损迁移、SQL 语法兼容、业务逻辑正常运行，并适配 PostgreSQL 18 新特性。

## 2. 迁移步骤

### 2.1 环境准备

1. **安装 PostgreSQL 18**

   * 配置 PostgreSQL 18 环境

   * 创建数据库和用户

   * 配置权限和连接参数

2. **安装 pg 依赖**

   * 安装 PostgreSQL 驱动：`npm install pg pg-hstore`

### 2.2 数据库连接配置修改

1. **更新环境变量配置**

   * 修改 `.env` 文件中的数据库配置，将端口改为 5432

   * 添加 PostgreSQL 特定配置

2. **修改 Sequelize 连接配置**

   * 将 `backend/src/models/index.ts` 中的 `dialect` 从 `mysql` 改为 `postgres`

   * 调整 `dialectOptions` 以适配 PostgreSQL

### 2.3 数据类型映射

1. **调整模型定义**

   * UUID 类型：保持不变（Sequelize 自动处理）

   * ENUM 类型：PostgreSQL 支持 ENUM，但需要特殊处理

   * DATETIME 类型：映射到 PostgreSQL 的 TIMESTAMP WITH TIME ZONE

   * INT/BIGINT 类型：保持不变

   * VARCHAR 类型：保持不变

2. **修改模型文件**

   * 更新所有模型文件中的数据类型定义

   * 处理 ENUM 类型的 PostgreSQL 兼容性

### 2.4 数据库初始化脚本迁移

1. **转换 SQL 脚本**

   * 将 `database-setup-doc.md` 中的 MySQL 脚本转换为 PostgreSQL 脚本

   * 调整 CREATE DATABASE 语法

   * 修改 ENGINE=InnoDB 为 PostgreSQL 存储引擎

   * 调整字符集和排序规则

   * 处理 DEFAULT CURRENT\_TIMESTAMP ON UPDATE CURRENT\_TIMESTAMP（PostgreSQL 使用触发器或 GENERATED ALWAYS AS）

2. **创建 PostgreSQL 初始化脚本**

   * 生成 PostgreSQL 版本的数据库创建脚本

   * 生成表创建脚本

   * 生成索引和约束脚本

### 2.5 数据迁移

1. **使用工具迁移数据**

   * 使用 pgloader 或其他工具从 MySQL 迁移数据到 PostgreSQL

   * 验证数据完整性

   * 检查数据一致性

2. **手动迁移特殊数据（优先写脚本完成）**

   * 处理 ENUM 类型数据

   * 处理日期时间类型数据

   * 处理外键约束

### 2.6 应用代码调整

1. **修改 SQL 查询**

   * 处理 LIMIT/OFFSET 语法（保持不变）

   * 处理 GROUP BY 语法差异

   * 处理日期函数差异（如 NOW() 改为 CURRENT\_TIMESTAMP）

   * 处理字符串函数差异

2. **调整 Sequelize 查询**

   * 处理 Sequelize 中 MySQL 特定的查询选项

   * 调整分页查询

   * 处理事务差异

### 2.7 测试与验证

1. **单元测试**

   * 运行现有单元测试

   * 修复测试失败问题

2. **集成测试**

   * 测试数据库连接

   * 测试 API 接口

   * 测试业务流程

3. **性能测试**

   * 对比 MySQL 和 PostgreSQL 的性能

   * 优化 PostgreSQL 配置

   * 调整索引策略

### 2.8 适配 PostgreSQL 18 新特性

1. **并行查询优化**

   * 配置 PostgreSQL 18 并行查询参数

   * 优化复杂查询以利用并行执行

2. **向量索引**

   * 评估是否适合使用向量索引

   * 为合适的字段添加向量索引

3. **JSONB 增强**

   * 考虑将部分字段转换为 JSONB 类型

   * 利用 PostgreSQL 18 JSONB 新特性

4. **其他新特性**

   * 探索并适配其他 PostgreSQL 18 新特性

## 3. 关键注意事项

1. **数据类型兼容性**

   * 特别注意 ENUM 类型和日期时间类型的转换

   * 测试所有数据类型的读写操作

2. **SQL 语法差异**

   * 注意 MySQL 和 PostgreSQL 的 SQL 语法差异

   * 使用 Sequelize ORM 抽象数据库差异

3. **事务处理**

   * 验证事务处理逻辑

   * 测试并发场景

4. **性能优化**

   * 调整 PostgreSQL 配置参数

   * 优化索引策略

   * 利用 PostgreSQL 18 新特性提升性能

## 4. 迁移文件清单

1. **配置文件**

   * `backend/.env` - 更新数据库连接配置

   * `backend/src/models/index.ts` - 修改 Sequelize 连接配置

2. **模型文件**

   * 所有模型文件（User.ts, Course.ts, Exam.ts 等）- 调整数据类型

3. **迁移脚本**

   * `database-setup-postgres.sql` - PostgreSQL 初始化脚本

   * 数据迁移脚本

4. **文档更新**

   * `database-setup-doc.md` - 更新为 PostgreSQL 版本

   * `backend-design-doc.md` - 更新数据库技术栈

## 5. 迁移风险评估

1. **数据迁移风险**

   * 解决方案：使用可靠的迁移工具，验证数据完整性

2. **SQL 兼容性风险**

   * 解决方案：使用 ORM 抽象，测试所有查询

3. **性能风险**

   * 解决方案：优化 PostgreSQL 配置，调整索引策略

4. **业务中断风险**

   * 解决方案：制定详细的迁移计划，在非高峰期执行迁移

## 6. 迁移后优化

1. **性能优化**

   * 分析查询执行计划

   * 优化慢查询

   * 调整 PostgreSQL 配置参数

2. **安全加固**

   * 配置 PostgreSQL 安全参数

   * 定期备份策略

   * 监控和告警

3. **持续优化**

   * 利用 PostgreSQL 18

