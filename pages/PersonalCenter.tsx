
import React, { useState, useEffect, useRef } from 'react';
import { NotificationMsg, UserStats, Exam, UserProfile, UserRole } from '../types';
import { userApi, notificationApi, request } from '../services/apiService';
import { useAuth } from '../src/context/AuthContext';
import { useNotification } from '../src/context/NotificationContext';
import { generateAvatarUrl } from '../src/utils/nameProcessor';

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
  const { user, isAuthenticated, token } = useAuth();
  const { fetchUnreadCount } = useNotification();
  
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
  
  // 新增：头像上传状态
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  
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
  
  // 获取通知数据
  useEffect(() => {
    // 当切换到消息中心标签页时获取通知
    if (activeTab === 'messages' && isAuthenticated) {
      fetchNotifications();
    }
  }, [activeTab, isAuthenticated]);
  
  // 当消息过滤器变化时，重新获取通知并重置页码
  useEffect(() => {
    if (activeTab === 'messages' && isAuthenticated) {
      fetchNotifications(1);
    }
  }, [activeTab, isAuthenticated]);
  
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
  const fetchNotifications = async (page: number = 1) => {
    if (!token) return;
    
    try {
      setLoadingNotifications(true);
      setNotificationError(null);
      
      // 只获取系统通知
      const data = await notificationApi.getNotifications(page, NOTIFICATIONS_PER_PAGE, 'system');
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
  
  // 切换通知已读/未读状态（调用后端API）
  const toggleReadStatus = async (id: string) => {
    try {
      // 设置当前操作的通知ID，用于显示加载状态
      setTogglingNotificationId(id);
      // 调用API切换消息状态
      await notificationApi.markAsRead(id);
      // 更新本地状态（切换read状态）
      setNotifications(notifications.map(n => n.id === id ? { ...n, read: !n.read } : n));
      // 调用全局函数刷新未读消息数
      await fetchUnreadCount();
    } catch (err) {
      console.error('Failed to toggle notification read status:', err);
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

  // 新增：修改密码
  const handleChangePassword = async () => {
    try {
      // 验证密码
      if (passwordForm.newPassword !== passwordForm.confirmPassword) {
        setPasswordError('两次输入的新密码不一致');
        return;
      }

      if (passwordForm.newPassword.length < 6) {
        setPasswordError('新密码长度不能少于6个字符');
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

  // 新增：处理头像选择
  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setAvatarFile(file);
      
      // 生成预览
      const reader = new FileReader();
      reader.onloadend = () => {
        setAvatarPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  // 新增：上传头像
  const handleUploadAvatar = async () => {
    if (!avatarFile) return;

    try {
      if (window.confirm('确定要更换头像吗？')) {
        setAvatarUploading(true);
        
        // 创建FormData对象
        const formData = new FormData();
        formData.append('file', avatarFile);
        formData.append('uploadType', 'avatar');
        
        // 调用API上传头像
        const data = await request('/files/upload', {
          method: 'POST',
          headers: {
            'Content-Type': undefined
          },
          body: formData
        });
        
        // 更新用户头像
        await userApi.updateProfile({
          ...profileForm,
          avatar: data.url
        });
        
        // 重置状态
        setAvatarFile(null);
        setAvatarPreview(null);
        
        alert('头像上传成功！');
      }
    } catch (err) {
      console.error('Failed to upload avatar:', err);
      alert('头像上传失败，请稍后重试');
    } finally {
      setAvatarUploading(false);
    }
  };

  // 标记所有通知为已读（调用后端API）
  const markAllRead = async () => {
    try {
      await notificationApi.markAllAsRead();
      // 更新本地状态
      setNotifications(notifications.map(n => ({ ...n, read: true })));
      // 调用全局函数刷新未读消息数
      await fetchUnreadCount();
    } catch (err) {
      console.error('Failed to mark all notifications as read:', err);
    }
  };
  
  // 删除通知（调用后端API）
  const deleteNotification = async (id: string) => {
    try {
      await notificationApi.deleteNotification(id);
      // 更新本地状态
      setNotifications(notifications.filter(n => n.id !== id));
      // 如果删除后当前页为空且不是第一页，跳转到上一页
      if (notifications.length === 1 && currentPage > 1) {
        fetchNotifications(currentPage - 1);
      } else if (notifications.length === 1 && currentPage === 1) {
        setTotalNotifications(prev => Math.max(0, prev - 1));
      }
      // 调用全局函数刷新未读消息数
      await fetchUnreadCount();
    } catch (err) {
      console.error('Failed to delete notification:', err);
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
    setClearingNotifications(true);
    try {
      await notificationApi.clearAllNotifications();
      // 更新本地状态
      setNotifications([]);
      setTotalNotifications(0);
      setTotalPages(1);
      // 调用全局函数刷新未读消息数
      await fetchUnreadCount();
      // 显示成功通知
      alert('消息列表已清空');
    } catch (err) {
      console.error('Failed to clear all notifications:', err);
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

  return (
    <div className="h-full flex flex-col lg:flex-row gap-6 animate-fade-in">
      {/* Sidebar Profile Card */}
        <div className="w-full lg:w-80 flex flex-col gap-6">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 flex flex-col items-center text-center">
            <div className="relative mb-4">
               <img 
                 src={user?.avatar || generateAvatarUrl(user?.name || '')} 
                 alt="User Avatar" 
                 className="w-24 h-24 rounded-full object-cover border-4 border-white shadow-lg"
               />
               <div className="absolute bottom-0 right-0 bg-green-500 w-5 h-5 rounded-full border-2 border-white"></div>
            </div>
            <h2 className="text-xl font-bold text-gray-800 mb-1">{user?.name || "用户"}</h2>
            <div className="flex flex-col items-center gap-1 text-sm">
              <p className="text-gray-500">{user?.department || "部门"}</p>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${user?.role === UserRole.ENTERPRISE_ADMIN ? 'bg-purple-100 text-purple-700' : user?.role === UserRole.ADMIN ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'}`}>
                {user ? roleMap[user.role as UserRole] : "角色"}
              </span>
            </div>
          </div>

        {/* Navigation Menu */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
           <nav className="flex flex-col">
              <button 
                onClick={() => setActiveTab('overview')}
                className={`flex items-center gap-3 px-6 py-4 text-sm font-medium transition-colors ${activeTab === 'overview' ? 'bg-blue-50 text-primary border-r-4 border-primary' : 'text-gray-600 hover:bg-gray-50'}`}
              >
                <i className="fas fa-chart-pie w-5"></i> 学习概览
              </button>
              <button 
                onClick={() => setActiveTab('messages')}
                className={`flex items-center gap-3 px-6 py-4 text-sm font-medium transition-colors ${activeTab === 'messages' ? 'bg-blue-50 text-primary border-r-4 border-primary' : 'text-gray-600 hover:bg-gray-50'}`}
              >
                <div className="relative">
                  <i className="fas fa-bell w-5"></i>
                  {unreadCount > 0 && <span className="absolute -top-1 -right-0.5 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white"></span>}
                </div>
                消息中心
              </button>
            
              <button 
                onClick={() => setActiveTab('settings')}
                className={`flex items-center gap-3 px-6 py-4 text-sm font-medium transition-colors ${activeTab === 'settings' ? 'bg-blue-50 text-primary border-r-4 border-primary' : 'text-gray-600 hover:bg-gray-50'}`}
              >
                <i className="fas fa-cog w-5"></i> 个人设置
              </button>
           </nav>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 bg-white rounded-2xl shadow-sm border border-gray-100 p-8 h-full overflow-y-auto custom-scrollbar">
        
        {/* TAB: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-8 animate-fade-in-up">
            <div className="flex justify-between items-center">
              <h3 className="text-2xl font-bold text-gray-800">学习数据概览</h3>
            </div>
            
            {loading ? (
              <div className="flex flex-col items-center justify-center py-16">
                <div className="animate-spin rounded-full h-16 w-16 border-4 border-primary border-t-transparent mb-4"></div>
                <p className="text-gray-500">加载学习数据中...</p>
              </div>
            ) : error ? (
              <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
                <div className="text-red-500 text-lg mb-2"><i className="fas fa-exclamation-circle"></i></div>
                <div className="text-sm text-red-800 font-medium mb-2">{error}</div>
                <button
                  onClick={handleRefreshData}
                  className="mt-4 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
                >
                  重试
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-2xl p-6 text-white shadow-lg shadow-blue-200">
                      <div className="flex items-center justify-between mb-4">
                        <div className="bg-white/20 p-2 rounded-lg"><i className="fas fa-clock text-xl"></i></div>
                      </div>
                      <div className="text-4xl font-bold mb-1">{userStats?.totalLearningMinutes || 0}</div>
                      <div className="text-sm opacity-90">总学习时长 (分钟)</div>
                    </div>
                  <div className="bg-gradient-to-br from-orange-400 to-orange-500 rounded-2xl p-6 text-white shadow-lg shadow-orange-200">
                    <div className="flex items-center justify-between mb-4">
                      <div className="bg-white/20 p-2 rounded-lg"><i className="fas fa-graduation-cap text-xl"></i></div>
                    </div>
                    <div className="text-4xl font-bold mb-1">{userStats?.avgExamScore || 0}</div>
                    <div className="text-sm opacity-90">平均考试成绩</div>
                  </div>
                </div>

                {/* Recent Learning Trend */}
                <div>
                  <h4 className="text-lg font-bold text-gray-800 mb-4">近期学习趋势</h4>
                  <div className="bg-gray-50 rounded-xl p-6 h-64 flex items-end justify-between gap-4">
                    {learningTrend.length > 0 ? (
                      learningTrend.map((item, i) => {
                        // 计算柱状图高度，最大值为100%
                        const maxDuration = Math.max(...learningTrend.map(t => t.duration));
                        const height = maxDuration > 0 ? (item.duration / maxDuration) * 100 : 0;
                        
                        // 格式化日期为星期几
                        const date = new Date(item.date);
                        const dayName = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][date.getDay()];
                        
                        return (
                          <div key={i} className="flex-1 flex flex-col items-center gap-2 group cursor-pointer">
                            <div className="relative w-full bg-blue-100 rounded-t-lg overflow-hidden h-full flex items-end">
                              <div 
                                style={{ height: `${height}%` }} 
                                className="w-full bg-primary opacity-80 group-hover:opacity-100 transition-all duration-300 rounded-t-lg relative"
                              >
                                <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-black text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                                  {item.duration} mins
                                </div>
                              </div>
                            </div>
                            <span className="text-xs text-gray-500">{dayName}</span>
                          </div>
                        );
                      })
                    ) : (
                      // 如果没有数据，显示7天的空柱状图
                      Array.from({ length: 7 }).map((_, i) => {
                        const dayName = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i];
                        return (
                          <div key={i} className="flex-1 flex flex-col items-center gap-2 group cursor-pointer">
                            <div className="relative w-full bg-blue-100 rounded-t-lg overflow-hidden h-full flex items-end">
                              <div 
                                style={{ height: '0%' }} 
                                className="w-full bg-primary opacity-80 group-hover:opacity-100 transition-all duration-300 rounded-t-lg relative"
                              >
                                <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-black text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                                  0 mins
                                </div>
                              </div>
                            </div>
                            <span className="text-xs text-gray-500">{dayName}</span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB: MESSAGES */}
        {activeTab === 'messages' && (
           <div className="animate-fade-in flex flex-col h-full">
              <div className="flex justify-between items-center mb-6">
                 <div>
                    <h3 className="text-2xl font-bold text-gray-800">消息中心</h3>
                    <p className="text-sm text-gray-500">查看你的课程通知、考试提醒等消息</p>
                 </div>
                 <div className="flex gap-3">
                   <button 
                     onClick={markAllRead}
                     className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium transition-colors"
                   >
                     <i className="fas fa-check-double mr-2"></i> 全部已读
                   </button>
                   <button 
                     onClick={handleClearAll}
                     className="px-4 py-2 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg text-sm font-medium transition-colors"
                   >
                     <i className="fas fa-trash mr-2"></i> 一键清空
                   </button>
                 </div>
              </div>
              


              <div className="flex-1 space-y-3 overflow-y-auto pr-2 custom-scrollbar">
                 {loadingNotifications ? (
                    <div className="flex flex-col items-center justify-center h-64 text-gray-400">
                       <div className="animate-spin rounded-full h-16 w-16 border-4 border-primary border-t-transparent mb-4"></div>
                       <p>加载通知中...</p>
                    </div>
                 ) : notificationError ? (
                    <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
                       <div className="text-red-500 text-lg mb-2"><i className="fas fa-exclamation-circle"></i></div>
                       <div className="text-sm text-red-800 font-medium mb-2">{notificationError}</div>
                       <button
                         onClick={fetchNotifications}
                         className="mt-4 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
                       >
                         重试
                       </button>
                    </div>
                 ) : notifications.length > 0 ? (
                    <>                      
                      {notifications.map(msg => (
                        <div 
                          className={`p-4 rounded-xl border transition-all cursor-pointer hover:shadow-md group ${msg.read ? 'bg-white border-gray-100' : 'bg-blue-50/40 border-blue-100 shadow-sm'}`}
                        >
                           <div className="flex items-center gap-3">
                              {/* Icon / Avatar with Unread Indicator */}
                              <div className="relative">
                                <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 overflow-hidden ${msg.type === 'chat' ? 'border border-gray-200' : msg.type === 'course' ? 'bg-green-100 text-green-600' : msg.type === 'reminder' ? 'bg-orange-100 text-orange-600' : 'bg-gray-100 text-gray-600'}`}>
                                    {msg.type === 'chat' ? (
                                       <img src={msg.avatar} alt="avatar" className="w-full h-full object-cover" />
                                    ) : (
                                       <i className={`fas text-base ${msg.type === 'course' ? 'fa-book-open' : msg.type === 'reminder' ? 'fa-exclamation-triangle' : 'fa-bell'}`}></i>
                                    )}
                                </div>
                                
                                {/* Unread Indicator - Positioned outside the icon */}
                                {!msg.read && (
                                    <div className="absolute top-0 right-0 w-3 h-3 rounded-full bg-red-500 border-2 border-white shadow-md animate-pulse"></div>
                                )}
                              </div>
                                
                              {/* Main Content */}
                              <div className="flex-1 min-w-0">
                                 <div className="flex flex-wrap items-center gap-2 mb-1">
                                    <h4 className={`font-semibold text-base truncate ${!msg.read ? 'text-gray-900' : 'text-gray-700'}`}>
                                      {msg.title}
                                    </h4>
                                    
                                    {/* Tags/Badges based on type or title */}
                                    {msg.type === 'course' && <span className="text-[10px] px-2 py-0.5 bg-green-50 text-green-700 rounded-full border border-green-100">新课程</span>}
                                    {msg.title.startsWith('新考试发布') && <span className="text-[10px] px-2 py-0.5 bg-purple-50 text-purple-700 rounded-full border border-purple-100">新考试</span>}
                                    {msg.type === 'reminder' && <span className="text-[10px] px-2 py-0.5 bg-orange-50 text-orange-700 rounded-full border border-orange-100">待办</span>}
                                    {msg.type === 'chat' && <span className="text-[10px] px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full border border-blue-100">私信</span>}
                                 </div>
                                  
                                 <p className={`text-sm leading-relaxed mb-2 ${!msg.read ? 'text-gray-800' : 'text-gray-500'}`}>
                                   {msg.content}
                                 </p>
                                  
                                 {/* Timestamp */}
                                 <p className="text-xs text-gray-400">{msg.timestamp}</p>
                              </div>

                              {/* Action Buttons - Aligned horizontally */}
                              <div className="flex gap-3 ml-3">
                                {/* Read/Unread toggle button */}
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleReadStatus(msg.id);
                                  }}
                                  disabled={togglingNotificationId === msg.id}
                                  className={`text-blue-600 hover:text-blue-800 transition-all duration-300 transform hover:scale-110 p-2 rounded-full ${msg.read ? 'bg-white' : 'bg-blue-50/40'} ${togglingNotificationId === msg.id ? 'opacity-50 cursor-not-allowed' : ''}`}
                                  title={msg.read ? "标记为未读" : "标记为已读"}
                                >
                                  {togglingNotificationId === msg.id ? (
                                    <i className="fas fa-spinner fa-spin text-sm"></i>
                                  ) : (
                                    <i className={`far text-sm transition-all duration-300 ${msg.read ? 'fa-envelope-open' : 'fa-envelope'}`}></i>
                                  )}
                                </button>
                                
                                {/* Delete button */}
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openDeleteConfirm(msg.id);
                                  }}
                                  className="text-red-500 hover:text-red-700 transition-colors p-2"
                                  title="删除通知"
                                >
                                  <i className="far fa-trash-alt text-sm"></i>
                                </button>
                              </div>
                           </div>
                        </div>
                      ))}
                      
                      {/* Pagination */}
                      <div className="flex justify-center items-center gap-2 mt-8 py-4 border-t border-gray-100">
                        <button
                          onClick={() => fetchNotifications(Math.max(1, currentPage - 1))}
                          disabled={currentPage === 1}
                          className="px-3 py-1 bg-white border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                          <i className="fas fa-chevron-left"></i> 上一页
                        </button>
                        
                        <span className="text-sm text-gray-600">
                          第 <span className="font-medium">{currentPage}</span> 页，共 <span className="font-medium">{totalPages}</span> 页
                        </span>
                        
                        <button
                          onClick={() => fetchNotifications(Math.min(totalPages, currentPage + 1))}
                          disabled={currentPage === totalPages}
                          className="px-3 py-1 bg-white border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                          下一页 <i className="fas fa-chevron-right"></i>
                        </button>
                        
                        {/* Page info */}
                        <span className="ml-4 text-xs text-gray-500">
                          共 {totalNotifications} 条通知
                        </span>
                      </div>
                    </>
                 ) : (
                    <div className="flex flex-col items-center justify-center h-64 text-gray-400">
                       <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mb-4">
                          <i className="far fa-bell-slash text-2xl opacity-50"></i>
                       </div>
                       <p>暂无通知消息</p>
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
                    <label className="block text-sm font-medium text-gray-700 mb-2">头像</label>
                    <div className="flex items-center gap-4">
                       <img 
                         src={avatarPreview || user?.avatar || generateAvatarUrl(user?.name || '')} 
                         className="w-16 h-16 rounded-full object-cover" 
                         alt="avatar" 
                       />
                       <div>
                         <input 
                           type="file" 
                           accept="image/*" 
                           onChange={handleAvatarChange} 
                           className="hidden" 
                           id="avatar-upload" 
                         />
                         <label 
                           htmlFor="avatar-upload" 
                           className="inline-block px-4 py-2 border border-gray-300 rounded-md text-sm hover:bg-gray-50 cursor-pointer mr-2 mb-2"
                         >
                           选择头像
                         </label>
                         {avatarFile && (
                           <button 
                             onClick={handleUploadAvatar} 
                             disabled={avatarUploading} 
                             className="inline-block px-4 py-2 bg-primary text-white rounded-md text-sm hover:bg-blue-600 disabled:bg-blue-400 disabled:cursor-not-allowed"
                           >
                             {avatarUploading ? '上传中...' : '上传头像'}
                           </button>
                         )}
                       </div>
                    </div>
                 </div>

                 <div className="grid grid-cols-2 gap-6">
                    <div>
                       <label className="block text-sm font-medium text-gray-700 mb-2">姓名</label>
                       <input 
                         type="text" 
                         value={profileForm.name} 
                         onChange={(e) => setProfileForm({...profileForm, name: e.target.value})} 
                         className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent outline-none ${user?.role === UserRole.EMPLOYEE ? 'bg-gray-100 border-gray-200 text-gray-500 cursor-not-allowed' : 'border-gray-300'}`} 
                         disabled={user?.role === UserRole.EMPLOYEE}
                       />
                    </div>
                    <div>
                       <label className="block text-sm font-medium text-gray-700 mb-2">部门</label>
                       <input 
                         type="text" 
                         value={profileForm.department} 
                         onChange={(e) => setProfileForm({...profileForm, department: e.target.value})} 
                         className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent outline-none ${user?.role === UserRole.EMPLOYEE ? 'bg-gray-100 border-gray-200 text-gray-500 cursor-not-allowed' : 'border-gray-300'}`} 
                         disabled={user?.role === UserRole.EMPLOYEE}
                       />
                    </div>
                 </div>

                 <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">绑定邮箱</label>
                    <input type="email" value={profileForm.email} onChange={(e) => setProfileForm({...profileForm, email: e.target.value})} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent outline-none" />
                 </div>

                 <div className="pt-6 border-t border-gray-100">
                    <h4 className="font-medium text-gray-800 mb-4">安全设置</h4>
                    <button className="text-primary text-sm hover:underline" onClick={() => setShowPasswordModal(true)}>修改密码</button>
                 </div>

                 <div className="pt-4">
                    <button className="px-6 py-2.5 bg-primary text-white rounded-lg hover:bg-blue-600 shadow-md shadow-blue-200 transition-all" onClick={handleSaveProfile}>保存更改</button>
                 </div>
              </div>
           </div>
        )}

      </div>
      
      {/* 密码修改弹窗 */}
      {showPasswordModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 className="text-xl font-bold text-gray-800 mb-4">修改密码</h3>
            
            {passwordError && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2 rounded mb-4">
                {passwordError}
              </div>
            )}
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">旧密码</label>
                <input 
                  type="password" 
                  value={passwordForm.oldPassword} 
                  onChange={(e) => setPasswordForm({...passwordForm, oldPassword: e.target.value})} 
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent outline-none" 
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">新密码</label>
                <input 
                  type="password" 
                  value={passwordForm.newPassword} 
                  onChange={(e) => setPasswordForm({...passwordForm, newPassword: e.target.value})} 
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent outline-none" 
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">确认新密码</label>
                <input 
                  type="password" 
                  value={passwordForm.confirmPassword} 
                  onChange={(e) => setPasswordForm({...passwordForm, confirmPassword: e.target.value})} 
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent outline-none" 
                />
              </div>
            </div>
            
            <div className="flex justify-end gap-4 mt-6">
              <button 
                onClick={() => {
                  setShowPasswordModal(false);
                  setPasswordForm({ oldPassword: '', newPassword: '', confirmPassword: '' });
                  setPasswordError(null);
                }} 
                className="px-4 py-2 border border-gray-300 rounded-md text-sm hover:bg-gray-50"
              >
                取消
              </button>
              <button 
                onClick={handleChangePassword} 
                className="px-4 py-2 bg-primary text-white rounded-md text-sm hover:bg-blue-600"
              >
                确认修改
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
    </div>
  );
};

export default PersonalCenter;
