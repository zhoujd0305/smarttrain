/**
 * 检查课程在 KS 中是否存在对应的文件夹
 * 课程名称：定期测试【可忽略】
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

async function checkCourseFolder(courseName: string) {
  logSection(`检查课程文件夹: ${courseName}`);

  // 步骤 1: 获取培训课程根文件夹的内容
  log('🔍 步骤 1: 获取培训课程根文件夹的内容', 'yellow');
  try {
    const trainingCourseId = knowledgeStackService.getTrainingCoursePathPartId();
    log(`   培训课程根文件夹 ID: ${trainingCourseId}`, 'blue');

    const contents = await knowledgeStackService.listFolderContents(trainingCourseId);
    const folders = contents?.items?.filter((item: any) => item.part_type === 'FOLDER') || [];

    log(`   找到 ${folders.length} 个课程文件夹`, 'green');

    // 步骤 2: 查找同名文件夹
    log('\n🔍 步骤 2: 查找同名文件夹', 'yellow');
    const matchedFolder = folders.find((folder: any) => folder.name === courseName);

    if (matchedFolder) {
      log(`✅ 找到匹配的文件夹！`, 'green');
      log(`   文件夹名称: ${matchedFolder.name}`, 'green');
      log(`   Path Part ID: ${matchedFolder.path_part_id}`, 'green');
      log(`   Metadata ID: ${matchedFolder.id}`, 'green');
      return matchedFolder;
    } else {
      log(`❌ 未找到名为 "${courseName}" 的文件夹`, 'red');

      // 显示所有文件夹供参考
      log(`\n📋 所有可用的课程文件夹:`, 'blue');
      folders.forEach((folder: any, index: number) => {
        log(`   ${index + 1}. ${folder.name}`, 'reset');
        log(`      Path Part ID: ${folder.path_part_id}`, 'reset');
      });

      return null;
    }
  } catch (error: any) {
    log(`❌ 检查失败: ${error.message}`, 'red');
    return null;
  }
}

async function main() {
  log('🚀 课程文件夹 KS 存在性检查工具', 'cyan');
  log(`⏰ 开始时间: ${new Date().toLocaleString()}\n`, 'reset');

  const courseName = process.env.COURSE_NAME || '定期测试【可忽略】';
  log(`检查课程: "${courseName}"\n`, 'blue');

  const result = await checkCourseFolder(courseName);

  logSection('检查完成');
  if (result) {
    log('✅ 课程文件夹存在于 KS 中', 'green');
    log(`   请确保数据库中的 ks_folder_id 设置为: ${result.path_part_id}`, 'green');
  } else {
    log('❌ 课程文件夹不存在于 KS 中', 'red');
    log('   可能的原因:', 'yellow');
    log('   1. 课程文件夹尚未同步到 KS', 'yellow');
    log('   2. 课程文件夹名称不匹配', 'yellow');
    log('   3. 课程创建流程未完成', 'yellow');
  }
}

main().catch(error => {
  console.error('检查脚本执行失败:', error);
  process.exit(1);
});
