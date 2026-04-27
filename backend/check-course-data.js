const { Sequelize, DataTypes } = require('sequelize');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '.env') });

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

async function checkCourseData() {
  try {
    await sequelize.authenticate();
    console.log('✅ 数据库连接成功\n');

    const [courses] = await sequelize.query(
      `SELECT id, title, ks_folder_id FROM courses WHERE title LIKE '%新员工入职培训%'`
    );

    console.log('找到的课程:');
    courses.forEach(course => {
      console.log(`  ID: ${course.id}`);
      console.log(`  Title: ${course.title}`);
      console.log(`  KS Folder ID: ${course.ks_folder_id}`);
      console.log('');
    });

  } catch (error) {
    console.error('❌ 查询失败:', error.message);
  } finally {
    await sequelize.close();
  }
}

checkCourseData().then(() => process.exit(0)).catch(e => {
  console.error(e);
  process.exit(1);
});
