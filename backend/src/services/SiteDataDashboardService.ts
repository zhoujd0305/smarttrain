import User from '../models/User';
import Course from '../models/Course';
import Exam from '../models/Exam';
import ExamResult from '../models/ExamResult';
import PointLog from '../models/PointLog';
import PointOrder from '../models/PointOrder';
import SystemLog from '../models/SystemLog';
import CourseSession from '../models/CourseSession';
import UserCourseRecord from '../models/UserCourseRecord';
import CourseProgress from '../models/CourseProgress';
import sequelize from '../models/index';
import { Op, Sequelize, QueryTypes } from 'sequelize';

class SiteDataDashboardService {
  /**
   * 获取仪表盘概览数据
   */
  async getDashboardOverview() {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    // 自然周口径：本周一 00:00:00（周日为 0，周一为 1）
    const weekAgo = new Date(today);
    weekAgo.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    const monthAgo = new Date(today);
    monthAgo.setMonth(monthAgo.getMonth() - 1);

    // 总用户数
    const totalUsers = await User.count();

    // 今日活跃用户
    const todayActiveUsers = await SystemLog.count({
      distinct: true,
      col: 'userId',
      where: {
        operationType: 'USER_LOGIN',
        createdAt: { [Op.gte]: today },
      },
    });

    // 本周活跃用户
    const weekActiveUsers = await SystemLog.count({
      distinct: true,
      col: 'userId',
      where: {
        operationType: 'USER_LOGIN',
        createdAt: { [Op.gte]: weekAgo },
      },
    });

    // 本月新用户
    const monthNewUsers = await User.count({
      where: {
        createdAt: { [Op.gte]: monthAgo },
      },
    });

    // 总课程数
    const totalCourses = await Course.count();

    // 总考试数（只统计有效的正在进行中的考试：未删除、未到期、有题目、非草稿）
    const totalExams = await Exam.count({
      where: {
        isDeleted: false,
        deadline: { [Op.gte]: now },
        totalQuestions: { [Op.gt]: 0 },
        status: { [Op.ne]: 'draft' },
      },
    });

    // 今日学习时长（分钟）- 基于已完成课程的要求时长
    const todayResult: any = await sequelize.query(
      `SELECT COALESCE(SUM(c.duration), 0) as total
       FROM course_progress cp
       JOIN courses c ON cp.course_id = c.id
       WHERE cp.status = 'completed' AND cp.completed_at >= :today`,
      {
        replacements: { today },
        type: QueryTypes.SELECT,
      }
    );
    const todayLearningDuration = parseInt(todayResult[0]?.total) || 0;

    // 本周学习时长（分钟）
    const weekResult: any = await sequelize.query(
      `SELECT COALESCE(SUM(c.duration), 0) as total
       FROM course_progress cp
       JOIN courses c ON cp.course_id = c.id
       WHERE cp.status = 'completed' AND cp.completed_at >= :weekAgo`,
      {
        replacements: { weekAgo },
        type: QueryTypes.SELECT,
      }
    );
    const weekLearningDuration = parseInt(weekResult[0]?.total) || 0;

    // 积分发放总数
    const totalPointsIssued = await PointLog.sum('amount', {
      where: { type: 'EARN' },
    }) || 0;

    // 积分消费总数
    const totalPointsSpent = await PointLog.sum('amount', {
      where: { type: 'SPEND' },
    }) || 0;

    return {
      users: {
        total: totalUsers,
        todayActive: todayActiveUsers,
        weekActive: weekActiveUsers,
        monthNew: monthNewUsers,
      },
      content: {
        totalCourses,
        totalExams,
      },
      learning: {
        todayDuration: todayLearningDuration,
        weekDuration: weekLearningDuration,
      },
      points: {
        totalIssued: totalPointsIssued,
        totalSpent: Math.abs(totalPointsSpent),
      },
    };
  }

  /**
   * 获取用户活跃趋势（最近30天）
   */
  async getUserActivityTrend(days: number = 30) {
    const data: Array<{ date: string; activeUsers: number; newUsers: number; logins: number }> = [];
    const today = new Date();

    for (let i = days - 1; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      const dayEnd = new Date(dayStart);
      dayEnd.setDate(dayEnd.getDate() + 1);

      // 活跃用户
      const activeUsers = await SystemLog.count({
        distinct: true,
        col: 'userId',
        where: {
          operationType: 'USER_LOGIN',
          createdAt: { [Op.between]: [dayStart, dayEnd] },
        },
      });

      // 新用户
      const newUsers = await User.count({
        where: {
          createdAt: { [Op.between]: [dayStart, dayEnd] },
        },
      });

      // 登录次数
      const logins = await SystemLog.count({
        where: {
          operationType: 'USER_LOGIN',
          createdAt: { [Op.between]: [dayStart, dayEnd] },
        },
      });

      data.push({
        date: dateStr,
        activeUsers,
        newUsers,
        logins,
      });
    }

    return data;
  }

  /**
   * 获取部门考试统计
   */
  async getDepartmentExamStats() {
    try {
      // 获取所有考试结果
      const examResults = await ExamResult.findAll({
        attributes: ['userId', 'score', 'isPassed'],
      });

      // 如果没有考试结果，返回空数组
      if (!examResults || examResults.length === 0) {
        return [];
      }

      // 获取所有相关用户
      const userIds = [...new Set(examResults.map((r: any) => r.userId).filter(Boolean))];
      
      // 如果没有有效用户ID，返回空数组
      if (userIds.length === 0) {
        return [];
      }

      const users = await User.findAll({
        where: { id: { [Op.in]: userIds } },
        attributes: ['id', 'department'],
      });

      // 创建用户ID到部门的映射
      const userDeptMap = new Map(users.map((u) => [u.id, u.department || '未分配']));

      const departmentStats: Record<string, {
        department: string;
        participantCount: number;
        avgScore: number;
        passRate: number;
        totalExams: number;
      }> = {};

      examResults.forEach((result: any) => {
        if (!result.userId) return;
        
        const dept = userDeptMap.get(result.userId) || '未分配';
        if (!departmentStats[dept]) {
          departmentStats[dept] = {
            department: dept,
            participantCount: 0,
            avgScore: 0,
            passRate: 0,
            totalExams: 0,
          };
        }
        departmentStats[dept].participantCount++;
        departmentStats[dept].avgScore += result.score || 0;
        if (result.isPassed) {
          departmentStats[dept].passRate++;
        }
        departmentStats[dept].totalExams++;
      });

      // 计算平均值并排序
      const result = Object.values(departmentStats).map((dept) => ({
        ...dept,
        avgScore: dept.participantCount > 0 ? Math.round((dept.avgScore / dept.participantCount) * 10) / 10 : 0,
        passRate: dept.participantCount > 0 ? Math.round((dept.passRate / dept.participantCount) * 1000) / 10 : 0,
      }));

      return result.sort((a, b) => b.avgScore - a.avgScore);
    } catch (error) {
      console.error('[SiteDataDashboardService] getDepartmentExamStats error:', error);
      return [];
    }
  }

  /**
   * 获取积分排行榜
   * 使用用户当前积分余额(pointBalance)排序，与积分管理中的剩余积分一致
   */
  async getPointsLeaderboard(limit: number = 10) {
    // 直接使用 User 表的 point_balance 字段获取当前剩余积分
    const users = await User.findAll({
      attributes: ['id', 'name', 'department', 'pointBalance'],
      where: {
        pointBalance: {
          [Op.gt]: 0, // 只查询积分大于0的用户
        },
      },
      order: [['point_balance', 'DESC']],
      limit,
      raw: true,
    });

    return users.map((user: any, index: number) => ({
      rank: index + 1,
      userId: user.id,
      userName: user.name || '未知用户',
      department: user.department || '未分配',
      points: user.pointBalance || 0,
    }));
  }

  /**
   * 获取学习时长排行榜
   */
  async getLearningDurationLeaderboard(limit: number = 10) {
    // 获取用户总学习时长（基于已完成课程的要求时长）
    const userLearningStats: any[] = await sequelize.query(
      `SELECT cp.user_id as "userId", SUM(c.duration) as "totalDuration", COUNT(*) as "sessionCount"
       FROM course_progress cp
       JOIN courses c ON cp.course_id = c.id
       WHERE cp.status = 'completed'
       GROUP BY cp.user_id
       ORDER BY SUM(c.duration) DESC
       LIMIT :limit`,
      {
        replacements: { limit },
        type: QueryTypes.SELECT,
      }
    );

    const userIds = userLearningStats.map((s: any) => s.userId);
    const users = await User.findAll({
      where: { id: { [Op.in]: userIds } },
      attributes: ['id', 'name', 'department'],
    });
    const userMap = new Map(users.map((u) => [u.id, u]));

    return userLearningStats.map((stat: any, index: number) => {
      const user = userMap.get(stat.userId);
      return {
        rank: index + 1,
        userId: stat.userId,
        userName: user?.name || '未知用户',
        department: user?.department || '未分配',
        totalDuration: parseInt(stat.totalDuration) || 0,
        sessionCount: parseInt(stat.sessionCount) || 0,
      };
    });
  }

  /**
   * 获取热门课程排行
   */
  async getTopCourses(limit: number = 10) {
    // 按完成课程的不同用户数排行（热门课程）
    const courseStats: any[] = await sequelize.query(
      `SELECT cp.course_id as "courseId", COUNT(DISTINCT cp.user_id) as "learnerCount", SUM(c.duration) as "totalDuration", COUNT(*) as "sessionCount"
       FROM course_progress cp
       JOIN courses c ON cp.course_id = c.id
       WHERE cp.status = 'completed'
       GROUP BY cp.course_id
       ORDER BY COUNT(DISTINCT cp.user_id) DESC
       LIMIT :limit`,
      {
        replacements: { limit },
        type: QueryTypes.SELECT,
      }
    );

    const courseIds = courseStats.map((s: any) => s.courseId);
    const courses = await Course.findAll({
      where: { id: { [Op.in]: courseIds } },
      attributes: ['id', 'title', 'thumbnail'],
    });
    const courseMap = new Map(courses.map((c) => [c.id, c]));

    return courseStats.map((stat: any, index: number) => {
      const course = courseMap.get(stat.courseId);
      return {
        rank: index + 1,
        courseId: stat.courseId,
        courseName: course?.title || '未知课程',
        coverImage: course?.thumbnail,
        totalDuration: parseInt(stat.totalDuration) || 0,
        learnerCount: parseInt(stat.learnerCount) || 0,
        sessionCount: parseInt(stat.sessionCount) || 0,
      };
    });
  }

  /**
   * 获取学习趋势（最近30天）
   */
  async getLearningTrend(days: number = 30) {
    const data: Array<{
      date: string;
      totalDuration: number;
      sessionCount: number;
      activeLearners: number;
    }> = [];
    const today = new Date();

    for (let i = days - 1; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      const dayEnd = new Date(dayStart);
      dayEnd.setDate(dayEnd.getDate() + 1);

      // 总学习时长（基于完成课程的要求时长）
      const durationResult: any = await sequelize.query(
        `SELECT COALESCE(SUM(c.duration), 0) as total
         FROM course_progress cp
         JOIN courses c ON cp.course_id = c.id
         WHERE cp.status = 'completed'
           AND cp.completed_at BETWEEN :dayStart AND :dayEnd`,
        {
          replacements: { dayStart, dayEnd },
          type: QueryTypes.SELECT,
        }
      );
      const totalDuration = parseInt(durationResult[0]?.total) || 0;

      // 完成课程数
      const completedResult: any = await sequelize.query(
        `SELECT COUNT(*) as count
         FROM course_progress
         WHERE status = 'completed'
           AND completed_at BETWEEN :dayStart AND :dayEnd`,
        {
          replacements: { dayStart, dayEnd },
          type: QueryTypes.SELECT,
        }
      );
      const sessionCount = parseInt(completedResult[0]?.count) || 0;

      // 活跃学习人数（完成课程的不同用户数）
      const learnersResult: any = await sequelize.query(
        `SELECT COUNT(DISTINCT user_id) as count
         FROM course_progress
         WHERE status = 'completed'
           AND completed_at BETWEEN :dayStart AND :dayEnd`,
        {
          replacements: { dayStart, dayEnd },
          type: QueryTypes.SELECT,
        }
      );
      const activeLearners = parseInt(learnersResult[0]?.count) || 0;

      data.push({
        date: dateStr,
        totalDuration,
        sessionCount,
        activeLearners,
      });
    }

    return data;
  }

  /**
   * 获取考试趋势（最近30天）
   */
  async getExamTrend(days: number = 30) {
    const data: Array<{
      date: string;
      examCount: number;
      participantCount: number;
      avgScore: number;
      passRate: number;
    }> = [];
    const today = new Date();

    for (let i = days - 1; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      const dayEnd = new Date(dayStart);
      dayEnd.setDate(dayEnd.getDate() + 1);

      // 考试数
      const examCount = await Exam.count({
        where: {
          createdAt: { [Op.between]: [dayStart, dayEnd] },
        },
      });

      // 考试结果
      const examResults = await ExamResult.findAll({
        where: {
          createdAt: { [Op.between]: [dayStart, dayEnd] },
        },
      });

      const participantCount = examResults.length;
      const avgScore = participantCount > 0
        ? examResults.reduce((sum, r) => sum + r.score, 0) / participantCount
        : 0;
      const passRate = participantCount > 0
        ? (examResults.filter((r) => r.isPassed).length / participantCount) * 100
        : 0;

      data.push({
        date: dateStr,
        examCount,
        participantCount,
        avgScore: Math.round(avgScore * 10) / 10,
        passRate: Math.round(passRate * 10) / 10,
      });
    }

    return data;
  }

  /**
   * 获取部门学习统计
   */
  async getDepartmentLearningStats() {
    const deptStats: any[] = await sequelize.query(
      `SELECT u.department, SUM(c.duration) as "totalDuration", COUNT(DISTINCT cp.user_id) as "learnerCount", COUNT(*) as "sessionCount"
       FROM course_progress cp
       JOIN courses c ON cp.course_id = c.id
       JOIN users u ON cp.user_id = u.id
       WHERE cp.status = 'completed'
       GROUP BY u.department
       ORDER BY SUM(c.duration) DESC`,
      {
        type: QueryTypes.SELECT,
      }
    );

    return deptStats.map((dept: any) => ({
      department: dept.department || '未分配',
      totalDuration: parseInt(dept.totalDuration) || 0,
      learnerCount: parseInt(dept.learnerCount) || 0,
      sessionCount: parseInt(dept.sessionCount) || 0,
      avgDuration: Math.round((parseInt(dept.totalDuration) || 0) / (parseInt(dept.learnerCount) || 1)),
    }));
  }

  /**
   * 搜索用户建议（自动完成）
   */
  async searchUserSuggestions(keyword: string) {
    const users = await User.findAll({
      where: {
        [Op.or]: [
          { email: { [Op.iLike]: `%${keyword}%` } },
          { name: { [Op.iLike]: `%${keyword}%` } },
        ],
      },
      attributes: ['id', 'name', 'email', 'department'],
      limit: 10,
    });

    return users.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      department: user.department,
    }));
  }

  /**
   * 搜索用户学习时长数据
   */
  async searchUserLearningDuration(keyword: string) {
    // 1. 搜索用户（根据邮箱或姓名）
    const users = await User.findAll({
      where: {
        [Op.or]: [
          { email: { [Op.iLike]: `%${keyword}%` } },
          { name: { [Op.iLike]: `%${keyword}%` } },
        ],
      },
      attributes: ['id', 'name', 'email', 'department', 'role', 'status', 'createdAt', 'lastActive'],
      limit: 20,
    });

    if (users.length === 0) {
      return {
        users: [],
        totalStats: {
          totalDuration: 0,
          totalSessions: 0,
          totalCourses: 0,
        },
      };
    }

    const userIds = users.map((u) => u.id);

    // 2. 获取这些用户的已完成课程进度（关联课程信息）
    const progressRecords: any[] = await sequelize.query(
      `SELECT cp.user_id as "userId", cp.course_id as "courseId", c.title as "courseName", c.author, c.duration, cp.completed_at as "completedAt"
       FROM course_progress cp
       JOIN courses c ON cp.course_id = c.id
       WHERE cp.user_id IN (:userIds) AND cp.status = 'completed'
       ORDER BY cp.completed_at DESC`,
      {
        replacements: { userIds },
        type: QueryTypes.SELECT,
      }
    );

    // 3. 按课程汇总学习数据
    const courseStats: Record<string, {
      courseId: string;
      courseName: string;
      author: string;
      totalDuration: number;
      sessionCount: number;
      lastStudyTime: Date | null;
      userIds: Set<string>;
    }> = {};

    progressRecords.forEach((record: any) => {
      const courseId = record.courseId;
      if (!courseStats[courseId]) {
        courseStats[courseId] = {
          courseId,
          courseName: record.courseName || '未知课程',
          author: record.author || '未知作者',
          totalDuration: 0,
          sessionCount: 0,
          lastStudyTime: null,
          userIds: new Set(),
        };
      }
      courseStats[courseId].totalDuration += record.duration || 0;
      courseStats[courseId].sessionCount++;
      courseStats[courseId].userIds.add(record.userId);
      if (record.completedAt && (!courseStats[courseId].lastStudyTime || record.completedAt > courseStats[courseId].lastStudyTime)) {
        courseStats[courseId].lastStudyTime = record.completedAt;
      }
    });

    // 4. 转换为数组并排序
    const courseList = Object.values(courseStats)
      .map((course, index) => ({
        rank: index + 1,
        courseId: course.courseId,
        courseName: course.courseName,
        author: course.author,
        totalDuration: course.totalDuration,
        sessionCount: course.sessionCount,
        learnerCount: course.userIds.size,
        lastStudyTime: course.lastStudyTime,
      }))
      .sort((a, b) => b.totalDuration - a.totalDuration);

    // 重新设置排名
    courseList.forEach((course, index) => {
      course.rank = index + 1;
    });

    // 5. 计算总计统计
    const totalStats = {
      totalDuration: progressRecords.reduce((sum, r: any) => sum + (r.duration || 0), 0),
      totalSessions: progressRecords.length,
      totalCourses: Object.keys(courseStats).length,
    };

    // 6. 构建用户列表（包含个人统计）
    const userDurationMap: Record<string, { totalDuration: number; sessionCount: number; courseIds: Set<string> }> = {};
    progressRecords.forEach((r: any) => {
      if (!userDurationMap[r.userId]) {
        userDurationMap[r.userId] = { totalDuration: 0, sessionCount: 0, courseIds: new Set() };
      }
      userDurationMap[r.userId].totalDuration += r.duration || 0;
      userDurationMap[r.userId].sessionCount++;
      userDurationMap[r.userId].courseIds.add(r.courseId);
    });

    const userList = users.map((user) => {
      const stats = userDurationMap[user.id] || { totalDuration: 0, sessionCount: 0, courseIds: new Set() };
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        department: user.department,
        role: user.role,
        status: user.status,
        createdAt: user.createdAt,
        lastActive: user.lastActive,
        totalDuration: stats.totalDuration,
        sessionCount: stats.sessionCount,
        courseCount: stats.courseIds.size,
      };
    });

    return {
      users: userList,
      courseList,
      totalStats,
    };
  }

  /**
   * 获取所有用户的学习时长数据（用于初始展示）
   */
  async getAllUserLearningDuration() {
    // 1. 获取所有用户
    const users = await User.findAll({
      attributes: ['id', 'name', 'email', 'department', 'role', 'status', 'createdAt', 'lastActive'],
    });

    if (users.length === 0) {
      return {
        users: [],
        courseList: [],
        totalStats: {
          totalDuration: 0,
          totalSessions: 0,
          totalCourses: 0,
        },
      };
    }

    const userIds = users.map((u) => u.id);

    // 2. 获取所有用户的已完成课程进度（关联课程信息）
    const progressRecords: any[] = await sequelize.query(
      `SELECT cp.user_id as "userId", cp.course_id as "courseId", c.title as "courseName", c.author, c.duration, cp.completed_at as "completedAt"
       FROM course_progress cp
       JOIN courses c ON cp.course_id = c.id
       WHERE cp.user_id IN (:userIds) AND cp.status = 'completed'
       ORDER BY cp.completed_at DESC`,
      {
        replacements: { userIds },
        type: QueryTypes.SELECT,
      }
    );

    // 3. 按课程汇总学习数据
    const courseStats: Record<string, {
      courseId: string;
      courseName: string;
      author: string;
      totalDuration: number;
      sessionCount: number;
      lastStudyTime: Date | null;
      userIds: Set<string>;
    }> = {};

    progressRecords.forEach((record: any) => {
      const courseId = record.courseId;
      if (!courseStats[courseId]) {
        courseStats[courseId] = {
          courseId,
          courseName: record.courseName || '未知课程',
          author: record.author || '未知作者',
          totalDuration: 0,
          sessionCount: 0,
          lastStudyTime: null,
          userIds: new Set(),
        };
      }
      courseStats[courseId].totalDuration += record.duration || 0;
      courseStats[courseId].sessionCount++;
      courseStats[courseId].userIds.add(record.userId);
      if (record.completedAt && (!courseStats[courseId].lastStudyTime || record.completedAt > courseStats[courseId].lastStudyTime)) {
        courseStats[courseId].lastStudyTime = record.completedAt;
      }
    });

    // 4. 转换为数组并排序
    const courseList = Object.values(courseStats)
      .map((course, index) => ({
        rank: index + 1,
        courseId: course.courseId,
        courseName: course.courseName,
        author: course.author,
        totalDuration: course.totalDuration,
        sessionCount: course.sessionCount,
        learnerCount: course.userIds.size,
        lastStudyTime: course.lastStudyTime,
      }))
      .sort((a, b) => b.totalDuration - a.totalDuration);

    // 重新设置排名
    courseList.forEach((course, index) => {
      course.rank = index + 1;
    });

    // 5. 计算总计统计
    const totalStats = {
      totalDuration: progressRecords.reduce((sum, r: any) => sum + (r.duration || 0), 0),
      totalSessions: progressRecords.length,
      totalCourses: Object.keys(courseStats).length,
    };

    // 6. 构建用户列表（包含个人统计）
    const userDurationMap: Record<string, { totalDuration: number; sessionCount: number; courseIds: Set<string> }> = {};
    progressRecords.forEach((r: any) => {
      if (!userDurationMap[r.userId]) {
        userDurationMap[r.userId] = { totalDuration: 0, sessionCount: 0, courseIds: new Set() };
      }
      userDurationMap[r.userId].totalDuration += r.duration || 0;
      userDurationMap[r.userId].sessionCount++;
      userDurationMap[r.userId].courseIds.add(r.courseId);
    });

    const userList = users.map((user) => {
      const stats = userDurationMap[user.id] || { totalDuration: 0, sessionCount: 0, courseIds: new Set() };
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        department: user.department,
        role: user.role,
        status: user.status,
        createdAt: user.createdAt,
        lastActive: user.lastActive,
        totalDuration: stats.totalDuration,
        sessionCount: stats.sessionCount,
        courseCount: stats.courseIds.size,
      };
    });

    return {
      users: userList,
      courseList,
      totalStats,
    };
  }

  /**
   * 清空用户学习时长数据
   */
  async clearUserLearningDuration(userIds: string[]) {
    const transaction = await CourseSession.sequelize!.transaction();

    try {
      // 1. 删除 course_sessions 表中的记录
      const deletedSessions = await CourseSession.destroy({
        where: {
          userId: { [Op.in]: userIds },
        },
        transaction,
      });

      // 2. 重置 course_progress 表中的完成状态
      const [updatedProgress] = await CourseProgress.update(
        {
          status: 'in_progress',
          progress: 0,
          completedAt: null,
        },
        {
          where: {
            userId: { [Op.in]: userIds },
            status: 'completed',
          },
          transaction,
        }
      );

      // 3. 重置 user_course_records 表中的完成状态
      const [updatedRecords] = await UserCourseRecord.update(
        {
          isFinished: false,
          finishedDuration: 0,
        },
        {
          where: {
            userId: { [Op.in]: userIds },
          },
          transaction,
        }
      );

      await transaction.commit();

      return {
        clearedCount: userIds.length,
        deletedSessions,
        updatedProgress,
        updatedRecords,
      };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }
}

export default new SiteDataDashboardService();
