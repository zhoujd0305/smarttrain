import express from 'express';
import { authenticateJWT, authorizeRole } from '../middleware/auth';
import DashboardController from '../controllers/DashboardController';

const router = express.Router();

// Dashboard statistics routes (admin only)
router.get('/stats', authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), DashboardController.getStats);
router.get('/trend', authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), DashboardController.getTrend);

export default router;
