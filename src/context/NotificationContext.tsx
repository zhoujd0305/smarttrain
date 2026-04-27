import React, { createContext, useState, useContext, ReactNode, useCallback, useEffect, useRef } from 'react';
import Notification from '../components/Notification';
import { notificationApi, clearRequestCache } from '../../services/apiService';

interface NotificationItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'warning' | 'info';
  duration: number;
}

interface NotificationContextType {
  showNotification: (message: string, type?: 'success' | 'error' | 'warning' | 'info', duration?: number) => void;
  hasUnread: boolean;
  unreadCount: number;
  fetchUnreadCount: () => Promise<void>;
  setHasUnreadImmediate: (value: boolean) => void;
  setUnreadCountImmediate: (count: number) => void;
  clearNotificationCache: () => void;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

interface NotificationProviderProps {
  children: ReactNode;
}

export const NotificationProvider: React.FC<NotificationProviderProps> = ({ children }) => {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [hasUnread, setHasUnread] = useState<boolean>(false);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const pollingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  
  // 使用 ref 来跟踪最新的未读数量，避免闭包问题
  const unreadCountRef = useRef<number>(0);
  const hasUnreadRef = useRef<boolean>(false);
  
  // 同步 ref 和 state
  useEffect(() => {
    unreadCountRef.current = unreadCount;
  }, [unreadCount]);
  
  useEffect(() => {
    hasUnreadRef.current = hasUnread;
  }, [hasUnread]);

  const showNotification = (message: string, type: 'success' | 'error' | 'warning' | 'info' = 'error', duration: number = 3000) => {
    const id = Math.random().toString(36).substr(2, 9);
    setNotifications(prev => [...prev, { id, message, type, duration }]);
  };

  const removeNotification = (id: string) => {
    setNotifications(prev => prev.filter(notification => notification.id !== id));
  };

  const fetchUnreadCount = useCallback(async () => {
    try {
      const data = await notificationApi.getUnreadCount();
      setHasUnread(data.hasUnread || false);
      setUnreadCount(data.count || 0);
    } catch (error) {
      console.error('Failed to fetch unread status:', error);
    }
  }, []);

  // 立即设置未读状态（用于乐观更新）
  const setHasUnreadImmediate = useCallback((value: boolean) => {
    setHasUnread(value);
    hasUnreadRef.current = value;
  }, []);

  // 立即设置未读数量（用于乐观更新）
  const setUnreadCountImmediate = useCallback((count: number) => {
    const validCount = Math.max(0, count);
    setUnreadCount(validCount);
    setHasUnread(validCount > 0);
    unreadCountRef.current = validCount;
    hasUnreadRef.current = validCount > 0;
  }, []);
  
  // 清除通知相关的缓存数据
  const clearNotificationCache = useCallback(() => {
    // 清除通知相关的 API 缓存
    clearRequestCache('/notifications');
    clearRequestCache('/notifications/unread-count');
  }, []);

  // 启动轮询获取未读消息数
  const startPolling = useCallback(() => {
    // 清除现有轮询
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
    }
    // 立即获取一次
    fetchUnreadCount();
    // 每30秒轮询一次
    pollingIntervalRef.current = setInterval(fetchUnreadCount, 30000);
  }, [fetchUnreadCount]);

  // 停止轮询
  const stopPolling = useCallback(() => {
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
    }
  }, []);

  // 监听页面可见性变化，页面重新可见时立即刷新
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchUnreadCount();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchUnreadCount]);

  // 组件挂载时启动轮询
  useEffect(() => {
    startPolling();
    return () => stopPolling();
  }, [startPolling, stopPolling]);

  return (
    <NotificationContext.Provider value={{ 
      showNotification, 
      hasUnread, 
      unreadCount,
      fetchUnreadCount,
      setHasUnreadImmediate,
      setUnreadCountImmediate,
      clearNotificationCache
    }}>
      {children}
      {notifications.map(notification => (
        <Notification
          key={notification.id}
          message={notification.message}
          type={notification.type}
          duration={notification.duration}
          onClose={() => removeNotification(notification.id)}
        />
      ))}
    </NotificationContext.Provider>
  );
};

export const useNotification = () => {
  const context = useContext(NotificationContext);
  if (context === undefined) {
    throw new Error('useNotification must be used within a NotificationProvider');
  }
  return context;
};

export default NotificationContext;