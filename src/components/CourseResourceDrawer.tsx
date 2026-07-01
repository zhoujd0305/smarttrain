import React, { useState, useEffect } from 'react';
import { Exam, Question } from '../../types';
import { examApi, questionBankApi, courseApi, clearRequestCache } from '../../services/apiService';
import DocumentSelector from './DocumentSelector';
import QuestionConfigPanel from './QuestionConfigPanel';
import TaskMonitor from './TaskMonitor';
import QuestionPreview from './QuestionPreview';
import { useTask } from '../context/TaskContext';
import QuestionImportDialog from './QuestionImportDialog';

import { knowledgeStackService } from '../services/knowledgeStackService';

// 辅助函数：格式化日期为 datetime-local 输入格式
const formatDateForInput = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

// 辅助函数：格式化时间为北京时间（仅显示日期）
const formatBeijingDate = (dateString: string): string => {
  try {
    const date = new Date(dateString);
    
    // 检查是否是有效日期
    if (isNaN(date.getTime())) {
      return '无效日期';
    }
    
    // 使用toLocaleString方法并指定timeZone为Asia/Shanghai，确保显示北京时间（仅日期）
    return date.toLocaleString('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour12: false
    });
  } catch (error) {
    return '格式错误';
  }
};

interface CourseResourceDrawerProps {
  open: boolean;
  courseId: string | null;
  resourceType: 'exam' | 'questionBank' | null;
  onClose: () => void;
}

const CourseResourceDrawer: React.FC<CourseResourceDrawerProps> = ({ 
  open, 
  courseId, 
  resourceType, 
  onClose 
}) => {
  const { tasks } = useTask();
  const [courses, setCourses] = useState<any[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [questionBanks, setQuestionBanks] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [creatingResource, setCreatingResource] = useState(false);
  const [createResourceError, setCreateResourceError] = useState<string | null>(null);
  const [examQuestionBanks, setExamQuestionBanks] = useState<any[]>([]);
  
  // 考试创建数据 - 复用 AdminCenter 中的结构
  const [newExamData, setNewExamData] = useState({
    id: '',
    title: '',
    courseId: null as string | null,
    questionBankId: null as string | null,
    durationMinutes: 30,
    allowedAttempts: 3,
    passingScore: 60,
    deadline: formatDateForInput(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)), // 7 days from now
    requireCourseCompletion: false,
    status: 'draft' as const,
    questions: [] as Question[],
    totalQuestions: 0,
    examPaperType: 'online' as 'online' | 'manual_upload',
    pdfUrl: null as string | null,
    scoreReleaseMode: 'immediate' as 'immediate' | 'manual_review',
  });
  
  // 考试创建步骤
  const [examCreationStep, setExamCreationStep] = useState<'info' | 'questions' | 'publish'>('info');

  // 手动上传考卷相关状态
  const [answerSheetQuestions, setAnswerSheetQuestions] = useState<Question[]>([]);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [pdfUploadError, setPdfUploadError] = useState<string | null>(null);

  // 模态框状态
  const [isExamModalMinimized, setIsExamModalMinimized] = useState(false);
  
  // AI生题状态
  const [isGeneratingQuestions, setIsGeneratingQuestions] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [generationStepMessage, setGenerationStepMessage] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);
  
  // 抽题状态
  const [isExtractingQuestions, setIsExtractingQuestions] = useState(false);
  const [extractionProgress, setExtractionProgress] = useState(0);
  const [extractionResult, setExtractionResult] = useState<{success: boolean; message?: string} | null>(null);
  
  // 题目数量配置
  const [countChoice, setCountChoice] = useState(2);
  const [countMultipleChoice, setCountMultipleChoice] = useState(0);
  const [countTrueFalse, setCountTrueFalse] = useState(1);
  const [countFillInBlank, setCountFillInBlank] = useState(0);
  const [countFillInBlankMulti, setCountFillInBlankMulti] = useState(0);

  // 抽题数量配置
  const [countExtractChoice, setCountExtractChoice] = useState(3);
  const [countExtractMultipleChoice, setCountExtractMultipleChoice] = useState(0);
  const [countExtractTrueFalse, setCountExtractTrueFalse] = useState(1);
  const [countExtractFillInBlank, setCountExtractFillInBlank] = useState(1);
  const [countExtractFillInBlankMulti, setCountExtractFillInBlankMulti] = useState(0);
  
  // 文档基于出题状态
  const [selectedDocuments, setSelectedDocuments] = useState<any[]>([]);
  const [questionConfig, setQuestionConfig] = useState({
    totalQuestions: 10,
    questionTypes: [
      { type: 'single_choice', count: 5, percentage: 50 },
      { type: 'multiple_choice', count: 0, percentage: 0 },
      { type: 'true_false', count: 3, percentage: 30 },
      { type: 'fill_in_the_blank_single', count: 2, percentage: 20 },
      { type: 'fill_in_the_blank_multi', count: 0, percentage: 0 }
    ]
  });
  const [generationTaskId, setGenerationTaskId] = useState<string | null>(null);
  const [isGeneratingByDocuments, setIsGeneratingByDocuments] = useState(false);
  const [generatedQuestions, setGeneratedQuestions] = useState<any[]>([]);
  const [showTaskMonitor, setShowTaskMonitor] = useState(false);
  const [showDocumentSelector, setShowDocumentSelector] = useState(false);
  const [activeGenerationTab, setActiveGenerationTab] = useState<'folder' | 'document'>('folder');
  
  // 题库卡片文档基于出题状态
  const [bankSelectedDocuments, setBankSelectedDocuments] = useState<any[]>([]);
  const [bankQuestionConfig, setBankQuestionConfig] = useState({
    totalQuestions: 10,
    questionTypes: [
      { type: 'single_choice', count: 5, percentage: 50 },
      { type: 'multiple_choice', count: 0, percentage: 0 },
      { type: 'true_false', count: 3, percentage: 30 },
      { type: 'fill_in_the_blank_single', count: 2, percentage: 20 },
      { type: 'fill_in_the_blank_multi', count: 0, percentage: 0 }
    ]
  });
  const [bankGenerationTaskId, setBankGenerationTaskId] = useState<string | null>(null);
  const [isGeneratingBankByDocuments, setIsGeneratingBankByDocuments] = useState(false);
  const [showBankDocumentSelector, setShowBankDocumentSelector] = useState(false);
  const [showBankTaskMonitor, setShowBankTaskMonitor] = useState(false);
  const [bankActiveGenerationTab, setBankActiveGenerationTab] = useState<'folder' | 'document'>('folder');
  
  // 考试详情状态
  const [selectedExam, setSelectedExam] = useState<Exam | null>(null);
  const [isExamDetailModalOpen, setIsExamDetailModalOpen] = useState(false);
  const [isExtendDeadlineModalOpen, setIsExtendDeadlineModalOpen] = useState(false);
  const [newDeadline, setNewDeadline] = useState('');
  const [loadingExamDetail, setLoadingExamDetail] = useState(false);
  
  // 考试统计数据
  const [examStatistics, setExamStatistics] = useState<any>(null);
  const [examParticipants, setExamParticipants] = useState<any[]>([]);
  const [examDeptStats, setExamDeptStats] = useState<any[]>([]);
  
  // 参与学员标签页状态
  const [participantTab, setParticipantTab] = useState<'completed' | 'pending' | 'exempt'>('completed');
  const [pendingParticipants, setPendingParticipants] = useState<any[]>([]);
  const [exemptParticipants, setExemptParticipants] = useState<any[]>([]);
  const [isResettingAttempt, setIsResettingAttempt] = useState(false);
  const [isUpdatingExempt, setIsUpdatingExempt] = useState(false);
  
  // 题库创建数据
  const [newQuestionBankData, setNewQuestionBankData] = useState({
    name: '',
    description: ''
  });

  // 题库详情状态
  const [selectedQuestionBank, setSelectedQuestionBank] = useState<any | null>(null);
  const [showQuestionBankDetails, setShowQuestionBankDetails] = useState(false);
  const [bankQuestions, setBankQuestions] = useState<any[]>([]);
  const [currentBankId, setCurrentBankId] = useState<string | null>(null);
  const [selectedQuestionType, setSelectedQuestionType] = useState<'single' | 'multiple' | 'judgment' | 'fill' | 'fill_multi'>('single');
  const [isLoadingBankQuestions, setIsLoadingBankQuestions] = useState(false);
  // 题目编辑状态
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [editingQuestionData, setEditingQuestionData] = useState<Question | null>(null);
  const [isSavingQuestion, setIsSavingQuestion] = useState(false);
  // AI生题状态
  const [isGeneratingBankQuestions, setIsGeneratingBankQuestions] = useState(false);
  const [generatedBankQuestions, setGeneratedBankQuestions] = useState<any[]>([]);
  const [showGenerateQuestionsModal, setShowGenerateQuestionsModal] = useState(false);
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
  // 状态管理
  const [analysisExpandedState, setAnalysisExpandedState] = useState<Record<string, boolean>>({});

  // 获取课程信息
  useEffect(() => {
    if (courseId) {
      // 尝试获取课程信息，但失败时不阻止其他功能
      fetchCourseInfo().catch(error => {
        console.warn('Failed to fetch course info, but continuing with resource management:', error);
      });
      
      // 无论获取课程信息是否成功，都获取资源列表
      if (resourceType === 'exam') {
        fetchExamsByCourse();
      } else if (resourceType === 'questionBank') {
        fetchQuestionBanksByCourse();
      }
    }
  }, [courseId, resourceType, open]);
  
  // 强化抽屉的恢复能力
  useEffect(() => {
    if (open) {
      // 当抽屉打开时，检查是否有已经完成但未处理的任务
      const activeTask = tasks.find(task => task.status === 'completed' && task.result);
      if (activeTask && activeTask.result.questions) {
        // 将生成的题目设置到状态
        if (resourceType === 'exam') {
          setGeneratedQuestions(activeTask.result.questions.map((q: any) => ({
            id: q.id || `q-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            text: q.text,
            type: q.type,
            options: q.options || [],
            correctAnswer: q.correctAnswer,
            analysis: q.explanation || q.analysis || ''
          })));
        } else if (resourceType === 'questionBank') {
          setGeneratedBankQuestions(activeTask.result.questions.map((q: any) => ({
            id: q.id || `q-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            text: q.text,
            type: q.type,
            options: q.options || [],
            correctAnswer: q.correctAnswer,
            analysis: q.explanation || q.analysis || ''
          })));
        }
      }
    }
  }, [open, resourceType, tasks]);
  
  // 当打开创建考试模态框且选择了课程时，获取该课程的题库列表
  useEffect(() => {
    if (isCreateModalOpen && resourceType === 'exam' && courseId) {
      const fetchQuestionBanksByCourse = async () => {
        try {
          const data = await questionBankApi.getAllQuestionBanks({ courseId }, 1, 100);
          setExamQuestionBanks(Array.isArray(data) ? data : (data.questionBanks || []));
        } catch (error) {
          console.error('Failed to load question banks by course:', error);
        }
      };
      fetchQuestionBanksByCourse();
    }
  }, [isCreateModalOpen, resourceType, courseId]);
  
  // 当 courseId 变化时，自动绑定到考试创建数据
  useEffect(() => {
    if (courseId) {
      setNewExamData(prev => ({
        ...prev,
        courseId
      }));
    }
  }, [courseId]);

  // 追踪 bankQuestions 变化
  useEffect(() => {
    console.log('bankQuestions 变化:', bankQuestions.length, '道题');
    if (bankQuestions.length > 0) {
      console.log('第一道题:', bankQuestions[0].text?.substring(0, 30));
    }
  }, [bankQuestions]);

  const fetchCourseInfo = async () => {
    if (!courseId) return;
    try {
      // 尝试获取课程信息，但忽略可能的数据库错误
      // 因为错误是由于数据库中缺少UserCourseRecord.total_duration列导致的
      const course = await courseApi.getCourseById(courseId);
      console.log('=== CourseResourceDrawer: Fetched course info ===', {
        courseId,
        course,
        ksFolderId: course?.ksFolderId,
        hasKsFolderId: !!course?.ksFolderId
      });
      setCourses([course]);
      return course;
    } catch (error) {
      console.warn('Failed to fetch course info, but continuing with resource management:', error);
      // 即使获取课程信息失败，也继续执行其他功能
      // 不设置courses状态，避免显示错误的课程信息
      return null;
    }
  };

  const fetchExamsByCourse = async () => {
    if (!courseId) return;
    setLoading(true);
    try {
      // 使用 getAllExams 方法，通过 filters.courseId 参数获取特定课程的考试
      const response = await examApi.getAllExams({ courseId }, 1, 100);
      // 合并 pendingExams 和 historyExams，与 AdminCenter 中的处理方式一致
      const allExams = [...(response.pendingExams || []), ...(response.historyExams || [])];
      setExams(allExams);
    } catch (error) {
      console.error('Failed to fetch exams:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchQuestionBanksByCourse = async () => {
    if (!courseId) return;
    setLoading(true);
    try {
      const response = await questionBankApi.getAllQuestionBanks({ courseId }, 1, 100, true);
      // API服务会自动提取data.questionBanks数组，所以data直接就是数组
      const banks = Array.isArray(response) ? response : (response.questionBanks || []);
      
      // 按照创建时间的先后顺序排序（最早创建的在前）
      const sortedBanks = banks.sort((a, b) => {
        const dateA = new Date(a.createdAt || 0).getTime();
        const dateB = new Date(b.createdAt || 0).getTime();
        return dateA - dateB;
      });
      
      setQuestionBanks(sortedBanks);
    } catch (error) {
      console.error('Failed to fetch question banks:', error);
    } finally {
      setLoading(false);
    }
  };

  // 处理考试保存或发布
  const handleExamSave = async (action: 'save' | 'publish' = 'save') => {
    if (!courseId) return;
    
    setCreatingResource(true);
    setCreateResourceError(null);
    
    try {
      // 根据考卷类型确定题目和附加字段
      const isManualUpload = newExamData.examPaperType === 'manual_upload';
      const questions = isManualUpload ? answerSheetQuestions : newExamData.questions;
      const hasShortAnswer = answerSheetQuestions.some((q: Question) => q.type === 'short_answer');
      const effectiveScoreReleaseMode = hasShortAnswer ? 'manual_review' : newExamData.scoreReleaseMode;

      // 创建或更新考试对象
      const examData = {
        title: newExamData.title,
        courseId,
        questionBankId: isManualUpload ? null : newExamData.questionBankId,
        durationMinutes: newExamData.durationMinutes,
        allowedAttempts: newExamData.allowedAttempts,
        passingScore: newExamData.passingScore,
        deadline: newExamData.deadline,
        requireCourseCompletion: newExamData.requireCourseCompletion,
        questions: questions,
        totalQuestions: questions.length,
        status: action === 'publish' ? 'pending' : 'draft',
        examPaperType: newExamData.examPaperType,
        pdfUrl: isManualUpload ? newExamData.pdfUrl : null,
        scoreReleaseMode: effectiveScoreReleaseMode,
      };
      
      let result;
      if (!newExamData.id) {
        // 创建新考试，不传递id字段
        result = await examApi.createExam(examData);
      } else {
        // 更新现有考试
        result = await examApi.updateExam(newExamData.id, examData);
      }
      
      // 发布考试时的额外逻辑
      if (action === 'publish') {
        console.log('考试已成功发布:', result.id);
        alert('考试已成功发布到考试中心！');
      } else {
        alert('考试信息已保存为草稿');
      }
      
      // 刷新考试列表
      fetchExamsByCourse();
      
      // 关闭模态框并重置表单
      setIsCreateModalOpen(false);
      resetExamForm();
    } catch (error: any) {
      console.error(`Failed to ${action === 'publish' ? 'publish' : 'save'} exam:`, error);
      setCreateResourceError(`${action === 'publish' ? '发布' : '保存'}考试失败，请稍后重试`);
    } finally {
      setCreatingResource(false);
    }
  };
  
  // 重置考试表单
  const resetExamForm = () => {
    setNewExamData({
      id: '',
      title: '',
      courseId: null,
      questionBankId: null,
      durationMinutes: 30,
      allowedAttempts: 3,
      passingScore: 60,
      deadline: formatDateForInput(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)),
      requireCourseCompletion: false,
      status: 'draft',
      questions: [],
      totalQuestions: 0,
      examPaperType: 'online',
      pdfUrl: null,
      scoreReleaseMode: 'immediate',
    });
    setExamCreationStep('info');
    setAnswerSheetQuestions([]);
    setUploadingPdf(false);
    setPdfUploadError(null);
  };
  
  // 取消生成题目
  const handleCancelGeneration = async () => {
    setIsCancelling(true);
    setTimeout(() => {
      setIsGeneratingQuestions(false);
      setGenerationProgress(0);
      setIsCancelling(false);
    }, 500);
  };
  
  // 取消抽取题目
  const handleCancelExtraction = () => {
    setIsCancelling(true);
    setTimeout(() => {
      setIsExtractingQuestions(false);
      setExtractionProgress(0);
      setIsCancelling(false);
    }, 500);
  };
  
  // 添加空题目
  const addEmptyQuestion = () => {
    const newQuestion: Question = {
      id: `q-${Date.now()}`,
      text: '',
      type: 'single_choice',
      options: ['', '', '', ''],
      correctAnswer: '',
      analysis: ''
    };
    setNewExamData(prev => ({
      ...prev,
      questions: [...prev.questions, newQuestion],
      totalQuestions: prev.questions.length + 1
    }));
  };
  
  // 更新题目
  const updateQuestion = (id: string, field: string, value: any) => {
    setNewExamData(prev => ({
      ...prev,
      questions: prev.questions.map(q => {
        if (q.id !== id) return q;
        return { ...q, [field]: value };
      })
    }));
  };
  
  // 更新选项
  const updateChoice = (questionId: string, choiceIndex: number, text: string) => {
    setNewExamData(prev => ({
      ...prev,
      questions: prev.questions.map(q => {
        if (q.id !== questionId) return q;
        const newOptions = [...(q.options || [])];
        newOptions[choiceIndex] = text;
        return {
          ...q,
          options: newOptions
        };
      })
    }));
  };
  
  // 移除题目
  const removeQuestion = (id: string) => {
    setNewExamData(prev => ({
      ...prev,
      questions: prev.questions.filter(q => q.id !== id),
      totalQuestions: prev.questions.length - 1
    }));
  };

  // ===== 手动上传考卷：PDF 上传 =====
  const handlePdfUpload = async (file: File) => {
    if (file.type !== 'application/pdf') {
      setPdfUploadError('请上传 PDF 格式的文件');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setPdfUploadError('PDF 文件大小不能超过 50MB');
      return;
    }

    setUploadingPdf(true);
    setPdfUploadError(null);
    try {
      const result = await examApi.uploadPdf(file);
      setNewExamData(prev => ({ ...prev, pdfUrl: result.url }));
    } catch (error: any) {
      console.error('PDF upload failed:', error);
      setPdfUploadError(error.message || '上传失败，请重试');
    } finally {
      setUploadingPdf(false);
    }
  };

  const handlePdfDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handlePdfUpload(file);
  };

  // ===== 手动上传考卷：答题卡题目管理 =====
  const EMPTY_QUESTION = (): Question => ({
    id: `q-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
    text: '',
    type: 'single_choice',
    options: ['', '', '', ''],
    correctAnswer: '',
    score: 10,
    analysis: ''
  });

  const addAnswerSheetQuestion = () => {
    setAnswerSheetQuestions(prev => [...prev, EMPTY_QUESTION()]);
  };

  const updateAnswerSheetQuestion = (id: string, field: string, value: any) => {
    setAnswerSheetQuestions(prev => prev.map(q => {
      if (q.id !== id) return q;
      const updated = { ...q, [field]: value };
      if (field === 'type') {
        // 手动上传模式下，所有题型均不维护选项列表，管理员直接填写正确答案字符串
        updated.options = [];
        updated.correctAnswer = '';
      }
      return updated;
    }));
  };

  const removeAnswerSheetQuestion = (id: string) => {
    setAnswerSheetQuestions(prev => prev.filter(q => q.id !== id));
  };

  const moveAnswerSheetQuestion = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === answerSheetQuestions.length - 1) return;
    const newQuestions = [...answerSheetQuestions];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    [newQuestions[index], newQuestions[targetIndex]] = [newQuestions[targetIndex], newQuestions[index]];
    setAnswerSheetQuestions(newQuestions);
  };

  // AI智能生题（基于文件夹）- 使用真实步骤进度（根据题目数量动态调整时间）
  const handleGenerateQuestions = async () => {
    if (!newExamData.title) {
      alert('请先填写考试名称');
      return;
    }
    
    if (!courseId) {
      alert('课程ID不存在，无法生成题目');
      return;
    }
    
    if (countChoice + countMultipleChoice + countTrueFalse + countFillInBlank + countFillInBlankMulti === 0) {
      alert('请至少选择一种题型并设置数量');
      return;
    }
    
    setIsGeneratingQuestions(true);
    setGenerationProgress(0);
    setGenerationStepMessage('');
    setIsCancelling(false);
    
    // 生成随机时间间隔的辅助函数（让进度更自然）
    const randomDuration = (min: number, max: number) => 
      Math.floor(Math.random() * (max - min + 1)) + min;
    
    // 计算每道题的基础生成时间（毫秒）- 根据实际经验：每道题3-10秒
    const baseTimePerQuestion = 3500; // 每道题基础3.5秒
    const maxTimePerQuestion = 8000;  // 每道题最多8秒
    
    // 根据题目数量计算生成时间
    const calculateGenerationTime = (count: number) => {
      // 题目越多，每道题的平均时间稍微减少（批量生成效率更高），但总时间增加
      const efficiencyFactor = Math.max(0.65, 1 - (count - 1) * 0.03); // 最低0.65倍效率
      const minTime = Math.max(3000, count * baseTimePerQuestion * efficiencyFactor);
      const maxTime = Math.max(5000, count * maxTimePerQuestion * efficiencyFactor);
      return { minTime: Math.floor(minTime), maxTime: Math.floor(maxTime) };
    };
    
    // 定义真实的出题步骤和进度
    const generationSteps = [
      { progress: 3, message: '正在初始化出题引擎...', minDuration: 400, maxDuration: 800 },
      { progress: 8, message: '正在验证参数配置...', minDuration: 300, maxDuration: 600 },
      { progress: 15, message: '正在查询课程信息...', minDuration: 500, maxDuration: 1000 },
      { progress: 22, message: '正在连接知识库...', minDuration: 600, maxDuration: 1200 },
      { progress: 30, message: '正在搜索相关文档片段...', minDuration: 1000, maxDuration: 2000 },
      { progress: 38, message: '正在分析文档内容...', minDuration: 800, maxDuration: 1500 },
      { progress: 45, message: '正在提取关键知识点...', minDuration: 600, maxDuration: 1200 },
    ];
    
    // 根据题型动态添加步骤 - 每个题型分为"准备"和"生成"两个阶段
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
      const timeMultipleChoice = calculateGenerationTime(countMultipleChoice);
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
        minDuration: timeMultipleChoice.minTime,
        maxDuration: timeMultipleChoice.maxTime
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
        message: `正在准备填空题（单空）模板...`,
        minDuration: 400,
        maxDuration: 800
      });
      currentProgress += progressPerType * 1.5;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在生成 ${countFillInBlank} 道填空题（单空）（调用AI模型）...`,
        minDuration: timeFillBlank.minTime,
        maxDuration: timeFillBlank.maxTime
      });
    }

    if (countFillInBlankMulti > 0) {
      const timeFillBlankMulti = calculateGenerationTime(countFillInBlankMulti);
      currentProgress += progressPerType;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在准备填空题（多空）模板...`,
        minDuration: 400,
        maxDuration: 800
      });
      currentProgress += progressPerType * 1.5;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在生成 ${countFillInBlankMulti} 道填空题（多空）（调用AI模型）...`,
        minDuration: timeFillBlankMulti.minTime,
        maxDuration: timeFillBlankMulti.maxTime
      });
    }

    // 最后阶段 - 根据总题目数量调整解析时间
    const totalQuestions = countChoice + countMultipleChoice + countTrueFalse + countFillInBlank + countFillInBlankMulti;
    const parseTime = Math.max(600, totalQuestions * 100); // 每道题100ms解析时间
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
        // 所有步骤完成，检查API是否也完成了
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
        // 最后一个步骤，检查API状态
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

      // 格式化题目数据以匹配前端期望的结构
      const formattedQuestions: Question[] = apiResponse.questions.map((q: any, idx: number) => {
        const question: Question = {
          id: q.id || `q-${Date.now()}-${idx}`,
          text: q.text || q.questionContent,
          type: q.type || 'single_choice',
          options: [],
          correctAnswer: q.correctAnswer,
          analysis: q.explanation || q.analysis || ''
        };

        // 添加选项（如果有）
        if (q.options && Array.isArray(q.options)) {
          question.options = q.options.map((opt: any) => opt.text || opt);
        } else if (q.choices && Array.isArray(q.choices)) {
          question.options = q.choices.map((c: any) => c.text || c);
        }

        return question;
      });

      setNewExamData(prev => ({
        ...prev,
        questions: formattedQuestions,
        totalQuestions: formattedQuestions.length
      }));

      // 显示100%完成状态
      setGenerationProgress(100);
      setGenerationStepMessage('生成完成！');

      // 延迟关闭进度条，让用户看到100%
      setTimeout(() => {
        setIsGeneratingQuestions(false);
        setGenerationProgress(0);
        setGenerationStepMessage('');
        alert('AI智能生题成功！');
      }, 800);
    };

    // 开始执行步骤
    executeStep();

    try {
      // 调用后端API生成题目（与进度动画并行执行）
      apiResponse = await examApi.generateExamQuestions({
        courseId,
        title: newExamData.title,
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
      
    } catch (error: any) {
      isCancelled = true;
      console.error('Failed to generate questions:', error);
      alert(`生题失败：${error.response?.data?.message || error.message || '请稍后重试'}`);
      setIsGeneratingQuestions(false);
      setGenerationProgress(0);
      setGenerationStepMessage('');
    } finally {
      setIsCancelling(false);
    }
  };
  
  // 文档基于出题
  const handleGenerateQuestionsByDocuments = async () => {
    if (selectedDocuments.length === 0) {
      alert('请至少选择一个文档');
      return;
    }
    
    // 计算总题目数量
    const totalQuestions = questionConfig.questionTypes.reduce((sum, type) => sum + type.count, 0);
    if (totalQuestions === 0) {
      alert('请至少设置一种题型的数量');
      return;
    }
    
    // 更新总题目数量
    setQuestionConfig(prev => ({
      ...prev,
      totalQuestions
    }));
    
    setIsGeneratingByDocuments(true);
    
    try {
      // 构建问题类型对象，用于后端API
      const questionTypes: Record<string, number> = {};
      questionConfig.questionTypes.forEach(type => {
        questionTypes[type.type] = type.count;
      });
      
      const response = await examApi.generateQuestionsByDocuments({
        docIds: selectedDocuments.map(doc => doc.id),
        totalQuestions: questionConfig.totalQuestions,
        userId: 'current-user-id', // 实际应用中应该从用户状态中获取
        questionTypes,
        documentWeights: selectedDocuments.map(doc => ({ id: doc.id, weight: doc.weight || 1 }))
      });
      
      if (response.taskId) {
        setGenerationTaskId(response.taskId);
        setShowTaskMonitor(true);
        alert('题目生成任务已开始，正在后台处理');
      }
    } catch (error: any) {
      console.error('Failed to generate questions by documents:', error);
      alert(`生题失败：${error.response?.data?.message || error.message || '请稍后重试'}`);
    } finally {
      setIsGeneratingByDocuments(false);
    }
  };
  
  // 从题库抽题
  const handleExtractQuestions = async () => {
    if (!newExamData.questionBankId) {
      alert('请先选择要抽取题目的题库');
      return;
    }
    
    setIsExtractingQuestions(true);
    setExtractionProgress(0);
    setExtractionResult(null);
    
    // 模拟进度
    const progressInterval = setInterval(() => {
      setExtractionProgress(prev => {
        if (prev >= 90) return prev;
        return prev + Math.floor(Math.random() * 10) + 5;
      });
    }, 500);
    
    try {
      // 调用真实API从题库抽取题目
      const result = await questionBankApi.extractQuestionsFromBank(newExamData.questionBankId, {
        countSingle: countExtractChoice,
        countMultiple: countExtractMultipleChoice,
        countJudgment: countExtractTrueFalse,
        countFill: countExtractFillInBlank,
        countFillMulti: countExtractFillInBlankMulti
      });
      
      clearInterval(progressInterval);
      setExtractionProgress(100);
      
      if (result.questions && Array.isArray(result.questions) && result.questions.length > 0) {
        // 确保每个题目都有唯一id
        const questionsWithIds = result.questions.map((q: any, idx: number) => ({
          ...q,
          id: q.id || `extracted-${Date.now()}-${idx}`
        }));
        
        setNewExamData(prev => ({
          ...prev,
          questions: [...prev.questions, ...questionsWithIds],
          totalQuestions: prev.questions.length + questionsWithIds.length
        }));
        
        setExtractionResult({ 
          success: true, 
          message: `成功从题库抽取 ${questionsWithIds.length} 道题目` 
        });
        
        // 显示详细反馈
        const { extractedCounts, availableCounts } = result;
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
          feedbackMessage += `填空题（单空）：题库中有${availableCounts.fill}题，成功抽取${extractedCounts.fill}题\n`;
        }
        if (extractedCounts.fillMulti < countExtractFillInBlankMulti) {
          feedbackMessage += `填空题（多空）：题库中有${availableCounts.fillMulti}题，成功抽取${extractedCounts.fillMulti}题\n`;
        }
        if (feedbackMessage) {
          alert(feedbackMessage.trim());
        }
      } else {
        setExtractionResult({ 
          success: false, 
          message: '题库中可用题目不足，请减少抽取数量或选择其他题库' 
        });
      }
    } catch (error: any) {
      console.error('Failed to extract questions:', error);
      clearInterval(progressInterval);
      setExtractionResult({ 
        success: false, 
        message: error.message || '抽取题目失败，请稍后重试' 
      });
    } finally {
      setIsExtractingQuestions(false);
      setTimeout(() => setExtractionProgress(0), 500);
    }
  };
  
  const handleCreateResource = async () => {
    if (!courseId) return;
    
    setCreatingResource(true);
    setCreateResourceError(null);
    
    try {
      if (resourceType === 'questionBank') {
        // 创建题库 - 复用 AdminCenter 中的逻辑
        const newBank = await questionBankApi.createQuestionBank({
          courseId // 后端会自动生成题库名称
        });
        
        // 乐观更新：立即添加新题库到列表
        if (newBank) {
          setQuestionBanks(prev => [...prev, {
            ...newBank,
            questionCount: 0,
            singleChoiceCount: 0,
            multipleChoiceCount: 0,
            trueFalseCount: 0,
            fillInBlankCount: 0,
            fillInBlankMultiCount: 0
          }]);
        }
        
        // 关闭模态框并重置表单
        setIsCreateModalOpen(false);
        setNewQuestionBankData({
          name: '',
          description: ''
        });
        
        // 后台同步题库列表
        await fetchQuestionBanksByCourse();
        
        alert('题库创建成功！');
      }
    } catch (error: any) {
      console.error('Failed to create resource:', error);
      setCreateResourceError(error.message || '创建资源失败，请重试');
      // 出错时重新加载题库列表
      await fetchQuestionBanksByCourse();
    } finally {
      setCreatingResource(false);
    }
  };

  // 编辑草稿考试
  const handleEditExam = async (exam: Exam) => {
    // 将考试数据填充到表单中
    const paperType = exam.examPaperType || 'online';
    setNewExamData({
      id: exam.id,
      title: exam.title,
      courseId: exam.courseId,
      questionBankId: exam.questionBankId || null,
      durationMinutes: exam.durationMinutes,
      allowedAttempts: exam.allowedAttempts,
      passingScore: exam.passingScore,
      deadline: formatDateForInput(new Date(exam.deadline)),
      requireCourseCompletion: exam.requireCourseCompletion || false,
      status: 'draft',
      questions: paperType === 'online' ? (exam.questions || []) : [],
      totalQuestions: exam.totalQuestions || (exam.questions?.length || 0),
      examPaperType: paperType,
      pdfUrl: exam.pdfUrl || null,
      scoreReleaseMode: exam.scoreReleaseMode || 'immediate',
    });
    setAnswerSheetQuestions(
      paperType === 'manual_upload'
        ? (exam.questions || []).map((q: Question) => ({ ...q, score: q.score || 10 }))
        : []
    );

    // 如果有课程ID，加载该课程的题库列表
    if (exam.courseId) {
      try {
        const data = await questionBankApi.getAllQuestionBanks({ courseId: exam.courseId }, 1, 100);
        setExamQuestionBanks(Array.isArray(data) ? data : (data.questionBanks || []));
      } catch (error) {
        console.error('Failed to load question banks for edit:', error);
      }
    }

    // 打开创建/编辑模态框
    setIsCreateModalOpen(true);
    setExamCreationStep('info');
  };

  // 查看考试详情
  const handleViewExamDetail = async (exam: Exam) => {
    setLoadingExamDetail(true);
    setParticipantTab('completed'); // 重置标签页到已完成
    try {
      // 使用 getExamDashboard 获取考试详情和统计数据
      const dashboardData = await examApi.getExamDashboard(exam.id);
      setSelectedExam(dashboardData.exam_info);
      
      // 设置已完成参与人员数据
      if (dashboardData.participants) {
        setExamParticipants(dashboardData.participants.completed_list || []);
      }
      
      // 从后端获取免考用户列表
      const exemptData = await examApi.getExemptUsers(exam.id);
      const exemptUsers = exemptData.exempts || [];
      const exemptUserIdsSet = new Set(exemptUsers.map((e: any) => String(e.userId)));
      
      // 从待考列表中分离出免考学员
      const pendingList = dashboardData.participants?.pending_list || [];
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
      
      // 设置统计数据 - 免考人员不计入涉及人数统计
      if (dashboardData.statistics) {
        setExamStatistics({
          ...dashboardData.statistics,
          totalParticipants: (dashboardData.statistics.totalParticipants || 0) - exemptList.length,
          exemptCount: exemptList.length,
          completed: dashboardData.statistics.completed || 0,
          averageScore: dashboardData.statistics.averageScore || 0,
          passRate: dashboardData.statistics.passRate || 0
        });
        setExamDeptStats(dashboardData.statistics.departmentStats || []);
      }
      
      setIsExamDetailModalOpen(true);
    } catch (error) {
      console.error('Failed to fetch exam detail:', error);
      alert('获取考试详情失败，请稍后重试');
    } finally {
      setLoadingExamDetail(false);
    }
  };
  
  // 打开延期模态框
  const handleOpenExtendDeadlineModal = (exam: Exam) => {
    setSelectedExam(exam);
    setNewDeadline(exam.deadline ? formatDateForInput(new Date(exam.deadline)) : formatDateForInput(new Date()));
    setIsExtendDeadlineModalOpen(true);
  };
  
  // 延期考试
  const handleExtendDeadline = async () => {
    if (!selectedExam || !newDeadline) return;
    
    try {
      await examApi.extendDeadline(selectedExam.id, { deadline: newDeadline });
      setIsExtendDeadlineModalOpen(false);
      fetchExamsByCourse();
      alert('考试截止日期已成功延期');
    } catch (error) {
      console.error('Failed to extend deadline:', error);
      alert('延期失败，请稍后重试');
    }
  };

  const handleDeleteResource = async (id: string) => {
    if (!confirm('确定要删除这个资源吗？')) return;
    
    try {
      if (resourceType === 'exam') {
        // 乐观更新：立即从列表中移除
        setExams(prev => prev.filter(exam => exam.id !== id));
        await examApi.deleteExam(id);
        // 后台同步
        await fetchExamsByCourse();
        alert('考试删除成功！');
      } else if (resourceType === 'questionBank') {
        // 乐观更新：立即从列表中移除
        setQuestionBanks(prev => prev.filter(bank => bank.id !== id));
        // 如果删除的是当前选中的题库，清空选中状态
        if (selectedQuestionBank?.id === id) {
          setSelectedQuestionBank(null);
          setBankQuestions([]);
        }
        await questionBankApi.deleteQuestionBank(id);
        // 后台同步
        await fetchQuestionBanksByCourse();
        alert('题库删除成功！');
      }
    } catch (error) {
      console.error('Failed to delete resource:', error);
      // 出错时重新加载数据
      if (resourceType === 'exam') {
        await fetchExamsByCourse();
      } else if (resourceType === 'questionBank') {
        await fetchQuestionBanksByCourse();
      }
      alert('删除失败，请稍后重试');
    }
  };

  // 加载题库题目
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

  // 处理题库题目类型变化
  const handleBankQuestionTypeChange = (type: 'single' | 'multiple' | 'judgment' | 'fill' | 'fill_multi') => {
    setSelectedQuestionType(type);
    if (selectedQuestionBank) {
      loadBankQuestions(selectedQuestionBank.id, type, true);
    }
  };

  // AI智能生成题库题目 - 使用真实步骤进度（根据题目数量动态调整时间）
  const handleGenerateBankQuestions = async () => {
    if (!selectedQuestionBank) return;
    
    setIsGeneratingBankQuestions(true);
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
      // 题目越多，每道题的平均时间稍微减少（批量生成效率更高），但总时间增加
      const efficiencyFactor = Math.max(0.65, 1 - (count - 1) * 0.03); // 最低0.65倍效率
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
    
    // 根据题型动态添加步骤 - 每个题型分为"准备"和"生成"两个阶段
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
      const timeMultipleChoice = calculateGenerationTime(countMultipleChoice);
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
        minDuration: timeMultipleChoice.minTime,
        maxDuration: timeMultipleChoice.maxTime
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
        message: `正在准备填空题（单空）模板...`,
        minDuration: 400,
        maxDuration: 800
      });
      currentProgress += progressPerType * 1.5;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在生成 ${countFillInBlank} 道填空题（单空）（调用AI模型）...`,
        minDuration: timeFillBlank.minTime,
        maxDuration: timeFillBlank.maxTime
      });
    }

    if (countFillInBlankMulti > 0) {
      const timeFillBlankMulti = calculateGenerationTime(countFillInBlankMulti);
      currentProgress += progressPerType;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在准备填空题（多空）模板...`,
        minDuration: 400,
        maxDuration: 800
      });
      currentProgress += progressPerType * 1.5;
      generationSteps.push({
        progress: Math.floor(currentProgress),
        message: `正在生成 ${countFillInBlankMulti} 道填空题（多空）（调用AI模型）...`,
        minDuration: timeFillBlankMulti.minTime,
        maxDuration: timeFillBlankMulti.maxTime
      });
    }

    // 最后阶段 - 根据总题目数量调整解析时间
    const totalQuestions = countChoice + countMultipleChoice + countTrueFalse + countFillInBlank + countFillInBlankMulti;
    const parseTime = Math.max(600, totalQuestions * 100); // 每道题100ms解析时间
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

      // 处理生成的题目
      const formattedQuestions = apiResponse.questions.map((q: any, idx: number) => {
        let normalizedType = q.type || 'single_choice';
        // 统一题型格式
        if (normalizedType === 'single' || normalizedType === 'single_choice') {
          normalizedType = 'single_choice';
        } else if (normalizedType === 'multiple' || normalizedType === 'multiple_choice') {
          normalizedType = 'multiple_choice';
        } else if (normalizedType === 'judgment' || normalizedType === 'true_false') {
          normalizedType = 'true_false';
        } else if (normalizedType === 'fill' || normalizedType === 'fill_in_the_blank_single') {
          normalizedType = 'fill_in_the_blank_single';
        } else if (normalizedType === 'fill_multi' || normalizedType === 'fill_in_the_blank_multi') {
          normalizedType = 'fill_in_the_blank_multi';
        }

        return {
          id: Date.now() + idx.toString(),
          text: q.text,
          type: normalizedType,
          options: q.options || [],
          correctAnswer: q.correctAnswer,
          analysis: q.analysis || ''
        };
      });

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
      // 调用AI生题API（与进度动画并行执行）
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
      
    } catch (error: any) {
      isCancelled = true;
      console.error('Failed to generate questions for bank:', error);
      setIsGeneratingBankQuestions(false);
    }
  };

  // 取消生成题库题目
  const handleCancelBankQuestionGeneration = () => {
    setIsCancelling(true);
    setTimeout(() => {
      setIsGeneratingBankQuestions(false);
      setGenerationProgress(0);
      setIsCancelling(false);
    }, 500);
  };
  
  // 题库卡片文档基于出题
  const handleGenerateBankQuestionsByDocuments = async () => {
    if (!selectedQuestionBank) return;
    
    if (bankSelectedDocuments.length === 0) {
      alert('请至少选择一个文档');
      return;
    }
    
    // 计算总题目数量
    const totalQuestions = bankQuestionConfig.questionTypes.reduce((sum, type) => sum + type.count, 0);
    if (totalQuestions === 0) {
      alert('请至少设置一种题型的数量');
      return;
    }
    
    // 更新总题目数量
    setBankQuestionConfig(prev => ({
      ...prev,
      totalQuestions
    }));
    
    setIsGeneratingBankByDocuments(true);

    try {
      // 构建问题类型对象，用于后端API
      const questionTypes: Record<string, number> = {};
      bankQuestionConfig.questionTypes.forEach(type => {
        questionTypes[type.type] = type.count;
      });

      const response = await examApi.generateQuestionsByDocuments({
        docIds: bankSelectedDocuments.map(doc => doc.id),
        totalQuestions: bankQuestionConfig.totalQuestions,
        userId: 'current-user-id', // 实际应用中应该从用户状态中获取
        questionTypes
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

  // 保存生成的题目到题库
  const saveGeneratedBankQuestions = async () => {
    if (!selectedQuestionBank || generatedBankQuestions.length === 0) return;
    
    // 1. 定义标准（确保统计和渲染完全同步）
    const typeRules = {
      single: ['single', 'single_choice'],
      multiple: ['multiple', 'multiple_choice'],
      judgment: ['judgment', 'true_false'],
      fill: ['fill', 'fill_in_the_blank_single'],
      fill_multi: ['fill_multi', 'fill_in_the_blank_multi']
    };

    try {
      // 标记正在处理，防止用户重复点击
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
      console.log('=== 保存题目调试开始 ===');
      console.log('selectedQuestionType:', selectedQuestionType);
      console.log('generatedBankQuestions:', generatedBankQuestions);
      
      if (selectedQuestionType) {
        const validTypes = typeRules[selectedQuestionType] || [];
        console.log('validTypes:', validTypes);
        
        // 生成唯一批次ID，防止重复添加
        const batchId = Date.now();
        
        // 筛选出需要添加的题目（在 setBankQuestions 外部准备数据）
        const matchedQuestions = generatedBankQuestions.filter(q => {
          const isMatch = validTypes.includes(q.type);
          console.log(`题目 "${q.text?.substring(0, 20)}..." 类型: ${q.type}, 匹配: ${isMatch}`);
          return isMatch;
        });

        console.log('matchedQuestions 数量:', matchedQuestions.length);

        if (matchedQuestions.length > 0) {
          // 使用函数式更新，确保拿到最新的 prev
          setBankQuestions(prev => {
            console.log('setBankQuestions 执行，prev 长度:', prev.length);
            const existingIds = new Set(prev.map(item => item.id));
            
            // 在回调内部生成新的题目对象，避免闭包问题
            const questionsToAdd = matchedQuestions.map((q, index) => ({
              ...JSON.parse(JSON.stringify(q)), // 彻底深拷贝，切断一切旧引用
              id: q.id || `temp-${batchId}-${index}-${Math.random().toString(36).substr(2, 9)}`,
              questionBankId: selectedQuestionBank.id,
              _batchId: batchId // 标记批次，用于去重
            }));
            
            // 只检查id去重，不检查batchId，因为同一批次的题目应该有相同的batchId
            const filteredNew = questionsToAdd.filter(q => {
              const isDuplicate = existingIds.has(q.id);
              if (isDuplicate) {
                console.log(`跳过重复题目: ${q.id}`);
              }
              return !isDuplicate;
            });
            console.log('filteredNew 数量:', filteredNew.length);
            console.log('正在将新题目注入 UI:', filteredNew);
            return [...filteredNew, ...prev]; // 新题目排在最前面
          });
        } else {
          console.log('没有匹配的题目需要添加');
        }
      } else {
        console.log('selectedQuestionType 为空，跳过题目列表更新');
      }
      console.log('=== 保存题目调试结束 ===');

      // 6. 清理生成区
      setGeneratedBankQuestions([]);
      setShowGenerateQuestionsModal(false);

      // 7. 【关键逻辑】延迟同步
      // 不要立即 loadBankQuestions，因为后端写入可能有延迟
      // 先让用户看到乐观更新的结果，3秒后再悄悄同步真实 ID
      // 使用 forceRefresh=true 强制刷新缓存，避免获取旧数据
      setTimeout(() => {
        fetchQuestionBanksByCourse();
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

  // 保存手动添加的题目到题库
  const saveNewBankQuestion = async () => {
    if (!selectedQuestionBank || !newBankQuestion.text || !newBankQuestion.correctAnswer) return;
    
    try {
      await questionBankApi.addQuestionToBank(selectedQuestionBank.id, [newBankQuestion]);
      
      // 乐观更新：立即更新当前选中的题库
      const typeKey = newBankQuestion.type === 'single_choice' ? 'single' :
                     newBankQuestion.type === 'multiple_choice' ? 'multiple' :
                     newBankQuestion.type === 'true_false' ? 'judgment' :
                     newBankQuestion.type === 'fill_in_the_blank_multi' ? 'fill_multi' : 'fill';
      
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
      
      // 如果当前显示的类型与新增题目类型匹配，立即添加到列表
      if (selectedQuestionType) {
        const typeMap: Record<string, string> = {
          'single': 'single_choice',
          'multiple': 'multiple_choice',
          'judgment': 'true_false',
          'fill': 'fill_in_the_blank_single',
          'fill_multi': 'fill_in_the_blank_multi'
        };
        if (typeMap[selectedQuestionType] === newBankQuestion.type) {
          // 创建新题目对象，包含临时ID（深拷贝避免引用问题）
          const newQuestion = {
            ...JSON.parse(JSON.stringify(newBankQuestion)),
            id: `temp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            questionBankId: selectedQuestionBank.id
          };
          // 乐观更新：立即添加到当前显示列表
          setBankQuestions(prev => [newQuestion, ...prev]);
        }
        
        // 延迟同步：3秒后使用强制刷新获取真实数据
        setTimeout(() => {
          loadBankQuestions(selectedQuestionBank.id, selectedQuestionType, true);
        }, 3000);
      }
      
      // 关闭模态框并重置状态
      setShowAddBankQuestionModal(false);
      setNewBankQuestion({
        id: '',
        text: '',
        type: 'single_choice',
        options: ['', '', '', ''],
        correctAnswer: '',
        analysis: ''
      });
      
      // 后台同步题库列表
      fetchQuestionBanksByCourse();
      
      alert('题目添加成功！');
    } catch (error) {
      console.error('Failed to save new question to bank:', error);
      alert('保存失败，请检查网络');
      // 失败后才进行 fetch 以恢复数据
      fetchQuestionBanksByCourse();
      if (selectedQuestionType) {
        loadBankQuestions(selectedQuestionBank.id, selectedQuestionType, true);
      }
      alert('添加题目失败，请重试。');
    }
  };

  // 从题库中移除题目
  const removeBankQuestion = async (questionId: string) => {
    if (!selectedQuestionBank) return;
    
    // 确认删除
    const confirmed = window.confirm('确定要删除这道题目吗？此操作不可恢复。');
    if (!confirmed) return;
    
    // 找到要删除的题目以获取其类型
    const questionToRemove = bankQuestions.find(q => q.id === questionId);
    
    try {
      await questionBankApi.removeQuestionFromBank(selectedQuestionBank.id, questionId);
      
      // 乐观更新：立即从题目列表中移除
      setBankQuestions(prev => prev.filter(q => q.id !== questionId));
      
      // 乐观更新：立即更新当前选中的题库数量
      if (questionToRemove) {
        const typeKey = questionToRemove.type === 'single_choice' ? 'single' :
                       questionToRemove.type === 'multiple_choice' ? 'multiple' :
                       questionToRemove.type === 'true_false' ? 'judgment' :
                       questionToRemove.type === 'fill_in_the_blank_multi' ? 'fill_multi' : 'fill';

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
          // 同时更新 questionStats，这是侧边栏显示的数量来源
          questionStats: {
            ...selectedQuestionBank.questionStats,
            [typeKey]: Math.max((selectedQuestionBank.questionStats?.[typeKey] || 0) - 1, 0),
            total: Math.max((selectedQuestionBank.questionStats?.total || 0) - 1, 0)
          }
        };
        setSelectedQuestionBank(updatedBank);
        
        // 乐观更新：立即更新题库列表中的题目数量
        setQuestionBanks(prev => prev.map(bank => 
          bank.id === selectedQuestionBank.id 
            ? updatedBank
            : bank
        ));
      }
      
      // 后台同步题库列表
      await fetchQuestionBanksByCourse();

      // 清除题目列表缓存，确保后续请求不命中旧数据
      clearRequestCache('/question-banks');

      alert('题目删除成功！');
    } catch (error) {
      console.error('Failed to remove question from bank:', error);
      // 出错时重新加载题库数据
      clearRequestCache('/question-banks');
      await fetchQuestionBanksByCourse();
      if (selectedQuestionType) {
        loadBankQuestions(selectedQuestionBank.id, selectedQuestionType, true);
      }
      alert('删除题目失败，请重试。');
    }
  };

  // 开始编辑题目
  const startEditQuestion = (question: Question) => {
    setEditingQuestionId(question.id);
    setEditingQuestionData({ ...question });
  };

  // 取消编辑题目
  const cancelEditQuestion = () => {
    setEditingQuestionId(null);
    setEditingQuestionData(null);
  };

  // 保存编辑后的题目
  const saveEditQuestion = async () => {
    if (!selectedQuestionBank || !editingQuestionId || !editingQuestionData) return;

    setIsSavingQuestion(true);
    try {
      await questionBankApi.updateQuestionInBank(
        selectedQuestionBank.id,
        editingQuestionId,
        editingQuestionData
      );

      // 乐观更新：立即更新题目列表
      setBankQuestions(prev =>
        prev.map(q =>
          q.id === editingQuestionId ? { ...editingQuestionData } : q
        )
      );

      // 清除编辑状态
      setEditingQuestionId(null);
      setEditingQuestionData(null);

      // 强制刷新题目列表以确保数据同步
      await loadBankQuestions(selectedQuestionBank.id, selectedQuestionType, true);

      alert('题目更新成功！');
    } catch (error) {
      console.error('Failed to update question:', error);
      alert('更新题目失败，请重试。');
    } finally {
      setIsSavingQuestion(false);
    }
  };

  // 更新编辑中的题目字段
  const updateEditingQuestionField = (field: keyof Question, value: any) => {
    if (!editingQuestionData) return;
    setEditingQuestionData(prev => prev ? { ...prev, [field]: value } : null);
  };

  // 更新编辑中的题目选项
  const updateEditingQuestionOption = (index: number, value: string) => {
    if (!editingQuestionData) return;
    const newOptions = [...editingQuestionData.options];
    newOptions[index] = value;
    setEditingQuestionData(prev => prev ? { ...prev, options: newOptions } : null);
  };

  if (!open || !courseId || !resourceType) return null;

  const currentCourse = courses[0];
  const title = resourceType === 'exam' ? '考试管理' : '题库管理';
  const subtitle = currentCourse ? `《${currentCourse.title}》关联${resourceType === 'exam' ? '考试' : '题库'}` : `课程ID: ${courseId} 关联${resourceType === 'exam' ? '考试' : '题库'}`;

  return (
    <div className="fixed inset-0 flex items-center justify-end z-50" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
      <div className="bg-white w-full max-w-3xl h-full flex flex-col animate-fade-in" style={{ boxShadow: '-8px 0 32px rgba(196, 30, 58, 0.1)' }}>
        {/* Drawer Header */}
        <div className="p-6 flex justify-between items-center" style={{ borderBottom: '1px solid rgba(196, 30, 58, 0.1)', background: 'linear-gradient(135deg, #fdf8f8 0%, #f5eded 100%)' }}>
          <div>
            <h2 className="text-xl font-bold" style={{ color: '#2d1810' }}>{title}</h2>
            {subtitle && <p className="text-sm mt-1" style={{ color: '#d4a5a5' }}>{subtitle}</p>}
          </div>
          <button 
            onClick={onClose}
            className="transition-colors hover:opacity-70"
            style={{ color: '#c41e3a' }}
          >
            <i className="fas fa-times text-xl"></i>
          </button>
        </div>

        {/* Drawer Content */}
        <div className="flex-1 p-6 overflow-auto" style={{ background: 'linear-gradient(135deg, #fdf8f8 0%, #ffffff 100%)' }}>
          {/* Action Bar */}
          <div className="mb-6 flex justify-between items-center">
            <p className="text-sm" style={{ color: '#d4a5a5' }}>
              {resourceType === 'exam' ? '管理该课程的考试，每门课程可以有多门考试' : '管理该课程的题库，支持多种题型'}
            </p>
            <button
              onClick={() => {
                setIsCreateModalOpen(true);
                if (resourceType === 'exam') {
                  resetExamForm();
                }
              }}
              className="px-4 py-2 rounded-md text-sm font-medium transition-all hover:-translate-y-0.5"
              style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white', boxShadow: '0 4px 12px rgba(196, 30, 58, 0.3)' }}
            >
              <i className="fas fa-plus mr-2"></i> 新建{resourceType === 'exam' ? '考试' : '题库'}
            </button>
          </div>

          {/* Resource List */}
          {loading ? (
            <div className="flex items-center justify-center h-32">
              <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2" style={{ borderColor: '#c41e3a' }}></div>
            </div>
          ) : resourceType === 'exam' ? (
            <div className="space-y-4">
              {exams.length > 0 ? (
                exams.map(exam => (
                  <div key={exam.id} className="bg-white p-4 rounded-lg transition-all hover:shadow-md" style={{ border: '1px solid rgba(196, 30, 58, 0.1)' }}>
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="font-medium" style={{ color: '#2d1810' }}>{exam.title}</h3>
                        <div className="mt-2 flex flex-wrap gap-4 text-sm" style={{ color: '#5a3a3a' }}>
                          <span><i className="far fa-clock mr-1" style={{ color: '#c41e3a' }}></i> {exam.durationMinutes} 分钟</span>
                          <span><i className="far fa-question-circle mr-1" style={{ color: '#c41e3a' }}></i> {exam.totalQuestions || 0} 题</span>
                          <span><i className="fas fa-redo mr-1" style={{ color: '#c41e3a' }}></i> {exam.allowedAttempts} 次尝试</span>
                          <span><i className="fas fa-target mr-1" style={{ color: '#c41e3a' }}></i> {exam.passingScore} 分及格</span>
                          <span><i className="fas fa-calendar-alt mr-1" style={{ color: '#c41e3a' }}></i> {new Date(exam.deadline).toLocaleString()}</span>
                          <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                            exam.status === 'draft'
                              ? 'bg-yellow-100 text-yellow-800'
                              : exam.derivedStatus === 'In Progress'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-gray-100 text-gray-800'
                          }`}>
                            {exam.status === 'draft' ? '草稿' : exam.derivedStatus === 'In Progress' ? '进行中' : '已结束'}
                          </span>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        {exam.status === 'draft' && (
                          <button
                            onClick={() => handleEditExam(exam)}
                            className="transition-colors hover:opacity-70"
                            style={{ color: '#c41e3a' }}
                            title="编辑"
                          >
                            <i className="fas fa-edit"></i>
                          </button>
                        )}
                        <button
                          onClick={() => handleViewExamDetail(exam)}
                          className="transition-colors hover:opacity-70"
                          style={{ color: '#d4a5a5' }}
                          title="查看详情"
                        >
                          <i className="fas fa-eye"></i>
                        </button>
                        {exam.status !== 'draft' && (
                          <button
                            onClick={() => handleOpenExtendDeadlineModal(exam)}
                            className="transition-colors hover:opacity-70"
                            style={{ color: '#22c55e' }}
                            title="延期"
                          >
                            <i className="fas fa-calendar-plus"></i>
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteResource(exam.id)}
                          className="transition-colors hover:opacity-70"
                          style={{ color: '#ef4444' }}
                          title="删除"
                        >
                          <i className="fas fa-trash-alt"></i>
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-12 text-center rounded-lg border border-dashed" style={{ background: 'rgba(196, 30, 58, 0.03)', borderColor: 'rgba(196, 30, 58, 0.15)' }}>
                  <i className="fas fa-clipboard-list text-4xl mb-4" style={{ color: '#d4a5a5' }}></i>
                  <p style={{ color: '#d4a5a5' }}>暂无关联考试</p>
                  <p className="text-sm mt-1" style={{ color: '#d4a5a5', opacity: 0.7 }}>点击上方按钮创建新考试</p>
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 overflow-auto">
              {questionBanks.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {questionBanks.map((bank, index) => (
                    <div
                      key={bank.id}
                      className="bg-white rounded-lg p-4 shadow-sm transition-all cursor-pointer hover:shadow-md"
                      style={{ border: '1px solid rgba(196, 30, 58, 0.1)' }}
                      onClick={async () => {
                        setSelectedQuestionBank(bank);
                        setCurrentBankId(bank.id);
                        setSelectedQuestionType('single');
                        setShowQuestionBankDetails(true);
                        await loadBankQuestions(bank.id, 'single', true);
                      }}
                    >
                      <div className="flex justify-between items-start mb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-medium" style={{ background: 'rgba(196, 30, 58, 0.1)', color: '#c41e3a' }}>
                              {index + 1}
                            </span>
                            <h3 className="text-lg font-semibold" style={{ color: '#2d1810' }}>{bank.name}</h3>
                          </div>
                          <p className="text-sm mt-1" style={{ color: '#d4a5a5' }}>关联课程: {bank.course?.title || '当前课程'}</p>
                          <p className="text-xs mt-1" style={{ color: '#d4a5a5', opacity: 0.7 }}>题库ID: {bank.id ? bank.id.substring(0, 8) : '未知'}</p>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteResource(bank.id);
                          }}
                          className="transition-colors hover:opacity-70"
                          style={{ color: '#ef4444' }}
                        >
                          <i className="fas fa-trash-alt"></i>
                        </button>
                      </div>

                      <div className="pt-3 mt-3" style={{ borderTop: '1px solid rgba(196, 30, 58, 0.08)' }}>
                        <h4 className="text-sm font-medium mb-2" style={{ color: '#5a3a3a' }}>题目分布</h4>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="rounded-md p-2 text-sm" style={{ background: 'rgba(196, 30, 58, 0.05)' }}>
                            <span style={{ color: '#d4a5a5' }}>单选题:</span>
                            <span className="font-medium ml-1" style={{ color: '#2d1810' }}>{bank.questionStats?.single || 0}</span>
                          </div>
                          <div className="rounded-md p-2 text-sm" style={{ background: 'rgba(196, 30, 58, 0.05)' }}>
                            <span style={{ color: '#d4a5a5' }}>多选题:</span>
                            <span className="font-medium ml-1" style={{ color: '#2d1810' }}>{bank.questionStats?.multiple || 0}</span>
                          </div>
                          <div className="rounded-md p-2 text-sm" style={{ background: 'rgba(196, 30, 58, 0.05)' }}>
                            <span style={{ color: '#d4a5a5' }}>判断题:</span>
                            <span className="font-medium ml-1" style={{ color: '#2d1810' }}>{bank.questionStats?.judgment || 0}</span>
                          </div>
                          <div className="rounded-md p-2 text-sm" style={{ background: 'rgba(196, 30, 58, 0.05)' }}>
                            <span style={{ color: '#d4a5a5' }}>填空（单空）:</span>
                            <span className="font-medium ml-1" style={{ color: '#2d1810' }}>{bank.questionStats?.fill || 0}</span>
                          </div>
                          <div className="rounded-md p-2 text-sm" style={{ background: 'rgba(196, 30, 58, 0.05)' }}>
                            <span style={{ color: '#d4a5a5' }}>填空（多空）:</span>
                            <span className="font-medium ml-1" style={{ color: '#2d1810' }}>{bank.questionStats?.fill_multi || 0}</span>
                          </div>
                        </div>
                        <div className="text-right text-xs mt-2" style={{ color: '#d4a5a5' }}>
                          总计: {bank.questionStats?.total || bank.totalQuestions || 0} 题
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-12 text-center rounded-lg border border-dashed" style={{ background: 'rgba(196, 30, 58, 0.03)', borderColor: 'rgba(196, 30, 58, 0.15)' }}>
                  <i className="fas fa-question-circle text-4xl mb-4" style={{ color: '#d4a5a5' }}></i>
                  <p style={{ color: '#d4a5a5' }}>暂无关联题库</p>
                  <p className="text-sm mt-1" style={{ color: '#d4a5a5', opacity: 0.7 }}>点击上方按钮创建新题库</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Create Modal */}
        {isCreateModalOpen && !isExamModalMinimized && (
          <div className="fixed inset-0 flex items-center justify-center z-50 overflow-y-auto" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
            <div className="bg-white rounded-xl p-6 max-w-2xl w-full max-h-[90vh] flex flex-col animate-fade-in" style={{ boxShadow: '0 24px 64px rgba(196, 30, 58, 0.15)' }}>
              <div className="flex-1 overflow-y-auto">
              {resourceType === 'exam' ? (
                /* 考试创建/编辑多步骤表单 */
                <>
                  {/* Step Navigation */}
                  <div className="mb-6">
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-lg font-semibold" style={{ color: '#2d1810' }}>
                        {newExamData.id ? '编辑考试' : (
                          <>
                            {examCreationStep === 'info' && '1. 配置考试信息'}
                            {examCreationStep === 'questions' && '2. 配置题目'}
                            {examCreationStep === 'publish' && '3. 发布考试'}
                          </>
                        )}
                      </h3>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setIsExamModalMinimized(true)}
                          className="w-8 h-8 flex items-center justify-center rounded-full transition-colors"
                          style={{ background: 'rgba(34, 197, 94, 0.1)', color: '#22c55e' }}
                          title="缩小"
                        >
                          <i className="fas fa-minus text-xs"></i>
                        </button>
                        <button
                          onClick={() => {
                            if (confirm('确定要关闭吗？')) {
                              setIsCreateModalOpen(false);
                              resetExamForm();
                            }
                          }}
                          className="w-8 h-8 flex items-center justify-center rounded-full transition-colors"
                          style={{ background: 'rgba(196, 30, 58, 0.1)', color: '#c41e3a' }}
                          title="关闭"
                        >
                          <i className="fas fa-times text-sm"></i>
                        </button>
                      </div>
                    </div>
                    <div className="w-full rounded-full h-2.5" style={{ background: 'rgba(196, 30, 58, 0.1)' }}>
                      <div
                        className="h-2.5 rounded-full"
                        style={{
                          background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)',
                          width: examCreationStep === 'info' ? '33.33%' :
                                 examCreationStep === 'questions' ? '66.66%' : '100%'
                        }}
                      ></div>
                    </div>
                    <div className="flex justify-between mt-2 text-xs" style={{ color: '#d4a5a5' }}>
                      <span className={examCreationStep === 'info' ? 'font-medium' : ''} style={examCreationStep === 'info' ? { color: '#c41e3a' } : {}}>
                        考试信息
                      </span>
                      <span className={examCreationStep === 'questions' ? 'font-medium' : ''} style={examCreationStep === 'questions' ? { color: '#c41e3a' } : {}}>
                        题目配置
                      </span>
                      <span className={examCreationStep === 'publish' ? 'font-medium' : ''} style={examCreationStep === 'publish' ? { color: '#c41e3a' } : {}}>
                        发布考试
                      </span>
                    </div>
                  </div>
                  
                  {/* Error Message */}
                  {createResourceError && (
                    <div className="mb-4 p-3 rounded-md text-sm" style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a', border: '1px solid rgba(196, 30, 58, 0.2)' }}>
                      {createResourceError}
                    </div>
                  )}
                  
                  {/* Step Content */}
                  {examCreationStep === 'info' && (
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium mb-1" style={{ color: '#2d1810' }}>考试名称</label>
                        <input
                          type="text"
                          value={newExamData.title}
                          onChange={(e) => setNewExamData({...newExamData, title: e.target.value})}
                          placeholder="请输入考试名称"
                          className="w-full px-3 py-2 border rounded-md focus:outline-none transition-colors"
                          style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                          onFocus={(e) => e.target.style.borderColor = '#c41e3a'}
                          onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'}
                          required
                        />
                      </div>

                      {/* 关联题库 */}
                      <div>
                        <label className="block text-sm font-medium mb-1" style={{ color: '#2d1810' }}>关联题库（可选）</label>
                        <select
                          value={newExamData.questionBankId || ''}
                          onChange={(e) => setNewExamData({...newExamData, questionBankId: e.target.value || null})}
                          className="w-full px-3 py-2 border rounded-md focus:outline-none transition-colors"
                          style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                        >
                          <option value="">选择题库</option>
                          {examQuestionBanks.map(bank => (
                            <option key={bank.id} value={bank.id}>
                              {bank.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* 考试时长 */}
                      <div>
                        <label className="block text-sm font-medium mb-1" style={{ color: '#2d1810' }}>考试时长（分钟）</label>
                        <input
                          type="number"
                          value={newExamData.durationMinutes}
                          onChange={(e) => setNewExamData({...newExamData, durationMinutes: Number(e.target.value)})}
                          className="w-full px-3 py-2 border rounded-md focus:outline-none transition-colors"
                          style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                          onFocus={(e) => e.target.style.borderColor = '#c41e3a'}
                          onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'}
                          min="1"
                        />
                      </div>

                      {/* 允许尝试次数 */}
                      <div>
                        <label className="block text-sm font-medium mb-1" style={{ color: '#2d1810' }}>允许尝试次数</label>
                        <input
                          type="number"
                          value={newExamData.allowedAttempts}
                          onChange={(e) => setNewExamData({...newExamData, allowedAttempts: Number(e.target.value)})}
                          className="w-full px-3 py-2 border rounded-md focus:outline-none transition-colors"
                          style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                          onFocus={(e) => e.target.style.borderColor = '#c41e3a'}
                          onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'}
                          min="1"
                        />
                      </div>

                      {/* 及格分数 */}
                      <div>
                        <label className="block text-sm font-medium mb-1" style={{ color: '#2d1810' }}>及格分数</label>
                        <input
                          type="number"
                          value={newExamData.passingScore}
                          onChange={(e) => setNewExamData({...newExamData, passingScore: Number(e.target.value)})}
                          className="w-full px-3 py-2 border rounded-md focus:outline-none transition-colors"
                          style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                          onFocus={(e) => e.target.style.borderColor = '#c41e3a'}
                          onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'}
                          min="1"
                          max="100"
                        />
                      </div>

                      {/* 截止日期 */}
                      <div>
                        <label className="block text-sm font-medium mb-1" style={{ color: '#2d1810' }}>截止日期</label>
                        <input
                          type="datetime-local"
                          value={newExamData.deadline}
                          onChange={(e) => setNewExamData({...newExamData, deadline: e.target.value})}
                          className="w-full px-3 py-2 border rounded-md focus:outline-none transition-colors"
                          style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                          onFocus={(e) => e.target.style.borderColor = '#c41e3a'}
                          onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'}
                        />
                      </div>

                      {/* 需要课程完成 */}
                      <div className="flex items-center">
                        <input
                          type="checkbox"
                          id="requireCourseCompletion"
                          checked={newExamData.requireCourseCompletion}
                          onChange={(e) => setNewExamData({...newExamData, requireCourseCompletion: e.target.checked})}
                          className="h-4 w-4 rounded"
                          style={{ accentColor: '#c41e3a' }}
                        />
                        <label htmlFor="requireCourseCompletion" className="ml-2 block text-sm" style={{ color: '#2d1810' }}>
                          需要完成课程才能参加考试
                        </label>
                      </div>

                      {/* 成绩发布方式 */}
                      <div>
                        <label className="block text-sm font-medium mb-2" style={{ color: '#2d1810' }}>成绩发布方式</label>
                        <div className="flex gap-4">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="radio"
                              name="scoreReleaseMode"
                              value="immediate"
                              checked={newExamData.scoreReleaseMode === 'immediate'}
                              onChange={(e) => setNewExamData({...newExamData, scoreReleaseMode: e.target.value as 'immediate' | 'manual_review'})}
                              className="h-4 w-4"
                              style={{ accentColor: '#c41e3a' }}
                            />
                            <span className="text-sm" style={{ color: '#2d1810' }}>即时发布</span>
                            <span className="text-xs" style={{ color: '#d4a5a5' }}>学员交卷后立即显示成绩</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="radio"
                              name="scoreReleaseMode"
                              value="manual_review"
                              checked={newExamData.scoreReleaseMode === 'manual_review'}
                              onChange={(e) => setNewExamData({...newExamData, scoreReleaseMode: e.target.value as 'immediate' | 'manual_review'})}
                              className="h-4 w-4"
                              style={{ accentColor: '#c41e3a' }}
                            />
                            <span className="text-sm" style={{ color: '#2d1810' }}>人工审核</span>
                            <span className="text-xs" style={{ color: '#d4a5a5' }}>管理员审核后发布成绩</span>
                          </label>
                        </div>
                      </div>
                    </div>
                  )}
                  
                  {examCreationStep === 'questions' && (
                    <div className="space-y-6">
                      {/* 考卷类型切换 */}
                      <div className="p-4 rounded-md" style={{ background: 'rgba(196, 30, 58, 0.05)', border: '1px solid rgba(196, 30, 58, 0.1)' }}>
                        <h4 className="font-medium mb-3" style={{ color: '#c41e3a' }}>考卷类型</h4>
                        <div className="flex gap-4">
                          <button
                            onClick={() => setNewExamData({ ...newExamData, examPaperType: 'online' })}
                            className={`flex-1 px-4 py-3 rounded-lg border-2 text-sm font-medium transition-all ${
                              newExamData.examPaperType === 'online'
                                ? 'border-crimson text-crimson'
                                : 'border-gray-200 text-gray-500 hover:border-gray-300'
                            }`}
                            style={newExamData.examPaperType === 'online' ? { borderColor: '#c41e3a', color: '#c41e3a' } : {}}
                          >
                            <i className="fas fa-laptop mr-2"></i>在线出题
                          </button>
                          <button
                            onClick={() => setNewExamData({ ...newExamData, examPaperType: 'manual_upload' })}
                            className={`flex-1 px-4 py-3 rounded-lg border-2 text-sm font-medium transition-all ${
                              newExamData.examPaperType === 'manual_upload'
                                ? 'border-crimson text-crimson'
                                : 'border-gray-200 text-gray-500 hover:border-gray-300'
                            }`}
                            style={newExamData.examPaperType === 'manual_upload' ? { borderColor: '#c41e3a', color: '#c41e3a' } : {}}
                          >
                            <i className="fas fa-file-upload mr-2"></i>手动上传
                          </button>
                        </div>
                      </div>

                      {newExamData.examPaperType === 'online' && (
                        <div className="space-y-6">

                      {/* AI 智能出题 */}
                      <div className="bg-white rounded-2xl shadow-sm p-6 mb-6" style={{ border: '1px solid rgba(196, 30, 58, 0.1)' }}>
                           <div className="flex justify-between items-center mb-4">
                              <h5 className="text-md font-bold flex items-center gap-2" style={{ color: '#2d1810' }}>
                                 <i className="fas fa-magic" style={{ color: '#c41e3a' }}></i> AI 智能出题
                              </h5>
                           </div>

                           {/* 出题方式选项卡 */}
                           <div className="mb-6" style={{ borderBottom: '1px solid rgba(196, 30, 58, 0.1)' }}>
                             <ul className="flex space-x-6">
                               <li>
                                 <button
                                   onClick={() => setActiveGenerationTab('folder')}
                                   className={`px-1 py-3 text-sm font-medium border-b-2 transition-colors ${activeGenerationTab === 'folder'
                                     ? 'border-crimson text-crimson'
                                     : 'border-transparent hover:border-gray-300'}`}
                                   style={activeGenerationTab === 'folder' ? { color: '#c41e3a', borderColor: '#c41e3a' } : { color: '#d4a5a5' }}
                                 >
                                   基于课程文件夹
                                 </button>
                               </li>
                               <li>
                                 <button
                                   onClick={() => setActiveGenerationTab('document')}
                                   className={`px-1 py-3 text-sm font-medium border-b-2 transition-colors ${activeGenerationTab === 'document'
                                     ? 'border-crimson text-crimson'
                                     : 'border-transparent hover:border-gray-300'}`}
                                   style={activeGenerationTab === 'document' ? { color: '#c41e3a', borderColor: '#c41e3a' } : { color: '#d4a5a5' }}
                                 >
                                   基于指定文档
                                 </button>
                               </li>
                             </ul>
                           </div>
                           
                           {/* 基于课程文件夹出题 */}
                           {activeGenerationTab === 'folder' && (
                             <div>
                               <div className="grid grid-cols-5 gap-4">
                                 <div>
                                   <label className="block text-xs font-bold mb-1" style={{ color: '#d4a5a5' }}>单选题</label>
                                   <input type="number" min="0" value={countChoice} onChange={e => setCountChoice(Number(e.target.value))} className="w-full border rounded p-2 text-sm outline-none transition-colors" style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }} onFocus={(e) => e.target.style.borderColor = '#c41e3a'} onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'} disabled={isGeneratingQuestions} />
                                 </div>
                                 <div>
                                   <label className="block text-xs font-bold mb-1" style={{ color: '#d4a5a5' }}>多选题</label>
                                   <input type="number" min="0" value={countMultipleChoice} onChange={e => setCountMultipleChoice(Number(e.target.value))} className="w-full border rounded p-2 text-sm outline-none transition-colors" style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }} onFocus={(e) => e.target.style.borderColor = '#c41e3a'} onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'} disabled={isGeneratingQuestions} />
                                 </div>
                                 <div>
                                   <label className="block text-xs font-bold mb-1" style={{ color: '#d4a5a5' }}>判断题</label>
                                   <input type="number" min="0" value={countTrueFalse} onChange={e => setCountTrueFalse(Number(e.target.value))} className="w-full border rounded p-2 text-sm outline-none transition-colors" style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }} onFocus={(e) => e.target.style.borderColor = '#c41e3a'} onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'} disabled={isGeneratingQuestions} />
                                 </div>
                                 <div>
                                   <label className="block text-xs font-bold mb-1" style={{ color: '#d4a5a5' }}>填空（单空）</label>
                                   <input type="number" min="0" value={countFillInBlank} onChange={e => setCountFillInBlank(Number(e.target.value))} className="w-full border rounded p-2 text-sm outline-none transition-colors" style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }} onFocus={(e) => e.target.style.borderColor = '#c41e3a'} onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'} disabled={isGeneratingQuestions} />
                                 </div>
                                 <div>
                                   <label className="block text-xs font-bold mb-1" style={{ color: '#d4a5a5' }}>填空（多空）</label>
                                   <input type="number" min="0" value={countFillInBlankMulti} onChange={e => setCountFillInBlankMulti(Number(e.target.value))} className="w-full border rounded p-2 text-sm outline-none transition-colors" style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }} onFocus={(e) => e.target.style.borderColor = '#c41e3a'} onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'} disabled={isGeneratingQuestions} />
                                 </div>
                               </div>

                               <div className="mt-4 flex justify-end">
                                 <button
                                     onClick={handleGenerateQuestions}
                                     disabled={isGeneratingQuestions || !courseId}
                                     className="px-6 py-2 rounded-lg shadow-md transition-all flex items-center gap-2 text-sm font-medium hover:-translate-y-0.5 disabled:opacity-70 disabled:cursor-not-allowed"
                                     style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white', boxShadow: '0 4px 12px rgba(196, 30, 58, 0.3)' }}
                                 >
                                     {isGeneratingQuestions ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="fas fa-bolt"></i>}
                                     生成题目
                                 </button>
                               </div>

                               {/* 生成进度 */}
                              {isGeneratingQuestions && (
                                <div className="mt-4">
                                  <div className="flex justify-between items-center mb-1">
                                    <span className="text-sm" style={{ color: '#d4a5a5' }}>{generationStepMessage || '准备中...'}</span>
                                    <span className="text-sm font-medium" style={{ color: '#c41e3a' }}>{generationProgress}%</span>
                                  </div>
                                  <div className="w-full rounded-full h-2.5" style={{ background: 'rgba(196, 30, 58, 0.1)' }}>
                                    <div className="h-2.5 rounded-full transition-all duration-500" style={{ width: `${generationProgress}%`, background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}></div>
                                  </div>
                                  <div className="mt-2 flex justify-center">
                                    <button
                                      onClick={handleCancelGeneration}
                                      disabled={isCancelling}
                                      className="text-sm transition-colors hover:opacity-80"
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
                           {activeGenerationTab === 'document' && (
                             <div className="space-y-6">
                               {/* 文档选择器 */}
                               <div>
                                 <div className="flex justify-between items-center mb-3">
                                   <h6 className="text-sm font-medium" style={{ color: '#2d1810' }}>选择文档</h6>
                                   <button
                                     onClick={() => setShowDocumentSelector(true)}
                                     className="text-sm transition-colors hover:opacity-80"
                                     style={{ color: '#c41e3a' }}
                                   >
                                     <i className="fas fa-folder-open mr-1"></i> 选择文档
                                   </button>
                                 </div>
                                 <div className="rounded-lg p-4 min-h-[120px]" style={{ background: 'rgba(196, 30, 58, 0.03)' }}>
                                   {selectedDocuments.length === 0 ? (
                                     <div className="text-center py-4" style={{ color: '#d4a5a5' }}>
                                       <i className="fas fa-file-alt text-2xl mb-2" style={{ opacity: 0.5 }}></i>
                                       <p className="text-sm">未选择文档，请点击上方按钮选择</p>
                                     </div>
                                   ) : (
                                     <div className="space-y-2">
                                       {selectedDocuments.map((doc, index) => (
                                         <div key={doc.id} className="flex justify-between items-center p-2 bg-white rounded" style={{ border: '1px solid rgba(196, 30, 58, 0.1)' }}>
                                           <div className="flex items-center gap-2">
                                             <i className="fas fa-file-text" style={{ color: '#c41e3a' }}></i>
                                             <span className="text-sm font-medium truncate max-w-[200px]" style={{ color: '#2d1810' }}>{doc.name}</span>
                                           </div>
                                           <div className="flex items-center gap-3">
                                             <div className="flex items-center gap-2">
                                               <label className="text-xs" style={{ color: '#d4a5a5' }}>权重:</label>
                                               <input
                                                 type="number"
                                                 min="1"
                                                 max="10"
                                                 value={doc.weight || 1}
                                                 onChange={(e) => {
                                                   const newDocuments = [...selectedDocuments];
                                                   newDocuments[index].weight = Number(e.target.value);
                                                   setSelectedDocuments(newDocuments);
                                                 }}
                                                 className="w-16 border rounded p-1 text-xs"
                                                 style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                                               />
                                             </div>
                                             <button
                                               onClick={() => {
                                                 setSelectedDocuments(selectedDocuments.filter((_, i) => i !== index));
                                               }}
                                               className="text-sm transition-colors hover:opacity-80"
                                               style={{ color: '#ef4444' }}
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
                                 <h6 className="text-sm font-medium mb-3" style={{ color: '#2d1810' }}>题目配置</h6>
                                 <div className="space-y-4">
                                   <div>
                                     <label className="block text-xs font-bold mb-1" style={{ color: '#d4a5a5' }}>总题目数</label>
                                     <div className="w-full border rounded p-2 text-sm" style={{ borderColor: 'rgba(196, 30, 58, 0.1)', background: 'rgba(196, 30, 58, 0.03)', color: '#2d1810' }}>
                                       {questionConfig.totalQuestions} 题
                                     </div>
                                   </div>
                                   
                                   <div className="grid grid-cols-3 gap-3">
                                     <div>
                                       <label className="block text-xs font-bold mb-1" style={{ color: '#d4a5a5' }}>单选题数量</label>
                                       <input
                                         type="number"
                                         min="0"
                                         max="50"
                                         value={questionConfig.questionTypes.find(t => t.type === 'single_choice')?.count || 0}
                                         onChange={(e) => {
                                           const newCount = Number(e.target.value);
                                           const newQuestionTypes = [...questionConfig.questionTypes];
                                           const index = newQuestionTypes.findIndex(t => t.type === 'single_choice');
                                           if (index !== -1) {
                                             newQuestionTypes[index].count = newCount;

                                             const total = newQuestionTypes.reduce((sum, type) => sum + type.count, 0);
                                             const updatedTypes = newQuestionTypes.map(type => ({
                                               ...type,
                                               percentage: total > 0 ? Math.round((type.count / total) * 100) : 0
                                             }));

                                             setQuestionConfig(prev => ({
                                               ...prev,
                                               totalQuestions: total,
                                               questionTypes: updatedTypes
                                             }));
                                           }
                                         }}
                                         className="w-full border rounded p-2 text-sm outline-none transition-colors"
                                         style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                                         onFocus={(e) => e.target.style.borderColor = '#c41e3a'}
                                         onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'}
                                       />
                                     </div>
                                     <div>
                                       <label className="block text-xs font-bold mb-1" style={{ color: '#d4a5a5' }}>判断题数量</label>
                                       <input
                                         type="number"
                                         min="0"
                                         max="50"
                                         value={questionConfig.questionTypes.find(t => t.type === 'true_false')?.count || 0}
                                         onChange={(e) => {
                                           const newCount = Number(e.target.value);
                                           const newQuestionTypes = [...questionConfig.questionTypes];
                                           const index = newQuestionTypes.findIndex(t => t.type === 'true_false');
                                           if (index !== -1) {
                                             newQuestionTypes[index].count = newCount;

                                             const total = newQuestionTypes.reduce((sum, type) => sum + type.count, 0);
                                             const updatedTypes = newQuestionTypes.map(type => ({
                                               ...type,
                                               percentage: total > 0 ? Math.round((type.count / total) * 100) : 0
                                             }));

                                             setQuestionConfig(prev => ({
                                               ...prev,
                                               totalQuestions: total,
                                               questionTypes: updatedTypes
                                             }));
                                           }
                                         }}
                                         className="w-full border rounded p-2 text-sm outline-none transition-colors"
                                         style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                                         onFocus={(e) => e.target.style.borderColor = '#c41e3a'}
                                         onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'}
                                       />
                                     </div>
                                     <div>
                                       <label className="block text-xs font-bold mb-1" style={{ color: '#d4a5a5' }}>多选题</label>
                                       <input
                                         type="number"
                                         min="0"
                                         max="50"
                                         value={questionConfig.questionTypes.find(t => t.type === 'multiple_choice')?.count || 0}
                                         onChange={(e) => {
                                           const newCount = Number(e.target.value);
                                           const newQuestionTypes = [...questionConfig.questionTypes];
                                           const index = newQuestionTypes.findIndex(t => t.type === 'multiple_choice');
                                           if (index !== -1) {
                                             newQuestionTypes[index].count = newCount;

                                             const total = newQuestionTypes.reduce((sum, type) => sum + type.count, 0);
                                             const updatedTypes = newQuestionTypes.map(type => ({
                                               ...type,
                                               percentage: total > 0 ? Math.round((type.count / total) * 100) : 0
                                             }));

                                             setQuestionConfig(prev => ({
                                               ...prev,
                                               totalQuestions: total,
                                               questionTypes: updatedTypes
                                             }));
                                           }
                                         }}
                                         className="w-full border rounded p-2 text-sm outline-none transition-colors"
                                         style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                                         onFocus={(e) => e.target.style.borderColor = '#c41e3a'}
                                         onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'}
                                       />
                                     </div>
                                     <div>
                                       <label className="block text-xs font-bold mb-1" style={{ color: '#d4a5a5' }}>判断题</label>
                                       <input
                                         type="number"
                                         min="0"
                                         max="50"
                                         value={questionConfig.questionTypes.find(t => t.type === 'true_false')?.count || 0}
                                         onChange={(e) => {
                                           const newCount = Number(e.target.value);
                                           const newQuestionTypes = [...questionConfig.questionTypes];
                                           const index = newQuestionTypes.findIndex(t => t.type === 'true_false');
                                           if (index !== -1) {
                                             newQuestionTypes[index].count = newCount;

                                             const total = newQuestionTypes.reduce((sum, type) => sum + type.count, 0);
                                             const updatedTypes = newQuestionTypes.map(type => ({
                                               ...type,
                                               percentage: total > 0 ? Math.round((type.count / total) * 100) : 0
                                             }));

                                             setQuestionConfig(prev => ({
                                               ...prev,
                                               totalQuestions: total,
                                               questionTypes: updatedTypes
                                             }));
                                           }
                                         }}
                                         className="w-full border rounded p-2 text-sm outline-none transition-colors"
                                         style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                                         onFocus={(e) => e.target.style.borderColor = '#c41e3a'}
                                         onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'}
                                       />
                                     </div>
                                     <div>
                                       <label className="block text-xs font-bold mb-1" style={{ color: '#d4a5a5' }}>填空（单空）</label>
                                       <input
                                         type="number"
                                         min="0"
                                         max="50"
                                         value={questionConfig.questionTypes.find(t => t.type === 'fill_in_the_blank_single')?.count || 0}
                                         onChange={(e) => {
                                           const newCount = Number(e.target.value);
                                           const newQuestionTypes = [...questionConfig.questionTypes];
                                           const index = newQuestionTypes.findIndex(t => t.type === 'fill_in_the_blank_single');
                                           if (index !== -1) {
                                             newQuestionTypes[index].count = newCount;

                                             const total = newQuestionTypes.reduce((sum, type) => sum + type.count, 0);
                                             const updatedTypes = newQuestionTypes.map(type => ({
                                               ...type,
                                               percentage: total > 0 ? Math.round((type.count / total) * 100) : 0
                                             }));

                                             setQuestionConfig(prev => ({
                                               ...prev,
                                               totalQuestions: total,
                                               questionTypes: updatedTypes
                                             }));
                                           }
                                         }}
                                         className="w-full border rounded p-2 text-sm outline-none transition-colors"
                                         style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                                         onFocus={(e) => e.target.style.borderColor = '#c41e3a'}
                                         onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'}
                                       />
                                     </div>
                                     <div>
                                       <label className="block text-xs font-bold mb-1" style={{ color: '#d4a5a5' }}>填空（多空）</label>
                                       <input
                                         type="number"
                                         min="0"
                                         max="50"
                                         value={questionConfig.questionTypes.find(t => t.type === 'fill_in_the_blank_multi')?.count || 0}
                                         onChange={(e) => {
                                           const newCount = Number(e.target.value);
                                           const newQuestionTypes = [...questionConfig.questionTypes];
                                           const index = newQuestionTypes.findIndex(t => t.type === 'fill_in_the_blank_multi');
                                           if (index !== -1) {
                                             newQuestionTypes[index].count = newCount;

                                             const total = newQuestionTypes.reduce((sum, type) => sum + type.count, 0);
                                             const updatedTypes = newQuestionTypes.map(type => ({
                                               ...type,
                                               percentage: total > 0 ? Math.round((type.count / total) * 100) : 0
                                             }));

                                             setQuestionConfig(prev => ({
                                               ...prev,
                                               totalQuestions: total,
                                               questionTypes: updatedTypes
                                             }));
                                           }
                                         }}
                                         className="w-full border rounded p-2 text-sm outline-none transition-colors"
                                         style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                                         onFocus={(e) => e.target.style.borderColor = '#c41e3a'}
                                         onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'}
                                       />
                                     </div>
                                   </div>
                                 </div>
                               </div>
                               
                               {/* 生成按钮 */}
                               <div className="flex justify-end">
                                 <button
                                   onClick={handleGenerateQuestionsByDocuments}
                                   disabled={isGeneratingByDocuments || selectedDocuments.length === 0}
                                   className="px-6 py-2 rounded-lg shadow-md transition-all flex items-center gap-2 text-sm font-medium hover:-translate-y-0.5 disabled:opacity-70 disabled:cursor-not-allowed"
                                   style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white', boxShadow: '0 4px 12px rgba(196, 30, 58, 0.3)' }}
                                 >
                                   {isGeneratingByDocuments ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="fas fa-bolt"></i>}
                                   生成题目
                                 </button>
                               </div>
                             </div>
                           )}
                      </div>

                      {/* 从题库抽取题目 */}
                      <div className="bg-white rounded-2xl shadow-sm p-6 mb-6" style={{ border: '1px solid rgba(196, 30, 58, 0.1)' }}>
                           <div className="flex justify-between items-center mb-4">
                              <h5 className="text-md font-bold flex items-center gap-2" style={{ color: '#2d1810' }}>
                                 <i className="fas fa-book-open" style={{ color: '#c41e3a' }}></i> 从题库抽取题目
                              </h5>
                              <button
                                  onClick={handleExtractQuestions}
                                  disabled={isExtractingQuestions || !newExamData.questionBankId}
                                  className="px-6 py-2 rounded-lg shadow-md transition-all flex items-center gap-2 text-sm font-medium hover:-translate-y-0.5 disabled:opacity-70 disabled:cursor-not-allowed"
                                  style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white', boxShadow: '0 4px 12px rgba(196, 30, 58, 0.3)' }}
                              >
                                  {isExtractingQuestions ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="fas fa-download"></i>}
                                  抽取题目
                              </button>
                           </div>

                           {/* 题库选择 */}
                           <div className="mb-4">
                             <label className="block text-xs font-bold mb-1" style={{ color: '#d4a5a5' }}>选择题库</label>
                             <select
                               value={newExamData.questionBankId || ''}
                               onChange={(e) => setNewExamData({...newExamData, questionBankId: e.target.value || null})}
                               className="w-full border rounded p-2 text-sm outline-none transition-colors"
                               style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                               disabled={isExtractingQuestions}
                             >
                               <option value="">选择题库</option>
                               {examQuestionBanks.map(bank => (
                                 <option key={bank.id} value={bank.id}>
                                   {bank.name} ({bank.questionStats?.total || 0}题)
                                 </option>
                               ))}
                             </select>
                           </div>
                           
                           {/* 抽题数量配置 */}
                           <div className="grid grid-cols-5 gap-4 mb-4">
                             <div>
                               <label className="block text-xs font-bold text-gray-500 mb-1">单选题</label>
                               <input
                                 type="number"
                                 min="0"
                                 value={countExtractChoice}
                                 onChange={e => setCountExtractChoice(Number(e.target.value))}
                                 className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-blue-400"
                                 disabled={isExtractingQuestions}
                               />
                             </div>
                             <div>
                               <label className="block text-xs font-bold text-gray-500 mb-1">多选题</label>
                               <input
                                 type="number"
                                 min="0"
                                 value={countExtractMultipleChoice}
                                 onChange={e => setCountExtractMultipleChoice(Number(e.target.value))}
                                 className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-blue-400"
                                 disabled={isExtractingQuestions}
                               />
                             </div>
                             <div>
                               <label className="block text-xs font-bold text-gray-500 mb-1">判断题</label>
                               <input
                                 type="number"
                                 min="0"
                                 value={countExtractTrueFalse}
                                 onChange={e => setCountExtractTrueFalse(Number(e.target.value))}
                                 className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-blue-400"
                                 disabled={isExtractingQuestions}
                               />
                             </div>
                             <div>
                               <label className="block text-xs font-bold text-gray-500 mb-1">填空（单空）</label>
                               <input
                                 type="number"
                                 min="0"
                                 value={countExtractFillInBlank}
                                 onChange={e => setCountExtractFillInBlank(Number(e.target.value))}
                                 className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-blue-400"
                                 disabled={isExtractingQuestions}
                               />
                             </div>
                             <div>
                               <label className="block text-xs font-bold text-gray-500 mb-1">填空（多空）</label>
                               <input
                                 type="number"
                                 min="0"
                                 value={countExtractFillInBlankMulti}
                                 onChange={e => setCountExtractFillInBlankMulti(Number(e.target.value))}
                                 className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-blue-400"
                                 disabled={isExtractingQuestions}
                               />
                             </div>
                           </div>
                           
                           {/* 抽取进度 */}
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
                                   disabled={isCancelling}
                                   className="text-sm text-red-500 hover:text-red-700 transition-colors"
                                 >
                                   {isCancelling ? '取消中...' : '取消抽取'}
                                 </button>
                               </div>
                             </div>
                           )}
                           
                           {/* 抽取结果提示 */}
                           {extractionResult && (
                             <div className={`mt-4 p-3 rounded-lg ${extractionResult.success ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                               <div className="flex items-center gap-2">
                                 <i className={`fas ${extractionResult.success ? 'fa-check-circle' : 'fa-exclamation-circle'}`}></i>
                                 <span className="text-sm">{extractionResult.message}</span>
                               </div>
                             </div>
                           )}
                      </div>
                      
                      {/* 题目列表 */}
                      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
                          <div className="flex justify-between items-center mb-6">
                              <div>
                                  <h5 className="text-md font-bold text-gray-800">题目列表</h5>
                                  <p className="text-sm text-gray-500">总计 {newExamData.questions.length} 题</p>
                              </div>
                              <button 
                                  onClick={addEmptyQuestion}
                                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium transition-colors"
                              >
                                  <i className="fas fa-plus mr-1"></i> 手动添加
                              </button>
                          </div>

                          {newExamData.questions.length === 0 ? (
                              <div className="bg-gray-50 rounded-xl border border-dashed border-gray-300 p-12 text-center text-gray-400">
                                  <i className="fas fa-clipboard-list text-4xl mb-3 opacity-50"></i>
                                  <p>暂无题目，请点击“AI 智能生成”或手动添加</p>
                              </div>
                          ) : (
                              <div className="space-y-6">
                                  {newExamData.questions.map((question: any, index: number) => (
                                      <div key={question.id} className="bg-gray-50 rounded-xl p-6 border border-gray-200 relative group">
                                          <button 
                                              onClick={() => removeQuestion(question.id)}
                                              className="absolute top-4 right-4 text-gray-300 hover:text-red-500 transition-colors"
                                          >
                                              <i className="fas fa-trash-alt"></i>
                                          </button>
                                          
                                          <div className="flex gap-4">
                                              <span className="font-bold text-gray-400 text-lg">Q{index + 1}</span>
                                              <div className="flex-1 space-y-4">
                                                  {/* 题目类型选择 */}
                                                  <div className="flex items-center gap-2 mb-2">
                                                      <select
                                                          value={question.type}
                                                          onChange={(e) => updateQuestion(question.id, 'type', e.target.value)}
                                                          className="text-xs bg-white border border-gray-300 rounded px-2 py-1 text-gray-600 outline-none"
                                                      >
                                                          <option value="single_choice">单选题</option>
                                                          <option value="multiple_choice">多选题</option>
                                                          <option value="true_false">判断题</option>
                                                          <option value="fill_in_the_blank_single">填空题（单空）</option>
                                                          <option value="fill_in_the_blank_multi">填空题（多空）</option>
                                                      </select>
                                                      <span className="text-xs text-red-400 ml-2">* 请务必设置正确答案</span>
                                                  </div>

                                                  {/* 题目内容 */}
                                                  <input
                                                      value={question.text}
                                                      onChange={(e) => updateQuestion(question.id, 'text', e.target.value)}
                                                      placeholder={question.type === 'fill_in_the_blank_single' || question.type === 'fill_in_the_blank_multi' ? "请输入题目，使用四个下划线 ____ 代表填空位置" : "请输入题目内容..."}
                                                      className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                                                  />

                                                  {/* 选项（单选题） */}
                                                  {question.type === 'single_choice' && (question.options || []).map((option: string, optIndex: number) => (
                                                      <div key={optIndex} className="flex items-center gap-3">
                                                          <div className="flex items-center gap-2">
                                                              <input
                                                                  type="radio"
                                                                  name={`question-${question.id}-answer`}
                                                                  checked={question.correctAnswer === option}
                                                                  onChange={() => updateQuestion(question.id, 'correctAnswer', option)}
                                                                  className="text-purple-500 focus:ring-purple-500"
                                                              />
                                                              <input
                                                                  value={option}
                                                                  onChange={(e) => {
                                                                    const newOptions = [...(question.options || [])];
                                                                    newOptions[optIndex] = e.target.value;
                                                                    updateQuestion(question.id, 'options', newOptions);
                                                                  }}
                                                                  className="w-full border border-gray-200 rounded-lg p-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                                                                  placeholder={`选项 ${String.fromCharCode(97 + optIndex).toUpperCase()}`}
                                                              />
                                                          </div>
                                                      </div>
                                                  ))}

                                                  {/* 选项（多选题） */}
                                                  {question.type === 'multiple_choice' && (
                                                    <div className="space-y-2">
                                                      {(question.options || []).map((option: string, optIndex: number) => (
                                                        <div key={optIndex} className="flex items-center gap-3">
                                                          <input
                                                            type="checkbox"
                                                            checked={(question.correctAnswer || '').split(',').includes(option)}
                                                            onChange={(e) => {
                                                              const currentAnswers = (question.correctAnswer || '').split(',').filter(Boolean);
                                                              let newAnswers;
                                                              if (e.target.checked) {
                                                                newAnswers = [...currentAnswers, option];
                                                              } else {
                                                                newAnswers = currentAnswers.filter(a => a !== option);
                                                              }
                                                              updateQuestion(question.id, 'correctAnswer', newAnswers.join(','));
                                                            }}
                                                            className="text-purple-500 focus:ring-purple-500"
                                                          />
                                                          <input
                                                            value={option}
                                                            onChange={(e) => {
                                                              const newOptions = [...(question.options || [])];
                                                              newOptions[optIndex] = e.target.value;
                                                              updateQuestion(question.id, 'options', newOptions);
                                                            }}
                                                            className="flex-1 border border-gray-200 rounded-lg p-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                                                            placeholder={`选项 ${String.fromCharCode(65 + optIndex)}`}
                                                          />
                                                        </div>
                                                      ))}
                                                      <p className="text-xs text-gray-400">勾选多个选项作为正确答案</p>
                                                    </div>
                                                  )}

                                                  {/* 判断题选项 */}
                                                  {question.type === 'true_false' && (
                                                      <div className="flex items-center gap-4">
                                                          <div className="flex items-center gap-2">
                                                              <input
                                                                  type="radio"
                                                                  name={`question-${question.id}-answer`}
                                                                  checked={question.correctAnswer === '正确'}
                                                                  onChange={() => updateQuestion(question.id, 'correctAnswer', '正确')}
                                                                  className="text-purple-500 focus:ring-purple-500"
                                                              />
                                                              <span className="text-sm">正确</span>
                                                          </div>
                                                          <div className="flex items-center gap-2">
                                                              <input
                                                                  type="radio"
                                                                  name={`question-${question.id}-answer`}
                                                                  checked={question.correctAnswer === '错误'}
                                                                  onChange={() => updateQuestion(question.id, 'correctAnswer', '错误')}
                                                                  className="text-purple-500 focus:ring-purple-500"
                                                              />
                                                              <span className="text-sm">错误</span>
                                                          </div>
                                                      </div>
                                                  )}

                                                  {/* 填空题答案 */}
                                                  {(question.type === 'fill_in_the_blank_single' || question.type === 'fill_in_the_blank_multi') && (
                                                      <div>
                                                          <label className="block text-sm font-medium text-gray-700 mb-2">正确答案</label>
                                                          <input
                                                              value={question.correctAnswer}
                                                              onChange={(e) => updateQuestion(question.id, 'correctAnswer', e.target.value)}
                                                              placeholder={question.type === 'fill_in_the_blank_multi' ? "多个答案用逗号分隔" : "请输入正确答案"}
                                                              className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                                                          />
                                                      </div>
                                                  )}
                                                  
                                                  {/* 解析 */}
                                                  <div className="mt-4">
                                                    <label className="block text-xs font-medium text-gray-700 mb-1">解析</label>
                                                    <textarea 
                                                      value={question.analysis}
                                                      onChange={(e) => updateQuestion(question.id, 'analysis', e.target.value)}
                                                      placeholder="请输入题目解析（包含考点分析、解题思路、答案推导及知识点拓展）"
                                                      className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 min-h-[80px] resize-y"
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
                  )}

                  {newExamData.examPaperType === 'manual_upload' && (
                    <div className="space-y-6">
                      {/* PDF Upload */}
                      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
                        <h5 className="text-md font-bold mb-4 flex items-center gap-2" style={{ color: '#2d1810' }}>
                          <i className="fas fa-file-pdf" style={{ color: '#ef4444' }}></i>上传考卷 PDF
                        </h5>

                        {!newExamData.pdfUrl ? (
                          <div
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={handlePdfDrop}
                            className="border-2 border-dashed rounded-xl p-8 text-center transition-all cursor-pointer"
                            style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                            onMouseEnter={(e) => e.currentTarget.style.borderColor = '#c41e3a'}
                            onMouseLeave={(e) => e.currentTarget.style.borderColor = 'rgba(196, 30, 58, 0.2)'}
                          >
                            <input
                              type="file"
                              accept=".pdf"
                              onChange={(e) => e.target.files?.[0] && handlePdfUpload(e.target.files[0])}
                              className="hidden"
                              id="pdf-upload-drawer"
                            />
                            <label htmlFor="pdf-upload-drawer" className="cursor-pointer block">
                              <i className="fas fa-cloud-upload-alt text-4xl mb-3" style={{ color: '#d4a5a5' }}></i>
                              <p className="text-sm mb-1" style={{ color: '#5a3a3a' }}>点击或拖拽上传 PDF 考卷</p>
                              <p className="text-xs" style={{ color: '#d4a5a5' }}>支持 PDF 格式，最大 50MB</p>
                            </label>
                            {uploadingPdf && (
                              <div className="mt-3 text-sm" style={{ color: '#c41e3a' }}>
                                <i className="fas fa-circle-notch fa-spin mr-1"></i>上传中...
                              </div>
                            )}
                            {pdfUploadError && (
                              <div className="mt-3 text-sm text-red-500">{pdfUploadError}</div>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-3 p-4 rounded-lg border" style={{ background: 'rgba(34, 197, 94, 0.05)', borderColor: 'rgba(34, 197, 94, 0.2)' }}>
                            <i className="fas fa-file-pdf text-red-500 text-2xl"></i>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium" style={{ color: '#2d1810' }}>已上传考卷</p>
                              <a href={newExamData.pdfUrl || undefined} target="_blank" rel="noopener noreferrer" className="text-xs hover:underline" style={{ color: '#c41e3a' }}>预览 PDF</a>
                            </div>
                            <button
                              onClick={() => setNewExamData(prev => ({ ...prev, pdfUrl: null }))}
                              className="text-gray-400 hover:text-red-500 transition-colors"
                            >
                              <i className="fas fa-times"></i>
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Answer Sheet Configuration */}
                      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
                        <div className="flex justify-between items-center mb-4">
                          <div>
                            <h5 className="text-md font-bold" style={{ color: '#2d1810' }}>答题卡配置</h5>
                            <p className="text-sm text-gray-500">共 {answerSheetQuestions.length} 题</p>
                          </div>
                          <button
                            onClick={addAnswerSheetQuestion}
                            className="px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                            style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white' }}
                          >
                            <i className="fas fa-plus mr-1"></i>添加题目
                          </button>
                        </div>

                        {answerSheetQuestions.length === 0 ? (
                          <div className="rounded-xl border border-dashed border-gray-300 p-12 text-center text-gray-400">
                            <i className="fas fa-clipboard-list text-4xl mb-3 opacity-50"></i>
                            <p>暂无题目，请点击"添加题目"开始配置答题卡</p>
                            <p className="text-xs mt-1">建议按照 PDF 考卷中的题号顺序配置</p>
                          </div>
                        ) : (
                          <div className="space-y-4">
                            {answerSheetQuestions.map((q, index) => (
                              <div key={q.id} className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                                <div className="flex items-center justify-between mb-3">
                                  <div className="flex items-center gap-2">
                                    <span className="w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold text-white" style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}>{index + 1}</span>
                                    <select
                                      value={q.type}
                                      onChange={(e) => updateAnswerSheetQuestion(q.id, 'type', e.target.value)}
                                      className="text-xs bg-white border border-gray-300 rounded px-2 py-1 text-gray-600 outline-none"
                                    >
                                      <option value="single_choice">单选题</option>
                                      <option value="multiple_choice">多选题</option>
                                      <option value="true_false">判断题</option>
                                      <option value="fill_in_the_blank_single">填空题（单个空）</option>
                                      <option value="fill_in_the_blank_multi">多空填空题</option>
                                      <option value="short_answer">简答题</option>
                                    </select>
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <button onClick={() => moveAnswerSheetQuestion(index, 'up')} disabled={index === 0} className="p-1 text-gray-400 hover:text-gray-600 disabled:opacity-30"><i className="fas fa-chevron-up"></i></button>
                                    <button onClick={() => moveAnswerSheetQuestion(index, 'down')} disabled={index === answerSheetQuestions.length - 1} className="p-1 text-gray-400 hover:text-gray-600 disabled:opacity-30"><i className="fas fa-chevron-down"></i></button>
                                    <button onClick={() => removeAnswerSheetQuestion(q.id)} className="p-1 text-gray-400 hover:text-red-500"><i className="fas fa-trash-alt"></i></button>
                                  </div>
                                </div>

                                <input
                                  value={q.text}
                                  onChange={(e) => updateAnswerSheetQuestion(q.id, 'text', e.target.value)}
                                  placeholder={`第 ${index + 1} 题描述（建议对应 PDF 题号，如"第一大题第3小题"）`}
                                  className="w-full border border-gray-300 rounded-lg p-2 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                />

                                <div className="flex items-center gap-2 mb-3">
                                  <label className="text-xs text-gray-500">分值：</label>
                                  <input
                                    type="number"
                                    min="1"
                                    max="100"
                                    value={q.score || 10}
                                    onChange={(e) => updateAnswerSheetQuestion(q.id, 'score', parseInt(e.target.value) || 10)}
                                    className="w-20 border border-gray-300 rounded px-2 py-1 text-sm"
                                  />
                                </div>

                                <div className="space-y-2">
                                  <label className="block text-xs font-medium text-gray-700">
                                    正确答案
                                    {q.type === 'single_choice' && (
                                      <span className="ml-1 font-normal text-gray-500">（如 A）</span>
                                    )}
                                    {q.type === 'multiple_choice' && (
                                      <span className="ml-1 font-normal text-gray-500">（如 ABC，不要加入符号）</span>
                                    )}
                                    {q.type === 'true_false' && (
                                      <span className="ml-1 font-normal text-gray-500">（如 正确 / 错误）</span>
                                    )}
                                    {q.type === 'fill_in_the_blank_single' && (
                                      <span className="ml-1 font-normal text-gray-500">（标准答案文本）</span>
                                    )}
                                    {q.type === 'fill_in_the_blank_multi' && (
                                      <span className="ml-1 font-normal text-gray-500">（如 答案1,答案2）</span>
                                    )}
                                    {q.type === 'short_answer' && (
                                      <span className="ml-1 font-normal text-gray-500">（参考答案，供审核时参考）</span>
                                    )}
                                  </label>
                                  {q.type === 'short_answer' ? (
                                    <textarea
                                      value={q.correctAnswer}
                                      onChange={(e) => updateAnswerSheetQuestion(q.id, 'correctAnswer', e.target.value)}
                                      placeholder="参考答案（供管理员审核时参考）"
                                      className="w-full border border-gray-300 rounded-lg p-2 text-sm min-h-[60px] resize-y"
                                    />
                                  ) : (
                                    <input
                                      value={q.correctAnswer}
                                      onChange={(e) => updateAnswerSheetQuestion(q.id, 'correctAnswer', e.target.value)}
                                      placeholder={
                                        q.type === 'single_choice' ? '如：A'
                                        : q.type === 'multiple_choice' ? '如：ABC'
                                        : q.type === 'true_false' ? '如：正确'
                                        : q.type === 'fill_in_the_blank_multi' ? '如：答案1,答案2'
                                        : '标准答案'
                                      }
                                      className="w-full border border-gray-300 rounded-lg p-2 text-sm"
                                    />
                                  )}
                                  {q.type === 'short_answer' && (
                                    <div className="text-xs text-amber-600 bg-amber-50 rounded px-2 py-1">
                                      <i className="fas fa-exclamation-triangle mr-1"></i>
                                      简答题需人工判分，已自动锁定成绩审核模式
                                    </div>
                                  )}
                                </div>

                                <div className="mt-3">
                                  <label className="block text-xs font-medium text-gray-700 mb-1">解析（选填）</label>
                                  <textarea
                                    value={q.analysis || ''}
                                    onChange={(e) => updateAnswerSheetQuestion(q.id, 'analysis', e.target.value)}
                                    placeholder="题目解析"
                                    className="w-full border border-gray-300 rounded-lg p-2 text-sm min-h-[50px] resize-y"
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {answerSheetQuestions.some((q: Question) => q.type === 'short_answer') && (
                        <div className="text-xs text-amber-600 bg-amber-50 rounded-lg px-3 py-2 border border-amber-200">
                          <i className="fas fa-exclamation-triangle mr-1"></i>
                          检测到简答题，成绩发布方式已自动锁定为"人工审核"
                        </div>
                      )}
                    </div>
                  )}
                    </div>
                  )}

                  {examCreationStep === 'publish' && (
                    <div className="space-y-4">
                      <div className="bg-green-50 p-4 rounded-md">
                        <h4 className="font-medium text-green-800 mb-2">发布考试</h4>
                        <p className="text-sm text-green-700">
                          确认考试信息无误后，点击发布按钮将考试发布到考试中心
                        </p>
                      </div>
                      
                      {/* 考试信息确认 */}
                      <div className="border border-gray-200 rounded-lg p-4">
                        <h4 className="font-medium text-gray-800 mb-3">考试信息确认</h4>
                        <div className="space-y-2 text-sm">
                          <div className="flex justify-between">
                            <span className="text-gray-600">考试名称:</span>
                            <span className="font-medium">{newExamData.title}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-600">考试时长:</span>
                            <span>{newExamData.durationMinutes}分钟</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-600">允许尝试次数:</span>
                            <span>{newExamData.allowedAttempts}次</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-600">及格分数:</span>
                            <span>{newExamData.passingScore}分</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-600">截止日期:</span>
                            <span>{newExamData.deadline}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-600">考卷类型:</span>
                            <span>{newExamData.examPaperType === 'online' ? '在线出题' : '手动上传'}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-600">题目数量:</span>
                            <span>{(newExamData.examPaperType === 'online' ? newExamData.questions.length : answerSheetQuestions.length)}题</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-600">成绩发布方式:</span>
                            <span>{newExamData.scoreReleaseMode === 'immediate' ? '即时发布' : '人工审核'}</span>
                          </div>
                          {newExamData.examPaperType === 'manual_upload' && newExamData.pdfUrl && (
                            <div className="flex justify-between">
                              <span className="text-gray-600">PDF 考卷:</span>
                              <a href={newExamData.pdfUrl} target="_blank" rel="noopener noreferrer" className="text-xs hover:underline" style={{ color: '#c41e3a' }}>预览</a>
                            </div>
                          )}
                          <div className="flex justify-between">
                            <span className="text-gray-600">需要课程完成:</span>
                            <span>{newExamData.requireCourseCompletion ? '是' : '否'}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Step Navigation Buttons */}
                  <div className="mt-6 flex justify-between">
                    {examCreationStep !== 'info' && (
                      <button
                        onClick={() => {
                          if (examCreationStep === 'questions') {
                            setExamCreationStep('info');
                          } else if (examCreationStep === 'publish') {
                            setExamCreationStep('questions');
                          }
                        }}
                        className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md text-sm hover:bg-gray-200 transition-colors"
                      >
                        <i className="fas fa-arrow-left mr-2"></i> 上一步
                      </button>
                    )}
                    
                    <div className="flex gap-3">
                      {examCreationStep === 'info' && (
                        <button
                          onClick={() => {
                            if (!newExamData.title.trim()) {
                              alert('请输入考试名称');
                              return;
                            }
                            setExamCreationStep('questions');
                          }}
                          className="px-6 py-2.5 text-white text-sm font-medium transition-all hover:-translate-y-0.5 rounded-full"
                          style={{
                            background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)'
                          }}
                        >
                          下一步 <i className="fas fa-arrow-right ml-2"></i>
                        </button>
                      )}

                      {examCreationStep === 'questions' && (
                        <button
                          onClick={() => {
                            if (newExamData.examPaperType === 'manual_upload') {
                              if (!newExamData.pdfUrl) {
                                alert('请上传 PDF 考卷');
                                return;
                              }
                              if (answerSheetQuestions.length === 0) {
                                alert('请至少配置一道答题卡题目');
                                return;
                              }
                              const missingAnswer = answerSheetQuestions.find((q: Question) => !q.correctAnswer || q.correctAnswer.trim() === '');
                              if (missingAnswer) {
                                alert('请为所有题目设置正确答案');
                                return;
                              }
                            } else {
                              if (newExamData.questions.length === 0) {
                                alert('请至少添加一道题目');
                                return;
                              }
                            }
                            setExamCreationStep('publish');
                          }}
                          className="px-6 py-2.5 text-white text-sm font-medium transition-all hover:-translate-y-0.5 rounded-full"
                          style={{
                            background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)'
                          }}
                        >
                          下一步 <i className="fas fa-arrow-right ml-2"></i>
                        </button>
                      )}
                      
                      {examCreationStep === 'publish' && (
                        <>
                          <button
                            onClick={() => handleExamSave('save')}
                            disabled={creatingResource}
                            className="px-4 py-2 bg-gray-200 text-gray-800 rounded-md text-sm hover:bg-gray-300 transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed"
                          >
                            {newExamData.id ? '保存修改' : '保存为草稿'}
                          </button>
                          <button
                            onClick={() => handleExamSave('publish')}
                            disabled={creatingResource}
                            className="px-4 py-2 bg-green-600 text-white rounded-md text-sm hover:bg-green-700 transition-colors disabled:bg-green-400 disabled:cursor-not-allowed"
                          >
                            {creatingResource ? '发布中...' : (newExamData.id ? '保存并发布' : '发布考试')}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                /* 题库创建表单 */
                <>
                  <h3 className="text-lg font-semibold mb-4" style={{ color: '#2d1810', fontFamily: 'Playfair Display, Noto Sans SC, serif' }}>
                    新建题库
                  </h3>

                  {/* Error Message */}
                  {createResourceError && (
                    <div className="mb-4 p-3 rounded-lg text-sm" style={{ backgroundColor: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.2)', color: '#ef4444' }}>
                      {createResourceError}
                    </div>
                  )}

                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium mb-1" style={{ color: '#5c4033' }}>关联课程</label>
                      <input
                        type="text"
                        value={courses[0]?.title || `课程ID: ${courseId}`}
                        disabled
                        className="w-full px-3 py-2 rounded-lg text-sm"
                        style={{ border: '1px solid rgba(196, 30, 58, 0.1)', backgroundColor: '#fdf8f8', color: '#8b6b6b' }}
                      />
                    </div>
                    <div className="p-4 rounded-lg" style={{ backgroundColor: 'rgba(196, 30, 58, 0.05)', border: '1px solid rgba(196, 30, 58, 0.1)' }}>
                      <p className="text-sm" style={{ color: '#5c4033' }}>
                        <i className="fas fa-info-circle mr-2" style={{ color: '#c41e3a' }}></i>
                        系统将自动根据课程名称生成题库名称，格式为：课程名 + "-题库"
                      </p>
                    </div>
                  </div>
                  <div className="mt-6 flex justify-end gap-3 pt-4" style={{ borderTop: '1px solid rgba(196, 30, 58, 0.1)' }}>
                    <button
                      onClick={() => {
                        setIsCreateModalOpen(false);
                        setCreateResourceError(null);
                      }}
                      className="px-5 py-2.5 rounded-full text-sm font-medium transition-all"
                      style={{ border: '1px solid rgba(196, 30, 58, 0.1)', color: '#5c4033', backgroundColor: 'white' }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.borderColor = '#c41e3a';
                        e.currentTarget.style.color = '#c41e3a';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = 'rgba(196, 30, 58, 0.1)';
                        e.currentTarget.style.color = '#5c4033';
                      }}
                    >
                      取消
                    </button>
                    <button
                      onClick={handleCreateResource}
                      disabled={creatingResource}
                      className="px-5 py-2.5 rounded-full text-sm font-medium transition-all disabled:opacity-70 disabled:cursor-not-allowed hover:-translate-y-0.5"
                      style={{
                        background: creatingResource ? '#d4a5a5' : 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)',
                        color: 'white'
                      }}
                    >
                      {creatingResource ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-white inline-block mr-2"></div>
                          创建中...
                        </>
                      ) : '创建'}
                    </button>
                  </div>
                </>
              )}
              </div>
            </div>
          </div>
        )}
        
        {/* 文档选择器模态框 */}
        {showDocumentSelector && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 overflow-y-auto">
            <div className="bg-white rounded-xl shadow-xl p-6 max-w-4xl w-full max-h-[90vh] flex flex-col animate-fade-in">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-lg font-semibold text-gray-800">选择文档</h3>
                <button
                  onClick={() => setShowDocumentSelector(false)}
                  className="text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <i className="fas fa-times"></i>
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                {(() => {
                  const currentCourse = courses[0];
                  const hasKsFolderId = currentCourse?.ksFolderId && currentCourse.ksFolderId.trim() !== '';
                  console.log('=== DocumentSelector Check (Exam) ===', {
                    coursesLength: courses.length,
                    currentCourse,
                    ksFolderId: currentCourse?.ksFolderId,
                    hasKsFolderId
                  });
                  return hasKsFolderId;
                })() ? (
                  <DocumentSelector
                    ksFolderId={courses[0]?.ksFolderId || ''}
                    selectedDocuments={selectedDocuments.map(doc => doc.id)}
                    onSelectionChange={(documentIds, documentDetails) => {
                      // 构建新的选中文档列表，保持原有文档的其他属性
                      const newSelectedDocuments = documentIds.map(id => {
                        const existingDoc = selectedDocuments.find(doc => doc.id === id);
                        if (existingDoc) {
                          return existingDoc;
                        }
                        // 如果是新选择的文档，从 documentDetails 中获取文档名称
                        const docDetail = documentDetails.find(detail => detail.id === id);
                        return {
                          id,
                          name: docDetail?.name || '未命名文档',
                          weight: 1
                        };
                      });
                      setSelectedDocuments(newSelectedDocuments);
                    }}
                    onWeightChange={(documentId, weight) => {
                      const newSelectedDocuments = selectedDocuments.map(doc => 
                        doc.id === documentId ? { ...doc, weight } : doc
                      );
                      setSelectedDocuments(newSelectedDocuments);
                    }}
                    onReupload={async (documentId, file) => {
                      console.log(`重新上传文档: ${file.name} (${documentId})`);
                      try {
                        // 调用 KnowledgeStackService 重新上传文档
                        await knowledgeStackService.reuploadDocument(documentId, file);
                        console.log('文档重新上传成功');
                      } catch (error) {
                        console.error('重新上传文档失败:', error);
                        throw error;
                      }
                    }}
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center h-64 bg-gray-50 rounded-lg">
                    <i className="fas fa-folder-open text-4xl text-gray-400 mb-4"></i>
                    <h4 className="text-lg font-medium text-gray-600 mb-2">无法加载文档</h4>
                    <p className="text-gray-500 text-center">
                      {courses.length === 0 
                        ? '课程信息加载中，请稍后再试' 
                        : courses[0]?.ksFolderId === null 
                          ? '课程的 KnowledgeStack 文件夹未设置，请联系管理员创建或更新课程。'
                          : '无法获取课程的 KnowledgeStack 文件夹信息'}
                    </p>
                    <button
                      onClick={() => setShowDocumentSelector(false)}
                      className="mt-6 px-4 py-2 bg-primary text-white rounded-md hover:bg-primary/90 transition-colors"
                    >
                      关闭
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
        
        {/* 任务监控组件 */}
        {showTaskMonitor && generationTaskId && (
          <TaskMonitor
            taskId={generationTaskId}
            onTaskComplete={(questions) => {
              if (questions && questions.length > 0) {
                setGeneratedQuestions(questions);
                // 将生成的题目添加到考试题目中
                setNewExamData(prev => ({
                  ...prev,
                  questions: [...prev.questions, ...questions.map((q: any) => ({
                    id: q.id || `q-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                    text: q.text,
                    type: q.type,
                    options: q.options || [],
                    correctAnswer: q.correctAnswer,
                    analysis: q.explanation || q.analysis || ''
                  }))],
                  totalQuestions: prev.questions.length + questions.length
                }));
              }
              // 任务完成后不自动关闭窗口，让用户可以看到详细的出题情况
              // 用户可以通过点击关闭按钮手动关闭
            }}
            onReturnToTask={() => {
              // 确保抽屉保持打开状态
              // 这里可以添加逻辑来跳转到题目预览视图
            }}
            onClose={() => {
              setShowTaskMonitor(false);
              setGenerationTaskId(null);
            }}
          />
        )}
        
        {/* 考试详情模态框 */}
        {isExamDetailModalOpen && selectedExam && (
          <div className="fixed inset-0 flex items-center justify-center z-50 overflow-y-auto animate-fade-in" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
            <div className="bg-white rounded-2xl p-6 max-w-4xl w-full max-h-[90vh] flex flex-col" style={{ boxShadow: '0 24px 64px rgba(196, 30, 58, 0.15)' }}>
              {/* Header */}
              <div className="relative flex justify-between items-center mb-6 pb-4" style={{ borderBottom: '1px solid rgba(196, 30, 58, 0.1)' }}>
                <div className="absolute bottom-0 left-0 w-16 h-0.5" style={{ background: 'linear-gradient(90deg, #c41e3a 0%, #e85d75 100%)' }}></div>
                <h3 className="text-lg font-semibold" style={{ color: '#2d1810', fontFamily: 'Playfair Display, Noto Sans SC, serif' }}>考试详情: {selectedExam.title}</h3>
                <button
                  onClick={() => setIsExamDetailModalOpen(false)}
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

              {loadingExamDetail ? (
                <div className="flex-1 flex items-center justify-center">
                  <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2" style={{ borderColor: '#c41e3a' }}></div>
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto custom-scrollbar">
                  {/* 基本信息 */}
                  <div className="mb-6">
                    <h4 className="font-medium mb-3 flex items-center gap-2" style={{ color: '#2d1810' }}>
                      <div className="w-1 h-4 rounded-full" style={{ background: 'linear-gradient(180deg, #c41e3a 0%, #e85d75 100%)' }}></div>
                      基本信息
                    </h4>
                    <div className="grid grid-cols-2 gap-4 p-4 rounded-xl" style={{ backgroundColor: '#fdf8f8', border: '1px solid rgba(196, 30, 58, 0.1)' }}>
                      <div>
                        <div className="grid grid-cols-2 gap-2 text-sm">
                          <div style={{ color: '#8b6b6b' }}>考试名称</div>
                          <div className="font-medium" style={{ color: '#2d1810' }}>{selectedExam.title}</div>
                          <div style={{ color: '#8b6b6b' }}>状态</div>
                          <div>
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                              selectedExam.status === 'draft'
                                ? 'bg-yellow-50 text-yellow-700 border-yellow-200'
                                : selectedExam.derivedStatus === 'In Progress'
                                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                                  : 'bg-gray-50 text-gray-700 border-gray-200'
                            }`}>
                              {selectedExam.status === 'draft'
                                ? '草稿'
                                : selectedExam.derivedStatus === 'In Progress'
                                  ? '进行中'
                                  : '已结束'}
                            </span>
                          </div>
                          <div style={{ color: '#8b6b6b' }}>题目数量</div>
                          <div style={{ color: '#2d1810' }}>{selectedExam.totalQuestions || 0}题</div>
                          <div style={{ color: '#8b6b6b' }}>及格分数</div>
                          <div style={{ color: '#2d1810' }}>{selectedExam.passingScore}分</div>
                        </div>
                      </div>
                      <div>
                        <div className="grid grid-cols-2 gap-2 text-sm">
                          <div style={{ color: '#8b6b6b' }}>关联课程</div>
                          <div style={{ color: '#2d1810' }}>{selectedExam.courseId ? `课程ID: ${selectedExam.courseId}` : '无'}</div>
                          <div style={{ color: '#8b6b6b' }}>截止日期</div>
                          <div style={{ color: '#2d1810' }}>{new Date(selectedExam.deadline).toLocaleString()}</div>
                          <div style={{ color: '#8b6b6b' }}>考试时长</div>
                          <div style={{ color: '#2d1810' }}>{selectedExam.durationMinutes}分钟</div>
                          <div style={{ color: '#8b6b6b' }}>允许尝试次数</div>
                          <div style={{ color: '#2d1810' }}>{selectedExam.allowedAttempts}次</div>
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  {/* 考试统计 */}
                  <div className="mb-6">
                    <h4 className="font-medium mb-3 flex items-center gap-2" style={{ color: '#2d1810' }}>
                      <div className="w-1 h-4 rounded-full" style={{ background: 'linear-gradient(180deg, #c41e3a 0%, #e85d75 100%)' }}></div>
                      考试统计
                    </h4>
                    <div className="grid grid-cols-4 gap-4 mb-4">
                      <div className="p-4 rounded-xl border transition-all hover:shadow-md" style={{ backgroundColor: '#fdf8f8', borderColor: 'rgba(196, 30, 58, 0.1)' }}>
                        <div className="text-sm mb-1" style={{ color: '#8b6b6b' }}>涉及人数</div>
                        <div className="text-2xl font-bold" style={{ color: '#2d1810' }}>{examStatistics?.totalParticipants || 0}</div>
                      </div>
                      <div className="p-4 rounded-xl border transition-all hover:shadow-md" style={{ backgroundColor: '#fdf8f8', borderColor: 'rgba(196, 30, 58, 0.1)' }}>
                        <div className="text-sm mb-1" style={{ color: '#8b6b6b' }}>平均分</div>
                        <div className="text-2xl font-bold" style={{ color: '#2d1810' }}>{examStatistics?.averageScore?.toFixed(1) || '0.0'}</div>
                      </div>
                      <div className="p-4 rounded-xl border transition-all hover:shadow-md" style={{ backgroundColor: '#fdf8f8', borderColor: 'rgba(196, 30, 58, 0.1)' }}>
                        <div className="text-sm mb-1" style={{ color: '#8b6b6b' }}>通过率</div>
                        <div className="text-2xl font-bold" style={{ color: '#c41e3a' }}>{examStatistics?.passRate?.toFixed(1) || '0.0'}%</div>
                      </div>
                      <div className="p-4 rounded-xl border transition-all hover:shadow-md" style={{ backgroundColor: '#fdf8f8', borderColor: 'rgba(196, 30, 58, 0.1)' }}>
                        <div className="text-sm mb-1" style={{ color: '#8b6b6b' }}>完成人数</div>
                        <div className="text-2xl font-bold" style={{ color: '#2d1810' }}>{examStatistics?.completed || 0}</div>
                      </div>
                    </div>

                    {/* 部门统计 */}
                    <div className="rounded-xl border" style={{ borderColor: 'rgba(196, 30, 58, 0.1)', backgroundColor: '#fdf8f8' }}>
                      <div className="p-4" style={{ borderBottom: '1px solid rgba(196, 30, 58, 0.1)' }}>
                        <h5 className="text-sm font-medium" style={{ color: '#2d1810' }}>部门统计</h5>
                      </div>
                      <div className="p-4">
                        <div className="grid grid-cols-4 gap-4 text-sm mb-2 font-medium" style={{ color: '#5c4033' }}>
                          <div>部门</div>
                          <div>参与人数</div>
                          <div>平均分</div>
                          <div>通过率</div>
                        </div>
                        {examDeptStats && examDeptStats.length > 0 ? (
                          examDeptStats.map((dept: any, index: number) => (
                            <div key={index} className="grid grid-cols-4 gap-4 text-sm py-2" style={{ color: '#5c4033', borderTop: '1px solid rgba(196, 30, 58, 0.05)' }}>
                              <div>{dept.department || '未分配'}</div>
                              <div>{dept.participantCount || 0}</div>
                              <div>{dept.averageScore?.toFixed(1) || '0.0'}</div>
                              <div>{dept.passRate?.toFixed(1) || '0.0'}%</div>
                            </div>
                          ))
                        ) : (
                          <div className="grid grid-cols-4 gap-4 text-sm py-2" style={{ color: '#8b6b6b' }}>
                            <div>暂无数据</div>
                            <div>-</div>
                            <div>-</div>
                            <div>-</div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                  
                  {/* 参与学员 */}
                  <div className="mb-6">
                    <h4 className="font-medium mb-3 flex items-center gap-2" style={{ color: '#2d1810' }}>
                      <div className="w-1 h-4 rounded-full" style={{ background: 'linear-gradient(180deg, #c41e3a 0%, #e85d75 100%)' }}></div>
                      参与学员
                      <button
                        onClick={async () => {
                          if (selectedExam) {
                            setLoadingExamDetail(true);
                            try {
                              // 清除考试相关的API缓存
                              clearRequestCache(`/exams/${selectedExam.id}/dashboard`);
                              clearRequestCache(`/exams/${selectedExam.id}/exempts`);
                              
                              // 重新获取最新数据
                              const dashboardData = await examApi.getExamDashboard(selectedExam.id);
                              
                              // 更新已完成参与人员数据
                              if (dashboardData.participants) {
                                setExamParticipants(dashboardData.participants.completed_list || []);
                              }
                              
                              // 从后端获取免考用户列表
                              const exemptData = await examApi.getExemptUsers(selectedExam.id);
                              const exemptUsers = exemptData.exempts || [];
                              const exemptUserIdsSet = new Set(exemptUsers.map((e: any) => String(e.userId)));
                              
                              // 从待考列表中分离出免考学员
                              const pendingList = dashboardData.participants?.pending_list || [];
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
                                  totalParticipants: (dashboardData.statistics.totalParticipants || 0) - exemptList.length,
                                  exemptCount: exemptList.length,
                                  completed: dashboardData.statistics.completed || 0,
                                  averageScore: dashboardData.statistics.averageScore || 0,
                                  passRate: dashboardData.statistics.passRate || 0
                                });
                                setExamDeptStats(dashboardData.statistics.departmentStats || []);
                              }
                            } catch (error) {
                              console.error('Failed to refresh exam data:', error);
                              alert('刷新数据失败，请稍后重试');
                            } finally {
                              setLoadingExamDetail(false);
                            }
                          }
                        }}
                        disabled={loadingExamDetail}
                        className={`ml-2 px-2 py-1 text-xs rounded flex items-center gap-1 transition-all ${loadingExamDetail ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                        title="刷新数据"
                      >
                        <i className={`fas fa-sync-alt ${loadingExamDetail ? 'fa-spin' : ''}`}></i>
                        刷新
                      </button>
                    </h4>

                    {/* 学员标签页 */}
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
                    
                    {/* 已完成学员 */}
                    {participantTab === 'completed' && (
                      examParticipants.length > 0 ? (
                        <div className="overflow-x-auto max-h-64 overflow-y-auto border border-gray-200 rounded-lg">
                          <table className="w-full text-xs whitespace-nowrap">
                            <thead className="sticky top-0 bg-gray-100">
                              <tr className="text-gray-600">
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
                              {examParticipants.map((participant) => (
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
                                  <td className="px-2 py-1.5 truncate max-w-[80px]">{participant.userDepartment || '未分配'}</td>
                                  <td className="px-2 py-1.5">{participant.score !== null ? participant.score.toFixed(1) : '-'}</td>
                                  <td className="px-2 py-1.5">
                                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium whitespace-nowrap ${participant.passed ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                                      {participant.passed ? '已通过' : '未通过'}
                                    </span>
                                  </td>
                                  <td className="px-2 py-1.5">{participant.attemptsUsed || participant.attemptNumber || 0}</td>
                                  <td className="px-2 py-1.5 text-[10px]">{participant.dateCompleted ? new Date(participant.dateCompleted).toLocaleString() : '-'}</td>
                                  <td className="px-2 py-1.5">
                                    <button
                                      onClick={async () => {
                                        if (window.confirm(`确定要重置${participant.userName}的考试次数吗？`)) {
                                          setIsResettingAttempt(true);
                                          try {
                                            await examApi.resetExamAttempts(selectedExam.id, participant.userId);
                                            // 刷新数据
                                            const dashboardData = await examApi.getExamDashboard(selectedExam.id);
                                            setExamParticipants(dashboardData.participants.completed_list);
                                            // 从待考列表中过滤掉当前免考名单中的用户
                                            const exemptUserIds = new Set(exemptParticipants.map(p => p.userId));
                                            const filteredPending = dashboardData.participants.pending_list.filter(
                                              (p: any) => !exemptUserIds.has(p.userId)
                                            );
                                            setPendingParticipants(filteredPending);
                                            // 更新统计数据
                                            if (dashboardData.statistics) {
                                              setExamStatistics({
                                                ...dashboardData.statistics,
                                                totalParticipants: dashboardData.statistics.totalParticipants - exemptParticipants.length,
                                                exemptCount: exemptParticipants.length
                                              });
                                            }
                                            alert('考试次数重置成功');
                                          } catch (error) {
                                            console.error('Failed to reset exam attempts:', error);
                                            alert('重置考试次数失败，请重试');
                                          } finally {
                                            setIsResettingAttempt(false);
                                          }
                                        }
                                      }}
                                      disabled={isResettingAttempt}
                                      className={`px-1.5 py-0.5 text-[10px] rounded text-white whitespace-nowrap ${isResettingAttempt ? 'bg-gray-400 cursor-not-allowed' : 'bg-primary hover:bg-blue-600'}`}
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
                    )}
                    
                    {/* 未参与学员 */}
                    {participantTab === 'pending' && (
                      pendingParticipants.length > 0 ? (
                        <div className="overflow-x-auto max-h-64 overflow-y-auto border border-gray-200 rounded-lg">
                          <table className="w-full text-xs whitespace-nowrap">
                            <thead className="sticky top-0 bg-gray-100">
                              <tr className="text-gray-600">
                                <th className="px-2 py-1.5 text-left">学员</th>
                                <th className="px-2 py-1.5 text-left">部门</th>
                                <th className="px-2 py-1.5 text-left w-16">操作</th>
                              </tr>
                            </thead>
                            <tbody>
                              {pendingParticipants.map((participant) => (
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
                                  <td className="px-2 py-1.5 truncate max-w-[80px]">{participant.userDepartment || '未分配'}</td>
                                  <td className="px-2 py-1.5">
                                    <button
                                      onClick={async () => {
                                        if (window.confirm(`确定要将${participant.userName}设为免考吗？`)) {
                                          setIsUpdatingExempt(true);
                                          try {
                                            await examApi.setExempt(selectedExam.id, participant.userId);
                                            // 将学员从待考列表移到免考列表
                                            const updatedPending = pendingParticipants.filter(p => p.userId !== participant.userId);
                                            const exemptParticipant = {
                                              ...participant,
                                              exemptDate: new Date().toISOString()
                                            };
                                            setPendingParticipants(updatedPending);
                                            setExemptParticipants([...exemptParticipants, exemptParticipant]);
                                            // 更新统计数据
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
                    
                    {/* 免考名单 */}
                    {participantTab === 'exempt' && (
                      exemptParticipants.length > 0 ? (
                        <div className="overflow-x-auto max-h-64 overflow-y-auto border border-gray-200 rounded-lg">
                          <table className="w-full text-xs whitespace-nowrap">
                            <thead className="sticky top-0 bg-gray-100">
                              <tr className="text-gray-600">
                                <th className="px-2 py-1.5 text-left">学员</th>
                                <th className="px-2 py-1.5 text-left">部门</th>
                                <th className="px-2 py-1.5 text-left">免考时间</th>
                                <th className="px-2 py-1.5 text-left w-16">操作</th>
                              </tr>
                            </thead>
                            <tbody>
                              {exemptParticipants.map((participant) => (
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
                                  <td className="px-2 py-1.5 truncate max-w-[80px]">{participant.userDepartment || '未分配'}</td>
                                  <td className="px-2 py-1.5 text-[10px]">{participant.exemptDate ? new Date(participant.exemptDate).toLocaleString() : '-'}</td>
                                  <td className="px-2 py-1.5">
                                    <button
                                      onClick={async () => {
                                        if (window.confirm(`确定要将${participant.userName}重新纳入考试范围吗？`)) {
                                          setIsUpdatingExempt(true);
                                          try {
                                            await examApi.removeExempt(selectedExam.id, participant.userId);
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
                                      className={`px-1.5 py-0.5 text-[10px] rounded text-white whitespace-nowrap ${isUpdatingExempt ? 'bg-gray-400 cursor-not-allowed' : 'bg-primary hover:bg-blue-600'}`}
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
                  
                  {/* 考试题目 */}
                  {selectedExam.questions && selectedExam.questions.length > 0 && (
                    <div>
                      <h4 className="font-medium mb-3 flex items-center gap-2" style={{ color: '#2d1810' }}>
                        <div className="w-1 h-4 rounded-full" style={{ background: 'linear-gradient(180deg, #c41e3a 0%, #e85d75 100%)' }}></div>
                        考试题目
                      </h4>
                      <div className="space-y-4">
                        {selectedExam.questions.map((question: any, index: number) => (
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
                                    <span className="inline-block px-2 py-0.5 rounded text-xs mr-2 mb-2" style={{ backgroundColor: 'rgba(22, 163, 74, 0.1)', color: '#16a34a' }}>多选题</span>
                                  )}
                                  {question.type === 'true_false' && (
                                    <span className="inline-block px-2 py-0.5 rounded text-xs mr-2 mb-2" style={{ backgroundColor: 'rgba(245, 158, 11, 0.1)', color: '#b45309' }}>判断题</span>
                                  )}
                                  {question.type === 'fill_in_the_blank_single' && (
                                    <span className="inline-block px-2 py-0.5 rounded text-xs mr-2 mb-2" style={{ backgroundColor: 'rgba(139, 92, 246, 0.1)', color: '#7c3aed' }}>填空题（单空）</span>
                                  )}
                                  {question.type === 'fill_in_the_blank_multi' && (
                                    <span className="inline-block px-2 py-0.5 rounded text-xs mr-2 mb-2" style={{ backgroundColor: 'rgba(139, 92, 246, 0.1)', color: '#7c3aed' }}>填空题（多空）</span>
                                  )}
                                  <p className="text-sm font-medium" style={{ color: '#2d1810' }}>{question.text}</p>
                                </div>

                                {/* 选项 */}
                                {(question.choices && question.choices.length > 0) || (question.options && question.options.length > 0) && (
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
                                      return (question.choices || question.options).map((option: any, optIndex: number) => {
                                        const optionId = option.id || String.fromCharCode(65 + optIndex);
                                        const optionText = option.text || option;
                                        const isCorrect = correctAnswers.includes(optionId) || correctAnswers.includes(optionText);

                                        return (
                                          <div key={optionId || optIndex} className="text-xs" style={{ color: isCorrect ? '#16a34a' : '#5c4033' }}>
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
                                {question.type === 'true_false' && !question.choices && (
                                  <div className="mt-2 mb-3">
                                    <div className="text-xs font-medium" style={{ color: '#16a34a' }}>
                                      正确答案: {question.correctAnswer === 'true' ? '正确' : '错误'}
                                    </div>
                                  </div>
                                )}

                                {/* 单空填空题答案 */}
                                {question.type === 'fill_in_the_blank_single' && (
                                  <div className="mt-2 mb-3">
                                    <div className="text-xs font-medium" style={{ color: '#16a34a' }}>
                                      正确答案: {question.correctAnswer}
                                    </div>
                                  </div>
                                )}

                                {/* 多空填空题答案 */}
                                {question.type === 'fill_in_the_blank_multi' && (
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
                                      {(question.explanation || question.analysis) ? (
                                        <>
                                          <div className="rounded px-2 py-1 mb-2 text-xs font-medium" style={{ backgroundColor: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>
                                            <i className="fas fa-info-circle mr-1"></i>
                                            AI解析仅供参考
                                          </div>
                                          {question.explanation || question.analysis}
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
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
        
        {/* 恢复考试创建模态框按钮 */}
        {isCreateModalOpen && isExamModalMinimized && (
          <div className="fixed bottom-6 right-6 z-50">
            <button
              onClick={() => setIsExamModalMinimized(false)}
              className="px-4 py-2 bg-primary text-white rounded-full shadow-lg flex items-center gap-2 hover:bg-primary/90 transition-colors"
            >
              <i className="fas fa-window-restore"></i>
              <span>恢复考试创建: {newExamData.title || '未命名考试'}</span>
            </button>
          </div>
        )}
        
        {/* 延期模态框 */}
        {isExtendDeadlineModalOpen && selectedExam && (
          <div className="fixed inset-0 flex items-center justify-center z-50 animate-fade-in" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
            <div className="bg-white rounded-2xl p-6 max-w-md w-full" style={{ boxShadow: '0 24px 64px rgba(196, 30, 58, 0.15)' }}>
              {/* Header */}
              <div className="relative flex justify-between items-center mb-6 pb-4" style={{ borderBottom: '1px solid rgba(196, 30, 58, 0.1)' }}>
                <div className="absolute bottom-0 left-0 w-12 h-0.5" style={{ background: 'linear-gradient(90deg, #c41e3a 0%, #e85d75 100%)' }}></div>
                <h3 className="text-lg font-semibold" style={{ color: '#2d1810', fontFamily: 'Playfair Display, Noto Sans SC, serif' }}>延期考试</h3>
                <button
                  onClick={() => setIsExtendDeadlineModalOpen(false)}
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

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: '#5c4033' }}>考试名称</label>
                  <input
                    type="text"
                    value={selectedExam.title}
                    disabled
                    className="w-full px-3 py-2 border rounded-lg text-sm"
                    style={{ borderColor: '#e8d5d5', backgroundColor: '#fdf8f8', color: '#8b6b6b' }}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: '#5c4033' }}>当前截止日期</label>
                  <input
                    type="text"
                    value={new Date(selectedExam.deadline).toLocaleString()}
                    disabled
                    className="w-full px-3 py-2 border rounded-lg text-sm"
                    style={{ borderColor: '#e8d5d5', backgroundColor: '#fdf8f8', color: '#8b6b6b' }}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: '#5c4033' }}>新截止日期</label>
                  <input
                    type="datetime-local"
                    value={newDeadline}
                    onChange={(e) => setNewDeadline(e.target.value)}
                    className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none transition-all"
                    style={{ borderColor: '#e8d5d5', backgroundColor: '#fdf8f8', color: '#2d1810' }}
                    onFocus={(e) => {
                      e.currentTarget.style.borderColor = '#c41e3a';
                      e.currentTarget.style.boxShadow = '0 0 0 3px rgba(196, 30, 58, 0.1)';
                    }}
                    onBlur={(e) => {
                      e.currentTarget.style.borderColor = '#e8d5d5';
                      e.currentTarget.style.boxShadow = 'none';
                    }}
                    required
                  />
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-3 pt-4" style={{ borderTop: '1px solid rgba(196, 30, 58, 0.1)' }}>
                <button
                  onClick={() => setIsExtendDeadlineModalOpen(false)}
                  className="px-5 py-2 rounded-full text-sm font-medium transition-all"
                  style={{ backgroundColor: '#f5eded', color: '#5c4033' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = '#e8d5d5';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = '#f5eded';
                  }}
                >
                  取消
                </button>
                <button
                  onClick={handleExtendDeadline}
                  className="px-5 py-2 rounded-full text-sm font-medium transition-all hover:-translate-y-0.5"
                  style={{
                    background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)',
                    color: 'white',
                    boxShadow: '0 4px 12px rgba(196, 30, 58, 0.3)'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.boxShadow = '0 6px 16px rgba(196, 30, 58, 0.4)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.boxShadow = '0 4px 12px rgba(196, 30, 58, 0.3)';
                  }}
                >
                  确认延期
                </button>
              </div>
            </div>
          </div>
        )}
        
        {/* 题库详情模态框 */}
        {showQuestionBankDetails && selectedQuestionBank && (
          <div className="fixed inset-0 flex items-center justify-center z-50" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
            <div className="bg-white rounded-lg w-full max-w-4xl h-[80vh] overflow-hidden flex flex-col" style={{ boxShadow: '0 24px 64px rgba(196, 30, 58, 0.15)' }}>
              <div className="flex justify-between items-center p-4" style={{ borderBottom: '1px solid rgba(196, 30, 58, 0.1)', background: 'linear-gradient(135deg, #fdf8f8 0%, #f5eded 100%)' }}>
                <h3 className="text-lg font-semibold" style={{ color: '#2d1810' }}>{selectedQuestionBank.name} - 题目配置</h3>
                <button
                  onClick={async () => {
                    try {
                      const data = await questionBankApi.getAllQuestionBanks({ courseId }, 1, 100, true);
                      const banks = Array.isArray(data) ? data : (data.questionBanks || []);
                      setQuestionBanks(banks);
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
                <div className="w-64 p-4 overflow-y-auto" style={{ borderRight: '1px solid rgba(196, 30, 58, 0.1)', background: 'linear-gradient(135deg, #fdf8f8 0%, #f5eded 100%)' }}>
                  <h4 className="text-sm font-medium mb-3" style={{ color: '#2d1810' }}>题目类型</h4>
                  <div className="space-y-2">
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
                          <i className="fas fa-pen text-sm" style={{ color: '#c41e3a' }}></i>
                          <span className="text-sm font-medium" style={{ color: '#2d1810' }}>填空题（多空）</span>
                        </div>
                        <span className="text-xs px-2 py-1 rounded-full" style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>
                          {selectedQuestionBank.questionStats?.fill_multi || 0} 题
                        </span>
                      </div>
                    </div>
                  </div>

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
                      className="w-full py-2 px-4 rounded-md text-sm font-medium flex items-center justify-center gap-2 transition-all hover:-translate-y-0.5"
                      style={{ background: 'white', border: '1px solid #c41e3a', color: '#c41e3a' }}
                    >
                      <i className="fas fa-plus"></i>
                      手动添加题目
                    </button>

                    <button
                      onClick={() => setShowImportDialog(true)}
                      className="w-full py-2 px-4 rounded-md text-sm font-medium flex items-center justify-center gap-2 transition-all hover:-translate-y-0.5"
                      style={{ background: 'white', border: '1px solid #c41e3a', color: '#c41e3a' }}
                    >
                      <i className="fas fa-file-import"></i>
                      批量导入题目
                    </button>
                  </div>
                </div>
                
                <div className="flex-1 p-4 overflow-y-auto" style={{ background: 'linear-gradient(135deg, #fdf8f8 0%, #ffffff 100%)' }}>
                  <div className="mb-4 flex justify-between items-center">
                    <h4 className="text-sm font-medium" style={{ color: '#2d1810' }}>
                      {selectedQuestionType === 'single' ? '单选题列表' :
                       selectedQuestionType === 'multiple' ? '多选题列表' :
                       selectedQuestionType === 'judgment' ? '判断题列表' :
                       selectedQuestionType === 'fill' ? '填空题（单空）列表' : '填空题（多空）列表'}
                    </h4>
                    <div className="text-xs" style={{ color: '#d4a5a5' }}>
                      共 {selectedQuestionBank.questionStats?.[selectedQuestionType] || 0} 题
                    </div>
                  </div>
                  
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
                                 selectedQuestionType === 'multiple' ? '多选题' :
                                 selectedQuestionType === 'judgment' ? '判断题' :
                                 selectedQuestionType === 'fill' ? '填空题（单空）' : '填空题（多空）'}，点击左侧按钮添加
                        </p>
                      </div>
                    ) : (
                      bankQuestions.map((question) => (
                        <div key={question.id} className="bg-white rounded-md p-4 shadow-sm hover:shadow-md transition-shadow" style={{ border: '1px solid rgba(196, 30, 58, 0.1)' }}>
                          {editingQuestionId === question.id && editingQuestionData ? (
                            // 编辑模式
                            <div className="space-y-4">
                              <div className="flex justify-between items-center mb-2">
                                <span className="text-xs px-2 py-1 rounded-full" style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>
                                  {editingQuestionData.type === 'single_choice' ? '单选题' :
                                   editingQuestionData.type === 'multiple_choice' ? '多选题' :
                                   editingQuestionData.type === 'true_false' ? '判断题' :
                                   editingQuestionData.type === 'fill_in_the_blank_single' ? '填空题（单空）' : '填空题（多空）'}
                                </span>
                                <span className="text-xs" style={{ color: '#d4a5a5' }}>编辑模式</span>
                              </div>

                              {/* 题干编辑 */}
                              <div>
                                <label className="block text-xs font-medium mb-1" style={{ color: '#2d1810' }}>题干</label>
                                <textarea
                                  value={editingQuestionData.text}
                                  onChange={(e) => updateEditingQuestionField('text', e.target.value)}
                                  className="w-full border rounded-md p-2 text-sm outline-none resize-none transition-colors"
                                  style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                                  onFocus={(e) => e.target.style.borderColor = '#c41e3a'}
                                  onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'}
                                  rows={2}
                                  placeholder="请输入题干"
                                />
                              </div>

                              {/* 选项编辑（单选题、多选题和判断题） */}
                              {(editingQuestionData.type === 'single_choice' || editingQuestionData.type === 'multiple_choice' || editingQuestionData.type === 'true_false') && (
                                <div>
                                  <label className="block text-xs font-medium mb-2" style={{ color: '#2d1810' }}>选项</label>
                                  <div className="space-y-2">
                                    {editingQuestionData.options.map((opt: string, optIndex: number) => (
                                      <div key={optIndex} className="flex items-center gap-2">
                                        <input
                                          type="text"
                                          value={opt}
                                          onChange={(e) => updateEditingQuestionOption(optIndex, e.target.value)}
                                          className="flex-1 border rounded-md p-2 text-sm outline-none transition-colors"
                                          style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                                          onFocus={(e) => e.target.style.borderColor = '#c41e3a'}
                                          onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'}
                                          placeholder={`选项 ${String.fromCharCode(65 + optIndex)}`}
                                        />
                                        {editingQuestionData.type === 'multiple_choice' ? (
                                          <input
                                            type="checkbox"
                                            checked={(editingQuestionData.correctAnswer || '').split(',').includes(opt)}
                                            onChange={(e) => {
                                              const currentAnswers = (editingQuestionData.correctAnswer || '').split(',').filter(Boolean);
                                              let newAnswers;
                                              if (e.target.checked) {
                                                newAnswers = [...currentAnswers, opt];
                                              } else {
                                                newAnswers = currentAnswers.filter(a => a !== opt);
                                              }
                                              updateEditingQuestionField('correctAnswer', newAnswers.join(','));
                                            }}
                                            className="w-4 h-4"
                                            style={{ accentColor: '#c41e3a' }}
                                            title="设为正确答案"
                                          />
                                        ) : (
                                          <input
                                            type="radio"
                                            name={`correct-${question.id}`}
                                            checked={editingQuestionData.correctAnswer === opt}
                                            onChange={() => updateEditingQuestionField('correctAnswer', opt)}
                                            className="w-4 h-4"
                                            style={{ accentColor: '#c41e3a' }}
                                            title="设为正确答案"
                                          />
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                  <p className="text-xs mt-1" style={{ color: '#d4a5a5' }}>
                                    <i className="fas fa-info-circle mr-1"></i>
                                    {editingQuestionData.type === 'multiple_choice' ? '勾选多个选项标记正确答案' : '选择单选框标记正确答案'}
                                  </p>
                                </div>
                              )}

                              {/* 正确答案编辑（填空题） */}
                              {(editingQuestionData.type === 'fill_in_the_blank_single' || editingQuestionData.type === 'fill_in_the_blank_multi') && (
                                <div>
                                  <label className="block text-xs font-medium mb-1" style={{ color: '#2d1810' }}>正确答案</label>
                                  <input
                                    type="text"
                                    value={editingQuestionData.correctAnswer}
                                    onChange={(e) => updateEditingQuestionField('correctAnswer', e.target.value)}
                                    className="w-full border rounded-md p-2 text-sm outline-none transition-colors"
                                    style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                                    onFocus={(e) => e.target.style.borderColor = '#c41e3a'}
                                    onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'}
                                    placeholder={editingQuestionData.type === 'fill_in_the_blank_multi' ? "多个答案用逗号分隔" : "请输入正确答案"}
                                  />
                                </div>
                              )}

                              {/* 解析编辑 */}
                              <div>
                                <label className="block text-xs font-medium mb-1" style={{ color: '#2d1810' }}>解析</label>
                                <textarea
                                  value={editingQuestionData.analysis || ''}
                                  onChange={(e) => updateEditingQuestionField('analysis', e.target.value)}
                                  className="w-full border rounded-md p-2 text-sm outline-none resize-none transition-colors"
                                  style={{ borderColor: 'rgba(196, 30, 58, 0.2)' }}
                                  onFocus={(e) => e.target.style.borderColor = '#c41e3a'}
                                  onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.2)'}
                                  rows={3}
                                  placeholder="请输入题目解析（可选）"
                                />
                              </div>

                              {/* 保存/取消按钮 */}
                              <div className="flex justify-end gap-2 pt-2" style={{ borderTop: '1px solid rgba(196, 30, 58, 0.1)' }}>
                                <button
                                  onClick={cancelEditQuestion}
                                  disabled={isSavingQuestion}
                                  className="px-3 py-1.5 text-sm rounded-md transition-colors disabled:opacity-50"
                                  style={{ color: '#2d1810', background: 'rgba(196, 30, 58, 0.08)' }}
                                >
                                  取消
                                </button>
                                <button
                                  onClick={saveEditQuestion}
                                  disabled={isSavingQuestion}
                                  className="px-3 py-1.5 text-sm rounded-md transition-colors disabled:opacity-50 flex items-center gap-1"
                                  style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white' }}
                                >
                                  {isSavingQuestion ? (
                                    <>
                                      <i className="fas fa-circle-notch fa-spin"></i>
                                      保存中...
                                    </>
                                  ) : (
                                    <>
                                      <i className="fas fa-check"></i>
                                      保存
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          ) : (
                            // 展示模式
                            <>
                              <div className="flex justify-between items-start mb-2">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs px-2 py-1 rounded-full" style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>
                                    {question.type === 'single_choice' ? '单选题' :
                                     question.type === 'multiple_choice' ? '多选题' :
                                     question.type === 'true_false' ? '判断题' :
                                     question.type === 'fill_in_the_blank_single' ? '填空题（单空）' : '填空题（多空）'}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={() => startEditQuestion(question)}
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

                              <div className="text-sm font-medium mb-3" style={{ color: '#2d1810' }}>
                                {question.text}
                              </div>

                              {(question.type === 'single_choice' || question.type === 'multiple_choice' || question.type === 'true_false') && question.options && question.options.length > 0 && (
                                <div className="space-y-2 mb-3">
                                  {question.options.map((opt: string, optIndex: number) => {
                                    const isCorrect = question.type === 'multiple_choice'
                                      ? (question.correctAnswer || '').split(',').includes(opt)
                                      : question.correctAnswer === opt;
                                    return (
                                      <div key={optIndex} className="px-3 py-2 rounded" style={{ border: isCorrect ? '1px solid #22c55e' : '1px solid rgba(196, 30, 58, 0.1)', background: isCorrect ? 'rgba(34, 197, 94, 0.05)' : 'white' }}>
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

                              <div className="flex items-center gap-2 mb-3">
                                <span className="text-xs font-medium" style={{ color: '#5a3a3a' }}>正确答案:</span>
                                <span className="text-xs px-2 py-1 rounded" style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>
                                  {question.correctAnswer}
                                </span>
                              </div>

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
                                    className="flex items-center justify-between w-full text-left mb-2 text-sm font-medium"
                                    style={{ color: '#2d1810' }}
                                  >
                                    <span className="flex items-center">
                                      <i className="fas fa-book-open mr-2" style={{ color: '#d4a5a5' }}></i>
                                      解析
                                    </span>
                                    <i className={`fas fa-chevron-${analysisExpandedState[question.id] ? 'up' : 'down'} transition-transform duration-200`} style={{ color: '#d4a5a5' }}></i>
                                  </button>
                                  <div
                                    className={`overflow-hidden transition-all duration-300 ease-in-out ${analysisExpandedState[question.id] ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'}`}
                                  >
                                    <div className="rounded-lg p-3 text-sm leading-relaxed whitespace-pre-line overflow-y-auto max-h-96" style={{ background: 'rgba(196, 30, 58, 0.03)', border: '1px solid rgba(196, 30, 58, 0.1)', color: '#5a3a3a' }}>
                                      <div className="rounded px-2 py-1 mb-2 text-xs font-medium" style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>
                                        <i className="fas fa-info-circle mr-1"></i>
                                        AI解析仅供参考
                                      </div>
                                      {question.analysis}
                                    </div>
                                  </div>
                                </div>
                              )}
                            </>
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
        
        {/* AI生成题目模态框 */}
        {showGenerateQuestionsModal && selectedQuestionBank && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 animate-fade-in">
            <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl overflow-hidden max-h-[90vh] flex flex-col">
              <div className="px-6 py-4 border-b border-[#e8d5d5] flex justify-between items-center bg-[#fdf8f8]">
                <h3 className="font-semibold text-[#2d1810]">AI智能生成题目 - {selectedQuestionBank.name}</h3>
                <button
                  onClick={() => {
                    setShowGenerateQuestionsModal(false);
                    setIsGeneratingBankQuestions(false);
                  }}
                  className="text-[#8b6b6b] hover:text-[#c41e3a] transition-colors"
                >
                  <i className="fas fa-times"></i>
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto flex-1">
                <div className="bg-white rounded-2xl shadow-sm border border-[#e8d5d5] p-6 mb-6">
                     <div className="flex justify-between items-center mb-4">
                        <h3 className="text-lg font-bold text-[#2d1810] flex items-center gap-2">
                           <i className="fas fa-magic text-[#c41e3a]"></i> AI 智能出题
                        </h3>
                     </div>

                     {/* 出题方式选项卡 */}
                     <div className="mb-6 border-b border-[#e8d5d5]">
                       <ul className="flex space-x-6">
                         <li>
                           <button
                             onClick={() => setBankActiveGenerationTab('folder')}
                             className={`px-1 py-3 text-sm font-medium border-b-2 transition-colors ${bankActiveGenerationTab === 'folder'
                               ? 'border-[#c41e3a] text-[#c41e3a]'
                               : 'border-transparent text-[#8b6b6b] hover:text-[#5c4033] hover:border-[#d4a5a5]'}`}
                           >
                             基于课程文件夹
                           </button>
                         </li>
                         <li>
                           <button
                             onClick={() => setBankActiveGenerationTab('document')}
                             className={`px-1 py-3 text-sm font-medium border-b-2 transition-colors ${bankActiveGenerationTab === 'document'
                               ? 'border-[#c41e3a] text-[#c41e3a]'
                               : 'border-transparent text-[#8b6b6b] hover:text-[#5c4033] hover:border-[#d4a5a5]'}`}
                           >
                             基于指定文档
                           </button>
                         </li>
                       </ul>
                     </div>
                     
                     {/* 基于课程文件夹出题 */}
                     {bankActiveGenerationTab === 'folder' && (
                       <>
                         <div className="grid grid-cols-5 gap-4">
                         <div>
                            <label className="block text-xs font-bold text-[#8b6b6b] mb-1">单选题</label>
                            <input type="number" min="0" value={countChoice} onChange={e => setCountChoice(Number(e.target.value))} className="w-full border border-[#e8d5d5] rounded-lg p-2 text-sm outline-none focus:border-[#c41e3a] focus:ring-1 focus:ring-[#c41e3a] bg-[#fdf8f8]" disabled={isGeneratingBankQuestions} />
                         </div>
                         <div>
                            <label className="block text-xs font-bold text-[#8b6b6b] mb-1">多选题</label>
                            <input type="number" min="0" value={countMultipleChoice} onChange={e => setCountMultipleChoice(Number(e.target.value))} className="w-full border border-[#e8d5d5] rounded-lg p-2 text-sm outline-none focus:border-[#c41e3a] focus:ring-1 focus:ring-[#c41e3a] bg-[#fdf8f8]" disabled={isGeneratingBankQuestions} />
                         </div>
                         <div>
                            <label className="block text-xs font-bold text-[#8b6b6b] mb-1">判断题</label>
                            <input type="number" min="0" value={countTrueFalse} onChange={e => setCountTrueFalse(Number(e.target.value))} className="w-full border border-[#e8d5d5] rounded-lg p-2 text-sm outline-none focus:border-[#c41e3a] focus:ring-1 focus:ring-[#c41e3a] bg-[#fdf8f8]" disabled={isGeneratingBankQuestions} />
                         </div>
                         <div>
                            <label className="block text-xs font-bold text-[#8b6b6b] mb-1">填空（单空）</label>
                            <input type="number" min="0" value={countFillInBlank} onChange={e => setCountFillInBlank(Number(e.target.value))} className="w-full border border-[#e8d5d5] rounded-lg p-2 text-sm outline-none focus:border-[#c41e3a] focus:ring-1 focus:ring-[#c41e3a] bg-[#fdf8f8]" disabled={isGeneratingBankQuestions} />
                         </div>
                         <div>
                            <label className="block text-xs font-bold text-[#8b6b6b] mb-1">填空（多空）</label>
                            <input type="number" min="0" value={countFillInBlankMulti} onChange={e => setCountFillInBlankMulti(Number(e.target.value))} className="w-full border border-[#e8d5d5] rounded-lg p-2 text-sm outline-none focus:border-[#c41e3a] focus:ring-1 focus:ring-[#c41e3a] bg-[#fdf8f8]" disabled={isGeneratingBankQuestions} />
                         </div>
                     </div>

                         <div className="mt-4 flex justify-end">
                           <button
                               onClick={handleGenerateBankQuestions}
                               disabled={isGeneratingBankQuestions}
                               className="px-6 py-2 bg-gradient-to-r from-[#c41e3a] to-[#e85d75] text-white rounded-full shadow-md hover:shadow-lg transition-all flex items-center gap-2 text-sm font-medium disabled:opacity-70"
                           >
                               {isGeneratingBankQuestions ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="fas fa-bolt"></i>}
                               生成题目
                           </button>
                         </div>

                     {isGeneratingBankQuestions && (
                      <div className="mt-4">
                        <div className="flex justify-between items-center mb-1">
                          <span className="text-sm text-[#8b6b6b]">{generationStepMessage || '准备中...'}</span>
                          <span className="text-sm font-medium text-[#c41e3a]">{generationProgress}%</span>
                        </div>
                        <div className="w-full bg-[#f5eded] rounded-full h-2.5">
                          <div className="bg-gradient-to-r from-[#c41e3a] to-[#e85d75] h-2.5 rounded-full transition-all duration-500" style={{ width: `${generationProgress}%` }}></div>
                        </div>
                        <div className="mt-2 flex justify-center">
                          <button
                            onClick={handleCancelBankQuestionGeneration}
                            disabled={isCancelling}
                            className="text-sm text-[#c41e3a] hover:text-[#e85d75] transition-colors"
                          >
                            {isCancelling ? '取消中...' : '取消生成'}
                          </button>
                        </div>
                      </div>
                    )}
                       </>
                     )}
                     
                     {/* 基于指定文档出题 */}
                     {bankActiveGenerationTab === 'document' && (
                       <div className="space-y-6">
                         {/* 文档选择器 */}
                         <div>
                           <div className="flex justify-between items-center mb-3">
                             <h6 className="text-sm font-medium text-[#5c4033]">选择文档</h6>
                             <button
                               onClick={() => setShowBankDocumentSelector(true)}
                               className="text-sm text-[#c41e3a] hover:text-[#e85d75] transition-colors"
                             >
                               <i className="fas fa-folder-open mr-1"></i> 选择文档
                             </button>
                           </div>
                           <div className="bg-[#fdf8f8] rounded-lg p-4 min-h-[120px] border border-[#e8d5d5]">
                             {bankSelectedDocuments.length === 0 ? (
                               <div className="text-center text-[#8b6b6b] py-4">
                                 <i className="fas fa-file-alt text-2xl mb-2 opacity-50"></i>
                                 <p className="text-sm">未选择文档，请点击上方按钮选择</p>
                               </div>
                             ) : (
                               <div className="space-y-2">
                                 {bankSelectedDocuments.map((doc, index) => (
                                   <div key={doc.id} className="flex justify-between items-center p-2 bg-white rounded-lg border border-[#e8d5d5]">
                                     <div className="flex items-center gap-2">
                                       <i className="fas fa-file-text text-[#c41e3a]"></i>
                                       <span className="text-sm font-medium text-[#5c4033] truncate max-w-[200px]">{doc.name}</span>
                                     </div>
                                     <div className="flex items-center gap-3">
                                       <div className="flex items-center gap-2">
                                         <label className="text-xs text-[#8b6b6b]">权重:</label>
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
                                           className="w-16 border border-[#e8d5d5] rounded p-1 text-xs bg-white focus:border-[#c41e3a] outline-none"
                                         />
                                       </div>
                                       <button
                                         onClick={() => {
                                           setBankSelectedDocuments(bankSelectedDocuments.filter((_, i) => i !== index));
                                         }}
                                         className="text-[#c41e3a] hover:text-[#e85d75] text-sm"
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
                           <h6 className="text-sm font-medium text-[#5c4033] mb-3">题目配置</h6>
                           <div className="space-y-4">
                             <div>
                               <label className="block text-xs font-bold text-[#8b6b6b] mb-1">总题目数</label>
                               <div className="w-full border border-[#e8d5d5] rounded-lg p-2 text-sm bg-[#fdf8f8] text-[#5c4033]">
                                 {bankQuestionConfig.totalQuestions} 题
                               </div>
                             </div>

                             <div>
                               <label className="block text-xs font-bold text-[#8b6b6b] mb-1">题型数量</label>
                               <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                 {bankQuestionConfig.questionTypes.map((typeConfig) => (
                                   <div key={typeConfig.type} className="flex flex-col gap-2">
                                     <label className="text-sm text-[#5c4033]">
                                       {typeConfig.type === 'single_choice' && '单选题'}
                                       {typeConfig.type === 'multiple_choice' && '多选题'}
                                       {typeConfig.type === 'true_false' && '判断题'}
                                       {typeConfig.type === 'fill_in_the_blank_single' && '填空题（单空）'}
                                       {typeConfig.type === 'fill_in_the_blank_multi' && '填空题（多空）'}
                                     </label>
                                     <input
                                       type="number"
                                       min="0"
                                       max="50"
                                       value={typeConfig.count}
                                       onChange={(e) => {
                                         const newCount = Number(e.target.value);
                                         const newQuestionTypes = [...bankQuestionConfig.questionTypes];
                                         const index = newQuestionTypes.findIndex(t => t.type === typeConfig.type);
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
                                       className="w-full border border-[#e8d5d5] rounded-lg p-2 text-sm outline-none focus:border-[#c41e3a] focus:ring-1 focus:ring-[#c41e3a] bg-[#fdf8f8]"
                                     />
                                   </div>
                                 ))}
                               </div>
                             </div>
                           </div>
                         </div>

                         {/* 生成按钮 */}
                         <div className="flex justify-end">
                           <button
                             onClick={handleGenerateBankQuestionsByDocuments}
                             disabled={isGeneratingBankByDocuments || bankSelectedDocuments.length === 0}
                             className="px-6 py-2 bg-gradient-to-r from-[#c41e3a] to-[#e85d75] text-white rounded-full shadow-md hover:shadow-lg transition-all flex items-center gap-2 text-sm font-medium disabled:opacity-70"
                           >
                             {isGeneratingBankByDocuments ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="fas fa-bolt"></i>}
                             生成题目
                           </button>
                         </div>
                       </div>
                     )}
                </div>
                
                <div className="bg-white rounded-2xl shadow-sm border border-[#e8d5d5] p-6">
                    <div className="flex justify-between items-center mb-6">
                        <div>
                            <h3 className="text-lg font-bold text-[#2d1810]">生成的题目</h3>
                            <p className="text-sm text-[#8b6b6b]">总计 {generatedBankQuestions.length} 题</p>
                        </div>
                    </div>

                    {generatedBankQuestions.length === 0 ? (
                        <div className="bg-[#fdf8f8] rounded-xl border border-dashed border-[#d4a5a5] p-12 text-center text-[#8b6b6b]">
                            <i className="fas fa-clipboard-list text-4xl mb-3 opacity-50"></i>
                            <p>暂无生成的题目，请点击上方按钮生成</p>
                        </div>
                    ) : (
                        <div className="space-y-6">
                            {generatedBankQuestions.map((q, index) => (
                                <div key={q.id} className="bg-[#fdf8f8] rounded-xl p-6 border border-[#e8d5d5] relative group">
                                    <button
                                        onClick={() => {
                                          setGeneratedBankQuestions(generatedBankQuestions.filter(gq => gq.id !== q.id));
                                        }}
                                        className="absolute top-4 right-4 text-[#d4a5a5] hover:text-[#c41e3a] transition-colors"
                                    >
                                        <i className="fas fa-trash-alt"></i>
                                    </button>

                                    <div className="flex gap-4">
                                        <span className="font-bold text-[#d4a5a5] text-lg">Q{index + 1}</span>
                                        <div className="flex-1 space-y-4">
                                            <div className="flex items-center gap-2 mb-2">
                                                <span className="text-xs bg-white border border-[#e8d5d5] rounded-lg px-2 py-1 text-[#5c4033]">
                                                  {q.type === 'single_choice' ? '单选题' :
                                                   q.type === 'multiple_choice' ? '多选题' :
                                                   q.type === 'true_false' ? '判断题' :
                                                   q.type === 'fill_in_the_blank_single' ? '填空题（单空）' :
                                                   q.type === 'fill_in_the_blank_multi' ? '填空题（多空）' : q.type}
                                                </span>
                                            </div>

                                            <div className="text-sm font-medium text-[#2d1810]">
                                              {q.text}
                                            </div>

                                            {(q.type === 'single_choice' || q.type === 'multiple_choice' || q.type === 'true_false') && q.options && q.options.length > 0 && (
                                                <div className="space-y-2">
                                                    {q.options.map((opt: any, optIndex: number) => {
                                                      const isCorrect = q.type === 'multiple_choice'
                                                        ? (q.correctAnswer || '').split(',').includes(opt)
                                                        : q.correctAnswer === opt;
                                                      return (
                                                        <div key={optIndex} className={`px-3 py-2 rounded-lg border ${isCorrect ? 'border-[#16a34a] bg-green-50' : 'border-[#e8d5d5]'}`}>
                                                          <div className="flex items-center gap-2">
                                                            {isCorrect && (
                                                              <span className="text-[#16a34a]">
                                                                <i className="fas fa-check-circle"></i>
                                                              </span>
                                                            )}
                                                            <span className="text-[#5c4033]">{opt}</span>
                                                          </div>
                                                        </div>
                                                      );
                                                    })}
                                                </div>
                                            )}

                                            <div>
                                              <span className="text-sm font-medium text-[#5c4033]">正确答案:</span>
                                              <div className="mt-1 text-sm bg-[#f5eded] px-2 py-1 rounded-lg text-[#c41e3a] font-medium">
                                                {q.correctAnswer}
                                              </div>
                                            </div>

                                            {q.analysis && (
                                              <div className="mt-4">
                                                <button
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    setAnalysisExpandedState(prev => ({
                                                      ...prev,
                                                      [q.id]: !prev[q.id]
                                                    }));
                                                  }}
                                                  className="flex items-center justify-between w-full text-left mb-2 text-sm font-medium text-[#5c4033]"
                                                >
                                                  <span className="flex items-center">
                                                    <i className="fas fa-book-open mr-2 text-[#c41e3a]"></i>
                                                    解析
                                                  </span>
                                                  <i className={`fas fa-chevron-${analysisExpandedState[q.id] ? 'up' : 'down'} text-[#8b6b6b] transition-transform duration-200`}></i>
                                                </button>
                                                <div
                                                  className={`overflow-hidden transition-all duration-300 ease-in-out ${analysisExpandedState[q.id] ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'}`}
                                                >
                                                  <div className="bg-white border border-[#e8d5d5] rounded-lg p-3 text-sm text-[#5c4033] leading-relaxed whitespace-pre-line overflow-y-auto max-h-96">
                                                    <div className="bg-[#fdf8f8] border border-[#e8d5d5] rounded-lg px-2 py-1 mb-2 text-xs text-[#c41e3a] font-medium">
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
              
              <div className="px-6 py-4 bg-[#fdf8f8] flex justify-end gap-3 border-t border-[#e8d5d5]">
                <button
                  onClick={() => {
                    setShowGenerateQuestionsModal(false);
                    setIsGeneratingBankQuestions(false);
                    setGeneratedBankQuestions([]);
                  }}
                  className="px-6 py-2 border border-[#e8d5d5] rounded-full text-[#5c4033] hover:bg-white hover:border-[#c41e3a] hover:text-[#c41e3a] text-sm font-medium transition-all"
                >
                  取消
                </button>
                <button
                  onClick={saveGeneratedBankQuestions}
                  disabled={generatedBankQuestions.length === 0 || isGeneratingBankQuestions}
                  className={`px-6 py-2 rounded-full text-white text-sm font-medium transition-all ${generatedBankQuestions.length === 0 || isGeneratingBankQuestions ? 'bg-[#d4a5a5] cursor-not-allowed' : 'bg-gradient-to-r from-[#c41e3a] to-[#e85d75] hover:shadow-lg'}`}
                >
                  保存题目到题库
                </button>
              </div>
            </div>
          </div>
        )}
        
        {/* 题库卡片文档选择器模态框 */}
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
                {(() => {
                  const currentCourse = courses[0];
                  const hasKsFolderId = currentCourse?.ksFolderId && currentCourse.ksFolderId.trim() !== '';
                  console.log('=== DocumentSelector Check (QuestionBank) ===', {
                    coursesLength: courses.length,
                    currentCourse,
                    ksFolderId: currentCourse?.ksFolderId,
                    hasKsFolderId
                  });
                  return hasKsFolderId;
                })() ? (
                  <DocumentSelector
                    ksFolderId={courses[0]?.ksFolderId || ''}
                    folderName={courses[0]?.title || ''}
                    selectedDocuments={bankSelectedDocuments.map(doc => doc.id)}
                    onSelectionChange={(documentIds, documentDetails) => {
                      // 构建新的选中文档列表，保持原有文档的其他属性
                      const newSelectedDocuments = documentIds.map(id => {
                        const existingDoc = bankSelectedDocuments.find(doc => doc.id === id);
                        if (existingDoc) {
                          return existingDoc;
                        }
                        // 如果是新选择的文档，从 documentDetails 中获取文档名称
                        const docDetail = documentDetails.find(detail => detail.id === id);
                        return {
                          id,
                          name: docDetail?.name || '未命名文档',
                          weight: 1
                        };
                      });
                      setBankSelectedDocuments(newSelectedDocuments);
                    }}
                    onWeightChange={(documentId, weight) => {
                      const newSelectedDocuments = bankSelectedDocuments.map(doc => 
                        doc.id === documentId ? { ...doc, weight } : doc
                      );
                      setBankSelectedDocuments(newSelectedDocuments);
                    }}
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center h-64 bg-gray-50 rounded-lg">
                    <i className="fas fa-folder-open text-4xl text-gray-400 mb-4"></i>
                    <h4 className="text-lg font-medium text-gray-600 mb-2">无法加载文档</h4>
                    <p className="text-gray-500 text-center">
                      {courses.length === 0 
                        ? '课程信息加载中，请稍后再试' 
                        : courses[0]?.ksFolderId === null 
                          ? '课程的 KnowledgeStack 文件夹未设置，请联系管理员创建或更新课程。'
                          : '无法获取课程的 KnowledgeStack 文件夹信息'}
                    </p>
                    <button
                      onClick={() => setShowBankDocumentSelector(false)}
                      className="mt-6 px-4 py-2 bg-primary text-white rounded-md hover:bg-primary/90 transition-colors"
                    >
                      关闭
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
        
        {/* 题库卡片任务监控模态框 */}
        {showBankTaskMonitor && bankGenerationTaskId && (
          <TaskMonitor
            taskId={bankGenerationTaskId}
            onTaskComplete={(questions) => {
              if (questions && questions.length > 0) {
                // 将生成的题目添加到题库中
                setGeneratedBankQuestions(questions.map((q: any) => ({
                  id: q.id || `q-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                  text: q.text,
                  type: q.type,
                  options: q.options || [],
                  correctAnswer: q.correctAnswer,
                  analysis: q.explanation || q.analysis || ''
                })));
              }
              // 任务完成后不自动关闭窗口，让用户可以看到详细的出题情况
              // 用户可以通过点击关闭按钮手动关闭
            }}
            onReturnToTask={() => {
              // 确保抽屉保持打开状态
              // 这里可以添加逻辑来跳转到题库题目预览视图
            }}
            onClose={() => {
              setShowBankTaskMonitor(false);
              setBankGenerationTaskId(null);
            }}
          />
        )}
        
        {/* 手动添加题目模态框 */}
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
                <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 mb-6">
                  <h3 className="text-lg font-bold text-gray-800 mb-4">添加新题目</h3>
                  
                  <div className="space-y-5">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">题目类型</label>
                      <select
                        value={newBankQuestion.type}
                        onChange={(e) => {
                          const selectedType = e.target.value as Question['type'];
                          let defaultOptions: string[] = [];
                          let defaultCorrect = '';
                          if (selectedType === 'single_choice' || selectedType === 'multiple_choice') {
                            defaultOptions = ['', '', '', ''];
                          } else if (selectedType === 'true_false') {
                            defaultOptions = ['正确', '错误'];
                            defaultCorrect = '正确';
                          }
                          setNewBankQuestion({
                            ...newBankQuestion,
                            type: selectedType,
                            options: defaultOptions,
                            correctAnswer: defaultCorrect
                          });
                        }}
                        className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-purple-400"
                      >
                        <option value="single_choice">单选题</option>
                        <option value="multiple_choice">多选题</option>
                        <option value="true_false">判断题</option>
                        <option value="fill_in_the_blank_single">填空题（单空）</option>
                        <option value="fill_in_the_blank_multi">填空题（多空）</option>
                      </select>
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">题目内容</label>
                      <textarea 
                        value={newBankQuestion.text}
                        onChange={(e) => setNewBankQuestion({...newBankQuestion, text: e.target.value})}
                        placeholder={newBankQuestion.type === 'fill_in_the_blank_single' || newBankQuestion.type === 'fill_in_the_blank_multi' ? "请输入题目，使用四个下划线 ____ 代表填空位置" : "请输入题目内容..."}
                        className="w-full border border-gray-300 rounded p-3 text-sm outline-none focus:border-purple-400 h-24 resize-none"
                      ></textarea>
                    </div>
                    
                    {(newBankQuestion.type === 'single_choice' || newBankQuestion.type === 'multiple_choice' || newBankQuestion.type === 'true_false') && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          {newBankQuestion.type === 'single_choice' ? '选项' : '正确答案'}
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
                            newBankQuestion.options.map((option, index) => (
                              <div key={index} className="flex items-center gap-3">
                                <input
                                  type="checkbox"
                                  checked={(newBankQuestion.correctAnswer || '').split(',').includes(option)}
                                  onChange={(e) => {
                                    const currentAnswers = (newBankQuestion.correctAnswer || '').split(',').filter(Boolean);
                                    let newAnswers;
                                    if (e.target.checked) {
                                      newAnswers = [...currentAnswers, option];
                                    } else {
                                      newAnswers = currentAnswers.filter(a => a !== option);
                                    }
                                    setNewBankQuestion({...newBankQuestion, correctAnswer: newAnswers.join(',')});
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
                            ))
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
                    
                    {(newBankQuestion.type === 'fill_in_the_blank_single' || newBankQuestion.type === 'fill_in_the_blank_multi') && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">正确答案</label>
                        <input
                          type="text"
                          value={newBankQuestion.correctAnswer}
                          onChange={(e) => setNewBankQuestion({...newBankQuestion, correctAnswer: e.target.value})}
                          className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-purple-400"
                          placeholder={newBankQuestion.type === 'fill_in_the_blank_multi' ? "多个答案用逗号分隔" : "请输入正确答案"}
                        />
                      </div>
                    )}
                    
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
                  className={`px-6 py-2 rounded-md text-white text-sm font-medium transition-all ${!newBankQuestion.text || !newBankQuestion.correctAnswer ? 'bg-gray-400 cursor-not-allowed' : 'bg-primary hover:bg-blue-600'}`}
                >
                  保存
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
              await fetchQuestionBanksByCourse();
              // 3. 重新获取当前题库详情，同步更新 selectedQuestionBank
              if (selectedQuestionBank) {
                try {
                  const updatedBank = await questionBankApi.getQuestionBankById(selectedQuestionBank.id);
                  setSelectedQuestionBank(updatedBank);
                } catch (err) {
                  console.error('刷新题库详情失败:', err);
                }
              }
            }}
          />
        )}
      </div>
    </div>
  );
};

export default CourseResourceDrawer;