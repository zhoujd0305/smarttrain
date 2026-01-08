import { v4 as uuidv4 } from 'uuid';
import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';

interface UploadFileParams {
  buffer: Buffer;
  originalName: string;
  mimetype: string;
  size: number;
  courseId: number;
  resourceType: string;
}

interface FileUploadResult {
  filename: string;
  originalName: string;
  path: string;
  mimetype: string;
  size: number;
  url: string;
  etag?: string;
}

class FileStorageService {
  private maxFileSize: number;
  private allowedTypes: string[];
  private uploadsBasePath: string;

  constructor() {
    this.maxFileSize = parseInt(process.env.FILE_MAX_SIZE || '524288000'); // Default 500MB
    this.allowedTypes = process.env.FILE_ALLOWED_TYPES?.split(',') || [
      'video/mp4',
      'video/avi',
      'video/mkv',
      'application/pdf',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'image/jpeg',
      'image/png',
      'image/gif',
      'image/webp'
    ];
    this.uploadsBasePath = path.resolve(__dirname, '../../uploads');
    
    // Ensure uploads directory exists
    if (!fsSync.existsSync(this.uploadsBasePath)) {
      fsSync.mkdirSync(this.uploadsBasePath, { recursive: true });
    }
  }

  /**
   * Validate file before upload
   */
  private validateFile(mimetype: string, size: number): void {
    // Check file size
    if (size > this.maxFileSize) {
      throw new Error(`File size exceeds limit. Maximum size is ${this.maxFileSize / (1024 * 1024)}MB`);
    }

    // Check file type
    if (!this.allowedTypes.includes(mimetype)) {
      throw new Error(`File type not allowed. Allowed types: ${this.allowedTypes.join(', ')}`);
    }
  }

  /**
   * Upload file to local file system
   */
  async uploadFile(params: UploadFileParams): Promise<FileUploadResult> {
    const { buffer, originalName, mimetype, size, courseId, resourceType } = params;
    
    // Validate file
    this.validateFile(mimetype, size);
    
    // Generate unique filename and path
    const fileExtension = originalName.split('.').pop() || '';
    const resourceName = originalName.replace(`.${fileExtension}`, '');
    const uuid = uuidv4().replace(/-/g, '');
    
    // File storage path format: course_{courseId}/{resourceType}/{uuid}.{ext}
    const relativePath = `course_${courseId}/${resourceType}/${uuid}.${fileExtension}`;
    const absolutePath = path.join(this.uploadsBasePath, relativePath);
    
    // Ensure directory exists
    const directoryPath = path.dirname(absolutePath);
    if (!fsSync.existsSync(directoryPath)) {
      fsSync.mkdirSync(directoryPath, { recursive: true });
    }
    
    try {
      // Write file to disk
      await fs.writeFile(absolutePath, buffer);
      
      // Generate file URL with full absolute path
      // Using API_BASE_URL ensures the correct protocol and port, avoiding mixed content issues
      const baseUrl = (process.env.API_BASE_URL || 'http://localhost:3002').replace(/\/api$/, '');
      const url = `${baseUrl}/uploads/${relativePath}`;
      console.log('Generated file URL:', url);
      
      return {
        filename: `${uuid}.${fileExtension}`,
        originalName: resourceName,
        path: relativePath,
        mimetype,
        size,
        url
      };
    } catch (error: any) {
      console.error('Error uploading file to local storage:', error);
      throw new Error(`Failed to upload file: ${error.message}`);
    }
  }

  /**
   * Get file URL
   * @param filePath - The file path in local storage
   * @returns URL for the file
   */
  async getFileUrl(filePath: string, expirySeconds?: number): Promise<string> {
    try {
      // For local storage, we don't need expiry as it's served directly
      // Using API_BASE_URL ensures the correct protocol and port, avoiding mixed content issues
      const baseUrl = (process.env.API_BASE_URL || 'http://localhost:3002').replace(/\/api$/, '');
      const url = `${baseUrl}/uploads/${filePath}`;
      console.log('Generated getFileUrl:', url);
      return url;
    } catch (error) {
      console.error('Error getting file URL:', error);
      throw new Error('Failed to get file URL');
    }
  }

  /**
   * Delete file from local storage
   */
  async deleteFile(filePath: string): Promise<void> {
    try {
      const absolutePath = path.join(this.uploadsBasePath, filePath);
      
      // Check if file exists before deleting
      if (fsSync.existsSync(absolutePath)) {
        await fs.unlink(absolutePath);
        console.log(`File deleted successfully: ${filePath}`);
        
        // Try to clean up empty directories
        this.cleanupEmptyDirectories(path.dirname(absolutePath));
      } else {
        console.warn(`File not found for deletion: ${filePath}`);
      }
    } catch (error) {
      console.error('Error deleting file from local storage:', error);
      throw new Error('Failed to delete file');
    }
  }

  /**
   * Clean up empty directories recursively
   */
  private cleanupEmptyDirectories(directoryPath: string): void {
    try {
      // Don't delete the uploads base directory
      if (directoryPath === this.uploadsBasePath) {
        return;
      }
      
      // Check if directory is empty
      const files = fsSync.readdirSync(directoryPath);
      if (files.length === 0) {
        fsSync.rmdirSync(directoryPath);
        console.log(`Deleted empty directory: ${directoryPath}`);
        // Recursively clean up parent directories
        this.cleanupEmptyDirectories(path.dirname(directoryPath));
      }
    } catch (error) {
      console.error('Error cleaning up empty directories:', error);
    }
  }

  /**
   * List files in a directory
   */
  async listFiles(prefix?: string): Promise<any[]> {
    try {
      const files: any[] = [];
      const listDirectory = async (dirPath: string, relativePath: string = '') => {
        const items = await fs.readdir(dirPath, { withFileTypes: true });
        
        for (const item of items) {
          const itemPath = path.join(dirPath, item.name);
          const itemRelativePath = path.join(relativePath, item.name);
          
          if (item.isDirectory()) {
            await listDirectory(itemPath, itemRelativePath);
          } else {
            const stats = await fs.stat(itemPath);
            files.push({
              name: itemRelativePath,
              size: stats.size,
              lastModified: stats.mtime,
              etag: undefined
            });
          }
        }
      };
      
      const startPath = prefix ? path.join(this.uploadsBasePath, prefix) : this.uploadsBasePath;
      if (fsSync.existsSync(startPath)) {
        await listDirectory(startPath, prefix || '');
      }
      
      return files;
    } catch (error) {
      console.error('Error listing files from local storage:', error);
      return [];
    }
  }
}

export default new FileStorageService();