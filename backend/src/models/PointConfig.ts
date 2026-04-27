import { DataTypes, Model } from 'sequelize';
import sequelize from './index';

class PointConfig extends Model {
  public id!: number;
  public configType!: string;
  public configName!: string;
  public configValue!: number;
  public description!: string;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

PointConfig.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    configType: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
      field: 'config_type',
      comment: '配置类型：COURSE_COMPLETE-课程完成, EXAM_PASS-考试通过, COMMENT_APPROVE-评论审核通过',
    },
    configName: {
      type: DataTypes.STRING(100),
      allowNull: false,
      field: 'config_name',
      comment: '配置名称',
    },
    configValue: {
      type: DataTypes.FLOAT,
      allowNull: false,
      defaultValue: 0,
      field: 'config_value',
      comment: '配置值（积分数量或百分比）',
    },
    description: {
      type: DataTypes.STRING(255),
      allowNull: true,
      comment: '配置描述',
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: 'created_at',
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: 'updated_at',
    },
  },
  {
    sequelize,
    tableName: 'point_configs',
    timestamps: true,
    underscored: true,
  }
);

export default PointConfig;
