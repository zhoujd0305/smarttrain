# 题型扩展方案技术规格文档

> 版本: v1.0
> 日期: 2026-06-11
> 状态: 待实施

---

## 1. 需求概述

将平台现有题型从 **3 种** 扩展为 **5 种**：

| 序号 | 题型 | 标识符 | 说明 |
|-----|------|--------|------|
| 1 | 单选题 | `single_choice` | 已有，完全保留 |
| 2 | 多选题 | `multiple_choice` | 新增开放，后端 ENUM 已支持 `multiple` |
| 3 | 判断题 | `true_false` | 已有，完全保留 |
| 4 | 填空题（单个空） | `fill_in_the_blank_single` | 现有 `fill`/`fill_in_the_blank` 兼容迁移为此 |
| 5 | 多空填空题 | `fill_in_the_blank_multi` | 全新题型，支持一题多空、按空给分 |

### 关键决策确认

| 问题 | 决策 |
|-----|------|
| 多选题评分 | 全部选对才得分，多选/少选/错选均不得分 |
| 多空填空题评分 | **按空给分**，每空独立计分，整题得分 = (正确空数 / 总空数) * 单题满分 |
| 数据库 ENUM 变更 | 手写 `ALTER TYPE` SQL，Sequelize sync 已禁用 |
| 现有 `fill` 数据 | 全部兼容视为 "单空填空题" |
| 多空填空题批改 | 每个空独立调用语义批改（`FillBlankGradingService`） |

---

## 2. 类型映射体系（统一化）

### 2.1 前后端类型对照表

```ts
// ===== 前端类型（types.ts / UI 层） =====
type FrontendQuestionType =
  | 'single_choice'
  | 'multiple_choice'
  | 'true_false'
  | 'fill_in_the_blank_single'
  | 'fill_in_the_blank_multi';

// ===== 后端类型（Question.ts / DB 层） =====
type BackendQuestionType =
  | 'single'
  | 'multiple'
  | 'judgment'
  | 'fill'
  | 'fill_multi';
```

### 2.2 映射函数（必须统一为工具函数，禁止散落 if/else）

```ts
// frontend/src/utils/questionTypeMapping.ts（新增）
// backend/src/utils/questionTypeMapping.ts（新增）

export const FRONTEND_TO_BACKEND: Record<string, BackendQuestionType> = {
  single_choice: 'single',
  multiple_choice: 'multiple',
  true_false: 'judgment',
  fill_in_the_blank_single: 'fill',
  fill_in_the_blank_multi: 'fill_multi',
};

export const BACKEND_TO_FRONTEND: Record<string, FrontendQuestionType> = {
  single: 'single_choice',
  multiple: 'multiple_choice',
  judgment: 'true_false',
  fill: 'fill_in_the_blank_single',
  fill_multi: 'fill_in_the_blank_multi',
};

export const TYPE_LABELS: Record<FrontendQuestionType, string> = {
  single_choice: '单选题',
  multiple_choice: '多选题',
  true_false: '判断题',
  fill_in_the_blank_single: '填空题（单个空）',
  fill_in_the_blank_multi: '多空填空题',
};

export function toBackendType(frontend: string): BackendQuestionType {
  return FRONTEND_TO_BACKEND[frontend] || frontend;
}

export function toFrontendType(backend: string): FrontendQuestionType {
  return BACKEND_TO_FRONTEND[backend] || backend;
}
```

### 2.3 现有散落映射的清理策略

当前代码中前后端类型映射以 `if/else` 形式散落在至少 **15+** 处（`ExamController.ts` 约 8 处、`QuestionBankController.ts` 约 7 处、`ExamCenter.tsx` 约 3 处、`AdminCenter.tsx` 约 5 处、`CourseResourceDrawer.tsx` 约 4 处、`TaskExamCreation.tsx` 约 2 处、`VideoCreation.tsx` 约 2 处）。

**实施步骤**：
1. 先创建上述统一映射工具函数文件
2. 按模块逐个替换散落映射，确保不遗漏
3. 每个文件替换后手动搜索确认无残留硬编码映射

---

## 3. 数据模型与存储格式

### 3.1 数据库 Schema 变更

#### Question 表 — question_type ENUM 扩展

```sql
-- 执行于 PostgreSQL
ALTER TYPE enum_questions_question_type ADD VALUE 'fill_multi';
```

> 注：`single`, `multiple`, `judgment`, `fill`, `essay` 已存在，仅需追加 `fill_multi`。`essay`（问答题）保留但本次不开放使用。

#### 备选方案（如果 ADD VALUE 因已有事务限制失败）

```sql
-- 更安全的完整迁移脚本
BEGIN;
  ALTER TABLE questions ALTER COLUMN question_type TYPE VARCHAR(20);
  DROP TYPE IF EXISTS enum_questions_question_type;
  CREATE TYPE enum_questions_question_type AS ENUM (
    'single', 'multiple', 'judgment', 'fill', 'fill_multi', 'essay'
  );
  ALTER TABLE questions ALTER COLUMN question_type TYPE enum_questions_question_type
    USING question_type::enum_questions_question_type;
COMMIT;
```

### 3.2 correctAnswer 存储规范

`correctAnswer` 字段保持 `TEXT` 类型，不改 Schema。采用**兼容式存储**：

| 题型 | 存储格式 | 解析方式 | 示例 |
|-----|---------|---------|------|
| 单选题 | 纯字符串 | 直接使用 | `"全程陪同"` |
| 多选题 | JSON 数组字符串 | `JSON.parse` 为 `string[]` | `"[\"A\",\"B\",\"C\"]"` |
| 判断题 | 纯字符串 | 直接使用 | `"正确"` 或 `"错误"` |
| 单空填空题 | 纯字符串 | 直接使用 | `"全程陪同"` |
| 多空填空题 | JSON 数组字符串 | `JSON.parse` 为 `string[]` | `"[\"答案1\",\"答案2\",\"答案3\"]"` |

#### 解析工具函数（前后端共用逻辑）

```ts
/**
 * 解析 correctAnswer 为统一格式
 * 返回值: { isArray: false, value: string } | { isArray: true, values: string[] }
 */
export function parseCorrectAnswer(raw: string): { isArray: boolean; value?: string; values?: string[] } {
  const trimmed = (raw || '').trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return { isArray: true, values: parsed.map(String) };
      }
    } catch {
      // fall through to string
    }
  }
  return { isArray: false, value: trimmed };
}

/**
 * 序列化 correctAnswer
 */
export function serializeCorrectAnswer(value: string | string[]): string {
  if (Array.isArray(value)) {
    return JSON.stringify(value);
  }
  return value;
}
```

### 3.3 题目文本中填空位置标记

多空填空题继续使用 `____`（4 个下划线）标记填空位置。

**解析空数函数**：

```ts
export function countBlanks(text: string): number {
  const matches = text.match(/____/g);
  return matches ? matches.length : 0;
}
```

**约束**：
- 单空填空题：`countBlanks(text) === 1`
- 多空填空题：`countBlanks(text) >= 2`
- 前端保存时校验：空数必须与 `correctAnswer` 数组长度一致
- 允许题目文本中一个 `____` 也没有（纯文本描述，由前端渲染为输入框），但强烈建议用 `____` 标记

---

## 4. 评分逻辑详细设计

### 4.1 评分流程（ExamController.submitExam）

当前评分逻辑伪代码：

```ts
let correctAnswers = 0;
for (const question of questions) {
  const userAnswer = answers[question.id];
  if (question.questionType === 'fill') {
    // 现有填空题评分
    const result = fillBlankGradingService.compareAnswers(userAnswer, question.correctAnswer);
    if (result.isMatch) correctAnswers++;
  } else {
    // 单选/判断：精确匹配
    if (userAnswer === question.correctAnswer) correctAnswers++;
  }
}
const score = (correctAnswers / questions.length) * 100;
```

**改造后评分逻辑**：

```ts
interface QuestionScoreDetail {
  questionId: string;
  correct: boolean;
  earnedScore: number;      // 本题实际得分
  maxScore: number;         // 本题满分
  blankScores?: number[];   // 各空得分（仅填空题），每个元素 0~1
}

let totalEarnedScore = 0;
let totalMaxScore = 0;
const details: QuestionScoreDetail[] = [];

for (const question of questions) {
  const userAnswer = answers[question.id];
  const maxScore = question.score || 10;
  totalMaxScore += maxScore;

  let earnedScore = 0;
  let correct = false;
  let blankScores: number[] | undefined;

  switch (question.questionType) {
    case 'single':
    case 'judgment': {
      // 精确匹配
      correct = userAnswer === question.correctAnswer;
      earnedScore = correct ? maxScore : 0;
      break;
    }

    case 'multiple': {
      // 多选题：全部选对才得分
      const parsed = parseCorrectAnswer(question.correctAnswer);
      const correctSet = new Set(parsed.values || []);
      const userSet = new Set(
        Array.isArray(userAnswer)
          ? userAnswer
          : typeof userAnswer === 'string' && userAnswer.startsWith('[')
            ? JSON.parse(userAnswer)
            : [userAnswer].filter(Boolean)
      );
      // 完全相等：集合大小相等且每个元素都在对方集合中
      correct = correctSet.size === userSet.size &&
                [...correctSet].every(v => userSet.has(v));
      earnedScore = correct ? maxScore : 0;
      break;
    }

    case 'fill': {
      // 单空填空题
      const result = fillBlankGradingService.compareAnswers(
        userAnswer,
        question.correctAnswer
      );
      correct = result.isMatch;
      earnedScore = correct ? maxScore : 0;
      blankScores = [result.isMatch ? 1 : 0];
      break;
    }

    case 'fill_multi': {
      // 多空填空题：按空给分
      const parsed = parseCorrectAnswer(question.correctAnswer);
      const correctArr = parsed.values || [];
      const userArr = Array.isArray(userAnswer)
        ? userAnswer
        : typeof userAnswer === 'string' && userAnswer.startsWith('[')
          ? JSON.parse(userAnswer)
          : [userAnswer];

      let correctBlankCount = 0;
      blankScores = [];

      for (let i = 0; i < correctArr.length; i++) {
        const result = fillBlankGradingService.compareAnswers(
          userArr[i] || '',
          correctArr[i]
        );
        blankScores.push(result.isMatch ? 1 : 0);
        if (result.isMatch) correctBlankCount++;
      }

      earnedScore = (correctBlankCount / correctArr.length) * maxScore;
      correct = earnedScore === maxScore; // 整题是否全对
      break;
    }
  }

  totalEarnedScore += earnedScore;
  details.push({ questionId: question.id, correct, earnedScore, maxScore, blankScores });
}

// 总分按实际满分比例计算（兼容不同题目分值不同的情况）
const score = totalMaxScore > 0 ? (totalEarnedScore / totalMaxScore) * 100 : 0;
const passed = score >= exam.passingScore;
```

### 4.2 评分精度

- 单题得分保留 **2 位小数**
- 总分 `Math.round(score)` 四舍五入为整数（与现有逻辑一致）
- 多选题：前端提交答案时以 JSON 数组字符串形式提交，如 `["A","B"]`
- 多空题：前端提交答案时以 JSON 数组字符串形式提交，如 `["答案1","答案2"]`

### 4.3 考试结果存储

`ExamResult.answers` 字段为 JSON 类型，当前存储格式：

```json
{
  "questionId1": "用户答案",
  "questionId2": "用户答案"
}
```

新格式保持不变，多选题和多空题的值存为 JSON 数组字符串：

```json
{
  "questionId1": "A",
  "questionId_multi": "[\"A\",\"B\"]",
  "questionId_fill_multi": "[\"答案1\",\"答案2\"]"
}
```

---

## 5. 各模块修改清单

### 5.1 后端 — 新增/修改文件

| # | 文件 | 动作 | 修改内容 |
|---|------|------|---------|
| 1 | `backend/src/utils/questionTypeMapping.ts` | 新增 | 前后端类型映射、标签、解析工具函数 |
| 2 | `backend/src/models/Question.ts` | 修改 | ① `questionType` ENUM 追加 `fill_multi` ② 引入映射工具替代硬编码 |
| 3 | `backend/src/controllers/ExamController.ts` | 修改 | ① 所有类型映射替换为工具函数 ② `submitExam` 评分逻辑重写（支持5种题型） ③ 智能出题增加多选题和多空题生成 ④ 题库抽题逻辑扩展 |
| 4 | `backend/src/controllers/QuestionBankController.ts` | 修改 | ① 所有类型映射替换 ② 题库统计扩展为5种题型 ③ 抽题逻辑扩展 ④ 智能出题扩展 |
| 5 | `backend/src/services/LLMService.ts` | 修改 | ① `generatePrompt` 增加 `multiple_choice`、`fill_in_the_blank_multi` 示例 ② `generateQuestions` 解析逻辑扩展 ③ `typeMapping` 扩展 |
| 6 | `backend/src/services/FillBlankGradingService.ts` | 修改 | 新增 `compareMultiBlanks` 方法，支持多空逐空批改并返回各空得分 |
| 7 | `backend/sql/add_fill_multi_type.sql` | 新增 | 数据库迁移脚本 |

### 5.2 前端 — 新增/修改文件

| # | 文件 | 动作 | 修改内容 |
|---|------|------|---------|
| 8 | `src/utils/questionTypeMapping.ts` | 新增 | 前端版本：类型映射、标签、correctAnswer 解析/序列化、countBlanks |
| 9 | `types.ts` | 修改 | `Question.type` 扩展为 5 种类型 |
| 10 | `pages/ExamCenter.tsx` | 修改 | ① 类型映射替换 ② 答题UI：多选题复选框、多空题多输入框 ③ 结果展示：多选/多空答案对比 |
| 11 | `pages/AdminCenter.tsx` | 修改 | ① 题库统计卡片扩展5种 ② 题型筛选扩展 ③ 手动出题弹窗扩展 ④ 智能出题配置扩展 ⑤ 抽题配置扩展 ⑥ 所有硬编码映射替换 |
| 12 | `src/components/CourseResourceDrawer.tsx` | 修改 | ① 题库统计/筛选扩展 ② 手动出题弹窗扩展 ③ 抽题配置扩展 ④ 映射替换 |
| 13 | `src/components/QuestionImportDialog.tsx` | 修改 | ① `VALID_TYPES` 扩展 ② 校验逻辑扩展 ③ 导入模板说明扩展 ④ 多选题/多空题 correctAnswer 格式说明 |
| 14 | `pages/TaskExamCreation.tsx` | 修改 | ① 题型下拉框扩展 ② 各题型UI渲染逻辑 ③ 映射替换 |
| 15 | `pages/VideoCreation.tsx` | 修改 | 同 TaskExamCreation.tsx |
| 16 | `pages/DocumentBasedQuestionGenerator.tsx` | 修改 | 确认后端调用支持 `multiple_choice` 和 `fill_in_the_blank_multi` |

---

## 6. API 变更

### 6.1 无 URL 变化的 API（仅请求/响应数据结构扩展）

所有以下 API 的 URL 不变，但内部题型处理和返回数据结构扩展：

| API | 方法 | 变更说明 |
|-----|------|---------|
| `/api/exams` | POST/PUT | `questions[].type` 接收 5 种前端类型 |
| `/api/exams/:id` | GET | `questions[].type` 返回 5 种前端类型 |
| `/api/exams/:id/submit` | POST | `answers` 中多选题/多空题为 JSON 数组字符串；返回的 `correctAnswers` 计数逻辑改为基于 `totalEarnedScore/totalMaxScore` |
| `/api/exams/:id/results` | GET | 扩展每题得分详情 |
| `/api/question-banks` | GET/POST/PUT | 统计字段扩展；题目类型扩展 |
| `/api/question-banks/:id/questions` | GET | `type` 筛选支持 5 种；返回 `type` 为前端类型 |
| `/api/question-banks/:id/questions` | POST | 接收 5 种前端类型 |
| `/api/question-banks/:id/generate` | POST | 请求参数增加 `multiple_choice` 和 `fill_in_the_blank_multi` 数量配置 |
| `/api/question-banks/:id/extract` | POST | 抽题逻辑扩展为 5 种题型分别抽取 |

### 6.2 题库统计数据结构变更

**当前响应**：

```json
{
  "questionStats": {
    "single": 10,
    "judgment": 5,
    "fill": 3,
    "total": 18
  }
}
```

**新响应**：

```json
{
  "questionStats": {
    "single": 10,
    "multiple": 0,
    "judgment": 5,
    "fill": 3,
    "fill_multi": 0,
    "total": 18
  }
}
```

> 前端组件中所有使用 `questionStats.single/judgment/fill` 的地方需同步扩展。

### 6.3 考试提交请求体示例

```json
{
  "answers": {
    "q-single-001": "选项A",
    "q-multi-002": "[\"A\",\"C\"]",
    "q-judge-003": "正确",
    "q-fill-004": "全程陪同",
    "q-fill-multi-005": "[\"答案1\",\"答案2\",\"答案3\"]"
  },
  "durationUsed": 1200
}
```

---

## 7. UI/UX 设计要点

### 7.1 多选题答题界面

- 选项使用 **复选框 (Checkbox)** 而非单选按钮
- 选中状态允许同时存在多个
- 提交前不做任何限制（允许全空提交）

### 7.2 多空填空题答题界面

- 题目文本中的 `____` 替换为带序号的小输入框：
  - 渲染示例：`根据课程内容，员工应____(1)____，不得____(2)____。`
  - 每个 `(N)` 对应一个 `<input>`，宽度自适应
- 如果题目文本没有 `____`，则按 `correctAnswer` 数组长度渲染对应数量的输入框
- 每个输入框独立填写，互不影响

### 7.3 出题/编辑界面

#### 多选题编辑

- 题型选择下拉框增加 "多选题"
- 选项管理同单选题（可增删选项）
- **正确答案选择**：每个选项旁增加复选框，可勾选多个正确答案
- `correctAnswer` 自动序列化为 JSON 数组字符串存储

#### 多空填空题编辑

- 题型选择下拉框增加 "多空填空题"
- 题目输入框 placeholder：`请输入题目，使用四个下划线 ____ 标记每个填空位置`
- **答案输入区域**：根据题目中 `____` 数量动态生成对应数量的输入框
  - 示例：检测到 3 个 `____`，则显示 "第1空答案"、"第2空答案"、"第3空答案"
- 保存时校验：`____` 数量 === 答案输入框数量
- `correctAnswer` 自动序列化为 JSON 数组字符串

### 7.4 考试结果展示

#### 多选题结果

```
题目：以下哪些是合法的变量名？（多选题）
  [✓] A. myVar        ← 正确且用户选了
  [✗] B. 123var       ← 错误但用户选了（标红）
  [✓] C. _private     ← 正确但用户没选（标灰/提示）
  [✗] D. var-name     ← 错误且用户没选

正确答案：A, C
你的答案：A, B
```

#### 多空填空题结果

```
题目：员工应____，不得____。（多空填空题）

第1空：你的答案「全程陪同」→ ✓ 正确（标准答案：全程陪同）
第2空：你的答案「大声说话」→ ✗ 错误（标准答案：大声喧哗）

得分：5.0 / 10.0（按空给分：1/2 空正确）
```

---

## 8. 批量导入格式

### 8.1 导入模板扩展

`src/components/QuestionImportDialog.tsx` 中的模板说明更新为：

| 字段 | 说明 | 必填 | 示例 |
|-----|------|------|------|
| 题型 | `single_choice` / `multiple_choice` / `true_false` / `fill_in_the_blank_single` / `fill_in_the_blank_multi` | 是 | `multiple_choice` |
| 题目内容 | 多选题同单选题；填空题用 `____` 标记空位 | 是 | `以下哪些是____和____` |
| 选项A~D | 单选/多选题必填；判断题/填空题不填 | 视题型 | `选项内容` |
| 正确答案 | 单选/判断/单空：纯文本；多选：`A,B,C`；多空：JSON 数组 `["答案1","答案2"]` | 是 | `["全程陪同","保持安静"]` |
| 解析 | 可选 | 否 | 解析内容 |
| 分值 | 可选，默认10 | 否 | `10` |

### 8.2 校验规则扩展

```ts
const VALID_TYPES = [
  'single_choice',
  'multiple_choice',
  'true_false',
  'fill_in_the_blank_single',
  'fill_in_the_blank_multi',
];

function validateCorrectAnswer(type: string, answer: string, options?: string[]): string[] {
  const errors: string[] = [];

  if (!answer || answer.trim() === '') {
    errors.push('正确答案不能为空');
    return errors;
  }

  switch (type) {
    case 'single_choice':
      // 答案必须在选项中
      if (options && !options.includes(answer.trim())) {
        errors.push('正确答案必须在选项中');
      }
      break;

    case 'multiple_choice': {
      // 格式：A,B,C 或 JSON 数组
      let answers: string[];
      if (answer.includes(',')) {
        answers = answer.split(',').map(s => s.trim());
      } else {
        try {
          answers = JSON.parse(answer);
          if (!Array.isArray(answers)) throw new Error();
        } catch {
          errors.push('多选题正确答案格式错误，示例：A,B,C 或 ["A","B"]');
          break;
        }
      }
      if (answers.length < 2) {
        errors.push('多选题至少需要2个正确答案');
      }
      // 校验每个答案在选项中（如有选项）
      break;
    }

    case 'true_false':
      if (!['正确', '错误', '对', '错', 'true', 'false'].includes(answer.trim())) {
        errors.push('判断题正确答案应为"正确"或"错误"');
      }
      break;

    case 'fill_in_the_blank_single':
      // 无特殊校验
      break;

    case 'fill_in_the_blank_multi': {
      let answers: string[];
      try {
        answers = JSON.parse(answer);
        if (!Array.isArray(answers) || answers.length < 2) {
          throw new Error();
        }
      } catch {
        errors.push('多空填空题正确答案应为 JSON 数组，示例：["答案1","答案2"]');
      }
      break;
    }
  }

  return errors;
}
```

---

## 9. LLM 智能出题扩展

### 9.1 generatePrompt 扩展

在 `backend/src/services/LLMService.ts` 的 `getExampleByType` 中增加：

```ts
case 'multiple_choice':
  return {
    text: "根据课程内容，员工在办公区域应遵守哪些规定？",
    type: "multiple_choice",
    options: ["保持安静", "全程陪同外部人员", "大声喧哗", "最后一个离开"],
    correctAnswer: "[\"保持安静\",\"全程陪同外部人员\"]",
    explanation: "...",
    knowledge_point: "办公区域行为规范"
  };

case 'fill_in_the_blank_multi':
  return {
    text: "根据课程内容，员工接待外部人员时应____，在办公区域应____。",
    type: "fill_in_the_blank_multi",
    options: [],
    correctAnswer: "[\"全程陪同\",\"保持安静\"]",
    explanation: "...",
    knowledge_point: "行为规范"
  };
```

### 9.2 智能出题请求参数扩展

各控制器中生成题目时的配置对象扩展：

```ts
interface QuestionGenerationConfig {
  singleChoiceCount: number;
  multipleChoiceCount: number;      // 新增
  trueFalseCount: number;
  fillInBlankSingleCount: number;   // 原名 fillInBlankCount
  fillInBlankMultiCount: number;    // 新增
}
```

---

## 10. 实施顺序与里程碑

### Phase 1: 基础设施（约 0.5 天）
1. 创建前后端 `questionTypeMapping.ts` 工具文件
2. 更新 `types.ts` 扩展 `Question` 接口
3. 执行数据库迁移脚本（添加 `fill_multi` ENUM 值）
4. 更新 `backend/src/models/Question.ts`

### Phase 2: 后端核心逻辑（约 1.5 天）
1. 更新 `ExamController.ts`：类型映射替换 + 评分逻辑重写
2. 更新 `QuestionBankController.ts`：类型映射替换 + 统计/抽题扩展
3. 更新 `LLMService.ts`：prompt 和解析逻辑扩展
4. 更新 `FillBlankGradingService.ts`：新增多空批改方法

### Phase 3: 前端核心页面（约 2 天）
1. 更新 `ExamCenter.tsx`：答题和结果展示
2. 更新 `AdminCenter.tsx`：题库管理全流程
3. 更新 `QuestionImportDialog.tsx`：批量导入

### Phase 4: 前端次要页面（约 1 天）
1. 更新 `CourseResourceDrawer.tsx`
2. 更新 `TaskExamCreation.tsx`
3. 更新 `VideoCreation.tsx`
4. 更新 `DocumentBasedQuestionGenerator.tsx`

### Phase 5: 测试与验收（约 1 天）
1. 各题型创建/编辑/保存/加载全流程测试
2. 各题型答题与评分测试
3. 智能出题测试
4. 批量导入测试
5. 现有数据兼容性测试

**预估总工期：约 6 个工作日**

---

## 11. 风险与兼容性

| 风险 | 影响 | 缓解措施 |
|-----|------|---------|
| 现有 `fill` 数据被误判为单空 | 高 | 所有读取 `fill` 类型的地方统一映射为 `fill_in_the_blank_single`，不修改数据库中的原始值 |
| `correctAnswer` JSON 解析异常 | 中 | `parseCorrectAnswer` 函数中 catch 所有异常，fallback 为纯字符串 |
| 散落映射遗漏 | 中 | 用全局搜索 `single_choice\|multiple_choice\|true_false\|fill_in_the_blank` 逐个文件确认 |
| 题库统计缓存不一致 | 低 | 统计接口实时查询数据库，不依赖缓存 |
| 考试进行中的用户遇到题型变更 | 低 | 题型扩展不影响已发布的考试题目结构 |
| LLM 生成多选题/多空题质量差 | 中 | 通过完善的 prompt 示例和后续人工审核保证 |

---

## 12. 附录：搜索关键词清单（开发时用于全局检查）

开发过程中请使用以下关键词全局搜索，确保无遗漏：

```
# 类型硬编码（必须全部替换）
single_choice
multiple_choice
true_false
fill_in_the_blank
judgment

# 统计字段（必须扩展）
questionStats?.single
questionStats?.judgment
questionStats?.fill
currentBankStats.single
currentBankStats.judgment
currentBankStats.fill

# 题库数量字段（必须扩展）
singleChoiceCount
trueFalseCount
fillInBlankCount

# 筛选状态（必须扩展）
setSelectedQuestionType('single')
setSelectedQuestionType('judgment')
```
