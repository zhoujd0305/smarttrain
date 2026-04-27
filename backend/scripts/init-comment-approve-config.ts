/**
 * 初始化评论审核通过积分配置
 * 运行: npx ts-node scripts/init-comment-approve-config.ts
 */

import { PointConfig } from '../src/models';
import sequelize from '../src/models/index';

async function initCommentApproveConfig() {
  try {
    console.log('开始初始化评论审核通过积分配置...');

    // 检查是否已存在 COMMENT_APPROVE 配置
    const existingConfig = await PointConfig.findOne({
      where: { configType: 'COMMENT_APPROVE' }
    });

    if (existingConfig) {
      console.log('COMMENT_APPROVE 配置已存在:');
      console.log(`  - 配置名称: ${existingConfig.configName}`);
      console.log(`  - 积分值: ${existingConfig.configValue}`);
      console.log(`  - 描述: ${existingConfig.description}`);
      console.log('无需重复初始化。');
      return;
    }

    // 创建 COMMENT_APPROVE 配置
    const config = await PointConfig.create({
      configType: 'COMMENT_APPROVE',
      configName: '评论审核通过积分',
      configValue: 5,
      description: '用户发表评论审核通过后获得的积分（评论内容需超过100字）'
    });

    console.log('✅ 评论审核通过积分配置创建成功!');
    console.log(`  - ID: ${config.id}`);
    console.log(`  - 配置类型: ${config.configType}`);
    console.log(`  - 配置名称: ${config.configName}`);
    console.log(`  - 积分值: ${config.configValue}`);
    console.log(`  - 描述: ${config.description}`);

  } catch (error) {
    console.error('❌ 初始化失败:', error);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
}

// 运行脚本
initCommentApproveConfig();
