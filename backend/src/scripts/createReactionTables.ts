import { sequelize } from '../models';

/**
 * 创建点赞/送花功能相关的数据库表
 * 1. 在 communication_posts 表中添加 like_count 和 flower_count 列
 * 2. 创建 post_reactions 表记录用户的点赞/送花行为
 */
const createReactionTables = async () => {
  try {
    console.log('开始创建点赞/送花功能相关的数据库表...');

    // 1. 检查并添加 like_count 列到 communication_posts 表
    const [likeCountResults] = await sequelize.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'communication_posts' AND column_name = 'like_count'
    `);

    if ((likeCountResults as any[]).length === 0) {
      console.log('添加 like_count 列到 communication_posts 表...');
      await sequelize.query(`
        ALTER TABLE communication_posts 
        ADD COLUMN like_count INTEGER NOT NULL DEFAULT 0
      `);
      console.log('like_count 列添加成功');
    } else {
      console.log('like_count 列已存在，跳过');
    }

    // 2. 检查并添加 flower_count 列到 communication_posts 表
    const [flowerCountResults] = await sequelize.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'communication_posts' AND column_name = 'flower_count'
    `);

    if ((flowerCountResults as any[]).length === 0) {
      console.log('添加 flower_count 列到 communication_posts 表...');
      await sequelize.query(`
        ALTER TABLE communication_posts 
        ADD COLUMN flower_count INTEGER NOT NULL DEFAULT 0
      `);
      console.log('flower_count 列添加成功');
    } else {
      console.log('flower_count 列已存在，跳过');
    }

    // 3. 创建 post_reactions 表
    console.log('创建 post_reactions 表...');
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS post_reactions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        post_id UUID NOT NULL REFERENCES communication_posts(id) ON DELETE CASCADE,
        reaction_type VARCHAR(10) NOT NULL CHECK (reaction_type IN ('LIKE', 'FLOWER')),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, post_id, reaction_type)
      )
    `);
    console.log('post_reactions 表创建成功');

    // 4. 创建索引
    console.log('创建索引...');
    await sequelize.query(`
      CREATE INDEX IF NOT EXISTS idx_post_reactions_user_id ON post_reactions(user_id);
      CREATE INDEX IF NOT EXISTS idx_post_reactions_post_id ON post_reactions(post_id);
      CREATE INDEX IF NOT EXISTS idx_post_reactions_type ON post_reactions(reaction_type);
      CREATE INDEX IF NOT EXISTS idx_communication_posts_like_count ON communication_posts(like_count);
      CREATE INDEX IF NOT EXISTS idx_communication_posts_flower_count ON communication_posts(flower_count);
    `);
    console.log('索引创建成功');

    console.log('所有数据库表和列创建完成！');
  } catch (error) {
    console.error('创建数据库表失败:', error);
    throw error;
  } finally {
    await sequelize.close();
  }
};

// 如果直接运行此脚本
if (require.main === module) {
  createReactionTables()
    .then(() => {
      console.log('脚本执行完成');
      process.exit(0);
    })
    .catch((error) => {
      console.error('脚本执行失败:', error);
      process.exit(1);
    });
}

export default createReactionTables;
