# AI学习报告API文档

## 概述

本文档描述了AI学习报告功能的API接口。当用户通过考试后，系统会自动调用AI大模型生成个性化的学习报告，包含考试分析、薄弱知识点、学习建议和学习计划。

## 数据模型

### ExamLearningReport (考试学习报告)

| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID | 报告唯一标识 |
| examResultId | UUID | 关联的考试结果ID |
| userId | UUID | 用户ID |
| examId | UUID | 考试ID |
| reportContent | TEXT | AI生成的完整报告内容（Markdown格式） |
| examAnalysis | JSON | 考试情况分析 |
| learningSuggestions | JSON | 学习建议 |
| weakPoints | JSON | 薄弱知识点列表 |
| strongPoints | JSON | 掌握良好的知识点列表 |
| learningPlan | JSON | 学习计划 |
| aiModel | STRING | 使用的AI模型 |
| aiResponseTime | INTEGER | AI响应时间（毫秒） |
| isGenerated | BOOLEAN | 是否已生成 |
| generatedAt | DATETIME | 生成时间 |

## API端点

### 1. 获取学习报告详情

获取指定考试结果的学习报告。

**请求**

```http
GET /api/exams/learning-reports/:resultId
Authorization: Bearer <token>
```

**参数**

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| resultId | string | 是 | 考试结果ID |

**响应**

```json
{
  "message": "Learning report retrieved successfully",
  "report": {
    "id": "uuid",
    "examResultId": "uuid",
    "reportContent": "# 学习报告\n\n## 考试概况...",
    "examAnalysis": {
      "overallAssessment": "整体评价...",
      "scoreAnalysis": "得分分析...",
      "timeAnalysis": "用时分析...",
      "accuracyAnalysis": "正确率分析..."
    },
    "learningSuggestions": {
      "immediateActions": ["行动1", "行动2"],
      "shortTermGoals": ["目标1", "目标2"],
      "longTermGoals": ["目标1", "目标2"]
    },
    "weakPoints": ["知识点1", "知识点2"],
    "strongPoints": ["知识点1", "知识点2"],
    "learningPlan": {
      "phase1": {
        "duration": "第1周",
        "focus": "重点内容...",
        "tasks": ["任务1", "任务2"]
      },
      "phase2": {
        "duration": "第2周",
        "focus": "重点内容...",
        "tasks": ["任务1", "任务2"]
      },
      "phase3": {
        "duration": "第3-4周",
        "focus": "重点内容...",
        "tasks": ["任务1", "任务2"]
      }
    },
    "generatedAt": "2026-03-10T10:00:00Z",
    "aiModel": "qwen-plus"
  }
}
```

**错误响应**

```json
// 考试未通过
{
  "message": "Learning report is only available for passed exams",
  "code": "EXAM_NOT_PASSED"
}

// 报告未生成
{
  "message": "Learning report not found or not generated yet",
  "code": "REPORT_NOT_READY"
}
```

### 2. 获取用户学习报告列表

获取当前用户的所有学习报告列表。

**请求**

```http
GET /api/exams/learning-reports?page=1&limit=10
Authorization: Bearer <token>
```

**参数**

| 参数 | 类型 | 必填 | 默认值 | 说明 |
|------|------|------|--------|------|
| page | integer | 否 | 1 | 页码 |
| limit | integer | 否 | 10 | 每页数量 |

**响应**

```json
{
  "message": "Learning reports retrieved successfully",
  "reports": [
    {
      "id": "uuid",
      "examId": "uuid",
      "examTitle": "考试标题",
      "isGenerated": true,
      "generatedAt": "2026-03-10T10:00:00Z",
      "weakPoints": ["知识点1", "知识点2"],
      "strongPoints": ["知识点1", "知识点2"]
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 5,
    "totalPages": 1
  }
}
```

## 自动报告生成流程

### 触发条件

当用户提交考试并通过后，系统会自动触发AI学习报告生成：

1. 用户提交考试答案
2. 系统计算成绩并判断是否通过
3. 如果通过，异步调用AI生成学习报告
4. 报告生成后自动保存到数据库

### 报告生成时机

- **异步生成**：报告生成是异步进行的，不会阻塞考试提交响应
- **仅通过时生成**：只有通过考试的用户才会生成学习报告
- **首次通过**：即使多次考试，每次通过后都会生成新的报告

### 报告内容包含

AI生成的学习报告包含以下维度：

1. **考试情况分析**
   - 整体评价
   - 得分分析（与及格线对比、与历史成绩对比）
   - 用时分析（答题节奏评估）
   - 正确率分析（各题型正确率、薄弱环节识别）

2. **知识点分析**
   - 薄弱知识点（3-5个）
   - 掌握良好的知识点（2-4个）

3. **学习建议**
   - 立即行动项（3-5条）
   - 短期目标（1-2周，2-3条）
   - 长期目标（1个月，2-3条）

4. **学习计划**
   - 第一阶段（第1周）
   - 第二阶段（第2周）
   - 第三阶段（第3-4周）

## 数据库迁移

### 执行迁移

```bash
cd backend
node scripts/run-migration.js
```

### 迁移文件

- **文件**: `migrations/001_create_exam_learning_reports.sql`
- **说明**: 创建考试学习报告表及相关索引

## 技术实现

### 使用的AI模型

- **模型**: 阿里云通义千问 (qwen-plus)
- **API**: DashScope API
- **配置**: 温度0.7，最大token 4000

### 数据提交给AI的内容

1. **考试基本信息**
   - 考试名称、得分、及格线
   - 答题用时、总题数、正确率

2. **历史考试记录**
   - 历次考试分数
   - 通过情况
   - 考试时间

3. **错题详情**
   - 题目内容
   - 用户答案与正确答案
   - 题目解析
   - 知识点标签
   - 难度级别

### 提示词设计

提示词包含以下要素：
- 角色设定（资深教育专家和职业规划师）
- 输入数据格式化
- 输出格式要求（JSON）
- 内容质量要求（专业、有针对性）
- 结语中的鼓励性语言要求

## 注意事项

1. **报告生成时间**：AI生成报告需要一定时间（通常5-15秒），前端可以通过轮询或WebSocket获取生成状态
2. **数据隐私**：考试数据仅用于生成学习报告，不会用于其他用途
3. **错误处理**：如果AI生成失败，系统会记录错误日志，但不会影响考试提交流程
4. **存储空间**：报告内容以文本形式存储，注意数据库空间规划

## 前端集成建议

### 展示学习报告

```typescript
// 获取学习报告
const fetchLearningReport = async (resultId: string) => {
  const response = await fetch(`/api/exams/learning-reports/${resultId}`, {
    headers: {
      'Authorization': `Bearer ${token}`
    }
  });
  
  if (response.status === 404) {
    // 报告未生成，显示等待提示
    return { status: 'pending' };
  }
  
  const data = await response.json();
  return data.report;
};

// 渲染Markdown报告
const renderReport = (reportContent: string) => {
  // 使用Markdown渲染器渲染reportContent
};
```

### 报告列表页面

```typescript
// 获取报告列表
const fetchReportList = async (page: number = 1) => {
  const response = await fetch(`/api/exams/learning-reports?page=${page}`, {
    headers: {
      'Authorization': `Bearer ${token}`
    }
  });
  
  const data = await response.json();
  return {
    reports: data.reports,
    pagination: data.pagination
  };
};
```
