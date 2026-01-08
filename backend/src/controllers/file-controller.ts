import { Request, Response } from 'express';
import File from '../models/File';
import path from 'path';
import fs from 'fs';

// 文件上传控制器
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
      console.log('=== File Upload Controller Started ===');
      console.log('Request headers:', req.headers);
      console.log('Request body:', req.body);
      console.log('Request file:', req.file);
      
      // 1. 验证请求中是否包含文件
      if (!req.file) {
        console.error('No file uploaded in request');
        return res.status(400).json({ message: 'No file uploaded' });
      }

      // 2. 从请求中获取文件信息
      const { originalname, mimetype, size, filename } = req.file;
      const { courseId, resourceType, uploadType = 'general' } = req.body;
      
      // 3. 确定存储目录
      let uploadDir: string;
      let fileUrl: string;
      let filePath: string;
      
      if (uploadType === 'avatar') {
        // 头像上传
        uploadDir = path.resolve(__dirname, '../../uploads/avatars');
        fileUrl = `/uploads/avatars/${filename}`;
        filePath = `avatars/${filename}`;
      } else if (resourceType === 'thumbnail') {
        // 缩略图上传
        uploadDir = path.resolve(__dirname, '../../uploads/thumbnails');
        fileUrl = `/uploads/thumbnails/${filename}`;
        filePath = `thumbnails/${filename}`;
      } else {
        // 普通文件上传
        // 验证请求参数
        if (!resourceType) {
          console.error('Missing required field: resourceType for general upload');
          return res.status(400).json({ message: 'resourceType is required for general upload' });
        }
        
        uploadDir = path.resolve(__dirname, '../../uploads');
        fileUrl = `/uploads/${filename}`;
        filePath = filename;
      }

      // 4. 确保上传目录存在
      if (!fs.existsSync(uploadDir)) {
        console.log('Creating upload directory:', uploadDir);
        fs.mkdirSync(uploadDir, { recursive: true });
      }

      // 5. 处理courseId（仅适用于普通文件上传）
      let processedCourseId = courseId;
      if (uploadType !== 'avatar') {
        // UUID正则表达式验证
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        
        // 如果courseId存在但不是有效的UUID，将其设为null
        if (processedCourseId && !uuidRegex.test(processedCourseId)) {
          console.warn('Invalid courseId format, converting to null:', processedCourseId);
          processedCourseId = null;
        }
      }
      
      console.log('File upload details:', { originalname, mimetype, size, filename, courseId: processedCourseId, resourceType, uploadType });

      // 6. 创建文件记录
      try {
        console.log('Creating file record in database...');
        
        const fileData: any = {
          filename: filename,          
          originalName: originalname,  
          path: filePath,              
          mimetype: mimetype,
          size: size,
          url: fileUrl,
          status: 'active',
          bucketName: 'local',
          version: 1
        };
        
        // 仅为普通文件添加courseId和resourceType
        if (uploadType !== 'avatar') {
          fileData.courseId = processedCourseId;
          fileData.resourceType = resourceType;
        }
        
        const file = await File.create(fileData);

        console.log('File uploaded successfully:', file.id);
        return res.status(201).json({
          message: 'File uploaded successfully',
          file,
        });
      } catch (dbError: any) {
        console.error('Database error:', dbError);
        console.error('Database error stack:', dbError.stack);
        return res.status(500).json({ 
          message: 'Error uploading file', 
          error: dbError.message,
          details: dbError.stack
        });
      }
    } catch (error: any) {
      console.error('Error uploading file (outer catch):', error);
      console.error('Error stack (outer catch):', error.stack);
      return res.status(500).json({ 
        message: 'Error uploading file', 
        error: error.message,
        details: error.stack
      });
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
      const uploadsDir = path.resolve(__dirname, '../../uploads');
      const absoluteFilePath = path.join(uploadsDir, file.path);
      const fs = require('fs').promises;
      if (await fs.access(absoluteFilePath).then(() => true).catch(() => false)) {
        await fs.unlink(absoluteFilePath);
      }

      // Update file status to deleted
      await file.update({ status: 'deleted' });

      return res.status(200).json({ message: 'File deleted successfully' });
    } catch (error) {
      console.error('Error deleting file:', error);
      return res.status(500).json({ message: 'Error deleting file', error: (error as any).message });
    }
  },
};

export default FileController;