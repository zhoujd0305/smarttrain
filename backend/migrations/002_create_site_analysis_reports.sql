-- 创建全站数据分析报告表
-- Migration: 002_create_site_analysis_reports.sql
-- Created: 2026-03-11
-- Description: 创建存储AI生成全站数据分析报告的表

-- 创建全站数据分析报告表
CREATE TABLE IF NOT EXISTS site_analysis_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_type VARCHAR(20) NOT NULL,
    title VARCHAR(255) NOT NULL,
    admin_id UUID NOT NULL,
    start_date TIMESTAMP WITH TIME ZONE NOT NULL,
    end_date TIMESTAMP WITH TIME ZONE NOT NULL,
    report_content TEXT NOT NULL,
    analysis_data JSONB,
    ai_model VARCHAR(50) DEFAULT 'qwen3.5-plus',
    ai_response_time INTEGER,
    status VARCHAR(20) NOT NULL DEFAULT 'generating',
    error_message TEXT,
    generated_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- 外键约束
    CONSTRAINT fk_site_analysis_admin 
        FOREIGN KEY (admin_id) 
        REFERENCES users(id) 
        ON DELETE CASCADE,
    
    -- 状态值约束
    CONSTRAINT chk_site_analysis_status 
        CHECK (status IN ('generating', 'completed', 'failed')),
    
    -- 报告类型约束
    CONSTRAINT chk_site_analysis_report_type 
        CHECK (report_type IN ('weekly', 'monthly', 'quarterly'))
);

-- 创建索引以优化查询性能
CREATE INDEX IF NOT EXISTS idx_site_analysis_admin_id 
    ON site_analysis_reports(admin_id);

CREATE INDEX IF NOT EXISTS idx_site_analysis_status 
    ON site_analysis_reports(status);

CREATE INDEX IF NOT EXISTS idx_site_analysis_report_type 
    ON site_analysis_reports(report_type);

CREATE INDEX IF NOT EXISTS idx_site_analysis_created_at 
    ON site_analysis_reports(created_at);

CREATE INDEX IF NOT EXISTS idx_site_analysis_date_range 
    ON site_analysis_reports(start_date, end_date);

CREATE INDEX IF NOT EXISTS idx_site_analysis_admin_created 
    ON site_analysis_reports(admin_id, created_at DESC);

-- 添加表注释
COMMENT ON TABLE site_analysis_reports IS '存储AI生成的全站数据分析报告';

-- 添加字段注释
COMMENT ON COLUMN site_analysis_reports.report_type IS '报告类型：weekly-周报, monthly-月报, quarterly-季报';
COMMENT ON COLUMN site_analysis_reports.title IS '报告标题';
COMMENT ON COLUMN site_analysis_reports.admin_id IS '创建报告的管理员ID';
COMMENT ON COLUMN site_analysis_reports.start_date IS '统计开始日期';
COMMENT ON COLUMN site_analysis_reports.end_date IS '统计结束日期';
COMMENT ON COLUMN site_analysis_reports.report_content IS 'AI生成的完整数据分析报告内容（Markdown格式）';
COMMENT ON COLUMN site_analysis_reports.analysis_data IS '结构化分析数据，包含各种统计指标';
COMMENT ON COLUMN site_analysis_reports.ai_model IS '使用的AI模型名称';
COMMENT ON COLUMN site_analysis_reports.ai_response_time IS 'AI响应时间（毫秒）';
COMMENT ON COLUMN site_analysis_reports.status IS '报告状态：generating-生成中, completed-已完成, failed-失败';
COMMENT ON COLUMN site_analysis_reports.error_message IS '错误信息（如果生成失败）';
COMMENT ON COLUMN site_analysis_reports.generated_at IS '报告生成完成时间';

-- 创建触发器自动更新 updated_at 字段
DROP TRIGGER IF EXISTS update_site_analysis_reports_updated_at ON site_analysis_reports;

CREATE TRIGGER update_site_analysis_reports_updated_at
    BEFORE UPDATE ON site_analysis_reports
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
    table_name = 'site_analysis_reports'
ORDER BY 
    ordinal_position;
