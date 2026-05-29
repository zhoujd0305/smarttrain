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
  console.log('  完整调用链测试：ksFolderId → 文档列表 → chunks');
  console.log('========================================\n');

  const client = new Client(DB_CONFIG);
  await client.connect();

  // 查询3门有PDF且已上传KS的课程
  const query = `
    SELECT c.id, c.title, c.ks_folder_id,
           f.id as file_id, f.original_name, f.ks_document_id
    FROM courses c
    JOIN files f ON f.course_id = c.id AND f.mimetype = 'application/pdf'
    WHERE f.ks_document_id IS NOT NULL
      AND c.status IN ('published', 'draft')
    ORDER BY c.title
    LIMIT 3
  `;
  const result = await client.query(query);
  await client.end();

  if (result.rows.length === 0) {
    console.log('❌ 没有找到有PDF且已上传KS的课程');
    return;
  }

  // 按课程分组
  const coursesMap: { [key: string]: any } = {};
  for (const row of result.rows) {
    if (!coursesMap[row.id]) {
      coursesMap[row.id] = {
        id: row.id,
        title: row.title,
        ksFolderId: row.ks_folder_id,
        files: [],
      };
    }
    coursesMap[row.id].files.push({
      id: row.file_id,
      name: row.original_name,
      ksDocumentId: row.ks_document_id,
    });
  }

  for (const course of Object.values(coursesMap)) {
    console.log('========================================');
    console.log(`📚 课程: ${course.title}`);
    console.log(`   ks_folder_id (path_part_id): ${course.ksFolderId}`);
    console.log('========================================\n');

    // ===== 步骤1: 用 ksFolderId 获取文件夹内容（模拟 DocumentSelector 调用）=====
    console.log('>>> 步骤1: listFolderContents(ksFolderId)');
    const contents = await knowledgeStackService.listFolderContents(course.ksFolderId);
    const items = contents?.items || [];
    const documents = items.filter((item: any) => item.part_type === 'DOCUMENT');

    console.log(`    返回 items 总数: ${items.length}`);
    console.log(`    文档数: ${documents.length}`);

    if (documents.length === 0) {
      console.log('    ❌ 文件夹中没有文档，后续步骤跳过\n');
      continue;
    }

    documents.forEach((doc: any, idx: number) => {
      console.log(`    [${idx + 1}] ${doc.name} (doc_id=${doc.id})`);
    });
    console.log('');

    // ===== 步骤2: 用 ksDocumentId 获取文档详情 + chunks（模拟出题调用）=====
    for (const file of course.files) {
      console.log('----------------------------------------');
      console.log(`📄 测试文档: ${file.name}`);
      console.log(`   数据库 ks_document_id: ${file.ksDocumentId}`);
      console.log('');

      // 2a. 获取文档详情
      console.log('>>> 步骤2a: getDocumentDetails(ksDocumentId)');
      const docDetails = await knowledgeStackService.getDocumentDetails(file.ksDocumentId);

      if (!docDetails) {
        console.log('    ❌ 获取文档详情失败\n');
        continue;
      }
      console.log('    ✅ 文档详情获取成功');

      const activeVersionId = docDetails.active_version?.id;
      const pipelineStatus = docDetails.active_version?.system_metadata?.pipeline_state?.status;
      const totalChunks = docDetails.active_version?.system_metadata?.total_chunks;

      console.log(`    active_version.id: ${activeVersionId}`);
      console.log(`    pipeline_status: ${pipelineStatus}`);
      console.log(`    total_chunks (metadata): ${totalChunks}`);
      console.log('');

      if (!activeVersionId) {
        console.log('    ❌ 文档没有 active_version，无法获取 chunks\n');
        continue;
      }

      if (pipelineStatus !== 'completed') {
        console.log(`    ⚠️ 文档解析状态不是 completed (${pipelineStatus})，chunks可能不完整\n`);
      }

      // 2b. 获取 chunk IDs
      console.log('>>> 步骤2b: 获取 chunk IDs');
      try {
        const chunkIdsResponse = await knowledgeStackService['axiosInstance'].get(
          `/v1/chunks/version-chunk-ids?document_version_id=${activeVersionId}`
        );
        const chunkIds = chunkIdsResponse.data?.chunk_ids || [];
        console.log(`    ✅ 获取到 ${chunkIds.length} 个 chunk IDs`);
        console.log('');

        if (chunkIds.length === 0) {
          console.log('    ❌ 没有 chunk IDs，无法获取 chunks\n');
          continue;
        }

        // 2c. 获取 chunks（这是会失败的地方）
        console.log('>>> 步骤2c: 批量获取 chunks (bulk API)');
        console.log(`    请求 chunk_ids 数量: ${chunkIds.length}`);
        console.log(`    预估 URL 长度: ~${('/v1/chunks/bulk?chunk_ids='.length + chunkIds.join('&chunk_ids=').length)} 字符`);

        try {
          const bulkResponse = await knowledgeStackService['axiosInstance'].get(
            '/v1/chunks/bulk',
            { params: { chunk_ids: chunkIds.slice(0, 200) } }
          );

          if (Array.isArray(bulkResponse.data)) {
            const chunks = bulkResponse.data;
            const textChunks = chunks.filter((c: any) => c.chunk_type === 'TEXT');
            const tableChunks = chunks.filter((c: any) => c.chunk_type === 'TABLE');
            const imageChunks = chunks.filter((c: any) => c.chunk_type === 'IMAGE');

            console.log(`    ✅ 成功获取 ${chunks.length} 个 chunks`);
            console.log(`       TEXT: ${textChunks.length}, TABLE: ${tableChunks.length}, IMAGE: ${imageChunks.length}`);
            if (textChunks.length > 0) {
              console.log(`       第一个 TEXT chunk 内容预览: ${(textChunks[0].content || '').substring(0, 80)}...`);
            }
          } else {
            console.log(`    ⚠️ 返回格式异常: ${JSON.stringify(bulkResponse.data).substring(0, 200)}`);
          }
        } catch (error: any) {
          console.log(`    ❌ 批量获取 chunks 失败`);
          console.log(`       错误状态码: ${error.response?.status || 'unknown'}`);
          console.log(`       错误信息: ${error.response?.data || error.message}`);
        }
      } catch (error: any) {
        console.log(`    ❌ 获取 chunk IDs 失败: ${error.message}\n`);
      }

      console.log('');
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
