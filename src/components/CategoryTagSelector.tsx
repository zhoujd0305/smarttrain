import React, { useState, useEffect, useRef } from 'react';
import { tagApi } from '../../services/apiService';
import type { Tag } from '../../types';

interface CategoryTagSelectorProps {
  selectedTagIds: string[];
  onChange: (tagIds: string[]) => void;
  className?: string;
  maxTags?: number;
}

export const CategoryTagSelector: React.FC<CategoryTagSelectorProps> = ({
  selectedTagIds,
  onChange,
  className = '',
  maxTags = 3
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [openUpwards, setOpenUpwards] = useState(false);
  const [allTags, setAllTags] = useState<Tag[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // 当组件靠近视口底部（例如新建课程弹窗的最后一个字段）时，
  // 下拉面板改为向上展开，避免遮住弹窗底部的“保存”按钮。
  const toggleExpanded = () => {
    if (!isExpanded && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const estimatedPanelHeight = 360;
      setOpenUpwards(window.innerHeight - rect.bottom < estimatedPanelHeight);
    }
    setIsExpanded(prev => !prev);
  };

  // 加载所有标签
  useEffect(() => {
    const loadTags = async () => {
      setIsLoading(true);
      try {
        const tags = await tagApi.getAllTags({ limit: 100 });
        if (Array.isArray(tags)) {
          setAllTags(tags);
        }
      } catch (error) {
        console.error('Failed to load tags:', error);
      } finally {
        setIsLoading(false);
      }
    };
    loadTags();
  }, []);

  // 切换标签选择状态
  const toggleTag = (tagId: string) => {
    if (selectedTagIds.includes(tagId)) {
      // 取消选择
      onChange(selectedTagIds.filter(id => id !== tagId));
    } else {
      // 添加选择（检查是否超过最大数量）
      if (selectedTagIds.length >= maxTags) {
        return;
      }
      onChange([...selectedTagIds, tagId]);
    }
  };

  // 获取已选标签的详细信息
  const selectedTags = allTags.filter(tag => selectedTagIds.includes(tag.id));

  // 获取未选标签的详细信息
  const unselectedTags = allTags.filter(tag => !selectedTagIds.includes(tag.id));

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* 已选标签显示 */}
      <div
        onClick={toggleExpanded}
        className="flex items-center justify-between p-3 bg-white border border-gray-200 rounded-lg cursor-pointer hover:border-blue-400 transition-colors"
      >
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-gray-600">已选标签:</span>
          {selectedTags.length > 0 ? (
            selectedTags.map(tag => (
              <span
                key={tag.id}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium text-white"
                style={{ backgroundColor: tag.color || '#6B7280' }}
              >
                {tag.name}
              </span>
            ))
          ) : (
            <span className="text-gray-400 text-sm">请选择标签（0-{maxTags}个）</span>
          )}
        </div>
        <i className={`fas fa-chevron-down text-gray-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`}></i>
      </div>

      {/* 下拉选择面板 */}
      {isExpanded && (
        <div
          className={`absolute z-50 w-full bg-white rounded-lg shadow-lg border border-gray-200 p-4 animate-fade-in max-h-80 overflow-y-auto ${
            openUpwards ? 'bottom-full mb-2' : 'top-full mt-2'
          }`}
        >
          {isLoading ? (
            <div className="text-center py-4 text-gray-500">
              <i className="fas fa-spinner fa-spin mr-2"></i>
              加载中...
            </div>
          ) : (
            <>
              {/* 已选标签区域 */}
              {selectedTags.length > 0 && (
                <div className="mb-4">
                  <div className="text-xs text-gray-500 mb-2 flex items-center justify-between">
                    <span>已选择 ({selectedTags.length}/{maxTags})</span>
                    <button
                      type="button"
                      onClick={() => onChange([])}
                      className="text-blue-500 hover:text-blue-700 text-xs"
                    >
                      清空
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {selectedTags.map(tag => (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => toggleTag(tag.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium text-white shadow-md hover:opacity-90 transition-all"
                        style={{ backgroundColor: tag.color || '#6B7280' }}
                      >
                        <i className="fas fa-check text-xs"></i>
                        {tag.name}
                        <i className="fas fa-times ml-1 text-xs hover:opacity-70"></i>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 可选标签区域 */}
              {unselectedTags.length > 0 && (
                <div>
                  <div className="text-xs text-gray-500 mb-2">
                    可选标签 {selectedTags.length >= maxTags && (
                      <span className="text-orange-500 ml-1">(已达上限)</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {unselectedTags.map(tag => (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => toggleTag(tag.id)}
                        disabled={selectedTags.length >= maxTags}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium transition-all ${
                          selectedTags.length >= maxTags
                            ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        }`}
                      >
                        <i 
                          className="fas fa-tag text-xs"
                          style={{ color: tag.color || '#6B7280' }}
                        ></i>
                        {tag.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 空状态 */}
              {allTags.length === 0 && (
                <div className="text-center py-4 text-gray-500">
                  <i className="fas fa-inbox mr-2"></i>
                  暂无标签，请先在标签管理中创建
                </div>
              )}

              {/* 无可选标签提示 */}
              {allTags.length > 0 && unselectedTags.length === 0 && selectedTags.length > 0 && (
                <div className="text-center py-2 text-gray-400 text-sm">
                  已选择所有标签
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* 提示文字 */}
      <p className="text-xs text-gray-500 mt-2 flex items-center gap-1">
        <i className="fas fa-info-circle text-blue-500"></i>
        每门课程可选择 0-{maxTags} 个标签，便于学员筛选和学习
        {selectedTagIds.length >= maxTags && (
          <span className="text-orange-500 ml-1">（已达上限）</span>
        )}
      </p>
    </div>
  );
};

export default CategoryTagSelector;
