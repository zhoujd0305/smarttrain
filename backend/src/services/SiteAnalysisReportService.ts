import axios from 'axios';
import SiteAnalysisReport from '../models/SiteAnalysisReport';
import User from '../models/User';
import Course from '../models/Course';
import Exam from '../models/Exam';
import ExamResult from '../models/ExamResult';
import PointLog from '../models/PointLog';
import PointOrder from '../models/PointOrder';
import SystemLog from '../models/SystemLog';
import UserCourseRecord from '../models/UserCourseRecord';
import CourseSession from '../models/CourseSession';
import { Op, Sequelize } from 'sequelize';
import { createSystemLog } from '../utils/systemLog';

// 数据聚合接口
interface WeeklyAnalysisInput {
  startDate: Date;
  endDate: Date;
  userActivity: {
    totalUsers: number;
    activeUsers: number;
    newUsers: number;
    dau: number[];
    loginCount: number;
    avgSessionDuration: number;
  };
  learningStats: {
    totalLearningDuration: number;
    totalSessions: number;
    avgSessionDuration: number;
    courseCompletions: number;
    activeLearners: number;
    topCourses: Array<{
      courseId: string;
      courseName: string;
      totalDuration: number;
      learnerCount: number;
    }>;
    departmentLearning: Record<string, {
      totalDuration: number;
      learnerCount: number;
      avgDuration: number;
    }>;
  };
  examStats: {
    totalExams: number;
    totalParticipants: number;
    avgScore: number;
    avgPassRate: number;
    examDetails: Array<{
      examId: string;
      examName: string;
      participantCount: number;
      passRate: number;
      avgScore: number;
    }>;
    departmentExamStats: Record<string, {
      participantCount: number;
      avgScore: number;
      passRate: number;
    }>;
  };
  pointStats: {
    totalIssued: number;
    totalSpent: number;
    issuedBySource: Record<string, number>;
    orderCount: number;
    activeUsers: number;
  };
  communityStats: {
    newPosts: number;
    totalReactions: number;
    activeUsers: number;
  };
}

interface RetryConfig {
  maxRetries: number;
  initialDelay: number;
  maxDelay: number;
  backoffMultiplier: number;
}

class SiteAnalysisReportService {
  private apiKey: string;
  private apiUrl: string;
  private model: string;
  private retryConfig: RetryConfig;

  constructor() {
    this.apiKey = process.env.ALIYUN_API_KEY || '';
    this.apiUrl = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';
    this.model = 'qwen3.5-plus';
    this.retryConfig = {
      maxRetries: 3,
      initialDelay: 2000,
      maxDelay: 30000,
      backoffMultiplier: 2,
    };
  }

  /**
   * 创建全站数据分析报告（异步生成）
   */
  async createReport(
    adminId: string,
    reportType: 'weekly' | 'monthly' | 'quarterly',
    startDate: Date,
    endDate: Date,
    adminInfo?: { username?: string; userRole?: string }
  ): Promise<SiteAnalysisReport> {
    try {
      // 生成报告标题
      const title = this.generateReportTitle(reportType, startDate, endDate);

      // 创建报告记录
      const report = await SiteAnalysisReport.create({
        reportType,
        title,
        adminId,
        startDate,
        endDate,
        reportContent: '',
        status: 'generating',
      } as any);

      // 记录系统日志
      await createSystemLog({
        userId: adminId,
        username: adminInfo?.username || null,
        userRole: adminInfo?.userRole || null,
        eventCategory: 'DATA',
        operationType: 'REPORT_GENERATE',
        operationDesc: `开始生成全站数据分析报告: ${title}`,
        targetId: report.id,
        targetType: 'SITE_ANALYSIS_REPORT',
        targetName: title,
        metadata: {
          reportType,
          startDate: startDate.toISOString(),
          endDate: endDate.toISOString(),
          notes: '报告生成中',
        },
        status: 'PENDING',
      });

      // 异步生成报告
      this.generateReportAsync(report.id, reportType, startDate, endDate, adminId, adminInfo);

      return report;
    } catch (error: any) {
      console.error('[SiteAnalysisReportService] Failed to create report:', error.message);

      await createSystemLog({
        userId: adminId,
        username: adminInfo?.username || null,
        userRole: adminInfo?.userRole || null,
        eventCategory: 'DATA',
        operationType: 'REPORT_GENERATE',
        operationDesc: `创建全站数据分析报告失败`,
        metadata: {
          reportType,
          startDate: startDate.toISOString(),
          endDate: endDate.toISOString(),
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
    reportType: 'weekly' | 'monthly' | 'quarterly',
    startDate: Date,
    endDate: Date,
    adminId?: string,
    adminInfo?: { username?: string; userRole?: string }
  ): Promise<void> {
    const startTime = Date.now();

    try {
      console.log(`[SiteAnalysisReportService] Starting report generation for ${reportId}`);

      // 准备分析数据
      const analysisInput = await this.prepareAnalysisData(startDate, endDate);
      
      // 构建Prompt
      const prompt = this.buildReportPrompt(reportType, analysisInput);
      
      // 调用AI生成报告
      const response = await this.callAIWithRetry(prompt, startTime);

      if (!response) {
        throw new Error('AI服务调用失败');
      }

      const generatedContent = response.choices[0].message.content;
      const parsed = this.parseAIResponse(generatedContent);

      const responseTime = Date.now() - startTime;

      // 更新报告记录
      await SiteAnalysisReport.update(
        {
          reportContent: parsed.reportContent,
          analysisData: parsed.analysisData,
          aiResponseTime: responseTime,
          status: 'completed',
          generatedAt: new Date(),
        },
        { where: { id: reportId } }
      );

      // 记录系统日志
      if (adminId) {
        await createSystemLog({
          userId: adminId,
          username: adminInfo?.username || null,
          userRole: adminInfo?.userRole || null,
          eventCategory: 'DATA',
          operationType: 'REPORT_GENERATE',
          operationDesc: `全站数据分析报告生成成功`,
          targetId: reportId,
          targetType: 'SITE_ANALYSIS_REPORT',
          targetName: parsed.analysisData?.title || '全站数据分析报告',
          metadata: {
            reportType,
            aiResponseTime: responseTime,
            notes: '报告生成完成',
          },
          status: 'SUCCESS',
        });
      }

      console.log(`[SiteAnalysisReportService] Report ${reportId} generated successfully in ${responseTime}ms`);
    } catch (error: any) {
      console.error(`[SiteAnalysisReportService] Failed to generate report ${reportId}:`, error.message);

      await SiteAnalysisReport.update(
        {
          status: 'failed',
          errorMessage: error.message,
        },
        { where: { id: reportId } }
      );

      if (adminId) {
        await createSystemLog({
          userId: adminId,
          username: adminInfo?.username || null,
          userRole: adminInfo?.userRole || null,
          eventCategory: 'DATA',
          operationType: 'REPORT_GENERATE',
          operationDesc: `全站数据分析报告生成失败`,
          targetId: reportId,
          targetType: 'SITE_ANALYSIS_REPORT',
          metadata: {
            reportType,
            errorMessage: error.message,
          },
          status: 'FAILURE',
          errorMessage: error.message,
        });
      }
    }
  }

  /**
   * 准备分析数据
   */
  private async prepareAnalysisData(startDate: Date, endDate: Date): Promise<WeeklyAnalysisInput> {
    console.log(`[SiteAnalysisReportService] Preparing analysis data from ${startDate} to ${endDate}`);

    // 1. 用户活跃度数据
    const userActivity = await this.prepareUserActivityData(startDate, endDate);

    // 2. 学习数据
    const learningStats = await this.prepareLearningStats(startDate, endDate);

    // 3. 考试数据
    const examStats = await this.prepareExamStats(startDate, endDate);

    // 4. 积分数据
    const pointStats = await this.preparePointStats(startDate, endDate);

    // 5. 社区数据
    const communityStats = await this.prepareCommunityStats(startDate, endDate);

    return {
      startDate,
      endDate,
      userActivity,
      learningStats,
      examStats,
      pointStats,
      communityStats,
    };
  }

  /**
   * 准备用户活跃度数据
   */
  private async prepareUserActivityData(startDate: Date, endDate: Date) {
    // 总用户数
    const totalUsers = await User.count();

    // 本周活跃用户（有登录记录）
    const activeUsers = await SystemLog.count({
      distinct: true,
      col: 'user_id',
      where: {
        operation_type: 'USER_LOGIN',
        createdAt: { [Op.between]: [startDate, endDate] },
      },
    });

    // 新注册用户
    const newUsers = await User.count({
      where: {
        createdAt: { [Op.between]: [startDate, endDate] },
      },
    });

    // 每日活跃用户
    const dau: number[] = [];
    const days = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
    for (let i = 0; i < days; i++) {
      const dayStart = new Date(startDate);
      dayStart.setDate(dayStart.getDate() + i);
      const dayEnd = new Date(dayStart);
      dayEnd.setDate(dayEnd.getDate() + 1);

      const count = await SystemLog.count({
        distinct: true,
        col: 'user_id',
        where: {
          operation_type: 'USER_LOGIN',
          createdAt: { [Op.between]: [dayStart, dayEnd] },
        },
      });
      dau.push(count);
    }

    // 登录次数
    const loginCount = await SystemLog.count({
      where: {
        operation_type: 'USER_LOGIN',
        createdAt: { [Op.between]: [startDate, endDate] },
      },
    });

    // 平均会话时长（简化计算）
    const avgSessionDuration = 15; // 默认15分钟

    return {
      totalUsers,
      activeUsers,
      newUsers,
      dau,
      loginCount,
      avgSessionDuration,
    };
  }

  /**
   * 准备学习统计数据
   */
  private async prepareLearningStats(startDate: Date, endDate: Date) {
    // 学习会话数据
    const sessions = await CourseSession.findAll({
      where: {
        createdAt: { [Op.between]: [startDate, endDate] },
      },
    });

    const totalSessions = sessions.length;
    const totalLearningDuration = sessions.reduce((sum, s) => sum + (s.duration || 0), 0);
    const avgSessionDuration = totalSessions > 0 ? totalLearningDuration / totalSessions : 0;

    // 活跃学习人数
    const activeLearners = await CourseSession.count({
      distinct: true,
      col: 'user_id',
      where: {
        createdAt: { [Op.between]: [startDate, endDate] },
      },
    });

    // 课程完成数 - 使用 last_play_time 作为时间参考，因为 updatedAt 可能不存在
    const courseCompletions = await UserCourseRecord.count({
      where: {
        is_finished: true,
        last_play_time: { [Op.between]: [startDate, endDate] },
      },
    });

    // 热门课程TOP5
    const courseStats = await CourseSession.findAll({
      attributes: [
        'courseId',
        [Sequelize.fn('SUM', Sequelize.col('duration')), 'totalDuration'],
        [Sequelize.fn('COUNT', Sequelize.fn('DISTINCT', Sequelize.col('user_id'))), 'learnerCount'],
      ],
      where: {
        createdAt: { [Op.between]: [startDate, endDate] },
      },
      group: ['courseId'],
      order: [[Sequelize.fn('SUM', Sequelize.col('duration')), 'DESC']],
      limit: 5,
      raw: true,
    });

    const topCourses = await Promise.all(
      courseStats.map(async (stat: any) => {
        const course = await Course.findByPk(stat.courseId, { attributes: ['title'] });
        return {
          courseId: stat.courseId,
          courseName: course?.title || '未知课程',
          totalDuration: parseInt(stat.totalDuration) || 0,
          learnerCount: parseInt(stat.learnerCount) || 0,
        };
      })
    );

    // 分部门学习统计
    const departmentLearning: Record<string, { totalDuration: number; learnerCount: number; avgDuration: number }> = {};
    const userSessions = await CourseSession.findAll({
      where: {
        createdAt: { [Op.between]: [startDate, endDate] },
      },
      include: [{
        model: User,
        as: 'user',
        attributes: ['department'],
      }],
    });

    const userIds = [...new Set(userSessions.map((s: any) => s.userId))];
    const users = await User.findAll({
      where: { id: { [Op.in]: userIds } },
      attributes: ['id', 'department'],
    });
    const userMap = new Map(users.map((u) => [u.id, u]));

    userSessions.forEach((session: any) => {
      const user = userMap.get(session.userId);
      const dept = user?.department || '未分配';
      if (!departmentLearning[dept]) {
        departmentLearning[dept] = { totalDuration: 0, learnerCount: 0, avgDuration: 0 };
      }
      departmentLearning[dept].totalDuration += session.duration || 0;
    });

    // 计算各部门学习人数和平均时长
    for (const dept of Object.keys(departmentLearning)) {
      const deptUserIds = userSessions
        .filter((s: any) => {
          const user = userMap.get(s.userId);
          return (user?.department || '未分配') === dept;
        })
        .map((s: any) => s.userId);
      const uniqueUsers = [...new Set(deptUserIds)];
      departmentLearning[dept].learnerCount = uniqueUsers.length;
      departmentLearning[dept].avgDuration = uniqueUsers.length > 0
        ? departmentLearning[dept].totalDuration / uniqueUsers.length
        : 0;
    }

    return {
      totalLearningDuration,
      totalSessions,
      avgSessionDuration,
      courseCompletions,
      activeLearners,
      topCourses,
      departmentLearning,
    };
  }

  /**
   * 准备考试统计数据
   */
  private async prepareExamStats(startDate: Date, endDate: Date) {
    // 本周考试数
    const exams = await Exam.findAll({
      where: {
        createdAt: { [Op.between]: [startDate, endDate] },
      },
    });
    const totalExams = exams.length;

    // 考试结果统计
    const examResults = await ExamResult.findAll({
      where: {
        createdAt: { [Op.between]: [startDate, endDate] },
      },
    });

    const totalParticipants = examResults.length;
    const avgScore = totalParticipants > 0
      ? examResults.reduce((sum, r) => sum + r.score, 0) / totalParticipants
      : 0;
    const avgPassRate = totalParticipants > 0
      ? examResults.filter((r) => r.isPassed).length / totalParticipants
      : 0;

    // 各考试详细数据
    const examDetails = await Promise.all(
      exams.map(async (exam) => {
        const results = await ExamResult.findAll({ where: { examId: exam.id } });
        const participantCount = results.length;
        const passRate = participantCount > 0
          ? results.filter((r) => r.isPassed).length / participantCount
          : 0;
        const avgScore = participantCount > 0
          ? results.reduce((sum, r) => sum + r.score, 0) / participantCount
          : 0;

        return {
          examId: exam.id,
          examName: exam.title,
          participantCount,
          passRate,
          avgScore,
        };
      })
    );

    // 分部门考试统计
    const departmentExamStats: Record<string, { participantCount: number; avgScore: number; passRate: number }> = {};
    const userIds = [...new Set(examResults.map((r) => r.userId))];
    const users = await User.findAll({
      where: { id: { [Op.in]: userIds } },
      attributes: ['id', 'department'],
    });
    const userMap = new Map(users.map((u) => [u.id, u]));

    examResults.forEach((result) => {
      const user = userMap.get(result.userId);
      const dept = user?.department || '未分配';
      if (!departmentExamStats[dept]) {
        departmentExamStats[dept] = { participantCount: 0, avgScore: 0, passRate: 0 };
      }
      departmentExamStats[dept].participantCount++;
      departmentExamStats[dept].avgScore += result.score;
      if (result.isPassed) {
        departmentExamStats[dept].passRate++;
      }
    });

    // 计算平均值
    Object.keys(departmentExamStats).forEach((dept) => {
      const stats = departmentExamStats[dept];
      stats.avgScore = stats.participantCount > 0 ? stats.avgScore / stats.participantCount : 0;
      stats.passRate = stats.participantCount > 0 ? stats.passRate / stats.participantCount : 0;
    });

    return {
      totalExams,
      totalParticipants,
      avgScore,
      avgPassRate,
      examDetails,
      departmentExamStats,
    };
  }

  /**
   * 准备积分统计数据
   */
  private async preparePointStats(startDate: Date, endDate: Date) {
    // 积分发放
    const issuedLogs = await PointLog.findAll({
      where: {
        type: 'EARN',
        createdAt: { [Op.between]: [startDate, endDate] },
      },
    });
    const totalIssued = issuedLogs.reduce((sum, log) => sum + log.amount, 0);

    // 积分消费
    const spentLogs = await PointLog.findAll({
      where: {
        type: 'SPEND',
        createdAt: { [Op.between]: [startDate, endDate] },
      },
    });
    const totalSpent = spentLogs.reduce((sum, log) => sum + Math.abs(log.amount), 0);

    // 按来源分布
    const issuedBySource: Record<string, number> = {};
    issuedLogs.forEach((log) => {
      const source = log.sourceType || 'OTHER';
      if (!issuedBySource[source]) {
        issuedBySource[source] = 0;
      }
      issuedBySource[source] += log.amount;
    });

    // 订单数
    const orderCount = await PointOrder.count({
      where: {
        createdAt: { [Op.between]: [startDate, endDate] },
      },
    });

    // 活跃参与用户
    const activeUsers = await PointLog.count({
      distinct: true,
      col: 'user_id',
      where: {
        createdAt: { [Op.between]: [startDate, endDate] },
      },
    });

    return {
      totalIssued,
      totalSpent,
      issuedBySource,
      orderCount,
      activeUsers,
    };
  }

  /**
   * 准备社区统计数据
   */
  private async prepareCommunityStats(startDate: Date, endDate: Date) {
    try {
      // 新帖子数
      const { CommunicationPost, PostReaction } = await import('../models');
      
      const newPosts = await CommunicationPost.count({
        where: {
          created_at: { [Op.between]: [startDate, endDate] },
        },
      });

      // 互动数
      const totalReactions = await PostReaction.count({
        where: {
          created_at: { [Op.between]: [startDate, endDate] },
        },
      });

      // 活跃用户数
      const postUserCount = await CommunicationPost.count({
        distinct: true,
        col: 'user_id',
        where: {
          created_at: { [Op.between]: [startDate, endDate] },
        },
      });
      const reactionUserCount = await PostReaction.count({
        distinct: true,
        col: 'user_id',
        where: {
          created_at: { [Op.between]: [startDate, endDate] },
        },
      });
      const activeUsers = Math.max(postUserCount, reactionUserCount);

      return {
        newPosts,
        totalReactions,
        activeUsers,
      };
    } catch (error) {
      console.error('[SiteAnalysisReportService] Failed to prepare community stats:', error);
      return {
        newPosts: 0,
        totalReactions: 0,
        activeUsers: 0,
      };
    }
  }

  /**
   * 构建报告Prompt
   */
  private buildReportPrompt(reportType: string, input: WeeklyAnalysisInput): string {
    const { startDate, endDate, userActivity, learningStats, examStats, pointStats, communityStats } = input;

    const formatDate = (date: Date) => date.toLocaleDateString('zh-CN');
    const formatDuration = (seconds: number) => {
      const hours = Math.floor(seconds / 3600);
      const mins = Math.floor((seconds % 3600) / 60);
      return hours > 0 ? `${hours}小时${mins}分钟` : `${mins}分钟`;
    };

    // 部门学习统计文本
    const deptLearningText = Object.entries(learningStats.departmentLearning)
      .map(([dept, stats]) => 
        `- ${dept}: ${stats.learnerCount}人学习, 总时长${formatDuration(stats.totalDuration)}, 人均${formatDuration(stats.avgDuration)}`
      )
      .join('\n');

    // 部门考试统计文本
    const deptExamText = Object.entries(examStats.departmentExamStats)
      .map(([dept, stats]) => 
        `- ${dept}: ${stats.participantCount}人次, 平均分${stats.avgScore.toFixed(1)}, 通过率${(stats.passRate * 100).toFixed(1)}%`
      )
      .join('\n');

    // 积分来源分布文本
    const pointSourceText = Object.entries(pointStats.issuedBySource)
      .map(([source, amount]) => `- ${source}: ${amount}分`)
      .join('\n');

    return `# 全站数据分析报告生成任务 - ${reportType === 'weekly' ? '周报' : reportType === 'monthly' ? '月报' : '季报'}

## 统计时间范围
${formatDate(startDate)} 至 ${formatDate(endDate)}

## 一、用户活跃度分析
- 总用户数: ${userActivity.totalUsers}人
- 周期内活跃用户: ${userActivity.activeUsers}人
- 新注册用户: ${userActivity.newUsers}人
- 登录次数: ${userActivity.loginCount}次
- 平均会话时长: ${userActivity.avgSessionDuration}分钟
- 每日活跃用户趋势: ${userActivity.dau.join(', ')}

## 二、课程学习分析
- 总学习时长: ${formatDuration(learningStats.totalLearningDuration)}
- 学习会话数: ${learningStats.totalSessions}次
- 平均单次学习时长: ${formatDuration(learningStats.avgSessionDuration)}
- 课程完成数: ${learningStats.courseCompletions}个
- 活跃学习人数: ${learningStats.activeLearners}人

### 热门课程TOP5
${learningStats.topCourses.map((c, i) => 
  `${i + 1}. ${c.courseName} - ${c.learnerCount}人学习, ${formatDuration(c.totalDuration)}`
).join('\n')}

### 分部门学习统计
${deptLearningText || '暂无数据'}

## 三、考试情况分析
- 周期内考试数: ${examStats.totalExams}场
- 总参与人次: ${examStats.totalParticipants}人次
- 平均分数: ${examStats.avgScore.toFixed(1)}分
- 平均通过率: ${(examStats.avgPassRate * 100).toFixed(1)}%

### 各考试详细数据
${examStats.examDetails.map(e => 
  `- ${e.examName}: ${e.participantCount}人参与, 平均分${e.avgScore.toFixed(1)}, 通过率${(e.passRate * 100).toFixed(1)}%`
).join('\n') || '暂无数据'}

### 分部门考试统计
${deptExamText || '暂无数据'}

## 四、积分激励分析
- 周期内发放积分: ${pointStats.totalIssued}分
- 周期内消费积分: ${pointStats.totalSpent}分
- 积分订单数: ${pointStats.orderCount}单
- 活跃参与用户: ${pointStats.activeUsers}人

### 积分来源分布
${pointSourceText || '暂无数据'}

## 五、社区互动分析
- 新帖子数: ${communityStats.newPosts}个
- 总互动数: ${communityStats.totalReactions}次
- 活跃用户: ${communityStats.activeUsers}人

## 任务要求
请基于以上全站运营数据，生成一份专业的数据分析${reportType === 'weekly' ? '周报' : reportType === 'monthly' ? '月报' : '季报'}。报告必须包含以下内容，并以JSON格式输出：

### 1. 执行摘要
- 本周关键指标概览
- 与上周对比的核心变化（估算）
- 需要关注的重要发现

### 2. 用户活跃度分析
- 活跃用户趋势分析
- 新用户增长情况
- 用户留存情况评估

### 3. 学习情况深度分析
- 学习时长和参与度分析
- 热门课程分析
- 学习行为模式洞察

### 4. 考试效果评估
- 整体考试通过情况
- 各部门考试表现对比
- 考试质量分析

### 5. 积分激励效果
- 积分发放和使用情况
- 激励效果评估
- 优化建议

### 6. 部门对比分析
- 各部门综合表现排名
- 优势部门和需要关注的部门
- 部门间差异分析

### 7. 问题识别与风险预警
- 发现的问题和异常
- 潜在风险预警
- 需要关注的数据指标

### 8. 运营建议
- 短期行动建议（本周内）
- 中期优化建议（本月内）
- 长期战略规划建议

### 9. 完整报告内容
以Markdown格式编写完整的、可直接展示给管理员的数据分析报告正文，包含：
- 专业的标题和概述
- 详细的数据分析（使用表格展示关键数据）
- 可视化图表的文字描述
- 具体的建议和行动项
- 下周重点关注事项

## 输出格式要求
必须严格按照以下JSON格式输出：

\`\`\`json
{
  "reportContent": "完整的Markdown格式报告内容...",
  "analysisData": {
    "summary": {
      "keyMetrics": [{ "name": "指标名", "value": "值", "change": "变化" }],
      "highlights": ["亮点1", "亮点2"],
      "concerns": ["关注点1", "关注点2"]
    },
    "userActivity": {
      "activeUsers": ${userActivity.activeUsers},
      "newUsers": ${userActivity.newUsers},
      "trend": "趋势分析"
    },
    "learning": {
      "totalDuration": ${learningStats.totalLearningDuration},
      "engagement": "参与度分析",
      "topCourses": ${JSON.stringify(learningStats.topCourses.map(c => ({ name: c.courseName, learners: c.learnerCount })))}
    },
    "exam": {
      "totalExams": ${examStats.totalExams},
      "avgPassRate": ${examStats.avgPassRate},
      "overall": "整体评估"
    },
    "points": {
      "totalIssued": ${pointStats.totalIssued},
      "effectiveness": "激励效果",
      "suggestions": ["建议1", "建议2"]
    },
    "departmentRanking": [
      { "department": "部门名", "score": 85, "rank": 1 }
    ],
    "risks": [{ "type": "风险类型", "description": "描述", "severity": "high/medium/low" }],
    "recommendations": {
      "shortTerm": ["短期建议1"],
      "mediumTerm": ["中期建议1"],
      "longTerm": ["长期建议1"]
    }
  }
}
\`\`\`

## 重要提示
1. 报告要专业、数据驱动，避免空泛的套话
2. 分析要有深度，不仅描述数据，更要解释原因
3. 建议要切实可行，任务要具体明确
4. 风险预警要准确，不要过度敏感
5. 确保JSON格式完全正确，没有语法错误
6. 报告内容要适合管理员阅读，语言正式、专业

现在开始生成全站数据分析${reportType === 'weekly' ? '周报' : reportType === 'monthly' ? '月报' : '季报'}：`;
  }

  /**
   * 带重试机制的AI API调用
   */
  private async callAIWithRetry(prompt: string, startTime: number): Promise<any | null> {
    let lastError: any;
    let delay = this.retryConfig.initialDelay;

    for (let attempt = 0; attempt <= this.retryConfig.maxRetries; attempt++) {
      try {
        console.log(`[SiteAnalysisReportService] AI API call attempt ${attempt + 1}/${this.retryConfig.maxRetries + 1}`);

        if (!this.apiKey) {
          throw new Error('ALIYUN_API_KEY is not configured');
        }

        const response = await axios.post(
          this.apiUrl,
          {
            model: this.model,
            messages: [
              {
                role: 'system',
                content: '你是一位资深的数据分析师和培训平台运营专家，擅长分析教育培训平台的运营数据并生成专业的数据分析报告。你的报告专业、有针对性，能够帮助管理员了解平台运营情况，制定有效的运营策略。',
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
          },
          {
            headers: {
              Authorization: `Bearer ${this.apiKey}`,
              'Content-Type': 'application/json',
            },
            timeout: 120000,
          }
        );

        if (!response.data || !response.data.choices || !response.data.choices[0]) {
          throw new Error('Invalid AI response structure');
        }

        console.log(`[SiteAnalysisReportService] AI API call successful on attempt ${attempt + 1}`);
        return response.data;
      } catch (error: any) {
        lastError = error;
        const isLastAttempt = attempt === this.retryConfig.maxRetries;

        console.error(`[SiteAnalysisReportService] AI API call failed on attempt ${attempt + 1}:`, error.message);

        if (error.response) {
          console.error('[SiteAnalysisReportService] AI API error response:', JSON.stringify(error.response.data));
        }

        if (isLastAttempt) {
          break;
        }

        const shouldRetry = this.shouldRetryError(error);
        if (!shouldRetry) {
          console.log('[SiteAnalysisReportService] Error is not retryable, aborting');
          break;
        }

        console.log(`[SiteAnalysisReportService] Waiting ${delay}ms before retry...`);
        await this.sleep(delay);

        delay = Math.min(delay * this.retryConfig.backoffMultiplier, this.retryConfig.maxDelay);
      }
    }

    console.error(`[SiteAnalysisReportService] All ${this.retryConfig.maxRetries + 1} attempts failed`);
    return null;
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
      console.error('[SiteAnalysisReportService] Failed to parse AI response:', error);
      return {
        reportContent: content,
        analysisData: {},
      };
    }
  }

  /**
   * 生成报告标题
   */
  private generateReportTitle(
    reportType: 'weekly' | 'monthly' | 'quarterly',
    startDate: Date,
    endDate: Date
  ): string {
    const typeMap = {
      weekly: '周报',
      monthly: '月报',
      quarterly: '季报',
    };

    const startStr = startDate.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
    const endStr = endDate.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });

    return `全站数据分析${typeMap[reportType]} (${startStr} ~ ${endStr})`;
  }

  /**
   * 获取报告列表
   */
  async getReports(
    adminId: string,
    options?: { page?: number; limit?: number; status?: string }
  ): Promise<{ reports: SiteAnalysisReport[]; total: number }> {
    try {
      const page = options?.page || 1;
      const limit = options?.limit || 10;
      const offset = (page - 1) * limit;

      const whereClause: any = { adminId };
      if (options?.status) {
        whereClause.status = options.status;
      }

      const { count, rows } = await SiteAnalysisReport.findAndCountAll({
        where: whereClause,
        order: [['createdAt', 'DESC']],
        limit,
        offset,
      });

      return { reports: rows, total: count };
    } catch (error) {
      console.error('[SiteAnalysisReportService] Failed to get reports:', error);
      throw error;
    }
  }

  /**
   * 获取单个报告
   */
  async getReportById(reportId: string, adminId: string): Promise<SiteAnalysisReport | null> {
    try {
      const report = await SiteAnalysisReport.findOne({
        where: { id: reportId, adminId },
      });

      return report;
    } catch (error) {
      console.error('[SiteAnalysisReportService] Failed to get report:', error);
      throw error;
    }
  }

  /**
   * 删除报告
   */
  async deleteReport(reportId: string, adminId: string): Promise<boolean> {
    try {
      const result = await SiteAnalysisReport.destroy({
        where: { id: reportId, adminId },
      });

      return result > 0;
    } catch (error) {
      console.error('[SiteAnalysisReportService] Failed to delete report:', error);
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
      const report = await SiteAnalysisReport.findOne({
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
      console.error('[SiteAnalysisReportService] Failed to check report status:', error);
      throw error;
    }
  }
}

export default new SiteAnalysisReportService();
