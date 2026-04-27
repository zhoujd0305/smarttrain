import axios from 'axios';
import dotenv from 'dotenv';
import path from 'path';

// 加载环境变量
const envPath = path.resolve(__dirname, '../.env');
dotenv.config({ path: envPath });

// 新KS服务配置
const NEW_KS_BASE_URL = "https://ks2.newbund31.com:58000";
const API_KEY = "sk-user-23afc3391038e0e68abeb4ee776df2c044f81c053164160988427c64c071e1fb";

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

  // 搜索 chunks
  async searchChunks(query: string, pathPartId: string, topK: number = 50): Promise<any[]> {
    try {
      console.log(`\n🔍 搜索 chunks:`);
      console.log(`   查询: "${query}"`);
      console.log(`   范围: ${pathPartId}`);
      console.log(`   数量: ${topK}`);

      const response = await this.axiosInstance.post('/v1/chunks/search', {
        query,
        search_type: 'full_text',
        top_k: topK,
        score_threshold: 0.3,
        parent_path_ids: [pathPartId],
        active_version_only: true,
        with_document: true,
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
}

// 测试服务
class TestService {
  private ksClient: KSApiClient;

  constructor() {
    this.ksClient = new KSApiClient();
  }

  async runTests() {
    console.log('========================================');
    console.log('🧪 KS API 测试 - AI智能出题功能验证');
    console.log('========================================');
    console.log(`API URL: ${NEW_KS_BASE_URL}`);
    console.log(`测试文件夹ID: ${TEST_COURSE_FOLDER_ID}\n`);

    // 测试1: 获取文件夹内容
    await this.testFolderContents();

    // 测试2: 获取文档详情
    await this.testDocumentDetails();

    // 测试3: 搜索 chunks
    await this.testSearchChunks();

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

    console.log(`   TEXT类型: ${textChunks.length}`);
    console.log(`   TABLE类型: ${tableChunks.length}`);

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
