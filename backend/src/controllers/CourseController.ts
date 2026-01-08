import { Request, Response } from 'express';
import { Op } from 'sequelize';
import Course from '../models/Course';
import UserCourseRecord from '../models/UserCourseRecord';
import CourseProgress from '../models/CourseProgress';
import CourseSession from '../models/CourseSession';
import File from '../models/File';
import User from '../models/User';
import Notification from '../models/Notification';
import sequelize from '../models/index';
import notificationService from '../services/NotificationService';
import { generateAvatarUrl } from '../utils/nameProcessor';

interface AuthRequest extends Request {
  user?: any;
}

export class CourseController {
  async createCourse(req: AuthRequest, res: Response) {
    try {
      const { fileId, isDownloadable, ...courseData } = req.body;
      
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
      
      // Create course
      const course = await Course.create(courseData);
      
      // If fileId is provided, update resourceUrl and isDownloadable
      if (fileId) {
        const file = await File.findByPk(fileId);
        if (file) {
          // Update file's isDownloadable property if provided
          if (isDownloadable !== undefined) {
            await file.update({ isDownloadable });
          }
          
          course.resourceUrl = file.url;
          course.fileId = fileId;
          await course.save();
        }
      }
      
      // Include file in response
      const createdCourse = await Course.findByPk(course.id, {
        include: [{ model: File, as: 'file' }]
      });
      
      // Send notification to all users about new course using NotificationService
      try {
        await notificationService.sendNewCourseNotification(course.id);
      } catch (notificationError) {
        console.error('Error sending course notifications:', notificationError);
        // Continue execution even if notification fails
      }
      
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
        // 可见范围：
        // 1. 标记为"通用"的课程（所有部门可见）
        // 2. 没有设置目标部门的课程（默认所有部门可见）
        // 3. 目标部门包含自己所在部门的课程（且未标记为"通用"）
        whereClause[Op.or] = [
          { target_departments: { [Op.contains]: ['通用'] } },
          { target_departments: [] },
          { 
            [Op.and]: [
              { target_departments: { [Op.contains]: [userDepartment] } },
              { target_departments: { [Op.not]: { [Op.contains]: ['通用'] } } }
            ]
          }
        ];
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

      // 获取课程列表
      const courses = await Course.findAll({ 
        where: whereClause,
        include: [{ model: File, as: 'file' }]
      });
      
      // Ensure courses use the correct resource URL from the file association
      const processedCourses = courses.map(course => {
        const courseData = course.toJSON();
        // If file exists, use file.url as the resourceUrl
        if (courseData.file && courseData.file.url) {
          courseData.resourceUrl = courseData.file.url;
        }
        // Map target_departments to targetDepartments for frontend compatibility
        if (courseData.target_departments !== undefined) {
          courseData.targetDepartments = courseData.target_departments;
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
        include: [{ model: File, as: 'file' }]
      });
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }
      
      // Check permission for non-admin users
      const user = req.user;
      const courseData = course.toJSON();
      const targetDepartments = courseData.target_departments || [];
      
      if (user && user.role === 'EMPLOYEE') {
        // Check if course is accessible to the user's department
        // Allow if:
        // 1. It's marked as "通用" (general) - means visible to all departments
        // 2. It has no target departments set (default to all departments visible)
        // 3. It specifically targets the user's department (only if not marked as "通用")
        const hasPermission = targetDepartments.length === 0 || 
                             targetDepartments.includes('通用') || 
                             (targetDepartments.length > 0 && 
                              !targetDepartments.includes('通用') && 
                              targetDepartments.includes(user.department));
        
        if (!hasPermission) {
          return res.status(403).json({ message: 'You do not have permission to access this course' });
        }
      }
      
      // If file exists, use file.url as the resourceUrl
      if (courseData.file && courseData.file.url) {
        courseData.resourceUrl = courseData.file.url;
      }
      
      // Map target_departments to targetDepartments for frontend compatibility
      if (courseData.target_departments !== undefined) {
        courseData.targetDepartments = courseData.target_departments;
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
        include: [{ model: File, as: 'file' }]
      });
      
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }
      
      // Check permission for non-admin users
      const courseData = course.toJSON();
      const targetDepartments = courseData.target_departments || [];
      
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
        const hasPermission = targetDepartments.length === 0 || 
                             targetDepartments.includes('通用') || 
                             (targetDepartments.length > 0 && 
                              !targetDepartments.includes('通用') && 
                              targetDepartments.includes(user.department));
        
        if (!hasPermission) {
          return res.status(403).json({ message: 'You do not have permission to access this course' });
        }
      }
      // If file exists, use file.url as the resourceUrl
      if (courseData.file && courseData.file.url) {
        courseData.resourceUrl = courseData.file.url;
      }
      
      // Map target_departments to targetDepartments for frontend compatibility
      if (courseData.target_departments !== undefined) {
        courseData.targetDepartments = courseData.target_departments;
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
      
      // Update progress record with calculated progress
      await progressRecord.update({
        progress: recordedProgress,
        lastMilestone: recordedProgress,
        status: isCompleted ? 'completed' : 'in_progress',
        ...(isCompleted && { completedAt: new Date() })
      });
      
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
          include: [{ model: File, as: 'file' }]
        }],
        order: [['last_play_time', 'DESC']]
      });
      
      // Process records to include resourceUrl from file
      const processedRecords = records.map(record => {
        const recordData = record.toJSON();
        if (recordData.course && recordData.course.file && recordData.course.file.url) {
          recordData.course.resourceUrl = recordData.course.file.url;
        }
        return recordData;
      });
      
      return res.status(200).json(processedRecords);
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get learning records', error: error.message });
    }
  }

  async updateCourse(req: AuthRequest, res: Response) {
    try {
      const { fileId, isDownloadable, ...courseData } = req.body;
      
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
      
      // Update course with basic data
      const [updated] = await Course.update(courseData, {
        where: { id: req.params.id }
      });
      
      if (updated) {
        // Get the updated course to get its fileId
        const course = await Course.findByPk(req.params.id);
        const currentFileId = course?.fileId || fileId;
        
        // Update file's isDownloadable property if provided
        if (isDownloadable !== undefined && currentFileId) {
          const file = await File.findByPk(currentFileId);
          if (file) {
            await file.update({ isDownloadable });
          }
        }
        
        // If fileId is provided, update file association and resourceUrl
      if (fileId) {
        const file = await File.findByPk(fileId);
        if (file) {
          // Update with existing duration to avoid overwriting it with default value
          await Course.update(
            { 
              fileId: fileId, 
              resourceUrl: file.url,
              duration: courseData.duration || course?.duration // Preserve existing duration
            }, 
            { where: { id: req.params.id } }
          );
        }
      }
        
        const updatedCourse = await Course.findByPk(req.params.id, {
          include: [{ model: File, as: 'file' }]
        });
        
        if (updatedCourse) {
          const courseData = updatedCourse.toJSON();
          // If file exists, use file.url as the resourceUrl
          if (courseData.file && courseData.file.url) {
            courseData.resourceUrl = courseData.file.url;
          }
          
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
      const deleted = await Course.destroy({
        where: { id: req.params.id }
      });
      
      if (deleted) {
        res.status(200).json({ message: 'Course deleted successfully' });
      } else {
        res.status(404).json({ message: 'Course not found' });
      }
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to delete course', error: error.message });
    }
  }

  async getCoursesByDepartment(req: Request, res: Response) {
    try {
      const courses = await Course.findAll({
        where: { department: req.params.department }
      });
      res.status(200).json(courses);
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get courses by department', error: error.message });
    }
  }

  async getCoursesByType(req: Request, res: Response) {
    try {
      const courses = await Course.findAll({
        where: { type: req.params.type }
      });
      res.status(200).json(courses);
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get courses by type', error: error.message });
    }
  }

  // Get course progress statistics
  async getCourseStatistics(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      
      // Check if course exists
      const course = await Course.findByPk(id);
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }
      
      // Get total participants
      const totalParticipants = await CourseProgress.count({
        where: { courseId: id }
      });
      
      // Get completed participants
      const completedParticipants = await CourseProgress.count({
        where: {
          courseId: id,
          status: 'completed'
        }
      });
      
      // Get department statistics using a simpler approach
      const departmentStats = await sequelize.query(
        `SELECT u.department, 
                COUNT(cp.id) AS participants, 
                SUM(CASE WHEN cp.status = 'completed' THEN 1 ELSE 0 END) AS completed 
         FROM course_progress cp 
         JOIN users u ON cp.user_id = u.id 
         WHERE cp.course_id = :courseId 
         GROUP BY u.department`,
        {
          replacements: { courseId: id },
          type: sequelize.QueryTypes.SELECT
        }
      );
      
      // Calculate completion rate
      const completionRate = totalParticipants > 0 ? (completedParticipants / totalParticipants) * 100 : 0;
      
      return res.status(200).json({
        totalParticipants,
        completedParticipants,
        completionRate: parseFloat(completionRate.toFixed(1)),
        departmentStats: departmentStats.map(stat => ({
          department: stat.department,
          participants: stat.participants,
          completed: stat.completed,
          completionRate: stat.participants > 0 ? parseFloat(((stat.completed / stat.participants) * 100).toFixed(1)) : 0
        }))
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get course statistics', error: error.message });
    }
  }

  // Get course participants list
  async getCourseParticipants(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const { department, page = 1, limit = 10 } = req.query;
      
      // Check if course exists
      const course = await Course.findByPk(id);
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }
      
      const offset = (parseInt(page as string) - 1) * parseInt(limit as string);
      
      // Build where clause
      const whereClause: any = { courseId: id };
      
      // Include user data
      const participants = await CourseProgress.findAll({
        where: whereClause,
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'name', 'email', 'department', 'avatar']
          }
        ],
        order: [['updatedAt', 'DESC']],
        limit: parseInt(limit as string),
        offset: offset
      });
      
      // Get total count
      const total = await CourseProgress.count({ where: whereClause });
      
      // Format response
      const formattedParticipants = participants.map(p => ({
        id: p.id,
        userId: p.userId,
        userName: p.user?.name || '未知用户',
        userEmail: p.user?.email || '',
        department: p.user?.department || '',
        avatar: p.user?.avatar || generateAvatarUrl(p.user?.name || '用户'),
        progress: p.progress,
        status: p.status,
        completedAt: p.completedAt ? p.completedAt.toISOString() : null,
        lastUpdated: p.updatedAt ? p.updatedAt.toISOString() : null
      }));
      
      return res.status(200).json({
        participants: formattedParticipants,
        total,
        page: parseInt(page as string),
        limit: parseInt(limit as string),
        totalPages: Math.ceil(total / parseInt(limit as string))
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get course participants', error: error.message });
    }
  }

  // Get course progress for specific user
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
      
      // Get user progress
      const progress = await CourseProgress.findOne({
        where: {
          courseId: id,
          userId: userId
        }
      });
      
      return res.status(200).json({
        progress: progress ? {
          current: progress.progress,
          status: progress.status,
          lastMilestone: progress.lastMilestone,
          completedAt: progress.completedAt
        } : {
          current: 0,
          status: 'in_progress',
          lastMilestone: 0,
          completedAt: null
        }
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get user course progress', error: error.message });
    }
  }

  // Get learning sessions for specific course
  async getLearningSessions(req: AuthRequest, res: Response) {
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
      
      // Get all learning sessions for this course and user
      const sessions = await CourseSession.findAll({
        where: {
          courseId: id,
          userId: userId
        },
        order: [['startTime', 'DESC']]
      });
      
      return res.status(200).json({
        sessions: sessions
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get learning sessions', error: error.message });
    }
  }

}

export default new CourseController();