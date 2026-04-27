-- 添加用户冻结状态字段
-- 执行此SQL以添加 is_frozen 列到 users 表

ALTER TABLE users
ADD COLUMN is_frozen BOOLEAN NOT NULL DEFAULT FALSE;

-- 添加注释说明
COMMENT ON COLUMN users.is_frozen IS '用户冻结状态，TRUE表示已冻结，FALSE表示未冻结。冻结用户无法登录系统。';
