import { DataTypes, Model } from 'sequelize';
import sequelize from './index';
import PresenceCheckTask from './PresenceCheckTask';

class PresenceCheckStageResult extends Model {
  public id!: string;
  public checkId!: string;
  public stage!: string;
  public status!: string | null;
  public faceDetected!: boolean | null;
  public faceCount!: number | null;
  public confidence!: number | null;
  public validFrames!: number | null;
  public totalFrames!: number | null;
  public reasonCode!: string | null;
  public detectorName!: string | null;
  public detectorVersion!: string | null;
  public clientPlatform!: string | null;
  public browser!: string | null;
  public serverReceivedAt!: Date;
  public clientReportedAt!: Date | null;
  public isLate!: boolean;
  public isDuplicate!: boolean;
  public rawResult!: any;
  public readonly createdAt!: Date;

  public checkTask?: PresenceCheckTask;
}

PresenceCheckStageResult.init(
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
    stage: {
      type: DataTypes.ENUM('L1', 'L2', 'L3'),
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM('passed', 'failed', 'uncertain'),
      allowNull: true,
    },
    faceDetected: {
      type: DataTypes.BOOLEAN,
      allowNull: true,
      field: 'face_detected',
    },
    faceCount: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'face_count',
    },
    confidence: {
      type: DataTypes.DECIMAL(4, 3),
      allowNull: true,
    },
    validFrames: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'valid_frames',
    },
    totalFrames: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'total_frames',
    },
    reasonCode: {
      type: DataTypes.STRING(128),
      allowNull: true,
      field: 'reason_code',
    },
    detectorName: {
      type: DataTypes.STRING(128),
      allowNull: true,
      field: 'detector_name',
    },
    detectorVersion: {
      type: DataTypes.STRING(64),
      allowNull: true,
      field: 'detector_version',
    },
    clientPlatform: {
      type: DataTypes.STRING(32),
      allowNull: true,
      field: 'client_platform',
    },
    browser: {
      type: DataTypes.STRING(128),
      allowNull: true,
    },
    serverReceivedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: 'server_received_at',
    },
    clientReportedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'client_reported_at',
    },
    isLate: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: 'is_late',
    },
    isDuplicate: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: 'is_duplicate',
    },
    rawResult: {
      type: DataTypes.JSONB,
      allowNull: true,
      field: 'raw_result',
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
    tableName: 'presence_check_stage_results',
    timestamps: false,
    underscored: true,
  }
);

PresenceCheckStageResult.belongsTo(PresenceCheckTask, { foreignKey: 'checkId', as: 'checkTask' });

export default PresenceCheckStageResult;
