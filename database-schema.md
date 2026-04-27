# 前滩31智能培训平台 - 数据库表结构文档

## 目录

- [一、用户管理模块](#一用户管理模块)
- [二、课程管理模块](#二课程管理模块)
- [三、考试模块](#三考试模块)
- [四、积分商城模块](#四积分商城模块)
- [五、组织管理模块](#五组织管理模块)
- [六、标签系统模块](#六标签系统模块)
- [七、通知系统模块](#七通知系统模块)
- [八、系统日志模块](#八系统日志模块)
- [数据库关系图](#数据库关系图)

---

## 一、用户管理模块

### 1. users（用户表）

| 字段名 | 类型 | 约束 | 说明 |
|--------|------|------|------|
| id | UUID | PRIMARY KEY | 用户ID |
| name | VARCHAR(100) | NOT NULL | 姓名 |
| email | VARCHAR(100) | NOT NULL, UNIQUE | 邮箱 |
| password | VARCHAR(255) | NOT NULL | 密码 |
| avatar | VARCHAR(255) | NOT NULL, DEFAULT | 头像URL |
| department | VARCHAR(100) | NOT NULL | 部门 |
| role | VARCHAR | NOT NULL, DEFAULT 'EMPLOYEE' | 角色（ADMIN/EMPLOYEE/ENTERPRISE_ADMIN）|
| status | VARCHAR | NOT NULL, DEFAULT 'active' | 状态（active/suspended）|
| last_active | TIMESTAMP | NULL | 最后活跃时间 |
| created_at | TIMESTAMP | NOT NULL | 创建时间 |
| updated_at | TIMESTAMP | NOT NULL | 更新时间 |
| salt | VARCHAR(255) | NOT NULL | 密码盐值 |
| is_active | BOOLEAN | NOT NULL, DEFAULT TRUE | 是否激活 |
| is_lock | BOOLEAN | NOT NULL, DEFAULT FALSE | 是否锁定 |
| is_frozen | BOOLEAN | NOT NULL, DEFAULT FALSE | 是否冻结 |
| login_id | VARCHAR(100) | UNIQUE | 登录ID |
| point_balance | INTEGER | NOT NULL, DEFAULT 0 | 积分余额 |

---

## 二、课程管理模块

### 2. courses（课程表）

| 字段名 | 类型 | 约束 | 说明 |
|--------|------|------|------|
| id | UUID | PRIMARY KEY | 课程ID |
| title | VARCHAR(255) | NOT NULL | 课程标题 |
| thumbnail | VARCHAR(255) | NOT NULL | 缩略图URL |
| duration | INTEGER | NOT NULL | 课程时长（秒）|
| author | VARCHAR(100) | NOT NULL | 作者 |
| progress | INT | NOT NULL, DEFAULT 0 | 进度百分比 |
| status | VARCHAR | NOT NULL, DEFAULT 'draft' | 状态（published/draft/processing）|
| department | VARCHAR(100) | NULL | 所属部门 |
| description | TEXT | NULL | 课程描述 |
| resource_url | VARCHAR(255) | NULL | 资源URL |
| type | VARCHAR | NOT NULL | 类型（video/document）|
| file_id | UUID | NULL, FOREIGN KEY | 关联文件ID |
| created_at | TIMESTAMP | NOT NULL | 创建时间 |
| updated_at | TIMESTAMP | NOT NULL | 更新时间 |
| sort_order | INT | DEFAULT 0 | 排序顺序 |
| is_pinned | BOOLEAN | DEFAULT FALSE | 是否置顶 |

### 3. files（文件表）

| 字段名 | 类型 | 约束 | 说明 |
|--------|------|------|------|
| id | UUID | PRIMARY KEY | 文件ID |
| filename | VARCHAR(255) | NOT NULL | 文件名 |
| original_name | VARCHAR(255) | NOT NULL | 原始文件名 |
| path | VARCHAR(255) | NOT NULL | 文件路径 |
| mimetype | VARCHAR(100) | NOT NULL | MIME类型 |
| size | BIGINT | NOT NULL | 文件大小 |
| url | VARCHAR(255) | NOT NULL | 访问URL |
| status | VARCHAR | NOT NULL, DEFAULT 'active' | 状态 |
| version | INT | NOT NULL, DEFAULT 1 | 版本号 |
| bucket_name | VARCHAR(100) | NOT NULL | 存储桶名 |
| etag | VARCHAR(255) | NULL | ETag |
| course_id | UUID | NULL, FOREIGN KEY | 关联课程ID |
| resource_type | VARCHAR(50) | NOT NULL | 资源类型 |
| duration | INT | NULL, DEFAULT 0 | 时长（秒）|
| created_at | TIMESTAMP | NOT NULL | 创建时间 |
| updated_at | TIMESTAMP | NOT NULL | 更新时间 |

### 4. user_course_records（用户课程记录表）

| 字段名 | 类型 | 约束 | 说明 |
|--------|------|------|------|
| id | UUID | PRIMARY KEY | 记录ID |
| user_id | UUID | NOT NULL, FOREIGN KEY | 用户ID |
| course_id | UUID | NOT NULL, FOREIGN KEY | 课程ID |
| total_duration | INT | NOT NULL, DEFAULT 0 | 课程总时长（秒）|
| finished_duration | INT | NOT NULL, DEFAULT 0 | 已看时长（秒）|
| is_finished | BOOLEAN | NOT NULL, DEFAULT FALSE | 是否已完成 |
| last_play_time | TIMESTAMP | NULL | 最后学习时间 |
| progress | INTEGER | NOT NULL, DEFAULT 0 | 学习进度 |
| last_watched_position | INTEGER | NOT NULL, DEFAULT 0 | 最后观看位置 |
| completed_at | TIMESTAMP | NULL | 完成时间 |
| created_at | TIMESTAMP | NOT NULL | 创建时间 |
| updated_at | TIMESTAMP | NOT NULL | 更新时间 |

### 5. course_sessions（课程学习会话表）

| 字段名 | 类型 | 约束 | 说明 |
|--------|------|------|------|
| id | UUID | PRIMARY KEY | 会话ID |
| course_id | UUID | NOT NULL, FOREIGN KEY | 课程ID |
| user_id | UUID | NOT NULL, FOREIGN KEY | 用户ID |
| start_time | TIMESTAMP | NOT NULL | 开始时间 |
| end_time | TIMESTAMP | NULL | 结束时间 |
| duration | INTEGER | NOT NULL, DEFAULT 0 | 学习时长 |
| scroll_depth | INTEGER | NULL | 滚动深度 |
| is_completed | BOOLEAN | NOT NULL, DEFAULT FALSE | 是否完成 |
| created_at | TIMESTAMP | NOT NULL | 创建时间 |
| updated_at | TIMESTAMP | NOT NULL | 更新时间 |

---

## 三、考试模块

### 6. exams（考试表）

| 字段名 | 类型 | 约束 | 说明 |
|--------|------|------|------|
| id | UUID | PRIMARY KEY | 考试ID |
| title | VARCHAR(255) | NOT NULL | 考试标题 |
| course_id | UUID | NOT NULL, FOREIGN KEY | 关联课程ID |
| user_id | UUID | NULL, FOREIGN KEY | 用户ID |
| score | FLOAT | NULL | 得分 |
| total_questions | INT | NOT NULL | 总题数 |
| status | VARCHAR | NOT NULL, DEFAULT 'pending' | 状态 |
| date_completed | TIMESTAMP | NULL | 完成时间 |
| duration_minutes | INT | NOT NULL | 考试时长（分钟）|
| allowed_attempts | INT | NOT NULL, DEFAULT 3 | 允许尝试次数 |
| attempts_used | INT | NOT NULL, DEFAULT 0 | 已使用次数 |
| deadline | TIMESTAMP | NOT NULL | 截止时间 |
| passing_score | FLOAT | NOT NULL, DEFAULT 60 | 及格分数 |
| is_deleted | BOOLEAN | NOT NULL, DEFAULT FALSE | 是否删除 |
| deleted_at | TIMESTAMP | NULL | 删除时间 |
| created_at | TIMESTAMP | NOT NULL | 创建时间 |
| updated_at | TIMESTAMP | NOT NULL | 更新时间 |
| question_bank_id | UUID | NULL, FOREIGN KEY | 关联题库ID |

### 7. questions（题目表）

| 字段名 | 类型 | 约束 | 说明 |
|--------|------|------|------|
| id | UUID | PRIMARY KEY | 题目ID |
| exam_id | UUID | NULL, FOREIGN KEY | 关联考试ID |
| question_content | TEXT | NOT NULL | 题目内容 |
| question_type | VARCHAR | NOT NULL | 类型（single_choice/true_false/fill_in_the_blank等）|
| options | JSONB | NULL | 选项（JSON格式）|
| correct_answer | TEXT | NOT NULL | 正确答案 |
| score | FLOAT | NOT NULL, DEFAULT 10 | 分值 |
| difficulty | VARCHAR(20) | NOT NULL, DEFAULT 'medium' | 难度 |
| analysis | TEXT | NULL | 解析 |
| knowledge_point | TEXT | NULL | 知识点 |
| question_bank_id | UUID | NULL, FOREIGN KEY | 关联题库ID |
| created_at | TIMESTAMP | NOT NULL | 创建时间 |
| updated_at | TIMESTAMP | NOT NULL | 更新时间 |

### 8. question_banks（题库表）

| 字段名 | 类型 | 约束 | 说明 |
|--------|------|------|------|
| id | UUID | PRIMARY KEY | 题库ID |
| name | VARCHAR(255) | NOT NULL | 题库名称 |
| course_id | UUID | NOT NULL, FOREIGN KEY | 关联课程ID |
| created_at | TIMESTAMP | NOT NULL | 创建时间 |
| updated_at | TIMESTAMP | NOT NULL | 更新时间 |

### 9. exam_results（考试结果表）

| 字段名 | 类型 | 约束 | 说明 |
|--------|------|------|------|
| id | UUID | PRIMARY KEY | 结果ID |
| exam_id | UUID | NOT NULL, FOREIGN KEY | 考试ID |
| user_id | UUID | NOT NULL, FOREIGN KEY | 用户ID |
| score | FLOAT | NOT NULL | 得分 |
| total_score | FLOAT | NOT NULL | 总分 |
| is_passed | BOOLEAN | NOT NULL | 是否通过 |
| answers | JSONB | NOT NULL | 答案（JSON格式）|
| duration_used | INTEGER | NOT NULL | 用时（秒）|
| attempt_number | INTEGER | NOT NULL, DEFAULT 1 | 尝试次数 |
| created_at | TIMESTAMP | NOT NULL | 创建时间 |
| updated_at | TIMESTAMP | NOT NULL | 更新时间 |

### 10. exam_exempts（考试免考记录表）

| 字段名 | 类型 | 约束 | 说明 |
|--------|------|------|------|
| id | UUID | PRIMARY KEY | 记录ID |
| exam_id | UUID | NOT NULL, FOREIGN KEY | 考试ID |
| user_id | UUID | NOT NULL, FOREIGN KEY | 用户ID |
| exempt_by | UUID | NULL, FOREIGN KEY | 设置免考的管理员ID |
| exempt_reason | TEXT | NULL | 免考原因 |
| created_at | TIMESTAMP | NOT NULL | 创建时间 |
| updated_at | TIMESTAMP | NOT NULL | 更新时间 |

---

## 四、积分商城模块

### 11. point_goods（积分商品表）

| 字段名 | 类型 | 约束 | 说明 |
|--------|------|------|------|
| id | SERIAL | PRIMARY KEY | 商品ID |
| name | VARCHAR(100) | NOT NULL | 商品名称 |
| image_url | VARCHAR(255) | NOT NULL | 商品图片URL |
| cost | INTEGER | NOT NULL | 所需积分 |
| stock | INTEGER | NOT NULL | 库存 |
| status | VARCHAR(20) | NOT NULL, DEFAULT 'ON_SHELF' | 状态 |
| description | TEXT | NOT NULL | 商品描述 |
| is_deleted | BOOLEAN | NOT NULL, DEFAULT FALSE | 是否删除 |
| deleted_at | TIMESTAMP | NULL | 删除时间 |
| created_at | TIMESTAMP | NOT NULL | 创建时间 |
| updated_at | TIMESTAMP | NOT NULL | 更新时间 |

### 12. point_orders（积分订单表）

| 字段名 | 类型 | 约束 | 说明 |
|--------|------|------|------|
| id | UUID | PRIMARY KEY | 订单ID |
| user_id | UUID | NOT NULL, FOREIGN KEY | 用户ID |
| good_id | INTEGER | NOT NULL, FOREIGN KEY | 商品ID |
| cost_snapshot | INTEGER | NOT NULL | 下单时积分价格 |
| status | VARCHAR(20) | NOT NULL, DEFAULT 'PENDING' | 状态 |
| is_deleted | BOOLEAN | NOT NULL, DEFAULT FALSE | 是否删除 |
| deleted_at | TIMESTAMP | NULL | 删除时间 |
| created_at | TIMESTAMP | NOT NULL | 创建时间 |
| updated_at | TIMESTAMP | NOT NULL | 更新时间 |

### 13. point_logs（积分日志表）

| 字段名 | 类型 | 约束 | 说明 |
|--------|------|------|------|
| id | UUID | PRIMARY KEY | 日志ID |
| user_id | UUID | NOT NULL, FOREIGN KEY | 用户ID |
| type | VARCHAR(10) | NOT NULL | 类型（EARN/SPEND）|
| amount | INTEGER | NOT NULL | 积分数量 |
| balance_snapshot | INTEGER | NOT NULL | 操作后余额 |
| source_type | VARCHAR(20) | NOT NULL | 来源类型 |
| source_id | INTEGER | NULL | 来源ID |
| description | VARCHAR(255) | NOT NULL | 描述 |
| created_at | TIMESTAMP | NOT NULL | 创建时间 |

### 14. point_configs（积分配置表）

| 字段名 | 类型 | 约束 | 说明 |
|--------|------|------|------|
| id | SERIAL | PRIMARY KEY | 配置ID |
| config_type | VARCHAR(50) | NOT NULL, UNIQUE | 配置类型 |
| config_name | VARCHAR(100) | NOT NULL | 配置名称 |
| config_value | FLOAT | NOT NULL, DEFAULT 0 | 配置值 |
| description | VARCHAR(255) | NULL | 描述 |
| created_at | TIMESTAMP | NOT NULL | 创建时间 |
| updated_at | TIMESTAMP | NOT NULL | 更新时间 |

---

## 五、组织管理模块

### 15. departments（部门表）

| 字段名 | 类型 | 约束 | 说明 |
|--------|------|------|------|
| id | UUID | PRIMARY KEY | 部门ID |
| name | VARCHAR(100) | NOT NULL, UNIQUE | 部门名称 |
| description | TEXT | NULL | 部门描述 |
| parent_id | UUID | NULL, FOREIGN KEY | 父部门ID（自关联）|
| sort | INT | NOT NULL, DEFAULT 0 | 排序 |
| created_at | TIMESTAMP | NOT NULL | 创建时间 |
| updated_at | TIMESTAMP | NOT NULL | 更新时间 |

---

## 六、标签系统模块

### 16. tags（标签表）

| 字段名 | 类型 | 约束 | 说明 |
|--------|------|------|------|
| id | UUID | PRIMARY KEY | 标签ID |
| name | VARCHAR(100) | NOT NULL, UNIQUE | 标签名称 |
| color | VARCHAR(7) | NOT NULL, DEFAULT '#3B82F6' | 标签颜色 |
| created_by | VARCHAR(100) | NOT NULL | 创建者 |
| usage_count | INTEGER | NOT NULL, DEFAULT 0 | 使用次数 |
| created_at | TIMESTAMP | NOT NULL | 创建时间 |
| updated_at | TIMESTAMP | NOT NULL | 更新时间 |

### 17. course_tags（课程标签关联表）

| 字段名 | 类型 | 约束 | 说明 |
|--------|------|------|------|
| id | UUID | PRIMARY KEY | 关联ID |
| course_id | UUID | NOT NULL, FOREIGN KEY | 课程ID |
| tag_id | UUID | NOT NULL, FOREIGN KEY | 标签ID |
| created_at | TIMESTAMP | NOT NULL | 创建时间 |

---

## 七、通知系统模块

### 18. notifications（通知表）

| 字段名 | 类型 | 约束 | 说明 |
|--------|------|------|------|
| id | UUID | PRIMARY KEY | 通知ID |
| user_id | UUID | NOT NULL, FOREIGN KEY | 用户ID |
| type | VARCHAR | NOT NULL | 类型（course/system/reminder/chat）|
| title | VARCHAR(255) | NOT NULL | 标题 |
| content | TEXT | NOT NULL | 内容 |
| read | BOOLEAN | NOT NULL, DEFAULT FALSE | 是否已读 |
| sender | VARCHAR(100) | NULL | 发送者 |
| avatar | VARCHAR(255) | NULL | 发送者头像 |
| created_at | TIMESTAMP | NOT NULL | 创建时间 |
| updated_at | TIMESTAMP | NOT NULL | 更新时间 |

---

## 八、系统日志模块

### 19. system_logs（系统日志表）

| 字段名 | 类型 | 约束 | 说明 |
|--------|------|------|------|
| id | UUID | PRIMARY KEY | 日志ID |
| user_id | UUID | NULL | 用户ID |
| username | VARCHAR(100) | NULL | 用户名 |
| user_role | VARCHAR(50) | NULL | 用户角色 |
| operation_type | VARCHAR(50) | NOT NULL | 操作类型 |
| operation_desc | TEXT | NOT NULL | 操作描述 |
| target_id | VARCHAR(36) | NULL | 目标ID |
| target_type | VARCHAR(50) | NULL | 目标类型 |
| old_value | JSONB | NULL | 旧值 |
| new_value | JSONB | NULL | 新值 |
| ip_address | VARCHAR(45) | NULL | IP地址 |
| user_agent | TEXT | NULL | 用户代理 |
| status | VARCHAR(20) | NOT NULL, DEFAULT 'SUCCESS' | 状态 |
| error_message | TEXT | NULL | 错误信息 |
| created_at | TIMESTAMP | NOT NULL | 创建时间 |

---

## 数据库关系图

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│     users       │────<│ user_course_    │>────│    courses      │
│                 │     │    records      │     │                 │
└────────┬────────┘     └─────────────────┘     └────────┬────────┘
         │                                              │
         │         ┌─────────────────┐                  │
         │         │  departments    │                  │
         │         │  (自关联parent)  │                  │
         │         └─────────────────┘                  │
         │                                              │
         │     ┌─────────────────┐     ┌─────────────────┐
         │────<│  notifications  │     │     files       │
         │     └─────────────────┘     └─────────────────┘
         │
         │     ┌─────────────────┐     ┌─────────────────┐
         │────<│   point_orders  │>────│  point_goods    │
         │     └─────────────────┘     └─────────────────┘
         │
         │     ┌─────────────────┐     ┌─────────────────┐
         │────<│   point_logs    │     │ point_configs   │
         │     └─────────────────┘     └─────────────────┘
         │
         │     ┌─────────────────┐     ┌─────────────────┐
         │────<│  exam_results   │     │  question_banks │
         │     └─────────────────┘     └─────────────────┘
         │              │                       │
         │     ┌────────┴────────┐              │
         │────<│     exams       │>─────────────┘
         │     └────────┬────────┘
         │              │
         │     ┌────────┴────────┐
         └────<│    questions    │
               └─────────────────┘

┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│  course_tags    │>────│      tags       │     │  exam_exempts   │
│   (关联表)       │     │                 │     │                 │
└─────────────────┘     └─────────────────┘     └─────────────────┘

┌─────────────────┐
│  system_logs    │
│                 │
└─────────────────┘

┌─────────────────┐
│ course_sessions │
│                 │
└─────────────────┘
```

---

## 说明

1. **数据库支持**：项目同时支持 MySQL 和 PostgreSQL 两种数据库
2. **主键类型**：所有表使用 UUID 作为主键（PostgreSQL）或 VARCHAR(36)（MySQL）
3. **时间字段**：所有表都包含 `created_at` 和 `updated_at` 字段
4. **软删除**：部分表支持软删除（`is_deleted` + `deleted_at`）
5. **JSON字段**：PostgreSQL 版本使用 JSONB 类型存储复杂数据（如选项、答案等）
