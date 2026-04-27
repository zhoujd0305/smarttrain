-- 为exams表添加question_bank_id字段
ALTER TABLE exams 
ADD COLUMN IF NOT EXISTS question_bank_id uuid NULL,
ADD CONSTRAINT fk_exams_question_bank 
  FOREIGN KEY (question_bank_id) 
  REFERENCES question_banks(id) 
  ON DELETE SET NULL;