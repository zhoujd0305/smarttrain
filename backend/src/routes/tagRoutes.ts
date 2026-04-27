import express from 'express';
import TagController from '../controllers/TagController';
import { authenticateJWT, authorizeRole, checkUserFrozen } from '../middleware/auth';

const router = express.Router();

// 所有标签相关路由都需要认证

// 获取所有标签（支持搜索）
router.get('/', authenticateJWT, checkUserFrozen, TagController.getAllTags);

// 获取热门标签
router.get('/popular', authenticateJWT, checkUserFrozen, TagController.getPopularTags);

// 创建新标签（仅管理员）
router.post('/', authenticateJWT, checkUserFrozen, TagController.createTag);

// 更新标签（仅管理员）
router.put('/:id', authenticateJWT, checkUserFrozen, TagController.updateTag);

// 删除标签（仅管理员）
router.delete('/:id', authenticateJWT, checkUserFrozen, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), TagController.deleteTag);

// 合并标签（仅管理员）
router.post('/merge', authenticateJWT, checkUserFrozen, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), TagController.mergeTags);

// 获取课程的标签
router.get('/course/:courseId', authenticateJWT, checkUserFrozen, TagController.getCourseTags);

// 设置课程的标签（完全替换）
router.put('/course/:courseId', authenticateJWT, checkUserFrozen, TagController.setCourseTags);

// 添加单个标签到课程
router.post('/course/:courseId', authenticateJWT, checkUserFrozen, TagController.addTagToCourse);

// 从课程中移除标签
router.delete('/course/:courseId/:tagId', authenticateJWT, checkUserFrozen, TagController.removeTagFromCourse);

// 按标签获取课程
router.get('/:tagId/courses', authenticateJWT, checkUserFrozen, TagController.getCoursesByTag);

export default router;
