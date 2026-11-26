import axios from 'axios';
import { formatLLMError, logLLMError } from '../utils/llmError';
import SiteAnalysisReport from '../models/SiteAnalysisReport';
import User from '../models/User';
import Course from '../models/Course';
import Exam from '../models/Exam';
import ExamResult from '../models/ExamResult';
import SystemLog from '../models/SystemLog';
import UserCourseRecord from '../models/UserCourseRecord';
import CourseSession from '../models/CourseSession';
import { Op, Sequelize } from 'sequelize';
import { createSystemLog } from '../utils/systemLog';

// 数据聚合接口
interface WeeklyAnalysisInput {
  startDate: Date;
  endDate: Date;
  reportType: 'weekly' | 'monthly' | 'quarterly';
  userActivity: {
    totalUsers: number;
    loginActiveUsers: number;
    learningActiveUsers: number;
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
  trainingManagementMetrics: {
    trainingCoverageRate: number;
    courseCompletionRate: number;
    avgLearningDurationPerPerson: number;
    learningComplianceRate: number;
    examAttendanceRate: number;
    examAbsenceCount: number;
    departmentRanking: Array<{
      department: string;
      compositeScore: number;
      rank: number;
      completionRate: number;
      passRate: number;
      avgDuration: number;
    }>;
    atRiskLearners: Array<{
      userId: string;
      userName: string;
      department: string;
      reason: string;
    }>;
  };
  comparisonData: ComparisonData | null;
}

interface ComparisonData {
  prevStartDate: Date;
  prevEndDate: Date;
  userActivity: {
    totalUsers: number;
    loginActiveUsers: number;
    newUsers: number;
    loginCount: number;
  };
  learningStats: {
    totalLearningDuration: number;
    activeLearners: number;
    courseCompletions: number;
  };
  examStats: {
    totalParticipants: number;
    avgScore: number;
    avgPassRate: number;
  };
  trainingManagementMetrics: {
    trainingCoverageRate: number;
    courseCompletionRate: number;
    avgLearningDurationPerPerson: number;
    learningComplianceRate: number;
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
      const analysisInput = await this.prepareAnalysisData(reportType, startDate, endDate);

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
   * 计算单条学习会话的实际学习时长（秒）
   * 倒计时模式下：课程要求时长(秒) - remainingTime
   */
  private calculateSessionDuration(session: any): number {
    const requiredSeconds = (session.course?.duration || 0) * 60;
    const remaining = session.remainingTime || 0;
    return Math.max(0, requiredSeconds - remaining);
  }

  /**
   * 查询学习会话并关联课程信息
   */
  private async getLearningSessions(
    startDate: Date,
    endDate: Date,
    additionalWhere?: any
  ): Promise<any[]> {
    return CourseSession.findAll({
      where: {
        createdAt: { [Op.between]: [startDate, endDate] },
        ...additionalWhere,
      },
      include: [{ model: Course, as: 'course', attributes: ['duration', 'title'] }],
    });
  }

  /**
   * 准备分析数据
   */
  private async prepareAnalysisData(
    reportType: 'weekly' | 'monthly' | 'quarterly',
    startDate: Date,
    endDate: Date
  ): Promise<WeeklyAnalysisInput> {
    console.log(`[SiteAnalysisReportService] Preparing analysis data from ${startDate} to ${endDate}`);

    // 1. 用户活跃度数据
    const userActivity = await this.prepareUserActivityData(startDate, endDate);

    // 2. 学习数据
    const learningStats = await this.prepareLearningStats(startDate, endDate);

    // 3. 考试数据
    const examStats = await this.prepareExamStats(startDate, endDate);

    // 4. 培训管理核心指标
    const trainingManagementMetrics = await this.prepareTrainingManagementMetrics(reportType, startDate, endDate);

    // 5. 环比数据
    const comparisonData = await this.prepareComparisonData(reportType, startDate, endDate);

    return {
      startDate,
      endDate,
      reportType,
      userActivity,
      learningStats,
      examStats,
      trainingManagementMetrics,
      comparisonData,
    };
  }

  /**
   * 准备用户活跃度数据
   */
  private async prepareUserActivityData(startDate: Date, endDate: Date) {
    // 总用户数
    const totalUsers = await User.count();

    // 登录活跃用户（有登录记录）
    const loginActiveUsers = await SystemLog.count({
      distinct: true,
      col: 'user_id',
      where: {
        operation_type: 'USER_LOGIN',
        createdAt: { [Op.between]: [startDate, endDate] },
      },
    });

    // 学习活跃用户（有实际学习行为）
    const learningActiveUsers = await CourseSession.count({
      distinct: true,
      col: 'user_id',
      where: {
        createdAt: { [Op.between]: [startDate, endDate] },
      },
    });

    // 新注册用户
    const newUsers = await User.count({
      where: {
        createdAt: { [Op.between]: [startDate, endDate] },
      },
    });

    // 每日活跃用户（基于登录）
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

    // 平均会话时长（基于倒计时模式：课程要求时长 - remainingTime）
    const sessions = await this.getLearningSessions(startDate, endDate);
    const sessionDurations = sessions
      .map((s) => this.calculateSessionDuration(s))
      .filter((d) => d > 0);
    const avgSessionDuration = sessionDurations.length > 0
      ? sessionDurations.reduce((sum, d) => sum + d, 0) / sessionDurations.length / 60
      : 0;

    return {
      totalUsers,
      loginActiveUsers,
      learningActiveUsers,
      newUsers,
      dau,
      loginCount,
      avgSessionDuration: Math.round(avgSessionDuration * 100) / 100,
    };
  }

  /**
   * 准备学习统计数据
   */
  private async prepareLearningStats(startDate: Date, endDate: Date) {
    // 学习会话数据（关联课程信息用于计算学习时长）
    const sessions = await this.getLearningSessions(startDate, endDate);

    const totalSessions = sessions.length;
    const totalLearningDuration = sessions.reduce((sum, s) => sum + this.calculateSessionDuration(s), 0);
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

    // 热门课程TOP5（基于倒计时模式学习时长口径）
    const courseMap = new Map<string, { courseId: string; courseName: string; totalDuration: number; learnerCount: number }>();
    sessions.forEach((s: any) => {
      const cid = s.course_id;
      if (!courseMap.has(cid)) {
        courseMap.set(cid, {
          courseId: cid,
          courseName: s.course?.title || '未知课程',
          totalDuration: 0,
          learnerCount: 0,
        });
      }
      const stat = courseMap.get(cid)!;
      stat.totalDuration += this.calculateSessionDuration(s);
      // learnerCount 去重需要在最后处理
    });
    // 计算每个课程的学习人数（去重）
    const courseLearnerMap = new Map<string, Set<string>>();
    sessions.forEach((s: any) => {
      if (!courseLearnerMap.has(s.course_id)) {
        courseLearnerMap.set(s.course_id, new Set());
      }
      courseLearnerMap.get(s.course_id)!.add(s.user_id);
    });
    courseLearnerMap.forEach((learners, cid) => {
      const stat = courseMap.get(cid);
      if (stat) stat.learnerCount = learners.size;
    });
    const topCourses = Array.from(courseMap.values())
      .sort((a, b) => b.totalDuration - a.totalDuration)
      .slice(0, 5);

    // 分部门学习统计（使用倒计时模式口径：课程要求时长 - remainingTime）
    const departmentLearning: Record<string, { totalDuration: number; learnerCount: number; avgDuration: number }> = {};
    const userSessions = await CourseSession.findAll({
      where: {
        created_at: { [Op.between]: [startDate, endDate] },
      },
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['department'],
        },
        {
          model: Course,
          as: 'course',
          attributes: ['duration'],
        },
      ],
    });

    const userIds = [...new Set(userSessions.map((s: any) => s.user_id))];
    const users = await User.findAll({
      where: { id: { [Op.in]: userIds } },
      attributes: ['id', 'department'],
    });
    const userMap = new Map(users.map((u) => [u.id, u]));

    userSessions.forEach((session: any) => {
      const user = userMap.get(session.user_id);
      const dept = user?.department || '未分配';
      if (!departmentLearning[dept]) {
        departmentLearning[dept] = { totalDuration: 0, learnerCount: 0, avgDuration: 0 };
      }
      departmentLearning[dept].totalDuration += this.calculateSessionDuration(session);
    });

    // 计算各部门学习人数和平均时长
    for (const dept of Object.keys(departmentLearning)) {
      const deptUserIds = userSessions
        .filter((s: any) => {
          const user = userMap.get(s.user_id);
          return (user?.department || '未分配') === dept;
        })
        .map((s: any) => s.user_id);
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

    // 各考试详细数据（限制在统计周期内）
    const examDetails = await Promise.all(
      exams.map(async (exam) => {
        const results = await ExamResult.findAll({
          where: {
            examId: exam.id,
            createdAt: { [Op.between]: [startDate, endDate] },
          },
        });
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
   * 准备培训管理核心指标
   */
  private async prepareTrainingManagementMetrics(
    reportType: 'weekly' | 'monthly' | 'quarterly',
    startDate: Date,
    endDate: Date
  ) {
    const totalUsers = await User.count();

    // 有学习记录人数（去重）
    const learnersWithRecords = await CourseSession.count({
      distinct: true,
      col: 'user_id',
      where: { createdAt: { [Op.between]: [startDate, endDate] } },
    });

    // 培训覆盖率
    const trainingCoverageRate = totalUsers > 0 ? learnersWithRecords / totalUsers : 0;

    // 周期内开始学习的课程数（user_id + course_id 去重组合）
    const startedCourseRecords = await CourseSession.findAll({
      attributes: ['user_id', 'course_id'],
      where: { created_at: { [Op.between]: [startDate, endDate] } },
      group: ['user_id', 'course_id'],
      raw: true,
    });
    const startedCount = startedCourseRecords.length;

    // 周期内完成课程数（使用 updated_at 字段）
    const completedCount = await UserCourseRecord.count({
      where: {
        is_finished: true,
        updated_at: { [Op.between]: [startDate, endDate] },
      },
    });

    // 课程完成率
    const courseCompletionRate = startedCount > 0 ? completedCount / startedCount : 0;

    // 人均学习时长（倒计时模式口径：课程要求时长 - remainingTime）
    const allSessions = await this.getLearningSessions(startDate, endDate);
    const totalDuration = allSessions.reduce((sum, s) => sum + this.calculateSessionDuration(s), 0);
    const avgLearningDurationPerPerson = learnersWithRecords > 0
      ? totalDuration / learnersWithRecords
      : 0;

    // 学习达标率
    const complianceThreshold = this.getComplianceThreshold(reportType);
    const userDurationMap = new Map<string, number>();
    allSessions.forEach((s: any) => {
      const uid = s.user_id;
      userDurationMap.set(uid, (userDurationMap.get(uid) || 0) + this.calculateSessionDuration(s));
    });
    const compliantCount = Array.from(userDurationMap.values()).filter((d) => d >= complianceThreshold).length;
    const learningComplianceRate = learnersWithRecords > 0 ? compliantCount / learnersWithRecords : 0;

    // 考试应考/实考/缺考
    const periodExams = await Exam.findAll({
      where: { createdAt: { [Op.between]: [startDate, endDate] } },
      attributes: ['id'],
      raw: true,
    });
    const periodExamIds = periodExams.map((e: any) => e.id);
    const examResults = await ExamResult.findAll({
      where: {
        examId: { [Op.in]: periodExamIds },
        createdAt: { [Op.between]: [startDate, endDate] },
      },
    });
    const uniqueParticipants = new Set(examResults.map((r) => r.userId)).size;
    const examAttendanceRate = totalUsers > 0 ? uniqueParticipants / totalUsers : 0;
    const examAbsenceCount = totalUsers - uniqueParticipants;

    // 部门培训效能排名
    const departmentRanking = await this.calculateDepartmentRanking(startDate, endDate);

    // 培训进度预警名单
    const atRiskLearners = await this.identifyAtRiskLearners(startDate, endDate, avgLearningDurationPerPerson, totalUsers);

    return {
      trainingCoverageRate: Math.round(trainingCoverageRate * 10000) / 10000,
      courseCompletionRate: Math.round(courseCompletionRate * 10000) / 10000,
      avgLearningDurationPerPerson: Math.round(avgLearningDurationPerPerson),
      learningComplianceRate: Math.round(learningComplianceRate * 10000) / 10000,
      examAttendanceRate: Math.round(examAttendanceRate * 10000) / 10000,
      examAbsenceCount,
      departmentRanking,
      atRiskLearners,
    };
  }

  /**
   * 获取学习达标阈值（按报告类型）
   */
  private getComplianceThreshold(reportType: 'weekly' | 'monthly' | 'quarterly'): number {
    switch (reportType) {
      case 'weekly': return 30 * 60; // 30分钟（秒）
      case 'monthly': return 120 * 60; // 120分钟（秒）
      case 'quarterly': return 360 * 60; // 360分钟（秒）
      default: return 30 * 60;
    }
  }

  /**
   * 计算部门培训效能排名
   */
  private async calculateDepartmentRanking(startDate: Date, endDate: Date) {
    const users = await User.findAll({ attributes: ['id', 'department'], raw: true });
    const departments = [...new Set(users.map((u: any) => u.department || '未分配'))];

    const rankings = await Promise.all(
      departments.map(async (dept) => {
        const deptUsers = users.filter((u: any) => (u.department || '未分配') === dept).map((u: any) => u.id);

        // 部门学习完成率
        const deptStarted = await CourseSession.count({
          distinct: true,
          col: 'course_id',
          where: {
            user_id: { [Op.in]: deptUsers },
            created_at: { [Op.between]: [startDate, endDate] },
          },
        });
        const deptCompleted = await UserCourseRecord.count({
          where: {
            user_id: { [Op.in]: deptUsers },
            is_finished: true,
            updated_at: { [Op.between]: [startDate, endDate] },
          },
        });
        const completionRate = deptStarted > 0 ? deptCompleted / deptStarted : 0;

        // 部门考试通过率
        const deptExamResults = await ExamResult.findAll({
          where: {
            userId: { [Op.in]: deptUsers },
            createdAt: { [Op.between]: [startDate, endDate] },
          },
        });
        const passRate = deptExamResults.length > 0
          ? deptExamResults.filter((r) => r.isPassed).length / deptExamResults.length
          : 0;

        // 部门人均学习时长（倒计时模式口径）
        const deptSessions = await this.getLearningSessions(startDate, endDate, {
          user_id: { [Op.in]: deptUsers },
        });
        const deptDuration = deptSessions.reduce((sum, s) => sum + this.calculateSessionDuration(s), 0);
        const avgDuration = deptUsers.length > 0 ? deptDuration / deptUsers.length : 0;

        // 综合得分：完成率40% + 通过率30% + 人均时长标准化30%
        const durationScore = Math.min(avgDuration / 3600, 1);
        const compositeScore = completionRate * 0.4 + passRate * 0.3 + durationScore * 0.3;

        return {
          department: dept,
          compositeScore: Math.round(compositeScore * 10000) / 10000,
          completionRate: Math.round(completionRate * 10000) / 10000,
          passRate: Math.round(passRate * 10000) / 10000,
          avgDuration: Math.round(avgDuration),
        };
      })
    );

    return rankings
      .sort((a, b) => b.compositeScore - a.compositeScore)
      .map((r, i) => ({ ...r, rank: i + 1 }));
  }

  /**
   * 识别培训进度预警学员
   */
  private async identifyAtRiskLearners(
    startDate: Date,
    endDate: Date,
    avgLearningDurationPerPerson: number,
    totalUsers: number
  ) {
    // 阈值：低于人均时长的20%或学习时长为0
    const riskThreshold = avgLearningDurationPerPerson * 0.2;

    // 获取所有用户的学习时长（倒计时模式口径）
    const allSessions = await this.getLearningSessions(startDate, endDate);
    const userDurationMap = new Map<string, number>();
    allSessions.forEach((s: any) => {
      const uid = s.user_id;
      userDurationMap.set(uid, (userDurationMap.get(uid) || 0) + this.calculateSessionDuration(s));
    });

    const userIdsWithDuration = new Set(userDurationMap.keys());
    const riskUserIds: string[] = [];

    // 有学习记录但时长过低
    userDurationMap.forEach((duration, uid) => {
      if (duration < riskThreshold) {
        riskUserIds.push(uid);
      }
    });

    // 完全无学习记录的用户（取前20个）
    const allUserIds = (await User.findAll({ attributes: ['id'], raw: true })).map((u: any) => u.id);
    const noRecordUserIds = allUserIds.filter((id: string) => !userIdsWithDuration.has(id));
    riskUserIds.push(...noRecordUserIds.slice(0, 20));

    // 获取用户信息
    const riskUsers = await User.findAll({
      where: { id: { [Op.in]: riskUserIds.slice(0, 20) } },
      attributes: ['id', 'name', 'department'],
      raw: true,
    });

    return riskUsers.map((u: any) => {
      const duration = userDurationMap.get(u.id) || 0;
      let reason: string;
      if (duration === 0) {
        reason = '周期内无任何学习记录';
      } else {
        reason = `学习时长${Math.round(duration / 60)}分钟，远低于人均水平`;
      }
      return {
        userId: u.id,
        userName: u.name || '未知用户',
        department: u.department || '未分配',
        reason,
      };
    });
  }

  /**
   * 准备环比数据
   */
  private async prepareComparisonData(
    reportType: 'weekly' | 'monthly' | 'quarterly',
    startDate: Date,
    endDate: Date
  ): Promise<ComparisonData | null> {
    const periodDays = (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);
    const prevEndDate = new Date(startDate);
    const prevStartDate = new Date(startDate);
    prevStartDate.setDate(prevStartDate.getDate() - periodDays);

    // 检查上一周期是否有数据（简单判断：是否有早于prevStartDate的用户）
    const earliestUser = await User.findOne({ order: [['createdAt', 'ASC']], attributes: ['createdAt'], raw: true });
    if (earliestUser && new Date(earliestUser.createdAt) > prevStartDate) {
      return null;
    }

    try {
      const [userActivity, learningStats, examStats] = await Promise.all([
        this.prepareUserActivityData(prevStartDate, prevEndDate),
        this.prepareLearningStats(prevStartDate, prevEndDate),
        this.prepareExamStats(prevStartDate, prevEndDate),
      ]);

      const trainingMetrics = await this.prepareTrainingManagementMetrics(reportType, prevStartDate, prevEndDate);

      return {
        prevStartDate,
        prevEndDate,
        userActivity: {
          totalUsers: userActivity.totalUsers,
          loginActiveUsers: userActivity.loginActiveUsers,
          newUsers: userActivity.newUsers,
          loginCount: userActivity.loginCount,
        },
        learningStats: {
          totalLearningDuration: learningStats.totalLearningDuration,
          activeLearners: learningStats.activeLearners,
          courseCompletions: learningStats.courseCompletions,
        },
        examStats: {
          totalParticipants: examStats.totalParticipants,
          avgScore: examStats.avgScore,
          avgPassRate: examStats.avgPassRate,
        },
        trainingManagementMetrics: {
          trainingCoverageRate: trainingMetrics.trainingCoverageRate,
          courseCompletionRate: trainingMetrics.courseCompletionRate,
          avgLearningDurationPerPerson: trainingMetrics.avgLearningDurationPerPerson,
          learningComplianceRate: trainingMetrics.learningComplianceRate,
        },
      };
    } catch (error) {
      console.error('[SiteAnalysisReportService] Failed to prepare comparison data:', error);
      return null;
    }
  }

  /**
   * 构建报告Prompt
   */
  private buildReportPrompt(reportType: string, input: WeeklyAnalysisInput): string {
    const { startDate, endDate, userActivity, learningStats, examStats, trainingManagementMetrics, comparisonData } = input;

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

    // 部门培训效能排名文本
    const deptRankingText = trainingManagementMetrics.departmentRanking
      .map((r) => `${r.rank}. ${r.department} - 综合得分: ${(r.compositeScore * 100).toFixed(1)}, 完成率: ${(r.completionRate * 100).toFixed(1)}%, 通过率: ${(r.passRate * 100).toFixed(1)}%, 人均时长: ${formatDuration(r.avgDuration)}`)
      .join('\n');

    // 预警学员名单文本
    const atRiskText = trainingManagementMetrics.atRiskLearners
      .map((u) => `- ${u.userName} (${u.department}): ${u.reason}`)
      .join('\n');

    // 环比数据文本
    let comparisonText = '暂无上一周期对比数据';
    if (comparisonData) {
      const prevPeriodLabel = `${formatDate(comparisonData.prevStartDate)} 至 ${formatDate(comparisonData.prevEndDate)}`;
      const currDuration = learningStats.totalLearningDuration;
      const prevDuration = comparisonData.learningStats.totalLearningDuration;
      const durationChange = prevDuration > 0 ? ((currDuration - prevDuration) / prevDuration * 100).toFixed(1) : 'N/A';

      const currLearners = learningStats.activeLearners;
      const prevLearners = comparisonData.learningStats.activeLearners;
      const learnersChange = prevLearners > 0 ? ((currLearners - prevLearners) / prevLearners * 100).toFixed(1) : 'N/A';

      const currCoverage = trainingManagementMetrics.trainingCoverageRate;
      const prevCoverage = comparisonData.trainingManagementMetrics.trainingCoverageRate;
      const coverageChange = prevCoverage > 0 ? ((currCoverage - prevCoverage) / prevCoverage * 100).toFixed(1) : 'N/A';

      const currCompletion = trainingManagementMetrics.courseCompletionRate;
      const prevCompletion = comparisonData.trainingManagementMetrics.courseCompletionRate;
      const completionChange = prevCompletion > 0 ? ((currCompletion - prevCompletion) / prevCompletion * 100).toFixed(1) : 'N/A';

      comparisonText = `上一周期 (${prevPeriodLabel}) 数据对比：\n` +
        `- 登录活跃人数: ${comparisonData.userActivity.loginActiveUsers} → ${userActivity.loginActiveUsers} (${learnersChange !== 'N/A' ? (parseFloat(learnersChange) >= 0 ? '+' : '') + learnersChange + '%' : 'N/A'})\n` +
        `- 总学习时长: ${formatDuration(prevDuration)} → ${formatDuration(currDuration)} (${durationChange !== 'N/A' ? (parseFloat(durationChange) >= 0 ? '+' : '') + durationChange + '%' : 'N/A'})\n` +
        `- 活跃学习人数: ${comparisonData.learningStats.activeLearners} → ${learningStats.activeLearners}\n` +
        `- 课程完成数: ${comparisonData.learningStats.courseCompletions} → ${learningStats.courseCompletions}\n` +
        `- 培训覆盖率: ${(prevCoverage * 100).toFixed(1)}% → ${(currCoverage * 100).toFixed(1)}% (${coverageChange !== 'N/A' ? (parseFloat(coverageChange) >= 0 ? '+' : '') + coverageChange + '%' : 'N/A'})\n` +
        `- 课程完成率: ${(prevCompletion * 100).toFixed(1)}% → ${(currCompletion * 100).toFixed(1)}% (${completionChange !== 'N/A' ? (parseFloat(completionChange) >= 0 ? '+' : '') + completionChange + '%' : 'N/A'})\n` +
        `- 考试总参与: ${comparisonData.examStats.totalParticipants} → ${examStats.totalParticipants}\n` +
        `- 考试平均分: ${comparisonData.examStats.avgScore.toFixed(1)} → ${examStats.avgScore.toFixed(1)}\n` +
        `- 考试通过率: ${(comparisonData.examStats.avgPassRate * 100).toFixed(1)}% → ${(examStats.avgPassRate * 100).toFixed(1)}%\n` +
        `- 学习达标率: ${(comparisonData.trainingManagementMetrics.learningComplianceRate * 100).toFixed(1)}% → ${(trainingManagementMetrics.learningComplianceRate * 100).toFixed(1)}%`;
    }

    return `# 全站培训效果分析报告生成任务 - ${reportType === 'weekly' ? '周报' : reportType === 'monthly' ? '月报' : '季报'}

## 统计时间范围
${formatDate(startDate)} 至 ${formatDate(endDate)}

## 一、培训参与与覆盖分析
- 总员工数: ${userActivity.totalUsers}人
- 周期内登录活跃: ${userActivity.loginActiveUsers}人
- 周期内学习活跃: ${userActivity.learningActiveUsers}人（有实际学习行为）
- 培训覆盖率: ${(trainingManagementMetrics.trainingCoverageRate * 100).toFixed(1)}%
- 新注册用户: ${userActivity.newUsers}人
- 登录次数: ${userActivity.loginCount}次
- 平均会话时长: ${userActivity.avgSessionDuration.toFixed(1)}分钟
- 每日登录活跃用户趋势: ${userActivity.dau.join(', ')}

## 二、学习效果与完成度分析
- 总学习时长: ${formatDuration(learningStats.totalLearningDuration)}
- 学习会话数: ${learningStats.totalSessions}次
- 平均单次学习时长: ${formatDuration(learningStats.avgSessionDuration)}
- 课程完成数: ${learningStats.courseCompletions}个
- 课程完成率: ${(trainingManagementMetrics.courseCompletionRate * 100).toFixed(1)}%
- 活跃学习人数: ${learningStats.activeLearners}人
- 人均学习时长: ${formatDuration(trainingManagementMetrics.avgLearningDurationPerPerson)}
- 学习达标率: ${(trainingManagementMetrics.learningComplianceRate * 100).toFixed(1)}%

### 热门课程TOP5
${learningStats.topCourses.map((c, i) =>
  `${i + 1}. ${c.courseName} - ${c.learnerCount}人学习, ${formatDuration(c.totalDuration)}`
).join('\n')}

### 分部门学习统计
${deptLearningText || '暂无数据'}

## 三、培训考核与达标分析
- 周期内考试数: ${examStats.totalExams}场
- 应考人数: ${userActivity.totalUsers}人
- 实考人数: ${examStats.totalParticipants}人次
- 缺考人数: ${trainingManagementMetrics.examAbsenceCount}人
- 考试参考率: ${(trainingManagementMetrics.examAttendanceRate * 100).toFixed(1)}%
- 平均分数: ${examStats.avgScore.toFixed(1)}分
- 平均通过率: ${(examStats.avgPassRate * 100).toFixed(1)}%

### 各考试详细数据
${examStats.examDetails.map(e =>
  `- ${e.examName}: ${e.participantCount}人参与, 平均分${e.avgScore.toFixed(1)}, 通过率${(e.passRate * 100).toFixed(1)}%`
).join('\n') || '暂无数据'}

### 分部门考试统计
${deptExamText || '暂无数据'}

## 四、部门培训效能对比排名
${deptRankingText || '暂无数据'}

## 五、培训进度预警名单
${atRiskText || '暂无需要预警的学员'}

## 六、环比数据对比
${comparisonText}

## 任务要求
请基于以上企业培训数据，生成一份面向培训管理团队的全站培训效果分析${reportType === 'weekly' ? '周报' : reportType === 'monthly' ? '月报' : '季报'}。报告必须包含以下内容，并以JSON格式输出：

### 1. 执行摘要
- 本期培训关键指标概览
- 与上一周期的真实数据对比（变化幅度）
- 需要培训管理团队关注的核心发现

### 2. 培训参与与覆盖分析
- 培训覆盖率分析（有学习记录人数占总员工比例）
- 登录活跃 vs 学习活跃差异分析（识别"登录但未学习"的情况）
- 新员工培训接入情况

### 3. 学习效果与完成度分析
- 学习时长与参与度分析
- 课程完成率与达标率分析
- 热门课程与冷门课程分析
- 学习行为模式洞察

### 4. 培训考核与达标分析
- 考试参与情况（应考/实考/缺考人数及参考率）
- 各部门考试表现对比
- 考核质量与难度分析

### 5. 部门培训效能对比
- 各部门综合效能排名及得分
- 优势部门经验总结
- 落后部门原因分析与改进建议

### 6. 培训风险与合规预警
- 培训进度滞后的学员/部门
- 缺考风险预警
- 学习合规不达标预警

### 7. 培训管理行动建议
- 短期行动（本周内可执行，如：通知缺考人员补考、提醒零学习记录员工）
- 中期优化（本月内推进，如：调整课程内容、增加培训频次）
- 长期规划（季度层面，如：建立培训激励机制、优化课程体系）

### 8. 需要跟进的人员名单
- 学习时长为0或未达标的学员
- 缺考或考试未通过的学员
- 具体跟进建议（通知部门主管、安排一对一辅导等）

### 9. 完整报告正文
以Markdown格式编写完整的、可直接展示给培训管理团队的报告正文，包含：
- 专业的标题和概述
- 详细的数据分析（使用表格展示关键数据）
- 具体建议和行动项
- 下期重点关注事项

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
    "participation": {
      "trainingCoverageRate": ${trainingManagementMetrics.trainingCoverageRate},
      "loginActive": ${userActivity.loginActiveUsers},
      "learningActive": ${userActivity.learningActiveUsers},
      "newUsers": ${userActivity.newUsers}
    },
    "learning": {
      "totalDuration": ${learningStats.totalLearningDuration},
      "completionRate": ${trainingManagementMetrics.courseCompletionRate},
      "complianceRate": ${trainingManagementMetrics.learningComplianceRate},
      "avgDurationPerPerson": ${trainingManagementMetrics.avgLearningDurationPerPerson},
      "topCourses": ${JSON.stringify(learningStats.topCourses.map(c => ({ name: c.courseName, learners: c.learnerCount })))}
    },
    "exam": {
      "totalExams": ${examStats.totalExams},
      "attendanceRate": ${trainingManagementMetrics.examAttendanceRate},
      "absenceCount": ${trainingManagementMetrics.examAbsenceCount},
      "avgPassRate": ${examStats.avgPassRate},
      "overall": "整体评估"
    },
    "departmentRanking": ${JSON.stringify(trainingManagementMetrics.departmentRanking)},
    "atRiskLearners": ${JSON.stringify(trainingManagementMetrics.atRiskLearners)},
    "comparison": {
      "coverageChange": "${comparisonData ? ((trainingManagementMetrics.trainingCoverageRate - comparisonData.trainingManagementMetrics.trainingCoverageRate) * 100).toFixed(1) + '%' : 'N/A'}",
      "completionChange": "${comparisonData ? ((trainingManagementMetrics.courseCompletionRate - comparisonData.trainingManagementMetrics.courseCompletionRate) * 100).toFixed(1) + '%' : 'N/A'}",
      "complianceChange": "${comparisonData ? ((trainingManagementMetrics.learningComplianceRate - comparisonData.trainingManagementMetrics.learningComplianceRate) * 100).toFixed(1) + '%' : 'N/A'}"
    },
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
2. 分析要有深度，不仅描述数据，更要解释原因并给出培训管理视角的洞察
3. 建议要切实可行，任务要具体明确，适合培训管理团队执行
4. 风险预警要准确，不要过度敏感，聚焦培训进度和合规问题
5. 确保JSON格式完全正确，没有语法错误
6. 报告内容面向培训管理团队和人力资源部门，语言正式、专业
7. 所有对比数据必须使用提供的环比真实数据，不要估算
8. 报告中不得出现"运营""平台运营"等词汇，统一使用"培训管理""培训效果"等表述

现在开始生成全站培训效果分析${reportType === 'weekly' ? '周报' : reportType === 'monthly' ? '月报' : '季报'}：`;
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
          throw new Error('COREGPU_API_KEY is not configured');
        }

        const response = await axios.post(
          this.apiUrl,
          {
            model: this.model,
            messages: [
              {
                role: 'system',
                content: '你是一位资深的企业培训管理顾问，擅长从培训效果评估、学习行为分析和组织发展视角解读数据。你的报告面向培训管理团队和人力资源部门，帮助他们了解培训项目的执行效果、识别培训短板、制定针对性的培训管理行动方案。报告中不得使用"运营""平台运营"等词汇，统一使用"培训管理""培训效果"等表述。',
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
            timeout: 240000,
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

        logLLMError('[SiteAnalysisReportService] AI API call failed', error, {
          attempt: `${attempt + 1}/${this.retryConfig.maxRetries + 1}`,
          model: this.model,
        });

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

    const detail = formatLLMError(lastError);
    console.error(`[SiteAnalysisReportService] All ${this.retryConfig.maxRetries + 1} attempts failed: ${detail}`);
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
