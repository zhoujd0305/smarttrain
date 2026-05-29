import { DataTypes, Model } from 'sequelize';
import sequelize from './index';

class File extends Model {
  public id!: string;
  public filename!: string;
  public originalName!: string;
  public path!: string;
  public mimetype!: string;
  public size!: number;
  public url!: string;
  public status!: 'active' | 'deleted';
  public version!: number;
  public bucketName!: string;
  public etag!: string;
  public courseId!: string;
  public resourceType!: string;
  public duration!: number;
  public isDownloadable!: boolean;
  public ksDocumentId!: string | null;
  public ksFolderId!: string | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

File.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    filename: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    originalName: {
      type: DataTypes.STRING(255),
      allowNull: false,
      field: 'original_name'
    },
    path: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    mimetype: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    size: {
      type: DataTypes.BIGINT,
      allowNull: false,
    },
    url: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM('active', 'deleted'),
      allowNull: false,
      defaultValue: 'active',
    },
    version: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
    },
    bucketName: {
      type: DataTypes.STRING(100),
      allowNull: false,
      defaultValue: 'smarttrain',
      field: 'bucket_name'
    },
    etag: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    courseId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'courses',
        key: 'id',
      },
      onDelete: 'SET NULL',
      field: 'course_id'
    },
    resourceType: {
      type: DataTypes.STRING(50),
      allowNull: false,
      field: 'resource_type'
    },
    duration: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 0,
    },
    isDownloadable: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: 'is_downloadable'
    },
    ksDocumentId: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: 'ks_document_id'
    },
    ksFolderId: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: 'ks_folder_id'
    },
  },
  {
    sequelize,
    tableName: 'files',
    timestamps: true,
    underscored: true,
  }
);

export default File;