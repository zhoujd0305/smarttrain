-- 添加课程分类标签字段到courses表
-- 分类：应知应会(required) / 赋能加油站(optional)

ALTER TABLE `courses`
ADD COLUMN `category` ENUM('required', 'optional') DEFAULT NULL COMMENT '课程分类：应知应会(required) / 赋能加油站(optional)' AFTER `reward_points`;

-- 创建索引以优化分类筛选查询
CREATE INDEX `idx_courses_category` ON `courses` (`category`);

-- 查看表结构确认修改
DESCRIBE `courses`;
