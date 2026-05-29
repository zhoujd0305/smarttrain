import dotenv from 'dotenv';
dotenv.config();

import knowledgeStackService from './src/services/KnowledgeStackService';

async function test() {
  // 测试一个有文档的课程文件夹
  const folderPathPartId = '019e1621-f9fd-7f4f-b45a-151813962b46';
  
  console.log('Testing folder:', folderPathPartId);
  const folderId = await knowledgeStackService.getFolderIdByPathPartId(folderPathPartId);
  console.log('Resolved folder_id:', folderId);
  
  if (folderId) {
    const contents = await knowledgeStackService.listFolderContentsById(folderId);
    const items = contents?.items || [];
    console.log(`\nTotal items: ${items.length}`);
    
    items.forEach((item: any, i: number) => {
      console.log(`\n[${i}]`);
      console.log('  id:', item.id);
      console.log('  name:', item.name);
      console.log('  part_type:', item.part_type);
      console.log('  type:', item.type);
      console.log('  keys:', Object.keys(item).join(', '));
    });
    
    const docs = items.filter((item: any) => item.part_type === 'DOCUMENT' || item.type === 'DOCUMENT');
    console.log(`\nDocuments found: ${docs.length}`);
  }
}

test();
