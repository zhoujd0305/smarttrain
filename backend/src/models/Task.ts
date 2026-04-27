import { Model, DataTypes } from 'sequelize';
import sequelize from './index';

class Task extends Model {
  public id!: number;
  public title!: string;
  public content!: string;
  public assigneeId!: string;
  public assigneeName!: string;
  public assigneeEmail!: string;
  public status!: string;
  public creatorId!: string;
  public creatorName!: string;
  public type!: string;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

Task.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    title: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    content: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    assigneeId: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    assigneeName: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    assigneeEmail: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    creatorId: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'admin',
    },
    creatorName: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: '管理员',
    },
    status: {
      type: DataTypes.ENUM('PENDING', 'COMPLETED', 'SUBMITTED', 'APPROVED', 'REJECTED'),
      allowNull: false,
      defaultValue: 'PENDING',
    },
    type: {
      type: DataTypes.ENUM('COURSE', 'EXAM', 'QUESTION_BANK'),
      allowNull: false,
      defaultValue: 'COURSE',
    },
    course: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    exam: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: 'tasks',
    timestamps: true,
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
  }
);

export default Task;
