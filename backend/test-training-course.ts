import dotenv from 'dotenv';
dotenv.config();

import knowledgeStackService from './src/services/KnowledgeStackService';

async function test() {
  const trainingCourseId = knowledgeStackService.getTrainingCoursePathPartId();
  console.log('Training Course Path Part ID:', trainingCourseId);
  
  console.log('\n--- Testing getFolderIdByPathPartId for training course ---');
  const folderId = await knowledgeStackService.getFolderIdByPathPartId(trainingCourseId);
  console.log('Resolved folder_id:', folderId);
  
  if (folderId) {
    console.log('\n--- Testing listFolderContentsById ---');
    const contents = await knowledgeStackService.listFolderContentsById(folderId);
    const items = contents?.items || [];
    console.log(`Items: ${items.length}`);
    items.forEach((item: any) => {
      console.log(`  - ${item.name} (${item.part_type})`);
    });
  }
}

test();
