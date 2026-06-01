import { Request, Response } from 'express';
import PresenceGuardService from '../services/PresenceGuardService';
import ConsentService from '../services/ConsentService';
import CourseSession from '../models/CourseSession';
import Course from '../models/Course';

interface AuthRequest extends Request {
  user?: any;
}

class PresenceGuardController {
  // 获取课程在席检测配置
  async getGuardConfig(req: AuthRequest, res: Response) {
    try {
      const { courseId } = req.params;
      const course = await Course.findByPk(courseId);
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }
      return res.json({
        enabled: course.presenceConfig?.enabled || false,
        config: course.presenceConfig || null,
      });
    } catch (error: any) {
      console.error('getGuardConfig error:', error);
      return res.status(500).json({ message: error.message });
    }
  }

  // 上报检测结果
  async reportCheckResult(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      const result = await PresenceGuardService.processCheckReport(userId, req.body);
      return res.json(result);
    } catch (error: any) {
      console.error('reportCheckResult error:', error);
      return res.status(400).json({ message: error.message });
    }
  }

  // 上传异常截图
  async uploadEvidence(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      const { sessionId, checkId } = req.body;
      if (!req.file) {
        return res.status(400).json({ message: 'No file uploaded' });
      }
      const result = await PresenceGuardService.processEvidenceUpload(userId, sessionId, checkId, req.file);
      return res.json(result);
    } catch (error: any) {
      console.error('uploadEvidence error:', error);
      return res.status(400).json({ message: error.message });
    }
  }

  // 查询 L3 结果
  async resolveCheck(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      const { checkId, sessionId } = req.body;
      const result = await PresenceGuardService.resolveL3Check(userId, sessionId, checkId);
      return res.json(result);
    } catch (error: any) {
      console.error('resolveCheck error:', error);
      return res.status(400).json({ message: error.message });
    }
  }

  // 心跳
  async heartbeat(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      const result = await PresenceGuardService.processHeartbeat(userId, req.body);
      return res.json(result);
    } catch (error: any) {
      console.error('heartbeat error:', error);
      return res.status(400).json({ message: error.message });
    }
  }

  // 获取学习报表
  async getLearningReport(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      const { courseId } = req.params;
      const result = await PresenceGuardService.getLearningReport(userId, courseId);
      return res.json(result);
    } catch (error: any) {
      console.error('getLearningReport error:', error);
      return res.status(500).json({ message: error.message });
    }
  }

  // 记录同意
  async recordConsent(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      const { courseId, agreed, policyVersion, consentTextHash } = req.body;
      const result = await ConsentService.recordConsent({
        userId,
        courseId,
        agreed,
        policyVersion,
        consentTextHash,
        ip: req.ip || undefined,
        userAgent: req.headers['user-agent'] || undefined,
        source: 'web',
      });
      return res.json({ success: true, record: result });
    } catch (error: any) {
      console.error('recordConsent error:', error);
      return res.status(500).json({ message: error.message });
    }
  }

  // 撤回同意
  async revokeConsent(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      const { courseId } = req.body;
      await ConsentService.revokeConsent(userId, courseId);
      return res.json({ success: true });
    } catch (error: any) {
      console.error('revokeConsent error:', error);
      return res.status(500).json({ message: error.message });
    }
  }

  // 查询同意状态
  async getConsentStatus(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      const { courseId } = req.query;
      const result = await ConsentService.getConsentStatus(userId, courseId as string | undefined);
      return res.json(result);
    } catch (error: any) {
      console.error('getConsentStatus error:', error);
      return res.status(500).json({ message: error.message });
    }
  }

  // 激活在席检测
  async activate(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      const { sessionId } = req.body;
      const session = await CourseSession.findByPk(sessionId);
      if (!session || session.userId !== userId) {
        return res.status(404).json({ message: 'Session not found' });
      }

      const course = await Course.findByPk(session.courseId);
      const config = course?.presenceConfig || null;

      await session.update({
        guardStatus: 'active',
        presenceConfigSnapshot: config,
        cameraPermission: 'granted',
      });

      // 开启 active segment
      const SegmentLedgerService = (await import('../services/SegmentLedgerService')).default;
      await SegmentLedgerService.openActiveSegment(sessionId, 'normal');

      // 安排第一次检测时间
      const minInterval = config?.l1?.checkMinIntervalSec || 45;
      const maxInterval = config?.l1?.checkMaxIntervalSec || 75;
      const nextInterval = Math.floor(Math.random() * (maxInterval - minInterval + 1)) + minInterval;
      const nextCheckAt = new Date(Date.now() + nextInterval * 1000);
      await session.update({ nextPresenceCheckAt: nextCheckAt });

      return res.json({
        success: true,
        guardStatus: 'active',
        nextPresenceCheckAt: nextCheckAt,
      });
    } catch (error: any) {
      console.error('activate error:', error);
      return res.status(500).json({ message: error.message });
    }
  }

  // 关闭在席检测
  async deactivate(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      const { sessionId } = req.body;
      const session = await CourseSession.findByPk(sessionId);
      if (!session || session.userId !== userId) {
        return res.status(404).json({ message: 'Session not found' });
      }

      // 结算并关闭
      await PresenceGuardService.finalizeSession(sessionId);

      return res.json({ success: true, guardStatus: 'completed' });
    } catch (error: any) {
      console.error('deactivate error:', error);
      return res.status(500).json({ message: error.message });
    }
  }

  // 恢复在席检测
  async resume(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      const { sessionId } = req.body;
      const result = await PresenceGuardService.resumeSession(userId, sessionId);
      return res.json(result);
    } catch (error: any) {
      console.error('resume error:', error);
      return res.status(400).json({ message: error.message });
    }
  }
}

export default new PresenceGuardController();
