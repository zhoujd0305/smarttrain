/**
 * AI出题功能 - Chunks获取测试脚本
 * 
 * 测试内容：
 * 1. 测试后端 KnowledgeStackService.getAllChunksForDocument 方法
 * 2. 测试后端 API 端点 /files/ks/documents/:documentId/chunks
 * 3. 测试文件夹内容获取（带 folderName 参数）
 * 4. 测试完整出题流程中的 chunks 获取
 */

import axios from 'axios';
import knowledgeStackService from '../src/services/KnowledgeStackService';

// 测试配置
const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3000/api';
const TEST_DOCUMENT_ID = process.env.TEST_DOCUMENT_ID || ''; // 需要设置测试文档ID
const TEST_FOLDER_ID = process.env.TEST_FOLDER_ID || ''; // 需要设置测试文件夹ID
const TEST_FOLDER_NAME = process.env.TEST_FOLDER_NAME || ''; // 需要设置测试文件夹名称

// 颜色输出
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function log(message: string, color: keyof typeof colors = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSection(title: string) {
  console.log('\n' + '='.repeat(60));
  log(title, 'cyan');
  console.log('='.repeat(60) + '\n');
}

// 测试 1: 直接测试 KnowledgeStackService.getAllChunksForDocument
async function testGetAllChunksForDocument() {
  logSection('测试 1: KnowledgeStackService.getAllChunksForDocument');

  if (!TEST_DOCUMENT_ID) {
    log('⚠️  未设置 TEST_DOCUMENT_ID 环境变量，跳过此测试', 'yellow');
    log('   请设置: export TEST_DOCUMENT_ID=your_document_id', 'yellow');
    return false;
  }

  try {
    log(`📄 测试文档 ID: ${TEST_DOCUMENT_ID}`, 'blue');
    
    const startTime = Date.now();
    const chunks = await knowledgeStackService.getAllChunksForDocument(TEST_DOCUMENT_ID);
    const duration = Date.now() - startTime;

    log(`✅ 成功获取 chunks`, 'green');
    log(`   数量: ${chunks.length}`, 'green');
    log(`   耗时: ${duration}ms`, 'green');

    if (chunks.length > 0) {
      log(`\n📋 第一个 chunk 示例:`, 'blue');
      const firstChunk = chunks[0];
      log(`   ID: ${firstChunk.id}`, 'reset');
      log(`   Type: ${firstChunk.chunk_type}`, 'reset');
      log(`   Content length: ${firstChunk.content?.length || 0} 字符`, 'reset');
      log(`   Content preview: ${firstChunk.content?.substring(0, 100)}...`, 'reset');

      // 统计 chunk 类型
      const typeStats = chunks.reduce((acc: any, chunk: any) => {
        acc[chunk.chunk_type] = (acc[chunk.chunk_type] || 0) + 1;
        return acc;
      }, {});
      
      log(`\n📊 Chunk 类型统计:`, 'blue');
      Object.entries(typeStats).forEach(([type, count]) => {
        log(`   ${type}: ${count}`, 'reset');
      });
    }

    return chunks.length > 0;
  } catch (error: any) {
    log(`❌ 测试失败: ${error.message}`, 'red');
    if (error.response) {
      log(`   Response status: ${error.response.status}`, 'red');
      log(`   Response data: ${JSON.stringify(error.response.data)}`, 'red');
    }
    return false;
  }
}

// 测试 2: 测试后端 API 端点
async function testAPIEndpoint() {
  logSection('测试 2: API 端点 /files/ks/documents/:documentId/chunks');

  if (!TEST_DOCUMENT_ID) {
    log('⚠️  未设置 TEST_DOCUMENT_ID 环境变量，跳过此测试', 'yellow');
    return false;
  }

  try {
    log(`📄 测试文档 ID: ${TEST_DOCUMENT_ID}`, 'blue');
    log(`🌐 API URL: ${API_BASE_URL}/files/ks/documents/${TEST_DOCUMENT_ID}/chunks`, 'blue');

    const startTime = Date.now();
    const response = await axios.get(
      `${API_BASE_URL}/files/ks/documents/${TEST_DOCUMENT_ID}/chunks`,
      {
        headers: {
          'Authorization': `Bearer ${process.env.TEST_TOKEN || ''}`
        },
        timeout: 30000
      }
    );
    const duration = Date.now() - startTime;

    log(`✅ API 调用成功`, 'green');
    log(`   状态码: ${response.status}`, 'green');
    log(`   耗时: ${duration}ms`, 'green');

    const chunks = response.data?.data || [];
    log(`   返回 chunks 数量: ${chunks.length}`, 'green');

    if (chunks.length > 0) {
      log(`\n📋 第一个 chunk 示例:`, 'blue');
      const firstChunk = chunks[0];
      log(`   ID: ${firstChunk.id}`, 'reset');
      log(`   Type: ${firstChunk.chunk_type}`, 'reset');
    }

    return chunks.length > 0;
  } catch (error: any) {
    log(`❌ API 测试失败: ${error.message}`, 'red');
    if (error.response) {
      log(`   Response status: ${error.response.status}`, 'red');
      log(`   Response data: ${JSON.stringify(error.response.data)}`, 'red');
    }
    return false;
  }
}

// 测试 3: 测试文件夹内容获取（带 folderName 参数）
async function testFolderContentsWithName() {
  logSection('测试 3: 文件夹内容获取（带 folderName 参数）');

  if (!TEST_FOLDER_ID) {
    log('⚠️  未设置 TEST_FOLDER_ID 环境变量，跳过此测试', 'yellow');
    log('   请设置: export TEST_FOLDER_ID=your_folder_id', 'yellow');
    return false;
  }

  try {
    log(`📁 测试文件夹 ID: ${TEST_FOLDER_ID}`, 'blue');
    log(`📁 测试文件夹名称: ${TEST_FOLDER_NAME || '(未提供)'}`, 'blue');

    // 测试不带 folderName
    log(`\n🔍 测试 3a: 不带 folderName 参数`, 'yellow');
    const startTime1 = Date.now();
    const contentsWithoutName = await knowledgeStackService.listFolderContents(TEST_FOLDER_ID);
    const duration1 = Date.now() - startTime1;
    
    const itemsWithoutName = contentsWithoutName?.items || [];
    log(`   找到 ${itemsWithoutName.length} 个 items`, 'reset');
    log(`   耗时: ${duration1}ms`, 'reset');

    // 测试带 folderName
    if (TEST_FOLDER_NAME) {
      log(`\n🔍 测试 3b: 带 folderName 参数`, 'yellow');
      const startTime2 = Date.now();
      const contentsWithName = await knowledgeStackService.listFolderContents(
        TEST_FOLDER_ID,
        undefined,
        TEST_FOLDER_NAME
      );
      const duration2 = Date.now() - startTime2;
      
      const itemsWithName = contentsWithName?.items || [];
      log(`   找到 ${itemsWithName.length} 个 items`, 'reset');
      log(`   耗时: ${duration2}ms`, 'reset');

      // 比较结果
      if (itemsWithName.length > 0) {
        log(`\n✅ 使用 folderName 参数成功获取到内容`, 'green');
        
        // 显示文档列表
        const documents = itemsWithName.filter((item: any) => 
          item.part_type === 'DOCUMENT' || item.type === 'DOCUMENT'
        );
        log(`\n📄 找到 ${documents.length} 个文档:`, 'blue');
        documents.slice(0, 5).forEach((doc: any, index: number) => {
          log(`   ${index + 1}. ${doc.name || doc.title} (ID: ${doc.id})`, 'reset');
        });
        if (documents.length > 5) {
          log(`   ... 还有 ${documents.length - 5} 个文档`, 'reset');
        }

        return documents.length > 0;
      }
    }

    return itemsWithoutName.length > 0;
  } catch (error: any) {
    log(`❌ 文件夹内容测试失败: ${error.message}`, 'red');
    return false;
  }
}

// 测试 4: 模拟完整出题流程中的 chunks 获取
async function testFullQuestionGenerationFlow() {
  logSection('测试 4: 模拟完整出题流程');

  if (!TEST_FOLDER_ID) {
    log('⚠️  未设置 TEST_FOLDER_ID 环境变量，跳过此测试', 'yellow');
    return false;
  }

  try {
    log('🔄 步骤 1: 获取文件夹内容', 'blue');
    const folderContents = await knowledgeStackService.listFolderContents(
      TEST_FOLDER_ID,
      undefined,
      TEST_FOLDER_NAME
    );
    
    const items = folderContents?.items || [];
    const documents = items.filter((item: any) => 
      item.part_type === 'DOCUMENT' || item.type === 'DOCUMENT'
    );
    
    log(`   找到 ${documents.length} 个文档`, 'reset');

    if (documents.length === 0) {
      log('⚠️  没有找到文档，无法继续测试', 'yellow');
      return false;
    }

    // 选择前3个文档进行测试
    const testDocuments = documents.slice(0, 3);
    log(`\n🔄 步骤 2: 获取每个文档的 chunks`, 'blue');
    
    let totalChunks = 0;
    const results = [];

    for (const doc of testDocuments) {
      log(`\n   📄 处理文档: ${doc.name || doc.title}`, 'reset');
      log(`      ID: ${doc.id}`, 'reset');
      
      try {
        const startTime = Date.now();
        const chunks = await knowledgeStackService.getAllChunksForDocument(doc.id);
        const duration = Date.now() - startTime;
        
        totalChunks += chunks.length;
        results.push({
          documentId: doc.id,
          documentName: doc.name || doc.title,
          chunkCount: chunks.length,
          duration,
          success: chunks.length > 0
        });

        if (chunks.length > 0) {
          log(`      ✅ 成功获取 ${chunks.length} 个 chunks (${duration}ms)`, 'green');
        } else {
          log(`      ⚠️  未获取到 chunks (${duration}ms)`, 'yellow');
        }
      } catch (error: any) {
        results.push({
          documentId: doc.id,
          documentName: doc.name || doc.title,
          chunkCount: 0,
          duration: 0,
          success: false,
          error: error.message
        });
        log(`      ❌ 获取失败: ${error.message}`, 'red');
      }
    }

    // 汇总结果
    log(`\n📊 测试结果汇总:`, 'cyan');
    log(`   测试文档数: ${results.length}`, 'reset');
    log(`   成功: ${results.filter(r => r.success).length}`, 'reset');
    log(`   失败: ${results.filter(r => !r.success).length}`, 'reset');
    log(`   总 chunks 数: ${totalChunks}`, 'reset');
    log(`   平均每个文档: ${Math.round(totalChunks / results.length)} 个 chunks`, 'reset');

    return results.some(r => r.success);
  } catch (error: any) {
    log(`❌ 完整流程测试失败: ${error.message}`, 'red');
    return false;
  }
}

// 主函数
async function main() {
  log('🚀 AI出题功能 - Chunks获取测试', 'cyan');
  log(`⏰ 开始时间: ${new Date().toLocaleString()}`, 'reset');
  log(`🔧 API Base URL: ${API_BASE_URL}`, 'reset');

  const results = {
    test1: false,
    test2: false,
    test3: false,
    test4: false
  };

  // 运行所有测试
  results.test1 = await testGetAllChunksForDocument();
  results.test2 = await testAPIEndpoint();
  results.test3 = await testFolderContentsWithName();
  results.test4 = await testFullQuestionGenerationFlow();

  // 最终报告
  logSection('最终测试报告');
  
  const allTests = [
    { name: 'KnowledgeStackService.getAllChunksForDocument', result: results.test1 },
    { name: 'API 端点 /files/ks/documents/:documentId/chunks', result: results.test2 },
    { name: '文件夹内容获取（带 folderName）', result: results.test3 },
    { name: '完整出题流程', result: results.test4 }
  ];

  allTests.forEach((test, index) => {
    const status = test.result ? '✅ 通过' : '❌ 失败/跳过';
    const color = test.result ? 'green' : 'red';
    log(`测试 ${index + 1}: ${test.name} - ${status}`, color);
  });

  const passedCount = Object.values(results).filter(r => r).length;
  const totalCount = Object.values(results).length;
  
  log(`\n总计: ${passedCount}/${totalCount} 个测试通过`, passedCount === totalCount ? 'green' : 'yellow');

  // 结论
  logSection('结论');
  if (results.test1 && results.test4) {
    log('✅ AI出题功能可以正确获取到 chunks！', 'green');
    log('   核心功能测试通过，系统可以正常工作。', 'green');
  } else if (results.test1) {
    log('⚠️  基础 chunks 获取功能正常，但完整流程有问题', 'yellow');
    log('   请检查文件夹和文档配置。', 'yellow');
  } else {
    log('❌ Chunks 获取功能存在问题', 'red');
    log('   请检查:', 'red');
    log('   1. KS2 API 配置是否正确', 'red');
    log('   2. 测试文档 ID 是否有效', 'red');
    log('   3. 网络连接是否正常', 'red');
  }

  log(`\n⏰ 结束时间: ${new Date().toLocaleString()}`, 'reset');
}

// 运行测试
main().catch(error => {
  console.error('测试脚本执行失败:', error);
  process.exit(1);
});
