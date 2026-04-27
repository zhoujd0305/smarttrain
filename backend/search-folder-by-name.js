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
 * 使用新的搜索 API 查找文件夹
 */
async function searchFolderByName() {
  console.log('=== 使用搜索 API 查找文件夹 ===\n');
  
  try {
    // 使用新的搜索 API
    const searchUrl = '/v1/folders/search?name_like=新员工入职培训&part_type=FOLDER&limit=5';
    
    console.log('API 请求:');
    console.log(`GET ${searchUrl}`);
    console.log('Headers: Authorization: Bearer {API_KEY}');
    console.log('');
    
    const response = await axiosInstance.get(searchUrl);
    
    console.log('✅ 响应成功!\n');
    
    if (response.data && Array.isArray(response.data.items)) {
      const folders = response.data.items;
      
      console.log(`找到 ${folders.length} 个匹配的文件夹:\n`);
      
      folders.forEach((folder, index) => {
        console.log(`[${index + 1}] ${folder.name}`);
        console.log(`    folder_id:    ${folder.id}`);
        console.log(`    path_part_id: ${folder.path_part_id}`);
        console.log(`    parent_path_id: ${folder.parent_path_id}`);
        console.log(`    materialized_path: ${folder.materialized_path}`);
        console.log('');
      });
      
      // 查找 "新员工入职培训-1"
      const targetFolder = folders.find(f => f.name === '新员工入职培训-1');
      
      if (targetFolder) {
        console.log('='.repeat(60));
        console.log('✅ 找到目标文件夹: 新员工入职培训-1');
        console.log('='.repeat(60));
        console.log(`folder_id:    ${targetFolder.id}`);
        console.log(`path_part_id: ${targetFolder.path_part_id}`);
        console.log('='.repeat(60));
        
        // 验证 folder_id 是否可以访问
        console.log('\n验证 folder_id 是否可以访问...');
        const contentsResponse = await axiosInstance.get(`/v1/folders/${targetFolder.id}/contents`);
        
        if (contentsResponse.data && Array.isArray(contentsResponse.data.items)) {
          const documents = contentsResponse.data.items.filter(item => item.part_type === 'DOCUMENT');
          console.log(`✅ 成功访问! 文件夹内有 ${documents.length} 个文档`);
        }
      } else {
        console.log('⚠️ 未找到名为 "新员工入职培训-1" 的文件夹');
        console.log('\n尝试更精确的搜索...');
        
        // 尝试更精确的搜索
        const preciseSearchUrl = '/v1/folders/search?name_like=新员工入职培训-1&part_type=FOLDER&limit=5';
        console.log(`\nAPI 请求: GET ${preciseSearchUrl}`);
        
        const preciseResponse = await axiosInstance.get(preciseSearchUrl);
        
        if (preciseResponse.data && Array.isArray(preciseResponse.data.items)) {
          const preciseFolders = preciseResponse.data.items;
          console.log(`\n找到 ${preciseFolders.length} 个匹配的文件夹:\n`);
          
          preciseFolders.forEach((folder, index) => {
            console.log(`[${index + 1}] ${folder.name}`);
            console.log(`    folder_id:    ${folder.id}`);
            console.log(`    path_part_id: ${folder.path_part_id}`);
            console.log('');
          });
        }
      }
    } else {
      console.log('⚠️ 响应中没有找到文件夹');
      console.log('响应数据:', JSON.stringify(response.data, null, 2));
    }
    
  } catch (error) {
    console.error('❌ 请求失败:', error.message);
    if (error.response) {
      console.error('响应状态:', error.response.status);
      console.error('响应数据:', error.response.data);
    }
  }
}

// 执行搜索
searchFolderByName().then(() => {
  process.exit(0);
}).catch((error) => {
  console.error('脚本执行失败:', error);
  process.exit(1);
});
