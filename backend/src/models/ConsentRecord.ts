import { DataTypes, Model } from 'sequelize';
import sequelize from './index';
import User from './User';
import Course from './Course';

class ConsentRecord extends Model {
  public id!: string;
  public userId!: string;
  public courseId!: string | null;
  public tenantId!: string | null;
  public consentType!: string;
  public policyVersion!: string;
  public consentTextHash!: string;
  public agreed!: boolean;
  public agreedAt!: Date | null;
  public revokedAt!: Date | null;
  public ip!: string | null;
  public userAgent!: string | null;
  public source!: string | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;

  public user?: User;
  public course?: Course;
}

ConsentRecord.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'user_id',
      references: { model: User, key: 'id' },
      onDelete: 'CASCADE',
    },
    courseId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'course_id',
      references: { model: Course, key: 'id' },
      onDelete: 'CASCADE',
    },
    tenantId: {
      type: DataTypes.STRING(64),
      allowNull: true,
      field: 'tenant_id',
    },
    consentType: {
      type: DataTypes.ENUM('presence_guard'),
      allowNull: false,
      defaultValue: 'presence_guard',
      field: 'consent_type',
    },
    policyVersion: {
      type: DataTypes.STRING(32),
      allowNull: false,
      field: 'policy_version',
    },
    consentTextHash: {
      type: DataTypes.STRING(64),
      allowNull: false,
      field: 'consent_text_hash',
    },
    agreed: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
    },
    agreedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'agreed_at',
    },
    revokedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'revoked_at',
    },
    ip: {
      type: DataTypes.STRING(45),
      allowNull: true,
    },
    userAgent: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'user_agent',
    },
    source: {
      type: DataTypes.STRING(64),
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: 'consent_records',
    timestamps: true,
    underscored: true,
  }
);

ConsentRecord.belongsTo(User, { foreignKey: 'userId', as: 'user' });
ConsentRecord.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });

export default ConsentRecord;
