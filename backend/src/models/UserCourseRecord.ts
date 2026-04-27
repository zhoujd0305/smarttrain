import { DataTypes, Model } from 'sequelize';
import sequelize from './index';
import User from './User';
import Course from './Course';

class UserCourseRecord extends Model {
  public id!: string;
  public user_id!: string;
  public course_id!: string;
  public total_duration!: number;
  public finished_duration!: number;
  public is_finished!: boolean;
  public last_play_time!: Date;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
  
  // Associations
  public user?: User;
  public course?: Course;
}

UserCourseRecord.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: User,
        key: 'id',
      },
      onDelete: 'CASCADE',
    },
    course_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: Course,
        key: 'id',
      },
      onDelete: 'CASCADE',
    },
    total_duration: {
      type: DataTypes.INTEGER,
      allowNull: false,
      comment: '课程总时长(秒)',
    },
    finished_duration: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      comment: '已看时长(秒，用于断点续播)',
    },
    is_finished: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: '是否已完成',
    },
    last_play_time: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: '最后学习时间',
    },
  },
  {
    sequelize,
    tableName: 'user_course_records',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [
      // 添加联合索引，优化常用查询
      {
        name: 'idx_user_course',
        fields: ['user_id', 'course_id'],
        unique: true
      }
    ]
  }
);

// Define associations
UserCourseRecord.belongsTo(User, {
  as: 'user',
  foreignKey: 'user_id',
});

UserCourseRecord.belongsTo(Course, {
  as: 'course',
  foreignKey: 'course_id',
});

// Define reverse associations
User.hasMany(UserCourseRecord, {
  as: 'courseRecords',
  foreignKey: 'user_id',
});

Course.hasMany(UserCourseRecord, {
  as: 'userRecords',
  foreignKey: 'course_id',
});

export default UserCourseRecord;
