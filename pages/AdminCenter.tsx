
import React, { useState, useEffect, useRef } from 'react';
import { Course, Exam, Question, UserProfile, UserRole, ExamResult, Tag, File as CustomFile } from '../types';
import { userApi, examApi, courseApi, questionBankApi, pointApi, tagApi, clearRequestCache, exportApi, departmentApi, fileApi } from '../services/apiService';
import { useAuth } from '../src/context/AuthContext';
import CourseResourceDrawer from '../src/components/CourseResourceDrawer';
import DocumentSelector from '../src/components/DocumentSelector';
import ImageUploader from '../src/components/ImageUploader';
import TagSelector from '../src/components/TagSelector';
import CategoryTagSelector from '../src/components/CategoryTagSelector';
import SystemLogManager from '../src/components/SystemLogManager';
import AddUserModal from '../src/components/AddUserModal';
import PasswordManagement from '../src/components/PasswordManagement';
import TaskMonitor from '../src/components/TaskMonitor';
import CourseSortManager from '../src/components/CourseSortManager';
import { toBackendType, toFrontendType, getTypeLabel, countBlanks, parseCorrectAnswer, serializeCorrectAnswer, TYPE_COLORS } from '../src/utils/questionTypeMapping';
import ExamAnalysisReportManager from '../src/components/ExamAnalysisReportManager';
import SiteDataPage from '../src/components/SiteDataPage';
import QuestionImportDialog from '../src/components/QuestionImportDialog';
import KsCheckButton from '../src/components/KsCheckButton';

// API基础URL配置 - 用于图片显示
// 使用相对路径让请求通过Vite代理，避免HTTPS证书问题
const API_BASE_URL = '';


interface AdminCenterProps {
  courses: Course[];
  onUpdateCourse: (course: Course) => void | Promise<void>;
  onDeleteCourse: (id: string) => void;
  onDeleteCoursesBulk: (ids: string[]) => Promise<void>;
  onEditDraft?: (course: Course) => void;
  onNavigate?: (tab: string) => void;
}

const AdminCenter: React.FC<AdminCenterProps> = ({ courses, onUpdateCourse, onDeleteCourse, onDeleteCoursesBulk, onEditDraft, onNavigate }) => {
  // --- Exam Data State ---
  const [exams, setExams] = useState<Exam[]>([]);
  const [isLoadingExams, setIsLoadingExams] = useState(false);
  const [examError, setExamError] = useState<string | null>(null);
  // --- Auth ---
  const { user: currentUser } = useAuth();

  const [availableDepartments, setAvailableDepartments] = useState<string[]>([]);

  const loadAvailableDepartments = async () => {
    try {
      const departments = await departmentApi.getAllDepartments();
      const names = Array.isArray(departments)
        ? departments
            .filter((department: any) => department?.name !== 'Default')
            .map((department: any) => department?.name)
            .filter((name): name is string => Boolean(name))
        : [];

      setAvailableDepartments(names);
    } catch (error: any) {
      console.warn('加载人员管理部门列表失败:', error);
    }
  };

  useEffect(() => {
    loadAvailableDepartments();
  }, []);
  
  // --- State ---
  const [activeTab, setActiveTab] = useState<'courses' | 'users' | 'exams' | 'questionBanks' | 'integral' | 'tags' | 'systemLogs' | 'passwordManagement' | 'siteData'>('courses');
  // Exam Management State
  const [examSearchTerm, setExamSearchTerm] = useState('');
  const [examFilterDept, setExamFilterDept] = useState('All');
  const [examFilterStatus, setExamFilterStatus] = useState<'All' | 'draft' | 'pending' | 'completed' | 'failed'>('All');
  const [selectedExam, setSelectedExam] = useState<Exam | null>(null);
  const selectedExamRef = useRef<Exam | null>(null);
  // 同步 ref 和 state
  useEffect(() => {
    selectedExamRef.current = selectedExam;
  }, [selectedExam]);
  const [showExamDetails, setShowExamDetails] = useState(false);
  const [examParticipants, setExamParticipants] = useState<any[]>([]);
  const [pendingParticipants, setPendingParticipants] = useState<any[]>([]);
  const [exemptParticipants, setExemptParticipants] = useState<any[]>([]);
  const [examStatistics, setExamStatistics] = useState<any>(null);
  const [isLoadingExamDetails, setIsLoadingExamDetails] = useState(false);
  const [isResettingAttempt, setIsResettingAttempt] = useState(false);
  const [isUpdatingExempt, setIsUpdatingExempt] = useState(false);
  const [participantTab, setParticipantTab] = useState<'completed' | 'pending' | 'exempt'>('completed');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Partial<Course> | null>(null);
  // Upload Guide State
  const [showUploadGuide, setShowUploadGuide] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [fileIds, setFileIds] = useState<string[]>([]);
  const [filterDept, setFilterDept] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'published' | 'expired' | 'processing'>('all');
  // Course Details State
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [showCourseDetails, setShowCourseDetails] = useState(false);
  const [isLoadingCourseDetails, setIsLoadingCourseDetails] = useState(false);
  const [courseStatistics, setCourseStatistics] = useState<any>(null);
  const [courseParticipants, setCourseParticipants] = useState<any[]>([]);
  const [courseParticipantsTotal, setCourseParticipantsTotal] = useState(0);
  const [courseParticipantsPage, setCourseParticipantsPage] = useState(1);
  const [courseParticipantsLimit] = useState(15);
  // User Search State for course owner selection
  const [ownerSearchQuery, setOwnerSearchQuery] = useState('');
  const [ownerSearchResults, setOwnerSearchResults] = useState<UserProfile[]>([]);
  const [showOwnerSearchResults, setShowOwnerSearchResults] = useState(false);
  const [isSearchingOwners, setIsSearchingOwners] = useState(false);
  const [courseFilterDept, setCourseFilterDept] = useState('All');
  const [refreshIntervalId, setRefreshIntervalId] = useState<NodeJS.Timeout | null>(null);
  // State for editing course duration
  const [editingDuration, setEditingDuration] = useState(false);
  const [editingDurationValue, setEditingDurationValue] = useState<number>(0);
  const [durationSaveMessage, setDurationSaveMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isSavingDuration, setIsSavingDuration] = useState(false);
  const [durationError, setDurationError] = useState<string>('');
  // State for editing course category
  const [pendingCategory, setPendingCategory] = useState<'required' | 'optional' | null>(null);
  const [isUpdatingCategory, setIsUpdatingCategory] = useState(false);
  // State for file preview modal
  const [showFilePreview, setShowFilePreview] = useState(false);
  const [currentPreviewFile, setCurrentPreviewFile] = useState<CustomFile | null>(null);
  const [currentPreviewUrl, setCurrentPreviewUrl] = useState<string>('');
  const [currentPreviewType, setCurrentPreviewType] = useState<'video' | 'document'>('video');
  
  // State for bulk delete functionality
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>([]);

  // Score Review State
  const [showScoreReviewModal, setShowScoreReviewModal] = useState(false);
  const [selectedExamForReview, setSelectedExamForReview] = useState<Exam | null>(null);
  const [pendingReviews, setPendingReviews] = useState<any[]>([]);
  const [reviewedScores, setReviewedScores] = useState<any[]>([]);
  const [isLoadingReviews, setIsLoadingReviews] = useState(false);
  const [reviewTab, setReviewTab] = useState<'pending' | 'reviewed'>('pending');
  const [selectedReviewIds, setSelectedReviewIds] = useState<string[]>([]);
  const [isReviewing, setIsReviewing] = useState(false);
  const [reviewScoresMap, setReviewScoresMap] = useState<Record<string, number>>({});
  const [reviewCommentsMap, setReviewCommentsMap] = useState<Record<string, string>>({});
  
  // State for delete confirmation modal
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleteMode, setDeleteMode] = useState<'single' | 'bulk'>('single');
  const [courseIdToDelete, setCourseIdToDelete] = useState<string | null>(null);
  const [isDeletingCourse, setIsDeletingCourse] = useState(false);
  const deleteInFlightRef = useRef(false);
  
  // State for resource management
  const [resourceMenuOpen, setResourceMenuOpen] = useState<string | null>(null);
  const [resourceDrawerOpen, setResourceDrawerOpen] = useState(false);
  const [currentCourseId, setCurrentCourseId] = useState<string | null>(null);
  const [resourceType, setResourceType] = useState<'exam' | 'questionBank' | null>(null);
  // 审批操作状态管理
  const [isApproving, setIsApproving] = useState<string | null>(null); // 存储正在审批的课程ID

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
  const [userFilterFrozen, setUserFilterFrozen] = useState<'All' | 'frozen' | 'unfrozen'>('All');
  // User Pagination State
  const [userPage, setUserPage] = useState(1);
  const [userLimit] = useState(10);
  const [userTotal, setUserTotal] = useState(0);
  // User Sort State
  const [userSortField, setUserSortField] = useState<'name' | 'lastActive' | null>(null);
  const [userSortOrder, setUserSortOrder] = useState<'asc' | 'desc'>('desc');
  // User Force Refresh Trigger - 用于强制刷新用户列表，确保状态变更后立即更新
  const [userForceRefreshTrigger, setUserForceRefreshTrigger] = useState(0);

  // 部门列表刷新后，重置已失效的筛选值（例如被隐藏的部门）
  useEffect(() => {
    if (availableDepartments.length === 0) return;
    if (filterDept !== 'All' && !availableDepartments.includes(filterDept)) {
      setFilterDept('All');
    }
    if (userFilterDept !== 'All' && !availableDepartments.includes(userFilterDept)) {
      setUserFilterDept('All');
    }
    if (examFilterDept !== 'All' && !availableDepartments.includes(examFilterDept)) {
      setExamFilterDept('All');
    }
  }, [availableDepartments, filterDept, userFilterDept, examFilterDept]);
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
  // Export State
  const [isExporting, setIsExporting] = useState(false);
  // Add User Modal State
  const [showAddUserModal, setShowAddUserModal] = useState(false);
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
  
  // Question Bank State
  const [questionBanks, setQuestionBanks] = useState<any[]>([]);
  const [isLoadingQuestionBanks, setIsLoadingQuestionBanks] = useState(false);
  const [showQuestionBankModal, setShowQuestionBankModal] = useState(false);
  const [selectedCourseForBank, setSelectedCourseForBank] = useState<string | null>(null);
  const [selectedQuestionBank, setSelectedQuestionBank] = useState<any | null>(null);
  const [showQuestionBankDetails, setShowQuestionBankDetails] = useState(false);
  const [bankQuestions, setBankQuestions] = useState<any[]>([]);
  const [currentBankId, setCurrentBankId] = useState<string | null>(null);
  const [isGeneratingBankQuestions, setIsGeneratingBankQuestions] = useState(false);
  const [generatedBankQuestions, setGeneratedBankQuestions] = useState<any[]>([]);
  const [showGenerateQuestionsModal, setShowGenerateQuestionsModal] = useState(false);
  const [showSaveQuestionsModal, setShowSaveQuestionsModal] = useState(false);
  const [showAddBankQuestionModal, setShowAddBankQuestionModal] = useState(false);
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [newBankQuestion, setNewBankQuestion] = useState<Question>({
    id: '',
    text: '',
    type: 'single_choice',
    options: ['', '', '', ''],
    correctAnswer: '',
    analysis: ''
  });
  const [selectedQuestionType, setSelectedQuestionType] = useState<'single' | 'multiple' | 'judgment' | 'fill' | 'fill_multi'>('single');
  const [isLoadingBankQuestions, setIsLoadingBankQuestions] = useState(false);
  // State for managing analysis expansion in generated questions
  const [analysisExpandedState, setAnalysisExpandedState] = useState<Record<string, boolean>>({});
  // Delete Bank State
  const [showDeleteBankModal, setShowDeleteBankModal] = useState(false);
  const [bankToDelete, setBankToDelete] = useState<{ id: string; name: string } | null>(null);

  // Course Sort Modal State
  const [isCourseSortModalOpen, setIsCourseSortModalOpen] = useState(false);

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
  
  // Create Exam Modal State
  const [showCreateExamModal, setShowCreateExamModal] = useState(false);
  
  // AI Exam Analysis Report Modal State
  const [showExamAnalysisModal, setShowExamAnalysisModal] = useState(false);
  const [creatingExam, setCreatingExam] = useState(false);
  const [newExamData, setNewExamData] = useState({
    title: '',
    courseId: null as string | null,
    questionBankId: null as string | null,
    durationMinutes: 30,
    allowedAttempts: 3,
    passingScore: 60,
    deadline: formatDateForInput(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)), // 7 days from now
    requireCourseCompletion: false
  });
  const [createExamError, setCreateExamError] = useState<string | null>(null);
  // 用于发布新考试模态框的专用题库列表
  const [examQuestionBanks, setExamQuestionBanks] = useState<any[]>([]);
  // 当关联课程变化时，更新可选择的题库
  useEffect(() => {
    if (showCreateExamModal && newExamData.courseId) {
      const fetchQuestionBanksByCourse = async () => {
        try {
          const data = await questionBankApi.getAllQuestionBanks({ courseId: newExamData.courseId }, 1, 100);
          setExamQuestionBanks(Array.isArray(data) ? data : (data.questionBanks || []));
        } catch (error) {
          console.error('Failed to load question banks by course:', error);
        }
      };
      fetchQuestionBanksByCourse();
    }
  }, [showCreateExamModal, newExamData.courseId]);
  // Exam Question Configuration State
  const [showExamConfigModal, setShowExamConfigModal] = useState(false);
  const [currentExamId, setCurrentExamId] = useState<string | null>(null);
  // AI Question Generation State
  const [isGeneratingQuestions, setIsGeneratingQuestions] = useState(false);
  const [countChoice, setCountChoice] = useState(5);
  const [countMultipleChoice, setCountMultipleChoice] = useState(0);
  const [countTrueFalse, setCountTrueFalse] = useState(3);
  const [countFillInBlank, setCountFillInBlank] = useState(2);
  const [countFillInBlankMulti, setCountFillInBlankMulti] = useState(0);
  const [examQuestions, setExamQuestions] = useState<Question[]>([]);
  // Manual Question Addition State
  const [isCancelling, setIsCancelling] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [generationStepMessage, setGenerationStepMessage] = useState('');
  // Extract Questions from Bank State
  const [isExtractingQuestions, setIsExtractingQuestions] = useState(false);
  const [isCancellingExtraction, setIsCancellingExtraction] = useState(false);
  const [extractionProgress, setExtractionProgress] = useState(0);
  const [countExtractChoice, setCountExtractChoice] = useState(5);
  const [countExtractMultipleChoice, setCountExtractMultipleChoice] = useState(0);
  const [countExtractTrueFalse, setCountExtractTrueFalse] = useState(3);
  const [countExtractFillInBlank, setCountExtractFillInBlank] = useState(2);
  const [countExtractFillInBlankMulti, setCountExtractFillInBlankMulti] = useState(0);
  
  // 文档基于出题状态
  const [bankSelectedDocuments, setBankSelectedDocuments] = useState<any[]>([]);
  const [bankQuestionConfig, setBankQuestionConfig] = useState({
    totalQuestions: 10,
    questionTypes: [
      { type: 'single_choice', count: 5, percentage: 50 },
      { type: 'true_false', count: 3, percentage: 30 },
      { type: 'fill_in_the_blank_single', count: 2, percentage: 20 }
    ]
  });
  const [bankGenerationTaskId, setBankGenerationTaskId] = useState<string | null>(null);
  const [isGeneratingBankByDocuments, setIsGeneratingBankByDocuments] = useState(false);
  const [showBankDocumentSelector, setShowBankDocumentSelector] = useState(false);
  const [showBankTaskMonitor, setShowBankTaskMonitor] = useState(false);
  const [bankActiveGenerationTab, setBankActiveGenerationTab] = useState<'folder' | 'document'>('folder');
  // Question Bank Stats State
  const [currentBankStats, setCurrentBankStats] = useState<{
    single: number;
    multiple: number;
    judgment: number;
    fill: number;
    fill_multi: number;
  }>({
    single: 0,
    multiple: 0,
    judgment: 0,
    fill: 0,
    fill_multi: 0
  });

  // Integral Management State
  const [integralTab, setIntegralTab] = useState<'goods' | 'orders' | 'manual' | 'users' | 'auto'>('goods');
  const [goods, setGoods] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [isLoadingGoods, setIsLoadingGoods] = useState(false);
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);
  const [goodsRefreshTrigger, setGoodsRefreshTrigger] = useState(0);
  const [showGoodModal, setShowGoodModal] = useState(false);
  const [showToggleModal, setShowToggleModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [editingGood, setEditingGood] = useState<any | null>(null);
  const [goodToToggle, setGoodToToggle] = useState<any | null>(null);
  const [goodToDelete, setGoodToDelete] = useState<any | null>(null);
  const [orderToComplete, setOrderToComplete] = useState<any | null>(null);
  const [orderToDelete, setOrderToDelete] = useState<any | null>(null);
  const [showDeleteOrderModal, setShowDeleteOrderModal] = useState(false);
  const [manualUserId, setManualUserId] = useState('');
  const [manualPoints, setManualPoints] = useState(0);
  const [manualRemark, setManualRemark] = useState('');
  const [interventionLogs, setInterventionLogs] = useState<any[]>([]);
  const [isLoadingInterventions, setIsLoadingInterventions] = useState(false);
  
  // Intervention logs pagination state
  const [interventionPage, setInterventionPage] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('interventionPage');
      return saved ? parseInt(saved, 10) : 1;
    }
    return 1;
  });
  const interventionPerPage = 6;
  
  // Save intervention page to localStorage when it changes
  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('interventionPage', interventionPage.toString());
    }
  }, [interventionPage]);
  
  // Orders pagination state
  const [ordersPage, setOrdersPage] = useState(1);
  const ordersPerPage = 10;
  
  // User points state
  const [userPoints, setUserPoints] = useState<any[]>([]);
  const [isLoadingUserPoints, setIsLoadingUserPoints] = useState(false);
  const [userPointsPage, setUserPointsPage] = useState(1);
  const userPointsPerPage = 10;
  
  // User points selection state (for batch operations)
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  
  // Deduct points modal state
  const [showDeductModal, setShowDeductModal] = useState(false);
  const [deductingUser, setDeductingUser] = useState<any>(null);
  const [deductPoints, setDeductPoints] = useState<number>(0);
  const [deductRemark, setDeductRemark] = useState('');
  
  // Clear points confirmation state
  const [showClearModal, setShowClearModal] = useState(false);
  const [clearingUser, setClearingUser] = useState<any>(null);
  const [isClearingBatch, setIsClearingBatch] = useState(false);

  // Auto point config state
  const [pointConfigs, setPointConfigs] = useState<any[]>([]);
  const [isLoadingPointConfigs, setIsLoadingPointConfigs] = useState(false);
  const [editingConfigId, setEditingConfigId] = useState<number | null>(null);
  const [editingConfigValue, setEditingConfigValue] = useState<number>(0);

  // Auto point logs state
  const [autoPointLogs, setAutoPointLogs] = useState<any[]>([]);
  const [isLoadingAutoPointLogs, setIsLoadingAutoPointLogs] = useState(false);
  const [autoPointLogsPage, setAutoPointLogsPage] = useState(1);
  const [autoPointLogsPerPage] = useState(10);
  const [autoPointLogsTotal, setAutoPointLogsTotal] = useState(0);
  const [autoPointLogsSearch, setAutoPointLogsSearch] = useState('');

  // Image upload state
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  // User Search State
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userSearchResults, setUserSearchResults] = useState<any[]>([]);
  const [isSearchingUsers, setIsSearchingUsers] = useState(false);
  const [showUserSearchResults, setShowUserSearchResults] = useState(false);

  // Tag Management State
  const [tags, setTags] = useState<Tag[]>([]);
  const [isLoadingTags, setIsLoadingTags] = useState(false);
  const [tagSearchQuery, setTagSearchQuery] = useState('');
  const [showCreateTagModal, setShowCreateTagModal] = useState(false);
  const [showEditTagModal, setShowEditTagModal] = useState(false);
  const [showDeleteTagModal, setShowDeleteTagModal] = useState(false);
  // Tag operation loading states
  const [isCreatingTag, setIsCreatingTag] = useState(false);
  const [isUpdatingTag, setIsUpdatingTag] = useState(false);
  const [isDeletingTag, setIsDeletingTag] = useState(false);
  const [isMergingTags, setIsMergingTags] = useState(false);
  const [showMergeTagModal, setShowMergeTagModal] = useState(false);
  const [editingTag, setEditingTag] = useState<Tag | null>(null);
  const [tagToDelete, setTagToDelete] = useState<Tag | null>(null);
  const [tagToMergeSource, setTagToMergeSource] = useState<Tag | null>(null);
  const [tagToMergeTarget, setTagToMergeTarget] = useState<Tag | null>(null);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState('#3B82F6');
  const PRESET_TAG_COLORS = [
    '#3B82F6', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6',
    '#EC4899', '#06B6D4', '#F97316', '#84CC16', '#6366F1'
  ];
  
  // Load question bank stats when exam config modal is opened
  useEffect(() => {
    const loadBankStats = async () => {
      if (showExamConfigModal && currentExamId) {
        try {
          // Get exam details to check if it has an associated question bank
          const examDetails = await examApi.getExamById(currentExamId);
          if (examDetails.questionBankId) {
            // Get question bank details with stats
            const bankDetails = await questionBankApi.getQuestionBankById(examDetails.questionBankId);
            if (bankDetails.questionStats) {
              setCurrentBankStats({
                single: bankDetails.questionStats.single || 0,
                multiple: bankDetails.questionStats.multiple || 0,
                judgment: bankDetails.questionStats.judgment || 0,
                fill: bankDetails.questionStats.fill || 0,
                fill_multi: bankDetails.questionStats.fill_multi || 0
              });
            }
          }
        } catch (error) {
          console.error('Failed to load question bank stats:', error);
        }
      }
    };
    loadBankStats();
  }, [showExamConfigModal, currentExamId]);
  
  // Helper function to get default expiry date (24 hours from now)
  const getDefaultExpiryDate = (): string => {
    const date = new Date();
    date.setHours(date.getHours() + 24);
    return formatDateForInput(date);
  };

  // Tag Management Functions
  const loadTags = async (forceRefresh = false) => {
    setIsLoadingTags(true);
    try {
      // 强制刷新时清除标签相关的缓存
      if (forceRefresh) {
        clearRequestCache('/tags');
      }
      const data = await tagApi.getAllTags({
        search: tagSearchQuery || undefined,
        limit: 100,
        sortBy: 'usageCount'
      });
      setTags(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Failed to load tags:', error);
      setTags([]);
    } finally {
      setIsLoadingTags(false);
    }
  };

  const handleCreateTag = async () => {
    if (!newTagName.trim()) return;
    setIsCreatingTag(true);
    try {
      const response = await tagApi.createTag(newTagName.trim(), newTagColor);
      // 立即将新标签添加到列表中，使用API返回的完整标签数据（包含创建人、ID等）
      if (response && response.tag) {
        setTags(prevTags => [response.tag, ...prevTags]);
      }
      setShowCreateTagModal(false);
      setNewTagName('');
      setNewTagColor('#3B82F6');
    } catch (error: any) {
      if (error.response?.status === 409) {
        alert('标签已存在');
      } else {
        alert('创建标签失败');
      }
    } finally {
      setIsCreatingTag(false);
    }
  };

  const handleUpdateTag = async () => {
    if (!editingTag || !newTagName.trim()) return;
    setIsUpdatingTag(true);
    try {
      const response = await tagApi.updateTag(editingTag.id, {
        name: newTagName.trim(),
        color: newTagColor
      });
      // 立即更新列表中的标签数据
      setTags(prevTags => prevTags.map(tag => 
        tag.id === editingTag.id 
          ? { ...tag, name: newTagName.trim(), color: newTagColor }
          : tag
      ));
      setShowEditTagModal(false);
      setEditingTag(null);
      setNewTagName('');
      setNewTagColor('#3B82F6');
    } catch (error: any) {
      if (error.response?.status === 409) {
        alert('标签名称已存在');
      } else {
        alert('更新标签失败');
      }
    } finally {
      setIsUpdatingTag(false);
    }
  };

  const handleDeleteTag = async () => {
    if (!tagToDelete) return;
    setIsDeletingTag(true);
    try {
      await tagApi.deleteTag(tagToDelete.id);
      // 立即从列表中移除被删除的标签
      setTags(prevTags => prevTags.filter(tag => tag.id !== tagToDelete.id));
      setShowDeleteTagModal(false);
      setTagToDelete(null);
    } catch (error) {
      alert('删除标签失败');
    } finally {
      setIsDeletingTag(false);
    }
  };

  const handleMergeTags = async () => {
    if (!tagToMergeSource || !tagToMergeTarget) return;
    setIsMergingTags(true);
    try {
      const response = await tagApi.mergeTags(tagToMergeSource.id, tagToMergeTarget.id);
      // 立即更新列表：删除源标签，更新目标标签的使用次数
      setTags(prevTags => {
        // 从列表中移除被合并的源标签
        const filteredTags = prevTags.filter(tag => tag.id !== tagToMergeSource.id);
        // 更新目标标签的使用次数（如果API返回了更新后的数据）
        if (response && response.targetTag) {
          return filteredTags.map(tag => 
            tag.id === tagToMergeTarget.id 
              ? { ...tag, usageCount: response.targetTag.usageCount }
              : tag
          );
        }
        return filteredTags;
      });
      setShowMergeTagModal(false);
      setTagToMergeSource(null);
      setTagToMergeTarget(null);
    } catch (error) {
      alert('合并标签失败');
    } finally {
      setIsMergingTags(false);
    }
  };

  // Load tags when tag tab is active
  useEffect(() => {
    if (activeTab === 'tags') {
      // 切换到标签管理界面时强制清除缓存并获取最新数据
      loadTags(true);
    }
  }, [activeTab, tagSearchQuery]);

  // Exam Question Configuration Functions
  
  // Generate questions using AI - 根据题目数量动态调整时间
  const handleGenerateQuestions = async () => {
    if (!currentExamId) return;
    
    setIsGeneratingQuestions(true);
    setGenerationProgress(0);
    setGenerationStepMessage('');
    
    // 生成随机时间间隔的辅助函数
    const randomDuration = (min: number, max: number) => 
      Math.floor(Math.random() * (max - min + 1)) + min;
    
    // 计算每道题的基础生成时间（毫秒）- 根据实际经验：每道题3-10秒
    const baseTimePerQuestion = 3500; // 每道题基础3.5秒
    const maxTimePerQuestion = 8000;  // 每道题最多8秒
    
    // 根据题目数量计算生成时间
    const calculateGenerationTime = (count: number) => {
      const efficiencyFactor = Math.max(0.65, 1 - (count - 1) * 0.03);
      const minTime = Math.max(3000, count * baseTimePerQuestion * efficiencyFactor);
      const maxTime = Math.max(5000, count * maxTimePerQuestion * efficiencyFactor);
      return { minTime: Math.floor(minTime), maxTime: Math.floor(maxTime) };
    };
    
    // 定义真实的出题步骤和进度
    const generationSteps = [
      { progress: 3, message: '正在初始化出题引擎...', minDuration: 400, maxDuration: 800 },
      { progress: 8, message: '正在验证参数配置...', minDuration: 300, maxDuration: 600 },
      { progress: 15, message: '正在查询考试信息...', minDuration: 500, maxDuration: 1000 },
      { progress: 22, message: '正在连接知识库...', minDuration: 600, maxDuration: 1200 },
      { progress: 30, message: '正在搜索相关文档片段...', minDuration: 1000, maxDuration: 2000 },
      { progress: 38, message: '正在分析文档内容...', minDuration: 800, maxDuration: 1500 },
      { progress: 45, message: '正在提取关键知识点...', minDuration: 600, maxDuration: 1200 },
    ];
    
    // 根据题型动态添加步骤
    let currentProgress = 45;
    const totalTypes = (countChoice > 0 ? 1 : 0) + (countMultipleChoice > 0 ? 1 : 0) + (countTrueFalse > 0 ? 1 : 0) + (countFillInBlank > 0 ? 1 : 0) + (countFillInBlankMulti > 0 ? 1 : 0);
    const progressPerType = 35 / (totalTypes * 2 + 1);

    if (countChoice > 0) {
      const timeChoice = calculateGenerationTime(countChoice);
      currentProgress += progressPerType;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在准备单选题模板...`,
        minDuration: 500,
        maxDuration: 1000
      });
      currentProgress += progressPerType * 1.5;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在生成 ${countChoice} 道单选题（调用AI模型）...`,
        minDuration: timeChoice.minTime,
        maxDuration: timeChoice.maxTime
      });
    }

    if (countMultipleChoice > 0) {
      const timeMultiple = calculateGenerationTime(countMultipleChoice);
      currentProgress += progressPerType;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在准备多选题模板...`,
        minDuration: 500,
        maxDuration: 1000
      });
      currentProgress += progressPerType * 1.5;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在生成 ${countMultipleChoice} 道多选题（调用AI模型）...`,
        minDuration: timeMultiple.minTime,
        maxDuration: timeMultiple.maxTime
      });
    }

    if (countTrueFalse > 0) {
      const timeTrueFalse = calculateGenerationTime(countTrueFalse);
      currentProgress += progressPerType;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在准备判断题模板...`,
        minDuration: 400,
        maxDuration: 800
      });
      currentProgress += progressPerType * 1.5;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在生成 ${countTrueFalse} 道判断题（调用AI模型）...`,
        minDuration: timeTrueFalse.minTime,
        maxDuration: timeTrueFalse.maxTime
      });
    }

    if (countFillInBlank > 0) {
      const timeFillBlank = calculateGenerationTime(countFillInBlank);
      currentProgress += progressPerType;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在准备单空填空题模板...`,
        minDuration: 400,
        maxDuration: 800
      });
      currentProgress += progressPerType * 1.5;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在生成 ${countFillInBlank} 道单空填空题（调用AI模型）...`,
        minDuration: timeFillBlank.minTime,
        maxDuration: timeFillBlank.maxTime
      });
    }

    if (countFillInBlankMulti > 0) {
      const timeFillMulti = calculateGenerationTime(countFillInBlankMulti);
      currentProgress += progressPerType;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在准备多空填空题模板...`,
        minDuration: 400,
        maxDuration: 800
      });
      currentProgress += progressPerType * 1.5;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在生成 ${countFillInBlankMulti} 道多空填空题（调用AI模型）...`,
        minDuration: timeFillMulti.minTime,
        maxDuration: timeFillMulti.maxTime
      });
    }

    // 最后阶段 - 根据总题目数量调整解析时间
    const totalQuestions = countChoice + countMultipleChoice + countTrueFalse + countFillInBlank + countFillInBlankMulti;
    const parseTime = Math.max(600, totalQuestions * 100);
    const formatTime = Math.max(500, totalQuestions * 80);
    
    generationSteps.push(
      { progress: 82, message: '正在解析AI返回结果...', minDuration: parseTime, maxDuration: parseTime * 1.5 },
      { progress: 87, message: '正在格式化题目数据...', minDuration: formatTime, maxDuration: formatTime * 1.5 },
      { progress: 91, message: '正在验证题目完整性...', minDuration: 400, maxDuration: 800 },
      { progress: 95, message: '正在优化题目展示...', minDuration: 300, maxDuration: 600 },
      { progress: 98, message: '正在完成最后处理...', minDuration: 400, maxDuration: 800 }
    );
    
    let currentStep = 0;
    let isCancelled = false;
    let apiResponse: any = null;
    let apiCompleted = false;
    
    // 执行进度更新
    const executeStep = async () => {
      if (isCancelled || currentStep >= generationSteps.length) {
        if (apiCompleted && apiResponse) {
          finalizeGeneration();
        }
        return;
      }
      
      const step = generationSteps[currentStep];
      setGenerationProgress(step.progress);
      setGenerationStepMessage(step.message);
      
      currentStep++;
      const duration = randomDuration(step.minDuration, step.maxDuration);
      
      if (currentStep < generationSteps.length) {
        setTimeout(executeStep, duration);
      } else {
        if (apiCompleted && apiResponse) {
          setTimeout(() => finalizeGeneration(), duration);
        }
      }
    };
    
    // 完成生成并更新数据
    const finalizeGeneration = () => {
      if (!apiResponse || !apiResponse.questions || !Array.isArray(apiResponse.questions)) {
        alert('生成的题目数据格式不正确');
        setIsGeneratingQuestions(false);
        setGenerationProgress(0);
        setGenerationStepMessage('');
        return;
      }
      
      // Map AI response to our Question structure
      const formattedQuestions: Question[] = apiResponse.questions.map((q: any, idx: number) => ({
          id: Date.now() + idx.toString(),
          text: q.text,
          type: q.type || 'single_choice',
          options: q.options || [],
          correctAnswer: q.correctAnswer,
          analysis: q.analysis || ''
      }));
      
      setExamQuestions(formattedQuestions);
      
      // 显示100%完成状态
      setGenerationProgress(100);
      setGenerationStepMessage('生成完成！');
      
      // 延迟关闭进度条
      setTimeout(() => {
        setIsGeneratingQuestions(false);
        setGenerationProgress(0);
        setGenerationStepMessage('');
      }, 800);
    };
    
    // 开始执行步骤
    executeStep();
    
    try {
      // Get exam details first to get the courseId
      const examDetails = await examApi.getExamById(currentExamId);
      
      // Call AI question generation service with extended timeout (180 seconds)
      apiResponse = await examApi.generateExam({
        courseId: examDetails.courseId,
        countChoice,
        countTrueFalse,
        countFillInBlank
      }, { timeout: 180000 });
      
      apiCompleted = true;
      
      // 如果进度动画已经完成，立即 finalize
      if (currentStep >= generationSteps.length) {
        finalizeGeneration();
      }
      // 否则等待进度动画自然完成
      
    } catch (error) {
      isCancelled = true;
      console.error('Failed to generate questions:', error);
      setIsGeneratingQuestions(false);
      setGenerationProgress(0);
      setGenerationStepMessage('');
    }
  };
  
  // Add empty question manually
  const addEmptyQuestion = () => {
      setExamQuestions([...examQuestions, {
          id: Date.now().toString(),
          text: '',
          type: 'single_choice',
          options: ['', '', '', ''],
          correctAnswer: '',
          analysis: ''
      }]);
  };
  
  // Update question details
  const updateQuestion = (id: string, field: keyof Question, value: any) => {
      setExamQuestions(examQuestions.map(q => 
          q.id === id ? { ...q, [field]: value } : q
      ));
  };
  
  // Remove question
  const removeQuestion = (id: string) => {
      setExamQuestions(examQuestions.filter(q => q.id !== id));
  };
  
  // Cancel question generation
  const handleCancelGeneration = () => {
    setIsCancelling(true);
    // Here we would normally call abortController.abort() to cancel the actual AI request
    // Since we're using a mock service, we'll just simulate cancellation
    setTimeout(() => {
      setIsGeneratingQuestions(false);
      setGenerationProgress(0);
      setIsCancelling(false);
    }, 500);
  };
  
  // Extract questions from question bank
  const handleExtractQuestionsFromBank = async () => {
    if (!currentExamId) return;
    
    // Get exam details to check if it has an associated question bank
    const examDetails = await examApi.getExamById(currentExamId);
    if (!examDetails.questionBankId) {
      alert('该考试未关联题库，请先关联题库再抽取题目');
      return;
    }
    
    setIsExtractingQuestions(true);
    setExtractionProgress(0);
    
    // Simulate progress for better UX
    const progressInterval = setInterval(() => {
      setExtractionProgress(prev => {
        if (prev >= 90) return prev;
        return prev + 10;
      });
    }, 500);
    
    try {
      // Call API to extract questions from bank
      const extractedQuestions = await questionBankApi.extractQuestionsFromBank(examDetails.questionBankId, {
        countSingle: countExtractChoice,
        countMultiple: countExtractMultipleChoice,
        countJudgment: countExtractTrueFalse,
        countFill: countExtractFillInBlank,
        countFillMulti: countExtractFillInBlankMulti
      });
      
      // Clear progress interval
      clearInterval(progressInterval);
      setExtractionProgress(100);
      
      // Map extracted questions to our Question structure
      const formattedQuestions: Question[] = extractedQuestions.questions.map((q: any, idx: number) => ({
          id: Date.now() + idx.toString(),
          text: q.text,
          type: q.type || 'single_choice',
          options: q.options || [],
          correctAnswer: q.correctAnswer,
          analysis: q.analysis || ''
      }));
      
      // Add extracted questions to existing exam questions (not overriding)
      setExamQuestions(prev => [...prev, ...formattedQuestions]);
      setIsExtractingQuestions(false);
      
      // Show feedback to user
      const { extractedCounts, availableCounts } = extractedQuestions;
      let feedbackMessage = '';
      if (extractedCounts.single < countExtractChoice) {
        feedbackMessage += `单选题：题库中有${availableCounts.single}题，成功抽取${extractedCounts.single}题\n`;
      }
      if (extractedCounts.multiple < countExtractMultipleChoice) {
        feedbackMessage += `多选题：题库中有${availableCounts.multiple}题，成功抽取${extractedCounts.multiple}题\n`;
      }
      if (extractedCounts.judgment < countExtractTrueFalse) {
        feedbackMessage += `判断题：题库中有${availableCounts.judgment}题，成功抽取${extractedCounts.judgment}题\n`;
      }
      if (extractedCounts.fill < countExtractFillInBlank) {
        feedbackMessage += `单空填空题：题库中有${availableCounts.fill}题，成功抽取${extractedCounts.fill}题\n`;
      }
      if (extractedCounts.fill_multi < countExtractFillInBlankMulti) {
        feedbackMessage += `多空填空题：题库中有${availableCounts.fill_multi}题，成功抽取${extractedCounts.fill_multi}题\n`;
      }
      if (feedbackMessage) {
        alert(feedbackMessage.trim());
      } else {
        alert(`成功从题库中抽取${formattedQuestions.length}题`);
      }
    } catch (error) {
      clearInterval(progressInterval);
      console.error('Failed to extract questions from bank:', error);
      setIsExtractingQuestions(false);
    }
  };
  
  // Cancel question extraction
  const handleCancelExtraction = () => {
    setIsCancellingExtraction(true);
    // Here we would normally call abortController.abort() to cancel the actual API request
    // Since we're using a mock service, we'll just simulate cancellation
    setTimeout(() => {
      setIsExtractingQuestions(false);
      setExtractionProgress(0);
      setIsCancellingExtraction(false);
    }, 500);
  };
  
  // Save exam questions
  const saveExamQuestions = async () => {
    if (!currentExamId) return;
    
    // Check if there are at least one valid question
    if (examQuestions.length === 0) {
      setCreateExamError('考试题库中必须至少存在一道有效题目才能保存考试配置');
      alert('考试题库中必须至少存在一道有效题目才能保存考试配置');
      return;
    }
    
    try {
      // Update exam with questions and set status to pending (published)
      await examApi.updateExam(currentExamId, { questions: examQuestions, status: 'pending' });
      
      // Close the modal
      setShowExamConfigModal(false);
      
      // Refresh exams list
      const examsResponse = await examApi.getAllExams({}, examPage, examLimit);
      const allExams = [...(examsResponse.pendingExams || []), ...(examsResponse.historyExams || [])];
      setExams(allExams);
      setExamTotal(examsResponse.total);
      
      alert('考试题目配置成功！');
    } catch (error) {
      console.error('Failed to save exam questions:', error);
      alert('保存考试题目失败，请重试。');
    }
  };
  
  // Check and update course expiration status when component mounts or courses change
  useEffect(() => {
    const checkCourseExpiration = async () => {
      const now = new Date();
      for (const course of courses) {
        if (course.status === 'published' && course.expiryDate) {
          const expiryDate = new Date(course.expiryDate);
          if (now > expiryDate) {
            try {
              // Update course status to expired
              await onUpdateCourse({ ...course, status: 'expired' });
              console.log(`Course ${course.title} has expired and status updated`);
            } catch (error) {
              console.error(`Failed to update expired status for course ${course.title}:`, error);
            }
          }
        }
      }
    };
    
    checkCourseExpiration();
    
    // Set up interval to check every hour
    const intervalId = setInterval(checkCourseExpiration, 60 * 60 * 1000);
    
    return () => clearInterval(intervalId);
  }, [courses, onUpdateCourse]);

  // --- Load Users from API ---
  // 使用ref来追踪是否是强制刷新（由userForceRefreshTrigger触发）
  const prevRefreshTriggerRef = useRef(userForceRefreshTrigger);
  const isForceRefreshRef = useRef(false);

  useEffect(() => {
    // 检测是否是由userForceRefreshTrigger变化触发的刷新
    if (prevRefreshTriggerRef.current !== userForceRefreshTrigger) {
      isForceRefreshRef.current = true;
      prevRefreshTriggerRef.current = userForceRefreshTrigger;
    } else {
      isForceRefreshRef.current = false;
    }

    const fetchUsers = async () => {
      setIsLoadingUsers(true);
      setUsersError(null);
      try {
        // Add pagination, filter and sort parameters to API call
        // 如果是强制刷新，传递forceRefresh=true以绕过缓存
        const usersData = await userApi.getAllUsers(userPage, userLimit, {
          search: userSearch,
          department: userFilterDept,
          role: userFilterRole,
          status: userFilterStatus,
          frozen: userFilterFrozen === 'All' ? undefined : userFilterFrozen,
          sortField: userSortField,
          sortOrder: userSortOrder
        }, isForceRefreshRef.current);
        // Map backend user data to UserProfile format
        const formattedUsers: UserProfile[] = usersData.users.map((user: any) => ({
          id: user.id,
          name: user.name,
          email: user.email,
          avatar: user.avatar,
          department: user.department,
          role: user.role,
          status: user.is_active ? 'active' : 'suspended',
          isFrozen: user.isFrozen || false,
          lastActive: user.lastActive ? new Date(user.lastActive).toLocaleString() : 'Never'
        }));
        setUsers(formattedUsers);
        // Update total users count
        setUserTotal(usersData.total);
      } catch (error: any) {
        console.error('Failed to fetch users:', error);
        // Handle 403 Forbidden error gracefully for non-admin users
        if (error.message === 'Insufficient permissions' || error.message.includes('403')) {
          // Non-admin users don't have permission to view all users
          // Clear users list and don't show error message
          setUsers([]);
          setUserTotal(0);
          setUsersError(null);
        } else {
          // For other errors, show error message
          setUsersError('Failed to load users. Please try again.');
        }
      } finally {
        setIsLoadingUsers(false);
      }
    };

    // Only fetch users if current user is an admin
    const isAdmin = currentUser?.role === 'ENTERPRISE_ADMIN' || currentUser?.role === 'ADMIN';
    if (isAdmin) {
      fetchUsers();
    }
  }, [userPage, userLimit, userSearch, userFilterDept, userFilterRole, userFilterStatus, userFilterFrozen, userSortField, userSortOrder, currentUser?.role, userForceRefreshTrigger]);

  // 监听标签页切换，当用户切换回页面时强制刷新用户列表
  // 这确保冻结状态等关键数据始终显示最新值
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        // 页面重新可见时，强制刷新用户列表
        console.log('Page became visible, refreshing user list...');
        setUserForceRefreshTrigger(prev => prev + 1);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // --- Search Owner for Course ---
  const handleSearchOwner = async (query: string) => {
    setOwnerSearchQuery(query);
    if (query.trim() === '') {
      setOwnerSearchResults([]);
      return;
    }
    
    setIsSearchingOwners(true);
    try {
      // Call user API to search users
      const usersData = await userApi.getAllUsers(1, 20, {
        search: query,
        status: 'active'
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
        isFrozen: user.isFrozen || false,
        lastActive: user.lastActive ? new Date(user.lastActive).toLocaleString() : 'Never'
      }));
      setOwnerSearchResults(formattedUsers);
      setShowOwnerSearchResults(true);
    } catch (error: any) {
      console.error('Failed to search users:', error);
      // Handle 403 Forbidden error gracefully for non-admin users
      if (error.message === 'Insufficient permissions' || error.message.includes('403')) {
        // For non-admin users, we can still allow them to search by using a different approach
        // Or we can just show an empty list and let them know they don't have permission
        setOwnerSearchResults([]);
        // Don't show error message to avoid confusing users
      } else {
        // For other errors, show error message
        setOwnerSearchResults([]);
      }
    } finally {
      setIsSearchingOwners(false);
    }
  };
  
  // --- Select Owner for Course ---
  const handleSelectOwner = (user: UserProfile) => {
    setEditingCourse(prev => ({
      ...prev,
      ownerId: user.id,
      ownerName: user.name,
      department: user.department
    }));
    setOwnerSearchQuery(user.name);
    setShowOwnerSearchResults(false);
  };
  
  // Reset to first page when filters change
  useEffect(() => {
    setUserPage(1);
  }, [userSearch, userFilterDept, userFilterRole, userFilterStatus, userFilterFrozen]);

  // Handle sort toggle for user list
  const handleUserSort = (field: 'name' | 'lastActive') => {
    if (userSortField === field) {
      // Toggle order if same field
      setUserSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      // Set new field with default desc order
      setUserSortField(field);
      setUserSortOrder('desc');
    }
    // Reset to first page when sort changes
    setUserPage(1);
  };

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

  // --- Load Question Banks from API ---
  useEffect(() => {
    const fetchQuestionBanks = async () => {
      setIsLoadingQuestionBanks(true);
      try {
        const banksData = await questionBankApi.getAllQuestionBanks({}, 1, 100);
        setQuestionBanks(Array.isArray(banksData) ? banksData : (banksData.questionBanks || []));
      } catch (error) {
        console.error('Failed to fetch question banks:', error);
      } finally {
        setIsLoadingQuestionBanks(false);
      }
    };
    
    fetchQuestionBanks();
  }, []);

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
    
    // Always open edit modal directly for all courses
    // Upload guide is no longer needed as VideoCreation handles resource uploads
    setIsModalOpen(true);
  };

  const handleSaveCourse = async () => {
    if (!editingCourse || !editingCourse.title) return;

    // Prepare course data
    const courseData: Course = {
      ...editingCourse,
      // For new courses, set status to draft
      status: editingCourse.id ? editingCourse.status : 'draft',
      // Ensure targetDepartments and target_departments are consistent
      targetDepartments: editingCourse.targetDepartments || editingCourse.target_departments || [],
      target_departments: editingCourse.target_departments || editingCourse.targetDepartments || [],
      // Set default values for new courses
      type: editingCourse.type || 'video',
      thumbnail: editingCourse.thumbnail || '/default-course.png',
      duration: editingCourse.duration || 0,
      // Ensure author and ownerName are consistent
      author: editingCourse.author || editingCourse.ownerName || currentUser?.name || 'System',
      ownerName: editingCourse.ownerName || editingCourse.author || currentUser?.name || 'System',
      // Set ownerId to current user if author is current user and ownerId is not explicitly set
      ownerId: editingCourse.ownerId || (editingCourse.author === currentUser?.name ? currentUser?.id : undefined),
      createdAt: editingCourse.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    } as Course;

    try {
      // Notify parent component to handle course creation/update
      // Parent component (App.tsx) will handle the API call and state update
      await onUpdateCourse(courseData);

      // Save course tags if course has tags
      // Note: For new courses, we need to get the course ID from the parent component
      // The parent should handle tag saving or we need to refactor this
      if (editingCourse.tags && editingCourse.tags.length > 0 && editingCourse.id) {
        const tagIds = editingCourse.tags.map(tag => tag.id);
        await tagApi.setCourseTags(editingCourse.id, tagIds);
      }

      // Show success message based on whether it's a new course or update
      if (editingCourse.id) {
        alert('课程更新成功');
      } else {
        alert('课程创建成功');
      }

      // Close modal and clear editing state
      setIsModalOpen(false);
      setEditingCourse(null);
      // Clear any uploaded files
      setUploadedFiles([]);
      setFileIds([]);
    } catch (error) {
      console.error('Failed to save course:', error);
      alert('保存课程失败，请重试');
    }
  };

  const handleDeleteClick = (id: string) => {
    // Open delete confirmation modal for single course
    setDeleteMode('single');
    setCourseIdToDelete(id);
    setIsDeleteModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    // 防止请求进行中重复点击：删除会清理知识库资源，旧实现可能耗时数十秒，
    // 多次点击会重复发起删除并弹出多个成功提示。
    if (deleteInFlightRef.current) return;

    const isBulk = deleteMode === 'bulk';
    const idsToDelete = isBulk
      ? [...selectedCourseIds]
      : (courseIdToDelete ? [courseIdToDelete] : []);

    if (idsToDelete.length === 0) {
      setIsDeleteModalOpen(false);
      return;
    }

    deleteInFlightRef.current = true;
    setIsDeletingCourse(true);

    try {
      if (isBulk) {
        // Delete multiple courses
        await onDeleteCoursesBulk(idsToDelete);
        alert(`成功删除 ${idsToDelete.length} 门课程`);
        setSelectedCourseIds([]);
      } else {
        // Delete single course
        await onDeleteCourse(idsToDelete[0]);
        alert('课程删除成功');
      }
      setIsDeleteModalOpen(false);
    } catch (error: any) {
      console.error('Failed to delete course(s):', error);
      alert(`删除失败: ${error.message || '未知错误'}`);
      setIsDeleteModalOpen(false);
    } finally {
      deleteInFlightRef.current = false;
      setIsDeletingCourse(false);
    }
  };

  const handleCancelDelete = () => {
    if (deleteInFlightRef.current) return;
    setIsDeleteModalOpen(false);
    setCourseIdToDelete(null);
  };
  
  // Bulk delete handlers
  const handleSelectCourse = (id: string) => {
    setSelectedCourseIds(prev => {
      if (prev.includes(id)) {
        return prev.filter(courseId => courseId !== id);
      } else {
        return [...prev, id];
      }
    });
  };
  
  const handleSelectAll = () => {
    if (selectedCourseIds.length === currentPageCourses.length) {
      // Deselect all
      setSelectedCourseIds([]);
    } else {
      // Select all
      setSelectedCourseIds(currentPageCourses.map(course => course.id));
    }
  };
  
  const handleBulkDeleteClick = async () => {
    console.log('handleBulkDeleteClick called');
    console.log('selectedCourseIds:', selectedCourseIds);
    
    if (selectedCourseIds.length === 0) {
      alert('请先选择要删除的课程');
      return;
    }
    
    // Open delete confirmation modal for bulk courses
    setDeleteMode('bulk');
    setIsDeleteModalOpen(true);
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
  const fetchCourseParticipants = async (courseId: string, page: number = 1) => {
    try {
      const participantsData = await courseApi.getCourseParticipants(courseId, { department: 'All', page, limit: courseParticipantsLimit });
      setCourseParticipants(participantsData.participants);
      setCourseParticipantsTotal(participantsData.total);
    } catch (error) {
      console.error('Failed to fetch course participants:', error);
    }
  };

  const handleGetCourseDetails = async (course: Course) => {
    setIsLoadingCourseDetails(true);
    setSelectedCourse(course);
    setEditingDurationValue(Number(course.duration));
    try {
      // Fetch course statistics
      const statsData = await courseApi.getCourseStatistics(course.id);
      setCourseStatistics(statsData);

      // Fetch course participants (reset to page 1)
      if (courseParticipantsPage !== 1) {
        setCourseParticipantsPage(1);
        // page change will trigger useEffect to fetch
      } else {
        await fetchCourseParticipants(course.id, 1);
      }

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

    // Clear previous error
    setDurationError('');

    // Validate input - minimum 2 minutes
    if (editingDurationValue < 2) {
      setDurationError('要求学习时长不能少于2分钟');
      return;
    }

    setIsSavingDuration(true);

    try {
      // Update course duration and get updated course data from backend
      const response = await courseApi.updateCourse(selectedCourse.id, {
        duration: editingDurationValue
      });

      // Backend returns { message: '...', course: courseData }
      const updatedCourse = response?.course || response;

      // Update local state with the data returned from backend
      // Merge with existing selectedCourse to preserve statistics and other data
      if (updatedCourse) {
        setSelectedCourse(prev => prev ? { ...prev, ...updatedCourse } : updatedCourse);
        // Update editing duration value to match the updated course
        setEditingDurationValue(Number(updatedCourse.duration));
      }

      // Notify parent component to update courses list
      onUpdateCourse({
        ...selectedCourse,
        duration: editingDurationValue
      });

      // Show success message
      setDurationSaveMessage({ type: 'success', text: '要求学习时长已成功更新' });

      // Exit editing mode
      setEditingDuration(false);

      // Clear message after 3 seconds
      setTimeout(() => {
        setDurationSaveMessage(null);
      }, 3000);
    } catch (error: any) {
      console.error('Failed to update course duration:', error);
      const errorMessage = error?.message || '更新失败，请重试';
      setDurationSaveMessage({ type: 'error', text: errorMessage });
    } finally {
      setIsSavingDuration(false);
    }
  };

  // Handle cancel editing duration
  const handleCancelEditDuration = () => {
    setEditingDuration(false);
    setDurationError('');
    if (selectedCourse) {
      setEditingDurationValue(Number(selectedCourse.duration));
    }
  };

  // Handle update course category
  const handleUpdateCategory = async () => {
    if (!selectedCourse || pendingCategory === undefined) return;

    setIsUpdatingCategory(true);
    try {
      const response = await courseApi.updateCourse(selectedCourse.id, {
        ...selectedCourse,
        category: pendingCategory
      });

      // Backend returns { message: '...', course: courseData }
      const updatedCourse = response?.course || response;

      // Update local state with the data returned from backend
      if (updatedCourse) {
        setSelectedCourse(prev => prev ? { ...prev, ...updatedCourse } : updatedCourse);
      } else {
        // Fallback to local update if backend doesn't return course data
        setSelectedCourse({
          ...selectedCourse,
          category: pendingCategory
        });
      }

      // Show success message
      const successToast = document.createElement('div');
      successToast.className = 'fixed top-4 right-4 bg-green-100 text-green-700 px-4 py-2 rounded-lg shadow-md flex items-center gap-2 z-50 animate-fade-in';
      successToast.innerHTML = '<i class="fas fa-check-circle"></i> 课程分类更新成功';
      document.body.appendChild(successToast);
      setTimeout(() => {
        successToast.remove();
      }, 3000);

      // Notify parent component to update courses list
      onUpdateCourse({
        ...selectedCourse,
        category: pendingCategory
      });

      // Clear pending category after successful update
      setPendingCategory(undefined);
    } catch (error) {
      console.error('更新课程分类失败:', error);
      // Show error message
      const errorToast = document.createElement('div');
      errorToast.className = 'fixed top-4 right-4 bg-red-100 text-red-700 px-4 py-2 rounded-lg shadow-md flex items-center gap-2 z-50 animate-fade-in';
      errorToast.innerHTML = '<i class="fas fa-exclamation-circle"></i> 课程分类更新失败';
      document.body.appendChild(errorToast);
      setTimeout(() => {
        errorToast.remove();
      }, 3000);
    } finally {
      setIsUpdatingCategory(false);
    }
  };

  // Handle select category (set pending)
  const handleSelectCategory = (category: 'required' | 'optional' | null) => {
    setPendingCategory(category);
  };

  // Handle cancel category change
  const handleCancelCategoryChange = () => {
    setPendingCategory(undefined);
  };

  // Handle file preview
  const handlePreviewFile = (file: CustomFile | null, url: string, type: 'video' | 'document') => {
    setCurrentPreviewFile(file);
    setCurrentPreviewUrl(url);
    setCurrentPreviewType(type);
    setShowFilePreview(true);
  };

  // 预览弹窗底部下载：有文件ID时走接口（带权限校验），否则退回直链
  const handlePreviewDownload = async () => {
    const file = currentPreviewFile;
    const fallbackName = file?.originalName || 'file';
    if (file?.id) {
      try {
        const { blob, fileName } = await fileApi.downloadFile(file.id, fallbackName);
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
      } catch (error: any) {
        console.error('下载失败:', error);
        alert(error?.message || '下载失败，请稍后重试');
      }
      return;
    }
    const link = document.createElement('a');
    link.href = currentPreviewUrl;
    link.download = fallbackName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };
  
  // Simple Video Preview Component
  const SimpleVideoPreview: React.FC<{ src: string; title: string }> = ({ src, title }) => {
    return (
      <div className="w-full h-full flex flex-col">
        <h3 className="text-lg font-semibold text-gray-800 mb-4">视频预览: {title}</h3>
        <div className="flex-1 bg-black rounded-lg overflow-hidden">
          <video 
            src={src} 
            controls 
            className="w-full h-full object-contain"
            title={title}
          />
        </div>
      </div>
    );
  };
  
  // Enhanced Document Preview Component
  const EnhancedDocumentPreview: React.FC<{ src: string; title: string; fileId?: string; isDownloadable?: boolean }> = ({ src, title, fileId, isDownloadable }) => {
    const [zoom, setZoom] = useState(100);
    const [previewInfo, setPreviewInfo] = useState<{
      canPreview: boolean;
      kind: 'passthrough' | 'convert' | null;
      previewUrl?: string;
      reason?: string;
    } | null>(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [downloading, setDownloading] = useState(false);

    useEffect(() => {
      let cancelled = false;

      if (!fileId) {
        setPreviewInfo({ canPreview: !!src, kind: 'passthrough', previewUrl: src });
        return;
      }

      setPreviewLoading(true);
      fileApi.getPreviewInfo(fileId)
        .then(info => {
          if (!cancelled) setPreviewInfo(info);
        })
        .catch(error => {
          if (cancelled) return;
          console.error('获取预览信息失败:', error);
          // 兜底：预览接口不可用时，PDF/图片仍可直接用原始地址内联展示，
          // 避免后端接口异常导致所有文档都无法预览。
          const directlyViewable = /\.(pdf|png|jpe?g|webp|gif|bmp|svg|txt)$/i.test((src || '').split('?')[0]);
          if (directlyViewable && src) {
            setPreviewInfo({ canPreview: true, kind: 'passthrough', previewUrl: src });
          } else {
            setPreviewInfo({ canPreview: false, kind: null, reason: '获取预览信息失败，请稍后重试' });
          }
        })
        .finally(() => {
          if (!cancelled) setPreviewLoading(false);
        });

      return () => {
        cancelled = true;
      };
    }, [fileId, src]);

    const handleDownload = async () => {
      if (fileId) {
        try {
          setDownloading(true);
          const { blob, fileName } = await fileApi.downloadFile(fileId, title);
          const url = window.URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = fileName;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          window.URL.revokeObjectURL(url);
        } catch (error: any) {
          console.error('下载失败:', error);
          alert(error?.message || '下载失败，请稍后重试');
        } finally {
          setDownloading(false);
        }
        return;
      }

      // Create a download link and trigger it
      const link = document.createElement('a');
      link.href = src;
      link.download = title;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    };

    const isOfficeDocument = /\.(ppt|pptx|doc|docx|xls|xlsx)$/i.test(src || title);

    return (
      <div className="w-full h-full flex flex-col">
        <h3 className="text-lg font-semibold text-gray-800 mb-4">文档预览: {title}</h3>
        
        <div className="bg-white border-b border-gray-200 p-3 flex justify-between items-center shadow-sm mb-4 rounded-t-lg">
          <div className="text-sm font-bold text-gray-700 truncate">{title}</div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1">
              <button
                onClick={() => setZoom(prev => Math.max(50, prev - 10))}
                className="p-1 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded"
                title="缩小"
              >
                <i className="fas fa-search-minus"></i>
              </button>
              <span className="text-sm text-gray-600">{zoom}%</span>
              <button
                onClick={() => setZoom(prev => Math.min(200, prev + 10))}
                className="p-1 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded"
                title="放大"
              >
                <i className="fas fa-search-plus"></i>
              </button>
            </div>
            {isDownloadable !== false && (
              <button
                onClick={handleDownload}
                disabled={downloading}
                className="px-4 py-1.5 rounded-md text-sm font-medium transition-all flex items-center gap-1 text-white disabled:opacity-60"
                style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
                title="下载文件"
              >
                <i className={downloading ? 'fas fa-spinner fa-spin' : 'fas fa-download'}></i> {downloading ? '准备中…' : '下载'}
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 bg-gray-50 rounded-lg overflow-hidden">
          {previewLoading ? (
            <div className="flex flex-col items-center justify-center h-full space-y-4 p-6">
              <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2" style={{ borderColor: '#c41e3a' }}></div>
              <p className="text-sm text-gray-500">
                {isOfficeDocument ? '正在转换文档以便预览，首次打开可能需要十几秒…' : '正在加载文档…'}
              </p>
            </div>
          ) : previewInfo?.canPreview && previewInfo.previewUrl ? (
            <div className="relative w-full h-full overflow-auto">
              <iframe
                src={previewInfo.previewUrl}
                title={title}
                className="w-full h-full border-none rounded-lg"
                style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top left', minHeight: `${100 * (100 / zoom)}%`, minWidth: `${100 * (100 / zoom)}%` }}
                onError={(e) => {
                  console.error('Document loading error:', e);
                  // Show error message or fallback content
                  const iframe = e.target as HTMLIFrameElement;
                  iframe.contentDocument?.write('<div style="display: flex; align-items: center; justify-content: center; height: 100%; color: red;">文档加载失败，请检查网络连接或文件是否存在</div>');
                }}
              />
            </div>
          ) : src ? (
            // 不支持在线预览的类型：给出下载入口
            <div className="flex flex-col items-center justify-center h-full opacity-80 space-y-6 p-6">
              <i className={`fas ${/\.(doc|docx)$/i.test(src) ? 'fa-file-word text-blue-500' : /\.(xls|xlsx)$/i.test(src) ? 'fa-file-excel text-green-600' : 'fa-file-powerpoint text-orange-500'} text-6xl`}></i>
              <h3 className="text-xl font-bold text-gray-800">该文件暂不支持在线预览</h3>
              <p className="text-gray-600 text-center max-w-md">
                {previewInfo?.reason || '此格式的文件无法直接在页面中预览，您可以下载后查看。'}
              </p>
              <button
                onClick={handleDownload}
                disabled={downloading}
                className="px-6 py-3 rounded-lg font-medium shadow-md transition-all flex items-center gap-2 text-white disabled:opacity-60"
                style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
              >
                <i className={downloading ? 'fas fa-spinner fa-spin' : 'fas fa-download'}></i>
                {downloading ? '正在准备下载…' : '下载文件'}
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-full opacity-50 space-y-4">
              <i className="fas fa-file-alt text-6xl text-gray-300"></i>
              <h3 className="text-xl font-bold text-gray-400">Document Preview</h3>
              <p className="text-sm text-gray-400">No document source available</p>
            </div>
          )}
        </div>
      </div>
    );
  };

  // Auto-refresh course participants every 30 seconds when details are shown
  useEffect(() => {
    if (showCourseDetails && selectedCourse) {
      // Refresh function
      const refreshParticipants = async () => {
        try {
          await fetchCourseParticipants(selectedCourse.id, courseParticipantsPage);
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
  }, [showCourseDetails, selectedCourse, courseParticipantsPage, courseParticipantsLimit]);

  // Fetch participants when page changes
  useEffect(() => {
    if (showCourseDetails && selectedCourse && courseParticipantsPage > 0) {
      fetchCourseParticipants(selectedCourse.id, courseParticipantsPage);
    }
  }, [courseParticipantsPage]);

  // Load goods when integral tab is active or refresh trigger changes
  useEffect(() => {
    const fetchGoods = async () => {
      if (activeTab === 'integral' && integralTab === 'goods') {
        setIsLoadingGoods(true);
        try {
          // 强制刷新缓存，获取最新数据
          const goodsData = await pointApi.getAllGoods();
          setGoods(Array.isArray(goodsData) ? goodsData : goodsData?.data?.goods || goodsData?.goods || []);
        } catch (error) {
          console.error('Failed to fetch goods:', error);
        } finally {
          setIsLoadingGoods(false);
        }
      }
    };
    fetchGoods();
  }, [activeTab, integralTab, goodsRefreshTrigger]);

  // Load orders when integral tab is active
  useEffect(() => {
    const fetchOrders = async () => {
      if (activeTab === 'integral' && integralTab === 'orders') {
        setIsLoadingOrders(true);
        try {
          const ordersData = await pointApi.getAllOrders();
          setOrders(Array.isArray(ordersData) ? ordersData : ordersData?.orders || []);
        } catch (error) {
          console.error('Failed to fetch orders:', error);
        } finally {
          setIsLoadingOrders(false);
        }
      }
    };
    fetchOrders();
  }, [activeTab, integralTab]);

  // Load intervention logs when manual tab is active
  useEffect(() => {
    const fetchInterventionLogs = async () => {
      if (activeTab === 'integral' && integralTab === 'manual') {
        setIsLoadingInterventions(true);
        try {
          // 清除缓存，确保获取最新数据
          clearRequestCache('/points/admin/adjust-points');
          const logs = await pointApi.getInterventionLogs();
          const logsArray = Array.isArray(logs) ? logs : logs?.logs || [];
          setInterventionLogs(logsArray);
          
          // 确保当前页码不超出总页数范围
          const totalPages = Math.ceil(logsArray.length / interventionPerPage);
          if (interventionPage > totalPages && totalPages > 0) {
            setInterventionPage(totalPages);
          }
        } catch (error) {
          console.error('Failed to fetch intervention logs:', error);
          setInterventionLogs([]);
        } finally {
          setIsLoadingInterventions(false);
        }
      }
    };
    fetchInterventionLogs();
  }, [activeTab, integralTab]);

  // Load user points when users tab is active
  useEffect(() => {
    const fetchUserPoints = async () => {
      if (activeTab === 'integral' && integralTab === 'users') {
        setIsLoadingUserPoints(true);
        try {
          const response = await pointApi.getAllUserPoints();
          setUserPoints(response?.users || []);
        } catch (error) {
          console.error('Failed to fetch user points:', error);
          setUserPoints([]);
        } finally {
          setIsLoadingUserPoints(false);
        }
      }

      // 加载积分自动发放配置
      if (activeTab === 'integral' && integralTab === 'auto') {
        setIsLoadingPointConfigs(true);
        try {
          const response = await pointApi.getPointConfigs();
          setPointConfigs(response?.configs || []);
        } catch (error) {
          console.error('Failed to fetch point configs:', error);
          setPointConfigs([]);
        } finally {
          setIsLoadingPointConfigs(false);
        }
      }
    };
    fetchUserPoints();
  }, [activeTab, integralTab]);

  // Load auto point logs when auto tab is active
  useEffect(() => {
    const fetchAutoPointLogs = async () => {
      if (activeTab === 'integral' && integralTab === 'auto') {
        setIsLoadingAutoPointLogs(true);
        try {
          const response = await pointApi.getAutoPointLogs(autoPointLogsPage, autoPointLogsPerPage, autoPointLogsSearch);
          // API service extracts data.data automatically, so response is { logs, pagination }
          setAutoPointLogs(response?.logs || []);
          setAutoPointLogsTotal(response?.pagination?.total || 0);
        } catch (error) {
          console.error('Failed to fetch auto point logs:', error);
          setAutoPointLogs([]);
          setAutoPointLogsTotal(0);
        } finally {
          setIsLoadingAutoPointLogs(false);
        }
      }
    };
    fetchAutoPointLogs();
  }, [activeTab, integralTab, autoPointLogsPage, autoPointLogsSearch]);

  // Handle saving goods
  const handleSaveGood = async () => {
    if (!editingGood) return;

    // Store values in local variables to avoid closure issues
    const editingId = editingGood.id;

    console.log('Saving good, editingGood:', editingGood);
    console.log('imageUrl value:', editingGood.imageUrl);

    // Ensure all required fields are present
    const goodData = {
      name: editingGood.name || '',
      imageUrl: editingGood.imageUrl || '',
      cost: editingGood.cost || 0,
      stock: editingGood.stock || 0,
      description: editingGood.description || '',
      status: editingGood.status || 'ON_SHELF'
    };

    console.log('goodData to send:', goodData);
    
    // Close modal immediately for better UX
    setShowGoodModal(false);
    setEditingGood(null);
    
    if (editingId) {
      // Update existing good - optimistic update
      setGoods(prevGoods => prevGoods.map(good => 
        good.id === editingId ? { ...good, ...goodData } : good
      ));
      
      try {
        // Call API
        await pointApi.updateGood(editingId, goodData);
        // 清除商品缓存，确保获取最新数据
        clearRequestCache('/points/admin/goods');
        clearRequestCache('/points/goods');
        // 立即获取最新数据确保同步
        const goodsData = await pointApi.getAllGoods();
        setGoods(Array.isArray(goodsData) ? goodsData : goodsData?.data?.goods || goodsData?.goods || []);
        alert('商品更新成功');
      } catch (error) {
        console.error('Failed to save good:', error);
        alert('保存商品失败，请重试');
        // Revert by refreshing from server
        clearRequestCache('/points/admin/goods');
        clearRequestCache('/points/goods');
        const goodsData = await pointApi.getAllGoods();
        setGoods(Array.isArray(goodsData) ? goodsData : goodsData?.data?.goods || goodsData?.goods || []);
      }
    } else {
      // Create new good - optimistic update with temporary ID
      const tempId = `temp-${Date.now()}`;
      const newGood = {
        id: tempId,
        ...goodData,
        createdAt: new Date().toISOString()
      };
      
      // Add to list immediately for instant feedback
      setGoods(prevGoods => [newGood, ...prevGoods]);
      
      try {
        // Call API to create
        await pointApi.createGood(goodData);
        
        // 清除商品缓存，确保获取最新数据
        clearRequestCache('/points/admin/goods');
        clearRequestCache('/points/goods');
        
        // 立即获取最新数据确保同步
        const goodsData = await pointApi.getAllGoods();
        setGoods(Array.isArray(goodsData) ? goodsData : goodsData?.data?.goods || goodsData?.goods || []);
        
        alert('商品创建成功');
      } catch (error) {
        console.error('Failed to save good:', error);
        alert('保存商品失败，请重试');
        // Revert by refreshing from server
        clearRequestCache('/points/admin/goods');
        clearRequestCache('/points/goods');
        const goodsData = await pointApi.getAllGoods();
        setGoods(Array.isArray(goodsData) ? goodsData : goodsData?.data?.goods || goodsData?.goods || []);
      }
    }
  };

  // Handle toggling good status
  const handleToggleGoodStatus = async () => {
    if (!goodToToggle) return;
    
    // Store values in local variables to avoid closure issues
    const toggleId = goodToToggle.id;
    const newStatus = goodToToggle.status === 'ON_SHELF' ? 'OFF_SHELF' : 'ON_SHELF';
    
    // Close modal immediately
    setShowToggleModal(false);
    setGoodToToggle(null);
    
    // Optimistic UI update: toggle the status immediately
    setGoods(prevGoods => 
      prevGoods.map(good => 
        good.id === toggleId ? { ...good, status: newStatus } : good
      )
    );
    
    try {
      // Call API to update the status
      await pointApi.updateGoodStatus(toggleId, newStatus);
      // 清除商品缓存，确保获取最新数据
      clearRequestCache('/points/admin/goods');
      clearRequestCache('/points/goods');
      // 立即获取最新数据确保同步
      const goodsData = await pointApi.getAllGoods();
      setGoods(Array.isArray(goodsData) ? goodsData : goodsData?.data?.goods || goodsData?.goods || []);
      alert('商品状态更新成功');
    } catch (error) {
      console.error('Failed to toggle good status:', error);
      alert('更新商品状态失败，请重试');
      // Revert by refreshing from server
      clearRequestCache('/points/admin/goods');
      clearRequestCache('/points/goods');
      const goodsData = await pointApi.getAllGoods();
      setGoods(Array.isArray(goodsData) ? goodsData : goodsData?.data?.goods || goodsData?.goods || []);
    }
  };

  // Handle deleting good
  const handleDeleteGood = async () => {
    if (!goodToDelete) return;
    
    // Store id in local variable to avoid closure issues
    const deleteId = goodToDelete.id;
    
    // Close modal immediately
    setShowDeleteModal(false);
    setGoodToDelete(null);
    
    // Optimistic UI update: remove the item immediately
    setGoods(prevGoods => prevGoods.filter(good => good.id !== deleteId));
    
    try {
      // Call API to delete the item
      await pointApi.deleteGood(deleteId);
      // 清除商品缓存，确保获取最新数据
      clearRequestCache('/points/admin/goods');
      clearRequestCache('/points/goods');
      // 立即获取最新数据确保同步
      const goodsData = await pointApi.getAllGoods();
      setGoods(Array.isArray(goodsData) ? goodsData : goodsData?.data?.goods || goodsData?.goods || []);
      alert('商品删除成功');
    } catch (error) {
      console.error('Failed to delete good:', error);
      alert('删除商品失败，请重试');
      // Revert by refreshing from server
      clearRequestCache('/points/admin/goods');
      clearRequestCache('/points/goods');
      // Revert by refreshing from server
      const goodsData = await pointApi.getAllGoods();
      setGoods(Array.isArray(goodsData) ? goodsData : goodsData?.data?.goods || goodsData?.goods || []);
    }
  };

  // Handle completing order
  const handleCompleteOrder = async () => {
    if (!orderToComplete) return;
    try {
      await pointApi.completeOrder(orderToComplete.id);
      // 清除订单缓存，确保获取最新数据
      clearRequestCache('/points/admin/orders');
      clearRequestCache('/points/orders');
      // Refresh orders list
      const ordersData = await pointApi.getAllOrders();
      setOrders(Array.isArray(ordersData) ? ordersData : ordersData?.orders || []);
      setShowCompleteModal(false);
      setOrderToComplete(null);
      alert('订单已标记为已发放');
    } catch (error) {
      console.error('Failed to complete order:', error);
      alert('更新订单状态失败，请重试');
    }
  };

  // Handle deleting order
  const handleDeleteOrder = async () => {
    if (!orderToDelete) return;
    try {
      await pointApi.deleteOrder(orderToDelete.id);
      // 清除订单缓存，确保获取最新数据
      clearRequestCache('/points/admin/orders');
      clearRequestCache('/points/orders');
      // Refresh orders list
      const ordersData = await pointApi.getAllOrders();
      setOrders(Array.isArray(ordersData) ? ordersData : ordersData?.orders || []);
      setShowDeleteOrderModal(false);
      setOrderToDelete(null);
      alert('订单已删除');
    } catch (error) {
      console.error('Failed to delete order:', error);
      alert('删除订单失败，请重试');
    }
  };

  // Handle image upload
  const handleImageUpload = async (file: File) => {
    if (!file) return;
    
    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      alert('只支持 JPG、PNG、GIF 格式的图片');
      return;
    }
    
    // Validate file size (5MB limit)
    if (file.size > 5 * 1024 * 1024) {
      alert('图片大小不能超过 5MB');
      return;
    }
    
    setIsUploadingImage(true);
    
    try {
      console.log('Starting image upload...');
      
      // Use the new uploadGoodImage method from pointApi
      const data = await pointApi.uploadGoodImage(file, (progress, uploaded, total) => {
        console.log(`Upload progress: ${progress}% (${uploaded}/${total} bytes)`);
      });
      
      console.log('Upload response data:', data);

      // Update editing good with image URL
      // 注意：editingGood 可能为 null（新建商品时），需要提供默认值
      setEditingGood({
        ...(editingGood || {}),
        imageUrl: data.imageUrl
      } as any);
      // 保持本地预览URL，因为 data.imageUrl 是相对路径
      alert('图片上传成功');
    } catch (error) {
      console.error('Failed to upload image:', error);
      alert(`图片上传失败: ${error instanceof Error ? error.message : '未知错误'}`);
    } finally {
      setIsUploadingImage(false);
    }
  };

  // Handle user search
  const handleUserSearch = async (query: string) => {
    setUserSearchQuery(query);
    if (query.trim() === '') {
      setUserSearchResults([]);
      setShowUserSearchResults(false);
      return;
    }
    
    setIsSearchingUsers(true);
    try {
      // Call user API to search users by name or email
      const usersData = await userApi.getAllUsers(1, 20, {
        search: query,
        status: 'active'
      });
      
      // Map backend user data to display format
      const formattedUsers = usersData.users.map((user: any) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        department: user.department
      }));
      
      setUserSearchResults(formattedUsers);
      setShowUserSearchResults(true);
    } catch (error: any) {
      console.error('Failed to search users:', error);
      // Handle 403 Forbidden error gracefully for non-admin users
      if (error.message === 'Insufficient permissions' || error.message.includes('403')) {
        setUserSearchResults([]);
        // Don't show error message to avoid confusing users
      } else {
        setUserSearchResults([]);
      }
    } finally {
      setIsSearchingUsers(false);
    }
  };

  // Handle selecting user from search results
  const handleSelectUser = (user: any) => {
    setManualUserId(user.id);
    setUserSearchQuery(`${user.name} (${user.email})`);
    setShowUserSearchResults(false);
  };

  // Handle manual point addition
  const handleAddManualPoints = async () => {
    if (!manualUserId || manualPoints === 0 || !manualRemark) {
      alert('请填写完整信息（积分不能为0）');
      return;
    }
    try {
      const response = await pointApi.addManualPoints(manualUserId, manualPoints, manualRemark);
      
      // 清除干预记录缓存，确保获取最新数据
      clearRequestCache('/points/admin/adjust-points');
      
      // Refresh intervention logs from API to ensure data consistency
      const logs = await pointApi.getInterventionLogs();
      const logsArray = Array.isArray(logs) ? logs : logs?.logs || [];
      setInterventionLogs(logsArray);
      
      // 新记录添加到第一页，重置到第一页显示最新记录
      setInterventionPage(1);
      
      // Reset form
      setManualUserId('');
      setManualPoints(0);
      setManualRemark('');
      setUserSearchQuery('');
      alert(`积分${manualPoints > 0 ? '添加' : '扣除'}成功，用户当前积分: ${response?.balance || '未知'}`);
    } catch (error: any) {
      console.error('Failed to add manual points:', error);
      const errorMessage = error?.message || '添加积分失败，请重试';
      alert(`操作失败: ${errorMessage}`);
    }
  };

  const filteredCourses = courses
    .filter(course => {
      const matchesDept = filterDept === 'All' || course.department === filterDept;
      const matchesSearch = (course.title || '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus = filterStatus === 'all' || course.status === filterStatus;
      // Only show courses assigned to the current user if they're not an admin
      const isAdmin = currentUser?.role === 'ENTERPRISE_ADMIN' || currentUser?.role === 'ADMIN';
      // Check both ownerId and author fields for backward compatibility
      const matchesOwner = isAdmin || course.ownerId === currentUser?.id || course.author === currentUser?.name;
      return matchesDept && matchesSearch && matchesStatus && matchesOwner;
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
  
  // Fetch question banks when tab is active
  useEffect(() => {
    const fetchQuestionBanks = async () => {
      if (activeTab === 'questionBanks') {
        setIsLoadingQuestionBanks(true);
        console.log('=== [DEBUG] Fetching question banks ===');
        try {
          const data = await questionBankApi.getAllQuestionBanks({}, 1, 50, true);
          console.log('[DEBUG] API response:', data);
          // API服务会自动提取data.questionBanks数组，所以data直接就是数组
          const banks = Array.isArray(data) ? data : (data.questionBanks || []);
          console.log('[DEBUG] questionBanks:', banks);
          console.log('[DEBUG] questionBanks length:', banks.length);
          setQuestionBanks(banks);
          console.log('[DEBUG] questionBanks state updated');
        } catch (error: any) {
          console.error('[DEBUG] Failed to fetch question banks:', error);
        } finally {
          setIsLoadingQuestionBanks(false);
          console.log('[DEBUG] Loading finished');
        }
      }
    };
    fetchQuestionBanks();
  }, [activeTab]);
  
  // Delete bank functions
  const handleDeleteBank = (id: string, name: string) => {
    setBankToDelete({ id, name });
    setShowDeleteBankModal(true);
  };
  
  const confirmDeleteBank = async () => {
    if (!bankToDelete) return;
    try {
      // Optimistic update: immediately remove from list
      setQuestionBanks(prev => prev.filter(bank => bank.id !== bankToDelete.id));
      
      // If deleting the currently selected bank, clear selection
      if (selectedQuestionBank?.id === bankToDelete.id) {
        setSelectedQuestionBank(null);
        setShowQuestionBankDetails(false);
        setBankQuestions([]);
      }
      
      // Call API
      await questionBankApi.deleteQuestionBank(bankToDelete.id);
      
      // Background sync: refresh list from server
      const data = await questionBankApi.getAllQuestionBanks({}, 1, 50, true);
      setQuestionBanks(Array.isArray(data) ? data : (data.questionBanks || []));
      
      setShowDeleteBankModal(false);
      setBankToDelete(null);
      alert('题库删除成功！');
    } catch (error) {
      console.error('Failed to delete question bank:', error);
      // Revert on error: reload data
      const data = await questionBankApi.getAllQuestionBanks({}, 1, 50, true);
      setQuestionBanks(Array.isArray(data) ? data : (data.questionBanks || []));
      alert('删除题库失败，请重试。');
    }
  };
  
  // AI Question Generation for Bank - 根据题目数量动态调整时间
  const handleGenerateBankQuestions = async () => {
    if (!selectedQuestionBank) return;
    
    setIsGeneratingBankQuestions(true);
    setGenerationProgress(0);
    setGenerationStepMessage('');
    
    // 生成随机时间间隔的辅助函数
    const randomDuration = (min: number, max: number) => 
      Math.floor(Math.random() * (max - min + 1)) + min;
    
    // 计算每道题的基础生成时间（毫秒）
    // 计算每道题的基础生成时间（毫秒）- 根据实际经验：每道题3-10秒
    const baseTimePerQuestion = 3500; // 每道题基础3.5秒
    const maxTimePerQuestion = 8000;  // 每道题最多8秒
    
    // 根据题目数量计算生成时间
    const calculateGenerationTime = (count: number) => {
      const efficiencyFactor = Math.max(0.65, 1 - (count - 1) * 0.03);
      const minTime = Math.max(3000, count * baseTimePerQuestion * efficiencyFactor);
      const maxTime = Math.max(5000, count * maxTimePerQuestion * efficiencyFactor);
      return { minTime: Math.floor(minTime), maxTime: Math.floor(maxTime) };
    };
    
    // 定义真实的出题步骤和进度
    const generationSteps = [
      { progress: 3, message: '正在初始化出题引擎...', minDuration: 400, maxDuration: 800 },
      { progress: 8, message: '正在验证参数配置...', minDuration: 300, maxDuration: 600 },
      { progress: 15, message: '正在查询题库信息...', minDuration: 500, maxDuration: 1000 },
      { progress: 22, message: '正在连接知识库...', minDuration: 600, maxDuration: 1200 },
      { progress: 30, message: '正在搜索相关文档片段...', minDuration: 1000, maxDuration: 2000 },
      { progress: 38, message: '正在分析文档内容...', minDuration: 800, maxDuration: 1500 },
      { progress: 45, message: '正在提取关键知识点...', minDuration: 600, maxDuration: 1200 },
    ];
    
    // 根据题型动态添加步骤
    let currentProgress = 45;
    const totalTypes = (countChoice > 0 ? 1 : 0) + (countMultipleChoice > 0 ? 1 : 0) + (countTrueFalse > 0 ? 1 : 0) + (countFillInBlank > 0 ? 1 : 0) + (countFillInBlankMulti > 0 ? 1 : 0);
    const progressPerType = 35 / (totalTypes * 2 + 1);

    if (countChoice > 0) {
      const timeChoice = calculateGenerationTime(countChoice);
      currentProgress += progressPerType;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在准备单选题模板...`,
        minDuration: 500,
        maxDuration: 1000
      });
      currentProgress += progressPerType * 1.5;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在生成 ${countChoice} 道单选题（调用AI模型）...`,
        minDuration: timeChoice.minTime,
        maxDuration: timeChoice.maxTime
      });
    }

    if (countMultipleChoice > 0) {
      const timeMultiple = calculateGenerationTime(countMultipleChoice);
      currentProgress += progressPerType;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在准备多选题模板...`,
        minDuration: 500,
        maxDuration: 1000
      });
      currentProgress += progressPerType * 1.5;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在生成 ${countMultipleChoice} 道多选题（调用AI模型）...`,
        minDuration: timeMultiple.minTime,
        maxDuration: timeMultiple.maxTime
      });
    }

    if (countTrueFalse > 0) {
      const timeTrueFalse = calculateGenerationTime(countTrueFalse);
      currentProgress += progressPerType;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在准备判断题模板...`,
        minDuration: 400,
        maxDuration: 800
      });
      currentProgress += progressPerType * 1.5;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在生成 ${countTrueFalse} 道判断题（调用AI模型）...`,
        minDuration: timeTrueFalse.minTime,
        maxDuration: timeTrueFalse.maxTime
      });
    }

    if (countFillInBlank > 0) {
      const timeFillBlank = calculateGenerationTime(countFillInBlank);
      currentProgress += progressPerType;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在准备单空填空题模板...`,
        minDuration: 400,
        maxDuration: 800
      });
      currentProgress += progressPerType * 1.5;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在生成 ${countFillInBlank} 道单空填空题（调用AI模型）...`,
        minDuration: timeFillBlank.minTime,
        maxDuration: timeFillBlank.maxTime
      });
    }

    if (countFillInBlankMulti > 0) {
      const timeFillMulti = calculateGenerationTime(countFillInBlankMulti);
      currentProgress += progressPerType;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在准备多空填空题模板...`,
        minDuration: 400,
        maxDuration: 800
      });
      currentProgress += progressPerType * 1.5;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在生成 ${countFillInBlankMulti} 道多空填空题（调用AI模型）...`,
        minDuration: timeFillMulti.minTime,
        maxDuration: timeFillMulti.maxTime
      });
    }

    // 最后阶段 - 根据总题目数量调整解析时间
    const totalQuestions = countChoice + countMultipleChoice + countTrueFalse + countFillInBlank + countFillInBlankMulti;
    const parseTime = Math.max(600, totalQuestions * 100);
    const formatTime = Math.max(500, totalQuestions * 80);
    
    generationSteps.push(
      { progress: 82, message: '正在解析AI返回结果...', minDuration: parseTime, maxDuration: parseTime * 1.5 },
      { progress: 87, message: '正在格式化题目数据...', minDuration: formatTime, maxDuration: formatTime * 1.5 },
      { progress: 91, message: '正在验证题目完整性...', minDuration: 400, maxDuration: 800 },
      { progress: 95, message: '正在优化题目展示...', minDuration: 300, maxDuration: 600 },
      { progress: 98, message: '正在完成最后处理...', minDuration: 400, maxDuration: 800 }
    );
    
    let currentStep = 0;
    let isCancelled = false;
    let apiResponse: any = null;
    let apiCompleted = false;
    
    // 执行进度更新
    const executeStep = async () => {
      if (isCancelled || currentStep >= generationSteps.length) {
        if (apiCompleted && apiResponse) {
          finalizeGeneration();
        }
        return;
      }
      
      const step = generationSteps[currentStep];
      setGenerationProgress(step.progress);
      setGenerationStepMessage(step.message);
      
      currentStep++;
      const duration = randomDuration(step.minDuration, step.maxDuration);
      
      if (currentStep < generationSteps.length) {
        setTimeout(executeStep, duration);
      } else {
        if (apiCompleted && apiResponse) {
          setTimeout(() => finalizeGeneration(), duration);
        }
      }
    };
    
    // 完成生成并更新数据
    const finalizeGeneration = () => {
      if (!apiResponse || !apiResponse.questions || !Array.isArray(apiResponse.questions)) {
        alert('生成的题目数据格式不正确');
        setIsGeneratingBankQuestions(false);
        setGenerationProgress(0);
        setGenerationStepMessage('');
        return;
      }
      
      // Map AI response to our Question structure
      const formattedQuestions: Question[] = apiResponse.questions.map((q: any, idx: number) => ({
          id: Date.now() + idx.toString(),
          text: q.text,
          type: q.type || 'single_choice',
          options: q.options || [],
          correctAnswer: q.correctAnswer,
          analysis: q.analysis || ''
      }));
      
      setGeneratedBankQuestions(formattedQuestions);
      
      // 显示100%完成状态
      setGenerationProgress(100);
      setGenerationStepMessage('生成完成！');
      
      // 延迟关闭进度条
      setTimeout(() => {
        setIsGeneratingBankQuestions(false);
        setGenerationProgress(0);
        setGenerationStepMessage('');
      }, 800);
    };
    
    // 开始执行步骤
    executeStep();
    
    try {
      // Call AI question generation service with extended timeout (180 seconds)
      apiResponse = await questionBankApi.generateQuestionsForBank(selectedQuestionBank.id, {
        countChoice,
        countMultipleChoice,
        countTrueFalse,
        countFillInBlank,
        countFillInBlankMulti
      });
      
      apiCompleted = true;
      
      // 如果进度动画已经完成，立即 finalize
      if (currentStep >= generationSteps.length) {
        finalizeGeneration();
      }
      // 否则等待进度动画自然完成
      
    } catch (error) {
      isCancelled = true;
      console.error('Failed to generate questions for bank:', error);
      setIsGeneratingBankQuestions(false);
    }
  };
  
  // Cancel bank question generation
  const handleCancelBankQuestionGeneration = () => {
    setIsCancelling(true);
    // Here we would normally call abortController.abort() to cancel the actual AI request
    // Since we're using a mock service, we'll just simulate cancellation
    setTimeout(() => {
      setIsGeneratingBankQuestions(false);
      setGenerationProgress(0);
      setIsCancelling(false);
    }, 500);
  };
  
  // 文档基于出题
  const handleGenerateBankQuestionsByDocuments = async () => {
    if (!selectedQuestionBank) return;
    
    if (bankSelectedDocuments.length === 0) {
      alert('请至少选择一个文档');
      return;
    }
    
    if (bankQuestionConfig.totalQuestions === 0) {
      alert('请设置题目总数');
      return;
    }
    
    setIsGeneratingBankByDocuments(true);
    
    try {
      const response = await examApi.generateQuestionsByDocuments({
        docIds: bankSelectedDocuments.map(doc => doc.id),
        totalQuestions: bankQuestionConfig.totalQuestions,
        userId: currentUser?.id || '',
        questionTypes: bankQuestionConfig.questionTypes.reduce((acc, qt) => {
          if (qt.count > 0) acc[qt.type] = qt.count;
          return acc;
        }, {} as Record<string, number>)
      });
      
      if (response.taskId) {
        setBankGenerationTaskId(response.taskId);
        setShowBankTaskMonitor(true);
        alert('题目生成任务已开始，正在后台处理');
      }
    } catch (error: any) {
      console.error('Failed to generate questions by documents:', error);
      alert(`生题失败：${error.response?.data?.message || error.message || '请稍后重试'}`);
    } finally {
      setIsGeneratingBankByDocuments(false);
    }
  };
  
  // Save generated questions to bank
  const saveGeneratedBankQuestions = async () => {
    if (!selectedQuestionBank || generatedBankQuestions.length === 0) return;
    
    // 1. 定义标准（确保统计和渲染完全同步）
    const typeRules = {
      single: ['single', 'single_choice'],
      multiple: ['multiple', 'multiple_choice'],
      judgment: ['judgment', 'true_false'],
      fill: ['fill', 'fill_in_blank', 'fill_in_the_blank', 'fill_in_the_blank_single'],
      fill_multi: ['fill_multi', 'fill_in_the_blank_multi']
    };

    try {
      // 标记正在处理
      setIsGeneratingBankQuestions(true);

      // 2. 执行 API 保存
      await questionBankApi.saveGeneratedQuestionsToBank(selectedQuestionBank.id, generatedBankQuestions);
      
      // 3. 统计新数量
      const singleCount = generatedBankQuestions.filter(q => typeRules.single.includes(q.type)).length;
      const multipleCount = generatedBankQuestions.filter(q => typeRules.multiple.includes(q.type)).length;
      const judgmentCount = generatedBankQuestions.filter(q => typeRules.judgment.includes(q.type)).length;
      const fillCount = generatedBankQuestions.filter(q => typeRules.fill.includes(q.type)).length;
      const fillMultiCount = generatedBankQuestions.filter(q => typeRules.fill_multi.includes(q.type)).length;

      // 4. 更新内存中的题库详情（Source of Truth）
      setSelectedQuestionBank(prev => {
        if (!prev) return null;
        return {
          ...prev,
          questionStats: {
            ...prev.questionStats,
            single: (prev.questionStats?.single || 0) + singleCount,
            multiple: (prev.questionStats?.multiple || 0) + multipleCount,
            judgment: (prev.questionStats?.judgment || 0) + judgmentCount,
            fill: (prev.questionStats?.fill || 0) + fillCount,
            fill_multi: (prev.questionStats?.fill_multi || 0) + fillMultiCount,
            total: (prev.questionStats?.total || 0) + generatedBankQuestions.length
          }
        };
      });

      // 5. 【核心修正】即时更新题目列表：强制创建全新引用
      if (selectedQuestionType) {
        const validTypes = typeRules[selectedQuestionType] || [];
        const batchId = Date.now(); // 生成唯一批次ID
        const questionsToAdd = generatedBankQuestions
          .filter(q => validTypes.includes(q.type))
          .map((q, index) => ({
            ...JSON.parse(JSON.stringify(q)), // 彻底深拷贝，切断一切旧引用
            id: q.id || `temp-${batchId}-${index}-${Math.random().toString(36).substr(2, 9)}`,
            questionBankId: selectedQuestionBank.id,
            _batchId: batchId // 标记批次，用于去重（同一批次使用相同的batchId）
          }));

        if (questionsToAdd.length > 0) {
          setBankQuestions(prev => {
            const existingIds = new Set(prev.map(item => item.id));
            // 只检查id去重，不检查batchId，因为同一批次的题目应该有相同的batchId
            const filteredNew = questionsToAdd.filter(q => {
              const isDuplicate = existingIds.has(q.id);
              return !isDuplicate;
            });
            return [...filteredNew, ...prev]; // 新题目排在最前面
          });
        }
      }

      // 6. 清理生成区
      setGeneratedBankQuestions([]);
      setShowGenerateQuestionsModal(false);

      // 7. 【关键逻辑】延迟同步
      // 不要立即 loadBankQuestions，因为后端写入可能有延迟
      // 先让用户看到乐观更新的结果，3秒后再悄悄同步真实 ID
      // 使用 forceRefresh=true 强制刷新缓存，避免获取旧数据
      setTimeout(() => {
        loadBankQuestions(selectedQuestionBank.id, selectedQuestionType, true);
      }, 3000);

      alert('保存成功！');

    } catch (error) {
      console.error('Save error:', error);
      alert('保存失败，请检查网络');
      // 失败后才进行 fetch 以恢复数据
      loadBankQuestions(selectedQuestionBank.id, selectedQuestionType);
    } finally {
      setIsGeneratingBankQuestions(false);
    }
  };
  
  // Save new manual question to bank
  const saveNewBankQuestion = async () => {
    if (!selectedQuestionBank || !newBankQuestion.text || !newBankQuestion.correctAnswer) return;
    
    try {
      // 1. 先调用 API 保存题目
      await questionBankApi.addQuestionToBank(selectedQuestionBank.id, [newBankQuestion]);
      
      // 2. 乐观更新：更新题库统计
      const typeKey = newBankQuestion.type === 'single_choice' ? 'single' : 
                     newBankQuestion.type === 'true_false' ? 'judgment' : 'fill';
      
      setSelectedQuestionBank(prev => {
        if (!prev) return null;
        return {
          ...prev,
          questionStats: {
            ...prev.questionStats,
            [typeKey]: (prev.questionStats?.[typeKey] || 0) + 1,
            total: (prev.questionStats?.total || 0) + 1
          }
        };
      });
      
      // 3. 如果当前显示的类型与新增题目类型匹配，立即添加到列表
      if (selectedQuestionType) {
        const typeMap: Record<string, string> = {
          'single': 'single_choice',
          'judgment': 'true_false',
          'fill': 'fill_in_blank'
        };
        if (typeMap[selectedQuestionType] === newBankQuestion.type) {
          // 创建新题目对象（深拷贝避免引用问题）
          const newQuestion = {
            ...JSON.parse(JSON.stringify(newBankQuestion)),
            id: `temp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            questionBankId: selectedQuestionBank.id
          };
          // 乐观更新：立即添加到当前显示列表
          setBankQuestions(prev => [newQuestion, ...prev]);
        }
        
        // 4. 延迟同步：3秒后使用强制刷新获取真实数据
        setTimeout(() => {
          loadBankQuestions(selectedQuestionBank.id, selectedQuestionType, true);
        }, 3000);
      }
      
      // 5. 关闭模态框并重置状态
      setShowAddBankQuestionModal(false);
      setNewBankQuestion({
        id: '',
        text: '',
        type: 'single_choice',
        options: ['', '', '', ''],
        correctAnswer: '',
        analysis: ''
      });
      
      // 6. 后台同步题库列表（非阻塞）
      questionBankApi.getAllQuestionBanks({}, 1, 100).then(banksData => {
        setQuestionBanks(Array.isArray(banksData) ? banksData : (banksData.questionBanks || []));
      });
      
      alert('题目添加成功！');
    } catch (error) {
      console.error('Failed to save new question to bank:', error);
      alert('保存失败，请检查网络');
      // 失败后才进行 fetch 以恢复数据
      questionBankApi.getAllQuestionBanks({}, 1, 100).then(banksData => {
        setQuestionBanks(Array.isArray(banksData) ? banksData : (banksData.questionBanks || []));
      });
      if (selectedQuestionType) {
        loadBankQuestions(selectedQuestionBank.id, selectedQuestionType, true);
      }
    }
  };
  
  // Load questions from question bank by type
  const loadBankQuestions = async (bankId: string, questionType: string, forceRefresh?: boolean) => {
    setIsLoadingBankQuestions(true);
    try {
      const data = await questionBankApi.getQuestionsByBankId(bankId, questionType, forceRefresh);
      setBankQuestions(data.questions || []);
    } catch (error) {
      console.error('Failed to load bank questions:', error);
    } finally {
      setIsLoadingBankQuestions(false);
    }
  };
  
  // Handle question type change in bank details
  const handleBankQuestionTypeChange = (type: 'single' | 'multiple' | 'judgment' | 'fill' | 'fill_multi') => {
    setSelectedQuestionType(type);
    if (selectedQuestionBank) {
      loadBankQuestions(selectedQuestionBank.id, type, true);
    }
  };
  
  // Remove question from bank
  const removeBankQuestion = async (questionId: string) => {
    if (!selectedQuestionBank) return;
    
    // Add confirmation dialog
    const confirmed = window.confirm('确定要删除这道题目吗？此操作不可恢复。');
    if (!confirmed) return;
    
    // Find the question to be removed for optimistic update
    const questionToRemove = bankQuestions.find(q => q.id === questionId);
    
    try {
      // Optimistic update: immediately remove from question list
      setBankQuestions(prev => prev.filter(q => q.id !== questionId));
      
      // Optimistic update: update question counts
      if (questionToRemove) {
        const typeKey = toBackendType(questionToRemove.type);

        const updatedBank = {
          ...selectedQuestionBank,
          questionCount: Math.max((selectedQuestionBank.questionCount || 0) - 1, 0),
          singleChoiceCount: questionToRemove.type === 'single_choice'
            ? Math.max((selectedQuestionBank.singleChoiceCount || 0) - 1, 0)
            : (selectedQuestionBank.singleChoiceCount || 0),
          multipleChoiceCount: questionToRemove.type === 'multiple_choice'
            ? Math.max((selectedQuestionBank.multipleChoiceCount || 0) - 1, 0)
            : (selectedQuestionBank.multipleChoiceCount || 0),
          trueFalseCount: questionToRemove.type === 'true_false'
            ? Math.max((selectedQuestionBank.trueFalseCount || 0) - 1, 0)
            : (selectedQuestionBank.trueFalseCount || 0),
          fillInBlankCount: questionToRemove.type === 'fill_in_the_blank_single'
            ? Math.max((selectedQuestionBank.fillInBlankCount || 0) - 1, 0)
            : (selectedQuestionBank.fillInBlankCount || 0),
          fillInBlankMultiCount: questionToRemove.type === 'fill_in_the_blank_multi'
            ? Math.max((selectedQuestionBank.fillInBlankMultiCount || 0) - 1, 0)
            : (selectedQuestionBank.fillInBlankMultiCount || 0),
          // Update questionStats for sidebar display
          questionStats: {
            ...selectedQuestionBank.questionStats,
            [typeKey]: Math.max((selectedQuestionBank.questionStats?.[typeKey] || 0) - 1, 0),
            total: Math.max((selectedQuestionBank.questionStats?.total || 0) - 1, 0)
          }
        };
        setSelectedQuestionBank(updatedBank);
        
        // Update question banks list
        setQuestionBanks(prev => prev.map(bank => 
          bank.id === selectedQuestionBank.id ? updatedBank : bank
        ));
      }
      
      // Call API
      await questionBankApi.removeQuestionFromBank(selectedQuestionBank.id, questionId);
      
      // Background sync: refresh data from server
      const updatedBank = await questionBankApi.getQuestionBankById(selectedQuestionBank.id);
      setSelectedQuestionBank(updatedBank);
      
      // Refresh question banks list
      const banksData = await questionBankApi.getAllQuestionBanks({}, 1, 50, true);
      setQuestionBanks(Array.isArray(banksData) ? banksData : (banksData.questionBanks || []));
      
      // 清除题目列表缓存，确保后续请求不命中旧数据
      clearRequestCache('/question-banks');

      // Show success message
      alert('题目删除成功！');
    } catch (error) {
      console.error('Failed to remove question from bank:', error);
      // Revert on error: reload data
      clearRequestCache('/question-banks');
      await loadBankQuestions(selectedQuestionBank.id, selectedQuestionType, true);
      const banksData = await questionBankApi.getAllQuestionBanks({}, 1, 50, true);
      setQuestionBanks(Array.isArray(banksData) ? banksData : (banksData.questionBanks || []));
      alert('删除题目失败，请重试。');
    }
  };
  
  // Helper to check if course has exam
  const hasExam = (courseId: string) => exams.some(e => e.courseId === courseId);
  
  // Helper to check if course has question bank
  const hasQuestionBank = (courseId: string) => questionBanks.some(b => b.courseId === courseId);
  
  // Resource management handlers
  const handleToggleResourceMenu = (courseId: string) => {
    setResourceMenuOpen(resourceMenuOpen === courseId ? null : courseId);
  };
  
  const handleOpenResourceDrawer = (courseId: string, type: 'exam' | 'questionBank') => {
    setCurrentCourseId(courseId);
    setResourceType(type);
    setResourceDrawerOpen(true);
    setResourceMenuOpen(null);
  };
  
  const handleCloseResourceDrawer = () => {
    setResourceDrawerOpen(false);
    setCurrentCourseId(null);
    setResourceType(null);
  };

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

      // Only enterprise admin can update frozen status
      if (currentUser?.role === 'ENTERPRISE_ADMIN') {
        userData.is_frozen = editingUser.isFrozen;
      }

      // Call backend API to update user
      await userApi.updateUser(editingUser.id, userData);

      // 立即更新本地状态，确保UI立即反映冻结状态变更
      setUsers(prevUsers => prevUsers.map(u =>
        u.id === editingUser.id
          ? { ...editingUser, status: editingUser.status }
          : u
      ));

      // 关闭弹窗并清空编辑状态
      setIsUserModalOpen(false);
      setEditingUser(null);

      // 清除所有用户相关的缓存，确保切换搜索条件后也能获取最新数据
      clearRequestCache('/users');
      console.log('User cache cleared after update');

      // 强制触发重新获取用户列表，确保获取最新数据
      // 使用setTimeout确保状态更新后再触发刷新
      setTimeout(() => {
        setUserForceRefreshTrigger(prev => prev + 1);
      }, 100);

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

      // Refresh users list with current filters
      const usersData = await userApi.getAllUsers(userPage, userLimit, {
        search: userSearch,
        department: userFilterDept,
        role: userFilterRole,
        status: userFilterStatus,
        frozen: userFilterFrozen === 'All' ? undefined : userFilterFrozen
      });
      const formattedUsers: UserProfile[] = usersData.users.map((user: any) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        department: user.department,
        role: user.role,
        status: user.is_active ? 'active' : 'suspended',
        isFrozen: user.isFrozen || false,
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

      // Refresh users list to get latest data with current filters
      const usersData = await userApi.getAllUsers(userPage, userLimit, {
        search: userSearch,
        department: userFilterDept,
        role: userFilterRole,
        status: userFilterStatus,
        frozen: userFilterFrozen === 'All' ? undefined : userFilterFrozen
      });
      const formattedUsers: UserProfile[] = usersData.users.map((user: any) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        department: user.department,
        role: user.role,
        status: user.is_active ? 'active' : 'suspended',
        isFrozen: user.isFrozen || false,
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

      // OA 同步可能新增/改名部门，刷新部门下拉选项
      await loadAvailableDepartments();

      // Refresh users list to show updated data
      const usersData = await userApi.getAllUsers(userPage, userLimit, {
        search: userSearch,
        department: userFilterDept,
        role: userFilterRole,
        status: userFilterStatus,
        frozen: userFilterFrozen === 'All' ? undefined : userFilterFrozen
      });
      const formattedUsers: UserProfile[] = usersData.users.map((user: any) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        department: user.department,
        role: user.role,
        status: user.is_active ? 'active' : 'suspended',
        isFrozen: user.isFrozen || false,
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

  // Export Users Handler - only for ENTERPRISE_ADMIN
  const handleExportUsers = async () => {
    if (isExporting) return;
    
    try {
      setIsExporting(true);
      const blob = await userApi.exportUsers({
        search: userSearch,
        department: userFilterDept,
        role: userFilterRole,
        status: userFilterStatus,
        frozen: userFilterFrozen === 'All' ? undefined : userFilterFrozen
      });
      
      // Create download link
      const url = window.URL.createObjectURL(blob as Blob);
      const link = document.createElement('a');
      link.href = url;
      
      // Generate filename with timestamp
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      link.download = `用户名单_${timestamp}.csv`;
      
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      
      // Show success message
      const successToast = document.createElement('div');
      successToast.className = 'fixed top-4 right-4 bg-green-100 text-green-700 px-4 py-2 rounded-lg shadow-md flex items-center gap-2 z-50 animate-fade-in';
      successToast.innerHTML = '<i class="fas fa-check-circle"></i> 用户名单导出成功';
      document.body.appendChild(successToast);
      setTimeout(() => {
        successToast.remove();
      }, 3000);
    } catch (error: any) {
      console.error('Export Error:', error);
      alert(`导出失败: ${error.message || '请稍后重试'}`);
    } finally {
      setIsExporting(false);
    }
  };

  const filteredUsers = users;

  return (
    <div className="h-full flex flex-col">
      <div className="mb-6">
        <h1 className="text-2xl font-bold" style={{ color: '#2d1810', fontFamily: 'Georgia, Cambria, Times New Roman, Times, serif' }}>管理中心</h1>
        <p className="text-sm mt-1" style={{ color: '#8b6b6b' }}>管理我负责的课程内容及关联考试</p>
      </div>

      {/* Admin Navigation */}
      <div className="bg-white rounded-lg p-1 mb-6 inline-flex" style={{ boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)', border: '1px solid rgba(196, 30, 58, 0.05)' }}>
        {/* Course Management - Visible to all users */}
        <button
          onClick={() => setActiveTab('courses')}
          className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${activeTab === 'courses' ? 'text-white shadow-sm' : ''}`}
          style={activeTab === 'courses' ? { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' } : { color: '#5c4033', backgroundColor: 'transparent' }}
        >
          <i className="fas fa-book mr-2"></i> 课程管理
        </button>

        {/* Other tabs - Only visible to administrators */}
        {(currentUser?.role === 'ENTERPRISE_ADMIN' || currentUser?.role === 'ADMIN') && (
          <>
            <button
              onClick={() => setActiveTab('users')}
              className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${activeTab === 'users' ? 'text-white shadow-sm' : ''}`}
              style={activeTab === 'users' ? { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' } : { color: '#5c4033', backgroundColor: 'transparent' }}
            >
              <i className="fas fa-users mr-2"></i> 人员管理
            </button>
            <button 
              onClick={() => setActiveTab('exams')}
              className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${activeTab === 'exams' ? 'text-white shadow-sm' : ''}`}
              style={activeTab === 'exams' ? { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' } : { color: '#5c4033', backgroundColor: 'transparent' }}
            >
              <i className="fas fa-clipboard-check mr-2"></i> 考试管理
            </button>
            <button 
              onClick={() => setActiveTab('questionBanks')}
              className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${activeTab === 'questionBanks' ? 'text-white shadow-sm' : ''}`}
              style={activeTab === 'questionBanks' ? { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' } : { color: '#5c4033', backgroundColor: 'transparent' }}
            >
              <i className="fas fa-question-circle mr-2"></i> 题库管理
            </button>
            <button 
              onClick={() => setActiveTab('integral')}
              className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${activeTab === 'integral' ? 'text-white shadow-sm' : ''}`}
              style={activeTab === 'integral' ? { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' } : { color: '#5c4033', backgroundColor: 'transparent' }}
            >
              <i className="fas fa-coins mr-2"></i> 积分管理
            </button>
            <button
              onClick={() => setActiveTab('tags')}
              className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${activeTab === 'tags' ? 'text-white shadow-sm' : ''}`}
              style={activeTab === 'tags' ? { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' } : { color: '#5c4033', backgroundColor: 'transparent' }}
            >
              <i className="fas fa-tags mr-2"></i> 标签管理
            </button>
            <button
              onClick={() => setActiveTab('siteData')}
              className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${activeTab === 'siteData' ? 'text-white shadow-sm' : ''}`}
              style={activeTab === 'siteData' ? { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' } : { color: '#5c4033', backgroundColor: 'transparent' }}
            >
              <i className="fas fa-chart-line mr-2"></i> 全站数据
            </button>
            {/* System Logs - Only visible to ENTERPRISE_ADMIN */}
            {currentUser?.role === 'ENTERPRISE_ADMIN' && (
              <button
                onClick={() => setActiveTab('systemLogs')}
                className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${activeTab === 'systemLogs' ? 'text-white shadow-sm' : ''}`}
                style={activeTab === 'systemLogs' ? { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' } : { color: '#5c4033', backgroundColor: 'transparent' }}
              >
                <i className="fas fa-history mr-2"></i> 系统日志
              </button>
            )}
            {/* Password Management - Only visible to ENTERPRISE_ADMIN */}
            {currentUser?.role === 'ENTERPRISE_ADMIN' && (
              <button
                onClick={() => setActiveTab('passwordManagement')}
                className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${activeTab === 'passwordManagement' ? 'text-white shadow-sm' : ''}`}
                style={activeTab === 'passwordManagement' ? { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' } : { color: '#5c4033', backgroundColor: 'transparent' }}
              >
                <i className="fas fa-lock mr-2"></i> 密码管理
              </button>
            )}
          </>
        )}
      </div>
      
      {/* All Tab Content - Ensure only one tab is rendered at a time */}
      <div className="flex-1">
      
      {/* --- INTEGRAL MANAGEMENT TAB --- */}
      {activeTab === 'integral' && (
        <div className="flex-1 bg-white rounded-xl flex flex-col overflow-hidden animate-fade-in" style={{ boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)', border: '1px solid rgba(196, 30, 58, 0.05)' }}>
          {/* Integral Sub Navigation */}
          <div className="border-b" style={{ backgroundColor: '#fdf8f8', borderColor: 'rgba(196, 30, 58, 0.1)' }}>
            <ul className="flex space-x-8 px-4">
              <li>
                <button
                  onClick={() => {
                    setIntegralTab('goods');
                    // 切换到商品标签时触发刷新
                    setGoodsRefreshTrigger(prev => prev + 1);
                  }}
                  className={`px-1 py-4 text-sm font-medium border-b-2 transition-colors ${integralTab === 'goods' 
                    ? '' 
                    : ''}`}
                  style={integralTab === 'goods' ? { borderColor: '#c41e3a', color: '#c41e3a' } : { borderColor: 'transparent', color: '#8b6b6b' }}
                >
                  商品管理
                </button>
              </li>
              <li>
                <button
                  onClick={() => setIntegralTab('orders')}
                  className={`px-1 py-4 text-sm font-medium border-b-2 transition-colors ${integralTab === 'orders' 
                    ? '' 
                    : ''}`}
                  style={integralTab === 'orders' ? { borderColor: '#c41e3a', color: '#c41e3a' } : { borderColor: 'transparent', color: '#8b6b6b' }}
                >
                  兑换订单
                </button>
              </li>
              <li>
                <button
                  onClick={() => setIntegralTab('manual')}
                  className={`px-1 py-4 text-sm font-medium border-b-2 transition-colors ${integralTab === 'manual' 
                    ? '' 
                    : ''}`}
                  style={integralTab === 'manual' ? { borderColor: '#c41e3a', color: '#c41e3a' } : { borderColor: 'transparent', color: '#8b6b6b' }}
                >
                  积分干预
                </button>
              </li>
              <li>
                <button
                  onClick={() => setIntegralTab('users')}
                  className={`px-1 py-4 text-sm font-medium border-b-2 transition-colors ${integralTab === 'users' 
                    ? '' 
                    : ''}`}
                  style={integralTab === 'users' ? { borderColor: '#c41e3a', color: '#c41e3a' } : { borderColor: 'transparent', color: '#8b6b6b' }}
                >
                  学员积分情况
                </button>
              </li>
              <li>
                <button
                  onClick={() => setIntegralTab('auto')}
                  className={`px-1 py-4 text-sm font-medium border-b-2 transition-colors ${integralTab === 'auto' 
                    ? '' 
                    : ''}`}
                  style={integralTab === 'auto' ? { borderColor: '#c41e3a', color: '#c41e3a' } : { borderColor: 'transparent', color: '#8b6b6b' }}
                >
                  自动发放
                </button>
              </li>
            </ul>
          </div>

          {/* Integral Content */}
          <div className="flex-1 p-4 overflow-auto">
            {/* Goods Management */}
            {integralTab === 'goods' && (
              <div>
                <h2 className="text-lg font-semibold mb-4" style={{ color: '#2d1810' }}>商品管理</h2>
                {/* Add Goods Button */}
                <div className="mb-4 flex justify-between items-center">
                  <p className="text-sm" style={{ color: '#8b6b6b' }}>管理福利商城的商品，设置积分价格和库存</p>
                  <button
                    onClick={() => {
                      setEditingGood(null);
                      setShowGoodModal(true);
                    }}
                    className="px-5 py-2 rounded-md transition-all text-sm font-medium shadow-sm hover:-translate-y-0.5"
                    style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white', boxShadow: '0 4px 12px rgba(196, 30, 58, 0.3)' }}
                  >
                    <div className="flex items-center gap-1">
                      <i className="fas fa-plus"></i>
                      <span>新建商品</span>
                    </div>
                  </button>
                </div>

                {/* Goods List */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="text-xs uppercase tracking-wider" style={{ backgroundColor: '#fdf8f8', color: '#8b6b6b' }}>
                        <th className="px-6 py-3 font-medium">商品信息</th>
                        <th className="px-6 py-3 font-medium">积分价格</th>
                        <th className="px-6 py-3 font-medium">库存</th>
                        <th className="px-6 py-3 font-medium">状态</th>
                        <th className="px-6 py-3 font-medium text-right">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'rgba(196, 30, 58, 0.05)' }}>
                      {goods.map((good) => (
                        <tr key={good.id} className="hover:bg-gray-50" style={{ backgroundColor: 'white' }}>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-4">
                              <img
                                src={good.imageUrl ? `${API_BASE_URL}${good.imageUrl}` : '/default-product.png'}
                                alt={good.name}
                                className="w-16 h-10 object-cover rounded"
                                style={{ backgroundColor: '#f5eded' }}
                                onError={(e) => {
                                  const target = e.target as HTMLImageElement;
                                  target.src = '/default-product.png';
                                }}
                              />
                              <div>
                                <div className="font-medium" style={{ color: '#2d1810' }}>{good.name}</div>
                                <div className="text-xs truncate max-w-[200px]" style={{ color: '#8b6b6b' }}>{good.description}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <span className="text-lg font-bold" style={{ color: '#c41e3a' }}>{good.cost}</span>
                            <span className="text-xs ml-1" style={{ color: '#8b6b6b' }}>积分</span>
                          </td>
                          <td className="px-6 py-4">
                            <span className={`text-sm font-medium`} style={{ color: good.stock > 0 ? '#16a34a' : '#ef4444' }}>
                              {good.stock}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium`} style={good.status === 'ON_SHELF' ? { backgroundColor: 'rgba(34, 197, 94, 0.1)', color: '#16a34a' } : { backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}>
                              {good.status === 'ON_SHELF' ? '上架' : '下架'}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <div className="flex gap-2 justify-end">
                              <button
                                onClick={() => {
                                  setEditingGood(good);
                                  setShowGoodModal(true);
                                }}
                                className="px-3 py-1 rounded-md text-sm transition-colors"
                                style={{ backgroundColor: '#f5eded', color: '#5c4033' }}
                              >
                                <i className="fas fa-edit mr-1"></i> 编辑
                              </button>
                              <button
                                onClick={() => {
                                  setGoodToToggle(good);
                                  setShowToggleModal(true);
                                }}
                                className={`px-3 py-1 rounded-md text-sm hover:bg-opacity-90 transition-colors ${good.status === 'ON_SHELF' 
                                  ? 'bg-yellow-100 text-yellow-700 hover:bg-yellow-200' 
                                  : 'bg-green-100 text-green-700 hover:bg-green-200'}`}
                              >
                                {good.status === 'ON_SHELF' ? (
                                  <><i className="fas fa-arrow-down mr-1"></i> 下架</>
                                ) : (
                                  <><i className="fas fa-arrow-up mr-1"></i> 上架</>
                                )}
                              </button>
                              <button
                                onClick={() => {
                                  setGoodToDelete(good);
                                  setShowDeleteModal(true);
                                }}
                                className="px-3 py-1 bg-red-100 text-red-700 rounded-md text-sm hover:bg-red-200 transition-colors"
                              >
                                <i className="fas fa-trash mr-1"></i> 删除
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {goods.length === 0 && (
                        <tr>
                          <td colSpan={5} className="px-6 py-12 text-center text-gray-500">
                            <i className="fas fa-shopping-cart text-4xl mb-2 opacity-50"></i>
                            <p>暂无商品</p>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Goods Modal */}
                {showGoodModal && (
                  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-xl max-w-md w-full max-h-[90vh] flex flex-col">
                      <h3 className="text-lg font-semibold text-gray-800 p-6 pb-4 border-b border-gray-100">
                        {editingGood ? '编辑商品' : '新建商品'}
                      </h3>
                      <div className="space-y-4 p-6 pt-4 overflow-y-auto">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">商品名称</label>
                          <input
                            type="text"
                            value={editingGood?.name || ''}
                            onChange={(e) => setEditingGood({ ...(editingGood || {}), name: e.target.value } as any)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-primary"
                            placeholder="输入商品名称"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">商品图片</label>
                          <div className="space-y-3">
                            {/* Image Preview */}
                            <div className="flex items-center gap-3">
                              <img
                                src={editingGood?.imageUrl 
                                  ? `${API_BASE_URL}${editingGood.imageUrl}` 
                                  : imagePreviewUrl 
                                    ? imagePreviewUrl 
                                    : '/default-product.png'}
                                alt={editingGood?.name || '商品图片'}
                                className="w-20 h-20 object-cover rounded-md border border-gray-200"
                                onError={(e) => {
                                  const target = e.target as HTMLImageElement;
                                  if (target.src.includes('/default-product.png')) return;
                                  target.src = '/default-product.png';
                                }}
                              />
                              {(editingGood?.imageUrl || imagePreviewUrl) && (
                                <button
                                  onClick={() => {
                                    setEditingGood({ ...editingGood, imageUrl: '' } as any);
                                    setImagePreviewUrl(null);
                                  }}
                                  className="text-red-500 hover:text-red-700 text-sm"
                                >
                                  移除图片
                                </button>
                              )}
                            </div>

                            {/* Image Upload - Using new ImageUploader component */}
                            {!editingGood?.imageUrl && (
                              <ImageUploader
                                onImageSelect={(file, previewUrl) => {
                                  // 直接设置预览并上传
                                  setImagePreviewUrl(previewUrl);
                                  handleImageUpload(file);
                                }}
                                maxWidth={1200}
                                maxHeight={1200}
                                maxSizeMB={2}
                              />
                            )}

                            {/* Upload Progress */}
                            {isUploadingImage && (
                              <div className="mt-3 text-sm text-gray-600">
                                <i className="fas fa-spinner fa-spin mr-2"></i> 上传中...
                              </div>
                            )}
                          </div>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">积分价格</label>
                          <input
                            type="number"
                            min="1"
                            value={editingGood?.cost || ''}
                            onChange={(e) => setEditingGood({ ...(editingGood || {}), cost: parseInt(e.target.value) } as any)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-primary"
                            placeholder="输入积分价格"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">库存数量</label>
                          <input
                            type="number"
                            min="0"
                            value={editingGood?.stock || ''}
                            onChange={(e) => setEditingGood({ ...(editingGood || {}), stock: parseInt(e.target.value) } as any)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-primary"
                            placeholder="输入库存数量"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">商品描述</label>
                          <textarea
                            value={editingGood?.description || ''}
                            onChange={(e) => setEditingGood({ ...(editingGood || {}), description: e.target.value } as any)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-primary resize-vertical"
                            rows={3}
                            placeholder="输入商品描述"
                          ></textarea>
                        </div>
                        {editingGood && (
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">状态</label>
                            <select
                              value={editingGood.status}
                              onChange={(e) => setEditingGood({ ...(editingGood || {}), status: e.target.value as 'ON_SHELF' | 'OFF_SHELF' } as any)}
                              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-primary"
                            >
                              <option value="ON_SHELF">上架</option>
                              <option value="OFF_SHELF">下架</option>
                            </select>
                          </div>
                        )}
                      </div>
                      <div className="flex justify-end gap-3 p-6 pt-4 border-t border-gray-100">
                        <button
                          onClick={() => {
                            setShowGoodModal(false);
                            setEditingGood(null);
                          }}
                          className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md text-sm hover:bg-gray-200 transition-colors"
                        >
                          取消
                        </button>
                        <button
                          onClick={handleSaveGood}
                          className="px-4 py-2 rounded-md text-sm transition-all text-white"
                          style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
                        >
                          保存
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Toggle Good Status Modal */}
                {showToggleModal && goodToToggle && (
                  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                    <div className="bg-white rounded-xl shadow-xl p-6 max-w-md w-full">
                      <h3 className="text-lg font-semibold text-gray-800 mb-4">
                        {goodToToggle.status === 'ON_SHELF' ? '确认下架' : '确认上架'}
                      </h3>
                      <p className="text-gray-600 mb-6">
                        确定要{goodToToggle.status === 'ON_SHELF' ? '下架' : '上架'}商品 "{goodToToggle.name}" 吗？
                      </p>
                      <div className="flex justify-end gap-3">
                        <button
                          onClick={() => {
                            setShowToggleModal(false);
                            setGoodToToggle(null);
                          }}
                          className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md text-sm hover:bg-gray-200 transition-colors"
                        >
                          取消
                        </button>
                        <button
                          onClick={handleToggleGoodStatus}
                          className={`px-4 py-2 rounded-md text-sm hover:bg-opacity-90 transition-colors ${goodToToggle.status === 'ON_SHELF' 
                            ? 'bg-yellow-600 text-white' 
                            : 'bg-green-600 text-white'}`}
                        >
                          确认
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Delete Good Modal */}
                {showDeleteModal && goodToDelete && (
                  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                    <div className="bg-white rounded-xl shadow-xl p-6 max-w-md w-full">
                      <h3 className="text-lg font-semibold text-gray-800 mb-4">确认删除</h3>
                      <p className="text-gray-600 mb-6">
                        确定要删除商品 "{goodToDelete.name}" 吗？此操作不可撤销。
                      </p>
                      <div className="flex justify-end gap-3">
                        <button
                          onClick={() => {
                            setShowDeleteModal(false);
                            setGoodToDelete(null);
                          }}
                          className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md text-sm hover:bg-gray-200 transition-colors"
                        >
                          取消
                        </button>
                        <button
                          onClick={handleDeleteGood}
                          className="px-4 py-2 bg-red-600 text-white rounded-md text-sm hover:bg-red-700 transition-colors"
                        >
                          确认删除
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Orders Management */}
            {integralTab === 'orders' && (
              <div className="flex flex-col" style={{ maxHeight: '700px' }}>
                <h2 className="text-lg font-semibold mb-4">兑换订单管理</h2>
                <p className="text-sm text-gray-500 mb-4">查看和管理用户的商品兑换记录</p>

                {/* Orders List with scroll */}
                <div className="overflow-x-auto flex-1" style={{ overflowY: 'auto' }}>
                  <table className="w-full text-left">
                    <thead className="sticky top-0 bg-gray-50">
                      <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wider">
                        <th className="px-6 py-3 font-medium">订单信息</th>
                        <th className="px-6 py-3 font-medium">用户</th>
                        <th className="px-6 py-3 font-medium">消耗积分</th>
                        <th className="px-6 py-3 font-medium">状态</th>
                        <th className="px-6 py-3 font-medium">兑换时间</th>
                        <th className="px-6 py-3 font-medium text-right">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {(() => {
                        // 格式化时间 - 只显示日期（北京时间）
                        const formatTime = (dateString: string) => {
                          const date = new Date(dateString);
                          return date.toLocaleDateString('zh-CN', {
                            timeZone: 'Asia/Shanghai',
                            year: 'numeric',
                            month: '2-digit',
                            day: '2-digit'
                          }).replace(/\//g, '/');
                        };
                        // 分页逻辑
                        const startIndex = (ordersPage - 1) * ordersPerPage;
                        const endIndex = startIndex + ordersPerPage;
                        const paginatedOrders = orders.slice(startIndex, endIndex);
                        
                        if (orders.length === 0) {
                          return (
                            <tr>
                              <td colSpan={6} className="px-6 py-12 text-center text-gray-500">
                                <i className="fas fa-box text-4xl mb-2 opacity-50"></i>
                                <p>暂无兑换订单</p>
                              </td>
                            </tr>
                          );
                        }
                        
                        return paginatedOrders.map((order) => {
                          const orderGood = order.good || goods.find(g => g.id === order.goodId);
                          const orderUser = order.user;
                          return (
                            <tr key={order.id} className="hover:bg-gray-50">
                              <td className="px-6 py-4">
                                <div>
                                  <div className="font-medium text-gray-900">
                                    {orderGood?.name || '商品已删除'}
                                  </div>
                                  <div className="text-xs text-gray-400 mt-1">
                                    订单号: {order.id.slice(0, 6)}
                                  </div>
                                </div>
                              </td>
                              <td className="px-6 py-4">
                                <div className="flex items-center gap-2">
                                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center text-sm font-medium text-white">
                                    {orderUser?.name?.slice(0, 1) || order.userId?.slice(0, 1).toUpperCase()}
                                  </div>
                                  <div className="flex flex-col">
                                    <span className="text-sm font-medium text-gray-800">
                                      {orderUser?.name || '未知用户'}
                                    </span>
                                    {orderUser?.department && (
                                      <span className="text-xs text-gray-500">
                                        {orderUser.department}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="px-6 py-4">
                                <span className="text-lg font-bold text-red-600">{order.costSnapshot}</span>
                                <span className="text-xs text-gray-500 ml-1">积分</span>
                              </td>
                              <td className="px-6 py-4">
                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${order.status === 'COMPLETED'
                                  ? 'bg-green-100 text-green-800'
                                  : 'bg-yellow-100 text-yellow-800'}`}>
                                  {order.status === 'COMPLETED' ? '已发放' : '待发放'}
                                </span>
                              </td>
                              <td className="px-6 py-4">
                                <span className="text-sm text-gray-500">
                                  {formatTime(order.createdAt)}
                                </span>
                              </td>
                              <td className="px-6 py-4 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  {order.status === 'PENDING' && (
                                    <button
                                      onClick={() => {
                                        setOrderToComplete(order);
                                        setShowCompleteModal(true);
                                      }}
                                      className="px-3 py-1 bg-green-100 text-green-700 rounded-md text-sm hover:bg-green-200 transition-colors"
                                    >
                                      <i className="fas fa-check mr-1"></i> 确认发放
                                    </button>
                                  )}
                                  {order.status === 'COMPLETED' && (
                                    <span className="text-sm text-gray-500">已完成</span>
                                  )}
                                  <button
                                    onClick={() => {
                                      setOrderToDelete(order);
                                      setShowDeleteOrderModal(true);
                                    }}
                                    className="px-3 py-1 bg-red-100 text-red-700 rounded-md text-sm hover:bg-red-200 transition-colors"
                                  >
                                    <i className="fas fa-trash-alt mr-1"></i> 删除
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        });
                      })()}
                    </tbody>
                  </table>
                </div>
                
                {/* Pagination */}
                {orders.length > ordersPerPage && (
                  <div className="flex justify-center items-center gap-2 mt-4 pt-4 border-t border-gray-200">
                    <button
                      onClick={() => setOrdersPage(p => Math.max(1, p - 1))}
                      disabled={ordersPage === 1}
                      className="px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      上一页
                    </button>
                    <span className="text-sm text-gray-600">
                      第 {ordersPage} 页 / 共 {Math.ceil(orders.length / ordersPerPage)} 页
                      （共 {orders.length} 条记录）
                    </span>
                    <button
                      onClick={() => setOrdersPage(p => Math.min(Math.ceil(orders.length / ordersPerPage), p + 1))}
                      disabled={ordersPage >= Math.ceil(orders.length / ordersPerPage)}
                      className="px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      下一页
                    </button>
                  </div>
                )}

                {/* Complete Order Modal */}
                {showCompleteModal && orderToComplete && (
                  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                    <div className="bg-white rounded-xl shadow-xl p-6 max-w-md w-full">
                      <h3 className="text-lg font-semibold text-gray-800 mb-4">确认发放</h3>
                      <p className="text-gray-600 mb-6">
                        确定要将订单 "{orderToComplete.id.slice(0, 8)}...{orderToComplete.id.slice(-8)}" 标记为已发放吗？
                      </p>
                      <div className="flex justify-end gap-3">
                        <button
                          onClick={() => {
                            setShowCompleteModal(false);
                            setOrderToComplete(null);
                          }}
                          className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md text-sm hover:bg-gray-200 transition-colors"
                        >
                          取消
                        </button>
                        <button
                          onClick={handleCompleteOrder}
                          className="px-4 py-2 bg-green-600 text-white rounded-md text-sm hover:bg-green-700 transition-colors"
                        >
                          确认
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Delete Order Modal */}
                {showDeleteOrderModal && orderToDelete && (
                  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                    <div className="bg-white rounded-xl shadow-xl p-6 max-w-md w-full">
                      <h3 className="text-lg font-semibold text-gray-800 mb-4">确认删除</h3>
                      <p className="text-gray-600 mb-6">
                        确定要删除订单 "{orderToDelete.id.slice(0, 8)}...{orderToDelete.id.slice(-8)}" 吗？此操作不可恢复。
                      </p>
                      <div className="flex justify-end gap-3">
                        <button
                          onClick={() => {
                            setShowDeleteOrderModal(false);
                            setOrderToDelete(null);
                          }}
                          className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md text-sm hover:bg-gray-200 transition-colors"
                        >
                          取消
                        </button>
                        <button
                          onClick={handleDeleteOrder}
                          className="px-4 py-2 bg-red-600 text-white rounded-md text-sm hover:bg-red-700 transition-colors"
                        >
                          删除
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Manual Point Intervention */}
            {integralTab === 'manual' && (
              <div>
                <h2 className="text-lg font-semibold mb-4">积分人工干预</h2>
                <p className="text-sm text-gray-500 mb-6">手动为用户添加积分，用于特殊贡献奖励</p>

                {/* Manual Intervention Form */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Left: Add Points Form */}
                  <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                    <h3 className="text-md font-semibold text-gray-800 mb-4">添加积分</h3>
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">用户</label>
                        <div className="relative">
                          <input
                            type="text"
                            value={userSearchQuery}
                            onChange={(e) => handleUserSearch(e.target.value)}
                            onFocus={() => setShowUserSearchResults(true)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-primary"
                            placeholder="输入用户名称或邮箱"
                          />
                          {isSearchingUsers && (
                            <div className="absolute right-3 top-1/2 transform -translate-y-1/2 text-primary">
                              <i className="fas fa-circle-notch fa-spin"></i>
                            </div>
                          )}
                          {showUserSearchResults && (
                            <div className="absolute z-50 w-full bg-white border border-gray-200 rounded-md shadow-lg mt-1 max-h-80 overflow-y-auto">
                              {isSearchingUsers ? (
                                <div className="px-4 py-6 text-center text-gray-500">
                                  <i className="fas fa-circle-notch fa-spin text-xl mb-2"></i>
                                  <p>搜索中...</p>
                                </div>
                              ) : userSearchResults.length > 0 ? (
                                <div className="space-y-1">
                                  {userSearchResults.map(user => (
                                    <div 
                                      key={user.id}
                                      className="px-4 py-3 hover:bg-blue-50 cursor-pointer transition-colors border-b border-gray-50 last:border-b-0"
                                      onClick={() => handleSelectUser(user)}
                                    >
                                      <div className="flex items-center gap-4">
                                        <div className="flex-1 min-w-0">
                                          <div className="font-medium text-gray-800 truncate">{user.name}</div>
                                          <div className="flex flex-wrap gap-2 mt-1">
                                            <span className="text-xs px-2 py-1 bg-gray-100 text-gray-600 rounded-full truncate">
                                              {user.email}
                                            </span>
                                            <span className="text-xs px-2 py-1 bg-blue-100 text-blue-700 rounded-full truncate">
                                              {user.department}
                                            </span>
                                          </div>
                                        </div>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              ) : userSearchQuery.trim() !== '' ? (
                                <div className="px-4 py-6 text-center text-gray-500">
                                  <i className="fas fa-search text-2xl mb-2"></i>
                                  <p className="font-medium">未找到匹配的用户</p>
                                  <p className="text-sm mt-1">请尝试使用不同的关键词搜索</p>
                                </div>
                              ) : null}
                            </div>
                          )}
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">积分数量</label>
                        <input
                          type="number"
                          min="1"
                          value={manualPoints}
                          onChange={(e) => setManualPoints(Number(e.target.value))}
                          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-primary"
                          placeholder="输入积分数量"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">备注</label>
                        <textarea
                          value={manualRemark}
                          onChange={(e) => setManualRemark(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-primary resize-vertical"
                          rows={3}
                          placeholder="输入积分发放原因，如：CTO特批奖励"
                        ></textarea>
                      </div>
                      <div className="mt-6">
                        <button
                          onClick={handleAddManualPoints}
                          className="w-full px-4 py-2 rounded-md text-sm transition-all flex items-center justify-center text-white"
                          style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
                        >
                          <i className="fas fa-coins mr-2"></i> 发放积分
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Right: Recent Interventions */}
                  <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 flex flex-col" style={{ maxHeight: '700px' }}>
                    <h3 className="text-md font-semibold text-gray-800 mb-4">最近干预记录</h3>
                    <div className="overflow-x-auto flex-1" style={{ overflowY: 'auto' }}>
                      <table className="w-full text-left border-collapse">
                        <thead className="sticky top-0 z-10">
                          <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wider">
                            <th className="px-4 py-3 font-medium bg-gray-50">用户</th>
                            <th className="px-4 py-3 font-medium bg-gray-50">积分变动</th>
                            <th className="px-4 py-3 font-medium bg-gray-50">备注</th>
                            <th className="px-4 py-3 font-medium bg-gray-50">操作时间</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {isLoadingInterventions ? (
                            <tr>
                              <td colSpan={4} className="px-4 py-8 text-center text-gray-500">
                                <div className="animate-spin rounded-full h-6 w-6 border-t-2 border-b-2 border-primary mx-auto mb-2"></div>
                                <p>加载中...</p>
                              </td>
                            </tr>
                          ) : interventionLogs.length === 0 ? (
                            <tr>
                              <td colSpan={4} className="px-4 py-8 text-center text-gray-500">
                                <i className="fas fa-history text-4xl mb-2 opacity-50"></i>
                                <p>暂无干预记录</p>
                              </td>
                            </tr>
                          ) : (
                            (() => {
                              // 格式化时间 - 只显示日期（北京时间）
                              const formatTime = (dateString: string) => {
                                const date = new Date(dateString);
                                return date.toLocaleDateString('zh-CN', {
                                  timeZone: 'Asia/Shanghai',
                                  year: 'numeric',
                                  month: '2-digit',
                                  day: '2-digit'
                                }).replace(/\//g, '/');
                              };
                              
                              // 计算分页数据
                              const startIndex = (interventionPage - 1) * interventionPerPage;
                              const endIndex = startIndex + interventionPerPage;
                              const paginatedLogs = interventionLogs.slice(startIndex, endIndex);
                              
                              return paginatedLogs.map((log, index) => (
                                <tr 
                                  key={log.id} 
                                  className="hover:bg-gray-50 transition-all duration-300 ease-in-out"
                                  style={{
                                    animation: `fadeInUp 0.3s ease-out ${index * 0.05}s both`
                                  }}
                                >
                                  <td className="px-4 py-3">
                                    <div className="flex items-center gap-2">
                                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center text-sm font-medium text-white">
                                        {log.user?.name?.slice(0, 1) || log.userId?.slice(0, 1).toUpperCase()}
                                      </div>
                                      <div className="flex flex-col">
                                        <span className="text-sm font-medium text-gray-800">
                                          {log.user?.name || '未知用户'}
                                        </span>
                                        {log.user?.department && (
                                          <span className="text-xs text-gray-500">
                                            {log.user.department}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </td>
                                  <td className="px-4 py-3">
                                    <span className={`text-lg font-bold ${log.points >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                      {log.points >= 0 ? '+' : ''}{log.points}
                                    </span>
                                    <span className="text-xs text-gray-500 ml-1">积分</span>
                                  </td>
                                  <td className="px-4 py-3">
                                    <span className="text-sm text-gray-500">{log.remark}</span>
                                  </td>
                                  <td className="px-4 py-3">
                                    <span className="text-sm text-gray-500">
                                      {formatTime(log.createdAt)}
                                    </span>
                                  </td>
                                </tr>
                              ));
                            })()
                          )}
                        </tbody>
                      </table>
                    </div>
                    
                    {/* Pagination */}
                    {!isLoadingInterventions && interventionLogs.length > interventionPerPage && (
                      <div className="flex flex-col sm:flex-row justify-between items-center gap-3 mt-4 pt-4 border-t border-gray-200">
                        <span className="text-xs text-gray-500 order-2 sm:order-1">
                          共 {interventionLogs.length} 条记录，第 {interventionPage} / {Math.ceil(interventionLogs.length / interventionPerPage)} 页
                        </span>
                        <div className="flex items-center gap-2 order-1 sm:order-2">
                          {/* First Page */}
                          <button
                            onClick={() => setInterventionPage(1)}
                            disabled={interventionPage === 1}
                            className="hidden sm:flex px-2 py-1.5 text-xs bg-gray-100 text-gray-700 rounded hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200"
                            title="首页"
                          >
                            <i className="fas fa-angle-double-left"></i>
                          </button>
                          
                          {/* Previous Page */}
                          <button
                            onClick={() => setInterventionPage(p => Math.max(1, p - 1))}
                            disabled={interventionPage === 1}
                            className="px-3 py-1.5 text-xs bg-gray-100 text-gray-700 rounded hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 flex items-center gap-1"
                          >
                            <i className="fas fa-chevron-left"></i>
                            <span className="hidden sm:inline">上一页</span>
                          </button>
                          
                          {/* Page Numbers */}
                          <div className="flex items-center gap-1">
                            {(() => {
                              const totalPages = Math.ceil(interventionLogs.length / interventionPerPage);
                              const currentPage = interventionPage;
                              const pages: (number | string)[] = [];
                              
                              if (totalPages <= 7) {
                                for (let i = 1; i <= totalPages; i++) {
                                  pages.push(i);
                                }
                              } else {
                                if (currentPage <= 3) {
                                  pages.push(1, 2, 3, 4, '...', totalPages);
                                } else if (currentPage >= totalPages - 2) {
                                  pages.push(1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
                                } else {
                                  pages.push(1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages);
                                }
                              }
                              
                              return pages.map((page, idx) => (
                                page === '...' ? (
                                  <span key={`ellipsis-${idx}`} className="px-2 py-1.5 text-xs text-gray-500">...</span>
                                ) : (
                                  <button
                                    key={page}
                                    onClick={() => setInterventionPage(page as number)}
                                    className={`min-w-[28px] px-2 py-1.5 text-xs rounded transition-all duration-200 ${
                                      currentPage === page
                                        ? 'text-white shadow-sm'
                                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                                    }`}
                                    style={currentPage === page ? { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' } : {}}
                                  >
                                    {page}
                                  </button>
                                )
                              ));
                            })()}
                          </div>
                          
                          {/* Next Page */}
                          <button
                            onClick={() => setInterventionPage(p => Math.min(Math.ceil(interventionLogs.length / interventionPerPage), p + 1))}
                            disabled={interventionPage >= Math.ceil(interventionLogs.length / interventionPerPage)}
                            className="px-3 py-1.5 text-xs bg-gray-100 text-gray-700 rounded hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 flex items-center gap-1"
                          >
                            <span className="hidden sm:inline">下一页</span>
                            <i className="fas fa-chevron-right"></i>
                          </button>
                          
                          {/* Last Page */}
                          <button
                            onClick={() => setInterventionPage(Math.ceil(interventionLogs.length / interventionPerPage))}
                            disabled={interventionPage >= Math.ceil(interventionLogs.length / interventionPerPage)}
                            className="hidden sm:flex px-2 py-1.5 text-xs bg-gray-100 text-gray-700 rounded hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200"
                            title="末页"
                          >
                            <i className="fas fa-angle-double-right"></i>
                          </button>
                        </div>
                      </div>
                    )}
                    
                    {/* No more data hint */}
                    {!isLoadingInterventions && interventionLogs.length > 0 && interventionLogs.length <= interventionPerPage && (
                      <div className="text-center py-3 mt-4 pt-4 border-t border-gray-200">
                        <span className="text-xs text-gray-400">已显示全部 {interventionLogs.length} 条记录</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* User Points Management */}
            {integralTab === 'users' && (
              <div className="flex flex-col" style={{ maxHeight: '700px' }}>
                <div className="flex justify-between items-center mb-4">
                  <div>
                    <h2 className="text-lg font-semibold">学员积分情况</h2>
                    <p className="text-sm text-gray-500">查看所有学员的积分情况，按积分从高到低排序</p>
                  </div>
                  {/* Batch Clear Button */}
                  {selectedUserIds.length > 0 && (
                    <button
                      onClick={() => {
                        setIsClearingBatch(true);
                        setShowClearModal(true);
                      }}
                      className="px-4 py-2 bg-red-500 text-white rounded-md text-sm font-medium hover:bg-red-600 transition-all shadow-sm"
                    >
                      <i className="fas fa-trash-alt mr-1"></i> 批量清空积分 ({selectedUserIds.length})
                    </button>
                  )}
                </div>

                {/* User Points List with scroll */}
                <div className="overflow-x-auto flex-1" style={{ overflowY: 'auto' }}>
                  <table className="w-full text-left">
                    <thead className="sticky top-0 bg-gray-50">
                      <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wider">
                        <th className="px-4 py-3 font-medium w-12">
                          <input
                            type="checkbox"
                            checked={(() => {
                              const startIndex = (userPointsPage - 1) * userPointsPerPage;
                              const endIndex = startIndex + userPointsPerPage;
                              const paginatedUsers = userPoints.slice(startIndex, endIndex);
                              return paginatedUsers.length > 0 && paginatedUsers.every(u => selectedUserIds.includes(u.id));
                            })()}
                            onChange={(e) => {
                              const startIndex = (userPointsPage - 1) * userPointsPerPage;
                              const endIndex = startIndex + userPointsPerPage;
                              const paginatedUsers = userPoints.slice(startIndex, endIndex);
                              if (e.target.checked) {
                                setSelectedUserIds(prev => [...new Set([...prev, ...paginatedUsers.map(u => u.id)])]);
                              } else {
                                setSelectedUserIds(prev => prev.filter(id => !paginatedUsers.some(u => u.id === id)));
                              }
                            }}
                            className="rounded text-primary focus:ring-primary"
                          />
                        </th>
                        <th className="px-4 py-3 font-medium">排名</th>
                        <th className="px-4 py-3 font-medium">学员信息</th>
                        <th className="px-4 py-3 font-medium">部门</th>
                        <th className="px-4 py-3 font-medium text-right">当前积分</th>
                        <th className="px-4 py-3 font-medium text-center">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {isLoadingUserPoints ? (
                        <tr>
                          <td colSpan={6} className="px-6 py-12 text-center text-gray-500">
                            <div className="animate-spin rounded-full h-6 w-6 border-t-2 border-b-2 border-primary mx-auto mb-2"></div>
                            <p>加载中...</p>
                          </td>
                        </tr>
                      ) : userPoints.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-6 py-12 text-center text-gray-500">
                            <i className="fas fa-users text-4xl mb-2 opacity-50"></i>
                            <p>暂无学员数据</p>
                          </td>
                        </tr>
                      ) : (
                        (() => {
                          const startIndex = (userPointsPage - 1) * userPointsPerPage;
                          const endIndex = startIndex + userPointsPerPage;
                          const paginatedUsers = userPoints.slice(startIndex, endIndex);
                          
                          return paginatedUsers.map((user, index) => {
                            const rank = startIndex + index + 1;
                            const hasPoints = (user.points || 0) > 0;
                            return (
                              <tr key={user.id} className="hover:bg-gray-50">
                                <td className="px-4 py-4">
                                  <input
                                    type="checkbox"
                                    checked={selectedUserIds.includes(user.id)}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setSelectedUserIds(prev => [...prev, user.id]);
                                      } else {
                                        setSelectedUserIds(prev => prev.filter(id => id !== user.id));
                                      }
                                    }}
                                    className="rounded text-primary focus:ring-primary"
                                  />
                                </td>
                                <td className="px-4 py-4">
                                  <span className={`inline-flex items-center justify-center w-8 h-8 rounded-full text-sm font-bold ${
                                    rank === 1 ? 'bg-yellow-100 text-yellow-700' :
                                    rank === 2 ? 'bg-gray-100 text-gray-700' :
                                    rank === 3 ? 'bg-orange-100 text-orange-700' :
                                    'bg-blue-50 text-blue-600'
                                  }`}>
                                    {rank}
                                  </span>
                                </td>
                                <td className="px-4 py-4">
                                  <div className="flex items-center gap-3">
                                    {user.avatar && user.avatar !== '/default-product.png' ? (
                                      <img src={user.avatar} className="w-10 h-10 rounded-full object-cover" alt="" />
                                    ) : (
                                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center text-sm font-medium text-white">
                                        {user.name?.slice(0, 1) || '?'}
                                      </div>
                                    )}
                                    <span className="text-sm font-medium text-gray-800">{user.name || '未知用户'}</span>
                                  </div>
                                </td>
                                <td className="px-4 py-4">
                                  <span className="text-sm text-gray-600">{user.department || '-'}</span>
                                </td>
                                <td className="px-4 py-4 text-right">
                                  <span className="text-xl font-bold text-primary">{user.points || 0}</span>
                                  <span className="text-xs text-gray-500 ml-1">积分</span>
                                </td>
                                <td className="px-4 py-4 text-center">
                                  <div className="flex items-center justify-center gap-2">
                                    <button
                                      onClick={() => {
                                        setDeductingUser(user);
                                        setDeductPoints(0);
                                        setDeductRemark('');
                                        setShowDeductModal(true);
                                      }}
                                      disabled={!hasPoints}
                                      className={`px-3 py-1.5 rounded text-xs font-medium transition-all ${
                                        hasPoints 
                                          ? 'bg-orange-100 text-orange-700 hover:bg-orange-200' 
                                          : 'bg-gray-100 text-gray-400 cursor-not-allowed'
                                      }`}
                                      title={hasPoints ? '扣除积分' : '用户没有积分可扣除'}
                                    >
                                      <i className="fas fa-minus-circle mr-1"></i>扣除
                                    </button>
                                    <button
                                      onClick={() => {
                                        setClearingUser(user);
                                        setIsClearingBatch(false);
                                        setShowClearModal(true);
                                      }}
                                      disabled={!hasPoints}
                                      className={`px-3 py-1.5 rounded text-xs font-medium transition-all ${
                                        hasPoints 
                                          ? 'bg-red-100 text-red-700 hover:bg-red-200' 
                                          : 'bg-gray-100 text-gray-400 cursor-not-allowed'
                                      }`}
                                      title={hasPoints ? '清空积分' : '用户没有积分可清空'}
                                    >
                                      <i className="fas fa-trash-alt mr-1"></i>清空
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          });
                        })()
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                {userPoints.length > userPointsPerPage && (
                  <div className="flex justify-center items-center gap-2 mt-4 pt-4 border-t border-gray-200">
                    <button
                      onClick={() => setUserPointsPage(p => Math.max(1, p - 1))}
                      disabled={userPointsPage === 1}
                      className="px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      上一页
                    </button>
                    <span className="text-sm text-gray-600">
                      第 {userPointsPage} 页 / 共 {Math.ceil(userPoints.length / userPointsPerPage)} 页
                      （共 {userPoints.length} 人）
                    </span>
                    <button
                      onClick={() => setUserPointsPage(p => Math.min(Math.ceil(userPoints.length / userPointsPerPage), p + 1))}
                      disabled={userPointsPage >= Math.ceil(userPoints.length / userPointsPerPage)}
                      className="px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      下一页
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Auto Point Config Management */}
            {integralTab === 'auto' && (
              <div className="flex flex-col gap-6" style={{ maxHeight: '700px', overflowY: 'auto' }}>
                {/* 积分自动发放配置 */}
                <div>
                  <div className="mb-4">
                    <h2 className="text-lg font-semibold">积分自动发放配置</h2>
                    <p className="text-sm text-gray-500">配置各类自动发放积分的基础分值，修改后立即生效（不影响已发放的积分）</p>
                  </div>

                  {isLoadingPointConfigs ? (
                    <div className="flex items-center justify-center py-8">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                    </div>
                  ) : pointConfigs.length === 0 ? (
                    <div className="text-center py-8 text-gray-500">
                      暂无配置数据，请先在数据库中初始化
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                              配置类型
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                              说明
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                              当前分值
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                              操作
                            </th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {pointConfigs.map((config: any) => (
                            <tr key={config.id} className="hover:bg-gray-50">
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div className="text-sm font-medium text-gray-900">
                                  {config.configName}
                                </div>
                                <div className="text-xs text-gray-500">
                                  {config.configType}
                                </div>
                              </td>
                              <td className="px-6 py-4">
                                <div className="text-sm text-gray-500">
                                  {config.description}
                                </div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                {editingConfigId === config.id ? (
                                  <input
                                    type="number"
                                    value={editingConfigValue}
                                    onChange={(e) => setEditingConfigValue(Number(e.target.value))}
                                    className="w-24 px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                                    min="0"
                                    step="0.01"
                                  />
                                ) : (
                                  <div className="text-sm font-semibold text-primary">
                                    {config.configValue}
                                    {config.configType === 'EXAM_PASS' ? '分(按比例)' : '分'}
                                  </div>
                                )}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                {editingConfigId === config.id ? (
                                  <div className="flex gap-2">
                                    <button
                                      onClick={async () => {
                                        try {
                                          await pointApi.updatePointConfig(config.configType, editingConfigValue);
                                          setPointConfigs(pointConfigs.map((c: any) => 
                                            c.id === config.id ? { ...c, configValue: editingConfigValue } : c
                                          ));
                                          setEditingConfigId(null);
                                        } catch (error) {
                                          console.error('Failed to update config:', error);
                                          alert('更新失败');
                                        }
                                      }}
                                      className="px-3 py-1 rounded text-sm transition-all text-white"
                                      style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
                                    >
                                      保存
                                    </button>
                                    <button
                                      onClick={() => {
                                        setEditingConfigId(null);
                                      }}
                                      className="px-3 py-1 bg-gray-200 text-gray-700 rounded text-sm hover:bg-gray-300"
                                    >
                                      取消
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => {
                                      setEditingConfigId(config.id);
                                      setEditingConfigValue(config.configValue);
                                    }}
                                    className="px-3 py-1 rounded text-sm transition-all text-white"
                                    style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
                                  >
                                    修改
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* 积分自动发放记录 */}
                <div className="mt-6">
                  <div className="mb-4 flex justify-between items-center">
                    <div>
                      <h2 className="text-lg font-semibold">积分自动发放记录</h2>
                      <p className="text-sm text-gray-500">记录所有自动触发积分发放的操作</p>
                    </div>
                    {/* 搜索框 */}
                    <div className="flex items-center gap-2">
                      <div className="relative">
                        <input
                          type="text"
                          placeholder="搜索用户名称"
                          value={autoPointLogsSearch}
                          onChange={(e) => {
                            setAutoPointLogsSearch(e.target.value);
                            setAutoPointLogsPage(1);
                          }}
                          className="pl-9 pr-4 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-primary w-48"
                        />
                        <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 text-sm"></i>
                      </div>
                    </div>
                  </div>

                  {isLoadingAutoPointLogs ? (
                    <div className="flex items-center justify-center py-8">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                    </div>
                  ) : autoPointLogs.length === 0 ? (
                    <div className="text-center py-8 text-gray-500 bg-gray-50 rounded-lg">
                      <i className="fas fa-history text-4xl mb-2 opacity-50"></i>
                      <p>暂无自动发放记录</p>
                    </div>
                  ) : (
                    <>
                      <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-gray-200">
                          <thead className="bg-gray-50">
                            <tr>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                触发时间
                              </th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                用户信息
                              </th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                触发类型
                              </th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                积分数量
                              </th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                说明
                              </th>
                            </tr>
                          </thead>
                          <tbody className="bg-white divide-y divide-gray-200">
                            {autoPointLogs.map((log: any) => (
                              <tr key={log.id} className="hover:bg-gray-50">
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <div className="text-sm text-gray-900">
                                    {new Date(log.createdAt).toLocaleDateString('zh-CN')}
                                  </div>
                                  <div className="text-xs text-gray-500">
                                    {new Date(log.createdAt).toLocaleTimeString('zh-CN')}
                                  </div>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <div className="flex items-center gap-3">
                                    {log.user?.avatar && log.user.avatar !== '/default-product.png' ? (
                                      <img src={log.user.avatar} className="w-8 h-8 rounded-full object-cover" alt="" />
                                    ) : (
                                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center text-xs font-medium text-white">
                                        {log.user?.name?.slice(0, 1) || '?'}
                                      </div>
                                    )}
                                    <div>
                                      <div className="text-sm font-medium text-gray-900">
                                        {log.user?.name || '未知用户'}
                                      </div>
                                      <div className="text-xs text-gray-500">
                                        {log.user?.department || '-'}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                                    log.sourceType === 'COURSE' ? 'bg-green-100 text-green-800' :
                                    log.sourceType === 'EXAM' ? 'bg-blue-100 text-blue-800' :
                                    'bg-purple-100 text-purple-800'
                                  }`}>
                                    {log.sourceTypeName}
                                  </span>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <span className="text-sm font-bold text-primary">+{log.amount}</span>
                                  <span className="text-xs text-gray-500 ml-1">积分</span>
                                </td>
                                <td className="px-6 py-4">
                                  <div className="text-sm text-gray-500 max-w-xs truncate" title={log.description}>
                                    {log.description}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* 分页 */}
                      {autoPointLogsTotal > autoPointLogsPerPage && (
                        <div className="flex justify-center items-center gap-2 mt-4 pt-4 border-t border-gray-200">
                          <button
                            onClick={() => setAutoPointLogsPage(p => Math.max(1, p - 1))}
                            disabled={autoPointLogsPage === 1}
                            className="px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            上一页
                          </button>
                          <span className="text-sm text-gray-600">
                            第 {autoPointLogsPage} 页 / 共 {Math.ceil(autoPointLogsTotal / autoPointLogsPerPage)} 页
                            （共 {autoPointLogsTotal} 条记录）
                          </span>
                          <button
                            onClick={() => setAutoPointLogsPage(p => Math.min(Math.ceil(autoPointLogsTotal / autoPointLogsPerPage), p + 1))}
                            disabled={autoPointLogsPage >= Math.ceil(autoPointLogsTotal / autoPointLogsPerPage)}
                            className="px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            下一页
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* --- TAGS MANAGEMENT TAB --- */}
      {activeTab === 'tags' && (
        <div className="flex-1 flex flex-col overflow-hidden animate-fade-in" style={{ background: '#fdf8f8' }}>
          {/* Header */}
          <div className="p-6 flex justify-between items-center" style={{ background: 'white', borderBottom: '1px solid rgba(196, 30, 58, 0.08)' }}>
            <div className="flex items-center gap-4">
              <h2 className="text-xl font-semibold" style={{ fontFamily: 'Playfair Display, Noto Sans SC, serif', color: '#2d1810' }}>标签管理</h2>
              <span className="text-sm" style={{ color: '#8b6b6b' }}>管理课程标签，支持创建、编辑、删除和合并</span>
            </div>
            <button
              onClick={() => {
                setNewTagName('');
                setNewTagColor('#3B82F6');
                setShowCreateTagModal(true);
              }}
              className="px-5 py-2 rounded-md transition-all text-sm font-medium shadow-sm hover:-translate-y-0.5"
              style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white', boxShadow: '0 4px 12px rgba(196, 30, 58, 0.3)' }}
            >
              <div className="flex items-center gap-1">
                <i className="fas fa-plus"></i>
                <span>新建标签</span>
              </div>
            </button>
          </div>

          {/* Search */}
          <div className="px-6 py-4">
            <div className="relative max-w-md">
              <i className="fas fa-search absolute left-4 top-1/2 transform -translate-y-1/2 text-sm" style={{ color: '#8b6b6b' }}></i>
              <input
                type="text"
                placeholder="搜索标签名称..."
                value={tagSearchQuery}
                onChange={(e) => setTagSearchQuery(e.target.value)}
                className="w-full pl-11 pr-4 py-3 text-sm transition-all outline-none"
                style={{ 
                  background: 'white', 
                  border: '2px solid transparent', 
                  borderRadius: '12px',
                  color: '#2d1810',
                  boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)'
                }}
                onFocus={(e) => {
                  e.currentTarget.style.borderColor = '#e85d75';
                  e.currentTarget.style.boxShadow = '0 4px 12px rgba(196, 30, 58, 0.1)';
                }}
                onBlur={(e) => {
                  e.currentTarget.style.borderColor = 'transparent';
                  e.currentTarget.style.boxShadow = '0 2px 8px rgba(196, 30, 58, 0.06)';
                }}
              />
            </div>
          </div>

          {/* Tags List */}
          <div className="flex-1 px-6 pb-6 overflow-auto">
            {isLoadingTags ? (
              <div className="flex items-center justify-center h-64">
                <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2" style={{ borderColor: '#c41e3a' }}></div>
              </div>
            ) : tags.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-64" style={{ background: 'white', borderRadius: '12px', boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)' }}>
                <div className="w-20 h-20 rounded-full flex items-center justify-center mb-4" style={{ background: 'linear-gradient(180deg, #fdf2f2 0%, #f8e8e8 100%)' }}>
                  <i className="fas fa-tags text-3xl" style={{ color: '#c41e3a' }}></i>
                </div>
                <p style={{ color: '#5c4033', fontSize: '16px', fontWeight: 500 }}>暂无标签</p>
                <p className="text-sm mt-2" style={{ color: '#8b6b6b' }}>点击右上角按钮创建新标签</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {tags.map(tag => (
                  <div
                    key={tag.id}
                    className="p-5 transition-all group"
                    style={{ 
                      background: 'white', 
                      borderRadius: '12px', 
                      boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.boxShadow = '0 16px 48px rgba(196, 30, 58, 0.12)';
                      e.currentTarget.style.transform = 'translateY(-4px)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.boxShadow = '0 2px 8px rgba(196, 30, 58, 0.06)';
                      e.currentTarget.style.transform = 'translateY(0)';
                    }}
                  >
                    <div className="flex items-start justify-between mb-4">
                      <span
                        className="inline-flex items-center px-4 py-1.5 rounded-full text-sm font-medium"
                        style={{ backgroundColor: `${tag.color}20`, color: tag.color, border: `1px solid ${tag.color}40` }}
                      >
                        {tag.name}
                      </span>
                      <div className="flex gap-1">
                        <button
                          onClick={() => {
                            setEditingTag(tag);
                            setNewTagName(tag.name);
                            setNewTagColor(tag.color);
                            setShowEditTagModal(true);
                          }}
                          className="w-8 h-8 rounded-full flex items-center justify-center transition-all opacity-0 group-hover:opacity-100"
                          style={{ background: 'rgba(59, 130, 246, 0.08)', color: '#3b82f6' }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = 'rgba(59, 130, 246, 0.15)';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = 'rgba(59, 130, 246, 0.08)';
                          }}
                          title="编辑"
                        >
                          <i className="fas fa-edit text-xs"></i>
                        </button>
                        <button
                          onClick={() => {
                            setTagToMergeSource(tag);
                            setTagToMergeTarget(null);
                            setShowMergeTagModal(true);
                          }}
                          className="w-8 h-8 rounded-full flex items-center justify-center transition-all opacity-0 group-hover:opacity-100"
                          style={{ background: 'rgba(139, 92, 246, 0.08)', color: '#8b5cf6' }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = 'rgba(139, 92, 246, 0.15)';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = 'rgba(139, 92, 246, 0.08)';
                          }}
                          title="合并"
                        >
                          <i className="fas fa-code-merge text-xs"></i>
                        </button>
                        <button
                          onClick={() => {
                            setTagToDelete(tag);
                            setShowDeleteTagModal(true);
                          }}
                          className="w-8 h-8 rounded-full flex items-center justify-center transition-all opacity-0 group-hover:opacity-100"
                          style={{ background: 'rgba(239, 68, 68, 0.08)', color: '#ef4444' }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = 'rgba(239, 68, 68, 0.15)';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = 'rgba(239, 68, 68, 0.08)';
                          }}
                          title="删除"
                        >
                          <i className="fas fa-trash text-xs"></i>
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-sm" style={{ color: '#8b6b6b' }}>
                      <span>使用 {tag.usageCount} 次</span>
                      <span className="text-xs">{new Date(tag.createdAt).toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    <div className="mt-3 pt-3" style={{ borderTop: '1px solid rgba(196, 30, 58, 0.08)' }}>
                      <span className="text-xs flex items-center gap-1" style={{ color: '#8b6b6b' }}>
                        <i className="fas fa-user-circle"></i>
                        创建人：{tag.createdBy || '未知'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* --- SYSTEM LOGS TAB --- */}
      {activeTab === 'systemLogs' && (
        <div className="flex-1 animate-fade-in">
          <SystemLogManager />
        </div>
      )}

      {/* --- PASSWORD MANAGEMENT TAB --- */}
      {activeTab === 'passwordManagement' && (
        <div className="flex-1 bg-white rounded-xl shadow-sm border border-gray-200 p-6 overflow-hidden animate-fade-in">
          <PasswordManagement />
        </div>
      )}

      {/* --- SITE DATA TAB --- */}
      {activeTab === 'siteData' && (
        <div className="flex-1 bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden animate-fade-in">
          <SiteDataPage />
        </div>
      )}

      {/* Create Tag Modal */}
      {showCreateTagModal && (
        <div className="fixed inset-0 flex items-center justify-center z-50" style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-md mx-4 shadow-xl overflow-hidden" style={{ background: 'white', borderRadius: '12px' }}>
            {/* Header */}
            <div className="relative px-6 py-5" style={{ background: 'linear-gradient(135deg, #fdf2f2 0%, #f8e8e8 100%)', borderBottom: '1px solid rgba(196, 30, 58, 0.1)' }}>
              <div className="absolute top-0 left-0 w-1 h-full" style={{ background: 'linear-gradient(180deg, #c41e3a 0%, #e85d75 100%)' }}></div>
              <h3 className="text-lg font-semibold" style={{ fontFamily: 'Playfair Display, Noto Sans SC, serif', color: '#2d1810' }}>创建新标签</h3>
            </div>
            <div className="p-6 space-y-5">
              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: '#5c4033' }}>标签名称</label>
                <input
                  type="text"
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  placeholder="输入标签名称"
                  className="w-full px-4 py-3 text-sm transition-all outline-none"
                  style={{ 
                    background: '#fdf8f8', 
                    border: '2px solid transparent', 
                    borderRadius: '12px',
                    color: '#2d1810'
                  }}
                  onFocus={(e) => {
                    e.currentTarget.style.borderColor = '#e85d75';
                    e.currentTarget.style.background = 'white';
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.borderColor = 'transparent';
                    e.currentTarget.style.background = '#fdf8f8';
                  }}
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-3" style={{ color: '#5c4033' }}>标签颜色</label>
                <div className="flex flex-wrap gap-3">
                  {PRESET_TAG_COLORS.map(color => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setNewTagColor(color)}
                      className="w-10 h-10 rounded-full transition-all"
                      style={{ 
                        backgroundColor: color,
                        transform: newTagColor === color ? 'scale(1.15)' : 'scale(1)',
                        boxShadow: newTagColor === color ? `0 0 0 3px white, 0 0 0 5px ${color}` : 'none'
                      }}
                      onMouseEnter={(e) => {
                        if (newTagColor !== color) {
                          e.currentTarget.style.transform = 'scale(1.1)';
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (newTagColor !== color) {
                          e.currentTarget.style.transform = 'scale(1)';
                        }
                      }}
                    ></button>
                  ))}
                </div>
              </div>
            </div>
            <div className="px-6 py-5 flex justify-end gap-3" style={{ borderTop: '1px solid rgba(196, 30, 58, 0.08)' }}>
              <button
                onClick={() => {
                  setShowCreateTagModal(false);
                  setNewTagName('');
                  setNewTagColor('#3B82F6');
                }}
                className="px-5 py-2.5 rounded-xl text-sm font-medium transition-all"
                style={{ background: '#f5eded', color: '#5c4033' }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = '#e8d5d5';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = '#f5eded';
                }}
              >
                取消
              </button>
              <button
                onClick={handleCreateTag}
                disabled={!newTagName.trim() || isCreatingTag}
                className="px-5 py-2.5 rounded-xl text-sm font-medium transition-all hover:-translate-y-0.5 flex items-center gap-2"
                style={{
                  background: !newTagName.trim() || isCreatingTag ? '#e5e7eb' : 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)',
                  color: !newTagName.trim() || isCreatingTag ? '#9ca3af' : 'white',
                  boxShadow: !newTagName.trim() || isCreatingTag ? 'none' : '0 4px 12px rgba(196, 30, 58, 0.3)',
                  cursor: !newTagName.trim() || isCreatingTag ? 'not-allowed' : 'pointer'
                }}
              >
                {isCreatingTag ? (
                  <>
                    <i className="fas fa-spinner fa-spin"></i>
                    创建中...
                  </>
                ) : (
                  '创建'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Tag Modal */}
      {showEditTagModal && editingTag && (
        <div className="fixed inset-0 flex items-center justify-center z-50" style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-md mx-4 shadow-xl overflow-hidden" style={{ background: 'white', borderRadius: '12px' }}>
            {/* Header */}
            <div className="relative px-6 py-5" style={{ background: 'linear-gradient(135deg, #fdf2f2 0%, #f8e8e8 100%)', borderBottom: '1px solid rgba(196, 30, 58, 0.1)' }}>
              <div className="absolute top-0 left-0 w-1 h-full" style={{ background: 'linear-gradient(180deg, #c41e3a 0%, #e85d75 100%)' }}></div>
              <h3 className="text-lg font-semibold" style={{ fontFamily: 'Playfair Display, Noto Sans SC, serif', color: '#2d1810' }}>编辑标签</h3>
            </div>
            <div className="p-6 space-y-5">
              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: '#5c4033' }}>标签名称</label>
                <input
                  type="text"
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  placeholder="输入标签名称"
                  className="w-full px-4 py-3 text-sm transition-all outline-none"
                  style={{ 
                    background: '#fdf8f8', 
                    border: '2px solid transparent', 
                    borderRadius: '12px',
                    color: '#2d1810'
                  }}
                  onFocus={(e) => {
                    e.currentTarget.style.borderColor = '#e85d75';
                    e.currentTarget.style.background = 'white';
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.borderColor = 'transparent';
                    e.currentTarget.style.background = '#fdf8f8';
                  }}
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-3" style={{ color: '#5c4033' }}>标签颜色</label>
                <div className="flex flex-wrap gap-3">
                  {PRESET_TAG_COLORS.map(color => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setNewTagColor(color)}
                      className="w-10 h-10 rounded-full transition-all"
                      style={{ 
                        backgroundColor: color,
                        transform: newTagColor === color ? 'scale(1.15)' : 'scale(1)',
                        boxShadow: newTagColor === color ? `0 0 0 3px white, 0 0 0 5px ${color}` : 'none'
                      }}
                      onMouseEnter={(e) => {
                        if (newTagColor !== color) {
                          e.currentTarget.style.transform = 'scale(1.1)';
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (newTagColor !== color) {
                          e.currentTarget.style.transform = 'scale(1)';
                        }
                      }}
                    ></button>
                  ))}
                </div>
              </div>
            </div>
            <div className="px-6 py-5 flex justify-end gap-3" style={{ borderTop: '1px solid rgba(196, 30, 58, 0.08)' }}>
              <button
                onClick={() => {
                  setShowEditTagModal(false);
                  setEditingTag(null);
                  setNewTagName('');
                  setNewTagColor('#3B82F6');
                }}
                className="px-5 py-2.5 rounded-xl text-sm font-medium transition-all"
                style={{ background: '#f5eded', color: '#5c4033' }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = '#e8d5d5';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = '#f5eded';
                }}
              >
                取消
              </button>
              <button
                onClick={handleUpdateTag}
                disabled={!newTagName.trim() || isUpdatingTag}
                className="px-5 py-2.5 rounded-xl text-sm font-medium transition-all hover:-translate-y-0.5 flex items-center gap-2"
                style={{
                  background: !newTagName.trim() || isUpdatingTag ? '#e5e7eb' : 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)',
                  color: !newTagName.trim() || isUpdatingTag ? '#9ca3af' : 'white',
                  boxShadow: !newTagName.trim() || isUpdatingTag ? 'none' : '0 4px 12px rgba(196, 30, 58, 0.3)',
                  cursor: !newTagName.trim() || isUpdatingTag ? 'not-allowed' : 'pointer'
                }}
              >
                {isUpdatingTag ? (
                  <>
                    <i className="fas fa-spinner fa-spin"></i>
                    保存中...
                  </>
                ) : (
                  '保存'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Tag Modal */}
      {showDeleteTagModal && tagToDelete && (
        <div className="fixed inset-0 flex items-center justify-center z-50" style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-md mx-4 shadow-xl overflow-hidden" style={{ background: 'white', borderRadius: '12px' }}>
            {/* Header */}
            <div className="relative px-6 py-5" style={{ background: 'linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)', borderBottom: '1px solid rgba(239, 68, 68, 0.1)' }}>
              <div className="absolute top-0 left-0 w-1 h-full" style={{ background: 'linear-gradient(180deg, #ef4444 0%, #f87171 100%)' }}></div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: 'rgba(239, 68, 68, 0.1)' }}>
                  <i className="fas fa-exclamation-triangle" style={{ color: '#ef4444' }}></i>
                </div>
                <h3 className="text-lg font-semibold" style={{ fontFamily: 'Playfair Display, Noto Sans SC, serif', color: '#2d1810' }}>确认删除标签</h3>
              </div>
            </div>
            <div className="p-6">
              <div className="rounded-xl p-4 mb-4" style={{ background: 'rgba(239, 68, 68, 0.04)' }}>
                <p className="mb-3" style={{ color: '#5c4033' }}>
                  确定要删除标签 <span className="font-semibold px-2 py-1 rounded-full text-sm" style={{ background: `${tagToDelete.color}20`, color: tagToDelete.color }}>{tagToDelete.name}</span> 吗？
                </p>
                <p className="text-sm" style={{ color: '#8b6b6b' }}>
                  此操作将移除该标签与所有课程的关联，但不会影响课程本身。
                </p>
              </div>
            </div>
            <div className="px-6 py-5 flex justify-end gap-3" style={{ borderTop: '1px solid rgba(196, 30, 58, 0.08)' }}>
              <button
                onClick={() => {
                  setShowDeleteTagModal(false);
                  setTagToDelete(null);
                }}
                className="px-5 py-2.5 rounded-xl text-sm font-medium transition-all"
                style={{ background: '#f5eded', color: '#5c4033' }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = '#e8d5d5';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = '#f5eded';
                }}
              >
                取消
              </button>
              <button
                onClick={handleDeleteTag}
                disabled={isDeletingTag}
                className="px-5 py-2.5 rounded-xl text-sm font-medium transition-all hover:-translate-y-0.5 flex items-center gap-2"
                style={{
                  background: isDeletingTag ? '#e5e7eb' : 'linear-gradient(135deg, #ef4444 0%, #f87171 100%)',
                  color: isDeletingTag ? '#9ca3af' : 'white',
                  boxShadow: isDeletingTag ? 'none' : '0 4px 12px rgba(239, 68, 68, 0.3)',
                  cursor: isDeletingTag ? 'not-allowed' : 'pointer'
                }}
              >
                {isDeletingTag ? (
                  <>
                    <i className="fas fa-spinner fa-spin"></i>
                    删除中...
                  </>
                ) : (
                  '删除'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Merge Tag Modal */}
      {showMergeTagModal && tagToMergeSource && (
        <div className="fixed inset-0 flex items-center justify-center z-50" style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-md mx-4 shadow-xl overflow-hidden" style={{ background: 'white', borderRadius: '12px' }}>
            {/* Header */}
            <div className="relative px-6 py-5" style={{ background: 'linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%)', borderBottom: '1px solid rgba(139, 92, 246, 0.1)' }}>
              <div className="absolute top-0 left-0 w-1 h-full" style={{ background: 'linear-gradient(180deg, #8b5cf6 0%, #a78bfa 100%)' }}></div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: 'rgba(139, 92, 246, 0.1)' }}>
                  <i className="fas fa-code-merge" style={{ color: '#8b5cf6' }}></i>
                </div>
                <h3 className="text-lg font-semibold" style={{ fontFamily: 'Playfair Display, Noto Sans SC, serif', color: '#2d1810' }}>合并标签</h3>
              </div>
            </div>
            <div className="p-6 space-y-5">
              <div>
                <p className="text-sm mb-4" style={{ color: '#5c4033' }}>
                  将标签 <span className="font-semibold px-2 py-1 rounded-full text-sm" style={{ background: `${tagToMergeSource.color}20`, color: tagToMergeSource.color }}>{tagToMergeSource.name}</span> 合并到：
                </p>
                <div className="max-h-48 overflow-y-auto rounded-xl" style={{ border: '1px solid rgba(196, 30, 58, 0.1)' }}>
                  {tags.filter(t => t.id !== tagToMergeSource.id).map(tag => (
                    <button
                      key={tag.id}
                      onClick={() => setTagToMergeTarget(tag)}
                      className="w-full px-4 py-3 flex items-center gap-3 text-left transition-all"
                      style={{
                        background: tagToMergeTarget?.id === tag.id ? 'rgba(139, 92, 246, 0.08)' : 'white',
                        borderLeft: tagToMergeTarget?.id === tag.id ? '4px solid #8b5cf6' : '4px solid transparent'
                      }}
                      onMouseEnter={(e) => {
                        if (tagToMergeTarget?.id !== tag.id) {
                          e.currentTarget.style.background = 'rgba(196, 30, 58, 0.04)';
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (tagToMergeTarget?.id !== tag.id) {
                          e.currentTarget.style.background = 'white';
                        }
                      }}
                    >
                      <span
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: tag.color }}
                      ></span>
                      <span className="flex-1" style={{ color: '#2d1810' }}>{tag.name}</span>
                      <span className="text-xs" style={{ color: '#8b6b6b' }}>使用 {tag.usageCount} 次</span>
                      {tagToMergeTarget?.id === tag.id && (
                        <i className="fas fa-check" style={{ color: '#8b5cf6' }}></i>
                      )}
                    </button>
                  ))}
                  {tags.filter(t => t.id !== tagToMergeSource.id).length === 0 && (
                    <div className="px-4 py-8 text-center text-sm" style={{ color: '#8b6b6b' }}>
                      没有其他标签可供合并
                    </div>
                  )}
                </div>
              </div>
              {tagToMergeTarget && (
                <div className="p-4 rounded-xl text-sm" style={{ background: 'rgba(139, 92, 246, 0.08)', color: '#7c3aed' }}>
                  <i className="fas fa-info-circle mr-2"></i>
                  合并后，<strong>{tagToMergeSource.name}</strong> 将被删除，其关联的课程将转移到 <strong>{tagToMergeTarget.name}</strong>
                </div>
              )}
            </div>
            <div className="px-6 py-5 flex justify-end gap-3" style={{ borderTop: '1px solid rgba(196, 30, 58, 0.08)' }}>
              <button
                onClick={() => {
                  setShowMergeTagModal(false);
                  setTagToMergeSource(null);
                  setTagToMergeTarget(null);
                }}
                className="px-5 py-2.5 rounded-xl text-sm font-medium transition-all"
                style={{ background: '#f5eded', color: '#5c4033' }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = '#e8d5d5';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = '#f5eded';
                }}
              >
                取消
              </button>
              <button
                onClick={handleMergeTags}
                disabled={!tagToMergeTarget || isMergingTags}
                className="px-5 py-2.5 rounded-xl text-sm font-medium transition-all hover:-translate-y-0.5 flex items-center gap-2"
                style={{
                  background: !tagToMergeTarget || isMergingTags ? '#e5e7eb' : 'linear-gradient(135deg, #8b5cf6 0%, #a78bfa 100%)',
                  color: !tagToMergeTarget || isMergingTags ? '#9ca3af' : 'white',
                  boxShadow: !tagToMergeTarget || isMergingTags ? 'none' : '0 4px 12px rgba(139, 92, 246, 0.3)',
                  cursor: !tagToMergeTarget || isMergingTags ? 'not-allowed' : 'pointer'
                }}
              >
                {isMergingTags ? (
                  <>
                    <i className="fas fa-spinner fa-spin"></i>
                    合并中...
                  </>
                ) : (
                  '合并'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- COURSES TAB --- */}
      {activeTab === 'courses' && (
        <div className="flex-1 bg-white rounded-xl flex flex-col overflow-hidden animate-fade-in" style={{ boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)', border: '1px solid rgba(196, 30, 58, 0.05)' }}>
          {/* Toolbar */}
          <div className="p-4 border-b flex justify-between items-center" style={{ backgroundColor: '#fdf8f8', borderColor: 'rgba(196, 30, 58, 0.1)' }}>
             <div className="flex gap-4 items-center">
                <div className="relative">
                   <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-xs" style={{ color: '#8b6b6b' }}></i>
                   <input 
                     type="text" 
                     placeholder="搜索课程名称..." 
                     value={searchTerm}
                     onChange={(e) => setSearchTerm(e.target.value)}
                     className="pl-8 pr-4 py-2 border rounded-md text-sm focus:outline-none w-64"
                     style={{ borderColor: 'rgba(196, 30, 58, 0.1)', backgroundColor: 'white' }}
                   />
                </div>
                <select
                  value={filterDept}
                  onChange={(e) => setFilterDept(e.target.value)}
                  className="px-3 py-2 border rounded-md text-sm focus:outline-none"
                  style={{ borderColor: 'rgba(196, 30, 58, 0.1)', backgroundColor: 'white', color: '#5c4033' }}
                >
                  {Array.from(new Set([
                    'All',
                    ...(filterDept !== 'All' ? [filterDept] : []),
                    ...availableDepartments
                  ])).map(dept => <option key={dept} value={dept}>{dept}</option>)}
                </select>
                <select 
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value as 'all' | 'published' | 'expired' | 'processing')}
                  className="px-3 py-2 border rounded-md text-sm focus:outline-none"
                  style={{ borderColor: 'rgba(196, 30, 58, 0.1)', backgroundColor: 'white', color: '#5c4033' }}
                >
                  <option value="all">全部状态</option>
                  <option value="published">已发布</option>
                  <option value="processing">待审批</option>
                  <option value="expired">已过期</option>
                </select>
             </div>
              
             <div className="flex items-center gap-4">
               {/* KS Check Button - Only visible to administrators */}
               {(currentUser?.role === 'ADMIN' || currentUser?.role === 'ENTERPRISE_ADMIN') && (
                 <KsCheckButton />
               )}

               {/* Course Sort Button - Only visible to administrators */}
               {(currentUser?.role === 'ADMIN' || currentUser?.role === 'ENTERPRISE_ADMIN') && (
                 <button
                   onClick={() => setIsCourseSortModalOpen(true)}
                   className="px-4 py-2 rounded-full text-sm font-medium transition-all shadow-sm border flex items-center gap-1"
                   style={{ background: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)', color: '#d97706', borderColor: '#fde68a', boxShadow: '0 2px 8px rgba(217, 119, 6, 0.1)' }}
                 >
                   <i className="fas fa-sort-amount-down"></i> 课程排序
                 </button>
               )}

               {/* Create New Course Button - Visible to all admins */}
               {(currentUser?.role === 'ADMIN' || currentUser?.role === 'ENTERPRISE_ADMIN') && (
                 <button
                   onClick={() => {
                     setIsModalOpen(true);
                     setEditingCourse(null);
                   }}
                   className="px-4 py-2 text-white rounded-md text-sm font-medium transition-all shadow-sm hover:shadow-md"
                   style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
                 >
                   <i className="fas fa-plus mr-1"></i> 创建新课程
                 </button>
               )}

               {/* Bulk Delete Button */}
               <button
                 onClick={handleBulkDeleteClick}
                 disabled={selectedCourseIds.length === 0}
                 className={`px-4 py-2 rounded-full text-sm font-medium transition-all border ${selectedCourseIds.length > 0 ? 'shadow-sm hover:shadow-md' : 'cursor-not-allowed'}`}
                 style={selectedCourseIds.length > 0 ? { background: 'linear-gradient(135deg, #fdf2f2 0%, #fef5f5 100%)', color: '#dc2626', borderColor: '#fecaca', boxShadow: '0 2px 8px rgba(220, 38, 38, 0.1)' } : { backgroundColor: '#f5eded', color: '#8b6b6b', borderColor: 'transparent' }}
               >
                 <i className="fas fa-trash-alt mr-1"></i> 批量删除 ({selectedCourseIds.length})
               </button>
             </div>
          </div>

          {/* Table */}
          <div className="flex-1 overflow-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-xs uppercase tracking-wider sticky top-0 z-10" style={{ backgroundColor: '#fdf8f8', color: '#8b6b6b' }}>
                  <th className="px-6 py-4 font-medium w-12">
                    <input
                      type="checkbox"
                      checked={selectedCourseIds.length === currentPageCourses.length && currentPageCourses.length > 0}
                      onChange={handleSelectAll}
                      className="rounded"
                      style={{ accentColor: '#c41e3a' }}
                    />
                  </th>
                  <th className="px-6 py-4 font-medium">课程信息</th>
                  <th className="px-6 py-4 font-medium">部门 / 课程责任人</th>
                  <th className="px-6 py-4 font-medium">下载状态</th>
                  <th className="px-6 py-4 font-medium">到期时间</th>
                  <th className="px-6 py-4 font-medium">状态</th>
                  <th className="px-6 py-4 font-medium text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'rgba(196, 30, 58, 0.05)' }}>
                {currentPageCourses.length > 0 ? (
                  currentPageCourses.map(course => (
                    <tr key={course.id} className="hover:bg-gray-50 transition-colors group">
                      <td className="px-6 py-4">
                        <input
                          type="checkbox"
                          checked={selectedCourseIds.includes(course.id)}
                          onChange={() => handleSelectCourse(course.id)}
                          className="rounded text-primary focus:ring-primary"
                        />
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-4">
                          {/* 处理课程封面图 - 如果是 picsum 随机图片或不存在，使用默认封面 */}
                          {(() => {
                            let courseThumbnail = '/default-course.png';
                            if (course.thumbnail && !course.thumbnail.includes('picsum.photos')) {
                              courseThumbnail = course.thumbnail.startsWith('/uploads')
                                ? `${API_BASE_URL}${course.thumbnail}`
                                : course.thumbnail;
                            }
                            return course.thumbnail ? (
                              <img src={courseThumbnail} alt="" className="w-16 h-10 object-contain rounded bg-gray-200" />
                            ) : (
                              <div className="w-16 h-10 bg-gray-200 rounded flex items-center justify-center">
                                <i className="fas fa-image text-gray-400"></i>
                              </div>
                            );
                          })()}
                          <div>
                            <div className="font-medium text-gray-900 flex items-center gap-2 flex-wrap">
                                {course.title}
                                {/* 课程标签显示 */}
                                {course.tags && course.tags.length > 0 && (
                                    <div className="flex items-center gap-1">
                                        {course.tags.slice(0, 3).map(tag => (
                                            <span
                                                key={tag.id}
                                                className="text-[10px] px-1.5 py-0.5 rounded border"
                                                style={{
                                                    backgroundColor: `${tag.color}20`,
                                                    color: tag.color,
                                                    borderColor: `${tag.color}40`
                                                }}
                                                title={tag.name}
                                            >
                                                {tag.name}
                                            </span>
                                        ))}
                                        {course.tags.length > 3 && (
                                            <span className="text-[10px] text-gray-400" title={`还有 ${course.tags.length - 3} 个标签`}>
                                                +{course.tags.length - 3}
                                            </span>
                                        )}
                                    </div>
                                )}
                                {hasExam(course.id) && (
                                    <span className="text-[10px] bg-indigo-50 text-indigo-600 px-1.5 py-0.5 rounded border border-indigo-100" title="已关联考试">
                                        已关联考试
                                    </span>
                                )}
                                {hasQuestionBank(course.id) && (
                                    <span className="text-[10px] bg-emerald-50 text-emerald-600 px-1.5 py-0.5 rounded border border-emerald-100" title="已关联题库">
                                        已关联题库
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
                          course.isDownloadable === true 
                            ? 'bg-green-100 text-green-800 border-green-200' 
                            : 'bg-red-100 text-red-800 border-red-200'
                        }`}>
                          {course.isDownloadable === true ? '可下载' : '不可下载'}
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
                        {(() => {
                          let statusClass = '';
                          let statusText = '';
                          switch (course.status) {
                            case 'published':
                              statusClass = 'bg-green-100 text-green-800 border-green-200';
                              statusText = '已发布';
                              break;
                            case 'expired':
                              statusClass = 'bg-gray-100 text-gray-800 border-gray-200';
                              statusText = '已过期';
                              break;
                            case 'processing':
                              statusClass = 'bg-blue-100 text-blue-800 border-blue-200';
                              statusText = '待审批';
                              break;
                            default:
                              statusClass = 'bg-yellow-100 text-yellow-800 border-yellow-200';
                              statusText = '草稿';
                          }
                          return (
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${statusClass}`}>
                              {statusText}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="px-6 py-4 text-right flex items-center justify-end min-w-[180px]">
        <div className="flex items-center space-x-2">
            {/* 审批操作按钮组 - 仅对管理员可见，且课程状态为待审批时显示 */}
            {(currentUser?.role === 'ENTERPRISE_ADMIN' || currentUser?.role === 'ADMIN') && course.status === 'processing' && (
              <div className="flex items-center space-x-1">
                {/* 审批通过按钮 */}
                <button 
                  onClick={async () => {
                    try {
                      setIsApproving(course.id);
                      // 审批通过：将课程状态改为已发布
                      await onUpdateCourse({ ...course, status: 'published' });
                      console.log('课程审批通过:', course.id);
                      // 显示成功提示
                      const successToast = document.createElement('div');
                      successToast.className = 'fixed top-4 right-4 bg-green-100 text-green-700 px-4 py-2 rounded-lg shadow-md flex items-center gap-2 z-50 animate-fade-in';
                      successToast.innerHTML = '<i class="fas fa-check-circle"></i> 课程审批通过成功';
                      document.body.appendChild(successToast);
                      setTimeout(() => {
                        successToast.remove();
                      }, 3000);
                    } catch (error) {
                      console.error('审批通过失败:', error);
                      // 显示失败提示
                      const errorToast = document.createElement('div');
                      errorToast.className = 'fixed top-4 right-4 bg-red-100 text-red-700 px-4 py-2 rounded-lg shadow-md flex items-center gap-2 z-50 animate-fade-in';
                      errorToast.innerHTML = '<i class="fas fa-exclamation-circle"></i> 审批通过失败，请稍后重试';
                      document.body.appendChild(errorToast);
                      setTimeout(() => {
                        errorToast.remove();
                      }, 3000);
                    } finally {
                      setIsApproving(null);
                    }
                  }}
                  disabled={isApproving === course.id}
                  className={`bg-green-500 text-white hover:bg-green-600 transition-colors p-2 rounded-full flex items-center justify-center w-9 h-9 shadow-sm ${isApproving === course.id ? 'opacity-70 cursor-not-allowed' : ''}`}
                  title="审批通过"
                >
                  {isApproving === course.id ? (
                    <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-white"></div>
                  ) : (
                    <i className="fas fa-check"></i>
                  )}
                </button>
                
                {/* 驳回按钮 */}
                <button 
                  onClick={async () => {
                    try {
                      setIsApproving(course.id);
                      // 驳回：将课程状态改为草稿
                      await onUpdateCourse({ ...course, status: 'draft' });
                      console.log('课程已驳回:', course.id);
                      // 显示成功提示
                      const successToast = document.createElement('div');
                      successToast.className = 'fixed top-4 right-4 bg-blue-100 text-blue-700 px-4 py-2 rounded-lg shadow-md flex items-center gap-2 z-50 animate-fade-in';
                      successToast.innerHTML = '<i class="fas fa-check-circle"></i> 课程已成功驳回';
                      document.body.appendChild(successToast);
                      setTimeout(() => {
                        successToast.remove();
                      }, 3000);
                    } catch (error) {
                      console.error('驳回失败:', error);
                      // 显示失败提示
                      const errorToast = document.createElement('div');
                      errorToast.className = 'fixed top-4 right-4 bg-red-100 text-red-700 px-4 py-2 rounded-lg shadow-md flex items-center gap-2 z-50 animate-fade-in';
                      errorToast.innerHTML = '<i class="fas fa-exclamation-circle"></i> 驳回失败，请稍后重试';
                      document.body.appendChild(errorToast);
                      setTimeout(() => {
                        errorToast.remove();
                      }, 3000);
                    } finally {
                      setIsApproving(null);
                    }
                  }}
                  disabled={isApproving === course.id}
                  className={`bg-red-500 text-white hover:bg-red-600 transition-colors p-2 rounded-full flex items-center justify-center w-9 h-9 shadow-sm ${isApproving === course.id ? 'opacity-70 cursor-not-allowed' : ''}`}
                  title="驳回"
                >
                  {isApproving === course.id ? (
                    <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-white"></div>
                  ) : (
                    <i className="fas fa-times"></i>
                  )}
                </button>
              </div>
            )}
            
            {/* 详情按钮 - 所有状态的课程都显示详情按钮 */}
            <button 
              onClick={() => handleGetCourseDetails(course)}
              className={`${course.status === 'expired' ? 'text-gray-400 hover:text-gray-600' : 'text-primary hover:text-blue-700'} transition-colors p-2 rounded-full hover:bg-blue-50 flex items-center justify-center w-10 h-10`}
              title="查看课程详情"
            >
              <i className="fas fa-eye"></i>
            </button>
            
            {/* 编辑按钮 - 全员可见 */}
            <button 
              onClick={() => onEditDraft && onEditDraft(course)}
              className="text-amber-500 hover:text-amber-600 transition-colors p-2 rounded-full hover:bg-amber-50 flex items-center justify-center w-10 h-10"
              title="编辑课程"
            >
              <i className="fas fa-edit"></i>
            </button>
            
            {/* 考试管理按钮 - 高亮色 */}
            <button 
              onClick={() => handleOpenResourceDrawer(course.id, 'exam')}
              className="text-indigo-500 hover:text-indigo-600 transition-colors p-2 rounded-full hover:bg-indigo-50 flex items-center justify-center w-10 h-10"
              title="管理考试"
            >
              <i className="fas fa-clipboard-check"></i>
            </button>
            
            {/* 题库管理按钮 - 高亮色 */}
            <button 
              onClick={() => handleOpenResourceDrawer(course.id, 'questionBank')}
              className="text-emerald-500 hover:text-emerald-600 transition-colors p-2 rounded-full hover:bg-emerald-50 flex items-center justify-center w-10 h-10"
              title="管理题库"
            >
              <i className="fas fa-book"></i>
            </button>
            
            {/* 删除按钮 - 红色 */}
            <button 
              onClick={() => handleDeleteClick(course.id)}
              className="text-gray-400 hover:text-red-500 transition-colors p-2 rounded-full hover:bg-red-50 flex items-center justify-center w-10 h-10"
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
                     ? 'text-white'
                     : 'border-gray-300 text-gray-700 hover:bg-gray-100'}`}
                   style={pageNum === coursePage ? { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', borderColor: '#c41e3a' } : {}}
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
        <div className="flex-1 bg-white rounded-xl flex flex-col overflow-hidden animate-fade-in" style={{ boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)', border: '1px solid rgba(196, 30, 58, 0.05)' }}>
           {/* User management content */}
            <div className="p-4 border-b flex flex-wrap gap-4 items-center justify-between" style={{ backgroundColor: '#fdf8f8', borderColor: 'rgba(196, 30, 58, 0.1)' }}>
                <div className="flex flex-wrap gap-4 items-center">
                    <div className="relative">
                        <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-xs" style={{ color: '#8b6b6b' }}></i>
                        <input 
                            type="text" 
                            placeholder="搜索姓名或邮箱..." 
                            value={userSearch}
                            onChange={(e) => setUserSearch(e.target.value)}
                            className="pl-8 pr-4 py-2 border rounded-md text-sm w-64"
                            style={{ borderColor: 'rgba(196, 30, 58, 0.1)', backgroundColor: 'white' }}
                        />
                    </div>
                    
                    <select 
                        value={userFilterDept}
                        onChange={(e) => setUserFilterDept(e.target.value)}
                        className="px-3 py-2 border rounded-md text-sm focus:outline-none"
                        style={{ borderColor: 'rgba(196, 30, 58, 0.1)', backgroundColor: 'white', color: '#5c4033' }}
                    >
                        {Array.from(new Set([
                          'All',
                          ...(userFilterDept !== 'All' ? [userFilterDept] : []),
                          ...availableDepartments
                        ])).map(dept => <option key={dept} value={dept}>{dept}</option>)}
                    </select>
                    
                    <select 
                        value={userFilterRole}
                        onChange={(e) => setUserFilterRole(e.target.value as 'All' | 'ENTERPRISE_ADMIN' | 'ADMIN' | 'EMPLOYEE')}
                        className="px-3 py-2 border rounded-md text-sm focus:outline-none"
                        style={{ borderColor: 'rgba(196, 30, 58, 0.1)', backgroundColor: 'white', color: '#5c4033' }}
                    >
                        <option value="All">所有角色</option>
                        <option value="ENTERPRISE_ADMIN">企业管理员</option>
                        <option value="ADMIN">培训管理员</option>
                        <option value="EMPLOYEE">普通学员</option>
                    </select>
                    
                    <select
                        value={userFilterStatus}
                        onChange={(e) => setUserFilterStatus(e.target.value as 'All' | 'active' | 'suspended')}
                        className="px-3 py-2 border rounded-md text-sm focus:outline-none"
                        style={{ borderColor: 'rgba(196, 30, 58, 0.1)', backgroundColor: 'white', color: '#5c4033' }}
                    >
                        <option value="All">所有OA状态</option>
                        <option value="active">已激活</option>
                        <option value="suspended">已停用</option>
                    </select>

                    <select
                        value={userFilterFrozen}
                        onChange={(e) => setUserFilterFrozen(e.target.value as 'All' | 'frozen' | 'unfrozen')}
                        className="px-3 py-2 border rounded-md text-sm focus:outline-none"
                        style={{ borderColor: 'rgba(196, 30, 58, 0.1)', backgroundColor: 'white', color: '#5c4033' }}
                    >
                        <option value="All">所有冻结状态</option>
                        <option value="frozen">已冻结</option>
                        <option value="unfrozen">未冻结</option>
                    </select>
                </div>
                
                <div className="flex gap-2">
                    {/* Export Users Button - Only visible to ENTERPRISE_ADMIN */}
                    {currentUser?.role === 'ENTERPRISE_ADMIN' && (
                        <button
                            onClick={handleExportUsers}
                            disabled={isExporting}
                            className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all border ${
                                isExporting
                                    ? 'cursor-not-allowed'
                                    : 'shadow-sm hover:shadow'
                            }`}
                            style={isExporting ? { backgroundColor: '#f5eded', color: '#8b6b6b', borderColor: 'transparent' } : { background: 'linear-gradient(135deg, #eff6ff 0%, #f5f9ff 100%)', color: '#2563eb', borderColor: '#bfdbfe' }}
                        >
                            {isExporting ? (
                                <>
                                    <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-white"></div>
                                    <span>导出中...</span>
                                </>
                            ) : (
                                <>
                                    <i className="fas fa-download"></i>
                                    <span>导出名单</span>
                                </>
                            )}
                        </button>
                    )}
                    
                    {/* Add User Button */}
                    <button
                        onClick={() => setShowAddUserModal(true)}
                        className="flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium shadow-sm hover:shadow transition-all border"
                        style={{ background: 'linear-gradient(135deg, #f0f9f4 0%, #f5fdf8 100%)', color: '#16a34a', borderColor: '#d1e7dd', boxShadow: '0 2px 8px rgba(22, 163, 74, 0.1)' }}
                    >
                        <i className="fas fa-user-plus"></i>
                        <span>新增账号</span>
                    </button>
                    
                    {/* OA Sync Button */}
                    <button
                        onClick={handleSyncOAUsers}
                        disabled={isSyncing}
                        className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ${
                            isSyncing 
                                ? 'cursor-not-allowed' 
                                : 'shadow-sm hover:shadow'
                        }`}
                        style={isSyncing ? { backgroundColor: '#f5eded', color: '#8b6b6b' } : { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white' }}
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
            </div>
            
            {isLoadingUsers ? (
                <div className="flex-1 flex items-center justify-center">
                    <div className="flex flex-col items-center" style={{ color: '#8b6b6b' }}>
                        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 mb-2" style={{ borderColor: '#c41e3a' }}></div>
                        <p>加载用户数据中...</p>
                    </div>
                </div>
            ) : usersError ? (
                <div className="flex-1 flex items-center justify-center">
                    <div className="flex flex-col items-center" style={{ color: '#ef4444' }}>
                        <i className="fas fa-exclamation-triangle text-3xl mb-2"></i>
                        <p>{usersError}</p>
                        <button 
                            onClick={() => {
                                // Reload users
                                const fetchUsers = async () => {
                                    setIsLoadingUsers(true);
                                    setUsersError(null);
                                    try {
                                        const usersData = await userApi.getAllUsers(userPage, userLimit, {
                                            search: userSearch,
                                            department: userFilterDept,
                                            role: userFilterRole,
                                            status: userFilterStatus,
                                            frozen: userFilterFrozen === 'All' ? undefined : userFilterFrozen,
                                            sortField: userSortField,
                                            sortOrder: userSortOrder
                                        });
                                        const formattedUsers: UserProfile[] = usersData.users.map((user: any) => ({
                                            id: user.id,
                                            name: user.name,
                                            email: user.email,
                                            avatar: user.avatar,
                                            department: user.department,
                                            role: user.role,
                                            status: user.is_active ? 'active' : 'suspended',
                                            isFrozen: user.isFrozen || false,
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
                                <th 
                                  className="px-6 py-4 font-medium cursor-pointer hover:bg-gray-100 transition-colors select-none"
                                  onClick={() => handleUserSort('name')}
                                >
                                  <div className="flex items-center gap-1">
                                    用户
                                    {userSortField === 'name' && (
                                      <i className={`fas fa-sort-${userSortOrder === 'asc' ? 'up' : 'down'} text-primary`}></i>
                                    )}
                                    {userSortField !== 'name' && (
                                      <i className="fas fa-sort text-gray-300"></i>
                                    )}
                                  </div>
                                </th>
                                <th className="px-6 py-4 font-medium">部门</th>
                                <th className="px-6 py-4 font-medium">角色</th>
                                <th className="px-6 py-4 font-medium">OA状态</th>
                                <th className="px-6 py-4 font-medium">冻结状态</th>
                                <th
                                  className="px-6 py-4 font-medium cursor-pointer hover:bg-gray-100 transition-colors select-none"
                                  onClick={() => handleUserSort('lastActive')}
                                >
                                  <div className="flex items-center gap-1">
                                    最后活跃
                                    {userSortField === 'lastActive' && (
                                      <i className={`fas fa-sort-${userSortOrder === 'asc' ? 'up' : 'down'} text-primary`}></i>
                                    )}
                                    {userSortField !== 'lastActive' && (
                                      <i className="fas fa-sort text-gray-300"></i>
                                    )}
                                  </div>
                                </th>
                                <th className="px-6 py-4 font-medium text-right">操作</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {filteredUsers.length > 0 ? (
                                filteredUsers.map(u => (
                                    <tr key={u.id} className="hover:bg-gray-50 transition-colors">
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-3">
                                                {u.avatar ? (
                                                    <img src={u.avatar} className="w-10 h-10 rounded-full" />
                                                ) : (
                                                    <div className="w-10 h-10 rounded-full bg-gray-200 flex items-center justify-center">
                                                        <i className="fas fa-user text-gray-400"></i>
                                                    </div>
                                                )}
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
                                        <td className="px-6 py-4">
                                            <span
                                                className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${u.isFrozen ? 'bg-orange-100 text-orange-800' : 'bg-gray-100 text-gray-600'}`}
                                            >
                                                {u.isFrozen ? '已冻结' : '未冻结'}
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
                                    <td colSpan={7} className="px-6 py-12 text-center text-gray-500">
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
                      ? 'text-white'
                      : 'border-gray-300 text-gray-700 hover:bg-gray-100'}`}
                    style={pageNum === userPage ? { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', borderColor: '#c41e3a' } : {}}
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
                                className="px-6 py-2 rounded-md transition-all text-white"
                                style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
                            >
                                确定
                            </button>
                        </div>
                    </div>
                </div>
            )}
            
            {/* Add User Modal */}
            <AddUserModal
              isOpen={showAddUserModal}
              onClose={() => setShowAddUserModal(false)}
              onSuccess={() => {
                // 清除用户列表相关的缓存，确保获取最新数据
                clearRequestCache('/users');

                // 立即刷新用户列表
                const refreshUsers = async () => {
                  setIsLoadingUsers(true);
                  try {
                    const usersData = await userApi.getAllUsers(userPage, userLimit, {
                      search: userSearch,
                      department: userFilterDept,
                      role: userFilterRole,
                      status: userFilterStatus,
                      frozen: userFilterFrozen === 'All' ? undefined : userFilterFrozen,
                      sortField: userSortField,
                      sortOrder: userSortOrder
                    });
                    const formattedUsers: UserProfile[] = usersData.users.map((user: any) => ({
                      id: user.id,
                      name: user.name,
                      email: user.email,
                      avatar: user.avatar,
                      department: user.department,
                      role: user.role,
                      status: user.is_active ? 'active' : 'suspended',
                      isFrozen: user.isFrozen || false,
                      lastActive: user.lastActive ? new Date(user.lastActive).toLocaleString() : 'Never'
                    }));
                    setUsers(formattedUsers);
                    setUserTotal(usersData.total);
                  } catch (error: any) {
                    console.error('Failed to fetch users:', error);
                  } finally {
                    setIsLoadingUsers(false);
                  }
                };
                refreshUsers();
              }}
              departments={['All', ...availableDepartments]}
            />
        </div>
      )}

      {/* Delete Confirmation Modal - MOVED TO ROOT LEVEL FOR ALL TABS */}
      {isDeleteModalOpen && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999]">
              <div className="bg-white rounded-xl shadow-lg p-6 w-full max-w-lg animate-fade-in">
                  <div className="flex justify-between items-center mb-4">
                      <h3 className="text-lg font-semibold text-gray-800 flex items-center gap-2">
                          <i className="fas fa-exclamation-triangle text-yellow-500"></i>
                          确认删除课程
                      </h3>
                      <button
                          onClick={handleCancelDelete}
                          disabled={isDeletingCourse}
                          className="text-gray-400 hover:text-gray-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                          style={{ cursor: isDeletingCourse ? 'not-allowed' : 'pointer' }}
                      >
                          <i className="fas fa-times"></i>
                      </button>
                  </div>
                  
                  <div className="space-y-4">
                      {/* Warning Message */}
                      <div className="p-4 bg-red-50 rounded-lg border border-red-200">
                          <div className="text-sm text-gray-700 mb-2 flex items-start gap-2">
                              <i className="fas fa-exclamation-circle text-red-500 mt-0.5"></i>
                              <div>
                                  <p className="font-medium text-red-700">注意：此操作将不可逆转！</p>
                                  <p className="mt-1">删除课程将导致以下数据被永久删除：</p>
                                  <ul className="list-disc pl-5 mt-2 space-y-1 text-sm">
                                      <li>与该课程相关联的所有考试内容</li>
                                      <li>所有学员针对该课程的考试记录数据</li>
                                      <li>所有学员在该课程中的学习进度记录</li>
                                      <li>所有学员在该课程中的学习行为数据</li>
                                      <li>与该课程相关的所有统计信息</li>
                                  </ul>
                              </div>
                          </div>
                      </div>
                      
                      {/* Course Count */}
                      <div className="text-sm text-gray-700">
                          <p className="font-medium">
                              {deleteMode === 'single' 
                                ? '您确定要删除这门课程吗？' 
                                : `您确定要删除选中的 ${selectedCourseIds.length} 门课程吗？`
                              }
                          </p>
                          <p className="mt-1 text-gray-500">请谨慎操作，此操作无法撤销！</p>
                      </div>
                  </div>
                  
                  <div className="mt-6 flex justify-end gap-3">
                      <button
                          onClick={handleCancelDelete}
                          disabled={isDeletingCourse}
                          className="px-6 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                          style={{ cursor: isDeletingCourse ? 'not-allowed' : 'pointer' }}
                      >
                          取消
                      </button>
                      <button
                          onClick={handleConfirmDelete}
                          disabled={isDeletingCourse}
                          className="px-6 py-2 bg-red-500 text-white rounded-md hover:bg-red-600 transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-2"
                          style={{ cursor: isDeletingCourse ? 'not-allowed' : 'pointer' }}
                      >
                          {isDeletingCourse && <i className="fas fa-spinner fa-spin"></i>}
                          {isDeletingCourse ? '删除中...' : '确认删除'}
                      </button>
                  </div>
              </div>
          </div>
      )}

      {/* --- QUESTION BANKS TAB --- */}
      {activeTab === 'questionBanks' && (
        <div className="flex-1 flex flex-col overflow-hidden animate-fade-in" style={{ background: '#fdf8f8' }}>
          {/* Toolbar */}
          <div className="p-6 flex flex-wrap gap-4 items-center justify-between" style={{ background: 'white', borderBottom: '1px solid rgba(196, 30, 58, 0.08)' }}>
            <div className="flex flex-wrap gap-4 items-center">
              <h2 className="text-xl font-semibold" style={{ fontFamily: 'Playfair Display, Noto Sans SC, serif', color: '#2d1810' }}>题库管理</h2>
              <p className="text-sm" style={{ color: '#8b6b6b' }}>管理课程关联的题库与题目</p>
            </div>
            <button
              onClick={() => setShowQuestionBankModal(true)}
              className="px-5 py-2 rounded-md transition-all text-sm font-medium shadow-sm hover:-translate-y-0.5"
              style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white', boxShadow: '0 4px 12px rgba(196, 30, 58, 0.3)' }}
            >
              <div className="flex items-center gap-1">
                <i className="fas fa-plus"></i>
                <span>创建题库</span>
              </div>
            </button>
          </div>
          
          {/* Question Banks List */}
          <div className="flex-1 overflow-auto p-6">
            {isLoadingQuestionBanks ? (
              <div className="flex items-center justify-center h-48">
                <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2" style={{ borderColor: '#c41e3a' }}></div>
              </div>
            ) : questionBanks.length === 0 ? (
              <div className="text-center py-16" style={{ background: 'white', borderRadius: '12px', boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)' }}>
                <div className="w-20 h-20 mx-auto mb-6 rounded-full flex items-center justify-center" style={{ background: 'linear-gradient(180deg, #fdf2f2 0%, #f8e8e8 100%)' }}>
                  <i className="fas fa-question-circle text-3xl" style={{ color: '#c41e3a' }}></i>
                </div>
                <p style={{ color: '#5c4033', fontSize: '16px', fontWeight: 500 }}>暂无题库</p>
                <p className="text-sm mt-2" style={{ color: '#8b6b6b' }}>请点击上方按钮创建您的第一个题库</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {questionBanks.map((bank) => (
                  <div 
                    key={bank.id} 
                    className="p-5 transition-all cursor-pointer group"
                    style={{ 
                      background: 'white', 
                      borderRadius: '12px', 
                      boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.boxShadow = '0 16px 48px rgba(196, 30, 58, 0.12)';
                      e.currentTarget.style.transform = 'translateY(-4px)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.boxShadow = '0 2px 8px rgba(196, 30, 58, 0.06)';
                      e.currentTarget.style.transform = 'translateY(0)';
                    }}
                    onClick={async () => {
                      setSelectedQuestionBank(bank);
                      setCurrentBankId(bank.id);
                      setSelectedQuestionType('single');
                      setShowQuestionBankDetails(true);
                      await loadBankQuestions(bank.id, 'single', true);
                    }}
                  >
                    <div className="flex justify-between items-start mb-4">
                      <div className="flex-1">
                        <h3 className="text-lg font-semibold mb-1" style={{ color: '#2d1810', fontFamily: 'Playfair Display, Noto Sans SC, serif' }}>{bank.name}</h3>
                        <p className="text-xs mb-2" style={{ color: '#8b6b6b' }}>题库ID: {bank.id.slice(0, 8)}</p>
                        <div className="flex items-center gap-2">
                          <i className="fas fa-book text-xs" style={{ color: '#c41e3a' }}></i>
                          <p className="text-sm" style={{ color: '#5c4033' }}>{bank.course?.title || '未知课程'}</p>
                        </div>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteBank(bank.id, bank.name);
                        }}
                        className="w-8 h-8 rounded-full flex items-center justify-center transition-all opacity-0 group-hover:opacity-100"
                        style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.background = 'rgba(196, 30, 58, 0.15)';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.background = 'rgba(196, 30, 58, 0.08)';
                        }}
                      >
                        <i className="fas fa-trash text-xs"></i>
                      </button>
                    </div>
                    
                    <div className="pt-4 mt-4" style={{ borderTop: '1px solid rgba(196, 30, 58, 0.08)' }}>
                      <h4 className="text-sm font-medium mb-3" style={{ color: '#5c4033' }}>题目分布</h4>
                      <div className="grid grid-cols-5 gap-2">
                        <div className="rounded-lg p-2 text-center transition-all" style={{ background: 'rgba(196, 30, 58, 0.04)' }}>
                          <div className="text-base font-semibold" style={{ color: '#c41e3a' }}>{bank.questionStats?.single || 0}</div>
                          <div className="text-xs mt-1" style={{ color: '#8b6b6b' }}>单选题</div>
                        </div>
                        <div className="rounded-lg p-2 text-center transition-all" style={{ background: 'rgba(196, 30, 58, 0.04)' }}>
                          <div className="text-base font-semibold" style={{ color: '#c41e3a' }}>{bank.questionStats?.multiple || 0}</div>
                          <div className="text-xs mt-1" style={{ color: '#8b6b6b' }}>多选题</div>
                        </div>
                        <div className="rounded-lg p-2 text-center transition-all" style={{ background: 'rgba(196, 30, 58, 0.04)' }}>
                          <div className="text-base font-semibold" style={{ color: '#c41e3a' }}>{bank.questionStats?.judgment || 0}</div>
                          <div className="text-xs mt-1" style={{ color: '#8b6b6b' }}>判断题</div>
                        </div>
                        <div className="rounded-lg p-2 text-center transition-all" style={{ background: 'rgba(196, 30, 58, 0.04)' }}>
                          <div className="text-base font-semibold" style={{ color: '#c41e3a' }}>{bank.questionStats?.fill || 0}</div>
                          <div className="text-xs mt-1" style={{ color: '#8b6b6b' }}>单空填空</div>
                        </div>
                        <div className="rounded-lg p-2 text-center transition-all" style={{ background: 'rgba(196, 30, 58, 0.04)' }}>
                          <div className="text-base font-semibold" style={{ color: '#c41e3a' }}>{bank.questionStats?.fill_multi || 0}</div>
                          <div className="text-xs mt-1" style={{ color: '#8b6b6b' }}>多空填空</div>
                        </div>
                      </div>
                      <div className="flex items-center justify-between mt-4 pt-3" style={{ borderTop: '1px solid rgba(196, 30, 58, 0.05)' }}>
                        <span className="text-xs" style={{ color: '#8b6b6b' }}>总计题目</span>
                        <span className="text-sm font-semibold" style={{ color: '#c41e3a' }}>{bank.questionStats?.total || 0} 题</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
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
                  {Array.from(new Set([
                    'All',
                    ...(examFilterDept !== 'All' ? [examFilterDept] : []),
                    ...availableDepartments
                  ])).map(dept => (
                    <option key={dept} value={dept}>{dept}</option>
                  ))}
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
             <div className="flex gap-3">
               <button
                 onClick={() => setShowExamAnalysisModal(true)}
                 className="px-5 py-2 rounded-full transition-all text-sm font-medium shadow-sm flex items-center gap-2 hover:-translate-y-0.5 border"
                 style={{ background: 'linear-gradient(135deg, #f8f4f4 0%, #fdf8f8 100%)', color: '#c41e3a', borderColor: '#e8d5d5', boxShadow: '0 2px 8px rgba(196, 30, 58, 0.1)' }}
               >
                 <i className="fas fa-chart-line"></i>
                 <span>AI考情分析报告</span>
               </button>
               <button 
                 onClick={async () => {
                   // Load all question banks before showing modal
                   setIsLoadingQuestionBanks(true);
                   try {
                     const data = await questionBankApi.getAllQuestionBanks({}, 1, 100);
                     // Set both main questionBanks (for question bank management) and examQuestionBanks (for create exam modal)
                     const banks = Array.isArray(data) ? data : (data.questionBanks || []);
                     setQuestionBanks(banks);
                     setExamQuestionBanks(banks);
                   } catch (error) {
                     console.error('Failed to load question banks:', error);
                   } finally {
                     setIsLoadingQuestionBanks(false);
                   }
                   // Reset newExamData to default values
                   setNewExamData({
                     title: '',
                     courseId: null,
                     questionBankId: null,
                     durationMinutes: 30,
                     allowedAttempts: 3,
                     passingScore: 60,
                     deadline: formatDateForInput(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)),
                     requireCourseCompletion: false
                   });
                   setShowCreateExamModal(true);
                 }}
                 className="px-5 py-2 rounded-md transition-all text-sm font-medium shadow-sm hover:-translate-y-0.5 disabled:opacity-70 hidden"
                style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white', boxShadow: '0 4px 12px rgba(196, 30, 58, 0.3)' }}
                 disabled={isLoadingQuestionBanks}
               >
                 {isLoadingQuestionBanks ? (
                   <div className="flex items-center gap-2">
                     <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-white"></div>
                     <span>加载中...</span>
                   </div>
                 ) : (
                   <div className="flex items-center gap-1">
                     <i className="fas fa-plus"></i>
                     <span>发布新考试</span>
                   </div>
                 )}
               </button>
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
                            <div className="flex gap-1 mt-1">
                              {exam.examPaperType === 'manual_upload' && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-orange-50 text-orange-700 border border-orange-200">
                                  <i className="fas fa-file-pdf mr-1"></i>手动上传
                                </span>
                              )}
                              {exam.scoreReleaseMode === 'manual_review' && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
                                  <i className="fas fa-user-check mr-1"></i>审核后发布
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm text-gray-900">{associatedCourse?.title || '无关联课程'}</div>
                          <div className="text-xs text-gray-500">{associatedCourse?.department || '通用'}</div>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                            exam.status === 'draft'
                              ? 'bg-yellow-100 text-yellow-800 border-yellow-200'
                              : exam.derivedStatus === 'In Progress'
                                ? 'bg-blue-100 text-blue-800 border-blue-200'
                                : 'bg-gray-100 text-gray-800 border-gray-200'
                          }`}>
                            {exam.status === 'draft' ? '草稿' : exam.derivedStatus === 'In Progress' ? '进行中' : '已结束'}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm text-gray-900">
                            {new Date(exam.deadline).toLocaleDateString()}
                          </div>
                          <div className="text-xs text-gray-500">
                            {new Date(exam.deadline).toLocaleTimeString()}
                          </div>
                          {exam.status !== 'draft' && (
                            <div className={`text-xs mt-1 ${new Date(exam.deadline) < new Date() ? 'text-red-500' : 'text-green-500'}`}>
                              {new Date(exam.deadline) < new Date() ? '已过期' : '进行中'}
                            </div>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right space-x-2">
                          {/* 草稿状态显示编辑按钮 */}
                          {exam.status === 'draft' && (
                            <button
                              onClick={() => {
                                // 打开课程资源抽屉并切换到考试标签
                                handleOpenResourceDrawer(exam.courseId, 'exam');
                              }}
                              className="text-purple-600 hover:text-purple-700 transition-colors text-sm px-2 py-1 bg-purple-50 rounded hover:bg-purple-100"
                              title="编辑考试"
                            >
                              <i className="fas fa-edit mr-1"></i> 编辑
                            </button>
                          )}
                          <button
                            onClick={async () => {
                              setIsLoadingExamDetails(true);
                              setSelectedExam(exam);
                              try {
                                // Fetch exam dashboard including details, statistics, and participants
                                const dashboardData = await examApi.getExamDashboard(exam.id);
                                setExamQuestions(dashboardData.exam_info.questions);
                                setExamParticipants(dashboardData.participants.completed_list);

                                // 从后端获取免考用户列表
                                const exemptData = await examApi.getExemptUsers(exam.id);
                                const exemptUsers = exemptData.exempts || [];
                                const exemptUserIdsSet = new Set(exemptUsers.map((e: any) => String(e.userId)));

                                // 从待考列表中分离出免考学员
                                const pendingList = dashboardData.participants.pending_list || [];
                                const exemptList: any[] = [];
                                const actualPendingList: any[] = [];

                                pendingList.forEach((p: any) => {
                                  if (exemptUserIdsSet.has(String(p.userId))) {
                                    const exemptInfo = exemptUsers.find((e: any) => String(e.userId) === String(p.userId));
                                    exemptList.push({
                                      ...p,
                                      exemptDate: exemptInfo?.exemptDate || new Date().toISOString()
                                    });
                                  } else {
                                    actualPendingList.push(p);
                                  }
                                });

                                setPendingParticipants(actualPendingList);
                                setExemptParticipants(exemptList);

                                // 设置统计数据
                                if (dashboardData.statistics) {
                                  setExamStatistics({
                                    ...dashboardData.statistics,
                                    totalParticipants: dashboardData.statistics.totalParticipants - exemptList.length,
                                    exemptCount: exemptList.length
                                  });
                                }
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
                          {/* 成绩审核按钮 */}
                          {exam.scoreReleaseMode === 'manual_review' && (
                            <button
                              onClick={() => {
                                setSelectedExamForReview(exam);
                                setShowScoreReviewModal(true);
                              }}
                              className="text-emerald-600 hover:text-emerald-700 transition-colors text-sm px-2 py-1 bg-emerald-50 rounded hover:bg-emerald-100"
                              title="成绩审核"
                            >
                              <i className="fas fa-clipboard-check mr-1"></i> 审核
                            </button>
                          )}
                          {/* 非草稿状态显示延长按钮 */}
                          {exam.status !== 'draft' && (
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
                          )}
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
                    ? 'text-white'
                    : 'border-gray-300 text-gray-700 hover:bg-gray-100'}`}
                  style={pageNum === examPage ? { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', borderColor: '#c41e3a' } : {}}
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



      {/* Upload Guide Modal */}
      {showUploadGuide && editingCourse && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 animate-fade-in">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h3 className="font-semibold text-gray-800">上传课程资源 - {editingCourse.title}</h3>
              <button onClick={() => setShowUploadGuide(false)} className="text-gray-400 hover:text-gray-600 transition-colors">
                <i className="fas fa-times"></i>
              </button>
            </div>
            
            <div className="p-6 space-y-6">
              {/* Upload Step */}
              <div className="space-y-4">
                <div className="text-center">
                  <h4 className="text-xl font-bold text-gray-800 mb-2">第一步：上传课程资源</h4>
                  <p className="text-gray-500">请上传课程的视频或文档资源，支持 MP4, PDF, PPTX, DOCX (最大 500MB)，最多上传10个文件</p>
                </div>
                
                <div className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-gray-300 rounded-2xl hover:border-primary/50 transition-all">
                  <div className="text-center">
                    <div className="w-24 h-24 bg-blue-50 rounded-full flex items-center justify-center mb-6">
                      <i className="fas fa-cloud-upload-alt text-5xl text-primary"></i>
                    </div>
                    <h5 className="text-lg font-semibold text-gray-800 mb-2">点击或拖拽文件到此处</h5>
                    <p className="text-gray-500 mb-4">支持 MP4, PDF, PPTX, DOCX (最大 500MB)</p>
                    <label className="inline-flex items-center justify-center px-8 py-3 rounded-xl font-medium cursor-pointer transition-all text-white" style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}>
                      <i className="fas fa-file-upload mr-2"></i> 选择文件
                      <input 
                        type="file" 
                        multiple 
                        accept=".mp4,.pdf,.ppt,.pptx,.doc,.docx" 
                        className="hidden"
                        onChange={(e) => {
                          const files = e.target.files;
                          if (files && files.length > 0) {
                            setUploadedFiles(Array.from(files));
                            // Create preview URLs
                            const newPreviewUrls = Array.from(files).map(file => URL.createObjectURL(file));
                            setPreviewUrls(newPreviewUrls);
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
                
                {/* Uploaded Files List */}
                {uploadedFiles.length > 0 && (
                  <div className="bg-gray-50 p-4 rounded-xl">
                    <h5 className="font-semibold text-gray-800 mb-3">已选择的文件 ({uploadedFiles.length})</h5>
                    <div className="space-y-2 max-h-40 overflow-y-auto">
                      {uploadedFiles.map((file, index) => (
                        <div key={index} className="flex items-center justify-between bg-white p-3 rounded-lg border border-gray-200">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center">
                              <i className="fas fa-file text-primary"></i>
                            </div>
                            <div>
                              <p className="font-medium text-sm text-gray-800 truncate max-w-xs">{file.name}</p>
                              <p className="text-xs text-gray-500">{Math.round(file.size / (1024 * 1024))} MB</p>
                            </div>
                          </div>
                          <button 
                            onClick={() => {
                              const newFiles = [...uploadedFiles];
                              const newPreviewUrls = [...previewUrls];
                              newFiles.splice(index, 1);
                              newPreviewUrls.splice(index, 1);
                              setUploadedFiles(newFiles);
                              setPreviewUrls(newPreviewUrls);
                            }}
                            className="text-red-500 hover:text-red-700"
                          >
                            <i className="fas fa-trash"></i>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
            
            <div className="px-6 py-4 bg-gray-50 flex justify-end gap-3 border-t border-gray-100">
              <button 
                onClick={() => setShowUploadGuide(false)}
                className="px-6 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-100 text-sm font-medium transition-all"
              >
                取消
              </button>
              <button 
                onClick={async () => {
                  if (uploadedFiles.length > 0) {
                    setIsUploading(true);
                    try {
                      // Simulate file upload to temporary storage
                      // In real implementation, this would be an actual API call to KS
                      await new Promise(resolve => setTimeout(resolve, 1500));
                      
                      // Generate temporary file IDs
                      const tempFileIds = uploadedFiles.map((_, index) => `temp_${Date.now()}_${index}`);
                      setFileIds(tempFileIds);
                      
                      setIsUploading(false);
                      setShowUploadGuide(false);
                      setIsModalOpen(true);
                    } catch (error) {
                      console.error('Failed to upload files:', error);
                      setIsUploading(false);
                    }
                  } else {
                    // If no files uploaded, we can't proceed as per requirement
                    alert('请先上传课程资源');
                  }
                }}
                disabled={isUploading}
                className={`px-6 py-2 rounded-md text-white text-sm font-medium transition-all ${isUploading ? 'bg-gray-400 cursor-not-allowed' : ''}`}
                style={isUploading ? {} : { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
              >
                {isUploading ? (
                  <div className="flex items-center gap-2">
                    <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-white"></div>
                    <span>上传中...</span>
                  </div>
                ) : uploadedFiles.length > 0 ? (
                  <span>上传并继续编辑</span>
                ) : (
                  <span>跳过上传，直接编辑</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* Course Edit Modal */}
      {isModalOpen && (
        <div 
          className="fixed inset-0 flex items-center justify-center z-50 animate-fade-in"
          style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
          onClick={() => setIsModalOpen(false)}
        >
          <div 
            className="bg-white rounded-2xl w-full max-w-2xl overflow-hidden"
            style={{ boxShadow: '0 24px 64px rgba(196, 30, 58, 0.15)' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-8 py-6 flex items-center justify-between" style={{ borderBottom: '1px solid rgba(196, 30, 58, 0.1)' }}>
              <h3 className="text-xl font-bold" style={{ color: '#2d1810' }}>{editingCourse ? `编辑课程信息 - ${editingCourse.title}` : '创建新课程'}</h3>
              <button 
                onClick={() => setIsModalOpen(false)} 
                className="transition-colors p-2 rounded-full hover:bg-gray-100"
                style={{ color: '#c41e3a' }}
                aria-label="关闭"
              >
                <i className="fas fa-times text-xl"></i>
              </button>
            </div>
            
            {/* Modal Content */}
            <div className="p-8" style={{ background: 'linear-gradient(135deg, #fdf8f8 0%, #ffffff 100%)' }}>
              <div className="space-y-8">
                {/* Course Title */}
                <div>
                  <label className="block text-sm font-semibold mb-3" style={{ color: '#2d1810' }}>课程标题</label>
                  <input 
                    type="text" 
                    value={editingCourse?.title || ''}
                    onChange={(e) => setEditingCourse({...editingCourse || {}, title: e.target.value})}
                    className="w-full px-4 py-3 border-2 rounded-xl outline-none transition-all text-base"
                    style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                    onFocus={(e) => e.target.style.borderColor = '#c41e3a'}
                    onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'}
                    placeholder="请输入课程名称"
                  />
                </div>
                
                {/* Owner Selection */}
                <div>
                  <label className="block text-sm font-semibold mb-3" style={{ color: '#2d1810' }}>课程责任人</label>
                  <div className="relative">
                    {/* Search Input */}
                    <div className="flex items-center relative">
                      <input 
                        type="text" 
                        value={ownerSearchQuery}
                        onChange={(e) => handleSearchOwner(e.target.value)}
                        className="w-full px-4 py-3 border-2 rounded-xl outline-none transition-all text-base pr-12"
                        style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                        onFocus={(e) => {
                          if (ownerSearchQuery.trim() !== '') setShowOwnerSearchResults(true);
                          e.target.style.borderColor = '#c41e3a';
                        }}
                        onBlur={(e) => {
                          setTimeout(() => setShowOwnerSearchResults(false), 200);
                          e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)';
                        }}
                        placeholder="输入姓名或邮箱搜索责任人"
                        aria-label="搜索课程责任人"
                      />
                      {isSearchingOwners && (
                        <div className="absolute right-4" style={{ color: '#c41e3a' }}>
                          <i className="fas fa-circle-notch fa-spin"></i>
                        </div>
                      )}
                      {!isSearchingOwners && (
                        <div className="absolute right-4" style={{ color: '#d4a5a5' }}>
                          <i className="fas fa-search"></i>
                        </div>
                      )}
                    </div>
                    
                    {/* Search Results */}
                    {showOwnerSearchResults && (
                      <div className="absolute z-50 w-full bg-white rounded-xl shadow-2xl mt-1 max-h-80 overflow-y-auto" style={{ border: '1px solid rgba(196, 30, 58, 0.1)' }}>
                        {isSearchingOwners ? (
                          <div className="px-4 py-6 text-center" style={{ color: '#d4a5a5' }}>
                            <i className="fas fa-circle-notch fa-spin text-xl mb-2"></i>
                            <p>搜索中...</p>
                          </div>
                        ) : ownerSearchResults.length > 0 ? (
                          <div className="space-y-1">
                            {ownerSearchResults.map(user => (
                              <div 
                                key={user.id}
                                className="px-5 py-4 cursor-pointer transition-colors border-b last:border-b-0 hover:bg-red-50"
                                style={{ borderColor: 'rgba(196, 30, 58, 0.05)' }}
                                onClick={() => handleSelectOwner(user)}
                              >
                                <div className="flex items-center gap-4">
                                  <img 
                                    src={user.avatar || 'https://picsum.photos/40/40'} 
                                    alt={user.name} 
                                    className="w-10 h-10 rounded-full object-cover border-2"
                                    style={{ borderColor: 'rgba(196, 30, 58, 0.1)' }}
                                  />
                                  <div className="flex-1 min-w-0">
                                    <div className="font-medium truncate" style={{ color: '#2d1810' }}>{user.name}</div>
                                    <div className="flex flex-wrap gap-2 mt-1">
                                      <span className="text-xs px-2 py-1 rounded-full truncate" style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>
                                        {user.email}
                                      </span>
                                      <span className="text-xs px-2 py-1 rounded-full truncate" style={{ background: 'rgba(212, 165, 165, 0.2)', color: '#8b5a5a' }}>
                                        {user.department}
                                      </span>
                                      <span className={`text-xs px-2 py-1 rounded-full truncate ${user.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                                        {user.status === 'active' ? '活跃' : '已停用'}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : ownerSearchQuery.trim() !== '' ? (
                          <div className="px-4 py-6 text-center" style={{ color: '#d4a5a5' }}>
                            <i className="fas fa-search text-2xl mb-2"></i>
                            <p className="font-medium">未找到匹配的责任人</p>
                            <p className="text-sm mt-1">请尝试使用不同的关键词搜索</p>
                          </div>
                        ) : null}
                      </div>
                    )}
                  </div>
                </div>

                {/* Course Category */}
                <div>
                  <label className="block text-sm font-semibold mb-3" style={{ color: '#2d1810' }}>课程标签</label>
                  <CategoryTagSelector
                    selectedTagIds={editingCourse?.tags?.map(t => t.id) || []}
                    onChange={(tagIds) => {
                      setEditingCourse({
                        ...editingCourse || {},
                        tags: tagIds.map(id => ({ id, name: '', color: '', createdBy: '', usageCount: 0, createdAt: '', updatedAt: '' }))
                      });
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-8 py-6 flex justify-end gap-4" style={{ position: 'relative', zIndex: 60, borderTop: '1px solid rgba(196, 30, 58, 0.1)', background: 'rgba(253, 248, 248, 0.5)' }}>
              <button
                onClick={() => setIsModalOpen(false)}
                className="px-6 py-3 rounded-xl font-medium transition-all hover:-translate-y-0.5"
                style={{ background: 'white', border: '1px solid rgba(196, 30, 58, 0.2)', color: '#2d1810' }}
              >
                取消
              </button>
              <button
                onClick={handleSaveCourse}
                disabled={!editingCourse?.title || !editingCourse?.ownerId}
                className="px-8 py-3 rounded-xl font-bold shadow-lg transition-all flex items-center justify-center gap-2 hover:-translate-y-0.5 disabled:cursor-not-allowed"
                style={{
                  background: !editingCourse?.title || !editingCourse?.ownerId ? '#e5e7eb' : 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)',
                  color: !editingCourse?.title || !editingCourse?.ownerId ? '#9ca3af' : 'white',
                  boxShadow: !editingCourse?.title || !editingCourse?.ownerId ? 'none' : '0 8px 24px rgba(196, 30, 58, 0.3)'
                }}
              >
                <i className="fas fa-check"></i>
                保存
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
                className="px-6 py-2.5 rounded-md transition-all text-sm font-medium text-white"
                style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
                disabled={!newDeadline}
              >
                确定
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Score Review Modal */}
      {showScoreReviewModal && selectedExamForReview && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 animate-fade-in">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-5xl h-[90vh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center shrink-0">
              <div>
                <h3 className="text-lg font-bold text-gray-800">成绩审核 — {selectedExamForReview.title}</h3>
                <p className="text-sm text-gray-500">{selectedExamForReview.examPaperType === 'manual_upload' ? '手动上传考卷' : '在线配置考卷'} · {selectedExamForReview.scoreReleaseMode === 'manual_review' ? '审核后发布' : '直接发布'}</p>
              </div>
              <button
                onClick={() => {
                  setShowScoreReviewModal(false);
                  setSelectedExamForReview(null);
                  setPendingReviews([]);
                  setReviewedScores([]);
                  setSelectedReviewIds([]);
                  setReviewScoresMap({});
                  setReviewCommentsMap({});
                }}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <i className="fas fa-times text-xl"></i>
              </button>
            </div>

            {/* Tab Switcher */}
            <div className="px-6 py-3 border-b border-gray-200 flex gap-4 shrink-0">
              <button
                onClick={() => setReviewTab('pending')}
                className={`text-sm font-medium px-4 py-2 rounded-lg transition-all ${reviewTab === 'pending' ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
              >
                待审核 ({pendingReviews.length})
              </button>
              <button
                onClick={() => setReviewTab('reviewed')}
                className={`text-sm font-medium px-4 py-2 rounded-lg transition-all ${reviewTab === 'reviewed' ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
              >
                已审核 ({reviewedScores.length})
              </button>
              <button
                onClick={async () => {
                  if (!selectedExamForReview) return;
                  setIsLoadingReviews(true);
                  try {
                    const [pendingData, reviewedData] = await Promise.all([
                      examApi.getPendingReviews(selectedExamForReview.id),
                      examApi.getReviewedScores(selectedExamForReview.id)
                    ]);
                    setPendingReviews(pendingData.results || []);
                    setReviewedScores(reviewedData.results || []);
                  } catch (error) {
                    console.error('Failed to load reviews:', error);
                  } finally {
                    setIsLoadingReviews(false);
                  }
                }}
                className="ml-auto text-sm text-blue-600 hover:text-blue-700 px-3 py-2"
                disabled={isLoadingReviews}
              >
                <i className={`fas fa-sync-alt mr-1 ${isLoadingReviews ? 'fa-spin' : ''}`}></i>刷新
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-auto p-6">
              {reviewTab === 'pending' ? (
                <>
                  {pendingReviews.length === 0 ? (
                    <div className="text-center py-12 text-gray-400">
                      <i className="fas fa-check-circle text-4xl mb-3"></i>
                      <p>暂无待审核的成绩</p>
                    </div>
                  ) : (
                    <>
                      {/* Batch Actions */}
                      <div className="flex items-center gap-3 mb-4 pb-4 border-b border-gray-100">
                        <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={selectedReviewIds.length === pendingReviews.length && pendingReviews.length > 0}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedReviewIds(pendingReviews.map(r => r.id));
                              } else {
                                setSelectedReviewIds([]);
                              }
                            }}
                            className="w-4 h-4"
                          />
                          全选
                        </label>
                        <span className="text-sm text-gray-500">已选 {selectedReviewIds.length} 人</span>
                        <div className="ml-auto flex gap-2">
                          <button
                            onClick={async () => {
                              if (selectedReviewIds.length === 0) {
                                alert('请先选择要审核的学员');
                                return;
                              }
                              if (!window.confirm(`确定要通过选中的 ${selectedReviewIds.length} 位学员的成绩吗？`)) return;
                              setIsReviewing(true);
                              try {
                                const reviews = selectedReviewIds.map(id => ({
                                  resultId: id,
                                  status: 'approved' as const,
                                  manualScore: reviewScoresMap[id],
                                  comment: reviewCommentsMap[id] || '批量审核通过'
                                }));
                                await examApi.reviewScores(selectedExamForReview!.id, reviews);
                                alert('批量审核通过成功');
                                setSelectedReviewIds([]);
                                // Refresh
                                const pendingData = await examApi.getPendingReviews(selectedExamForReview!.id);
                                setPendingReviews(pendingData.results || []);
                              } catch (error: any) {
                                alert(error.message || '审核失败');
                              } finally {
                                setIsReviewing(false);
                              }
                            }}
                            disabled={isReviewing || selectedReviewIds.length === 0}
                            className="px-4 py-2 bg-green-500 hover:bg-green-600 text-white rounded-lg text-sm font-medium disabled:opacity-50"
                          >
                            <i className="fas fa-check mr-1"></i>批量通过
                          </button>
                          <button
                            onClick={async () => {
                              if (!window.confirm('确定要一键通过所有待审核的成绩吗？')) return;
                              setIsReviewing(true);
                              try {
                                await examApi.reviewAllScores(selectedExamForReview!.id, 'approved', '一键审核通过');
                                alert('一键审核通过成功');
                                const pendingData = await examApi.getPendingReviews(selectedExamForReview!.id);
                                setPendingReviews(pendingData.results || []);
                              } catch (error: any) {
                                alert(error.message || '审核失败');
                              } finally {
                                setIsReviewing(false);
                              }
                            }}
                            disabled={isReviewing}
                            className="px-4 py-2 bg-primary hover:bg-blue-600 text-white rounded-lg text-sm font-medium disabled:opacity-50"
                          >
                            <i className="fas fa-check-double mr-1"></i>一键通过全部
                          </button>
                        </div>
                      </div>

                      {/* Review List */}
                      <div className="space-y-4">
                        {pendingReviews.map((result: any) => (
                          <div key={result.id} className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                            <div className="flex items-start gap-4">
                              <input
                                type="checkbox"
                                checked={selectedReviewIds.includes(result.id)}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedReviewIds([...selectedReviewIds, result.id]);
                                  } else {
                                    setSelectedReviewIds(selectedReviewIds.filter(id => id !== result.id));
                                  }
                                }}
                                className="w-4 h-4 mt-1"
                              />
                              <div className="flex-1">
                                <div className="flex items-center gap-3 mb-3">
                                  <img
                                    src={result.user?.avatar || '/default-product.png'}
                                    alt=""
                                    className="w-10 h-10 rounded-full"
                                  />
                                  <div>
                                    <div className="font-medium text-gray-800">{result.user?.name || '未知用户'}</div>
                                    <div className="text-xs text-gray-500">{result.user?.department || '未分配'} · {result.user?.email || ''}</div>
                                  </div>
                                  <div className="ml-auto text-sm text-gray-500">
                                    用时: {Math.floor((result.durationUsed || 0) / 60)}分{result.durationUsed % 60}秒
                                  </div>
                                </div>

                                {/* Auto-calculated score display */}
                                <div className="mb-3 p-3 bg-white rounded-lg border border-gray-200">
                                  <div className="text-sm text-gray-600 mb-2">自动判分结果：</div>
                                  <div className="grid grid-cols-2 gap-2 text-sm">
                                    {result.questions?.map((q: any) => {
                                      const userAns = result.answers?.[q.id];
                                      const hasAnswer = userAns !== undefined && userAns !== '';
                                      return (
                                        <div key={q.id} className={`flex items-center gap-2 p-2 rounded ${hasAnswer ? 'bg-green-50' : 'bg-red-50'}`}>
                                          <span className="text-xs font-medium">{q.type === 'short_answer' ? '简答' : getTypeLabel(q.type)}</span>
                                          <span className={`text-xs ${hasAnswer ? 'text-green-600' : 'text-red-500'}`}>
                                            {hasAnswer ? '已作答' : '未作答'}
                                          </span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>

                                {/* Manual scoring */}
                                <div className="flex items-end gap-3">
                                  <div className="flex-1">
                                    <label className="block text-xs text-gray-500 mb-1">人工打分</label>
                                    <input
                                      type="number"
                                      min="0"
                                      max="100"
                                      value={reviewScoresMap[result.id] ?? ''}
                                      onChange={(e) => setReviewScoresMap({ ...reviewScoresMap, [result.id]: parseFloat(e.target.value) })}
                                      placeholder="输入分数"
                                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                                    />
                                  </div>
                                  <div className="flex-[2]">
                                    <label className="block text-xs text-gray-500 mb-1">评语</label>
                                    <input
                                      type="text"
                                      value={reviewCommentsMap[result.id] || ''}
                                      onChange={(e) => setReviewCommentsMap({ ...reviewCommentsMap, [result.id]: e.target.value })}
                                      placeholder="可选：输入评语"
                                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                                    />
                                  </div>
                                  <button
                                    onClick={async () => {
                                      setIsReviewing(true);
                                      try {
                                        await examApi.reviewScores(selectedExamForReview!.id, [{
                                          resultId: result.id,
                                          status: 'approved',
                                          manualScore: reviewScoresMap[result.id],
                                          comment: reviewCommentsMap[result.id] || '审核通过'
                                        }]);
                                        alert('审核通过');
                                        setSelectedReviewIds(selectedReviewIds.filter(id => id !== result.id));
                                        const pendingData = await examApi.getPendingReviews(selectedExamForReview!.id);
                                        setPendingReviews(pendingData.results || []);
                                      } catch (error: any) {
                                        alert(error.message || '审核失败');
                                      } finally {
                                        setIsReviewing(false);
                                      }
                                    }}
                                    disabled={isReviewing}
                                    className="px-4 py-2 bg-green-500 hover:bg-green-600 text-white rounded-lg text-sm font-medium disabled:opacity-50"
                                  >
                                    通过
                                  </button>
                                  <button
                                    onClick={async () => {
                                      setIsReviewing(true);
                                      try {
                                        await examApi.reviewScores(selectedExamForReview!.id, [{
                                          resultId: result.id,
                                          status: 'rejected',
                                          comment: reviewCommentsMap[result.id] || '审核不通过'
                                        }]);
                                        alert('已驳回');
                                        setSelectedReviewIds(selectedReviewIds.filter(id => id !== result.id));
                                        const pendingData = await examApi.getPendingReviews(selectedExamForReview!.id);
                                        setPendingReviews(pendingData.results || []);
                                      } catch (error: any) {
                                        alert(error.message || '驳回失败');
                                      } finally {
                                        setIsReviewing(false);
                                      }
                                    }}
                                    disabled={isReviewing}
                                    className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg text-sm font-medium disabled:opacity-50"
                                  >
                                    驳回
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </>
              ) : (
                <>
                  {reviewedScores.length === 0 ? (
                    <div className="text-center py-12 text-gray-400">
                      <i className="fas fa-inbox text-4xl mb-3"></i>
                      <p>暂无已审核的成绩</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {reviewedScores.map((result: any) => (
                        <div key={result.id} className="bg-gray-50 rounded-xl p-4 border border-gray-200 flex items-center gap-4">
                          <img src={result.user?.avatar || '/default-product.png'} alt="" className="w-10 h-10 rounded-full" />
                          <div className="flex-1">
                            <div className="font-medium text-gray-800">{result.user?.name || '未知用户'}</div>
                            <div className="text-xs text-gray-500">
                              {result.user?.department || '未分配'}
                              {result.reviewComment && ` · ${result.reviewComment}`}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className={`text-lg font-bold ${result.reviewStatus === 'approved' ? 'text-green-600' : 'text-red-500'}`}>
                              {result.manualScore ?? result.score} 分
                            </div>
                            <div className="text-xs text-gray-500">
                              {result.reviewStatus === 'approved' ? '已通过' : '已驳回'}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* User Edit Modal */}
      {isUserModalOpen && editingUser && (
        <div className="fixed inset-0 flex items-center justify-center z-50 animate-fade-in" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="bg-white rounded-xl w-full max-w-sm overflow-hidden" style={{ boxShadow: '0 24px 64px rgba(196, 30, 58, 0.15)' }}>
            <div className="px-6 py-4 border-b flex justify-between items-center" style={{ borderColor: 'rgba(196, 30, 58, 0.1)', background: 'linear-gradient(135deg, #fdf8f8 0%, #f5eded 100%)' }}>
              <h3 className="font-semibold" style={{ color: '#2d1810' }}>编辑用户</h3>
              <button onClick={() => setIsUserModalOpen(false)} className="transition-colors hover:opacity-70" style={{ color: '#8b6b6b' }}>
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="p-6 space-y-4" style={{ background: 'linear-gradient(135deg, #ffffff 0%, #fdf8f8 100%)' }}>
              <div className="flex items-center gap-4 mb-4">
                {editingUser.avatar ? (
                  <img src={editingUser.avatar} className="w-12 h-12 rounded-full" alt="" style={{ boxShadow: '0 2px 8px rgba(196, 30, 58, 0.1)' }} />
                ) : (
                  <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}>
                    <i className="fas fa-user text-white"></i>
                  </div>
                )}
                <div>
                  <div className="font-bold" style={{ color: '#2d1810' }}>{editingUser.name}</div>
                  <div className="text-xs" style={{ color: '#8b6b6b' }}>{editingUser.email}</div>
                </div>
              </div>
              
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: '#5c4033' }}>姓名</label>
                <input 
                  type="text" 
                  value={editingUser.name}
                  onChange={(e) => setEditingUser({...editingUser, name: e.target.value})}
                  className="w-full px-3 py-2 border rounded-md focus:outline-none transition-all"
                  style={{ borderColor: '#e8d5d5', backgroundColor: 'white' }}
                  onFocus={(e) => { e.currentTarget.style.borderColor = '#c41e3a'; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(196, 30, 58, 0.1)'; }}
                  onBlur={(e) => { e.currentTarget.style.borderColor = '#e8d5d5'; e.currentTarget.style.boxShadow = 'none'; }}
                  placeholder="请输入姓名"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: '#5c4033' }}>所属部门</label>
                <select 
                  value={editingUser.department}
                  onChange={(e) => setEditingUser({...editingUser, department: e.target.value})}
                  className="w-full px-3 py-2 border rounded-md focus:outline-none bg-white transition-all"
                  style={{ borderColor: '#e8d5d5' }}
                  onFocus={(e) => { e.currentTarget.style.borderColor = '#c41e3a'; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(196, 30, 58, 0.1)'; }}
                  onBlur={(e) => { e.currentTarget.style.borderColor = '#e8d5d5'; e.currentTarget.style.boxShadow = 'none'; }}
                >
                  {Array.from(new Set([
                    ...(editingUser.department ? [editingUser.department] : []),
                    ...availableDepartments
                  ])).map(dept => (
                    <option key={dept} value={dept}>{dept}</option>
                  ))}
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: '#5c4033' }}>角色</label>
                <select 
                  value={editingUser.role}
                  onChange={(e) => setEditingUser({...editingUser, role: e.target.value as UserRole})}
                  className="w-full px-3 py-2 border rounded-md focus:outline-none transition-all"
                  style={{ 
                    borderColor: '#e8d5d5', 
                    backgroundColor: editingUser.role === 'ENTERPRISE_ADMIN' || (currentUser?.role !== 'ENTERPRISE_ADMIN' && editingUser.role === 'ADMIN') ? '#f5eded' : 'white'
                  }}
                  disabled={editingUser.role === 'ENTERPRISE_ADMIN' || (currentUser?.role !== 'ENTERPRISE_ADMIN' && editingUser.role === 'ADMIN')}
                >
                  <option value="EMPLOYEE">普通学员</option>
                  <option value="ADMIN">培训管理员</option>
                  {/* Enterprise admin option is removed to prevent creating new enterprise admins */}
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: '#5c4033' }}>OA状态</label>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="userStatus"
                    checked={editingUser.status === 'active'}
                    onChange={(e) => setEditingUser({...editingUser, status: e.target.checked ? 'active' : 'suspended'})}
                    className="w-4 h-4 rounded"
                    style={{ accentColor: '#c41e3a' }}
                  />
                  <label htmlFor="userStatus" className="text-sm" style={{ color: '#5c4033' }}>
                    {editingUser.status === 'active' ? '已激活' : '已停用'}
                  </label>
                </div>
                <p className="text-xs mt-1" style={{ color: '#8b6b6b' }}>OA状态会随OA系统同步自动更新</p>
              </div>

              {/* 冻结状态 - 仅系统管理员可见 */}
              {currentUser?.role === 'ENTERPRISE_ADMIN' && (
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: '#5c4033' }}>冻结状态</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="userFrozen"
                      checked={editingUser.isFrozen}
                      onChange={(e) => setEditingUser({...editingUser, isFrozen: e.target.checked})}
                      className="w-4 h-4 rounded"
                      style={{ accentColor: '#f97316' }}
                    />
                    <label htmlFor="userFrozen" className="text-sm" style={{ color: editingUser.isFrozen ? '#ea580c' : '#5c4033', fontWeight: editingUser.isFrozen ? 500 : 400 }}>
                      {editingUser.isFrozen ? '已冻结' : '未冻结'}
                    </label>
                  </div>
                  <p className="text-xs mt-1" style={{ color: '#8b6b6b' }}>冻结状态不受OA同步影响，冻结后用户无法登录系统</p>
                  {editingUser.isFrozen && (
                    <p className="text-xs mt-1" style={{ color: '#ea580c' }}>
                      <i className="fas fa-exclamation-triangle mr-1"></i>
                      该用户账号已被冻结，无法进入培训系统
                    </p>
                  )}
                </div>
              )}
            </div>
            <div className="px-6 py-4 flex justify-between gap-3 border-t" style={{ background: 'linear-gradient(135deg, #fdf8f8 0%, #f5eded 100%)', borderColor: 'rgba(196, 30, 58, 0.1)' }}>
                {/* Delete button - only for enterprise admin, and can't delete enterprise admin */}
                {currentUser?.role === 'ENTERPRISE_ADMIN' && editingUser.role !== 'ENTERPRISE_ADMIN' && (
                  <button 
                    onClick={handleDeleteUser}
                    className="px-4 py-2 rounded-full text-white text-sm font-medium transition-all hover:shadow-md"
                    style={{ backgroundColor: '#dc2626' }}
                  >
                    删除用户
                  </button>
                )}
                
                <div className="flex gap-3">
                  <button onClick={() => setIsUserModalOpen(false)} className="px-4 py-2 border rounded-full text-sm font-medium transition-all" style={{ borderColor: '#e8d5d5', color: '#5c4033' }}>取消</button>
                  <button onClick={handleSaveUser} className="px-4 py-2 rounded-full text-white text-sm font-medium transition-all hover:shadow-md" style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}>保存修改</button>
                </div>
            </div>
          </div>
        </div>
      )}
      {/* Course Details Modal */}
      {showCourseDetails && selectedCourse && (
        <div className="fixed inset-0 flex items-center justify-center z-50 animate-fade-in p-4" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="bg-white rounded-2xl w-full max-w-6xl overflow-hidden max-h-[90vh] flex flex-col" style={{ boxShadow: '0 24px 64px rgba(196, 30, 58, 0.15)' }}>
            <div className="px-6 py-5 flex justify-between items-center" style={{ borderBottom: '1px solid rgba(196, 30, 58, 0.1)', background: 'linear-gradient(135deg, #fdf8f8 0%, #f5eded 100%)' }}>
              <h3 className="text-xl font-bold" style={{ color: '#2d1810' }}>课程详情: {selectedCourse.title}</h3>
              <button onClick={() => setShowCourseDetails(false)} className="transition-colors hover:opacity-70" style={{ color: '#c41e3a' }}>
                <i className="fas fa-times text-lg"></i>
              </button>
            </div>
            
            {isLoadingCourseDetails ? (
              <div className="flex-1 flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #fdf8f8 0%, #ffffff 100%)' }}>
                <div className="flex flex-col items-center" style={{ color: '#d4a5a5' }}>
                  <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 mb-2" style={{ borderColor: '#c41e3a' }}></div>
                  <p>加载课程详情中...</p>
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto overflow-x-hidden p-6" style={{ background: 'linear-gradient(135deg, #fdf8f8 0%, #ffffff 100%)' }}>
                {/* Top: Course Resource Preview - Only show for video courses */}
                {(() => {
                  const isVideo = selectedCourse.files && selectedCourse.files.length > 0
                    ? selectedCourse.files[0].mimetype.startsWith('video')
                    : selectedCourse.type === 'video';

                  return isVideo ? (
                    <div className="mb-8">
                      <div className="w-full bg-black rounded-2xl overflow-hidden shadow-lg relative flex flex-col h-80">
                        {selectedCourse.files && selectedCourse.files.length > 0 ? (
                          <video src={selectedCourse.files[0].url} controls className="w-full h-full object-contain bg-black" />
                        ) : selectedCourse.resourceUrl ? (
                          <video src={selectedCourse.resourceUrl} controls className="w-full h-full object-contain bg-black" />
                        ) : (
                          <div className="flex-1 bg-gray-100 flex flex-col items-center justify-center text-gray-500">
                            <i className="fas fa-file-alt text-6xl mb-4"></i>
                            <p className="font-medium text-lg">无文件预览</p>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : null;
                })()}

                {/* Bottom: Course Info */}
                <div className="w-full bg-white p-6 rounded-2xl shadow-sm" style={{ border: '1px solid rgba(196, 30, 58, 0.1)' }}>
                  <div className="space-y-5">
                    <div>
                      <div className="flex items-center gap-3 mb-4">
                        {/* 处理课程封面图 - 如果是 picsum 随机图片或不存在，使用默认封面 */}
                        {(() => {
                          let thumbnailUrl = '/default-course.png';
                          if (selectedCourse.thumbnail && !selectedCourse.thumbnail.includes('picsum.photos')) {
                            thumbnailUrl = selectedCourse.thumbnail.startsWith('/uploads')
                              ? `${API_BASE_URL}${selectedCourse.thumbnail}`
                              : selectedCourse.thumbnail;
                          }
                          return (
                            <img
                              src={thumbnailUrl}
                              alt={selectedCourse.title}
                              className="w-24 h-16 object-contain rounded-md shadow-sm"
                            />
                          );
                        })()}
                        <div>
                          <h4 className="text-lg font-semibold" style={{ color: '#2d1810' }}>{selectedCourse.title}</h4>
                          <p className="text-sm" style={{ color: '#d4a5a5' }}>{selectedCourse.author} · {selectedCourse.department || '通用'}</p>
                        </div>
                      </div>
                    </div>

                    <div>
                      <span className="text-xs block mb-1" style={{ color: '#d4a5a5' }}>课程状态</span>
                      <p className={`text-sm font-medium ${selectedCourse.status === 'published' ? 'text-green-600' : selectedCourse.status === 'expired' ? 'text-gray-500' : selectedCourse.status === 'processing' ? 'text-yellow-600' : 'text-blue-600'}`}>
                        {selectedCourse.status === 'published' ? '已发布' : selectedCourse.status === 'expired' ? '已过期' : selectedCourse.status === 'processing' ? '待审批' : '草稿'}
                      </p>
                    </div>

                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-xs" style={{ color: '#d4a5a5' }}>要求学习时长（分钟）</span>
                        {!editingDuration && (
                          <button
                            onClick={() => setEditingDuration(true)}
                            className="text-xs transition-colors flex items-center gap-1 hover:opacity-80"
                            style={{ color: '#c41e3a' }}
                          >
                            <i className="fas fa-edit"></i> 编辑
                          </button>
                        )}
                      </div>
                      {!editingDuration ? (
                        <p className="text-sm font-medium" style={{ color: '#2d1810' }}>{selectedCourse.duration}</p>
                      ) : (
                        <div className="mt-2">
                          <div className="flex gap-2">
                            <input
                              type="number"
                              min="2"
                              value={editingDurationValue}
                              onChange={(e) => {
                                const value = Number(e.target.value);
                                setEditingDurationValue(value);
                                if (durationError && value >= 2) {
                                  setDurationError('');
                                }
                              }}
                              className={`flex-1 px-3 py-2 border rounded-md text-sm focus:outline-none transition-colors ${
                                durationError ? 'border-red-500' : ''
                              }`}
                              style={durationError ? {} : { borderColor: 'rgba(196, 30, 58, 0.2)' }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  handleSaveDuration();
                                } else if (e.key === 'Escape') {
                                  handleCancelEditDuration();
                                }
                              }}
                              autoFocus
                              disabled={isSavingDuration}
                            />
                            <button
                              onClick={handleSaveDuration}
                              disabled={isSavingDuration}
                              className="px-3 py-2 text-white text-sm rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
                              style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
                            >
                              {isSavingDuration ? (
                                <>
                                  <i className="fas fa-spinner fa-spin"></i>
                                  保存中
                                </>
                              ) : (
                                '保存'
                              )}
                            </button>
                            <button
                              onClick={handleCancelEditDuration}
                              disabled={isSavingDuration}
                              className="px-3 py-2 text-sm rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                              style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}
                            >
                              取消
                            </button>
                          </div>
                          {durationError && (
                            <p className="text-xs mt-1 text-red-600 flex items-center gap-1">
                              <i className="fas fa-exclamation-circle"></i>
                              {durationError}
                            </p>
                          )}
                          <p className="text-xs mt-1 text-gray-400">
                            最低要求：2分钟
                          </p>
                        </div>
                      )}
                      {durationSaveMessage && (
                        <div className={`mt-2 px-3 py-2 rounded-md text-sm flex items-center gap-2 ${
                          durationSaveMessage.type === 'success'
                            ? 'bg-green-50 text-green-700 border border-green-200'
                            : 'bg-red-50 text-red-700 border border-red-200'
                        }`}>
                          <i className={`fas ${durationSaveMessage.type === 'success' ? 'fa-check-circle' : 'fa-exclamation-circle'}`}></i>
                          {durationSaveMessage.text}
                        </div>
                      )}
                    </div>

                    {selectedCourse.expiryDate && (
                      <div>
                        <span className="text-xs text-gray-500 block mb-1">到期时间</span>
                        <p className="text-sm font-medium">{new Date(selectedCourse.expiryDate).toLocaleString()}</p>
                      </div>
                    )}

                    <div>
                      <span className="text-xs text-gray-500 block mb-1">目标部门</span>
                      <p className="text-sm font-medium">
                        {selectedCourse.targetDepartments && selectedCourse.targetDepartments.length > 0
                          ? selectedCourse.targetDepartments.join(', ')
                          : '通用'}
                      </p>
                    </div>

                    {/* 课程标签 */}
                    <div>
                      <span className="text-xs text-gray-500 block mb-1">课程标签</span>
                      <div className="flex flex-wrap gap-2">
                        {selectedCourse.tags && selectedCourse.tags.length > 0 ? (
                          selectedCourse.tags.map(tag => (
                            <span
                              key={tag.id}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium text-white"
                              style={{ backgroundColor: tag.color || '#6B7280' }}
                            >
                              {tag.name}
                            </span>
                          ))
                        ) : (
                          <span className="text-sm text-gray-400">暂无标签</span>
                        )}
                      </div>
                    </div>

                    {/* Course Statistics */}
                    {courseStatistics && (
                      <div className="pt-4" style={{ borderTop: '1px solid rgba(196, 30, 58, 0.1)' }}>
                        <h4 className="text-md font-semibold mb-4" style={{ color: '#2d1810' }}>课程统计</h4>
                        <div className="grid grid-cols-2 gap-4">
                          <div className="p-4 rounded-lg" style={{ background: 'rgba(196, 30, 58, 0.05)' }}>
                            <p className="text-xs mb-1" style={{ color: '#d4a5a5' }}>总参与者</p>
                            <p className="text-2xl font-bold" style={{ color: '#c41e3a' }}>{courseStatistics.totalEnrollments || 0}</p>
                          </div>
                          <div className="p-4 rounded-lg" style={{ background: 'rgba(196, 30, 58, 0.05)' }}>
                            <p className="text-xs mb-1" style={{ color: '#d4a5a5' }}>已完成</p>
                            <p className="text-2xl font-bold text-green-600">{courseStatistics.completedEnrollments || 0}</p>
                          </div>
                          <div className="p-4 rounded-lg col-span-2" style={{ background: 'rgba(196, 30, 58, 0.05)' }}>
                            <p className="text-xs mb-1" style={{ color: '#d4a5a5' }}>完成率</p>
                            <div className="flex items-center gap-2">
                              <div className="w-full rounded-full h-3" style={{ background: 'rgba(196, 30, 58, 0.1)' }}>
                                <div
                                  className="h-3 rounded-full"
                                  style={{ width: `${courseStatistics.completionRate || 0}%`, background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
                                ></div>
                              </div>
                              <p className="text-sm font-medium" style={{ color: '#2d1810' }}>{courseStatistics.completionRate || 0}%</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

              {/* Course Description */}
              {selectedCourse.description && (
                <div className="mb-8 bg-white p-6 rounded-2xl shadow-sm" style={{ border: '1px solid rgba(196, 30, 58, 0.1)' }}>
                  <h4 className="text-lg font-semibold mb-3" style={{ color: '#2d1810' }}>课程简介</h4>
                  <p className="text-sm whitespace-pre-line" style={{ color: '#5a3a3a' }}>{selectedCourse.description}</p>
                </div>
              )}

              {/* Course Files - Show for all courses, including processing status */}
              <div className="bg-white p-6 rounded-2xl shadow-sm" style={{ border: '1px solid rgba(196, 30, 58, 0.1)' }}>
                <h4 className="text-lg font-semibold mb-4 flex items-center gap-2" style={{ color: '#2d1810' }}>
                  <i className="fas fa-file-alt" style={{ color: '#c41e3a' }}></i> 课程资源
                </h4>
                <div className="space-y-3">
                  {selectedCourse.files && selectedCourse.files.length > 0 ? (
                    selectedCourse.files.map((file, index) => (
                      <div key={index} className="flex items-center justify-between p-4 rounded-xl transition-all hover:bg-red-50" style={{ background: 'rgba(196, 30, 58, 0.03)', border: '1px solid rgba(196, 30, 58, 0.08)' }}>
                        <div className="flex items-center gap-3">
                          <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${file.mimetype.startsWith('video') ? 'bg-red-50' : file.mimetype.startsWith('application/pdf') ? 'bg-red-50' : 'bg-red-50'}`} style={{ color: '#c41e3a' }}>
                            {file.mimetype.startsWith('video') ? (
                              <i className="fas fa-video text-xl"></i>
                            ) : file.mimetype.startsWith('application/pdf') ? (
                              <i className="fas fa-file-pdf text-xl"></i>
                            ) : (
                              <i className="fas fa-file-alt text-xl"></i>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium truncate" style={{ color: '#2d1810' }}>{file.originalName}</p>
                            <p className="text-xs" style={{ color: '#d4a5a5' }}>
                              {file.mimetype} · {Math.round(file.size / 1024 / 1024 * 100) / 100} MB
                              {file.duration && file.duration > 0 && (
                                <span className="ml-2">· {Math.round(file.duration / 60)}:{String(Math.round(file.duration % 60)).padStart(2, '0')}</span>
                              )}
                            </p>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          {/* File Preview */}
                          <button
                            onClick={() => handlePreviewFile(file, file.url, file.mimetype.startsWith('video') ? 'video' : 'document')}
                            className="px-4 py-2 bg-white rounded-lg text-sm font-medium transition-all flex items-center gap-1 hover:-translate-y-0.5"
                            style={{ border: '1px solid rgba(196, 30, 58, 0.2)', color: '#2d1810' }}
                            title="预览文件"
                          >
                            <i className="fas fa-eye" style={{ color: '#c41e3a' }}></i> 预览
                          </button>
                          {/* File Download */}
                          {file.isDownloadable && (
                            <a
                              href={file.url}
                              download={file.originalName}
                              className="px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-1 hover:-translate-y-0.5"
                              style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white' }}
                              title="下载文件"
                            >
                              <i className="fas fa-download"></i> 下载
                            </a>
                          )}
                        </div>
                      </div>
                    ))
                  ) : selectedCourse.resourceUrl ? (
                    // Backward compatibility for courses with single resourceUrl
                    <div className="flex items-center justify-between bg-gray-50 p-4 rounded-xl border border-gray-200 hover:bg-gray-100 transition-all">
                      <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${selectedCourse.type === 'video' ? 'bg-blue-50 text-blue-600' : 'bg-red-50 text-red-600'}`}>
                        {selectedCourse.type === 'video' ? (
                          <i className="fas fa-video text-xl"></i>
                        ) : (
                          <i className="fas fa-file-pdf text-xl"></i>
                        )}
                      </div>
                      <div className="flex-1 ml-3">
                        <p className="font-medium text-gray-900 truncate">{selectedCourse.title}</p>
                        <p className="text-xs text-gray-500">
                          {selectedCourse.type === 'video' ? '视频文件' : '文档文件'} · {selectedCourse.duration} 分钟
                        </p>
                      </div>
                      <div className="flex gap-2">
                        {/* File Preview */}
                        <button
                          onClick={() => handlePreviewFile(null, selectedCourse.resourceUrl, selectedCourse.type)}
                          className="px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-primary hover:border-primary/30 transition-all flex items-center gap-1"
                          title="预览文件"
                        >
                          <i className="fas fa-eye"></i> 预览
                        </button>
                        {/* File Download */}
                        {selectedCourse.isDownloadable && (
                          <a
                            href={selectedCourse.resourceUrl}
                            download={selectedCourse.title}
                            className="px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-primary hover:border-primary/30 transition-all flex items-center gap-1"
                            title="下载文件"
                          >
                            <i className="fas fa-download"></i> 下载
                          </a>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500 italic p-4 bg-gray-50 rounded-xl border border-gray-200">暂无课程资源</p>
                  )}
                </div>
              </div>

              {/* Course Participants */}
              <div className="mt-8 bg-white p-6 rounded-2xl shadow-sm" style={{ border: '1px solid rgba(196, 30, 58, 0.1)' }}>
                <div className="mb-6 flex items-center justify-between">
                  <div>
                    <h4 className="text-lg font-semibold" style={{ color: '#2d1810' }}>课程参与者 ({courseParticipantsTotal})</h4>
                    <div className="h-1 w-16 rounded-full mt-2" style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}></div>
                  </div>
                  <button
                    onClick={async () => {
                      if (!selectedCourse) return;
                      try {
                        await exportApi.exportCourseParticipants(selectedCourse.id);
                      } catch (error: any) {
                        console.error('导出失败:', error);
                        alert(error.message || '导出失败，请重试');
                      }
                    }}
                    className="px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-1.5 hover:-translate-y-0.5"
                    style={{
                      background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)',
                      color: 'white',
                      boxShadow: '0 4px 12px rgba(196, 30, 58, 0.3)'
                    }}
                    title="导出学员数据"
                  >
                    <i className="fas fa-file-excel"></i>
                    导出 Excel
                  </button>
                </div>

                <div className="w-full max-h-72 overflow-y-auto overflow-x-hidden rounded-xl shadow-sm" style={{ border: '1px solid rgba(196, 30, 58, 0.1)' }}>
                  {courseParticipants.length > 0 ? (
                    <div className="w-full">
                    <table className="w-full divide-y" style={{ borderColor: 'rgba(196, 30, 58, 0.05)' }}>
                      <thead className="sticky top-0 z-10" style={{ background: 'linear-gradient(135deg, rgba(253, 248, 248, 0.95) 0%, rgba(245, 237, 237, 0.95) 100%)' }}>
                        <tr>
                          <th scope="col" className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap w-1/4" style={{ color: '#2d1810' }}>
                            姓名
                          </th>
                          <th scope="col" className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap w-1/6" style={{ color: '#2d1810' }}>
                            部门
                          </th>
                          <th scope="col" className="px-4 py-2 text-center text-xs font-semibold uppercase tracking-wider whitespace-nowrap w-1/6" style={{ color: '#2d1810' }}>
                            剩余时长
                          </th>
                          <th scope="col" className="px-4 py-2 text-center text-xs font-semibold uppercase tracking-wider whitespace-nowrap w-1/12" style={{ color: '#2d1810' }}>
                            状态
                          </th>
                          <th scope="col" className="px-4 py-2 text-right text-xs font-semibold uppercase tracking-wider whitespace-nowrap w-1/5" style={{ color: '#2d1810' }}>
                            最后更新
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y" style={{ borderColor: 'rgba(196, 30, 58, 0.05)' }}>
                        {courseParticipants.map((participant) => (
                          <tr key={participant.id} className="hover:bg-red-50 transition-colors duration-150">
                            <td className="px-4 py-2 whitespace-nowrap">
                              <div className="text-sm font-medium" style={{ color: '#2d1810' }}>{participant.name || participant.userName || '未知用户'}</div>
                              <div className="text-xs" style={{ color: '#d4a5a5' }}>{participant.email || participant.userEmail}</div>
                            </td>
                            <td className="px-4 py-2 whitespace-nowrap">
                              <div className="text-sm" style={{ color: '#2d1810' }}>{participant.department}</div>
                            </td>
                            <td className="px-4 py-2 whitespace-nowrap">
                              <div className="text-center">
                                {(participant.progressStatus || participant.status) === 'completed' ? (
                                  <span className="text-sm font-medium text-green-600">
                                    <i className="fas fa-check-circle mr-1"></i>已完成
                                  </span>
                                ) : participant.sessionStatus === 'expired' ? (
                                  <span className="text-sm font-medium text-gray-500">
                                    <i className="fas fa-clock mr-1"></i>已过期
                                  </span>
                                ) : participant.remainingTime != null ? (
                                  <div>
                                    <div className="text-sm font-medium" style={{ color: '#c41e3a' }}>
                                      {Math.floor(participant.remainingTime / 60)}分钟{(participant.remainingTime % 60).toString().padStart(2, '0')}秒
                                    </div>
                                    {participant.windowDeadlineAt && (
                                      <div className="text-xs mt-0.5" style={{ color: '#8b6b6b' }}>
                                        截止: {new Date(participant.windowDeadlineAt).toLocaleString()}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-sm" style={{ color: '#8b6b6b' }}>—</span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-2 whitespace-nowrap">
                              <div className="text-center">
                                <span className={`px-2 py-0.5 inline-flex text-xs leading-5 font-semibold rounded-full ${
                                  (participant.progressStatus || participant.status) === 'completed'
                                    ? 'bg-green-100 text-green-800'
                                    : participant.progressStatus === 'not_started'
                                      ? 'bg-gray-100 text-gray-500'
                                      : participant.sessionStatus === 'expired'
                                        ? 'bg-gray-100 text-gray-600'
                                        : participant.sessionStatus === 'paused'
                                          ? 'bg-blue-100 text-blue-800'
                                          : 'bg-yellow-100 text-yellow-800'
                                }`}>
                                  {(participant.progressStatus || participant.status) === 'completed'
                                    ? '已完成'
                                    : participant.progressStatus === 'not_started'
                                      ? '未开始'
                                      : participant.sessionStatus === 'expired'
                                        ? '已过期'
                                        : participant.sessionStatus === 'paused'
                                          ? '已暂停'
                                          : '学习中'}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-2 whitespace-nowrap">
                              <div className="text-right text-sm" style={{ color: '#5a3a3a' }}>
                                {participant.lastPlayTime || participant.updatedAt || participant.lastUpdated ? new Date(participant.lastPlayTime || participant.updatedAt || participant.lastUpdated).toLocaleString() : '—'}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {/* Pagination */}
                    {courseParticipantsTotal > courseParticipantsLimit && (
                      <div className="px-4 py-2 flex items-center justify-between border-t" style={{ borderColor: 'rgba(196, 30, 58, 0.05)', background: 'linear-gradient(135deg, rgba(253, 248, 248, 0.95) 0%, rgba(245, 237, 237, 0.95) 100%)' }}>
                        <div className="text-xs" style={{ color: '#8b6b6b' }}>
                          共 {courseParticipantsTotal} 人，第 {courseParticipantsPage} / {Math.ceil(courseParticipantsTotal / courseParticipantsLimit)} 页
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => setCourseParticipantsPage(prev => Math.max(1, prev - 1))}
                            disabled={courseParticipantsPage === 1}
                            className="px-2 py-1 text-xs border border-gray-300 rounded-md text-gray-700 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <i className="fas fa-chevron-left mr-1"></i>上一页
                          </button>

                          {Array.from({ length: Math.ceil(courseParticipantsTotal / courseParticipantsLimit) }, (_, i) => i + 1).map(pageNum => (
                            <button
                              key={pageNum}
                              onClick={() => setCourseParticipantsPage(pageNum)}
                              className={`px-2 py-1 text-xs border rounded-md ${pageNum === courseParticipantsPage
                                ? 'text-white'
                                : 'border-gray-300 text-gray-700 hover:bg-gray-100'
                                }`}
                              style={pageNum === courseParticipantsPage ? { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', borderColor: '#c41e3a' } : {}}
                            >
                              {pageNum}
                            </button>
                          ))}

                          <button
                            onClick={() => setCourseParticipantsPage(prev => Math.min(Math.ceil(courseParticipantsTotal / courseParticipantsLimit), prev + 1))}
                            disabled={courseParticipantsPage === Math.ceil(courseParticipantsTotal / courseParticipantsLimit)}
                            className="px-2 py-1 text-xs border border-gray-300 rounded-md text-gray-700 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            下一页<i className="fas fa-chevron-right ml-1"></i>
                          </button>
                        </div>
                      </div>
                    )}
                    </div>
                  ) : (
                    <div className="text-center py-12" style={{ color: '#d4a5a5' }}>
                      <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4" style={{ background: 'rgba(196, 30, 58, 0.08)' }}>
                        <i className="fas fa-users text-2xl" style={{ color: '#c41e3a' }}></i>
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
        <div className="fixed inset-0 flex items-center justify-center z-50 overflow-y-auto animate-fade-in" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col" style={{ boxShadow: '0 24px 64px rgba(196, 30, 58, 0.15)' }}>
            {/* Header */}
            <div className="relative flex justify-between items-center px-6 py-4" style={{ borderBottom: '1px solid rgba(196, 30, 58, 0.1)' }}>
              <div className="absolute bottom-0 left-6 w-16 h-0.5" style={{ background: 'linear-gradient(90deg, #c41e3a 0%, #e85d75 100%)' }}></div>
              <h3 className="font-semibold" style={{ color: '#2d1810', fontFamily: 'Playfair Display, Noto Sans SC, serif' }}>考试详情: {selectedExam.title}</h3>
              <button
                onClick={() => setShowExamDetails(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center transition-all"
                style={{ backgroundColor: 'rgba(196, 30, 58, 0.08)', color: '#8b6b6b' }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = 'rgba(196, 30, 58, 0.15)';
                  e.currentTarget.style.color = '#c41e3a';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'rgba(196, 30, 58, 0.08)';
                  e.currentTarget.style.color = '#8b6b6b';
                }}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            {isLoadingExamDetails ? (
              <div className="flex-1 flex items-center justify-center">
                <div className="flex flex-col items-center" style={{ color: '#8b6b6b' }}>
                  <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 mb-2" style={{ borderColor: '#c41e3a' }}></div>
                  <p>加载考试详情中...</p>
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto custom-scrollbar">
                {/* Exam Info */}
                <div className="p-6" style={{ borderBottom: '1px solid rgba(196, 30, 58, 0.1)' }}>
                  <h4 className="font-medium mb-4 flex items-center gap-2" style={{ color: '#2d1810' }}>
                    <div className="w-1 h-4 rounded-full" style={{ background: 'linear-gradient(180deg, #c41e3a 0%, #e85d75 100%)' }}></div>
                    基本信息
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-xl" style={{ backgroundColor: '#fdf8f8', border: '1px solid rgba(196, 30, 58, 0.1)' }}>
                    <div>
                      <p className="text-sm mb-1" style={{ color: '#8b6b6b' }}>考试名称</p>
                      <p className="font-medium" style={{ color: '#2d1810' }}>{selectedExam.title}</p>
                    </div>
                    <div>
                      <p className="text-sm mb-1" style={{ color: '#8b6b6b' }}>关联课程</p>
                      <p className="font-medium" style={{ color: '#2d1810' }}>{courses.find(c => c.id === selectedExam.courseId)?.title || '无关联课程'}</p>
                    </div>
                    <div>
                      <p className="text-sm mb-1" style={{ color: '#8b6b6b' }}>状态</p>
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                        selectedExam.status === 'draft'
                          ? 'bg-yellow-50 text-yellow-700 border-yellow-200'
                          : selectedExam.derivedStatus === 'In Progress'
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-gray-50 text-gray-700 border-gray-200'
                      }`}>
                        {selectedExam.status === 'draft' ? '草稿' : selectedExam.derivedStatus === 'In Progress' ? '进行中' : '已关闭'}
                      </span>
                    </div>
                    <div>
                      <p className="text-sm mb-1" style={{ color: '#8b6b6b' }}>截止日期</p>
                      <p className="font-medium" style={{ color: '#2d1810' }}>{new Date(selectedExam.deadline).toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-sm mb-1" style={{ color: '#8b6b6b' }}>题目数量</p>
                      <p className="font-medium" style={{ color: '#2d1810' }}>{selectedExam.totalQuestions} 题</p>
                    </div>
                    <div>
                      <p className="text-sm mb-1" style={{ color: '#8b6b6b' }}>考试时长</p>
                      <p className="font-medium" style={{ color: '#2d1810' }}>{selectedExam.durationMinutes} 分钟</p>
                    </div>
                    <div>
                      <p className="text-sm mb-1" style={{ color: '#8b6b6b' }}>及格分数</p>
                      <p className="font-medium" style={{ color: '#2d1810' }}>{selectedExam.passingScore} 分</p>
                    </div>
                    <div>
                      <p className="text-sm mb-1" style={{ color: '#8b6b6b' }}>允许尝试次数</p>
                      <p className="font-medium" style={{ color: '#2d1810' }}>{selectedExam.allowedAttempts} 次</p>
                    </div>
                  </div>
                </div>
                
                {/* Exam Statistics */}
                {examStatistics && (
                  <div className="p-6" style={{ borderBottom: '1px solid rgba(196, 30, 58, 0.1)', backgroundColor: '#fdf8f8' }}>
                    <h4 className="font-medium mb-4 flex items-center gap-2" style={{ color: '#2d1810' }}>
                      <div className="w-1 h-4 rounded-full" style={{ background: 'linear-gradient(180deg, #c41e3a 0%, #e85d75 100%)' }}></div>
                      考试统计
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-6">
                      <div className="p-4 rounded-xl border transition-all hover:shadow-md" style={{ backgroundColor: 'white', borderColor: 'rgba(196, 30, 58, 0.1)' }}>
                        <p className="text-sm mb-1" style={{ color: '#8b6b6b' }}>涉及人数</p>
                        <p className="text-2xl font-bold" style={{ color: '#2d1810' }}>{examStatistics.totalParticipants}</p>
                      </div>
                      <div className="p-4 rounded-xl border transition-all hover:shadow-md" style={{ backgroundColor: 'white', borderColor: 'rgba(196, 30, 58, 0.1)' }}>
                        <p className="text-sm mb-1" style={{ color: '#8b6b6b' }}>平均分</p>
                        <p className="text-2xl font-bold" style={{ color: '#2d1810' }}>{(examStatistics.averageScore || 0).toFixed(1)}</p>
                      </div>
                      <div className="p-4 rounded-xl border transition-all hover:shadow-md" style={{ backgroundColor: 'white', borderColor: 'rgba(196, 30, 58, 0.1)' }}>
                        <p className="text-sm mb-1" style={{ color: '#8b6b6b' }}>通过率</p>
                        <p className="text-2xl font-bold" style={{ color: '#c41e3a' }}>{(examStatistics.passRate || 0).toFixed(1)}%</p>
                      </div>
                      <div className="p-4 rounded-xl border transition-all hover:shadow-md" style={{ backgroundColor: 'white', borderColor: 'rgba(196, 30, 58, 0.1)' }}>
                        <p className="text-sm mb-1" style={{ color: '#8b6b6b' }}>完成人数</p>
                        <p className="text-2xl font-bold" style={{ color: '#2d1810' }}>{examStatistics.completed}</p>
                      </div>
                      <div className="p-4 rounded-xl border transition-all hover:shadow-md" style={{ backgroundColor: 'white', borderColor: 'rgba(196, 30, 58, 0.1)' }}>
                        <p className="text-sm mb-1" style={{ color: '#8b6b6b' }}>免考人数</p>
                        <p className="text-2xl font-bold" style={{ color: '#c41e3a' }}>{examStatistics.exemptCount || 0}</p>
                      </div>
                    </div>

                    {/* Department Statistics */}
                    <h5 className="font-medium mb-3" style={{ color: '#2d1810' }}>部门统计</h5>
                    <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'rgba(196, 30, 58, 0.1)', backgroundColor: 'white' }}>
                      <table className="w-full text-sm">
                        <thead>
                          <tr style={{ backgroundColor: '#fdf8f8' }}>
                            <th className="px-4 py-3 text-left font-medium" style={{ color: '#5c4033' }}>部门</th>
                            <th className="px-4 py-3 text-left font-medium" style={{ color: '#5c4033' }}>参与人数</th>
                            <th className="px-4 py-3 text-left font-medium" style={{ color: '#5c4033' }}>平均分</th>
                            <th className="px-4 py-3 text-left font-medium" style={{ color: '#5c4033' }}>通过率</th>
                          </tr>
                        </thead>
                        <tbody>
                          {examStatistics.departmentStats.map((stat: any, index: number) => (
                            <tr key={index} style={{ borderTop: '1px solid rgba(196, 30, 58, 0.05)' }}>
                              <td className="px-4 py-3" style={{ color: '#5c4033' }}>{stat.department}</td>
                              <td className="px-4 py-3" style={{ color: '#5c4033' }}>{stat.participantCount}</td>
                              <td className="px-4 py-3" style={{ color: '#5c4033' }}>{(stat.averageScore || 0).toFixed(1)}</td>
                              <td className="px-4 py-3" style={{ color: '#5c4033' }}>{(stat.passRate || 0).toFixed(1)}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                
                {/* Exam Participants */}
                <div className="p-6" style={{ borderBottom: '1px solid rgba(196, 30, 58, 0.1)' }}>
                  <h4 className="font-medium mb-4 flex items-center gap-2" style={{ color: '#2d1810' }}>
                    <div className="w-1 h-4 rounded-full" style={{ background: 'linear-gradient(180deg, #c41e3a 0%, #e85d75 100%)' }}></div>
                    参与学员
                    <button
                      onClick={async () => {
                        if (selectedExam) {
                          setIsLoadingExamDetails(true);
                          try {
                            // 清除考试相关的API缓存
                            clearRequestCache(`/exams/${selectedExam.id}/dashboard`);
                            clearRequestCache(`/exams/${selectedExam.id}/exempts`);
                            
                            // 重新获取最新数据
                            const dashboardData = await examApi.getExamDashboard(selectedExam.id);
                            
                            // 更新考试题目和已完成参与人员数据
                            setExamQuestions(dashboardData.exam_info.questions);
                            setExamParticipants(dashboardData.participants.completed_list);
                            
                            // 从后端获取免考用户列表
                            const exemptData = await examApi.getExemptUsers(selectedExam.id);
                            const exemptUsers = exemptData.exempts || [];
                            const exemptUserIdsSet = new Set(exemptUsers.map((e: any) => String(e.userId)));
                            
                            // 从待考列表中分离出免考学员
                            const pendingList = dashboardData.participants.pending_list || [];
                            const exemptList: any[] = [];
                            const actualPendingList: any[] = [];
                            
                            pendingList.forEach((p: any) => {
                              if (exemptUserIdsSet.has(String(p.userId))) {
                                const exemptInfo = exemptUsers.find((e: any) => String(e.userId) === String(p.userId));
                                exemptList.push({
                                  ...p,
                                  exemptDate: exemptInfo?.exemptDate || new Date().toISOString()
                                });
                              } else {
                                actualPendingList.push(p);
                              }
                            });
                            
                            setPendingParticipants(actualPendingList);
                            setExemptParticipants(exemptList);
                            
                            // 更新统计数据
                            if (dashboardData.statistics) {
                              setExamStatistics({
                                ...dashboardData.statistics,
                                totalParticipants: dashboardData.statistics.totalParticipants - exemptList.length,
                                exemptCount: exemptList.length
                              });
                            }
                          } catch (error) {
                            console.error('Failed to refresh exam data:', error);
                            alert('刷新数据失败，请稍后重试');
                          } finally {
                            setIsLoadingExamDetails(false);
                          }
                        }
                      }}
                      disabled={isLoadingExamDetails}
                      className={`ml-2 px-2 py-1 text-xs rounded flex items-center gap-1 transition-all ${isLoadingExamDetails ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                      title="刷新数据"
                    >
                      <i className={`fas fa-sync-alt ${isLoadingExamDetails ? 'fa-spin' : ''}`}></i>
                      刷新
                    </button>
                  </h4>

                  {/* Participant Tabs */}
                  <div className="mb-4" style={{ borderBottom: '1px solid rgba(196, 30, 58, 0.1)' }}>
                    <nav className="flex space-x-8" aria-label="Tabs">
                      <button
                        onClick={() => setParticipantTab('completed')}
                        className="py-3 px-1 border-b-2 font-medium text-sm transition-all"
                        style={{
                          borderColor: participantTab === 'completed' ? '#c41e3a' : 'transparent',
                          color: participantTab === 'completed' ? '#c41e3a' : '#8b6b6b'
                        }}
                        onMouseEnter={(e) => {
                          if (participantTab !== 'completed') {
                            e.currentTarget.style.color = '#5c4033';
                            e.currentTarget.style.borderColor = '#d4a5a5';
                          }
                        }}
                        onMouseLeave={(e) => {
                          if (participantTab !== 'completed') {
                            e.currentTarget.style.color = '#8b6b6b';
                            e.currentTarget.style.borderColor = 'transparent';
                          }
                        }}
                      >
                        已完成 ({examParticipants.length})
                      </button>
                      <button
                        onClick={() => setParticipantTab('pending')}
                        className="py-3 px-1 border-b-2 font-medium text-sm transition-all"
                        style={{
                          borderColor: participantTab === 'pending' ? '#c41e3a' : 'transparent',
                          color: participantTab === 'pending' ? '#c41e3a' : '#8b6b6b'
                        }}
                        onMouseEnter={(e) => {
                          if (participantTab !== 'pending') {
                            e.currentTarget.style.color = '#5c4033';
                            e.currentTarget.style.borderColor = '#d4a5a5';
                          }
                        }}
                        onMouseLeave={(e) => {
                          if (participantTab !== 'pending') {
                            e.currentTarget.style.color = '#8b6b6b';
                            e.currentTarget.style.borderColor = 'transparent';
                          }
                        }}
                      >
                        未参与 ({pendingParticipants.length})
                      </button>
                      <button
                        onClick={() => setParticipantTab('exempt')}
                        className="py-3 px-1 border-b-2 font-medium text-sm transition-all"
                        style={{
                          borderColor: participantTab === 'exempt' ? '#c41e3a' : 'transparent',
                          color: participantTab === 'exempt' ? '#c41e3a' : '#8b6b6b'
                        }}
                        onMouseEnter={(e) => {
                          if (participantTab !== 'exempt') {
                            e.currentTarget.style.color = '#5c4033';
                            e.currentTarget.style.borderColor = '#d4a5a5';
                          }
                        }}
                        onMouseLeave={(e) => {
                          if (participantTab !== 'exempt') {
                            e.currentTarget.style.color = '#8b6b6b';
                            e.currentTarget.style.borderColor = 'transparent';
                          }
                        }}
                      >
                        免考名单 ({exemptParticipants.length})
                      </button>
                    </nav>
                  </div>

                  {/* Participant Lists with unified scrollbar */}
                  <div className="max-h-[300px] overflow-y-auto">
                    {participantTab === 'completed' && (
                      /* Completed Participants */
                      examParticipants.length > 0 ? (
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs whitespace-nowrap">
                            <thead className="sticky top-0">
                              <tr className="bg-gray-100 text-gray-600">
                                <th className="px-2 py-1.5 text-left">学员</th>
                                <th className="px-2 py-1.5 text-left">部门</th>
                                <th className="px-2 py-1.5 text-left w-12">分数</th>
                                <th className="px-2 py-1.5 text-left w-16">状态</th>
                                <th className="px-2 py-1.5 text-left w-14">已用次数</th>
                                <th className="px-2 py-1.5 text-left">完成时间</th>
                                <th className="px-2 py-1.5 text-left w-16">操作</th>
                              </tr>
                            </thead>
                            <tbody>
                              {examParticipants.map((participant, index) => (
                                <tr key={participant.id} className="border-b border-gray-200">
                                  <td className="px-2 py-1.5">
                                    <div className="flex items-center gap-1.5">
                                      {participant.userAvatar ? (
                                        <img src={participant.userAvatar} className="w-5 h-5 rounded-full" alt="" />
                                      ) : (
                                        <div className="w-5 h-5 rounded-full bg-gray-200 flex items-center justify-center">
                                          <i className="fas fa-user text-gray-400 text-[10px]"></i>
                                        </div>
                                      )}
                                      <span className="truncate max-w-[80px]">{participant.userName}</span>
                                    </div>
                                  </td>
                                  <td className="px-2 py-1.5 truncate max-w-[80px]">{participant.userDepartment}</td>
                                  <td className="px-2 py-1.5">{participant.score !== null ? participant.score.toFixed(1) : '-'}</td>
                                  <td className="px-2 py-1.5">
                                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium whitespace-nowrap ${participant.passed ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                                      {participant.passed ? '已通过' : '未通过'}
                                    </span>
                                  </td>
                                  <td className="px-2 py-1.5">{participant.attemptsUsed}</td>
                                  <td className="px-2 py-1.5 text-[10px]">{participant.dateCompleted ? new Date(participant.dateCompleted).toLocaleString() : '-'}</td>
                                  <td className="px-2 py-1.5">
                                    <button
                                      onClick={async () => {
                                        if (window.confirm(`确定要重置${participant.userName}的考试次数吗？`)) {
                                          setIsResettingAttempt(true);
                                          try {
                                            // 1. 调用 API 重置考试次数
                                            await examApi.resetExamAttempts(selectedExam.id, participant.userId);

                                            // 2. 立即更新本地状态 - 先更新当前学员的 attemptsUsed 为 0，实现即时反馈
                                            setExamParticipants(prev =>
                                              prev.map(p =>
                                                p.userId === participant.userId
                                                  ? { ...p, attemptsUsed: 0, attemptNumber: 0 }
                                                  : p
                                              )
                                            );

                                            // 3. 重新获取最新数据以确保状态同步
                                            const dashboardData = await examApi.getExamDashboard(selectedExam.id);

                                            // 4. 更新已完成学员列表
                                            setExamParticipants(dashboardData.participants.completed_list);

                                            // 5. 从待考列表中过滤掉当前免考名单中的用户
                                            const exemptUserIds = new Set(exemptParticipants.map(p => p.userId));
                                            const filteredPending = dashboardData.participants.pending_list.filter(
                                              (p: any) => !exemptUserIds.has(p.userId)
                                            );
                                            setPendingParticipants(filteredPending);

                                            // 6. 更新统计数据时保留免考人数
                                            if (dashboardData.statistics) {
                                              setExamStatistics({
                                                ...dashboardData.statistics,
                                                exemptCount: exemptParticipants.length
                                              });
                                            }

                                            alert('考试次数重置成功');
                                          } catch (error) {
                                            console.error('Failed to reset exam attempts:', error);
                                            alert('重置考试次数失败，请重试。');
                                            // 出错时重新获取数据以恢复正确状态
                                            try {
                                              const dashboardData = await examApi.getExamDashboard(selectedExam.id);
                                              setExamParticipants(dashboardData.participants.completed_list);
                                            } catch (refreshError) {
                                              console.error('Failed to refresh data:', refreshError);
                                            }
                                          } finally {
                                            setIsResettingAttempt(false);
                                          }
                                        }
                                      }}
                                      disabled={isResettingAttempt}
                                      className={`px-1.5 py-0.5 text-[10px] rounded text-white whitespace-nowrap ${isResettingAttempt ? 'bg-gray-400 cursor-not-allowed' : ''}`}
                                      style={isResettingAttempt ? {} : { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
                                    >
                                      {isResettingAttempt ? '重置中...' : '重置次数'}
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
                    )}

                    {participantTab === 'pending' && (
                      /* Pending Participants */
                      pendingParticipants.length > 0 ? (
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs whitespace-nowrap">
                            <thead className="sticky top-0">
                              <tr className="bg-gray-100 text-gray-600">
                                <th className="px-2 py-1.5 text-left">学员</th>
                                <th className="px-2 py-1.5 text-left">部门</th>
                                <th className="px-2 py-1.5 text-left w-16">操作</th>
                              </tr>
                            </thead>
                            <tbody>
                              {pendingParticipants.map((participant, index) => (
                                <tr key={participant.userId} className="border-b border-gray-200">
                                  <td className="px-2 py-1.5">
                                    <div className="flex items-center gap-1.5">
                                      {participant.userAvatar ? (
                                        <img src={participant.userAvatar} className="w-5 h-5 rounded-full" alt="" />
                                      ) : (
                                        <div className="w-5 h-5 rounded-full bg-gray-200 flex items-center justify-center">
                                          <i className="fas fa-user text-gray-400 text-[10px]"></i>
                                        </div>
                                      )}
                                      <span className="truncate max-w-[80px]">{participant.userName}</span>
                                    </div>
                                  </td>
                                  <td className="px-2 py-1.5 truncate max-w-[80px]">{participant.userDepartment}</td>
                                  <td className="px-2 py-1.5">
                                    <button
                                      onClick={async () => {
                                        if (window.confirm(`确定要将${participant.userName}设为免考吗？`)) {
                                          setIsUpdatingExempt(true);
                                          try {
                                            // 调用后端 API 设置免考
                                            const currentSelectedExam = selectedExamRef.current;
                                            if (!currentSelectedExam || !currentSelectedExam.id) {
                                              alert('考试信息不存在，请重新打开考试详情');
                                              return;
                                            }
                                            await examApi.setExempt(currentSelectedExam.id, participant.userId);
                                            // 将学员从待考列表移到免考列表
                                            const updatedPending = pendingParticipants.filter(p => p.userId !== participant.userId);
                                            const exemptParticipant = {
                                              ...participant,
                                              exemptDate: new Date().toISOString()
                                            };
                                            setPendingParticipants(updatedPending);
                                            setExemptParticipants([...exemptParticipants, exemptParticipant]);
                                            // 更新统计数据 - 免考人员不计入统计
                                            if (examStatistics) {
                                              setExamStatistics({
                                                ...examStatistics,
                                                totalParticipants: Math.max(0, (examStatistics.totalParticipants || 0) - 1),
                                                exemptCount: (examStatistics.exemptCount || 0) + 1
                                              });
                                            }
                                            alert('已将该学员加入免考名单');
                                          } catch (error) {
                                            console.error('Failed to set exempt:', error);
                                            alert('设置免考失败，请重试');
                                          } finally {
                                            setIsUpdatingExempt(false);
                                          }
                                        }
                                      }}
                                      disabled={isUpdatingExempt}
                                      className={`px-1.5 py-0.5 text-[10px] rounded text-white whitespace-nowrap ${isUpdatingExempt ? 'bg-gray-400 cursor-not-allowed' : 'bg-yellow-500 hover:bg-yellow-600'}`}
                                    >
                                      {isUpdatingExempt ? '处理中...' : '设为免考'}
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="text-gray-500 text-center py-4">所有学员均已参与考试</p>
                      )
                    )}

                    {participantTab === 'exempt' && (
                      /* Exempt Participants */
                      exemptParticipants.length > 0 ? (
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs whitespace-nowrap">
                            <thead className="sticky top-0">
                              <tr className="bg-gray-100 text-gray-600">
                                <th className="px-2 py-1.5 text-left">学员</th>
                                <th className="px-2 py-1.5 text-left">部门</th>
                                <th className="px-2 py-1.5 text-left">免考时间</th>
                                <th className="px-2 py-1.5 text-left w-16">操作</th>
                              </tr>
                            </thead>
                            <tbody>
                              {exemptParticipants.map((participant, index) => (
                                <tr key={participant.userId} className="border-b border-gray-200">
                                  <td className="px-2 py-1.5">
                                    <div className="flex items-center gap-1.5">
                                      {participant.userAvatar ? (
                                        <img src={participant.userAvatar} className="w-5 h-5 rounded-full" alt="" />
                                      ) : (
                                        <div className="w-5 h-5 rounded-full bg-gray-200 flex items-center justify-center">
                                          <i className="fas fa-user text-gray-400 text-[10px]"></i>
                                        </div>
                                      )}
                                      <span className="truncate max-w-[80px]">{participant.userName}</span>
                                    </div>
                                  </td>
                                  <td className="px-2 py-1.5 truncate max-w-[80px]">{participant.userDepartment}</td>
                                  <td className="px-2 py-1.5 text-[10px]">{participant.exemptDate ? new Date(participant.exemptDate).toLocaleString() : '-'}</td>
                                  <td className="px-2 py-1.5">
                                    <button
                                      onClick={async () => {
                                        if (window.confirm(`确定要将${participant.userName}重新纳入考试范围吗？`)) {
                                          setIsUpdatingExempt(true);
                                          try {
                                            // 调用后端 API 取消免考
                                            const currentSelectedExam = selectedExamRef.current;
                                            if (!currentSelectedExam || !currentSelectedExam.id) {
                                              alert('考试信息不存在，请重新打开考试详情');
                                              return;
                                            }
                                            await examApi.removeExempt(currentSelectedExam.id, participant.userId);
                                            // 将学员从免考列表移回待考列表
                                            const updatedExempt = exemptParticipants.filter(p => p.userId !== participant.userId);
                                            const { exemptDate, ...pendingParticipant } = participant;
                                            setExemptParticipants(updatedExempt);
                                            setPendingParticipants([...pendingParticipants, pendingParticipant]);
                                            // 更新统计数据
                                            if (examStatistics) {
                                              setExamStatistics({
                                                ...examStatistics,
                                                totalParticipants: (examStatistics.totalParticipants || 0) + 1,
                                                exemptCount: Math.max(0, (examStatistics.exemptCount || 0) - 1)
                                              });
                                            }
                                            alert('已将该学员重新纳入考试范围');
                                          } catch (error) {
                                            console.error('Failed to remove exempt:', error);
                                            alert('取消免考失败，请重试');
                                          } finally {
                                            setIsUpdatingExempt(false);
                                          }
                                        }
                                      }}
                                      disabled={isUpdatingExempt}
                                      className={`px-1.5 py-0.5 text-[10px] rounded text-white whitespace-nowrap ${isUpdatingExempt ? 'bg-gray-400 cursor-not-allowed' : ''}`}
                                      style={isUpdatingExempt ? {} : { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
                                    >
                                      {isUpdatingExempt ? '处理中...' : '纳入考试'}
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="text-gray-500 text-center py-4">暂无免考学员</p>
                      )
                    )}
                  </div>
                </div>

                {/* Exam Questions */}
                <div className="p-6">
                  <h4 className="font-medium mb-4 flex items-center gap-2" style={{ color: '#2d1810' }}>
                    <div className="w-1 h-4 rounded-full" style={{ background: 'linear-gradient(180deg, #c41e3a 0%, #e85d75 100%)' }}></div>
                    考试题目
                  </h4>
                  {examQuestions.length > 0 ? (
                    <div className="space-y-4">
                      {examQuestions.map((question, index) => (
                        <div key={question.id} className="p-4 rounded-xl border transition-all" style={{ backgroundColor: '#fdf8f8', borderColor: 'rgba(196, 30, 58, 0.1)' }}>
                          <div className="flex items-start">
                            <span className="rounded-full w-6 h-6 flex items-center justify-center text-sm font-medium mr-3 flex-shrink-0" style={{ backgroundColor: 'rgba(196, 30, 58, 0.1)', color: '#c41e3a' }}>
                              {index + 1}
                            </span>
                            <div className="flex-1">
                              <div className="mb-2">
                                {question.type === 'single_choice' && (
                                  <span className="inline-block px-2 py-0.5 rounded text-xs mr-2 mb-2" style={{ backgroundColor: 'rgba(196, 30, 58, 0.1)', color: '#c41e3a' }}>单选题</span>
                                )}
                                {question.type === 'multiple_choice' && (
                                  <span className="inline-block px-2 py-0.5 rounded text-xs mr-2 mb-2" style={{ backgroundColor: 'rgba(59, 130, 246, 0.1)', color: '#2563eb' }}>多选题</span>
                                )}
                                {question.type === 'true_false' && (
                                  <span className="inline-block px-2 py-0.5 rounded text-xs mr-2 mb-2" style={{ backgroundColor: 'rgba(245, 158, 11, 0.1)', color: '#b45309' }}>判断题</span>
                                )}
                                {(question.type === 'fill_in_the_blank_single' || question.type === 'fill_in_the_blank_multi') && (
                                  <span className="inline-block px-2 py-0.5 rounded text-xs mr-2 mb-2" style={{ backgroundColor: 'rgba(139, 92, 246, 0.1)', color: '#7c3aed' }}>填空题</span>
                                )}
                                <p className="text-sm font-medium" style={{ color: '#2d1810' }}>{question.text}</p>
                              </div>

                              {/* 选项 */}
                              {question.options && question.options.length > 0 && (
                                <div className="mt-2 space-y-1 mb-3">
                                  {(() => {
                                    let correctAnswers: string[] = [];
                                    if (question.type === 'multiple_choice' && question.correctAnswer) {
                                      try {
                                        const parsed = JSON.parse(question.correctAnswer);
                                        if (Array.isArray(parsed)) correctAnswers = parsed;
                                      } catch {
                                        if (question.correctAnswer.includes(',')) {
                                          correctAnswers = question.correctAnswer.split(',').map((s: string) => s.trim());
                                        } else {
                                          correctAnswers = [question.correctAnswer];
                                        }
                                      }
                                    } else {
                                      correctAnswers = [question.correctAnswer];
                                    }
                                    return question.options.map((option: any, optIndex: number) => {
                                      const optionId = String.fromCharCode(65 + optIndex);
                                      const optionText = option;
                                      const isCorrect = correctAnswers.includes(optionText);

                                      return (
                                        <div key={optIndex} className="text-xs" style={{ color: isCorrect ? '#16a34a' : '#5c4033' }}>
                                          <span className="font-medium">{optionId.toUpperCase()}.</span> {optionText}
                                          {isCorrect && (
                                            <span className="inline-block px-1.5 py-0.5 rounded text-xs ml-2" style={{ backgroundColor: 'rgba(22, 163, 74, 0.1)', color: '#16a34a' }}>正确答案</span>
                                          )}
                                        </div>
                                      );
                                    });
                                  })()}
                                </div>
                              )}

                              {/* 判断题答案 */}
                              {question.type === 'true_false' && (!question.options || question.options.length === 0) && (
                                <div className="mt-2 mb-3">
                                  <div className="text-xs font-medium" style={{ color: '#16a34a' }}>
                                    正确答案: {question.correctAnswer === 'true' ? '正确' : '错误'}
                                  </div>
                                </div>
                              )}

                              {/* 单空填空题答案 */}
                              {question.type === 'fill_in_the_blank_single' && (!question.options || question.options.length === 0) && (
                                <div className="mt-2 mb-3">
                                  <div className="text-xs font-medium" style={{ color: '#16a34a' }}>
                                    正确答案: {question.correctAnswer}
                                  </div>
                                </div>
                              )}

                              {/* 多空填空题答案 */}
                              {question.type === 'fill_in_the_blank_multi' && (!question.options || question.options.length === 0) && (
                                <div className="mt-2 mb-3 space-y-1">
                                  {(() => {
                                    try {
                                      const parsed = JSON.parse(question.correctAnswer);
                                      if (Array.isArray(parsed)) {
                                        return parsed.map((ans: string, idx: number) => (
                                          <div key={idx} className="text-xs font-medium" style={{ color: '#16a34a' }}>
                                            第{idx + 1}空：{ans}
                                          </div>
                                        ));
                                      }
                                    } catch {}
                                    return (
                                      <div className="text-xs font-medium" style={{ color: '#16a34a' }}>
                                        正确答案: {question.correctAnswer}
                                      </div>
                                    );
                                  })()}
                                </div>
                              )}

                              {/* 解析 - 可折叠 */}
                              <div className="mt-3 pt-3" style={{ borderTop: '1px solid rgba(196, 30, 58, 0.1)' }}>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setAnalysisExpandedState(prev => ({
                                      ...prev,
                                      [question.id]: !prev[question.id]
                                    }));
                                  }}
                                  className="flex items-center justify-between w-full text-left mb-2 text-sm font-medium transition-all"
                                  style={{ color: '#5c4033' }}
                                  onMouseEnter={(e) => {
                                    e.currentTarget.style.color = '#c41e3a';
                                  }}
                                  onMouseLeave={(e) => {
                                    e.currentTarget.style.color = '#5c4033';
                                  }}
                                >
                                  <span className="flex items-center">
                                    <i className="fas fa-book-open mr-2" style={{ color: '#c41e3a' }}></i>
                                    解析
                                  </span>
                                  <i className={`fas fa-chevron-${analysisExpandedState[question.id] ? 'up' : 'down'} transition-transform duration-200`} style={{ color: '#8b6b6b' }}></i>
                                </button>
                                <div
                                  className={`overflow-hidden transition-all duration-300 ease-in-out ${analysisExpandedState[question.id] ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'}`}
                                >
                                  <div className="rounded-lg p-3 text-sm leading-relaxed whitespace-pre-line overflow-y-auto max-h-96" style={{ backgroundColor: 'white', border: '1px solid rgba(196, 30, 58, 0.1)', color: '#5c4033' }}>
                                    {question.analysis ? (
                                      <>
                                        <div className="rounded px-2 py-1 mb-2 text-xs font-medium" style={{ backgroundColor: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>
                                          <i className="fas fa-info-circle mr-1"></i>
                                          AI解析仅供参考
                                        </div>
                                        {question.analysis}
                                      </>
                                    ) : (
                                      <div className="text-center py-4" style={{ color: '#8b6b6b' }}>
                                        <i className="fas fa-inbox mr-2"></i>
                                        暂无解析
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>

                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-8 rounded-xl" style={{ backgroundColor: '#fdf8f8', border: '1px dashed rgba(196, 30, 58, 0.2)' }}>
                      <i className="fas fa-clipboard-list text-3xl mb-2" style={{ color: '#d4a5a5' }}></i>
                      <p style={{ color: '#8b6b6b' }}>该考试暂无题目</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      
      {/* AI Exam Analysis Report Modal */}
      <ExamAnalysisReportManager
        isOpen={showExamAnalysisModal}
        onClose={() => setShowExamAnalysisModal(false)}
      />
      
      {/* Create Exam Modal */}
      {showCreateExamModal && (
        <div className="fixed inset-0 flex items-center justify-center z-50 animate-fade-in" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="bg-white rounded-lg w-full max-w-lg overflow-hidden max-h-[90vh] flex flex-col" style={{ boxShadow: '0 24px 64px rgba(196, 30, 58, 0.15)' }}>
            <div className="px-6 py-4 flex justify-between items-center" style={{ borderBottom: '1px solid rgba(196, 30, 58, 0.1)', background: 'linear-gradient(135deg, #fdf8f8 0%, #f5eded 100%)' }}>
              <h3 className="font-semibold" style={{ color: '#2d1810' }}>发布新考试</h3>
              <button onClick={() => setShowCreateExamModal(false)} className="transition-colors hover:opacity-70" style={{ color: '#c41e3a' }}>
                <i className="fas fa-times"></i>
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1" style={{ background: 'linear-gradient(135deg, #fdf8f8 0%, #ffffff 100%)' }}>
              {createExamError && (
                <div className="mb-4 p-3 rounded-md text-sm" style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a', border: '1px solid rgba(196, 30, 58, 0.2)' }}>
                  {createExamError}
                </div>
              )}

              <div className="space-y-5">
                {/* Exam Title */}
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: '#2d1810' }}>考试名称</label>
                  <input
                    type="text"
                    value={newExamData.title}
                    onChange={(e) => setNewExamData({...newExamData, title: e.target.value})}
                    placeholder="请输入考试名称"
                    className="w-full px-3 py-2 border rounded-md outline-none transition-colors"
                    style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                    onFocus={(e) => e.target.style.borderColor = '#c41e3a'}
                    onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'}
                    required
                  />
                </div>

                {/* Course Association */}
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: '#2d1810' }}>关联课程</label>
                  <select
                    value={newExamData.courseId || ''}
                    onChange={(e) => setNewExamData({...newExamData, courseId: e.target.value || null})}
                    className="w-full px-3 py-2 border rounded-md outline-none transition-colors"
                    style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                  >
                    <option value="">无关联课程</option>
                    {courses.map(course => (
                      <option key={course.id} value={course.id}>{course.title}</option>
                    ))}
                  </select>
                </div>

                {/* Question Bank Association */}
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: '#2d1810' }}>关联题库</label>
                  <select
                    value={newExamData.questionBankId || ''}
                    onChange={(e) => setNewExamData({...newExamData, questionBankId: e.target.value || null})}
                    className="w-full px-3 py-2 border rounded-md outline-none transition-colors"
                    style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                  >
                    <option value="">无关联题库</option>
                    {examQuestionBanks.map(bank => (
                      <option key={bank.id} value={bank.id}>{bank.name}</option>
                    ))}
                  </select>
                </div>

                {/* Exam Duration */}
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: '#2d1810' }}>考试时长（分钟）</label>
                  <input
                    type="number"
                    value={newExamData.durationMinutes}
                    onChange={(e) => setNewExamData({...newExamData, durationMinutes: parseInt(e.target.value) || 30})}
                    min="5"
                    max="300"
                    className="w-full px-3 py-2 border rounded-md outline-none transition-colors"
                    style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                    onFocus={(e) => e.target.style.borderColor = '#c41e3a'}
                    onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'}
                  />
                </div>

                {/* Allowed Attempts */}
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: '#2d1810' }}>允许尝试次数</label>
                  <input
                    type="number"
                    value={newExamData.allowedAttempts}
                    onChange={(e) => setNewExamData({...newExamData, allowedAttempts: parseInt(e.target.value) || 3})}
                    min="1"
                    max="10"
                    className="w-full px-3 py-2 border rounded-md outline-none transition-colors"
                    style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                    onFocus={(e) => e.target.style.borderColor = '#c41e3a'}
                    onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'}
                  />
                </div>

                {/* Passing Score */}
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: '#2d1810' }}>及格分数</label>
                  <input
                    type="number"
                    value={newExamData.passingScore}
                    onChange={(e) => setNewExamData({...newExamData, passingScore: parseFloat(e.target.value) || 60})}
                    min="0"
                    max="100"
                    className="w-full px-3 py-2 border rounded-md outline-none transition-colors"
                    style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                    onFocus={(e) => e.target.style.borderColor = '#c41e3a'}
                    onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'}
                  />
                </div>

                {/* Deadline */}
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: '#2d1810' }}>截止日期</label>
                  <input
                    type="datetime-local"
                    value={newExamData.deadline}
                    onChange={(e) => setNewExamData({...newExamData, deadline: e.target.value})}
                    className="w-full px-3 py-2 border rounded-md outline-none transition-colors"
                    style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                    onFocus={(e) => e.target.style.borderColor = '#c41e3a'}
                    onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'}
                    required
                  />
                </div>

                {/* Require Course Completion (only when course is associated) */}
                {newExamData.courseId && (
                  <div>
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id="requireCourseCompletion"
                        checked={newExamData.requireCourseCompletion}
                        onChange={(e) => setNewExamData({...newExamData, requireCourseCompletion: e.target.checked})}
                        className="w-4 h-4 rounded"
                        style={{ accentColor: '#c41e3a' }}
                      />
                      <label htmlFor="requireCourseCompletion" className="text-sm" style={{ color: '#2d1810' }}>
                        要求完成课程学习才能参加考试
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-4 flex justify-end gap-3" style={{ background: 'rgba(253, 248, 248, 0.5)', borderTop: '1px solid rgba(196, 30, 58, 0.1)' }}>
              <button
                onClick={() => setShowCreateExamModal(false)}
                className="px-6 py-2 rounded-md text-sm font-medium transition-all hover:-translate-y-0.5"
                style={{ border: '1px solid rgba(196, 30, 58, 0.2)', color: '#2d1810', background: 'white' }}
              >
                取消
              </button>
              <button 
                onClick={async () => {
                  if (!newExamData.title || !newExamData.deadline) {
                    setCreateExamError('请填写考试名称和截止日期');
                    return;
                  }
                  
                  setCreatingExam(true);
                  setCreateExamError(null);
                  
                  try {
                    // Create the exam with status 'draft' (no questions yet)
                    const result = await examApi.createExam({
                      ...newExamData,
                      status: 'draft' // Explicitly set status to draft when creating without questions
                    });
                    const examId = result.exam.id;
                    
                    // Set current exam id and show config modal
                    setCurrentExamId(examId);
                    setShowExamConfigModal(true);
                    setShowCreateExamModal(false);
                    
                    // Reset form data
                    setNewExamData({
                      title: '',
                      courseId: null,
                      questionBankId: null,
                      durationMinutes: 30,
                      allowedAttempts: 3,
                      passingScore: 60,
                      deadline: formatDateForInput(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)), // 7 days from now
                      requireCourseCompletion: false
                    });
                    
                    // Don't refresh exams list yet, wait until questions are added
                  } catch (error: any) {
                    console.error('Failed to create exam:', error);
                    setCreateExamError(error.message || '创建考试失败，请重试。');
                  } finally {
                    setCreatingExam(false);
                  }
                }}
                disabled={creatingExam}
                className="px-6 py-2 rounded-md text-sm font-medium transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed"
                style={creatingExam 
                  ? { background: '#e5e7eb', color: '#9ca3af' }
                  : { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white', boxShadow: '0 4px 12px rgba(196, 30, 58, 0.3)' }
                }
              >
                {creatingExam ? '创建中...' : '创建考试'}
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* Exam Question Configuration Modal */}
      {showExamConfigModal && currentExamId && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 animate-fade-in">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h3 className="font-semibold text-gray-800">考试题目配置</h3>
              <button onClick={() => setShowExamConfigModal(false)} className="text-gray-400 hover:text-gray-600">
                <i className="fas fa-times"></i>
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1">
              {/* AI Generation Config */}
              <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 mb-6">
                   <div className="flex justify-between items-center mb-4">
                      <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                         <i className="fas fa-magic text-purple-500"></i> AI 智能出题
                      </h3>
                      <button 
                          onClick={handleGenerateQuestions}
                          disabled={isGeneratingQuestions}
                          className="px-6 py-2 bg-gradient-to-r from-indigo-500 to-purple-500 text-white rounded-lg shadow-md hover:shadow-lg transition-all flex items-center gap-2 text-sm font-medium disabled:opacity-70"
                      >
                          {isGeneratingQuestions ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="fas fa-bolt"></i>}
                          生成题目
                      </button>
                   </div>
                   <div className="grid grid-cols-5 gap-4">
                       <div>
                          <label className="block text-xs font-bold text-gray-500 mb-1">单选题数量</label>
                          <input type="number" min="0" value={countChoice} onChange={e => setCountChoice(Number(e.target.value))} className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-purple-400" disabled={isGeneratingQuestions} />
                       </div>
                       <div>
                          <label className="block text-xs font-bold text-gray-500 mb-1">多选题数量</label>
                          <input type="number" min="0" value={countMultipleChoice} onChange={e => setCountMultipleChoice(Number(e.target.value))} className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-purple-400" disabled={isGeneratingQuestions} />
                       </div>
                       <div>
                          <label className="block text-xs font-bold text-gray-500 mb-1">判断题数量</label>
                          <input type="number" min="0" value={countTrueFalse} onChange={e => setCountTrueFalse(Number(e.target.value))} className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-purple-400" disabled={isGeneratingQuestions} />
                       </div>
                       <div>
                          <label className="block text-xs font-bold text-gray-500 mb-1">单空填空题数量</label>
                          <input type="number" min="0" value={countFillInBlank} onChange={e => setCountFillInBlank(Number(e.target.value))} className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-purple-400" disabled={isGeneratingQuestions} />
                       </div>
                       <div>
                          <label className="block text-xs font-bold text-gray-500 mb-1">多空填空题数量</label>
                          <input type="number" min="0" value={countFillInBlankMulti} onChange={e => setCountFillInBlankMulti(Number(e.target.value))} className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-purple-400" disabled={isGeneratingQuestions} />
                       </div>
                   </div>
                   
                   {/* Generation Progress */}
                   {isGeneratingQuestions && (
                     <div className="mt-4">
                       <div className="flex justify-between items-center mb-1">
                         <span className="text-sm text-gray-500">{generationStepMessage || '准备中...'}</span>
                         <span className="text-sm font-medium text-purple-600">{generationProgress}%</span>
                       </div>
                       <div className="w-full bg-gray-200 rounded-full h-2.5">
                         <div className="bg-gradient-to-r from-indigo-500 to-purple-500 h-2.5 rounded-full transition-all duration-500" style={{ width: `${generationProgress}%` }}></div>
                       </div>
                       <div className="mt-2 flex justify-center">
                         <button 
                           onClick={handleCancelGeneration}
                           disabled={isCancelling}
                           className="text-sm text-red-500 hover:text-red-700 transition-colors"
                         >
                           {isCancelling ? '取消中...' : '取消生成'}
                         </button>
                       </div>
                     </div>
                   )}
              </div>
              
              {/* Extract Questions from Bank Config */}
              <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 mb-6">
                   <div className="flex justify-between items-center mb-4">
                      <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                         <i className="fas fa-book-open text-blue-500"></i> 从题库抽取题目
                      </h3>
                      <button 
                          onClick={handleExtractQuestionsFromBank}
                          disabled={isExtractingQuestions || !currentExamId}
                          className="px-6 py-2 bg-gradient-to-r from-blue-500 to-cyan-500 text-white rounded-lg shadow-md hover:shadow-lg transition-all flex items-center gap-2 text-sm font-medium disabled:opacity-70"
                      >
                          {isExtractingQuestions ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="fas fa-download"></i>}
                          抽取题目
                      </button>
                   </div>
                   <div className="grid grid-cols-5 gap-4">
                       <div>
                          <label className="block text-xs font-bold text-gray-500 mb-1">单选题 (题库: {currentBankStats.single})</label>
                          <input type="number" min="0" value={countExtractChoice} onChange={e => setCountExtractChoice(Number(e.target.value))} className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-blue-400" disabled={isExtractingQuestions} />
                       </div>
                       <div>
                          <label className="block text-xs font-bold text-gray-500 mb-1">多选题 (题库: {currentBankStats.multiple})</label>
                          <input type="number" min="0" value={countExtractMultipleChoice} onChange={e => setCountExtractMultipleChoice(Number(e.target.value))} className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-blue-400" disabled={isExtractingQuestions} />
                       </div>
                       <div>
                          <label className="block text-xs font-bold text-gray-500 mb-1">判断题 (题库: {currentBankStats.judgment})</label>
                          <input type="number" min="0" value={countExtractTrueFalse} onChange={e => setCountExtractTrueFalse(Number(e.target.value))} className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-blue-400" disabled={isExtractingQuestions} />
                       </div>
                       <div>
                          <label className="block text-xs font-bold text-gray-500 mb-1">单空填空 (题库: {currentBankStats.fill})</label>
                          <input type="number" min="0" value={countExtractFillInBlank} onChange={e => setCountExtractFillInBlank(Number(e.target.value))} className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-blue-400" disabled={isExtractingQuestions} />
                       </div>
                       <div>
                          <label className="block text-xs font-bold text-gray-500 mb-1">多空填空 (题库: {currentBankStats.fill_multi})</label>
                          <input type="number" min="0" value={countExtractFillInBlankMulti} onChange={e => setCountExtractFillInBlankMulti(Number(e.target.value))} className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-blue-400" disabled={isExtractingQuestions} />
                       </div>
                   </div>
                    
                   {/* Extraction Progress */}
                   {isExtractingQuestions && (
                     <div className="mt-4">
                       <div className="flex justify-between items-center mb-1">
                         <span className="text-sm text-gray-500">抽取进度</span>
                         <span className="text-sm font-medium text-blue-600">{extractionProgress}%</span>
                       </div>
                       <div className="w-full bg-gray-200 rounded-full h-2.5">
                         <div className="bg-gradient-to-r from-blue-500 to-cyan-500 h-2.5 rounded-full transition-all duration-300" style={{ width: `${extractionProgress}%` }}></div>
                       </div>
                       <div className="mt-2 flex justify-center">
                         <button 
                           onClick={handleCancelExtraction}
                           disabled={isCancellingExtraction}
                           className="text-sm text-red-500 hover:text-red-700 transition-colors"
                         >
                           {isCancellingExtraction ? '取消中...' : '取消抽取'}
                         </button>
                       </div>
                     </div>
                   )}
              </div>
              
              {/* Questions List */}
              <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
                  <div className="flex justify-between items-center mb-6">
                      <div>
                          <h3 className="text-lg font-bold text-gray-800">题目列表</h3>
                          <p className="text-sm text-gray-500">总计 {examQuestions.length} 题</p>
                      </div>
                      <button 
                          onClick={addEmptyQuestion}
                          className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium transition-colors"
                      >
                          <i className="fas fa-plus mr-1"></i> 手动添加
                      </button>
                  </div>

                  {examQuestions.length === 0 ? (
                      <div className="bg-gray-50 rounded-xl border border-dashed border-gray-300 p-12 text-center text-gray-400">
                          <i className="fas fa-clipboard-list text-4xl mb-3 opacity-50"></i>
                          <p>暂无题目，请点击“AI 智能生成”或手动添加</p>
                      </div>
                  ) : (
                      <div className="space-y-6">
                          {examQuestions.map((q, index) => (
                              <div key={q.id} className="bg-gray-50 rounded-xl p-6 border border-gray-200 relative group">
                                  <button 
                                      onClick={() => removeQuestion(q.id)}
                                      className="absolute top-4 right-4 text-gray-300 hover:text-red-500 transition-colors"
                                  >
                                      <i className="fas fa-trash-alt"></i>
                                  </button>
                                  
                                  <div className="flex gap-4">
                                      <span className="font-bold text-gray-400 text-lg">Q{index + 1}</span>
                                      <div className="flex-1 space-y-4">
                                          {/* Question Type Selector */}
                                          <div className="flex items-center gap-2 mb-2">
                                              <select 
                                                  value={q.type}
                                                  onChange={(e) => updateQuestion(q.id, 'type', e.target.value as Question['type'])}
                                                  className="text-xs bg-white border border-gray-300 rounded px-2 py-1 text-gray-600 outline-none"
                                              >
                                                  <option value="single_choice">单选题</option>
                                                  <option value="multiple_choice">多选题</option>
                                                  <option value="true_false">判断题</option>
                                                  <option value="fill_in_the_blank_single">填空题（单个空）</option>
                                                  <option value="fill_in_the_blank_multi">多空填空题</option>
                                              </select>
                                              <span className="text-xs text-red-400 ml-2">* 请务必设置正确答案</span>
                                          </div>

                                          {/* Question Text */}
                                          <input
                                              value={q.text}
                                              onChange={(e) => updateQuestion(q.id, 'text', e.target.value)}
                                              placeholder={q.type === 'fill_in_the_blank_single' || q.type === 'fill_in_the_blank_multi' ? "请输入题目，使用四个下划线 ____ 代表填空位置" : "请输入题目内容..."}
                                              className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                                          />

                                          {/* Options for Single Choice and True/False */}
                                          {(q.type === 'single_choice' || q.type === 'true_false') && (
                                              <div className="space-y-3">
                                                  <label className="block text-sm font-medium text-gray-700">选项</label>
                                                  {q.options.map((opt, optIndex) => (
                                                      <div key={optIndex} className="flex items-center gap-3">
                                                          <div className="flex items-center gap-2">
                                                              <input
                                                                  type="radio"
                                                                  name={`question-${q.id}-answer`}
                                                                  checked={q.correctAnswer === opt}
                                                                  onChange={() => updateQuestion(q.id, 'correctAnswer', opt)}
                                                                  className="text-purple-500 focus:ring-purple-500"
                                                              />
                                                              <input
                                                                  value={opt}
                                                                  onChange={(e) => {
                                                                      const newOptions = [...q.options];
                                                                      newOptions[optIndex] = e.target.value;
                                                                      updateQuestion(q.id, 'options', newOptions);
                                                                  }}
                                                                  className="w-full border border-gray-200 rounded-lg p-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                                                                  placeholder={`选项 ${optIndex + 1}`}
                                                              />
                                                          </div>
                                                      </div>
                                                  ))}
                                              </div>
                                          )}

                                          {/* Options for Multiple Choice */}
                                          {q.type === 'multiple_choice' && (
                                              <div className="space-y-3">
                                                  <label className="block text-sm font-medium text-gray-700">选项（可勾选多个正确答案）</label>
                                                  {q.options.map((opt, optIndex) => {
                                                    let selectedOpts: string[] = [];
                                                    try { selectedOpts = JSON.parse(q.correctAnswer || '[]'); } catch {}
                                                    if (!Array.isArray(selectedOpts)) selectedOpts = [];
                                                    return (
                                                      <div key={optIndex} className="flex items-center gap-3">
                                                        <div className="flex items-center gap-2">
                                                          <input
                                                            type="checkbox"
                                                            checked={selectedOpts.includes(opt)}
                                                            onChange={() => {
                                                              const newSelected = selectedOpts.includes(opt)
                                                                ? selectedOpts.filter(v => v !== opt)
                                                                : [...selectedOpts, opt];
                                                              updateQuestion(q.id, 'correctAnswer', JSON.stringify(newSelected));
                                                            }}
                                                            className="text-purple-500 focus:ring-purple-500"
                                                          />
                                                          <input
                                                            value={opt}
                                                            onChange={(e) => {
                                                              const newOptions = [...q.options];
                                                              newOptions[optIndex] = e.target.value;
                                                              updateQuestion(q.id, 'options', newOptions);
                                                            }}
                                                            className="w-full border border-gray-200 rounded-lg p-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                                                            placeholder={`选项 ${optIndex + 1}`}
                                                          />
                                                        </div>
                                                      </div>
                                                    );
                                                  })}
                                              </div>
                                          )}

                                          {/* Fill in the Blank Single Answer */}
                                          {q.type === 'fill_in_the_blank_single' && (
                                              <div>
                                                  <label className="block text-sm font-medium text-gray-700 mb-2">正确答案</label>
                                                  <input
                                                      value={q.correctAnswer}
                                                      onChange={(e) => updateQuestion(q.id, 'correctAnswer', e.target.value)}
                                                      placeholder="请输入正确答案"
                                                      className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                                                  />
                                              </div>
                                          )}

                                          {/* Fill in the Blank Multi Answer */}
                                          {q.type === 'fill_in_the_blank_multi' && (() => {
                                              const blankCount = countBlanks(q.text) || 2;
                                              let answers: string[] = [];
                                              try { answers = JSON.parse(q.correctAnswer || '[]'); } catch {}
                                              if (!Array.isArray(answers)) answers = [];
                                              return (
                                                <div className="space-y-3">
                                                  <label className="block text-sm font-medium text-gray-700">各空答案</label>
                                                  {Array.from({ length: blankCount }).map((_, idx) => (
                                                    <input
                                                      key={idx}
                                                      value={answers[idx] || ''}
                                                      onChange={(e) => {
                                                        const newAnswers = [...answers];
                                                        newAnswers[idx] = e.target.value;
                                                        updateQuestion(q.id, 'correctAnswer', JSON.stringify(newAnswers));
                                                      }}
                                                      placeholder={`第 ${idx + 1} 空答案`}
                                                      className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 mb-2"
                                                    />
                                                  ))}
                                                </div>
                                              );
                                          })()}
                                          
                                          {/* Question Analysis */}
                                          <div>
                                              <label className="block text-sm font-medium text-gray-700 mb-2">解析</label>
                                              <textarea 
                                                  value={q.analysis || ''}
                                                  onChange={(e) => updateQuestion(q.id, 'analysis', e.target.value)}
                                                  placeholder="请输入题目解析（可选）"
                                                  className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 min-h-[100px] resize-vertical"
                                                  rows={3}
                                              />
                                          </div>
                                      </div>
                                  </div>
                              </div>
                          ))}
                      </div>
                  )}
              </div>
            </div>
            
            <div className="px-6 py-4 bg-gray-50 flex justify-end gap-3 border-t border-gray-100">
              <button 
                onClick={() => setShowExamConfigModal(false)}
                className="px-6 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-100 text-sm font-medium transition-all"
              >
                取消
              </button>
              <button
                onClick={saveExamQuestions}
                disabled={examQuestions.length === 0}
                className={`px-6 py-2 rounded-md text-white text-sm font-medium transition-all ${examQuestions.length === 0 ? 'bg-gray-400 cursor-not-allowed' : ''}`}
                style={examQuestions.length === 0 ? {} : { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
              >
                发布考试
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* Create Question Bank Modal */}
      {showQuestionBankModal && (
        <div className="fixed inset-0 flex items-center justify-center z-50" style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-md shadow-xl overflow-hidden" style={{ background: 'white', borderRadius: '12px' }}>
            {/* Header with gradient accent */}
            <div className="relative px-6 py-5" style={{ background: 'linear-gradient(135deg, #fdf2f2 0%, #f8e8e8 100%)', borderBottom: '1px solid rgba(196, 30, 58, 0.1)' }}>
              <div className="absolute top-0 left-0 w-1 h-full" style={{ background: 'linear-gradient(180deg, #c41e3a 0%, #e85d75 100%)' }}></div>
              <div className="flex justify-between items-center">
                <h3 className="text-lg font-semibold" style={{ fontFamily: 'Playfair Display, Noto Sans SC, serif', color: '#2d1810' }}>创建题库</h3>
                <button
                  onClick={() => {
                    setShowQuestionBankModal(false);
                    setSelectedCourseForBank(null);
                  }}
                  className="w-8 h-8 rounded-full flex items-center justify-center transition-all"
                  style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#8b6b6b' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'rgba(196, 30, 58, 0.15)';
                    e.currentTarget.style.color = '#c41e3a';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'rgba(196, 30, 58, 0.08)';
                    e.currentTarget.style.color = '#8b6b6b';
                  }}
                >
                  <i className="fas fa-times"></i>
                </button>
              </div>
              <p className="text-sm mt-1" style={{ color: '#8b6b6b' }}>选择要关联的课程创建题库</p>
            </div>
            
            <div className="p-6 space-y-5">
              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: '#5c4033' }}>选择关联课程</label>
                <select
                  value={selectedCourseForBank || ''}
                  onChange={(e) => setSelectedCourseForBank(e.target.value)}
                  className="w-full px-4 py-3 text-sm transition-all outline-none"
                  style={{ 
                    background: '#fdf8f8', 
                    border: '2px solid transparent', 
                    borderRadius: '12px',
                    color: '#2d1810'
                  }}
                  onFocus={(e) => {
                    e.currentTarget.style.borderColor = '#e85d75';
                    e.currentTarget.style.background = 'white';
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.borderColor = 'transparent';
                    e.currentTarget.style.background = '#fdf8f8';
                  }}
                >
                  <option value="">请选择课程</option>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.title}
                    </option>
                  ))}
                </select>
              </div>
              
              <div className="flex justify-end gap-3 pt-4" style={{ borderTop: '1px solid rgba(196, 30, 58, 0.08)' }}>
                <button
                  onClick={() => {
                    setShowQuestionBankModal(false);
                    setSelectedCourseForBank(null);
                  }}
                  className="px-5 py-2.5 rounded-xl text-sm font-medium transition-all"
                  style={{ background: '#f5eded', color: '#5c4033' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = '#e8d5d5';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = '#f5eded';
                  }}
                >
                  取消
                </button>
                <button
                  onClick={async () => {
                    if (!selectedCourseForBank) return;
                    try {
                      const newBank = await questionBankApi.createQuestionBank({ courseId: selectedCourseForBank });
                      
                      if (newBank) {
                        setQuestionBanks(prev => [...prev, {
                          ...newBank,
                          questionCount: 0,
                          singleChoiceCount: 0,
                          trueFalseCount: 0,
                          fillInBlankCount: 0,
                          questionStats: { single: 0, multiple: 0, judgment: 0, fill: 0, fill_multi: 0, total: 0 }
                        }]);
                      }
                      
                      setShowQuestionBankModal(false);
                      setSelectedCourseForBank(null);
                      
                      const data = await questionBankApi.getAllQuestionBanks({}, 1, 50, true);
                      setQuestionBanks(Array.isArray(data) ? data : (data.questionBanks || []));
                      
                      alert('题库创建成功！');
                    } catch (error) {
                      console.error('Failed to create question bank:', error);
                      alert('创建题库失败，请重试。');
                    }
                  }}
                  className="px-5 py-2.5 rounded-xl text-sm font-medium transition-all hover:-translate-y-0.5"
                  style={{ 
                    background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', 
                    color: 'white',
                    boxShadow: '0 4px 12px rgba(196, 30, 58, 0.3)'
                  }}
                >
                  确认创建
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      
      {/* Delete Question Bank Modal */}
      {showDeleteBankModal && bankToDelete && (
        <div className="fixed inset-0 flex items-center justify-center z-50" style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-md shadow-xl overflow-hidden" style={{ background: 'white', borderRadius: '12px' }}>
            {/* Header */}
            <div className="relative px-6 py-5" style={{ background: 'linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)', borderBottom: '1px solid rgba(239, 68, 68, 0.1)' }}>
              <div className="absolute top-0 left-0 w-1 h-full" style={{ background: 'linear-gradient(180deg, #ef4444 0%, #f87171 100%)' }}></div>
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: 'rgba(239, 68, 68, 0.1)' }}>
                    <i className="fas fa-exclamation-triangle" style={{ color: '#ef4444' }}></i>
                  </div>
                  <h3 className="text-lg font-semibold" style={{ fontFamily: 'Playfair Display, Noto Sans SC, serif', color: '#2d1810' }}>删除题库</h3>
                </div>
                <button
                  onClick={() => {
                    setShowDeleteBankModal(false);
                    setBankToDelete(null);
                  }}
                  className="w-8 h-8 rounded-full flex items-center justify-center transition-all"
                  style={{ background: 'rgba(0,0,0,0.05)', color: '#8b6b6b' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'rgba(0,0,0,0.1)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'rgba(0,0,0,0.05)';
                  }}
                >
                  <i className="fas fa-times"></i>
                </button>
              </div>
            </div>
            
            <div className="p-6 space-y-5">
              <div className="rounded-xl p-4" style={{ background: 'rgba(239, 68, 68, 0.04)' }}>
                <p className="text-sm leading-relaxed" style={{ color: '#5c4033' }}>
                  确定要删除题库 <span className="font-semibold" style={{ color: '#ef4444' }}>"{bankToDelete.name}"</span> 吗？
                </p>
                <p className="text-sm mt-3" style={{ color: '#8b6b6b' }}>
                  此操作将删除该题库下的所有题目，<span className="font-semibold">不可恢复</span>。
                </p>
              </div>
              
              <div className="flex justify-end gap-3 pt-4" style={{ borderTop: '1px solid rgba(196, 30, 58, 0.08)' }}>
                <button
                  onClick={() => {
                    setShowDeleteBankModal(false);
                    setBankToDelete(null);
                  }}
                  className="px-5 py-2.5 rounded-xl text-sm font-medium transition-all"
                  style={{ background: '#f5eded', color: '#5c4033' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = '#e8d5d5';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = '#f5eded';
                  }}
                >
                  取消
                </button>
                <button
                  onClick={confirmDeleteBank}
                  className="px-5 py-2.5 rounded-xl text-sm font-medium transition-all hover:-translate-y-0.5"
                  style={{ background: 'linear-gradient(135deg, #ef4444 0%, #f87171 100%)', color: 'white', boxShadow: '0 4px 12px rgba(239, 68, 68, 0.3)' }}
                >
                  确认删除
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      
      {/* Question Bank Details Modal */}
      {showQuestionBankDetails && selectedQuestionBank && (
        <div className="fixed inset-0 flex items-center justify-center z-50" style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-4xl shadow-xl h-[80vh] overflow-hidden flex flex-col" style={{ background: 'white', borderRadius: '12px' }}>
            {/* Header */}
            <div className="flex justify-between items-center p-4" style={{ background: 'linear-gradient(135deg, #fdf8f8 0%, #f5eded 100%)', borderBottom: '1px solid rgba(196, 30, 58, 0.1)' }}>
              <h3 className="text-lg font-semibold" style={{ color: '#2d1810' }}>{selectedQuestionBank.name} - 题目配置</h3>
              <button
                onClick={async () => {
                  try {
                    const data = await questionBankApi.getAllQuestionBanks({}, 1, 50, true);
                    setQuestionBanks(Array.isArray(data) ? data : (data.questionBanks || []));
                  } catch (error) {
                    console.error('Failed to refresh question banks:', error);
                  }
                  setShowQuestionBankDetails(false);
                  setSelectedQuestionBank(null);
                  setCurrentBankId(null);
                  setBankQuestions([]);
                }}
                className="transition-colors hover:opacity-70"
                style={{ color: '#c41e3a' }}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            
            <div className="flex flex-1 overflow-hidden">
              {/* Left Side: Question Type Navigation */}
              <div className="w-64 p-4 overflow-y-auto" style={{ background: 'linear-gradient(135deg, #fdf8f8 0%, #f5eded 100%)', borderRight: '1px solid rgba(196, 30, 58, 0.1)' }}>
                <h4 className="text-sm font-medium mb-3" style={{ color: '#2d1810' }}>题目类型</h4>
                <div className="space-y-2">
                  {/* Single Choice Questions */}
                  <div
                    className={`p-3 rounded-md border cursor-pointer transition-colors ${selectedQuestionType === 'single' ? '' : 'hover:bg-white'}`}
                    style={selectedQuestionType === 'single'
                      ? { background: 'rgba(196, 30, 58, 0.05)', border: '1px solid #c41e3a' }
                      : { background: 'white', border: '1px solid rgba(196, 30, 58, 0.1)' }
                    }
                    onClick={() => handleBankQuestionTypeChange('single')}
                  >
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <i className="fas fa-circle text-sm" style={{ color: '#c41e3a' }}></i>
                        <span className="text-sm font-medium" style={{ color: '#2d1810' }}>单选题</span>
                      </div>
                      <span className="text-xs px-2 py-1 rounded-full" style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>
                        {selectedQuestionBank.questionStats?.single || 0} 题
                      </span>
                    </div>
                  </div>

                  {/* Multiple Choice Questions */}
                  <div
                    className={`p-3 rounded-md border cursor-pointer transition-colors ${selectedQuestionType === 'multiple' ? '' : 'hover:bg-white'}`}
                    style={selectedQuestionType === 'multiple'
                      ? { background: 'rgba(196, 30, 58, 0.05)', border: '1px solid #c41e3a' }
                      : { background: 'white', border: '1px solid rgba(196, 30, 58, 0.1)' }
                    }
                    onClick={() => handleBankQuestionTypeChange('multiple')}
                  >
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <i className="fas fa-check-square text-sm" style={{ color: '#c41e3a' }}></i>
                        <span className="text-sm font-medium" style={{ color: '#2d1810' }}>多选题</span>
                      </div>
                      <span className="text-xs px-2 py-1 rounded-full" style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>
                        {selectedQuestionBank.questionStats?.multiple || 0} 题
                      </span>
                    </div>
                  </div>

                  {/* True/False Questions */}
                  <div
                    className={`p-3 rounded-md border cursor-pointer transition-colors ${selectedQuestionType === 'judgment' ? '' : 'hover:bg-white'}`}
                    style={selectedQuestionType === 'judgment'
                      ? { background: 'rgba(196, 30, 58, 0.05)', border: '1px solid #c41e3a' }
                      : { background: 'white', border: '1px solid rgba(196, 30, 58, 0.1)' }
                    }
                    onClick={() => handleBankQuestionTypeChange('judgment')}
                  >
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <i className="fas fa-check-square text-sm" style={{ color: '#c41e3a' }}></i>
                        <span className="text-sm font-medium" style={{ color: '#2d1810' }}>判断题</span>
                      </div>
                      <span className="text-xs px-2 py-1 rounded-full" style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>
                        {selectedQuestionBank.questionStats?.judgment || 0} 题
                      </span>
                    </div>
                  </div>

                  {/* Single Blank Fill Questions */}
                  <div
                    className={`p-3 rounded-md border cursor-pointer transition-colors ${selectedQuestionType === 'fill' ? '' : 'hover:bg-white'}`}
                    style={selectedQuestionType === 'fill'
                      ? { background: 'rgba(196, 30, 58, 0.05)', border: '1px solid #c41e3a' }
                      : { background: 'white', border: '1px solid rgba(196, 30, 58, 0.1)' }
                    }
                    onClick={() => handleBankQuestionTypeChange('fill')}
                  >
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <i className="fas fa-pen text-sm" style={{ color: '#c41e3a' }}></i>
                        <span className="text-sm font-medium" style={{ color: '#2d1810' }}>填空题（单空）</span>
                      </div>
                      <span className="text-xs px-2 py-1 rounded-full" style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>
                        {selectedQuestionBank.questionStats?.fill || 0} 题
                      </span>
                    </div>
                  </div>

                  {/* Multi Blank Fill Questions */}
                  <div
                    className={`p-3 rounded-md border cursor-pointer transition-colors ${selectedQuestionType === 'fill_multi' ? '' : 'hover:bg-white'}`}
                    style={selectedQuestionType === 'fill_multi'
                      ? { background: 'rgba(196, 30, 58, 0.05)', border: '1px solid #c41e3a' }
                      : { background: 'white', border: '1px solid rgba(196, 30, 58, 0.1)' }
                    }
                    onClick={() => handleBankQuestionTypeChange('fill_multi')}
                  >
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <i className="fas fa-pen-fancy text-sm" style={{ color: '#c41e3a' }}></i>
                        <span className="text-sm font-medium" style={{ color: '#2d1810' }}>填空题（多空）</span>
                      </div>
                      <span className="text-xs px-2 py-1 rounded-full" style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>
                        {selectedQuestionBank.questionStats?.fill_multi || 0} 题
                      </span>
                    </div>
                  </div>
                </div>
                
                {/* Action Buttons */}
                <div className="mt-6 space-y-3">
                  <button
                    onClick={() => {
                      setIsGeneratingBankQuestions(false);
                      setGenerationProgress(0);
                      setGeneratedBankQuestions([]);
                      setShowGenerateQuestionsModal(true);
                    }}
                    className="w-full py-2 px-4 rounded-md text-sm font-medium flex items-center justify-center gap-2 transition-all hover:-translate-y-0.5"
                    style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white', boxShadow: '0 4px 12px rgba(196, 30, 58, 0.3)' }}
                  >
                    <i className="fas fa-magic"></i>
                    AI智能生成题目
                  </button>
                  
                  <button
                    onClick={() => setShowAddBankQuestionModal(true)}
                    className="w-full py-2 px-4 rounded-md text-sm font-medium flex items-center justify-center gap-2 transition-all"
                    style={{ background: 'white', color: '#c41e3a', border: '1px solid #c41e3a' }}
                  >
                    <i className="fas fa-plus"></i>
                    手动添加题目
                  </button>

                  <button
                    onClick={() => setShowImportDialog(true)}
                    className="w-full py-2 px-4 rounded-md text-sm font-medium flex items-center justify-center gap-2 transition-all"
                    style={{ background: 'white', color: '#c41e3a', border: '1px solid #c41e3a' }}
                  >
                    <i className="fas fa-file-import"></i>
                    批量导入题目
                  </button>
                </div>
              </div>
              
              {/* Right Side: Questions List */}
              <div className="flex-1 p-4 overflow-y-auto" style={{ background: 'linear-gradient(135deg, #fdf8f8 0%, #ffffff 100%)' }}>
                <div className="mb-4 flex justify-between items-center">
                  <h4 className="text-sm font-medium" style={{ color: '#2d1810' }}>
                    {selectedQuestionType === 'single' ? '单选题列表' : 
                     selectedQuestionType === 'judgment' ? '判断题列表' : '填空题列表'}
                  </h4>
                  <div className="text-xs" style={{ color: '#d4a5a5' }}>
                    共 {selectedQuestionBank.questionStats?.[selectedQuestionType] || 0} 题
                  </div>
                </div>
                
                {/* Questions List */}
                <div className="space-y-3">
                  {isLoadingBankQuestions ? (
                    <div className="text-center py-8" style={{ color: '#d4a5a5' }}>
                      <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 mx-auto mb-2" style={{ borderColor: '#c41e3a' }}></div>
                      <p className="text-sm">加载题目中...</p>
                    </div>
                  ) : bankQuestions.length === 0 ? (
                    <div className="text-center py-8" style={{ color: '#d4a5a5' }}>
                      <i className="fas fa-question-circle text-2xl mb-2" style={{ opacity: 0.5 }}></i>
                      <p className="text-sm">
                        暂无{selectedQuestionType === 'single' ? '单选题' : 
                               selectedQuestionType === 'judgment' ? '判断题' : '填空题'}，点击左侧按钮添加
                      </p>
                    </div>
                  ) : (
                    bankQuestions.map((question) => (
                      <div key={question.id} className="bg-white rounded-md p-4 shadow-sm hover:shadow-md transition-shadow" style={{ border: '1px solid rgba(196, 30, 58, 0.1)' }}>
                        <div className="flex justify-between items-start mb-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs px-2 py-1 rounded-full" style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>
                              {question.type === 'single_choice' ? '单选题' : 
                               question.type === 'true_false' ? '判断题' : '填空题'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => console.log('编辑题目:', question)}
                              className="transition-colors hover:opacity-80"
                              style={{ color: '#c41e3a' }}
                              title="编辑题目"
                            >
                              <i className="fas fa-edit"></i>
                            </button>
                            <button
                              onClick={() => removeBankQuestion(question.id)}
                              className="transition-colors hover:opacity-80"
                              style={{ color: '#ef4444' }}
                              title="删除题目"
                            >
                              <i className="fas fa-trash-alt"></i>
                            </button>
                          </div>
                        </div>
                        
                        {/* Question Text */}
                        <div className="text-sm font-medium mb-3" style={{ color: '#2d1810' }}>
                          {question.text}
                        </div>
                        
                        {/* Options */}
                        {(question.type === 'single_choice' || question.type === 'true_false') && question.options && question.options.length > 0 && (
                          <div className="space-y-2 mb-3">
                            {question.options.map((opt: string, optIndex: number) => {
                              const isCorrect = question.correctAnswer === opt;
                              return (
                                <div key={optIndex} className="px-3 py-2 rounded" 
                                  style={{ 
                                    border: isCorrect ? '1px solid #22c55e' : '1px solid rgba(196, 30, 58, 0.1)',
                                    background: isCorrect ? 'rgba(34, 197, 94, 0.05)' : 'white'
                                  }}
                                >
                                  <div className="flex items-center gap-2">
                                    {isCorrect && (
                                      <span className="text-green-500">
                                        <i className="fas fa-check-circle"></i>
                                      </span>
                                    )}
                                    <span style={{ color: '#2d1810' }}>{opt}</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                        
                        {/* Correct Answer */}
                        <div className="flex items-center gap-2 mb-3">
                          <span className="text-xs font-medium" style={{ color: '#5a3a3a' }}>正确答案:</span>
                          <span className="text-xs px-2 py-1 rounded" style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>
                            {question.correctAnswer}
                          </span>
                        </div>
                        
                        {/* Analysis Section */}
                        {question.analysis && (
                          <div className="mt-3">
                            <button 
                              onClick={(e) => {
                                e.stopPropagation();
                                setAnalysisExpandedState(prev => ({
                                  ...prev,
                                  [question.id]: !prev[question.id]
                                }));
                              }}
                              className="flex items-center justify-between w-full text-left text-sm font-medium"
                              style={{ color: '#2d1810' }}
                            >
                              <span className="flex items-center gap-2">
                                <i className="fas fa-book-open" style={{ color: '#d4a5a5' }}></i>
                                解析
                              </span>
                              <i className={`fas fa-chevron-${analysisExpandedState[question.id] ? 'up' : 'down'} transition-transform duration-200`} style={{ color: '#d4a5a5' }}></i>
                            </button>
                            <div 
                              className={`overflow-hidden transition-all duration-300 ease-in-out ${analysisExpandedState[question.id] ? 'max-h-96 opacity-100 mt-3' : 'max-h-0 opacity-0'}`}
                            >
                              <div className="rounded-lg p-3 text-sm leading-relaxed whitespace-pre-line overflow-y-auto max-h-80" style={{ background: 'rgba(196, 30, 58, 0.03)', border: '1px solid rgba(196, 30, 58, 0.1)', color: '#5a3a3a' }}>
                                <div className="rounded px-2 py-1 mb-2 text-xs font-medium" style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>
                                  <i className="fas fa-info-circle mr-1"></i>
                                  AI解析仅供参考
                                </div>
                                {question.analysis}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      
      {/* Generate Questions for Bank Modal */}
      {showGenerateQuestionsModal && selectedQuestionBank && (
        <div className="fixed inset-0 flex items-center justify-center z-50 animate-fade-in" style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-4xl shadow-xl overflow-hidden max-h-[90vh] flex flex-col" style={{ background: 'white', borderRadius: '12px' }}>
            {/* Header */}
            <div className="relative px-6 py-5 flex justify-between items-center" style={{ background: 'linear-gradient(135deg, #fdf2f2 0%, #f8e8e8 100%)', borderBottom: '1px solid rgba(196, 30, 58, 0.1)' }}>
              <div className="absolute top-0 left-0 w-1 h-full" style={{ background: 'linear-gradient(180deg, #c41e3a 0%, #e85d75 100%)' }}></div>
              <div>
                <h3 className="text-lg font-semibold" style={{ fontFamily: 'Playfair Display, Noto Sans SC, serif', color: '#2d1810' }}>AI智能生成题目</h3>
                <p className="text-sm mt-1" style={{ color: '#8b6b6b' }}>{selectedQuestionBank.name}</p>
              </div>
              <button 
                onClick={() => {
                  setShowGenerateQuestionsModal(false);
                  setIsGeneratingBankQuestions(false);
                }}
                className="w-10 h-10 rounded-full flex items-center justify-center transition-all"
                style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#8b6b6b' }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'rgba(196, 30, 58, 0.15)';
                  e.currentTarget.style.color = '#c41e3a';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'rgba(196, 30, 58, 0.08)';
                  e.currentTarget.style.color = '#8b6b6b';
                }}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1" style={{ background: '#fdf8f8' }}>
              {/* AI Generation Config */}
              <div className="p-6 mb-6" style={{ background: 'white', borderRadius: '12px', boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)' }}>
                   <div className="flex justify-between items-center mb-5">
                      <h3 className="text-lg font-bold flex items-center gap-2" style={{ color: '#2d1810' }}>
                         <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}>
                           <i className="fas fa-magic text-white"></i>
                         </div>
                         AI 智能出题
                      </h3>
                   </div>
                   
                   {/* 出题方式选项卡 */}
                   <div className="mb-6" style={{ borderBottom: '1px solid rgba(196, 30, 58, 0.1)' }}>
                     <ul className="flex space-x-6">
                       <li>
                         <button
                           onClick={() => setBankActiveGenerationTab('folder')}
                           className="px-1 py-3 text-sm font-medium border-b-2 transition-all"
                           style={{
                             borderColor: bankActiveGenerationTab === 'folder' ? '#c41e3a' : 'transparent',
                             color: bankActiveGenerationTab === 'folder' ? '#c41e3a' : '#8b6b6b'
                           }}
                         >
                           基于课程文件夹
                         </button>
                       </li>
                       <li>
                         <button
                           onClick={() => setBankActiveGenerationTab('document')}
                           className="px-1 py-3 text-sm font-medium border-b-2 transition-all"
                           style={{
                             borderColor: bankActiveGenerationTab === 'document' ? '#c41e3a' : 'transparent',
                             color: bankActiveGenerationTab === 'document' ? '#c41e3a' : '#8b6b6b'
                           }}
                         >
                           基于指定文档
                         </button>
                       </li>
                     </ul>
                   </div>
                   
                   {/* 基于课程文件夹出题 */}
                   {bankActiveGenerationTab === 'folder' && (
                     <div>
                       <div className="grid grid-cols-5 gap-4">
                         <div>
                           <label className="block text-xs font-bold mb-1" style={{ color: '#8b6b6b' }}>单选题数量</label>
                           <input type="number" min="0" value={countChoice} onChange={e => setCountChoice(Number(e.target.value))} className="w-full border rounded-lg p-2 text-sm outline-none focus:border-[#c41e3a] focus:ring-1 focus:ring-[#c41e3a]" style={{ borderColor: '#e8d5d5', backgroundColor: '#fdf8f8' }} disabled={isGeneratingBankQuestions} />
                         </div>
                         <div>
                           <label className="block text-xs font-bold mb-1" style={{ color: '#8b6b6b' }}>多选题数量</label>
                           <input type="number" min="0" value={countMultipleChoice} onChange={e => setCountMultipleChoice(Number(e.target.value))} className="w-full border rounded-lg p-2 text-sm outline-none focus:border-[#c41e3a] focus:ring-1 focus:ring-[#c41e3a]" style={{ borderColor: '#e8d5d5', backgroundColor: '#fdf8f8' }} disabled={isGeneratingBankQuestions} />
                         </div>
                         <div>
                           <label className="block text-xs font-bold mb-1" style={{ color: '#8b6b6b' }}>判断题数量</label>
                           <input type="number" min="0" value={countTrueFalse} onChange={e => setCountTrueFalse(Number(e.target.value))} className="w-full border rounded-lg p-2 text-sm outline-none focus:border-[#c41e3a] focus:ring-1 focus:ring-[#c41e3a]" style={{ borderColor: '#e8d5d5', backgroundColor: '#fdf8f8' }} disabled={isGeneratingBankQuestions} />
                         </div>
                         <div>
                           <label className="block text-xs font-bold mb-1" style={{ color: '#8b6b6b' }}>单空填空题数量</label>
                           <input type="number" min="0" value={countFillInBlank} onChange={e => setCountFillInBlank(Number(e.target.value))} className="w-full border rounded-lg p-2 text-sm outline-none focus:border-[#c41e3a] focus:ring-1 focus:ring-[#c41e3a]" style={{ borderColor: '#e8d5d5', backgroundColor: '#fdf8f8' }} disabled={isGeneratingBankQuestions} />
                         </div>
                         <div>
                           <label className="block text-xs font-bold mb-1" style={{ color: '#8b6b6b' }}>多空填空题数量</label>
                           <input type="number" min="0" value={countFillInBlankMulti} onChange={e => setCountFillInBlankMulti(Number(e.target.value))} className="w-full border rounded-lg p-2 text-sm outline-none focus:border-[#c41e3a] focus:ring-1 focus:ring-[#c41e3a]" style={{ borderColor: '#e8d5d5', backgroundColor: '#fdf8f8' }} disabled={isGeneratingBankQuestions} />
                         </div>
                       </div>

                       <div className="mt-4 flex justify-end">
                         <button
                             onClick={handleGenerateBankQuestions}
                             disabled={isGeneratingBankQuestions}
                             className="px-6 py-2 text-white rounded-full shadow-md hover:shadow-lg transition-all flex items-center gap-2 text-sm font-medium disabled:opacity-70"
                             style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
                         >
                             {isGeneratingBankQuestions ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="fas fa-bolt"></i>}
                             生成题目
                         </button>
                       </div>

                       {/* Generation Progress */}
                       {isGeneratingBankQuestions && (
                         <div className="mt-4">
                           <div className="flex justify-between items-center mb-1">
                             <span className="text-sm" style={{ color: '#8b6b6b' }}>{generationStepMessage || '准备中...'}</span>
                             <span className="text-sm font-medium" style={{ color: '#c41e3a' }}>{generationProgress}%</span>
                           </div>
                           <div className="w-full rounded-full h-2.5" style={{ backgroundColor: '#f5eded' }}>
                             <div className="h-2.5 rounded-full transition-all duration-500" style={{ width: `${generationProgress}%`, background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}></div>
                           </div>
                           <div className="mt-2 flex justify-center">
                             <button
                               onClick={handleCancelBankQuestionGeneration}
                               disabled={isCancelling}
                               className="text-sm transition-colors"
                               style={{ color: '#c41e3a' }}
                             >
                               {isCancelling ? '取消中...' : '取消生成'}
                             </button>
                           </div>
                         </div>
                       )}
                     </div>
                   )}
                   
                   {/* 基于指定文档出题 */}
                   {bankActiveGenerationTab === 'document' && (
                     <div className="space-y-6">
                       {/* 文档选择器 */}
                       <div>
                         <div className="flex justify-between items-center mb-3">
                           <h6 className="text-sm font-medium" style={{ color: '#5c4033' }}>选择文档</h6>
                           <button
                             onClick={() => setShowBankDocumentSelector(true)}
                             className="text-sm transition-colors"
                             style={{ color: '#c41e3a' }}
                           >
                             <i className="fas fa-folder-open mr-1"></i> 选择文档
                           </button>
                         </div>
                         <div className="rounded-lg p-4 min-h-[120px] border" style={{ backgroundColor: '#fdf8f8', borderColor: '#e8d5d5' }}>
                           {bankSelectedDocuments.length === 0 ? (
                             <div className="text-center py-4" style={{ color: '#8b6b6b' }}>
                               <i className="fas fa-file-alt text-2xl mb-2 opacity-50"></i>
                               <p className="text-sm">未选择文档，请点击上方按钮选择</p>
                             </div>
                           ) : (
                             <div className="space-y-2">
                               {bankSelectedDocuments.map((doc, index) => (
                                 <div key={doc.id} className="flex justify-between items-center p-2 bg-white rounded-lg border" style={{ borderColor: '#e8d5d5' }}>
                                   <div className="flex items-center gap-2">
                                     <i className="fas fa-file-text" style={{ color: '#c41e3a' }}></i>
                                     <span className="text-sm font-medium truncate max-w-[200px]" style={{ color: '#5c4033' }}>{doc.name}</span>
                                   </div>
                                   <div className="flex items-center gap-3">
                                     <div className="flex items-center gap-2">
                                       <label className="text-xs" style={{ color: '#8b6b6b' }}>权重:</label>
                                       <input
                                         type="number"
                                         min="1"
                                         max="10"
                                         value={doc.weight || 1}
                                         onChange={(e) => {
                                           const newDocuments = [...bankSelectedDocuments];
                                           newDocuments[index].weight = Number(e.target.value);
                                           setBankSelectedDocuments(newDocuments);
                                         }}
                                         className="w-16 border rounded p-1 text-xs outline-none focus:border-[#c41e3a]"
                                         style={{ borderColor: '#e8d5d5' }}
                                       />
                                     </div>
                                     <button
                                       onClick={() => {
                                         setBankSelectedDocuments(bankSelectedDocuments.filter((_, i) => i !== index));
                                       }}
                                       className="text-sm transition-colors"
                                       style={{ color: '#c41e3a' }}
                                     >
                                       <i className="fas fa-times"></i>
                                     </button>
                                   </div>
                                 </div>
                               ))}
                             </div>
                           )}
                         </div>
                       </div>

                       {/* 题目配置 */}
                       <div>
                         <h6 className="text-sm font-medium mb-3" style={{ color: '#5c4033' }}>题目配置</h6>
                         <div className="space-y-4">
                           <div>
                             <label className="block text-xs font-bold mb-1" style={{ color: '#8b6b6b' }}>总题目数</label>
                             <input
                               type="number"
                               min="1"
                               max="50"
                               value={bankQuestionConfig.totalQuestions}
                               onChange={(e) => {
                                 const total = Number(e.target.value);
                                 setBankQuestionConfig(prev => {
                                   const totalPercentage = prev.questionTypes.reduce((sum, type) => sum + type.percentage, 0);
                                   const newQuestionTypes = prev.questionTypes.map(type => ({
                                     ...type,
                                     count: Math.round((type.percentage / totalPercentage) * total)
                                   }));
                                   return {
                                     ...prev,
                                     totalQuestions: total,
                                     questionTypes: newQuestionTypes
                                   };
                                 });
                               }}
                               className="w-full border rounded-lg p-2 text-sm outline-none focus:border-[#c41e3a] focus:ring-1 focus:ring-[#c41e3a]"
                               style={{ borderColor: '#e8d5d5', backgroundColor: '#fdf8f8' }}
                             />
                           </div>

                           <div className="space-y-2">
                             {bankQuestionConfig.questionTypes.map((typeConfig, index) => (
                               <div key={typeConfig.type} className="flex items-center gap-3">
                                 <div className="w-32 text-sm" style={{ color: '#5c4033' }}>
                                   {typeConfig.type === 'single_choice' && '单选题'}
                                   {typeConfig.type === 'true_false' && '判断题'}
                                   {typeConfig.type === 'fill_in_the_blank_single' && '填空题（单空）'}
                                   {typeConfig.type === 'fill_in_the_blank_multi' && '填空题（多空）'}
                                 </div>
                                 <div className="flex-1">
                                   <input
                                     type="range"
                                     min="0"
                                     max="100"
                                     value={typeConfig.percentage}
                                     onChange={(e) => {
                                       const newPercentage = Number(e.target.value);
                                       const newQuestionTypes = [...bankQuestionConfig.questionTypes];
                                       const otherTypes = newQuestionTypes.filter((_, i) => i !== index);
                                       const otherTotal = otherTypes.reduce((sum, type) => sum + type.percentage, 0);
                                       const remaining = Math.max(0, 100 - newPercentage);

                                       otherTypes.forEach((type, i) => {
                                         if (otherTotal > 0) {
                                           newQuestionTypes[bankQuestionConfig.questionTypes.findIndex(t => t.type === type.type)].percentage = Math.round((type.percentage / otherTotal) * remaining);
                                         } else {
                                           newQuestionTypes[bankQuestionConfig.questionTypes.findIndex(t => t.type === type.type)].percentage = 0;
                                         }
                                       });

                                       newQuestionTypes[index].percentage = newPercentage;

                                       const totalQuestions = bankQuestionConfig.totalQuestions;
                                       const updatedTypes = newQuestionTypes.map(type => ({
                                         ...type,
                                         count: Math.round((type.percentage / 100) * totalQuestions)
                                       }));

                                       setBankQuestionConfig(prev => ({
                                         ...prev,
                                         questionTypes: updatedTypes
                                       }));
                                     }}
                                     className="w-full"
                                   />
                                 </div>
                                 <div className="flex items-center gap-2">
                                   <input
                                     type="number"
                                     min="0"
                                     value={typeConfig.count}
                                     onChange={(e) => {
                                       const newCount = Number(e.target.value);
                                       const newQuestionTypes = [...bankQuestionConfig.questionTypes];
                                       newQuestionTypes[index].count = newCount;

                                       const total = newQuestionTypes.reduce((sum, type) => sum + type.count, 0);
                                       const updatedTypes = newQuestionTypes.map(type => ({
                                         ...type,
                                         percentage: total > 0 ? Math.round((type.count / total) * 100) : 0
                                       }));

                                       setBankQuestionConfig(prev => ({
                                         ...prev,
                                         totalQuestions: total,
                                         questionTypes: updatedTypes
                                       }));
                                     }}
                                     className="w-16 border rounded p-1 text-xs outline-none focus:border-[#c41e3a]"
                                     style={{ borderColor: '#e8d5d5' }}
                                   />
                                   <span className="text-xs" style={{ color: '#8b6b6b' }}>({typeConfig.percentage}%)</span>
                                 </div>
                               </div>
                             ))}
                           </div>
                         </div>
                       </div>

                       {/* 生成按钮 */}
                       <div className="flex justify-end">
                         <button
                           onClick={handleGenerateBankQuestionsByDocuments}
                           disabled={isGeneratingBankByDocuments || bankSelectedDocuments.length === 0}
                           className="px-6 py-2 text-white rounded-full shadow-md hover:shadow-lg transition-all flex items-center gap-2 text-sm font-medium disabled:opacity-70"
                           style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
                         >
                           {isGeneratingBankByDocuments ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="fas fa-bolt"></i>}
                           生成题目
                         </button>
                       </div>
                     </div>
                   )}
              </div>
              
              {/* Generated Questions List */}
              <div className="bg-white rounded-2xl shadow-sm border p-6" style={{ borderColor: '#e8d5d5' }}>
                  <div className="flex justify-between items-center mb-6">
                      <div>
                          <h3 className="text-lg font-bold" style={{ color: '#2d1810' }}>生成的题目</h3>
                          <p className="text-sm" style={{ color: '#8b6b6b' }}>总计 {generatedBankQuestions.length} 题</p>
                      </div>
                  </div>

                  {generatedBankQuestions.length === 0 ? (
                      <div className="rounded-xl border border-dashed p-12 text-center" style={{ backgroundColor: '#fdf8f8', borderColor: '#d4a5a5', color: '#8b6b6b' }}>
                          <i className="fas fa-clipboard-list text-4xl mb-3 opacity-50"></i>
                          <p>暂无生成的题目，请点击上方按钮生成</p>
                      </div>
                  ) : (
                      <div className="space-y-6">
                          {generatedBankQuestions.map((q, index) => (
                              <div key={q.id} className="rounded-xl p-6 border relative group" style={{ backgroundColor: '#fdf8f8', borderColor: '#e8d5d5' }}>
                                  <button
                                      onClick={() => {
                                        setGeneratedBankQuestions(generatedBankQuestions.filter(gq => gq.id !== q.id));
                                      }}
                                      className="absolute top-4 right-4 transition-colors"
                                      style={{ color: '#d4a5a5' }}
                                      onMouseEnter={(e) => {
                                        e.currentTarget.style.color = '#c41e3a';
                                      }}
                                      onMouseLeave={(e) => {
                                        e.currentTarget.style.color = '#d4a5a5';
                                      }}
                                  >
                                      <i className="fas fa-trash-alt"></i>
                                  </button>

                                  <div className="flex gap-4">
                                      <span className="font-bold text-lg" style={{ color: '#d4a5a5' }}>Q{index + 1}</span>
                                      <div className="flex-1 space-y-4">
                                          {/* Question Type */}
                                          <div className="flex items-center gap-2 mb-2">
                                              <span className="text-xs bg-white border rounded-lg px-2 py-1" style={{ borderColor: '#e8d5d5', color: '#5c4033' }}>
                                                {getTypeLabel(q.type)}
                                              </span>
                                          </div>

                                          {/* Question Text */}
                                          <div className="text-sm font-medium" style={{ color: '#2d1810' }}>
                                            {q.text}
                                          </div>

                                          {/* Options */}
                                          {(q.type === 'single_choice' || q.type === 'true_false') && q.options && q.options.length > 0 && (
                                              <div className="space-y-2">
                                                  {q.options.map((opt: any, optIndex: number) => {
                                                    const isCorrect = q.correctAnswer === opt;
                                                    return (
                                                      <div key={optIndex} className={`px-3 py-2 rounded-lg border ${isCorrect ? 'bg-green-50' : ''}`} style={{ borderColor: isCorrect ? '#22c55e' : '#e8d5d5' }}>
                                                        <div className="flex items-center gap-2">
                                                          {isCorrect && (
                                                            <span style={{ color: '#22c55e' }}>
                                                              <i className="fas fa-check-circle"></i>
                                                            </span>
                                                          )}
                                                          <span style={{ color: '#5c4033' }}>{opt}</span>
                                                        </div>
                                                      </div>
                                                    );
                                                  })}
                                              </div>
                                          )}

                                          {/* Correct Answer */}
                                          <div>
                                            <span className="text-sm font-medium" style={{ color: '#5c4033' }}>正确答案:</span>
                                            <div className="mt-1 text-sm px-2 py-1 rounded-lg font-medium" style={{ backgroundColor: '#f5eded', color: '#c41e3a' }}>
                                              {q.correctAnswer}
                                            </div>
                                          </div>

                                          {/* Analysis Section */}
                                          {q.analysis && (
                                            <div className="mt-4">
                                              <button
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  // Toggle analysis expansion for this question
                                                  setAnalysisExpandedState(prev => ({
                                                    ...prev,
                                                    [q.id]: !prev[q.id]
                                                  }));
                                                }}
                                                className="flex items-center justify-between w-full text-left mb-2 text-sm font-medium"
                                                style={{ color: '#5c4033' }}
                                              >
                                                <span className="flex items-center">
                                                  <i className="fas fa-book-open mr-2" style={{ color: '#c41e3a' }}></i>
                                                  解析
                                                </span>
                                                <i className={`fas fa-chevron-${analysisExpandedState[q.id] ? 'up' : 'down'} transition-transform duration-200`} style={{ color: '#8b6b6b' }}></i>
                                              </button>
                                              <div
                                                className={`overflow-hidden transition-all duration-300 ease-in-out ${analysisExpandedState[q.id] ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'}`}
                                              >
                                                <div className="border rounded-lg p-3 text-sm leading-relaxed whitespace-pre-line overflow-y-auto max-h-96" style={{ backgroundColor: 'white', borderColor: '#e8d5d5', color: '#5c4033' }}>
                                                  <div className="border rounded-lg px-2 py-1 mb-2 text-xs font-medium" style={{ backgroundColor: '#fdf8f8', borderColor: '#e8d5d5', color: '#c41e3a' }}>
                                                    <i className="fas fa-info-circle mr-1"></i>
                                                    AI解析仅供参考
                                                  </div>
                                                  {q.analysis}
                                                </div>
                                              </div>
                                            </div>
                                          )}
                                      </div>
                                  </div>
                              </div>
                          ))}
                      </div>
                  )}
              </div>
            </div>
            
            <div className="px-6 py-4 flex justify-end gap-3" style={{ background: 'white', borderTop: '1px solid rgba(196, 30, 58, 0.1)' }}>
              <button 
                onClick={() => {
                  setShowGenerateQuestionsModal(false);
                  setIsGeneratingBankQuestions(false);
                  setGeneratedBankQuestions([]);
                }}
                className="px-6 py-2.5 rounded-xl text-sm font-medium transition-all"
                style={{ background: '#f5eded', color: '#5c4033' }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = '#e8d5d5';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = '#f5eded';
                }}
              >
                取消
              </button>
              <button 
                onClick={saveGeneratedBankQuestions}
                disabled={generatedBankQuestions.length === 0 || isGeneratingBankQuestions}
                className="px-6 py-2.5 rounded-xl text-sm font-medium transition-all hover:-translate-y-0.5"
                style={{
                  background: generatedBankQuestions.length === 0 || isGeneratingBankQuestions ? '#e5e7eb' : 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)',
                  color: generatedBankQuestions.length === 0 || isGeneratingBankQuestions ? '#9ca3af' : 'white',
                  boxShadow: generatedBankQuestions.length === 0 || isGeneratingBankQuestions ? 'none' : '0 4px 12px rgba(196, 30, 58, 0.3)',
                  cursor: generatedBankQuestions.length === 0 || isGeneratingBankQuestions ? 'not-allowed' : 'pointer'
                }}
              >
                保存题目到题库
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* 文档选择器模态框 */}
      {showBankDocumentSelector && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-xl p-6 max-w-4xl w-full max-h-[90vh] flex flex-col animate-fade-in">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-lg font-semibold text-gray-800">选择文档</h3>
              <button
                onClick={() => setShowBankDocumentSelector(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {selectedQuestionBank?.course?.ksFolderId ? (
                <DocumentSelector
                  ksFolderId={selectedQuestionBank.course.ksFolderId}
                  selectedDocuments={bankSelectedDocuments.map((d: any) => d.id)}
                  onSelectionChange={(documentIds, documentDetails) => {
                    setBankSelectedDocuments(documentDetails.map((detail: any) => ({
                      id: detail.id,
                      name: detail.name,
                      weight: 1
                    })));
                  }}
                  onWeightChange={(documentId, weight) => {
                    setBankSelectedDocuments((prev: any[]) => 
                      prev.map((doc: any) => 
                        doc.id === documentId ? { ...doc, weight } : doc
                      )
                    );
                  }}
                  onReupload={async (documentId, file) => {
                    console.log(`重新上传文档: ${file.name} (${documentId})`);
                    try {
                      // TODO: KnowledgeStackService 未接入
                      console.warn('KnowledgeStackService 未接入，文档重新上传功能待实现');
                      throw new Error('文档重新上传服务未接入');
                    } catch (error) {
                      console.error('重新上传文档失败:', error);
                      throw error;
                    }
                  }}
                />
              ) : (
                <div className="flex items-center justify-center h-64 text-gray-500">
                  <div className="text-center">
                    <i className="fas fa-exclamation-circle text-4xl mb-4 text-yellow-500"></i>
                    <p>该题库关联的课程没有配置 KnowledgeStack 文件夹</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      
      {/* 任务监控组件 */}
      {showBankTaskMonitor && bankGenerationTaskId && (
        <TaskMonitor
          taskId={bankGenerationTaskId}
          onTaskComplete={(questions) => {
            if (questions && questions.length > 0) {
              // 将生成的题目添加到题库生成的题目列表中
              const formattedQuestions: Question[] = questions.map((q: any, idx: number) => ({
                id: q.id || `q-${Date.now()}-${idx}`,
                text: q.text,
                type: q.type || 'single_choice',
                options: q.options || [],
                correctAnswer: q.correctAnswer,
                analysis: q.analysis || ''
              }));
              setGeneratedBankQuestions(formattedQuestions);
            }
            setShowBankTaskMonitor(false);
            setBankGenerationTaskId(null);
          }}
          onClose={() => {
            setShowBankTaskMonitor(false);
            setBankGenerationTaskId(null);
          }}
        />
      )}
      
      {/* Add Bank Question Modal */}
      {showAddBankQuestionModal && selectedQuestionBank && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 animate-fade-in">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h3 className="font-semibold text-gray-800">手动添加题目 - {selectedQuestionBank.name}</h3>
              <button 
                onClick={() => {
                  setShowAddBankQuestionModal(false);
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1">
              {/* Manual Question Addition Form */}
              <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 mb-6">
                <h3 className="text-lg font-bold text-gray-800 mb-4">添加新题目</h3>
                
                <div className="space-y-5">
                  {/* Question Type */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">题目类型</label>
                    <select 
                      value={newBankQuestion.type}
                      onChange={(e) => {
                        const selectedType = e.target.value as Question['type'];
                        let defaultOptions: string[] = ['', '', '', ''];
                        let defaultCorrectAnswer = '';
                        if (selectedType === 'true_false') {
                          defaultOptions = ['正确', '错误'];
                          defaultCorrectAnswer = '正确';
                        } else if (selectedType === 'multiple_choice') {
                          defaultOptions = ['', '', '', ''];
                          defaultCorrectAnswer = '[]';
                        }
                        setNewBankQuestion({
                          ...newBankQuestion,
                          type: selectedType,
                          options: defaultOptions,
                          correctAnswer: defaultCorrectAnswer
                        });
                      }}
                      className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-purple-400"
                    >
                      <option value="single_choice">单选题</option>
                      <option value="multiple_choice">多选题</option>
                      <option value="true_false">判断题</option>
                      <option value="fill_in_the_blank_single">填空题（单个空）</option>
                      <option value="fill_in_the_blank_multi">多空填空题</option>
                    </select>
                  </div>

                  {/* Question Text */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">题目内容</label>
                    <textarea
                      value={newBankQuestion.text}
                      onChange={(e) => setNewBankQuestion({...newBankQuestion, text: e.target.value})}
                      placeholder={newBankQuestion.type === 'fill_in_the_blank_single' || newBankQuestion.type === 'fill_in_the_blank_multi' ? "请输入题目，使用四个下划线 ____ 代表填空位置" : "请输入题目内容..."}
                      className="w-full border border-gray-300 rounded p-3 text-sm outline-none focus:border-purple-400 h-24 resize-none"
                    ></textarea>
                  </div>

                  {/* Options (for Single Choice, Multiple Choice and True/False) */}
                  {(newBankQuestion.type === 'single_choice' || newBankQuestion.type === 'multiple_choice' || newBankQuestion.type === 'true_false') && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        {newBankQuestion.type === 'single_choice' ? '选项' : newBankQuestion.type === 'multiple_choice' ? '选项（可勾选多个正确答案）' : '正确答案'}
                      </label>
                      <div className="space-y-3">
                        {newBankQuestion.type === 'true_false' ? (
                          <div className="flex gap-6">
                            <div className="flex items-center gap-3">
                              <input
                                type="radio"
                                name="bank-question-answer"
                                checked={newBankQuestion.correctAnswer === '正确'}
                                onChange={() => setNewBankQuestion({...newBankQuestion, correctAnswer: '正确'})}
                                className="text-purple-500 focus:ring-purple-500"
                              />
                              <span className="text-sm font-medium">正确</span>
                            </div>
                            <div className="flex items-center gap-3">
                              <input
                                type="radio"
                                name="bank-question-answer"
                                checked={newBankQuestion.correctAnswer === '错误'}
                                onChange={() => setNewBankQuestion({...newBankQuestion, correctAnswer: '错误'})}
                                className="text-purple-500 focus:ring-purple-500"
                              />
                              <span className="text-sm font-medium">错误</span>
                            </div>
                          </div>
                        ) : newBankQuestion.type === 'multiple_choice' ? (
                          newBankQuestion.options.map((option, index) => {
                            let selectedOpts: string[] = [];
                            try { selectedOpts = JSON.parse(newBankQuestion.correctAnswer || '[]'); } catch {}
                            if (!Array.isArray(selectedOpts)) selectedOpts = [];
                            return (
                              <div key={index} className="flex items-center gap-3">
                                <input
                                  type="checkbox"
                                  checked={selectedOpts.includes(option)}
                                  onChange={() => {
                                    const newSelected = selectedOpts.includes(option)
                                      ? selectedOpts.filter(v => v !== option)
                                      : [...selectedOpts, option];
                                    setNewBankQuestion({...newBankQuestion, correctAnswer: JSON.stringify(newSelected)});
                                  }}
                                  className="text-purple-500 focus:ring-purple-500"
                                />
                                <input
                                  value={option}
                                  onChange={(e) => {
                                    const newOptions = [...newBankQuestion.options];
                                    newOptions[index] = e.target.value;
                                    setNewBankQuestion({...newBankQuestion, options: newOptions});
                                  }}
                                  className="flex-1 border border-gray-300 rounded p-2 text-sm outline-none focus:border-purple-400"
                                  placeholder={`选项 ${String.fromCharCode(65 + index)}`}
                                />
                              </div>
                            );
                          })
                        ) : (
                          newBankQuestion.options.map((option, index) => (
                            <div key={index} className="flex items-center gap-3">
                              <input
                                type="radio"
                                name="bank-question-answer"
                                checked={newBankQuestion.correctAnswer === option}
                                onChange={() => setNewBankQuestion({...newBankQuestion, correctAnswer: option})}
                                className="text-purple-500 focus:ring-purple-500"
                              />
                              <input
                                value={option}
                                onChange={(e) => {
                                  const newOptions = [...newBankQuestion.options];
                                  newOptions[index] = e.target.value;
                                  setNewBankQuestion({...newBankQuestion, options: newOptions});
                                }}
                                className="flex-1 border border-gray-300 rounded p-2 text-sm outline-none focus:border-purple-400"
                                placeholder={`选项 ${String.fromCharCode(65 + index)}`}
                              />
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}

                  {/* Correct Answer (for Single Fill in Blank) */}
                  {newBankQuestion.type === 'fill_in_the_blank_single' && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">正确答案</label>
                      <input
                        type="text"
                        value={newBankQuestion.correctAnswer}
                        onChange={(e) => setNewBankQuestion({...newBankQuestion, correctAnswer: e.target.value})}
                        className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-purple-400"
                        placeholder="请输入正确答案"
                      />
                    </div>
                  )}

                  {/* Correct Answer (for Multi Fill in Blank) */}
                  {newBankQuestion.type === 'fill_in_the_blank_multi' && (() => {
                    const blankCount = countBlanks(newBankQuestion.text) || 2;
                    let answers: string[] = [];
                    try { answers = JSON.parse(newBankQuestion.correctAnswer || '[]'); } catch {}
                    if (!Array.isArray(answers)) answers = [];
                    return (
                      <div className="space-y-3">
                        <label className="block text-sm font-medium text-gray-700">各空答案</label>
                        {Array.from({ length: blankCount }).map((_, idx) => (
                          <input
                            key={idx}
                            value={answers[idx] || ''}
                            onChange={(e) => {
                              const newAnswers = [...answers];
                              newAnswers[idx] = e.target.value;
                              setNewBankQuestion({...newBankQuestion, correctAnswer: JSON.stringify(newAnswers)});
                            }}
                            placeholder={`第 ${idx + 1} 空答案`}
                            className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-purple-400 mb-2"
                          />
                        ))}
                      </div>
                    );
                  })()}
                  
                  {/* 解析输入 */}
                  <div className="mt-4">
                    <label className="block text-sm font-medium text-gray-700 mb-1">题目解析</label>
                    <textarea 
                      value={newBankQuestion.analysis || ''}
                      onChange={(e) => setNewBankQuestion({...newBankQuestion, analysis: e.target.value})}
                      className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-purple-400 min-h-[80px] resize-y"
                      placeholder="请输入题目解析（可选）"
                    />
                  </div>
                </div>
              </div>
            </div>
            
            <div className="px-6 py-4 bg-gray-50 flex justify-end gap-3 border-t border-gray-100">
              <button 
                onClick={() => {
                  setShowAddBankQuestionModal(false);
                  setNewBankQuestion({
                    id: '',
                    text: '',
                    type: 'single_choice',
                    options: ['', '', '', ''],
                    correctAnswer: '',
                    analysis: ''
                  });
                }}
                className="px-6 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-100 text-sm font-medium transition-all"
              >
                取消
              </button>
              <button
                onClick={saveNewBankQuestion}
                disabled={!newBankQuestion.text || !newBankQuestion.correctAnswer}
                className={`px-6 py-2 rounded-md text-white text-sm font-medium transition-all ${(!newBankQuestion.text || !newBankQuestion.correctAnswer) ? 'bg-gray-400 cursor-not-allowed' : ''}`}
                style={(!newBankQuestion.text || !newBankQuestion.correctAnswer) ? {} : { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
              >
                保存题目
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 批量导入题目对话框 */}
      {showImportDialog && selectedQuestionBank && (
        <QuestionImportDialog
          open={showImportDialog}
          onClose={() => setShowImportDialog(false)}
          bankId={selectedQuestionBank.id}
          bankName={selectedQuestionBank.name}
          onImportSuccess={async () => {
            // 1. 刷新当前题型题目列表
            if (selectedQuestionType && selectedQuestionBank) {
              loadBankQuestions(selectedQuestionBank.id, selectedQuestionType, true);
            }
            // 2. 刷新题库列表（获取最新 questionStats）
            try {
              const data = await questionBankApi.getAllQuestionBanks({}, 1, 50, true);
              const banks = Array.isArray(data) ? data : (data.questionBanks || []);
              setQuestionBanks(banks);
              // 3. 同步更新 selectedQuestionBank
              if (selectedQuestionBank) {
                const updatedBank = banks.find((b: any) => b.id === selectedQuestionBank.id);
                if (updatedBank) {
                  setSelectedQuestionBank(updatedBank);
                }
              }
            } catch (err) {
              console.error('刷新题库列表失败:', err);
            }
          }}
        />
      )}

      {/* File Preview Modal */}
      {showFilePreview && (
        <div className="fixed inset-0 bg-black bg-opacity-80 flex items-center justify-center z-[51] animate-fade-in">
          <div className="bg-white rounded-lg shadow-2xl w-full max-w-5xl overflow-hidden h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h3 className="font-semibold text-gray-800">文件预览</h3>
              <button 
                onClick={() => setShowFilePreview(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
                title="关闭预览"
              >
                <i className="fas fa-times text-xl"></i>
              </button>
            </div>
            <div className="flex-1 p-6 overflow-auto">
              {currentPreviewType === 'video' ? (
                <SimpleVideoPreview 
                  src={currentPreviewUrl} 
                  title={currentPreviewFile?.originalName || '视频预览'}
                />
              ) : (
                <EnhancedDocumentPreview
                  src={currentPreviewUrl}
                  title={currentPreviewFile?.originalName || '文档预览'}
                  fileId={currentPreviewFile?.id}
                  isDownloadable={currentPreviewFile?.isDownloadable}
                />
              )}
            </div>
            <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex justify-end gap-3">
              <button
                onClick={handlePreviewDownload}
                className="px-4 py-2 rounded-md text-sm font-medium transition-all flex items-center gap-2 text-white"
                style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
              >
                <i className="fas fa-download"></i>
                下载文件
              </button>
              <button 
                onClick={() => setShowFilePreview(false)}
                className="px-4 py-2 bg-white border border-gray-300 rounded-md text-sm font-medium hover:bg-gray-50 transition-colors"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Deduct Points Modal */}
      {showDeductModal && deductingUser && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md shadow-xl">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-800">扣除积分</h3>
              <button
                onClick={() => {
                  setShowDeductModal(false);
                  setDeductingUser(null);
                  setDeductPoints(0);
                  setDeductRemark('');
                }}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="space-y-4">
              <div className="bg-gray-50 p-3 rounded-lg">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center text-sm font-medium text-white">
                    {deductingUser.name?.slice(0, 1) || '?'}
                  </div>
                  <div>
                    <p className="font-medium text-gray-800">{deductingUser.name || '未知用户'}</p>
                    <p className="text-sm text-gray-500">当前积分: <span className="font-bold text-primary">{deductingUser.points || 0}</span></p>
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">扣除积分数量 <span className="text-red-500">*</span></label>
                <input
                  type="number"
                  min="1"
                  max={deductingUser.points || 0}
                  value={deductPoints || ''}
                  onChange={(e) => setDeductPoints(Math.min(Number(e.target.value), deductingUser.points || 0))}
                  placeholder="请输入扣除的积分数量"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <p className="text-xs text-gray-500 mt-1">最多可扣除 {deductingUser.points || 0} 积分</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">备注说明 <span className="text-red-500">*</span></label>
                <textarea
                  value={deductRemark}
                  onChange={(e) => setDeductRemark(e.target.value)}
                  placeholder="请输入扣除积分的原因"
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-primary resize-none"
                />
              </div>
              <div className="flex justify-end space-x-3 pt-4">
                <button
                  onClick={() => {
                    setShowDeductModal(false);
                    setDeductingUser(null);
                    setDeductPoints(0);
                    setDeductRemark('');
                  }}
                  className="px-4 py-2 border border-gray-300 rounded-md text-gray-600 hover:bg-gray-50 transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={async () => {
                    if (!deductPoints || deductPoints <= 0) {
                      alert('请输入有效的扣除积分数量');
                      return;
                    }
                    if (!deductRemark.trim()) {
                      alert('请输入备注说明');
                      return;
                    }
                    try {
                      const response = await pointApi.addManualPoints(deductingUser.id, -deductPoints, deductRemark);
                      clearRequestCache('/points/admin/users/points');
                      // Refresh user points
                      const userPointsData = await pointApi.getAllUserPoints();
                      setUserPoints(userPointsData?.users || []);
                      // Clear selection if the user was selected
                      setSelectedUserIds(prev => prev.filter(id => id !== deductingUser.id));
                      setShowDeductModal(false);
                      setDeductingUser(null);
                      setDeductPoints(0);
                      setDeductRemark('');
                      alert(`扣除成功，用户当前积分: ${response?.balance || '未知'}`);
                    } catch (error: any) {
                      console.error('Failed to deduct points:', error);
                      alert(error.message || '扣除积分失败，请重试');
                    }
                  }}
                  disabled={!deductPoints || deductPoints <= 0 || !deductRemark.trim()}
                  className={`px-4 py-2 rounded-md transition-colors ${
                    deductPoints && deductPoints > 0 && deductRemark.trim()
                      ? 'bg-orange-500 text-white hover:bg-orange-600'
                      : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                  }`}
                >
                  确认扣除
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Clear Points Modal */}
      {showClearModal && (clearingUser || isClearingBatch) && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md shadow-xl">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-800">
                {isClearingBatch ? '批量清空积分' : '清空积分'}
              </h3>
              <button
                onClick={() => {
                  setShowClearModal(false);
                  setClearingUser(null);
                  setIsClearingBatch(false);
                }}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="space-y-4">
              {isClearingBatch ? (
                <div className="bg-orange-50 border border-orange-200 p-4 rounded-lg">
                  <div className="flex items-start gap-3">
                    <i className="fas fa-exclamation-triangle text-orange-500 mt-0.5"></i>
                    <div>
                      <p className="font-medium text-orange-800">确认批量清空积分？</p>
                      <p className="text-sm text-orange-600 mt-1">
                        您选择了 <span className="font-bold">{selectedUserIds.length}</span> 位学员，
                        此操作将清空这些学员的所有剩余积分，操作不可恢复。
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-gray-50 p-3 rounded-lg">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center text-sm font-medium text-white">
                      {clearingUser?.name?.slice(0, 1) || '?'}
                    </div>
                    <div>
                      <p className="font-medium text-gray-800">{clearingUser?.name || '未知用户'}</p>
                      <p className="text-sm text-gray-500">当前积分: <span className="font-bold text-primary">{clearingUser?.points || 0}</span></p>
                    </div>
                  </div>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">备注说明 <span className="text-red-500">*</span></label>
                <textarea
                  value={deductRemark}
                  onChange={(e) => setDeductRemark(e.target.value)}
                  placeholder={isClearingBatch ? "请输入批量清空积分的原因" : "请输入清空积分的原因"}
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-primary resize-none"
                />
              </div>
              <div className="flex justify-end space-x-3 pt-4">
                <button
                  onClick={() => {
                    setShowClearModal(false);
                    setClearingUser(null);
                    setIsClearingBatch(false);
                    setDeductRemark('');
                  }}
                  className="px-4 py-2 border border-gray-300 rounded-md text-gray-600 hover:bg-gray-50 transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={async () => {
                    if (!deductRemark.trim()) {
                      alert('请输入备注说明');
                      return;
                    }
                    try {
                      if (isClearingBatch) {
                        // Batch clear points
                        let successCount = 0;
                        let failCount = 0;
                        for (const userId of selectedUserIds) {
                          const user = userPoints.find(u => u.id === userId);
                          if (user && (user.points || 0) > 0) {
                            try {
                              await pointApi.addManualPoints(userId, -(user.points || 0), deductRemark);
                              successCount++;
                            } catch (error) {
                              failCount++;
                            }
                          }
                        }
                        clearRequestCache('/points/admin/users/points');
                        // Refresh user points
                        const userPointsData = await pointApi.getAllUserPoints();
                        setUserPoints(userPointsData?.users || []);
                        setSelectedUserIds([]);
                        setShowClearModal(false);
                        setIsClearingBatch(false);
                        setDeductRemark('');
                        alert(`批量清空完成：成功 ${successCount} 人，失败 ${failCount} 人`);
                      } else if (clearingUser) {
                        // Single clear points
                        const pointsToClear = clearingUser.points || 0;
                        const response = await pointApi.addManualPoints(clearingUser.id, -pointsToClear, deductRemark);
                        clearRequestCache('/points/admin/users/points');
                        // Refresh user points
                        const userPointsData = await pointApi.getAllUserPoints();
                        setUserPoints(userPointsData?.users || []);
                        // Clear selection if the user was selected
                        setSelectedUserIds(prev => prev.filter(id => id !== clearingUser.id));
                        setShowClearModal(false);
                        setClearingUser(null);
                        setDeductRemark('');
                        alert(`清空成功，用户当前积分: ${response?.balance || 0}`);
                      }
                    } catch (error: any) {
                      console.error('Failed to clear points:', error);
                      alert(error.message || '清空积分失败，请重试');
                    }
                  }}
                  disabled={!deductRemark.trim()}
                  className={`px-4 py-2 rounded-md transition-colors ${
                    deductRemark.trim()
                      ? 'bg-red-500 text-white hover:bg-red-600'
                      : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                  }`}
                >
                  {isClearingBatch ? `确认清空 (${selectedUserIds.length}人)` : '确认清空'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Course Sort Modal */}
      {isCourseSortModalOpen && (
        <div className="fixed inset-0 flex items-center justify-center z-50 p-4" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="bg-white rounded-xl w-full max-w-4xl h-[80vh] max-h-[800px] flex flex-col" style={{ boxShadow: '0 24px 64px rgba(196, 30, 58, 0.15)' }}>
            {/* Modal Header */}
            <div className="p-4 sm:p-6 flex items-center justify-between flex-shrink-0" style={{ borderBottom: '1px solid rgba(196, 30, 58, 0.1)', background: 'linear-gradient(135deg, #fdf8f8 0%, #f5eded 100%)' }}>
              <h2 className="text-lg sm:text-xl font-semibold" style={{ color: '#2d1810' }}>课程排序管理</h2>
              <button
                onClick={() => setIsCourseSortModalOpen(false)}
                className="p-2 rounded-lg transition-all hover:opacity-70"
                style={{ color: '#c41e3a' }}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            {/* Modal Content */}
            <div className="flex-1 overflow-hidden min-h-0" style={{ background: 'linear-gradient(135deg, #fdf8f8 0%, #ffffff 100%)' }}>
              <CourseSortManager
                onSortSaved={() => setIsCourseSortModalOpen(false)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Course Resource Drawer */}
      <CourseResourceDrawer
        open={resourceDrawerOpen}
        courseId={currentCourseId}
        resourceType={resourceType}
        onClose={handleCloseResourceDrawer}
      />
    </div>
  </div>
  );
};

// Add CSS animation for table row fade-in effect
const fadeInUpKeyframes = `
  @keyframes fadeInUp {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
`;

// Inject styles into document head if not already present
if (typeof window !== 'undefined') {
  const styleId = 'intervention-pagination-styles';
  if (!document.getElementById(styleId)) {
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = fadeInUpKeyframes;
    document.head.appendChild(style);
  }
}

export default AdminCenter;