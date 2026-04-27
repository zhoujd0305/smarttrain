-- 在 courses 表中添加排序和置顶字段
-- 用于管理员手动调整课程展示顺序

-- 添加 sort_order 字段，用于自定义排序
ALTER TABLE courses ADD COLUMN IF NOT EXISTS sort_order INT DEFAULT 0;

-- 添加 is_pinned 字段，用于置顶功能
ALTER TABLE courses ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN DEFAULT FALSE;

-- 创建索引以提高排序查询性能
CREATE INDEX IF NOT EXISTS idx_courses_sort_order ON courses(sort_order);
CREATE INDEX IF NOT EXISTS idx_courses_is_pinned ON courses(is_pinned);
CREATE INDEX IF NOT EXISTS idx_courses_pinned_sort ON courses(is_pinned DESC, sort_order ASC);

-- 初始化现有数据：按创建时间倒序设置 sort_order
-- 越新的课程 sort_order 值越大，这样默认按 sort_order 排序时就是最新的在前
UPDATE courses 
SET sort_order = (
  SELECT COUNT(*) 
  FROM courses c2 
  WHERE c2.createdAt <= courses.createdAt
);
