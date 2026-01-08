import { DataTypes, Model } from 'sequelize';
import sequelize from './index';
import Department from './Department';

class User extends Model {
  public id!: string;
  public name!: string;
  public email!: string;
  public password!: string;
  public avatar!: string;
  public loginId!: string;
  // department_id字段暂时注释，兼容没有该列的数据库结构
  // public department_id!: string | null;
  public department!: string;
  public role!: 'ENTERPRISE_ADMIN' | 'ADMIN' | 'EMPLOYEE';
  public status!: 'active' | 'suspended';
  public lastActive!: Date;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
  
  // Associations暂时注释，兼容没有department_id列的数据库结构
  // public readonly departmentInfo?: Department;
}

User.init(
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
    email: {
      type: DataTypes.STRING(100),
      allowNull: false,
      unique: true,
      validate: {
        isEmail: true,
      },
    },
    password: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    avatar: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: 'https://via.placeholder.com/150',
    },
    loginId: {
      type: DataTypes.STRING(100),
      allowNull: false,
      unique: true,
      field: 'login_id'
    },
    // department_id字段暂时注释，兼容没有该列的数据库结构
    /* department_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: Department,
        key: 'id',
      },
      onDelete: 'SET NULL',
    }, */
    department: {
      type: DataTypes.STRING(100),
      allowNull: false,
      defaultValue: '管理部',
    },
    role: {
      type: DataTypes.ENUM('ENTERPRISE_ADMIN', 'ADMIN', 'EMPLOYEE'),
      allowNull: false,
      defaultValue: 'EMPLOYEE',
    },
    status: {
      type: DataTypes.ENUM('active', 'suspended'),
      allowNull: false,
      defaultValue: 'active',
    },
    lastActive: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'last_active',
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'created_at',
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'updated_at',
    },
  },
  {
    sequelize,
    tableName: 'users',
    timestamps: true,
    underscored: true,
  }
);

// Define association with Department - temporarily commented out for compatibility
/* User.belongsTo(Department, {
  as: 'departmentInfo',
  foreignKey: 'department_id',
  onDelete: 'SET NULL',
}); */

export default User;