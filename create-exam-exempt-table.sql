-- 创建考试免考记录表
CREATE TABLE IF NOT EXISTS exam_exempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    exam_id UUID NOT NULL,
    user_id UUID NOT NULL,
    exempt_by UUID,
    exempt_reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_exam FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE,
    CONSTRAINT fk_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_exempt_by FOREIGN KEY (exempt_by) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT unique_exam_user UNIQUE (exam_id, user_id)
);

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_exam_exempts_exam_id ON exam_exempts(exam_id);
CREATE INDEX IF NOT EXISTS idx_exam_exempts_user_id ON exam_exempts(user_id);

-- 添加注释
COMMENT ON TABLE exam_exempts IS '考试免考记录表';
COMMENT ON COLUMN exam_exempts.exam_id IS '考试ID';
COMMENT ON COLUMN exam_exempts.user_id IS '用户ID';
COMMENT ON COLUMN exam_exempts.exempt_by IS '设置免考的管理员ID';
COMMENT ON COLUMN exam_exempts.exempt_reason IS '免考原因';
