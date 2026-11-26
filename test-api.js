const jwt = require('jsonwebtoken');

// 使用.env中的JWT_SECRET
const JWT_SECRET = 'your_jwt_secret_key';

// 为管理员用户生成token
const adminUser = {
  id: 'ce171724-9692-4e3d-a920-193c12fc390b', // admin@newbund31.com
  email: 'admin@newbund31.com',
  name: '系统管理员',
  role: 'ENTERPRISE_ADMIN'
};

const token = jwt.sign(adminUser, JWT_SECRET, { expiresIn: '7d' });
console.log(token);
