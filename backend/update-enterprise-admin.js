const { Sequelize, DataTypes } = require('sequelize');
const bcrypt = require('bcryptjs');

// 数据库配置
const DB_CONFIG = {
  database: 'smarttrain',
  username: 'postgres',
  password: 'qiantan31@666',
  host: 'localhost',
  port: 5432,
  dialect: 'postgres',
  logging: false
};

// 新的企业管理员信息
const NEW_ADMIN_INFO = {
  email: 'admin@newbund31.com',
  password: 'Admin@newbund31',
  name: '系统管理员'
};

// 创建sequelize实例
const sequelize = new Sequelize(DB_CONFIG);

// 定义User模型
const User = sequelize.define('User', {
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
    allowNull: true,
  },
  department: {
    type: DataTypes.STRING(100),
    allowNull: true,
  },
  role: {
    type: DataTypes.ENUM('ENTERPRISE_ADMIN', 'ADMIN', 'EMPLOYEE'),
    allowNull: false,
  },
  status: {
    type: DataTypes.ENUM('active', 'suspended'),
    allowNull: false,
    defaultValue: 'active',
  },
}, {
  tableName: 'users',
  timestamps: true,
  underscored: true,
});

// 更新企业管理员账号
async function updateEnterpriseAdmin() {
  try {
    // 连接到数据库
    await sequelize.authenticate();
    console.log('数据库连接成功。');

    // 查找现有的企业管理员（通过角色查找）
    const enterpriseAdmins = await User.findAll({
      where: { role: 'ENTERPRISE_ADMIN' }
    });

    console.log(`找到 ${enterpriseAdmins.length} 个企业管理员账号`);

    if (enterpriseAdmins.length === 0) {
      console.log('未找到企业管理员账号，将创建新账号...');

      // 生成新密码哈希
      const hashedPassword = await bcrypt.hash(NEW_ADMIN_INFO.password, 10);

      // 创建新的企业管理员
      const newAdmin = await User.create({
        name: NEW_ADMIN_INFO.name,
        email: NEW_ADMIN_INFO.email,
        password: hashedPassword,
        department: '人事行政部',
        role: 'ENTERPRISE_ADMIN',
        status: 'active',
        avatar: 'https://ui-avatars.com/api/?name=' + encodeURIComponent(NEW_ADMIN_INFO.name) + '&background=random'
      });

      console.log('新的企业管理员账号创建成功！');
      console.log('ID:', newAdmin.id);
      console.log('邮箱:', newAdmin.email);
      console.log('用户名:', newAdmin.name);
      console.log('密码:', NEW_ADMIN_INFO.password);
    } else {
      // 更新现有的企业管理员
      for (const admin of enterpriseAdmins) {
        console.log('\n正在更新企业管理员账号...');
        console.log('当前信息:');
        console.log('  ID:', admin.id);
        console.log('  邮箱:', admin.email);
        console.log('  用户名:', admin.name);

        // 生成新密码哈希
        const hashedPassword = await bcrypt.hash(NEW_ADMIN_INFO.password, 10);

        // 更新账号信息
        await admin.update({
          name: NEW_ADMIN_INFO.name,
          email: NEW_ADMIN_INFO.email,
          password: hashedPassword,
          avatar: 'https://ui-avatars.com/api/?name=' + encodeURIComponent(NEW_ADMIN_INFO.name) + '&background=random'
        });

        console.log('\n更新后的信息:');
        console.log('  ID:', admin.id);
        console.log('  邮箱:', NEW_ADMIN_INFO.email);
        console.log('  用户名:', NEW_ADMIN_INFO.name);
        console.log('  密码:', NEW_ADMIN_INFO.password);
      }

      console.log('\n企业管理员账号更新成功！');
    }

    // 验证更新结果
    const updatedAdmin = await User.findOne({
      where: { email: NEW_ADMIN_INFO.email }
    });

    if (updatedAdmin) {
      // 验证密码
      const isPasswordValid = await bcrypt.compare(
        NEW_ADMIN_INFO.password,
        updatedAdmin.password
      );

      console.log('\n验证结果:');
      console.log('  账号存在:', !!updatedAdmin);
      console.log('  密码验证:', isPasswordValid ? '通过' : '失败');
      console.log('  角色:', updatedAdmin.role);
      console.log('  状态:', updatedAdmin.status);
    }

  } catch (error) {
    console.error('更新企业管理员账号时出错:', error);
    process.exit(1);
  } finally {
    await sequelize.close();
    console.log('\n数据库连接已关闭。');
  }
}

// 执行更新
console.log('========================================');
console.log('开始更新企业管理员账号...');
console.log('========================================\n');

updateEnterpriseAdmin();
