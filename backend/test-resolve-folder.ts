import dotenv from 'dotenv';
dotenv.config();

import knowledgeStackService from './src/services/KnowledgeStackService';

async function test() {
  const testFolders = [
    '019e1621-f9fd-7f4f-b45a-151813962b46',
    '019e4434-a971-7d9e-ad76-c6344a2302d9',
    '019d2313-1d8e-7a43-aab6-799d9171b283',
  ];

  for (const folderId of testFolders) {
    console.log(`\n--- Testing: ${folderId} ---`);
    try {
      const resolved = await knowledgeStackService.getFolderIdByPathPartId(folderId);
      if (resolved) {
        console.log(`✅ Resolved to: ${resolved}`);
        const contents = await knowledgeStackService.listFolderContentsById(resolved);
        const items = contents?.items || [];
        console.log(`   Contents: ${items.length} items`);
      } else {
        console.log(`❌ Could not resolve folder_id`);
      }
    } catch (error: any) {
      console.error(`❌ Error:`, error.message);
    }
  }
}

test();
