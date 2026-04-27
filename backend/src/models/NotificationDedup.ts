import { DataTypes, Model } from 'sequelize';
import sequelize from './index';

class NotificationDedup extends Model {
  public id!: string;
  public userId!: string;
  public notificationType!: string;
  public sourceId!: string;
  public sourceType!: string;
  public sentAt!: Date;
  public expiryDate!: Date | null;
  public readonly createdAt!: Date;
}

NotificationDedup.init(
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
      references: {
        model: 'users',
        key: 'id',
      },
    },
    notificationType: {
      type: DataTypes.STRING(50),
      allowNull: false,
      field: 'notification_type',
    },
    sourceId: {
      type: DataTypes.STRING(255),
      allowNull: false,
      field: 'source_id',
    },
    sourceType: {
      type: DataTypes.STRING(50),
      allowNull: false,
      field: 'source_type',
    },
    sentAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'sent_at',
      defaultValue: DataTypes.NOW,
    },
    expiryDate: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'expiry_date',
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'created_at',
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    tableName: 'notification_dedup',
    timestamps: false,
    underscored: true,
    indexes: [
      {
        unique: true,
        fields: ['user_id', 'notification_type', 'source_id', 'source_type'],
        name: 'idx_notification_dedup_unique',
      },
      {
        fields: ['user_id'],
        name: 'idx_notification_dedup_user_id',
      },
      {
        fields: ['notification_type'],
        name: 'idx_notification_dedup_type',
      },
      {
        fields: ['sent_at'],
        name: 'idx_notification_dedup_sent_at',
      },
      {
        fields: ['expiry_date'],
        name: 'idx_notification_dedup_expiry',
      },
    ],
  }
);

export default NotificationDedup;
