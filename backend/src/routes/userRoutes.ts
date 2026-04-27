import express from 'express';
import { UserController } from '../controllers/UserController';
import { authenticateJWT, authorizeRole, checkUserFrozen } from '../middleware/auth';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

const router = express.Router();
const userController = new UserController();

// Rate limiter for login endpoint (more strict than global)
const loginLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 600, // Limit each IP to 600 login requests per windowMs
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many login attempts. Please try again later.' }
});

// Rate limiter for learning duration endpoints (based on user ID)
const learningLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10, // Limit each user to 10 requests per minute
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many learning duration requests. Please try again later.' },
  // Use user ID for rate limiting instead of IP
  keyGenerator: (req: any) => {
    return req.user?.id || ipKeyGenerator(req); // Use user ID if available, otherwise use ipKeyGenerator for IPv6 support
  }
});

// Public routes
router.post('/register', userController.register);
router.post('/login', loginLimiter, userController.login);
router.get('/sso-login', userController.ssoLogin);

// 忘记密码相关路由（公开访问）
router.get('/security-question', userController.getSecurityQuestion);
router.post('/verify-security-answer', userController.verifySecurityAnswer);

// Protected routes - all routes below check for frozen status
router.get('/profile', authenticateJWT, checkUserFrozen, userController.getProfile);
router.put('/profile', authenticateJWT, checkUserFrozen, userController.updateProfile);
router.post('/change-password', authenticateJWT, checkUserFrozen, userController.changePassword);
router.get('/stats', authenticateJWT, checkUserFrozen, userController.getUserStats);
router.get('/trend', authenticateJWT, checkUserFrozen, userController.getLearningTrend);

// 密保问题相关路由（需要认证）
router.get('/security-question-status', authenticateJWT, checkUserFrozen, userController.getSecurityQuestionStatus);
router.post('/set-security-question', authenticateJWT, checkUserFrozen, userController.setSecurityQuestion);

// Learning duration routes with rate limiting
router.post('/courses/:courseId/start', authenticateJWT, checkUserFrozen, learningLimiter, userController.startLearning);
router.put('/courses/:courseId/update', authenticateJWT, checkUserFrozen, learningLimiter, userController.updateLearning);
router.put('/courses/:courseId/end', authenticateJWT, checkUserFrozen, learningLimiter, userController.endLearning);

// Admin routes - admin users can access even if frozen to manage other users
router.get('/', authenticateJWT, authorizeRole(['ENTERPRISE_ADMIN', 'ADMIN']), userController.getAllUsers);

// Export users route - only enterprise admin can export
// IMPORTANT: This must be defined BEFORE /:id routes to avoid being matched as an ID
router.get('/export', authenticateJWT, authorizeRole(['ENTERPRISE_ADMIN']), userController.exportUsers);

// OA sync route
router.post('/sync-oa', authenticateJWT, authorizeRole(['ENTERPRISE_ADMIN', 'ADMIN']), userController.syncOAUsers);

// Batch create users route
router.post('/batch-create', authenticateJWT, authorizeRole(['ENTERPRISE_ADMIN', 'ADMIN']), userController.batchCreateUsers);

// AI生成头像路由 - 必须在 /:id 路由之前定义
router.post('/generate-avatar', authenticateJWT, checkUserFrozen, userController.generateAvatar);

// 保存AI生成的头像路由 - 必须在 /:id 路由之前定义
router.post('/save-generated-avatar', authenticateJWT, checkUserFrozen, userController.saveGeneratedAvatar);

// 重置头像路由 - 必须在 /:id 路由之前定义
router.post('/reset-avatar', authenticateJWT, checkUserFrozen, userController.resetAvatar);

// Routes with ID parameter - these should be defined last
router.get('/:id', authenticateJWT, authorizeRole(['ENTERPRISE_ADMIN', 'ADMIN']), userController.getUserById);
router.put('/:id', authenticateJWT, authorizeRole(['ENTERPRISE_ADMIN', 'ADMIN']), userController.updateUser);
router.delete('/:id', authenticateJWT, authorizeRole(['ENTERPRISE_ADMIN', 'ADMIN']), userController.deleteUser);

// Get user sensitive info (password, security question/answer) - only for ENTERPRISE_ADMIN
router.post('/:id/sensitive-info', authenticateJWT, authorizeRole(['ENTERPRISE_ADMIN']), userController.getUserSensitiveInfo);

// Admin reset user password - for ENTERPRISE_ADMIN and ADMIN
router.post('/:id/reset-password', authenticateJWT, authorizeRole(['ENTERPRISE_ADMIN', 'ADMIN']), userController.adminResetPassword);

export default router;