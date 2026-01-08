import { Sequelize, DataTypes } from 'sequelize';
import dotenv from 'dotenv';

// 加载环境变量
dotenv.config();

// 数据库配置
const sequelize = new Sequelize({
  database: process.env.DB_NAME || 'smarttrain',
  username: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  dialect: 'postgres',
  logging: console.log,
});

// 定义通知表模型
const Notification = sequelize.define('Notification', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  userId: {
    type: DataTypes.UUID,
    field: 'user_id',
    allowNull: false,
    references: {
      model: 'users',
      key: 'id',
    },
  },
  type: {
    type: DataTypes.ENUM('course', 'system', 'reminder', 'chat'),
    allowNull: false,
  },
  title: {
    type: DataTypes.STRING(255),
    allowNull: false,
  },
  content: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
  read: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  },
  sender: {
    type: DataTypes.STRING(100),
    allowNull: true,
  },
  avatar: {
    type: DataTypes.STRING(255),
    allowNull: true,
  },
}, {
  tableName: 'notifications',
  timestamps: true,
  underscored: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
});

// 主函数
async function main() {
  try {
    console.log('开始连接数据库...');
    
    // 测试数据库连接
    await sequelize.authenticate();
    console.log('✅ 数据库连接成功');
    
    // 检查并创建表
    console.log('开始检查并创建通知表...');
    
    // 使用sync({ alter: true })来检查表结构并自动更新
    await Notification.sync({ alter: true });
    console.log('✅ 通知表创建/更新成功');
    
    // 关闭数据库连接
    await sequelize.close();
    console.log('✅ 数据库连接已关闭');
    
  } catch (error) {
    console.error('❌ 操作失败:', error);
    process.exit(1);
  }
}

// 运行主函数
main();
