-- 向questions表添加knowledge_point字段
USE smarttrain;

-- 检查knowledge_point字段是否存在，如果不存在则添加
SET @col_exists = (SELECT COUNT(*) FROM information_schema.columns 
                   WHERE table_schema = 'smarttrain' 
                   AND table_name = 'questions' 
                   AND column_name = 'knowledge_point');

SET @sql = IF(@col_exists = 0, 
              'ALTER TABLE questions ADD COLUMN knowledge_point TEXT NULL AFTER analysis', 
              'SELECT "Column already exists"');

PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
