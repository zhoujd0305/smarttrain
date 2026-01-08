import { Request, Response } from 'express';
import { Op } from 'sequelize';
import Notification from '../models/Notification';

interface AuthRequest extends Request {
  user?: any;
}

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
        userId
      };

      // 按类型过滤
      if (type && typeof type === 'string') {
        if (type === 'system') {
          // 系统通知包含：system、course、reminder类型的通知
          whereClause.type = { [Op.in]: ['system', 'course', 'reminder'] };
        } else if (type === 'chat') {
          // 私信只包含chat类型的通知
          whereClause.type = 'chat';
        } else {
          // 其他类型直接匹配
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

      // 格式化通知数据，添加统一格式的timestamp字段（北京时间UTC+8）
      const formattedNotifications = notifications.map(notification => {
        const notificationData = notification.toJSON();
        // 将createdAt转换为统一格式的timestamp字段：YYYY-MM-DD HH:MM（北京时间）
        const createdAt = new Date(notificationData.createdAt);
        // 转换为北京时间（UTC+8）
        const beijingTime = new Date(createdAt.getTime() + 8 * 60 * 60 * 1000);
        const year = beijingTime.getFullYear();
        const month = String(beijingTime.getMonth() + 1).padStart(2, '0');
        const day = String(beijingTime.getDate()).padStart(2, '0');
        const hours = String(beijingTime.getHours()).padStart(2, '0');
        const minutes = String(beijingTime.getMinutes()).padStart(2, '0');
        
        return {
          ...notificationData,
          timestamp: `${year}-${month}-${day} ${hours}:${minutes}`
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
          userId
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
      
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      // 标记所有通知为已读
      const [updated] = await Notification.update(
        { read: true },
        {
          where: {
            userId,
            read: false
          }
        }
      );

      return res.status(200).json({ message: `Marked ${updated} notifications as read` });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to mark all notifications as read', error: error.message });
    }
  }

  /**
   * 获取未读通知数量
   */
  async getUnreadCount(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      // 获取未读通知数量
      const count = await Notification.count({
        where: {
          userId,
          read: false
        }
      });

      return res.status(200).json({ count });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get unread notification count', error: error.message });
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

      // 删除通知
      const deleted = await Notification.destroy({
        where: {
          id: notificationId,
          userId
        }
      });

      if (deleted) {
        return res.status(200).json({ message: 'Notification deleted successfully' });
      } else {
        return res.status(404).json({ message: 'Notification not found' });
      }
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
      
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      // 清空所有通知
      const deleted = await Notification.destroy({
        where: {
          userId
        }
      });

      return res.status(200).json({ message: `Cleared ${deleted} notifications` });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to clear notifications', error: error.message });
    }
  }
}

export default new NotificationController();
