import { DataTypes, Model } from 'sequelize';
import sequelize from './index';
import Course from './Course';

class QuestionBank extends Model {
  public id!: string;
  public name!: string;
  public courseId!: string;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

QuestionBank.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'name'
    },
    courseId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'courses',
        key: 'id',
      },
      field: 'course_id'
    },
  },
  {
    sequelize,
    tableName: 'question_banks',
    timestamps: true,
    underscored: true,
  }
);

// 关联关系
QuestionBank.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });

Course.hasMany(QuestionBank, { foreignKey: 'courseId', as: 'questionBanks' });

export default QuestionBank;