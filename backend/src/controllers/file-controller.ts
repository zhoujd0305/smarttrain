import { Request, Response } from 'express';
import File from '../models/File';
import Course from '../models/Course';
import User from '../models/User';
import path from 'path';
import fs from 'fs';
import knowledgeStackService from '../services/KnowledgeStackService';
import { logDataModification } from '../utils/systemLog';
import { signPreviewToken, verifyPreviewToken } from '../utils/previewToken';
import { planPreview, convertToPdf } from '../services/OfficeConvertService';

interface AuthRequest extends Request {
  user?: any;
}

/**
 * 校验用户对某个课程文件的可访问性
 * 返回 null 表示允许访问，否则返回应回给前端的错误信息
 */
async function checkFileAccess(
  file: any,
  user: any
): Promise<{ status: number; message: string } | null> {
  if (file.status !== 'active') {
    return { status: 404, message: 'File is not available' };
  }

  if (file.courseId) {
    const course = await Course.findByPk(file.courseId);
    if (course) {
      const targetDepts = course.targetDepartments || [];
      const invisibleDepts = course.invisibleDepartments || [];

      // Admin users can access any course
      if (user && user.role !== 'ADMIN' && user.role !== 'ENTERPRISE_ADMIN') {
        if (invisibleDepts.length > 0 && invisibleDepts.includes(user.department)) {
          return { status: 403, message: 'You do not have permission to access this file' };
        }
        if (targetDepts.length > 0 && !targetDepts.includes(user.department) && !targetDepts.includes('通用')) {
          return { status: 403, message: 'You do not have permission to access this file' };
        }
      }
    }
  }

  return null;
}

/**
 * 哪些文件需要同步到知识库（KS）。
 *
 * 历史逻辑只放行 PDF 和图片，导致课程里的 PPT/DOC/XLS 等资料只存到了本地
 * uploads 目录，知识库中却没有对应文档（KS 检查里会显示「缺失ksDocumentId」）。
 * 新版 KS 支持 PDF / DOCX / XLSX / PPTX / PLAINTEXT / IMAGE / CSV 等类型，
 * 这里按扩展名 + MIME 放行；音视频体积大、上传耗时长，暂不自动同步。
 */
const KS_UPLOAD_EXTENSIONS = new Set([
  '.pdf', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp',
  '.ppt', '.pptx', '.doc', '.docx', '.xls', '.xlsx', '.csv',
  '.txt', '.md',
]);

function shouldUploadToKS(originalName: string, mimetype?: string): boolean {
  const ext = path.extname(originalName || '').toLowerCase();
  if (KS_UPLOAD_EXTENSIONS.has(ext)) return true;

  const mime = mimetype || '';
  return mime === 'application/pdf' || mime.startsWith('image/');
}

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

  // Upload single file to local storage with KS integration
  uploadFile: async (req: Request, res: Response) => {
    try {
      console.log('=== Single File Upload Controller Started ===');
      console.log('Request headers:', req.headers);
      console.log('Request body:', req.body);
      console.log('Request file:', req.file);
      
      // 1. 验证请求中是否包含文件
      if (!req.file) {
        console.error('No file uploaded in request');
        return res.status(400).json({ message: 'No file uploaded' });
      }

      // 2. 从请求中获取文件信息
      let { originalname, mimetype, size, filename } = req.file;
      // Fix Chinese filename encoding issue
      originalname = Buffer.from(originalname, 'latin1').toString('utf-8');
      const { courseId, courseName, parentFolderId = '019ce501-95ac-72af-a7f1-5f5f686e5c51', resourceType, uploadType = 'general' } = req.body;
      
      // UUID正则表达式验证
      // Accept every UUID version: KS folder IDs are UUIDv7 (third group
      // starts with "7"), which the old v1-5 pattern rejected.
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      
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
          
          // 所有课程资源直接存储在uploads根目录下，不创建专门的课程子文件夹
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
        // 如果courseId存在但不是有效的UUID，将其设为null
        if (processedCourseId && !uuidRegex.test(processedCourseId)) {
          console.warn('Invalid courseId format, converting to null:', processedCourseId);
          processedCourseId = null;
        }
      }
      
      console.log('File upload details:', { originalname, mimetype, size, filename, courseId: processedCourseId, resourceType, uploadType, courseName, parentFolderId });

      // 6. 在KS中创建课程子文件夹（如果需要）
      let ksFolderId: string | null = null;
      if (processedCourseId || courseName) {
        try {
          // 如果没有courseName但有courseId，从数据库获取课程信息
          let effectiveCourseName = courseName;
          if (!effectiveCourseName && processedCourseId) {
            const course = await Course.findByPk(processedCourseId);
            if (course) {
              effectiveCourseName = course.title;
              // 如果课程已经有ksFolderId，直接使用
              ksFolderId = course.ksFolderId;
            }
          }
          
          // 如果还没有ksFolderId，创建或获取
          if (!ksFolderId && effectiveCourseName) {
            const trainingCoursePathPartId = knowledgeStackService.getTrainingCoursePathPartId();
            const providedParent = typeof parentFolderId === 'string' ? parentFolderId.trim() : '';

            if (providedParent && providedParent !== trainingCoursePathPartId) {
              // 前端传入的是课程自己的文件夹，直接使用，避免创建嵌套目录
              ksFolderId = providedParent;
              console.log(`Using provided course KS folder directly: ${ksFolderId}`);
            } else {
              console.log(`Resolving KS subfolder for course: ${effectiveCourseName}`);
              ksFolderId = await knowledgeStackService.findOrCreateCourseFolder(
                effectiveCourseName,
                trainingCoursePathPartId
              );
              console.log(`Successfully resolved KS subfolder: ${ksFolderId} for course: ${effectiveCourseName}`);
            }

            // 如果有courseId，将ksFolderId保存到课程记录中
            if (processedCourseId && ksFolderId) {
              await Course.update({ ksFolderId }, { where: { id: processedCourseId } });
            }
          }
        } catch (ksError) {
          console.error('Error handling KS folder:', ksError);
          // 继续执行，不影响本地文件上传
        }
      }

      // 7. 上传文件到KS知识库
      let ksDocumentId: string | null = null;
      const ksSupported = shouldUploadToKS(originalname, mimetype);

      if (ksFolderId && uploadType !== 'avatar' && resourceType !== 'thumbnail' && ksSupported) {
        try {
          console.log(`Uploading file to KS folder: ${ksFolderId}`);
          // 读取文件内容 - 直接使用已确定的uploadDir
          const localFilePath = path.join(uploadDir, filename);
          console.log(`Reading file from path: ${localFilePath}`);
          
          // 检查文件是否存在
          if (!fs.existsSync(localFilePath)) {
            throw new Error(`File not found at path: ${localFilePath}`);
          }
          
          const fileContent = fs.readFileSync(localFilePath);
          
          // 上传到KS
          const jobId = await knowledgeStackService.uploadDocument(
            fileContent,
            originalname,
            ksFolderId
          );
          ksDocumentId = jobId;
          console.log(`Successfully uploaded file to KS: ${ksDocumentId}`);
        } catch (ksError: any) {
          console.error('Error uploading file to KS:', ksError.message);
          console.error('Error stack:', ksError.stack);
          // 继续执行，不影响本地文件上传
        }
      } else if (ksFolderId && !ksSupported) {
        console.log(`Skipping KS upload for unsupported file type: ${mimetype} (${originalname})`);
      }

      // 8. 创建文件记录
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
          version: 1,
          ksDocumentId: ksDocumentId,
          ksFolderId: ksFolderId
        };
        
        // 仅为普通文件添加courseId和resourceType
        if (uploadType !== 'avatar') {
          fileData.courseId = processedCourseId;
          fileData.resourceType = resourceType;
        } else {
          // 头像上传时设置默认resourceType
          fileData.resourceType = 'avatar';
        }
        
        const file = await File.create(fileData);

        await logDataModification(
          req,
          'FILE_UPLOAD',
          'FILE',
          file.id,
          file.originalName,
          {
            newValue: file.toJSON(),
          }
        );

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

  // Upload multiple files to local storage with KS integration (max 10 files)
  uploadMultipleFiles: async (req: Request, res: Response) => {
    try {
      console.log('=== Multiple File Upload Controller Started ===');
      console.log('Request headers:', req.headers);
      console.log('Request body:', req.body);
      console.log('Request files:', req.files);
      
      // 1. 验证请求中是否包含文件
      if (!req.files || !Array.isArray(req.files) || req.files.length === 0) {
        console.error('No files uploaded in request');
        return res.status(400).json({ message: 'No files uploaded' });
      }

      // 2. 获取请求参数
      const { courseId, courseName, parentFolderId = '019ce501-95ac-72af-a7f1-5f5f686e5c51', resourceType = 'main', uploadType = 'general' } = req.body;
      
      // 3. 验证必要参数
      if (!courseName) {
        console.error('Missing required field: courseName');
        return res.status(400).json({ message: 'courseName is required for multiple file upload' });
      }
      
      // UUID正则表达式验证，提前声明
      // Accept every UUID version: KS folder IDs are UUIDv7 (third group
      // starts with "7"), which the old v1-5 pattern rejected.
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

      // 4. 确定KS文件夹ID
      const trainingCoursePathPartId = knowledgeStackService.getTrainingCoursePathPartId();
      const normalizedCourseName = (courseName || '').trim();
      let ksFolderId: string | null = null;

      // parentFolderId 有两种含义：
      //  - 培训课程根文件夹：说明这是首次上传，需要按课程名查找/创建课程子文件夹；
      //  - 课程自己的KS文件夹：前端上传额外资源时会直接传入，必须直接使用，
      //    绝不能再在它下面创建同名子文件夹（否则会产生嵌套重复目录）。
      const isExistingCourseFolder =
        typeof parentFolderId === 'string' &&
        parentFolderId.trim() !== '' &&
        parentFolderId.trim() !== trainingCoursePathPartId;

      if (isExistingCourseFolder) {
        ksFolderId = parentFolderId.trim();
        console.log(`Using provided course KS folder directly: ${ksFolderId}`);
      } else {
        try {
          console.log(`Resolving KS folder for course: ${normalizedCourseName} under ${trainingCoursePathPartId}`);
          ksFolderId = await knowledgeStackService.findOrCreateCourseFolder(
            normalizedCourseName,
            trainingCoursePathPartId
          );
          console.log(`Resolved KS subfolder: ${ksFolderId} for course: ${normalizedCourseName}`);
        } catch (ksError: any) {
          console.error('Error resolving KS subfolder:', ksError.message);
          console.error('Error stack:', ksError.stack);
          // 继续执行，不影响本地文件上传
        }
      }
      
      const uploadedFiles = [];
      const fileIds: string[] = [];
      const fileUrls: string[] = [];
      
      // 5. 处理所有上传的文件
      for (const file of req.files) {
        let { originalname, mimetype, size, filename } = file;
        // Fix Chinese filename encoding issue
        originalname = Buffer.from(originalname, 'latin1').toString('utf-8');
        
        // 6. 确定存储目录
        let uploadDir: string;
        let fileUrl: string;
        let filePath: string;
        
        // 先处理courseId，确保processedCourseId总是被正确初始化
        let processedCourseId = courseId || null;
        if (uploadType !== 'avatar') {
          // 如果courseId存在但不是有效的UUID，将其设为null
          if (processedCourseId && !uuidRegex.test(processedCourseId)) {
            console.warn('Invalid courseId format, converting to null:', processedCourseId);
            processedCourseId = null;
          }
        }
        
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
          // 所有课程资源直接存储在uploads根目录下，不创建专门的课程子文件夹
          uploadDir = path.resolve(__dirname, '../../uploads');
          fileUrl = `/uploads/${filename}`;
          filePath = filename;
        }

        // 7. 确保上传目录存在
        if (!fs.existsSync(uploadDir)) {
          console.log('Creating upload directory:', uploadDir);
          fs.mkdirSync(uploadDir, { recursive: true });
        }
        
        console.log('File upload details:', { originalname, mimetype, size, filename, courseId: processedCourseId, resourceType, uploadType });

        // 9. 上传文件到KS知识库
        let ksDocumentId: string | null = null;
        const ksSupported = shouldUploadToKS(originalname, mimetype);

        if (ksFolderId && uploadType !== 'avatar' && resourceType !== 'thumbnail' && ksSupported) {
          try {
            console.log(`Uploading file to KS folder: ${ksFolderId}`);
            // 读取文件内容
            const localFilePath = path.join(uploadDir, filename);
            const fileContent = fs.readFileSync(localFilePath);
            
            // 上传到KS
            const jobId = await knowledgeStackService.uploadDocument(
              fileContent,
              originalname,
              ksFolderId
            );
            ksDocumentId = jobId;
            console.log(`Successfully uploaded file to KS: ${ksDocumentId}`);
          } catch (ksError) {
            console.error('Error uploading file to KS:', ksError);
            // 继续执行，不影响本地文件上传
          }
        } else if (ksFolderId && !ksSupported) {
          console.log(`Skipping KS upload for unsupported file type: ${mimetype} (${originalname})`);
        }

        // 10. 创建文件记录
        const fileData: any = {
          filename: filename,          
          originalName: originalname,  
          path: filePath,              
          mimetype: mimetype,
          size: size,
          url: fileUrl,
          status: 'active',
          bucketName: 'local',
          version: 1,
          ksDocumentId: ksDocumentId,
          ksFolderId: ksFolderId
        };
        
        // 仅为普通文件添加courseId和resourceType
        if (uploadType !== 'avatar') {
          fileData.courseId = processedCourseId;
          fileData.resourceType = resourceType;
        } else {
          // 头像上传时设置默认resourceType
          fileData.resourceType = 'avatar';
        }
        
        const createdFile = await File.create(fileData);
        uploadedFiles.push(createdFile);
        fileIds.push(createdFile.id);
        fileUrls.push(createdFile.url);
      }

      console.log(`Successfully uploaded ${uploadedFiles.length} files`);
      return res.status(201).json({
        message: `Files uploaded successfully: ${uploadedFiles.length} files`,
        files: uploadedFiles,
        fileIds: fileIds,
        fileUrls: fileUrls,
        ksFolderId: ksFolderId
      });
    } catch (error: any) {
      console.error('Error uploading multiple files:', error);
      console.error('Error stack:', error.stack);
      return res.status(500).json({ 
        message: 'Error uploading files', 
        error: error.message,
        details: error.stack
      });
    }
  },

  // Delete file from local storage and KnowledgeStack
  deleteFile: async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const file = await File.findByPk(id);
      if (!file) {
        return res.status(404).json({ message: 'File not found' });
      }

      // Delete from KnowledgeStack if ksDocumentId exists
      let ksDeleteResult = false;
      if (file.ksDocumentId) {
        try {
          console.log(`Deleting KnowledgeStack document: ${file.ksDocumentId}`);
          ksDeleteResult = await knowledgeStackService.deleteDocument(file.ksDocumentId);
          if (ksDeleteResult) {
            console.log(`Successfully deleted KnowledgeStack document: ${file.ksDocumentId}`);
          } else {
            console.error(`Failed to delete KnowledgeStack document: ${file.ksDocumentId}`);
          }
        } catch (ksError) {
          console.error('Error deleting KnowledgeStack document:', ksError);
          // Continue with local deletion even if KS deletion fails
        }
      }

      // Delete from local file system
      const uploadsDir = path.resolve(__dirname, '../../uploads');
      const absoluteFilePath = path.join(uploadsDir, file.path);
      const fs = require('fs').promises;
      if (await fs.access(absoluteFilePath).then(() => true).catch(() => false)) {
        await fs.unlink(absoluteFilePath);
      }

      const oldValue = file.toJSON();

      // Update file status to deleted
      await file.update({ status: 'deleted' });

      await logDataModification(
        req,
        'FILE_DELETE',
        'FILE',
        file.id,
        file.originalName,
        {
          oldValue,
        }
      );

      const response: any = { message: 'File deleted successfully' };
      if (file.ksDocumentId && !ksDeleteResult) {
        response.warning = 'File deleted locally, but failed to delete from KnowledgeStack';
      }

      return res.status(200).json(response);
    } catch (error) {
      console.error('Error deleting file:', error);
      return res.status(500).json({ message: 'Error deleting file', error: (error as any).message });
    }
  },

  // 获取KS文件夹内容（代理KS2 API，解决前端CORS问题）
  getKSFolderContents: async (req: AuthRequest, res: Response) => {
    try {
      const { folderId } = req.params;
      const { folderMetadataId, folderName } = req.query;

      if (!folderId) {
        return res.status(400).json({ message: 'folderId is required' });
      }

      console.log(`=== Proxying KS folder contents request ===`);
      console.log(`  Path Part ID: ${folderId}`);
      console.log(`  Folder Metadata ID (optional): ${folderMetadataId || 'not provided'}`);
      console.log(`  Folder Name (optional): ${folderName || 'not provided'}`);

      // 调用KS服务获取文件夹内容
      // 如果提供了 folderMetadataId，直接使用它获取内容（更高效）
      // 否则使用 path_part_id 进行查找，传入 folderName 以优化查找
      const contents = await knowledgeStackService.listFolderContents(
        folderId,
        folderMetadataId as string | undefined,
        folderName as string | undefined
      );

      console.log(`  KS API Response:`, JSON.stringify(contents, null, 2));

      res.status(200).json({
        message: 'Folder contents retrieved successfully',
        data: contents
      });
    } catch (error: any) {
      console.error('Error getting KS folder contents:', error);
      res.status(500).json({
        message: 'Failed to get folder contents',
        error: error.message
      });
    }
  },

  // 获取KS文档详情（代理KS2 API，解决前端CORS问题）
  getKSDocumentDetails: async (req: AuthRequest, res: Response) => {
    try {
      const { documentId } = req.params;

      if (!documentId) {
        return res.status(400).json({ message: 'documentId is required' });
      }

      console.log(`=== Proxying KS document details request ===`);
      console.log(`  Document ID: ${documentId}`);

      // 调用KS服务获取文档详情
      const documentDetails = await knowledgeStackService.getDocumentDetails(documentId);

      if (!documentDetails) {
        return res.status(404).json({
          message: 'Document not found',
          error: 'Document not found in KnowledgeStack'
        });
      }

      console.log(`  KS API Response:`, JSON.stringify(documentDetails, null, 2));

      res.status(200).json({
        message: 'Document details retrieved successfully',
        data: documentDetails
      });
    } catch (error: any) {
      console.error('Error getting KS document details:', error);
      res.status(500).json({
        message: 'Failed to get document details',
        error: error.message
      });
    }
  },

  // 重新上传KS文档（上传新版本，代理KS2 API，解决前端CORS问题）
  reuploadKSDocument: async (req: AuthRequest, res: Response) => {
    try {
      const { documentId } = req.params;

      if (!documentId) {
        return res.status(400).json({ message: 'documentId is required' });
      }

      if (!req.file) {
        return res.status(400).json({ message: 'No file uploaded' });
      }

      console.log(`=== Proxying KS document reupload request ===`);
      console.log(`  Document ID: ${documentId}`);
      console.log(`  File: ${req.file.originalname}`);

      // 调用KS服务重新上传文档（上传新版本）
      // 使用 POST /v1/documents/{document_id}/ingest
      const result = await knowledgeStackService.reuploadDocument(
        documentId,
        req.file.buffer,
        req.file.originalname
      );

      console.log(`  KS API Response:`, JSON.stringify(result, null, 2));

      res.status(201).json({
        message: 'Document reuploaded successfully',
        data: result
      });
    } catch (error: any) {
      console.error('Error reuploading KS document:', error);
      res.status(500).json({
        message: 'Failed to reupload document',
        error: error.message
      });
    }
  },

  // 获取KS文档的所有chunks（代理KS2 API，解决前端CORS问题）
  getKSDocumentChunks: async (req: AuthRequest, res: Response) => {
    try {
      const { documentId } = req.params;

      if (!documentId) {
        return res.status(400).json({ message: 'documentId is required' });
      }

      console.log(`=== Proxying KS document chunks request ===`);
      console.log(`  Document ID: ${documentId}`);

      // 调用KS服务获取文档的所有chunks
      const chunks = await knowledgeStackService.getAllChunksForDocument(documentId);

      console.log(`  Retrieved ${chunks.length} chunks for document ${documentId}`);

      res.status(200).json({
        message: 'Document chunks retrieved successfully',
        data: chunks
      });
    } catch (error: any) {
      console.error('Error getting KS document chunks:', error);
      res.status(500).json({
        message: 'Failed to get document chunks',
        error: error.message
      });
    }
  },

  // 搜索KS文件夹（代理KS2 API，解决前端CORS问题）
  searchKSFolders: async (req: AuthRequest, res: Response) => {
    try {
      const { name, limit = '10' } = req.query;

      console.log(`=== Proxying KS folder search request ===`);
      console.log(`  Name: ${name}`);
      console.log(`  Limit: ${limit}`);

      // 调用KS服务搜索文件夹
      const folders = await knowledgeStackService.searchFolderByName(
        name as string,
        parseInt(limit as string, 10)
      );

      console.log(`  Found ${folders.length} folders`);

      res.status(200).json({
        message: 'Folders searched successfully',
        data: folders
      });
    } catch (error: any) {
      console.error('Error searching KS folders:', error);
      res.status(500).json({
        message: 'Failed to search folders',
        error: error.message
      });
    }
  },

  // 获取文件预览信息（返回带短时效令牌的内联预览地址）
  getPreviewInfo: async (req: AuthRequest, res: Response) => {
    try {
      const { id } = req.params;
      const user = req.user;

      const file = await File.findByPk(id);
      if (!file) {
        return res.status(404).json({ message: 'File not found' });
      }

      const denied = await checkFileAccess(file, user);
      if (denied) {
        return res.status(denied.status).json({ message: denied.message });
      }

      const plan = planPreview(file.originalName, file.mimetype);
      if (!plan) {
        return res.status(200).json({
          canPreview: false,
          kind: null,
          reason: '该文件类型暂不支持在线预览，请下载后查看',
        });
      }

      const uploadsDir = path.resolve(__dirname, '../../uploads');
      const filePath = path.join(uploadsDir, file.path);
      if (!fs.existsSync(filePath)) {
        return res.status(404).json({ message: 'File not found on server' });
      }

      const token = signPreviewToken(file.id, user?.id || 'anonymous');
      const base = `/api/files/${file.id}/preview`;

      res.status(200).json({
        canPreview: true,
        kind: plan.kind,
        contentType: plan.contentType,
        previewUrl: `${base}?token=${encodeURIComponent(token)}`,
        downloadUrl: `/api/files/${file.id}/download`,
        isDownloadable: !!file.isDownloadable,
      });
    } catch (error: any) {
      console.error('Error getting file preview info:', error);
      res.status(500).json({ message: 'Error getting file preview info', error: error.message });
    }
  },

  // 内联预览文件（供 iframe 使用，通过 ?token= 鉴权）
  // Office 文档会先转换为 PDF 再返回
  previewFile: async (req: AuthRequest, res: Response) => {
    try {
      const { id } = req.params;
      const token = typeof req.query.token === 'string' ? req.query.token : undefined;

      const payload = verifyPreviewToken(token, id);
      if (!payload) {
        return res.status(403).json({ message: 'Invalid or expired preview token' });
      }

      const file = await File.findByPk(id);
      if (!file) {
        return res.status(404).json({ message: 'File not found' });
      }

      // 用令牌绑定的用户重新做一次可见性校验，避免令牌被转发后越权
      let tokenUser: any = null;
      if (payload.userId && payload.userId !== 'anonymous') {
        tokenUser = await User.findByPk(payload.userId);
      }

      const denied = await checkFileAccess(file, tokenUser);
      if (denied) {
        return res.status(denied.status).json({ message: denied.message });
      }

      const plan = planPreview(file.originalName, file.mimetype);
      if (!plan) {
        return res.status(415).json({ message: 'Unsupported file type for preview' });
      }

      const uploadsDir = path.resolve(__dirname, '../../uploads');
      const filePath = path.join(uploadsDir, file.path);
      if (!fs.existsSync(filePath)) {
        return res.status(404).json({ message: 'File not found on server' });
      }

      let servePath = filePath;
      let contentType = plan.contentType;

      if (plan.kind === 'convert') {
        const { pdfPath } = await convertToPdf(file.id, filePath, file.originalName);
        servePath = pdfPath;
        contentType = 'application/pdf';
      }

      const stat = await fs.promises.stat(servePath);

      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Length', stat.size);
      // inline 才能被 iframe 渲染；下载走 /download 接口
      const inlineName =
        plan.kind === 'convert'
          ? `${path.parse(file.originalName).name}.pdf`
          : path.basename(servePath);
      res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(inlineName)}"`);
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      const stream = fs.createReadStream(servePath);
      stream.on('error', error => {
        console.error('Error streaming preview file:', error);
        if (!res.headersSent) {
          res.status(500).json({ message: 'Error streaming file' });
        }
      });
      stream.pipe(res);
    } catch (error: any) {
      console.error('Error previewing file:', error);
      if (!res.headersSent) {
        res.status(500).json({ message: 'Error previewing file', error: error.message });
      }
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
      const uploadsDir = path.resolve(__dirname, '../../uploads');
      const filePath = path.join(uploadsDir, file.path);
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