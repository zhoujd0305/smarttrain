import React, { useState, useCallback } from 'react';
import { courseApi } from '../../../services/apiService';
import { useAuth } from '../../context/AuthContext';
import KsCheckReport from './KsCheckReport';
import KsFixReport from './KsFixReport';

interface KsCheckButtonProps {
  className?: string;
  tooltip?: string;
}

type ModalState = 'idle' | 'checking' | 'checked_pass' | 'checked_fail' | 'fixing' | 'fixed';

interface CheckReportData {
  totalCourses: number;
  totalFiles: number;
  courseAnomalies: any[];
  fileAnomalies: any[];
  summary: {
    correctCourses: number;
    correctFiles: number;
    missingDocIdCount: number;
    wrongFolderCount: number;
  };
}

interface FixReportData {
  courseFix: { successCount: number; failCount: number };
  fileReupload: { successCount: number; failCount: number };
  oldDocDelete: { successCount: number; failCount: number };
  failedItems: any[];
}

const KsCheckButton: React.FC<KsCheckButtonProps> = ({
  className = '',
  tooltip = 'KS 数据检查与修复'
}) => {
  const { user: currentUser } = useAuth();
  const [modalVisible, setModalVisible] = useState(false);

  if (currentUser?.role !== 'ADMIN' && currentUser?.role !== 'ENTERPRISE_ADMIN') {
    return null;
  }

  return (
    <>
      <button
        onClick={() => setModalVisible(true)}
        title={tooltip}
        className={`inline-flex items-center justify-center rounded-full text-white text-xs font-medium transition-all hover:shadow-md ${className}`}
        style={{
          width: 32,
          height: 32,
          background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
          border: 'none',
          cursor: 'pointer'
        }}
      >
        检查
      </button>

      {modalVisible && (
        <KsCheckModal onClose={() => setModalVisible(false)} />
      )}
    </>
  );
};

const KsCheckModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [modalState, setModalState] = useState<ModalState>('idle');
  const [checkReport, setCheckReport] = useState<CheckReportData | null>(null);
  const [fixReport, setFixReport] = useState<FixReportData | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmVisible, setConfirmVisible] = useState(false);

  const handleCheck = useCallback(async () => {
    setModalState('checking');
    setErrorMsg(null);
    setCheckReport(null);
    setFixReport(null);

    try {
      const res = await courseApi.checkKSSync();
      const data = res.data || res;
      setCheckReport(data);
      if (data.courseAnomalies.length === 0 && data.fileAnomalies.length === 0) {
        setModalState('checked_pass');
      } else {
        setModalState('checked_fail');
      }
    } catch (error: any) {
      setErrorMsg(error.message || '检查失败，请稍后重试');
      setModalState('idle');
    }
  }, []);

  const handleFix = useCallback(() => {
    setConfirmVisible(true);
  }, []);

  const handleConfirmFix = useCallback(async () => {
    setConfirmVisible(false);
    setModalState('fixing');
    setErrorMsg(null);

    try {
      const res = await courseApi.fixKSSync();
      const data = res.data || res;
      setFixReport(data);
      setModalState('fixed');
    } catch (error: any) {
      setErrorMsg(error.message || '修复失败，请稍后重试');
      setModalState('idle');
    }
  }, []);

  const handleRecheck = useCallback(() => {
    setModalState('idle');
    setCheckReport(null);
    setFixReport(null);
    setErrorMsg(null);
  }, []);

  const hasAnomalies = checkReport && (checkReport.courseAnomalies.length > 0 || checkReport.fileAnomalies.length > 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bg-white rounded-xl flex flex-col overflow-hidden"
        style={{ width: 640, maxHeight: '80vh', boxShadow: '0 20px 60px rgba(0,0,0,0.15)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b" style={{ borderColor: 'rgba(196,30,58,0.1)', backgroundColor: '#fdf8f8' }}>
          <h3 className="text-lg font-semibold" style={{ color: '#5c4033' }}>KS 数据检查与修复</h3>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 transition-colors"
            style={{ color: '#8b6b6b' }}
          >
            <i className="fas fa-times"></i>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto p-6">
          {/* 说明文字 */}
          <p className="text-sm mb-6" style={{ color: '#6b7280', lineHeight: 1.6 }}>
            点击「异常检查」扫描所有课程与KS知识库的数据同步状态。检查完成后，如有异常可执行修复操作。
          </p>

          {/* 操作按钮区 */}
          <div className="flex items-center justify-center gap-4 mb-6">
            <button
              onClick={handleCheck}
              disabled={modalState === 'checking' || modalState === 'fixing'}
              className="px-8 py-2.5 rounded-lg text-sm font-medium text-white transition-all disabled:opacity-60 disabled:cursor-not-allowed hover:shadow-md"
              style={{ background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)' }}
            >
              {modalState === 'checking' ? (
                <span><i className="fas fa-spinner fa-spin mr-2"></i>检查中...</span>
              ) : (
                '异常检查'
              )}
            </button>

            <button
              onClick={handleFix}
              disabled={!hasAnomalies || modalState === 'checking' || modalState === 'fixing'}
              className="px-8 py-2.5 rounded-lg text-sm font-medium transition-all disabled:cursor-not-allowed hover:shadow-md"
              style={
                hasAnomalies && modalState !== 'checking' && modalState !== 'fixing'
                  ? { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: '#fff' }
                  : { backgroundColor: '#d1d5db', color: '#9ca3af' }
              }
            >
              {modalState === 'fixing' ? (
                <span><i className="fas fa-spinner fa-spin mr-2"></i>修复中...</span>
              ) : (
                '异常修复'
              )}
            </button>
          </div>

          {/* 错误提示 */}
          {errorMsg && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 text-red-600 text-sm">
              <i className="fas fa-exclamation-circle mr-2"></i>{errorMsg}
            </div>
          )}

          {/* 报告区域 */}
          {(modalState === 'checking' || modalState === 'fixing') && !errorMsg && (
            <div className="flex items-center justify-center py-12">
              <div className="text-center">
                <i className="fas fa-spinner fa-spin text-3xl mb-3" style={{ color: '#c41e3a' }}></i>
                <p className="text-sm" style={{ color: '#6b7280' }}>
                  {modalState === 'checking' ? '正在检查课程与KS数据同步状态，请稍候...' : '正在修复异常数据，请稍候...'}
                </p>
              </div>
            </div>
          )}

          {modalState === 'checked_pass' && checkReport && (
            <div className="p-4 rounded-lg border" style={{ backgroundColor: '#f0fdf4', borderColor: '#86efac' }}>
              <div className="flex items-center gap-2 mb-2">
                <i className="fas fa-check-circle text-green-500"></i>
                <span className="font-semibold text-green-700">所有数据正常</span>
              </div>
              <p className="text-sm text-green-600">
                {checkReport.totalCourses} 门课程，{checkReport.totalFiles} 个文件，全部符合规范。
              </p>
            </div>
          )}

          {modalState === 'checked_fail' && checkReport && (
            <KsCheckReport report={checkReport} />
          )}

          {modalState === 'fixed' && fixReport && (
            <KsFixReport report={fixReport} onRecheck={handleRecheck} />
          )}
        </div>
      </div>

      {/* 二次确认弹窗 */}
      {confirmVisible && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.6)' }}>
          <div className="bg-white rounded-xl p-6 max-w-md w-full mx-4" style={{ boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}>
            <div className="flex items-center gap-2 mb-4">
              <i className="fas fa-exclamation-triangle text-yellow-500 text-lg"></i>
              <h4 className="text-lg font-semibold" style={{ color: '#5c4033' }}>确认执行修复？</h4>
            </div>
            <div className="text-sm mb-6" style={{ color: '#6b7280', lineHeight: 1.6 }}>
              <p className="mb-2">即将执行以下操作：</p>
              <ol className="list-decimal list-inside space-y-1 ml-1">
                <li>修复所有异常课程的 ksFolderId</li>
                <li>重新上传位置错误的文件到正确文件夹</li>
                <li>清理旧位置的文件</li>
              </ol>
              <p className="mt-3 text-yellow-600">此操作不可撤销，是否继续？</p>
            </div>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setConfirmVisible(false)}
                className="px-4 py-2 rounded-lg text-sm font-medium transition-colors hover:bg-gray-100"
                style={{ color: '#6b7280', border: '1px solid #e5e7eb' }}
              >
                取消
              </button>
              <button
                onClick={handleConfirmFix}
                className="px-4 py-2 rounded-lg text-sm font-medium text-white transition-all hover:shadow-md"
                style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
              >
                确认修复
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default KsCheckButton;
