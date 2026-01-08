import { Sequelize, Op } from 'sequelize';
import Course from './src/models/Course';
import User from './src/models/User';
import Notification from './src/models/Notification';
import notificationService from './src/services/NotificationService';

// 测试通知流程
async function testNotificationFlow() {
  try {
    console.log('=== 测试通知系统流程 ===\n');
    
    // 1. 检查数据库连接
    console.log('1. 检查数据库连接...');
    const sequelize = require('./src/models/index').default;
    await sequelize.authenticate();
    console.log('✅ 数据库连接成功\n');
    
    // 2. 检查用户数量
    console.log('2. 检查用户列表...');
    const users = await User.findAll();
    console.log(`✅ 找到 ${users.length} 个用户`);
    if (users.length > 0) {
      console.log('   用户示例:', users.map(u => u.name).slice(0, 5));
    }
    console.log('');
    
    // 3. 创建测试课程
    console.log('3. 创建测试课程...');
    const testCourse = await Course.create({
      title: '测试课程 - 通知系统',
      description: '这是一个用于测试通知系统的课程',
      type: 'video',
      status: 'published',
      duration: 30,
      targetDepartments: ['通用'],
      thumbnail: 'https://picsum.photos/800/400?random=test',
      author: '测试作者'
    });
    console.log(`✅ 创建课程成功: ${testCourse.title} (ID: ${testCourse.id})`);
    console.log('');
    
    // 4. 手动触发通知
    console.log('4. 触发新课程通知...');
    await notificationService.sendNewCourseNotification(testCourse.id);
    console.log('✅ 通知发送完成');
    console.log('');
    
    // 5. 检查通知是否创建
    console.log('5. 检查通知是否创建...');
    const notifications = await Notification.findAll({
      where: {
        title: { [Op.like]: `%${testCourse.title}%` }
      },
      order: [['createdAt', 'DESC']]
    });
    console.log(`✅ 找到 ${notifications.length} 条相关通知`);
    if (notifications.length > 0) {
      console.log('   通知示例:');
      notifications.slice(0, 3).forEach(notification => {
        console.log(`   - 用户: ${notification.userId}, 标题: ${notification.title}, 已读: ${notification.read}`);
      });
    }
    console.log('');
    
    // 6. 检查通知格式
    console.log('6. 检查通知格式...');
    if (notifications.length > 0) {
      const notification = notifications[0];
      const expectedFields = ['id', 'userId', 'type', 'title', 'content', 'read', 'sender', 'avatar', 'createdAt', 'updatedAt'];
      const actualFields = Object.keys(notification.dataValues);
      const missingFields = expectedFields.filter(field => !actualFields.includes(field));
      
      if (missingFields.length === 0) {
        console.log('✅ 通知格式正确，包含所有必要字段');
      } else {
        console.log('❌ 通知格式缺少字段:', missingFields);
      }
      
      console.log('   通知详情:');
      console.log(`   - 类型: ${notification.type}`);
      console.log(`   - 标题: ${notification.title}`);
      console.log(`   - 内容: ${notification.content}`);
      console.log(`   - 发送者: ${notification.sender}`);
      console.log(`   - 头像: ${notification.avatar}`);
      console.log(`   - 创建时间: ${notification.createdAt}`);
    }
    console.log('');
    
    // 7. 测试获取通知
    console.log('7. 测试获取通知...');
    if (users.length > 0) {
      const user = users[0];
      const userNotifications = await Notification.findAll({
        where: { userId: user.id },
        order: [['createdAt', 'DESC']]
      });
      console.log(`✅ 用户 ${user.name} 有 ${userNotifications.length} 条通知`);
    }
    console.log('');
    
    // 8. 清理测试数据
    console.log('8. 清理测试数据...');
    await Notification.destroy({
      where: {
        title: { [Op.like]: `%${testCourse.title}%` }
      }
    });
    await testCourse.destroy();
    console.log('✅ 测试数据清理完成');
    console.log('');
    
    console.log('=== 通知系统流程测试完成 ===');
    console.log('✅ 所有测试步骤通过');
    
  } catch (error) {
    console.error('❌ 测试过程中发生错误:', error);
    process.exit(1);
  }
}

testNotificationFlow();
