-- 创建用户消息设置表
CREATE TABLE IF NOT EXISTS user_notification_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    retention_days INTEGER NOT NULL DEFAULT 30,
    enable_email_notification BOOLEAN NOT NULL DEFAULT true,
    enable_push_notification BOOLEAN NOT NULL DEFAULT true,
    notify_new_course BOOLEAN NOT NULL DEFAULT true,
    notify_new_exam BOOLEAN NOT NULL DEFAULT true,
    notify_reminder BOOLEAN NOT NULL DEFAULT true,
    notify_system_announcement BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    UNIQUE(user_id)
);

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_user_notification_settings_user_id ON user_notification_settings(user_id);

-- 更新触发器
CREATE OR REPLACE FUNCTION update_user_notification_settings_updated_at()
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
        WHERE tgname = 'trigger_update_user_notification_settings_updated_at'
    ) THEN
        CREATE TRIGGER trigger_update_user_notification_settings_updated_at
        BEFORE UPDATE ON user_notification_settings
        FOR EACH ROW
        EXECUTE FUNCTION update_user_notification_settings_updated_at();
    END IF;
END $$;

COMMENT ON TABLE user_notification_settings IS '用户消息设置表，存储用户自定义的消息保留时长和通知偏好';
COMMENT ON COLUMN user_notification_settings.user_id IS '用户ID';
COMMENT ON COLUMN user_notification_settings.retention_days IS '消息保留天数：7, 15, 30, 45, 60, 90';
COMMENT ON COLUMN user_notification_settings.enable_email_notification IS '是否启用邮件通知';
COMMENT ON COLUMN user_notification_settings.enable_push_notification IS '是否启用推送通知';
COMMENT ON COLUMN user_notification_settings.notify_new_course IS '是否通知新课程';
COMMENT ON COLUMN user_notification_settings.notify_new_exam IS '是否通知新考试';
COMMENT ON COLUMN user_notification_settings.notify_reminder IS '是否通知提醒';
COMMENT ON COLUMN user_notification_settings.notify_system_announcement IS '是否通知系统公告';
