import axios from 'axios';
import dotenv from 'dotenv';
import path from 'path';

// 加载环境变量
const envPath = path.resolve(__dirname, '../.env');
dotenv.config({ path: envPath });

// 新KS服务配置
const NEW_KS_BASE_URL = "https://ks2.newbund31.com:58000";
const API_KEY = "sk-user-23afc3391038e0e68abeb4ee776df2c044f81c053164160988427c64c071e1fb";

// 测试用课程文件夹 Path Part ID（新员工入职培训-1）
const TEST_COURSE_FOLDER_PATH_PART_ID = "019ce546-5342-766b-a455-39948ae7eac4";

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

  // 列出子文件夹
  async listFolders(parentPathPartId?: string): Promise<any[]> {
    try {
      console.log(`\n📁 列出文件夹${parentPathPartId ? ' (parent: ' + parentPathPartId + ')' : ''}`);
      const url = parentPathPartId
        ? `/v1/folders?parent_path_part_id=${parentPathPartId}`
        : '/v1/folders';
      const response = await this.axiosInstance.get(url);
      console.log(`✅ 成功获取文件夹列表`);
      return response.data?.items || [];
    } catch (error: any) {
      console.error(`❌ 获取文件夹列表失败:`, error.message);
      if (error.response) {
        console.error(`   状态码: ${error.response.status}`);
        console.error(`   响应:`, JSON.stringify(error.response.data, null, 2));
      }
      return [];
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
        top_k: Math.min(topK, 50),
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
    console.log('🧪 KS2 API 测试 - 具体课程文件夹Chunks检查');
    console.log('========================================');
    console.log(`API URL: ${NEW_KS_BASE_URL}`);
    console.log(`测试课程文件夹: 新员工入职培训-1`);
    console.log(`Path Part ID: ${TEST_COURSE_FOLDER_PATH_PART_ID}\n`);

    // 测试1: 列出课程文件夹下的子文件夹
    await this.testListCourseSubfolders();

    // 测试2: 搜索课程文件夹下的所有内容
    await this.testSearchInCourseFolder();

    // 测试3: 模拟AI出题流程
    await this.testAIGenerationFlow();

    console.log('\n========================================');
    console.log('🎉 所有测试完成');
    console.log('========================================');
  }

  async testListCourseSubfolders() {
    console.log('\n----------------------------------------');
    console.log('📋 测试1: 列出课程文件夹下的子文件夹');
    console.log('----------------------------------------');

    const folders = await this.ksClient.listFolders(TEST_COURSE_FOLDER_PATH_PART_ID);

    if (folders.length === 0) {
      console.log('⚠️ 课程文件夹下没有子文件夹');
      return;
    }

    console.log(`\n📊 子文件夹列表:`);
    console.log(`   总数: ${folders.length}`);

    folders.forEach((folder: any, index: number) => {
      console.log(`\n   [${index + 1}] ${folder.name}`);
      console.log(`       - ID: ${folder.id}`);
      console.log(`       - Path Part ID: ${folder.path_part_id}`);
      console.log(`       - 创建时间: ${folder.created_at || 'N/A'}`);
    });
  }

  async testSearchInCourseFolder() {
    console.log('\n----------------------------------------');
    console.log('📋 测试2: 搜索课程文件夹下的所有内容');
    console.log('----------------------------------------');

    // 使用多个查询词搜索
    const searchQueries = ['员工', '手册', '规范', '行为', '制度', '入职', '培训'];
    let allChunks: any[] = [];

    for (const query of searchQueries) {
      console.log(`\n🔍 使用查询词: "${query}"`);
      const chunks = await this.ksClient.searchChunks(query, TEST_COURSE_FOLDER_PATH_PART_ID, 50);
      
      // 合并结果，去重
      chunks.forEach((chunk: any) => {
        if (!allChunks.find(c => c.id === chunk.id)) {
          allChunks.push(chunk);
        }
      });
    }

    console.log(`\n📊 总Chunks统计 (去重后):`);
    console.log(`   总数: ${allChunks.length}`);

    if (allChunks.length === 0) {
      console.log('⚠️ 未找到任何chunks');
      return;
    }

    const textChunks = allChunks.filter((c: any) => c.chunk_type === 'TEXT');
    const tableChunks = allChunks.filter((c: any) => c.chunk_type === 'TABLE');
    const imageChunks = allChunks.filter((c: any) => c.chunk_type === 'IMAGE');

    console.log(`   TEXT类型: ${textChunks.length}`);
    console.log(`   TABLE类型: ${tableChunks.length}`);
    console.log(`   IMAGE类型: ${imageChunks.length}`);

    // 按文档分组
    const chunksByDocument: { [key: string]: any[] } = {};
    allChunks.forEach((chunk: any) => {
      const docName = chunk.document?.name || '未知文档';
      if (!chunksByDocument[docName]) {
        chunksByDocument[docName] = [];
      }
      chunksByDocument[docName].push(chunk);
    });

    console.log(`\n📄 按文档分组:`);
    Object.entries(chunksByDocument).forEach(([docName, chunks], index) => {
      console.log(`\n   [${index + 1}] ${docName}: ${chunks.length}个chunks`);
    });

    // 显示前5个TEXT类型的chunks
    const textChunksToShow = textChunks.slice(0, 5);
    if (textChunksToShow.length > 0) {
      console.log(`\n📝 前${textChunksToShow.length}个TEXT chunks详情:`);
      textChunksToShow.forEach((chunk: any, index: number) => {
        console.log(`\n   [${index + 1}] Chunk 信息:`);
        console.log(`       - ID: ${chunk.id}`);
        console.log(`       - 类型: ${chunk.chunk_type}`);
        console.log(`       - 相似度分数: ${chunk.score}`);
        console.log(`       - 内容预览: ${chunk.content?.substring(0, 200)}...`);
        if (chunk.document) {
          console.log(`       - 所属文档: ${chunk.document.name}`);
        }
      });
    }

    // 保存chunks用于后续测试
    (global as any).testChunks = allChunks;
  }

  async testAIGenerationFlow() {
    console.log('\n----------------------------------------');
    console.log('📋 测试3: 模拟AI出题完整流程');
    console.log('----------------------------------------');

    const chunks = (global as any).testChunks || [];

    if (chunks.length === 0) {
      console.log('❌ 没有可用的chunks，无法模拟AI出题');
      return;
    }

    console.log(`\n🔄 步骤1: 处理和过滤chunks`);
    const validChunks = chunks.filter((c: any) => 
      c.content && c.content.trim().length > 0 &&
      (c.chunk_type === 'TEXT' || c.chunk_type === 'TABLE')
    );

    console.log(`   总chunks: ${chunks.length}`);
    console.log(`   有效chunks: ${validChunks.length}`);

    if (validChunks.length === 0) {
      console.log('❌ 没有有效的chunks');
      return;
    }

    console.log('\n🔄 步骤2: 准备知识内容');
    const processedChunks = validChunks.map((chunk: any) => {
      let content = '';
      if (chunk.chunk_type === 'TEXT') {
        content = chunk.content;
      } else if (chunk.chunk_type === 'TABLE') {
        content = `[TABLE_START]\n${chunk.content}\n[TABLE_END]`;
      }
      return {
        type: chunk.chunk_type,
        content: content,
        document: chunk.document?.name || '未知文档'
      };
    });

    const knowledgeContent = processedChunks.map((c: any) => c.content).join('\n\n');
    console.log(`   知识内容总长度: ${knowledgeContent.length} 字符`);

    console.log('\n🔄 步骤3: 验证知识内容');
    if (knowledgeContent.length < 100) {
      console.log('⚠️ 知识内容过短，可能影响AI出题质量');
    } else {
      console.log('✅ 知识内容充足，可以用于AI出题');
    }

    console.log('\n🔄 步骤4: 生成Prompt预览');
    const promptPreview = knowledgeContent.substring(0, 500);
    console.log(`   Prompt内容预览 (前500字符):`);
    console.log(`   ${promptPreview}...`);

    console.log('\n✅ AI出题流程验证完成');
    console.log(`   - 文档数量: ${new Set(validChunks.map((c: any) => c.document?.id)).size}`);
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
