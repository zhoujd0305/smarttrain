import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';

// Use project root uploads directory for file storage
// 确保这个路径是你项目根目录下的 uploads 文件夹
const uploadDir = path.resolve(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Configure storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // Get request parameters
    // ✅ 修改1：添加 courseId 到解构赋值中
    const { resourceType, uploadType, taskId, courseId, goodsUpload } = req.body;
    
    // Determine destination directory based on upload context
    let destDir = uploadDir;
    
    if (uploadType === 'avatar') {
      // Avatar uploads go to avatars folder
      destDir = path.resolve(uploadDir, 'avatars');
    } else if (resourceType === 'thumbnail') {
      // Thumbnails go to thumbnails folder
      destDir = path.resolve(uploadDir, 'thumbnails');
    } else if (goodsUpload) {
      // Goods images go to goods folder
      destDir = path.resolve(uploadDir, 'goods');
    } else if (courseId) {
      // ✅ 修改2：新增课程文件处理逻辑
      // 将文件存入 uploads/courses/{courseId} 目录
      // 这与前端请求的 URL 结构 /uploads/courses/{courseId}/filename 保持一致
      destDir = path.resolve(uploadDir, 'courses', courseId);
    } else if (resourceType === 'exam_paper') {
      // Exam paper PDF uploads go to exam-papers folder
      destDir = path.resolve(uploadDir, 'exam-papers');
    } else if (taskId) {
      // Course task files go to dedicated task folders
      // This is for course files uploaded through task cards
      destDir = path.resolve(uploadDir, 'task_resources', taskId);
    }
    
    // Ensure directory exists
    // 如果目录不存在，这里会自动创建 (recursive: true)
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }
    
    cb(null, destDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = uuidv4();
    const fileExtension = path.extname(file.originalname);
    // Use only UUID as filename to avoid encoding issues with Chinese characters
    const fileName = `${uniqueSuffix}${fileExtension}`;
    cb(null, fileName);
  },
});

// File filter for allowed types
const fileFilter = (req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  // Allowed file types
  const allowedTypes = /jpeg|jpg|png|gif|webp|pdf|doc|docx|mp4|avi|mov|wmv/;
  const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
  const mimetype = allowedTypes.test(file.mimetype);

  if (mimetype && extname) {
    return cb(null, true);
  } else {
    cb(new Error('Error: Only images, documents, and videos are allowed!'));
  }
};

// Initialize upload middleware
const upload = multer({
  storage,
  limits: {
    fileSize: 500 * 1024 * 1024, // 500MB limit
  },
  fileFilter,
});

export default upload;