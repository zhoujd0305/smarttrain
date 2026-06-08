import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import https from 'https';
import compression from 'compression';
import { Server } from 'socket.io';
import sequelize, { testConnection } from './models';
import userRoutes from './routes/userRoutes';
import courseRoutes from './routes/courseRoutes';
import examRoutes from './routes/examRoutes';
import notificationRoutes from './routes/notificationRoutes';
import announcementRoutes from './routes/announcementRoutes';
import userNotificationSettingsRoutes from './routes/userNotificationSettingsRoutes';
import fileRoutes from './routes/fileRoutes';
import departmentRoutes from './routes/departmentRoutes';
import dashboardRoutes from './routes/dashboardRoutes';
import questionBankRoutes from './routes/questionBankRoutes';
import taskRoutes from './routes/taskRoutes';
import communicationRoutes from './routes/communicationRoutes';
import pointRoutes from './routes/pointRoutes';
import reactionRoutes from './routes/reactionRoutes';
import tagRoutes from './routes/tagRoutes';
import systemLogRoutes from './routes/systemLogRoutes';
import examAnalysisReportRoutes from './routes/examAnalysisReportRoutes';
import siteAnalysisReportRoutes from './routes/siteAnalysisReportRoutes';
import siteDataDashboardRoutes from './routes/siteDataDashboardRoutes';
// import presenceRoutes from './routes/presenceRoutes';
import { initializeData } from './utils/initializeData';
import { setupCronJobs } from './utils/cronJobs';

// Create socket.io server instance
export let io: Server;

// Load environment variables
dotenv.config();

const app = express();
const PORT = parseInt(process.env.PORT || '3002', 10);

// Middleware
// Enable compression for better performance
app.use(compression());

// Configure helmet with custom CSP settings to allow production domain
const PRODUCTION_DOMAIN = 'https://learning.newbund31.com';
const isProduction = process.env.NODE_ENV === 'production';

app.use(helmet({
  hsts: {
    maxAge: 31536000, // 1 year
    includeSubDomains: true,
    preload: true
  },
  frameguard: false, // Disable frameguard as we're using CSP frame-ancestors instead
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'", 'http://localhost:3002', 'https://localhost:3002', 'http://localhost:3001', 'https://localhost:3001', PRODUCTION_DOMAIN],
      scriptSrc: ["'self'", "'unsafe-inline'", 'http://localhost:3002', 'https://localhost:3002', 'http://localhost:3001', 'https://localhost:3001', PRODUCTION_DOMAIN, 'https://ks2.newbund31.com:58443'],
      styleSrc: ["'self'", "'unsafe-inline'", 'http://localhost:3002', 'https://localhost:3002', 'http://localhost:3001', 'https://localhost:3001', 'https://cdnjs.cloudflare.com', PRODUCTION_DOMAIN],
      imgSrc: ["'self'", 'data:', 'https://picsum.photos', 'http://localhost:3002', 'https://localhost:3002', 'http://localhost:3001', 'https://localhost:3001', 'https://ui-avatars.com', 'http://localhost:8921', 'https://localhost:8921', PRODUCTION_DOMAIN, 'https://learning.newbund31.com'], // Add production domain to allow loading uploaded thumbnails
      mediaSrc: ["'self'", 'http://localhost:3002', 'https://localhost:3002', 'http://localhost:3001', 'https://localhost:3001', PRODUCTION_DOMAIN], // Allow media files from backend
      objectSrc: ["'self'", 'http://localhost:3002', 'https://localhost:3002', 'http://localhost:3001', 'https://localhost:3001', PRODUCTION_DOMAIN], // Allow objects from backend
      frameAncestors: ["'self'", 'http://localhost:8920', 'http://localhost:3000', 'http://localhost:8080', 'http://localhost:3001', 'https://localhost:3001', PRODUCTION_DOMAIN], // Allow iframes from production domain
      frameSrc: ["'self'", 'http://localhost:8920', 'http://localhost:3000', 'http://localhost:8080', 'https://docs.google.com', 'http://localhost:8921', 'https://localhost:8921', 'http://localhost:3002', 'https://localhost:3002', 'http://localhost:3001', 'https://localhost:3001', PRODUCTION_DOMAIN] // Allow iframes from production domain and Google Docs Viewer
    }
  }
}));
// CORS配置 - 支持开发环境和生产环境
const corsOrigins = process.env.CORS_ORIGIN 
  ? process.env.CORS_ORIGIN.split(',')
  : [
      'http://localhost:8920', 
      'https://localhost:8920', 
      'http://localhost:8921', 
      'https://localhost:8921', 
      'http://localhost:3443', 
      'https://localhost:3443',
      'https://learning.newbund31.com' // 生产域名
    ];

app.use(cors({
  origin: corsOrigins,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  maxAge: 86400, // 24 hours
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Rate limiting
import { globalRateLimit } from './middleware/rateLimiter';

// Apply global rate limit
app.use(globalRateLimit);

// Health check route
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Static file serving for uploads
// Use project root uploads directory
const uploadsPath = path.resolve(__dirname, '../uploads');
console.log(`Serving static files from: ${uploadsPath}`);
app.use('/uploads', express.static(uploadsPath));

// Routes
app.use('/api/users', userRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/exams', examRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/announcements', announcementRoutes);
app.use('/api/user-notification-settings', userNotificationSettingsRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api', questionBankRoutes);
app.use('/api', taskRoutes);
app.use('/api/communication', communicationRoutes);
app.use('/api/points', pointRoutes);
app.use('/api/reactions', reactionRoutes);
app.use('/api/tags', tagRoutes);
app.use('/api/system-logs', systemLogRoutes);
app.use('/api/exam-analysis-reports', examAnalysisReportRoutes);
app.use('/api/site-analysis-reports', siteAnalysisReportRoutes);
app.use('/api/site-data-dashboard', siteDataDashboardRoutes);
// app.use('/api/presence', presenceRoutes); // 在席检测已注释掉

// Error handling middleware
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error(err.stack);
  
  // Check if it's a multer file filter error
  if (err.message && err.message.includes('Only images, documents, and videos are allowed')) {
    return res.status(400).json({ message: err.message });
  }
  
  res.status(500).json({ message: 'Something went wrong!', error: process.env.NODE_ENV === 'development' ? err.message : undefined });
});

// Sync database and start server
const startServer = async () => {
  try {
    // Initialize database connection and model associations
    await testConnection();

    // Initialize default data (admin user and departments)
    await initializeData();
    
    // Table sync is disabled to avoid foreign key compatibility issues
    // All tables have been created using the init.sql script
    
    // Setup cron jobs for automated tasks
    setupCronJobs();

    // 在席检测已注释掉
    // const { startPresenceScheduler } = await import('./utils/presenceScheduler');
    // startPresenceScheduler();

    // Start HTTPS server only
    const HTTPS_PORT = parseInt(process.env.HTTPS_PORT || '8921', 10);
    const httpsOptions = {
      key: fs.readFileSync(path.resolve(__dirname, '../certs/newbund31.com.key')),
      cert: fs.readFileSync(path.resolve(__dirname, '../certs/newbund31.com.pem'))
    };
    
    const httpsServer = https.createServer(httpsOptions, app);
    
    // Initialize socket.io server
    io = new Server(httpsServer, {
      cors: {
        origin: corsOrigins,
        methods: ['GET', 'POST'],
        credentials: true
      }
    });
    
    // Socket.io event handling
    io.on('connection', (socket) => {
      console.log(`New socket connection: ${socket.id}`);
      
      // Join user-specific room
      socket.on('joinUserRoom', (userId) => {
        socket.join(`user_${userId}`);
        console.log(`Socket ${socket.id} joined user room: user_${userId}`);
      });
      
      socket.on('disconnect', () => {
        console.log(`Socket disconnected: ${socket.id}`);
      });
    });
    
    httpsServer.listen(HTTPS_PORT, '0.0.0.0', () => {
      console.log(`HTTPS Server is running on https://0.0.0.0:${HTTPS_PORT}`);
      console.log(`HTTPS Server is running on https://localhost:${HTTPS_PORT}`);
      console.log(`Socket.io server is running on the same port`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();

export default app;