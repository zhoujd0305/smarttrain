const axios = require('axios');
const dotenv = require('dotenv');
const path = require('path');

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

/**
 * 获取文档详情
 */
async function getDocumentDetails(documentId) {
  try {
    const response = await axiosInstance.get(`/v1/documents/${documentId}`);
    return response.data;
  } catch (error) {
    console.error(`获取文档详情失败:`, error.message);
    return null;
  }
}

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
 * 主函数：通过文档查找文件夹
 */
async function findFolderByDocument() {
  console.log('=== 通过文档查找文件夹 ===\n');

  // 从提供的信息中提取的文档 ID
  const DOCUMENT_ID = '019d2314-19aa-7d42-82bc-1ae528748b5e';

  try {
    // 获取文档详情
    console.log(`正在获取文档 ${DOCUMENT_ID} 的详情...`);
    const docDetails = await getDocumentDetails(DOCUMENT_ID);

    if (!docDetails) {
      console.log('❌ 无法获取文档详情');
      return;
    }

    console.log('✅ 文档详情获取成功');
    console.log(`  文档名称: ${docDetails.name}`);
    console.log(`  文档 ID: ${docDetails.id}`);
    console.log(`  Path Part ID: ${docDetails.path_part_id}`);
    console.log(`  Parent Path ID: ${docDetails.parent_path_id}`);
    console.log(`  Materialized Path: ${docDetails.materialized_path}`);
    console.log('');

    // 解析路径
    // /shared/培训课程/新员工入职培训-1/前滩31员工行为规范及规章制度.pdf
    const pathParts = docDetails.materialized_path?.split('/') || [];
    console.log('路径解析:');
    pathParts.forEach((part, index) => {
      if (part) {
        console.log(`  [${index}] ${part}`);
      }
    });
    console.log('');

    // 获取父文件夹信息
    const parentPathId = docDetails.parent_path_id;
    console.log(`尝试获取父文件夹信息 (ID: ${parentPathId})...`);

    // 尝试通过 API 获取父路径信息
    try {
      // 尝试获取父路径的内容
      const parentContents = await listFolderContents(parentPathId);
      console.log(`✅ 成功获取父路径内容，包含 ${parentContents.length} 个项目`);

      // 显示父路径中的项目
      parentContents.forEach((item, index) => {
        console.log(`  [${index + 1}] ${item.part_type}: ${item.name}`);
        if (item.part_type === 'FOLDER') {
          console.log(`      Path Part ID: ${item.path_part_id}`);
        }
      });

      // 找到文件夹
      const folder = parentContents.find(item => item.part_type === 'FOLDER');
      if (folder) {
        console.log(`\n✅ 找到文件夹:`);
        console.log(`   名称: ${folder.name}`);
        console.log(`   Path Part ID: ${folder.path_part_id}`);
        console.log(`   ID: ${folder.id}`);
      }

    } catch (error) {
      console.log(`❌ 无法直接获取父路径内容: ${error.message}`);
      console.log('\n尝试其他方法...');

      // 尝试从根文件夹开始搜索
      console.log('从根文件夹开始搜索...');
      const rootResponse = await axiosInstance.get('/v1/folders');

      if (rootResponse.data && Array.isArray(rootResponse.data.items)) {
        const sharedFolder = rootResponse.data.items.find(f => f.name === 'shared');
        if (sharedFolder) {
          console.log(`✅ 找到 shared 文件夹: ${sharedFolder.id}`);

          // 获取 shared 内容
          const sharedContents = await listFolderContents(sharedFolder.id);
          const trainingFolder = sharedContents.find(
            item => item.part_type === 'FOLDER' && item.name === '培训课程'
          );

          if (trainingFolder) {
            console.log(`✅ 找到培训课程文件夹: ${trainingFolder.id}`);

            // 获取培训课程文件夹的所有内容
            const trainingContents = await listFolderContents(trainingFolder.id);
            console.log(`\n培训课程文件夹下有 ${trainingContents.length} 个项目`);

            // 查找包含 "新员工入职培训-1" 的文件夹
            const targetFolder = trainingContents.find(
              item => item.part_type === 'FOLDER' && item.name.includes('新员工入职培训')
            );

            if (targetFolder) {
              console.log(`\n✅ 找到匹配的文件夹:`);
              console.log(`   名称: ${targetFolder.name}`);
              console.log(`   Path Part ID: ${targetFolder.path_part_id}`);
              console.log(`   ID: ${targetFolder.id}`);
            } else {
              console.log('\n❌ 未找到匹配的文件夹');
              console.log('\n所有文件夹列表:');
              trainingContents
                .filter(item => item.part_type === 'FOLDER')
                .forEach((folder, index) => {
                  console.log(`  [${index + 1}] ${folder.name} (${folder.path_part_id})`);
                });
            }
          }
        }
      }
    }

  } catch (error) {
    console.error('❌ 操作失败:', error.message);
    if (error.response) {
      console.error('响应状态:', error.response.status);
      console.error('响应数据:', error.response.data);
    }
  }
}

// 执行查找
findFolderByDocument().then(() => {
  process.exit(0);
}).catch((error) => {
  console.error('脚本执行失败:', error);
  process.exit(1);
});
