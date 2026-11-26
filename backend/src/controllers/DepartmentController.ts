import { Request, Response } from 'express';
import Department from '../models/Department';
import User from '../models/User';
import { Op } from 'sequelize';
import { logDataModification } from '../utils/systemLog';

export class DepartmentController {
  async getAllDepartments(req: Request, res: Response) {
    try {
      const departments = await Department.findAll({
        where: { isHidden: false },
        order: [['name', 'ASC']]
      });
      res.status(200).json(departments);
    } catch (error: any) {
      // If department table doesn't exist, return empty array instead of error
      if (error.name === 'SequelizeDatabaseError' && error.parent?.code === 'ER_NO_SUCH_TABLE') {
        res.status(200).json([]);
      } else {
        res.status(500).json({ message: 'Failed to get departments', error: error.message });
      }
    }
  }

  async getDepartmentById(req: Request, res: Response) {
    try {
      const department = await Department.findByPk(req.params.id);
      if (!department) {
        return res.status(404).json({ message: 'Department not found' });
      }
      res.status(200).json(department);
    } catch (error: any) {
      // If department table doesn't exist, return 404 instead of error
      if (error.name === 'SequelizeDatabaseError' && error.parent?.code === 'ER_NO_SUCH_TABLE') {
        return res.status(404).json({ message: 'Department not found' });
      } else {
        res.status(500).json({ message: 'Failed to get department', error: error.message });
      }
    }
  }

  async createDepartment(req: Request, res: Response) {
    try {
      const { name, parent_id, description } = req.body;
      const department = await Department.create({ name, parent_id, description });

      await logDataModification(
        req,
        'CREATE',
        'DEPARTMENT',
        department.id,
        department.name,
        {
          newValue: department.toJSON(),
        }
      );

      res.status(201).json({ message: 'Department created successfully', department });
    } catch (error: any) {
      res.status(400).json({ message: 'Failed to create department', error: error.message });
    }
  }

  async updateDepartment(req: Request, res: Response) {
    try {
      const { name, parent_id, description } = req.body;
      const department = await Department.findByPk(req.params.id);
      if (!department) {
        return res.status(404).json({ message: 'Department not found' });
      }
      await department.update({ name, parent_id, description });
      res.status(200).json({ message: 'Department updated successfully', department });
    } catch (error: any) {
      // If department table doesn't exist, return 404 instead of error
      if (error.name === 'SequelizeDatabaseError' && error.parent?.code === 'ER_NO_SUCH_TABLE') {
        return res.status(404).json({ message: 'Department not found' });
      } else {
        res.status(400).json({ message: 'Failed to update department', error: error.message });
      }
    }
  }

  async deleteDepartment(req: Request, res: Response) {
    try {
      const department = await Department.findByPk(req.params.id);
      if (!department) {
        return res.status(404).json({ message: 'Department not found' });
      }
      const oldValue = department.toJSON();

      await department.destroy();

      await logDataModification(
        req,
        'DELETE',
        'DEPARTMENT',
        req.params.id,
        oldValue.name,
        {
          oldValue,
        }
      );

      res.status(200).json({ message: 'Department deleted successfully' });
    } catch (error: any) {
      // If department table doesn't exist, return 404 instead of error
      if (error.name === 'SequelizeDatabaseError' && error.parent?.code === 'ER_NO_SUCH_TABLE') {
        return res.status(404).json({ message: 'Department not found' });
      } else {
        res.status(500).json({ message: 'Failed to delete department', error: error.message });
      }
    }
  }
}
