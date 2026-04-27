import { DataTypes, Model } from 'sequelize';
import sequelize from './index';
import Exam from './Exam';

class ExamLearningReport extends Model {
  public id!: string;
  public examResultId!: string;
  public userId!: string;
  public examId!: string;
  public reportContent!: string;
  public examAnalysis!: any;
  public learningSuggestions!: any;
  public weakPoints!: string[];
  public strongPoints!: string[];
  public learningPlan!: any;
  public aiModel!: string;
  public aiResponseTime!: number;
  public isGenerated!: boolean;
  public generatedAt!: Date | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

ExamLearningReport.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    examResultId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'exam_results',
        key: 'id',
      },
      onDelete: 'CASCADE',
      field: 'exam_result_id'
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
      onDelete: 'CASCADE',
      field: 'user_id'
    },
    examId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'exams',
        key: 'id',
      },
      onDelete: 'CASCADE',
      field: 'exam_id'
    },
    reportContent: {
      type: DataTypes.TEXT('long'),
      allowNull: true,
      field: 'report_content',
      comment: 'AI生成的完整学习报告内容'
    },
    examAnalysis: {
      type: DataTypes.JSON,
      allowNull: true,
      field: 'exam_analysis',
      comment: '考试情况分析，包含强弱项分析'
    },
    learningSuggestions: {
      type: DataTypes.JSON,
      allowNull: true,
      field: 'learning_suggestions',
      comment: '学习建议'
    },
    weakPoints: {
      type: DataTypes.JSON,
      allowNull: true,
      field: 'weak_points',
      comment: '薄弱知识点列表'
    },
    strongPoints: {
      type: DataTypes.JSON,
      allowNull: true,
      field: 'strong_points',
      comment: '掌握良好的知识点列表'
    },
    learningPlan: {
      type: DataTypes.JSON,
      allowNull: true,
      field: 'learning_plan',
      comment: '学习计划，包含阶段性目标'
    },
    aiModel: {
      type: DataTypes.STRING(50),
      allowNull: true,
      field: 'ai_model',
      comment: '使用的AI模型'
    },
    aiResponseTime: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'ai_response_time',
      comment: 'AI响应时间（毫秒）'
    },
    isGenerated: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: 'is_generated',
      comment: '报告是否已生成'
    },
    generatedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'generated_at',
      comment: '报告生成时间'
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'created_at'
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'updated_at'
    },
  },
  {
    sequelize,
    tableName: 'exam_learning_reports',
    timestamps: true,
    underscored: true,
    indexes: [
      {
        unique: true,
        fields: ['exam_result_id'],
        name: 'idx_exam_result_unique'
      },
      {
        fields: ['user_id'],
        name: 'idx_user_id'
      },
      {
        fields: ['exam_id'],
        name: 'idx_exam_id'
      },
      {
        fields: ['is_generated'],
        name: 'idx_is_generated'
      }
    ]
  }
);

// 定义关联关系
ExamLearningReport.belongsTo(Exam, { foreignKey: 'examId', as: 'exam' });
Exam.hasMany(ExamLearningReport, { foreignKey: 'examId', as: 'learningReports' });

export default ExamLearningReport;
