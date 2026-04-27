import axios from 'axios';
import dotenv from 'dotenv';
import path from 'path';

// 加载环境变量
const envPath = path.resolve(__dirname, '../.env');
dotenv.config({ path: envPath });

// 新KS服务配置
const NEW_KS_BASE_URL = "https://ks2.newbund31.com:58000";
const API_KEY = "sk-user-23afc3391038e0e68abeb4ee776df2c044f81c053164160988427c64c071e1fb";

// 培训课程文件夹的 path_part_id
const TRAINING_COURSE_PATH_PART_ID = "019ce501-95ac-72af-a7f1-5f5f686e5c51";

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

  // 列出所有文件夹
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
    console.log('🧪 KS2 API 测试 - 根文件夹内容检查');
    console.log('========================================');
    console.log(`API URL: ${NEW_KS_BASE_URL}`);
    console.log(`培训课程文件夹ID: ${TRAINING_COURSE_PATH_PART_ID}\n`);

    // 测试1: 列出根文件夹下的所有文件夹
    await this.testListRootFolders();

    // 测试2: 获取培训课程文件夹内容
    await this.testTrainingFolderContents();

    // 测试3: 搜索培训课程文件夹下的chunks
    await this.testSearchInTrainingFolder();

    console.log('\n========================================');
    console.log('🎉 所有测试完成');
    console.log('========================================');
  }

  async testListRootFolders() {
    console.log('\n----------------------------------------');
    console.log('📋 测试1: 列出根文件夹下的所有文件夹');
    console.log('----------------------------------------');

    const folders = await this.ksClient.listFolders();

    if (folders.length === 0) {
      console.log('⚠️ 没有找到任何文件夹');
      return;
    }

    console.log(`\n📊 文件夹列表:`);
    console.log(`   总数: ${folders.length}`);

    folders.forEach((folder: any, index: number) => {
      console.log(`\n   [${index + 1}] ${folder.name}`);
      console.log(`       - ID: ${folder.id}`);
      console.log(`       - Path Part ID: ${folder.path_part_id}`);
      console.log(`       - 类型: ${folder.part_type}`);
      console.log(`       - 创建时间: ${folder.created_at || 'N/A'}`);
    });
  }

  async testTrainingFolderContents() {
    console.log('\n----------------------------------------');
    console.log('📋 测试2: 获取培训课程文件夹内容');
    console.log('----------------------------------------');

    const folderContents = await this.ksClient.listFolderContents(TRAINING_COURSE_PATH_PART_ID);

    if (!folderContents.items || folderContents.items.length === 0) {
      console.log('⚠️ 培训课程文件夹为空或获取失败');
      return;
    }

    console.log(`\n📊 文件夹内容统计:`);
    console.log(`   总项目数: ${folderContents.items.length}`);

    const documents = folderContents.items.filter((item: any) => item.part_type === 'DOCUMENT');
    const folders = folderContents.items.filter((item: any) => item.part_type === 'FOLDER');

    console.log(`   文档数: ${documents.length}`);
    console.log(`   子文件夹数: ${folders.length}`);

    if (folders.length > 0) {
      console.log(`\n📁 子文件夹列表:`);
      folders.forEach((folder: any, index: number) => {
        console.log(`\n   [${index + 1}] ${folder.name}`);
        console.log(`       - ID: ${folder.id}`);
        console.log(`       - Path Part ID: ${folder.path_part_id}`);
        console.log(`       - 创建时间: ${folder.created_at || 'N/A'}`);
      });
    }

    if (documents.length > 0) {
      console.log(`\n📄 文档列表:`);
      documents.forEach((doc: any, index: number) => {
        console.log(`\n   [${index + 1}] ${doc.name}`);
        console.log(`       - ID: ${doc.id}`);
        console.log(`       - Path Part ID: ${doc.path_part_id}`);
        console.log(`       - 状态: ${doc.status || 'N/A'}`);
      });
    }

    // 保存第一个文件夹ID用于后续测试
    if (folders.length > 0) {
      (global as any).testFolderId = folders[0].path_part_id;
      (global as any).testFolderName = folders[0].name;
    }
  }

  async testSearchInTrainingFolder() {
    console.log('\n----------------------------------------');
    console.log('📋 测试3: 搜索培训课程文件夹下的chunks');
    console.log('----------------------------------------');

    // 使用培训课程文件夹ID作为搜索范围
    const searchQuery = "培训";
    const chunks = await this.ksClient.searchChunks(searchQuery, TRAINING_COURSE_PATH_PART_ID, 10);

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
    });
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
