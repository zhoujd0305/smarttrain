import NotificationDedupService from '../services/NotificationDedupService';
import NotificationDedup from '../models/NotificationDedup';

// Mock the NotificationDedup model
jest.mock('../models/NotificationDedup');

describe('NotificationDedupService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('isNotificationSent', () => {
    it('should return true if notification already sent', async () => {
      const mockFindOne = jest.fn().mockResolvedValue({ id: 'test-id' });
      (NotificationDedup.findOne as jest.Mock) = mockFindOne;

      const result = await NotificationDedupService.isNotificationSent({
        userId: 'user-1',
        notificationType: 'new_course',
        sourceId: 'course-1',
        sourceType: 'course',
      });

      expect(result).toBe(true);
      expect(mockFindOne).toHaveBeenCalled();
    });

    it('should return false if notification not sent', async () => {
      const mockFindOne = jest.fn().mockResolvedValue(null);
      (NotificationDedup.findOne as jest.Mock) = mockFindOne;

      const result = await NotificationDedupService.isNotificationSent({
        userId: 'user-1',
        notificationType: 'new_course',
        sourceId: 'course-1',
        sourceType: 'course',
      });

      expect(result).toBe(false);
    });

    it('should return false on error', async () => {
      const mockFindOne = jest.fn().mockRejectedValue(new Error('DB error'));
      (NotificationDedup.findOne as jest.Mock) = mockFindOne;

      const result = await NotificationDedupService.isNotificationSent({
        userId: 'user-1',
        notificationType: 'new_course',
        sourceId: 'course-1',
        sourceType: 'course',
      });

      expect(result).toBe(false);
    });
  });

  describe('filterUnsentUsers', () => {
    it('should filter out users who already received notification', async () => {
      const mockFindAll = jest.fn().mockResolvedValue([
        { userId: 'user-1' },
        { userId: 'user-2' },
      ]);
      (NotificationDedup.findAll as jest.Mock) = mockFindAll;

      const result = await NotificationDedupService.filterUnsentUsers(
        ['user-1', 'user-2', 'user-3', 'user-4'],
        'new_course',
        'course-1',
        'course'
      );

      expect(result).toEqual(['user-3', 'user-4']);
    });

    it('should return all users if none have received notification', async () => {
      const mockFindAll = jest.fn().mockResolvedValue([]);
      (NotificationDedup.findAll as jest.Mock) = mockFindAll;

      const result = await NotificationDedupService.filterUnsentUsers(
        ['user-1', 'user-2'],
        'new_course',
        'course-1',
        'course'
      );

      expect(result).toEqual(['user-1', 'user-2']);
    });

    it('should return empty array if input is empty', async () => {
      const result = await NotificationDedupService.filterUnsentUsers(
        [],
        'new_course',
        'course-1',
        'course'
      );

      expect(result).toEqual([]);
    });
  });

  describe('recordNotificationSent', () => {
    it('should create dedup record successfully', async () => {
      const mockCreate = jest.fn().mockResolvedValue({ id: 'new-id' });
      (NotificationDedup.create as jest.Mock) = mockCreate;

      await NotificationDedupService.recordNotificationSent({
        userId: 'user-1',
        notificationType: 'new_course',
        sourceId: 'course-1',
        sourceType: 'course',
      });

      expect(mockCreate).toHaveBeenCalled();
    });

    it('should handle unique constraint error gracefully', async () => {
      const mockCreate = jest.fn().mockRejectedValue({
        name: 'SequelizeUniqueConstraintError',
      });
      (NotificationDedup.create as jest.Mock) = mockCreate;

      // Should not throw
      await expect(
        NotificationDedupService.recordNotificationSent({
          userId: 'user-1',
          notificationType: 'new_course',
          sourceId: 'course-1',
          sourceType: 'course',
        })
      ).resolves.not.toThrow();
    });
  });

  describe('batchRecordNotificationsSent', () => {
    it('should create dedup records in batch', async () => {
      const mockBulkCreate = jest.fn().mockResolvedValue([]);
      (NotificationDedup.bulkCreate as jest.Mock) = mockBulkCreate;

      await NotificationDedupService.batchRecordNotificationsSent(
        ['user-1', 'user-2', 'user-3'],
        'new_course',
        'course-1',
        'course'
      );

      expect(mockBulkCreate).toHaveBeenCalled();
      expect(mockBulkCreate.mock.calls[0][0]).toHaveLength(3);
    });

    it('should handle empty user list', async () => {
      const mockBulkCreate = jest.fn();
      (NotificationDedup.bulkCreate as jest.Mock) = mockBulkCreate;

      await NotificationDedupService.batchRecordNotificationsSent(
        [],
        'new_course',
        'course-1',
        'course'
      );

      expect(mockBulkCreate).not.toHaveBeenCalled();
    });
  });

  describe('getDefaultExpiryDays', () => {
    it('should return correct expiry days for each type', () => {
      expect(NotificationDedupService.getDefaultExpiryDays('new_course')).toBeUndefined();
      expect(NotificationDedupService.getDefaultExpiryDays('new_exam')).toBeUndefined();
      expect(NotificationDedupService.getDefaultExpiryDays('course_expiry_3d')).toBe(7);
      expect(NotificationDedupService.getDefaultExpiryDays('course_expiry_1d')).toBe(7);
      expect(NotificationDedupService.getDefaultExpiryDays('exam_deadline')).toBe(7);
      expect(NotificationDedupService.getDefaultExpiryDays('system_announcement')).toBeUndefined();
    });
  });
});
