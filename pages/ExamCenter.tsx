

import React, { useState, useEffect, useCallback } from 'react';
import { generateExamQuestions } from '../services/deepseekService';
import { Exam } from '../types';
import { examApi, courseApi, clearRequestCache } from '../services/apiService';
import { useAuth } from '../src/context/AuthContext';
import { toFrontendType, getTypeLabel, countBlanks, parseCorrectAnswer } from '../src/utils/questionTypeMapping';
import LearningReportContent from '../src/components/LearningReportContent';
import LearningReportCard from '../src/components/LearningReportCard';

interface ExamCenterProps {
    exams?: Exam[];
    onExamComplete?: (examId: string, score: number) => void;
}

// Helper function to format date from ISO string to YYYY-MM-DD HH:mm:ss
const formatDate = (dateString: string): string => {
  if (!dateString || dateString === '') return '';
  try {
    const date = new Date(dateString);
    // 检查是否是有效日期
    if (isNaN(date.getTime())) {
      return '';
    }
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
  } catch (error) {
    console.error('Error formatting date:', error);
    return '';
  }
};

const ExamCenter: React.FC<ExamCenterProps> = ({ onExamComplete, exams: propExams }) => {
  const { user: currentUser } = useAuth();
  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'pending' | 'completed'>('pending');
  // State for taking an exam
  const [takingExamId, setTakingExamId] = useState<string | null>(null);
  // State to store the current exam data returned from startExam API
  const [currentExamData, setCurrentExamData] = useState<any>(null);
  const [userAnswers, setUserAnswers] = useState<Record<string, string>>({});
  const [showResult, setShowResult] = useState<{score: number, passed: boolean, reviewStatus?: string | null, isPendingReview?: boolean} | null>(null);
  // 添加考试提醒弹窗状态
  const [showExamWarning, setShowExamWarning] = useState<string | null>(null);
  // 添加确认状态，用于显示加载动画
  const [confirmingExam, setConfirmingExam] = useState(false);
  // 添加考试详情页面状态
  const [showExamDetails, setShowExamDetails] = useState<string | null>(null);
  const [examDetails, setExamDetails] = useState<any>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  // 倒计时状态 - 移到组件顶层，避免违反Hooks规则
  const [timeLeft, setTimeLeft] = React.useState(0);
  // 用于触发数据刷新的状态
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  // 存储课程完成状态的状态，key: courseId, value: boolean
  const [courseCompletionStatus, setCourseCompletionStatus] = useState<Record<string, boolean>>({});
  // 存储课程状态加载中的状态
  const [courseStatusLoading, setCourseStatusLoading] = useState<Record<string, boolean>>({});
  // 存储API错误信息
  const [courseStatusError, setCourseStatusError] = useState<Record<string, string>>({});
  // 存储课程信息，key: courseId, value: courseName
  const [courseInfo, setCourseInfo] = useState<Record<string, string>>({});
  // 存储课程信息加载状态
  const [loadingCourseInfo, setLoadingCourseInfo] = useState<Record<string, boolean>>({});
  // 存储题目解析展开/收起状态，key: questionId, value: boolean
  const [analysisExpandedStates, setAnalysisExpandedStates] = useState<Record<string, boolean>>({});
  // AI学习报告状态
  const [learningReport, setLearningReport] = useState<any>(null);
  const [learningReportLoading, setLearningReportLoading] = useState(false);
  const [learningReportError, setLearningReportError] = useState<string | null>(null);
  // 考试开始时间，用于计算考试用时
  const [examStartTime, setExamStartTime] = useState<number | null>(null);

  // 数据转换函数：确保考试数据格式与前端期望一致
  const transformExamData = (examData: any) => {
    if (!examData) return null;
    
    // 确保examData是一个对象
    const safeExamData = typeof examData === 'object' ? examData : {};
    
    // 提取必要的考试信息，处理可能的字段名差异
    const baseExam = {
      id: safeExamData.id || '',
      title: safeExamData.title || '',
      durationMinutes: safeExamData.durationMinutes || 0,
      allowedAttempts: safeExamData.allowedAttempts || 1,
      attemptsUsed: safeExamData.attemptsUsed || safeExamData.attemptNumber || 0,
      deadline: safeExamData.deadline || '',
      passingScore: safeExamData.passingScore || 60,
      totalQuestions: safeExamData.totalQuestions || 0,
      userStatus: safeExamData.userStatus || 'pending',
      status: safeExamData.status || 'pending',
      dateCompleted: safeExamData.dateCompleted || safeExamData.completedAt || safeExamData.updatedAt || null,
      score: safeExamData.score || safeExamData.userScore || safeExamData.actualScore || undefined,
      requireCourseCompletion: safeExamData.requireCourseCompletion || false,
      courseId: safeExamData.courseId || '',
      createdAt: safeExamData.createdAt || safeExamData.publishedAt || safeExamData.updatedAt || null,
      examPaperType: safeExamData.examPaperType || 'online',
      pdfUrl: safeExamData.pdfUrl || null,
      scoreReleaseMode: safeExamData.scoreReleaseMode || 'immediate'
    };
    
    // 处理题目数据，确保题目格式一致
    let questions = [];
    if (Array.isArray(safeExamData.questions)) {
      questions = safeExamData.questions.map((q: any) => ({
        id: q.id || '',
        text: q.text || q.questionContent || '',
        type: q.type || toFrontendType(q.questionType),
        options: Array.isArray(q.options) ? q.options : [],
        correctAnswer: q.correctAnswer || '',
        analysis: q.analysis || ''
      }));
    }
    
    return {
      ...baseExam,
      questions
    };
  };

  // *** 统一的数据获取函数，使用 useCallback 缓存 ***
  const fetchAllExams = useCallback(async () => {
    // [DEBUG] 添加日志，确认每次返回中心时，这个函数都被调用了
    console.log(`[DEBUG] fetchAllExams triggered: ${Date.now()}`);
    setLoading(true);
    try {
      // 这是你的主 API 调用
      const examsResponse = await examApi.getAllExams();
      // [DEBUG] 检查返回数据是否正确
      console.log("[DEBUG] API Response Data Received:", examsResponse);

      // Combine pending and history exams into a single array and transform each exam data
      // Filter out exams with no questions and draft status exams
      const pendingExams = (examsResponse.pendingExams || [])
        .map(transformExamData)
        .filter(Boolean)
        .filter(exam => exam && exam.totalQuestions > 0 && exam.status !== 'draft');
      const historyExams = (examsResponse.historyExams || [])
        .map(transformExamData)
        .filter(Boolean)
        .filter(exam => exam && exam.totalQuestions > 0 && exam.status !== 'draft');
      const allExams = [...pendingExams, ...historyExams];
      setExams(allExams);
      console.log(`[DEBUG] Exams state set. New count should be visible.`);
    } catch (error) {
      console.error('Failed to fetch exams:', error);
    } finally {
      setLoading(false);
    }
  // 依赖项为空，确保这个函数只创建一次
  }, []);

  // 获取课程完成状态的函数
  const getCourseCompletionStatus = useCallback(async (courseId: string) => {
    if (!courseId) return;
    
    // 设置加载状态
    setCourseStatusLoading(prev => ({ ...prev, [courseId]: true }));
    
    try {
      // 调用API获取课程进度
      const response = await courseApi.getCourseProgress(courseId);
      const progress = response.progress; // 后端返回的是 { progress: {...} } 格式
      // 更新课程完成状态
      setCourseCompletionStatus(prev => ({ 
        ...prev, 
        [courseId]: progress.status === 'completed' || progress.isCompleted || false 
      }));
      
      // 清除该课程的错误信息
      setCourseStatusError(prev => {
        const newErrors = { ...prev };
        delete newErrors[courseId];
        return newErrors;
      });
    } catch (error: any) {
      console.error(`Failed to get course progress for course ${courseId}:`, error);
      // 设置错误信息
      setCourseStatusError(prev => ({ 
        ...prev, 
        [courseId]: error.response?.data?.message || '获取课程进度失败' 
      }));
      // 默认设置为未完成
      setCourseCompletionStatus(prev => ({ ...prev, [courseId]: false }));
    } finally {
      // 清除加载状态
      setCourseStatusLoading(prev => {
        const newLoading = { ...prev };
        delete newLoading[courseId];
        return newLoading;
      });
    }
  }, []);
  
  // 获取课程信息的函数
  const getCourseInfo = useCallback(async (courseId: string) => {
    if (!courseId || courseId === '') return;
    
    // 设置加载状态
    setLoadingCourseInfo(prev => ({ ...prev, [courseId]: true }));
    
    try {
      console.log(`[DEBUG] Trying to get course details for course ${courseId}`);
      const courseDetails = await courseApi.getCourseById(courseId);
      console.log(`[DEBUG] Course details response:`, courseDetails);
      if (courseDetails && courseDetails.title) {
        console.log(`[DEBUG] Setting course info for ${courseId}: ${courseDetails.title}`);
        setCourseInfo(prev => ({ 
          ...prev, 
          [courseId]: courseDetails.title 
        }));
      } else {
        console.log(`[DEBUG] Course details missing title:`, courseDetails);
      }
    } catch (courseError) {
      console.error(`Failed to get course details for course ${courseId}:`, courseError);
    } finally {
      // 清除加载状态
      setLoadingCourseInfo(prev => {
        const newLoading = { ...prev };
        delete newLoading[courseId];
        return newLoading;
      });
    }
  }, []);

  // 为所有需要完成课程学习的考试获取课程完成状态
  const fetchAllCourseCompletionStatus = useCallback(async () => {
    // 获取所有有courseId的考试，不仅仅是需要完成课程学习的考试
    const examsWithCourse = exams.filter(exam => exam.courseId && exam.courseId !== '');
    // 获取所有唯一的课程ID
    const courseIds = [...new Set(examsWithCourse.map(exam => exam.courseId))];
    // 为每个课程ID获取课程完成状态
    await Promise.all(courseIds.map(courseId => getCourseCompletionStatus(courseId)));
  }, [exams, getCourseCompletionStatus]);
  
  // 为所有有courseId的考试获取课程信息
  const fetchAllCourseInfo = useCallback(async () => {
    // 获取所有有courseId的考试
    const examsWithCourse = exams.filter(exam => exam.courseId && exam.courseId !== '');
    // 获取所有唯一的课程ID
    const courseIds = [...new Set(examsWithCourse.map(exam => exam.courseId))];
    // 为每个课程ID获取课程信息
    await Promise.all(courseIds.map(courseId => getCourseInfo(courseId)));
  }, [exams, getCourseInfo]);

  // *** 统一的刷新触发器函数 ***
  const triggerRefresh = useCallback(() => {
    setRefreshTrigger(prev => prev + 1);
  }, []);

  // 当考试数据变化时，获取所有相关课程的完成状态和课程信息
  useEffect(() => {
    if (exams.length > 0) {
      fetchAllCourseCompletionStatus();
      fetchAllCourseInfo();
    }
  }, [exams, fetchAllCourseCompletionStatus, fetchAllCourseInfo]);

  // 定期刷新课程完成状态和课程信息（每30秒）
  useEffect(() => {
    const interval = setInterval(() => {
      fetchAllCourseCompletionStatus();
      fetchAllCourseInfo();
    }, 30000);
    
    // 添加窗口焦点事件监听，当用户回到页面时立即刷新课程状态和课程信息
    const handleFocus = () => {
      fetchAllCourseCompletionStatus();
      fetchAllCourseInfo();
    };
    
    window.addEventListener('focus', handleFocus);
    
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, [fetchAllCourseCompletionStatus, fetchAllCourseInfo]);

  // 组件挂载时立即获取课程状态和课程信息
  useEffect(() => {
    if (exams.length > 0) {
      fetchAllCourseCompletionStatus();
      fetchAllCourseInfo();
    }
  }, [fetchAllCourseCompletionStatus, fetchAllCourseInfo]);

  // *** 统一的数据获取 useEffect ***
  useEffect(() => {
    fetchAllExams();
  }, [refreshTrigger, fetchAllExams]); // 依赖项：refreshTrigger 变化时触发，fetchAllExams 确保钩子依赖完整

  // 当组件接收到外部传入的exams prop时，更新本地状态
  useEffect(() => {
    // 只在外部exams prop存在且有数据时才更新
    if (propExams && propExams.length > 0) {
      const transformedExams = propExams.map(transformExamData).filter(Boolean);
      setExams(transformedExams);
      setLoading(false);
    }
  }, [propExams]);

  // Find the full exam object for the one currently being taken
  // Use currentExamData from API if available, otherwise fall back to the original list
  const currentExam = currentExamData || exams.find(e => e.id === takingExamId);

  // 重置倒计时初始值 - 移到组件顶层，避免违反Hooks规则
  React.useEffect(() => {
    if (takingExamId && currentExam) {
      const safeExam = {
        durationMinutes: currentExam.durationMinutes || 0
      };
      setTimeLeft(safeExam.durationMinutes * 60);
    }
  }, [takingExamId, currentExam]);

  // 状态管理：课程学习要求错误
  const [courseCompletionError, setCourseCompletionError] = useState<{
    message: string;
    courseId: string;
    examId: string;
  } | null>(null);

  // 处理用户确认进入考试
  const handleConfirmExam = async () => {
    if (!showExamWarning) return;
    
    try {
      setConfirmingExam(true);
      // 调用后端startExam API，触发次数扣除
      const examData = await examApi.startExam(showExamWarning);
      // 转换考试数据，确保格式正确
      const transformedData = transformExamData(examData);
      // API调用成功后，进入答题界面
      setCurrentExamData(transformedData);
      setTakingExamId(showExamWarning);
      setUserAnswers({});
      setShowResult(null);
      setShowExamWarning(null);
      // 记录考试开始时间（毫秒时间戳）
      setExamStartTime(Date.now());
    } catch (error: any) {
      console.error('Failed to start exam:', error);
      // 显示错误信息给用户
      if (error.response?.status === 429) {
        // 考试过于频繁错误
        const retryAfter = error.response?.data?.retryAfter || 300;
        const minutes = Math.ceil(retryAfter / 60);
        alert(`考试过于频繁，请${minutes}分钟后再试！`);
      } else if (error.response?.status === 403 && error.response?.data?.requireCourseCompletion) {
        // 显示课程学习要求错误
        setCourseCompletionError({
          message: error.response?.data?.message || '您需要先完成关联课程的学习才能进入此考试',
          courseId: error.response?.data?.courseId || '',
          examId: showExamWarning
        });
      } else {
        alert(error.response?.data?.message || 'Failed to start exam. Please try again.');
      }
      setShowExamWarning(null);
    } finally {
      // 无论API请求成功还是失败，都要重置confirmingExam状态
      setConfirmingExam(false);
    }
  };

  // 处理前往学习
  const handleGoToLearn = () => {
    if (!courseCompletionError?.courseId) return;
    // 导航到课程学习页面
    window.location.href = `/course-learning?courseId=${courseCompletionError.courseId}`;
  };

  // 关闭课程学习要求错误提示
  const handleCloseCourseError = () => {
    setCourseCompletionError(null);
  };

  const handleAnswerChange = (qId: string, value: string, isMultiple = false) => {
    setUserAnswers(prev => {
      if (isMultiple) {
        let current: string[] = [];
        try {
          const raw = prev[qId];
          if (raw) {
            current = JSON.parse(raw);
            if (!Array.isArray(current)) current = [raw];
          }
        } catch {
          if (prev[qId]) current = [prev[qId]];
        }
        const newValues = current.includes(value)
          ? current.filter(v => v !== value)
          : [...current, value];
        return { ...prev, [qId]: JSON.stringify(newValues) };
      }
      return { ...prev, [qId]: value };
    });
  };

  const handleSubmitExam = async () => {
      if (!currentExam || !currentExam.id || !Array.isArray(currentExam.questions) || currentExam.questions.length === 0) return;
      
      try {
          // 计算考试用时（秒）
          const durationUsed = examStartTime ? Math.floor((Date.now() - examStartTime) / 1000) : 0;
          
          // 调用后端submitExam API提交考试，传递用时数据
          const result = await examApi.submitExam(currentExam.id, userAnswers, durationUsed);
          
          setShowResult({
              score: result.score,
              passed: result.passed,
              reviewStatus: result.examResult?.reviewStatus,
              isPendingReview: result.examResult?.isPendingReview
          });
          
          // Update parent state after a short delay or immediately
          if (onExamComplete) {
              onExamComplete(currentExam.id, result.score);
          }
          
          // 刷新考试数据，确保用户看到最新的考试状态
          triggerRefresh(); // 触发主 useEffect 重新获取数据
      } catch (error: any) {
          console.error('Failed to submit exam:', error);
          // 提交失败时不消耗考试次数，让用户可以重试
          // 只显示错误提示，不扣减次数
          alert(error.response?.data?.message || 'Failed to submit exam. Please try again.');
          // 不返回考试中心，让用户可以继续答题或重试提交
      }
  };

  // 倒计时逻辑 - 移到组件顶层，避免违反Hooks规则
  React.useEffect(() => {
    if (showResult || !takingExamId || !currentExam) return;
    
    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          handleSubmitExam();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    
    return () => clearInterval(timer);
  }, [showResult, handleSubmitExam, takingExamId, currentExam]);

  // Filter Logic:
  // Pending: UserStatus is 'pending' (user can retake)
  // Ensure only exams with userId matching current user are shown
  const pendingExams = exams.filter(e => (e.userStatus === 'pending' || e.userStatus === 'failed'))
    .sort((a, b) => {
      const dateA = new Date(a.createdAt || 0).getTime();
      const dateB = new Date(b.createdAt || 0).getTime();
      return dateB - dateA; // 降序排列，最新的在前面
    });
  const completedExams = exams.filter(e => e.userStatus === 'completed')
    .sort((a, b) => {
      const dateA = new Date(a.createdAt || 0).getTime();
      const dateB = new Date(b.createdAt || 0).getTime();
      return dateB - dateA; // 降序排列，最新的在前面
    });

  // Calculate real stats from exams
  const completedExamList = exams.filter(e => e.userStatus === 'completed' && e.score !== undefined);
  const avgScore = completedExamList.length > 0 
      ? Math.round(completedExamList.reduce((sum, e) => sum + (e.score || 0), 0) / completedExamList.length)
      : 0;

  // 存储免考状态缓存，key: examId, value: boolean
  const [exemptStatusCache, setExemptStatusCache] = useState<Record<string, boolean>>({});

  // 检查用户是否被免考 - 从后端 API 获取
  const checkExemptStatus = useCallback(async (examId: string) => {
    if (!currentUser || !currentUser.id) return false;
    try {
      const result = await examApi.checkExempt(examId);
      setExemptStatusCache(prev => ({
        ...prev,
        [examId]: result.isExempt
      }));
      return result.isExempt;
    } catch (error) {
      console.error('Failed to check exempt status:', error);
      return false;
    }
  }, [currentUser]);

  // 批量检查免考状态
  useEffect(() => {
    if (exams.length > 0 && currentUser) {
      exams.forEach(exam => {
        checkExemptStatus(exam.id);
      });
    }
  }, [exams, currentUser, checkExemptStatus]);

  // 检查用户是否被免考 - 从缓存中读取
  const isExemptFromExam = useCallback((examId: string) => {
    return exemptStatusCache[examId] || false;
  }, [exemptStatusCache]);

  // 检查考试是否可参加的函数
  const isExamAvailable = useCallback((exam: Exam) => {
    if (isExemptFromExam(exam.id)) return false; // 免考用户不能参加考试
    if ((exam.attemptsUsed || 0) >= exam.allowedAttempts) return false;
    if (exam.deadline && new Date() > new Date(exam.deadline)) return false;
    if (exam.requireCourseCompletion && !courseCompletionStatus[exam.courseId]) return false;
    return true;
  }, [isExemptFromExam, courseCompletionStatus]);
  

  // Simple logic for weak areas - in real app this would be more sophisticated
  const weakAreas = completedExamList
      .filter(e => (e.score || 0) < 80)
      .map(e => ({
          name: e.title,
          score: Math.round(e.score || 0)
      }))
      .slice(0, 2); // Show max 2 weak areas

  const handleStartExam = (id: string) => {
    // 显示提醒弹窗，等待用户确认
    setShowExamWarning(id);
  };

  // 主动离开考试确认弹窗状态
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  // 是否正在处理离开操作
  const [leavingExam, setLeavingExam] = useState(false);

  // 处理消耗考试次数的函数
  const consumeExamAttempt = async () => {
      if (!takingExamId) return;
      
      try {
          // 调用后端API消耗考试次数
          await examApi.consumeExamAttempt(takingExamId);
          // 不在这里刷新考试数据，让调用者来控制刷新时机
      } catch (error) {
          console.error('Failed to consume exam attempt:', error);
      }
  };

  // 离开考试的通用处理函数
  const handleLeaveExam = async () => {
      if (!takingExamId || leavingExam) return;
      
      setLeavingExam(true);
      try {
          // 只有在考试未提交（showResult为false）时才消耗考试次数
          // 因为考试提交成功后，考试次数已经被后端处理了
          if (!showResult) {
              await consumeExamAttempt();
          }
          // 触发刷新，确保考试次数已更新
          triggerRefresh(); // 触发主 useEffect 重新获取数据
          // 再重置考试状态
          setTakingExamId(null);
          setCurrentExamData(null);
          setUserAnswers({});
          setShowResult(null);
          setShowLeaveConfirm(false);
          setExamStartTime(null); // 重置考试开始时间
      } catch (error) {
          console.error('Failed to leave exam:', error);
          // 即使出错也重置状态，避免弹窗一直显示
          setShowLeaveConfirm(false);
      } finally {
          setLeavingExam(false);
      }
  };

  // 返回考试中心函数，用于考试结果页面
  const handleExitExam = async () => {
      // 直接返回，不消耗次数，确保重置所有状态
      // 触发刷新，确保显示最新的考试次数
      triggerRefresh(); // 触发主 useEffect 重新获取数据
      // 再重置状态
      setTakingExamId(null);
      setCurrentExamData(null);
      setUserAnswers({});
      setShowResult(null);
      setShowLeaveConfirm(false);
      setExamStartTime(null); // 重置考试开始时间
  };

  // 处理主动离开考试
  const handleInitiateLeaveExam = () => {
      if (!takingExamId) return;
      setShowLeaveConfirm(true);
  };

  // 获取考试详情
  const handleGetExamDetails = async (examId: string) => {
    setLoadingDetails(true);
    // 重置学习报告状态
    setLearningReport(null);
    setLearningReportError(null);
    setLearningReportLoading(false);
    try {
      console.log(`[ExamCenter] Getting exam details for examId: ${examId}`);
      const result = await examApi.getExamResult(examId);
      console.log(`[ExamCenter] Got exam result:`, result);
      console.log(`[ExamCenter] result.id: ${result.id}, result.score: ${result.score}, passingScore: ${result.exam?.passingScore}`);
      setExamDetails(result);
      setShowExamDetails(examId);
      
      // 如果考试通过，获取AI学习报告
      // 注意：result.id 是考试结果ID (examResult.id)
      if (result && result.id && result.score >= (result.exam?.passingScore || 60)) {
        console.log(`[ExamCenter] Exam passed, fetching learning report with resultId: ${result.id}`);
        fetchLearningReport(result.id);
      } else {
        console.log(`[ExamCenter] Not fetching learning report. result.id: ${result?.id}, score check: ${result?.score >= (result?.exam?.passingScore || 60)}`);
      }
    } catch (error: any) {
      console.error('Failed to get exam details:', error);
      alert(error.response?.data?.message || 'Failed to get exam details. Please try again.');
    } finally {
      setLoadingDetails(false);
    }
  };

  // 获取AI学习报告
  const fetchLearningReport = async (resultId: string, retryCount = 0) => {
    console.log(`[ExamCenter] fetchLearningReport called with resultId: ${resultId}, retryCount: ${retryCount}`);
    setLearningReportLoading(true);
    setLearningReportError(null);
    try {
      // 如果是重试请求，强制刷新以避免缓存
      const response = await examApi.getLearningReport(resultId, retryCount > 0);
      console.log(`[ExamCenter] Learning report response:`, response);

      // 检查响应中的 code 字段，后端可能返回 202 状态码表示报告正在生成中
      const responseCode = response?.code || response?.report?.code;
      const responseStatus = response?.status || response?.report?.status;

      if (responseCode === 'REPORT_GENERATING' || responseStatus === 'generating') {
        console.log(`[ExamCenter] Report is generating (from response code)`);
        setLearningReportError('REPORT_GENERATING');
        setLearningReportLoading(false);

        // 最多自动重试30次，每次间隔10秒，总共最多5分钟
        if (retryCount < 30) {
          console.log(`[ExamCenter] Report is generating, will retry in 10 seconds (attempt ${retryCount + 1}/30)`);
          setTimeout(() => {
            fetchLearningReport(resultId, retryCount + 1);
          }, 10000);
        }
        return;
      }

      if (responseCode === 'REPORT_NOT_READY') {
        setLearningReportError('REPORT_NOT_READY');
        setLearningReportLoading(false);
        return;
      }

      if (responseCode === 'REPORT_GENERATION_FAILED') {
        setLearningReportError('REPORT_GENERATION_FAILED');
        setLearningReportLoading(false);
        return;
      }

      if (responseCode === 'EXAM_NOT_PASSED') {
        setLearningReportError('EXAM_NOT_PASSED');
        setLearningReportLoading(false);
        return;
      }

      // 正常情况：报告已生成
      console.log(`[ExamCenter] Learning report fetched successfully:`, response);
      setLearningReport(response.report || response);
      setLearningReportLoading(false);

      // 清除学习报告相关的缓存，确保下次进入页面时获取最新数据
      clearRequestCache('learning-reports');
    } catch (error: any) {
      console.error('[ExamCenter] Failed to get learning report:', error);
      console.error('[ExamCenter] Error response:', error.response?.data);
      // 检查错误代码
      const errorCode = error.response?.data?.code;
      const errorMessage = error.response?.data?.message;
      const status = error.response?.data?.status;
      const debugInfo = error.response?.data?.debug;
      console.error(`[ExamCenter] Error code: ${errorCode}, message: ${errorMessage}, status: ${status}, debug:`, debugInfo);

      if (errorCode === 'REPORT_GENERATING') {
        // 报告正在生成中，显示友好提示并自动重试
        setLearningReportError('REPORT_GENERATING');
        setLearningReportLoading(false);

        // 最多自动重试30次，每次间隔10秒，总共最多5分钟
        if (retryCount < 30) {
          console.log(`[ExamCenter] Report is generating, will retry in 10 seconds (attempt ${retryCount + 1}/30)`);
          setTimeout(() => {
            fetchLearningReport(resultId, retryCount + 1);
          }, 10000);
        }
      } else if (errorCode === 'REPORT_NOT_READY') {
        setLearningReportError('REPORT_NOT_READY');
        setLearningReportLoading(false);
      } else if (errorCode === 'REPORT_GENERATION_FAILED') {
        setLearningReportError('REPORT_GENERATION_FAILED');
        setLearningReportLoading(false);
      } else if (errorCode === 'EXAM_NOT_PASSED') {
        setLearningReportError('EXAM_NOT_PASSED');
        setLearningReportLoading(false);
      } else {
        setLearningReportError('FAILED_TO_LOAD');
        setLearningReportLoading(false);
      }
    }
  };

  // 返回已完成考试列表
  const handleExitExamDetails = () => {
    setShowExamDetails(null);
    setExamDetails(null);
    // 清除学习报告状态
    setLearningReport(null);
    setLearningReportError(null);
    setLearningReportLoading(false);
  };

  // 使用useEffect添加导航拦截
  useEffect(() => {
      if (takingExamId && !showResult) {
          const handleBeforeUnload = (e: BeforeUnloadEvent) => {
              e.preventDefault();
              e.returnValue = '刷新或离开将导致当前进度丢失且消耗一次考试机会';
              // 注意：不要在这里直接调用consumeExamAttempt，因为beforeunload事件中异步请求可能无法完成
              // 而是在实际离开页面时由handleLeaveExam或其他函数处理
              return e.returnValue;
          };
          window.addEventListener('beforeunload', handleBeforeUnload);
          return () => {
              window.removeEventListener('beforeunload', handleBeforeUnload);
          };
      }
  }, [takingExamId, showResult]);



  // --- Render Course Completion Error Modal ---
  if (courseCompletionError) {
    return (
      <div className="h-full flex flex-col">
        {/* Main Content */}
        <div className="flex-1 flex items-center justify-center">
          <div className="bg-white rounded-2xl shadow-lg p-8 max-w-md w-full mx-4 text-center">
            <div className="w-16 h-16 bg-yellow-100 text-yellow-600 rounded-full flex items-center justify-center mx-auto mb-6">
              <i className="fas fa-info-circle text-2xl"></i>
            </div>
            <h2 className="text-xl font-bold text-gray-800 mb-3">需要先完成课程学习</h2>
            <p className="text-gray-600 mb-6">{courseCompletionError.message}</p>
            <div className="flex gap-4">
              <button
                onClick={handleCloseCourseError}
                className="flex-1 px-6 py-3 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-lg font-medium transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleGoToLearn}
                className="flex-1 px-6 py-3 bg-primary text-white hover:bg-blue-600 rounded-lg font-medium transition-colors shadow-sm"
              >
                前往学习
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- Render Taking Exam View ---
  if (takingExamId && currentExam) {
      // 确保currentExam具有所有必要的字段和默认值
      const safeExam = {
        title: currentExam.title || '未命名考试',
        durationMinutes: currentExam.durationMinutes || 0,
        passingScore: currentExam.passingScore || 60,
        deadline: currentExam.deadline || '',
        allowedAttempts: currentExam.allowedAttempts || 1,
        attemptsUsed: currentExam.attemptsUsed || 0,
        questions: Array.isArray(currentExam.questions) ? currentExam.questions : [],
        examPaperType: (currentExam as any).examPaperType || 'online',
        pdfUrl: (currentExam as any).pdfUrl || null,
        scoreReleaseMode: (currentExam as any).scoreReleaseMode || 'immediate'
      };
      
      // 计算剩余次数，确保不出现负数
      const attemptsLeft = Math.max(0, safeExam.allowedAttempts - safeExam.attemptsUsed);



      const minutes = Math.floor(timeLeft / 60);
      const seconds = timeLeft % 60;

      return (
          <div className="h-full flex flex-col">
              {/* Header */}
              <div className="mb-6 flex justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-gray-100">
                  <div className="flex items-center gap-4">
                      {!showResult && (
                          <button
                              onClick={handleInitiateLeaveExam}
                              className="flex items-center gap-2 px-3 py-1.5 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors text-sm font-medium"
                          >
                              <i className="fas fa-arrow-left"></i>
                              返回
                          </button>
                      )}
                      <div>
                          <h2 className="text-xl font-bold text-gray-800">{safeExam.title}</h2>
                          <div className="text-sm text-gray-500 flex gap-4 mt-1">
                              <span><i className="far fa-clock"></i> 限时: {safeExam.durationMinutes} 分钟</span>
                              <span className="text-red-600"><i className="fas fa-clock"></i> 剩余: {minutes}:{seconds.toString().padStart(2, '0')}</span>
                              <span><i className="fas fa-check-double"></i> 及格分: {safeExam.passingScore}%</span>
                              {safeExam.deadline && (
                                <span className="text-orange-600"><i className="far fa-calendar-times"></i> 截止: {formatDate(safeExam.deadline)}</span>
                              )}
                          </div>
                      </div>
                  </div>
                  {!showResult && (
                      <div className="text-right">
                         <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">剩余次数: {attemptsLeft}</span>
                      </div>
                  )}
              </div>

              {/* Result View */}
              {showResult ? (
                  <div className="flex-1 flex flex-col items-center justify-center p-12 rounded-2xl" style={{ backgroundColor: '#fdf8f8', border: '1px solid rgba(196, 30, 58, 0.1)' }}>
                      {showResult.isPendingReview ? (
                          <>
                              <div className="w-24 h-24 rounded-full flex items-center justify-center mb-6 text-4xl" style={{
                                background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.1) 0%, rgba(251, 191, 36, 0.1) 100%)',
                                color: '#f59e0b',
                                boxShadow: '0 4px 12px rgba(245, 158, 11, 0.2)'
                              }}>
                                  <i className="fas fa-clock"></i>
                              </div>
                              <h2 className="text-2xl font-bold mb-2" style={{ color: '#2d1810' }}>成绩审核中</h2>
                              <p className="text-base text-gray-600 mb-2">您的答卷已提交，正在等待管理员审核</p>
                              <p className="text-sm mb-8" style={{ color: '#8b6b6b' }}>审核完成后您将收到通知</p>
                          </>
                      ) : (
                          <>
                              <div className="w-24 h-24 rounded-full flex items-center justify-center mb-6 text-4xl" style={{
                                background: showResult.passed
                                  ? 'linear-gradient(135deg, rgba(22, 163, 74, 0.1) 0%, rgba(34, 197, 94, 0.1) 100%)'
                                  : 'linear-gradient(135deg, rgba(239, 68, 68, 0.1) 0%, rgba(248, 113, 113, 0.1) 100%)',
                                color: showResult.passed ? '#16a34a' : '#ef4444',
                                boxShadow: showResult.passed
                                  ? '0 4px 12px rgba(22, 163, 74, 0.2)'
                                  : '0 4px 12px rgba(239, 68, 68, 0.2)'
                              }}>
                                  <i className={`fas ${showResult.passed ? 'fa-trophy' : 'fa-times'}`}></i>
                              </div>
                              <h2 className="text-3xl font-bold mb-2" style={{ color: '#2d1810' }}>{Math.round(showResult.score)} 分</h2>
                              <p className="text-lg font-medium mb-2" style={{ color: showResult.passed ? '#16a34a' : '#ef4444' }}>
                                  {showResult.passed ? '恭喜！您已通过考试' : '很遗憾，未能通过'}
                              </p>
                              <p className="text-sm mb-8" style={{ color: '#8b6b6b' }}>及格分数线: {currentExam.passingScore || 60} 分</p>
                          </>
                      )}

                      <div className="flex gap-4">
                        <button
                            onClick={handleExitExam}
                            className="px-6 py-3 rounded-full font-bold transition-all"
                            style={{
                              backgroundColor: '#f5eded',
                              color: '#5c4033'
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.backgroundColor = '#e8d5d5';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.backgroundColor = '#f5eded';
                            }}
                        >
                            返回考试中心
                        </button>
                      </div>
                  </div>
              ) : safeExam.examPaperType === 'manual_upload' ? (
                  /* Manual Upload Mode: PDF + Answer Sheet */
                  <div className="flex-1 flex overflow-hidden" style={{ minHeight: 0 }}>
                      {/* Left: PDF Viewer */}
                      <div className="w-1/2 border-r border-gray-200 overflow-auto" style={{ backgroundColor: '#f5f5f5', minHeight: 0 }}>
                          {safeExam.pdfUrl ? (
                              <iframe
                                  src={`${safeExam.pdfUrl}#toolbar=1`}
                                  className="w-full"
                                  style={{ height: '100%', minHeight: '600px', border: 'none' }}
                                  title="考试卷"
                              />
                          ) : (
                              <div className="flex items-center justify-center h-full text-gray-400">
                                  <div className="text-center">
                                      <i className="fas fa-file-pdf text-4xl mb-3"></i>
                                      <p>PDF 考卷加载失败</p>
                                  </div>
                              </div>
                          )}
                      </div>
                      {/* Right: Answer Sheet */}
                      <div className="w-1/2 overflow-y-auto pb-20 px-4" style={{ minHeight: 0 }}>
                          <div className="sticky top-0 bg-white z-10 py-3 border-b border-gray-100 mb-4">
                              <div className="flex justify-between items-center">
                                  <h3 className="font-bold text-gray-800">答题卡</h3>
                                  <span className="text-sm text-gray-500">
                                      已答 {Object.keys(userAnswers).length} / {safeExam.questions.length} 题
                                  </span>
                              </div>
                              {/* Progress bar */}
                              <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
                                  <div
                                      className="bg-primary h-2 rounded-full transition-all"
                                      style={{
                                          width: `${safeExam.questions.length > 0 ? (Object.keys(userAnswers).length / safeExam.questions.length * 100) : 0}%`
                                      }}
                                  />
                              </div>
                          </div>

                          <div className="space-y-4">
                              {safeExam.questions.map((q, index) => {
                                  const safeQuestion = {
                                    id: q.id || `question-${index}`,
                                    type: q.type || 'fill_in_the_blank_single',
                                    options: Array.isArray(q.options) ? q.options : []
                                  };
                                  const isAnswered = !!userAnswers[safeQuestion.id];

                                  return (
                                      <div key={safeQuestion.id} className={`p-4 rounded-xl border transition-all ${isAnswered ? 'border-green-200 bg-green-50/30' : 'border-gray-200'}`}>
                                          <div className="flex items-center gap-2 mb-3">
                                              <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${isAnswered ? 'bg-green-500 text-white' : 'bg-gray-100 text-gray-500'}`}>
                                                  {isAnswered ? <i className="fas fa-check"></i> : index + 1}
                                              </span>
                                              <span className="text-xs text-gray-500">{getTypeLabel(safeQuestion.type)}</span>
                                          </div>

                                          <div className="space-y-2">
                                              {safeQuestion.type === 'short_answer' ? (
                                                  <textarea
                                                      value={userAnswers[safeQuestion.id] || ''}
                                                      onChange={(e) => handleAnswerChange(safeQuestion.id, e.target.value)}
                                                      placeholder="请输入您的回答..."
                                                      className="w-full rounded-lg px-3 py-2 text-sm border border-gray-200 focus:border-primary focus:outline-none resize-y"
                                                      rows={3}
                                                  />
                                              ) : (
                                                  <input
                                                      type="text"
                                                      value={userAnswers[safeQuestion.id] || ''}
                                                      onChange={(e) => handleAnswerChange(safeQuestion.id, e.target.value)}
                                                      placeholder={
                                                          safeQuestion.type === 'single_choice' ? '如：A'
                                                          : safeQuestion.type === 'multiple_choice' ? '如：ABC'
                                                          : safeQuestion.type === 'true_false' ? '如：正确'
                                                          : safeQuestion.type === 'fill_in_the_blank_multi' ? '如：答案1,答案2'
                                                          : '填入答案'
                                                      }
                                                      className="w-full rounded-lg px-3 py-2 text-sm border border-gray-200 focus:border-primary focus:outline-none"
                                                  />
                                              )}
                                          </div>
                                      </div>
                                  );
                              })}
                          </div>

                          <div className="flex justify-end pt-6 pb-8">
                              <button
                                  onClick={handleSubmitExam}
                                  disabled={Object.keys(userAnswers).length !== safeExam.questions.length}
                                  className={`px-8 py-3 rounded-full font-bold text-white transition-all ${Object.keys(userAnswers).length === safeExam.questions.length
                                      ? 'hover:-translate-y-0.5'
                                      : 'cursor-not-allowed'}`}
                                  style={Object.keys(userAnswers).length === safeExam.questions.length
                                    ? {
                                        background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)',
                                        boxShadow: '0 4px 12px rgba(196, 30, 58, 0.3)'
                                      }
                                    : { backgroundColor: '#d4a5a5' }
                                  }
                              >
                                  提交试卷
                              </button>
                          </div>
                      </div>
                  </div>
              ) : (
                  /* Online Mode: Questions List */
                  <div className="flex-1 overflow-y-auto space-y-6 pb-20">
                      {safeExam.questions.map((q, index) => {
                          const safeQuestion = {
                            id: q.id || `question-${index}`,
                            text: q.text || `题目 ${index + 1}`,
                            type: q.type || 'fill_in_the_blank_single',
                            options: Array.isArray(q.options) ? q.options : []
                          };

                          return (
                              <div key={safeQuestion.id} className="p-6 rounded-xl border transition-all" style={{ backgroundColor: '#fdf8f8', borderColor: 'rgba(196, 30, 58, 0.1)' }}>
                                  <div className="flex gap-4">
                                      <div className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm shrink-0" style={{ backgroundColor: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>
                                          {index + 1}
                                      </div>
                                      <div className="flex-1">
                                          <h3 className="font-medium text-lg mb-4 leading-relaxed" style={{ color: '#2d1810' }}>
                                              {safeQuestion.text}
                                              <span className="ml-2 text-xs font-normal px-1.5 py-0.5 rounded align-middle" style={{ color: '#8b6b6b', border: '1px solid rgba(196, 30, 58, 0.1)' }}>
                                                  {getTypeLabel(safeQuestion.type)}
                                              </span>
                                          </h3>

                                          <div className="space-y-3">
                                              {(safeQuestion.type === 'single_choice' || safeQuestion.type === 'true_false') && safeQuestion.options.map((opt, i) => (
                                                  <label key={i} className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all ${userAnswers[safeQuestion.id] === opt ? 'shadow-sm' : 'hover:shadow-sm'}`}
                                                    style={userAnswers[safeQuestion.id] === opt
                                                      ? { backgroundColor: 'rgba(196, 30, 58, 0.08)', borderColor: '#c41e3a' }
                                                      : { backgroundColor: 'white', borderColor: 'rgba(196, 30, 58, 0.1)' }
                                                    }>
                                                      <input
                                                          type="radio"
                                                          name={`question-${safeQuestion.id}`}
                                                          value={opt}
                                                          checked={userAnswers[safeQuestion.id] === opt}
                                                          onChange={() => handleAnswerChange(safeQuestion.id, opt)}
                                                          className="w-4 h-4"
                                                          style={{ accentColor: '#c41e3a' }}
                                                      />
                                                      <span style={{ color: userAnswers[safeQuestion.id] === opt ? '#c41e3a' : '#5c4033' }}>{opt}</span>
                                                  </label>
                                              ))}

                                              {safeQuestion.type === 'multiple_choice' && safeQuestion.options.map((opt, i) => {
                                                let selectedOpts: string[] = [];
                                                try {
                                                  const raw = userAnswers[safeQuestion.id];
                                                  if (raw) selectedOpts = JSON.parse(raw);
                                                } catch {}
                                                const isSelected = selectedOpts.includes(opt);
                                                return (
                                                  <label key={i} className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all ${isSelected ? 'shadow-sm' : 'hover:shadow-sm'}`}
                                                    style={isSelected
                                                      ? { backgroundColor: 'rgba(196, 30, 58, 0.08)', borderColor: '#c41e3a' }
                                                      : { backgroundColor: 'white', borderColor: 'rgba(196, 30, 58, 0.1)' }
                                                    }>
                                                      <input
                                                          type="checkbox"
                                                          value={opt}
                                                          checked={isSelected}
                                                          onChange={() => handleAnswerChange(safeQuestion.id, opt, true)}
                                                          className="w-4 h-4"
                                                          style={{ accentColor: '#c41e3a' }}
                                                      />
                                                      <span style={{ color: isSelected ? '#c41e3a' : '#5c4033' }}>{opt}</span>
                                                  </label>
                                                );
                                              })}

                                              {safeQuestion.type === 'fill_in_the_blank_single' && (
                                                  <div>
                                                      <div className="text-xs mb-2" style={{ color: '#8b6b6b' }}>请在下方输入您的答案：</div>
                                                      <input
                                                          type="text"
                                                          value={userAnswers[safeQuestion.id] || ''}
                                                          onChange={(e) => handleAnswerChange(safeQuestion.id, e.target.value)}
                                                          placeholder="填入正确词汇"
                                                          className="w-full max-w-md rounded-lg px-4 py-3 outline-none transition-all"
                                                          style={{
                                                            backgroundColor: 'white',
                                                            border: '1px solid rgba(196, 30, 58, 0.1)',
                                                            color: '#2d1810'
                                                          }}
                                                          onFocus={(e) => {
                                                            e.currentTarget.style.borderColor = '#c41e3a';
                                                            e.currentTarget.style.boxShadow = '0 0 0 3px rgba(196, 30, 58, 0.1)';
                                                          }}
                                                          onBlur={(e) => {
                                                            e.currentTarget.style.borderColor = 'rgba(196, 30, 58, 0.1)';
                                                            e.currentTarget.style.boxShadow = 'none';
                                                          }}
                                                          autoComplete="off"
                                                      />
                                                  </div>
                                              )}

                                              {safeQuestion.type === 'fill_in_the_blank_multi' && (() => {
                                                const blankCount = countBlanks(safeQuestion.text) || parseCorrectAnswer(q.correctAnswer).values?.length || 2;
                                                let userArr: string[] = [];
                                                try {
                                                  const raw = userAnswers[safeQuestion.id];
                                                  if (raw) userArr = JSON.parse(raw);
                                                  if (!Array.isArray(userArr)) userArr = [];
                                                } catch {}
                                                return (
                                                  <div className="space-y-3">
                                                    {Array.from({ length: blankCount }).map((_, idx) => (
                                                      <div key={idx}>
                                                        <div className="text-xs mb-1" style={{ color: '#8b6b6b' }}>第 {idx + 1} 空：</div>
                                                        <input
                                                          type="text"
                                                          value={userArr[idx] || ''}
                                                          onChange={(e) => {
                                                            const newArr = [...userArr];
                                                            newArr[idx] = e.target.value;
                                                            handleAnswerChange(safeQuestion.id, JSON.stringify(newArr));
                                                          }}
                                                          placeholder={`第 ${idx + 1} 空答案`}
                                                          className="w-full max-w-md rounded-lg px-4 py-3 outline-none transition-all"
                                                          style={{
                                                            backgroundColor: 'white',
                                                            border: '1px solid rgba(196, 30, 58, 0.1)',
                                                            color: '#2d1810'
                                                          }}
                                                          onFocus={(e) => {
                                                            e.currentTarget.style.borderColor = '#c41e3a';
                                                            e.currentTarget.style.boxShadow = '0 0 0 3px rgba(196, 30, 58, 0.1)';
                                                          }}
                                                          onBlur={(e) => {
                                                            e.currentTarget.style.borderColor = 'rgba(196, 30, 58, 0.1)';
                                                            e.currentTarget.style.boxShadow = 'none';
                                                          }}
                                                          autoComplete="off"
                                                        />
                                                      </div>
                                                    ))}
                                                  </div>
                                                );
                                              })()}

                                              {safeQuestion.type === 'short_answer' && (
                                                  <div>
                                                      <div className="text-xs mb-2" style={{ color: '#8b6b6b' }}>请在下方输入您的答案：</div>
                                                      <textarea
                                                          value={userAnswers[safeQuestion.id] || ''}
                                                          onChange={(e) => handleAnswerChange(safeQuestion.id, e.target.value)}
                                                          placeholder="请输入您的回答..."
                                                          className="w-full rounded-lg px-4 py-3 outline-none transition-all resize-y"
                                                          rows={4}
                                                          style={{
                                                            backgroundColor: 'white',
                                                            border: '1px solid rgba(196, 30, 58, 0.1)',
                                                            color: '#2d1810',
                                                            minHeight: '100px'
                                                          }}
                                                          onFocus={(e) => {
                                                            e.currentTarget.style.borderColor = '#c41e3a';
                                                            e.currentTarget.style.boxShadow = '0 0 0 3px rgba(196, 30, 58, 0.1)';
                                                          }}
                                                          onBlur={(e) => {
                                                            e.currentTarget.style.borderColor = 'rgba(196, 30, 58, 0.1)';
                                                            e.currentTarget.style.boxShadow = 'none';
                                                          }}
                                                      />
                                                  </div>
                                              )}
                                          </div>
                                      </div>
                                  </div>
                              </div>
                          );
                      })}

                      <div className="flex justify-end pt-4">
                          <button
                             onClick={handleSubmitExam}
                             disabled={Object.keys(userAnswers).length !== safeExam.questions.length}
                             className={`px-8 py-3 rounded-full font-bold text-white transition-all ${Object.keys(userAnswers).length === safeExam.questions.length
                                 ? 'hover:-translate-y-0.5'
                                 : 'cursor-not-allowed'}`}
                             style={Object.keys(userAnswers).length === safeExam.questions.length
                               ? {
                                   background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)',
                                   boxShadow: '0 4px 12px rgba(196, 30, 58, 0.3)'
                                 }
                               : { backgroundColor: '#d4a5a5' }
                             }
                             onMouseEnter={(e) => {
                               if (Object.keys(userAnswers).length === safeExam.questions.length) {
                                 e.currentTarget.style.boxShadow = '0 6px 16px rgba(196, 30, 58, 0.4)';
                               }
                             }}
                             onMouseLeave={(e) => {
                               if (Object.keys(userAnswers).length === safeExam.questions.length) {
                                 e.currentTarget.style.boxShadow = '0 4px 12px rgba(196, 30, 58, 0.3)';
                               }
                             }}
                          >
                             提交试卷
                          </button>
                      </div>
                  </div>
              )}
          
          {/* 主动离开考试确认弹窗 - 仅在考试界面内显示 */}
          {showLeaveConfirm && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 animate-fade-in">
              <div className="bg-white rounded-xl p-6 max-w-md w-full mx-4 shadow-2xl">
                {/* 弹窗标题 */}
                <div className="flex items-center gap-2 mb-4">
                  <div className="w-8 h-8 rounded-full bg-red-100 text-red-600 flex items-center justify-center">
                    <i className="fas fa-exclamation-circle"></i>
                  </div>
                  <h3 className="text-lg font-bold text-gray-800">确认离开</h3>
                </div>

                {/* 弹窗内容 */}
                <div className="space-y-3 mb-6 text-gray-600">
                  <p className="text-sm">
                    您确定要离开当前考试吗？
                  </p>
                  <p className="text-sm text-red-500 font-medium">
                    <i className="fas fa-exclamation-triangle"></i> 离开将消耗一次考试机会，且当前进度将丢失
                  </p>
                </div>

                {/* 弹窗按钮 */}
                <div className="flex justify-end gap-3">
                  <button
                    onClick={() => setShowLeaveConfirm(false)}
                    className="px-5 py-2.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors font-medium text-sm"
                  >
                    取消
                  </button>
                  <button
                    onClick={handleLeaveExam}
                    disabled={leavingExam}
                    className={`px-5 py-2.5 rounded-lg font-medium text-sm transition-all ${leavingExam ? 'bg-red-400 cursor-not-allowed' : 'bg-red-500 hover:bg-red-600 text-white hover:shadow-md'}`}
                  >
                    {leavingExam ? (
                      <div className="flex items-center gap-2">
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        处理中...
                      </div>
                    ) : (
                      '确认离开'
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
          </div>
      );
  }

  // --- Render Exam Details View ---
  if (showExamDetails && examDetails) {
    const { exam, questions, score, dateCompleted, attemptsUsed } = examDetails;
    // 确保exam对象存在
    if (!exam) {
      return (
        <div className="h-full flex items-center justify-center">
          <div className="text-center">
            <p className="text-lg text-gray-500 mb-4">无法获取考试信息</p>
            <button 
              onClick={handleExitExamDetails}
              className="px-5 py-2 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-md shadow-sm transition-colors"
            >
              返回列表
            </button>
          </div>
        </div>
      );
    }
    const passed = score >= (exam.passingScore || 60);

    return (
      <div className="h-full flex flex-col animate-fade-in max-w-4xl mx-auto">
        {/* Header */}
        <div className="mb-6 flex justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-gray-100">
          <div>
            <h2 className="text-xl font-bold text-gray-800">考试详情</h2>
            <p className="text-sm text-gray-500">{exam.title}</p>
          </div>
          <button 
            onClick={handleExitExamDetails}
            className="px-5 py-2 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-md shadow-sm transition-colors"
          >
            返回列表
          </button>
        </div>

        {/* Exam Summary */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 mb-6">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
            <div className="text-center md:text-left">
              <div className={`text-4xl font-bold mb-2 ${passed ? 'text-green-600' : 'text-red-500'}`}>{Math.round(score)} / 100</div>
              <div className="text-sm text-gray-400">得分 (及格: {exam.passingScore || 60})</div>
            </div>
            <div className="grid grid-cols-2 gap-6 w-full md:w-auto">
              <div>
                <div className="text-sm text-gray-500 mb-1">完成时间</div>
                <div className="font-medium">{formatDate(dateCompleted)}</div>
              </div>
              <div>
                <div className="text-sm text-gray-500 mb-1">已用次数</div>
                <div className="font-medium">{attemptsUsed} / {exam.allowedAttempts}</div>
              </div>
            </div>
          </div>
        </div>

        {/* AI Learning Report */}
        {passed && (
          <div className="mb-6">
            {learningReportLoading ? (
              // 加载中状态
              <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 border-l-4 border-primary">
                <h3 className="text-lg font-bold mb-4 flex items-center gap-2">
                  <i className="fas fa-robot text-primary"></i>
                  AI学习报告
                </h3>
                <div className="flex items-center justify-center py-8">
                  <div className="flex items-center gap-3 text-gray-500">
                    <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                    <span>正在加载学习报告...</span>
                  </div>
                </div>
              </div>
            ) : learningReportError === 'REPORT_GENERATING' ? (
              // 报告正在生成中状态（带自动刷新）
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center shrink-0">
                    <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                  </div>
                  <div className="flex-1">
                    <h4 className="font-semibold text-blue-800 mb-2">学习报告生成中</h4>
                    <p className="text-blue-700 text-sm leading-relaxed mb-3">
                      AI正在根据您的考试表现生成个性化学习报告，包含薄弱知识点分析、学习建议和学习计划。预计需要1-3分钟，请稍候...
                    </p>
                    <div className="flex items-center gap-2 text-xs text-blue-600">
                      <i className="fas fa-sync-alt fa-spin"></i>
                      <span>报告生成需要一定的时间，请稍后再来查看吧~</span>
                    </div>
                  </div>
                </div>
              </div>
            ) : learningReportError === 'REPORT_NOT_READY' ? (
              // 报告尚未准备好状态
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center shrink-0">
                    <i className="fas fa-clock text-blue-600"></i>
                  </div>
                  <div>
                    <h4 className="font-semibold text-blue-800 mb-2">学习报告准备中</h4>
                    <p className="text-blue-700 text-sm leading-relaxed">
                      请在3-5分钟后进行查阅。AI正在根据您的考试表现生成个性化学习报告，包含薄弱知识点分析、学习建议和学习计划。
                    </p>
                  </div>
                </div>
              </div>
            ) : learningReportError === 'REPORT_GENERATION_FAILED' ? (
              // 报告生成失败状态
              <div className="bg-red-50 border border-red-200 rounded-lg p-6">
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center shrink-0">
                    <i className="fas fa-exclamation-circle text-red-600"></i>
                  </div>
                  <div>
                    <h4 className="font-semibold text-red-800 mb-2">学习报告生成失败</h4>
                    <p className="text-red-700 text-sm leading-relaxed mb-3">
                      抱歉，学习报告生成过程中遇到问题。这可能是由于网络波动或AI服务暂时不可用导致的。
                    </p>
                    <button
                      onClick={() => examDetails?.id && fetchLearningReport(examDetails.id)}
                      className="px-4 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 transition-colors"
                    >
                      <i className="fas fa-redo mr-2"></i>
                      重新加载
                    </button>
                  </div>
                </div>
              </div>
            ) : learningReportError === 'EXAM_NOT_PASSED' ? (
              // 未通过考试
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                <p className="text-gray-600 text-sm">学习报告仅对通过考试的用户提供。</p>
              </div>
            ) : learningReportError === 'FAILED_TO_LOAD' ? (
              // 加载失败
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <p className="text-red-600 text-sm">加载学习报告失败，请稍后重试。</p>
              </div>
            ) : (
              // 使用 LearningReportCard 组件显示AI生成的学习报告
              <LearningReportCard
                reportId={learningReport?.id || examDetails?.id || 'default'}
                learningReport={learningReport}
                examDetails={examDetails}
                onRetry={() => examDetails?.id && fetchLearningReport(examDetails.id)}
              />
            )}
          </div>
        )}

        {/* Questions List with Answers */}
        <div className="flex-1 overflow-y-auto pb-20">
          <h3 className="text-lg font-bold mb-4">题目详情</h3>
          {questions.map((question: any, index: number) => {
            const userAnswer = examDetails.answers ? examDetails.answers[question.id] : null;
            const isFillInBlank = question.type === 'fill_in_the_blank_single' || question.type === 'fill_in_the_blank_multi';
            const isMultipleChoice = question.type === 'multiple_choice';

            // 计算是否答对
            let isCorrect = false;
            if (isMultipleChoice) {
              let correctArr: string[] = [];
              let userArr: string[] = [];
              try { correctArr = JSON.parse(question.correctAnswer); } catch {}
              try { userArr = JSON.parse(userAnswer); } catch {}
              isCorrect = correctArr.length === userArr.length && correctArr.every((v: string) => userArr.includes(v));
            } else if (question.type === 'fill_in_the_blank_multi') {
              let correctArr: string[] = [];
              let userArr: string[] = [];
              try { correctArr = JSON.parse(question.correctAnswer); } catch {}
              try { userArr = JSON.parse(userAnswer); } catch {}
              isCorrect = correctArr.length > 0 && correctArr.every((v: string, i: number) => v === (userArr[i] || ''));
            } else {
              isCorrect = userAnswer === question.correctAnswer;
            }

            // 获取当前题目的解析展开状态，默认为true
            const isAnalysisExpanded = analysisExpandedStates[question.id] !== false;

            // 切换解析展开/收起状态
            const toggleAnalysisExpanded = () => {
              setAnalysisExpandedStates(prev => ({
                ...prev,
                [question.id]: !isAnalysisExpanded
              }));
            };

            return (
              <div key={question.id} className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 mb-4">
                <div className="flex gap-4">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm shrink-0 ${isCorrect ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}>
                    {index + 1}
                  </div>
                  <div className="flex-1">
                    <h4 className="font-medium text-gray-800 mb-4 leading-relaxed">
                      {question.text}
                      <span className="ml-2 text-xs font-normal text-gray-400 border border-gray-200 px-1.5 py-0.5 rounded align-middle">
                        {getTypeLabel(question.type)}
                      </span>
                    </h4>

                    {/* 单选题 / 判断题：显示所有选项 */}
                    {!isFillInBlank && !isMultipleChoice && question.options && question.options.length > 0 && (
                      <div className="space-y-2 mb-4">
                        {question.options.map((opt: string, optIndex: number) => {
                          const isUserAnswer = userAnswer === opt;
                          const isCorrectAnswer = question.correctAnswer === opt;

                          let optionClass = 'border-gray-200 bg-white';
                          let icon = null;

                          if (isCorrectAnswer) {
                            optionClass = 'border-green-500 bg-green-50';
                            icon = <i className="fas fa-check text-green-600 ml-2"></i>;
                          } else if (isUserAnswer && !isCorrect) {
                            optionClass = 'border-red-500 bg-red-50';
                            icon = <i className="fas fa-times text-red-600 ml-2"></i>;
                          }

                          return (
                            <div key={optIndex} className={`flex items-center p-3 rounded-lg border ${optionClass}`}>
                              <span className="text-gray-700 flex-1">{opt}</span>
                              {icon}
                              {isUserAnswer && <span className="ml-2 text-xs text-gray-500">(你的答案)</span>}
                              {isCorrectAnswer && !isUserAnswer && <span className="ml-2 text-xs text-green-600 font-medium">(正确答案)</span>}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* 多选题：显示所有选项 */}
                    {isMultipleChoice && question.options && question.options.length > 0 && (
                      <div className="space-y-2 mb-4">
                        {(() => {
                          let correctArr: string[] = [];
                          let userArr: string[] = [];
                          try { correctArr = JSON.parse(question.correctAnswer); } catch {}
                          try { if (userAnswer) userArr = JSON.parse(userAnswer); } catch {}
                          return question.options.map((opt: string, optIndex: number) => {
                            const isCorrectAnswer = correctArr.includes(opt);
                            const isUserAnswer = userArr.includes(opt);
                            const isWrongSelection = isUserAnswer && !isCorrectAnswer;

                            let optionClass = 'border-gray-200 bg-white';
                            let icon = null;

                            if (isCorrectAnswer) {
                              optionClass = 'border-green-500 bg-green-50';
                              icon = <i className="fas fa-check text-green-600 ml-2"></i>;
                            } else if (isWrongSelection) {
                              optionClass = 'border-red-500 bg-red-50';
                              icon = <i className="fas fa-times text-red-600 ml-2"></i>;
                            }

                            return (
                              <div key={optIndex} className={`flex items-center p-3 rounded-lg border ${optionClass}`}>
                                <span className="text-gray-700 flex-1">{opt}</span>
                                {icon}
                                {isUserAnswer && <span className="ml-2 text-xs text-gray-500">(你的答案)</span>}
                                {isCorrectAnswer && !isUserAnswer && <span className="ml-2 text-xs text-green-600 font-medium">(正确答案)</span>}
                              </div>
                            );
                          });
                        })()}
                      </div>
                    )}

                    {/* 单空填空题：显示答案对比 */}
                    {question.type === 'fill_in_the_blank_single' && (
                      <>
                        <div className="mb-4">
                          <div className="text-sm text-gray-500 mb-1">你的答案</div>
                          <div className={`p-3 rounded-lg border ${isCorrect ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'}`}>
                            {userAnswer || '未作答'}
                          </div>
                        </div>
                        <div className="mb-4">
                          <div className="text-sm text-gray-500 mb-1">正确答案</div>
                          <div className="p-3 rounded-lg border border-green-200 bg-green-50">
                            {question.correctAnswer}
                          </div>
                        </div>
                      </>
                    )}

                    {/* 多空填空题：逐空显示答案对比 */}
                    {question.type === 'fill_in_the_blank_multi' && (
                      <>
                        {(() => {
                          let correctArr: string[] = [];
                          let userArr: string[] = [];
                          try { correctArr = JSON.parse(question.correctAnswer); } catch {}
                          try { if (userAnswer) userArr = JSON.parse(userAnswer); } catch {}
                          return correctArr.map((correct: string, idx: number) => {
                            const userVal = userArr[idx] || '';
                            const blankCorrect = userVal === correct;
                            return (
                              <div key={idx} className="mb-4">
                                <div className="text-sm text-gray-500 mb-1">第 {idx + 1} 空</div>
                                <div className="flex gap-4">
                                  <div className="flex-1">
                                    <div className="text-xs text-gray-400 mb-1">你的答案</div>
                                    <div className={`p-3 rounded-lg border ${blankCorrect ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'}`}>
                                      {userVal || '未作答'}
                                    </div>
                                  </div>
                                  <div className="flex-1">
                                    <div className="text-xs text-gray-400 mb-1">正确答案</div>
                                    <div className="p-3 rounded-lg border border-green-200 bg-green-50">
                                      {correct}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          });
                        })()}
                      </>
                    )}

                    {/* 非填空题答案对比 */}
                    {!isFillInBlank && (
                      <>
                        {/* User Answer */}
                        <div className="mb-4">
                          <div className="text-sm text-gray-500 mb-1">你的答案</div>
                          <div className={`p-3 rounded-lg border ${isCorrect ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'}`}>
                            {isMultipleChoice ? (() => { try { return JSON.parse(userAnswer).join(', '); } catch { return userAnswer || '未作答'; } })() : (userAnswer || '未作答')}
                          </div>
                        </div>

                        {/* Correct Answer */}
                        <div className="mb-4">
                          <div className="text-sm text-gray-500 mb-1">正确答案</div>
                          <div className="p-3 rounded-lg border border-green-200 bg-green-50">
                            {isMultipleChoice ? (() => { try { return JSON.parse(question.correctAnswer).join(', '); } catch { return question.correctAnswer; } })() : question.correctAnswer}
                          </div>
                        </div>
                      </>
                    )}

                    {/* Analysis Section */}
                    {question.analysis && (
                      <div className="mt-4">
                        <button
                          onClick={toggleAnalysisExpanded}
                          className="flex items-center justify-between w-full text-left mb-2"
                        >
                          <h5 className="font-medium text-gray-700 flex items-center">
                            <i className="fas fa-book-open mr-2 text-gray-500"></i>
                            解析
                          </h5>
                          <i className={`fas fa-chevron-${isAnalysisExpanded ? 'up' : 'down'} text-gray-500 transition-transform duration-200`}></i>
                        </button>
                        <div
                          className={`overflow-hidden transition-all duration-300 ease-in-out ${isAnalysisExpanded ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'}`}
                        >
                          <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 text-gray-600 leading-relaxed whitespace-pre-line overflow-y-auto max-h-96">
                            {question.analysis}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // --- Render Dashboard ---
  return (
    <div className="h-full flex flex-col">
       <div className="mb-6 flex justify-between items-end">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: '#2d1810', fontFamily: 'Georgia, Cambria, Times New Roman, Times, serif' }}>考试中心</h1>
          <p className="text-sm mt-1" style={{ color: '#8b6b6b' }}>完成课程配套考试，智能评估学习成果</p>
        </div>
        <div className="flex gap-4">
            <button
                onClick={() => setActiveTab('pending')}
                className={`px-8 py-3 text-base font-medium flex items-center justify-center gap-2 whitespace-nowrap w-48 transition-all duration-300 ease-in-out rounded-full ${activeTab === 'pending' ? 'text-white shadow-md transform scale-102' : 'border shadow-sm hover:shadow-md hover:translate-y-[-1px]'}`}
                style={activeTab === 'pending' ? { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' } : { backgroundColor: '#ffffff', color: '#5c4033', borderColor: 'rgba(196, 30, 58, 0.1)' }}
            >
                <i className="fas fa-list-check"></i>
                <span>待考考试</span>
                {pendingExams.length > 0 && (
                    <span className="ml-2 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold" style={{ backgroundColor: activeTab === 'pending' ? '#ffffff' : 'rgba(196, 30, 58, 0.1)', color: activeTab === 'pending' ? '#c41e3a' : '#c41e3a' }}>
                        {pendingExams.length}
                    </span>
                )}
            </button>
            <button
                onClick={() => setActiveTab('completed')}
                className={`px-8 py-3 text-base font-medium flex items-center justify-center gap-2 whitespace-nowrap w-48 transition-all duration-300 ease-in-out rounded-full ${activeTab === 'completed' ? 'text-white shadow-md transform scale-102' : 'border shadow-sm hover:shadow-md hover:translate-y-[-1px]'}`}
                style={activeTab === 'completed' ? { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' } : { backgroundColor: '#ffffff', color: '#5c4033', borderColor: 'rgba(196, 30, 58, 0.1)' }}
            >
                <i className="fas fa-history"></i>
                <span>历史成绩</span>
            </button>
        </div>
      </div>

      {/* Loading State */}
      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 mb-4" style={{ borderColor: '#c41e3a' }}></div>
            <p style={{ color: '#5c4033' }}>正在加载考试数据...</p>
          </div>
        </div>
      ) : (
      <>      {activeTab === 'pending' && (
        <div className="flex gap-6 h-full">
            <div className="flex-1 space-y-4 overflow-y-auto pr-2">
                {pendingExams.length > 0 ? (
                    pendingExams.map(exam => (
                        <div key={exam.id} className={`bg-white p-6 rounded-lg shadow-sm hover:shadow-md transition-shadow relative overflow-hidden`} style={{ borderLeft: `4px solid ${isExemptFromExam(exam.id) ? '#f59e0b' : '#c41e3a'}`, boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)', border: '1px solid rgba(196, 30, 58, 0.05)', borderLeftWidth: '4px' }}>
                            {(exam.userStatus === 'failed' || (exam.passed === false && exam.attemptsUsed > 0)) && !isExemptFromExam(exam.id) && (
                                <div className="absolute top-0 right-0 text-[10px] font-bold px-2 py-1 rounded-bl-lg" style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}>
                                    未通过 - 需重考
                                </div>
                            )}
                            {isExemptFromExam(exam.id) && (
                                <div className="absolute top-0 right-0 text-[10px] font-bold px-2 py-1 rounded-bl-lg" style={{ backgroundColor: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }}>
                                    免考
                                </div>
                            )}
                            <div className="flex justify-between items-start">
                                <div>
                                    <h3 className="text-lg font-semibold flex items-center gap-2 flex-wrap" style={{ color: '#2d1810' }}>
                                        {exam.title}
                                        {isExemptFromExam(exam.id) && (
                                            <span className="ml-2 text-xs px-2 py-1 rounded-md align-middle flex items-center gap-1" style={{ backgroundColor: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }}>
                                                <i className="fas fa-star text-xs"></i>
                                                免考
                                            </span>
                                        )}
                                        {exam.deadline && new Date() > new Date(exam.deadline) && !isExemptFromExam(exam.id) && (
                                            <span className="ml-2 text-xs px-2 py-1 rounded-md align-middle" style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}>
                                                考试已过期，如需延长时间请联系管理员
                                            </span>
                                        )}
                                        {(exam.attemptsUsed || 0) >= exam.allowedAttempts && !isExemptFromExam(exam.id) && (
                                            <span className="ml-2 text-xs px-2 py-1 rounded-md align-middle" style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}>
                                                次数已用尽，如需增加考试次数请联系管理员
                                            </span>
                                        )}
                                        {exam.requireCourseCompletion && !isExemptFromExam(exam.id) && (
                                            <span className="ml-2 text-xs px-2 py-1 rounded-md align-middle flex items-center gap-1" style={{ backgroundColor: 'rgba(34, 197, 94, 0.1)', color: '#16a34a' }}>
                                                <i className="fas fa-book-open text-xs"></i>
                                                需完成课程学习
                                            </span>
                                        )}
                                        {courseStatusError[exam.courseId] && !isExemptFromExam(exam.id) && (
                                            <span className="ml-2 text-xs px-2 py-1 rounded-md align-middle" style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}>
                                                {courseStatusError[exam.courseId]}
                                            </span>
                                        )}
                                    </h3>
                                    <div className="flex flex-wrap gap-4 text-sm mt-1" style={{ color: '#8b6b6b' }}>
                                        <p>编号: {exam.id.substring(0, 8)}</p>
                                        {exam.courseId && courseInfo[exam.courseId] && (
                                            <p>所属课程: {courseInfo[exam.courseId]}</p>
                                        )}
                                    </div>
                                    <div className="mt-3 flex flex-wrap gap-4 text-sm" style={{ color: '#5c4033' }}>
                                        <span><i className="far fa-clock mr-1"></i> {exam.durationMinutes || 20} 分钟</span>
                                        <span><i className="far fa-question-circle mr-1"></i> {exam.totalQuestions} 题</span>
                                        <span><i className="fas fa-redo mr-1"></i> {exam.attemptsUsed || 0}/{exam.allowedAttempts} 次</span>
                                        {exam.createdAt && (
                                            <span><i className="far fa-calendar-alt mr-1"></i> 发布: {formatDate(exam.createdAt)}</span>
                                        )}
                                        {exam.deadline && (
                                            <span className="px-2 rounded" style={{ color: '#d97706', backgroundColor: 'rgba(245, 158, 11, 0.1)' }}><i className="far fa-calendar-times mr-1"></i> 截止: {formatDate(exam.deadline)}</span>
                                        )}
                                    </div>
                                </div>
                                <div className="flex flex-col gap-2 items-end">
                                    <button
                                        onClick={() => handleStartExam(exam.id)}
                                        disabled={!isExamAvailable(exam)}
                                        className={`px-5 py-2 rounded-md shadow-sm transition-all duration-300 ease-in-out whitespace-nowrap min-w-[100px] text-center font-medium ${
                                            isExemptFromExam(exam.id)
                                                ? 'cursor-not-allowed'
                                                : !isExamAvailable(exam)
                                                    ? 'cursor-not-allowed opacity-70 hover:shadow-none hover:translate-y-0 transition-all duration-200'
                                                    : 'hover:-translate-y-0.5 hover:shadow-md transition-all duration-300'
                                        }`}
                                        style={
                                            isExemptFromExam(exam.id)
                                                ? { backgroundColor: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }
                                                : !isExamAvailable(exam)
                                                    ? { backgroundColor: '#f5eded', color: '#8b6b6b' }
                                                    : { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white' }
                                        }
                                        title={
                                            isExemptFromExam(exam.id)
                                                ? '您已被设为免考，无需参加考试'
                                                : !isExamAvailable(exam) && exam.requireCourseCompletion
                                                    ? '完成课程学习后即可参加考试'
                                                    : !isExamAvailable(exam) && (exam.attemptsUsed || 0) >= exam.allowedAttempts
                                                        ? '考试次数已用尽'
                                                        : !isExamAvailable(exam) && exam.deadline && new Date() > new Date(exam.deadline)
                                                            ? '考试已过期'
                                                            : ''
                                        }
                                    >
                                        {/* 如果正在加载课程状态，显示加载图标 */}
                                        {courseStatusLoading[exam.courseId] ? (
                                            <div className="flex items-center justify-center gap-2 animate-pulse">
                                                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                                <span>检查中...</span>
                                            </div>
                                        ) : isExemptFromExam(exam.id) ? (
                                            '免考'
                                        ) : (
                                            (exam.attemptsUsed || 0) > 0 ? '重新考试' : '开始考试'
                                        )}
                                    </button>

                                </div>
                            </div>
                        </div>
                    ))
                ) : (
                    <div className="bg-white p-12 text-center rounded-lg border border-dashed" style={{ borderColor: '#f5eded', color: '#8b6b6b' }}>
                        <i className="fas fa-check-circle text-4xl mb-4" style={{ color: '#d4a5a5' }}></i>
                        <p>太棒了！您当前没有待完成的考试。</p>
                        <button className="mt-4 text-sm hover:underline" style={{ color: '#c41e3a' }}>去学习新课程</button>
                    </div>
                )}
            </div>

            {/* Sidebar Stats */}
            <div className="w-80 bg-white rounded-lg p-6 h-fit" style={{ boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)', border: '1px solid rgba(196, 30, 58, 0.05)' }}>
                <h3 className="font-semibold mb-4" style={{ color: '#2d1810' }}>我的考试数据</h3>
                
                <div className="grid grid-cols-1 gap-4 mb-6">
                    <div className="p-3 rounded-lg text-center" style={{ backgroundColor: 'rgba(196, 30, 58, 0.04)' }}>
                        <div className="text-2xl font-bold" style={{ color: '#c41e3a' }}>{avgScore}</div>
                        <div className="text-xs" style={{ color: '#5c4033' }}>平均分</div>
                    </div>
                </div>
                
                <h4 className="text-sm font-medium mb-3" style={{ color: '#5c4033' }}>待加强知识点</h4>
                <ul className="space-y-2">
                    {weakAreas.length > 0 ? (
                        weakAreas.map((area, index) => (
                            <li key={index} className={`text-xs px-3 py-2 rounded border flex justify-between`} style={area.score < 70 ? { backgroundColor: 'rgba(239, 68, 68, 0.08)', color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.2)' } : { backgroundColor: 'rgba(245, 158, 11, 0.08)', color: '#d97706', borderColor: 'rgba(245, 158, 11, 0.2)' }}>
                                <span>{area.name}</span>
                                <span className="font-bold">{area.score}%</span>
                            </li>
                        ))
                    ) : (
                        <li className="text-xs px-3 py-2 rounded border text-center" style={{ backgroundColor: 'rgba(34, 197, 94, 0.08)', color: '#16a34a', borderColor: 'rgba(34, 197, 94, 0.2)' }}>
                            暂无需要加强的知识点
                        </li>
                    )}
                </ul>
            </div>
        </div>
      )}
      
      {activeTab === 'completed' && (
          <div className="flex-1 overflow-y-auto">
             {completedExams.length > 0 ? (
                 <div className="grid gap-4">
                     {completedExams.map(exam => (
                         <div key={exam.id} className="bg-white p-4 rounded-lg flex justify-between items-center hover:shadow-sm transition-all" style={{ boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)', border: '1px solid rgba(196, 30, 58, 0.05)' }}>
                             <div>
                                 <h4 className="font-bold" style={{ color: '#2d1810' }}>{exam.title}</h4>
                                 <p className="text-xs" style={{ color: '#8b6b6b' }}>完成时间: {exam.dateCompleted ? formatDate(exam.dateCompleted) : '-'}</p>
                                 {exam.createdAt && (
                                     <p className="text-xs" style={{ color: '#8b6b6b' }}>发布时间: {formatDate(exam.createdAt)}</p>
                                 )}
                                 {exam.courseId && courseInfo[exam.courseId] && (
                                     <p className="text-xs" style={{ color: '#8b6b6b' }}>课程: {courseInfo[exam.courseId]}</p>
                                 )}
                             </div>
                             <div className="text-right flex items-center gap-4">
                                 <div>
                                    <div className={`text-xl font-bold`} style={{ color: (exam.score || 0) >= (exam.passingScore || 60) ? '#16a34a' : '#ef4444' }}>{Math.round(exam.score || 0)} / 100</div>
                                    <div className="text-xs" style={{ color: '#8b6b6b' }}>得分 (及格: {exam.passingScore || 60})</div>
                                 </div>
                                 <button 
                                   onClick={() => handleGetExamDetails(exam.id)}
                                   className="w-8 h-8 rounded-full flex items-center justify-center transition-all hover:shadow-sm"
                                   style={{ backgroundColor: '#fdf8f8', color: '#8b6b6b' }}
                                 >
                                     <i className="fas fa-chevron-right"></i>
                                 </button>
                             </div>
                         </div>
                     ))}
                 </div>
             ) : (
                <div className="flex items-center justify-center h-64" style={{ color: '#8b6b6b' }}>
                    <p>暂无历史考试记录</p>
                </div>
             )}
          </div>
      )}
      </>
      )}

      {/* 考试前提醒弹窗 */}
      {showExamWarning && (
        <div className="fixed inset-0 flex items-center justify-center z-50 animate-fade-in" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="bg-white rounded-xl p-6 max-w-md w-full mx-4 shadow-2xl" style={{ boxShadow: '0 24px 64px rgba(196, 30, 58, 0.15)' }}>
            {/* 弹窗标题 */}
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 rounded-full flex items-center justify-center" style={{ backgroundColor: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }}>
                <i className="fas fa-exclamation-triangle"></i>
              </div>
              <h3 className="text-lg font-bold" style={{ color: '#2d1810' }}>考试须知</h3>
            </div>

            {/* 弹窗内容 */}
            <div className="space-y-3 mb-6" style={{ color: '#5c4033' }}>
              <p className="text-sm">
                <span className="inline-block w-2 h-2 rounded-full mr-2 align-middle" style={{ backgroundColor: '#f59e0b' }}></span>
                一旦进入考试，将立即消耗一次考试机会
              </p>
              <p className="text-sm">
                <span className="inline-block w-2 h-2 rounded-full mr-2 align-middle" style={{ backgroundColor: '#f59e0b' }}></span>
                考试过程中请勿退出、刷新页面或关闭浏览器
              </p>
              <p className="text-sm">
                <span className="inline-block w-2 h-2 rounded-full mr-2 align-middle" style={{ backgroundColor: '#f59e0b' }}></span>
                若强制离开，本次考试将被视为无效并消耗次数
              </p>
              <p className="text-sm">
                <span className="inline-block w-2 h-2 rounded-full mr-2 align-middle" style={{ backgroundColor: '#f59e0b' }}></span>
                请确保网络稳定，避免因网络问题影响考试
              </p>
              <p className="text-sm font-medium" style={{ color: '#c41e3a' }}>
                <span className="inline-block w-2 h-2 rounded-full mr-2 align-middle" style={{ backgroundColor: '#c41e3a' }}></span>
                避免用户频繁进入考试，两次考试的间隙应大于5分钟
              </p>
            </div>

            {/* 弹窗按钮 */}
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowExamWarning(null)}
                className="px-5 py-2.5 rounded-lg transition-colors font-medium text-sm"
                style={{ border: '1px solid #f5eded', color: '#5c4033', backgroundColor: 'white' }}
              >
                取消
              </button>
              <button
                onClick={handleConfirmExam}
                disabled={confirmingExam}
                className={`px-5 py-2.5 rounded-lg font-medium text-sm transition-all ${confirmingExam ? 'cursor-not-allowed' : 'hover:shadow-md'}`}
                style={confirmingExam ? { backgroundColor: '#d4a5a5', color: 'white' } : { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white' }}
              >
                {confirmingExam ? (
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    处理中...
                  </div>
                ) : (
                  '确认进入'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 移除全局弹窗，移至考试视图内 */}
    </div>
  );
};

export default ExamCenter;