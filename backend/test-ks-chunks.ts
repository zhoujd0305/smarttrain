/**
 * 测试脚本：验证从 KnowledgeStack 获取文档 chunks 的流程
 * 用法: npx ts-node test-ks-chunks.ts <document_id>
 */

import axios from 'axios';
import dotenv from 'dotenv';

// 加载环境变量
dotenv.config();

// KS API 配置
const KS_BASE_URL = process.env.NEW_KS_BASE_URL || 'https://ks2.newbund31.com:58000';
const KS_API_KEY = process.env.KS_API_KEY || 'sk-user-23afc3391038e0e68abeb4ee776df2c044f81c053164160988427c64c071e1fb';

// 创建 axios 实例
const ksClient = axios.create({
  baseURL: KS_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${KS_API_KEY}`
  },
  timeout: 30000,
  paramsSerializer: {
    serialize: (params) => {
      const parts: string[] = [];
      for (const [key, value] of Object.entries(params)) {
        if (Array.isArray(value)) {
          // 数组格式: ?key=v1&key=v2
          value.forEach(v => parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(v)}`));
        } else {
          parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
        }
      }
      return parts.join('&');
    }
  }
});

/**
 * 获取文档详情
 */
async function getDocumentDetails(documentId: string) {
  console.log(`\n=== Step 1: 获取文档详情 ===`);
  console.log(`Document ID: ${documentId}`);

  try {
    const response = await ksClient.get(`/v1/documents/${documentId}`);
    console.log(`✅ 成功获取文档详情`);
    console.log(`文档名称: ${response.data.name}`);
    console.log(`文档状态: ${response.data.status}`);
    console.log(`Active Version:`, JSON.stringify(response.data.active_version, null, 2));
    return response.data;
  } catch (error: any) {
    console.error(`❌ 获取文档详情失败:`, error.message);
    if (error.response) {
      console.error(`状态码: ${error.response.status}`);
      console.error(`错误详情:`, JSON.stringify(error.response.data, null, 2));
    }
    return null;
  }
}

/**
 * 获取文档版本的 chunk IDs
 */
async function getVersionChunkIds(documentVersionId: string) {
  console.log(`\n=== Step 2: 获取文档版本的 chunk IDs ===`);
  console.log(`Document Version ID: ${documentVersionId}`);

  try {
    const response = await ksClient.get(`/v1/chunks/version-chunk-ids?document_version_id=${documentVersionId}`);
    console.log(`✅ 成功获取 chunk IDs`);
    const chunkIds = response.data.chunk_ids || [];
    console.log(`Chunk 数量: ${chunkIds.length}`);

    if (chunkIds.length > 0) {
      console.log(`前5个 chunk IDs:`);
      chunkIds.slice(0, 5).forEach((id: string, index: number) => {
        console.log(`  ${index + 1}. ${id}`);
      });
    }

    return chunkIds;
  } catch (error: any) {
    console.error(`❌ 获取 chunk IDs 失败:`, error.message);
    if (error.response) {
      console.error(`状态码: ${error.response.status}`);
      console.error(`错误详情:`, JSON.stringify(error.response.data, null, 2));
    }
    return [];
  }
}

/**
 * 批量获取 chunk 详情
 */
async function getChunksBulk(chunkIds: string[]) {
  console.log(`\n=== Step 3: 批量获取 chunk 详情 ===`);
  console.log(`请求 chunk 数量: ${chunkIds.length}`);

  if (chunkIds.length === 0) {
    console.log(`⚠️ 没有 chunk IDs 需要获取`);
    return [];
  }

  try {
    // 限制最多200个
    const limitedChunkIds = chunkIds.slice(0, 200);
    console.log(`实际请求数量: ${limitedChunkIds.length} (限制200个)`);

    const response = await ksClient.get('/v1/chunks/bulk', {
      params: {
        chunk_ids: limitedChunkIds
      }
    });

    console.log(`✅ 成功获取 chunks`);
    const chunks = response.data || [];
    console.log(`返回 chunk 数量: ${chunks.length}`);

    if (chunks.length > 0) {
      console.log(`\n前3个 chunk 的详情:`);
      chunks.slice(0, 3).forEach((chunk: any, index: number) => {
        console.log(`\n--- Chunk ${index + 1} ---`);
        console.log(`  ID: ${chunk.id}`);
        console.log(`  Type: ${chunk.chunk_type}`);
        console.log(`  Content 长度: ${chunk.content?.length || 0} 字符`);
        console.log(`  Content 预览: ${chunk.content?.substring(0, 100)}...`);
      });
    }

    // 统计 chunk 类型
    const typeCount = chunks.reduce((acc: any, chunk: any) => {
      acc[chunk.chunk_type] = (acc[chunk.chunk_type] || 0) + 1;
      return acc;
    }, {});

    console.log(`\nChunk 类型统计:`);
    Object.entries(typeCount).forEach(([type, count]) => {
      console.log(`  ${type}: ${count} 个`);
    });

    return chunks;
  } catch (error: any) {
    console.error(`❌ 获取 chunks 失败:`, error.message);
    if (error.response) {
      console.error(`状态码: ${error.response.status}`);
      console.error(`错误详情:`, JSON.stringify(error.response.data, null, 2));
    }
    return [];
  }
}

/**
 * 测试搜索 API
 */
async function testSearchApi(query: string, pathPartId?: string) {
  console.log(`\n=== 额外测试: 搜索 API ===`);
  console.log(`Query: "${query}"`);
  console.log(`Path Part ID: ${pathPartId || '未指定'}`);

  try {
    const response = await ksClient.post('/v1/chunks/search', {
      query,
      search_type: 'full_text',
      top_k: 10,
      score_threshold: 0.3,
      ...(pathPartId && { parent_path_ids: [pathPartId] }),
      active_version_only: true
    });

    console.log(`✅ 搜索成功`);
    const results = response.data || [];
    console.log(`搜索结果数量: ${results.length}`);

    if (results.length > 0) {
      console.log(`\n前3个搜索结果:`);
      results.slice(0, 3).forEach((chunk: any, index: number) => {
        console.log(`\n--- 结果 ${index + 1} ---`);
        console.log(`  ID: ${chunk.id}`);
        console.log(`  Score: ${chunk.score}`);
        console.log(`  Content 预览: ${chunk.content?.substring(0, 100)}...`);
      });
    }

    return results;
  } catch (error: any) {
    console.error(`❌ 搜索失败:`, error.message);
    if (error.response) {
      console.error(`状态码: ${error.response.status}`);
      console.error(`错误详情:`, JSON.stringify(error.response.data, null, 2));
    }
    return [];
  }
}

/**
 * 主测试函数
 */
async function runTest() {
  console.log('==============================================');
  console.log('KnowledgeStack API 测试 - 获取文档 Chunks');
  console.log('==============================================');
  console.log(`KS Base URL: ${KS_BASE_URL}`);
  console.log(`API Key: ${KS_API_KEY ? KS_API_KEY.substring(0, 10) + '...' : '未设置'}`);

  // 从命令行参数获取文档 ID
  const documentId = process.argv[2];

  if (!documentId) {
    console.error('\n❌ 错误: 请提供文档 ID');
    console.log('用法: npx ts-node test-ks-chunks.ts <document_id>');
    console.log('\n示例:');
    console.log('  npx ts-node test-ks-chunks.ts 019d08f5-714f-7434-a070-562f5462bfb8');
    process.exit(1);
  }

  console.log(`\n测试文档 ID: ${documentId}`);

  // Step 1: 获取文档详情
  const documentData = await getDocumentDetails(documentId);

  if (!documentData) {
    console.error('\n❌ 测试失败: 无法获取文档详情');
    process.exit(1);
  }

  // 检查是否有 active version
  const activeVersionId = documentData.active_version?.id;
  if (!activeVersionId) {
    console.error('\n❌ 测试失败: 文档没有 active version');
    console.log('文档数据:', JSON.stringify(documentData, null, 2));
    process.exit(1);
  }

  // Step 2: 获取 chunk IDs
  const chunkIds = await getVersionChunkIds(activeVersionId);

  if (chunkIds.length === 0) {
    console.error('\n❌ 测试失败: 没有获取到 chunk IDs');
    process.exit(1);
  }

  // Step 3: 获取 chunk 详情
  const chunks = await getChunksBulk(chunkIds);

  if (chunks.length === 0) {
    console.error('\n❌ 测试失败: 没有获取到 chunk 详情');
    process.exit(1);
  }

  // 额外测试: 搜索 API
  await testSearchApi('', documentData.path_part_id);

  // 测试总结
  console.log('\n==============================================');
  console.log('测试总结');
  console.log('==============================================');
  console.log(`✅ 文档详情: 成功`);
  console.log(`✅ Chunk IDs: 成功 (${chunkIds.length} 个)`);
  console.log(`✅ Chunk 详情: 成功 (${chunks.length} 个)`);

  // 检查是否有 TEXT 类型的 chunks
  const textChunks = chunks.filter((c: any) => c.chunk_type === 'TEXT');
  const tableChunks = chunks.filter((c: any) => c.chunk_type === 'TABLE');

  console.log(`\n可用于出题的 chunks:`);
  console.log(`  TEXT 类型: ${textChunks.length} 个`);
  console.log(`  TABLE 类型: ${tableChunks.length} 个`);

  if (textChunks.length === 0 && tableChunks.length === 0) {
    console.warn(`\n⚠️ 警告: 没有 TEXT 或 TABLE 类型的 chunks，可能无法出题`);
  } else {
    console.log(`\n✅ 测试通过: 可以正常获取文档 chunks 用于出题`);
  }

  process.exit(0);
}

// 运行测试
runTest().catch(error => {
  console.error('测试执行出错:', error);
  process.exit(1);
});
