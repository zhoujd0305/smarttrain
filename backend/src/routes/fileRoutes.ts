import { Router } from 'express';
import FileController from '../controllers/file-controller';
import upload from '../middleware/upload';
import { authenticateJWT, authorizeRole } from '../middleware/auth';

const router = Router();

// File upload route - allow all authenticated users for avatar upload, admin only for other uploads
router.post('/upload', authenticateJWT, upload.single('file'), FileController.uploadFile);

// Get all files
router.get('/', authenticateJWT, FileController.getAllFiles);

// Get file by ID
router.get('/:id', authenticateJWT, FileController.getFileById);



// Delete file
router.delete('/:id', authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), FileController.deleteFile);

export default router;