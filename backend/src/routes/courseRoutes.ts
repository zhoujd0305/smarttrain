import express from 'express';
import CourseController from '../controllers/CourseController';
import { authenticateJWT, authorizeRole } from '../middleware/auth';
import { highFreqRateLimit } from '../middleware/rateLimiter';

const router = express.Router();

// Public routes with authentication
router.get('/', authenticateJWT, CourseController.getAllCourses);
router.get('/:id', authenticateJWT, CourseController.getCourseById);

// Protected routes
router.post('/', authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), CourseController.createCourse);
router.put('/:id', authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), CourseController.updateCourse);
router.delete('/:id', authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), CourseController.deleteCourse);

// Learning progress routes
router.get('/:id/learn', authenticateJWT, CourseController.getCourseLearnDetails);
router.post('/:id/progress', authenticateJWT, highFreqRateLimit, CourseController.updateProgress);
router.get('/my/records', authenticateJWT, CourseController.getUserLearningRecords);

// Milestone-based progress reporting
router.post('/:id/milestone-progress', authenticateJWT, highFreqRateLimit, CourseController.reportProgress);

// User's course progress
router.get('/:id/my-progress', authenticateJWT, CourseController.getUserCourseProgress);

// Learning session routes
router.post('/:id/start-learning', authenticateJWT, CourseController.startLearning);
router.post('/:id/finish-learning', authenticateJWT, CourseController.finishLearning);
router.get('/:id/learning-sessions', authenticateJWT, CourseController.getLearningSessions);

// Admin-only statistics routes
router.get('/:id/statistics', authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), CourseController.getCourseStatistics);
router.get('/:id/participants', authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), CourseController.getCourseParticipants);

export default router;