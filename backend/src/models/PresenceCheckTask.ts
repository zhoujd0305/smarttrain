import { DataTypes, Model } from 'sequelize';
import sequelize from './index';
import CourseSession from './CourseSession';
import User from './User';
import Course from './Course';

class PresenceCheckTask extends Model {
  public id!: string;
  public sessionId!: string;
  public userId!: string;
  public courseId!: string;
  public status!: string;
  public currentStage!: string;
  public triggerReason!: string;
  public serverNonce!: string | null;
  public idempotencyKey!: string | null;
  public deadlineAt!: Date | null;
  public expiredAt!: Date | null;
  public nextAction!: string | null;
  public failureReason!: string | null;
  public retryCount!: number;
  public clientAckAt!: Date | null;
  public issuedAt!: Date | null;
  public l1StartedAt!: Date | null;
  public l1FinishedAt!: Date | null;
  public l2StartedAt!: Date | null;
  public l2DeadlineAt!: Date | null;
  public l3StartedAt!: Date | null;
  public completedAt!: Date | null;
  public decision!: string | null;
  public pauseAt!: Date | null;
  public anomalyLevel!: string;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;

  public session?: CourseSession;
  public user?: User;
  public course?: Course;
}

PresenceCheckTask.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    sessionId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'session_id',
      references: { model: CourseSession, key: 'id' },
      onDelete: 'CASCADE',
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'user_id',
      references: { model: User, key: 'id' },
      onDelete: 'CASCADE',
    },
    courseId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'course_id',
      references: { model: Course, key: 'id' },
      onDelete: 'CASCADE',
    },
    status: {
      type: DataTypes.ENUM('pending', 'running', 'passed', 'failed', 'paused', 'retry_required'),
      allowNull: false,
      defaultValue: 'pending',
    },
    currentStage: {
      type: DataTypes.ENUM('L1', 'L2', 'L3'),
      allowNull: false,
      defaultValue: 'L1',
      field: 'current_stage',
    },
    triggerReason: {
      type: DataTypes.ENUM('scheduled', 'risk'),
      allowNull: false,
      defaultValue: 'scheduled',
      field: 'trigger_reason',
    },
    serverNonce: {
      type: DataTypes.STRING(64),
      allowNull: true,
      field: 'server_nonce',
    },
    idempotencyKey: {
      type: DataTypes.STRING(64),
      allowNull: true,
      field: 'idempotency_key',
    },
    deadlineAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'deadline_at',
    },
    expiredAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'expired_at',
    },
    nextAction: {
      type: DataTypes.STRING(32),
      allowNull: true,
      field: 'next_action',
    },
    failureReason: {
      type: DataTypes.STRING(128),
      allowNull: true,
      field: 'failure_reason',
    },
    retryCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'retry_count',
    },
    clientAckAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'client_ack_at',
    },
    issuedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: DataTypes.NOW,
      field: 'issued_at',
    },
    l1StartedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'l1_started_at',
    },
    l1FinishedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'l1_finished_at',
    },
    l2StartedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'l2_started_at',
    },
    l2DeadlineAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'l2_deadline_at',
    },
    l3StartedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'l3_started_at',
    },
    completedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'completed_at',
    },
    decision: {
      type: DataTypes.STRING(32),
      allowNull: true,
    },
    pauseAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'pause_at',
    },
    anomalyLevel: {
      type: DataTypes.ENUM('low', 'medium', 'high'),
      allowNull: false,
      defaultValue: 'low',
      field: 'anomaly_level',
    },
  },
  {
    sequelize,
    tableName: 'presence_check_tasks',
    timestamps: true,
    underscored: true,
  }
);

PresenceCheckTask.belongsTo(CourseSession, { foreignKey: 'sessionId', as: 'session' });
PresenceCheckTask.belongsTo(User, { foreignKey: 'userId', as: 'user' });
PresenceCheckTask.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });

export default PresenceCheckTask;
