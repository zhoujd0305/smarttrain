import React, { useState, useEffect, useCallback } from 'react';
import { examAnalysisReportApi } from '../../services/apiService';
import MarkdownRenderer from './MarkdownRenderer';
import DownloadButton from './DownloadButton';

interface Exam {
  id: string;
  title: string;
  totalQuestions: number;
  passingScore: number;
  durationMinutes: number;
  deadline: string;
  createdAt: string;
}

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

interface ExamAnalysisReportManagerProps {
  isOpen: boolean;
  onClose: () => void;
}

const ExamAnalysisReportManager: React.FC<ExamAnalysisReportManagerProps> = ({
  isOpen,
  onClose,
}) => {
  const [view, setView] = useState<'list' | 'create'>('list');
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const limit = 10;
  
  const [exams, setExams] = useState<Exam[]>([]);
  const [selectedExams, setSelectedExams] = useState<string[]>([]);
  const [reportType, setReportType] = useState<'single' | 'multiple'>('single');
  const [creating, setCreating] = useState(false);
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [reportDetail, setReportDetail] = useState<any>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  // 用于强制刷新
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const fetchReports = useCallback(async (currentPage = page, force = false) => {
    setLoading(true);
    setError(null);
    try {
      const response = await examAnalysisReportApi.getReports(currentPage, limit, undefined, force);
      setReports(response.reports || []);
      setTotal(response.pagination?.total || 0);
      setTotalPages(response.pagination?.totalPages || 1);
    } catch (err: any) {
      setError(err.message || '获取报告列表失败');
    } finally {
      setLoading(false);
    }
  }, [page, refreshTrigger]);

  const fetchAvailableExams = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await examAnalysisReportApi.getAvailableExams();
      setExams(response.exams || []);
    } catch (err: any) {
      setError(err.message || '获取考试列表失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && view === 'list') {
      // 每次打开页面时强制刷新，确保获取最新数据
      fetchReports(page, true);
    }
  }, [isOpen, view]);

  // 轮询生成中的报告状态
  useEffect(() => {
    if (view !== 'list') return;
    
    const interval = setInterval(async () => {
      const generatingReports = reports.filter((r) => r.status === 'generating');
      if (generatingReports.length === 0) return;

      let hasChanges = false;
      const updatedReports = [...reports];
      
      for (const report of generatingReports) {
        try {
          // 强制刷新状态，避免缓存
          const statusResponse = await examAnalysisReportApi.checkReportStatus(report.id, true);
          const status = statusResponse.status;
          
          if (status.isCompleted || status.isFailed) {
            hasChanges = true;
            // 立即更新本地报告状态
            const reportIndex = updatedReports.findIndex(r => r.id === report.id);
            if (reportIndex !== -1) {
              updatedReports[reportIndex] = {
                ...updatedReports[reportIndex],
                status: status.isCompleted ? 'completed' : 'failed',
                generatedAt: status.generatedAt || updatedReports[reportIndex].generatedAt,
              };
            }
          }
        } catch (err) {
          console.error('Error checking report status:', err);
        }
      }
      
      // 如果有状态变化，先更新本地状态，然后强制刷新获取完整数据
      if (hasChanges) {
        setReports(updatedReports);
        setRefreshTrigger(prev => prev + 1);
        fetchReports(page, true);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [reports, view, page, fetchReports]);

  const handleSwitchToCreate = () => {
    setView('create');
    setSelectedExams([]);
    setReportType('single');
    fetchAvailableExams();
  };

  const handleExamSelect = (examId: string) => {
    if (reportType === 'single') {
      setSelectedExams([examId]);
    } else {
      setSelectedExams((prev) => {
        if (prev.includes(examId)) {
          return prev.filter((id) => id !== examId);
        }
        return [...prev, examId];
      });
    }
  };

  const handleCreateReport = async () => {
    if (selectedExams.length === 0) {
      setError('请至少选择一门考试');
      return;
    }
    if (reportType === 'single' && selectedExams.length !== 1) {
      setError('单门考试分析只能选择一门考试');
      return;
    }
    if (reportType === 'multiple' && selectedExams.length < 2) {
      setError('横向对比分析至少需要选择两门考试');
      return;
    }

    setCreating(true);
    setError(null);
    try {
      const response = await examAnalysisReportApi.createReport({
        examIds: selectedExams,
        reportType,
      });
      
      // 立即将新报告添加到列表中，显示生成中状态
      const newReport: Report = {
        id: response.report.id,
        title: response.report.title,
        reportType: response.report.reportType,
        status: 'generating',
        aiModel: '',
        aiResponseTime: 0,
        createdAt: response.report.createdAt,
        generatedAt: '',
        exams: selectedExams.map(examId => {
          const exam = exams.find(e => e.id === examId);
          return { id: examId, title: exam?.title || '' };
        }),
      };
      
      // 切换到列表视图并立即更新报告列表
      setView('list');
      setPage(1);
      setReports(prev => [newReport, ...prev]);
      setTotal(prev => prev + 1);
      
      // 强制刷新获取最新数据（清除缓存）
      setRefreshTrigger(prev => prev + 1);
      fetchReports(1, true);
    } catch (err: any) {
      setError(err.message || '创建报告失败');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (reportId: string) => {
    if (!confirm('确定要删除这份报告吗？此操作不可恢复。')) {
      return;
    }
    setIsDeleting(reportId);
    try {
      await examAnalysisReportApi.deleteReport(reportId);
      
      // 立即从本地列表中移除被删除的报告
      setReports(prev => prev.filter(r => r.id !== reportId));
      setTotal(prev => Math.max(0, prev - 1));
      
      // 强制刷新获取最新数据（清除缓存）
      setRefreshTrigger(prev => prev + 1);
      fetchReports(page, true);
    } catch (err: any) {
      alert(err.message || '删除失败');
      // 删除失败时恢复数据，强制刷新
      setRefreshTrigger(prev => prev + 1);
      fetchReports(page, true);
    } finally {
      setIsDeleting(null);
    }
  };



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

  const formatDuration = (ms: number) => {
    if (!ms) return '-';
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${Math.round(ms / 1000)}s`;
    return `${Math.round(ms / 60000)}m ${Math.round((ms % 60000) / 1000)}s`;
  };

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

  const handleClose = () => {
    setView('list');
    setError(null);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 animate-fade-in" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
      <div className="bg-white rounded-xl w-full max-w-6xl mx-4 h-[80vh] flex flex-col" style={{ boxShadow: '0 24px 64px rgba(196, 30, 58, 0.15)' }}>
        {/* 头部 */}
        <div className="flex items-center justify-between p-6" style={{ borderBottom: '1px solid rgba(196, 30, 58, 0.1)', background: 'linear-gradient(135deg, #fdf8f8 0%, #f5eded 100%)' }}>
          <div className="flex items-center gap-4">
            <h2 className="text-xl font-bold" style={{ color: '#2d1810' }}>AI考情分析报告</h2>
            <div className="flex rounded-lg p-1" style={{ background: 'rgba(196, 30, 58, 0.08)' }}>
              <button
                onClick={() => setView('list')}
                className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
                  view === 'list'
                    ? 'shadow-sm'
                    : ''
                }`}
                style={view === 'list' ? { background: 'white', color: '#2d1810' } : { color: '#d4a5a5' }}
              >
                报告列表
              </button>
              <button
                onClick={handleSwitchToCreate}
                className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
                  view === 'create'
                    ? 'shadow-sm'
                    : ''
                }`}
                style={view === 'create' ? { background: 'white', color: '#2d1810' } : { color: '#d4a5a5' }}
              >
                生成报告
              </button>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="w-8 h-8 rounded-full flex items-center justify-center transition-colors hover:opacity-70"
            style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}
          >
            <i className="fas fa-times"></i>
          </button>
        </div>

        {/* 错误提示 */}
        {error && (
          <div className="mx-6 mt-4 p-3 rounded-lg flex items-center gap-2" style={{ background: 'rgba(196, 30, 58, 0.08)', border: '1px solid rgba(196, 30, 58, 0.2)', color: '#c41e3a' }}>
            <i className="fas fa-exclamation-circle"></i>
            <span className="text-sm">{error}</span>
            <button
              onClick={() => setError(null)}
              className="ml-auto text-sm underline hover:no-underline"
            >
              关闭
            </button>
          </div>
        )}

        {/* 内容区域 */}
        <div className="flex-1 overflow-hidden" style={{ background: 'linear-gradient(135deg, #fdf8f8 0%, #ffffff 100%)' }}>
          {view === 'list' ? (
            /* 报告列表视图 */
            <div className="h-full flex flex-col p-6">
              {loading && reports.length === 0 ? (
                <div className="flex-1 flex items-center justify-center">
                  <div className="w-10 h-10 border-3 border-t-transparent rounded-full animate-spin" style={{ borderColor: '#c41e3a' }}></div>
                  <span className="ml-4" style={{ color: '#d4a5a5' }}>加载中...</span>
                </div>
              ) : reports.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center">
                  <div className="w-20 h-20 rounded-full flex items-center justify-center mb-4" style={{ background: 'rgba(196, 30, 58, 0.08)' }}>
                    <i className="fas fa-file-alt text-3xl" style={{ color: '#d4a5a5' }}></i>
                  </div>
                  <h3 className="text-lg font-medium mb-2" style={{ color: '#2d1810' }}>暂无考情分析报告</h3>
                  <p className="mb-6" style={{ color: '#d4a5a5' }}>点击下方按钮创建您的第一份AI考情分析报告</p>
                  <button
                    onClick={handleSwitchToCreate}
                    className="px-6 py-3 rounded-lg font-medium transition-all flex items-center gap-2 hover:-translate-y-0.5"
                    style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white', boxShadow: '0 4px 12px rgba(196, 30, 58, 0.3)' }}
                  >
                    <i className="fas fa-plus"></i>
                    生成新报告
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between mb-4">
                    <p className="text-sm" style={{ color: '#d4a5a5' }}>
                      共 {total} 份报告
                      {reports.some(r => r.status === 'generating') && (
                        <span className="ml-2" style={{ color: '#c41e3a' }}>
                          <i className="fas fa-sync fa-spin mr-1"></i>
                          有报告正在生成中...
                        </span>
                      )}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          setRefreshTrigger(prev => prev + 1);
                          fetchReports(page, true);
                        }}
                        disabled={loading}
                        className="px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 disabled:opacity-50"
                        style={{ color: '#c41e3a', background: 'rgba(196, 30, 58, 0.08)' }}
                        title="刷新列表"
                      >
                        <i className={`fas fa-sync-alt ${loading ? 'fa-spin' : ''}`}></i>
                        刷新
                      </button>
                      <button
                        onClick={handleSwitchToCreate}
                        className="px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2 hover:-translate-y-0.5"
                        style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white', boxShadow: '0 4px 12px rgba(196, 30, 58, 0.3)' }}
                      >
                        <i className="fas fa-plus"></i>
                        生成新报告
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 overflow-auto rounded-lg" style={{ maxHeight: '500px', border: '1px solid rgba(196, 30, 58, 0.1)' }}>
                    <table className="w-full text-left">
                      <thead className="sticky top-0" style={{ background: 'linear-gradient(135deg, rgba(253, 248, 248, 0.95) 0%, rgba(245, 237, 237, 0.95) 100%)' }}>
                        <tr>
                          <th className="px-4 py-3 text-sm font-semibold" style={{ color: '#2d1810' }}>报告标题</th>
                          <th className="px-4 py-3 text-sm font-semibold" style={{ color: '#2d1810' }}>类型</th>
                          <th className="px-4 py-3 text-sm font-semibold" style={{ color: '#2d1810' }}>关联考试</th>
                          <th className="px-4 py-3 text-sm font-semibold" style={{ color: '#2d1810' }}>状态</th>
                          <th className="px-4 py-3 text-sm font-semibold" style={{ color: '#2d1810' }}>创建时间</th>
                          <th className="px-4 py-3 text-sm font-semibold text-right" style={{ color: '#2d1810' }}>操作</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: 'rgba(196, 30, 58, 0.05)' }}>
                        {reports.map((report) => (
                          <tr key={report.id} className="hover:bg-red-50 transition-colors">
                            <td className="px-4 py-3">
                              <div className="font-medium max-w-xs truncate" style={{ color: '#2d1810' }} title={report.title}>
                                {report.title}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                                  report.reportType === 'single'
                                    ? 'bg-blue-100 text-blue-700'
                                    : 'bg-purple-100 text-purple-700'
                                }`}
                              >
                                {report.reportType === 'single' ? '纵向分析' : '横向对比'}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap gap-1">
                                {report.exams?.slice(0, 2).map((exam) => (
                                  <span
                                    key={exam.id}
                                    className="inline-flex items-center px-2 py-0.5 rounded text-xs"
                                    style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}
                                  >
                                    {exam.title.length > 6 ? exam.title.substring(0, 6) + '...' : exam.title}
                                  </span>
                                ))}
                                {report.exams && report.exams.length > 2 && (
                                  <span className="text-xs" style={{ color: '#d4a5a5' }}>+{report.exams.length - 2}</span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium border ${getStatusStyle(
                                  report.status
                                )}`}
                              >
                                {report.status === 'generating' && (
                                  <div className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
                                )}
                                {getStatusText(report.status)}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-sm" style={{ color: '#5a3a3a' }}>
                              {formatDate(report.createdAt)}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  onClick={() => handleViewDetail(report)}
                                  disabled={report.status !== 'completed'}
                                  className={`p-1.5 rounded transition-colors ${
                                    report.status === 'completed'
                                      ? 'hover:bg-red-50'
                                      : 'cursor-not-allowed'
                                  }`}
                                  style={report.status === 'completed' ? { color: '#c41e3a' } : { color: '#d4a5a5' }}
                                  title="查看详情"
                                >
                                  <i className="fas fa-eye"></i>
                                </button>
                                <DownloadButton
                                  reportId={report.id}
                                  reportTitle={report.title}
                                  reportStatus={report.status}
                                  size="sm"
                                  variant="ghost"
                                />
                                <button
                                  onClick={() => handleDelete(report.id)}
                                  disabled={isDeleting === report.id}
                                  className="p-1.5 rounded transition-colors hover:bg-red-50"
                                  style={{ color: '#ef4444' }}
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
                    <div className="flex items-center justify-between mt-4 pt-4" style={{ borderTop: '1px solid rgba(196, 30, 58, 0.1)' }}>
                      <div className="text-sm" style={{ color: '#d4a5a5' }}>
                        第 {page} / {totalPages} 页
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                          disabled={page === 1}
                          className="px-3 py-1.5 rounded text-sm transition-colors disabled:opacity-50"
                          style={{ border: '1px solid rgba(196, 30, 58, 0.2)', color: page === 1 ? '#d4a5a5' : '#c41e3a' }}
                        >
                          <i className="fas fa-chevron-left"></i>
                        </button>
                        {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                          const pageNum = i + 1;
                          return (
                            <button
                              key={pageNum}
                              onClick={() => setPage(pageNum)}
                              className={`w-8 h-8 rounded text-sm font-medium transition-colors ${
                                page === pageNum
                                  ? ''
                                  : 'hover:bg-red-50'
                              }`}
                              style={page === pageNum 
                                ? { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white' }
                                : { border: '1px solid rgba(196, 30, 58, 0.2)', color: '#2d1810' }
                              }
                            >
                              {pageNum}
                            </button>
                          );
                        })}
                        <button
                          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                          disabled={page === totalPages}
                          className="px-3 py-1.5 rounded text-sm transition-colors disabled:opacity-50"
                          style={{ border: '1px solid rgba(196, 30, 58, 0.2)', color: page === totalPages ? '#d4a5a5' : '#c41e3a' }}
                        >
                          <i className="fas fa-chevron-right"></i>
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            /* 创建报告视图 */
            <div className="h-full flex flex-col p-6 overflow-y-auto">
              {/* 报告类型选择 */}
              <div className="mb-6">
                <label className="block text-sm font-medium mb-3" style={{ color: '#2d1810' }}>报告类型</label>
                <div className="flex gap-4">
                  <button
                    onClick={() => {
                      setReportType('single');
                      setSelectedExams([]);
                    }}
                    className={`flex-1 p-4 rounded-lg border-2 transition-all ${
                      reportType === 'single'
                        ? ''
                        : 'hover:border-gray-300'
                    }`}
                    style={reportType === 'single' 
                      ? { borderColor: '#c41e3a', background: 'rgba(196, 30, 58, 0.05)' }
                      : { borderColor: 'rgba(196, 30, 58, 0.2)' }
                    }
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                        reportType === 'single' ? '' : ''
                      }`}
                      style={{ borderColor: reportType === 'single' ? '#c41e3a' : 'rgba(196, 30, 58, 0.3)' }}
                      >
                        {reportType === 'single' && <div className="w-2.5 h-2.5 rounded-full" style={{ background: '#c41e3a' }}></div>}
                      </div>
                      <div className="text-left">
                        <div className="font-medium" style={{ color: '#2d1810' }}>单门考试纵向分析</div>
                        <div className="text-xs mt-0.5" style={{ color: '#d4a5a5' }}>针对一门考试的深度分析</div>
                      </div>
                    </div>
                  </button>
                  <button
                    onClick={() => {
                      setReportType('multiple');
                      setSelectedExams([]);
                    }}
                    className={`flex-1 p-4 rounded-lg border-2 transition-all ${
                      reportType === 'multiple'
                        ? ''
                        : 'hover:border-gray-300'
                    }`}
                    style={reportType === 'multiple' 
                      ? { borderColor: '#c41e3a', background: 'rgba(196, 30, 58, 0.05)' }
                      : { borderColor: 'rgba(196, 30, 58, 0.2)' }
                    }
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center`}
                        style={{ borderColor: reportType === 'multiple' ? '#c41e3a' : 'rgba(196, 30, 58, 0.3)' }}
                      >
                        {reportType === 'multiple' && <div className="w-2.5 h-2.5 rounded-full" style={{ background: '#c41e3a' }}></div>}
                      </div>
                      <div className="text-left">
                        <div className="font-medium" style={{ color: '#2d1810' }}>多门考试横向对比</div>
                        <div className="text-xs mt-0.5" style={{ color: '#d4a5a5' }}>对比多门考试的综合分析</div>
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              {/* 考试列表 */}
              <div className="mb-6">
                <div className="flex items-center justify-between mb-3">
                  <label className="block text-sm font-medium" style={{ color: '#2d1810' }}>
                    选择考试
                    <span className="font-normal ml-2" style={{ color: '#d4a5a5' }}>(已选择 {selectedExams.length} 门)</span>
                  </label>
                  {reportType === 'multiple' && exams.length > 0 && (
                    <button
                      onClick={() => {
                        if (selectedExams.length === exams.length) {
                          setSelectedExams([]);
                        } else {
                          setSelectedExams(exams.map((e) => e.id));
                        }
                      }}
                      className="text-sm font-medium transition-colors hover:opacity-80"
                      style={{ color: '#c41e3a' }}
                    >
                      {selectedExams.length === exams.length ? '取消全选' : '全选'}
                    </button>
                  )}
                </div>

                {loading ? (
                  <div className="flex items-center justify-center py-12">
                    <div className="w-8 h-8 border-2 border-t-transparent rounded-full animate-spin" style={{ borderColor: '#c41e3a' }}></div>
                    <span className="ml-3" style={{ color: '#d4a5a5' }}>加载中...</span>
                  </div>
                ) : exams.length === 0 ? (
                  <div className="text-center py-12 rounded-lg" style={{ background: 'rgba(196, 30, 58, 0.03)' }}>
                    <i className="fas fa-inbox text-4xl mb-3" style={{ color: '#d4a5a5' }}></i>
                    <p style={{ color: '#d4a5a5' }}>暂无可用的考试</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-80 overflow-y-auto p-1">
                    {exams.map((exam) => (
                      <div
                        key={exam.id}
                        onClick={() => handleExamSelect(exam.id)}
                        className={`p-4 rounded-lg border-2 cursor-pointer transition-all ${
                          selectedExams.includes(exam.id)
                            ? ''
                            : 'hover:border-gray-300'
                        }`}
                        style={selectedExams.includes(exam.id) 
                          ? { borderColor: '#c41e3a', background: 'rgba(196, 30, 58, 0.05)' }
                          : { borderColor: 'rgba(196, 30, 58, 0.2)' }
                        }
                      >
                        <div className="flex items-start gap-3">
                          <div className={`mt-0.5 w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0`}
                            style={selectedExams.includes(exam.id) 
                              ? { borderColor: '#c41e3a', background: '#c41e3a' }
                              : { borderColor: 'rgba(196, 30, 58, 0.3)' }
                            }
                          >
                            {selectedExams.includes(exam.id) && (
                              <i className="fas fa-check text-white text-xs"></i>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="font-medium truncate" style={{ color: '#2d1810' }}>{exam.title}</div>
                            <div className="flex flex-wrap gap-3 mt-2 text-xs" style={{ color: '#d4a5a5' }}>
                              <span><i className="far fa-question-circle mr-1" style={{ color: '#c41e3a' }}></i>{exam.totalQuestions}题</span>
                              <span><i className="fas fa-check-circle mr-1" style={{ color: '#c41e3a' }}></i>及格线{exam.passingScore}分</span>
                              <span><i className="far fa-clock mr-1" style={{ color: '#c41e3a' }}></i>{exam.durationMinutes}分钟</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 提示信息 */}
              <div className="p-4 rounded-lg mb-6" style={{ background: 'rgba(196, 30, 58, 0.05)', border: '1px solid rgba(196, 30, 58, 0.1)' }}>
                <div className="flex items-start gap-3">
                  <i className="fas fa-info-circle mt-0.5" style={{ color: '#c41e3a' }}></i>
                  <div className="text-sm" style={{ color: '#5a3a3a' }}>
                    <p className="font-medium mb-1" style={{ color: '#2d1810' }}>报告生成说明：</p>
                    {reportType === 'single' ? (
                      <ul className="space-y-1">
                        <li>• 单门考试纵向分析包含：学员通过情况、分部门统计、错题分布、薄弱知识点分析等</li>
                        <li>• 报告生成时间约为30-60秒，请耐心等待</li>
                      </ul>
                    ) : (
                      <ul className="space-y-1">
                        <li>• 多门考试横向对比包含：学员表现排名、考试数据对比、错题分布、考试难度分析等</li>
                        <li>• 报告生成时间约为60-120秒，请耐心等待</li>
                      </ul>
                    )}
                  </div>
                </div>
              </div>

              {/* 底部按钮 */}
              <div className="flex justify-end gap-3 pt-4" style={{ borderTop: '1px solid rgba(196, 30, 58, 0.1)' }}>
                <button
                  onClick={() => setView('list')}
                  disabled={creating}
                  className="px-5 py-2.5 rounded-lg font-medium transition-colors hover:-translate-y-0.5"
                  style={{ border: '1px solid rgba(196, 30, 58, 0.2)', color: '#2d1810', background: 'white' }}
                >
                  取消
                </button>
                <button
                  onClick={handleCreateReport}
                  disabled={creating || selectedExams.length === 0}
                  className="px-5 py-2.5 rounded-lg font-medium transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed"
                  style={creating || selectedExams.length === 0
                    ? { background: '#e5e7eb', color: '#9ca3af' }
                    : { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white', boxShadow: '0 4px 12px rgba(196, 30, 58, 0.3)' }
                  }
                >
                  {creating ? (
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      <span>生成中...</span>
                    </div>
                  ) : (
                    '生成报告'
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 报告详情弹窗 */}
      {isDetailModalOpen && selectedReport && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-[60]">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl mx-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between p-5 border-b border-gray-100">
              <div>
                <h3 className="text-lg font-bold text-gray-800">{selectedReport.title}</h3>
                <div className="flex items-center gap-3 mt-1 text-sm text-gray-500">
                  <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                    selectedReport.reportType === 'single' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'
                  }`}>
                    {selectedReport.reportType === 'single' ? '纵向分析' : '横向对比'}
                  </span>
                  <span>AI响应: {formatDuration(selectedReport.aiResponseTime)}</span>
                  <span>生成时间: {formatDate(selectedReport.generatedAt)}</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <DownloadButton
                  reportId={selectedReport.id}
                  reportTitle={selectedReport.title}
                  reportStatus={selectedReport.status}
                  size="md"
                  variant="primary"
                />
                <button
                  onClick={() => setIsDetailModalOpen(false)}
                  className="w-7 h-7 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-500 transition-colors"
                >
                  <i className="fas fa-times"></i>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 bg-gray-50">
              {!reportDetail ? (
                <div className="flex items-center justify-center py-16">
                  <div className="w-8 h-8 border-3 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                  <span className="ml-3 text-gray-500">加载报告内容...</span>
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

export default ExamAnalysisReportManager;
