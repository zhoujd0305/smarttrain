import { Request, Response } from 'express';
import User from '../models/User';
import Department from '../models/Department';
import UserCourseRecord from '../models/UserCourseRecord';
import Exam from '../models/Exam';
import Course from '../models/Course';
import CourseSession from '../models/CourseSession';
import Notification from '../models/Notification';
import sequelize, { Op } from '../models/index';
import { QueryTypes } from 'sequelize';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { generateAvatarUrl } from '../utils/nameProcessor';
import { SSO_IP_WHITELIST, SSO_SAFECODE, SSO_TOKEN_EXPIRY } from '../config/ssoConfig';
import * as crypto from 'crypto';
import { logUserOperation } from '../utils/systemLog';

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
      
      // Generate loginId from email (remove domain part) or use a unique identifier
      const loginId = email.split('@')[0] || `user_${Date.now()}`;
      
      // Create user with department field
      const user = await User.create({
        name,
        email,
        password: hashedPassword,
        loginId,
        department,
        role,
        status: 'active',
        avatar: generateAvatarUrl(name)
      });
      
      // Generate token
      const token = jwt.sign(
        { id: user.id, email: user.email, role: user.role, name: user.name, department: user.department },
        process.env.JWT_SECRET || 'your_jwt_secret_key',
        { expiresIn: process.env.JWT_EXPIRES_IN || '7d' } as jwt.SignOptions
      );
      
      // Remove password from response
      const { password: _, ...userWithoutPassword } = user.get();

      // Log user creation
      await logUserOperation(
        req as AuthRequest,
        'USER_CREATE',
        `创建用户: ${name} (${email}), 角色: ${role}`,
        {
          targetId: user.id,
          targetType: 'USER',
          newValue: { name, email, department, role }
        }
      );

      // Log user registration
      await logUserOperation(
        req as AuthRequest,
        'USER_REGISTER',
        `用户注册: ${name} (${email}), 角色: ${role}`,
        {
          targetId: user.id,
          targetType: 'USER',
          newValue: { name, email, department, role }
        }
      );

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
      console.log('=== Login Request Received ===');
      const { email, password } = req.body;
      
      console.log('Login attempt for email:', email);
      console.log('Password provided:', password ? 'Yes' : 'No');
      
      // Validate input
      if (!email || !password) {
        console.log('Missing email or password');
        return res.status(400).json({ message: 'Email and password are required' });
      }
      
      // Find user with password field included
      const user = await User.findOne({ 
        where: { email }, 
        attributes: { include: ['password'] } 
      });
      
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
      
      // Check if user is frozen (frozen status has higher priority than OA status)
      if (user.isFrozen) {
        console.log('User account is frozen:', user.email);
        return res.status(403).json({ message: '您的培训系统账号已被冻结，无法进入培训系统，如需使用请联系系统管理员。' });
      }

      // Check user status (OA status)
      if (user.status !== 'active') {
        console.log('User account is not active:', user.email, user.status);
        return res.status(403).json({ message: 'User account is suspended' });
      }
      
      // Update last active time
      await user.update({ lastActive: new Date() });
      
      // Generate token
      const token = jwt.sign(
        { id: user.id, email: user.email, role: user.role, name: user.name, department: user.department },
        process.env.JWT_SECRET || 'your_jwt_secret_key',
        { expiresIn: process.env.JWT_EXPIRES_IN || '7d' } as jwt.SignOptions
      );
      
      // Remove password from response
      const { password: _, ...userWithoutPassword } = user.get();
      
      console.log('Login successful for user:', user.email);

      // Set user info in request for logging
      (req as AuthRequest).user = {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
        loginId: user.loginId
      };

      // Log user login
      await logUserOperation(
        req as AuthRequest,
        'USER_LOGIN',
        `用户登录: ${user.name} (${user.email})`,
        {
          targetId: user.id,
          targetType: 'USER'
        }
      );

      res.status(200).json({ message: 'Login successful', user: userWithoutPassword, token });
    } catch (error: any) {
      console.error('Login error:', error);
      console.error('Login error stack:', error.stack);
      res.status(500).json({ message: 'An unexpected error occurred', error: error.message });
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
      const { loginid, timestamp, ssotoken, user, redirect } = req.query;
      console.log('SSO Params:', { loginid, timestamp, ssotoken, user, redirect });
      
      let loginId: string;
      let email: string;
      let userName: string;
      
      // 检查是否为新格式SSO登录（带loginid、timestamp、ssotoken）
      if (loginid && timestamp && ssotoken && typeof loginid === 'string' && typeof timestamp === 'string' && typeof ssotoken === 'string') {
        console.log('Processing new format SSO login');
        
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
        loginId = loginid;
        userName = `user_${loginid}`;
        email = `user_${loginid}@example.com`;
      }
      // 检查是否为旧格式SSO登录（只有user参数）
      else if (user && typeof user === 'string') {
        console.log('Processing old format SSO login');
        loginId = user;
        userName = user;
        email = `${user}@example.com`;
      }
      // 无效的SSO参数
      else {
        console.log('Invalid SSO parameters:', { loginid, timestamp, ssotoken, user });
        return res.status(400).json({ message: 'Invalid SSO parameters' });
      }
      
      // 查找或创建用户，使用loginId作为主要查找条件
      const [userInstance, created] = await User.findOrCreate({
        where: { loginId: loginId },
        defaults: {
          name: userName,
          email: email,
          password: await bcrypt.hash('default_password', 10), // SSO用户默认密码
          department: '管理部',
          role: 'EMPLOYEE',
          status: 'active',
          avatar: generateAvatarUrl(userName),
          loginId: loginId // 添加loginId字段，使用SSO的loginid或user参数
        }
      });

      console.log('SSO Login - User found/created:', {
        userId: userInstance.id,
        email: userInstance.email,
        isFrozen: userInstance.isFrozen,
        created: created
      });

      // 如果用户已存在但没有email，更新email
      if (!created && !userInstance.email) {
        await userInstance.update({ email: email });
      }

      // Check if user is frozen (frozen status has higher priority than OA status)
      if (userInstance.isFrozen) {
        console.log('User account is frozen:', userInstance.email, 'isFrozen:', userInstance.isFrozen);
        return res.status(403).json({ message: '您的培训系统账号已被冻结，无法进入培训系统，如需使用请联系系统管理员。' });
      }

      // 更新最后活跃时间
      await userInstance.update({ lastActive: new Date() });
      
      // 生成JWT令牌
      const token = jwt.sign(
        { id: userInstance.id, email: userInstance.email, role: userInstance.role, name: userInstance.name, department: userInstance.department },
        process.env.JWT_SECRET || 'your_jwt_secret_key',
        { expiresIn: process.env.JWT_EXPIRES_IN || '7d' } as jwt.SignOptions
      );
      
      // 从响应中移除密码
      const { password: _, ...userWithoutPassword } = userInstance.get();

      // Set user info in request for logging
      (req as AuthRequest).user = {
        id: userInstance.id,
        name: userInstance.name,
        email: userInstance.email,
        role: userInstance.role,
        department: userInstance.department,
        loginId: userInstance.loginId
      };

      // Log SSO login
      await logUserOperation(
        req as AuthRequest,
        'USER_LOGIN',
        `SSO用户登录: ${userInstance.name} (${userInstance.email})`,
        {
          targetId: userInstance.id,
          targetType: 'USER',
          metadata: {
            authMethod: 'SSO',
            loginId: loginId,
            isNewUser: created,
            redirect: redirect ? String(redirect) : null
          }
        }
      );

      // 无论是否有redirect参数，都返回JSON响应
      // 前端将处理跳转逻辑
      res.status(200).json({
        message: 'SSO Login successful',
        user: userWithoutPassword,
        token,
        redirect: redirect || null
      });
    } catch (error: any) {
      console.error('SSO Login Error:', error);
      console.error('SSO Login Error Stack:', error.stack);
      res.status(500).json({ message: 'SSO Login failed', error: error.message });
    }
  }

  async getProfile(req: AuthRequest, res: Response) {
    try {
      const user = await User.findByPk(req.user?.id);
      if (!user) {
        return res.status(404).json({ message: 'Profile not found' });
      }

      // Check if user is frozen
      if (user.isFrozen) {
        console.log('User account is frozen:', user.email);
        return res.status(403).json({ message: '您的培训系统账号已被冻结，无法进入培训系统，如需使用请联系系统管理员。' });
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
      
      // Get old values before update for logging
      const oldValues = {
        name: user.name,
        department: user.department,
        avatar: user.avatar
      };
      
      await user.update({
        name,
        ...(department && { department }),
        ...(avatar && { avatar })
      });
      
      // Remove password from response
      const { password: _, ...userWithoutPassword } = user.toJSON();
      
      // Log profile update
      await logUserOperation(
        req as AuthRequest,
        'USER_UPDATE',
        `更新个人资料: ${user.name} (${user.email})`,
        {
          targetId: user.id,
          targetType: 'USER',
          oldValue: oldValues,
          newValue: { name, department, avatar }
        }
      );
      
      // Log avatar change specifically if avatar was updated
      if (avatar && avatar !== oldValues.avatar) {
        await logUserOperation(
          req as AuthRequest,
          'USER_UPDATE',
          `更换头像: ${user.name} (${user.email})`,
          {
            targetId: user.id,
            targetType: 'USER',
            oldValue: { avatar: oldValues.avatar },
            newValue: { avatar }
          }
        );
      }
      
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
      let totalLearningMinutes = 0;
      let avgExamScore = 0;
      
      try {
        // Get total learning minutes from completed courses
        // Sum of course.duration for all courses where course_progress.status = 'completed'
        const result: any = await sequelize.query(
          `SELECT COALESCE(SUM(c.duration), 0) as total_duration
           FROM course_progress cp
           JOIN courses c ON cp.course_id = c.id
           WHERE cp.user_id = :userId AND cp.status = 'completed'`,
          {
            replacements: { userId },
            type: QueryTypes.SELECT,
          }
        );

        totalLearningMinutes = parseInt(result[0]?.total_duration) || 0;
      } catch (dbError: any) {
        console.error('Database error getting user stats from CourseProgress:', dbError);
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
        totalLearningMinutes,
        avgExamScore
      });
    } catch (error: any) {
      console.error('Failed to get user stats:', error);
      res.status(200).json({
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
      const frozen = req.query.frozen as string || '';

      // Get sort parameters from request
      const sortField = req.query.sortField as string || null;
      const sortOrder = (req.query.sortOrder as string) || 'desc';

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

      // Add frozen filter if provided
      if (frozen === 'frozen') {
        whereClause.isFrozen = true;
      } else if (frozen === 'unfrozen') {
        whereClause.isFrozen = false;
      }
      
      // Build order clause for sorting
      let order: any[] = [];
      if (sortField) {
        // Map frontend field names to database column names
        const fieldMapping: { [key: string]: string } = {
          'name': 'name',
          'lastActive': 'last_active'
        };
        const dbField = fieldMapping[sortField];
        if (dbField) {
          // For last_active field, sort NULL values to the end
          if (sortField === 'lastActive') {
            // Use sequelize.literal to create custom ORDER BY clause
            // NULL values will be placed at the end regardless of sort order
            const nullsLastOrder = sortOrder === 'asc' 
              ? sequelize.literal(`CASE WHEN last_active IS NULL THEN 1 ELSE 0 END, last_active ASC`)
              : sequelize.literal(`CASE WHEN last_active IS NULL THEN 1 ELSE 0 END, last_active DESC`);
            order.push(nullsLastOrder);
          } else {
            order.push([dbField, sortOrder.toUpperCase()]);
          }
        }
      }
      
      // Get total count of users with filters applied
      const total = await User.count({ where: whereClause });
      
      // Get paginated users with filters and sorting applied
      const findOptions: any = {
        where: whereClause,
        offset,
        limit
      };
      
      // Add order if specified
      if (order.length > 0) {
        findOptions.order = order;
      }
      
      const users = await User.findAll(findOptions);
      
      // Remove passwords from response - department is already stored as name
      // Add is_active field to match frontend expectations
      const usersWithoutPasswords = users.map(user => {
        const { password: _, ...userWithoutPassword } = user.get();
        return {
          ...userWithoutPassword,
          is_active: userWithoutPassword.status === 'active',
          isFrozen: userWithoutPassword.isFrozen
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
        is_active: userWithoutPassword.status === 'active',
        isFrozen: userWithoutPassword.isFrozen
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
      
      const { name, email, department, role, is_active, is_frozen } = req.body;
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
      };

      // Only enterprise admin can update frozen status
      if (is_frozen !== undefined && currentUser.role === 'ENTERPRISE_ADMIN') {
        updateData.isFrozen = is_frozen;
      }
      
      // Only allow role changes if current user is enterprise admin, target is not enterprise admin, and role is provided
      if (currentUser.role === 'ENTERPRISE_ADMIN' && user.role !== 'ENTERPRISE_ADMIN' && role) {
        updateData.role = role;
      }
      
      // Enterprise admin cannot change their own role
      if (user.role === 'ENTERPRISE_ADMIN' && user.email === currentUser.email) {
        delete updateData.role; // Remove role from update data
      }
      
      // Get old values before update for logging
      const oldValues = {
        name: user.name,
        email: user.email,
        department: user.department,
        role: user.role,
        status: user.status,
        isFrozen: user.isFrozen
      };

      await user.update(updateData);

      // Log user update
      await logUserOperation(
        req as AuthRequest,
        'USER_UPDATE',
        `更新用户: ${user.name} (${user.email})`,
        {
          targetId: user.id,
          targetType: 'USER',
          oldValue: oldValues,
          newValue: updateData
        }
      );

      // Log role change if role was updated
      if (role && role !== oldValues.role) {
        await logUserOperation(
          req as AuthRequest,
          'USER_ROLE_CHANGE',
          `变更用户角色: ${user.name} (${user.email}), 从 ${oldValues.role} 变更为 ${role}`,
          {
            targetId: user.id,
            targetType: 'USER',
            oldValue: { role: oldValues.role },
            newValue: { role }
          }
        );
      }

      // Log status change if status was updated
      if (is_active !== undefined && (is_active ? 'active' : 'suspended') !== oldValues.status) {
        const newStatus = is_active ? 'active' : 'suspended';
        await logUserOperation(
          req as AuthRequest,
          'USER_STATUS_CHANGE',
          `变更用户OA状态: ${user.name} (${user.email}), 从 ${oldValues.status} 变更为 ${newStatus}`,
          {
            targetId: user.id,
            targetType: 'USER',
            oldValue: { status: oldValues.status },
            newValue: { status: newStatus }
          }
        );
      }

      // Log frozen status change if frozen status was updated
      if (is_frozen !== undefined && is_frozen !== oldValues.isFrozen && currentUser.role === 'ENTERPRISE_ADMIN') {
        await logUserOperation(
          req as AuthRequest,
          'USER_FROZEN_CHANGE',
          `变更用户冻结状态: ${user.name} (${user.email}), 从 ${oldValues.isFrozen ? '已冻结' : '未冻结'} 变更为 ${is_frozen ? '已冻结' : '未冻结'}`,
          {
            targetId: user.id,
            targetType: 'USER',
            oldValue: { isFrozen: oldValues.isFrozen },
            newValue: { isFrozen: is_frozen }
          }
        );
      }

      // Remove password from response and add is_active field
      const { password: _, ...userWithoutPassword } = user.toJSON();

      res.status(200).json({
        message: 'User updated successfully',
        user: {
          ...userWithoutPassword,
          is_active: userWithoutPassword.status === 'active',
          isFrozen: userWithoutPassword.isFrozen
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

      const userId = req.params.id;

      // Delete related records in order to avoid foreign key constraint violations
      // 1. Delete notifications
      await Notification.destroy({ where: { userId: userId } });

      // 2. Delete post reactions
      await sequelize.models.PostReaction.destroy({ where: { user_id: userId } });

      // 3. Delete communication posts (where user is the author)
      await sequelize.models.CommunicationPost.destroy({ where: { user_id: userId } });

      // 4. Delete exam results
      await sequelize.models.ExamResult.destroy({ where: { userId: userId } });

      // 5. Delete user course records
      await UserCourseRecord.destroy({ where: { user_id: userId } });

      // 6. Delete exams created by user
      await Exam.destroy({ where: { user_id: userId } });

      // 7. Delete course sessions
      await CourseSession.destroy({ where: { userId: userId } });

      // 8. Delete course progress
      await sequelize.models.CourseProgress.destroy({ where: { user_id: userId } });

      // 9. Delete point logs
      await sequelize.models.PointLog.destroy({ where: { userId: userId } });

      // 10. Delete point orders
      await sequelize.models.PointOrder.destroy({ where: { userId: userId } });

      // 11. Delete consent records
      await sequelize.models.ConsentRecord.destroy({ where: { userId: userId } });

      // 12. Delete exam exempts
      await sequelize.models.ExamExempt.destroy({ where: { user_id: userId } });

      // 13. Delete document tasks
      await sequelize.models.DocumentTask.destroy({ where: { userId: userId } });

      // 14. Delete notification dedup records
      await sequelize.models.NotificationDedup.destroy({ where: { userId: userId } });

      // 15. Clear userId in system logs (preserve audit trail, set to null)
      await sequelize.models.SystemLog.update({ userId: null }, { where: { userId: userId } });

      // 16. Delete user notification settings
      await sequelize.models.UserNotificationSettings.destroy({ where: { userId: userId } });

      // 17. Delete presence check tasks
      await sequelize.models.PresenceCheckTask.destroy({ where: { userId: userId } });

      // 18. Delete exam learning reports
      await sequelize.models.ExamLearningReport.destroy({ where: { userId: userId } });

      // Get user info before deletion for logging
      const userInfo = {
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department
      };

      // Finally, delete the user
      await user.destroy();

      // Log user deletion
      await logUserOperation(
        req as AuthRequest,
        'USER_DELETE',
        `删除用户: ${userInfo.name} (${userInfo.email})`,
        {
          targetId: userId,
          targetType: 'USER',
          oldValue: userInfo
        }
      );

      res.status(200).json({ message: 'User deleted successfully' });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to delete user', error: error.message });
    }
  }

  // 验证密码强度 - 使用静态方法避免this绑定问题
  private static validatePasswordStrength(password: string): { valid: boolean; message: string } {
    if (password.length < 8) {
      return { valid: false, message: '密码长度不能少于8个字符' };
    }
    if (!/[a-z]/.test(password)) {
      return { valid: false, message: '密码必须包含小写字母' };
    }
    if (!/[A-Z]/.test(password)) {
      return { valid: false, message: '密码必须包含大写字母' };
    }
    if (!/[0-9]/.test(password)) {
      return { valid: false, message: '密码必须包含数字' };
    }
    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      return { valid: false, message: '密码必须包含特殊符号' };
    }
    return { valid: true, message: '' };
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

      // 验证新密码强度
      const strengthCheck = UserController.validatePasswordStrength(newPassword);
      if (!strengthCheck.valid) {
        return res.status(400).json({ message: strengthCheck.message });
      }

      // Hash new password
      const hashedPassword = await bcrypt.hash(newPassword, 10);

      // Update password
      await user.update({ password: hashedPassword });

      await logUserOperation(
        req as AuthRequest,
        'PASSWORD_CHANGE',
        `修改密码: ${user.name} (${user.email})`,
        {
          targetId: user.id,
          targetType: 'USER'
        }
      );

      res.status(200).json({ message: 'Password changed successfully' });
    } catch (error: any) {
      res.status(400).json({ message: 'Password change failed', error: error.message });
    }
  }

  // 设置密保问题
  async setSecurityQuestion(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      const { securityQuestion, securityAnswer, password } = req.body;

      // 验证必填字段
      if (!securityQuestion || !securityAnswer || !password) {
        return res.status(400).json({ message: '密保问题、答案和密码都是必填项' });
      }

      // 查找用户
      const user = await User.findByPk(userId);
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      // 验证密码
      const isPasswordValid = await bcrypt.compare(password, user.password);
      if (!isPasswordValid) {
        return res.status(401).json({ message: '密码不正确' });
      }

      // 哈希密保答案
      const hashedAnswer = await bcrypt.hash(securityAnswer.toLowerCase().trim(), 10);

      // 更新密保问题
      await user.update({
        securityQuestion,
        securityAnswer: hashedAnswer
      });

      await logUserOperation(
        req as AuthRequest,
        'SETTINGS_UPDATE',
        `设置密保问题: ${user.name} (${user.email})`,
        {
          targetId: user.id,
          targetType: 'USER'
        }
      );

      res.status(200).json({ message: '密保问题设置成功' });
    } catch (error: any) {
      res.status(400).json({ message: '设置密保问题失败', error: error.message });
    }
  }

  // 获取密保问题（用于忘记密码流程）
  async getSecurityQuestion(req: Request, res: Response) {
    try {
      const { email } = req.query;

      if (!email) {
        return res.status(400).json({ message: '邮箱地址不能为空' });
      }

      const user = await User.findOne({ where: { email: email as string } });
      if (!user) {
        return res.status(404).json({ message: '用户不存在' });
      }

      // 检查是否设置了密保问题
      if (!user.securityQuestion) {
        return res.status(400).json({ message: '该用户未设置密保问题，请联系管理员重置密码' });
      }

      res.status(200).json({
        securityQuestion: user.securityQuestion
      });
    } catch (error: any) {
      res.status(500).json({ message: '获取密保问题失败', error: error.message });
    }
  }

  // 验证密保答案并重置密码
  async verifySecurityAnswer(req: Request, res: Response) {
    try {
      const { email, securityAnswer, newPassword } = req.body;

      if (!email || !securityAnswer || !newPassword) {
        return res.status(400).json({ message: '邮箱、密保答案和新密码都是必填项' });
      }

      const user = await User.findOne({ where: { email } });
      if (!user) {
        return res.status(404).json({ message: '用户不存在' });
      }

      // 检查是否设置了密保答案
      if (!user.securityAnswer) {
        return res.status(400).json({ message: '该用户未设置密保问题' });
      }

      // 验证密保答案
      const isAnswerValid = await bcrypt.compare(securityAnswer.toLowerCase().trim(), user.securityAnswer);
      if (!isAnswerValid) {
        return res.status(401).json({ message: '密保答案不正确' });
      }

      // 验证新密码强度
      const strengthCheck = UserController.validatePasswordStrength(newPassword);
      if (!strengthCheck.valid) {
        return res.status(400).json({ message: strengthCheck.message });
      }

      // 哈希新密码
      const hashedPassword = await bcrypt.hash(newPassword, 10);

      // 更新密码
      await user.update({ password: hashedPassword });

      // 设置请求用户信息用于日志
      (req as AuthRequest).user = {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
        loginId: user.loginId
      };

      await logUserOperation(
        req as AuthRequest,
        'PASSWORD_RESET',
        `通过密保问题重置密码: ${user.name} (${user.email})`,
        {
          targetId: user.id,
          targetType: 'USER'
        }
      );

      res.status(200).json({ message: '密码重置成功' });
    } catch (error: any) {
      res.status(500).json({ message: '密码重置失败', error: error.message });
    }
  }

  // 获取当前用户的密保问题状态
  async getSecurityQuestionStatus(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;

      const user = await User.findByPk(userId);
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      res.status(200).json({
        hasSecurityQuestion: !!user.securityQuestion,
        securityQuestion: user.securityQuestion
      });
    } catch (error: any) {
      res.status(500).json({ message: '获取密保问题状态失败', error: error.message });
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
        // Get daily learning duration from completed courses
        // Group by completion date, sum course.duration
        // Use TO_CHAR to ensure date is returned as string (YYYY-MM-DD) for frontend parsing
        const dailyStats: any[] = await sequelize.query(
          `SELECT TO_CHAR(DATE(cp.completed_at), 'YYYY-MM-DD') as date, SUM(c.duration) as total_duration
           FROM course_progress cp
           JOIN courses c ON cp.course_id = c.id
           WHERE cp.user_id = :userId
             AND cp.status = 'completed'
             AND cp.completed_at BETWEEN :startDate AND :endDate
           GROUP BY DATE(cp.completed_at)
           ORDER BY DATE(cp.completed_at) ASC`,
          {
            replacements: { userId, startDate, endDate },
            type: QueryTypes.SELECT,
          }
        );

        console.log('[学习趋势] 查询结果:', dailyStats);

        // Format the data for frontend chart
        trendData = dailyStats.map((item: any) => {
          return {
            date: item.date as string,
            duration: parseInt(item.total_duration) || 0
          };
        });

        console.log('[学习趋势] 格式化后数据:', trendData);
      } catch (dbError: any) {
        console.error('Database error getting learning trend:', dbError);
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

  // Batch create users endpoint
  async batchCreateUsers(req: AuthRequest, res: Response) {
    try {
      const { users } = req.body;
      const currentUser = req.user;

      if (!Array.isArray(users) || users.length === 0) {
        return res.status(400).json({ message: '用户列表不能为空' });
      }

      if (users.length > 100) {
        return res.status(400).json({ message: '单次最多支持创建100个用户' });
      }

      // Get all departments for validation
      let departmentNames: string[] = [];
      try {
        const departments = await Department.findAll({
          attributes: ['name']
        });
        departmentNames = departments.map(d => d.get('name') as string);
        console.log('Available departments:', departmentNames);
        // If no departments found in database, use default list
        if (departmentNames.length === 0) {
          console.log('No departments found in database, using default list');
          departmentNames = ['财务部', '场地运营部', '多元化经营部', '副总经理室', '人事行政部', '市场部', '文娱商务活动部', '舞台技术部', '香港', '雅辰-总经理室', '演艺节目部', '业务发展及合约部', '资产管理部', '资产管理部-工程', '总经理室', '管理部'];
        }
      } catch (deptError) {
        console.error('Failed to fetch departments:', deptError);
        // If departments table doesn't exist or has errors, use default list
        departmentNames = ['财务部', '场地运营部', '多元化经营部', '副总经理室', '人事行政部', '市场部', '文娱商务活动部', '舞台技术部', '香港', '雅辰-总经理室', '演艺节目部', '业务发展及合约部', '资产管理部', '资产管理部-工程', '总经理室', '管理部'];
      }

      const results = {
        success: [] as any[],
        failed: [] as any[],
        total: users.length,
        successCount: 0,
        failedCount: 0
      };

      // Process each user
      for (let i = 0; i < users.length; i++) {
        const userData = users[i];
        const { name, email, password, department, role = 'EMPLOYEE' } = userData;

        // Validate required fields
        if (!name || !email || !password) {
          results.failed.push({
            index: i,
            data: userData,
            error: '用户名、邮箱和密码为必填项'
          });
          continue;
        }

        // Validate email format
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
          results.failed.push({
            index: i,
            data: userData,
            error: '邮箱格式不正确'
          });
          continue;
        }

        // Validate password strength
        if (password.length < 8) {
          results.failed.push({
            index: i,
            data: userData,
            error: '密码长度不能少于8位'
          });
          continue;
        }

        // Check if email already exists
        const existingUser = await User.findOne({ where: { email } });
        if (existingUser) {
          results.failed.push({
            index: i,
            data: userData,
            error: '邮箱已被注册'
          });
          continue;
        }

        // Validate department if provided
        if (department && !departmentNames.includes(department)) {
          results.failed.push({
            index: i,
            data: userData,
            error: `部门"${department}"不存在`
          });
          continue;
        }

        // Validate role
        if (!['EMPLOYEE', 'ADMIN'].includes(role)) {
          results.failed.push({
            index: i,
            data: userData,
            error: '角色必须是 EMPLOYEE 或 ADMIN'
          });
          continue;
        }

        try {
          // Hash password
          const hashedPassword = await bcrypt.hash(password, 10);
          
          // Generate loginId from email
          const loginId = email.split('@')[0] || `user_${Date.now()}`;
          
          // Create user
          const newUser = await User.create({
            name,
            email,
            password: hashedPassword,
            loginId,
            department: department || '管理部',
            role,
            status: 'active',
            avatar: generateAvatarUrl(name)
          });

          const { password: _, ...userWithoutPassword } = newUser.get();
          results.success.push(userWithoutPassword);
          results.successCount++;

          // Log user creation
          await logUserOperation(
            req,
            'USER_CREATE',
            `批量创建用户: ${name} (${email}), 角色: ${role}`,
            {
              targetId: newUser.id,
              targetType: 'USER',
              newValue: { name, email, department, role }
            }
          );
        } catch (error: any) {
          results.failed.push({
            index: i,
            data: userData,
            error: error.message || '创建用户失败'
          });
        }
      }

      results.failedCount = results.failed.length;

      // Log batch operation
      await logUserOperation(
        req,
        'USER_CREATE',
        `批量创建用户完成: 成功 ${results.successCount} 个, 失败 ${results.failedCount} 个`,
        {
          targetType: 'USER',
          metadata: {
            totalCount: results.total,
            successCount: results.successCount,
            failedCount: results.failedCount
          }
        }
      );

      res.status(200).json({
        message: `批量创建完成: 成功 ${results.successCount} 个, 失败 ${results.failedCount} 个`,
        results
      });
    } catch (error: any) {
      console.error('Batch create users error:', error);
      res.status(500).json({
        message: '批量创建用户失败',
        error: error.message
      });
    }
  }

  // Export all users to CSV
  async exportUsers(req: AuthRequest, res: Response) {
    try {
      // Get search and filter parameters from request
      const search = req.query.search as string || '';
      const department = req.query.department as string || '';
      const role = req.query.role as string || '';
      const status = req.query.status as string || '';
      const frozen = req.query.frozen as string || '';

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

      // Add frozen filter if provided
      if (frozen === 'frozen') {
        whereClause.isFrozen = true;
      } else if (frozen === 'unfrozen') {
        whereClause.isFrozen = false;
      }

      // Get all users with filters applied (no pagination for export)
      const users = await User.findAll({
        where: whereClause,
        order: [['name', 'ASC']]
      });

      // Define CSV headers
      const headers = ['用户名', '邮箱', '部门', '角色', 'OA状态', '冻结状态', '最后活跃时间'];

      // Map users to CSV rows
      const rows = users.map(user => {
        const userData = user.get();
        return [
          userData.name || '',
          userData.email || '',
          userData.department || '',
          userData.role === 'ENTERPRISE_ADMIN' ? '企业管理员' : 
            userData.role === 'ADMIN' ? '培训管理员' : '普通学员',
          userData.status === 'active' ? '已激活' : '已停用',
          userData.isFrozen ? '已冻结' : '未冻结',
          userData.lastActive ? new Date(userData.lastActive).toLocaleString('zh-CN') : '从未活跃'
        ];
      });

      // Convert to CSV format with BOM for Excel compatibility
      const BOM = '\uFEFF';
      const csvContent = BOM + [
        headers.join(','),
        ...rows.map(row => row.map(cell => {
          // Escape cells that contain commas, quotes, or newlines
          const cellStr = String(cell);
          if (cellStr.includes(',') || cellStr.includes('"') || cellStr.includes('\n')) {
            return `"${cellStr.replace(/"/g, '""')}"`;
          }
          return cellStr;
        }).join(','))
      ].join('\n');

      // Set response headers for CSV download
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const filename = `用户名单_${timestamp}.csv`;
      
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
      
      // Send CSV content
      res.status(200).send(csvContent);

      // Log export operation
      await logUserOperation(
        req,
        'USER_EXPORT',
        `导出用户名单: 共 ${users.length} 条记录`,
        {
          targetType: 'USER',
          metadata: {
            exportCount: users.length,
            filters: { search, department, role, status, frozen }
          }
        }
      );
    } catch (error: any) {
      console.error('Export users error:', error);
      res.status(500).json({
        message: '导出用户名单失败',
        error: error.message
      });
    }
  }

  // Get user sensitive info (password, security question/answer) - only for ENTERPRISE_ADMIN
  async getUserSensitiveInfo(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const { secondaryPassword } = req.body;
      
      // Verify secondary password
      const SECONDARY_PASSWORD = 'Qiantan31@666';
      if (secondaryPassword !== SECONDARY_PASSWORD) {
        return res.status(403).json({ message: '二级验证密码错误' });
      }
      
      // Get user with sensitive fields
      const user = await User.findByPk(id, {
        attributes: ['id', 'name', 'email', 'department', 'password', 'securityQuestion', 'securityAnswer']
      });
      
      if (!user) {
        return res.status(404).json({ message: '用户不存在' });
      }
      
      // Log the access to sensitive info
      await logUserOperation(
        req,
        'VIEW',
        `查看用户敏感信息: ${user.name} (${user.email})`,
        {
          targetType: 'USER',
          targetId: id,
          metadata: {
            viewedFields: ['password', 'securityQuestion', 'securityAnswer']
          }
        }
      );
      
      res.status(200).json({
        id: user.id,
        name: user.name,
        email: user.email,
        department: user.department,
        password: user.password,
        securityQuestion: user.securityQuestion,
        securityAnswer: user.securityAnswer
      });
    } catch (error: any) {
      console.error('Get user sensitive info error:', error);
      res.status(500).json({
        message: '获取用户敏感信息失败',
        error: error.message
      });
    }
  }

  // 管理员重置用户密码
  async adminResetPassword(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const { password } = req.body;
      const currentUser = req.user;

      // 验证当前用户权限（只有企业管理员和管理员可以重置密码）
      if (!currentUser || (currentUser.role !== 'ENTERPRISE_ADMIN' && currentUser.role !== 'ADMIN')) {
        return res.status(403).json({ message: '无权执行此操作' });
      }

      // 查找目标用户
      const user = await User.findByPk(id);
      if (!user) {
        return res.status(404).json({ message: '用户不存在' });
      }

      // 不能重置企业管理员密码（除非是本人）
      if (user.role === 'ENTERPRISE_ADMIN' && user.id !== currentUser.id) {
        return res.status(403).json({ message: '不能重置企业管理员密码' });
      }

      // 验证密码强度
      const strengthCheck = UserController.validatePasswordStrength(password);
      if (!strengthCheck.valid) {
        return res.status(400).json({ message: strengthCheck.message });
      }

      // 哈希新密码
      const hashedPassword = await bcrypt.hash(password, 10);

      // 更新密码
      await user.update({ password: hashedPassword });

      // 记录密码重置日志，使用 PASSWORD_RESET 操作类型
      await logUserOperation(
        req as AuthRequest,
        'PASSWORD_RESET',
        `重置用户密码: ${user.name} (${user.email})`,
        {
          targetId: user.id,
          targetType: 'USER',
          metadata: {
            resetBy: currentUser.name,
            resetByEmail: currentUser.email,
            resetByRole: currentUser.role
          }
        }
      );

      res.status(200).json({ message: '密码重置成功' });
    } catch (error: any) {
      console.error('Admin reset password error:', error);
      res.status(500).json({
        message: '密码重置失败',
        error: error.message
      });
    }
  }

  /**
   * AI生成头像
   */
  async generateAvatar(req: AuthRequest, res: Response): Promise<void> {
    try {
      // 检查用户是否已认证
      if (!req.user) {
        res.status(401).json({ success: false, error: '请先登录' });
        return;
      }

      const { prompt } = req.body;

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
                    text: `生成一个头像图片：${prompt}。要求：正方形比例，适合作为用户头像，清晰度高。`
                  }
                ]
              }
            ]
          },
          parameters: {
            negative_prompt: '低分辨率，低画质，肢体畸形，手指畸形，画面过饱和，蜡像感，人脸无细节，过度光滑，画面具有AI感。构图混乱。文字模糊，扭曲。',
            prompt_extend: true,
            watermark: false,
            size: '1024*1024'
          }
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.error('AI avatar generation failed:', errorData);
        res.status(500).json({ success: false, error: 'AI头像生成失败，请稍后重试' });
        return;
      }

      const data: any = await response.json();

      // 提取生成的图片URL
      const imageUrl = data.output?.choices?.[0]?.message?.content?.[0]?.image;

      if (!imageUrl) {
        res.status(500).json({ success: false, error: '未能获取生成的头像' });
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
      console.error('Failed to generate avatar:', error);
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * 保存AI生成的头像到本地
   */
  async saveGeneratedAvatar(req: AuthRequest, res: Response): Promise<void> {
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

      // 保存到avatars目录
      const path = require('path');
      const fs = require('fs');
      const { v4: uuidv4 } = require('uuid');
      
      const avatarDir = path.resolve(__dirname, '../../uploads/avatars');
      if (!fs.existsSync(avatarDir)) {
        fs.mkdirSync(avatarDir, { recursive: true });
      }

      const filename = `${uuidv4()}.png`;
      const filePath = path.join(avatarDir, filename);
      
      fs.writeFileSync(filePath, Buffer.from(imageBuffer));

      // 生成访问URL
      const avatarUrl = `/uploads/avatars/${filename}`;

      res.json({
        success: true,
        data: {
          imageUrl: avatarUrl,
          filename: filename
        }
      });
    } catch (error) {
      console.error('Failed to save generated avatar:', error);
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * 重置用户头像为基于姓名的默认头像
   */
  async resetAvatar(req: AuthRequest, res: Response): Promise<void> {
    try {
      // 检查用户是否已认证
      if (!req.user) {
        res.status(401).json({ success: false, error: '请先登录' });
        return;
      }

      const user = await User.findByPk(req.user.id);
      if (!user) {
        res.status(404).json({ success: false, error: '用户不存在' });
        return;
      }

      // 获取旧头像用于日志记录
      const oldAvatar = user.avatar;

      // 生成基于用户姓名的默认头像
      const newAvatar = generateAvatarUrl(user.name);

      // 更新用户头像
      await user.update({ avatar: newAvatar });

      // 记录头像重置操作
      await logUserOperation(
        req as AuthRequest,
        'USER_UPDATE',
        `重置头像: ${user.name} (${user.email})`,
        {
          targetId: user.id,
          targetType: 'USER',
          oldValue: { avatar: oldAvatar },
          newValue: { avatar: newAvatar }
        }
      );

      res.json({
        success: true,
        message: '头像重置成功',
        data: {
          avatar: newAvatar
        }
      });
    } catch (error) {
      console.error('Failed to reset avatar:', error);
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }
}