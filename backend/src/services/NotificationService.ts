import Notification from '../models/Notification';
import User from '../models/User';
import Course from '../models/Course';
import Exam from '../models/Exam';
import CourseProgress from '../models/CourseProgress';
import ExamResult from '../models/ExamResult';
import { Op } from 'sequelize';
import NotificationDedupService from './NotificationDedupService';
import type { NotificationDedupType, SourceType } from './NotificationDedupService';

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

      // 检查课程状态，只推送已发布状态的课程通知
      if (course.status !== 'published') {
        console.log(`课程 ${course.title} 状态为 ${course.status}，不发送通知`);
        return;
      }

      // 获取课程的目标部门
      const targetDepartments = course.targetDepartments || [];
      if (targetDepartments.length === 0) {
        console.log(`课程 ${course.title} 没有设置目标部门，不发送通知`);
        return;
      }

      console.log(`发送新课程通知：${course.title} 给目标部门用户`);

      // 获取目标部门的所有用户
      const targetUsers = await User.findAll({
        where: {
          department: {
            [Op.in]: targetDepartments,
          },
        },
        attributes: ['id'],
      });

      const userIds = targetUsers.map((user) => user.id);

      if (userIds.length === 0) {
        console.log(`课程 ${course.title} 的目标部门没有用户`);
        return;
      }

      // 去重检查：过滤掉已经收到过此课程通知的用户
      const unsentUserIds = await NotificationDedupService.filterUnsentUsers(
        userIds,
        'new_course',
        courseId,
        'course'
      );

      if (unsentUserIds.length === 0) {
        console.log(`课程 ${course.title} 的所有目标用户都已收到通知`);
        return;
      }

      console.log(`课程 ${course.title} 将发送给 ${unsentUserIds.length} 个用户（已过滤 ${userIds.length - unsentUserIds.length} 个重复用户）`);

      // 发送通知给未发送过的用户
      const notifications = unsentUserIds.map((userId) => ({
        userId,
        type: 'course' as NotificationType,
        title: `新课程发布：${course.title}`,
        content: `${course.description || '新的培训课程已发布，请及时学习。'}`,
        sender: '系统',
        avatar: 'https://picsum.photos/100/100?random=system',
        read: false,
      }));

      if (notifications.length > 0) {
        await Notification.bulkCreate(notifications);
        console.log(`✅ 创建了 ${notifications.length} 条新课程通知`);

        // 记录去重信息
        await NotificationDedupService.batchRecordNotificationsSent(
          unsentUserIds,
          'new_course',
          courseId,
          'course'
        );
      }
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

      let notificationContent = '';
      let notificationTitle = `新考试发布：${exam.title}`;

      if (exam.courseId) {
        const course = await Course.findByPk(exam.courseId);
        if (course) {
          notificationContent = `课程 ${course.title} 的新考试已发布，考试时长 ${exam.durationMinutes} 分钟，请及时参加。`;
        } else {
          notificationContent = `新考试 ${exam.title} 已发布，考试时长 ${exam.durationMinutes} 分钟，请及时参加。`;
        }
      } else {
        notificationContent = `独立考试 ${exam.title} 已发布，考试时长 ${exam.durationMinutes} 分钟，请及时参加。`;
      }

      // 获取考试关联课程的目标部门
      let targetDepartments: string[] = [];
      if (exam.courseId) {
        const course = await Course.findByPk(exam.courseId);
        if (course) {
          targetDepartments = course.targetDepartments || [];
        }
      }

      if (targetDepartments.length === 0) {
        console.log(`考试 ${exam.title} 没有关联课程或课程没有设置目标部门，发送给所有用户`);
        // 如果没有目标部门，发送给所有用户
        const allUsers = await User.findAll({ attributes: ['id'] });
        const userIds = allUsers.map((user) => user.id);

        await this.sendNotificationsWithDedup(
          userIds,
          'new_exam',
          examId,
          'exam',
          {
            type: 'course',
            title: notificationTitle,
            content: notificationContent,
            sender: '系统',
            avatar: 'https://picsum.photos/100/100?random=system',
          }
        );
      } else {
        console.log(`发送新考试通知：${exam.title} 给目标部门用户`);

        // 获取目标部门的所有用户
        const targetUsers = await User.findAll({
          where: {
            department: {
              [Op.in]: targetDepartments,
            },
          },
          attributes: ['id'],
        });

        const userIds = targetUsers.map((user) => user.id);

        await this.sendNotificationsWithDedup(
          userIds,
          'new_exam',
          examId,
          'exam',
          {
            type: 'course',
            title: notificationTitle,
            content: notificationContent,
            sender: '系统',
            avatar: 'https://picsum.photos/100/100?random=system',
          }
        );
      }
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
            [Op.lt]: nextDay,
          },
        },
      });

      console.log(`Found ${courses.length} courses expiring in ${daysBeforeExpiry} days`);

      const dedupType: NotificationDedupType = daysBeforeExpiry === 3 ? 'course_expiry_3d' : 'course_expiry_1d';

      for (const course of courses) {
        // 获取未完成学习的用户
        const incompleteUsers = await this.getIncompleteCourseUsers(course.id);

        console.log(`Course ${course.title} has ${incompleteUsers.length} incomplete users`);

        if (incompleteUsers.length === 0) continue;

        const userIds = incompleteUsers.map((u) => u.id);

        // 去重检查
        const unsentUserIds = await NotificationDedupService.filterUnsentUsers(
          userIds,
          dedupType,
          course.id,
          'course'
        );

        if (unsentUserIds.length === 0) {
          console.log(`课程 ${course.title} 的到期提醒已发送给所有用户`);
          continue;
        }

        // 发送通知给每个未完成学习的用户
        const notifications = unsentUserIds.map((userId) => {
          const userProgress = incompleteUsers.find((u) => u.id === userId)?.progress || 0;
          return {
            userId,
            type: 'reminder' as NotificationType,
            title: `课程即将到期：${course.title}`,
            content: `您有一门课程即将到期，剩余可学习时间还有${daysBeforeExpiry}天。当前完成进度：${userProgress}%，请及时完成学习。`,
            read: false,
            sender: '系统',
            avatar: 'https://picsum.photos/100/100?random=system',
          };
        });

        if (notifications.length > 0) {
          await Notification.bulkCreate(notifications);
          console.log(`✅ 创建了 ${notifications.length} 条课程到期提醒`);

          // 记录去重信息，设置7天过期
          await NotificationDedupService.batchRecordNotificationsSent(
            unsentUserIds,
            dedupType,
            course.id,
            'course',
            7
          );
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

      // 获取所有未过期且状态为pending的考试
      const today = new Date();
      const exams = await Exam.findAll({
        where: {
          status: 'pending',
          isDeleted: false,
          deadline: {
            [Op.gt]: today,
          },
        },
      });

      console.log(`Found ${exams.length} active exams`);

      for (const exam of exams) {
        // 计算剩余天数
        const daysRemaining = Math.ceil((exam.deadline.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

        // 只提醒剩余7天内的考试
        if (daysRemaining > 7) {
          continue;
        }

        // 获取需要考试提醒的用户（基于目标部门）
        const users = await this.getUsersForExamReminder(exam.id);

        console.log(`Exam ${exam.title} has ${users.length} users who haven't taken it yet`);

        if (users.length === 0) continue;

        const userIds = users.map((u) => u.id);

        // 去重检查
        const unsentUserIds = await NotificationDedupService.filterUnsentUsers(
          userIds,
          'exam_deadline',
          exam.id,
          'exam'
        );

        if (unsentUserIds.length === 0) {
          console.log(`考试 ${exam.title} 的截止提醒已发送给所有用户`);
          continue;
        }

        // 发送通知给每个未参加考试的用户
        const notifications = unsentUserIds.map((userId) => ({
          userId,
          type: 'reminder' as NotificationType,
          title: `考试即将截止：${exam.title}`,
          content: `您有一场考试即将截止，剩余时间还有${daysRemaining}天。考试截止时间：${exam.deadline.toLocaleString()}，请及时参加。`,
          read: false,
          sender: '系统',
          avatar: 'https://picsum.photos/100/100?random=system',
        }));

        if (notifications.length > 0) {
          await Notification.bulkCreate(notifications);
          console.log(`✅ 创建了 ${notifications.length} 条考试截止提醒`);

          // 记录去重信息，设置7天过期
          await NotificationDedupService.batchRecordNotificationsSent(
            unsentUserIds,
            'exam_deadline',
            exam.id,
            'exam',
            7
          );
        }
      }
    } catch (error) {
      console.error('Error sending exam deadline reminders:', error);
    }
  }

  /**
   * 发送系统公告
   * @param title 公告标题
   * @param content 公告内容
   * @param targetDepartments 目标部门列表（空数组表示所有部门）
   * @param sender 发送者
   */
  async sendSystemAnnouncement(
    title: string,
    content: string,
    targetDepartments: string[] = [],
    sender: string = '系统管理员'
  ): Promise<number> {
    try {
      console.log(`发送系统公告：${title}`);

      let userIds: string[] = [];

      if (targetDepartments.length === 0) {
        // 发送给所有用户
        const allUsers = await User.findAll({ attributes: ['id'] });
        userIds = allUsers.map((user) => user.id);
      } else {
        // 发送给指定部门用户
        const targetUsers = await User.findAll({
          where: {
            department: {
              [Op.in]: targetDepartments,
            },
          },
          attributes: ['id'],
        });
        userIds = targetUsers.map((user) => user.id);
      }

      if (userIds.length === 0) {
        console.log('没有目标用户可接收公告');
        return 0;
      }

      // 生成公告唯一ID（使用时间戳）
      const announcementId = `announcement_${Date.now()}`;

      // 去重检查
      const unsentUserIds = await NotificationDedupService.filterUnsentUsers(
        userIds,
        'system_announcement',
        announcementId,
        'announcement'
      );

      if (unsentUserIds.length === 0) {
        console.log('所有用户都已收到此公告');
        return 0;
      }

      // 创建通知
      const notifications = unsentUserIds.map((userId) => ({
        userId,
        type: 'system' as NotificationType,
        title: `【系统公告】${title}`,
        content,
        read: false,
        sender,
        avatar: 'https://picsum.photos/100/100?random=admin',
      }));

      if (notifications.length > 0) {
        await Notification.bulkCreate(notifications);
        console.log(`✅ 创建了 ${notifications.length} 条系统公告`);

        // 记录去重信息
        await NotificationDedupService.batchRecordNotificationsSent(
          unsentUserIds,
          'system_announcement',
          announcementId,
          'announcement'
        );
      }

      return notifications.length;
    } catch (error) {
      console.error('Error sending system announcement:', error);
      return 0;
    }
  }

  /**
   * 带去重的批量发送通知
   * @param userIds 用户ID列表
   * @param dedupType 去重类型
   * @param sourceId 来源ID
   * @param sourceType 来源类型
   * @param notificationData 通知数据
   */
  private async sendNotificationsWithDedup(
    userIds: string[],
    dedupType: NotificationDedupType,
    sourceId: string,
    sourceType: SourceType,
    notificationData: {
      type: NotificationType;
      title: string;
      content: string;
      sender: string;
      avatar: string;
    }
  ): Promise<void> {
    try {
      if (userIds.length === 0) {
        console.log('⚠️ 没有目标用户');
        return;
      }

      // 去重检查
      const unsentUserIds = await NotificationDedupService.filterUnsentUsers(
        userIds,
        dedupType,
        sourceId,
        sourceType
      );

      if (unsentUserIds.length === 0) {
        console.log('所有用户都已收到通知');
        return;
      }

      console.log(`将发送给 ${unsentUserIds.length} 个用户（已过滤 ${userIds.length - unsentUserIds.length} 个重复用户）`);

      // 创建通知
      const notifications = unsentUserIds.map((userId) => ({
        userId,
        ...notificationData,
        read: false,
      }));

      if (notifications.length > 0) {
        await Notification.bulkCreate(notifications);
        console.log(`✅ 创建了 ${notifications.length} 条通知`);

        // 记录去重信息
        const expiryDays = NotificationDedupService.getDefaultExpiryDays(dedupType);
        await NotificationDedupService.batchRecordNotificationsSent(
          unsentUserIds,
          dedupType,
          sourceId,
          sourceType,
          expiryDays
        );
      }
    } catch (error) {
      console.error('Error sending notifications with dedup:', error);
    }
  }

  /**
   * 获取未完成课程的用户
   * @param courseId 课程ID
   */
  private async getIncompleteCourseUsers(courseId: string): Promise<Array<{ id: string; progress: number }>> {
    // 获取所有有进度记录但未完成的用户
    const progresses = await CourseProgress.findAll({
      where: {
        courseId,
        status: {
          [Op.ne]: 'completed',
        },
      },
      attributes: ['userId', 'progress'],
    });

    return progresses.map((p) => ({
      id: p.userId,
      progress: p.progress,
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
    const course = exam.courseId ? await Course.findByPk(exam.courseId) : null;

    if (!course) {
      return [];
    }

    // 获取课程的目标部门
    const targetDepartments = course.targetDepartments || [];

    if (targetDepartments.length === 0) {
      return [];
    }

    // 获取指定部门的用户
    const users = await User.findAll({
      where: {
        department: {
          [Op.in]: targetDepartments,
        },
      },
    });

    // 获取已参加考试的用户ID
    const examResults = await ExamResult.findAll({
      where: { examId },
      attributes: ['userId'],
    });

    const participatedUserIds = new Set(examResults.map((result) => result.userId));

    // 过滤出未参加考试的用户
    return users.filter((user) => !participatedUserIds.has(user.id));
  }

  /**
   * 清理过期通知
   * @param days 清理多少天前的已读通知
   */
  async cleanupOldNotifications(days: number = 30): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - days);

      const result = await Notification.destroy({
        where: {
          read: true,
          createdAt: {
            [Op.lt]: cutoffDate,
          },
        },
      });

      console.log(`Cleaned up ${result} old read notifications`);
      return result;
    } catch (error) {
      console.error('Error cleaning up old notifications:', error);
      return 0;
    }
  }

  /**
   * 强制清理所有过期通知（包括未读）
   * @param days 清理多少天前的所有通知
   */
  async cleanupAllOldNotifications(days: number = 60): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - days);

      const result = await Notification.destroy({
        where: {
          createdAt: {
            [Op.lt]: cutoffDate,
          },
        },
      });

      console.log(`Cleaned up ${result} old notifications (including unread)`);
      return result;
    } catch (error) {
      console.error('Error cleaning up all old notifications:', error);
      return 0;
    }
  }
}

export default new NotificationService();
