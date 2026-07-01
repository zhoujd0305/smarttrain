-- 2026-06-11: 新增手动上传考卷相关字段

-- 1. exams 表新增字段
ALTER TABLE exams ADD COLUMN IF NOT EXISTS exam_paper_type VARCHAR(20) DEFAULT 'online';
ALTER TABLE exams ADD COLUMN IF NOT EXISTS pdf_url VARCHAR(500) DEFAULT NULL;
ALTER TABLE exams ADD COLUMN IF NOT EXISTS score_release_mode VARCHAR(20) DEFAULT 'immediate';
ALTER TABLE exams ADD COLUMN IF NOT EXISTS score_review_status VARCHAR(20) DEFAULT NULL;

-- 2. exam_results 表新增字段
ALTER TABLE exam_results ADD COLUMN IF NOT EXISTS review_status VARCHAR(20) DEFAULT NULL;
ALTER TABLE exam_results ADD COLUMN IF NOT EXISTS reviewed_by UUID DEFAULT NULL;
ALTER TABLE exam_results ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMP DEFAULT NULL;
ALTER TABLE exam_results ADD COLUMN IF NOT EXISTS review_comment TEXT DEFAULT NULL;
ALTER TABLE exam_results ADD COLUMN IF NOT EXISTS manual_score FLOAT DEFAULT NULL;

-- 3. questions 表 ENUM 扩展（PostgreSQL 需要特殊处理 ENUM 扩展）
-- 检查当前 ENUM 值，如果已有 essay 则无需修改
-- 注意：Question 模型已包含 'essay'，但数据库 ENUM 可能尚未同步
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_type t
        JOIN pg_enum e ON t.oid = e.enumtypid
        WHERE t.typname = 'enum_questions_question_type'
        AND e.enumlabel = 'essay'
    ) THEN
        RAISE NOTICE 'essay already exists in enum_questions_question_type';
    ELSE
        -- PostgreSQL 不支持直接修改 ENUM，需要创建新 ENUM 并替换
        -- 这里假设已通过 Sequelize sync 或手动添加了 essay
        RAISE NOTICE 'Please ensure essay type is added to questions.question_type enum';
    END IF;
END $$;
