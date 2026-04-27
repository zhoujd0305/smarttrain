// 测试脚本：测试LLMService.generateQuestions方法
const path = require('path');
const dotenv = require('dotenv');

// 加载环境变量
dotenv.config({ path: path.resolve(__dirname, '.env') });

// 导入LLMService
const llmService = require('./dist/services/LLMService').default;

async function testGenerateQuestions() {
  console.log('=== 测试LLMService.generateQuestions方法 ===');
  
  try {
    // 测试数据
    const testContent = `
      人工智能（AI）是指计算机系统模拟人类智能的能力，包括学习、推理、感知、理解自然语言等。
      AI的主要技术包括机器学习、深度学习、自然语言处理、计算机视觉等。
      机器学习是AI的核心技术之一，它允许计算机从数据中学习模式，而不需要显式编程。
      深度学习是机器学习的一个分支，使用多层神经网络来模拟人脑的学习过程。
      自然语言处理（NLP）使计算机能够理解和生成人类语言。
      计算机视觉使计算机能够理解和分析图像和视频。
      AI在各个领域都有广泛应用，如医疗、金融、教育、交通等。
    `;
    
    const testChunks = [{ content: testContent }];
    const testQuestionType = 'single_choice';
    const testQuestionCount = 2;
    
    console.log('开始生成题目...');
    console.log('题目类型:', testQuestionType);
    console.log('题目数量:', testQuestionCount);
    console.log('测试内容:', testContent.substring(0, 200) + '...');
    
    // 生成prompt
    const prompt = llmService.generatePrompt(testChunks, testQuestionType, testQuestionCount);
    console.log('生成的prompt长度:', prompt.length);
    
    // 调用生成方法
    const startTime = Date.now();
    const questions = await llmService.generateQuestions(prompt, testQuestionType, testQuestionCount);
    const endTime = Date.now();
    
    console.log('\n=== 测试结果 ===');
    console.log('生成用时:', (endTime - startTime) / 1000, '秒');
    console.log('生成题目数量:', questions.length);
    
    // 输出生成的题目
    if (questions.length > 0) {
      console.log('\n=== 生成的题目 ===');
      questions.forEach((question, index) => {
        console.log(`\n题目 ${index + 1}:`);
        console.log(`类型: ${question.type}`);
        console.log(`内容: ${question.text}`);
        if (question.options && question.options.length > 0) {
          console.log('选项:');
          question.options.forEach((option, optIndex) => {
            console.log(`  ${String.fromCharCode(65 + optIndex)}. ${option}`);
          });
        }
        console.log(`正确答案: ${question.correctAnswer}`);
        if (question.explanation) {
          console.log(`解析: ${question.explanation.substring(0, 100)}...`);
        }
      });
    } else {
      console.log('未生成任何题目');
    }
    
    console.log('\n=== 测试完成 ===');
    return true;
    
  } catch (error) {
    console.error('测试失败:', error);
    return false;
  }
}

// 运行测试
testGenerateQuestions()
  .then(success => {
    process.exit(success ? 0 : 1);
  })
  .catch(error => {
    console.error('测试执行失败:', error);
    process.exit(1);
  });
