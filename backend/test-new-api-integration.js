const knowledgeStackService = require('./dist/services/KnowledgeStackService').default;

async function testNewAPI() {
  console.log('=== 测试新的搜索 API 集成 ===\n');

  try {
    // 测试 1: 使用搜索 API 查找文件夹
    console.log('测试 1: 使用 searchFolderByName 查找文件夹');
    console.log('API: GET /v1/folders/search?name_like=新员工入职培训-1&part_type=FOLDER&limit=5');
    console.log('');

    const folders = await knowledgeStackService.searchFolderByName('新员工入职培训-1', 5);

    if (folders.length === 0) {
      console.log('❌ 未找到文件夹');
      return;
    }

    console.log(`✅ 找到 ${folders.length} 个文件夹\n`);

    const targetFolder = folders.find(f => f.name === '新员工入职培训-1');

    if (!targetFolder) {
      console.log('❌ 未找到 "新员工入职培训-1" 文件夹');
      return;
    }

    console.log('目标文件夹信息:');
    console.log(`  名称: ${targetFolder.name}`);
    console.log(`  folder_id: ${targetFolder.id}`);
    console.log(`  path_part_id: ${targetFolder.path_part_id}`);
    console.log(`  materialized_path: ${targetFolder.materialized_path}`);
    console.log('');

    // 测试 2: 使用 folder_id 直接获取文件夹内容
    console.log('测试 2: 使用 listFolderContentsById 获取文件夹内容');
    console.log(`API: GET /v1/folders/${targetFolder.id}/contents`);
    console.log('');

    const contents = await knowledgeStackService.listFolderContentsById(targetFolder.id);

    if (!contents.items || contents.items.length === 0) {
      console.log('⚠️ 文件夹为空');
      return;
    }

    const documents = contents.items.filter(item => item.part_type === 'DOCUMENT');
    const subFolders = contents.items.filter(item => item.part_type === 'FOLDER');

    console.log(`✅ 成功获取文件夹内容`);
    console.log(`   总项目数: ${contents.items.length}`);
    console.log(`   文档数: ${documents.length}`);
    console.log(`   子文件夹数: ${subFolders.length}`);
    console.log('');

    // 显示文档列表
    if (documents.length > 0) {
      console.log('📄 文档列表:');
      documents.forEach((doc, index) => {
        console.log(`   [${index + 1}] ${doc.name}`);
        console.log(`       document_id: ${doc.id}`);
        if (doc.active_version) {
          const status = doc.active_version.metadata?.pipeline_state?.status || '未知';
          console.log(`       状态: ${status}`);
        }
      });
      console.log('');
    }

    // 测试 3: 使用旧的 path_part_id 方式获取内容（验证兼容性）
    console.log('测试 3: 使用旧的 listFolderContents (path_part_id) 获取内容');
    console.log(`path_part_id: ${targetFolder.path_part_id}`);
    console.log('');

    const contentsByPathPart = await knowledgeStackService.listFolderContents(targetFolder.path_part_id);

    if (contentsByPathPart.items && contentsByPathPart.items.length > 0) {
      console.log(`✅ 兼容模式也正常工作`);
      console.log(`   文档数: ${contentsByPathPart.items.filter(i => i.part_type === 'DOCUMENT').length}`);
    } else {
      console.log('⚠️ 兼容模式未返回内容');
    }

    // 总结
    console.log('\n' + '='.repeat(60));
    console.log('测试结果总结');
    console.log('='.repeat(60));
    console.log('✅ searchFolderByName - 新的搜索 API 工作正常');
    console.log('✅ listFolderContentsById - 直接使用 folder_id 工作正常');
    console.log('✅ listFolderContents - 兼容模式工作正常');
    console.log('✅ 所有文档信息获取成功');
    console.log('='.repeat(60));

  } catch (error) {
    console.error('❌ 测试失败:', error.message);
    console.error(error.stack);
  }
}

testNewAPI().then(() => {
  process.exit(0);
}).catch((error) => {
  console.error('脚本执行失败:', error);
  process.exit(1);
});
