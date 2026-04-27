import { DataTypes, Model } from 'sequelize';
import sequelize from './index';

// 有效的保留天数选项
export const VALID_RETENTION_DAYS = [7, 15, 30, 45, 60, 90];

class UserNotificationSettings extends Model {
  public id!: string;
  public userId!: string;
  public retentionDays!: number;
  public enableEmailNotification!: boolean;
  public enablePushNotification!: boolean;
  public notifyNewCourse!: boolean;
  public notifyNewExam!: boolean;
  public notifyReminder!: boolean;
  public notifySystemAnnouncement!: boolean;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;

  /**
   * 验证保留天数是否有效
   */
  static isValidRetentionDays(days: number): boolean {
    return VALID_RETENTION_DAYS.includes(days);
  }

  /**
   * 获取默认设置
   */
  static getDefaults() {
    return {
      retentionDays: 30,
      enableEmailNotification: true,
      enablePushNotification: true,
      notifyNewCourse: true,
      notifyNewExam: true,
      notifyReminder: true,
      notifySystemAnnouncement: true,
    };
  }
}

UserNotificationSettings.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'user_id',
      unique: true,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    retentionDays: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 30,
      field: 'retention_days',
      validate: {
        isIn: {
          args: [VALID_RETENTION_DAYS],
          msg: `保留天数必须是以下之一: ${VALID_RETENTION_DAYS.join(', ')}`,
        },
      },
    },
    enableEmailNotification: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: 'enable_email_notification',
    },
    enablePushNotification: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: 'enable_push_notification',
    },
    notifyNewCourse: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: 'notify_new_course',
    },
    notifyNewExam: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: 'notify_new_exam',
    },
    notifyReminder: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: 'notify_reminder',
    },
    notifySystemAnnouncement: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: 'notify_system_announcement',
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'created_at',
      defaultValue: DataTypes.NOW,
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'updated_at',
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'user_notification_settings',
    timestamps: true,
    underscored: true,
    indexes: [
      {
        unique: true,
        fields: ['user_id'],
        name: 'idx_user_notification_settings_user_id',
      },
    ],
  }
);

export default UserNotificationSettings;
