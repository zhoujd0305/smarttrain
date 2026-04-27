import { Router } from 'express';
import SiteAnalysisReportController from '../controllers/SiteAnalysisReportController';
import { authenticateJWT, authorizeRole } from '../middleware/auth';

const router = Router();

// 所有路由都需要管理员权限
router.use(authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']));

// 获取可用的时间范围
router.get('/available-range', SiteAnalysisReportController.getAvailableDateRange);

// 创建报告
router.post('/', SiteAnalysisReportController.createReport);

// 获取报告列表
router.get('/', SiteAnalysisReportController.getReports);

// 获取报告详情
router.get('/:id', SiteAnalysisReportController.getReportById);

// 检查报告生成状态
router.get('/:id/status', SiteAnalysisReportController.checkReportStatus);

// 下载报告（Markdown）
router.get('/:id/download', SiteAnalysisReportController.downloadReport);

// 下载报告（PDF）
router.get('/:id/download-pdf', SiteAnalysisReportController.downloadPdfReport);

// 删除报告
router.delete('/:id', SiteAnalysisReportController.deleteReport);

export default router;
