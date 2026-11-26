import { Request, Response } from 'express';
import examAnalysisReportService from '../services/ExamAnalysisReportService';
import Exam from '../models/Exam';
import { Op } from 'sequelize';
import { logUserOperation } from '../utils/systemLog';
import { generatePdfFromMarkdown } from '../services/PdfService';

interface AuthRequest extends Request {
  user?: any;
}

export class ExamAnalysisReportController {
  /**
   * 创建考情分析报告
   */
  async createReport(req: AuthRequest, res: Response) {
    try {
      const adminId = req.user?.id;
      if (!adminId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const { examIds, reportType } = req.body;

      // 验证参数
      if (!examIds || !Array.isArray(examIds) || examIds.length === 0) {
        return res.status(400).json({ message: '请选择至少一门考试' });
      }

      if (!reportType || !['single', 'multiple'].includes(reportType)) {
        return res.status(400).json({ message: '报告类型无效' });
      }

      // 单门考试分析只能选择一门考试
      if (reportType === 'single' && examIds.length !== 1) {
        return res.status(400).json({ message: '单门考试分析只能选择一门考试' });
      }

      // 多门考试分析至少需要两门考试
      if (reportType === 'multiple' && examIds.length < 2) {
        return res.status(400).json({ message: '横向对比分析至少需要选择两门考试' });
      }

      // 获取管理员信息用于日志
      const adminInfo = {
        username: req.user?.name || req.user?.loginId || '未知用户',
        userRole: req.user?.role || 'unknown',
      };

      // 创建报告（异步生成）
      const report = await examAnalysisReportService.createReport(adminId, examIds, reportType, adminInfo);

      res.status(201).json({
        message: '考情分析报告创建成功，正在生成中',
        report: {
          id: report.id,
          title: report.title,
          reportType: report.reportType,
          status: report.status,
          createdAt: report.createdAt,
        },
      });
    } catch (error: any) {
      console.error('Error in createReport:', error);
      res.status(500).json({ message: '创建报告失败', error: error.message });
    }
  }

  /**
   * 获取考情分析报告列表
   */
  async getReports(req: AuthRequest, res: Response) {
    try {
      const adminId = req.user?.id;
      if (!adminId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const status = req.query.status as string | undefined;

      const { reports, total } = await examAnalysisReportService.getReports(adminId, {
        page,
        limit,
        status,
      });

      res.status(200).json({
        message: '获取报告列表成功',
        reports: reports.map((report) => ({
          id: report.id,
          title: report.title,
          reportType: report.reportType,
          status: report.status,
          aiModel: report.aiModel,
          aiResponseTime: report.aiResponseTime,
          createdAt: report.createdAt,
          generatedAt: report.generatedAt,
          exams: (report as any).exams?.map((exam: any) => ({
            id: exam.id,
            title: exam.title,
          })),
        })),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      });
    } catch (error: any) {
      console.error('Error in getReports:', error);
      res.status(500).json({ message: '获取报告列表失败', error: error.message });
    }
  }

  /**
   * 获取单个考情分析报告详情
   */
  async getReportById(req: AuthRequest, res: Response) {
    try {
      const adminId = req.user?.id;
      if (!adminId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const { id } = req.params;

      const report = await examAnalysisReportService.getReportById(id, adminId);

      if (!report) {
        return res.status(404).json({ message: '报告不存在' });
      }

      res.status(200).json({
        message: '获取报告详情成功',
        report: {
          id: report.id,
          title: report.title,
          reportType: report.reportType,
          reportContent: report.reportContent,
          analysisData: report.analysisData,
          status: report.status,
          aiModel: report.aiModel,
          aiResponseTime: report.aiResponseTime,
          errorMessage: report.errorMessage,
          createdAt: report.createdAt,
          generatedAt: report.generatedAt,
          exams: (report as any).exams?.map((exam: any) => ({
            id: exam.id,
            title: exam.title,
            totalQuestions: exam.totalQuestions,
            passingScore: exam.passingScore,
          })),
        },
      });
    } catch (error: any) {
      console.error('Error in getReportById:', error);
      res.status(500).json({ message: '获取报告详情失败', error: error.message });
    }
  }

  /**
   * 删除考情分析报告
   */
  async deleteReport(req: AuthRequest, res: Response) {
    try {
      const adminId = req.user?.id;
      if (!adminId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const { id } = req.params;

      const success = await examAnalysisReportService.deleteReport(id, adminId);

      if (!success) {
        return res.status(404).json({ message: '报告不存在或删除失败' });
      }

      res.status(200).json({
        message: '报告删除成功',
      });
    } catch (error: any) {
      console.error('Error in deleteReport:', error);
      res.status(500).json({ message: '删除报告失败', error: error.message });
    }
  }

  /**
   * 检查报告生成状态
   */
  async checkReportStatus(req: AuthRequest, res: Response) {
    try {
      const adminId = req.user?.id;
      if (!adminId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const { id } = req.params;

      const status = await examAnalysisReportService.checkReportStatus(id, adminId);

      if (!status.exists) {
        return res.status(404).json({ message: '报告不存在' });
      }

      res.status(200).json({
        message: '获取报告状态成功',
        status,
      });
    } catch (error: any) {
      console.error('Error in checkReportStatus:', error);
      res.status(500).json({ message: '获取报告状态失败', error: error.message });
    }
  }

  /**
   * 下载考情分析报告（仅支持Markdown格式，PDF由前端生成）
   */
  async downloadReport(req: AuthRequest, res: Response) {
    try {
      const adminId = req.user?.id;
      if (!adminId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const { id } = req.params;

      const report = await examAnalysisReportService.getReportById(id, adminId);

      if (!report) {
        return res.status(404).json({ message: '报告不存在' });
      }

      if (report.status !== 'completed') {
        return res.status(400).json({ message: '报告尚未生成完成，无法下载' });
      }

      const reportTitle = report.title;
      const reportTypeLabel = report.reportType === 'single' ? '单门考试纵向分析' : '多门考试横向分析';
      const generatedTime = report.generatedAt ? new Date(report.generatedAt).toLocaleString('zh-CN') : '-';
      const aiModel = report.aiModel || 'DeepSeek-V4.1-Flash';

      // Markdown格式下载
      // 记录下载日志
      await logUserOperation(
        req,
        'REPORT_DOWNLOAD',
        `下载考情分析报告(Markdown): ${reportTitle}`,
        {
          targetId: id,
          targetType: 'EXAM_ANALYSIS_REPORT',
          targetName: reportTitle,
          metadata: {
            format: 'Markdown',
            reportType: report.reportType,
          },
        }
      );

      // 设置响应头，触发文件下载
      const filename = `${reportTitle.replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '_')}.md`;
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      // 使用 encodeURIComponent 对中文文件名进行编码，避免 ERR_INVALID_CHAR 错误
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${encodeURIComponent(filename)}"; filename*=utf-8''${encodeURIComponent(filename)}`
      );

      // 添加报告元信息到文件头部
      const header = `<!--
考情分析报告
标题: ${reportTitle}
类型: ${reportTypeLabel}
生成时间: ${generatedTime}
AI模型: ${aiModel}
-->

`;

      res.send(header + report.reportContent);
    } catch (error: any) {
      console.error('Error in downloadReport:', error);
      res.status(500).json({ message: '下载报告失败', error: error.message });
    }
  }

  /**
   * 获取可用于分析的考试列表
   */
  async getAvailableExams(req: AuthRequest, res: Response) {
    try {
      const adminId = req.user?.id;
      if (!adminId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      // 获取所有已发布的考试（有题目的）
      const exams = await Exam.findAll({
        where: {
          isDeleted: false,
          totalQuestions: { [Op.gt]: 0 },
          status: { [Op.ne]: 'draft' },
        },
        attributes: ['id', 'title', 'totalQuestions', 'passingScore', 'durationMinutes', 'deadline', 'createdAt'],
        order: [['createdAt', 'DESC']],
      });

      res.status(200).json({
        message: '获取考试列表成功',
        exams: exams.map((exam) => ({
          id: exam.id,
          title: exam.title,
          totalQuestions: exam.totalQuestions,
          passingScore: exam.passingScore,
          durationMinutes: exam.durationMinutes,
          deadline: exam.deadline,
          createdAt: exam.createdAt,
        })),
      });
    } catch (error: any) {
      console.error('Error in getAvailableExams:', error);
      res.status(500).json({ message: '获取考试列表失败', error: error.message });
    }
  }

  /**
   * 下载考情分析报告 PDF 格式
   */
  async downloadReportPdf(req: AuthRequest, res: Response) {
    try {
      console.log('[PDF下载] 1. 收到 PDF 下载请求');

      const adminId = req.user?.id;
      if (!adminId) {
        console.log('[PDF下载] 1.1 未授权，返回 401');
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const { id } = req.params;
      console.log(`[PDF下载] 1.2 请求参数: reportId=${id}, adminId=${adminId}`);

      console.log('[PDF下载] 1.3 开始查询报告...');
      const report = await examAnalysisReportService.getReportById(id, adminId);

      if (!report) {
        console.log(`[PDF下载] 1.4 报告不存在: ${id}`);
        return res.status(404).json({ message: '报告不存在' });
      }
      console.log(`[PDF下载] 1.5 报告查询成功: ${report.title}, status=${report.status}`);

      if (report.status !== 'completed') {
        console.log(`[PDF下载] 1.6 报告未完成: status=${report.status}`);
        return res.status(400).json({ message: '报告尚未生成完成，无法下载' });
      }

      // 检查报告内容是否为空
      if (!report.reportContent || report.reportContent.trim() === '') {
        console.error(`[PDF下载] 1.7 报告内容为空: ${id}`);
        return res.status(400).json({ message: '报告内容为空，无法生成PDF' });
      }
      console.log(`[PDF下载] 1.8 报告内容长度: ${report.reportContent.length} 字符`);

      console.log('[PDF下载] 2. 准备调用 generatePdfFromMarkdown');
      const pdfBuffer = await generatePdfFromMarkdown(report.reportContent, report.title);

      console.log(`[PDF下载] 3. PDF Buffer 生成成功，大小为: ${pdfBuffer.length} bytes`);

      // 2. 处理中文文件名编码 (避免 500 错误)
      const fileName = `${report.title}.pdf`;
      const encodedFileName = encodeURIComponent(fileName);
      console.log(`[PDF下载] 3.1 文件名: ${fileName}`);

      // 3. 设置响应头，告诉浏览器这是一个 PDF 文件并触发下载
      console.log('[PDF下载] 3.2 设置响应头...');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${encodedFileName}"; filename*=utf-8''${encodedFileName}`
      );
      res.setHeader('Content-Length', pdfBuffer.length);

      // 4. 记录下载日志
      console.log('[PDF下载] 3.3 记录下载日志...');
      await logUserOperation(
        req,
        'REPORT_DOWNLOAD',
        `下载考情分析报告(PDF): ${report.title}`,
        {
          targetId: id,
          targetType: 'EXAM_ANALYSIS_REPORT',
          targetName: report.title,
          metadata: {
            format: 'PDF',
            reportType: report.reportType,
          },
        }
      );

      // 5. 发送文件流
      console.log('[PDF下载] 4. 准备调用 res.end 发送数据给前端');
      res.end(pdfBuffer);
      console.log('[PDF下载] 5. 请求处理完成！');
    } catch (error: any) {
      console.error('[PDF下载] 错误: PDF 生成失败:', error);
      res.status(500).json({ message: 'PDF 生成失败，请稍后重试', error: error.message });
    }
  }
}

export default new ExamAnalysisReportController();
