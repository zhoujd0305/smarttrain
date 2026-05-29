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
  console.log('  所有已上传PDF文档的chunk数量统计');
  console.log('========================================\n');

  const client = new Client(DB_CONFIG);
  await client.connect();

  const query = `
    SELECT c.title as course_title, f.original_name, f.ks_document_id
    FROM files f
    JOIN courses c ON c.id = f.course_id
    WHERE f.ks_document_id IS NOT NULL
      AND f.mimetype = 'application/pdf'
    ORDER BY c.title
  `;
  const result = await client.query(query);
  await client.end();

  let totalDocs = result.rows.length;
  let smallDocs = 0;
  let largeDocs = 0;

  for (const file of result.rows) {
    try {
      const docDetails = await knowledgeStackService.getDocumentDetails(file.ks_document_id);
      const totalChunks = docDetails?.active_version?.system_metadata?.total_chunks || 0;
      const status = docDetails?.active_version?.system_metadata?.pipeline_state?.status || 'unknown';

      const isLarge = totalChunks > 150;
      if (isLarge) largeDocs++;
      else smallDocs++;

      const marker = isLarge ? '❌ 大文档(会414)' : '✅ 小文档';
      console.log(`${marker} | ${file.course_title} / ${file.original_name}`);
      console.log(`       chunks: ${totalChunks}, status: ${status}`);
    } catch (error: any) {
      console.log(`⚠️  | ${file.course_title} / ${file.original_name}`);
      console.log(`       获取详情失败: ${error.message}`);
    }
  }

  console.log('\n========================================');
  console.log('  统计结果');
  console.log('========================================');
  console.log(`总文档数: ${totalDocs}`);
  console.log(`✅ 小文档 (<=150 chunks, 正常): ${smallDocs}`);
  console.log(`❌ 大文档 (>150 chunks, 会414): ${largeDocs}`);
  console.log(`\n结论: ${largeDocs > 0 ? '有大文档会导致出题失败' : '所有文档chunk数量都在安全范围'}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('脚本执行失败:', error);
    process.exit(1);
  });
