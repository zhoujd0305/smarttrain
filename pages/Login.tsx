import React, { useState, useEffect } from 'react';
import { useAuth } from '../src/context/AuthContext';
import { userApi } from '../services/apiService';
import logo from '../src/logo.png';

interface LoginProps {
  onRegisterClick: () => void;
}

const Login: React.FC<LoginProps> = ({ onRegisterClick }) => {
  const { login, loading, error, clearError, isAuthenticated } = useAuth();
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // 忘记密码相关状态
  const [showForgotPassword, setShowForgotPassword] = useState<boolean>(false);
  const [forgotPasswordStep, setForgotPasswordStep] = useState<number>(1); // 1: 输入邮箱, 2: 验证密保, 3: 重置密码
  const [forgotEmail, setForgotEmail] = useState<string>('');
  const [securityQuestion, setSecurityQuestion] = useState<string>('');
  const [securityAnswer, setSecurityAnswer] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmNewPassword, setConfirmNewPassword] = useState<string>('');
  const [forgotPasswordError, setForgotPasswordError] = useState<string | null>(null);
  const [forgotPasswordSuccess, setForgotPasswordSuccess] = useState<string | null>(null);
  const [isProcessingForgot, setIsProcessingForgot] = useState<boolean>(false);

  // Clear error when component mounts
  useEffect(() => {
    clearError();
  }, [clearError]);

  // Handle form submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Prevent duplicate submissions
    if (isSubmitting || loading) {
      return;
    }

    setIsSubmitting(true);
    clearError();

    try {
      await login(email, password);
      // Login successful, AuthContext will handle the redirect
    } catch (err) {
      // Error is handled by AuthContext
      console.error('Login error:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // 处理忘记密码 - 第一步：获取密保问题
  const handleGetSecurityQuestion = async () => {
    if (!forgotEmail.trim()) {
      setForgotPasswordError('请输入邮箱地址');
      return;
    }

    setIsProcessingForgot(true);
    setForgotPasswordError(null);

    try {
      const response = await userApi.getSecurityQuestionByEmail(forgotEmail);
      setSecurityQuestion(response.securityQuestion);
      setForgotPasswordStep(2);
    } catch (err: any) {
      setForgotPasswordError(err.response?.data?.message || '获取密保问题失败，请检查邮箱是否正确');
    } finally {
      setIsProcessingForgot(false);
    }
  };

  // 验证密码强度
  const validatePasswordStrength = (password: string): { valid: boolean; message: string } => {
    if (password.length < 8) {
      return { valid: false, message: '密码长度不能少于8个字符' };
    }
    if (!/[a-z]/.test(password)) {
      return { valid: false, message: '密码必须包含小写字母' };
    }
    if (!/[A-Z]/.test(password)) {
      return { valid: false, message: '密码必须包含大写字母' };
    }
    if (!/[0-9]/.test(password)) {
      return { valid: false, message: '密码必须包含数字' };
    }
    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      return { valid: false, message: '密码必须包含特殊符号' };
    }
    return { valid: true, message: '' };
  };

  // 处理忘记密码 - 第二步：验证密保答案并重置密码
  const handleResetPassword = async () => {
    if (!securityAnswer.trim()) {
      setForgotPasswordError('请输入密保答案');
      return;
    }

    if (!newPassword) {
      setForgotPasswordError('请输入新密码');
      return;
    }

    const strengthCheck = validatePasswordStrength(newPassword);
    if (!strengthCheck.valid) {
      setForgotPasswordError(strengthCheck.message);
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setForgotPasswordError('两次输入的密码不一致');
      return;
    }

    setIsProcessingForgot(true);
    setForgotPasswordError(null);

    try {
      await userApi.verifySecurityAnswer({
        email: forgotEmail,
        securityAnswer,
        newPassword
      });
      setForgotPasswordSuccess('密码重置成功！请使用新密码登录。');
      setTimeout(() => {
        handleCloseForgotPassword();
      }, 2000);
    } catch (err: any) {
      setForgotPasswordError(err.response?.data?.message || '密码重置失败，请检查密保答案是否正确');
    } finally {
      setIsProcessingForgot(false);
    }
  };

  // 关闭忘记密码弹窗
  const handleCloseForgotPassword = () => {
    setShowForgotPassword(false);
    setForgotPasswordStep(1);
    setForgotEmail('');
    setSecurityQuestion('');
    setSecurityAnswer('');
    setNewPassword('');
    setConfirmNewPassword('');
    setForgotPasswordError(null);
    setForgotPasswordSuccess(null);
  };

  return (
    <div className="min-h-screen flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden" style={{ background: 'linear-gradient(180deg, #fdf2f2 0%, #f8e8e8 50%, #f5e0e0 100%)' }}>
      {/* 装饰背景元素 */}
      <div className="absolute top-[-100px] right-[-100px] w-[400px] h-[400px] rounded-full opacity-10" style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 30%, #d4a5a5 70%, #e8d5d5 100%)', filter: 'blur(40px)' }}></div>
      <div className="absolute bottom-[-150px] left-[-100px] w-[500px] h-[500px] rounded-full opacity-10" style={{ background: 'linear-gradient(135deg, #d4a574 0%, #e85d75 100%)', filter: 'blur(60px)' }}></div>
      
      <div className="max-w-md w-full space-y-8 bg-white/95 backdrop-blur-sm p-10 rounded-2xl shadow-lg relative z-10" style={{ boxShadow: '0 16px 48px rgba(196, 30, 58, 0.12)' }}>
        {/* Logo and Title */}
        <div className="text-center">
          <div className="flex justify-center mb-6">
            <img 
              src={logo} 
              alt="前滩31" 
              style={{ 
                height: '72px', 
                width: 'auto', 
                borderRadius: '8px' 
              }} 
            />
          </div>
          <h2 className="mt-6 text-3xl font-bold" style={{ color: '#2d1810', fontFamily: 'Georgia, Cambria, Times New Roman, Times, serif' }}>
            智能培训平台
          </h2>
          <p className="mt-2 text-sm" style={{ color: '#8b6b6b' }}>
            登录您的账号，开始智能学习之旅
          </p>
        </div>



        {/* Login Form */}
        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          <div className="space-y-4">
            {/* Email Input */}
            <div>
              <label htmlFor="email" className="block text-sm font-medium" style={{ color: '#5c4033' }}>
                邮箱地址
              </label>
              <div className="mt-1">
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  className={`appearance-none relative block w-full px-4 py-3 placeholder-gray-400 rounded-lg border-2 focus:outline-none transition-all ${error && error.includes('邮箱') ? 'border-red-300' : 'border-transparent'}`}
                  style={{ 
                    backgroundColor: '#fdf8f8',
                    color: '#2d1810'
                  }}
                  placeholder="请输入邮箱地址"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isSubmitting}
                />
                <p className="mt-1 text-xs" style={{ color: '#8b6b6b' }}>示例：example@company.com</p>
              </div>
            </div>

            {/* Password Input */}
            <div>
              <label htmlFor="password" className="block text-sm font-medium" style={{ color: '#5c4033' }}>
                密码
              </label>
              <div className="mt-1">
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  className={`appearance-none relative block w-full px-4 py-3 placeholder-gray-400 rounded-lg border-2 focus:outline-none transition-all ${error && error.includes('密码') ? 'border-red-300' : 'border-transparent'}`}
                  style={{ 
                    backgroundColor: '#fdf8f8',
                    color: '#2d1810'
                  }}
                  placeholder="请输入密码"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isSubmitting}
                />
              </div>
            </div>
          </div>

          {/* Remember Me and Forgot Password - 记住我已隐藏 */}
          <div className="flex items-center justify-end">
            <div className="text-sm">
              <button
                type="button"
                onClick={() => setShowForgotPassword(true)}
                className="font-medium transition-colors focus:outline-none hover:underline"
                style={{ color: '#c41e3a' }}
                disabled={isSubmitting || loading}
              >
                忘记密码?
              </button>
            </div>
          </div>

          {/* Login Button */}
          <div>
            <button
              type="submit"
              disabled={isSubmitting || loading}
              className="w-full flex justify-center py-3 px-4 border border-transparent text-sm font-semibold rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-offset-2 transition-all duration-300 hover:scale-[1.02] hover:shadow-lg disabled:opacity-70 disabled:cursor-not-allowed disabled:hover:scale-100"
              style={{ 
                background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)',
                boxShadow: '0 4px 15px rgba(196, 30, 58, 0.3)'
              }}
            >
              {isSubmitting || loading ? (
                <span className="flex items-center">
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  登录中...
                </span>
              ) : (
                <span className="flex items-center justify-center">
                  登录
                </span>
              )}
            </button>
          </div>
        </form>

        {/* Register Link - 暂时隐藏 */}
        {/* <div className="text-center">
          <p className="text-sm text-gray-600">
            还没有账号?
            <button
              onClick={onRegisterClick}
              className="ml-2 font-medium text-blue-600 focus:outline-none"
            >
              立即注册
            </button>
          </p>
        </div> */}
      </div>

      {/* 忘记密码弹窗 */}
      {showForgotPassword && (
        <div className="fixed inset-0 flex items-center justify-center z-50 p-4" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="bg-white rounded-2xl p-8 w-full max-w-md max-h-[90vh] overflow-y-auto" style={{ boxShadow: '0 24px 64px rgba(196, 30, 58, 0.15)' }}>
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold" style={{ color: '#2d1810' }}>找回密码</h3>
              <button
                onClick={handleCloseForgotPassword}
                className="transition-colors hover:opacity-70"
                style={{ color: '#8b6b6b' }}
              >
                <i className="fas fa-times text-xl"></i>
              </button>
            </div>

            {/* 步骤指示器 */}
            <div className="flex items-center justify-center mb-6">
              <div className={`flex items-center ${forgotPasswordStep >= 1 ? '' : ''}`} style={{ color: forgotPasswordStep >= 1 ? '#c41e3a' : '#8b6b6b' }}>
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                  forgotPasswordStep >= 1 ? 'text-white' : ''
                }`}
                style={{ background: forgotPasswordStep >= 1 ? 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' : '#f5eded' }}
                >
                  1
                </div>
                <span className="ml-2 text-sm">输入邮箱</span>
              </div>
              <div className={`w-12 h-0.5 mx-2 ${forgotPasswordStep >= 2 ? '' : ''}`} style={{ background: forgotPasswordStep >= 2 ? '#c41e3a' : '#f5eded' }}></div>
              <div className={`flex items-center ${forgotPasswordStep >= 2 ? '' : ''}`} style={{ color: forgotPasswordStep >= 2 ? '#c41e3a' : '#8b6b6b' }}>
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                  forgotPasswordStep >= 2 ? 'text-white' : ''
                }`}
                style={{ background: forgotPasswordStep >= 2 ? 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' : '#f5eded' }}
                >
                  2
                </div>
                <span className="ml-2 text-sm">验证身份</span>
              </div>
            </div>

            {/* 错误和成功提示 */}
            {forgotPasswordError && (
              <div className="border rounded-lg mb-4 px-4 py-3" style={{ backgroundColor: 'rgba(196, 30, 58, 0.08)', borderColor: 'rgba(196, 30, 58, 0.2)', color: '#c41e3a' }}>
                <i className="fas fa-exclamation-circle mr-2"></i>
                {forgotPasswordError}
              </div>
            )}

            {forgotPasswordSuccess && (
              <div className="border rounded-lg mb-4 px-4 py-3" style={{ backgroundColor: 'rgba(34, 197, 94, 0.1)', borderColor: 'rgba(34, 197, 94, 0.2)', color: '#16a34a' }}>
                <i className="fas fa-check-circle mr-2"></i>
                {forgotPasswordSuccess}
              </div>
            )}

            {/* 步骤 1: 输入邮箱 */}
            {forgotPasswordStep === 1 && (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2" style={{ color: '#5c4033' }}>
                    邮箱地址
                  </label>
                  <input
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="请输入您的邮箱地址"
                    className="w-full px-4 py-3 rounded-lg outline-none transition-all border-2 border-transparent focus:border-[#e85d75]"
                    style={{ backgroundColor: '#fdf8f8', color: '#2d1810' }}
                    disabled={isProcessingForgot}
                  />
                </div>
                <button
                  onClick={handleGetSecurityQuestion}
                  disabled={isProcessingForgot}
                  className="w-full py-3 px-4 text-white rounded-lg font-medium transition-all hover:scale-[1.02] hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                  style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
                >
                  {isProcessingForgot ? (
                    <span className="flex items-center justify-center">
                      <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      处理中...
                    </span>
                  ) : (
                    '下一步'
                  )}
                </button>
              </div>
            )}

            {/* 步骤 2: 验证密保问题并重置密码 */}
            {forgotPasswordStep === 2 && (
              <div className="space-y-4">
                <div className="rounded-lg p-4" style={{ backgroundColor: 'rgba(196, 30, 58, 0.04)', border: '1px solid rgba(196, 30, 58, 0.1)' }}>
                  <p className="text-sm font-medium mb-1" style={{ color: '#c41e3a' }}>密保问题：</p>
                  <p style={{ color: '#5c4033' }}>{securityQuestion}</p>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2" style={{ color: '#5c4033' }}>
                    密保答案
                  </label>
                  <input
                    type="text"
                    value={securityAnswer}
                    onChange={(e) => setSecurityAnswer(e.target.value)}
                    placeholder="请输入密保答案"
                    className="w-full px-4 py-3 rounded-lg outline-none transition-all border-2 border-transparent focus:border-[#e85d75]"
                    style={{ backgroundColor: '#fdf8f8', color: '#2d1810' }}
                    disabled={isProcessingForgot}
                  />
                  <p className="text-xs mt-1" style={{ color: '#8b6b6b' }}>答案不区分大小写</p>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2" style={{ color: '#5c4033' }}>
                    新密码
                  </label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="至少8位，包含大小写字母、数字和特殊符号"
                    className="w-full px-4 py-3 rounded-lg outline-none transition-all border-2 border-transparent focus:border-[#e85d75]"
                    style={{ backgroundColor: '#fdf8f8', color: '#2d1810' }}
                    disabled={isProcessingForgot}
                  />
                  <p className="text-xs mt-1" style={{ color: '#8b6b6b' }}>密码要求：至少8位，包含大小写字母、数字和特殊符号</p>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2" style={{ color: '#5c4033' }}>
                    确认新密码
                  </label>
                  <input
                    type="password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="请再次输入新密码"
                    className="w-full px-4 py-3 rounded-lg outline-none transition-all border-2 border-transparent focus:border-[#e85d75]"
                    style={{ backgroundColor: '#fdf8f8', color: '#2d1810' }}
                    disabled={isProcessingForgot}
                  />
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={() => setForgotPasswordStep(1)}
                    disabled={isProcessingForgot}
                    className="flex-1 py-3 px-4 rounded-lg font-medium transition-colors disabled:opacity-50"
                    style={{ backgroundColor: '#f5eded', color: '#5c4033', border: '2px solid transparent' }}
                  >
                    上一步
                  </button>
                  <button
                    onClick={handleResetPassword}
                    disabled={isProcessingForgot}
                    className="flex-1 py-3 px-4 text-white rounded-lg font-medium transition-all hover:scale-[1.02] hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                    style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
                  >
                    {isProcessingForgot ? (
                      <span className="flex items-center justify-center">
                        <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        处理中...
                      </span>
                    ) : (
                      '重置密码'
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Login;