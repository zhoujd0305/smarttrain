import { DataTypes, Model } from 'sequelize';
import sequelize from './index';
import File from './File';
import Tag from './Tag';

class Course extends Model {
  public id!: string;
  public title!: string;
  public thumbnail!: string;
  public duration!: number;
  public author!: string;
  public status!: 'published' | 'draft' | 'processing' | 'expired'; // processing corresponds to pending approval
  public description!: string;
  public type!: 'video' | 'document';
  public department!: string;
  public targetDepartments!: string[];
  public invisibleDepartments!: string[];
  public expiryDate!: Date | null;
  public ksFolderId!: string | null;
  public rewardPoints!: number;
  public category!: 'required' | 'optional' | null; // 课程分类：应知应会(required) / 赋能加油站(optional)
  public sortOrder!: number; // 课程排序顺序
  public isPinned!: boolean; // 是否置顶
  public ownerId!: string | null; // 课程所有者ID
  public presenceConfig!: any; // 在席检测策略配置
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;

  // Association
  public files?: File[];
  public tags?: Tag[];
}

Course.init(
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
    thumbnail: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    duration: {
      type: DataTypes.INTEGER,
      allowNull: false,
      comment: '总时长(秒)或文档页数',
    },
    author: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM('published', 'draft', 'processing', 'expired'),
      allowNull: false,
      defaultValue: 'draft',
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    type: {
      type: DataTypes.ENUM('video', 'document'),
      allowNull: false,
      defaultValue: 'video',
    },
    department: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    expiryDate: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'expiry_date'
    },
    targetDepartments: {
      type: DataTypes.JSON,
      allowNull: false,
      defaultValue: [],
      field: 'target_departments',
    },
    invisibleDepartments: {
      type: DataTypes.JSON,
      allowNull: false,
      defaultValue: [],
      field: 'invisible_departments',
    },
    ksFolderId: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: 'ks_folder_id',
      comment: 'KnowledgeStack子文件夹ID，位于培训课程文件夹下',
    },
    rewardPoints: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 5,
      field: 'reward_points',
      comment: '课程完成后奖励的积分',
    },
    category: {
      type: DataTypes.ENUM('required', 'optional'),
      allowNull: true,
      defaultValue: null,
      comment: '课程分类：应知应会(required) / 赋能加油站(optional)',
    },
    sortOrder: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'sort_order',
      comment: '课程排序顺序，数值越小排序越靠前',
    },
    isPinned: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: 'is_pinned',
      comment: '是否置顶，置顶课程会显示在最前面',
    },
    presenceConfig: {
      type: DataTypes.JSONB,
      allowNull: true,
      defaultValue: null,
      field: 'presence_config',
      comment: '在席检测策略配置',
    },
  },
  {
    sequelize,
    tableName: 'courses',
    timestamps: true,
    underscored: true,
  }
);

// Define association - one course has many files
Course.hasMany(File, { foreignKey: 'courseId', as: 'files' });
File.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });

// Define association - course has many tags through CourseTag
export const setupCourseAssociations = (CourseTag: any, Tag: any) => {
  Course.belongsToMany(Tag, {
    through: CourseTag,
    foreignKey: 'courseId',
    otherKey: 'tagId',
    as: 'tags'
  });
  
  Tag.belongsToMany(Course, {
    through: CourseTag,
    foreignKey: 'tagId',
    otherKey: 'courseId',
    as: 'courses'
  });
};

export default Course;