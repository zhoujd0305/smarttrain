import { Router } from 'express';
import PointController from '../controllers/PointController';
import { authenticateJWT, checkUserFrozen } from '../middleware/auth';
import upload from '../middleware/upload';

const router = Router();

// 使用身份验证中间件
router.use(authenticateJWT, checkUserFrozen);

// 成长中心 - 我的成长
router.get('/balance', PointController.getPointBalance);
router.get('/logs', PointController.getPointLogs);

// 成长中心 - 福利商城
router.get('/goods', PointController.getGoods);
router.post('/redeem', PointController.redeemGood);
router.get('/orders', PointController.getOrders);

// 商品图片上传
router.post('/admin/goods/upload', upload.single('image'), PointController.uploadGoodImage);
router.post('/admin/goods/upload-multiple', upload.array('images', 5), PointController.uploadGoodImages);
router.post('/admin/goods/cleanup-images', PointController.cleanupUnusedImages);

// 管理员功能
router.post('/admin/goods', PointController.createGood);
router.put('/admin/goods/:id', PointController.updateGood);
router.delete('/admin/goods/:id', PointController.deleteGood);
router.get('/admin/goods', PointController.getAllGoods);
router.get('/admin/orders', PointController.getAllOrders);
router.put('/admin/orders/:orderId/complete', PointController.completeOrder);
router.delete('/admin/orders/:orderId', PointController.deleteOrder);
router.post('/admin/adjust-points', PointController.adjustPoints);
router.get('/admin/adjust-points/logs', PointController.getInterventionLogs);
router.get('/admin/users/points', PointController.getAllUserPoints);

// 积分自动发放配置
router.get('/admin/configs', PointController.getPointConfigs);
router.put('/admin/configs', PointController.updatePointConfig);

// 积分自动发放记录
router.get('/admin/auto-logs', PointController.getAutoPointLogs);

export default router;
