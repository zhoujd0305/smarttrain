import axios from 'axios';
import FormData from 'form-data';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

// 加载环境变量
const envPath = path.resolve(__dirname, '../.env');
dotenv.config({ path: envPath });

// 新KS服务配置
const NEW_KS_BASE_URL = "https://ks2.newbund31.com:58000";
const API_KEY = "sk-user-23afc3391038e0e68abeb4ee776df2c044f81c053164160988427c64c071e1fb";
const TRAINING_COURSE_PATH_PART_ID = "019ce501-95ac-72af-a7f1-5f5f686e5c51";

// 数据库配置
const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'smarttrain',
  username: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'password',
};

// 动态导入 Sequelize 和模型
async function loadModels() {
  const { Sequelize, DataTypes, Model } = await import('sequelize');

  const sequelize = new Sequelize(
    DB_CONFIG.database,
    DB_CONFIG.username,
    DB_CONFIG.password,
    {
      host: DB_CONFIG.host,
      port: DB_CONFIG.port,
      dialect: 'postgres',
      logging: false,
    }
  );

  // 定义 Course 模型
  class Course extends Model {
    public id!: string;
    public title!: string;
    public ksFolderId!: string | null;
  }

  Course.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
      },
      title: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      ksFolderId: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'ks_folder_id',
      },
    },
    {
      sequelize,
      tableName: 'courses',
      timestamps: true,
      underscored: true,
    }
  );

  // 定义 File 模型
  class File extends Model {
    public id!: string;
    public filename!: string;
    public originalName!: string;
    public path!: string;
    public mimetype!: string;
    public courseId!: string | null;
    public ksDocumentId!: string | null;
    public ksFolderId!: string | null;
  }

  File.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
      },
      filename: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      originalName: {
        type: DataTypes.STRING,
        allowNull: false,
        field: 'original_name',
      },
      path: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      mimetype: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      courseId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'course_id',
      },
      ksDocumentId: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'ks_document_id',
      },
      ksFolderId: {
        type: DataTypes.STRING,
        allowNull: true,
        field: 'ks_folder_id',
      },
    },
    {
      sequelize,
      tableName: 'files',
      timestamps: true,
      underscored: true,
    }
  );

  return { sequelize, Course, File };
}

// KS API 客户端
class KSApiClient {
  private axiosInstance: any;

  constructor() {
    this.axiosInstance = axios.create({
      baseURL: NEW_KS_BASE_URL,
      headers: {
        'Authorization': `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      timeout: 60000,
    });
  }

  // 获取文件夹ID（通过path_part_id查找对应的folder_id）
  async getFolderIdByPathPartId(pathPartId: string): Promise<string | null> {
    try {
      // 获取培训课程文件夹的内容
      const trainingFolderId = await this.getTrainingFolderId();
      if (!trainingFolderId) return null;

      const response = await this.axiosInstance.get(`/v1/folders/${trainingFolderId}/contents`);

      if (response.data && Array.isArray(response.data.items)) {
        const folder = response.data.items.find(
          (item: any) => item.part_type === 'FOLDER' && item.path_part_id === pathPartId
        );
        if (folder && folder.id) {
          return folder.id;
        }
      }
      return null;
    } catch (error: any) {
      console.error(`  ❌ 获取文件夹ID失败:`, error.message);
      return null;
    }
  }

  // 获取培训课程文件夹的folder_id
  async getTrainingFolderId(): Promise<string | null> {
    try {
      const response = await this.axiosInstance.get('/v1/folders');
      
      if (response.data && Array.isArray(response.data.items)) {
        const sharedFolder = response.data.items.find(
          (item: any) => item.part_type === 'FOLDER' && item.name === 'shared'
        );
        
        if (sharedFolder) {
          const sharedContents = await this.axiosInstance.get(`/v1/folders/${sharedFolder.id}/contents`);
          
          if (sharedContents.data && Array.isArray(sharedContents.data.items)) {
            const trainingFolder = sharedContents.data.items.find(
              (item: any) => item.part_type === 'FOLDER' && item.name === '培训课程'
            );
            if (trainingFolder) {
              return trainingFolder.id;
            }
          }
        }
      }
      return null;
    } catch (error: any) {
      console.error(`  ❌ 获取培训课程文件夹ID失败:`, error.message);
      return null;
    }
  }

  // 删除文件夹
  async deleteFolder(folderId: string): Promise<boolean> {
    try {
      console.log(`    🗑️  删除文件夹: ${folderId}`);
      await this.axiosInstance.delete(`/v1/folders/${folderId}`);
      console.log(`    ✅ 文件夹删除成功`);
      return true;
    } catch (error: any) {
      if (error.response && error.response.status === 404) {
        console.log(`    ⚠️ 文件夹不存在，可能已被删除`);
        return true;
      }
      console.error(`    ❌ 删除文件夹失败:`, error.message);
      if (error.response) {
        console.error(`       状态码: ${error.response.status}`);
      }
      return false;
    }
  }

  // 删除文档
  async deleteDocument(documentId: string): Promise<boolean> {
    try {
      console.log(`      🗑️  删除文档: ${documentId}`);
      await this.axiosInstance.delete(`/v1/documents/${documentId}`);
      console.log(`      ✅ 文档删除成功`);
      return true;
    } catch (error: any) {
      if (error.response && error.response.status === 404) {
        console.log(`      ⚠️ 文档不存在，可能已被删除`);
        return true;
      }
      console.error(`      ❌ 删除文档失败:`, error.message);
      return false;
    }
  }

  // 获取文件夹内容
  async getFolderContents(folderId: string): Promise<any[]> {
    try {
      const response = await this.axiosInstance.get(`/v1/folders/${folderId}/contents`);
      return response.data?.items || [];
    } catch (error: any) {
      console.error(`    ❌ 获取文件夹内容失败:`, error.message);
      return [];
    }
  }

  // 创建文件夹
  async createFolder(name: string, parentPathPartId: string): Promise<string | null> {
    try {
      console.log(`  创建文件夹: ${name}`);
      const response = await this.axiosInstance.post('/v1/folders', {
        name,
        parent_path_part_id: parentPathPartId,
      });

      if (response.data && response.data.path_part_id) {
        console.log(`  ✅ 文件夹创建成功: ${response.data.path_part_id}`);
        return response.data.path_part_id;
      }
      return null;
    } catch (error: any) {
      if (error.response && error.response.status === 409) {
        console.log(`  ⚠️ 文件夹已存在，尝试获取现有文件夹...`);
        return this.getExistingFolderPathPartId(name, parentPathPartId);
      }
      console.error(`  ❌ 创建文件夹失败:`, error.message);
      if (error.response) {
        console.error(`     状态码: ${error.response.status}`);
        console.error(`     响应:`, JSON.stringify(error.response.data, null, 2));
      }
      return null;
    }
  }

  // 获取已存在的文件夹 path_part_id
  async getExistingFolderPathPartId(name: string, parentPathPartId: string): Promise<string | null> {
    try {
      // 先获取父文件夹的folder_id
      const trainingFolderId = await this.getTrainingFolderId();
      if (!trainingFolderId) return null;

      const response = await this.axiosInstance.get(`/v1/folders/${trainingFolderId}/contents`);

      if (response.data && Array.isArray(response.data.items)) {
        const existingFolder = response.data.items.find(
          (item: any) => item.part_type === 'FOLDER' && item.name === name
        );
        if (existingFolder && existingFolder.path_part_id) {
          console.log(`  ✅ 找到现有文件夹: ${existingFolder.path_part_id}`);
          return existingFolder.path_part_id;
        }
      }
      console.log(`  ⚠️ 未找到现有文件夹: ${name}`);
      return null;
    } catch (error: any) {
      console.error(`  ❌ 获取现有文件夹失败:`, error.message);
      return null;
    }
  }

  // 上传文档
  async uploadDocument(
    fileBuffer: Buffer,
    filename: string,
    pathPartId: string
  ): Promise<string | null> {
    try {
      const formData = new FormData();
      formData.append('file', fileBuffer, filename);
      formData.append('path_part_id', pathPartId);
      formData.append('name', filename);

      const response = await this.axiosInstance.post('/v1/documents/ingest', formData, {
        headers: {
          ...formData.getHeaders(),
          'Authorization': `Bearer ${API_KEY}`,
        },
        timeout: 300000,
      });

      if (response.data && response.data.document_id) {
        return response.data.document_id;
      }
      return null;
    } catch (error: any) {
      console.error(`  ❌ 上传文档失败:`, error.message);
      if (error.response) {
        console.error(`     状态码: ${error.response.status}`);
        console.error(`     响应:`, JSON.stringify(error.response.data, null, 2));
      }
      return null;
    }
  }
}

// 迁移服务
class CourseMigrationService {
  private ksClient: KSApiClient;
  private uploadsDir: string;
  private Course: any;
  private File: any;
  private sequelize: any;

  constructor(Course: any, File: any, sequelize: any) {
    this.ksClient = new KSApiClient();
    this.uploadsDir = path.resolve(__dirname, '../uploads');
    this.Course = Course;
    this.File = File;
    this.sequelize = sequelize;
  }

  async migrate() {
    console.log('=== 开始课程迁移到新版 KS ===\n');
    console.log(`数据库配置: ${DB_CONFIG.host}:${DB_CONFIG.port}/${DB_CONFIG.database}`);
    console.log(`上传目录: ${this.uploadsDir}\n`);

    try {
      // 测试数据库连接
      await this.sequelize.authenticate();
      console.log('✅ 数据库连接成功\n');

      // 步骤1: 清理现有的课程文件夹
      console.log('=== 步骤1: 清理现有的课程文件夹 ===\n');
      await this.cleanupExistingFolders();

      // 步骤2: 迁移所有课程
      console.log('\n=== 步骤2: 重新创建课程文件夹并上传资源 ===\n');
      
      // 获取所有课程
      const courses = await this.Course.findAll();
      console.log(`📚 找到 ${courses.length} 个课程需要迁移\n`);

      let successCount = 0;
      let failCount = 0;

      for (const course of courses) {
        const success = await this.migrateCourse(course);
        if (success) {
          successCount++;
        } else {
          failCount++;
        }
      }

      console.log('\n=== 迁移完成 ===');
      console.log(`✅ 成功: ${successCount} 个课程`);
      console.log(`❌ 失败: ${failCount} 个课程`);

    } catch (error) {
      console.error('迁移失败:', error);
    }
  }

  // 清理现有的课程文件夹
  async cleanupExistingFolders() {
    try {
      // 获取培训课程文件夹的folder_id
      const trainingFolderId = await this.ksClient.getTrainingFolderId();
      if (!trainingFolderId) {
        console.log('⚠️ 无法获取培训课程文件夹ID，跳过清理');
        return;
      }

      console.log(`培训课程文件夹ID: ${trainingFolderId}`);

      // 获取培训课程文件夹下的所有内容
      const contents = await this.ksClient.getFolderContents(trainingFolderId);
      console.log(`找到 ${contents.length} 个项目\n`);

      // 过滤出课程文件夹（排除非文件夹项目）
      const courseFolders = contents.filter((item: any) => item.part_type === 'FOLDER');
      console.log(`找到 ${courseFolders.length} 个课程文件夹需要删除\n`);

      // 删除每个课程文件夹
      for (const folder of courseFolders) {
        console.log(`🗑️  删除课程文件夹: ${folder.name} (${folder.id})`);
        
        // 先删除文件夹内的所有文档
        const folderContents = await this.ksClient.getFolderContents(folder.id);
        const documents = folderContents.filter((item: any) => item.part_type === 'DOCUMENT');
        
        console.log(`   文件夹内有 ${documents.length} 个文档`);
        
        for (const doc of documents) {
          await this.ksClient.deleteDocument(doc.id);
        }

        // 删除文件夹
        await this.ksClient.deleteFolder(folder.id);
      }

      console.log('\n✅ 现有课程文件夹清理完成');

      // 清空数据库中的ksFolderId和ksDocumentId
      console.log('\n🗑️  清空数据库中的KS相关字段...');
      await this.Course.update({ ksFolderId: null }, { where: {} });
      await this.File.update({ ksDocumentId: null, ksFolderId: null }, { where: {} });
      console.log('✅ 数据库字段已清空');

    } catch (error: any) {
      console.error('❌ 清理现有文件夹失败:', error.message);
    }
  }

  async migrateCourse(course: any): Promise<boolean> {
    console.log(`\n📖 处理课程: ${course.title} (ID: ${course.id})`);

    try {
      // 1. 在新KS中创建课程文件夹
      const folderPathPartId = await this.ksClient.createFolder(
        course.title,
        TRAINING_COURSE_PATH_PART_ID
      );

      if (!folderPathPartId) {
        console.log(`  ❌ 无法创建或获取文件夹，跳过此课程`);
        return false;
      }

      // 更新课程的 ksFolderId
      await course.update({ ksFolderId: folderPathPartId });
      console.log(`  ✅ 课程文件夹已更新: ${folderPathPartId}`);

      // 2. 获取课程的所有文件
      const files = await this.File.findAll({
        where: { courseId: course.id },
      });

      console.log(`  📄 找到 ${files.length} 个文件需要上传`);

      // 3. 上传每个文件
      let uploadedCount = 0;
      for (const file of files) {
        const success = await this.migrateFile(file, folderPathPartId);
        if (success) {
          uploadedCount++;
        }
      }

      console.log(`  ✅ 课程处理完成，成功上传 ${uploadedCount}/${files.length} 个文件`);
      return true;

    } catch (error: any) {
      console.error(`  ❌ 处理课程失败:`, error.message);
      return false;
    }
  }

  async migrateFile(file: any, folderPathPartId: string): Promise<boolean> {
    try {
      console.log(`    📄 处理文件: ${file.originalName}`);

      // 检查文件类型是否支持
      const supportedTypes = [
        'application/pdf',
        'image/png',
        'image/jpeg',
        'image/jpg',
        'image/webp',
      ];

      if (!supportedTypes.includes(file.mimetype)) {
        console.log(`    ⚠️ 不支持的文件类型: ${file.mimetype}，跳过`);
        return false;
      }

      // 构建文件路径
      const filePath = path.join(this.uploadsDir, file.path);

      // 检查文件是否存在
      if (!fs.existsSync(filePath)) {
        console.log(`    ⚠️ 文件不存在: ${filePath}，跳过`);
        return false;
      }

      // 读取文件
      const fileBuffer = fs.readFileSync(filePath);
      console.log(`    📊 文件大小: ${(fileBuffer.length / 1024 / 1024).toFixed(2)} MB`);

      // 上传到新版KS
      const documentId = await this.ksClient.uploadDocument(
        fileBuffer,
        file.originalName,
        folderPathPartId
      );

      if (documentId) {
        // 更新文件的 ksDocumentId 和 ksFolderId
        await file.update({
          ksDocumentId: documentId,
          ksFolderId: folderPathPartId,
        });
        console.log(`    ✅ 文件上传成功: ${documentId}`);
        return true;
      } else {
        console.log(`    ❌ 文件上传失败`);
        return false;
      }

    } catch (error: any) {
      console.error(`    ❌ 处理文件失败:`, error.message);
      return false;
    }
  }
}

// 执行迁移
async function main() {
  try {
    const { sequelize, Course, File } = await loadModels();

    const migrationService = new CourseMigrationService(Course, File, sequelize);
    await migrationService.migrate();

    console.log('\n迁移脚本执行完毕');
    await sequelize.close();
    process.exit(0);
  } catch (error) {
    console.error('迁移脚本执行失败:', error);
    process.exit(1);
  }
}

main();
