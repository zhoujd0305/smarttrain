import { DataTypes, Model } from 'sequelize';
import sequelize from './index';
import Course from './Course';
import User from './User';

class CourseSession extends Model {
  public id!: string;
  public courseId!: string;
  public userId!: string;
  public startTime!: Date;
  public endTime!: Date | null;
  public duration!: number;
  public scrollDepth!: number | null;
  public isCompleted!: boolean;
  public effectiveDuration!: number;
  public pauseDuration!: number;
  public watchDuration!: number;
  public guardStatus!: string;
  public cameraPermission!: string | null;
  public anomalyCount!: number;
  public presenceConfigSnapshot!: any;
  public lastHeartbeatAt!: Date | null;
  public nextPresenceCheckAt!: Date | null;
  public lastPresenceCheckAt!: Date | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;

  // Associations
  public course?: Course;
  public user?: User;
}

CourseSession.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    courseId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'course_id',
      references: {
        model: Course,
        key: 'id',
      },
      onDelete: 'CASCADE',
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'user_id',
      references: {
        model: User,
        key: 'id',
      },
      onDelete: 'CASCADE',
    },
    startTime: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'start_time',
      defaultValue: DataTypes.NOW,
    },
    endTime: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'end_time',
    },
    duration: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      comment: '学习时长(秒)',
    },
    effectiveDuration: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'effective_duration',
      comment: '有效学习时长（秒）',
    },
    pauseDuration: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'pause_duration',
      comment: '暂停时长（秒）',
    },
    watchDuration: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'watch_duration',
      comment: '页面停留总时长（秒），含暂停时段',
    },
    guardStatus: {
      type: DataTypes.ENUM('active', 'paused', 'completed', 'not_applicable'),
      allowNull: false,
      defaultValue: 'not_applicable',
      field: 'guard_status',
      comment: '在席检测状态',
    },
    cameraPermission: {
      type: DataTypes.ENUM('granted', 'denied', 'unavailable'),
      allowNull: true,
      defaultValue: null,
      field: 'camera_permission',
      comment: '摄像头授权状态',
    },
    anomalyCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'anomaly_count',
      comment: '异常次数',
    },
    presenceConfigSnapshot: {
      type: DataTypes.JSONB,
      allowNull: true,
      defaultValue: null,
      field: 'presence_config_snapshot',
      comment: '启动时快照的策略配置',
    },
    lastHeartbeatAt: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,
      field: 'last_heartbeat_at',
      comment: '最后一次收到心跳的时间',
    },
    nextPresenceCheckAt: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,
      field: 'next_presence_check_at',
      comment: '下一次在席检测触发时间',
    },
    lastPresenceCheckAt: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,
      field: 'last_presence_check_at',
      comment: '最后一次触发检测的时间',
    },
  },
  {
    sequelize,
    tableName: 'course_sessions',
    timestamps: true,
    underscored: true,
  }
);

// Define associations
CourseSession.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });
CourseSession.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Course.hasMany(CourseSession, { foreignKey: 'courseId', as: 'learningSessions' });
User.hasMany(CourseSession, { foreignKey: 'userId', as: 'learningSessions' });

export default CourseSession;
