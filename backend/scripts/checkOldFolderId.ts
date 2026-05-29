import knowledgeStackService from '../src/services/KnowledgeStackService';

async function main() {
  const oldId = 'a93f350c-e9f0-435d-9c53-41db77dd54e9';
  const newId = '019ce501-95ac-72af-a7f1-5f5f686e5c51';

  console.log('检查旧文件夹ID:', oldId);
  const oldExists = await knowledgeStackService.folderExists(oldId);
  console.log('  旧ID是否存在:', oldExists);

  if (oldExists) {
    const folderId = await knowledgeStackService.getFolderIdByPathPartId(oldId);
    console.log('  旧ID对应的folder_id:', folderId);
    if (folderId) {
      const contents = await knowledgeStackService.listFolderContentsById(folderId);
      console.log('  旧文件夹内容数:', contents.items?.length || 0);
    }
  }

  console.log('\n检查新文件夹ID:', newId);
  const newExists = await knowledgeStackService.folderExists(newId);
  console.log('  新ID是否存在:', newExists);

  if (newExists) {
    const folderId = await knowledgeStackService.getFolderIdByPathPartId(newId);
    console.log('  新ID对应的folder_id:', folderId);
    if (folderId) {
      const contents = await knowledgeStackService.listFolderContentsById(folderId);
      console.log('  新文件夹内容数:', contents.items?.length || 0);
    }
  }
}

main().catch(console.error);
