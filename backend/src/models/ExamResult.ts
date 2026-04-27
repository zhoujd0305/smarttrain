import { DataTypes, Model } from 'sequelize';
import sequelize from './index';

class ExamResult extends Model {
  public id!: string;
  public examId!: string;
  public userId!: string;
  public score!: number;
  public totalScore!: number;
  public isPassed!: boolean;
  public answers!: any;
  public durationUsed!: number;
  public attemptNumber!: number;
  public lastAttemptAt!: Date | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

ExamResult.init(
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
      onDelete: 'CASCADE',
      field: 'exam_id' // Use the correct database field name
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
      onDelete: 'CASCADE',
      field: 'user_id' // Use the correct database field name
    },
    score: {
      type: DataTypes.FLOAT,
      allowNull: true,
    },
    totalScore: {
      type: DataTypes.FLOAT,
      allowNull: true,
      field: 'total_score' // Use the correct database field name
    },
    isPassed: {
      type: DataTypes.BOOLEAN,
      allowNull: true,
      field: 'is_passed' // Use the correct database field name
    },
    answers: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: null,
    },
    durationUsed: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'duration_used' // Use the correct database field name
    },
    attemptNumber: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'attempt_number' // Use the correct database field name
    },
    lastAttemptAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'last_attempt_at'
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'created_at' // Use the correct database field name
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'updated_at' // Use the correct database field name
    },
  },
  {
    sequelize,
    tableName: 'exam_results',
    timestamps: true,
    underscored: true,
    createdAt: false, // Disable automatic createdAt
    updatedAt: true  // Enable automatic updatedAt to track completion time
  }
);

export default ExamResult;