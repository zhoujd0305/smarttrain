import { Request, Response } from 'express';
import SiteDataDashboardService from '../services/SiteDataDashboardService';

class SiteDataDashboardController {
  /**
   * 获取仪表盘概览数据
   */
  async getOverview(req: Request, res: Response) {
    try {
      const data = await SiteDataDashboardService.getDashboardOverview();
      res.json({
        success: true,
        data,
      });
    } catch (error: any) {
      console.error('[SiteDataDashboardController] Failed to get overview:', error);
      res.status(500).json({
        success: false,
        message: '获取概览数据失败',
        error: error.message,
      });
    }
  }

  /**
   * 获取用户活跃趋势
   */
  async getUserActivityTrend(req: Request, res: Response) {
    try {
      const days = parseInt(req.query.days as string) || 30;
      const data = await SiteDataDashboardService.getUserActivityTrend(days);
      res.json({
        success: true,
        data,
      });
    } catch (error: any) {
      console.error('[SiteDataDashboardController] Failed to get user activity trend:', error);
      res.status(500).json({
        success: false,
        message: '获取用户活跃趋势失败',
        error: error.message,
      });
    }
  }

  /**
   * 获取部门考试统计
   */
  async getDepartmentExamStats(req: Request, res: Response) {
    try {
      const data = await SiteDataDashboardService.getDepartmentExamStats();
      res.json({
        success: true,
        data,
      });
    } catch (error: any) {
      console.error('[SiteDataDashboardController] Failed to get department exam stats:', error);
      res.status(500).json({
        success: false,
        message: '获取部门考试统计失败',
        error: error.message,
      });
    }
  }

  /**
   * 获取积分排行榜
   */
  async getPointsLeaderboard(req: Request, res: Response) {
    try {
      const limit = parseInt(req.query.limit as string) || 10;
      const data = await SiteDataDashboardService.getPointsLeaderboard(limit);
      res.json({
        success: true,
        data,
      });
    } catch (error: any) {
      console.error('[SiteDataDashboardController] Failed to get points leaderboard:', error);
      res.status(500).json({
        success: false,
        message: '获取积分排行榜失败',
        error: error.message,
      });
    }
  }

  /**
   * 获取学习时长排行榜
   */
  async getLearningDurationLeaderboard(req: Request, res: Response) {
    try {
      const limit = parseInt(req.query.limit as string) || 10;
      const data = await SiteDataDashboardService.getLearningDurationLeaderboard(limit);
      res.json({
        success: true,
        data,
      });
    } catch (error: any) {
      console.error('[SiteDataDashboardController] Failed to get learning duration leaderboard:', error);
      res.status(500).json({
        success: false,
        message: '获取学习时长排行榜失败',
        error: error.message,
      });
    }
  }

  /**
   * 获取热门课程排行
   */
  async getTopCourses(req: Request, res: Response) {
    try {
      const limit = parseInt(req.query.limit as string) || 10;
      const data = await SiteDataDashboardService.getTopCourses(limit);
      res.json({
        success: true,
        data,
      });
    } catch (error: any) {
      console.error('[SiteDataDashboardController] Failed to get top courses:', error);
      res.status(500).json({
        success: false,
        message: '获取热门课程排行失败',
        error: error.message,
      });
    }
  }

  /**
   * 获取学习趋势
   */
  async getLearningTrend(req: Request, res: Response) {
    try {
      const days = parseInt(req.query.days as string) || 30;
      const data = await SiteDataDashboardService.getLearningTrend(days);
      res.json({
        success: true,
        data,
      });
    } catch (error: any) {
      console.error('[SiteDataDashboardController] Failed to get learning trend:', error);
      res.status(500).json({
        success: false,
        message: '获取学习趋势失败',
        error: error.message,
      });
    }
  }

  /**
   * 获取考试趋势
   */
  async getExamTrend(req: Request, res: Response) {
    try {
      const days = parseInt(req.query.days as string) || 30;
      const data = await SiteDataDashboardService.getExamTrend(days);
      res.json({
        success: true,
        data,
      });
    } catch (error: any) {
      console.error('[SiteDataDashboardController] Failed to get exam trend:', error);
      res.status(500).json({
        success: false,
        message: '获取考试趋势失败',
        error: error.message,
      });
    }
  }

  /**
   * 获取部门学习统计
   */
  async getDepartmentLearningStats(req: Request, res: Response) {
    try {
      const data = await SiteDataDashboardService.getDepartmentLearningStats();
      res.json({
        success: true,
        data,
      });
    } catch (error: any) {
      console.error('[SiteDataDashboardController] Failed to get department learning stats:', error);
      res.status(500).json({
        success: false,
        message: '获取部门学习统计失败',
        error: error.message,
      });
    }
  }

  /**
   * 搜索用户建议（自动完成）
   */
  async searchUserSuggestions(req: Request, res: Response) {
    try {
      const { keyword } = req.query;
      if (!keyword || typeof keyword !== 'string' || keyword.length < 1) {
        return res.status(400).json({
          success: false,
          message: '请提供搜索关键词',
        });
      }
      const data = await SiteDataDashboardService.searchUserSuggestions(keyword);
      res.json({
        success: true,
        data,
      });
    } catch (error: any) {
      console.error('[SiteDataDashboardController] Failed to search user suggestions:', error);
      res.status(500).json({
        success: false,
        message: '搜索用户建议失败',
        error: error.message,
      });
    }
  }

  /**
   * 获取所有用户学习时长数据
   */
  async getAllUserLearningDuration(req: Request, res: Response) {
    try {
      const data = await SiteDataDashboardService.getAllUserLearningDuration();
      res.json({
        success: true,
        data,
      });
    } catch (error: any) {
      console.error('[SiteDataDashboardController] Failed to get all user learning duration:', error);
      res.status(500).json({
        success: false,
        message: '获取所有用户学习时长数据失败',
        error: error.message,
      });
    }
  }

  /**
   * 搜索用户学习时长数据
   */
  async searchUserLearningDuration(req: Request, res: Response) {
    try {
      const { keyword } = req.query;
      if (!keyword || typeof keyword !== 'string') {
        return res.status(400).json({
          success: false,
          message: '请提供搜索关键词（邮箱或姓名）',
        });
      }
      const data = await SiteDataDashboardService.searchUserLearningDuration(keyword);
      res.json({
        success: true,
        data,
      });
    } catch (error: any) {
      console.error('[SiteDataDashboardController] Failed to search user learning duration:', error);
      res.status(500).json({
        success: false,
        message: '搜索用户学习时长数据失败',
        error: error.message,
      });
    }
  }

  /**
   * 清空用户学习时长数据
   */
  async clearUserLearningDuration(req: Request, res: Response) {
    try {
      const { userIds, verifyPassword } = req.body;
      
      if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
        return res.status(400).json({
          success: false,
          message: '请提供要清空数据的用户ID列表',
        });
      }

      if (!verifyPassword || verifyPassword !== 'Qiantan31@666') {
        return res.status(403).json({
          success: false,
          message: '二级验证密码错误',
        });
      }

      const result = await SiteDataDashboardService.clearUserLearningDuration(userIds);
      res.json({
        success: true,
        message: `成功清空 ${result.clearedCount} 位用户的学习时长数据`,
        data: result,
      });
    } catch (error: any) {
      console.error('[SiteDataDashboardController] Failed to clear user learning duration:', error);
      res.status(500).json({
        success: false,
        message: '清空用户学习时长数据失败',
        error: error.message,
      });
    }
  }
}

export default new SiteDataDashboardController();
