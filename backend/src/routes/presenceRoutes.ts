import express from 'express';
import PresenceGuardController from '../controllers/PresenceGuardController';
import { authenticateJWT } from '../middleware/auth';
import { highFreqRateLimit } from '../middleware/rateLimiter';
import upload from '../middleware/upload';

const router = express.Router();

// 获取课程在席检测配置
router.get('/guard-config/:courseId', authenticateJWT, PresenceGuardController.getGuardConfig);

// 上报检测结果
router.post('/check-report', authenticateJWT, highFreqRateLimit, PresenceGuardController.reportCheckResult);

// 上传异常截图
router.post('/check-evidence', authenticateJWT, highFreqRateLimit, upload.single('image'), PresenceGuardController.uploadEvidence);

// 查询 L3 结果
router.post('/check-resolve', authenticateJWT, PresenceGuardController.resolveCheck);

// 心跳
router.post('/heartbeat', authenticateJWT, highFreqRateLimit, PresenceGuardController.heartbeat);

// 获取学习报表
router.get('/learning-report/:courseId', authenticateJWT, PresenceGuardController.getLearningReport);

// 同意记录
router.post('/consent', authenticateJWT, PresenceGuardController.recordConsent);
router.post('/consent/revoke', authenticateJWT, PresenceGuardController.revokeConsent);
router.get('/consent/status', authenticateJWT, PresenceGuardController.getConsentStatus);

// 激活/关闭/恢复在席检测
router.post('/activate', authenticateJWT, PresenceGuardController.activate);
router.post('/deactivate', authenticateJWT, PresenceGuardController.deactivate);
router.post('/resume', authenticateJWT, PresenceGuardController.resume);

export default router;
