import { CronJob } from 'cron';
import { Op, QueryTypes } from 'sequelize';
import Course from '../models/Course';
import CourseSession from '../models/CourseSession';
import CourseProgress from '../models/CourseProgress';
import sequelize from '../models/index';
import NotificationService from '../services/NotificationService';
import NotificationDedupService from '../services/NotificationDedupService';
import OASyncService from '../services/OASyncService';
import { OA_CONFIG } from '../config/oaConfig';
import PointService from '../services/PointService';
import { createSystemLog } from '../utils/systemLog';

// Cron job to check and update expired courses
export const setupCronJobs = () => {
  // Run every minute to check for expired courses
  const checkExpiredCourses = new CronJob('* * * * *', async () => {
    console.log('Running expired courses check...');
    try {
      // Find all published courses with expiryDate in the past
      const expiredCourses = await Course.update(
        { status: 'expired' },
        {
          where: {
            status: 'published',
            expiryDate: {
              [Op.lt]: new Date()
            }
          }
        }
      );
      console.log(`Updated ${expiredCourses[0]} courses to expired status`);
    } catch (error) {
      console.error('Error checking expired courses:', error);
    }
  });

  // Run every hour to check for expired learning sessions
  const checkExpiredSessions = new CronJob('0 0 * * * *', async () => {
    console.log('Running expired learning sessions check...');
    try {
      const expiredSessions = await CourseSession.update(
        { status: 'expired', endTime: new Date() },
        {
          where: {
            status: { [Op.notIn]: ['expired', 'completed'] },
            windowDeadlineAt: { [Op.lt]: new Date() }
          }
        }
      );
      if (expiredSessions[0] > 0) {
        // Also update course_progress for sessions that were marked expired
        await sequelize.query(`
          UPDATE course_progress cp
          SET status = 'expired',
              updated_at = NOW()
          FROM course_sessions s
          WHERE s.status = 'expired'
            AND s.end_time >= NOW() - INTERVAL '1 hour'
            AND cp.course_id = s.course_id
            AND cp.user_id = s.user_id
            AND cp.status NOT IN ('completed', 'expired')
        `);
        console.log(`Updated ${expiredSessions[0]} learning sessions to expired status`);
      }
    } catch (error) {
      console.error('Error checking expired learning sessions:', error);
    }
  });

  // Run every hour to auto-complete sessions with zero remaining time
  const checkZeroRemainingSessions = new CronJob('0 30 * * * *', async () => {
    console.log('Running zero remaining time sessions check...');
    try {
      const sessions = await CourseSession.findAll({
        where: {
          remainingTime: 0,
          status: { [Op.ne]: 'completed' }
        },
        include: [{ model: Course, as: 'course', attributes: ['id', 'title', 'duration'] }]
      });

      let completedCount = 0;
      let pointsAwardedCount = 0;

      for (const session of sessions) {
        try {
          const course = (session as any).course;
          const requiredSeconds = (course?.duration || 0) * 60;
          const now = new Date();

          await session.update({
            status: 'completed',
            endTime: now,
            remainingTime: 0,
            duration: requiredSeconds
          });

          const [progressRecord] = await CourseProgress.findOrCreate({
            where: { courseId: session.courseId, userId: session.userId },
            defaults: { progress: 0, status: 'in_progress', lastMilestone: 0 }
          });

          const wasFirstCompletion = progressRecord.status !== 'completed';
          if (wasFirstCompletion) {
            await progressRecord.update({
              progress: 100,
              status: 'completed',
              lastMilestone: 100,
              completedAt: now
            });
          }

          await createSystemLog({
            userId: session.userId,
            operationType: 'COURSE_COMPLETE',
            operationDesc: '课程自动完成（定时任务扫描：剩余时间为0）',
            targetId: session.courseId,
            targetType: 'COURSE',
            newValue: {
              sessionId: session.id,
              remainingTime: 0,
              completionMethod: 'auto_cron_checkZeroRemainingSessions'
            },
            status: 'SUCCESS'
          });

          if (wasFirstCompletion) {
            try {
              const result = await PointService.earnPointsForCourseCompletion(
                session.userId,
                session.courseId,
                course?.title || '未知课程'
              );
              if (result.success) {
                pointsAwardedCount++;
              } else if (result.error) {
                console.error(`[cron] Points not awarded for session ${session.id}: ${result.error}`);
              }
            } catch (pointError: any) {
              console.error(`[cron] Failed to award points for session ${session.id}:`, pointError.message || pointError);
            }
          }

          completedCount++;
        } catch (innerError: any) {
          console.error(`[cron] Failed to process session ${session.id}:`, innerError.message || innerError);
        }
      }

      console.log(`Auto-completed ${completedCount} sessions with zero remaining time, awarded points for ${pointsAwardedCount} sessions`);
    } catch (error) {
      console.error('Error checking zero remaining time sessions:', error);
    }
  });

  // Run daily at 9:00 AM to send course expiry reminders (3 days before)
  const sendCourseExpiryReminders3Days = new CronJob('0 0 9 * * *', async () => {
    await NotificationService.sendCourseExpiryReminders(3);
  });

  // Run daily at 9:00 AM to send course expiry reminders (1 day before)
  const sendCourseExpiryReminders1Day = new CronJob('0 0 9 * * *', async () => {
    await NotificationService.sendCourseExpiryReminders(1);
  });

  // Run daily at 9:00 AM to send exam deadline reminders
  const sendExamDeadlineReminders = new CronJob('0 0 9 * * *', async () => {
    await NotificationService.sendExamDeadlineReminders();
  });

  // Run daily at 1:00 AM to sync OA user data
  const syncOAUserData = new CronJob(OA_CONFIG.SYNC_INTERVAL, async () => {
    await OASyncService.mainSyncTask();
  });

  // Run daily at 2:00 AM to clean up old read notifications (30 days old)
  const cleanupOldReadNotifications = new CronJob('0 0 2 * * *', async () => {
    console.log('Running cleanup for old read notifications...');
    try {
      const deletedCount = await NotificationService.cleanupOldNotifications(30);
      console.log(`Cleaned up ${deletedCount} old read notifications`);
    } catch (error) {
      console.error('Error cleaning up old read notifications:', error);
    }
  });

  // Run daily at 3:00 AM to clean up all old notifications (60 days old)
  const cleanupAllOldNotifications = new CronJob('0 0 3 * * *', async () => {
    console.log('Running cleanup for all old notifications...');
    try {
      const deletedCount = await NotificationService.cleanupAllOldNotifications(60);
      console.log(`Cleaned up ${deletedCount} old notifications (including unread)`);
    } catch (error) {
      console.error('Error cleaning up all old notifications:', error);
    }
  });

  // Run daily at 4:00 AM to clean up expired dedup records
  const cleanupDedupRecords = new CronJob('0 0 4 * * *', async () => {
    console.log('Running cleanup for expired dedup records...');
    try {
      const deletedCount = await NotificationDedupService.cleanupExpiredRecords(30);
      console.log(`Cleaned up ${deletedCount} expired dedup records`);
    } catch (error) {
      console.error('Error cleaning up dedup records:', error);
    }
  });

  // Start all cron jobs
  checkExpiredCourses.start();
  checkExpiredSessions.start();
  checkZeroRemainingSessions.start();
  sendCourseExpiryReminders3Days.start();
  sendCourseExpiryReminders1Day.start();
  sendExamDeadlineReminders.start();
  syncOAUserData.start();
  cleanupOldReadNotifications.start();
  cleanupAllOldNotifications.start();
  cleanupDedupRecords.start();
  
  // Initialize OA sync task immediately
  OASyncService.mainSyncTask();
  
  console.log('All cron jobs initialized');
};
