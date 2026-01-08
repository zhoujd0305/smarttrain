import express from 'express';
import { UserController } from '../controllers/UserController';
import { authenticateJWT, authorizeRole } from '../middleware/auth';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

const router = express.Router();
const userController = new UserController();

// Rate limiter for login endpoint (more strict than global)
const loginLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 10, // Limit each IP to 10 login requests per windowMs
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many login attempts. Please try again later.' }
});

// Rate limiter for learning duration endpoints (based on user ID)
const learningLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 3, // Limit each user to 3 requests per minute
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

// Protected routes
router.get('/profile', authenticateJWT, userController.getProfile);
router.put('/profile', authenticateJWT, userController.updateProfile);
router.post('/change-password', authenticateJWT, userController.changePassword);
router.get('/stats', authenticateJWT, userController.getUserStats);
router.get('/trend', authenticateJWT, userController.getLearningTrend);

// Learning duration routes with rate limiting
router.post('/courses/:courseId/start', authenticateJWT, learningLimiter, userController.startLearning);
router.put('/courses/:courseId/update', authenticateJWT, learningLimiter, userController.updateLearning);
router.put('/courses/:courseId/end', authenticateJWT, learningLimiter, userController.endLearning);

// Admin routes
router.get('/', authenticateJWT, authorizeRole(['ENTERPRISE_ADMIN', 'ADMIN']), userController.getAllUsers);
router.get('/:id', authenticateJWT, authorizeRole(['ENTERPRISE_ADMIN', 'ADMIN']), userController.getUserById);
router.put('/:id', authenticateJWT, authorizeRole(['ENTERPRISE_ADMIN', 'ADMIN']), userController.updateUser);
router.delete('/:id', authenticateJWT, authorizeRole(['ENTERPRISE_ADMIN', 'ADMIN']), userController.deleteUser);
// OA sync route
router.post('/sync-oa', authenticateJWT, authorizeRole(['ENTERPRISE_ADMIN', 'ADMIN']), userController.syncOAUsers);

export default router;