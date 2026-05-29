import { Client } from 'pg';
import axios from 'axios';
import dotenv from 'dotenv';
import path from 'path';

// 加载环境变量
const envPath = path.resolve(__dirname, '../.env');
dotenv.config({ path: envPath });

// KS API 配置
const NEW_KS_BASE_URL = 'https://ks2.newbund31.com:58000';
const API_KEY = 'sk-user-47cfd58e7f7eebf5d2a825c200a5028852b9ec24cf4c08622f9433d85f7dc130';
const TRAINING_COURSE_PATH_PART_ID = '019ce501-95ac-72af-a7f1-5f5f686e5c51';

// 要检查的课程名称
const COURSE_NAMES = ['定期测试使用【可忽略】'];

// KS API 客户端
const ksClient = axios.create({
  baseURL: NEW_KS_BASE_URL,
  headers: {
    Authorization: `Bearer ${API_KEY}`,
    'Content-Type': 'application/json',
  },
  timeout: 60000,
});

// 数据库客户端
async function createDbClient() {
  const client = new Client({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    database: process.env.DB_NAME || 'smarttrain',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
  });
  await client.connect();
  return client;
}

// 查询本地数据库中的课程信息
async function queryLocalCourses(client: Client, names: string[]): Promise<any[]> {
  const placeholders = names.map((_, i) => `$${i + 1}`).join(',');
  const query = `
    SELECT id, title, ks_folder_id, status, type, author, created_at, updated_at
    FROM courses
    WHERE title IN (${placeholders})
  `;
  const result = await client.query(query, names);
  return result.rows;
}

// 在KS中搜索文件夹
async function searchKSFolderByName(name: string): Promise<any | null> {
  try {
    const response = await ksClient.get('/v1/folders/search', {
      params: {
        name_like: name,
        part_type: 'FOLDER',
        limit: 20,
      },
    });

    const items = response.data?.items || [];
    // 精确匹配名称
    const exactMatch = items.find((item: any) => item.name === name);
    if (exactMatch) return exactMatch;

    // 如果没有精确匹配，返回第一个包含该名称的
    const partialMatch = items.find((item: any) => item.name?.includes(name));
    return partialMatch || null;
  } catch (error: any) {
    console.error(`   搜索KS文件夹失败: ${error.message}`);
    if (error.response) {
      console.error(`   状态码: ${error.response.status}`);
    }
    return null;
  }
}

// 获取文件夹内容
async function getFolderContents(folderId: string): Promise<any[]> {
  try {
    const response = await ksClient.get(`/v1/folders/${folderId}/contents`);
    return response.data?.items || [];
  } catch (error: any) {
    console.error(`   获取文件夹内容失败: ${error.message}`);
    if (error.response) {
      console.error(`   状态码: ${error.response.status}`);
      console.error(`   响应:`, JSON.stringify(error.response.data, null, 2));
    }
    return [];
  }
}

// 通过 path_part_id 获取 folder_id
async function getFolderIdByPathPartId(pathPartId: string): Promise<string | null> {
  try {
    // 尝试从根文件夹开始查找
    const rootResponse = await ksClient.get('/v1/folders');
    if (rootResponse.data?.items) {
      for (const folder of rootResponse.data.items) {
        if (folder.path_part_id === pathPartId) {
          return folder.id;
        }
      }
    }
    return null;
  } catch {
    return null;
  }
}

// 获取文档详情
async function getDocumentDetails(documentId: string): Promise<any | null> {
  try {
    const response = await ksClient.get(`/v1/documents/${documentId}`);
    return response.data;
  } catch {
    return null;
  }
}

// 主检查逻辑
async function runCheck() {
  console.log('========================================');
  console.log('  课程KS状态检查报告');
  console.log('========================================');
  console.log(`检查时间: ${new Date().toLocaleString('zh-CN')}`);
  console.log(`KS API: ${NEW_KS_BASE_URL}`);
  console.log(`培训课程根文件夹: ${TRAINING_COURSE_PATH_PART_ID}`);
  console.log('');

  let dbClient: Client | null = null;

  try {
    dbClient = await createDbClient();
    console.log('✅ 数据库连接成功\n');
  } catch (error: any) {
    console.error(`❌ 数据库连接失败: ${error.message}`);
    console.log('   将仅检查KS中的文件夹状态\n');
  }

  let localCourses: any[] = [];
  if (dbClient) {
    try {
      localCourses = await queryLocalCourses(dbClient, COURSE_NAMES);
    } catch (error: any) {
      console.error(`❌ 查询本地课程失败: ${error.message}`);
    }
  }

  for (const courseName of COURSE_NAMES) {
    console.log('----------------------------------------');
    console.log(`📚 课程: ${courseName}`);
    console.log('----------------------------------------');

    // 1. 本地数据库信息
    const localCourse = localCourses.find((c) => c.title === courseName);
    if (localCourse) {
      console.log('[本地数据库]');
      console.log(`  课程ID:        ${localCourse.id}`);
      console.log(`  ksFolderId:    ${localCourse.ks_folder_id || '(空)'}`);
      console.log(`  状态:          ${localCourse.status}`);
      console.log(`  类型:          ${localCourse.type}`);
      console.log(`  作者:          ${localCourse.author}`);
      console.log(`  创建时间:      ${localCourse.created_at}`);
    } else {
      console.log('[本地数据库]');
      console.log('  ⚠️ 未找到该课程');
    }

    console.log('');
    console.log('[KS知识库]');

    // 2. KS文件夹搜索
    const ksFolder = await searchKSFolderByName(courseName);

    if (ksFolder) {
      console.log(`  ✅ 找到文件夹`);
      console.log(`     名称:       ${ksFolder.name}`);
      console.log(`     folder_id:  ${ksFolder.id}`);
      console.log(`     path_part_id: ${ksFolder.path_part_id}`);
      console.log(`     父文件夹:   ${ksFolder.parent_path_part_id || '(根目录)'}`);
      console.log(`     创建时间:   ${ksFolder.created_at || 'N/A'}`);

      // 验证与本地数据库的关联
      if (localCourse?.ks_folder_id) {
        if (localCourse.ks_folder_id === ksFolder.path_part_id) {
          console.log(`     关联验证:   ✅ 本地ksFolderId与KS文件夹匹配`);
        } else {
          console.log(`     关联验证:   ❌ 不匹配`);
          console.log(`                本地: ${localCourse.ks_folder_id}`);
          console.log(`                KS:   ${ksFolder.path_part_id}`);
        }
      }

      // 3. 检查文件夹内容
      const items = await getFolderContents(ksFolder.id);
      const documents = items.filter((item: any) => item.part_type === 'DOCUMENT');
      const subfolders = items.filter((item: any) => item.part_type === 'FOLDER');

      console.log('');
      console.log(`  📁 文件夹内容:`);
      console.log(`     总项目数:   ${items.length}`);
      console.log(`     文档数:     ${documents.length}`);
      console.log(`     子文件夹数: ${subfolders.length}`);

      if (documents.length > 0) {
        console.log('');
        console.log('  📄 文档列表:');
        for (let i = 0; i < documents.length; i++) {
          const doc = documents[i];
          const status = doc.active_version?.metadata?.pipeline_state?.status || '未知';
          console.log(`     [${i + 1}] ${doc.name}`);
          console.log(`         document_id: ${doc.id}`);
          console.log(`         path_part_id:  ${doc.path_part_id}`);
          console.log(`         状态:          ${status}`);

          // 获取更详细的文档信息
          const details = await getDocumentDetails(doc.id);
          if (details) {
            const pageCount = details.active_version?.metadata?.page_count || 'N/A';
            const chunkCount = details.active_version?.metadata?.chunk_count || 'N/A';
            console.log(`         页数:          ${pageCount}`);
            console.log(`         chunk数:       ${chunkCount}`);
          }
        }
      } else {
        console.log('');
        console.log('  ⚠️ 文件夹中没有文档');
      }

      if (subfolders.length > 0) {
        console.log('');
        console.log('  📂 子文件夹列表:');
        subfolders.forEach((folder: any, index: number) => {
          console.log(`     [${index + 1}] ${folder.name} (${folder.path_part_id})`);
        });
      }
    } else {
      console.log('  ❌ 在KS中未找到对应文件夹');

      // 尝试通过本地ksFolderId查找
      if (localCourse?.ks_folder_id) {
        console.log('');
        console.log(`  🔍 尝试通过本地ksFolderId查找: ${localCourse.ks_folder_id}`);
        const resolvedFolderId = await getFolderIdByPathPartId(localCourse.ks_folder_id);
        if (resolvedFolderId) {
          console.log(`     ✅ 解析到 folder_id: ${resolvedFolderId}`);
          const items = await getFolderContents(resolvedFolderId);
          const documents = items.filter((item: any) => item.part_type === 'DOCUMENT');
          console.log(`     文档数: ${documents.length}`);
          documents.forEach((doc: any, index: number) => {
            console.log(`     [${index + 1}] ${doc.name}`);
          });
        } else {
          console.log(`     ❌ 无法通过 path_part_id 解析到 folder_id`);
          console.log(`        原因: 该文件夹可能不在根文件夹的前20个结果中`);
        }
      }
    }

    console.log('');
  }

  // 清理
  if (dbClient) {
    await dbClient.end();
  }

  console.log('========================================');
  console.log('  检查完成');
  console.log('========================================');
}

runCheck()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('脚本执行失败:', error);
    process.exit(1);
  });
