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

// 在KS中搜索文件夹（精确匹配名称）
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
    return items.find((item: any) => item.name === name) || null;
  } catch (error: any) {
    return null;
  }
}

async function main() {
  console.log('========================================');
  console.log('  课程KS文件夹ID一致性检查');
  console.log('========================================');
  console.log(`检查时间: ${new Date().toLocaleString('zh-CN')}`);
  console.log(`KS API: ${KS_BASE_URL}`);
  console.log('');

  const client = new Client(DB_CONFIG);
  await client.connect();
  console.log('✅ 数据库连接成功\n');

  // 查询所有 published / draft 状态的课程
  const query = `
    SELECT id, title, ks_folder_id, status
    FROM courses
    WHERE status IN ('published', 'draft')
    ORDER BY title
  `;
  const result = await client.query(query);

  console.log(`共检查 ${result.rows.length} 门课程\n`);

  let matchCount = 0;
  let mismatchCount = 0;
  let missingCount = 0;
  const mismatchList: any[] = [];
  const missingList: any[] = [];

  for (const course of result.rows) {
    const localFolderId = course.ks_folder_id;

    // 在KS中搜索同名文件夹
    const ksFolder = await searchKSFolderByName(course.title);

    if (!ksFolder) {
      // KS中未找到同名文件夹
      if (localFolderId) {
        missingCount++;
        missingList.push({
          title: course.title,
          courseId: course.id,
          localKsFolderId: localFolderId,
          ksFolderFound: false,
        });
        console.log(`❌ [未找到] ${course.title}`);
        console.log(`    本地ksFolderId: ${localFolderId}`);
        console.log(`    KS中无同名文件夹`);
        console.log('');
      }
      continue;
    }

    const ksPathPartId = ksFolder.path_part_id;

    if (localFolderId === ksPathPartId) {
      matchCount++;
    } else {
      mismatchCount++;
      mismatchList.push({
        title: course.title,
        courseId: course.id,
        localKsFolderId: localFolderId,
        ksPathPartId: ksPathPartId,
        ksFolderId: ksFolder.id,
      });
      console.log(`❌ [不一致] ${course.title}`);
      console.log(`    本地ksFolderId:    ${localFolderId || '(空)'}`);
      console.log(`    KS path_part_id:   ${ksPathPartId}`);
      console.log(`    KS folder_id:      ${ksFolder.id}`);
      console.log('');
    }
  }

  await client.end();

  console.log('========================================');
  console.log('  检查结果汇总');
  console.log('========================================');
  console.log(`总课程数:     ${result.rows.length}`);
  console.log(`✅ 一致:      ${matchCount}`);
  console.log(`❌ 不一致:    ${mismatchCount}`);
  console.log(`❌ KS无文件夹: ${missingCount}（本地有ksFolderId但KS找不到）`);
  console.log('');

  if (mismatchList.length > 0) {
    console.log('----------------------------------------');
    console.log('  不一致清单（本地ksFolderId ≠ KS path_part_id）');
    console.log('----------------------------------------');
    mismatchList.forEach((item, index) => {
      console.log(`\n[${index + 1}] ${item.title}`);
      console.log(`    course_id:         ${item.courseId}`);
      console.log(`    本地ksFolderId:    ${item.localKsFolderId || '(空)'}`);
      console.log(`    KS path_part_id:   ${item.ksPathPartId}`);
    });
  }

  if (missingList.length > 0) {
    console.log('');
    console.log('----------------------------------------');
    console.log('  KS无对应文件夹清单');
    console.log('----------------------------------------');
    missingList.forEach((item, index) => {
      console.log(`\n[${index + 1}] ${item.title}`);
      console.log(`    course_id:         ${item.courseId}`);
      console.log(`    本地ksFolderId:    ${item.localKsFolderId}`);
    });
  }

  console.log('');
  console.log('========================================');
  console.log('  检查完成');
  console.log('========================================');
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('脚本执行失败:', error);
    process.exit(1);
  });
