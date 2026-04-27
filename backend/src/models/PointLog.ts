import { DataTypes, Model } from 'sequelize';
import sequelize from './index';

class PointLog extends Model {
  public id!: string;
  public userId!: string;
  public type!: 'EARN' | 'SPEND';
  public amount!: number;
  public balanceSnapshot!: number;
  public sourceType!: 'COURSE' | 'EXAM' | 'MALL' | 'COMMUNITY' | 'SYSTEM';
  public sourceId!: string | null;
  public description!: string;
  public readonly createdAt!: Date;

  // Associations
  public user?: any;

  static associate(models: any) {
    PointLog.belongsTo(models.User, { foreignKey: 'userId', as: 'user' });
  }
}

PointLog.init(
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
    },
    type: {
      type: DataTypes.ENUM('EARN', 'SPEND'),
      allowNull: false,
    },
    amount: {
      type: DataTypes.FLOAT,
      allowNull: false,
      validate: {
        min: 0,
      },
    },
    balanceSnapshot: {
      type: DataTypes.FLOAT,
      allowNull: false,
      field: 'balance_snapshot',
    },
    sourceType: {
      type: DataTypes.ENUM('COURSE', 'EXAM', 'MALL', 'COMMUNITY', 'SYSTEM'),
      allowNull: false,
      field: 'source_type',
    },
    sourceId: {
      type: DataTypes.STRING(36),
      allowNull: true,
      field: 'source_id',
    },
    description: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: 'created_at',
    },
  },
  {
    sequelize,
    tableName: 'point_logs',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: false,
    underscored: true,
  }
);

export default PointLog;