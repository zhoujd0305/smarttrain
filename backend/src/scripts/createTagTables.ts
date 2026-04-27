import { sequelize } from '../models';

/**
 * 创建标签功能相关的数据库表
 * 1. 创建 tags 表存储标签信息
 * 2. 创建 course_tags 表记录课程和标签的关联关系
 */
const createTagTables = async () => {
  try {
    console.log('开始创建标签功能相关的数据库表...');

    // 1. 创建 tags 表
    console.log('创建 tags 表...');
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS tags (
        id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
        name VARCHAR(100) NOT NULL UNIQUE,
        color VARCHAR(7) NOT NULL DEFAULT '#3B82F6',
        created_by VARCHAR(100) NOT NULL,
        usage_count INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('tags 表创建成功');

    // 2. 创建 course_tags 关联表
    console.log('创建 course_tags 表...');
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS course_tags (
        id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
        course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
        tag_id UUID NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(course_id, tag_id)
      )
    `);
    console.log('course_tags 表创建成功');

    // 3. 创建索引
    console.log('创建索引...');
    await sequelize.query(`
      CREATE INDEX IF NOT EXISTS idx_course_tags_course_id ON course_tags(course_id);
      CREATE INDEX IF NOT EXISTS idx_course_tags_tag_id ON course_tags(tag_id);
      CREATE INDEX IF NOT EXISTS idx_tags_name ON tags(name);
      CREATE INDEX IF NOT EXISTS idx_tags_usage_count ON tags(usage_count DESC);
    `);
    console.log('索引创建成功');

    // 4. 添加表注释
    console.log('添加表注释...');
    await sequelize.query(`
      COMMENT ON TABLE tags IS '标签表，存储课程标签信息';
      COMMENT ON TABLE course_tags IS '课程-标签关联表，存储课程和标签的多对多关系';
      COMMENT ON COLUMN tags.name IS '标签名称';
      COMMENT ON COLUMN tags.color IS '标签颜色（十六进制）';
      COMMENT ON COLUMN tags.created_by IS '创建者名称';
      COMMENT ON COLUMN tags.usage_count IS '使用次数统计';
    `);
    console.log('注释添加成功');

    console.log('所有标签相关的数据库表创建完成！');
  } catch (error) {
    console.error('创建数据库表失败:', error);
    throw error;
  } finally {
    await sequelize.close();
  }
};

// 如果直接运行此脚本
if (require.main === module) {
  createTagTables()
    .then(() => {
      console.log('脚本执行完成');
      process.exit(0);
    })
    .catch((error) => {
      console.error('脚本执行失败:', error);
      process.exit(1);
    });
}

export default createTagTables;
