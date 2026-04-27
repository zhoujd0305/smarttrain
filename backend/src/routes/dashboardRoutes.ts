import express from 'express';
import { authenticateJWT, authorizeRole, checkUserFrozen } from '../middleware/auth';
import DashboardController from '../controllers/DashboardController';

const router = express.Router();

// Dashboard statistics routes (admin only)
router.get('/stats', authenticateJWT, checkUserFrozen, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), DashboardController.getStats);
router.get('/trend', authenticateJWT, checkUserFrozen, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), DashboardController.getTrend);

export default router;
