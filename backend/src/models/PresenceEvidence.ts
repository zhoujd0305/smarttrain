import { DataTypes, Model } from 'sequelize';
import sequelize from './index';
import PresenceCheckTask from './PresenceCheckTask';

class PresenceEvidence extends Model {
  public id!: string;
  public checkId!: string;
  public objectKey!: string;
  public fileSize!: number | null;
  public mimeType!: string | null;
  public imageHash!: string | null;
  public width!: number | null;
  public height!: number | null;
  public uploadedAt!: Date;
  public expiresAt!: Date | null;
  public deletedAt!: Date | null;
  public modelReviewStatus!: string;
  public aiModel!: string | null;
  public promptVersion!: string | null;
  public modelPresence!: string | null;
  public modelConfidence!: number | null;
  public modelReasons!: any;
  public modelResponse!: any;
  public reviewedAt!: Date | null;
  public reviewLatencyMs!: number | null;
  public reviewErrorCode!: string | null;
  public readonly createdAt!: Date;

  public checkTask?: PresenceCheckTask;
}

PresenceEvidence.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    checkId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'check_id',
      references: { model: PresenceCheckTask, key: 'id' },
      onDelete: 'CASCADE',
    },
    objectKey: {
      type: DataTypes.STRING(512),
      allowNull: false,
      field: 'object_key',
    },
    fileSize: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'file_size',
    },
    mimeType: {
      type: DataTypes.STRING(64),
      allowNull: true,
      field: 'mime_type',
    },
    imageHash: {
      type: DataTypes.STRING(64),
      allowNull: true,
      field: 'image_hash',
    },
    width: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    height: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    uploadedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: 'uploaded_at',
    },
    expiresAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'expires_at',
    },
    deletedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'deleted_at',
    },
    modelReviewStatus: {
      type: DataTypes.ENUM('pending', 'done', 'failed'),
      allowNull: false,
      defaultValue: 'pending',
      field: 'model_review_status',
    },
    aiModel: {
      type: DataTypes.STRING(64),
      allowNull: true,
      field: 'ai_model',
    },
    promptVersion: {
      type: DataTypes.STRING(32),
      allowNull: true,
      field: 'prompt_version',
    },
    modelPresence: {
      type: DataTypes.ENUM('present', 'absent', 'uncertain'),
      allowNull: true,
      field: 'model_presence',
    },
    modelConfidence: {
      type: DataTypes.DECIMAL(4, 3),
      allowNull: true,
      field: 'model_confidence',
    },
    modelReasons: {
      type: DataTypes.JSONB,
      allowNull: true,
      field: 'model_reasons',
    },
    modelResponse: {
      type: DataTypes.JSONB,
      allowNull: true,
      field: 'model_response',
    },
    reviewedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'reviewed_at',
    },
    reviewLatencyMs: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'review_latency_ms',
    },
    reviewErrorCode: {
      type: DataTypes.STRING(128),
      allowNull: true,
      field: 'review_error_code',
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: 'created_at',
    },
  },
  {
    sequelize,
    tableName: 'presence_evidence',
    timestamps: false,
    underscored: true,
  }
);

PresenceEvidence.belongsTo(PresenceCheckTask, { foreignKey: 'checkId', as: 'checkTask' });

export default PresenceEvidence;
