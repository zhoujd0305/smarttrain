import { Request, Response } from 'express';
import { Op, WhereOptions } from 'sequelize';
import SystemLog, { OperationType, OperationStatus, EventCategory } from '../models/SystemLog';
import { AuthRequest } from '../middleware/auth';
import { logDataModification, createSystemLog } from '../utils/systemLog';

export class SystemLogController {
  async createLog(req: AuthRequest, res: Response) {
    try {
      const {
        eventCategory,
        operationType,
        operationDesc,
        targetId,
        targetType,
        targetName,
        metadata,
        status
      } = req.body;

      // Validate required fields
      if (!operationType || !operationDesc) {
        return res.status(400).json({
          success: false,
          message: 'operationType and operationDesc are required'
        });
      }

      const user = req.user;

      const log = await createSystemLog(
        {
          userId: user?.id || null,
          username: user?.name || user?.loginId || null,
          userRole: user?.role || null,
          eventCategory: eventCategory || 'OTHER',
          operationType: operationType as OperationType,
          operationDesc,
          targetId: targetId || null,
          targetType: targetType || null,
          targetName: targetName || null,
          metadata: metadata || null,
          status: status || 'SUCCESS'
        },
        req
      );

      return res.status(201).json({
        success: true,
        message: 'Log created successfully',
        data: { id: log.id }
      });
    } catch (error) {
      console.error('Error creating system log:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to create log',
        error: (error as Error).message
      });
    }
  }

  async getLogs(req: AuthRequest, res: Response) {
    try {
      const {
        page = 1,
        pageSize = 20,
        startDate,
        endDate,
        userId,
        username,
        eventCategory,
        operationType,
        status,
        targetType,
        search,
      } = req.query;

      const where: WhereOptions = {};

      if (startDate && endDate) {
        where.createdAt = {
          [Op.between]: [
            new Date(startDate as string),
            new Date(endDate as string),
          ],
        };
      } else if (startDate) {
        where.createdAt = {
          [Op.gte]: new Date(startDate as string),
        };
      } else if (endDate) {
        where.createdAt = {
          [Op.lte]: new Date(endDate as string),
        };
      }

      if (userId) {
        where.userId = userId;
      }

      if (username) {
        where.username = {
          [Op.iLike]: `%${username}%`,
        };
      }

      if (eventCategory) {
        where.eventCategory = eventCategory as EventCategory;
      }

      if (operationType) {
        where.operationType = operationType as OperationType;
      }

      if (status) {
        where.status = status as OperationStatus;
      }

      if (targetType) {
        where.targetType = targetType as string;
      }

      if (search) {
        (where as any)[Op.or] = [
          { operationDesc: { [Op.iLike]: `%${search}%` } },
          { username: { [Op.iLike]: `%${search}%` } },
          { errorMessage: { [Op.iLike]: `%${search}%` } },
          { targetName: { [Op.iLike]: `%${search}%` } },
        ];
      }

      const offset = (Number(page) - 1) * Number(pageSize);
      const limit = Number(pageSize);

      const { count, rows: logsRaw } = await SystemLog.findAndCountAll({
        where,
        order: [['createdAt', 'DESC']],
        offset,
        limit,
      });

      // Convert to plain objects and ensure camelCase field names
      const logs = logsRaw.map(log => {
        const plain = log.get({ plain: true });
        return {
          ...plain,
          createdAt: plain.createdAt || plain.created_at,
        };
      });

      return res.json({
        success: true,
        data: {
          logs,
          pagination: {
            page: Number(page),
            pageSize: Number(pageSize),
            total: count,
            totalPages: Math.ceil(count / Number(pageSize)),
          },
        },
      });
    } catch (error) {
      console.error('Error fetching system logs:', error);
      return res.status(500).json({
        success: false,
        message: '获取系统日志失败',
        error: (error as Error).message,
      });
    }
  }

  async getLogById(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;

      const logRaw = await SystemLog.findByPk(id);

      if (!logRaw) {
        return res.status(404).json({
          success: false,
          message: '日志记录不存在',
        });
      }

      // Convert to plain object and ensure camelCase field names
      const plain = logRaw.get({ plain: true });
      const log = {
        ...plain,
        createdAt: plain.createdAt || plain.created_at,
      };

      return res.json({
        success: true,
        data: log,
      });
    } catch (error) {
      console.error('Error fetching system log:', error);
      return res.status(500).json({
        success: false,
        message: '获取日志详情失败',
        error: (error as Error).message,
      });
    }
  }

  async getEventCategories(req: AuthRequest, res: Response) {
    try {
      const categories = [
        { value: 'AUTH', label: '认证事件' },
        { value: 'PAGE', label: '页面访问' },
        { value: 'CLICK', label: '点击事件' },
        { value: 'DATA', label: '数据操作' },
        { value: 'SYSTEM', label: '系统事件' },
        { value: 'OTHER', label: '其他事件' },
      ];

      return res.json({
        success: true,
        data: categories,
      });
    } catch (error) {
      console.error('Error fetching event categories:', error);
      return res.status(500).json({
        success: false,
        message: '获取事件类别失败',
        error: (error as Error).message,
      });
    }
  }

  async getOperationTypes(req: AuthRequest, res: Response) {
    try {
      const operationTypes = [
        // Auth
        { value: 'USER_LOGIN', label: '用户登录', category: 'AUTH' },
        { value: 'USER_LOGOUT', label: '用户登出', category: 'AUTH' },
        { value: 'USER_REGISTER', label: '用户注册', category: 'AUTH' },
        { value: 'PASSWORD_CHANGE', label: '修改密码', category: 'AUTH' },
        { value: 'PASSWORD_RESET', label: '重置密码', category: 'AUTH' },
        { value: 'TOKEN_REFRESH', label: '刷新令牌', category: 'AUTH' },
        // Page
        { value: 'PAGE_VIEW', label: '页面访问', category: 'PAGE' },
        { value: 'PAGE_LEAVE', label: '离开页面', category: 'PAGE' },
        { value: 'TAB_SWITCH', label: '切换标签', category: 'PAGE' },
        // Click
        { value: 'BUTTON_CLICK', label: '按钮点击', category: 'CLICK' },
        { value: 'MENU_CLICK', label: '菜单点击', category: 'CLICK' },
        { value: 'LINK_CLICK', label: '链接点击', category: 'CLICK' },
        { value: 'DROPDOWN_SELECT', label: '下拉选择', category: 'CLICK' },
        { value: 'MODAL_OPEN', label: '打开弹窗', category: 'CLICK' },
        { value: 'MODAL_CLOSE', label: '关闭弹窗', category: 'CLICK' },
        // User data
        { value: 'USER_CREATE', label: '创建用户', category: 'DATA' },
        { value: 'USER_UPDATE', label: '更新用户', category: 'DATA' },
        { value: 'USER_DELETE', label: '删除用户', category: 'DATA' },
        { value: 'USER_ROLE_CHANGE', label: '变更用户角色', category: 'DATA' },
        { value: 'USER_STATUS_CHANGE', label: '变更用户状态', category: 'DATA' },
        // Course data
        { value: 'COURSE_CREATE', label: '创建课程', category: 'DATA' },
        { value: 'COURSE_UPDATE', label: '更新课程', category: 'DATA' },
        { value: 'COURSE_DELETE', label: '删除课程', category: 'DATA' },
        { value: 'COURSE_PUBLISH', label: '发布课程', category: 'DATA' },
        { value: 'COURSE_UNPUBLISH', label: '取消发布课程', category: 'DATA' },
        { value: 'COURSE_ENROLL', label: '报名课程', category: 'DATA' },
        { value: 'COURSE_COMPLETE', label: '完成课程', category: 'DATA' },
        // Exam data
        { value: 'EXAM_CREATE', label: '创建考试', category: 'DATA' },
        { value: 'EXAM_UPDATE', label: '更新考试', category: 'DATA' },
        { value: 'EXAM_DELETE', label: '删除考试', category: 'DATA' },
        { value: 'EXAM_PUBLISH', label: '发布考试', category: 'DATA' },
        { value: 'EXAM_START', label: '开始考试', category: 'DATA' },
        { value: 'EXAM_SUBMIT', label: '提交考试', category: 'DATA' },
        { value: 'EXAM_GRADE', label: '评分考试', category: 'DATA' },
        // Question data
        { value: 'QUESTION_CREATE', label: '创建题目', category: 'DATA' },
        { value: 'QUESTION_UPDATE', label: '更新题目', category: 'DATA' },
        { value: 'QUESTION_DELETE', label: '删除题目', category: 'DATA' },
        { value: 'QUESTION_IMPORT', label: '导入题目', category: 'DATA' },
        { value: 'QUESTION_EXPORT', label: '导出题目', category: 'DATA' },
        // Question bank data
        { value: 'QUESTION_BANK_CREATE', label: '创建题库', category: 'DATA' },
        { value: 'QUESTION_BANK_UPDATE', label: '更新题库', category: 'DATA' },
        { value: 'QUESTION_BANK_DELETE', label: '删除题库', category: 'DATA' },
        // Tag data
        { value: 'TAG_CREATE', label: '创建标签', category: 'DATA' },
        { value: 'TAG_UPDATE', label: '更新标签', category: 'DATA' },
        { value: 'TAG_DELETE', label: '删除标签', category: 'DATA' },
        { value: 'TAG_MERGE', label: '合并标签', category: 'DATA' },
        // Point data
        { value: 'POINT_ADJUST', label: '调整积分', category: 'DATA' },
        { value: 'POINT_GOOD_CREATE', label: '创建积分商品', category: 'DATA' },
        { value: 'POINT_GOOD_UPDATE', label: '更新积分商品', category: 'DATA' },
        { value: 'POINT_GOOD_DELETE', label: '删除积分商品', category: 'DATA' },
        { value: 'POINT_ORDER_CREATE', label: '创建积分订单', category: 'DATA' },
        { value: 'POINT_ORDER_PROCESS', label: '处理积分订单', category: 'DATA' },
        { value: 'POINT_ORDER_CANCEL', label: '取消积分订单', category: 'DATA' },
        // File data
        { value: 'FILE_UPLOAD', label: '上传文件', category: 'DATA' },
        { value: 'FILE_DOWNLOAD', label: '下载文件', category: 'DATA' },
        { value: 'FILE_DELETE', label: '删除文件', category: 'DATA' },
        { value: 'FILE_PREVIEW', label: '预览文件', category: 'DATA' },
        // Communication data
        { value: 'POST_CREATE', label: '创建帖子', category: 'DATA' },
        { value: 'POST_UPDATE', label: '更新帖子', category: 'DATA' },
        { value: 'POST_DELETE', label: '删除帖子', category: 'DATA' },
        { value: 'COMMENT_CREATE', label: '创建评论', category: 'DATA' },
        { value: 'REACTION_ADD', label: '添加反应', category: 'DATA' },
        { value: 'REACTION_REMOVE', label: '移除反应', category: 'DATA' },
        // System
        { value: 'PERMISSION_CHANGE', label: '权限变更', category: 'SYSTEM' },
        { value: 'SYSTEM_CONFIG', label: '系统配置', category: 'SYSTEM' },
        { value: 'BACKUP_CREATE', label: '创建备份', category: 'SYSTEM' },
        { value: 'LOG_EXPORT', label: '导出日志', category: 'SYSTEM' },
        { value: 'SETTINGS_UPDATE', label: '更新设置', category: 'SYSTEM' },
      ];

      return res.json({
        success: true,
        data: operationTypes,
      });
    } catch (error) {
      console.error('Error fetching operation types:', error);
      return res.status(500).json({
        success: false,
        message: '获取操作类型失败',
        error: (error as Error).message,
      });
    }
  }

  async getStatistics(req: AuthRequest, res: Response) {
    try {
      const { startDate, endDate, userId } = req.query;

      const where: WhereOptions = {};

      if (startDate && endDate) {
        where.createdAt = {
          [Op.between]: [
            new Date(startDate as string),
            new Date(endDate as string),
          ],
        };
      }

      if (userId) {
        where.userId = userId;
      }

      const totalCount = await SystemLog.count({ where });
      const successCount = await SystemLog.count({
        where: { ...where, status: 'SUCCESS' },
      });
      const failureCount = await SystemLog.count({
        where: { ...where, status: 'FAILURE' },
      });

      // Event category statistics
      const categoryStats = await SystemLog.findAll({
        where,
        attributes: ['eventCategory', [SystemLog.sequelize!.fn('COUNT', '*'), 'count']],
        group: ['eventCategory'],
        raw: true,
      });

      // Operation type statistics (top 10)
      const operationTypeStats = await SystemLog.findAll({
        where,
        attributes: ['operationType', [SystemLog.sequelize!.fn('COUNT', '*'), 'count']],
        group: ['operationType'],
        order: [[SystemLog.sequelize!.fn('COUNT', '*'), 'DESC']],
        limit: 10,
        raw: true,
      });

      // Daily statistics
      const dailyStats = await SystemLog.findAll({
        where,
        attributes: [
          [SystemLog.sequelize!.fn('DATE', SystemLog.sequelize!.col('created_at')), 'date'],
          [SystemLog.sequelize!.fn('COUNT', '*'), 'count'],
        ],
        group: [SystemLog.sequelize!.fn('DATE', SystemLog.sequelize!.col('created_at'))],
        order: [[SystemLog.sequelize!.fn('DATE', SystemLog.sequelize!.col('created_at')), 'ASC']],
        raw: true,
      });

      // User activity statistics (top 10 active users)
      const userStats = await SystemLog.findAll({
        where,
        attributes: [
          'userId',
          'username',
          [SystemLog.sequelize!.fn('COUNT', '*'), 'count'],
        ],
        group: ['userId', 'username'],
        order: [[SystemLog.sequelize!.fn('COUNT', '*'), 'DESC']],
        limit: 10,
        raw: true,
      });

      return res.json({
        success: true,
        data: {
          totalCount,
          successCount,
          failureCount,
          categoryStats,
          operationTypeStats,
          dailyStats,
          userStats,
        },
      });
    } catch (error) {
      console.error('Error fetching log statistics:', error);
      return res.status(500).json({
        success: false,
        message: '获取日志统计失败',
        error: (error as Error).message,
      });
    }
  }

  async deleteOldLogs(req: AuthRequest, res: Response) {
    try {
      const { days = 90 } = req.body;

      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - days);

      const deletedCount = await SystemLog.destroy({
        where: {
          createdAt: {
            [Op.lt]: cutoffDate,
          },
        },
      });

      await logDataModification(
        req,
        'SYSTEM_CONFIG',
        'SYSTEM_LOG',
        'cleanup',
        `清理${days}天前的旧日志`,
        {
          newValue: {
            days,
            deletedCount,
            cutoffDate: cutoffDate.toISOString()
          },
        }
      );

      return res.json({
        success: true,
        message: `成功删除 ${deletedCount} 条旧日志记录`,
        data: { deletedCount },
      });
    } catch (error) {
      console.error('Error deleting old logs:', error);
      return res.status(500).json({
        success: false,
        message: '删除旧日志失败',
        error: (error as Error).message,
      });
    }
  }

  async exportLogs(req: AuthRequest, res: Response) {
    try {
      const { startDate, endDate, eventCategory, operationType, format = 'json' } = req.query;

      const where: WhereOptions = {};

      if (startDate && endDate) {
        where.createdAt = {
          [Op.between]: [
            new Date(startDate as string),
            new Date(endDate as string),
          ],
        };
      }

      if (eventCategory) {
        where.eventCategory = eventCategory as EventCategory;
      }

      if (operationType) {
        where.operationType = operationType as OperationType;
      }

      const logs = await SystemLog.findAll({
        where,
        order: [['createdAt', 'DESC']],
      });

      if (format === 'csv') {
        // Generate CSV format
        const headers = [
          'ID',
          'User ID',
          'Username',
          'User Role',
          'Event Category',
          'Operation Type',
          'Operation Description',
          'Target ID',
          'Target Type',
          'Target Name',
          'Status',
          'IP Address',
          'Created At',
        ];

        // Helper function to escape CSV cell content
        const escapeCsvCell = (cell: any): string => {
          if (cell === null || cell === undefined) return '';
          let str = String(cell);
          // Escape double quotes by doubling them
          str = str.replace(/"/g, '""');
          // Escape newlines and carriage returns
          str = str.replace(/\n/g, ' ').replace(/\r/g, ' ');
          // Wrap in double quotes
          return `"${str}"`;
        };

        const rows = logs.map(log => [
          log.id,
          log.userId || '',
          log.username || '',
          log.userRole || '',
          log.eventCategory,
          log.operationType,
          log.operationDesc,
          log.targetId || '',
          log.targetType || '',
          log.targetName || '',
          log.status,
          log.ipAddress || '',
          log.createdAt.toISOString(),
        ]);

        const csv = [headers.map(escapeCsvCell).join(','), ...rows.map(row => row.map(escapeCsvCell).join(','))].join('\r\n');

        // Add UTF-8 BOM for Excel compatibility
        const csvWithBOM = '\uFEFF' + csv;

        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename=system_logs_${new Date().toISOString().split('T')[0]}.csv`);
        return res.send(Buffer.from(csvWithBOM, 'utf-8'));
      }

      // Default JSON format
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename=system_logs_${new Date().toISOString().split('T')[0]}.json`);
      return res.json({
        success: true,
        data: logs,
        exportedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Error exporting logs:', error);
      return res.status(500).json({
        success: false,
        message: '导出日志失败',
        error: (error as Error).message,
      });
    }
  }

  async deleteLog(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;

      const log = await SystemLog.findByPk(id);

      if (!log) {
        return res.status(404).json({
          success: false,
          message: '日志记录不存在',
        });
      }

      const oldValue = log.toJSON();

      await log.destroy();

      await logDataModification(
        req,
        'SYSTEM_CONFIG',
        'SYSTEM_LOG',
        id,
        `删除单条日志记录`,
        {
          oldValue,
        }
      );

      return res.json({
        success: true,
        message: '日志记录已删除',
      });
    } catch (error) {
      console.error('Error deleting log:', error);
      return res.status(500).json({
        success: false,
        message: '删除日志失败',
        error: (error as Error).message,
      });
    }
  }

  async deleteLogsBulk(req: AuthRequest, res: Response) {
    try {
      const { ids } = req.body;

      if (!ids || !Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({
          success: false,
          message: '请提供要删除的日志ID列表',
        });
      }

      // 查找所有要删除的日志
      const logs = await SystemLog.findAll({
        where: {
          id: {
            [Op.in]: ids,
          },
        },
      });

      if (logs.length === 0) {
        return res.status(404).json({
          success: false,
          message: '未找到指定的日志记录',
        });
      }

      const deletedCount = logs.length;
      const deletedIds = logs.map(log => log.id);

      // 批量删除
      await SystemLog.destroy({
        where: {
          id: {
            [Op.in]: deletedIds,
          },
        },
      });

      await logDataModification(
        req,
        'SYSTEM_CONFIG',
        'SYSTEM_LOG',
        'bulk-delete',
        `批量删除 ${deletedCount} 条日志记录`,
        {
          newValue: {
            deletedCount,
            deletedIds,
          },
        }
      );

      return res.json({
        success: true,
        message: `成功删除 ${deletedCount} 条日志记录`,
        data: { deletedCount, deletedIds },
      });
    } catch (error) {
      console.error('Error deleting logs bulk:', error);
      return res.status(500).json({
        success: false,
        message: '批量删除日志失败',
        error: (error as Error).message,
      });
    }
  }
}

export const systemLogController = new SystemLogController();
