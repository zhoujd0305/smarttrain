#!/usr/bin/env node

/**
 * 批量测试脚本
 * 用于压力测试和性能评估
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
 * 生成简化的提示词（用于批量测试）
 */
function buildSimplePrompt(testData) {
  const { examTitle, score, correctCount, totalQuestions, wrongQuestions } = testData;
  
  const wrongQuestionsSummary = wrongQuestions.map((q, i) => 
    `${i + 1}. ${q.knowledgePoint || '未标注知识点'} (${q.questionType})`
  ).join('\n');
  
  return `基于以下考试数据生成简要学习报告：

考试: ${examTitle}
得分: ${score}分
正确率: ${((correctCount/totalQuestions)*100).toFixed(1)}%
错题数: ${wrongQuestions.length}

错题知识点:
${wrongQuestionsSummary || '无错题'}

请生成JSON格式的报告，包含：
1. reportContent - 简要报告内容（200字以内）
2. weakPoints - 薄弱知识点数组
3. strongPoints - 掌握良好的知识点数组
4. learningSuggestions.immediateActions - 3条立即行动建议

以JSON格式输出。`;
}

/**
 * 调用AI生成报告
 */
async function generateReport(testData, useSimplePrompt = false) {
  const startTime = Date.now();
  
  try {
    const prompt = useSimplePrompt ? buildSimplePrompt(testData) : buildFullPrompt(testData);
    
    const response = await axios.post(
      AI_CONFIG.apiUrl,
      {
        model: AI_CONFIG.model,
        messages: [
          {
            role: 'system',
            content: '你是一位教育专家，擅长生成学习报告。'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.7,
        max_tokens: useSimplePrompt ? 1500 : 4000,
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
    
    return {
      success: true,
      responseTime,
      content: response.data.choices[0].message.content
    };
  } catch (error) {
    return {
      success: false,
      error: error.message,
      responseTime: Date.now() - startTime
    };
  }
}

/**
 * 构建完整提示词
 */
function buildFullPrompt(testData) {
  // 复用test-ai-report.js中的buildPrompt逻辑
  const { examTitle, score, isPassed, passingScore, durationUsed, durationTotal, 
          totalQuestions, correctCount, wrongCount, wrongQuestions, examHistory } = testData;
  
  const wrongQuestionsText = wrongQuestions.map((q, index) => {
    return `
错题 ${index + 1}:
- 题目: ${q.questionContent.substring(0, 50)}...
- 知识点: ${q.knowledgePoint || '未标注'}
- 难度: ${q.difficulty}
`;
  }).join('\n');

  return `生成学习报告：
考试: ${examTitle}
得分: ${score}分
通过: ${isPassed ? '是' : '否'}
用时: ${Math.floor(durationUsed/60)}分钟
正确率: ${((correctCount/totalQuestions)*100).toFixed(1)}%

错题:
${wrongQuestionsText || '无'}

历史考试: ${examHistory.length}次

生成JSON格式报告，包含reportContent、examAnalysis、weakPoints、strongPoints、learningSuggestions、learningPlan。`;
}

/**
 * 顺序执行批量测试
 */
async function runSequentialBatch(count, scenario, useSimplePrompt = false) {
  console.log(`\n🔄 顺序执行 ${count} 次测试 (${scenario})`);
  console.log(`   使用${useSimplePrompt ? '简化' : '完整'}提示词`);
  console.log('-'.repeat(80));
  
  const results = [];
  
  for (let i = 0; i < count; i++) {
    const testData = generateTestData(scenario);
    
    console.log(`\n[${i + 1}/${count}] 生成报告...`);
    const result = await generateReport(testData, useSimplePrompt);
    
    results.push(result);
    
    if (result.success) {
      console.log(`   ✅ 成功 (${result.responseTime}ms)`);
    } else {
      console.log(`   ❌ 失败: ${result.error}`);
    }
    
    // 避免API限流
    if (i < count - 1) {
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
  
  return results;
}

/**
 * 并发执行批量测试
 */
async function runConcurrentBatch(count, scenario, concurrency = 3) {
  console.log(`\n🚀 并发执行 ${count} 次测试 (${scenario})`);
  console.log(`   并发数: ${concurrency}`);
  console.log('-'.repeat(80));
  
  const results = [];
  const queue = [];
  
  for (let i = 0; i < count; i++) {
    const testData = generateTestData(scenario);
    
    const task = generateReport(testData, true).then(result => {
      results.push(result);
      console.log(`[${i + 1}/${count}] ${result.success ? '✅' : '❌'} (${result.responseTime}ms)`);
    });
    
    queue.push(task);
    
    // 控制并发数
    if (queue.length >= concurrency) {
      await Promise.race(queue);
      queue.splice(queue.findIndex(t => t === Promise.race(queue)), 1);
    }
  }
  
  // 等待所有任务完成
  await Promise.all(queue);
  
  return results;
}

/**
 * 分析测试结果
 */
function analyzeResults(results) {
  const successful = results.filter(r => r.success);
  const failed = results.filter(r => !r.success);
  
  const successRate = (successful.length / results.length * 100).toFixed(1);
  
  const responseTimes = successful.map(r => r.responseTime);
  const avgTime = responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length;
  const minTime = Math.min(...responseTimes);
  const maxTime = Math.max(...responseTimes);
  
  // 计算百分位数
  const sortedTimes = responseTimes.sort((a, b) => a - b);
  const p50 = sortedTimes[Math.floor(sortedTimes.length * 0.5)];
  const p95 = sortedTimes[Math.floor(sortedTimes.length * 0.95)];
  const p99 = sortedTimes[Math.floor(sortedTimes.length * 0.99)];
  
  return {
    total: results.length,
    success: successful.length,
    failed: failed.length,
    successRate,
    avgTime: Math.round(avgTime),
    minTime,
    maxTime,
    p50,
    p95,
    p99
  };
}

/**
 * 打印分析报告
 */
function printAnalysis(stats) {
  console.log('\n' + '='.repeat(80));
  console.log('📊 测试结果分析');
  console.log('='.repeat(80));
  
  console.log(`\n总体统计:`);
  console.log(`   总请求数: ${stats.total}`);
  console.log(`   成功: ${stats.success} (${stats.successRate}%)`);
  console.log(`   失败: ${stats.failed}`);
  
  console.log(`\n响应时间统计:`);
  console.log(`   平均: ${stats.avgTime}ms`);
  console.log(`   最小: ${stats.minTime}ms`);
  console.log(`   最大: ${stats.maxTime}ms`);
  console.log(`   P50: ${stats.p50}ms`);
  console.log(`   P95: ${stats.p95}ms`);
  console.log(`   P99: ${stats.p99}ms`);
  
  console.log('\n' + '='.repeat(80));
}

/**
 * 主函数
 */
async function main() {
  console.log('='.repeat(80));
  console.log('🧪 批量测试 - AI学习报告生成');
  console.log('='.repeat(80));
  console.log(`\nAI模型: ${AI_CONFIG.model}`);
  console.log(`API: ${AI_CONFIG.apiUrl}`);
  
  // 解析命令行参数
  const args = process.argv.slice(2);
  const mode = args[0] || 'sequential'; // sequential | concurrent
  const count = parseInt(args[1]) || 5;
  const scenario = args[2] || 'pass'; // perfect | pass | excellent
  
  console.log(`\n测试模式: ${mode}`);
  console.log(`测试次数: ${count}`);
  console.log(`测试场景: ${scenario}`);
  
  let results;
  
  if (mode === 'concurrent') {
    const concurrency = parseInt(args[3]) || 3;
    results = await runConcurrentBatch(count, scenario, concurrency);
  } else {
    const useSimple = args.includes('--simple');
    results = await runSequentialBatch(count, scenario, useSimple);
  }
  
  // 分析结果
  const stats = analyzeResults(results);
  printAnalysis(stats);
  
  // 保存详细结果到文件
  const fs = require('fs');
  const outputFile = path.join(__dirname, `batch-test-results-${Date.now()}.json`);
  fs.writeFileSync(outputFile, JSON.stringify({
    config: {
      mode,
      count,
      scenario,
      model: AI_CONFIG.model
    },
    stats,
    results
  }, null, 2));
  
  console.log(`\n💾 详细结果已保存到: ${outputFile}`);
  console.log('='.repeat(80));
}

// 运行测试
main().catch(console.error);
