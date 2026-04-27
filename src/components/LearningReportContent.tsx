import React, { useState, useEffect, useCallback } from 'react';

interface LearningReportContentProps {
  content: string;
  reportId?: string;
  previewLines?: number;
  previewWords?: number;
}

interface ParsedNode {
  type: 'h1' | 'h2' | 'h3' | 'paragraph' | 'list' | 'listItem' | 'emphasis' | 'strong' | 'text' | 'empty';
  content?: string;
  items?: ParsedNode[];
  level?: number;
}

const STORAGE_KEY_PREFIX = 'learning_report_expand_state_';

const LearningReportContent: React.FC<LearningReportContentProps> = ({
  content,
  reportId = 'default',
  previewLines = 8,
  previewWords = 300
}) => {
  // 从 sessionStorage 读取保存的状态
  const getInitialExpandedState = useCallback(() => {
    try {
      const savedState = sessionStorage.getItem(`${STORAGE_KEY_PREFIX}${reportId}`);
      return savedState === 'true';
    } catch {
      return false;
    }
  }, [reportId]);

  const [isExpanded, setIsExpanded] = useState<boolean>(getInitialExpandedState);
  const [isAnimating, setIsAnimating] = useState(false);

  // 当展开状态改变时，保存到 sessionStorage
  useEffect(() => {
    try {
      sessionStorage.setItem(`${STORAGE_KEY_PREFIX}${reportId}`, String(isExpanded));
    } catch (e) {
      console.warn('Failed to save expand state to sessionStorage:', e);
    }
  }, [isExpanded, reportId]);

  const parseMarkdown = (text: string): ParsedNode[] => {
    const lines = text.split('\n');
    const nodes: ParsedNode[] = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmedLine = line.trim();

      if (trimmedLine === '') {
        nodes.push({ type: 'empty' });
        i++;
        continue;
      }

      if (trimmedLine.startsWith('# ') && !trimmedLine.startsWith('## ')) {
        nodes.push({
          type: 'h1',
          content: parseInline(trimmedLine.substring(2).trim())
        });
        i++;
        continue;
      }

      if (trimmedLine.startsWith('## ') && !trimmedLine.startsWith('### ')) {
        nodes.push({
          type: 'h2',
          content: parseInline(trimmedLine.substring(3).trim())
        });
        i++;
        continue;
      }

      if (trimmedLine.startsWith('### ')) {
        nodes.push({
          type: 'h3',
          content: parseInline(trimmedLine.substring(4).trim())
        });
        i++;
        continue;
      }

      if (trimmedLine.match(/^[-*]\s/)) {
        const listItems: ParsedNode[] = [];
        while (i < lines.length) {
          const currentLine = lines[i].trim();
          if (currentLine.match(/^[-*]\s/)) {
            listItems.push({
              type: 'listItem',
              content: parseInline(currentLine.substring(2).trim())
            });
            i++;
          } else if (currentLine === '') {
            i++;
            break;
          } else {
            break;
          }
        }
        nodes.push({ type: 'list', items: listItems });
        continue;
      }

      nodes.push({
        type: 'paragraph',
        content: parseInline(trimmedLine)
      });
      i++;
    }

    return nodes;
  };

  const parseInline = (text: string): string => {
    let result = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    result = result.replace(/__(.+?)__/g, '<strong>$1</strong>');
    result = result.replace(/\*(.+?)\*/g, '<em>$1</em>');
    result = result.replace(/_(.+?)_/g, '<em>$1</em>');
    result = result.replace(/`(.+?)`/g, '<code class="px-1.5 py-0.5 bg-gray-100 text-gray-800 rounded text-sm font-mono">$1</code>');
    return result;
  };

  // 计算预览内容的节点
  const getPreviewNodes = (nodes: ParsedNode[]): ParsedNode[] => {
    const previewNodes: ParsedNode[] = [];
    let lineCount = 0;
    let charCount = 0;

    for (const node of nodes) {
      // 检查是否超过行数限制
      if (lineCount >= previewLines) break;

      // 检查是否超过字符数限制
      if (charCount >= previewWords) break;

      if (node.type === 'empty') {
        previewNodes.push(node);
        lineCount++;
        continue;
      }

      if (node.type === 'h1' || node.type === 'h2' || node.type === 'h3') {
        previewNodes.push(node);
        lineCount += 1;
        charCount += (node.content?.length || 0);
        continue;
      }

      if (node.type === 'paragraph') {
        const contentLength = node.content?.length || 0;
        const remainingChars = previewWords - charCount;

        if (charCount + contentLength > previewWords) {
          // 需要截断段落
          const truncatedContent = node.content?.substring(0, remainingChars) + '...';
          previewNodes.push({
            type: 'paragraph',
            content: truncatedContent
          });
          lineCount += 1;
          charCount += remainingChars;
        } else {
          previewNodes.push(node);
          lineCount += 1;
          charCount += contentLength;
        }
        continue;
      }

      if (node.type === 'list') {
        const items = node.items || [];
        const remainingLines = previewLines - lineCount;
        const remainingChars = previewWords - charCount;

        let listCharCount = 0;
        const previewItems: ParsedNode[] = [];

        for (const item of items) {
          if (previewItems.length >= remainingLines || listCharCount >= remainingChars) {
            break;
          }
          previewItems.push(item);
          listCharCount += (item.content?.length || 0);
        }

        if (previewItems.length > 0) {
          previewNodes.push({
            type: 'list',
            items: previewItems
          });
          lineCount += previewItems.length;
          charCount += listCharCount;
        }
        continue;
      }
    }

    return previewNodes;
  };

  const nodes = parseMarkdown(content);
  const previewNodes = getPreviewNodes(nodes);
  const hasMoreContent = previewNodes.length < nodes.length ||
    (previewNodes.length === nodes.length &&
     JSON.stringify(previewNodes) !== JSON.stringify(nodes));

  const handleToggle = () => {
    setIsAnimating(true);
    setIsExpanded(!isExpanded);
    setTimeout(() => setIsAnimating(false), 300);
  };

  const renderNode = (node: ParsedNode, index: number): React.ReactNode => {
    switch (node.type) {
      case 'h1':
        return (
          <h1
            key={index}
            className="text-2xl md:text-3xl font-bold text-gray-900 mb-6 mt-8 pb-3 border-b-2 border-blue-500"
            dangerouslySetInnerHTML={{ __html: node.content || '' }}
          />
        );

      case 'h2':
        return (
          <h2
            key={index}
            className="text-xl md:text-2xl font-bold text-gray-800 mb-4 mt-6 pb-2 border-b border-gray-200 flex items-center gap-2"
          >
            <span className="w-1.5 h-6 bg-blue-500 rounded-full"></span>
            <span dangerouslySetInnerHTML={{ __html: node.content || '' }} />
          </h2>
        );

      case 'h3':
        return (
          <h3
            key={index}
            className="text-lg md:text-xl font-semibold text-gray-700 mb-3 mt-5 flex items-center gap-2"
          >
            <span className="w-1 h-5 bg-blue-400 rounded-full"></span>
            <span dangerouslySetInnerHTML={{ __html: node.content || '' }} />
          </h3>
        );

      case 'list':
        return (
          <ul key={index} className="space-y-2 my-4 ml-2">
            {node.items?.map((item, itemIndex) => (
              <li
                key={itemIndex}
                className="flex items-start gap-3 text-gray-700 leading-relaxed"
              >
                <span className="w-2 h-2 bg-blue-500 rounded-full mt-2 shrink-0"></span>
                <span
                  className="flex-1"
                  dangerouslySetInnerHTML={{ __html: item.content || '' }}
                />
              </li>
            ))}
          </ul>
        );

      case 'paragraph':
        return (
          <p
            key={index}
            className="text-gray-700 leading-relaxed mb-4 text-base"
            dangerouslySetInnerHTML={{ __html: node.content || '' }}
          />
        );

      case 'empty':
        return <div key={index} className="h-2"></div>;

      default:
        return null;
    }
  };

  const displayNodes = isExpanded ? nodes : previewNodes;

  return (
    <div className="learning-report-content">
      {/* 内容区域 */}
      <div
        className={`overflow-hidden transition-all duration-300 ease-in-out ${
          isAnimating ? 'opacity-80' : 'opacity-100'
        }`}
        style={{
          maxHeight: isExpanded ? 'none' : 'auto'
        }}
      >
        {displayNodes.map((node, index) => renderNode(node, index))}
      </div>

      {/* 展开/收起按钮 */}
      {hasMoreContent && (
        <div className="mt-4 pt-4 border-t border-gray-200">
          <button
            onClick={handleToggle}
            className="group flex items-center justify-center gap-2 w-full md:w-auto px-6 py-3 
                       bg-blue-50 hover:bg-blue-100 text-blue-600 hover:text-blue-700
                       rounded-lg transition-all duration-200 ease-in-out
                       focus:outline-none focus:ring-2 focus:ring-blue-300 focus:ring-offset-2"
            aria-expanded={isExpanded}
            aria-label={isExpanded ? '收起内容' : '展开查看更多'}
          >
            <span className="font-medium text-sm">
              {isExpanded ? '收起内容' : '展开查看更多'}
            </span>
            <i
              className={`fas fa-chevron-down transition-transform duration-300 ease-in-out ${
                isExpanded ? 'rotate-180' : ''
              }`}
            ></i>
          </button>
        </div>
      )}

      {/* 收起状态下的提示 */}
      {!isExpanded && hasMoreContent && (
        <div className="mt-2 text-center">
          <span className="text-xs text-gray-400">
            还有 {nodes.length - previewNodes.length} 部分内容未显示
          </span>
        </div>
      )}
    </div>
  );
};

export default LearningReportContent;
