-- Add last_play_time column to user_course_records table
ALTER TABLE user_course_records ADD COLUMN IF NOT EXISTS last_play_time TIMESTAMP WITH TIME ZONE;
COMMENT ON COLUMN user_course_records.last_play_time IS '最后学习时间';
