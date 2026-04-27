import { DataTypes, Model } from 'sequelize';
import sequelize from './index';

class Tag extends Model {
  public id!: string;
  public name!: string;
  public color!: string;
  public createdBy!: string;
  public usageCount!: number;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

Tag.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
      unique: true,
      comment: '标签名称',
    },
    color: {
      type: DataTypes.STRING(7),
      allowNull: false,
      defaultValue: '#3B82F6',
      comment: '标签颜色（十六进制）',
    },
    createdBy: {
      type: DataTypes.STRING(100),
      allowNull: false,
      field: 'created_by',
      comment: '创建者名称',
    },
    usageCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'usage_count',
      comment: '使用次数统计',
    },
  },
  {
    sequelize,
    tableName: 'tags',
    timestamps: true,
    underscored: true,
  }
);

export default Tag;
