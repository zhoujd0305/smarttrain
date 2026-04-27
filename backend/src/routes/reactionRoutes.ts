import { Router } from 'express';
import ReactionController from '../controllers/ReactionController';
import { authenticateJWT, checkUserFrozen } from '../middleware/auth';

const router = Router();

// 所有反应相关的路由都需要认证
router.use(authenticateJWT, checkUserFrozen);

// 添加/取消反应（点赞/送花）
router.post('/toggle', ReactionController.toggleReaction);

// 获取用户对多个帖子的反应状态
router.get('/user-reactions', ReactionController.getUserReactions);

// 获取单个帖子的反应统计
router.get('/stats/:postId', ReactionController.getPostReactionStats);

// 批量获取多个帖子的反应统计
router.get('/batch-stats', ReactionController.getBatchReactionStats);

export default router;
