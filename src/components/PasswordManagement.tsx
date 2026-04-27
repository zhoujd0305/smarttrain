import React, { useState, useEffect } from 'react';
import { userApi } from '../../services/apiService';
import { UserProfile } from '../../types';

// 二级验证密码（硬编码）
const SECONDARY_PASSWORD = 'Qiantan31@666';

interface UserWithSecurity extends UserProfile {
  password?: string;
  securityQuestion?: string;
  securityAnswer?: string;
}

const PasswordManagement: React.FC = () => {
  const [users, setUsers] = useState<UserWithSecurity[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // 分页状态
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalUsers, setTotalUsers] = useState(0);
  const pageSize = 10;
  
  // 搜索和筛选
  const [searchTerm, setSearchTerm] = useState('');
  const [filterDept, setFilterDept] = useState('All');
  
  // 二级验证弹窗状态
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<UserWithSecurity | null>(null);
  
  // 已验证状态（3分钟有效期）
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authExpiry, setAuthExpiry] = useState<number | null>(null);
  
  // 重置密码弹窗状态
  const [showResetModal, setShowResetModal] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState(false);

  // 部门列表
  const departments = ['All', '财务部', '场地运营部', '多元化经营部', '副总经理室', '人事行政部', '市场部', '文娱商务活动部', '舞台技术部', '香港', '雅辰-总经理室', '演艺节目部', '业务发展及合约部', '资产管理部', '资产管理部-工程', '总经理室'];

  // 获取用户列表
  const fetchUsers = async (page: number = 1) => {
    setLoading(true);
    setError(null);
    try {
      const filters: any = {};
      if (searchTerm) filters.search = searchTerm;
      if (filterDept !== 'All') filters.department = filterDept;
      
      const response = await userApi.getAllUsers(page, pageSize, filters, true);
      
      // 处理响应数据
      let userList: UserWithSecurity[] = [];
      let total = 0;
      let pages = 1;
      
      if (Array.isArray(response)) {
        userList = response;
        total = response.length;
        pages = 1;
      } else if (response.users) {
        userList = response.users;
        total = response.total || response.users.length;
        // 计算总页数
        const limit = response.limit || pageSize;
        pages = Math.ceil(total / limit) || 1;
      }
      
      userList = userList.map(user => ({
        ...user,
        securityQuestion: user.securityQuestion || '未设置'
      }));
      
      setUsers(userList);
      setTotalUsers(total);
      setTotalPages(pages);
    } catch (err: any) {
      console.error('Failed to fetch users:', err);
      setError(err.message || '获取用户列表失败');
    } finally {
      setLoading(false);
    }
  };

  // 初始加载
  useEffect(() => {
    fetchUsers(currentPage);
  }, [currentPage]);

  // 搜索防抖
  useEffect(() => {
    const timer = setTimeout(() => {
      setCurrentPage(1);
      fetchUsers(1);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchTerm, filterDept]);

  // 检查验证是否过期
  const checkAuthExpiry = () => {
    if (authExpiry && Date.now() > authExpiry) {
      setIsAuthenticated(false);
      setAuthExpiry(null);
      return false;
    }
    return isAuthenticated;
  };

  // 处理二级验证
  const handleAuthSubmit = async () => {
    if (authPassword !== SECONDARY_PASSWORD) {
      setAuthError('二级验证密码错误');
      return;
    }
    
    setIsAuthenticated(true);
    setAuthExpiry(Date.now() + 3 * 60 * 1000);
    setShowAuthModal(false);
    setAuthPassword('');
    setAuthError(null);
    
    if (selectedUser) {
      setShowResetModal(true);
    }
  };

  // 打开验证弹窗（用于重置密码）
  const openAuthModal = (user: UserWithSecurity) => {
    if (checkAuthExpiry()) {
      setSelectedUser(user);
      setShowResetModal(true);
      return;
    }
    
    setSelectedUser(user);
    setShowAuthModal(true);
    setAuthPassword('');
    setAuthError(null);
  };

  // 关闭验证弹窗
  const closeAuthModal = () => {
    setShowAuthModal(false);
    setAuthPassword('');
    setAuthError(null);
  };

  // 处理重置密码
  const handleResetPassword = async () => {
    if (!selectedUser) return;
    
    // 验证密码
    if (newPassword.length < 8) {
      setResetError('密码长度不能少于8个字符');
      return;
    }
    if (!/[a-z]/.test(newPassword)) {
      setResetError('密码必须包含小写字母');
      return;
    }
    if (!/[A-Z]/.test(newPassword)) {
      setResetError('密码必须包含大写字母');
      return;
    }
    if (!/[0-9]/.test(newPassword)) {
      setResetError('密码必须包含数字');
      return;
    }
    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(newPassword)) {
      setResetError('密码必须包含特殊符号');
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetError('两次输入的密码不一致');
      return;
    }
    
    try {
      // 调用API重置密码（使用专门的密码重置接口，记录为 PASSWORD_RESET 操作类型）
      await userApi.adminResetPassword(selectedUser.id, newPassword);
      
      setResetSuccess(true);
      setTimeout(() => {
        setShowResetModal(false);
        setNewPassword('');
        setConfirmPassword('');
        setResetError(null);
        setResetSuccess(false);
        setSelectedUser(null);
        // 刷新用户列表
        fetchUsers(currentPage);
      }, 1500);
    } catch (err: any) {
      console.error('Failed to reset password:', err);
      setResetError(err.message || '重置密码失败');
    }
  };

  // 关闭重置弹窗
  const closeResetModal = () => {
    setShowResetModal(false);
    setNewPassword('');
    setConfirmPassword('');
    setResetError(null);
    setResetSuccess(false);
    setSelectedUser(null);
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-gray-800 mb-2">密码管理</h2>
        <p className="text-sm text-gray-500">管理系统用户的密码和密保信息（仅限系统管理员）</p>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-4">
        <div className="flex flex-wrap gap-4 items-center">
          <div className="flex-1 min-w-[200px]">
            <input
              type="text"
              placeholder="搜索用户名或邮箱..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
            />
          </div>
          <div className="w-48">
            <select
              value={filterDept}
              onChange={(e) => setFilterDept(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
            >
              {departments.map(dept => (
                <option key={dept} value={dept}>
                  {dept === 'All' ? '所有部门' : dept}
                </option>
              ))}
            </select>
          </div>
          <button
            onClick={() => fetchUsers(currentPage)}
            className="px-4 py-2 rounded-full transition-all border text-sm font-medium shadow-sm flex items-center"
            style={{ background: 'linear-gradient(135deg, #eff6ff 0%, #f5f9ff 100%)', color: '#2563eb', borderColor: '#bfdbfe' }}
          >
            <i className="fas fa-sync-alt mr-2"></i>刷新
          </button>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-4">
          <i className="fas fa-exclamation-circle mr-2"></i>{error}
        </div>
      )}

      {/* Users Table */}
      <div className="flex-1 bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary border-t-transparent"></div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">用户名</th>
                  <th className="px-2 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">用户ID</th>
                  <th className="px-2 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">邮箱</th>
                  <th className="px-2 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">部门</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">密保问题</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                      <i className="fas fa-inbox text-4xl mb-2 block"></i>
                      暂无用户数据
                    </td>
                  </tr>
                ) : (
                  users.map((user) => (
                    <tr key={user.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-sm text-gray-900">{user.name}</td>
                      <td className="px-2 py-3 text-sm text-gray-500 font-mono">{user.id}</td>
                      <td className="px-4 py-3 text-sm text-gray-600">{user.email}</td>
                      <td className="px-4 py-3 text-sm text-gray-600">{user.department || '-'}</td>
                      <td className="px-4 py-3 text-sm text-gray-600 max-w-[200px] truncate" title={user.securityQuestion}>
                        {user.securityQuestion || <span className="text-gray-400">未设置</span>}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <button
                          onClick={() => openAuthModal(user)}
                          className="text-orange-600 hover:text-orange-800 font-medium"
                        >
                          <i className="fas fa-key mr-1"></i>重置密码
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {!loading && users.length > 0 && (
          <div className="px-4 py-3 border-t border-gray-200 flex items-center justify-between">
            <div className="text-sm text-gray-500">
              共 {totalUsers} 条记录，第 {currentPage} / {totalPages} 页
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
                className="px-3 py-1 border border-gray-300 rounded-md text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
              >
                上一页
              </button>
              
              {/* Page number buttons */}
              {(() => {
                const pageNumbers = [];
                const maxVisiblePages = 5;
                let startPage = Math.max(1, currentPage - Math.floor(maxVisiblePages / 2));
                let endPage = Math.min(totalPages, startPage + maxVisiblePages - 1);
                
                if (endPage - startPage < maxVisiblePages - 1) {
                  startPage = Math.max(1, endPage - maxVisiblePages + 1);
                }
                
                if (startPage > 1) {
                  pageNumbers.push(
                    <button
                      key={1}
                      onClick={() => setCurrentPage(1)}
                      className="px-3 py-1 border border-gray-300 rounded-md text-sm hover:bg-gray-50"
                    >
                      1
                    </button>
                  );
                  if (startPage > 2) {
                    pageNumbers.push(
                      <span key="ellipsis1" className="px-2 text-gray-400">...</span>
                    );
                  }
                }
                
                for (let i = startPage; i <= endPage; i++) {
                  pageNumbers.push(
                    <button
                      key={i}
                      onClick={() => setCurrentPage(i)}
                      className={`px-3 py-1 border rounded-md text-sm ${
                        currentPage === i
                          ? 'bg-primary text-white border-primary'
                          : 'border-gray-300 hover:bg-gray-50'
                      }`}
                    >
                      {i}
                    </button>
                  );
                }
                
                if (endPage < totalPages) {
                  if (endPage < totalPages - 1) {
                    pageNumbers.push(
                      <span key="ellipsis2" className="px-2 text-gray-400">...</span>
                    );
                  }
                  pageNumbers.push(
                    <button
                      key={totalPages}
                      onClick={() => setCurrentPage(totalPages)}
                      className="px-3 py-1 border border-gray-300 rounded-md text-sm hover:bg-gray-50"
                    >
                      {totalPages}
                    </button>
                  );
                }
                
                return pageNumbers;
              })()}
              
              <button
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                disabled={currentPage === totalPages}
                className="px-3 py-1 border border-gray-300 rounded-md text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
              >
                下一页
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Secondary Auth Modal */}
      {showAuthModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-[#fdf8f8] rounded-2xl p-6 w-full max-w-md">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-[rgba(196,30,58,0.1)] rounded-full flex items-center justify-center text-[#c41e3a]">
                <i className="fas fa-shield-alt"></i>
              </div>
              <h3 className="text-xl font-bold text-[#2d1810]">二级验证</h3>
            </div>

            <p className="text-[#5c4033] mb-4">
              重置密码需要验证身份
            </p>

            {authError && (
              <div className="bg-[rgba(196,30,58,0.08)] border border-[rgba(196,30,58,0.2)] text-[#c41e3a] px-4 py-2 rounded-xl mb-4">
                <i className="fas fa-exclamation-circle mr-2"></i>{authError}
              </div>
            )}

            <div className="mb-4">
              <label className="block text-sm font-medium text-[#5c4033] mb-2">
                请输入二级验证密码
              </label>
              <input
                type="password"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleAuthSubmit()}
                placeholder="请输入验证密码"
                className="w-full px-4 py-2 border border-[rgba(196,30,58,0.2)] rounded-xl focus:ring-2 focus:ring-[rgba(196,30,58,0.3)] focus:border-[#c41e3a] outline-none bg-white"
              />
            </div>

            <div className="flex justify-end gap-3">
              <button
                onClick={closeAuthModal}
                className="px-5 py-2 border border-[rgba(196,30,58,0.3)] rounded-full text-[#5c4033] hover:bg-[rgba(196,30,58,0.08)] transition-all hover:-translate-y-0.5 font-medium"
              >
                取消
              </button>
              <button
                onClick={handleAuthSubmit}
                className="px-5 py-2 bg-gradient-to-r from-[#c41e3a] to-[#e85d75] hover:from-[#a01830] hover:to-[#d44d65] text-white rounded-full transition-all hover:-translate-y-0.5 font-medium"
              >
                验证
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {showResetModal && selectedUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-orange-100 rounded-full flex items-center justify-center text-orange-600">
                <i className="fas fa-key"></i>
              </div>
              <h3 className="text-xl font-bold text-gray-800">重置密码</h3>
            </div>
            
            <p className="text-gray-600 mb-4">
              正在为 <span className="font-medium">{selectedUser.name}</span> ({selectedUser.email}) 重置密码
            </p>

            {resetSuccess ? (
              <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded mb-4">
                <i className="fas fa-check-circle mr-2"></i>密码重置成功！
              </div>
            ) : (
              <>
                {resetError && (
                  <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2 rounded mb-4">
                    <i className="fas fa-exclamation-circle mr-2"></i>{resetError}
                  </div>
                )}

                <div className="space-y-4 mb-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      新密码
                    </label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="至少8位，包含大小写字母、数字和特殊符号"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      确认新密码
                    </label>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="请再次输入新密码"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
                    />
                  </div>
                </div>

                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-4">
                  <p className="text-xs text-blue-700">
                    <i className="fas fa-info-circle mr-1"></i>
                    密码要求：至少8位，包含大小写字母、数字和特殊符号
                  </p>
                </div>
              </>
            )}

            <div className="flex justify-end gap-3">
              <button
                onClick={closeResetModal}
                disabled={resetSuccess}
                className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                {resetSuccess ? '关闭' : '取消'}
              </button>
              {!resetSuccess && (
                <button
                  onClick={handleResetPassword}
                  className="px-4 py-2 bg-orange-600 text-white rounded-md hover:bg-orange-700"
                >
                  确认重置
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PasswordManagement;
