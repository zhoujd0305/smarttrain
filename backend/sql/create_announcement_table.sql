-- 创建系统公告表
CREATE TABLE IF NOT EXISTS announcements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    sender_id UUID REFERENCES users(id) ON DELETE SET NULL,
    sender_name VARCHAR(100) NOT NULL,
    target_departments TEXT[],
    is_all_users BOOLEAN NOT NULL DEFAULT false,
    recipient_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_announcements_sender_id ON announcements(sender_id);
CREATE INDEX IF NOT EXISTS idx_announcements_created_at ON announcements(created_at);

COMMENT ON TABLE announcements IS '系统公告表，记录管理员发布的系统公告';
COMMENT ON COLUMN announcements.id IS '公告ID';
COMMENT ON COLUMN announcements.title IS '公告标题';
COMMENT ON COLUMN announcements.content IS '公告内容';
COMMENT ON COLUMN announcements.sender_id IS '发送者用户ID';
COMMENT ON COLUMN announcements.sender_name IS '发送者名称';
COMMENT ON COLUMN announcements.target_departments IS '目标部门列表';
COMMENT ON COLUMN announcements.is_all_users IS '是否发送给所有用户';
COMMENT ON COLUMN announcements.recipient_count IS '接收人数';
COMMENT ON COLUMN announcements.created_at IS '创建时间';
