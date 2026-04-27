const axios = require('axios');
const dotenv = require('dotenv');
const path = require('path');
const { Sequelize, DataTypes } = require('sequelize');

// 加载环境变量
dotenv.config({ path: path.resolve(__dirname, '.env') });

// KnowledgeStack API 配置
const NEW_KS_BASE_URL = "https://ks2.newbund31.com:58000";
const API_KEY = "sk-user-23afc3391038e0e68abeb4ee776df2c044f81c053164160988427c64c071e1fb";

// 创建 axios 实例
const axiosInstance = axios.create({
  baseURL: NEW_KS_BASE_URL,
  headers: {
    'Authorization': `Bearer ${API_KEY}`,
    'Content-Type': 'application/json'
  },
  timeout: 60000
});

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

/**
 * 列出文件夹内容
 */
async function listFolderContents(folderId) {
  try {
    const response = await axiosInstance.get(`/v1/folders/${folderId}/contents`);
    if (response.data && Array.isArray(response.data.items)) {
      return response.data.items;
    }
    return [];
  } catch (error) {
    console.error(`获取文件夹内容失败:`, error.message);
    return [];
  }
}

/**
 * 主函数：更新课程的 ksFolderId
 */
async function updateCourseKSFolderId() {
  console.log('=== 更新课程 KS Folder ID ===\n');

  // 从提供的信息中提取的 path_part_id
  // 文档路径: /shared/培训课程/新员工入职培训-1/前滩31员工行为规范及规章制度.pdf/v0
  // 父路径 ID (即新员工入职培训-1 文件夹的 path_part_id): 019d2314-19e0-757d-a64e-dcd63dfe599f
  const CORRECT_KS_FOLDER_ID = '019d2314-19e0-757d-a64e-dcd63dfe599f';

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
      return;
    }

    console.log('课程信息:');
    console.log(`  名称: ${course.title}`);
    console.log(`  ID: ${course.id}`);
    console.log(`  当前 KS Folder ID: ${course.ksFolderId || '未设置'}`);
    console.log('');

    console.log('从提供的信息分析:');
    console.log(`  文档路径: /shared/培训课程/新员工入职培训-1/前滩31员工行为规范及规章制度.pdf/v0`);
    console.log(`  正确的 KS Folder ID: ${CORRECT_KS_FOLDER_ID}`);
    console.log('');

    // 检查是否需要更新
    if (course.ksFolderId === CORRECT_KS_FOLDER_ID) {
      console.log('✅ 数据库中的 ksFolderId 已经是正确的，无需更新');
      
      // 仍然验证文件夹内容
      console.log('\n正在验证文件夹内容...');
      const folderContents = await listFolderContents(CORRECT_KS_FOLDER_ID);
      const documents = folderContents.filter(item => item.part_type === 'DOCUMENT');
      console.log(`  📄 找到 ${documents.length} 个文档`);
      documents.forEach((doc, index) => {
        console.log(`     [${index + 1}] ${doc.name}`);
      });
      
      return;
    }

    // 更新数据库
    console.log('正在更新数据库...');
    console.log(`  旧值: ${course.ksFolderId || 'null'}`);
    console.log(`  新值: ${CORRECT_KS_FOLDER_ID}`);
    console.log('');

    await course.update({ ksFolderId: CORRECT_KS_FOLDER_ID });

    console.log('✅ 数据库更新成功！');
    console.log('\n更新后的课程信息:');
    console.log(`  名称: ${course.title}`);
    console.log(`  ID: ${course.id}`);
    console.log(`  KS Folder ID: ${CORRECT_KS_FOLDER_ID}`);

    // 验证并显示文件夹内容
    console.log('\n正在验证文件夹内容...');
    const folderContents = await listFolderContents(CORRECT_KS_FOLDER_ID);
    const documents = folderContents.filter(item => item.part_type === 'DOCUMENT');
    const subFolders = folderContents.filter(item => item.part_type === 'FOLDER');

    console.log(`\n文件夹内容:`);
    if (subFolders.length > 0) {
      console.log(`  📁 子文件夹: ${subFolders.length} 个`);
      subFolders.forEach(f => console.log(`     - ${f.name}`));
    }

    if (documents.length > 0) {
      console.log(`  📄 文档: ${documents.length} 个`);
      documents.forEach((doc, index) => {
        console.log(`     [${index + 1}] ${doc.name}`);
        if (doc.active_version) {
          const status = doc.active_version.metadata?.pipeline_state?.status || '未知';
          console.log(`         状态: ${status}`);
        }
      });
    }

    if (subFolders.length === 0 && documents.length === 0) {
      console.log('  (空文件夹)');
    }

  } catch (error) {
    console.error('❌ 操作失败:', error.message);
    if (error.response) {
      console.error('响应状态:', error.response.status);
      console.error('响应数据:', error.response.data);
    }
  } finally {
    await sequelize.close();
  }
}

// 执行更新
updateCourseKSFolderId().then(() => {
  process.exit(0);
}).catch((error) => {
  console.error('脚本执行失败:', error);
  process.exit(1);
});
