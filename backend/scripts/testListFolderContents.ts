import dotenv from 'dotenv';
import path from 'path';

// 加载环境变量
const envPath = path.resolve(__dirname, '../.env');
dotenv.config({ path: envPath });

// 动态导入 KnowledgeStackService
async function testListFolderContents() {
  console.log('=== 测试 listFolderContents 方法 ===\n');

  try {
    // 动态导入服务
    const { default: knowledgeStackService } = await import('../src/services/KnowledgeStackService');

    // 测试用的 path_part_id（新员工入职培训-1）
    const testPathPartId = '019ce546-5342-766b-a455-39948ae7eac4';

    console.log(`测试 Path Part ID: ${testPathPartId}\n`);

    // 测试1: 获取 folder_id
    console.log('测试1: 通过 path_part_id 获取 folder_id');
    const folderId = await knowledgeStackService.getFolderIdByPathPartId(testPathPartId);
    console.log(`结果: ${folderId ? '成功' : '失败'}`);
    console.log(`Folder ID: ${folderId}\n`);

    // 测试2: 获取文件夹内容
    console.log('测试2: 获取文件夹内容');
    const contents = await knowledgeStackService.listFolderContents(testPathPartId);

    if (contents.items && contents.items.length > 0) {
      console.log(`✅ 成功获取文件夹内容`);
      console.log(`   项目数: ${contents.items.length}\n`);

      // 显示文档列表
      const documents = contents.items.filter((item: any) => item.part_type === 'DOCUMENT');
      console.log(`📄 文档列表 (${documents.length} 个):`);
      documents.forEach((doc: any, index: number) => {
        console.log(`   [${index + 1}] ${doc.name}`);
        console.log(`       - ID: ${doc.id}`);
        console.log(`       - Path Part ID: ${doc.path_part_id}`);
        console.log(`       - 状态: ${doc.active_version?.metadata?.pipeline_state?.status || 'N/A'}`);
      });
    } else {
      console.log('⚠️ 文件夹为空或获取失败');
    }

    console.log('\n=== 测试完成 ===');

  } catch (error) {
    console.error('测试失败:', error);
  }
}

// 执行测试
testListFolderContents().then(() => {
  process.exit(0);
}).catch((error) => {
  console.error('测试脚本执行失败:', error);
  process.exit(1);
});
