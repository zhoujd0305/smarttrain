#!/usr/bin/env node

/**
 * AI学习报告生成测试脚本
 * 直接测试LearningReportService的AI生成功能
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const { generateTestData } = require('./test-data');
const axios = require('axios');

// AI配置
const AI_CONFIG = {
  apiKey: process.env.ALIYUN_API_KEY || 'sk-64bca1e97413475ead6a116f3298b757',
  apiUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
  model: 'qwen-plus'
};

/**
 * 构建提示词
 */
function buildPrompt(testData) {
  const { examTitle, score, isPassed, passingScore, durationUsed, durationTotal, 
          totalQuestions, correctCount, wrongCount, wrongQuestions, examHistory } = testData;
  
  // 构建错题信息
  const wrongQuestionsText = wrongQuestions.map((q, index) => {
    let questionDetail = `
错题 ${index + 1}:
- 题目: ${q.questionContent}
- 题型: ${getQuestionTypeText(q.questionType)}
- 难度: ${getDifficultyText(q.difficulty)}
- 你的答案: ${q.userAnswer || '未作答'}
- 正确答案: ${q.correctAnswer}
- 知识点: ${q.knowledgePoint || '未标注'}
- 题目解析: ${q.analysis || '暂无解析'}
`;
    if (q.options && q.options.length > 0) {
      questionDetail += `- 选项: ${q.options.join(', ')}\n`;
    }
    return questionDetail;
  }).join('\n---\n');

  // 构建历史考试信息
  const historyText = examHistory.length > 0 
    ? examHistory.map(h => `
- 第${h.attemptNumber}次考试: ${h.score}分 (${h.isPassed ? '通过' : '未通过'}), 考试时间: ${h.createdAt.toLocaleString()}
`).join('')
    : '无历史考试记录';

  // 计算用时分析
  const timeAnalysis = analyzeTimeUsage(durationUsed, durationTotal);

  return `# 个性化学习报告生成任务

## 考试基本信息
- 考试名称: ${examTitle}
- 本次得分: ${score}分 (满分100分)
- 及格分数线: ${passingScore}分
- 是否通过: ${isPassed ? '通过 ✓' : '未通过 ✗'}
- 答题用时: ${Math.floor(durationUsed / 60)}分${durationUsed % 60}秒 / ${Math.floor(durationTotal / 60)}分钟
- 总题数: ${totalQuestions}题
- 答对: ${correctCount}题
- 答错: ${wrongCount}题
- 正确率: ${((correctCount / totalQuestions) * 100).toFixed(1)}%

## 历史考试情况
${historyText}

## 用时分析
${timeAnalysis}

## 错题详情
${wrongQuestionsText || '本次考试没有错题，表现优秀！'}

## 任务要求
请基于以上考试数据，生成一份专业的个性化学习报告。报告必须包含以下内容，并以JSON格式输出：

### 1. 考试情况分析 (examAnalysis)
- overallAssessment: 整体评价（200字左右，综合评价本次考试表现）
- scoreAnalysis: 得分分析（分析得分情况，与及格线对比，与历史成绩对比）
- timeAnalysis: 用时分析（分析答题节奏是否合理）
- accuracyAnalysis: 正确率分析（分析各题型正确率，找出薄弱环节）

### 2. 薄弱知识点 (weakPoints)
数组格式，列出3-5个需要加强的知识点

### 3. 掌握良好的知识点 (strongPoints)
数组格式，列出2-4个掌握良好的知识点

### 4. 学习建议 (learningSuggestions)
- immediateActions: 立即行动项（3-5条，可以马上执行的具体行动）
- shortTermGoals: 短期目标（2-3条，1-2周内达成的目标）
- longTermGoals: 长期目标（2-3条，1个月内达成的目标）

### 5. 学习计划 (learningPlan)
分三个阶段的学习计划：
- phase1: 第一阶段（第1周）- 包含duration、focus、tasks数组
- phase2: 第二阶段（第2周）- 包含duration、focus、tasks数组
- phase3: 第三阶段（第3-4周）- 包含duration、focus、tasks数组

### 6. 完整报告内容 (reportContent)
以Markdown格式编写完整的、可直接展示给用户的学习报告正文，包含：
- 标题和问候语
- 考试概况总结
- 详细分析（分点列出）
- 个性化建议
- 结语

## 输出格式要求
必须严格按照以下JSON格式输出，确保可以被JSON.parse解析：

\`\`\`json
{
  "reportContent": "完整的Markdown格式报告内容...",
  "examAnalysis": {
    "overallAssessment": "整体评价...",
    "scoreAnalysis": "得分分析...",
    "timeAnalysis": "用时分析...",
    "accuracyAnalysis": "正确率分析..."
  },
  "weakPoints": ["知识点1", "知识点2", "知识点3"],
  "strongPoints": ["知识点1", "知识点2"],
  "learningSuggestions": {
    "immediateActions": ["行动1", "行动2", "行动3"],
    "shortTermGoals": ["目标1", "目标2"],
    "longTermGoals": ["目标1", "目标2"]
  },
  "learningPlan": {
    "phase1": {
      "duration": "第1周",
      "focus": "重点内容...",
      "tasks": ["任务1", "任务2", "任务3"]
    },
    "phase2": {
      "duration": "第2周",
      "focus": "重点内容...",
      "tasks": ["任务1", "任务2"]
    },
    "phase3": {
      "duration": "第3-4周",
      "focus": "重点内容...",
      "tasks": ["任务1", "任务2", "任务3"]
    }
  }
}
\`\`\`

## 重要提示
1. 报告内容要专业、有针对性，避免空泛的套话
2. 针对错题分析具体原因，给出改进建议
3. 学习计划要切实可行，任务要具体明确
4. 结语中的鼓励性语言要真诚，增强学习者的信心
5. 如果考试满分，重点强调保持优势和挑战更高目标
6. 确保JSON格式完全正确，没有语法错误

现在开始生成学习报告：`;
}

/**
 * 分析用时情况
 */
function analyzeTimeUsage(used, total) {
  const usedMinutes = Math.floor(used / 60);
  const totalMinutes = Math.floor(total / 60);
  const usagePercent = (used / total) * 100;
  
  let analysis = `本次考试用时${usedMinutes}分${used % 60}秒，占总时长${totalMinutes}分钟的${usagePercent.toFixed(1)}%。`;
  
  if (usagePercent < 30) {
    analysis += ' 答题速度较快，但可能存在审题不够仔细的情况，建议适当放慢速度。';
  } else if (usagePercent < 70) {
    analysis += ' 答题节奏适中，时间把控良好。';
  } else if (usagePercent < 90) {
    analysis += ' 答题用时较长，部分题目可能存在理解困难，建议加强相关知识点的学习。';
  } else {
    analysis += ' 答题时间较为紧张，建议加强练习以提高答题速度和准确率。';
  }
  
  return analysis;
}

/**
 * 获取题型文本
 */
function getQuestionTypeText(type) {
  const typeMap = {
    'single': '单选题',
    'multiple': '多选题',
    'judgment': '判断题',
    'fill': '填空题',
    'essay': '问答题'
  };
  return typeMap[type] || type;
}

/**
 * 获取难度文本
 */
function getDifficultyText(difficulty) {
  const difficultyMap = {
    'easy': '简单',
    'medium': '中等',
    'hard': '困难'
  };
  return difficultyMap[difficulty] || difficulty;
}

/**
 * 调用AI生成学习报告
 */
async function generateReportWithAI(testData) {
  const startTime = Date.now();
  
  try {
    console.log('🤖 正在调用AI生成学习报告...');
    console.log(`   考试: ${testData.examTitle}`);
    console.log(`   得分: ${testData.score}分 (${testData.isPassed ? '通过' : '未通过'})`);
    console.log(`   错题数: ${testData.wrongQuestions.length}`);
    
    const prompt = buildPrompt(testData);
    
    console.log('\n📤 发送请求到AI模型...');
    
    const response = await axios.post(
      AI_CONFIG.apiUrl,
      {
        model: AI_CONFIG.model,
        messages: [
          {
            role: 'system',
            content: '你是一位资深的教育专家和职业规划师，擅长分析学习数据并生成个性化的学习报告。你的报告专业、有针对性，能够帮助学习者明确自己的优势和不足，制定有效的学习计划。'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.7,
        max_tokens: 4000,
        top_p: 0.95,
        response_format: { type: 'json_object' }
      },
      {
        headers: {
          'Authorization': `Bearer ${AI_CONFIG.apiKey}`,
          'Content-Type': 'application/json'
        },
        timeout: 60000
      }
    );

    const responseTime = Date.now() - startTime;
    const generatedContent = response.data.choices[0].message.content;
    
    console.log(`✅ AI响应成功 (${responseTime}ms)`);
    
    // 解析JSON响应
    const cleanedContent = generatedContent.replace(/```json\s*|\s*```/g, '').trim();
    const parsed = JSON.parse(cleanedContent);
    
    return {
      success: true,
      responseTime,
      data: parsed
    };
  } catch (error) {
    console.error('❌ AI生成失败:', error.message);
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * 打印报告摘要
 */
function printReportSummary(report) {
  console.log('\n' + '='.repeat(80));
  console.log('📊 学习报告摘要');
  console.log('='.repeat(80));
  
  if (report.examAnalysis) {
    console.log('\n📝 考试分析:');
    console.log(`   整体评价: ${report.examAnalysis.overallAssessment?.substring(0, 100)}...`);
    console.log(`   得分分析: ${report.examAnalysis.scoreAnalysis?.substring(0, 100)}...`);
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
  
  if (report.learningSuggestions) {
    console.log('\n🎯 学习建议:');
    if (report.learningSuggestions.immediateActions) {
      console.log('   立即行动:');
      report.learningSuggestions.immediateActions.forEach((action, i) => {
        console.log(`      ${i + 1}. ${action}`);
      });
    }
  }
  
  if (report.learningPlan) {
    console.log('\n📅 学习计划:');
    if (report.learningPlan.phase1) {
      console.log(`   第一阶段: ${report.learningPlan.phase1.duration} - ${report.learningPlan.phase1.focus}`);
    }
    if (report.learningPlan.phase2) {
      console.log(`   第二阶段: ${report.learningPlan.phase2.duration} - ${report.learningPlan.phase2.focus}`);
    }
    if (report.learningPlan.phase3) {
      console.log(`   第三阶段: ${report.learningPlan.phase3.duration} - ${report.learningPlan.phase3.focus}`);
    }
  }
  
  console.log('\n' + '='.repeat(80));
}

/**
 * 打印完整报告内容
 */
function printFullReport(report) {
  console.log('\n' + '='.repeat(80));
  console.log('📄 完整学习报告内容 (Markdown)');
  console.log('='.repeat(80));
  console.log(report.reportContent || '无报告内容');
  console.log('='.repeat(80));
}

/**
 * 主函数
 */
async function main() {
  console.log('='.repeat(80));
  console.log('🧪 AI学习报告生成测试');
  console.log('='.repeat(80));
  console.log(`\nAI模型: ${AI_CONFIG.model}`);
  console.log(`API: ${AI_CONFIG.apiUrl}`);
  console.log(`API Key: ${AI_CONFIG.apiKey.substring(0, 10)}...`);
  
  // 测试场景
  const scenarios = [
    { name: '满分通过 (100分)', key: 'perfect' },
    { name: '及格通过 (60分)', key: 'pass' },
    { name: '优秀通过 (90分)', key: 'excellent' }
  ];
  
  const results = [];
  
  for (const scenario of scenarios) {
    console.log('\n' + '='.repeat(80));
    console.log(`\n🎯 测试场景: ${scenario.name}`);
    console.log('='.repeat(80));
    
    // 生成测试数据
    const testData = generateTestData(scenario.key);
    
    // 调用AI生成报告
    const result = await generateReportWithAI(testData);
    
    if (result.success) {
      printReportSummary(result.data);
      
      // 询问是否打印完整报告
      const printFull = process.argv.includes('--full');
      if (printFull) {
        printFullReport(result.data);
      }
      
      results.push({
        scenario: scenario.name,
        success: true,
        responseTime: result.responseTime
      });
    } else {
      console.log(`❌ 生成失败: ${result.error}`);
      results.push({
        scenario: scenario.name,
        success: false,
        error: result.error
      });
    }
    
    // 场景间延迟，避免API限制
    if (scenario !== scenarios[scenarios.length - 1]) {
      console.log('\n⏳ 等待2秒后继续下一个测试...');
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
  
  // 打印测试总结
  console.log('\n' + '='.repeat(80));
  console.log('📈 测试总结');
  console.log('='.repeat(80));
  
  results.forEach((result, index) => {
    const status = result.success ? '✅' : '❌';
    const time = result.success ? `(${result.responseTime}ms)` : '';
    console.log(`${status} ${index + 1}. ${result.scenario} ${time}`);
  });
  
  const successCount = results.filter(r => r.success).length;
  console.log(`\n成功率: ${successCount}/${results.length} (${(successCount/results.length*100).toFixed(0)}%)`);
  
  console.log('\n' + '='.repeat(80));
}

// 运行测试
main().catch(console.error);
