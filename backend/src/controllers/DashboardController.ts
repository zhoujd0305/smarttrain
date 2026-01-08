import { Request, Response } from 'express';
import User from '../models/User';
import Course from '../models/Course';
import UserCourseRecord from '../models/UserCourseRecord';
import { Sequelize, Op } from 'sequelize';
import sequelize from '../models/index';

export class DashboardController {
  // Get dashboard statistics cards data
  async getStats(req: Request, res: Response) {
    try {
      // Total users
      const totalUsers = await User.count();
      
      // Total courses
      const totalCourses = await Course.count();
      
      // Today's active users
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const activeToday = await User.count({
        where: {
          lastActive: {
            [Op.gte]: today
          }
        }
      });
      
      // Total finished courses (unique user-course pairs)
      const totalFinished = await UserCourseRecord.count({
        where: {
          is_finished: true
        }
      });
      
      // Learning time trend (last 7 days)
      const last7Days = [];
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      
      for (let i = 6; i >= 0; i--) {
        const date = new Date(todayStart);
        date.setDate(date.getDate() - i);
        
        // Count records with last_play_time on this date
        const count = await UserCourseRecord.count({
          where: {
            last_play_time: {
              [Op.gte]: new Date(date),
              [Op.lt]: new Date(date.getTime() + 24 * 60 * 60 * 1000)
            }
          }
        });
        
        last7Days.push({
          date: date.toISOString().split('T')[0],
          count
        });
      }
      
      return res.status(200).json({
        totalUsers,
        totalCourses,
        activeToday,
        totalFinished,
        dailyActive: last7Days
      });
    } catch (error: any) {
      console.error('Error getting dashboard stats:', error);
      return res.status(500).json({ message: 'Failed to get dashboard stats', error: error.message });
    }
  }
  
  // Get learning trend data for charts
  async getTrend(req: Request, res: Response) {
    try {
      const { days = 30 } = req.query;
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
      
      // Get daily learning records count
      const dailyStats = await UserCourseRecord.findAll({
        attributes: [
          [
            sequelize.fn('DATE', sequelize.col('last_play_time')),
            'date'
          ],
          [
            sequelize.fn('COUNT', sequelize.col('id')),
            'count'
          ],
          [
            sequelize.fn('SUM', sequelize.col('finished_duration')),
            'totalMinutes'
          ]
        ],
        where: {
          last_play_time: {
            [Op.between]: [startDate, endDate]
          }
        },
        group: ['date'],
        order: [['date', 'ASC']]
      });
      
      // Get top 10 learners by total learning time
      const topLearners = await UserCourseRecord.findAll({
        attributes: [
          'user_id',
          [
            sequelize.fn('SUM', sequelize.col('finished_duration')),
            'totalMinutes'
          ]
        ],
        include: [{
          model: User,
          as: 'user',
          attributes: ['name', 'email', 'department']
        }],
        group: ['user_id', 'user.id'],
        order: [['totalMinutes', 'DESC']],
        limit: 10
      });
      
      // Format top learners data
      const formattedTopLearners = topLearners.map(item => {
        const data = item.toJSON();
        return {
          userId: data.user_id,
          name: data.user?.name || 'Unknown',
          email: data.user?.email || 'Unknown',
          department: data.user?.department || 'Unknown',
          totalMinutes: Math.round(data.totalMinutes / 60) // Convert seconds to minutes
        };
      });
      
      return res.status(200).json({
        dailyStats,
        topLearners: formattedTopLearners
      });
    } catch (error: any) {
      console.error('Error getting dashboard trend:', error);
      return res.status(500).json({ message: 'Failed to get dashboard trend', error: error.message });
    }
  }
}

export default new DashboardController();
