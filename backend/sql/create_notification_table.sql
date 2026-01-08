-- 创建通知表
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(20) NOT NULL CHECK (type IN ('course', 'system', 'reminder', 'chat')),
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    read BOOLEAN NOT NULL DEFAULT false,
    sender VARCHAR(100),
    avatar VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- 创建索引，提高查询性能
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_type ON notifications(type);
CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(read);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at);

-- 更新触发器，自动更新updated_at字段
CREATE OR REPLACE FUNCTION update_notification_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 
        FROM pg_trigger 
        WHERE tgname = 'trigger_update_notification_updated_at'
    ) THEN
        CREATE TRIGGER trigger_update_notification_updated_at
        BEFORE UPDATE ON notifications
        FOR EACH ROW
        EXECUTE FUNCTION update_notification_updated_at();
    END IF;
END $$;

-- 插入示例数据
INSERT INTO notifications (user_id, type, title, content, sender, avatar) VALUES
-- 替换下面的user_id为实际存在的用户ID
-- (uuid_generate_v4(), 'course', '新课程发布：测试课程', '这是一个测试课程，用于测试通知系统', '系统', 'https://picsum.photos/100/100?random=system'),
-- (uuid_generate_v4(), 'system', '系统通知：测试通知', '这是一个系统测试通知', '系统', 'https://picsum.photos/100/100?random=system');

COMMENT ON TABLE notifications IS '用户通知表，存储系统发送给用户的各种通知';
COMMENT ON COLUMN notifications.id IS '通知ID，主键';
COMMENT ON COLUMN notifications.user_id IS '接收通知的用户ID，外键';
COMMENT ON COLUMN notifications.type IS '通知类型：course(课程), system(系统), reminder(提醒), chat(私信)';
COMMENT ON COLUMN notifications.title IS '通知标题';
COMMENT ON COLUMN notifications.content IS '通知内容';
COMMENT ON COLUMN notifications.read IS '通知是否已读';
COMMENT ON COLUMN notifications.sender IS '发送者';
COMMENT ON COLUMN notifications.avatar IS '发送者头像URL';
COMMENT ON COLUMN notifications.created_at IS '通知创建时间';
COMMENT ON COLUMN notifications.updated_at IS '通知更新时间';
