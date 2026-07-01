import { Client } from 'pg';
import axios from 'axios';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import FormData from 'form-data';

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

// ===== 课程 ksFolderId 修复映射 =====
const COURSE_FOLDER_FIX_MAP: { [courseId: string]: string } = {
  'b4b4d27a-a41a-4372-adf5-b6bfb6edd3f7': '019f1128-43b6-73dd-980d-f2857e6898a2',
  '0b828a16-b7ed-4f36-8582-686db8b4cac8': '019f1127-e52a-7907-86d6-862ac12df3cc',
  'fddaa387-d0ec-467e-9549-170aba06f196': '019f1126-a114-7fd2-8993-a2dff8bb50de',
  '66347bdb-ec4a-4893-92fe-7b49d9b46a35': '019f1676-9048-757d-860b-651e9108769e',
  'b2a1e65d-906c-40c4-9014-9dcd4285eaa5': '019f1132-871a-70e9-91c4-9901e79f5c49',
  '1172e5d4-80c9-4033-be02-d5afc9307f15': '019f1132-cf39-771c-94e8-1d186a88f327',
  '8f447375-50c7-4f1e-bd9f-ba380bc8f881': '019f1132-1785-7ae3-b6cf-d5f2a0cb8e58',
  '9539be6e-85e6-4ae2-aaac-49c23324d78e': '019f1131-c20e-7a25-bd8e-2e97dc420458',
  '48179ab2-8bdb-4510-9cab-7b6d2c3a364e': '019f1126-36fc-7e79-b4f6-5487883a53e2',
  'aafc7d49-733c-45bd-bfa9-243b4dd6a902': '019f1135-f503-7a5e-8ac9-ce27e2a12451',
  'd757a7f6-5d18-4f99-b817-74d079bc11d0': '019f1128-7825-7fa5-bd0d-de65d57f0ecb',
  'c38534cd-1509-4012-ae18-c4fc6ea33a6f': '019f1110-a602-7f28-beba-67da9b512c2c',
  'dc948f1b-bdab-490d-8765-f849744f9d61': '019f1110-276e-70b9-a7ea-4c54c76ed5dc',
  '4e23ca7d-ad41-40a2-8568-31145b34f358': '019f1128-a880-7cfd-bff8-598350f05593',
  '65996eec-14c8-45d8-8e0f-30aac9c00317': '019d47b9-5ca7-74bb-ab3a-3b9f3ad57fa0',
};

// ===== 需要重新上传的文件列表 =====
const FILES_TO_REUPLOAD = [
  { fileId: '59bda50c-1643-4e76-a4e7-d405fa144be5', oldKsDocumentId: '019f1130-451a-70d7-879d-152bef24c12f', targetFolderPathPartId: '019f1128-43b6-73dd-980d-f2857e6898a2' },
  { fileId: 'c6a52cbd-fa89-4b8b-b8d8-2b0709cf65ff', oldKsDocumentId: '019f112f-d55b-796b-9fc2-4fa611a5cc5a', targetFolderPathPartId: '019f1127-e52a-7907-86d6-862ac12df3cc' },
  { fileId: 'eb32fab0-1be2-4843-af61-e36ff1726aaf', oldKsDocumentId: '019f112f-53e9-7dad-8750-3eda253d0dbe', targetFolderPathPartId: '019f1126-a114-7fd2-8993-a2dff8bb50de' },
  { fileId: '491ad953-7d60-4f32-9d68-364a0c7aad47', oldKsDocumentId: '019f1677-3e6b-767b-bdc3-6c0741b08365', targetFolderPathPartId: '019f1676-9048-757d-860b-651e9108769e' },
  { fileId: '7fd5a4eb-8f91-4e0b-9051-1b4ed93d6122', oldKsDocumentId: '019f1133-9c86-7322-a457-0efb203c356a', targetFolderPathPartId: '019f1132-871a-70e9-91c4-9901e79f5c49' },
  { fileId: '2ec5f3af-8fcb-460a-9d23-13d897685fbd', oldKsDocumentId: '019f1133-fc58-726d-8e4d-07640612f717', targetFolderPathPartId: '019f1132-cf39-771c-94e8-1d186a88f327' },
  { fileId: 'f1a876e0-05b5-45c1-8b01-da0bb594a4cc', oldKsDocumentId: '019f1133-56ad-7926-a658-0b09e4accaad', targetFolderPathPartId: '019f1132-1785-7ae3-b6cf-d5f2a0cb8e58' },
  { fileId: '2d665ef2-ade0-40b6-a907-4559148a4b32', oldKsDocumentId: '019f1133-09bd-7886-ae15-b96e4b574c32', targetFolderPathPartId: '019f1131-c20e-7a25-bd8e-2e97dc420458' },
  { fileId: '72908d96-76b7-4ae8-8e4b-2a11bf0ce9d9', oldKsDocumentId: '019f112e-bf11-76a6-a602-9916e65f1a79', targetFolderPathPartId: '019f1126-36fc-7e79-b4f6-5487883a53e2' },
  { fileId: 'baaa8142-1710-4035-a351-bd44ef0253a6', oldKsDocumentId: '019f1136-b91f-7469-b13b-5d5897a7674d', targetFolderPathPartId: '019f1135-f503-7a5e-8ac9-ce27e2a12451' },
  { fileId: 'f9f1743c-f34d-44d7-99b1-3d99419e58b9', oldKsDocumentId: '019f1130-91fb-724a-aa3a-ce1a3c93d75d', targetFolderPathPartId: '019f1128-7825-7fa5-bd0d-de65d57f0ecb' },
  { fileId: 'd919f351-7066-471d-a2c2-5b14f6a71440', oldKsDocumentId: '019f1112-375a-79fa-95ff-e23537b31fa9', targetFolderPathPartId: '019f1110-a602-7f28-beba-67da9b512c2c' },
  { fileId: 'd2582f44-9f27-415b-9a2b-7fb21da59db5', oldKsDocumentId: '019f1111-7b67-768c-83ec-3d248ebaaa08', targetFolderPathPartId: '019f1110-276e-70b9-a7ea-4c54c76ed5dc' },
  { fileId: 'b1ee5774-cf54-4203-a9ea-0e662f1699d0', oldKsDocumentId: '019f1130-e039-7fa4-a52c-9d94ba4c353c', targetFolderPathPartId: '019f1128-a880-7cfd-bff8-598350f05593' },
  { fileId: 'de9abbbc-c46a-4563-b7df-f1c56ae81236', oldKsDocumentId: '019f124c-97b7-7151-9e8f-b65c18160bb4', targetFolderPathPartId: '019f124c-5068-7a5f-9918-ad9a252d37f0' },
];

// 数据库客户端
async function createDbClient() {
  const client = new Client(DB_CONFIG);
  await client.connect();
  return client;
}

// 上传文档到KS
async function uploadDocument(fileBuffer: Buffer, filename: string, pathPartId: string): Promise<string | null> {
  try {
    const formData = new FormData();
    formData.append('file', fileBuffer, filename);
    formData.append('path_part_id', pathPartId);
    formData.append('name', filename);

    const response = await ksClient.post('/v1/documents/ingest', formData, {
      headers: {
        ...formData.getHeaders(),
        Authorization: `Bearer ${API_KEY}`,
      },
      timeout: 300000,
    });

    if (response.data && response.data.document_id) {
      return response.data.document_id;
    }
    console.error(`上传响应异常:`, JSON.stringify(response.data, null, 2));
    return null;
  } catch (error: any) {
    console.error(`上传失败: ${error.message}`);
    if (error.response) {
      console.error(`状态码: ${error.response.status}`);
      console.error(`响应:`, JSON.stringify(error.response.data, null, 2));
    }
    return null;
  }
}

// 删除KS文档
async function deleteDocument(documentId: string): Promise<boolean> {
  try {
    const response = await ksClient.delete(`/v1/documents/${documentId}`);
    return response.status >= 200 && response.status < 300;
  } catch (error: any) {
    console.error(`删除旧文档失败 (${documentId}): ${error.message}`);
    if (error.response) {
      console.error(`状态码: ${error.response.status}`);
    }
    return false;
  }
}

// 步骤1：修复课程 ksFolderId
async function fixCourseFolderIds(client: Client) {
  console.log('\n========================================');
  console.log('  步骤1: 修复课程 ksFolderId');
  console.log('========================================\n');

  let successCount = 0;
  let failCount = 0;

  for (const [courseId, correctPathPartId] of Object.entries(COURSE_FOLDER_FIX_MAP)) {
    try {
      const result = await client.query(
        'UPDATE courses SET ks_folder_id = $1 WHERE id = $2 RETURNING title',
        [correctPathPartId, courseId]
      );
      if (result.rowCount && result.rowCount > 0) {
        console.log(`✅ 已修复: ${result.rows[0].title} -> ${correctPathPartId}`);
        successCount++;
      } else {
        console.log(`⚠️ 未找到课程ID: ${courseId}`);
        failCount++;
      }
    } catch (error: any) {
      console.error(`❌ 修复失败 (${courseId}): ${error.message}`);
      failCount++;
    }
  }

  console.log(`\n课程修复结果: 成功 ${successCount}, 失败 ${failCount}`);
  return { successCount, failCount };
}

// 步骤2：重新上传文件到正确文件夹并删除旧文档
async function fixFileLocations(client: Client) {
  console.log('\n========================================');
  console.log('  步骤2: 重新上传文件并清理旧文档');
  console.log('========================================\n');

  // 查询文件详细信息
  const fileIds = FILES_TO_REUPLOAD.map(f => f.fileId);
  const fileResult = await client.query(
    'SELECT id, path, original_name, ks_document_id FROM files WHERE id = ANY($1)',
    [fileIds]
  );

  const fileMap: { [id: string]: any } = {};
  for (const row of fileResult.rows) {
    fileMap[row.id] = row;
  }

  let uploadSuccess = 0;
  let uploadFail = 0;
  let deleteSuccess = 0;
  let deleteFail = 0;
  const failedItems: any[] = [];

  for (const item of FILES_TO_REUPLOAD) {
    const fileInfo = fileMap[item.fileId];
    if (!fileInfo) {
      console.error(`❌ 数据库中未找到文件: ${item.fileId}`);
      uploadFail++;
      failedItems.push({ ...item, reason: '数据库中未找到该文件' });
      continue;
    }

    // 确认旧 ks_document_id 一致
    if (fileInfo.ks_document_id !== item.oldKsDocumentId) {
      console.warn(`⚠️ 文件 ${fileInfo.original_name} 的 ks_document_id 与预期不符`);
      console.warn(`   预期: ${item.oldKsDocumentId}, 实际: ${fileInfo.ks_document_id}`);
    }

    // 读取本地文件
    const localPath = path.resolve(__dirname, '../uploads', fileInfo.path);
    if (!fs.existsSync(localPath)) {
      console.error(`❌ 本地文件不存在: ${localPath}`);
      uploadFail++;
      failedItems.push({ ...item, fileName: fileInfo.original_name, reason: `本地文件不存在: ${localPath}` });
      continue;
    }

    const fileBuffer = fs.readFileSync(localPath);
    console.log(`准备上传: ${fileInfo.original_name} (${(fileBuffer.length / 1024).toFixed(1)} KB) -> 文件夹 ${item.targetFolderPathPartId}`);

    // 上传到新文件夹
    const newDocumentId = await uploadDocument(fileBuffer, fileInfo.original_name, item.targetFolderPathPartId);

    if (!newDocumentId) {
      console.error(`❌ 上传失败: ${fileInfo.original_name}`);
      uploadFail++;
      failedItems.push({ ...item, fileName: fileInfo.original_name, reason: 'KS上传失败' });
      continue;
    }

    console.log(`✅ 上传成功，新 ksDocumentId: ${newDocumentId}`);

    // 更新数据库
    try {
      await client.query('UPDATE files SET ks_document_id = $1 WHERE id = $2', [newDocumentId, item.fileId]);
      console.log(`✅ 数据库已更新: ${fileInfo.original_name}`);
    } catch (error: any) {
      console.error(`❌ 数据库更新失败 (${item.fileId}): ${error.message}`);
      uploadFail++;
      failedItems.push({ ...item, fileName: fileInfo.original_name, reason: `数据库更新失败: ${error.message}` });
      continue;
    }

    uploadSuccess++;

    // 删除旧文档
    const docToDelete = fileInfo.ks_document_id || item.oldKsDocumentId;
    if (docToDelete) {
      console.log(`正在删除旧文档: ${docToDelete}`);
      const deleted = await deleteDocument(docToDelete);
      if (deleted) {
        console.log(`✅ 旧文档已删除`);
        deleteSuccess++;
      } else {
        console.warn(`⚠️ 旧文档删除失败（可能已被删除或不存在）`);
        deleteFail++;
      }
    }
  }

  console.log(`\n文件修复结果: 上传成功 ${uploadSuccess}, 上传失败 ${uploadFail}, 旧文档删除成功 ${deleteSuccess}, 旧文档删除失败 ${deleteFail}`);
  return { uploadSuccess, uploadFail, deleteSuccess, deleteFail, failedItems };
}

// 主逻辑
async function main() {
  console.log('========================================');
  console.log('  课程KS数据修复脚本（重新上传版）');
  console.log('========================================');
  console.log(`执行时间: ${new Date().toLocaleString('zh-CN')}`);
  console.log(`KS API: ${KS_BASE_URL}`);
  console.log(`待修复课程数: ${Object.keys(COURSE_FOLDER_FIX_MAP).length}`);
  console.log(`待重新上传文件数: ${FILES_TO_REUPLOAD.length}\n`);

  const dbClient = await createDbClient();
  console.log('✅ 数据库连接成功\n');

  // 步骤1：修复课程 ksFolderId
  const courseResult = await fixCourseFolderIds(dbClient);

  // 步骤2：重新上传文件
  const fileResult = await fixFileLocations(dbClient);

  await dbClient.end();

  // 最终汇总
  console.log('\n\n========================================');
  console.log('  修复汇总');
  console.log('========================================');
  console.log(`课程 ksFolderId 修复: ${courseResult.successCount} 成功, ${courseResult.failCount} 失败`);
  console.log(`文件重新上传: ${fileResult.uploadSuccess} 成功, ${fileResult.uploadFail} 失败`);
  console.log(`旧文档删除: ${fileResult.deleteSuccess} 成功, ${fileResult.deleteFail} 失败`);

  if (fileResult.failedItems.length > 0) {
    console.log('\n----------------------------------------');
    console.log('  失败项清单');
    console.log('----------------------------------------');
    for (const item of fileResult.failedItems) {
      console.log(`- fileId: ${item.fileId}`);
      console.log(`  fileName: ${item.fileName || '(未知)'}`);
      console.log(`  oldKsDocumentId: ${item.oldKsDocumentId}`);
      console.log(`  targetFolder: ${item.targetFolderPathPartId}`);
      console.log(`  原因: ${item.reason}`);
    }
  }

  if (courseResult.failCount === 0 && fileResult.uploadFail === 0) {
    console.log('\n✅ 所有修复操作均已成功完成');
  }

  console.log('\n========================================');
  console.log('  脚本执行完毕');
  console.log('========================================');
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('脚本执行失败:', error);
    process.exit(1);
  });
