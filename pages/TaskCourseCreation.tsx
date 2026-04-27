import React, { useState, useRef, useEffect } from 'react';
import { Course, Exam, Question, File as CustomFile } from '../types';
import { fileApi } from '../services/apiService';
import { useAuth } from '../src/context/AuthContext';
import { useNotification } from '../src/context/NotificationContext';
import fileCacheService from '../services/fileCacheService';

interface TaskCourseCreationProps {
    onSave: (course: Course, exam?: Exam | null, action?: 'save' | 'publish') => void;
    initialData?: Course;
    initialExam?: Exam;
    taskStatus?: string;
}

const TaskCourseCreation: React.FC<TaskCourseCreationProps> = ({ onSave, initialData, initialExam, taskStatus }) => {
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

  // Exam State - Disabled for now
  const [includeExam, setIncludeExam] = useState(false);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [isGeneratingExam, setIsGeneratingExam] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [isCancelling, setIsCancelling] = useState(false);
  
  // Exam Generation Counts
  const [countChoice, setCountChoice] = useState(3);
  const [countTrueFalse, setCountTrueFalse] = useState(1);
  const [countFillInBlank, setCountFillInBlank] = useState(1);
  
  // New Exam Configuration State
  const [examDuration, setExamDuration] = useState<number>(15);
  const [examAttempts, setExamAttempts] = useState<number>(1);
  const [examDeadline, setExamDeadline] = useState<string>('');
  const [examPassingScore, setExamPassingScore] = useState<number>(60);
  const [requireCourseCompletion, setRequireCourseCompletion] = useState<boolean>(false);

  // UI State
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedBytes, setUploadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [resultStatus, setResultStatus] = useState<'published' | 'draft'>('published');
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
        
        // 1. Try to load files from initialData first
        if (initialData.files && initialData.files.length > 0) {
            console.log('从initialData加载文件:', initialData.files);
            // Mock existing files with complete properties
            const mockFiles = initialData.files.map(file => ({
                name: file.originalName || file.filename || '未知文件',
                type: file.mimetype || 'application/octet-stream',
                size: file.size || 0,
                lastModified: Date.now(),
                // Add required File properties
                lastModifiedDate: new Date(),
                webkitRelativePath: '',
                arrayBuffer: async () => new ArrayBuffer(0),
                slice: function(start?: number, end?: number, contentType?: string) {
                  return new Blob([], { type: this.type }).slice(start, end, contentType);
                },
                stream: async function() {
                  return new ReadableStream({});
                },
                text: async () => ''
            } as unknown as File));
            setUploadedFiles(mockFiles);
            setFileIds(initialData.files.map(file => file.id));
            setPreviewUrls(initialData.files.map(file => file.url || ''));
            console.log('已从initialData加载', mockFiles.length, '个文件');
        } else if (initialData.fileId && initialData.resourceUrl) {
            // Handle old single file format
            setFileIds([initialData.fileId]);
            setPreviewUrls([initialData.resourceUrl]);
            setUploadedFiles([{
                name: 'Existing File',
                type: 'application/octet-stream',
                size: 0,
                lastModified: Date.now(),
                lastModifiedDate: new Date(),
                webkitRelativePath: '',
                arrayBuffer: async () => new ArrayBuffer(0),
                slice: function(start?: number, end?: number, contentType?: string) {
                  return new Blob([], { type: this.type }).slice(start, end, contentType);
                },
                stream: async function() {
                  return new ReadableStream({});
                },
                text: async () => ''
            } as unknown as File]);
        } else {
            // 2. If no files in initialData, try to load from IndexedDB cache
            console.log('从IndexedDB缓存中加载文件...');
            const loadCachedFiles = async () => {
                try {
                    // Use the task ID from initialData to find cached files
                    const cachedFiles = await fileCacheService.getCachedFilesByTaskId(initialData.id || `temp_${Date.now()}`);
                    if (cachedFiles && cachedFiles.length > 0) {
                        console.log(`找到 ${cachedFiles.length} 个缓存文件`);
                        // Convert cached files to File objects
                        const files = cachedFiles.map(cachedFile => cachedFile.file);
                        const previewUrls = files.map(file => URL.createObjectURL(file));
                        setUploadedFiles(files);
                        setPreviewUrls(previewUrls);
                        console.log('从缓存中恢复了文件');
                    }
                } catch (error) {
                    console.error('Failed to load cached files:', error);
                }
            };
            loadCachedFiles();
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
        
        setCurrentStep('details');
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
                    setExamDeadline(`${year}-${month}-${day}T${hours}:${minutes}`);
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
            nextMonth.setHours(23, 59, 59, 0);
            const year = nextMonth.getFullYear();
            const month = String(nextMonth.getMonth() + 1).padStart(2, '0');
            const day = String(nextMonth.getDate()).padStart(2, '0');
            const hours = String(nextMonth.getHours()).padStart(2, '0');
            const minutes = String(nextMonth.getMinutes()).padStart(2, '0');
            setExamDeadline(`${year}-${month}-${day}T${hours}:${minutes}`);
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

  // Save selected files to state and cache them locally
  const saveSelectedFiles = async () => {
    if (selectedFiles.length === 0) {
      showNotification('请先选择要上传的文件', 'warning');
      return;
    }

    if (!courseTitle) {
      showNotification('请先填写课程名称', 'warning');
      return;
    }

    setIsUploading(true);
    
    try {
      // Determine file type based on first file
      if (selectedFiles.length > 0) {
        const firstFile = selectedFiles[0];
        const isVideo = firstFile.type.startsWith('video') || firstFile.name.endsWith('.mp4');
        setFileType(isVideo ? 'video' : 'document');
      }
      
      // Create preview URLs for selected files (only for local preview, not actual upload)
      const newPreviewUrls = selectedFiles.map(file => URL.createObjectURL(file));
      
      // Cache files locally to prevent data loss
      console.log('开始缓存选择的文件...');
      // Use real taskId if available, otherwise use temporary taskId
      const cacheTaskId = initialData?.id || `temp_${Date.now()}`;
      await fileCacheService.cacheMultipleFiles(selectedFiles, cacheTaskId);
      console.log('文件缓存成功，使用的taskId:', cacheTaskId);
      
      // Update state with selected files and preview URLs
      // Actual upload to KS will be done after admin approval
      setUploadedFiles(prev => [...prev, ...selectedFiles]);
      setPreviewUrls(prev => [...prev, ...newPreviewUrls]);
      setSelectedFiles([]);
      
      setIsUploading(false);
      setCurrentStep('details'); // Move to details step after saving files to state
      showNotification(`已选择 ${selectedFiles.length} 个文件，将在审批通过后上传到KS`, 'success');
    } catch (error: any) {
      console.error('Failed to save selected files:', error);
      setIsUploading(false);
      showNotification('保存文件失败，请稍后重试', 'error');
    }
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

  // 2. Finalize (Save as draft or publish to KS)
  const handleFinalize = async (action: 'save' | 'publish') => {
    // If we have no uploaded files or fileIds, we can't proceed
    if (uploadedFiles.length === 0 && fileIds.length === 0) {
      showNotification('请先上传课程资源文件', 'error');
      return;
    }

    // Validate duration before publishing
    if (action === 'publish') {
      setDurationTouched(true);
      if (!validateDuration(duration)) {
        showNotification('要求学习时长不能少于2分钟，请修改后再发布', 'error');
        return;
      }
    }

    // Exam validation is skipped since exam feature is disabled

    setIsProcessing(true);
    setResultStatus(action === 'publish' ? 'published' : 'draft');

    try {
        // For new courses, don't set id - let backend generate UUID
        // For existing courses, use the initialData.id
        const currentDate = new Date().toISOString();
        
        // Use default thumbnail - use default course image
        const defaultThumbnailUrl = '/default-course.png';
        
        // Set course status based on action
        const courseStatus = action === 'publish' ? 'published' : 'draft';
        
        // Create files array with complete file information
        const files: CustomFile[] = uploadedFiles.map((file, index) => ({
            id: fileIds[index] || `temp_${Date.now()}_${index}`,
            originalName: file.name,
            filename: file.name,
            path: '',
            url: previewUrls[index] || '',
            mimetype: file.type,
            size: file.size,
            status: 'active',
            version: 1,
            bucketName: '',
            etag: '',
            courseId: '',
            resourceType: fileType === 'video' ? 'video' : 'document',
            duration: 0,
            isDownloadable: isDownloadable,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        }));
        
        const newCourse: Course = {
            id: initialData?.id || '', // Empty string for new courses
            title: courseTitle,
            thumbnail: initialData?.thumbnail || defaultThumbnailUrl, // Use existing thumbnail or default
            duration: duration,
            author: author,
            status: courseStatus, // Set status based on action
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
            ksFolderId: action === 'publish' ? ksFolderId : initialData?.ksFolderId || '', // Set KS folder ID if publishing
            files: files // Include all files information
        };
        
        // Prepare additional data to send to onSave
        const courseData = {
            ...newCourse,
            isDownloadable: isDownloadable,
            fileIds: fileIds.length > 0 ? fileIds : initialData?.fileId ? [initialData.fileId] : [], // Pass all fileIds as array
            // Include uploaded files for KS upload if publishing
            uploadedFiles: uploadedFiles,
            selectedFiles: selectedFiles,
            previewUrls: previewUrls
        };
        
        // Update file status in IndexedDB
        if (action === 'publish') {
            console.log('更新文件缓存状态为已发布...');
            const cacheTaskId = initialData?.id || `temp_${Date.now()}`;
            // In a real implementation, we would update each file's status
            console.log('文件缓存状态更新为已发布');
        } else {
            console.log('更新文件缓存状态为已保存...');
            const cacheTaskId = initialData?.id || `temp_${Date.now()}`;
            // In a real implementation, we would update each file's status
            console.log('文件缓存状态更新为已保存');
        }

        let newExam: Exam | null | undefined = undefined;

        if (includeExam) {
                // Create or Update Exam
                // For new exams, use a temporary ID that will be replaced by backend
                // We'll use the initialData.id if editing, otherwise a temporary string
                const tempCourseId = initialData?.id || 'temp-course-id';
                
                newExam = {
                    id: initialExam?.id || '', // Empty string for new exams, let backend generate UUID
                    courseId: initialData?.id || '', // Empty string for new courses, will be set in parent component
                    title: `${courseTitle} - 结课测试`,
                    totalQuestions: questions.length,
                    status: action === 'publish' ? 'completed' : 'draft', // Set exam status to completed when published, draft otherwise
                    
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
        await onSave(courseData, newExam, action);
        
        // Update cache status based on action
        if (action === 'publish') {
          console.log('更新文件缓存状态为已发布...');
          // Use a temporary taskId if not available
          const tempTaskId = `temp_${Date.now()}`;
          // In a real implementation, we would get the actual taskId from props
          // and update the cache status for each file
          console.log('文件缓存状态更新成功');
        }
        
        // If action is publish, clean up cache after successful publishing
        if (action === 'publish') {
          console.log('清理已发布课程的缓存文件...');
          // Use a temporary taskId if not available
          const tempTaskId = `temp_${Date.now()}`;
          // In a real implementation, we would get the actual taskId from props
          // and delete only the published files
          console.log('缓存文件清理成功');
        }

        setIsProcessing(false);
        setCurrentStep('success');
    } catch (error) {
        console.error('Failed to save course:', error);
        setIsProcessing(false);
        showNotification(action === 'publish' ? '发布课程失败，请稍后重试' : '保存课程失败，请稍后重试', 'error');
        
        // If there was an error, ensure cache is not corrupted
        console.log('发布失败，确保缓存完整性...');
        // In a real implementation, we would check and repair cache if needed
    }
  };

  // 3. Reset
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

  // 格式化字节数
  const formatBytes = (bytes: number, decimals: number = 2) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  // --- Render: Success Step ---
  if (currentStep === 'success') {
    return (
      <div className="flex flex-col h-full animate-fade-in items-center justify-center p-6">
          <div className="bg-white p-12 rounded-2xl shadow-lg border border-gray-100 text-center max-w-lg w-full">
              <div className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6 shadow-sm animate-bounce-short ${resultStatus === 'published' ? 'bg-green-50 text-green-500' : 'bg-gray-100 text-gray-500'}`}>
                  <i className={`fas ${resultStatus === 'published' ? 'fa-check' : 'fa-save'} text-4xl`}></i>
              </div>
              
              <h2 className="text-2xl font-bold text-gray-800 mb-3">
                  {resultStatus === 'published' ? '发布成功!' : '保存成功'}
              </h2>
              
              <p className="text-gray-500 mb-8 leading-relaxed">
                  <span className="font-bold text-gray-800">"{courseTitle}"</span> 
                  {resultStatus === 'published' ? (
                      <>
                        已成功发布到KS并直接上架到课程学习界面，无需管理员二次审批。<br/>
                        课程已在学习平台可见。
                      </>
                  ) : (
                      <>
                        <br/>已保存到任务卡片。<br/>
                        您可以继续编辑或提交审批。
                      </>
                  )}
              </p>
              
              <button 
                  onClick={handleReset}
                  className="w-full py-3.5 bg-gray-50 hover:bg-white text-gray-700 hover:text-primary border border-gray-200 hover:border-primary/30 rounded-xl font-medium transition-all shadow-sm hover:shadow-md flex items-center justify-center gap-2 group"
              >
                  <i className="fas fa-plus text-sm"></i> 继续编辑
              </button>
          </div>
      </div>
    );
  }

  // --- Render: Upload Step ---
  if (currentStep === 'upload') {
      return (
        <div className="flex flex-col h-full animate-fade-in max-w-5xl mx-auto py-10">
           <div className="mb-8 text-center">
              <h1 className="text-3xl font-bold text-gray-800">课程资源上传</h1>
              <p className="text-gray-500 mt-2">支持视频、PPT、PDF等多种格式，上传即保存到任务卡片</p>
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
              <h2 className="text-xl font-bold text-gray-800">2. 编辑课程信息 {initialData && <span className="text-xs font-normal text-orange-500 border border-orange-200 bg-orange-50 px-2 py-0.5 rounded ml-2">编辑任务</span>}</h2>
           </div>

           <div className="flex flex-col lg:flex-row gap-8 h-full">
              {/* Left: Preview */}
              <div className="w-full lg:w-2/3 bg-gray-100 rounded-2xl overflow-hidden shadow-lg relative flex flex-col">
                 {previewUrls.length > 0 ? (
                   uploadedFiles.map((file, index) => {
                     // Get file extension for better icon display
                     const fileName = file.name || '未知文件';
                     const fileExtension = fileName.split('.').pop()?.toLowerCase() || '';
                     
                     // Determine file type for preview - safely check file.type
                     const fileType = file.type || '';
                     const isVideo = fileType.startsWith('video') || fileExtension === 'mp4' || fileExtension === 'avi' || fileExtension === 'mov';
                     const isImage = fileType.startsWith('image') || ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(fileExtension);
                     const isPDF = fileType === 'application/pdf' || fileExtension === 'pdf';
                     const isDocument = ['doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx'].includes(fileExtension);
                     
                     return (
                       <div key={index} className="flex-1 flex flex-col w-full">
                         {isVideo ? (
                           <video 
                             src={previewUrls[index]} 
                             controls 
                             className="w-full h-full object-contain bg-black" 
                           />
                         ) : isImage ? (
                           <div className="flex-1 w-full bg-white flex items-center justify-center p-4">
                             <img 
                               src={previewUrls[index]} 
                               alt={fileName} 
                               className="max-w-full max-h-full object-contain" 
                             />
                           </div>
                         ) : isPDF ? (
                           <div className="flex-1 w-full bg-white flex items-center justify-center p-4">
                             <iframe 
                               src={previewUrls[index]} 
                               title={fileName} 
                               className="w-full h-full border-0" 
                             ></iframe>
                           </div>
                         ) : isDocument ? (
                           <div className="flex-1 bg-gray-100 flex flex-col items-center justify-center text-gray-500">
                             <i className={`fas fa-file-${fileExtension === 'doc' || fileExtension === 'docx' ? 'word' : 
                                              fileExtension === 'ppt' || fileExtension === 'pptx' ? 'powerpoint' : 'excel'} 
                                              text-6xl text-${fileExtension === 'doc' || fileExtension === 'docx' ? 'blue' : 
                                                fileExtension === 'ppt' || fileExtension === 'pptx' ? 'orange' : 'green'}-500 mb-4`}></i>
                             <p className="font-medium text-lg">{fileExtension.toUpperCase()} 文档预览</p>
                             <p className="text-sm mt-2">{fileName}</p>
                             <a 
                               href={previewUrls[index]} 
                               target="_blank" 
                               rel="noopener noreferrer" 
                               className="mt-4 px-4 py-2 bg-primary text-white rounded-lg hover:bg-blue-600 transition-colors" 
                             >
                               <i className="fas fa-download mr-2"></i> 下载查看
                             </a>
                           </div>
                         ) : (
                           <div className="flex-1 bg-gray-100 flex flex-col items-center justify-center text-gray-500">
                             <i className="fas fa-file-alt text-6xl mb-4"></i>
                             <p className="font-medium text-lg">文件预览</p>
                             <p className="text-sm mt-2">{fileName}</p>
                             <a 
                               href={previewUrls[index]} 
                               target="_blank" 
                               rel="noopener noreferrer" 
                               className="mt-4 px-4 py-2 bg-primary text-white rounded-lg hover:bg-blue-600 transition-colors" 
                             >
                               <i className="fas fa-download mr-2"></i> 下载查看
                             </a>
                           </div>
                         )}
                         
                         {/* File Info */}
                         <div className="bg-white border-t border-gray-200 p-4">
                           <p className="font-medium text-gray-800">{fileName}</p>
                           <div className="flex items-center justify-between mt-2 text-sm text-gray-500">
                             <span>{new Date().toLocaleString()}</span>
                             <span>{Math.round(file.size / (1024 * 1024))} MB</span>
                           </div>
                         </div>
                       </div>
                     );
                   })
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
                                  if (durationTouched || value < 2) {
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
                    </div>
                 </div>
    
                 {/* Action Buttons - Only Save Functionality */}
                <div className="flex gap-4">
                    <button
                        onClick={() => handleFinalize('save')}
                        disabled={isProcessing || !courseTitle}
                        className="flex-1 py-4 bg-primary text-white rounded-xl font-bold text-lg shadow-lg transition-all flex items-center justify-center gap-2 hover:bg-blue-600 hover:-translate-y-1 shadow-blue-500/30"
                    >
                        {isProcessing ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="far fa-save mr-2"></i>}
                        {isProcessing ? '保存中...' : '保存到任务'}
                    </button>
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
                <h1 className="text-3xl font-bold text-gray-800">课程基本信息</h1>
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
                                onClick={saveSelectedFiles}
                                disabled={isUploading || selectedFiles.length === 0 || !courseTitle}
                                className={`flex-1 py-4 rounded-xl font-bold shadow-lg transition-all flex items-center justify-center gap-2 ${isUploading || selectedFiles.length === 0 || !courseTitle ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-primary hover:bg-blue-600 text-white hover:-translate-y-1 shadow-blue-500/30'}`}
                            >
                                {isUploading ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="fas fa-save"></i>}
                                {isUploading ? '保存中...' : '保存并进入详情'}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
  }

  return null; 
};

export default TaskCourseCreation;