import { Request, Response } from 'express';
import { Op } from 'sequelize';
import CommunicationPost from '../models/CommunicationPost';
import PostReaction from '../models/PostReaction';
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

// 内存缓存，用于存储用户的反应状态
const reactionCache = new Map<string, { count: number; timestamp: number }>();
const CACHE_DURATION = 60000; // 1分钟缓存

// 防重复提交锁
const processingLocks = new Set<string>();
const LOCK_DURATION = 5000; // 5秒锁

class ReactionController {
  // 添加或取消反应（点赞/送花）
  static async toggleReaction(req: Request, res: Response) {
    const lockKey = `${req.user?.id}_${req.body.postId}_${req.body.reactionType}`;
    
    try {
      // 检查是否已锁定（防重复提交）
      if (processingLocks.has(lockKey)) {
        return res.status(429).json({ message: '操作过于频繁，请稍后再试' });
      }

      // 添加锁
      processingLocks.add(lockKey);
      setTimeout(() => processingLocks.delete(lockKey), LOCK_DURATION);

      const { postId, reactionType } = req.body;
      const userId = req.user?.id;

      if (!userId) {
        processingLocks.delete(lockKey);
        return res.status(401).json({ message: '未授权，请先登录' });
      }

      if (!postId || !reactionType) {
        processingLocks.delete(lockKey);
        return res.status(400).json({ message: '缺少必要参数' });
      }

      // 验证反应类型
      if (!['LIKE', 'FLOWER'].includes(reactionType)) {
        processingLocks.delete(lockKey);
        return res.status(400).json({ message: '无效的反应类型' });
      }

      // 查找帖子
      const post = await CommunicationPost.findByPk(postId);
      if (!post) {
        processingLocks.delete(lockKey);
        return res.status(404).json({ message: '帖子不存在' });
      }

      // 检查帖子是否已通过审核
      if (post.status !== 'APPROVED') {
        processingLocks.delete(lockKey);
        return res.status(400).json({ message: '只能对已通过审核的内容进行点赞/送花' });
      }

      // 检查用户是否已经对该帖子有相同的反应
      const existingReaction = await PostReaction.findOne({
        where: {
          user_id: userId,
          post_id: postId,
          reaction_type: reactionType
        }
      });

      let action: 'added' | 'removed';
      let newCount: number;

      if (existingReaction) {
        // 如果已存在反应，则取消（删除）
        await existingReaction.destroy();
        
        // 更新帖子的计数
        if (reactionType === 'LIKE') {
          newCount = Math.max(0, post.like_count - 1);
          await post.update({ like_count: newCount });
        } else {
          newCount = Math.max(0, post.flower_count - 1);
          await post.update({ flower_count: newCount });
        }
        action = 'removed';
      } else {
        // 如果不存在反应，则添加
        await PostReaction.create({
          user_id: userId,
          post_id: postId,
          reaction_type: reactionType
        });
        
        // 更新帖子的计数
        if (reactionType === 'LIKE') {
          newCount = post.like_count + 1;
          await post.update({ like_count: newCount });
        } else {
          newCount = post.flower_count + 1;
          await post.update({ flower_count: newCount });
        }
        action = 'added';
      }

      // 清除缓存
      const cacheKey = `user_reactions_${userId}`;
      reactionCache.delete(cacheKey);

      processingLocks.delete(lockKey);

      await logDataModification(
        req,
        action === 'added' ? 'REACTION_ADD' : 'REACTION_REMOVE',
        'POST_REACTION',
        postId,
        `${reactionType} reaction`,
        {
          newValue: {
            postId,
            reactionType,
            action,
            count: newCount
          },
        }
      );

      return res.status(200).json({
        message: action === 'added' ? '操作成功' : '已取消',
        action,
        reactionType,
        count: newCount
      });
    } catch (error) {
      processingLocks.delete(lockKey);
      console.error('处理反应失败:', error);
      return res.status(500).json({ message: '操作失败，请稍后重试' });
    }
  }

  // 获取用户对帖子的反应状态
  static async getUserReactions(req: Request, res: Response) {
    try {
      const { postIds } = req.query;
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({ message: '未授权' });
      }

      if (!postIds) {
        return res.status(400).json({ message: '缺少帖子ID列表' });
      }

      // 解析帖子ID列表
      const postIdList = (postIds as string).split(',');

      // 查询用户的反应
      const reactions = await PostReaction.findAll({
        where: {
          user_id: userId,
          post_id: {
            [Op.in]: postIdList
          }
        },
        attributes: ['post_id', 'reaction_type']
      });

      // 格式化为对象
      const reactionMap: Record<string, { like: boolean; flower: boolean }> = {};
      
      postIdList.forEach(postId => {
        reactionMap[postId] = { like: false, flower: false };
      });

      reactions.forEach(reaction => {
        if (reactionMap[reaction.post_id]) {
          if (reaction.reaction_type === 'LIKE') {
            reactionMap[reaction.post_id].like = true;
          } else if (reaction.reaction_type === 'FLOWER') {
            reactionMap[reaction.post_id].flower = true;
          }
        }
      });

      return res.status(200).json(reactionMap);
    } catch (error) {
      console.error('获取用户反应状态失败:', error);
      return res.status(500).json({ message: '获取反应状态失败' });
    }
  }

  // 获取帖子的反应统计
  static async getPostReactionStats(req: Request, res: Response) {
    try {
      const { postId } = req.params;

      if (!postId) {
        return res.status(400).json({ message: '缺少帖子ID' });
      }

      const post = await CommunicationPost.findByPk(postId, {
        attributes: ['id', 'like_count', 'flower_count']
      });

      if (!post) {
        return res.status(404).json({ message: '帖子不存在' });
      }

      return res.status(200).json({
        postId: post.id,
        likeCount: post.like_count,
        flowerCount: post.flower_count
      });
    } catch (error) {
      console.error('获取帖子反应统计失败:', error);
      return res.status(500).json({ message: '获取统计失败' });
    }
  }

  // 批量获取多个帖子的反应统计
  static async getBatchReactionStats(req: Request, res: Response) {
    try {
      const { postIds } = req.query;

      if (!postIds) {
        return res.status(400).json({ message: '缺少帖子ID列表' });
      }

      const postIdList = (postIds as string).split(',');

      const posts = await CommunicationPost.findAll({
        where: {
          id: {
            [Op.in]: postIdList
          }
        },
        attributes: ['id', 'like_count', 'flower_count']
      });

      const statsMap: Record<string, { likeCount: number; flowerCount: number }> = {};
      
      posts.forEach(post => {
        statsMap[post.id] = {
          likeCount: post.like_count,
          flowerCount: post.flower_count
        };
      });

      return res.status(200).json(statsMap);
    } catch (error) {
      console.error('批量获取反应统计失败:', error);
      return res.status(500).json({ message: '获取统计失败' });
    }
  }
}

export default ReactionController;
