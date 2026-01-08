import { DataTypes, Model } from 'sequelize';
import sequelize from './index';
import Course from './Course';
import User from './User';

class CourseProgress extends Model {
  public id!: string;
  public courseId!: string;
  public userId!: string;
  public progress!: number;
  public status!: 'in_progress' | 'completed';
  public lastMilestone!: number;
  public completedAt!: Date | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
  
  // Associations
  public course?: Course;
  public user?: User;
}

CourseProgress.init(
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
    progress: {
      type: DataTypes.FLOAT,
      allowNull: false,
      defaultValue: 0,
      validate: {
        min: 0,
        max: 100,
      },
    },
    status: {
      type: DataTypes.ENUM('in_progress', 'completed'),
      allowNull: false,
      defaultValue: 'in_progress',
    },
    lastMilestone: {
      type: DataTypes.FLOAT,
      allowNull: false,
      defaultValue: 0,
      field: 'last_milestone',
    },
    completedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'completed_at',
    },
  },
  {
    sequelize,
    tableName: 'course_progress',
    timestamps: true,
    underscored: true,
  }
);

// Define associations
CourseProgress.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });
CourseProgress.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Course.hasMany(CourseProgress, { foreignKey: 'courseId', as: 'progressRecords' });
User.hasMany(CourseProgress, { foreignKey: 'userId', as: 'courseProgress' });

export default CourseProgress;
