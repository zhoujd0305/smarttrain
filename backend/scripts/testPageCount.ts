import axios from 'axios';
import dotenv from 'dotenv';
import path from 'path';

// 加载环境变量
const envPath = path.resolve(__dirname, '../.env');
dotenv.config({ path: envPath });

// 新KS服务配置
const NEW_KS_BASE_URL = "https://ks2.newbund31.com:58000";
const API_KEY = "sk-user-23afc3391038e0e68abeb4ee776df2c044f81c053164160988427c64c071e1fb";

// 测试用的课程文件夹 folder_id（新员工入职培训-1）
const TEST_COURSE_FOLDER_ID = '019d08f5-25fc-7d3e-9f5c-b4c6034d6d25';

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
  async getFolderContents(folderId: string): Promise<any[]> {
    try {
      const response = await this.axiosInstance.get(`/v1/folders/${folderId}/contents`);
      return response.data?.items || [];
    } catch (error: any) {
      console.error(`❌ 获取文件夹内容失败:`, error.message);
      return [];
    }
  }
}

// 提取页数（与前端使用相同的逻辑）
function extractPageCount(doc: any): number {
  // 优先从active_version.system_metadata获取
  if (doc.active_version?.system_metadata) {
    const totalPages = doc.active_version.system_metadata.total_pages;
    if (totalPages && totalPages > 0) {
      return totalPages;
    }
  }

  // 从document_version_metadata获取（兼容旧格式）
  if (doc.active_version?.document_version_metadata) {
    const metadata = doc.active_version.document_version_metadata;
    const pages = metadata.num_pages || metadata.page_count || metadata.total_pages;
    if (pages && pages > 0) {
      return pages;
    }
  }

  // 从document_metadata获取（兼容旧格式）
  if (doc.document_metadata) {
    const pages = doc.document_metadata.num_pages || doc.document_metadata.page_count || doc.document_metadata.total_pages;
    if (pages && pages > 0) {
      return pages;
    }
  }

  // 直接从文档对象获取
  const pages = doc.num_pages || doc.page_count || doc.total_pages;
  if (pages && pages > 0) {
    return pages;
  }

  // 如果都没有找到页数，返回0（显示"页数未知"）
  return 0;
}

// 测试服务
class TestService {
  private ksClient: KSApiClient;

  constructor() {
    this.ksClient = new KSApiClient();
  }

  async runTest() {
    console.log('========================================');
    console.log('🧪 测试页数提取');
    console.log('========================================\n');

    // 获取文件夹内容
    const items = await this.ksClient.getFolderContents(TEST_COURSE_FOLDER_ID);

    // 过滤出文档
    const documents = items.filter((item: any) => item.part_type === 'DOCUMENT');

    if (documents.length === 0) {
      console.log('⚠️ 未找到任何文档');
      return;
    }

    console.log(`📊 找到 ${documents.length} 个文档\n`);

    documents.forEach((doc: any, index: number) => {
      const pageCount = extractPageCount(doc);

      console.log(`[${index + 1}] ${doc.name}`);
      console.log(`    提取的页数: ${pageCount > 0 ? pageCount + ' 页' : '页数未知'}`);
      
      // 打印原始数据中的页数字段
      console.log(`    原始数据:`);
      console.log(`      - system_metadata.total_pages: ${doc.active_version?.system_metadata?.total_pages}`);
      console.log(`      - system_metadata.total_sections: ${doc.active_version?.system_metadata?.total_sections}`);
      console.log(`      - system_metadata.total_chunks: ${doc.active_version?.system_metadata?.total_chunks}`);
      console.log();
    });

    console.log('========================================');
    console.log('🎉 测试完成');
    console.log('========================================');
  }
}

// 执行测试
async function main() {
  try {
    const testService = new TestService();
    await testService.runTest();
    process.exit(0);
  } catch (error) {
    console.error('测试执行失败:', error);
    process.exit(1);
  }
}

main();
