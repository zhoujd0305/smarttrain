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
  console.log('  测试文档 chunks 获取');
  console.log('========================================\n');

  const client = new Client(DB_CONFIG);
  await client.connect();

  // 查询有 ks_document_id 的文件
  const query = `
    SELECT f.id, f.original_name, f.ks_document_id, c.title as course_title
    FROM files f
    JOIN courses c ON c.id = f.course_id
    WHERE f.ks_document_id IS NOT NULL
      AND f.mimetype = 'application/pdf'
    ORDER BY c.title
    LIMIT 3
  `;
  const result = await client.query(query);
  await client.end();

  console.log(`找到 ${result.rows.length} 个已上传KS的PDF文档\n`);

  for (const file of result.rows) {
    console.log('----------------------------------------');
    console.log(`📄 文档: ${file.original_name}`);
    console.log(`   课程: ${file.course_title}`);
    console.log(`   ks_document_id: ${file.ks_document_id}`);
    console.log('');

    // Step 1: 获取文档详情
    console.log('>>> Step 1: getDocumentDetails');
    const docDetails = await knowledgeStackService.getDocumentDetails(file.ks_document_id);
    if (!docDetails) {
      console.log('   ❌ 获取文档详情失败');
      continue;
    }
    console.log(`   ✅ 文档详情获取成功`);
    console.log(`   active_version.id: ${docDetails.active_version?.id || 'null'}`);
    console.log(`   active_version.status: ${docDetails.active_version?.status || 'null'}`);

    // Step 2: 获取 chunks
    console.log('');
    console.log('>>> Step 2: getAllChunksForDocument');
    const chunks = await knowledgeStackService.getAllChunksForDocument(file.ks_document_id);
    console.log(`   获取到 ${chunks.length} 个 chunks`);

    if (chunks.length > 0) {
      console.log(`   第一个chunk类型: ${chunks[0].chunk_type}`);
      console.log(`   第一个chunk内容长度: ${(chunks[0].content || '').length} 字符`);
    }

    console.log('');
  }

  console.log('========================================');
  console.log('  测试完成');
  console.log('========================================');
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('脚本执行失败:', error);
    process.exit(1);
  });
