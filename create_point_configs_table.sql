-- 积分配置表
CREATE TABLE IF NOT EXISTS point_configs (
  id SERIAL PRIMARY KEY,
  config_type VARCHAR(50) NOT NULL UNIQUE,
  config_name VARCHAR(100) NOT NULL,
  config_value FLOAT NOT NULL DEFAULT 0,
  description VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 初始化默认配置
INSERT INTO point_configs (config_type, config_name, config_value, description) VALUES
  ('COURSE_COMPLETE', '课程完成积分', 10, '用户完成课程学习后获得的积分'),
  ('EXAM_PASS', '考试通过积分', 20, '用户考试通过后获得的总积分（按比例发放）'),
  ('COMMENT_APPROVE', '评论审核通过积分', 5, '用户发表评论审核通过后获得的积分')
ON CONFLICT (config_type) DO NOTHING;
