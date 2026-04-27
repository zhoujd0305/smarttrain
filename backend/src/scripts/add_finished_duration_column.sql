-- Add finished_duration column to user_course_records table
ALTER TABLE user_course_records ADD COLUMN IF NOT EXISTS finished_duration INTEGER NOT NULL DEFAULT 0;
COMMENT ON COLUMN user_course_records.finished_duration IS '已看时长(秒，用于断点续播)';
