import express from 'express';
import { ExamController } from '../controllers/ExamController';
import { authenticateJWT, authorizeRole } from '../middleware/auth';
import { coreRateLimit } from '../middleware/rateLimiter';

const router = express.Router();
const examController = new ExamController();

// Protected routes that need authentication to determine admin status
router.get('/', authenticateJWT, examController.getAllExams);
router.get('/:id', authenticateJWT, examController.getExamById);
router.get('/course/:courseId', authenticateJWT, examController.getExamsByCourse);

// Protected routes
router.post('/', authenticateJWT, examController.createExam);
router.put('/:id', authenticateJWT, examController.updateExam);
router.delete('/:id', authenticateJWT, examController.deleteExam);
router.delete('/course/:courseId', authenticateJWT, examController.deleteExamByCourse);
router.post('/:id/start', authenticateJWT, examController.startExam);
router.post('/:id/submit', authenticateJWT, coreRateLimit, examController.submitExam);
router.post('/:id/consume-attempt', authenticateJWT, examController.consumeExamAttempt);
router.get('/:id/result', authenticateJWT, examController.getExamResult);
router.post('/generate', authenticateJWT, examController.generateExam);

// Admin-only routes
router.get('/:id/statistics', authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), examController.getExamStatistics);
router.get('/:id/participants', authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), examController.getExamParticipants);
router.get('/:id/dashboard', authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), examController.getExamDashboard);
router.post('/:examId/reset/:userId', authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), examController.resetExamAttempts);
router.put('/:id/extend-deadline', authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), examController.extendExamDeadline);

export default router;