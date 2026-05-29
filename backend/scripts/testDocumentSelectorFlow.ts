import { Client } from 'pg';
import dotenv from 'dotenv';
import path from 'path';
import knowledgeStackService from '../src/services/KnowledgeStackService';

// 加载环境变量
const envPath = path.resolve(__dirname, '../.env');
dotenv.config({ path: envPath });

const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  database: process.env.DB_NAME || 'smarttrain',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '',
};

async function main() {
  console.log('========================================');
  console.log('  文档选择器调用链测试');
  console.log('========================================\n');

  const client = new Client(DB_CONFIG);
  await client.connect();

  // 查询有 ks_folder_id 的课程
  const query = `
    SELECT id, title, ks_folder_id
    FROM courses
    WHERE ks_folder_id IS NOT NULL AND status IN ('published', 'draft')
    ORDER BY title
    LIMIT 5
  `;
  const result = await client.query(query);
  await client.end();

  console.log(`找到 ${result.rows.length} 门有 ksFolderId 的课程\n`);

  for (const course of result.rows) {
    console.log('----------------------------------------');
    console.log(`📚 课程: ${course.title}`);
    console.log(`   course_id: ${course.id}`);
    console.log(`   ks_folder_id (path_part_id): ${course.ks_folder_id}`);
    console.log('');

    // ===== 步骤1: 模拟 DocumentSelector 的 searchFolderByName =====
    console.log('>>> 步骤1: searchFolderByName("' + course.title + '", 5)');
    const folders = await knowledgeStackService.searchFolderByName(course.title, 5);
    console.log(`    搜索结果: ${folders.length} 个文件夹`);

    let folderMetadataId: string | undefined;
    const targetFolder = folders.find((f: any) => f.name === course.title);
    if (targetFolder) {
      folderMetadataId = targetFolder.id;
      console.log(`    ✅ 找到同名文件夹:`);
      console.log(`       folder_id (metadata_obj_id): ${targetFolder.id}`);
      console.log(`       path_part_id: ${targetFolder.path_part_id}`);

      // 检查 path_part_id 是否与数据库一致
      if (targetFolder.path_part_id === course.ks_folder_id) {
        console.log(`       ✅ path_part_id 与数据库一致`);
      } else {
        console.log(`       ❌ path_part_id 与数据库不一致!`);
        console.log(`          数据库: ${course.ks_folder_id}`);
        console.log(`          KS实际: ${targetFolder.path_part_id}`);
      }
    } else {
      console.log(`    ⚠️ 未找到名为 "${course.title}" 的文件夹`);
      if (folders.length > 0) {
        console.log(`       搜索结果中的文件夹:`);
        folders.forEach((f: any) => {
          console.log(`         - ${f.name} (id=${f.id}, path_part_id=${f.path_part_id})`);
        });
      }
    }

    // ===== 步骤2: 模拟 DocumentSelector 的 listFolderContents =====
    console.log('');
    console.log('>>> 步骤2: listFolderContents(ksFolderId, folderMetadataId)');
    console.log(`    path_part_id: ${course.ks_folder_id}`);
    console.log(`    folderMetadataId: ${folderMetadataId || '(未提供，将尝试解析)'}'`);

    const contents = await knowledgeStackService.listFolderContents(
      course.ks_folder_id,
      folderMetadataId
    );

    const items = contents?.items || [];
    const documents = items.filter((item: any) => item.part_type === 'DOCUMENT');
    const subfolders = items.filter((item: any) => item.part_type === 'FOLDER');

    console.log(`    返回 items 总数: ${items.length}`);
    console.log(`    文档数: ${documents.length}`);
    console.log(`    子文件夹数: ${subfolders.length}`);

    if (documents.length > 0) {
      console.log(`    文档列表:`);
      documents.forEach((doc: any, idx: number) => {
        const status = doc.active_version?.system_metadata?.pipeline_state?.status || 'unknown';
        console.log(`      [${idx + 1}] ${doc.name} (status=${status})`);
      });
    } else if (items.length === 0) {
      console.log(`    ❌ 文件夹内容为空！`);
    }

    console.log('');
  }

  console.log('========================================');
  console.log('  测试完成');
  console.log('========================================');
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('脚本执行失败:', error);
    process.exit(1);
  });
