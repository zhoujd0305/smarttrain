import express from 'express';
import { DepartmentController } from '../controllers/DepartmentController';
import { authenticateJWT, authorizeRole, checkUserFrozen } from '../middleware/auth';

const router = express.Router();
const departmentController = new DepartmentController();

// Public routes - accessible to all users
router.get('/', departmentController.getAllDepartments);
router.get('/:id', departmentController.getDepartmentById);

// Admin routes - only accessible to admins
router.post('/', authenticateJWT, checkUserFrozen, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), departmentController.createDepartment);
router.put('/:id', authenticateJWT, checkUserFrozen, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), departmentController.updateDepartment);
router.delete('/:id', authenticateJWT, checkUserFrozen, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']), departmentController.deleteDepartment);

export default router;
