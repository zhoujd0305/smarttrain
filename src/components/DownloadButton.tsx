import React, { useState, useCallback, useRef, useEffect } from 'react';
import { downloadReport, fetchReportContent, DownloadFormat, DownloadStatus } from '../utils/reportDownload';
import LoadingOverlay from './LoadingOverlay';

interface DownloadButtonProps {
  reportId: string;
  reportTitle: string;
  reportStatus: 'generating' | 'completed' | 'failed';
  disabled?: boolean;
  onDownloadStart?: () => void;
  onDownloadComplete?: (success: boolean, filename?: string) => void;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'default' | 'primary' | 'ghost';
}

interface DownloadState {
  status: DownloadStatus;
  progress: number;
  message: string;
  isOpen: boolean;
  showOverlay: boolean;
}

const DownloadButton: React.FC<DownloadButtonProps> = ({
  reportId,
  reportTitle,
  reportStatus,
  disabled = false,
  onDownloadStart,
  onDownloadComplete,
  size = 'md',
  variant = 'default',
}) => {
  const [state, setState] = useState<DownloadState>({
    status: 'idle',
    progress: 0,
    message: '',
    isOpen: false,
    showOverlay: false,
  });
  
  const dropdownRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // 点击外部关闭下拉菜单
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(event.target as Node)
      ) {
        setState(prev => ({ ...prev, isOpen: false }));
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 自动隐藏成功/错误消息
  useEffect(() => {
    if (state.status === 'success' || state.status === 'error') {
      const timer = setTimeout(() => {
        setState(prev => ({ ...prev, status: 'idle', message: '' }));
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [state.status]);

  const handleStatusChange = useCallback((status: DownloadStatus, message?: string) => {
    setState(prev => ({
      ...prev,
      status,
      message: message || '',
    }));
  }, []);

  const handleProgress = useCallback((progress: number) => {
    setState(prev => ({ ...prev, progress }));
  }, []);

  const handleDownload = useCallback(async (format: DownloadFormat) => {
    if (reportStatus !== 'completed') {
      handleStatusChange('error', '报告尚未生成完成，无法下载');
      return;
    }

    if (state.status === 'loading') {
      return;
    }

    // PDF 格式显示全屏遮罩
    const isPDF = format === 'pdf';
    
    setState(prev => ({ 
      ...prev, 
      isOpen: false, 
      progress: 0,
      showOverlay: isPDF,
      status: 'loading',
    }));
    onDownloadStart?.();

    let reportContent: string | undefined;
    
    // PDF 格式需要先获取报告内容
    if (isPDF) {
      try {
        handleStatusChange('loading', '正在获取报告内容...');
        reportContent = await fetchReportContent(reportId);
      } catch (error) {
        handleStatusChange('error', '获取报告内容失败');
        setState(prev => ({ ...prev, showOverlay: false }));
        onDownloadComplete?.(false);
        return;
      }
    }

    // 根据格式显示不同的加载提示
    const loadingMessage = isPDF 
      ? '正在生成PDF，请稍候...' 
      : '正在下载文件...';
    handleStatusChange('loading', loadingMessage);

    const result = await downloadReport({
      reportId,
      reportTitle,
      format,
      reportContent,
      onProgress: handleProgress,
      onStatusChange: handleStatusChange,
    });

    // 隐藏遮罩
    setState(prev => ({ ...prev, showOverlay: false }));
    onDownloadComplete?.(result.success, result.filename);
  }, [reportId, reportTitle, reportStatus, state.status, onDownloadStart, onDownloadComplete]);

  const toggleDropdown = useCallback(() => {
    if (disabled || reportStatus !== 'completed' || state.status === 'loading') {
      return;
    }
    setState(prev => ({ ...prev, isOpen: !prev.isOpen }));
  }, [disabled, reportStatus, state.status]);

  // 尺寸样式
  const sizeClasses = {
    sm: 'p-1.5 text-xs',
    md: 'p-1.5 text-sm',
    lg: 'p-2 text-base',
  };

  // 变体样式
  const variantClasses = {
    default: {
      idle: 'text-green-600 hover:bg-green-50',
      loading: 'text-green-400 cursor-wait',
      success: 'text-green-600',
      error: 'text-red-600 hover:bg-red-50',
    },
    primary: {
      idle: 'bg-green-600 text-white hover:bg-green-700',
      loading: 'bg-green-400 text-white cursor-wait',
      success: 'bg-green-600 text-white',
      error: 'bg-red-600 text-white hover:bg-red-700',
    },
    ghost: {
      idle: 'text-gray-600 hover:bg-gray-100',
      loading: 'text-gray-400 cursor-wait',
      success: 'text-green-600',
      error: 'text-red-600 hover:bg-red-50',
    },
  };

  const isDisabled = disabled || reportStatus !== 'completed' || state.status === 'loading';
  const currentVariant = variantClasses[variant][state.status];

  return (
    <>
      {/* 全屏加载遮罩 - 仅在PDF生成时显示 */}
      <LoadingOverlay
        isVisible={state.showOverlay}
        progress={state.progress}
        message="正在生成 PDF 文件"
        subMessage={`报告: ${reportTitle}`}
      />

      <div className="relative inline-block">
        {/* 主按钮 */}
        <button
          ref={buttonRef}
          onClick={toggleDropdown}
          disabled={isDisabled}
          className={`
            ${sizeClasses[size]}
            ${currentVariant}
            rounded-lg transition-all duration-200 flex items-center gap-1.5
            disabled:opacity-50 disabled:cursor-not-allowed
            focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2
          `}
          title="下载报告"
        >
          {state.status === 'loading' ? (
            <>
              <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
              <span className="hidden sm:inline">
                {state.progress > 0 ? `生成中 ${state.progress}%` : '准备中...'}
              </span>
            </>
          ) : state.status === 'success' ? (
            <>
              <i className="fas fa-check" />
              <span className="hidden sm:inline">完成</span>
            </>
          ) : state.status === 'error' ? (
            <>
              <i className="fas fa-exclamation-circle" />
              <span className="hidden sm:inline">失败</span>
            </>
          ) : (
            <>
              <i className="fas fa-download" />
              <span className="hidden sm:inline">下载</span>
              <i className="fas fa-chevron-down text-xs ml-1" />
            </>
          )}
        </button>

        {/* 下拉菜单 */}
        {state.isOpen && reportStatus === 'completed' && (
          <div
            ref={dropdownRef}
            className="absolute right-0 top-full mt-1 w-36 bg-white rounded-lg shadow-lg border border-gray-200 z-50 overflow-hidden animate-fade-in"
          >
            <button
              onClick={() => handleDownload('md')}
              className="w-full px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-gray-50 first:rounded-t-lg flex items-center gap-2 transition-colors"
            >
              <i className="fas fa-file-alt text-gray-400" />
              <span>Markdown</span>
            </button>
            <button
              onClick={() => handleDownload('pdf')}
              className="w-full px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-gray-50 last:rounded-b-lg flex items-center gap-2 transition-colors"
            >
              <i className="fas fa-file-pdf text-red-400" />
              <span>PDF</span>
            </button>
          </div>
        )}

        {/* 进度条 - 仅在加载时显示 */}
        {state.status === 'loading' && state.progress > 0 && !state.showOverlay && (
          <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-gray-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-green-500 transition-all duration-300"
              style={{ width: `${state.progress}%` }}
            />
          </div>
        )}

        {/* 状态提示消息 */}
        {state.message && !state.showOverlay && (
          <div
            className={`
              absolute top-full left-1/2 -translate-x-1/2 mt-2 px-3 py-1.5 rounded-lg text-xs whitespace-nowrap
              shadow-lg z-50 animate-fade-in
              ${state.status === 'success' ? 'bg-green-100 text-green-700 border border-green-200' : ''}
              ${state.status === 'error' ? 'bg-red-100 text-red-700 border border-red-200' : ''}
            `}
          >
            <div className="flex items-center gap-1.5">
              {state.status === 'success' && <i className="fas fa-check-circle" />}
              {state.status === 'error' && <i className="fas fa-exclamation-circle" />}
              <span>{state.message}</span>
            </div>
            {/* 小三角 */}
            <div
              className={`
                absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 rotate-45
                ${state.status === 'success' ? 'bg-green-100 border-l border-t border-green-200' : ''}
                ${state.status === 'error' ? 'bg-red-100 border-l border-t border-red-200' : ''}
              `}
            />
          </div>
        )}
      </div>
    </>
  );
};

export default DownloadButton;
