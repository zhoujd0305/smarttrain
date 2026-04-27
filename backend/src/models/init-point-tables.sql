-- PostgreSQL script for initializing point-related tables

-- 1. Update users table to add point_balance field
ALTER TABLE users ADD COLUMN IF NOT EXISTS point_balance INTEGER DEFAULT 0 NOT NULL;

-- 2. Create point_goods table for point mall goods
CREATE TABLE IF NOT EXISTS point_goods (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  image_url VARCHAR(255) NOT NULL,
  cost INTEGER NOT NULL CHECK (cost >= 1),
  stock INTEGER NOT NULL CHECK (stock >= 0),
  status VARCHAR(20) NOT NULL DEFAULT 'ON_SHELF' CHECK (status IN ('ON_SHELF', 'OFF_SHELF')),
  description TEXT NOT NULL,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. Create point_orders table for point mall orders
CREATE TABLE IF NOT EXISTS point_orders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id),
  good_id INTEGER NOT NULL REFERENCES point_goods(id),
  cost_snapshot INTEGER NOT NULL CHECK (cost_snapshot >= 1),
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'COMPLETED')),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 4. Create point_logs table for point transaction logs
CREATE TABLE IF NOT EXISTS point_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id),
  type VARCHAR(10) NOT NULL CHECK (type IN ('EARN', 'SPEND')),
  amount INTEGER NOT NULL CHECK (amount >= 1),
  balance_snapshot INTEGER NOT NULL,
  source_type VARCHAR(20) NOT NULL CHECK (source_type IN ('COURSE', 'EXAM', 'MALL', 'COMMUNITY', 'SYSTEM')),
  source_id INTEGER NULL,
  description VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Create necessary indexes
CREATE INDEX IF NOT EXISTS idx_point_logs_user_id ON point_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_point_orders_user_id ON point_orders(user_id);
CREATE INDEX IF NOT EXISTS idx_point_orders_status ON point_orders(status);
CREATE INDEX IF NOT EXISTS idx_point_goods_status ON point_goods(status);

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Add initial data (optional)
INSERT INTO point_goods (name, image_url, cost, stock, status, description) VALUES
('公司纪念杯', '/default-product.png', 100, 50, 'ON_SHELF', '精美的公司纪念杯，适合日常使用'),
('笔记本', '/default-product.png', 50, 100, 'ON_SHELF', '高质量的笔记本，适合记录工作笔记'),
('钢笔', '/default-product.png', 150, 30, 'ON_SHELF', '精致的钢笔，书写流畅')
ON CONFLICT DO NOTHING;

-- Create point_configs table if not exists
CREATE TABLE IF NOT EXISTS point_configs (
  id SERIAL PRIMARY KEY,
  config_type VARCHAR(50) NOT NULL UNIQUE,
  config_name VARCHAR(100) NOT NULL,
  config_value FLOAT NOT NULL DEFAULT 0,
  description VARCHAR(255),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Initialize point config values
INSERT INTO point_configs (config_type, config_name, config_value, description) VALUES
('COURSE_COMPLETE', '课程完成积分', 10, '用户完成课程学习后获得的积分'),
('EXAM_PASS', '考试通过积分', 20, '用户考试通过后获得的总积分（按比例发放）'),
('COMMENT_APPROVE', '评论审核通过积分', 5, '用户发表评论审核通过后获得的积分')
ON CONFLICT (config_type) DO NOTHING;
