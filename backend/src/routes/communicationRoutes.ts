import express from 'express';
import { authenticateJWT, checkUserFrozen } from '../middleware/auth';
import CommunicationController from '../controllers/CommunicationController';

const router = express.Router();

// 用户端路由
// 获取可评论资源列表
router.get('/targets', authenticateJWT, checkUserFrozen, CommunicationController.getTargets);

// 提交内容
router.post('/submit', authenticateJWT, checkUserFrozen, CommunicationController.submitPost);

// 获取评论列表 (前台展示)
router.get('/list', authenticateJWT, checkUserFrozen, CommunicationController.getPosts);

// 获取我的记录
router.get('/my-posts', authenticateJWT, checkUserFrozen, CommunicationController.getMyPosts);

// 获取所有通过审核的内容（用于交流中心首页）
router.get('/all', authenticateJWT, checkUserFrozen, CommunicationController.getAllApprovedPosts);

// 管理端路由
// 获取审核队列
router.get('/admin/pending-list', authenticateJWT, checkUserFrozen, CommunicationController.getPendingPosts);

// 执行审核
router.put('/admin/audit', authenticateJWT, checkUserFrozen, CommunicationController.auditPost);

// 获取已通过审核的内容（用于管理员管理）
router.get('/admin/approved-list', authenticateJWT, checkUserFrozen, CommunicationController.getApprovedPostsForAdmin);

// 删除内容
router.delete('/admin/delete/:id', authenticateJWT, checkUserFrozen, CommunicationController.deletePost);

// 切换置顶状态
router.put('/admin/toggle-pin/:id', authenticateJWT, checkUserFrozen, CommunicationController.togglePinPost);

export default router;
