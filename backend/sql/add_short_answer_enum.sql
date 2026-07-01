-- PostgreSQL 扩展 questions 表 question_type ENUM，新增 'short_answer'
-- 由于 PostgreSQL 不支持直接 ALTER TYPE ADD VALUE 在事务中，
-- 请根据数据库实际情况选择以下方式之一：

-- 方式一：如果 ENUM 中已有 'essay'，则 short_answer 映射到 essay，无需修改数据库
-- 后端 Question 模型已支持 'essay'，前端新增 'short_answer' → 'essay' 映射即可

-- 方式二：如果需要真正的 'short_answer' 数据库类型值，执行以下步骤：

-- 步骤 1：创建新 ENUM 类型
-- CREATE TYPE enum_questions_question_type_new AS ENUM ('single', 'multiple', 'judgment', 'fill', 'fill_multi', 'essay', 'short_answer');

-- 步骤 2：修改表字段使用新 ENUM
-- ALTER TABLE questions ALTER COLUMN question_type TYPE enum_questions_question_type_new USING question_type::text::enum_questions_question_type_new;

-- 步骤 3：删除旧 ENUM
-- DROP TYPE enum_questions_question_type;

-- 步骤 4：重命名新 ENUM
-- ALTER TYPE enum_questions_question_type_new RENAME TO enum_questions_question_type;

-- 当前项目已有 'essay' 类型，前端 'short_answer' 映射到 'essay'
-- 如需独立 'short_answer'，请执行上述步骤
