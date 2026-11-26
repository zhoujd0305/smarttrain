import axios from 'axios';
import { formatLLMError, logLLMError } from '../utils/llmError';
import ExamLearningReport from '../models/ExamLearningReport';
import ExamResult from '../models/ExamResult';
import Exam from '../models/Exam';
import Question from '../models/Question';
import { Op } from 'sequelize';

interface ExamHistoryData {
  attemptNumber: number;
  score: number;
  isPassed: boolean;
  createdAt: Date;
}

interface WrongQuestionData {
  questionId: string;
  questionContent: string;
  questionType: string;
  userAnswer: string;
  correctAnswer: string;
  analysis: string;
  knowledgePoint: string;
  difficulty: string;
  options?: string[];
}

interface CurrentExamData {
  examId: string;
  examTitle: string;
  score: number;
  isPassed: boolean;
  passingScore: number;
  durationUsed: number;
  durationTotal: number;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  wrongQuestions: WrongQuestionData[];
}

interface LearningReportInput {
  userId: string;
  examResultId: string;
  currentExam: CurrentExamData;
  examHistory: ExamHistoryData[];
}

interface LearningReportOutput {
  reportContent: string;
  examAnalysis: {
    overallAssessment: string;
    scoreAnalysis: string;
    timeAnalysis: string;
    accuracyAnalysis: string;
  };
  learningSuggestions: {
    immediateActions: string[];
    shortTermGoals: string[];
    longTermGoals: string[];
  };
  weakPoints: string[];
  strongPoints: string[];
  learningPlan: {
    phase1: { duration: string; focus: string; tasks: string[] };
    phase2: { duration: string; focus: string; tasks: string[] };
    phase3: { duration: string; focus: string; tasks: string[] };
  };
}

interface RetryConfig {
  maxRetries: number;
  initialDelay: number;
  maxDelay: number;
  backoffMultiplier: number;
}

class LearningReportService {
  private apiKey: string;
  private apiUrl: string;
  private model: string;
  private retryConfig: RetryConfig;

  constructor() {
    this.apiKey = process.env.COREGPU_API_KEY || '';
    this.apiUrl = process.env.COREGPU_API_URL || 'https://ai.api.coregpu.cn/v1/chat/completions';
    this.model = process.env.COREGPU_MODEL || 'DeepSeek-V4.1-Flash';
    this.retryConfig = {
      maxRetries: 3,
      initialDelay: 2000, // 2秒
      maxDelay: 30000,    // 30秒
      backoffMultiplier: 2
    };
  }

  /**
   * 生成个性化学习报告（带重试机制）
   * @param input 学习报告输入数据
   * @returns 生成的学习报告
   */
  async generateLearningReport(input: LearningReportInput): Promise<LearningReportOutput | null> {
    const startTime = Date.now();

    try {
      console.log(`[LearningReportService] Generating learning report for user ${input.userId}, exam ${input.currentExam.examId}, result ${input.examResultId}`);

      // 首先创建报告记录（标记为生成中）
      await this.createPendingReport(input);

      const prompt = this.buildPrompt(input);
      console.log(`[LearningReportService] Prompt built, length: ${prompt.length}`);

      // 使用重试机制调用AI API
      const response = await this.callAIWithRetry(prompt, startTime);
      
      if (!response) {
        console.error('[LearningReportService] Failed to get AI response after all retries');
        await this.updateReportStatus(input.examResultId, 'failed', 'AI服务调用失败');
        return null;
      }

      const responseTime = Date.now() - startTime;
      console.log(`[LearningReportService] AI API response received in ${responseTime}ms`);

      const generatedContent = response.choices[0].message.content;
      console.log(`[LearningReportService] AI response content length: ${generatedContent.length}`);

      const report = this.parseReportResponse(generatedContent);
      console.log(`[LearningReportService] Report parsed successfully`);

      // 保存报告到数据库
      console.log(`[LearningReportService] Saving report to database...`);
      await this.saveReport(input, report, responseTime);

      return report;
    } catch (error: any) {
      console.error('[LearningReportService] Error generating learning report:', error.message);
      await this.updateReportStatus(input.examResultId, 'failed', error.message);
      return null;
    }
  }

  /**
   * 创建待处理的报告记录
   */
  private async createPendingReport(input: LearningReportInput): Promise<void> {
    try {
      const existingReport = await ExamLearningReport.findOne({
        where: { examResultId: input.examResultId }
      });

      if (existingReport) {
        // 如果报告已存在且已生成，跳过
        if (existingReport.isGenerated) {
          console.log(`[LearningReportService] Report already exists and is generated for result ${input.examResultId}`);
          return;
        }
        // 更新为生成中状态
        await existingReport.update({
          isGenerated: false,
          generatedAt: null
        });
      } else {
        // 创建新的待处理记录
        await ExamLearningReport.create({
          examResultId: input.examResultId,
          userId: input.userId,
          examId: input.currentExam.examId,
          isGenerated: false,
          generatedAt: null,
          reportContent: '',
          examAnalysis: {},
          learningSuggestions: {},
          weakPoints: [],
          strongPoints: [],
          learningPlan: {}
        } as any);
      }
      console.log(`[LearningReportService] Created/updated pending report record for result ${input.examResultId}`);
    } catch (error: any) {
      console.error('[LearningReportService] Failed to create pending report:', error.message);
    }
  }

  /**
   * 更新报告状态
   */
  private async updateReportStatus(
    examResultId: string, 
    status: 'pending' | 'generated' | 'failed',
    errorMessage?: string
  ): Promise<void> {
    try {
      const report = await ExamLearningReport.findOne({
        where: { examResultId }
      });

      if (report) {
        const updateData: any = {
          isGenerated: status === 'generated',
          generatedAt: status === 'generated' ? new Date() : null
        };
        
        if (status === 'failed' && errorMessage) {
          updateData.reportContent = `生成失败: ${errorMessage}`;
        }

        await report.update(updateData);
        console.log(`[LearningReportService] Updated report status to ${status} for result ${examResultId}`);
      }
    } catch (error: any) {
      console.error('[LearningReportService] Failed to update report status:', error.message);
    }
  }

  /**
   * 带重试机制的AI API调用
   */
  private async callAIWithRetry(
    prompt: string, 
    startTime: number
  ): Promise<any | null> {
    let lastError: any;
    let delay = this.retryConfig.initialDelay;

    for (let attempt = 0; attempt <= this.retryConfig.maxRetries; attempt++) {
      try {
        console.log(`[LearningReportService] AI API call attempt ${attempt + 1}/${this.retryConfig.maxRetries + 1}`);
        
        // 检查API Key是否配置
        if (!this.apiKey) {
          throw new Error('COREGPU_API_KEY is not configured');
        }

        const response = await axios.post(
          this.apiUrl,
          {
            model: this.model,
            messages: [
              {
                role: 'system',
                content: '你是一位资深的教育专家和职业规划师，擅长分析学习数据并生成个性化的学习报告。你的报告专业、有针对性，能够帮助学习者明确自己的优势和不足，制定有效的学习计划。'
              },
              {
                role: 'user',
                content: prompt
              }
            ],
            temperature: 0.7,
            max_tokens: 4000,
            top_p: 0.95,
            response_format: { type: 'json_object' },
            // DeepSeek-V4.1 默认开启思考，报告要求直接输出 JSON，关闭思考避免
            // reasoning tokens 占用 max_tokens 导致 JSON 被截断
            ...(this.model.toLowerCase().startsWith('deepseek') &&
            process.env.COREGPU_ENABLE_THINKING !== 'true'
              ? { thinking: { type: 'disabled' } }
              : {})
          },
          {
            headers: {
              'Authorization': `Bearer ${this.apiKey}`,
              'Content-Type': 'application/json'
            },
            timeout: 120000
          }
        );

        if (!response.data || !response.data.choices || !response.data.choices[0]) {
          throw new Error('Invalid AI response structure');
        }

        console.log(`[LearningReportService] AI API call successful on attempt ${attempt + 1}`);
        return response.data;
      } catch (error: any) {
        lastError = error;
        const isLastAttempt = attempt === this.retryConfig.maxRetries;
        
        logLLMError('[LearningReportService] AI API call failed', error, {
          attempt: `${attempt + 1}/${this.retryConfig.maxRetries + 1}`,
          model: this.model,
        });

        // 如果是最后一次尝试，不再重试
        if (isLastAttempt) {
          break;
        }

        // 判断是否应该重试
        const shouldRetry = this.shouldRetryError(error);
        if (!shouldRetry) {
          console.log('[LearningReportService] Error is not retryable, aborting');
          break;
        }

        // 等待后重试
        console.log(`[LearningReportService] Waiting ${delay}ms before retry...`);
        await this.sleep(delay);
        
        // 增加延迟时间（指数退避）
        delay = Math.min(delay * this.retryConfig.backoffMultiplier, this.retryConfig.maxDelay);
      }
    }

    const detail = formatLLMError(lastError);
    console.error(`[LearningReportService] All ${this.retryConfig.maxRetries + 1} attempts failed: ${detail}`);
    // 把真实原因抛给上层，写入报告的失败信息，避免只显示“AI服务调用失败”
    throw new Error(`AI服务调用失败: ${detail}`);
  }

  /**
   * 判断错误是否应该重试
   */
  private shouldRetryError(error: any): boolean {
    // 网络错误应该重试
    if (!error.response) {
      return true;
    }

    const statusCode = error.response.status;
    
    // 以下HTTP状态码应该重试
    const retryableStatusCodes = [408, 429, 500, 502, 503, 504];
    if (retryableStatusCodes.includes(statusCode)) {
      return true;
    }

    // 401/403 认证错误不应该重试
    if (statusCode === 401 || statusCode === 403) {
      return false;
    }

    return false;
  }

  /**
   * 延迟函数
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 构建提示词
   */
  private buildPrompt(input: LearningReportInput): string {
    const { currentExam, examHistory } = input;
    
    // 构建错题信息
    const wrongQuestionsText = currentExam.wrongQuestions.map((q, index) => {
      let questionDetail = `
错题 ${index + 1}:
- 题目: ${q.questionContent}
- 题型: ${this.getQuestionTypeText(q.questionType)}
- 难度: ${this.getDifficultyText(q.difficulty)}
- 你的答案: ${q.userAnswer || '未作答'}
- 正确答案: ${q.correctAnswer}
- 知识点: ${q.knowledgePoint || '未标注'}
- 题目解析: ${q.analysis || '暂无解析'}
`;
      if (q.options && q.options.length > 0) {
        questionDetail += `- 选项: ${q.options.join(', ')}\n`;
      }
      return questionDetail;
    }).join('\n---\n');

    // 构建历史考试信息
    const historyText = examHistory.length > 0
      ? examHistory.map(h => `- 第${h.attemptNumber}次考试: ${h.score}分 (${h.isPassed ? '通过' : '未通过'}), 考试时间: ${h.createdAt.toLocaleString()}\n`).join('')
      : '无历史考试记录';

    // 计算用时分析
    const timeAnalysis = this.analyzeTimeUsage(currentExam.durationUsed, currentExam.durationTotal);

    return `# 个性化学习报告生成任务

## 考试基本信息
- 考试名称: ${currentExam.examTitle}
- 本次得分: ${currentExam.score}分 (满分100分)
- 及格分数线: ${currentExam.passingScore}分
- 是否通过: ${currentExam.isPassed ? '通过 ✓' : '未通过 ✗'}
- 答题用时: ${Math.floor(currentExam.durationUsed / 60)}分${currentExam.durationUsed % 60}秒 / ${Math.floor(currentExam.durationTotal / 60)}分钟
- 总题数: ${currentExam.totalQuestions}题
- 答对: ${currentExam.correctCount}题
- 答错: ${currentExam.wrongCount}题
- 正确率: ${((currentExam.correctCount / currentExam.totalQuestions) * 100).toFixed(1)}%

## 历史考试情况
${historyText}

## 用时分析
${timeAnalysis}

## 错题详情
${wrongQuestionsText || '本次考试没有错题，表现优秀！'}

## 任务要求
请基于以上考试数据，生成一份专业的个性化学习报告。报告必须包含以下内容，并以JSON格式输出：

### 1. 考试情况分析 (examAnalysis)
- overallAssessment: 整体评价（200字左右，综合评价本次考试表现）
- scoreAnalysis: 得分分析（分析得分情况，与及格线对比，与历史成绩对比）
- timeAnalysis: 用时分析（分析答题节奏是否合理）
- accuracyAnalysis: 正确率分析（分析各题型正确率，找出薄弱环节）

### 2. 薄弱知识点 (weakPoints)
数组格式，列出3-5个需要加强的知识点

### 3. 掌握良好的知识点 (strongPoints)
数组格式，列出2-4个掌握良好的知识点

### 4. 学习建议 (learningSuggestions)
- immediateActions: 立即行动项（3-5条，可以马上执行的具体行动）
- shortTermGoals: 短期目标（2-3条，1-2周内达成的目标）
- longTermGoals: 长期目标（2-3条，1个月内达成的目标）

### 5. 学习计划 (learningPlan)
分三个阶段的学习计划：
- phase1: 第一阶段（第1周）- 包含duration、focus、tasks数组
- phase2: 第二阶段（第2周）- 包含duration、focus、tasks数组
- phase3: 第三阶段（第3-4周）- 包含duration、focus、tasks数组

### 6. 完整报告内容 (reportContent)
以Markdown格式编写完整的、可直接展示给用户的学习报告正文，包含：
- 标题和问候语
- 考试概况总结
- 详细分析（分点列出）
- 个性化建议
- 结语

## 输出格式要求
必须严格按照以下JSON格式输出，确保可以被JSON.parse解析：

\`\`\`json
{
  "reportContent": "完整的Markdown格式报告内容...",
  "examAnalysis": {
    "overallAssessment": "整体评价...",
    "scoreAnalysis": "得分分析...",
    "timeAnalysis": "用时分析...",
    "accuracyAnalysis": "正确率分析..."
  },
  "weakPoints": ["知识点1", "知识点2", "知识点3"],
  "strongPoints": ["知识点1", "知识点2"],
  "learningSuggestions": {
    "immediateActions": ["行动1", "行动2", "行动3"],
    "shortTermGoals": ["目标1", "目标2"],
    "longTermGoals": ["目标1", "目标2"]
  },
  "learningPlan": {
    "phase1": {
      "duration": "第1周",
      "focus": "重点内容...",
      "tasks": ["任务1", "任务2", "任务3"]
    },
    "phase2": {
      "duration": "第2周",
      "focus": "重点内容...",
      "tasks": ["任务1", "任务2"]
    },
    "phase3": {
      "duration": "第3-4周",
      "focus": "重点内容...",
      "tasks": ["任务1", "任务2", "任务3"]
    }
  }
}
\`\`\`

## 重要提示
1. 报告内容要专业、有针对性，避免空泛的套话
2. 针对错题分析具体原因，给出改进建议
3. 学习计划要切实可行，任务要具体明确
4. 结语中的鼓励性语言要真诚，增强学习者的信心
5. 如果考试满分，重点强调保持优势和挑战更高目标
6. 确保JSON格式完全正确，没有语法错误

现在开始生成学习报告：`;
  }

  /**
   * 解析AI响应
   */
  private parseReportResponse(content: string): LearningReportOutput {
    try {
      // 清理Markdown代码块
      const cleanedContent = content.replace(/```json\s*|\s*```/g, '').trim();
      const parsed = JSON.parse(cleanedContent);
      
      return {
        reportContent: parsed.reportContent || '',
        examAnalysis: parsed.examAnalysis || {
          overallAssessment: '',
          scoreAnalysis: '',
          timeAnalysis: '',
          accuracyAnalysis: ''
        },
        learningSuggestions: parsed.learningSuggestions || {
          immediateActions: [],
          shortTermGoals: [],
          longTermGoals: []
        },
        weakPoints: parsed.weakPoints || [],
        strongPoints: parsed.strongPoints || [],
        learningPlan: parsed.learningPlan || {
          phase1: { duration: '', focus: '', tasks: [] },
          phase2: { duration: '', focus: '', tasks: [] },
          phase3: { duration: '', focus: '', tasks: [] }
        }
      };
    } catch (error) {
      console.error('[LearningReportService] Failed to parse AI response:', error);
      // 返回默认结构
      return {
        reportContent: content,
        examAnalysis: {
          overallAssessment: '解析失败',
          scoreAnalysis: '',
          timeAnalysis: '',
          accuracyAnalysis: ''
        },
        learningSuggestions: {
          immediateActions: [],
          shortTermGoals: [],
          longTermGoals: []
        },
        weakPoints: [],
        strongPoints: [],
        learningPlan: {
          phase1: { duration: '', focus: '', tasks: [] },
          phase2: { duration: '', focus: '', tasks: [] },
          phase3: { duration: '', focus: '', tasks: [] }
        }
      };
    }
  }

  /**
   * 保存报告到数据库
   */
  private async saveReport(
    input: LearningReportInput,
    report: LearningReportOutput,
    responseTime: number
  ): Promise<void> {
    try {
      console.log(`[LearningReportService] Creating report record for result ${input.examResultId}`);
      console.log(`[LearningReportService] Data: userId=${input.userId}, examId=${input.currentExam.examId}`);

      const reportData = {
        examResultId: input.examResultId,
        userId: input.userId,
        examId: input.currentExam.examId,
        reportContent: report.reportContent,
        examAnalysis: report.examAnalysis,
        learningSuggestions: report.learningSuggestions,
        weakPoints: report.weakPoints,
        strongPoints: report.strongPoints,
        learningPlan: report.learningPlan,
        aiModel: this.model,
        aiResponseTime: responseTime,
        isGenerated: true,
        generatedAt: new Date()
      };

      // 使用upsert确保记录存在
      const existingReport = await ExamLearningReport.findOne({
        where: { examResultId: input.examResultId }
      });

      if (existingReport) {
        await existingReport.update(reportData);
        console.log(`[LearningReportService] Report updated successfully with id: ${existingReport.id}`);
      } else {
        const created = await ExamLearningReport.create(reportData as any);
        console.log(`[LearningReportService] Report created successfully with id: ${created.id}`);
      }
    } catch (error: any) {
      console.error('[LearningReportService] Failed to save report:', error.message);
      if (error.errors) {
        console.error('[LearningReportService] Validation errors:', JSON.stringify(error.errors.map((e: any) => ({ field: e.path, message: e.message }))));
      }
      throw error; // 重新抛出错误以便上层捕获
    }
  }

  /**
   * 获取用户的历史考试数据
   */
  async getUserExamHistory(userId: string, examId: string, excludeResultId?: string): Promise<ExamHistoryData[]> {
    try {
      const whereClause: any = {
        userId,
        examId,
        isPassed: { [Op.not]: null }
      };
      
      if (excludeResultId) {
        whereClause.id = { [Op.ne]: excludeResultId };
      }
      
      const results = await ExamResult.findAll({
        where: whereClause,
        order: [['createdAt', 'ASC']],
        attributes: ['attemptNumber', 'score', 'isPassed', 'createdAt']
      });
      
      return results.map(r => ({
        attemptNumber: r.attemptNumber,
        score: r.score,
        isPassed: r.isPassed,
        createdAt: r.createdAt
      }));
    } catch (error) {
      console.error('[LearningReportService] Failed to get exam history:', error);
      return [];
    }
  }

  /**
   * 获取错题详情
   */
  async getWrongQuestions(
    examId: string,
    answers: Record<string, string>,
    questions: Question[]
  ): Promise<WrongQuestionData[]> {
    const wrongQuestions: WrongQuestionData[] = [];
    
    for (const question of questions) {
      const userAnswer = answers[question.id];
      const isCorrect = userAnswer === question.correctAnswer;
      
      if (!isCorrect) {
        wrongQuestions.push({
          questionId: question.id,
          questionContent: question.questionContent,
          questionType: question.questionType,
          userAnswer: userAnswer || '',
          correctAnswer: question.correctAnswer,
          analysis: question.analysis || '',
          knowledgePoint: question.knowledgePoint || '',
          difficulty: question.difficulty,
          options: question.options || []
        });
      }
    }
    
    return wrongQuestions;
  }

  /**
   * 获取学习报告
   */
  async getLearningReport(examResultId: string): Promise<ExamLearningReport | null> {
    try {
      console.log(`[LearningReportService] getLearningReport called with examResultId: ${examResultId}`);
      const report = await ExamLearningReport.findOne({
        where: { examResultId }
      });
      console.log(`[LearningReportService] getLearningReport result:`, report ? `found (id: ${report.id}, isGenerated: ${report.isGenerated})` : 'not found');
      return report;
    } catch (error) {
      console.error('[LearningReportService] Failed to get learning report:', error);
      return null;
    }
  }

  /**
   * 获取用户所有学习报告
   */
  async getUserLearningReports(userId: string, options?: { limit?: number; offset?: number }): Promise<{ reports: ExamLearningReport[]; total: number }> {
    try {
      const { count, rows } = await ExamLearningReport.findAndCountAll({
        where: { userId, isGenerated: true },
        order: [['generatedAt', 'DESC']],
        limit: options?.limit,
        offset: options?.offset,
        include: [
          {
            model: Exam,
            as: 'exam',
            attributes: ['title']
          }
        ]
      });
      
      return { reports: rows, total: count };
    } catch (error) {
      console.error('[LearningReportService] Failed to get user learning reports:', error);
      return { reports: [], total: 0 };
    }
  }

  /**
   * 检查报告生成状态
   */
  async checkReportStatus(examResultId: string): Promise<{
    exists: boolean;
    isGenerated: boolean;
    isGenerating: boolean;
    failed: boolean;
  }> {
    try {
      const report = await ExamLearningReport.findOne({
        where: { examResultId }
      });

      if (!report) {
        return { exists: false, isGenerated: false, isGenerating: false, failed: false };
      }

      const isGenerated = report.isGenerated;
      const reportContent = report.reportContent || '';
      const failed = reportContent.startsWith('生成失败:');

      return {
        exists: true,
        isGenerated,
        isGenerating: !isGenerated && !failed,
        failed
      };
    } catch (error) {
      console.error('[LearningReportService] Failed to check report status:', error);
      return { exists: false, isGenerated: false, isGenerating: false, failed: false };
    }
  }

  /**
   * 分析用时情况
   */
  private analyzeTimeUsage(used: number, total: number): string {
    const usedMinutes = Math.floor(used / 60);
    const totalMinutes = Math.floor(total / 60);
    const usagePercent = (used / total) * 100;
    
    let analysis = `本次考试用时${usedMinutes}分${used % 60}秒，占总时长${totalMinutes}分钟的${usagePercent.toFixed(1)}%。`;
    
    if (usagePercent < 30) {
      analysis += ' 答题速度较快，但可能存在审题不够仔细的情况，建议适当放慢速度。';
    } else if (usagePercent < 70) {
      analysis += ' 答题节奏适中，时间把控良好。';
    } else if (usagePercent < 90) {
      analysis += ' 答题用时较长，部分题目可能存在理解困难，建议加强相关知识点的学习。';
    } else {
      analysis += ' 答题时间较为紧张，建议加强练习以提高答题速度和准确率。';
    }
    
    return analysis;
  }

  /**
   * 获取题型文本
   */
  private getQuestionTypeText(type: string): string {
    const typeMap: Record<string, string> = {
      'single': '单选题',
      'multiple': '多选题',
      'judgment': '判断题',
      'fill': '填空题（单空）',
      'fill_multi': '填空题（多空）',
      'essay': '问答题'
    };
    return typeMap[type] || type;
  }

  /**
   * 获取难度文本
   */
  private getDifficultyText(difficulty: string): string {
    const difficultyMap: Record<string, string> = {
      'easy': '简单',
      'medium': '中等',
      'hard': '困难'
    };
    return difficultyMap[difficulty] || difficulty;
  }
}

export default new LearningReportService();
