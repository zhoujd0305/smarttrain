# Minio对象存储集成开发设计文档

## 1. 概述

本设计文档旨在说明如何将Minio对象存储集成到智能培训平台中，实现课程资源的持久化存储和访问。通过Minio，我们可以提供可靠、高性能的文件存储服务，支持大文件上传、版本控制和访问控制。

## 2. 系统架构

### 2.1 整体架构

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│     前端应用     │     │    后端服务     │     │    Minio存储    │
├─────────────────┤     ├─────────────────┤     ├─────────────────┤
│ 课程资源上传    │────▶│ 文件上传API     │────▶│ 存储桶管理      │
│ 课程资源预览    │◀────│ 文件访问API     │◀────│ 对象存储        │
└─────────────────┘     └────────┬────────┘     └─────────────────┘
                                 │
                                 ▼
                         ┌─────────────────┐
                         │    MySQL数据库   │
                         ├─────────────────┤
                         │ 存储文件元数据   │
                         └─────────────────┘
```

### 2.2 技术栈

| 组件 | 技术 | 版本 |
|------|------|------|
| 后端框架 | Node.js | 18+ |
| Web框架 | Express | 4.x |
| ORM | Sequelize | 6.x |
| 数据库 | MySQL | 8.x |
| 对象存储 | Minio | 最新稳定版 |
| Minio客户端 | minio | 7.x |
| 文件上传 | multer | 1.x |
| 开发语言 | TypeScript | 5.x |

## 3. Minio配置

### 3.1 Minio服务配置

| 配置项 | 取值 | 说明 |
|-------|------|------|
| 服务地址 | http://localhost:9000 | Minio服务端点 |
| 访问密钥 | qiantan | 访问密钥（用户名） |
| 密钥 | qiantan123 | 密钥（密码） |
| 存储桶名 | smarttrain | 用于存储课程资源的存储桶 |
| 区域 | us-east-1 | 默认区域 |
| 路径风格 | path | 使用路径风格访问（而非域名风格） |

### 3.2 存储目录结构

```
└── smarttrain/           # 存储桶
    ├── courses/          # 课程资源目录
    │   ├── videos/       # 视频资源
    │   └── documents/    # 文档资源
    └── thumbnails/       # 缩略图资源
```

## 4. 数据库设计

### 4.1 文件表 (`files`) 更新

| 字段名 | 数据类型 | 约束 | 描述 |
|-------|---------|------|------|
| `id` | `UUID` | `PRIMARY KEY, DEFAULT UUIDV4` | 文件唯一标识 |
| `filename` | `VARCHAR(255)` | `NOT NULL` | 文件名 |
| `originalName` | `VARCHAR(255)` | `NOT NULL` | 原始文件名 |
| `path` | `VARCHAR(255)` | `NOT NULL` | Minio存储路径 |
| `mimetype` | `VARCHAR(100)` | `NOT NULL` | 文件MIME类型 |
| `size` | `BIGINT` | `NOT NULL` | 文件大小（字节） |
| `url` | `VARCHAR(255)` | `NOT NULL` | 文件访问URL |
| `status` | `ENUM('active', 'deleted')` | `NOT NULL, DEFAULT 'active'` | 文件状态 |
| `version` | `INTEGER` | `NOT NULL, DEFAULT 1` | 文件版本 |
| `bucketName` | `VARCHAR(100)` | `NOT NULL, DEFAULT 'smarttrain'` | 存储桶名称 |
| `etag` | `VARCHAR(255)` | `NULL` | 文件ETag（用于校验） |
| `createdAt` | `DATETIME` | `NOT NULL, DEFAULT CURRENT_TIMESTAMP` | 创建时间 |
| `updatedAt` | `DATETIME` | `NOT NULL, DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | 更新时间 |

## 5. 后端实现

### 5.1 项目结构

```
backend/
├── src/
│   ├── config/
│   │   └── minio.ts            # Minio客户端配置
│   ├── controllers/
│   │   ├── courseController.ts  # 课程控制器
│   │   └── fileController.ts    # 文件控制器
│   ├── middlewares/
│   │   └── upload.ts           # 文件上传中间件
│   ├── models/
│   │   ├── Course.ts           # 课程模型
│   │   └── File.ts             # 文件模型
│   ├── routes/
│   │   ├── courseRoutes.ts     # 课程路由
│   │   └── fileRoutes.ts       # 文件路由
│   └── services/
│       └── minioService.ts     # Minio服务层
├── .env                        # 环境变量
└── package.json                # 依赖配置
```

### 5.2 依赖安装

```bash
npm install minio @types/minio multer uuid
```

### 5.3 配置文件

#### 5.3.1 .env文件

```env
# Minio Configuration
MINIO_ENDPOINT=localhost
MINIO_PORT=9000
MINIO_ACCESS_KEY=qiantan
MINIO_SECRET_KEY=qiantan123
MINIO_BUCKET=smarttrain
MINIO_USE_SSL=false
MINIO_REGION=us-east-1
```

#### 5.3.2 Minio客户端配置 (`config/minio.ts`)

```typescript
import { Client } from 'minio';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

// Create Minio client instance
const minioClient = new Client({
  endPoint: process.env.MINIO_ENDPOINT || 'localhost',
  port: parseInt(process.env.MINIO_PORT || '9000'),
  useSSL: process.env.MINIO_USE_SSL === 'true',
  accessKey: process.env.MINIO_ACCESS_KEY || 'minioadmin',
  secretKey: process.env.MINIO_SECRET_KEY || 'minioadmin',
  region: process.env.MINIO_REGION || 'us-east-1',
  pathStyle: true,
});

// Check if bucket exists, create if not
const initializeMinio = async () => {
  const bucketName = process.env.MINIO_BUCKET || 'smarttrain';
  try {
    const exists = await minioClient.bucketExists(bucketName);
    if (!exists) {
      await minioClient.makeBucket(bucketName);
      console.log(`Bucket '${bucketName}' created successfully.`);
      
      // Set public policy for the bucket
      const policy = JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Principal: '*',
            Action: ['s3:GetObject'],
            Resource: [`arn:aws:s3:::${bucketName}/*`]
          }
        ]
      });
      await minioClient.setBucketPolicy(bucketName, policy);
      console.log(`Public policy set for bucket '${bucketName}'.`);
    } else {
      console.log(`Bucket '${bucketName}' already exists.`);
    }
  } catch (error) {
    console.error('Error initializing Minio:', error);
  }
};

export { minioClient, initializeMinio };
```

### 5.4 服务层实现 (`services/minioService.ts`)

```typescript
import { minioClient } from '../config/minio';
import { v4 as uuidv4 } from 'uuid';

interface UploadFileParams {
  buffer: Buffer;
  originalName: string;
  mimetype: string;
  size: number;
  folder: string;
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

class MinioService {
  private bucketName: string;

  constructor() {
    this.bucketName = process.env.MINIO_BUCKET || 'smarttrain';
  }

  /**
   * Upload file to Minio
   */
  async uploadFile(params: UploadFileParams): Promise<FileUploadResult> {
    const { buffer, originalName, mimetype, size, folder } = params;
    
    // Generate unique filename
    const fileExtension = originalName.split('.').pop() || '';
    const uniqueFilename = `${uuidv4()}.${fileExtension}`;
    const objectName = `${folder}/${uniqueFilename}`;
    
    // Upload file to Minio
    const etag = await minioClient.putObject(
      this.bucketName,
      objectName,
      buffer,
      size,
      { 'Content-Type': mimetype }
    );
    
    // Generate file URL
    const url = await minioClient.presignedGetObject(this.bucketName, objectName, 60 * 60 * 24 * 365); // 1 year expiry
    
    return {
      filename: uniqueFilename,
      originalName,
      path: objectName,
      mimetype,
      size,
      url,
      etag
    };
  }

  /**
   * Get file URL
   */
  async getFileUrl(objectName: string): Promise<string> {
    return await minioClient.presignedGetObject(this.bucketName, objectName, 60 * 60 * 24 * 365);
  }

  /**
   * Delete file from Minio
   */
  async deleteFile(objectName: string): Promise<void> {
    await minioClient.removeObject(this.bucketName, objectName);
  }

  /**
   * List files in a bucket
   */
  async listFiles(prefix?: string): Promise<any[]> {
    const files: any[] = [];
    
    for await (const obj of minioClient.listObjectsV2(this.bucketName, prefix, true)) {
      files.push(obj);
    }
    
    return files;
  }
}

export default new MinioService();
```

### 5.5 文件上传中间件 (`middlewares/upload.ts`)

```typescript
import multer from 'multer';

// Configure multer to use memory storage
const storage = multer.memoryStorage();

// File filter to accept only certain file types
const fileFilter = (req: any, file: any, cb: any) => {
  // Accept video and document files
  if (
    file.mimetype.startsWith('video/') ||
    file.mimetype.startsWith('application/pdf') ||
    file.mimetype === 'application/msword' ||
    file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    cb(null, true);
  } else {
    cb(new Error('Only video and document files are allowed!'), false);
  }
};

// Configure multer
const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 500 * 1024 * 1024, // 500MB file size limit
  },
});

export default upload;
```

### 5.6 文件模型更新 (`models/File.ts`)

```typescript
import { DataTypes, Model } from 'sequelize';
import sequelize from './index';

class File extends Model {
  public id!: string;
  public filename!: string;
  public originalName!: string;
  public path!: string;
  public mimetype!: string;
  public size!: number;
  public url!: string;
  public status!: 'active' | 'deleted';
  public version!: number;
  public bucketName!: string;
  public etag!: string;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

File.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    filename: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    originalName: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    path: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    mimetype: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    size: {
      type: DataTypes.BIGINT,
      allowNull: false,
    },
    url: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM('active', 'deleted'),
      allowNull: false,
      defaultValue: 'active',
    },
    version: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
    },
    bucketName: {
      type: DataTypes.STRING(100),
      allowNull: false,
      defaultValue: 'smarttrain',
    },
    etag: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: 'files',
    timestamps: true,
  }
);

export default File;
```

### 5.7 文件控制器 (`controllers/fileController.ts`)

```typescript
import { Request, Response } from 'express';
import File from '../models/File';
import minioService from '../services/minioService';

class FileController {
  /**
   * Upload file to Minio
   */
  async uploadFile(req: Request, res: Response) {
    try {
      if (!req.file) {
        return res.status(400).json({ message: 'No file uploaded' });
      }

      const { buffer, originalname, mimetype, size } = req.file;
      const folder = req.body.folder || 'courses/videos';

      // Upload to Minio
      const uploadResult = await minioService.uploadFile({
        buffer,
        originalName: originalname,
        mimetype,
        size,
        folder,
      });

      // Save file metadata to database
      const file = await File.create(uploadResult);

      return res.status(201).json({
        message: 'File uploaded successfully',
        file,
      });
    } catch (error) {
      console.error('Error uploading file:', error);
      return res.status(500).json({ message: 'Error uploading file', error });
    }
  }

  /**
   * Get file by ID
   */
  async getFile(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const file = await File.findByPk(id);

      if (!file) {
        return res.status(404).json({ message: 'File not found' });
      }

      return res.status(200).json(file);
    } catch (error) {
      console.error('Error getting file:', error);
      return res.status(500).json({ message: 'Error getting file', error });
    }
  }

  /**
   * Delete file
   */
  async deleteFile(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const file = await File.findByPk(id);

      if (!file) {
        return res.status(404).json({ message: 'File not found' });
      }

      // Delete from Minio
      await minioService.deleteFile(file.path);

      // Update file status to deleted
      await file.update({ status: 'deleted' });

      return res.status(200).json({ message: 'File deleted successfully' });
    } catch (error) {
      console.error('Error deleting file:', error);
      return res.status(500).json({ message: 'Error deleting file', error });
    }
  }
}

export default new FileController();
```

### 5.8 文件路由 (`routes/fileRoutes.ts`)

```typescript
import express from 'express';
import fileController from '../controllers/fileController';
import upload from '../middlewares/upload';

const router = express.Router();

// Upload file
router.post('/upload', upload.single('file'), fileController.uploadFile);

// Get file by ID
router.get('/:id', fileController.getFile);

// Delete file
router.delete('/:id', fileController.deleteFile);

export default router;
```

### 5.9 主应用入口更新 (`app.ts`)

```typescript
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { initializeMinio } from './config/minio';

// Import routes
import fileRoutes from './routes/fileRoutes';
import courseRoutes from './routes/courseRoutes';

// Load environment variables
dotenv.config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Initialize Minio
initializeMinio();

// Routes
app.use('/api/files', fileRoutes);
app.use('/api/courses', courseRoutes);

// Start server
const PORT = process.env.PORT || 3002;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
```

### 5.10 课程控制器更新 (`controllers/courseController.ts`)

```typescript
import { Request, Response } from 'express';
import Course from '../models/Course';
import File from '../models/File';
import minioService from '../services/minioService';

class CourseController {
  // ... existing methods ...

  /**
   * Create course with file
   */
  async createCourse(req: Request, res: Response) {
    try {
      const { title, thumbnail, duration, author, department, description, type, fileId } = req.body;

      // Create course
      const course = await Course.create({
        title,
        thumbnail,
        duration,
        author,
        progress: 0,
        status: 'draft',
        department,
        description,
        resourceUrl: '',
        type,
        fileId,
      });

      // If fileId is provided, update resourceUrl
      if (fileId) {
        const file = await File.findByPk(fileId);
        if (file) {
          course.resourceUrl = file.url;
          await course.save();
        }
      }

      return res.status(201).json(course);
    } catch (error) {
      console.error('Error creating course:', error);
      return res.status(500).json({ message: 'Error creating course', error });
    }
  }

  // ... other methods ...
}

export default new CourseController();
```

## 6. 前端集成

### 6.1 文件上传示例

```typescript
// VideoCreation.tsx (updated)
async function handleFileUpload(file: File) {
  try {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('folder', 'courses/videos');

    const response = await fetch('http://localhost:3002/api/files/upload', {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      throw new Error('File upload failed');
    }

    const data = await response.json();
    return data.file.id;
  } catch (error) {
    console.error('Error uploading file:', error);
    throw error;
  }
}
```

## 7. 测试策略

### 7.1 单元测试

```bash
# Test Minio service
npm run test:unit -- services/minioService.test.ts

# Test file controller
npm run test:unit -- controllers/fileController.test.ts
```

### 7.2 集成测试

```bash
# Test file upload flow
npm run test:integration -- file-upload.test.ts

# Test course creation with file
npm run test:integration -- course-with-file.test.ts
```

### 7.3 手动测试

1. 启动Minio服务
2. 启动后端服务
3. 使用Postman测试文件上传API
4. 验证文件是否成功上传到Minio
5. 验证文件元数据是否存储到数据库
6. 测试文件访问API

## 8. 安全性考虑

1. **访问控制**：Minio存储桶设置适当的访问策略
2. **文件类型验证**：只允许上传指定类型的文件
3. **文件大小限制**：限制单个文件大小不超过500MB
4. **文件名安全**：使用UUID生成唯一文件名，防止路径遍历攻击
5. **HTTPS**：生产环境使用HTTPS协议
6. **访问密钥管理**：使用环境变量存储Minio访问密钥
7. **CORS配置**：限制允许的源

## 9. 性能优化

1. **并发上传**：支持分片上传大文件
2. **CDN缓存**：考虑使用CDN加速文件访问
3. **预签名URL**：使用预签名URL进行安全的文件访问
4. **文件压缩**：对文本文件进行压缩存储
5. **异步处理**：大文件上传使用异步处理

## 10. 部署建议

1. **Minio部署**：
   - 生产环境建议使用分布式部署
   - 配置监控和告警
   - 定期备份存储数据

2. **后端部署**：
   - 使用PM2或Docker部署Node.js应用
   - 配置负载均衡
   - 启用日志记录

3. **数据库部署**：
   - 配置主从复制
   - 定期备份数据库
   - 优化数据库索引

## 11. 版本历史

| 版本 | 日期 | 变更内容 |
|------|------|----------|
| 1.0 | 2025-12-02 | 初始版本，Minio集成设计 |

## 12. 参考文档

1. [Minio官方文档](https://docs.min.io/)
2. [Minio Node.js Client文档](https://docs.min.io/docs/javascript-client-api-reference.html)
3. [Express文件上传指南](https://expressjs.com/en/guide/uploading-files.html)
4. [Sequelize文档](https://sequelize.org/master/)
