#!/usr/bin/env node

/**
 * API集成测试脚本
 * 模拟完整的考试提交流程，测试学习报告API
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const { generateTestData } = require('./test-data');

// API配置
const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3001/api';

// 测试用户配置（需要有效的JWT token）
const TEST_CONFIG = {
  // 请替换为有效的登录凭证
  email: process.env.TEST_USER_EMAIL || 'test@example.com',
  password: process.env.TEST_USER_PASSWORD || 'password123'
};

/**
 * 获取JWT token
 */
async function getAuthToken() {
  try {
    console.log('🔑 正在获取认证token...');
    
    const response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: TEST_CONFIG.email,
        password: TEST_CONFIG.password
      })
    });
    
    if (!response.ok) {
      throw new Error(`登录失败: ${response.status}`);
    }
    
    const data = await response.json();
    console.log('✅ 认证成功');
    return data.token;
  } catch (error) {
    console.error('❌ 认证失败:', error.message);
    console.log('\n提示: 请设置有效的测试用户凭证:');
    console.log('  export TEST_USER_EMAIL=your-email@example.com');
    console.log('  export TEST_USER_PASSWORD=your-password');
    return null;
  }
}

/**
 * 提交考试
 */
async function submitExam(token, examId, answers) {
  try {
    console.log(`\n📝 提交考试: ${examId}`);
    
    const response = await fetch(`${API_BASE_URL}/exams/${examId}/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ answers })
    });
    
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || `提交失败: ${response.status}`);
    }
    
    const data = await response.json();
    console.log(`✅ 考试提交成功`);
    console.log(`   得分: ${data.score}`);
    console.log(`   通过: ${data.passed ? '是' : '否'}`);
    console.log(`   考试结果ID: ${data.examResult?.id}`);
    
    return data;
  } catch (error) {
    console.error('❌ 考试提交失败:', error.message);
    return null;
  }
}

/**
 * 获取学习报告
 */
async function getLearningReport(token, resultId) {
  try {
    console.log(`\n📄 获取学习报告: ${resultId}`);
    
    const response = await fetch(`${API_BASE_URL}/exams/learning-reports/${resultId}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    
    if (response.status === 404) {
      console.log('⏳ 报告尚未生成，请稍后重试');
      return { status: 'pending' };
    }
    
    if (response.status === 403) {
      const error = await response.json();
      console.log(`⚠️  ${error.message}`);
      return { status: 'forbidden', message: error.message };
    }
    
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || `获取失败: ${response.status}`);
    }
    
    const data = await response.json();
    console.log('✅ 学习报告获取成功');
    
    return { status: 'success', data: data.report };
  } catch (error) {
    console.error('❌ 获取学习报告失败:', error.message);
    return { status: 'error', message: error.message };
  }
}

/**
 * 获取用户学习报告列表
 */
async function getUserLearningReports(token, page = 1, limit = 10) {
  try {
    console.log(`\n📚 获取用户学习报告列表 (页码: ${page})`);
    
    const response = await fetch(`${API_BASE_URL}/exams/learning-reports?page=${page}&limit=${limit}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || `获取失败: ${response.status}`);
    }
    
    const data = await response.json();
    console.log('✅ 报告列表获取成功');
    console.log(`   总数: ${data.pagination?.total || 0}`);
    console.log(`   当前页: ${data.pagination?.page || 1}`);
    console.log(`   报告数量: ${data.reports?.length || 0}`);
    
    return { status: 'success', data };
  } catch (error) {
    console.error('❌ 获取报告列表失败:', error.message);
    return { status: 'error', message: error.message };
  }
}

/**
 * 打印报告详情
 */
function printReportDetails(report) {
  console.log('\n' + '='.repeat(80));
  console.log('📊 学习报告详情');
  console.log('='.repeat(80));
  
  console.log(`\n报告ID: ${report.id}`);
  console.log(`考试结果ID: ${report.examResultId}`);
  console.log(`生成时间: ${report.generatedAt}`);
  console.log(`AI模型: ${report.aiModel}`);
  
  if (report.examAnalysis) {
    console.log('\n📝 考试分析:');
    console.log(`   整体评价: ${report.examAnalysis.overallAssessment?.substring(0, 150)}...`);
  }
  
  if (report.weakPoints && report.weakPoints.length > 0) {
    console.log('\n⚠️  薄弱知识点:');
    report.weakPoints.forEach((point, i) => {
      console.log(`   ${i + 1}. ${point}`);
    });
  }
  
  if (report.strongPoints && report.strongPoints.length > 0) {
    console.log('\n💪 掌握良好的知识点:');
    report.strongPoints.forEach((point, i) => {
      console.log(`   ${i + 1}. ${point}`);
    });
  }
  
  if (report.learningSuggestions?.immediateActions) {
    console.log('\n🎯 立即行动建议:');
    report.learningSuggestions.immediateActions.forEach((action, i) => {
      console.log(`   ${i + 1}. ${action}`);
    });
  }
  
  if (report.learningPlan) {
    console.log('\n📅 学习计划:');
    ['phase1', 'phase2', 'phase3'].forEach((phase, i) => {
      if (report.learningPlan[phase]) {
        console.log(`   阶段${i + 1}: ${report.learningPlan[phase].duration}`);
        console.log(`      重点: ${report.learningPlan[phase].focus}`);
      }
    });
  }
  
  console.log('\n' + '='.repeat(80));
}

/**
 * 等待报告生成
 */
async function waitForReport(token, resultId, maxAttempts = 10, interval = 3000) {
  console.log(`\n⏳ 等待报告生成 (最多等待 ${maxAttempts * interval / 1000} 秒)...`);
  
  for (let i = 0; i < maxAttempts; i++) {
    const result = await getLearningReport(token, resultId);
    
    if (result.status === 'success') {
      return result;
    }
    
    if (result.status === 'forbidden') {
      return result;
    }
    
    if (i < maxAttempts - 1) {
      console.log(`   第 ${i + 1}/${maxAttempts} 次尝试，${interval / 1000}秒后重试...`);
      await new Promise(resolve => setTimeout(resolve, interval));
    }
  }
  
  console.log('⚠️ 等待超时，报告可能仍在生成中');
  return { status: 'timeout' };
}

/**
 * 主函数
 */
async function main() {
  console.log('='.repeat(80));
  console.log('🧪 API集成测试 - 学习报告功能');
  console.log('='.repeat(80));
  console.log(`\nAPI地址: ${API_BASE_URL}`);
  
  // 获取认证token
  const token = await getAuthToken();
  if (!token) {
    console.log('\n❌ 无法获取认证token，测试终止');
    process.exit(1);
  }
  
  // 生成测试数据
  const testData = generateTestData('excellent');
  
  console.log('\n' + '='.repeat(80));
  console.log('📋 测试数据');
  console.log('='.repeat(80));
  console.log(`考试: ${testData.examTitle}`);
  console.log(`预期得分: ${testData.score}分`);
  console.log(`错题数: ${testData.wrongQuestions.length}`);
  
  // 提交考试
  const examResult = await submitExam(token, testData.examId, testData.answers);
  if (!examResult) {
    console.log('\n❌ 考试提交失败，测试终止');
    process.exit(1);
  }
  
  // 如果考试通过，等待并获取学习报告
  if (examResult.passed) {
    const resultId = examResult.examResult.id;
    
    // 等待报告生成
    const reportResult = await waitForReport(token, resultId);
    
    if (reportResult.status === 'success') {
      printReportDetails(reportResult.data);
      
      // 获取用户报告列表
      console.log('\n' + '='.repeat(80));
      console.log('📚 获取用户报告列表');
      console.log('='.repeat(80));
      await getUserLearningReports(token);
    } else if (reportResult.status === 'forbidden') {
      console.log('\n⚠️ 考试未通过，无法生成学习报告');
    } else {
      console.log('\n⚠️ 报告获取失败或超时');
    }
  } else {
    console.log('\n⚠️ 考试未通过，跳过学习报告测试');
  }
  
  console.log('\n' + '='.repeat(80));
  console.log('✅ API集成测试完成');
  console.log('='.repeat(80));
}

// 运行测试
main().catch(error => {
  console.error('测试出错:', error);
  process.exit(1);
});
