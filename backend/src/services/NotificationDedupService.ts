import NotificationDedup from '../models/NotificationDedup';
import { Op } from 'sequelize';

// 通知类型定义
export type NotificationDedupType =
  | 'new_course'
  | 'new_exam'
  | 'course_expiry_3d'
  | 'course_expiry_1d'
  | 'exam_deadline'
  | 'system_announcement';

// 来源类型定义
export type SourceType = 'course' | 'exam' | 'announcement';

// 去重检查参数
interface DedupCheckParams {
  userId: string;
  notificationType: NotificationDedupType;
  sourceId: string;
  sourceType: SourceType;
}

// 去重记录创建参数
interface DedupCreateParams extends DedupCheckParams {
  expiryDays?: number;
}

class NotificationDedupService {
  /**
   * 检查是否已经发送过通知（去重检查）
   * @param params 去重检查参数
   * @returns 是否已发送（true表示已发送，false表示未发送）
   */
  async isNotificationSent(params: DedupCheckParams): Promise<boolean> {
    try {
      const { userId, notificationType, sourceId, sourceType } = params;

      const existingRecord = await NotificationDedup.findOne({
        where: {
          userId,
          notificationType,
          sourceId,
          sourceType,
          [Op.or]: [
            { expiryDate: null },
            { expiryDate: { [Op.gt]: new Date() } },
          ],
        },
      });

      return !!existingRecord;
    } catch (error) {
      console.error('Error checking notification dedup:', error);
      return false; // 出错时允许发送，避免阻塞
    }
  }

  /**
   * 批量检查多个用户的去重状态
   * @param userIds 用户ID列表
   * @param notificationType 通知类型
   * @param sourceId 来源ID
   * @param sourceType 来源类型
   * @returns 未发送通知的用户ID列表
   */
  async filterUnsentUsers(
    userIds: string[],
    notificationType: NotificationDedupType,
    sourceId: string,
    sourceType: SourceType
  ): Promise<string[]> {
    try {
      if (userIds.length === 0) return [];

      const existingRecords = await NotificationDedup.findAll({
        where: {
          userId: { [Op.in]: userIds },
          notificationType,
          sourceId,
          sourceType,
          [Op.or]: [
            { expiryDate: null },
            { expiryDate: { [Op.gt]: new Date() } },
          ],
        },
        attributes: ['userId'],
      });

      const sentUserIds = new Set(existingRecords.map((record) => record.userId));
      return userIds.filter((userId) => !sentUserIds.has(userId));
    } catch (error) {
      console.error('Error filtering unsent users:', error);
      return userIds; // 出错时返回全部用户，允许发送
    }
  }

  /**
   * 记录已发送的通知（创建去重记录）
   * @param params 去重记录创建参数
   */
  async recordNotificationSent(params: DedupCreateParams): Promise<void> {
    try {
      const { userId, notificationType, sourceId, sourceType, expiryDays } = params;

      let expiryDate: Date | null = null;
      if (expiryDays && expiryDays > 0) {
        expiryDate = new Date();
        expiryDate.setDate(expiryDate.getDate() + expiryDays);
      }

      await NotificationDedup.create({
        userId,
        notificationType,
        sourceId,
        sourceType,
        expiryDate,
      });
    } catch (error: any) {
      // 忽略唯一约束冲突错误（重复记录）
      if (error.name === 'SequelizeUniqueConstraintError') {
        console.log(`Dedup record already exists for user ${params.userId}, type ${params.notificationType}`);
        return;
      }
      console.error('Error recording notification sent:', error);
    }
  }

  /**
   * 批量记录已发送的通知
   * @param userIds 用户ID列表
   * @param notificationType 通知类型
   * @param sourceId 来源ID
   * @param sourceType 来源类型
   * @param expiryDays 过期天数
   */
  async batchRecordNotificationsSent(
    userIds: string[],
    notificationType: NotificationDedupType,
    sourceId: string,
    sourceType: SourceType,
    expiryDays?: number
  ): Promise<void> {
    try {
      if (userIds.length === 0) return;

      let expiryDate: Date | null = null;
      if (expiryDays && expiryDays > 0) {
        expiryDate = new Date();
        expiryDate.setDate(expiryDate.getDate() + expiryDays);
      }

      const records = userIds.map((userId) => ({
        userId,
        notificationType,
        sourceId,
        sourceType,
        expiryDate,
      }));

      // 使用 bulkCreate 的 ignoreDuplicates 选项
      await NotificationDedup.bulkCreate(records, {
        ignoreDuplicates: true,
      });
    } catch (error) {
      console.error('Error batch recording notifications sent:', error);
    }
  }

  /**
   * 清理过期的去重记录
   * @param days 清理多少天前的记录
   */
  async cleanupExpiredRecords(days: number = 30): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - days);

      const result = await NotificationDedup.destroy({
        where: {
          [Op.or]: [
            {
              expiryDate: {
                [Op.lt]: new Date(),
              },
            },
            {
              createdAt: {
                [Op.lt]: cutoffDate,
              },
            },
          ],
        },
      });

      console.log(`Cleaned up ${result} expired dedup records`);
      return result;
    } catch (error) {
      console.error('Error cleaning up expired dedup records:', error);
      return 0;
    }
  }

  /**
   * 获取通知类型的默认过期天数
   * @param notificationType 通知类型
   * @returns 过期天数
   */
  getDefaultExpiryDays(notificationType: NotificationDedupType): number | undefined {
    const expiryDaysMap: Record<NotificationDedupType, number | undefined> = {
      new_course: undefined, // 永久有效
      new_exam: undefined, // 永久有效
      course_expiry_3d: 7, // 7天后过期，允许再次提醒
      course_expiry_1d: 7, // 7天后过期
      exam_deadline: 7, // 7天后过期
      system_announcement: undefined, // 永久有效
    };

    return expiryDaysMap[notificationType];
  }
}

export default new NotificationDedupService();
