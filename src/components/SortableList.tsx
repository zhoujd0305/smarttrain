import React, { useState, useCallback, useEffect } from 'react';

export interface ItemActions {
  moveUp: () => void;
  moveDown: () => void;
  moveToTop: () => void;
  moveToBottom: () => void;
}

export interface SortableListProps<T> {
  items: T[];
  onSortChange: (items: T[]) => void;
  onSave: (items: T[]) => Promise<void>;
  renderItem: (item: T, index: number, actions: ItemActions) => React.ReactNode;
  keyExtractor: (item: T) => string;
  title?: string;
  description?: string;
  filterComponent?: React.ReactNode;
  emptyText?: string;
  loading?: boolean;
  saving?: boolean;
  className?: string;
  enableDrag?: boolean;
  enableMoveButtons?: boolean;
  showIndex?: boolean;
  enterSortModeText?: string;
  exitSortModeText?: string;
  saveButtonText?: string;
  cancelButtonText?: string;
}

function SortableList<T>({
  items,
  onSortChange,
  onSave,
  renderItem,
  keyExtractor,
  title = '排序管理',
  description = '拖拽项目调整展示顺序',
  filterComponent,
  emptyText = '暂无数据',
  loading = false,
  saving = false,
  className = '',
  enableDrag = true,
  enableMoveButtons = true,
  showIndex = true,
  enterSortModeText = '进入排序模式',
  exitSortModeText = '退出排序模式',
  saveButtonText = '保存排序',
  cancelButtonText = '取消',
}: SortableListProps<T>) {
  const [isSortMode, setIsSortMode] = useState(false);
  const [draggedItem, setDraggedItem] = useState<T | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [hasChanges, setHasChanges] = useState(false);
  const [localItems, setLocalItems] = useState<T[]>(items);

  useEffect(() => {
    setLocalItems(items);
  }, [items]);

  const handleDragStart = useCallback((item: T) => {
    if (!isSortMode || !enableDrag) return;
    setDraggedItem(item);
  }, [isSortMode, enableDrag]);

  const handleDragOver = useCallback((e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (!isSortMode || !enableDrag || !draggedItem) return;
    setDragOverIndex(index);
  }, [isSortMode, enableDrag, draggedItem]);

  const handleDrop = useCallback((e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    if (!isSortMode || !enableDrag || !draggedItem) return;

    const draggedIndex = localItems.findIndex(
      (item) => keyExtractor(item) === keyExtractor(draggedItem)
    );

    if (draggedIndex === -1 || draggedIndex === targetIndex) {
      setDragOverIndex(null);
      setDraggedItem(null);
      return;
    }

    const newItems = [...localItems];
    newItems.splice(draggedIndex, 1);
    newItems.splice(targetIndex, 0, draggedItem);

    setLocalItems(newItems);
    onSortChange(newItems);
    setHasChanges(true);
    setDragOverIndex(null);
    setDraggedItem(null);
  }, [isSortMode, enableDrag, draggedItem, localItems, keyExtractor, onSortChange]);

  const handleDragEnd = useCallback(() => {
    setDraggedItem(null);
    setDragOverIndex(null);
  }, []);

  const moveItem = useCallback((fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= localItems.length) return;

    const newItems = [...localItems];
    const [movedItem] = newItems.splice(fromIndex, 1);
    newItems.splice(toIndex, 0, movedItem);

    setLocalItems(newItems);
    onSortChange(newItems);
    setHasChanges(true);
  }, [localItems, onSortChange]);

  const moveToTop = useCallback((index: number) => {
    if (index <= 0) return;
    moveItem(index, 0);
  }, [moveItem]);

  const moveToBottom = useCallback((index: number) => {
    if (index >= localItems.length - 1) return;
    moveItem(index, localItems.length - 1);
  }, [moveItem, localItems.length]);

  const moveUp = useCallback((index: number) => {
    if (index <= 0) return;
    moveItem(index, index - 1);
  }, [moveItem]);

  const moveDown = useCallback((index: number) => {
    if (index >= localItems.length - 1) return;
    moveItem(index, index + 1);
  }, [moveItem, localItems.length]);

  const handleEnterSortMode = useCallback(() => {
    setIsSortMode(true);
    setHasChanges(false);
  }, []);

  const handleExitSortMode = useCallback(() => {
    if (hasChanges) {
      if (!window.confirm('您有未保存的更改，确定要退出排序模式吗？')) {
        return;
      }
    }
    setIsSortMode(false);
    setLocalItems(items);
    setHasChanges(false);
    onSortChange(items);
  }, [hasChanges, items, onSortChange]);

  const handleSave = useCallback(async () => {
    try {
      await onSave(localItems);
      setHasChanges(false);
      setIsSortMode(false);
    } catch (error) {
      console.error('Failed to save sort order:', error);
    }
  }, [localItems, onSave]);

  const handleCancel = useCallback(() => {
    if (hasChanges) {
      if (!window.confirm('您有未保存的更改，确定要取消吗？')) {
        return;
      }
    }
    setLocalItems(items);
    setHasChanges(false);
    setIsSortMode(false);
    onSortChange(items);
  }, [hasChanges, items, onSortChange]);

  const getItemActions = (index: number): ItemActions => ({
    moveUp: () => moveUp(index),
    moveDown: () => moveDown(index),
    moveToTop: () => moveToTop(index),
    moveToBottom: () => moveToBottom(index),
  });

  return (
    <div className={`flex flex-col h-full bg-white rounded-xl shadow-sm overflow-hidden ${className}`} style={{ border: '1px solid rgba(196, 30, 58, 0.1)' }}>
      {/* Header */}
      <div className="p-4 sm:p-6" style={{ borderBottom: '1px solid rgba(196, 30, 58, 0.1)', background: 'linear-gradient(135deg, #fdf8f8 0%, #f5eded 100%)' }}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex-1 min-w-0">
            <h2 className="text-lg sm:text-xl font-semibold" style={{ color: '#2d1810' }}>{title}</h2>
            {description && (
              <p className="text-sm mt-1" style={{ color: '#d4a5a5' }}>{description}</p>
            )}
          </div>
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            {filterComponent}
            {!isSortMode ? (
              <button
                onClick={handleEnterSortMode}
                className="px-3 sm:px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2 hover:-translate-y-0.5"
                style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', color: 'white', boxShadow: '0 4px 12px rgba(196, 30, 58, 0.3)' }}
              >
                <i className="fas fa-sort"></i>
                <span className="hidden sm:inline">{enterSortModeText}</span>
                <span className="sm:hidden">排序</span>
              </button>
            ) : (
              <>
                <button
                  onClick={handleExitSortMode}
                  className="px-3 sm:px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2 hover:-translate-y-0.5"
                  style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}
                >
                  <i className="fas fa-times"></i>
                  <span className="hidden sm:inline">{exitSortModeText}</span>
                  <span className="sm:hidden">退出</span>
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="px-3 sm:px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2 hover:-translate-y-0.5 disabled:cursor-not-allowed"
                  style={{ 
                    background: saving ? '#e5e7eb' : 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', 
                    color: saving ? '#9ca3af' : 'white',
                    boxShadow: saving ? 'none' : '0 4px 12px rgba(196, 30, 58, 0.3)'
                  }}
                >
                  {saving ? (
                    <>
                      <i className="fas fa-spinner fa-spin"></i>
                      <span>保存中...</span>
                    </>
                  ) : (
                    <>
                      <i className="fas fa-save"></i>
                      <span className="hidden sm:inline">{saveButtonText}</span>
                      <span className="sm:hidden">保存</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Unsaved Changes Warning */}
        {isSortMode && hasChanges && (
          <div className="mt-4 p-3 rounded-lg flex items-center gap-2 text-sm" style={{ background: 'rgba(196, 30, 58, 0.08)', border: '1px solid rgba(196, 30, 58, 0.2)', color: '#c41e3a' }}>
            <i className="fas fa-exclamation-triangle"></i>
            <span>您有未保存的更改，请记得点击保存按钮</span>
          </div>
        )}
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6" style={{ background: 'linear-gradient(135deg, #fdf8f8 0%, #ffffff 100%)' }}>
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="flex items-center gap-3" style={{ color: '#d4a5a5' }}>
              <i className="fas fa-spinner fa-spin text-xl" style={{ color: '#c41e3a' }}></i>
              <span>加载中...</span>
            </div>
          </div>
        ) : localItems.length === 0 ? (
          <div className="flex items-center justify-center h-64" style={{ color: '#d4a5a5' }}>
            <div className="text-center">
              <i className="fas fa-inbox text-4xl mb-3" style={{ color: '#d4a5a5', opacity: 0.5 }}></i>
              <p>{emptyText}</p>
            </div>
          </div>
        ) : (
          <div className="space-y-2 sm:space-y-3">
            {localItems.map((item, index) => (
              <div
                key={keyExtractor(item)}
                draggable={isSortMode && enableDrag}
                onDragStart={() => handleDragStart(item)}
                onDragOver={(e) => handleDragOver(e, index)}
                onDrop={(e) => handleDrop(e, index)}
                onDragEnd={handleDragEnd}
                className={`flex items-center gap-2 sm:gap-4 p-3 sm:p-4 bg-white rounded-lg transition-all ${
                  isSortMode && enableDrag
                    ? 'cursor-move hover:shadow-md'
                    : ''
                } ${
                  draggedItem && keyExtractor(draggedItem) === keyExtractor(item)
                    ? 'opacity-50'
                    : ''
                }`}
                style={{
                  border: dragOverIndex === index 
                    ? '1px solid #c41e3a' 
                    : '1px solid rgba(196, 30, 58, 0.1)',
                  background: dragOverIndex === index 
                    ? 'rgba(196, 30, 58, 0.05)' 
                    : 'white'
                }}
              >
                {/* Drag Handle */}
                {isSortMode && enableDrag && (
                  <div className="flex-shrink-0" style={{ color: '#d4a5a5' }}>
                    <i className="fas fa-grip-vertical"></i>
                  </div>
                )}

                {/* Index Number */}
                {showIndex && (
                  <div className="w-6 h-6 sm:w-8 sm:h-8 flex items-center justify-center rounded-full text-xs sm:text-sm font-medium flex-shrink-0" style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>
                    {index + 1}
                  </div>
                )}

                {/* Item Content */}
                <div className="flex-1 min-w-0">
                  {renderItem(item, index, getItemActions(index))}
                </div>

                {/* Move Buttons */}
                {isSortMode && enableMoveButtons && (
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      onClick={() => moveToTop(index)}
                      disabled={index === 0}
                      className="p-1.5 sm:p-2 rounded-lg transition-all disabled:cursor-not-allowed hover:-translate-y-0.5"
                      style={{ 
                        color: index === 0 ? '#d4a5a5' : '#c41e3a',
                        opacity: index === 0 ? 0.3 : 1
                      }}
                      title="置顶"
                    >
                      <i className="fas fa-angle-double-up text-xs sm:text-sm"></i>
                    </button>
                    <button
                      onClick={() => moveUp(index)}
                      disabled={index === 0}
                      className="p-1.5 sm:p-2 rounded-lg transition-all disabled:cursor-not-allowed hover:-translate-y-0.5"
                      style={{ 
                        color: index === 0 ? '#d4a5a5' : '#c41e3a',
                        opacity: index === 0 ? 0.3 : 1
                      }}
                      title="上移"
                    >
                      <i className="fas fa-chevron-up text-xs sm:text-sm"></i>
                    </button>
                    <button
                      onClick={() => moveDown(index)}
                      disabled={index === localItems.length - 1}
                      className="p-1.5 sm:p-2 rounded-lg transition-all disabled:cursor-not-allowed hover:-translate-y-0.5"
                      style={{ 
                        color: index === localItems.length - 1 ? '#d4a5a5' : '#c41e3a',
                        opacity: index === localItems.length - 1 ? 0.3 : 1
                      }}
                      title="下移"
                    >
                      <i className="fas fa-chevron-down text-xs sm:text-sm"></i>
                    </button>
                    <button
                      onClick={() => moveToBottom(index)}
                      disabled={index === localItems.length - 1}
                      className="p-1.5 sm:p-2 rounded-lg transition-all disabled:cursor-not-allowed hover:-translate-y-0.5"
                      style={{ 
                        color: index === localItems.length - 1 ? '#d4a5a5' : '#c41e3a',
                        opacity: index === localItems.length - 1 ? 0.3 : 1
                      }}
                      title="置底"
                    >
                      <i className="fas fa-angle-double-down text-xs sm:text-sm"></i>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Tips */}
      {isSortMode && (
        <div className="p-3 sm:p-4" style={{ background: 'linear-gradient(135deg, #fdf8f8 0%, #f5eded 100%)', borderTop: '1px solid rgba(196, 30, 58, 0.1)' }}>
          <div className="flex items-start gap-2 text-xs sm:text-sm" style={{ color: '#5a3a3a' }}>
            <i className="fas fa-info-circle mt-0.5 flex-shrink-0" style={{ color: '#c41e3a' }}></i>
            <div>
              <p className="font-medium" style={{ color: '#2d1810' }}>操作提示：</p>
              <ul className="mt-1 space-y-1" style={{ color: '#d4a5a5' }}>
                <li>• 拖拽项目可调整展示顺序</li>
                <li>• 使用上下按钮可精确调整位置</li>
                <li>• 修改完成后记得点击"保存排序"按钮</li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default SortableList;
