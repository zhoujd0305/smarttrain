import { DataTypes, Model } from 'sequelize';
import sequelize from './index';

class Announcement extends Model {
  public id!: string;
  public title!: string;
  public content!: string;
  public senderId!: string | null;
  public senderName!: string;
  public targetDepartments!: string[];
  public isAllUsers!: boolean;
  public recipientCount!: number;
  public readonly createdAt!: Date;
}

Announcement.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    content: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    senderId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'sender_id',
      references: {
        model: 'users',
        key: 'id',
      },
    },
    senderName: {
      type: DataTypes.STRING(100),
      allowNull: false,
      field: 'sender_name',
    },
    targetDepartments: {
      type: DataTypes.ARRAY(DataTypes.STRING),
      allowNull: true,
      field: 'target_departments',
    },
    isAllUsers: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: 'is_all_users',
    },
    recipientCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'recipient_count',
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
    tableName: 'announcements',
    timestamps: false,
    underscored: true,
    indexes: [
      {
        fields: ['sender_id'],
        name: 'idx_announcements_sender_id',
      },
      {
        fields: ['created_at'],
        name: 'idx_announcements_created_at',
      },
    ],
  }
);

export default Announcement;
