import { Request, Response } from 'express';
import CommunicationPost from '../models/CommunicationPost';
import User from './../models/User';
import Course from './../models/Course';
import Exam from './../models/Exam';
import PostReaction from './../models/PostReaction';
import sequelize from './../models';
import { Op, col } from 'sequelize';
import pointService from '../services/PointService';
import { logDataModification } from '../utils/systemLog';

// 扩展Express Request类型，添加user属性
declare module 'express' {
  interface Request {
    user?: {
      id: string;
      role: string;
      department?: string;
    };
  }
}

class CommunicationController {
  // 获取可评论资源列表 (用于前端下拉框)
  static async getTargets(req: Request, res: Response) {
    try {
      const { type } = req.query;
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({ message: '未授权' });
      }

      if (type === 'COURSE') {
        // 获取用户已报名或有权访问的课程
        const courses = await Course.findAll({
          where: {
            status: 'published'
          },
          attributes: ['id', 'title as name']
        });
        return res.status(200).json(courses);
      } else {
        return res.status(400).json({ message: '无效的资源类型' });
      }
    } catch (error) {
      console.error('获取可评论资源列表失败:', error);
      return res.status(500).json({ message: '获取资源列表失败' });
    }
  }

  // 提交内容
  static async submitPost(req: Request, res: Response) {
    try {
      const { type, targetId, category, content, isAnonymous } = req.body;
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({ message: '未授权' });
      }

      if (!type || !content) {
        return res.status(400).json({ message: '缺少必要参数' });
      }

      // 验证类型
      if (!['COURSE', 'SUGGESTION'].includes(type)) {
        return res.status(400).json({ message: '无效的内容类型' });
      }

      // 如果是课程评论，必须提供targetId
      if (type === 'COURSE' && !targetId) {
        return res.status(400).json({ message: '缺少目标ID' });
      }

      // 如果是建议，必须提供分类
      if (type === 'SUGGESTION' && !category) {
        return res.status(400).json({ message: '缺少建议分类' });
      }

      // 创建交流帖子
      const post = await CommunicationPost.create({
        user_id: userId,
        type,
        target_id: targetId || null,
        category: category || null,
        content,
        is_anonymous: isAnonymous || false,
        status: 'PENDING'
      });

      await logDataModification(
        req,
        'COMMENT_CREATE',
        'COMMUNICATION_POST',
        post.id.toString(),
        content.substring(0, 50),
        {
          newValue: post.toJSON(),
        }
      );

      return res.status(201).json({ message: '提交成功，管理员审核通过后即可见', id: post.id });
    } catch (error) {
      console.error('提交内容失败:', error);
      return res.status(500).json({ message: '提交内容失败' });
    }
  }

  // 获取评论列表 (前台展示)
  static async getPosts(req: Request, res: Response) {
    try {
      const { type, targetId, page = 1, sortBy = 'created_at' } = req.query;
      const userId = req.user?.id;
      const pageSize = 10;

      // 后端强制过滤 WHERE status = 'APPROVED'
      const where: any = {
        status: 'APPROVED'
      };

      if (type) {
        where.type = type;
      }

      if (targetId) {
        where.target_id = targetId;
      }

      // 构建排序条件
      let order: any[] = [['created_at', 'DESC']];
      if (sortBy === 'like_count') {
        order = [['like_count', 'DESC'], ['created_at', 'DESC']];
      } else if (sortBy === 'flower_count') {
        order = [['flower_count', 'DESC'], ['created_at', 'DESC']];
      }

      // 获取评论列表，关联用户表
      const posts = await CommunicationPost.findAll({
        where,
        order,
        limit: pageSize,
        offset: (parseInt(page as string) - 1) * pageSize,
        include: [
          {
            model: User,
            attributes: ['name', 'department'],
            as: 'user'
          }
        ]
      });

      // 获取当前用户的反应状态（如果已登录）
      let userReactions: Record<string, { like: boolean; flower: boolean }> = {};
      if (userId && posts.length > 0) {
        const postIds = posts.map(post => post.id);
        const reactions = await PostReaction.findAll({
          where: {
            user_id: userId,
            post_id: {
              [Op.in]: postIds
            }
          },
          attributes: ['post_id', 'reaction_type']
        });

        // 初始化所有帖子为未反应状态
        postIds.forEach(id => {
          userReactions[id] = { like: false, flower: false };
        });

        // 更新用户的反应状态
        reactions.forEach(reaction => {
          if (userReactions[reaction.post_id]) {
            if (reaction.reaction_type === 'LIKE') {
              userReactions[reaction.post_id].like = true;
            } else if (reaction.reaction_type === 'FLOWER') {
              userReactions[reaction.post_id].flower = true;
            }
          }
        });
      }

      // 格式化返回数据，对于课程类型的评论，获取课程标题
      const formattedPosts = await Promise.all(posts.map(async post => {
        let targetName = null;
        if (post.type === 'COURSE' && post.target_id) {
          const course = await Course.findByPk(post.target_id);
          targetName = course?.title;
        }
        return {
          id: post.id,
          user_id: post.user_id,
          username: post.is_anonymous ? '匿名用户' : post.user?.name || '未知用户',
          department: post.is_anonymous ? '' : post.user?.department || '',
          type: post.type,
          target_id: post.target_id,
          target_name: targetName,
          category: post.category,
          content: post.content,
          is_anonymous: post.is_anonymous,
          status: post.status,
          like_count: post.like_count,
          flower_count: post.flower_count,
          user_liked: userReactions[post.id]?.like || false,
          user_flowered: userReactions[post.id]?.flower || false,
          created_at: post.created_at
        };
      }));

      return res.status(200).json(formattedPosts);
    } catch (error) {
      console.error('获取评论列表失败:', error);
      return res.status(500).json({ message: '获取评论列表失败' });
    }
  }

  // 获取我的记录
  static async getMyPosts(req: Request, res: Response) {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({ message: '未授权' });
      }

      // 获取用户的所有记录，包含所有状态，关联用户表
      const posts = await CommunicationPost.findAll({
        where: {
          user_id: userId
        },
        order: [['created_at', 'DESC']],
        include: [
          {
            model: User,
            attributes: ['name', 'department'],
            as: 'user'
          }
        ]
      });

      // 格式化返回数据，对于课程类型的评论，获取课程标题
      const formattedPosts = await Promise.all(posts.map(async post => {
        let targetName = null;
        if (post.type === 'COURSE' && post.target_id) {
          const course = await Course.findByPk(post.target_id);
          targetName = course?.title;
        }
        return {
          id: post.id,
          user_id: post.user_id,
          username: post.user?.name || '未知用户',
          department: post.user?.department || '',
          type: post.type,
          target_id: post.target_id,
          target_name: targetName,
          category: post.category,
          content: post.content,
          is_anonymous: post.is_anonymous,
          status: post.status,
          is_pinned: post.is_pinned,
          created_at: post.created_at
        };
      }));

      return res.status(200).json(formattedPosts);
    } catch (error) {
      console.error('获取我的记录失败:', error);
      return res.status(500).json({ message: '获取我的记录失败' });
    }
  }

  // 获取所有通过审核的内容（用于交流中心首页）
  static async getAllApprovedPosts(req: Request, res: Response) {
    try {
      const { page = 1, pageSize = 20, sortBy = 'default' } = req.query;
      const userId = req.user?.id;

      // 构建排序条件
      let order: any[] = [
        ['is_pinned', 'DESC'],
        ['created_at', 'DESC']
      ];
      
      if (sortBy === 'like_count') {
        order = [
          ['is_pinned', 'DESC'],
          ['like_count', 'DESC'],
          ['created_at', 'DESC']
        ];
      } else if (sortBy === 'flower_count') {
        order = [
          ['is_pinned', 'DESC'],
          ['flower_count', 'DESC'],
          ['created_at', 'DESC']
        ];
      }

      // 获取所有通过审核的内容，按置顶状态和创建时间倒序排列，关联用户表
      const posts = await CommunicationPost.findAll({
        where: {
          status: 'APPROVED'
        },
        order,
        limit: parseInt(pageSize as string),
        offset: (parseInt(page as string) - 1) * parseInt(pageSize as string),
        include: [
          {
            model: User,
            attributes: ['name', 'department'],
            as: 'user'
          }
        ]
      });

      // 获取当前用户的反应状态（如果已登录）
      let userReactions: Record<string, { like: boolean; flower: boolean }> = {};
      if (userId && posts.length > 0) {
        const postIds = posts.map(post => post.id);
        const reactions = await PostReaction.findAll({
          where: {
            user_id: userId,
            post_id: {
              [Op.in]: postIds
            }
          },
          attributes: ['post_id', 'reaction_type']
        });

        // 初始化所有帖子为未反应状态
        postIds.forEach(id => {
          userReactions[id] = { like: false, flower: false };
        });

        // 更新用户的反应状态
        reactions.forEach(reaction => {
          if (userReactions[reaction.post_id]) {
            if (reaction.reaction_type === 'LIKE') {
              userReactions[reaction.post_id].like = true;
            } else if (reaction.reaction_type === 'FLOWER') {
              userReactions[reaction.post_id].flower = true;
            }
          }
        });
      }

      // 格式化返回数据，对于课程类型的评论，获取课程标题
      const formattedPosts = await Promise.all(posts.map(async post => {
        let targetName = null;
        if (post.type === 'COURSE' && post.target_id) {
          const course = await Course.findByPk(post.target_id);
          targetName = course?.title;
        }
        return {
          id: post.id,
          user_id: post.user_id,
          username: post.user?.name || '未知用户',
          department: post.user?.department || '',
          type: post.type,
          target_id: post.target_id,
          target_name: targetName,
          category: post.category,
          content: post.content,
          is_anonymous: post.is_anonymous,
          status: post.status,
          is_pinned: post.is_pinned,
          like_count: post.like_count,
          flower_count: post.flower_count,
          user_liked: userReactions[post.id]?.like || false,
          user_flowered: userReactions[post.id]?.flower || false,
          created_at: post.created_at
        };
      }));

      return res.status(200).json(formattedPosts);
    } catch (error) {
      console.error('获取所有通过审核的内容失败:', error);
      return res.status(500).json({ message: '获取内容失败' });
    }
  }

  // 管理员获取审核队列
  static async getPendingPosts(req: Request, res: Response) {
    try {
      // 检查用户是否为管理员
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        return res.status(403).json({ message: '没有权限' });
      }

      const { page = 1, pageSize = 10 } = req.query;
      const pageNum = parseInt(page as string);
      const pageSizeNum = parseInt(pageSize as string);

      // 获取待审核记录总数
      const totalCount = await CommunicationPost.count({
        where: {
          status: 'PENDING'
        }
      });

      // 获取所有待审核的记录，按提交时间倒序排序（最新的在前），关联用户表
      const posts = await CommunicationPost.findAll({
        where: {
          status: 'PENDING'
        },
        order: [['created_at', 'DESC']],
        limit: pageSizeNum,
        offset: (pageNum - 1) * pageSizeNum,
        include: [
          {
            model: User,
            attributes: ['name', 'department'],
            as: 'user'
          }
        ]
      });

      // 格式化返回数据，对于课程类型的评论，获取课程标题
      const formattedPosts = await Promise.all(posts.map(async post => {
        let targetName = null;
        if (post.type === 'COURSE' && post.target_id) {
          const course = await Course.findByPk(post.target_id);
          targetName = course?.title;
        }
        return {
          id: post.id,
          user_id: post.user_id,
          username: post.is_anonymous ? '匿名用户' : post.user?.name || '未知用户',
          department: post.is_anonymous ? '' : post.user?.department || '',
          type: post.type,
          target_id: post.target_id,
          target_name: targetName,
          category: post.category,
          content: post.content,
          is_anonymous: post.is_anonymous,
          status: post.status,
          created_at: post.created_at
        };
      }));

      return res.status(200).json({
        posts: formattedPosts,
        total: totalCount,
        page: pageNum,
        pageSize: pageSizeNum,
        totalPages: Math.ceil(totalCount / pageSizeNum)
      });
    } catch (error) {
      console.error('获取审核队列失败:', error);
      return res.status(500).json({ message: '获取审核队列失败' });
    }
  }

  // 执行审核
  static async auditPost(req: Request, res: Response) {
    try {
      const { id, action, reason } = req.body;
      const userId = req.user?.id;

      // 检查用户是否为管理员
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        return res.status(403).json({ message: '没有权限' });
      }

      if (!id || !action) {
        return res.status(400).json({ message: '缺少必要参数' });
      }

      // 验证审核操作
      if (!['APPROVE', 'REJECT'].includes(action)) {
        return res.status(400).json({ message: '无效的审核操作' });
      }

      // 如果是驳回，必须提供理由
      if (action === 'REJECT' && !reason) {
        return res.status(400).json({ message: '驳回必须提供理由' });
      }

      // 更新审核状态
      const post = await CommunicationPost.findByPk(id);

      if (!post) {
        return res.status(404).json({ message: '帖子不存在' });
      }

      // 更新帖子状态
      await post.update({
        status: action === 'APPROVE' ? 'APPROVED' : 'REJECTED',
        audit_remark: action === 'REJECT' ? reason : null,
        auditor_id: userId
      });

      // 评论审核通过时发放积分
      if (action === 'APPROVE') {
        try {
          await pointService.earnPointsForCommentApproved(
            post.user_id,
            post.id.toString(),
            post.content
          );
        } catch (pointError) {
          console.error('Failed to award points for comment approval:', pointError);
        }
      }

      // TODO: 调用通知系统，向用户推送消息

      return res.status(200).json({ message: '审核完成' });
    } catch (error) {
      console.error('执行审核失败:', error);
      return res.status(500).json({ message: '执行审核失败' });
    }
  }

  // 获取所有已通过审核的内容（用于管理员管理）
  static async getApprovedPostsForAdmin(req: Request, res: Response) {
    try {
      // 检查用户是否为管理员
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        return res.status(403).json({ message: '没有权限' });
      }

      const { page = 1 } = req.query;
      const pageSize = 20;

      // 获取所有通过审核的内容，按置顶状态和创建时间倒序排列，关联用户表
      const posts = await CommunicationPost.findAll({
        where: {
          status: 'APPROVED'
        },
        order: [
          ['is_pinned', 'DESC'],
          ['created_at', 'DESC']
        ],
        limit: pageSize,
        offset: (parseInt(page as string) - 1) * pageSize,
        include: [
          {
            model: User,
            attributes: ['name', 'department'],
            as: 'user'
          }
        ]
      });

      // 格式化返回数据，对于课程类型的评论，获取课程标题
      const formattedPosts = await Promise.all(posts.map(async post => {
        let targetName = null;
        if (post.type === 'COURSE' && post.target_id) {
          const course = await Course.findByPk(post.target_id);
          targetName = course?.title;
        }
        return {
          id: post.id,
          user_id: post.user_id,
          username: post.is_anonymous ? '匿名用户' : post.user?.name || '未知用户',
          department: post.is_anonymous ? '' : post.user?.department || '',
          type: post.type,
          target_id: post.target_id,
          target_name: targetName,
          category: post.category,
          content: post.content,
          is_anonymous: post.is_anonymous,
          status: post.status,
          is_pinned: post.is_pinned,
          created_at: post.created_at
        };
      }));

      return res.status(200).json(formattedPosts);
    } catch (error) {
      console.error('获取已通过审核的内容失败:', error);
      return res.status(500).json({ message: '获取内容失败' });
    }
  }

  // 删除内容
  static async deletePost(req: Request, res: Response) {
    try {
      const { id } = req.params;

      // 检查用户是否为管理员
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        return res.status(403).json({ message: '没有权限' });
      }

      if (!id) {
        return res.status(400).json({ message: '缺少必要参数' });
      }

      // 查找帖子
      const post = await CommunicationPost.findByPk(id);

      if (!post) {
        return res.status(404).json({ message: '帖子不存在' });
      }

      const oldValue = post.toJSON();

      // 删除帖子
      await post.destroy();

      await logDataModification(
        req,
        'POST_DELETE',
        'COMMUNICATION_POST',
        id,
        oldValue.content?.substring(0, 50) || 'Unknown',
        {
          oldValue,
        }
      );

      return res.status(200).json({ message: '删除成功' });
    } catch (error) {
      console.error('删除内容失败:', error);
      return res.status(500).json({ message: '删除内容失败' });
    }
  }

  // 切换置顶状态
  static async togglePinPost(req: Request, res: Response) {
    try {
      const { id } = req.params;

      // 检查用户是否为管理员
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        return res.status(403).json({ message: '没有权限' });
      }

      if (!id) {
        return res.status(400).json({ message: '缺少必要参数' });
      }

      // 查找帖子
      const post = await CommunicationPost.findByPk(id);

      if (!post) {
        return res.status(404).json({ message: '帖子不存在' });
      }

      const oldValue = post.toJSON();

      // 切换置顶状态
      await post.update({
        is_pinned: !post.is_pinned
      });

      await logDataModification(
        req,
        'POST_UPDATE',
        'COMMUNICATION_POST',
        id,
        post.content?.substring(0, 50) || 'Unknown',
        {
          oldValue,
          newValue: post.toJSON(),
        }
      );

      return res.status(200).json({
        message: post.is_pinned ? '置顶成功' : '取消置顶成功',
        is_pinned: post.is_pinned
      });
    } catch (error) {
      console.error('切换置顶状态失败:', error);
      return res.status(500).json({ message: '切换置顶状态失败' });
    }
  }
}

export default CommunicationController;