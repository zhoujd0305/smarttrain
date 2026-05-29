import knowledgeStackService from '../src/services/KnowledgeStackService';

async function main() {
  const ids = [
    '019ce501-95ac-72af-a7f1-5f5f686e5c51',
    '019e4434-a971-7d9e-ad76-c6344a2302d9',
    '019e1621-f9fd-7f4f-b45a-151813962b46',
    '4ef03002-f1dc-47f1-bbc7-738226daf0ff',
    '019d2313-1f97-7840-bb65-819f69e88f79',
  ];

  for (const id of ids) {
    const result = await knowledgeStackService.getFolderIdByPathPartId(id);
    console.log(`getFolderIdByPathPartId(${id}) = ${result || 'null'}`);
  }
}

main().catch(console.error);
