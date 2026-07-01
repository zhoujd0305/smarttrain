import express from 'express';
import CourseController from '../controllers/CourseController';
import { authenticateJWT, authorizeRole, checkUserFrozen } from '../middleware/auth';
import { highFreqRateLimit } from '../middleware/rateLimiter';
import upload from '../middleware/upload';

const router = express.Router();

// Public routes with authentication - check frozen status
router.get('/', authenticateJWT, checkUserFrozen, CourseController.getAllCourses);
router.get('/:id', authenticateJWT, checkUserFrozen, CourseController.getCourseById);

// Protected routes - allow all authenticated users (frontend handles task-specific permissions)
router.post('/', authenticateJWT, checkUserFrozen, CourseController.createCourse);
router.put('/:id', authenticateJWT, checkUserFrozen, CourseController.updateCourse);
router.delete('/:id', authenticateJWT, checkUserFrozen, CourseController.deleteCourse);
router.get('/bulk/delete', authenticateJWT, checkUserFrozen, CourseController.deleteCoursesBulk);

// Learning progress routes
router.get('/:id/learn', authenticateJWT, checkUserFrozen, CourseController.getCourseLearnDetails);
router.post('/:id/progress', authenticateJWT, checkUserFrozen, highFreqRateLimit, CourseController.updateProgress);
router.get('/my/records', authenticateJWT, checkUserFrozen, CourseController.getUserLearningRecords);

// Milestone-based progress reporting
router.post('/:id/milestone-progress', authenticateJWT, checkUserFrozen, highFreqRateLimit, CourseController.reportProgress);

// User's course progress
router.get('/:id/my-progress', authenticateJWT, checkUserFrozen, CourseController.getUserCourseProgress);

// Learning session routes (countdown mode)
router.post('/:id/start-learning', authenticateJWT, checkUserFrozen, CourseController.startLearning);
router.post('/:id/pause', authenticateJWT, checkUserFrozen, CourseController.pauseSession);
router.post('/:id/resume', authenticateJWT, checkUserFrozen, CourseController.resumeSession);
router.post('/:id/expire', authenticateJWT, checkUserFrozen, CourseController.expireSession);
router.get('/:id/active-session', authenticateJWT, checkUserFrozen, CourseController.getActiveSession);
router.post('/:id/finish-learning', authenticateJWT, checkUserFrozen, CourseController.finishLearning);

// Course statistics routes - allow course owners and admins
router.get('/:id/statistics', authenticateJWT, checkUserFrozen, CourseController.getCourseStatistics);

// Course participants routes - allow course owners and admins
router.get('/:id/participants', authenticateJWT, checkUserFrozen, CourseController.getCourseParticipants);

// Add a route for getting course stats
router.get('/stats', authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), CourseController.getCourseStats);

// Course thumbnail upload route
router.post('/upload-thumbnail', authenticateJWT, upload.single('image'), CourseController.uploadCourseThumbnail);

// AI generate course thumbnail route
router.post('/generate-thumbnail', authenticateJWT, CourseController.generateCourseThumbnail);

// Save AI generated thumbnail route
router.post('/save-generated-thumbnail', authenticateJWT, CourseController.saveGeneratedThumbnail);

// Course sorting and pinning management routes (Admin only)
router.get('/admin/sort-management', authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), CourseController.getCoursesForSortManagement);
router.put('/:courseId/sort-order', authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), CourseController.updateCourseSortOrder);
router.put('/admin/sort-order/bulk', authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), CourseController.updateCoursesSortOrderBulk);
router.put('/:courseId/pin', authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), CourseController.toggleCoursePin);

// Export routes
router.get('/:id/export-participants', authenticateJWT, checkUserFrozen, CourseController.exportCourseParticipants);
router.get('/export/training-records', authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), CourseController.exportTrainingRecords);

// KS 数据检查与修复（管理员专用）
router.post('/check-ks-sync', authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), CourseController.checkKSSync);
router.post('/fix-ks-sync', authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), CourseController.fixKSSync);

export default router;