import React, { useState, useEffect } from 'react';
import { examAnalysisReportApi, examApi } from '../../services/apiService';

interface Exam {
  id: string;
  title: string;
  totalQuestions: number;
  passingScore: number;
  durationMinutes: number;
  deadline: string;
  createdAt: string;
}

interface ExamAnalysisReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const ExamAnalysisReportModal: React.FC<ExamAnalysisReportModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [exams, setExams] = useState<Exam[]>([]);
  const [selectedExams, setSelectedExams] = useState<string[]>([]);
  const [reportType, setReportType] = useState<'single' | 'multiple'>('single');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 获取可用考试列表
  useEffect(() => {
    if (isOpen) {
      fetchAvailableExams();
    }
  }, [isOpen]);

  // 当报告类型切换为单门时，清空已选考试
  useEffect(() => {
    if (reportType === 'single') {
      setSelectedExams([]);
    }
  }, [reportType]);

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

  const handleExamSelect = (examId: string) => {
    if (reportType === 'single') {
      // 单门分析只能选一个
      setSelectedExams([examId]);
    } else {
      // 多门分析可以多选
      setSelectedExams((prev) => {
        if (prev.includes(examId)) {
          return prev.filter((id) => id !== examId);
        }
        return [...prev, examId];
      });
    }
  };

  const handleSelectAll = () => {
    if (selectedExams.length === exams.length) {
      setSelectedExams([]);
    } else {
      setSelectedExams(exams.map((e) => e.id));
    }
  };

  const handleSubmit = async () => {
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

    setSubmitting(true);
    setError(null);

    try {
      await examAnalysisReportApi.createReport({
        examIds: selectedExams,
        reportType,
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || '创建报告失败');
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 animate-fade-in">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl mx-4 max-h-[90vh] flex flex-col">
        {/* 头部 */}
        <div className="flex items-center justify-between p-6 border-b border-gray-100">
          <div>
            <h2 className="text-xl font-bold text-gray-800">AI生成考情分析报告</h2>
            <p className="text-sm text-gray-500 mt-1">选择考试生成AI考情分析报告</p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-500 transition-colors"
          >
            <i className="fas fa-times"></i>
          </button>
        </div>

        {/* 内容区域 */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* 报告类型选择 */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-3">报告类型</label>
            <div className="flex gap-4">
              <button
                onClick={() => setReportType('single')}
                className={`flex-1 p-4 rounded-lg border-2 transition-all ${
                  reportType === 'single'
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                      reportType === 'single' ? 'border-blue-500' : 'border-gray-300'
                    }`}
                  >
                    {reportType === 'single' && <div className="w-2.5 h-2.5 rounded-full bg-blue-500"></div>}
                  </div>
                  <div className="text-left">
                    <div className="font-medium text-gray-800">单门考试纵向分析</div>
                    <div className="text-xs text-gray-500 mt-0.5">针对一门考试的深度分析</div>
                  </div>
                </div>
              </button>
              <button
                onClick={() => setReportType('multiple')}
                className={`flex-1 p-4 rounded-lg border-2 transition-all ${
                  reportType === 'multiple'
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                      reportType === 'multiple' ? 'border-blue-500' : 'border-gray-300'
                    }`}
                  >
                    {reportType === 'multiple' && <div className="w-2.5 h-2.5 rounded-full bg-blue-500"></div>}
                  </div>
                  <div className="text-left">
                    <div className="font-medium text-gray-800">多门考试横向对比</div>
                    <div className="text-xs text-gray-500 mt-0.5">对比多门考试的综合分析</div>
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* 错误提示 */}
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-red-600">
              <i className="fas fa-exclamation-circle"></i>
              <span className="text-sm">{error}</span>
            </div>
          )}

          {/* 考试列表 */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <label className="block text-sm font-medium text-gray-700">
                选择考试
                <span className="text-gray-400 font-normal ml-2">
                  (已选择 {selectedExams.length} 门)
                </span>
              </label>
              {reportType === 'multiple' && exams.length > 0 && (
                <button
                  onClick={handleSelectAll}
                  className="text-sm text-blue-600 hover:text-blue-700 font-medium"
                >
                  {selectedExams.length === exams.length ? '取消全选' : '全选'}
                </button>
              )}
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-12">
                <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                <span className="ml-3 text-gray-500">加载中...</span>
              </div>
            ) : exams.length === 0 ? (
              <div className="text-center py-12 bg-gray-50 rounded-lg">
                <i className="fas fa-inbox text-4xl text-gray-300 mb-3"></i>
                <p className="text-gray-500">暂无可用的考试</p>
              </div>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {exams.map((exam) => (
                  <div
                    key={exam.id}
                    onClick={() => handleExamSelect(exam.id)}
                    className={`p-4 rounded-lg border-2 cursor-pointer transition-all ${
                      selectedExams.includes(exam.id)
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`mt-0.5 w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 ${
                          selectedExams.includes(exam.id)
                            ? 'border-blue-500 bg-blue-500'
                            : 'border-gray-300'
                        }`}
                      >
                        {selectedExams.includes(exam.id) && (
                          <i className="fas fa-check text-white text-xs"></i>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-gray-800 truncate">{exam.title}</div>
                        <div className="flex flex-wrap gap-3 mt-2 text-xs text-gray-500">
                          <span>
                            <i className="far fa-question-circle mr-1"></i>
                            {exam.totalQuestions}题
                          </span>
                          <span>
                            <i className="fas fa-check-circle mr-1"></i>
                            及格线{exam.passingScore}分
                          </span>
                          <span>
                            <i className="far fa-clock mr-1"></i>
                            {exam.durationMinutes}分钟
                          </span>
                          <span>
                            <i className="far fa-calendar-alt mr-1"></i>
                            创建于{formatDate(exam.createdAt)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 提示信息 */}
          <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
            <div className="flex items-start gap-3">
              <i className="fas fa-info-circle text-blue-500 mt-0.5"></i>
              <div className="text-sm text-blue-700">
                <p className="font-medium mb-1">报告生成说明：</p>
                {reportType === 'single' ? (
                  <ul className="space-y-1 text-blue-600">
                    <li>• 单门考试纵向分析包含：学员通过情况、分部门统计、错题分布、薄弱知识点分析等</li>
                    <li>• 报告生成时间约为30-60秒，请耐心等待</li>
                  </ul>
                ) : (
                  <ul className="space-y-1 text-blue-600">
                    <li>• 多门考试横向对比包含：学员表现排名、考试数据对比、错题分布、考试难度分析等</li>
                    <li>• 报告生成时间约为60-120秒，请耐心等待</li>
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 底部按钮 */}
        <div className="flex justify-end gap-3 p-6 border-t border-gray-100">
          <button
            onClick={onClose}
            disabled={submitting}
            className="px-5 py-2.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors font-medium"
          >
            取消
          </button>
          <button
            onClick={handleSubmit}
            disabled={submitting || selectedExams.length === 0}
            className={`px-5 py-2.5 rounded-lg font-medium transition-all ${
              submitting || selectedExams.length === 0
                ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                : 'bg-blue-500 hover:bg-blue-600 text-white shadow-md hover:shadow-lg'
            }`}
          >
            {submitting ? (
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
    </div>
  );
};

export default ExamAnalysisReportModal;
