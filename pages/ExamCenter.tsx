

import React, { useState, useEffect, Fragment, useCallback } from 'react';
import { generateExamQuestions } from '../services/deepseekService';
import { Exam } from '../types';
import { examApi, courseApi } from '../services/apiService';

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
  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'pending' | 'completed'>('pending');
  // State for taking an exam
  const [takingExamId, setTakingExamId] = useState<string | null>(null);
  // State to store the current exam data returned from startExam API
  const [currentExamData, setCurrentExamData] = useState<any>(null);
  const [userAnswers, setUserAnswers] = useState<Record<string, string>>({});
  const [showResult, setShowResult] = useState<{score: number, passed: boolean} | null>(null);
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
      courseId: safeExamData.courseId || ''
    };
    
    // 处理题目数据，确保题目格式一致
    let questions = [];
    if (Array.isArray(safeExamData.questions)) {
      questions = safeExamData.questions.map((q: any) => ({
        id: q.id || '',
        text: q.text || q.questionContent || '',
        type: q.type || (q.questionType === 'single' ? 'single_choice' : 
              q.questionType === 'judgment' ? 'true_false' : 'fill_in_the_blank'),
        options: Array.isArray(q.options) ? q.options : [],
        correctAnswer: q.correctAnswer || ''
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
      const pendingExams = (examsResponse.pendingExams || []).map(transformExamData).filter(Boolean);
      const historyExams = (examsResponse.historyExams || []).map(transformExamData).filter(Boolean);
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

  // 为所有需要完成课程学习的考试获取课程完成状态
  const fetchAllCourseCompletionStatus = useCallback(async () => {
    // 获取所有需要完成课程学习的考试
    const examsRequiringCourse = exams.filter(exam => exam.requireCourseCompletion && exam.courseId);
    // 获取所有唯一的课程ID
    const courseIds = [...new Set(examsRequiringCourse.map(exam => exam.courseId))];
    // 为每个课程ID获取课程完成状态
    await Promise.all(courseIds.map(courseId => getCourseCompletionStatus(courseId)));
  }, [exams, getCourseCompletionStatus]);

  // *** 统一的刷新触发器函数 ***
  const triggerRefresh = useCallback(() => {
    setRefreshTrigger(prev => prev + 1);
  }, []);

  // 当考试数据变化时，获取所有相关课程的完成状态
  useEffect(() => {
    if (exams.length > 0) {
      fetchAllCourseCompletionStatus();
    }
  }, [exams, fetchAllCourseCompletionStatus]);

  // 定期刷新课程完成状态（每30秒）
  useEffect(() => {
    const interval = setInterval(() => {
      fetchAllCourseCompletionStatus();
    }, 30000);
    
    // 添加窗口焦点事件监听，当用户回到页面时立即刷新课程状态
    const handleFocus = () => {
      fetchAllCourseCompletionStatus();
    };
    
    window.addEventListener('focus', handleFocus);
    
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, [fetchAllCourseCompletionStatus]);

  // 组件挂载时立即获取课程状态
  useEffect(() => {
    if (exams.length > 0) {
      fetchAllCourseCompletionStatus();
    }
  }, [fetchAllCourseCompletionStatus]);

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
    } catch (error: any) {
      console.error('Failed to start exam:', error);
      // 显示错误信息给用户
      if (error.response?.status === 403 && error.response?.data?.requireCourseCompletion) {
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

  const handleAnswerChange = (qId: string, value: string) => {
      setUserAnswers(prev => ({ ...prev, [qId]: value }));
  };

  const handleSubmitExam = async () => {
      if (!currentExam || !currentExam.id || !Array.isArray(currentExam.questions) || currentExam.questions.length === 0) return;
      
      try {
          // 调用后端submitExam API提交考试
          const result = await examApi.submitExam(currentExam.id, userAnswers);
          
          setShowResult({ 
              score: result.score, 
              passed: result.passed 
          });
          
          // Update parent state after a short delay or immediately
          if (onExamComplete) {
              onExamComplete(currentExam.id, result.score);
          }
          
          // 刷新考试数据，确保用户看到最新的考试状态
          triggerRefresh(); // 触发主 useEffect 重新获取数据
      } catch (error: any) {
          console.error('Failed to submit exam:', error);
          // 提交失败时消耗考试次数
          await consumeExamAttempt();
          // 刷新考试数据，确保考试次数已更新
          triggerRefresh(); // 提交失败也要刷新
          alert(error.response?.data?.message || 'Failed to submit exam. Please try again.');
          // 返回考试中心
          setTakingExamId(null);
          setCurrentExamData(null);
          setUserAnswers({});
          setShowResult(null);
          setShowLeaveConfirm(false);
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
  const pendingExams = exams.filter(e => (e.userStatus === 'pending' || e.userStatus === 'failed'));
  const completedExams = exams.filter(e => e.userStatus === 'completed');

  // Calculate real stats from exams
  const completedExamList = exams.filter(e => e.userStatus === 'completed' && e.score !== undefined);
  const avgScore = completedExamList.length > 0 
      ? Math.round(completedExamList.reduce((sum, e) => sum + (e.score || 0), 0) / completedExamList.length)
      : 0;

  // 检查考试是否可参加的函数
  const isExamAvailable = (exam: Exam) => {
    if ((exam.attemptsUsed || 0) >= exam.allowedAttempts) return false;
    if (exam.deadline && new Date() > new Date(exam.deadline)) return false;
    if (exam.requireCourseCompletion && !courseCompletionStatus[exam.courseId]) return false;
    return true;
  };
  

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
  };

  // 处理主动离开考试
  const handleInitiateLeaveExam = () => {
      if (!takingExamId) return;
      setShowLeaveConfirm(true);
  };

  // 获取考试详情
  const handleGetExamDetails = async (examId: string) => {
    setLoadingDetails(true);
    try {
      const result = await examApi.getExamResult(examId);
      setExamDetails(result);
      setShowExamDetails(examId);
    } catch (error: any) {
      console.error('Failed to get exam details:', error);
      alert(error.response?.data?.message || 'Failed to get exam details. Please try again.');
    } finally {
      setLoadingDetails(false);
    }
  };

  // 返回已完成考试列表
  const handleExitExamDetails = () => {
    setShowExamDetails(null);
    setExamDetails(null);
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
        questions: Array.isArray(currentExam.questions) ? currentExam.questions : []
      };
      
      // 计算剩余次数，确保不出现负数
      const attemptsLeft = Math.max(0, safeExam.allowedAttempts - safeExam.attemptsUsed);



      const minutes = Math.floor(timeLeft / 60);
      const seconds = timeLeft % 60;

      return (
          <Fragment>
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
                  <div className="flex-1 flex flex-col items-center justify-center bg-white rounded-xl shadow-sm p-12">
                      <div className={`w-24 h-24 rounded-full flex items-center justify-center mb-6 text-4xl shadow-md ${showResult.passed ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}>
                          <i className={`fas ${showResult.passed ? 'fa-trophy' : 'fa-times'}`}></i>
                      </div>
                      <h2 className="text-3xl font-bold text-gray-800 mb-2">{Math.round(showResult.score)} 分</h2>
                      <p className={`text-lg font-medium mb-2 ${showResult.passed ? 'text-green-600' : 'text-red-500'}`}>
                          {showResult.passed ? '恭喜！您已通过考试' : '很遗憾，未能通过'}
                      </p>
                      <p className="text-gray-400 text-sm mb-8">及格分数线: {currentExam.passingScore || 60} 分</p>
                      
                      <div className="flex gap-4">
                        <button 
                            onClick={handleExitExam}
                            className="px-6 py-3 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-full font-bold transition-all"
                        >
                            返回考试中心
                        </button>
                      </div>
                  </div>
              ) : (
                  /* Questions List */
                  <div className="flex-1 overflow-y-auto space-y-6 pb-20">
                      {safeExam.questions.map((q, index) => {
                          // 确保题目具有所有必要的字段和默认值
                          const safeQuestion = {
                            id: q.id || `question-${index}`,
                            text: q.text || `题目 ${index + 1}`,
                            type: q.type || 'fill_in_the_blank',
                            options: Array.isArray(q.options) ? q.options : []
                          };
                          
                          return (
                              <div key={safeQuestion.id} className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                                  <div className="flex gap-4">
                                      <div className="w-8 h-8 rounded-full bg-blue-50 text-primary flex items-center justify-center font-bold text-sm shrink-0">
                                          {index + 1}
                                      </div>
                                      <div className="flex-1">
                                          <h3 className="font-medium text-lg text-gray-800 mb-4 leading-relaxed">
                                              {safeQuestion.text}
                                              <span className="ml-2 text-xs font-normal text-gray-400 border border-gray-200 px-1.5 py-0.5 rounded align-middle">
                                                  {safeQuestion.type === 'single_choice' ? '单选题' : safeQuestion.type === 'true_false' ? '判断题' : '填空题'}
                                              </span>
                                          </h3>
                                          
                                          <div className="space-y-3">
                                              {(safeQuestion.type === 'single_choice' || safeQuestion.type === 'true_false') && safeQuestion.options.map((opt, i) => (
                                                  <label key={i} className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all ${userAnswers[safeQuestion.id] === opt ? 'bg-blue-50 border-primary shadow-sm' : 'bg-white border-gray-200 hover:bg-gray-50'}`}>
                                                      <input 
                                                          type="radio" 
                                                          name={`question-${safeQuestion.id}`} 
                                                          value={opt}
                                                          checked={userAnswers[safeQuestion.id] === opt}
                                                          onChange={() => handleAnswerChange(safeQuestion.id, opt)}
                                                          className="text-primary focus:ring-primary w-4 h-4"
                                                      />
                                                      <span className="text-gray-700">{opt}</span>
                                                  </label>
                                              ))}

                                              {safeQuestion.type === 'fill_in_the_blank' && (
                                                  <div>
                                                      <div className="text-xs text-gray-400 mb-2">请在下方输入您的答案：</div>
                                                      <input 
                                                          type="text"
                                                          value={userAnswers[safeQuestion.id] || ''}
                                                          onChange={(e) => handleAnswerChange(safeQuestion.id, e.target.value)}
                                                          placeholder="填入正确词汇"
                                                          className="w-full max-w-md bg-gray-50 border border-gray-200 rounded-lg px-4 py-3 outline-none focus:border-primary focus:bg-white transition-colors"
                                                          autoComplete="off"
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
                             className={`px-8 py-3 rounded-xl font-bold text-white shadow-lg transition-all ${Object.keys(userAnswers).length === safeExam.questions.length
                                 ? 'bg-primary hover:bg-blue-600 hover:-translate-y-1'
                                 : 'bg-gray-300 cursor-not-allowed'}`}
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
          </Fragment>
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
    
    // 计算学习报告内容
    const generateLearningReport = () => {
      if (score === 100) {
        return {
          title: '🎉 恭喜你！',
          content: '你在本次考试中获得了满分，表现非常出色！继续保持这种优秀的学习态度，相信你在未来的学习中会取得更大的进步。',
          type: 'excellent'
        };
      } else if (passed) {
        return {
          title: '👍 做得不错！',
          content: `你已经通过了本次考试，获得了 ${score} 分。虽然整体表现良好，但仍有提升空间。建议你复习一下薄弱知识点，以便在未来的考试中取得更好的成绩。`,
          type: 'good'
        };
      } else {
        return {
          title: '💪 继续努力！',
          content: `很遗憾，你未能通过本次考试。建议你认真复习相关知识点，理解每个题目的解题思路，争取下次取得更好的成绩。`,
          type: 'needs-improvement'
        };
      }
    };
    
    const report = generateLearningReport();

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

        {/* Learning Report */}
        <div className={`bg-white p-6 rounded-xl shadow-sm border border-gray-100 mb-6 ${report.type === 'excellent' ? 'border-l-4 border-green-500' : report.type === 'good' ? 'border-l-4 border-blue-500' : 'border-l-4 border-orange-500'}`}>
          <h3 className="text-lg font-bold mb-3">学习报告</h3>
          <h4 className="text-md font-semibold mb-2">{report.title}</h4>
          <p className="text-gray-700">{report.content}</p>
        </div>

        {/* Questions List with Answers */}
        <div className="flex-1 overflow-y-auto pb-20">
          <h3 className="text-lg font-bold mb-4">题目详情</h3>
          {questions.map((question: any, index: number) => {
            const userAnswer = examDetails.answers ? examDetails.answers[question.id] : null;
            const isCorrect = userAnswer === question.correctAnswer;
            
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
                        {question.type === 'single_choice' ? '单选题' : question.type === 'true_false' ? '判断题' : '填空题'}
                      </span>
                    </h4>
                    
                    {/* User Answer */}
                    <div className="mb-4">
                      <div className="text-sm text-gray-500 mb-1">你的答案</div>
                      <div className={`p-3 rounded-lg border ${isCorrect ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'}`}>
                        {userAnswer || '未作答'}
                      </div>
                    </div>
                    
                    {/* Correct Answer */}
                    <div>
                      <div className="text-sm text-gray-500 mb-1">正确答案</div>
                      <div className="p-3 rounded-lg border border-green-200 bg-green-50">
                        {question.correctAnswer}
                      </div>
                    </div>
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
          <h1 className="text-2xl font-bold text-gray-800">考试中心</h1>
          <p className="text-gray-500 text-sm mt-1">完成课程配套考试，智能评估学习成果</p>
        </div>
        <div className="flex gap-4">
            <button 
                onClick={() => setActiveTab('pending')}
                className={`px-8 py-3 text-base font-medium flex items-center justify-center gap-2 whitespace-nowrap w-48 transition-all duration-300 ease-in-out ${activeTab === 'pending' ? 'bg-primary text-white rounded-xl shadow-md transform scale-102' : 'bg-white text-gray-700 rounded-xl border border-gray-200 shadow-sm hover:shadow-md hover:translate-y-[-1px]'}`}
            >
                <i className="fas fa-list-check"></i>
                <span>待考考试</span>
                {pendingExams.length > 0 && (
                    <span className="ml-2 bg-white text-primary w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold">
                        {pendingExams.length}
                    </span>
                )}
            </button>
            <button 
                onClick={() => setActiveTab('completed')}
                className={`px-8 py-3 text-base font-medium flex items-center justify-center gap-2 whitespace-nowrap w-48 transition-all duration-300 ease-in-out ${activeTab === 'completed' ? 'bg-primary text-white rounded-xl shadow-md transform scale-102' : 'bg-white text-gray-700 rounded-xl border border-gray-200 shadow-sm hover:shadow-md hover:translate-y-[-1px]'}`}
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
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary mb-4"></div>
            <p className="text-gray-600">正在加载考试数据...</p>
          </div>
        </div>
      ) : (
      <>      {activeTab === 'pending' && (
        <div className="flex gap-6 h-full">
            <div className="flex-1 space-y-4 overflow-y-auto pr-2">
                {pendingExams.length > 0 ? (
                    pendingExams.map(exam => (
                        <div key={exam.id} className="bg-white p-6 rounded-lg shadow-sm border-l-4 border-blue-500 hover:shadow-md transition-shadow relative overflow-hidden">
                            {(exam.userStatus === 'failed' || (exam.passed === false && exam.attemptsUsed > 0)) && (
                                <div className="absolute top-0 right-0 bg-red-100 text-red-600 text-[10px] font-bold px-2 py-1 rounded-bl-lg">
                                    未通过 - 需重考
                                </div>
                            )}
                            <div className="flex justify-between items-start">
                                <div>
                                    <h3 className="text-lg font-semibold text-gray-800 flex items-center gap-2 flex-wrap">
                                        {exam.title}
                                        {exam.deadline && new Date() > new Date(exam.deadline) && (
                                            <span className="ml-2 bg-red-100 text-red-600 text-xs px-2 py-1 rounded-md align-middle">
                                                考试已过期，如需延长时间请联系管理员
                                            </span>
                                        )}
                                        {(exam.attemptsUsed || 0) >= exam.allowedAttempts && (
                                            <span className="ml-2 bg-red-100 text-red-600 text-xs px-2 py-1 rounded-md align-middle">
                                                次数已用尽，如需增加考试次数请联系管理员
                                            </span>
                                        )}
                                        {exam.requireCourseCompletion && (
                                            <span className="ml-2 bg-green-100 text-green-600 text-xs px-2 py-1 rounded-md align-middle flex items-center gap-1">
                                                <i className="fas fa-book-open text-xs"></i>
                                                需完成课程学习
                                            </span>
                                        )}
                                        {courseStatusError[exam.courseId] && (
                                            <span className="ml-2 bg-red-100 text-red-600 text-xs px-2 py-1 rounded-md align-middle">
                                                {courseStatusError[exam.courseId]}
                                            </span>
                                        )}
                                    </h3>
                                    <p className="text-sm text-gray-500 mt-1">编号: {exam.id}</p>
                                    <div className="mt-3 flex flex-wrap gap-4 text-sm text-gray-600">
                                        <span><i className="far fa-clock mr-1"></i> {exam.durationMinutes || 20} 分钟</span>
                                        <span><i className="far fa-question-circle mr-1"></i> {exam.totalQuestions} 题</span>
                                        <span><i className="fas fa-redo mr-1"></i> {exam.attemptsUsed || 0}/{exam.allowedAttempts} 次</span>
                                        {exam.deadline && (
                                            <span className="text-orange-600 bg-orange-50 px-2 rounded"><i className="far fa-calendar-times mr-1"></i> 截止: {formatDate(exam.deadline)}</span>
                                        )}
                                    </div>
                                </div>
                                <div className="flex flex-col gap-2 items-end">
                                    <button 
                                        onClick={() => handleStartExam(exam.id)}
                                        disabled={!isExamAvailable(exam)}
                                        className={`px-5 py-2 rounded-md shadow-sm transition-all duration-300 ease-in-out whitespace-nowrap min-w-[100px] text-center font-medium ${!isExamAvailable(exam)
                                            ? 'bg-gray-300 text-gray-500 cursor-not-allowed opacity-70 hover:shadow-none hover:translate-y-0 transition-all duration-200'
                                            : 'bg-primary hover:bg-blue-600 text-white hover:-translate-y-0.5 hover:shadow-md transition-all duration-300'}
                                    `}
                                        title={!isExamAvailable(exam) && exam.requireCourseCompletion 
                                            ? '完成课程学习后即可参加考试' : 
                                              !isExamAvailable(exam) && (exam.attemptsUsed || 0) >= exam.allowedAttempts 
                                                ? '考试次数已用尽' : 
                                                  !isExamAvailable(exam) && exam.deadline && new Date() > new Date(exam.deadline) 
                                                    ? '考试已过期' : ''}
                                    >
                                        {/* 如果正在加载课程状态，显示加载图标 */}
                                        {courseStatusLoading[exam.courseId] ? (
                                            <div className="flex items-center justify-center gap-2 animate-pulse">
                                                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                                <span>检查中...</span>
                                            </div>
                                        ) : (
                                            (exam.attemptsUsed || 0) > 0 ? '重新考试' : '开始考试'
                                        )}
                                    </button>

                                </div>
                            </div>
                        </div>
                    ))
                ) : (
                    <div className="bg-white p-12 text-center rounded-lg border border-dashed border-gray-300 text-gray-400">
                        <i className="fas fa-check-circle text-4xl mb-4 text-gray-200"></i>
                        <p>太棒了！您当前没有待完成的考试。</p>
                        <button className="mt-4 text-primary text-sm hover:underline">去学习新课程</button>
                    </div>
                )}
            </div>

            {/* Sidebar Stats */}
            <div className="w-80 bg-white rounded-lg shadow-sm p-6 h-fit">
                <h3 className="font-semibold text-gray-800 mb-4">我的考试数据</h3>
                
                <div className="grid grid-cols-1 gap-4 mb-6">
                    <div className="bg-blue-50 p-3 rounded-lg text-center">
                        <div className="text-2xl font-bold text-blue-600">{avgScore}</div>
                        <div className="text-xs text-blue-800">平均分</div>
                    </div>
                </div>
                
                <h4 className="text-sm font-medium text-gray-700 mb-3">待加强知识点</h4>
                <ul className="space-y-2">
                    {weakAreas.length > 0 ? (
                        weakAreas.map((area, index) => (
                            <li key={index} className={`text-xs ${area.score < 70 ? 'bg-red-50 text-red-700 border-red-100' : 'bg-yellow-50 text-yellow-700 border-yellow-100'} px-3 py-2 rounded border flex justify-between`}>
                                <span>{area.name}</span>
                                <span className="font-bold">{area.score}%</span>
                            </li>
                        ))
                    ) : (
                        <li className="text-xs bg-green-50 text-green-700 px-3 py-2 rounded border border-green-100 text-center">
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
                         <div key={exam.id} className="bg-white p-4 rounded-lg border border-gray-100 flex justify-between items-center hover:shadow-sm transition-all">
                             <div>
                                 <h4 className="font-bold text-gray-800">{exam.title}</h4>
                                 <p className="text-xs text-gray-500">完成时间: {exam.dateCompleted ? formatDate(exam.dateCompleted) : '-'}</p>
                             </div>
                             <div className="text-right flex items-center gap-4">
                                 <div>
                                    <div className={`text-xl font-bold ${ (exam.score || 0) >= (exam.passingScore || 60) ? 'text-green-600' : 'text-red-500' }`}>{Math.round(exam.score || 0)} / 100</div>
                                    <div className="text-xs text-gray-400">得分 (及格: {exam.passingScore || 60})</div>
                                 </div>
                                 <button 
                                   onClick={() => handleGetExamDetails(exam.id)}
                                   className="w-8 h-8 rounded-full bg-gray-50 hover:bg-gray-100 flex items-center justify-center text-gray-400 transition-all hover:text-primary"
                                 >
                                     <i className="fas fa-chevron-right"></i>
                                 </button>
                             </div>
                         </div>
                     ))}
                 </div>
             ) : (
                <div className="flex items-center justify-center h-64 text-gray-400">
                    <p>暂无历史考试记录</p>
                </div>
             )}
          </div>
      )}
      </>
      )}

      {/* 考试前提醒弹窗 */}
      {showExamWarning && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 animate-fade-in">
          <div className="bg-white rounded-xl p-6 max-w-md w-full mx-4 shadow-2xl">
            {/* 弹窗标题 */}
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 rounded-full bg-yellow-100 text-yellow-600 flex items-center justify-center">
                <i className="fas fa-exclamation-triangle"></i>
              </div>
              <h3 className="text-lg font-bold text-gray-800">考试须知</h3>
            </div>

            {/* 弹窗内容 */}
            <div className="space-y-3 mb-6 text-gray-600">
              <p className="text-sm">
                <span className="inline-block w-2 h-2 bg-yellow-500 rounded-full mr-2 align-middle"></span>
                一旦进入考试，将立即消耗一次考试机会
              </p>
              <p className="text-sm">
                <span className="inline-block w-2 h-2 bg-yellow-500 rounded-full mr-2 align-middle"></span>
                考试过程中请勿退出、刷新页面或关闭浏览器
              </p>
              <p className="text-sm">
                <span className="inline-block w-2 h-2 bg-yellow-500 rounded-full mr-2 align-middle"></span>
                若强制离开，本次考试将被视为无效并消耗次数
              </p>
              <p className="text-sm">
                <span className="inline-block w-2 h-2 bg-yellow-500 rounded-full mr-2 align-middle"></span>
                请确保网络稳定，避免因网络问题影响考试
              </p>
            </div>

            {/* 弹窗按钮 */}
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowExamWarning(null)}
                className="px-5 py-2.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors font-medium text-sm"
              >
                取消
              </button>
              <button
                onClick={handleConfirmExam}
                disabled={confirmingExam}
                className={`px-5 py-2.5 rounded-lg font-medium text-sm transition-all ${confirmingExam ? 'bg-blue-400 cursor-not-allowed' : 'bg-primary hover:bg-blue-600 text-white hover:shadow-md'}`}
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