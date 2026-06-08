-- Migration: 创建触发器确保 course_sessions 标记为 completed 时自动同步 course_progress
-- 目的：防止 session 已完成但 progress 缺失/不一致的数据异常（日志由应用层统一记录）
-- 执行方式：psql -U postgres -d smarttrain -f migration-auto-complete-trigger.sql

-- 1. 确保 course_progress 有 (course_id, user_id) 唯一索引（已存在则跳过）
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE tablename = 'course_progress' AND indexname = 'uk_course_progress_user_course'
  ) THEN
    CREATE UNIQUE INDEX uk_course_progress_user_course ON course_progress (course_id, user_id);
  END IF;
END $$;

-- 2. 创建触发器函数（仅兜底 course_progress，system_logs 由应用层统一写入避免重复）
CREATE OR REPLACE FUNCTION ensure_course_progress_on_complete()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'completed' AND OLD.status != 'completed' THEN
    INSERT INTO course_progress (
      id, course_id, user_id, progress, status, last_milestone, completed_at, created_at, updated_at
    )
    VALUES (
      gen_random_uuid(),
      NEW.course_id,
      NEW.user_id,
      100,
      'completed',
      100,
      COALESCE(NEW.end_time, NOW()),
      NOW(),
      NOW()
    )
    ON CONFLICT (course_id, user_id) DO UPDATE SET
      status = 'completed',
      progress = 100,
      last_milestone = 100,
      completed_at = EXCLUDED.completed_at,
      updated_at = NOW();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 3. 绑定触发器
DROP TRIGGER IF EXISTS trg_ensure_progress_on_complete ON course_sessions;
CREATE TRIGGER trg_ensure_progress_on_complete
AFTER UPDATE ON course_sessions
FOR EACH ROW
EXECUTE FUNCTION ensure_course_progress_on_complete();
