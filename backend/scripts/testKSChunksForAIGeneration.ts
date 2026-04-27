import axios from 'axios';
import dotenv from 'dotenv';
import path from 'path';

// 加载环境变量
const envPath = path.resolve(__dirname, '../.env');
dotenv.config({ path: envPath });

// 新KS服务配置
const NEW_KS_BASE_URL = "https://ks2.newbund31.com:58000";
const API_KEY = "sk-user-23afc3391038e0e68abeb4ee776df2c044f81c053164160988427c64c071e1fb";

// 培训课程文件夹的 path_part_id - 所有课程文件夹将创建在此文件夹下
const TRAINING_COURSE_PATH_PART_ID = "019ce501-95ac-72af-a7f1-5f5f686e5c51";

// 测试用的课程文件夹ID（从迁移结果中选择一个）
// 例如：新员工入职培训-1 的文件夹ID: 019ce546-5342-766b-a455-39948ae7eac4
const TEST_COURSE_FOLDER_ID = process.env.TEST_COURSE_FOLDER_ID || "019ce546-5342-766b-a455-39948ae7eac4";

// KS API 客户端
class KSApiClient {
  private axiosInstance: any;

  constructor() {
    this.axiosInstance = axios.create({
      baseURL: NEW_KS_BASE_URL,
      headers: {
        'Authorization': `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      timeout: 60000,
    });
  }

  // 获取文件夹内容
  async listFolderContents(folderId: string): Promise<any> {
    try {
      console.log(`\n📁 获取文件夹内容: ${folderId}`);
      const response = await this.axiosInstance.get(`/v1/folders/${folderId}/contents`);
      console.log(`✅ 成功获取文件夹内容`);
      return response.data;
    } catch (error: any) {
      console.error(`❌ 获取文件夹内容失败:`, error.message);
      if (error.response) {
        console.error(`   状态码: ${error.response.status}`);
        console.error(`   响应:`, JSON.stringify(error.response.data, null, 2));
      }
      return { items: [] };
    }
  }

  // 获取文档详情
  async getDocumentDetails(documentId: string): Promise<any | null> {
    try {
      console.log(`\n📄 获取文档详情: ${documentId}`);
      const response = await this.axiosInstance.get(`/v1/documents/${documentId}`);
      console.log(`✅ 成功获取文档详情`);
      return response.data;
    } catch (error: any) {
      console.error(`❌ 获取文档详情失败:`, error.message);
      return null;
    }
  }

  // 搜索 chunks - 使用新版API参数
  async searchChunks(query: string, pathPartId: string, topK: number = 50): Promise<any[]> {
    try {
      console.log(`\n🔍 搜索 chunks:`);
      console.log(`   查询: "${query}"`);
      console.log(`   范围: ${pathPartId}`);
      console.log(`   数量: ${topK}`);

      // 新版API: POST /v1/chunks/search
      // 参数说明:
      // - query: 搜索查询，最少1字符
      // - search_type: "dense_only"(语义搜索) 或 "full_text"(BM25全文搜索)
      // - top_k: 返回数量，默认5，最大50
      // - score_threshold: 最低相似度，默认0.3
      // - parent_path_ids: 限制搜索范围的PathPart ID列表
      // - active_version_only: 仅返回活跃版本的块，默认true
      // - with_document: 在结果中包含document_id和document_version_id
      const response = await this.axiosInstance.post('/v1/chunks/search', {
        query,
        search_type: 'full_text',  // 使用全文搜索
        top_k: Math.min(topK, 50), // 新版最大50
        score_threshold: 0.3,      // 新版默认值
        parent_path_ids: [pathPartId], // 使用path_part_id替代folder_ids
        active_version_only: true, // 只返回活跃版本的块
        with_document: true,       // 在结果中包含文档信息
      });

      console.log(`✅ 搜索成功，返回 ${response.data?.length || 0} 个 chunks`);
      return response.data || [];
    } catch (error: any) {
      console.error(`❌ 搜索 chunks 失败:`, error.message);
      if (error.response) {
        console.error(`   状态码: ${error.response.status}`);
        console.error(`   响应:`, JSON.stringify(error.response.data, null, 2));
      }
      return [];
    }
  }

  // 获取单个chunk详情
  async getChunk(chunkId: string): Promise<any | null> {
    try {
      console.log(`\n📄 获取单个chunk: ${chunkId}`);
      const response = await this.axiosInstance.get(`/v1/chunks/${chunkId}?with_document=true`);
      console.log(`✅ 成功获取chunk详情`);
      return response.data;
    } catch (error: any) {
      console.error(`❌ 获取chunk详情失败:`, error.message);
      if (error.response) {
        console.error(`   状态码: ${error.response.status}`);
        console.error(`   响应:`, JSON.stringify(error.response.data, null, 2));
      }
      return null;
    }
  }

  // 批量获取chunks
  async getChunksBulk(chunkIds: string[]): Promise<any[]> {
    try {
      console.log(`\n📄 批量获取chunks: ${chunkIds.length}个`);
      const params = new URLSearchParams();
      chunkIds.forEach(id => params.append('chunk_ids', id));
      const response = await this.axiosInstance.get(`/v1/chunks/bulk?${params.toString()}`);
      console.log(`✅ 成功批量获取chunks`);
      return response.data || [];
    } catch (error: any) {
      console.error(`❌ 批量获取chunks失败:`, error.message);
      if (error.response) {
        console.error(`   状态码: ${error.response.status}`);
        console.error(`   响应:`, JSON.stringify(error.response.data, null, 2));
      }
      return [];
    }
  }
}

// 测试服务
class TestService {
  private ksClient: KSApiClient;

  constructor() {
    this.ksClient = new KSApiClient();
  }

  async runTests() {
    console.log('========================================');
    console.log('🧪 KS2 API 测试 - AI智能出题功能验证');
    console.log('========================================');
    console.log(`API URL: ${NEW_KS_BASE_URL}`);
    console.log(`测试文件夹ID: ${TEST_COURSE_FOLDER_ID}\n`);

    // 测试1: 获取文件夹内容
    await this.testFolderContents();

    // 测试2: 获取文档详情
    await this.testDocumentDetails();

    // 测试3: 搜索 chunks
    await this.testSearchChunks();

    // 测试4: 获取单个chunk详情
    await this.testGetChunk();

    // 测试5: 批量获取chunks
    await this.testGetChunksBulk();

    // 测试6: 模拟AI出题流程
    await this.testAIGenerationFlow();

    console.log('\n========================================');
    console.log('🎉 所有测试完成');
    console.log('========================================');
  }

  async testFolderContents() {
    console.log('\n----------------------------------------');
    console.log('📋 测试1: 获取课程文件夹内容');
    console.log('----------------------------------------');

    const folderContents = await this.ksClient.listFolderContents(TEST_COURSE_FOLDER_ID);

    if (!folderContents.items || folderContents.items.length === 0) {
      console.log('⚠️ 文件夹为空或获取失败');
      return;
    }

    console.log(`\n📊 文件夹内容统计:`);
    console.log(`   总项目数: ${folderContents.items.length}`);

    const documents = folderContents.items.filter((item: any) => item.part_type === 'DOCUMENT');
    const folders = folderContents.items.filter((item: any) => item.part_type === 'FOLDER');

    console.log(`   文档数: ${documents.length}`);
    console.log(`   子文件夹数: ${folders.length}`);

    console.log(`\n📄 文档列表:`);
    documents.forEach((doc: any, index: number) => {
      console.log(`\n   [${index + 1}] ${doc.name}`);
      console.log(`       - ID: ${doc.id}`);
      console.log(`       - Path Part ID: ${doc.path_part_id}`);
      console.log(`       - 状态: ${doc.status || 'N/A'}`);
      console.log(`       - 版本: ${doc.version || 'N/A'}`);
      console.log(`       - 创建时间: ${doc.created_at || 'N/A'}`);
    });

    // 保存第一个文档ID用于后续测试
    if (documents.length > 0) {
      (global as any).testDocumentId = documents[0].id;
      (global as any).testDocumentName = documents[0].name;
    }
  }

  async testDocumentDetails() {
    console.log('\n----------------------------------------');
    console.log('📋 测试2: 获取文档详情');
    console.log('----------------------------------------');

    const documentId = (global as any).testDocumentId;
    if (!documentId) {
      console.log('⚠️ 没有可用的文档ID，跳过此测试');
      return;
    }

    const docDetails = await this.ksClient.getDocumentDetails(documentId);

    if (!docDetails) {
      console.log('❌ 无法获取文档详情');
      return;
    }

    console.log(`\n📄 文档详情:`);
    console.log(`   - 名称: ${docDetails.name}`);
    console.log(`   - ID: ${docDetails.id}`);
    console.log(`   - Path Part ID: ${docDetails.path_part_id}`);
    console.log(`   - 状态: ${docDetails.status || 'N/A'}`);
    console.log(`   - 类型: ${docDetails.mime_type || 'N/A'}`);
    console.log(`   - 大小: ${docDetails.size ? (docDetails.size / 1024 / 1024).toFixed(2) + ' MB' : 'N/A'}`);
    console.log(`   - 创建时间: ${docDetails.created_at || 'N/A'}`);
    console.log(`   - 更新时间: ${docDetails.updated_at || 'N/A'}`);

    if (docDetails.active_version) {
      console.log(`\n   📋 活跃版本信息:`);
      console.log(`      - 版本ID: ${docDetails.active_version.id}`);
      console.log(`      - 版本号: ${docDetails.active_version.version_number}`);
      console.log(`      - 状态: ${docDetails.active_version.status}`);
    }
  }

  async testSearchChunks() {
    console.log('\n----------------------------------------');
    console.log('📋 测试3: 搜索 chunks');
    console.log('----------------------------------------');

    // 使用文件夹ID作为搜索范围
    const searchQuery = "培训"; // 简单的搜索词
    const chunks = await this.ksClient.searchChunks(searchQuery, TEST_COURSE_FOLDER_ID, 10);

    if (chunks.length === 0) {
      console.log('⚠️ 未找到任何 chunks');
      return;
    }

    console.log(`\n📊 Chunks 统计:`);
    console.log(`   总数: ${chunks.length}`);

    const textChunks = chunks.filter((c: any) => c.chunk_type === 'TEXT');
    const tableChunks = chunks.filter((c: any) => c.chunk_type === 'TABLE');
    const imageChunks = chunks.filter((c: any) => c.chunk_type === 'IMAGE');

    console.log(`   TEXT类型: ${textChunks.length}`);
    console.log(`   TABLE类型: ${tableChunks.length}`);
    console.log(`   IMAGE类型: ${imageChunks.length}`);

    console.log(`\n📝 前3个 chunks 详情:`);
    chunks.slice(0, 3).forEach((chunk: any, index: number) => {
      console.log(`\n   [${index + 1}] Chunk 信息:`);
      console.log(`       - ID: ${chunk.id}`);
      console.log(`       - 类型: ${chunk.chunk_type}`);
      console.log(`       - 相似度分数: ${chunk.score}`);
      console.log(`       - 内容预览: ${chunk.content?.substring(0, 150)}...`);

      if (chunk.document) {
        console.log(`       - 所属文档: ${chunk.document.name}`);
      }

      if (chunk.materialized_path) {
        console.log(`       - 路径: ${chunk.materialized_path}`);
      }
    });

    // 保存chunk IDs用于后续测试
    if (chunks.length > 0) {
      (global as any).testChunkIds = chunks.slice(0, 3).map((c: any) => c.id);
      (global as any).testChunks = chunks;
    }

    // 测试内容拼接（模拟AI出题时的处理）
    console.log(`\n🧩 内容拼接测试（模拟AI出题）:`);
    const validChunks = chunks.filter((c: any) =>
      c.content && c.content.trim().length > 0 &&
      (c.chunk_type === 'TEXT' || c.chunk_type === 'TABLE')
    );

    console.log(`   有效 chunks: ${validChunks.length}`);

    const processedChunks = validChunks.map((chunk: any) => {
      if (chunk.chunk_type === 'TABLE') {
        return `[TABLE_START]\n${chunk.content}\n[TABLE_END]`;
      }
      return chunk.content;
    });

    const knowledgeContent = processedChunks.join('\n\n');
    console.log(`   拼接后内容长度: ${knowledgeContent.length} 字符`);
    console.log(`   内容预览（前300字符）:`);
    console.log(`   ${knowledgeContent.substring(0, 300)}...`);
  }

  async testGetChunk() {
    console.log('\n----------------------------------------');
    console.log('📋 测试4: 获取单个chunk详情');
    console.log('----------------------------------------');

    const chunkIds = (global as any).testChunkIds;
    if (!chunkIds || chunkIds.length === 0) {
      console.log('⚠️ 没有可用的chunk ID，跳过此测试');
      return;
    }

    const chunkId = chunkIds[0];
    const chunk = await this.ksClient.getChunk(chunkId);

    if (!chunk) {
      console.log('❌ 无法获取chunk详情');
      return;
    }

    console.log(`\n📄 Chunk详情:`);
    console.log(`   - ID: ${chunk.id}`);
    console.log(`   - Path Part ID: ${chunk.path_part_id}`);
    console.log(`   - 类型: ${chunk.chunk_type}`);
    console.log(`   - 内容长度: ${chunk.content?.length || 0} 字符`);
    console.log(`   - 内容预览: ${chunk.content?.substring(0, 200)}...`);

    if (chunk.document) {
      console.log(`\n   📋 所属文档信息:`);
      console.log(`      - 文档ID: ${chunk.document.id}`);
      console.log(`      - 文档名称: ${chunk.document.name}`);
    }

    if (chunk.document_version) {
      console.log(`\n   📋 版本信息:`);
      console.log(`      - 版本ID: ${chunk.document_version.id}`);
      console.log(`      - 版本号: ${chunk.document_version.version}`);
    }
  }

  async testGetChunksBulk() {
    console.log('\n----------------------------------------');
    console.log('📋 测试5: 批量获取chunks');
    console.log('----------------------------------------');

    const chunkIds = (global as any).testChunkIds;
    if (!chunkIds || chunkIds.length === 0) {
      console.log('⚠️ 没有可用的chunk ID，跳过此测试');
      return;
    }

    const chunks = await this.ksClient.getChunksBulk(chunkIds);

    if (chunks.length === 0) {
      console.log('❌ 无法批量获取chunks');
      return;
    }

    console.log(`\n📄 批量获取结果:`);
    console.log(`   成功获取: ${chunks.length} 个 chunks`);

    chunks.forEach((chunk: any, index: number) => {
      console.log(`\n   [${index + 1}] Chunk:`);
      console.log(`       - ID: ${chunk.id}`);
      console.log(`       - 类型: ${chunk.chunk_type}`);
      console.log(`       - 内容预览: ${chunk.content?.substring(0, 100)}...`);
    });
  }

  async testAIGenerationFlow() {
    console.log('\n----------------------------------------');
    console.log('📋 测试6: 模拟AI出题完整流程');
    console.log('----------------------------------------');

    console.log('\n🔄 步骤1: 获取课程文件夹内容');
    const folderContents = await this.ksClient.listFolderContents(TEST_COURSE_FOLDER_ID);

    if (!folderContents.items || folderContents.items.length === 0) {
      console.log('❌ 文件夹为空，无法继续');
      return;
    }

    const documents = folderContents.items.filter((item: any) => item.part_type === 'DOCUMENT');
    console.log(`   找到 ${documents.length} 个文档`);

    if (documents.length === 0) {
      console.log('❌ 没有找到文档，无法继续');
      return;
    }

    console.log('\n🔄 步骤2: 搜索知识库内容');
    const searchQuery = "培训内容"; // 使用通用搜索词
    const chunks = await this.ksClient.searchChunks(searchQuery, TEST_COURSE_FOLDER_ID, 50);

    console.log(`   搜索返回 ${chunks.length} 个 chunks`);

    if (chunks.length === 0) {
      console.log('❌ 没有找到chunks，无法继续');
      return;
    }

    console.log('\n🔄 步骤3: 处理和过滤chunks');
    const validChunks = chunks.filter((chunk: any) => {
      const hasContent = chunk.content && chunk.content.trim().length > 0;
      const isValidType = chunk.chunk_type === 'TEXT' || chunk.chunk_type === 'TABLE';
      return hasContent && isValidType;
    });

    console.log(`   有效 chunks: ${validChunks.length}`);

    if (validChunks.length === 0) {
      console.log('❌ 没有有效的chunks，无法继续');
      return;
    }

    console.log('\n🔄 步骤4: 准备知识内容');
    const processedChunks = validChunks.map((chunk: any) => {
      let content = '';
      if (chunk.chunk_type === 'TEXT') {
        content = chunk.content;
      } else if (chunk.chunk_type === 'TABLE') {
        content = `[TABLE_START]\n${chunk.content}\n[TABLE_END]`;
      }
      return content;
    });

    const knowledgeContent = processedChunks.join('\n\n');
    console.log(`   知识内容总长度: ${knowledgeContent.length} 字符`);

    console.log('\n🔄 步骤5: 验证知识内容');
    if (knowledgeContent.length < 100) {
      console.log('⚠️ 知识内容过短，可能影响AI出题质量');
    } else {
      console.log('✅ 知识内容充足，可以用于AI出题');
    }

    console.log('\n✅ AI出题流程验证完成');
    console.log(`   - 文档数量: ${documents.length}`);
    console.log(`   - Chunks数量: ${chunks.length}`);
    console.log(`   - 有效Chunks: ${validChunks.length}`);
    console.log(`   - 知识内容长度: ${knowledgeContent.length} 字符`);
  }
}

// 执行测试
async function main() {
  try {
    const testService = new TestService();
    await testService.runTests();
    process.exit(0);
  } catch (error) {
    console.error('测试执行失败:', error);
    process.exit(1);
  }
}

main();
