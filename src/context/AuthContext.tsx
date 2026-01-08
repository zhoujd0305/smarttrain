import React, { createContext, useState, useEffect, useContext, useRef, ReactNode } from 'react';
import { useNotification } from './NotificationContext';

// Define user type
interface User {
  id: string;
  name: string;
  email: string;
  role: 'ENTERPRISE_ADMIN' | 'ADMIN' | 'EMPLOYEE';
  department: string; // Changed from department_id to department to match backend
  is_active: boolean;
  is_lock: boolean;
  avatar: string;
  lastActive?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

// Define SSO params type
interface SSOParams {
  loginid: string;
  timestamp: string;
  ssotoken: string;
}

// Define auth context type
interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  ssoLogin: (userName: string, ssoParams?: SSOParams, redirect?: string) => Promise<void>;
  register: (name: string, email: string, password: string, department_id: string, role?: 'ENTERPRISE_ADMIN' | 'ADMIN' | 'EMPLOYEE') => Promise<void>;
  logout: () => void;
  loading: boolean;
  error: string | null;
  clearError: () => void;
}

// Create auth context
const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Auth provider component
interface AuthProviderProps {
  children: ReactNode;
}

// API Base URL
const API_BASE_URL = '/api';

// Auth provider component
export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(localStorage.getItem('token'));
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const { showNotification } = useNotification();
  
  // 请求状态跟踪，避免重复的用户信息请求
  const isFetchingProfile = useRef(false);
  // SSO登录状态跟踪，避免重复的SSO登录请求
  const isSSOLoggingIn = useRef(false);
  // 标记SSO登录是否已经尝试过，避免重复尝试
  const hasSSOAttempted = useRef(false);

  // Check if user is authenticated
  const isAuthenticated = !!token && !!user;

  // Clear error
  const clearError = () => setError(null);

  // Logout function
  const logout = () => {
    // Remove token from localStorage
    localStorage.removeItem('token');
    setToken(null);
    setUser(null);
    setError(null);
  };

  // Fetch user profile
  const fetchUserProfile = async () => {
    if (!token || isFetchingProfile.current) return;

    try {
      isFetchingProfile.current = true;
      const response = await fetch(`${API_BASE_URL}/users/profile`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      if (!response.ok) {
        throw new Error('Failed to fetch user profile');
      }

      const userData = await response.json();
      setUser(userData);
    } catch (err: any) {
      console.error('Error fetching user profile:', err);
      // If fetching profile fails, logout user
      logout();
    } finally {
      isFetchingProfile.current = false;
    }
  };

  // Effect to fetch user profile on token change
  useEffect(() => {
    if (token) {
      fetchUserProfile();
    } else {
      setUser(null);
    }
  }, [token]);

  // Login function
  const login = async (email: string, password: string) => {
    setLoading(true);
    setError(null);

    try {
      console.log('Sending login request to:', `${API_BASE_URL}/users/login`);
      console.log('Request body:', { email, password });
      const response = await fetch(`${API_BASE_URL}/users/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ email, password })
      });
      console.log('Login response status:', response.status);
      console.log('Login response headers:', response.headers);
      const responseText = await response.text();
      console.log('Login response text:', responseText);
      let responseData;
      try {
        responseData = JSON.parse(responseText);
      } catch (e) {
        console.error('Failed to parse response:', e);
        throw new Error('Invalid response from server');
      }

      if (!response.ok) {
        // Use already parsed responseData for error handling
        const errorData = responseData || {
          message: 'Login failed'
        };
        
        // Enhance error message for user friendliness
        let errorMessage = errorData.message || 'Login failed. Please try again.';
        
        if (errorMessage.includes('Invalid email or password')) {
          // Try to determine if it's an email or password issue
          // In a real app, the backend should return more specific errors
          // For now, we'll display a generic but helpful message
          errorMessage = '邮箱或密码错误，请检查输入';
        } else if (errorMessage.includes('User not found')) {
          errorMessage = '该邮箱未注册，请先注册';
        } else if (errorMessage.includes('password')) {
          errorMessage = '密码错误，请重新输入';
        } else if (errorMessage.includes('suspended') || errorMessage.includes('locked')) {
          errorMessage = '您的账号已被禁用或锁定，请联系管理员';
        }
        
        throw new Error(errorMessage);
      }

      // Use already parsed responseData
      const { token: newToken, user: userData } = responseData;

      // Save token to localStorage
      localStorage.setItem('token', newToken);
      setToken(newToken);
      setUser(userData);
    } catch (err: any) {
      console.error('Login error:', err);
      const errorMessage = err.message || 'Login failed. Please try again.';
      setError(errorMessage);
      showNotification(errorMessage, 'error');
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // SSO login function
  const ssoLogin = async (userName: string, ssoParams?: SSOParams, redirect?: string) => {
    // 防止重复的SSO登录请求
    if (isSSOLoggingIn.current) {
      console.log('SSO login already in progress, skipping...');
      return;
    }
    
    setLoading(true);
    setError(null);
    isSSOLoggingIn.current = true;

    try {
      let url = '';
      
      // 检查是否为带有loginid、timestamp、ssotoken的新SSO格式
      if (ssoParams && ssoParams.loginid && ssoParams.timestamp && ssoParams.ssotoken) {
        url = `${API_BASE_URL}/users/sso-login?loginid=${encodeURIComponent(ssoParams.loginid)}&timestamp=${encodeURIComponent(ssoParams.timestamp)}&ssotoken=${encodeURIComponent(ssoParams.ssotoken)}`;
        // 如果有redirect参数，添加到URL中
        if (redirect) {
          url += `&redirect=${encodeURIComponent(redirect)}`;
        }
      }
      // 旧SSO格式，只有user参数
      else {
        url = `${API_BASE_URL}/users/sso-login?user=${encodeURIComponent(userName)}`;
        // 如果有redirect参数，添加到URL中
        if (redirect) {
          url += `&redirect=${encodeURIComponent(redirect)}`;
        }
      }
      
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({
          message: 'SSO Login failed'
        }));
        console.error('SSO Login Error Details:', errorData);
        throw new Error(errorData.message || 'SSO Login failed. Please try again.');
      }

      const data = await response.json();
      const { token: newToken, user: userData, redirect: redirectUrl } = data;

      // 将令牌保存到localStorage
      localStorage.setItem('token', newToken);
      setToken(newToken);
      setUser(userData);
      
      // 如果有redirect URL，跳转到该URL
      if (redirectUrl) {
        window.location.href = redirectUrl;
      }
    } catch (err: any) {
      console.error('SSO Login error:', err);
      const errorMessage = err.message || 'SSO Login failed. Please try again.';
      setError(errorMessage);
      showNotification(errorMessage, 'error');
      throw err;
    } finally {
      setLoading(false);
      isSSOLoggingIn.current = false;
      // 标记SSO登录已尝试过，避免重复尝试
      hasSSOAttempted.current = true;
      // 在所有情况下清除URL中的SSO参数，避免重复请求
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  };

  // Effect to check for SSO login parameters in URL
  useEffect(() => {
    // 只有当用户未认证且未尝试过SSO登录时才检查SSO登录
    if (isAuthenticated || hasSSOAttempted.current) {
      return;
    }
    
    // 解析URL参数
    const urlParams = new URLSearchParams(window.location.search);
    const loginid = urlParams.get('loginid');
    const timestamp = urlParams.get('timestamp');
    const ssotoken = urlParams.get('ssotoken');
    const userName = urlParams.get('user');
    const redirect = urlParams.get('redirect') || undefined;
    
    // 检查是否有SSO参数
    if ((loginid && timestamp && ssotoken) || userName) {
      // 检查是否为新的OA SSO格式
      if (loginid && timestamp && ssotoken) {
        ssoLogin('', { loginid, timestamp, ssotoken }, redirect)
          .catch(err => {
            console.error('SSO Login failed:', err);
            // 如果SSO登录失败，清除URL中的SSO参数，避免重复请求
            window.history.replaceState({}, document.title, window.location.pathname);
          });
      }
      // 检查是否为旧的SSO格式
      else if (userName) {
        ssoLogin(userName, undefined, redirect)
          .catch(err => {
            console.error('SSO Login failed:', err);
            // 如果SSO登录失败，清除URL中的SSO参数，避免重复请求
            window.history.replaceState({}, document.title, window.location.pathname);
          });
      }
    }
  }, [isAuthenticated, ssoLogin]);

  // Register function
  const register = async (name: string, email: string, password: string, department: string, role: 'ENTERPRISE_ADMIN' | 'ADMIN' | 'EMPLOYEE' = 'EMPLOYEE') => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE_URL}/users/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ name, email, password, department, role })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({
          message: 'Registration failed'
        }));
        
        // Enhance error message for user friendliness
        let errorMessage = errorData.message || 'Registration failed. Please try again.';
        
        if (errorMessage.includes('User already exists')) {
          errorMessage = '该邮箱已被注册，请使用其他邮箱';
        } else if (errorMessage.includes('password')) {
          errorMessage = '密码不符合要求，请检查密码格式';
        }
        
        throw new Error(errorMessage);
      }

      const data = await response.json();
      const { token: newToken, user: userData } = data;

      // Save token to localStorage
      localStorage.setItem('token', newToken);
      setToken(newToken);
      setUser(userData);
    } catch (err: any) {
      console.error('Registration error:', err);
      const errorMessage = err.message || 'Registration failed. Please try again.';
      setError(errorMessage);
      showNotification(errorMessage, 'error');
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Context value
  const contextValue: AuthContextType = {
    user,
    token,
    isAuthenticated,
    login,
    ssoLogin,
    register,
    logout,
    loading,
    error,
    clearError
  };

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};

// Custom hook to use auth context
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export default AuthContext;