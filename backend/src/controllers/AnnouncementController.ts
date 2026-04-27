import { Request, Response } from 'express';
import Announcement from '../models/Announcement';
import NotificationService from '../services/NotificationService';
import { AuthRequest } from '../middleware/auth';
import { Op } from 'sequelize';
import { logDataModification } from '../utils/systemLog';

// 创建公告请求体
interface CreateAnnouncementRequest {
  title: string;
  content: string;
  targetDepartments?: string[];
  isAllUsers?: boolean;
}

class AnnouncementController {
  /**
   * 创建并发送系统公告
   * @param req 请求
   * @param res 响应
   */
  async createAnnouncement(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { title, content, targetDepartments = [], isAllUsers = false } = req.body as CreateAnnouncementRequest;
      const userId = req.user?.id;
      const userName = req.user?.username || req.user?.name || '系统管理员';

      // 验证请求数据
      if (!title || !title.trim()) {
        res.status(400).json({ message: '公告标题不能为空' });
        return;
      }

      if (!content || !content.trim()) {
        res.status(400).json({ message: '公告内容不能为空' });
        return;
      }

      if (!isAllUsers && (!targetDepartments || targetDepartments.length === 0)) {
        res.status(400).json({ message: '请选择目标部门或设置为发送给所有用户' });
        return;
      }

      // 确定实际的目标部门
      const actualTargetDepartments = isAllUsers ? [] : targetDepartments;

      // 发送系统公告通知
      const recipientCount = await NotificationService.sendSystemAnnouncement(
        title,
        content,
        actualTargetDepartments,
        userName
      );

      // 创建公告记录
      const announcement = await Announcement.create({
        title,
        content,
        senderId: userId || null,
        senderName: userName,
        targetDepartments: actualTargetDepartments,
        isAllUsers,
        recipientCount,
      });

      // 记录系统日志
      await logDataModification(
        req,
        'CREATE',
        'ANNOUNCEMENT',
        announcement.id,
        announcement.title,
        {
          newValue: {
            title: announcement.title,
            content: announcement.content,
            senderName: announcement.senderName,
            targetDepartments: announcement.targetDepartments,
            isAllUsers: announcement.isAllUsers,
            recipientCount: announcement.recipientCount,
          },
        }
      );

      res.status(201).json({
        message: '公告发布成功',
        announcement: {
          id: announcement.id,
          title: announcement.title,
          content: announcement.content,
          senderName: announcement.senderName,
          targetDepartments: announcement.targetDepartments,
          isAllUsers: announcement.isAllUsers,
          recipientCount: announcement.recipientCount,
          createdAt: announcement.createdAt,
        },
      });
    } catch (error: any) {
      console.error('Error creating announcement:', error);
      res.status(500).json({ message: '公告发布失败', error: error.message });
    }
  }

  /**
   * 获取公告列表
   * @param req 请求
   * @param res 响应
   */
  async getAnnouncements(req: Request, res: Response): Promise<void> {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const offset = (page - 1) * limit;

      const { count, rows: announcements } = await Announcement.findAndCountAll({
        order: [['created_at', 'DESC']],
        limit,
        offset,
      });

      res.status(200).json({
        announcements: announcements.map((a) => ({
          id: a.id,
          title: a.title,
          content: a.content,
          senderName: a.senderName,
          targetDepartments: a.targetDepartments,
          isAllUsers: a.isAllUsers,
          recipientCount: a.recipientCount,
          createdAt: a.createdAt,
        })),
        pagination: {
          page,
          limit,
          total: count,
          totalPages: Math.ceil(count / limit),
        },
      });
    } catch (error: any) {
      console.error('Error getting announcements:', error);
      res.status(500).json({ message: '获取公告列表失败', error: error.message });
    }
  }

  /**
   * 获取单个公告详情
   * @param req 请求
   * @param res 响应
   */
  async getAnnouncementById(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const announcement = await Announcement.findByPk(id);

      if (!announcement) {
        res.status(404).json({ message: '公告不存在' });
        return;
      }

      res.status(200).json({
        announcement: {
          id: announcement.id,
          title: announcement.title,
          content: announcement.content,
          senderName: announcement.senderName,
          targetDepartments: announcement.targetDepartments,
          isAllUsers: announcement.isAllUsers,
          recipientCount: announcement.recipientCount,
          createdAt: announcement.createdAt,
        },
      });
    } catch (error: any) {
      console.error('Error getting announcement:', error);
      res.status(500).json({ message: '获取公告详情失败', error: error.message });
    }
  }

  /**
   * 删除公告
   * @param req 请求
   * @param res 响应
   */
  async deleteAnnouncement(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const announcement = await Announcement.findByPk(id);

      if (!announcement) {
        res.status(404).json({ message: '公告不存在' });
        return;
      }

      const oldValue = announcement.toJSON();

      await announcement.destroy();

      // 记录系统日志
      await logDataModification(
        req,
        'DELETE',
        'ANNOUNCEMENT',
        id,
        oldValue.title,
        {
          oldValue,
        }
      );

      res.status(200).json({ message: '公告删除成功' });
    } catch (error: any) {
      console.error('Error deleting announcement:', error);
      res.status(500).json({ message: '删除公告失败', error: error.message });
    }
  }

  /**
   * 搜索公告
   * @param req 请求
   * @param res 响应
   */
  async searchAnnouncements(req: Request, res: Response): Promise<void> {
    try {
      const { keyword } = req.query;
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const offset = (page - 1) * limit;

      if (!keyword || typeof keyword !== 'string') {
        res.status(400).json({ message: '搜索关键词不能为空' });
        return;
      }

      const { count, rows: announcements } = await Announcement.findAndCountAll({
        where: {
          [Op.or]: [
            { title: { [Op.iLike]: `%${keyword}%` } },
            { content: { [Op.iLike]: `%${keyword}%` } },
          ],
        },
        order: [['created_at', 'DESC']],
        limit,
        offset,
      });

      res.status(200).json({
        announcements: announcements.map((a) => ({
          id: a.id,
          title: a.title,
          content: a.content,
          senderName: a.senderName,
          targetDepartments: a.targetDepartments,
          isAllUsers: a.isAllUsers,
          recipientCount: a.recipientCount,
          createdAt: a.createdAt,
        })),
        pagination: {
          page,
          limit,
          total: count,
          totalPages: Math.ceil(count / limit),
        },
      });
    } catch (error: any) {
      console.error('Error searching announcements:', error);
      res.status(500).json({ message: '搜索公告失败', error: error.message });
    }
  }
}

export default new AnnouncementController();
