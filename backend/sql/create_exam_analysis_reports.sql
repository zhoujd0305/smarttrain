-- 创建AI考情分析报告表
-- Migration: create_exam_analysis_reports.sql
-- Created: 2026-03-10
-- Description: 创建存储AI生成考情分析报告的表，支持单门考试纵向分析和多门考试横向分析

-- 检查表是否已存在，如果存在则删除（开发环境使用）
-- DROP TABLE IF EXISTS exam_analysis_report_exams CASCADE;
-- DROP TABLE IF EXISTS exam_analysis_reports CASCADE;

-- 创建考情分析报告主表
CREATE TABLE IF NOT EXISTS exam_analysis_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_type VARCHAR(20) NOT NULL, -- 'single' 单门考试纵向分析, 'multiple' 多门考试横向分析
    title VARCHAR(255) NOT NULL,
    admin_id UUID NOT NULL,
    report_content TEXT NOT NULL, -- AI生成的完整报告内容（Markdown格式）
    analysis_data JSONB, -- 结构化分析数据
    ai_model VARCHAR(50) DEFAULT 'qwen3.5-plus',
    ai_response_time INTEGER, -- AI响应时间（毫秒）
    status VARCHAR(20) NOT NULL DEFAULT 'generating', -- 'generating', 'completed', 'failed'
    error_message TEXT, -- 错误信息（如果生成失败）
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    generated_at TIMESTAMP WITH TIME ZONE, -- 报告生成完成时间
    
    -- 外键约束
    CONSTRAINT fk_admin 
        FOREIGN KEY (admin_id) 
        REFERENCES users(id) 
        ON DELETE CASCADE,
    
    -- 检查约束
    CONSTRAINT chk_report_type CHECK (report_type IN ('single', 'multiple')),
    CONSTRAINT chk_status CHECK (status IN ('generating', 'completed', 'failed'))
);

-- 创建报告与考试关联表（多对多关系）
CREATE TABLE IF NOT EXISTS exam_analysis_report_exams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_id UUID NOT NULL,
    exam_id UUID NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- 外键约束
    CONSTRAINT fk_report 
        FOREIGN KEY (report_id) 
        REFERENCES exam_analysis_reports(id) 
        ON DELETE CASCADE,
    CONSTRAINT fk_exam 
        FOREIGN KEY (exam_id) 
        REFERENCES exams(id) 
        ON DELETE CASCADE,
    
    -- 唯一约束：每个报告中同一考试只能出现一次
    CONSTRAINT uk_report_exam UNIQUE (report_id, exam_id)
);

-- 创建索引以优化查询性能
CREATE INDEX IF NOT EXISTS idx_exam_analysis_reports_admin_id 
    ON exam_analysis_reports(admin_id);

CREATE INDEX IF NOT EXISTS idx_exam_analysis_reports_status 
    ON exam_analysis_reports(status);

CREATE INDEX IF NOT EXISTS idx_exam_analysis_reports_report_type 
    ON exam_analysis_reports(report_type);

CREATE INDEX IF NOT EXISTS idx_exam_analysis_reports_created_at 
    ON exam_analysis_reports(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_exam_analysis_report_exams_report_id 
    ON exam_analysis_report_exams(report_id);

CREATE INDEX IF NOT EXISTS idx_exam_analysis_report_exams_exam_id 
    ON exam_analysis_report_exams(exam_id);

-- 创建复合索引用于管理员报告列表查询
CREATE INDEX IF NOT EXISTS idx_exam_analysis_reports_admin_created 
    ON exam_analysis_reports(admin_id, created_at DESC);

-- 添加表注释
COMMENT ON TABLE exam_analysis_reports IS '存储AI生成的考情分析报告，支持单门考试纵向分析和多门考试横向分析';
COMMENT ON TABLE exam_analysis_report_exams IS '考情分析报告与考试的关联表';

-- 添加字段注释
COMMENT ON COLUMN exam_analysis_reports.report_type IS '报告类型：single-单门考试纵向分析, multiple-多门考试横向分析';
COMMENT ON COLUMN exam_analysis_reports.report_content IS 'AI生成的完整考情分析报告内容（Markdown格式）';
COMMENT ON COLUMN exam_analysis_reports.analysis_data IS '结构化分析数据，包含各种统计指标';
COMMENT ON COLUMN exam_analysis_reports.ai_model IS '使用的AI模型名称';
COMMENT ON COLUMN exam_analysis_reports.ai_response_time IS 'AI响应时间（毫秒）';
COMMENT ON COLUMN exam_analysis_reports.status IS '报告状态：generating-生成中, completed-已完成, failed-失败';

-- 创建触发器自动更新 updated_at 字段
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

DROP TRIGGER IF EXISTS update_exam_analysis_reports_updated_at ON exam_analysis_reports;

CREATE TRIGGER update_exam_analysis_reports_updated_at
    BEFORE UPDATE ON exam_analysis_reports
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- 验证表创建成功
SELECT 
    table_name,
    column_name, 
    data_type, 
    is_nullable,
    column_default
FROM 
    information_schema.columns 
WHERE 
    table_name IN ('exam_analysis_reports', 'exam_analysis_report_exams')
ORDER BY 
    table_name, ordinal_position;
