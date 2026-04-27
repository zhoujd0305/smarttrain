import { Request, Response } from 'express';
import File from '../models/File';
import Course from '../models/Course';
import path from 'path';
import fs from 'fs';
import { logDataModification } from '../utils/systemLog';

interface AuthRequest extends Request {
  user?: any;
}

const FileController = {
  // Get all files
  getAllFiles: async (req: Request, res: Response) => {
    try {
      const files = await File.findAll();
      res.status(200).json(files);
    } catch (error) {
      console.error('Error getting files:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  },

  // Get file by ID
  getFileById: async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const file = await File.findByPk(id);
      if (!file) {
        return res.status(404).json({ message: 'File not found' });
      }
      res.status(200).json(file);
    } catch (error) {
      console.error('Error getting file:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  },

  // Upload file to local storage
  uploadFile: async (req: Request, res: Response) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: 'No file uploaded' });
      }

      // Get courseId and resourceType from request body
      const { courseId, resourceType } = req.body;
      
      // Validate required fields - check if values are undefined or empty string, not just falsy
      if (courseId === undefined || courseId === '' || resourceType === undefined || resourceType === '') {
        return res.status(400).json({ message: 'courseId and resourceType are required' });
      }

      const { originalname, mimetype, size, filename } = req.file;

      // Construct file URL for local storage
      const fileUrl = `/uploads/${filename}`;
      const filePath = `/mnt/data/course-resources/${filename}`;

      // Save file metadata to database with courseId and resourceType
      const file = await File.create({
        name: originalname,
        path: filePath,
        mimetype,
        size,
        url: fileUrl,
        courseId: parseInt(courseId),
        resourceType,
        status: 'active',
        bucketName: 'local',
        version: 1
      });

      return res.status(201).json({
        message: 'File uploaded successfully',
        file,
      });
    } catch (error: any) {
      console.error('Error uploading file:', error);
      return res.status(500).json({ message: 'Error uploading file', error: error.message });
    }
  },

  // Delete file from local storage
  deleteFile: async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const file = await File.findByPk(id);
      if (!file) {
        return res.status(404).json({ message: 'File not found' });
      }

      // Delete from local file system
      const fs = require('fs').promises;
      if (await fs.access(file.path).then(() => true).catch(() => false)) {
        await fs.unlink(file.path);
      }

      const oldValue = file.toJSON();

      // Update file status to deleted
      await file.update({ status: 'deleted' });

      await logDataModification(
        req,
        'FILE_DELETE',
        'FILE',
        file.id,
        file.originalName || file.filename,
        {
          oldValue,
        }
      );

      return res.status(200).json({ message: 'File deleted successfully' });
    } catch (error) {
      console.error('Error deleting file:', error);
      return res.status(500).json({ message: 'Error deleting file', error });
    }
  },

  // Generate URL for local file (no presigned URL needed)
  generatePresignedUrl: async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      
      // Get file from database
      const file = await File.findByPk(id);
      if (!file) {
        return res.status(404).json({ message: 'File not found' });
      }

      // For local storage, just return the direct URL
      const fileUrl = file.url;

      return res.status(200).json({
        message: 'File URL generated successfully',
        url: fileUrl,
        fileId: id,
        expirySeconds: 0 // No expiry for local files
      });
    } catch (error: any) {
      console.error('Error generating file URL:', error);
      return res.status(500).json({ message: 'Error generating file URL', error: error.message });
    }
  },

  // Download file with permission check
  downloadFile: async (req: AuthRequest, res: Response) => {
    try {
      const { id } = req.params;
      const user = req.user;

      // 1. Query file information
      const file = await File.findByPk(id);
      if (!file) {
        return res.status(404).json({ message: 'File not found' });
      }

      // 2. Check if file is active
      if (file.status !== 'active') {
        return res.status(404).json({ message: 'File is not available' });
      }

      // 3. Check if file allows download
      if (!file.isDownloadable) {
        return res.status(403).json({ message: 'This file is not available for download' });
      }

      // 4. Check user permission if file belongs to a course
      if (file.courseId) {
        const course = await Course.findByPk(file.courseId);
        if (course) {
          // Check department visibility
          const targetDepts = course.targetDepartments || [];
          const invisibleDepts = course.invisibleDepartments || [];
          
          // Admin users can access any course
          if (user && user.role !== 'ADMIN' && user.role !== 'ENTERPRISE_ADMIN') {
            // Check if user's department is in invisible list
            if (invisibleDepts.length > 0 && invisibleDepts.includes(user.department)) {
              return res.status(403).json({ message: 'You do not have permission to download this file' });
            }
            
            // Check if user's department is in target list (if target list is specified)
            if (targetDepts.length > 0 && !targetDepts.includes(user.department) && !targetDepts.includes('通用')) {
              return res.status(403).json({ message: 'You do not have permission to download this file' });
            }
          }
        }
      }

      // 5. Check if file exists on server
      const filePath = path.resolve(__dirname, '../../uploads', file.path);
      if (!fs.existsSync(filePath)) {
        console.error(`File not found on server: ${filePath}`);
        return res.status(404).json({ message: 'File not found on server' });
      }

      // 6. Set download response headers
      res.setHeader('Content-Type', file.mimetype || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(file.originalName)}"`);
      res.setHeader('Content-Length', file.size);

      // 7. Stream file to response
      const fileStream = fs.createReadStream(filePath);
      
      fileStream.on('error', (error) => {
        console.error('Error streaming file:', error);
        if (!res.headersSent) {
          res.status(500).json({ message: 'Error streaming file' });
        }
      });

      fileStream.pipe(res);

      // 8. Log download (async, don't wait)
      logDataModification(
        req,
        'FILE_DOWNLOAD',
        'FILE',
        file.id,
        file.originalName,
        {
          oldValue: {
            fileId: file.id,
            fileName: file.originalName,
            courseId: file.courseId,
            userId: user?.id,
            userName: user?.name,
            downloadedAt: new Date().toISOString()
          }
        }
      ).catch(err => console.error('Error logging file download:', err));

    } catch (error: any) {
      console.error('Error downloading file:', error);
      res.status(500).json({ message: 'Error downloading file', error: error.message });
    }
  },
};

export default FileController;