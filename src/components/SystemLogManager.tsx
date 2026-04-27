import React, { useState, useEffect, useCallback, useRef } from 'react';
import { systemLogApi, clearRequestCache } from '../../services/apiService';
import { useNotification } from '../context/NotificationContext';

interface SystemLog {
  id: string;
  userId: string | null;
  username: string | null;
  userRole: string | null;
  eventCategory: string;
  operationType: string;
  operationDesc: string;
  targetId: string | null;
  targetType: string | null;
  targetName: string | null;
  oldValue: object | null;
  newValue: object | null;
  metadata: object | null;
  ipAddress: string | null;
  userAgent: string | null;
  status: 'SUCCESS' | 'FAILURE' | 'PENDING';
  errorMessage: string | null;
  errorCode: string | null;
  createdAt: string;
  created_at?: string; // Backend returns this
}

interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

interface EventCategory {
  value: string;
  label: string;
}

interface OperationType {
  value: string;
  label: string;
  category: string;
}

const EventCategoryLabels: Record<string, { label: string; color: string }> = {
  AUTH: { label: '认证事件', color: 'bg-blue-100 text-blue-800' },
  PAGE: { label: '页面访问', color: 'bg-green-100 text-green-800' },
  CLICK: { label: '点击事件', color: 'bg-yellow-100 text-yellow-800' },
  DATA: { label: '数据操作', color: 'bg-purple-100 text-purple-800' },
  SYSTEM: { label: '系统事件', color: 'bg-red-100 text-red-800' },
  OTHER: { label: '其他事件', color: 'bg-gray-100 text-gray-800' },
};

const StatusLabels: Record<string, { label: string; color: string }> = {
  SUCCESS: { label: '成功', color: 'bg-green-100 text-green-800' },
  FAILURE: { label: '失败', color: 'bg-red-100 text-red-800' },
  PENDING: { label: '进行中', color: 'bg-yellow-100 text-yellow-800' },
};

const SystemLogManager: React.FC = () => {
  const [logs, setLogs] = useState<SystemLog[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(false);
  const [eventCategories, setEventCategories] = useState<EventCategory[]>([]);
  const [operationTypes, setOperationTypes] = useState<OperationType[]>([]);
  const [selectedLog, setSelectedLog] = useState<SystemLog | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showStatsModal, setShowStatsModal] = useState(false);
  const [statistics, setStatistics] = useState<any>(null);
  const [selectedLogIds, setSelectedLogIds] = useState<Set<string>>(new Set());

  // Filter states
  const [filters, setFilters] = useState({
    startDate: '',
    endDate: '',
    username: '',
    eventCategory: '',
    operationType: '',
    status: '',
    search: '',
  });

  // Use refs to always access latest state without closure issues
  const paginationRef = useRef(pagination);
  const filtersRef = useRef(filters);
  const logsRef = useRef(logs);

  // Update refs when state changes
  useEffect(() => {
    paginationRef.current = pagination;
  }, [pagination]);

  useEffect(() => {
    filtersRef.current = filters;
  }, [filters]);

  useEffect(() => {
    logsRef.current = logs;
  }, [logs]);

  const { showNotification } = useNotification();

  // Fetch logs with latest state from refs
  const fetchLogs = useCallback(async (targetPage?: number) => {
    setLoading(true);
    try {
      const currentPage = targetPage !== undefined ? targetPage : paginationRef.current.page;
      const data = await systemLogApi.getLogs({
        page: currentPage,
        pageSize: paginationRef.current.pageSize,
        ...filtersRef.current,
      });

      // API service extracts data.data, so we get { logs, pagination } directly
      if (data && data.logs) {
        setLogs(data.logs);
        setPagination(data.pagination);
      } else {
        // Handle empty response
        setLogs([]);
        setPagination(prev => ({ ...prev, total: 0, totalPages: 0 }));
      }
    } catch (error) {
      console.error('Failed to fetch system logs:', error);
      showNotification('获取系统日志失败', 'error');
    } finally {
      setLoading(false);
    }
  }, [showNotification]);

  // Manual refresh function - force fresh data
  const handleRefresh = useCallback(async () => {
    // Clear system logs cache to ensure fresh data from backend
    clearRequestCache('system-logs');
    // Clear current logs to show loading state
    setLogs([]);
    // Fetch fresh data with force refresh
    await fetchLogs();
    showNotification('日志列表已刷新', 'success');
  }, [fetchLogs, showNotification]);

  const fetchEventCategories = async () => {
    try {
      const data = await systemLogApi.getEventCategories();
      // API service extracts data.data
      if (data) {
        setEventCategories(data);
      }
    } catch (error) {
      console.error('Failed to fetch event categories:', error);
    }
  };

  const fetchOperationTypes = async () => {
    try {
      const data = await systemLogApi.getOperationTypes();
      // API service extracts data.data
      if (data) {
        setOperationTypes(data);
      }
    } catch (error) {
      console.error('Failed to fetch operation types:', error);
    }
  };

  const fetchStatistics = async () => {
    try {
      const data = await systemLogApi.getStatistics({
        startDate: filters.startDate,
        endDate: filters.endDate,
      });
      // API service extracts data.data
      if (data) {
        setStatistics(data);
      }
    } catch (error) {
      console.error('Failed to fetch statistics:', error);
    }
  };

  useEffect(() => {
    fetchEventCategories();
    fetchOperationTypes();
  }, []);

  // Fetch logs when page changes
  useEffect(() => {
    fetchLogs();
  }, [pagination.page, pagination.pageSize, fetchLogs]);

  // Fetch logs when filters change (but not on initial render)
  const initialRender = useRef(true);
  useEffect(() => {
    if (initialRender.current) {
      initialRender.current = false;
      return;
    }
    // Reset to page 1 when filters change and fetch
    fetchLogs(1);
  }, [filters.startDate, filters.endDate, filters.username, filters.eventCategory, filters.operationType, filters.status, filters.search]);

  const handleFilterChange = (key: string, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    // Page reset is handled by the useEffect above
  };

  const handlePageChange = (newPage: number) => {
    if (newPage >= 1 && newPage <= pagination.totalPages) {
      setPagination((prev) => ({ ...prev, page: newPage }));
    }
  };

  const handleViewDetail = (log: SystemLog) => {
    setSelectedLog(log);
    setShowDetailModal(true);
  };

  const handleDeleteLog = useCallback(async (id: string) => {
    if (!confirm('确定要删除这条日志记录吗？此操作不可恢复。')) {
      return;
    }

    try {
      await systemLogApi.deleteLog(id);
      showNotification('日志记录已删除', 'success');

      // Clear system logs cache to ensure fresh data from backend
      clearRequestCache('system-logs');

      // Fetch fresh data from backend to show the updated list
      await fetchLogs();
    } catch (error) {
      console.error('Failed to delete log:', error);
      showNotification('删除日志失败', 'error');
    }
  }, [fetchLogs, showNotification]);

  // 处理单个复选框选择
  const handleSelectLog = (id: string, checked: boolean) => {
    setSelectedLogIds(prev => {
      const newSet = new Set(prev);
      if (checked) {
        newSet.add(id);
      } else {
        newSet.delete(id);
      }
      return newSet;
    });
  };

  // 处理全选/取消全选
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedLogIds(new Set(logs.map(log => log.id)));
    } else {
      setSelectedLogIds(new Set());
    }
  };

  // 批量删除
  const handleBulkDelete = useCallback(async () => {
    if (selectedLogIds.size === 0) {
      showNotification('请先选择要删除的日志', 'warning');
      return;
    }

    if (!confirm(`确定要删除选中的 ${selectedLogIds.size} 条日志记录吗？此操作不可恢复。`)) {
      return;
    }

    try {
      await systemLogApi.deleteLogsBulk(Array.from(selectedLogIds));
      showNotification(`成功删除 ${selectedLogIds.size} 条日志记录`, 'success');

      // 清空选择
      setSelectedLogIds(new Set());

      // Clear system logs cache to ensure fresh data from backend
      clearRequestCache('system-logs');

      // Fetch fresh data from backend to show the updated list
      await fetchLogs();
    } catch (error) {
      console.error('Failed to bulk delete logs:', error);
      showNotification('批量删除日志失败', 'error');
    }
  }, [selectedLogIds, fetchLogs, showNotification]);

  const handleViewStats = async () => {
    await fetchStatistics();
    setShowStatsModal(true);
  };

  const handleExport = async (format: 'json' | 'csv') => {
    try {
      const response = await systemLogApi.exportLogs({
        startDate: filters.startDate,
        endDate: filters.endDate,
        eventCategory: filters.eventCategory,
        operationType: filters.operationType,
        format,
      });

      // Create download link
      const blob = new Blob([format === 'json' ? JSON.stringify(response, null, 2) : response], {
        type: format === 'json' ? 'application/json' : 'text/csv',
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `system_logs_${new Date().toISOString().split('T')[0]}.${format}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      showNotification(`日志导出成功 (${format.toUpperCase()})`, 'success');
    } catch (error) {
      console.error('Failed to export logs:', error);
      showNotification('日志导出失败', 'error');
    }
  };

  const handleClearFilters = () => {
    setFilters({
      startDate: '',
      endDate: '',
      username: '',
      eventCategory: '',
      operationType: '',
      status: '',
      search: '',
    });
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  const formatDate = (dateString: string | undefined) => {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  const formatJson = (obj: object | null) => {
    if (!obj) return '无';
    return JSON.stringify(obj, null, 2);
  };

  // Filter operation types based on selected category
  const filteredOperationTypes = filters.eventCategory
    ? operationTypes.filter((type) => type.category === filters.eventCategory)
    : operationTypes;

  return (
    <div className="p-6 bg-gray-50 min-h-screen">
      {/* Header */}
      <div className="mb-6 flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">系统日志</h1>
          <p className="text-gray-600 mt-1">查看和管理系统操作日志记录</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleRefresh}
            disabled={loading}
            className="px-4 py-2 rounded-full flex items-center disabled:opacity-50 border text-sm font-medium transition-all shadow-sm"
            style={{ background: 'linear-gradient(135deg, #eff6ff 0%, #f5f9ff 100%)', color: '#2563eb', borderColor: '#bfdbfe' }}
          >
            <svg className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            {loading ? '刷新中...' : '刷新'}
          </button>
          <button
            onClick={handleViewStats}
            className="px-4 py-2 rounded-full flex items-center border text-sm font-medium transition-all shadow-sm"
            style={{ background: 'linear-gradient(135deg, #eef2ff 0%, #f5f7ff 100%)', color: '#4f46e5', borderColor: '#c7d2fe' }}
          >
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            统计
          </button>
          <button
            onClick={() => handleExport('json')}
            className="px-4 py-2 rounded-full flex items-center border text-sm font-medium transition-all shadow-sm"
            style={{ background: 'linear-gradient(135deg, #f0fdf4 0%, #f5fdf7 100%)', color: '#16a34a', borderColor: '#bbf7d0' }}
          >
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            JSON
          </button>
          <button
            onClick={() => handleExport('csv')}
            className="px-4 py-2 rounded-full flex items-center border text-sm font-medium transition-all shadow-sm"
            style={{ background: 'linear-gradient(135deg, #f0fdf4 0%, #f5fdf7 100%)', color: '#16a34a', borderColor: '#bbf7d0' }}
          >
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-4 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              开始时间
            </label>
            <input
              type="datetime-local"
              value={filters.startDate}
              onChange={(e) => handleFilterChange('startDate', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              结束时间
            </label>
            <input
              type="datetime-local"
              value={filters.endDate}
              onChange={(e) => handleFilterChange('endDate', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              操作用户
            </label>
            <input
              type="text"
              placeholder="输入用户名"
              value={filters.username}
              onChange={(e) => handleFilterChange('username', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              事件类别
            </label>
            <select
              value={filters.eventCategory}
              onChange={(e) => {
                handleFilterChange('eventCategory', e.target.value);
                handleFilterChange('operationType', '');
              }}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">全部类别</option>
              {eventCategories.map((category) => (
                <option key={category.value} value={category.value}>
                  {category.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              操作类型
            </label>
            <select
              value={filters.operationType}
              onChange={(e) => handleFilterChange('operationType', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">全部类型</option>
              {filteredOperationTypes.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              操作状态
            </label>
            <select
              value={filters.status}
              onChange={(e) => handleFilterChange('status', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">全部状态</option>
              <option value="SUCCESS">成功</option>
              <option value="FAILURE">失败</option>
              <option value="PENDING">进行中</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              搜索
            </label>
            <input
              type="text"
              placeholder="搜索操作描述或错误信息"
              value={filters.search}
              onChange={(e) => handleFilterChange('search', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="flex items-end">
            <button
              onClick={handleClearFilters}
              className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200"
            >
              清除筛选
            </button>
          </div>
        </div>
      </div>

      {/* Logs Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        {/* 批量操作栏 */}
        {selectedLogIds.size > 0 && (
          <div className="bg-blue-50 px-4 py-3 flex items-center justify-between border-b border-blue-100">
            <div className="flex items-center">
              <span className="text-sm text-blue-700 font-medium">
                已选择 {selectedLogIds.size} 条日志
              </span>
            </div>
            <button
              onClick={handleBulkDelete}
              className="px-4 py-2 bg-red-600 text-white text-sm rounded-md hover:bg-red-700 flex items-center"
            >
              <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              批量删除
            </button>
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  <input
                    type="checkbox"
                    checked={logs.length > 0 && selectedLogIds.size === logs.length}
                    onChange={(e) => handleSelectAll(e.target.checked)}
                    className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                  />
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  时间
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  类别
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  用户
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  操作类型
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  描述
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  状态
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  操作
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-4 text-center text-gray-500">
                    加载中...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-4 text-center text-gray-500">
                    暂无日志记录
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  // Handle both camelCase and snake_case field names from backend
                  const eventCategory = log.eventCategory || (log as any).event_category || 'OTHER';
                  const operationType = log.operationType || (log as any).operation_type || 'OTHER';
                  const operationDesc = log.operationDesc || (log as any).operation_desc || '-';
                  const username = log.username || (log as any).username || '系统';
                  const status = log.status || (log as any).status || 'SUCCESS';
                  const createdAt = log.createdAt || log.created_at || (log as any).created_at;
                  
                  return (
                    <tr key={log.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <input
                          type="checkbox"
                          checked={selectedLogIds.has(log.id)}
                          onChange={(e) => handleSelectLog(log.id, e.target.checked)}
                          className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                        />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                        {formatDate(createdAt)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                            EventCategoryLabels[eventCategory]?.color || 'bg-gray-100 text-gray-800'
                          }`}
                        >
                          {EventCategoryLabels[eventCategory]?.label || eventCategory}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                        {username}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                        {operationTypes.find(t => t.value === operationType)?.label || operationType}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-900 max-w-xs truncate" title={operationDesc}>
                        {operationDesc}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                            StatusLabels[status]?.color || 'bg-gray-100 text-gray-800'
                          }`}
                        >
                          {StatusLabels[status]?.label || status}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm font-medium">
                        <button
                          onClick={() => handleViewDetail(log)}
                          className="text-blue-600 hover:text-blue-900 mr-3"
                        >
                          详情
                        </button>
                        <button
                          onClick={() => handleDeleteLog(log.id)}
                          className="text-red-600 hover:text-red-900"
                        >
                          删除
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="bg-white px-4 py-3 flex items-center justify-between border-t border-gray-200 sm:px-6">
          <div className="hidden sm:flex-1 sm:flex sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-gray-700">
                显示第 <span className="font-medium">{(pagination.page - 1) * pagination.pageSize + 1}</span> 到{' '}
                <span className="font-medium">
                  {Math.min(pagination.page * pagination.pageSize, pagination.total)}
                </span>{' '}
                条，共 <span className="font-medium">{pagination.total}</span> 条记录
              </p>
            </div>
            <div>
              <nav className="relative z-0 inline-flex rounded-md shadow-sm -space-x-px">
                <button
                  onClick={() => handlePageChange(pagination.page - 1)}
                  disabled={pagination.page === 1}
                  className="relative inline-flex items-center px-2 py-2 rounded-l-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50"
                >
                  上一页
                </button>
                {Array.from({ length: Math.min(5, pagination.totalPages) }, (_, i) => {
                  const pageNum = Math.max(1, Math.min(pagination.totalPages - 4, pagination.page - 2)) + i;
                  return (
                    <button
                      key={pageNum}
                      onClick={() => handlePageChange(pageNum)}
                      className={`relative inline-flex items-center px-4 py-2 border text-sm font-medium ${
                        pageNum === pagination.page
                          ? 'z-10 bg-blue-50 border-blue-500 text-blue-600'
                          : 'bg-white border-gray-300 text-gray-500 hover:bg-gray-50'
                      }`}
                    >
                      {pageNum}
                    </button>
                  );
                })}
                <button
                  onClick={() => handlePageChange(pagination.page + 1)}
                  disabled={pagination.page === pagination.totalPages}
                  className="relative inline-flex items-center px-2 py-2 rounded-r-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50"
                >
                  下一页
                </button>
              </nav>
            </div>
          </div>
        </div>
      </div>

      {/* Detail Modal */}
      {showDetailModal && selectedLog && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-10 mx-auto p-5 border w-11/12 max-w-4xl shadow-lg rounded-md bg-white">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-medium text-gray-900">日志详情</h3>
              <button
                onClick={() => setShowDetailModal(false)}
                className="text-gray-400 hover:text-gray-500"
              >
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-4 max-h-[70vh] overflow-y-auto">
              {(() => {
                // Handle both camelCase and snake_case field names from backend
                const eventCategory = selectedLog.eventCategory || (selectedLog as any).event_category || 'OTHER';
                const operationType = selectedLog.operationType || (selectedLog as any).operation_type || 'OTHER';
                const operationDesc = selectedLog.operationDesc || (selectedLog as any).operation_desc || '-';
                const username = selectedLog.username || (selectedLog as any).username || '系统';
                const userRole = selectedLog.userRole || (selectedLog as any).user_role || '-';
                const userId = selectedLog.userId || (selectedLog as any).user_id;
                const status = selectedLog.status || (selectedLog as any).status || 'SUCCESS';
                const createdAt = selectedLog.createdAt || selectedLog.created_at || (selectedLog as any).created_at;
                
                return (
                  <>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700">日志ID</label>
                        <p className="mt-1 text-sm text-gray-900 font-mono">{selectedLog.id}</p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700">操作时间</label>
                        <p className="mt-1 text-sm text-gray-900">{formatDate(createdAt)}</p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700">事件类别</label>
                        <span className={`mt-1 inline-flex px-2 text-xs leading-5 font-semibold rounded-full ${
                          EventCategoryLabels[eventCategory]?.color || 'bg-gray-100 text-gray-800'
                        }`}>
                          {EventCategoryLabels[eventCategory]?.label || eventCategory}
                        </span>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700">操作类型</label>
                        <p className="mt-1 text-sm text-gray-900">
                          {operationTypes.find(t => t.value === operationType)?.label || operationType}
                        </p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700">操作用户</label>
                        <p className="mt-1 text-sm text-gray-900">
                          {username} ({userId || 'N/A'})
                        </p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700">用户角色</label>
                        <p className="mt-1 text-sm text-gray-900">{userRole}</p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700">操作状态</label>
                        <span className={`mt-1 inline-flex px-2 text-xs leading-5 font-semibold rounded-full ${
                          StatusLabels[status]?.color || 'bg-gray-100 text-gray-800'
                        }`}>
                          {StatusLabels[status]?.label || status}
                        </span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700">操作描述</label>
                      <p className="mt-1 text-sm text-gray-900 bg-gray-50 p-3 rounded">
                        {operationDesc}
                      </p>
                    </div>
                  </>
                );
              })()}

              {(() => {
                const targetId = selectedLog.targetId || (selectedLog as any).target_id;
                const targetType = selectedLog.targetType || (selectedLog as any).target_type;
                const targetName = selectedLog.targetName || (selectedLog as any).target_name;
                const oldValue = selectedLog.oldValue || (selectedLog as any).old_value;
                const newValue = selectedLog.newValue || (selectedLog as any).new_value;
                const metadata = selectedLog.metadata;
                const errorMessage = selectedLog.errorMessage || (selectedLog as any).error_message;
                const errorCode = selectedLog.errorCode || (selectedLog as any).error_code;
                const userAgent = selectedLog.userAgent || (selectedLog as any).user_agent;
                
                return (
                  <>
                    {targetId && (
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-gray-700">目标ID</label>
                          <p className="mt-1 text-sm text-gray-900 font-mono">{targetId}</p>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700">目标类型</label>
                          <p className="mt-1 text-sm text-gray-900">{targetType || '-'}</p>
                        </div>
                        {targetName && (
                          <div className="col-span-2">
                            <label className="block text-sm font-medium text-gray-700">目标名称</label>
                            <p className="mt-1 text-sm text-gray-900">{targetName}</p>
                          </div>
                        )}
                      </div>
                    )}

                    {oldValue && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700">操作前值</label>
                        <pre className="mt-1 text-xs text-gray-900 bg-gray-50 p-3 rounded overflow-x-auto">
                          {formatJson(oldValue)}
                        </pre>
                      </div>
                    )}

                    {newValue && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700">操作后值</label>
                        <pre className="mt-1 text-xs text-gray-900 bg-gray-50 p-3 rounded overflow-x-auto">
                          {formatJson(newValue)}
                        </pre>
                      </div>
                    )}

                    {metadata && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700">扩展元数据</label>
                        <pre className="mt-1 text-xs text-gray-900 bg-gray-50 p-3 rounded overflow-x-auto">
                          {formatJson(metadata)}
                        </pre>
                      </div>
                    )}

                    {errorMessage && (
                      <div>
                        <label className="block text-sm font-medium text-red-700">错误信息</label>
                        <p className="mt-1 text-sm text-red-600 bg-red-50 p-3 rounded">
                          {errorMessage}
                        </p>
                        {errorCode && (
                          <p className="mt-1 text-xs text-red-500">
                            错误代码: {errorCode}
                          </p>
                        )}
                      </div>
                    )}

                    {userAgent && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700">用户代理</label>
                        <p className="mt-1 text-xs text-gray-500 break-all">{userAgent}</p>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setShowDetailModal(false)}
                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Statistics Modal */}
      {showStatsModal && statistics && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-10 mx-auto p-5 border w-11/12 max-w-4xl shadow-lg rounded-md bg-white">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-medium text-gray-900">日志统计</h3>
              <button
                onClick={() => setShowStatsModal(false)}
                className="text-gray-400 hover:text-gray-500"
              >
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-6 max-h-[70vh] overflow-y-auto">
              {/* Summary Cards */}
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-blue-50 p-4 rounded-lg">
                  <p className="text-sm text-blue-600">总记录数</p>
                  <p className="text-2xl font-bold text-blue-900">{statistics.totalCount}</p>
                </div>
                <div className="bg-green-50 p-4 rounded-lg">
                  <p className="text-sm text-green-600">成功操作</p>
                  <p className="text-2xl font-bold text-green-900">{statistics.successCount}</p>
                </div>
                <div className="bg-red-50 p-4 rounded-lg">
                  <p className="text-sm text-red-600">失败操作</p>
                  <p className="text-2xl font-bold text-red-900">{statistics.failureCount}</p>
                </div>
              </div>

              {/* Category Statistics */}
              {statistics.categoryStats && statistics.categoryStats.length > 0 && (
                <div>
                  <h4 className="text-md font-medium text-gray-900 mb-3">事件类别分布</h4>
                  <div className="bg-gray-50 p-4 rounded-lg">
                    <table className="min-w-full">
                      <thead>
                        <tr>
                          <th className="text-left text-sm font-medium text-gray-700">类别</th>
                          <th className="text-right text-sm font-medium text-gray-700">数量</th>
                          <th className="text-right text-sm font-medium text-gray-700">占比</th>
                        </tr>
                      </thead>
                      <tbody>
                        {statistics.categoryStats.map((stat: any) => (
                          <tr key={stat.eventCategory}>
                            <td className="py-2 text-sm">
                              {EventCategoryLabels[stat.eventCategory]?.label || stat.eventCategory}
                            </td>
                            <td className="py-2 text-sm text-right">{stat.count}</td>
                            <td className="py-2 text-sm text-right">
                              {((Number(stat.count) / statistics.totalCount) * 100).toFixed(1)}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Top Operation Types */}
              {statistics.operationTypeStats && statistics.operationTypeStats.length > 0 && (
                <div>
                  <h4 className="text-md font-medium text-gray-900 mb-3">热门操作类型 (Top 10)</h4>
                  <div className="bg-gray-50 p-4 rounded-lg">
                    <table className="min-w-full">
                      <thead>
                        <tr>
                          <th className="text-left text-sm font-medium text-gray-700">操作类型</th>
                          <th className="text-right text-sm font-medium text-gray-700">数量</th>
                        </tr>
                      </thead>
                      <tbody>
                        {statistics.operationTypeStats.map((stat: any) => (
                          <tr key={stat.operationType}>
                            <td className="py-2 text-sm">
                              {operationTypes.find(t => t.value === stat.operationType)?.label || stat.operationType}
                            </td>
                            <td className="py-2 text-sm text-right">{stat.count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* User Statistics */}
              {statistics.userStats && statistics.userStats.length > 0 && (
                <div>
                  <h4 className="text-md font-medium text-gray-900 mb-3">活跃用户 (Top 10)</h4>
                  <div className="bg-gray-50 p-4 rounded-lg">
                    <table className="min-w-full">
                      <thead>
                        <tr>
                          <th className="text-left text-sm font-medium text-gray-700">用户</th>
                          <th className="text-right text-sm font-medium text-gray-700">操作次数</th>
                        </tr>
                      </thead>
                      <tbody>
                        {statistics.userStats.map((stat: any) => (
                          <tr key={stat.userId || 'anonymous'}>
                            <td className="py-2 text-sm">{stat.username || '匿名用户'}</td>
                            <td className="py-2 text-sm text-right">{stat.count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setShowStatsModal(false)}
                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SystemLogManager;
