import { Model, DataTypes } from 'sequelize';
import sequelize from './index';

class DocumentTask extends Model {
  public id!: string;
  public userId!: string;
  public status!: string;
  public progress!: number;
  public totalDocuments!: number;
  public completedDocuments!: number;
  public result!: any;
  public error!: string;
  public progressData!: any;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

DocumentTask.init(
  {
    id: {
      type: DataTypes.STRING,
      primaryKey: true,
      allowNull: false,
    },
    userId: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM('pending', 'processing', 'completed', 'failed'),
      allowNull: false,
      defaultValue: 'pending',
    },
    progress: {
      type: DataTypes.FLOAT,
      allowNull: false,
      defaultValue: 0,
    },
    totalDocuments: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    completedDocuments: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    result: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    error: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    progressData: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: 'document_tasks',
    timestamps: true,
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
  }
);

export default DocumentTask;