-- 创建通知去重记录表
CREATE TABLE IF NOT EXISTS notification_dedup (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    notification_type VARCHAR(50) NOT NULL,
    source_id VARCHAR(255) NOT NULL,
    source_type VARCHAR(50) NOT NULL,
    sent_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    expiry_date TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- 创建复合唯一索引，确保同一用户对同一事件不会重复接收
CREATE UNIQUE INDEX IF NOT EXISTS idx_notification_dedup_unique 
ON notification_dedup(user_id, notification_type, source_id, source_type);

-- 创建索引提高查询性能
CREATE INDEX IF NOT EXISTS idx_notification_dedup_user_id ON notification_dedup(user_id);
CREATE INDEX IF NOT EXISTS idx_notification_dedup_type ON notification_dedup(notification_type);
CREATE INDEX IF NOT EXISTS idx_notification_dedup_sent_at ON notification_dedup(sent_at);
CREATE INDEX IF NOT EXISTS idx_notification_dedup_expiry ON notification_dedup(expiry_date);

COMMENT ON TABLE notification_dedup IS '通知去重记录表，用于防止同一事件向同一用户重复发送通知';
COMMENT ON COLUMN notification_dedup.id IS '去重记录ID';
COMMENT ON COLUMN notification_dedup.user_id IS '用户ID';
COMMENT ON COLUMN notification_dedup.notification_type IS '通知类型：new_course, new_exam, course_expiry, exam_deadline等';
COMMENT ON COLUMN notification_dedup.source_id IS '来源ID，如课程ID、考试ID';
COMMENT ON COLUMN notification_dedup.source_type IS '来源类型：course, exam等';
COMMENT ON COLUMN notification_dedup.sent_at IS '发送时间';
COMMENT ON COLUMN notification_dedup.expiry_date IS '记录过期时间，过期后可重新发送';
COMMENT ON COLUMN notification_dedup.created_at IS '记录创建时间';
