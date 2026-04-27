-- 更新系统日志表结构（支持更全面的操作日志）

-- 如果表已存在，添加新列
DO $$
BEGIN
    -- 添加 event_category 列
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'system_logs' AND column_name = 'event_category') THEN
        ALTER TABLE system_logs ADD COLUMN event_category VARCHAR(20) NOT NULL DEFAULT 'OTHER';
    END IF;

    -- 添加 target_name 列
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'system_logs' AND column_name = 'target_name') THEN
        ALTER TABLE system_logs ADD COLUMN target_name VARCHAR(255);
    END IF;

    -- 添加 metadata 列
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'system_logs' AND column_name = 'metadata') THEN
        ALTER TABLE system_logs ADD COLUMN metadata JSONB;
    END IF;

    -- 添加 error_code 列
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'system_logs' AND column_name = 'error_code') THEN
        ALTER TABLE system_logs ADD COLUMN error_code VARCHAR(50);
    END IF;
END $$;

-- 更新 operation_type 枚举值（PostgreSQL 不支持直接修改枚举，需要重建）
-- 注意：这会保留现有数据，但可能需要手动迁移

-- 创建新的枚举类型（如果不存在）
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'operation_type_enum') THEN
        CREATE TYPE operation_type_enum AS ENUM (
            -- Authentication events
            'USER_LOGIN', 'USER_LOGOUT', 'USER_REGISTER', 'PASSWORD_CHANGE', 'PASSWORD_RESET', 'TOKEN_REFRESH',
            -- Page access events
            'PAGE_VIEW', 'PAGE_LEAVE', 'TAB_SWITCH',
            -- Button/UI click events
            'BUTTON_CLICK', 'MENU_CLICK', 'LINK_CLICK', 'DROPDOWN_SELECT', 'MODAL_OPEN', 'MODAL_CLOSE',
            -- Data modification - Users
            'USER_CREATE', 'USER_UPDATE', 'USER_DELETE', 'USER_ROLE_CHANGE', 'USER_STATUS_CHANGE',
            -- Data modification - Courses
            'COURSE_CREATE', 'COURSE_UPDATE', 'COURSE_DELETE', 'COURSE_PUBLISH', 'COURSE_UNPUBLISH', 'COURSE_ENROLL', 'COURSE_COMPLETE',
            -- Data modification - Exams
            'EXAM_CREATE', 'EXAM_UPDATE', 'EXAM_DELETE', 'EXAM_PUBLISH', 'EXAM_START', 'EXAM_SUBMIT', 'EXAM_GRADE',
            -- Data modification - Questions
            'QUESTION_CREATE', 'QUESTION_UPDATE', 'QUESTION_DELETE', 'QUESTION_IMPORT', 'QUESTION_EXPORT',
            -- Data modification - Question Banks
            'QUESTION_BANK_CREATE', 'QUESTION_BANK_UPDATE', 'QUESTION_BANK_DELETE',
            -- Data modification - Tags
            'TAG_CREATE', 'TAG_UPDATE', 'TAG_DELETE', 'TAG_MERGE',
            -- Data modification - Points
            'POINT_ADJUST', 'POINT_GOOD_CREATE', 'POINT_GOOD_UPDATE', 'POINT_GOOD_DELETE', 'POINT_ORDER_CREATE', 'POINT_ORDER_PROCESS', 'POINT_ORDER_CANCEL',
            -- Data modification - Files
            'FILE_UPLOAD', 'FILE_DOWNLOAD', 'FILE_DELETE', 'FILE_PREVIEW',
            -- Data modification - Communication
            'POST_CREATE', 'POST_UPDATE', 'POST_DELETE', 'COMMENT_CREATE', 'REACTION_ADD', 'REACTION_REMOVE',
            -- System events
            'PERMISSION_CHANGE', 'SYSTEM_CONFIG', 'BACKUP_CREATE', 'LOG_EXPORT', 'SETTINGS_UPDATE'
        );
    END IF;
END $$;

-- 创建或更新索引
CREATE INDEX IF NOT EXISTS idx_system_logs_event_category ON system_logs(event_category);
CREATE INDEX IF NOT EXISTS idx_system_logs_category_time ON system_logs(event_category, created_at);
CREATE INDEX IF NOT EXISTS idx_system_logs_user_time ON system_logs(user_id, created_at);

-- 添加表和列注释
COMMENT ON TABLE system_logs IS '系统操作日志表 - 全面记录用户操作、页面访问、按钮点击等事件';
COMMENT ON COLUMN system_logs.event_category IS '事件类别: AUTH(认证), PAGE(页面), CLICK(点击), DATA(数据), SYSTEM(系统), OTHER(其他)';
COMMENT ON COLUMN system_logs.target_name IS '操作目标名称';
COMMENT ON COLUMN system_logs.metadata IS '扩展元数据(JSON格式): 包含页面URL、按钮信息、设备信息、性能指标等';
COMMENT ON COLUMN system_logs.error_code IS '错误代码';

-- 查看表结构
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_name = 'system_logs'
ORDER BY ordinal_position;
