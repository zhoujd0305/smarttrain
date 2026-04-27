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
// 注意：需要使用 folder_id 而不是 path_part_id 来获取内容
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

  // 获取文件夹内容（包括文档和子文件夹）
  async getFolderContents(folderId: string): Promise<any[]> {
    try {
      console.log(`\n📁 获取文件夹内容: ${folderId}`);
      
      const response = await this.axiosInstance.get(`/v1/folders/${folderId}/contents`);

      console.log(`✅ 成功获取文件夹内容`);
      console.log(`   项目数: ${response.data?.items?.length || 0}`);
      
      return response.data?.items || [];
    } catch (error: any) {
      console.error(`❌ 获取文件夹内容失败:`, error.message);
      if (error.response) {
        console.error(`   状态码: ${error.response.status}`);
      }
      return [];
    }
  }
}

// 解析文档状态（与前端使用相同的逻辑）
function parseDocumentStatus(doc: any): { 
  status: string; 
  ksStatus: string;
  progress: number;
} {
  // 获取处理状态（小写）
  // 正确的字段路径：active_version.system_metadata.pipeline_state.status
  const pipelineState = doc.active_version?.system_metadata?.pipeline_state;
  const ksStatus = (pipelineState?.status || '').toLowerCase();
  
  // 获取处理进度（如果有）
  const progress = pipelineState?.chunks_processed || 0;

  // 根据KS状态映射到培训系统状态
  switch (ksStatus) {
    case 'completed':
      return { status: '就绪', ksStatus: 'completed', progress };
    case 'processing':
      return { status: progress > 0 ? `解析中 ${Math.round(progress)}%` : '解析中', ksStatus: 'processing', progress };
    case 'pending':
      return { status: '等待解析', ksStatus: 'pending', progress };
    case 'failed':
      return { status: '解析失败', ksStatus: 'failed', progress };
    default:
      return { status: '等待解析', ksStatus: 'unknown', progress };
  }
}

// 测试服务
class TestService {
  private ksClient: KSApiClient;

  constructor() {
    this.ksClient = new KSApiClient();
  }

  async runTest() {
    console.log('========================================');
    console.log('🧪 测试文档状态获取');
    console.log('========================================');
    console.log(`API URL: ${NEW_KS_BASE_URL}`);
    console.log(`测试文件夹ID: ${TEST_COURSE_FOLDER_ID}\n`);

    // 获取文件夹内容
    const items = await this.ksClient.getFolderContents(TEST_COURSE_FOLDER_ID);

    // 过滤出文档
    const documents = items.filter((item: any) => item.part_type === 'DOCUMENT');

    if (documents.length === 0) {
      console.log('⚠️ 未找到任何文档');
      return;
    }

    console.log(`\n📊 找到 ${documents.length} 个文档\n`);

    documents.forEach((doc: any, index: number) => {
      const { status, ksStatus, progress } = parseDocumentStatus(doc);
      const totalPages = doc.active_version?.system_metadata?.total_pages || 0;

      console.log(`[${index + 1}] ${doc.name}`);
      console.log(`    ID: ${doc.id}`);
      console.log(`    Path Part ID: ${doc.path_part_id}`);
      console.log(`    原始KS状态: ${ksStatus}`);
      console.log(`    映射后状态: ${status}`);
      console.log(`    页数: ${totalPages}`);
      console.log(`    进度: ${progress}`);
      
      // 打印原始数据结构用于调试
      console.log(`    原始数据 - active_version:`);
      console.log(`      - id: ${doc.active_version?.id}`);
      console.log(`      - system_metadata.pipeline_state.status: ${doc.active_version?.system_metadata?.pipeline_state?.status}`);
      console.log(`      - system_metadata.total_pages: ${doc.active_version?.system_metadata?.total_pages}`);
      console.log();
    });

    // 统计各状态数量
    const statusCount: Record<string, number> = {};
    documents.forEach((doc: any) => {
      const { ksStatus } = parseDocumentStatus(doc);
      statusCount[ksStatus] = (statusCount[ksStatus] || 0) + 1;
    });

    console.log('----------------------------------------');
    console.log('状态统计:');
    console.log('----------------------------------------');
    Object.entries(statusCount).forEach(([status, count]) => {
      console.log(`  ${status}: ${count} 个文档`);
    });

    console.log('\n========================================');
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
