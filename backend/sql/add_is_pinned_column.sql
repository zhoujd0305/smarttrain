-- 在 communication_posts 表中添加 is_pinned 字段
ALTER TABLE communication_posts ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN DEFAULT FALSE;