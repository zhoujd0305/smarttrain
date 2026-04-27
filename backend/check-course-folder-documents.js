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
async function listFolderContents(folderId, indent = '') {
  try {
    const response = await axiosInstance.get(`/v1/folders/${folderId}/contents`);

    if (response.data && Array.isArray(response.data.items)) {
      const folders = response.data.items.filter(item => item.part_type === 'FOLDER');
      const documents = response.data.items.filter(item => item.part_type === 'DOCUMENT');

      if (folders.length > 0) {
        console.log(`${indent}📁 子文件夹 (${folders.length} 个):`);
        folders.forEach((folder) => {
          console.log(`${indent}   - ${folder.name} (${folder.path_part_id})`);
        });
      }

      if (documents.length > 0) {
        console.log(`${indent}📄 文档 (${documents.length} 个):`);
        documents.forEach((doc, index) => {
          console.log(`${indent}   [${index + 1}] ${doc.name}`);
          console.log(`${indent}       ID: ${doc.id}`);
          if (doc.active_version) {
            const status = doc.active_version.metadata?.pipeline_state?.status || '未知';
            const pageCount = doc.active_version.metadata?.page_count || 'N/A';
            console.log(`${indent}       状态: ${status}`);
            console.log(`${indent}       页数: ${pageCount}`);
          }
        });
      }

      if (folders.length === 0 && documents.length === 0) {
        console.log(`${indent}(空文件夹)`);
      }

      return { folders, documents };
    }
    return { folders: [], documents: [] };
  } catch (error) {
    console.error(`${indent}获取文件夹内容失败:`, error.message);
    return { folders: [], documents: [] };
  }
}

/**
 * 主函数：检查课程文件夹中的文档
 */
async function checkCourseFolderDocuments() {
  console.log('=== 检查课程文件夹文档 ===\n');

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
    console.log(`  KS Folder ID (path_part_id): ${course.ksFolderId || '未设置'}`);
    console.log('');

    if (!course.ksFolderId) {
      console.log('❌ 课程没有设置 KS Folder ID');
      return;
    }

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
    const sharedContents = await axiosInstance.get(`/v1/folders/${sharedFolder.id}/contents`);
    const trainingFolder = sharedContents.data?.items?.find(
      item => item.part_type === 'FOLDER' && item.name === '培训课程'
    );

    if (!trainingFolder) {
      console.log('❌ 未找到培训课程文件夹');
      return;
    }

    console.log(`✅ 找到培训课程文件夹: ${trainingFolder.name}`);
    console.log(`   Folder ID: ${trainingFolder.id}`);
    console.log(`   Path Part ID: ${trainingFolder.path_part_id}\n`);

    // 获取培训课程文件夹内容
    console.log('培训课程文件夹下的所有课程:');
    const trainingContents = await axiosInstance.get(`/v1/folders/${trainingFolder.id}/contents`);
    const courseFolders = trainingContents.data?.items?.filter(item => item.part_type === 'FOLDER') || [];
    
    console.log(`共有 ${courseFolders.length} 个课程文件夹:\n`);
    courseFolders.forEach((folder, index) => {
      console.log(`  [${index + 1}] ${folder.name}`);
      console.log(`      Path Part ID: ${folder.path_part_id}`);
    });
    console.log('');

    // 查找目标课程文件夹
    const targetFolder = courseFolders.find(f => f.path_part_id === course.ksFolderId);

    if (!targetFolder) {
      console.log(`❌ 在培训课程文件夹中未找到目标课程文件夹`);
      console.log(`   目标 Path Part ID: ${course.ksFolderId}`);
      return;
    }

    console.log(`✅ 找到目标课程文件夹:`);
    console.log(`   名称: ${targetFolder.name}`);
    console.log(`   Folder ID: ${targetFolder.id}`);
    console.log(`   Path Part ID: ${targetFolder.path_part_id}\n`);

    // 列出课程文件夹内容
    console.log('课程文件夹内容:');
    const contents = await listFolderContents(targetFolder.id, '  ');

    // 总结
    console.log('\n' + '='.repeat(50));
    console.log('检查结果总结:');
    console.log(`  子文件夹数量: ${contents.folders.length}`);
    console.log(`  文档数量: ${contents.documents.length}`);

    if (contents.documents.length > 0) {
      const readyDocs = contents.documents.filter(doc =>
        doc.active_version?.metadata?.pipeline_state?.status === 'ready'
      );
      const processingDocs = contents.documents.filter(doc =>
        doc.active_version?.metadata?.pipeline_state?.status === 'processing'
      );
      const errorDocs = contents.documents.filter(doc =>
        doc.active_version?.metadata?.pipeline_state?.status === 'error'
      );

      console.log(`    - 就绪文档: ${readyDocs.length}`);
      console.log(`    - 处理中文档: ${processingDocs.length}`);
      console.log(`    - 错误文档: ${errorDocs.length}`);
    }
    console.log('='.repeat(50));

  } catch (error) {
    console.error('检查失败:', error.message);
    if (error.response) {
      console.error('响应状态:', error.response.status);
      console.error('响应数据:', error.response.data);
    }
  } finally {
    await sequelize.close();
  }
}

// 执行检查
checkCourseFolderDocuments().then(() => {
  process.exit(0);
}).catch((error) => {
  console.error('脚本执行失败:', error);
  process.exit(1);
});
