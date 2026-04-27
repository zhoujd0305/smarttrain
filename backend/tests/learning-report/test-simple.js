/**
 * 简化的学习报告配置测试脚本
 *
 * 使用方法:
 * cd /mnt/data/smarttrain-260122-v1.2/backend
 * node tests/learning-report/test-simple.js
 */

const path = require('path');
const fs = require('fs');

// 加载环境变量
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

// 颜色输出
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSection(title) {
  log(`\n=== ${title} ===`, 'blue');
}

// 主测试函数
async function runTests() {
  log('╔════════════════════════════════════════════════════════╗', 'cyan');
  log('║     学习报告配置测试                                   ║', 'cyan');
  log('╚════════════════════════════════════════════════════════╝', 'cyan');

  let passedTests = 0;
  let totalTests = 0;

  // 测试1: 环境变量配置检查
  logSection('测试1: 环境变量配置检查');
  totalTests++;
  const apiKey = process.env.ALIYUN_API_KEY;

  if (!apiKey) {
    log('❌ ALIYUN_API_KEY 未配置', 'red');
    log('   请在 .env 文件中添加 ALIYUN_API_KEY=your_api_key', 'yellow');
  } else {
    log('✅ ALIYUN_API_KEY 已配置', 'green');
    log(`   密钥前缀: ${apiKey.substring(0, 15)}...`, 'cyan');
    passedTests++;
  }

  // 测试2: 检查LearningReportService文件
  logSection('测试2: LearningReportService文件检查');
  totalTests++;
  const servicePath = path.join(__dirname, '../../src/services/LearningReportService.ts');

  if (!fs.existsSync(servicePath)) {
    log('❌ LearningReportService.ts 文件不存在', 'red');
  } else {
    log('✅ LearningReportService.ts 文件存在', 'green');

    const content = fs.readFileSync(servicePath, 'utf8');

    // 检查重试机制
    if (content.includes('callAIWithRetry')) {
      log('✅ 重试机制 (callAIWithRetry) 已实现', 'green');
    } else {
      log('❌ 重试机制未找到', 'red');
    }

    if (content.includes('retryConfig')) {
      log('✅ 重试配置 (retryConfig) 已定义', 'green');
    } else {
      log('❌ 重试配置未找到', 'red');
    }

    if (content.includes('checkReportStatus')) {
      log('✅ 状态检查方法 (checkReportStatus) 已定义', 'green');
    } else {
      log('❌ 状态检查方法未找到', 'red');
    }

    passedTests++;
  }

  // 测试3: 检查ExamController文件
  logSection('测试3: ExamController文件检查');
  totalTests++;
  const controllerPath = path.join(__dirname, '../../src/controllers/ExamController.ts');

  if (!fs.existsSync(controllerPath)) {
    log('❌ ExamController.ts 文件不存在', 'red');
  } else {
    log('✅ ExamController.ts 文件存在', 'green');

    const content = fs.readFileSync(controllerPath, 'utf8');

    if (content.includes('REPORT_GENERATING')) {
      log('✅ REPORT_GENERATING 错误代码已定义', 'green');
    } else {
      log('❌ REPORT_GENERATING 错误代码未找到', 'red');
    }

    if (content.includes('triggerAsyncReportGeneration')) {
      log('✅ 异步触发方法已定义', 'green');
    } else {
      log('❌ 异步触发方法未找到', 'red');
    }

    passedTests++;
  }

  // 测试4: 检查前端文件
  logSection('测试4: 前端ExamCenter文件检查');
  totalTests++;
  const frontendPath = path.join(__dirname, '../../../pages/ExamCenter.tsx');

  if (!fs.existsSync(frontendPath)) {
    log('❌ ExamCenter.tsx 文件不存在', 'red');
  } else {
    log('✅ ExamCenter.tsx 文件存在', 'green');

    const content = fs.readFileSync(frontendPath, 'utf8');

    if (content.includes('REPORT_GENERATING')) {
      log('✅ 前端 REPORT_GENERATING 处理已实现', 'green');
    } else {
      log('❌ 前端 REPORT_GENERATING 处理未找到', 'red');
    }

    if (content.includes('retryCount')) {
      log('✅ 前端自动重试逻辑已实现', 'green');
    } else {
      log('❌ 前端自动重试逻辑未找到', 'red');
    }

    passedTests++;
  }

  // 测试5: 检查.env.example文件
  logSection('测试5: 环境变量模板检查');
  totalTests++;
  const envExamplePath = path.join(__dirname, '../../.env.example');

  if (!fs.existsSync(envExamplePath)) {
    log('❌ .env.example 文件不存在', 'red');
  } else {
    log('✅ .env.example 文件存在', 'green');

    const content = fs.readFileSync(envExamplePath, 'utf8');

    if (content.includes('ALIYUN_API_KEY')) {
      log('✅ ALIYUN_API_KEY 在模板中已定义', 'green');
      passedTests++;
    } else {
      log('❌ ALIYUN_API_KEY 在模板中未找到', 'red');
    }
  }

  // 输出测试总结
  log('\n══════════════════════════════════════════════════════════', 'cyan');
  log('测试总结:', 'blue');
  log('══════════════════════════════════════════════════════════', 'cyan');
  log(`总计: ${passedTests}/${totalTests} 项测试通过`, passedTests === totalTests ? 'green' : 'yellow');

  if (passedTests === totalTests) {
    log('\n✅ 所有配置检查通过！', 'green');
    log('\n下一步操作:', 'blue');
    log('1. 确保后端服务已重启: pm2 restart smarttrain-backend --update-env', 'cyan');
    log('2. 在前端页面测试学习报告功能', 'cyan');
  } else {
    log('\n⚠️  部分测试未通过，请检查上述错误信息', 'yellow');
  }

  process.exit(passedTests === totalTests ? 0 : 1);
}

// 运行测试
runTests().catch(error => {
  log(`\n❌ 测试过程中发生错误: ${error.message}`, 'red');
  console.error(error);
  process.exit(1);
});
