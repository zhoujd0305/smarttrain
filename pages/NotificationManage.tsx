import React, { useState, useEffect, useCallback } from 'react';
import { announcementApi, clearRequestCache } from '../services/apiService';
import { useAuth } from '../src/context/AuthContext';
import { showToast } from '../src/components/Toast';

// 公告类型
interface Announcement {
  id: string;
  title: string;
  content: string;
  senderName: string;
  targetDepartments: string[];
  isAllUsers: boolean;
  recipientCount: number;
  createdAt: string;
}

interface NotificationManageProps {
  isOpen?: boolean;
  onClose?: () => void;
}

// 部门列表常量 - 与课程管理保持一致
const ALL_DEPARTMENTS = ['财务部', '场地运营部', '多元化经营部', '副总经理室', '人事行政部', '市场部', '文娱商务活动部', '舞台技术部', '香港', '雅辰-总经理室', '演艺节目部', '业务发展及合约部', '资产管理部', '资产管理部-工程', '总经理室'];

const NotificationManage: React.FC<NotificationManageProps> = ({ isOpen = true, onClose }) => {
  const { user, isAuthenticated } = useAuth();

  // 公告相关状态
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [announcementPage, setAnnouncementPage] = useState(1);
  const [announcementTotalPages, setAnnouncementTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);

  // 表单状态
  const [formData, setFormData] = useState({
    title: '',
    content: '',
    targetDepartments: [] as string[],
    isAllUsers: false
  });

  // 检查用户是否有权限 - 培训管理员(ADMIN)和系统管理员(ENTERPRISE_ADMIN)
  const hasPermission = user?.role === 'ADMIN' || user?.role === 'ENTERPRISE_ADMIN';

  // 获取公告列表 - 使用useCallback优化
  const fetchAnnouncements = useCallback(async (page: number = 1, forceRefresh: boolean = false) => {
    try {
      setLoading(true);
      // 强制清除公告相关的缓存数据
      if (forceRefresh) {
        clearRequestCache('announcements');
      }
      const data = await announcementApi.getAnnouncements(page, 10);
      setAnnouncements(data.announcements || []);
      setAnnouncementTotalPages(data.pagination?.totalPages || 1);
      setAnnouncementPage(page);
    } catch (err: any) {
      console.error('Failed to fetch announcements:', err);
      showToast('获取公告列表失败', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  // 创建公告
  const handleCreateAnnouncement = async () => {
    if (!formData.title.trim()) {
      showToast('请输入公告标题', 'warning');
      return;
    }
    if (!formData.content.trim()) {
      showToast('请输入公告内容', 'warning');
      return;
    }
    if (!formData.isAllUsers && formData.targetDepartments.length === 0) {
      showToast('请选择目标部门或设置为发送给所有用户', 'warning');
      return;
    }

    try {
      setLoading(true);
      await announcementApi.createAnnouncement({
        title: formData.title,
        content: formData.content,
        targetDepartments: formData.isAllUsers ? [] : formData.targetDepartments,
        isAllUsers: formData.isAllUsers
      });

      showToast('公告发布成功', 'success');
      setShowCreateModal(false);
      setFormData({ title: '', content: '', targetDepartments: [], isAllUsers: false });
      // 强制刷新公告列表，清除缓存
      await fetchAnnouncements(1, true);
    } catch (err: any) {
      console.error('Failed to create announcement:', err);
      showToast(err.message || '公告发布失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  // 删除公告
  const handleDeleteAnnouncement = async (id: string) => {
    if (!confirm('确定要删除这条公告吗？')) return;

    try {
      setLoading(true);
      await announcementApi.deleteAnnouncement(id);
      showToast('公告删除成功', 'success');
      // 强制刷新公告列表，清除缓存
      await fetchAnnouncements(announcementPage, true);
    } catch (err: any) {
      console.error('Failed to delete announcement:', err);
      showToast(err.message || '删除失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  // 处理部门选择
  const handleDepartmentChange = (deptName: string) => {
    setFormData(prev => ({
      ...prev,
      targetDepartments: prev.targetDepartments.includes(deptName)
        ? prev.targetDepartments.filter(d => d !== deptName)
        : [...prev.targetDepartments, deptName]
    }));
  };

  // 处理全选/取消全选
  const handleSelectAllDepartments = (checked: boolean) => {
    setFormData(prev => ({
      ...prev,
      targetDepartments: checked ? [...ALL_DEPARTMENTS] : []
    }));
  };

  // 格式化日期
  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  useEffect(() => {
    if (isAuthenticated && hasPermission) {
      fetchAnnouncements();
    }
  }, [isAuthenticated]);

  // 渲染内容区域
  const renderContent = () => (
    <div className="flex-1 overflow-y-auto">
      {loading && announcements.length === 0 ? (
        <div className="flex items-center justify-center h-full">
          <div className="text-center">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 mx-auto mb-3" style={{ borderColor: '#c41e3a' }}></div>
            <p className="text-sm" style={{ color: '#8b6b6b' }}>加载中...</p>
          </div>
        </div>
      ) : announcements.length === 0 ? (
        <div className="flex items-center justify-center h-full">
          <div className="text-center">
            <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4" style={{ backgroundColor: 'rgba(196, 30, 58, 0.08)' }}>
              <i className="fas fa-bullhorn text-2xl" style={{ color: '#c41e3a' }}></i>
            </div>
            <p className="text-sm" style={{ color: '#8b6b6b' }}>暂无公告</p>
          </div>
        </div>
      ) : (
        <div className="m-4 rounded-xl overflow-hidden flex flex-col h-[calc(100%-2rem)]" style={{ backgroundColor: '#fdf8f8', border: '1px solid rgba(196, 30, 58, 0.1)' }}>
          <div className="divide-y overflow-y-auto flex-1" style={{ borderColor: 'rgba(196, 30, 58, 0.05)' }}>
            {announcements.map((announcement) => (
              <div key={announcement.id} className="p-6 transition-all" style={{ backgroundColor: 'white' }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = '#fdf8f8';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'white';
                }}
              >
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="text-lg font-semibold" style={{ color: '#2d1810' }}>{announcement.title}</h3>
                      {announcement.isAllUsers ? (
                        <span className="px-2 py-1 text-xs rounded-full font-medium" style={{ backgroundColor: 'rgba(196, 30, 58, 0.1)', color: '#c41e3a' }}>
                          全员
                        </span>
                      ) : (
                        <span className="px-2 py-1 text-xs rounded-full font-medium" style={{ backgroundColor: 'rgba(22, 163, 74, 0.1)', color: '#16a34a' }}>
                          定向
                        </span>
                      )}
                    </div>
                    <p className="mb-3 line-clamp-2" style={{ color: '#5c4033' }}>{announcement.content}</p>
                    <div className="flex items-center gap-4 text-sm" style={{ color: '#8b6b6b' }}>
                      <span className="flex items-center gap-1">
                        <i className="fas fa-user" style={{ color: '#c41e3a' }}></i>
                        {announcement.senderName}
                      </span>
                      <span className="flex items-center gap-1">
                        <i className="fas fa-clock" style={{ color: '#c41e3a' }}></i>
                        {formatDate(announcement.createdAt)}
                      </span>
                      <span className="flex items-center gap-1">
                        <i className="fas fa-users" style={{ color: '#c41e3a' }}></i>
                        {announcement.recipientCount} 人接收
                      </span>
                      {!announcement.isAllUsers && announcement.targetDepartments.length > 0 && (
                        <span className="flex items-center gap-1">
                          <i className="fas fa-building" style={{ color: '#c41e3a' }}></i>
                          {announcement.targetDepartments.join(', ')}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => handleDeleteAnnouncement(announcement.id)}
                    className="ml-4 p-2 rounded-lg transition-all"
                    style={{ color: '#d4a5a5' }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.color = '#c41e3a';
                      e.currentTarget.style.backgroundColor = 'rgba(196, 30, 58, 0.08)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.color = '#d4a5a5';
                      e.currentTarget.style.backgroundColor = 'transparent';
                    }}
                    title="删除公告"
                  >
                    <i className="fas fa-trash-alt"></i>
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* 分页 */}
          {announcementTotalPages > 1 && (
            <div className="p-4 flex justify-center shrink-0" style={{ backgroundColor: 'white', borderTop: '1px solid rgba(196, 30, 58, 0.1)' }}>
              <div className="flex gap-2">
                <button
                  onClick={() => fetchAnnouncements(announcementPage - 1)}
                  disabled={announcementPage === 1}
                  className="px-4 py-2 rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{ border: '1px solid rgba(196, 30, 58, 0.1)', color: '#5c4033' }}
                  onMouseEnter={(e) => {
                    if (announcementPage !== 1) {
                      e.currentTarget.style.borderColor = '#c41e3a';
                      e.currentTarget.style.color = '#c41e3a';
                    }
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = 'rgba(196, 30, 58, 0.1)';
                    e.currentTarget.style.color = '#5c4033';
                  }}
                >
                  <i className="fas fa-chevron-left"></i>
                </button>
                <span className="px-4 py-2" style={{ color: '#5c4033' }}>
                  {announcementPage} / {announcementTotalPages}
                </span>
                <button
                  onClick={() => fetchAnnouncements(announcementPage + 1)}
                  disabled={announcementPage === announcementTotalPages}
                  className="px-4 py-2 rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{ border: '1px solid rgba(196, 30, 58, 0.1)', color: '#5c4033' }}
                  onMouseEnter={(e) => {
                    if (announcementPage !== announcementTotalPages) {
                      e.currentTarget.style.borderColor = '#c41e3a';
                      e.currentTarget.style.color = '#c41e3a';
                    }
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = 'rgba(196, 30, 58, 0.1)';
                    e.currentTarget.style.color = '#5c4033';
                  }}
                >
                  <i className="fas fa-chevron-right"></i>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 创建公告弹窗 */}
      {showCreateModal && (
        <div className="fixed inset-0 flex items-center justify-center z-[60] p-4 animate-fade-in" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col" style={{ boxShadow: '0 24px 64px rgba(196, 30, 58, 0.15)' }}>
            {/* Header */}
            <div className="relative flex justify-between items-center p-6 shrink-0" style={{ borderBottom: '1px solid rgba(196, 30, 58, 0.1)' }}>
              <div className="absolute bottom-0 left-6 w-12 h-0.5" style={{ background: 'linear-gradient(90deg, #c41e3a 0%, #e85d75 100%)' }}></div>
              <h2 className="text-xl font-bold" style={{ color: '#2d1810', fontFamily: 'Playfair Display, Noto Sans SC, serif' }}>发布公告</h2>
              <button
                onClick={() => setShowCreateModal(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center transition-all"
                style={{ backgroundColor: 'rgba(196, 30, 58, 0.08)', color: '#8b6b6b' }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = 'rgba(196, 30, 58, 0.15)';
                  e.currentTarget.style.color = '#c41e3a';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'rgba(196, 30, 58, 0.08)';
                  e.currentTarget.style.color = '#8b6b6b';
                }}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1">
              {/* 标题 */}
              <div className="mb-4">
                <label className="block text-sm font-medium mb-2" style={{ color: '#5c4033' }}>
                  公告标题 <span style={{ color: '#c41e3a' }}>*</span>
                </label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                  placeholder="请输入公告标题"
                  className="w-full px-4 py-3 rounded-xl outline-none transition-all"
                  style={{ border: '1px solid rgba(196, 30, 58, 0.1)', backgroundColor: '#fdf8f8', color: '#2d1810' }}
                  onFocus={(e) => {
                    e.currentTarget.style.borderColor = '#c41e3a';
                    e.currentTarget.style.boxShadow = '0 0 0 3px rgba(196, 30, 58, 0.1)';
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.borderColor = 'rgba(196, 30, 58, 0.1)';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                />
              </div>

              {/* 内容 */}
              <div className="mb-4">
                <label className="block text-sm font-medium mb-2" style={{ color: '#5c4033' }}>
                  公告内容 <span style={{ color: '#c41e3a' }}>*</span>
                </label>
                <textarea
                  value={formData.content}
                  onChange={(e) => setFormData(prev => ({ ...prev, content: e.target.value }))}
                  placeholder="请输入公告内容"
                  rows={6}
                  className="w-full px-4 py-3 rounded-xl outline-none transition-all resize-none"
                  style={{ border: '1px solid rgba(196, 30, 58, 0.1)', backgroundColor: '#fdf8f8', color: '#2d1810' }}
                  onFocus={(e) => {
                    e.currentTarget.style.borderColor = '#c41e3a';
                    e.currentTarget.style.boxShadow = '0 0 0 3px rgba(196, 30, 58, 0.1)';
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.borderColor = 'rgba(196, 30, 58, 0.1)';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                />
              </div>

              {/* 发送范围 */}
              <div className="mb-4">
                <label className="block text-sm font-medium mb-2" style={{ color: '#5c4033' }}>发送范围</label>

                {/* 全员选项 */}
                <label className="flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-all mb-3" style={{ border: '1px solid rgba(196, 30, 58, 0.1)', backgroundColor: '#fdf8f8' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = '#c41e3a';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = 'rgba(196, 30, 58, 0.1)';
                  }}
                >
                  <input
                    type="checkbox"
                    checked={formData.isAllUsers}
                    onChange={(e) => setFormData(prev => ({
                      ...prev,
                      isAllUsers: e.target.checked,
                      targetDepartments: e.target.checked ? [] : prev.targetDepartments
                    }))}
                    className="w-5 h-5 rounded"
                    style={{ accentColor: '#c41e3a' }}
                  />
                  <div className="flex-1">
                    <span className="font-medium" style={{ color: '#2d1810' }}>发送给所有用户</span>
                    <p className="text-sm" style={{ color: '#8b6b6b' }}>公告将推送给系统中的所有用户</p>
                  </div>
                  <i className="fas fa-globe" style={{ color: '#c41e3a' }}></i>
                </label>

                {/* 部门选择 */}
                {!formData.isAllUsers && (
                  <div className="p-4 rounded-xl" style={{ border: '1px solid rgba(196, 30, 58, 0.1)', backgroundColor: '#fdf8f8' }}>
                    {/* 全选按钮 */}
                    <div className="flex items-center gap-3 mb-4 pb-3" style={{ borderBottom: '1px solid rgba(196, 30, 58, 0.1)' }}>
                      <input
                        type="checkbox"
                        id="select-all-departments"
                        checked={formData.targetDepartments.length === ALL_DEPARTMENTS.length}
                        onChange={(e) => handleSelectAllDepartments(e.target.checked)}
                        className="w-4 h-4 rounded"
                        style={{ accentColor: '#c41e3a' }}
                      />
                      <label htmlFor="select-all-departments" className="text-sm" style={{ color: '#5c4033' }}>
                        <span className="font-bold">全选</span> - 所有部门可见
                      </label>
                    </div>
                    {/* 部门列表 */}
                    <p className="text-sm font-medium mb-3" style={{ color: '#5c4033' }}>选择目标部门：</p>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                      {ALL_DEPARTMENTS.map((dept) => (
                        <div key={dept} className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            id={`dept-${dept}`}
                            checked={formData.targetDepartments.includes(dept)}
                            onChange={() => handleDepartmentChange(dept)}
                            className="w-4 h-4 rounded"
                            style={{ accentColor: '#c41e3a' }}
                          />
                          <label htmlFor={`dept-${dept}`} className="text-sm cursor-pointer" style={{ color: '#5c4033' }}>
                            {dept}
                          </label>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="p-6 flex justify-end gap-3 shrink-0" style={{ borderTop: '1px solid rgba(196, 30, 58, 0.1)' }}>
              <button
                onClick={() => setShowCreateModal(false)}
                className="px-6 py-3 rounded-xl font-medium transition-all"
                style={{ border: '1px solid rgba(196, 30, 58, 0.1)', color: '#5c4033', backgroundColor: 'white' }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = '#c41e3a';
                  e.currentTarget.style.color = '#c41e3a';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = 'rgba(196, 30, 58, 0.1)';
                  e.currentTarget.style.color = '#5c4033';
                }}
              >
                取消
              </button>
              <button
                onClick={handleCreateAnnouncement}
                disabled={loading}
                className="px-6 py-3 rounded-xl font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                style={{
                  background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)',
                  color: 'white',
                  boxShadow: '0 4px 12px rgba(196, 30, 58, 0.3)'
                }}
                onMouseEnter={(e) => {
                  if (!loading) {
                    e.currentTarget.style.boxShadow = '0 6px 16px rgba(196, 30, 58, 0.4)';
                  }
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.boxShadow = '0 4px 12px rgba(196, 30, 58, 0.3)';
                }}
              >
                {loading ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                    发布中...
                  </>
                ) : (
                  <>
                    <i className="fas fa-paper-plane"></i>
                    发布公告
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  // 普通用户无权限时直接返回null，不显示任何内容
  if (!hasPermission) {
    return null;
  }

  // 弹窗模式下的渲染
  if (onClose) {
    if (!isOpen) return null;

    return (
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl h-[600px] max-h-[90vh] overflow-hidden flex flex-col">
          {/* 弹窗头部 */}
          <div className="px-5 py-4 border-b border-gray-100 flex justify-between items-center shrink-0">
            <div>
              <h1 className="text-xl font-semibold text-gray-800">公告管理</h1>
              <p className="text-gray-400 text-sm mt-0.5">发布和管理系统公告</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowCreateModal(true)}
                className="px-5 py-2.5 rounded-full font-medium transition-all flex items-center gap-2 text-sm"
                style={{
                  background: 'rgba(196, 30, 58, 0.1)',
                  backdropFilter: 'blur(10px)',
                  border: '1px solid rgba(196, 30, 58, 0.2)',
                  color: '#c41e3a'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'rgba(196, 30, 58, 0.15)';
                  e.currentTarget.style.borderColor = 'rgba(196, 30, 58, 0.3)';
                  e.currentTarget.style.boxShadow = '0 4px 12px rgba(196, 30, 58, 0.15)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'rgba(196, 30, 58, 0.1)';
                  e.currentTarget.style.borderColor = 'rgba(196, 30, 58, 0.2)';
                  e.currentTarget.style.boxShadow = 'none';
                }}
              >
                <i className="fas fa-plus text-xs"></i>
                发布公告
              </button>
              <button
                onClick={onClose}
                className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-md transition-colors"
              >
                <i className="fas fa-times text-lg"></i>
              </button>
            </div>
          </div>

          {/* 弹窗内容区域 */}
          <div className="flex-1 overflow-hidden flex flex-col bg-gray-50">
            {renderContent()}
          </div>
        </div>
      </div>
    );
  }

  // 独立页面模式（兼容旧用法）
  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-7xl mx-auto px-4">
        {/* 页面标题 */}
        <div className="bg-white rounded-2xl shadow-sm p-6 mb-6">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-2xl font-bold text-gray-800">公告管理</h1>
              <p className="text-gray-500 mt-1">发布和管理系统公告</p>
            </div>
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-6 py-3 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white rounded-xl font-medium transition-all duration-200 shadow-lg shadow-blue-500/30 flex items-center gap-2"
            >
              <i className="fas fa-plus"></i>
              发布公告
            </button>
          </div>
        </div>

        {renderContent()}
      </div>
    </div>
  );
};

export default NotificationManage;
