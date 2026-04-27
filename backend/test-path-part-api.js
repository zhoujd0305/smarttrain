const axios = require('axios');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '.env') });

const axiosInstance = axios.create({
  baseURL: "https://ks2.newbund31.com:58000",
  headers: {
    'Authorization': `Bearer sk-user-23afc3391038e0e68abeb4ee776df2c044f81c053164160988427c64c071e1fb`,
    'Content-Type': 'application/json'
  },
  timeout: 60000
});

async function testAPIs() {
  const pathPartId = '019d2313-ed26-7279-b69b-4af2d772e5b2';
  const folderId = '019d2313-ed25-7073-a5bc-b22fb7d1a8a8';

  console.log('=== 测试不同 API 方式 ===\n');

  // 测试 1: 使用 folder_id 获取内容
  console.log('测试 1: 使用 folder_id 获取内容');
  console.log(`GET /v1/folders/${folderId}/contents`);
  try {
    const response = await axiosInstance.get(`/v1/folders/${folderId}/contents`);
    console.log(`✅ 成功: ${response.data?.items?.length || 0} 个项目\n`);
  } catch (error) {
    console.log(`❌ 失败: ${error.message}\n`);
  }

  // 测试 2: 尝试使用 path_part_id 直接获取内容
  console.log('测试 2: 尝试使用 path_part_id 获取内容');
  console.log(`GET /v1/folders/${pathPartId}/contents`);
  try {
    const response = await axiosInstance.get(`/v1/folders/${pathPartId}/contents`);
    console.log(`✅ 成功: ${response.data?.items?.length || 0} 个项目\n`);
  } catch (error) {
    console.log(`❌ 失败: ${error.message}\n`);
  }

  // 测试 3: 尝试使用 path_part_id 作为查询参数
  console.log('测试 3: 尝试使用 path_part_id 作为查询参数');
  console.log(`GET /v1/folders/contents?path_part_id=${pathPartId}`);
  try {
    const response = await axiosInstance.get('/v1/folders/contents', {
      params: { path_part_id: pathPartId }
    });
    console.log(`✅ 成功: ${response.data?.items?.length || 0} 个项目\n`);
  } catch (error) {
    console.log(`❌ 失败: ${error.message}\n`);
  }

  // 测试 4: 搜索 API 是否可以返回 folder_id
  console.log('测试 4: 搜索 API 返回完整信息');
  console.log(`GET /v1/folders/search?name_like=新员工入职培训-1&part_type=FOLDER&limit=5`);
  try {
    const response = await axiosInstance.get('/v1/folders/search', {
      params: {
        name_like: '新员工入职培训-1',
        part_type: 'FOLDER',
        limit: 5
      }
    });
    if (response.data?.items?.length > 0) {
      const folder = response.data.items[0];
      console.log('✅ 成功找到文件夹:');
      console.log(`   folder_id: ${folder.id}`);
      console.log(`   path_part_id: ${folder.path_part_id}`);
      console.log(`   materialized_path: ${folder.materialized_path}\n`);
    } else {
      console.log('❌ 未找到文件夹\n');
    }
  } catch (error) {
    console.log(`❌ 失败: ${error.message}\n`);
  }
}

testAPIs().then(() => process.exit(0)).catch(e => {
  console.error(e);
  process.exit(1);
});
