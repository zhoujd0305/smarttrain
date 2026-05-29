import axios from 'axios';

const KS_BASE_URL = 'https://ks2.newbund31.com:58000';
const API_KEY = 'sk-user-47cfd58e7f7eebf5d2a825c200a5028852b9ec24cf4c08622f9433d85f7dc130';

const ksClient = axios.create({
  baseURL: KS_BASE_URL,
  headers: {
    Authorization: `Bearer ${API_KEY}`,
    'Content-Type': 'application/json',
  },
  timeout: 60000,
});

async function listFolderContents(folderId: string, label: string) {
  console.log(`\n=== ${label} (folder_id: ${folderId}) ===`);
  try {
    const response = await ksClient.get(`/v1/folders/${folderId}/contents`);
    const items = response.data?.items || [];
    console.log(`项目数: ${items.length}`);
    items.forEach((item: any, i: number) => {
      console.log(`   [${i+1}] ${item.name} (${item.part_type})`);
      console.log(`       folder_id:      ${item.id}`);
      console.log(`       path_part_id:   ${item.path_part_id}`);
    });
    return items;
  } catch (error: any) {
    console.log(`❌ 失败: ${error.response?.status || error.message}`);
    if (error.response?.data) {
      console.log('   响应:', JSON.stringify(error.response.data, null, 2));
    }
    return [];
  }
}

async function getDocument(docId: string, label: string) {
  console.log(`\n=== ${label} (document_id: ${docId}) ===`);
  try {
    const response = await ksClient.get(`/v1/documents/${docId}`);
    console.log('✅ 文档存在');
    console.log('   数据:', JSON.stringify(response.data, null, 2).substring(0, 800));
    return response.data;
  } catch (error: any) {
    console.log(`❌ 失败: ${error.response?.status || error.message}`);
    return null;
  }
}

async function main() {
  console.log('========================================');
  console.log('  KS文件夹结构深度排查');
  console.log('========================================');

  // 1. 获取根文件夹
  const rootResponse = await ksClient.get('/v1/folders');
  const rootItems = rootResponse.data?.items || [];

  const sharedFolder = rootItems.find((item: any) => item.name === 'shared');
  if (!sharedFolder) {
    console.log('❌ 未找到shared文件夹');
    return;
  }

  console.log(`\nshared文件夹:`);
  console.log(`   folder_id: ${sharedFolder.id}`);
  console.log(`   path_part_id: ${sharedFolder.path_part_id}`);

  // 2. 获取shared下的内容
  const sharedContents = await listFolderContents(sharedFolder.id, 'shared文件夹内容');

  // 3. 查找培训课程文件夹
  const trainingFolder = sharedContents.find(
    (item: any) => item.name === '培训课程' || item.path_part_id === '019ce501-95ac-72af-a7f1-5f5f686e5c51'
  );

  if (!trainingFolder) {
    console.log('\n❌ 在shared下未找到"培训课程"文件夹');
    console.log('   shared下所有文件夹名称:', sharedContents.filter((i: any) => i.part_type === 'FOLDER').map((i: any) => i.name));
    return;
  }

  console.log(`\n✅ 找到培训课程文件夹:`);
  console.log(`   name: ${trainingFolder.name}`);
  console.log(`   folder_id: ${trainingFolder.id}`);
  console.log(`   path_part_id: ${trainingFolder.path_part_id}`);

  // 4. 获取培训课程下的内容（只看前20个）
  const trainingContents = await listFolderContents(trainingFolder.id, '培训课程文件夹内容');

  // 5. 查找是否有名字包含 "定期测试" 的文件夹
  const testFolders = trainingContents.filter(
    (item: any) => item.part_type === 'FOLDER' && item.name?.includes('定期')
  );
  if (testFolders.length > 0) {
    console.log('\n=== 找到"定期测试"相关文件夹 ===');
    testFolders.forEach((f: any) => {
      console.log(`   ${f.name}: folder_id=${f.id}, path_part_id=${f.path_part_id}`);
    });
  }

  // 6. 尝试查找旧的ID
  const oldIds = ['4ef03002-f1dc-47f1-bbc7-738226daf0ff', 'a93f350c-e9f0-435d-9c53-41db77dd54e9'];
  console.log('\n=== 在培训课程文件夹中查找旧ID ===');
  for (const oldId of oldIds) {
    const match = trainingContents.find(
      (item: any) => item.path_part_id === oldId || item.id === oldId
    );
    if (match) {
      console.log(`✅ ${oldId} -> ${match.name} (${match.part_type})`);
    } else {
      console.log(`❌ ${oldId} -> 未找到`);
    }
  }

  console.log('\n========================================');
  console.log('  排查完成');
  console.log('========================================');
}

main().catch(console.error);
