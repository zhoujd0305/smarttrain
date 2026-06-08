import React, { useState, useEffect, useCallback, useRef } from 'react';
import { siteAnalysisReportApi } from '../../services/apiService';
import { useAuth } from '../context/AuthContext';
import SiteAnalysisReportModal from './SiteAnalysisReportModal';
import MarkdownRenderer from './MarkdownRenderer';

// 创建者信息接口
interface CreatorInfo {
  id: string;
  name: string;
  role: string;
  department?: string;
}

interface Report {
  id: string;
  title: string;
  reportType: 'weekly' | 'monthly' | 'quarterly';
  status: 'generating' | 'completed' | 'failed';
  startDate: string;
  endDate: string;
  aiResponseTime?: number;
  createdAt: string;
  generatedAt?: string;
  createdBy?: CreatorInfo;
}

// 报告详情接口
interface ReportDetail {
  id: string;
  title: string;
  reportContent: string;
  reportType: 'weekly' | 'monthly' | 'quarterly';
  status: 'generating' | 'completed' | 'failed';
  startDate: string;
  endDate: string;
  aiResponseTime?: number;
  createdAt: string;
  generatedAt?: string;
  createdBy?: CreatorInfo;
}

const SiteAnalysisReportManager: React.FC = () => {
  const { user } = useAuth();

  // 报告列表数据状态 - 作为UI的唯一真相源
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [reportDetail, setReportDetail] = useState<ReportDetail | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // 分页状态
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const limit = 10;

  // 强制刷新计数器 - 用于触发重新获取数据
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // 使用 ref 来存储最新的 refreshTrigger，避免闭包问题
  const refreshTriggerRef = useRef(refreshTrigger);
  refreshTriggerRef.current = refreshTrigger;

  // 检查当前用户是否为管理员
  const isAdmin = user?.role === 'ENTERPRISE_ADMIN' || user?.role === 'ADMIN';

  // 获取报告列表 - 核心数据获取函数
  const fetchReports = useCallback(async (currentPage = page, forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      // 强制刷新时添加时间戳参数，绕过浏览器/服务器缓存
      const timestamp = forceRefresh ? Date.now().toString() : '';
      const response = await siteAnalysisReportApi.getReports(currentPage, limit, timestamp);

      // 直接更新状态，确保UI立即反映最新数据
      setReports(response.reports || []);
      setTotal(response.pagination?.total || 0);
      setTotalPages(response.pagination?.totalPages || 1);
    } catch (err: any) {
      setError(err.message || '获取报告列表失败');
      // 出错时清空数据，避免显示过期数据
      setReports([]);
    } finally {
      setLoading(false);
    }
  }, [page]);

  // 强制刷新函数 - 清除缓存并重新获取数据
  const triggerRefresh = useCallback(() => {
    setRefreshTrigger(prev => prev + 1);
  }, []);

  // 组件挂载时强制刷新 - 确保每次切换到该页面都获取最新数据
  useEffect(() => {
    fetchReports(page, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 分页变化或手动刷新时重新获取数据
  useEffect(() => {
    fetchReports(page, refreshTriggerRef.current > 0);
  }, [fetchReports, page, refreshTrigger]);

  // 轮询生成中的报告
  useEffect(() => {
    const generatingReports = reports.filter((r) => r.status === 'generating');
    if (generatingReports.length === 0) return;

    const interval = setInterval(async () => {
      let hasChanges = false;

      for (const report of generatingReports) {
        try {
          const status = await siteAnalysisReportApi.checkReportStatus(report.id);
          if (status.data?.isCompleted || status.data?.isFailed) {
            hasChanges = true;
          }
        } catch (err) {
          console.error('Error checking report status:', err);
        }
      }

      if (hasChanges) {
        // 使用强制刷新确保获取最新数据
        triggerRefresh();
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [reports, triggerRefresh]);

  // 删除报告
  const handleDelete = async (reportId: string) => {
    if (!confirm('确定要删除这份报告吗？此操作不可恢复。')) {
      return;
    }

    setIsDeleting(reportId);
    try {
      await siteAnalysisReportApi.deleteReport(reportId);
      // 立即从本地状态中移除被删除的报告，实现即时UI反馈
      setReports(prev => prev.filter(r => r.id !== reportId));
      setTotal(prev => Math.max(0, prev - 1));

      // 然后触发强制刷新，确保与服务器数据同步
      triggerRefresh();
    } catch (err: any) {
      alert(err.message || '删除失败');
      // 出错时强制刷新，恢复正确状态
      triggerRefresh();
    } finally {
      setIsDeleting(null);
    }
  };

  // 查看报告详情
  const handleViewDetail = async (report: Report) => {
    setSelectedReport(report);
    setIsDetailModalOpen(true);
    setReportDetail(null);
    setDetailError(null);
    setDetailLoading(true);

    try {
      const response = await siteAnalysisReportApi.getReportById(report.id);
      // 确保正确解析响应数据
      if (response && response.data) {
        setReportDetail(response.data);
      } else if (response && response.report) {
        setReportDetail(response.report);
      } else {
        setReportDetail(response);
      }
    } catch (err: any) {
      setDetailError(err.message || '获取报告详情失败');
    } finally {
      setDetailLoading(false);
    }
  };

  // 下载报告 - 使用流式下载处理大文件
  const handleDownload = async (reportId: string, format: 'md' | 'pdf', reportTitle?: string) => {
    const token = localStorage.getItem('token');
    const url = `/api/site-analysis-reports/${reportId}/download${format === 'pdf' ? '-pdf' : ''}`;
    const title = reportTitle || selectedReport?.title || '全站数据分析报告';

    try {
      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        const contentType = response.headers.get('content-type');
        if (contentType && contentType.includes('application/json')) {
          const errorData = await response.json();
          throw new Error(errorData.message || '下载失败');
        }
        throw new Error(`下载失败: HTTP ${response.status}`);
      }

      // 获取文件名
      const contentDisposition = response.headers.get('content-disposition');
      let filename = '';
      if (contentDisposition) {
        const filenameMatch = contentDisposition.match(/filename="?([^"]+)"?/);
        if (filenameMatch) {
          filename = decodeURIComponent(filenameMatch[1]);
        }
      }
      if (!filename) {
        const dateStr = new Date().toLocaleDateString('zh-CN').replace(/\//g, '-');
        const cleanTitle = title.replace(/[^a-zA-Z0-9\u4e00-\u9fa5\-_\s]/g, '_').trim();
        const truncatedTitle = cleanTitle.length > 50 ? cleanTitle.substring(0, 50) + '...' : cleanTitle;
        filename = `全站数据分析报告_${truncatedTitle}_${dateStr}.${format === 'md' ? 'md' : 'pdf'}`;
      }

      // 读取数据流
      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('无法读取响应内容');
      }

      const chunks: Uint8Array[] = [];
      let received = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.length;
      }

      // 合并所有 chunks
      const allChunks = new Uint8Array(received);
      let position = 0;
      for (const chunk of chunks) {
        allChunks.set(chunk, position);
        position += chunk.length;
      }

      // 创建 Blob 并下载
      const blobType = format === 'pdf' ? 'application/pdf' : 'text/markdown; charset=utf-8';
      const blob = new Blob([allChunks], { type: blobType });
      const downloadUrl = window.URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();

      // 清理
      window.URL.revokeObjectURL(downloadUrl);
      document.body.removeChild(a);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : '下载失败';
      alert(`下载失败: ${errorMessage}`);
    }
  };

  // 格式化日期
  const formatDate = (dateString: string) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // 格式化时长
  const formatDuration = (ms?: number) => {
    if (!ms) return '-';
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${Math.round(ms / 1000)}s`;
    return `${Math.round(ms / 60000)}m ${Math.round((ms % 60000) / 1000)}s`;
  };

  // 获取状态样式
  const getStatusStyle = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-green-100 text-green-700 border-green-200';
      case 'generating':
        return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      case 'failed':
        return 'bg-red-100 text-red-700 border-red-200';
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  // 获取状态文本
  const getStatusText = (status: string) => {
    switch (status) {
      case 'completed':
        return '已完成';
      case 'generating':
        return '生成中';
      case 'failed':
        return '失败';
      default:
        return status;
    }
  };

  // 获取报告类型标签
  const getReportTypeLabel = (type: string) => {
    switch (type) {
      case 'weekly':
        return '周报';
      case 'monthly':
        return '月报';
      case 'quarterly':
        return '季报';
      default:
        return type;
    }
  };

  // 获取报告类型样式
  const getReportTypeStyle = (type: string) => {
    switch (type) {
      case 'weekly':
        return 'bg-blue-100 text-blue-700';
      case 'monthly':
        return 'bg-purple-100 text-purple-700';
      case 'quarterly':
        return 'bg-orange-100 text-orange-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  // 获取角色显示文本
  const getRoleLabel = (role?: string) => {
    switch (role) {
      case 'ENTERPRISE_ADMIN':
        return '企业管理员';
      case 'ADMIN':
        return '培训管理员';
      case 'EMPLOYEE':
        return '学员';
      default:
        return role || '未知';
    }
  };

  // 获取角色样式
  const getRoleStyle = (role?: string) => {
    switch (role) {
      case 'ENTERPRISE_ADMIN':
        return 'bg-red-100 text-red-700';
      case 'ADMIN':
        return 'bg-blue-100 text-blue-700';
      case 'EMPLOYEE':
        return 'bg-gray-100 text-gray-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    <div className="min-h-screen bg-white py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* 页面标题 */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">全站培训效果分析报告</h1>
            <p className="text-gray-600 mt-2">查看和管理AI生成的全站培训效果分析报告</p>
          </div>
          <button
            onClick={() => setIsModalOpen(true)}
            className="px-4 py-2 rounded-full font-medium transition-all hover:shadow-md flex items-center gap-2 text-sm"
            style={{
              background: 'linear-gradient(135deg, #f8f4f4 0%, #fdf8f8 100%)',
              color: '#c41e3a',
              border: '1px solid #e8d5d5'
            }}
          >
            <i className="fas fa-plus"></i>
            生成新报告
          </button>
        </div>

        {/* 错误提示 */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-3 text-red-600">
            <i className="fas fa-exclamation-circle text-xl"></i>
            <span>{error}</span>
            <button
              onClick={() => fetchReports()}
              className="ml-auto text-sm underline hover:no-underline"
            >
              重试
            </button>
          </div>
        )}

        {/* 报告列表 */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          {loading && reports.length === 0 ? (
            <div className="flex items-center justify-center py-20">
              <div className="w-10 h-10 border-3 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
              <span className="ml-4 text-gray-500">加载中...</span>
            </div>
          ) : reports.length === 0 ? (
            <div className="text-center py-20">
              <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <i className="fas fa-chart-line text-3xl text-gray-400"></i>
              </div>
              <h3 className="text-lg font-medium text-gray-900 mb-2">暂无全站培训效果分析报告</h3>
              <p className="text-gray-500 mb-6">点击"生成新报告"按钮创建您的第一份AI全站培训效果分析报告</p>
              <button
                onClick={() => setIsModalOpen(true)}
                className="px-6 py-3 rounded-full font-medium transition-all hover:shadow-md"
                style={{
                  background: 'linear-gradient(135deg, #f8f4f4 0%, #fdf8f8 100%)',
                  color: '#c41e3a',
                  border: '1px solid #e8d5d5'
                }}
              >
                生成新报告
              </button>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full table-fixed">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 w-[28%]">报告标题</th>
                      <th className="px-3 py-3 text-left text-xs font-semibold text-gray-700 w-[8%]">类型</th>
                      <th className="px-3 py-3 text-left text-xs font-semibold text-gray-700 w-[18%]">时间范围</th>
                      <th className="px-3 py-3 text-left text-xs font-semibold text-gray-700 w-[10%]">状态</th>
                      <th className="px-3 py-3 text-left text-xs font-semibold text-gray-700 w-[12%]">创建者</th>
                      <th className="px-3 py-3 text-left text-xs font-semibold text-gray-700 w-[10%]">AI响应时间</th>
                      <th className="px-3 py-3 text-left text-xs font-semibold text-gray-700 w-[14%]">创建时间</th>
                      <th className="px-4 py-3 text-right text-xs font-semibold text-gray-700 w-[12%]">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {reports.map((report) => (
                      <tr key={report.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-medium text-gray-900 text-sm truncate" title={report.title}>
                            {report.title}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${getReportTypeStyle(
                              report.reportType
                            )}`}
                          >
                            {getReportTypeLabel(report.reportType)}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-1 text-xs text-gray-600 whitespace-nowrap">
                            <i className="far fa-calendar text-gray-400 text-xs"></i>
                            <span>{new Date(report.startDate).toLocaleDateString('zh-CN')}</span>
                            <span className="text-gray-400">~</span>
                            <span>{new Date(report.endDate).toLocaleDateString('zh-CN')}</span>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${getStatusStyle(
                              report.status
                            )}`}
                          >
                            {report.status === 'generating' && (
                              <div className="w-2.5 h-2.5 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
                            )}
                            {getStatusText(report.status)}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          {report.createdBy ? (
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-medium text-gray-900 truncate max-w-[60px]">
                                {report.createdBy.name}
                              </span>
                              <span
                                className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium whitespace-nowrap ${getRoleStyle(
                                  report.createdBy.role
                                )}`}
                              >
                                {getRoleLabel(report.createdBy.role)}
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs text-gray-400">-</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-xs text-gray-600 whitespace-nowrap">
                          {formatDuration(report.aiResponseTime)}
                        </td>
                        <td className="px-3 py-3 text-xs text-gray-600 whitespace-nowrap">
                          {formatDate(report.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => handleViewDetail(report)}
                              disabled={report.status !== 'completed'}
                              className={`p-1.5 rounded transition-colors ${
                                report.status === 'completed'
                                  ? 'text-blue-600 hover:bg-blue-50'
                                  : 'text-gray-300 cursor-not-allowed'
                              }`}
                              title="查看详情"
                            >
                              <i className="fas fa-eye text-sm"></i>
                            </button>
                            <button
                              onClick={() => handleDownload(report.id, 'md', report.title)}
                              disabled={report.status !== 'completed'}
                              className={`p-1.5 rounded transition-colors ${
                                report.status === 'completed'
                                  ? 'text-green-600 hover:bg-green-50'
                                  : 'text-gray-300 cursor-not-allowed'
                              }`}
                              title="下载 Markdown"
                            >
                              <i className="fas fa-file-alt text-sm"></i>
                            </button>
                            <button
                              onClick={() => handleDownload(report.id, 'pdf', report.title)}
                              disabled={report.status !== 'completed'}
                              className={`p-1.5 rounded transition-colors ${
                                report.status === 'completed'
                                  ? 'text-red-600 hover:bg-red-50'
                                  : 'text-gray-300 cursor-not-allowed'
                              }`}
                              title="下载 PDF"
                            >
                              <i className="fas fa-file-pdf text-sm"></i>
                            </button>
                            <button
                              onClick={() => handleDelete(report.id)}
                              disabled={isDeleting === report.id}
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded transition-colors"
                              title="删除报告"
                            >
                              {isDeleting === report.id ? (
                                <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
                              ) : (
                                <i className="fas fa-trash-alt text-sm"></i>
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* 分页 */}
              {totalPages > 1 && (
                <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-between">
                  <div className="text-sm text-gray-500">
                    共 {total} 条记录，第 {page} / {totalPages} 页
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page === 1}
                      className="px-3 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      <i className="fas fa-chevron-left"></i>
                    </button>
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                      <button
                        key={p}
                        onClick={() => setPage(p)}
                        className={`w-10 h-10 rounded-lg font-medium transition-colors ${
                          page === p
                            ? 'bg-blue-600 text-white'
                            : 'border border-gray-300 text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                    <button
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      disabled={page === totalPages}
                      className="px-3 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      <i className="fas fa-chevron-right"></i>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* 生成报告弹窗 */}
      <SiteAnalysisReportModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => {
          // 重置到第一页并强制刷新，确保新报告显示在列表中
          setPage(1);
          // 使用 setTimeout 确保状态更新后再触发刷新
          setTimeout(() => {
            triggerRefresh();
          }, 0);
        }}
      />

      {/* 报告详情弹窗 */}
      {isDetailModalOpen && selectedReport && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-5xl mx-4 max-h-[90vh] flex flex-col">
            {/* 头部 */}
            <div className="flex items-center justify-between p-6 border-b border-gray-100">
              <div className="flex-1 min-w-0">
                <h2 className="text-xl font-bold text-gray-800 truncate">{selectedReport.title}</h2>
                <div className="flex items-center gap-3 mt-2 text-sm text-gray-500 flex-wrap">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${getReportTypeStyle(
                      selectedReport.reportType
                    )}`}
                  >
                    {getReportTypeLabel(selectedReport.reportType)}
                  </span>
                  <span>
                    <i className="far fa-clock mr-1"></i>
                    AI响应时间: {formatDuration(selectedReport.aiResponseTime)}
                  </span>
                  <span>
                    <i className="far fa-calendar-alt mr-1"></i>
                    生成时间: {formatDate(selectedReport.generatedAt || '')}
                  </span>
                  {/* 创建者信息 */}
                  {(reportDetail?.createdBy || selectedReport.createdBy) && (
                    <span className="flex items-center gap-1">
                      <i className="far fa-user mr-1"></i>
                      创建者:
                      <span className="font-medium text-gray-700">
                        {(reportDetail?.createdBy || selectedReport.createdBy)?.name}
                      </span>
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getRoleStyle(
                          (reportDetail?.createdBy || selectedReport.createdBy)?.role
                        )}`}
                      >
                        {getRoleLabel((reportDetail?.createdBy || selectedReport.createdBy)?.role)}
                      </span>
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 ml-4">
                <button
                  onClick={() => handleDownload(selectedReport.id, 'md', selectedReport.title)}
                  className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
                >
                  <i className="fas fa-file-alt"></i>
                  下载 Markdown
                </button>
                <button
                  onClick={() => handleDownload(selectedReport.id, 'pdf', selectedReport.title)}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
                >
                  <i className="fas fa-file-pdf"></i>
                  下载 PDF
                </button>
                <button
                  onClick={() => setIsDetailModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-500 transition-colors"
                >
                  <i className="fas fa-times"></i>
                </button>
              </div>
            </div>

            {/* 内容区域 */}
            <div className="flex-1 overflow-y-auto p-6 bg-gray-50">
              {detailLoading ? (
                <div className="flex items-center justify-center py-20">
                  <div className="w-10 h-10 border-3 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                  <span className="ml-4 text-gray-500">加载报告内容...</span>
                </div>
              ) : detailError ? (
                <div className="flex flex-col items-center justify-center py-20">
                  <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-4">
                    <i className="fas fa-exclamation-circle text-3xl text-red-500"></i>
                  </div>
                  <p className="text-red-600 font-medium mb-2">加载失败</p>
                  <p className="text-gray-500 text-sm mb-4">{detailError}</p>
                  <button
                    onClick={() => selectedReport && handleViewDetail(selectedReport)}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors"
                  >
                    重试
                  </button>
                </div>
              ) : reportDetail ? (
                <div className="bg-white rounded-xl shadow-sm p-8">
                  <MarkdownRenderer content={reportDetail.reportContent || ''} />
                </div>
              ) : (
                <div className="flex items-center justify-center py-20">
                  <div className="w-10 h-10 border-3 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                  <span className="ml-4 text-gray-500">加载报告内容...</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SiteAnalysisReportManager;
