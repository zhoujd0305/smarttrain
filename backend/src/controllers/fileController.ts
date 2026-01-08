import { Request, Response } from 'express';
import File from '../models/File';
import path from 'path';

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

      // Update file status to deleted
      await file.update({ status: 'deleted' });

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
};

export default FileController;