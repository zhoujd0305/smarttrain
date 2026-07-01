import React, { useState } from 'react';

interface Question {
  id: string;
  text: string;
  type: 'single_choice' | 'multiple_choice' | 'true_false' | 'fill_in_the_blank_single' | 'fill_in_the_blank_multi';
  options?: string[];
  correctAnswer: string;
  analysis: string;
  documentId: string;
  documentName: string;
}

interface QuestionPreviewProps {
  questions: Question[];
  documents: Array<{ id: string; name: string }>;
  onQuestionUpdate: (question: Question) => void;
  onQuestionDelete: (questionId: string) => void;
  onBulkReplace: (documentId: string) => void;
  onExportToBank: () => void;
}

const QuestionPreview: React.FC<QuestionPreviewProps> = ({
  questions,
  documents,
  onQuestionUpdate,
  onQuestionDelete,
  onBulkReplace,
  onExportToBank
}) => {
  const [selectedDocument, setSelectedDocument] = useState<string>('all');
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);

  // 过滤题目
  const filteredQuestions = selectedDocument === 'all'
    ? questions
    : questions.filter(q => q.documentId === selectedDocument);

  // 按文档分组统计题目数量
  const documentStats = documents.map(doc => ({
    ...doc,
    questionCount: questions.filter(q => q.documentId === doc.id).length
  }));

  // 处理题目编辑
  const handleEditQuestion = (question: Question) => {
    setEditingQuestion({ ...question });
  };

  // 处理编辑保存
  const handleSaveEdit = () => {
    if (editingQuestion) {
      onQuestionUpdate(editingQuestion);
      setEditingQuestion(null);
    }
  };

  // 取消编辑
  const handleCancelEdit = () => {
    setEditingQuestion(null);
  };

  return (
    <div className="space-y-6">
      {/* 预览区域标题 */}
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold text-gray-800">题目预览与编辑</h3>
        {questions.length > 0 && (
          <button
            onClick={onExportToBank}
            className="px-4 py-2 bg-green-500 text-white rounded-md text-sm font-medium hover:bg-green-600 transition-colors"
          >
            <i className="fas fa-save mr-2"></i> 导出至题库
          </button>
        )}
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        {/* 文档侧边栏 */}
        <div className="lg:w-64 space-y-4">
          {/* 文档列表 */}
          <div className="bg-white p-4 rounded-lg border border-gray-200">
            <h4 className="font-medium text-gray-800 mb-3">文档列表</h4>
            <div className="space-y-1">
              {/* 全部题目选项 */}
              <button
                onClick={() => setSelectedDocument('all')}
                className={`w-full text-left p-2 rounded-md transition-colors flex justify-between items-center ${
                  selectedDocument === 'all'
                    ? 'bg-primary/10 text-primary'
                    : 'hover:bg-gray-50'
                }`}
              >
                <span className="flex items-center gap-2">
                  <i className="fas fa-folder-open"></i>
                  全部题目
                </span>
                <span className="text-sm bg-gray-200 rounded-full px-2 py-0.5">
                  {questions.length}
                </span>
              </button>
              
              {/* 各个文档选项 */}
              {documentStats.map(doc => (
                <div key={doc.id} className="space-y-1">
                  <button
                    onClick={() => setSelectedDocument(doc.id)}
                    className={`w-full text-left p-2 rounded-md transition-colors flex justify-between items-center ${
                      selectedDocument === doc.id
                        ? 'bg-primary/10 text-primary'
                        : 'hover:bg-gray-50'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <i className="fas fa-file-alt"></i>
                      {doc.name}
                    </span>
                    <span className="text-sm bg-gray-200 rounded-full px-2 py-0.5">
                      {doc.questionCount}
                    </span>
                  </button>
                  {doc.questionCount > 0 && (
                    <button
                      onClick={() => onBulkReplace(doc.id)}
                      className="w-full text-left text-xs text-blue-500 hover:text-blue-600 pl-8 py-1"
                    >
                      <i className="fas fa-sync-alt mr-1"></i> 一键替换
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 题目列表 */}
        <div className="flex-1">
          {filteredQuestions.length === 0 ? (
            <div className="flex items-center justify-center h-64 bg-gray-50 rounded-lg border border-dashed border-gray-300">
              <div className="text-center">
                <i className="fas fa-question-circle text-gray-400 text-4xl mb-2"></i>
                <p className="text-gray-500">暂无题目</p>
                {selectedDocument !== 'all' && (
                  <p className="text-sm text-gray-400 mt-1">
                    该文档还没有生成题目
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredQuestions.map((question) => (
                <div key={question.id} className="bg-white p-4 rounded-lg border border-gray-200 hover:shadow-sm transition-shadow">
                  {/* 题目头部 */}
                  <div className="flex justify-between items-start mb-3">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 text-xs rounded-full ${
                        question.type === 'single_choice' ? 'bg-blue-100 text-blue-800' :
                        question.type === 'multiple_choice' ? 'bg-purple-100 text-purple-800' :
                        question.type === 'true_false' ? 'bg-green-100 text-green-800' :
                        question.type === 'fill_in_the_blank_single' ? 'bg-yellow-100 text-yellow-800' :
                        'bg-orange-100 text-orange-800'
                      }`}>
                        {question.type === 'single_choice' ? '单选题' :
                         question.type === 'multiple_choice' ? '多选题' :
                         question.type === 'true_false' ? '判断题' :
                         question.type === 'fill_in_the_blank_single' ? '填空题（单空）' : '填空题（多空）'}
                      </span>
                      <span className="text-sm text-gray-500">
                        来自: {question.documentName}
                      </span>
                    </div>
                    <div className="flex gap-1">
                      <button
                        onClick={() => handleEditQuestion(question)}
                        className="p-1 text-gray-400 hover:text-blue-500 transition-colors"
                        title="编辑"
                      >
                        <i className="fas fa-edit"></i>
                      </button>
                      <button
                        onClick={() => onQuestionDelete(question.id)}
                        className="p-1 text-gray-400 hover:text-red-500 transition-colors"
                        title="删除"
                      >
                        <i className="fas fa-trash"></i>
                      </button>
                    </div>
                  </div>

                  {/* 题目内容 */}
                  <div className="mb-3">
                    <p className="text-gray-800">{question.text}</p>
                  </div>

                  {/* 选项（如果有） */}
                  {question.options && question.options.length > 0 && (
                    <div className="mb-3 space-y-1">
                      {(() => {
                        let correctAnswers: string[] = [];
                        if (question.type === 'multiple_choice' && question.correctAnswer) {
                          try {
                            const parsed = JSON.parse(question.correctAnswer);
                            if (Array.isArray(parsed)) correctAnswers = parsed;
                          } catch {
                            if (question.correctAnswer.includes(',')) {
                              correctAnswers = question.correctAnswer.split(',').map((s: string) => s.trim());
                            } else {
                              correctAnswers = [question.correctAnswer];
                            }
                          }
                        } else {
                          correctAnswers = [question.correctAnswer];
                        }
                        return question.options.map((option, index) => (
                          <div key={index} className="flex items-center gap-2">
                            <div className={`w-4 h-4 rounded flex items-center justify-center ${
                              correctAnswers.includes(option)
                                ? 'bg-green-100 border-green-500'
                                : 'bg-gray-100 border-gray-300'
                            } border`}>
                              {correctAnswers.includes(option) && (
                                <i className="fas fa-check text-xs text-green-600"></i>
                              )}
                            </div>
                            <span className="text-gray-700">{option}</span>
                            {correctAnswers.includes(option) && question.type === 'multiple_choice' && (
                              <span className="text-xs text-green-600 font-medium ml-1">正确答案</span>
                            )}
                          </div>
                        ));
                      })()}
                    </div>
                  )}

                  {/* 正确答案 */}
                  <div className="mb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-gray-700">正确答案:</span>
                      {question.type === 'multiple_choice' || question.type === 'fill_in_the_blank_multi' ? (
                        <span className="text-sm text-green-600">
                          {(() => {
                            try {
                              const parsed = JSON.parse(question.correctAnswer);
                              if (Array.isArray(parsed)) {
                                if (question.type === 'fill_in_the_blank_multi') {
                                  return parsed.map((ans: string, idx: number) => (
                                    <span key={idx} className="inline-block mr-3">
                                      第{idx + 1}空：{ans}
                                    </span>
                                  ));
                                }
                                return parsed.join('、');
                              }
                            } catch {}
                            return question.correctAnswer;
                          })()}
                        </span>
                      ) : (
                        <span className="text-sm text-green-600">{question.correctAnswer}</span>
                      )}
                    </div>
                  </div>

                  {/* 解析 */}
                  <div>
                    <div className="text-sm font-medium text-gray-700 mb-1">解析:</div>
                    <div className="text-sm text-gray-600 bg-gray-50 p-2 rounded">
                      {question.analysis}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 编辑题目模态框 */}
      {editingQuestion && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-lg w-full max-h-[80vh] overflow-y-auto">
            <div className="p-4 border-b border-gray-200 flex justify-between items-center">
              <h4 className="font-medium text-gray-800">编辑题目</h4>
              <button onClick={handleCancelEdit} className="text-gray-400 hover:text-gray-600">
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">题干</label>
                <textarea
                  value={editingQuestion.text}
                  onChange={(e) => setEditingQuestion({ ...editingQuestion, text: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-primary focus:outline-none"
                  rows={3}
                ></textarea>
              </div>
              {editingQuestion.options && editingQuestion.options.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">选项</label>
                  {editingQuestion.options.map((option, index) => (
                    <div key={index} className="mb-2">
                      <input
                        type="text"
                        value={option}
                        onChange={(e) => {
                          const newOptions = [...editingQuestion.options!];
                          newOptions[index] = e.target.value;
                          setEditingQuestion({ ...editingQuestion, options: newOptions });
                        }}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-primary focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">正确答案</label>
                <input
                  type="text"
                  value={editingQuestion.correctAnswer}
                  onChange={(e) => setEditingQuestion({ ...editingQuestion, correctAnswer: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">解析</label>
                <textarea
                  value={editingQuestion.analysis}
                  onChange={(e) => setEditingQuestion({ ...editingQuestion, analysis: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-primary focus:outline-none"
                  rows={2}
                ></textarea>
              </div>
            </div>
            <div className="p-4 border-t border-gray-200 flex justify-end gap-3">
              <button
                onClick={handleCancelEdit}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-md text-sm font-medium hover:bg-gray-50 transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleSaveEdit}
                className="px-4 py-2 bg-primary text-white rounded-md text-sm font-medium hover:bg-primary/90 transition-colors"
              >
                保存
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default QuestionPreview;