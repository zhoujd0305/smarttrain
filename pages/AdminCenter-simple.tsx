import React, { useState, useEffect } from 'react';
import { Course, Exam, Question, UserProfile, UserRole, ExamResult } from '../types';
import { userApi, examApi, courseApi, questionBankApi, pointApi } from '../services/apiService';
import { useAuth } from '../src/context/AuthContext';

const DEPARTMENTS = ['All', '财务部', '场地运营部', '多元化经营部', '副总经理室', '人事行政部', '市场部', '文娱商务活动部', '舞台技术部', '香港', '雅辰-总经理室', '演艺节目部', '业务发展及合约部', '资产管理部', '资产管理部-工程', '总经理室'];

interface AdminCenterProps {
  courses: Course[];
  onUpdateCourse: (course: Course) => void;
  onDeleteCourse: (id: string) => void;
  onDeleteCoursesBulk: (ids: string[]) => Promise<void>;
  onEditDraft?: (course: Course) => void;
}

const AdminCenter: React.FC<AdminCenterProps> = ({ courses, onUpdateCourse, onDeleteCourse, onDeleteCoursesBulk, onEditDraft }) => {
  // Basic state setup
  const [activeTab, setActiveTab] = useState<'courses' | 'users' | 'exams' | 'questionBanks' | 'integral'>('courses');
  const { user: currentUser } = useAuth();
  
  return (
    <div className="h-full flex flex-col">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">管理中心</h1>
        <p className="text-gray-500 text-sm mt-1">管理我负责的课程内容及关联考试</p>
      </div>

      {/* Admin Navigation */}
      <div className="bg-white rounded-lg shadow-sm p-1 mb-6 inline-flex border border-gray-200">
        {/* Course Management - Visible to all users */}
        <button 
          onClick={() => setActiveTab('courses')}
          className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${activeTab === 'courses' ? 'bg-primary text-white shadow-sm' : 'text-gray-600 hover:bg-gray-50'}`}
        >
          <i className="fas fa-book mr-2"></i> 课程管理
        </button>
        
        {/* Other tabs - Only visible to administrators */}
        {(currentUser?.role === 'ENTERPRISE_ADMIN' || currentUser?.role === 'ADMIN') && (
          <>
            <button 
              onClick={() => setActiveTab('users')}
              className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${activeTab === 'users' ? 'bg-primary text-white shadow-sm' : 'text-gray-600 hover:bg-gray-50'}`}
            >
              <i className="fas fa-users mr-2"></i> 人员管理
            </button>
            <button 
              onClick={() => setActiveTab('exams')}
              className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${activeTab === 'exams' ? 'bg-primary text-white shadow-sm' : 'text-gray-600 hover:bg-gray-50'}`}
            >
              <i className="fas fa-clipboard-check mr-2"></i> 考试管理
            </button>
            <button 
              onClick={() => setActiveTab('questionBanks')}
              className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${activeTab === 'questionBanks' ? 'bg-primary text-white shadow-sm' : 'text-gray-600 hover:bg-gray-50'}`}
            >
              <i className="fas fa-question-circle mr-2"></i> 题库管理
            </button>
            <button 
              onClick={() => setActiveTab('integral')}
              className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${activeTab === 'integral' ? 'bg-primary text-white shadow-sm' : 'text-gray-600 hover:bg-gray-50'}`}
            >
              <i className="fas fa-coins mr-2"></i> 积分管理
            </button>
          </>
        )}
      </div>

      {/* --- COURSES TAB --- */}
      {activeTab === 'courses' && (
        <div className="flex-1 bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col overflow-hidden animate-fade-in">
          {/* Simplified course content */}
          <div className="p-4 border-b border-gray-100 bg-gray-50">
            <h2 className="text-lg font-semibold">课程管理</h2>
          </div>
          <div className="flex-1 p-4">
            <p>课程管理内容</p>
          </div>
        </div>
      )}

      {/* Other tabs will be added here */}
    </div>
  );
};

export default AdminCenter;