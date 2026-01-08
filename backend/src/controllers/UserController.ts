import { Request, Response } from 'express';
import User from '../models/User';
import Department from '../models/Department';
import UserCourseRecord from '../models/UserCourseRecord';
import Exam from '../models/Exam';
import Course from '../models/Course';
import CourseSession from '../models/CourseSession';
import sequelize, { Op } from '../models/index';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { generateAvatarUrl } from '../utils/nameProcessor';
import { SSO_IP_WHITELIST, SSO_SAFECODE, SSO_TOKEN_EXPIRY } from '../config/ssoConfig';
import * as crypto from 'crypto';

interface AuthRequest extends Request {
  user?: any;
}

export class UserController {
  async register(req: AuthRequest, res: Response) {
    try {
      const { name, email, password, department = '管理部', role = 'EMPLOYEE' } = req.body;
      
      // Check if user already exists
      const existingUser = await User.findOne({ where: { email } });
      if (existingUser) {
        return res.status(400).json({ message: 'User already exists' });
      }
      
      // Check if registering user is authenticated
      const currentUser = req.user;
      
      // Completely disallow creating new enterprise admin accounts
      if (role === 'ENTERPRISE_ADMIN') {
        return res.status(403).json({ message: 'Enterprise admin accounts cannot be created' });
      }
      
      // If role is ADMIN, ensure current user is enterprise admin
      if (role === 'ADMIN') {
        // Only allow enterprise admin to create admin accounts, or if no current user (first admin creation)
        if (currentUser && currentUser.role !== 'ENTERPRISE_ADMIN') {
          return res.status(403).json({ message: 'Only enterprise admin can create admin accounts' });
        }
      }
      
      // Hash password
      const hashedPassword = await bcrypt.hash(password, 10);
      
      // Create user with department field
      const user = await User.create({
        name,
        email,
        password: hashedPassword,
        department,
        role,
        status: 'active',
        avatar: generateAvatarUrl(name)
      });
      
      // Generate token
      const token = jwt.sign(
        { id: user.id, email: user.email, role: user.role },
        process.env.JWT_SECRET || 'your_jwt_secret_key',
        { expiresIn: process.env.JWT_EXPIRES_IN || '7d' } as jwt.SignOptions
      );
      
      // Remove password from response
      const { password: _, ...userWithoutPassword } = user.get();
      
      res.status(201).json({
        message: 'User registered successfully',
        user: userWithoutPassword,
        token
      });
    } catch (error: any) {
      res.status(400).json({ message: 'Registration failed', error: error.message });
    }
  }

  async login(req: Request, res: Response) {
    try {
      const { email, password } = req.body;
      
      console.log('Login attempt for email:', email);
      console.log('Provided password:', password);
      
      // Find user with password field included
        const user = await User.findOne({ where: { email }, attributes: { include: ['password'] } });
      if (!user) {
        console.log('User not found for email:', email);
        return res.status(401).json({ message: 'User not found' });
      }
      
      console.log('Found user:', user.email);
      console.log('Stored password hash:', user.password);
      
      // Check password
      const isPasswordValid = await bcrypt.compare(password, user.password);
      console.log('Password validation result:', isPasswordValid);
      
      if (!isPasswordValid) {
        return res.status(401).json({ message: 'Invalid password' });
      }
      
      // Check user status
      if (user.status !== 'active') {
        return res.status(403).json({ message: 'User account is suspended' });
      }
      
      // Update last active time
      await user.update({ lastActive: new Date() });
      
      // Generate token
      const token = jwt.sign(
        { id: user.id, email: user.email, role: user.role },
        process.env.JWT_SECRET || 'your_jwt_secret_key',
        { expiresIn: process.env.JWT_EXPIRES_IN || '7d' } as jwt.SignOptions
      );
      
      // Remove password from response
      const { password: _, ...userWithoutPassword } = user.get();
      
      res.status(200).json({ message: 'Login successful', user: userWithoutPassword, token });
    } catch (error: any) {
      console.error('Login error:', error);
      res.status(401).json({ message: 'Login failed', error: error.message });
    }
  }

  async ssoLogin(req: Request, res: Response) {
    try {
      console.log('=== SSO Login Request Received ===');
      // 获取客户端IP地址
      const clientIP = req.ip || req.socket.remoteAddress || '';
      console.log('Client IP:', clientIP);
      
      // IP白名单验证
      console.log('SSO IP Whitelist:', SSO_IP_WHITELIST);
      const isIPAllowed = SSO_IP_WHITELIST.some(ip =>
        clientIP.includes(ip) || clientIP === ip
      );
      console.log('Is IP Allowed:', isIPAllowed);
      
      if (!isIPAllowed) {
        console.log('Unauthorized IP address:', clientIP);
        return res.status(403).json({ message: 'Unauthorized IP address' });
      }
      
      // 从URL参数获取SSO参数
      const { loginid, timestamp, ssotoken, redirect } = req.query;
      console.log('SSO Params:', { loginid, timestamp, ssotoken, redirect });
      
      // 验证必要参数
      if (!loginid || !timestamp || !ssotoken || typeof loginid !== 'string' || typeof timestamp !== 'string' || typeof ssotoken !== 'string') {
        console.log('Invalid SSO parameters:', { loginid, timestamp, ssotoken });
        return res.status(400).json({ message: 'Invalid SSO parameters' });
      }
      
      // 验证时间戳（必须在5分钟内）
      const currentTime = Date.now();
      const requestTime = parseInt(timestamp);
      const timeDiff = Math.abs(currentTime - requestTime);
      console.log('Timestamp Validation:', { currentTime, requestTime, timeDiff, allowedDiff: 5 * 60 * 1000 });
      
      if (isNaN(requestTime) || timeDiff > 5 * 60 * 1000) {
        console.log('Invalid timestamp:', { requestTime, timeDiff });
        return res.status(400).json({ message: 'Invalid timestamp' });
      }
      
      // 验证ssotoken
      const tokenString = `${loginid}${SSO_SAFECODE}${timestamp}`;
      console.log('Token String:', tokenString);
      const expectedToken = crypto
        .createHash('md5')
        .update(tokenString)
        .digest('hex')
        .toUpperCase();
      console.log('Expected Token:', expectedToken);
      console.log('Received Token:', ssotoken.toUpperCase());
      console.log('Tokens Match:', expectedToken === ssotoken.toUpperCase());
      
      if (expectedToken !== ssotoken.toUpperCase()) {
        const errorMsg = 'Invalid ssotoken';
        console.log('SSO Login Failed:', errorMsg, { expected: expectedToken, received: ssotoken.toUpperCase() });
        return res.status(401).json({ message: errorMsg, expected: expectedToken, received: ssotoken.toUpperCase() });
      }
      
      // 从loginid生成用户信息
      const userName = `user_${loginid}`;
      const email = `user_${loginid}@example.com`;
      
      // 查找或创建用户，使用loginId作为主要查找条件
      const [user, created] = await User.findOrCreate({
        where: { loginId: loginid },
        defaults: {
          name: userName,
          email: email,
          password: await bcrypt.hash('default_password', 10), // SSO用户默认密码
          department: '管理部',
          role: 'EMPLOYEE',
          status: 'active',
          avatar: generateAvatarUrl(userName),
          loginId: loginid // 添加loginId字段，使用SSO的loginid参数
        }
      });
      
      // 如果用户已存在但没有email，更新email
      if (!created && !user.email) {
        await user.update({ email: email });
      }
      
      // 更新最后活跃时间
      await user.update({ lastActive: new Date() });
      
      // 生成JWT令牌
      const token = jwt.sign(
        { id: user.id, email: user.email, role: user.role },
        process.env.JWT_SECRET || 'your_jwt_secret_key',
        { expiresIn: process.env.JWT_EXPIRES_IN || '7d' } as jwt.SignOptions
      );
      
      // 从响应中移除密码
      const { password: _, ...userWithoutPassword } = user.get();
      
      // 无论是否有redirect参数，都返回JSON响应
      // 前端将处理跳转逻辑
      res.status(200).json({
        message: 'SSO Login successful',
        user: userWithoutPassword,
        token,
        redirect: redirect || null
      });
    } catch (error: any) {
      res.status(401).json({ message: 'SSO Login failed', error: error.message });
    }
  }

  async getProfile(req: AuthRequest, res: Response) {
    try {
      const user = await User.findByPk(req.user?.id);
      if (!user) {
        return res.status(404).json({ message: 'Profile not found' });
      }
      
      // Remove password from response
      const { password: _, ...userWithoutPassword } = user.toJSON();
      
      res.status(200).json(userWithoutPassword);
    } catch (error: any) {
      console.error('Error in getProfile:', error);
      res.status(500).json({ message: 'Failed to get profile', error: error.message });
    }
  }

  async updateProfile(req: AuthRequest, res: Response) {
    try {
      const user = await User.findByPk(req.user?.id);
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
      
      const { name, department, avatar } = req.body;
      
      await user.update({
        name,
        ...(department && { department }),
        ...(avatar && { avatar })
      });
      
      // Remove password from response
      const { password: _, ...userWithoutPassword } = user.toJSON();
      
      res.status(200).json({ 
        message: 'Profile updated successfully',
        user: userWithoutPassword 
      });
    } catch (error: any) {
      res.status(400).json({ message: 'Profile update failed', error: error.message });
    }
  }

  async getUserStats(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      
      // Initialize default stats
      let totalLearningHours = 0;
      let totalLearningMinutes = 0;
      let avgExamScore = 0;
      
      try {
        // Get total learning minutes from CourseSession table (where the actual learning duration data is stored)
        // Only sum positive duration values to avoid negative total learning minutes
        const totalSecondsResult = await CourseSession.sum('duration', {
          where: {
            userId: userId,
            duration: { [Op.gte]: 0 } // Only include positive duration values
          }
        });
        
        const totalSeconds = totalSecondsResult || 0;
        totalLearningMinutes = Math.round(totalSeconds / 60); // Convert to minutes, rounded to nearest whole number
      } catch (dbError: any) {
        console.error('Database error getting user stats from CourseSession:', dbError);
        // If table doesn't exist or other DB error, use default value
        totalLearningMinutes = 0;
      }
      
      try {
        // Get average exam score from ExamResult model
        const examResultStats = await sequelize.models.ExamResult.findOne({
          attributes: [
            [
              sequelize.fn('AVG', sequelize.col('score')),
              'avgScore'
            ],
            [
              sequelize.fn('COUNT', sequelize.col('id')),
              'examCount'
            ]
          ],
          where: {
            userId: userId,
            isPassed: { [Op.not]: null } // Only include completed exams with results
          }
        });
        
        const avgScore = parseFloat(examResultStats?.get('avgScore') as string || '0');
        const examCount = parseInt(examResultStats?.get('examCount') as string || '0');
        
        // Only calculate average if there are completed exams
        if (examCount > 0) {
          avgExamScore = Math.round(avgScore); // Round to nearest integer
        } else {
          avgExamScore = 0; // No exams taken yet
        }
      } catch (dbError: any) {
        console.error('Database error getting exam stats:', dbError);
        // If table doesn't exist or other DB error, use default value
        avgExamScore = 0;
      }
      
      res.status(200).json({
        totalLearningHours,
        totalLearningMinutes,
        avgExamScore
      });
    } catch (error: any) {
      console.error('Failed to get user stats:', error);
      res.status(200).json({
        totalLearningHours: 0,
        totalLearningMinutes: 0,
        avgExamScore: 0
      });
    }
  }

  async getAllUsers(req: Request, res: Response) {
    try {
      // Get pagination parameters from request
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const offset = (page - 1) * limit;
      
      // Get search and filter parameters from request
      const search = req.query.search as string || '';
      const department = req.query.department as string || '';
      const role = req.query.role as string || '';
      const status = req.query.status as string || '';
      
      // Build where clause for filtering and searching
      const whereClause: any = {};
      
      // Add search condition if provided
      if (search) {
        whereClause[Op.or] = [
          { name: { [Op.like]: `%${search}%` } },
          { email: { [Op.like]: `%${search}%` } }
        ];
      }
      
      // Add department filter if provided and not 'All'
      if (department && department !== 'All') {
        whereClause.department = department;
      }
      
      // Add role filter if provided and not 'All'
      if (role && role !== 'All') {
        whereClause.role = role;
      }
      
      // Add status filter if provided and not 'All'
      if (status && status !== 'All') {
        whereClause.status = status;
      }
      
      // Get total count of users with filters applied
      const total = await User.count({ where: whereClause });
      
      // Get paginated users with filters applied
      const users = await User.findAll({
        where: whereClause,
        offset,
        limit
      });
      
      // Remove passwords from response - department is already stored as name
      // Add is_active field to match frontend expectations
      const usersWithoutPasswords = users.map(user => {
        const { password: _, ...userWithoutPassword } = user.get();
        return {
          ...userWithoutPassword,
          is_active: userWithoutPassword.status === 'active'
        };
      });
      
      // Return paginated data with total count
      res.status(200).json({
        users: usersWithoutPasswords,
        total,
        page,
        limit
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get users', error: error.message });
    }
  }

  async getUserById(req: Request, res: Response) {
    try {
      const user = await User.findByPk(req.params.id);
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
      
      // Remove password from response - department is already stored as name
      // Add is_active field to match frontend expectations
      const { password: _, ...userWithoutPassword } = user.toJSON();
      
      res.status(200).json({
        ...userWithoutPassword,
        is_active: userWithoutPassword.status === 'active'
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get user', error: error.message });
    }
  }

  async updateUser(req: AuthRequest, res: Response) {
    try {
      const user = await User.findByPk(req.params.id);
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
      
      const { name, email, department, role, is_active, is_lock } = req.body;
      const currentUser = req.user;
      
      // Check if target user is enterprise admin and not the current user
      if (user.role === 'ENTERPRISE_ADMIN' && user.email !== currentUser.email) {
        return res.status(403).json({ message: 'Enterprise admin cannot be edited' });
      }
      
      // Prepare update data
      const updateData: any = {
        name,
        email,
        ...(department && { department }),
        ...(is_active !== undefined && { status: is_active ? 'active' : 'suspended' }),
        ...(is_lock !== undefined && { is_lock })
      };
      
      // Only allow role changes if current user is enterprise admin, target is not enterprise admin, and role is provided
      if (currentUser.role === 'ENTERPRISE_ADMIN' && user.role !== 'ENTERPRISE_ADMIN' && role) {
        updateData.role = role;
      }
      
      // Enterprise admin cannot change their own role
      if (user.role === 'ENTERPRISE_ADMIN' && user.email === currentUser.email) {
        delete updateData.role; // Remove role from update data
      }
      
      await user.update(updateData);
      
      // Remove password from response and add is_active field
      const { password: _, ...userWithoutPassword } = user.toJSON();
      
      res.status(200).json({ 
        message: 'User updated successfully',
        user: {
          ...userWithoutPassword,
          is_active: userWithoutPassword.status === 'active'
        } 
      });
    } catch (error: any) {
      res.status(400).json({ message: 'User update failed', error: error.message });
    }
  }

  async deleteUser(req: AuthRequest, res: Response) {
    try {
      const user = await User.findByPk(req.params.id);
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
      
      // Check if target user is enterprise admin - cannot be deleted by anyone
      if (user.role === 'ENTERPRISE_ADMIN') {
        return res.status(403).json({ message: 'Enterprise admin cannot be deleted' });
      }
      
      // Only allow deletion if current user is enterprise admin or admin
      const currentUser = req.user;
      if (currentUser.role !== 'ENTERPRISE_ADMIN' && currentUser.role !== 'ADMIN') {
        return res.status(403).json({ message: 'Insufficient permissions to delete users' });
      }
      
      await user.destroy();
      res.status(200).json({ message: 'User deleted successfully' });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to delete user', error: error.message });
    }
  }

  async changePassword(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      const { oldPassword, newPassword } = req.body;
      
      // Check if user exists
      const user = await User.findByPk(userId);
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
      
      // Verify old password
      const isPasswordValid = await bcrypt.compare(oldPassword, user.password);
      if (!isPasswordValid) {
        return res.status(401).json({ message: 'Invalid old password' });
      }
      
      // Hash new password
      const hashedPassword = await bcrypt.hash(newPassword, 10);
      
      // Update password
      await user.update({ password: hashedPassword });
      
      res.status(200).json({ message: 'Password changed successfully' });
    } catch (error: any) {
      res.status(400).json({ message: 'Password change failed', error: error.message });
    }
  }

  // Learning duration recording methods
  async startLearning(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      const { courseId } = req.params;
      
      // Check if course exists
      const course = await Course.findByPk(courseId);
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }
      
      try {
        // Create or update user course record
        const [record, created] = await UserCourseRecord.findOrCreate({
          where: {
            user_id: userId,
            course_id: courseId
          },
          defaults: {
            total_duration: 0,
            finished_duration: 0,
            is_finished: false,
            last_play_time: new Date()
          }
        });
        
        // Update last play time if record already existed
        if (!created) {
          await record.update({
            last_play_time: new Date()
          });
        }
        
        // 返回已有的累积时长
        res.status(200).json({ 
          success: true, 
          recordId: record.id, 
          accumulatedDuration: record.finished_duration 
        });
      } catch (dbError: any) {
        console.error('Database error starting learning:', dbError);
        // If table doesn't exist or other DB error, return success to frontend
        // This allows the frontend to continue functioning without learning duration tracking
        res.status(200).json({ success: true, recordId: 'mock-' + Date.now(), accumulatedDuration: 0 });
      }
    } catch (error: any) {
      console.error('Failed to start learning:', error);
      res.status(500).json({ message: 'Failed to start learning', error: error.message });
    }
  }

  async updateLearning(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      const { courseId } = req.params;
      const { duration } = req.body;
      
      try {
        // 使用update方法直接更新记录，避免先查找再更新的两次数据库操作
        await UserCourseRecord.update(
          {
            finished_duration: sequelize.literal(`finished_duration + ${duration}`),
            last_play_time: new Date()
          },
          {
            where: {
              user_id: userId,
              course_id: courseId
            }
          }
        );
      } catch (dbError: any) {
        console.error('Database error updating learning:', dbError);
        // If table doesn't exist or other DB error, just ignore
      }
      
      res.status(200).json({ success: true });
    } catch (error: any) {
      console.error('Failed to update learning:', error);
      res.status(500).json({ message: 'Failed to update learning', error: error.message });
    }
  }

  async endLearning(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      const { courseId } = req.params;
      const { duration } = req.body;
      
      try {
        // 使用update方法直接更新记录，避免先查找再更新的两次数据库操作
        await UserCourseRecord.update(
          {
            finished_duration: sequelize.literal(`finished_duration + ${duration}`),
            last_play_time: new Date()
          },
          {
            where: {
              user_id: userId,
              course_id: courseId
            }
          }
        );
      } catch (dbError: any) {
        console.error('Database error ending learning:', dbError);
        // If table doesn't exist or other DB error, just ignore
      }
      
      res.status(200).json({ success: true });
    } catch (error: any) {
      console.error('Failed to end learning:', error);
      res.status(500).json({ message: 'Failed to end learning', error: error.message });
    }
  }
  
  // Finish learning and mark course as completed
  async finishLearning(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      const { courseId } = req.params;
      const { scrollDepth } = req.body;
      
      // Check if course exists
      const course = await Course.findByPk(courseId);
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }
      
      try {
        // Update user course record to mark as completed
        await UserCourseRecord.update(
          {
            is_finished: true,
            last_play_time: new Date()
          },
          {
            where: {
              user_id: userId,
              course_id: courseId
            }
          }
        );
      } catch (dbError: any) {
        console.error('Database error finishing learning:', dbError);
        // If table doesn't exist or other DB error, return error
        return res.status(500).json({ message: 'Failed to update learning record', error: dbError.message });
      }
      
      // Return success response with course completion status
      res.status(200).json({ 
        success: true, 
        courseCompleted: true 
      });
    } catch (error: any) {
      console.error('Failed to finish learning:', error);
      res.status(500).json({ message: 'Failed to finish learning', error: error.message });
    }
  }

  // Get user learning trend data
  async getLearningTrend(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      const { days = '7' } = req.query;
      const daysToShow = parseInt(days as string);
      
      if (isNaN(daysToShow) || daysToShow <= 0) {
        return res.status(400).json({ message: 'Invalid days parameter' });
      }
      
      // Generate date range
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - daysToShow + 1);
      startDate.setHours(0, 0, 0, 0);
      
      const endDate = new Date();
      endDate.setHours(23, 59, 59, 999);
      
      // Initialize default trend data
      let trendData: Array<{ date: string; duration: number }> = [];
      
      try {
        // Get daily learning duration by date
        const dailyStats = await UserCourseRecord.findAll({
          attributes: [
            [
              sequelize.fn('DATE', sequelize.col('last_play_time')),
              'date'
            ],
            [
              sequelize.fn('SUM', sequelize.col('finished_duration')),
              'totalSeconds'
            ]
          ],
          where: {
            user_id: userId,
            last_play_time: {
              [Op.between]: [startDate, endDate]
            }
          },
          group: ['date'],
          order: [['date', 'ASC']]
        });
        
        // Format the data for frontend chart
        trendData = dailyStats.map(item => {
          const data = item.get();
          return {
            date: data.date as string,
            duration: Math.round((data.totalSeconds || 0) / 60) // Convert seconds to minutes
          };
        });
      } catch (dbError: any) {
        console.error('Database error getting learning trend:', dbError);
        // If table doesn't exist or other DB error, return empty trend data
        trendData = [];
      }
      
      res.status(200).json({ trendData });
    } catch (error: any) {
      console.error('Failed to get learning trend:', error);
      res.status(200).json({ trendData: [] });
    }
  }

  // Manual OA sync endpoint
  async syncOAUsers(req: AuthRequest, res: Response) {
    try {
      // Import OASyncService dynamically to avoid circular dependency
      const OASyncService = await import('../services/OASyncService').then(mod => mod.default);
      
      // Call the main sync task
      const syncResults = await OASyncService.mainSyncTask();
      
      // Return sync results
      res.status(200).json({
        message: 'OA user sync completed successfully',
        results: syncResults
      });
    } catch (error: any) {
      console.error('Failed to sync OA users:', error);
      res.status(500).json({
        message: 'OA user sync failed',
        error: error.message
      });
    }
  }
}