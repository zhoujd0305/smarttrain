import { Request, Response } from 'express';
import SiteAnalysisReportService from '../services/SiteAnalysisReportService';
import { generatePdfFromMarkdown } from '../services/PdfService';

class SiteAnalysisReportController {
  /**
   * 获取可用的时间范围
   */
  async getAvailableDateRange(req: Request, res: Response) {
    try {
      // 获取最早的用户注册时间作为数据起始时间
      const { User } = await import('../models');
      const earliestUser = await User.findOne({
        order: [['createdAt', 'ASC']],
        attributes: ['createdAt'],
      });

      const startDate = earliestUser?.createdAt || new Date('2024-01-01');
      const endDate = new Date();

      res.json({
        success: true,
        data: {
          startDate: startDate.toISOString(),
          endDate: endDate.toISOString(),
        },
      });
    } catch (error: any) {
      console.error('[SiteAnalysisReportController] Failed to get date range:', error);
      res.status(500).json({
        success: false,
        message: '获取时间范围失败',
        error: error.message,
      });
    }
  }

  /**
   * 创建报告
   */
  async createReport(req: Request, res: Response) {
    try {
      const { reportType, startDate, endDate } = req.body;
      const adminId = (req as any).user?.id;
      const adminInfo = {
        username: (req as any).user?.name,
        userRole: (req as any).user?.role,
      };

      if (!adminId) {
        return res.status(401).json({
          success: false,
          message: '未授权',
        });
      }

      if (!reportType || !startDate || !endDate) {
        return res.status(400).json({
          success: false,
          message: '缺少必要参数：reportType, startDate, endDate',
        });
      }

      if (!['weekly', 'monthly', 'quarterly'].includes(reportType)) {
        return res.status(400).json({
          success: false,
          message: '无效的reportType，必须是 weekly, monthly 或 quarterly',
        });
      }

      const report = await SiteAnalysisReportService.createReport(
        adminId,
        reportType,
        new Date(startDate),
        new Date(endDate),
        adminInfo
      );

      res.status(201).json({
        success: true,
        data: {
          id: report.id,
          title: report.title,
          reportType: report.reportType,
          status: report.status,
          startDate: report.startDate,
          endDate: report.endDate,
          createdAt: report.createdAt,
        },
        message: '报告生成任务已创建',
      });
    } catch (error: any) {
      console.error('[SiteAnalysisReportController] Failed to create report:', error);
      res.status(500).json({
        success: false,
        message: '创建报告失败',
        error: error.message,
      });
    }
  }

  /**
   * 获取报告列表
   */
  async getReports(req: Request, res: Response) {
    try {
      const adminId = (req as any).user?.id;
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const status = req.query.status as string;

      if (!adminId) {
        return res.status(401).json({
          success: false,
          message: '未授权',
        });
      }

      const { reports, total } = await SiteAnalysisReportService.getReports(adminId, {
        page,
        limit,
        status,
      });

      res.json({
        success: true,
        data: {
          reports: reports.map((r) => ({
            id: r.id,
            title: r.title,
            reportType: r.reportType,
            status: r.status,
            startDate: r.startDate,
            endDate: r.endDate,
            aiResponseTime: r.aiResponseTime,
            createdAt: r.createdAt,
            generatedAt: r.generatedAt,
          })),
          pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
          },
        },
      });
    } catch (error: any) {
      console.error('[SiteAnalysisReportController] Failed to get reports:', error);
      res.status(500).json({
        success: false,
        message: '获取报告列表失败',
        error: error.message,
      });
    }
  }

  /**
   * 获取报告详情
   */
  async getReportById(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const adminId = (req as any).user?.id;

      if (!adminId) {
        return res.status(401).json({
          success: false,
          message: '未授权',
        });
      }

      const report = await SiteAnalysisReportService.getReportById(id, adminId);

      if (!report) {
        return res.status(404).json({
          success: false,
          message: '报告不存在',
        });
      }

      res.json({
        success: true,
        data: {
          id: report.id,
          title: report.title,
          reportType: report.reportType,
          status: report.status,
          startDate: report.startDate,
          endDate: report.endDate,
          reportContent: report.reportContent,
          analysisData: report.analysisData,
          aiModel: report.aiModel,
          aiResponseTime: report.aiResponseTime,
          errorMessage: report.errorMessage,
          createdAt: report.createdAt,
          generatedAt: report.generatedAt,
        },
      });
    } catch (error: any) {
      console.error('[SiteAnalysisReportController] Failed to get report:', error);
      res.status(500).json({
        success: false,
        message: '获取报告详情失败',
        error: error.message,
      });
    }
  }

  /**
   * 检查报告生成状态
   */
  async checkReportStatus(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const adminId = (req as any).user?.id;

      if (!adminId) {
        return res.status(401).json({
          success: false,
          message: '未授权',
        });
      }

      const status = await SiteAnalysisReportService.checkReportStatus(id, adminId);

      res.json({
        success: true,
        data: status,
      });
    } catch (error: any) {
      console.error('[SiteAnalysisReportController] Failed to check status:', error);
      res.status(500).json({
        success: false,
        message: '检查报告状态失败',
        error: error.message,
      });
    }
  }

  /**
   * 下载报告（Markdown）
   */
  async downloadReport(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const adminId = (req as any).user?.id;

      if (!adminId) {
        return res.status(401).json({
          success: false,
          message: '未授权',
        });
      }

      const report = await SiteAnalysisReportService.getReportById(id, adminId);

      if (!report) {
        return res.status(404).json({
          success: false,
          message: '报告不存在',
        });
      }

      if (report.status !== 'completed') {
        return res.status(400).json({
          success: false,
          message: '报告尚未生成完成',
        });
      }

      const filename = `全站数据分析报告_${report.reportType}_${new Date(report.startDate).toISOString().split('T')[0]}.md`;

      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
      res.send(report.reportContent);
    } catch (error: any) {
      console.error('[SiteAnalysisReportController] Failed to download report:', error);
      res.status(500).json({
        success: false,
        message: '下载报告失败',
        error: error.message,
      });
    }
  }

  /**
   * 下载报告（PDF）
   */
  async downloadPdfReport(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const adminId = (req as any).user?.id;

      if (!adminId) {
        return res.status(401).json({
          success: false,
          message: '未授权',
        });
      }

      const report = await SiteAnalysisReportService.getReportById(id, adminId);

      if (!report) {
        return res.status(404).json({
          success: false,
          message: '报告不存在',
        });
      }

      if (report.status !== 'completed') {
        return res.status(400).json({
          success: false,
          message: '报告尚未生成完成',
        });
      }

      const pdfBuffer = await generatePdfFromMarkdown(report.reportContent, report.title);
      const filename = `全站数据分析报告_${report.reportType}_${new Date(report.startDate).toISOString().split('T')[0]}.pdf`;

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
      res.send(pdfBuffer);
    } catch (error: any) {
      console.error('[SiteAnalysisReportController] Failed to download PDF:', error);
      res.status(500).json({
        success: false,
        message: '下载PDF失败',
        error: error.message,
      });
    }
  }

  /**
   * 删除报告
   */
  async deleteReport(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const adminId = (req as any).user?.id;

      if (!adminId) {
        return res.status(401).json({
          success: false,
          message: '未授权',
        });
      }

      const success = await SiteAnalysisReportService.deleteReport(id, adminId);

      if (!success) {
        return res.status(404).json({
          success: false,
          message: '报告不存在或删除失败',
        });
      }

      res.json({
        success: true,
        message: '报告已删除',
      });
    } catch (error: any) {
      console.error('[SiteAnalysisReportController] Failed to delete report:', error);
      res.status(500).json({
        success: false,
        message: '删除报告失败',
        error: error.message,
      });
    }
  }
}

export default new SiteAnalysisReportController();
