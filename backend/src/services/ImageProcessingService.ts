import sharp from 'sharp';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';

export interface ProcessedImage {
  original: string;
  thumbnail: string;
  preview: string;
  filename: string;
}

export interface ImageValidationResult {
  valid: boolean;
  error?: string;
}

class ImageProcessingService {
  private readonly uploadDir: string;
  private readonly allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
  private readonly maxWidth = 2048;
  private readonly maxHeight = 2048;
  private readonly maxFileSize = 10 * 1024 * 1024; // 10MB

  constructor() {
    this.uploadDir = path.resolve(__dirname, '../../uploads/goods');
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
   * 处理上传的图片
   * 生成原图、缩略图、预览图三个版本
   */
  async processImage(file: Express.Multer.File): Promise<ProcessedImage> {
    const filename = uuidv4();
    const ext = '.jpg'; // 统一转换为 jpg

    const originalPath = path.join(this.uploadDir, `${filename}${ext}`);
    const thumbnailPath = path.join(this.uploadDir, `${filename}_thumb${ext}`);
    const previewPath = path.join(this.uploadDir, `${filename}_preview${ext}`);

    try {
      // 读取图片元数据
      const metadata = await sharp(file.path).metadata();
      const width = metadata.width || 0;
      const height = metadata.height || 0;

      // 1. 处理原图 - 限制最大尺寸，压缩质量
      await this.processOriginal(file.path, originalPath, width, height);

      // 2. 生成缩略图 - 200x200，用于列表展示
      await this.processThumbnail(file.path, thumbnailPath);

      // 3. 生成预览图 - 800x600，用于详情页
      await this.processPreview(file.path, previewPath, width, height);

      // 删除原始上传的临时文件
      if (fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }

      return {
        original: `/uploads/goods/${filename}${ext}`,
        thumbnail: `/uploads/goods/${filename}_thumb${ext}`,
        preview: `/uploads/goods/${filename}_preview${ext}`,
        filename: `${filename}${ext}`
      };
    } catch (error) {
      // 清理已生成的文件
      this.cleanupFiles([originalPath, thumbnailPath, previewPath]);
      throw error;
    }
  }

  /**
   * 处理原图
   */
  private async processOriginal(
    inputPath: string,
    outputPath: string,
    width: number,
    height: number
  ): Promise<void> {
    let pipeline = sharp(inputPath)
      .rotate() // 自动根据 EXIF 旋转
      .jpeg({ quality: 85, progressive: true });

    // 如果图片尺寸过大，进行等比缩放
    if (width > this.maxWidth || height > this.maxHeight) {
      pipeline = pipeline.resize(this.maxWidth, this.maxHeight, {
        fit: 'inside',
        withoutEnlargement: true
      });
    }

    await pipeline.toFile(outputPath);
  }

  /**
   * 生成缩略图 - 保持原始比例，限制最大宽度
   */
  private async processThumbnail(inputPath: string, outputPath: string): Promise<void> {
    await sharp(inputPath)
      .rotate()
      .resize(400, null, {
        fit: 'inside',
        withoutEnlargement: true
      })
      .jpeg({ quality: 80, progressive: true })
      .toFile(outputPath);
  }

  /**
   * 生成预览图 - 保持原始比例，限制最大宽度
   */
  private async processPreview(
    inputPath: string,
    outputPath: string,
    width: number,
    height: number
  ): Promise<void> {
    let pipeline = sharp(inputPath)
      .rotate()
      .resize(800, null, {
        fit: 'inside',
        withoutEnlargement: true
      })
      .jpeg({ quality: 85, progressive: true });

    await pipeline.toFile(outputPath);
  }

  /**
   * 添加水印
   */
  async addWatermark(imagePath: string, watermarkText: string = 'SmartTrain'): Promise<void> {
    const tempPath = `${imagePath}.temp`;

    await sharp(imagePath)
      .composite([
        {
          input: Buffer.from(
            `<svg width="200" height="50">
              <text x="10" y="35" font-family="Arial" font-size="24" fill="rgba(255,255,255,0.5)">${watermarkText}</text>
            </svg>`
          ),
          gravity: 'southeast',
          blend: 'over'
        }
      ])
      .toFile(tempPath);

    // 替换原文件
    fs.renameSync(tempPath, imagePath);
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
      path.join(this.uploadDir, `${baseName}_thumb${ext}`),
      path.join(this.uploadDir, `${baseName}_preview${ext}`)
    ];

    this.cleanupFiles(filesToDelete);
  }

  /**
   * 批量删除图片
   */
  deleteImages(imageUrls: string[]): void {
    imageUrls.forEach(url => this.deleteImage(url));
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

  /**
   * 清理未使用的图片文件
   * @param usedImageUrls 数据库中正在使用的图片URL列表
   */
  async cleanupUnusedImages(usedImageUrls: string[]): Promise<{ deleted: number; errors: string[] }> {
    const deleted: string[] = [];
    const errors: string[] = [];

    // 获取所有已使用的文件名
    const usedFilenames = new Set(
      usedImageUrls.map(url => path.basename(url))
    );

    // 读取 uploads/goods 目录
    if (!fs.existsSync(this.uploadDir)) {
      return { deleted: 0, errors: [] };
    }

    const files = fs.readdirSync(this.uploadDir);

    for (const file of files) {
      // 跳过非图片文件
      if (!file.match(/\.(jpg|jpeg|png|gif|webp)$/i)) {
        continue;
      }

      // 获取基础文件名（去掉 _thumb, _preview 后缀）
      const baseName = file.replace(/_(thumb|preview)\./, '.');

      // 如果文件未被使用，删除它
      if (!usedFilenames.has(baseName)) {
        try {
          fs.unlinkSync(path.join(this.uploadDir, file));
          deleted.push(file);
        } catch (error) {
          errors.push(`Failed to delete ${file}: ${error}`);
        }
      }
    }

    return { deleted: deleted.length, errors };
  }
}

export default new ImageProcessingService();
