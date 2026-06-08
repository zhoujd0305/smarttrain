import React, { useState, useEffect } from 'react';
import { siteAnalysisReportApi } from '../../services/apiService';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';

interface SiteAnalysisReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const SiteAnalysisReportModal: React.FC<SiteAnalysisReportModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [reportType, setReportType] = useState<'weekly' | 'monthly' | 'quarterly'>('weekly');
  const [startDate, setStartDate] = useState<Date | null>(null);
  const [endDate, setEndDate] = useState<Date | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 设置预设日期范围
  const setPresetDateRange = (type: 'weekly' | 'monthly' | 'quarterly') => {
    const end = new Date();
    const start = new Date();

    switch (type) {
      case 'weekly':
        start.setDate(end.getDate() - 7);
        break;
      case 'monthly':
        start.setMonth(end.getMonth() - 1);
        break;
      case 'quarterly':
        start.setMonth(end.getMonth() - 3);
        break;
    }

    setStartDate(start);
    setEndDate(end);
  };

  // 初始化时设置默认日期范围
  useEffect(() => {
    if (isOpen) {
      setPresetDateRange('weekly');
      setError(null);
    }
  }, [isOpen]);

  // 当报告类型改变时更新日期范围
  useEffect(() => {
    setPresetDateRange(reportType);
  }, [reportType]);

  const handleCreateReport = async () => {
    if (!startDate || !endDate) {
      setError('请选择开始和结束日期');
      return;
    }

    setCreating(true);
    setError(null);

    try {
      await siteAnalysisReportApi.createReport({
        reportType,
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || '创建报告失败');
    } finally {
      setCreating(false);
    }
  };

  const handleClose = () => {
    setError(null);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 animate-fade-in">
      <div className="bg-[#fdf8f8] rounded-2xl w-full max-w-2xl mx-4 max-h-[90vh] flex flex-col">
        {/* 头部 */}
        <div className="flex items-center justify-between p-6 border-b border-[rgba(196,30,58,0.1)]">
          <h2 className="text-xl font-bold text-[#2d1810]">生成全站培训效果分析报告</h2>
          <button
            onClick={handleClose}
            className="w-8 h-8 rounded-full bg-[rgba(196,30,58,0.08)] hover:bg-[rgba(196,30,58,0.15)] flex items-center justify-center text-[#8b6b6b] transition-all hover:-translate-y-0.5"
          >
            <i className="fas fa-times"></i>
          </button>
        </div>

        {/* 错误提示 */}
        {error && (
          <div className="mx-6 mt-4 p-3 bg-[rgba(196,30,58,0.08)] border border-[rgba(196,30,58,0.2)] rounded-xl flex items-center gap-2 text-[#c41e3a]">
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
        <div className="flex-1 overflow-y-auto p-6">
          {/* 报告类型选择 */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-[#5c4033] mb-3">报告类型</label>
            <div className="flex gap-4">
              <button
                onClick={() => setReportType('weekly')}
                className={`flex-1 p-4 rounded-xl border-2 transition-all hover:-translate-y-0.5 ${
                  reportType === 'weekly'
                    ? 'border-[#c41e3a] bg-[rgba(196,30,58,0.08)]'
                    : 'border-[rgba(196,30,58,0.15)] hover:border-[rgba(196,30,58,0.3)] bg-white'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                    reportType === 'weekly' ? 'border-[#c41e3a]' : 'border-[rgba(196,30,58,0.3)]'
                  }`}>
                    {reportType === 'weekly' && <div className="w-2.5 h-2.5 rounded-full bg-[#c41e3a]"></div>}
                  </div>
                  <div className="text-left">
                    <div className="font-medium text-[#2d1810]">周报</div>
                    <div className="text-xs text-[#8b6b6b] mt-0.5">分析最近7天的数据</div>
                  </div>
                </div>
              </button>
              <button
                onClick={() => setReportType('monthly')}
                className={`flex-1 p-4 rounded-xl border-2 transition-all hover:-translate-y-0.5 ${
                  reportType === 'monthly'
                    ? 'border-[#c41e3a] bg-[rgba(196,30,58,0.08)]'
                    : 'border-[rgba(196,30,58,0.15)] hover:border-[rgba(196,30,58,0.3)] bg-white'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                    reportType === 'monthly' ? 'border-[#c41e3a]' : 'border-[rgba(196,30,58,0.3)]'
                  }`}>
                    {reportType === 'monthly' && <div className="w-2.5 h-2.5 rounded-full bg-[#c41e3a]"></div>}
                  </div>
                  <div className="text-left">
                    <div className="font-medium text-[#2d1810]">月报</div>
                    <div className="text-xs text-[#8b6b6b] mt-0.5">分析最近30天的数据</div>
                  </div>
                </div>
              </button>
              <button
                onClick={() => setReportType('quarterly')}
                className={`flex-1 p-4 rounded-xl border-2 transition-all hover:-translate-y-0.5 ${
                  reportType === 'quarterly'
                    ? 'border-[#c41e3a] bg-[rgba(196,30,58,0.08)]'
                    : 'border-[rgba(196,30,58,0.15)] hover:border-[rgba(196,30,58,0.3)] bg-white'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                    reportType === 'quarterly' ? 'border-[#c41e3a]' : 'border-[rgba(196,30,58,0.3)]'
                  }`}>
                    {reportType === 'quarterly' && <div className="w-2.5 h-2.5 rounded-full bg-[#c41e3a]"></div>}
                  </div>
                  <div className="text-left">
                    <div className="font-medium text-[#2d1810]">季报</div>
                    <div className="text-xs text-[#8b6b6b] mt-0.5">分析最近90天的数据</div>
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* 日期选择 */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-[#5c4033] mb-3">时间范围</label>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#8b6b6b] mb-1.5">开始日期</label>
                <DatePicker
                  value={startDate}
                  onChange={setStartDate}
                  slotProps={{
                    textField: {
                      fullWidth: true,
                      size: 'small',
                      className: 'bg-white',
                    },
                  }}
                />
              </div>
              <div>
                <label className="block text-xs text-[#8b6b6b] mb-1.5">结束日期</label>
                <DatePicker
                  value={endDate}
                  onChange={setEndDate}
                  slotProps={{
                    textField: {
                      fullWidth: true,
                      size: 'small',
                      className: 'bg-white',
                    },
                  }}
                />
              </div>
            </div>
          </div>

          {/* 提示信息 */}
          <div className="p-4 bg-[rgba(196,30,58,0.06)] border border-[rgba(196,30,58,0.15)] rounded-xl">
            <div className="flex items-start gap-3">
              <i className="fas fa-info-circle text-[#c41e3a] mt-0.5"></i>
              <div className="text-sm text-[#5c4033]">
                <p className="font-medium mb-1">报告生成说明：</p>
                <ul className="space-y-1 text-[#8b6b6b]">
                  <li>• 全站培训效果报告包含：培训覆盖率、学习完成度、考试达标情况、部门效能对比、培训风险预警等</li>
                  <li>• 报告生成时间约为30-60秒，请耐心等待</li>
                  <li>• 生成的报告支持 Markdown 格式查看与下载</li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* 底部按钮 */}
        <div className="flex justify-end gap-3 p-6 border-t border-[rgba(196,30,58,0.1)]">
          <button
            onClick={handleClose}
            disabled={creating}
            className="px-6 py-2.5 rounded-full border border-[rgba(196,30,58,0.3)] text-[#5c4033] hover:bg-[rgba(196,30,58,0.08)] transition-all hover:-translate-y-0.5 font-medium"
          >
            取消
          </button>
          <button
            onClick={handleCreateReport}
            disabled={creating || !startDate || !endDate}
            className={`px-6 py-2.5 rounded-full font-medium transition-all hover:-translate-y-0.5 ${
              creating || !startDate || !endDate
                ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                : 'bg-gradient-to-r from-[#c41e3a] to-[#e85d75] hover:from-[#a01830] hover:to-[#d44d65] text-white'
            }`}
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
    </div>
  );
};

export default SiteAnalysisReportModal;
