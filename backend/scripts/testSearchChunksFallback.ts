import knowledgeStackService from '../src/services/KnowledgeStackService';

async function main() {
  console.log('========================================');
  console.log('  测试 searchChunks 回退路径');
  console.log('========================================\n');

  const pathPartId = '019ce501-95ac-72af-a7f1-5f5f686e5c51'; // 培训课程文件夹

  // 测试1: 空查询字符串
  console.log('>>> 测试1: searchChunks("", 50, pathPartId)');
  try {
    const results1 = await knowledgeStackService.searchChunks('', 50, pathPartId);
    console.log(`    返回 ${results1.length} 个 chunks`);
  } catch (error: any) {
    console.log(`    错误: ${error.message}`);
  }

  // 测试2: 有效查询字符串
  console.log('\n>>> 测试2: searchChunks("消防安全", 50, pathPartId)');
  try {
    const results2 = await knowledgeStackService.searchChunks('消防安全', 50, pathPartId);
    console.log(`    返回 ${results2.length} 个 chunks`);
    if (results2.length > 0) {
      console.log(`    第一个chunk类型: ${results2[0].chunk_type}`);
      console.log(`    第一个chunk内容预览: ${(results2[0].content || '').substring(0, 80)}...`);
    }
  } catch (error: any) {
    console.log(`    错误: ${error.message}`);
  }

  // 测试3: 针对具体课程的文件夹
  const courseFolderId = '019e4434-a971-7d9e-ad76-c6344a2302d9'; // 2026消防安全培训
  console.log(`\n>>> 测试3: searchChunks("消防", 50, courseFolderId)`);
  try {
    const results3 = await knowledgeStackService.searchChunks('消防', 50, courseFolderId);
    console.log(`    返回 ${results3.length} 个 chunks`);
  } catch (error: any) {
    console.log(`    错误: ${error.message}`);
  }

  console.log('\n========================================');
  console.log('  测试完成');
  console.log('========================================');
}

main().catch(console.error);
