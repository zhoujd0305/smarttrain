import knowledgeStackService from '../src/services/KnowledgeStackService';

async function listFolders() {
  try {
    console.log('🔍 正在获取培训课程文件夹列表...\n');
    const trainingId = knowledgeStackService.getTrainingCoursePathPartId();
    console.log('Training Course Path Part ID:', trainingId);
    
    const contents = await knowledgeStackService.listFolderContents(trainingId);
    
    if (!contents.items || contents.items.length === 0) {
      console.log('⚠️  没有找到任何文件夹');
      return;
    }
    
    console.log('\n📁 找到以下文件夹：\n');
    const folders = contents.items.filter((item: any) => item.part_type === 'FOLDER');
    
    folders.forEach((item: any, index: number) => {
      console.log(`${index + 1}. ${item.name}`);
      console.log(`   Path Part ID: ${item.path_part_id}`);
      console.log(`   Metadata ID:  ${item.id}`);
      console.log('');
    });
    
    console.log(`总计: ${folders.length} 个文件夹`);
    
    // 选择第一个有文档的文件夹进行详细检查
    if (folders.length > 0) {
      console.log('\n🔍 检查第一个文件夹中的文档...\n');
      const firstFolder = folders[0];
      console.log(`文件夹: ${firstFolder.name}`);
      console.log(`Path Part ID: ${firstFolder.path_part_id}`);
      
      const folderContents = await knowledgeStackService.listFolderContents(
        firstFolder.path_part_id,
        undefined,
        firstFolder.name
      );
      
      const documents = folderContents.items?.filter((item: any) => 
        item.part_type === 'DOCUMENT' || item.type === 'DOCUMENT'
      ) || [];
      
      console.log(`\n📄 找到 ${documents.length} 个文档:\n`);
      documents.forEach((doc: any, index: number) => {
        console.log(`   ${index + 1}. ${doc.name || doc.title}`);
        console.log(`      ID: ${doc.id}`);
        console.log(`      Status: ${doc.active_version?.system_metadata?.pipeline_state?.status || 'unknown'}`);
        console.log('');
      });
      
      if (documents.length > 0) {
        console.log('✅ 推荐使用以下环境变量运行测试:');
        console.log(`   export TEST_FOLDER_ID="${firstFolder.path_part_id}"`);
        console.log(`   export TEST_FOLDER_NAME="${firstFolder.name}"`);
        console.log(`   export TEST_DOCUMENT_ID="${documents[0].id}"`);
      }
    }
  } catch (error: any) {
    console.error('❌ 获取文件夹失败:', error.message);
    if (error.response) {
      console.error('Response status:', error.response.status);
      console.error('Response data:', error.response.data);
    }
  }
}

listFolders();
