import { Model, DataTypes } from 'sequelize';
import sequelize from './index';

class ExamExempt extends Model {
  public id!: string;
  public examId!: string;
  public userId!: string;
  public exemptBy!: string | null;
  public exemptReason!: string | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

ExamExempt.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    examId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'exam_id',
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'user_id',
    },
    exemptBy: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'exempt_by',
    },
    exemptReason: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'exempt_reason',
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'created_at',
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'updated_at',
    },
  },
  {
    sequelize,
    tableName: 'exam_exempts',
    timestamps: true,
    underscored: true,
    indexes: [
      {
        fields: ['exam_id'],
      },
      {
        fields: ['user_id'],
      },
    ],
  }
);

export default ExamExempt;
