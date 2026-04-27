# 学习报告功能测试指南

## 概述

本文档提供了学习报告功能的完整测试指南，包括功能验证、问题排查和优化验证。

## 系统架构

```
考试提交 → 异步触发报告生成 → AI服务调用 → 报告保存 → 前端展示
                ↓
         重试机制(最多3次)
                ↓
         指数退避(2s, 4s, 8s)
```

## 环境准备

### 1. 配置环境变量

确保 `backend/.env` 文件中包含以下配置：

```bash
# AI服务配置（必需）
ALIYUN_API_KEY=your_aliyun_api_key_here

# 其他配置
DEEPSEEK_API_KEY=your_deepseek_api_key_here
GEMINI_API_KEY=your_gemini_api_key_here
```

### 2. 获取阿里云API Key

1. 访问 [阿里云DashScope](https://dashscope.aliyun.com/)
2. 创建API Key
3. 确保账户有余额或免费额度

### 3. 启动服务

```bash
# 启动后端服务
cd /mnt/data/smarttrain-260122-v1.2/backend
npm run dev

# 启动前端服务
cd /mnt/data/smarttrain-260122-v1.2
npm run dev
```

## 测试步骤

### 测试1: 运行自动化测试脚本

```bash
cd /mnt/data/smarttrain-260122-v1.2/backend
node tests/learning-report/test-report-retry.js
```

预期输出：
- ✅ environment: 通过（ALIYUN_API_KEY已配置）
- ✅ backend: 通过（后端服务运行正常）
- ✅ api: 通过（API端点可访问）
- ✅ retryLogic: 通过（重试逻辑正常）
- ✅ database: 通过（数据库连接正常）

### 测试2: 完整流程测试

#### 2.1 创建测试数据

```bash
# 使用SQL脚本创建测试数据
cd /mnt/data/smarttrain-260122-v1.2/backend/tests
psql -d smarttrain -f create-test-data.sql
```

#### 2.2 登录测试用户

使用以下凭据登录：
- 邮箱：测试用户的邮箱（需要查询数据库获取）
- 密码：对应的密码

#### 2.3 进入考试中心

1. 打开浏览器开发者工具（F12）
2. 切换到 Console 标签
3. 导航到考试中心页面

#### 2.4 查看历史考试

1. 点击"历史成绩"标签
2. 找到"测试考试 - 学习报告功能验证"
3. 点击进入详情

#### 2.5 验证学习报告

在考试详情页面，应该能看到：
- 考试分数：80分
- 及格状态：已通过
- AI学习报告区域显示：
  - 考试分析
  - 薄弱知识点（测试知识点4）
  - 掌握良好的知识点（测试知识点1、2、3、5）
  - 学习建议
  - 学习计划

### 测试3: 验证重试机制

#### 场景1: 报告正在生成中

1. 提交考试后立即查看详情
2. 预期看到：
   - 蓝色提示框显示"学习报告生成中"
   - 加载动画
   - 文字提示"AI正在根据您的考试表现生成个性化学习报告..."
   - 说明"页面将自动刷新，无需手动操作"

3. 5秒后页面应自动刷新获取报告

#### 场景2: 报告生成失败

1. 临时禁用AI服务（修改API Key为无效值）
2. 提交考试
3. 查看详情
4. 预期看到：
   - 红色提示框显示"学习报告生成失败"
   - 说明"抱歉，学习报告生成过程中遇到问题..."
   - "重新加载"按钮

5. 恢复API Key后，点击"重新加载"按钮应能获取报告

### 测试4: API端点测试

#### 使用 curl 测试

```bash
# 1. 登录获取 token
curl -X POST http://localhost:3001/api/users/login \
  -H "Content-Type: application/json" \
  -d '{"email": "user@example.com", "password": "password"}'

# 2. 获取学习报告（使用上一步获取的 token）
curl -X GET http://localhost:3001/api/exams/learning-reports/b51bbf98-e3e9-4412-978f-93052fd64130 \
  -H "Authorization: Bearer YOUR_TOKEN_HERE"
```

#### 使用 Node.js 测试脚本

```bash
cd /mnt/data/smarttrain-260122-v1.2/backend/tests
node test-learning-report-api.js
```

## 错误代码说明

| 错误代码 | HTTP状态码 | 说明 | 前端展示 |
|---------|-----------|------|---------|
| REPORT_GENERATING | 202 | 报告正在生成中 | 蓝色提示框，带加载动画，自动重试 |
| REPORT_NOT_READY | 404 | 报告尚未准备好 | 蓝色提示框，提示稍后查看 |
| REPORT_GENERATION_FAILED | 500 | 报告生成失败 | 红色提示框，带重新加载按钮 |
| EXAM_NOT_PASSED | 403 | 考试未通过 | 灰色提示框 |
| FAILED_TO_LOAD | 500 | 加载失败 | 红色提示框 |

## 日志分析

### 后端日志

```bash
pm2 logs smarttrain-backend
```

查找包含以下关键字的日志：
- `[LearningReportService]` - 学习报告服务日志
- `[ExamController] getLearningReport` - 获取报告API日志
- `[ExamController] generateLearningReportAsync` - 生成报告日志
- `AI API call attempt` - AI调用重试日志

### 前端日志

浏览器控制台中查找：
- `[ExamCenter]` 开头的日志
- `[ExamCenter] fetchLearningReport` - 获取报告日志
- `[ExamCenter] Error code` - 错误代码日志

## 常见问题排查

### 问题1: "ALIYUN_API_KEY is not configured"

**症状**: 后端日志显示API Key未配置

**解决方案**:
1. 检查 `.env` 文件是否存在
2. 确认 `ALIYUN_API_KEY` 已正确设置
3. 重启后端服务

### 问题2: "AI API call failed"

**症状**: AI服务调用失败，重试后仍失败

**解决方案**:
1. 检查API Key是否有效
2. 检查阿里云账户余额
3. 检查网络连接
4. 查看阿里云DashScope服务状态

### 问题3: 报告一直显示"生成中"

**症状**: 报告长时间显示生成中状态

**排查步骤**:
1. 检查后端日志是否有错误
2. 检查数据库中报告状态：
   ```sql
   SELECT exam_result_id, is_generated, report_content 
   FROM exam_learning_reports 
   WHERE exam_result_id = 'your-result-id';
   ```
3. 如果 `report_content` 以"生成失败:"开头，说明生成失败

### 问题4: 前端不显示学习报告

**症状**: 考试通过后前端不显示学习报告区域

**排查步骤**:
1. 检查浏览器控制台是否有错误
2. 检查考试结果是否正确返回
3. 检查 `fetchLearningReport` 是否被调用
4. 检查API响应状态码

## 性能指标

### 正常情况

- 报告生成时间：10-30秒
- API响应时间：< 500ms
- 前端自动重试间隔：5秒

### 异常情况

- 重试次数：最多3次
- 重试间隔：2秒 → 4秒 → 8秒（指数退避）
- 最大延迟：30秒

## 优化记录

### 已完成的优化

1. ✅ 实现了AI服务调用的自动重试机制
2. ✅ 添加了指数退避策略
3. ✅ 改进了错误处理和状态管理
4. ✅ 优化了前端用户体验，添加了友好提示
5. ✅ 实现了前端自动重试机制
6. ✅ 添加了详细的日志记录

### 配置优化

1. 移除了硬编码的API Key
2. 添加了环境变量验证
3. 创建了 `.env.example` 模板文件

## 联系支持

如果遇到无法解决的问题，请收集以下信息后联系开发团队：

1. 后端日志（包含 `[LearningReportService]` 的日志）
2. 前端控制台日志
3. 数据库中相关记录的状态
4. 环境变量配置（脱敏后）
