import { Router } from 'express';
import FileController from '../controllers/file-controller';
import { uploadSingle, uploadMultiple } from '../middlewares/upload';
import { authenticateJWT, authorizeRole, checkUserFrozen } from '../middleware/auth';

const router = Router();

// Single file upload route - allow all authenticated users for avatar upload, admin only for other uploads
router.post('/upload', authenticateJWT, checkUserFrozen, uploadSingle.single('file'), FileController.uploadFile);

// Multiple files upload route - max 10 files per request
router.post('/upload-multiple', authenticateJWT, checkUserFrozen, uploadMultiple.array('files', 10), FileController.uploadMultipleFiles);

// 搜索KS文件夹（代理KS2 API，解决前端CORS问题）
// 注意：这些路由必须在 /:id 路由之前定义，否则会被当作文件ID处理
router.get('/ks/folders/search', authenticateJWT, checkUserFrozen, FileController.searchKSFolders);

// 获取KS文件夹内容（代理KS2 API，解决前端CORS问题）
router.get('/ks/folders/:folderId/contents', authenticateJWT, checkUserFrozen, FileController.getKSFolderContents);

// 获取KS文档详情（代理KS2 API，解决前端CORS问题）
router.get('/ks/documents/:documentId', authenticateJWT, checkUserFrozen, FileController.getKSDocumentDetails);

// 重新上传KS文档（上传新版本，代理KS2 API，解决前端CORS问题）
router.post('/ks/documents/:documentId/ingest', authenticateJWT, checkUserFrozen, uploadSingle.single('file'), FileController.reuploadKSDocument);

// 获取KS文档的所有chunks（代理KS2 API，解决前端CORS问题）
router.get('/ks/documents/:documentId/chunks', authenticateJWT, checkUserFrozen, FileController.getKSDocumentChunks);

// Get all files
router.get('/', authenticateJWT, checkUserFrozen, FileController.getAllFiles);

// Get file by ID
router.get('/:id', authenticateJWT, checkUserFrozen, FileController.getFileById);

// 获取文件预览信息（含短时效预览令牌），供前端 iframe 预览
router.get('/:id/preview-info', authenticateJWT, checkUserFrozen, FileController.getPreviewInfo);

// 内联预览文件，iframe 无法携带 Authorization 头，因此用 ?token= 鉴权
router.get('/:id/preview', FileController.previewFile);

// Download file with permission check
router.get('/:id/download', authenticateJWT, checkUserFrozen, FileController.downloadFile);

// Delete file
router.delete('/:id', authenticateJWT, checkUserFrozen, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), FileController.deleteFile);

export default router;
