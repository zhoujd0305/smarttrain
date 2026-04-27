import React, { useState, useEffect } from 'react';
import { useAuth } from '../src/context/AuthContext';
import { useNotification } from '../src/context/NotificationContext';
import logo from '../src/logo.png';

interface RegisterProps {
  onLoginClick: () => void;
}

const Register: React.FC<RegisterProps> = ({ onLoginClick }) => {
  const { register, loading, error, clearError } = useAuth();
  const { showNotification } = useNotification();
  const [name, setName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [department_id, setDepartment_id] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Fixed departments list with required order
  const departments = [
    { id: '1', name: '财务部' },
    { id: '2', name: '场地运营部' },
    { id: '3', name: '多元化经营部' },
    { id: '4', name: '副总经理室' },
    { id: '5', name: '人事行政部' },
    { id: '6', name: '市场部' },
    { id: '7', name: '文娱商务活动部' },
    { id: '8', name: '舞台技术部' },
    { id: '9', name: '香港' },
    { id: '10', name: '雅辰-总经理室' },
    { id: '11', name: '演艺节目部' },
    { id: '12', name: '业务发展及合约部' },
    { id: '13', name: '资产管理部' },
    { id: '14', name: '资产管理部-工程' },
    { id: '15', name: '总经理室' }
  ];
  const departmentsLoading = false;

  // Clear errors when component mounts or when user starts typing
  useEffect(() => {
    clearError();
  }, [clearError, name, email, password, confirmPassword, department_id]);

  // Validate form
  const validateForm = (): boolean => {
    if (password !== confirmPassword) {
      showNotification('密码和确认密码不匹配', 'error');
      return false;
    }
    if (password.length < 8) {
      showNotification('密码长度不能少于8个字符', 'error');
      return false;
    }
    // Password complexity requirements: at least one uppercase, one lowercase, one number, one special character
    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
    if (!passwordRegex.test(password)) {
      showNotification('密码必须包含大小写字母、数字和特殊字符', 'error');
      return false;
    }
    if (!department_id) {
      showNotification('请选择部门', 'error');
      return false;
    }
    return true;
  };

  // Handle form submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    clearError();

    // Validate form
    if (!validateForm()) {
      setIsSubmitting(false);
      return;
    }

    try {
      // Get department name from department_id
      const selectedDepartment = departments.find(dept => dept.id === department_id);
      const departmentName = selectedDepartment ? selectedDepartment.name : '管理部';
      
      await register(name, email, password, departmentName);
      // Registration successful, AuthContext will handle the redirect
    } catch (err) {
      // Error is handled by AuthContext
      console.error('Registration error:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f0f2f5] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8 bg-white p-10 rounded-2xl shadow-lg">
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
          <h2 className="mt-6 text-3xl font-bold text-gray-900">
            创建新账号
          </h2>
          <p className="mt-2 text-sm text-gray-600">
            注册智能培训平台，开启学习之旅
          </p>
        </div>



        {/* Registration Form */}
        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          <div className="space-y-4">
            {/* Name Input */}
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-gray-700">
                姓名
              </label>
              <div className="mt-1">
                <input
                  id="name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  className={`appearance-none relative block w-full px-3 py-2 border border-gray-700 placeholder-gray-500 text-gray-900 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all ${error && error.includes('姓名') ? 'border-red-300' : ''}`}
                  placeholder="请输入姓名"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={isSubmitting}
                />
                <p className="mt-1 text-xs text-gray-500">请输入真实姓名</p>
              </div>
            </div>

            {/* Email Input */}
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700">
                邮箱地址
              </label>
              <div className="mt-1">
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  className={`appearance-none relative block w-full px-3 py-2 placeholder-gray-500 text-gray-900 rounded-lg border focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all ${error && error.includes('邮箱') ? 'border-red-300' : 'border-gray-700'}`}
                  placeholder="请输入邮箱地址"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isSubmitting}
                />
                <p className="mt-1 text-xs text-gray-500">格式要求：example@company.com</p>
              </div>
            </div>

            {/* Password Input */}
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700">
                密码
              </label>
              <div className="mt-1">
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  required
                  className={`appearance-none relative block w-full px-3 py-2 placeholder-gray-500 text-gray-900 rounded-lg border focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all ${error && error.includes('密码') ? 'border-red-300' : 'border-gray-700'}`}
                  placeholder="请输入密码"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isSubmitting}
                />
                <div className="mt-1 text-xs text-gray-500 space-y-1">
                  <p>密码要求：</p>
                  <ul className="list-disc list-inside space-y-0.5">
                    <li>至少8个字符</li>
                    <li>包含大小写字母</li>
                    <li>包含数字</li>
                    <li>包含特殊字符(@$!%*?&)</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Confirm Password Input */}
            <div>
              <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700">
                确认密码
              </label>
              <div className="mt-1">
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  className={`appearance-none relative block w-full px-3 py-2 placeholder-gray-500 text-gray-900 rounded-lg border focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all ${error && error.includes('部门') ? 'border-red-300' : 'border-gray-700'}`}
                  placeholder="请再次输入密码"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={isSubmitting}
                />
              </div>
            </div>

            {/* Department Selection */}
            <div>
              <label htmlFor="department_id" className="block text-sm font-medium text-gray-700">
                所属部门
              </label>
              <div className="mt-1">
                <select
                    id="department_id"
                    name="department_id"
                    required
                    className={`appearance-none relative block w-full px-3 py-2 placeholder-gray-500 text-gray-900 rounded-lg border focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all bg-white cursor-pointer ${error && error.includes('部门') ? 'border-red-300' : 'border-gray-700'}`}
                    value={department_id}
                    onChange={(e) => setDepartment_id(e.target.value)}
                    disabled={isSubmitting || departmentsLoading}
                  >
                    <option value="">请选择部门</option>
                    {departmentsLoading ? (
                      <option value="" disabled>加载中...</option>
                    ) : (
                      departments.map(department => (
                        <option key={department.id} value={department.id}>
                          {department.name}
                        </option>
                      ))
                    )}
                  </select>
              </div>
            </div>
          </div>

          {/* Register Button */}
          <div>
            <button
              type="submit"
              disabled={isSubmitting || loading}
              className="w-full flex justify-center py-3 px-4 border border-transparent text-sm font-semibold rounded-lg text-blue-600 bg-blue-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-all duration-300 hover:scale-105 hover:bg-blue-100 hover:shadow-md disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {isSubmitting || loading ? (
                <span className="flex items-center">
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-blue-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  注册中...
                </span>
              ) : (
                <span className="flex items-center justify-center">
                  注册
                </span>
              )}
            </button>
          </div>
        </form>

        {/* Login Link */}
        <div className="text-center">
          <p className="text-sm text-gray-600">
            已经有账号?
            <button
              onClick={onLoginClick}
              className="ml-2 font-medium text-blue-600 focus:outline-none"
            >
              立即登录
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Register;