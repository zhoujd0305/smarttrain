-- 为部门增加“隐藏”标记：仅从部门选择列表中隐藏，不删除数据
ALTER TABLE departments
  ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN departments.is_hidden IS '是否在部门选择列表中隐藏（不删除数据）';

-- 隐藏 OA 中已取消的三个部门：文化部(8)、法务部(9)、文化演艺中心(14)
UPDATE departments
SET is_hidden = TRUE
WHERE oa_id IN ('8', '9', '14')
   OR name IN ('文化部', '法务部', '文化演艺中心');
