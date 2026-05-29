import axios from 'axios';

const KS_BASE_URL = 'https://ks2.newbund31.com:58000';
const API_KEY = 'sk-user-47cfd58e7f7eebf5d2a825c200a5028852b9ec24cf4c08622f9433d85f7dc130';
const TRAINING_COURSE_PATH_PART_ID = '019ce501-95ac-72af-a7f1-5f5f686e5c51';

const ksClient = axios.create({
  baseURL: KS_BASE_URL,
  headers: {
    Authorization: `Bearer ${API_KEY}`,
    'Content-Type': 'application/json',
  },
  timeout: 60000,
});

async function tryGetFolder(pathPartId: string, label: string) {
  console.log(`\n=== 查询: ${label} (${pathPartId}) ===`);
  try {
    // 尝试直接作为 folder_id 获取内容
    const response = await ksClient.get(`/v1/folders/${pathPartId}/contents`);
    console.log(`✅ 可作为 folder_id 访问，状态码: ${response.status}`);
    console.log(`   内容项目数: ${response.data?.items?.length || 0}`);
    if (response.data?.items?.length > 0) {
      console.log(`   前5项:`);
      response.data.items.slice(0, 5).forEach((item: any, i: number) => {
        console.log(`     [${i+1}] ${item.name} (${item.part_type}, path_part_id: ${item.path_part_id})`);
      });
    }
    return { type: 'folder_id', data: response.data };
  } catch (error: any) {
    console.log(`❌ 作为 folder_id 访问失败: ${error.response?.status || error.message}`);
    if (error.response?.data) {
      console.log(`   响应:`, JSON.stringify(error.response.data, null, 2));
    }
    return null;
  }
}

async function trySearchByPathPartId(pathPartId: string, label: string) {
  console.log(`\n=== 搜索: ${label} (${pathPartId}) ===`);
  try {
    // 尝试搜索
    const response = await ksClient.get('/v1/folders/search', {
      params: { limit: 50 },
    });
    const items = response.data?.items || [];
    const match = items.find((item: any) => item.path_part_id === pathPartId || item.id === pathPartId);
    if (match) {
      console.log(`✅ 在搜索中找到匹配:`);
      console.log(`   name: ${match.name}`);
      console.log(`   folder_id: ${match.id}`);
      console.log(`   path_part_id: ${match.path_part_id}`);
      console.log(`   parent_path_part_id: ${match.parent_path_part_id}`);
      return match;
    } else {
      console.log(`❌ 在搜索结果中未找到`);
      return null;
    }
  } catch (error: any) {
    console.log(`❌ 搜索失败: ${error.response?.status || error.message}`);
    return null;
  }
}

async function listRootFolders() {
  console.log('\n=== 列出根文件夹 ===');
  try {
    const response = await ksClient.get('/v1/folders');
    const items = response.data?.items || [];
    console.log(`根文件夹数量: ${items.length}`);
    items.forEach((item: any, i: number) => {
      console.log(`   [${i+1}] ${item.name}`);
      console.log(`       folder_id: ${item.id}`);
      console.log(`       path_part_id: ${item.path_part_id}`);
    });
    return items;
  } catch (error: any) {
    console.log(`❌ 失败: ${error.response?.status || error.message}`);
    return [];
  }
}

async function listTrainingFolderContents() {
  console.log('\n=== 列出培训课程文件夹内容 ===');
  try {
    // 先获取培训课程文件夹的 folder_id
    const rootResponse = await ksClient.get('/v1/folders');
    const trainingFolder = rootResponse.data?.items?.find(
      (item: any) => item.path_part_id === TRAINING_COURSE_PATH_PART_ID
    );
    if (!trainingFolder) {
      console.log('❌ 未找到培训课程文件夹');
      return;
    }
    console.log(`找到培训课程文件夹: ${trainingFolder.name}`);
    console.log(`folder_id: ${trainingFolder.id}`);
    console.log(`path_part_id: ${trainingFolder.path_part_id}`);

    const response = await ksClient.get(`/v1/folders/${trainingFolder.id}/contents`);
    const items = response.data?.items || [];
    console.log(`内容项目数: ${items.length}`);

    // 只看文件夹
    const folders = items.filter((item: any) => item.part_type === 'FOLDER');
    console.log(`其中子文件夹数: ${folders.length}`);
    folders.forEach((item: any, i: number) => {
      console.log(`   [${i+1}] ${item.name}`);
      console.log(`       folder_id: ${item.id}`);
      console.log(`       path_part_id: ${item.path_part_id}`);
    });
  } catch (error: any) {
    console.log(`❌ 失败: ${error.response?.status || error.message}`);
  }
}

async function main() {
  console.log('========================================');
  console.log('  KS父文件夹ID排查');
  console.log('========================================');
  console.log(`KS API: ${KS_BASE_URL}`);
  console.log(`培训课程根文件夹: ${TRAINING_COURSE_PATH_PART_ID}`);
  console.log('');

  // 1. 列出根文件夹
  await listRootFolders();

  // 2. 列出培训课程文件夹内容
  await listTrainingFolderContents();

  // 3. 查询前端硬编码的 parentFolderId
  const id1 = '4ef03002-f1dc-47f1-bbc7-738226daf0ff';
  await tryGetFolder(id1, '前端硬编码parentFolderId (VideoCreation/DraftCourseEditModal)');
  await trySearchByPathPartId(id1, '前端硬编码parentFolderId');

  // 4. 查询 file-controller 默认的 parentFolderId
  const id2 = 'a93f350c-e9f0-435d-9c53-41db77dd54e9';
  await tryGetFolder(id2, 'file-controller默认parentFolderId');
  await trySearchByPathPartId(id2, 'file-controller默认parentFolderId');

  console.log('\n========================================');
  console.log('  排查完成');
  console.log('========================================');
}

main().catch(console.error);
