import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

// Ensure upload directory exists
import fs from 'fs';
// Use project root uploads directory for file storage
const uploadDir = path.resolve(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Configure storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // Get resourceType from request body
    const { resourceType } = req.body;
    
    // Determine destination directory based on resourceType
    let destDir = uploadDir;
    if (resourceType === 'thumbnail') {
      destDir = path.resolve(uploadDir, 'thumbnails');
    } else if (req.body.uploadType === 'avatar') {
      destDir = path.resolve(uploadDir, 'avatars');
    }
    
    // Ensure directory exists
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
  const allowedTypes = /jpeg|jpg|png|gif|pdf|doc|docx|mp4|avi|mov|wmv/;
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