#!/usr/bin/env node

/**
 * 快速AI测试 - 只测试一个场景
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const { generateTestData } = require('./test-data');
const axios = require('axios');

const AI_CONFIG = {
  apiKey: process.env.ALIYUN_API_KEY || 'sk-64bca1e97413475ead6a116f3298b757',
  apiUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
  model: 'qwen-plus'
};

function buildPrompt(testData) {
  const { examTitle, score, isPassed, passingScore, durationUsed, durationTotal, 
          totalQuestions, correctCount, wrongCount, wrongQuestions, examHistory } = testData;
  
  const wrongQuestionsText = wrongQuestions.map((q, index) => {
    return `
错题 ${index + 1}:
- 题目: ${q.questionContent.substring(0, 80)}...
- 题型: ${q.questionType}
- 难度: ${q.difficulty}
- 你的答案: ${q.userAnswer || '未作答'}
- 正确答案: ${q.correctAnswer}
- 知识点: ${q.knowledgePoint || '未标注'}
`;
  }).join('\n---\n');

  const historyText = examHistory.length > 0 
    ? examHistory.map(h => `- 第${h.attemptNumber}次: ${h.score}分 (${h.isPassed ? '通过' : '未通过'})`).join('\n')
    : '无历史记录';

  return `作为教育专家，请为以下考试生成学习报告：

## 考试信息
- 考试: ${examTitle}
- 得分: ${score}分 (及格线: ${passingScore}分)
- 结果: ${isPassed ? '通过' : '未通过'}
- 用时: ${Math.floor(durationUsed / 60)}分${durationUsed % 60}秒 / ${Math.floor(durationTotal / 60)}分钟
- 正确率: ${((correctCount / totalQuestions) * 100).toFixed(1)}% (${correctCount}/${totalQuestions})

## 历史考试
${historyText}

## 错题详情
${wrongQuestionsText || '本次考试没有错题！'}

## 要求
请生成JSON格式的学习报告，包含：
1. reportContent: Markdown格式的完整报告（包含问候、分析、建议、结语）
2. examAnalysis: { overallAssessment, scoreAnalysis, timeAnalysis, accuracyAnalysis }
3. weakPoints: 薄弱知识点数组（3-5个）
4. strongPoints: 掌握良好的知识点数组（2-4个）
5. learningSuggestions: { immediateActions, shortTermGoals, longTermGoals }
6. learningPlan: { phase1, phase2, phase3 }，每个阶段包含 duration, focus, tasks

请确保JSON格式正确，可以被解析。`;
}

async function generateReport(testData) {
  const startTime = Date.now();
  
  try {
    console.log('🤖 调用AI生成学习报告...');
    console.log(`   考试: ${testData.examTitle}`);
    console.log(`   得分: ${testData.score}分 (${testData.isPassed ? '通过' : '未通过'})`);
    console.log(`   错题: ${testData.wrongQuestions.length}题`);
    
    const response = await axios.post(
      AI_CONFIG.apiUrl,
      {
        model: AI_CONFIG.model,
        messages: [
          {
            role: 'system',
            content: '你是一位资深的教育专家，擅长分析学习数据并生成个性化的学习报告。'
          },
          {
            role: 'user',
            content: buildPrompt(testData)
          }
        ],
        temperature: 0.7,
        max_tokens: 3500,
        top_p: 0.95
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
    const content = response.data.choices[0].message.content;
    
    console.log(`✅ AI响应成功 (${responseTime}ms)\n`);
    
    // 解析JSON
    const cleaned = content.replace(/```json\s*|\s*```/g, '').trim();
    const parsed = JSON.parse(cleaned);
    
    return { success: true, data: parsed, responseTime };
  } catch (error) {
    console.error('❌ 失败:', error.message);
    return { success: false, error: error.message };
  }
}

function printReport(report) {
  console.log('='.repeat(80));
  console.log('📊 学习报告摘要');
  console.log('='.repeat(80));
  
  if (report.examAnalysis) {
    console.log('\n📝 考试分析:');
    console.log(`   整体: ${report.examAnalysis.overallAssessment?.substring(0, 120)}...`);
    console.log(`   得分: ${report.examAnalysis.scoreAnalysis?.substring(0, 120)}...`);
  }
  
  if (report.weakPoints?.length > 0) {
    console.log('\n⚠️  薄弱知识点:');
    report.weakPoints.forEach((p, i) => console.log(`   ${i + 1}. ${p}`));
  }
  
  if (report.strongPoints?.length > 0) {
    console.log('\n💪 掌握良好的知识点:');
    report.strongPoints.forEach((p, i) => console.log(`   ${i + 1}. ${p}`));
  }
  
  if (report.learningSuggestions?.immediateActions) {
    console.log('\n🎯 立即行动:');
    report.learningSuggestions.immediateActions.forEach((a, i) => console.log(`   ${i + 1}. ${a}`));
  }
  
  if (report.learningPlan) {
    console.log('\n📅 学习计划:');
    ['phase1', 'phase2', 'phase3'].forEach((p, i) => {
      if (report.learningPlan[p]) {
        console.log(`   阶段${i + 1}: ${report.learningPlan[p].duration} - ${report.learningPlan[p].focus}`);
      }
    });
  }
  
  console.log('\n' + '='.repeat(80));
  console.log('📄 完整报告内容预览');
  console.log('='.repeat(80));
  console.log(report.reportContent?.substring(0, 500) + '...');
  console.log('='.repeat(80));
}

async function main() {
  console.log('='.repeat(80));
  console.log('🧪 AI学习报告快速测试');
  console.log('='.repeat(80));
  console.log(`模型: ${AI_CONFIG.model}\n`);
  
  // 使用及格场景（有错题，更有分析价值）
  const testData = generateTestData('pass');
  
  const result = await generateReport(testData);
  
  if (result.success) {
    printReport(result.data);
    
    // 保存结果
    const fs = require('fs');
    const outputFile = path.join(__dirname, `test-result-${Date.now()}.json`);
    fs.writeFileSync(outputFile, JSON.stringify({
      testData: {
        examTitle: testData.examTitle,
        score: testData.score,
        wrongCount: testData.wrongCount
      },
      responseTime: result.responseTime,
      report: result.data
    }, null, 2));
    console.log(`\n💾 结果已保存: ${outputFile}`);
  }
  
  console.log('\n✅ 测试完成');
}

main().catch(console.error);
