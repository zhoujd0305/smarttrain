import sequelize from '../models/index';

/**
 * 为 point_goods 表添加软删除字段
 * 1. is_deleted - 标记是否已删除
 * 2. deleted_at - 删除时间
 */
async function addPointGoodSoftDelete() {
  try {
    console.log('开始为 point_goods 表添加软删除字段...');

    // 添加 is_deleted 列
    await sequelize.query(`
      ALTER TABLE point_goods
      ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE;
    `);
    console.log('✓ 成功添加 point_goods.is_deleted 列');

    // 添加 deleted_at 列
    await sequelize.query(`
      ALTER TABLE point_goods
      ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP NULL;
    `);
    console.log('✓ 成功添加 point_goods.deleted_at 列');

    console.log('\n✅ 软删除字段已成功添加！');
  } catch (error) {
    console.error('❌ 添加软删除字段时出错:', error);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
}

// 执行脚本
addPointGoodSoftDelete();
