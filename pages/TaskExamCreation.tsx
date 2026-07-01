import React, { useState, useEffect, useCallback } from 'react';
import { Course, Exam, Question } from '../types';
import { courseApi, examApi, questionBankApi } from '../services/apiService';
import { getTypeLabel } from '../src/utils/questionTypeMapping';

interface TaskExamCreationProps {
  onSave: (exam: Exam, action: 'save' | 'publish') => Promise<void>;
  initialData?: Exam | null;
  taskStatus: string;
}

const STEPS = [
  { id: 1, title: '基本信息', description: '填写考试名称、时长等基本信息' },
  { id: 2, title: '考卷配置', description: '选择出题方式并配置题目' }
];

const EMPTY_QUESTION = (): Question => ({
  id: `q-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
  text: '',
  type: 'single_choice',
  options: ['', '', '', ''],
  correctAnswer: '',
  score: 10,
  analysis: ''
});

const TaskExamCreation: React.FC<TaskExamCreationProps> = ({
  onSave,
  initialData,
  taskStatus
}) => {
  // ===== Step management =====
  const [currentStep, setCurrentStep] = useState(1);

  // ===== Basic info state =====
  const [examData, setExamData] = useState({
    title: initialData?.title || '',
    courseId: initialData?.courseId || null as string | null,
    questionBankId: initialData?.questionBankId || null as string | null,
    durationMinutes: initialData?.durationMinutes || 30,
    allowedAttempts: initialData?.allowedAttempts || 3,
    passingScore: initialData?.passingScore || 60,
    deadline: initialData?.deadline ? new Date(initialData.deadline).toISOString().slice(0, 16) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16),
    requireCourseCompletion: initialData?.requireCourseCompletion || false,
    scoreReleaseMode: (initialData?.scoreReleaseMode as 'immediate' | 'manual_review') || 'immediate',
  });

  // ===== Exam paper mode =====
  const [examPaperType, setExamPaperType] = useState<'online' | 'manual_upload'>(
    initialData?.examPaperType || 'online'
  );

  // ===== PDF upload state =====
  const [pdfUrl, setPdfUrl] = useState<string | null>(initialData?.pdfUrl || null);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [pdfUploadError, setPdfUploadError] = useState<string | null>(null);

  // ===== Answer sheet questions (manual upload mode) =====
  const [answerSheetQuestions, setAnswerSheetQuestions] = useState<Question[]>(
    initialData?.questions?.map(q => ({
      ...q,
      score: q.score || 10
    })) || []
  );

  // ===== Online mode: existing question states =====
  const [examQuestions, setExamQuestions] = useState<Question[]>(
    initialData?.questions || []
  );
  const [isGeneratingQuestions, setIsGeneratingQuestions] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [isExtractingQuestions, setIsExtractingQuestions] = useState(false);
  const [extractionProgress, setExtractionProgress] = useState(0);
  const [extractionResult, setExtractionResult] = useState<{success: boolean; message?: string} | null>(null);
  const [countChoice, setCountChoice] = useState(3);
  const [countTrueFalse, setCountTrueFalse] = useState(1);
  const [countFillInBlank, setCountFillInBlank] = useState(1);
  const [countExtractChoice, setCountExtractChoice] = useState(3);
  const [countExtractTrueFalse, setCountExtractTrueFalse] = useState(1);
  const [countExtractFillInBlank, setCountExtractFillInBlank] = useState(1);
  const [currentBankStats, setCurrentBankStats] = useState({ single: 0, judgment: 0, fill: 0 });
  const [isCancellingExtraction, setIsCancellingExtraction] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [createExamError, setCreateExamError] = useState<string | null>(null);
  const [creatingExam, setCreatingExam] = useState(false);

  // ===== Data loading states =====
  const [courses, setCourses] = useState<Course[]>([]);
  const [questionBanks, setQuestionBanks] = useState<any[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(false);
  const [loadingQuestionBanks, setLoadingQuestionBanks] = useState(false);
  const [questionBankError, setQuestionBankError] = useState<string | null>(null);

  // ===== Derived states =====
  const hasShortAnswer = examPaperType === 'manual_upload'
    ? answerSheetQuestions.some(q => q.type === 'short_answer')
    : false;

  const effectiveScoreReleaseMode = hasShortAnswer ? 'manual_review' : examData.scoreReleaseMode;

  // ===== Load data =====
  useEffect(() => {
    const fetchCourses = async () => {
      setLoadingCourses(true);
      try {
        const response = await courseApi.getAllCourses({ status: 'published' });
        setCourses(Array.isArray(response) ? response : []);
      } catch (error) {
        console.error('Failed to fetch courses:', error);
        setCourses([]);
      } finally {
        setLoadingCourses(false);
      }
    };
    fetchCourses();
  }, []);

  const fetchQuestionBanks = useCallback(async (courseId?: string) => {
    setLoadingQuestionBanks(true);
    setQuestionBankError(null);
    try {
      const response = await questionBankApi.getAllQuestionBanks(
        courseId ? { courseId } : undefined,
        1,
        100
      );
      setQuestionBanks(Array.isArray(response) ? response : []);
    } catch (error: any) {
      console.error('Failed to fetch question banks:', error);
      setQuestionBankError(error.message || '加载题库失败，请稍后重试');
      setQuestionBanks([]);
    } finally {
      setLoadingQuestionBanks(false);
    }
  }, []);

  useEffect(() => {
    fetchQuestionBanks();
  }, [fetchQuestionBanks]);

  useEffect(() => {
    if (examData.courseId) {
      fetchQuestionBanks(examData.courseId);
    } else {
      fetchQuestionBanks();
    }
  }, [examData.courseId, fetchQuestionBanks]);

  // ===== PDF Upload =====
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
      setPdfUrl(result.url);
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

  // ===== Answer Sheet Question Management =====
  const addAnswerSheetQuestion = () => {
    const newQ = EMPTY_QUESTION();
    setAnswerSheetQuestions([...answerSheetQuestions, newQ]);
  };

  const updateAnswerSheetQuestion = (id: string, field: string, value: any) => {
    setAnswerSheetQuestions(prev => prev.map(q => {
      if (q.id !== id) return q;
      const updated = { ...q, [field]: value };
      // Reset options when type changes to types that need them
      if (field === 'type') {
        if (value === 'single_choice' || value === 'true_false') {
          updated.options = value === 'true_false' ? ['正确', '错误'] : ['', '', '', ''];
          updated.correctAnswer = '';
        } else if (value === 'multiple_choice') {
          updated.options = ['', '', '', ''];
          updated.correctAnswer = '[]';
        } else {
          updated.options = [];
          updated.correctAnswer = '';
        }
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

  // ===== Online mode: existing functions =====
  const addEmptyQuestion = () => {
    setExamQuestions([...examQuestions, {
      id: Date.now().toString(),
      text: '',
      type: 'single_choice',
      options: ['', '', '', ''],
      correctAnswer: ''
    }]);
  };

  const updateQuestion = (id: string, field: string, value: any) => {
    setExamQuestions(examQuestions.map(q => {
      if (q.id !== id) return q;
      return { ...q, [field]: value };
    }));
  };

  const removeQuestion = (id: string) => {
    setExamQuestions(examQuestions.filter(q => q.id !== id));
  };

  const handleGenerateQuestions = async () => {
    setIsGeneratingQuestions(true);
    setGenerationProgress(0);
    const progressInterval = setInterval(() => {
      setGenerationProgress(prev => {
        if (prev >= 90) return prev;
        return prev + Math.floor(Math.random() * 10) + 5;
      });
    }, 500);
    try {
      const result = await examApi.generateExam({
        courseId: examData.courseId,
        countChoice,
        countTrueFalse,
        countFillInBlank
      });
      clearInterval(progressInterval);
      setGenerationProgress(100);
      if (result.questions && Array.isArray(result.questions)) {
        const questionsWithIds = result.questions.map((q: any, idx: number) => ({
          ...q,
          id: q.id || `generated-${Date.now()}-${idx}`
        }));
        setExamQuestions([...examQuestions, ...questionsWithIds]);
      }
    } catch (error: any) {
      console.error('Failed to generate questions:', error);
    } finally {
      setIsGeneratingQuestions(false);
      setGenerationProgress(0);
    }
  };

  const handleCancelGeneration = () => {
    setIsCancelling(true);
    setTimeout(() => {
      setIsGeneratingQuestions(false);
      setGenerationProgress(0);
      setIsCancelling(false);
    }, 500);
  };

  const handleExtractQuestionsFromBank = async () => {
    if (!examData.questionBankId) return;
    setIsExtractingQuestions(true);
    setExtractionProgress(0);
    setExtractionResult(null);
    const progressInterval = setInterval(() => {
      setExtractionProgress(prev => {
        if (prev >= 90) return prev;
        return prev + Math.floor(Math.random() * 10) + 5;
      });
    }, 500);
    try {
      const result = await questionBankApi.extractQuestionsFromBank(examData.questionBankId, {
        countSingle: countExtractChoice,
        countJudgment: countExtractTrueFalse,
        countFill: countExtractFillInBlank
      });
      clearInterval(progressInterval);
      setExtractionProgress(100);
      if (result.questions && Array.isArray(result.questions) && result.questions.length > 0) {
        const questionsWithIds = result.questions.map((q: any, idx: number) => ({
          ...q,
          id: q.id || `extracted-${Date.now()}-${idx}`
        }));
        setExamQuestions([...examQuestions, ...questionsWithIds]);
        setExtractionResult({
          success: true,
          message: `成功从题库抽取 ${questionsWithIds.length} 道题目`
        });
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
      setExtractionProgress(0);
    }
  };

  const handleCancelExtraction = () => {
    setIsCancellingExtraction(true);
    setTimeout(() => {
      setIsExtractingQuestions(false);
      setExtractionProgress(0);
      setIsCancellingExtraction(false);
    }, 500);
  };

  // ===== Validation =====
  const validateStep1 = () => {
    if (!examData.title || !examData.deadline) {
      alert('请填写考试名称和截止日期');
      return false;
    }
    return true;
  };

  const validateStep2 = () => {
    if (examPaperType === 'manual_upload') {
      if (!pdfUrl) {
        alert('请上传 PDF 考卷');
        return false;
      }
      if (answerSheetQuestions.length === 0) {
        alert('请至少配置一道答题卡题目');
        return false;
      }
      // Check all questions have correct answers
      const missingAnswer = answerSheetQuestions.find(q => {
        if (q.type === 'multiple_choice') {
          try {
            const parsed = JSON.parse(q.correctAnswer || '[]');
            return !Array.isArray(parsed) || parsed.length === 0;
          } catch {
            return true;
          }
        }
        return !q.correctAnswer || q.correctAnswer === '';
      });
      if (missingAnswer) {
        alert('请为所有题目设置正确答案');
        return false;
      }
    } else {
      if (examQuestions.length === 0) {
        alert('请至少添加一道题目');
        return false;
      }
    }
    return true;
  };

  // ===== Save =====
  const handleSaveExam = async (action: 'save' | 'publish') => {
    if (currentStep === 1) {
      if (!validateStep1()) return;
      setCurrentStep(2);
      return;
    }

    if (!validateStep2()) return;

    setCreatingExam(true);
    setCreateExamError(null);

    try {
      const questions = examPaperType === 'manual_upload'
        ? answerSheetQuestions
        : examQuestions;

      const finalExamData: Exam = {
        id: initialData?.id || '',
        title: examData.title,
        courseId: examData.courseId || '',
        questionBankId: examData.questionBankId || undefined,
        durationMinutes: examData.durationMinutes,
        allowedAttempts: examData.allowedAttempts,
        passingScore: examData.passingScore,
        deadline: examData.deadline,
        requireCourseCompletion: examData.requireCourseCompletion,
        totalQuestions: questions.length,
        questions: questions,
        status: 'draft',
        examPaperType,
        pdfUrl: examPaperType === 'manual_upload' ? pdfUrl : null,
        scoreReleaseMode: effectiveScoreReleaseMode,
      };

      await onSave(finalExamData, action);
    } catch (error: any) {
      console.error('Failed to save exam:', error);
      setCreateExamError('保存考试失败，请稍后重试');
    } finally {
      setCreatingExam(false);
    }
  };

  // ===== Render Helpers =====
  const renderStepIndicator = () => (
    <div className="flex items-center gap-4 mb-6 pb-4 border-b border-gray-200">
      {STEPS.map((step, idx) => (
        <React.Fragment key={step.id}>
          <button
            onClick={() => {
              if (step.id === 1) setCurrentStep(1);
              else if (step.id === 2 && validateStep1()) setCurrentStep(2);
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              currentStep === step.id
                ? 'bg-primary text-white'
                : currentStep > step.id
                ? 'bg-green-50 text-green-700'
                : 'bg-gray-100 text-gray-500'
            }`}
          >
            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
              currentStep > step.id ? 'bg-green-500 text-white' : 'bg-white/30'
            }`}>
              {currentStep > step.id ? '✓' : step.id}
            </span>
            <span>{step.title}</span>
          </button>
          {idx < STEPS.length - 1 && (
            <div className={`w-8 h-0.5 ${currentStep > step.id ? 'bg-green-500' : 'bg-gray-200'}`} />
          )}
        </React.Fragment>
      ))}
    </div>
  );

  const renderBasicInfo = () => (
    <div className="space-y-5">
      {createExamError && (
        <div className="mb-4 p-3 bg-red-50 text-red-700 rounded-md text-sm">{createExamError}</div>
      )}

      {/* 考试名称 */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">考试名称</label>
        <input
          type="text"
          value={examData.title}
          onChange={(e) => setExamData({...examData, title: e.target.value})}
          placeholder="请输入考试名称"
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-primary focus:outline-none"
          required
        />
      </div>

      {/* 关联课程 */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">关联课程</label>
        <select
          value={examData.courseId || ''}
          onChange={(e) => setExamData({...examData, courseId: e.target.value || null})}
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-primary focus:outline-none"
          disabled={loadingCourses}
        >
          <option value="">无关联课程</option>
          {courses.map(course => (
            <option key={course.id} value={course.id}>{course.title}</option>
          ))}
        </select>
        {loadingCourses && <div className="text-sm text-gray-500 mt-1">加载课程中...</div>}
      </div>

      {/* 关联题库 */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">关联题库</label>
        <select
          value={examData.questionBankId || ''}
          onChange={(e) => setExamData({...examData, questionBankId: e.target.value || null})}
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-primary focus:outline-none"
          disabled={loadingQuestionBanks}
        >
          <option value="">无关联题库</option>
          {questionBanks.map(bank => (
            <option key={bank.id} value={bank.id}>
              {bank.name} ({bank.questionStats?.total || 0}题)
            </option>
          ))}
        </select>
        {loadingQuestionBanks && <div className="text-sm text-gray-500 mt-1">加载题库中...</div>}
        {questionBankError && (
          <div className="text-sm text-red-500 mt-1">
            <i className="fas fa-exclamation-circle mr-1"></i>{questionBankError}
            <button onClick={() => fetchQuestionBanks(examData.courseId || undefined)} className="ml-2 text-blue-500 hover:text-blue-700 underline">重试</button>
          </div>
        )}
      </div>

      {/* 考试时长 */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">考试时长（分钟）</label>
        <input
          type="number"
          value={examData.durationMinutes}
          onChange={(e) => setExamData({...examData, durationMinutes: parseInt(e.target.value) || 30})}
          min="5" max="300"
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-primary focus:outline-none"
        />
      </div>

      {/* 允许尝试次数 */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">允许尝试次数</label>
        <input
          type="number"
          value={examData.allowedAttempts}
          onChange={(e) => setExamData({...examData, allowedAttempts: parseInt(e.target.value) || 3})}
          min="1" max="10"
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-primary focus:outline-none"
        />
      </div>

      {/* 及格分数 */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">及格分数</label>
        <input
          type="number"
          value={examData.passingScore}
          onChange={(e) => setExamData({...examData, passingScore: parseFloat(e.target.value) || 60})}
          min="0" max="100"
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-primary focus:outline-none"
        />
      </div>

      {/* 截止日期 */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">截止日期</label>
        <input
          type="datetime-local"
          value={examData.deadline}
          onChange={(e) => setExamData({...examData, deadline: e.target.value})}
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-primary focus:outline-none"
          required
        />
      </div>

      {/* 要求完成课程学习 */}
      {examData.courseId && (
        <div>
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="requireCourseCompletion"
              checked={examData.requireCourseCompletion}
              onChange={(e) => setExamData({...examData, requireCourseCompletion: e.target.checked})}
              className="w-4 h-4 text-primary focus:ring-primary border-gray-300 rounded"
            />
            <label htmlFor="requireCourseCompletion" className="text-sm text-gray-700">要求完成课程学习才能参加考试</label>
          </div>
        </div>
      )}

      {/* 成绩发布方式 */}
      <div className="bg-amber-50 rounded-lg p-4 border border-amber-200">
        <h5 className="text-sm font-bold text-amber-800 mb-3 flex items-center gap-2">
          <i className="fas fa-bell"></i>成绩发布方式
        </h5>
        <div className="space-y-2">
          <label className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all ${
            effectiveScoreReleaseMode === 'immediate'
              ? 'border-amber-300 bg-amber-100/50'
              : 'border-gray-200 bg-white hover:bg-gray-50'
          }`}>
            <input
              type="radio"
              name="scoreReleaseMode"
              value="immediate"
              checked={effectiveScoreReleaseMode === 'immediate'}
              onChange={() => setExamData({...examData, scoreReleaseMode: 'immediate'})}
              disabled={hasShortAnswer}
              className="w-4 h-4 text-primary"
            />
            <div>
              <div className="text-sm font-medium text-gray-800">考试完成后直接发布成绩</div>
              <div className="text-xs text-gray-500">学员提交后即可看到成绩和解析</div>
            </div>
          </label>
          <label className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all ${
            effectiveScoreReleaseMode === 'manual_review'
              ? 'border-amber-300 bg-amber-100/50'
              : 'border-gray-200 bg-white hover:bg-gray-50'
          }`}>
            <input
              type="radio"
              name="scoreReleaseMode"
              value="manual_review"
              checked={effectiveScoreReleaseMode === 'manual_review'}
              onChange={() => setExamData({...examData, scoreReleaseMode: 'manual_review'})}
              disabled={hasShortAnswer}
              className="w-4 h-4 text-primary"
            />
            <div>
              <div className="text-sm font-medium text-gray-800">管理员审核后发布成绩</div>
              <div className="text-xs text-gray-500">管理员审核完成后学员才能查看成绩</div>
            </div>
          </label>
        </div>
        {hasShortAnswer && (
          <div className="mt-2 text-xs text-amber-700 flex items-center gap-1">
            <i className="fas fa-info-circle"></i>
            检测到简答题，已自动锁定为"管理员审核后发布"
          </div>
        )}
      </div>

      <div className="flex justify-end pt-4">
        <button
          onClick={() => {
            if (validateStep1()) setCurrentStep(2);
          }}
          className="px-6 py-2 bg-primary hover:bg-blue-600 text-white rounded-md text-sm font-medium transition-all"
        >
          下一步：配置考卷
        </button>
      </div>
    </div>
  );

  // ===== Manual Upload: PDF + Answer Sheet =====
  const renderManualUpload = () => (
    <div className="space-y-6">
      {/* PDF Upload */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
        <h5 className="text-md font-bold text-gray-800 mb-4 flex items-center gap-2">
          <i className="fas fa-file-pdf text-red-500"></i>上传考卷 PDF
        </h5>

        {!pdfUrl ? (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handlePdfDrop}
            className="border-2 border-dashed border-gray-300 rounded-xl p-8 text-center hover:border-primary hover:bg-gray-50 transition-all cursor-pointer"
          >
            <input
              type="file"
              accept=".pdf"
              onChange={(e) => e.target.files?.[0] && handlePdfUpload(e.target.files[0])}
              className="hidden"
              id="pdf-upload"
            />
            <label htmlFor="pdf-upload" className="cursor-pointer block">
              <i className="fas fa-cloud-upload-alt text-4xl text-gray-400 mb-3"></i>
              <p className="text-gray-600 text-sm mb-1">点击或拖拽上传 PDF 考卷</p>
              <p className="text-gray-400 text-xs">支持 PDF 格式，最大 50MB</p>
            </label>
            {uploadingPdf && (
              <div className="mt-3 text-sm text-primary"><i className="fas fa-circle-notch fa-spin mr-1"></i>上传中...</div>
            )}
            {pdfUploadError && (
              <div className="mt-3 text-sm text-red-500">{pdfUploadError}</div>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-3 p-4 bg-green-50 rounded-lg border border-green-200">
            <i className="fas fa-file-pdf text-red-500 text-2xl"></i>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-800 truncate">已上传考卷</p>
              <a href={pdfUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-500 hover:underline">预览 PDF</a>
            </div>
            <button
              onClick={() => setPdfUrl(null)}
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
            <h5 className="text-md font-bold text-gray-800">答题卡配置</h5>
            <p className="text-sm text-gray-500">共 {answerSheetQuestions.length} 题</p>
          </div>
          <button
            onClick={addAnswerSheetQuestion}
            className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium transition-colors"
          >
            <i className="fas fa-plus mr-1"></i>添加题目
          </button>
        </div>

        {answerSheetQuestions.length === 0 ? (
          <div className="bg-gray-50 rounded-xl border border-dashed border-gray-300 p-12 text-center text-gray-400">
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
                    <span className="w-8 h-8 rounded-lg bg-primary text-white flex items-center justify-center text-sm font-bold">{index + 1}</span>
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

                {/* Question text / label */}
                <input
                  value={q.text}
                  onChange={(e) => updateAnswerSheetQuestion(q.id, 'text', e.target.value)}
                  placeholder={`第 ${index + 1} 题描述（建议对应 PDF 题号，如"第一大题第3小题"）`}
                  className="w-full border border-gray-300 rounded-lg p-2 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-purple-500"
                />

                {/* Score */}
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

                {/* Answer input based on type */}
                {(q.type === 'single_choice' || q.type === 'true_false') && (
                  <div className="space-y-2">
                    {(q.options || []).map((opt: string, optIdx: number) => (
                      <div key={optIdx} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name={`q-${q.id}-answer`}
                          checked={q.correctAnswer === opt}
                          onChange={() => updateAnswerSheetQuestion(q.id, 'correctAnswer', opt)}
                          className="text-purple-500"
                        />
                        <input
                          value={opt}
                          onChange={(e) => {
                            const newOptions = [...(q.options || [])];
                            newOptions[optIdx] = e.target.value;
                            updateAnswerSheetQuestion(q.id, 'options', newOptions);
                          }}
                          className="flex-1 border border-gray-200 rounded-lg p-2 text-sm"
                          placeholder={`选项 ${String.fromCharCode(65 + optIdx)}`}
                        />
                      </div>
                    ))}
                  </div>
                )}

                {q.type === 'multiple_choice' && (
                  <div className="space-y-2">
                    {(q.options || []).map((opt: string, optIdx: number) => {
                      let selectedOpts: string[] = [];
                      try { selectedOpts = JSON.parse(q.correctAnswer || '[]'); } catch {}
                      if (!Array.isArray(selectedOpts)) selectedOpts = [];
                      return (
                        <div key={optIdx} className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={selectedOpts.includes(opt)}
                            onChange={() => {
                              const newSelected = selectedOpts.includes(opt)
                                ? selectedOpts.filter((v: string) => v !== opt)
                                : [...selectedOpts, opt];
                              updateAnswerSheetQuestion(q.id, 'correctAnswer', JSON.stringify(newSelected));
                            }}
                            className="text-purple-500"
                          />
                          <input
                            value={opt}
                            onChange={(e) => {
                              const newOptions = [...(q.options || [])];
                              newOptions[optIdx] = e.target.value;
                              updateAnswerSheetQuestion(q.id, 'options', newOptions);
                            }}
                            className="flex-1 border border-gray-200 rounded-lg p-2 text-sm"
                            placeholder={`选项 ${String.fromCharCode(65 + optIdx)}`}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}

                {q.type === 'fill_in_the_blank_single' && (
                  <input
                    value={q.correctAnswer}
                    onChange={(e) => updateAnswerSheetQuestion(q.id, 'correctAnswer', e.target.value)}
                    placeholder="正确答案"
                    className="w-full border border-gray-300 rounded-lg p-2 text-sm"
                  />
                )}

                {q.type === 'fill_in_the_blank_multi' && (() => {
                  const blankCount = (q.text.match(/____/g) || []).length || 2;
                  let answers: string[] = [];
                  try { answers = JSON.parse(q.correctAnswer || '[]'); } catch {}
                  if (!Array.isArray(answers)) answers = [];
                  return (
                    <div className="space-y-2">
                      {Array.from({ length: blankCount }).map((_, idx) => (
                        <input
                          key={idx}
                          value={answers[idx] || ''}
                          onChange={(e) => {
                            const newAnswers = [...answers];
                            newAnswers[idx] = e.target.value;
                            updateAnswerSheetQuestion(q.id, 'correctAnswer', JSON.stringify(newAnswers));
                          }}
                          placeholder={`第 ${idx + 1} 空答案`}
                          className="w-full border border-gray-300 rounded-lg p-2 text-sm"
                        />
                      ))}
                    </div>
                  );
                })()}

                {q.type === 'short_answer' && (
                  <div className="space-y-2">
                    <textarea
                      value={q.correctAnswer}
                      onChange={(e) => updateAnswerSheetQuestion(q.id, 'correctAnswer', e.target.value)}
                      placeholder="参考答案（供管理员审核时参考）"
                      className="w-full border border-gray-300 rounded-lg p-2 text-sm min-h-[60px] resize-y"
                    />
                    <div className="text-xs text-amber-600 bg-amber-50 rounded px-2 py-1">
                      <i className="fas fa-exclamation-triangle mr-1"></i>
                      简答题需人工判分，已自动锁定成绩审核模式
                    </div>
                  </div>
                )}

                {/* Analysis */}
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
    </div>
  );

  // ===== Online mode: existing question config =====
  const renderOnlineConfig = () => (
    <div className="space-y-5">
      {/* AI 智能出题 */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 mb-6">
        <div className="flex justify-between items-center mb-4">
          <h5 className="text-md font-bold text-gray-800 flex items-center gap-2">
            <i className="fas fa-magic text-purple-500"></i> AI 智能出题
          </h5>
          <button
            onClick={handleGenerateQuestions}
            disabled={isGeneratingQuestions || !examData.courseId}
            className="px-6 py-2 bg-gradient-to-r from-indigo-500 to-purple-500 text-white rounded-lg shadow-md hover:shadow-lg transition-all flex items-center gap-2 text-sm font-medium disabled:opacity-70"
          >
            {isGeneratingQuestions ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="fas fa-bolt"></i>}
            生成题目
          </button>
        </div>
        <div className="grid grid-cols-3 gap-6">
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">单选题数量</label>
            <input type="number" min="0" value={countChoice} onChange={e => setCountChoice(Number(e.target.value))} className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-purple-400" disabled={isGeneratingQuestions} />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">判断题数量</label>
            <input type="number" min="0" value={countTrueFalse} onChange={e => setCountTrueFalse(Number(e.target.value))} className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-purple-400" disabled={isGeneratingQuestions} />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">填空题数量</label>
            <input type="number" min="0" value={countFillInBlank} onChange={e => setCountFillInBlank(Number(e.target.value))} className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-purple-400" disabled={isGeneratingQuestions} />
          </div>
        </div>

        {isGeneratingQuestions && (
          <div className="mt-4">
            <div className="flex justify-between items-center mb-1">
              <span className="text-sm text-gray-500">生成进度</span>
              <span className="text-sm font-medium text-purple-600">{generationProgress}%</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2.5">
              <div className="bg-gradient-to-r from-indigo-500 to-purple-500 h-2.5 rounded-full transition-all duration-300" style={{ width: `${generationProgress}%` }} />
            </div>
            <div className="mt-2 flex justify-center">
              <button onClick={handleCancelGeneration} disabled={isCancelling} className="text-sm text-red-500 hover:text-red-700 transition-colors">
                {isCancelling ? '取消中...' : '取消生成'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 从题库抽取题目 */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 mb-6">
        <div className="flex justify-between items-center mb-4">
          <h5 className="text-md font-bold text-gray-800 flex items-center gap-2">
            <i className="fas fa-book-open text-blue-500"></i> 从题库抽取题目
          </h5>
          <button
            onClick={handleExtractQuestionsFromBank}
            disabled={isExtractingQuestions || !examData.questionBankId}
            className="px-6 py-2 bg-gradient-to-r from-blue-500 to-cyan-500 text-white rounded-lg shadow-md hover:shadow-lg transition-all flex items-center gap-2 text-sm font-medium disabled:opacity-70"
          >
            {isExtractingQuestions ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="fas fa-download"></i>}
            抽取题目
          </button>
        </div>
        <div className="grid grid-cols-3 gap-6">
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">单选题数量</label>
            <input type="number" min="0" value={countExtractChoice} onChange={e => setCountExtractChoice(Number(e.target.value))} className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-blue-400" disabled={isExtractingQuestions} />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">判断题数量</label>
            <input type="number" min="0" value={countExtractTrueFalse} onChange={e => setCountExtractTrueFalse(Number(e.target.value))} className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-blue-400" disabled={isExtractingQuestions} />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">填空题数量</label>
            <input type="number" min="0" value={countExtractFillInBlank} onChange={e => setCountExtractFillInBlank(Number(e.target.value))} className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-blue-400" disabled={isExtractingQuestions} />
          </div>
        </div>

        {isExtractingQuestions && (
          <div className="mt-4">
            <div className="flex justify-between items-center mb-1">
              <span className="text-sm text-gray-500">抽取进度</span>
              <span className="text-sm font-medium text-blue-600">{extractionProgress}%</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2.5">
              <div className="bg-gradient-to-r from-blue-500 to-cyan-500 h-2.5 rounded-full transition-all duration-300" style={{ width: `${extractionProgress}%` }} />
            </div>
            <div className="mt-2 flex justify-center">
              <button onClick={handleCancelExtraction} disabled={isCancellingExtraction} className="text-sm text-red-500 hover:text-red-700 transition-colors">
                {isCancellingExtraction ? '取消中...' : '取消抽取'}
              </button>
            </div>
          </div>
        )}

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
            <p>暂无题目，请点击"AI 智能生成"或手动添加</p>
          </div>
        ) : (
          <div className="space-y-6">
            {examQuestions.map((q: any, index: number) => (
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
                    <div className="flex items-center gap-2 mb-2">
                      <select
                        value={q.type}
                        onChange={(e) => updateQuestion(q.id, 'type', e.target.value)}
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

                    <input
                      value={q.text}
                      onChange={(e) => updateQuestion(q.id, 'text', e.target.value)}
                      placeholder={q.type === 'fill_in_the_blank_single' || q.type === 'fill_in_the_blank_multi' ? "请输入题目，使用四个下划线 ____ 代表填空位置" : "请输入题目内容..."}
                      className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                    />

                    {(q.type === 'single_choice' || q.type === 'true_false') && (q.options || []).map((opt: any, optIndex: number) => (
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
                              const newOptions = [...(q.options || [])];
                              newOptions[optIndex] = e.target.value;
                              updateQuestion(q.id, 'options', newOptions);
                            }}
                            className="w-full border border-gray-200 rounded-lg p-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                            placeholder={`选项 ${optIndex + 1}`}
                          />
                        </div>
                      </div>
                    ))}

                    {q.type === 'multiple_choice' && (q.options || []).map((opt: any, optIndex: number) => {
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
                                  ? selectedOpts.filter((v: string) => v !== opt)
                                  : [...selectedOpts, opt];
                                updateQuestion(q.id, 'correctAnswer', JSON.stringify(newSelected));
                              }}
                              className="text-purple-500 focus:ring-purple-500"
                            />
                            <input
                              value={opt}
                              onChange={(e) => {
                                const newOptions = [...(q.options || [])];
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

                    {q.type === 'fill_in_the_blank_multi' && (() => {
                      const blankCount = (q.text.match(/____/g) || []).length || 2;
                      let answers: string[] = [];
                      try { answers = JSON.parse(q.correctAnswer || '[]'); } catch {}
                      if (!Array.isArray(answers)) answers = [];
                      return (
                        <div className="space-y-2">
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
                              className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 mb-1"
                            />
                          ))}
                        </div>
                      );
                    })()}

                    <div className="mt-4">
                      <label className="block text-xs font-medium text-gray-700 mb-1">解析</label>
                      <textarea
                        value={q.analysis || ''}
                        onChange={(e) => updateQuestion(q.id, 'analysis', e.target.value)}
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
  );

  // ===== Step 2: Exam Paper Configuration =====
  const renderStep2 = () => (
    <div className="space-y-6">
      {/* Exam Paper Type Selection */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
        <h5 className="text-md font-bold text-gray-800 mb-4">选择出题方式</h5>
        <div className="grid grid-cols-2 gap-4">
          <button
            onClick={() => setExamPaperType('online')}
            className={`p-5 rounded-xl border-2 text-left transition-all ${
              examPaperType === 'online'
                ? 'border-primary bg-primary/5'
                : 'border-gray-200 hover:border-gray-300'
            }`}
          >
            <div className="flex items-center gap-3 mb-2">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                examPaperType === 'online' ? 'bg-primary text-white' : 'bg-gray-100 text-gray-500'
              }`}>
                <i className="fas fa-laptop"></i>
              </div>
              <div className="font-bold text-gray-800">在线配置考卷</div>
            </div>
            <p className="text-sm text-gray-500">使用 AI 智能生成、题库抽取或手动添加题目</p>
          </button>

          <button
            onClick={() => setExamPaperType('manual_upload')}
            className={`p-5 rounded-xl border-2 text-left transition-all ${
              examPaperType === 'manual_upload'
                ? 'border-primary bg-primary/5'
                : 'border-gray-200 hover:border-gray-300'
            }`}
          >
            <div className="flex items-center gap-3 mb-2">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                examPaperType === 'manual_upload' ? 'bg-primary text-white' : 'bg-gray-100 text-gray-500'
              }`}>
                <i className="fas fa-file-upload"></i>
              </div>
              <div className="font-bold text-gray-800">手动上传考卷</div>
            </div>
            <p className="text-sm text-gray-500">上传 PDF 考卷并配置答题卡</p>
          </button>
        </div>
      </div>

      {/* Render based on selected mode */}
      {examPaperType === 'online' ? renderOnlineConfig() : renderManualUpload()}

      <div className="flex justify-between pt-6">
        <button
          onClick={() => setCurrentStep(1)}
          className="px-6 py-2 border border-gray-300 text-gray-700 rounded-md text-sm font-medium hover:bg-gray-50 transition-all"
        >
          上一步
        </button>
        <button
          onClick={() => handleSaveExam('save')}
          disabled={creatingExam}
          className={`px-6 py-2 rounded-md text-white text-sm font-medium transition-all ${
            creatingExam ? 'bg-gray-400 cursor-not-allowed' : 'bg-primary hover:bg-blue-600'
          }`}
        >
          {creatingExam ? '保存中...' : '保存考试'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      {renderStepIndicator()}
      {currentStep === 1 ? renderBasicInfo() : renderStep2()}
    </div>
  );
};

export default TaskExamCreation;
