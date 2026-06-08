-- 课程倒计时计时改造 —— 数据库迁移脚本
-- 执行时间: 2026-06-03
-- 注意: 执行前请备份 course_sessions 和 course_progress 表

-- 1. 为 CourseSession 表新增倒计时相关字段
ALTER TABLE course_sessions
  ADD COLUMN IF NOT EXISTS remaining_time INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS window_deadline_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW() + INTERVAL '24 hours',
  ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'counting_down',
  ADD COLUMN IF NOT EXISTS paused_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS last_resumed_at TIMESTAMP WITH TIME ZONE;

-- 2. 为已有记录设置合理的默认值
-- 将已有的未结束会话标记为过期（因为旧会话没有 remaining_time 和 window_deadline_at）
UPDATE course_sessions
SET status = 'expired',
    end_time = COALESCE(end_time, NOW()),
    remaining_time = 0
WHERE status = 'counting_down' AND end_time IS NULL;

-- 3. 重置未完成的学习进度（已有未完成学习记录的用户需重新开始）
UPDATE course_progress
SET progress = 0,
    status = 'in_progress',
    completed_at = NULL,
    last_milestone = 0
WHERE status != 'completed';

-- 4. 将已完成的 CourseSession 记录标记为 completed 状态
UPDATE course_sessions
SET status = 'completed',
    remaining_time = 0
WHERE end_time IS NOT NULL AND (status IS NULL OR status = 'counting_down');

-- 5. 为已有活跃会话设置合理的 remaining_time（基于课程 duration）
-- 注意: 这一步需要关联 Course 表，但旧数据可能不完整，建议手动检查
-- UPDATE course_sessions cs
-- SET remaining_time = (c.duration * 60)
-- FROM courses c
-- WHERE cs.course_id = c.id AND cs.status = 'counting_down' AND cs.remaining_time = 0;

-- 验证
SELECT status, COUNT(*) as count FROM course_sessions GROUP BY status;
SELECT status, COUNT(*) as count FROM course_progress GROUP BY status;
