-- 向questions表添加knowledge_point字段（PostgreSQL版本）

-- 检查knowledge_point字段是否存在，如果不存在则添加
DO $$ 
BEGIN 
    IF NOT EXISTS ( 
        SELECT 1 
        FROM information_schema.columns 
        WHERE table_name = 'questions' 
        AND column_name = 'knowledge_point' 
    ) THEN 
        ALTER TABLE questions ADD COLUMN knowledge_point TEXT NULL;
    END IF;
END $$;
