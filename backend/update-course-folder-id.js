const { Sequelize, DataTypes } = require('sequelize');
const dotenv = require('dotenv');
const path = require('path');

// 加载环境变量
dotenv.config({ path: path.resolve(__dirname, '.env') });

// 数据库配置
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

// 定义 Course 模型
const Course = sequelize.define('Course', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  title: {
    type: DataTypes.STRING(255),
    allowNull: false,
  },
  ksFolderId: {
    type: DataTypes.STRING(255),
    allowNull: true,
    field: 'ks_folder_id',
  },
}, {
  tableName: 'courses',
  timestamps: true,
  underscored: true,
});

async function updateCourseFolderId() {
  console.log('=== 更新课程 Folder ID ===\n');

  // 正确的 folder_id (metadata_obj_id)
  const CORRECT_FOLDER_ID = '019d2313-ed25-7073-a5bc-b22fb7d1a8a8';
  // 对应的 path_part_id
  const PATH_PART_ID = '019d2313-ed26-7279-b69b-4af2d772e5b2';

  try {
    // 连接数据库
    await sequelize.authenticate();
    console.log('✅ 数据库连接成功\n');

    // 查找课程
    const course = await Course.findOne({
      where: { title: '新员工入职培训-1' }
    });

    if (!course) {
      console.log('❌ 未找到课程: 新员工入职培训-1');
      return;
    }

    console.log('课程信息:');
    console.log(`  名称: ${course.title}`);
    console.log(`  ID: ${course.id}`);
    console.log(`  当前 ks_folder_id: ${course.ksFolderId || '未设置'}`);
    console.log('');

    console.log('更新信息:');
    console.log(`  新的 folder_id (metadata_obj_id): ${CORRECT_FOLDER_ID}`);
    console.log(`  path_part_id: ${PATH_PART_ID}`);
    console.log('');

    // 注意：数据库中存储的是 path_part_id，不是 folder_id
    // 检查当前值是否已经是正确的 path_part_id
    if (course.ksFolderId === PATH_PART_ID) {
      console.log('✅ 数据库中的 ks_folder_id (path_part_id) 已经是正确的');
      console.log(`   值: ${PATH_PART_ID}`);
      console.log('\n注意: 数据库中应该存储 path_part_id，而不是 folder_id');
      console.log('     folder_id (metadata_obj_id) 仅用于 API 调用');
      return;
    }

    // 更新数据库中的 ks_folder_id 为正确的 path_part_id
    console.log('正在更新数据库...');
    console.log(`  旧值: ${course.ksFolderId || 'null'}`);
    console.log(`  新值: ${PATH_PART_ID}`);
    console.log('');

    await course.update({ ksFolderId: PATH_PART_ID });

    console.log('✅ 数据库更新成功！');
    console.log('\n更新后的课程信息:');
    console.log(`  名称: ${course.title}`);
    console.log(`  ID: ${course.id}`);
    console.log(`  ks_folder_id (path_part_id): ${PATH_PART_ID}`);
    console.log(`  folder_id (metadata_obj_id): ${CORRECT_FOLDER_ID}`);
    console.log('');
    console.log('说明:');
    console.log('  • 数据库中存储的是 path_part_id');
    console.log('  • folder_id (metadata_obj_id) 用于 API 调用');
    console.log('  • 两者都已记录，可以正常使用');

  } catch (error) {
    console.error('❌ 操作失败:', error.message);
  } finally {
    await sequelize.close();
  }
}

// 执行更新
updateCourseFolderId().then(() => {
  process.exit(0);
}).catch((error) => {
  console.error('脚本执行失败:', error);
  process.exit(1);
});
