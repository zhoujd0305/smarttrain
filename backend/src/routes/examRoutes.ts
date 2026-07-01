import express from 'express';
import { ExamController } from '../controllers/ExamController';
import { authenticateJWT, authorizeRole, checkUserFrozen } from '../middleware/auth';
import { coreRateLimit } from '../middleware/rateLimiter';
import upload from '../middleware/upload';
import DocumentTask from '../models/DocumentTask';

const router = express.Router();
const examController = new ExamController();

// Learning report routes - MUST be defined BEFORE /:id routes to avoid being treated as an ID parameter
router.get('/learning-reports', authenticateJWT, checkUserFrozen, examController.getUserLearningReports);
router.get('/learning-reports/:resultId', authenticateJWT, checkUserFrozen, examController.getLearningReport);

// Protected routes that need authentication to determine admin status
router.get('/', authenticateJWT, checkUserFrozen, examController.getAllExams);
router.get('/:id', authenticateJWT, checkUserFrozen, examController.getExamById);
router.get('/:id/check-exempt', authenticateJWT, checkUserFrozen, examController.checkExempt);
router.get('/:id/exempts', authenticateJWT, checkUserFrozen, examController.getExemptUsers);
router.post('/:id/exempt', authenticateJWT, checkUserFrozen, examController.setExempt);
router.delete('/:id/exempt', authenticateJWT, checkUserFrozen, examController.removeExempt);
router.get('/course/:courseId', authenticateJWT, checkUserFrozen, examController.getExamsByCourse);

// Protected routes
router.post('/', authenticateJWT, checkUserFrozen, examController.createExam);
router.put('/:id', authenticateJWT, checkUserFrozen, examController.updateExam);
router.delete('/:id', authenticateJWT, checkUserFrozen, examController.deleteExam);
router.delete('/course/:courseId', authenticateJWT, checkUserFrozen, examController.deleteExamByCourse);
router.post('/:id/start', authenticateJWT, checkUserFrozen, examController.startExam);
router.post('/:id/submit', authenticateJWT, checkUserFrozen, coreRateLimit, examController.submitExam);
router.post('/:id/consume-attempt', authenticateJWT, checkUserFrozen, examController.consumeExamAttempt);
router.get('/:id/result', authenticateJWT, checkUserFrozen, examController.getExamResult);
router.post('/generate', authenticateJWT, checkUserFrozen, examController.generateExam);
router.post('/generate-by-documents', authenticateJWT, checkUserFrozen, (req, res) => examController.generateQuestionsByDocuments(req, res));

// PDF upload for manual exam papers
router.post('/upload-pdf', authenticateJWT, checkUserFrozen, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), upload.single('pdf'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No PDF file uploaded' });
    }
    const filePath = req.file.path.replace(/\\/g, '/');
    const relativePath = filePath.replace(/.*?uploads/, '/uploads');
    res.status(200).json({
      message: 'PDF uploaded successfully',
      url: relativePath,
      originalName: req.file.originalname,
      size: req.file.size
    });
  } catch (error: any) {
    console.error('Error uploading PDF:', error);
    res.status(500).json({ message: 'Failed to upload PDF', error: error.message });
  }
});

// Task status endpoint for document-based question generation
router.get('/tasks/:taskId', authenticateJWT, checkUserFrozen, async (req, res) => {
  try {
    const { taskId } = req.params;
    console.log(`=== GET /api/exams/tasks/${taskId} ===`);
    
    // Get task from database
    const task = await DocumentTask.findByPk(taskId);
    
    if (!task) {
      return res.status(404).json({
        message: 'Task not found',
        taskId
      });
    }
    
    // Return task status from database
    res.status(200).json({
      taskId: task.id,
      status: task.status,
      progress: task.progressData || [],
      overallProgress: task.progress,
      result: task.result,
      error: task.error,
      totalDocuments: task.totalDocuments,
      completedDocuments: task.completedDocuments,
      createdAt: task.createdAt,
      updatedAt: task.updatedAt
    });
  } catch (error: any) {
    console.error('Error fetching task status:', error);
    res.status(500).json({ message: 'Error fetching task status', error: error.message });
  }
});

// Admin-only routes
router.get('/:id/statistics', authenticateJWT, checkUserFrozen, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), examController.getExamStatistics);
router.get('/:id/participants', authenticateJWT, checkUserFrozen, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), examController.getExamParticipants);
router.get('/:id/dashboard', authenticateJWT, checkUserFrozen, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), examController.getExamDashboard);
router.post('/:examId/reset/:userId', authenticateJWT, checkUserFrozen, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), examController.resetExamAttempts);
router.put('/:id/extend-deadline', authenticateJWT, checkUserFrozen, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), examController.extendExamDeadline);

// Score review routes (admin only)
router.get('/:id/pending-reviews', authenticateJWT, checkUserFrozen, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), examController.getPendingReviews);
router.post('/:id/review-scores', authenticateJWT, checkUserFrozen, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), examController.reviewScores);
router.post('/:id/review-all', authenticateJWT, checkUserFrozen, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), examController.reviewAllScores);
router.get('/:id/reviewed-scores', authenticateJWT, checkUserFrozen, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), examController.getReviewedScores);

export default router;
