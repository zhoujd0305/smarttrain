import { Router } from 'express';
import AnnouncementController from '../controllers/AnnouncementController';
import { authenticateJWT, authorizeRole } from '../middleware/auth';

const router = Router();

// 创建公告（所有已登录用户均可发布）
router.post(
  '/',
  authenticateJWT,
  AnnouncementController.createAnnouncement
);

// 获取公告列表
router.get('/', authenticateJWT, AnnouncementController.getAnnouncements);

// 搜索公告
router.get('/search', authenticateJWT, AnnouncementController.searchAnnouncements);

// 获取单个公告详情
router.get('/:id', authenticateJWT, AnnouncementController.getAnnouncementById);

// 删除公告（仅管理员 - ENTERPRISE_ADMIN 和 ADMIN）
router.delete(
  '/:id',
  authenticateJWT,
  authorizeRole(['ENTERPRISE_ADMIN', 'ADMIN']),
  AnnouncementController.deleteAnnouncement
);

export default router;
