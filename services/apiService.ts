// API服务层，用于处理前端与后端的通信

// 使用相对路径，让请求通过vite代理转发到后端
const API_BASE_URL = '/api';

// 请求超时时间（毫秒）
const REQUEST_TIMEOUT = 10000;
// 文件上传超时时间（毫秒）
const UPLOAD_TIMEOUT = 180000;

// 最大重试次数
const MAX_RETRIES = 3;

// 请求重试间隔（毫秒）
const RETRY_INTERVAL = 1000;

// 请求缓存配置
const CACHE_DURATION = 5 * 60 * 1000; // 缓存5分钟
const requestCache: Map<string, { data: any; timestamp: number }> = new Map();

// 带有超时处理和进度跟踪的请求函数
// 对于FormData请求，使用XMLHttpRequest以支持上传进度
// 对于其他请求，使用fetch API
const requestWithProgress = async (url: string, options: RequestInit = {}, timeout: number = REQUEST_TIMEOUT, onProgress?: (progress: number, uploaded: number, total: number) => void) => {
  // 如果是FormData请求，使用XMLHttpRequest以支持上传进度
  if (options.body instanceof FormData) {
    return new Promise<Response>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const controller = new AbortController();
      const id = setTimeout(() => {
        controller.abort();
        xhr.abort();
        reject(new Error('Request timed out'));
      }, timeout);

      // 设置上传进度监听
      if (onProgress) {
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const progress = Math.round((event.loaded / event.total) * 100);
            onProgress(progress, event.loaded, event.total);
          }
        };
      }

      // 设置请求完成处理
      xhr.onload = () => {
        clearTimeout(id);
        
        // 将XMLHttpRequest响应转换为Response对象
        const response = new Response(xhr.responseText, {
          status: xhr.status,
          statusText: xhr.statusText,
          headers: new Headers({
            'Content-Type': xhr.getResponseHeader('Content-Type') || ''
          })
        });
        
        resolve(response);
      };

      // 设置请求错误处理
      xhr.onerror = () => {
        clearTimeout(id);
        reject(new Error('Network error occurred'));
      };

      // 设置请求超时处理
      xhr.ontimeout = () => {
        clearTimeout(id);
        reject(new Error('Request timed out'));
      };

      // 配置请求
      xhr.open(options.method || 'GET', url);
      
      // 设置请求头
      if (options.headers) {
        for (const [key, value] of Object.entries(options.headers as Record<string, string>)) {
          xhr.setRequestHeader(key, value);
        }
      }

      // 发送请求
      xhr.send(options.body as FormData);
    });
  } 
  // 对于非FormData请求，使用fetch API
  else {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal
      });
      clearTimeout(id);
      return response;
    } catch (error) {
      clearTimeout(id);
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error('Request timed out');
      }
      throw error;
    }
  }
};

// 通用请求函数，带有重试机制和缓存
export const request = async (url: string, options: RequestInit = {}, retries = MAX_RETRIES, timeout: number = REQUEST_TIMEOUT, onProgress?: (progress: number, uploaded: number, total: number) => void) => {
  const token = localStorage.getItem('token');
  const method = options.method || 'GET';
  
  // 生成缓存键，只对GET请求使用缓存
  const cacheKey = method === 'GET' ? `${url}_${JSON.stringify(options.body || {})}` : null;
  
  // 检查缓存是否有效
  if (cacheKey) {
    const cached = requestCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
      console.log(`API Cache Hit: ${url}`);
      return cached.data;
    }
  }
  
  // 构建headers，对于FormData请求，不设置Content-Type，让浏览器自动处理
  const headers: Record<string, string> = {};
  
  // 添加Authorization头
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  
  // 添加用户提供的headers
  if (options.headers) {
    if (typeof options.headers === 'object' && options.headers !== null) {
      // 处理普通对象类型的headers
      const headersObj = options.headers as Record<string, string>;
      for (const [key, value] of Object.entries(headersObj)) {
        if (typeof value === 'string') {
          headers[key] = value;
        }
      }
    }
  }
  
  // 只有当body不是FormData时，才设置默认的Content-Type
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  
  try {
    // Log request details
    console.log(`API Request: ${API_BASE_URL}${url}`, {
      method: method,
      headers: { ...headers, Authorization: headers.Authorization ? 'Bearer [REDACTED]' : undefined },
      body: options.body instanceof FormData ? 'FormData object' : options.body
    });
    
    const response = await requestWithProgress(`${API_BASE_URL}${url}`, {
      ...options,
      headers
    }, timeout, onProgress);
    
    // Log response status and full response text for debugging
    console.log(`API Response: ${API_BASE_URL}${url}`, {
      status: response.status,
      statusText: response.statusText
    });
    
    if (!response.ok) {
      // Get full response text for debugging
      const responseText = await response.text().catch(() => 'Unable to get response text');
      console.error(`API Error: ${API_BASE_URL}${url}`, {
        status: response.status,
        statusText: response.statusText,
        responseText
      });
      
      // Try to parse as JSON if possible
      let errorData;
      try {
        errorData = JSON.parse(responseText);
      } catch {
        errorData = { message: responseText || 'An unexpected error occurred', status: response.status };
      }
      
      throw new Error(errorData.message || `HTTP error! status: ${response.status}`);
    }
    
    const data = await response.json();
    console.log(`API Success: ${url}`, data);
    
    // Extract actual business data from response if it's wrapped
    let extractedData = data;
    if (typeof data === 'object' && data !== null) {
      // Check for common wrapped response formats
      if (data.course) {
        extractedData = data.course;
      } else if (data.file) {
        extractedData = data.file;
      } else if (data.user) {
        extractedData = data.user;
      } else if (data.notification) {
        extractedData = data.notification;
      } else if (data.department) {
        extractedData = data.department;
      } else if (data.questions) {
        // For exam generation
        extractedData = data;
      } else if (url.includes('/exams/') && url.includes('/result')) {
        // Don't extract exam from exam result responses
        extractedData = data;
      }
    }
    
    console.log(`API Success: ${url} - Extracted data:`, extractedData);
    
    // 缓存GET请求结果
    if (cacheKey) {
      requestCache.set(cacheKey, {
        data: extractedData,
        timestamp: Date.now()
      });
    }
    
    return extractedData;
  } catch (error) {
    console.error(`API Request Failed: ${url}`, error);
    
    // 区分不同类型的错误
    let errorMessage = '请求失败';
    if (error instanceof Error) {
      if (error.message === 'Request timed out') {
        errorMessage = '请求超时，请检查网络连接或稍后重试';
      } else if (error.name === 'TypeError' && error.message.includes('Failed to fetch')) {
        errorMessage = '网络连接失败，请检查网络设置';
      } else {
        errorMessage = error.message;
      }
    }
    
    if (retries > 0) {
      // 检查是否是429错误
      const isTooManyRequests = error instanceof Error && error.message.includes('429');
      
      // 指数退避：第一次失败等待1秒，第二次等待2秒，第三次等待4秒
      const retryDelay = Math.pow(2, MAX_RETRIES - retries) * 1000;
      
      // 添加抖动：在等待时间中加入随机数（0到1000毫秒），防止所有请求同时重试
      const jitter = Math.random() * 1000;
      const totalDelay = retryDelay + jitter;
      
      // 等待一段时间后重试
      await new Promise(resolve => setTimeout(resolve, totalDelay));
      return request(url, options, retries - 1, timeout, onProgress);
    }
    
    // 针对429错误的特殊处理
    const isTooManyRequests = error instanceof Error && error.message.includes('429');
    if (isTooManyRequests) {
      // 如果是GET请求，尝试使用缓存数据
      if (method === 'GET' && cacheKey) {
        const cached = requestCache.get(cacheKey);
        if (cached) {
          console.warn(`API 429 Error, using cached data for ${url}`);
          return cached.data;
        }
      }
      
      // 返回友好的错误信息，而不是抛出Fatal Error
      const customError = new Error('系统繁忙，请稍后再试');
      Object.assign(customError, error, { is429Error: true });
      throw customError;
    }
    
    // 重新抛出带有更友好信息的错误
    const customError = new Error(errorMessage);
    Object.assign(customError, error);
    throw customError;
  }
};

// 用户相关API
export const userApi = {
  register: (userData: any) => request('/users/register', { method: 'POST', body: JSON.stringify(userData) }),
  login: (credentials: { email: string; password: string }) => request('/users/login', { method: 'POST', body: JSON.stringify(credentials) }),
  getProfile: () => request('/users/profile'),
  updateProfile: (profileData: any) => request('/users/profile', { method: 'PUT', body: JSON.stringify(profileData) }),
  changePassword: (passwordData: { oldPassword: string; newPassword: string }) => request('/users/change-password', { method: 'POST', body: JSON.stringify(passwordData) }),
  getUserStats: () => request('/users/stats'),
  getAllUsers: (page = 1, limit = 10, filters?: { search?: string; department?: string; role?: string; status?: string }) => {
    const query = new URLSearchParams();
    query.append('page', page.toString());
    query.append('limit', limit.toString());
    if (filters?.search) query.append('search', filters.search);
    if (filters?.department) query.append('department', filters.department);
    if (filters?.role) query.append('role', filters.role);
    if (filters?.status) query.append('status', filters.status);
    return request(`/users?${query.toString()}`);
  },
  updateUser: (userId: string, userData: any) => request(`/users/${userId}`, { method: 'PUT', body: JSON.stringify(userData) }),
  deleteUser: (userId: string) => request(`/users/${userId}`, { method: 'DELETE' }),
  getLearningTrend: (days?: number) => request(`/users/trend${days ? `?days=${days}` : ''}`),
  startLearning: (courseId: string) => request(`/users/courses/${courseId}/start`, { method: 'POST' }),
  updateLearning: (courseId: string, duration: number) => request(`/users/courses/${courseId}/update`, { method: 'PUT', body: JSON.stringify({ duration }) }),
  endLearning: (courseId: string, duration: number) => request(`/users/courses/${courseId}/end`, { method: 'PUT', body: JSON.stringify({ duration }) }),
  syncOAUsers: () => request('/users/sync-oa', { method: 'POST' })
};

// 通知相关API
export const notificationApi = {
  getNotifications: (page: number = 1, limit: number = 10, type?: string, unreadOnly: boolean = false) => {
    let url = `/notifications?page=${page}&limit=${limit}`;
    if (type && type !== 'all') {
      url += `&type=${type}`;
    }
    if (unreadOnly) {
      url += `&unreadOnly=true`;
    }
    return request(url);
  },
  getAllNotifications: () => request('/notifications'),
  getNotificationById: (id: string) => request(`/notifications/${id}`),
  markAsRead: (id: string) => request(`/notifications/${id}/read`, { method: 'PUT' }),
  markAllAsRead: () => request('/notifications/read-all', { method: 'PUT' }),
  deleteNotification: (id: string) => request(`/notifications/${id}`, { method: 'DELETE' }),
  clearAllNotifications: () => request('/notifications/clear-all', { method: 'DELETE' }),
  getUnreadCount: () => request('/notifications/unread-count?timestamp=' + new Date().getTime())
};

// 课程相关API
export const courseApi = {
  getAllCourses: (filters?: { department?: string; type?: string; status?: string }) => {
    const query = new URLSearchParams();
    if (filters?.department) query.append('department', filters.department);
    if (filters?.type) query.append('type', filters.type);
    if (filters?.status) query.append('status', filters.status);
    return request(`/courses?${query.toString()}`);
  },
  getCourseById: (id: string) => request(`/courses/${id}`),
  createCourse: (courseData: any) => request('/courses', { method: 'POST', body: JSON.stringify(courseData) }),
  updateCourse: (id: string, courseData: any) => request(`/courses/${id}`, { method: 'PUT', body: JSON.stringify(courseData) }),
  deleteCourse: (id: string) => request(`/courses/${id}`, { method: 'DELETE' }),
  updateProgress: (id: string, progress: number) => request(`/courses/${id}/progress`, { method: 'PUT', body: JSON.stringify({ progress }) }),
  reportProgress: (id: string, progress: number) => request(`/courses/${id}/milestone-progress`, { method: 'POST', body: JSON.stringify({ progress }) }),
  getCourseStatistics: (id: string) => request(`/courses/${id}/statistics`),
  getCourseParticipants: (id: string, filters?: { department?: string; page?: number; limit?: number }) => {
    const query = new URLSearchParams();
    if (filters?.department && filters.department !== 'All') query.append('department', filters.department);
    if (filters?.page) query.append('page', filters.page.toString());
    if (filters?.limit) query.append('limit', filters.limit.toString());
    return request(`/courses/${id}/participants?${query.toString()}`);
  },
  startLearning: (id: string) => request(`/courses/${id}/start-learning`, { method: 'POST' }),
  finishLearning: (id: string, scrollDepth?: number, confirm?: boolean, duration?: number) => request(`/courses/${id}/finish-learning`, { method: 'POST', body: JSON.stringify({ scrollDepth, confirm, duration }) }),
  getLearningSessions: (id: string) => request(`/courses/${id}/learning-sessions`),
  getCourseProgress: (id: string) => request(`/courses/${id}/my-progress`)
};

// 考试相关API
export const examApi = {
  getAllExams: (filters?: { courseId?: string; type?: string; status?: string }, page = 1, limit = 10) => {
    const query = new URLSearchParams();
    if (filters?.courseId) query.append('courseId', filters.courseId);
    if (filters?.status) query.append('status', filters.status);
    query.append('page', page.toString());
    query.append('limit', limit.toString());
    // 添加防缓存参数，确保每次请求都是最新数据
    query.append('_t', new Date().getTime().toString());
    return request(`/exams?${query.toString()}`);
  },
  getExamById: (id: string) => request(`/exams/${id}`),
  getExamDashboard: (id: string) => request(`/exams/${id}/dashboard`),
  createExam: (examData: any) => request('/exams', { method: 'POST', body: JSON.stringify(examData) }),
  updateExam: (id: string, examData: any) => request(`/exams/${id}`, { method: 'PUT', body: JSON.stringify(examData) }),
  deleteExam: (id: string) => request(`/exams/${id}`, { method: 'DELETE' }),
  deleteExamByCourse: (courseId: string) => request(`/exams/course/${courseId}`, { method: 'DELETE' }),
  startExam: (id: string) => request(`/exams/${id}/start`, { method: 'POST' }),
  submitExam: (id: string, answers: Record<string, string>) => request(`/exams/${id}/submit`, { method: 'POST', body: JSON.stringify({ answers }) }),
  getExamResult: (id: string) => request(`/exams/${id}/result`),
  generateExam: (examData: any) => request('/exams/generate', { method: 'POST', body: JSON.stringify(examData) }),
  getExamParticipants: (id: string) => request(`/exams/${id}/participants`),
  getExamStatistics: (id: string) => request(`/exams/${id}/statistics`),
  resetExamAttempts: (examId: string, userId: string, resetType: string = 'full', addCount?: number) => request(`/exams/${examId}/reset/${userId}`, { method: 'POST', body: JSON.stringify({ resetType, addCount }) }),
  extendDeadline: (id: string, data: { deadline: string }) => request(`/exams/${id}/extend-deadline`, { method: 'PUT', body: JSON.stringify(data) }),
  consumeExamAttempt: (id: string) => request(`/exams/${id}/consume-attempt`, { method: 'POST' })
};



// 文件上传API
export const fileApi = {
  uploadFile: (file: File, courseId: string, resourceType: string, onProgress?: (progress: number, uploaded: number, total: number) => void) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('courseId', courseId);
    formData.append('resourceType', resourceType);
    
    // 使用封装的request函数，统一处理API请求
    // 为文件上传使用更长的超时时间
    // 注意：不要手动设置Content-Type，浏览器会自动为FormData设置正确的Content-Type
    return request('/files/upload', {
      method: 'POST',
      headers: {},
      body: formData
    }, MAX_RETRIES, UPLOAD_TIMEOUT, onProgress);
  }
};

// 部门管理API
export const departmentApi = {
  getAllDepartments: () => request('/departments'),
  getDepartmentById: (id: string) => request(`/departments/${id}`),
  createDepartment: (departmentData: any) => request('/departments', { method: 'POST', body: JSON.stringify(departmentData) }),
  updateDepartment: (id: string, departmentData: any) => request(`/departments/${id}`, { method: 'PUT', body: JSON.stringify(departmentData) }),
  deleteDepartment: (id: string) => request(`/departments/${id}`, { method: 'DELETE' })
};

// 学习进度API
export const progressApi = {
  getCourseLearnDetails: (id: string) => request(`/courses/${id}/learn`),
  updateProgress: (id: string, currentTime: number, totalTime: number) => request(`/courses/${id}/progress`, { 
    method: 'POST', 
    body: JSON.stringify({ currentTime, totalTime }) 
  }),
  getLearningRecords: () => request('/courses/my/records')
};

// 仪表盘API
export const dashboardApi = {
  getStats: () => request('/dashboard/stats'),
  getTrend: (days?: number) => {
    const query = days ? `?days=${days}` : '';
    return request(`/dashboard/trend${query}`);
  }
};
