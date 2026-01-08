import { DataTypes, Model } from 'sequelize';
import sequelize from './index';

class Question extends Model {
  public id!: string;
  public examId!: string;
  public questionContent!: string;
  public questionType!: 'single' | 'multiple' | 'judgment' | 'fill' | 'essay';
  public options!: string[];
  public correctAnswer!: string;
  public score!: number;
  public difficulty!: 'easy' | 'medium' | 'hard';
  public analysis!: string;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

Question.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    examId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'exams',
        key: 'id',
      },
      field: 'exam_id' // Use the correct database field name
    },
    questionContent: {
      type: DataTypes.TEXT,
      allowNull: false,
      field: 'question_content'
    },
    questionType: {
      type: DataTypes.ENUM('single', 'multiple', 'judgment', 'fill', 'essay'),
      allowNull: false,
      field: 'question_type'
    },
    options: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: [],
      field: 'options'
    },
    correctAnswer: {
      type: DataTypes.TEXT,
      allowNull: false,
      field: 'correct_answer'
    },
    score: {
      type: DataTypes.DOUBLE,
      allowNull: false,
      defaultValue: 10,
      field: 'score'
    },
    difficulty: {
      type: DataTypes.ENUM('easy', 'medium', 'hard'),
      allowNull: false,
      defaultValue: 'medium',
      field: 'difficulty'
    },
    analysis: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'analysis'
    },
  },
  {
    sequelize,
    tableName: 'questions',
    timestamps: true,
    underscored: true,
  }
);

export default Question;