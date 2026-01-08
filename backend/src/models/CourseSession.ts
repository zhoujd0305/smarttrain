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
