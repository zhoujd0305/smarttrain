import fs from 'fs';
import path from 'path';
import { Client } from 'pg';
import axios from 'axios';
import dotenv from 'dotenv';

// 加载环境变量
const envPath = path.resolve(__dirname, '../.env');
dotenv.config({ path: envPath });

// KS API 配置
const KS_BASE_URL = 'https://ks2.newbund31.com:58000';
const API_KEY = 'sk-user-47cfd58e7f7eebf5d2a825c200a5028852b9ec24cf4c08622f9433d85f7dc130';
const TRAINING_COURSE_PATH_PART_ID = '019ce501-95ac-72af-a7f1-5f5f686e5c51';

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

// 搜索KS文件夹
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

// 创建KS文件夹
async function createKSFolder(name: string, parentPathPartId: string): Promise<string | null> {
  try {
    const response = await ksClient.post('/v1/folders', {
      name,
      parent_path_part_id: parentPathPartId,
    });
    return response.data?.path_part_id || null;
  } catch (error: any) {
    if (error.response?.status === 409) {
      // 文件夹已存在，尝试查找
      const existing = await searchKSFolderByName(name);
      return existing?.path_part_id || null;
    }
    return null;
  }
}

// 上传文档到KS
async function uploadDocumentToKS(
  fileBuffer: Buffer,
  filename: string,
  folderPathPartId: string
): Promise<string | null> {
  try {
    const FormData = (await import('form-data')).default;
    const formData = new FormData();
    formData.append('file', fileBuffer, filename);
    formData.append('path_part_id', folderPathPartId);
    formData.append('name', filename);

    const formHeaders = formData.getHeaders();
    const response = await ksClient.post('/v1/documents/ingest', formData, {
      headers: { ...formHeaders, Authorization: `Bearer ${API_KEY}` },
      timeout: 300000,
    });
    return response.data?.document_id || null;
  } catch (error: any) {
    console.error(`   上传失败: ${error.message}`);
    if (error.response) {
      console.error(`   状态码: ${error.response.status}`);
    }
    return null;
  }
}

async function main() {
  console.log('========================================');
  console.log('  数据库脏数据清理');
  console.log('========================================');
  console.log('');

  const client = new Client(DB_CONFIG);
  await client.connect();

  // 查询需要修复的课程
  const query = `
    SELECT c.id as course_id, c.title, c.ks_folder_id,
           f.id as file_id, f.original_name, f.path, f.mimetype, f.ks_document_id
    FROM courses c
    LEFT JOIN files f ON f.course_id = c.id
    WHERE c.ks_folder_id IN ('4ef03002-f1dc-47f1-bbc7-738226daf0ff', 'a93f350c-e9f0-435d-9c53-41db77dd54e9')
       OR (f.ks_document_id IS NULL AND f.mimetype = 'application/pdf' AND c.status IN ('published', 'draft'))
    ORDER BY c.title
  `;

  const result = await client.query(query);

  if (result.rows.length === 0) {
    console.log('✅ 没有发现需要修复的脏数据');
    await client.end();
    return;
  }

  // 按课程分组
  const coursesMap: { [key: string]: any } = {};
  for (const row of result.rows) {
    if (!coursesMap[row.course_id]) {
      coursesMap[row.course_id] = {
        id: row.course_id,
        title: row.title,
        ksFolderId: row.ks_folder_id,
        files: [],
      };
    }
    if (row.file_id) {
      coursesMap[row.course_id].files.push({
        id: row.file_id,
        name: row.original_name,
        path: row.path,
        mimetype: row.mimetype,
        ksDocumentId: row.ks_document_id,
      });
    }
  }

  for (const course of Object.values(coursesMap)) {
    console.log('----------------------------------------');
    console.log(`📚 课程: ${course.title}`);
    console.log(`    当前ksFolderId: ${course.ksFolderId || '(空)'}`);

    // 1. 获取或创建KS文件夹
    let ksFolder = await searchKSFolderByName(course.title);
    let correctPathPartId: string | null = null;

    if (ksFolder) {
      correctPathPartId = ksFolder.path_part_id;
      console.log(`✅ 找到已有KS文件夹: ${correctPathPartId}`);
    } else {
      console.log('⬆️  创建新KS文件夹...');
      correctPathPartId = await createKSFolder(course.title, TRAINING_COURSE_PATH_PART_ID);
      if (correctPathPartId) {
        console.log(`✅ 创建成功: ${correctPathPartId}`);
      } else {
        console.error('❌ 创建失败，跳过');
        continue;
      }
    }

    // 2. 更新课程ksFolderId
    if (course.ksFolderId !== correctPathPartId) {
      await client.query('UPDATE courses SET ks_folder_id = $1 WHERE id = $2', [
        correctPathPartId,
        course.id,
      ]);
      console.log(`✅ 已更新 courses.ks_folder_id`);
    }

    // 3. 上传未上传的PDF文件
    const unuploadedFiles = course.files.filter((f: any) => !f.ksDocumentId && f.mimetype === 'application/pdf');
    for (const file of unuploadedFiles) {
      const absolutePath = path.resolve(__dirname, '../uploads', file.path);
      if (!fs.existsSync(absolutePath)) {
        console.error(`❌ 本地文件不存在: ${absolutePath}`);
        continue;
      }

      const fileBuffer = fs.readFileSync(absolutePath);
      console.log(`⬆️  上传文件: ${file.name} (${(fileBuffer.length / 1024 / 1024).toFixed(2)} MB)`);
      const documentId = await uploadDocumentToKS(fileBuffer, file.name, correctPathPartId);

      if (documentId) {
        await client.query('UPDATE files SET ks_document_id = $1 WHERE id = $2', [
          documentId,
          file.id,
        ]);
        console.log(`✅ 已更新 files.ks_document_id: ${documentId}`);
      } else {
        console.error(`❌ 上传失败`);
      }
    }

    if (unuploadedFiles.length === 0) {
      console.log('ℹ️  没有需要上传的PDF文件');
    }
  }

  await client.end();

  console.log('');
  console.log('========================================');
  console.log('  脏数据清理完成');
  console.log('========================================');
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('脚本执行失败:', error);
    process.exit(1);
  });
