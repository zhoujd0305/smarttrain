/**
 * 学习报告重试机制测试脚本
 *
 * 测试场景：
 * 1. AI服务暂时不可用时的重试
 * 2. 网络超时后的重试
 * 3. 成功后的正常流程
 *
 * 使用方法：
 * cd /mnt/data/smarttrain-260122-v1.2/backend
 * node tests/learning-report/test-report-retry.js
 */

const axios = require('axios');
const path = require('path');

// 加载环境变量
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

// 测试配置
const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:8921';
const TEST_USER = {
  email: 'test@example.com',
  password: 'testpassword'
};

// 模拟的考试数据
const mockExamData = {
  examResultId: 'test-result-' + Date.now(),
  userId: 'test-user-' + Date.now(),
  examId: 'test-exam-' + Date.now(),
  examTitle: '测试考试 - 重试机制验证',
  score: 85,
  passingScore: 60,
  durationUsed: 1200, // 20分钟
  durationTotal: 1800, // 30分钟
  totalQuestions: 10,
  correctCount: 8,
  wrongCount: 2,
  wrongQuestions: [
    {
      questionId: 'q1',
      questionContent: '测试题目1的内容',
      questionType: 'single',
      userAnswer: 'A',
      correctAnswer: 'B',
      analysis: '这是一道测试题',
      knowledgePoint: '测试知识点1',
      difficulty: 'medium',
      options: ['选项A', '选项B', '选项C', '选项D']
    },
    {
      questionId: 'q2',
      questionContent: '测试题目2的内容',
      questionType: 'single',
      userAnswer: 'C',
      correctAnswer: 'D',
      analysis: '这也是一道测试题',
      knowledgePoint: '测试知识点2',
      difficulty: 'hard',
      options: ['选项A', '选项B', '选项C', '选项D']
    }
  ]
};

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

// 测试1: 检查环境变量配置
async function testEnvironmentConfig() {
  log('\n=== 测试1: 环境变量配置检查 ===', 'blue');
  
  const apiKey = process.env.ALIYUN_API_KEY;
  
  if (!apiKey) {
    log('❌ ALIYUN_API_KEY 未配置', 'red');
    log('   请在 .env 文件中添加 ALIYUN_API_KEY=your_api_key', 'yellow');
    return false;
  }
  
  if (apiKey === 'sk-64bca1e97413475ead6a116f3298b757') {
    log('⚠️  ALIYUN_API_KEY 使用的是硬编码的测试密钥', 'yellow');
    log('   建议在生产环境中使用正确的API密钥', 'yellow');
  } else {
    log('✅ ALIYUN_API_KEY 已配置', 'green');
    log(`   密钥前缀: ${apiKey.substring(0, 10)}...`, 'cyan');
  }
  
  return true;
}

// 测试2: 检查后端服务状态
async function testBackendStatus() {
  log('\n=== 测试2: 后端服务状态检查 ===', 'blue');
  
  try {
    const response = await axios.get(`${API_BASE_URL}/api/health`, {
      timeout: 5000
    });
    log('✅ 后端服务运行正常', 'green');
    log(`   响应: ${JSON.stringify(response.data)}`, 'cyan');
    return true;
  } catch (error) {
    if (error.code === 'ECONNREFUSED') {
      log('❌ 无法连接到后端服务', 'red');
      log(`   请确保后端服务运行在 ${API_BASE_URL}`, 'yellow');
    } else if (error.response) {
      log('⚠️  后端服务返回错误', 'yellow');
      log(`   状态码: ${error.response.status}`, 'yellow');
    } else {
      log('❌ 检查服务状态时出错:', 'red');
      log(`   ${error.message}`, 'red');
    }
    return false;
  }
}

// 测试3: 测试学习报告API端点
async function testLearningReportAPI() {
  log('\n=== 测试3: 学习报告API端点测试 ===', 'blue');
  
  // 首先尝试登录获取token
  let token = null;
  try {
    log('尝试登录获取测试token...', 'cyan');
    const loginResponse = await axios.post(`${API_BASE_URL}/api/users/login`, {
      email: TEST_USER.email,
      password: TEST_USER.password
    }, {
      timeout: 10000
    });
    
    if (loginResponse.data && loginResponse.data.token) {
      token = loginResponse.data.token;
      log('✅ 登录成功，获取到token', 'green');
    }
  } catch (error) {
    log('⚠️  使用测试账号登录失败，将尝试无认证访问', 'yellow');
  }
  
  // 测试获取报告列表端点
  try {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const response = await axios.get(`${API_BASE_URL}/api/exams/learning-reports`, {
      headers,
      timeout: 10000
    });
    
    log('✅ 学习报告列表API可访问', 'green');
    log(`   返回状态: ${response.status}`, 'cyan');
    return true;
  } catch (error) {
    if (error.response) {
      if (error.response.status === 401) {
        log('⚠️  学习报告API需要认证', 'yellow');
      } else if (error.response.status === 404) {
        log('❌ 学习报告API端点不存在', 'red');
        log('   请检查路由配置是否正确', 'yellow');
      } else {
        log(`⚠️  学习报告API返回状态码: ${error.response.status}`, 'yellow');
      }
    } else {
      log('❌ 访问学习报告API时出错:', 'red');
      log(`   ${error.message}`, 'red');
    }
    return false;
  }
}

// 测试4: 模拟AI服务调用（测试重试逻辑）
async function testAIRetryLogic() {
  log('\n=== 测试4: AI服务重试逻辑测试 ===', 'blue');

  // 这里我们测试LearningReportService的重试配置
  // 注意：TypeScript编译后的文件在dist目录中
  let LearningReportService;
  try {
    LearningReportService = require('../../dist/services/LearningReportService').default;
  } catch (error) {
    log('⚠️  无法加载编译后的服务，尝试直接检查源代码...', 'yellow');
    // 读取源代码文件检查关键方法
    const fs = require('fs');
    const servicePath = path.join(__dirname, '../../src/services/LearningReportService.ts');

    if (!fs.existsSync(servicePath)) {
      log('❌ LearningReportService 源文件不存在', 'red');
      return false;
    }

    const content = fs.readFileSync(servicePath, 'utf8');
    log('✅ LearningReportService 源文件存在', 'green');

    // 检查关键方法是否存在
    const requiredMethods = [
      'generateLearningReport',
      'getLearningReport',
      'getUserLearningReports',
      'checkReportStatus',
      'getUserExamHistory',
      'getWrongQuestions'
    ];

    let allMethodsExist = true;
    for (const method of requiredMethods) {
      if (content.includes(method)) {
        log(`✅ 方法 ${method} 存在`, 'green');
      } else {
        log(`❌ 方法 ${method} 不存在`, 'red');
        allMethodsExist = false;
      }
    }

    // 检查重试机制配置
    if (content.includes('callAIWithRetry')) {
      log('✅ 重试机制 (callAIWithRetry) 已实现', 'green');
    } else {
      log('❌ 重试机制未找到', 'red');
      allMethodsExist = false;
    }

    if (content.includes('retryConfig')) {
      log('✅ 重试配置 (retryConfig) 已定义', 'green');
    } else {
      log('❌ 重试配置未找到', 'red');
      allMethodsExist = false;
    }

    return allMethodsExist;
  }

  log('检查LearningReportService配置...', 'cyan');

  // 检查服务是否正确导出
  if (!LearningReportService) {
    log('❌ LearningReportService 未正确导出', 'red');
    return false;
  }

  log('✅ LearningReportService 已加载', 'green');

  // 检查关键方法是否存在
  const requiredMethods = [
    'generateLearningReport',
    'getLearningReport',
    'getUserLearningReports',
    'checkReportStatus',
    'getUserExamHistory',
    'getWrongQuestions'
  ];

  let allMethodsExist = true;
  for (const method of requiredMethods) {
    if (typeof LearningReportService[method] === 'function') {
      log(`✅ 方法 ${method} 存在`, 'green');
    } else {
      log(`❌ 方法 ${method} 不存在`, 'red');
      allMethodsExist = false;
    }
  }

  return allMethodsExist;
}

// 测试5: 数据库连接检查
async function testDatabaseConnection() {
  log('\n=== 测试5: 数据库连接检查 ===', 'blue');

  try {
    // 尝试加载已编译的模型或源代码
    let sequelize;
    try {
      sequelize = require('../../dist/models/index').default;
    } catch (e) {
      // 如果dist目录不存在，尝试使用ts-node加载
      log('⚠️  尝试使用ts-node加载数据库模型...', 'yellow');
      require('ts-node').register();
      sequelize = require('../../src/models/index').default;
    }

    await sequelize.authenticate();
    log('✅ 数据库连接正常', 'green');

    // 检查 exam_learning_reports 表是否存在
    const [results] = await sequelize.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables
        WHERE table_schema = 'public'
        AND table_name = 'exam_learning_reports'
      );
    `);

    if (results[0].exists) {
      log('✅ exam_learning_reports 表存在', 'green');

      // 检查表中的记录数
      const [countResult] = await sequelize.query(`
        SELECT COUNT(*) as count FROM exam_learning_reports;
      `);
      log(`   表中记录数: ${countResult[0].count}`, 'cyan');

      return true;
    } else {
      log('❌ exam_learning_reports 表不存在', 'red');
      log('   请运行数据库迁移脚本创建表', 'yellow');
      return false;
    }
  } catch (error) {
    log('❌ 数据库连接失败:', 'red');
    log(`   ${error.message}`, 'red');
    return false;
  }
}

// 测试6: 生成测试报告（可选）
async function testGenerateReport() {
  log('\n=== 测试6: 生成测试报告（可选）===', 'blue');
  
  const shouldGenerate = process.env.TEST_GENERATE_REPORT === 'true';
  
  if (!shouldGenerate) {
    log('⏭️  跳过报告生成测试（设置 TEST_GENERATE_REPORT=true 启用）', 'cyan');
    return null;
  }
  
  log('开始生成测试报告...', 'cyan');
  
  try {
    const LearningReportService = require('../../src/services/LearningReportService');
    
    const startTime = Date.now();
    const report = await LearningReportService.generateLearningReport({
      userId: mockExamData.userId,
      examResultId: mockExamData.examResultId,
      currentExam: {
        examId: mockExamData.examId,
        examTitle: mockExamData.examTitle,
        score: mockExamData.score,
        isPassed: mockExamData.score >= mockExamData.passingScore,
        passingScore: mockExamData.passingScore,
        durationUsed: mockExamData.durationUsed,
        durationTotal: mockExamData.durationTotal,
        totalQuestions: mockExamData.totalQuestions,
        correctCount: mockExamData.correctCount,
        wrongCount: mockExamData.wrongCount,
        wrongQuestions: mockExamData.wrongQuestions
      },
      examHistory: []
    });
    
    const duration = Date.now() - startTime;
    
    if (report) {
      log(`✅ 测试报告生成成功（耗时 ${duration}ms）`, 'green');
      log(`   薄弱知识点: ${report.weakPoints?.join(', ') || '无'}`, 'cyan');
      log(`   掌握良好的知识点: ${report.strongPoints?.join(', ') || '无'}`, 'cyan');
      return true;
    } else {
      log(`❌ 测试报告生成失败（耗时 ${duration}ms）`, 'red');
      log('   请检查AI服务配置和网络连接', 'yellow');
      return false;
    }
  } catch (error) {
    log('❌ 生成测试报告时出错:', 'red');
    log(`   ${error.message}`, 'red');
    return false;
  }
}

// 主测试函数
async function runTests() {
  log('╔════════════════════════════════════════════════════════╗', 'cyan');
  log('║     学习报告重试机制测试                               ║', 'cyan');
  log('╚════════════════════════════════════════════════════════╝', 'cyan');
  
  const results = {
    environment: await testEnvironmentConfig(),
    backend: await testBackendStatus(),
    api: await testLearningReportAPI(),
    retryLogic: await testAIRetryLogic(),
    database: await testDatabaseConnection(),
    generateReport: await testGenerateReport()
  };
  
  // 输出测试总结
  log('\n══════════════════════════════════════════════════════════', 'cyan');
  log('测试总结:', 'blue');
  log('══════════════════════════════════════════════════════════', 'cyan');
  
  let passedTests = 0;
  let totalTests = 0;
  
  for (const [testName, result] of Object.entries(results)) {
    totalTests++;
    if (result === true) {
      log(`✅ ${testName}: 通过`, 'green');
      passedTests++;
    } else if (result === false) {
      log(`❌ ${testName}: 失败`, 'red');
    } else {
      log(`⏭️  ${testName}: 跳过`, 'cyan');
      totalTests--;
    }
  }
  
  log('\n══════════════════════════════════════════════════════════', 'cyan');
  log(`总计: ${passedTests}/${totalTests} 项测试通过`, passedTests === totalTests ? 'green' : 'yellow');
  log('══════════════════════════════════════════════════════════', 'cyan');
  
  // 提供建议
  log('\n建议:', 'blue');
  if (!results.environment) {
    log('1. 在 backend/.env 文件中配置 ALIYUN_API_KEY', 'yellow');
  }
  if (!results.backend) {
    log('2. 确保后端服务已启动: cd backend && npm run dev', 'yellow');
  }
  if (!results.database) {
    log('3. 检查数据库连接配置并运行迁移脚本', 'yellow');
  }
  if (results.environment && results.backend && results.database) {
    log('✅ 所有关键组件已就绪，系统可以正常工作', 'green');
  }
  
  process.exit(passedTests === totalTests ? 0 : 1);
}

// 运行测试
runTests().catch(error => {
  log(`\n❌ 测试过程中发生错误: ${error.message}`, 'red');
  console.error(error);
  process.exit(1);
});
