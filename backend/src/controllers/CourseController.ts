import { Request, Response } from 'express';
import { Op } from 'sequelize';
import Course from '../models/Course';
import UserCourseRecord from '../models/UserCourseRecord';
import CourseProgress from '../models/CourseProgress';
import CourseSession from '../models/CourseSession';
import File from '../models/File';
import User from '../models/User';
import Notification from '../models/Notification';
import Exam from '../models/Exam';
import ExamResult from '../models/ExamResult';
import Question from '../models/Question';
import CommunicationPost from '../models/CommunicationPost';
import Tag from '../models/Tag';
import CourseTag from '../models/CourseTag';
import sequelize from '../models/index';
import notificationService from '../services/NotificationService';
import knowledgeStackService from '../services/KnowledgeStackService';
import fileMigrationService from '../services/fileMigrationService';
import CourseImageService from '../services/CourseImageService';

/**
 * 课程在响应中附带的文件只应包含「未删除」的记录。
 * 删除文件时只会把 files.status 置为 deleted，courseId 仍保留用于审计，
 * 因此所有返回给前端的 include 都必须显式过滤，否则已删除的文件会继续显示。
 * required: false 保证没有文件的课程不会被 INNER JOIN 过滤掉。
 */
const activeFilesInclude = {
  model: File,
  as: 'files',
  where: { status: 'active' },
  required: false,
};
import pointService from '../services/PointService';
import { generateAvatarUrl } from '../utils/nameProcessor';
import fs from 'fs';
import path from 'path';
import { logDataModification } from '../utils/systemLog';
import * as XLSX from 'xlsx';
import { checkKSSync } from '../services/ksCheckService';
import { fixKSSync } from '../services/ksFixService';
import { recalculateTagUsageCounts } from '../services/TagUsageService';

interface AuthRequest extends Request {
  user?: any;
}

export class CourseController {
  async createCourse(req: AuthRequest, res: Response) {
    try {
      const { fileIds, isDownloadable, taskId, ...courseData } = req.body;
      
      // Validate expiry date if provided
      if (courseData.expiryDate) {
        const expiryDate = new Date(courseData.expiryDate);
        const now = new Date();
        if (expiryDate <= now) {
          return res.status(400).json({ 
            message: '创建失败：课程到期日期已过，请将到期日期修改为未来时间后再创建。' 
          });
        }
      }
      
      // Validate course duration
      if (courseData.duration && courseData.duration < 2) {
        return res.status(400).json({
          message: '创建失败：课程要求学习时长不能少于2分钟。'
        });
      }
      
      // 课程标题去除首尾空白：KS 创建文件夹时会自动 trim，标题和文件夹名
      // 必须保持一致，否则后续按名称查找会失败。
      if (typeof courseData.title === 'string') {
        courseData.title = courseData.title.trim();
      }

      // 1. 先搜索 KS 中是否已有同名文件夹，避免重复创建
      console.log(`Searching for existing KnowledgeStack folder for course: ${courseData.title}`);
      let finalKsFolderId: string | null = await knowledgeStackService.findOrCreateCourseFolder(
        courseData.title
      );
      console.log(`KnowledgeStack folder result for "${courseData.title}": ${finalKsFolderId}`);

      // 如果无法获取有效的文件夹ID，返回错误
      if (!finalKsFolderId) {
        console.error(`Failed to get or create KnowledgeStack folder for course: ${courseData.title}`);
        return res.status(500).json({
          message: '课程创建失败：无法在知识库中创建课程文件夹，请稍后重试或联系管理员'
        });
      }

      // Create course with validated KS folder ID
      const course = await Course.create({
        ...courseData,
        ksFolderId: finalKsFolderId
      });
      
      // If fileIds are provided, process files
      if (fileIds && Array.isArray(fileIds) && fileIds.length > 0) {
        // Limit to 10 files as requested
        const limitedFileIds = fileIds.slice(0, 10);
        
        // 1. If taskId is provided, migrate files from task resources to course resources folder
        if (taskId) {
          console.log(`开始迁移任务 ${taskId} 的文件到课程 ${course.id}`);
          const migrationResult = await fileMigrationService.migrateTaskFilesToCourse(
            taskId, 
            course.id, 
            limitedFileIds
          );
          
          if (migrationResult.success) {
            console.log(`成功迁移 ${migrationResult.migratedFiles.length} 个文件到课程 ${course.id}`);
            
            // Clean up task resources after successful migration
            await fileMigrationService.cleanupTaskResources(taskId);
            console.log(`已清理任务 ${taskId} 的资源文件夹`);
          } else {
            console.error(`文件迁移失败: ${migrationResult.errors.join(', ')}`);
            // Continue execution but log errors
          }
        }
        
        // 2. Update file associations and upload to KnowledgeStack
        for (const fileId of limitedFileIds) {
          const file = await File.findByPk(fileId);
          if (file) {
            // Update file's course association and isDownloadable property if provided
            await file.update({
              courseId: course.id,
              ...(isDownloadable !== undefined && { isDownloadable })
            });
            
            // Upload file to KnowledgeStack subfolder (asynchronous, don't wait for completion)
            try {
              console.log(`=== Processing file ${file.id} for KnowledgeStack upload ===`);
              console.log(`File details:`, {
                id: file.id,
                filename: file.filename,
                originalName: file.originalName,
                path: file.path,
                mimetype: file.mimetype,
                size: file.size
              });
              console.log(`finalKsFolderId: ${finalKsFolderId}`);
              
              let absoluteFilePath: string;
              let fileBuffer: Buffer;
              let fileExists: boolean = false;
              
              // Check if file path exists in the file object
              if (file.path) {
                // ✅ 修正：使用正确的 uploads 目录路径
                // 文件存储在 backend/uploads 目录中
                absoluteFilePath = path.resolve(__dirname, '../../uploads', file.path);
                console.log(`Calculated absolute file path: ${absoluteFilePath}`);
                
                // Check if file exists at absolute path
                if (fs.existsSync(absoluteFilePath)) {
                  fileExists = true;
                  console.log(`✅ File exists at: ${absoluteFilePath}`);
                  
                  // Read file content
                  try {
                    fileBuffer = fs.readFileSync(absoluteFilePath);
                    console.log(`✅ File read successfully, size: ${fileBuffer.length} bytes`);
                  } catch (readError) {
                    console.error(`❌ Error reading file: ${(readError as Error).message}`);
                    continue;
                  }
                } else {
                  // 调试建议：把错误的路径打印出来，方便确认
                  console.error(`❌ File ${file.id} not found at expected path: ${absoluteFilePath}`);
                  // 检查 uploads 目录是否存在
                  const uploadsDir = path.resolve(__dirname, '../../uploads');
                  console.error(`Check if uploads directory exists: ${fs.existsSync(uploadsDir)}`);
                  if (fs.existsSync(uploadsDir)) {
                    console.error(`Contents of uploads directory:`, fs.readdirSync(uploadsDir).slice(0, 10)); // 只显示前10个文件
                  }
                  continue;
                }
              } else {
                console.error(`❌ No file path found for file: ${file.id}`);
                continue;
              }
              
              // Upload to KnowledgeStack only if file exists and finalKsFolderId is available
              if (fileExists && finalKsFolderId) {
                console.log(`✅ Uploading file to KnowledgeStack...`);
                console.log(`File size: ${fileBuffer.length} bytes`);
                console.log(`Target folder ID: ${finalKsFolderId}`);
                
                try {
                  const jobId = await knowledgeStackService.uploadDocument(
                    fileBuffer,
                    file.originalName,
                    finalKsFolderId
                  );
                  
                  console.log(`📡 KnowledgeStack API response received, jobId: ${jobId}`);
                  
                  if (jobId) {
                    console.log(`✅ File uploaded to KnowledgeStack with job ID: ${jobId}`);
                    console.log(`KnowledgeStack upload is asynchronous, will not wait for completion`);
                    // Update file record with KS document ID
                    try {
                      await file.update({
                        ksDocumentId: jobId,
                        ksFolderId: finalKsFolderId
                      });
                      console.log(`✅ Updated file ${file.id} with KS document ID: ${jobId}`);
                    } catch (updateError) {
                      console.error(`❌ Error updating file record: ${(updateError as Error).message}`);
                    }
                  } else {
                    console.error(`❌ Failed to get jobId from KnowledgeStack upload for file ${file.id}`);
                  }
                } catch (uploadError) {
                  console.error(`❌ Error calling KnowledgeStack API: ${(uploadError as Error).message}`);
                }
              } else if (!finalKsFolderId) {
                console.error(`❌ No finalKsFolderId available for file ${file.id}`);
              } else {
                console.error(`❌ File not exists or finalKsFolderId not available for file ${file.id}`);
              }
            } catch (error) {
              console.error(`❌ Error in KnowledgeStack upload process: ${error}`);
              if (error instanceof Error) {
                console.error(`Error stack: ${error.stack}`);
              }
              // Continue execution even if KS upload fails
            } finally {
              console.log(`=== Finished processing file ${file.id} ===`);
            }
          }
        }
      }
      
      // Include files in response
      const createdCourse = await Course.findByPk(course.id, {
        include: [activeFilesInclude]
      });
      
      // Send notification to all users about new course using NotificationService
      try {
        await notificationService.sendNewCourseNotification(course.id);
      } catch (notificationError) {
        console.error('Error sending course notifications:', notificationError);
        // Continue execution even if notification fails
      }

      await logDataModification(
        req,
        'COURSE_CREATE',
        'COURSE',
        course.id,
        course.title,
        {
          newValue: createdCourse?.toJSON(),
        }
      );

      res.status(201).json({ message: 'Course created successfully', course: createdCourse });
    } catch (error: any) {
      res.status(400).json({ message: 'Course creation failed', error: error.message });
    }
  }

  async getAllCourses(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      const userDepartment = req.user?.department;
      const { department, type, status } = req.query;

      // 构建查询条件
      const whereClause: any = {};

      // 部门过滤
      if (department && typeof department === 'string') {
        whereClause.target_departments = { [Op.contains]: [department] };
      } else if (userDepartment && req.user?.role === 'EMPLOYEE') {
        // 仅普通学员需要部门权限控制
        console.log(`[部门过滤] userDepartment: ${userDepartment}, role: ${req.user.role}`);
        
        // 核心逻辑：不可见部门优先
        // 1. 如果 invisible_departments 包含用户部门，则排除
        // 2. 否则检查 target_departments（通用 或 包含用户部门）
        
        // 使用 JSONB 操作符 @> 精确匹配数组元素
        const invisibleFilter = sequelize.literal(`(
          invisible_departments IS NULL 
          OR invisible_departments = '[]'::jsonb 
          OR NOT (invisible_departments @> '["${userDepartment}"]'::jsonb)
        )`);
        
        const visibleFilter = {
          [Op.or]: [
            { target_departments: { [Op.contains]: ['通用'] } },
            { target_departments: { [Op.contains]: [userDepartment] } },
            { target_departments: { [Op.eq]: [] } },
            { target_departments: { [Op.is]: null } }
          ]
        };
        
        whereClause[Op.and] = [
          invisibleFilter,
          visibleFilter
        ];
        
        console.log(`[部门过滤] 查询条件已设置`);
      }

      // 类型过滤
      if (type) {
        whereClause.type = type;
      }

      // 状态过滤
      if (status) {
        whereClause.status = status;
      } else {
        // 管理员和企业管理员可以看到所有课程，包括已过期的课程
        // 普通员工默认不显示已过期的课程
        if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
          whereClause.status = { [Op.ne]: 'expired' };
        }
      }

      // 获取课程列表，按置顶和排序字段排序
      // 置顶课程(is_pinned=true)排在最前面，然后按sort_order升序排列
      const courses = await Course.findAll({
        where: whereClause,
        include: [
          activeFilesInclude,
          {
            model: Tag,
            as: 'tags',
            through: { attributes: [] }
          }
        ],
        order: [
          ['is_pinned', 'DESC'],
          ['sort_order', 'ASC'],
          ['createdAt', 'DESC']
        ]
      });
      
      // 调试信息：添加到响应头供前端查看（使用ASCII编码）
      res.setHeader('X-Debug-UserDept', userDepartment ? Buffer.from(userDepartment).toString('base64') : 'undefined');
      res.setHeader('X-Debug-UserRole', req.user?.role || 'undefined');
      res.setHeader('X-Debug-CoursesCount', String(courses.length));
      
      // Ensure courses use the correct resource URLs from the files association
      const processedCourses = courses.map(course => {
        const courseData = course.toJSON();
        // Map target_departments to targetDepartments for frontend compatibility
        if (courseData.target_departments !== undefined) {
          courseData.targetDepartments = courseData.target_departments;
        }
        // Map invisible_departments to invisibleDepartments for frontend compatibility
        if (courseData.invisible_departments !== undefined) {
          courseData.invisibleDepartments = courseData.invisible_departments;
        }
        // Map isDownloadable from first file to course object for frontend compatibility
        if (courseData.files && courseData.files.length > 0) {
          courseData.isDownloadable = courseData.files[0].isDownloadable;
        }
        return courseData;
      });
      
      res.status(200).json(processedCourses);
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get courses', error: error.message });
    }
  }

  async getCourseById(req: AuthRequest, res: Response) {
    try {
      const course = await Course.findByPk(req.params.id, {
        include: [
          activeFilesInclude,
          {
            model: Tag,
            as: 'tags',
            through: { attributes: [] }
          }
        ]
      });
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }
      
      // Check permission for non-admin users
      const user = req.user;
      const courseData = course.toJSON();
      const targetDepartments = courseData.target_departments || [];
      const invisibleDepartments = courseData.invisible_departments || [];
      
      if (user && user.role === 'EMPLOYEE') {
        // Check if course is accessible to the user's department
        // Allow if:
        // 1. It's marked as "通用" (general) - means visible to all departments
        // 2. It has no target departments set (default to all departments visible)
        // 3. It specifically targets the user's department (only if not marked as "通用")
        // 4. Exclude if user's department is in invisible departments list
        const isInvisible = invisibleDepartments.length > 0 && invisibleDepartments.includes(user.department);
        
        if (isInvisible) {
          return res.status(403).json({ message: 'You do not have permission to access this course' });
        }
        
        const hasPermission = targetDepartments.length === 0 || 
                             targetDepartments.includes('通用') || 
                             (targetDepartments.length > 0 && 
                              !targetDepartments.includes('通用') && 
                              targetDepartments.includes(user.department));
        
        if (!hasPermission) {
          return res.status(403).json({ message: 'You do not have permission to access this course' });
        }
      }
      
      // Map target_departments to targetDepartments for frontend compatibility
      if (courseData.target_departments !== undefined) {
        courseData.targetDepartments = courseData.target_departments;
      }
      // Map invisible_departments to invisibleDepartments for frontend compatibility
      if (courseData.invisible_departments !== undefined) {
        courseData.invisibleDepartments = courseData.invisible_departments;
      }
      // Map isDownloadable from first file to course object for frontend compatibility
      if (courseData.files && courseData.files.length > 0) {
        courseData.isDownloadable = courseData.files[0].isDownloadable;
      }
      
      // For admins, include all user learning records
      if (user && user.role === 'ADMIN') {
        const learningRecords = await UserCourseRecord.findAll({
          where: { course_id: req.params.id },
          include: [{ model: User, as: 'user' }],
          order: [['last_play_time', 'DESC']]
        });
        
        courseData.learningRecords = learningRecords.map(record => ({
          id: record.id,
          userId: record.user_id,
          userName: record.user?.name,
          userEmail: record.user?.email,
          userDepartment: record.user?.department,
          totalDuration: record.total_duration,
          finishedDuration: record.finished_duration,
          isFinished: record.is_finished,
          lastPlayTime: record.last_play_time,
          createdAt: record.createdAt,
          updatedAt: record.updatedAt
        }));
      }
      
      res.status(200).json(courseData);
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get course', error: error.message });
    }
  }

  // Get course learn details with last progress
  async getCourseLearnDetails(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const userId = req.user?.id;
      const user = req.user;
      
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      
      // Get course details
      const course = await Course.findByPk(id, {
        include: [activeFilesInclude]
      });
      
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }
      
      // Check permission for non-admin users
      const courseData = course.toJSON();
      const targetDepartments = courseData.target_departments || [];
      const invisibleDepartments = courseData.invisible_departments || [];
      
      if (user && user.role === 'EMPLOYEE') {
        // Check if course is expired
        if (course.status === 'expired') {
          return res.status(403).json({ message: 'This course has expired and is no longer available for learning' });
        }
        
        // Check if course is accessible to the user's department
        // Allow if:
        // 1. It's marked as "通用" (general) - means visible to all departments
        // 2. It has no target departments set (default to all departments visible)
        // 3. It specifically targets the user's department (only if not marked as "通用")
        // 4. Exclude if user's department is in invisible departments list
        const isInvisible = invisibleDepartments.length > 0 && invisibleDepartments.includes(user.department);
        
        if (isInvisible) {
          return res.status(403).json({ message: 'You do not have permission to access this course' });
        }
        
        const hasPermission = targetDepartments.length === 0 || 
                             targetDepartments.includes('通用') || 
                             (targetDepartments.length > 0 && 
                              !targetDepartments.includes('通用') && 
                              targetDepartments.includes(user.department));
        
        if (!hasPermission) {
          return res.status(403).json({ message: 'You do not have permission to access this course' });
        }
      }
      
      // Map target_departments to targetDepartments for frontend compatibility
      if (courseData.target_departments !== undefined) {
        courseData.targetDepartments = courseData.target_departments;
      }
      // Map invisible_departments to invisibleDepartments for frontend compatibility
      if (courseData.invisible_departments !== undefined) {
        courseData.invisibleDepartments = courseData.invisible_departments;
      }
      // Map isDownloadable from first file to course object for frontend compatibility
      if (courseData.files && courseData.files.length > 0) {
        courseData.isDownloadable = courseData.files[0].isDownloadable;
      }
      
      // Get user's learning record for this course
      const record = await UserCourseRecord.findOne({
        where: {
          user_id: userId,
          course_id: id
        }
      });
      
      return res.status(200).json({
        course: courseData,
        progress: record ? {
          finished_duration: record.finished_duration,
          is_finished: record.is_finished,
          last_play_time: record.last_play_time
        } : {
          finished_duration: 0,
          is_finished: false,
          last_play_time: null
        }
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get course learn details', error: error.message });
    }
  }

  // Update course progress
  async updateProgress(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const { currentTime, totalTime } = req.body;
      const userId = req.user?.id;
      
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      
      if (currentTime < 0 || totalTime <= 0) {
        return res.status(400).json({ message: 'Invalid currentTime or totalTime' });
      }
      
      // Check if course exists
      const course = await Course.findByPk(id);
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }
      
      // Calculate if course is finished (95% threshold)
      const isFinished = currentTime >= totalTime * 0.95;
      
      // Find or create user course record
      const [record, created] = await UserCourseRecord.findOrCreate({
        where: {
          user_id: userId,
          course_id: id
        },
        defaults: {
          total_duration: totalTime,
          finished_duration: currentTime,
          is_finished: isFinished,
          last_play_time: new Date()
        }
      });
      
      // Update record if it already exists
      if (!created) {
        await record.update({
          finished_duration: currentTime,
          is_finished: isFinished,
          last_play_time: new Date()
        });
      }
      
      return res.status(200).json({
        message: 'Progress updated successfully',
        progress: {
          finished_duration: record.finished_duration,
          is_finished: record.is_finished,
          last_play_time: record.last_play_time
        }
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to update progress', error: error.message });
    }
  }

  // Start learning session (countdown mode)
  async startLearning(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const course = await Course.findByPk(id);
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }

      // Validate course duration
      const requiredDurationInSeconds = (course.duration || 0) * 60;
      if (requiredDurationInSeconds <= 0) {
        return res.status(400).json({ message: '课程学习时长未设置' });
      }

      // Check if course is already completed
      const progressRecord = await CourseProgress.findOne({
        where: { courseId: id, userId: userId }
      });

      if (progressRecord?.status === 'completed') {
        return res.status(400).json({ message: 'Course already completed' });
      }

      // Check for existing active countdown session
      const existingSession = await CourseSession.findOne({
        where: {
          courseId: id,
          userId: userId,
          status: { [Op.in]: ['counting_down', 'paused'] }
        },
        order: [['startTime', 'DESC']]
      });

      if (existingSession) {
        // Check if window has expired
        if (new Date() > existingSession.windowDeadlineAt) {
          await existingSession.update({ status: 'expired', endTime: new Date() });
          // fallthrough to create new session
        } else {
          // If session is counting_down, calculate actual remaining time based on lastResumedAt
          let actualRemainingTime = existingSession.remainingTime;
          if (existingSession.status === 'counting_down' && existingSession.lastResumedAt) {
            const elapsedSeconds = Math.floor((Date.now() - existingSession.lastResumedAt.getTime()) / 1000);
            actualRemainingTime = Math.max(0, existingSession.remainingTime - elapsedSeconds);
            if (actualRemainingTime === 0) {
              // Auto-complete: remaining time has naturally reached zero
              const requiredSeconds = (course.duration || 0) * 60;
              await existingSession.update({ status: 'completed', endTime: new Date(), remainingTime: 0, duration: requiredSeconds });
              const [progressRecord] = await CourseProgress.findOrCreate({
                where: { courseId: id, userId: userId },
                defaults: { progress: 0, status: 'in_progress', lastMilestone: 0 }
              });
              const wasFirstCompletion = progressRecord.status !== 'completed';
              if (wasFirstCompletion) {
                await progressRecord.update({
                  progress: 100,
                  status: 'completed',
                  lastMilestone: 100,
                  completedAt: new Date()
                });
              }
              await logDataModification(
                req,
                'COURSE_COMPLETE',
                'COURSE',
                id,
                course.title,
                {
                  newValue: {
                    sessionId: existingSession.id,
                    remainingTime: 0,
                    completionMethod: 'auto_startLearning'
                  },
                }
              );
              if (wasFirstCompletion) {
                try {
                  await pointService.earnPointsForCourseCompletion(userId, id, course.title);
                } catch (pointError) {
                  console.error('Failed to award points for auto-completed course (startLearning):', pointError);
                }
              }
              return res.status(200).json({
                message: 'Session auto-completed',
                session: {
                  ...existingSession.toJSON(),
                  status: 'completed',
                  remainingTime: 0
                }
              });
            }
            // Update the stored remainingTime so subsequent calls don't compound
            await existingSession.update({ remainingTime: actualRemainingTime, lastResumedAt: new Date() });
          }
          return res.status(200).json({
            message: 'Existing session resumed',
            session: {
              ...existingSession.toJSON(),
              remainingTime: actualRemainingTime
            }
          });
        }
      }

      // Create a new countdown session
      const now = new Date();
      const session = await CourseSession.create({
        courseId: id,
        userId: userId,
        startTime: now,
        remainingTime: requiredDurationInSeconds,
        windowDeadlineAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        status: 'counting_down',
        lastResumedAt: now
      });

      // Ensure CourseProgress exists
      await CourseProgress.findOrCreate({
        where: { courseId: id, userId: userId },
        defaults: { progress: 0, status: 'in_progress', lastMilestone: 0 }
      });

      await logDataModification(
        req,
        'COURSE_ENROLL',
        'COURSE',
        course.id,
        course.title,
        {
          newValue: {
            sessionId: session.id,
            startTime: session.startTime,
            remainingTime: session.remainingTime,
            windowDeadlineAt: session.windowDeadlineAt
          },
        }
      );

      return res.status(200).json({
        message: 'Started learning session',
        session
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to start learning session', error: error.message });
    }
  }

  // Pause countdown session
  async pauseSession(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const { sessionId, remainingTime } = req.body;
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const session = await CourseSession.findOne({
        where: { id: sessionId, userId: userId, courseId: id }
      });

      if (!session) {
        return res.status(404).json({ message: 'Session not found' });
      }

      if (session.status !== 'counting_down') {
        return res.status(400).json({ message: 'Session is not counting down' });
      }

      // Auto-complete if remaining time has reached zero
      if (remainingTime <= 0) {
        const courseForLog = await Course.findByPk(id, { attributes: ['id', 'title', 'duration'] });
        const requiredSeconds = (courseForLog?.duration || 0) * 60;
        await session.update({
          status: 'completed',
          endTime: new Date(),
          remainingTime: 0,
          duration: requiredSeconds
        });
        const [progressRecord] = await CourseProgress.findOrCreate({
          where: { courseId: id, userId: userId },
          defaults: { progress: 0, status: 'in_progress', lastMilestone: 0 }
        });
        if (progressRecord.status !== 'completed') {
          await progressRecord.update({
            progress: 100,
            status: 'completed',
            lastMilestone: 100,
            completedAt: new Date()
          });
        }
        await logDataModification(
          req,
          'COURSE_COMPLETE',
          'COURSE',
          id,
          courseForLog?.title || '未知课程',
          {
            newValue: {
              sessionId: session.id,
              remainingTime: 0,
              completionMethod: 'auto_pauseSession'
            },
          }
        );

        if (progressRecord.status !== 'completed') {
          try {
            await pointService.earnPointsForCourseCompletion(userId, id, courseForLog?.title || '未知课程');
          } catch (pointError) {
            console.error('Failed to award points for auto-completed course (pauseSession):', pointError);
          }
        }

        return res.status(200).json({
          message: 'Session auto-completed',
          session: {
            ...session.toJSON(),
            status: 'completed',
            remainingTime: 0
          }
        });
      }

      await session.update({
        status: 'paused',
        remainingTime,
        pausedAt: new Date(),
        lastResumedAt: null
      });

      return res.status(200).json({ message: 'Session paused' });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to pause session', error: error.message });
    }
  }

  // Resume countdown session
  async resumeSession(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const { sessionId } = req.body;
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const session = await CourseSession.findOne({
        where: { id: sessionId, userId: userId, courseId: id }
      });

      if (!session) {
        return res.status(404).json({ message: 'Session not found' });
      }

      // Check if window has expired
      if (new Date() > session.windowDeadlineAt) {
        await session.update({ status: 'expired', endTime: new Date() });
        return res.status(410).json({ message: '学习窗口已过期，请重新开始' });
      }

      // Auto-complete if remaining time has already reached zero
      if (session.remainingTime <= 0) {
        const courseForLog = await Course.findByPk(id, { attributes: ['id', 'title', 'duration'] });
        const requiredSeconds = (courseForLog?.duration || 0) * 60;
        await session.update({ status: 'completed', endTime: new Date(), remainingTime: 0, duration: requiredSeconds });
        const [progressRecord] = await CourseProgress.findOrCreate({
          where: { courseId: id, userId: userId },
          defaults: { progress: 0, status: 'in_progress', lastMilestone: 0 }
        });
        const wasFirstCompletion = progressRecord.status !== 'completed';
        if (wasFirstCompletion) {
          await progressRecord.update({
            progress: 100,
            status: 'completed',
            lastMilestone: 100,
            completedAt: new Date()
          });
        }
        await logDataModification(
          req,
          'COURSE_COMPLETE',
          'COURSE',
          id,
          courseForLog?.title || '未知课程',
          {
            newValue: {
              sessionId: session.id,
              remainingTime: 0,
              completionMethod: 'auto_resumeSession'
            },
          }
        );
        if (wasFirstCompletion) {
          try {
            await pointService.earnPointsForCourseCompletion(userId, id, courseForLog?.title || '未知课程');
          } catch (pointError) {
            console.error('Failed to award points for auto-completed course (resumeSession):', pointError);
          }
        }
        return res.status(200).json({
          message: 'Session already completed',
          session: {
            ...session.toJSON(),
            status: 'completed',
            remainingTime: 0
          }
        });
      }

      if (session.status !== 'paused') {
        return res.status(400).json({ message: 'Session is not paused' });
      }

      const now = new Date();
      await session.update({
        status: 'counting_down',
        pausedAt: null,
        lastResumedAt: now
      });

      return res.status(200).json({
        message: 'Session resumed',
        session: {
          remainingTime: session.remainingTime,
          windowDeadlineAt: session.windowDeadlineAt,
          status: 'counting_down',
          lastResumedAt: now
        }
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to resume session', error: error.message });
    }
  }

  // Expire countdown session (window timeout)
  async expireSession(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const { sessionId } = req.body;
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const session = await CourseSession.findOne({
        where: { id: sessionId, userId: userId, courseId: id }
      });

      if (!session) {
        return res.status(404).json({ message: 'Session not found' });
      }

      await session.update({
        status: 'expired',
        endTime: new Date()
      });

      return res.status(200).json({ message: 'Session expired' });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to expire session', error: error.message });
    }
  }

  // Get active countdown session for a course
  async getActiveSession(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const session = await CourseSession.findOne({
        where: {
          courseId: id,
          userId: userId,
          status: { [Op.in]: ['counting_down', 'paused'] }
        },
        order: [['startTime', 'DESC']]
      });

      if (!session) {
        return res.status(200).json({ session: null });
      }

      // Check if window has expired
      if (new Date() > session.windowDeadlineAt) {
        await session.update({ status: 'expired', endTime: new Date() });
        return res.status(200).json({ session: null, expired: true });
      }

      // If session is counting_down, calculate actual remaining time based on lastResumedAt
      let actualRemainingTime = session.remainingTime;
      if (session.status === 'counting_down' && session.lastResumedAt) {
        const elapsedSeconds = Math.floor((Date.now() - session.lastResumedAt.getTime()) / 1000);
        actualRemainingTime = Math.max(0, session.remainingTime - elapsedSeconds);
        if (actualRemainingTime === 0) {
          // Auto-complete: remaining time has naturally reached zero
          const courseForLog = await Course.findByPk(id, { attributes: ['id', 'title', 'duration'] });
          const requiredSeconds = (courseForLog?.duration || 0) * 60;

          await session.update({
            status: 'completed',
            endTime: new Date(),
            remainingTime: 0,
            duration: requiredSeconds
          });
          const [progressRecord] = await CourseProgress.findOrCreate({
            where: { courseId: id, userId: userId },
            defaults: { progress: 0, status: 'in_progress', lastMilestone: 0 }
          });
          const progressWasFirstCompletion = progressRecord.status !== 'completed';
          if (progressWasFirstCompletion) {
            await progressRecord.update({
              progress: 100,
              status: 'completed',
              lastMilestone: 100,
              completedAt: new Date()
            });
          }
          await logDataModification(
            req,
            'COURSE_COMPLETE',
            'COURSE',
            id,
            courseForLog?.title || '未知课程',
            {
              newValue: {
                sessionId: session.id,
                remainingTime: 0,
                completionMethod: 'auto_getActiveSession'
              },
            }
          );

          if (progressWasFirstCompletion) {
            try {
              await pointService.earnPointsForCourseCompletion(userId, id, courseForLog?.title || '未知课程');
            } catch (pointError) {
              console.error('Failed to award points for auto-completed course:', pointError);
            }
          }

          return res.status(200).json({
            session: {
              ...session.toJSON(),
              status: 'completed',
              remainingTime: 0
            }
          });
        }
        // Update the stored remainingTime and reset lastResumedAt to prevent compounding
        await session.update({ remainingTime: actualRemainingTime, lastResumedAt: new Date() });
      }

      return res.status(200).json({
        session: {
          ...session.toJSON(),
          remainingTime: actualRemainingTime
        }
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get active session', error: error.message });
    }
  }

  // Real-time progress reporting based on actual learning duration
  async reportProgress(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const { duration, progress } = req.body;
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      // Check if course exists
      const course = await Course.findByPk(id);
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }

      let progressPercentage: number;
      let totalDuration: number | undefined;

      if (typeof progress === 'number') {
        if (progress < 0 || progress > 100) {
          return res.status(400).json({ message: 'Progress must be between 0 and 100' });
        }
        progressPercentage = Math.min(Math.round(progress), 100);
        const requiredDurationInSeconds = (course.duration || 0) * 60;
        totalDuration = requiredDurationInSeconds > 0
          ? Math.round((progressPercentage / 100) * requiredDurationInSeconds)
          : 0;
      } else if (typeof duration === 'number') {
        if (duration < 0) {
          return res.status(400).json({ message: 'Duration must be a positive number' });
        }

        // Calculate total learning time for this course
        const totalDurationResult = await CourseSession.sum('duration', {
          where: {
            courseId: id,
            userId: userId
          }
        });

        // Include the current session duration in the total
        totalDuration = (totalDurationResult || 0) + duration;

        // Calculate progress percentage based on course duration (required learning time)
        // Convert course duration from minutes to seconds
        const requiredDurationInSeconds = (course.duration || 0) * 60;
        progressPercentage = 0;

        if (requiredDurationInSeconds > 0) {
          progressPercentage = Math.round((totalDuration / requiredDurationInSeconds) * 100);
        }

        // Ensure progress doesn't exceed 100%
        progressPercentage = Math.min(progressPercentage, 100);
      } else {
        return res.status(400).json({ message: 'Must provide either duration or progress' });
      }
      
      // reportProgress 仅用于记录学习进度里程碑，不触发课程完成状态变更和积分发放。
      // 课程完成及积分发放统一由 finishLearning / getActiveSession 自动完成 / cronJobs 定时任务处理。
      const [progressRecord] = await CourseProgress.findOrCreate({
        where: { courseId: id, userId: userId },
        defaults: { progress: 0, status: 'in_progress', lastMilestone: 0 }
      });

      await progressRecord.update({
        progress: progressPercentage,
        lastMilestone: progressPercentage,
        status: progressRecord.status === 'completed' ? 'completed' : 'in_progress'
      });

      return res.status(200).json({
        message: `Progress updated to ${progressPercentage}%`,
        progress: {
          current: progressPercentage,
          status: progressRecord.status,
          lastMilestone: progressPercentage,
          totalDuration: totalDuration
        }
      });
    } catch (error: any) {
      console.error('Error in reportProgress:', error);
      res.status(500).json({ message: 'Failed to report progress', error: error.message });
    }
  }

  // Finish learning session (countdown mode - auto complete when remainingTime reaches 0)
  async finishLearning(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const { sessionId } = req.body;
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const course = await Course.findByPk(id);
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }

      const session = await CourseSession.findOne({
        where: { id: sessionId, userId: userId, courseId: id }
      });

      if (!session) {
        return res.status(404).json({ message: 'Session not found' });
      }

      // Update session to completed
      const requiredSeconds = (course.duration || 0) * 60;
      await session.update({
        status: 'completed',
        endTime: new Date(),
        remainingTime: 0,
        duration: requiredSeconds
      });

      // 原子性更新 course_progress：只有当前不是 completed 时才更新。
      // 利用数据库唯一约束防止重复记录，利用 WHERE 条件保证只有首次完成才触发积分。
      const [progressAffected] = await CourseProgress.update(
        {
          progress: 100,
          status: 'completed',
          lastMilestone: 100,
          completedAt: new Date()
        },
        {
          where: {
            courseId: id,
            userId: userId,
            status: { [Op.ne]: 'completed' }
          }
        }
      );

      const isFirstCompletion = progressAffected > 0;

      // 原子性更新 user_course_records：只有当前不是 finished 时才更新
      await UserCourseRecord.findOrCreate({
        where: { user_id: userId, course_id: id },
        defaults: {
          total_duration: (course.duration || 0) * 60,
          finished_duration: (course.duration || 0) * 60,
          is_finished: true,
          last_play_time: new Date(),
        }
      });

      await UserCourseRecord.update(
        {
          is_finished: true,
          finished_duration: (course.duration || 0) * 60,
          last_play_time: new Date(),
        },
        {
          where: {
            user_id: userId,
            course_id: id,
            is_finished: false
          }
        }
      );

      if (isFirstCompletion) {
        try {
          await pointService.earnPointsForCourseCompletion(userId, id, course.title);
        } catch (pointError) {
          console.error('Failed to award points for course completion:', pointError);
        }

        await logDataModification(
          req,
          'COURSE_COMPLETE',
          'COURSE',
          course.id,
          course.title,
          {
            newValue: {
              sessionId: session.id,
              remainingTime: 0,
              completionMethod: 'manual_finishLearning'
            },
          }
        );

        // 课程完成通知功能暂未实现
        // try {
        //   await notificationService.createCourseCompletionNotification(
        //     userId,
        //     course.id,
        //     course.title
        //   );
        // } catch (notificationError) {
        //   console.error('Failed to create completion notification:', notificationError);
        // }
      }

      return res.status(200).json({
        message: 'Course completed successfully',
        session: {
          id: session.id,
          startTime: session.startTime,
          endTime: session.endTime,
          remainingTime: 0,
          status: 'completed'
        },
        courseCompleted: true
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to finish learning session', error: error.message });
    }
  }

  // Get user's learning records
  async getUserLearningRecords(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      
      // Get all user's course records with course details
      const records = await UserCourseRecord.findAll({
        where: {
          user_id: userId
        },
        include: [{
          model: Course,
          as: 'course',
          include: [activeFilesInclude]
        }],
        order: [['last_play_time', 'DESC']]
      });
      
      // Process records to include files array
      const processedRecords = records.map(record => {
        return record.toJSON();
      });
      
      return res.status(200).json(processedRecords);
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get learning records', error: error.message });
    }
  }

  async updateCourse(req: AuthRequest, res: Response) {
    try {
      const { fileIds, isDownloadable, ...courseData } = req.body;

      // Keep the course title and the KS folder name in sync: KS trims names.
      if (typeof courseData.title === 'string') {
        courseData.title = courseData.title.trim();
      }

      // Get the original course before update to check status change
      const originalCourse = await Course.findByPk(req.params.id);
      if (!originalCourse) {
        return res.status(404).json({ message: 'Course not found' });
      }
      const originalStatus = originalCourse.status;

      // Validate expiry date when publishing a course or updating expiry date
      // If course status is set to 'published' and expiry date is in the past,
      // guide admin to set a future date
      if (courseData.expiryDate) {
        const expiryDate = new Date(courseData.expiryDate);
        const now = new Date();

        // Check if we're publishing the course or if expiry date is being updated
        if ((courseData.status === 'published' || courseData.status === undefined) && expiryDate <= now) {
          return res.status(400).json({
            message: '发布失败：课程到期日期已过，请将到期日期修改为未来时间后再发布。'
          });
        }
      }

      // Validate course duration
      if (courseData.duration && courseData.duration < 2) {
        return res.status(400).json({
          message: '更新失败：课程要求学习时长不能少于2分钟。'
        });
      }

      // Update course with basic data
      const [updated] = await Course.update(courseData, {
        where: { id: req.params.id }
      });

      if (updated) {
        // Get the updated course
        let course = await Course.findByPk(req.params.id);
        if (!course) {
          return res.status(404).json({ message: 'Course not found' });
        }

        // 1. 确定课程对应的 KS 文件夹
        //    - 先按（trim 后的）课程名查找，可自动修复历史标题带尾随空格的数据；
        //    - 没有同名文件夹时复用数据库中已有的 ksFolderId；
        //    - 只有都拿不到时才创建新文件夹。
        const effectiveTitle = (course!.title || '').trim();
        const trainingCoursePathPartId = knowledgeStackService.getTrainingCoursePathPartId();

        let finalKsFolderId: string | null =
          course!.ksFolderId && course!.ksFolderId !== trainingCoursePathPartId
            ? course!.ksFolderId
            : null;

        console.log(`Searching for existing KnowledgeStack folder for course: ${effectiveTitle}`);
        const folderByName = await knowledgeStackService.findFolderByName(
          effectiveTitle,
          trainingCoursePathPartId
        );

        if (folderByName?.path_part_id) {
          finalKsFolderId = folderByName.path_part_id;
          console.log(`Found existing folder for course "${effectiveTitle}": ${finalKsFolderId}`);
        } else if (finalKsFolderId) {
          const isValid = await knowledgeStackService.folderExists(finalKsFolderId);
          if (!isValid) {
            console.log(`Existing KS folder ID ${finalKsFolderId} is invalid, will resolve/create again`);
            finalKsFolderId = null;
          }
        }

        if (!finalKsFolderId) {
          console.log(`Course has no valid KS folder, resolving/creating one for: ${effectiveTitle}`);
          finalKsFolderId = await knowledgeStackService.findOrCreateCourseFolder(
            effectiveTitle,
            trainingCoursePathPartId
          );
          console.log(`KnowledgeStack folder result: ${finalKsFolderId}`);
        }

        if (finalKsFolderId && course!.ksFolderId !== finalKsFolderId) {
          console.log(`Updating course ksFolderId from ${course!.ksFolderId} to ${finalKsFolderId}`);
          course!.ksFolderId = finalKsFolderId;
          await course!.save();
          course = await Course.findByPk(req.params.id);
        }

        // 如果课程标题发生变化，同步更新KS文件夹名称
        if (finalKsFolderId && effectiveTitle !== (originalCourse.title || '').trim()) {
          console.log(`Course title changed from "${originalCourse.title}" to "${effectiveTitle}", updating KS folder name...`);
          const updateResult = await knowledgeStackService.updateFolderName(finalKsFolderId, effectiveTitle);
          if (updateResult) {
            console.log(`Successfully updated KS folder name to: ${effectiveTitle}`);
          } else {
            console.error(`Failed to update KS folder name for folder: ${finalKsFolderId}`);
          }
        }

        let filesToProcess: any[] = [];

        // fileIds 显式传入时（包括空数组）重建文件关联：
        // 删除课程的最后一个资源后前端会传 []，此时必须解除所有关联，
        // 否则已删除的文件仍会挂在课程下（旧逻辑在这种情况下直接跳过）。
        if (Array.isArray(fileIds)) {
          // Limit to 10 files as requested
          const limitedFileIds = fileIds.slice(0, 10);

          // Remove existing file associations
          await File.update(
            { courseId: null },
            { where: { courseId: req.params.id } }
          );

          // Update new file associations and collect files to process
          for (const fileId of limitedFileIds) {
            const file = await File.findByPk(fileId);
            if (file) {
              // Update file's course association and isDownloadable property if provided
              await file.update({
                courseId: req.params.id,
                ...(isDownloadable !== undefined && { isDownloadable })
              });
              filesToProcess.push(file);
            }
          }
        } else {
          // If no fileIds provided, get all existing files associated with the course
          filesToProcess = await File.findAll({
            where: { courseId: req.params.id }
          });

          // Update isDownloadable property for existing files if provided
          if (isDownloadable !== undefined && filesToProcess.length > 0) {
            await File.update(
              { isDownloadable },
              { where: { courseId: req.params.id } }
            );
            // Refresh files with updated isDownloadable property
            filesToProcess = await File.findAll({
              where: { courseId: req.params.id }
            });
          }
        }

        // 优化：只处理需要上传到KS的文件（没有ksDocumentId的新文件）
        const filesToUpload = filesToProcess.filter(file => !file.ksDocumentId);

        if (filesToUpload.length > 0) {
          console.log(`Found ${filesToUpload.length} files need to be uploaded to KnowledgeStack`);

          // Process files that need to be uploaded to KnowledgeStack
          for (const file of filesToUpload) {
            try {
              // Check if file path exists in the file object
              if (file.path) {
                // Get absolute file path
                const uploadsDir = path.resolve(__dirname, '../../uploads');
                const absoluteFilePath = path.join(uploadsDir, file.path);

                // Check if file exists
                if (fs.existsSync(absoluteFilePath)) {
                  // Read file content
                  const fileBuffer = fs.readFileSync(absoluteFilePath);

                  // Upload to KnowledgeStack only if finalKsFolderId exists
                  if (finalKsFolderId) {
                    const jobId = await knowledgeStackService.uploadDocument(
                      fileBuffer,
                      file.originalName,
                      finalKsFolderId
                    );

                    if (jobId) {
                      console.log(`File uploaded to KnowledgeStack with job ID: ${jobId}`);
                      console.log(`KnowledgeStack upload is asynchronous, will not wait for completion`);
                      // Update file record with KS document ID
                      await file.update({
                        ksDocumentId: jobId,
                        ksFolderId: finalKsFolderId
                      });
                      console.log(`Updated file ${file.id} with KS document ID: ${jobId}`);
                    } else {
                      console.error(`Failed to get jobId from KnowledgeStack upload for file ${file.id}`);
                    }
                  } else {
                    console.error(`No finalKsFolderId available for file ${file.id}`);
                  }
                } else {
                  console.warn(`File not found at path: ${absoluteFilePath}`);
                }
              } else {
                console.warn(`File path not found for file: ${file.id}`);
              }
            } catch (error) {
              console.error(`Error uploading file to KnowledgeStack: ${error}`);
              // Continue execution even if KS upload fails
            }
          }
        } else {
          console.log(`No new files need to be uploaded to KnowledgeStack`);
        }
        
        const updatedCourse = await Course.findByPk(req.params.id, {
          include: [activeFilesInclude]
        });

        if (updatedCourse) {
          const courseData = updatedCourse.toJSON();

          // Send notification only when course is first published (status changed from non-published to published)
          // This prevents notifications for updates to already published courses
          if (courseData.status === 'published' && originalStatus !== 'published') {
            try {
              await notificationService.sendNewCourseNotification(updatedCourse.id);
            } catch (notificationError) {
              console.error('Error sending course notifications:', notificationError);
              // Continue execution even if notification fails
            }
          }

          let operationType: 'COURSE_UPDATE' | 'COURSE_PUBLISH' | 'COURSE_UNPUBLISH' = 'COURSE_UPDATE';
          if (originalStatus !== 'published' && courseData.status === 'published') {
            operationType = 'COURSE_PUBLISH';
          } else if (originalStatus === 'published' && courseData.status !== 'published') {
            operationType = 'COURSE_UNPUBLISH';
          }

          await logDataModification(
            req,
            operationType,
            'COURSE',
            updatedCourse.id,
            updatedCourse.title,
            {
              oldValue: { status: originalStatus },
              newValue: courseData,
            }
          );

          res.status(200).json({ message: 'Course updated successfully', course: courseData });
        } else {
          res.status(404).json({ message: 'Course not found' });
        }
      } else {
        res.status(404).json({ message: 'Course not found' });
      }
    } catch (error: any) {
      res.status(400).json({ message: 'Course update failed', error: error.message });
    }
  }

  async deleteCourse(req: AuthRequest, res: Response) {
    try {
      const courseId = req.params.id;
      const userId = req.user?.id;
      const userRole = req.user?.role;
      
      // Check if course exists and if user has permission
      const course = await Course.findByPk(courseId);
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }
      
      // Check if user is admin or course owner
      const isAdmin = userRole === 'ADMIN' || userRole === 'ENTERPRISE_ADMIN';
      const isOwner = course.ownerId === userId || course.author === req.user?.name;

      if (!isAdmin && !isOwner) {
        return res.status(403).json({ message: 'Insufficient permissions' });
      }

      const oldValue = course.toJSON();

      let deletedCourseSnapshot: Course | null = null;

      // Use transaction to ensure data integrity
      await sequelize.transaction(async (transaction) => {
        // Step 1: Get all exams associated with the course
        const exams = await Exam.findAll({
          where: { courseId: courseId },
          attributes: ['id'],
          transaction
        });
        
        const examIds = exams.map(exam => exam.id);
        console.log('Found associated exams with ids:', examIds);
        
        // Step 2: Delete questions associated with the exams
        if (examIds.length > 0) {
          await Question.destroy({
            where: { examId: { [Op.in]: examIds } },
            transaction
          });
          console.log('Deleted questions associated with exams');
        }
        
        // Step 3: Delete exam results associated with the exams
        if (examIds.length > 0) {
          await ExamResult.destroy({
            where: { examId: { [Op.in]: examIds } },
            transaction
          });
          console.log('Deleted exam results associated with exams');
        }
        
        // Step 4: Delete exams associated with the course
        if (examIds.length > 0) {
          await Exam.destroy({
            where: { id: { [Op.in]: examIds } },
            transaction
          });
          console.log('Deleted exams associated with course');
        }
        
        // Step 5: Delete course sessions
        await CourseSession.destroy({
          where: { courseId: courseId },
          transaction
        });
        console.log('Deleted course sessions');
        
        // Step 6: Delete course progress records
        await CourseProgress.destroy({
          where: { courseId: courseId },
          transaction
        });
        console.log('Deleted course progress records');
        
        // Step 7: Delete user course records
        await UserCourseRecord.destroy({
          where: { course_id: courseId },
          transaction
        });
        console.log('Deleted user course records');
        
        // Step 8: Delete communication posts (comments) associated with the course
        await CommunicationPost.destroy({
          where: { 
            target_id: courseId,
            type: 'COURSE'
          },
          transaction
        });
        console.log('Deleted communication posts associated with course');
        
        // Step 9: Get course details with all associated files
        const courseForDeletion = await Course.findByPk(courseId, {
          include: [{ model: File, as: 'files' }],
          transaction
        });

        if (!courseForDeletion) {
          return;
        }

        // Step 10: Delete course tag associations and recalculate tag usage counts
        await deleteCourseTagAssociations(courseId, transaction);

        // Step 11: Delete course
        const deleted = await Course.destroy({
          where: { id: courseId },
          transaction
        });

        if (deleted) {
          deletedCourseSnapshot = courseForDeletion;
        }
      });

      if (!deletedCourseSnapshot) {
        return res.status(404).json({ message: 'Course not found' });
      }

      // KnowledgeStack cleanup is slow external I/O. Run it after the database
      // transaction commits so deleting a course never blocks on KS availability.
      scheduleKnowledgeStackCleanup(deletedCourseSnapshot);

      await logDataModification(
        req,
        'COURSE_DELETE',
        'COURSE',
        courseId,
        oldValue.title,
        {
          oldValue,
        }
      );

      res.status(200).json({ message: '课程删除成功，知识库资源正在后台清理' });
    } catch (error: any) {
      console.error('Failed to delete course:', error);
      res.status(500).json({ message: 'Failed to delete course', error: error.message });
    }
  }

  async deleteCoursesBulk(req: AuthRequest, res: Response) {
    try {
      // Get ids from query parameters
      let ids = req.query.ids;
      
      // Convert ids to array
      if (typeof ids === 'string') {
        ids = ids.split(',');
      } else if (!Array.isArray(ids)) {
        return res.status(400).json({ message: 'Invalid request: ids must be a comma-separated string or array' });
      }
      
      if (ids.length === 0) {
        return res.status(400).json({ message: 'Invalid request: ids must be a non-empty array' });
      }
      
      // Process each course for deletion
      let deletionResults: any[] = [];
      const userId = req.user?.id;
      const userRole = req.user?.role;
      const isAdmin = userRole === 'ADMIN' || userRole === 'ENTERPRISE_ADMIN';
      
      for (const courseId of ids) {
        try {
          // Check if course exists and if user has permission
          const course = await Course.findByPk(courseId as string);
          if (!course) {
            deletionResults.push({
              courseId: courseId,
              status: 'failed',
              message: 'Course not found'
            });
            continue;
          }
          
          // Check if user is admin or course owner
          const isOwner = course.author === req.user?.name;
          
          if (!isAdmin && !isOwner) {
            deletionResults.push({
              courseId: courseId,
              status: 'failed',
              message: 'Insufficient permissions'
            });
            continue;
          }
          
          let courseForCleanup: Course | null = null;

          // Use transaction for each course deletion to ensure data integrity
          await sequelize.transaction(async (transaction) => {
            // Step 1: Get all exams associated with the course
            const exams = await Exam.findAll({
              where: { courseId: courseId },
              attributes: ['id'],
              transaction
            });
            
            const examIds = exams.map(exam => exam.id);
            console.log(`Found associated exams with ids: ${examIds} for course ${courseId}`);
            
            // Step 2: Delete questions associated with the exams
            if (examIds.length > 0) {
              await Question.destroy({
                where: { examId: { [Op.in]: examIds } },
                transaction
              });
              console.log(`Deleted questions associated with exams for course ${courseId}`);
            }
            
            // Step 3: Delete exam results associated with the exams
            if (examIds.length > 0) {
              await ExamResult.destroy({
                where: { examId: { [Op.in]: examIds } },
                transaction
              });
              console.log(`Deleted exam results associated with exams for course ${courseId}`);
            }
            
            // Step 4: Delete exams associated with the course
            if (examIds.length > 0) {
              await Exam.destroy({
                where: { id: { [Op.in]: examIds } },
                transaction
              });
              console.log(`Deleted exams associated with course ${courseId}`);
            }
            
            // Step 5: Delete course sessions
            await CourseSession.destroy({
              where: { courseId: courseId },
              transaction
            });
            console.log(`Deleted course sessions for course ${courseId}`);
            
            // Step 6: Delete course progress records
            await CourseProgress.destroy({
              where: { courseId: courseId },
              transaction
            });
            console.log(`Deleted course progress records for course ${courseId}`);
            
            // Step 7: Delete user course records
            await UserCourseRecord.destroy({
              where: { course_id: courseId },
              transaction
            });
            console.log(`Deleted user course records for course ${courseId}`);
            
            // Step 8: Delete communication posts (comments) associated with the course
            await CommunicationPost.destroy({
              where: { 
                target_id: courseId,
                type: 'COURSE'
              },
              transaction
            });
            console.log(`Deleted communication posts for course ${courseId}`);
            
            // Step 9: Get course details with all associated files
            const course = await Course.findByPk(courseId as string, {
              include: [{ model: File, as: 'files' }],
              transaction
            });

            if (!course) {
              deletionResults.push({
                courseId: courseId,
                status: 'failed',
                message: 'Course not found'
              });
              return;
            }

            // Step 10: Delete course tag associations and recalculate usage counts
            await deleteCourseTagAssociations(courseId as string, transaction);

            // Step 11: Delete course
            const deleted = await Course.destroy({
              where: { id: courseId },
              transaction
            });

            if (deleted) {
              courseForCleanup = course;
              deletionResults.push({
                courseId: courseId,
                status: 'success',
                message: 'Course deleted successfully'
              });
            } else {
              deletionResults.push({
                courseId: courseId,
                status: 'failed',
                message: 'Course not found'
              });
            }
          });

          if (courseForCleanup) {
            scheduleKnowledgeStackCleanup(courseForCleanup);
          }
        } catch (error: any) {
          console.error(`Failed to delete course ${courseId}:`, error);
          deletionResults.push({
            courseId: courseId,
            status: 'failed',
            message: `Failed to delete course: ${error.message}`
          });
        }
      }
      
      // Return combined results
      res.status(200).json({
        message: `Bulk deletion completed. Processed ${ids.length} courses.`,
        results: deletionResults
      });
    } catch (error: any) {
      console.error('Failed to process bulk deletion:', error);
      res.status(500).json({ message: 'Failed to process bulk deletion', error: error.message });
    }
  }

  async getCourseStats(req: AuthRequest, res: Response) {
    try {
      // Get total number of courses
      const totalCourses = await Course.count();
      
      // Get number of courses by status
      const coursesByStatus = await Course.findAll({
        attributes: ['status', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
        group: ['status']
      });
      
      // Get number of courses by type
      const coursesByType = await Course.findAll({
        attributes: ['type', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
        group: ['type']
      });
      
      // Get most popular courses (based on user records)
      const popularCourses = await UserCourseRecord.findAll({
        attributes: ['course_id', [sequelize.fn('COUNT', sequelize.col('user_id')), 'enrollmentCount']],
        group: ['course_id'],
        order: [[sequelize.fn('COUNT', sequelize.col('user_id')), 'DESC']],
        limit: 5,
        include: [{
          model: Course,
          as: 'course',
          attributes: ['id', 'title', 'type']
        }]
      });
      
      // Get course completion rates
      const totalEnrollments = await UserCourseRecord.count();
      const completedCourses = await UserCourseRecord.count({
        where: { is_finished: true }
      });
      
      const completionRate = totalEnrollments > 0 ? Math.round((completedCourses / totalEnrollments) * 100) : 0;
      
      return res.status(200).json({
        totalCourses,
        coursesByStatus,
        coursesByType,
        popularCourses,
        completionRate
      });
    } catch (error: any) {
      console.error('Error getting course stats:', error);
      res.status(500).json({ message: 'Failed to get course stats', error: error.message });
    }
  }

  // Get single course statistics
  async getCourseStatistics(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const userId = req.user?.id;
      const userRole = req.user?.role;
      
      // Log user info for debugging
      console.log('req.user:', req.user);
      
      // Check if course exists and if user has permission
      const course = await Course.findByPk(id);
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }
      
      // Log course info for debugging
      console.log('course:', { id: course.id, author: course.author });
      
      // Check if user is admin or course owner
      const isAdmin = userRole === 'ADMIN' || userRole === 'ENTERPRISE_ADMIN';
      const isOwner = course.author === req.user?.name;
      
      // Log permission check details for debugging
      console.log('Permission check details:', {
        isAdmin,
        isOwner,
        userRole,
        userName: req.user?.name,
        courseAuthor: course.author,
        userId,
        courseId: id
      });
      
      // For debugging purposes, let's temporarily bypass the permission check
      // This will allow any authenticated user to access the course statistics
      const isAuthenticated = !!req.user;
      
      if (!isAuthenticated) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      
      // Get target departments and calculate total participants
      const targetDepartments = course.targetDepartments || [];
      const isUniversal = targetDepartments.includes('通用') || targetDepartments.length === 0;

      const userWhere: any = {
        status: 'active',
        isFrozen: false
      };
      if (!isUniversal) {
        userWhere.department = { [Op.in]: targetDepartments };
      }
      const totalEnrollments = await User.count({ where: userWhere });

      // Get completed enrollments from CourseProgress table
      const completedEnrollments = await CourseProgress.count({
        where: {
          course_id: id,
          status: 'completed'
        }
      });
      
      // Get course progress distribution
      const progressDistribution = await CourseProgress.findAll({
        where: { course_id: id },
        attributes: [
          'progress',
          [sequelize.fn('COUNT', sequelize.col('user_id')), 'count']
        ],
        group: ['progress']
      });
      
      // Get average progress for this course
      const averageProgressResult = await CourseProgress.findOne({
        where: { course_id: id },
        attributes: [[sequelize.fn('AVG', sequelize.col('progress')), 'averageProgress']]
      });
      const averageProgress = averageProgressResult ? Math.round(Number(averageProgressResult.getDataValue('averageProgress'))) : 0;
      
      // Get completion rate
      const completionRate = totalEnrollments > 0 ? Math.round((completedEnrollments / totalEnrollments) * 100) : 0;
      
      return res.status(200).json({
        totalEnrollments,
        completedEnrollments,
        completionRate,
        averageProgress,
        progressDistribution
      });
    } catch (error: any) {
      console.error('Error getting course statistics:', error);
      res.status(500).json({ message: 'Failed to get course statistics', error: error.message });
    }
  }

  async getUserCourseProgress(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const userId = req.user?.id;
      
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      
      // Check if course exists
      const course = await Course.findByPk(id);
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }
      
      // Get user's progress from CourseProgress table
      const progress = await CourseProgress.findOne({
        where: {
          courseId: id,
          userId: userId
        }
      });
      
      // Return progress data in the format expected by frontend
      return res.status(200).json({
        progress: progress ? {
          status: progress.status,
          current: progress.progress
        } : {
          status: 'in_progress',
          current: 0
        }
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get course progress', error: error.message });
    }
  }

  // Get course participants with filtering and pagination
  async getCourseParticipants(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const { department, page = 1, limit = 15 } = req.query;
      const userId = req.user?.id;
      const userRole = req.user?.role;

      // Check if course exists and if user has permission
      const course = await Course.findByPk(id);
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }

      const isAdmin = userRole === 'ADMIN' || userRole === 'ENTERPRISE_ADMIN';
      const isOwner = course.author === req.user?.name;

      const isAuthenticated = !!req.user;
      if (!isAuthenticated) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      const targetDepartments = course.targetDepartments || [];
      const isUniversal = targetDepartments.includes('通用') || targetDepartments.length === 0;

      // 1. 查询目标部门下的所有活跃用户
      const userWhere: any = {
        status: 'active',
        isFrozen: false
      };
      if (!isUniversal) {
        userWhere.department = { [Op.in]: targetDepartments };
      }
      if (department && department !== 'All') {
        userWhere.department = department;
      }

      const allTargetUsers = await User.findAll({
        where: userWhere,
        attributes: ['id', 'name', 'email', 'department', 'loginId', 'role', 'avatar', 'createdAt'],
        order: [['department', 'ASC'], ['name', 'ASC']]
      });

      const userIds = allTargetUsers.map(u => u.id);

      // 2. 查询这些用户的 CourseProgress
      const progressMap = new Map<string, any>();
      if (userIds.length > 0) {
        const progresses = await CourseProgress.findAll({
          where: { courseId: id, userId: { [Op.in]: userIds } }
        });
        for (const p of progresses) {
          progressMap.set(p.userId, p);
        }
      }

      // 3. 查询这些用户的最新 CourseSession
      const sessionMap = new Map<string, any>();
      if (userIds.length > 0) {
        const sessions = await CourseSession.findAll({
          where: {
            courseId: id,
            userId: { [Op.in]: userIds },
            status: { [Op.in]: ['completed', 'counting_down', 'paused'] }
          },
          order: [['startTime', 'DESC']]
        });
        for (const s of sessions) {
          if (!sessionMap.has(s.userId)) {
            sessionMap.set(s.userId, s);
          }
        }
      }

      // 4. 组装数据
      const rows = allTargetUsers.map(user => {
        const progress = progressMap.get(user.id);
        const session = sessionMap.get(user.id);

        let status: string;
        let lastPlayTime: Date | null = null;

        if (progress) {
          if (progress.status === 'completed') {
            status = 'completed';
            lastPlayTime = progress.completedAt;
          } else {
            status = 'in_progress';
            lastPlayTime = session?.pausedAt || session?.startTime || progress.updatedAt || null;
          }
        } else if (session) {
          if (session.status === 'completed') {
            status = 'completed';
            lastPlayTime = session.endTime || session.startTime || null;
          } else {
            status = 'in_progress';
            lastPlayTime = session.pausedAt || session.startTime || null;
          }
        } else {
          status = 'not_started';
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          department: user.department,
          loginId: user.loginId,
          role: user.role,
          avatar: user.avatar,
          isFinished: status === 'completed',
          lastPlayTime,
          progress: status === 'completed' ? 100 : 0,
          progressStatus: status,
          remainingTime: session?.remainingTime ?? null,
          windowDeadlineAt: session?.windowDeadlineAt ?? null,
          sessionStatus: session?.status ?? null
        };
      });

      // 5. 按操作时间倒序排序（有操作时间的优先，未开始排最后）
      rows.sort((a, b) => {
        const timeA = a.lastPlayTime ? new Date(a.lastPlayTime).getTime() : 0;
        const timeB = b.lastPlayTime ? new Date(b.lastPlayTime).getTime() : 0;
        return timeB - timeA;
      });

      // 6. 手动分页
      const total = rows.length;
      const offset = (Number(page) - 1) * Number(limit);
      const paginatedRows = rows.slice(offset, offset + Number(limit));

      return res.status(200).json({
        participants: paginatedRows,
        total,
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(total / Number(limit))
      });
    } catch (error: any) {
      console.error('Error getting course participants:', error);
      res.status(500).json({ message: 'Failed to get course participants', error: error.message });
    }
  }

  async setCourseExpiryStatus() {
    try {
      console.log('Running expired courses check...');

      // Get current time
      const now = new Date();

      // Update courses with expiry date in the past to expired status
      const [updatedCount] = await Course.update(
        {
          status: 'expired',
          updatedAt: now
        },
        {
          where: {
            status: { [Op.ne]: 'expired' },
            expiryDate: { [Op.lt]: now }
          }
        }
      );

      console.log(`Updated ${updatedCount} courses to expired status`);
      return updatedCount;
    } catch (error: any) {
      console.error('Error setting course expiry status:', error);
      return 0;
    }
  }

  /**
   * 上传课程封面图片
   */
  async uploadCourseThumbnail(req: AuthRequest, res: Response): Promise<void> {
    try {
      // 检查用户是否已认证
      if (!req.user) {
        res.status(401).json({ success: false, error: '请先登录' });
        return;
      }

      if (!req.file) {
        res.status(400).json({ success: false, error: '请选择要上传的图片' });
        return;
      }

      // 验证图片
      const validation = CourseImageService.validateImage(req.file);
      if (!validation.valid) {
        res.status(400).json({ success: false, error: validation.error });
        return;
      }

      // 处理图片
      const processedImage = await CourseImageService.processImage(req.file);

      res.json({
        success: true,
        data: {
          imageUrl: processedImage.original,
          thumbnailUrl: processedImage.thumbnail,
          filename: processedImage.filename
        }
      });
    } catch (error) {
      console.error('Failed to upload course thumbnail:', error);
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * AI生成课程封面图片
   */
  async generateCourseThumbnail(req: AuthRequest, res: Response): Promise<void> {
    try {
      // 检查用户是否已认证
      if (!req.user) {
        res.status(401).json({ success: false, error: '请先登录' });
        return;
      }

      const { prompt, negativePrompt } = req.body;

      if (!prompt || prompt.trim() === '') {
        res.status(400).json({ success: false, error: '请输入提示词' });
        return;
      }

      // 调用阿里云百炼API生成图片
      const apiKey = process.env.ALIYUN_API_KEY;
      if (!apiKey) {
        res.status(500).json({ success: false, error: '未配置 ALIYUN_API_KEY，无法使用 AI 生成封面' });
        return;
      }
      // 可通过 ALIYUN_IMAGE_MODEL 切换图像模型，默认 qwen-image-max
      const imageModel = process.env.ALIYUN_IMAGE_MODEL || 'qwen-image-max';
      const apiUrl = 'https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation';

      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: imageModel,
          input: {
            messages: [
              {
                role: 'user',
                content: [
                  {
                    text: prompt
                  }
                ]
              }
            ]
          },
          parameters: {
            negative_prompt: negativePrompt || '低分辨率，低画质，肢体畸形，手指畸形，画面过饱和，蜡像感，人脸无细节，过度光滑，画面具有AI感。构图混乱。文字模糊，扭曲。',
            prompt_extend: true,
            watermark: false,
            size: '1664*928'
          }
        })
      });

      if (!response.ok) {
        const errorData: any = await response.json().catch(() => ({}));
        console.error('AI image generation failed:', {
          status: response.status,
          statusText: response.statusText,
          model: imageModel,
          code: errorData?.code,
          message: errorData?.message,
          requestId: errorData?.request_id,
          data: errorData
        });
        // 把 DashScope 的真实原因透出，避免前端只看到“稍后重试”
        const reason =
          errorData?.message || errorData?.code || errorData?.output?.message || `HTTP ${response.status}`;
        res.status(500).json({
          success: false,
          error: `AI图片生成失败：${reason}`
        });
        return;
      }

      const data: any = await response.json();

      // 提取生成的图片URL
      const imageUrl = data.output?.choices?.[0]?.message?.content?.[0]?.image;

      if (!imageUrl) {
        res.status(500).json({ success: false, error: '未能获取生成的图片' });
        return;
      }

      res.json({
        success: true,
        data: {
          imageUrl: imageUrl,
          requestId: data.request_id
        }
      });
    } catch (error) {
      console.error('Failed to generate course thumbnail:', error);
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * 保存AI生成的封面图片到本地
   */
  async saveGeneratedThumbnail(req: AuthRequest, res: Response): Promise<void> {
    try {
      // 检查用户是否已认证
      if (!req.user) {
        res.status(401).json({ success: false, error: '请先登录' });
        return;
      }

      const { imageUrl } = req.body;

      if (!imageUrl) {
        res.status(400).json({ success: false, error: '请提供图片URL' });
        return;
      }

      // 下载图片
      const response = await fetch(imageUrl);
      if (!response.ok) {
        res.status(500).json({ success: false, error: '下载图片失败' });
        return;
      }

      const imageBuffer = await response.arrayBuffer();

      // 保存到临时文件，然后使用CourseImageService处理
      const path = require('path');
      const fs = require('fs');
      const { v4: uuidv4 } = require('uuid');
      
      const tempDir = path.resolve(__dirname, '../../uploads/temp');
      if (!fs.existsSync(tempDir)) {
        fs.mkdirSync(tempDir, { recursive: true });
      }

      const tempFilePath = path.join(tempDir, `${uuidv4()}.png`);
      fs.writeFileSync(tempFilePath, Buffer.from(imageBuffer));

      // 使用CourseImageService处理图片
      const processedImage = await CourseImageService.processImage({
        path: tempFilePath,
        filename: path.basename(tempFilePath),
        mimetype: 'image/png',
        size: fs.statSync(tempFilePath).size
      } as Express.Multer.File);

      // 删除临时文件
      if (fs.existsSync(tempFilePath)) {
        fs.unlinkSync(tempFilePath);
      }

      res.json({
        success: true,
        data: {
          imageUrl: processedImage.original,
          thumbnailUrl: processedImage.thumbnail,
          filename: processedImage.filename
        }
      });
    } catch (error) {
      console.error('Failed to save generated thumbnail:', error);
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * 更新课程排序
   * 管理员可以调整课程的展示顺序
   */
  async updateCourseSortOrder(req: AuthRequest, res: Response) {
    try {
      const { courseId } = req.params;
      const { sortOrder } = req.body;

      // 检查用户权限（仅管理员可以修改排序）
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        return res.status(403).json({ message: '无权修改课程排序' });
      }

      // 验证参数
      if (sortOrder === undefined || sortOrder === null) {
        return res.status(400).json({ message: '请提供排序值 sortOrder' });
      }

      const sortOrderNum = parseInt(sortOrder, 10);
      if (isNaN(sortOrderNum)) {
        return res.status(400).json({ message: '排序值必须是数字' });
      }

      // 查找课程
      const course = await Course.findByPk(courseId);
      if (!course) {
        return res.status(404).json({ message: '课程不存在' });
      }

      // 记录旧值
      const oldSortOrder = course.sortOrder;

      // 更新排序值
      course.sortOrder = sortOrderNum;
      await course.save();

      // 记录系统日志
      await logDataModification(
        req,
        'UPDATE_COURSE_SORT',
        'Course',
        courseId,
        course.title,
        {
          oldValue: { sortOrder: oldSortOrder },
          newValue: { sortOrder: sortOrderNum }
        }
      );

      res.status(200).json({
        message: '课程排序更新成功',
        course: {
          id: course.id,
          title: course.title,
          sortOrder: course.sortOrder
        }
      });
    } catch (error: any) {
      console.error('Failed to update course sort order:', error);
      res.status(500).json({ message: '更新课程排序失败', error: error.message });
    }
  }

  /**
   * 批量更新课程排序
   * 管理员可以一次性调整多个课程的排序
   */
  async updateCoursesSortOrderBulk(req: AuthRequest, res: Response) {
    try {
      const { courses } = req.body;

      // 检查用户权限（仅管理员可以修改排序）
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        return res.status(403).json({ message: '无权修改课程排序' });
      }

      // 验证参数
      if (!Array.isArray(courses) || courses.length === 0) {
        return res.status(400).json({ message: '请提供课程排序数组' });
      }

      // 使用事务批量更新
      const transaction = await sequelize.transaction();
      try {
        for (const item of courses) {
          const { courseId, sortOrder } = item;
          if (!courseId || sortOrder === undefined) {
            continue;
          }

          await Course.update(
            { sortOrder: parseInt(sortOrder, 10) || 0 },
            { where: { id: courseId }, transaction }
          );
        }
        await transaction.commit();

        // 记录系统日志
        await logDataModification(
          req,
          'UPDATE_COURSES_SORT_BULK',
          'Course',
          'BULK',
          `批量更新${courses.length}个课程排序`,
          {
            metadata: { eventParams: { courseCount: courses.length } }
          }
        );

        res.status(200).json({
          message: '批量更新课程排序成功',
          updatedCount: courses.length
        });
      } catch (error) {
        await transaction.rollback();
        throw error;
      }
    } catch (error: any) {
      console.error('Failed to bulk update course sort orders:', error);
      res.status(500).json({ message: '批量更新课程排序失败', error: error.message });
    }
  }

  /**
   * 设置课程置顶状态
   * 管理员可以将课程置顶或取消置顶
   */
  async toggleCoursePin(req: AuthRequest, res: Response) {
    try {
      const { courseId } = req.params;
      const { isPinned } = req.body;

      // 检查用户权限（仅管理员可以置顶课程）
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        return res.status(403).json({ message: '无权置顶课程' });
      }

      // 验证参数
      if (isPinned === undefined || isPinned === null) {
        return res.status(400).json({ message: '请提供置顶状态 isPinned' });
      }

      // 查找课程
      const course = await Course.findByPk(courseId);
      if (!course) {
        return res.status(404).json({ message: '课程不存在' });
      }

      const oldPinStatus = course.isPinned;
      course.isPinned = isPinned === true || isPinned === 'true';
      await course.save();

      // 记录系统日志
      await logDataModification(
        req,
        'TOGGLE_COURSE_PIN',
        'Course',
        courseId,
        course.title,
        {
          oldValue: { isPinned: oldPinStatus },
          newValue: { isPinned: course.isPinned }
        }
      );

      res.status(200).json({
        message: course.isPinned ? '课程已置顶' : '课程已取消置顶',
        course: {
          id: course.id,
          title: course.title,
          isPinned: course.isPinned
        }
      });
    } catch (error: any) {
      console.error('Failed to toggle course pin status:', error);
      res.status(500).json({ message: '设置课程置顶状态失败', error: error.message });
    }
  }

  /**
   * 获取课程排序列表（用于管理员管理排序）
   */
  async getCoursesForSortManagement(req: AuthRequest, res: Response) {
    try {
      // 检查用户权限（仅管理员可以查看排序管理列表）
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        return res.status(403).json({ message: '无权访问排序管理' });
      }

      const { status } = req.query;

      // 构建查询条件
      const whereClause: any = {};
      if (status) {
        whereClause.status = status;
      }

      // 获取课程列表，按置顶和排序字段排序
      const courses = await Course.findAll({
        where: whereClause,
        attributes: ['id', 'title', 'thumbnail', 'status', 'sortOrder', 'isPinned', 'createdAt', 'author'],
        include: [
          {
            model: Tag,
            as: 'tags',
            through: { attributes: [] },
            attributes: ['id', 'name']
          }
        ],
        order: [
          ['is_pinned', 'DESC'],
          ['sort_order', 'ASC'],
          ['createdAt', 'DESC']
        ]
      });

      res.status(200).json(courses);
    } catch (error: any) {
      console.error('Failed to get courses for sort management:', error);
      res.status(500).json({ message: '获取课程排序列表失败', error: error.message });
    }
  }

  // ========== 导出功能 ==========

  /**
   * 导出单课程学员数据
   */
  async exportCourseParticipants(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const userId = req.user?.id;
      const userRole = req.user?.role;

      const course = await Course.findByPk(id);
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }

      const isAdmin = userRole === 'ADMIN' || userRole === 'ENTERPRISE_ADMIN';
      const isOwner = course.author === req.user?.name;
      if (!isAdmin && !isOwner) {
        return res.status(403).json({ message: 'Insufficient permissions' });
      }

      const targetDepartments = course.targetDepartments || [];
      const isUniversal = targetDepartments.includes('通用') || targetDepartments.length === 0;

      // 1. 查询目标部门下的所有用户（仅包含OA状态已激活且未冻结的用户）
      const userWhere: any = {
        status: 'active',
        isFrozen: false
      };
      if (!isUniversal) {
        userWhere.department = { [Op.in]: targetDepartments };
      }
      const targetUsers = await User.findAll({
        where: userWhere,
        attributes: ['id', 'name', 'department', 'email'],
        order: [['department', 'ASC'], ['name', 'ASC']]
      });

      // 2. 查询这些用户的课程学习记录
      const courseProgressMap = new Map<string, any>();
      const courseSessionMap = new Map<string, number>();
      const userCourseRecordMap = new Map<string, any>();

      const userIds = targetUsers.map(u => u.id);

      if (userIds.length > 0) {
        const progressRecords = await CourseProgress.findAll({
          where: { courseId: id, userId: { [Op.in]: userIds } }
        });
        for (const p of progressRecords) {
          courseProgressMap.set(p.userId, p);
        }

        const sessionRecords = await CourseSession.findAll({
          where: {
            courseId: id,
            userId: { [Op.in]: userIds },
            status: { [Op.in]: ['completed', 'counting_down', 'paused'] }
          },
          attributes: ['userId', 'duration', 'startTime'],
          order: [['startTime', 'DESC']]
        });
        for (const s of sessionRecords) {
          const key = s.userId;
          courseSessionMap.set(key, (courseSessionMap.get(key) || 0) + (s.duration || 0));
        }

        const ucrRecords = await UserCourseRecord.findAll({
          where: { course_id: id, user_id: { [Op.in]: userIds } }
        });
        for (const r of ucrRecords) {
          userCourseRecordMap.set(r.user_id, r);
        }
      }

      // 3. 组装数据
      const formatDate = (date: Date | string | null): string => {
        if (!date) return '—';
        const d = new Date(date);
        return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      };

      const rows: any[] = [];
      for (const user of targetUsers) {
        const progress = courseProgressMap.get(user.id);
        const ucr = userCourseRecordMap.get(user.id);
        const sessionDuration = courseSessionMap.get(user.id) || 0;

        // 完成状态
        let status = '未开始';
        let lastTime = '—';

        if (progress) {
          if (progress.status === 'completed') {
            status = '已完成';
          } else {
            status = '学习中';
          }
        } else if (ucr && ucr.is_finished) {
          status = '已完成';
        } else if (ucr || sessionDuration > 0) {
          status = '学习中';
        }

        // 最后学习时间
        if (progress) {
          const sessions = await CourseSession.findAll({
            where: { courseId: id, userId: user.id },
            order: [['startTime', 'DESC']],
            limit: 1
          });
          if (sessions.length > 0 && sessions[0].startTime) {
            lastTime = formatDate(sessions[0].startTime);
          } else if (ucr && ucr.last_play_time) {
            lastTime = formatDate(ucr.last_play_time);
          }
        } else if (ucr && ucr.last_play_time) {
          lastTime = formatDate(ucr.last_play_time);
        }

        rows.push({
          user,
          status,
          lastTime,
          sortKey: status === '已完成' ? 0 : status === '学习中' ? 1 : 2
        });
      }

      rows.sort((a, b) => {
        if (a.sortKey !== b.sortKey) return a.sortKey - b.sortKey;
        if (a.user.department !== b.user.department) return a.user.department.localeCompare(b.user.department);
        return a.user.name.localeCompare(b.user.name);
      });

      // 4. 生成 Excel
      const data: any[][] = [
        [`课程名称：${course.title}`],
        [`要求学习时长：${course.duration || 0} 分钟`],
        [],
        ['序号', '姓名', '部门', '完成状态', '最后学习时间']
      ];

      rows.forEach((row, index) => {
        data.push([
          index + 1,
          row.user.name || '—',
          row.user.department || '—',
          row.status,
          row.lastTime
        ]);
      });

      const ws = XLSX.utils.aoa_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, '学员数据');

      // 设置列宽
      ws['!cols'] = [
        { wch: 8 },
        { wch: 15 },
        { wch: 15 },
        { wch: 12 },
        { wch: 20 }
      ];

      const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
      const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const fileName = `${course.title}_学员数据_${today}.xlsx`;

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`);
      res.send(buffer);
    } catch (error: any) {
      console.error('Error exporting course participants:', error);
      res.status(500).json({ message: '导出失败', error: error.message });
    }
  }

  /**
   * 导出全站培训记录
   */
  async exportTrainingRecords(req: AuthRequest, res: Response) {
    try {
      const userRole = req.user?.role;
      if (userRole !== 'ADMIN' && userRole !== 'ENTERPRISE_ADMIN') {
        return res.status(403).json({ message: '无权访问' });
      }

      // 1. 查询 CourseProgress 记录（仅包含OA状态已激活且未冻结的用户）
      const progressRecords = await CourseProgress.findAll({
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['name', 'department'],
            where: { status: 'active', isFrozen: false }
          },
          { model: Course, as: 'course', attributes: ['title'] }
        ]
      });

      const existingKeys = new Set<string>();
      const rows: any[] = [];

      for (const p of progressRecords) {
        const key = `${p.userId}_${p.courseId}`;
        existingKeys.add(key);

        const completedAt = p.status === 'completed' && p.completedAt
          ? `${p.completedAt.getFullYear()}年${p.completedAt.getMonth() + 1}月${p.completedAt.getDate()}日`
          : '未完成';

        rows.push({
          name: p.user?.name || '—',
          department: p.user?.department || '—',
          courseTitle: p.course?.title || '—',
          completedAt,
          sortKey: p.status === 'completed' && p.completedAt ? p.completedAt.getTime() : 0
        });
      }

      // 2. 查询 UserCourseRecord 中补充的记录（仅包含OA状态已激活且未冻结的用户）
      const ucrRecords = await UserCourseRecord.findAll({
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['name', 'department'],
            where: { status: 'active', isFrozen: false }
          },
          { model: Course, as: 'course', attributes: ['title'] }
        ]
      });

      for (const r of ucrRecords) {
        const key = `${r.user_id}_${r.course_id}`;
        if (existingKeys.has(key)) continue;

        const completedAt = r.is_finished && r.updatedAt
          ? `${new Date(r.updatedAt).getFullYear()}年${new Date(r.updatedAt).getMonth() + 1}月${new Date(r.updatedAt).getDate()}日`
          : '未完成';

        rows.push({
          name: r.user?.name || '—',
          department: r.user?.department || '—',
          courseTitle: r.course?.title || '—',
          completedAt,
          sortKey: r.is_finished && r.updatedAt ? new Date(r.updatedAt).getTime() : 0
        });
      }

      // 3. 排序：有完成时间的在前（按时间倒序），未完成的在后
      rows.sort((a, b) => {
        if (a.completedAt === '未完成' && b.completedAt !== '未完成') return 1;
        if (a.completedAt !== '未完成' && b.completedAt === '未完成') return -1;
        return b.sortKey - a.sortKey;
      });

      // 4. 生成 Excel
      const data: any[][] = [
        ['全站培训记录导出'],
        [`导出时间：${new Date().getFullYear()}年${new Date().getMonth() + 1}月${new Date().getDate()}日`],
        [],
        ['人员姓名', '部门', '参与课程', '完成时间']
      ];

      rows.forEach(row => {
        data.push([row.name, row.department, row.courseTitle, row.completedAt]);
      });

      const ws = XLSX.utils.aoa_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, '培训记录');

      ws['!cols'] = [
        { wch: 15 },
        { wch: 15 },
        { wch: 25 },
        { wch: 18 }
      ];

      const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
      const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const fileName = `培训记录_全站_${today}.xlsx`;

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`);
      res.send(buffer);
    } catch (error: any) {
      console.error('Error exporting training records:', error);
      res.status(500).json({ message: '导出失败', error: error.message });
    }
  }

  /**
   * 检查课程与KS知识库的数据同步状态
   */
  async checkKSSync(req: AuthRequest, res: Response) {
    try {
      const result = await checkKSSync();
      res.json({ success: true, data: result });
    } catch (error: any) {
      console.error('Error checking KS sync:', error);
      res.status(500).json({ success: false, message: '检查失败', error: error.message });
    }
  }

  /**
   * 修复课程与KS知识库的数据同步问题
   */
  async fixKSSync(req: AuthRequest, res: Response) {
    try {
      const result = await fixKSSync();
      res.json({ success: true, data: result });
    } catch (error: any) {
      console.error('Error fixing KS sync:', error);
      res.status(500).json({ success: false, message: '修复失败', error: error.message });
    }
  }
}

/**
 * Remove course-tag associations and recalculate usage counts for every
 * affected tag. Must run inside the same transaction as the course deletion.
 *
 * Kept outside the controller class because Express invokes controller methods
 * as plain callbacks, so `this` is not the controller instance.
 */
async function deleteCourseTagAssociations(courseId: string, transaction: any) {
  const courseTags = await CourseTag.findAll({
    where: { courseId },
    attributes: ['tagId'],
    transaction
  });

  const affectedTagIds = [...new Set(courseTags.map(courseTag => courseTag.tagId))];

  await CourseTag.destroy({
    where: { courseId },
    transaction
  });

  await recalculateTagUsageCounts(affectedTagIds, transaction);
}

/**
 * Clean up KnowledgeStack resources in the background. Folder deletion on KS
 * is queued asynchronously and removes its contents, so deleting each document
 * first is redundant; fall back to per-document deletion only when folder
 * deletion fails.
 */
function scheduleKnowledgeStackCleanup(course: Course) {
  const folderId = course.ksFolderId;
  const documentIds = (course.files || [])
    .map(file => file.ksDocumentId)
    .filter((documentId): documentId is string => Boolean(documentId));

  if (!folderId && documentIds.length === 0) {
    return;
  }

  setImmediate(async () => {
    try {
      let folderDeleted = false;

      if (folderId) {
        folderDeleted = await knowledgeStackService.deleteFolder(folderId);
        console.log(`[KS cleanup] delete folder ${folderId}: ${folderDeleted ? 'success' : 'failed'}`);
      }

      if (!folderDeleted && documentIds.length > 0) {
        const results = await Promise.allSettled(
          documentIds.map(documentId => knowledgeStackService.deleteDocument(documentId))
        );
        const failedCount = results.filter(
          result => result.status === 'rejected' || (result.status === 'fulfilled' && result.value === false)
        ).length;
        console.log(
          `[KS cleanup] delete documents for course ${course.id}: ` +
          `${documentIds.length - failedCount}/${documentIds.length} succeeded`
        );
      }
    } catch (error: any) {
      console.error(`[KS cleanup] failed for course ${course.id}:`, error?.message || error);
    }
  });
}

export default new CourseController();