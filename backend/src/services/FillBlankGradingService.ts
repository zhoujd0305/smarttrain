/**
 * 填空题AI语义批改服务
 * 基于本地算法实现，无需外部依赖
 */

export interface SemanticComparisonResult {
  isMatch: boolean;
  similarity: number;
  confidence: number;
}

export interface GradingOptions {
  threshold?: number;
  acceptableAnswers?: string[];
  enableSemanticGrading?: boolean;
}

/**
 * 同义词词典
 * 用于语义归一化
 */
const SYNONYM_MAP: Record<string, string> = {
  // 增长类
  '提高': '↑',
  '增加': '↑',
  '提升': '↑',
  '增长': '↑',
  '上升': '↑',
  '上涨': '↑',
  '加大': '↑',
  '增强': '↑',
  '扩大': '↑',
  '升高': '↑',
  '变高': '↑',
  '更多': '↑',

  // 下降类
  '降低': '↓',
  '减少': '↓',
  '下降': '↓',
  '下跌': '↓',
  '减小': '↓',
  '减弱': '↓',
  '缩小': '↓',
  '变低': '↓',
  '更少': '↓',

  // 陪同类
  '陪同': '陪',
  '陪伴': '陪',
  '伴随': '陪',
  '陪护': '陪',
  '随行': '陪',

  // 安静类
  '安静': '静',
  '宁静': '静',
  '寂静': '静',
  '肃静': '静',
  '保持安静': '静',

  // 喧哗类
  '喧哗': '吵',
  '喧闹': '吵',
  '吵闹': '吵',
  '嘈杂': '吵',
  '大声喧哗': '吵',
  '大声说话': '吵',

  // 禁止类
  '禁止': '禁',
  '不允许': '禁',
  '不准': '禁',
  '不得': '禁',
  '不能': '禁',
  '不许': '禁',
  '不要': '禁',

  // 保持类
  '保持': '',

  // 助词（去除）
  '要': '',
  '了': '',

  // 百分比格式统一
  '%': '',

  // 必须类
  '必须': '须',
  '应当': '须',
  '应该': '须',
  '需要': '须',
  '务必': '须',

  // 全程类
  '全程': '全',
  '始终': '全',
  '一直': '全',
  '自始至终': '全',

  // 可以类
  '可以': '可',
  '能够': '可',
  '允许': '可',

  // 正确/错误类
  '正确': '对',
  '对的': '对',
  '准确': '对',
  '无误': '对',
  '错误': '错',
  '错的': '错',
  '不正确': '错',
  '不对': '错',
};

/**
 * 数字中文映射
 */
const NUMBER_MAP: Record<string, string> = {
  '零': '0',
  '一': '1',
  '二': '2',
  '两': '2',
  '三': '3',
  '四': '4',
  '五': '5',
  '六': '6',
  '七': '7',
  '八': '8',
  '九': '9',
  '十': '10',
  '百': '100',
  '千': '1000',
  '万': '10000',
  '亿': '100000000',
};

class FillBlankGradingService {
  private readonly DEFAULT_THRESHOLD = 0.85;
  private synonymMap: Map<string, string>;

  constructor() {
    this.synonymMap = new Map(Object.entries(SYNONYM_MAP));
  }

  /**
   * 比较用户答案与标准答案
   * @param userAnswer 用户答案
   * @param correctAnswer 标准答案
   * @param options 批改选项
   * @returns 比较结果
   */
  compareAnswers(
    userAnswer: string,
    correctAnswer: string,
    options?: GradingOptions
  ): SemanticComparisonResult {
    // 处理空值
    if (!userAnswer || !correctAnswer) {
      return {
        isMatch: false,
        similarity: 0,
        confidence: 1.0
      };
    }

    // 如果禁用语义批改，使用精确匹配
    if (options?.enableSemanticGrading === false) {
      const isMatch = userAnswer.trim() === correctAnswer.trim();
      return {
        isMatch,
        similarity: isMatch ? 1.0 : 0,
        confidence: 1.0
      };
    }

    // 检查可接受答案列表
    if (options?.acceptableAnswers && options.acceptableAnswers.length > 0) {
      const allAcceptableAnswers = [correctAnswer, ...options.acceptableAnswers];
      for (const acceptableAnswer of allAcceptableAnswers) {
        const result = this.compareSingleAnswer(userAnswer, acceptableAnswer, options);
        if (result.isMatch) {
          return result;
        }
      }
      // 如果没有匹配，返回与标准答案的比较结果
      return this.compareSingleAnswer(userAnswer, correctAnswer, options);
    }

    return this.compareSingleAnswer(userAnswer, correctAnswer, options);
  }

  /**
   * 比较单个答案
   */
  private compareSingleAnswer(
    userAnswer: string,
    correctAnswer: string,
    options?: GradingOptions
  ): SemanticComparisonResult {
    // 标准化文本
    const normalizedUser = this.normalize(userAnswer);
    const normalizedCorrect = this.normalize(correctAnswer);

    // 精确匹配（快速路径）
    if (normalizedUser === normalizedCorrect) {
      return {
        isMatch: true,
        similarity: 1.0,
        confidence: 1.0
      };
    }

    // 计算相似度
    const similarity = this.calculateSimilarity(normalizedUser, normalizedCorrect);

    // 阈值判断
    const threshold = options?.threshold ?? this.DEFAULT_THRESHOLD;
    const isMatch = similarity >= threshold;

    return {
      isMatch,
      similarity,
      confidence: this.calculateConfidence(similarity)
    };
  }

  /**
   * 文本标准化
   * 将文本转换为标准形式以便比较
   */
  normalize(text: string): string {
    if (!text) return '';

    let normalized = text.toLowerCase().trim();

    // 1. 去除多余空格
    normalized = normalized.replace(/\s+/g, '');

    // 2. 统一标点符号
    normalized = normalized
      .replace(/[，,、；;]/g, '')
      .replace(/[。．]/g, '')
      .replace(/[：:]/g, '')
      .replace(/[\"\"''""]/g, '')
      .replace(/[（(]/g, '')
      .replace(/[）)]/g, '');

    // 3. 统一百分比表示（将"百分之"替换为"%"）
    normalized = normalized.replace(/百分之/g, '%');

    // 4. 统一数字表示（中文数字转阿拉伯数字）
    normalized = this.convertChineseNumbers(normalized);

    // 5. 同义词归一化（从长到短匹配，避免部分匹配问题）
    const sortedSynonyms = Array.from(this.synonymMap.entries())
      .sort((a, b) => b[0].length - a[0].length);

    for (const [synonym, standard] of sortedSynonyms) {
      normalized = normalized.replace(new RegExp(synonym, 'g'), standard);
    }

    return normalized;
  }

  /**
   * 转换中文数字为阿拉伯数字
   * 处理简单的情况，如"%五十" -> "%50"
   */
  private convertChineseNumbers(text: string): string {
    let result = text;

    // 处理"%X十"的情况（如"%五十"）- 必须在个位数之前处理
    result = result.replace(/%五十/g, '%50');
    result = result.replace(/%三十/g, '%30');
    result = result.replace(/%二十/g, '%20');
    result = result.replace(/%四十/g, '%40');
    result = result.replace(/%六十/g, '%60');
    result = result.replace(/%七十/g, '%70');
    result = result.replace(/%八十/g, '%80');
    result = result.replace(/%九十/g, '%90');
    result = result.replace(/%一十/g, '%10');

    // 处理"%X"的情况（个位数）
    result = result.replace(/%一/g, '%1');
    result = result.replace(/%二/g, '%2');
    result = result.replace(/%三/g, '%3');
    result = result.replace(/%四/g, '%4');
    result = result.replace(/%五/g, '%5');
    result = result.replace(/%六/g, '%6');
    result = result.replace(/%七/g, '%7');
    result = result.replace(/%八/g, '%8');
    result = result.replace(/%九/g, '%9');

    // 处理其他中文数字（简单的个位数替换）
    const singleDigits: Record<string, string> = {
      '零': '0',
      '一': '1',
      '二': '2',
      '两': '2',
      '三': '3',
      '四': '4',
      '五': '5',
      '六': '6',
      '七': '7',
      '八': '8',
      '九': '9',
    };

    for (const [chinese, arabic] of Object.entries(singleDigits)) {
      result = result.replace(new RegExp(chinese, 'g'), arabic);
    }

    return result;
  }

  /**
   * 计算相似度
   * 组合多种算法
   */
  calculateSimilarity(s1: string, s2: string): number {
    if (!s1 || !s2) return 0;
    if (s1 === s2) return 1.0;

    // 计算多种相似度
    const jaroWinkler = this.jaroWinklerSimilarity(s1, s2);
    const levenshtein = this.levenshteinSimilarity(s1, s2);
    const ngram = this.ngramSimilarity(s1, s2, 2);

    // 加权平均
    // Jaro-Winkler 对前缀匹配较好，适合处理错别字
    // Levenshtein 对编辑距离敏感
    // N-gram 对子串匹配较好
    const similarity = jaroWinkler * 0.4 + levenshtein * 0.3 + ngram * 0.3;

    return Math.min(1.0, Math.max(0, similarity));
  }

  /**
   * Jaro-Winkler 相似度
   * 适合处理短字符串和轻微拼写错误
   */
  private jaroWinklerSimilarity(s1: string, s2: string): number {
    if (s1 === s2) return 1.0;
    if (!s1 || !s2) return 0;

    const len1 = s1.length;
    const len2 = s2.length;

    const matchDistance = Math.floor(Math.max(len1, len2) / 2) - 1;

    const s1Matches = new Array(len1).fill(false);
    const s2Matches = new Array(len2).fill(false);

    let matches = 0;
    let transpositions = 0;

    // 查找匹配字符
    for (let i = 0; i < len1; i++) {
      const start = Math.max(0, i - matchDistance);
      const end = Math.min(i + matchDistance + 1, len2);

      for (let j = start; j < end; j++) {
        if (s2Matches[j] || s1[i] !== s2[j]) continue;
        s1Matches[i] = true;
        s2Matches[j] = true;
        matches++;
        break;
      }
    }

    if (matches === 0) return 0;

    // 计算转置数
    let k = 0;
    for (let i = 0; i < len1; i++) {
      if (!s1Matches[i]) continue;
      while (!s2Matches[k]) k++;
      if (s1[i] !== s2[k]) transpositions++;
      k++;
    }

    const jaro = ((matches / len1) + (matches / len2) + ((matches - transpositions / 2) / matches)) / 3;

    // Jaro-Winkler 调整：前缀匹配
    let prefixLength = 0;
    for (let i = 0; i < Math.min(4, len1, len2); i++) {
      if (s1[i] === s2[i]) {
        prefixLength++;
      } else {
        break;
      }
    }

    const prefixScale = 0.1;
    return jaro + prefixLength * prefixScale * (1 - jaro);
  }

  /**
   * Levenshtein 编辑距离相似度
   */
  private levenshteinSimilarity(s1: string, s2: string): number {
    const len1 = s1.length;
    const len2 = s2.length;

    if (len1 === 0) return len2 === 0 ? 1.0 : 0;
    if (len2 === 0) return 0;

    const matrix: number[][] = [];

    for (let i = 0; i <= len1; i++) {
      matrix[i] = [i];
    }

    for (let j = 0; j <= len2; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= len1; i++) {
      for (let j = 1; j <= len2; j++) {
        const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
        matrix[i][j] = Math.min(
          matrix[i - 1][j] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j - 1] + cost
        );
      }
    }

    const distance = matrix[len1][len2];
    const maxLength = Math.max(len1, len2);

    return 1 - distance / maxLength;
  }

  /**
   * N-gram 相似度
   */
  private ngramSimilarity(s1: string, s2: string, n: number): number {
    const getNgrams = (str: string, n: number): string[] => {
      const ngrams: string[] = [];
      for (let i = 0; i <= str.length - n; i++) {
        ngrams.push(str.substring(i, i + n));
      }
      return ngrams;
    };

    const ngrams1 = getNgrams(s1, n);
    const ngrams2 = getNgrams(s2, n);

    if (ngrams1.length === 0 || ngrams2.length === 0) {
      return s1 === s2 ? 1.0 : 0;
    }

    const set1 = new Set(ngrams1);
    const set2 = new Set(ngrams2);

    const intersection = new Set([...set1].filter(x => set2.has(x)));
    const union = new Set([...set1, ...set2]);

    return intersection.size / union.size;
  }

  /**
   * 计算置信度
   */
  private calculateConfidence(similarity: number): number {
    if (similarity >= 0.95) return 1.0;
    if (similarity >= 0.85) return 0.9;
    if (similarity >= 0.75) return 0.7;
    if (similarity >= 0.6) return 0.5;
    return 0.3;
  }

  /**
   * 多空填空题逐空批改
   * @param userAnswers 用户各空答案数组
   * @param correctAnswers 标准各空答案数组
   * @param options 批改选项
   * @returns 各空批改结果及汇总
   */
  compareMultiBlanks(
    userAnswers: string[],
    correctAnswers: string[],
    options?: GradingOptions
  ): { blankResults: SemanticComparisonResult[]; correctCount: number; totalCount: number } {
    const blankResults: SemanticComparisonResult[] = [];
    let correctCount = 0;

    for (let i = 0; i < correctAnswers.length; i++) {
      const result = this.compareAnswers(
        userAnswers[i] || '',
        correctAnswers[i],
        options
      );
      blankResults.push(result);
      if (result.isMatch) correctCount++;
    }

    return {
      blankResults,
      correctCount,
      totalCount: correctAnswers.length
    };
  }

  /**
   * 批量比较答案
   * @param userAnswers 用户答案映射 { questionId: answer }
   * @param correctAnswers 正确答案映射 { questionId: { answer, options? } }
   * @param options 批改选项
   * @returns 每个题目的比较结果
   */
  batchCompare(
    userAnswers: Record<string, string>,
    correctAnswers: Record<string, { answer: string; options?: GradingOptions }>,
    globalOptions?: GradingOptions
  ): Record<string, SemanticComparisonResult> {
    const results: Record<string, SemanticComparisonResult> = {};

    for (const [questionId, correctData] of Object.entries(correctAnswers)) {
      const userAnswer = userAnswers[questionId] || '';
      const options = correctData.options || globalOptions;

      results[questionId] = this.compareAnswers(
        userAnswer,
        correctData.answer,
        options
      );
    }

    return results;
  }
}

export default new FillBlankGradingService();
