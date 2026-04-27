const axios = require('axios');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '.env') });

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3000/api';

async function testCourseAPI() {
  console.log('=== 测试课程 API ===\n');
  
  const courseId = 'a12e2e6e-8b05-432e-ae24-82a2e22ae7c8';
  
  try {
    console.log(`请求: GET ${API_BASE_URL}/courses/${courseId}`);
    console.log('');
    
    // 注意：这里需要认证，实际测试需要有效的 token
    console.log('⚠️ 注意：以下测试需要有效的认证 token');
    console.log('');
    
    // 直接使用数据库查询来验证
    const { Sequelize } = require('sequelize');
    const sequelize = new Sequelize(
      process.env.DB_NAME || 'smarttrain',
      process.env.DB_USER || 'postgres',
      process.env.DB_PASSWORD || 'postgres',
      {
        host: process.env.DB_HOST || 'localhost',
        port: process.env.DB_PORT || 5432,
        dialect: 'postgres',
        logging: false
      }
    );
    
    await sequelize.authenticate();
    
    const [courses] = await sequelize.query(
      `SELECT * FROM courses WHERE id = '${courseId}'`
    );
    
    if (courses.length > 0) {
      const course = courses[0];
      console.log('数据库中的课程数据:');
      console.log(`  ID: ${course.id}`);
      console.log(`  Title: ${course.title}`);
      console.log(`  KS Folder ID: ${course.ks_folder_id}`);
      console.log('');
      console.log('所有字段:');
      Object.keys(course).forEach(key => {
        console.log(`  ${key}: ${course[key]}`);
      });
    } else {
      console.log('❌ 未找到课程');
    }
    
    await sequelize.close();
    
  } catch (error) {
    console.error('❌ 测试失败:', error.message);
  }
}

testCourseAPI().then(() => process.exit(0)).catch(e => {
  console.error(e);
  process.exit(1);
});
