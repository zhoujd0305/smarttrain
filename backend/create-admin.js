const { Sequelize, DataTypes } = require('sequelize');
const bcrypt = require('bcryptjs');

// 创建sequelize实例
const sequelize = new Sequelize({
  database: 'smarttrain',
  username: 'postgres',
  password: 'qiantan31@666',
  host: 'localhost',
  port: 5432,
  dialect: 'postgres',
  logging: console.log
});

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
    validate: {
      isEmail: true,
    },
  },
  password: {
    type: DataTypes.STRING(255),
    allowNull: false,
  },
  avatar: {
    type: DataTypes.STRING(255),
    allowNull: false,
    defaultValue: 'https://via.placeholder.com/150',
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
  last_active: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  created_at: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: Sequelize.fn('now'),
  },
  updated_at: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: Sequelize.fn('now'),
  },
}, {
  tableName: 'users',
  timestamps: true,
  underscored: true,
});

// 创建管理员用户
async function createAdminUser() {
  try {
    // 连接到数据库
    await sequelize.authenticate();
    console.log('Connection has been established successfully.');

    // 删除现有用户（如果存在）
    await User.destroy({ where: { email: 'admin@newbund31.com' } });
    console.log('Deleted existing admin user (if any)');

    // 生成密码哈希
    const password = 'Admin@newbund31';
    const hashedPassword = await bcrypt.hash(password, 10);
    console.log('Generated password hash:', hashedPassword);

    // 创建新的管理员用户
    const user = await User.create({
      name: '系统管理员',
      email: 'admin@newbund31.com',
      password: hashedPassword,
      department: '人事行政部',
      role: 'ENTERPRISE_ADMIN',
      status: 'active',
      avatar: 'https://via.placeholder.com/150',
    });

    console.log('Admin user created successfully!');
    console.log('User ID:', user.id);
    console.log('Email:', user.email);
    console.log('Password:', password);

    // 测试密码验证
    const isPasswordValid = await bcrypt.compare(password, user.password);
    console.log('Password validation:', isPasswordValid ? 'PASSED' : 'FAILED');
  } catch (error) {
    console.error('Error creating admin user:', error);
  } finally {
    // 关闭数据库连接
    await sequelize.close();
    console.log('Database connection closed.');
  }
}

// 执行创建管理员用户
createAdminUser();