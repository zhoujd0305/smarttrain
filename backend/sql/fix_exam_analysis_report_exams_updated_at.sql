-- 修复 exam_analysis_report_exams 表缺少 updated_at 列的问题
-- Migration: fix_exam_analysis_report_exams_updated_at.sql
-- Created: 2026-03-10
-- Description: 为 exam_analysis_report_exams 表添加 updated_at 列，解决 Sequelize timestamps 报错

-- 检查并添加 updated_at 列
DO $$
BEGIN
    -- 检查列是否存在
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'exam_analysis_report_exams'
        AND column_name = 'updated_at'
    ) THEN
        -- 添加 updated_at 列
        ALTER TABLE exam_analysis_report_exams
        ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;

        -- 添加列注释
        COMMENT ON COLUMN exam_analysis_report_exams.updated_at IS '更新时间';

        RAISE NOTICE '成功添加 updated_at 列到 exam_analysis_report_exams 表';
    ELSE
        RAISE NOTICE 'updated_at 列已存在，无需修改';
    END IF;
END $$;

-- 创建触发器自动更新 updated_at 字段（如果不存在）
DROP TRIGGER IF EXISTS update_exam_analysis_report_exams_updated_at ON exam_analysis_report_exams;

CREATE TRIGGER update_exam_analysis_report_exams_updated_at
    BEFORE UPDATE ON exam_analysis_report_exams
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- 验证修复结果
SELECT
    table_name,
    column_name,
    data_type,
    is_nullable,
    column_default
FROM
    information_schema.columns
WHERE
    table_name = 'exam_analysis_report_exams'
ORDER BY
    ordinal_position;
