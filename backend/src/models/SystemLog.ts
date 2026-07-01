import { DataTypes, Model } from 'sequelize';
import sequelize from './index';

// Event categories for better organization
export type EventCategory = 
  | 'AUTH'      // Authentication events
  | 'PAGE'      // Page access events
  | 'CLICK'     // Button/UI click events
  | 'DATA'      // Data modification events
  | 'SYSTEM'    // System events
  | 'OTHER';    // Other events

// Comprehensive operation types
export type OperationType =
  // Authentication events
  | 'USER_LOGIN'
  | 'USER_LOGOUT'
  | 'USER_REGISTER'
  | 'PASSWORD_CHANGE'
  | 'PASSWORD_RESET'
  | 'TOKEN_REFRESH'
  // Page access events
  | 'PAGE_VIEW'
  | 'PAGE_LEAVE'
  | 'TAB_SWITCH'
  // Button/UI click events
  | 'BUTTON_CLICK'
  | 'MENU_CLICK'
  | 'LINK_CLICK'
  | 'DROPDOWN_SELECT'
  | 'MODAL_OPEN'
  | 'MODAL_CLOSE'
  // Data modification - Users
  | 'USER_CREATE'
  | 'USER_UPDATE'
  | 'USER_DELETE'
  | 'USER_ROLE_CHANGE'
  | 'USER_STATUS_CHANGE'
  | 'USER_EXPORT'
  | 'USER_FROZEN_CHANGE'
  // Data modification - Courses
  | 'COURSE_CREATE'
  | 'COURSE_UPDATE'
  | 'COURSE_DELETE'
  | 'COURSE_PUBLISH'
  | 'COURSE_UNPUBLISH'
  | 'COURSE_ENROLL'
  | 'COURSE_COMPLETE'
  | 'UPDATE_COURSE_SORT'
  | 'UPDATE_COURSES_SORT_BULK'
  | 'TOGGLE_COURSE_PIN'
  // Data modification - Exams
  | 'EXAM_CREATE'
  | 'EXAM_UPDATE'
  | 'EXAM_DELETE'
  | 'EXAM_PUBLISH'
  | 'EXAM_START'
  | 'EXAM_SUBMIT'
  | 'EXAM_GRADE'
  | 'EXAM_REVIEW'
  | 'EXAM_REVIEW_ALL'
  // Data modification - Questions
  | 'QUESTION_CREATE'
  | 'QUESTION_UPDATE'
  | 'QUESTION_DELETE'
  | 'QUESTION_IMPORT'
  | 'QUESTION_EXPORT'
  // Data modification - Question Banks
  | 'QUESTION_BANK_CREATE'
  | 'QUESTION_BANK_UPDATE'
  | 'QUESTION_BANK_DELETE'
  // Data modification - Tags
  | 'TAG_CREATE'
  | 'TAG_UPDATE'
  | 'TAG_DELETE'
  | 'TAG_MERGE'
  // Data modification - Points
  | 'POINT_ADJUST'
  | 'POINT_GOOD_CREATE'
  | 'POINT_GOOD_UPDATE'
  | 'POINT_GOOD_DELETE'
  | 'POINT_ORDER_CREATE'
  | 'POINT_ORDER_PROCESS'
  | 'POINT_ORDER_CANCEL'
  | 'POINT_ORDER_DELETE'
  // Data modification - Files
  | 'FILE_UPLOAD'
  | 'FILE_DOWNLOAD'
  | 'FILE_DELETE'
  | 'FILE_PREVIEW'
  // Data modification - Communication
  | 'POST_CREATE'
  | 'POST_UPDATE'
  | 'POST_DELETE'
  | 'COMMENT_CREATE'
  | 'REACTION_ADD'
  | 'REACTION_REMOVE'
  // Data modification - Departments
  | 'DEPARTMENT_CREATE'
  | 'DEPARTMENT_UPDATE'
  | 'DEPARTMENT_DELETE'
  // Data modification - Notifications
  | 'NOTIFICATION_CREATE'
  | 'NOTIFICATION_UPDATE'
  | 'NOTIFICATION_DELETE'
  // System events
  | 'PERMISSION_CHANGE'
  | 'SYSTEM_CONFIG'
  | 'BACKUP_CREATE'
  | 'LOG_EXPORT'
  | 'SETTINGS_UPDATE'
  | 'VIEW'
  | 'CREATE'
  | 'DELETE'
  // Report events
  | 'REPORT_GENERATE'
  | 'REPORT_DOWNLOAD';

export type OperationStatus = 'SUCCESS' | 'FAILURE' | 'PENDING';

// Interface for structured metadata
export interface LogMetadata {
  // Page access specific
  pageUrl?: string;
  pageTitle?: string;
  referrer?: string;
  sessionId?: string;
  
  // Button/UI click specific
  buttonId?: string;
  buttonName?: string;
  buttonText?: string;
  componentId?: string;
  componentType?: string;
  action?: string;
  
  // Event parameters
  eventParams?: Record<string, any>;
  
  // Device/Environment info
  deviceType?: string;
  browser?: string;
  os?: string;
  screenResolution?: string;
  language?: string;
  timezone?: string;
  
  // Performance metrics
  duration?: number;  // Operation duration in ms
  loadTime?: number;  // Page load time
  
  // Additional context
  notes?: string;
  tags?: string[];
  
  // Additional fields for batch operations
  totalCount?: number;
  successCount?: number;
  failedCount?: number;
  authMethod?: string;
  sourceTagId?: string;
  targetTagId?: string;
  mergedCount?: number;
  
  // Export operation fields
  exportCount?: number;
  filters?: object;
  
  // SSO login fields
  loginId?: string;
  isNewUser?: boolean;
  redirect?: string | null;

  // Password reset fields
  resetBy?: string;
  resetByEmail?: string;
  resetByRole?: string;

  // View operation fields
  viewedFields?: string[];

  // Report operation fields
  format?: string;
  reportType?: string;
  examIds?: string[];
  examTitles?: string[];
  examCount?: number;
  aiResponseTime?: number;
  errorMessage?: string;
  startDate?: string;
  endDate?: string;
}

class SystemLog extends Model {
  public id!: string;
  public userId!: string | null;
  public username!: string | null;
  public userRole!: string | null;
  public eventCategory!: EventCategory;
  public operationType!: OperationType;
  public operationDesc!: string;
  public targetId!: string | null;
  public targetType!: string | null;
  public targetName!: string | null;
  public oldValue!: object | null;
  public newValue!: object | null;
  public metadata!: LogMetadata | null;
  public ipAddress!: string | null;
  public userAgent!: string | null;
  public status!: OperationStatus;
  public errorMessage!: string | null;
  public errorCode!: string | null;
  public readonly createdAt!: Date;
}

SystemLog.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'user_id',
      comment: '操作用户ID',
    },
    username: {
      type: DataTypes.STRING(100),
      allowNull: true,
      field: 'username',
      comment: '操作用户名',
    },
    userRole: {
      type: DataTypes.STRING(50),
      allowNull: true,
      field: 'user_role',
      comment: '操作用户角色',
    },
    eventCategory: {
      type: DataTypes.ENUM('AUTH', 'PAGE', 'CLICK', 'DATA', 'SYSTEM', 'OTHER'),
      allowNull: false,
      defaultValue: 'OTHER',
      field: 'event_category',
      comment: '事件类别',
    },
    operationType: {
      type: DataTypes.ENUM(
        // Auth
        'USER_LOGIN', 'USER_LOGOUT', 'USER_REGISTER', 'PASSWORD_CHANGE', 'PASSWORD_RESET', 'TOKEN_REFRESH',
        // Page
        'PAGE_VIEW', 'PAGE_LEAVE', 'TAB_SWITCH',
        // Click
        'BUTTON_CLICK', 'MENU_CLICK', 'LINK_CLICK', 'DROPDOWN_SELECT', 'MODAL_OPEN', 'MODAL_CLOSE',
        // User data
        'USER_CREATE', 'USER_UPDATE', 'USER_DELETE', 'USER_ROLE_CHANGE', 'USER_STATUS_CHANGE', 'USER_EXPORT', 'USER_FROZEN_CHANGE',
        // Course data
        'COURSE_CREATE', 'COURSE_UPDATE', 'COURSE_DELETE', 'COURSE_PUBLISH', 'COURSE_UNPUBLISH', 'COURSE_ENROLL', 'COURSE_COMPLETE',
        // Exam data
        'EXAM_CREATE', 'EXAM_UPDATE', 'EXAM_DELETE', 'EXAM_PUBLISH', 'EXAM_START', 'EXAM_SUBMIT', 'EXAM_GRADE',
        // Question data
        'QUESTION_CREATE', 'QUESTION_UPDATE', 'QUESTION_DELETE', 'QUESTION_IMPORT', 'QUESTION_EXPORT',
        // Question bank data
        'QUESTION_BANK_CREATE', 'QUESTION_BANK_UPDATE', 'QUESTION_BANK_DELETE',
        // Tag data
        'TAG_CREATE', 'TAG_UPDATE', 'TAG_DELETE', 'TAG_MERGE',
        // Point data
        'POINT_ADJUST', 'POINT_GOOD_CREATE', 'POINT_GOOD_UPDATE', 'POINT_GOOD_DELETE', 'POINT_ORDER_CREATE', 'POINT_ORDER_PROCESS', 'POINT_ORDER_CANCEL', 'POINT_ORDER_DELETE',
        // File data
        'FILE_UPLOAD', 'FILE_DOWNLOAD', 'FILE_DELETE', 'FILE_PREVIEW',
        // Communication data
        'POST_CREATE', 'POST_UPDATE', 'POST_DELETE', 'COMMENT_CREATE', 'REACTION_ADD', 'REACTION_REMOVE',
        // System
        'PERMISSION_CHANGE', 'SYSTEM_CONFIG', 'BACKUP_CREATE', 'LOG_EXPORT', 'SETTINGS_UPDATE',
        // Report
        'REPORT_GENERATE', 'REPORT_DOWNLOAD'
      ),
      allowNull: false,
      field: 'operation_type',
      comment: '操作类型',
    },
    operationDesc: {
      type: DataTypes.TEXT,
      allowNull: false,
      field: 'operation_desc',
      comment: '操作描述',
    },
    targetId: {
      type: DataTypes.STRING(36),
      allowNull: true,
      field: 'target_id',
      comment: '操作目标ID',
    },
    targetType: {
      type: DataTypes.STRING(50),
      allowNull: true,
      field: 'target_type',
      comment: '操作目标类型',
    },
    targetName: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: 'target_name',
      comment: '操作目标名称',
    },
    oldValue: {
      type: DataTypes.JSONB,
      allowNull: true,
      field: 'old_value',
      comment: '操作前值（JSON格式）',
    },
    newValue: {
      type: DataTypes.JSONB,
      allowNull: true,
      field: 'new_value',
      comment: '操作后值（JSON格式）',
    },
    metadata: {
      type: DataTypes.JSONB,
      allowNull: true,
      comment: '扩展元数据（JSON格式）',
    },
    ipAddress: {
      type: DataTypes.STRING(45),
      allowNull: true,
      field: 'ip_address',
      comment: '操作用户IP地址',
    },
    userAgent: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'user_agent',
      comment: '用户浏览器信息',
    },
    status: {
      type: DataTypes.ENUM('SUCCESS', 'FAILURE', 'PENDING'),
      allowNull: false,
      defaultValue: 'SUCCESS',
      comment: '操作状态：SUCCESS/FAILURE/PENDING',
    },
    errorMessage: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'error_message',
      comment: '错误信息（失败时）',
    },
    errorCode: {
      type: DataTypes.STRING(50),
      allowNull: true,
      field: 'error_code',
      comment: '错误代码',
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: 'created_at',
      comment: '操作时间（ISO 8601格式）',
    },
  },
  {
    sequelize,
    tableName: 'system_logs',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: false,
    underscored: false,
    indexes: [
      {
        fields: ['user_id'],
        name: 'idx_system_logs_user_id',
      },
      {
        fields: ['event_category'],
        name: 'idx_system_logs_event_category',
      },
      {
        fields: ['operation_type'],
        name: 'idx_system_logs_operation_type',
      },
      {
        fields: ['created_at'],
        name: 'idx_system_logs_created_at',
      },
      {
        fields: ['status'],
        name: 'idx_system_logs_status',
      },
      {
        fields: ['target_id'],
        name: 'idx_system_logs_target_id',
      },
      {
        fields: ['ip_address'],
        name: 'idx_system_logs_ip_address',
      },
      // Composite indexes for common query patterns
      {
        fields: ['event_category', 'created_at'],
        name: 'idx_system_logs_category_time',
      },
      {
        fields: ['user_id', 'created_at'],
        name: 'idx_system_logs_user_time',
      },
    ],
  }
);

export default SystemLog;
