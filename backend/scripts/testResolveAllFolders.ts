import { Client } from 'pg';
import dotenv from 'dotenv';
import path from 'path';
import knowledgeStackService from '../src/services/KnowledgeStackService';

const envPath = path.resolve(__dirname, '../.env');
dotenv.config({ path: envPath });

const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  database: process.env.DB_NAME || 'smarttrain',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '',
};

async function main() {
  console.log('========================================');
  console.log('  测试所有课程的 folder_id 解析');
  console.log('========================================\n');

  const client = new Client(DB_CONFIG);
  await client.connect();

  const query = `
    SELECT title, ks_folder_id
    FROM courses
    WHERE ks_folder_id IS NOT NULL AND status IN ('published', 'draft')
    ORDER BY title
  `;
  const result = await client.query(query);
  await client.end();

  let success = 0;
  let fail = 0;

  for (const course of result.rows) {
    const folderId = await knowledgeStackService.getFolderIdByPathPartId(course.ks_folder_id);
    if (folderId) {
      success++;
      console.log(`✅ ${course.title}`);
    } else {
      fail++;
      console.log(`❌ ${course.title} (ks_folder_id: ${course.ks_folder_id})`);
    }
  }

  console.log(`\n========================================`);
  console.log(`  结果: ${success} 成功, ${fail} 失败`);
  console.log('========================================');
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('脚本执行失败:', error);
    process.exit(1);
  });
