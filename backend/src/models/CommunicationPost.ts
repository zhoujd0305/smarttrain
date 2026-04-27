import { Model, DataTypes, Optional } from 'sequelize';
import sequelize from './index';

// Define the CommunicationPost model interface
interface CommunicationPostAttributes {
  id: string;
  user_id: string;
  type: 'COURSE' | 'EXAM' | 'SUGGESTION';
  target_id: string | null;
  category: string | null;
  content: string;
  is_anonymous: boolean;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  audit_remark: string | null;
  auditor_id: string | null;
  is_pinned?: boolean;
  like_count: number;
  flower_count: number;
  created_at: Date;
}

// Define the optional attributes for creation
interface CommunicationPostCreationAttributes extends Optional<CommunicationPostAttributes, 'id' | 'created_at' | 'status' | 'audit_remark' | 'auditor_id' | 'is_anonymous' | 'category' | 'like_count' | 'flower_count'> {}

// Define the CommunicationPost model class
class CommunicationPost extends Model<CommunicationPostAttributes, CommunicationPostCreationAttributes> implements CommunicationPostAttributes {
  public id!: string;
  public user_id!: string;
  public type!: 'COURSE' | 'EXAM' | 'SUGGESTION';
  public target_id!: string | null;
  public category!: string | null;
  public content!: string;
  public is_anonymous!: boolean;
  public status!: 'PENDING' | 'APPROVED' | 'REJECTED';
  public audit_remark!: string | null;
  public auditor_id!: string | null;
  public is_pinned!: boolean;
  public like_count!: number;
  public flower_count!: number;
  public created_at!: Date;

  // Timestamps
  public readonly updated_at!: Date;

  // Association properties
  public user?: { name: string; department: string };

  // Association methods
  public static associate(models: any) {
    CommunicationPost.belongsTo(models.User, {
      foreignKey: 'user_id',
      as: 'user'
    });
    CommunicationPost.belongsTo(models.Course, {
      foreignKey: 'target_id',
      as: 'course',
      constraints: false,
      scope: {
        type: 'COURSE'
      }
    });
  }
}

// Initialize the CommunicationPost model
CommunicationPost.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    type: {
      type: DataTypes.ENUM('COURSE', 'EXAM', 'SUGGESTION'),
      allowNull: false,
    },
    target_id: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    category: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    content: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    is_anonymous: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM('PENDING', 'APPROVED', 'REJECTED'),
      defaultValue: 'PENDING',
      allowNull: false,
    },
    audit_remark: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    auditor_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    is_pinned: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    like_count: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
    },
    flower_count: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
  },
  {
    sequelize,
    tableName: 'communication_posts',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [
      {
        name: 'idx_communication_posts_type',
        fields: ['type'],
      },
      {
        name: 'idx_communication_posts_target_id',
        fields: ['target_id'],
      },
      {
        name: 'idx_communication_posts_user_id',
        fields: ['user_id'],
      },
      {
        name: 'idx_communication_posts_status',
        fields: ['status'],
      },
      {
        name: 'idx_communication_posts_like_count',
        fields: ['like_count'],
      },
      {
        name: 'idx_communication_posts_flower_count',
        fields: ['flower_count'],
      },
    ],
  }
);

export default CommunicationPost;