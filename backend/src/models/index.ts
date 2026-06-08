import { Sequelize, Op } from 'sequelize';
import dotenv from 'dotenv';
import path from 'path';
import os from 'os';

// Load environment variables from the correct path
const envPath = path.resolve(__dirname, '../../.env');
console.log('Loading .env file from:', envPath);
const result = dotenv.config({ path: envPath });
if (result.error) {
  console.error('Error loading .env file:', result.error);
} else {
  console.log('.env file loaded successfully');
  console.log('Loaded env variables:', Object.keys(result.parsed || {}));
}

// Debug: Log environment variables using parsed result
const dbConfig = {
  name: result.parsed?.DB_NAME || 'smarttrain',
  user: result.parsed?.DB_USER || 'root',
  password: result.parsed?.DB_PASSWORD || 'password',
  host: result.parsed?.DB_HOST || 'localhost',
  port: parseInt(result.parsed?.DB_PORT || '3306')
};

console.log('DB_NAME:', dbConfig.name);
console.log('DB_USER:', dbConfig.user);
console.log('DB_PASSWORD:', dbConfig.password ? '***SET***' : 'NOT SET');
console.log('DB_HOST:', dbConfig.host);
console.log('DB_PORT:', dbConfig.port);

// 计算连接池大小（考虑PM2集群模式）
const DB_MAX_CONNECTIONS = parseInt(process.env.DB_MAX_CONNECTIONS || '100', 10);
const RESERVED_CONNECTIONS = 20;
const CPU_COUNT = os.cpus().length;

let PM2_INSTANCE_COUNT = 1;
if (process.env.NODE_APP_INSTANCE !== undefined) {
  if (process.env.PM2_INSTANCES === 'max') {
    PM2_INSTANCE_COUNT = CPU_COUNT;
  } else if (process.env.PM2_INSTANCES) {
    const parsed = parseInt(process.env.PM2_INSTANCES, 10);
    PM2_INSTANCE_COUNT = isNaN(parsed) ? CPU_COUNT : parsed;
  } else {
    PM2_INSTANCE_COUNT = CPU_COUNT;
  }
}

const POOL_MAX = Math.floor((DB_MAX_CONNECTIONS - RESERVED_CONNECTIONS) / PM2_INSTANCE_COUNT);
const POOL_MIN = Math.max(2, Math.floor(POOL_MAX / 4));

console.log(`[Database Pool] CPU cores: ${CPU_COUNT}`);
console.log(`[Database Pool] PM2 instances: ${PM2_INSTANCE_COUNT}`);
console.log(`[Database Pool] Max connections per instance: ${POOL_MAX}`);
console.log(`[Database Pool] Min connections per instance: ${POOL_MIN}`);

const sequelize = new Sequelize(
  dbConfig.name,
  dbConfig.user,
  dbConfig.password,
  {
    host: dbConfig.host,
    port: dbConfig.port,
    dialect: 'postgres',
    logging: process.env.NODE_ENV === 'development' ? console.log : false,
    dialectOptions: {
      timezone: '+08:00',
    },
    timezone: '+08:00',
    pool: {
      max: POOL_MAX,
      min: POOL_MIN,
      acquire: 30000,
      idle: 10000,
      evict: 10000
    },
    retry: {
      max: 3,
      match: [
        /SequelizeConnectionError/,
        /SequelizeConnectionRefusedError/,
        /SequelizeHostNotFoundError/,
        /SequelizeHostNotReachableError/,
        /SequelizeInvalidConnectionError/,
        /SequelizeConnectionTimedOutError/,
        /TimeoutError/,
        /ECONNRESET/,
        /ECONNREFUSED/,
        /ETIMEDOUT/,
        /EHOSTUNREACH/,
        /EPIPE/,
        /EAI_AGAIN/
      ]
    }
  }
);

const testConnection = async () => {
  try {
    const tempSequelize = new Sequelize({
      dialect: 'postgres',
      host: dbConfig.host,
      port: dbConfig.port,
      username: dbConfig.user,
      password: dbConfig.password,
      database: 'postgres',
      logging: false
    });
    
    await tempSequelize.authenticate();
    console.log('Connected to PostgreSQL server successfully.');
    
    const result = await tempSequelize.query(
      `SELECT 1 FROM pg_database WHERE datname = '${dbConfig.name}'`
    );
    
    const databaseExists = result[0].length > 0;
    
    if (!databaseExists) {
      await tempSequelize.query(`CREATE DATABASE "${dbConfig.name}";`);
      console.log(`Database '${dbConfig.name}' created successfully.`);
    } else {
      console.log(`Database '${dbConfig.name}' already exists.`);
    }
    
    await tempSequelize.close();
    
    await sequelize.authenticate();
    console.log('Database connection has been established successfully.');
    
    const { default: Task } = await import('./Task');
    const { default: CommunicationPost } = await import('./CommunicationPost');
    const { default: User } = await import('./User');
    const { default: Course } = await import('./Course');
    const { default: PointLog } = await import('./PointLog');
    const { default: PointGood } = await import('./PointGood');
    const { default: PointOrder } = await import('./PointOrder');
    const { default: DocumentTask } = await import('./DocumentTask');
    const { default: PostReaction } = await import('./PostReaction');
    const { default: PointConfig } = await import('./PointConfig');
    const { default: Tag } = await import('./Tag');
    const { default: CourseTag } = await import('./CourseTag');
    const { default: Exam } = await import('./Exam');
    const { default: ExamAnalysisReport } = await import('./ExamAnalysisReport');
    const { default: ExamAnalysisReportExam } = await import('./ExamAnalysisReportExam');
    const { default: Notification } = await import('./Notification');
    const { default: NotificationDedup } = await import('./NotificationDedup');
    const { default: Announcement } = await import('./Announcement');
    const { default: UserNotificationSettings } = await import('./UserNotificationSettings');
    const { default: PresenceCheckTask } = await import('./PresenceCheckTask');
    const { default: PresenceCheckStageResult } = await import('./PresenceCheckStageResult');
    const { default: PresenceEvidence } = await import('./PresenceEvidence');
    const { default: ConsentRecord } = await import('./ConsentRecord');
    const { default: StudyTimeSegment } = await import('./StudyTimeSegment');

    interface ModelWithAssociate {
      associate?: (models: Record<string, any>) => void;
    }

    const models = {
      Task,
      CommunicationPost,
      User,
      Course,
      PointLog,
      PointGood,
      PointOrder,
      DocumentTask,
      PostReaction,
      PointConfig,
      Tag,
      CourseTag,
      Exam,
      ExamAnalysisReport,
      ExamAnalysisReportExam,
      Notification,
      NotificationDedup,
      Announcement,
      UserNotificationSettings,
      PresenceCheckTask,
      PresenceCheckStageResult,
      PresenceEvidence,
      ConsentRecord,
      StudyTimeSegment
    };

    Object.values(models).forEach(model => {
      const modelWithAssociate = model as ModelWithAssociate;
      if (modelWithAssociate.associate) {
        modelWithAssociate.associate(models);
      }
    });

    Course.belongsToMany(Tag, {
      through: CourseTag,
      foreignKey: 'courseId',
      otherKey: 'tagId',
      as: 'tags'
    });

    Tag.belongsToMany(Course, {
      through: CourseTag,
      foreignKey: 'tagId',
      otherKey: 'courseId',
      as: 'courses'
    });

    CourseTag.belongsTo(Course, { foreignKey: 'courseId', as: 'course' });
    CourseTag.belongsTo(Tag, { foreignKey: 'tagId', as: 'tag' });

    console.log('Model sync operations temporarily disabled.');
    console.log('Model associations initialized successfully.');
    
  } catch (error) {
    console.error('Unable to connect to the database:', error);
    process.exit(1);
  }
};

// testConnection() 已移至 app.ts，避免循环依赖
// 模型文件加载完毕后再执行数据库连接和 associate

export default sequelize;
export { testConnection };
export { sequelize, Op };

export { default as Task } from './Task';
export { default as CommunicationPost } from './CommunicationPost';
export { default as User } from './User';
export { default as Course } from './Course';
export { default as PointLog } from './PointLog';
export { default as PointGood } from './PointGood';
export { default as PointOrder } from './PointOrder';
export { default as DocumentTask } from './DocumentTask';
export { default as PostReaction } from './PostReaction';
export { default as PointConfig } from './PointConfig';
export { default as Tag } from './Tag';
export { default as CourseTag } from './CourseTag';
export { default as SystemLog } from './SystemLog';
export { default as ExamLearningReport } from './ExamLearningReport';
export { default as ExamAnalysisReport } from './ExamAnalysisReport';
export { default as ExamAnalysisReportExam } from './ExamAnalysisReportExam';
export { default as Notification } from './Notification';
export { default as NotificationDedup } from './NotificationDedup';
export { default as Announcement } from './Announcement';
export { default as UserNotificationSettings } from './UserNotificationSettings';
export { default as PresenceCheckTask } from './PresenceCheckTask';
export { default as PresenceCheckStageResult } from './PresenceCheckStageResult';
export { default as PresenceEvidence } from './PresenceEvidence';
export { default as ConsentRecord } from './ConsentRecord';
export { default as StudyTimeSegment } from './StudyTimeSegment';
