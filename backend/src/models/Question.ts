import { DataTypes, Model } from 'sequelize';
import sequelize from './index';
import QuestionBank from './QuestionBank';

class Question extends Model {
  public id!: string;
  public examId!: string | null;
  public questionBankId!: string | null;
  public questionContent!: string;
  public questionType!: 'single' | 'multiple' | 'judgment' | 'fill' | 'fill_multi' | 'essay';
  public options!: string[];
  public correctAnswer!: string;
  public score!: number;
  public difficulty!: 'easy' | 'medium' | 'hard';
  public analysis!: string;
  public knowledgePoint!: string;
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
      allowNull: true,
      references: {
        model: 'exams',
        key: 'id',
      },
      field: 'exam_id' // Use the correct database field name
    },
    questionBankId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'question_banks',
        key: 'id',
      },
      field: 'question_bank_id'
    },
    questionContent: {
      type: DataTypes.TEXT,
      allowNull: false,
      field: 'question_content'
    },
    questionType: {
      type: DataTypes.ENUM('single', 'multiple', 'judgment', 'fill', 'fill_multi', 'essay'),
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
    knowledgePoint: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'knowledge_point'
    },
  },
  {
    sequelize,
    tableName: 'questions',
    timestamps: true,
    underscored: true,
  }
);

// 关联关系
Question.belongsTo(QuestionBank, { foreignKey: 'questionBankId', as: 'questionBank' });
QuestionBank.hasMany(Question, { foreignKey: 'questionBankId', as: 'questions' });

export default Question;