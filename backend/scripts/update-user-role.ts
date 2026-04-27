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
async function updateUserRole() {
  const targetEmail = 'allenyan@newbund31.com';
  const targetName = '严敬琪';
  const newRole = 'ENTERPRISE_ADMIN';
  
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

    if (!user) {
      console.log('❌ 未找到该用户！');
      return;
    }

    console.log('✅ 用户找到！\n');
    console.log('----------------------------------------');
    console.log('当前用户信息');
    console.log('----------------------------------------');
    console.log(`姓名:   ${user.name}`);
    console.log(`邮箱:   ${user.email}`);
    console.log(`当前角色: ${user.role}`);
    console.log('----------------------------------------\n');

    // Confirm the user name matches
    if (user.name !== targetName) {
      console.log(`⚠️ 警告: 用户姓名不匹配！`);
      console.log(`   期望姓名: ${targetName}`);
      console.log(`   实际姓名: ${user.name}`);
      console.log('\n操作已取消，请确认用户信息。');
      return;
    }

    // Check if already has the target role
    if (user.role === newRole) {
      console.log(`✅ 该用户已经是 ${newRole} 角色，无需修改。`);
      return;
    }

    // Update user role
    console.log('========================================');
    console.log('正在更新用户角色...');
    console.log('========================================\n');
    console.log(`目标角色: ${newRole}`);
    console.log(`用户: ${user.name} (${user.email})\n`);

    const oldRole = user.role;
    
    await User.update(
      { role: newRole },
      { where: { email: targetEmail } }
    );

    // Fetch updated user to confirm
    const updatedUser = await User.findOne({
      where: { email: targetEmail }
    });

    if (updatedUser && updatedUser.role === newRole) {
      console.log('✅ 角色更新成功！\n');
      console.log('========================================');
      console.log('更新后的用户信息');
      console.log('========================================');
      console.log(`用户ID:        ${updatedUser.id}`);
      console.log(`姓名:          ${updatedUser.name}`);
      console.log(`邮箱:          ${updatedUser.email}`);
      console.log(`登录ID:        ${updatedUser.loginId}`);
      console.log(`部门:          ${updatedUser.department}`);
      console.log(`角色:          ${updatedUser.role} (原角色: ${oldRole})`);
      console.log(`状态:          ${updatedUser.status}`);
      console.log(`是否冻结:      ${updatedUser.isFrozen ? '是' : '否'}`);
      console.log(`积分余额:      ${updatedUser.pointBalance}`);
      console.log(`最后活跃时间:  ${updatedUser.lastActive ? updatedUser.lastActive.toLocaleString('zh-CN') : '无记录'}`);
      console.log(`更新时间:      ${updatedUser.updatedAt.toLocaleString('zh-CN')}`);
      console.log('========================================\n');
      
      console.log(`🎉 用户 "${updatedUser.name}" 已成功升级为企业管理员！`);
    } else {
      console.log('❌ 角色更新可能失败，请检查数据库。');
    }

  } catch (error) {
    console.error('更新出错:', error);
  } finally {
    await sequelize.close();
    console.log('\n数据库连接已关闭。');
  }
}

// Run the script
updateUserRole();
