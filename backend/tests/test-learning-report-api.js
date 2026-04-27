/**
 * 学习报告 API 测试脚本
 * 用于验证学习报告接口是否正常工作
 */

const axios = require('axios');

// 配置
const API_BASE_URL = 'http://localhost:3001/api'; // 根据实际情况修改
const TEST_USER_EMAIL = 'test@example.com'; // 测试用户邮箱
const TEST_USER_PASSWORD = 'password123'; // 测试用户密码

// 测试数据（从 SQL 脚本输出中获取）
const TEST_DATA = {
  userId: 'c8898fbd-4146-4fef-a1c5-838a8cb7c833',
  courseId: 'bd34e40d-2187-4b20-95e9-34859ac5538f',
  examId: '1d7d2c3e-adfa-4909-a9c6-43bb331e3169',
  examResultId: 'b51bbf98-e3e9-4412-978f-93052fd64130',
  learningReportId: '78fbd54f-081c-4527-9771-256aac2ab80f'
};

let authToken = null;

// 登录获取 token
async function login() {
  try {
    console.log('正在登录...');
    const response = await axios.post(`${API_BASE_URL}/users/login`, {
      email: TEST_USER_EMAIL,
      password: TEST_USER_PASSWORD
    });
    authToken = response.data.token;
    console.log('✓ 登录成功，获取到 token');
    return true;
  } catch (error) {
    console.error('✗ 登录失败:', error.response?.data?.message || error.message);
    return false;
  }
}

// 测试 1: 获取考试列表
async function testGetExams() {
  try {
    console.log('\n测试 1: 获取考试列表...');
    const response = await axios.get(`${API_BASE_URL}/exams`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    console.log('✓ 获取考试列表成功');
    console.log(`  - 待考考试: ${response.data.pendingExams?.length || 0} 个`);
    console.log(`  - 历史考试: ${response.data.historyExams?.length || 0} 个`);
    return true;
  } catch (error) {
    console.error('✗ 获取考试列表失败:', error.response?.data?.message || error.message);
    return false;
  }
}

// 测试 2: 获取考试结果
async function testGetExamResult() {
  try {
    console.log('\n测试 2: 获取考试结果...');
    console.log(`  考试ID: ${TEST_DATA.examId}`);
    const response = await axios.get(`${API_BASE_URL}/exams/${TEST_DATA.examId}/result`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    console.log('✓ 获取考试结果成功');
    console.log(`  - 结果ID: ${response.data.id}`);
    console.log(`  - 分数: ${response.data.score}`);
    console.log(`  - 是否通过: ${response.data.isPassed}`);
    console.log(`  - 尝试次数: ${response.data.attemptNumber}`);
    return true;
  } catch (error) {
    console.error('✗ 获取考试结果失败:', error.response?.data?.message || error.message);
    return false;
  }
}

// 测试 3: 获取学习报告
async function testGetLearningReport() {
  try {
    console.log('\n测试 3: 获取学习报告...');
    console.log(`  考试结果ID: ${TEST_DATA.examResultId}`);
    const response = await axios.get(`${API_BASE_URL}/exams/learning-reports/${TEST_DATA.examResultId}`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    console.log('✓ 获取学习报告成功');
    console.log(`  - 报告ID: ${response.data.report?.id}`);
    console.log(`  - 考试结果ID: ${response.data.report?.examResultId}`);
    console.log(`  - 是否已生成: ${response.data.report?.generatedAt ? '是' : '否'}`);
    
    // 验证报告内容
    const report = response.data.report;
    if (report.examAnalysis) {
      console.log('  - 包含考试分析: ✓');
    }
    if (report.weakPoints && report.weakPoints.length > 0) {
      console.log(`  - 薄弱知识点: ${report.weakPoints.length} 个`);
    }
    if (report.strongPoints && report.strongPoints.length > 0) {
      console.log(`  - 掌握良好的知识点: ${report.strongPoints.length} 个`);
    }
    if (report.learningSuggestions) {
      console.log('  - 包含学习建议: ✓');
    }
    if (report.learningPlan) {
      console.log('  - 包含学习计划: ✓');
    }
    
    return true;
  } catch (error) {
    console.error('✗ 获取学习报告失败:', error.response?.data?.message || error.message);
    if (error.response?.data?.debug) {
      console.error('  调试信息:', JSON.stringify(error.response.data.debug, null, 2));
    }
    return false;
  }
}

// 测试 4: 获取用户学习报告列表
async function testGetUserLearningReports() {
  try {
    console.log('\n测试 4: 获取用户学习报告列表...');
    const response = await axios.get(`${API_BASE_URL}/exams/learning-reports`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    console.log('✓ 获取用户学习报告列表成功');
    console.log(`  - 报告总数: ${response.data.pagination?.total || 0}`);
    console.log(`  - 当前页报告数: ${response.data.reports?.length || 0}`);
    
    if (response.data.reports && response.data.reports.length > 0) {
      console.log('  - 报告列表:');
      response.data.reports.forEach((report, index) => {
        console.log(`    ${index + 1}. ${report.examTitle} (${report.isGenerated ? '已生成' : '未生成'})`);
      });
    }
    
    return true;
  } catch (error) {
    console.error('✗ 获取用户学习报告列表失败:', error.response?.data?.message || error.message);
    return false;
  }
}

// 测试 5: 尝试获取不存在的学习报告
async function testGetNonExistentReport() {
  try {
    console.log('\n测试 5: 尝试获取不存在的学习报告...');
    const fakeResultId = '00000000-0000-0000-0000-000000000000';
    const response = await axios.get(`${API_BASE_URL}/exams/learning-reports/${fakeResultId}`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    console.error('✗ 应该返回 404 错误，但请求成功了');
    return false;
  } catch (error) {
    if (error.response?.status === 404) {
      console.log('✓ 正确返回 404 错误');
      console.log(`  - 错误消息: ${error.response.data.message}`);
      if (error.response.data.debug) {
        console.log(`  - 调试信息:`, JSON.stringify(error.response.data.debug, null, 2));
      }
      return true;
    } else {
      console.error('✗ 返回了意外的错误:', error.response?.status, error.response?.data?.message);
      return false;
    }
  }
}

// 运行所有测试
async function runTests() {
  console.log('========================================');
  console.log('学习报告 API 测试');
  console.log('========================================');
  console.log('测试数据:');
  console.log(`  用户ID: ${TEST_DATA.userId}`);
  console.log(`  课程ID: ${TEST_DATA.courseId}`);
  console.log(`  考试ID: ${TEST_DATA.examId}`);
  console.log(`  考试结果ID: ${TEST_DATA.examResultId}`);
  console.log(`  学习报告ID: ${TEST_DATA.learningReportId}`);
  console.log('========================================');

  // 登录
  const loggedIn = await login();
  if (!loggedIn) {
    console.log('\n注意: 登录失败，将跳过需要认证的测试');
    console.log('请确保:');
    console.log('1. 后端服务正在运行');
    console.log('2. 测试用户存在 (邮箱: test@example.com, 密码: password123)');
    console.log('3. API 地址正确 (当前: ' + API_BASE_URL + ')');
    return;
  }

  // 运行测试
  const results = [];
  results.push({ name: '获取考试列表', passed: await testGetExams() });
  results.push({ name: '获取考试结果', passed: await testGetExamResult() });
  results.push({ name: '获取学习报告', passed: await testGetLearningReport() });
  results.push({ name: '获取用户学习报告列表', passed: await testGetUserLearningReports() });
  results.push({ name: '获取不存在的报告', passed: await testGetNonExistentReport() });

  // 输出测试结果摘要
  console.log('\n========================================');
  console.log('测试结果摘要');
  console.log('========================================');
  const passedCount = results.filter(r => r.passed).length;
  const totalCount = results.length;
  results.forEach(result => {
    console.log(`${result.passed ? '✓' : '✗'} ${result.name}`);
  });
  console.log('========================================');
  console.log(`总计: ${passedCount}/${totalCount} 个测试通过`);
  console.log('========================================');
}

// 运行测试
runTests().catch(error => {
  console.error('测试运行失败:', error.message);
  process.exit(1);
});
