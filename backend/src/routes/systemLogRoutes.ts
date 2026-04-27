import { Router } from 'express';
import { systemLogController } from '../controllers/systemLogController';
import { authenticateJWT, authorizeRole, checkUserFrozen } from '../middleware/auth';

const router = Router();

// Create system log (for frontend to log events) - 允许所有认证用户创建日志
router.post('/', authenticateJWT, checkUserFrozen, systemLogController.createLog);

// All other routes require authentication and ENTERPRISE_ADMIN role
router.use(authenticateJWT, checkUserFrozen, authorizeRole(['ENTERPRISE_ADMIN']));

// Get system logs with filtering and pagination
router.get('/', systemLogController.getLogs);

// Get event categories for filtering
router.get('/event-categories', systemLogController.getEventCategories);

// Get operation types for filtering
router.get('/operation-types', systemLogController.getOperationTypes);

// Get log statistics
router.get('/statistics', systemLogController.getStatistics);

// Export logs
router.get('/export', systemLogController.exportLogs);

// Get single log by ID
router.get('/:id', systemLogController.getLogById);

// Delete single log by ID
router.delete('/:id', systemLogController.deleteLog);

// Delete old logs
router.delete('/cleanup', systemLogController.deleteOldLogs);

// Bulk delete logs
router.post('/bulk-delete', systemLogController.deleteLogsBulk);

export default router;
