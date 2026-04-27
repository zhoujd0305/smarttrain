import AnnouncementController from '../controllers/AnnouncementController';
import Announcement from '../models/Announcement';
import NotificationService from '../services/NotificationService';

// Mock dependencies
jest.mock('../models/Announcement');
jest.mock('../services/NotificationService');

describe('AnnouncementController', () => {
  let mockReq: any;
  let mockRes: any;

  beforeEach(() => {
    jest.clearAllMocks();
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
  });

  describe('createAnnouncement', () => {
    beforeEach(() => {
      mockReq = {
        user: { id: 'admin-1', username: 'Admin User' },
        body: {
          title: 'Test Announcement',
          content: 'This is a test announcement',
          targetDepartments: ['IT', 'HR'],
          isAllUsers: false,
        },
      };
    });

    it('should create announcement successfully', async () => {
      (NotificationService.sendSystemAnnouncement as jest.Mock).mockResolvedValue(10);
      (Announcement.create as jest.Mock).mockResolvedValue({
        id: 'announcement-1',
        title: 'Test Announcement',
        content: 'This is a test announcement',
        senderName: 'Admin User',
        targetDepartments: ['IT', 'HR'],
        isAllUsers: false,
        recipientCount: 10,
        createdAt: new Date(),
      });

      await AnnouncementController.createAnnouncement(mockReq, mockRes);

      expect(NotificationService.sendSystemAnnouncement).toHaveBeenCalledWith(
        'Test Announcement',
        'This is a test announcement',
        ['IT', 'HR'],
        'Admin User'
      );
      expect(Announcement.create).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(201);
    });

    it('should return 400 if title is empty', async () => {
      mockReq.body.title = '';

      await AnnouncementController.createAnnouncement(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({ message: '公告标题不能为空' })
      );
    });

    it('should return 400 if content is empty', async () => {
      mockReq.body.content = '';

      await AnnouncementController.createAnnouncement(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({ message: '公告内容不能为空' })
      );
    });

    it('should return 400 if no target departments and not all users', async () => {
      mockReq.body.targetDepartments = [];
      mockReq.body.isAllUsers = false;

      await AnnouncementController.createAnnouncement(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({ message: '请选择目标部门或设置为发送给所有用户' })
      );
    });

    it('should send to all users if isAllUsers is true', async () => {
      mockReq.body.isAllUsers = true;
      mockReq.body.targetDepartments = [];

      (NotificationService.sendSystemAnnouncement as jest.Mock).mockResolvedValue(100);
      (Announcement.create as jest.Mock).mockResolvedValue({
        id: 'announcement-1',
        title: 'Test Announcement',
        content: 'This is a test announcement',
        senderName: 'Admin User',
        targetDepartments: [],
        isAllUsers: true,
        recipientCount: 100,
        createdAt: new Date(),
      });

      await AnnouncementController.createAnnouncement(mockReq, mockRes);

      expect(NotificationService.sendSystemAnnouncement).toHaveBeenCalledWith(
        'Test Announcement',
        'This is a test announcement',
        [],
        'Admin User'
      );
    });
  });

  describe('getAnnouncements', () => {
    beforeEach(() => {
      mockReq = {
        query: {},
      };
    });

    it('should return announcements with pagination', async () => {
      const mockAnnouncements = [
        {
          id: 'announcement-1',
          title: 'Announcement 1',
          content: 'Content 1',
          senderName: 'Admin',
          targetDepartments: ['IT'],
          isAllUsers: false,
          recipientCount: 10,
          createdAt: new Date(),
        },
        {
          id: 'announcement-2',
          title: 'Announcement 2',
          content: 'Content 2',
          senderName: 'Admin',
          targetDepartments: ['HR'],
          isAllUsers: false,
          recipientCount: 5,
          createdAt: new Date(),
        },
      ];

      (Announcement.findAndCountAll as jest.Mock).mockResolvedValue({
        count: 2,
        rows: mockAnnouncements,
      });

      await AnnouncementController.getAnnouncements(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          announcements: expect.any(Array),
          pagination: expect.objectContaining({
            total: 2,
            page: 1,
            limit: 10,
            totalPages: 1,
          }),
        })
      );
    });

    it('should handle custom pagination', async () => {
      mockReq.query = { page: '2', limit: '5' };

      (Announcement.findAndCountAll as jest.Mock).mockResolvedValue({
        count: 12,
        rows: [],
      });

      await AnnouncementController.getAnnouncements(mockReq, mockRes);

      expect(Announcement.findAndCountAll).toHaveBeenCalledWith(
        expect.objectContaining({
          limit: 5,
          offset: 5,
        })
      );
    });
  });

  describe('getAnnouncementById', () => {
    beforeEach(() => {
      mockReq = {
        params: { id: 'announcement-1' },
      };
    });

    it('should return announcement by id', async () => {
      const mockAnnouncement = {
        id: 'announcement-1',
        title: 'Test Announcement',
        content: 'Content',
        senderName: 'Admin',
        targetDepartments: ['IT'],
        isAllUsers: false,
        recipientCount: 10,
        createdAt: new Date(),
      };

      (Announcement.findByPk as jest.Mock).mockResolvedValue(mockAnnouncement);

      await AnnouncementController.getAnnouncementById(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          announcement: expect.any(Object),
        })
      );
    });

    it('should return 404 if announcement not found', async () => {
      (Announcement.findByPk as jest.Mock).mockResolvedValue(null);

      await AnnouncementController.getAnnouncementById(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(404);
    });
  });

  describe('deleteAnnouncement', () => {
    beforeEach(() => {
      mockReq = {
        params: { id: 'announcement-1' },
      };
    });

    it('should delete announcement successfully', async () => {
      const mockAnnouncement = {
        id: 'announcement-1',
        destroy: jest.fn().mockResolvedValue(true),
      };

      (Announcement.findByPk as jest.Mock).mockResolvedValue(mockAnnouncement);

      await AnnouncementController.deleteAnnouncement(mockReq, mockRes);

      expect(mockAnnouncement.destroy).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it('should return 404 if announcement not found', async () => {
      (Announcement.findByPk as jest.Mock).mockResolvedValue(null);

      await AnnouncementController.deleteAnnouncement(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(404);
    });
  });

  describe('searchAnnouncements', () => {
    beforeEach(() => {
      mockReq = {
        query: { keyword: 'test' },
      };
    });

    it('should search announcements by keyword', async () => {
      const mockAnnouncements = [
        {
          id: 'announcement-1',
          title: 'Test Announcement',
          content: 'Test Content',
          senderName: 'Admin',
          targetDepartments: ['IT'],
          isAllUsers: false,
          recipientCount: 10,
          createdAt: new Date(),
        },
      ];

      (Announcement.findAndCountAll as jest.Mock).mockResolvedValue({
        count: 1,
        rows: mockAnnouncements,
      });

      await AnnouncementController.searchAnnouncements(mockReq, mockRes);

      expect(Announcement.findAndCountAll).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.any(Object),
        })
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it('should return 400 if keyword is empty', async () => {
      mockReq.query = {};

      await AnnouncementController.searchAnnouncements(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });
});
