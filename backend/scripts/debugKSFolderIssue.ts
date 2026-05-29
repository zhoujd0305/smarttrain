import axios from 'axios';

const NEW_KS_BASE_URL = "https://ks2.newbund31.com:58000";
const API_KEY = "sk-user-47cfd58e7f7eebf5d2a825c200a5028852b9ec24cf4c08622f9433d85f7dc130";

const axiosInstance = axios.create({
  baseURL: NEW_KS_BASE_URL,
  headers: {
    'Authorization': `Bearer ${API_KEY}`,
    'Content-Type': 'application/json'
  },
  timeout: 60000,
});

async function main() {
  console.log('========================================');
  console.log('KS API 排查脚本');
  console.log('========================================');
  console.log(`BASE_URL: ${NEW_KS_BASE_URL}`);
  console.log(`API_KEY: ${API_KEY.substring(0, 15)}...`);
  console.log('');

  // 1. 测试API KEY是否有效 - 调用 /v1/folders
  console.log('=== 1. 测试 API KEY 有效性 ===');
  console.log('调用 GET /v1/folders ...');
  try {
    const foldersResponse = await axiosInstance.get('/v1/folders');
    console.log(`状态码: ${foldersResponse.status}`);
    console.log('根文件夹列表:');
    if (foldersResponse.data && Array.isArray(foldersResponse.data.items)) {
      console.log(`  共 ${foldersResponse.data.items.length} 个根文件夹`);
      foldersResponse.data.items.forEach((item: any, idx: number) => {
        console.log(`  [${idx}] name="${item.name}", id="${item.id}", path_part_id="${item.path_part_id}", part_type="${item.part_type}"`);
      });
    } else {
      console.log('响应格式:', JSON.stringify(foldersResponse.data, null, 2));
    }
  } catch (error: any) {
    console.error('API KEY 测试失败!');
    console.error('  Error:', error.message);
    if (error.response) {
      console.error(`  Status: ${error.response.status}`);
      console.error('  Data:', JSON.stringify(error.response.data, null, 2));
    }
    console.log('\nAPI KEY 无效，后续测试跳过。');
    return;
  }
  console.log('');

  // 2. 查询两个 path_part_id 对应的信息
  const id1 = '4ef03002-f1dc-47f1-bbc7-738226daf0ff';
  const id2 = 'a93f350c-e9f0-435d-9c53-41db77dd54e9';

  console.log('=== 2. 查询 path_part_id 信息 ===');

  for (const id of [id1, id2]) {
    console.log(`\n--- 查询 ID: ${id} ---`);

    // 2a. 尝试 GET /v1/documents/{id}
    console.log('尝试 GET /v1/documents/{id} ...');
    try {
      const docResponse = await axiosInstance.get(`/v1/documents/${id}`);
      console.log(`  [文档] 状态码: ${docResponse.status}`);
      console.log('  [文档] 响应:', JSON.stringify(docResponse.data, null, 2));
    } catch (err: any) {
      console.log(`  [文档] 失败: ${err.response?.status || err.message}`);
      if (err.response?.data) {
        console.log('  [文档] 错误数据:', JSON.stringify(err.response.data, null, 2));
      }
    }

    // 2b. 尝试 GET /v1/folders/{id}/contents (假设它是 folder_id)
    console.log('尝试 GET /v1/folders/{id}/contents ...');
    try {
      const folderContentsResponse = await axiosInstance.get(`/v1/folders/${id}/contents`);
      console.log(`  [文件夹内容] 状态码: ${folderContentsResponse.status}`);
      if (folderContentsResponse.data && Array.isArray(folderContentsResponse.data.items)) {
        console.log(`  [文件夹内容] 共 ${folderContentsResponse.data.items.length} 个子项:`);
        folderContentsResponse.data.items.forEach((item: any, idx: number) => {
          console.log(`    [${idx}] name="${item.name}", id="${item.id}", path_part_id="${item.path_part_id}", part_type="${item.part_type}"`);
        });
      } else {
        console.log('  [文件夹内容] 响应:', JSON.stringify(folderContentsResponse.data, null, 2));
      }
    } catch (err: any) {
      console.log(`  [文件夹内容] 失败: ${err.response?.status || err.message}`);
      if (err.response?.data) {
        console.log('  [文件夹内容] 错误数据:', JSON.stringify(err.response.data, null, 2));
      }
    }

    // 2c. 尝试搜索这个ID
    console.log('尝试搜索这个ID (GET /v1/folders/search?limit=50) ...');
    try {
      // 搜索API不支持按ID搜索，但可以列出所有看看
      const allFoldersResponse = await axiosInstance.get('/v1/folders/search', {
        params: { limit: 50, part_type: 'FOLDER' }
      });
      if (allFoldersResponse.data && Array.isArray(allFoldersResponse.data.items)) {
        const matched = allFoldersResponse.data.items.filter((item: any) =>
          item.path_part_id === id || item.id === id
        );
        if (matched.length > 0) {
          console.log(`  [搜索] 找到匹配项:`);
          matched.forEach((item: any) => {
            console.log(`    name="${item.name}", id="${item.id}", path_part_id="${item.path_part_id}", part_type="${item.part_type}"`);
          });
        } else {
          console.log(`  [搜索] 在 ${allFoldersResponse.data.items.length} 个结果中未找到匹配`);
        }
      }
    } catch (err: any) {
      console.log(`  [搜索] 失败: ${err.response?.status || err.message}`);
    }
  }

  console.log('');

  // 3. 获取培训课程根文件夹的内容
  const trainingRootId = '019ce501-95ac-72af-a7f1-5f5f686e5c51';
  console.log(`=== 3. 获取培训课程根文件夹内容 (ID: ${trainingRootId}) ===`);

  // 3a. 先尝试作为 folder_id 获取内容
  console.log('尝试 GET /v1/folders/{trainingRootId}/contents ...');
  try {
    const rootContentsResponse = await axiosInstance.get(`/v1/folders/${trainingRootId}/contents`);
    console.log(`状态码: ${rootContentsResponse.status}`);
    if (rootContentsResponse.data && Array.isArray(rootContentsResponse.data.items)) {
      console.log(`共 ${rootContentsResponse.data.items.length} 个子项:`);
      rootContentsResponse.data.items.forEach((item: any, idx: number) => {
        console.log(`  [${idx}] name="${item.name}", id="${item.id}", path_part_id="${item.path_part_id}", part_type="${item.part_type}"`);
      });
    } else {
      console.log('响应:', JSON.stringify(rootContentsResponse.data, null, 2));
    }
  } catch (err: any) {
    console.log(`失败: ${err.response?.status || err.message}`);
    if (err.response?.data) {
      console.log('错误数据:', JSON.stringify(err.response.data, null, 2));
    }
  }

  // 3b. 尝试在根文件夹列表中查找
  console.log('\n在根文件夹列表中查找培训课程文件夹...');
  try {
    const rootFoldersResponse = await axiosInstance.get('/v1/folders');
    if (rootFoldersResponse.data && Array.isArray(rootFoldersResponse.data.items)) {
      const matched = rootFoldersResponse.data.items.filter((item: any) =>
        item.path_part_id === trainingRootId || item.id === trainingRootId
      );
      if (matched.length > 0) {
        console.log('找到匹配:');
        matched.forEach((item: any) => {
          console.log(`  name="${item.name}", id="${item.id}", path_part_id="${item.path_part_id}", part_type="${item.part_type}"`);
        });
      } else {
        console.log('根文件夹列表中未找到培训课程文件夹');
        console.log('所有根文件夹:');
        rootFoldersResponse.data.items.forEach((item: any, idx: number) => {
          console.log(`  [${idx}] name="${item.name}", id="${item.id}", path_part_id="${item.path_part_id}"`);
        });
      }
    }
  } catch (err: any) {
    console.log(`失败: ${err.response?.status || err.message}`);
  }

  console.log('');

  // 4. 尝试用 createSubfolder 在 trainingRootId 下创建测试文件夹
  console.log('=== 4. 测试在培训课程根文件夹下创建子文件夹 ===');
  console.log(`尝试 POST /v1/folders { name: "测试文件夹-排查", parent_path_part_id: "${trainingRootId}" }`);
  try {
    const createResponse = await axiosInstance.post('/v1/folders', {
      name: '测试文件夹-排查',
      parent_path_part_id: trainingRootId
    });
    console.log(`状态码: ${createResponse.status}`);
    console.log('响应:', JSON.stringify(createResponse.data, null, 2));
    if (createResponse.data && createResponse.data.path_part_id) {
      console.log(`创建成功! path_part_id: ${createResponse.data.path_part_id}`);
    }
  } catch (err: any) {
    console.log(`失败: ${err.response?.status || err.message}`);
    if (err.response?.data) {
      console.log('错误数据:', JSON.stringify(err.response.data, null, 2));
    }
  }

  // 5. 尝试用 parentFolderId = id1 (4ef03002...) 创建子文件夹
  console.log('\n=== 5. 测试在 parentFolderId=id1 下创建子文件夹 ===');
  console.log(`尝试 POST /v1/folders { name: "测试文件夹-排查2", parent_path_part_id: "${id1}" }`);
  try {
    const createResponse2 = await axiosInstance.post('/v1/folders', {
      name: '测试文件夹-排查2',
      parent_path_part_id: id1
    });
    console.log(`状态码: ${createResponse2.status}`);
    console.log('响应:', JSON.stringify(createResponse2.data, null, 2));
  } catch (err: any) {
    console.log(`失败: ${err.response?.status || err.message}`);
    if (err.response?.data) {
      console.log('错误数据:', JSON.stringify(err.response.data, null, 2));
    }
  }

  // 6. 尝试用 parentFolderId = id2 (a93f350c...) 创建子文件夹
  console.log('\n=== 6. 测试在 parentFolderId=id2 下创建子文件夹 ===');
  console.log(`尝试 POST /v1/folders { name: "测试文件夹-排查3", parent_path_part_id: "${id2}" }`);
  try {
    const createResponse3 = await axiosInstance.post('/v1/folders', {
      name: '测试文件夹-排查3',
      parent_path_part_id: id2
    });
    console.log(`状态码: ${createResponse3.status}`);
    console.log('响应:', JSON.stringify(createResponse3.data, null, 2));
  } catch (err: any) {
    console.log(`失败: ${err.response?.status || err.message}`);
    if (err.response?.data) {
      console.log('错误数据:', JSON.stringify(err.response.data, null, 2));
    }
  }

  console.log('\n========================================');
  console.log('排查完成');
  console.log('========================================');
}

main().catch(console.error);
