import { Model, DataTypes, Optional } from 'sequelize';
import sequelize from './index';

// 定义帖子反应模型接口
interface PostReactionAttributes {
  id: string;
  user_id: string;
  post_id: string;
  reaction_type: 'LIKE' | 'FLOWER';
  created_at: Date;
}

// 定义创建时的可选属性
interface PostReactionCreationAttributes extends Optional<PostReactionAttributes, 'id' | 'created_at'> {}

// 定义帖子反应模型类
class PostReaction extends Model<PostReactionAttributes, PostReactionCreationAttributes> implements PostReactionAttributes {
  public id!: string;
  public user_id!: string;
  public post_id!: string;
  public reaction_type!: 'LIKE' | 'FLOWER';
  public created_at!: Date;

  // 时间戳
  public readonly updated_at!: Date;

  // 关联方法
  public static associate(models: any) {
    PostReaction.belongsTo(models.User, {
      foreignKey: 'user_id',
      as: 'user'
    });
    PostReaction.belongsTo(models.CommunicationPost, {
      foreignKey: 'post_id',
      as: 'post'
    });
  }
}

// 初始化帖子反应模型
PostReaction.init(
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
    post_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'communication_posts',
        key: 'id',
      },
    },
    reaction_type: {
      type: DataTypes.ENUM('LIKE', 'FLOWER'),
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
    tableName: 'post_reactions',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [
      {
        name: 'idx_post_reactions_user_id',
        fields: ['user_id'],
      },
      {
        name: 'idx_post_reactions_post_id',
        fields: ['post_id'],
      },
      {
        name: 'idx_post_reactions_type',
        fields: ['reaction_type'],
      },
      // 复合唯一索引，确保用户对同一帖子只能有一种反应
      {
        name: 'idx_post_reactions_unique',
        fields: ['user_id', 'post_id', 'reaction_type'],
        unique: true,
      },
    ],
  }
);

export default PostReaction;
