import sharp from 'sharp';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';

export interface ProcessedCourseImage {
  original: string;
  thumbnail: string;
  filename: string;
}

export interface ImageValidationResult {
  valid: boolean;
  error?: string;
}

class CourseImageService {
  private readonly uploadDir: string;
  private readonly allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
  private readonly maxWidth = 1920;
  private readonly maxHeight = 1080;
  // 与前端 ImageUploader 的上限保持一致（10MB）。即使前端压缩失败
  // 回退为原图，后端仍能接收并用 sharp 压缩。
  private readonly maxFileSize = 10 * 1024 * 1024; // 10MB

  constructor() {
    this.uploadDir = path.resolve(__dirname, '../../uploads/courses');
    this.ensureDirectoryExists();
  }

  private ensureDirectoryExists(): void {
    if (!fs.existsSync(this.uploadDir)) {
      fs.mkdirSync(this.uploadDir, { recursive: true });
    }
  }

  /**
   * 验证图片文件
   */
  validateImage(file: Express.Multer.File): ImageValidationResult {
    // 验证文件类型
    if (!this.allowedTypes.includes(file.mimetype)) {
      return {
        valid: false,
        error: '只支持 JPG、PNG、GIF、WEBP 格式的图片'
      };
    }

    // 验证文件大小
    if (file.size > this.maxFileSize) {
      return {
        valid: false,
        error: '图片大小不能超过 10MB'
      };
    }

    return { valid: true };
  }

  /**
   * 处理上传的课程封面图片
   * 生成原图和缩略图两个版本
   */
  async processImage(file: Express.Multer.File): Promise<ProcessedCourseImage> {
    const filename = uuidv4();
    const ext = '.jpg'; // 统一转换为 jpg

    const originalPath = path.join(this.uploadDir, `${filename}${ext}`);
    const thumbnailPath = path.join(this.uploadDir, `${filename}_thumb${ext}`);

    try {
      // 读取图片元数据
      const metadata = await sharp(file.path).metadata();
      const width = metadata.width || 0;
      const height = metadata.height || 0;

      // 1. 处理原图 - 限制最大尺寸，压缩质量
      await this.processOriginal(file.path, originalPath, width, height);

      // 2. 生成缩略图 - 400x225，用于列表展示
      await this.processThumbnail(file.path, thumbnailPath);

      // 删除原始上传的临时文件
      if (fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }

      return {
        original: `/uploads/courses/${filename}${ext}`,
        thumbnail: `/uploads/courses/${filename}_thumb${ext}`,
        filename: `${filename}${ext}`
      };
    } catch (error) {
      // 清理已生成的文件
      this.cleanupFiles([originalPath, thumbnailPath]);
      throw error;
    }
  }

  /**
   * 处理原图 - 保持原始比例，只压缩质量
   */
  private async processOriginal(
    inputPath: string,
    outputPath: string,
    width: number,
    height: number
  ): Promise<void> {
    let pipeline = sharp(inputPath)
      .rotate() // 自动根据 EXIF 旋转
      .jpeg({ quality: 90, progressive: true });

    // 如果图片尺寸过大，进行等比缩放（保持原始比例）
    if (width > this.maxWidth || height > this.maxHeight) {
      pipeline = pipeline.resize(this.maxWidth, this.maxHeight, {
        fit: 'inside', // 保持比例，不裁剪
        withoutEnlargement: true
      });
    }

    await pipeline.toFile(outputPath);
  }

  /**
   * 生成缩略图 - 16:9 比例，用于课程列表展示
   */
  private async processThumbnail(inputPath: string, outputPath: string): Promise<void> {
    await sharp(inputPath)
      .rotate()
      .resize(400, 225, {
        fit: 'cover',
        withoutEnlargement: true
      })
      .jpeg({ quality: 85, progressive: true })
      .toFile(outputPath);
  }

  /**
   * 删除图片文件
   */
  deleteImage(imageUrl: string): void {
    if (!imageUrl) return;

    const filename = path.basename(imageUrl);
    const baseName = filename.replace(/\.[^.]+$/, '');
    const ext = path.extname(filename);

    // 删除所有版本
    const filesToDelete = [
      path.join(this.uploadDir, `${baseName}${ext}`),
      path.join(this.uploadDir, `${baseName}_thumb${ext}`)
    ];

    this.cleanupFiles(filesToDelete);
  }

  /**
   * 清理文件
   */
  private cleanupFiles(filePaths: string[]): void {
    filePaths.forEach(filePath => {
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch (error) {
          console.error(`Failed to delete file: ${filePath}`, error);
        }
      }
    });
  }

  /**
   * 获取图片尺寸
   */
  async getImageDimensions(imagePath: string): Promise<{ width: number; height: number }> {
    const metadata = await sharp(imagePath).metadata();
    return {
      width: metadata.width || 0,
      height: metadata.height || 0
    };
  }
}

export default new CourseImageService();
