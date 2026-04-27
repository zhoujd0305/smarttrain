import React, { useState, useCallback, useEffect } from 'react';
import { Course, Tag } from '../../types';
import { courseApi, clearRequestCache } from '../../services/apiService';
import SortableList, { ItemActions } from './SortableList';

export interface CourseSortManagerProps {
  className?: string;
  onSortSaved?: () => void;
}

interface CourseWithPin extends Course {
  isPinned?: boolean;
  sortOrder?: number;
}

const CourseSortManager: React.FC<CourseSortManagerProps> = ({
  className = '',
  onSortSaved,
}) => {
  const [courses, setCourses] = useState<CourseWithPin[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [filterStatus, setFilterStatus] = useState<'all' | 'published' | 'draft'>('all');
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  useEffect(() => {
    fetchCourses();
  }, [filterStatus, refreshTrigger]);

  const fetchCourses = async () => {
    setLoading(true);
    try {
      const data = await courseApi.getCoursesForSortManagement(
        filterStatus === 'all' ? undefined : filterStatus
      );
      setCourses(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Failed to fetch courses for sort management:', error);
      setCourses([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSortChange = useCallback((newCourses: CourseWithPin[]) => {
    setCourses(newCourses);
  }, []);

  const handleSaveSortOrder = async (items: CourseWithPin[]) => {
    setSaving(true);
    try {
      const sortData = items.map((course, index) => ({
        courseId: course.id,
        sortOrder: index,
      }));

      await courseApi.updateCoursesSortOrderBulk(sortData);
      clearRequestCache('courses/admin/sort-management');
      setRefreshTrigger((prev) => prev + 1);
      onSortSaved?.();
      alert('课程排序保存成功');
    } catch (error) {
      console.error('Failed to save sort order:', error);
      alert('保存课程排序失败，请重试');
      throw error;
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePin = async (course: CourseWithPin) => {
    try {
      const newPinStatus = !course.isPinned;
      await courseApi.toggleCoursePin(course.id, newPinStatus);
      clearRequestCache('courses/admin/sort-management');

      const updatedCourses = courses.map((c) =>
        c.id === course.id ? { ...c, isPinned: newPinStatus } : c
      );

      updatedCourses.sort((a, b) => {
        if (a.isPinned && !b.isPinned) return -1;
        if (!a.isPinned && b.isPinned) return 1;
        return (a.sortOrder || 0) - (b.sortOrder || 0);
      });

      setCourses(updatedCourses);
      setRefreshTrigger((prev) => prev + 1);
      alert(newPinStatus ? '课程已置顶' : '课程已取消置顶');
    } catch (error) {
      console.error('Failed to toggle pin:', error);
      alert('操作失败，请重试');
    }
  };

  const renderCourseItem = (
    course: CourseWithPin,
    index: number,
    actions: ItemActions
  ) => {
    return (
      <div className="flex items-center gap-3 sm:gap-4 min-w-0">
        <img
          src={course.thumbnail}
          alt={course.title}
          className="w-12 h-9 sm:w-16 sm:h-12 object-cover rounded-lg flex-shrink-0"
          style={{ border: '1px solid rgba(196, 30, 58, 0.1)' }}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-medium truncate text-sm sm:text-base" style={{ color: '#2d1810' }}>
              {course.title}
            </h3>
            {course.isPinned && (
              <i className="fas fa-thumbtack text-xs flex-shrink-0" style={{ color: '#c41e3a' }} title="已置顶"></i>
            )}
          </div>
          <div className="flex items-center gap-2 sm:gap-3 mt-1 text-xs sm:text-sm flex-wrap" style={{ color: '#d4a5a5' }}>
            <span className="truncate">{course.author}</span>
            <span className="hidden sm:inline">•</span>
            <span
              className={`px-2 py-0.5 rounded-full text-xs ${
                course.status === 'published'
                  ? 'bg-green-100 text-green-700'
                  : course.status === 'draft'
                  ? 'bg-gray-100 text-gray-600'
                  : 'bg-yellow-100 text-yellow-700'
              }`}
            >
              {course.status === 'published'
                ? '已发布'
                : course.status === 'draft'
                ? '草稿'
                : course.status}
            </span>
            {course.tags && course.tags.length > 0 && (
              <>
                <span className="hidden sm:inline">•</span>
                <div className="flex items-center gap-1 flex-wrap">
                  {course.tags.slice(0, 2).map((tag: Tag) => (
                    <span
                      key={tag.id}
                      className="px-2 py-0.5 text-xs rounded-full"
                      style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}
                    >
                      {tag.name}
                    </span>
                  ))}
                  {course.tags.length > 2 && (
                    <span className="text-xs" style={{ color: '#d4a5a5' }}>
                      +{course.tags.length - 2}
                    </span>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
        <button
          onClick={() => handleTogglePin(course)}
          className={`p-2 rounded-lg transition-all duration-200 flex-shrink-0 ${
            course.isPinned
              ? 'shadow-sm'
              : 'hover:opacity-80'
          }`}
          style={course.isPinned 
            ? { color: '#c41e3a', background: 'rgba(196, 30, 58, 0.1)' }
            : { color: '#d4a5a5', background: 'transparent' }
          }
          title={course.isPinned ? '取消置顶' : '置顶课程'}
        >
          <i
            className={`fas fa-thumbtack text-sm ${
              course.isPinned ? '' : 'transform rotate-45'
            }`}
          ></i>
        </button>
      </div>
    );
  };

  const filterComponent = (
    <select
      value={filterStatus}
      onChange={(e) => setFilterStatus(e.target.value as 'all' | 'published' | 'draft')}
      className="px-3 py-2 border rounded-lg text-sm focus:outline-none transition-colors"
      style={{ borderColor: 'rgba(196, 30, 58, 0.2)', color: '#2d1810' }}
    >
      <option value="all">全部状态</option>
      <option value="published">已发布</option>
      <option value="draft">草稿</option>
    </select>
  );

  return (
    <SortableList<CourseWithPin>
      items={courses}
      onSortChange={handleSortChange}
      onSave={handleSaveSortOrder}
      renderItem={renderCourseItem}
      keyExtractor={(course) => course.id}
      title="课程排序管理"
      description="拖拽课程调整展示顺序，置顶课程会显示在最前面"
      filterComponent={filterComponent}
      emptyText="暂无课程"
      loading={loading}
      saving={saving}
      className={className}
      enableDrag={true}
      enableMoveButtons={true}
      showIndex={true}
      enterSortModeText="进入排序模式"
      exitSortModeText="退出排序模式"
      saveButtonText="保存排序"
      cancelButtonText="取消"
    />
  );
};

export default CourseSortManager;
