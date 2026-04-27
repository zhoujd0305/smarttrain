# Knowledge Stack API 迁移指南

## 迁移概述

本次迁移将系统从旧版 KS API (`ks-api.newbund31.com:18000`) 迁移到新版 KS API (`ks2.newbund31.com:58000`)。

## 关键变更

### 1. API 基础 URL
- **旧版**: `https://ks-api.newbund31.com:18000`
- **新版**: `https://ks2.newbund31.com:58000`

### 2. 认证方式
- **旧版**: `sk-tenant-...` 格式的 API Key
- **新版**: `sk-user-...` 格式的 API Key
- **当前使用的 API Key**: `sk-user-23afc3391038e0e68abeb4ee776df2c044f81c053164160988427c64c071e1fb`

### 3. API 路径结构
- **旧版**: `/api/v1/tenant/{tenant_id}/...`
- **新版**: `/v1/...` (不再需要在路径中携带 tenant_id)

### 4. 文件夹标识
- **旧版**: 使用 `folder_id` (UUID 格式)
- **新版**: 使用 `path_part_id` (UUID 格式)
- **培训课程文件夹 Path Part ID**: `019ce501-95ac-72af-a7f1-5f5f686e5c51`

### 5. 文档上传
- **旧版**:
  - 端点: `POST /api/v1/tenant/{tenant_id}/folders/{folder_id}/documents/ingest`
  - 文件字段: `input_file`
  - 返回: `job_id`
- **新版**:
  - 端点: `POST /v1/documents/ingest`
  - 文件字段: `file`
  - 表单字段: `path_part_id` (替代 URL 中的 folder_id)
  - 返回: `document_id` 和 `workflow_id`

### 6. 搜索功能
- **旧版**:
  - 端点: `POST /api/v1/tenant/{tenant_id}/search/chunks`
  - 支持 `hybrid` 模式
  - `top_k` 默认 10，最大 100
  - 使用 `folder_ids` 过滤
- **新版**:
  - 端点: `POST /v1/chunks/search`
  - 不支持 `hybrid` 模式，改为 `dense_only` (语义) 或 `full_text` (全文)
  - `top_k` 默认 5，最大 50
  - 使用 `parent_path_ids` 过滤 (需要 path_part_id)
  - `score_threshold` 默认 0.3 (旧版为 0.7)

### 7. 文件夹操作
- **旧版**: `GET /api/v1/tenant/{tenant_id}/folders/contents?folder_id={folder_id}`
- **新版**: `GET /v1/folders/{folder_id}/contents`

### 8. 创建子文件夹
- **旧版**:
  - 使用 `parent_id` (folder_id)
  - 返回 `id` (folder_id)
- **新版**:
  - 使用 `parent_path_part_id` (path_part_id)
  - 返回 `path_part_id`

## 数据迁移说明

### 现有数据影响

1. **File 表中的 `ksDocumentId`**:
   - 旧版存储的是 `job_id`
   - 新版使用 `document_id`
   - **重要**: 旧版的 `job_id` 无法直接映射到新版的 `document_id`
   - **建议**: 新上传的文档将使用新的 `document_id`，旧文档需要重新上传或保持原样

2. **Course 表中的 `ksFolderId`**:
   - 旧版存储的是 `folder_id`
   - 新版使用 `path_part_id`
   - **重要**: 需要更新现有课程的 `ksFolderId` 为对应的 `path_part_id`

### 迁移步骤

1. **代码更新** (已完成):
   - ✅ 更新后端 `KnowledgeStackService.ts`
   - ✅ 更新前端 `knowledgeStackService.ts`
   - ✅ 更新 API URL 和认证信息

2. **数据库迁移** (需要执行):
   ```sql
   -- 注意: 由于旧版 folder_id 无法直接映射到新版 path_part_id
   -- 建议先清空现有 ksFolderId，让系统自动创建新的文件夹
   
   -- 备份现有数据
   CREATE TABLE courses_backup AS SELECT * FROM courses;
   CREATE TABLE files_backup AS SELECT * FROM files;
   
   -- 清空 ksFolderId，让系统自动创建
   UPDATE courses SET ks_folder_id = NULL;
   
   -- 清空 ksDocumentId，新上传的文档将使用新格式
   UPDATE files SET ks_document_id = NULL;
   ```

3. **测试验证**:
   - 创建新课程，验证文件夹创建和文档上传
   - 验证搜索功能
   - 验证文档删除功能

## 代码变更详情

### 后端变更 (`backend/src/services/KnowledgeStackService.ts`)

1. 更新基础 URL 和 API Key
2. 添加培训课程文件夹的 `path_part_id` 常量
3. 更新 `searchChunks` 方法:
   - 使用 `full_text` 搜索类型
   - `top_k` 最大值改为 50
   - 使用 `parent_path_ids` 替代 `folder_ids`
4. 更新 `createSubfolder` 方法:
   - 使用 `parent_path_part_id` 替代 `parent_id`
   - 返回 `path_part_id` 替代 `id`
5. 更新 `uploadDocument` 方法:
   - 使用 `file` 字段替代 `input_file`
   - 使用 `path_part_id` 表单字段
   - 返回 `document_id` 替代 `job_id`
6. 更新 `checkJobStatus` 方法:
   - 新版中文档立即可用，无需等待
7. 更新 `listFolderContents` 方法:
   - 使用新版端点 `/v1/folders/{folder_id}/contents`
8. 更新 `getAllChunksForDocument` 方法:
   - 使用搜索 API 获取文档的 chunks

### 前端变更 (`src/services/knowledgeStackService.ts`)

1. 更新基础 URL 和 API Key
2. 添加培训课程文件夹的 `path_part_id` 常量
3. 更新所有方法以适配新版 API 响应格式

## 注意事项

1. **兼容性问题**:
   - 旧版的 `job_id` 无法在新版中使用
   - 旧版的 `folder_id` 无法直接映射到新版的 `path_part_id`
   - 建议在迁移后重新上传所有文档

2. **搜索功能变化**:
   - 不再支持 `hybrid` 模式
   - 使用 `full_text` 进行全文搜索
   - `top_k` 最大值从 100 降低到 50

3. **文档状态**:
   - 新版中文档上传后立即可用，无需等待 job 完成

4. **错误处理**:
   - 新版 API 的错误响应格式可能不同，需要更新错误处理逻辑

## 回滚计划

如果需要回滚到旧版 API:

1. 恢复代码到迁移前的版本
2. 恢复数据库备份
3. 更新配置文件中的 API URL 和 API Key

## 测试清单

- [ ] 创建新课程，验证文件夹自动创建
- [ ] 上传文档到课程文件夹
- [ ] 搜索文档内容
- [ ] 获取文档 chunks
- [ ] 删除文档
- [ ] 删除课程时同时删除文件夹和文档
- [ ] 验证前端文档选择器正常工作
