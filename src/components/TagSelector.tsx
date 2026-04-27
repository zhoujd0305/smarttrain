import React, { useState, useEffect, useRef, useCallback } from 'react';
import { tagApi } from '../../services/apiService';
import type { Tag } from '../../types';

interface TagSelectorProps {
  selectedTags: Tag[];
  onChange: (tags: Tag[]) => void;
  maxTags?: number;
  placeholder?: string;
  allowCreate?: boolean;
  className?: string;
}

const PRESET_COLORS = [
  '#3B82F6', // blue
  '#EF4444', // red
  '#10B981', // green
  '#F59E0B', // yellow
  '#8B5CF6', // purple
  '#EC4899', // pink
  '#06B6D4', // cyan
  '#F97316', // orange
  '#84CC16', // lime
  '#6366F1', // indigo
];

export const TagSelector: React.FC<TagSelectorProps> = ({
  selectedTags,
  onChange,
  maxTags = 10,
  placeholder = '搜索或创建标签...',
  allowCreate = true,
  className = ''
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [availableTags, setAvailableTags] = useState<Tag[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showCreateConfirm, setShowCreateConfirm] = useState(false);
  const [selectedColor, setSelectedColor] = useState(PRESET_COLORS[0]);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // 加载可用标签
  const loadTags = useCallback(async (search?: string) => {
    setIsLoading(true);
    try {
      const tags = await tagApi.getAllTags({
        search: search || undefined,
        limit: 20,
        sortBy: 'usageCount'
      });
      setAvailableTags(Array.isArray(tags) ? tags : []);
    } catch (error) {
      console.error('Failed to load tags:', error);
      setAvailableTags([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // 初始加载热门标签
  useEffect(() => {
    if (isOpen) {
      loadTags();
    }
  }, [isOpen, loadTags]);

  // 搜索时重新加载
  useEffect(() => {
    const timer = setTimeout(() => {
      if (isOpen) {
        loadTags(searchQuery);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, isOpen, loadTags]);

  // 点击外部关闭
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setShowCreateConfirm(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 添加标签
  const handleAddTag = (tag: Tag) => {
    if (selectedTags.length >= maxTags) return;
    if (selectedTags.find(t => t.id === tag.id)) return;
    
    onChange([...selectedTags, tag]);
    setSearchQuery('');
    setIsOpen(false);
  };

  // 移除标签
  const handleRemoveTag = (tagId: string) => {
    onChange(selectedTags.filter(t => t.id !== tagId));
  };

  // 创建新标签
  const handleCreateTag = async () => {
    if (!searchQuery.trim()) return;
    
    try {
      const result = await tagApi.createTag(searchQuery.trim(), selectedColor);
      if (result.tag) {
        handleAddTag(result.tag);
        setShowCreateConfirm(false);
        setSelectedColor(PRESET_COLORS[0]);
      }
    } catch (error: any) {
      // 如果标签已存在，直接使用现有标签
      if (error.response?.status === 409 && error.response?.data?.tag) {
        handleAddTag(error.response.data.tag);
        setShowCreateConfirm(false);
      } else {
        console.error('Failed to create tag:', error);
      }
    }
  };

  // 过滤已选标签
  const filteredTags = availableTags.filter(
    tag => !selectedTags.find(st => st.id === tag.id)
  );

  // 检查是否可以创建新标签
  const canCreate = allowCreate && 
    searchQuery.trim() && 
    !availableTags.find(t => t.name.toLowerCase() === searchQuery.trim().toLowerCase());

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* 已选标签显示区域 */}
      <div
        className="min-h-[42px] w-full rounded-lg border border-gray-300 bg-white px-3 py-2 cursor-text focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-200 transition-all"
        onClick={() => {
          setIsOpen(true);
          inputRef.current?.focus();
        }}
      >
        <div className="flex flex-wrap gap-2 items-center">
          {selectedTags.map(tag => (
            <span
              key={tag.id}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-sm font-medium transition-all hover:opacity-80"
              style={{ backgroundColor: `${tag.color}20`, color: tag.color, border: `1px solid ${tag.color}40` }}
            >
              {tag.name}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleRemoveTag(tag.id);
                }}
                className="ml-1 hover:opacity-70 focus:outline-none"
              >
                <i className="fas fa-times text-xs"></i>
              </button>
            </span>
          ))}
          {selectedTags.length < maxTags && (
            <input
              ref={inputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setIsOpen(true)}
              placeholder={selectedTags.length === 0 ? placeholder : ''}
              className="flex-1 min-w-[120px] outline-none text-sm bg-transparent"
            />
          )}
        </div>
      </div>

      {/* 下拉选择框 */}
      {isOpen && (
        <div className="absolute z-50 mt-1 w-full bg-white rounded-lg shadow-lg border border-gray-200 max-h-80 overflow-hidden">
          {/* 搜索提示 */}
          {searchQuery && (
            <div className="px-3 py-2 text-xs text-gray-500 border-b border-gray-100">
              搜索: "{searchQuery}"
            </div>
          )}

          {/* 标签列表 */}
          <div className="max-h-48 overflow-y-auto">
            {isLoading ? (
              <div className="px-3 py-4 text-center text-gray-500">
                <i className="fas fa-spinner fa-spin mr-2"></i>
                加载中...
              </div>
            ) : filteredTags.length > 0 ? (
              filteredTags.map(tag => (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => handleAddTag(tag)}
                  className="w-full px-3 py-2 flex items-center gap-2 hover:bg-gray-50 transition-colors text-left"
                >
                  <span
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: tag.color }}
                  ></span>
                  <span className="flex-1 text-sm">{tag.name}</span>
                  <span className="text-xs text-gray-400">
                    使用 {tag.usageCount} 次
                  </span>
                </button>
              ))
            ) : (
              <div className="px-3 py-4 text-center text-gray-400 text-sm">
                {searchQuery ? '没有找到匹配的标签' : '暂无可用标签'}
              </div>
            )}
          </div>

          {/* 创建新标签选项 */}
          {canCreate && !showCreateConfirm && (
            <div className="border-t border-gray-100 p-2">
              <button
                type="button"
                onClick={() => setShowCreateConfirm(true)}
                className="w-full px-3 py-2 flex items-center gap-2 text-sm text-blue-600 hover:bg-blue-50 rounded transition-colors"
              >
                <i className="fas fa-plus"></i>
                创建标签 "{searchQuery.trim()}"
              </button>
            </div>
          )}

          {/* 创建确认面板 */}
          {showCreateConfirm && (
            <div className="border-t border-gray-100 p-3">
              <div className="text-sm font-medium mb-2">创建新标签</div>
              <div className="text-sm text-gray-600 mb-3">
                标签名称: <span className="font-medium">{searchQuery.trim()}</span>
              </div>
              <div className="mb-3">
                <div className="text-xs text-gray-500 mb-2">选择颜色:</div>
                <div className="flex flex-wrap gap-2">
                  {PRESET_COLORS.map(color => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setSelectedColor(color)}
                      className={`w-6 h-6 rounded-full transition-all ${
                        selectedColor === color ? 'ring-2 ring-offset-2 ring-gray-400 scale-110' : 'hover:scale-105'
                      }`}
                      style={{ backgroundColor: color }}
                    ></button>
                  ))}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleCreateTag}
                  className="flex-1 px-3 py-1.5 bg-blue-600 text-white text-sm rounded hover:bg-blue-700 transition-colors"
                >
                  创建
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateConfirm(false);
                    setSelectedColor(PRESET_COLORS[0]);
                  }}
                  className="flex-1 px-3 py-1.5 bg-gray-100 text-gray-700 text-sm rounded hover:bg-gray-200 transition-colors"
                >
                  取消
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 标签数量提示 */}
      {selectedTags.length >= maxTags && (
        <div className="mt-1 text-xs text-amber-600">
          <i className="fas fa-exclamation-triangle mr-1"></i>
          最多只能选择 {maxTags} 个标签
        </div>
      )}
    </div>
  );
};

export default TagSelector;
