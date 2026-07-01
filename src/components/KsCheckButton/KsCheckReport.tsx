import React, { useState } from 'react';

interface KsCheckReportProps {
  report: {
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
  };
}

const AnomalyTypeLabels: Record<string, string> = {
  missing_folder_id: '缺失ksFolderId',
  root_folder_id: '指向根文件夹',
  no_same_name_folder: 'KS无同名文件夹',
  folder_id_mismatch: 'ID不匹配',
  missing_doc_id: '缺失ksDocumentId',
  wrong_folder: '位置错误',
  status_abnormal: '状态异常',
  doc_not_found: 'KS文档不存在',
};

const AnomalyTypeColors: Record<string, string> = {
  missing_folder_id: 'text-red-600',
  root_folder_id: 'text-orange-600',
  no_same_name_folder: 'text-red-600',
  folder_id_mismatch: 'text-orange-600',
  missing_doc_id: 'text-yellow-600',
  wrong_folder: 'text-orange-600',
  status_abnormal: 'text-red-600',
  doc_not_found: 'text-red-600',
};

const KsCheckReport: React.FC<KsCheckReportProps> = ({ report }) => {
  const [expandedSections, setExpandedSections] = useState<string[]>([]);

  const toggleSection = (key: string) => {
    setExpandedSections(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    );
  };

  // 按类型分组
  const courseByType: Record<string, any[]> = {};
  report.courseAnomalies.forEach(a => {
    if (!courseByType[a.type]) courseByType[a.type] = [];
    courseByType[a.type].push(a);
  });

  const fileByType: Record<string, any[]> = {};
  report.fileAnomalies.forEach(a => {
    if (!fileByType[a.type]) fileByType[a.type] = [];
    fileByType[a.type].push(a);
  });

  const totalAnomalies = report.courseAnomalies.length + report.fileAnomalies.length;

  return (
    <div>
      {/* 汇总卡片 */}
      <div className="p-4 rounded-lg border mb-4" style={{ backgroundColor: '#fffbeb', borderColor: '#fde68a' }}>
        <div className="flex items-center gap-2 mb-2">
          <i className="fas fa-exclamation-triangle text-yellow-500"></i>
          <span className="font-semibold" style={{ color: '#92400e' }}>
            发现异常，共 {totalAnomalies} 项问题
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm mt-3">
          <div className="flex justify-between">
            <span style={{ color: '#6b7280' }}>总课程数</span>
            <span className="font-medium">{report.totalCourses}</span>
          </div>
          <div className="flex justify-between">
            <span style={{ color: '#6b7280' }}>正确课程</span>
            <span className="font-medium text-green-600">{report.summary.correctCourses}</span>
          </div>
          <div className="flex justify-between">
            <span style={{ color: '#6b7280' }}>总文件数</span>
            <span className="font-medium">{report.totalFiles}</span>
          </div>
          <div className="flex justify-between">
            <span style={{ color: '#6b7280' }}>正确文件</span>
            <span className="font-medium text-green-600">{report.summary.correctFiles}</span>
          </div>
          <div className="flex justify-between">
            <span style={{ color: '#6b7280' }}>缺失文档ID</span>
            <span className="font-medium text-yellow-600">{report.summary.missingDocIdCount}</span>
          </div>
          <div className="flex justify-between">
            <span style={{ color: '#6b7280' }}>位置错误</span>
            <span className="font-medium text-orange-600">{report.summary.wrongFolderCount}</span>
          </div>
        </div>
      </div>

      {/* 课程异常 */}
      {Object.entries(courseByType).map(([type, items]) => (
        <div key={type} className="mb-3 rounded-lg border overflow-hidden" style={{ borderColor: '#e5e7eb' }}>
          <button
            onClick={() => toggleSection(`course-${type}`)}
            className="w-full flex items-center justify-between p-3 text-left transition-colors hover:bg-gray-50"
            style={{ backgroundColor: '#f9fafb' }}
          >
            <div className="flex items-center gap-2">
              <i className="fas fa-folder text-sm" style={{ color: '#c41e3a' }}></i>
              <span className="text-sm font-medium" style={{ color: '#5c4033' }}>
                {AnomalyTypeLabels[type] || type}（{items.length}门）
              </span>
            </div>
            <i className={`fas fa-chevron-down text-xs transition-transform ${expandedSections.includes(`course-${type}`) ? 'rotate-180' : ''}`} style={{ color: '#8b6b6b' }}></i>
          </button>
          {expandedSections.includes(`course-${type}`) && (
            <div className="p-3 text-sm space-y-2" style={{ backgroundColor: '#fff', maxHeight: 200, overflow: 'auto' }}>
              {items.map((item, idx) => (
                <div key={idx} className="flex items-start gap-2 p-2 rounded" style={{ backgroundColor: '#fef2f2' }}>
                  <span className={`text-xs font-medium min-w-[80px] ${AnomalyTypeColors[type] || 'text-gray-600'}`}>
                    {AnomalyTypeLabels[type]}
                  </span>
                  <div className="flex-1">
                    <div className="font-medium" style={{ color: '#5c4033' }}>{item.title}</div>
                    <div className="text-xs mt-0.5" style={{ color: '#8b6b6b' }}>{item.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}

      {/* 文件异常 */}
      {Object.entries(fileByType).map(([type, items]) => (
        <div key={type} className="mb-3 rounded-lg border overflow-hidden" style={{ borderColor: '#e5e7eb' }}>
          <button
            onClick={() => toggleSection(`file-${type}`)}
            className="w-full flex items-center justify-between p-3 text-left transition-colors hover:bg-gray-50"
            style={{ backgroundColor: '#f9fafb' }}
          >
            <div className="flex items-center gap-2">
              <i className="fas fa-file text-sm" style={{ color: '#c41e3a' }}></i>
              <span className="text-sm font-medium" style={{ color: '#5c4033' }}>
                {AnomalyTypeLabels[type] || type}（{items.length}个）
              </span>
            </div>
            <i className={`fas fa-chevron-down text-xs transition-transform ${expandedSections.includes(`file-${type}`) ? 'rotate-180' : ''}`} style={{ color: '#8b6b6b' }}></i>
          </button>
          {expandedSections.includes(`file-${type}`) && (
            <div className="p-3 text-sm space-y-2" style={{ backgroundColor: '#fff', maxHeight: 200, overflow: 'auto' }}>
              {items.map((item, idx) => (
                <div key={idx} className="flex items-start gap-2 p-2 rounded" style={{ backgroundColor: '#fef2f2' }}>
                  <span className={`text-xs font-medium min-w-[80px] ${AnomalyTypeColors[type] || 'text-gray-600'}`}>
                    {AnomalyTypeLabels[type]}
                  </span>
                  <div className="flex-1">
                    <div className="font-medium" style={{ color: '#5c4033' }}>{item.fileName}</div>
                    <div className="text-xs mt-0.5" style={{ color: '#8b6b6b' }}>
                      {item.courseTitle} · {item.detail}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

export default KsCheckReport;
