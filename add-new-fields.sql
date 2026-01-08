-- 连接到数据库
\c smarttrain;

-- 1. 为files表添加is_downloadable字段
ALTER TABLE files ADD COLUMN IF NOT EXISTS is_downloadable BOOLEAN NOT NULL DEFAULT true;

-- 2. 为courses表添加expiry_date字段
ALTER TABLE courses ADD COLUMN IF NOT EXISTS expiry_date TIMESTAMP WITH TIME ZONE NULL;

-- 3. 为courses表的status字段添加'expired'选项
ALTER TABLE courses ALTER COLUMN status SET DEFAULT 'draft';
ALTER TABLE courses ADD CONSTRAINT courses_status_check CHECK (status IN ('published', 'draft', 'processing', 'expired'));

-- 显示更新后的表结构
\dt+;
\d+ courses;
\d+ files;
