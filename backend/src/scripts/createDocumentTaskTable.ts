import sequelize from '../models';
import DocumentTask from '../models/DocumentTask';

/**
 * 创建 document_tasks 表的脚本
 * 用于解决 "relation \"document_tasks\" does not exist" 错误
 */
async function createDocumentTaskTable() {
  try {
    console.log('=== 开始创建 document_tasks 表 ===');
    
    // 检查数据库连接
    await sequelize.authenticate();
    console.log('数据库连接成功');
    
    // 同步 DocumentTask 模型到数据库
    await DocumentTask.sync({ force: false });
    console.log('document_tasks 表创建/同步成功');
    
    // 验证表是否存在
    const tableExists = await sequelize.getQueryInterface().showAllTables();
    if (tableExists.includes('document_tasks')) {
      console.log('✓ document_tasks 表已存在');
    } else {
      console.log('✗ document_tasks 表不存在');
    }
    
    console.log('=== document_tasks 表创建完成 ===');
  } catch (error) {
    console.error('创建 document_tasks 表时出错:', error);
    process.exit(1);
  } finally {
    // 关闭数据库连接
    await sequelize.close();
    console.log('数据库连接已关闭');
  }
}

// 执行脚本
createDocumentTaskTable();