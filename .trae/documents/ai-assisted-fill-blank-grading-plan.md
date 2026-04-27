# AI辅助填空题批改方案

## 一、当前批卷方式分析

### 1.1 现有批改逻辑

当前系统在 [ExamController.ts](file:///mnt/data/smarttrain-260122-v1.2/backend/src/controllers/ExamController.ts#L656-L815) 的 `submitExam` 方法中实现批改：

```typescript
// 第670-680行：当前精确匹配逻辑
let correctAnswers = 0;
questions.forEach((question) => {
  const userAnswer = answers[question.id];
  // 精确匹配：用户答案必须完全等于正确答案
  if (userAnswer === question.correctAnswer) {
    correctAnswers++;
  }
});
```

**特点**：

* 使用严格相等（`===`）进行答案比对

* 适用于单选题、判断题等有明确唯一答案的题型

* 对填空题过于严格，无法容忍语义相近但表述不同的答案

### 1.2 问题示例

| 标准答案      | 用户答案      | 当前判定 | 期望判定 |
| --------- | --------- | ---- | ---- |
| 提高了50%    | 增加了50%    | ❌ 错误 | ✅ 正确 |
| 提升了百分之五十  | 提高了50%    | ❌ 错误 | ✅ 正确 |
| 全程陪同      | 全程陪伴      | ❌ 错误 | ✅ 正确 |
| 安静，不得大声喧哗 | 保持安静，不要喧哗 | ❌ 错误 | ✅ 正确 |

## 二、引入方案

### 2.1 方案概述

引入轻量级AI语义比较服务，专门针对填空题进行智能批改，其他题型保持原有精确匹配逻辑。

### 2.2 核心设计原则

1. **最小侵入性**：不影响现有选择题、判断题的批改逻辑
2. **降级策略**：AI服务不可用时，回退到精确匹配
3. **可配置性**：支持按题目启用/禁用AI批改
4. **性能优先**：本地实现，不依赖外部API调用

### 2.3 技术实现方案

#### 方案A：基于规则的语义匹配（推荐）

使用本地算法实现，无需外部依赖：

```typescript
// 核心比较逻辑
interface SemanticComparisonResult {
  isMatch: boolean;      // 是否匹配
  similarity: number;    // 相似度分数 (0-1)
  confidence: number;    // 置信度
}

class FillBlankGradingService {
  /**
   * 比较用户答案与标准答案
   */
  compareAnswers(
    userAnswer: string,
    correctAnswer: string,
    options?: GradingOptions
  ): SemanticComparisonResult {
    // 1. 预处理：标准化文本
    const normalizedUser = this.normalize(userAnswer);
    const normalizedCorrect = this.normalize(correctAnswer);
    
    // 2. 精确匹配（快速路径）
    if (normalizedUser === normalizedCorrect) {
      return { isMatch: true, similarity: 1.0, confidence: 1.0 };
    }
    
    // 3. 语义相似度计算
    const similarity = this.calculateSimilarity(
      normalizedUser, 
      normalizedCorrect
    );
    
    // 4. 阈值判断
    const threshold = options?.threshold || 0.85;
    return {
      isMatch: similarity >= threshold,
      similarity,
      confidence: this.calculateConfidence(similarity)
    };
  }
  
  /**
   * 文本标准化
   */
  private normalize(text: string): string {
    return text
      .toLowerCase()
      .replace(/[，,、；;]/g, '')      // 去除标点
      .replace(/百分之/g, '%')         // 统一百分比表示
      .replace(/(提高|增加|提升|增长)/g, '↑')  // 同义词归一化
      .replace(/(降低|减少|下降)/g, '↓')      // 同义词归一化
      .trim();
  }
  
  /**
   * 计算相似度（结合多种算法）
   */
  private calculateSimilarity(s1: string, s2: string): number {
    // 组合多种相似度算法
    const jaroWinkler = this.jaroWinklerSimilarity(s1, s2);
    const cosineSim = this.cosineSimilarity(s1, s2);
    const semanticSim = this.semanticSimilarity(s1, s2);
    
    // 加权平均
    return jaroWinkler * 0.3 + cosineSim * 0.3 + semanticSim * 0.4;
  }
}
```

**算法组合**：

1. **Jaro-Winkler距离**：处理字符级相似度，适合处理错别字
2. **余弦相似度**：基于词向量的语义相似度
3. **同义词词典**：预定义常见同义词映射

#### 方案B：轻量级LLM调用（备选）

如需更高精度，可调用本地或轻量级LLM：

```typescript
class LLMFillBlankGradingService {
  async compareAnswers(
    userAnswer: string,
    correctAnswer: string,
    questionContext?: string
  ): Promise<SemanticComparisonResult> {
    const prompt = `
请判断以下两个答案是否语义等价：
标准答案："${correctAnswer}"
用户答案："${userAnswer}"

只回答 true 或 false，不需要解释。
`;
    
    const response = await this.callLocalLLM(prompt);
    return {
      isMatch: response.trim().toLowerCase() === 'true',
      similarity: response === 'true' ? 0.95 : 0.3,
      confidence: 0.9
    };
  }
}
```

### 2.4 数据模型扩展

```typescript
// Question 模型扩展
interface Question {
  // ... 现有字段
  
  // 新增字段
  enableAISemanticGrading?: boolean;  // 是否启用AI语义批改
  gradingThreshold?: number;          // 自定义相似度阈值 (0-1)
  acceptableAnswers?: string[];       // 可接受的其他答案列表
}
```

### 2.5 集成点修改

修改 [ExamController.ts](file:///mnt/data/smarttrain-260122-v1.2/backend/src/controllers/ExamController.ts#L670-L680) 的批改逻辑：

```typescript
// 修改后的 submitExam 方法
async submitExam(req: AuthRequest, res: Response) {
  // ... 前置逻辑
  
  let correctAnswers = 0;
  
  for (const question of questions) {
    const userAnswer = answers[question.id];
    
    // 根据题型选择批改策略
    if (question.questionType === 'fill') {
      // 填空题使用AI语义批改
      const gradingResult = await fillBlankGradingService.compareAnswers(
        userAnswer,
        question.correctAnswer,
        {
          threshold: question.gradingThreshold || 0.85,
          acceptableAnswers: question.acceptableAnswers
        }
      );
      
      if (gradingResult.isMatch) {
        correctAnswers++;
      }
    } else {
      // 其他题型保持精确匹配
      if (userAnswer === question.correctAnswer) {
        correctAnswers++;
      }
    }
  }
  
  // ... 后续逻辑
}
```

## 三、可行性评估

### 3.1 技术可行性 ✅

| 评估项   | 结论 | 说明            |
| ----- | -- | ------------- |
| 技术复杂度 | 低  | 基于成熟算法，无需训练模型 |
| 性能影响  | 极小 | 本地计算，毫秒级响应    |
| 外部依赖  | 无  | 方案A完全本地实现     |
| 维护成本  | 低  | 规则可配置，易于调整    |

### 3.2 业务可行性 ✅

| 评估项    | 结论 | 说明           |
| ------ | -- | ------------ |
| 用户体验提升 | 显著 | 减少因表述差异导致的误判 |
| 管理员工作量 | 减少 | 减少人工复核需求     |
| 准确性    | 高  | 预期准确率 > 90%  |
| 可回滚    | 支持 | 可随时关闭AI批改功能  |

### 3.3 风险评估

| 风险          | 等级 | 缓解措施                  |
| ----------- | -- | --------------------- |
| 误判（将错误答案判对） | 中  | 设置较高阈值(0.85)，保留人工复核入口 |
| 算法局限性       | 低  | 提供可接受答案列表作为补充         |
| 性能下降        | 低  | 本地计算，增加缓存机制           |

## 四、实施步骤

### Phase 1: 基础实现（1-2天）

1. 创建 `FillBlankGradingService` 服务类
2. 实现文本标准化和相似度计算算法
3. 添加单元测试覆盖核心场景

### Phase 2: 集成测试（1天）

1. 修改 `submitExam` 方法集成新服务
2. 添加功能开关配置
3. 在测试环境验证

### Phase 3: 优化迭代（1天）

1. 收集实际使用数据
2. 调整相似度阈值
3. 优化同义词词典

## 五、预期效果

### 5.1 准确性提升

* **减少误判率**：预计减少 60-80% 的语义等价但表述不同的误判

* **保持严格性**：对实质性错误答案保持高识别率

### 5.2 示例场景

```
标准答案："提高了50%"

用户答案              相似度    判定结果
─────────────────────────────────────
"增加了50%"          0.92     ✅ 正确
"提升了百分之五十"    0.88     ✅ 正确
"增长50%"            0.90     ✅ 正确
"降低50%"            0.45     ❌ 错误（语义相反）
"提高30%"            0.70     ❌ 错误（数值不同）
"提高了"             0.65     ❌ 错误（信息不完整）
```

## 六、建议

**强烈推荐实施方案A（基于规则的语义匹配）**，理由：

1. **立即可用**：无需等待外部服务或模型部署
2. **成本为零**：无API调用费用
3. **完全可控**：规则透明，易于调试和优化
4. **风险最低**：

