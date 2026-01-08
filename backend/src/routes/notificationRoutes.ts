import express from 'express';
import { NotificationController } from '../controllers/NotificationController';
import { authenticateJWT } from '../middleware/auth';

const router = express.Router();
const notificationController = new NotificationController();

// Protected routes - all notification routes require authentication
router.get('/', authenticateJWT, notificationController.getNotifications);
router.get('/unread-count', authenticateJWT, notificationController.getUnreadCount);
router.put('/:id/read', authenticateJWT, notificationController.toggleReadStatus);
router.put('/read-all', authenticateJWT, notificationController.markAllAsRead);
// 先定义具体路由，再定义通用路由，避免路由冲突
router.delete('/clear-all', authenticateJWT, notificationController.clearAllNotifications);
router.delete('/:id', authenticateJWT, notificationController.deleteNotification);

export default router;