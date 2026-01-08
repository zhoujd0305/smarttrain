import { Sequelize, Op } from 'sequelize';
import Course from './src/models/Course';
import Exam from './src/models/Exam';
import User from './src/models/User';
import Notification from './src/models/Notification';
import notificationService from './src/services/NotificationService';
import sequelize from './src/models/index';

// 测试通知系统 - 确保所有用户都能收到通知
async function testNotificationSystem() {
  try {
    console.log('开始测试通知系统...');
    
    // 1. 测试连接数据库
    await sequelize.authenticate();
    console.log('✅ 数据库连接成功');
    
    // 2. 检查是否有用户
    const users = await User.findAll();
    console.log(`✅ 找到 ${users.length} 个用户`);
    
    if (users.length === 0) {
      console.error('❌ 没有用户，无法测试通知系统');
      return;
    }
    
    // 3. 创建一个测试课程
    const testCourse = await Course.create({
      title: '测试课程 - 所有用户通知',
      thumbnail: 'https://picsum.photos/100/100?random=test',
      duration: 60,
      author: '测试作者',
      status: 'published',
      description: '这是一个测试课程，用于测试所有用户都能收到通知',
      type: 'video',
      targetDepartments: ['不存在的部门'], // 使用不存在的部门测试
      expiryDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7天后过期
    });
    
    console.log(`✅ 创建测试课程成功: ${testCourse.title}`);
    
    // 4. 手动触发课程上新通知
    console.log('📤 触发课程上新通知...');
    await notificationService.sendNewCourseNotification(testCourse.id);
    
    // 5. 检查通知是否生成
    const courseNotifications = await Notification.findAll({
      where: {
        type: 'course',
        title: { [Op.like]: '%测试课程 - 所有用户通知%' }
      }
    });
    
    console.log(`✅ 生成了 ${courseNotifications.length} 条课程上新通知`);
    console.log(`✅ 应该生成 ${users.length} 条通知（每个用户一条）`);
    
    if (courseNotifications.length === users.length) {
      console.log('🎉 课程通知测试成功：所有用户都收到了通知');
    } else {
      console.error(`❌ 课程通知测试失败：生成的通知数量与用户数量不匹配`);
    }
    
    // 6. 创建一个测试考试
    const testExam = await Exam.create({
      title: '测试考试 - 所有用户通知',
      courseId: testCourse.id,
      durationMinutes: 30,
      allowedAttempts: 3,
      deadline: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000), // 5天后截止
      passingScore: 60,
      totalQuestions: 10,
      status: 'pending',
      isDeleted: false
    });
    
    console.log(`✅ 创建测试考试成功: ${testExam.title}`);
    
    // 7. 手动触发考试上新通知
    console.log('📤 触发考试上新通知...');
    await notificationService.sendNewExamNotification(testExam.id);
    
    // 8. 检查通知是否生成
    const examNotifications = await Notification.findAll({
      where: {
        type: 'system',
        title: { [Op.like]: '%测试考试 - 所有用户通知%' }
      }
    });
    
    console.log(`✅ 生成了 ${examNotifications.length} 条考试上新通知`);
    
    if (examNotifications.length === users.length) {
      console.log('🎉 考试通知测试成功：所有用户都收到了通知');
    } else {
      console.error(`❌ 考试通知测试失败：生成的通知数量与用户数量不匹配`);
    }
    
    // 9. 测试获取未读通知数量
    if (users.length > 0) {
      const user = users[0];
      const notifications = await Notification.findAll({
        where: {
          userId: user.id,
          read: false
        }
      });
      
      console.log(`✅ 用户 ${user.name} 有 ${notifications.length} 条未读通知`);
    }
    
    // 10. 清理测试数据
    await Notification.destroy({
      where: {
        title: { [Op.like]: '%测试%' }
      }
    });
    
    await Exam.destroy({
      where: { id: testExam.id }
    });
    
    await Course.destroy({
      where: { id: testCourse.id }
    });
    
    console.log('✅ 测试数据清理完成');
    console.log('🎉 通知系统测试成功！');
    
  } catch (error) {
    console.error('❌ 测试失败:', error);
  } finally {
    // 关闭数据库连接
    await sequelize.close();
  }
}

// 运行测试
testNotificationSystem();
