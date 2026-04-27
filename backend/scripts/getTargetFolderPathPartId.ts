import axios from 'axios';

// 新KS服务配置
const NEW_KS_BASE_URL = 'https://ks2.newbund31.com:58443/api';
const API_KEY = 'sk-user-23afc3391038e0e68abeb4ee776df2c044f81c053164160988427c64c071e1fb';

// 目标路径
const TARGET_PATH = '/shared/培训课程';

async function getTargetFolderPathPartId() {
  try {
    console.log('=== 开始获取目标文件夹的 path_part_id ===');
    console.log(`目标路径: ${TARGET_PATH}`);
    console.log(`API URL: ${NEW_KS_BASE_URL}`);

    const axiosInstance = axios.create({
      baseURL: NEW_KS_BASE_URL,
      headers: {
        'Authorization': `Bearer ${API_KEY}`,
        'Content-Type': 'application/json'
      },
      timeout: 30000
    });

    // 步骤1: 获取根目录下的文件夹列表，找到 "shared" 文件夹
    console.log('\n步骤1: 获取根目录下的文件夹列表...');
    const rootFoldersResponse = await axiosInstance.get('/v1/folders');
    console.log('根目录文件夹列表响应:', JSON.stringify(rootFoldersResponse.data, null, 2));

    let sharedFolderId: string | null = null;
    let sharedPathPartId: string | null = null;

    if (rootFoldersResponse.data && Array.isArray(rootFoldersResponse.data.items)) {
      const sharedFolder = rootFoldersResponse.data.items.find(
        (item: any) => item.part_type === 'FOLDER' && item.name === 'shared'
      );
      if (sharedFolder) {
        sharedFolderId = sharedFolder.id;
        sharedPathPartId = sharedFolder.path_part_id;
        console.log(`找到 shared 文件夹: id=${sharedFolderId}, path_part_id=${sharedPathPartId}`);
      } else {
        console.error('未找到 shared 文件夹');
        console.log('可用的文件夹:', rootFoldersResponse.data.items.map((i: any) => i.name));
        return null;
      }
    }

    if (!sharedFolderId) {
      console.error('无法获取 shared 文件夹ID');
      return null;
    }

    // 步骤2: 获取 shared 文件夹的内容，找到 "培训课程" 文件夹
    console.log('\n步骤2: 获取 shared 文件夹的内容...');
    const sharedContentsResponse = await axiosInstance.get(`/v1/folders/${sharedFolderId}/contents`);
    console.log('shared 文件夹内容响应:', JSON.stringify(sharedContentsResponse.data, null, 2));

    let trainingFolderId: string | null = null;
    let trainingPathPartId: string | null = null;

    if (sharedContentsResponse.data && Array.isArray(sharedContentsResponse.data.items)) {
      const trainingFolder = sharedContentsResponse.data.items.find(
        (item: any) => item.part_type === 'FOLDER' && item.name === '培训课程'
      );
      if (trainingFolder) {
        trainingFolderId = trainingFolder.id;
        trainingPathPartId = trainingFolder.path_part_id;
        console.log(`找到 "培训课程" 文件夹: id=${trainingFolderId}, path_part_id=${trainingPathPartId}`);
      } else {
        console.log('未找到 "培训课程" 文件夹，需要创建');
        
        // 创建 "培训课程" 文件夹
        console.log('\n步骤3: 创建 "培训课程" 文件夹...');
        const createFolderResponse = await axiosInstance.post('/v1/folders', {
          name: '培训课程',
          parent_path_part_id: sharedPathPartId
        });
        console.log('创建文件夹响应:', JSON.stringify(createFolderResponse.data, null, 2));
        
        if (createFolderResponse.data) {
          trainingFolderId = createFolderResponse.data.id;
          trainingPathPartId = createFolderResponse.data.path_part_id;
          console.log(`成功创建 "培训课程" 文件夹: id=${trainingFolderId}, path_part_id=${trainingPathPartId}`);
        }
      }
    }

    if (trainingPathPartId) {
      console.log('\n=== 成功获取目标文件夹 path_part_id ===');
      console.log(`目标文件夹: ${TARGET_PATH}`);
      console.log(`folder_id: ${trainingFolderId}`);
      console.log(`path_part_id: ${trainingPathPartId}`);
      console.log('\n请在配置中使用此 path_part_id 作为所有课程文件夹的父文件夹');
      return trainingPathPartId;
    } else {
      console.error('无法获取或创建 "培训课程" 文件夹');
      return null;
    }

  } catch (error: any) {
    console.error('获取目标文件夹 path_part_id 失败:', error.message);
    if (error.response) {
      console.error('响应状态:', error.response.status);
      console.error('响应数据:', JSON.stringify(error.response.data, null, 2));
    }
    return null;
  }
}

// 执行脚本
getTargetFolderPathPartId().then((pathPartId) => {
  if (pathPartId) {
    console.log('\n=== 脚本执行成功 ===');
    console.log(`TRAINING_COURSE_PATH_PART_ID=${pathPartId}`);
    process.exit(0);
  } else {
    console.error('\n=== 脚本执行失败 ===');
    process.exit(1);
  }
});
