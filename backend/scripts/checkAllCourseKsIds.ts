import { Client } from 'pg';
import axios from 'axios';
import dotenv from 'dotenv';
import path from 'path';

// 加载环境变量
const envPath = path.resolve(__dirname, '../.env');
dotenv.config({ path: envPath });

// KS API 配置
const KS_BASE_URL = process.env.KS_BASE_URL || 'https://ks2.newbund31.com:58000';
const API_KEY = process.env.KS_API_KEY || 'sk-user-47cfd58e7f7eebf5d2a825c200a5028852b9ec24cf4c08622f9433d85f7dc130';

// 数据库配置
const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  database: process.env.DB_NAME || 'smarttrain',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '',
};

// KS API 客户端
const ksClient = axios.create({
  baseURL: KS_BASE_URL,
  headers: {
    Authorization: `Bearer ${API_KEY}`,
    'Content-Type': 'application/json',
  },
  timeout: 60000,
});

// 数据库客户端
async function createDbClient() {
  const client = new Client(DB_CONFIG);
  await client.connect();
  return client;
}

// 查询所有课程及其文件
async function queryAllCoursesWithFiles(client: Client) {
  const courseQuery = `
    SELECT id, title, ks_folder_id, status, type, author, created_at, updated_at
    FROM courses
    ORDER BY title
  `;
  const courseResult = await client.query(courseQuery);

  const fileQuery = `
    SELECT id, original_name, course_id, ks_document_id, resource_type, mimetype, created_at
    FROM files
    WHERE status = 'active'
    ORDER BY course_id, created_at
  `;
  const fileResult = await client.query(fileQuery);

  const filesByCourse: { [courseId: string]: any[] } = {};
  for (const f of fileResult.rows) {
    if (!filesByCourse[f.course_id]) filesByCourse[f.course_id] = [];
    filesByCourse[f.course_id].push(f);
  }

  return { courses: courseResult.rows, filesByCourse };
}

// 在KS中搜索文件夹（通过名称精确匹配）
async function searchKSFolderByName(name: string): Promise<any | null> {
  try {
    const response = await ksClient.get('/v1/folders/search', {
      params: { name_like: name, part_type: 'FOLDER', limit: 20 },
    });
    const items = response.data?.items || [];
    return items.find((item: any) => item.name === name) || null;
  } catch {
    return null;
  }
}

// 通过 path_part_id 获取 folder_id（验证文件夹是否存在）
async function getFolderIdByPathPartId(pathPartId: string): Promise<string | null> {
  try {
    // 先从根文件夹查找
    const rootResponse = await ksClient.get('/v1/folders', { params: { limit: 100 } });
    if (rootResponse.data?.items) {
      for (const folder of rootResponse.data.items) {
        if (folder.path_part_id === pathPartId) return folder.id;
        // 递归查找一级子文件夹
        if (folder.id) {
          try {
            const childResponse = await ksClient.get(`/v1/folders/${folder.id}/contents`, { params: { limit: 100 } });
            if (childResponse.data?.items) {
              for (const child of childResponse.data.items) {
                if (child.part_type === 'FOLDER' && child.path_part_id === pathPartId) {
                  return child.id;
                }
              }
            }
          } catch {
            // ignore
          }
        }
      }
    }
    return null;
  } catch {
    return null;
  }
}

// 检查文档是否存在
async function checkDocumentExists(documentId: string): Promise<boolean> {
  try {
    const response = await ksClient.get(`/v1/documents/${documentId}`);
    return response.status === 200;
  } catch {
    return false;
  }
}

// 主检查逻辑
async function runCheck() {
  console.log('========================================');
  console.log('  课程KS文件夹ID & 文件ksDocumentID 全量检查');
  console.log('========================================');
  console.log(`检查时间: ${new Date().toLocaleString('zh-CN')}`);
  console.log(`KS API: ${KS_BASE_URL}\n`);

  const dbClient = await createDbClient();
  console.log('✅ 数据库连接成功\n');

  const { courses, filesByCourse } = await queryAllCoursesWithFiles(dbClient);
  console.log(`共查询到 ${courses.length} 门课程\n`);

  // 统计
  let courseWithMissingFolderId = 0;
  let courseWithInvalidFolderId = 0;
  let fileWithMissingDocId = 0;
  let fileWithInvalidDocId = 0;

  const courseFolderAnomalies: any[] = [];
  const fileDocAnomalies: any[] = [];

  for (const course of courses) {
    const courseFiles = filesByCourse[course.id] || [];

    // ===== 检查课程 ksFolderId =====
    if (!course.ks_folder_id) {
      courseWithMissingFolderId++;
      courseFolderAnomalies.push({
        type: 'missing_folder_id',
        courseId: course.id,
        title: course.title,
        status: course.status,
        detail: '课程没有ksFolderId',
      });
      console.log(`❌ [课程无ksFolderId] ${course.title} (ID: ${course.id}, 状态: ${course.status})`);
    } else {
      const folderId = await getFolderIdByPathPartId(course.ks_folder_id);
      if (!folderId) {
        // 尝试用名称搜索一次作为补充验证
        const byName = await searchKSFolderByName(course.title);
        if (byName && byName.path_part_id === course.ks_folder_id) {
          // 搜索到了，说明 path_part_id 存在但 getFolderIdByPathPartId 没解析到（可能在更深的子层级）
          console.log(`⚠️ [课程ksFolderId深层存在] ${course.title} (path_part_id: ${course.ks_folder_id})`);
        } else {
          courseWithInvalidFolderId++;
          courseFolderAnomalies.push({
            type: 'invalid_folder_id',
            courseId: course.id,
            title: course.title,
            status: course.status,
            ksFolderId: course.ks_folder_id,
            detail: 'ksFolderId在KS中不存在',
          });
          console.log(`❌ [课程ksFolderId无效] ${course.title} (ksFolderId: ${course.ks_folder_id}, 状态: ${course.status})`);
        }
      } else {
        // 文件夹存在，正常
      }
    }

    // ===== 检查课程关联文件的 ksDocumentId =====
    for (const file of courseFiles) {
      if (!file.ks_document_id) {
        fileWithMissingDocId++;
        fileDocAnomalies.push({
          type: 'missing_doc_id',
          courseId: course.id,
          courseTitle: course.title,
          fileId: file.id,
          fileName: file.original_name,
          resourceType: file.resource_type,
          detail: '文件没有ksDocumentId',
        });
        console.log(`   ❌ [文件无ksDocumentId] ${file.original_name} (fileId: ${file.id}, 课程: ${course.title})`);
      } else {
        const exists = await checkDocumentExists(file.ks_document_id);
        if (!exists) {
          fileWithInvalidDocId++;
          fileDocAnomalies.push({
            type: 'invalid_doc_id',
            courseId: course.id,
            courseTitle: course.title,
            fileId: file.id,
            fileName: file.original_name,
            ksDocumentId: file.ks_document_id,
            resourceType: file.resource_type,
            detail: 'ksDocumentId在KS中不存在',
          });
          console.log(`   ❌ [文件ksDocumentId无效] ${file.original_name} (ksDocumentId: ${file.ks_document_id}, 课程: ${course.title})`);
        }
      }
    }

    if (courseFiles.length === 0 && course.ks_folder_id) {
      console.log(`⚠️ [课程无关联文件] ${course.title} (ID: ${course.id})`);
    }
  }

  await dbClient.end();

  // ===== 汇总报告 =====
  console.log('\n========================================');
  console.log('  检查结果汇总');
  console.log('========================================');
  console.log(`总课程数: ${courses.length}`);
  console.log(`课程ksFolderId缺失: ${courseWithMissingFolderId}`);
  console.log(`课程ksFolderId无效(KS中不存在): ${courseWithInvalidFolderId}`);
  console.log(`文件ksDocumentId缺失: ${fileWithMissingDocId}`);
  console.log(`文件ksDocumentId无效(KS中不存在): ${fileWithInvalidDocId}`);

  if (courseFolderAnomalies.length > 0) {
    console.log('\n----------------------------------------');
    console.log('  课程KS文件夹异常清单');
    console.log('----------------------------------------');
    for (const item of courseFolderAnomalies) {
      console.log(`\n[${item.type === 'missing_folder_id' ? '缺失' : '无效'}] ${item.title}`);
      console.log(`    course_id:  ${item.courseId}`);
      console.log(`    状态:       ${item.status}`);
      if (item.ksFolderId) console.log(`    ksFolderId: ${item.ksFolderId}`);
      console.log(`    原因:       ${item.detail}`);
    }
  }

  if (fileDocAnomalies.length > 0) {
    console.log('\n----------------------------------------');
    console.log('  文件KS文档异常清单');
    console.log('----------------------------------------');
    for (const item of fileDocAnomalies) {
      console.log(`\n[${item.type === 'missing_doc_id' ? '缺失' : '无效'}] ${item.fileName}`);
      console.log(`    file_id:      ${item.fileId}`);
      console.log(`    course_id:    ${item.courseId}`);
      console.log(`    课程名称:     ${item.courseTitle}`);
      console.log(`    resourceType: ${item.resourceType}`);
      if (item.ksDocumentId) console.log(`    ksDocumentId: ${item.ksDocumentId}`);
      console.log(`    原因:         ${item.detail}`);
    }
  }

  if (courseFolderAnomalies.length === 0 && fileDocAnomalies.length === 0) {
    console.log('\n✅ 所有课程的KS文件夹ID和文件的ksDocumentID均正常');
  }

  console.log('\n========================================');
  console.log('  检查完成');
  console.log('========================================');
}

runCheck()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('脚本执行失败:', error);
    process.exit(1);
  });
