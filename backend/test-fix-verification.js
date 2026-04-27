const knowledgeStackService = require('./dist/services/KnowledgeStackService').default;

async function testFix() {
  console.log('=== 验证修复结果 ===\n');

  const pathPartId = '019d2313-ed26-7279-b69b-4af2d772e5b2';
  const folderId = '019d2313-ed25-7073-a5bc-b22fb7d1a8a8';

  try {
    // 测试 1: 使用旧的 path_part_id 方式（应该失败或返回空）
    console.log('测试 1: 使用旧的 path_part_id 方式');
    console.log(`调用: listFolderContents('${pathPartId}')`);
    const result1 = await knowledgeStackService.listFolderContents(pathPartId);
    console.log(`结果: ${result1.items?.length || 0} 个项目`);
    if (result1.items?.length === 0) {
      console.log('⚠️ 旧方式无法找到文件夹（符合预期，因为文件夹不在前20个中）\n');
    } else {
      console.log('✅ 旧方式意外成功\n');
    }

    // 测试 2: 使用新的 folder_id 方式（应该成功）
    console.log('测试 2: 使用新的 folder_id 方式');
    console.log(`调用: listFolderContents('${pathPartId}', '${folderId}')`);
    const result2 = await knowledgeStackService.listFolderContents(pathPartId, folderId);
    const docs2 = result2.items?.filter(i => i.part_type === 'DOCUMENT') || [];
    console.log(`结果: ${result2.items?.length || 0} 个项目 (${docs2.length} 个文档)`);
    if (docs2.length > 0) {
      console.log('✅ 新方式成功获取文档！\n');
      console.log('文档列表:');
      docs2.forEach((doc, i) => {
        console.log(`  [${i + 1}] ${doc.name}`);
      });
    } else {
      console.log('❌ 新方式也失败了\n');
    }

    // 测试 3: 使用搜索 API 获取 folder_id，然后获取内容
    console.log('\n测试 3: 使用搜索 API 链式调用');
    console.log(`调用: searchFolderByName('新员工入职培训-1')`);
    const folders = await knowledgeStackService.searchFolderByName('新员工入职培训-1', 5);
    
    if (folders.length > 0) {
      const targetFolder = folders.find(f => f.name === '新员工入职培训-1');
      if (targetFolder) {
        console.log(`✅ 找到文件夹: ${targetFolder.name}`);
        console.log(`   folder_id: ${targetFolder.id}`);
        
        console.log(`\n调用: listFolderContentsById('${targetFolder.id}')`);
        const result3 = await knowledgeStackService.listFolderContentsById(targetFolder.id);
        const docs3 = result3.items?.filter(i => i.part_type === 'DOCUMENT') || [];
        console.log(`结果: ${result3.items?.length || 0} 个项目 (${docs3.length} 个文档)`);
        
        if (docs3.length > 0) {
          console.log('\n✅ 搜索 API 链式调用成功！');
        }
      }
    }

    // 总结
    console.log('\n' + '='.repeat(60));
    console.log('修复总结');
    console.log('='.repeat(60));
    console.log('问题原因:');
    console.log('  旧方式使用 path_part_id 遍历父文件夹查找 folder_id');
    console.log('  但 API 只返回前 20 个结果，目标文件夹不在其中');
    console.log('');
    console.log('解决方案:');
    console.log('  1. 新增 searchFolderByName() 方法使用搜索 API');
    console.log('  2. 新增 listFolderContentsById() 方法直接使用 folder_id');
    console.log('  3. 修改 listFolderContents() 接受可选的 folder_id 参数');
    console.log('');
    console.log('推荐用法:');
    console.log('  // 方式1: 先搜索获取 folder_id，再获取内容');
    console.log('  const folders = await searchFolderByName("课程名称");');
    console.log('  const contents = await listFolderContentsById(folders[0].id);');
    console.log('');
    console.log('  // 方式2: 直接传入 folder_id');
    console.log('  const contents = await listFolderContents(pathPartId, folderId);');
    console.log('='.repeat(60));

  } catch (error) {
    console.error('❌ 测试失败:', error.message);
    console.error(error.stack);
  }
}

testFix().then(() => {
  process.exit(0);
}).catch((error) => {
  console.error('脚本执行失败:', error);
  process.exit(1);
});
