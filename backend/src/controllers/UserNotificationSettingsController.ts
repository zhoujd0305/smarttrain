import { Request, Response } from 'express';
import UserNotificationSettings, { VALID_RETENTION_DAYS } from '../models/UserNotificationSettings';
import NotificationService from '../services/NotificationService';
import { AuthRequest } from '../middleware/auth';

// 更新设置请求体
interface UpdateSettingsRequest {
  retentionDays?: number;
  enableEmailNotification?: boolean;
  enablePushNotification?: boolean;
  notifyNewCourse?: boolean;
  notifyNewExam?: boolean;
  notifyReminder?: boolean;
  notifySystemAnnouncement?: boolean;
}

class UserNotificationSettingsController {
  /**
   * 获取用户消息设置
   */
  async getSettings(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;

      if (!userId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }

      // 查找或创建设置
      let settings = await UserNotificationSettings.findOne({
        where: { userId },
      });

      if (!settings) {
        // 创建默认设置
        settings = await UserNotificationSettings.create({
          userId,
          ...UserNotificationSettings.getDefaults(),
        });
      }

      res.status(200).json({
        settings: {
          retentionDays: settings.retentionDays,
          enableEmailNotification: settings.enableEmailNotification,
          enablePushNotification: settings.enablePushNotification,
          notifyNewCourse: settings.notifyNewCourse,
          notifyNewExam: settings.notifyNewExam,
          notifyReminder: settings.notifyReminder,
          notifySystemAnnouncement: settings.notifySystemAnnouncement,
          validRetentionDays: VALID_RETENTION_DAYS,
        },
      });
    } catch (error: any) {
      console.error('Error getting notification settings:', error);
      res.status(500).json({ message: '获取消息设置失败', error: error.message });
    }
  }

  /**
   * 更新用户消息设置
   */
  async updateSettings(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;

      if (!userId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }

      const {
        retentionDays,
        enableEmailNotification,
        enablePushNotification,
        notifyNewCourse,
        notifyNewExam,
        notifyReminder,
        notifySystemAnnouncement,
      } = req.body as UpdateSettingsRequest;

      // 验证保留天数
      if (retentionDays !== undefined && !UserNotificationSettings.isValidRetentionDays(retentionDays)) {
        res.status(400).json({
          message: '无效的保留天数',
          validOptions: VALID_RETENTION_DAYS,
        });
        return;
      }

      // 查找或创建设置
      let settings = await UserNotificationSettings.findOne({
        where: { userId },
      });

      if (!settings) {
        // 创建新设置
        settings = await UserNotificationSettings.create({
          userId,
          retentionDays: retentionDays ?? 30,
          enableEmailNotification: enableEmailNotification ?? true,
          enablePushNotification: enablePushNotification ?? true,
          notifyNewCourse: notifyNewCourse ?? true,
          notifyNewExam: notifyNewExam ?? true,
          notifyReminder: notifyReminder ?? true,
          notifySystemAnnouncement: notifySystemAnnouncement ?? true,
        });
      } else {
        // 更新现有设置
        const updateData: Partial<UserNotificationSettings> = {};

        if (retentionDays !== undefined) updateData.retentionDays = retentionDays;
        if (enableEmailNotification !== undefined) updateData.enableEmailNotification = enableEmailNotification;
        if (enablePushNotification !== undefined) updateData.enablePushNotification = enablePushNotification;
        if (notifyNewCourse !== undefined) updateData.notifyNewCourse = notifyNewCourse;
        if (notifyNewExam !== undefined) updateData.notifyNewExam = notifyNewExam;
        if (notifyReminder !== undefined) updateData.notifyReminder = notifyReminder;
        if (notifySystemAnnouncement !== undefined) updateData.notifySystemAnnouncement = notifySystemAnnouncement;

        await settings.update(updateData);
      }

      res.status(200).json({
        message: '消息设置更新成功',
        settings: {
          retentionDays: settings.retentionDays,
          enableEmailNotification: settings.enableEmailNotification,
          enablePushNotification: settings.enablePushNotification,
          notifyNewCourse: settings.notifyNewCourse,
          notifyNewExam: settings.notifyNewExam,
          notifyReminder: settings.notifyReminder,
          notifySystemAnnouncement: settings.notifySystemAnnouncement,
          validRetentionDays: VALID_RETENTION_DAYS,
        },
      });
    } catch (error: any) {
      console.error('Error updating notification settings:', error);
      res.status(500).json({ message: '更新消息设置失败', error: error.message });
    }
  }

  /**
   * 重置用户消息设置为默认值
   */
  async resetSettings(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;

      if (!userId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }

      const defaults = UserNotificationSettings.getDefaults();

      // 查找或创建设置
      let settings = await UserNotificationSettings.findOne({
        where: { userId },
      });

      if (!settings) {
        settings = await UserNotificationSettings.create({
          userId,
          ...defaults,
        });
      } else {
        await settings.update(defaults);
      }

      res.status(200).json({
        message: '消息设置已重置为默认值',
        settings: {
          retentionDays: settings.retentionDays,
          enableEmailNotification: settings.enableEmailNotification,
          enablePushNotification: settings.enablePushNotification,
          notifyNewCourse: settings.notifyNewCourse,
          notifyNewExam: settings.notifyNewExam,
          notifyReminder: settings.notifyReminder,
          notifySystemAnnouncement: settings.notifySystemAnnouncement,
          validRetentionDays: VALID_RETENTION_DAYS,
        },
      });
    } catch (error: any) {
      console.error('Error resetting notification settings:', error);
      res.status(500).json({ message: '重置消息设置失败', error: error.message });
    }
  }

  /**
   * 根据用户设置清理过期消息
   */
  async cleanupNotificationsBySettings(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;

      if (!userId) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }

      // 获取用户设置
      let settings = await UserNotificationSettings.findOne({
        where: { userId },
      });

      const retentionDays = settings?.retentionDays || 30;

      // 清理超过保留天数的已读消息
      const deletedCount = await NotificationService.cleanupOldNotifications(retentionDays);

      res.status(200).json({
        message: `已清理 ${deletedCount} 条过期消息`,
        retentionDays,
        deletedCount,
      });
    } catch (error: any) {
      console.error('Error cleaning up notifications:', error);
      res.status(500).json({ message: '清理消息失败', error: error.message });
    }
  }

  /**
   * 获取有效的保留天数选项
   */
  async getValidRetentionDays(req: Request, res: Response): Promise<void> {
    res.status(200).json({
      validRetentionDays: VALID_RETENTION_DAYS,
      defaultRetentionDays: 30,
    });
  }
}

export default new UserNotificationSettingsController();
