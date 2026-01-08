import React, { useState, useEffect } from 'react';
import VideoCreation from './pages/VideoCreation';
import CourseLearning from './pages/CourseLearning';
import ExamCenter from './pages/ExamCenter';
import AIInteraction from './pages/AIInteraction';
import AdminCenter from './pages/AdminCenter';
import PersonalCenter from './pages/PersonalCenter';
import Login from './pages/Login';
import Register from './pages/Register';
import { Course, Exam, Question, ExamResult } from './types';
import { useAuth } from './src/context/AuthContext';
import { useNotification } from './src/context/NotificationContext';
import { courseApi, examApi, notificationApi } from './services/apiService';
import { generateAvatarUrl } from './src/utils/nameProcessor';

// Logo Asset
import logo from './src/logo.png';


type Tab = 'video-creation' | 'course-learning' | 'exam-center' | 'ai-interaction' | 'personal' | 'admin';


const App: React.FC = () => {
  const { user, isAuthenticated, logout } = useAuth();
  const { unreadCount, fetchUnreadCount } = useNotification();
  const [showLogin, setShowLogin] = useState<boolean>(true);
  const [currentTab, setCurrentTab] = useState<Tab>('video-creation');
  const [personalTab, setPersonalTab] = useState<'overview' | 'messages'>('overview');
  
  // Centralized State
  const [courses, setCourses] = useState<Course[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [examResults, setExamResults] = useState<ExamResult[]>([]); // 新增：用户考试结果
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Draft Editing State
  const [draftToEdit, setDraftToEdit] = useState<{ course: Course, exam?: Exam } | null>(null);

  // Fetch data from backend when component mounts and when authenticated state changes
  const fetchData = async () => {
    if (!isAuthenticated) return;
    
    try {
      setLoading(true);
      setError(null);
      
      // Fetch courses and exams in parallel using apiService
      const [coursesData, examsResponse] = await Promise.all([
        courseApi.getAllCourses(),
        examApi.getAllExams()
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
      const validTabs: Tab[] = ['course-learning', 'exam-center', 'ai-interaction', 'personal'];
      const firstValidTab = validTabs.find(tab => hasPermission(tab));
      if (firstValidTab) {
        setCurrentTab(firstValidTab);
      }
    }
  }, [isAuthenticated, currentTab, user?.role]);



  useEffect(() => {
    fetchUnreadCount();
    // 每30秒刷新一次未读消息数量
    const interval = setInterval(fetchUnreadCount, 30000);
    return () => clearInterval(interval);
  }, [isAuthenticated, fetchUnreadCount]);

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
      // Remove file object from request body - it's not a direct field in Course model
      if ('file' in courseDataToSave) {
        delete (courseDataToSave as any).file;
      }
      
      // 2. Save Course to backend
      let savedCourse;
      if (course.id && course.id.trim() !== '') {
        // Update existing course
        savedCourse = await courseApi.updateCourse(course.id, courseDataToSave);
      } else {
        // Create new course - remove id field from request body
        const { id, ...courseWithoutId } = courseDataToSave;
        savedCourse = await courseApi.createCourse(courseWithoutId);
      }
      
      // 2. Update Course List in state
      setCourses(prev => {
        const exists = prev.find(c => c.id === savedCourse.id);
        if (exists) {
          return prev.map(c => c.id === savedCourse.id ? savedCourse : c);
        } else {
          return [savedCourse, ...prev];
        }
      });

      // 3. Handle Exam
      if (exam) {
        // Add or Update Exam in backend
        let savedExam;
        
        // For new exams, ensure courseId is the real one from the saved course
        const examToSave = {
          ...exam,
          courseId: savedCourse.id // Use the real courseId from the saved course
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
    const associatedExam = exams.find(e => e.courseId === course.id);
    setDraftToEdit({ course, exam: associatedExam });
    setCurrentTab('video-creation');
  };

  // Delete Course
  const handleDeleteCourse = async (id: string) => {
    try {
      // First delete associated exam from backend to avoid foreign key constraint
      await examApi.deleteExamByCourse(id);
      
      // Then delete course from backend
      await courseApi.deleteCourse(id);
      
      // Update state
      setCourses(prev => prev.filter(c => c.id !== id));
      setExams(prev => prev.filter(e => e.courseId !== id));
    } catch (err) {
      console.error('Failed to delete course:', err);
      setError('Failed to delete course. Please try again.');
    }
  };

  // Check if user has permission to access a specific tab
  const hasPermission = (tab: Tab): boolean => {
    const userRole = user?.role;
    
    switch (tab) {
      case 'video-creation':
        // Only ENTERPRISE_ADMIN and ADMIN can access
        return userRole === 'ENTERPRISE_ADMIN' || userRole === 'ADMIN';
      case 'admin':
        // Only ENTERPRISE_ADMIN and ADMIN can access
        return userRole === 'ENTERPRISE_ADMIN' || userRole === 'ADMIN';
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
      case 'ai-interaction':
        return <AIInteraction />;
      case 'admin':
        return (
          <AdminCenter 
            courses={courses} 
            onUpdateCourse={(c) => handleSaveCourse(c)} 
            onDeleteCourse={handleDeleteCourse} 
            onEditDraft={handleEditDraft}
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
      <div className="min-h-screen bg-[#f0f2f5]">
        {showLogin ? (
          <Login onRegisterClick={handleRegisterClick} />
        ) : (
          <Register onLoginClick={handleLoginClick} />
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#f0f2f5]">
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
      <header className="bg-[#001529] text-white h-16 flex items-center justify-between px-6 shadow-md z-10 sticky top-0">
        <div className="flex items-center h-full">
          {/* Logo Area - Custom Implementation */}
          <div className="flex items-center gap-4 mr-12 cursor-pointer" onClick={() => {
            setCurrentTab('video-creation');
            refreshData();
          }}>
             <img 
               src={logo} 
               alt="前滩31" 
               style={{
                 height: '72px',
                 width: 'auto',
                 filter: 'brightness(0) invert(1)',
                 borderRadius: '8px'
               }}
             />
             <div className="w-px h-5 bg-gray-600 mx-1"></div>
             <span className="demo-logo">智能培训平台</span>
          </div>

          {/* Navigation Links */}
          <nav className="h-full flex space-x-1">
             {/* Course Creation - Only for ENTERPRISE_ADMIN and ADMIN */}
             {(user?.role === 'ENTERPRISE_ADMIN' || user?.role === 'ADMIN') && (
               <button 
                 onClick={() => {
                   setCurrentTab('video-creation');
                   refreshData();
                 }}
                 className={`h-full px-6 flex items-center gap-2 text-sm font-medium transition-colors border-b-2 
                 ${currentTab === 'video-creation' ? 'bg-[#1890ff] border-[#1890ff] text-white' : 'border-transparent text-gray-300 hover:text-white hover:bg-white/10'}`}
               >
                 <i className="fas fa-file-upload"></i> 课程制作
               </button>
             )}
             
             <button 
               onClick={() => {
                 setCurrentTab('course-learning');
                 refreshData();
               }}
               className={`h-full px-6 flex items-center gap-2 text-sm font-medium transition-colors border-b-2 
               ${currentTab === 'course-learning' ? 'bg-[#1890ff] border-[#1890ff] text-white' : 'border-transparent text-gray-300 hover:text-white hover:bg-white/10'}`}
             >
               <i className="fas fa-book-reader"></i> 课程学习
             </button>
             <button 
               onClick={() => {
                 setCurrentTab('exam-center');
                 refreshData();
               }}
               className={`h-full px-6 flex items-center gap-2 text-sm font-medium transition-colors border-b-2 
               ${currentTab === 'exam-center' ? 'bg-[#1890ff] border-[#1890ff] text-white' : 'border-transparent text-gray-300 hover:text-white hover:bg-white/10'}`}
             >
               <i className="fas fa-clipboard-check"></i> 考试中心
             </button>
             <button 
               onClick={() => {
                 setCurrentTab('ai-interaction');
                 refreshData();
               }}
               className={`h-full px-6 flex items-center gap-2 text-sm font-medium transition-colors border-b-2 
               ${currentTab === 'ai-interaction' ? 'bg-[#1890ff] border-[#1890ff] text-white' : 'border-transparent text-gray-300 hover:text-white hover:bg-white/10'}`}
             >
               <i className="fas fa-comments"></i> AI互动
             </button>
             
             {/* Admin Center - Only for ENTERPRISE_ADMIN and ADMIN */}
             {(user?.role === 'ENTERPRISE_ADMIN' || user?.role === 'ADMIN') && (
               <button 
                 onClick={() => {
                   setCurrentTab('admin');
                   refreshData();
                 }}
                 className={`h-full px-6 flex items-center gap-2 text-sm font-medium transition-colors border-b-2 
                 ${currentTab === 'admin' ? 'bg-[#1890ff] border-[#1890ff] text-white' : 'border-transparent text-gray-300 hover:text-white hover:bg-white/10'}`}
               >
                 <i className="fas fa-cogs"></i> 管理中心
               </button>
             )}
          </nav>
        </div>

        {/* User Profile / Right Nav */}
        <div className="flex items-center gap-4">
           <button 
             className="text-gray-300 hover:text-white relative"
             onClick={() => handlePersonalClick('messages')}
           >
             <i className="far fa-bell text-lg"></i>
             {unreadCount > 0 && (
               <span className="absolute -top-0.5 -right-0.5 bg-red-500 text-white text-[10px] font-bold rounded-full min-w-[14px] h-4 flex items-center justify-center px-1">
                 {unreadCount > 99 ? '99+' : unreadCount}
               </span>
             )}
           </button>
           <div 
             className="flex items-center gap-2 cursor-pointer hover:bg-white/10 px-2 py-1 rounded transition-colors" 
             onClick={() => handlePersonalClick('overview')}
           >
             <img src={user?.avatar || generateAvatarUrl(user?.name || '')} alt="User" className="w-8 h-8 rounded-full border border-gray-500" />
             <span className="text-sm text-gray-200">个人中心</span>
           </div>
           <button 
             onClick={logout}
             className="text-gray-300 hover:text-white px-2 py-1 rounded transition-colors"
             title="退出登录"
           >
             <i className="fas fa-sign-out-alt"></i>
           </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 p-6 overflow-hidden max-w-[1920px] mx-auto w-full">
        <div className="h-full w-full">
            {renderContent()}
        </div>
      </main>

      {/* Footer */}
      <footer className="text-center py-4 text-xs text-gray-400 bg-[#f0f2f5]">
         前滩31智能培训平台 ©2025 Created by 上海电信
      </footer>
    </div>
  );
};

export default App;