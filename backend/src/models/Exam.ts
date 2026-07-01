import { DataTypes, Model } from 'sequelize';
import sequelize from './index';
import QuestionBank from './QuestionBank';

class Exam extends Model {
  public id!: string;
  public title!: string;
  public courseId!: string | null;
  public questionBankId!: string | null;
  public userId!: string | null;
  public score!: number;
  public totalQuestions!: number;
  public status!: 'pending' | 'completed' | 'draft' | 'failed' | 'published';
  public dateCompleted!: Date;
  public durationMinutes!: number;
  public allowedAttempts!: number;
  public attemptsUsed!: number;
  public deadline!: Date;
  public passingScore!: number;
  public isDeleted!: boolean;
  public deletedAt!: Date | null;
  public requireCourseCompletion!: boolean;
  public examPaperType!: 'online' | 'manual_upload';
  public pdfUrl!: string | null;
  public scoreReleaseMode!: 'immediate' | 'manual_review';
  public scoreReviewStatus!: 'pending' | 'approved' | 'rejected' | null;
  // Temporarily removed department field until it's properly added to the database
  // public department!: string | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

Exam.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    courseId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'course_id',
      references: {
        model: 'courses',
        key: 'id',
      },
      onDelete: 'SET NULL',
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'user_id',
      references: {
        model: 'users',
        key: 'id',
      },
    },
    score: {
      type: DataTypes.FLOAT,
      allowNull: true,
    },
    totalQuestions: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'total_questions'
    },
    status: {
      type: DataTypes.ENUM('pending', 'completed', 'draft', 'failed'),
      allowNull: false,
      defaultValue: 'pending',
    },
    dateCompleted: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'date_completed'
    },
    durationMinutes: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'duration_minutes'
    },
    allowedAttempts: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 3,
      field: 'allowed_attempts'
    },
    attemptsUsed: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'attempts_used'
    },
    deadline: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    passingScore: {
      type: DataTypes.FLOAT,
      allowNull: false,
      defaultValue: 60,
      field: 'passing_score'
    },
    isDeleted: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: 'is_deleted'
    },
    deletedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,
      field: 'deleted_at'
    },
    requireCourseCompletion: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: 'require_course_completion'
    },
    questionBankId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'question_bank_id',
      references: {
        model: 'question_banks',
        key: 'id',
      },
      onDelete: 'SET NULL'
    },
    examPaperType: {
      type: DataTypes.ENUM('online', 'manual_upload'),
      allowNull: false,
      defaultValue: 'online',
      field: 'exam_paper_type'
    },
    pdfUrl: {
      type: DataTypes.STRING(500),
      allowNull: true,
      defaultValue: null,
      field: 'pdf_url'
    },
    scoreReleaseMode: {
      type: DataTypes.ENUM('immediate', 'manual_review'),
      allowNull: false,
      defaultValue: 'immediate',
      field: 'score_release_mode'
    },
    scoreReviewStatus: {
      type: DataTypes.ENUM('pending', 'approved', 'rejected'),
      allowNull: true,
      defaultValue: null,
      field: 'score_review_status'
    },
    // Temporarily removed department field until it's properly added to the database
    // department: {
    //   type: DataTypes.STRING(100),
    //   allowNull: true,
    //   defaultValue: null,
    // },
  },
  {
    sequelize,
    tableName: 'exams',
    timestamps: true,
    underscored: true,
  }
);

// 关联关系
Exam.belongsTo(QuestionBank, { foreignKey: 'questionBankId', as: 'questionBank' });
QuestionBank.hasMany(Exam, { foreignKey: 'questionBankId', as: 'exams' });

export default Exam;