import Notification from './src/models/Notification';
import sequelize from './src/models/index';

async function clearAllNotifications() {
  try {
    console.log('=== 清空所有用户的所有消息通知 ===');
    
    // 开始事务
    const transaction = await sequelize.transaction();
    
    try {
      // 获取删除前的通知数量
      const beforeCount = await Notification.count();
      console.log(`\n📊 删除前总共有 ${beforeCount} 条消息通知`);
      
      if (beforeCount === 0) {
        console.log('✅ 没有消息通知需要删除');
        await transaction.commit();
        return;
      }
      
      console.log('\n🚀 开始删除所有消息通知...');
      
      // 删除所有通知
      const deletedCount = await Notification.destroy({
        where: {},
        transaction
      });
      
      // 提交事务
      await transaction.commit();
      
      console.log(`\n✅ 删除完成！`);
      console.log(`   删除了 ${deletedCount} 条消息通知`);
      console.log(`   剩余通知数量: 0`);
      console.log(`   删除成功率: ${((deletedCount / beforeCount) * 100).toFixed(1)}%`);
      
    } catch (error) {
      // 回滚事务
      await transaction.rollback();
      throw error;
    }
    
  } catch (error) {
    console.error('❌ 清空消息通知时出错:', error);
  } finally {
    // 关闭数据库连接
    await sequelize.close();
  }
}

// 执行脚本
clearAllNotifications();
