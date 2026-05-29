import knowledgeStackService from '../src/services/KnowledgeStackService';

async function main() {
  const names = [
    '升舱3.0现场执行培训方案20260522',
    '2025现场音乐演出市场分析报告',
    '2026消防安全培训',
    'AI助手 DeepSeek赋能办公效率提升',
  ];

  for (const name of names) {
    console.log(`\n搜索: "${name}"`);
    const folders = await knowledgeStackService.searchFolderByName(name, 5);
    console.log(`  返回 ${folders.length} 个结果`);

    const exactMatch = folders.find((f: any) => f.name === name);
    if (exactMatch) {
      console.log(`  ✅ 精确匹配成功`);
      console.log(`     id: ${exactMatch.id}`);
      console.log(`     path_part_id: ${exactMatch.path_part_id}`);
    } else {
      console.log(`  ❌ 无精确匹配`);
      if (folders.length > 0) {
        folders.forEach((f: any, i: number) => {
          console.log(`     [${i}] "${f.name}" (path_part_id=${f.path_part_id})`);
        });
      }
    }
  }
}

main().catch(console.error);
