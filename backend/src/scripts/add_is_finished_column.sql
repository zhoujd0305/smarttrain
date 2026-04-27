-- Add is_finished column to user_course_records table
ALTER TABLE user_course_records ADD COLUMN IF NOT EXISTS is_finished BOOLEAN NOT NULL DEFAULT false;
COMMENT ON COLUMN user_course_records.is_finished IS '是否已完成';
