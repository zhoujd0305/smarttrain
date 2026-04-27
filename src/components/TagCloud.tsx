import React, { useState, useEffect, useCallback } from 'react';
import { tagApi } from '../../services/apiService';
import type { Tag } from '../../types';

interface TagCloudProps {
  onTagClick?: (tag: Tag) => void;
  selectedTagIds?: string[];
  maxDisplay?: number;
  className?: string;
}

export const TagCloud: React.FC<TagCloudProps> = ({
  onTagClick,
  selectedTagIds = [],
  maxDisplay = 20,
  className = ''
}) => {
  const [tags, setTags] = useState<Tag[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const loadPopularTags = useCallback(async () => {
    setIsLoading(true);
    try {
      const popularTags = await tagApi.getPopularTags(maxDisplay);
      setTags(Array.isArray(popularTags) ? popularTags : []);
    } catch (error) {
      console.error('Failed to load popular tags:', error);
      setTags([]);
    } finally {
      setIsLoading(false);
    }
  }, [maxDisplay]);

  useEffect(() => {
    loadPopularTags();
  }, [loadPopularTags]);

  if (isLoading) {
    return (
      <div className={`flex items-center justify-center py-4 ${className}`}>
        <i className="fas fa-spinner fa-spin text-gray-400"></i>
      </div>
    );
  }

  if (tags.length === 0) {
    return null;
  }

  // 计算标签大小（基于使用次数）
  const maxUsage = Math.max(...tags.map(t => t.usageCount), 1);
  const minUsage = Math.min(...tags.map(t => t.usageCount), 0);
  const usageRange = maxUsage - minUsage || 1;

  const getTagSize = (usageCount: number) => {
    const ratio = (usageCount - minUsage) / usageRange;
    // 字体大小范围: 12px - 18px
    return 12 + ratio * 6;
  };

  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {tags.map(tag => {
        const isSelected = selectedTagIds.includes(tag.id);
        const fontSize = getTagSize(tag.usageCount);
        
        return (
          <button
            key={tag.id}
            onClick={() => onTagClick?.(tag)}
            className={`
              inline-flex items-center px-3 py-1.5 rounded-full
              transition-all duration-200 ease-in-out
              hover:scale-105 hover:shadow-md
              ${isSelected 
                ? 'ring-2 ring-offset-1' 
                : 'hover:opacity-90'
              }
            `}
            style={{
              backgroundColor: isSelected ? tag.color : `${tag.color}15`,
              color: isSelected ? '#ffffff' : tag.color,
              border: `1px solid ${isSelected ? tag.color : `${tag.color}30`}`,
              fontSize: `${fontSize}px`,
              fontWeight: isSelected ? 600 : 400,
            }}
          >
            <span>{tag.name}</span>
            <span 
              className="ml-1.5 text-xs opacity-70"
              style={{ color: isSelected ? '#ffffff' : tag.color }}
            >
              {tag.usageCount}
            </span>
          </button>
        );
      })}
    </div>
  );
};

// 标签过滤器组件
interface TagFilterProps {
  selectedTags: Tag[];
  onTagSelect: (tag: Tag) => void;
  onTagRemove: (tagId: string) => void;
  onClearAll: () => void;
  className?: string;
  isVisible?: boolean;
}

export const TagFilter: React.FC<TagFilterProps> = ({
  selectedTags,
  onTagSelect,
  onTagRemove,
  onClearAll,
  className = '',
  isVisible = true
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [dataKey, setDataKey] = useState(0);

  // 当面板显示时，强制刷新数据
  useEffect(() => {
    if (isVisible) {
      setDataKey(prev => prev + 1);
    }
  }, [isVisible]);

  return (
    <div className={`bg-white rounded-lg shadow-sm border border-gray-200 p-4 ${className}`}>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-medium text-gray-700">
          <i className="fas fa-tags mr-2 text-blue-500"></i>
          热门标签
        </h3>
        {selectedTags.length > 0 && (
          <button
            onClick={onClearAll}
            className="text-xs text-gray-500 hover:text-red-500 transition-colors"
          >
            清除全部
          </button>
        )}
      </div>

      {/* 已选标签 */}
      {selectedTags.length > 0 && (
        <div className="mb-4 p-3 bg-blue-50 rounded-lg">
          <div className="text-xs text-gray-500 mb-2">已选标签:</div>
          <div className="flex flex-wrap gap-2">
            {selectedTags.map(tag => (
              <span
                key={tag.id}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium"
                style={{ 
                  backgroundColor: tag.color,
                  color: '#ffffff'
                }}
              >
                {tag.name}
                <button
                  onClick={() => onTagRemove(tag.id)}
                  className="ml-1 hover:opacity-70"
                >
                  <i className="fas fa-times"></i>
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* 标签云 */}
      <div className={`transition-all duration-300 overflow-hidden ${isExpanded ? '' : 'max-h-32'}`}>
        <TagCloud
          key={dataKey}
          onTagClick={onTagSelect}
          selectedTagIds={selectedTags.map(t => t.id)}
          maxDisplay={isExpanded ? 50 : 15}
        />
      </div>

      {/* 展开/收起按钮 */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full mt-3 py-2 text-xs text-gray-500 hover:text-blue-600 
                   border-t border-gray-100 transition-colors flex items-center justify-center gap-1"
      >
        <i className={`fas fa-chevron-${isExpanded ? 'up' : 'down'}`}></i>
        {isExpanded ? '收起' : '展开更多'}
      </button>
    </div>
  );
};

// 课程标签展示组件
interface CourseTagsDisplayProps {
  tags: Tag[];
  maxDisplay?: number;
  className?: string;
  onTagClick?: (tag: Tag) => void;
}

export const CourseTagsDisplay: React.FC<CourseTagsDisplayProps> = ({
  tags,
  maxDisplay = 3,
  className = '',
  onTagClick
}) => {
  if (!tags || tags.length === 0) {
    return null;
  }

  const displayTags = tags.slice(0, maxDisplay);
  const remainingCount = tags.length - maxDisplay;

  return (
    <div className={`flex flex-wrap gap-1.5 ${className}`}>
      {displayTags.map(tag => (
        <button
          key={tag.id}
          onClick={() => onTagClick?.(tag)}
          className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium
                     transition-all hover:opacity-80 hover:scale-105"
          style={{
            backgroundColor: `${tag.color}20`,
            color: tag.color,
            border: `1px solid ${tag.color}40`
          }}
        >
          {tag.name}
        </button>
      ))}
      {remainingCount > 0 && (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs 
                         bg-gray-100 text-gray-500">
          +{remainingCount}
        </span>
      )}
    </div>
  );
};

export default TagCloud;
