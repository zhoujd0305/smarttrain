import { DataTypes, Model } from 'sequelize';
import sequelize from './index';

class Department extends Model {
  public id!: string;
  public name!: string;
  public parent_id!: string | null;
  public sort!: number;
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
    parent_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: Department,
        key: 'id',
      },
      onDelete: 'CASCADE',
    },
    sort: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
  },
  {
    sequelize,
    tableName: 'departments',
    timestamps: true,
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
