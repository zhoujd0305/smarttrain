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
const ROOT_FOLDER_PATH_PART_ID = '019ce501-95ac-72af-a7f1-5f5f686e5c51';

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
    SELECT id, title, ks_folder_id, status, type
    FROM courses
    WHERE status IN ('published', 'draft')
    ORDER BY title
  `;
  const courseResult = await client.query(courseQuery);

  const fileQuery = `
    SELECT id, original_name, course_id, ks_document_id, resource_type, mimetype, status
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

// 在KS中搜索与课程同名的文件夹（精确匹配）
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

// 获取文档详情
async function getDocumentDetails(documentId: string): Promise<any | null> {
  try {
    const response = await ksClient.get(`/v1/documents/${documentId}`);
    return response.data;
  } catch {
    return null;
  }
}

// 检查文档状态是否正常
function isDocumentStatusNormal(doc: any): boolean {
  if (!doc) return false;
  // 新版KS文档状态：检查 active_version 是否存在
  if (doc.active_version && doc.active_version.id) return true;
  // 也可以检查 pipeline_state
  const status = doc.active_version?.metadata?.pipeline_state?.status;
  if (status && status !== 'completed' && status !== 'indexed') {
    return false;
  }
  return true;
}

// 主检查逻辑
async function runCheck() {
  console.log('========================================');
  console.log('  课程KS文件夹严格检查（同名文件夹 + 文件位置）');
  console.log('========================================');
  console.log(`检查时间: ${new Date().toLocaleString('zh-CN')}`);
  console.log(`KS API: ${KS_BASE_URL}`);
  console.log(`根文件夹 path_part_id: ${ROOT_FOLDER_PATH_PART_ID}\n`);

  const dbClient = await createDbClient();
  console.log('✅ 数据库连接成功\n');

  const { courses, filesByCourse } = await queryAllCoursesWithFiles(dbClient);
  console.log(`共查询到 ${courses.length} 门 published/draft 课程\n`);

  // 统计
  let missingFolderId = 0;
  let rootFolderId = 0;
  let noSameNameFolderInKS = 0;
  let folderIdMismatch = 0;
  let correctFolder = 0;

  let fileMissingDocId = 0;
  let fileInWrongFolder = 0;
  let fileStatusAbnormal = 0;
  let fileCorrect = 0;

  const courseAnomalies: any[] = [];
  const fileAnomalies: any[] = [];

  for (const course of courses) {
    const courseFiles = filesByCourse[course.id] || [];
    let courseHasIssue = false;

    console.log(`\n📚 课程: ${course.title} (状态: ${course.status})`);

    // ===== 1. 检查课程 ksFolderId =====
    if (!course.ks_folder_id) {
      missingFolderId++;
      courseHasIssue = true;
      courseAnomalies.push({
        type: 'missing_folder_id',
        title: course.title,
        courseId: course.id,
        detail: '课程没有ksFolderId',
      });
      console.log(`   ❌ [异常] 课程没有ksFolderId`);
    } else if (course.ks_folder_id === ROOT_FOLDER_PATH_PART_ID) {
      rootFolderId++;
      courseHasIssue = true;
      courseAnomalies.push({
        type: 'root_folder_id',
        title: course.title,
        courseId: course.id,
        ksFolderId: course.ks_folder_id,
        detail: 'ksFolderId指向根文件夹，而非课程同名子文件夹',
      });
      console.log(`   ❌ [异常] ksFolderId指向根文件夹 (${ROOT_FOLDER_PATH_PART_ID})`);
    }

    // ===== 2. 在KS中搜索同名文件夹 =====
    const ksFolder = await searchKSFolderByName(course.title);
    if (!ksFolder) {
      noSameNameFolderInKS++;
      courseHasIssue = true;
      courseAnomalies.push({
        type: 'no_same_name_folder',
        title: course.title,
        courseId: course.id,
        detail: 'KS中不存在与课程同名的文件夹',
      });
      console.log(`   ❌ [异常] KS中不存在与课程同名的文件夹`);
    } else {
      console.log(`   ✅ KS中存在同名文件夹 (path_part_id: ${ksFolder.path_part_id})`);

      // 检查数据库的 ksFolderId 是否与KS同名文件夹匹配
      if (course.ks_folder_id && course.ks_folder_id !== ksFolder.path_part_id) {
        folderIdMismatch++;
        courseHasIssue = true;
        courseAnomalies.push({
          type: 'folder_id_mismatch',
          title: course.title,
          courseId: course.id,
          dbKsFolderId: course.ks_folder_id,
          ksFolderPathPartId: ksFolder.path_part_id,
          ksFolderId: ksFolder.id,
          detail: `数据库ksFolderId (${course.ks_folder_id}) 与KS同名文件夹的path_part_id (${ksFolder.path_part_id}) 不一致`,
        });
        console.log(`   ❌ [异常] 数据库ksFolderId与KS同名文件夹不匹配`);
        console.log(`       数据库: ${course.ks_folder_id}`);
        console.log(`       KS实际: ${ksFolder.path_part_id}`);
      } else if (course.ks_folder_id === ksFolder.path_part_id) {
        correctFolder++;
        console.log(`   ✅ 数据库ksFolderId与KS同名文件夹匹配`);
      }
    }

    // ===== 3. 检查课程文件 =====
    const expectedFolderId = ksFolder ? ksFolder.path_part_id : (course.ks_folder_id || null);

    for (const file of courseFiles) {
      // 跳过非文档类资源？不，用户说所有文件资源
      // 但视频类通常不上传KS，这里先检查所有有ksDocumentId的文件，以及缺失的

      if (!file.ks_document_id) {
        // 判断是否是应该上传KS的文件类型
        const isDocumentType = file.mimetype?.includes('pdf') || file.mimetype?.includes('ppt') || file.mimetype?.includes('doc') || file.mimetype?.includes('text');
        // 视频类缺失可以记录但不强标异常？用户说"课程文件资源"，都算上
        fileMissingDocId++;
        fileAnomalies.push({
          type: 'missing_doc_id',
          courseTitle: course.title,
          courseId: course.id,
          fileName: file.original_name,
          fileId: file.id,
          mimetype: file.mimetype,
          detail: '文件没有ksDocumentId（未上传到KS）',
        });
        console.log(`   ❌ [文件异常] ${file.original_name} - 没有ksDocumentId`);
        continue;
      }

      // 获取文档详情，检查位置和状态
      const doc = await getDocumentDetails(file.ks_document_id);
      if (!doc) {
        fileStatusAbnormal++;
        fileAnomalies.push({
          type: 'doc_not_found',
          courseTitle: course.title,
          courseId: course.id,
          fileName: file.original_name,
          fileId: file.id,
          ksDocumentId: file.ks_document_id,
          detail: 'ksDocumentId在KS中无法获取详情（可能已被删除）',
        });
        console.log(`   ❌ [文件异常] ${file.original_name} - KS文档获取失败 (${file.ks_document_id})`);
        continue;
      }

      // 检查文档是否在正确的文件夹下
      const docParentPathPartId = doc.parent_path_part_id || null;
      const expectedParentId = ksFolder ? ksFolder.path_part_id : (course.ks_folder_id || null);

      if (expectedParentId && docParentPathPartId !== expectedParentId) {
        fileInWrongFolder++;
        fileAnomalies.push({
          type: 'wrong_folder',
          courseTitle: course.title,
          courseId: course.id,
          fileName: file.original_name,
          fileId: file.id,
          ksDocumentId: file.ks_document_id,
          expectedFolder: expectedParentId,
          actualFolder: docParentPathPartId || '(未知)',
          detail: `文档位于错误的文件夹下 (期望: ${expectedParentId}, 实际: ${docParentPathPartId || '未知'})`,
        });
        console.log(`   ❌ [文件异常] ${file.original_name} - 不在正确的文件夹下`);
        console.log(`       期望父文件夹: ${expectedParentId}`);
        console.log(`       实际父文件夹: ${docParentPathPartId || '(未知)'}`);
      } else {
        // 检查文档状态
        if (!isDocumentStatusNormal(doc)) {
          fileStatusAbnormal++;
          fileAnomalies.push({
            type: 'status_abnormal',
            courseTitle: course.title,
            courseId: course.id,
            fileName: file.original_name,
            fileId: file.id,
            ksDocumentId: file.ks_document_id,
            detail: '文档在KS中的状态异常',
          });
          console.log(`   ⚠️ [文件异常] ${file.original_name} - KS文档状态异常`);
        } else {
          fileCorrect++;
          console.log(`   ✅ [文件正常] ${file.original_name}`);
        }
      }
    }

    if (courseFiles.length === 0) {
      console.log(`   ⚠️ 课程无任何关联文件`);
    }
  }

  await dbClient.end();

  // ===== 汇总报告 =====
  console.log('\n\n========================================');
  console.log('  检查结果汇总');
  console.log('========================================');

  console.log('\n【课程KS文件夹检查】');
  console.log(`总课程数: ${courses.length}`);
  console.log(`✅ 正确的同名文件夹: ${correctFolder}`);
  console.log(`❌ 缺失ksFolderId: ${missingFolderId}`);
  console.log(`❌ ksFolderId指向根文件夹: ${rootFolderId}`);
  console.log(`❌ KS中无同名文件夹: ${noSameNameFolderInKS}`);
  console.log(`❌ ksFolderId与KS同名文件夹不匹配: ${folderIdMismatch}`);

  console.log('\n【课程文件检查】');
  const totalFiles = fileCorrect + fileMissingDocId + fileInWrongFolder + fileStatusAbnormal;
  console.log(`总文件数: ${totalFiles}`);
  console.log(`✅ 完全正常: ${fileCorrect}`);
  console.log(`❌ 缺失ksDocumentId: ${fileMissingDocId}`);
  console.log(`❌ 在错误的文件夹下: ${fileInWrongFolder}`);
  console.log(`❌ KS文档状态异常/获取失败: ${fileStatusAbnormal}`);

  if (courseAnomalies.length > 0) {
    console.log('\n----------------------------------------');
    console.log('  课程文件夹异常清单');
    console.log('----------------------------------------');
    for (const item of courseAnomalies) {
      const typeLabel =
        item.type === 'missing_folder_id' ? '缺失ksFolderId' :
        item.type === 'root_folder_id' ? '指向根文件夹' :
        item.type === 'no_same_name_folder' ? 'KS无同名文件夹' :
        item.type === 'folder_id_mismatch' ? 'ID不匹配' : '未知';
      console.log(`\n[${typeLabel}] ${item.title}`);
      console.log(`    course_id: ${item.courseId}`);
      if (item.ksFolderId) console.log(`    数据库ksFolderId: ${item.ksFolderId}`);
      if (item.dbKsFolderId) console.log(`    数据库ksFolderId: ${item.dbKsFolderId}`);
      if (item.ksFolderPathPartId) console.log(`    KS同名文件夹path_part_id: ${item.ksFolderPathPartId}`);
      console.log(`    原因: ${item.detail}`);
    }
  }

  if (fileAnomalies.length > 0) {
    console.log('\n----------------------------------------');
    console.log('  文件异常清单');
    console.log('----------------------------------------');
    for (const item of fileAnomalies) {
      const typeLabel =
        item.type === 'missing_doc_id' ? '缺失ksDocumentId' :
        item.type === 'doc_not_found' ? 'KS文档不存在' :
        item.type === 'wrong_folder' ? '位置错误' :
        item.type === 'status_abnormal' ? '状态异常' : '未知';
      console.log(`\n[${typeLabel}] ${item.fileName}`);
      console.log(`    course:       ${item.courseTitle} (${item.courseId})`);
      console.log(`    file_id:      ${item.fileId}`);
      if (item.ksDocumentId) console.log(`    ksDocumentId: ${item.ksDocumentId}`);
      if (item.mimetype) console.log(`    mimetype:     ${item.mimetype}`);
      if (item.expectedFolder) console.log(`    期望文件夹:   ${item.expectedFolder}`);
      if (item.actualFolder) console.log(`    实际文件夹:   ${item.actualFolder}`);
      console.log(`    原因:         ${item.detail}`);
    }
  }

  if (courseAnomalies.length === 0 && fileAnomalies.length === 0) {
    console.log('\n✅ 所有课程和文件均完全符合规范');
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
