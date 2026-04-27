import express from 'express';
import { ExamAnalysisReportController } from '../controllers/ExamAnalysisReportController';
import { authenticateJWT, authorizeRole } from '../middleware/auth';

const router = express.Router();
const examAnalysisReportController = new ExamAnalysisReportController();

// 所有路由都需要管理员权限
router.use(authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']));

// 获取可用于分析的考试列表
router.get('/available-exams', examAnalysisReportController.getAvailableExams);

// 创建考情分析报告
router.post('/', examAnalysisReportController.createReport);

// 获取考情分析报告列表
router.get('/', examAnalysisReportController.getReports);

// 获取单个考情分析报告详情
router.get('/:id', examAnalysisReportController.getReportById);

// 检查报告生成状态
router.get('/:id/status', examAnalysisReportController.checkReportStatus);

// 下载考情分析报告 (Markdown格式)
router.get('/:id/download', examAnalysisReportController.downloadReport);

// 下载考情分析报告 (PDF格式)
router.get('/:id/download-pdf', examAnalysisReportController.downloadReportPdf);

// 删除考情分析报告
router.delete('/:id', examAnalysisReportController.deleteReport);

export default router;
