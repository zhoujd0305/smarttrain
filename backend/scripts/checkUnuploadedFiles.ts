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

// 查询所有课程及文件
async function queryAllCoursesWithFiles(client: Client): Promise<any[]> {
  const query = `
    SELECT
      c.id AS course_id,
      c.title AS course_title,
      c.ks_folder_id,
      c.status AS course_status,
      f.id AS file_id,
      f.original_name AS file_name,
      f.path AS file_path,
      f.mimetype,
      f.ks_document_id,
      f.resource_type,
      f.created_at AS file_created_at
    FROM courses c
    LEFT JOIN files f ON f.course_id = c.id
    WHERE c.status IN ('published', 'draft')
    ORDER BY c.title, f.created_at
  `;
  const result = await client.query(query);
  return result.rows;
}

// 在KS中搜索文件夹
async function searchKSFolderByName(name: string): Promise<any | null> {
  try {
    const response = await ksClient.get('/v1/folders/search', {
      params: { name_like: name, part_type: 'FOLDER', limit: 20 },
    });
    const items = response.data?.items || [];
    return items.find((item: any) => item.name === name) || null;
  } catch (error: any) {
    return null;
  }
}

// 获取文件夹内容
async function getFolderContents(folderId: string): Promise<any[]> {
  try {
    const response = await ksClient.get(`/v1/folders/${folderId}/contents`);
    return response.data?.items || [];
  } catch {
    return [];
  }
}

// 主检查逻辑
async function runCheck() {
  console.log('========================================');
  console.log('  课程文件未上传KS检查报告');
  console.log('========================================');
  console.log(`检查时间: ${new Date().toLocaleString('zh-CN')}`);
  console.log('');

  const dbClient = await createDbClient();
  console.log('✅ 数据库连接成功\n');

  const rows = await queryAllCoursesWithFiles(dbClient);

  // 按课程分组
  const coursesMap: { [key: string]: any } = {};
  for (const row of rows) {
    const cid = row.course_id;
    if (!coursesMap[cid]) {
      coursesMap[cid] = {
        id: cid,
        title: row.course_title,
        ksFolderId: row.ks_folder_id,
        status: row.course_status,
        files: [],
      };
    }
    if (row.file_id) {
      coursesMap[cid].files.push({
        id: row.file_id,
        name: row.file_name,
        path: row.file_path,
        mimetype: row.mimetype,
        ksDocumentId: row.ks_document_id,
        resourceType: row.resource_type,
        createdAt: row.file_created_at,
      });
    }
  }

  const courseList = Object.values(coursesMap);

  let totalCourses = 0;
  let totalFiles = 0;
  let totalUnuploaded = 0;
  const reportLines: string[] = [];

  for (const course of courseList) {
    const unuploadedFiles = course.files.filter((f: any) => !f.ksDocumentId);
    const uploadedFiles = course.files.filter((f: any) => f.ksDocumentId);

    if (course.files.length === 0) continue;

    totalCourses++;
    totalFiles += course.files.length;
    totalUnuploaded += unuploadedFiles.length;

    reportLines.push('');
    reportLines.push(`----------------------------------------`);
    reportLines.push(`📚 课程: ${course.title}`);
    reportLines.push(`   状态: ${course.status} | ID: ${course.id}`);
    reportLines.push(`   本地文件数: ${course.files.length} | 已上传KS: ${uploadedFiles.length} | 未上传: ${unuploadedFiles.length}`);
    reportLines.push(`   本地ksFolderId: ${course.ksFolderId || '(空)'}`);

    // 检查KS文件夹状态
    const ksFolder = await searchKSFolderByName(course.title);
    if (ksFolder) {
      reportLines.push(`   KS文件夹: ✅ 找到 (${ksFolder.path_part_id})`);
      const items = await getFolderContents(ksFolder.id);
      const docs = items.filter((item: any) => item.part_type === 'DOCUMENT');
      reportLines.push(`   KS文件夹内文档数: ${docs.length}`);

      if (docs.length !== uploadedFiles.length) {
        reportLines.push(`   ⚠️ 数量不一致: 本地记录已上传 ${uploadedFiles.length} 个，KS实际有 ${docs.length} 个`);
      }

      // 列出KS中的文档
      if (docs.length > 0) {
        reportLines.push(`   KS文档列表:`);
        docs.forEach((doc: any, idx: number) => {
          reportLines.push(`     [${idx + 1}] ${doc.name} (ID: ${doc.id})`);
        });
      }
    } else {
      reportLines.push(`   KS文件夹: ❌ 未找到`);
    }

    if (unuploadedFiles.length > 0) {
      reportLines.push(`   ❌ 未上传到KS的文件:`);
      unuploadedFiles.forEach((file: any, idx: number) => {
        reportLines.push(`     [${idx + 1}] ${file.name}`);
        reportLines.push(`         类型: ${file.mimetype} | 资源类型: ${file.resourceType}`);
        reportLines.push(`         本地路径: ${file.path}`);
        reportLines.push(`         file_id: ${file.id}`);
      });
    }
  }

  console.log(`共检查 ${totalCourses} 门有文件的课程，${totalFiles} 个文件`);
  console.log(`其中未上传到KS的文件: ${totalUnuploaded} 个\n`);

  for (const line of reportLines) {
    console.log(line);
  }

  // 汇总清单（仅未上传的）
  console.log('');
  console.log('========================================');
  console.log('  未上传文件汇总清单');
  console.log('========================================');

  let serial = 0;
  for (const course of courseList) {
    const unuploadedFiles = course.files.filter((f: any) => !f.ksDocumentId);
    if (unuploadedFiles.length === 0) continue;

    for (const file of unuploadedFiles) {
      serial++;
      console.log(`\n[${serial}] 课程: ${course.title}`);
      console.log(`    文件: ${file.name}`);
      console.log(`    mimetype: ${file.mimetype}`);
      console.log(`    本地路径: backend/uploads/${file.path}`);
      console.log(`    file_id: ${file.id}`);
      console.log(`    course_id: ${course.id}`);
    }
  }

  if (serial === 0) {
    console.log('\n✅ 所有文件均已上传到KS');
  }

  console.log('');
  console.log('========================================');
  console.log('  检查完成');
  console.log('========================================');

  await dbClient.end();
}

runCheck()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('脚本执行失败:', error);
    process.exit(1);
  });
