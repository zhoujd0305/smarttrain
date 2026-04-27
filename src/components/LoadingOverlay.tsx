import React from 'react';

interface LoadingOverlayProps {
  isVisible: boolean;
  progress?: number;
  message?: string;
  subMessage?: string;
}

const LoadingOverlay: React.FC<LoadingOverlayProps> = ({
  isVisible,
  progress = 0,
  message = '正在处理...',
  subMessage = '请稍候，正在生成PDF文件',
}) => {
  if (!isVisible) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-[9999] animate-fade-in">
      <div className="bg-white rounded-xl shadow-2xl p-8 max-w-md w-full mx-4">
        {/* 动画图标 */}
        <div className="flex justify-center mb-6">
          <div className="relative">
            {/* 外圈旋转 */}
            <div className="w-16 h-16 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin"></div>
            {/* 内圈反向旋转 */}
            <div className="absolute inset-2 border-3 border-green-200 border-b-green-600 rounded-full animate-spin" style={{ animationDirection: 'reverse', animationDuration: '1.5s' }}></div>
            {/* 中心图标 */}
            <div className="absolute inset-0 flex items-center justify-center">
              <i className="fas fa-file-pdf text-2xl text-red-500"></i>
            </div>
          </div>
        </div>

        {/* 主标题 */}
        <h3 className="text-lg font-semibold text-gray-800 text-center mb-2">
          {message}
        </h3>

        {/* 副标题 */}
        <p className="text-sm text-gray-500 text-center mb-6">
          {subMessage}
        </p>

        {/* 进度条 */}
        <div className="relative">
          {/* 进度条背景 */}
          <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
            {/* 进度条填充 */}
            <div
              className="h-full bg-gradient-to-r from-blue-500 to-blue-600 rounded-full transition-all duration-300 ease-out"
              style={{ width: `${progress}%` }}
            ></div>
          </div>

          {/* 进度百分比 */}
          <div className="flex justify-between mt-2 text-xs text-gray-500">
            <span>处理中...</span>
            <span className="font-medium text-blue-600">{progress}%</span>
          </div>
        </div>

        {/* 提示信息 */}
        <div className="mt-6 p-3 bg-blue-50 rounded-lg">
          <div className="flex items-start gap-2">
            <i className="fas fa-info-circle text-blue-500 mt-0.5 text-xs"></i>
            <p className="text-xs text-blue-700">
              生成大型PDF可能需要一些时间，请耐心等待，不要关闭页面
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoadingOverlay;
