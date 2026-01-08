const bcrypt = require('bcryptjs');

// 要生成哈希的密码
const password = 'Admin@123';

// 生成哈希
async function generateHash() {
  try {
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    console.log('Generated password hash:', hashedPassword);
  } catch (error) {
    console.error('Error generating hash:', error);
  }
}

generateHash();