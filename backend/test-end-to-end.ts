/**
 * 端到端测试：从获取 chunks 到 AI 生成题目的完整流程
 * 用法: npx ts-node test-end-to-end.ts <document_id> [question_count]
 */

import axios from 'axios';
import dotenv from 'dotenv';

// 加载环境变量
dotenv.config();

// KS API 配置
const KS_BASE_URL = process.env.NEW_KS_BASE_URL || 'https://ks2.newbund31.com:58000';
const KS_API_KEY = process.env.KS_API_KEY || 'sk-user-23afc3391038e0e68abeb4ee776df2c044f81c053164160988427c64c071e1fb';

// AI API 配置
const AI_API_KEY = process.env.ALIYUN_API_KEY || 'sk-64bca1e97413475ead6a116f3298b757';
const AI_BASE_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1';

// 创建 axios 实例
const ksClient = axios.create({
  baseURL: KS_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${KS_API_KEY}`
  },
  timeout: 30000,
  paramsSerializer: {
    serialize: (params: any) => {
      const parts: string[] = [];
      for (const [key, value] of Object.entries(params)) {
        if (Array.isArray(value)) {
          value.forEach(v => parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(v)}`));
        } else {
          parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
        }
      }
      return parts.join('&');
    }
  }
});

/**
 * 获取文档详情
 */
async function getDocumentDetails(documentId: string) {
  console.log(`\n📄 Step 1: 获取文档详情`);
  console.log(`   Document ID: ${documentId}`);

  try {
    const response = await ksClient.get(`/v1/documents/${documentId}`);
    console.log(`   ✅ 成功获取文档详情`);
    console.log(`   📋 文档名称: ${response.data.name}`);
    return response.data;
  } catch (error: any) {
    console.error(`   ❌ 获取文档详情失败:`, error.message);
    return null;
  }
}

/**
 * 获取文档版本的 chunk IDs
 */
async function getVersionChunkIds(documentVersionId: string) {
  console.log(`\n📄 Step 2: 获取文档版本的 chunk IDs`);
  console.log(`   Document Version ID: ${documentVersionId}`);

  try {
    const response = await ksClient.get(`/v1/chunks/version-chunk-ids?document_version_id=${documentVersionId}`);
    const chunkIds = response.data.chunk_ids || [];
    console.log(`   ✅ 成功获取 chunk IDs，数量: ${chunkIds.length}`);
    return chunkIds;
  } catch (error: any) {
    console.error(`   ❌ 获取 chunk IDs 失败:`, error.message);
    return [];
  }
}

/**
 * 批量获取 chunk 详情
 */
async function getChunksBulk(chunkIds: string[]) {
  console.log(`\n📄 Step 3: 批量获取 chunk 详情`);
  console.log(`   请求 chunk 数量: ${chunkIds.length}`);

  if (chunkIds.length === 0) {
    console.log(`   ⚠️ 没有 chunk IDs 需要获取`);
    return [];
  }

  try {
    const limitedChunkIds = chunkIds.slice(0, 200);
    const response = await ksClient.get('/v1/chunks/bulk', {
      params: { chunk_ids: limitedChunkIds }
    });

    const chunks = response.data || [];
    console.log(`   ✅ 成功获取 chunks，返回数量: ${chunks.length}`);

    // 统计 chunk 类型
    const typeCount = chunks.reduce((acc: any, chunk: any) => {
      acc[chunk.chunk_type] = (acc[chunk.chunk_type] || 0) + 1;
      return acc;
    }, {});

    console.log(`   📊 Chunk 类型统计:`, typeCount);

    return chunks;
  } catch (error: any) {
    console.error(`   ❌ 获取 chunks 失败:`, error.message);
    return [];
  }
}

/**
 * 准备知识内容
 */
function prepareKnowledgeContent(chunks: any[]) {
  console.log(`\n📄 Step 4: 准备知识内容`);

  if (chunks.length === 0) {
    console.log(`   ⚠️ 没有 chunks 可用于准备知识内容`);
    return '';
  }

  // 过滤并处理 chunks
  const validChunks = chunks.filter(chunk =>
    (chunk.chunk_type === 'TEXT' && chunk.content) ||
    (chunk.chunk_type === 'TABLE' && chunk.content) ||
    (chunk.chunk_type === 'IMAGE' && chunk.content)
  );

  console.log(`   📊 有效 chunks 数量: ${validChunks.length} / ${chunks.length}`);

  const processedChunks = validChunks.map(chunk => {
    let content = '';
    if (chunk.chunk_type === 'TEXT') {
      content = chunk.content || '';
    } else if (chunk.chunk_type === 'TABLE') {
      content = `[TABLE_START]\n${chunk.content || ''}\n[TABLE_END]`;
    } else if (chunk.chunk_type === 'IMAGE') {
      content = `[IMAGE_START]\n${chunk.content || ''}\n[IMAGE_END]`;
    }
    return content;
  });

  const knowledgeContent = processedChunks.join('\n\n');
  console.log(`   ✅ 知识内容准备完成，总长度: ${knowledgeContent.length} 字符`);
  console.log(`   📝 内容预览 (前200字符):`);
  console.log(`      ${knowledgeContent.substring(0, 200)}...`);

  return knowledgeContent;
}

/**
 * 调用 AI 大模型生成题目
 */
async function generateQuestionsWithAI(knowledgeContent: string, questionCount: number) {
  console.log(`\n🤖 Step 5: 调用 AI 大模型生成题目`);
  console.log(`   期望生成题目数量: ${questionCount}`);
  console.log(`   知识内容长度: ${knowledgeContent.length} 字符`);

  if (!knowledgeContent || knowledgeContent.length < 50) {
    console.error(`   ❌ 知识内容不足，无法生成题目`);
    return null;
  }

  const prompt = `你是一个专业的培训出题专家。请根据以下培训材料生成 ${questionCount} 道单选题。

要求：
1. 每道题包含：题目、4个选项（A、B、C、D）、正确答案、解析
2. 题目要覆盖材料的关键知识点
3. 选项要有一定的干扰性，但不能过于相似
4. 解析要说明为什么正确以及为什么其他选项错误
5. 使用 JSON 格式返回，格式如下：

{
  "questions": [
    {
      "type": "single_choice",
      "question": "题目内容",
      "options": {
        "A": "选项A",
        "B": "选项B",
        "C": "选项C",
        "D": "选项D"
      },
      "correctAnswer": "A",
      "explanation": "解析内容"
    }
  ]
}

培训材料内容：
${knowledgeContent.substring(0, 8000)}

请生成 ${questionCount} 道题目，只返回 JSON 格式，不要包含其他说明文字。`;

  try {
    console.log(`   ⏳ 正在调用 AI API...`);
    const startTime = Date.now();

    const response = await axios.post(
      `${AI_BASE_URL}/chat/completions`,
      {
        model: 'qwen-max',
        messages: [
          { role: 'system', content: '你是一个专业的培训出题专家，擅长根据培训材料生成高质量的测试题目。' },
          { role: 'user', content: prompt }
        ],
        temperature: 0.7,
        max_tokens: 4000
      },
      {
        headers: {
          'Authorization': `Bearer ${AI_API_KEY}`,
          'Content-Type': 'application/json'
        },
        timeout: 120000
      }
    );

    const duration = Date.now() - startTime;
    console.log(`   ✅ AI 调用成功，耗时: ${duration}ms`);

    const aiResponse = response.data.choices[0]?.message?.content;
    if (!aiResponse) {
      console.error(`   ❌ AI 返回内容为空`);
      return null;
    }

    console.log(`   📝 AI 返回内容长度: ${aiResponse.length} 字符`);

    // 解析 JSON
    try {
      // 清理可能的 markdown 代码块标记
      const jsonStr = aiResponse.replace(/```json\n?|\n?```/g, '').trim();
      const parsed = JSON.parse(jsonStr);
      console.log(`   ✅ JSON 解析成功`);
      console.log(`   📊 生成题目数量: ${parsed.questions?.length || 0}`);

      return parsed;
    } catch (parseError: any) {
      console.error(`   ❌ JSON 解析失败:`, parseError.message);
      console.log(`   📝 AI 原始返回内容:`);
      console.log(aiResponse.substring(0, 500));
      return null;
    }
  } catch (error: any) {
    console.error(`   ❌ AI 调用失败:`, error.message);
    if (error.response) {
      console.error(`   状态码: ${error.response.status}`);
      console.error(`   错误详情:`, JSON.stringify(error.response.data, null, 2));
    }
    return null;
  }
}

/**
 * 显示生成的题目
 */
function displayQuestions(questions: any[]) {
  console.log(`\n📋 Step 6: 显示生成的题目`);

  if (!questions || questions.length === 0) {
    console.log(`   ⚠️ 没有生成题目`);
    return;
  }

  questions.forEach((q: any, index: number) => {
    console.log(`\n   --- 题目 ${index + 1} ---`);
    console.log(`   📝 类型: ${q.type}`);
    console.log(`   ❓ 题目: ${q.question}`);
    console.log(`   📋 选项:`);
    if (q.options) {
      Object.entries(q.options).forEach(([key, value]) => {
        console.log(`      ${key}. ${value}`);
      });
    }
    console.log(`   ✅ 正确答案: ${q.correctAnswer}`);
    console.log(`   💡 解析: ${q.explanation?.substring(0, 100)}...`);
  });
}

/**
 * 主测试函数
 */
async function runEndToEndTest() {
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║     端到端测试：从 KS 获取 Chunks 到 AI 生成题目            ║');
  console.log('╚════════════════════════════════════════════════════════════╝');

  // 从命令行参数获取文档 ID 和题目数量
  const documentId = process.argv[2];
  const questionCount = parseInt(process.argv[3]) || 5;

  if (!documentId) {
    console.error('\n❌ 错误: 请提供文档 ID');
    console.log('用法: npx ts-node test-end-to-end.ts <document_id> [question_count]');
    console.log('\n示例:');
    console.log('  npx ts-node test-end-to-end.ts 019d08f5-714f-7434-a070-562f5462bfb8 5');
    process.exit(1);
  }

  console.log(`\n📋 测试参数:`);
  console.log(`   文档 ID: ${documentId}`);
  console.log(`   生成题目数量: ${questionCount}`);
  console.log(`   KS API: ${KS_BASE_URL}`);
  console.log(`   AI API: ${AI_BASE_URL}`);

  const startTime = Date.now();

  // Step 1: 获取文档详情
  const documentData = await getDocumentDetails(documentId);
  if (!documentData) {
    console.error('\n❌ 测试失败: 无法获取文档详情');
    process.exit(1);
  }

  // 检查是否有 active version
  const activeVersionId = documentData.active_version?.id;
  if (!activeVersionId) {
    console.error('\n❌ 测试失败: 文档没有 active version');
    process.exit(1);
  }

  // Step 2: 获取 chunk IDs
  const chunkIds = await getVersionChunkIds(activeVersionId);
  if (chunkIds.length === 0) {
    console.error('\n❌ 测试失败: 没有获取到 chunk IDs');
    process.exit(1);
  }

  // Step 3: 获取 chunk 详情
  const chunks = await getChunksBulk(chunkIds);
  if (chunks.length === 0) {
    console.error('\n❌ 测试失败: 没有获取到 chunk 详情');
    process.exit(1);
  }

  // Step 4: 准备知识内容
  const knowledgeContent = prepareKnowledgeContent(chunks);
  if (!knowledgeContent || knowledgeContent.length < 50) {
    console.error('\n❌ 测试失败: 知识内容不足');
    process.exit(1);
  }

  // Step 5: 调用 AI 生成题目
  const result = await generateQuestionsWithAI(knowledgeContent, questionCount);
  if (!result) {
    console.error('\n❌ 测试失败: AI 生成题目失败');
    process.exit(1);
  }

  // Step 6: 显示生成的题目
  displayQuestions(result.questions);

  // 测试总结
  const totalDuration = Date.now() - startTime;
  console.log('\n╔════════════════════════════════════════════════════════════╗');
  console.log('║                      测试总结                              ║');
  console.log('╚════════════════════════════════════════════════════════════╝');
  console.log(`✅ 文档详情: 成功`);
  console.log(`✅ Chunk IDs: 成功 (${chunkIds.length} 个)`);
  console.log(`✅ Chunk 详情: 成功 (${chunks.length} 个)`);
  console.log(`✅ 知识内容: 成功 (${knowledgeContent.length} 字符)`);
  console.log(`✅ AI 生成题目: 成功 (${result.questions?.length || 0} 道)`);
  console.log(`\n⏱️  总耗时: ${totalDuration}ms (${(totalDuration / 1000).toFixed(2)}秒)`);
  console.log(`\n🎉 端到端测试通过！`);

  process.exit(0);
}

// 运行测试
runEndToEndTest().catch(error => {
  console.error('\n💥 测试执行出错:', error);
  process.exit(1);
});
