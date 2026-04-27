import React from 'react';
import { useTask } from '../context/TaskContext';
import TaskMonitor from './TaskMonitor';

const GlobalTaskLayer: React.FC = () => {
  const { tasks } = useTask();

  if (!tasks || tasks.length === 0) {
    return null;
  }

  // 只显示处理中和已完成的任务
  const activeTasks = tasks.filter(task => 
    task.status === 'processing' || task.status === 'completed'
  );

  if (activeTasks.length === 0) {
    return null;
  }

  return (
    <>
      {activeTasks.map((task) => (
        <TaskMonitor
          key={task.id}
          taskId={String(task.id)}
          onTaskComplete={(questions) => {
            console.log('Task completed with questions:', questions);
          }}
          onClose={() => {
            console.log('Task monitor closed for task:', task.id);
          }}
        />
      ))}
    </>
  );
};

export default GlobalTaskLayer;