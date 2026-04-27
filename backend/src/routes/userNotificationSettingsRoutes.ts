import { Router } from 'express';
import UserNotificationSettingsController from '../controllers/UserNotificationSettingsController';
import { authenticateJWT } from '../middleware/auth';

const router = Router();

// 获取用户消息设置
router.get('/', authenticateJWT, UserNotificationSettingsController.getSettings);

// 更新用户消息设置
router.put('/', authenticateJWT, UserNotificationSettingsController.updateSettings);

// 重置用户消息设置为默认值
router.post('/reset', authenticateJWT, UserNotificationSettingsController.resetSettings);

// 根据用户设置清理过期消息
router.post('/cleanup', authenticateJWT, UserNotificationSettingsController.cleanupNotificationsBySettings);

// 获取有效的保留天数选项
router.get('/retention-days', UserNotificationSettingsController.getValidRetentionDays);

export default router;
