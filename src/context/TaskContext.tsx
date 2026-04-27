import React, { createContext, useState, useContext, ReactNode, useCallback } from 'react';
import { taskApi } from '../../services/apiService';

interface Task {
  id: number;
  title: string;
  description?: string;
  content?: string;
  type: 'COURSE' | 'EXAM' | 'QUESTION_BANK';
  status: 'PENDING' | 'COMPLETED' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'processing' | 'completed' | 'failed';
  assigneeId: string;
  assigneeName: string;
  assigneeEmail?: string;
  creatorId: string;
  creatorName: string;
  createdAt: Date;
  updatedAt: Date;
  course?: any;
  exam?: any;
  // Task monitor specific fields
  progress?: number;
  result?: any;
  error?: string;
  isMinimized?: boolean;
}

interface TaskContextType {
  tasks: Task[];
  loading: boolean;
  error: string | null;
  fetchTasks: () => Promise<void>;
  createTask: (taskData: Partial<Task>) => Promise<void>;
  updateTask: (taskId: string, taskData: Partial<Task>) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;
  clearError: () => void;
  // Task monitor specific functions
  getTask: (taskId: string) => Task | undefined;
  removeTask: (taskId: string) => void;
  updateTaskMinimized: (taskId: string, isMinimized: boolean) => void;
}

const TaskContext = createContext<TaskContextType | undefined>(undefined);

interface TaskProviderProps {
  children: ReactNode;
}

export const TaskProvider: React.FC<TaskProviderProps> = ({ children }) => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const clearError = () => setError(null);

  const fetchTasks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await taskApi.getTasks();
      setTasks(data);
    } catch (err: any) {
      setError(err.message || '获取任务列表失败');
      console.error('Error fetching tasks:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const createTask = useCallback(async (taskData: Partial<Task>) => {
    setLoading(true);
    setError(null);
    try {
      await taskApi.createTask(taskData);
      await fetchTasks();
    } catch (err: any) {
      setError(err.message || '创建任务失败');
      console.error('Error creating task:', err);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [fetchTasks]);

  const updateTask = useCallback(async (taskId: string, taskData: Partial<Task>) => {
    // 检查是否是出题任务（字符串ID格式如 task-xxx）
    if (taskId.startsWith('task-')) {
      // 出题任务仅更新前端状态，不调用API
      setTasks(prevTasks => {
        return prevTasks.map(task => {
          if (String(task.id) === taskId) {
            return { ...task, ...taskData };
          }
          return task;
        });
      });
      return;
    }

    // 后台管理任务调用API更新
    setLoading(true);
    setError(null);
    try {
      await taskApi.updateTask(taskId, taskData);
      await fetchTasks();
    } catch (err: any) {
      setError(err.message || '更新任务失败');
      console.error('Error updating task:', err);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [fetchTasks]);

  const deleteTask = useCallback(async (taskId: string) => {
    setLoading(true);
    setError(null);
    try {
      await taskApi.deleteTask(taskId);
      await fetchTasks();
    } catch (err: any) {
      setError(err.message || '删除任务失败');
      console.error('Error deleting task:', err);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [fetchTasks]);

  // Task monitor specific functions
  const getTask = useCallback((taskId: string) => {
    return tasks.find(task => String(task.id) === taskId);
  }, [tasks]);

  const removeTask = useCallback((taskId: string) => {
    setTasks(prevTasks => prevTasks.filter(task => String(task.id) !== taskId));
  }, []);

  const updateTaskMinimized = useCallback((taskId: string, isMinimized: boolean) => {
    setTasks(prevTasks => {
      return prevTasks.map(task => {
        if (String(task.id) === taskId) {
          return { ...task, isMinimized };
        }
        return task;
      });
    });
  }, []);

  const contextValue: TaskContextType = {
    tasks,
    loading,
    error,
    fetchTasks,
    createTask,
    updateTask,
    deleteTask,
    clearError,
    getTask,
    removeTask,
    updateTaskMinimized
  };

  return (
    <TaskContext.Provider value={contextValue}>
      {children}
    </TaskContext.Provider>
  );
};

export const useTask = () => {
  const context = useContext(TaskContext);
  if (context === undefined) {
    throw new Error('useTask must be used within a TaskProvider');
  }
  return context;
};

export default TaskContext;
