-- ============================================================
-- 题型扩展：为 questions 表 question_type ENUM 追加 fill_multi
-- 执行前请备份数据库
-- ============================================================

-- 方式一：直接追加 ENUM 值（PostgreSQL 9.1+ 支持）
-- 如果执行失败（因已有事务限制），请使用方式二
ALTER TYPE enum_questions_question_type ADD VALUE IF NOT EXISTS 'fill_multi';

-- 方式二：重建 ENUM 类型（如方式一失败时使用）
-- BEGIN;
--   ALTER TABLE questions ALTER COLUMN question_type TYPE VARCHAR(20);
--   DROP TYPE IF EXISTS enum_questions_question_type;
--   CREATE TYPE enum_questions_question_type AS ENUM (
--     'single', 'multiple', 'judgment', 'fill', 'fill_multi', 'essay'
--   );
--   ALTER TABLE questions ALTER COLUMN question_type TYPE enum_questions_question_type
--     USING question_type::enum_questions_question_type;
-- COMMIT;
