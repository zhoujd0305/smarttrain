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
 * 使用新的搜索 API 查找文件夹
 */
async function searchFolderByName(name, limit = 10) {
  try {
    const response = await axiosInstance.get('/v1/folders/search', {
      params: {
        name_like: name,
        part_type: 'FOLDER',
        limit: limit
      }
    });

    if (response.data && Array.isArray(response.data.items)) {
      return response.data.items;
    }
    return [];
  } catch (error) {
    console.error('搜索文件夹失败:', error.message);
    return [];
  }
}

/**
 * 使用 folder_id 获取文件夹内容
 */
async function listFolderContentsById(folderId) {
  try {
    const response = await axiosInstance.get(`/v1/folders/${folderId}/contents`);
    if (response.data && Array.isArray(response.data.items)) {
      return response.data.items;
    }
    return [];
  } catch (error) {
    console.error(`获取文件夹内容失败:`, error.message);
    if (error.response) {
      console.error(`  状态码: ${error.response.status}`);
    }
    return [];
  }
}

/**
 * 使用 path_part_id 获取文件夹内容（旧方式）
 */
async function listFolderContentsByPathPartId(pathPartId) {
  try {
    // 步骤1: 获取根文件夹
    const rootResponse = await axiosInstance.get('/v1/folders');
    if (!rootResponse.data || !Array.isArray(rootResponse.data.items)) {
      return [];
    }

    // 步骤2: 找到 shared 文件夹
    const sharedFolder = rootResponse.data.items.find(f => f.name === 'shared');
    if (!sharedFolder) {
      console.log('未找到 shared 文件夹');
      return [];
    }

    // 步骤3: 获取 shared 内容，找到培训课程文件夹
    const sharedContents = await axiosInstance.get(`/v1/folders/${sharedFolder.id}/contents`);
    const trainingFolder = sharedContents.data?.items?.find(
      item => item.part_type === 'FOLDER' && item.name === '培训课程'
    );

    if (!trainingFolder) {
      console.log('未找到培训课程文件夹');
      return [];
    }

    // 步骤4: 获取培训课程文件夹内容
    const trainingContents = await axiosInstance.get(`/v1/folders/${trainingFolder.id}/contents`);
    
    // 步骤5: 在培训课程文件夹中查找目标文件夹
    const targetFolder = trainingContents.data?.items?.find(
      item => item.part_type === 'FOLDER' && item.path_part_id === pathPartId
    );

    if (!targetFolder) {
      console.log(`未找到 path_part_id 为 ${pathPartId} 的文件夹`);
      console.log(`培训课程文件夹下有 ${trainingContents.data?.items?.filter(i => i.part_type === 'FOLDER').length || 0} 个文件夹`);
      return [];
    }

    // 步骤6: 获取目标文件夹内容
    const targetContents = await axiosInstance.get(`/v1/folders/${targetFolder.id}/contents`);
    return targetContents.data?.items || [];
  } catch (error) {
    console.error('获取文件夹内容失败:', error.message);
    return [];
  }
}

/**
 * 主函数：调试课程文档问题
 */
async function debugCourseDocuments() {
  console.log('=== 调试课程文档问题 ===\n');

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

    console.log('='.repeat(60));
    console.log('数据库中的课程信息');
    console.log('='.repeat(60));
    console.log(`课程名称: ${course.title}`);
    console.log(`课程ID: ${course.id}`);
    console.log(`ks_folder_id (path_part_id): ${course.ksFolderId || '未设置'}`);
    console.log('='.repeat(60));
    console.log('');

    // 方法1: 使用新的搜索 API 查找文件夹
    console.log('方法1: 使用搜索 API 查找文件夹');
    console.log('API: GET /v1/folders/search?name_like=新员工入职培训-1&part_type=FOLDER&limit=5');
    console.log('');

    const folders = await searchFolderByName('新员工入职培训-1', 5);

    if (folders.length === 0) {
      console.log('❌ 搜索 API 未找到文件夹\n');
    } else {
      console.log(`✅ 找到 ${folders.length} 个文件夹\n`);

      const targetFolder = folders.find(f => f.name === '新员工入职培训-1');

      if (targetFolder) {
        console.log('目标文件夹信息:');
        console.log(`  名称: ${targetFolder.name}`);
        console.log(`  folder_id: ${targetFolder.id}`);
        console.log(`  path_part_id: ${targetFolder.path_part_id}`);
        console.log(`  materialized_path: ${targetFolder.materialized_path}`);
        console.log('');

        // 验证 path_part_id 是否匹配
        if (targetFolder.path_part_id === course.ksFolderId) {
          console.log('✅ path_part_id 与数据库中的值匹配\n');
        } else {
          console.log('❌ path_part_id 不匹配!');
          console.log(`  数据库中的值: ${course.ksFolderId}`);
          console.log(`  API 返回的值: ${targetFolder.path_part_id}\n`);
        }

        // 使用 folder_id 获取内容
        console.log('使用 folder_id 获取文件夹内容:');
        console.log(`API: GET /v1/folders/${targetFolder.id}/contents`);
        console.log('');

        const contentsById = await listFolderContentsById(targetFolder.id);

        if (contentsById.length === 0) {
          console.log('❌ 文件夹为空\n');
        } else {
          const documents = contentsById.filter(item => item.part_type === 'DOCUMENT');
          console.log(`✅ 找到 ${contentsById.length} 个项目 (${documents.length} 个文档)\n`);
        }
      }
    }

    // 方法2: 使用旧的 path_part_id 方式获取内容
    if (course.ksFolderId) {
      console.log('='.repeat(60));
      console.log('方法2: 使用旧的 path_part_id 方式获取内容');
      console.log('='.repeat(60));
      console.log(`path_part_id: ${course.ksFolderId}`);
      console.log('');

      const contentsByPathPart = await listFolderContentsByPathPartId(course.ksFolderId);

      if (contentsByPathPart.length === 0) {
        console.log('❌ 未找到内容\n');
      } else {
        const documents = contentsByPathPart.filter(item => item.part_type === 'DOCUMENT');
        console.log(`✅ 找到 ${contentsByPathPart.length} 个项目 (${documents.length} 个文档)\n`);
      }
    }

    // 总结
    console.log('='.repeat(60));
    console.log('问题分析');
    console.log('='.repeat(60));

    // 再次使用搜索 API 确认
    const finalCheck = await searchFolderByName('新员工入职培训-1', 5);
    const finalFolder = finalCheck.find(f => f.name === '新员工入职培训-1');

    if (finalFolder) {
      const finalContents = await listFolderContentsById(finalFolder.id);
      const finalDocs = finalContents.filter(item => item.part_type === 'DOCUMENT');

      console.log(`文件夹名称: ${finalFolder.name}`);
      console.log(`folder_id: ${finalFolder.id}`);
      console.log(`path_part_id: ${finalFolder.path_part_id}`);
      console.log(`文档数量: ${finalDocs.length}`);
      console.log('');

      if (finalDocs.length > 0) {
        console.log('✅ API 可以正常获取文档');
        console.log('');
        console.log('可能的问题原因:');
        console.log('1. 前端文档选择器没有正确调用 API');
        console.log('2. 前端使用了错误的 folder_id 或 path_part_id');
        console.log('3. 前端 API 调用返回的数据没有正确渲染');
        console.log('4. 权限问题导致前端无法访问');
      } else {
        console.log('❌ API 返回的文件夹确实为空');
      }
    } else {
      console.log('❌ 无法找到文件夹');
    }

    console.log('='.repeat(60));

  } catch (error) {
    console.error('❌ 调试失败:', error.message);
    console.error(error.stack);
  } finally {
    await sequelize.close();
  }
}

// 执行调试
debugCourseDocuments().then(() => {
  process.exit(0);
}).catch((error) => {
  console.error('脚本执行失败:', error);
  process.exit(1);
});
