import UserNotificationSettingsController from '../controllers/UserNotificationSettingsController';
import UserNotificationSettings, { VALID_RETENTION_DAYS } from '../models/UserNotificationSettings';
import NotificationService from '../services/NotificationService';

// Mock dependencies
jest.mock('../models/UserNotificationSettings');
jest.mock('../services/NotificationService');

describe('UserNotificationSettingsController', () => {
  let mockReq: any;
  let mockRes: any;

  beforeEach(() => {
    jest.clearAllMocks();
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
  });

  describe('getSettings', () => {
    beforeEach(() => {
      mockReq = {
        user: { id: 'user-1' },
      };
    });

    it('should return existing settings', async () => {
      const mockSettings = {
        retentionDays: 30,
        enableEmailNotification: true,
        enablePushNotification: true,
        notifyNewCourse: true,
        notifyNewExam: true,
        notifyReminder: true,
        notifySystemAnnouncement: true,
      };

      (UserNotificationSettings.findOne as jest.Mock).mockResolvedValue(mockSettings);

      await UserNotificationSettingsController.getSettings(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          settings: expect.objectContaining({
            retentionDays: 30,
            validRetentionDays: VALID_RETENTION_DAYS,
          }),
        })
      );
    });

    it('should create default settings if not exists', async () => {
      (UserNotificationSettings.findOne as jest.Mock).mockResolvedValue(null);
      (UserNotificationSettings.getDefaults as jest.Mock).mockReturnValue({
        retentionDays: 30,
        enableEmailNotification: true,
        enablePushNotification: true,
        notifyNewCourse: true,
        notifyNewExam: true,
        notifyReminder: true,
        notifySystemAnnouncement: true,
      });
      (UserNotificationSettings.create as jest.Mock).mockResolvedValue({
        retentionDays: 30,
        enableEmailNotification: true,
        enablePushNotification: true,
        notifyNewCourse: true,
        notifyNewExam: true,
        notifyReminder: true,
        notifySystemAnnouncement: true,
      });

      await UserNotificationSettingsController.getSettings(mockReq, mockRes);

      expect(UserNotificationSettings.create).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it('should return 401 if no user', async () => {
      mockReq.user = null;

      await UserNotificationSettingsController.getSettings(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(401);
    });
  });

  describe('updateSettings', () => {
    beforeEach(() => {
      mockReq = {
        user: { id: 'user-1' },
        body: {
          retentionDays: 45,
          notifyNewCourse: false,
        },
      };
    });

    it('should update settings successfully', async () => {
      const mockSettings = {
        retentionDays: 30,
        enableEmailNotification: true,
        enablePushNotification: true,
        notifyNewCourse: true,
        notifyNewExam: true,
        notifyReminder: true,
        notifySystemAnnouncement: true,
        update: jest.fn().mockResolvedValue(true),
      };

      (UserNotificationSettings.findOne as jest.Mock).mockResolvedValue(mockSettings);

      await UserNotificationSettingsController.updateSettings(mockReq, mockRes);

      expect(mockSettings.update).toHaveBeenCalledWith({
        retentionDays: 45,
        notifyNewCourse: false,
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it('should return 400 for invalid retention days', async () => {
      mockReq.body.retentionDays = 100;

      await UserNotificationSettingsController.updateSettings(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          validOptions: VALID_RETENTION_DAYS,
        })
      );
    });

    it('should create new settings if not exists', async () => {
      (UserNotificationSettings.findOne as jest.Mock).mockResolvedValue(null);
      (UserNotificationSettings.create as jest.Mock).mockResolvedValue({
        retentionDays: 45,
        enableEmailNotification: true,
        enablePushNotification: true,
        notifyNewCourse: false,
        notifyNewExam: true,
        notifyReminder: true,
        notifySystemAnnouncement: true,
      });

      await UserNotificationSettingsController.updateSettings(mockReq, mockRes);

      expect(UserNotificationSettings.create).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });
  });

  describe('resetSettings', () => {
    beforeEach(() => {
      mockReq = {
        user: { id: 'user-1' },
      };
    });

    it('should reset settings to defaults', async () => {
      const mockSettings = {
        update: jest.fn().mockResolvedValue(true),
      };

      (UserNotificationSettings.findOne as jest.Mock).mockResolvedValue(mockSettings);
      (UserNotificationSettings.getDefaults as jest.Mock).mockReturnValue({
        retentionDays: 30,
        enableEmailNotification: true,
        enablePushNotification: true,
        notifyNewCourse: true,
        notifyNewExam: true,
        notifyReminder: true,
        notifySystemAnnouncement: true,
      });

      await UserNotificationSettingsController.resetSettings(mockReq, mockRes);

      expect(mockSettings.update).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });
  });

  describe('cleanupNotificationsBySettings', () => {
    beforeEach(() => {
      mockReq = {
        user: { id: 'user-1' },
      };
    });

    it('should cleanup notifications based on user settings', async () => {
      const mockSettings = {
        retentionDays: 30,
      };

      (UserNotificationSettings.findOne as jest.Mock).mockResolvedValue(mockSettings);
      (NotificationService.cleanupOldNotifications as jest.Mock).mockResolvedValue(10);

      await UserNotificationSettingsController.cleanupNotificationsBySettings(mockReq, mockRes);

      expect(NotificationService.cleanupOldNotifications).toHaveBeenCalledWith(30);
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          deletedCount: 10,
          retentionDays: 30,
        })
      );
    });

    it('should use default retention days if no settings', async () => {
      (UserNotificationSettings.findOne as jest.Mock).mockResolvedValue(null);
      (NotificationService.cleanupOldNotifications as jest.Mock).mockResolvedValue(5);

      await UserNotificationSettingsController.cleanupNotificationsBySettings(mockReq, mockRes);

      expect(NotificationService.cleanupOldNotifications).toHaveBeenCalledWith(30);
    });
  });

  describe('getValidRetentionDays', () => {
    it('should return valid retention days', async () => {
      mockReq = {};

      await UserNotificationSettingsController.getValidRetentionDays(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        validRetentionDays: VALID_RETENTION_DAYS,
        defaultRetentionDays: 30,
      });
    });
  });
});

describe('VALID_RETENTION_DAYS', () => {
  it('should contain expected values', () => {
    expect(VALID_RETENTION_DAYS).toEqual([7, 15, 30, 45, 60, 90]);
  });
});
