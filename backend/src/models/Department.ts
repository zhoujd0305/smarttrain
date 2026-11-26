import { DataTypes, Model } from 'sequelize';
import sequelize from './index';

class Department extends Model {
  public id!: string;
  public name!: string;
  public description!: string | null;
  public oaId!: string | null;
  public isHidden!: boolean;
  public parent_id!: string | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

Department.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    oaId: {
      type: DataTypes.STRING(100),
      allowNull: true,
      unique: true,
      field: 'oa_id',
    },
    isHidden: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: 'is_hidden',
      comment: '是否在部门选择列表中隐藏（不删除数据）',
    },
    parent_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: Department,
        key: 'id',
      },
      onDelete: 'CASCADE',
    },
  },
  {
    sequelize,
    tableName: 'departments',
    timestamps: true,
    underscored: true,
  }
);

// Define self-referential association for parent/child departments
Department.hasMany(Department, {
  as: 'children',
  foreignKey: 'parent_id',
  onDelete: 'CASCADE',
});

Department.belongsTo(Department, {
  as: 'parent',
  foreignKey: 'parent_id',
  onDelete: 'CASCADE',
});

export default Department;
