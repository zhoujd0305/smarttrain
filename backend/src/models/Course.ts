import { DataTypes, Model } from 'sequelize';
import sequelize from './index';
import File from './File';

class Course extends Model {
  public id!: string;
  public title!: string;
  public thumbnail!: string;
  public duration!: number;
  public author!: string;
  public status!: 'published' | 'draft' | 'processing' | 'expired';
  public description!: string;
  public resourceUrl!: string;
  public type!: 'video' | 'document';
  public fileId!: string;
  public department!: string;
  public targetDepartments!: string[];
  public expiryDate!: Date | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
  
  // Association
  public file?: File;
}

Course.init(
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
    thumbnail: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    duration: {
      type: DataTypes.INTEGER,
      allowNull: false,
      comment: '总时长(秒)或文档页数',
    },
    author: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM('published', 'draft', 'processing', 'expired'),
      allowNull: false,
      defaultValue: 'draft',
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    resourceUrl: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: 'resource_url'
    },
    type: {
      type: DataTypes.ENUM('video', 'document'),
      allowNull: false,
      defaultValue: 'video',
    },
    fileId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'file_id',
      references: {
        model: File,
        key: 'id',
      },
      onDelete: 'SET NULL',
    },
    department: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    expiryDate: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'expiry_date'
    },
    targetDepartments: {
      type: DataTypes.JSON,
      allowNull: false,
      defaultValue: [],
      field: 'target_departments',
    },
  },
  {
    sequelize,
    tableName: 'courses',
    timestamps: true,
    underscored: true,
  }
);

// Define association
Course.belongsTo(File, { foreignKey: 'fileId', as: 'file' });
File.hasMany(Course, { foreignKey: 'fileId', as: 'courses' });

export default Course;