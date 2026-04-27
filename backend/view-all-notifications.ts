import Notification from './src/models/Notification';
import sequelize from './src/models/index';

async function viewAllNotifications() {
  try {
    console.log('=== 查看所有消息记录 ===');
    
    // 查询所有通知
    const notifications = await Notification.findAll({
      order: [['createdAt', 'DESC']]
    });
    
    console.log(`\n📊 总共有 ${notifications.length} 条消息记录`);
    console.log('==================================');
    
    if (notifications.length === 0) {
      console.log('✅ 没有消息记录');
      return;
    }
    
    // 按用户分组显示
    const notificationsByUser: Record<string, typeof Notification[]> = {};
    
    notifications.forEach(notification => {
      const userId = notification.userId;
      if (!notificationsByUser[userId]) {
        notificationsByUser[userId] = [];
      }
      notificationsByUser[userId].push(notification);
    });
    
    console.log(`\n👥 涉及 ${Object.keys(notificationsByUser).length} 个用户`);
    console.log('==================================');
    
    // 显示每个用户的通知
    Object.keys(notificationsByUser).forEach((userId, index) => {
      const userNotifications = notificationsByUser[userId];
      
      console.log(`\n${index + 1}. 用户ID: ${userId}`);
      console.log(`   通知数量: ${userNotifications.length}`);
      console.log(`   ------------------------`);
      
      userNotifications.forEach((notification, notifyIndex) => {
        console.log(`   ${notifyIndex + 1}. [${notification.type.toUpperCase()}] ${notification.title}`);
        console.log(`      内容: ${notification.content.substring(0, 50)}${notification.content.length > 50 ? '...' : ''}`);
        console.log(`      状态: ${notification.read ? '已读' : '未读'}`);
        console.log(`      发送者: ${notification.sender || '系统'}`);
        console.log(`      时间: ${notification.createdAt.toLocaleString('zh-CN')}`);
        console.log(`      ------------------------`);
      });
    });
    
    // 统计信息
    const totalUnread = notifications.filter(n => !n.read).length;
    console.log(`\n📈 统计信息:`);
    console.log(`   总通知数: ${notifications.length}`);
    console.log(`   未读通知: ${totalUnread}`);
    console.log(`   已读通知: ${notifications.length - totalUnread}`);
    console.log(`   未读率: ${((totalUnread / notifications.length) * 100).toFixed(1)}%`);
    
  } catch (error) {
    console.error('❌ 查看消息记录时出错:', error);
  } finally {
    // 关闭数据库连接
    await sequelize.close();
  }
}

// 执行脚本
viewAllNotifications();
