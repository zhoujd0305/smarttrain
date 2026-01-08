

export enum UserRole {
  ENTERPRISE_ADMIN = 'ENTERPRISE_ADMIN',
  ADMIN = 'ADMIN',
  EMPLOYEE = 'EMPLOYEE'
}

export interface Course {
  id: string;
  title: string;
  thumbnail: string;
  duration: number | string; // 秒数或字符串格式
  author: string;
  status: 'published' | 'draft' | 'processing' | 'expired';
  description?: string;
  resourceUrl?: string; // Generic URL for Video or Doc
  type: 'video' | 'document'; // Field to determine renderer (matches backend)
  visible_scope?: any; // Visible department IDs
  fileId?: string; // ID of the associated file in the files table
  department?: string;
  target_departments?: string[]; // 目标部门列表（后端字段）
  targetDepartments?: string[]; // 目标部门列表（前端字段）
  expiryDate?: string | null; // ISO string or null
  minStayTime?: number; // 最小停留时间（秒）
  createdAt: string;
  updatedAt: string;
  file?: {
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
    createdAt: string;
    updatedAt: string;
  };
}

export interface Question {
  id: string;
  text: string;
  type: 'single_choice' | 'true_false' | 'fill_in_the_blank';
  options: string[]; // Empty for fill_in_the_blank
  correctAnswer: string; // The text of the correct option OR the answer for the blank
}

export interface Exam {
  id: string;
  title: string;
  courseId: string; // Links to a specific course
  score?: number;
  totalQuestions: number;
  status: 'pending' | 'completed' | 'draft' | 'failed'; // Added failed status
  dateCompleted?: string;
  questions?: Question[]; // The actual content of the exam
  
  // Configuration Fields
  durationMinutes: number; 
  allowedAttempts: number;
  attemptsUsed?: number; // Track how many times user took it
  deadline: string; // YYYY-MM-DD
  passingScore: number; // New: Minimum score to pass (e.g., 60, 80)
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
}

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  timestamp: Date;
}

export interface NotificationMsg {
  id: string;
  type: 'course' | 'system' | 'reminder' | 'chat';
  title: string; 
  content: string;
  timestamp: string;
  read: boolean;
  sender?: string; 
  avatar?: string; 
}

export interface UserStats {
  totalLearningHours: number;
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
  lastActive?: string;
}