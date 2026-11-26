import React, { useState, useRef, useEffect } from 'react';
import { Course, Exam, Question, File as FileType } from '../../types';
import { generateExamQuestions } from '../../services/deepseekService';
import { fileApi, courseApi, departmentApi } from '../../services/apiService';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import ImageUploader from './ImageUploader';
import AIGenerateThumbnailModal from './AIGenerateThumbnailModal';
import CategoryTagSelector from './CategoryTagSelector';

// API基础URL配置 - 用于图片显示
const API_BASE_URL = '';

interface DepartmentOption {
    id: string;
    name: string;
    parent_id: string | null;
}

interface DepartmentTreeNode extends DepartmentOption {
    children: DepartmentTreeNode[];
}

interface FlatDepartmentNode extends DepartmentTreeNode {
    level: number;
}

const buildDepartmentTree = (
    departments: DepartmentOption[]
): DepartmentTreeNode[] => {
    const nodeMap = new Map<string, DepartmentTreeNode>();

    departments.forEach((department) => {
        nodeMap.set(department.id, {
            ...department,
            children: []
        });
    });

    const roots: DepartmentTreeNode[] = [];

    departments.forEach((department) => {
        const node = nodeMap.get(department.id);

        if (!node) {
            return;
        }

        if (department.parent_id && nodeMap.has(department.parent_id)) {
            nodeMap.get(department.parent_id)!.children.push(node);
        } else {
            roots.push(node);
        }
    });

    return roots;
};

const flattenDepartmentTree = (
    nodes: DepartmentTreeNode[],
    level = 0
): FlatDepartmentNode[] => {
    return nodes.flatMap((node) => [
        { ...node, level },
        ...flattenDepartmentTree(node.children, level + 1)
    ]);
};

const getDepartmentNames = (node: DepartmentTreeNode): string[] => {
    return [
        node.name,
        ...node.children.flatMap(getDepartmentNames)
    ];
};

interface DraftCourseEditModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (course: Course, exam?: Exam | null) => void;
    initialData: Course;
    initialExam?: Exam;
}

const DraftCourseEditModal: React.FC<DraftCourseEditModalProps> = ({ 
    isOpen, 
    onClose, 
    onSave, 
    initialData, 
    initialExam 
}) => {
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
  const [department, setDepartment] = useState('人事行政部');
  // New: Target departments (for department-based visibility)
  const [targetDepartments, setTargetDepartments] = useState<string[]>([]);
  // Visibility toggle for department sections
  const [isVisibleDepartmentsExpanded, setIsVisibleDepartmentsExpanded] = useState<boolean>(true);
  // Track original values for comparison
  const [originalTargetDepartments, setOriginalTargetDepartments] = useState<string[]>([]);
  const [isSavingDepartment, setIsSavingDepartment] = useState<boolean>(false);

  // 部门列表：接口失败时使用备用列表
  const DEFAULT_DEPARTMENTS = ['JLL-大物业', 'JLL-文演物业', '业务发展及合约部', '业务发展部-IT', '业务发展部-投资', '业务发展部-法务', '人事行政部', '人事行政部-人事', '人事行政部-行政', '副总经理室', '场地运营部', '多元化经营部', '市场营销部', '市场部', '总经理室', '文娱商务活动部', '演艺节目部', '舞台技术部', '财务部', '资产管理部', '资产管理部-工程', '资产管理部-物业', '资产管理部-租务', '雅辰-总经理室', '香港'];
  const [allDepartments, setAllDepartments] = useState<DepartmentOption[]>(
    () => DEFAULT_DEPARTMENTS.map((name, index) => ({
      id: `fallback-${index}`,
      name,
      parent_id: null
    }))
  );

  // 从后端加载最新部门列表（每次打开弹窗时刷新）
  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;

    departmentApi.getAllDepartments()
      .then((departments: any[]) => {
        const departmentRecords: DepartmentOption[] = Array.isArray(departments)
          ? departments
              .filter((dept: any) => dept?.name !== 'Default')
              .map((dept: any, index: number) => ({
                id: String(dept?.id || `api-${index}`),
                name: String(dept?.name || '').trim(),
                parent_id: dept?.parent_id
                  ? String(dept.parent_id)
                  : null
              }))
              .filter((dept: DepartmentOption) => Boolean(dept.name))
          : [];

        if (!cancelled && departmentRecords.length > 0) {
          setAllDepartments(departmentRecords);
        }
      })
      .catch((error: any) => {
        console.warn('加载部门列表失败，使用备用部门列表:', error);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen]);
  const [description, setDescription] = useState('');
  const [author, setAuthor] = useState(''); // Default will be set from currentUser
  const [duration, setDuration] = useState<number>(15);
  const [durationError, setDurationError] = useState<string>('');
  const [durationTouched, setDurationTouched] = useState<boolean>(false);
  // 下载控制和到期时间 - 默认为不可下载
  const [isDownloadable, setIsDownloadable] = useState<boolean>(false);
  const [originalIsDownloadable, setOriginalIsDownloadable] = useState<boolean>(false);
  const [isSavingDownloadable, setIsSavingDownloadable] = useState<boolean>(false);
  const [expiryDate, setExpiryDate] = useState<string>('');
  // 课程标签（多选，最多3个）
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);

  // Track original values for course basic info
  const [originalCourseTitle, setOriginalCourseTitle] = useState('');
  const [originalDepartment, setOriginalDepartment] = useState('人事行政部');
  const [originalSelectedTagIds, setOriginalSelectedTagIds] = useState<string[]>([]);
  const [originalAuthor, setOriginalAuthor] = useState('');
  const [originalDuration, setOriginalDuration] = useState<number>(15);
  const [originalDescription, setOriginalDescription] = useState('');
  const [isSavingBasicInfo, setIsSavingBasicInfo] = useState<boolean>(false);

  // Exam State
  const [includeExam, setIncludeExam] = useState(false); // Always false, exam feature is disabled
  const [questions, setQuestions] = useState<Question[]>([]);
  const [isGeneratingExam, setIsGeneratingExam] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [isCancelling, setIsCancelling] = useState(false);
  
  // Exam Generation Counts
  const [countChoice, setCountChoice] = useState(3);
  const [countTrueFalse, setCountTrueFalse] = useState(1);
  const [countFillInBlank, setCountFillInBlank] = useState(1);
  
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
  const [resultStatus, setResultStatus] = useState<'published' | 'draft' | 'processing'>('published');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadAbortController = useRef<AbortController | null>(null);

  // Cover Image State
  const [thumbnailUrl, setThumbnailUrl] = useState<string>('');
  const [thumbnailPreviewUrl, setThumbnailPreviewUrl] = useState<string | null>(null);
  const [isUploadingThumbnail, setIsUploadingThumbnail] = useState(false);

  // AI Generate Thumbnail Modal State
  const [isAIGenerateModalOpen, setIsAIGenerateModalOpen] = useState(false);

  // 新增：继续添加资源相关状态
  const [isAddingMoreResources, setIsAddingMoreResources] = useState(false);
  const [additionalFiles, setAdditionalFiles] = useState<File[]>([]);
  const [additionalFileIds, setAdditionalFileIds] = useState<string[]>([]);
  const [additionalPreviewUrls, setAdditionalPreviewUrls] = useState<string[]>([]);
  const additionalFileInputRef = useRef<HTMLInputElement>(null);

  // 删除课程资源相关状态
  const [deletingFileIndex, setDeletingFileIndex] = useState<number | null>(null);

  const departmentTree = buildDepartmentTree(allDepartments);
  const visibleDepartmentNames = allDepartments.map(
    (department) => department.name
  );

  const allDepartmentsSelected =
    visibleDepartmentNames.length > 0 &&
    visibleDepartmentNames.every((name) =>
      targetDepartments.includes(name)
    );

  const toggleDepartment = (
    node: DepartmentTreeNode,
    checked: boolean
  ) => {
    const names = getDepartmentNames(node);

    setTargetDepartments((currentDepartments) => {
      const nextDepartments = new Set(currentDepartments);

      names.forEach((name) => {
        if (checked) {
          nextDepartments.add(name);
        } else {
          nextDepartments.delete(name);
        }
      });

      return Array.from(nextDepartments);
    });
  };

  const renderDepartmentNode = (
    node: DepartmentTreeNode,
    level = 0
  ): React.ReactNode => {
    const nodeNames = getDepartmentNames(node);
    const selectedCount = nodeNames.filter((name) =>
      targetDepartments.includes(name)
    ).length;
    const checked = selectedCount === nodeNames.length;
    const indeterminate =
      selectedCount > 0 && selectedCount < nodeNames.length;

    return (
      <React.Fragment key={`visible-${node.id}`}>
        <div
          className="flex items-center gap-3 min-w-0"
          style={{ paddingLeft: `${level * 20}px` }}
        >
          <input
            type="checkbox"
            id={`dept-visible-${node.id}`}
            checked={checked}
            ref={(element) => {
              if (element) {
                element.indeterminate = indeterminate;
              }
            }}
            onChange={(event) =>
              toggleDepartment(node, event.target.checked)
            }
            className="w-4 h-4 flex-shrink-0 text-primary focus:ring-primary border-gray-300 rounded"
          />
          <label
            htmlFor={`dept-visible-${node.id}`}
            className={`text-sm text-gray-700 break-words ${
              node.children.length > 0 ? 'font-semibold' : ''
            }`}
          >
            {node.name}
          </label>
        </div>

        {node.children.map((child) =>
          renderDepartmentNode(child, level + 1)
        )}
      </React.Fragment>
    );
  };

  // Set default author and department from current user when component mounts
  useEffect(() => {
    if (currentUser && initialData) {
      setAuthor(currentUser.name || '管理员');
      setDepartment(currentUser.department);
    }
  }, [currentUser, initialData]);

  // Load Initial Data (for Editing Drafts)
  useEffect(() => {
    if (initialData) {
        setCourseTitle(initialData.title);
        setDepartment(initialData.department || '人事行政部');
        setDescription(initialData.description || '');
        setAuthor(initialData.author);
        setDuration(Number(initialData.duration));
        setFileType(initialData.type);

        // Load thumbnail/cover image
        if (initialData.thumbnail) {
            setThumbnailUrl(initialData.thumbnail);
        }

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

        // 加载KS文件夹ID
        if (initialData.ksFolderId) {
            setKsFolderId(initialData.ksFolderId);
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
        // 加载isDownloadable状态 - 优先从课程对象的isDownloadable属性加载
        // 后端会将关联文件的isDownloadable映射到课程对象上
        let loadedIsDownloadable = false;
        if (initialData.isDownloadable !== undefined) {
            loadedIsDownloadable = initialData.isDownloadable;
        } else if (initialData.file && initialData.file.isDownloadable !== undefined) {
            loadedIsDownloadable = initialData.file.isDownloadable;
        } else if (initialData.files && initialData.files.length > 0 && initialData.files[0].isDownloadable !== undefined) {
            loadedIsDownloadable = initialData.files[0].isDownloadable;
        }
        setIsDownloadable(loadedIsDownloadable);
        setOriginalIsDownloadable(loadedIsDownloadable);
        // 加载面向部门
        if (initialData.targetDepartments || initialData.target_departments) {
            setTargetDepartments(initialData.targetDepartments || initialData.target_departments || []);
        } else {
            setTargetDepartments([]);
        }

        // 保存原始值用于比较
        setOriginalTargetDepartments(initialData.targetDepartments || initialData.target_departments || []);

        // 加载课程标签
        if (initialData.tags && initialData.tags.length > 0) {
            const tagIds = initialData.tags.map(t => t.id);
            setSelectedTagIds(tagIds);
            setOriginalSelectedTagIds(tagIds);
        } else {
            setSelectedTagIds([]);
            setOriginalSelectedTagIds([]);
        }

        // 保存课程基本信息的原始值
        setOriginalCourseTitle(initialData.title || '');
        setOriginalDepartment(initialData.department || '人事行政部');
        setOriginalAuthor(initialData.author || '');
        setOriginalDuration(Number(initialData.duration) || 15);
        setOriginalDescription(initialData.description || '');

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

  // Remove uploaded file (local only, before saving)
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

  // Delete existing course resource (from server and KS)
  const handleDeleteCourseResource = async (index: number) => {
    const fileId = fileIds[index];
    if (!fileId) {
      showNotification('文件ID不存在', 'error');
      return;
    }

    // Confirm deletion
    if (!confirm(`确定要删除课程资源 "${uploadedFiles[index]?.name || '未命名文件'}" 吗？\n\n此操作将同时删除知识库中的关联文件，且不可恢复。`)) {
      return;
    }

    setDeletingFileIndex(index);

    try {
      // Call API to delete file (this will also delete from KS)
      const deleteResult: any = await fileApi.deleteFile(fileId);

      // Update local state after successful deletion
      const newFiles = [...uploadedFiles];
      const newFileIds = [...fileIds];
      const newPreviewUrls = [...previewUrls];
      newFiles.splice(index, 1);
      newFileIds.splice(index, 1);
      newPreviewUrls.splice(index, 1);
      setUploadedFiles(newFiles);
      setFileIds(newFileIds);
      setPreviewUrls(newPreviewUrls);

      // Also update the course to remove the file association
      if (initialData?.id) {
        const updatedCourseData = {
          ...initialData,
          thumbnail: getCurrentThumbnail(),
          fileIds: newFileIds
        };
        await onSave(updatedCourseData, undefined);
      }

      if (deleteResult?.warning) {
        showNotification(deleteResult.warning, 'warning');
      } else {
        showNotification('课程资源已删除', 'success');
      }
    } catch (error: any) {
      console.error('Failed to delete course resource:', error);
      showNotification(error.message || '删除课程资源失败', 'error');
    } finally {
      setDeletingFileIndex(null);
    }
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
        initialData.id || '0', // 使用初始课程ID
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

  // 新增：处理继续添加资源时的文件选择
  const handleAdditionalFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const newFiles = Array.from(files);
      // Limit to 10 files total for additional files
      const combinedFiles = [...additionalFiles, ...newFiles].slice(0, 10);
      setAdditionalFiles(combinedFiles);
    }
  };

  // 新增：移除已选择的额外文件
  const removeAdditionalFile = (index: number) => {
    const newFiles = [...additionalFiles];
    newFiles.splice(index, 1);
    setAdditionalFiles(newFiles);
  };

  // 新增：上传额外资源文件（用于已发布课程继续添加资源）
  const uploadAdditionalFiles = async () => {
    if (additionalFiles.length === 0) {
      showNotification('请先选择要上传的文件', 'warning');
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
    const totalSize = additionalFiles.reduce((sum, file) => sum + file.size, 0);
    setTotalBytes(totalSize);
    
    // Create AbortController for cancellation
    uploadAbortController.current = new AbortController();
    
    try {
      // 使用课程已有的KS文件夹ID或创建新的
      const effectiveKsFolderId = initialData.ksFolderId || ksFolderId;
      
      // 调用批量上传API，传入课程名称和KS文件夹ID
      const uploadResult = await fileApi.uploadMultipleFiles(
        additionalFiles, 
        initialData.id, // 使用课程ID
        initialData.title, // 课程名称
        effectiveKsFolderId || '019ce501-95ac-72af-a7f1-5f5f686e5c51', // 使用已有的KS文件夹ID或默认父文件夹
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
      
      // 更新额外文件状态
      setAdditionalFileIds(prev => [...prev, ...uploadResult.fileIds]);
      setAdditionalPreviewUrls(prev => [...prev, ...uploadResult.fileUrls]);
      
      // 合并新文件到现有文件列表
      setFileIds(prev => [...prev, ...uploadResult.fileIds]);
      setPreviewUrls(prev => [...prev, ...uploadResult.fileUrls]);
      setUploadedFiles(prev => [...prev, ...additionalFiles.map(f => ({ name: f.name } as File))]);
      
      // 清空选择
      setAdditionalFiles([]);
      
      // Save the KS folder ID returned from the server
      if (uploadResult.ksFolderId && !ksFolderId) {
        setKsFolderId(uploadResult.ksFolderId);
      }
      
      setIsUploading(false);
      setIsAddingMoreResources(false); // 关闭添加资源模式
      showNotification(`成功添加 ${additionalFiles.length} 个课程资源`, 'success');
      
      // 立即更新课程，将新文件关联到课程
      await updateCourseWithNewFiles(uploadResult.fileIds);
    } catch (error: any) {
      console.error('Additional file upload failed:', error);
      setIsUploading(false);
      showNotification(error.message || '文件上传失败', 'error');
    } finally {
      // Clear AbortController
      uploadAbortController.current = null;
    }
  };

  // 当前应保存的封面：优先使用刚上传的地址/裁剪预览，避免局部保存时
  // 用 initialData 里的旧封面把新上传的封面覆盖掉。
  const getCurrentThumbnail = () =>
    thumbnailUrl || thumbnailPreviewUrl || initialData?.thumbnail || '/default-course.png';

  // 新增：更新课程，关联新上传的文件
  const updateCourseWithNewFiles = async (newFileIds: string[]) => {
    try {
      // 合并现有的fileIds和新的fileIds
      const allFileIds = [...fileIds, ...newFileIds];

      const courseData = {
        ...initialData,
        thumbnail: getCurrentThumbnail(),
        fileIds: allFileIds,
        isDownloadable: isDownloadable
      };
      
      // 调用onSave来更新课程
      await onSave(courseData, undefined);
      showNotification('课程资源已更新', 'success');
    } catch (error) {
      console.error('Failed to update course with new files:', error);
      showNotification('课程更新失败，但文件已上传', 'warning');
    }
  };

  // 检查部门可见性是否有变化
  const hasDepartmentChanges = (): boolean => {
    return JSON.stringify(targetDepartments.sort()) !== JSON.stringify(originalTargetDepartments.sort());
  };

  // 保存部门可见性设置
  const handleSaveDepartmentVisibility = async () => {
    try {
      setIsSavingDepartment(true);
      const courseData = {
        ...initialData,
        thumbnail: getCurrentThumbnail(),
        target_departments: targetDepartments,
        targetDepartments: targetDepartments
      };

      await onSave(courseData, undefined);

      // 更新原始值
      setOriginalTargetDepartments([...targetDepartments]);

      showNotification('部门可见性设置已保存', 'success');
    } catch (error) {
      console.error('Failed to save department visibility:', error);
      showNotification('保存部门可见性设置失败', 'error');
    } finally {
      setIsSavingDepartment(false);
    }
  };

  // 检查下载状态是否有变化
  const hasDownloadableChanges = (): boolean => {
    return isDownloadable !== originalIsDownloadable;
  };

  // 保存下载设置
  const handleSaveDownloadable = async () => {
    try {
      setIsSavingDownloadable(true);
      const courseData = {
        ...initialData,
        thumbnail: getCurrentThumbnail(),
        isDownloadable: isDownloadable
      };

      await onSave(courseData, undefined);

      // 更新原始值
      setOriginalIsDownloadable(isDownloadable);

      showNotification('下载设置已保存', 'success');
    } catch (error) {
      console.error('Failed to save downloadable setting:', error);
      showNotification('保存下载设置失败', 'error');
    } finally {
      setIsSavingDownloadable(false);
    }
  };

  // 检查课程基本信息是否有变化
  const hasBasicInfoChanges = (): boolean => {
    const tagsChanged = 
      selectedTagIds.length !== originalSelectedTagIds.length ||
      selectedTagIds.some((id, index) => id !== originalSelectedTagIds[index]);
    return (
      courseTitle !== originalCourseTitle ||
      department !== originalDepartment ||
      tagsChanged ||
      author !== originalAuthor ||
      duration !== originalDuration ||
      description !== originalDescription
    );
  };

  // 保存课程基本信息
  const handleSaveBasicInfo = async () => {
    try {
      setIsSavingBasicInfo(true);
      const courseData = {
        ...initialData,
        thumbnail: getCurrentThumbnail(),
        title: courseTitle,
        department: department,
        tags: selectedTagIds.map(id => ({ id, name: '', color: '', createdBy: '', usageCount: 0, createdAt: '', updatedAt: '' })),
        author: author,
        duration: duration,
        description: description
      };

      await onSave(courseData, undefined);

      // 更新原始值
      setOriginalCourseTitle(courseTitle);
      setOriginalDepartment(department);
      setOriginalSelectedTagIds(selectedTagIds);
      setOriginalAuthor(author);
      setOriginalDuration(duration);
      setOriginalDescription(description);

      showNotification('课程基本信息已保存', 'success');
    } catch (error) {
      console.error('Failed to save basic info:', error);
      showNotification('保存课程基本信息失败', 'error');
    } finally {
      setIsSavingBasicInfo(false);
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

  // 3. Finalize (Publish or Draft)
  const handleFinalize = async (status: 'published' | 'draft' | 'processing') => {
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
        
        // Use default thumbnail - use uploaded thumbnail or default course image
        // Priority: 1. newly uploaded thumbnail (thumbnailUrl) 2. preview thumbnail 3. existing thumbnail 4. default
        const finalThumbnailUrl = getCurrentThumbnail();
        
        const newCourse: Course = {
            id: initialData?.id || '', // Empty string for new courses
            title: courseTitle,
            thumbnail: finalThumbnailUrl, // Use the final determined thumbnail URL
            duration: duration,
            author: author,
            status: status, // processing corresponds to pending approval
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
            ksFolderId: ksFolderId || initialData?.ksFolderId, // Include the KS folder ID that was created during file upload
            tags: selectedTagIds.map(id => ({ id, name: '', color: '', createdBy: '', usageCount: 0, createdAt: '', updatedAt: '' })) // 课程标签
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
        showNotification('保存课程失败，请重试', 'error');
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
      // 重置新增资源相关状态
      setIsAddingMoreResources(false);
      setAdditionalFiles([]);
      setAdditionalFileIds([]);
      setAdditionalPreviewUrls([]);
      onClose();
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

  // Handle thumbnail/cover image upload
  const handleThumbnailUpload = async (file: File) => {
    if (!file) return;

    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      showNotification('只支持 JPG、PNG、GIF、WEBP 格式的图片', 'error');
      return;
    }

    // Validate file size (5MB limit)
    if (file.size > 5 * 1024 * 1024) {
      showNotification('图片大小不能超过 5MB', 'error');
      return;
    }

    setIsUploadingThumbnail(true);

    try {
      console.log('Starting thumbnail upload...');

      // Use the uploadCourseThumbnail method from courseApi
      const data = await courseApi.uploadCourseThumbnail(file, (progress, uploaded, total) => {
        console.log(`Thumbnail upload progress: ${progress}% (${uploaded}/${total} bytes)`);
      });

      console.log('Thumbnail upload response data:', data);

      // request() 已经把后端返回的 { success, data } 解包成 data，
      // 这里不能再取 data.data，否则会是 undefined。
      const imageUrl = data?.imageUrl || data?.data?.imageUrl;
      if (!imageUrl) {
        throw new Error('服务器未返回图片地址');
      }

      // Update thumbnail URL
      setThumbnailUrl(imageUrl);
      showNotification('封面图上传成功', 'success');
    } catch (error) {
      console.error('Failed to upload thumbnail:', error);
      showNotification(`封面图上传失败: ${error instanceof Error ? error.message : '未知错误'}`, 'error');
    } finally {
      setIsUploadingThumbnail(false);
    }
  };

  // Handle AI generated thumbnail
  const handleAIGeneratedThumbnail = (imageUrl: string) => {
    setThumbnailUrl(imageUrl);
    showNotification('AI封面图已应用', 'success');
  };

  // 判断课程是否已发布
  const isPublished = initialData?.status === 'published';

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4 pt-20">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl max-h-[80vh] overflow-y-auto">
        {/* Modal Header */}
        {currentStep !== 'success' && (
          <div className="flex items-center justify-between p-6 border-b border-gray-200 sticky top-0 bg-white z-10">
            <h2 className="text-xl font-bold text-gray-800">
              {currentStep === 'upload' && '上传课程资源'}
              {currentStep === 'basic' && '填写课程名称'}
              {currentStep === 'details' && (isAddingMoreResources ? '继续添加课程资源' : '编辑课程信息')}
            </h2>
            <button 
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        )}

        {/* Modal Content */}
        <div className="p-6">
          {/* --- Render: Success Step --- */}
          {currentStep === 'success' && (
            <div className="flex flex-col items-center justify-center p-10">
                <div className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6 shadow-sm animate-bounce-short ${resultStatus === 'published' ? 'bg-green-50 text-green-500' : 'bg-gray-100 text-gray-500'}`}>
                    <i className={`fas ${resultStatus === 'published' ? 'fa-check' : 'fa-save'} text-4xl`}></i>
                </div>
                
                <h2 className="text-2xl font-bold text-gray-800 mb-3">
                    {resultStatus === 'published' ? '发布成功!' : '草稿已保存'}
                </h2>
                
                <p className="text-gray-500 mb-8 leading-relaxed text-center">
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
                    className="w-full max-w-md py-3.5 bg-primary hover:bg-blue-600 text-white rounded-xl font-medium transition-all shadow-sm hover:shadow-md flex items-center justify-center gap-2 group"
                >
                    完成
                </button>
            </div>
          )}

          {/* --- Render: Upload Step --- */}
          {currentStep === 'upload' && (
              <div className="flex flex-col items-center justify-center">
                 <div className="mb-8 text-center">
                    <h1 className="text-3xl font-bold text-gray-800">课程资源发布</h1>
                    <p className="text-gray-500 mt-2">支持视频、PDF文件上传，上传后需经管理员审核，快速构建企业知识库</p>
                 </div>

                 <div className="w-full max-w-2xl">
                    <div 
                      className="w-full bg-white rounded-3xl border-2 border-dashed border-gray-300 hover:border-primary/50 transition-all p-16 flex flex-col items-center justify-center cursor-pointer group hover:bg-blue-50/10 shadow-sm"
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
                             <h3 className="text-2xl font-bold text-gray-800 mb-2 group-hover:text-primary transition-colors">点击此处上传文件</h3>
                             <p className="text-gray-500 mb-8">上传文件最大支持500MB，一次最多上传10个文件</p>
                             <button className="px-8 py-3 bg-primary text-white rounded-full font-medium shadow-lg shadow-blue-500/20 hover:shadow-blue-500/40 hover:-translate-y-1 transition-all">
                              选择文件
                             </button>
                          </>
                       )}
                    </div>

                    {/* Selected Files List */}
                    {selectedFiles.length > 0 && (
                      <div className="w-full mt-8 bg-white rounded-3xl border border-gray-200 p-6 shadow-sm">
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
                        <div className="mt-6 flex justify-end gap-4">
                          <button 
                            onClick={onClose}
                            className="px-6 py-3 bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 rounded-xl font-medium transition-all"
                          >
                            取消
                          </button>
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
          )}

          {/* --- Render: Basic Info Step ---  */}
          {currentStep === 'basic' && (
              <div className="flex flex-col items-center justify-center">
                  <div className="mb-8 text-center">
                      <h1 className="text-3xl font-bold text-gray-800">课程资源发布</h1>
                      <p className="text-gray-500 mt-2">为您的课程命名，以便更好地组织和管理</p>
                  </div>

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
                                  disabled={!courseTitle || isUploading}
                                  className={`flex-1 py-4 rounded-xl font-bold shadow-lg transition-all flex items-center justify-center gap-2 ${isUploading || !courseTitle
                                      ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                                      : 'bg-primary hover:bg-blue-600 text-white hover:-translate-y-1 shadow-blue-500/30'}`}
                              >
                                  {isUploading ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="fas fa-arrow-right"></i>}
                                  {isUploading ? '上传中...' : selectedFiles.length > 0 ? '上传并继续' : '下一步'}
                              </button>
                          </div>
                      </div>
                  </div>
              </div>
          )}

          {/* --- Render: Details Step --- */}
          {currentStep === 'details' && (
              <div className="flex flex-col h-full">
                 <div className="mb-6 flex items-center gap-2">
                    <h2 className="text-xl font-bold text-gray-800">
                      {isAddingMoreResources 
                        ? '继续添加课程资源' 
                        : `编辑课程信息 ${initialData && <span className="text-xs font-normal text-orange-500 border border-orange-200 bg-orange-50 px-2 py-0.5 rounded ml-2">编辑草稿</span>}`
                      }
                    </h2>
                    {isPublished && !isAddingMoreResources && (
                      <span className="px-2 py-0.5 bg-green-100 text-green-700 text-xs rounded-full">
                        <i className="fas fa-check-circle mr-1"></i>已发布
                      </span>
                    )}
                 </div>

                 <div className="flex flex-col gap-6">
                    {/* Top: Document Preview or Add More Resources UI */}
                    <div className="w-full bg-gray-50 rounded-2xl overflow-hidden shadow-sm border border-gray-200 relative flex flex-col">
                       {isAddingMoreResources ? (
                         // 继续添加资源模式
                         <div className="p-6">
                            <div className="mb-4">
                              <h3 className="text-lg font-bold text-gray-800 mb-2">
                                <i className="fas fa-plus-circle text-primary mr-2"></i>
                                添加更多课程资源
                              </h3>
                              <p className="text-sm text-gray-500">
                                新上传的资源将被添加到现有课程中，不会覆盖原有资源。文件将上传到KnowledgeStack的关联文件夹中。
                              </p>
                            </div>

                            {/* 文件上传区域 */}
                            {!isUploading && additionalFiles.length === 0 && (
                              <div 
                                className="w-full bg-white rounded-2xl border-2 border-dashed border-gray-300 hover:border-primary/50 transition-all p-8 flex flex-col items-center justify-center cursor-pointer group hover:bg-blue-50/10"
                                onClick={() => additionalFileInputRef.current?.click()}
                              >
                                <input 
                                  type="file" 
                                  ref={additionalFileInputRef} 
                                  className="hidden" 
                                  accept=".mp4,.mov,.pdf,.ppt,.pptx,.docx"
                                  multiple
                                  onChange={handleAdditionalFileChange}
                                />
                                <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mb-4 group-hover:scale-110 transition-transform duration-300">
                                  <i className="fas fa-cloud-upload-alt text-4xl text-primary"></i>
                                </div>
                                <h3 className="text-xl font-bold text-gray-800 mb-2 group-hover:text-primary transition-colors">点击选择要添加的文件</h3>
                                <p className="text-gray-500 text-sm">支持视频、PDF等格式，最多10个文件</p>
                              </div>
                            )}

                            {/* 已选择的额外文件列表 */}
                            {additionalFiles.length > 0 && !isUploading && (
                              <div className="bg-white rounded-xl border border-gray-200 p-4 mb-4">
                                <h4 className="text-sm font-bold text-gray-700 mb-3">
                                  <i className="fas fa-file-alt text-primary mr-2"></i>
                                  已选择的文件 ({additionalFiles.length})
                                </h4>
                                <div className="space-y-2 max-h-40 overflow-y-auto">
                                  {additionalFiles.map((file, index) => (
                                    <div key={index} className="flex items-center justify-between bg-gray-50 p-3 rounded-lg border border-gray-200">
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
                                        onClick={() => removeAdditionalFile(index)}
                                        className="text-red-500 hover:text-red-700 p-2"
                                      >
                                        <i className="fas fa-trash"></i>
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* 上传进度显示 */}
                            {isUploading && (
                              <div className="bg-white rounded-xl border border-gray-200 p-6">
                                <div className="text-center mb-6">
                                  <div className="w-16 h-16 border-4 border-blue-100 border-t-primary rounded-full animate-spin mb-4 mx-auto"></div>
                                  <h3 className="text-lg font-bold text-gray-800">正在上传资源...</h3>
                                  <p className="text-gray-500 mt-1">{formatBytes(totalBytes)} 文件</p>
                                </div>
                                
                                {/* 进度条 */}
                                <div className="w-full space-y-2 mb-4">
                                  <div className="flex justify-between text-sm">
                                    <span className="text-gray-600">上传进度</span>
                                    <span className="font-medium text-primary">{Math.round(uploadProgress)}%</span>
                                  </div>
                                  <div className="w-full bg-gray-200 rounded-full h-3">
                                    <div 
                                      className="bg-gradient-to-r from-blue-500 to-purple-500 h-3 rounded-full transition-all duration-300 ease-out" 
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
                              </div>
                            )}

                            {/* 操作按钮 */}
                            <div className="flex gap-3 mt-4">
                              <button
                                onClick={() => {
                                  setIsAddingMoreResources(false);
                                  setAdditionalFiles([]);
                                }}
                                className="flex-1 py-3 bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 rounded-xl font-bold transition-all"
                              >
                                <i className="fas fa-arrow-left mr-2"></i> 返回
                              </button>
                              {additionalFiles.length > 0 && !isUploading && (
                                <button
                                  onClick={uploadAdditionalFiles}
                                  disabled={isUploading}
                                  className="flex-1 py-3 bg-primary hover:bg-blue-600 text-white rounded-xl font-bold shadow-lg transition-all flex items-center justify-center gap-2"
                                >
                                  <i className="fas fa-upload"></i>
                                  开始上传 ({additionalFiles.length}个文件)
                                </button>
                              )}
                              {additionalFiles.length === 0 && !isUploading && (
                                <button
                                  onClick={() => additionalFileInputRef.current?.click()}
                                  className="flex-1 py-3 bg-primary hover:bg-blue-600 text-white rounded-xl font-bold shadow-lg transition-all flex items-center justify-center gap-2"
                                >
                                  <i className="fas fa-plus"></i>
                                  选择文件
                                </button>
                              )}
                            </div>
                         </div>
                       ) : (
                         // 普通预览模式
                         <>
                           <div className="px-4 py-3 bg-gray-100 border-b border-gray-200 flex items-center justify-between">
                              <span className="text-sm font-medium text-gray-700">
                                <i className="fas fa-eye mr-2 text-gray-500"></i>文档预览
                              </span>
                              <span className="text-xs text-gray-500">{uploadedFiles[0]?.name || initialData?.title || '课程文档'}</span>
                           </div>
                           <div className="h-64 flex items-center justify-center">
                             {previewUrls.length > 0 ? (
                               fileType === 'video' ? (
                                 <video src={previewUrls[0]} controls className="w-full h-full object-contain bg-black" />
                               ) : (
                                 <div className="flex flex-col items-center justify-center text-gray-500">
                                     <i className="fas fa-file-pdf text-6xl text-red-500 mb-4"></i>
                                     <p className="font-medium text-lg">文档预览模式</p>
                                     <p className="text-sm text-gray-400 mt-1">{uploadedFiles[0]?.name || initialData?.title}</p>
                                 </div>
                               )
                             ) : (
                               <div className="flex flex-col items-center justify-center text-gray-500">
                                 <i className="fas fa-file-alt text-6xl mb-4 text-gray-300"></i>
                                 <p className="font-medium text-lg">无文件预览</p>
                               </div>
                             )}
                           </div>
                         </>
                       )}
                    </div>

                    {/* Bottom: Form */}
                    {!isAddingMoreResources && (
                      <div className="w-full flex flex-col gap-6">
                       <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
                          <div className="space-y-5">
                             {/* 已上传文件列表（仅对已发布课程显示） */}
                             {isPublished && fileIds.length > 0 && (
                               <div className="bg-blue-50 rounded-xl p-4 border border-blue-100">
                                 <div className="flex items-center justify-between mb-3">
                                   <h4 className="text-sm font-bold text-gray-800">
                                     <i className="fas fa-folder-open text-blue-500 mr-2"></i>
                                     现有课程资源 ({fileIds.length}个文件)
                                   </h4>
                                   <button
                                     onClick={() => setIsAddingMoreResources(true)}
                                     className="px-3 py-1.5 bg-primary hover:bg-blue-600 text-white text-sm rounded-lg transition-all flex items-center gap-1"
                                   >
                                     <i className="fas fa-plus"></i>
                                     继续添加资源
                                   </button>
                                 </div>
                                 <div className="space-y-2 max-h-32 overflow-y-auto">
                                   {uploadedFiles.map((file, index) => (
                                     <div key={index} className="flex items-center justify-between bg-white p-2 rounded-lg border border-blue-100">
                                       <div className="flex items-center gap-2">
                                         <i className="fas fa-file text-blue-400"></i>
                                         <span className="text-sm text-gray-700 truncate max-w-xs">{file.name}</span>
                                       </div>
                                       <div className="flex items-center gap-2">
                                         <span className="text-xs text-green-600">
                                           <i className="fas fa-check mr-1"></i>已上传
                                         </span>
                                         <button
                                           onClick={() => handleDeleteCourseResource(index)}
                                           disabled={deletingFileIndex === index}
                                           className={`text-xs px-2 py-1 rounded transition-all ${
                                             deletingFileIndex === index
                                               ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                                               : 'bg-red-50 text-red-500 hover:bg-red-100 hover:text-red-600'
                                           }`}
                                           title="删除课程资源"
                                         >
                                           {deletingFileIndex === index ? (
                                             <i className="fas fa-spinner fa-spin"></i>
                                           ) : (
                                             <><i className="fas fa-trash-alt mr-1"></i>删除</>
                                           )}
                                         </button>
                                       </div>
                                     </div>
                                   ))}
                                 </div>
                               </div>
                             )}

                             {/* Cover Image Upload */}
                             <div>
                                <label className="block text-sm font-bold text-gray-700 mb-3">课程封面图</label>
                                <div className="space-y-3">
                                  {/* Image Preview */}
                                  <div className="flex items-center gap-3">
                                    <img
                                      src={thumbnailUrl
                                        ? `${API_BASE_URL}${thumbnailUrl}`
                                        : thumbnailPreviewUrl
                                          ? thumbnailPreviewUrl
                                          : '/default-course.png'}
                                      alt={courseTitle || '课程封面'}
                                      className="w-32 h-20 object-contain rounded-lg border border-gray-200 bg-gray-100"
                                      onError={(e) => {
                                        const target = e.target as HTMLImageElement;
                                        if (target.src.includes('/default-course.png')) return;
                                        target.src = '/default-course.png';
                                      }}
                                    />
                                    {(thumbnailUrl || thumbnailPreviewUrl) && (
                                      <button
                                        onClick={() => {
                                          setThumbnailUrl('');
                                          setThumbnailPreviewUrl(null);
                                        }}
                                        className="text-red-500 hover:text-red-700 text-sm"
                                      >
                                        <i className="fas fa-trash-alt mr-1"></i>移除图片
                                      </button>
                                    )}
                                  </div>

                                  {/* Image Upload Options */}
                                  {!thumbnailUrl && (
                                    <div className="flex flex-col gap-3">
                                      <div className="flex gap-3">
                                        <div className="flex-1">
                                          <ImageUploader
                                            onImageSelect={(file, previewUrl) => {
                                              setThumbnailPreviewUrl(previewUrl);
                                              handleThumbnailUpload(file);
                                            }}
                                            maxWidth={1200}
                                            maxHeight={800}
                                            maxSizeMB={2}
                                          />
                                        </div>
                                        <button
                                          onClick={() => setIsAIGenerateModalOpen(true)}
                                          className="px-4 py-2 bg-gradient-to-r from-purple-600 to-blue-600 text-white rounded-lg font-medium hover:from-purple-700 hover:to-blue-700 transition-all flex items-center gap-2 whitespace-nowrap"
                                        >
                                          <i className="fas fa-magic"></i>
                                          AI生成封面
                                        </button>
                                      </div>
                                    </div>
                                  )}

                                  {/* Upload Progress */}
                                  {isUploadingThumbnail && (
                                    <div className="mt-3 text-sm text-gray-600">
                                      <i className="fas fa-spinner fa-spin mr-2"></i> 上传中...
                                    </div>
                                  )}
                                </div>
                             </div>

                             <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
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
                                     {Array.from(new Set([
                                       ...allDepartments.map(dept => dept.name),
                                       // 保留课程当前部门，避免编辑旧课程时值不在选项里
                                       ...(department ? [department] : [])
                                     ]))
                                       .filter(name => name && name !== 'Default')
                                       .map(dept => (
                                         <option key={dept} value={dept}>{dept}</option>
                                       ))}
                                  </select>
                               </div>
                             </div>

                             {/* 课程标签选择 */}
                             <div>
                                <label className="block text-sm font-bold text-gray-700 mb-2">课程标签</label>
                                <CategoryTagSelector
                                  selectedTagIds={selectedTagIds}
                                  onChange={(tagIds) => {
                                    // 仅更新本地状态，保存课程时由 App.handleSaveCourse
                                    // 统一提交，避免每次点击都发起一次替换请求。
                                    setSelectedTagIds(tagIds);
                                  }}
                                />
                             </div>

                             <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                <div>
                                    <label className="block text-sm font-bold text-gray-700 mb-1.5">讲师/负责人</label>
                                    <input
                                      type="text"
                                      value={author}
                                      onChange={(e) => setAuthor(e.target.value)}
                                      className="w-full px-4 py-2.5 border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                                      placeholder="请输入讲师或负责人姓名"
                                    />
                                </div>
                                <div>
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
                                      placeholder="最低2分钟"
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
                                  className="w-full px-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none h-24 resize-none"
                                  placeholder="请输入课程的主要内容和学习目标..."
                                ></textarea>
                             </div>

                             {/* 保存按钮 - 课程基本信息下方 */}
                             {initialData?.id && hasBasicInfoChanges() && (
                               <div className="pt-4 border-t border-gray-200">
                                 <button
                                   onClick={handleSaveBasicInfo}
                                   disabled={isSavingBasicInfo}
                                   className={`w-full py-3 text-white rounded-xl font-medium transition-all flex items-center justify-center gap-2 ${isSavingBasicInfo ? 'bg-gray-400 cursor-not-allowed' : 'bg-primary hover:bg-blue-600 shadow-lg shadow-blue-500/30'}`}
                                 >
                                   {isSavingBasicInfo ? (
                                     <>
                                       <i className="fas fa-circle-notch fa-spin"></i>
                                       保存中，请稍候...
                                     </>
                                   ) : (
                                     <>
                                       <i className="fas fa-save"></i>
                                       保存课程基本信息
                                     </>
                                   )}
                                 </button>
                               </div>
                             )}

                             {/* 下载控制 */}
                             <div className="bg-green-50 p-4 rounded-xl border border-green-100">
                               <div className="flex items-center justify-between cursor-pointer hover:bg-green-100/50 transition-colors -m-4 p-4 rounded-xl"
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

                               {/* 保存按钮 - 下载设置下方 */}
                               {initialData?.id && hasDownloadableChanges() && (
                                 <div className="mt-4 pt-4 border-t border-green-200">
                                   <button
                                     onClick={handleSaveDownloadable}
                                     disabled={isSavingDownloadable}
                                     className={`w-full py-3 text-white rounded-xl font-medium transition-all flex items-center justify-center gap-2 ${isSavingDownloadable ? 'bg-gray-400 cursor-not-allowed' : 'bg-primary hover:bg-blue-600 shadow-lg shadow-blue-500/30'}`}
                                   >
                                     {isSavingDownloadable ? (
                                       <>
                                         <i className="fas fa-circle-notch fa-spin"></i>
                                         保存中，请稍候...
                                       </>
                                     ) : (
                                       <>
                                         <i className="fas fa-save"></i>
                                         保存下载设置
                                       </>
                                     )}
                                   </button>
                                 </div>
                               )}
                             </div>

                             {/* 目标部门选择 */}
                             <div>
                               <div className="flex items-center justify-between mb-1.5">
                                 <label className="block text-sm font-bold text-gray-700">部门可见性控制</label>
                               </div>

                               {/* 可见部门 - 可展开/收起 */}
                               <div className="mb-3 bg-blue-50 p-4 rounded-xl border border-blue-100">
                                 <div
                                   className="flex items-center justify-between cursor-pointer"
                                   onClick={() => setIsVisibleDepartmentsExpanded(!isVisibleDepartmentsExpanded)}
                                 >
                                   <div className="flex items-center gap-2">
                                     <i className="fas fa-eye text-blue-500"></i>
                                     <span className="font-bold text-gray-800">可见部门</span>
                                     <span className="text-xs text-gray-500">（选中的部门可以看到课程）</span>
                                   </div>
                                   <div className="flex items-center gap-2">
                                     <span className="text-xs text-blue-600 font-medium">
                                       {targetDepartments.length === 0 ? '全部部门' : `${targetDepartments.length}个部门`}
                                     </span>
                                     <i className={`fas fa-chevron-${isVisibleDepartmentsExpanded ? 'up' : 'down'} text-gray-400 transition-transform`}></i>
                                   </div>
                                 </div>

                                 {isVisibleDepartmentsExpanded && (
                                    <div className="mt-4">
                                      <div className="flex items-center gap-3 mb-4">
                                        <input
                                          type="checkbox"
                                          id="select-all-departments"
                                          checked={allDepartmentsSelected}
                                          onChange={(e) => {
                                            setTargetDepartments(
                                              e.target.checked
                                                ? [...visibleDepartmentNames]
                                                : []
                                            );
                                          }}
                                          className="w-4 h-4 text-primary focus:ring-primary border-gray-300 rounded"
                                        />
                                        <label htmlFor="select-all-departments" className="text-sm text-gray-700">
                                          <span className="font-bold">全选</span> - 所有部门可见
                                        </label>
                                      </div>
                                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4 max-h-80 overflow-y-auto pr-2">
                                        {departmentTree.map((root) => (
                                          <div
                                            key={`department-group-${root.id}`}
                                            className="min-w-0 space-y-1 rounded-lg border border-blue-100 bg-white/30 p-2"
                                          >
                                            {renderDepartmentNode(root)}
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                               </div>

                               {/* 保存按钮 - 部门可见性下方 */}
                               {initialData?.id && hasDepartmentChanges() && (
                                 <div className="mt-4 pt-4 border-t border-gray-200">
                                  <button
                                    onClick={handleSaveDepartmentVisibility}
                                    disabled={isSavingDepartment}
                                    className={`w-full py-3 text-white rounded-xl font-medium transition-all flex items-center justify-center gap-2 ${isSavingDepartment ? 'bg-gray-400 cursor-not-allowed' : 'bg-primary hover:bg-blue-600 shadow-lg shadow-blue-500/30'}`}
                                  >
                                    {isSavingDepartment ? (
                                      <>
                                        <i className="fas fa-circle-notch fa-spin"></i>
                                        保存中，请稍候...
                                      </>
                                    ) : (
                                      <>
                                        <i className="fas fa-save"></i>
                                        保存部门可见性设置
                                      </>
                                    )}
                                  </button>
                                </div>
                               )}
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

                       {/* Action Buttons */}
                       <div className="flex gap-4">
                           <button
                              onClick={onClose}
                              className="flex-1 py-4 bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 hover:text-primary hover:border-primary/30 rounded-xl font-bold text-lg shadow-sm transition-all"
                           >
                               <i className="fas fa-times mr-2"></i> 取消
                           </button>

                           {/* Check if current user is admin or course owner */}
                           {currentUser?.role === 'ENTERPRISE_ADMIN' || currentUser?.role === 'ADMIN' ? (
                               <button
                                  onClick={() => handleFinalize('published')}
                                  disabled={isProcessing || !courseTitle}
                                  className={`flex-1 py-4 rounded-xl font-bold text-lg shadow-lg transition-all flex items-center justify-center gap-2 ${isProcessing || !courseTitle
                                      ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                                      : 'bg-primary hover:bg-blue-600 text-white hover:-translate-y-1 shadow-blue-500/30'}`}
                               >
                                  {isProcessing ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="fas fa-check"></i>}
                                  确认发布
                               </button>
                           ) : (
                               <button
                                  onClick={() => handleFinalize('processing')}
                                  disabled={isProcessing || !courseTitle}
                                  className={`flex-1 py-4 rounded-xl font-bold text-lg shadow-lg transition-all flex items-center justify-center gap-2 ${isProcessing || !courseTitle
                                      ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                                      : 'bg-primary hover:bg-blue-600 text-white hover:-translate-y-1 shadow-blue-500/30'}`}
                               >
                                  {isProcessing ? <i className="fas fa-circle-notch fa-spin"></i> : <i className="fas fa-check"></i>}
                                  提交审批
                               </button>
                           )}
                       </div>
                    </div>
                    )}
                 </div>
              </div>
          )}
        </div>
      </div>

      {/* AI Generate Thumbnail Modal */}
      <AIGenerateThumbnailModal
        isOpen={isAIGenerateModalOpen}
        onClose={() => setIsAIGenerateModalOpen(false)}
        onThumbnailGenerated={handleAIGeneratedThumbnail}
      />
    </div>
  );
};

export default DraftCourseEditModal;
