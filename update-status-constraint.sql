-- 连接到数据库
\c smarttrain;

-- 1. 删除现有的检查约束
ALTER TABLE courses DROP CONSTRAINT IF EXISTS courses_status_check;

-- 2. 添加新的检查约束，包含'expired'选项
ALTER TABLE courses ADD CONSTRAINT courses_status_check CHECK (status IN ('published', 'draft', 'processing', 'expired'));

-- 显示更新后的表结构
\d+ courses;
