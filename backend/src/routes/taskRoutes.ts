import { Router } from 'express';
import {
  getAllTasks,
  createTask,
  getTaskById,
  updateTask,
  deleteTask
} from '../controllers/TaskController';
import { authenticateJWT, authorizeRole, checkUserFrozen } from '../middleware/auth';

const router = Router();

// Protected routes

// Get all tasks - all authenticated users can access
router.get('/tasks', authenticateJWT, checkUserFrozen, getAllTasks);

// Create a new task - only admins can create tasks
router.post('/tasks', authenticateJWT, checkUserFrozen, authorizeRole(['ENTERPRISE_ADMIN', 'ADMIN']), createTask);

// Get a task by ID - all authenticated users can access
router.get('/tasks/:id', authenticateJWT, checkUserFrozen, getTaskById);

// Update a task - authenticated users can update tasks, controller will handle permission checks
router.put('/tasks/:id', authenticateJWT, checkUserFrozen, updateTask);

// Delete a task - only admins can delete tasks
router.delete('/tasks/:id', authenticateJWT, checkUserFrozen, authorizeRole(['ENTERPRISE_ADMIN', 'ADMIN']), deleteTask);

export default router;
