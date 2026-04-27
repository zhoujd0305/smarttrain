const bcrypt = require('bcryptjs');
const User = require('./dist/models/User').default;
const sequelize = require('./dist/models/index').default;

// 测试登录功能
async function testLogin() {
  try {
    // 连接到数据库
    await sequelize.authenticate();
    console.log('Database connection established successfully.');

    // 查找用户
    const user = await User.findOne({ where: { email: 'admin@newbund31.com' } });
    if (!user) {
      console.log('User not found');
      return;
    }
    console.log('Found user:', user.email);
    console.log('Stored password hash:', user.password);

    // 测试密码验证
    const password = 'Admin@newbund31';
    const isPasswordValid = await bcrypt.compare(password, user.password);
    console.log('Password valid:', isPasswordValid);

    if (isPasswordValid) {
      console.log('Login successful!');
    } else {
      console.log('Login failed: Invalid password');
      // 尝试直接比较哈希
      const testHash = await bcrypt.hash(password, 10);
      console.log('Test hash for password:', testHash);
      console.log('Do they match exactly?', user.password === testHash);
    }
  } catch (error) {
    console.error('Error during login test:', error);
  } finally {
    await sequelize.close();
  }
}

testLogin();