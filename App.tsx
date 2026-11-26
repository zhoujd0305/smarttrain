import React, { useState, useEffect, useRef } from 'react';
import VideoCreation from './pages/VideoCreation';
import CourseLearning from './pages/CourseLearning';
import ExamCenter from './pages/ExamCenter';
// import AIInteraction from './pages/AIInteraction'; // REMOVED - replaced by KnowledgeStack Widget
import AdminCenter from './pages/AdminCenter';
import PersonalCenter from './pages/PersonalCenter';
// import MyTasks from './pages/MyTasks'; // HIDDEN
import CommunicationCenter from './pages/CommunicationCenter';
import GrowthCenter from './src/pages/GrowthCenter/GrowthCenter';
import Login from './pages/Login';
import Register from './pages/Register';
import DraftCourseEditModal from './src/components/DraftCourseEditModal';
import GlobalTaskLayer from './src/components/GlobalTaskLayer';
import { Course, Exam, Question, ExamResult } from './types';
import { useAuth } from './src/context/AuthContext';
import { useNotification } from './src/context/NotificationContext';
import { courseApi, examApi, notificationApi, tagApi, clearRequestCache } from './services/apiService';
import { generateAvatarUrl } from './src/utils/nameProcessor';

// Logo Asset
import logo from './src/logo.png';


type Tab = 'video-creation' | 'course-learning' | 'exam-center' | 'communication' | 'growth' | 'personal' | 'admin'; // 'my-tasks' HIDDEN, 'notification-manage' 已改为弹窗模式


const App: React.FC = () => {
  const { user, isAuthenticated, logout } = useAuth();
  const { hasUnread, unreadCount, fetchUnreadCount, showNotification } = useNotification();
  const [showLogin, setShowLogin] = useState<boolean>(true);
  const [currentTab, setCurrentTab] = useState<Tab>('course-learning');
  const [personalTab, setPersonalTab] = useState<'overview' | 'messages'>('overview');

  // 移动端导航抽屉和头像下拉菜单状态
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const userDropdownRef = useRef<HTMLDivElement>(null);

  // 登录后系统公告弹窗状态
  const [announcementModalOpen, setAnnouncementModalOpen] = useState(false);
  const [unreadAnnouncements, setUnreadAnnouncements] = useState<any[]>([]);
  const [acknowledgingAnnouncements, setAcknowledgingAnnouncements] = useState(false);
  const hasCheckedAnnouncementsRef = useRef(false);

  // 从 URL 参数读取初始标签页
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const tabParam = urlParams.get('tab') as Tab;
    if (tabParam && ['personal'].includes(tabParam)) {
      setCurrentTab(tabParam);
      // 清除 URL 参数
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  // 点击外部关闭头像下拉菜单
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (userDropdownRef.current && !userDropdownRef.current.contains(event.target as Node)) {
        setUserDropdownOpen(false);
      }
    };
    if (userDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [userDropdownOpen]);

  // 移动端菜单打开时禁止背景滚动
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileMenuOpen]);
  
  // Centralized State
  const [courses, setCourses] = useState<Course[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [examResults, setExamResults] = useState<ExamResult[]>([]); // 新增：用户考试结果
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Draft Editing State
  const [draftToEdit, setDraftToEdit] = useState<{ course: Course, exam?: Exam } | null>(null);
  // Modal State for Draft Course Editing
  const [isDraftEditModalOpen, setIsDraftEditModalOpen] = useState<boolean>(false);

  // Fetch data from backend when component mounts and when authenticated state changes
  const fetchData = async () => {
    if (!isAuthenticated) return;
    
    try {
      setLoading(true);
      setError(null);
      
      // Fetch courses and exams in parallel using apiService
      // Use forceRefresh: true to bypass cache and get fresh data
      const [coursesData, examsResponse] = await Promise.all([
        courseApi.getAllCourses(undefined, true),
        examApi.getAllExams({} as any, 1, 100, true)
      ]);
      
      setCourses(coursesData);
      // Combine pending and history exams into a single array for backwards compatibility
      const allExams = [...(examsResponse.pendingExams || []), ...(examsResponse.historyExams || [])];
      setExams(allExams);
    } catch (err) {
      console.error('Failed to fetch data:', err);
      setError('Failed to load data from server. Please refresh the page.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchData();
    }
  }, [isAuthenticated]);

  // Refresh data when navigating between tabs
  const refreshData = async () => {
    // Clear any draft editing state
    setDraftToEdit(null);
    // Refresh main data
    await fetchData();
    // Refresh unread notification count
    await fetchUnreadCount();
  };

  // Redirect to a valid tab if user doesn't have permission for current tab
  useEffect(() => {
    if (isAuthenticated && !hasPermission(currentTab)) {
      // Find the first tab that user has permission to access
      const validTabs: Tab[] = ['course-learning', 'exam-center', 'personal'];
      const firstValidTab = validTabs.find(tab => hasPermission(tab));
      if (firstValidTab) {
        setCurrentTab(firstValidTab);
      }
    }
  }, [isAuthenticated, currentTab, user?.role]);



  // 当认证状态变化时，立即刷新未读消息数
  // NotificationContext 内部已经实现了轮询机制，这里只需要在认证状态变化时触发一次
  useEffect(() => {
    if (isAuthenticated) {
      fetchUnreadCount();
    }
  }, [isAuthenticated, fetchUnreadCount]);

  // 登录后检测未读系统公告
  useEffect(() => {
    if (isAuthenticated &&
        sessionStorage.getItem('justLoggedIn') === 'true' &&
        !hasCheckedAnnouncementsRef.current) {

      hasCheckedAnnouncementsRef.current = true;
      sessionStorage.removeItem('justLoggedIn');

      const fetchUnreadAnnouncements = async () => {
        try {
          const data = await notificationApi.getNotifications(1, 50, 'announcement', true, true);
          if (data.notifications && data.notifications.length > 0) {
            setUnreadAnnouncements(data.notifications);
            setAnnouncementModalOpen(true);
          }
        } catch (err) {
          console.error('Failed to fetch unread announcements:', err);
        }
      };

      fetchUnreadAnnouncements();
    }
  }, [isAuthenticated]);

  // 确认已读所有公告
  const handleAcknowledgeAnnouncements = async () => {
    try {
      setAcknowledgingAnnouncements(true);
      await notificationApi.markAllAsRead('announcement');
      setAnnouncementModalOpen(false);
      setUnreadAnnouncements([]);
      await fetchUnreadCount();
    } catch (err) {
      console.error('Failed to acknowledge announcements:', err);
      alert('标记已读失败，请稍后重试');
    } finally {
      setAcknowledgingAnnouncements(false);
    }
  };

  // Switch between login and register pages
  const handleRegisterClick = () => {
    setShowLogin(false);
  };

  const handleLoginClick = () => {
    setShowLogin(true);
  };

  const handlePersonalClick = (tab: 'overview' | 'messages' = 'overview') => {
    setCurrentTab('personal');
    setPersonalTab(tab);
    refreshData();
  };

  // Create or Update Course (and optionally its exam)
  // If exam is passed as null, it means it should be deleted (e.g. user unchecked "Include Exam")
  const handleSaveCourse = async (course: Course, exam?: Exam | null) => {
    try {
      setError(null);
      
      // 1. Prepare course data for backend - remove file object and other non-persistent fields
      let courseDataToSave = { ...course };
      // Get isDownloadable directly from course object (it's no longer nested in file object)
      let isDownloadable: boolean | undefined = courseDataToSave.isDownloadable;
      // Remove file object from request body if it exists - it's not a direct field in Course model
      if ('file' in courseDataToSave) {
        delete (courseDataToSave as any).file;
      }
      // Ensure isDownloadable is properly set
      (courseDataToSave as any).isDownloadable = isDownloadable;
      // Remove files array from request body if it exists
      if ('files' in courseDataToSave) {
        delete (courseDataToSave as any).files;
      }
      
      // 2. Save Course to backend
      const isNewCourse = !course.id || course.id.trim() === '';
      let savedCourse;
      if (!isNewCourse) {
        // Update existing course
        savedCourse = await courseApi.updateCourse(course.id, courseDataToSave);
      } else {
        // Create new course - remove id field from request body
        const { id, ...courseWithoutId } = courseDataToSave;
        savedCourse = await courseApi.createCourse(courseWithoutId);
      }

      // Some endpoints wrap the course in { message, course }; normalise here.
      const savedCourseRecord = savedCourse?.id ? savedCourse : (savedCourse?.course || savedCourse);
      const savedCourseId = savedCourseRecord?.id;

      // The backend course endpoints ignore the `tags` field, so tags must be
      // persisted separately. Doing it here (instead of on every tag click)
      // keeps the tag list consistent with the form's save/cancel semantics
      // and avoids concurrent "delete then re-create" requests.
      if (savedCourseId && Array.isArray(course.tags)) {
        const tagIds = [...new Set(course.tags.map(tag => tag.id).filter(Boolean))];
        try {
          await tagApi.setCourseTags(savedCourseId, tagIds);
          clearRequestCache('/tags');
        } catch (tagError) {
          console.error('Failed to save course tags:', tagError);
          showNotification('课程已保存，但标签保存失败，请重新进入编辑设置标签', 'error');
        }
      }

      // 2. Update Course List in state
      setCourses(prev => {
        const exists = prev.find(c => c.id === savedCourseId);
        if (exists) {
          return prev.map(c => c.id === savedCourseId ? savedCourseRecord : c);
        } else {
          return [savedCourseRecord, ...prev];
        }
      });

      // 3. Clear course-related cache and refresh data to ensure all components get latest data
      clearRequestCache('/courses');
      // Force refresh courses from backend to ensure thumbnail and other updates are reflected
      const refreshedCourses = await courseApi.getAllCourses({}, true);
      if (refreshedCourses && Array.isArray(refreshedCourses.courses)) {
        setCourses(refreshedCourses.courses);
      } else if (refreshedCourses && Array.isArray(refreshedCourses.data)) {
        setCourses(refreshedCourses.data);
      } else if (Array.isArray(refreshedCourses)) {
        setCourses(refreshedCourses);
      }

      // 4. Handle Exam
      if (exam) {
        // Add or Update Exam in backend
        let savedExam;
        
        // For new exams, ensure courseId is the real one from the saved course
        const examToSave = {
          ...exam,
          courseId: savedCourseId // Use the real courseId from the saved course
        };
        
        if (exam.id && exam.id.trim() !== '') {
          // Update existing exam
          savedExam = await examApi.updateExam(exam.id, examToSave);
        } else {
          // Create new exam - remove id field from request body
          const { id, ...examWithoutId } = examToSave;
          savedExam = await examApi.createExam(examWithoutId);
        }
        
        // Update Exam List in state by refetching all exams from backend to ensure dynamic status is correct
        const updatedExams = await examApi.getAllExams();
        // Combine pending and history exams into a single array for backwards compatibility
        const allExams = [...(updatedExams.pendingExams || []), ...(updatedExams.historyExams || [])];
        setExams(allExams);
      } else if (exam === null && savedCourse.id) {
        // Explicit deletion of exam for this course
        await examApi.deleteExamByCourse(savedCourse.id);
        
        // Update Exam List in state by refetching all exams from backend to ensure dynamic status is correct
        const updatedExams = await examApi.getAllExams();
        // Combine pending and history exams into a single array for backwards compatibility
        const allExams = [...(updatedExams.pendingExams || []), ...(updatedExams.historyExams || [])];
        setExams(allExams);
      }

      // 4. Clear editing state
      setDraftToEdit(null);
    } catch (err) {
      console.error('Failed to save course:', err);
      setError('Failed to save course. Please try again.');
    }
  };

  // When a user completes an exam
  const handleExamComplete = async (examId: string, score: number) => {
    try {
      // 重新从后端获取最新的考试数据，确保状态正确
      // 由于后端已经修改为使用 ExamResult 存储用户成绩，
      // 这里不再直接更新考试模板，而是从后端重新获取数据
      const updatedExamsResponse = await examApi.getAllExams();
      // Combine pending and history exams into a single array for backwards compatibility
      const updatedExams = [...(updatedExamsResponse.pendingExams || []), ...(updatedExamsResponse.historyExams || [])];
      setExams(updatedExams);
    } catch (err) {
      console.error('Failed to update exams:', err);
      setError('Failed to update exams. Please try again.');
    }
  };

  // Handle Edit Request from Admin Center
  const handleEditDraft = (course: Course) => {
    // Always allow editing draft courses, regardless of whether they have resources
    // The DraftCourseEditModal component will handle the resource upload workflow
    const associatedExam = exams.find(e => e.courseId === course.id);
    setDraftToEdit({ course, exam: associatedExam });
    setIsDraftEditModalOpen(true);
  };

  // Delete Single Course
  const handleDeleteCourse = async (id: string) => {
    try {
      // The backend deletes associated exams/questions/results inside the same
      // transaction, so no pre-delete call is needed here (it only added latency).
      await courseApi.deleteCourse(id);

      // Update state
      setCourses(prev => prev.filter(c => c.id !== id));
      setExams(prev => prev.filter(e => e.courseId !== id));

      // Tag usage counts changed on the server.
      clearRequestCache('/tags');
    } catch (err) {
      console.error('Failed to delete course:', err);
      // Rethrow so AdminCenter can show the failure instead of a false success.
      throw err;
    }
  };

  // Delete Multiple Courses
  const handleDeleteCoursesBulk = async (ids: string[]) => {
    try {
      // Use the bulk delete API endpoint
      await courseApi.deleteCoursesBulk(ids);
      
      // Update state by refetching all courses and exams
      // This ensures the state is in sync with the backend
      await fetchData();
      clearRequestCache('/tags');
    } catch (err) {
      console.error('Failed to delete courses:', err);
      // Rethrow so AdminCenter can show the failure instead of a false success.
      throw err;
    }
  };

  // Check if user has permission to access a specific tab
  const hasPermission = (tab: Tab): boolean => {
    const userRole = user?.role;
    const userId = user?.id;
    
    switch (tab) {
      case 'video-creation':
        // Allow ADMIN, ENTERPRISE_ADMIN, and course owners to access
        // Course owners can edit their own courses through handleEditDraft
        return userRole === 'ENTERPRISE_ADMIN' || userRole === 'ADMIN' || !!draftToEdit?.course;
      case 'admin':
        // All roles can access admin center, but tabs inside are controlled
        return true;
      case 'communication':
        // All roles can access these tabs
        return true;
      default:
        // All roles can access other tabs
        return true;
    }
  };

  // Render no permission message
  const renderNoPermission = () => {
    return (
      <div className="flex flex-col items-center justify-center h-full text-gray-500">
        <i className="fas fa-lock text-6xl mb-4 text-gray-300"></i>
        <p className="text-lg font-medium mb-2">暂无权限访问</p>
        <p className="text-sm">如需使用请联系管理员开通</p>
      </div>
    );
  };

  const renderContent = () => {
    if (loading) {
      return (
        <div className="flex items-center justify-center h-full text-gray-400">
          <p className="text-xl">加载中...</p>
        </div>
      );
    }
    
    if (error) {
      return (
        <div className="flex items-center justify-center h-full text-red-500">
          <p className="text-xl">{error}</p>
        </div>
      );
    }

    // Check permission before rendering content
    if (!hasPermission(currentTab)) {
      return renderNoPermission();
    }
    
    switch (currentTab) {
      case 'video-creation':
        return (
          <VideoCreation 
            onSave={handleSaveCourse} 
            initialData={draftToEdit?.course}
            initialExam={draftToEdit?.exam}
          />
        );
      case 'course-learning':
        // Only show published courses to learners
        return <CourseLearning courses={courses} />;
      case 'exam-center':
        return <ExamCenter onExamComplete={handleExamComplete} />;

      // case 'my-tasks':
      //   return <MyTasks />;
      case 'communication':
        return <CommunicationCenter />;
      case 'growth':
        return <GrowthCenter />;
      case 'admin':
        return (
          <AdminCenter
            courses={courses}
            onUpdateCourse={(c) => handleSaveCourse(c)}
            onDeleteCourse={handleDeleteCourse}
            onDeleteCoursesBulk={handleDeleteCoursesBulk}
            onEditDraft={handleEditDraft}
            onNavigate={(tab) => setCurrentTab(tab as Tab)}
          />
        );
      case 'personal':
        return <PersonalCenter initialTab={personalTab} onUnreadCountChange={fetchUnreadCount} />;
      default:
        return (
          <div className="flex items-center justify-center h-full text-gray-400">
            <p className="text-xl">模块开发中...</p>
          </div>
        );
    }
  };

  // If not authenticated, show login or register page
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen" style={{ backgroundColor: '#fdf8f8' }}>
        {showLogin ? (
          <Login onRegisterClick={handleRegisterClick} />
        ) : (
          <Register onLoginClick={handleLoginClick} />
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: '#fdf8f8' }}>
        {/* Draft Course Edit Modal */}
        {draftToEdit && (
          <DraftCourseEditModal
            isOpen={isDraftEditModalOpen}
            onClose={() => {
              setIsDraftEditModalOpen(false);
              setDraftToEdit(null);
            }}
            onSave={handleSaveCourse}
            initialData={draftToEdit.course}
            initialExam={draftToEdit.exam}
          />
        )}
        {/* CSS Styles for Logo */}
        <style>{`
          .demo-logo {
            color: white;
            font-size: 20px;
            font-weight: 600;
            letter-spacing: -0.5px;
          }
        `}</style>
        {/* Top Header */}
        <header
          className="h-16 flex items-center justify-between px-4 md:px-6 z-50 sticky top-0"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.92)',
            backdropFilter: 'blur(20px)',
            boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)',
            borderBottom: '1px solid rgba(196, 30, 58, 0.05)'
          }}
        >
          <div className="flex items-center h-full min-w-0">
            {/* Mobile Hamburger Button */}
            <button
              className="flex md:hidden items-center justify-center w-10 h-10 rounded-lg mr-2 transition-colors hover:bg-[rgba(196,30,58,0.04)]"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="打开导航菜单"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" style={{ color: '#5c4033' }} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>

            {/* Logo Area - Custom Implementation */}
            <div className="flex items-center gap-2 md:gap-4 mr-4 md:mr-8 lg:mr-12 cursor-pointer" onClick={() => {
              setCurrentTab('course-learning');
              refreshData();
            }}>
               <img
                 src={logo}
                 alt="前滩31"
                 className="h-10 md:h-12 w-auto"
                 style={{ borderRadius: '8px' }}
               />
               <div className="hidden lg:block w-px h-5 mx-1" style={{ backgroundColor: 'rgba(196, 30, 58, 0.2)' }}></div>
               <span className="hidden lg:inline text-lg md:text-xl lg:text-2xl font-bold whitespace-nowrap" style={{ color: '#2d1810', letterSpacing: '-0.5px', fontFamily: 'Georgia, Cambria, "Times New Roman", Times, serif' }}>智能培训平台</span>
            </div>

            {/* Navigation Links - Desktop Only */}
            <nav className="hidden md:flex h-full space-x-1 overflow-x-auto min-w-0">
               <button 
                 onClick={() => {
                   setCurrentTab('course-learning');
                   refreshData();
                 }}
                 className={`h-full px-3 md:px-4 lg:px-5 xl:px-6 flex items-center gap-2 whitespace-nowrap flex-shrink-0 text-sm font-medium transition-all border-b-2 relative overflow-hidden
                 ${currentTab === 'course-learning' ? 'text-[#c41e3a]' : 'border-transparent text-[#8b6b6b] hover:text-[#c41e3a] hover:bg-[rgba(196,30,58,0.04)]'}`}
                 style={{ borderColor: currentTab === 'course-learning' ? '#c41e3a' : 'transparent' }}
               >
                 <i className="fas fa-book-reader"></i> <span className="hidden lg:inline">课程学习</span>
               </button>
               <button 
                 onClick={() => {
                   setCurrentTab('exam-center');
                   refreshData();
                 }}
                 className={`h-full px-3 md:px-4 lg:px-5 xl:px-6 flex items-center gap-2 whitespace-nowrap flex-shrink-0 text-sm font-medium transition-all border-b-2 relative overflow-hidden
                 ${currentTab === 'exam-center' ? 'text-[#c41e3a]' : 'border-transparent text-[#8b6b6b] hover:text-[#c41e3a] hover:bg-[rgba(196,30,58,0.04)]'}`}
                 style={{ borderColor: currentTab === 'exam-center' ? '#c41e3a' : 'transparent' }}
               >
                 <i className="fas fa-clipboard-check"></i> <span className="hidden lg:inline">考试中心</span>
               </button>

               
               {/* My Tasks - All roles - HIDDEN */}
              {/* <button 
                onClick={() => {
                  setCurrentTab('my-tasks');
                  refreshData();
                }}
                className={`h-full px-3 md:px-4 lg:px-5 xl:px-6 flex items-center gap-2 whitespace-nowrap flex-shrink-0 text-sm font-medium transition-all border-b-2 relative overflow-hidden
                ${currentTab === 'my-tasks' ? 'text-[#c41e3a]' : 'border-transparent text-[#8b6b6b] hover:text-[#c41e3a] hover:bg-[rgba(196,30,58,0.04)]'}`}
                style={{ borderColor: currentTab === 'my-tasks' ? '#c41e3a' : 'transparent' }}
              >
                <i className="fas fa-tasks"></i> 我的任务
              </button> */}
              
              {/* Communication Center - All roles */}
              <button 
                onClick={() => {
                  setCurrentTab('communication');
                  refreshData();
                }}
                className={`h-full px-3 md:px-4 lg:px-5 xl:px-6 flex items-center gap-2 whitespace-nowrap flex-shrink-0 text-sm font-medium transition-all border-b-2 relative overflow-hidden
                ${currentTab === 'communication' ? 'text-[#c41e3a]' : 'border-transparent text-[#8b6b6b] hover:text-[#c41e3a] hover:bg-[rgba(196,30,58,0.04)]'}`}
                style={{ borderColor: currentTab === 'communication' ? '#c41e3a' : 'transparent' }}
              >
                <i className="fas fa-comments"></i> <span className="hidden lg:inline">交流中心</span>
              </button>
              
              {/* Growth Center - All roles */}
              <button 
                onClick={() => {
                  setCurrentTab('growth');
                  refreshData();
                }}
                className={`h-full px-3 md:px-4 lg:px-5 xl:px-6 flex items-center gap-2 whitespace-nowrap flex-shrink-0 text-sm font-medium transition-all border-b-2 relative overflow-hidden
                ${currentTab === 'growth' ? 'text-[#c41e3a]' : 'border-transparent text-[#8b6b6b] hover:text-[#c41e3a] hover:bg-[rgba(196,30,58,0.04)]'}`}
                style={{ borderColor: currentTab === 'growth' ? '#c41e3a' : 'transparent' }}
              >
                <i className="fas fa-trophy"></i> <span className="hidden lg:inline">成长中心</span>
              </button>
              
              {/* Admin Center - All roles can access, but tabs inside are controlled */}
              <button 
                onClick={() => {
                  setCurrentTab('admin');
                  refreshData();
                }}
                className={`h-full px-3 md:px-4 lg:px-5 xl:px-6 flex items-center gap-2 whitespace-nowrap flex-shrink-0 text-sm font-medium transition-all border-b-2 relative overflow-hidden
                ${currentTab === 'admin' ? 'text-[#c41e3a]' : 'border-transparent text-[#8b6b6b] hover:text-[#c41e3a] hover:bg-[rgba(196,30,58,0.04)]'}`}
                style={{ borderColor: currentTab === 'admin' ? '#c41e3a' : 'transparent' }}
              >
                <i className="fas fa-cogs"></i> <span className="hidden lg:inline">管理中心</span>
              </button>
            </nav>
          </div>

          {/* User Profile / Right Nav */}
          <div className="flex items-center gap-2 md:gap-4 flex-shrink-0">
             <button
               className="relative transition-colors hover:text-[#c41e3a] w-10 h-10 flex items-center justify-center rounded-lg hover:bg-[rgba(196,30,58,0.04)]"
               style={{ color: '#8b6b6b' }}
               onClick={() => handlePersonalClick('messages')}
             >
               <i className="far fa-bell text-lg"></i>
               {unreadCount > 0 && (
                 <span className="absolute -top-1 -right-1 text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center animate-pulse" style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}>
                   {unreadCount > 99 ? '99+' : unreadCount}
                 </span>
               )}
             </button>
             {/* Desktop: click to navigate; Mobile: click to open dropdown */}
             <div className="relative" ref={userDropdownRef}>
               <div
                 className="flex items-center gap-2 cursor-pointer px-2 md:px-3 py-1.5 rounded-full transition-all hover:shadow-sm"
                 style={{ backgroundColor: '#f5eded' }}
                 onClick={() => {
                   if (window.innerWidth < 768) {
                     setUserDropdownOpen(!userDropdownOpen);
                   } else {
                     handlePersonalClick('overview');
                   }
                 }}
               >
                 <img src={user?.avatar || generateAvatarUrl(user?.name || '')} alt="User" className="w-8 h-8 rounded-full" style={{ border: '2px solid rgba(196, 30, 58, 0.1)' }} />
                 <span className="hidden lg:inline text-sm" style={{ color: '#5c4033' }}>个人中心</span>
               </div>
               {/* Mobile user dropdown */}
               {userDropdownOpen && (
                 <div className="md:hidden absolute right-0 mt-2 w-40 bg-white rounded-xl shadow-xl border z-[60]" style={{ borderColor: 'rgba(196, 30, 58, 0.1)' }}>
                   <button
                     onClick={() => { handlePersonalClick('overview'); setUserDropdownOpen(false); }}
                     className="w-full text-left px-4 py-3 text-sm rounded-t-xl hover:bg-[rgba(196,30,58,0.04)] transition-colors flex items-center gap-2"
                     style={{ color: '#5c4033' }}
                   >
                     <i className="fas fa-user"></i> 个人中心
                   </button>
                   <button
                     onClick={() => { handlePersonalClick('messages'); setUserDropdownOpen(false); }}
                     className="w-full text-left px-4 py-3 text-sm hover:bg-[rgba(196,30,58,0.04)] transition-colors flex items-center gap-2"
                     style={{ color: '#5c4033' }}
                   >
                     <i className="fas fa-bell"></i> 消息中心
                   </button>
                   <div className="mx-3 border-t" style={{ borderColor: 'rgba(196, 30, 58, 0.08)' }}></div>
                   <button
                     onClick={() => { logout(); setUserDropdownOpen(false); }}
                     className="w-full text-left px-4 py-3 text-sm rounded-b-xl hover:bg-[rgba(196,30,58,0.04)] transition-colors flex items-center gap-2"
                     style={{ color: '#8b6b6b' }}
                   >
                     <i className="fas fa-sign-out-alt"></i> 退出登录
                   </button>
                 </div>
               )}
             </div>
             <button
               onClick={logout}
               className="hidden lg:inline-flex px-2 py-1 rounded transition-colors hover:text-[#c41e3a]"
               style={{ color: '#8b6b6b' }}
               title="退出登录"
             >
               <i className="fas fa-sign-out-alt"></i>
             </button>
          </div>
        </header>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-[55] bg-black/50 transition-opacity"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}
        <div
          className={`fixed inset-y-0 left-0 z-[60] w-[280px] bg-white shadow-2xl transform transition-transform duration-300 ${
            mobileMenuOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
          }`}
        >
          <div className="flex items-center justify-between p-4 border-b" style={{ borderColor: 'rgba(196, 30, 58, 0.1)', height: '64px' }}>
            <span className="text-lg font-bold" style={{ color: '#2d1810', fontFamily: 'Georgia, Cambria, "Times New Roman", Times, serif' }}>菜单</span>
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="w-10 h-10 flex items-center justify-center rounded-lg hover:bg-[rgba(196,30,58,0.04)] transition-colors"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" style={{ color: '#5c4033' }} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <nav className="flex flex-col py-2">
            {[
              { tab: 'course-learning' as Tab, icon: 'fa-book-reader', label: '课程学习' },
              { tab: 'exam-center' as Tab, icon: 'fa-clipboard-check', label: '考试中心' },
              { tab: 'communication' as Tab, icon: 'fa-comments', label: '交流中心' },
              { tab: 'growth' as Tab, icon: 'fa-trophy', label: '成长中心' },
              { tab: 'admin' as Tab, icon: 'fa-cogs', label: '管理中心' },
            ].map(item => (
              <button
                key={item.tab}
                onClick={() => {
                  setCurrentTab(item.tab);
                  setMobileMenuOpen(false);
                  refreshData();
                }}
                className={`flex items-center gap-4 px-6 py-4 text-sm font-medium transition-colors text-left ${currentTab === item.tab ? 'bg-[rgba(196,30,58,0.04)]' : 'hover:bg-gray-50'}`}
                style={currentTab === item.tab ? { color: '#c41e3a', borderLeft: '4px solid #c41e3a' } : { color: '#5c4033', borderLeft: '4px solid transparent' }}
              >
                <i className={`fas ${item.icon} w-5 text-center`}></i>
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        {/* Main Content Area */}
        <main className="flex-1 p-3 sm:p-4 md:p-6 overflow-auto max-w-[1920px] mx-auto w-full">
          <div className="h-full w-full">
              {renderContent()}
          </div>
        </main>

        {/* Footer */}
        <footer className="text-center py-4 text-xs" style={{ color: '#8b6b6b', backgroundColor: '#fdf8f8' }}>
           前滩31智能培训平台 ©2026 
        </footer>
        
        {/* Global Task Layer for Task Monitors */}
        <GlobalTaskLayer />

        {/* 登录后系统公告弹窗 */}
        {announcementModalOpen && unreadAnnouncements.length > 0 && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4"
            style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
          >
            <div className="bg-white rounded-2xl w-full max-w-xl max-h-[85vh] flex flex-col shadow-2xl">
              {/* 头部 */}
              <div className="flex items-center justify-between p-5 border-b border-gray-100 shrink-0">
                <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                  <i className="fas fa-bullhorn text-orange-500"></i>
                  系统公告（{unreadAnnouncements.length}条未读）
                </h3>
              </div>

              {/* 公告列表 */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {unreadAnnouncements.map((ann) => (
                  <div
                    key={ann.id}
                    className="bg-orange-50/50 rounded-xl p-4 border border-orange-100"
                  >
                    <h4 className="text-sm font-bold text-gray-900 mb-2">
                      {ann.title}
                    </h4>
                    <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">
                      {ann.content}
                    </p>
                    <p className="text-xs text-gray-400 mt-2">{ann.timestamp}</p>
                  </div>
                ))}
              </div>

              {/* 底部按钮 */}
              <div className="p-4 border-t border-gray-100 shrink-0">
                <button
                  onClick={handleAcknowledgeAnnouncements}
                  disabled={acknowledgingAnnouncements}
                  className={`w-full py-2.5 rounded-lg font-medium transition-colors text-white ${
                    acknowledgingAnnouncements
                      ? 'bg-gray-400 cursor-not-allowed'
                      : 'bg-[#c41e3a] hover:bg-[#a31830]'
                  }`}
                >
                  {acknowledgingAnnouncements ? (
                    <span className="flex items-center justify-center gap-2">
                      <i className="fas fa-spinner fa-spin"></i>
                      处理中...
                    </span>
                  ) : (
                    '我知道了'
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
    </div>
  );
};

export default App;