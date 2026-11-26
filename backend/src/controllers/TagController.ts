import { Request, Response } from 'express';
import { Op } from 'sequelize';
import Tag from '../models/Tag';
import CourseTag from '../models/CourseTag';
import Course from '../models/Course';
import sequelize from '../models/index';
import { recalculateTagUsageCounts } from '../services/TagUsageService';
import { logDataModification } from '../utils/systemLog';

interface AuthRequest extends Request {
  user?: any;
}

export class TagController {
  // 获取所有标签
  async getAllTags(req: AuthRequest, res: Response) {
    try {
      const { search, limit = '50', sortBy = 'usageCount' } = req.query;
      
      const whereClause: any = {};
      
      // 搜索功能
      if (search && typeof search === 'string') {
        whereClause.name = {
          [Op.iLike]: `%${search}%`
        };
      }
      
      // 排序选项
      const order: any[] = [];
      if (sortBy === 'usageCount') {
        order.push(['usage_count', 'DESC']);
      } else if (sortBy === 'name') {
        order.push(['name', 'ASC']);
      } else if (sortBy === 'createdAt') {
        order.push(['created_at', 'DESC']);
      }
      
      const tags = await Tag.findAll({
        where: whereClause,
        order,
        limit: parseInt(limit as string)
      });
      
      res.status(200).json(tags);
    } catch (error: any) {
      console.error('Error getting tags:', error);
      res.status(500).json({ message: 'Failed to get tags', error: error.message });
    }
  }

  // 获取热门标签（按使用次数排序）
  async getPopularTags(req: AuthRequest, res: Response) {
    try {
      const { limit = '10' } = req.query;
      
      const tags = await Tag.findAll({
        where: {
          usageCount: {
            [Op.gt]: 0
          }
        },
        order: [['usage_count', 'DESC']],
        limit: parseInt(limit as string)
      });
      
      res.status(200).json(tags);
    } catch (error: any) {
      console.error('Error getting popular tags:', error);
      res.status(500).json({ message: 'Failed to get popular tags', error: error.message });
    }
  }

  // 创建新标签
  async createTag(req: AuthRequest, res: Response) {
    try {
      const { name, color = '#3B82F6' } = req.body;
      const userName = req.user?.name || 'Unknown';
      
      if (!name || name.trim() === '') {
        return res.status(400).json({ message: 'Tag name is required' });
      }
      
      // 检查标签是否已存在
      const existingTag = await Tag.findOne({
        where: {
          name: {
            [Op.iLike]: name.trim()
          }
        }
      });
      
      if (existingTag) {
        return res.status(409).json({ 
          message: 'Tag already exists',
          tag: existingTag
        });
      }
      
      const tag = await Tag.create({
        name: name.trim(),
        color,
        createdBy: userName,
        usageCount: 0
      });

      await logDataModification(
        req,
        'TAG_CREATE',
        'TAG',
        tag.id,
        tag.name,
        {
          newValue: tag.toJSON(),
        }
      );

      res.status(201).json({ message: 'Tag created successfully', tag });
    } catch (error: any) {
      console.error('Error creating tag:', error);
      res.status(500).json({ message: 'Failed to create tag', error: error.message });
    }
  }

  // 更新标签
  async updateTag(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const { name, color } = req.body;
      
      const tag = await Tag.findByPk(id);
      if (!tag) {
        return res.status(404).json({ message: 'Tag not found' });
      }
      
      // 如果更新名称，检查是否与其他标签冲突
      if (name && name !== tag.name) {
        const existingTag = await Tag.findOne({
          where: {
            name: {
              [Op.iLike]: name.trim()
            },
            id: {
              [Op.ne]: id
            }
          }
        });
        
        if (existingTag) {
          return res.status(409).json({ message: 'Tag name already exists' });
        }
      }
      
      const oldValue = tag.toJSON();
      const updateData: any = {};
      if (name !== undefined) updateData.name = name.trim();
      if (color !== undefined) updateData.color = color;

      await tag.update(updateData);

      await logDataModification(
        req,
        'TAG_UPDATE',
        'TAG',
        tag.id,
        tag.name,
        {
          oldValue,
          newValue: tag.toJSON(),
        }
      );

      res.status(200).json({ message: 'Tag updated successfully', tag });
    } catch (error: any) {
      console.error('Error updating tag:', error);
      res.status(500).json({ message: 'Failed to update tag', error: error.message });
    }
  }

  // 删除标签
  async deleteTag(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      
      const tag = await Tag.findByPk(id);
      if (!tag) {
        return res.status(404).json({ message: 'Tag not found' });
      }

      const oldValue = tag.toJSON();

      // 删除关联的 CourseTag 记录
      await CourseTag.destroy({
        where: { tagId: id }
      });

      await tag.destroy();

      await logDataModification(
        req,
        'TAG_DELETE',
        'TAG',
        id,
        oldValue.name,
        {
          oldValue,
        }
      );

      res.status(200).json({ message: 'Tag deleted successfully' });
    } catch (error: any) {
      console.error('Error deleting tag:', error);
      res.status(500).json({ message: 'Failed to delete tag', error: error.message });
    }
  }

  // 合并标签（将源标签合并到目标标签）
  async mergeTags(req: AuthRequest, res: Response) {
    try {
      const { sourceTagId, targetTagId } = req.body;
      
      if (!sourceTagId || !targetTagId) {
        return res.status(400).json({ message: 'Source and target tag IDs are required' });
      }
      
      if (sourceTagId === targetTagId) {
        return res.status(400).json({ message: 'Cannot merge a tag with itself' });
      }
      
      const sourceTag = await Tag.findByPk(sourceTagId);
      const targetTag = await Tag.findByPk(targetTagId);
      
      if (!sourceTag || !targetTag) {
        return res.status(404).json({ message: 'Source or target tag not found' });
      }
      
      // 获取所有使用源标签的课程关联
      const sourceCourseTags = await CourseTag.findAll({
        where: { tagId: sourceTagId }
      });
      
      // 将源标签的课程关联转移到目标标签
      for (const courseTag of sourceCourseTags) {
        // 检查目标标签是否已关联该课程
        const existingAssociation = await CourseTag.findOne({
          where: {
            courseId: courseTag.courseId,
            tagId: targetTagId
          }
        });
        
        if (!existingAssociation) {
          // 创建新的关联
          await CourseTag.create({
            courseId: courseTag.courseId,
            tagId: targetTagId
          });
        }
        
        // 删除源标签的关联
        await courseTag.destroy();
      }
      
      // 更新目标标签的使用次数
      const targetUsageCount = await CourseTag.count({
        where: { tagId: targetTagId }
      });
      await targetTag.update({ usageCount: targetUsageCount });
      
      // 删除源标签
      await sourceTag.destroy();

      await logDataModification(
        req,
        'TAG_MERGE',
        'TAG',
        sourceTagId,
        sourceTag.name,
        {
          oldValue: {
            sourceTag: sourceTag.toJSON(),
            targetTag: targetTag.toJSON(),
            mergedCourses: sourceCourseTags.length
          },
          newValue: {
            targetTag: targetTag.toJSON(),
            mergedCourses: sourceCourseTags.length
          },
          metadata: {
            sourceTagId,
            targetTagId,
            mergedCount: sourceCourseTags.length
          }
        }
      );

      res.status(200).json({
        message: 'Tags merged successfully',
        mergedCourses: sourceCourseTags.length,
        targetTag
      });
    } catch (error: any) {
      console.error('Error merging tags:', error);
      res.status(500).json({ message: 'Failed to merge tags', error: error.message });
    }
  }

  // 获取课程的标签
  async getCourseTags(req: AuthRequest, res: Response) {
    try {
      const { courseId } = req.params;
      
      const courseTags = await CourseTag.findAll({
        where: { courseId },
        include: [{
          model: Tag,
          as: 'tag'
        }]
      });
      
      const tags = courseTags.map(ct => ct.get('tag'));
      
      res.status(200).json(tags);
    } catch (error: any) {
      console.error('Error getting course tags:', error);
      res.status(500).json({ message: 'Failed to get course tags', error: error.message });
    }
  }

  // 设置课程的标签（完全替换）
  async setCourseTags(req: AuthRequest, res: Response) {
    try {
      const { courseId } = req.params;
      const { tagIds } = req.body;

      if (!Array.isArray(tagIds)) {
        return res.status(400).json({ message: 'tagIds must be an array' });
      }

      // 检查课程是否存在
      const course = await Course.findByPk(courseId);
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }

      // 去重并过滤无效值，避免重复关联触发唯一约束
      const normalizedTagIds = [
        ...new Set(
          tagIds
            .filter((tagId: any): tagId is string => typeof tagId === 'string' && tagId.trim() !== '')
            .map((tagId: string) => tagId.trim())
        )
      ];

      // 仅保留真实存在的标签，避免无效 ID 导致整个替换失败
      const existingTags = normalizedTagIds.length > 0
        ? await Tag.findAll({ where: { id: { [Op.in]: normalizedTagIds } } })
        : [];
      const validTagIds = existingTags.map(tag => tag.id);

      await sequelize.transaction(async (transaction) => {
        // 记录旧关联，替换完成后需要同时重算“被移除”的标签
        const currentAssociations = await CourseTag.findAll({
          where: { courseId },
          attributes: ['tagId'],
          transaction
        });

        const affectedTagIds = [
          ...new Set([
            ...currentAssociations.map(association => association.tagId),
            ...validTagIds
          ])
        ];

        await CourseTag.destroy({
          where: { courseId },
          transaction
        });

        if (validTagIds.length > 0) {
          await CourseTag.bulkCreate(
            validTagIds.map(tagId => ({ courseId, tagId })),
            { transaction }
          );
        }

        // 新旧标签都要重算，否则被移除标签的 usage_count 会残留
        await recalculateTagUsageCounts(affectedTagIds, transaction);
      });

      res.status(200).json({
        message: 'Course tags updated successfully',
        tags: existingTags
      });
    } catch (error: any) {
      console.error('Error setting course tags:', error);
      res.status(500).json({ message: 'Failed to set course tags', error: error.message });
    }
  }

  // 添加标签到课程
  async addTagToCourse(req: AuthRequest, res: Response) {
    try {
      const { courseId } = req.params;
      const { tagId } = req.body;
      
      // 检查课程和标签是否存在
      const course = await Course.findByPk(courseId);
      const tag = await Tag.findByPk(tagId);
      
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }
      if (!tag) {
        return res.status(404).json({ message: 'Tag not found' });
      }
      
      // 检查关联是否已存在
      const existingAssociation = await CourseTag.findOne({
        where: { courseId, tagId }
      });
      
      if (existingAssociation) {
        return res.status(409).json({ message: 'Tag is already associated with this course' });
      }
      
      // 创建关联
      await CourseTag.create({ courseId, tagId });
      
      // 更新标签使用次数
      const usageCount = await CourseTag.count({ where: { tagId } });
      await tag.update({ usageCount });
      
      res.status(201).json({ message: 'Tag added to course successfully', tag });
    } catch (error: any) {
      console.error('Error adding tag to course:', error);
      res.status(500).json({ message: 'Failed to add tag to course', error: error.message });
    }
  }

  // 从课程中移除标签
  async removeTagFromCourse(req: AuthRequest, res: Response) {
    try {
      const { courseId, tagId } = req.params;
      
      const courseTag = await CourseTag.findOne({
        where: { courseId, tagId }
      });
      
      if (!courseTag) {
        return res.status(404).json({ message: 'Tag association not found' });
      }
      
      await courseTag.destroy();
      
      // 更新标签使用次数
      const tag = await Tag.findByPk(tagId);
      if (tag) {
        const usageCount = await CourseTag.count({ where: { tagId } });
        await tag.update({ usageCount });
      }
      
      res.status(200).json({ message: 'Tag removed from course successfully' });
    } catch (error: any) {
      console.error('Error removing tag from course:', error);
      res.status(500).json({ message: 'Failed to remove tag from course', error: error.message });
    }
  }

  // 按标签搜索课程
  async getCoursesByTag(req: AuthRequest, res: Response) {
    try {
      const { tagId } = req.params;
      const { page = '1', limit = '20' } = req.query;
      
      const offset = (parseInt(page as string) - 1) * parseInt(limit as string);
      
      const courseTags = await CourseTag.findAndCountAll({
        where: { tagId },
        include: [{
          model: Course,
          as: 'course',
          where: { status: 'published' }
        }],
        limit: parseInt(limit as string),
        offset
      });
      
      const courses = courseTags.rows.map(ct => ct.get('course'));
      
      res.status(200).json({
        courses,
        total: courseTags.count,
        page: parseInt(page as string),
        totalPages: Math.ceil(courseTags.count / parseInt(limit as string))
      });
    } catch (error: any) {
      console.error('Error getting courses by tag:', error);
      res.status(500).json({ message: 'Failed to get courses by tag', error: error.message });
    }
  }
}

export default new TagController();
