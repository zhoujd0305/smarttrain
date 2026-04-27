-- 为 point_orders 表添加软删除字段
-- 添加 is_deleted 字段，默认值为 false
ALTER TABLE point_orders
ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT false;

-- 添加 deleted_at 字段，允许为空
ALTER TABLE point_orders
ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP NULL;

-- 创建索引以提高查询性能
CREATE INDEX IF NOT EXISTS idx_point_orders_is_deleted ON point_orders(is_deleted);
CREATE INDEX IF NOT EXISTS idx_point_orders_deleted_at ON point_orders(deleted_at);

-- 更新注释
COMMENT ON COLUMN point_orders.is_deleted IS '是否已删除（软删除标记）';
COMMENT ON COLUMN point_orders.deleted_at IS '删除时间';
