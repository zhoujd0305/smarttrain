import multer from 'multer';
import path from 'path';
import fs from 'fs';

// Ensure uploads directory exists
const uploadsDir = path.resolve(__dirname, '../../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure multer to use disk storage for better performance with large files
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    // Generate a unique filename using UUID to avoid encoding issues with Chinese characters
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const fileExtension = path.extname(file.originalname);
    cb(null, `${uniqueSuffix}${fileExtension}`);
  },
});

// File filter to accept only certain file types
const fileFilter = (req: any, file: any, cb: any) => {
  // Accept video, document, and image files
  if (
    file.mimetype.startsWith('video/') ||
    file.mimetype.startsWith('application/pdf') ||
    file.mimetype === 'application/msword' ||
    file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    file.mimetype === 'application/vnd.ms-powerpoint' ||
    file.mimetype === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' ||
    // Add image types support for thumbnails
    file.mimetype.startsWith('image/')
  ) {
    cb(null, true);
  } else {
    cb(new Error('Only video, document, and image files are allowed!'), false);
  }
};

// Configure multer for single file upload
const uploadSingle = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 500 * 1024 * 1024, // 500MB file size limit
  },
});

// Configure multer for multiple files upload (max 10 files)
const uploadMultiple = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 500 * 1024 * 1024, // 500MB file size limit per file
    files: 10, // Limit to 10 files per request
  },
});

export { uploadSingle, uploadMultiple };