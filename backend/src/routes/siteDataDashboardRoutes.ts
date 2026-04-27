import { Router } from 'express';
import SiteDataDashboardController from '../controllers/SiteDataDashboardController';
import { authenticateJWT, authorizeRole } from '../middleware/auth';

const router = Router();

// 所有路由都需要管理员权限
router.use(authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']));

// 获取仪表盘概览数据
router.get('/overview', SiteDataDashboardController.getOverview);

// 获取用户活跃趋势
router.get('/user-activity-trend', SiteDataDashboardController.getUserActivityTrend);

// 获取部门考试统计
router.get('/department-exam-stats', SiteDataDashboardController.getDepartmentExamStats);

// 获取积分排行榜
router.get('/points-leaderboard', SiteDataDashboardController.getPointsLeaderboard);

// 获取学习时长排行榜
router.get('/learning-duration-leaderboard', SiteDataDashboardController.getLearningDurationLeaderboard);

// 获取热门课程排行
router.get('/top-courses', SiteDataDashboardController.getTopCourses);

// 获取学习趋势
router.get('/learning-trend', SiteDataDashboardController.getLearningTrend);

// 获取考试趋势
router.get('/exam-trend', SiteDataDashboardController.getExamTrend);

// 获取部门学习统计
router.get('/department-learning-stats', SiteDataDashboardController.getDepartmentLearningStats);

// 搜索用户建议（自动完成）
router.get('/user-learning-duration/suggestions', SiteDataDashboardController.searchUserSuggestions);

// 获取所有用户学习时长数据
router.get('/user-learning-duration/all', SiteDataDashboardController.getAllUserLearningDuration);

// 搜索用户学习时长数据
router.get('/user-learning-duration/search', SiteDataDashboardController.searchUserLearningDuration);

// 清空用户学习时长数据
router.post('/user-learning-duration/clear', SiteDataDashboardController.clearUserLearningDuration);

export default router;
