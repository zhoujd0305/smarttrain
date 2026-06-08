# AI出题功能 - Chunks获取测试脚本使用说明

## 测试脚本说明

`testAIQuestionChunks.ts` 用于测试 AI 出题功能中 chunks 获取的各个关键环节。

## 测试内容

1. **测试 1**: 直接测试 `KnowledgeStackService.getAllChunksForDocument` 方法
2. **测试 2**: 测试后端 API 端点 `/files/ks/documents/:documentId/chunks`
3. **测试 3**: 测试文件夹内容获取（带 `folderName` 参数优化）
4. **测试 4**: 模拟完整出题流程中的 chunks 获取

## 使用方法

### 1. 设置环境变量

```bash
# 必需：KS API 配置（如果不在代码中硬编码）
export KS_BASE_URL="https://ks2.newbund31.com:58000"
export KS_API_KEY="your_api_key"

# 可选：后端 API 地址（如果测试 API 端点）
export API_BASE_URL="http://localhost:3000/api"
export TEST_TOKEN="your_jwt_token"

# 测试数据（需要根据实际情况设置）
export TEST_DOCUMENT_ID="your_test_document_id"
export TEST_FOLDER_ID="your_test_folder_id"
export TEST_FOLDER_NAME="your_test_folder_name"
```

### 2. 运行测试

```bash
# 进入后端目录
cd /mnt/data/smarttrain-260122-v1.2/backend

# 使用 ts-node 运行测试
npx ts-node scripts/testAIQuestionChunks.ts
```

### 3. 获取测试数据

如果你不知道测试用的文档 ID 或文件夹 ID，可以先运行以下脚本获取：

```bash
# 进入后端目录
cd /mnt/data/smarttrain-260122-v1.2/backend

# 运行测试脚本查看可用文件夹
npx ts-node -e "
import knowledgeStackService from './src/services/KnowledgeStackService';

async function listFolders() {
  const trainingId = knowledgeStackService.getTrainingCoursePathPartId();
  console.log('Training Course Folder ID:', trainingId);
  
  const contents = await knowledgeStackService.listFolderContents(trainingId);
  console.log('\\nFolders:');
  contents.items?.forEach((item: any) => {
    if (item.part_type === 'FOLDER') {
      console.log(\`  - Name: \${item.name}\`);
      console.log(\`    Path Part ID: \${item.path_part_id}\`);
      console.log(\`    ID: \${item.id}\`);
    }
  });
}

listFolders();
"
```

## 预期输出

测试通过时，你会看到类似以下的输出：

```
🚀 AI出题功能 - Chunks获取测试
⏰ 开始时间: 2026/1/15 10:30:00
🔧 API Base URL: http://localhost:3000/api

============================================================
测试 1: KnowledgeStackService.getAllChunksForDocument
============================================================

📄 测试文档 ID: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
✅ 成功获取 chunks
   数量: 15
   耗时: 1200ms

📋 第一个 chunk 示例:
   ID: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
   Type: TEXT
   Content length: 1250 字符
   Content preview: 这是一段测试文本内容...

📊 Chunk 类型统计:
   TEXT: 12
   TABLE: 3

============================================================
最终测试报告
============================================================

测试 1: KnowledgeStackService.getAllChunksForDocument - ✅ 通过
测试 2: API 端点 /files/ks/documents/:documentId/chunks - ✅ 通过
测试 3: 文件夹内容获取（带 folderName） - ✅ 通过
测试 4: 完整出题流程 - ✅ 通过

总计: 4/4 个测试通过

============================================================
结论
============================================================

✅ AI出题功能可以正确获取到 chunks！
   核心功能测试通过，系统可以正常工作。
```

## 常见问题

### 1. 测试失败，提示 "未设置 TEST_DOCUMENT_ID"

需要先获取一个有效的文档 ID。可以通过以下方式：
- 在前端上传文档后查看网络请求的响应
- 直接查询数据库获取 `ksDocumentId`
- 使用 KS API 搜索文档

### 2. API 端点测试返回 401

需要设置有效的 JWT Token：
```bash
export TEST_TOKEN="your_valid_jwt_token"
```

### 3. KS API 连接失败

检查环境变量：
```bash
export KS_BASE_URL="https://ks2.newbund31.com:58000"
export KS_API_KEY="your_api_key"
```

### 4. 文件夹内容为空

确保：
- `TEST_FOLDER_ID` 是正确的 `path_part_id`
- `TEST_FOLDER_NAME` 与文件夹名称完全匹配
- 文件夹中确实有文档

## 调试技巧

1. **查看详细日志**: 脚本已经包含详细的日志输出，可以查看每个步骤的执行情况
2. **单独测试某个功能**: 可以注释掉 `main()` 函数中不需要的测试
3. **增加超时时间**: 如果网络较慢，可以修改脚本中的 `timeout` 值

## 相关文件

- 测试脚本: `/mnt/data/smarttrain-260122-v1.2/backend/scripts/testAIQuestionChunks.ts`
- KS 服务: `/mnt/data/smarttrain-260122-v1.2/backend/src/services/KnowledgeStackService.ts`
- 文件控制器: `/mnt/data/smarttrain-260122-v1.2/backend/src/controllers/file-controller.ts`
- 文件路由: `/mnt/data/smarttrain-260122-v1.2/backend/src/routes/fileRoutes.ts`
