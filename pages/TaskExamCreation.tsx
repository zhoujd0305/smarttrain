import React, { useState, useEffect } from 'react';
import { Course, Exam } from '../types';
import { courseApi, examApi, questionBankApi } from '../services/apiService';

interface TaskExamCreationProps {
  onSave: (exam: Exam, action: 'save' | 'publish') => Promise<void>;
  initialData?: Exam | null;
  taskStatus: string;
}

const TaskExamCreation: React.FC<TaskExamCreationProps> = ({
  onSave,
  initialData,
  taskStatus
}) => {
  // 状态管理
  const [examData, setExamData] = useState({
    title: initialData?.title || '',
    courseId: initialData?.courseId || null as string | null,
    questionBankId: initialData?.questionBankId || null as string | null,
    durationMinutes: initialData?.durationMinutes || 30,
    allowedAttempts: initialData?.allowedAttempts || 3,
    passingScore: initialData?.passingScore || 60,
    deadline: initialData?.deadline ? new Date(initialData.deadline).toISOString().slice(0, 16) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16),
    requireCourseCompletion: initialData?.requireCourseCompletion || false,
    questions: initialData?.questions || []
  });
  
  const [examQuestions, setExamQuestions] = useState(initialData?.questions || []);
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
  const [currentExamId, setCurrentExamId] = useState<string | null>(null);
  const [createExamError, setCreateExamError] = useState<string | null>(null);
  const [creatingExam, setCreatingExam] = useState(false);
  const [analysisExpandedState, setAnalysisExpandedState] = useState<Record<string, boolean>>({});
  
  // 真实数据状态
  const [courses, setCourses] = useState<Course[]>([]);
  const [questionBanks, setQuestionBanks] = useState<any[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(false);
  const [loadingQuestionBanks, setLoadingQuestionBanks] = useState(false);
  const [questionBankError, setQuestionBankError] = useState<string | null>(null);
  
  // 加载课程列表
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
  
  // 加载题库列表
  const fetchQuestionBanks = async (courseId?: string) => {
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
  };
  
  // 初始加载所有题库
  useEffect(() => {
    fetchQuestionBanks();
  }, []);
  
  // 当关联课程变化时，更新可选择的题库
  useEffect(() => {
    if (examData.courseId) {
      fetchQuestionBanks(examData.courseId);
    } else {
      // 如果没有选择课程，显示所有可用题库
      fetchQuestionBanks();
    }
  }, [examData.courseId]);
  
  // 添加空题目
  const addEmptyQuestion = () => {
    setExamQuestions([...examQuestions, {
      id: Date.now().toString(),
      text: '',
      type: 'single_choice',
      options: ['', '', '', ''],
      correctAnswer: ''
    }]);
  };
  
  // 更新题目
  const updateQuestion = (id: string, field: string, value: any) => {
    setExamQuestions(examQuestions.map(q => {
      if (q.id !== id) return q;
      return { ...q, [field]: value };
    }));
  };
  
  // 移除题目
  const removeQuestion = (id: string) => {
    setExamQuestions(examQuestions.filter(q => q.id !== id));
  };
  
  // 生成题目
  const handleGenerateQuestions = async () => {
    setIsGeneratingQuestions(true);
    setGenerationProgress(0);
    
    // 模拟进度
    const progressInterval = setInterval(() => {
      setGenerationProgress(prev => {
        if (prev >= 90) return prev;
        return prev + Math.floor(Math.random() * 10) + 5;
      });
    }, 500);
    
    try {
      // 调用真实API生成题目
      const result = await examApi.generateExam({
        courseId: examData.courseId,
        countChoice,
        countTrueFalse,
        countFillInBlank
      });
      
      clearInterval(progressInterval);
      setGenerationProgress(100);
      
      if (result.questions && Array.isArray(result.questions)) {
        // 确保每个题目都有唯一id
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
  
  // 取消生成
  const handleCancelGeneration = () => {
    setIsCancelling(true);
    setTimeout(() => {
      setIsGeneratingQuestions(false);
      setGenerationProgress(0);
      setIsCancelling(false);
    }, 500);
  };
  
  // 从题库抽取题目
  const handleExtractQuestionsFromBank = async () => {
    if (!examData.questionBankId) return;
    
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
      const result = await questionBankApi.extractQuestionsFromBank(examData.questionBankId, {
        countSingle: countExtractChoice,
        countJudgment: countExtractTrueFalse,
        countFill: countExtractFillInBlank
      });
      
      clearInterval(progressInterval);
      setExtractionProgress(100);
      
      if (result.questions && Array.isArray(result.questions) && result.questions.length > 0) {
        // 确保每个题目都有唯一id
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
  
  // 取消抽取
  const handleCancelExtraction = () => {
    setIsCancellingExtraction(true);
    setTimeout(() => {
      setIsExtractingQuestions(false);
      setExtractionProgress(0);
      setIsCancellingExtraction(false);
    }, 500);
  };
  
  // 保存考试
  const handleSaveExam = async (action: 'save' | 'publish') => {
    if (!examData.title || !examData.deadline) {
      alert('请填写考试名称和截止日期');
      return;
    }
    
    setCreatingExam(true);
    setCreateExamError(null);
    
    try {
      // 创建或更新考试对象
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
        totalQuestions: examQuestions.length,
        questions: examQuestions,
        status: 'draft'
      };
      
      // 调用父组件的保存函数
      await onSave(finalExamData, 'save');
    } catch (error: any) {
      console.error('Failed to save exam:', error);
      setCreateExamError('保存考试失败，请稍后重试');
    } finally {
      setCreatingExam(false);
    }
  };
  
  return (
    <div className="space-y-5">
      {createExamError && (
        <div className="mb-4 p-3 bg-red-50 text-red-700 rounded-md text-sm">
          {createExamError}
        </div>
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
            <option key={course.id} value={course.id}>
              {course.title}
            </option>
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
            <i className="fas fa-exclamation-circle mr-1"></i>
            {questionBankError}
            <button 
              onClick={() => fetchQuestionBanks(examData.courseId || undefined)}
              className="ml-2 text-blue-500 hover:text-blue-700 underline"
            >
              重试
            </button>
          </div>
        )}
        {questionBanks.length === 0 && !loadingQuestionBanks && examData.courseId && (
          <div className="text-sm text-orange-500 mt-1">
            <i className="fas fa-exclamation-triangle mr-1"></i>
            该课程暂无题库，请先在题库管理中创建或选择其他课程
          </div>
        )}
        {questionBanks.length === 0 && !loadingQuestionBanks && !examData.courseId && (
          <div className="text-sm text-gray-400 mt-1">请先选择关联课程以加载题库</div>
        )}
      </div>
      
      {/* 考试时长 */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">考试时长（分钟）</label>
        <input 
          type="number" 
          value={examData.durationMinutes}
          onChange={(e) => setExamData({...examData, durationMinutes: parseInt(e.target.value) || 30})}
          min="5"
          max="300"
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
          min="1"
          max="10"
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
          min="0"
          max="100"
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
            <label htmlFor="requireCourseCompletion" className="text-sm text-gray-700">
              要求完成课程学习才能参加考试
            </label>
          </div>
        </div>
      )}
      
      {/* 考试题目配置 */}
      <div className="mt-6">
        <h4 className="text-md font-semibold text-gray-800 mb-4">考试题目配置</h4>
        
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
             
             {/* 生成进度 */}
             {isGeneratingQuestions && (
               <div className="mt-4">
                 <div className="flex justify-between items-center mb-1">
                   <span className="text-sm text-gray-500">生成进度</span>
                   <span className="text-sm font-medium text-purple-600">{generationProgress}%</span>
                 </div>
                 <div className="w-full bg-gray-200 rounded-full h-2.5">
                   <div className="bg-gradient-to-r from-indigo-500 to-purple-500 h-2.5 rounded-full transition-all duration-300" style={{ width: `${generationProgress}%` }}></div>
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
                     disabled={isCancellingExtraction}
                     className="text-sm text-red-500 hover:text-red-700 transition-colors"
                   >
                     {isCancellingExtraction ? '取消中...' : '取消抽取'}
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
                                    {/* 题目类型选择 */}
                                    <div className="flex items-center gap-2 mb-2">
                                        <select 
                                            value={q.type}
                                            onChange={(e) => updateQuestion(q.id, 'type', e.target.value)}
                                            className="text-xs bg-white border border-gray-300 rounded px-2 py-1 text-gray-600 outline-none"
                                        >
                                            <option value="single_choice">单选题</option>
                                            <option value="true_false">判断题</option>
                                            <option value="fill_in_the_blank">填空题</option>
                                        </select>
                                        <span className="text-xs text-red-400 ml-2">* 请务必设置正确答案</span>
                                    </div>

                                    {/* 题目内容 */}
                                    <input 
                                        value={q.text} 
                                        onChange={(e) => updateQuestion(q.id, 'text', e.target.value)}
                                        placeholder={q.type === 'fill_in_the_blank' ? "请输入题目，使用四个下划线 ____ 代表填空位置" : "请输入题目内容..."}
                                        className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                                    />

                                    {/* 选项（单选题和判断题） */}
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

                                    {/* 填空题答案 */}
                                    {q.type === 'fill_in_the_blank' && (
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
                                    
                                    {/* 解析 */}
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
        
        <div className="flex justify-end gap-3 pt-6">
          <button 
            onClick={() => handleSaveExam('save')}
            disabled={creatingExam}
            className={`px-6 py-2 rounded-md text-white text-sm font-medium transition-all ${creatingExam ? 'bg-gray-400 cursor-not-allowed' : 'bg-primary hover:bg-blue-600'}`}
          >
            {creatingExam ? '保存中...' : '保存任务信息'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default TaskExamCreation;