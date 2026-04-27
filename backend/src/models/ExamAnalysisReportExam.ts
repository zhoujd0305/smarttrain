import { DataTypes, Model } from 'sequelize';
import sequelize from './index';

class ExamAnalysisReportExam extends Model {
  public id!: string;
  public reportId!: string;
  public examId!: string;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

ExamAnalysisReportExam.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    reportId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'exam_analysis_reports',
        key: 'id',
      },
      onDelete: 'CASCADE',
      field: 'report_id',
      comment: '考情分析报告ID',
    },
    examId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'exams',
        key: 'id',
      },
      onDelete: 'CASCADE',
      field: 'exam_id',
      comment: '考试ID',
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'created_at',
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'updated_at',
    },
  },
  {
    sequelize,
    tableName: 'exam_analysis_report_exams',
    timestamps: true,
    underscored: true,
    indexes: [
      {
        unique: true,
        fields: ['report_id', 'exam_id'],
        name: 'idx_report_exam_unique',
      },
      {
        fields: ['report_id'],
        name: 'idx_report_id',
      },
      {
        fields: ['exam_id'],
        name: 'idx_exam_id',
      },
    ],
  }
);

// 定义关联关系 - 使用associate方法避免循环依赖
(ExamAnalysisReportExam as any).associate = (models: any) => {
  ExamAnalysisReportExam.belongsTo(models.ExamAnalysisReport, { foreignKey: 'reportId', as: 'report' });
  ExamAnalysisReportExam.belongsTo(models.Exam, { foreignKey: 'examId', as: 'exam' });

  models.ExamAnalysisReport.belongsToMany(models.Exam, {
    through: ExamAnalysisReportExam,
    foreignKey: 'reportId',
    otherKey: 'examId',
    as: 'exams',
  });

  models.Exam.belongsToMany(models.ExamAnalysisReport, {
    through: ExamAnalysisReportExam,
    foreignKey: 'examId',
    otherKey: 'reportId',
    as: 'analysisReports',
  });
};

export default ExamAnalysisReportExam;
