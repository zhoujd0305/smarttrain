-- Add total_duration column to user_course_records table
ALTER TABLE user_course_records ADD COLUMN IF NOT EXISTS total_duration INTEGER NOT NULL DEFAULT 0;
COMMENT ON COLUMN user_course_records.total_duration IS '课程总时长(秒)';
