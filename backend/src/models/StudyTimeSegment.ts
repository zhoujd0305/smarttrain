import { DataTypes, Model } from 'sequelize';
import sequelize from './index';
import CourseSession from './CourseSession';

class StudyTimeSegment extends Model {
  public id!: string;
  public sessionId!: string;
  public segmentType!: string;
  public reason!: string;
  public startedAt!: Date;
  public endedAt!: Date | null;
  public counted!: boolean;
  public durationSec!: number | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;

  public session?: CourseSession;
}

StudyTimeSegment.init(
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
    segmentType: {
      type: DataTypes.ENUM('active', 'pending', 'paused'),
      allowNull: false,
      field: 'segment_type',
    },
    reason: {
      type: DataTypes.ENUM(
        'normal', 'l1_failed', 'l2_failed', 'l3_absent', 'l3_uncertain',
        'page_hidden', 'heartbeat_lost', 'manual_pause'
      ),
      allowNull: false,
      defaultValue: 'normal',
    },
    startedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: 'started_at',
    },
    endedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'ended_at',
    },
    counted: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    durationSec: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'duration_sec',
    },
  },
  {
    sequelize,
    tableName: 'study_time_segments',
    timestamps: true,
    underscored: true,
  }
);

StudyTimeSegment.belongsTo(CourseSession, { foreignKey: 'sessionId', as: 'session' });

export default StudyTimeSegment;
