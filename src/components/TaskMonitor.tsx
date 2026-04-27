import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useTask } from '../context/TaskContext';
import { useAuth } from '../context/AuthContext';
import { systemLogApi } from '../../services/apiService';

interface TaskMonitorProps {
  taskId: string;
  onTaskComplete: (questions: any[]) => void;
  onClose: () => void;
  onReturnToTask?: () => void;
}

// 定义文档处理的详细阶段 - 增强版，包含图标和子消息
const DOCUMENT_STAGES = [
  { progress: 0, message: '🔗 正在连接知识库...', subMessage: '建立安全连接' },
  { progress: 10, message: '🔍 正在搜索相关文档片段...', subMessage: '检索关键内容' },
  { progress: 20, message: '📄 正在分析文档内容...', subMessage: '解析文档结构' },
  { progress: 30, message: '🎯 正在提取关键知识点...', subMessage: '识别核心概念' },
  { progress: 40, message: '📋 正在准备出题模板...', subMessage: '匹配题型模板' },
  { progress: 50, message: '🤖 正在AI生成题目...', subMessage: '调用大模型服务' },
  { progress: 65, message: '📝 正在解析AI返回结果...', subMessage: '验证答案格式' },
  { progress: 75, message: '🔧 正在格式化题目数据...', subMessage: '标准化数据结构' },
  { progress: 85, message: '✅ 正在验证题目完整性...', subMessage: '质量检查中' },
  { progress: 92, message: '💾 正在保存题目...', subMessage: '持久化存储' },
  { progress: 100, message: '✨ 处理完成', subMessage: '可以查看题目了' }
];

// 增强版阶段消息获取 - 返回主消息和子消息
const getStageMessage = (progress: number): { main: string; sub: string } => {
  for (let i = DOCUMENT_STAGES.length - 1; i >= 0; i--) {
    if (progress >= DOCUMENT_STAGES[i].progress) {
      return {
        main: DOCUMENT_STAGES[i].message,
        sub: DOCUMENT_STAGES[i].subMessage
      };
    }
  }
  return { main: DOCUMENT_STAGES[0].message, sub: DOCUMENT_STAGES[0].subMessage };
};

const TaskMonitor: React.FC<TaskMonitorProps> = ({
  taskId,
  onTaskComplete,
  onClose,
  onReturnToTask
}) => {
  const { getTask, updateTask, removeTask, updateTaskMinimized } = useTask();
  const { token, isAuthenticated, user } = useAuth();
  const [showNotification, setShowNotification] = useState(false);
  // 使用本地缓存的任务状态初始化，避免初始状态为 null 导致进度条无法启动
  const initialTask = getTask(taskId);
  const [taskData, setTaskData] = useState<any>(initialTask || null);
  const [progressData, setProgressData] = useState<any[]>([]);
  const [tokenExpired, setTokenExpired] = useState(false);
  const [startTime] = useState(Date.now());
  const [currentStage, setCurrentStage] = useState('准备中...');
  const [detailedStage, setDetailedStage] = useState('');
  const [simulatedProgress, setSimulatedProgress] = useState(0);
  const [currentDocIndex, setCurrentDocIndex] = useState(0);
  const [docQuestionsMap, setDocQuestionsMap] = useState<Map<string, number>>(new Map());

  // 防止重复触发onTaskComplete
  const lastResultIdRef = useRef<string | null>(null);
  const progressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isSimulatingRef = useRef(false);
  const currentProgressRef = useRef(0);
  const progressDataRef = useRef<any[]>([]);
  const hasLoggedStartRef = useRef(false);
  const hasLoggedCompleteRef = useRef(false);

  // Get minimized state from context
  const task = getTask(taskId);
  const minimized = task?.isMinimized || false;

  // 计算总体进度
  const completedDocuments = progressData.filter(p => p.status === 'completed').length;
  const processingDocuments = progressData.filter(p => p.status === 'processing').length;
  // 优先使用 API 返回的 totalDocuments，确保它是有效的数字且大于0
  const apiTotalDocuments = taskData?.totalDocuments;
  const totalDocuments = (typeof apiTotalDocuments === 'number' && apiTotalDocuments > 0)
    ? apiTotalDocuments
    : (progressData.length > 0 ? progressData.length : 1);

  // 判断任务状态 - 使用 toLowerCase 进行大小写不敏感的比较
  const status = taskData?.status?.toLowerCase();
  const isProcessing = status === 'processing' || status === 'pending';
  const isTaskComplete = status === 'completed';
  const isTaskFailed = status === 'failed';

  // 计算预计剩余时间 - 基于文档数量和题目数量的综合计算
  const estimatedTimeRemaining = useMemo(() => {
    if (!isProcessing || simulatedProgress === 0) return null;

    // 从 taskData 中获取预期的题目数量
    const expectedQuestionCount = taskData?.config?.questionCount
      || taskData?.questionCount
      || taskData?.totalQuestions
      || 0;

    // 基础文档处理时间 + 每道题目9秒
    const baseTimePerDoc = totalDocuments <= 3 ? 23000 : 33000;
    const timePerQuestion = 9000; // 每道题目9秒

    // 总时间 = 文档基础时间 + 题目生成时间
    const totalEstimatedTime = (totalDocuments * baseTimePerDoc) + (expectedQuestionCount * timePerQuestion);

    const elapsed = Date.now() - startTime;
    const remaining = totalEstimatedTime - elapsed;

    if (remaining <= 0) return null;

    const seconds = Math.ceil(remaining / 1000);
    if (seconds < 60) return `${seconds}秒`;
    const minutes = Math.ceil(seconds / 60);
    return `${minutes}分钟`;
  }, [simulatedProgress, isProcessing, startTime, totalDocuments, taskData]);

  // 前端独立模拟进度系统 - 优化后的非线性进度计算
  useEffect(() => {
    // 清理之前的定时器
    if (progressTimerRef.current) {
      clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }

    if (isTaskComplete) {
      setCurrentStage('处理完成');
      setDetailedStage('');
      setSimulatedProgress(100);
      setCurrentDocIndex(totalDocuments);
      isSimulatingRef.current = false;
      return;
    }

    if (isTaskFailed) {
      setCurrentStage('处理失败');
      setDetailedStage('');
      isSimulatingRef.current = false;
      return;
    }

    // 任务开始时立即启动模拟 - 只要有任务ID且状态是处理中就开始
    if (isProcessing && totalDocuments > 0 && taskId) {
      isSimulatingRef.current = true;

      // 从 taskData 中获取预期的题目数量
      // 优先从 config.questionCount 或 questionCount 字段获取
      const expectedQuestionCount = taskData?.config?.questionCount
        || taskData?.questionCount
        || taskData?.totalQuestions
        || 0;

      // 基础文档处理时间 + 每道题目9秒
      const baseTimePerDoc = totalDocuments <= 3 ? 23000 : 33000;
      const timePerQuestion = 9000; // 每道题目9秒

      // 总时间 = 文档基础时间 + 题目生成时间
      const totalExpectedTime = (totalDocuments * baseTimePerDoc) + (expectedQuestionCount * timePerQuestion);

      const updateInterval = 100; // 提高更新频率到100ms，更流畅

      // 使用非线性进度 - 前期快，后期慢，更符合实际处理过程
      const calculateProgress = (elapsed: number, total: number) => {
        const ratio = Math.min(elapsed / total, 0.99);
        // 使用缓动函数 easeInOutQuad，让进度更自然
        return ratio < 0.5
          ? 2 * ratio * ratio
          : 1 - Math.pow(-2 * ratio + 2, 2) / 2;
      };

      const startTime = Date.now();

      // 启动进度模拟
      progressTimerRef.current = setInterval(() => {
        const elapsed = Date.now() - startTime;
        const rawProgress = calculateProgress(elapsed, totalExpectedTime) * 100;

        // 限制在99%以内，等待后端确认完成
        const currentProgress = Math.min(rawProgress, 99);
        currentProgressRef.current = currentProgress;
        setSimulatedProgress(currentProgress);

        // 计算当前处理到第几个文档（0-based）
        const docIndex = Math.min(
          Math.floor((currentProgress / 100) * totalDocuments),
          totalDocuments - 1
        );
        setCurrentDocIndex(docIndex);

        // 计算当前文档内的进度百分比（0-100）
        const progressPerDoc = 100 / totalDocuments;
        const docStartProgress = docIndex * progressPerDoc;
        const docInternalProgress = ((currentProgress - docStartProgress) / progressPerDoc) * 100;

        // 根据当前文档内进度确定阶段
        const stageInfo = getStageMessage(docInternalProgress);

        // 更新状态
        setDetailedStage(stageInfo.main);

        // 更新当前阶段描述 - 使用progressDataRef获取最新的文档名称
        const docName = progressDataRef.current[docIndex]?.documentName || `文档 ${docIndex + 1}`;
        setCurrentStage(`正在处理: ${docName}`);
      }, updateInterval);
    }

    return () => {
      if (progressTimerRef.current) {
        clearInterval(progressTimerRef.current);
      }
    };
    // 关键：移除 progressData 依赖，避免频繁重启定时器
    // 只依赖任务状态和文档数量
  }, [isTaskComplete, isTaskFailed, isProcessing, totalDocuments, taskId]);

  // 优化后的轮询逻辑
  useEffect(() => {
    if (!taskId || !isAuthenticated || !token) return;

    // 检查任务状态，如果已是completed或failed则不发起请求
    const existingTask = getTask(taskId);
    if (existingTask?.status === 'completed' || existingTask?.status === 'failed') {
      console.log(`Task ${taskId} is already ${existingTask.status}, skipping polling`);
      return;
    }

    // 如果本地状态已经是完成或失败，也停止轮询
    if (isTaskComplete || isTaskFailed) {
      console.log(`Task ${taskId} is ${taskData?.status}, stopping polling`);
      return;
    }

    // 使用 Ref 来确保清理彻底
    const isPollingRef = { active: true };
    let timerId: NodeJS.Timeout;

    // 定义单次请求函数
    const fetchTaskStatus = async () => {
      try {
        // 如果已经标记为过期或组件卸载，直接退出
        if (tokenExpired || !isPollingRef.active) return true;

        const headers: HeadersInit = {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        };

        // 添加超时控制，10秒超时
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);

        const response = await fetch(`/api/exams/tasks/${taskId}`, { 
          headers,
          signal: controller.signal
        });
        
        clearTimeout(timeoutId);

        if (response.status === 401) {
          setTokenExpired(true);
          console.warn('Token expired, stopping task polling');
          return true; // 停止轮询
        }

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();

        // 更新状态
        setTaskData(data);
        const newProgressData = data.progressData || data.progress || [];
        setProgressData(newProgressData);
        // 同步更新 ref，供进度模拟使用
        progressDataRef.current = newProgressData;

        // 同步每个文档的题目数量到map
        const newDocQuestionsMap = new Map<string, number>();
        newProgressData.forEach((item: any) => {
          if (item.documentId && (item.questionCount || 0) > 0) {
            newDocQuestionsMap.set(item.documentId, item.questionCount);
          }
        });
        setDocQuestionsMap(newDocQuestionsMap);

        // 同步到全局 Context
        updateTask(taskId, {
          status: data.status,
          progress: data.overallProgress || simulatedProgress,
          result: data.result,
          error: data.error
        });

        // 记录AI出题开始日志
        if (data.status === 'processing' && !hasLoggedStartRef.current) {
          hasLoggedStartRef.current = true;
          const totalQuestions = data.config?.questionCount || data.totalQuestions || 0;
          const totalDocs = data.totalDocuments || newProgressData.length || 0;
          systemLogApi.createLog({
            eventCategory: 'SYSTEM',
            operationType: 'SYSTEM_CONFIG',
            operationDesc: `AI出题任务开始 - 任务ID: ${taskId}, 文档数: ${totalDocs}, 预计题目数: ${totalQuestions}`,
            targetId: taskId,
            targetType: 'AI_QUESTION_GENERATION',
            targetName: 'AI智能出题',
            metadata: {
              totalDocuments: totalDocs,
              totalQuestions: totalQuestions,
              documentNames: newProgressData.map((p: any) => p.documentName).filter(Boolean)
            },
            status: 'SUCCESS'
          }).catch((err: any) => {
            // 忽略权限不足错误，不影响主流程
            if (err?.response?.status === 403 || err?.message?.includes('Insufficient permissions')) {
              console.warn('Permission denied for logging AI question generation start');
            } else {
              console.error('Failed to log AI question generation start:', err);
            }
          });
        }

        // 关键：判断终止条件
        if (data.status === 'completed' || data.status === 'failed') {
          if (data.status === 'completed') {
            // 增强结果校验
            if (data.result && data.result.questions && data.result.questions.length > 0) {
              // 生成结果ID，防止重复触发
              const resultId = `${taskId}-${data.result.questions.length}-${JSON.stringify(data.result.questions[0]).substring(0, 20)}`;
              if (lastResultIdRef.current !== resultId) {
                lastResultIdRef.current = resultId;
                setShowNotification(true);
                // 仅在首次检测到完成且结果有效时执行回调
                onTaskComplete(data.result.questions);

                // 记录AI出题完成日志
                if (!hasLoggedCompleteRef.current) {
                  hasLoggedCompleteRef.current = true;
                  const generatedCount = data.result.questions.length;
                  const totalDocs = data.totalDocuments || newProgressData.length || 0;
                  const duration = Date.now() - startTime;
                  systemLogApi.createLog({
                    eventCategory: 'SYSTEM',
                    operationType: 'SYSTEM_CONFIG',
                    operationDesc: `AI出题任务完成 - 任务ID: ${taskId}, 生成题目数: ${generatedCount}, 耗时: ${Math.round(duration / 1000)}秒`,
                    targetId: taskId,
                    targetType: 'AI_QUESTION_GENERATION',
                    targetName: 'AI智能出题',
                    metadata: {
                      totalDocuments: totalDocs,
                      generatedQuestions: generatedCount,
                      duration: duration,
                      documentNames: newProgressData.map((p: any) => p.documentName).filter(Boolean)
                    },
                    status: 'SUCCESS'
                  }).catch((err: any) => {
                    // 忽略权限不足错误，不影响主流程
                    if (err?.response?.status === 403 || err?.message?.includes('Insufficient permissions')) {
                      console.warn('Permission denied for logging AI question generation complete');
                    } else {
                      console.error('Failed to log AI question generation complete:', err);
                    }
                  });
                }
              }
            } else {
              // 结果为空的情况
              console.warn('Task completed but no questions generated:', data.result);
              setShowNotification(true);
              onTaskComplete([]);

              // 记录AI出题失败日志（无题目生成）
              if (!hasLoggedCompleteRef.current) {
                hasLoggedCompleteRef.current = true;
                systemLogApi.createLog({
                  eventCategory: 'SYSTEM',
                  operationType: 'SYSTEM_CONFIG',
                  operationDesc: `AI出题任务完成但无题目生成 - 任务ID: ${taskId}`,
                  targetId: taskId,
                  targetType: 'AI_QUESTION_GENERATION',
                  targetName: 'AI智能出题',
                  metadata: {
                    error: 'No questions generated'
                  },
                  status: 'FAILURE'
                }).catch((err: any) => {
                  // 忽略权限不足错误，不影响主流程
                  if (err?.response?.status === 403 || err?.message?.includes('Insufficient permissions')) {
                    console.warn('Permission denied for logging AI question generation failure');
                  } else {
                    console.error('Failed to log AI question generation failure:', err);
                  }
                });
              }
            }
          } else if (data.status === 'failed') {
            // 记录AI出题失败日志
            if (!hasLoggedCompleteRef.current) {
              hasLoggedCompleteRef.current = true;
              systemLogApi.createLog({
                eventCategory: 'SYSTEM',
                operationType: 'SYSTEM_CONFIG',
                operationDesc: `AI出题任务失败 - 任务ID: ${taskId}, 错误: ${data.error || '未知错误'}`,
                targetId: taskId,
                targetType: 'AI_QUESTION_GENERATION',
                targetName: 'AI智能出题',
                metadata: {
                  error: data.error || 'Unknown error'
                },
                status: 'FAILURE'
              }).catch((err: any) => {
                // 忽略权限不足错误，不影响主流程
                if (err?.response?.status === 403 || err?.message?.includes('Insufficient permissions')) {
                  console.warn('Permission denied for logging AI question generation failure');
                } else {
                  console.error('Failed to log AI question generation failure:', err);
                }
              });
            }
          }
          return true; // 告诉调用者可以停止了
        }
        return false;
      } catch (error) {
        // 静默处理网络错误，只在控制台输出，不显示给用户
        if (error instanceof Error) {
          if (error.name === 'AbortError') {
            console.warn('Task status fetch timeout, will retry...');
          } else if (error.message.includes('Failed to fetch') || error.message.includes('ERR_CONNECTION')) {
            console.warn('Network error, will retry...');
          } else {
            console.error('Task status fetch error:', error);
          }
        }
        // 检查是否是token过期错误
        if (error instanceof Error && error.message.includes('401')) {
          setTokenExpired(true);
        }
        // 网络错误不停止轮询，继续尝试
        return false;
      }
    };

    // 使用递归 setTimeout 代替 setInterval (更安全)
    const poll = async () => {
      // 只有在 active 状态下才继续
      if (!isPollingRef.active || tokenExpired) return;

      const shouldStop = await fetchTaskStatus();

      if (!shouldStop && isPollingRef.active && !tokenExpired) {
        timerId = setTimeout(poll, 2000); // 缩短轮询间隔到2秒
      }
    };

    poll();

    // 清理函数 - 只清理轮询相关的资源，不清理 progressTimerRef
    // progressTimerRef 属于另一个 useEffect（模拟进度），不应在此处清理
    return () => {
      isPollingRef.active = false; // 标记停止
      if (timerId) clearTimeout(timerId);
    };
  }, [taskId, token, isAuthenticated, updateTask, onTaskComplete, isTaskComplete, isTaskFailed, taskData?.status]);

  // 自动隐藏通知
  useEffect(() => {
    if (showNotification) {
      const timer = setTimeout(() => {
        setShowNotification(false);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [showNotification]);

  const handleClose = () => {
    // 清理进度定时器
    if (progressTimerRef.current) {
      clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
    // 重置模拟状态
    isSimulatingRef.current = false;
    removeTask(taskId);
    onClose();
  };

  const handleViewQuestions = () => {
    if (taskData?.result?.questions) {
      onTaskComplete(taskData.result.questions);
      setShowNotification(false);
      handleClose();
    }
  };

  // 获取状态颜色
  const getStatusColor = () => {
    if (isTaskComplete) return 'from-green-500 to-emerald-500';
    if (isTaskFailed) return 'from-red-500 to-red-600';
    return 'from-blue-500 via-purple-500 to-pink-500';
  };

  // 获取状态图标
  const getStatusIcon = () => {
    if (isTaskComplete) return <i className="fas fa-check-circle text-green-500 text-lg"></i>;
    if (isTaskFailed) return <i className="fas fa-exclamation-circle text-red-500 text-lg"></i>;
    return <i className="fas fa-circle-notch fa-spin text-blue-500 text-lg"></i>;
  };

  // 计算总生成题目数 - 优先使用 taskData.result.questions 的长度，因为它是最准确的
  const totalGeneratedQuestions = useMemo(() => {
    // 优先使用 taskData.result.questions 的长度，因为这是实际返回的题目数量
    if (taskData?.result?.questions && Array.isArray(taskData.result.questions)) {
      return taskData.result.questions.length;
    }
    // 后备方案：使用 progressData 中的 questionCount 累加
    return progressData.reduce((sum: number, item: any) => sum + (item.questionCount || 0), 0);
  }, [progressData, taskData]);

  // 获取文档的题目数量 - 优先使用后端返回的数据，如果没有则使用result中的分布
  const getDocumentQuestionCount = (docId: string, item: any): number => {
    // 首先检查progressData中的questionCount
    if (item.questionCount && item.questionCount > 0) {
      return item.questionCount;
    }
    // 然后检查docQuestionsMap
    if (docQuestionsMap.has(docId)) {
      return docQuestionsMap.get(docId) || 0;
    }
    // 如果任务已完成，从result中计算
    if (isTaskComplete && taskData?.result?.questions) {
      // 这里可以根据文档ID来过滤题目，但目前后端没有返回题目对应的文档ID
      // 所以暂时返回0，等待后端数据
      return 0;
    }
    return 0;
  };

  return (
    <>
      {/* 任务监控卡片 */}
      <div className={`fixed bottom-4 right-4 z-50 transition-all duration-300 ease-in-out ${
        minimized ? 'w-72' : 'w-96'
      } bg-white rounded-xl shadow-2xl border border-gray-100 overflow-hidden`}>
        {/* 卡片头部 */}
        <div className="bg-gradient-to-r from-gray-50 to-gray-100 p-4 border-b border-gray-200 flex justify-between items-center cursor-pointer hover:from-gray-100 hover:to-gray-200 transition-all"
          onClick={() => updateTaskMinimized(taskId, !minimized)}>
          <div className="flex items-center gap-3">
            {getStatusIcon()}
            <div>
              <h4 className={`font-semibold ${isTaskComplete ? 'text-green-600' : isTaskFailed ? 'text-red-600' : 'text-gray-800'}`}>
                出题任务
              </h4>
              <p className="text-xs text-gray-500 mt-0.5">{currentStage}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                updateTaskMinimized(taskId, !minimized);
              }}
              className="text-gray-400 hover:text-gray-600 p-1 rounded hover:bg-gray-200 transition-all"
              title={minimized ? '展开' : '收起'}
            >
              <i className={`fas ${minimized ? 'fa-chevron-up' : 'fa-chevron-down'}`}></i>
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleClose();
              }}
              className="text-gray-400 hover:text-red-500 p-1 rounded hover:bg-red-50 transition-all"
              title="关闭"
            >
              <i className="fas fa-times"></i>
            </button>
          </div>
        </div>

        {/* 卡片内容 */}
        {!minimized && (
          <div className="p-5 space-y-5">
            {/* 总体进度区域 */}
            <div className="bg-gradient-to-br from-gray-50 to-white rounded-xl p-4 border border-gray-100">
              <div className="flex justify-between items-center mb-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-gray-700">
                    总体进度
                  </span>
                  <span className="px-2 py-0.5 bg-blue-100 text-blue-700 text-xs rounded-full font-medium">
                    {isTaskComplete
                      ? `${totalDocuments}/${totalDocuments} 文档`
                      : (
                        <>
                          <span className="inline-block transition-all duration-300">
                            {Math.min(currentDocIndex + 1, totalDocuments)}
                          </span>
                          /{totalDocuments} 文档处理中
                        </>
                      )}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  {/* 添加已生成题目计数 - 在标题区域显示 */}
                  {totalGeneratedQuestions > 0 && (
                    <span className="text-xs text-green-600 font-medium animate-pulse">
                      ✨ 已生成 {totalGeneratedQuestions} 题
                    </span>
                  )}
                </div>
              </div>

              {/* 进度条容器 */}
              <div className="relative">
                {/* 进度数值显示 - 悬浮在进度条上方右侧 */}
                <div className="absolute -top-6 right-0 text-lg font-bold text-blue-600">
                  {Math.round(simulatedProgress)}%
                </div>
                <div className="w-full bg-gray-200 rounded-full h-4 overflow-hidden relative">
                  {/* 动态光效背景 */}
                  {isProcessing && !isTaskComplete && (
                    <>
                      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent animate-shimmer"
                        style={{ backgroundSize: '200% 100%' }}></div>
                      {/* 脉冲光点 - 跟随进度 */}
                      <div className="absolute top-0 h-full w-3 bg-white/60 blur-sm rounded-full"
                        style={{ left: `calc(${Math.min(simulatedProgress, 97)}% - 6px)`, transition: 'left 0.1s linear' }}></div>
                    </>
                  )}
                  {/* 进度条 */}
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${getStatusColor()} transition-all duration-300 ease-out relative`}
                    style={{ width: `${Math.max(simulatedProgress, 3)}%` }}
                  >
                    {/* 内部条纹动画 */}
                    <div className="absolute inset-0 opacity-40"
                      style={{
                        backgroundImage: 'linear-gradient(45deg, transparent 25%, rgba(255,255,255,0.4) 25%, rgba(255,255,255,0.4) 50%, transparent 50%, transparent 75%, rgba(255,255,255,0.4) 75%, rgba(255,255,255,0.4) 100%)',
                        backgroundSize: '20px 20px',
                        animation: 'progress-stripes 1s linear infinite'
                      }}></div>
                    {/* 进度条光效 */}
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/50 to-transparent animate-pulse"></div>
                  </div>
                </div>
              </div>

              {/* 阶段详情显示 */}
              {isProcessing && detailedStage && (
                <div className="mt-3 flex items-center gap-2 text-sm">
                  <div className="flex-1 h-px bg-gradient-to-r from-blue-200 to-transparent"></div>
                  <span className="text-blue-600 font-medium animate-fade-in">
                    {detailedStage}
                  </span>
                  <div className="flex-1 h-px bg-gradient-to-l from-blue-200 to-transparent"></div>
                </div>
              )}

              {/* 预计时间 */}
              {isProcessing && estimatedTimeRemaining && (
                <div className="flex items-center gap-2 mt-2 text-sm text-gray-500">
                  <i className="fas fa-clock text-blue-400"></i>
                  <span>预计还需 {estimatedTimeRemaining}</span>
                </div>
              )}

              {/* 已生成题目数 - 增强版带动画 */}
              {totalGeneratedQuestions > 0 && (
                <div className="flex items-center gap-2 mt-2 text-sm text-green-600">
                  <i className="fas fa-check-circle animate-bounce"></i>
                  <span className="font-medium">✨ 已生成 {totalGeneratedQuestions} 道题目</span>
                </div>
              )}
            </div>

            {/* 文档进度列表 */}
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1 custom-scrollbar">
              <h5 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">文档处理详情</h5>
              {progressData.map((item: any, index: number) => {
                // 根据前端模拟进度计算文档状态
                const docProgressStart = (index / totalDocuments) * 100;
                const docProgressEnd = ((index + 1) / totalDocuments) * 100;
                const isDocCompleted = simulatedProgress >= docProgressEnd || item.status === 'completed';
                const isDocProcessing = (simulatedProgress >= docProgressStart && simulatedProgress < docProgressEnd) || item.status === 'processing';
                const isDocFailed = item.status === 'failed';
                const isDocPending = !isDocCompleted && !isDocProcessing && !isDocFailed;
                
                // 计算文档内的进度
                let docInternalProgress = 0;
                if (isDocCompleted) {
                  docInternalProgress = 100;
                } else if (isDocProcessing) {
                  docInternalProgress = ((simulatedProgress - docProgressStart) / (docProgressEnd - docProgressStart)) * 100;
                }
                
                // 获取当前文档的阶段消息
                const docStageInfo = isDocProcessing
                  ? getStageMessage(docInternalProgress)
                  : null;
                const docStageMessage = docStageInfo
                  ? docStageInfo.main
                  : isDocCompleted
                    ? '处理完成'
                    : '等待处理...';
                
                // 获取文档的题目数量
                const docQuestionCount = getDocumentQuestionCount(item.documentId, item);
                
                return (
                <div key={item.documentId || index}
                  className={`flex items-center gap-3 p-3 rounded-lg border transition-all duration-300 ${
                    isDocProcessing
                      ? 'bg-blue-50 border-blue-200 shadow-sm'
                      : isDocCompleted
                      ? 'bg-green-50 border-green-200'
                      : isDocFailed
                      ? 'bg-red-50 border-red-200'
                      : 'bg-gray-50 border-gray-200'
                  }`}>
                  <div className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center bg-white shadow-sm">
                    {isDocCompleted && (
                      <i className="fas fa-check text-green-500"></i>
                    )}
                    {isDocProcessing && (
                      <i className="fas fa-circle-notch fa-spin text-blue-500"></i>
                    )}
                    {isDocPending && (
                      <i className="fas fa-hourglass-start text-gray-400"></i>
                    )}
                    {isDocFailed && (
                      <i className="fas fa-times text-red-500"></i>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-gray-400 font-mono">#{index + 1}</span>
                      <div className="text-sm font-medium text-gray-800 truncate">
                        {item.documentName || `文档 ${index + 1}`}
                      </div>
                    </div>

                    {/* 文档级别进度条和详细阶段 */}
                    {isDocCompleted ? (
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-xs text-green-600 font-medium">
                          <i className="fas fa-check-circle mr-1"></i>
                          已完成
                        </span>
                      </div>
                    ) : isDocFailed ? (
                      <div className="text-xs text-red-600 mt-1">
                        <i className="fas fa-exclamation-triangle mr-1"></i>
                        失败: {item.error || '未知错误'}
                      </div>
                    ) : isDocProcessing ? (
                      <div className="mt-2">
                        <div className="w-full bg-gray-200 rounded-full h-1.5">
                          <div
                            className="bg-blue-500 h-1.5 rounded-full transition-all duration-200"
                            style={{ width: `${Math.max(docInternalProgress, 5)}%` }}
                          ></div>
                        </div>
                        <div className="text-xs text-blue-600 mt-1">
                          {docStageMessage}
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-gray-400 mt-1">
                        <i className="fas fa-hourglass-start mr-1"></i>
                        等待处理...
                      </div>
                    )}
                  </div>
                </div>
              );
              })}

              {/* 空状态 */}
              {progressData.length === 0 && (
                <div className="text-center py-6 text-gray-400">
                  <i className="fas fa-spinner fa-spin text-2xl mb-2"></i>
                  <p className="text-sm">正在初始化任务...</p>
                </div>
              )}
              
              {/* 等待处理状态 - 显示所有待处理的文档 */}
              {progressData.length > 0 && processingDocuments === 0 && !isTaskComplete && !isTaskFailed && (
                <div className="text-center py-4 text-blue-500">
                  <i className="fas fa-circle-notch fa-spin text-xl mb-2"></i>
                  <p className="text-sm">正在准备处理文档...</p>
                </div>
              )}
            </div>

            {/* 完成状态提示 */}
            {isTaskComplete && (
              <div className="pt-3 border-t border-gray-200">
                <div className="p-3 bg-green-50 rounded-lg">
                  <p className="text-sm text-green-600 text-center">
                    <i className="fas fa-check-circle mr-2"></i>
                    出题任务已完成，共生成 {taskData?.result?.questions?.length || 0} 道题目
                  </p>
                </div>
              </div>
            )}

            {/* 失败重试按钮 */}
            {isTaskFailed && (
              <div className="pt-3 border-t border-gray-200">
                <div className="p-3 bg-red-50 rounded-lg mb-3">
                  <p className="text-sm text-red-600">
                    <i className="fas fa-exclamation-circle mr-2"></i>
                    {taskData?.error || '任务处理失败'}
                  </p>
                </div>
                <button
                  onClick={handleClose}
                  className="w-full py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors"
                >
                  关闭
                </button>
              </div>
            )}

            {/* Token过期提示 */}
            {tokenExpired && (
              <div className="pt-3 border-t border-gray-200">
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                  <div className="flex items-center gap-2 text-red-600">
                    <i className="fas fa-exclamation-circle text-lg"></i>
                    <span className="text-sm font-medium">登录已过期，请重新登录以查看任务进度</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 全局通知 */}
      {showNotification && (
        <div className="fixed top-4 right-4 z-50 bg-white border border-gray-200 rounded-xl shadow-2xl p-5 max-w-md animate-slide-in-right">
          <div className="flex items-start gap-4">
            <div className="flex-shrink-0 w-12 h-12 bg-green-100 rounded-full flex items-center justify-center">
              <i className="fas fa-check-circle text-green-500 text-xl"></i>
            </div>
            <div className="flex-1">
              <h5 className="font-semibold text-gray-900 text-lg">出题任务已完成</h5>
              <p className="text-sm text-gray-600 mt-1">
                所有文档的题目生成已完成，共生成 <span className="font-bold text-green-600">{totalGeneratedQuestions}</span> 道题目
              </p>
              <div className="mt-4 flex gap-2">
                {onReturnToTask && (
                  <button
                    onClick={() => {
                      setShowNotification(false);
                      onReturnToTask();
                    }}
                    className="px-4 py-2 bg-blue-500 text-white text-sm font-medium rounded-lg hover:bg-blue-600 transition-colors"
                  >
                    返回处理
                  </button>
                )}
                <button
                  onClick={() => setShowNotification(false)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 transition-colors"
                >
                  知道了
                </button>
              </div>
            </div>
            <button
              onClick={() => setShowNotification(false)}
              className="text-gray-400 hover:text-gray-600 flex-shrink-0 p-1 hover:bg-gray-100 rounded transition-all"
            >
              <i className="fas fa-times"></i>
            </button>
          </div>
        </div>
      )}

      {/* 添加CSS动画 */}
      <style>{`
        @keyframes shimmer {
          0% { background-position: -200% 0; }
          100% { background-position: 200% 0; }
        }
        @keyframes slide-in-right {
          0% { transform: translateX(100%); opacity: 0; }
          100% { transform: translateX(0); opacity: 1; }
        }
        @keyframes progress-stripes {
          0% { background-position: 0 0; }
          100% { background-position: 20px 20px; }
        }
        @keyframes fade-in {
          0% { opacity: 0; transform: translateY(-5px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        .animate-slide-in-right {
          animation: slide-in-right 0.3s ease-out;
        }
        .animate-fade-in {
          animation: fade-in 0.3s ease-out;
        }
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: #f1f1f1;
          border-radius: 2px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #c1c1c1;
          border-radius: 2px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #a1a1a1;
        }
      `}</style>
    </>
  );
};

export default TaskMonitor;
