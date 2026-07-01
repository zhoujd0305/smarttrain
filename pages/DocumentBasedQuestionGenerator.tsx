import React, { useState, useEffect } from 'react';
import DocumentSelector from '../src/components/DocumentSelector';
import QuestionConfigPanel from '../src/components/QuestionConfigPanel';
import TaskMonitor from '../src/components/TaskMonitor';
import QuestionPreview from '../src/components/QuestionPreview';
import { examApi } from '../services/apiService';
import { knowledgeStackService } from '../src/services/knowledgeStackService';

interface QuestionType {
  type: 'single_choice' | 'multiple_choice' | 'true_false' | 'fill_in_the_blank_single' | 'fill_in_the_blank_multi';
  label: string;
  selected: boolean;
  count: number;
}

interface TaskProgress {
  documentId: string;
  documentName: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  questionCount: number;
  error?: string;
}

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

const DocumentBasedQuestionGenerator: React.FC = () => {
  // 状态管理
  const [ksFolderId, setKsFolderId] = useState<string>('');
  const [folders, setFolders] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedDocuments, setSelectedDocuments] = useState<string[]>([]);
  const [documentWeights, setDocumentWeights] = useState<Record<string, number>>({});
  const [totalQuestions, setTotalQuestions] = useState<number>(10);
  const [questionTypes, setQuestionTypes] = useState<QuestionType[]>([
    { type: 'single_choice', label: '单选题', selected: true, count: 5 },
    { type: 'multiple_choice', label: '多选题', selected: false, count: 0 },
    { type: 'true_false', label: '判断题', selected: false, count: 0 },
    { type: 'fill_in_the_blank_single', label: '填空题（单空）', selected: false, count: 0 },
    { type: 'fill_in_the_blank_multi', label: '填空题（多空）', selected: false, count: 0 }
  ]);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [taskId, setTaskId] = useState<string>('');
  const [taskProgress, setTaskProgress] = useState<TaskProgress[]>([]);
  const [showTaskMonitor, setShowTaskMonitor] = useState<boolean>(false);
  const [generatedQuestions, setGeneratedQuestions] = useState<Question[]>([]);
  const [documents, setDocuments] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState<boolean>(false);

  // 获取文件夹列表
  useEffect(() => {
    fetchFolders();
  }, []);

  // 当前选中的文件夹名称
  const [selectedFolderName, setSelectedFolderName] = useState<string>('');

  const fetchFolders = async () => {
    try {
      // 从后端代理获取培训课程文件夹下的所有子文件夹（课程）
      const trainingCourseId = knowledgeStackService.getTrainingCoursePathPartId();
      const contents = await knowledgeStackService.listFolderContents(trainingCourseId);
      const items = contents?.items || [];

      // 筛选出子文件夹（课程）
      const courseFolders = items
        .filter((item: any) => item.part_type === 'FOLDER')
        .map((item: any) => ({
          id: item.path_part_id,
          name: item.name,
          folderId: item.id // metadata_obj_id，用于更高效地获取内容
        }));

      setFolders(courseFolders);

      // 默认选择第一个文件夹（使用新设置的数组，避免依赖旧state）
      if (courseFolders.length > 0) {
        setKsFolderId(courseFolders[0].id);
        setSelectedFolderName(courseFolders[0].name);
      }
    } catch (error) {
      console.error('Failed to fetch folders:', error);
    }
  };

  // 处理文件夹选择变化
  const handleFolderSelect = (folderId: string) => {
    const folder = folders.find(f => f.id === folderId);
    setKsFolderId(folderId);
    setSelectedFolderName(folder?.name || '');
  };

  // 处理文档选择变化
  const handleDocumentSelectionChange = (documentIds: string[]) => {
    setSelectedDocuments(documentIds);
  };

  // 处理文档权重变化
  const handleWeightChange = (documentId: string, weight: number) => {
    setDocumentWeights(prev => ({
      ...prev,
      [documentId]: weight
    }));
  };

  // 处理文档重新上传
  const handleReupload = async (documentId: string, file: File) => {
    console.log(`重新上传文档: ${file.name} (${documentId})`);
    try {
      // 调用 KnowledgeStackService 重新上传文档
      await knowledgeStackService.reuploadDocument(documentId, file);
      console.log('文档重新上传成功');
      // 刷新文档列表会在 DocumentSelector 组件中自动处理
    } catch (error) {
      console.error('重新上传文档失败:', error);
      throw error;
    }
  };

  // 处理题型选择变化
  const handleQuestionTypeChange = (type: string, selected: boolean) => {
    setQuestionTypes(prev => prev.map(qType => 
      qType.type === type ? { ...qType, selected } : qType
    ));
  };

  // 处理题型数量变化
  const handleQuestionCountChange = (type: string, count: number) => {
    setQuestionTypes(prev => prev.map(qType => 
      qType.type === type ? { ...qType, count } : qType
    ));
  };

  // 开始出题
  const handleStartGeneration = async () => {
    if (selectedDocuments.length === 0) {
      alert('请至少选择一个文档');
      return;
    }

    setIsGenerating(true);
    setShowTaskMonitor(true);
    setGeneratedQuestions([]);

    // 初始化任务进度
    const initialProgress: TaskProgress[] = selectedDocuments.map((docId, index) => ({
      documentId: docId,
      documentName: `文档 ${String.fromCharCode(65 + index)}`,
      status: 'pending',
      questionCount: 0
    }));
    setTaskProgress(initialProgress);
    setDocuments(initialProgress.map(p => ({ id: p.documentId, name: p.documentName })));

    try {
      // 调用后端 API 开始生成题目
      const response = await examApi.generateQuestionsByDocuments({
        docIds: selectedDocuments,
        totalQuestions,
        userId: 'current-user-id', // 应该从认证系统获取
        documentWeights: selectedDocuments.map(docId => ({
          id: docId,
          weight: documentWeights[docId] || 1
        }))
      });

      setTaskId(response.taskId);

      // 模拟任务进度更新
      simulateTaskProgress(initialProgress);

    } catch (error) {
      console.error('Failed to start question generation:', error);
      setIsGenerating(false);
    }
  };

  // 模拟任务进度更新
  const simulateTaskProgress = (initialProgress: TaskProgress[]) => {
    let currentIndex = 0;
    const updatedProgress = [...initialProgress];

    const processNextDocument = () => {
      if (currentIndex >= updatedProgress.length) {
        setIsGenerating(false);
        return;
      }

      // 标记当前文档为处理中
      updatedProgress[currentIndex].status = 'processing';
      setTaskProgress([...updatedProgress]);

      // 模拟处理时间
      setTimeout(() => {
        // 标记为完成
        updatedProgress[currentIndex].status = 'completed';
        updatedProgress[currentIndex].questionCount = Math.floor(Math.random() * 5) + 1;
        setTaskProgress([...updatedProgress]);

        // 生成模拟题目
        generateMockQuestions(updatedProgress[currentIndex]);

        // 处理下一个文档
        currentIndex++;
        setTimeout(processNextDocument, 1000);
      }, 2000);
    };

    processNextDocument();
  };

  // 生成模拟题目
  const generateMockQuestions = (progress: TaskProgress) => {
    const mockQuestions: Question[] = [];
    const questionTypes = ['single_choice', 'multiple_choice', 'true_false', 'fill_in_the_blank_single', 'fill_in_the_blank_multi'];

    for (let i = 0; i < progress.questionCount; i++) {
      const questionType = questionTypes[Math.floor(Math.random() * questionTypes.length)] as any;

      const typeLabel = questionType === 'single_choice' ? '单选题' :
                       questionType === 'multiple_choice' ? '多选题' :
                       questionType === 'true_false' ? '判断题' :
                       questionType === 'fill_in_the_blank_single' ? '填空题（单空）' : '填空题（多空）';

      const question: Question = {
        id: `q-${Date.now()}-${i}`,
        text: `这是来自 ${progress.documentName} 的第 ${i + 1} 道 ${typeLabel}`,
        type: questionType,
        correctAnswer: questionType === 'true_false' ? '正确' : questionType === 'fill_in_the_blank_multi' ? '["答案1","答案2"]' : '选项 A',
        analysis: `这是 ${progress.documentName} 相关知识点的解析`,
        documentId: progress.documentId,
        documentName: progress.documentName
      };

      if (questionType === 'single_choice' || questionType === 'multiple_choice') {
        question.options = ['选项 A', '选项 B', '选项 C', '选项 D'];
      }

      mockQuestions.push(question);
    }

    setGeneratedQuestions(prev => [...prev, ...mockQuestions]);
  };

  // 处理题目更新
  const handleQuestionUpdate = (question: Question) => {
    setGeneratedQuestions(prev => prev.map(q => 
      q.id === question.id ? question : q
    ));
  };

  // 处理题目删除
  const handleQuestionDelete = (questionId: string) => {
    setGeneratedQuestions(prev => prev.filter(q => q.id !== questionId));
  };

  // 处理批量替换
  const handleBulkReplace = (documentId: string) => {
    // 这里应该调用 API 重新生成指定文档的题目
    alert(`将重新生成 ${documents.find(d => d.id === documentId)?.name} 的题目`);
  };

  // 导出至题库
  const handleExportToBank = async () => {
    // 这里应该调用 API 将题目导出至题库
    alert('题目已导出至题库');
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* 页面头部 */}
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex justify-between items-center">
            <h1 className="text-xl font-bold text-gray-900">基于文档的智能出题</h1>
            <nav className="flex items-center space-x-4">
              <button className="text-gray-600 hover:text-gray-900 px-3 py-2 rounded-md text-sm font-medium">
                <i className="fas fa-home mr-2"></i> 首页
              </button>
              <button className="text-gray-600 hover:text-gray-900 px-3 py-2 rounded-md text-sm font-medium">
                <i className="fas fa-history mr-2"></i> 历史任务
              </button>
            </nav>
          </div>
        </div>
      </header>

      {/* 页面内容 */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* 侧边栏 */}
          <div className="lg:w-64 space-y-6">
            {/* 文件夹导航 */}
            <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
              <h3 className="font-medium text-gray-800 mb-3">文件夹导航</h3>
              <div className="space-y-1">
                {folders.map(folder => (
                  <button
                    key={folder.id}
                    onClick={() => handleFolderSelect(folder.id)}
                    className={`w-full text-left p-2 rounded-md transition-colors ${
                      ksFolderId === folder.id
                        ? 'bg-primary/10 text-primary'
                        : 'hover:bg-gray-50'
                    }`}
                  >
                    <i className="fas fa-folder mr-2"></i>
                    {folder.name}
                  </button>
                ))}
              </div>
            </div>

            {/* 帮助信息 */}
            <div className="bg-blue-50 p-4 rounded-lg border border-blue-100">
              <h4 className="font-medium text-blue-800 mb-2">使用帮助</h4>
              <ul className="text-sm text-blue-700 space-y-2">
                <li className="flex items-start gap-2">
                  <i className="fas fa-check-circle mt-0.5 flex-shrink-0"></i>
                  <span>选择要出题的文档</span>
                </li>
                <li className="flex items-start gap-2">
                  <i className="fas fa-check-circle mt-0.5 flex-shrink-0"></i>
                  <span>设置总题数和题型</span>
                </li>
                <li className="flex items-start gap-2">
                  <i className="fas fa-check-circle mt-0.5 flex-shrink-0"></i>
                  <span>点击开始出题，系统将异步处理</span>
                </li>
                <li className="flex items-start gap-2">
                  <i className="fas fa-check-circle mt-0.5 flex-shrink-0"></i>
                  <span>任务完成后查看和编辑题目</span>
                </li>
              </ul>
            </div>
          </div>

          {/* 主操作区 */}
          <div className="flex-1 space-y-8">
            {/* 文档选择器 */}
            {ksFolderId && (
              <section className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
                <DocumentSelector
                  ksFolderId={ksFolderId}
                  folderName={selectedFolderName}
                  selectedDocuments={selectedDocuments}
                  onSelectionChange={handleDocumentSelectionChange}
                  onWeightChange={handleWeightChange}
                  onReupload={handleReupload}
                />
              </section>
            )}

            {/* 出题配置面板 */}
            <section className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
              <QuestionConfigPanel
                selectedDocuments={selectedDocuments}
                documentWeights={documentWeights}
                totalQuestions={totalQuestions}
                onTotalQuestionsChange={setTotalQuestions}
                questionTypes={questionTypes}
                onQuestionTypeChange={handleQuestionTypeChange}
                onQuestionCountChange={handleQuestionCountChange}
                onStartGeneration={handleStartGeneration}
                isGenerating={isGenerating}
              />
            </section>

            {/* 题目预览与编辑区域 */}
            {generatedQuestions.length > 0 && (
              <section className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
                <QuestionPreview
                  questions={generatedQuestions}
                  documents={documents}
                  onQuestionUpdate={handleQuestionUpdate}
                  onQuestionDelete={handleQuestionDelete}
                  onBulkReplace={handleBulkReplace}
                  onExportToBank={handleExportToBank}
                />
              </section>
            )}
          </div>
        </div>
      </main>

      {/* 任务监控组件 */}
      {showTaskMonitor && taskId && (
        <TaskMonitor
          taskId={taskId}
          onTaskComplete={(questions) => {
            console.log('Task completed with questions:', questions);
            setShowTaskMonitor(false);
          }}
          onClose={() => setShowTaskMonitor(false)}
        />
      )}
    </div>
  );
};

export default DocumentBasedQuestionGenerator;