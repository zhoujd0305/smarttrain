import dotenv from 'dotenv';
dotenv.config();

import knowledgeStackService from './src/services/KnowledgeStackService';

async function test() {
  console.log('KS_API_KEY from env:', process.env.KS_API_KEY ? process.env.KS_API_KEY.substring(0, 20) + '...' : 'NOT SET');
  
  try {
    const folderId = '019e1621-f9fd-7f4f-b45a-151813962b46';
    console.log(`\nTesting listFolderContents with folder: ${folderId}`);
    const contents = await knowledgeStackService.listFolderContents(folderId, 'all');
    const items = Array.isArray(contents) ? contents : (contents?.items || []);
    console.log(`\n✅ SUCCESS - Got ${items.length} items`);
    if (items.length > 0) {
      console.log('First item:', JSON.stringify(items[0], null, 2).substring(0, 300));
    }
  } catch (error: any) {
    console.error('\n❌ FAILED:', error.message);
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Data:', error.response.data);
    }
  }
}

test();
