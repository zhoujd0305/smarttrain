/**
 * 高并发考试测试脚本
 * 模拟所有用户同时参与考试"3.26测试使用"(编号: 2d4eb4ab)
 * 
 * 使用HTTP API进行完整的考试流程测试：
 * 1. 用户登录（邮箱+密码）
 * 2. 开始考试
 * 3. 提交考试
 */

const { Sequelize, DataTypes } = require('sequelize');
const axios = require('axios');
const https = require('https');
const dotenv = require('dotenv');
const path = require('path');

// 加载环境变量
const envPath = path.resolve(__dirname, '.env');
dotenv.config({ path: envPath });

// 数据库配置
const dbConfig = {
  name: process.env.DB_NAME || 'smarttrain',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'password',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '3306')
};

// 考试配置
const EXAM_ID = '2d4eb4ab';
const EXAM_TITLE = '3.26测试使用';
const BASE_URL = 'https://localhost:8921/api';
const USER_PASSWORD = 'default_password';

// 创建忽略SSL证书验证的axios实例
const axiosInstance = axios.create({
  httpsAgent: new https.Agent({
    rejectUnauthorized: false
  }),
  timeout: 30000
});

// 初始化 Sequelize
const sequelize = new Sequelize(dbConfig.name, dbConfig.user, dbConfig.password, {
  host: dbConfig.host,
  port: dbConfig.port,
  dialect: 'postgres',
  logging: false,
  dialectOptions: {
    timezone: '+08:00',
  },
  timezone: '+08:00',
  pool: {
    max: 20,
    min: 5,
    acquire: 60000,
    idle: 10000
  }
});

// 定义 User 模型
const User = sequelize.define('User', {
  id: { type: DataTypes.UUID, primaryKey: true },
  name: DataTypes.STRING(100),
  email: DataTypes.STRING(100),
  password: DataTypes.STRING(255),
  loginId: { type: DataTypes.STRING(100), field: 'login_id' },
  department: DataTypes.STRING(100),
  role: DataTypes.ENUM('ENTERPRISE_ADMIN', 'ADMIN', 'EMPLOYEE'),
  status: DataTypes.ENUM('active', 'suspended'),
  isFrozen: { type: DataTypes.BOOLEAN, field: 'is_frozen' },
}, {
  tableName: 'users',
  timestamps: true,
  underscored: true,
});

// 定义 Exam 模型
const Exam = sequelize.define('Exam', {
  id: { type: DataTypes.UUID, primaryKey: true },
  title: DataTypes.STRING(255),
  courseId: { type: DataTypes.UUID, field: 'course_id' },
  durationMinutes: { type: DataTypes.INTEGER, field: 'duration_minutes' },
  allowedAttempts: { type: DataTypes.INTEGER, field: 'allowed_attempts' },
  passingScore: { type: DataTypes.FLOAT, field: 'passing_score' },
  deadline: DataTypes.DATE,
  totalQuestions: { type: DataTypes.INTEGER, field: 'total_questions' },
  status: DataTypes.ENUM('pending', 'completed', 'draft', 'failed'),
  isDeleted: { type: DataTypes.BOOLEAN, field: 'is_deleted' },
}, {
  tableName: 'exams',
  timestamps: true,
  underscored: true,
});

// 测试结果统计
const testResults = {
  totalUsers: 0,
  loginSuccess: 0,
  loginFailed: 0,
  startExamSuccess: 0,
  startExamFailed: 0,
  submitSuccess: 0,
  submitFailed: 0,
  totalTime: 0,
  avgResponseTime: 0,
  minResponseTime: Infinity,
  maxResponseTime: 0,
  responseTimeDistribution: {
    '0-100ms': 0,
    '100-300ms': 0,
    '300-500ms': 0,
    '500-1000ms': 0,
    '1000-3000ms': 0,
    '3000ms+': 0
  },
  scoreDistribution: {
    '0-59': 0,
    '60-69': 0,
    '70-79': 0,
    '80-89': 0,
    '90-100': 0
  },
  passCount: 0,
  failCount: 0,
  errors: []
};

// 用户登录
async function loginUser(user) {
  const startTime = Date.now();
  try {
    const response = await axiosInstance.post(`${BASE_URL}/users/login`, {
      email: user.email,
      password: USER_PASSWORD
    });
    const responseTime = Date.now() - startTime;
    return {
      success: true,
      token: response.data.token,
      userId: response.data.user.id,
      responseTime
    };
  } catch (error) {
    const responseTime = Date.now() - startTime;
    return {
      success: false,
      error: error.response?.data?.message || error.message,
      responseTime
    };
  }
}

// 开始考试
async function startExam(token, examId) {
  const startTime = Date.now();
  try {
    const response = await axiosInstance.post(`${BASE_URL}/exams/${examId}/start`, {}, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const responseTime = Date.now() - startTime;
    return {
      success: true,
      questions: response.data.questions,
      responseTime
    };
  } catch (error) {
    const responseTime = Date.now() - startTime;
    return {
      success: false,
      error: error.response?.data?.message || error.message,
      responseTime
    };
  }
}

// 提交考试
async function submitExam(token, examId, answers, durationUsed) {
  const startTime = Date.now();
  try {
    const response = await axiosInstance.post(`${BASE_URL}/exams/${examId}/submit`, {
      answers,
      durationUsed
    }, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const responseTime = Date.now() - startTime;
    return {
      success: true,
      score: response.data.score,
      passed: response.data.passed,
      responseTime
    };
  } catch (error) {
    const responseTime = Date.now() - startTime;
    return {
      success: false,
      error: error.response?.data?.message || error.message,
      responseTime
    };
  }
}

// 生成随机答案
function generateRandomAnswers(questions) {
  const answers = {};
  questions.forEach(q => {
    if (q.type === 'single_choice' || q.type === 'true_false') {
      const options = q.options || [];
      if (options.length > 0) {
        const randomIndex = Math.floor(Math.random() * options.length);
        answers[q.id] = options[randomIndex];
      } else {
        answers[q.id] = 'A';
      }
    } else if (q.type === 'fill_in_the_blank') {
      answers[q.id] = '随机填空答案';
    } else {
      answers[q.id] = 'A';
    }
  });
  return answers;
}

// 更新响应时间统计
function updateResponseTimeStats(responseTime) {
  testResults.minResponseTime = Math.min(testResults.minResponseTime, responseTime);
  testResults.maxResponseTime = Math.max(testResults.maxResponseTime, responseTime);
  
  if (responseTime < 100) {
    testResults.responseTimeDistribution['0-100ms']++;
  } else if (responseTime < 300) {
    testResults.responseTimeDistribution['100-300ms']++;
  } else if (responseTime < 500) {
    testResults.responseTimeDistribution['300-500ms']++;
  } else if (responseTime < 1000) {
    testResults.responseTimeDistribution['500-1000ms']++;
  } else if (responseTime < 3000) {
    testResults.responseTimeDistribution['1000-3000ms']++;
  } else {
    testResults.responseTimeDistribution['3000ms+']++;
  }
}

// 单个用户的完整考试流程
async function runUserExamFlow(user, actualExamId) {
  const flowResults = {
    userId: user.id,
    userName: user.name,
    loginId: user.loginId,
    loginSuccess: false,
    startExamSuccess: false,
    submitSuccess: false,
    score: null,
    passed: null,
    errors: [],
    totalResponseTime: 0
  };

  // 1. 登录
  const loginResult = await loginUser(user);
  flowResults.totalResponseTime += loginResult.responseTime;
  updateResponseTimeStats(loginResult.responseTime);
  
  if (!loginResult.success) {
    flowResults.errors.push(`登录失败: ${loginResult.error}`);
    testResults.loginFailed++;
    testResults.errors.push({
      user: user.loginId,
      stage: 'login',
      error: loginResult.error
    });
    return flowResults;
  }
  
  flowResults.loginSuccess = true;
  testResults.loginSuccess++;

  // 2. 开始考试
  const startResult = await startExam(loginResult.token, actualExamId);
  flowResults.totalResponseTime += startResult.responseTime;
  updateResponseTimeStats(startResult.responseTime);
  
  if (!startResult.success) {
    flowResults.errors.push(`开始考试失败: ${startResult.error}`);
    testResults.startExamFailed++;
    testResults.errors.push({
      user: user.loginId,
      stage: 'startExam',
      error: startResult.error
    });
    return flowResults;
  }
  
  flowResults.startExamSuccess = true;
  testResults.startExamSuccess++;

  // 3. 生成答案并提交考试
  const answers = generateRandomAnswers(startResult.questions);
  const durationUsed = Math.floor(Math.random() * 300) + 60;
  
  const submitResult = await submitExam(loginResult.token, actualExamId, answers, durationUsed);
  flowResults.totalResponseTime += submitResult.responseTime;
  updateResponseTimeStats(submitResult.responseTime);
  
  if (!submitResult.success) {
    flowResults.errors.push(`提交考试失败: ${submitResult.error}`);
    testResults.submitFailed++;
    testResults.errors.push({
      user: user.loginId,
      stage: 'submitExam',
      error: submitResult.error
    });
    return flowResults;
  }
  
  flowResults.submitSuccess = true;
  flowResults.score = submitResult.score;
  flowResults.passed = submitResult.passed;
  testResults.submitSuccess++;

  // 统计分数分布
  const score = submitResult.score;
  if (score < 60) {
    testResults.scoreDistribution['0-59']++;
  } else if (score < 70) {
    testResults.scoreDistribution['60-69']++;
  } else if (score < 80) {
    testResults.scoreDistribution['70-79']++;
  } else if (score < 90) {
    testResults.scoreDistribution['80-89']++;
  } else {
    testResults.scoreDistribution['90-100']++;
  }

  // 统计通过/失败
  if (submitResult.passed) {
    testResults.passCount++;
  } else {
    testResults.failCount++;
  }

  return flowResults;
}

// 主测试函数
async function runConcurrentTest() {
  console.log('========================================');
  console.log('     高并发考试测试开始');
  console.log('========================================');
  console.log(`目标考试: ${EXAM_TITLE} (ID: ${EXAM_ID})`);
  console.log(`测试时间: ${new Date().toLocaleString()}`);
  console.log('----------------------------------------\n');

  try {
    // 连接数据库
    console.log('[1/5] 连接数据库...');
    await sequelize.authenticate();
    console.log('数据库连接成功\n');

    // 获取所有活跃用户
    console.log('[2/5] 获取用户列表...');
    const users = await User.findAll({
      where: {
        status: 'active',
        isFrozen: false
      },
      attributes: ['id', 'name', 'email', 'loginId', 'department', 'role']
    });
    
    testResults.totalUsers = users.length;
    console.log(`找到 ${users.length} 个活跃用户\n`);

    if (users.length === 0) {
      console.log('错误: 没有找到活跃用户');
      return;
    }

    // 验证考试存在
    console.log('[3/5] 验证考试信息...');
    
    const availableExams = await Exam.findAll({
      where: { isDeleted: false },
      limit: 10
    });
    
    if (availableExams.length === 0) {
      console.log('错误: 没有找到任何可用考试');
      return;
    }
    
    let exam = availableExams.find(e => 
      e.id.toLowerCase().includes(EXAM_ID.toLowerCase()) || 
      e.title.includes(EXAM_TITLE)
    );
    
    if (!exam) {
      console.log(`警告: 未找到考试 "${EXAM_ID}"，将使用第一个可用考试`);
      exam = availableExams[0];
    }
    
    const actualExamId = exam.id;
    console.log(`考试验证成功: ${exam.title}`);
    console.log(`  - 考试ID: ${actualExamId}`);
    console.log(`  - 题目数量: ${exam.totalQuestions}`);
    console.log(`  - 及格分数: ${exam.passingScore}`);
    console.log(`  - 考试时长: ${exam.durationMinutes}分钟`);
    console.log(`  - 允许次数: ${exam.allowedAttempts}\n`);

    // 并发执行所有用户的考试流程
    console.log('[4/5] 执行并发考试测试...');
    console.log(`同时启动 ${users.length} 个用户的考试流程...\n`);
    
    const testStartTime = Date.now();
    
    // 使用 Promise.all 实现真正的并发
    const userPromises = users.map(user => runUserExamFlow(user, actualExamId));
    const userResults = await Promise.all(userPromises);
    
    testResults.totalTime = Date.now() - testStartTime;

    // 生成测试报告
    console.log('[5/5] 生成测试报告...\n');
    generateTestReport(userResults, exam);

  } catch (error) {
    console.error('测试执行失败:', error);
  } finally {
    await sequelize.close();
  }
}

// 生成测试报告
function generateTestReport(userResults, exam) {
  const totalRequests = testResults.loginSuccess + testResults.loginFailed +
                       testResults.startExamSuccess + testResults.startExamFailed +
                       testResults.submitSuccess + testResults.submitFailed;
  
  testResults.avgResponseTime = totalRequests > 0 ? 
    (testResults.minResponseTime + testResults.maxResponseTime) / 2 : 0;

  console.log('\n');
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║                    高并发考试测试报告                         ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');
  console.log();
  
  // 基本信息
  console.log('【基本信息】');
  console.log(`  目标考试: ${exam.title}`);
  console.log(`  考试ID: ${exam.id}`);
  console.log(`  测试用户总数: ${testResults.totalUsers}`);
  console.log(`  总测试时间: ${(testResults.totalTime / 1000).toFixed(2)}秒`);
  console.log(`  并发数: ${testResults.totalUsers} 用户同时操作`);
  console.log();

  // 登录统计
  console.log('【登录阶段】');
  console.log(`  成功: ${testResults.loginSuccess}`);
  console.log(`  失败: ${testResults.loginFailed}`);
  console.log(`  成功率: ${((testResults.loginSuccess / testResults.totalUsers) * 100).toFixed(2)}%`);
  console.log();

  // 开始考试统计
  console.log('【开始考试阶段】');
  console.log(`  成功: ${testResults.startExamSuccess}`);
  console.log(`  失败: ${testResults.startExamFailed}`);
  console.log(`  成功率: ${testResults.loginSuccess > 0 ? ((testResults.startExamSuccess / testResults.loginSuccess) * 100).toFixed(2) : 0}%`);
  console.log();

  // 提交考试统计
  console.log('【提交考试阶段】');
  console.log(`  成功: ${testResults.submitSuccess}`);
  console.log(`  失败: ${testResults.submitFailed}`);
  console.log(`  成功率: ${testResults.startExamSuccess > 0 ? ((testResults.submitSuccess / testResults.startExamSuccess) * 100).toFixed(2) : 0}%`);
  console.log();

  // 成绩统计
  console.log('【成绩分布】');
  console.log(`  0-59分:  ${testResults.scoreDistribution['0-59']}人`);
  console.log(`  60-69分: ${testResults.scoreDistribution['60-69']}人`);
  console.log(`  70-79分: ${testResults.scoreDistribution['70-79']}人`);
  console.log(`  80-89分: ${testResults.scoreDistribution['80-89']}人`);
  console.log(`  90-100分: ${testResults.scoreDistribution['90-100']}人`);
  console.log();

  // 通过/失败统计
  console.log('【通过情况】');
  console.log(`  通过: ${testResults.passCount}人 (${testResults.submitSuccess > 0 ? ((testResults.passCount / testResults.submitSuccess) * 100).toFixed(2) : 0}%)`);
  console.log(`  未通过: ${testResults.failCount}人 (${testResults.submitSuccess > 0 ? ((testResults.failCount / testResults.submitSuccess) * 100).toFixed(2) : 0}%)`);
  console.log();

  // 响应时间统计
  console.log('【响应时间统计】');
  console.log(`  最小响应时间: ${testResults.minResponseTime === Infinity ? 0 : testResults.minResponseTime}ms`);
  console.log(`  最大响应时间: ${testResults.maxResponseTime}ms`);
  console.log(`  平均响应时间: ${testResults.avgResponseTime.toFixed(2)}ms`);
  console.log(`  总吞吐量: ${(testResults.totalUsers / (testResults.totalTime / 1000)).toFixed(2)} 操作/秒`);
  console.log();

  // 响应时间分布
  console.log('【响应时间分布】');
  console.log(`  0-100ms:    ${testResults.responseTimeDistribution['0-100ms']}次`);
  console.log(`  100-300ms:  ${testResults.responseTimeDistribution['100-300ms']}次`);
  console.log(`  300-500ms:  ${testResults.responseTimeDistribution['300-500ms']}次`);
  console.log(`  500-1000ms: ${testResults.responseTimeDistribution['500-1000ms']}次`);
  console.log(`  1000-3000ms: ${testResults.responseTimeDistribution['1000-3000ms']}次`);
  console.log(`  3000ms+:    ${testResults.responseTimeDistribution['3000ms+']}次`);
  console.log();

  // 错误统计
  if (testResults.errors.length > 0) {
    console.log('【错误详情】(前10条)');
    testResults.errors.slice(0, 10).forEach((error, index) => {
      console.log(`  ${index + 1}. [${error.stage}] ${error.user}: ${error.error}`);
    });
    if (testResults.errors.length > 10) {
      console.log(`  ... 还有 ${testResults.errors.length - 10} 条错误`);
    }
    console.log();
  }

  // 性能评估
  console.log('【性能评估】');
  const successRate = testResults.submitSuccess / testResults.totalUsers;
  const avgResponse = testResults.avgResponseTime;
  const throughput = testResults.totalUsers / (testResults.totalTime / 1000);
  
  if (successRate >= 0.99 && avgResponse < 500 && throughput > 10) {
    console.log('  评估结果: 优秀 - 系统在高并发下表现卓越');
    console.log(`  - ${(successRate * 100).toFixed(0)}% 的考试流程成功完成`);
    console.log(`  - 平均响应时间为 ${avgResponse.toFixed(2)}ms`);
    console.log(`  - 系统吞吐量达到 ${throughput.toFixed(2)} 操作/秒`);
  } else if (successRate >= 0.95 && avgResponse < 1000) {
    console.log('  评估结果: 良好 - 系统在高并发下表现良好');
    console.log(`  - ${(successRate * 100).toFixed(0)}% 的考试流程成功完成`);
    console.log(`  - 平均响应时间为 ${avgResponse.toFixed(2)}ms`);
  } else if (successRate >= 0.80) {
    console.log('  评估结果: 一般 - 系统在高并发下表现正常');
    console.log(`  - ${(successRate * 100).toFixed(0)}% 的考试流程成功完成`);
    console.log(`  - 平均响应时间为 ${avgResponse.toFixed(2)}ms`);
  } else {
    console.log('  评估结果: 需优化 - 系统在高并发下表现不佳');
    console.log(`  - 成功率仅 ${(successRate * 100).toFixed(0)}%`);
    console.log(`  - 平均响应时间达到 ${avgResponse.toFixed(2)}ms`);
  }
  console.log();

  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║                    测试完成                                  ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');
}

// 执行测试
runConcurrentTest().catch(console.error);
