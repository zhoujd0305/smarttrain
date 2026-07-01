import SystemLog, { 
  OperationType, 
  OperationStatus, 
  EventCategory, 
  LogMetadata 
} from '../models/SystemLog';
import { Request } from 'express';

export interface LogData {
  userId?: string | null;
  username?: string | null;
  userRole?: string | null;
  eventCategory?: EventCategory;
  operationType: OperationType;
  operationDesc: string;
  targetId?: string | null;
  targetType?: string | null;
  targetName?: string | null;
  oldValue?: object | null | undefined;
  newValue?: object | null | undefined;
  metadata?: LogMetadata | null;
  status?: OperationStatus;
  errorMessage?: string | null;
  errorCode?: string | null;
}

// Get client IP address
export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

// Parse user agent to extract device info
export function parseUserAgent(userAgent: string): {
  browser: string;
  os: string;
  deviceType: string;
} {
  const ua = userAgent || '';
  
  // Browser detection
  let browser = 'Unknown';
  if (ua.includes('Chrome')) browser = 'Chrome';
  else if (ua.includes('Firefox')) browser = 'Firefox';
  else if (ua.includes('Safari') && !ua.includes('Chrome')) browser = 'Safari';
  else if (ua.includes('Edge')) browser = 'Edge';
  else if (ua.includes('Opera')) browser = 'Opera';
  
  // OS detection
  let os = 'Unknown';
  if (ua.includes('Windows')) os = 'Windows';
  else if (ua.includes('Mac')) os = 'MacOS';
  else if (ua.includes('Linux')) os = 'Linux';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iOS') || ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';
  
  // Device type detection
  let deviceType = 'Desktop';
  if (ua.includes('Mobile')) deviceType = 'Mobile';
  else if (ua.includes('Tablet') || ua.includes('iPad')) deviceType = 'Tablet';
  
  return { browser, os, deviceType };
}

// Get screen resolution from request headers (if available)
export function getScreenResolution(req: Request): string {
  const width = req.headers['x-screen-width'];
  const height = req.headers['x-screen-height'];
  if (width && height) {
    return `${width}x${height}`;
  }
  return 'unknown';
}

// Create a system log entry
export async function createSystemLog(
  logData: LogData,
  req?: Request
): Promise<SystemLog> {
  try {
    const ipAddress = req ? getClientIp(req) : null;
    const userAgent = req ? req.headers['user-agent'] || null : null;
    
    // Parse user agent for device info
    let deviceInfo = { browser: 'Unknown', os: 'Unknown', deviceType: 'Unknown' };
    if (userAgent) {
      deviceInfo = parseUserAgent(userAgent);
    }
    
    // Merge metadata with device info
    const metadata: LogMetadata = {
      ...logData.metadata,
      browser: deviceInfo.browser,
      os: deviceInfo.os,
      deviceType: deviceInfo.deviceType,
      language: req?.headers['accept-language']?.split(',')[0] || 'unknown',
      timezone: req?.headers['x-timezone'] as string || 'unknown',
      screenResolution: req ? getScreenResolution(req) : 'unknown',
    };

    const log = await SystemLog.create({
      userId: logData.userId || null,
      username: logData.username || null,
      userRole: logData.userRole || null,
      eventCategory: logData.eventCategory || 'OTHER',
      operationType: logData.operationType,
      operationDesc: logData.operationDesc,
      targetId: logData.targetId || null,
      targetType: logData.targetType || null,
      targetName: logData.targetName || null,
      oldValue: logData.oldValue || null,
      newValue: logData.newValue || null,
      metadata: metadata || null,
      ipAddress,
      userAgent,
      status: logData.status || 'SUCCESS',
      errorMessage: logData.errorMessage || null,
      errorCode: logData.errorCode || null,
    });

    return log;
  } catch (error) {
    console.error('Failed to create system log:', error);
    throw error;
  }
}

// Log user operation with request context
export async function logUserOperation(
  req: Request,
  operationType: OperationType,
  operationDesc: string,
  options?: {
    targetId?: string;
    targetType?: string;
    targetName?: string;
    oldValue?: object | null;
    newValue?: object | null;
    metadata?: LogMetadata;
    status?: OperationStatus;
    errorMessage?: string;
    errorCode?: string;
  }
): Promise<SystemLog | null> {
  try {
    const user = (req as any).user;
    if (!user) {
      console.warn('No user found in request for logging');
    }

    // Determine event category from operation type
    const eventCategory = getEventCategory(operationType);

    return await createSystemLog(
      {
        userId: user?.id || null,
        username: user?.name || user?.loginId || null,
        userRole: user?.role || null,
        eventCategory,
        operationType,
        operationDesc,
        targetId: options?.targetId || null,
        targetType: options?.targetType || null,
        targetName: options?.targetName || null,
        oldValue: options?.oldValue || null,
        newValue: options?.newValue || null,
        metadata: options?.metadata || null,
        status: options?.status || 'SUCCESS',
        errorMessage: options?.errorMessage || null,
        errorCode: options?.errorCode || null,
      },
      req
    );
  } catch (error) {
    console.error('Failed to log user operation:', error);
    return null;
  }
}

// Log page access event
export async function logPageAccess(
  req: Request,
  pageUrl: string,
  pageTitle: string,
  options?: {
    referrer?: string;
    sessionId?: string;
    loadTime?: number;
    metadata?: LogMetadata;
  }
): Promise<SystemLog | null> {
  try {
    const user = (req as any).user;
    
    const metadata: LogMetadata = {
      pageUrl,
      pageTitle,
      referrer: options?.referrer || req.headers.referer as string || '',
      sessionId: options?.sessionId,
      loadTime: options?.loadTime,
      ...options?.metadata,
    };

    return await logUserOperation(
      req,
      'PAGE_VIEW',
      `访问页面: ${pageTitle}`,
      {
        metadata,
      }
    );
  } catch (error) {
    console.error('Failed to log page access:', error);
    return null;
  }
}

// Log button/UI click event
export async function logButtonClick(
  req: Request,
  buttonId: string,
  buttonName: string,
  options?: {
    buttonText?: string;
    componentId?: string;
    componentType?: string;
    action?: string;
    pageUrl?: string;
    eventParams?: Record<string, any>;
    metadata?: LogMetadata;
  }
): Promise<SystemLog | null> {
  try {
    const metadata: LogMetadata = {
      buttonId,
      buttonName,
      buttonText: options?.buttonText,
      componentId: options?.componentId,
      componentType: options?.componentType,
      action: options?.action,
      pageUrl: options?.pageUrl,
      eventParams: options?.eventParams,
      ...options?.metadata,
    };

    return await logUserOperation(
      req,
      'BUTTON_CLICK',
      `点击按钮: ${buttonName}`,
      {
        metadata,
      }
    );
  } catch (error) {
    console.error('Failed to log button click:', error);
    return null;
  }
}

// Log data modification event
export async function logDataModification(
  req: Request,
  operationType: OperationType,
  entityType: string,
  entityId: string,
  entityName: string,
  options?: {
    oldValue?: object | null;
    newValue?: object | null;
    metadata?: LogMetadata;
    status?: OperationStatus;
    errorMessage?: string;
    errorCode?: string;
  }
): Promise<SystemLog | null> {
  try {
    const operationDesc = getDataModificationDesc(operationType, entityType, entityName);
    
    return await logUserOperation(
      req,
      operationType,
      operationDesc,
      {
        targetId: entityId,
        targetType: entityType,
        targetName: entityName,
        oldValue: options?.oldValue,
        newValue: options?.newValue,
        metadata: options?.metadata,
        status: options?.status || 'SUCCESS',
        errorMessage: options?.errorMessage,
        errorCode: options?.errorCode,
      }
    );
  } catch (error) {
    console.error('Failed to log data modification:', error);
    return null;
  }
}

// Log authentication event
export async function logAuthEvent(
  req: Request,
  operationType: 'USER_LOGIN' | 'USER_LOGOUT' | 'USER_REGISTER' | 'PASSWORD_CHANGE' | 'PASSWORD_RESET' | 'TOKEN_REFRESH',
  options?: {
    userId?: string;
    username?: string;
    userRole?: string;
    authMethod?: string;
    status?: OperationStatus;
    errorMessage?: string;
    errorCode?: string;
    metadata?: LogMetadata;
  }
): Promise<SystemLog | null> {
  try {
    const user = (req as any).user;
    const metadata: LogMetadata = {
      ...options?.metadata,
    };
    
    if (options?.authMethod) {
      metadata.eventParams = { ...metadata.eventParams, authMethod: options.authMethod };
    }

    const operationDesc = getAuthEventDesc(operationType, options?.username || user?.name);

    return await createSystemLog(
      {
        userId: options?.userId || user?.id || null,
        username: options?.username || user?.name || null,
        userRole: options?.userRole || user?.role || null,
        eventCategory: 'AUTH',
        operationType,
        operationDesc,
        metadata,
        status: options?.status || 'SUCCESS',
        errorMessage: options?.errorMessage,
        errorCode: options?.errorCode,
      },
      req
    );
  } catch (error) {
    console.error('Failed to log auth event:', error);
    return null;
  }
}

// Helper function to determine event category from operation type
function getEventCategory(operationType: OperationType): EventCategory {
  if (operationType.startsWith('USER_') && 
      ['USER_LOGIN', 'USER_LOGOUT', 'USER_REGISTER', 'PASSWORD_CHANGE', 'PASSWORD_RESET', 'TOKEN_REFRESH'].includes(operationType)) {
    return 'AUTH';
  }
  if (['PAGE_VIEW', 'PAGE_LEAVE', 'TAB_SWITCH'].includes(operationType)) {
    return 'PAGE';
  }
  if (['BUTTON_CLICK', 'MENU_CLICK', 'LINK_CLICK', 'DROPDOWN_SELECT', 'MODAL_OPEN', 'MODAL_CLOSE'].includes(operationType)) {
    return 'CLICK';
  }
  if (['PERMISSION_CHANGE', 'SYSTEM_CONFIG', 'BACKUP_CREATE', 'LOG_EXPORT', 'SETTINGS_UPDATE'].includes(operationType)) {
    return 'SYSTEM';
  }
  return 'DATA';
}

// Helper function to get data modification description
function getDataModificationDesc(
  operationType: OperationType,
  entityType: string,
  entityName: string
): string {
  const actionMap: Record<string, string> = {
    'CREATE': '创建',
    'UPDATE': '更新',
    'DELETE': '删除',
    'PUBLISH': '发布',
    'UNPUBLISH': '取消发布',
    'ENROLL': '报名',
    'COMPLETE': '完成',
    'START': '开始',
    'SUBMIT': '提交',
    'GRADE': '评分',
    'IMPORT': '导入',
    'EXPORT': '导出',
    'MERGE': '合并',
    'ADJUST': '调整',
    'PROCESS': '处理',
    'CANCEL': '取消',
    'UPLOAD': '上传',
    'DOWNLOAD': '下载',
    'PREVIEW': '预览',
    'ADD': '添加',
    'REMOVE': '移除',
  };
  
  const action = Object.entries(actionMap).find(([key]) => 
    operationType.includes(key)
  )?.[1] || '操作';
  
  return `${action}${entityType}: ${entityName}`;
}

// Helper function to get auth event description
function getAuthEventDesc(
  operationType: OperationType,
  username?: string
): string {
  const descMap: Record<string, string> = {
    'USER_LOGIN': '用户登录',
    'USER_LOGOUT': '用户登出',
    'USER_REGISTER': '用户注册',
    'PASSWORD_CHANGE': '修改密码',
    'PASSWORD_RESET': '重置密码',
    'TOKEN_REFRESH': '刷新令牌',
  };
  
  const action = descMap[operationType] || operationType;
  return username ? `${action}: ${username}` : action;
}

// Operation type labels for display
export const OperationTypeLabels: Record<OperationType, string> = {
  // Auth
  USER_LOGIN: '用户登录',
  USER_LOGOUT: '用户登出',
  USER_REGISTER: '用户注册',
  PASSWORD_CHANGE: '修改密码',
  PASSWORD_RESET: '重置密码',
  TOKEN_REFRESH: '刷新令牌',
  // Page
  PAGE_VIEW: '页面访问',
  PAGE_LEAVE: '离开页面',
  TAB_SWITCH: '切换标签',
  // Click
  BUTTON_CLICK: '按钮点击',
  MENU_CLICK: '菜单点击',
  LINK_CLICK: '链接点击',
  DROPDOWN_SELECT: '下拉选择',
  MODAL_OPEN: '打开弹窗',
  MODAL_CLOSE: '关闭弹窗',
  // User data
  USER_CREATE: '创建用户',
  USER_UPDATE: '更新用户',
  USER_DELETE: '删除用户',
  USER_ROLE_CHANGE: '变更用户角色',
  USER_STATUS_CHANGE: '变更用户状态',
  USER_EXPORT: '导出用户名单',
  USER_FROZEN_CHANGE: '变更用户冻结状态',
  // Course data
  COURSE_CREATE: '创建课程',
  COURSE_UPDATE: '更新课程',
  COURSE_DELETE: '删除课程',
  COURSE_PUBLISH: '发布课程',
  COURSE_UNPUBLISH: '取消发布课程',
  COURSE_ENROLL: '开始学习',
  COURSE_COMPLETE: '完成课程',
  UPDATE_COURSE_SORT: '更新课程排序',
  UPDATE_COURSES_SORT_BULK: '批量更新课程排序',
  TOGGLE_COURSE_PIN: '置顶/取消置顶课程',
  // Exam data
  EXAM_CREATE: '创建考试',
  EXAM_UPDATE: '更新考试',
  EXAM_DELETE: '删除考试',
  EXAM_PUBLISH: '发布考试',
  EXAM_START: '开始考试',
  EXAM_SUBMIT: '提交考试',
  EXAM_GRADE: '评分考试',
  EXAM_REVIEW: '审核成绩',
  EXAM_REVIEW_ALL: '一键审核成绩',
  // Question data
  QUESTION_CREATE: '创建题目',
  QUESTION_UPDATE: '更新题目',
  QUESTION_DELETE: '删除题目',
  QUESTION_IMPORT: '导入题目',
  QUESTION_EXPORT: '导出题目',
  // Question bank data
  QUESTION_BANK_CREATE: '创建题库',
  QUESTION_BANK_UPDATE: '更新题库',
  QUESTION_BANK_DELETE: '删除题库',
  // Tag data
  TAG_CREATE: '创建标签',
  TAG_UPDATE: '更新标签',
  TAG_DELETE: '删除标签',
  TAG_MERGE: '合并标签',
  // Point data
  POINT_ADJUST: '调整积分',
  POINT_GOOD_CREATE: '创建积分商品',
  POINT_GOOD_UPDATE: '更新积分商品',
  POINT_GOOD_DELETE: '删除积分商品',
  POINT_ORDER_CREATE: '创建积分订单',
  POINT_ORDER_PROCESS: '处理积分订单',
  POINT_ORDER_CANCEL: '取消积分订单',
  POINT_ORDER_DELETE: '删除兑换订单',
  // File data
  FILE_UPLOAD: '上传文件',
  FILE_DOWNLOAD: '下载文件',
  FILE_DELETE: '删除文件',
  FILE_PREVIEW: '预览文件',
  // Communication data
  POST_CREATE: '创建帖子',
  POST_UPDATE: '更新帖子',
  POST_DELETE: '删除帖子',
  COMMENT_CREATE: '创建评论',
  REACTION_ADD: '添加反应',
  REACTION_REMOVE: '移除反应',
  // Department data
  DEPARTMENT_CREATE: '创建部门',
  DEPARTMENT_UPDATE: '更新部门',
  DEPARTMENT_DELETE: '删除部门',
  // Notification data
  NOTIFICATION_CREATE: '创建通知',
  NOTIFICATION_UPDATE: '更新通知',
  NOTIFICATION_DELETE: '删除通知',
  // System
  PERMISSION_CHANGE: '权限变更',
  SYSTEM_CONFIG: '系统配置',
  BACKUP_CREATE: '创建备份',
  LOG_EXPORT: '导出日志',
  SETTINGS_UPDATE: '更新设置',
  VIEW: '查看',
  CREATE: '创建',
  DELETE: '删除',
  // Report
  REPORT_GENERATE: '生成报告',
  REPORT_DOWNLOAD: '下载报告',
};

// Event category labels
export const EventCategoryLabels: Record<EventCategory, string> = {
  AUTH: '认证事件',
  PAGE: '页面访问',
  CLICK: '点击事件',
  DATA: '数据操作',
  SYSTEM: '系统事件',
  OTHER: '其他事件',
};

// Operation status labels
export const OperationStatusLabels: Record<OperationStatus, string> = {
  SUCCESS: '成功',
  FAILURE: '失败',
  PENDING: '进行中',
};
