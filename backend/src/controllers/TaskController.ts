import { Request, Response } from 'express';
import Task from '../models/Task';

// Get all tasks
export const getAllTasks = async (req: Request, res: Response) => {
  try {
    const tasks = await Task.findAll();
    res.status(200).json(tasks);
  } catch (error) {
    console.error('Error fetching tasks:', error);
    res.status(500).json({ message: 'Error fetching tasks', error });
  }
};

// Create a new task
export const createTask = async (req: Request, res: Response) => {
  try {
    const {
      title,
      content,
      assigneeId,
      assigneeName,
      assigneeEmail,
      creatorId,
      creatorName,
      type
    } = req.body;

    // Validate required fields
    if (!title || !content || !assigneeId || !assigneeName) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    // Create new task
    const newTask = await Task.create({
      title,
      content,
      assigneeId,
      assigneeName,
      assigneeEmail,
      creatorId: creatorId || 'admin',
      creatorName: creatorName || '管理员',
      type: type || 'COURSE'
    });

    res.status(201).json(newTask);
  } catch (error) {
    console.error('Error creating task:', error);
    res.status(500).json({ message: 'Error creating task', error });
  }
};

// Get a task by ID
export const getTaskById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const task = await Task.findByPk(id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    res.status(200).json(task);
  } catch (error) {
    console.error('Error fetching task:', error);
    res.status(500).json({ message: 'Error fetching task', error });
  }
};

// Update a task
export const updateTask = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const updatedData = req.body;
    const currentUser = (req as any).user;

    // Get the task to check permissions
    const task = await Task.findByPk(id);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    // Check if user is the assignee or an admin
    // Allow assignee to update task details including course information
    // Allow admin to update any task
    if (currentUser.role === 'ADMIN' || currentUser.role === 'ENTERPRISE_ADMIN' || task.assigneeId === currentUser.id) {
      // Update the task
      const [updated] = await Task.update(updatedData, {
        where: { id }
      });

      if (updated === 0) {
        return res.status(404).json({ message: 'Task not found' });
      }

      const updatedTask = await Task.findByPk(id);
      res.status(200).json(updatedTask);
    } else {
      return res.status(403).json({ message: 'Insufficient permissions' });
    }
  } catch (error) {
    console.error('Error updating task:', error);
    res.status(500).json({ message: 'Error updating task', error });
  }
};

// Delete a task
export const deleteTask = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const deleted = await Task.destroy({
      where: { id }
    });

    if (deleted === 0) {
      return res.status(404).json({ message: 'Task not found' });
    }

    res.status(204).send();
  } catch (error) {
    console.error('Error deleting task:', error);
    res.status(500).json({ message: 'Error deleting task', error });
  }
};
