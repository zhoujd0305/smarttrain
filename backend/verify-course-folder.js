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
 * 列出文件夹内容（使用 path_part_id）
 */
async function listFolderContentsByPathPartId(pathPartId) {
  try {
    // 尝试使用 /v1/folders/{folder_id}/contents 端点
    // 但首先需要将 path_part_id 转换为 folder_id
    const response = await axiosInstance.get(`/v1/folders/${pathPartId}/contents`);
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
 * 通过 path_part_id 获取 folder 详情
 */
async function getFolderByPathPartId(pathPartId) {
  try {
    // 尝试不同的端点
    console.log(`尝试获取文件夹信息 (path_part_id: ${pathPartId})...`);
    
    // 方法1: 直接尝试获取文件夹内容
    try {
      const response = await axiosInstance.get(`/v1/folders/${pathPartId}`);
      console.log('✅ 成功获取文件夹信息 (直接访问)');
      return response.data;
    } catch (e) {
      console.log(`  直接访问失败: ${e.message}`);
    }
    
    // 方法2: 从父文件夹查找
    const rootResponse = await axiosInstance.get('/v1/folders');
    if (rootResponse.data && Array.isArray(rootResponse.data.items)) {
      const sharedFolder = rootResponse.data.items.find(f => f.name === 'shared');
      if (sharedFolder) {
        const sharedContents = await axiosInstance.get(`/v1/folders/${sharedFolder.id}/contents`);
        const trainingFolder = sharedContents.data?.items?.find(
          item => item.part_type === 'FOLDER' && item.name === '培训课程'
        );
        
        if (trainingFolder) {
          const trainingContents = await axiosInstance.get(`/v1/folders/${trainingFolder.id}/contents`);
          const targetFolder = trainingContents.data?.items?.find(
            item => item.part_type === 'FOLDER' && item.path_part_id === pathPartId
          );
          
          if (targetFolder) {
            console.log('✅ 成功找到文件夹 (通过父文件夹遍历)');
            return targetFolder;
          }
        }
      }
    }
    
    return null;
  } catch (error) {
    console.error(`获取文件夹信息失败:`, error.message);
    return null;
  }
}

/**
 * 主函数：验证课程文件夹
 */
async function verifyCourseFolder() {
  console.log('=== 验证课程文件夹 ===\n');

  // 正确的 path_part_id
  const CORRECT_KS_FOLDER_ID = '019d2313-ed26-7279-b69b-4af2d772e5b2';
  // 对应的 folder_id (metadata_obj_id)
  const FOLDER_ID = '019d2313-ed25-7073-a5bc-b22fb7d1a8a8';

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

    console.log('提供的信息:');
    console.log(`  Path Part ID: ${CORRECT_KS_FOLDER_ID}`);
    console.log(`  Folder ID: ${FOLDER_ID}`);
    console.log(`  文件夹名称: 新员工入职培训-1`);
    console.log(`  路径: /shared/培训课程/新员工入职培训-1`);
    console.log('');

    // 检查是否匹配
    if (course.ksFolderId === CORRECT_KS_FOLDER_ID) {
      console.log('✅ 数据库中的 ksFolderId 是正确的！\n');
    } else {
      console.log('⚠️ 数据库中的 ksFolderId 与提供的信息不匹配\n');
      console.log('正在更新数据库...');
      await course.update({ ksFolderId: CORRECT_KS_FOLDER_ID });
      console.log('✅ 数据库更新成功！\n');
    }

    // 获取文件夹信息
    console.log('正在获取文件夹信息...');
    const folderInfo = await getFolderByPathPartId(CORRECT_KS_FOLDER_ID);
    
    if (folderInfo) {
      console.log('\n✅ 文件夹信息:');
      console.log(`   名称: ${folderInfo.name}`);
      console.log(`   ID: ${folderInfo.id}`);
      console.log(`   Path Part ID: ${folderInfo.path_part_id}`);
    }

    // 尝试使用 folder_id 获取内容
    console.log('\n尝试使用 Folder ID 获取内容...');
    try {
      const response = await axiosInstance.get(`/v1/folders/${FOLDER_ID}/contents`);
      if (response.data && Array.isArray(response.data.items)) {
        const folderContents = response.data.items;
        const documents = folderContents.filter(item => item.part_type === 'DOCUMENT');
        const subFolders = folderContents.filter(item => item.part_type === 'FOLDER');

        console.log(`\n✅ 成功获取文件夹内容:\n`);

        if (subFolders.length > 0) {
          console.log(`📁 子文件夹 (${subFolders.length} 个):`);
          subFolders.forEach(f => console.log(`   - ${f.name}`));
          console.log('');
        }

        if (documents.length > 0) {
          console.log(`📄 文档 (${documents.length} 个):`);
          documents.forEach((doc, index) => {
            console.log(`   [${index + 1}] ${doc.name}`);
            if (doc.active_version) {
              const status = doc.active_version.metadata?.pipeline_state?.status || '未知';
              const pageCount = doc.active_version.metadata?.page_count || 'N/A';
              console.log(`       状态: ${status}, 页数: ${pageCount}`);
            }
          });
        }

        console.log('\n' + '='.repeat(50));
        console.log('验证结果:');
        console.log(`  课程: ${course.title}`);
        console.log(`  KS Folder ID (path_part_id): ${CORRECT_KS_FOLDER_ID}`);
        console.log(`  Folder ID: ${FOLDER_ID}`);
        console.log(`  子文件夹: ${subFolders.length} 个`);
        console.log(`  文档: ${documents.length} 个`);
        console.log('='.repeat(50));
      }
    } catch (error) {
      console.log(`❌ 无法获取文件夹内容: ${error.message}`);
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

// 执行验证
verifyCourseFolder().then(() => {
  process.exit(0);
}).catch((error) => {
  console.error('脚本执行失败:', error);
  process.exit(1);
});
