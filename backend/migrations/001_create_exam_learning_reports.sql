-- 创建考试学习报告表
-- Migration: 001_create_exam_learning_reports.sql
-- Created: 2026-03-10
-- Description: 创建存储AI生成学习报告的表

-- 检查表是否已存在，如果存在则删除（开发环境使用）
-- DROP TABLE IF EXISTS exam_learning_reports;

-- 创建考试学习报告表
CREATE TABLE IF NOT EXISTS exam_learning_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    exam_result_id UUID NOT NULL,
    user_id UUID NOT NULL,
    exam_id UUID NOT NULL,
    report_content TEXT,
    exam_analysis JSONB,
    learning_suggestions JSONB,
    weak_points JSONB,
    strong_points JSONB,
    learning_plan JSONB,
    ai_model VARCHAR(50),
    ai_response_time INTEGER,
    is_generated BOOLEAN NOT NULL DEFAULT FALSE,
    generated_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- 外键约束
    CONSTRAINT fk_exam_result 
        FOREIGN KEY (exam_result_id) 
        REFERENCES exam_results(id) 
        ON DELETE CASCADE,
    CONSTRAINT fk_user 
        FOREIGN KEY (user_id) 
        REFERENCES users(id) 
        ON DELETE CASCADE,
    CONSTRAINT fk_exam 
        FOREIGN KEY (exam_id) 
        REFERENCES exams(id) 
        ON DELETE CASCADE,
    
    -- 唯一约束：每个考试结果只能有一条学习报告
    CONSTRAINT uk_exam_result UNIQUE (exam_result_id)
);

-- 创建索引以优化查询性能
CREATE INDEX IF NOT EXISTS idx_exam_learning_reports_user_id 
    ON exam_learning_reports(user_id);

CREATE INDEX IF NOT EXISTS idx_exam_learning_reports_exam_id 
    ON exam_learning_reports(exam_id);

CREATE INDEX IF NOT EXISTS idx_exam_learning_reports_is_generated 
    ON exam_learning_reports(is_generated);

CREATE INDEX IF NOT EXISTS idx_exam_learning_reports_generated_at 
    ON exam_learning_reports(generated_at);

-- 创建复合索引用于用户报告列表查询
CREATE INDEX IF NOT EXISTS idx_exam_learning_reports_user_generated 
    ON exam_learning_reports(user_id, is_generated, generated_at DESC);

-- 添加表注释
COMMENT ON TABLE exam_learning_reports IS '存储AI生成的考试学习报告';

-- 添加字段注释
COMMENT ON COLUMN exam_learning_reports.report_content IS 'AI生成的完整学习报告内容（Markdown格式）';
COMMENT ON COLUMN exam_learning_reports.exam_analysis IS '考试情况分析，包含整体评价、得分分析、用时分析、正确率分析';
COMMENT ON COLUMN exam_learning_reports.learning_suggestions IS '学习建议，包含立即行动项、短期目标、长期目标';
COMMENT ON COLUMN exam_learning_reports.weak_points IS '薄弱知识点列表';
COMMENT ON COLUMN exam_learning_reports.strong_points IS '掌握良好的知识点列表';
COMMENT ON COLUMN exam_learning_reports.learning_plan IS '学习计划，包含三个阶段的学习安排';
COMMENT ON COLUMN exam_learning_reports.ai_model IS '使用的AI模型名称';
COMMENT ON COLUMN exam_learning_reports.ai_response_time IS 'AI响应时间（毫秒）';
COMMENT ON COLUMN exam_learning_reports.is_generated IS '报告是否已生成';
COMMENT ON COLUMN exam_learning_reports.generated_at IS '报告生成时间';

-- 创建触发器自动更新 updated_at 字段
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

DROP TRIGGER IF EXISTS update_exam_learning_reports_updated_at ON exam_learning_reports;

CREATE TRIGGER update_exam_learning_reports_updated_at
    BEFORE UPDATE ON exam_learning_reports
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- 验证表创建成功
SELECT 
    column_name, 
    data_type, 
    is_nullable,
    column_default
FROM 
    information_schema.columns 
WHERE 
    table_name = 'exam_learning_reports'
ORDER BY 
    ordinal_position;
