import express from 'express';
import { NotificationController } from '../controllers/NotificationController';
import { authenticateJWT, checkUserFrozen, authorizeRole } from '../middleware/auth';

const router = express.Router();
const notificationController = new NotificationController();

// Protected routes - all notification routes require authentication
router.get('/', authenticateJWT, checkUserFrozen, notificationController.getNotifications);
router.get('/stats', authenticateJWT, checkUserFrozen, notificationController.getNotificationStats);
router.get('/unread-count', authenticateJWT, checkUserFrozen, notificationController.getUnreadCount);
router.put('/:id/read', authenticateJWT, checkUserFrozen, notificationController.toggleReadStatus);
router.put('/read-all', authenticateJWT, checkUserFrozen, notificationController.markAllAsRead);
// 先定义具体路由，再定义通用路由，避免路由冲突
router.delete('/clear-all', authenticateJWT, checkUserFrozen, notificationController.clearAllNotifications);
router.delete('/:id', authenticateJWT, checkUserFrozen, notificationController.deleteNotification);

// Admin routes - require admin role (ENTERPRISE_ADMIN or ADMIN)
router.get('/admin/all', authenticateJWT, authorizeRole(['ENTERPRISE_ADMIN', 'ADMIN']), notificationController.getAllNotifications);
router.post('/admin/:id/revoke', authenticateJWT, authorizeRole(['ENTERPRISE_ADMIN', 'ADMIN']), notificationController.revokeNotification);
router.post('/admin/batch-revoke', authenticateJWT, authorizeRole(['ENTERPRISE_ADMIN', 'ADMIN']), notificationController.batchRevokeNotifications);

export default router;
