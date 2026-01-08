-- 添加软删除字段到exams表
ALTER TABLE exams ADD COLUMN is_deleted BOOLEAN DEFAULT false;
ALTER TABLE exams ADD COLUMN deleted_at TIMESTAMP NULL DEFAULT NULL;

-- 添加answers字段到exam_results表
ALTER TABLE exam_results ADD COLUMN answers JSON NULL DEFAULT NULL;