-- 创建题库表
CREATE TABLE IF NOT EXISTS question_banks (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  course_id VARCHAR(36) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 添加外键约束
ALTER TABLE question_banks 
ADD CONSTRAINT fk_question_banks_course 
  FOREIGN KEY (course_id) 
  REFERENCES courses(id) 
  ON DELETE CASCADE;

-- 创建更新触发器，用于自动更新updated_at字段
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_question_banks_updated_at
    BEFORE UPDATE ON question_banks
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- 更新题目表，添加question_bank_id字段，允许为空
ALTER TABLE questions 
ADD COLUMN IF NOT EXISTS question_bank_id VARCHAR(36) NULL;

-- 添加外键约束
ALTER TABLE questions 
ADD CONSTRAINT fk_questions_question_bank 
  FOREIGN KEY (question_bank_id) 
  REFERENCES question_banks(id) 
  ON DELETE CASCADE;

-- 修改questions表的exam_id字段，允许为空
ALTER TABLE questions 
ALTER COLUMN exam_id DROP NOT NULL;