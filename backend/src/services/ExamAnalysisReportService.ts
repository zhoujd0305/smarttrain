import axios from 'axios';
import { formatLLMError, logLLMError } from '../utils/llmError';
import ExamAnalysisReport from '../models/ExamAnalysisReport';
import ExamAnalysisReportExam from '../models/ExamAnalysisReportExam';
import Exam from '../models/Exam';
import ExamResult from '../models/ExamResult';
import Question from '../models/Question';
import User from '../models/User';
import { Op } from 'sequelize';
import { createSystemLog } from '../utils/systemLog';

interface ExamData {
  id: string;
  title: string;
  totalQuestions: number;
  passingScore: number;
  durationMinutes: number;
}

interface ParticipantData {
  userId: string;
  userName: string;
  department: string;
  score: number;
  isPassed: boolean;
  attemptNumber: number;
  durationUsed: number;
  answers: Record<string, string>;
}

interface WrongQuestionData {
  questionId: string;
  questionContent: string;
  questionType: string;
  questionTypeLabel: string;
  knowledgePoint: string;
  wrongCount: number;
  correctAnswer: string;
  options?: string[];
  difficulty: string;
  wrongRate: number;
}

interface SingleExamAnalysisInput {
  exam: ExamData;
  participants: ParticipantData[];
  wrongQuestions: WrongQuestionData[];
  departmentStats: Record<string, { total: number; passed: number; avgScore: number }>;
  overallStats: {
    totalParticipants: number;
    passedCount: number;
    failedCount: number;
    avgScore: number;
    avgDuration: number;
    avgAttempts: number;
    passRate: number;
  };
}

interface MultipleExamAnalysisInput {
  exams: ExamData[];
  examStats: Record<string, {
    exam: ExamData;
    participants: ParticipantData[];
    overallStats: {
      totalParticipants: number;
      passedCount: number;
      avgScore: number;
      passRate: number;
    };
  }>;
  crossExamStats: {
    topPerformers: Array<{ userId: string; userName: string; department: string; avgScore: number; examsTaken: number }>;
    weakPerformers: Array<{ userId: string; userName: string; department: string; avgScore: number; examsTaken: number }>;
    departmentComparison: Record<string, { avgScore: number; passRate: number; totalParticipants: number }>;
  };
}

interface RetryConfig {
  maxRetries: number;
  initialDelay: number;
  maxDelay: number;
  backoffMultiplier: number;
}

class ExamAnalysisReportService {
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
      initialDelay: 2000,
      maxDelay: 30000,
      backoffMultiplier: 2,
    };
  }

  /**
   * 创建考情分析报告（异步生成）
   */
  async createReport(
    adminId: string,
    examIds: string[],
    reportType: 'single' | 'multiple',
    adminInfo?: { username?: string; userRole?: string }
  ): Promise<ExamAnalysisReport> {
    try {
      // 获取考试信息
      const exams = await Exam.findAll({
        where: { id: { [Op.in]: examIds } },
      });

      if (exams.length === 0) {
        throw new Error('未找到指定的考试');
      }

      // 生成报告标题
      const title = this.generateReportTitle(exams, reportType);

      // 创建报告记录
      const report = await ExamAnalysisReport.create({
        reportType,
        title,
        adminId,
        reportContent: '',
        status: 'generating',
      } as any);

      // 创建考试关联记录
      await Promise.all(
        exams.map((exam) =>
          ExamAnalysisReportExam.create({
            reportId: report.id,
            examId: exam.id,
          } as any)
        )
      );

      // 记录系统日志 - 报告生成开始
      await createSystemLog({
        userId: adminId,
        username: adminInfo?.username || null,
        userRole: adminInfo?.userRole || null,
        eventCategory: 'DATA',
        operationType: 'REPORT_GENERATE',
        operationDesc: `开始生成考情分析报告: ${title}`,
        targetId: report.id,
        targetType: 'EXAM_ANALYSIS_REPORT',
        targetName: title,
        metadata: {
          reportType,
          examIds,
          examTitles: exams.map(e => e.title),
          examCount: exams.length,
          notes: '报告生成中',
        },
        status: 'PENDING',
      });

      // 异步生成报告
      this.generateReportAsync(report.id, examIds, reportType, adminId, adminInfo);

      return report;
    } catch (error: any) {
      console.error('[ExamAnalysisReportService] Failed to create report:', error.message);

      // 记录系统日志 - 报告生成失败
      await createSystemLog({
        userId: adminId,
        username: adminInfo?.username || null,
        userRole: adminInfo?.userRole || null,
        eventCategory: 'DATA',
        operationType: 'REPORT_GENERATE',
        operationDesc: `创建考情分析报告失败`,
        metadata: {
          reportType,
          examIds,
          errorMessage: error.message,
        },
        status: 'FAILURE',
        errorMessage: error.message,
      });

      throw error;
    }
  }

  /**
   * 异步生成报告
   */
  private async generateReportAsync(
    reportId: string,
    examIds: string[],
    reportType: 'single' | 'multiple',
    adminId?: string,
    adminInfo?: { username?: string; userRole?: string }
  ): Promise<void> {
    const startTime = Date.now();

    try {
      console.log(`[ExamAnalysisReportService] Starting report generation for ${reportId}`);

      let reportContent: string;
      let analysisData: any;

      if (reportType === 'single') {
        // 单门考试纵向分析
        const analysisInput = await this.prepareSingleExamAnalysis(examIds[0]);
        const prompt = this.buildSingleExamPrompt(analysisInput);
        const response = await this.callAIWithRetry(prompt, startTime);

        if (!response) {
          throw new Error('AI服务调用失败');
        }

        const generatedContent = response.choices[0].message.content;
        const parsed = this.parseAIResponse(generatedContent);
        reportContent = parsed.reportContent;
        analysisData = parsed.analysisData;
      } else {
        // 多门考试横向分析
        const analysisInput = await this.prepareMultipleExamAnalysis(examIds);
        const prompt = this.buildMultipleExamPrompt(analysisInput);
        const response = await this.callAIWithRetry(prompt, startTime);

        if (!response) {
          throw new Error('AI服务调用失败');
        }

        const generatedContent = response.choices[0].message.content;
        const parsed = this.parseAIResponse(generatedContent);
        reportContent = parsed.reportContent;
        analysisData = parsed.analysisData;
      }

      const responseTime = Date.now() - startTime;

      // 更新报告记录
      await ExamAnalysisReport.update(
        {
          reportContent,
          analysisData,
          aiResponseTime: responseTime,
          status: 'completed',
          generatedAt: new Date(),
        },
        { where: { id: reportId } }
      );

      // 记录系统日志 - 报告生成成功
      if (adminId) {
        await createSystemLog({
          userId: adminId,
          username: adminInfo?.username || null,
          userRole: adminInfo?.userRole || null,
          eventCategory: 'DATA',
          operationType: 'REPORT_GENERATE',
          operationDesc: `考情分析报告生成成功`,
          targetId: reportId,
          targetType: 'EXAM_ANALYSIS_REPORT',
          targetName: analysisData?.title || '考情分析报告',
          metadata: {
            reportType,
            examIds,
            aiResponseTime: responseTime,
            notes: '报告生成完成',
          },
          status: 'SUCCESS',
        });
      }

      console.log(`[ExamAnalysisReportService] Report ${reportId} generated successfully in ${responseTime}ms`);
    } catch (error: any) {
      console.error(`[ExamAnalysisReportService] Failed to generate report ${reportId}:`, error.message);

      // 更新报告状态为失败
      await ExamAnalysisReport.update(
        {
          status: 'failed',
          errorMessage: error.message,
        },
        { where: { id: reportId } }
      );

      // 记录系统日志 - 报告生成失败
      if (adminId) {
        await createSystemLog({
          userId: adminId,
          username: adminInfo?.username || null,
          userRole: adminInfo?.userRole || null,
          eventCategory: 'DATA',
          operationType: 'REPORT_GENERATE',
          operationDesc: `考情分析报告生成失败`,
          targetId: reportId,
          targetType: 'EXAM_ANALYSIS_REPORT',
          metadata: {
            reportType,
            examIds,
            errorMessage: error.message,
          },
          status: 'FAILURE',
          errorMessage: error.message,
        });
      }
    }
  }

  /**
   * 准备单门考试分析数据
   */
  private async prepareSingleExamAnalysis(examId: string): Promise<SingleExamAnalysisInput> {
    // 获取考试信息
    const exam = await Exam.findByPk(examId);
    if (!exam) {
      throw new Error('考试不存在');
    }

    // 获取所有考试结果
    const examResults = await ExamResult.findAll({
      where: { examId },
    });

    // 获取所有相关用户信息
    const userIds = [...new Set(examResults.map((r) => r.userId))];
    const users = await User.findAll({
      where: { id: { [Op.in]: userIds } },
      attributes: ['id', 'name', 'department'],
    });
    const userMap = new Map(users.map((u) => [u.id, u]));

    // 准备参与者数据
    const participants: ParticipantData[] = examResults.map((result) => {
      const user = userMap.get(result.userId);
      return {
        userId: result.userId,
        userName: user?.name || '未知用户',
        department: user?.department || '未分配',
        score: result.score,
        isPassed: result.isPassed,
        attemptNumber: result.attemptNumber,
        durationUsed: result.durationUsed || 0,
        answers: result.answers || {},
      };
    });

    // 计算统计数据
    const totalParticipants = participants.length;
    const passedCount = participants.filter((p) => p.isPassed).length;
    const failedCount = totalParticipants - passedCount;
    const avgScore = totalParticipants > 0
      ? participants.reduce((sum, p) => sum + p.score, 0) / totalParticipants
      : 0;
    const avgDuration = totalParticipants > 0
      ? participants.reduce((sum, p) => sum + p.durationUsed, 0) / totalParticipants
      : 0;
    const avgAttempts = totalParticipants > 0
      ? participants.reduce((sum, p) => sum + p.attemptNumber, 0) / totalParticipants
      : 0;

    // 部门统计
    const departmentStats: Record<string, { total: number; passed: number; avgScore: number }> = {};
    participants.forEach((p) => {
      if (!departmentStats[p.department]) {
        departmentStats[p.department] = { total: 0, passed: 0, avgScore: 0 };
      }
      departmentStats[p.department].total++;
      if (p.isPassed) {
        departmentStats[p.department].passed++;
      }
    });
    
    // 计算各部门平均分
    Object.keys(departmentStats).forEach((dept) => {
      const deptParticipants = participants.filter((p) => p.department === dept);
      departmentStats[dept].avgScore = deptParticipants.reduce((sum, p) => sum + p.score, 0) / deptParticipants.length;
    });

    // 错题统计
    const questions = await Question.findAll({ where: { examId } });
    const wrongQuestions: WrongQuestionData[] = [];

    // 题型标签映射
    const questionTypeLabels: Record<string, string> = {
      'single': '单选题',
      'multiple': '多选题',
      'judgment': '判断题',
      'fill': '填空题（单空）',
      'fill_multi': '填空题（多空）',
      'essay': '问答题'
    };

    // 难度标签映射
    const difficultyLabels: Record<string, string> = {
      'easy': '简单',
      'medium': '中等',
      'hard': '困难'
    };

    for (const question of questions) {
      let wrongCount = 0;
      for (const result of examResults) {
        const answers = result.answers || {};
        const userAnswer = answers[question.id];
        const correctAnswer = question.correctAnswer;

        let isWrong = false;
        if (question.questionType === 'multiple') {
          // 多选题：解析为数组后排序比较
          const userAnswers = String(userAnswer || '').split(/[,，]/).map((s: string) => s.trim()).filter(Boolean);
          const correctAnswers = String(correctAnswer || '').split(/[,，]/).map((s: string) => s.trim()).filter(Boolean);
          const userSet = new Set(userAnswers);
          const correctSet = new Set(correctAnswers);
          isWrong = userSet.size !== correctSet.size || !userAnswers.every((a: string) => correctSet.has(a));
        } else {
          isWrong = String(userAnswer || '').trim() !== String(correctAnswer || '').trim();
        }

        if (isWrong) {
          wrongCount++;
        }
      }

      if (wrongCount > 0) {
        const wrongRate = totalParticipants > 0 ? Math.round((wrongCount / totalParticipants) * 10000) / 100 : 0;
        wrongQuestions.push({
          questionId: question.id,
          questionContent: question.questionContent,
          questionType: question.questionType,
          questionTypeLabel: questionTypeLabels[question.questionType] || '未知题型',
          knowledgePoint: question.knowledgePoint || '未标注',
          wrongCount,
          correctAnswer: question.correctAnswer,
          options: question.options || [],
          difficulty: question.difficulty,
          wrongRate,
        });
      }
    }

    // 按错题率排序（优先显示错误率高的题目）
    wrongQuestions.sort((a, b) => b.wrongRate - a.wrongRate);

    return {
      exam: {
        id: exam.id,
        title: exam.title,
        totalQuestions: exam.totalQuestions,
        passingScore: exam.passingScore,
        durationMinutes: exam.durationMinutes,
      },
      participants,
      wrongQuestions: wrongQuestions.slice(0, 20), // 取前20道错题
      departmentStats,
      overallStats: {
        totalParticipants,
        passedCount,
        failedCount,
        avgScore: Math.round(avgScore * 100) / 100,
        avgDuration: Math.round(avgDuration * 100) / 100,
        avgAttempts: Math.round(avgAttempts * 100) / 100,
        passRate: totalParticipants > 0 ? Math.round((passedCount / totalParticipants) * 10000) / 100 : 0,
      },
    };
  }

  /**
   * 准备多门考试分析数据
   */
  private async prepareMultipleExamAnalysis(examIds: string[]): Promise<MultipleExamAnalysisInput> {
    const exams = await Exam.findAll({
      where: { id: { [Op.in]: examIds } },
    });

    const examStats: MultipleExamAnalysisInput['examStats'] = {};
    const allParticipants = new Map<string, { user: User; scores: number[]; examsTaken: number }>();

    for (const exam of exams) {
      const examResults = await ExamResult.findAll({
        where: { examId: exam.id },
      });

      const userIds = [...new Set(examResults.map((r) => r.userId))];
      const users = await User.findAll({
        where: { id: { [Op.in]: userIds } },
        attributes: ['id', 'name', 'department'],
      });
      const userMap = new Map(users.map((u) => [u.id, u]));

      const participants: ParticipantData[] = examResults.map((result) => {
        const user = userMap.get(result.userId);
        return {
          userId: result.userId,
          userName: user?.name || '未知用户',
          department: user?.department || '未分配',
          score: result.score,
          isPassed: result.isPassed,
          attemptNumber: result.attemptNumber,
          durationUsed: result.durationUsed || 0,
          answers: result.answers || {},
        };
      });

      // 收集用户数据用于跨考试统计
      participants.forEach((p) => {
        const user = userMap.get(p.userId);
        if (user) {
          if (!allParticipants.has(p.userId)) {
            allParticipants.set(p.userId, { user, scores: [], examsTaken: 0 });
          }
          const data = allParticipants.get(p.userId)!;
          data.scores.push(p.score);
          data.examsTaken++;
        }
      });

      const totalParticipants = participants.length;
      const passedCount = participants.filter((p) => p.isPassed).length;
      const avgScore = totalParticipants > 0
        ? participants.reduce((sum, p) => sum + p.score, 0) / totalParticipants
        : 0;

      examStats[exam.id] = {
        exam: {
          id: exam.id,
          title: exam.title,
          totalQuestions: exam.totalQuestions,
          passingScore: exam.passingScore,
          durationMinutes: exam.durationMinutes,
        },
        participants,
        overallStats: {
          totalParticipants,
          passedCount,
          avgScore: Math.round(avgScore * 100) / 100,
          passRate: totalParticipants > 0 ? Math.round((passedCount / totalParticipants) * 10000) / 100 : 0,
        },
      };
    }

    // 计算跨考试统计
    const participantArray = Array.from(allParticipants.entries());
    
    // 计算平均成绩并排序
    const sortedByAvgScore = participantArray
      .map(([userId, data]) => ({
        userId,
        userName: data.user.name || '未知用户',
        department: data.user.department || '未分配',
        avgScore: data.scores.reduce((sum, s) => sum + s, 0) / data.scores.length,
        examsTaken: data.examsTaken,
      }))
      .sort((a, b) => b.avgScore - a.avgScore);

    const topPerformers = sortedByAvgScore.slice(0, 3);
    const weakPerformers = sortedByAvgScore.slice(-3).reverse();

    // 部门对比统计
    const departmentComparison: Record<string, { avgScore: number; passRate: number; totalParticipants: number }> = {};
    
    Object.values(examStats).forEach((stat) => {
      stat.participants.forEach((p) => {
        if (!departmentComparison[p.department]) {
          departmentComparison[p.department] = { avgScore: 0, passRate: 0, totalParticipants: 0 };
        }
        departmentComparison[p.department].totalParticipants++;
        departmentComparison[p.department].avgScore += p.score;
        if (p.isPassed) {
          departmentComparison[p.department].passRate++;
        }
      });
    });

    // 计算平均值
    Object.keys(departmentComparison).forEach((dept) => {
      const data = departmentComparison[dept];
      data.avgScore = Math.round((data.avgScore / data.totalParticipants) * 100) / 100;
      data.passRate = Math.round((data.passRate / data.totalParticipants) * 10000) / 100;
    });

    return {
      exams: exams.map((e) => ({
        id: e.id,
        title: e.title,
        totalQuestions: e.totalQuestions,
        passingScore: e.passingScore,
        durationMinutes: e.durationMinutes,
      })),
      examStats,
      crossExamStats: {
        topPerformers,
        weakPerformers,
        departmentComparison,
      },
    };
  }

  /**
   * 构建单门考试分析提示词
   */
  private buildSingleExamPrompt(input: SingleExamAnalysisInput): string {
    const { exam, participants, wrongQuestions, departmentStats, overallStats } = input;

    // 难度标签映射
    const difficultyLabels: Record<string, string> = {
      'easy': '简单',
      'medium': '中等',
      'hard': '困难'
    };

    const participantsList = participants
      .map(
        (p, index) =>
          `${index + 1}. ${p.userName} (${p.department}) - 分数: ${Math.round(p.score)}分, ${
            p.isPassed ? '通过' : '未通过'
          }, 用时: ${Math.floor(p.durationUsed / 60)}分${p.durationUsed % 60}秒, 尝试次数: ${p.attemptNumber}次`
      )
      .join('\n');

    const departmentList = Object.entries(departmentStats)
      .map(
        ([dept, stats]) =>
          `- ${dept}: 参与人数 ${stats.total}, 通过人数 ${stats.passed}, 通过率 ${
            stats.total > 0 ? Math.round((stats.passed / stats.total) * 100) : 0
          }%, 平均分 ${Math.round(stats.avgScore * 100) / 100}分`
      )
      .join('\n');

    const wrongQuestionsList = wrongQuestions
      .slice(0, 15)
      .map(
        (q, index) =>
          `${index + 1}. 【${q.questionTypeLabel}】${q.questionContent.substring(0, 150)}${
            q.questionContent.length > 150 ? '...' : ''
          }\n   - 知识点: ${q.knowledgePoint}\n   - 难度: ${difficultyLabels[q.difficulty] || q.difficulty}\n   - 错误人数: ${q.wrongCount}人 (${q.wrongRate}%)\n   - 正确答案: ${q.correctAnswer.substring(0, 100)}${q.correctAnswer.length > 100 ? '...' : ''}`
      )
      .join('\n');

    // 识别需要重点关注的学员（未通过且成绩较差）
    const needAttentionStudents = participants
      .filter((p) => !p.isPassed && p.score < exam.passingScore * 0.8)
      .sort((a, b) => a.score - b.score)
      .slice(0, 5)
      .map((p) => `- ${p.userName} (${p.department}): ${Math.round(p.score)}分`)
      .join('\n');

    // 识别表现优秀的学员
    const excellentStudents = participants
      .filter((p) => p.isPassed && p.score >= 90)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((p) => `- ${p.userName} (${p.department}): ${Math.round(p.score)}分`)
      .join('\n');

    return `# 考情分析报告生成任务 - 单门考试纵向分析

## 考试基本信息
- 考试名称: ${exam.title}
- 题目总数: ${exam.totalQuestions}题
- 及格分数线: ${exam.passingScore}分
- 考试时长: ${exam.durationMinutes}分钟

## 整体考试数据
- 参与人数: ${overallStats.totalParticipants}人
- 通过人数: ${overallStats.passedCount}人
- 未通过人数: ${overallStats.failedCount}人
- 平均分: ${overallStats.avgScore}分
- 平均用时: ${Math.floor(overallStats.avgDuration / 60)}分${Math.round(overallStats.avgDuration % 60)}秒
- 平均尝试次数: ${overallStats.avgAttempts}次
- 通过率: ${overallStats.passRate}%

## 学员考试情况明细
${participantsList || '暂无数据'}

## 分部门考试情况
${departmentList || '暂无数据'}

## 错题分布分析（错误人数最多的题目）
${wrongQuestionsList || '暂无错题数据'}

## 需要重点关注的学员（未通过且成绩较差）
${needAttentionStudents || '暂无需特别关注的学员'}

## 表现优秀的学员（高分通过）
${excellentStudents || '暂无高分学员'}

## 任务要求
请基于以上考试数据，生成一份专业的考情分析报告。报告必须包含以下内容，并以JSON格式输出：

### 1. 学员考试通过情况分析
- 整体通过率分析
- 平均分数、平均使用次数、平均所用时长分析
- 成绩分布情况

### 2. 分部门考试通过情况数据分析
- 各部门通过率对比
- 各部门平均分对比
- 部门间差异分析

### 3. 学员考试错题分布分析
- 高频错题分析（前10道）
- 错误率统计
- 题目难度分析

### 4. 学员薄弱知识点分析
- 识别薄弱知识点（基于错题关联的知识点）
- 提供巩固建议

### 5. 培训建议
- 针对培训管理团队的培训加强建议
- 如何提升整体通过率
- 改进考试内容或形式的建议

### 6. 重点关注学员
- 需要重点关注的学员名单及原因
- 需要表扬的优秀学员名单

### 7. 完整报告内容
以Markdown格式编写完整的、可直接展示给培训管理团队的考情分析报告正文，包含：
- 标题和概述
- 详细数据分析（分点列出）
- 可视化数据描述（表格形式）
- 具体建议和行动项
- 总结

## 输出格式要求
必须严格按照以下JSON格式输出，确保可以被JSON.parse解析：

\`\`\`json
{
  "reportContent": "完整的Markdown格式报告内容...",
  "analysisData": {
    "overallStats": {
      "totalParticipants": ${overallStats.totalParticipants},
      "passedCount": ${overallStats.passedCount},
      "failedCount": ${overallStats.failedCount},
      "avgScore": ${overallStats.avgScore},
      "passRate": ${overallStats.passRate},
      "avgDuration": ${overallStats.avgDuration},
      "avgAttempts": ${overallStats.avgAttempts}
    },
    "departmentStats": ${JSON.stringify(departmentStats)},
    "topWrongQuestions": [
      { "questionId": "题目ID", "content": "题目内容", "knowledgePoint": "知识点", "wrongCount": 错误人数 }
    ],
    "weakKnowledgePoints": ["薄弱知识点1", "薄弱知识点2"],
    "needAttentionStudents": [
      { "userId": "用户ID", "userName": "姓名", "department": "部门", "score": 分数, "reason": "关注原因" }
    ],
    "excellentStudents": [
      { "userId": "用户ID", "userName": "姓名", "department": "部门", "score": 分数 }
    ],
    "trainingSuggestions": ["建议1", "建议2", "建议3"]
  }
}
\`\`\`

## 重要提示
1. 报告内容要专业、数据驱动，避免空泛的套话
2. 针对错题分析具体原因，给出改进建议
3. 培训建议要切实可行，任务要具体明确
4. 确保JSON格式完全正确，没有语法错误
5. 报告内容要适合培训管理团队阅读，语言正式、专业
6. **不要在报告末尾添加报告生成日期**

现在开始生成考情分析报告：`;
  }

  /**
   * 构建多门考试分析提示词
   */
  private buildMultipleExamPrompt(input: MultipleExamAnalysisInput): string {
    const { exams, examStats, crossExamStats } = input;

    // 考试列表
    const examList = exams.map((e, index) => `${index + 1}. ${e.title} (${e.totalQuestions}题, 及格线${e.passingScore}分)`).join('\n');

    // 各考试统计数据
    const examStatsList = Object.entries(examStats)
      .map(([examId, stat]) => {
        return `### ${stat.exam.title}
- 参与人数: ${stat.overallStats.totalParticipants}人
- 通过人数: ${stat.overallStats.passedCount}人
- 平均分: ${stat.overallStats.avgScore}分
- 通过率: ${stat.overallStats.passRate}%`;
      })
      .join('\n\n');

    // 表现突出的学员
    const topPerformersList = crossExamStats.topPerformers
      .map((p, index) => `${index + 1}. ${p.userName} (${p.department}) - 平均分: ${Math.round(p.avgScore * 100) / 100}分, 参与考试: ${p.examsTaken}门`)
      .join('\n');

    // 表现较差的学员
    const weakPerformersList = crossExamStats.weakPerformers
      .map((p, index) => `${index + 1}. ${p.userName} (${p.department}) - 平均分: ${Math.round(p.avgScore * 100) / 100}分, 参与考试: ${p.examsTaken}门`)
      .join('\n');

    // 部门对比
    const departmentComparisonList = Object.entries(crossExamStats.departmentComparison)
      .map(([dept, stats]) => `- ${dept}: 参与人数 ${stats.totalParticipants}, 平均分 ${stats.avgScore}分, 通过率 ${stats.passRate}%`)
      .join('\n');

    return `# 考情分析报告生成任务 - 多门考试横向分析

## 考试列表
${examList}

## 各考试详细统计数据
${examStatsList}

## 表现突出的学员（Top 3）
${topPerformersList || '暂无数据'}

## 表现较差的学员（Bottom 3）
${weakPerformersList || '暂无数据'}

## 分部门横向对比
${departmentComparisonList || '暂无数据'}

## 任务要求
请基于以上多门考试数据，生成一份横向对比的考情分析报告。报告必须包含以下内容，并以JSON格式输出：

### 1. 学员表现对比
- 表现突出的学员名单及分析（Top 3）
- 表现较差的学员名单及分析（Bottom 3）
- 各学员在不同考试中的表现差异

### 2. 多门考试数据横向比较
- 各考试平均分对比
- 各考试通过率对比
- 各考试参与情况对比
- 各部门在不同考试中的表现差异

### 3. 错题分布与薄弱知识点
- 跨考试的错题分布情况
- 薄弱知识点分布分析
- 各考试知识点掌握情况对比

### 4. 考试难度分析
- 横向对比各考试难度
- 考试内容合理性分析
- 难度与通过率的关联分析

### 5. 培训建议
- 针对多门考试的综合培训建议
- 如何提升整体学习效果
- 改进考试体系的建议

### 6. 完整报告内容
以Markdown格式编写完整的、可直接展示给培训管理团队的考情分析报告正文，包含：
- 标题和概述
- 详细数据分析（分点列出，包含表格）
- 学员排名和分析
- 考试对比分析
- 具体建议和行动项
- 总结

## 输出格式要求
必须严格按照以下JSON格式输出，确保可以被JSON.parse解析：

\`\`\`json
{
  "reportContent": "完整的Markdown格式报告内容...",
  "analysisData": {
    "examComparison": [
      { "examId": "考试ID", "title": "考试名称", "avgScore": 平均分, "passRate": 通过率, "totalParticipants": 参与人数 }
    ],
    "topPerformers": [
      { "userId": "用户ID", "userName": "姓名", "department": "部门", "avgScore": 平均分, "examsTaken": 参与考试数 }
    ],
    "weakPerformers": [
      { "userId": "用户ID", "userName": "姓名", "department": "部门", "avgScore": 平均分, "examsTaken": 参与考试数 }
    ],
    "departmentComparison": ${JSON.stringify(crossExamStats.departmentComparison)},
    "weakKnowledgePoints": ["薄弱知识点1", "薄弱知识点2"],
    "examDifficultyAnalysis": [
      { "examId": "考试ID", "title": "考试名称", "difficulty": "难度评价", "reason": "分析原因" }
    ],
    "trainingSuggestions": ["建议1", "建议2", "建议3"]
  }
}
\`\`\`

## 重要提示
1. 报告内容要专业、数据驱动，避免空泛的套话
2. 横向对比要清晰，突出各考试间的差异
3. 培训建议要切实可行，任务要具体明确
4. 确保JSON格式完全正确，没有语法错误
5. 报告内容要适合培训管理团队阅读，语言正式、专业
6. **不要在报告末尾添加报告生成日期**

现在开始生成考情分析报告：`;
  }

  /**
   * 带重试机制的AI API调用
   */
  private async callAIWithRetry(prompt: string, startTime: number): Promise<any | null> {
    let lastError: any;
    let delay = this.retryConfig.initialDelay;

    for (let attempt = 0; attempt <= this.retryConfig.maxRetries; attempt++) {
      try {
        console.log(`[ExamAnalysisReportService] AI API call attempt ${attempt + 1}/${this.retryConfig.maxRetries + 1}`);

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
                content: '你是一位资深的企业培训效果评估专家，擅长分析考试数据、识别员工能力差距，并为培训管理团队提供针对性的能力提升建议。你的报告面向培训管理团队，帮助他们了解员工的知识掌握情况，制定有效的培训跟进方案。',
              },
              {
                role: 'user',
                content: prompt,
              },
            ],
            temperature: 0.7,
            max_tokens: 8000,
            top_p: 0.95,
            response_format: { type: 'json_object' },
            // DeepSeek-V4.1 默认开启思考，报告要求直接输出 JSON，关闭思考避免
            // reasoning tokens 占用 max_tokens 导致 JSON 被截断
            ...(this.model.toLowerCase().startsWith('deepseek') &&
            process.env.COREGPU_ENABLE_THINKING !== 'true'
              ? { thinking: { type: 'disabled' } }
              : {}),
          },
          {
            headers: {
              Authorization: `Bearer ${this.apiKey}`,
              'Content-Type': 'application/json',
            },
            timeout: 600000,
          }
        );

        if (!response.data || !response.data.choices || !response.data.choices[0]) {
          throw new Error('Invalid AI response structure');
        }

        console.log(`[ExamAnalysisReportService] AI API call successful on attempt ${attempt + 1}`);
        return response.data;
      } catch (error: any) {
        lastError = error;
        const isLastAttempt = attempt === this.retryConfig.maxRetries;

        logLLMError('[ExamAnalysisReportService] AI API call failed', error, {
          attempt: `${attempt + 1}/${this.retryConfig.maxRetries + 1}`,
          model: this.model,
        });

        if (isLastAttempt) {
          break;
        }

        const shouldRetry = this.shouldRetryError(error);
        if (!shouldRetry) {
          console.log('[ExamAnalysisReportService] Error is not retryable, aborting');
          break;
        }

        console.log(`[ExamAnalysisReportService] Waiting ${delay}ms before retry...`);
        await this.sleep(delay);

        delay = Math.min(delay * this.retryConfig.backoffMultiplier, this.retryConfig.maxDelay);
      }
    }

    const detail = formatLLMError(lastError);
    console.error(`[ExamAnalysisReportService] All ${this.retryConfig.maxRetries + 1} attempts failed: ${detail}`);
    // 把真实原因抛给上层，写入报告的失败信息，避免只显示“AI服务调用失败”
    throw new Error(`AI服务调用失败: ${detail}`);
  }

  /**
   * 判断错误是否应该重试
   */
  private shouldRetryError(error: any): boolean {
    if (!error.response) {
      return true;
    }

    const statusCode = error.response.status;
    const retryableStatusCodes = [408, 429, 500, 502, 503, 504];
    if (retryableStatusCodes.includes(statusCode)) {
      return true;
    }

    if (statusCode === 401 || statusCode === 403) {
      return false;
    }

    return false;
  }

  /**
   * 延迟函数
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * 解析AI响应
   */
  private parseAIResponse(content: string): { reportContent: string; analysisData: any } {
    try {
      const cleanedContent = content.replace(/```json\s*|\s*```/g, '').trim();
      const parsed = JSON.parse(cleanedContent);

      return {
        reportContent: parsed.reportContent || '',
        analysisData: parsed.analysisData || {},
      };
    } catch (error) {
      console.error('[ExamAnalysisReportService] Failed to parse AI response:', error);
      return {
        reportContent: content,
        analysisData: {},
      };
    }
  }

  /**
   * 生成报告标题
   */
  private generateReportTitle(exams: Exam[], reportType: 'single' | 'multiple'): string {
    const now = new Date().toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });

    if (reportType === 'single') {
      return `${exams[0]?.title || '未知考试'} - 考情分析报告 (${now})`;
    } else {
      return `多门考试横向对比分析报告 (${exams.length}门考试, ${now})`;
    }
  }

  /**
   * 获取报告列表
   */
  async getReports(
    adminId: string,
    options?: { page?: number; limit?: number; status?: string }
  ): Promise<{ reports: ExamAnalysisReport[]; total: number }> {
    try {
      const page = options?.page || 1;
      const limit = options?.limit || 10;
      const offset = (page - 1) * limit;

      const whereClause: any = { adminId };
      if (options?.status) {
        whereClause.status = options.status;
      }

      const { count, rows } = await ExamAnalysisReport.findAndCountAll({
        where: whereClause,
        order: [['createdAt', 'DESC']],
        limit,
        offset,
        include: [
          {
            model: Exam,
            as: 'exams',
            through: { attributes: [] },
            attributes: ['id', 'title'],
          },
        ],
      });

      return { reports: rows, total: count };
    } catch (error) {
      console.error('[ExamAnalysisReportService] Failed to get reports:', error);
      throw error;
    }
  }

  /**
   * 获取单个报告
   */
  async getReportById(reportId: string, adminId: string): Promise<ExamAnalysisReport | null> {
    try {
      const report = await ExamAnalysisReport.findOne({
        where: { id: reportId, adminId },
        include: [
          {
            model: Exam,
            as: 'exams',
            through: { attributes: [] },
            attributes: ['id', 'title', 'totalQuestions', 'passingScore'],
          },
        ],
      });

      return report;
    } catch (error) {
      console.error('[ExamAnalysisReportService] Failed to get report:', error);
      throw error;
    }
  }

  /**
   * 删除报告
   */
  async deleteReport(reportId: string, adminId: string): Promise<boolean> {
    try {
      const result = await ExamAnalysisReport.destroy({
        where: { id: reportId, adminId },
      });

      return result > 0;
    } catch (error) {
      console.error('[ExamAnalysisReportService] Failed to delete report:', error);
      throw error;
    }
  }

  /**
   * 检查报告生成状态
   */
  async checkReportStatus(reportId: string, adminId: string): Promise<{
    exists: boolean;
    status: string;
    isGenerating: boolean;
    isCompleted: boolean;
    isFailed: boolean;
  }> {
    try {
      const report = await ExamAnalysisReport.findOne({
        where: { id: reportId, adminId },
        attributes: ['status'],
      });

      if (!report) {
        return {
          exists: false,
          status: 'not_found',
          isGenerating: false,
          isCompleted: false,
          isFailed: false,
        };
      }

      return {
        exists: true,
        status: report.status,
        isGenerating: report.status === 'generating',
        isCompleted: report.status === 'completed',
        isFailed: report.status === 'failed',
      };
    } catch (error) {
      console.error('[ExamAnalysisReportService] Failed to check report status:', error);
      throw error;
    }
  }
}

export default new ExamAnalysisReportService();
