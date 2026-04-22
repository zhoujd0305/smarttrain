
import React, { useState, useEffect } from 'react';
import { Course, Exam, Question, UserProfile, UserRole, ExamResult } from '../types';
import { userApi, examApi, courseApi } from '../services/apiService';
import { useAuth } from '../src/context/AuthContext';

const DEPARTMENTS = ['All', '财务部', '场地运营部', '多元化经营部', '副总经理室', '人事行政部', '市场部', '文娱商务活动部', '舞台技术部', '香港', '雅辰-总经理室', '演艺节目部', '业务发展及合约部', '资产管理部', '资产管理部-工程', '总经理室'];

interface AdminCenterProps {
  courses: Course[];
  onUpdateCourse: (course: Course) => void;
  onDeleteCourse: (id: string) => void;
  onEditDraft?: (course: Course) => void;
}

const AdminCenter: React.FC<AdminCenterProps> = ({ courses, onUpdateCourse, onDeleteCourse, onEditDraft }) => {
  // --- Exam Data State ---
  const [exams, setExams] = useState<Exam[]>([]);
  const [isLoadingExams, setIsLoadingExams] = useState(false);
  const [examError, setExamError] = useState<string | null>(null);
  // --- Auth ---
  const { user: currentUser } = useAuth();
  
  // --- State ---
  const [activeTab, setActiveTab] = useState<'courses' | 'users' | 'exams'>('courses');
  // Exam Management State
  const [examSearchTerm, setExamSearchTerm] = useState('');
  const [examFilterDept, setExamFilterDept] = useState('All');
  const [examFilterStatus, setExamFilterStatus] = useState<'All' | 'draft' | 'pending' | 'completed' | 'failed'>('All');
  const [selectedExam, setSelectedExam] = useState<Exam | null>(null);
  const [showExamDetails, setShowExamDetails] = useState(false);
  const [examQuestions, setExamQuestions] = useState<Question[]>([]);
  const [examParticipants, setExamParticipants] = useState<any[]>([]);
  const [pendingParticipants, setPendingParticipants] = useState<any[]>([]);
  const [examStatistics, setExamStatistics] = useState<any>(null);
  const [isLoadingExamDetails, setIsLoadingExamDetails] = useState(false);
  const [isResettingAttempt, setIsResettingAttempt] = useState(false);
  const [participantTab, setParticipantTab] = useState<'completed' | 'pending'>('completed');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Partial<Course> | null>(null);
  const [filterDept, setFilterDept] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'published' | 'expired'>('all');
  // Course Details State
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [showCourseDetails, setShowCourseDetails] = useState(false);
  const [isLoadingCourseDetails, setIsLoadingCourseDetails] = useState(false);
  const [courseStatistics, setCourseStatistics] = useState<any>(null);
  const [courseParticipants, setCourseParticipants] = useState<any[]>([]);
  const [courseParticipantsTotal, setCourseParticipantsTotal] = useState(0);
  const [courseFilterDept, setCourseFilterDept] = useState('All');
  const [refreshIntervalId, setRefreshIntervalId] = useState<NodeJS.Timeout | null>(null);
  // State for editing course duration
  const [editingDuration, setEditingDuration] = useState(false);
  const [editingDurationValue, setEditingDurationValue] = useState<number>(0);
  const [durationSaveMessage, setDurationSaveMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // --- User State ---
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userFilterDept, setUserFilterDept] = useState('All');
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [userFilterRole, setUserFilterRole] = useState<'All' | 'ENTERPRISE_ADMIN' | 'ADMIN' | 'EMPLOYEE'>('All');
  const [userFilterStatus, setUserFilterStatus] = useState<'All' | 'active' | 'suspended'>('All');
  // User Pagination State
  const [userPage, setUserPage] = useState(1);
  const [userLimit] = useState(10);
  const [userTotal, setUserTotal] = useState(0);
  // OA Sync State
  const [isSyncing, setIsSyncing] = useState(false);
  const [showSyncResults, setShowSyncResults] = useState(false);
  const [syncResults, setSyncResults] = useState({
    createdCount: 0,
    updatedCount: 0,
    deactivatedCount: 0,
    skippedCount: 0,
    totalProcessed: 0
  });
  // Exam Pagination State
  const [examPage, setExamPage] = useState(1);
  const [examLimit] = useState(10);
  const [examTotal, setExamTotal] = useState(0);
  
  // Course Pagination State
  const [coursePage, setCoursePage] = useState(1);
  const [courseLimit] = useState(10);
  
  // Extend Deadline Modal State
  const [showExtendDeadlineModal, setShowExtendDeadlineModal] = useState(false);
  const [examToExtend, setExamToExtend] = useState<string | null>(null);
  const [newDeadline, setNewDeadline] = useState('');
  
  // Publish Course Modal State
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [courseToPublish, setCourseToPublish] = useState<Course | null>(null);
  const [newExpiryDate, setNewExpiryDate] = useState('');
  
  // Helper function to format date for datetime-local input
  const formatDateForInput = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  };
  
  // Helper function to get default expiry date (24 hours from now)
  const getDefaultExpiryDate = (): string => {
    const date = new Date();
    date.setHours(date.getHours() + 24);
    return formatDateForInput(date);
  };
  
  // --- Load Users from API ---
  useEffect(() => {
    const fetchUsers = async () => {
      setIsLoadingUsers(true);
      setUsersError(null);
      try {
        // Add pagination and filter parameters to API call
        const usersData = await userApi.getAllUsers(userPage, userLimit, {
          search: userSearch,
          department: userFilterDept,
          role: userFilterRole,
          status: userFilterStatus
        });
        // Map backend user data to UserProfile format
        const formattedUsers: UserProfile[] = usersData.users.map((user: any) => ({
          id: user.id,
          name: user.name,
          email: user.email,
          avatar: user.avatar,
          department: user.department,
          role: user.role,
          status: user.is_active ? 'active' : 'suspended',
          lastActive: user.lastActive ? new Date(user.lastActive).toLocaleString() : 'Never'
        }));
        setUsers(formattedUsers);
        // Update total users count
        setUserTotal(usersData.total);
      } catch (error: any) {
        console.error('Failed to fetch users:', error);
        setUsersError('Failed to load users. Please try again.');
      } finally {
        setIsLoadingUsers(false);
      }
    };
    
    fetchUsers();
  }, [userPage, userLimit, userSearch, userFilterDept, userFilterRole, userFilterStatus]);
  
  // Reset to first page when filters change
  useEffect(() => {
    setUserPage(1);
  }, [userSearch, userFilterDept, userFilterRole, userFilterStatus]);

  // --- Load Exams from API ---
  useEffect(() => {
    const fetchExams = async () => {
      setIsLoadingExams(true);
      setExamError(null);
      try {
        // Add pagination parameters to API call
        const examsResponse = await examApi.getAllExams({}, examPage, examLimit);
        // Combine pending and history exams into a single array
        const allExams = [...(examsResponse.pendingExams || []), ...(examsResponse.historyExams || [])];
        setExams(allExams);
        // Update total exams count
        setExamTotal(examsResponse.total);
      } catch (error: any) {
        console.error('Failed to fetch exams:', error);
        setExamError('Failed to load exams. Please try again.');
      } finally {
        setIsLoadingExams(false);
      }
    };
    
    fetchExams();
  }, [examPage, examLimit]);

  // --- Course Handlers ---
  const handleOpenModal = (course: Course) => {
    // Only support editing existing courses.
    // Ensure both targetDepartments and target_departments are set
    const courseWithBothDeptFields = {
      ...course,
      targetDepartments: course.targetDepartments || course.target_departments || [],
      target_departments: course.target_departments || course.targetDepartments || []
    };
    setEditingCourse(courseWithBothDeptFields);
    setIsModalOpen(true);
  };

  const handleSaveCourse = () => {
    if (!editingCourse || !editingCourse.title || !editingCourse.id) return;
    onUpdateCourse(editingCourse as Course);
    setIsModalOpen(false);
    setEditingCourse(null);
  };

  const handleDeleteClick = (id: string) => {
    if (window.confirm('确定要删除这门课程吗？此操作无法撤销。')) {
      onDeleteCourse(id);
    }
  };

  const handleToggleStatus = (course: Course) => {
    if (course.status === 'published') {
      // Confirm before unpublishing
      if (window.confirm('确定要下架该课程吗？下架后课程将从学生列表中隐藏，但可重新编辑发布。此操作不可撤回。')) {
        onUpdateCourse({ ...course, status: 'draft' });
      }
    } else {
      // 过期课程和草稿课程无法通过此按钮直接上架
      // 必须通过编辑课程功能进行新的发布操作
      console.log('该课程无法通过此按钮直接上架，请通过编辑课程功能进行新的发布操作');
    }
  };
  
  // 该函数已不再使用，因为过期课程无法直接通过上架按钮重新上架
  // 必须通过编辑课程功能进行新的发布操作
  const handlePublishCourse = () => {
    console.log('该功能已不再支持，请通过编辑课程功能进行新的发布操作');
  };

  // Get course details with statistics and participants
  const handleGetCourseDetails = async (course: Course) => {
    setIsLoadingCourseDetails(true);
    setSelectedCourse(course);
    // Initialize editing duration value
    setEditingDurationValue(Number(course.duration));
    try {
      // Fetch course statistics
      const statsData = await courseApi.getCourseStatistics(course.id);
      setCourseStatistics(statsData);
      
      // Fetch course participants
      const participantsData = await courseApi.getCourseParticipants(course.id, { department: 'All', page: 1, limit: 10 });
      setCourseParticipants(participantsData.participants);
      setCourseParticipantsTotal(participantsData.total);
      
      setShowCourseDetails(true);
    } catch (error) {
      console.error('Failed to fetch course details:', error);
    } finally {
      setIsLoadingCourseDetails(false);
    }
  };

  // Handle saving edited course duration
  const handleSaveDuration = async () => {
    if (!selectedCourse) return;
    
    // Validate input
    if (editingDurationValue < 1) {
      setDurationSaveMessage({ type: 'error', text: '要求学习时长必须大于0分钟' });
      return;
    }
    
    try {
      // Update course duration and get updated course data from backend
      const updatedCourse = await courseApi.updateCourse(selectedCourse.id, {
        duration: editingDurationValue
      });
      
      // Update local state with the data returned from backend
      if (updatedCourse) {
        setSelectedCourse(updatedCourse);
        // Update editing duration value to match the updated course
        setEditingDurationValue(Number(updatedCourse.duration));
      }
      
      // Show success message
      setDurationSaveMessage({ type: 'success', text: '要求学习时长已成功更新' });
      
      // Exit editing mode
      setEditingDuration(false);
      
      // Clear message after 3 seconds
      setTimeout(() => {
        setDurationSaveMessage(null);
      }, 3000);
    } catch (error) {
      console.error('Failed to update course duration:', error);
      setDurationSaveMessage({ type: 'error', text: '更新失败，请重试' });
    }
  };

  // Auto-refresh course participants every 30 seconds when details are shown
  useEffect(() => {
    if (showCourseDetails && selectedCourse) {
      // Refresh function
      const refreshParticipants = async () => {
        try {
          const participantsData = await courseApi.getCourseParticipants(selectedCourse.id, { department: 'All', page: 1, limit: 10 });
          setCourseParticipants(participantsData.participants);
          setCourseParticipantsTotal(participantsData.total);
        } catch (error) {
          console.error('Failed to auto-refresh course participants:', error);
        }
      };

      // Set up refresh interval every 30 seconds
      const intervalId = setInterval(refreshParticipants, 30000);
      setRefreshIntervalId(intervalId);

      return () => {
        // Clean up interval when component unmounts or dependencies change
        clearInterval(intervalId);
        setRefreshIntervalId(null);
      };
    } else if (refreshIntervalId) {
      // Clear interval if details are hidden
      clearInterval(refreshIntervalId);
      setRefreshIntervalId(null);
    }
  }, [showCourseDetails, selectedCourse, refreshIntervalId]);

  const filteredCourses = courses
    .filter(course => {
      const matchesDept = filterDept === 'All' || course.department === filterDept;
      const matchesSearch = (course.title || '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus = filterStatus === 'all' || course.status === filterStatus;
      return matchesDept && matchesSearch && matchesStatus;
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  
  // Calculate total courses after filtering
  const totalCourses = filteredCourses.length;
  
  // Calculate current page courses
  const currentPageCourses = filteredCourses.slice(
    (coursePage - 1) * courseLimit,
    coursePage * courseLimit
  );
  
  // Reset to first page when filters change
  useEffect(() => {
    setCoursePage(1);
  }, [filterDept, searchTerm, filterStatus]);
  
  // Helper to check if course has exam
  const hasExam = (courseId: string) => exams.some(e => e.courseId === courseId);

  // --- User Handlers ---
  const handleEditUser = (user: UserProfile) => {
    setEditingUser({...user});
    setIsUserModalOpen(true);
  };

  const handleSaveUser = async () => {
    if (!editingUser) return;
    try {
      // Prepare user data for backend
      // Training admin (ADMIN) can only modify department and active status for regular employees
      const userData: any = {
        name: editingUser.name,
        department: editingUser.department,
        is_active: editingUser.status === 'active'
      };
      
      // Only include role if current user is enterprise admin
      if (currentUser?.role === 'ENTERPRISE_ADMIN') {
        userData.role = editingUser.role;
      }
      
      // Call backend API to update user
      await userApi.updateUser(editingUser.id, userData);
      
      // Update local state
      setUsers(users.map(u => u.id === editingUser.id ? editingUser : u));
      setIsUserModalOpen(false);
      setEditingUser(null);
      
      // Refresh users list to get latest data, preserving current filters
      const usersData = await userApi.getAllUsers(userPage, userLimit, {
        search: userSearch,
        department: userFilterDept,
        role: userFilterRole,
        status: userFilterStatus
      });
      const formattedUsers: UserProfile[] = usersData.users.map((user: any) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        department: user.department,
        role: user.role,
        status: user.is_active ? 'active' : 'suspended',
        lastActive: user.lastActive ? new Date(user.lastActive).toLocaleString() : 'Never'
      }));
      setUsers(formattedUsers);
      setUserTotal(usersData.total);
      
      // Show success message
      alert('用户信息更新成功！');
    } catch (error: any) {
      console.error('Failed to update user:', error);
      alert('Failed to update user. Please try again.');
    }
  };

  const handleDeleteUser = async () => {
    if (!editingUser) return;
    
    // First confirmation
    const firstConfirm = window.confirm('确定要删除该用户吗？此操作将删除用户的所有记录，无法撤销。');
    if (!firstConfirm) return;
    
    // Second confirmation
    const secondConfirm = window.confirm('再次确认：确定要永久删除该用户及其所有记录吗？此操作无法撤销！');
    if (!secondConfirm) return;
    
    try {
      await userApi.deleteUser(editingUser.id);
      
      // Refresh users list
      const usersData = await userApi.getAllUsers();
      const formattedUsers: UserProfile[] = usersData.users.map((user: any) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        department: user.department,
        role: user.role,
        status: user.is_active ? 'active' : 'suspended',
        lastActive: user.lastActive ? new Date(user.lastActive).toLocaleString() : 'Never'
      }));
      setUsers(formattedUsers);
      setUserTotal(usersData.total);
      
      // Show success message
      alert('用户删除成功！');
      
      // Close modal
      setIsUserModalOpen(false);
      setEditingUser(null);
    } catch (error: any) {
      console.error('Failed to delete user:', error);
      alert('Failed to delete user. Please try again.');
    }
  };

  const handleToggleUserStatus = async (id: string) => {
    try {
      const userToToggle = users.find(u => u.id === id);
      if (!userToToggle) return;
      
      // Prepare user data for backend
      const userData = {
        ...userToToggle,
        is_active: userToToggle.status === 'active' ? false : true
      };
      
      // Call backend API to update user status
      await userApi.updateUser(userToToggle.id, userData);
      
      // Refresh users list to get latest data
      const usersData = await userApi.getAllUsers();
      const formattedUsers: UserProfile[] = usersData.users.map((user: any) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        department: user.department,
        role: user.role,
        status: user.is_active ? 'active' : 'suspended',
        lastActive: user.lastActive ? new Date(user.lastActive).toLocaleString() : 'Never'
      }));
      setUsers(formattedUsers);
      setUserTotal(usersData.total);
      
      // Show success message
      alert('用户状态更新成功！');
    } catch (error: any) {
      console.error('Failed to toggle user status:', error);
      alert('Failed to update user status. Please try again.');
    }
  };

  // 直接使用后端返回的已筛选数据，不再进行前端筛选
  // OA Sync Handler
  const handleSyncOAUsers = async () => {
    if (isSyncing) return; // Prevent duplicate submissions
    
    try {
      setIsSyncing(true);
      const result = await userApi.syncOAUsers();
      setSyncResults(result.results);
      setShowSyncResults(true);
      
      // Refresh users list to show updated data
      const usersData = await userApi.getAllUsers(userPage, userLimit, {
        search: userSearch,
        department: userFilterDept,
        role: userFilterRole,
        status: userFilterStatus
      });
      const formattedUsers: UserProfile[] = usersData.users.map((user: any) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        department: user.department,
        role: user.role,
        status: user.is_active ? 'active' : 'suspended',
        lastActive: user.lastActive ? new Date(user.lastActive).toLocaleString() : 'Never'
      }));
      setUsers(formattedUsers);
      setUserTotal(usersData.total);
    } catch (error: any) {
      alert(`同步失败: ${error.message}`);
      console.error('OA Sync Error:', error);
    } finally {
      setIsSyncing(false);
    }
  };

  const filteredUsers = users;

  return (
    <div className="h-full flex flex-col">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">管理中心</h1>
        <p className="text-gray-500 text-sm mt-1">管理课程内容、人员权限及查看数据报表</p>
      </div>

      {/* Admin Navigation */}
      <div className="bg-white rounded-lg shadow-sm p-1 mb-6 inline-flex border border-gray-200">
        <button 
          onClick={() => setActiveTab('courses')}
          className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${activeTab === 'courses' ? 'bg-primary text-white shadow-sm' : 'text-gray-600 hover:bg-gray-50'}`}
        >
          <i className="fas fa-book mr-2"></i> 课程管理
        </button>
        <button 
          onClick={() => setActiveTab('users')}
          className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${activeTab === 'users' ? 'bg-primary text-white shadow-sm' : 'text-gray-600 hover:bg-gray-50'}`}
        >
          <i className="fas fa-users mr-2"></i> 人员管理
        </button>
        <button 
          onClick={() => setActiveTab('exams')}
          className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${activeTab === 'exams' ? 'bg-primary text-white shadow-sm' : 'text-gray-600 hover:bg-gray-50'}`}
        >
          <i className="fas fa-clipboard-check mr-2"></i> 考试管理
        </button>
      </div>

      {/* --- COURSES TAB --- */}
      {activeTab === 'courses' && (
        <div className="flex-1 bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col overflow-hidden animate-fade-in">
          {/* Toolbar */}
          <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
             <div className="flex gap-4 items-center">
                <div className="relative">
                   <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 text-xs"></i>
                   <input 
                     type="text" 
                     placeholder="搜索课程名称..." 
                     value={searchTerm}
                     onChange={(e) => setSearchTerm(e.target.value)}
                     className="pl-8 pr-4 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-primary w-64"
                   />
                </div>
                <select 
                  value={filterDept}
                  onChange={(e) => setFilterDept(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-primary bg-white"
                >
                  {DEPARTMENTS.map(dept => <option key={dept} value={dept}>{dept}</option>)}
                </select>
                <select 
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value as 'all' | 'published' | 'expired')}
                  className="px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-primary bg-white"
                >
                  <option value="all">全部状态</option>
                  <option value="published">已发布</option>
                  <option value="expired">已过期</option>
                </select>
             </div>
             
             <div className="text-xs text-gray-500 bg-blue-50 px-3 py-1.5 rounded-full border border-blue-100 flex items-center gap-2">
               <i className="fas fa-info-circle text-primary"></i>
               需发布新课程？请前往 <span className="font-bold text-gray-700">"课程制作"</span> 模块
             </div>
          </div>

          {/* Table */}
          <div className="flex-1 overflow-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wider sticky top-0 z-10">
                  <th className="px-6 py-4 font-medium">课程信息</th>
                  <th className="px-6 py-4 font-medium">部门 / 讲师</th>
                  <th className="px-6 py-4 font-medium">下载状态</th>
                  <th className="px-6 py-4 font-medium">到期时间</th>
                  <th className="px-6 py-4 font-medium">状态</th>
                  <th className="px-6 py-4 font-medium text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {currentPageCourses.length > 0 ? (
                  currentPageCourses.map(course => (
                    <tr key={course.id} className="hover:bg-gray-50 transition-colors group">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-4">
                          <img src={course.thumbnail} alt="" className="w-16 h-10 object-cover rounded bg-gray-200" />
                          <div>
                            <div className="font-medium text-gray-900 flex items-center gap-2">
                                {course.title}
                                {hasExam(course.id) && (
                                    <span className="text-[10px] bg-indigo-50 text-indigo-600 px-1.5 py-0.5 rounded border border-indigo-100" title="Contains Exam">
                                        <i className="fas fa-clipboard-check"></i>
                                    </span>
                                )}
                            </div>
                            <div className="text-xs text-gray-500 truncate max-w-[200px]">{course.description || 'No description'}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-gray-900">{course.department || 'General'}</div>
                        <div className="text-xs text-gray-500">{course.author}</div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                          course.file?.isDownloadable === true 
                            ? 'bg-green-100 text-green-800 border-green-200' 
                            : 'bg-red-100 text-red-800 border-red-200'
                        }`}>
                          {course.file?.isDownloadable === true ? '可下载' : '不可下载'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-gray-900">
                          {course.expiryDate ? new Date(course.expiryDate).toLocaleString('zh-CN', {
                            year: 'numeric',
                            month: '2-digit',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit'
                          }) : '无'}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                          course.status === 'published' 
                            ? 'bg-green-100 text-green-800 border-green-200' 
                            : course.status === 'expired' 
                            ? 'bg-gray-100 text-gray-800 border-gray-200' 
                            : 'bg-yellow-100 text-yellow-800 border-yellow-200'
                        }`}>
                          {course.status === 'published' ? '已发布' : course.status === 'expired' ? '已过期' : '草稿'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right flex items-center justify-end min-w-[180px]">
        <div className="flex items-center space-x-3">
            {course.status === 'draft' ? (
                <button 
                    onClick={() => onEditDraft && onEditDraft(course)}
                    className="text-primary hover:text-blue-700 transition-colors text-sm px-3 py-1 bg-blue-50 rounded hover:bg-blue-100 flex items-center justify-center"
                    title="继续在课程制作中编辑"
                >
                    <i className="fas fa-pen-nib mr-1"></i> 继续编辑
                </button>
            ) : (
                <button 
                  onClick={() => handleGetCourseDetails(course)}
                  className={`${course.status === 'expired' ? 'text-gray-400 hover:text-gray-600' : 'text-primary hover:text-blue-700'} transition-colors text-sm px-3 py-1 bg-blue-50 rounded hover:bg-blue-100 flex items-center justify-center`}
                  title="查看课程详情"
                >
                  <i className="fas fa-eye mr-1"></i> 详情
                </button>
            )}
            
            {/* 确保所有课程都有相同数量的按钮占位，保持对齐 */}
            {course.status === 'draft' ? (
                // 草稿课程添加额外的占位元素，保持按钮组宽度一致
                <>
                    <div className="w-8"></div>
                    <div className="w-8"></div>
                </>
            ) : course.status === 'published' ? (
                <button 
                    onClick={() => handleToggleStatus(course)}
                    className="text-gray-400 hover:text-primary transition-colors text-sm p-1 flex items-center justify-center w-8 h-8"
                    title="下架课程"
                >
                    <i className="fas fa-arrow-down-to-bracket"></i>
                </button>
            ) : (
                <div className="w-8"></div>
            )}
            
            {/* 编辑按钮 - 所有课程都显示 */}
            {course.status !== 'draft' && (
                <button 
                  onClick={() => handleOpenModal(course)}
                  className="text-gray-400 hover:text-blue-600 transition-colors text-sm p-1 flex items-center justify-center w-8 h-8"
                  title="编辑基本信息"
                >
                  <i className="fas fa-edit"></i>
                </button>
            )}
            
            {/* 删除按钮 - 所有课程都显示 */}
            <button 
              onClick={() => handleDeleteClick(course.id)}
              className="text-gray-400 hover:text-red-500 transition-colors text-sm p-1 flex items-center justify-center w-8 h-8"
              title="删除课程"
            >
              <i className="fas fa-trash-alt"></i>
            </button>
        </div>
      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-gray-500">
                      没有找到符合条件的课程
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          
          <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-between items-center">
             <div className="text-xs text-gray-500">
               显示 {currentPageCourses.length} 条记录，共 {totalCourses} 条
             </div>
             <div className="flex gap-2">
               {/* Previous Page Button */}
               <button 
                 onClick={() => setCoursePage(prev => Math.max(1, prev - 1))} 
                 disabled={coursePage === 1}
                 className="px-3 py-1 text-sm border border-gray-300 rounded-md text-gray-700 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
               >
                 <i className="fas fa-chevron-left mr-1"></i> 上一页
               </button>
               
               {/* Page Numbers */}
               {Array.from({ length: Math.ceil(totalCourses / courseLimit) }, (_, i) => i + 1).map(pageNum => (
                 <button 
                   key={pageNum}
                   onClick={() => setCoursePage(pageNum)}
                   className={`px-3 py-1 text-sm border rounded-md ${pageNum === coursePage 
                     ? 'bg-primary text-white border-primary' 
                     : 'border-gray-300 text-gray-700 hover:bg-gray-100'}`}
                 >
                   {pageNum}
                 </button>
               ))}
               
               {/* Next Page Button */}
               <button 
                 onClick={() => setCoursePage(prev => Math.min(Math.ceil(totalCourses / courseLimit), prev + 1))} 
                 disabled={coursePage === Math.ceil(totalCourses / courseLimit)}
                 className="px-3 py-1 text-sm border border-gray-300 rounded-md text-gray-700 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
               >
                 下一页 <i className="fas fa-chevron-right ml-1"></i>
               </button>
             </div>
          </div>
        </div>
      )}

      {/* --- USERS TAB & STATS TAB --- */}
      {activeTab === 'users' && (
        <div className="flex-1 bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col overflow-hidden animate-fade-in">
           {/* User management content */}
            <div className="p-4 border-b border-gray-100 flex flex-wrap gap-4 items-center justify-between bg-gray-50">
                <div className="flex flex-wrap gap-4 items-center">
                    <div className="relative">
                        <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 text-xs"></i>
                        <input 
                            type="text" 
                            placeholder="搜索姓名或邮箱..." 
                            value={userSearch}
                            onChange={(e) => setUserSearch(e.target.value)}
                            className="pl-8 pr-4 py-2 border border-gray-300 rounded-md text-sm w-64"
                        />
                    </div>
                    
                    <select 
                        value={userFilterDept}
                        onChange={(e) => setUserFilterDept(e.target.value)}
                        className="px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-primary bg-white"
                    >
                        {DEPARTMENTS.map(dept => <option key={dept} value={dept}>{dept}</option>)}
                    </select>
                    
                    <select 
                        value={userFilterRole}
                        onChange={(e) => setUserFilterRole(e.target.value as 'All' | 'ENTERPRISE_ADMIN' | 'ADMIN' | 'EMPLOYEE')}
                        className="px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-primary bg-white"
                    >
                        <option value="All">所有角色</option>
                        <option value="ENTERPRISE_ADMIN">企业管理员</option>
                        <option value="ADMIN">培训管理员</option>
                        <option value="EMPLOYEE">普通学员</option>
                    </select>
                    
                    <select 
                        value={userFilterStatus}
                        onChange={(e) => setUserFilterStatus(e.target.value as 'All' | 'active' | 'suspended')}
                        className="px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-primary bg-white"
                    >
                        <option value="All">所有状态</option>
                        <option value="active">已激活</option>
                        <option value="suspended">已停用</option>
                    </select>
                </div>
                
                {/* OA Sync Button */}
                <button
                    onClick={handleSyncOAUsers}
                    disabled={isSyncing}
                    className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ${
                        isSyncing 
                            ? 'bg-gray-400 text-white cursor-not-allowed' 
                            : 'bg-primary text-white hover:bg-primary/90 shadow-sm hover:shadow'
                    }`}
                >
                    {isSyncing ? (
                        <>
                            <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-white"></div>
                            <span>同步中...</span>
                        </>
                    ) : (
                        <>
                            <i className="fas fa-sync-alt"></i>
                            <span>手动同步OA用户</span>
                        </>
                    )}
                </button>
            </div>
            
            {isLoadingUsers ? (
                <div className="flex-1 flex items-center justify-center">
                    <div className="text-gray-500 flex flex-col items-center">
                        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary mb-2"></div>
                        <p>加载用户数据中...</p>
                    </div>
                </div>
            ) : usersError ? (
                <div className="flex-1 flex items-center justify-center">
                    <div className="text-red-500 flex flex-col items-center">
                        <i className="fas fa-exclamation-triangle text-3xl mb-2"></i>
                        <p>{usersError}</p>
                        <button 
                            onClick={() => {
                                // Reload users
                                const fetchUsers = async () => {
                                    setIsLoadingUsers(true);
                                    setUsersError(null);
                                    try {
                                        const usersData = await userApi.getAllUsers(userPage, userLimit);
                                        const formattedUsers: UserProfile[] = usersData.users.map((user: any) => ({
                                            id: user.id,
                                            name: user.name,
                                            email: user.email,
                                            avatar: user.avatar,
                                            department: user.department,
                                            role: user.role,
                                            status: user.is_active ? 'active' : 'suspended',
                                            lastActive: user.lastActive ? new Date(user.lastActive).toLocaleString() : 'Never'
                                        }));
                                        setUsers(formattedUsers);
                                        setUserTotal(usersData.total);
                                    } catch (error: any) {
                                        console.error('Failed to fetch users:', error);
                                        setUsersError('Failed to load users. Please try again.');
                                    } finally {
                                        setIsLoadingUsers(false);
                                    }
                                };
                                fetchUsers();
                            }}
                            className="mt-2 text-sm text-blue-500 hover:underline"
                        >
                            重试
                        </button>
                    </div>
                </div>
            ) : (
                <div className="flex-1 overflow-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wider sticky top-0 z-10">
                                <th className="px-6 py-4 font-medium">用户</th>
                                <th className="px-6 py-4 font-medium">部门</th>
                                <th className="px-6 py-4 font-medium">角色</th>
                                <th className="px-6 py-4 font-medium">状态</th>
                                <th className="px-6 py-4 font-medium">最后活跃</th>
                                <th className="px-6 py-4 font-medium text-right">操作</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {filteredUsers.length > 0 ? (
                                filteredUsers.map(u => (
                                    <tr key={u.id} className="hover:bg-gray-50 transition-colors">
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-3">
                                                <img src={u.avatar} className="w-10 h-10 rounded-full" />
                                                <div>
                                                    <div className="text-sm font-medium">{u.name}</div>
                                                    <div className="text-xs text-gray-400">{u.email}</div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-sm">{u.department}</td>
                                        <td className="px-6 py-4">
                                            <span className={`bg-gray-100 px-2 py-1 rounded text-xs ${u.role === 'ENTERPRISE_ADMIN' ? 'text-red-600' : u.role === 'ADMIN' ? 'text-blue-600' : 'text-gray-600'}`}>
                                                {u.role === 'ENTERPRISE_ADMIN' ? '企业管理员' : u.role === 'ADMIN' ? '培训管理员' : '普通学员'}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span 
                                                className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${u.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}
                                            >
                                                {u.status === 'active' ? '已激活' : '已停用'}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-xs text-gray-500">{u.lastActive}</td>
                                        <td className="px-6 py-4 text-right space-x-2">
                                            {/* Enterprise admin cannot be edited by anyone */}
                                            {u.role !== 'ENTERPRISE_ADMIN' && (
                                                <button 
                                                    onClick={() => handleEditUser(u)}
                                                    className="text-blue-500 text-xs hover:underline mr-2"
                                                >
                                                    编辑
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan={6} className="px-6 py-12 text-center text-gray-500">
                                        没有找到符合条件的用户
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            )}

            {/* User Pagination */}
            <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-between items-center">
              <div className="text-xs text-gray-500">
                显示 {users.length} 条记录，共 {userTotal} 条
              </div>
              <div className="flex gap-2">
                {/* Previous Page Button */}
                <button 
                  onClick={() => setUserPage(prev => Math.max(1, prev - 1))} 
                  disabled={userPage === 1}
                  className="px-3 py-1 text-sm border border-gray-300 rounded-md text-gray-700 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <i className="fas fa-chevron-left mr-1"></i> 上一页
                </button>
                
                {/* Page Numbers */}
                {Array.from({ length: Math.ceil(userTotal / userLimit) }, (_, i) => i + 1).map(pageNum => (
                  <button 
                    key={pageNum}
                    onClick={() => setUserPage(pageNum)}
                    className={`px-3 py-1 text-sm border rounded-md ${pageNum === userPage 
                      ? 'bg-primary text-white border-primary' 
                      : 'border-gray-300 text-gray-700 hover:bg-gray-100'}`}
                  >
                    {pageNum}
                  </button>
                ))}
                
                {/* Next Page Button */}
                <button 
                  onClick={() => setUserPage(prev => Math.min(Math.ceil(userTotal / userLimit), prev + 1))} 
                  disabled={userPage === Math.ceil(userTotal / userLimit)}
                  className="px-3 py-1 text-sm border border-gray-300 rounded-md text-gray-700 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  下一页 <i className="fas fa-chevron-right ml-1"></i>
                </button>
              </div>
            </div>

      
            
            {/* Sync Results Modal */}
            {showSyncResults && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                    <div className="bg-white rounded-xl shadow-lg p-6 w-full max-w-md animate-fade-in">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-semibold text-gray-800 flex items-center gap-2">
                                <i className="fas fa-check-circle text-green-500"></i>
                                OA用户同步结果
                            </h3>
                            <button
                                onClick={() => setShowSyncResults(false)}
                                className="text-gray-400 hover:text-gray-600 transition-colors"
                            >
                                <i className="fas fa-times"></i>
                            </button>
                        </div>
                        
                        <div className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="bg-blue-50 p-4 rounded-lg">
                                    <div className="text-sm text-gray-500 mb-1">更新用户数</div>
                                    <div className="text-2xl font-bold text-blue-600">{syncResults.updatedCount}</div>
                                </div>
                                <div className="bg-green-50 p-4 rounded-lg">
                                    <div className="text-sm text-gray-500 mb-1">新建用户数</div>
                                    <div className="text-2xl font-bold text-green-600">{syncResults.createdCount}</div>
                                </div>
                            </div>
                            
                            <div className="grid grid-cols-2 gap-4">
                                <div className="bg-yellow-50 p-4 rounded-lg">
                                    <div className="text-sm text-gray-500 mb-1">停用用户数</div>
                                    <div className="text-2xl font-bold text-yellow-600">{syncResults.deactivatedCount}</div>
                                </div>
                                <div className="bg-gray-50 p-4 rounded-lg">
                                    <div className="text-sm text-gray-500 mb-1">总处理用户数</div>
                                    <div className="text-2xl font-bold text-gray-600">{syncResults.totalProcessed}</div>
                                </div>
                            </div>
                        </div>
                        
                        <div className="mt-6 flex justify-center">
                            <button
                                onClick={() => setShowSyncResults(false)}
                                className="px-6 py-2 bg-primary text-white rounded-md hover:bg-primary/90 transition-colors"
                            >
                                确定
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
      )}

      {/* --- EXAMS TAB --- */}
      {activeTab === 'exams' && (
        <div className="flex-1 bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col overflow-hidden animate-fade-in">
          {/* Toolbar */}
          <div className="p-4 border-b border-gray-100 flex flex-wrap gap-4 items-center justify-between bg-gray-50">
             <div className="flex flex-wrap gap-4 items-center">
                <div className="relative">
                   <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 text-xs"></i>
                   <input 
                     type="text" 
                     placeholder="搜索考试名称..." 
                     value={examSearchTerm}
                     onChange={(e) => setExamSearchTerm(e.target.value)}
                     className="pl-8 pr-4 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-primary w-64"
                   />
                </div>
                <select 
                  value={examFilterDept}
                  onChange={(e) => setExamFilterDept(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-primary bg-white"
                >
                  {DEPARTMENTS.map(dept => <option key={dept} value={dept}>{dept}</option>)}
                </select>
                <select 
                  value={examFilterStatus}
                  onChange={(e) => setExamFilterStatus(e.target.value as any)}
                  className="px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-primary bg-white"
                >
                  <option value="All">所有状态</option>
                  <option value="draft">草稿</option>
                  <option value="pending">进行中</option>
                  <option value="completed">已完成</option>
                  <option value="failed">未通过</option>
                </select>
             </div>
          </div>

          {/* Exam List Table */}
          <div className="flex-1 overflow-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wider sticky top-0 z-10">
                  <th className="px-6 py-4 font-medium">考试信息</th>
                  <th className="px-6 py-4 font-medium">课程关联</th>
                  <th className="px-6 py-4 font-medium">状态</th>
                  <th className="px-6 py-4 font-medium">截止日期</th>
                  <th className="px-6 py-4 font-medium text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {exams.length > 0 ? (
                  exams.map(exam => {
                    // Find associated course
                    const associatedCourse = courses.find(course => course.id === exam.courseId);
                    return (
                      <tr key={exam.id} className="hover:bg-gray-50 transition-colors group">
                        <td className="px-6 py-4">
                          <div>
                            <div className="font-medium text-gray-900">{exam.title}</div>
                            <div className="text-xs text-gray-500 mt-1">
                              {exam.totalQuestions} 题 · {exam.durationMinutes} 分钟 · 及格分: {exam.passingScore}分
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm text-gray-900">{associatedCourse?.title || '无关联课程'}</div>
                          <div className="text-xs text-gray-500">{associatedCourse?.department || '通用'}</div>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${exam.derivedStatus === 'In Progress' ? 'bg-blue-100 text-blue-800 border-blue-200' : 'bg-gray-100 text-gray-800 border-gray-200'}`}>
                            {exam.derivedStatus === 'In Progress' ? '进行中' : '已结束'}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm text-gray-900">
                            {new Date(exam.deadline).toLocaleDateString()}
                          </div>
                          <div className="text-xs text-gray-500">
                            {new Date(exam.deadline).toLocaleTimeString()}
                          </div>
                          <div className={`text-xs mt-1 ${new Date(exam.deadline) < new Date() ? 'text-red-500' : 'text-green-500'}`}>
                            {new Date(exam.deadline) < new Date() ? '已过期' : '进行中'}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-right space-x-2">
                          <button 
                            onClick={async () => {
                              setIsLoadingExamDetails(true);
                              setSelectedExam(exam);
                              try {
                                // Fetch exam dashboard including details, statistics, and participants
                                const dashboardData = await examApi.getExamDashboard(exam.id);
                                setExamQuestions(dashboardData.exam_info.questions);
                                setExamParticipants(dashboardData.participants.completed_list);
                                setPendingParticipants(dashboardData.participants.pending_list);
                                setExamStatistics(dashboardData.statistics);
                                setShowExamDetails(true);
                              } catch (error) {
                                console.error('Failed to fetch exam details:', error);
                              } finally {
                                setIsLoadingExamDetails(false);
                              }
                            }}
                            className="text-primary hover:text-blue-700 transition-colors text-sm px-2 py-1 bg-blue-50 rounded hover:bg-blue-100"
                            title="查看详情"
                          >
                            <i className="fas fa-eye mr-1"></i> 详情
                          </button>
                          <button 
                            onClick={() => {
                              setExamToExtend(exam.id);
                              // Set default value to current date and time
                              setNewDeadline(formatDateForInput(new Date()));
                              setShowExtendDeadlineModal(true);
                            }}
                            className="text-yellow-600 hover:text-yellow-700 transition-colors text-sm px-2 py-1 bg-yellow-50 rounded hover:bg-yellow-100"
                            title="延长截止日期"
                          >
                            <i className="fas fa-clock mr-1"></i> 延长
                          </button>
                          <button 
                            onClick={async () => {
                              if (window.confirm('确定要删除这个考试吗？此操作将删除所有相关的考试结果和题目。')) {
                                try {
                                  await examApi.deleteExam(exam.id);
                                  // Refresh exams by fetching new data
                                  const examsResponse = await examApi.getAllExams({}, examPage, examLimit);
                                  const allExams = [...(examsResponse.pendingExams || []), ...(examsResponse.historyExams || [])];
                                  setExams(allExams);
                                  setExamTotal(examsResponse.total);
                                } catch (error) {
                                  console.error('Failed to delete exam:', error);
                                  alert('删除失败，请重试。');
                                }
                              }
                            }}
                            className="text-red-500 hover:text-red-700 transition-colors text-sm px-2 py-1 bg-red-50 rounded hover:bg-red-100"
                            title="删除考试"
                          >
                            <i className="fas fa-trash-alt mr-1"></i> 删除
                          </button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-gray-500">
                      没有找到符合条件的考试
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Exam Pagination */}
          <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-between items-center">
            <div className="text-xs text-gray-500">
              显示 {exams.length} 条记录，共 {examTotal} 条
            </div>
            <div className="flex gap-2">
              {/* Previous Page Button */}
              <button 
                onClick={() => setExamPage(prev => Math.max(1, prev - 1))} 
                disabled={examPage === 1}
                className="px-3 py-1 text-sm border border-gray-300 rounded-md text-gray-700 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <i className="fas fa-chevron-left mr-1"></i> 上一页
              </button>
              
              {/* Page Numbers */}
              {Array.from({ length: Math.ceil(examTotal / examLimit) }, (_, i) => i + 1).map(pageNum => (
                <button 
                  key={pageNum}
                  onClick={() => setExamPage(pageNum)}
                  className={`px-3 py-1 text-sm border rounded-md ${pageNum === examPage 
                    ? 'bg-primary text-white border-primary' 
                    : 'border-gray-300 text-gray-700 hover:bg-gray-100'}`}
                >
                  {pageNum}
                </button>
              ))}
              
              {/* Next Page Button */}
              <button 
                onClick={() => setExamPage(prev => Math.min(Math.ceil(examTotal / examLimit), prev + 1))} 
                disabled={examPage === Math.ceil(examTotal / examLimit)}
                className="px-3 py-1 text-sm border border-gray-300 rounded-md text-gray-700 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                下一页 <i className="fas fa-chevron-right ml-1"></i>
              </button>
            </div>
          </div>
        </div>
      )}



      {/* Course Edit Modal */}
      {isModalOpen && editingCourse && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 animate-fade-in">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl overflow-hidden h-[80vh] flex flex-col">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h3 className="font-semibold text-gray-800">编辑课程信息</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600 transition-colors">
                <i className="fas fa-times"></i>
              </button>
            </div>
            
            <div className="p-6 space-y-8 overflow-y-auto flex-1">
              {/* Basic Information Section */}
              <div className="bg-white rounded-lg p-5 border border-gray-100 shadow-sm">
                <h4 className="text-sm font-semibold text-gray-700 uppercase tracking-wider mb-4 pb-2 border-b border-gray-100">基本信息</h4>
                
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-gray-700">课程标题</label>
                    <input 
                      type="text" 
                      value={editingCourse.title}
                      onChange={(e) => setEditingCourse({...editingCourse, title: e.target.value})}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-primary focus:outline-none transition-all"
                      placeholder="请输入课程名称"
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-gray-700">所属部门</label>
                    <select 
                      value={editingCourse.department}
                      onChange={(e) => setEditingCourse({...editingCourse, department: e.target.value})}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-primary focus:outline-none bg-white transition-all"
                    >
                      {DEPARTMENTS.filter(d => d !== 'All').map(dept => (
                        <option key={dept} value={dept}>{dept}</option>
                      ))}
                    </select>
                  </div>
                  
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-gray-700">讲师/负责人</label>
                    <input 
                      type="text" 
                      value={editingCourse.author}
                      onChange={(e) => setEditingCourse({...editingCourse, author: e.target.value})}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-primary focus:outline-none transition-all"
                      placeholder="请输入讲师姓名"
                    />
                  </div>
                </div>
                
                <div className="mt-5 space-y-2">
                  <label className="block text-sm font-medium text-gray-700">课程简介</label>
                  <textarea 
                    value={editingCourse.description || ''}
                    onChange={(e) => setEditingCourse({...editingCourse, description: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-primary focus:outline-none h-24 resize-none transition-all"
                    placeholder="简要描述课程内容和目标..."
                  />
                </div>
              </div>

              {/* Visibility and Settings Section */}
              <div className="bg-white rounded-lg p-5 border border-gray-100 shadow-sm">
                <h4 className="text-sm font-semibold text-gray-700 uppercase tracking-wider mb-4 pb-2 border-b border-gray-100">可见性与设置</h4>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <label className="block text-sm font-medium text-gray-700">面向部门</label>
                    <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
                      <div className="flex items-center gap-3 mb-4 pb-3 border-b border-gray-100">
                        <input 
                          type="checkbox" 
                          id="general-department"
                          checked={!editingCourse.targetDepartments || editingCourse.targetDepartments.length === 0}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setEditingCourse({...editingCourse, targetDepartments: []});
                            }
                          }}
                          className="w-4 h-4 text-primary focus:ring-primary border-gray-300 rounded cursor-pointer"
                        />
                        <label htmlFor="general-department" className="text-sm text-gray-700 cursor-pointer">
                          <span className="font-bold">通用</span> - 所有部门可见
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        {DEPARTMENTS.filter(d => d !== 'All').map(dept => (
                          <div key={dept} className="flex items-center gap-3">
                            <input 
                              type="checkbox" 
                              id={`dept-${dept}`}
                              checked={editingCourse.targetDepartments?.includes(dept) || false}
                              onChange={(e) => {
                                const currentTargetDepts = editingCourse.targetDepartments || [];
                                if (e.target.checked) {
                                  setEditingCourse({...editingCourse, targetDepartments: [...currentTargetDepts, dept]});
                                } else {
                                  setEditingCourse({...editingCourse, targetDepartments: currentTargetDepts.filter(d => d !== dept)});
                                }
                              }}
                              className="w-4 h-4 text-primary focus:ring-primary border-gray-300 rounded cursor-pointer"
                            />
                            <label htmlFor={`dept-${dept}`} className="text-sm text-gray-700 cursor-pointer">
                              {dept}
                            </label>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-1 gap-5">
                    <div className="space-y-2">
                      <label className="block text-sm font-medium text-gray-700">下载设置</label>
                      <div className="flex items-center gap-3">
                        <input 
                          type="checkbox" 
                          id="isDownloadable"
                          checked={editingCourse.file?.isDownloadable ?? true}
                          onChange={(e) => setEditingCourse({...editingCourse, file: {...editingCourse.file, isDownloadable: e.target.checked}})}
                          className="w-4 h-4 text-primary focus:ring-primary border-gray-300 rounded cursor-pointer"
                        />
                        <label htmlFor="isDownloadable" className="text-sm text-gray-700 cursor-pointer">
                          允许学员下载课程资源
                        </label>
                      </div>
                    </div>
                    
                    <div className="space-y-2">
                      <label className="block text-sm font-medium text-gray-700">自动下架时间</label>
                      <input 
                        type="datetime-local" 
                        value={editingCourse.expiryDate ? new Date(editingCourse.expiryDate).toISOString().slice(0, 16) : ''}
                        onChange={(e) => setEditingCourse({...editingCourse, expiryDate: e.target.value ? new Date(e.target.value).toISOString() : null})}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-primary focus:outline-none transition-all"
                      />
                      <p className="text-xs text-gray-500">留空表示课程不会自动下架</p>
                    </div>
                    
                    <div className="space-y-2">
                      <label className="block text-sm font-medium text-gray-700">发布状态</label>
                      <div className="flex items-center gap-4">
                        <div className={`w-12 h-6 rounded-full p-1 transition-all duration-300 ${editingCourse.status === 'published' ? 'bg-primary' : 'bg-gray-300'} cursor-pointer`}
                             onClick={() => setEditingCourse({...editingCourse, status: editingCourse.status === 'published' ? 'draft' : 'published'})}>
                              <div className={`w-4 h-4 bg-white rounded-full shadow-sm transform transition-transform duration-300 ${editingCourse.status === 'published' ? 'translate-x-6' : 'translate-x-0'}`}></div>
                          </div>
                          <span className="text-sm text-gray-700">
                            {editingCourse.status === 'published' ? '已发布' : '草稿'}
                          </span>
                        </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-gray-50 flex justify-end gap-3 border-t border-gray-100">
              <button 
                onClick={() => setIsModalOpen(false)}
                className="px-6 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-100 text-sm font-medium transition-all"
              >
                取消
              </button>
              <button 
                onClick={handleSaveCourse}
                disabled={!editingCourse.title}
                className={`px-6 py-2 rounded-md text-white text-sm font-medium transition-all duration-300 ${!editingCourse.title ? 'bg-gray-400 cursor-not-allowed' : 'bg-primary hover:bg-blue-600 hover:shadow-md'}`}
              >
                保存修改
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Extend Deadline Modal */}
      {showExtendDeadlineModal && examToExtend && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 animate-fade-in">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-gray-800">延长考试截止日期</h3>
              <button 
                onClick={() => {
                  setShowExtendDeadlineModal(false);
                  setExamToExtend(null);
                  setNewDeadline('');
                }}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <i className="fas fa-times text-xl"></i>
              </button>
            </div>
            
            <div className="mb-6">
              <p className="text-sm text-gray-600 mb-3">请选择新的截止日期和时间</p>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    <i className="far fa-calendar-alt mr-1 text-gray-400"></i> 新的截止日期时间
                  </label>
                  <input 
                    type="datetime-local" 
                    value={newDeadline}
                    onChange={(e) => setNewDeadline(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-primary focus:outline-none transition-all"
                    required
                  />
                </div>
              </div>
            </div>
            
            <div className="flex justify-end gap-3">
              <button 
                onClick={() => {
                  setShowExtendDeadlineModal(false);
                  setExamToExtend(null);
                  setNewDeadline('');
                }}
                className="px-6 py-2.5 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-md transition-colors text-sm font-medium"
              >
                取消
              </button>
              <button 
                onClick={async () => {
                  if (!newDeadline) return;
                  
                  try {
                    // Format the datetime to match the expected format (YYYY-MM-DD HH:MM)
                    const formattedDate = newDeadline.replace('T', ' ');
                    await examApi.extendDeadline(examToExtend, {
                      deadline: formattedDate
                    });
                    // Refresh exams list
                    const examsResponse = await examApi.getAllExams({}, examPage, examLimit);
                    const allExams = [...(examsResponse.pendingExams || []), ...(examsResponse.historyExams || [])];
                    setExams(allExams);
                    setExamTotal(examsResponse.total);
                    alert('延长成功');
                  } catch (error) {
                    console.error('Failed to extend deadline:', error);
                    alert('延长失败，请重试。');
                  } finally {
                    setShowExtendDeadlineModal(false);
                    setExamToExtend(null);
                    setNewDeadline('');
                  }
                }}
                className="px-6 py-2.5 bg-primary text-white hover:bg-blue-600 rounded-md transition-colors text-sm font-medium"
                disabled={!newDeadline}
              >
                确定
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* User Edit Modal */}
      {isUserModalOpen && editingUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 animate-fade-in">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-sm overflow-hidden">
             <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                <h3 className="font-semibold text-gray-800">编辑用户</h3>
                <button onClick={() => setIsUserModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                   <i className="fas fa-times"></i>
                </button>
             </div>
             <div className="p-6 space-y-4">
                <div className="flex items-center gap-4 mb-4">
                   <img src={editingUser.avatar} className="w-12 h-12 rounded-full" alt="" />
                   <div>
                      <div className="font-bold">{editingUser.name}</div>
                      <div className="text-xs text-gray-500">{editingUser.email}</div>
                   </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">姓名</label>
                  <input 
                    type="text" 
                    value={editingUser.name}
                    onChange={(e) => setEditingUser({...editingUser, name: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-primary focus:outline-none"
                    placeholder="请输入姓名"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">所属部门</label>
                  <select 
                    value={editingUser.department}
                    onChange={(e) => setEditingUser({...editingUser, department: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-primary focus:outline-none bg-white"
                  >
                    {DEPARTMENTS.filter(d => d !== 'All').map(dept => (
                      <option key={dept} value={dept}>{dept}</option>
                    ))}
                  </select>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">角色</label>
                  <select 
                    value={editingUser.role}
                    onChange={(e) => setEditingUser({...editingUser, role: e.target.value as UserRole})}
                    className={`w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-primary focus:outline-none ${editingUser.role === 'ENTERPRISE_ADMIN' || (currentUser?.role !== 'ENTERPRISE_ADMIN' && editingUser.role === 'ADMIN') ? 'bg-gray-100 cursor-not-allowed' : 'bg-white'}`}
                    disabled={editingUser.role === 'ENTERPRISE_ADMIN' || (currentUser?.role !== 'ENTERPRISE_ADMIN' && editingUser.role === 'ADMIN')}
                  >
                    <option value="EMPLOYEE">普通学员</option>
                    <option value="ADMIN">培训管理员</option>
                    {/* Enterprise admin option is removed to prevent creating new enterprise admins */}
                  </select>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">状态</label>
                  <div className="flex items-center gap-2">
                    <input 
                      type="checkbox" 
                      id="userStatus" 
                      checked={editingUser.status === 'active'}
                      onChange={(e) => setEditingUser({...editingUser, status: e.target.checked ? 'active' : 'suspended'})}
                      className="w-4 h-4 text-primary focus:ring-primary border-gray-300 rounded"
                    />
                    <label htmlFor="userStatus" className="text-sm text-gray-700">
                      {editingUser.status === 'active' ? '已激活' : '已停用'}
                    </label>
                  </div>
                </div>
             </div>
             <div className="px-6 py-4 bg-gray-50 flex justify-between gap-3 border-t border-gray-100">
                {/* Delete button - only for enterprise admin, and can't delete enterprise admin */}
                {currentUser?.role === 'ENTERPRISE_ADMIN' && editingUser.role !== 'ENTERPRISE_ADMIN' && (
                  <button 
                    onClick={handleDeleteUser}
                    className="px-4 py-2 rounded-md text-white text-sm font-medium bg-red-500 hover:bg-red-600"
                  >
                    删除用户
                  </button>
                )}
                
                <div className="flex gap-3">
                  <button onClick={() => setIsUserModalOpen(false)} className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-100 text-sm font-medium">取消</button>
                  <button onClick={handleSaveUser} className="px-4 py-2 rounded-md text-white text-sm font-medium bg-primary hover:bg-blue-600">保存修改</button>
                </div>
             </div>
          </div>
        </div>
      )}
      {/* Course Details Modal */}
      {showCourseDetails && selectedCourse && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 animate-fade-in">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h3 className="font-semibold text-gray-800">课程详情: {selectedCourse.title}</h3>
              <button onClick={() => setShowCourseDetails(false)} className="text-gray-400 hover:text-gray-600">
                <i className="fas fa-times"></i>
              </button>
            </div>
            
            {isLoadingCourseDetails ? (
              <div className="flex-1 flex items-center justify-center">
                <div className="text-gray-500 flex flex-col items-center">
                  <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary mb-2"></div>
                  <p>加载课程详情中...</p>
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto overflow-x-hidden">
                {/* Course Info */}
                <div className="p-6 border-b border-gray-100 bg-white">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <div className="flex items-center gap-3 mb-4">
                        <img 
                          src={selectedCourse.thumbnail} 
                          alt={selectedCourse.title} 
                          className="w-24 h-16 object-cover rounded-md shadow-sm"
                        />
                        <div>
                          <h4 className="text-lg font-semibold text-gray-800">{selectedCourse.title}</h4>
                          <p className="text-sm text-gray-500">{selectedCourse.author} · {selectedCourse.department || '通用'}</p>
                        </div>
                      </div>
                      
                      <div className="space-y-3">

                        <div>
                          <span className="text-xs text-gray-500">课程状态</span>
                          <p className={`text-sm font-medium ${selectedCourse.status === 'published' ? 'text-green-600' : selectedCourse.status === 'expired' ? 'text-gray-500' : 'text-yellow-600'}`}>
                            {selectedCourse.status === 'published' ? '已发布' : selectedCourse.status === 'expired' ? '已过期' : '草稿'}
                          </p>
                        </div>
                        <div>
                          <div className="flex justify-between items-center">
                            <span className="text-xs text-gray-500">要求学习时长（分钟）</span>
                            <button
                              onClick={() => setEditingDuration(true)}
                              className="text-xs text-primary hover:text-blue-700 transition-colors flex items-center gap-1"
                            >
                              <i className="fas fa-edit"></i> 编辑
                            </button>
                          </div>
                          {!editingDuration ? (
                            <p className="text-sm font-medium">{selectedCourse.duration}</p>
                          ) : (
                            <div className="mt-2 flex gap-2">
                              <input
                                type="number"
                                min="1"
                                value={editingDurationValue}
                                onChange={(e) => setEditingDurationValue(Number(e.target.value))}
                                className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    handleSaveDuration();
                                  } else if (e.key === 'Escape') {
                                    setEditingDuration(false);
                                    setEditingDurationValue(Number(selectedCourse.duration));
                                  }
                                }}
                                autoFocus
                              />
                              <button
                                onClick={handleSaveDuration}
                                className="px-3 py-2 bg-primary text-white text-sm rounded-md hover:bg-blue-600 transition-colors"
                              >
                                保存
                              </button>
                              <button
                                onClick={() => {
                                  setEditingDuration(false);
                                  setEditingDurationValue(Number(selectedCourse.duration));
                                }}
                                className="px-3 py-2 bg-gray-100 text-gray-700 text-sm rounded-md hover:bg-gray-200 transition-colors"
                              >
                                取消
                              </button>
                            </div>
                          )}
                        </div>
                        {durationSaveMessage && (
                          <p className={`text-xs mt-1 ${durationSaveMessage.type === 'success' ? 'text-green-600' : 'text-red-600'}`}>
                            {durationSaveMessage.text}
                          </p>
                        )}
                        {selectedCourse.expiryDate && (
                          <div>
                            <span className="text-xs text-gray-500">到期时间</span>
                            <p className="text-sm font-medium">{new Date(selectedCourse.expiryDate).toLocaleString()}</p>
                          </div>
                        )}
                        <div>
                          <span className="text-xs text-gray-500">目标部门</span>
                          <p className="text-sm font-medium">
                            {selectedCourse.targetDepartments && selectedCourse.targetDepartments.length > 0 
                              ? selectedCourse.targetDepartments.join(', ') 
                              : '通用'}
                          </p>
                        </div>
                      </div>
                    </div>
                    
                    {/* Course Statistics */}
                    <div>
                      <h4 className="text-md font-semibold text-gray-800 mb-4">课程统计</h4>
                      {courseStatistics && (
                        <div className="grid grid-cols-2 gap-4">
                          <div className="bg-gray-50 p-4 rounded-lg">
                            <p className="text-xs text-gray-500 mb-1">总参与者</p>
                            <p className="text-2xl font-bold text-primary">{courseStatistics.totalParticipants}</p>
                          </div>
                          <div className="bg-gray-50 p-4 rounded-lg">
                            <p className="text-xs text-gray-500 mb-1">已完成</p>
                            <p className="text-2xl font-bold text-green-600">{courseStatistics.completedParticipants}</p>
                          </div>
                          <div className="bg-gray-50 p-4 rounded-lg col-span-2">
                            <p className="text-xs text-gray-500 mb-1">完成率</p>
                            <div className="flex items-center gap-2">
                              <div className="w-full bg-gray-200 rounded-full h-3">
                                <div 
                                  className="bg-primary h-3 rounded-full" 
                                  style={{ width: `${courseStatistics.completionRate}%` }}
                                ></div>
                              </div>
                              <p className="text-sm font-medium">{courseStatistics.completionRate}%</p>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                  
                  {/* Course Description */}
                  {selectedCourse.description && (
                    <div className="mt-6">
                      <h4 className="text-md font-semibold text-gray-800 mb-2">课程简介</h4>
                      <p className="text-sm text-gray-600 whitespace-pre-line">{selectedCourse.description}</p>
                    </div>
                  )}
                </div>
                
                {/* Course Participants */}
                <div className="p-6 bg-white">
                  <div className="mb-6">
                    <h4 className="text-lg font-semibold text-gray-800">课程参与者 ({courseParticipantsTotal})</h4>
                    <div className="h-1 w-16 bg-primary rounded-full mt-2"></div>
                  </div>
                  
                  <div className="w-full max-h-72 overflow-y-auto overflow-x-hidden border border-gray-200 rounded-xl shadow-sm">
                    {courseParticipants.length > 0 ? (
                      <table className="w-full divide-y divide-gray-100">
                        <thead className="bg-gradient-to-r from-gray-50 to-gray-100 sticky top-0 z-10">
                          <tr>
                            <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider whitespace-nowrap w-1/3">
                              学员信息
                            </th>
                            <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider whitespace-nowrap w-1/6">
                              部门
                            </th>
                            <th scope="col" className="px-6 py-4 text-center text-xs font-semibold text-gray-700 uppercase tracking-wider whitespace-nowrap w-1/12">
                              进度
                            </th>
                            <th scope="col" className="px-6 py-4 text-center text-xs font-semibold text-gray-700 uppercase tracking-wider whitespace-nowrap w-1/12">
                              状态
                            </th>
                            <th scope="col" className="px-6 py-4 text-right text-xs font-semibold text-gray-700 uppercase tracking-wider whitespace-nowrap w-1/6">
                              最后更新
                            </th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-100">
                          {courseParticipants.map((participant) => (
                            <tr key={participant.id} className="hover:bg-gray-50 transition-colors duration-150">
                              <td className="px-6 py-4">
                                <div className="flex items-center space-x-4">
                                  <div className="flex-shrink-0 h-10 w-10">
                                    <img 
                                      className="h-10 w-10 rounded-full object-cover ring-2 ring-white shadow-sm" 
                                      src={participant.avatar || 'https://ui-avatars.com/api/?name=用户&background=random'} 
                                      alt=""
                                    />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="text-sm font-medium text-gray-900">{participant.userName}</div>
                                    <div className="text-xs text-gray-500 mt-0.5">{participant.userEmail}</div>
                                  </div>
                                </div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div className="text-sm text-gray-900">{participant.department}</div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div className="text-center">
                                  <div className="text-sm font-medium text-gray-900">{participant.progress}%</div>
                                  <div className="w-full bg-gray-200 rounded-full h-1.5 mt-1">
                                    <div 
                                      className={`h-1.5 rounded-full ${participant.progress === 100 ? 'bg-green-500' : 'bg-primary'}`} 
                                      style={{ width: `${participant.progress}%` }}
                                    ></div>
                                  </div>
                                </div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div className="text-center">
                                  <span className={`px-3 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${participant.status === 'completed' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}`}>
                                    {participant.status === 'completed' ? '已完成' : '进行中'}
                                  </span>
                                </div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div className="text-right text-sm text-gray-600">
                                  {participant.lastUpdated ? new Date(participant.lastUpdated).toLocaleString() : 'N/A'}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <div className="text-center py-12 text-gray-500">
                        <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                          <i className="fas fa-users text-2xl text-gray-400"></i>
                        </div>
                        <p className="text-base">暂无参与者数据</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      
      {/* Exam Details Modal */}
      {showExamDetails && selectedExam && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 animate-fade-in">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h3 className="font-semibold text-gray-800">考试详情: {selectedExam.title}</h3>
              <button onClick={() => setShowExamDetails(false)} className="text-gray-400 hover:text-gray-600">
                <i className="fas fa-times"></i>
              </button>
            </div>
            
            {isLoadingExamDetails ? (
              <div className="flex-1 flex items-center justify-center">
                <div className="text-gray-500 flex flex-col items-center">
                  <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary mb-2"></div>
                  <p>加载考试详情中...</p>
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto">
                {/* Exam Info */}
                <div className="p-6 border-b border-gray-100 bg-white">
                  <h4 className="font-bold text-gray-800 mb-4">基本信息</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm text-gray-500 mb-1">考试名称</p>
                      <p className="font-medium">{selectedExam.title}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500 mb-1">关联课程</p>
                      <p className="font-medium">{courses.find(c => c.id === selectedExam.courseId)?.title || '无关联课程'}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500 mb-1">状态</p>
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${selectedExam.derivedStatus === 'In Progress' ? 'bg-green-100 text-green-800 border-green-200' : 'bg-gray-100 text-gray-800 border-gray-200'}`}>
                        {selectedExam.derivedStatus === 'In Progress' ? '进行中' : '已关闭'}
                      </span>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500 mb-1">截止日期</p>
                      <p className="font-medium">{new Date(selectedExam.deadline).toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500 mb-1">题目数量</p>
                      <p className="font-medium">{selectedExam.totalQuestions} 题</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500 mb-1">考试时长</p>
                      <p className="font-medium">{selectedExam.durationMinutes} 分钟</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500 mb-1">及格分数</p>
                      <p className="font-medium">{selectedExam.passingScore} 分</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500 mb-1">允许尝试次数</p>
                      <p className="font-medium">{selectedExam.allowedAttempts} 次</p>
                    </div>
                  </div>
                </div>
                
                {/* Exam Statistics */}
                {examStatistics && (
                  <div className="p-6 border-b border-gray-100 bg-gray-50">
                    <h4 className="font-bold text-gray-800 mb-4">考试统计</h4>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
                      <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-100">
                        <p className="text-sm text-gray-500 mb-1">涉及人数</p>
                        <p className="text-2xl font-bold text-gray-800">{examStatistics.totalParticipants}</p>
                      </div>
                      <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-100">
                        <p className="text-sm text-gray-500 mb-1">平均分</p>
                        <p className="text-2xl font-bold text-gray-800">{(examStatistics.averageScore || 0).toFixed(1)}</p>
                      </div>
                      <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-100">
                        <p className="text-sm text-gray-500 mb-1">通过率</p>
                        <p className="text-2xl font-bold text-gray-800">{(examStatistics.passRate || 0).toFixed(1)}%</p>
                      </div>
                      <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-100">
                        <p className="text-sm text-gray-500 mb-1">完成人数</p>
                        <p className="text-2xl font-bold text-gray-800">{examStatistics.completed}</p>
                      </div>
                    </div>
                    
                    {/* Department Statistics */}
                    <h5 className="font-semibold text-gray-700 mb-3">部门统计</h5>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="bg-gray-100 text-gray-600">
                            <th className="px-4 py-2 text-left">部门</th>
                            <th className="px-4 py-2 text-left">参与人数</th>
                            <th className="px-4 py-2 text-left">平均分</th>
                            <th className="px-4 py-2 text-left">通过率</th>
                          </tr>
                        </thead>
                        <tbody>
                          {examStatistics.departmentStats.map((stat: any, index: number) => (
                            <tr key={index} className="border-b border-gray-200">
                              <td className="px-4 py-2">{stat.department}</td>
                              <td className="px-4 py-2">{stat.participantCount}</td>
                              <td className="px-4 py-2">{(stat.averageScore || 0).toFixed(1)}</td>
                              <td className="px-4 py-2">{(stat.passRate || 0).toFixed(1)}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                
                {/* Exam Questions */}
                <div className="p-6 border-b border-gray-100 bg-white">
                  <h4 className="font-bold text-gray-800 mb-4">考试题目</h4>
                  {examQuestions.length > 0 ? (
                    <div className="space-y-6">
                      {examQuestions.map((question, index) => (
                        <div key={question.id} className="border border-gray-200 rounded-lg p-4">
                          <div className="flex items-start gap-2">
                            <span className="font-medium text-primary mt-1">{index + 1}.</span>
                            <div className="flex-1">
                              <p className="font-medium mb-2">{question.text}</p>
                              <p className="text-sm text-gray-500 mb-1">类型: {question.type === 'single_choice' ? '单选题' : question.type === 'true_false' ? '判断题' : '填空题'}</p>
                              
                              {/* Options */}
                              {question.options && question.options.length > 0 && (
                                <div className="mt-2 space-y-1">
                                  {question.options.map((option: any, optIndex: number) => {
                                    const isCorrect = question.correctAnswer === option;
                                    return (
                                      <div key={optIndex} className={`px-3 py-2 rounded border ${isCorrect ? 'border-green-300 bg-green-50' : 'border-gray-200'}`}>
                                        <div className="flex items-center gap-2">
                                          {isCorrect && (
                                            <span className="text-green-500">
                                              <i className="fas fa-check-circle"></i>
                                            </span>
                                          )}
                                          <span>{option}</span>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                              
                              {/* Correct Answer */}
                              <div className="mt-2">
                                <p className="text-sm font-medium text-gray-700">正确答案:</p>
                                <p className="text-sm bg-blue-50 px-2 py-1 rounded">{question.correctAnswer}</p>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-gray-500 text-center py-4">该考试暂无题目</p>
                  )}
                </div>
                
                {/* Exam Participants */}
                <div className="p-6 bg-white">
                  <h4 className="font-bold text-gray-800 mb-4">参与学员</h4>
                  
                  {/* Participant Tabs */}
                  <div className="border-b border-gray-200 mb-4">
                    <nav className="flex space-x-8" aria-label="Tabs">
                      <button 
                        onClick={() => setParticipantTab('completed')}
                        className={`py-3 px-1 border-b-2 font-medium text-sm ${participantTab === 'completed' ? 'border-primary text-primary' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}
                      >
                        已完成 ({examParticipants.length})
                      </button>
                      <button 
                        onClick={() => setParticipantTab('pending')}
                        className={`py-3 px-1 border-b-2 font-medium text-sm ${participantTab === 'pending' ? 'border-primary text-primary' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}
                      >
                        未参与 ({pendingParticipants.length})
                      </button>
                    </nav>
                  </div>
                  
                  {participantTab === 'completed' ? (
                    /* Completed Participants */
                    examParticipants.length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="bg-gray-100 text-gray-600">
                              <th className="px-4 py-2 text-left">学员</th>
                              <th className="px-4 py-2 text-left">部门</th>
                              <th className="px-4 py-2 text-left">分数</th>
                              <th className="px-4 py-2 text-left">状态</th>
                              <th className="px-4 py-2 text-left">已用次数</th>
                              <th className="px-4 py-2 text-left">完成时间</th>
                              <th className="px-4 py-2 text-left">操作</th>
                            </tr>
                          </thead>
                          <tbody>
                            {examParticipants.map((participant, index) => (
                              <tr key={participant.id} className="border-b border-gray-200">
                                <td className="px-4 py-2">
                                  <div className="flex items-center gap-2">
                                    <img src={participant.userAvatar} className="w-6 h-6 rounded-full" alt="" />
                                    <span>{participant.userName}</span>
                                  </div>
                                </td>
                                <td className="px-4 py-2">{participant.userDepartment}</td>
                                <td className="px-4 py-2">{participant.score !== null ? participant.score.toFixed(1) : '-'}</td>
                                <td className="px-4 py-2">
                                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${participant.passed ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                                    {participant.passed ? '已通过' : '未通过'}
                                  </span>
                                </td>
                                <td className="px-4 py-2">{participant.attemptsUsed}</td>
                                <td className="px-4 py-2">{participant.dateCompleted ? new Date(participant.dateCompleted).toLocaleString() : '-'}</td>
                                <td className="px-4 py-2">
                                  <button 
                                    onClick={async () => {
                                      if (window.confirm(`确定要重置${participant.userName}的考试次数吗？`)) {
                                        setIsResettingAttempt(true);
                                        try {
                                          await examApi.resetExamAttempts(selectedExam.id, participant.userId);
                                          // Refresh participants data using the new dashboard API
                                          const dashboardData = await examApi.getExamDashboard(selectedExam.id);
                                          setExamParticipants(dashboardData.participants.completed_list);
                                          setPendingParticipants(dashboardData.participants.pending_list);
                                          alert('考试次数重置成功');
                                        } catch (error) {
                                          console.error('Failed to reset exam attempts:', error);
                                          alert('重置考试次数失败，请重试。');
                                        } finally {
                                          setIsResettingAttempt(false);
                                        }
                                      }
                                    }}
                                    disabled={isResettingAttempt}
                                    className={`px-2 py-1 text-xs rounded text-white ${isResettingAttempt ? 'bg-gray-400 cursor-not-allowed' : 'bg-primary hover:bg-blue-600'}`}
                                  >
                                    重置次数
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-gray-500 text-center py-4">暂无学员完成考试</p>
                    )
                  ) : (
                    /* Pending Participants */
                    pendingParticipants.length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="bg-gray-100 text-gray-600">
                              <th className="px-4 py-2 text-left">学员</th>
                              <th className="px-4 py-2 text-left">部门</th>
                            </tr>
                          </thead>
                          <tbody>
                            {pendingParticipants.map((participant, index) => (
                              <tr key={participant.userId} className="border-b border-gray-200">
                                <td className="px-4 py-2">
                                  <div className="flex items-center gap-2">
                                    <img src={participant.userAvatar} className="w-6 h-6 rounded-full" alt="" />
                                    <span>{participant.userName}</span>
                                  </div>
                                </td>
                                <td className="px-4 py-2">{participant.userDepartment}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-gray-500 text-center py-4">所有学员均已参与考试</p>
                    )
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminCenter;