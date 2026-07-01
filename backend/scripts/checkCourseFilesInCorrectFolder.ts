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

// 查询所有课程及其已上传KS的文件
async function queryCoursesWithKsFiles(client: Client) {
  const query = `
    SELECT
      c.id AS course_id,
      c.title AS course_title,
      c.ks_folder_id,
      c.status,
      f.id AS file_id,
      f.original_name AS file_name,
      f.ks_document_id,
      f.resource_type
    FROM courses c
    LEFT JOIN files f ON f.course_id = c.id AND f.ks_document_id IS NOT NULL
    WHERE c.status IN ('published', 'draft')
    ORDER BY c.title, f.created_at
  `;
  const result = await client.query(query);

  const coursesMap: { [key: string]: any } = {};
  for (const row of result.rows) {
    if (!coursesMap[row.course_id]) {
      coursesMap[row.course_id] = {
        id: row.course_id,
        title: row.course_title,
        ksFolderId: row.ks_folder_id,
        status: row.status,
        files: [],
      };
    }
    if (row.file_id) {
      coursesMap[row.course_id].files.push({
        id: row.file_id,
        name: row.file_name,
        ksDocumentId: row.ks_document_id,
        resourceType: row.resource_type,
      });
    }
  }

  return Object.values(coursesMap);
}

// 获取文档详情
async function getDocumentDetails(documentId: string): Promise<any | null> {
  try {
    const response = await ksClient.get(`/v1/documents/${documentId}`);
    return response.data;
  } catch (error: any) {
    console.error(`   获取文档详情失败 (${documentId}): ${error.message}`);
    return null;
  }
}

// 获取文件夹详情（用于解析 path_part_id -> folder 信息）
async function getFolderDetails(folderId: string): Promise<any | null> {
  try {
    const response = await ksClient.get(`/v1/folders/${folderId}`);
    return response.data;
  } catch {
    return null;
  }
}

// 通过 path_part_id 获取 folder_id
async function getFolderIdByPathPartId(pathPartId: string): Promise<string | null> {
  try {
    const rootResponse = await ksClient.get('/v1/folders', { params: { limit: 100 } });
    if (rootResponse.data?.items) {
      for (const folder of rootResponse.data.items) {
        if (folder.path_part_id === pathPartId) return folder.id;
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

// 主检查逻辑
async function runCheck() {
  console.log('========================================');
  console.log('  课程KS文件位置正确性检查');
  console.log('========================================');
  console.log(`检查时间: ${new Date().toLocaleString('zh-CN')}`);
  console.log(`KS API: ${KS_BASE_URL}\n`);

  const dbClient = await createDbClient();
  console.log('✅ 数据库连接成功\n');

  const courses = await queryCoursesWithKsFiles(dbClient);
  console.log(`共查询到 ${courses.length} 门有KS文件记录的课程\n`);

  let totalCheckedFiles = 0;
  let misplacedFiles = 0;
  let missingDocDetails = 0;
  const anomalies: any[] = [];

  for (const course of courses) {
    if (!course.ksFolderId) {
      console.log(`⚠️ [课程无ksFolderId，跳过] ${course.title}`);
      continue;
    }
    if (course.files.length === 0) {
      continue;
    }

    console.log(`\n📚 课程: ${course.title}`);
    console.log(`   ksFolderId: ${course.ksFolderId}`);
    console.log(`   已上传KS的文件数: ${course.files.length}`);

    for (const file of course.files) {
      totalCheckedFiles++;
      const doc = await getDocumentDetails(file.ksDocumentId);

      if (!doc) {
        missingDocDetails++;
        anomalies.push({
          type: 'missing_doc_details',
          courseTitle: course.title,
          courseId: course.id,
          fileName: file.name,
          fileId: file.id,
          ksDocumentId: file.ksDocumentId,
          detail: '无法从KS获取文档详情',
        });
        console.log(`   ❌ [文档详情获取失败] ${file.name} (${file.ksDocumentId})`);
        continue;
      }

      // 检查文档的 parent_path_part_id 是否等于课程的 ksFolderId
      const docParentPathPartId = doc.parent_path_part_id || null;
      const docFolderId = doc.folder_id || null;

      // 如果文档没有 parent_path_part_id，尝试从其他字段推断
      let isInCorrectFolder = false;
      let actualParentId: string | null = null;

      if (docParentPathPartId) {
        actualParentId = docParentPathPartId;
        isInCorrectFolder = docParentPathPartId === course.ksFolderId;
      } else if (docFolderId) {
        // 如果只有 folder_id，尝试获取文件夹的 path_part_id
        const folderDetails = await getFolderDetails(docFolderId);
        if (folderDetails && folderDetails.path_part_id) {
          actualParentId = folderDetails.path_part_id;
          isInCorrectFolder = folderDetails.path_part_id === course.ksFolderId;
        }
      }

      if (!isInCorrectFolder) {
        misplacedFiles++;
        anomalies.push({
          type: 'misplaced',
          courseTitle: course.title,
          courseId: course.id,
          fileName: file.name,
          fileId: file.id,
          ksDocumentId: file.ksDocumentId,
          expectedFolderId: course.ksFolderId,
          actualParentId: actualParentId || '(未知)',
          detail: actualParentId
            ? `文档位于其他文件夹下 (实际父文件夹: ${actualParentId})`
            : '无法确认文档所在文件夹',
        });
        console.log(`   ❌ [文件位置错误] ${file.name}`);
        console.log(`      ksDocumentId: ${file.ksDocumentId}`);
        console.log(`      期望父文件夹: ${course.ksFolderId}`);
        console.log(`      实际父文件夹: ${actualParentId || '(未知)'}`);
      } else {
        console.log(`   ✅ [位置正确] ${file.name}`);
      }
    }
  }

  await dbClient.end();

  // ===== 汇总报告 =====
  console.log('\n\n========================================');
  console.log('  检查结果汇总');
  console.log('========================================');
  console.log(`检查课程数: ${courses.length}`);
  console.log(`检查文件数: ${totalCheckedFiles}`);
  console.log(`位置正确: ${totalCheckedFiles - misplacedFiles - missingDocDetails}`);
  console.log(`位置错误: ${misplacedFiles}`);
  console.log(`文档详情获取失败: ${missingDocDetails}`);

  if (anomalies.length > 0) {
    console.log('\n----------------------------------------');
    console.log('  异常清单');
    console.log('----------------------------------------');
    for (const item of anomalies) {
      console.log(`\n[${item.type === 'misplaced' ? '位置错误' : '详情获取失败'}] ${item.fileName}`);
      console.log(`    课程:         ${item.courseTitle} (${item.courseId})`);
      console.log(`    file_id:      ${item.fileId}`);
      console.log(`    ksDocumentId: ${item.ksDocumentId}`);
      if (item.expectedFolderId) console.log(`    期望文件夹:   ${item.expectedFolderId}`);
      if (item.actualParentId) console.log(`    实际文件夹:   ${item.actualParentId}`);
      console.log(`    原因:         ${item.detail}`);
    }
  } else {
    console.log('\n✅ 所有已上传KS的文件均在对应课程的文件夹下');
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
