
import React, { useState, useEffect, useRef } from 'react';
import { NotificationMsg, UserStats, Exam, UserProfile, UserRole } from '../types';
import { userApi, notificationApi, announcementApi, request } from '../services/apiService';
import { useAuth } from '../src/context/AuthContext';
import { useNotification } from '../src/context/NotificationContext';
import { generateAvatarUrl } from '../src/utils/nameProcessor';
import AvatarSelector from '../src/components/AvatarSelector';
import NotificationManage from './NotificationManage';

// 消息类型定义 - 合并新课程/考试通知，隐藏私信
 type NotificationType = 'all' | 'course' | 'announcement' | 'reminder';

 // 消息类型配置 - 融入品牌主题色
 const NOTIFICATION_TYPE_CONFIG: Record<NotificationType, { label: string; color: string; bgColor: string; activeBg: string; activeColor: string; icon: string }> = {
   all: {
     label: '全部',
     color: '#8b6b6b',
     bgColor: '#f5eded',
     activeBg: '#c41e3a',
     activeColor: '#ffffff',
     icon: 'fa-bell'
   },
   course: {
     label: '新课程/考试',
     color: '#c41e3a',
     bgColor: '#fdf2f2',
     activeBg: '#c41e3a',
     activeColor: '#ffffff',
     icon: 'fa-graduation-cap'
   },
   announcement: {
     label: '公告',
     color: '#d97706',
     bgColor: '#fffbeb',
     activeBg: '#c41e3a',
     activeColor: '#ffffff',
     icon: 'fa-bullhorn'
   },
   reminder: {
     label: '提醒',
     color: '#16a34a',
     bgColor: '#f0fdf4',
     activeBg: '#c41e3a',
     activeColor: '#ffffff',
     icon: 'fa-clock'
   }
 };

const MOCK_EXAM_HISTORY: Exam[] = [
  { 
    id: '101', 
    title: 'Information Security Basics', 
    courseId: '2', 
    score: 92, 
    totalQuestions: 20, 
    status: 'completed', 
    dateCompleted: '2023-10-15',
    durationMinutes: 45,
    allowedAttempts: 3,
    deadline: '2023-12-31',
    passingScore: 80
  },
  { 
    id: '102', 
    title: 'Workplace Ethics', 
    courseId: '4', 
    score: 100, 
    totalQuestions: 10, 
    status: 'completed', 
    dateCompleted: '2023-09-20',
    durationMinutes: 30,
    allowedAttempts: 1,
    deadline: '2023-10-01',
    passingScore: 60
  },
  { 
    id: '103', 
    title: 'Product Knowledge Q3', 
    courseId: '5', 
    score: 78, 
    totalQuestions: 15, 
    status: 'completed', 
    dateCompleted: '2023-08-05',
    durationMinutes: 60,
    allowedAttempts: 2,
    deadline: '2023-08-31',
    passingScore: 70
  },
];

const PersonalCenter: React.FC<{ initialTab?: 'overview' | 'messages' | 'settings'; onUnreadCountChange?: () => Promise<void> }> = ({ initialTab = 'overview', onUnreadCountChange }) => {
  // 角色中文映射
  const roleMap: Record<UserRole, string> = {
    [UserRole.ENTERPRISE_ADMIN]: '企业管理员',
    [UserRole.ADMIN]: '培训管理员',
    [UserRole.EMPLOYEE]: '普通学员'
  };

  const [activeTab, setActiveTab] = useState<'overview' | 'messages' | 'settings'>(initialTab);
  const [notifications, setNotifications] = useState<NotificationMsg[]>([]);

  
  // 使用AuthContext获取当前登录用户信息
  const { user, isAuthenticated, token, updateUserAvatar } = useAuth();
  const { fetchUnreadCount, setHasUnreadImmediate, setUnreadCountImmediate, clearNotificationCache } = useNotification();
  
  // 消息加载状态
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const [notificationError, setNotificationError] = useState<string | null>(null);
  // 单个通知操作加载状态
  const [togglingNotificationId, setTogglingNotificationId] = useState<string | null>(null);
  
  // 分页状态
  const [currentPage, setCurrentPage] = useState(1);
  const [totalNotifications, setTotalNotifications] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const NOTIFICATIONS_PER_PAGE = 5;
  
  // 消息筛选状态
  const [selectedType, setSelectedType] = useState<NotificationType>('all');
  const [notificationStats, setNotificationStats] = useState({
    course: { total: 0, unread: 0 },
    announcement: { total: 0, unread: 0 },
    reminder: { total: 0, unread: 0 },
    total: 0,
    unread: 0
  });
  
  // 消息设置弹窗状态
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [settingsData, setSettingsData] = useState({
    retentionDays: 30,
    notifyNewCourse: true,
    notifyNewExam: true,
    notifyReminder: true,
    notifySystemAnnouncement: true
  });
  
  // 用户学习数据状态管理
  const [userStats, setUserStats] = useState<UserStats | null>(null);
  const [learningTrend, setLearningTrend] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // 请求状态跟踪，避免重复请求
  const isFetching = useRef(false);
  
  // 个人设置表单状态
  const [profileForm, setProfileForm] = useState({
    name: '',
    department: '',
    email: ''
  });
  
  // 新增：密码修改弹窗状态
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  // 新增：密码修改表单状态
  const [passwordForm, setPasswordForm] = useState({
    oldPassword: '',
    newPassword: '',
    confirmPassword: ''
  });

  // 新增：密码修改错误信息
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // 新增：密保问题弹窗状态
  const [showSecurityModal, setShowSecurityModal] = useState(false);

  // 新增：密保问题表单状态
  const [securityForm, setSecurityForm] = useState({
    securityQuestion: '',
    securityAnswer: '',
    password: ''
  });

  // 新增：密保问题错误信息
  const [securityError, setSecurityError] = useState<string | null>(null);

  // 新增：密保问题状态
  const [hasSecurityQuestion, setHasSecurityQuestion] = useState(false);

  // 新增：通知管理弹窗状态
  const [showNotificationManage, setShowNotificationManage] = useState(false);

  // 新增：消息详情弹窗状态
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedNotification, setSelectedNotification] = useState<NotificationMsg | null>(null);

  // 预定义的密保问题选项
  const securityQuestionOptions = [
    '您母亲的姓名是什么？',
    '您父亲的姓名是什么？',
    '您的出生地是哪里？',
    '您第一所学校的名称是什么？',
    '您最喜欢的宠物名字是什么？',
    '您的第一个手机号码是多少？',
    '您最喜欢的电影是什么？',
    '您最喜欢的书籍是什么？'
  ];
  
  // 新增：当前头像状态
  const [currentAvatar, setCurrentAvatar] = useState<string>('');
  const [isUpdatingAvatar, setIsUpdatingAvatar] = useState(false);
  
  // 获取用户学习数据
  useEffect(() => {
    if (!user) return;

    const fetchUserData = async () => {
      // 如果已经在请求中，直接返回，避免重复请求
      if (isFetching.current) return;

      try {
        isFetching.current = true;
        setLoading(true);
        setError(null);

        // 获取学习数据
        const [stats, trend] = await Promise.all([
          userApi.getUserStats(),
          userApi.getLearningTrend(7) // 获取最近7天的学习趋势
        ]);

        setUserStats(stats);
        setLearningTrend(trend.trendData || []);

        // 初始化个人设置表单数据
        setProfileForm({
          name: user.name || '',
          department: user.department || '',
          email: user.email || ''
        });

        // 初始化当前头像
        setCurrentAvatar(user.avatar || '');
      } catch (err: any) {
        console.error('Failed to fetch user data:', err);
        setError(err.message || '获取用户数据失败，请稍后重试');
      } finally {
        setLoading(false);
        isFetching.current = false;
      }
    };

    // 初始加载数据
    fetchUserData();

    // 添加定时器，每30秒自动刷新一次学习数据
    const refreshInterval = setInterval(() => {
      fetchUserData();
    }, 30000);

    // 清理定时器
    return () => {
      clearInterval(refreshInterval);
    };
  }, [user]);

  // 获取密保问题状态
  useEffect(() => {
    if (!user || activeTab !== 'settings') return;

    const fetchSecurityStatus = async () => {
      try {
        const status = await userApi.getSecurityQuestionStatus();
        setHasSecurityQuestion(status.hasSecurityQuestion);
      } catch (err) {
        console.error('Failed to fetch security question status:', err);
      }
    };

    fetchSecurityStatus();
  }, [user, activeTab]);
  
  // 获取通知数据 - 当切换到消息中心标签页时强制刷新
  useEffect(() => {
    if (activeTab === 'messages' && isAuthenticated) {
      // 强制刷新获取最新数据，避免使用缓存
      fetchNotifications(1, true);
      // 获取消息统计
      fetchNotificationStats();
      // 获取消息设置
      fetchSettings();
    }
  }, [activeTab, isAuthenticated]);

  // 监听页面可见性变化，当用户从其他标签页返回消息中心时刷新数据
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && activeTab === 'messages' && isAuthenticated) {
        // 页面重新可见时强制刷新获取最新数据
        fetchNotifications(currentPage, true);
        // 同时刷新未读计数
        fetchUnreadCount();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [activeTab, isAuthenticated, currentPage]);

  // 监听路由变化，当用户从其他页面返回个人中心消息中心时刷新数据
  useEffect(() => {
    const handleFocus = () => {
      if (activeTab === 'messages' && isAuthenticated) {
        fetchNotifications(currentPage, true);
        fetchUnreadCount();
      }
    };

    window.addEventListener('focus', handleFocus);
    
    return () => {
      window.removeEventListener('focus', handleFocus);
    };
  }, [activeTab, isAuthenticated, currentPage]);
  
  // 手动刷新数据
  const handleRefreshData = () => {
    if (!user) return;
    
    const fetchUserData = async () => {
      if (isFetching.current) return;
      
      try {
        isFetching.current = true;
        setLoading(true);
        setError(null);
        
        // 获取学习数据
        const [stats, trend] = await Promise.all([
          userApi.getUserStats(),
          userApi.getLearningTrend(7)
        ]);
        
        setUserStats(stats);
        setLearningTrend(trend.trendData || []);
      } catch (err: any) {
        console.error('Failed to refresh user data:', err);
        setError(err.message || '刷新数据失败，请稍后重试');
      } finally {
        setLoading(false);
        isFetching.current = false;
      }
    };
    
    fetchUserData();
  };

  // 获取通知函数
  const fetchNotifications = async (page: number = 1, forceRefresh: boolean = false, type: NotificationType = selectedType) => {
    if (!token) return;
    
    try {
      setLoadingNotifications(true);
      setNotificationError(null);
      
      // 根据选中的类型获取通知
      const data = await notificationApi.getNotifications(
        page, 
        NOTIFICATIONS_PER_PAGE, 
        type === 'all' ? undefined : type,
        false,
        forceRefresh
      );
      // 确保通知数据符合NotificationMsg类型
      setNotifications(data.notifications || []);
      setTotalNotifications(data.pagination?.total || 0);
      setTotalPages(data.pagination?.totalPages || 1);
      setCurrentPage(page);
    } catch (err: any) {
      console.error('Failed to fetch notifications:', err);
      setNotificationError(err.message || '获取通知失败，请稍后重试');
    } finally {
      setLoadingNotifications(false);
    }
  };
  
  // 获取消息统计
  const fetchNotificationStats = async () => {
    if (!token) return;

    try {
      const data = await notificationApi.getNotificationStats();
      if (data.stats) {
        // 新课程/考试包含新课程通知和新考试通知
        const courseTotal = (data.stats.course?.count || 0);
        const courseUnread = (data.stats.course?.unread || 0);

        // 公告只显示管理员发布的公告
        const announcementTotal = (data.stats.announcement?.count || 0);
        const announcementUnread = (data.stats.announcement?.unread || 0);

        // 提醒包含考试和课程到期提醒
        const reminderTotal = (data.stats.reminder?.count || 0);
        const reminderUnread = (data.stats.reminder?.unread || 0);

        setNotificationStats({
          course: {
            total: courseTotal,
            unread: courseUnread
          },
          announcement: {
            total: announcementTotal,
            unread: announcementUnread
          },
          reminder: {
            total: reminderTotal,
            unread: reminderUnread
          },
          total: data.stats.total || 0,
          unread: data.stats.unread || 0
        });
      }
    } catch (err) {
      console.error('Failed to fetch notification stats:', err);
    }
  };
  
  // 获取消息设置
  const fetchSettings = async () => {
    try {
      const data = await request('/user-notification-settings');
      if (data.settings) {
        setSettingsData({
          retentionDays: data.settings.retentionDays || 30,
          notifyNewCourse: data.settings.notifyNewCourse ?? true,
          notifyNewExam: data.settings.notifyNewExam ?? true,
          notifyReminder: data.settings.notifyReminder ?? true,
          notifySystemAnnouncement: data.settings.notifySystemAnnouncement ?? true
        });
      }
    } catch (err) {
      console.error('Failed to fetch settings:', err);
    }
  };
  
  // 保存消息设置
  const saveSettings = async () => {
    try {
      await request('/user-notification-settings', {
        method: 'PUT',
        body: JSON.stringify(settingsData)
      });
      setShowSettingsModal(false);
      // 显示成功提示
      const toast = document.createElement('div');
      toast.className = 'fixed top-4 right-4 z-50 bg-green-100 border-l-4 border-green-500 text-green-700 p-4 rounded-lg shadow-lg';
      toast.innerHTML = '<div class="flex items-center"><i class="fas fa-check-circle mr-2"></i><span>设置保存成功</span></div>';
      document.body.appendChild(toast);
      setTimeout(() => toast.remove(), 3000);
    } catch (err) {
      console.error('Failed to save settings:', err);
    }
  };
  
  // 处理类型切换
  const handleTypeChange = (type: NotificationType) => {
    setSelectedType(type);
    fetchNotifications(1, true, type);
  };
  
  // 切换通知已读/未读状态（调用后端API）
  const toggleReadStatus = async (id: string) => {
    const currentNotification = notifications.find(n => n.id === id);
    const wasRead = currentNotification?.read;
    
    try {
      // 设置当前操作的通知ID，用于显示加载状态
      setTogglingNotificationId(id);
      
      // 1. 立即更新本地状态，提供即时反馈
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: !n.read } : n));
      
      // 2. 立即更新铃铛状态（乐观更新）
      const newUnreadCount = unreadCount + (wasRead ? 1 : -1);
      const validCount = Math.max(0, newUnreadCount);
      setUnreadCountImmediate(validCount);
      setHasUnreadImmediate(validCount > 0);
      
      // 3. 清除缓存数据
      clearNotificationCache();
      
      // 4. 调用API切换消息状态
      await notificationApi.markAsRead(id);
      
      // 5. 强制刷新未读消息数，确保铃铛状态正确
      await fetchUnreadCount();
    } catch (err) {
      console.error('Failed to toggle notification read status:', err);
      // 失败时回滚本地状态
      if (wasRead !== undefined) {
        setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: wasRead } : n));
        // 回滚铃铛状态
        setUnreadCountImmediate(unreadCount);
        setHasUnreadImmediate(unreadCount > 0);
      }
    } finally {
      // 清除加载状态
      setTogglingNotificationId(null);
    }
  };

  // 保存个人信息
  const handleSaveProfile = async () => {
    try {
      if (window.confirm('确定要保存个人信息吗？')) {
        await userApi.updateProfile(profileForm);
        alert('个人信息保存成功！');
        // 不再刷新页面，避免重复请求
      }
    } catch (err) {
      console.error('Failed to update profile:', err);
      alert('保存失败，请稍后重试');
    }
  };

  // 验证密码强度
  const validatePasswordStrength = (password: string): { valid: boolean; message: string } => {
    if (password.length < 8) {
      return { valid: false, message: '密码长度不能少于8个字符' };
    }
    if (!/[a-z]/.test(password)) {
      return { valid: false, message: '密码必须包含小写字母' };
    }
    if (!/[A-Z]/.test(password)) {
      return { valid: false, message: '密码必须包含大写字母' };
    }
    if (!/[0-9]/.test(password)) {
      return { valid: false, message: '密码必须包含数字' };
    }
    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      return { valid: false, message: '密码必须包含特殊符号' };
    }
    return { valid: true, message: '' };
  };

  // 新增：修改密码
  const handleChangePassword = async () => {
    try {
      // 验证密码
      if (passwordForm.newPassword !== passwordForm.confirmPassword) {
        setPasswordError('两次输入的新密码不一致');
        return;
      }

      const strengthCheck = validatePasswordStrength(passwordForm.newPassword);
      if (!strengthCheck.valid) {
        setPasswordError(strengthCheck.message);
        return;
      }

      // 调用API修改密码
      await userApi.changePassword(passwordForm);

      // 关闭弹窗并重置表单
      setShowPasswordModal(false);
      setPasswordForm({
        oldPassword: '',
        newPassword: '',
        confirmPassword: ''
      });
      setPasswordError(null);

      alert('密码修改成功！');
    } catch (err: any) {
      console.error('Failed to change password:', err);
      setPasswordError(err.response?.data?.message || '密码修改失败，请稍后重试');
    }
  };

  // 新增：设置密保问题
  const handleSetSecurityQuestion = async () => {
    try {
      // 验证表单
      if (!securityForm.securityQuestion) {
        setSecurityError('请选择密保问题');
        return;
      }

      if (!securityForm.securityAnswer.trim()) {
        setSecurityError('请输入密保答案');
        return;
      }

      if (!securityForm.password) {
        setSecurityError('请输入当前密码进行验证');
        return;
      }

      // 调用API设置密保问题
      await userApi.setSecurityQuestion(securityForm);

      // 关闭弹窗并重置表单
      setShowSecurityModal(false);
      setSecurityForm({
        securityQuestion: '',
        securityAnswer: '',
        password: ''
      });
      setSecurityError(null);
      setHasSecurityQuestion(true);

      alert('密保问题设置成功！');
    } catch (err: any) {
      console.error('Failed to set security question:', err);
      setSecurityError(err.response?.data?.message || '密保问题设置失败，请稍后重试');
    }
  };

  // 新增：处理头像更换
  const handleAvatarChange = async (avatarUrl: string) => {
    try {
      // 1. 立即更新本地状态，提供即时反馈
      setCurrentAvatar(avatarUrl);

      // 2. 同步更新全局AuthContext中的用户头像状态，确保顶部导航栏立即更新
      updateUserAvatar(avatarUrl);

      // 3. 调用API更新用户头像
      await userApi.updateProfile({
        ...profileForm,
        avatar: avatarUrl
      });

      // 4. 清除可能存在的头像缓存，确保最新头像被加载
      // 通过添加时间戳参数强制浏览器重新加载图片
      const avatarWithTimestamp = avatarUrl.includes('?')
        ? `${avatarUrl}&_t=${Date.now()}`
        : `${avatarUrl}?_t=${Date.now()}`;

      // 更新本地状态为带时间戳的URL，确保图片重新加载
      setCurrentAvatar(avatarWithTimestamp);
      updateUserAvatar(avatarWithTimestamp);

      alert('头像更换成功！');
    } catch (err) {
      console.error('Failed to update avatar:', err);
      alert('头像更换失败，请稍后重试');
      // 恢复原头像
      setCurrentAvatar(user?.avatar || '');
      updateUserAvatar(user?.avatar || '');
    }
  };

  // 新增：处理头像重置
  const handleResetAvatar = async () => {
    try {
      // 1. 调用API重置头像
      // apiService 会提取 response.data，所以返回的是 { avatar: "..." }
      const response = await userApi.resetAvatar();

      // apiService 已经提取了 data.data，所以直接检查 response.avatar
      if (response && response.avatar) {
        const newAvatar = response.avatar;

        // 2. 立即更新本地状态，提供即时反馈
        setCurrentAvatar(newAvatar);

        // 3. 同步更新全局AuthContext中的用户头像状态，确保顶部导航栏立即更新
        updateUserAvatar(newAvatar);

        // 4. 添加时间戳防止缓存
        const avatarWithTimestamp = `${newAvatar}?_t=${Date.now()}`;
        setCurrentAvatar(avatarWithTimestamp);
        updateUserAvatar(avatarWithTimestamp);

        alert('头像重置成功！');
      } else {
        throw new Error('重置头像失败');
      }
    } catch (err) {
      console.error('Failed to reset avatar:', err);
      alert('头像重置失败，请稍后重试');
      // 恢复原头像
      setCurrentAvatar(user?.avatar || '');
      updateUserAvatar(user?.avatar || '');
      throw err;
    }
  };

  // 标记所有通知为已读（调用后端API）
  const markAllRead = async () => {
    const previousNotifications = [...notifications];
    const previousUnreadCount = unreadCount;
    
    try {
      // 1. 立即更新本地状态，提供即时反馈
      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
      
      // 2. 立即更新铃铛状态（乐观更新）- 全部已读，未读数为0
      setUnreadCountImmediate(0);
      setHasUnreadImmediate(false);
      
      // 3. 清除缓存数据，确保下次获取最新状态
      clearNotificationCache();
      
      // 4. 调用API标记所有为已读
      await notificationApi.markAllAsRead();
      
      // 5. 强制刷新未读消息数，确保铃铛状态正确
      await fetchUnreadCount();
    } catch (err) {
      console.error('Failed to mark all notifications as read:', err);
      // 失败时回滚本地状态
      setNotifications(previousNotifications);
      // 回滚铃铛状态
      setUnreadCountImmediate(previousUnreadCount);
      setHasUnreadImmediate(previousUnreadCount > 0);
      alert('标记全部已读失败，请稍后重试');
    }
  };
  
  // 删除通知（调用后端API）
  const deleteNotification = async (id: string) => {
    const notificationToDelete = notifications.find(n => n.id === id);
    const previousNotifications = [...notifications];
    const previousUnreadCount = unreadCount;
    const previousTotal = totalNotifications;
    
    try {
      // 1. 立即更新本地状态，提供即时反馈
      setNotifications(prev => prev.filter(n => n.id !== id));
      setTotalNotifications(prev => Math.max(0, prev - 1));
      
      // 2. 立即更新铃铛状态（乐观更新）- 如果被删除的是未读消息，未读数减1
      if (notificationToDelete && !notificationToDelete.read) {
        const newCount = Math.max(0, unreadCount - 1);
        setUnreadCountImmediate(newCount);
        setHasUnreadImmediate(newCount > 0);
      }
      
      // 3. 清除缓存数据
      clearNotificationCache();
      
      // 4. 调用API删除通知
      await notificationApi.deleteNotification(id);
      
      // 5. 强制刷新未读消息数，确保铃铛状态正确
      await fetchUnreadCount();
      
      // 如果删除后当前页为空且不是第一页，延迟跳转到上一页（使用setTimeout避免立即刷新）
      const remainingCount = notifications.length - 1;
      if (remainingCount === 0 && currentPage > 1) {
        setTimeout(() => {
          fetchNotifications(currentPage - 1, true);
        }, 300);
      }
    } catch (err) {
      console.error('Failed to delete notification:', err);
      // 失败时回滚本地状态
      setNotifications(previousNotifications);
      setTotalNotifications(previousTotal);
      // 回滚铃铛状态
      setUnreadCountImmediate(previousUnreadCount);
      setHasUnreadImmediate(previousUnreadCount > 0);
      alert('删除失败，请稍后重试');
    }
  };

  // 通知数量统计
  const unreadCount = notifications.filter(n => !n.read).length;
  
  // 删除确认弹窗状态
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [notificationToDelete, setNotificationToDelete] = useState<string | null>(null);
  
  // 清空所有通知确认弹窗状态
  const [showClearAllConfirm, setShowClearAllConfirm] = useState(false);
  const [clearingNotifications, setClearingNotifications] = useState(false);
  
  // 打开删除确认弹窗
  const openDeleteConfirm = (id: string) => {
    setNotificationToDelete(id);
    setShowDeleteConfirm(true);
  };
  
  // 确认删除通知
  const confirmDeleteNotification = async () => {
    if (notificationToDelete) {
      await deleteNotification(notificationToDelete);
      setShowDeleteConfirm(false);
      setNotificationToDelete(null);
    }
  };
  
  // 取消删除通知
  const cancelDeleteNotification = () => {
    setShowDeleteConfirm(false);
    setNotificationToDelete(null);
  };
  
  // 打开清空所有通知确认弹窗
  const handleClearAll = () => {
    setShowClearAllConfirm(true);
  };
  
  // 确认清空所有通知
  const confirmClearAllNotifications = async () => {
    const previousNotifications = [...notifications];
    const previousTotal = totalNotifications;
    const previousUnreadCount = unreadCount;
    
    setClearingNotifications(true);
    try {
      // 1. 立即更新本地状态，提供即时反馈
      setNotifications([]);
      setTotalNotifications(0);
      setTotalPages(1);
      
      // 2. 立即更新铃铛状态（乐观更新）- 清空所有消息，未读数为0
      setUnreadCountImmediate(0);
      setHasUnreadImmediate(false);
      
      // 3. 清除缓存数据
      clearNotificationCache();
      
      // 4. 调用API清空所有通知
      await notificationApi.clearAllNotifications();
      
      // 5. 强制刷新未读消息数，确保铃铛状态正确
      await fetchUnreadCount();
      
      // 延迟后重新获取第一页（使用setTimeout避免立即刷新覆盖本地状态）
      setTimeout(() => {
        fetchNotifications(1, true);
      }, 300);
      
      // 显示成功通知
      alert('消息列表已清空');
    } catch (err) {
      console.error('Failed to clear all notifications:', err);
      // 失败时回滚本地状态
      setNotifications(previousNotifications);
      setTotalNotifications(previousTotal);
      // 回滚铃铛状态
      setUnreadCountImmediate(previousUnreadCount);
      setHasUnreadImmediate(previousUnreadCount > 0);
      alert('清空消息列表失败，请稍后重试');
    } finally {
      setClearingNotifications(false);
      setShowClearAllConfirm(false);
    }
  };
  
  // 取消清空所有通知
  const cancelClearAllNotifications = () => {
    setShowClearAllConfirm(false);
  };

  // 关闭消息详情弹窗
  const closeDetailModal = () => {
    setDetailModalOpen(false);
    setSelectedNotification(null);
  };

  // 在详情弹窗内标记已读/未读
  const handleToggleReadInModal = async () => {
    if (!selectedNotification) return;
    await toggleReadStatus(selectedNotification.id);
    setSelectedNotification(prev => prev ? { ...prev, read: !prev.read } : null);
  };

  // 在详情弹窗内删除消息
  const handleDeleteInModal = () => {
    if (!selectedNotification) return;
    openDeleteConfirm(selectedNotification.id);
    closeDetailModal();
  };

  return (
    <div className="h-full flex flex-col lg:flex-row gap-6 animate-fade-in">
      {/* Sidebar Profile Card */}
        <div className="w-full lg:w-80 flex flex-col gap-6">
          <div className="bg-white rounded-2xl p-6 flex flex-col items-center text-center" style={{ boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)', border: '1px solid rgba(196, 30, 58, 0.05)' }}>
            <div className="relative mb-4">
               <img 
                 key={currentAvatar || user?.avatar} 
                 src={currentAvatar || user?.avatar || generateAvatarUrl(user?.name || '')} 
                 alt="User Avatar" 
                 className="w-24 h-24 rounded-full object-cover border-4 shadow-lg"
                 style={{ borderColor: '#ffffff', boxShadow: '0 4px 15px rgba(196, 30, 58, 0.15)' }}
               />
               <div className="absolute bottom-0 right-0 w-5 h-5 rounded-full border-2 border-white" style={{ backgroundColor: '#22c55e' }}></div>
            </div>
            <h2 className="text-xl font-bold mb-1" style={{ color: '#2d1810' }}>{user?.name || "用户"}</h2>
            <div className="flex flex-col items-center gap-1 text-sm">
              <p style={{ color: '#8b6b6b' }}>{user?.department || "部门"}</p>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium`} style={user?.role === UserRole.ENTERPRISE_ADMIN ? { backgroundColor: 'rgba(139, 92, 246, 0.1)', color: '#8b5cf6' } : user?.role === UserRole.ADMIN ? { backgroundColor: 'rgba(196, 30, 58, 0.1)', color: '#c41e3a' } : { backgroundColor: 'rgba(34, 197, 94, 0.1)', color: '#16a34a' }}>
                {user ? roleMap[user.role as UserRole] : "角色"}
              </span>
            </div>
          </div>

        {/* Navigation Menu */}
        <div className="bg-white rounded-2xl overflow-hidden" style={{ boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)', border: '1px solid rgba(196, 30, 58, 0.05)' }}>
           <nav className="flex flex-col">
              <button 
                onClick={() => setActiveTab('overview')}
                className={`flex items-center gap-3 px-6 py-4 text-sm font-medium transition-colors ${activeTab === 'overview' ? 'border-r-4' : ''}`}
                style={activeTab === 'overview' ? { backgroundColor: 'rgba(196, 30, 58, 0.04)', color: '#c41e3a', borderColor: '#c41e3a' } : { color: '#5c4033', backgroundColor: 'transparent' }}
              >
                <i className="fas fa-chart-pie w-5"></i> 学习概览
              </button>
              <button 
                onClick={() => setActiveTab('messages')}
                className={`flex items-center gap-3 px-6 py-4 text-sm font-medium transition-colors ${activeTab === 'messages' ? 'border-r-4' : ''}`}
                style={activeTab === 'messages' ? { backgroundColor: 'rgba(196, 30, 58, 0.04)', color: '#c41e3a', borderColor: '#c41e3a' } : { color: '#5c4033', backgroundColor: 'transparent' }}
              >
                <div className="relative">
                  <i className="fas fa-bell w-5"></i>
                  {unreadCount > 0 && <span className="absolute -top-1 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white" style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}></span>}
                </div>
                消息中心
              </button>
            
              <button 
                onClick={() => setActiveTab('settings')}
                className={`flex items-center gap-3 px-6 py-4 text-sm font-medium transition-colors ${activeTab === 'settings' ? 'border-r-4' : ''}`}
                style={activeTab === 'settings' ? { backgroundColor: 'rgba(196, 30, 58, 0.04)', color: '#c41e3a', borderColor: '#c41e3a' } : { color: '#5c4033', backgroundColor: 'transparent' }}
              >
                <i className="fas fa-cog w-5"></i> 个人设置
              </button>
           </nav>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 bg-white rounded-2xl p-8 h-full overflow-y-auto custom-scrollbar" style={{ boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)', border: '1px solid rgba(196, 30, 58, 0.05)' }}>
        
        {/* TAB: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-8 animate-fade-in-up">
            <div className="flex justify-between items-center">
              <h3 className="text-2xl font-bold" style={{ color: '#2d1810', fontFamily: 'Georgia, Cambria, Times New Roman, Times, serif' }}>学习数据概览</h3>
            </div>
            
            {loading ? (
              <div className="flex flex-col items-center justify-center py-16">
                <div className="animate-spin rounded-full h-16 w-16 border-4 border-t-transparent mb-4" style={{ borderColor: '#c41e3a' }}></div>
                <p style={{ color: '#8b6b6b' }}>加载学习数据中...</p>
              </div>
            ) : error ? (
              <div className="rounded-lg p-6 text-center" style={{ backgroundColor: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
                <div className="text-lg mb-2" style={{ color: '#ef4444' }}><i className="fas fa-exclamation-circle"></i></div>
                <div className="text-sm font-medium mb-2" style={{ color: '#ef4444' }}>{error}</div>
                <button
                  onClick={handleRefreshData}
                  className="mt-4 px-4 py-2 text-white rounded-lg transition-colors"
                  style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
                >
                  重试
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="rounded-2xl p-6 text-white shadow-lg" style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', boxShadow: '0 8px 24px rgba(196, 30, 58, 0.2)' }}>
                      <div className="flex items-center justify-between mb-4">
                        <div className="p-2 rounded-lg" style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}><i className="fas fa-clock text-xl"></i></div>
                      </div>
                      <div className="text-4xl font-bold mb-1">{userStats?.totalLearningMinutes || 0}</div>
                      <div className="text-sm opacity-90">总学习时长 (分钟)</div>
                    </div>
                  <div className="rounded-2xl p-6 text-white shadow-lg" style={{ background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)', boxShadow: '0 8px 24px rgba(245, 158, 11, 0.2)' }}>
                    <div className="flex items-center justify-between mb-4">
                      <div className="p-2 rounded-lg" style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}><i className="fas fa-graduation-cap text-xl"></i></div>
                    </div>
                    <div className="text-4xl font-bold mb-1">{userStats?.avgExamScore || 0}</div>
                    <div className="text-sm opacity-90">平均考试成绩</div>
                  </div>
                </div>

                {/* Recent Learning Trend */}
                <div>
                  <h4 className="text-lg font-bold text-gray-800 mb-4">近期学习趋势</h4>
                  <div className="bg-gray-50 rounded-xl p-6 flex items-end justify-between gap-4" style={{ height: '280px' }}>
                    {(() => {
                      // 生成最近7天的日期数据
                      const today = new Date();
                      const weekData = [];
                      const dayNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

                      for (let i = 6; i >= 0; i--) {
                        const date = new Date(today);
                        date.setDate(today.getDate() - i);
                        // 使用本地时区格式化日期 YYYY-MM-DD
                        const year = date.getFullYear();
                        const month = String(date.getMonth() + 1).padStart(2, '0');
                        const day = String(date.getDate()).padStart(2, '0');
                        const dateStr = `${year}-${month}-${day}`;
                        const dayName = dayNames[date.getDay()];
                        const displayDate = `${date.getMonth() + 1}/${date.getDate()}`;

                        // 查找对应日期的学习数据（支持多种日期格式匹配）
                        const existingData = learningTrend.find(item => {
                          if (!item.date) return false;
                          // 处理可能的不同格式：YYYY-MM-DD 或 YYYY-MM-DDTHH:mm:ss.sssZ
                          const itemDate = item.date.split('T')[0];
                          return itemDate === dateStr;
                        });
                        const duration = existingData ? existingData.duration : 0;

                        weekData.push({
                          date: dateStr,
                          dayName,
                          displayDate,
                          duration
                        });
                      }

                      // 计算最大时长用于柱状图高度比例（至少为1避免除0）
                      const maxDuration = Math.max(...weekData.map(d => d.duration), 1);

                      return weekData.map((item, i) => {
                        const height = maxDuration > 0 ? (item.duration / maxDuration) * 100 : 0;
                        const isToday = i === 6;

                        return (
                          <div key={i} className="flex-1 flex flex-col items-center gap-2 group cursor-pointer px-2">
                            <div className="relative w-full max-w-[60px] flex items-end justify-center" style={{ height: '200px' }}>
                              {/* 时长数字显示在柱子上方 */}
                              <div className="absolute -top-6 left-1/2 -translate-x-1/2 text-xs font-medium text-gray-600 whitespace-nowrap">
                                {item.duration} 分钟
                              </div>
                              {/* 柱子 - 粉色主题 */}
                               <div
                                 style={{ 
                                   height: `${Math.max(height, 2)}%`, 
                                   minHeight: item.duration > 0 ? '4px' : '0',
                                   background: item.duration > 0 
                                     ? (isToday ? 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' : 'linear-gradient(135deg, #e85d75 0%, #f08a9a 100%)')
                                     : '#e8d5d5'
                                 }}
                                 className="w-full rounded-t-lg transition-all duration-300"
                               />
                            </div>
                            <div className="text-center">
                              <span className="text-xs block" style={{ color: isToday ? '#c41e3a' : '#8b6b6b', fontWeight: isToday ? 500 : 400 }}>{item.dayName}</span>
                              <span className="text-[10px]" style={{ color: '#8b6b6b' }}>{item.displayDate}</span>
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB: MESSAGES */}
        {activeTab === 'messages' && (
           <div className="animate-fade-in flex flex-col h-full">
              {/* 紧凑的头部设计 */}
              <div className="flex justify-between items-start mb-4">
                 <div>
                    <h3 className="text-xl font-bold text-gray-800">消息中心</h3>
                    <p className="text-xs text-gray-500 mt-1">共 {notificationStats.total} 条消息，{notificationStats.unread} 条未读</p>
                 </div>
                 <div className="flex gap-2">
                   {/* 公告管理按钮 - 仅培训管理员(ADMIN)和系统管理员(ENTERPRISE_ADMIN)可见 */}
                   {(user?.role === 'ADMIN' || user?.role === 'ENTERPRISE_ADMIN') && (
                     <button
                       onClick={() => setShowNotificationManage(true)}
                       className="px-3 py-1.5 bg-blue-50 border border-blue-200 hover:bg-blue-100 text-blue-600 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5"
                     >
                       <i className="fas fa-bullhorn"></i> 公告管理
                     </button>
                   )}

                   <button
                     onClick={() => markAllRead()}
                     className="px-3 py-1.5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-600 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5"
                   >
                     <i className="fas fa-check"></i> 全部已读
                   </button>
                   <button
                     onClick={handleClearAll}
                     className="px-3 py-1.5 bg-white border border-gray-200 hover:bg-red-50 text-red-500 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5"
                   >
                     <i className="fas fa-trash-alt"></i> 清空
                   </button>
                 </div>
              </div>
              
              {/* 紧凑的消息分类标签 */}
              <div className="flex gap-2 mb-4 overflow-x-auto pb-1">
                {(Object.keys(NOTIFICATION_TYPE_CONFIG) as NotificationType[]).map((type) => {
                  const config = NOTIFICATION_TYPE_CONFIG[type];
                  const stats = type === 'all' 
                    ? { total: notificationStats.total, unread: notificationStats.unread }
                    : notificationStats[type];
                  const isSelected = selectedType === type;
                  
                  return (
                    <button
                      key={type}
                      onClick={() => handleTypeChange(type)}
                      className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all"
                      style={{
                        backgroundColor: isSelected ? config.activeBg : 'white',
                        color: isSelected ? config.activeColor : config.color,
                        border: isSelected ? 'none' : `1px solid ${config.bgColor}`,
                        boxShadow: isSelected ? '0 2px 8px rgba(196, 30, 58, 0.2)' : 'none'
                      }}
                    >
                      <span>{config.label}</span>
                      <span className="px-1.5 py-0.5 rounded-full text-[10px]" style={{ backgroundColor: isSelected ? 'rgba(255,255,255,0.2)' : config.bgColor }}>
                        {stats?.total || 0}
                      </span>
                      {stats?.unread > 0 && (
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: '#dc2626' }}></span>
                      )}
                    </button>
                  );
                })}
              </div>
              


              {/* 紧凑的消息列表 */}
              <div className="flex-1 overflow-y-auto">
                 {loadingNotifications ? (
                    <div className="flex flex-col items-center justify-center h-48 text-gray-400">
                       <div className="animate-spin rounded-full h-10 w-10 border-2 border-blue-500 border-t-transparent mb-3"></div>
                       <p className="text-sm">加载中...</p>
                    </div>
                 ) : notificationError ? (
                    <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-center">
                       <div className="text-red-500 mb-2"><i className="fas fa-exclamation-circle"></i></div>
                       <div className="text-sm text-red-700 mb-3">{notificationError}</div>
                       <button
                         onClick={() => fetchNotifications(1, true)}
                         className="px-3 py-1.5 bg-red-500 text-white text-xs rounded hover:bg-red-600 transition-colors"
                       >
                         重试
                       </button>
                    </div>
                 ) : notifications.length > 0 ? (
                    <div className="space-y-2">
                      {notifications.map(msg => (
                        <div
                          key={msg.id}
                          onClick={() => {
                            setSelectedNotification(msg);
                            setDetailModalOpen(true);
                          }}
                          className={`p-3 rounded-lg border transition-all cursor-pointer hover:shadow-sm ${msg.read ? 'bg-white border-gray-100' : 'bg-blue-50/30 border-blue-100'}`}
                        >
                           <div className="flex items-start gap-3">
                              {/* 紧凑的图标 */}
                              <div className="relative shrink-0">
                                <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs ${
                                  msg.type === 'course' ? 'bg-blue-100 text-blue-600' :
                                  msg.type === 'reminder' ? 'bg-green-100 text-green-600' :
                                  msg.type === 'announcement' ? 'bg-orange-100 text-orange-600' :
                                  'bg-gray-100 text-gray-600'
                                }`}>
                                   <i className={`fas ${
                                     msg.type === 'course' ? 'fa-graduation-cap' :
                                     msg.type === 'reminder' ? 'fa-clock' :
                                     msg.type === 'announcement' ? 'fa-bullhorn' :
                                     'fa-bell'
                                   }`}></i>
                                </div>
                                {!msg.read && (
                                  <div className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-red-500 rounded-full border border-white"></div>
                                )}
                              </div>
                                
                              {/* 紧凑的内容 */}
                              <div className="flex-1 min-w-0">
                                 <div className="flex items-center gap-2 mb-0.5">
                                    <h4 className={`text-sm font-medium truncate ${!msg.read ? 'text-gray-900' : 'text-gray-700'}`}>
                                      {msg.title}
                                    </h4>
                                    {!msg.read && <span className="w-1.5 h-1.5 bg-red-500 rounded-full shrink-0"></span>}
                                 </div>
                                 <p className={`text-xs leading-relaxed mb-1 line-clamp-2 ${!msg.read ? 'text-gray-700' : 'text-gray-500'}`}>
                                   {msg.content}
                                 </p>
                                 <p className="text-[10px] text-gray-400">{msg.timestamp}</p>
                              </div>

                              {/* 紧凑的操作按钮 */}
                              <div className="flex gap-1 shrink-0">
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleReadStatus(msg.id);
                                  }}
                                  disabled={togglingNotificationId === msg.id}
                                  className="w-7 h-7 flex items-center justify-center text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                                  title={msg.read ? "标记为未读" : "标记为已读"}
                                >
                                  {togglingNotificationId === msg.id ? (
                                    <i className="fas fa-spinner fa-spin text-xs"></i>
                                  ) : (
                                    <i className={`far text-xs ${msg.read ? 'fa-envelope-open' : 'fa-envelope'}`}></i>
                                  )}
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openDeleteConfirm(msg.id);
                                  }}
                                  className="w-7 h-7 flex items-center justify-center text-gray-400 hover:text-red-500 hover:bg-red-50 rounded transition-colors"
                                  title="删除"
                                >
                                  <i className="far fa-trash-alt text-xs"></i>
                                </button>
                              </div>
                           </div>
                        </div>
                      ))}
                    </div>
                 ) : (
                    <div className="flex flex-col items-center justify-center h-48 text-gray-400">
                       <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center mb-3">
                          <i className="far fa-bell-slash text-lg opacity-50"></i>
                       </div>
                       <p className="text-sm">暂无通知消息</p>
                    </div>
                 )}
                 
                 {/* 紧凑的分页 */}
                 {notifications.length > 0 && totalPages > 1 && (
                    <div className="flex justify-center items-center gap-2 mt-4 pt-3 border-t border-gray-100">
                      <button
                        onClick={() => fetchNotifications(Math.max(1, currentPage - 1), true)}
                        disabled={currentPage === 1}
                        className="w-7 h-7 flex items-center justify-center bg-white border border-gray-200 rounded text-gray-600 hover:bg-gray-50 disabled:opacity-40 text-xs"
                      >
                        <i className="fas fa-chevron-left"></i>
                      </button>
                      
                      <span className="text-xs text-gray-500">
                        {currentPage} / {totalPages}
                      </span>
                      
                      <button
                        onClick={() => fetchNotifications(Math.min(totalPages, currentPage + 1), true)}
                        disabled={currentPage === totalPages}
                        className="w-7 h-7 flex items-center justify-center bg-white border border-gray-200 rounded text-gray-600 hover:bg-gray-50 disabled:opacity-40 text-xs"
                      >
                        <i className="fas fa-chevron-right"></i>
                      </button>
                    </div>
                 )}
              </div>
           </div>
        )}



        {/* TAB: SETTINGS */}
        {activeTab === 'settings' && (
           <div className="max-w-2xl animate-fade-in">
              <h3 className="text-2xl font-bold text-gray-800 mb-6">账户设置</h3>
              <div className="space-y-6">
                 <div>
                    <label className="block text-sm font-medium text-gray-700 mb-4">头像</label>
                    <AvatarSelector
                      currentAvatar={currentAvatar || user?.avatar}
                      userName={user?.name}
                      onAvatarChange={handleAvatarChange}
                      onResetAvatar={handleResetAvatar}
                    />
                 </div>

                 <div className="grid grid-cols-2 gap-6">
                    <div>
                       <label className="block text-sm font-medium text-gray-700 mb-2">姓名</label>
                       <input
                         type="text"
                         value={profileForm.name}
                         onChange={(e) => setProfileForm({...profileForm, name: e.target.value})}
                         className="w-full px-4 py-2 border border-gray-200 rounded-lg bg-gray-100 text-gray-500 cursor-not-allowed outline-none"
                         disabled
                       />
                    </div>
                    <div>
                       <label className="block text-sm font-medium text-gray-700 mb-2">部门</label>
                       <input
                         type="text"
                         value={profileForm.department}
                         onChange={(e) => setProfileForm({...profileForm, department: e.target.value})}
                         className="w-full px-4 py-2 border border-gray-200 rounded-lg bg-gray-100 text-gray-500 cursor-not-allowed outline-none"
                         disabled
                       />
                    </div>
                 </div>

                 <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">绑定邮箱</label>
                    <input type="email" value={profileForm.email} onChange={(e) => setProfileForm({...profileForm, email: e.target.value})} className="w-full px-4 py-2 border border-gray-200 rounded-lg bg-gray-100 text-gray-500 cursor-not-allowed outline-none" disabled />
                 </div>

                 <div className="pt-6 border-t border-gray-100">
                    <h4 className="font-medium text-gray-800 mb-4">安全设置</h4>
                    <div className="space-y-3">
                      {/* 修改密码卡片 */}
                      <button
                        onClick={() => setShowPasswordModal(true)}
                        className="w-full flex items-center gap-4 p-4 bg-white border border-gray-200 rounded-xl hover:border-blue-300 hover:shadow-sm transition-all group"
                      >
                        <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center flex-shrink-0 group-hover:bg-blue-100 transition-colors">
                          <i className="fas fa-key text-blue-500 text-lg"></i>
                        </div>
                        <div className="flex-1 text-left">
                          <h5 className="text-base font-medium text-gray-800">修改密码</h5>
                          <p className="text-sm text-gray-500 mt-0.5">定期更换密码以保护账户安全</p>
                        </div>
                        <i className="fas fa-chevron-right text-gray-300 group-hover:text-blue-400 transition-colors"></i>
                      </button>

                      {/* 设置密保问题卡片 */}
                      <button
                        onClick={() => setShowSecurityModal(true)}
                        className="w-full flex items-center gap-4 p-4 bg-white border border-gray-200 rounded-xl hover:border-green-300 hover:shadow-sm transition-all group"
                      >
                        <div className="w-12 h-12 rounded-xl bg-green-50 flex items-center justify-center flex-shrink-0 group-hover:bg-green-100 transition-colors">
                          <i className="fas fa-shield-alt text-green-500 text-lg"></i>
                        </div>
                        <div className="flex-1 text-left">
                          <h5 className="text-base font-medium text-gray-800">
                            {hasSecurityQuestion ? '修改密保问题' : '设置密保问题'}
                          </h5>
                          <p className="text-sm text-gray-500 mt-0.5">设置密保问题以找回密码</p>
                        </div>
                        <i className="fas fa-chevron-right text-gray-300 group-hover:text-green-400 transition-colors"></i>
                      </button>
                    </div>
                 </div>

                 <div className="pt-4">
                    <button className="px-6 py-2.5 bg-gray-400 text-white rounded-lg cursor-not-allowed" disabled onClick={handleSaveProfile}>保存更改</button>
                 </div>
              </div>
           </div>
        )}

      </div>
      
      {/* 密码修改弹窗 */}
      {showPasswordModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-[#fdf8f8] rounded-2xl p-6 w-full max-w-md">
            <h3 className="text-xl font-bold text-[#2d1810] mb-4">修改密码</h3>

            {passwordError && (
              <div className="bg-[rgba(196,30,58,0.08)] border border-[rgba(196,30,58,0.2)] text-[#c41e3a] px-4 py-2 rounded-xl mb-4">
                {passwordError}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#5c4033] mb-2">旧密码</label>
                <input
                  type="password"
                  value={passwordForm.oldPassword}
                  onChange={(e) => setPasswordForm({...passwordForm, oldPassword: e.target.value})}
                  className="w-full px-4 py-2 border border-[rgba(196,30,58,0.2)] rounded-xl focus:ring-2 focus:ring-[rgba(196,30,58,0.3)] focus:border-[#c41e3a] outline-none bg-white"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[#5c4033] mb-2">新密码</label>
                <input
                  type="password"
                  value={passwordForm.newPassword}
                  onChange={(e) => setPasswordForm({...passwordForm, newPassword: e.target.value})}
                  placeholder="至少8位，包含大小写字母、数字和特殊符号"
                  className="w-full px-4 py-2 border border-[rgba(196,30,58,0.2)] rounded-xl focus:ring-2 focus:ring-[rgba(196,30,58,0.3)] focus:border-[#c41e3a] outline-none bg-white"
                />
                <p className="text-xs text-[#8b6b6b] mt-1">密码要求：至少8位，包含大小写字母、数字和特殊符号</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#5c4033] mb-2">确认新密码</label>
                <input
                  type="password"
                  value={passwordForm.confirmPassword}
                  onChange={(e) => setPasswordForm({...passwordForm, confirmPassword: e.target.value})}
                  className="w-full px-4 py-2 border border-[rgba(196,30,58,0.2)] rounded-xl focus:ring-2 focus:ring-[rgba(196,30,58,0.3)] focus:border-[#c41e3a] outline-none bg-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => {
                  setShowPasswordModal(false);
                  setPasswordForm({ oldPassword: '', newPassword: '', confirmPassword: '' });
                  setPasswordError(null);
                }}
                className="px-5 py-2 border border-[rgba(196,30,58,0.3)] rounded-full text-[#5c4033] hover:bg-[rgba(196,30,58,0.08)] transition-all hover:-translate-y-0.5 font-medium"
              >
                取消
              </button>
              <button
                onClick={handleChangePassword}
                className="px-5 py-2 bg-gradient-to-r from-[#c41e3a] to-[#e85d75] hover:from-[#a01830] hover:to-[#d44d65] text-white rounded-full transition-all hover:-translate-y-0.5 font-medium"
              >
                确认修改
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 密保问题设置弹窗 */}
      {showSecurityModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-[#fdf8f8] rounded-2xl p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <h3 className="text-xl font-bold text-[#2d1810] mb-4">
              {hasSecurityQuestion ? '修改密保问题' : '设置密保问题'}
            </h3>

            <div className="bg-[rgba(196,30,58,0.06)] border border-[rgba(196,30,58,0.15)] rounded-xl p-3 mb-4">
              <p className="text-sm text-[#5c4033]">
                <i className="fas fa-info-circle text-[#c41e3a] mr-2"></i>
                密保问题用于找回密码，请妥善保管您的答案。
              </p>
            </div>

            {securityError && (
              <div className="bg-[rgba(196,30,58,0.08)] border border-[rgba(196,30,58,0.2)] text-[#c41e3a] px-4 py-2 rounded-xl mb-4">
                {securityError}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#5c4033] mb-2">选择密保问题</label>
                <select
                  value={securityForm.securityQuestion}
                  onChange={(e) => setSecurityForm({...securityForm, securityQuestion: e.target.value})}
                  className="w-full px-4 py-2 border border-[rgba(196,30,58,0.2)] rounded-xl focus:ring-2 focus:ring-[rgba(196,30,58,0.3)] focus:border-[#c41e3a] outline-none bg-white"
                >
                  <option value="">请选择一个问题</option>
                  {securityQuestionOptions.map((question, index) => (
                    <option key={index} value={question}>{question}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#5c4033] mb-2">密保答案</label>
                <input
                  type="text"
                  value={securityForm.securityAnswer}
                  onChange={(e) => setSecurityForm({...securityForm, securityAnswer: e.target.value})}
                  placeholder="请输入密保答案"
                  className="w-full px-4 py-2 border border-[rgba(196,30,58,0.2)] rounded-xl focus:ring-2 focus:ring-[rgba(196,30,58,0.3)] focus:border-[#c41e3a] outline-none bg-white"
                />
                <p className="text-xs text-[#8b6b6b] mt-1">请牢记您的答案</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#5c4033] mb-2">当前密码</label>
                <input
                  type="password"
                  value={securityForm.password}
                  onChange={(e) => setSecurityForm({...securityForm, password: e.target.value})}
                  placeholder="请输入当前密码进行验证"
                  className="w-full px-4 py-2 border border-[rgba(196,30,58,0.2)] rounded-xl focus:ring-2 focus:ring-[rgba(196,30,58,0.3)] focus:border-[#c41e3a] outline-none bg-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => {
                  setShowSecurityModal(false);
                  setSecurityForm({ securityQuestion: '', securityAnswer: '', password: '' });
                  setSecurityError(null);
                }}
                className="px-5 py-2 border border-[rgba(196,30,58,0.3)] rounded-full text-[#5c4033] hover:bg-[rgba(196,30,58,0.08)] transition-all hover:-translate-y-0.5 font-medium"
              >
                取消
              </button>
              <button
                onClick={handleSetSecurityQuestion}
                className="px-5 py-2 bg-gradient-to-r from-[#c41e3a] to-[#e85d75] hover:from-[#a01830] hover:to-[#d44d65] text-white rounded-full transition-all hover:-translate-y-0.5 font-medium"
              >
                确认设置
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* 删除通知确认弹窗 */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <div className="flex items-center gap-4 mb-4">
              <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center text-red-500">
                <i className="fas fa-exclamation-circle text-2xl"></i>
              </div>
              <h3 className="text-xl font-bold text-gray-800">确认删除</h3>
            </div>
            
            <p className="text-gray-600 mb-6">您确定要删除此通知吗？删除后将无法恢复。</p>
            
            <div className="flex justify-end gap-4">
              <button 
                onClick={cancelDeleteNotification} 
                className="px-4 py-2 border border-gray-300 rounded-md text-sm hover:bg-gray-50"
              >
                取消
              </button>
              <button 
                onClick={confirmDeleteNotification} 
                className="px-4 py-2 bg-red-600 text-white rounded-md text-sm hover:bg-red-700"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* 清空所有通知确认弹窗 */}
      {showClearAllConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <div className="flex items-center gap-4 mb-4">
              <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center text-red-500">
                <i className="fas fa-exclamation-circle text-2xl"></i>
              </div>
              <h3 className="text-xl font-bold text-gray-800">确认清空所有通知</h3>
            </div>
            
            <p className="text-gray-600 mb-6">您确定要清空所有消息吗？此操作将删除您的所有通知，且无法恢复。</p>
            
            <div className="flex justify-end gap-4">
              <button 
                onClick={cancelClearAllNotifications} 
                className="px-4 py-2 border border-gray-300 rounded-md text-sm hover:bg-gray-50"
              >
                取消
              </button>
              <button 
                onClick={confirmClearAllNotifications} 
                disabled={clearingNotifications}
                className={`px-4 py-2 bg-red-600 text-white rounded-md text-sm hover:bg-red-700 ${clearingNotifications ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                {clearingNotifications ? (
                  <div className="flex items-center gap-2">
                    <i className="fas fa-spinner fa-spin text-sm"></i>
                    <span>清空ing...</span>
                  </div>
                ) : (
                  '确认清空'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* 消息设置弹窗 */}
      {showSettingsModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
            <div className="p-5 border-b border-gray-100 flex justify-between items-center">
              <h3 className="text-lg font-semibold text-gray-800">消息设置</h3>
              <button 
                onClick={() => setShowSettingsModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            
            <div className="p-5 space-y-5">
              {/* 消息保留时长 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">消息保留时长</label>
                <select
                  value={settingsData.retentionDays}
                  onChange={(e) => setSettingsData({...settingsData, retentionDays: parseInt(e.target.value)})}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                >
                  <option value={7}>7天</option>
                  <option value={15}>15天</option>
                  <option value={30}>30天</option>
                  <option value={45}>45天</option>
                  <option value={60}>60天</option>
                  <option value={90}>90天</option>
                </select>
                <p className="text-xs text-gray-500 mt-1">超过此时长的消息将自动清理</p>
              </div>
              
              {/* 通知类型开关 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-3">通知类型开关</label>
                <div className="space-y-3">
                  <label className="flex items-center justify-between cursor-pointer">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-blue-50 rounded-lg flex items-center justify-center text-blue-500">
                        <i className="fas fa-book text-sm"></i>
                      </div>
                      <span className="text-sm text-gray-700">新课程通知</span>
                    </div>
                    <div className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settingsData.notifyNewCourse}
                        onChange={(e) => setSettingsData({...settingsData, notifyNewCourse: e.target.checked})}
                        className="sr-only peer"
                      />
                      <div className="w-10 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-500"></div>
                    </div>
                  </label>
                  
                  <label className="flex items-center justify-between cursor-pointer">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-purple-50 rounded-lg flex items-center justify-center text-purple-500">
                        <i className="fas fa-file-alt text-sm"></i>
                      </div>
                      <span className="text-sm text-gray-700">新考试通知</span>
                    </div>
                    <div className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settingsData.notifyNewExam}
                        onChange={(e) => setSettingsData({...settingsData, notifyNewExam: e.target.checked})}
                        className="sr-only peer"
                      />
                      <div className="w-10 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-500"></div>
                    </div>
                  </label>
                  
                  <label className="flex items-center justify-between cursor-pointer">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-green-50 rounded-lg flex items-center justify-center text-green-500">
                        <i className="fas fa-clock text-sm"></i>
                      </div>
                      <span className="text-sm text-gray-700">提醒通知</span>
                    </div>
                    <div className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settingsData.notifyReminder}
                        onChange={(e) => setSettingsData({...settingsData, notifyReminder: e.target.checked})}
                        className="sr-only peer"
                      />
                      <div className="w-10 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-500"></div>
                    </div>
                  </label>
                  
                  <label className="flex items-center justify-between cursor-pointer">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-orange-50 rounded-lg flex items-center justify-center text-orange-500">
                        <i className="fas fa-bullhorn text-sm"></i>
                      </div>
                      <span className="text-sm text-gray-700">公告通知</span>
                    </div>
                    <div className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settingsData.notifySystemAnnouncement}
                        onChange={(e) => setSettingsData({...settingsData, notifySystemAnnouncement: e.target.checked})}
                        className="sr-only peer"
                      />
                      <div className="w-10 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-500"></div>
                    </div>
                  </label>
                </div>
              </div>
            </div>
            
            <div className="p-5 border-t border-gray-100">
              <button
                onClick={saveSettings}
                className="w-full py-2.5 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-sm font-medium transition-colors"
              >
                完成
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 消息详情弹窗 */}
      {detailModalOpen && selectedNotification && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
        >
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[85vh] flex flex-col shadow-2xl">
            {/* 头部 */}
            <div className="flex items-center justify-between p-5 border-b border-gray-100 shrink-0">
              <div className="flex items-center gap-2">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs ${
                  selectedNotification.type === 'course' ? 'bg-blue-100 text-blue-600' :
                  selectedNotification.type === 'reminder' ? 'bg-green-100 text-green-600' :
                  selectedNotification.type === 'announcement' ? 'bg-orange-100 text-orange-600' :
                  'bg-gray-100 text-gray-600'
                }`}>
                  <i className={`fas ${
                    selectedNotification.type === 'course' ? 'fa-graduation-cap' :
                    selectedNotification.type === 'reminder' ? 'fa-clock' :
                    selectedNotification.type === 'announcement' ? 'fa-bullhorn' :
                    'fa-bell'
                  }`}></i>
                </div>
                <span className="text-sm font-medium text-gray-600">
                  {NOTIFICATION_TYPE_CONFIG[selectedNotification.type as NotificationType]?.label || '通知'}
                </span>
              </div>
              <button
                onClick={closeDetailModal}
                className="w-8 h-8 flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            {/* 内容区 */}
            <div className="flex-1 overflow-y-auto p-5">
              <h3 className={`text-lg font-bold mb-3 ${!selectedNotification.read ? 'text-gray-900' : 'text-gray-700'}`}>
                {selectedNotification.title}
              </h3>
              <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">
                {selectedNotification.content}
              </p>
              <div className="mt-4 flex items-center gap-2 text-xs text-gray-400">
                <span>{selectedNotification.sender || '系统'}</span>
                <span>·</span>
                <span>{selectedNotification.timestamp}</span>
              </div>
            </div>

            {/* 底部操作 */}
            <div className="flex justify-end gap-2 p-4 border-t border-gray-100 shrink-0">
              <button
                onClick={handleToggleReadInModal}
                disabled={togglingNotificationId === selectedNotification.id}
                className="px-4 py-2 text-sm text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors disabled:opacity-50"
              >
                {togglingNotificationId === selectedNotification.id ? (
                  <i className="fas fa-spinner fa-spin mr-1"></i>
                ) : (
                  <i className={`far mr-1 ${selectedNotification.read ? 'fa-envelope' : 'fa-envelope-open'}`}></i>
                )}
                {selectedNotification.read ? '标记为未读' : '标记为已读'}
              </button>
              <button
                onClick={handleDeleteInModal}
                className="px-4 py-2 text-sm text-red-500 hover:bg-red-50 rounded-lg transition-colors"
              >
                <i className="far fa-trash-alt mr-1"></i>
                删除
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 通知管理弹窗 */}
      <NotificationManage
        isOpen={showNotificationManage}
        onClose={() => setShowNotificationManage(false)}
      />
    </div>
  );
};

export default PersonalCenter;
