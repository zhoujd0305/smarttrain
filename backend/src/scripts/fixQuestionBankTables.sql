-- 删除现有的question_banks表（如果存在）
DROP TABLE IF EXISTS question_banks CASCADE;

-- 创建新的question_banks表，使用uuid类型
CREATE TABLE question_banks (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  course_id uuid NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
);

-- 创建更新触发器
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

-- 更新questions表的question_bank_id字段类型为uuid
ALTER TABLE questions 
ALTER COLUMN question_bank_id TYPE uuid USING question_bank_id::uuid;

-- 确保外键约束存在
ALTER TABLE questions 
ADD CONSTRAINT fk_questions_question_bank 
  FOREIGN KEY (question_bank_id) 
  REFERENCES question_banks(id) 
  ON DELETE CASCADE;