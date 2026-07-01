

import React, { useState, useRef, useEffect } from 'react';
import { Course, Exam, Question } from '../types';
import { generateExamQuestions } from '../services/deepseekService';
import { fileApi } from '../services/apiService';
import { useAuth } from '../src/context/AuthContext';
import { useNotification } from '../src/context/NotificationContext';
import { countBlanks } from '../src/utils/questionTypeMapping';

interface VideoCreationProps {
    onSave: (course: Course, exam?: Exam | null) => void;
    initialData?: Course;
    initialExam?: Exam;
}

const VideoCreation: React.FC<VideoCreationProps> = ({ onSave, initialData, initialExam }) => {
  // Steps: 'upload' -> 'basic' -> 'details' -> 'success'
  // upload: 上传文件
  // basic: 填写课程名称
  // details: 填写课程基本信息
  // success: 成功页面
  const [currentStep, setCurrentStep] = useState<'upload' | 'basic' | 'details' | 'success'>('upload');
  
  // Auth
  const { user: currentUser, isAuthenticated } = useAuth();
  // Notification hook
  const { showNotification } = useNotification();
  
  // File State - Support multiple files (max 10)
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [fileType, setFileType] = useState<'video' | 'document'>('document');
  const [fileIds, setFileIds] = useState<string[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [ksFolderId, setKsFolderId] = useState<string>('');

  // Course Form State
  const [courseTitle, setCourseTitle] = useState('');
  const [department, setDepartment] = useState('财务部');
  // New: Target departments (for department-based visibility)
  const [targetDepartments, setTargetDepartments] = useState<string[]>([]);
  const [description, setDescription] = useState('');

  // 部门列表常量
  const ALL_DEPARTMENTS = ['财务部', '场地运营部', '多元化经营部', '副总经理室', '人事行政部', '市场部', '文娱商务活动部', '舞台技术部', '香港', '雅辰-总经理室', '演艺节目部', '业务发展及合约部', '资产管理部', '资产管理部-工程', '总经理室'];
  const [author, setAuthor] = useState(''); // Default will be set from currentUser
  const [duration, setDuration] = useState<number>(15);
  const [durationError, setDurationError] = useState<string>('');
  const [durationTouched, setDurationTouched] = useState<boolean>(false);
  // 下载控制和到期时间 - 默认为不可下载
  const [isDownloadable, setIsDownloadable] = useState<boolean>(false);
  const [expiryDate, setExpiryDate] = useState<string>('');

  // Exam State
  const [includeExam, setIncludeExam] = useState(false); // Always false, exam feature is disabled
  const [questions, setQuestions] = useState<Question[]>([]);
  const [isGeneratingExam, setIsGeneratingExam] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [isCancelling, setIsCancelling] = useState(false);
  
  // Exam Generation Counts
  const [countChoice, setCountChoice] = useState(3);
  const [countMultipleChoice, setCountMultipleChoice] = useState(0);
  const [countTrueFalse, setCountTrueFalse] = useState(1);
  const [countFillInBlankSingle, setCountFillInBlankSingle] = useState(1);
  const [countFillInBlankMulti, setCountFillInBlankMulti] = useState(0);
  
  // New Exam Configuration State
  const [examDuration, setExamDuration] = useState<number>(15); // Default 15 mins
  const [examAttempts, setExamAttempts] = useState<number>(1); // Default 1 attempt
  const [examDeadline, setExamDeadline] = useState<string>(''); // YYYY-MM-DD
  const [examPassingScore, setExamPassingScore] = useState<number>(60); // Default 60%
  const [requireCourseCompletion, setRequireCourseCompletion] = useState<boolean>(false); // Default to false

  // UI State
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedBytes, setUploadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [resultStatus, setResultStatus] = useState<'published' | 'draft' | 'processing' | 'pending_approval'>('published');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadAbortController = useRef<AbortController | null>(null);

  // Set default author and department from current user when component mounts
  useEffect(() => {
    if (currentUser && !initialData) {
      setAuthor(currentUser.name || '管理员');
      setDepartment(currentUser.department);
    }
  }, [currentUser, initialData]);

  // Load Initial Data (for Editing Drafts)
  useEffect(() => {
    if (initialData) {
        setCourseTitle(initialData.title);
        setDepartment(initialData.department || '财务部');
        setDescription(initialData.description || '');
        setAuthor(initialData.author);
        setDuration(Number(initialData.duration));
        setFileType(initialData.type);
        
        // Flag to check if course has resources
        let hasResources = false;
        
        // Set initial files if available (for edit mode)
        if (initialData.files && initialData.files.length > 0) {
            // Mock existing files
            const mockFiles = initialData.files.map(file => ({ name: file.originalName } as File));
            setUploadedFiles(mockFiles);
            setFileIds(initialData.files.map(file => file.id));
            setPreviewUrls(initialData.files.map(file => file.url));
            hasResources = true;
        } else if (initialData.fileId && initialData.resourceUrl) {
            // Handle old single file format
            setFileIds([initialData.fileId]);
            setPreviewUrls([initialData.resourceUrl]);
            setUploadedFiles([{ name: 'Existing File' } as File]);
            hasResources = true;
        }
        
        // 加载下载控制和到期时间
        if (initialData.expiryDate) {
            const date = new Date(initialData.expiryDate);
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, '0');
            const day = String(date.getDate()).padStart(2, '0');
            const hours = String(date.getHours()).padStart(2, '0');
            const minutes = String(date.getMinutes()).padStart(2, '0');
            setExpiryDate(`${year}-${month}-${day}T${hours}:${minutes}`);
        }
        // 如果文件存在，加载isDownloadable状态
        if (initialData.file) {
            setIsDownloadable(initialData.file.isDownloadable);
        }
        // 加载面向部门
        if (initialData.targetDepartments || initialData.target_departments) {
            setTargetDepartments(initialData.targetDepartments || initialData.target_departments || []);
        } else {
            setTargetDepartments([]);
        }
        
        // Set initial step based on whether course has resources
        // If no resources, start with upload step
        // If has resources, start with details step
        setCurrentStep(hasResources ? 'details' : 'upload');
    }
    
    // Load exam data if available
    if (initialExam) {
            setIncludeExam(true);
            if (initialExam.questions) {
                setQuestions(initialExam.questions);
            }
            setExamDuration(initialExam.durationMinutes || 15);
            setExamAttempts(initialExam.allowedAttempts || 1);
            // Ensure deadline has time component
            if (initialExam.deadline) {
                // If deadline is just date (YYYY-MM-DD), add time
                if (initialExam.deadline.length === 10) {
                    setExamDeadline(initialExam.deadline + 'T23:59');
                } else {
                    // Convert ISO string to local time first
                    const date = new Date(initialExam.deadline);
                    const year = date.getFullYear();
                    const month = String(date.getMonth() + 1).padStart(2, '0');
                    const day = String(date.getDate()).padStart(2, '0');
                    const hours = String(date.getHours()).padStart(2, '0');
                    const minutes = String(date.getMinutes()).padStart(2, '0');
                    setExamDeadline(`${year}-${month}-${day}T${hours}:${minutes}`); // Format: YYYY-MM-DDTHH:mm
                }
            } else {
                setExamDeadline('');
            }
            setExamPassingScore(initialExam.passingScore || 60);
            setRequireCourseCompletion(initialExam.requireCourseCompletion || false);
        } else {
            setIncludeExam(false);
            setQuestions([]);
            // Set default deadline to 1 month from now with time component
            const nextMonth = new Date();
            nextMonth.setMonth(nextMonth.getMonth() + 1);
            nextMonth.setHours(23, 59, 59, 0); // Set to end of day
            const year = nextMonth.getFullYear();
            const month = String(nextMonth.getMonth() + 1).padStart(2, '0');
            const day = String(nextMonth.getDate()).padStart(2, '0');
            const hours = String(nextMonth.getHours()).padStart(2, '0');
            const minutes = String(nextMonth.getMinutes()).padStart(2, '0');
            setExamDeadline(`${year}-${month}-${day}T${hours}:${minutes}`); // Format: YYYY-MM-DDTHH:mm
            setExamPassingScore(60);
        }
  }, [initialData, initialExam]);

  // 1. Handle File Selection (Multiple Files)
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const newFiles = Array.from(files);
      // Limit to 10 files total
      const combinedFiles = [...selectedFiles, ...newFiles].slice(0, 10);
      setSelectedFiles(combinedFiles);
    }
  };

  // Remove selected file
  const removeSelectedFile = (index: number) => {
    const newFiles = [...selectedFiles];
    newFiles.splice(index, 1);
    setSelectedFiles(newFiles);
  };

  // Remove uploaded file
  const removeUploadedFile = (index: number) => {
    const newFiles = [...uploadedFiles];
    const newFileIds = [...fileIds];
    const newPreviewUrls = [...previewUrls];
    newFiles.splice(index, 1);
    newFileIds.splice(index, 1);
    newPreviewUrls.splice(index, 1);
    setUploadedFiles(newFiles);
    setFileIds(newFileIds);
    setPreviewUrls(newPreviewUrls);
  };

  // Upload all selected files
  const uploadSelectedFiles = async () => {
    if (selectedFiles.length === 0) {
      showNotification('请先选择要上传的文件', 'warning');
      return;
    }

    if (!courseTitle) {
      showNotification('请先填写课程名称', 'warning');
      return;
    }

    // Check if user is authenticated
    if (!isAuthenticated) {
      showNotification('请先登录后再上传文件', 'error');
      return;
    }
    
    setIsUploading(true);
    setUploadProgress(0);
    setUploadedBytes(0);
    
    // Calculate total size for progress tracking
    const totalSize = selectedFiles.reduce((sum, file) => sum + file.size, 0);
    setTotalBytes(totalSize);
    
    // Create AbortController for cancellation
    uploadAbortController.current = new AbortController();
    
    try {
      // 调用批量上传API，传入课程名称和父文件夹ID
      const uploadResult = await fileApi.uploadMultipleFiles(
        selectedFiles, 
        '0', // 临时courseId，新创建的课程会自动生成UUID
        courseTitle, // 课程名称，用于创建KS子文件夹
        '019ce501-95ac-72af-a7f1-5f5f686e5c51', // 父文件夹ID：培训课程
        (progress, uploaded, total) => {
          // 更新整体进度
          const overallProgress = Math.round((uploaded / total) * 100);
          setUploadProgress(overallProgress);
          setUploadedBytes(uploaded);
        }
      );
      
      // 设置最终进度为100%
      setUploadProgress(100);
      setUploadedBytes(totalSize);
      
      // Update state with uploaded files and KS folder ID
      setUploadedFiles(prev => [...prev, ...selectedFiles]);
      setFileIds(prev => [...prev, ...uploadResult.fileIds]);
      setPreviewUrls(prev => [...prev, ...uploadResult.fileUrls]);
      setSelectedFiles([]);
      
      // Save the KS folder ID returned from the server
      if (uploadResult.ksFolderId) {
        setKsFolderId(uploadResult.ksFolderId);
        console.log(`KS folder ID saved: ${uploadResult.ksFolderId}`);
      }
      
      // Determine type based on first file
      if (uploadResult.fileIds.length > 0 && selectedFiles.length > 0) {
        const firstFile = selectedFiles[0];
        const isVideo = firstFile.type.startsWith('video') || firstFile.name.endsWith('.mp4');
        setFileType(isVideo ? 'video' : 'document');
      }
      
      setIsUploading(false);
      setCurrentStep('details'); // Move to details step after upload
      showNotification(`成功上传 ${selectedFiles.length} 个文件`, 'success');
    } catch (error: any) {
      console.error('File upload failed:', error);
      setIsUploading(false);
      showNotification(error.message || '文件上传失败', 'error');
    } finally {
      // Clear AbortController
      uploadAbortController.current = null;
    }
  };

  // 2. Exam Logic
  const handleGenerateQuestions = async () => {
    if (!courseTitle) return;
    setIsGeneratingExam(true);
    setGenerationProgress(0);
    setIsCancelling(false);
    
    // Create AbortController for cancellation support
    const abortController = new AbortController();
    
    try {
      // Simulate progress updates
      const progressInterval = setInterval(() => {
        setGenerationProgress(prev => {
          if (prev >= 90) return prev; // Don't reach 100% until done
          return prev + Math.floor(Math.random() * 10) + 5;
        });
      }, 500);
      
      // Call AI Service with counts and abort signal
      const aiQuestions = await generateExamQuestions(courseTitle, {
        choice: countChoice,
        multipleChoice: countMultipleChoice,
        trueFalse: countTrueFalse,
        fillInBlankSingle: countFillInBlankSingle,
        fillInBlankMulti: countFillInBlankMulti
      }, abortController.signal);
      
      // Clear progress interval
      clearInterval(progressInterval);
      setGenerationProgress(100);
      
      // Map AI response to our Question structure
      const formattedQuestions: Question[] = aiQuestions.map((q: any, idx: number) => ({
          id: Date.now() + idx.toString(),
          text: q.text,
          type: q.type || 'single_choice',
          options: q.options || [],
          correctAnswer: q.correctAnswer
      }));
      
      setQuestions(formattedQuestions);
      setIsGeneratingExam(false);
    } catch (error) {
      if (error.name === 'AbortError') {
        console.log('Exam generation cancelled by user');
      } else {
        console.error('Failed to generate questions:', error);
      }
      setIsGeneratingExam(false);
    }
  };
  
  const handleCancelGeneration = () => {
    setIsCancelling(true);
    // Here we would normally call abortController.abort() to cancel the actual AI request
    // Since we're using a mock service, we'll just simulate cancellation
    setTimeout(() => {
      setIsGeneratingExam(false);
      setGenerationProgress(0);
      setIsCancelling(false);
    }, 500);
  };

  const addEmptyQuestion = () => {
      setQuestions([...questions, {
          id: Date.now().toString(),
          text: '',
          type: 'single_choice',
          options: ['', '', '', ''],
          correctAnswer: ''
      }]);
  };

  const getBlankCount = (text: string): number => {
      return (text.match(/____/g) || []).length || 2;
  };

  const updateQuestion = (id: string, field: keyof Question, value: any) => {
      setQuestions(questions.map(q => {
          if (q.id !== id) return q;

          const updatedQ = { ...q, [field]: value };

          // Reset options if type changes
          if (field === 'type') {
              if (value === 'true_false') {
                  updatedQ.options = ['正确', '错误'];
                  updatedQ.correctAnswer = '正确';
              } else if (value === 'fill_in_the_blank_single') {
                  updatedQ.options = [];
                  updatedQ.correctAnswer = '';
              } else if (value === 'fill_in_the_blank_multi') {
                  updatedQ.options = [];
                  updatedQ.correctAnswer = '[]';
              } else if (value === 'multiple_choice') {
                  updatedQ.options = ['', '', '', ''];
                  updatedQ.correctAnswer = '[]';
              } else {
                  updatedQ.options = ['', '', '', ''];
                  updatedQ.correctAnswer = '';
              }
          }
          return updatedQ;
      }));
  };

  const updateOption = (qId: string, optIndex: number, val: string) => {
      setQuestions(questions.map(q => {
          if (q.id !== qId) return q;
          const newOpts = [...q.options];
          newOpts[optIndex] = val;
          if (q.correctAnswer === q.options[optIndex]) {
             return { ...q, options: newOpts, correctAnswer: val };
          }
          return { ...q, options: newOpts };
      }));
  };
  
  const removeQuestion = (id: string) => {
      setQuestions(questions.filter(q => q.id !== id));
  };

  // Validate duration
  const validateDuration = (value: number): boolean => {
    if (value < 2) {
      setDurationError('要求学习时长不能少于2分钟');
      return false;
    }
    setDurationError('');
    return true;
  };

  // 3. Finalize (Publish or Draft)
  const handleFinalize = async (status: 'published' | 'draft' | 'processing' | 'pending_approval') => {
    // Only check for resources if publishing or submitting for approval
    // Allow saving draft without resources
    if ((status === 'published' || status === 'processing') && uploadedFiles.length === 0 && fileIds.length === 0) {
      showNotification('请先上传课程资源文件', 'error');
      return;
    }

    // Validate duration before publishing
    if (status === 'published' || status === 'processing') {
      setDurationTouched(true);
      if (!validateDuration(duration)) {
        showNotification('要求学习时长不能少于2分钟，请修改后再发布', 'error');
        return;
      }
    }

    // Exam validation is skipped since exam feature is disabled

    setIsProcessing(true);
    setResultStatus(status);

    try {
        // For new courses, don't set id - let backend generate UUID
        // For existing courses, use the initialData.id
        const currentDate = new Date().toISOString();
        
        // Use default thumbnail - use default course image
        const defaultThumbnailUrl = '/default-course.png';
        
        const newCourse: Course = {
            id: initialData?.id || '', // Empty string for new courses
            title: courseTitle,
            thumbnail: initialData?.thumbnail || defaultThumbnailUrl, // Use existing thumbnail or default
            duration: duration,
            author: author,
            status: status,
            description: description || '暂无简介',
            resourceUrl: previewUrls[0] || '', // Use first file as main resource URL for backward compatibility
            type: fileType,
            fileId: fileIds[0] || initialData?.fileId || '', // Use first fileId for backward compatibility
            department: department,
            target_departments: targetDepartments.length > 0 ? targetDepartments : [], // Empty array means general access
            targetDepartments: targetDepartments.length > 0 ? targetDepartments : [], // For frontend compatibility
            expiryDate: expiryDate ? new Date(expiryDate).toISOString() : null,
            createdAt: initialData?.createdAt || currentDate,
            updatedAt: initialData?.updatedAt || currentDate,
            ksFolderId: ksFolderId // Include the KS folder ID that was created during file upload
        };
        
        // Prepare additional data to send to onSave
        const courseData = {
            ...newCourse,
            isDownloadable: isDownloadable,
            fileIds: fileIds.length > 0 ? fileIds : initialData?.fileId ? [initialData.fileId] : [] // Pass all fileIds as array
        };

        let newExam: Exam | null | undefined = undefined;

        if (includeExam) {
                // Create or Update Exam
                // For new exams, use a temporary ID that will be replaced by backend
                // We'll use the initialData.id if editing, otherwise a temporary string
                const tempCourseId = initialData?.id || 'temp-course-id';
                
                newExam = {
                    id: initialExam?.id || '', // Empty string for new exams, let backend generate UUID
                    courseId: initialData?.id || '', // Empty string for new courses, will be set in App.tsx
                    title: `${courseTitle} - 结课测试`,
                    totalQuestions: questions.length,
                    status: status === 'draft' ? 'draft' : 'pending',
                    
                    // Configuration fields
                    durationMinutes: examDuration,
                    allowedAttempts: examAttempts,
                    deadline: examDeadline,
                    passingScore: examPassingScore,
                    attemptsUsed: initialExam?.attemptsUsed || 0,
                    requireCourseCompletion: requireCourseCompletion,
                    
                    questions: questions
                };
            } else if (!includeExam && initialExam) {
            // Signal to delete existing exam if user unchecked it
            newExam = null;
        }

        // Pass to parent - wait for it to complete
        await onSave(courseData, newExam);

        setIsProcessing(false);
        setCurrentStep('success');
    } catch (error) {
        console.error('Failed to save course:', error);
        setIsProcessing(false);
        // You might want to show an error message to the user here
    }
  };

  // 4. Reset
  const handleReset = () => {
      setUploadedFiles([]);
      setSelectedFiles([]);
      setFileIds([]);
      setPreviewUrls([]);
      setCourseTitle('');
      setDescription('');
      setIncludeExam(false);
      setQuestions([]);
      setCurrentStep('upload');
  };

  // --- Render: Success Step ---
  if (currentStep === 'success') {
    return (
      <div className="flex flex-col h-full animate-fade-in items-center justify-center p-6">
          <div className="bg-white p-12 rounded-2xl shadow-lg border border-gray-100 text-center max-w-lg w-full">
              <div className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6 shadow-sm animate-bounce-short ${
                  resultStatus === 'published' ? 'bg-green-50 text-green-500' : 'bg-gray-100 text-gray-500'
              }`}>
                  <i className={`fas ${resultStatus === 'published' ? 'fa-check' : 'fa-save'} text-4xl`}></i>
              </div>
              
              <h2 className="text-2xl font-bold text-gray-800 mb-3">
                  {resultStatus === 'published' ? '发布成功!' : '草稿已保存'}
              </h2>
              
              <p className="text-gray-500 mb-8 leading-relaxed">
                  <span className="font-bold text-gray-800">"{courseTitle}"</span> 
                  {resultStatus === 'published' ? (
                      <>
                        已上架。<br/>
                        学员现在可以直接在线学习。
                      </>
                  ) : (
                      <>
                        <br/>已保存至管理中心。<br/>
                        您随时可以前往管理中心继续编辑并发布。
                      </>
                  )}
              </p>
              
              <button 
                  onClick={handleReset}
                  className="w-full py-3.5 bg-gray-50 hover:bg-white text-gray-700 hover:text-primary border border-gray-200 hover:border-primary/30 rounded-xl font-medium transition-all shadow-sm hover:shadow-md flex items-center justify-center gap-2 group"
              >
                  <i className="fas fa-plus text-sm"></i> 继续发布新课程
              </button>
          </div>
      </div>
    );
  }

  // 格式化字节数
  const formatBytes = (bytes: number, decimals: number = 2) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  // --- Render: Upload Step ---
  if (currentStep === 'upload') {
      return (
        <div className="flex flex-col h-full animate-fade-in max-w-5xl mx-auto py-10">
           <div className="mb-8 text-center">
              <h1 className="text-3xl font-bold text-gray-800">课程资源发布</h1>
              <p className="text-gray-500 mt-2">支持视频、PPT、PDF等多种格式，上传即发布，快速构建企业知识库</p>
           </div>

           <div className="flex-1 flex flex-col items-center justify-center">
              <div 
                className="w-full max-w-2xl bg-white rounded-3xl border-2 border-dashed border-gray-300 hover:border-primary/50 transition-all p-16 flex flex-col items-center justify-center cursor-pointer group hover:bg-blue-50/10 shadow-sm"
                onClick={() => !isUploading && fileInputRef.current?.click()}
              >
                 <input 
                    type="file" 
                    ref={fileInputRef} 
                    className="hidden" 
                    accept=".mp4,.mov,.pdf,.ppt,.pptx,.docx"
                    multiple
                    onChange={handleFileChange}
                 />

                 {isUploading ? (
                    <div className="w-full space-y-6">
                       <div className="text-center">
                           <div className="w-20 h-20 border-4 border-blue-100 border-t-primary rounded-full animate-spin mb-6 mx-auto"></div>
                           <h3 className="text-xl font-bold text-gray-800">正在上传资源...</h3>
                           <p className="text-gray-500 mt-1">{formatBytes(totalBytes)} 文件</p>
                       </div>
                       
                       {/* 进度条 */}
                       <div className="w-full space-y-2">
                           <div className="flex justify-between text-sm">
                               <span className="text-gray-600">上传进度</span>
                               <span className="font-medium text-primary">{Math.round(uploadProgress)}%</span>
                           </div>
                           <div className="w-full bg-gray-200 rounded-full h-3.5">
                               <div 
                                   className="bg-gradient-to-r from-blue-500 to-purple-500 h-3.5 rounded-full transition-all duration-300 ease-out" 
                                   style={{ width: `${uploadProgress}%` }}
                               ></div>
                           </div>
                       </div>
                       
                       {/* 详细信息 */}
                       <div className="grid grid-cols-2 gap-4 text-sm">
                           <div className="bg-gray-50 p-3 rounded-lg">
                               <div className="text-gray-500 mb-1">已上传</div>
                               <div className="font-medium">{formatBytes(uploadedBytes)}</div>
                           </div>
                           <div className="bg-gray-50 p-3 rounded-lg">
                               <div className="text-gray-500 mb-1">总大小</div>
                               <div className="font-medium">{formatBytes(totalBytes)}</div>
                           </div>
                       </div>
                       
                       {/* 取消按钮 */}
                       <button 
                           onClick={() => {
                               if (uploadAbortController.current) {
                                   uploadAbortController.current.abort();
                                   setIsUploading(false);
                                   setUploadProgress(0);
                               }
                           }}
                           className="w-full py-3 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-xl font-medium transition-all shadow-sm hover:shadow-md"
                       >
                           <i className="fas fa-times mr-2"></i> 取消上传
                       </button>
                    </div>
                 ) : (
                    <>
                       <div className="w-24 h-24 bg-blue-50 rounded-full flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300">
                          <i className="fas fa-cloud-upload-alt text-5xl text-primary"></i>
                       </div>
                       <h3 className="text-2xl font-bold text-gray-800 mb-2 group-hover:text-primary transition-colors">点击或拖拽文件到此处</h3>
                       <p className="text-gray-500 mb-8">支持 MP4, PDF, PPTX, DOCX (最大 500MB)，最多上传10个文件</p>
                       <button className="px-8 py-3 bg-primary text-white rounded-full font-medium shadow-lg shadow-blue-500/20 hover:shadow-blue-500/40 hover:-translate-y-1 transition-all">
                          选择文件
                       </button>
                    </>
                 )}
              </div>

              {/* Selected Files List */}
              {selectedFiles.length > 0 && (
                <div className="w-full max-w-2xl mt-8 bg-white rounded-3xl border border-gray-200 p-6 shadow-sm">
                  <h3 className="text-lg font-bold text-gray-800 mb-3 flex items-center gap-2">
                    <i className="fas fa-file-alt text-primary"></i> 已选择的文件 ({selectedFiles.length})
                  </h3>
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {selectedFiles.map((file, index) => (
                      <div key={index} className="flex items-center justify-between bg-gray-50 p-3 rounded-xl border border-gray-200">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center">
                            <i className="fas fa-file text-primary"></i>
                          </div>
                          <div>
                            <p className="font-medium text-gray-800 text-sm truncate max-w-xs">{file.name}</p>
                            <p className="text-xs text-gray-500">{formatBytes(file.size)}</p>
                          </div>
                        </div>
                        <button 
                          onClick={() => removeSelectedFile(index)}
                          className="text-red-500 hover:text-red-700"
                        >
                          <i className="fas fa-trash"></i>
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Next Button */}
                  <div className="mt-6 flex justify-end">
                    <button 
                      onClick={() => setCurrentStep('basic')}
                      disabled={selectedFiles.length === 0}
                      className={`px-8 py-3 rounded-xl font-bold shadow-lg transition-all flex items-center justify-center gap-2 ${selectedFiles.length === 0 ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-primary hover:bg-blue-600 text-white hover:-translate-y-1 shadow-blue-500/30'}`}
                    >
                      <span>下一步：填写课程名称</span>
                      <i className="fas fa-arrow-right"></i>
                    </button>
                  </div>
                </div>
              )}
           </div>
        </div>
      );
  }

  // --- Render: Details Step ---
  if (currentStep === 'details') {
    return (
        <div className="flex flex-col h-full animate-fade-in max-w-6xl mx-auto py-6 px-4">
           <div className="mb-6 flex items-center gap-2">
              <button onClick={() => initialData ? handleReset() : setCurrentStep('basic')} className="text-gray-400 hover:text-gray-700 text-sm">
                 <i className="fas fa-arrow-left mr-1"></i> {initialData ? '返回' : '返回基本信息'}
              </button>
              <div className="h-4 w-px bg-gray-300 mx-2"></div>
              <h2 className="text-xl font-bold text-gray-800">2. 编辑课程信息 {initialData && <span className="text-xs font-normal text-orange-500 border border-orange-200 bg-orange-50 px-2 py-0.5 rounded ml-2">编辑草稿</span>}</h2>
           </div>

           <div className="flex flex-col lg:flex-row gap-8 h-full">
              {/* Left: Preview */}
              <div className="w-full lg:w-2/3 bg-black rounded-2xl overflow-hidden shadow-lg relative flex flex-col">
                 {previewUrls.length > 0 ? (
                   fileType === 'video' ? (
                     <video src={previewUrls[0]} controls className="w-full h-full object-contain bg-black" />
                   ) : (
                     <div className="flex-1 bg-gray-100 flex flex-col items-center justify-center text-gray-500">
                         <i className="fas fa-file-pdf text-6xl text-red-500 mb-4"></i>
                         <p className="font-medium text-lg">文档预览模式</p>
                         <p className="text-sm">{uploadedFiles[0]?.name || initialData?.title}</p>
                     </div>
                   )
                 ) : (
                   <div className="flex-1 bg-gray-100 flex flex-col items-center justify-center text-gray-500">
                     <i className="fas fa-file-alt text-6xl mb-4"></i>
                     <p className="font-medium text-lg">无文件预览</p>
                   </div>
                 )}
              </div>
    
              {/* Right: Form */}
              <div className="w-full lg:w-1/3 flex flex-col gap-6">
                 <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200 flex-1">
                    <div className="space-y-5">
                       <div>
                          <label className="block text-sm font-bold text-gray-700 mb-1.5">课程标题</label>
                          <input 
                            type="text" 
                            value={courseTitle}
                            onChange={(e) => setCourseTitle(e.target.value)}
                            className="w-full px-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                            placeholder="请输入课程名称"
                          />
                       </div>
    
                       <div>
                          <label className="block text-sm font-bold text-gray-700 mb-1.5">所属部门</label>
                          <select 
                            value={department}
                            onChange={(e) => setDepartment(e.target.value)}
                            className="w-full px-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-white"
                          >
                             {['财务部', '场地运营部', '多元化经营部', '副总经理室', '人事行政部', '市场部', '文娱商务活动部', '舞台技术部', '香港', '雅辰-总经理室', '演艺节目部', '业务发展及合约部', '资产管理部', '资产管理部-工程', '总经理室'].map(dept => (
                                 <option key={dept} value={dept}>{dept}</option>
                             ))}
                          </select>
                       </div>
    
                       <div className="flex gap-4">
                          <div className="flex-1">
                              <label className="block text-sm font-bold text-gray-700 mb-1.5">讲师/负责人</label>
                              <input 
                                type="text" 
                                value={author}
                                onChange={(e) => setAuthor(e.target.value)}
                                className="w-full px-4 py-2.5 border border-gray-300 rounded-xl outline-none"
                              />
                          </div>
                          <div className="flex-1">
                              <label className="block text-sm font-bold text-gray-700 mb-1.5">
                                要求学习时长（分钟）
                                <span className="text-red-500 ml-1">*</span>
                              </label>
                              <input
                                type="number"
                                value={duration}
                                onChange={(e) => {
                                  const value = Number(e.target.value);
                                  setDuration(value);
                                  if (durationTouched || value < 5) {
                                    validateDuration(value);
                                  }
                                }}
                                onBlur={() => {
                                  setDurationTouched(true);
                                  validateDuration(duration);
                                }}
                                className={`w-full px-4 py-2.5 border rounded-xl outline-none transition-colors ${
                                  durationError
                                    ? 'border-red-500 focus:border-red-500 focus:ring-2 focus:ring-red-200'
                                    : 'border-gray-300 focus:border-primary focus:ring-2 focus:ring-primary/20'
                                }`}
                                min="2"
                              />
                              {durationError && (
                                <p className="text-xs mt-1.5 text-red-600 flex items-center gap-1">
                                  <i className="fas fa-exclamation-circle"></i>
                                  {durationError}
                                </p>
                              )}
                              <p className="text-xs mt-1.5 text-gray-400">
                                最低要求：2分钟
                              </p>
                          </div>
                       </div>
    
                       <div>
                          <label className="block text-sm font-bold text-gray-700 mb-1.5">课程简介</label>
                          <textarea 
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            className="w-full px-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none h-32 resize-none"
                            placeholder="请输入课程的主要内容和学习目标..."
                          ></textarea>
                       </div>



                       {/* 下载控制 */}
                       <div className="flex items-center justify-between bg-green-50 p-4 rounded-xl border border-green-100 cursor-pointer hover:bg-green-100 transition-colors"
                            onClick={() => setIsDownloadable(!isDownloadable)}>
                          <div>
                              <h4 className="font-bold text-gray-800">允许学员下载</h4>
                              <p className="text-xs text-gray-500">勾选后，学员可以下载该课程资源</p>
                          </div>
                          <div 
                             className={`w-12 h-6 rounded-full p-1 transition-colors ${isDownloadable ? 'bg-green-500' : 'bg-gray-300'}`}
                          >
                              <div className={`w-4 h-4 bg-white rounded-full shadow-sm transform transition-transform ${isDownloadable ? 'translate-x-6' : 'translate-x-0'}`}></div>
                          </div>
                       </div>

                       {/* 目标部门选择 */}
                       <div>
                         <label className="block text-sm font-bold text-gray-700 mb-1.5">面向部门</label>
                         <div className="bg-white p-4 rounded-xl border border-gray-200">
                           <div className="flex items-center gap-3 mb-4">
                             <input
                               type="checkbox"
                               id="select-all-departments"
                               checked={targetDepartments.length === ALL_DEPARTMENTS.length}
                               onChange={(e) => {
                                 if (e.target.checked) {
                                   setTargetDepartments([...ALL_DEPARTMENTS]);
                                 } else {
                                   setTargetDepartments([]);
                                 }
                               }}
                               className="w-4 h-4 text-primary focus:ring-primary border-gray-300 rounded"
                             />
                             <label htmlFor="select-all-departments" className="text-sm text-gray-700">
                               <span className="font-bold">全选</span> - 所有部门可见
                             </label>
                           </div>
                           <div className="grid grid-cols-2 gap-3">
                             {ALL_DEPARTMENTS.map(dept => (
                               <div key={dept} className="flex items-center gap-3">
                                 <input
                                   type="checkbox"
                                   id={`dept-${dept}`}
                                   checked={targetDepartments.includes(dept)}
                                   onChange={(e) => {
                                     if (e.target.checked) {
                                       setTargetDepartments([...targetDepartments, dept]);
                                     } else {
                                       setTargetDepartments(targetDepartments.filter(d => d !== dept));
                                     }
                                   }}
                                   className="w-4 h-4 text-primary focus:ring-primary border-gray-300 rounded"
                                 />
                                 <label htmlFor={`dept-${dept}`} className="text-sm text-gray-700">
                                   {dept}
                                 </label>
                               </div>
                             ))}
                           </div>
                         </div>
                       </div>



                       {/* 到期时间设置 */}
                       <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
                           <h3 className="text-lg font-bold text-gray-800 mb-4">自动下架设置</h3>
                           <div className="grid grid-cols-1 gap-4">
                               <div>
                                   <label className="block text-sm font-bold text-gray-700 mb-2">
                                       <i className="far fa-calendar-alt mr-1 text-gray-400"></i> 自动下架时间
                                   </label>
                                   <input 
                                       type="datetime-local" 
                                       value={expiryDate}
                                       onChange={(e) => setExpiryDate(e.target.value)}
                                       className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                                   />
                                   <p className="text-xs text-gray-500 mt-2">设置课程的自动下架时间，到期后课程将自动隐藏</p>
                               </div>
                           </div>
                       </div>

                       {/* Toggle for Exam - Hidden per requirement */}
                       <div className="hidden">
                         <input 
                           type="checkbox" 
                           checked={includeExam}
                           onChange={() => setIncludeExam(!includeExam)}
                         />
                       </div>
                    </div>
                 </div>
    
                 {/* Action Buttons */}
                 <div className="flex gap-4">
                     <button
                        onClick={() => handleFinalize('draft')}
                        disabled={isProcessing || !courseTitle}
                        className="flex-1 py-4 bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 hover:text-primary hover:border-primary/30 rounded-xl font-bold text-lg shadow-sm transition-all"
                     >
                         <i className="far fa-save mr-2"></i> {isProcessing ? '保存中...' : '存草稿'}
                     </button>

                     {/* Check if current user is admin or course owner */}
                     {currentUser?.role === 'ENTERPRISE_ADMIN' || currentUser?.role === 'ADMIN' ? (
                         <button 
                            onClick={() => handleFinalize('published')}
                            disabled={isProcessing || !courseTitle}
                            className={`flex-[2] py-4 rounded-xl font-bold text-lg shadow-lg transition-all flex items-center justify-center gap-2 ${isProcessing || !courseTitle
                                ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                                : 'bg-primary hover:bg-blue-600 text-white hover:-translate-y-1 shadow-blue-500/30'}`}
                         >
                            {isProcessing ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="fas fa-arrow-right"></i>}
                            确认发布
                         </button>
                     ) : (
                         <button 
                            onClick={() => handleFinalize('processing')}
                            disabled={isProcessing || !courseTitle}
                            className={`flex-[2] py-4 rounded-xl font-bold text-lg shadow-lg transition-all flex items-center justify-center gap-2 ${isProcessing || !courseTitle
                                ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                                : 'bg-primary hover:bg-blue-600 text-white hover:-translate-y-1 shadow-blue-500/30'}`}
                         >
                            {isProcessing ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="fas fa-arrow-right"></i>}
                            提交审批
                         </button>
                     )}
                 </div>
              </div>
           </div>
        </div>
      );
  }

  // --- Render: Basic Info Step ---  
  if (currentStep === 'basic') {
    return (
        <div className="flex flex-col h-full animate-fade-in max-w-5xl mx-auto py-10">
            <div className="mb-8 text-center">
                <h1 className="text-3xl font-bold text-gray-800">课程资源发布</h1>
                <p className="text-gray-500 mt-2">为您的课程命名，以便更好地组织和管理</p>
            </div>

            <div className="flex-1 flex flex-col items-center justify-center">
                <div className="w-full max-w-2xl bg-white rounded-3xl border border-gray-200 p-12 shadow-sm">
                    <div className="space-y-8">
                        {/* Selected Files List */}
                        {selectedFiles.length > 0 && (
                            <div className="bg-gray-50 rounded-2xl p-4 border border-gray-100">
                                <h3 className="text-lg font-bold text-gray-800 mb-3 flex items-center gap-2">
                                    <i className="fas fa-file-alt text-primary"></i> 已选择的文件 ({selectedFiles.length})
                                </h3>
                                <div className="space-y-2 max-h-40 overflow-y-auto">
                                    {selectedFiles.map((file, index) => (
                                        <div key={index} className="flex items-center justify-between bg-white p-3 rounded-xl border border-gray-200">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center">
                                                    <i className="fas fa-file text-primary"></i>
                                                </div>
                                                <div>
                                                    <p className="font-medium text-gray-800 text-sm truncate max-w-xs">{file.name}</p>
                                                    <p className="text-xs text-gray-500">{formatBytes(file.size)}</p>
                                                </div>
                                            </div>
                                            <button 
                                                onClick={() => removeSelectedFile(index)}
                                                className="text-red-500 hover:text-red-700"
                                            >
                                                <i className="fas fa-trash"></i>
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Uploaded Files List */}
                        {uploadedFiles.length > 0 && (
                            <div className="bg-green-50 rounded-2xl p-4 border border-green-100">
                                <h3 className="text-lg font-bold text-gray-800 mb-3 flex items-center gap-2">
                                    <i className="fas fa-check-circle text-green-500"></i> 已上传的文件 ({uploadedFiles.length})
                                </h3>
                                <div className="space-y-2 max-h-40 overflow-y-auto">
                                    {uploadedFiles.map((file, index) => (
                                        <div key={index} className="flex items-center justify-between bg-white p-3 rounded-xl border border-green-200">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 bg-green-50 rounded-lg flex items-center justify-center">
                                                    <i className="fas fa-file-check text-green-500"></i>
                                                </div>
                                                <div>
                                                    <p className="font-medium text-gray-800 text-sm truncate max-w-xs">{file.name}</p>
                                                </div>
                                            </div>
                                            <button 
                                                onClick={() => removeUploadedFile(index)}
                                                className="text-red-500 hover:text-red-700"
                                            >
                                                <i className="fas fa-trash"></i>
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Course Name Input */}
                        <div>
                            <label className="block text-sm font-bold text-gray-700 mb-3">课程名称</label>
                            <input 
                                type="text" 
                                value={courseTitle}
                                onChange={(e) => setCourseTitle(e.target.value)}
                                placeholder="请输入课程名称"
                                className="w-full px-6 py-4 text-lg border-2 border-gray-300 rounded-2xl focus:ring-4 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                            />
                            <p className="text-xs text-gray-500 mt-2">课程名称将用于创建对应的知识库文件夹</p>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex gap-4 pt-4">
                            <button
                                onClick={() => setCurrentStep('upload')}
                                className="flex-1 py-4 bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 rounded-xl font-bold shadow-sm transition-all"
                            >
                                <i className="fas fa-arrow-left mr-2"></i> 返回上传文件
                            </button>

                            <button 
                                onClick={uploadSelectedFiles}
                                disabled={isUploading || selectedFiles.length === 0 || !courseTitle}
                                className={`flex-1 py-4 rounded-xl font-bold shadow-lg transition-all flex items-center justify-center gap-2 ${isUploading || selectedFiles.length === 0 || !courseTitle ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-primary hover:bg-blue-600 text-white hover:-translate-y-1 shadow-blue-500/30'}`}
                            >
                                {isUploading ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="fas fa-upload"></i>}
                                {isUploading ? '上传中...' : '提交并进入详情'}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
  }

  // --- Render: Exam Configuration Step ---
  if (currentStep === 'exam') {
      return (
        <div className="flex flex-col h-full animate-fade-in max-w-5xl mx-auto py-6 px-4">
             <div className="mb-6 flex items-center gap-2">
              <button onClick={() => setCurrentStep('details')} className="text-gray-400 hover:text-gray-700 text-sm">
                 <i className="fas fa-arrow-left mr-1"></i> 返回课程信息
              </button>
              <div className="h-4 w-px bg-gray-300 mx-2"></div>
              <h2 className="text-xl font-bold text-gray-800">3. 配置考试题目</h2>
           </div>

           {/* Loading Overlay */}
           {isGeneratingExam && (
             <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
               <div className="bg-white rounded-2xl p-8 shadow-2xl flex flex-col items-center gap-4 max-w-md w-full mx-4">
                 <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
                 <h3 className="text-xl font-bold text-gray-800">正在生成题目...</h3>
                 <p className="text-gray-500 text-center">AI正在根据课程内容智能生成考试题目，请稍作等待</p>
                 <div className="w-full bg-gray-200 rounded-full h-2.5 mt-4">
                   <div 
                     className="bg-primary h-2.5 rounded-full transition-all duration-300 ease-out"
                     style={{ width: `${generationProgress}%` }}
                   ></div>
                 </div>
                 <div className="w-full flex justify-end mt-2">
                   <button
                     onClick={handleCancelGeneration}
                     disabled={isCancelling}
                     className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${isCancelling ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                   >
                     {isCancelling ? '取消中...' : '取消生成'}
                   </button>
                 </div>
               </div>
             </div>
           )}

           <div className="flex-1 flex flex-col gap-6">
                
                {/* Exam Settings Section */}
                <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
                    <h3 className="text-lg font-bold text-gray-800 mb-4 border-b border-gray-100 pb-2">考试规则设置</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div>
                            <label className="block text-sm font-bold text-gray-700 mb-2">
                                <i className="far fa-clock mr-1 text-gray-400"></i> 考试时长 (分钟)
                            </label>
                            <input 
                                type="number" 
                                min="5"
                                value={examDuration}
                                onChange={(e) => setExamDuration(Number(e.target.value))}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-bold text-gray-700 mb-2">
                                <i className="fas fa-check-double mr-1 text-gray-400"></i> 及格分数 (%)
                            </label>
                            <div className="relative">
                                <input 
                                    type="number" 
                                    min="1"
                                    max="100"
                                    value={examPassingScore}
                                    onChange={(e) => setExamPassingScore(Number(e.target.value))}
                                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary outline-none"
                                />
                                <span className="absolute right-4 top-2 text-gray-400 text-sm">%</span>
                            </div>
                        </div>
                        <div>
                            <label className="block text-sm font-bold text-gray-700 mb-2">
                                <i className="fas fa-redo mr-1 text-gray-400"></i> 允许尝试次数
                            </label>
                            <input 
                                type="number" 
                                min="1"
                                value={examAttempts}
                                onChange={(e) => setExamAttempts(Number(e.target.value))}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-bold text-gray-700 mb-2">
                                <i className="far fa-calendar-alt mr-1 text-gray-400"></i> 截止日期
                            </label>
                            <input 
                                type="datetime-local" 
                                value={examDeadline}
                                onChange={(e) => setExamDeadline(e.target.value)}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary outline-none"
                            />
                        </div>
                        <div className="md:col-span-2">
                            <label className="block text-sm font-bold text-gray-700 mb-2">
                                <i className="fas fa-clipboard-check mr-1 text-gray-400"></i> 是否要求完成关联课程学习后才能进入考试
                            </label>
                            <div className="flex items-center gap-6 mb-3">
                                <label className="inline-flex items-center cursor-pointer">
                                    <input 
                                        type="radio" 
                                        name="requireCourseCompletion" 
                                        value="true"
                                        checked={requireCourseCompletion === true}
                                        onChange={() => setRequireCourseCompletion(true)}
                                        className="form-radio text-primary focus:ring-primary"
                                    />
                                    <span className="ml-2 text-sm text-gray-700">是</span>
                                </label>
                                <label className="inline-flex items-center cursor-pointer">
                                    <input 
                                        type="radio" 
                                        name="requireCourseCompletion" 
                                        value="false"
                                        checked={requireCourseCompletion === false}
                                        onChange={() => setRequireCourseCompletion(false)}
                                        className="form-radio text-primary focus:ring-primary"
                                    />
                                    <span className="ml-2 text-sm text-gray-700">否</span>
                                </label>
                            </div>
                            {requireCourseCompletion && (
                                <div className="bg-blue-50 border border-blue-100 rounded-lg p-3 text-sm text-blue-700">
                                    <i className="fas fa-info-circle mr-1"></i> 学员需达到课程最低学习时长要求，且课程状态变为"已完成"后，方可进入考试
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* AI Generation Config */}
                <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
                     <div className="flex justify-between items-center mb-4">
                        <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                           <i className="fas fa-magic text-purple-500"></i> AI 智能出题
                        </h3>
                        <button 
                            onClick={handleGenerateQuestions}
                            disabled={isGeneratingExam}
                            className="px-6 py-2 bg-gradient-to-r from-indigo-500 to-purple-500 text-white rounded-lg shadow-md hover:shadow-lg transition-all flex items-center gap-2 text-sm font-medium disabled:opacity-70"
                        >
                            {isGeneratingExam ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="fas fa-bolt"></i>}
                            生成题目
                        </button>
                     </div>
                     <div className="grid grid-cols-5 gap-4">
                         <div>
                            <label className="block text-xs font-bold text-gray-500 mb-1">单选题数量</label>
                            <input type="number" min="0" value={countChoice} onChange={e => setCountChoice(Number(e.target.value))} className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-purple-400" />
                         </div>
                         <div>
                            <label className="block text-xs font-bold text-gray-500 mb-1">多选题数量</label>
                            <input type="number" min="0" value={countMultipleChoice} onChange={e => setCountMultipleChoice(Number(e.target.value))} className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-purple-400" />
                         </div>
                         <div>
                            <label className="block text-xs font-bold text-gray-500 mb-1">判断题数量</label>
                            <input type="number" min="0" value={countTrueFalse} onChange={e => setCountTrueFalse(Number(e.target.value))} className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-purple-400" />
                         </div>
                         <div>
                            <label className="block text-xs font-bold text-gray-500 mb-1">单空填空题数量</label>
                            <input type="number" min="0" value={countFillInBlankSingle} onChange={e => setCountFillInBlankSingle(Number(e.target.value))} className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-purple-400" />
                         </div>
                         <div>
                            <label className="block text-xs font-bold text-gray-500 mb-1">多空填空题数量</label>
                            <input type="number" min="0" value={countFillInBlankMulti} onChange={e => setCountFillInBlankMulti(Number(e.target.value))} className="w-full border border-gray-300 rounded p-2 text-sm outline-none focus:border-purple-400" />
                         </div>
                     </div>
                </div>

                <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
                    <div className="flex justify-between items-center mb-6">
                        <div>
                            <h3 className="text-lg font-bold text-gray-800">题目列表</h3>
                            <p className="text-sm text-gray-500">总计 {questions.length} 题</p>
                        </div>
                        <button 
                            onClick={addEmptyQuestion}
                            className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium transition-colors"
                        >
                            <i className="fas fa-plus mr-1"></i> 手动添加
                        </button>
                    </div>

                    {questions.length === 0 ? (
                        <div className="bg-gray-50 rounded-xl border border-dashed border-gray-300 p-12 text-center text-gray-400">
                            <i className="fas fa-clipboard-list text-4xl mb-3 opacity-50"></i>
                            <p>暂无题目，请点击“AI 智能生成”或手动添加</p>
                        </div>
                    ) : (
                        <div className="space-y-6">
                            {questions.map((q, index) => (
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
                                                    onChange={(e) => updateQuestion(q.id, 'type', e.target.value)}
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

                                            {/* Question Text */}
                                            <input 
                                                value={q.text} 
                                                onChange={(e) => updateQuestion(q.id, 'text', e.target.value)}
                                                placeholder={q.type === 'fill_in_the_blank_single' || q.type === 'fill_in_the_blank_multi' ? "请输入题目，使用四个下划线 ____ 代表填空位置" : "请输入题目内容..."}
                                                className="w-full bg-transparent border-b border-gray-300 focus:border-primary px-1 py-1 font-medium text-gray-800 outline-none"
                                            />
                                            {(q.type === 'fill_in_the_blank_single' || q.type === 'fill_in_the_blank_multi') && (
                                                <p className="text-[10px] text-gray-400 mt-1"><i className="fas fa-info-circle"></i> 提示：请在题目文本中使用 <strong>____</strong> 表示空格</p>
                                            )}
                                            
                                            {/* Options / Answer Area based on Type */}
                                            <div className="space-y-2">
                                                {q.type === 'single_choice' && q.options.map((opt, i) => (
                                                    <div key={i} className="flex items-center gap-3">
                                                        <div
                                                            onClick={() => updateQuestion(q.id, 'correctAnswer', opt)}
                                                            className={`cursor-pointer w-6 h-6 rounded-full border flex items-center justify-center shrink-0 transition-all ${q.correctAnswer === opt && opt !== '' ? 'bg-green-500 border-green-500 text-white' : 'border-gray-300 text-transparent hover:border-green-400'}`}
                                                            title="点击设为正确答案"
                                                        >
                                                            <i className="fas fa-check text-xs"></i>
                                                        </div>
                                                        <div className={`flex-1 flex items-center bg-white border rounded-lg px-3 py-2 transition-all ${q.correctAnswer === opt && opt !== '' ? 'border-green-400 ring-1 ring-green-100' : 'border-gray-200'}`}>
                                                            <span className="text-gray-400 text-xs font-mono mr-2">{String.fromCharCode(65 + i)}.</span>
                                                            <input
                                                                value={opt}
                                                                onChange={(e) => updateOption(q.id, i, e.target.value)}
                                                                placeholder={`选项 ${i+1}`}
                                                                className="flex-1 bg-transparent outline-none text-sm"
                                                            />
                                                            {q.correctAnswer === opt && opt !== '' && <span className="text-xs text-green-600 font-bold ml-2">正确答案</span>}
                                                        </div>
                                                    </div>
                                                ))}

                                                {q.type === 'multiple_choice' && (q.options || []).map((opt: any, i: number) => {
                                                    let selectedOpts: string[] = [];
                                                    try { selectedOpts = JSON.parse(q.correctAnswer || '[]'); } catch {}
                                                    if (!Array.isArray(selectedOpts)) selectedOpts = [];
                                                    return (
                                                        <div key={i} className="flex items-center gap-3">
                                                            <div
                                                                onClick={() => {
                                                                    const newSelected = selectedOpts.includes(opt)
                                                                        ? selectedOpts.filter((v: string) => v !== opt)
                                                                        : [...selectedOpts, opt];
                                                                    updateQuestion(q.id, 'correctAnswer', JSON.stringify(newSelected));
                                                                }}
                                                                className={`cursor-pointer w-6 h-6 rounded border flex items-center justify-center shrink-0 transition-all ${selectedOpts.includes(opt) && opt !== '' ? 'bg-green-500 border-green-500 text-white' : 'border-gray-300 text-transparent hover:border-green-400'}`}
                                                                title="点击设为正确答案"
                                                            >
                                                                <i className="fas fa-check text-xs"></i>
                                                            </div>
                                                            <div className={`flex-1 flex items-center bg-white border rounded-lg px-3 py-2 transition-all ${selectedOpts.includes(opt) && opt !== '' ? 'border-green-400 ring-1 ring-green-100' : 'border-gray-200'}`}>
                                                                <span className="text-gray-400 text-xs font-mono mr-2">{String.fromCharCode(65 + i)}.</span>
                                                                <input
                                                                    value={opt}
                                                                    onChange={(e) => updateOption(q.id, i, e.target.value)}
                                                                    placeholder={`选项 ${i+1}`}
                                                                    className="flex-1 bg-transparent outline-none text-sm"
                                                                />
                                                                {selectedOpts.includes(opt) && opt !== '' && <span className="text-xs text-green-600 font-bold ml-2">正确答案</span>}
                                                            </div>
                                                        </div>
                                                    );
                                                })}

                                                {q.type === 'true_false' && (
                                                    <div className="flex gap-4 pt-2">
                                                        {['正确', '错误'].map((opt) => (
                                                            <button
                                                                key={opt}
                                                                onClick={() => updateQuestion(q.id, 'correctAnswer', opt)}
                                                                className={`flex items-center gap-2 px-6 py-2 rounded-lg border transition-all ${
                                                                    q.correctAnswer === opt
                                                                    ? 'bg-green-50 border-green-500 text-green-700 font-bold shadow-sm'
                                                                    : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                                                                }`}
                                                            >
                                                                {opt === '正确' ? <i className="fas fa-check"></i> : <i className="fas fa-times"></i>}
                                                                {opt}
                                                                {q.correctAnswer === opt && <span className="ml-1 text-[10px] bg-green-200 text-green-800 px-1 rounded">正确答案</span>}
                                                            </button>
                                                        ))}
                                                    </div>
                                                )}

                                                {q.type === 'fill_in_the_blank_single' && (
                                                    <div className="pt-2">
                                                        <label className="text-xs text-gray-500 font-bold block mb-1">参考答案 (用于匹配学员填写的单词)</label>
                                                        <input
                                                            type="text"
                                                            value={q.correctAnswer}
                                                            onChange={(e) => updateQuestion(q.id, 'correctAnswer', e.target.value)}
                                                            placeholder="在此输入正确的填空词汇..."
                                                            className="w-full bg-white border border-gray-200 rounded-lg p-3 text-sm outline-none focus:border-primary"
                                                        />
                                                    </div>
                                                )}

                                                {q.type === 'fill_in_the_blank_multi' && (() => {
                                                    const blankCount = getBlankCount(q.text);
                                                    let answers: string[] = [];
                                                    try { answers = JSON.parse(q.correctAnswer || '[]'); } catch {}
                                                    if (!Array.isArray(answers)) answers = [];
                                                    return (
                                                        <div className="pt-2 space-y-2">
                                                            <label className="text-xs text-gray-500 font-bold block mb-1">各空答案</label>
                                                            {Array.from({ length: blankCount }).map((_, idx) => (
                                                                <input
                                                                    key={idx}
                                                                    type="text"
                                                                    value={answers[idx] || ''}
                                                                    onChange={(e) => {
                                                                        const newAnswers = [...answers];
                                                                        newAnswers[idx] = e.target.value;
                                                                        updateQuestion(q.id, 'correctAnswer', JSON.stringify(newAnswers));
                                                                    }}
                                                                    placeholder={`第 ${idx + 1} 空答案`}
                                                                    className="w-full bg-white border border-gray-200 rounded-lg p-3 text-sm outline-none focus:border-primary mb-1"
                                                                />
                                                            ))}
                                                        </div>
                                                    );
                                                })()}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="flex justify-end pt-4 gap-4">
                    <button 
                        onClick={() => handleFinalize('draft')}
                        disabled={isProcessing}
                        className="px-6 py-3 bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 rounded-xl font-bold shadow-sm transition-all"
                    >
                        <i className="far fa-save mr-2"></i> 保存草稿
                    </button>
                    {/* Check if current user is admin */}
                    {currentUser?.role === 'ENTERPRISE_ADMIN' || currentUser?.role === 'ADMIN' ? (
                        <button 
                            onClick={() => handleFinalize('published')}
                            disabled={isProcessing}
                            className="px-8 py-3 bg-primary hover:bg-blue-600 text-white rounded-xl font-bold shadow-lg shadow-blue-500/30 transition-all flex items-center gap-2"
                        >
                            {isProcessing ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="fas fa-rocket"></i>}
                            发布课程
                        </button>
                    ) : (
                        <button 
                            onClick={() => handleFinalize('pending_approval')}
                            disabled={isProcessing}
                            className="px-8 py-3 bg-primary hover:bg-blue-600 text-white rounded-xl font-bold shadow-lg shadow-blue-500/30 transition-all flex items-center gap-2"
                        >
                            {isProcessing ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="fas fa-paper-plane"></i>}
                            提交审批
                        </button>
                    )}
                </div>
           </div>
        </div>
      );
  }

  return null; 
};

export default VideoCreation;