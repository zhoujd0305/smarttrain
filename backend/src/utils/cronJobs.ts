import { CronJob } from 'cron';
import { Op } from 'sequelize';
import Course from '../models/Course';
import NotificationService from '../services/NotificationService';
import NotificationDedupService from '../services/NotificationDedupService';
import OASyncService from '../services/OASyncService';
import { OA_CONFIG } from '../config/oaConfig';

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
