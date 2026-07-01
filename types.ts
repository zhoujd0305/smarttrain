

export enum UserRole {
  ENTERPRISE_ADMIN = 'ENTERPRISE_ADMIN',
  ADMIN = 'ADMIN',
  EMPLOYEE = 'EMPLOYEE'
}

export interface File {
  id: string;
  filename: string;
  originalName: string;
  path: string;
  mimetype: string;
  size: number;
  url: string;
  status: string;
  version: number;
  bucketName: string;
  etag: string;
  courseId: string;
  resourceType: string;
  duration: number;
  isDownloadable: boolean;
  ksDocumentId?: string; // KnowledgeStack文档ID
  ksFolderId?: string; // KnowledgeStack文件夹ID
  createdAt: string;
  updatedAt: string;
}

export interface Tag {
  id: string;
  name: string;
  color: string;
  createdBy: string;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Course {
  id: string;
  title: string;
  thumbnail: string;
  duration: number | string; // 秒数或字符串格式
  author: string;
  ownerId?: string; // 课程责任人ID
  ownerName?: string; // 课程责任人名称
  status: 'published' | 'draft' | 'processing' | 'expired' | 'pending_approval';
  description?: string;
  resourceUrl?: string; // Generic URL for Video or Doc (backward compatibility)
  type: 'video' | 'document'; // Field to determine renderer (matches backend)
  visible_scope?: any; // Visible department IDs
  fileId?: string; // ID of the associated file in the files table (backward compatibility)
  department?: string;
  target_departments?: string[]; // 目标部门列表（后端字段）
  targetDepartments?: string[]; // 目标部门列表（前端字段）
  invisible_departments?: string[]; // 不可见部门列表（后端字段）
  invisibleDepartments?: string[]; // 不可见部门列表（前端字段）
  expiryDate?: string | null; // ISO string or null
  minStayTime?: number; // 最小停留时间（秒）
  isDownloadable?: boolean; // 是否允许下载课程资源
  createdAt: string;
  updatedAt: string;
  ksFolderId?: string; // KnowledgeStack文件夹ID
  file?: File; // 单个文件（backward compatibility）
  files?: File[]; // 多个文件
  category?: 'required' | 'optional' | null; // 课程分类：应知应会(required) / 赋能加油站(optional)
  tags?: Tag[]; // 课程标签
  sortOrder?: number; // 课程排序顺序
  isPinned?: boolean; // 是否置顶
}

export interface Question {
  id: string;
  text: string;
  type: 'single_choice' | 'multiple_choice' | 'true_false' | 'fill_in_the_blank_single' | 'fill_in_the_blank_multi' | 'short_answer';
  options: string[]; // Empty for fill_in_the_blank_single / fill_in_the_blank_multi / short_answer
  correctAnswer: string; // The text of the correct option OR the answer(s) for the blank(s)
  analysis?: string; // Detailed explanation for the question
  score?: number;
}

export interface Exam {
  id: string;
  title: string;
  courseId: string; // Links to a specific course
  questionBankId?: string; // 关联的题库ID
  score?: number;
  totalQuestions: number;
  status: 'pending' | 'completed' | 'draft' | 'failed' | 'published'; // Added failed status
  dateCompleted?: string;
  createdAt?: string; // 创建时间
  questions?: Question[]; // The actual content of the exam

  // Configuration Fields
  durationMinutes: number;
  allowedAttempts: number;
  attemptsUsed?: number; // Track how many times user took it
  deadline: string; // YYYY-MM-DD
  passingScore: number; // New: Minimum score to pass (e.g., 60, 80)
  requireCourseCompletion?: boolean; // 是否要求完成关联课程学习后才能进入考试
  derivedStatus?: string; // 派生状态（如"In Progress"）
  userStatus?: string; // 用户考试状态（如"pending", "completed", "failed"）
  passed?: boolean; // 是否通过考试

  // 手动上传考卷相关字段
  examPaperType?: 'online' | 'manual_upload';
  pdfUrl?: string | null;
  scoreReleaseMode?: 'immediate' | 'manual_review';
  scoreReviewStatus?: 'pending' | 'approved' | 'rejected' | null;
}

// 新增 ExamResult 接口，用于存储每个用户的考试结果
export interface ExamResult {
  id: string;
  examId: string;
  userId: string;
  score: number;
  status: 'pending' | 'completed' | 'failed';
  attemptsUsed: number;
  dateCompleted?: string;
  exam?: Exam; // 关联的考试模板

  // 成绩审核相关字段
  reviewStatus?: 'pending' | 'approved' | 'rejected' | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  reviewComment?: string | null;
  manualScore?: number | null;
  answers?: Record<string, string>;
  durationUsed?: number;
}

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  timestamp: Date;
}

export interface NotificationMsg {
  id: string;
  type: 'course' | 'system' | 'reminder' | 'chat' | 'announcement';
  title: string;
  content: string;
  timestamp: string;
  read: boolean;
  sender?: string;
  avatar?: string;
}

export interface UserStats {
  totalLearningMinutes: number;
  avgExamScore: number;
  learningRank?: number;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatar: string;
  department: string;
  role: UserRole;
  status: 'active' | 'suspended';
  isFrozen: boolean;
  lastActive?: string;
}

export interface QuestionBank {
  id: string;
  name: string;
  description: string;
  status: 'published' | 'draft' | 'processing' | 'expired';
  questionCount: number;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  questions?: Question[];
}

// --- Study Presence Guard Types ---

export interface PresenceGuardConfig {
  enabled: boolean;
  l1?: {
    checkMinIntervalSec: number;
    checkMaxIntervalSec: number;
    sampleFrames: number;
    passThreshold: number;
  };
  l2?: {
    enabled: boolean;
    timeoutSec: number;
    minValidFrames: number;
  };
  l3?: {
    enabled: boolean;
    model: string;
  };
}

export interface CheckTask {
  id: string;
  sessionId: string;
  userId: string;
  courseId: string;
  status: string;
  currentStage: string;
  triggerReason: string;
  serverNonce: string;
  idempotencyKey: string;
  deadlineAt: string;
  expiredAt: string | null;
  retryCount: number;
  anomalyLevel: string;
  createdAt: string;
  updatedAt: string;
}

export interface StageResultReport {
  sessionId: string;
  checkId: string;
  stage: 'L1_LOCAL_PASSIVE' | 'L2_ACTIVE_LOCAL';
  status: 'passed' | 'failed';
  faceDetected: boolean;
  faceCount: number;
  confidence: number;
  faceAreaRatio: number;
  validFrames: number;
  totalFrames: number;
  serverNonce: string;
  clientResultId: string;
  detectorVersion: string;
  capturedAtClient: number;
  browser?: string;
}

export interface CheckDecision {
  decision: 'continue' | 'pause' | 'retry';
  nextCheckAt?: number;
  serverTime: number;
}

export interface PresenceReviewResult {
  presence: 'present' | 'absent' | 'uncertain';
  confidence: number;
  reasons: string[];
}

export interface LearningReport {
  courseId: string;
  userId: string;
  totalDuration: number;
  effectiveDuration: number;
  pauseDuration: number;
  checkCount: number;
  passCount: number;
  failCount: number;
  anomalyCount: number;
  riskLevel: 'low' | 'medium' | 'high';
  sessions: Array<{
    sessionId: string;
    startedAt: string;
    endedAt: string | null;
    duration: number;
    effectiveDuration: number;
    pauseDuration: number;
    anomalyCount: number;
    guardStatus: string;
  }>;
}

export interface StudyTimeSegmentData {
  id: string;
  sessionId: string;
  segmentType: 'active' | 'pending' | 'paused';
  reason: string;
  startedAt: string;
  endedAt: string | null;
  counted: boolean;
  durationSec: number | null;
}

export interface ConsentRecordData {
  id: string;
  userId: string;
  courseId: string | null;
  consentType: string;
  policyVersion: string;
  consentTextHash: string;
  agreed: boolean;
  agreedAt: string | null;
  revokedAt: string | null;
  ip: string | null;
  userAgent: string | null;
}