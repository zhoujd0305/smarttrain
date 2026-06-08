/**
 * 诊断特定课程的 chunks 获取问题
 * 课程：应知应会-前滩31员工手册（2026版）
 */

import knowledgeStackService from '../src/services/KnowledgeStackService';

const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function log(message: string, color: keyof typeof colors = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSection(title: string) {
  console.log('\n' + '='.repeat(70));
  log(title, 'cyan');
  console.log('='.repeat(70) + '\n');
}

async function diagnoseCourse(
  courseName: string,
  courseFolderId: string,
  courseTitle: string
) {
  logSection(`诊断课程: ${courseName}`);
  log(`课程名称: ${courseTitle}`, 'blue');
  log(`课程 Folder ID: ${courseFolderId}\n`, 'blue');

  // 步骤 1: 尝试获取文件夹内容（不带 folderName）
  log('🔍 步骤 1: 获取文件夹内容（不带 folderName）', 'yellow');
  try {
    const startTime = Date.now();
    const contentsWithoutName = await knowledgeStackService.listFolderContents(courseFolderId);
    const duration = Date.now() - startTime;

    const items = contentsWithoutName?.items || [];
    log(`✅ 成功获取文件夹内容`, 'green');
    log(`   耗时: ${duration}ms`, 'green');
    log(`   找到 ${items.length} 个 items`, 'green');

    if (items.length === 0) {
      log(`⚠️  警告: 文件夹为空`, 'yellow');
    } else {
      const documents = items.filter((item: any) =>
        item.part_type === 'DOCUMENT' || item.type === 'DOCUMENT'
      );
      log(`   其中文档数量: ${documents.length}`, 'green');

      documents.forEach((doc: any, index: number) => {
        log(`   ${index + 1}. ${doc.name || doc.title} (ID: ${doc.id})`, 'reset');
      });
    }
  } catch (error: any) {
    log(`❌ 失败: ${error.message}`, 'red');
    if (error.response) {
      log(`   Response status: ${error.response.status}`, 'red');
      log(`   Response data: ${JSON.stringify(error.response.data, null, 2)}`, 'red');
    }
  }

  // 步骤 2: 尝试获取文件夹内容（带 folderName）
  log('\n🔍 步骤 2: 获取文件夹内容（带 folderName）', 'yellow');
  try {
    const startTime = Date.now();
    const contentsWithName = await knowledgeStackService.listFolderContents(
      courseFolderId,
      undefined,
      courseTitle
    );
    const duration = Date.now() - startTime;

    const items = contentsWithName?.items || [];
    log(`✅ 成功获取文件夹内容`, 'green');
    log(`   耗时: ${duration}ms`, 'green');
    log(`   找到 ${items.length} 个 items`, 'green');

    if (items.length === 0) {
      log(`⚠️  警告: 文件夹为空`, 'yellow');
    } else {
      const documents = items.filter((item: any) =>
        item.part_type === 'DOCUMENT' || item.type === 'DOCUMENT'
      );
      log(`   其中文档数量: ${documents.length}`, 'green');

      documents.forEach((doc: any, index: number) => {
        log(`   ${index + 1}. ${doc.name || doc.title} (ID: ${doc.id})`, 'reset');
      });

      // 步骤 3: 测试获取每个文档的 chunks
      if (documents.length > 0) {
        log('\n🔍 步骤 3: 获取文档 chunks', 'yellow');

        for (const doc of documents.slice(0, 3)) { // 只测试前3个文档
          log(`\n   测试文档: ${doc.name || doc.title}`, 'blue');
          log(`   ID: ${doc.id}`, 'blue');

          try {
            const startTime = Date.now();
            const chunks = await knowledgeStackService.getAllChunksForDocument(doc.id);
            const duration = Date.now() - startTime;

            if (chunks.length === 0) {
              log(`   ⚠️  未获取到 chunks`, 'yellow');
            } else {
              log(`   ✅ 成功获取 ${chunks.length} 个 chunks (${duration}ms)`, 'green');

              // 统计 chunk 类型
              const typeStats = chunks.reduce((acc: any, chunk: any) => {
                acc[chunk.chunk_type] = (acc[chunk.chunk_type] || 0) + 1;
                return acc;
              }, {});

              log(`   Chunk 类型分布:`, 'reset');
              Object.entries(typeStats).forEach(([type, count]) => {
                log(`     - ${type}: ${count}`, 'reset');
              });
            }
          } catch (error: any) {
            log(`   ❌ 获取失败: ${error.message}`, 'red');
          }
        }
      }
    }
  } catch (error: any) {
    log(`❌ 失败: ${error.message}`, 'red');
    if (error.response) {
      log(`   Response status: ${error.response.status}`, 'red');
      log(`   Response data: ${JSON.stringify(error.response.data, null, 2)}`, 'red');
    }
  }

  // 步骤 4: 检查文件夹 ID 是否有效
  log('\n🔍 步骤 4: 验证文件夹 ID 有效性', 'yellow');
  try {
    // 尝试直接使用 folder ID 获取内容（假设 courseFolderId 是 metadata ID）
    log('   尝试将 courseFolderId 作为 metadata ID 获取内容...', 'reset');
    const contentsById = await knowledgeStackService.listFolderContentsById(courseFolderId);
    const items = contentsById?.items || [];
    log(`✅ 成功获取内容`, 'green');
    log(`   找到 ${items.length} 个 items`, 'green');
  } catch (error: any) {
    log(`❌ 作为 metadata ID 获取失败: ${error.message}`, 'red');
    log(`   说明 courseFolderId 不是有效的 metadata ID`, 'yellow');
  }
}

async function main() {
  log('🚀 课程 Chunks 获取问题诊断工具', 'cyan');
  log(`⏰ 开始时间: ${new Date().toLocaleString()}\n`, 'reset');

  // 诊断指定的课程
  // 注意：需要替换为实际的 courseFolderId 和 courseTitle
  const courseFolderId = process.env.TEST_COURSE_FOLDER_ID || '';
  const courseTitle = process.env.TEST_COURSE_TITLE || '应知应会-前滩31员工手册（2026版）';

  if (!courseFolderId) {
    log('⚠️  请设置 TEST_COURSE_FOLDER_ID 环境变量', 'yellow');
    log('   例如: export TEST_COURSE_FOLDER_ID=your_folder_id\n', 'yellow');

    // 列出所有可用的课程文件夹供选择
    log('🔍 正在获取所有可用的课程文件夹...', 'blue');
    try {
      const trainingId = knowledgeStackService.getTrainingCoursePathPartId();
      const contents = await knowledgeStackService.listFolderContents(trainingId);
      const folders = contents?.items?.filter((item: any) => item.part_type === 'FOLDER') || [];

      log(`\n找到 ${folders.length} 个课程文件夹:\n`, 'green');
      folders.forEach((folder: any, index: number) => {
        log(`${index + 1}. ${folder.name}`, 'reset');
        log(`   Path Part ID: ${folder.path_part_id}`, 'reset');
        log(`   Metadata ID: ${folder.id}`, 'reset');
        log('');
      });

      log('请选择一个课程文件夹的 Path Part ID 并重新运行:', 'cyan');
      log('export TEST_COURSE_FOLDER_ID=xxx', 'cyan');
    } catch (error: any) {
      log(`获取文件夹列表失败: ${error.message}`, 'red');
    }
    return;
  }

  await diagnoseCourse(courseTitle, courseFolderId, courseTitle);

  logSection('诊断完成');
  log('请根据上述结果检查:', 'cyan');
  log('1. 文件夹是否能正常获取内容', 'reset');
  log('2. 文档是否能正常获取 chunks', 'reset');
  log('3. folderName 参数是否有帮助', 'reset');
}

main().catch(error => {
  console.error('诊断脚本执行失败:', error);
  process.exit(1);
});
