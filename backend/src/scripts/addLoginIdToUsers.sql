-- 为users表添加login_id字段
ALTER TABLE users ADD COLUMN IF NOT EXISTS login_id VARCHAR(100) UNIQUE;
