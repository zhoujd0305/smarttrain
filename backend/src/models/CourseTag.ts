import { DataTypes, Model } from 'sequelize';
import sequelize from './index';

class CourseTag extends Model {
  public id!: string;
  public courseId!: string;
  public tagId!: string;
  public readonly createdAt!: Date;
}

CourseTag.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    courseId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'course_id',
      references: {
        model: 'courses',
        key: 'id',
      },
      onDelete: 'CASCADE',
    },
    tagId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'tag_id',
      references: {
        model: 'tags',
        key: 'id',
      },
      onDelete: 'CASCADE',
    },
  },
  {
    sequelize,
    tableName: 'course_tags',
    timestamps: true,
    underscored: true,
    updatedAt: false, // 禁用 updated_at，关联表不需要更新时间戳
    indexes: [
      {
        unique: true,
        fields: ['course_id', 'tag_id'],
      },
    ],
  }
);

export default CourseTag;
