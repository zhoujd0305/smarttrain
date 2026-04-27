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
 * 列出文件夹内容（支持分页）
 */
async function listFolderContents(folderId, cursor = null) {
  try {
    const params = cursor ? { cursor } : {};
    const response = await axiosInstance.get(`/v1/folders/${folderId}/contents`, { params });
    if (response.data && Array.isArray(response.data.items)) {
      return {
        items: response.data.items,
        nextCursor: response.data.next_cursor || null
      };
    }
    return { items: [], nextCursor: null };
  } catch (error) {
    console.error(`获取文件夹内容失败:`, error.message);
    return { items: [], nextCursor: null };
  }
}

/**
 * 获取所有文件夹内容（处理分页）
 */
async function getAllFolderContents(folderId) {
  let allItems = [];
  let cursor = null;
  let page = 1;

  do {
    console.log(`  正在获取第 ${page} 页内容...`);
    const result = await listFolderContents(folderId, cursor);
    allItems = allItems.concat(result.items);
    cursor = result.nextCursor;
    page++;
    
    if (cursor) {
      console.log(`  发现更多内容，继续获取...`);
    }
  } while (cursor);

  return allItems;
}

/**
 * 主函数：查找并更新课程的 ksFolderId
 */
async function updateCourseKSFolderId() {
  console.log('=== 更新课程 KS Folder ID ===\n');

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

    // 获取根文件夹列表
    console.log('正在获取根文件夹列表...');
    const rootResponse = await axiosInstance.get('/v1/folders');

    if (!rootResponse.data || !Array.isArray(rootResponse.data.items)) {
      console.log('❌ 无法获取根文件夹列表');
      return;
    }

    // 找到 shared 文件夹
    const sharedFolder = rootResponse.data.items.find(f => f.name === 'shared');
    if (!sharedFolder) {
      console.log('❌ 未找到 shared 文件夹');
      return;
    }

    console.log(`✅ 找到 shared 文件夹\n`);

    // 获取 shared 文件夹内容，找到培训课程文件夹
    const sharedResult = await listFolderContents(sharedFolder.id);
    const trainingFolder = sharedResult.items.find(
      item => item.part_type === 'FOLDER' && item.name === '培训课程'
    );

    if (!trainingFolder) {
      console.log('❌ 未找到培训课程文件夹');
      return;
    }

    console.log(`✅ 找到培训课程文件夹: ${trainingFolder.name}`);
    console.log(`   Folder ID: ${trainingFolder.id}`);
    console.log(`   正在获取所有课程文件夹（包括分页）...\n`);

    // 获取培训课程文件夹下的所有内容（处理分页）
    const allTrainingContents = await getAllFolderContents(trainingFolder.id);
    const courseFolders = allTrainingContents.filter(item => item.part_type === 'FOLDER');

    console.log(`\n✅ 共找到 ${courseFolders.length} 个课程文件夹\n`);

    // 查找名为 "新员工入职培训-1" 的文件夹
    const targetFolder = courseFolders.find(f => f.name.trim() === '新员工入职培训-1');

    if (!targetFolder) {
      console.log('❌ 未找到名为 "新员工入职培训-1" 的文件夹');
      console.log('\n现有的课程文件夹名称列表:');
      courseFolders.forEach((folder, index) => {
        const nameHex = Buffer.from(folder.name).toString('hex');
        console.log(`  [${index + 1}] "${folder.name}"`);
        console.log(`      path_part_id: ${folder.path_part_id}`);
        console.log(`      名称长度: ${folder.name.length} 字符`);
      });
      
      // 尝试模糊匹配
      console.log('\n尝试模糊匹配...');
      const similarFolders = courseFolders.filter(f => 
        f.name.includes('新员工') || f.name.includes('入职') || f.name.includes('培训')
      );
      
      if (similarFolders.length > 0) {
        console.log('找到可能相关的文件夹:');
        similarFolders.forEach((folder, index) => {
          console.log(`  [${index + 1}] "${folder.name}" (path_part_id: ${folder.path_part_id})`);
        });
      }
      
      return;
    }

    console.log('✅ 找到目标文件夹:');
    console.log(`   名称: "${targetFolder.name}"`);
    console.log(`   Folder ID: ${targetFolder.id}`);
    console.log(`   Path Part ID: ${targetFolder.path_part_id}`);
    console.log('');

    // 检查是否需要更新
    if (course.ksFolderId === targetFolder.path_part_id) {
      console.log('✅ 数据库中的 ksFolderId 已经是正确的，无需更新');
      return;
    }

    // 更新数据库
    console.log('正在更新数据库...');
    console.log(`  旧值: ${course.ksFolderId || 'null'}`);
    console.log(`  新值: ${targetFolder.path_part_id}`);
    console.log('');

    await course.update({ ksFolderId: targetFolder.path_part_id });

    console.log('✅ 数据库更新成功！');
    console.log('\n更新后的课程信息:');
    console.log(`  名称: ${course.title}`);
    console.log(`  ID: ${course.id}`);
    console.log(`  KS Folder ID: ${targetFolder.path_part_id}`);

    // 显示文件夹内容
    console.log('\n文件夹内容:');
    const folderResult = await listFolderContents(targetFolder.id);
    const documents = folderResult.items.filter(item => item.part_type === 'DOCUMENT');
    const subFolders = folderResult.items.filter(item => item.part_type === 'FOLDER');

    if (subFolders.length > 0) {
      console.log(`  📁 子文件夹: ${subFolders.length} 个`);
      subFolders.forEach(f => console.log(`     - ${f.name}`));
    }

    if (documents.length > 0) {
      console.log(`  📄 文档: ${documents.length} 个`);
      documents.forEach((doc, index) => {
        console.log(`     [${index + 1}] ${doc.name}`);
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
