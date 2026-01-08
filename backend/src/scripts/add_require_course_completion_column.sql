-- 添加 require_course_completion 字段到 exams 表
ALTER TABLE exams ADD COLUMN IF NOT EXISTS require_course_completion BOOLEAN NOT NULL DEFAULT false;

-- 为已有数据设置默认值（虽然上面的 DEFAULT false 已经处理了这个问题，但为了明确起见，再次确认）
UPDATE exams SET require_course_completion = false WHERE require_course_completion IS NULL;