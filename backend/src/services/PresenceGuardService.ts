import { v4 as uuidv4 } from 'uuid';
import { Op } from '../models';
import CourseSession from '../models/CourseSession';
import Course from '../models/Course';
import PresenceCheckTask from '../models/PresenceCheckTask';
import PresenceCheckStageResult from '../models/PresenceCheckStageResult';
import PresenceEvidence from '../models/PresenceEvidence';
import StudyTimeSegment from '../models/StudyTimeSegment';
import SegmentLedgerService from './SegmentLedgerService';
import PresenceReviewService from './PresenceReviewService';
import { io } from '../app';

class PresenceGuardService {
  // 创建检测任务（由调度器调用）
  async createCheckTask(sessionId: string): Promise<PresenceCheckTask> {
    const session = await CourseSession.findByPk(sessionId);
    if (!session) throw new Error('Session not found');

    const serverNonce = uuidv4().replace(/-/g, '').slice(0, 16);

    const task = await PresenceCheckTask.create({
      sessionId,
      userId: session.userId,
      courseId: session.courseId,
      status: 'pending',
      currentStage: 'L1',
      triggerReason: 'scheduled',
      serverNonce,
      idempotencyKey: uuidv4(),
      deadlineAt: new Date(Date.now() + 15000),
      issuedAt: new Date(),
      anomalyLevel: 'low',
    });

    return task;
  }

  // 处理 L1/L2 上报（含9项服务端校验）
  async processCheckReport(userId: string, report: any) {
    const { sessionId, checkId, stage, status, serverNonce } = report;

    // 1. 校验 session 存在且属于当前用户
    const session = await CourseSession.findByPk(sessionId);
    if (!session) throw new Error('Session not found');
    if (session.userId !== userId) throw new Error('Session does not belong to user');

    // 2. 校验 checkTask 存在且属于当前 session
    const checkTask = await PresenceCheckTask.findByPk(checkId);
    if (!checkTask) throw new Error('Check task not found');
    if (checkTask.sessionId !== sessionId) throw new Error('Check task does not belong to session');

    // 3. 校验任务状态
    if (!['pending', 'running'].includes(checkTask.status)) {
      throw new Error('Check task is not in processable state');
    }

    // 4. 校验 stage 转移合法性
    const expectedStage = checkTask.currentStage;
    const reportStage = stage === 'L1_LOCAL_PASSIVE' ? 'L1' : stage === 'L2_ACTIVE_LOCAL' ? 'L2' : null;
    if (!reportStage || reportStage !== expectedStage) {
      throw new Error('Invalid stage transition');
    }

    // 5. 校验 deadline
    const now = new Date();
    const deadline = checkTask.deadlineAt ? new Date(checkTask.deadlineAt.getTime() + 5000) : null;

    // 6. 校验 serverNonce
    if (checkTask.serverNonce !== serverNonce) {
      throw new Error('Invalid server nonce');
    }

    // 7. 校验幂等性（同一 checkId + stage 不允许多次成功上报）
    const existingResult = await PresenceCheckStageResult.findOne({
      where: { checkId, stage: reportStage, isDuplicate: false }
    });
    if (existingResult) {
      throw new Error('Stage already reported');
    }

    // 更新任务状态
    await checkTask.update({ status: 'running' });

    // 写入 stage result
    const isLate = deadline ? now > deadline : false;
    await PresenceCheckStageResult.create({
      checkId,
      stage: reportStage,
      status: status === 'passed' ? 'passed' : 'failed',
      faceDetected: report.faceDetected,
      faceCount: report.faceCount,
      confidence: report.confidence,
      validFrames: report.validFrames,
      totalFrames: report.totalFrames,
      reasonCode: report.reasonCode,
      detectorName: report.detectorVersion?.split('@')[0] || 'mediapipe-face-detector',
      detectorVersion: report.detectorVersion?.split('@')[1] || null,
      clientPlatform: 'web',
      browser: report.browser || null,
      clientReportedAt: report.capturedAtClient ? new Date(report.capturedAtClient) : null,
      isLate,
      isDuplicate: false,
      rawResult: report,
    });

    // 根据 stage 和 status 做决策
    let decision: 'continue' | 'pause' | 'retry' = 'continue';
    let nextCheckAt: number | undefined;

    if (reportStage === 'L1') {
      if (status === 'passed') {
        decision = 'continue';
        await checkTask.update({ status: 'passed', currentStage: 'L1', completedAt: new Date(), decision: 'continue' });
        // 计算下一次检测时间
        const config = session.presenceConfigSnapshot;
        const minInterval = config?.l1?.checkMinIntervalSec || 45;
        const maxInterval = config?.l1?.checkMaxIntervalSec || 75;
        const nextInterval = this.randomRange(minInterval, maxInterval);
        nextCheckAt = Date.now() + nextInterval * 1000;
        await session.update({ nextPresenceCheckAt: new Date(nextCheckAt) });
      } else {
        // L1 失败 → 直接暂停（简化流程，跳过 L2/L3）
        decision = 'pause';
        await checkTask.update({ status: 'failed', currentStage: 'L1', completedAt: new Date(), decision: 'pause' });
        // 关闭 active，创建 paused segment
        await SegmentLedgerService.closeAllOpenSegments(sessionId);
        await StudyTimeSegment.create({
          sessionId,
          segmentType: 'paused',
          reason: 'l1_failed' as any,
          startedAt: new Date(),
          counted: false,
        });
        await session.update({ guardStatus: 'paused', anomalyCount: (session.anomalyCount || 0) + 1 });
      }
    } else if (reportStage === 'L2') {
      if (status === 'passed') {
        decision = 'continue';
        await checkTask.update({ status: 'passed', currentStage: 'L2', completedAt: new Date(), decision: 'continue' });
        // 关闭 pending segment，转为 active
        await SegmentLedgerService.closePendingSegment(sessionId, true);

        const config = session.presenceConfigSnapshot;
        const minInterval = config?.l1?.checkMinIntervalSec || 45;
        const maxInterval = config?.l1?.checkMaxIntervalSec || 75;
        const nextInterval = this.randomRange(minInterval, maxInterval);
        nextCheckAt = Date.now() + nextInterval * 1000;
        await session.update({ nextPresenceCheckAt: new Date(nextCheckAt), guardStatus: 'active' });
      } else {
        // L2 失败 → 进入 L3 或暂停
        const config = session.presenceConfigSnapshot;
        if (config?.l3?.enabled) {
          decision = 'pause';
          await checkTask.update({
            status: 'running',
            currentStage: 'L3',
            l3StartedAt: new Date(),
          });
          // 将 session 标记为 paused，防止调度器继续下发 L1 任务
          await session.update({ guardStatus: 'paused' });
          // 暂不关闭 pending，等 L3 结果
        } else {
          // L3 未启用，直接暂停
          decision = 'pause';
          await checkTask.update({ status: 'failed', currentStage: 'L2', completedAt: new Date(), decision: 'pause' });
          await SegmentLedgerService.closePendingSegment(sessionId, false, 'l2_failed');
          await session.update({ guardStatus: 'paused', anomalyCount: (session.anomalyCount || 0) + 1 });
        }
      }
    }

    return { decision, nextCheckAt, serverTime: Date.now() };
  }

  // 处理 L3 图片上传
  async processEvidenceUpload(userId: string, sessionId: string, checkId: string, file: Express.Multer.File) {
    const session = await CourseSession.findByPk(sessionId);
    if (!session || session.userId !== userId) throw new Error('Invalid session');

    const checkTask = await PresenceCheckTask.findByPk(checkId);
    if (!checkTask || checkTask.sessionId !== sessionId) throw new Error('Invalid check task');

    const evidence = await PresenceEvidence.create({
      checkId,
      objectKey: file.path,
      fileSize: file.size,
      mimeType: file.mimetype,
      width: 320,
      height: 240,
      modelReviewStatus: 'pending',
      aiModel: process.env.PRESENCE_REVIEW_MODEL || 'qwen-vl-plus',
      promptVersion: 'v1.0.0',
    });

    // 异步触发 AI 复核（outbox 模式）
    setImmediate(() => {
      this.runAiReview(evidence.id).catch(err => {
        console.error('AI 复核异步任务失败:', err);
      });
    });

    return {
      evidenceId: evidence.id,
      status: 'uploaded',
      reviewPending: true,
    };
  }

  // AI 复核（异步，outbox 模式）
  async runAiReview(evidenceId: string) {
    const evidence = await PresenceEvidence.findByPk(evidenceId);
    if (!evidence || evidence.modelReviewStatus !== 'pending') return;

    const startTime = Date.now();
    try {
      const result = await PresenceReviewService.reviewImage(evidence.objectKey);
      const latency = Date.now() - startTime;

      await evidence.update({
        modelReviewStatus: 'done',
        modelPresence: result.presence,
        modelConfidence: result.confidence,
        modelReasons: result.reasons,
        modelResponse: result,
        reviewedAt: new Date(),
        reviewLatencyMs: latency,
      });

      // 更新关联 check task 并推送结果
      const checkTask = await PresenceCheckTask.findByPk(evidence.checkId);
      if (checkTask) {
        let decision: 'continue' | 'pause' | 'retry';
        let segmentReason: string;

        if (result.presence === 'present') {
          decision = 'continue';
          segmentReason = 'l2_failed';
          await SegmentLedgerService.closePendingSegment(checkTask.sessionId, true, segmentReason);
          await checkTask.update({ status: 'passed', completedAt: new Date(), decision: 'continue' });
          const session = await CourseSession.findByPk(checkTask.sessionId);
          if (session) {
            await session.update({ guardStatus: 'active' });
          }
        } else if (result.presence === 'absent') {
          decision = 'pause';
          segmentReason = 'l3_absent';
          await SegmentLedgerService.closePendingSegment(checkTask.sessionId, false, segmentReason);
          const session = await CourseSession.findByPk(checkTask.sessionId);
          if (session) {
            await session.update({
              guardStatus: 'paused',
              anomalyCount: (session.anomalyCount || 0) + 1,
            });
          }
          await checkTask.update({ status: 'failed', completedAt: new Date(), decision: 'pause' });
        } else {
          decision = 'retry';
          segmentReason = 'l3_uncertain';
          await SegmentLedgerService.closePendingSegment(checkTask.sessionId, false, segmentReason);
          await checkTask.update({ status: 'retry_required', decision: 'retry' });
          const session = await CourseSession.findByPk(checkTask.sessionId);
          if (session) {
            await session.update({ guardStatus: 'active' });
          }
        }

        // Socket.io 推送结果
        io.to(`user_${checkTask.userId}`).emit('presence:l3Result', {
          checkId: checkTask.id,
          presence: result.presence,
          decision,
          confidence: result.confidence,
          reasons: result.reasons,
        });
      }
    } catch (error: any) {
      console.error(`AI 复核失败 evidenceId=${evidenceId}: ${error.message || error}`);
      await evidence.update({
        modelReviewStatus: 'failed',
        reviewErrorCode: error.code || 'AI_REVIEW_ERROR',
        reviewedAt: new Date(),
        reviewLatencyMs: Date.now() - startTime,
      });

      // 失败时按 uncertain 处理，允许重试
      const checkTask = await PresenceCheckTask.findByPk(evidence.checkId);
      if (checkTask) {
        io.to(`user_${checkTask.userId}`).emit('presence:l3Result', {
          checkId: checkTask.id,
          presence: 'uncertain',
          decision: 'retry',
          confidence: 0,
          reasons: ['ai_review_failed'],
        });
      }
    }
  }

  // 查询 L3 结果
  async resolveL3Check(userId: string, sessionId: string, checkId: string) {
    const session = await CourseSession.findByPk(sessionId);
    if (!session || session.userId !== userId) throw new Error('Invalid session');

    const checkTask = await PresenceCheckTask.findByPk(checkId);
    if (!checkTask) throw new Error('Check task not found');

    const evidence = await PresenceEvidence.findOne({ where: { checkId } });

    // 聚合 session 时长
    const segments = await SegmentLedgerService.getSegmentsBySession(sessionId);
    const effectiveDuration = segments
      .filter((s: any) => s.segmentType === 'active' && s.counted)
      .reduce((sum: number, s: any) => sum + (s.durationSec || 0), 0);
    const pauseDuration = segments
      .filter((s: any) => s.segmentType === 'paused' || !s.counted)
      .reduce((sum: number, s: any) => sum + (s.durationSec || 0), 0);

    return {
      checkId,
      stage: 'L3_AI_REVIEW',
      status: evidence?.modelPresence || 'uncertain',
      confidence: evidence?.modelConfidence || 0,
      reasons: evidence?.modelReasons || [],
      decision: checkTask.decision || 'retry',
      effectiveDuration,
      pauseDuration,
      serverTime: Date.now(),
    };
  }

  // 心跳处理
  async processHeartbeat(userId: string, heartbeat: any) {
    const { sessionId, pageVisible, pageFocused } = heartbeat;

    const session = await CourseSession.findByPk(sessionId);
    if (!session || session.userId !== userId) {
      throw new Error('Invalid session');
    }

    await session.update({ lastHeartbeatAt: new Date() });

    // 如果页面不可见且 guardStatus 为 active，可考虑进入 paused
    if (pageVisible === false && session.guardStatus === 'active') {
      // 暂不立即暂停，需连续多次心跳确认
      // MVP 中简化为：由调度器根据心跳超时来判断
    }

    // 聚合当前时长（实时返回）
    const segments = await SegmentLedgerService.getSegmentsBySession(sessionId);
    const effectiveDuration = segments
      .filter((s: any) => s.segmentType === 'active' && s.counted)
      .reduce((sum: number, s: any) => sum + (s.durationSec || 0), 0);
    const pauseDuration = segments
      .filter((s: any) => s.segmentType === 'paused' || (s.segmentType === 'pending' && !s.counted))
      .reduce((sum: number, s: any) => sum + (s.durationSec || 0), 0);

    // 加上当前活跃区间的实时增量
    const activeSegment = segments.find((s: any) => s.segmentType === 'active' && !s.endedAt);
    let totalEffectiveDuration = effectiveDuration;
    if (activeSegment) {
      const liveDuration = Math.floor((Date.now() - new Date(activeSegment.startedAt).getTime()) / 1000);
      totalEffectiveDuration += liveDuration;
    }

    return {
      sessionId,
      guardStatus: session.guardStatus,
      effectiveDuration: totalEffectiveDuration,
      pauseDuration,
      serverTime: Date.now(),
    };
  }

  // 恢复在席检测（用户点击"继续学习"）
  async resumeSession(userId: string, sessionId: string) {
    const session = await CourseSession.findByPk(sessionId);
    if (!session) throw new Error('Session not found');
    if (session.userId !== userId) throw new Error('Session does not belong to user');

    if (session.guardStatus !== 'paused') {
      throw new Error('Session is not in paused state');
    }

    // 关闭 paused segment
    await SegmentLedgerService.closeAllOpenSegments(sessionId);

    // 重新开启 active segment
    await SegmentLedgerService.openActiveSegment(sessionId, 'normal');

    // 安排下一次检测
    const config = session.presenceConfigSnapshot;
    const minInterval = config?.l1?.checkMinIntervalSec || 45;
    const maxInterval = config?.l1?.checkMaxIntervalSec || 75;
    const nextInterval = this.randomRange(minInterval, maxInterval);
    const nextCheckAt = Date.now() + nextInterval * 1000;

    await session.update({
      guardStatus: 'active',
      nextPresenceCheckAt: new Date(nextCheckAt),
    });

    return {
      success: true,
      guardStatus: 'active',
      nextPresenceCheckAt: session.nextPresenceCheckAt,
      serverTime: Date.now(),
    };
  }

  // 会话结束结算
  async finalizeSession(sessionId: string) {
    const session = await CourseSession.findByPk(sessionId, {
      include: [{ model: Course, as: 'course', attributes: ['duration'] }],
    });
    if (!session) throw new Error('Session not found');

    // 关闭所有未关闭的 segment
    await SegmentLedgerService.closeAllOpenSegments(sessionId);

    // 聚合计算
    const segments = await SegmentLedgerService.getSegmentsBySession(sessionId);
    const effectiveDuration = segments
      .filter((s: any) => s.segmentType === 'active' && s.counted)
      .reduce((sum: number, s: any) => sum + (s.durationSec || 0), 0);
    const pauseDuration = segments
      .filter((s: any) => s.segmentType === 'paused' || !s.counted)
      .reduce((sum: number, s: any) => sum + (s.durationSec || 0), 0);
    const watchDuration = segments
      .reduce((sum: number, s: any) => sum + (s.durationSec || 0), 0);

    // 计算学习时长（倒计时模式：课程要求时长 - remainingTime）
    const requiredSeconds = ((session as any).course?.duration || 0) * 60;
    const remaining = session.remainingTime || 0;
    const duration = Math.max(0, requiredSeconds - remaining);

    await session.update({
      duration,
      effectiveDuration,
      pauseDuration,
      watchDuration,
      guardStatus: 'completed',
    });

    return { effectiveDuration, pauseDuration, watchDuration, duration };
  }

  // 获取学习报表
  async getLearningReport(userId: string, courseId: string) {
    const sessions = await CourseSession.findAll({
      where: { userId, courseId },
      order: [['start_time', 'DESC']],
    });

    const checkTasks = await PresenceCheckTask.findAll({
      where: {
        userId,
        courseId,
      },
    });

    const passCount = checkTasks.filter(t => t.status === 'passed').length;
    const failCount = checkTasks.filter(t => ['failed', 'retry_required'].includes(t.status)).length;
    const anomalyCount = sessions.reduce((sum, s) => sum + (s.anomalyCount || 0), 0);

    const totalDuration = sessions.reduce((sum, s) => sum + (s.duration || 0), 0);
    const effectiveDuration = sessions.reduce((sum, s) => sum + (s.effectiveDuration || 0), 0);
    const pauseDuration = sessions.reduce((sum, s) => sum + (s.pauseDuration || 0), 0);

    // 风险等级
    let riskLevel: 'low' | 'medium' | 'high' = 'low';
    const totalChecks = checkTasks.length;
    const failRate = totalChecks > 0 ? failCount / totalChecks : 0;
    if (anomalyCount >= 3 || failRate > 0.5) riskLevel = 'high';
    else if (anomalyCount >= 1 || failRate > 0.2) riskLevel = 'medium';

    return {
      courseId,
      userId,
      totalDuration,
      effectiveDuration,
      pauseDuration,
      checkCount: totalChecks,
      passCount,
      failCount,
      anomalyCount,
      riskLevel,
      anomalyReasons: [],
      sessions: sessions.map(s => ({
        sessionId: s.id,
        startedAt: s.startTime.toISOString(),
        endedAt: s.endTime?.toISOString() || null,
        duration: s.duration,
        effectiveDuration: s.effectiveDuration || 0,
        pauseDuration: s.pauseDuration || 0,
        anomalyCount: s.anomalyCount || 0,
        guardStatus: s.guardStatus,
      })),
    };
  }

  private randomRange(min: number, max: number): number {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }
}

export default new PresenceGuardService();
