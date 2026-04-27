import { Request, Response } from 'express';
import { Op } from 'sequelize';
import Notification from '../models/Notification';
import { logDataModification } from '../utils/systemLog';

interface AuthRequest extends Request {
  user?: any;
}

// 消息类型映射
const NOTIFICATION_TYPE_MAP: Record<string, string> = {
  'course': '新课程/考试',
  'system': '公告',
  'reminder': '提醒',
  'chat': '私信消息'
};

export class NotificationController {
  /**
   * 获取用户的通知列表
   */
  async getNotifications(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const { type, page = 1, limit = 10, unreadOnly = false } = req.query;

      // 构建查询条件
      const whereClause: any = {
        userId: userId
      };

      // 按类型过滤 - 支持更细粒度的类型筛选
      if (type && typeof type === 'string' && type !== 'all') {
        if (type === 'announcement') {
          // 公告：类型为 system 且标题以"【系统公告】"开头
          whereClause.type = 'system';
          whereClause.title = { [Op.like]: '【系统公告】%' };
        } else {
          whereClause.type = type;
        }
      }

      // 只显示未读通知
      if (unreadOnly === 'true') {
        whereClause.read = false;
      }

      // 分页参数
      const pageNum = parseInt(page as string) || 1;
      const limitNum = parseInt(limit as string) || 10;
      const offset = (pageNum - 1) * limitNum;

      // 获取通知列表和总数
      const [notifications, total] = await Promise.all([
        Notification.findAll({
          where: whereClause,
          order: [['createdAt', 'DESC']],
          limit: limitNum,
          offset: offset
        }),
        Notification.count({ where: whereClause })
      ]);

      // 格式化通知数据
      const formattedNotifications = notifications.map(notification => {
        const notificationData = notification.toJSON();
        const createdAt = new Date(notificationData.createdAt);
        const beijingTimeStr = createdAt.toLocaleString('zh-CN', {
          timeZone: 'Asia/Shanghai',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        });
        const timestamp = beijingTimeStr.replace(/\//g, '-');

        // 对于公告类型的通知，返回 announcement 类型给前端
        let displayType = notificationData.type;
        if (notificationData.type === 'system' && notificationData.title?.startsWith('【系统公告】')) {
          displayType = 'announcement';
        }

        return {
          ...notificationData,
          type: displayType,
          timestamp,
          typeLabel: NOTIFICATION_TYPE_MAP[displayType] || '其他通知'
        };
      });

      return res.status(200).json({
        notifications: formattedNotifications,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.ceil(total / limitNum)
        }
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get notifications', error: error.message });
    }
  }

  /**
   * 获取消息分类统计
   */
  async getNotificationStats(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      // 获取各类消息总数量和未读数量
      // course: 新课程/考试通知（包含新课程发布和新考试发布）
      // announcement: 公告（管理员发布的系统公告，标题以"【系统公告】"开头）
      // reminder: 提醒（考试和课程到期提醒）
      const [
        courseCount, courseUnread,
        announcementCount, announcementUnread,
        reminderCount, reminderUnread,
        totalUnread
      ] = await Promise.all([
        // 新课程/考试：类型为 course 的通知
        Notification.count({ where: { userId, type: 'course' } }),
        Notification.count({ where: { userId, type: 'course', read: false } }),
        // 公告：类型为 system 且标题以"【系统公告】"开头的通知
        Notification.count({ where: { userId, type: 'system', title: { [Op.like]: '【系统公告】%' } } }),
        Notification.count({ where: { userId, type: 'system', title: { [Op.like]: '【系统公告】%' }, read: false } }),
        // 提醒：类型为 reminder 的通知（考试和课程到期提醒）
        Notification.count({ where: { userId, type: 'reminder' } }),
        Notification.count({ where: { userId, type: 'reminder', read: false } }),
        // 总未读数
        Notification.count({ where: { userId, read: false } })
      ]);

      return res.status(200).json({
        stats: {
          course: { count: courseCount, unread: courseUnread, label: '新课程/考试' },
          announcement: { count: announcementCount, unread: announcementUnread, label: '公告' },
          reminder: { count: reminderCount, unread: reminderUnread, label: '提醒' },
          total: courseCount + announcementCount + reminderCount,
          unread: totalUnread
        }
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get notification stats', error: error.message });
    }
  }

  /**
   * 切换通知的已读/未读状态
   */
  async toggleReadStatus(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      const notificationId = req.params.id;
      
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      // 查找通知
      const notification = await Notification.findOne({
        where: {
          id: notificationId,
          userId: userId
        }
      });

      if (!notification) {
        return res.status(404).json({ message: 'Notification not found' });
      }

      // 切换已读状态
      const newReadStatus = !notification.read;
      await notification.update({ read: newReadStatus });

      return res.status(200).json({
        message: `Notification marked as ${newReadStatus ? 'read' : 'unread'}`,
        notification
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to toggle notification read status', error: error.message });
    }
  }

  /**
   * 标记所有通知为已读
   */
  async markAllAsRead(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      const { type } = req.query;

      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const whereClause: any = {
        userId: userId,
        read: false
      };

      // 支持按类型标记已读
      if (type && typeof type === 'string' && type !== 'all') {
        if (type === 'announcement') {
          // 公告：类型为 system 且标题以"【系统公告】"开头
          whereClause.type = 'system';
          whereClause.title = { [Op.like]: '【系统公告】%' };
        } else {
          whereClause.type = type;
        }
      }

      // 标记通知为已读
      const [updated] = await Notification.update(
        { read: true },
        { where: whereClause }
      );

      return res.status(200).json({
        message: `Marked ${updated} notifications as read`,
        markedCount: updated
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to mark all notifications as read', error: error.message });
    }
  }

  /**
   * 获取是否有未读通知及未读数量
   */
  async getUnreadCount(req: AuthRequest, res: Response) {
    try {
      console.log('=== getUnreadCount called ===');
      console.log('req.user:', req.user);
      
      const userId = req.user?.id;
      
      if (!userId) {
        console.log('getUnreadCount: No userId found in req.user');
        return res.status(401).json({ message: 'Unauthorized' });
      }

      console.log('getUnreadCount: userId:', userId);
      
      // 获取未读通知数量（按类型分组）
      const [unreadCount, typeCounts] = await Promise.all([
        Notification.count({
          where: {
            userId: userId,
            read: false
          }
        }),
        Notification.findAll({
          where: {
            userId: userId,
            read: false
          },
          attributes: ['type', [Notification.sequelize!.fn('COUNT', Notification.sequelize!.col('type')), 'count']],
          group: ['type'],
          raw: true
        })
      ]);

      // 转换类型统计为对象
      const typeStats: Record<string, number> = {};
      typeCounts.forEach((item: any) => {
        typeStats[item.type] = parseInt(item.count, 10);
      });

      console.log('getUnreadCount: unreadCount:', unreadCount);
      console.log('getUnreadCount: typeStats:', typeStats);
      
      return res.status(200).json({ 
        hasUnread: unreadCount > 0,
        count: unreadCount,
        typeStats
      });
    } catch (error: any) {
      console.error('=== getUnreadCount error ===');
      console.error('Error message:', error.message);
      console.error('Error stack:', error.stack);
      console.error('Error details:', JSON.stringify(error, null, 2));
      res.status(500).json({ message: 'Failed to check unread notifications', error: error.message });
    }
  }

  /**
   * 删除单个通知
   */
  async deleteNotification(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      const notificationId = req.params.id;
      
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      // 查询通知（用于日志记录）
      const notification = await Notification.findOne({
        where: {
          id: notificationId,
          userId: userId
        }
      });

      if (!notification) {
        return res.status(404).json({ message: 'Notification not found' });
      }

      const oldValue = notification.toJSON();

      // 删除通知
      await notification.destroy();

      await logDataModification(
        req,
        'DELETE',
        'NOTIFICATION',
        notificationId,
        oldValue.title || 'Notification',
        {
          oldValue,
        }
      );

      return res.status(200).json({ message: 'Notification deleted successfully' });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to delete notification', error: error.message });
    }
  }

  /**
   * 清空所有通知
   */
  async clearAllNotifications(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      const { type } = req.query;

      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const whereClause: any = { userId };

      // 支持按类型清空
      if (type && typeof type === 'string' && type !== 'all') {
        if (type === 'announcement') {
          // 公告：类型为 system 且标题以"【系统公告】"开头
          whereClause.type = 'system';
          whereClause.title = { [Op.like]: '【系统公告】%' };
        } else {
          whereClause.type = type;
        }
      }

      // 清空通知
      const deleted = await Notification.destroy({ where: whereClause });

      await logDataModification(
        req,
        'DELETE',
        'NOTIFICATION',
        userId,
        `清空${deleted}条通知`,
        {
          newValue: {
            userId,
            deletedCount: deleted,
            type: type || 'all'
          },
        }
      );

      return res.status(200).json({ 
        message: `Cleared ${deleted} notifications`,
        deletedCount: deleted
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to clear notifications', error: error.message });
    }
  }

  /**
   * 获取所有通知（管理员接口）
   */
  async getAllNotifications(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      const userRole = req.user?.role;
      
      // 检查权限
      if (!userId || !['admin', 'training_admin', 'enterprise_admin'].includes(userRole)) {
        return res.status(403).json({ message: 'Forbidden: Admin access required' });
      }

      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const offset = (page - 1) * limit;
      const type = req.query.type as string;

      // 构建查询条件 - 只查询系统自动触发的消息（非公告）
      const whereClause: any = {
        sender: '系统' // 只查询系统发送的消息
      };

      // 排除系统公告（标题以【系统公告】开头的）
      whereClause.title = {
        [Op.notLike]: '【系统公告】%'
      };

      // 按类型筛选
      if (type && ['course', 'system', 'reminder'].includes(type)) {
        whereClause.type = type;
      }

      const { count, rows: notifications } = await Notification.findAndCountAll({
        where: whereClause,
        order: [['createdAt', 'DESC']],
        limit,
        offset
      });

      // 格式化通知数据
      const formattedNotifications = notifications.map(notification => {
        const notifData = notification.toJSON();
        return {
          id: notifData.id,
          userId: notifData.userId,
          type: notifData.type,
          typeLabel: this.getTypeLabel(notifData.type),
          title: notifData.title,
          content: notifData.content,
          sender: notifData.sender,
          read: notifData.read,
          createdAt: notifData.createdAt,
          // 解析来源信息
          sourceInfo: this.parseSourceInfo(notifData.title, notifData.content)
        };
      });

      return res.status(200).json({
        notifications: formattedNotifications,
        pagination: {
          total: count,
          page,
          limit,
          totalPages: Math.ceil(count / limit)
        }
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get all notifications', error: error.message });
    }
  }

  /**
   * 撤回单条通知（管理员接口）
   */
  async revokeNotification(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      const userRole = req.user?.role;
      const notificationId = req.params.id;
      
      // 检查权限
      if (!userId || !['admin', 'training_admin', 'enterprise_admin'].includes(userRole)) {
        return res.status(403).json({ message: 'Forbidden: Admin access required' });
      }

      // 查找通知
      const notification = await Notification.findByPk(notificationId);
      
      if (!notification) {
        return res.status(404).json({ message: 'Notification not found' });
      }

      // 删除通知
      await notification.destroy();

      await logDataModification(
        req,
        'DELETE',
        'NOTIFICATION',
        notificationId,
        notification.title,
        {
          oldValue: notification.toJSON()
        }
      );

      return res.status(200).json({ 
        message: 'Notification revoked successfully'
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to revoke notification', error: error.message });
    }
  }

  /**
   * 批量撤回通知（管理员接口）
   */
  async batchRevokeNotifications(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      const userRole = req.user?.role;
      const { type } = req.body;
      
      // 检查权限
      if (!userId || !['admin', 'training_admin', 'enterprise_admin'].includes(userRole)) {
        return res.status(403).json({ message: 'Forbidden: Admin access required' });
      }

      // 构建查询条件 - 只删除系统自动触发的消息
      const whereClause: any = {
        sender: '系统'
      };

      // 排除系统公告
      whereClause.title = {
        [Op.notLike]: '【系统公告】%'
      };

      // 按类型筛选
      if (type && ['course', 'system', 'reminder'].includes(type)) {
        whereClause.type = type;
      }

      // 批量删除
      const deleted = await Notification.destroy({ where: whereClause });

      await logDataModification(
        req,
        'DELETE',
        'NOTIFICATION',
        'batch',
        `批量撤回${deleted}条通知`,
        {
          newValue: {
            deletedCount: deleted,
            type: type || 'all'
          }
        }
      );

      return res.status(200).json({ 
        message: `Batch revoked ${deleted} notifications`,
        deletedCount: deleted
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to batch revoke notifications', error: error.message });
    }
  }

  /**
   * 获取类型标签
   */
  private getTypeLabel(type: string): string {
    const labels: Record<string, string> = {
      'course': '新课程/考试',
      'system': '系统',
      'reminder': '提醒'
    };
    return labels[type] || '其他';
  }

  /**
   * 解析来源信息
   */
  private parseSourceInfo(title: string, content: string): any {
    const info: any = {};
    
    // 尝试从标题解析课程名称
    const courseMatch = title.match(/课程[：:]\s*(.+?)(?:\s|$)/) || 
                       content.match(/课程\s+(.+?)(?:\s的新|，|。)/);
    if (courseMatch) {
      info.courseName = courseMatch[1].trim();
    }
    
    // 尝试从标题解析考试名称
    const examMatch = title.match(/考试[：:]\s*(.+?)(?:\s|$)/) ||
                     content.match(/考试\s+(.+?)(?:\s已|，|。)/);
    if (examMatch) {
      info.examName = examMatch[1].trim();
    }
    
    return info;
  }
}

export default new NotificationController();
