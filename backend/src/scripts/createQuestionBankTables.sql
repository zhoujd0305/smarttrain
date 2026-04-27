-- 创建题库表
CREATE TABLE IF NOT EXISTS question_banks (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  course_id VARCHAR(36) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 更新题目表，添加question_bank_id字段，允许为空
ALTER TABLE questions 
ADD COLUMN IF NOT EXISTS question_bank_id VARCHAR(36) NULL,
ADD CONSTRAINT fk_questions_question_bank 
  FOREIGN KEY (question_bank_id) 
  REFERENCES question_banks(id) 
  ON DELETE CASCADE;

-- 修改questions表的exam_id字段，允许为空
ALTER TABLE questions 
MODIFY COLUMN exam_id VARCHAR(36) NULL;