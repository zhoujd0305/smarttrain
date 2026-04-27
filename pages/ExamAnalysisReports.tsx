import React, { useState, useEffect, useCallback } from 'react';
import { examAnalysisReportApi } from '../services/apiService';
import ExamAnalysisReportModal from '../src/components/ExamAnalysisReportModal';
import MarkdownRenderer from '../src/components/MarkdownRenderer';
import DownloadButton from '../src/components/DownloadButton';

interface Report {
  id: string;
  title: string;
  reportType: 'single' | 'multiple';
  status: 'generating' | 'completed' | 'failed';
  aiModel: string;
  aiResponseTime: number;
  createdAt: string;
  generatedAt: string;
  exams: Array<{
    id: string;
    title: string;
  }>;
}

const ExamAnalysisReports: React.FC = () => {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [reportDetail, setReportDetail] = useState<any>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [pollingIds, setPollingIds] = useState<Set<string>>(new Set());

  // 分页
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const limit = 10;

  // 获取报告列表
  const fetchReports = useCallback(async (currentPage = page) => {
    setLoading(true);
    setError(null);
    try {
      const response = await examAnalysisReportApi.getReports(currentPage, limit);
      setReports(response.reports || []);
      setTotal(response.pagination?.total || 0);
      setTotalPages(response.pagination?.totalPages || 1);
    } catch (err: any) {
      setError(err.message || '获取报告列表失败');
    } finally {
      setLoading(false);
    }
  }, [page]);

  // 初始加载
  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  // 轮询生成中的报告
  useEffect(() => {
    const generatingReports = reports.filter((r) => r.status === 'generating');
    const newPollingIds = new Set(generatingReports.map((r) => r.id));

    if (newPollingIds.size === 0) {
      return;
    }

    setPollingIds(newPollingIds);

    const interval = setInterval(async () => {
      let hasChanges = false;

      for (const reportId of newPollingIds) {
        try {
          const status = await examAnalysisReportApi.checkReportStatus(reportId);
          if (status.status.isCompleted || status.status.isFailed) {
            hasChanges = true;
            newPollingIds.delete(reportId);
          }
        } catch (err) {
          console.error('Error checking report status:', err);
        }
      }

      if (hasChanges) {
        fetchReports();
      }

      if (newPollingIds.size === 0) {
        clearInterval(interval);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [reports, fetchReports]);

  // 删除报告
  const handleDelete = async (reportId: string) => {
    if (!confirm('确定要删除这份报告吗？此操作不可恢复。')) {
      return;
    }

    setIsDeleting(reportId);
    try {
      await examAnalysisReportApi.deleteReport(reportId);
      fetchReports();
    } catch (err: any) {
      alert(err.message || '删除失败');
    } finally {
      setIsDeleting(null);
    }
  };



  // 查看报告详情
  const handleViewDetail = async (report: Report) => {
    setSelectedReport(report);
    setIsDetailModalOpen(true);
    setReportDetail(null);

    try {
      const response = await examAnalysisReportApi.getReportById(report.id);
      setReportDetail(response.report);
    } catch (err: any) {
      setError(err.message || '获取报告详情失败');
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
  const formatDuration = (ms: number) => {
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

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* 页面标题 */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">AI考情分析报告</h1>
            <p className="text-gray-600 mt-2">查看和管理AI生成的考情分析报告</p>
          </div>
          <button
            onClick={() => setIsModalOpen(true)}
            className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium shadow-md hover:shadow-lg transition-all flex items-center gap-2"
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
                <i className="fas fa-file-alt text-3xl text-gray-400"></i>
              </div>
              <h3 className="text-lg font-medium text-gray-900 mb-2">暂无考情分析报告</h3>
              <p className="text-gray-500 mb-6">点击"生成新报告"按钮创建您的第一份AI考情分析报告</p>
              <button
                onClick={() => setIsModalOpen(true)}
                className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
              >
                生成新报告
              </button>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">报告标题</th>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">类型</th>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">关联考试</th>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">状态</th>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">AI响应时间</th>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">创建时间</th>
                      <th className="px-6 py-4 text-right text-sm font-semibold text-gray-700">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {reports.map((report) => (
                      <tr key={report.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-6 py-4">
                          <div className="font-medium text-gray-900 max-w-xs truncate" title={report.title}>
                            {report.title}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${
                              report.reportType === 'single'
                                ? 'bg-blue-100 text-blue-700'
                                : 'bg-purple-100 text-purple-700'
                            }`}
                          >
                            {report.reportType === 'single' ? '纵向分析' : '横向对比'}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-wrap gap-1">
                            {report.exams?.slice(0, 2).map((exam) => (
                              <span
                                key={exam.id}
                                className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-gray-100 text-gray-700"
                                title={exam.title}
                              >
                                {exam.title.length > 8 ? exam.title.substring(0, 8) + '...' : exam.title}
                              </span>
                            ))}
                            {report.exams && report.exams.length > 2 && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-gray-100 text-gray-500">
                                +{report.exams.length - 2}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusStyle(
                              report.status
                            )}`}
                          >
                            {report.status === 'generating' && (
                              <div className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
                            )}
                            {getStatusText(report.status)}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-600">
                          {formatDuration(report.aiResponseTime)}
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-600">
                          {formatDate(report.createdAt)}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => handleViewDetail(report)}
                              disabled={report.status !== 'completed'}
                              className={`p-2 rounded-lg transition-colors ${
                                report.status === 'completed'
                                  ? 'text-blue-600 hover:bg-blue-50'
                                  : 'text-gray-300 cursor-not-allowed'
                              }`}
                              title="查看详情"
                            >
                              <i className="fas fa-eye"></i>
                            </button>
                            <DownloadButton
                              reportId={report.id}
                              reportTitle={report.title}
                              reportStatus={report.status}
                              size="md"
                              variant="ghost"
                            />
                            <button
                              onClick={() => handleDelete(report.id)}
                              disabled={isDeleting === report.id}
                              className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="删除报告"
                            >
                              {isDeleting === report.id ? (
                                <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
                              ) : (
                                <i className="fas fa-trash-alt"></i>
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
      <ExamAnalysisReportModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => {
          fetchReports();
          setPage(1);
        }}
      />

      {/* 报告详情弹窗 */}
      {isDetailModalOpen && selectedReport && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-5xl mx-4 max-h-[90vh] flex flex-col">
            {/* 头部 */}
            <div className="flex items-center justify-between p-6 border-b border-gray-100">
              <div>
                <h2 className="text-xl font-bold text-gray-800">{selectedReport.title}</h2>
                <div className="flex items-center gap-3 mt-2 text-sm text-gray-500">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                      selectedReport.reportType === 'single'
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-purple-100 text-purple-700'
                    }`}
                  >
                    {selectedReport.reportType === 'single' ? '纵向分析' : '横向对比'}
                  </span>
                  <span>
                    <i className="far fa-clock mr-1"></i>
                    AI响应时间: {formatDuration(selectedReport.aiResponseTime)}
                  </span>
                  <span>
                    <i className="far fa-calendar-alt mr-1"></i>
                    生成时间: {formatDate(selectedReport.generatedAt)}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <DownloadButton
                  reportId={selectedReport.id}
                  reportTitle={selectedReport.title}
                  reportStatus={selectedReport.status}
                  size="lg"
                  variant="primary"
                />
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
              {!reportDetail ? (
                <div className="flex items-center justify-center py-20">
                  <div className="w-10 h-10 border-3 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                  <span className="ml-4 text-gray-500">加载报告内容...</span>
                </div>
              ) : (
                <div className="bg-white rounded-xl shadow-sm p-8">
                  <MarkdownRenderer content={reportDetail.reportContent} />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ExamAnalysisReports;
