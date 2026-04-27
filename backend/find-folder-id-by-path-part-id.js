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

// 目标文件夹的信息
const TARGET_PATH_PART_ID = '019d2313-ed26-7279-b69b-4af2d772e5b2';
const TARGET_FOLDER_ID = '019d2313-ed25-7073-a5bc-b22fb7d1a8a8'; // metadata_obj_id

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
    console.error(`❌ 获取文件夹内容失败:`, error.message);
    if (error.response) {
      console.error(`   状态码: ${error.response.status}`);
    }
    return [];
  }
}

/**
 * 主函数：使用 path_part_id 查找 folder_id
 */
async function findFolderIdByPathPartId() {
  console.log('=== 使用 path_part_id 查找 folder_id ===\n');
  console.log(`目标 path_part_id: ${TARGET_PATH_PART_ID}`);
  console.log(`目标 folder_id:    ${TARGET_FOLDER_ID}`);
  console.log(`目标文件夹: 新员工入职培训-1\n`);

  console.log('说明:');
  console.log('• path_part_id 是存储在数据库中的标识符');
  console.log('• folder_id (metadata_obj_id) 是用于 API 调用的实际 ID');
  console.log('• 需要通过遍历父文件夹来建立映射关系\n');

  try {
    // 步骤 1: 获取根文件夹列表
    console.log('='.repeat(60));
    console.log('步骤 1: 获取根文件夹列表');
    console.log('='.repeat(60));
    console.log('API 请求: GET /v1/folders');
    console.log('Headers: Authorization: Bearer {API_KEY}');
    console.log('');
    
    const rootResponse = await axiosInstance.get('/v1/folders');
    
    if (!rootResponse.data || !Array.isArray(rootResponse.data.items)) {
      console.log('❌ 无法获取根文件夹列表');
      return;
    }
    
    console.log(`✅ 响应成功，共 ${rootResponse.data.items.length} 个根文件夹\n`);
    
    // 显示根文件夹信息
    console.log('根文件夹列表:');
    rootResponse.data.items.forEach((folder, index) => {
      console.log(`  [${index + 1}] ${folder.name}`);
      console.log(`      folder_id:    ${folder.id}`);
      console.log(`      path_part_id: ${folder.path_part_id}`);
    });
    console.log('');
    
    // 步骤 2: 找到 shared 文件夹
    console.log('='.repeat(60));
    console.log('步骤 2: 查找 "shared" 文件夹');
    console.log('='.repeat(60));
    
    const sharedFolder = rootResponse.data.items.find(f => f.name === 'shared');
    
    if (!sharedFolder) {
      console.log('❌ 未找到 shared 文件夹');
      return;
    }
    
    console.log(`✅ 找到 shared 文件夹:`);
    console.log(`   folder_id:    ${sharedFolder.id}`);
    console.log(`   path_part_id: ${sharedFolder.path_part_id}\n`);
    
    // 步骤 3: 获取 shared 文件夹内容
    console.log('='.repeat(60));
    console.log('步骤 3: 获取 shared 文件夹内容');
    console.log('='.repeat(60));
    console.log(`API 请求: GET /v1/folders/${sharedFolder.id}/contents`);
    console.log(`         (使用 folder_id: ${sharedFolder.id})`);
    console.log('');
    
    const sharedContents = await listFolderContents(sharedFolder.id);
    
    console.log(`✅ 响应成功，共 ${sharedContents.length} 个项目\n`);
    
    // 找到培训课程文件夹
    const trainingFolder = sharedContents.find(
      item => item.part_type === 'FOLDER' && item.name === '培训课程'
    );
    
    if (!trainingFolder) {
      console.log('❌ 未找到培训课程文件夹');
      return;
    }
    
    console.log('找到培训课程文件夹:');
    console.log(`   folder_id:    ${trainingFolder.id}`);
    console.log(`   path_part_id: ${trainingFolder.path_part_id}\n`);
    
    // 步骤 4: 获取培训课程文件夹内容
    console.log('='.repeat(60));
    console.log('步骤 4: 获取培训课程文件夹内容');
    console.log('='.repeat(60));
    console.log(`API 请求: GET /v1/folders/${trainingFolder.id}/contents`);
    console.log(`         (使用 folder_id: ${trainingFolder.id})`);
    console.log('');
    
    const trainingContents = await listFolderContents(trainingFolder.id);
    const courseFolders = trainingContents.filter(item => item.part_type === 'FOLDER');
    
    console.log(`✅ 响应成功，共 ${trainingContents.length} 个项目 (${courseFolders.length} 个文件夹)\n`);
    
    // 步骤 5: 使用已知的 folder_id 直接获取目标文件夹内容
    console.log('='.repeat(60));
    console.log('步骤 5: 使用 folder_id 直接访问目标文件夹');
    console.log('='.repeat(60));
    console.log(`API 请求: GET /v1/folders/${TARGET_FOLDER_ID}/contents`);
    console.log(`         (使用已知的 folder_id: ${TARGET_FOLDER_ID})`);
    console.log('');
    
    const targetContents = await listFolderContents(TARGET_FOLDER_ID);
    
    if (targetContents.length > 0) {
      console.log(`✅ 成功访问目标文件夹！`);
      console.log(`   共 ${targetContents.length} 个项目\n`);
      
      // 显示文件夹内容
      const documents = targetContents.filter(item => item.part_type === 'DOCUMENT');
      const subFolders = targetContents.filter(item => item.part_type === 'FOLDER');
      
      if (subFolders.length > 0) {
        console.log(`📁 子文件夹 (${subFolders.length} 个):`);
        subFolders.forEach(f => console.log(`   - ${f.name}`));
        console.log('');
      }
      
      if (documents.length > 0) {
        console.log(`📄 文档 (${documents.length} 个):`);
        documents.forEach((doc, index) => {
          console.log(`   [${index + 1}] ${doc.name}`);
          console.log(`       document_id: ${doc.id}`);
          console.log(`       path_part_id: ${doc.path_part_id}`);
        });
      }
    } else {
      console.log('⚠️ 文件夹为空或无法访问\n');
    }
    
    // 打印总结
    printSummary(sharedFolder, trainingFolder);
    
  } catch (error) {
    console.error('❌ 操作失败:', error.message);
    if (error.response) {
      console.error('响应状态:', error.response.status);
      console.error('响应数据:', error.response.data);
    }
  }
}

/**
 * 打印总结
 */
function printSummary(sharedFolder, trainingFolder) {
  console.log('\n' + '='.repeat(60));
  console.log('API 调用总结');
  console.log('='.repeat(60));
  console.log('');
  console.log('1. 获取根文件夹列表');
  console.log('   GET /v1/folders');
  console.log('   → 返回所有根文件夹的 folder_id 和 path_part_id');
  console.log('');
  console.log('2. 获取 shared 文件夹内容');
  console.log(`   GET /v1/folders/${sharedFolder.id}/contents`);
  console.log('   → 使用 shared 的 folder_id');
  console.log('   → 返回 shared 下的所有项目');
  console.log('');
  console.log('3. 获取培训课程文件夹内容');
  console.log(`   GET /v1/folders/${trainingFolder.id}/contents`);
  console.log('   → 使用培训课程的 folder_id');
  console.log('   → 返回培训课程下的所有课程文件夹');
  console.log('');
  console.log('4. 访问目标文件夹');
  console.log(`   GET /v1/folders/${TARGET_FOLDER_ID}/contents`);
  console.log('   → 使用目标文件夹的 folder_id (metadata_obj_id)');
  console.log('   → 返回文件夹内的文档和子文件夹');
  console.log('');
  console.log('='.repeat(60));
  console.log('关键信息');
  console.log('='.repeat(60));
  console.log(`目标文件夹: 新员工入职培训-1`);
  console.log(`path_part_id: ${TARGET_PATH_PART_ID}`);
  console.log(`folder_id:    ${TARGET_FOLDER_ID}`);
  console.log('');
  console.log('说明:');
  console.log('• path_part_id 存储在数据库的 ks_folder_id 字段');
  console.log('• folder_id (metadata_obj_id) 用于实际的 API 调用');
  console.log('• 无法直接通过 path_part_id 访问文件夹内容');
  console.log('• 必须先通过遍历父文件夹获取对应的 folder_id');
  console.log('='.repeat(60));
}

// 执行查找
findFolderIdByPathPartId().then(() => {
  process.exit(0);
}).catch((error) => {
  console.error('脚本执行失败:', error);
  process.exit(1);
});
