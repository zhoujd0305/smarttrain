import React from 'react';

interface KsFixReportProps {
  report: {
    courseFix: { successCount: number; failCount: number };
    fileReupload: { successCount: number; failCount: number };
    oldDocDelete: { successCount: number; failCount: number };
    failedItems: any[];
  };
  onRecheck: () => void;
}

const KsFixReport: React.FC<KsFixReportProps> = ({ report, onRecheck }) => {
  const hasFailures = report.courseFix.failCount > 0 || report.fileReupload.failCount > 0 || report.failedItems.length > 0;

  return (
    <div>
      {/* 修复结果汇总 */}
      <div className={`p-4 rounded-lg border mb-4 ${hasFailures ? '' : ''}`}
        style={{
          backgroundColor: hasFailures ? '#fffbeb' : '#f0fdf4',
          borderColor: hasFailures ? '#fde68a' : '#86efac'
        }}
      >
        <div className="flex items-center gap-2 mb-3">
          {hasFailures ? (
            <>
              <i className="fas fa-exclamation-circle text-yellow-500"></i>
              <span className="font-semibold" style={{ color: '#92400e' }}>修复完成，部分项未成功</span>
            </>
          ) : (
            <>
              <i className="fas fa-check-circle text-green-500"></i>
              <span className="font-semibold text-green-700">修复完成</span>
            </>
          )}
        </div>

        <div className="space-y-2 text-sm">
          <div className="flex justify-between items-center">
            <span style={{ color: '#6b7280' }}>课程 ksFolderId 修复</span>
            <span className="font-medium">
              <span className="text-green-600">{report.courseFix.successCount} 成功</span>
              {report.courseFix.failCount > 0 && (
                <span className="text-red-600 ml-1">/ {report.courseFix.failCount} 失败</span>
              )}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span style={{ color: '#6b7280' }}>文件重新上传</span>
            <span className="font-medium">
              <span className="text-green-600">{report.fileReupload.successCount} 成功</span>
              {report.fileReupload.failCount > 0 && (
                <span className="text-red-600 ml-1">/ {report.fileReupload.failCount} 失败</span>
              )}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span style={{ color: '#6b7280' }}>旧文档清理</span>
            <span className="font-medium">
              <span className="text-green-600">{report.oldDocDelete.successCount} 成功</span>
              {report.oldDocDelete.failCount > 0 && (
                <span className="text-orange-600 ml-1">/ {report.oldDocDelete.failCount} 失败（409冲突）</span>
              )}
            </span>
          </div>
        </div>

        {report.oldDocDelete.failCount > 0 && (
          <div className="mt-3 p-2 rounded text-xs" style={{ backgroundColor: '#fef3c7', color: '#92400e' }}>
            <i className="fas fa-info-circle mr-1"></i>
            {report.oldDocDelete.failCount} 个旧文档因KS系统限制未能自动删除，但数据库已指向新文件，不影响业务。
          </div>
        )}
      </div>

      {/* 失败项清单 */}
      {report.failedItems.length > 0 && (
        <div className="mb-4 rounded-lg border overflow-hidden" style={{ borderColor: '#e5e7eb' }}>
          <div className="p-3 text-sm font-medium" style={{ backgroundColor: '#fef2f2', color: '#991b1b' }}>
            <i className="fas fa-times-circle mr-2"></i>失败项清单（{report.failedItems.length}项）
          </div>
          <div className="p-3 text-sm space-y-2" style={{ backgroundColor: '#fff', maxHeight: 200, overflow: 'auto' }}>
            {report.failedItems.map((item, idx) => (
              <div key={idx} className="flex items-start gap-2 p-2 rounded" style={{ backgroundColor: '#fef2f2' }}>
                <span className="text-xs font-medium text-red-600 min-w-[60px]">失败</span>
                <div className="flex-1">
                  <div className="font-medium" style={{ color: '#5c4033' }}>
                    {item.fileName || item.courseTitle || '(未知)'}
                  </div>
                  <div className="text-xs mt-0.5" style={{ color: '#8b6b6b' }}>{item.reason}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 重新检查按钮 */}
      <div className="flex justify-center">
        <button
          onClick={onRecheck}
          className="px-6 py-2 rounded-lg text-sm font-medium text-white transition-all hover:shadow-md"
          style={{ background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)' }}
        >
          <i className="fas fa-redo mr-2"></i>重新检查
        </button>
      </div>
    </div>
  );
};

export default KsFixReport;
