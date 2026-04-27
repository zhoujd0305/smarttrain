-- 创建系统日志表
CREATE TABLE IF NOT EXISTS system_logs (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NULL,
    username VARCHAR(100) NULL,
    user_role VARCHAR(50) NULL,
    operation_type VARCHAR(50) NOT NULL,
    operation_desc TEXT NOT NULL,
    target_id VARCHAR(36) NULL,
    target_type VARCHAR(50) NULL,
    old_value JSONB NULL,
    new_value JSONB NULL,
    ip_address VARCHAR(45) NULL,
    user_agent TEXT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'SUCCESS',
    error_message TEXT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 创建索引以优化查询性能
CREATE INDEX IF NOT EXISTS idx_system_logs_user_id ON system_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_system_logs_operation_type ON system_logs(operation_type);
CREATE INDEX IF NOT EXISTS idx_system_logs_created_at ON system_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_system_logs_status ON system_logs(status);
CREATE INDEX IF NOT EXISTS idx_system_logs_target_id ON system_logs(target_id);

-- 添加表注释
COMMENT ON TABLE system_logs IS '系统操作日志表，记录所有关键操作';
COMMENT ON COLUMN system_logs.user_id IS '操作用户ID';
COMMENT ON COLUMN system_logs.username IS '操作用户名';
COMMENT ON COLUMN system_logs.user_role IS '操作用户角色';
COMMENT ON COLUMN system_logs.operation_type IS '操作类型';
COMMENT ON COLUMN system_logs.operation_desc IS '操作描述';
COMMENT ON COLUMN system_logs.target_id IS '操作目标ID';
COMMENT ON COLUMN system_logs.target_type IS '操作目标类型';
COMMENT ON COLUMN system_logs.old_value IS '操作前的值（JSON格式）';
COMMENT ON COLUMN system_logs.new_value IS '操作后的值（JSON格式）';
COMMENT ON COLUMN system_logs.ip_address IS '操作用户IP地址';
COMMENT ON COLUMN system_logs.user_agent IS '用户浏览器信息';
COMMENT ON COLUMN system_logs.status IS '操作状态：SUCCESS/FAILURE/PENDING';
COMMENT ON COLUMN system_logs.error_message IS '错误信息（失败时）';
COMMENT ON COLUMN system_logs.created_at IS '操作时间';
