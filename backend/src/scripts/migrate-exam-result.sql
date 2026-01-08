-- 添加startTime和lastActivityTime字段到exam_results表
ALTER TABLE exam_results ADD COLUMN start_time TIMESTAMP NULL DEFAULT NULL;
ALTER TABLE exam_results ADD COLUMN last_activity_time TIMESTAMP NULL DEFAULT NULL;

-- 更新exam_results表的status字段，添加in_progress枚举值
ALTER TABLE exam_results MODIFY COLUMN status ENUM('pending', 'completed', 'failed', 'in_progress') NOT NULL DEFAULT 'pending';