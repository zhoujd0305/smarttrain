import Notification from '../models/Notification';
import User from '../models/User';
import Course from '../models/Course';
import Exam from '../models/Exam';
import CourseProgress from '../models/CourseProgress';
import ExamResult from '../models/ExamResult';
import { Op } from 'sequelize';

// 通知类型定义
type NotificationType = 'course' | 'system' | 'reminder' | 'chat';

// 通知服务类
class NotificationService {
  /**
   * 创建并发送课程上新通知
   * @param courseId 课程ID
   */
  async sendNewCourseNotification(courseId: string): Promise<void> {
    try {
      // 获取课程详情
      const course = await Course.findByPk(courseId);
      if (!course) {
        console.error('Course not found for notification:', courseId);
        return;
      }

      console.log(`发送新课程通知：${course.title} 给所有用户`);
      
      // 发送给所有用户，移除部门限制
      await this.sendNotificationToAllUsers({
        type: 'course',
        title: `新课程发布：${course.title}`,
        content: `${course.description || '新的培训课程已发布，请及时学习。'}`,
        sender: '系统',
        avatar: 'https://picsum.photos/100/100?random=system'
      });
    } catch (error) {
      console.error('Error sending new course notification:', error);
    }
  }

  /**
   * 创建并发送考试上新通知
   * @param examId 考试ID
   */
  async sendNewExamNotification(examId: string): Promise<void> {
    try {
      // 获取考试详情和关联的课程
      const exam = await Exam.findByPk(examId);
      if (!exam) {
        console.error('Exam not found for notification:', examId);
        return;
      }

      const course = await Course.findByPk(exam.courseId);
      if (!course) {
        console.error('Course not found for exam:', exam.courseId);
        return;
      }

      console.log(`发送新考试通知：${exam.title} 给所有用户`);
      
      // 发送给所有用户，移除部门限制
      await this.sendNotificationToAllUsers({
        type: 'system',
        title: `新考试发布：${exam.title}`,
        content: `课程 ${course.title} 的新考试已发布，考试时长 ${exam.durationMinutes} 分钟，请及时参加。`,
        sender: '系统',
        avatar: 'https://picsum.photos/100/100?random=system'
      });
    } catch (error) {
      console.error('Error sending new exam notification:', error);
    }
  }

  /**
   * 发送课程到期提醒
   * @param daysBeforeExpiry 到期前几天发送提醒
   */
  async sendCourseExpiryReminders(daysBeforeExpiry: number): Promise<void> {
    try {
      console.log(`Sending course expiry reminders for ${daysBeforeExpiry} days before expiry...`);
      
      // 计算到期时间范围
      const today = new Date();
      const expiryDate = new Date();
      expiryDate.setDate(today.getDate() + daysBeforeExpiry);
      expiryDate.setHours(0, 0, 0, 0);
      
      const nextDay = new Date(expiryDate);
      nextDay.setDate(expiryDate.getDate() + 1);
      
      // 查找即将到期的课程
      const courses = await Course.findAll({
        where: {
          status: 'published',
          expiryDate: {
            [Op.gte]: expiryDate,
            [Op.lt]: nextDay
          }
        }
      });
      
      console.log(`Found ${courses.length} courses expiring in ${daysBeforeExpiry} days`);
      
      for (const course of courses) {
        // 获取未完成学习的用户
        const incompleteUsers = await this.getIncompleteCourseUsers(course.id);
        
        console.log(`Course ${course.title} has ${incompleteUsers.length} incomplete users`);
        
        // 发送通知给每个未完成学习的用户
        for (const user of incompleteUsers) {
          await Notification.create({
            userId: user.id,
            type: 'reminder',
            title: `课程即将到期：${course.title}`,
            content: `您有一门课程即将到期，剩余可学习时间还有${daysBeforeExpiry}天。当前完成进度：${user.progress || 0}%，请及时完成学习。`,
            read: false,
            sender: '系统',
            avatar: 'https://picsum.photos/100/100?random=system'
          });
        }
      }
    } catch (error) {
      console.error('Error sending course expiry reminders:', error);
    }
  }

  /**
   * 发送考试到期提醒
   */
  async sendExamDeadlineReminders(): Promise<void> {
    try {
      console.log('Sending exam deadline reminders...');
      
      // 获取所有未过期且状态为published的考试
      const today = new Date();
      const exams = await Exam.findAll({
        where: {
          status: 'pending',
          isDeleted: false,
          deadline: {
            [Op.gt]: today
          }
        }
      });
      
      console.log(`Found ${exams.length} active exams`);
      
      for (const exam of exams) {
        // 获取未参加考试的用户
        const users = await this.getUsersForExamReminder(exam.id);
        
        console.log(`Exam ${exam.title} has ${users.length} users who haven't taken it yet`);
        
        // 计算剩余天数
        const daysRemaining = Math.ceil((exam.deadline.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        
        // 发送通知给每个未参加考试的用户
        for (const user of users) {
          await Notification.create({
            userId: user.id,
            type: 'reminder',
            title: `考试即将截止：${exam.title}`,
            content: `您有一场考试即将截止，剩余时间还有${daysRemaining}天。考试截止时间：${exam.deadline.toLocaleString()}，请及时参加。`,
            read: false,
            sender: '系统',
            avatar: 'https://picsum.photos/100/100?random=system'
          });
        }
      }
    } catch (error) {
      console.error('Error sending exam deadline reminders:', error);
    }
  }

  /**
   * 发送通知给所有用户
   * @param notificationData 通知数据
   */
  private async sendNotificationToAllUsers(notificationData: {
    type: NotificationType;
    title: string;
    content: string;
    sender: string;
    avatar: string;
  }): Promise<void> {
    // 获取所有用户
    const users = await User.findAll();
    
    // 创建通知记录
    const notifications = users.map(user => ({
      userId: user.id,
      ...notificationData,
      read: false
    }));
    
    // 批量创建通知
    if (notifications.length > 0) {
      const createdNotifications = await Notification.bulkCreate(notifications);
      console.log(`✅ 创建了 ${createdNotifications.length} 条通知`);
    } else {
      console.log('⚠️  没有需要创建的通知');
    }
  }

  /**
   * 发送通知给指定部门的用户
   * @param departments 部门列表
   * @param notificationData 通知数据
   */
  private async sendNotificationToDepartments(departments: string[], notificationData: {
    type: NotificationType;
    title: string;
    content: string;
    sender: string;
    avatar: string;
  }): Promise<void> {
    // 获取指定部门的用户
    const users = await User.findAll({
      where: {
        department: {
          [Op.in]: departments
        }
      }
    });
    
    // 创建通知记录
    const notifications = users.map(user => ({
      userId: user.id,
      ...notificationData,
      read: false
    }));
    
    // 批量创建通知
    if (notifications.length > 0) {
      const createdNotifications = await Notification.bulkCreate(notifications);
      console.log(`✅ 创建了 ${createdNotifications.length} 条通知`);
    } else {
      console.log('⚠️  没有需要创建的通知');
    }
  }

  /**
   * 获取未完成课程的用户
   * @param courseId 课程ID
   */
  private async getIncompleteCourseUsers(courseId: string): Promise<Array<{
    id: string;
    progress: number;
  }>> {
    // 获取所有有进度记录但未完成的用户
    const progresses = await CourseProgress.findAll({
      where: {
        courseId,
        status: {
          [Op.ne]: 'completed'
        }
      },
      attributes: ['userId', 'progress']
    });
    
    return progresses.map(p => ({
      id: p.userId,
      progress: p.progress
    }));
  }

  /**
   * 获取需要考试提醒的用户（已分配考试但未参加）
   * @param examId 考试ID
   */
  private async getUsersForExamReminder(examId: string): Promise<User[]> {
    // 获取考试信息
    const exam = await Exam.findByPk(examId);
    
    if (!exam) {
      return [];
    }
    
    // 获取关联的课程信息
    const course = await Course.findByPk(exam.courseId);
    
    if (!course) {
      return [];
    }
    
    // 获取课程的目标部门
    const targetDepartments = course.targetDepartments || [];
    
    // 获取指定部门的用户
    const users = await User.findAll({
      where: {
        department: {
          [Op.in]: targetDepartments
        }
      }
    });
    
    // 获取已参加考试的用户ID
    const examResults = await ExamResult.findAll({
      where: { examId },
      attributes: ['userId']
    });
    
    const participatedUserIds = new Set(examResults.map(result => result.userId));
    
    // 过滤出未参加考试的用户
    return users.filter(user => !participatedUserIds.has(user.id));
  }
}

export default new NotificationService();
