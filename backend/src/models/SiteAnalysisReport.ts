import { DataTypes, Model } from 'sequelize';
import sequelize from './index';

class SiteAnalysisReport extends Model {
  public id!: string;
  public reportType!: 'weekly' | 'monthly' | 'quarterly';
  public title!: string;
  public adminId!: string;
  public startDate!: Date;
  public endDate!: Date;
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

SiteAnalysisReport.init(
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
        isIn: [['weekly', 'monthly', 'quarterly']],
      },
      comment: '报告类型：weekly-周报, monthly-月报, quarterly-季报',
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
    startDate: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'start_date',
      comment: '统计开始日期',
    },
    endDate: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'end_date',
      comment: '统计结束日期',
    },
    reportContent: {
      type: DataTypes.TEXT('long'),
      allowNull: false,
      field: 'report_content',
      comment: 'AI生成的完整数据分析报告内容（Markdown格式）',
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
    tableName: 'site_analysis_reports',
    timestamps: true,
    underscored: true,
    indexes: [
      {
        fields: ['admin_id'],
        name: 'idx_site_analysis_admin_id',
      },
      {
        fields: ['status'],
        name: 'idx_site_analysis_status',
      },
      {
        fields: ['report_type'],
        name: 'idx_site_analysis_report_type',
      },
      {
        fields: ['created_at'],
        name: 'idx_site_analysis_created_at',
      },
      {
        fields: ['start_date', 'end_date'],
        name: 'idx_site_analysis_date_range',
      },
      {
        fields: ['admin_id', 'created_at'],
        name: 'idx_site_analysis_admin_created',
      },
    ],
  }
);

// 定义关联关系
(SiteAnalysisReport as any).associate = (models: any) => {
  SiteAnalysisReport.belongsTo(models.User, { foreignKey: 'adminId', as: 'admin' });
};

export default SiteAnalysisReport;
