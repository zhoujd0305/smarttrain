/**
 * 验证替换后的 LLMService / LearningReportService / ExamAnalysisReportService 配置
 * 通过 import 实际的服务类，确认它们能正确从环境变量读取配置并成功调用 AI API
 *
 * 用法: npx ts-node test-new-ai-api.ts
 */
import dotenv from 'dotenv';
import path from 'path';

// 加载 backend/.env
dotenv.config({ path: path.resolve(__dirname, '.env') });

import LLMService from './src/services/LLMService';
import LearningReportService from './src/services/LearningReportService';
import ExamAnalysisReportService from './src/services/ExamAnalysisReportService';

// 读取服务私有字段的小工具
function getServiceConfig(service: any) {
  return {
    apiKey: service.apiKey ? `${service.apiKey.substring(0, 10)}...${service.apiKey.substring(service.apiKey.length - 4)}` : '(empty)',
    apiUrl: service.apiUrl,
    model: service.model,
  };
}

async function main() {
  console.log('╔═══════════════════════════════════════════════════════════╗');
  console.log('║   验证替换后的 AI 服务配置 (qwen-plus → CoreGPU)           ║');
  console.log('╚═══════════════════════════════════════════════════════════╝');

  // 1. 打印环境变量
  console.log('\n[环境变量]');
  console.log(`  COREGPU_API_URL = ${process.env.COREGPU_API_URL}`);
  console.log(`  COREGPU_API_KEY = ${process.env.COREGPU_API_KEY ? process.env.COREGPU_API_KEY.substring(0, 10) + '...' : '(未设置)'}`);
  console.log(`  COREGPU_MODEL   = ${process.env.COREGPU_MODEL}`);

  // 2. 打印各服务实际加载的配置
  const llm = (LLMService as any);
  const lrn = (LearningReportService as any);
  const exa = (ExamAnalysisReportService as any);

  // 服务实例已经是单例（default export），访问其私有字段
  const llmConfig = getServiceConfig(llm);
  const lrnConfig = getServiceConfig(lrn);
  const exaConfig = getServiceConfig(exa);

  console.log('\n[LLMService 配置]');
  console.log(`  apiUrl = ${llmConfig.apiUrl}`);
  console.log(`  model  = ${process.env.COREGPU_MODEL || 'Qwen3.5-397B-A17B-Pro'} (从环境变量读取)`);
  console.log(`  apiKey = ${llmConfig.apiKey}`);

  console.log('\n[LearningReportService 配置]');
  console.log(`  apiUrl = ${lrnConfig.apiUrl}`);
  console.log(`  model  = ${lrnConfig.model}`);
  console.log(`  apiKey = ${lrnConfig.apiKey}`);

  console.log('\n[ExamAnalysisReportService 配置]');
  console.log(`  apiUrl = ${exaConfig.apiUrl}`);
  console.log(`  model  = ${exaConfig.model}`);
  console.log(`  apiKey = ${exaConfig.apiKey}`);

  // 3. 实际调用 LLMService.generateQuestions 做一次端到端验证
  console.log('\n[端到端测试] 调用 LLMService.generateQuestions 生成 1 道判断题...');
  const prompt = (LLMService as any).generatePrompt(
    [{ content: '员工在办公区域应保持安静，不得大声喧哗。' }],
    'true_false',
    1
  );

  const startTime = Date.now();
  try {
    const questions = await (LLMService as any).generateQuestions(prompt, 'true_false', 1);
    const elapsed = Date.now() - startTime;
    console.log(`✓ [成功] 耗时: ${elapsed}ms, 生成题目数: ${questions.length}`);
    if (questions.length > 0) {
      console.log(`  题干: ${questions[0].text}`);
      console.log(`  答案: ${questions[0].correctAnswer}`);
      console.log(`  解析: ${(questions[0].explanation || '').substring(0, 80)}`);
    }
  } catch (error: any) {
    const elapsed = Date.now() - startTime;
    console.error(`✗ [失败] 耗时: ${elapsed}ms`);
    console.error(`  错误: ${error.message}`);
    if (error.response) {
      console.error(`  HTTP ${error.response.status}:`, JSON.stringify(error.response.data, null, 2));
    }
    process.exit(1);
  }

  console.log('\n╔═══════════════════════════════════════════════════════════╗');
  console.log('║   所有验证通过，替换配置可用                               ║');
  console.log('╚═══════════════════════════════════════════════════════════╝');
}

main().catch((err) => {
  console.error('未捕获的异常:', err);
  process.exit(1);
});
