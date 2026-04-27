import { DataTypes, Model } from 'sequelize';
import sequelize from './index';

class PointOrder extends Model {
  public id!: string;
  public userId!: string;
  public goodId!: number;
  public costSnapshot!: number;
  public status!: 'PENDING' | 'COMPLETED';
  public isDeleted!: boolean;
  public deletedAt!: Date | null;
  public readonly createdAt!: Date;

  // Associations
  public user?: any;
  public good?: any;

  static associate(models: any) {
    PointOrder.belongsTo(models.User, { foreignKey: 'userId', as: 'user' });
    PointOrder.belongsTo(models.PointGood, { foreignKey: 'goodId', as: 'good' });
  }
}

PointOrder.init(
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
    goodId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'good_id',
    },
    costSnapshot: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'cost_snapshot',
      validate: {
        min: 1,
      },
    },
    status: {
      type: DataTypes.ENUM('PENDING', 'COMPLETED'),
      allowNull: false,
      defaultValue: 'PENDING',
    },
    isDeleted: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: 'is_deleted',
    },
    deletedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'deleted_at',
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'created_at',
    },
  },
  {
    sequelize,
    tableName: 'point_orders',
    timestamps: true,
    underscored: true,
  }
);

export default PointOrder;