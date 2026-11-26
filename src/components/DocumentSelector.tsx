import React, { useState, useEffect } from 'react';
import { knowledgeStackService } from '../services/knowledgeStackService';

interface Document {
  id: string;
  name: string;
  status: string;
  statusColor: string;
  pageCount: number;
  lastUpdated: string;
  selected: boolean;
  weight: number;
  selectable: boolean;
  processingProgress?: number;
  ksStatus?: string; // 原始KS状态
}

interface DocumentSelectorProps {
  ksFolderId: string;
  folderName?: string; // 文件夹名称，用于搜索API
  selectedDocuments: string[];
  onSelectionChange: (documentIds: string[], documentDetails: Array<{ id: string; name: string }>) => void;
  onWeightChange: (documentId: string, weight: number) => void;
  onReupload?: (documentId: string, file: File) => Promise<void>; // 重新上传回调
}

const DocumentSelector: React.FC<DocumentSelectorProps> = ({
  ksFolderId,
  folderName,
  selectedDocuments,
  onSelectionChange,
  onWeightChange,
  onReupload
}) => {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState('');
  const [selectAll, setSelectAll] = useState(false);
  const [reuploadingId, setReuploadingId] = useState<string | null>(null); // 正在重新上传的文档ID
  const fileInputRef = React.useRef<HTMLInputElement>(null); // 文件输入引用

  // 获取文件夹下的所有文档
  useEffect(() => {
    if (ksFolderId) {
      fetchDocuments();
    }
  }, [ksFolderId]);

  /**
   * 解析文档状态
   * 基于KS2 API返回的字段：active_version.system_metadata.pipeline_state.status
   * 四种状态映射：
   * - completed -> 就绪
   * - processing -> 解析中
   * - pending -> 等待解析
   * - failed -> 解析失败
   */
  const parseDocumentStatus = (doc: any): { 
    status: string; 
    statusColor: string; 
    selectable: boolean; 
    progress?: number;
    ksStatus: string;
  } => {
    // 获取处理状态（小写）
    // 正确的字段路径：active_version.system_metadata.pipeline_state.status
    const pipelineState = doc.active_version?.system_metadata?.pipeline_state;
    const ksStatus = (pipelineState?.status || '').toLowerCase();

    // 获取处理进度（如果有）
    const progress = pipelineState?.chunks_processed || 0;

    // 根据KS状态映射到培训系统状态
    switch (ksStatus) {
      case 'completed':
        return { 
          status: '就绪', 
          statusColor: 'bg-green-50 text-green-700', 
          selectable: true,
          ksStatus: 'completed'
        };
      
      case 'processing':
        return {
          status: progress > 0 ? `解析中 ${Math.round(progress)}%` : '解析中',
          statusColor: 'bg-blue-50 text-blue-700',
          selectable: false,
          progress,
          ksStatus: 'processing'
        };
      
      case 'pending':
        return { 
          status: '等待解析', 
          statusColor: 'bg-yellow-50 text-yellow-700', 
          selectable: false,
          ksStatus: 'pending'
        };
      
      case 'failed':
        return { 
          status: '解析失败', 
          statusColor: 'bg-red-50 text-red-700', 
          selectable: false,
          ksStatus: 'failed'
        };
      
      default:
        // 默认状态：等待解析
        return { 
          status: '等待解析', 
          statusColor: 'bg-yellow-50 text-yellow-700', 
          selectable: false,
          ksStatus: 'unknown'
        };
    }
  };

  /**
   * 提取页数
   * 基于KS2 API返回的active_version.system_metadata.total_pages字段
   */
  const extractPageCount = (doc: any): number => {
    // 优先从active_version.system_metadata获取
    const systemTotalPages = doc.active_version?.system_metadata?.total_pages;
    if (systemTotalPages !== undefined && systemTotalPages !== null && systemTotalPages > 0) {
      return systemTotalPages;
    }

    // 从document_version_metadata获取（兼容旧格式）
    if (doc.active_version?.document_version_metadata) {
      const metadata = doc.active_version.document_version_metadata;
      const dvNumPages = metadata.num_pages ?? metadata.page_count ?? metadata.total_pages;
      if (dvNumPages !== undefined && dvNumPages !== null && dvNumPages > 0) {
        return dvNumPages;
      }
    }

    // 从document_metadata获取（兼容旧格式）
    if (doc.document_metadata) {
      const dmNumPages = doc.document_metadata.num_pages ?? doc.document_metadata.page_count ?? doc.document_metadata.total_pages;
      if (dmNumPages !== undefined && dmNumPages !== null && dmNumPages > 0) {
        return dmNumPages;
      }
    }

    // 直接从文档对象获取
    const docNumPages = doc.num_pages ?? doc.page_count ?? doc.total_pages;
    if (docNumPages !== undefined && docNumPages !== null && docNumPages > 0) {
      return docNumPages;
    }

    return 0;
  };

  const fetchDocuments = async () => {
    setLoading(true);
    try {
      let folderMetadataId: string | undefined;

      // 如果提供了文件夹名称，使用搜索API获取 folder_id
      if (folderName && folderName.trim() !== '') {
        console.log('=== 使用搜索API获取文件夹信息 ===');
        console.log(`文件夹名称: ${folderName}`);

        try {
          const normalizedFolderName = folderName.trim();
          const folders = await knowledgeStackService.searchFolderByName(normalizedFolderName, 5);
          console.log(`搜索结果: ${folders.length} 个文件夹`);

          // KS 会去掉文件夹名首尾空白，这里必须 trim 后比较；
          // 优先选择培训课程根目录下的文件夹，避免匹配到嵌套重复目录。
          const trainingRootId = knowledgeStackService.getTrainingCoursePathPartId();
          const targetFolder =
            folders.find(
              (f: any) =>
                (f.name || '').trim() === normalizedFolderName &&
                f.parent_path_part_id === trainingRootId
            ) ||
            folders.find((f: any) => (f.name || '').trim() === normalizedFolderName);

          if (targetFolder) {
            folderMetadataId = targetFolder.id;
            console.log(`找到目标文件夹:`);
            console.log(`  folder_id: ${targetFolder.id}`);
            console.log(`  path_part_id: ${targetFolder.path_part_id}`);
          } else {
            console.log(`搜索未返回精确匹配的文件夹，将使用 path_part_id 方式获取内容`);
          }
        } catch (error) {
          console.error('搜索文件夹失败:', error);
          console.log('将尝试使用 path_part_id 方式');
        }
      } else {
        console.log('未提供文件夹名称，将使用 path_part_id 方式');
      }

      // 调用 KnowledgeStack API 获取文件夹内容
      // 如果提供了 folderMetadataId，将直接使用它获取内容（更高效）
      // 传入 folderName 以优化文件夹查找
      const contents = await knowledgeStackService.listFolderContents(
        ksFolderId,
        'all',
        folderMetadataId,
        folderName
      );

      // 处理不同的 API 响应结构
      let itemsArray: any[] = [];

      if (Array.isArray(contents)) {
        itemsArray = contents;
      } else if (contents && typeof contents === 'object') {
        if (contents.items && Array.isArray(contents.items)) {
          itemsArray = contents.items;
        } else if (contents.documents && Array.isArray(contents.documents)) {
          itemsArray = contents.documents;
        } else if (contents.results && Array.isArray(contents.results)) {
          itemsArray = contents.results;
        }
      }

      // 过滤出文档类型的内容（part_type === 'DOCUMENT'）
      const documentsArray = itemsArray.filter((item: any) =>
        item.part_type === 'DOCUMENT' || item.type === 'DOCUMENT'
      );

      console.log(`=== 获取到 ${documentsArray.length} 个文档 ===`);

      // 处理文档数据
      const documentList: Document[] = documentsArray.map((doc: any) => {
        const { status, statusColor, selectable, progress, ksStatus } = parseDocumentStatus(doc);
        const pageCount = extractPageCount(doc);

        // 调试：打印第一个文档的完整结构
        if (documentsArray.indexOf(doc) === 0) {
          console.log('=== 完整文档对象结构 ===');
          console.log(JSON.stringify(doc, null, 2));
          console.log('========================');
        }

        return {
          id: doc.id,
          name: doc.name || doc.title || '未命名文档',
          status,
          statusColor,
          pageCount,
          lastUpdated: doc.updated_at || doc.created_at || new Date().toISOString(),
          selected: selectedDocuments.includes(doc.id),
          weight: 1,
          selectable,
          processingProgress: progress,
          ksStatus
        };
      });

      setDocuments(documentList);
    } catch (error) {
      console.error('Failed to fetch documents:', error);
    } finally {
      setLoading(false);
    }
  };

  // 处理文档选择
  const handleDocumentToggle = (documentId: string) => {
    const doc = documents.find(d => d.id === documentId);
    if (!doc || !doc.selectable) return;

    const newSelection = selectedDocuments.includes(documentId)
      ? selectedDocuments.filter(id => id !== documentId)
      : [...selectedDocuments, documentId];

    // 获取新选择的文档的详细信息
    const selectedDocumentDetails = documents
      .filter(d => newSelection.includes(d.id))
      .map(d => ({ id: d.id, name: d.name }));

    onSelectionChange(newSelection, selectedDocumentDetails);

    // 更新文档状态
    setDocuments(prev => prev.map(d =>
      d.id === documentId ? { ...d, selected: !d.selected } : d
    ));

    // 更新全选状态
    setSelectAll(newSelection.length === documents.filter(d => d.selectable).length);
  };

  // 处理全选
  const handleSelectAll = () => {
    const selectableDocs = documents.filter(doc => doc.selectable);
    const newSelectAll = !selectAll;
    setSelectAll(newSelectAll);

    const newSelection = newSelectAll
      ? selectableDocs.map(doc => doc.id)
      : [];

    // 获取选择的文档的详细信息
    const selectedDocumentDetails = selectableDocs
      .map(doc => ({ id: doc.id, name: doc.name }));

    onSelectionChange(newSelection, selectedDocumentDetails);

    // 更新文档状态
    setDocuments(prev => prev.map(doc => ({
      ...doc,
      selected: newSelectAll && doc.selectable
    })));
  };

  // 处理权重变化
  const handleWeightChange = (documentId: string, weight: number) => {
    onWeightChange(documentId, weight);

    // 更新文档权重
    setDocuments(prev => prev.map(doc =>
      doc.id === documentId ? { ...doc, weight } : doc
    ));
  };

  // 处理重新上传按钮点击
  const handleReuploadClick = (doc: Document) => {
    if (doc.ksStatus === 'failed' && fileInputRef.current) {
      // 存储当前要重新上传的文档ID
      fileInputRef.current.dataset.documentId = doc.id;
      fileInputRef.current.click();
    }
  };

  // 处理文件选择
  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    const documentId = fileInputRef.current?.dataset.documentId;

    if (!file || !documentId || !onReupload) {
      return;
    }

    try {
      setReuploadingId(documentId);

      // 调用父组件的重新上传回调
      await onReupload(documentId, file);

      // 重新获取文档列表
      await fetchDocuments();

      // 清空文件输入
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
        delete fileInputRef.current.dataset.documentId;
      }
    } catch (error) {
      console.error('重新上传失败:', error);
      alert('重新上传失败，请重试');
    } finally {
      setReuploadingId(null);
    }
  };

  // 过滤文档
  const filteredDocuments = documents.filter(doc =>
    doc.name.toLowerCase().includes(filter.toLowerCase())
  );

  // 获取状态徽章样式
  const getStatusBadgeClass = (statusColor: string) => {
    return `px-2 py-0.5 text-xs rounded-full ${statusColor}`;
  };

  return (
    <div className="space-y-4">
      {/* 隐藏的文件输入 - 用于重新上传 */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.webp"
        onChange={handleFileSelect}
        style={{ display: 'none' }}
      />

      {/* 文档选择器标题和过滤 */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h3 className="text-lg font-semibold text-gray-800">选择出题文档</h3>

        <div className="flex gap-3 w-full sm:w-auto">
          {/* 搜索框 */}
          <div className="relative flex-1 sm:flex-initial">
            <input
              type="text"
              placeholder="搜索文档..."
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-primary focus:outline-none text-sm"
            />
            <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"></i>
          </div>

          {/* 全选按钮 */}
          <button
            onClick={handleSelectAll}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md text-sm font-medium hover:bg-gray-200 transition-colors"
          >
            {selectAll ? '取消全选' : '全选'}
          </button>
        </div>
      </div>

      {/* 文档列表 */}
      <div className="border border-gray-200 rounded-lg overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-32">
            <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-primary"></div>
          </div>
        ) : filteredDocuments.length === 0 ? (
          <div className="flex items-center justify-center h-32 text-gray-500">
            {filter ? '没有找到匹配的文档' : '该文件夹下没有文档'}
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {filteredDocuments.map((doc) => (
              <div
                key={doc.id}
                className={`p-5 flex items-center justify-between hover:bg-gray-50 transition-colors rounded-lg mx-2 my-1 ${
                  !doc.selectable ? 'opacity-75' : ''
                }`}
              >
                {/* 文档信息 */}
                <div className="flex items-center gap-4 flex-1">
                  {/* 选择框 */}
                  <input
                    type="checkbox"
                    checked={doc.selected}
                    onChange={() => handleDocumentToggle(doc.id)}
                    disabled={!doc.selectable}
                    className="w-4 h-4 text-primary focus:ring-primary border-gray-300 rounded disabled:opacity-50"
                    title={!doc.selectable ? '文档尚未就绪，无法选择' : ''}
                  />

                  {/* 文档详情 */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 flex-wrap">
                      <h4 className="font-medium text-gray-900 truncate">{doc.name}</h4>
                      <span className={getStatusBadgeClass(doc.statusColor)}>
                        {doc.status}
                      </span>
                      {/* 重新上传按钮 - 仅对解析失败状态显示 */}
                      {doc.ksStatus === 'failed' && (
                        <button
                          onClick={() => handleReuploadClick(doc)}
                          disabled={!onReupload || reuploadingId === doc.id}
                          className={`px-3 py-1 text-xs rounded-md flex items-center gap-1 border transition-colors ${
                            reuploadingId === doc.id
                              ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-wait'
                              : onReupload 
                                ? 'bg-red-100 text-red-700 hover:bg-red-200 border-red-200 cursor-pointer' 
                                : 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                          }`}
                          title={onReupload ? "重新上传文档" : "重新上传功能未配置"}
                        >
                          {reuploadingId === doc.id ? (
                            <>
                              <i className="fas fa-spinner fa-spin"></i>
                              上传中...
                            </>
                          ) : (
                            <>
                              <i className="fas fa-redo"></i>
                              重新上传
                            </>
                          )}
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-6 mt-2 text-sm text-gray-500">
                      <span className="flex items-center gap-1">
                        <i className="far fa-file-alt"></i>
                        <span>{doc.pageCount > 0 ? `${doc.pageCount} 页` : '页数未知'}</span>
                      </span>
                      <span className="flex items-center gap-1">
                        <i className="far fa-clock"></i>
                        <span>{new Date(doc.lastUpdated).toLocaleDateString()}</span>
                      </span>
                    </div>
                    {/* 处理进度条 - 仅对解析中状态显示 */}
                    {doc.ksStatus === 'processing' && doc.processingProgress !== undefined && doc.processingProgress > 0 && doc.processingProgress < 100 && (
                      <div className="mt-2">
                        <div className="w-32 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-blue-500 rounded-full transition-all duration-300"
                            style={{ width: `${doc.processingProgress}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* 权重设置 */}
                <div className="flex items-center gap-3 ml-6">
                  <label className="text-sm text-gray-600 whitespace-nowrap">权重:</label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={doc.weight}
                    onChange={(e) => handleWeightChange(doc.id, parseInt(e.target.value) || 1)}
                    disabled={!doc.selected}
                    className="w-20 px-3 py-1.5 border border-gray-200 rounded-md text-sm focus:ring-1 focus:ring-primary focus:outline-none disabled:bg-gray-100"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 状态说明 - 只显示四种状态 */}
      <div className="mt-4 p-4 bg-gray-50 rounded-lg text-sm text-gray-600">
        <div className="font-medium mb-3">文档状态说明：</div>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className="px-2 py-0.5 text-xs rounded-full bg-green-50 text-green-700">就绪</span>
            <span>可用于出题</span>
          </div>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className="px-2 py-0.5 text-xs rounded-full bg-blue-50 text-blue-700">解析中</span>
            <span>正在处理</span>
          </div>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className="px-2 py-0.5 text-xs rounded-full bg-yellow-50 text-yellow-700">等待解析</span>
            <span>等待处理</span>
          </div>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className="px-2 py-0.5 text-xs rounded-full bg-red-50 text-red-700">解析失败</span>
            <span>处理失败，可点击"重新上传"按钮重新上传</span>
          </div>
        </div>
      </div>

      {/* 权重解释 */}
      <div className="mt-2 text-xs text-gray-500">
        <i className="fas fa-info-circle mr-1"></i>
        权重说明：权重越高的文档，生成的题目数量越多。系统会根据文档的相对权重比例来分配题目数量。
      </div>
    </div>
  );
};

export default DocumentSelector;
