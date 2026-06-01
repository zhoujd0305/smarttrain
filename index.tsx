import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './src/index.css';
import { AuthProvider } from './src/context/AuthContext';
import { NotificationProvider } from './src/context/NotificationContext';
import { TaskProvider } from './src/context/TaskContext';
import { StudyGuardProvider } from './src/modules/study-guard/StudyGuardProvider';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { zhCN } from 'date-fns/locale';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={zhCN}>
      <NotificationProvider>
        <AuthProvider>
          <TaskProvider>
            <StudyGuardProvider>
              <App />
            </StudyGuardProvider>
          </TaskProvider>
        </AuthProvider>
      </NotificationProvider>
    </LocalizationProvider>
  </React.StrictMode>
);