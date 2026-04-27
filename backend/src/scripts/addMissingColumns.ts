import sequelize from '../models/index';

/**
 * 添加缺失的数据库列
 * 1. Course表添加ks_folder_id列
 * 2. File表添加ks_folder_id列
 * 3. 确保files.ks_document_id列存在
 */
async function addMissingColumns() {
  try {
    console.log('开始添加缺失的数据库列...');

    // 添加Course表的ks_folder_id列（不带注释）
    await sequelize.query(`
      ALTER TABLE courses 
      ADD COLUMN IF NOT EXISTS ks_folder_id VARCHAR(255) NULL;
    `);
    console.log('✓ 成功添加courses.ks_folder_id列');

    // 添加Course表ks_folder_id列的注释
    await sequelize.query(`
      COMMENT ON COLUMN courses.ks_folder_id IS 'KnowledgeStack子文件夹ID，位于培训课程文件夹下';
    `);
    console.log('✓ 成功添加courses.ks_folder_id列注释');

    // 添加File表的ks_folder_id列（不带注释）
    await sequelize.query(`
      ALTER TABLE files 
      ADD COLUMN IF NOT EXISTS ks_folder_id VARCHAR(255) NULL;
    `);
    console.log('✓ 成功添加files.ks_folder_id列');

    // 添加File表ks_folder_id列的注释
    await sequelize.query(`
      COMMENT ON COLUMN files.ks_folder_id IS 'KnowledgeStack文件夹ID';
    `);
    console.log('✓ 成功添加files.ks_folder_id列注释');

    // 检查并添加files.ks_document_id列（如果不存在，不带注释）
    await sequelize.query(`
      ALTER TABLE files 
      ADD COLUMN IF NOT EXISTS ks_document_id VARCHAR(255) NULL;
    `);
    console.log('✓ 成功添加files.ks_document_id列');

    // 添加File表ks_document_id列的注释
    await sequelize.query(`
      COMMENT ON COLUMN files.ks_document_id IS 'KnowledgeStack文档ID';
    `);
    console.log('✓ 成功添加files.ks_document_id列注释');

    console.log('\n✅ 所有缺失的数据库列已成功添加！');
  } catch (error) {
    console.error('❌ 添加缺失列时出错:', error);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
}

// 执行脚本
addMissingColumns();
