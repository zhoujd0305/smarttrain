import React, { useState, useEffect } from 'react';

interface QuestionType {
  type: 'single_choice' | 'multiple_choice' | 'true_false' | 'fill_in_the_blank_single' | 'fill_in_the_blank_multi';
  label: string;
  selected: boolean;
  count: number;
}

interface DocumentAllocation {
  documentId: string;
  documentName: string;
  questionCount: number;
}

interface QuestionConfigPanelProps {
  selectedDocuments: string[];
  documentWeights: Record<string, number>;
  totalQuestions: number;
  onTotalQuestionsChange: (count: number) => void;
  questionTypes: QuestionType[];
  onQuestionTypeChange: (type: string, selected: boolean) => void;
  onQuestionCountChange: (type: string, count: number) => void;
  onStartGeneration: () => void;
  isGenerating: boolean;
}

const QuestionConfigPanel: React.FC<QuestionConfigPanelProps> = ({
  selectedDocuments,
  documentWeights,
  totalQuestions,
  onTotalQuestionsChange,
  questionTypes,
  onQuestionTypeChange,
  onQuestionCountChange,
  onStartGeneration,
  isGenerating
}) => {
  const [documentAllocations, setDocumentAllocations] = useState<DocumentAllocation[]>([]);
  const [documentNames, setDocumentNames] = useState<Record<string, string>>({});

  // 模拟文档名称（实际应该从 API 获取）
  useEffect(() => {
    // 模拟文档名称映射
    const names: Record<string, string> = {};
    selectedDocuments.forEach((docId, index) => {
      names[docId] = `文档 ${String.fromCharCode(65 + index)}`;
    });
    setDocumentNames(names);
  }, [selectedDocuments]);

  // 计算题目分配
  useEffect(() => {
    if (selectedDocuments.length === 0 || totalQuestions === 0) {
      setDocumentAllocations([]);
      return;
    }

    // 计算总权重
    const totalWeight = selectedDocuments.reduce((sum, docId) => sum + (documentWeights[docId] || 1), 0);
    
    // 计算每个文档的题目数量
    const allocations: DocumentAllocation[] = [];
    let remainingQuestions = totalQuestions;
    
    selectedDocuments.forEach((docId, index) => {
      const weight = documentWeights[docId] || 1;
      const baseCount = Math.floor((weight / totalWeight) * totalQuestions);
      allocations.push({
        documentId: docId,
        documentName: documentNames[docId] || docId,
        questionCount: baseCount
      });
      remainingQuestions -= baseCount;
    });
    
    // 分配剩余题目
    for (let i = 0; i < remainingQuestions; i++) {
      if (i < allocations.length) {
        allocations[i].questionCount++;
      }
    }
    
    setDocumentAllocations(allocations);
  }, [selectedDocuments, documentWeights, totalQuestions, documentNames]);

  // 计算已选择题型的总数
  const selectedQuestionTypesCount = questionTypes.filter(type => type.selected).length;

  return (
    <div className="space-y-6">
      {/* 配置面板标题 */}
      <h3 className="text-lg font-semibold text-gray-800">出题配置</h3>

      {/* 总题数设置 */}
      <div className="bg-white p-4 rounded-lg border border-gray-200">
        <label className="block text-sm font-medium text-gray-700 mb-2">总题数</label>
        <div className="flex items-center gap-3">
          <input
            type="number"
            min="1"
            max="100"
            value={totalQuestions}
            onChange={(e) => onTotalQuestionsChange(parseInt(e.target.value) || 0)}
            className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-primary focus:outline-none"
          />
          <span className="text-sm text-gray-500">
            范围: 1-100
          </span>
        </div>
      </div>

      {/* 题型选择 */}
      <div className="bg-white p-4 rounded-lg border border-gray-200">
        <label className="block text-sm font-medium text-gray-700 mb-3">题型选择</label>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {questionTypes.map((questionType) => (
            <div key={questionType.type} className="flex items-center gap-2">
              <input
                type="checkbox"
                id={`question-type-${questionType.type}`}
                checked={questionType.selected}
                onChange={(e) => onQuestionTypeChange(questionType.type, e.target.checked)}
                className="w-4 h-4 text-primary focus:ring-primary border-gray-300 rounded"
              />
              <label
                htmlFor={`question-type-${questionType.type}`}
                className="text-sm text-gray-700 flex-1"
              >
                {questionType.label}
              </label>
              <input
                type="number"
                min="0"
                max="50"
                value={questionType.count}
                onChange={(e) => onQuestionCountChange(questionType.type, parseInt(e.target.value) || 0)}
                disabled={!questionType.selected}
                className="w-16 px-2 py-1 border border-gray-300 rounded text-sm focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </div>
          ))}
        </div>
      </div>

      {/* 题目分配预览 */}
      {selectedDocuments.length > 0 && totalQuestions > 0 && (
        <div className="bg-white p-4 rounded-lg border border-gray-200">
          <h4 className="text-sm font-medium text-gray-700 mb-3">题目分配预览</h4>
          <div className="space-y-2">
            {documentAllocations.map((allocation) => (
              <div key={allocation.documentId} className="flex justify-between items-center p-2 bg-gray-50 rounded">
                <span className="text-sm text-gray-700">{allocation.documentName}</span>
                <span className="text-sm font-medium text-primary">
                  {allocation.questionCount} 题
                </span>
              </div>
            ))}
          </div>
          <div className="mt-3 pt-3 border-t border-gray-200 flex justify-between items-center">
            <span className="text-sm font-medium text-gray-800">总计</span>
            <span className="text-sm font-bold text-primary">
              {totalQuestions} 题
            </span>
          </div>
        </div>
      )}

      {/* 操作按钮 */}
      <div className="flex justify-end">
        <button
          onClick={onStartGeneration}
          disabled={
            isGenerating ||
            selectedDocuments.length === 0 ||
            totalQuestions === 0 ||
            selectedQuestionTypesCount === 0
          }
          className="px-6 py-2 bg-gradient-to-r from-indigo-500 to-purple-500 text-white rounded-lg shadow-md hover:shadow-lg transition-all flex items-center gap-2 text-sm font-medium disabled:opacity-70 disabled:cursor-not-allowed"
        >
          {isGenerating ? (
            <>
              <i className="fas fa-circle-notch fa-spin"></i>
              生成中...
            </>
          ) : (
            <>
              <i className="fas fa-bolt"></i>
              开始出题
            </>
          )}
        </button>
      </div>
    </div>
  );
};

export default QuestionConfigPanel;