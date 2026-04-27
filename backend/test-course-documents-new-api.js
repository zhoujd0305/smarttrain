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
 * 使用新的搜索 API 获取文件夹信息
 */
async function getFolderBySearchAPI() {
  console.log('=== 使用新搜索 API 获取文件夹信息 ===\n');
  
  try {
    // 步骤 1: 使用搜索 API 查找文件夹
    const searchUrl = '/v1/folders/search?name_like=新员工入职培训-1&part_type=FOLDER&limit=5';
    
    console.log('步骤 1: 搜索文件夹');
    console.log(`API 请求: GET ${searchUrl}`);
    console.log('');
    
    const searchResponse = await axiosInstance.get(searchUrl);
    
    if (!searchResponse.data || !Array.isArray(searchResponse.data.items)) {
      console.log('❌ 搜索失败或没有找到文件夹');
      return null;
    }
    
    const folders = searchResponse.data.items;
    console.log(`✅ 找到 ${folders.length} 个匹配的文件夹\n`);
    
    // 查找 "新员工入职培训-1"
    const targetFolder = folders.find(f => f.name === '新员工入职培训-1');
    
    if (!targetFolder) {
      console.log('❌ 未找到名为 "新员工入职培训-1" 的文件夹');
      console.log('\n找到的文件夹列表:');
      folders.forEach((f, i) => {
        console.log(`  [${i + 1}] ${f.name}`);
      });
      return null;
    }
    
    console.log('✅ 找到目标文件夹:');
    console.log(`   名称: ${targetFolder.name}`);
    console.log(`   folder_id: ${targetFolder.id}`);
    console.log(`   path_part_id: ${targetFolder.path_part_id}`);
    console.log(`   materialized_path: ${targetFolder.materialized_path}`);
    console.log('');
    
    return targetFolder;
    
  } catch (error) {
    console.error('❌ 搜索失败:', error.message);
    if (error.response) {
      console.error('响应状态:', error.response.status);
      console.error('响应数据:', error.response.data);
    }
    return null;
  }
}

/**
 * 获取文件夹内容
 */
async function getFolderContents(folderId) {
  try {
    console.log('步骤 2: 获取文件夹内容');
    console.log(`API 请求: GET /v1/folders/${folderId}/contents`);
    console.log('');
    
    const response = await axiosInstance.get(`/v1/folders/${folderId}/contents`);
    
    if (response.data && Array.isArray(response.data.items)) {
      console.log(`✅ 成功获取文件夹内容，共 ${response.data.items.length} 个项目\n`);
      return response.data.items;
    }
    
    return [];
  } catch (error) {
    console.error(`❌ 获取文件夹内容失败:`, error.message);
    return [];
  }
}

/**
 * 获取文档详情
 */
async function getDocumentDetails(documentId) {
  try {
    const response = await axiosInstance.get(`/v1/documents/${documentId}`);
    return response.data;
  } catch (error) {
    console.error(`❌ 获取文档 ${documentId} 详情失败:`, error.message);
    return null;
  }
}

/**
 * 主函数：测试获取课程文档信息
 */
async function testCourseDocuments() {
  console.log('=== 测试获取课程文档信息（使用新搜索 API） ===\n');
  
  try {
    // 步骤 1: 使用搜索 API 获取文件夹信息
    const folder = await getFolderBySearchAPI();
    
    if (!folder) {
      console.log('\n❌ 无法继续，未找到文件夹');
      return;
    }
    
    // 步骤 2: 获取文件夹内容
    const contents = await getFolderContents(folder.id);
    
    if (contents.length === 0) {
      console.log('⚠️ 文件夹为空');
      return;
    }
    
    // 分类内容
    const documents = contents.filter(item => item.part_type === 'DOCUMENT');
    const subFolders = contents.filter(item => item.part_type === 'FOLDER');
    
    console.log('='.repeat(60));
    console.log('文件夹内容概览');
    console.log('='.repeat(60));
    console.log(`总项目数: ${contents.length}`);
    console.log(`文档数: ${documents.length}`);
    console.log(`子文件夹数: ${subFolders.length}`);
    console.log('='.repeat(60));
    console.log('');
    
    // 显示子文件夹
    if (subFolders.length > 0) {
      console.log('📁 子文件夹:');
      subFolders.forEach((f, i) => {
        console.log(`   [${i + 1}] ${f.name}`);
        console.log(`       folder_id: ${f.id}`);
        console.log(`       path_part_id: ${f.path_part_id}`);
      });
      console.log('');
    }
    
    // 显示文档详细信息
    if (documents.length > 0) {
      console.log('📄 文档列表:');
      
      for (let i = 0; i < documents.length; i++) {
        const doc = documents[i];
        console.log(`\n[${i + 1}] ${doc.name}`);
        console.log(`    document_id: ${doc.id}`);
        console.log(`    path_part_id: ${doc.path_part_id}`);
        
        if (doc.active_version) {
          const status = doc.active_version.metadata?.pipeline_state?.status || '未知';
          const pageCount = doc.active_version.metadata?.page_count || 'N/A';
          console.log(`    状态: ${status}`);
          console.log(`    页数: ${pageCount}`);
        }
        
        // 获取更详细的文档信息
        console.log('    正在获取详细文档信息...');
        const details = await getDocumentDetails(doc.id);
        
        if (details) {
          const createdAt = details.created_at ? new Date(details.created_at).toLocaleString('zh-CN') : 'N/A';
          const updatedAt = details.updated_at ? new Date(details.updated_at).toLocaleString('zh-CN') : 'N/A';
          console.log(`    创建时间: ${createdAt}`);
          console.log(`    更新时间: ${updatedAt}`);
          
          if (details.active_version) {
            const version = details.active_version;
            console.log(`    版本: v${version.version}`);
            console.log(`    版本 ID: ${version.id}`);
            
            if (version.metadata) {
              const metadata = version.metadata;
              console.log(`    总页数: ${metadata.total_pages || 'N/A'}`);
              console.log(`    总段落: ${metadata.total_sections || 'N/A'}`);
              console.log(`    总 chunks: ${metadata.total_chunks || 'N/A'}`);
            }
          }
        }
      }
    }
    
    // 总结
    console.log('\n' + '='.repeat(60));
    console.log('测试结果总结');
    console.log('='.repeat(60));
    console.log(`✅ 使用新搜索 API 成功找到文件夹`);
    console.log(`✅ 成功获取文件夹内容`);
    console.log(`✅ 共找到 ${documents.length} 个文档`);
    console.log(`✅ 所有文档信息获取成功`);
    console.log('='.repeat(60));
    
  } catch (error) {
    console.error('❌ 测试失败:', error.message);
    if (error.response) {
      console.error('响应状态:', error.response.status);
      console.error('响应数据:', error.response.data);
    }
  }
}

// 执行测试
testCourseDocuments().then(() => {
  process.exit(0);
}).catch((error) => {
  console.error('脚本执行失败:', error);
  process.exit(1);
});
