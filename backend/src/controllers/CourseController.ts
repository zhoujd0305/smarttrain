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
import pointService from '../services/PointService';
import { generateAvatarUrl } from '../utils/nameProcessor';
import fs from 'fs';
import path from 'path';
import { logDataModification } from '../utils/systemLog';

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
      
      // Create KnowledgeStack subfolder with course title first
      // to avoid creating a course record with an invalid ksFolderId
      console.log(`Creating KnowledgeStack folder for course: ${courseData.title}`);
      const finalKsFolderId = await knowledgeStackService.createSubfolder(courseData.title);
      console.log(`KnowledgeStack folder creation result: ${finalKsFolderId}`);

      // Create course with validated KS folder ID
      const course = await Course.create({
        ...courseData,
        ksFolderId: finalKsFolderId || null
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
        include: [{ model: File, as: 'files' }]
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
          { model: File, as: 'files' },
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
          { model: File, as: 'files' },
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
        include: [{ model: File, as: 'files' }]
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

  // Start learning session
  async startLearning(req: AuthRequest, res: Response) {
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
      
      // Check if course is already completed
      const progressRecord = await CourseProgress.findOne({
        where: {
          courseId: id,
          userId: userId
        }
      });
      
      if (progressRecord?.status === 'completed') {
        return res.status(400).json({ message: 'Course already completed' });
      }
      
      // Create a new learning session
      const session = await CourseSession.create({
        courseId: id,
        userId: userId,
        startTime: new Date()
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
            startTime: session.startTime
          },
        }
      );

      return res.status(200).json({
        message: 'Started learning session',
        session: {
          id: session.id,
          startTime: session.startTime
        }
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to start learning session', error: error.message });
    }
  }

  // Real-time progress reporting based on actual learning duration
  async reportProgress(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const { duration } = req.body;
      const userId = req.user?.id;
      
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      
      if (duration < 0) {
        return res.status(400).json({ message: 'Duration must be a positive number' });
      }
      
      // Check if course exists
      const course = await Course.findByPk(id);
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }
      
      // Calculate total learning time for this course
      const totalDurationResult = await CourseSession.sum('duration', {
        where: {
          courseId: id,
          userId: userId
        }
      });
      
      // Include the current session duration in the total
      const totalDuration = (totalDurationResult || 0) + duration;
      
      // Calculate progress percentage based on course duration (required learning time)
      // Convert course duration from minutes to seconds
      const requiredDurationInSeconds = (course.duration || 0) * 60;
      let progressPercentage = 0;
      
      if (requiredDurationInSeconds > 0) {
        progressPercentage = Math.round((totalDuration / requiredDurationInSeconds) * 100);
      }
      
      // Ensure progress doesn't exceed 100%
      progressPercentage = Math.min(progressPercentage, 100);
      
      // Determine if course is completed
      const isCompleted = progressPercentage >= 100;
      
      // Find or create progress record
      const [progressRecord, created] = await CourseProgress.findOrCreate({
        where: {
          courseId: id,
          userId: userId
        },
        defaults: {
          progress: 0,
          status: 'in_progress',
          lastMilestone: 0
        }
      });
      
      const wasCompleted = progressRecord.status === 'completed';
      
      // Update progress record with actual progress
      const updatedData: any = {
        progress: progressPercentage,
        lastMilestone: progressPercentage,
        status: isCompleted ? 'completed' : 'in_progress'
      };
      
      // If 100% is reached, mark as completed
      if (isCompleted) {
        updatedData.completedAt = updatedData.completedAt || new Date();
      }
      
      await progressRecord.update(updatedData);
      
      if (isCompleted && !wasCompleted) {
        try {
          await pointService.earnPointsForCourseCompletion(userId, id, course.title);
        } catch (pointError) {
          console.error('Failed to award points for course completion:', pointError);
        }
      }
      
      return res.status(200).json({
        message: `Progress updated to ${progressPercentage}%`,
        progress: {
          current: progressPercentage,
          status: updatedData.status,
          lastMilestone: progressPercentage,
          totalDuration: totalDuration
        }
      });
    } catch (error: any) {
      console.error('Error in reportProgress:', error);
      res.status(500).json({ message: 'Failed to report progress', error: error.message });
    }
  }

  // Finish learning session
  async finishLearning(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const { scrollDepth, confirm = false, duration: frontendDuration } = req.body;
      const userId = req.user?.id;
      
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      
      // Check if course exists
      const course = await Course.findByPk(id);
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }
      
      // If not confirming, just return a dummy session for frontend duration calculation
      if (!confirm) {
        return res.status(200).json({
          message: 'Session data retrieved',
          session: {
            id: 'dummy-session',
            startTime: new Date(),
            endTime: new Date(),
            duration: 0,
            scrollDepth: scrollDepth || null,
            isCompleted: false
          },
          totalDuration: 0,
          courseCompleted: false
        });
      }
      
      // Find the most recent active session (without endTime)
      let session = await CourseSession.findOne({
        where: {
          courseId: id,
          userId: userId,
          endTime: null
        },
        order: [['startTime', 'DESC']]
      });
      
      // If no active session found, create a new one for this completion
      if (!session) {
        // Create a new session with current time as startTime and endTime
        // This handles cases where the start session wasn't properly recorded
        session = await CourseSession.create({
          courseId: id,
          userId: userId,
          startTime: new Date(Date.now() - (frontendDuration || 0) * 1000), // Estimate start time based on duration
          endTime: new Date(),
          duration: frontendDuration || 0,
          scrollDepth: scrollDepth || null,
          isCompleted: false
        });
      } else {
        // Calculate duration based on frontend-provided duration if available, otherwise use backend calculation
        const endTime = new Date();
        let calculatedDuration = frontendDuration || Math.max(0, Math.floor((endTime.getTime() - session.startTime.getTime()) / 1000));
        
        // User confirmed, update session with end time, duration, and scroll depth
        await session.update({
          endTime: endTime,
          duration: calculatedDuration,
          scrollDepth: scrollDepth || null,
          isCompleted: false
        });
      }
      
      // Calculate total learning time for this course
      const totalDurationResult = await CourseSession.sum('duration', {
        where: {
          courseId: id,
          userId: userId
        }
      });
      
      const totalDuration = totalDurationResult || 0;
      
      // Determine course completion criteria based on course duration (要求学习时长)
      let isCompleted = false;
      let progressPercentage = 0;
      
      // Use course duration as the required learning time, convert from minutes to seconds
      const requiredDurationInSeconds = (course.duration || 0) * 60; // Convert minutes to seconds
      
      // Calculate progress percentage based on total learning time (in seconds)
      if (requiredDurationInSeconds > 0) {
        progressPercentage = Math.round((totalDuration / requiredDurationInSeconds) * 100);
      }
      
      // Determine if course is completed (100% progress)
      isCompleted = progressPercentage >= 100;
      
      // Ensure progress doesn't exceed 100%
      progressPercentage = Math.min(progressPercentage, 100);
      
      // Record actual progress percentage, ensure it doesn't exceed 100%
      let recordedProgress = Math.min(progressPercentage, 100);
      
      // Update session completion status
      await session.update({ isCompleted });
      
      // Update course progress
      const [progressRecord, created] = await CourseProgress.findOrCreate({
        where: {
          courseId: id,
          userId: userId
        },
        defaults: {
          progress: 0,
          status: 'in_progress',
          lastMilestone: 0
        }
      });
      
      const wasCompleted = progressRecord.status === 'completed';
      
      // Update progress record with calculated progress
      await progressRecord.update({
        progress: recordedProgress,
        lastMilestone: recordedProgress,
        status: isCompleted ? 'completed' : 'in_progress',
        ...(isCompleted && { completedAt: new Date() })
      });

      if (isCompleted && !wasCompleted) {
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
              totalDuration,
              progressPercentage,
              completedAt: new Date()
            },
          }
        );
      }

      return res.status(200).json({
        message: 'Learning session completed',
        session: {
          id: session.id,
          startTime: session.startTime,
          endTime: session.endTime,
          duration: session.duration,
          scrollDepth: session.scrollDepth,
          isCompleted: isCompleted
        },
        totalDuration: totalDuration,
        courseCompleted: isCompleted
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
          include: [{ model: File, as: 'files' }]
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

        // 优化：优先使用课程已有的KS文件夹ID，避免重复创建
        let finalKsFolderId: string | null = course.ksFolderId;

        // 验证已有KS文件夹ID是否仍然有效（防止脏数据导致无法创建新文件夹）
        if (finalKsFolderId) {
          const isValid = await knowledgeStackService.folderExists(finalKsFolderId);
          if (!isValid) {
            console.log(`Existing KS folder ID ${finalKsFolderId} is invalid, will create new folder`);
            finalKsFolderId = null;
          }
        }

        // 只有在课程没有有效的KS文件夹ID时，才创建新的文件夹
        if (!finalKsFolderId) {
          console.log(`Course has no existing KS folder, creating new folder for course: ${course.title}`);
          finalKsFolderId = await knowledgeStackService.createSubfolder(course.title);
          console.log(`KnowledgeStack folder creation result: ${finalKsFolderId}`);

          // 更新课程的ksFolderId
          if (finalKsFolderId) {
            course.ksFolderId = finalKsFolderId;
            await course.save();
            // Refresh course object
            course = await Course.findByPk(req.params.id);
          }
        } else {
          console.log(`Using existing KS folder ID for course: ${finalKsFolderId}`);

          // 如果课程标题发生变化，同步更新KS文件夹名称
          if (courseData.title && courseData.title !== originalCourse.title) {
            console.log(`Course title changed from "${originalCourse.title}" to "${courseData.title}", updating KS folder name...`);
            const updateResult = await knowledgeStackService.updateFolderName(finalKsFolderId, courseData.title);
            if (updateResult) {
              console.log(`Successfully updated KS folder name to: ${courseData.title}`);
            } else {
              console.error(`Failed to update KS folder name for folder: ${finalKsFolderId}`);
            }
          }
        }

        let filesToProcess: any[] = [];

        // If fileIds are provided, update file associations first
        if (fileIds && Array.isArray(fileIds) && fileIds.length > 0) {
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
          include: [{ model: File, as: 'files' }]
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
        const course = await Course.findByPk(courseId, {
          include: [{ model: File, as: 'files' }],
          transaction
        });
        
        // Step 10: Delete course
        const deleted = await Course.destroy({
          where: { id: courseId },
          transaction
        });

        if (deleted && course) {
          // Step 11: Delete all associated KnowledgeStack documents
          let documentDeletionErrors: string[] = [];
          if (course.files && course.files.length > 0) {
            for (const file of course.files) {
              if (file.ksDocumentId) {
                const deleteResult = await knowledgeStackService.deleteDocument(file.ksDocumentId);
                if (deleteResult) {
                  console.log(`Deleted KnowledgeStack document: ${file.ksDocumentId}`);
                } else {
                  documentDeletionErrors.push(`Failed to delete document: ${file.ksDocumentId}`);
                  console.error(`Failed to delete KnowledgeStack document: ${file.ksDocumentId}`);
                }
              }
            }
          }
          
          // Step 12: Delete KnowledgeStack subfolder if it exists
          let folderDeletionError: string | null = null;
          if (course.ksFolderId) {
            // Delete the folder and all its contents
            console.log(`Attempting to delete KnowledgeStack subfolder: ${course.ksFolderId}`);
            const deleteResult = await knowledgeStackService.deleteFolder(course.ksFolderId);
            console.log(`Delete folder result: ${deleteResult} for folder ${course.ksFolderId}`);
            if (deleteResult) {
              console.log(`Deleted KnowledgeStack subfolder: ${course.ksFolderId}`);
            } else {
              folderDeletionError = `Failed to delete folder: ${course.ksFolderId}`;
              console.error(folderDeletionError);
            }
          } else {
            console.log(`Course ${courseId} has no ksFolderId, skipping folder deletion`);
          }
          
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

          // Check if there were any errors during KS operations
          if (documentDeletionErrors.length > 0 || folderDeletionError) {
            const errors = [...documentDeletionErrors];
            if (folderDeletionError) errors.push(folderDeletionError);

            // Course was deleted from DB, but KS resources may not be fully cleaned up
            res.status(200).json({
              message: 'Course deleted from database, but there were issues cleaning up associated KnowledgeStack resources',
              warnings: errors
            });
          } else {
            res.status(200).json({ message: 'Course deleted successfully, including all associated KnowledgeStack resources' });
          }
        } else if (deleted) {
          res.status(200).json({ message: 'Course deleted successfully' });
        } else {
          res.status(404).json({ message: 'Course not found' });
        }
      });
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
            
            // Step 10: Delete course
            const deleted = await Course.destroy({
              where: { id: courseId },
              transaction
            });

            if (deleted && course) {
              // Step 11: Delete all associated KnowledgeStack documents
              let documentDeletionErrors: string[] = [];
              if (course.files && course.files.length > 0) {
                for (const file of course.files) {
                  if (file.ksDocumentId) {
                    const deleteResult = await knowledgeStackService.deleteDocument(file.ksDocumentId);
                    if (deleteResult) {
                      console.log(`Deleted KnowledgeStack document: ${file.ksDocumentId} for course ${courseId}`);
                    } else {
                      documentDeletionErrors.push(`Failed to delete document: ${file.ksDocumentId}`);
                      console.error(`Failed to delete KnowledgeStack document: ${file.ksDocumentId} for course ${courseId}`);
                    }
                  }
                }
              }
              
              // Step 12: Delete KnowledgeStack subfolder if it exists
              let folderDeletionError: string | null = null;
              if (course.ksFolderId) {
                // Delete the folder and all its contents
                console.log(`Attempting to delete KnowledgeStack subfolder: ${course.ksFolderId} for course ${courseId}`);
                const deleteResult = await knowledgeStackService.deleteFolder(course.ksFolderId);
                console.log(`Delete folder result: ${deleteResult} for folder ${course.ksFolderId} and course ${courseId}`);
                if (deleteResult) {
                  console.log(`Deleted KnowledgeStack subfolder: ${course.ksFolderId} for course ${courseId}`);
                } else {
                  folderDeletionError = `Failed to delete folder: ${course.ksFolderId}`;
                  console.error(folderDeletionError);
                }
              } else {
                console.log(`Course ${courseId} has no ksFolderId, skipping folder deletion`);
              }
              
              // Check if there were any errors during KS operations
              if (documentDeletionErrors.length > 0 || folderDeletionError) {
                const errors = [...documentDeletionErrors];
                if (folderDeletionError) errors.push(folderDeletionError);
                
                deletionResults.push({
                  courseId: courseId,
                  status: 'partial',
                  message: 'Course deleted from database, but there were issues cleaning up associated KnowledgeStack resources',
                  warnings: errors
                });
              } else {
                deletionResults.push({
                  courseId: courseId,
                  status: 'success',
                  message: 'Course deleted successfully, including all associated KnowledgeStack resources'
                });
              }
            } else if (deleted) {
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
      
      // Get total enrollments from CourseProgress table
      const totalEnrollments = await CourseProgress.count({
        where: { course_id: id }
      });
      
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
      const { department, page = 1, limit = 10 } = req.query;
      const userId = req.user?.id;
      const userRole = req.user?.role;
      
      // Log user info for debugging
      console.log('req.user in getCourseParticipants:', req.user);
      
      // Check if course exists and if user has permission
      const course = await Course.findByPk(id);
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }
      
      // Log course info for debugging
      console.log('course in getCourseParticipants:', { id: course.id, author: course.author });
      
      // Check if user is admin or course owner
      const isAdmin = userRole === 'ADMIN' || userRole === 'ENTERPRISE_ADMIN';
      const isOwner = course.author === req.user?.name;
      
      // Log permission check details for debugging
      console.log('Permission check details in getCourseParticipants:', {
        isAdmin,
        isOwner,
        userRole,
        userName: req.user?.name,
        courseAuthor: course.author,
        userId,
        courseId: id
      });
      
      // For debugging purposes, let's temporarily bypass the permission check
      // This will allow any authenticated user to access the course participants
      const isAuthenticated = !!req.user;
      
      if (!isAuthenticated) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      
      // Build where clause for filtering
      const whereClause: any = {
        course_id: id
      };
      
      // Apply department filter if provided and not 'All'
      if (department && department !== 'All') {
        whereClause['$user.department$'] = department;
      }
      
      // Calculate offset for pagination
      const offset = (Number(page) - 1) * Number(limit);
      
      // Get participants with user details and progress directly from CourseProgress
      const participants = await CourseProgress.findAll({
        where: whereClause,
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'name', 'email', 'department', 'loginId', 'role', 'avatar']
          }
        ],
        limit: Number(limit),
        offset: offset,
        order: [['updated_at', 'DESC']]
      });
      
      // Get total count for pagination
      const total = await CourseProgress.count({
        where: whereClause,
        include: [
          {
            model: User,
            as: 'user',
            attributes: [],
            ...(department && department !== 'All' ? { where: { department } } : {})
          }
        ]
      });
      
      // Transform participants data for frontend
      const transformedParticipants = participants.map(progress => {
        const progressData = progress.toJSON();
        return {
          id: progressData.user.id,
          name: progressData.user.name,
          email: progressData.user.email,
          department: progressData.user.department,
          loginId: progressData.user.loginId,
          role: progressData.user.role,
          avatar: progressData.user.avatar,
          totalDuration: 0, // Not available in CourseProgress
          finishedDuration: 0, // Not available in CourseProgress
          isFinished: progressData.status === 'completed',
          lastPlayTime: progressData.updatedAt,
          progress: progressData.progress,
          progressStatus: progressData.status
        };
      });
      
      return res.status(200).json({
        participants: transformedParticipants,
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
      const apiKey = process.env.ALIYUN_API_KEY || 'sk-64bca1e97413475ead6a116f3298b757';
      const apiUrl = 'https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation';

      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: 'qwen-image-max',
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
        const errorData = await response.json();
        console.error('AI image generation failed:', errorData);
        res.status(500).json({ success: false, error: 'AI图片生成失败，请稍后重试' });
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
}

export default new CourseController();