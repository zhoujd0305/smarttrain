-- 修复表创建顺序，先创建没有外键依赖的表，再创建有依赖的表
-- 连接到数据库
\c smarttrain;

-- 创建扩展（如果需要）
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. 先创建courses表（因为files和exams依赖它）
CREATE TABLE IF NOT EXISTS courses (
  id UUID NOT NULL PRIMARY KEY DEFAULT uuid_generate_v4(),
  title VARCHAR(255) NOT NULL,
  thumbnail VARCHAR(255) NOT NULL,
  duration INTEGER NOT NULL,
  author VARCHAR(100) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('published', 'draft', 'processing')),
  description TEXT NULL,
  resource_url VARCHAR(255) NULL,
  type VARCHAR(20) NOT NULL CHECK (type IN ('video', 'document')),
  file_id UUID NULL,
  department VARCHAR(100) NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. 再创建files表（因为courses依赖它）
CREATE TABLE IF NOT EXISTS files (
  id UUID NOT NULL PRIMARY KEY DEFAULT uuid_generate_v4(),
  filename VARCHAR(255) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  path VARCHAR(255) NOT NULL,
  mimetype VARCHAR(100) NOT NULL,
  size BIGINT NOT NULL,
  url VARCHAR(255) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'deleted')),
  version INTEGER NOT NULL DEFAULT 1,
  bucket_name VARCHAR(100) NOT NULL DEFAULT 'smarttrain',
  etag VARCHAR(255) NULL,
  course_id UUID NULL REFERENCES courses(id) ON DELETE SET NULL,
  resource_type VARCHAR(50) NOT NULL,
  duration INTEGER NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. 添加courses表的file_id外键约束
ALTER TABLE courses ADD CONSTRAINT fk_courses_file FOREIGN KEY (file_id) REFERENCES files(id) ON DELETE SET NULL;

-- 4. 创建exams表
CREATE TABLE IF NOT EXISTS exams (
  id UUID NOT NULL PRIMARY KEY DEFAULT uuid_generate_v4(),
  title VARCHAR(255) NOT NULL,
  course_id UUID NOT NULL REFERENCES courses(id),
  score FLOAT NULL,
  total_questions INTEGER NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'draft', 'failed')),
  date_completed TIMESTAMP WITH TIME ZONE NULL,
  duration_minutes INTEGER NOT NULL,
  allowed_attempts INTEGER NOT NULL DEFAULT 3,
  attempts_used INTEGER NOT NULL DEFAULT 0,
  deadline TIMESTAMP WITH TIME ZONE NOT NULL,
  passing_score FLOAT NOT NULL DEFAULT 60,
  user_id UUID NULL REFERENCES users(id),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMP WITH TIME ZONE NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 5. 创建questions表
CREATE TABLE IF NOT EXISTS questions (
  id UUID NOT NULL PRIMARY KEY DEFAULT uuid_generate_v4(),
  exam_id UUID NOT NULL REFERENCES exams(id),
  question_type VARCHAR(20) NOT NULL CHECK (question_type IN ('single', 'multiple', 'judgment', 'fill', 'essay')),
  question_content TEXT NOT NULL,
  options JSONB NULL,
  correct_answer TEXT NOT NULL,
  score FLOAT NOT NULL DEFAULT 10,
  difficulty VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
  analysis TEXT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 6. 创建exam_results表
CREATE TABLE IF NOT EXISTS exam_results (
  id UUID NOT NULL PRIMARY KEY DEFAULT uuid_generate_v4(),
  exam_id UUID NOT NULL REFERENCES exams(id),
  user_id UUID NOT NULL REFERENCES users(id),
  score FLOAT NOT NULL,
  total_score FLOAT NOT NULL,
  is_passed BOOLEAN NOT NULL,
  answers JSONB NOT NULL,
  duration_used INTEGER NOT NULL,
  attempt_number INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 7. 创建user_course_records表
CREATE TABLE IF NOT EXISTS user_course_records (
  id UUID NOT NULL PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id),
  course_id UUID NOT NULL REFERENCES courses(id),
  progress INTEGER NOT NULL DEFAULT 0,
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  last_watched_at TIMESTAMP WITH TIME ZONE NULL,
  last_watched_position INTEGER NOT NULL DEFAULT 0,
  completed_at TIMESTAMP WITH TIME ZONE NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 8. 创建触发器函数，用于自动更新updated_at字段
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 9. 为新增的表添加更新触发器
CREATE TRIGGER IF NOT EXISTS update_courses_updated_at
    BEFORE UPDATE ON courses
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER IF NOT EXISTS update_files_updated_at
    BEFORE UPDATE ON files
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER IF NOT EXISTS update_exams_updated_at
    BEFORE UPDATE ON exams
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER IF NOT EXISTS update_questions_updated_at
    BEFORE UPDATE ON questions
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER IF NOT EXISTS update_exam_results_updated_at
    BEFORE UPDATE ON exam_results
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER IF NOT EXISTS update_user_course_records_updated_at
    BEFORE UPDATE ON user_course_records
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- 10. 添加索引
CREATE INDEX IF NOT EXISTS idx_courses_title ON courses(title);
CREATE INDEX IF NOT EXISTS idx_exams_course_id ON exams(course_id);
CREATE INDEX IF NOT EXISTS idx_questions_exam_id ON questions(exam_id);
CREATE INDEX IF NOT EXISTS idx_exam_results_user_id ON exam_results(user_id);
CREATE INDEX IF NOT EXISTS idx_user_course_records_user_id ON user_course_records(user_id);
CREATE INDEX IF NOT EXISTS idx_user_course_records_course_id ON user_course_records(course_id);

-- 11. 显示创建的表
\dt;
