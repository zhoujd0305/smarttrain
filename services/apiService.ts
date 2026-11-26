// API服务层，用于处理前端与后端的通信

// 使用相对路径，让请求通过vite代理转发到后端
const API_BASE_URL = '/api';

// 请求超时时间（毫秒） - 设置为5分钟，以支持智能生成题目等耗时操作
const REQUEST_TIMEOUT = 300000;
// 文件上传超时时间（毫秒）
const UPLOAD_TIMEOUT = 300000;

// 最大重试次数
const MAX_RETRIES = 3;

// 请求重试间隔（毫秒）
const RETRY_INTERVAL = 1000;

// 检查网络连接状态
const isNetworkOnline = (): boolean => {
  return navigator.onLine;
};

// 请求缓存配置
const CACHE_DURATION = 5 * 60 * 1000; // 缓存5分钟
const requestCache: Map<string, { data: any; timestamp: number }> = new Map();

// 清除请求缓存的函数
export const clearRequestCache = (pattern?: string) => {
  if (pattern) {
    // 清除匹配特定模式的缓存
    for (const key of requestCache.keys()) {
      if (key.includes(pattern)) {
        requestCache.delete(key);
        console.log(`Cache cleared for: ${key}`);
      }
    }
  } else {
    // 清除所有缓存
    requestCache.clear();
    console.log('All request cache cleared');
  }
};

// 带有超时处理和进度跟踪的请求函数
// 对于FormData请求，使用XMLHttpRequest以支持上传进度
// 对于其他请求，使用fetch API
const requestWithProgress = async (url: string, options: RequestInit = {}, timeout: number = REQUEST_TIMEOUT, onProgress?: (progress: number, uploaded: number, total: number) => void) => {
  // 检查网络连接状态
  if (!isNetworkOnline()) {
    throw new Error('网络连接已断开，请检查网络设置后重试');
  }

  // 如果是FormData请求，使用XMLHttpRequest以支持上传进度
  if (options.body instanceof FormData) {
    return new Promise<Response>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const id = setTimeout(() => {
        xhr.abort();
        reject(new Error('请求超时，请检查网络连接或稍后重试'));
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
        reject(new Error('网络连接失败，请检查网络设置'));
      };

      // 设置请求超时处理
      xhr.ontimeout = () => {
        clearTimeout(id);
        reject(new Error('请求超时，请检查网络连接或稍后重试'));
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
        throw new Error('请求超时，请检查网络连接或稍后重试');
      }
      if (error instanceof Error && error.message.includes('Failed to fetch')) {
        throw new Error('网络连接失败，请检查网络设置后重试');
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
  
  // Check if forceRefresh is requested
  const forceRefresh = options.cache === 'no-cache';
  
  // 检查缓存是否有效，除非强制刷新
  if (cacheKey && !forceRefresh) {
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
    // 检查网络连接状态
    if (!isNetworkOnline()) {
      // 如果有缓存，尝试使用缓存数据
      if (method === 'GET' && cacheKey) {
        const cached = requestCache.get(cacheKey);
        if (cached) {
          console.warn(`Network offline, using cached data for ${API_BASE_URL}${url}`);
          return cached.data;
        }
      }
      throw new Error('网络连接已断开，请检查网络设置后重试');
    }

    // Log request details with full URL
    const fullUrl = `${API_BASE_URL}${url}`;
    console.log(`=== API Request Start ===`);
    console.log(`URL: ${fullUrl}`);
    console.log(`Method: ${method}`);
    console.log(`Headers:`, { ...headers, Authorization: headers.Authorization ? 'Bearer [REDACTED]' : undefined });
    console.log(`Body:`, options.body instanceof FormData ? 'FormData object' : options.body);
    console.log(`Timeout: ${timeout}ms`);
    
    const startTime = Date.now();
    const response = await requestWithProgress(fullUrl, {
      ...options,
      headers
    }, timeout, onProgress);
    const endTime = Date.now();
    
    console.log(`=== API Request End ===`);
    console.log(`Duration: ${endTime - startTime}ms`);
    console.log(`Status: ${response.status} ${response.statusText}`);
    
    // 打印调试响应头
    const debugHeaders = {};
    response.headers.forEach((value, key) => {
      if (key.startsWith('x-debug-')) {
        try {
          // 解码 base64 编码的值
          debugHeaders[key] = value === 'undefined' ? 'undefined' : atob(value);
        } catch (e) {
          debugHeaders[key] = value;
        }
      }
    });
    if (Object.keys(debugHeaders).length > 0) {
      console.log(`Debug Headers:`, JSON.stringify(debugHeaders));
    }

    // Check if response is CSV format (for export endpoints) BEFORE reading body
    const contentType = response.headers.get('content-type') || '';
    const isCSV = contentType.includes('text/csv') || contentType.includes('charset=gbk');

    if (isCSV && response.ok) {
      // For CSV exports, get binary data and return as Blob
      console.log(`=== API Success (CSV) ===`);
      console.log(`URL: ${fullUrl}`);
      console.log(`Response Type: CSV`);
      const blob = await response.blob();
      return blob;
    }

    // Get response text for debugging (only for non-CSV responses)
    const responseText = await response.text();
    console.log(`Response Text:`, responseText);

    if (!response.ok) {
      console.error(`=== API Error ===`);
      console.error(`URL: ${fullUrl}`);
      console.error(`Status: ${response.status} ${response.statusText}`);
      console.error(`Response: ${responseText}`);

      // Try to parse as JSON if possible
      let errorData;
      try {
        errorData = JSON.parse(responseText);
      } catch {
        errorData = { message: responseText || 'An unexpected error occurred', status: response.status };
      }

      // Create error with response info for frontend handling
      // 后端错误通常是 { success:false, error }，部分接口是 { message }，
      // 这里都兼容，避免只显示 "HTTP error! status: 500"。
      const error = new Error(
        errorData.message || errorData.error || errorData.detail || `HTTP error! status: ${response.status}`
      );
      (error as any).response = {
        status: response.status,
        data: errorData
      };
      throw error;
    }

    let data;
    // Handle 204 No Content responses which have empty body
    if (response.status === 204) {
      console.log(`=== API Success ===`);
      console.log(`URL: ${fullUrl}`);
      console.log(`Response: 204 No Content`);
      data = {}; // Return empty object for 204 responses
    } else {
      try {
        data = JSON.parse(responseText);
        console.log(`=== API Success ===`);
        console.log(`URL: ${fullUrl}`);
        console.log(`Response Data:`, data);
      } catch (jsonError) {
        console.error(`=== API JSON Parse Error ===`);
        console.error(`URL: ${fullUrl}`);
        console.error(`Response Text:`, responseText);
        console.error(`Error:`, jsonError);
        throw new Error('Invalid JSON response from server');
      }
    }
    
    // Extract actual business data from response if it's wrapped
    let extractedData = data;
    if (typeof data === 'object' && data !== null) {
      // Check for common wrapped response formats
      // Special case: don't extract data from login response to preserve token
      if (url.includes('/login')) {
        extractedData = data;
      } else if (method === 'GET' && url.includes('/courses/') && !url.includes('/courses?')) {
        // GET /courses/:id returns the course object directly (no wrapper).
        // PUT /courses/:id returns { message, course }, so it must fall through
        // to the data.course branch below to avoid callers receiving the wrapper.
        extractedData = data;
      } else if (data.course) {
        extractedData = data.course;
      } else if (data.file) {
        extractedData = data.file;
      } else if (data.user) {
        extractedData = data.user;
      } else if (data.notification) {
        extractedData = data.notification;
      } else if (data.department) {
        extractedData = data.department;
      } else if (data.questionBank) {
        // For question bank details
        extractedData = data.questionBank;
      } else if (data.questionBanks) {
        // For question banks list
        extractedData = data.questionBanks;
      } else if (data.questions) {
        // For exam generation
        extractedData = data;
      } else if (url.includes('/exams/') && url.includes('/result')) {
        // Don't extract exam from exam result responses
        extractedData = data;
      } else if (url.includes('/exams/learning-reports')) {
        // For learning report responses, extract the report field
        extractedData = data.report || data;
      } else if (url.includes('/points/redeem')) {
        // For point redemption, preserve the full response structure with success flag
        extractedData = data;
      } else if (data.data) {
        // For wrapped data responses (e.g., image upload)
        extractedData = data.data;
      }
    }
    
    console.log(`=== API Success - Extracted Data ===`);
    console.log(`URL: ${fullUrl}`);
    console.log(`Extracted Data:`, extractedData);
    
    // 缓存GET请求结果
    if (cacheKey) {
      requestCache.set(cacheKey, {
        data: extractedData,
        timestamp: Date.now()
      });
    }
    
    return extractedData;
  } catch (error) {
    console.error(`=== API Request Failed ===`);
    console.error(`URL: ${API_BASE_URL}${url}`);
    console.error(`Error:`, error);
    console.error(`Error Details:`, {
      message: error instanceof Error ? error.message : String(error),
      name: error instanceof Error ? error.name : 'Unknown Error',
      stack: error instanceof Error ? error.stack : undefined
    });
    
    // 区分不同类型的错误
    let errorMessage = '请求失败';
    if (error instanceof Error) {
      if (error.message.includes('Request timed out') || error.message.includes('请求超时')) {
        errorMessage = '请求超时，请检查网络连接或稍后重试';
      } else if (error.message.includes('Failed to fetch') || error.message.includes('网络连接失败')) {
        errorMessage = '网络连接失败，请检查网络设置';
      } else {
        errorMessage = error.message;
      }
    }
    
    if (retries > 0) {
      // 检查是否是网络错误，如果是则进行重试
      const isNetworkError = error instanceof Error && 
        (error.message.includes('Network error') || 
         error.message.includes('网络连接失败') || 
         error.message.includes('Failed to fetch'));
      
      // 检查是否是429错误
      const isTooManyRequests = error instanceof Error && (
        error.message.includes('429') || 
        (error as any).response?.status === 429
      );
      
      // 只对网络错误和429错误进行重试
      if (isNetworkError || isTooManyRequests) {
        // 指数退避：第一次失败等待1秒，第二次等待2秒，第三次等待4秒
        const retryDelay = Math.pow(2, MAX_RETRIES - retries) * 1000;
        
        // 添加抖动：在等待时间中加入随机数（0到1000毫秒），防止所有请求同时重试
        const jitter = Math.random() * 1000;
        const totalDelay = retryDelay + jitter;
        
        console.log(`=== API Retry ===`);
        console.log(`URL: ${API_BASE_URL}${url}`);
        console.log(`Retries Left: ${retries - 1}`);
        console.log(`Delay: ${totalDelay}ms`);
        
        // 等待一段时间后重试
        await new Promise(resolve => setTimeout(resolve, totalDelay));
        return request(url, options, retries - 1, timeout, onProgress);
      }
    }
    
    // 针对429错误的特殊处理
    const isTooManyRequests = error instanceof Error && (
      error.message.includes('429') || 
      (error as any).response?.status === 429
    );
    if (isTooManyRequests) {
      // 如果是GET请求，尝试使用缓存数据
      if (method === 'GET' && cacheKey) {
        const cached = requestCache.get(cacheKey);
        if (cached) {
          console.warn(`API 429 Error, using cached data for ${API_BASE_URL}${url}`);
          return cached.data;
        }
      }
      
      // 保留原始错误信息，包括response数据
      const customError = new Error(error instanceof Error ? error.message : '系统繁忙，请稍后再试');
      Object.assign(customError, error, { is429Error: true });
      throw customError;
    }
    
    // 对于网络错误，如果有缓存，尝试使用缓存数据
    const isNetworkError = error instanceof Error && 
      (error.message.includes('Network error') || 
       error.message.includes('网络连接失败') || 
       error.message.includes('Failed to fetch'));
    
    if (isNetworkError && method === 'GET' && cacheKey) {
      const cached = requestCache.get(cacheKey);
      if (cached) {
        console.warn(`Network error, using cached data for ${API_BASE_URL}${url}`);
        return cached.data;
      }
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
  // 密保问题相关API
  getSecurityQuestionStatus: () => request('/users/security-question-status'),
  setSecurityQuestion: (data: { securityQuestion: string; securityAnswer: string; password: string }) => request('/users/set-security-question', { method: 'POST', body: JSON.stringify(data) }),
  // 忘记密码相关API（无需认证）
  getSecurityQuestionByEmail: (email: string) => request(`/users/security-question?email=${encodeURIComponent(email)}`),
  verifySecurityAnswer: (data: { email: string; securityAnswer: string; newPassword: string }) => request('/users/verify-security-answer', { method: 'POST', body: JSON.stringify(data) }),
  getAllUsers: (page = 1, limit = 10, filters?: { search?: string; department?: string; role?: string; status?: string; frozen?: string; sortField?: string | null; sortOrder?: 'asc' | 'desc' }, forceRefresh: boolean = false) => {
    const query = new URLSearchParams();
    query.append('page', page.toString());
    query.append('limit', limit.toString());
    if (filters?.search) query.append('search', filters.search);
    if (filters?.department) query.append('department', filters.department);
    if (filters?.role) query.append('role', filters.role);
    if (filters?.status) query.append('status', filters.status);
    if (filters?.frozen) query.append('frozen', filters.frozen);
    if (filters?.sortField) query.append('sortField', filters.sortField);
    if (filters?.sortOrder) query.append('sortOrder', filters.sortOrder);
    // 强制刷新时添加时间戳参数防止缓存
    if (forceRefresh) {
      query.append('_t', Date.now().toString());
    }
    return request(`/users?${query.toString()}`, forceRefresh ? { cache: 'no-cache' } : {});
  },
  updateUser: (userId: string, userData: any) => request(`/users/${userId}`, { method: 'PUT', body: JSON.stringify(userData) }),
  deleteUser: (userId: string) => request(`/users/${userId}`, { method: 'DELETE' }),
  getLearningTrend: (days?: number) => request(`/users/trend${days ? `?days=${days}` : ''}`),
  startLearning: (courseId: string) => request(`/users/courses/${courseId}/start`, { method: 'POST' }),
  updateLearning: (courseId: string, duration: number) => request(`/users/courses/${courseId}/update`, { method: 'PUT', body: JSON.stringify({ duration }) }),
  endLearning: (courseId: string, duration: number) => request(`/users/courses/${courseId}/end`, { method: 'PUT', body: JSON.stringify({ duration }) }),
  syncOAUsers: () => request('/users/sync-oa', { method: 'POST' }),
  batchCreateUsers: (users: any[]) => request('/users/batch-create', { method: 'POST', body: JSON.stringify({ users }) }),
  exportUsers: (filters?: { search?: string; department?: string; role?: string; status?: string; frozen?: string }) => {
    const query = new URLSearchParams();
    if (filters?.search) query.append('search', filters.search);
    if (filters?.department) query.append('department', filters.department);
    if (filters?.role) query.append('role', filters.role);
    if (filters?.status) query.append('status', filters.status);
    if (filters?.frozen) query.append('frozen', filters.frozen);
    return request(`/users/export?${query.toString()}`);
  },
  // 获取用户敏感信息（需要二级验证密码）
  getUserSensitiveInfo: (userId: string, secondaryPassword: string) => request(`/users/${userId}/sensitive-info`, {
    method: 'POST',
    body: JSON.stringify({ secondaryPassword })
  }),
  // 管理员重置用户密码
  adminResetPassword: (userId: string, password: string) => request(`/users/${userId}/reset-password`, {
    method: 'POST',
    body: JSON.stringify({ password })
  }),

  // AI生成头像
  generateAvatar: (prompt: string) => {
    return request('/users/generate-avatar', {
      method: 'POST',
      body: JSON.stringify({ prompt })
    });
  },

  // 保存AI生成的头像
  saveGeneratedAvatar: (imageUrl: string) => {
    return request('/users/save-generated-avatar', {
      method: 'POST',
      body: JSON.stringify({ imageUrl })
    });
  },

  // 重置头像为基于姓名的默认头像
  resetAvatar: () => {
    return request('/users/reset-avatar', {
      method: 'POST'
    });
  }
};

// 通知相关API
export const notificationApi = {
  getNotifications: (page: number = 1, limit: number = 10, type?: string, unreadOnly: boolean = false, forceRefresh: boolean = false) => {
    let url = `/notifications?page=${page}&limit=${limit}`;
    if (type && type !== 'all') {
      url += `&type=${type}`;
    }
    if (unreadOnly) {
      url += `&unreadOnly=true`;
    }
    // 强制刷新时添加时间戳参数防止缓存
    if (forceRefresh) {
      url += `&_t=${Date.now()}`;
    }
    return request(url, forceRefresh ? { cache: 'no-cache' } : {});
  },
  getNotificationStats: () => request('/notifications/stats'),
  getAllNotifications: () => request('/notifications'),
  getNotificationById: (id: string) => request(`/notifications/${id}`),
  markAsRead: (id: string) => request(`/notifications/${id}/read`, { method: 'PUT' }),
  markAllAsRead: (type?: string) => {
    let url = '/notifications/read-all';
    if (type && type !== 'all') {
      url += `?type=${type}`;
    }
    return request(url, { method: 'PUT' });
  },
  deleteNotification: (id: string) => request(`/notifications/${id}`, { method: 'DELETE' }),
  clearAllNotifications: (type?: string) => {
    let url = '/notifications/clear-all';
    if (type && type !== 'all') {
      url += `?type=${type}`;
    }
    return request(url, { method: 'DELETE' });
  },
  getUnreadCount: () => request('/notifications/unread-count')
};

// 公告相关API
export const announcementApi = {
  getAnnouncements: (page: number = 1, limit: number = 10) => {
    return request(`/announcements?page=${page}&limit=${limit}`);
  },
  getAnnouncementById: (id: string) => request(`/announcements/${id}`),
  createAnnouncement: (data: { title: string; content: string; targetDepartments?: string[]; isAllUsers?: boolean }) => {
    return request('/announcements', { method: 'POST', body: JSON.stringify(data) });
  },
  deleteAnnouncement: (id: string) => request(`/announcements/${id}`, { method: 'DELETE' }),
  searchAnnouncements: (keyword: string, page: number = 1, limit: number = 10) => {
    return request(`/announcements/search?keyword=${encodeURIComponent(keyword)}&page=${page}&limit=${limit}`);
  }
};

// 课程相关API
export const courseApi = {
  getAllCourses: (filters?: { department?: string; type?: string; status?: string }, forceRefresh?: boolean) => {
    const query = new URLSearchParams();
    if (filters?.department) query.append('department', filters.department);
    if (filters?.type) query.append('type', filters.type);
    if (filters?.status) query.append('status', filters.status);
    return request(`/courses?${query.toString()}`, forceRefresh ? { cache: 'no-cache' } : {});
  },
  getCourseById: (id: string, forceRefresh?: boolean) => request(`/courses/${id}`, forceRefresh ? { cache: 'no-cache' } : {}),
  createCourse: (courseData: any) => request('/courses', { method: 'POST', body: JSON.stringify(courseData) }),
  updateCourse: (id: string, courseData: any) => request(`/courses/${id}`, { method: 'PUT', body: JSON.stringify(courseData) }),
  deleteCourse: (id: string) => request(`/courses/${id}`, { method: 'DELETE' }),
  deleteCoursesBulk: (ids: string[]) => request(`/courses/bulk/delete?ids=${ids.join(',')}`, { method: 'GET' }),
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
  pauseSession: (id: string, sessionId: string, remainingTime: number) => request(`/courses/${id}/pause`, { method: 'POST', body: JSON.stringify({ sessionId, remainingTime }) }),
  resumeSession: (id: string, sessionId: string) => request(`/courses/${id}/resume`, { method: 'POST', body: JSON.stringify({ sessionId }) }),
  expireSession: (id: string, sessionId: string) => request(`/courses/${id}/expire`, { method: 'POST', body: JSON.stringify({ sessionId }) }),
  finishLearning: (id: string, sessionId: string) => request(`/courses/${id}/finish-learning`, { method: 'POST', body: JSON.stringify({ sessionId }) }),
  getActiveSession: (id: string) => request(`/courses/${id}/active-session`, { cache: 'no-cache' }),
  getLearningSessions: (id: string) => request(`/courses/${id}/learning-sessions`),
  getCourseProgress: (id: string) => request(`/courses/${id}/my-progress`),

  // 上传课程封面图片
  uploadCourseThumbnail: (file: File, onProgress?: (progress: number, uploaded: number, total: number) => void) => {
    const formData = new FormData();
    formData.append('image', file);
    return request('/courses/upload-thumbnail', {
      method: 'POST',
      headers: {},
      body: formData
    }, 3, 300000, onProgress);
  },

  // AI生成课程封面图片
  generateCourseThumbnail: (prompt: string, negativePrompt?: string) => {
    return request('/courses/generate-thumbnail', {
      method: 'POST',
      body: JSON.stringify({ prompt, negativePrompt })
    });
  },

  // 保存AI生成的封面图片到本地
  saveGeneratedThumbnail: (imageUrl: string) => {
    return request('/courses/save-generated-thumbnail', {
      method: 'POST',
      body: JSON.stringify({ imageUrl })
    });
  },

  // 课程排序管理相关API
  getCoursesForSortManagement: (status?: string) => {
    const query = new URLSearchParams();
    if (status) query.append('status', status);
    return request(`/courses/admin/sort-management?${query.toString()}`);
  },
  updateCourseSortOrder: (courseId: string, sortOrder: number) => {
    return request(`/courses/${courseId}/sort-order`, {
      method: 'PUT',
      body: JSON.stringify({ sortOrder })
    });
  },
  updateCoursesSortOrderBulk: (courses: { courseId: string; sortOrder: number }[]) => {
    return request('/courses/admin/sort-order/bulk', {
      method: 'PUT',
      body: JSON.stringify({ courses })
    });
  },
  toggleCoursePin: (courseId: string, isPinned: boolean) => {
    return request(`/courses/${courseId}/pin`, {
      method: 'PUT',
      body: JSON.stringify({ isPinned })
    });
  },

  // KS 数据检查与修复（管理员专用）
  checkKSSync: () => {
    return request('/courses/check-ks-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, MAX_RETRIES, 120000); // 120s 超时
  },
  fixKSSync: () => {
    return request('/courses/fix-ks-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, MAX_RETRIES, 300000); // 300s 超时
  }
};

// 考试相关API
export const examApi = {
  getAllExams: (filters?: { courseId?: string; type?: string; status?: string }, page = 1, limit = 10, forceRefresh?: boolean) => {
    const query = new URLSearchParams();
    if (filters?.courseId) query.append('courseId', filters.courseId);
    if (filters?.status) query.append('status', filters.status);
    query.append('page', page.toString());
    query.append('limit', limit.toString());
    // 添加防缓存参数，确保每次请求都是最新数据
    query.append('_t', new Date().getTime().toString());
    return request(`/exams?${query.toString()}`, forceRefresh ? { cache: 'no-cache' } : {});
  },
  getExamById: (id: string) => request(`/exams/${id}`),
  getExamDashboard: (id: string) => request(`/exams/${id}/dashboard`),
  createExam: (examData: any) => request('/exams', { method: 'POST', body: JSON.stringify(examData) }),
  updateExam: (id: string, examData: any) => request(`/exams/${id}`, { method: 'PUT', body: JSON.stringify(examData) }),
  deleteExam: (id: string) => request(`/exams/${id}`, { method: 'DELETE' }),
  deleteExamByCourse: (courseId: string) => request(`/exams/course/${courseId}`, { method: 'DELETE' }),
  startExam: (id: string) => request(`/exams/${id}/start`, { method: 'POST' }),
  submitExam: (id: string, answers: Record<string, string>, durationUsed?: number) => request(`/exams/${id}/submit`, { method: 'POST', body: JSON.stringify({ answers, durationUsed }) }),
  getExamResult: (id: string) => request(`/exams/${id}/result`),
  generateExam: (examData: any, options?: { timeout?: number }) => request('/exams/generate', { method: 'POST', body: JSON.stringify(examData) }, MAX_RETRIES, options?.timeout || REQUEST_TIMEOUT),
  generateExamQuestions: (questionData: any) => request('/exams/generate', { method: 'POST', body: JSON.stringify(questionData) }, MAX_RETRIES, REQUEST_TIMEOUT),
  generateQuestionsByDocuments: (data: { docIds: string[]; totalQuestions: number; userId: string; questionTypes?: Record<string, number>; documentWeights?: Array<{ id: string; weight: number }> }) => request('/exams/generate-by-documents', { method: 'POST', body: JSON.stringify(data) }, MAX_RETRIES, REQUEST_TIMEOUT),
  getExamParticipants: (id: string) => request(`/exams/${id}/participants`),
  getExamStatistics: (id: string) => request(`/exams/${id}/statistics`),
  resetExamAttempts: (examId: string, userId: string, resetType: string = 'full', addCount?: number) => request(`/exams/${examId}/reset/${userId}`, { method: 'POST', body: JSON.stringify({ resetType, addCount }) }),
  extendDeadline: (id: string, data: { deadline: string }) => request(`/exams/${id}/extend-deadline`, { method: 'PUT', body: JSON.stringify(data) }),
  consumeExamAttempt: (id: string) => request(`/exams/${id}/consume-attempt`, { method: 'POST' }),
  // 免考相关 API
  setExempt: (examId: string, userId: string, reason?: string) => request(`/exams/${examId}/exempt`, { method: 'POST', body: JSON.stringify({ examId, userId, reason }) }),
  removeExempt: (examId: string, userId: string) => request(`/exams/${examId}/exempt`, { method: 'DELETE', body: JSON.stringify({ examId, userId }) }),
  getExemptUsers: (examId: string) => request(`/exams/${examId}/exempts`),
  checkExempt: (examId: string) => request(`/exams/${examId}/check-exempt`),
  // 学习报告相关 API
  getLearningReport: (resultId: string, forceRefresh?: boolean) => request(`/exams/learning-reports/${resultId}`, forceRefresh ? { cache: 'no-cache' } : {}),
  getUserLearningReports: (page = 1, limit = 10) => request(`/exams/learning-reports?page=${page}&limit=${limit}`),
  // 成绩审核相关 API
  getPendingReviews: (examId: string) => request(`/exams/${examId}/pending-reviews`),
  reviewScores: (examId: string, reviews: Array<{ resultId: string; status: 'approved' | 'rejected'; manualScore?: number; comment?: string }>) =>
    request(`/exams/${examId}/review-scores`, { method: 'POST', body: JSON.stringify({ reviews }) }),
  reviewAllScores: (examId: string, status: 'approved' | 'rejected', comment?: string) =>
    request(`/exams/${examId}/review-all`, { method: 'POST', body: JSON.stringify({ status, comment }) }),
  getReviewedScores: (examId: string) => request(`/exams/${examId}/reviewed-scores`),
  // PDF 上传
  uploadPdf: (file: File) => {
    const formData = new FormData();
    formData.append('pdf', file);
    return request('/exams/upload-pdf', {
      method: 'POST',
      body: formData,
      // @ts-ignore
      headers: {} // let browser set multipart headers
    });
  }
};

// 考情分析报告相关API
export const examAnalysisReportApi = {
  // 获取可用于分析的考试列表
  getAvailableExams: () => request('/exam-analysis-reports/available-exams'),

  // 创建考情分析报告
  createReport: (data: { examIds: string[]; reportType: 'single' | 'multiple' }) =>
    request('/exam-analysis-reports', { method: 'POST', body: JSON.stringify(data) }),

  // 获取考情分析报告列表
  getReports: (page = 1, limit = 10, status?: string, forceRefresh: boolean = false) => {
    const query = new URLSearchParams();
    query.append('page', page.toString());
    query.append('limit', limit.toString());
    if (status) query.append('status', status);
    // 添加时间戳参数用于强制刷新，绕过缓存
    if (forceRefresh) {
      query.append('_t', Date.now().toString());
    }
    return request(`/exam-analysis-reports?${query.toString()}`, forceRefresh ? { cache: 'no-cache' } : {});
  },
  
  // 获取单个考情分析报告详情
  getReportById: (id: string, forceRefresh: boolean = false) => {
    const query = new URLSearchParams();
    if (forceRefresh) {
      query.append('_t', Date.now().toString());
    }
    const queryString = query.toString();
    return request(`/exam-analysis-reports/${id}${queryString ? `?${queryString}` : ''}`, forceRefresh ? { cache: 'no-cache' } : {});
  },

  // 检查报告生成状态
  checkReportStatus: (id: string, forceRefresh: boolean = false) => {
    const query = new URLSearchParams();
    if (forceRefresh) {
      query.append('_t', Date.now().toString());
    }
    const queryString = query.toString();
    return request(`/exam-analysis-reports/${id}/status${queryString ? `?${queryString}` : ''}`, forceRefresh ? { cache: 'no-cache' } : {});
  },
  
  // 下载考情分析报告
  downloadReport: (id: string, format: 'md' | 'pdf' = 'md') => {
    return request(`/exam-analysis-reports/${id}/download?format=${format}`);
  },
  
  // 删除考情分析报告
  deleteReport: (id: string) => request(`/exam-analysis-reports/${id}`, { method: 'DELETE' })
};

// 全站数据分析报告相关API
export const siteAnalysisReportApi = {
  // 创建全站数据分析报告
  createReport: (data: { reportType: 'weekly' | 'monthly' | 'quarterly'; startDate: string; endDate: string }) =>
    request('/site-analysis-reports', { method: 'POST', body: JSON.stringify(data) }),

  // 获取全站数据分析报告列表
  getReports: (page = 1, limit = 10, timestamp = '') => {
    const query = new URLSearchParams();
    query.append('page', page.toString());
    query.append('limit', limit.toString());
    // 添加时间戳参数用于强制刷新，绕过缓存
    if (timestamp) {
      query.append('_t', timestamp);
    }
    return request(`/site-analysis-reports?${query.toString()}`);
  },

  // 获取单个全站数据分析报告详情
  getReportById: (id: string) => request(`/site-analysis-reports/${id}`),

  // 检查报告生成状态
  checkReportStatus: (id: string) => request(`/site-analysis-reports/${id}/status`),

  // 下载全站数据分析报告
  downloadReport: (id: string, format: 'md' | 'pdf' = 'md') => {
    return request(`/site-analysis-reports/${id}/download${format === 'pdf' ? '-pdf' : ''}`);
  },

  // 删除全站数据分析报告
  deleteReport: (id: string) => request(`/site-analysis-reports/${id}`, { method: 'DELETE' })
};



// 文件上传API
export const fileApi = {
  uploadFile: (file: File, courseId: string, resourceType: string, courseName?: string, parentFolderId?: string, onProgress?: (progress: number, uploaded: number, total: number) => void) => {
    const formData = new FormData();

    // 🔥 关键修改：务必将文本字段放在文件之前 append
    // 这样 Multer 在处理 file 之前就能在 req.body 中读到这些数据
    formData.append('courseId', courseId);
    formData.append('resourceType', resourceType);

    if (courseName) {
      formData.append('courseName', courseName);
    }
    if (parentFolderId) {
      formData.append('parentFolderId', parentFolderId);
    }

    // 最后再放入文件
    formData.append('file', file);

    // 使用封装的request函数，统一处理API请求
    // 为文件上传使用更长的超时时间
    return request('/files/upload', {
      method: 'POST',
      headers: {},
      body: formData
    }, MAX_RETRIES, UPLOAD_TIMEOUT, onProgress);
  },

  // 批量上传文件API
  uploadMultipleFiles: (files: File[], courseId: string, courseName: string, parentFolderId: string, onProgress?: (progress: number, uploaded: number, total: number) => void) => {
    const formData = new FormData();

    // 🔥 关键修改：同样，批量上传也要先放文本字段
    formData.append('courseId', courseId);
    formData.append('courseName', courseName);
    formData.append('parentFolderId', parentFolderId);

    // 然后再循环放入文件
    files.forEach((file) => {
      formData.append('files', file);
    });

    // 使用封装的request函数，统一处理API请求
    return request('/files/upload-multiple', {
      method: 'POST',
      headers: {},
      body: formData
    }, MAX_RETRIES, UPLOAD_TIMEOUT, onProgress);
  },

  // 删除文件API
  deleteFile: (fileId: string) => {
    return request(`/files/${fileId}`, {
      method: 'DELETE'
    });
  },

  // 获取文件预览信息（返回带短时效令牌的内联预览地址）
  getPreviewInfo: (fileId: string): Promise<{
    canPreview: boolean;
    kind: 'passthrough' | 'convert' | null;
    contentType?: string;
    previewUrl?: string;
    downloadUrl?: string;
    isDownloadable?: boolean;
    reason?: string;
  }> => {
    return request(`/files/${fileId}/preview-info`);
  },

  // 下载文件API - 返回Blob用于前端下载
  downloadFile: async (fileId: string, fileName?: string): Promise<{ blob: Blob; fileName: string }> => {
    const token = localStorage.getItem('token');
    const response = await fetch(`${API_BASE_URL}/files/${fileId}/download`, {
      method: 'GET',
      headers: token ? { 'Authorization': `Bearer ${token}` } : {}
    });

    if (!response.ok) {
      if (response.status === 403) {
        throw new Error('该文件不允许下载');
      }
      if (response.status === 404) {
        throw new Error('文件不存在');
      }
      throw new Error(`下载失败: ${response.status}`);
    }

    // 从Content-Disposition头获取文件名
    const contentDisposition = response.headers.get('Content-Disposition');
    let downloadFileName = fileName || 'download';
    if (contentDisposition) {
      const match = contentDisposition.match(/filename="(.+)"/);
      if (match) {
        downloadFileName = decodeURIComponent(match[1]);
      }
    }

    const blob = await response.blob();
    return { blob, fileName: downloadFileName };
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

// 题库相关API
export const questionBankApi = {
  getAllQuestionBanks: (filters?: { courseId?: string }, page = 1, limit = 10, forceRefresh?: boolean) => {
    const query = new URLSearchParams();
    if (filters?.courseId) query.append('courseId', filters.courseId);
    query.append('page', page.toString());
    query.append('limit', limit.toString());
    return request(`/question-banks?${query.toString()}`, forceRefresh ? { cache: 'no-cache' } : {});
  },
  createQuestionBank: (bankData: { courseId: string }) => request('/question-banks', { method: 'POST', body: JSON.stringify(bankData) }),
  getQuestionBankById: (id: string) => request(`/question-banks/${id}`),
  updateQuestionBank: (id: string, bankData: { name: string }) => request(`/question-banks/${id}`, { method: 'PUT', body: JSON.stringify(bankData) }),
  deleteQuestionBank: (id: string) => request(`/question-banks/${id}`, { method: 'DELETE' }),
  getQuestionsByBankId: (id: string, questionType?: string, forceRefresh?: boolean) => {
    const query = new URLSearchParams();
    if (questionType) query.append('questionType', questionType);
    const options: RequestInit = forceRefresh ? { cache: 'no-cache' } : {};
    return request(`/question-banks/${id}/questions?${query.toString()}`, options);
  },
  addQuestionToBank: (bankId: string, questions: any[]) => request(`/question-banks/${bankId}/questions`, { method: 'POST', body: JSON.stringify({ questions }) }),
  removeQuestionFromBank: (bankId: string, questionId: string) => request(`/question-banks/${bankId}/questions/${questionId}`, { method: 'DELETE' }),
  updateQuestionInBank: (bankId: string, questionId: string, questionData: any) => request(`/question-banks/${bankId}/questions/${questionId}`, { method: 'PUT', body: JSON.stringify(questionData) }),
  generateQuestionsForBank: (bankId: string, params: { countChoice?: number; countMultipleChoice?: number; countTrueFalse?: number; countFillInBlank?: number; countFillInBlankMulti?: number }) => request(`/question-banks/${bankId}/generate-questions`, { method: 'POST', body: JSON.stringify(params) }),
  saveGeneratedQuestionsToBank: (bankId: string, questions: any[]) => request(`/question-banks/${bankId}/save-generated-questions`, { method: 'POST', body: JSON.stringify({ questions }) }),
  extractQuestionsFromBank: (bankId: string, params: { countSingle?: number; countMultiple?: number; countJudgment?: number; countFill?: number; countFillMulti?: number }) => request(`/question-banks/${bankId}/extract-questions`, { method: 'POST', body: JSON.stringify(params) })
};

// 任务相关API
export const taskApi = {
  getTasks: async () => {
    // 直接调用真实接口获取数据，设置cache: 'no-cache'强制刷新缓存
    const response = await request('/tasks', { cache: 'no-cache' });
    
    // 确保返回的是数组
    const taskList = Array.isArray(response) ? response : [];
    
    // 将后端返回的日期字符串转换为JavaScript Date对象
    return taskList.map((task: any) => ({
      id: task.id,
      title: task.title,
      description: task.content || task.description,
      content: task.content || task.description,
      type: task.type || 'COURSE',
      status: task.status || 'PENDING',
      assigneeId: task.assigneeId,
      assigneeName: task.assigneeName,
      assigneeEmail: task.assigneeEmail || '',
      creatorId: task.creatorId,
      creatorName: task.creatorName,
      createdAt: new Date(task.createdAt),
      updatedAt: new Date(task.updatedAt),
      course: task.course,
      exam: task.exam
    }));
  },

  createTask: async (taskData: any) => {
    // 准备请求体，确保符合接口文档要求
    const requestBody = {
      title: taskData.title,
      content: taskData.description || taskData.content,
      assigneeId: taskData.assigneeId,
      assigneeName: taskData.assigneeName,
      assigneeEmail: taskData.assigneeEmail,
      creatorId: taskData.creatorId,
      creatorName: taskData.creatorName,
      type: taskData.type
    };
    
    // 直接提交给后端
    return await request('/tasks', {
      method: 'POST',
      body: JSON.stringify(requestBody)
    });
  },

  updateTask: async (taskId: string, taskData: any) => {
    // 准备请求体，确保符合接口文档要求
    const requestBody = {
      title: taskData.title,
      content: taskData.description || taskData.content,
      type: taskData.type,
      status: taskData.status,
      course: taskData.course,
      exam: taskData.exam
    };
    
    // 调用后端API更新任务
    return await request(`/tasks/${taskId}`, {
      method: 'PUT',
      body: JSON.stringify(requestBody)
    });
  },

  deleteTask: async (taskId: string) => {
    // 调用后端API删除任务
    return await request(`/tasks/${taskId}`, {
      method: 'DELETE'
    });
  }
};

// 交流中心相关API
export const communicationApi = {
  // 获取可评论资源列表 (用于前端下拉框)
  getTargets: (type: 'COURSE' | 'EXAM') => {
    return request(`/communication/targets?type=${type}`);
  },

  // 提交内容
  submitPost: (data: {
    type: 'COURSE' | 'EXAM' | 'SUGGESTION';
    targetId: string | null;
    category: string | null;
    content: string;
    isAnonymous: boolean;
  }) => {
    return request('/communication/submit', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  // 获取评论列表 (前台展示)
  getPosts: (params: {
    type: 'COURSE' | 'EXAM' | 'SUGGESTION';
    targetId: string;
    page: number;
    pageSize?: number;
    sortBy?: 'created_at' | 'like_count' | 'flower_count';
  }) => {
    const { type, targetId, page, pageSize, sortBy } = params;
    const queryParams = new URLSearchParams({
      type,
      targetId,
      page: page.toString(),
      ...(pageSize && { pageSize: pageSize.toString() }),
      ...(sortBy && { sortBy })
    });
    return request(`/communication/list?${queryParams.toString()}`);
  },

  // 获取我的记录
  getMyPosts: () => {
    return request('/communication/my-posts');
  },

  // 获取所有通过审核的内容（用于交流中心首页）
  getAllApprovedPosts: (params: { page: number; pageSize: number; sortBy?: 'default' | 'like_count' | 'flower_count' } = { page: 1, pageSize: 20 }) => {
    const { page, pageSize, sortBy } = params;
    let url = `/communication/all?page=${page}&pageSize=${pageSize}`;
    if (sortBy) {
      url += `&sortBy=${sortBy}`;
    }
    return request(url);
  },

  // 管理员获取待审核内容
  getPendingPosts: (params: { page: number; pageSize: number } = { page: 1, pageSize: 10 }) => {
    const { page, pageSize } = params;
    return request(`/communication/admin/pending-list?page=${page}&pageSize=${pageSize}`);
  },

  // 管理员审核内容
  auditPost: (data: {
    id: string;
    action: 'APPROVE' | 'REJECT';
    reason?: string;
  }) => {
    return request('/communication/admin/audit', {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  // 获取所有已通过审核的内容（用于管理员管理）
  getApprovedPostsForAdmin: (params: { page: number; pageSize: number } = { page: 1, pageSize: 10 }) => {
    const { page, pageSize } = params;
    return request(`/communication/admin/approved-list?page=${page}&pageSize=${pageSize}`);
  },

  // 删除内容
  deletePost: (postId: string) => {
    return request(`/communication/admin/delete/${postId}`, {
      method: 'DELETE'
    });
  },

  // 切换置顶状态
  togglePinPost: (postId: string) => {
    return request(`/communication/admin/toggle-pin/${postId}`, {
      method: 'PUT'
    });
  }
};

// 点赞/送花相关API
export const reactionApi = {
  // 添加/取消反应（点赞/送花）
  toggleReaction: (data: {
    postId: string;
    reactionType: 'LIKE' | 'FLOWER';
  }) => {
    return request('/reactions/toggle', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  // 获取用户对多个帖子的反应状态
  getUserReactions: (postIds: string[]) => {
    return request(`/reactions/user-reactions?postIds=${postIds.join(',')}`);
  },

  // 获取单个帖子的反应统计
  getPostReactionStats: (postId: string) => {
    return request(`/reactions/stats/${postId}`);
  },

  // 批量获取多个帖子的反应统计
  getBatchReactionStats: (postIds: string[]) => {
    return request(`/reactions/batch-stats?postIds=${postIds.join(',')}`);
  }
};

// 成长中心相关API
export const pointApi = {
  // 获取积分余额
  getPointBalance: () => request('/points/balance'),
  
  // 获取积分流水
  getPointLogs: (limit?: number, offset?: number) => {
    let url = '/points/logs';
    if (limit !== undefined && offset !== undefined) {
      url += `?limit=${limit}&offset=${offset}`;
    }
    return request(url);
  },
  
  // 获取商品列表（仅上架，支持分页）
  getGoods: (page?: number, limit?: number) => {
    let url = '/points/goods';
    if (page !== undefined && limit !== undefined) {
      url += `?page=${page}&limit=${limit}`;
    }
    return request(url);
  },
  
  // 获取所有商品（管理员）
  getAllGoods: () => request('/points/admin/goods'),
  
  // 创建商品
  createGood: (goodData: any) => request('/points/admin/goods', {
    method: 'POST',
    body: JSON.stringify(goodData)
  }),
  
  // 更新商品
  updateGood: (goodId: string, goodData: any) => request(`/points/admin/goods/${goodId}`, {
    method: 'PUT',
    body: JSON.stringify(goodData)
  }),
  
  // 更新商品状态
  updateGoodStatus: (goodId: string, status: 'ON_SHELF' | 'OFF_SHELF') => request(`/points/admin/goods/${goodId}`, {
    method: 'PUT',
    body: JSON.stringify({ status })
  }),
  
  // 删除商品
  deleteGood: (goodId: string) => request(`/points/admin/goods/${goodId}`, {
    method: 'DELETE'
  }),
  
  // 兑换商品
  redeemGood: (goodId: number) => request('/points/redeem', {
    method: 'POST',
    body: JSON.stringify({ goodId })
  }),

  
  // 获取兑换订单
  getOrders: () => request('/points/orders'),
  
  // 获取所有兑换订单（管理员）
  getAllOrders: () => request('/points/admin/orders'),
  
  // 完成订单
  completeOrder: (orderId: string) => request(`/points/admin/orders/${orderId}/complete`, {
    method: 'PUT'
  }),

  // 删除订单
  deleteOrder: (orderId: string) => request(`/points/admin/orders/${orderId}`, {
    method: 'DELETE'
  }),

  // 手动添加积分
  addManualPoints: (userId: string, points: number, remark: string) => request('/points/admin/adjust-points', {
    method: 'POST',
    body: JSON.stringify({ userId, points, reason: remark })
  }),
  
  // 获取干预记录
  getInterventionLogs: () => request('/points/admin/adjust-points/logs'),

  // 获取所有用户积分情况
  getAllUserPoints: () => request('/points/admin/users/points'),

  // 获取积分自动发放配置
  getPointConfigs: () => request('/points/admin/configs'),

  // 更新积分自动发放配置
  updatePointConfig: (configType: string, configValue: number) => request('/points/admin/configs', {
    method: 'PUT',
    body: JSON.stringify({ configType, configValue })
  }),

  // 获取积分自动发放记录
  getAutoPointLogs: (page?: number, limit?: number, search?: string) => {
    const params = new URLSearchParams();
    if (page) params.append('page', page.toString());
    if (limit) params.append('limit', limit.toString());
    if (search) params.append('search', search);
    return request(`/points/admin/auto-logs?${params.toString()}`);
  },

  // 上传商品图片
  uploadGoodImage: (file: File, onProgress?: (progress: number, uploaded: number, total: number) => void) => {
    const formData = new FormData();
    formData.append('image', file);
    formData.append('goodsUpload', 'true');
    return request('/points/admin/goods/upload', {
      method: 'POST',
      headers: {},
      body: formData
    }, 3, 300000, onProgress);
  },

  // 清理未使用的商品图片
  cleanupUnusedImages: () => request('/points/admin/goods/cleanup-images', {
    method: 'POST'
  })
};

// 标签相关API
export const tagApi = {
  // 获取所有标签（支持搜索）
  getAllTags: (params?: { search?: string; limit?: number; sortBy?: 'usageCount' | 'name' | 'createdAt' }) => {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    if (params?.limit) query.append('limit', params.limit.toString());
    if (params?.sortBy) query.append('sortBy', params.sortBy);
    return request(`/tags?${query.toString()}`);
  },

  // 获取热门标签
  getPopularTags: (limit?: number) => {
    const query = limit ? `?limit=${limit}` : '';
    return request(`/tags/popular${query}`);
  },

  // 创建新标签
  createTag: (name: string, color?: string) => request('/tags', {
    method: 'POST',
    body: JSON.stringify({ name, color })
  }),

  // 更新标签
  updateTag: (id: string, data: { name?: string; color?: string }) => request(`/tags/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),

  // 删除标签
  deleteTag: (id: string) => request(`/tags/${id}`, { method: 'DELETE' }),

  // 合并标签
  mergeTags: (sourceTagId: string, targetTagId: string) => request('/tags/merge', {
    method: 'POST',
    body: JSON.stringify({ sourceTagId, targetTagId })
  }),

  // 获取课程的标签
  getCourseTags: (courseId: string) => request(`/tags/course/${courseId}`),

  // 设置课程的标签（完全替换）
  setCourseTags: (courseId: string, tagIds: string[]) => request(`/tags/course/${courseId}`, {
    method: 'PUT',
    body: JSON.stringify({ tagIds })
  }),

  // 添加单个标签到课程
  addTagToCourse: (courseId: string, tagId: string) => request(`/tags/course/${courseId}`, {
    method: 'POST',
    body: JSON.stringify({ tagId })
  }),

  // 从课程中移除标签
  removeTagFromCourse: (courseId: string, tagId: string) => request(`/tags/course/${courseId}/${tagId}`, {
    method: 'DELETE'
  }),

  // 按标签获取课程
  getCoursesByTag: (tagId: string, page?: number, limit?: number) => {
    const query = new URLSearchParams();
    if (page) query.append('page', page.toString());
    if (limit) query.append('limit', limit.toString());
    return request(`/tags/${tagId}/courses?${query.toString()}`);
  }
};

// 系统日志相关API
export const systemLogApi = {
  // 创建系统日志（用于前端记录事件）
  createLog: (logData: {
    eventCategory?: string;
    operationType: string;
    operationDesc: string;
    targetId?: string;
    targetType?: string;
    targetName?: string;
    metadata?: object;
    status?: string;
  }) => request('/system-logs', {
    method: 'POST',
    body: JSON.stringify(logData)
  }),

  // 获取系统日志列表（支持筛选和分页）
  getLogs: (params?: {
    page?: number;
    pageSize?: number;
    startDate?: string;
    endDate?: string;
    userId?: string;
    username?: string;
    eventCategory?: string;
    operationType?: string;
    status?: string;
    targetType?: string;
    search?: string;
  }) => {
    const query = new URLSearchParams();
    if (params?.page) query.append('page', params.page.toString());
    if (params?.pageSize) query.append('pageSize', params.pageSize.toString());
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.userId) query.append('userId', params.userId);
    if (params?.username) query.append('username', params.username);
    if (params?.eventCategory) query.append('eventCategory', params.eventCategory);
    if (params?.operationType) query.append('operationType', params.operationType);
    if (params?.status) query.append('status', params.status);
    if (params?.targetType) query.append('targetType', params.targetType);
    if (params?.search) query.append('search', params.search);
    return request(`/system-logs?${query.toString()}`);
  },

  // 获取单条日志详情
  getLogById: (id: string) => request(`/system-logs/${id}`),

  // 删除单条日志
  deleteLog: (id: string) => request(`/system-logs/${id}`, {
    method: 'DELETE'
  }),

  // 获取事件类别列表
  getEventCategories: () => request('/system-logs/event-categories'),

  // 获取操作类型列表
  getOperationTypes: () => request('/system-logs/operation-types'),

  // 获取日志统计信息
  getStatistics: (params?: { startDate?: string; endDate?: string; userId?: string }) => {
    const query = new URLSearchParams();
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.userId) query.append('userId', params.userId);
    return request(`/system-logs/statistics?${query.toString()}`);
  },

  // 导出日志
  exportLogs: (params?: { startDate?: string; endDate?: string; eventCategory?: string; operationType?: string; format?: 'json' | 'csv' }) => {
    const query = new URLSearchParams();
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.eventCategory) query.append('eventCategory', params.eventCategory);
    if (params?.operationType) query.append('operationType', params.operationType);
    if (params?.format) query.append('format', params.format);
    return request(`/system-logs/export?${query.toString()}`);
  },

  // 清理旧日志
  deleteOldLogs: (days: number = 90) => request('/system-logs/cleanup', {
    method: 'DELETE',
    body: JSON.stringify({ days })
  }),

  // 批量删除日志
  deleteLogsBulk: (ids: string[]) => request('/system-logs/bulk-delete', {
    method: 'POST',
    body: JSON.stringify({ ids })
  })
};

// 通用下载辅助函数（用于导出二进制文件）
const downloadFile = async (url: string, defaultFileName: string = 'download.xlsx') => {
  const token = localStorage.getItem('token');
  const fullUrl = `${API_BASE_URL}${url}`;
  const response = await fetch(fullUrl, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  });

  if (!response.ok) {
    const text = await response.text();
    let message = '导出失败';
    try {
      const data = JSON.parse(text);
      message = data.message || message;
    } catch {
      message = text || message;
    }
    throw new Error(message);
  }

  const blob = await response.blob();
  const contentDisposition = response.headers.get('Content-Disposition');
  let fileName = defaultFileName;
  if (contentDisposition) {
    const match = contentDisposition.match(/filename\*?=UTF-8''(.+)/);
    if (match) fileName = decodeURIComponent(match[1]);
  }

  const downloadUrl = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = downloadUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  window.URL.revokeObjectURL(downloadUrl);
  document.body.removeChild(a);
};

// 导出相关API
export const exportApi = {
  exportCourseParticipants: (courseId: string) =>
    downloadFile(`/courses/${courseId}/export-participants`, '学员数据.xlsx'),
  exportTrainingRecords: () =>
    downloadFile('/courses/export/training-records', '培训记录_全站.xlsx')
};
