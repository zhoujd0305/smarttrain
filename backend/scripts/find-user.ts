import { Sequelize, DataTypes, Model } from 'sequelize';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables
const envPath = path.resolve(__dirname, '../.env');
dotenv.config({ path: envPath });

// Database configuration
const dbConfig = {
  name: process.env.DB_NAME || 'smarttrain',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432')
};

console.log('========================================');
console.log('数据库连接信息');
console.log('========================================');
console.log('DB_HOST:', dbConfig.host);
console.log('DB_PORT:', dbConfig.port);
console.log('DB_NAME:', dbConfig.name);
console.log('DB_USER:', dbConfig.user);
console.log('DB_PASSWORD:', dbConfig.password ? '***已设置***' : '***未设置***');
console.log('========================================\n');

// Create Sequelize instance
const sequelize = new Sequelize(
  dbConfig.name,
  dbConfig.user,
  dbConfig.password,
  {
    host: dbConfig.host,
    port: dbConfig.port,
    dialect: 'postgres',
    logging: false,
    dialectOptions: {
      timezone: '+08:00',
    },
    timezone: '+08:00',
  }
);

// Define User model
class User extends Model {
  public id!: string;
  public name!: string;
  public email!: string;
  public password!: string;
  public avatar!: string;
  public loginId!: string;
  public department!: string;
  public role!: string;
  public status!: string;
  public isFrozen!: boolean;
  public lastActive!: Date;
  public pointBalance!: number;
  public securityQuestion!: string | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

User.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    email: {
      type: DataTypes.STRING(100),
      allowNull: false,
      unique: true,
    },
    password: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    avatar: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: '/default-product.png',
    },
    loginId: {
      type: DataTypes.STRING(100),
      allowNull: false,
      unique: true,
      field: 'login_id'
    },
    department: {
      type: DataTypes.STRING(100),
      allowNull: false,
      defaultValue: '管理部',
    },
    role: {
      type: DataTypes.ENUM('ENTERPRISE_ADMIN', 'ADMIN', 'EMPLOYEE'),
      allowNull: false,
      defaultValue: 'EMPLOYEE',
    },
    status: {
      type: DataTypes.ENUM('active', 'suspended'),
      allowNull: false,
      defaultValue: 'active',
    },
    isFrozen: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: 'is_frozen',
    },
    lastActive: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'last_active',
    },
    pointBalance: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'point_balance',
    },
    securityQuestion: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: 'security_question',
    },
  },
  {
    sequelize,
    tableName: 'users',
    timestamps: true,
    underscored: true,
  }
);

// Main function
async function findUser() {
  const targetEmail = 'allenyan@newbund31.com';
  
  try {
    // Test connection
    await sequelize.authenticate();
    console.log('数据库连接成功！\n');

    // Find user by email
    console.log('========================================');
    console.log(`正在查找用户: ${targetEmail}`);
    console.log('========================================\n');

    const user = await User.findOne({
      where: { email: targetEmail }
    });

    if (user) {
      console.log('✅ 用户找到！\n');
      console.log('========================================');
      console.log('用户基本信息');
      console.log('========================================');
      console.log(`用户ID:        ${user.id}`);
      console.log(`姓名:          ${user.name}`);
      console.log(`邮箱:          ${user.email}`);
      console.log(`登录ID:        ${user.loginId}`);
      console.log(`部门:          ${user.department}`);
      console.log(`角色:          ${user.role}`);
      console.log(`状态:          ${user.status}`);
      console.log(`是否冻结:      ${user.isFrozen ? '是' : '否'}`);
      console.log(`积分余额:      ${user.pointBalance}`);
      console.log(`最后活跃时间:  ${user.lastActive ? user.lastActive.toLocaleString('zh-CN') : '无记录'}`);
      console.log(`密保问题:      ${user.securityQuestion ? '已设置' : '未设置'}`);
      console.log(`创建时间:      ${user.createdAt.toLocaleString('zh-CN')}`);
      console.log(`更新时间:      ${user.updatedAt.toLocaleString('zh-CN')}`);
      console.log('========================================\n');
    } else {
      console.log('❌ 未找到该用户！\n');
      
      // List all users to help debug
      console.log('========================================');
      console.log('数据库中现有的用户列表（前10个）');
      console.log('========================================');
      
      const allUsers = await User.findAll({
        limit: 10,
        attributes: ['id', 'name', 'email', 'loginId', 'department', 'role', 'status'],
        order: [['createdAt', 'DESC']]
      });
      
      if (allUsers.length === 0) {
        console.log('数据库中没有任何用户记录。');
      } else {
        allUsers.forEach((u, index) => {
          console.log(`\n[${index + 1}]`);
          console.log(`  姓名:   ${u.name}`);
          console.log(`  邮箱:   ${u.email}`);
          console.log(`  登录ID: ${u.loginId}`);
          console.log(`  部门:   ${u.department}`);
          console.log(`  角色:   ${u.role}`);
          console.log(`  状态:   ${u.status}`);
        });
      }
      console.log('\n========================================');
      
      // Search for similar emails
      console.log('\n搜索包含 "allenyan" 或 "newbund31" 的邮箱...');
      const similarUsers = await User.findAll({
        where: {
          email: {
            [Sequelize.Op.or]: [
              { [Sequelize.Op.like]: '%allenyan%' },
              { [Sequelize.Op.like]: '%newbund31%' }
            ]
          }
        },
        attributes: ['id', 'name', 'email', 'loginId', 'department', 'role']
      });
      
      if (similarUsers.length > 0) {
        console.log('\n找到相似邮箱的用户：');
        similarUsers.forEach((u, index) => {
          console.log(`\n[${index + 1}] ${u.email}`);
          console.log(`  姓名: ${u.name}`);
        });
      } else {
        console.log('未找到相似邮箱的用户。');
      }
    }

  } catch (error) {
    console.error('查询出错:', error);
  } finally {
    await sequelize.close();
    console.log('\n数据库连接已关闭。');
  }
}

// Run the script
findUser();
