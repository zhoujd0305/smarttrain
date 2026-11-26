import { DataTypes, Model } from 'sequelize';
import sequelize from './index';

class ExamAnalysisReport extends Model {
  public id!: string;
  public reportType!: 'single' | 'multiple';
  public title!: string;
  public adminId!: string;
  public reportContent!: string;
  public analysisData!: any;
  public aiModel!: string;
  public aiResponseTime!: number;
  public status!: 'generating' | 'completed' | 'failed';
  public errorMessage!: string | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
  public generatedAt!: Date | null;
}

ExamAnalysisReport.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    reportType: {
      type: DataTypes.STRING(20),
      allowNull: false,
      field: 'report_type',
      validate: {
        isIn: [['single', 'multiple']],
      },
      comment: '报告类型：single-单门考试纵向分析, multiple-多门考试横向分析',
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: false,
      comment: '报告标题',
    },
    adminId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
      onDelete: 'CASCADE',
      field: 'admin_id',
      comment: '创建报告的管理员ID',
    },
    reportContent: {
      type: DataTypes.TEXT('long'),
      allowNull: false,
      field: 'report_content',
      comment: 'AI生成的完整考情分析报告内容（Markdown格式）',
    },
    analysisData: {
      type: DataTypes.JSONB,
      allowNull: true,
      field: 'analysis_data',
      comment: '结构化分析数据，包含各种统计指标',
    },
    aiModel: {
      type: DataTypes.STRING(50),
      allowNull: true,
      defaultValue: 'DeepSeek-V4.1-Flash',
      field: 'ai_model',
      comment: '使用的AI模型名称',
    },
    aiResponseTime: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'ai_response_time',
      comment: 'AI响应时间（毫秒）',
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'generating',
      validate: {
        isIn: [['generating', 'completed', 'failed']],
      },
      comment: '报告状态：generating-生成中, completed-已完成, failed-失败',
    },
    errorMessage: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'error_message',
      comment: '错误信息（如果生成失败）',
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
    generatedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'generated_at',
      comment: '报告生成完成时间',
    },
  },
  {
    sequelize,
    tableName: 'exam_analysis_reports',
    timestamps: true,
    underscored: true,
    indexes: [
      {
        fields: ['admin_id'],
        name: 'idx_admin_id',
      },
      {
        fields: ['status'],
        name: 'idx_status',
      },
      {
        fields: ['report_type'],
        name: 'idx_report_type',
      },
      {
        fields: ['created_at'],
        name: 'idx_created_at',
      },
      {
        fields: ['admin_id', 'created_at'],
        name: 'idx_admin_created',
      },
    ],
  }
);

// 定义关联关系 - 使用associate方法避免循环依赖
(ExamAnalysisReport as any).associate = (models: any) => {
  ExamAnalysisReport.belongsTo(models.User, { foreignKey: 'adminId', as: 'admin' });
};

export default ExamAnalysisReport;
