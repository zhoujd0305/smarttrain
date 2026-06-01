-- =====================================================
-- 学习在席检测 (Study Presence Guard) 数据库迁移脚本
-- 创建时间: 2026-05-18
-- =====================================================

-- -----------------------------------------------------
-- 1. 扩展 courses 表：新增 presence_config 策略配置字段
-- -----------------------------------------------------
ALTER TABLE courses ADD COLUMN IF NOT EXISTS presence_config JSONB DEFAULT NULL;
COMMENT ON COLUMN courses.presence_config IS '在席检测策略配置';

-- -----------------------------------------------------
-- 2. 扩展 course_sessions 表：新增有效时长、检测状态等字段
-- -----------------------------------------------------
ALTER TABLE course_sessions ADD COLUMN IF NOT EXISTS effective_duration INTEGER DEFAULT 0;
COMMENT ON COLUMN course_sessions.effective_duration IS '有效学习时长（秒）';

ALTER TABLE course_sessions ADD COLUMN IF NOT EXISTS pause_duration INTEGER DEFAULT 0;
COMMENT ON COLUMN course_sessions.pause_duration IS '暂停时长（秒）';

ALTER TABLE course_sessions ADD COLUMN IF NOT EXISTS watch_duration INTEGER DEFAULT 0;
COMMENT ON COLUMN course_sessions.watch_duration IS '页面停留总时长（秒），含暂停时段';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'guard_status_enum') THEN
    CREATE TYPE guard_status_enum AS ENUM ('active', 'paused', 'completed', 'not_applicable');
  END IF;
END $$;
ALTER TABLE course_sessions ADD COLUMN IF NOT EXISTS guard_status guard_status_enum DEFAULT 'not_applicable';
COMMENT ON COLUMN course_sessions.guard_status IS '在席检测状态';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'camera_permission_enum') THEN
    CREATE TYPE camera_permission_enum AS ENUM ('granted', 'denied', 'unavailable');
  END IF;
END $$;
ALTER TABLE course_sessions ADD COLUMN IF NOT EXISTS camera_permission camera_permission_enum DEFAULT NULL;
COMMENT ON COLUMN course_sessions.camera_permission IS '摄像头授权状态';

ALTER TABLE course_sessions ADD COLUMN IF NOT EXISTS anomaly_count INTEGER DEFAULT 0;
COMMENT ON COLUMN course_sessions.anomaly_count IS '异常次数';

ALTER TABLE course_sessions ADD COLUMN IF NOT EXISTS presence_config_snapshot JSONB DEFAULT NULL;
COMMENT ON COLUMN course_sessions.presence_config_snapshot IS '启动时快照的策略配置';

ALTER TABLE course_sessions ADD COLUMN IF NOT EXISTS last_heartbeat_at TIMESTAMP DEFAULT NULL;
COMMENT ON COLUMN course_sessions.last_heartbeat_at IS '最后一次收到心跳的时间';

ALTER TABLE course_sessions ADD COLUMN IF NOT EXISTS next_presence_check_at TIMESTAMP DEFAULT NULL;
COMMENT ON COLUMN course_sessions.next_presence_check_at IS '下一次在席检测触发时间';

ALTER TABLE course_sessions ADD COLUMN IF NOT EXISTS last_presence_check_at TIMESTAMP DEFAULT NULL;
COMMENT ON COLUMN course_sessions.last_presence_check_at IS '最后一次触发检测的时间';

-- 调度器索引：基于 next_presence_check_at 的索引驱动查询
CREATE INDEX IF NOT EXISTS idx_sessions_presence_due
ON course_sessions (guard_status, next_presence_check_at);

-- -----------------------------------------------------
-- 3. 创建 presence_check_tasks 表
-- -----------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'check_task_status_enum') THEN
    CREATE TYPE check_task_status_enum AS ENUM ('pending', 'running', 'passed', 'failed', 'paused', 'retry_required');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'check_stage_enum') THEN
    CREATE TYPE check_stage_enum AS ENUM ('L1', 'L2', 'L3');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'trigger_reason_enum') THEN
    CREATE TYPE trigger_reason_enum AS ENUM ('scheduled', 'risk');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'anomaly_level_enum') THEN
    CREATE TYPE anomaly_level_enum AS ENUM ('low', 'medium', 'high');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS presence_check_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES course_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  status check_task_status_enum DEFAULT 'pending',
  current_stage check_stage_enum DEFAULT 'L1',
  trigger_reason trigger_reason_enum DEFAULT 'scheduled',
  server_nonce VARCHAR(64),
  idempotency_key VARCHAR(64),
  deadline_at TIMESTAMP,
  expired_at TIMESTAMP,
  next_action VARCHAR(32),
  failure_reason VARCHAR(128),
  retry_count INTEGER DEFAULT 0,
  client_ack_at TIMESTAMP,
  issued_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  l1_started_at TIMESTAMP,
  l1_finished_at TIMESTAMP,
  l2_started_at TIMESTAMP,
  l2_deadline_at TIMESTAMP,
  l3_started_at TIMESTAMP,
  completed_at TIMESTAMP,
  decision VARCHAR(32),
  pause_at TIMESTAMP,
  anomaly_level anomaly_level_enum DEFAULT 'low',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_pcheck_tasks_session ON presence_check_tasks(session_id);
CREATE INDEX IF NOT EXISTS idx_pcheck_tasks_user ON presence_check_tasks(user_id);
CREATE INDEX IF NOT EXISTS idx_pcheck_tasks_status ON presence_check_tasks(status, current_stage);

COMMENT ON TABLE presence_check_tasks IS '在席检测任务';

-- -----------------------------------------------------
-- 4. 创建 presence_check_stage_results 表
-- -----------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'stage_result_status_enum') THEN
    CREATE TYPE stage_result_status_enum AS ENUM ('passed', 'failed', 'uncertain');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS presence_check_stage_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  check_id UUID NOT NULL REFERENCES presence_check_tasks(id) ON DELETE CASCADE,
  stage check_stage_enum NOT NULL,
  status stage_result_status_enum,
  face_detected BOOLEAN,
  face_count INTEGER,
  confidence DECIMAL(4,3),
  valid_frames INTEGER,
  total_frames INTEGER,
  reason_code VARCHAR(128),
  detector_name VARCHAR(128),
  detector_version VARCHAR(64),
  client_platform VARCHAR(32),
  browser VARCHAR(128),
  server_received_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  client_reported_at TIMESTAMP,
  is_late BOOLEAN DEFAULT FALSE,
  is_duplicate BOOLEAN DEFAULT FALSE,
  raw_result JSONB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_pstage_results_check ON presence_check_stage_results(check_id);

COMMENT ON TABLE presence_check_stage_results IS '在席检测各阶段结果';

-- -----------------------------------------------------
-- 5. 创建 presence_evidence 表（异常图片证据）
-- -----------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'review_status_enum') THEN
    CREATE TYPE review_status_enum AS ENUM ('pending', 'done', 'failed');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'model_presence_enum') THEN
    CREATE TYPE model_presence_enum AS ENUM ('present', 'absent', 'uncertain');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS presence_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  check_id UUID NOT NULL REFERENCES presence_check_tasks(id) ON DELETE CASCADE,
  object_key VARCHAR(512) NOT NULL,
  file_size INTEGER,
  mime_type VARCHAR(64),
  image_hash VARCHAR(64),
  width INTEGER,
  height INTEGER,
  uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMP,
  deleted_at TIMESTAMP,
  model_review_status review_status_enum DEFAULT 'pending',
  ai_model VARCHAR(64),
  prompt_version VARCHAR(32),
  model_presence model_presence_enum,
  model_confidence DECIMAL(4,3),
  model_reasons JSONB,
  model_response JSONB,
  reviewed_at TIMESTAMP,
  review_latency_ms INTEGER,
  review_error_code VARCHAR(128),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_pevidence_check ON presence_evidence(check_id);
CREATE INDEX IF NOT EXISTS idx_pevidence_pending ON presence_evidence(model_review_status) WHERE model_review_status = 'pending';
CREATE INDEX IF NOT EXISTS idx_pevidence_expires ON presence_evidence(expires_at) WHERE expires_at IS NOT NULL;

COMMENT ON TABLE presence_evidence IS '在席检测异常图片证据';

-- -----------------------------------------------------
-- 6. 创建 consent_records 表（同意记录审计）
-- -----------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'consent_type_enum') THEN
    CREATE TYPE consent_type_enum AS ENUM ('presence_guard');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS consent_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id UUID REFERENCES courses(id) ON DELETE CASCADE,
  tenant_id VARCHAR(64),
  consent_type consent_type_enum NOT NULL DEFAULT 'presence_guard',
  policy_version VARCHAR(32) NOT NULL,
  consent_text_hash VARCHAR(64) NOT NULL,
  agreed BOOLEAN NOT NULL,
  agreed_at TIMESTAMP,
  revoked_at TIMESTAMP,
  ip VARCHAR(45),
  user_agent TEXT,
  source VARCHAR(64),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_consent_user ON consent_records(user_id);
CREATE INDEX IF NOT EXISTS idx_consent_course ON consent_records(course_id);
CREATE INDEX IF NOT EXISTS idx_consent_user_course ON consent_records(user_id, course_id);

COMMENT ON TABLE consent_records IS '在席检测同意记录审计';

-- -----------------------------------------------------
-- 7. 创建 study_time_segments 表（计时区间账本）
-- -----------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'segment_type_enum') THEN
    CREATE TYPE segment_type_enum AS ENUM ('active', 'pending', 'paused');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'segment_reason_enum') THEN
    CREATE TYPE segment_reason_enum AS ENUM (
      'normal', 'l1_failed', 'l2_failed', 'l3_absent', 'l3_uncertain',
      'page_hidden', 'heartbeat_lost', 'manual_pause'
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS study_time_segments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES course_sessions(id) ON DELETE CASCADE,
  segment_type segment_type_enum NOT NULL,
  reason segment_reason_enum DEFAULT 'normal',
  started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ended_at TIMESTAMP,
  counted BOOLEAN DEFAULT TRUE,
  duration_sec INTEGER,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_segments_session ON study_time_segments(session_id);
CREATE INDEX IF NOT EXISTS idx_segments_session_type ON study_time_segments(session_id, segment_type, counted);

COMMENT ON TABLE study_time_segments IS '学习计时区间账本';
