# 手动上传考卷功能开发 Spec

## 一、功能概述

在考试管理抽屉中新增"手动上传考卷"模块，与现有"在线配置考卷"并列。管理员上传 PDF 考卷后配置答题卡，学员考试时在线查看 PDF 并填写答题卡作答。

---

## 二、核心决策（已确认）

| 问题 | 决策 |
|------|------|
| 简答题判分 | 必须人工判分，发布时检测并提醒 |
| 成绩审核粒度 | 按学员维度逐人审核，支持批量审核和一键审核所有 |
| PDF 预览方式 | 优先 PDF.js 精细渲染，fallback 到 iframe |
| 题号对应 | 建议管理员按 PDF 题号配置答题卡，不强制校验 |

---

## 三、数据模型变更

### 3.1 `exams` 表（新增字段）

```sql
ALTER TABLE exams ADD COLUMN exam_paper_type VARCHAR(20) DEFAULT 'online';
-- 'online' | 'manual_upload'

ALTER TABLE exams ADD COLUMN pdf_url VARCHAR(500) DEFAULT NULL;
-- 上传的 PDF 文件地址

ALTER TABLE exams ADD COLUMN score_release_mode VARCHAR(20) DEFAULT 'immediate';
-- 'immediate' | 'manual_review'

ALTER TABLE exams ADD COLUMN score_review_status VARCHAR(20) DEFAULT NULL;
-- 'pending' | 'approved' | 'rejected' | null
-- 仅在 manual_review 模式下有意义
```

### 3.2 `exam_results` 表（新增字段）

```sql
ALTER TABLE exam_results ADD COLUMN review_status VARCHAR(20) DEFAULT NULL;
-- 'pending' | 'approved' | 'rejected' | null
-- 单个学员的成绩审核状态

ALTER TABLE exam_results ADD COLUMN reviewed_by UUID DEFAULT NULL;
-- 审核人ID

ALTER TABLE exam_results ADD COLUMN reviewed_at TIMESTAMP DEFAULT NULL;
-- 审核时间

ALTER TABLE exam_results ADD COLUMN review_comment TEXT DEFAULT NULL;
-- 审核备注/评语

ALTER TABLE exam_results ADD COLUMN manual_score FLOAT DEFAULT NULL;
-- 人工判分后的最终分数（覆盖自动计算的 score）
```

### 3.3 题型扩展

新增简答题类型：
- 前端类型: `short_answer`
- 后端类型: `short_answer`

---

## 四、API 设计

### 4.1 考试创建/更新

**POST** `/api/exams` 和 **PUT** `/api/exams/:id`

新增接收字段：
```json
{
  "examPaperType": "manual_upload",
  "pdfUrl": "/uploads/exam-papers/xxx.pdf",
  "scoreReleaseMode": "manual_review",
  // ... 其他现有字段
}
```

后端校验逻辑：
- `examPaperType === 'manual_upload'` 时，`pdfUrl` 必填
- 若答题卡中包含 `short_answer` 题型，强制 `scoreReleaseMode` 为 `manual_review`
- 若 `examPaperType === 'online'`，忽略 `pdfUrl`

### 4.2 PDF 上传

**POST** `/api/exams/upload-pdf`

- 使用现有 Multer 上传中间件
- 文件存入 `uploads/exam-papers/`
- 限制：仅 PDF，最大 50MB
- 返回：`{ url: "/uploads/exam-papers/xxx.pdf" }`

### 4.3 学员开始考试

**POST** `/api/exams/:id/start`

返回值增加：
```json
{
  "examPaperType": "manual_upload",
  "pdfUrl": "/uploads/exam-papers/xxx.pdf",
  // ... 其他现有字段
}
```

### 4.4 学员提交考试

**POST** `/api/exams/:id/submit`

提交逻辑变更：
- `scoreReleaseMode === 'immediate'`：现有逻辑不变，成绩立即生效
- `scoreReleaseMode === 'manual_review'`：
  - 自动判分部分（选择、判断、填空）照常计算
  - 简答题得分为 0（或未评分状态）
  - `exam_results.review_status` 设为 `pending`
  - 总成绩标记为"待审核"，学员端显示"成绩审核中"

### 4.5 成绩审核 API（新增）

**GET** `/api/exams/:id/pending-reviews`
返回该考试下所有待审核的 exam_results 列表。

**POST** `/api/exams/:id/review-scores`
批量审核成绩：
```json
{
  "reviews": [
    {
      "resultId": "uuid",
      "status": "approved",
      "manualScore": 85,
      "comment": "简答题回答准确"
    }
  ]
}
```

**POST** `/api/exams/:id/review-all`
一键审核所有待审核成绩：
```json
{
  "status": "approved",
  "comment": "批量审核通过"
}
```

**GET** `/api/exams/:id/reviewed-scores`
返回已审核的 exam_results 列表。

---

## 五、前端页面改动

### 5.1 TaskExamCreation.tsx（考试创建/编辑）

UI 结构调整：

```
Step 1: 考试基本信息（现有字段）
  └── 新增：成绩发布方式（Radio）
        ├── 考试完成后直接发布成绩
        └── 管理员审核后发布成绩

Step 2: 出题方式选择（新增）
  ├── Tab 1: 在线配置考卷（现有逻辑全部保留）
  │     ├── AI 智能出题
  │     ├── 从题库抽取
  │     └── 手动添加题目
  └── Tab 2: 手动上传考卷（新增）
        ├── PDF 上传区域
        │     ├── 拖拽/点击上传
        │     └── PDF 预览
        └── 答题卡配置面板
              ├── 添加题目按钮
              ├── 题目列表（可排序）
              │     ├── 题号（输入框，建议对应 PDF 题号）
              │     ├── 题型选择（下拉）
              │     ├── 答案设置（根据题型变化）
              │     ├── 分值设置
              │     └── 解析（选填）
              └── 检测简答题提示
                    └── 若存在简答题 → 强制成绩发布方式为"审核后发布"
```

### 5.2 ExamCenter.tsx（学员考试中心）

新增考试模式分支：

```
if (examPaperType === 'manual_upload') {
  // 双栏布局
  <div className="flex h-full">
    <div className="w-1/2 border-r overflow-auto">
      <PDFViewer url={pdfUrl} />
    </div>
    <div className="w-1/2 overflow-auto">
      <AnswerSheet questions={questions} onAnswerChange={...} />
    </div>
  </div>
} else {
  // 现有在线考试逻辑不变
}
```

答题卡组件：
- 题目以卡片/列表形式展示
- 单选/多选/判断：标准选项组件
- 填空题：输入框组
- 简答题：多行文本输入框（学员作答）
- 顶部显示答题进度（已答/未答）

提交后提示：
- `immediate` 模式：显示成绩（现有逻辑）
- `manual_review` 模式：显示"成绩审核中，请耐心等待"

### 5.3 AdminCenter.tsx（管理后台）

考试列表新增标识：
- 手动上传考卷图标标记
- 成绩发布方式标记（直接/审核）
- 待审核数量角标（若有）

新增"成绩审核"弹窗/页面：
- 左侧：学员列表（按提交时间排序，显示审核状态）
- 右侧：
  - PDF 考卷预览（参考用）
  - 学员答题卡（答案对比）
  - 自动判分结果
  - 简答题答案（需人工判分）
  - 人工打分输入框
  - 评语输入框
  - 通过/驳回按钮
- 批量操作栏：
  - 全选/反选
  - 一键审核通过（使用自动计算分）
  - 批量驳回

---

## 六、题型配置对照表

| 前端类型 | 后端类型 | 答案输入方式 | 自动判分 |
|---------|---------|------------|---------|
| `single_choice` | `single` | 单选 | 是 |
| `multiple_choice` | `multiple` | 多选 | 是 |
| `true_false` | `judgment` | 单选（对/错） | 是 |
| `fill_in_the_blank_single` | `fill` | 文本输入 | 是（语义匹配） |
| `fill_in_the_blank_multi` | `fill_multi` | 多文本输入 | 是（语义匹配） |
| `short_answer` | `short_answer` | 多行文本 | **否（人工判分）** |

---

## 七、开发阶段规划

### Phase 1: 数据层与后端 API
1. 编写数据库迁移 SQL（exams 表、exam_results 表新增字段）
2. 更新 Exam、ExamResult Sequelize 模型
3. 更新 ExamController 创建/更新逻辑
4. 新增 PDF 上传接口
5. 新增成绩审核相关 API
6. 扩展 submitExam 支持 manual_review 模式
7. 扩展 questionTypeMapping 支持 short_answer

### Phase 2: 前端 - 考试创建页
1. TaskExamCreation.tsx 重构为分步表单
2. 新增出题方式选择 Tab
3. 实现手动上传考卷子页面（PDF 上传 + 答题卡配置）
4. 实现简答题检测与强制审核提示
5. 联调后端 API

### Phase 3: 前端 - 学员考试页
1. 新增 PDFViewer 组件
2. 新增 AnswerSheet 组件
3. ExamCenter.tsx 增加 manual_upload 模式分支
4. 提交后根据 scoreReleaseMode 显示不同提示

### Phase 4: 前端 - 管理后台成绩审核
1. AdminCenter.tsx 考试列表增加标识
2. 新增成绩审核弹窗/抽屉
3. 实现逐人审核界面
4. 实现批量审核功能

### Phase 5: 测试与打磨
1. 端到端测试两种出题方式
2. 测试成绩发布两种模式
3. 测试成绩审核流程
4. 处理边界情况

---

## 八、注意事项

1. **向后兼容**：`examPaperType` 默认为 `online`，现有考试数据不受影响
2. **scoreReleaseMode**：在线配置考卷也可选择 manual_review，手动上传考卷也可选择 immediate（只要没有简答题）
3. **PDF 安全**：上传时校验 MIME 类型和文件头，防止上传非 PDF 文件
4. **简答题判分**：submitExam 中 short_answer 类型题目直接给 0 分，等待人工审核
5. **审核后通知**：成绩审核完成后，通过 Notification/ Socket.io 通知学员
