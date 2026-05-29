import { Client } from 'pg';
import dotenv from 'dotenv';
import path from 'path';
import knowledgeStackService from '../src/services/KnowledgeStackService';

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
  console.log('  所有课程文档可见性检查');
  console.log('========================================\n');

  const client = new Client(DB_CONFIG);
  await client.connect();

  const query = `
    SELECT c.id, c.title, c.ks_folder_id, c.status,
           COUNT(f.id) as local_file_count,
           COUNT(f.ks_document_id) as ks_uploaded_count
    FROM courses c
    LEFT JOIN files f ON f.course_id = c.id
    WHERE c.ks_folder_id IS NOT NULL
      AND c.status IN ('published', 'draft')
    GROUP BY c.id, c.title, c.ks_folder_id, c.status
    ORDER BY c.title
  `;
  const result = await client.query(query);

  let totalCourses = result.rows.length;
  let emptyKSCourses = 0;
  let mismatchCourses = 0;
  let okCourses = 0;

  for (const course of result.rows) {
    const contents = await knowledgeStackService.listFolderContents(course.ks_folder_id);
    const items = contents?.items || [];
    const documents = items.filter((item: any) => item.part_type === 'DOCUMENT');

    if (documents.length === 0) {
      emptyKSCourses++;
      console.log(`❌ [KS空文件夹] ${course.title}`);
      console.log(`    本地文件数: ${course.local_file_count}, 已上传KS: ${course.ks_uploaded_count}`);
      console.log(`    ks_folder_id: ${course.ks_folder_id}`);

      // 尝试搜索同名文件夹
      const folders = await knowledgeStackService.searchFolderByName(course.title, 5);
      const target = folders.find((f: any) => f.name === course.title);
      if (target) {
        if (target.path_part_id !== course.ks_folder_id) {
          mismatchCourses++;
          console.log(`    ⚠️ KS存在同名文件夹但ID不一致!`);
          console.log(`       数据库: ${course.ks_folder_id}`);
          console.log(`       KS实际: ${target.path_part_id}`);
        } else {
          console.log(`    ✅ KS文件夹ID一致，但确实没有文档`);
        }
      } else {
        console.log(`    ⚠️ KS中未找到同名文件夹`);
      }
      console.log('');
    } else {
      okCourses++;
      console.log(`✅ ${course.title} (${documents.length}个文档)`);
    }
  }

  await client.end();

  console.log('\n========================================');
 console.log('  检查结果汇总');
  console.log('========================================');
  console.log(`总课程数: ${totalCourses}`);
  console.log(`✅ KS有文档: ${okCourses}`);
  console.log(`❌ KS无文档: ${emptyKSCourses}`);
  console.log(`⚠️  ID不一致: ${mismatchCourses}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('脚本执行失败:', error);
    process.exit(1);
  });
