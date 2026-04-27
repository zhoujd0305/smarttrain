const axios = require('axios');
const dotenv = require('dotenv');
const path = require('path');
const { Sequelize, DataTypes } = require('sequelize');
const readline = require('readline');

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

// 创建 readline 接口
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function question(query) {
  return new Promise(resolve => rl.question(query, resolve));
}

/**
 * 主函数：手动更新课程的 ksFolderId
 */
async function updateCourseKSFolderIdManual() {
  console.log('=== 手动更新课程 KS Folder ID ===\n');

  try {
    // 连接数据库
    await sequelize.authenticate();
    console.log('✅ 数据库连接成功\n');

    // 从数据库获取课程信息
    const course = await Course.findOne({
      where: { title: '新员工入职培训-1' }
    });

    if (!course) {
      console.log('❌ 未在数据库中找到课程: 新员工入职培训-1');
      rl.close();
      return;
    }

    console.log('课程信息:');
    console.log(`  名称: ${course.title}`);
    console.log(`  ID: ${course.id}`);
    console.log(`  当前 KS Folder ID: ${course.ksFolderId || '未设置'}`);
    console.log('');

    console.log('说明:');
    console.log('API 查询只返回了 20 个课程文件夹，但 "新员工入职培训-1" 不在其中。');
    console.log('根据截图，该文件夹确实存在。\n');

    console.log('请选择操作:');
    console.log('1. 使用 "新员工入职培训-2" 的 path_part_id (可能是同一文件夹)');
    console.log('2. 手动输入正确的 path_part_id');
    console.log('3. 从 KnowledgeStack 网页界面复制 path_part_id');
    console.log('4. 退出\n');

    const choice = await question('请输入选项 (1-4): ');

    let newKsFolderId = null;

    switch (choice.trim()) {
      case '1':
        // 使用新员工入职培训-2 的 ID
        newKsFolderId = '019d2313-0c8e-7a53-b92b-044fed661807';
        console.log(`\n将使用 "新员工入职培训-2" 的 path_part_id: ${newKsFolderId}`);
        break;
      
      case '2':
        newKsFolderId = await question('\n请输入正确的 path_part_id: ');
        newKsFolderId = newKsFolderId.trim();
        break;
      
      case '3':
        console.log('\n请按照以下步骤获取 path_part_id:');
        console.log('1. 打开 KnowledgeStack 网页界面');
        console.log('2. 导航到 shared > 培训课程 > 新员工入职培训-1');
        console.log('3. 在浏览器地址栏或开发者工具中找到该文件夹的 path_part_id');
        console.log('4. 复制该 ID 并粘贴到这里\n');
        newKsFolderId = await question('请输入复制的 path_part_id: ');
        newKsFolderId = newKsFolderId.trim();
        break;
      
      case '4':
        console.log('\n已退出，未进行任何更改。');
        rl.close();
        await sequelize.close();
        return;
      
      default:
        console.log('\n❌ 无效选项，已退出。');
        rl.close();
        await sequelize.close();
        return;
    }

    if (!newKsFolderId) {
      console.log('\n❌ 未提供有效的 path_part_id');
      rl.close();
      await sequelize.close();
      return;
    }

    // 验证 UUID 格式
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(newKsFolderId)) {
      console.log('\n❌ 提供的 path_part_id 格式不正确，应为 UUID 格式');
      rl.close();
      await sequelize.close();
      return;
    }

    // 检查是否需要更新
    if (course.ksFolderId === newKsFolderId) {
      console.log('\n✅ 数据库中的 ksFolderId 已经是该值，无需更新');
      rl.close();
      await sequelize.close();
      return;
    }

    // 确认更新
    console.log('\n准备更新数据库:');
    console.log(`  课程: ${course.title}`);
    console.log(`  旧值: ${course.ksFolderId || 'null'}`);
    console.log(`  新值: ${newKsFolderId}`);
    
    const confirm = await question('\n确认更新? (yes/no): ');
    
    if (confirm.trim().toLowerCase() !== 'yes' && confirm.trim().toLowerCase() !== 'y') {
      console.log('\n已取消更新。');
      rl.close();
      await sequelize.close();
      return;
    }

    // 更新数据库
    await course.update({ ksFolderId: newKsFolderId });

    console.log('\n✅ 数据库更新成功！');
    console.log('\n更新后的课程信息:');
    console.log(`  名称: ${course.title}`);
    console.log(`  ID: ${course.id}`);
    console.log(`  KS Folder ID: ${newKsFolderId}`);

  } catch (error) {
    console.error('❌ 操作失败:', error.message);
  } finally {
    rl.close();
    await sequelize.close();
  }
}

// 执行更新
updateCourseKSFolderIdManual().then(() => {
  process.exit(0);
}).catch((error) => {
  console.error('脚本执行失败:', error);
  process.exit(1);
});
