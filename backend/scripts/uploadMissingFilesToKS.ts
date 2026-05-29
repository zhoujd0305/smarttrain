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

// 搜索KS文件夹（精确匹配名称）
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
    const exactMatch = items.find((item: any) => item.name === name);
    return exactMatch || null;
  } catch (error: any) {
    console.error(`   搜索KS文件夹失败: ${error.message}`);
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
      headers: {
        ...formHeaders,
        Authorization: `Bearer ${API_KEY}`,
      },
      timeout: 300000,
    });

    return response.data?.document_id || null;
  } catch (error: any) {
    console.error(`   上传文档到KS失败: ${error.message}`);
    if (error.response) {
      console.error(`   状态码: ${error.response.status}`);
      console.error(`   响应:`, JSON.stringify(error.response.data, null, 2));
    }
    return null;
  }
}

// 主流程
async function main() {
  console.log('========================================');
  console.log('  补传缺失PDF到KS脚本');
  console.log('========================================');
  console.log(`执行时间: ${new Date().toLocaleString('zh-CN')}`);
  console.log(`KS API: ${KS_BASE_URL}`);
  console.log('');

  const client = new Client(DB_CONFIG);
  await client.connect();
  console.log('✅ 数据库连接成功\n');

  // 查询需要补传的4个PDF文件
  const query = `
    SELECT
      f.id AS file_id,
      f.original_name,
      f.path AS file_path,
      f.course_id,
      c.title AS course_title,
      c.ks_folder_id AS course_ks_folder_id
    FROM files f
    JOIN courses c ON c.id = f.course_id
    WHERE f.ks_document_id IS NULL
      AND f.mimetype = 'application/pdf'
      AND c.title IN (
        '2025现场音乐演出市场分析报告',
        '2026消防安全培训',
        '升舱3.0现场执行培训方案20260522',
        '《分化与共生——2025年剧场类演出市场洞察》报告'
      )
    ORDER BY c.title
  `;

  const result = await client.query(query);

  if (result.rows.length === 0) {
    console.log('⚠️ 没有找到需要补传的PDF文件');
    await client.end();
    return;
  }

  console.log(`共找到 ${result.rows.length} 个需要补传的PDF文件\n`);

  let successCount = 0;
  let failCount = 0;

  for (const row of result.rows) {
    console.log('----------------------------------------');
    console.log(`📚 课程: ${row.course_title}`);
    console.log(`📄 文件: ${row.original_name}`);
    console.log(`    file_id: ${row.file_id}`);
    console.log(`    course_id: ${row.course_id}`);

    // 步骤1: 在KS中搜索正确的文件夹
    const ksFolder = await searchKSFolderByName(row.course_title);
    if (!ksFolder) {
      console.error('❌ 在KS中未找到对应文件夹，跳过');
      failCount++;
      continue;
    }

    const correctPathPartId = ksFolder.path_part_id;
    const correctFolderId = ksFolder.id;
    console.log(`📁 KS文件夹: ${ksFolder.name}`);
    console.log(`    folder_id:      ${correctFolderId}`);
    console.log(`    path_part_id:   ${correctPathPartId}`);

    // 步骤2: 读取本地文件
    const absolutePath = path.resolve(__dirname, '../uploads', row.file_path);
    console.log(`📂 本地路径: ${absolutePath}`);

    if (!fs.existsSync(absolutePath)) {
      console.error(`❌ 本地文件不存在: ${absolutePath}`);
      failCount++;
      continue;
    }

    const fileBuffer = fs.readFileSync(absolutePath);
    console.log(`📊 文件大小: ${(fileBuffer.length / 1024 / 1024).toFixed(2)} MB`);

    // 步骤3: 上传到KS
    console.log('⬆️  开始上传到KS...');
    const documentId = await uploadDocumentToKS(fileBuffer, row.original_name, correctPathPartId);

    if (!documentId) {
      console.error('❌ 上传失败，跳过更新数据库');
      failCount++;
      continue;
    }

    console.log(`✅ 上传成功，document_id: ${documentId}`);

    // 步骤4: 更新 files 表的 ks_document_id
    await client.query('UPDATE files SET ks_document_id = $1 WHERE id = $2', [
      documentId,
      row.file_id,
    ]);
    console.log(`✅ 已更新 files.ks_document_id: ${row.file_id}`);

    // 步骤5: 如果课程的 ks_folder_id 不正确，修正它
    if (row.course_ks_folder_id !== correctPathPartId) {
      await client.query('UPDATE courses SET ks_folder_id = $1 WHERE id = $2', [
        correctPathPartId,
        row.course_id,
      ]);
      console.log(
        `✅ 已修正 courses.ks_folder_id: ${row.course_ks_folder_id} → ${correctPathPartId}`
      );
    } else {
      console.log(`ℹ️  课程ks_folder_id已正确，无需修正`);
    }

    successCount++;
    console.log('');
  }

  await client.end();

  console.log('========================================');
  console.log('  补传完成');
  console.log('========================================');
  console.log(`成功: ${successCount} 个`);
  console.log(`失败: ${failCount} 个`);
  console.log('');
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('脚本执行失败:', error);
    process.exit(1);
  });
