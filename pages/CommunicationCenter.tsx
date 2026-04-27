import React, { useState, useEffect, useRef } from 'react';
import { communicationApi, courseApi, examApi, clearRequestCache, reactionApi } from '../services/apiService';
import { useAuth } from '../src/context/AuthContext';
import { chatWithTutor } from '../services/deepseekService';
import ReactionButtons from '../src/components/ReactionButtons';
import SortSelector, { SortOption } from '../src/components/SortSelector';

// Define types for the communication posts
type CommunicationPost = {
  id: string;
  user_id: string;
  type: 'COURSE' | 'EXAM' | 'SUGGESTION';
  target_id: number | null;
  category: string | null;
  content: string;
  is_anonymous: boolean;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  audit_remark: string | null;
  auditor_id: string | null;
  is_pinned: boolean;
  like_count: number;
  flower_count: number;
  created_at: string;
  // Additional fields for display
  username?: string;
  target_name?: string;
  department?: string;
  // User reaction status
  userLiked?: boolean;
  userFlowered?: boolean;
};

type Target = {
  id: string;
  name: string;
};

type TabType = 'home' | 'course' | 'exam' | 'suggestion' | 'ai' | 'audit';

const CommunicationCenter: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>('home');
  const [targets, setTargets] = useState<Target[]>([]);
  const [selectedTarget, setSelectedTarget] = useState<string>('');
  const [posts, setPosts] = useState<CommunicationPost[]>([]);
  const [content, setContent] = useState<string>('');
  const [isAnonymous, setIsAnonymous] = useState<boolean>(false);
  const [category, setCategory] = useState<string>('');
  const [showMyPostsModal, setShowMyPostsModal] = useState<boolean>(false);
  const [myPosts, setMyPosts] = useState<CommunicationPost[]>([]);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitSuccess, setSubmitSuccess] = useState<boolean>(false);
  const [allPosts, setAllPosts] = useState<CommunicationPost[]>([]);
  const [loadingAllPosts, setLoadingAllPosts] = useState<boolean>(false);

  // Sort states
  const [homeSortBy, setHomeSortBy] = useState<SortOption>('default');
  const [courseSortBy, setCourseSortBy] = useState<SortOption>('default');

  // Categories for suggestion box
  const suggestionCategories = ['BUG', 'COURSE_REQUEST', 'ADMIN', 'OTHER'];

  // AI Interaction states
  const [messages, setMessages] = useState<{ role: 'user' | 'model'; text: string }[]>([
    {
      role: 'model',
      text: '您好！我是智能培训助手，请问有什么可以帮助您的？'
    }
  ]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Pending posts states for audit workbench
  const [pendingPosts, setPendingPosts] = useState<CommunicationPost[]>([]);
  const [loadingPendingPosts, setLoadingPendingPosts] = useState<boolean>(false);
  const [selectedPost, setSelectedPost] = useState<CommunicationPost | null>(null);
  const [showRejectModal, setShowRejectModal] = useState<boolean>(false);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  // Track processing post IDs to prevent duplicate submissions
  const [processingIds, setProcessingIds] = useState<Set<string>>(new Set());

  // Approved posts states for admin management
  const [approvedPosts, setApprovedPosts] = useState<CommunicationPost[]>([]);
  const [loadingApprovedPosts, setLoadingApprovedPosts] = useState<boolean>(false);
  const [auditActiveTab, setAuditActiveTab] = useState<'pending' | 'approved'>('pending');
  
  // Pagination states
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [currentPendingPage, setCurrentPendingPage] = useState<number>(1);
  const [currentApprovedPage, setCurrentApprovedPage] = useState<number>(1);
  const [pageSize] = useState<number>(20);
  const [pendingTotalPages, setPendingTotalPages] = useState<number>(1);
  const [pendingTotalCount, setPendingTotalCount] = useState<number>(0);
  const [approvedTotalCount, setApprovedTotalCount] = useState<number>(0);

  // Fetch pending posts for audit workbench
  const fetchPendingPosts = async (page: number = currentPendingPage) => {
    try {
      setLoadingPendingPosts(true);
      const response = await communicationApi.getPendingPosts({ page, pageSize });
      // Filter out deleted posts and recently processed posts (approved or rejected)
      const filteredPosts = response.posts?.filter((post: CommunicationPost) => 
        !deletedPostsRef.current.has(post.id) && 
        !recentlyApprovedRef.current.has(post.id)
      ) || [];
      setPendingPosts(filteredPosts);
      setPendingTotalPages(response.totalPages || 1);
      setPendingTotalCount(response.total || 0);
      setCurrentPendingPage(page);
    } catch (error) {
      console.error('Failed to fetch pending posts:', error);
      setPendingPosts([]);
      setPendingTotalPages(1);
      setPendingTotalCount(0);
    } finally {
      setLoadingPendingPosts(false);
    }
  };

  // Fetch approved posts for admin management
  const fetchApprovedPosts = async (page: number = currentApprovedPage, forceRefresh: boolean = false) => {
    try {
      setLoadingApprovedPosts(true);
      const response = await communicationApi.getApprovedPostsForAdmin({ page, pageSize });

      // 处理返回数据，支持 { posts, total, totalPages } 或直接使用数组
      const data = response.posts || response;
      const total = response.total || data.length;

      // 更新已通过内容总数
      setApprovedTotalCount(total);

      // 分离服务器数据和需要合并的乐观更新
      const filteredData: CommunicationPost[] = [];
      const optimisticIds = new Set(optimisticUpdatesRef.current.keys());

      for (const post of data) {
        // 如果这个帖子最近被置顶/取消置顶，且不是强制刷新，则跳过服务器数据
        if (recentlyPinnedRef.current.has(post.id) && !forceRefresh) {
          continue;
        }
        // 如果这个帖子有乐观更新，保留它并应用更新
        if (optimisticUpdatesRef.current.has(post.id)) {
          const optimistic = optimisticUpdatesRef.current.get(post.id)!;
          filteredData.push({ ...post, ...optimistic.data });
        }
        // 如果不在删除列表中且不在 recentlyApprovedRef 中
        else if (!deletedPostsRef.current.has(post.id) && !recentlyApprovedRef.current.has(post.id)) {
          filteredData.push(post);
        }
      }

      // 合并现有状态中的乐观更新帖子
      setApprovedPosts(prev => {
        // 保留那些有乐观更新但不在新数据中的帖子
        const newDataIds = new Set(filteredData.map(p => p.id));
        const keptPosts = prev.filter(p =>
          (optimisticUpdatesRef.current.has(p.id) || recentlyPinnedRef.current.has(p.id)) && !newDataIds.has(p.id)
        );
        return [...keptPosts, ...filteredData];
      });
      setCurrentApprovedPage(page);
    } catch (error) {
      console.error('Failed to fetch approved posts:', error);
      setApprovedPosts([]);
    } finally {
      setLoadingApprovedPosts(false);
    }
  };

  // Audit success message state
  const [auditSuccessMessage, setAuditSuccessMessage] = useState<string | null>(null);

  // Cache for course and exam names
  const [courseNameMap, setCourseNameMap] = useState<Record<string, string>>({});
  const [examNameMap, setExamNameMap] = useState<Record<string, string>>({});

  // Global refresh trigger for cross-component updates
  const [refreshTrigger, setRefreshTrigger] = useState<number>(0);

  // Ref to track recently approved posts to prevent duplicate refreshes
  const recentlyApprovedRef = useRef<Set<string>>(new Set());

  // Ref to track optimistic updates with timestamps to prevent "data slap"
  // Key: postId, Value: { data: Partial<CommunicationPost>, timestamp: number }
  const optimisticUpdatesRef = useRef<Map<string, { data: Partial<CommunicationPost>; timestamp: number }>>(new Map());
  const OPTIMISTIC_UPDATE_DURATION = 5000; // 5 seconds protection window

  // Unified mutation function for all post-related state updates
  // This ensures all tabs show consistent data after any operation
  const mutatePost = (
    postId: string,
    action: 'UPDATE' | 'DELETE',
    newData?: Partial<CommunicationPost>
  ) => {
    const timestamp = Date.now();

    // Store optimistic update with timestamp
    if (action === 'UPDATE' && newData) {
      optimisticUpdatesRef.current.set(postId, { data: newData, timestamp });
      // Auto-cleanup after duration
      setTimeout(() => {
        const entry = optimisticUpdatesRef.current.get(postId);
        if (entry && entry.timestamp === timestamp) {
          optimisticUpdatesRef.current.delete(postId);
        }
      }, OPTIMISTIC_UPDATE_DURATION);
    }

    const updateFn = (list: CommunicationPost[]): CommunicationPost[] => {
      if (action === 'DELETE') {
        return list.filter(p => p.id !== postId);
      }
      return list.map(p => p.id === postId ? { ...p, ...newData } : p);
    };

    // Update all affected states simultaneously
    setAllPosts(updateFn);
    setPosts(updateFn);
    setApprovedPosts(updateFn);
    setMyPosts(updateFn);
    setPendingPosts(updateFn);

    // Return the update function for potential reuse
    return updateFn;
  };

  // Helper to merge server data with optimistic updates
  const mergeWithOptimisticUpdates = (serverData: CommunicationPost[]): CommunicationPost[] => {
    return serverData.map(post => {
      const optimistic = optimisticUpdatesRef.current.get(post.id);
      return optimistic ? { ...post, ...optimistic.data } : post;
    });
  };

  // Trigger global refresh event for other components
  const triggerGlobalRefresh = (postId: string, targetId?: number, type?: string, post?: CommunicationPost) => {
    // Add to recently approved set
    recentlyApprovedRef.current.add(postId);
    // Clear after 5 seconds
    setTimeout(() => {
      recentlyApprovedRef.current.delete(postId);
    }, 5000);

    const event = new CustomEvent('postApproved', {
      detail: { postId, targetId, type, post, timestamp: Date.now() }
    });
    window.dispatchEvent(event);
  };

  // Trigger global delete event for other components
  const triggerGlobalDelete = (postId: string, targetId?: number, type?: string) => {
    const event = new CustomEvent('postDeleted', {
      detail: { postId, targetId, type, timestamp: Date.now() }
    });
    window.dispatchEvent(event);
  };

  // Clear audit success message after 3 seconds
  useEffect(() => {
    if (auditSuccessMessage) {
      const timer = setTimeout(() => setAuditSuccessMessage(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [auditSuccessMessage]);

  // Helper function to get target name
  const getTargetName = async (targetId: number | null, type: 'COURSE' | 'EXAM' | 'SUGGESTION'): Promise<string | null> => {
    if (!targetId) return null;
    
    const targetIdStr = targetId.toString();
    
    if (type === 'COURSE') {
      // Check cache first
      if (courseNameMap[targetIdStr]) {
        return courseNameMap[targetIdStr];
      }
      // Fetch from API
      try {
        const course = await courseApi.getCourseById(targetIdStr);
        if (course && course.title) {
          setCourseNameMap(prev => ({ ...prev, [targetIdStr]: course.title }));
          return course.title;
        }
      } catch (error) {
        console.error('Failed to fetch course name:', error);
      }
    } else if (type === 'EXAM') {
      // Check cache first
      if (examNameMap[targetIdStr]) {
        return examNameMap[targetIdStr];
      }
      // Fetch from API
      try {
        const exam = await examApi.getExamById(targetIdStr);
        if (exam && exam.title) {
          setExamNameMap(prev => ({ ...prev, [targetIdStr]: exam.title }));
          return exam.title;
        }
      } catch (error) {
        console.error('Failed to fetch exam name:', error);
      }
    }
    return null;
  };

  // Component to display target info with name
  const TargetInfoDisplay: React.FC<{ post: CommunicationPost }> = ({ post }) => {
    const [displayName, setDisplayName] = useState<string | null>(post.target_name || null);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
      // If target_name is already provided, use it
      if (post.target_name) {
        setDisplayName(post.target_name);
        return;
      }

      // Otherwise fetch the name
      if (post.target_id && (post.type === 'COURSE' || post.type === 'EXAM')) {
        setIsLoading(true);
        getTargetName(post.target_id, post.type).then(name => {
          if (name) {
            setDisplayName(name);
          }
          setIsLoading(false);
        });
      }
    }, [post.target_id, post.target_name, post.type]);

    if (!post.target_id) return null;

    return (
      <div className="flex items-center gap-2 text-sm text-gray-600 bg-gray-50 p-3 rounded-lg">
        <i className="fas fa-link text-gray-400"></i>
        <span>
          关联{post.type === 'COURSE' ? '课程' : '考试'}: 
          {isLoading ? (
            <span className="font-medium" style={{ color: 'var(--text-muted)' }}>加载中...</span>
          ) : displayName ? (
            <span className="font-medium" style={{ color: 'var(--color-primary)' }}>{displayName}</span>
          ) : (
            <span className="font-medium">ID: {post.target_id}</span>
          )}
        </span>
      </div>
    );
  };

  // Handle approve post - fully driven by local state
  const handleApprove = async (postId: string) => {
    // Prevent duplicate submission
    if (processingIds.has(postId)) return;

    // Get the post being approved
    const postToApprove = pendingPosts.find(post => post.id === postId);
    if (!postToApprove) return;

    // Add to processing set
    setProcessingIds(prev => new Set(prev).add(postId));

    // Create approved post data for optimistic update
    const approvedPost = { ...postToApprove, status: 'APPROVED' as const };

    // 1. Optimistic update: immediately update all affected lists
    setPendingPosts(prev => prev.filter(post => post.id !== postId));
    setPendingTotalCount(prev => Math.max(0, prev - 1));

    // Add to all visible lists using immutable updates
    setApprovedPosts(prev => [approvedPost, ...prev]);
    setApprovedTotalCount(prev => prev + 1);
    setAllPosts(prev => [approvedPost, ...prev]);
    setMyPosts(prev => [approvedPost, ...prev]);
    if (postToApprove.target_id && selectedTarget === postToApprove.target_id.toString()) {
      setPosts(prev => [approvedPost, ...prev]);
    }

    // Protect optimistic update: mark in ref to prevent fetch overwrite
    recentlyApprovedRef.current.add(postId);
    setTimeout(() => {
      recentlyApprovedRef.current.delete(postId);
    }, 5000);

    try {
      const response = await communicationApi.auditPost({
        id: postId,
        action: 'APPROVE'
      });

      // Precision update: merge server response with local state
      if (response && response.id) {
        const serverPost = { ...approvedPost, ...response };
        // Update all lists with server data
        setApprovedPosts(prev => prev.map(p => p.id === postId ? serverPost : p));
        setAllPosts(prev => prev.map(p => p.id === postId ? serverPost : p));
        setMyPosts(prev => prev.map(p => p.id === postId ? serverPost : p));
        if (postToApprove.target_id && selectedTarget === postToApprove.target_id.toString()) {
          setPosts(prev => prev.map(p => p.id === postId ? serverPost : p));
        }
      }

      setAuditSuccessMessage('审核通过成功');

      // 操作成功后清除交流中心相关缓存，防止旧数据覆盖乐观更新
      clearRequestCache('/communication');

      // Trigger global event for CourseLearning and other components
      triggerGlobalRefresh(postId, postToApprove.target_id, postToApprove.type, approvedPost);
    } catch (error) {
      console.error('Failed to approve post:', error);
      setSubmitError('审核通过失败，已回滚');

      // Rollback: restore previous state
      recentlyApprovedRef.current.delete(postId);
      setPendingPosts(prev => [postToApprove, ...prev]);
      setPendingTotalCount(prev => prev + 1);
      setApprovedPosts(prev => prev.filter(p => p.id !== postId));
      setApprovedTotalCount(prev => Math.max(0, prev - 1));
      setAllPosts(prev => prev.filter(p => p.id !== postId));
      setMyPosts(prev => prev.filter(p => p.id !== postId));
      if (postToApprove.target_id && selectedTarget === postToApprove.target_id.toString()) {
        setPosts(prev => prev.filter(p => p.id !== postId));
      }
    } finally {
      // Remove from processing set
      setProcessingIds(prev => {
        const newSet = new Set(prev);
        newSet.delete(postId);
        return newSet;
      });
    }
  };

  // Handle reject post
  const handleReject = (post: CommunicationPost) => {
    setSelectedPost(post);
    setRejectReason('');
    setShowRejectModal(true);
  };

  // Handle reject submit - implement "delete everywhere" pattern
  const handleRejectSubmit = async () => {
    if (!selectedPost || !rejectReason.trim()) {
      setSubmitError('请输入驳回理由');
      return;
    }

    const postToReject = selectedPost;

    // Prevent duplicate submission
    if (processingIds.has(postToReject.id)) return;
    setProcessingIds(prev => new Set(prev).add(postToReject.id));

    // 1. Optimistic update: immediately remove from all lists
    mutatePost(postToReject.id, 'DELETE');
    setPendingTotalCount(prev => Math.max(0, prev - 1));

    // Close modal immediately for better UX
    setShowRejectModal(false);
    setSelectedPost(null);
    setRejectReason('');

    try {
      setAuditSuccessMessage('已成功驳回该评论');

      const response = await communicationApi.auditPost({
        id: postToReject.id,
        action: 'REJECT',
        reason: rejectReason
      });

      // Precision update: if server returns updated post, update myPosts with REJECTED status
      if (response && response.id) {
        const rejectedPost = { ...postToReject, status: 'REJECTED' as const, audit_remark: rejectReason };
        setMyPosts(prev => [rejectedPost, ...prev]);
      }
      // 操作成功后清除交流中心相关缓存，防止旧数据覆盖乐观更新
      clearRequestCache('/communication');
    } catch (error) {
      console.error('Failed to reject post:', error);
      setSubmitError('驳回失败，已回滚');

      // Rollback: restore previous state
      setPendingPosts(prev => [postToReject, ...prev]);
      setPendingTotalCount(prev => prev + 1);
    } finally {
      // Remove from processing set
      setProcessingIds(prev => {
        const newSet = new Set(prev);
        newSet.delete(postToReject.id);
        return newSet;
      });
    }
  };

  // Track deleted posts to prevent them from reappearing
  const deletedPostsRef = useRef<Set<string>>(new Set());

  // Handle delete post
  const handleDeletePost = async (postId: string) => {
    if (!confirm('确定要删除这条内容吗？此操作不可恢复。')) {
      return;
    }

    // Prevent duplicate submission
    if (processingIds.has(postId)) return;
    setProcessingIds(prev => new Set(prev).add(postId));

    // Find the post being deleted for rollback
    const postToDelete = approvedPosts.find(post => post.id === postId);

    // Add to deleted posts tracking
    deletedPostsRef.current.add(postId);

    // Optimistic update: immediately remove from all local lists using mutatePost
    mutatePost(postId, 'DELETE');

    // Optimistic update: decrease approved total count
    setApprovedTotalCount(prev => Math.max(0, prev - 1));

    try {
      // Call API
      await communicationApi.deletePost(postId);

      // Trigger global delete event for other components (CourseLearning, etc.)
      if (postToDelete) {
        triggerGlobalDelete(postId, postToDelete.target_id || undefined, postToDelete.type);
      }

      // Show success message
      setAuditSuccessMessage('删除成功');

      // 操作成功后清除交流中心相关缓存，防止旧数据覆盖乐观更新
      clearRequestCache('/communication');

      // Clear from tracking after a delay
      setTimeout(() => {
        deletedPostsRef.current.delete(postId);
      }, 5000);

    } catch (error) {
      console.error('Failed to delete post:', error);
      setSubmitError('删除失败，已回滚');

      // Failure rollback: remove from tracking
      deletedPostsRef.current.delete(postId);

      // Rollback: restore the deleted post to all lists and restore count
      if (postToDelete) {
        setApprovedPosts(prev => [postToDelete, ...prev]);
        setAllPosts(prev => [postToDelete, ...prev]);
        setMyPosts(prev => [postToDelete, ...prev]);
        setApprovedTotalCount(prev => prev + 1);
      }
    } finally {
      // Remove from processing set
      setProcessingIds(prev => {
        const newSet = new Set(prev);
        newSet.delete(postId);
        return newSet;
      });
    }
  };

  // Ref to track recently pinned/unpinned posts to prevent fetch overwrite
  const recentlyPinnedRef = useRef<Set<string>>(new Set());

  // Handle toggle pin status - fully driven by local state
  const handleTogglePin = async (postId: string, currentPinStatus: boolean) => {
    // 1. 真切更新：立即修改所有相关列表的置顶状态
    mutatePost(postId, 'UPDATE', { is_pinned: !currentPinStatus });

    // 保护乐观更新：标记在 ref 中防止被 fetch 覆盖（3秒后允许真实数据覆盖）
    recentlyPinnedRef.current.add(postId);
    setTimeout(() => {
      recentlyPinnedRef.current.delete(postId);
    }, 3000);

    try {
      setIsProcessing(true);
      await communicationApi.togglePinPost(postId);
      setAuditSuccessMessage(currentPinStatus ? '已取消置顶' : '置顶成功');
      // 操作成功后清除交流中心相关缓存，防止旧数据覆盖乐观更新
      clearRequestCache('/communication');
    } catch (error) {
      console.error('Failed to toggle pin status:', error);
      setSubmitError('操作失败，已回滚');
      // 2. 失败回滚：移除保护标记
      recentlyPinnedRef.current.delete(postId);
      // 回滚状态
      mutatePost(postId, 'UPDATE', { is_pinned: currentPinStatus });
    } finally {
      setIsProcessing(false);
    }
  };

  // Close reject modal
  const closeRejectModal = () => {
    setShowRejectModal(false);
    setSelectedPost(null);
    setRejectReason('');
  };

  // AI Interaction handleSend function
  const handleSend = async () => {
    if (!inputText.trim() || loading) return;

    const userMessage = { role: 'user' as const, text: inputText };
    setMessages(prev => [...prev, userMessage]);
    setInputText('');
    setLoading(true);

    try {
      // Convert message format for AI service
      const formattedHistory = messages.map(m => ({
        role: m.role === 'model' ? 'assistant' : m.role,
        parts: [{ text: m.text }]
      }));
      
      // Call real AI service
      const aiResponse = await chatWithTutor(inputText, formattedHistory);
      
      const aiMessage = {
        role: 'model' as const,
        text: aiResponse
      };
      setMessages(prev => [...prev, aiMessage]);
    } catch (error) {
      console.error('AI response error:', error);
      const errorMessage = {
        role: 'model' as const,
        text: '抱歉，AI服务暂时不可用，请稍后再试。'
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setLoading(false);
    }
  };

  // Scroll to bottom when new message is added
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  // Error states for better UX
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Clear error messages after 5 seconds
  useEffect(() => {
    if (fetchError) {
      const timer = setTimeout(() => setFetchError(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [fetchError]);

  useEffect(() => {
    if (submitError) {
      const timer = setTimeout(() => setSubmitError(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [submitError]);

  // Clear success message after 3 seconds
  useEffect(() => {
    if (submitSuccess) {
      const timer = setTimeout(() => setSubmitSuccess(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [submitSuccess]);

  // Reset states when switching tabs
  useEffect(() => {
    // Reset target and posts when switching away from course/exam tabs
    if (activeTab !== 'course' && activeTab !== 'exam') {
      setSelectedTarget('');
      setPosts([]);
    }
    // Reset category when not on suggestion tab
    if (activeTab !== 'suggestion') {
      setCategory('');
    }
    // Clear errors when switching tabs
    setFetchError(null);
    setSubmitError(null);
    setSubmitSuccess(false);
  }, [activeTab]);

  // Fetch targets based on active tab
  useEffect(() => {
    const fetchTargets = async () => {
      if (activeTab === 'course') {
        try {
          setFetchError(null);
          const data = await communicationApi.getTargets('COURSE');
          setTargets(data);
        } catch (error) {
          console.error('Failed to fetch targets:', error);
          setTargets([]);
          setFetchError('获取课程列表失败，请稍后重试');
        }
      } else {
        setTargets([]);
      }
    };
    fetchTargets();
  }, [activeTab]);

  // Fetch all posts when activeTab changes to home
  useEffect(() => {
    if (activeTab === 'home') {
      fetchAllPosts(currentPage);
    } else if (activeTab === 'audit') {
      // 同时获取待审核和已通过内容的数量，确保标签数字显示正确
      fetchPendingPosts(currentPendingPage);
      fetchApprovedPosts(currentApprovedPage);
    }
  }, [activeTab, auditActiveTab, currentPage, currentPendingPage, currentApprovedPage, homeSortBy]);

  // Fetch posts when sort changes in course tab
  useEffect(() => {
    if (activeTab === 'course' && selectedTarget) {
      fetchPosts();
    }
  }, [courseSortBy]);

  // Listen for post approval events to refresh home page
  useEffect(() => {
    const handlePostApproved = (event: CustomEvent) => {
      const { postId } = event.detail;

      // Skip if this post was just approved by this component (already handled optimistically)
      if (recentlyApprovedRef.current.has(postId)) {
        return;
      }

      // Refresh home page if active
      if (activeTab === 'home') {
        fetchAllPosts(currentPage);
      }
      // Refresh current tab's posts if needed
      if (selectedTarget) {
        fetchPosts();
      }
    };

    // Handle post deletion from other components
    const handlePostDeleted = (event: CustomEvent) => {
      const { postId } = event.detail;

      // Add to deleted posts tracking
      deletedPostsRef.current.add(postId);

      // Immediately remove from all local states
      setAllPosts(prev => prev.filter(post => post.id !== postId));
      setPosts(prev => prev.filter(post => post.id !== postId));
      setMyPosts(prev => prev.filter(post => post.id !== postId));
      setApprovedPosts(prev => prev.filter(post => post.id !== postId));
      setPendingPosts(prev => prev.filter(post => post.id !== postId));

      // Clear from tracking after a delay
      setTimeout(() => {
        deletedPostsRef.current.delete(postId);
      }, 5000);
    };

    window.addEventListener('postApproved', handlePostApproved as EventListener);
    window.addEventListener('postDeleted', handlePostDeleted as EventListener);
    return () => {
      window.removeEventListener('postApproved', handlePostApproved as EventListener);
      window.removeEventListener('postDeleted', handlePostDeleted as EventListener);
    };
  }, [activeTab, currentPage, selectedTarget, auditActiveTab, currentPendingPage, currentApprovedPage]);

  // Fetch posts when selected target changes
  useEffect(() => {
    if (selectedTarget) {
      fetchPosts();
    } else {
      setPosts([]);
    }
  }, [selectedTarget, activeTab]);



  const [isLoadingPosts, setIsLoadingPosts] = useState<boolean>(false);

  const fetchPosts = async () => {
    try {
      setIsLoadingPosts(true);
      setFetchError(null);
      const data = await communicationApi.getPosts({
        type: activeTab.toUpperCase() as 'COURSE' | 'EXAM' | 'SUGGESTION',
        targetId: selectedTarget,
        page: 1,
        sortBy: courseSortBy === 'default' ? 'created_at' : courseSortBy
      });

      // 获取所有帖子的ID
      const postIds = data.map((post: CommunicationPost) => post.id);

      // 批量获取用户的反应状态
      let userReactions: Record<string, { like: boolean; flower: boolean }> = {};
      if (postIds.length > 0 && user) {
        try {
          userReactions = await reactionApi.getUserReactions(postIds);
        } catch (error) {
          console.error('Failed to fetch user reactions:', error);
        }
      }

      // 分离服务器数据和需要合并的乐观更新
      const filteredData: CommunicationPost[] = [];
      for (const post of data) {
        const postWithReactions = {
          ...post,
          userLiked: userReactions[post.id]?.like || false,
          userFlowered: userReactions[post.id]?.flower || false
        };
        if (optimisticUpdatesRef.current.has(post.id)) {
          const optimistic = optimisticUpdatesRef.current.get(post.id)!;
          filteredData.push({ ...postWithReactions, ...optimistic.data });
        } else if (!deletedPostsRef.current.has(post.id)) {
          filteredData.push(postWithReactions);
        }
      }
      setPosts(filteredData);
    } catch (error) {
      console.error('Failed to fetch posts:', error);
      setPosts([]);
      setFetchError('获取帖子列表失败，请稍后重试');
    } finally {
      setIsLoadingPosts(false);
    }
  };

  const fetchMyPosts = async () => {
    try {
      const data = await communicationApi.getMyPosts();
      // 分离服务器数据和需要合并的乐观更新
      const filteredData: CommunicationPost[] = [];
      for (const post of data) {
        if (optimisticUpdatesRef.current.has(post.id)) {
          const optimistic = optimisticUpdatesRef.current.get(post.id)!;
          filteredData.push({ ...post, ...optimistic.data });
        } else if (!deletedPostsRef.current.has(post.id)) {
          filteredData.push(post);
        }
      }
      setMyPosts(filteredData);
    } catch (error) {
      console.error('Failed to fetch my posts:', error);
      setMyPosts([]);
    }
  };

  // Fetch all approved posts for the home page
  const fetchAllPosts = async (page: number = currentPage, showSuccess: boolean = false) => {
    try {
      setLoadingAllPosts(true);
      setFetchError(null);
      const data = await communicationApi.getAllApprovedPosts({ page, pageSize, sortBy: homeSortBy });

      // 获取所有帖子的ID
      const postIds = data.map((post: CommunicationPost) => post.id);

      // 批量获取用户的反应状态
      let userReactions: Record<string, { like: boolean; flower: boolean }> = {};
      if (postIds.length > 0 && user) {
        try {
          userReactions = await reactionApi.getUserReactions(postIds);
        } catch (error) {
          console.error('Failed to fetch user reactions:', error);
        }
      }

      // 分离服务器数据和需要合并的乐观更新
      const filteredData: CommunicationPost[] = [];
      for (const post of data) {
        const postWithReactions = {
          ...post,
          userLiked: userReactions[post.id]?.like || false,
          userFlowered: userReactions[post.id]?.flower || false
        };
        if (optimisticUpdatesRef.current.has(post.id)) {
          const optimistic = optimisticUpdatesRef.current.get(post.id)!;
          filteredData.push({ ...postWithReactions, ...optimistic.data });
        } else if (!deletedPostsRef.current.has(post.id)) {
          filteredData.push(postWithReactions);
        }
      }

      setAllPosts(filteredData);
      setCurrentPage(page);
      // Show success message if requested (e.g., after manual refresh)
      if (showSuccess) {
        setAuditSuccessMessage(`已刷新，共 ${filteredData.length} 条动态`);
      }
    } catch (error) {
      console.error('Failed to fetch all posts:', error);
      setAllPosts([]);
      setFetchError('获取数据失败，请稍后重试');
    } finally {
      setLoadingAllPosts(false);
    }
  };

  // Handle manual refresh with feedback
  const handleRefresh = async () => {
    clearRequestCache('/communication/all');
    clearRequestCache('/reactions/user-reactions');
    await fetchAllPosts(currentPage, true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      await communicationApi.submitPost({
        type: activeTab.toUpperCase() as 'COURSE' | 'EXAM' | 'SUGGESTION',
        targetId: activeTab === 'suggestion' ? null : selectedTarget,
        category: activeTab === 'suggestion' ? category : null,
        content: content.trim(),
        isAnonymous
      });
      setSubmitSuccess(true);
      setContent('');
      setIsAnonymous(false);
      setCategory('');
      
      // Refresh posts if showing current target
      if (selectedTarget) {
        await fetchPosts();
      }
      
      // Refresh home page posts if user is on home tab
      if (activeTab === 'home') {
        await fetchAllPosts();
      }
    } catch (error) {
      console.error('Failed to submit post:', error);
      setSubmitError('提交失败，请稍后重试');
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderPosts = () => {
    if (selectedTarget) {
      if (isLoadingPosts) {
        return (
          <div className="text-center py-8 text-gray-500">
            <i className="fas fa-spinner fa-spin text-4xl mb-2"></i>
            <p>加载中...</p>
          </div>
        );
      }
      return (
        <div className="space-y-4">
          {/* 排序选择器 */}
          <div className="flex justify-end mb-4">
            <SortSelector
              value={courseSortBy}
              onChange={(value) => {
                clearRequestCache('/communication');
                clearRequestCache('/reactions/user-reactions');
                setCourseSortBy(value);
              }}
            />
          </div>

          {posts.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <i className="fas fa-comments text-4xl mb-2"></i>
              <p>暂无评论，快来发表第一条吧！</p>
            </div>
          ) : (
            posts.map(post => (
              <div key={post.id} className="bg-white rounded-lg shadow-sm p-4 border border-gray-200">
                <div className="flex justify-between items-start mb-2">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">
                        {post.is_anonymous ? '匿名用户' : post.username || '未知用户'}
                      </span>
                      {!post.is_anonymous && post.department && (
                        <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                          {post.department}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-gray-500">
                      {new Date(post.created_at).toLocaleString()}
                    </span>
                  </div>
                  {/* 点赞/送花按钮 - 放在最右侧 */}
                  <ReactionButtons
                    postId={post.id}
                    initialLikeCount={post.like_count || 0}
                    initialFlowerCount={post.flower_count || 0}
                    initialUserLiked={post.userLiked}
                    initialUserFlowered={post.userFlowered}
                    size="small"
                  />
                </div>
                <div className="mb-3">
                  <p className="text-gray-700">{post.content}</p>
                </div>
              </div>
            ))
          )}
        </div>
      );
    }

    return (
      <div className="text-center py-12 text-gray-500">
        <i className="fas fa-search text-6xl mb-4"></i>
        <h3 className="text-xl font-medium mb-2">请选择一个{activeTab === 'course' ? '课程' : activeTab === 'exam' ? '考试' : '分类'}</h3>
        <p className="text-sm">选择后即可查看和发表评论</p>
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)', fontFamily: 'Georgia, Cambria, Times New Roman, Times, serif' }}>交流中心</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>分享学习心得，交流考试经验，提出宝贵建议</p>
        </div>
        <button
          className="px-4 py-2 rounded-lg text-sm font-medium transition-all hover:shadow-md"
          style={{ backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-secondary)' }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = 'var(--color-primary-light)';
            e.currentTarget.style.backgroundColor = 'white';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = 'transparent';
            e.currentTarget.style.backgroundColor = 'var(--bg-tertiary)';
          }}
          onClick={() => {
            setShowMyPostsModal(true);
            fetchMyPosts();
          }}
        >
          <i className="fas fa-history mr-2"></i>
          我的记录
        </button>
      </div>

      {/* Main Content */}
      <div className="flex gap-6 flex-1">
        {/* Left Sidebar / Tabs */}
        <div className="w-64 flex-shrink-0">
          <div className="bg-white rounded-lg overflow-hidden" style={{ boxShadow: 'var(--shadow-sm)', border: '1px solid rgba(196, 30, 58, 0.05)' }}>
            <nav className="p-2">
              {(['home', 'ai', 'suggestion', 'audit'] as TabType[]).map(tab => {
                // 只对管理员显示审核工作台
                if (tab === 'audit' && (user?.role !== 'ADMIN' && user?.role !== 'ENTERPRISE_ADMIN')) {
                  return null;
                }
                return (
                  <button
                    key={tab}
                    className={`w-full text-left px-4 py-3 rounded-lg font-medium transition-all mb-1 ${
                      activeTab === tab
                        ? 'text-white shadow-md'
                        : 'hover:bg-[var(--bg-primary)]'
                    }`}
                    style={activeTab === tab ? { background: 'var(--gradient-hero)' } : { color: 'var(--text-secondary)', backgroundColor: 'transparent' }}
                    onClick={() => {
                      setActiveTab(tab);
                      if (tab !== 'ai' && tab !== 'audit' && tab !== 'home') {
                        setSelectedTarget('');
                        setPosts([]);
                      }
                    }}
                  >
                    {tab === 'home' && <i className="fas fa-home mr-3"></i>}
                    {tab === 'course' && <i className="fas fa-book mr-3"></i>}
                    {tab === 'suggestion' && <i className="fas fa-lightbulb mr-3"></i>}
                    {tab === 'ai' && <i className="fas fa-robot mr-3"></i>}
                    {tab === 'audit' && <i className="fas fa-check-circle mr-3"></i>}
                    {tab === 'home' ? '首页' :
                     tab === 'course' ? '课程研讨区' :
                     tab === 'suggestion' ? '意见反馈箱' :
                     tab === 'ai' ? 'AI互动' :
                     '审核工作台'}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>

        {/* Right Content */}
        <div className="flex-1 bg-white rounded-lg overflow-hidden flex flex-col" style={{ boxShadow: 'var(--shadow-sm)', border: '1px solid rgba(196, 30, 58, 0.05)' }}>
          {/* Content Header */}
          {activeTab !== 'home' && activeTab !== 'ai' && activeTab !== 'audit' && (
            <div className="p-4 border-b border-gray-100">
              <div className="flex items-center gap-4">
                <div className="flex-1">
                  {activeTab === 'course' || activeTab === 'exam' ? (
                      <select
                        className="w-full p-2 border border-gray-300 rounded-lg focus:outline-none focus:border-[var(--color-primary-light)] focus:ring-1 focus:ring-[var(--color-primary-light)]"
                        style={{ backgroundColor: 'var(--bg-primary)' }}
                        value={selectedTarget}
                        onChange={(e) => {
                          setSelectedTarget(e.target.value);
                        }}
                      >
                        <option value="">
                          {activeTab === 'course' ? '选择课程' : '选择考试'}
                        </option>
                        {targets.map(target => (
                          <option key={target.id} value={target.id}>
                            {target.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        className="w-full p-2 border border-gray-300 rounded-lg focus:outline-none focus:border-[var(--color-primary-light)] focus:ring-1 focus:ring-[var(--color-primary-light)]"
                        style={{ backgroundColor: 'var(--bg-primary)' }}
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                      >
                        <option value="">选择建议分类</option>
                        {suggestionCategories.map(cat => (
                          <option key={cat} value={cat}>
                            {cat === 'BUG' ? '系统Bug' :
                             cat === 'COURSE_REQUEST' ? '课程需求' :
                             cat === 'ADMIN' ? '行政后勤' : '其他'}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              </div>
          )}

          {/* Posts Area */}
          <div className="flex-1 p-4 overflow-y-auto max-h-[calc(100vh-200px)]">
            {activeTab === 'home' && (
              // 交流中心首页
              <div>
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-xl font-semibold">最新动态</h2>
                  <div className="flex items-center gap-3">
                    <SortSelector
                      value={homeSortBy}
                      onChange={(value) => {
                        clearRequestCache('/communication/all');
                        clearRequestCache('/reactions/user-reactions');
                        setHomeSortBy(value);
                      }}
                    />
                    <button
                      onClick={handleRefresh}
                      disabled={loadingAllPosts}
                      className="px-4 py-1.5 rounded-full font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 text-sm"
                      style={{
                        background: 'linear-gradient(135deg, #f8f4f4 0%, #fdf8f8 100%)',
                        color: '#c41e3a',
                        border: '1px solid #e8d5d5',
                        boxShadow: '0 2px 8px rgba(196, 30, 58, 0.1)'
                      }}
                    >
                      <i className={`fas fa-sync-alt ${loadingAllPosts ? 'fa-spin' : ''}`}></i>
                      {loadingAllPosts ? '刷新中...' : '刷新'}
                    </button>
                  </div>
                </div>
                
                {/* Success/Error Messages */}
                {auditSuccessMessage && (
                  <div className="p-3 rounded-lg mb-4 text-sm animate-fade-in" style={{ backgroundColor: 'rgba(34, 197, 94, 0.1)', color: '#16a34a' }}>
                    <i className="fas fa-check-circle mr-2"></i>
                    {auditSuccessMessage}
                  </div>
                )}
                
                {fetchError && (
                  <div className="p-3 rounded-lg mb-4 text-sm animate-fade-in" style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#dc2626' }}>
                    <i className="fas fa-exclamation-circle mr-2"></i>
                    {fetchError}
                  </div>
                )}
                
                {loadingAllPosts ? (
                  <div className="text-center py-8 text-gray-500">
                    <i className="fas fa-spinner fa-spin text-4xl mb-2"></i>
                    <p>加载中...</p>
                  </div>
                ) : allPosts.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    <i className="fas fa-comments text-4xl mb-2"></i>
                    <p>暂无动态，快来发表第一条吧！</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {allPosts.map(post => (
                      <div key={post.id} className="border border-gray-200 rounded-lg p-4 hover:shadow-sm transition-shadow">
                        <div className="flex justify-between items-start mb-2">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2">
                              <span className="font-medium">
                                {post.is_anonymous ? '匿名用户' : post.username || '未知用户'}
                              </span>
                              {!post.is_anonymous && post.department && (
                                <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                                  {post.department}
                                </span>
                              )}
                              <span className="text-xs text-gray-500">
                                {new Date(post.created_at).toLocaleString()}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                                post.type === 'COURSE' ? 'bg-[rgba(196,30,58,0.1)] text-[var(--color-primary)]' :
                                post.type === 'EXAM' ? 'bg-[rgba(139,92,246,0.1)] text-[#8b5cf6]' :
                                'bg-[rgba(245,158,11,0.1)] text-[#d97706]'
                              }`}>
                                {post.type === 'COURSE' ? '课程心得' :
                                 post.type === 'EXAM' ? '考试心得' :
                                 '意见建议'}
                              </span>
                              {/* 置顶标签 */}
                              {post.is_pinned && (
                                <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-[var(--gradient-hero)] text-white">
                                  <i className="fas fa-thumbtack mr-1"></i>
                                  已置顶
                                </span>
                              )}
                            </div>
                          </div>
                          {/* 点赞/送花按钮 - 放在最右侧 */}
                          <ReactionButtons
                            postId={post.id}
                            initialLikeCount={post.like_count || 0}
                            initialFlowerCount={post.flower_count || 0}
                            initialUserLiked={post.userLiked}
                            initialUserFlowered={post.userFlowered}
                            size="small"
                          />
                        </div>
                        <div className="mb-2">
                          <p className="text-gray-700">{post.content}</p>
                        </div>
                        {post.category && (
                          <div className="mt-2">
                            <span className="text-xs text-gray-500">
                              分类：{post.category === 'BUG' ? '系统Bug' :
                                    post.category === 'COURSE_REQUEST' ? '课程需求' :
                                    post.category === 'ADMIN' ? '行政后勤' : '其他'}
                            </span>
                          </div>
                        )}
                        {/* 关联课程信息 */}
                        {post.type === 'COURSE' && post.target_id && (
                          <div className="mt-2">
                            <a
                              href={`#`}
                              className="text-xs flex items-center gap-1 transition-all hover:opacity-80"
                              style={{ color: 'var(--color-primary)' }}
                              onClick={(e) => {
                                e.preventDefault();
                                // 跳转到课程学习界面
                                window.location.href = `/#/course-learning?courseId=${post.target_id}`;
                              }}
                            >
                              <i className="fas fa-link" style={{ color: 'var(--color-primary-light)' }}></i>
                              关联课程：{post.target_name || post.target_id}
                            </a>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                
                {/* Pagination */}
                <div className="flex justify-center mt-6">
                  <nav className="inline-flex rounded-md shadow">
                    <button
                      onClick={() => currentPage > 1 && fetchAllPosts(currentPage - 1)}
                      disabled={currentPage === 1}
                      className="px-3 py-1 rounded-l-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <i className="fas fa-chevron-left mr-1"></i> 上一页
                    </button>
                    <button
                      onClick={() => fetchAllPosts(currentPage + 1)}
                      className="px-3 py-1 rounded-r-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50"
                    >
                      下一页 <i className="fas fa-chevron-right ml-1"></i>
                    </button>
                  </nav>
                  <span className="ml-4 text-sm text-gray-500">
                    第 {currentPage} 页
                  </span>
                </div>
              </div>
            )}

            {activeTab === 'ai' && (
              // AI互动子模块
              <div className="h-full">
                <h2 className="text-xl font-semibold mb-4" style={{ color: 'var(--text-primary)' }}>AI互动</h2>
                <div className="bg-white rounded-xl flex flex-col overflow-hidden max-h-[calc(100vh-250px)] h-[530px]" style={{ boxShadow: 'var(--shadow-sm)', border: '1px solid rgba(196, 30, 58, 0.05)' }}>
                  {/* Chat Messages with Custom Scrollbar */}
                  <div className="flex-1 p-6 overflow-y-auto custom-scrollbar">
                    <div className="space-y-4">
                      {messages.map((message, index) => (
                        <div key={index} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                          <div 
                            className={`max-w-[80%] rounded-lg p-4 ${message.role === 'user' ? 'text-white' : 'text-gray-800'}`}
                            style={message.role === 'user' ? { background: 'var(--gradient-hero)' } : { backgroundColor: 'var(--bg-tertiary)' }}
                          >
                            <p className="whitespace-pre-wrap">{message.text}</p>
                          </div>
                        </div>
                      ))}
                      {loading && (
                        <div className="flex justify-start">
                          <div className="max-w-[80%] rounded-lg p-4 flex items-center" style={{ backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-secondary)' }}>
                            <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 mr-2" style={{ borderColor: 'var(--color-primary)' }}></div>
                            <p>AI正在思考...</p>
                          </div>
                        </div>
                      )}
                      {/* Empty div to scroll to bottom */}
                      <div ref={messagesEndRef} />
                    </div>
                  </div>

                  {/* Chat Input */}
                  <div className="p-4 border-t border-gray-100">
                    <div className="flex gap-3">
                      <input
                        type="text"
                        placeholder="输入您的问题..."
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        onKeyPress={(e) => e.key === 'Enter' && handleSend()}
                        disabled={loading}
                        className="flex-1 px-4 py-2 border rounded-lg focus:outline-none disabled:opacity-50 transition-all"
                        style={{ 
                          borderColor: 'var(--bg-tertiary)', 
                          backgroundColor: 'var(--bg-primary)',
                          color: 'var(--text-primary)'
                        }}
                        onFocus={(e) => {
                          e.currentTarget.style.borderColor = 'var(--color-primary-light)';
                          e.currentTarget.style.backgroundColor = 'white';
                        }}
                        onBlur={(e) => {
                          e.currentTarget.style.borderColor = 'var(--bg-tertiary)';
                          e.currentTarget.style.backgroundColor = 'var(--bg-primary)';
                        }}
                      />
                      <button
                        onClick={handleSend}
                        disabled={loading}
                        className="px-6 py-2 rounded-full font-medium transition-all disabled:opacity-50 hover:shadow-md"
                        style={{
                          background: 'linear-gradient(135deg, #f8f4f4 0%, #fdf8f8 100%)',
                          color: '#c41e3a',
                          border: '1px solid #e8d5d5',
                          boxShadow: '0 2px 8px rgba(196, 30, 58, 0.1)'
                        }}
                      >
                        {loading ? '发送中...' : '发送'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'audit' && (
              // 管理员审核工作台
              <div>
                <div className="mb-4">
                  <h2 className="text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>审核工作台</h2>
                </div>

                {/* 审核成功提示 */}
                {auditSuccessMessage && (
                  <div className="p-3 rounded-lg mb-4 text-sm animate-fade-in" style={{ backgroundColor: 'rgba(34, 197, 94, 0.1)', color: '#16a34a' }}>
                    <i className="fas fa-check-circle mr-2"></i>
                    {auditSuccessMessage}
                  </div>
                )}

                {/* 审核工作台标签页 */}
                <div className="mb-4 border-b border-gray-200">
                  <div className="flex space-x-8">
                    <button
                      className={`py-2 px-1 border-b-2 font-medium text-sm transition-colors ${auditActiveTab === 'pending' ? 'border-[var(--color-primary)] text-[var(--color-primary)]' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}
                      onClick={() => setAuditActiveTab('pending')}
                    >
                      待审核内容
                      <span className="ml-2 text-xs px-2 py-0.5 rounded-full" style={{ backgroundColor: 'rgba(196, 30, 58, 0.1)', color: 'var(--color-primary)' }}>
                        {pendingTotalCount}
                      </span>
                    </button>
                    <button
                      className={`py-2 px-1 border-b-2 font-medium text-sm transition-colors ${auditActiveTab === 'approved' ? 'border-[var(--color-primary)] text-[var(--color-primary)]' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}
                      onClick={() => setAuditActiveTab('approved')}
                    >
                      已通过内容管理
                      <span className="ml-2 text-xs px-2 py-0.5 rounded-full" style={{ backgroundColor: 'rgba(34, 197, 94, 0.1)', color: '#16a34a' }}>
                        {approvedTotalCount}
                      </span>
                    </button>
                  </div>
                </div>

                {/* 待审核内容标签页 */}
                {auditActiveTab === 'pending' && (
                  <div>
                    {loadingPendingPosts ? (
                      <div className="text-center py-8 text-gray-500">
                        <i className="fas fa-spinner fa-spin text-4xl mb-2"></i>
                        <p>加载中...</p>
                      </div>
                    ) : pendingPosts.length === 0 ? (
                      <div className="text-center py-8 text-gray-500">
                        <i className="fas fa-check-circle text-4xl mb-2"></i>
                        <p>暂无待审核内容</p>
                      </div>
                    ) : (
                      <div className="space-y-4 max-h-[calc(100vh-300px)] overflow-y-auto pr-2">
                        {pendingPosts.map(post => (
                          <div key={post.id} className="border border-gray-200 rounded-lg p-5 hover:shadow-md transition-shadow duration-200 bg-white">
                            <div className="flex justify-between items-start mb-4">
                              <div className="flex flex-col gap-2">
                                <div className="flex items-center gap-3 flex-wrap">
                                  {/* 主分类标签 */}
                                  <span className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${post.type === 'COURSE' ? 'bg-[rgba(196,30,58,0.1)] text-[var(--color-primary)] hover:bg-[rgba(196,30,58,0.15)]' : post.type === 'EXAM' ? 'bg-[rgba(139,92,246,0.1)] text-[#8b5cf6] hover:bg-[rgba(139,92,246,0.15)]' : 'bg-[rgba(245,158,11,0.1)] text-[#d97706] hover:bg-[rgba(245,158,11,0.15)]'}`}>
                                    <i className={`fas fa-${post.type === 'COURSE' ? 'book' : post.type === 'EXAM' ? 'clipboard-check' : 'lightbulb'} mr-1`}></i>
                                    {post.type === 'COURSE' ? '课程心得' : post.type === 'EXAM' ? '考试心得' : '意见建议'}
                                  </span>
                                  
                                  {/* 建议子类标签 */}
                                  {post.category && (
                                    <span className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${post.category === 'BUG' ? 'bg-[rgba(239,68,68,0.1)] text-[#ef4444] hover:bg-[rgba(239,68,68,0.15)]' : post.category === 'COURSE_REQUEST' ? 'bg-[rgba(139,92,246,0.1)] text-[#8b5cf6] hover:bg-[rgba(139,92,246,0.15)]' : post.category === 'ADMIN' ? 'bg-[rgba(249,115,22,0.1)] text-[#f97316] hover:bg-[rgba(249,115,22,0.15)]' : 'bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:bg-[var(--bg-primary)]'}`}>
                                      {post.category === 'BUG' ? '系统Bug' : post.category === 'COURSE_REQUEST' ? '课程需求' : post.category === 'ADMIN' ? '行政后勤' : '其他'}
                                    </span>
                                  )}
                                  
                                  {/* 匿名标签 */}
                                  {post.is_anonymous && (
                                    <span className="px-3 py-1 rounded-full text-xs font-medium transition-colors bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:bg-[var(--bg-primary)]">
                                      <i className="fas fa-user-secret mr-1"></i>
                                      匿名
                                    </span>
                                  )}
                                  
                                  {/* 提交时间 */}
                                  <span className="text-xs" style={{ color: 'var(--color-primary-light)' }}>
                                    <i className="fas fa-clock mr-1"></i>
                                    {new Date(post.created_at).toLocaleString()}
                                  </span>
                                </div>

                                {/* 用户信息 */}
                                <div className="flex items-center gap-2">
                                  <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                                    {post.username || '未知用户'}
                                  </span>
                                  {post.department && (
                                    <span className="text-xs px-2 py-0.5 rounded-full" style={{ backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-muted)' }}>
                                      {post.department}
                                    </span>
                                  )}
                                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                                    ID: {post.user_id?.substring(0, 8)}
                                  </span>
                                </div>
                              </div>
                              
                              {/* 审核操作按钮 */}
                              <div className="flex gap-3">
                                <button
                                  className="px-5 py-2 text-white rounded-lg transition-all duration-200 text-sm flex items-center gap-2 shadow-sm hover:shadow disabled:opacity-50 disabled:cursor-not-allowed"
                                  style={{ backgroundColor: '#16a34a' }}
                                  onMouseEnter={(e) => { if (!processingIds.has(post.id)) e.currentTarget.style.backgroundColor = '#15803d'; }}
                                  onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#16a34a'; }}
                                  onClick={() => handleApprove(post.id)}
                                  disabled={processingIds.has(post.id)}
                                >
                                  {processingIds.has(post.id) ? (
                                    <i className="fas fa-spinner fa-spin"></i>
                                  ) : (
                                    <i className="fas fa-check"></i>
                                  )}
                                  通过
                                </button>
                                <button
                                  className="px-5 py-2 text-white rounded-lg transition-all duration-200 text-sm flex items-center gap-2 shadow-sm hover:shadow disabled:opacity-50 disabled:cursor-not-allowed"
                                  style={{ backgroundColor: '#dc2626' }}
                                  onMouseEnter={(e) => { if (!processingIds.has(post.id)) e.currentTarget.style.backgroundColor = '#b91c1c'; }}
                                  onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#dc2626'; }}
                                  onClick={() => handleReject(post)}
                                  disabled={processingIds.has(post.id)}
                                >
                                  {processingIds.has(post.id) ? (
                                    <i className="fas fa-spinner fa-spin"></i>
                                  ) : (
                                    <i className="fas fa-times"></i>
                                  )}
                                  驳回
                                </button>
                              </div>
                            </div>
                            
                            {/* 内容展示 */}
                            <div className="mb-4 p-4 rounded-lg border" style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'rgba(196, 30, 58, 0.05)' }}>
                              <div className="whitespace-pre-wrap break-words leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{post.content}</div>
                            </div>
                            
                            {/* 关联信息 */}
                            <TargetInfoDisplay post={post} />
                          </div>
                        ))}
                      </div>
                    )}
                    
                    {/* Pagination */}
                    <div className="flex justify-center mt-6">
                      <nav className="inline-flex rounded-md shadow">
                        <button
                          onClick={() => currentPendingPage > 1 && fetchPendingPosts(currentPendingPage - 1)}
                          disabled={currentPendingPage === 1}
                          className="px-3 py-1 rounded-l-md border bg-white text-sm font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                          style={{ borderColor: 'var(--bg-tertiary)', color: 'var(--text-muted)' }}
                          onMouseEnter={(e) => { if (currentPendingPage > 1) { e.currentTarget.style.backgroundColor = 'var(--bg-primary)'; e.currentTarget.style.color = 'var(--color-primary)'; } }}
                          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'white'; e.currentTarget.style.color = 'var(--text-muted)'; }}
                        >
                          <i className="fas fa-chevron-left mr-1"></i> 上一页
                        </button>
                        <button
                          onClick={() => currentPendingPage < pendingTotalPages && fetchPendingPosts(currentPendingPage + 1)}
                          disabled={currentPendingPage >= pendingTotalPages}
                          className="px-3 py-1 rounded-r-md border bg-white text-sm font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                          style={{ borderColor: 'var(--bg-tertiary)', color: 'var(--text-muted)' }}
                          onMouseEnter={(e) => { if (currentPendingPage < pendingTotalPages) { e.currentTarget.style.backgroundColor = 'var(--bg-primary)'; e.currentTarget.style.color = 'var(--color-primary)'; } }}
                          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'white'; e.currentTarget.style.color = 'var(--text-muted)'; }}
                        >
                          下一页 <i className="fas fa-chevron-right ml-1"></i>
                        </button>
                      </nav>
                      <span className="ml-4 text-sm" style={{ color: 'var(--text-muted)' }}>
                        第 {currentPendingPage} / {pendingTotalPages} 页，共 {pendingTotalCount} 条
                      </span>
                    </div>
                  </div>
                )}

                {/* 已通过内容管理标签页 */}
                {auditActiveTab === 'approved' && (
                  <div>
                    {loadingApprovedPosts ? (
                      <div className="text-center py-8 text-gray-500">
                        <i className="fas fa-spinner fa-spin text-4xl mb-2"></i>
                        <p>加载中...</p>
                      </div>
                    ) : approvedPosts.length === 0 ? (
                      <div className="text-center py-8 text-gray-500">
                        <i className="fas fa-check-circle text-4xl mb-2"></i>
                        <p>暂无已通过内容</p>
                      </div>
                    ) : (
                      <div className="space-y-4 max-h-[calc(100vh-300px)] overflow-y-auto pr-2">
                        {approvedPosts.map(post => (
                          <div key={post.id} className="border border-gray-200 rounded-lg p-5 hover:shadow-md transition-shadow duration-200 bg-white">
                            <div className="flex justify-between items-start mb-4">
                              <div className="flex flex-col gap-2">
                                <div className="flex items-center gap-3 flex-wrap">
                                  {/* 主分类标签 */}
                                  <span className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${post.type === 'COURSE' ? 'bg-[rgba(196,30,58,0.1)] text-[var(--color-primary)] hover:bg-[rgba(196,30,58,0.15)]' : post.type === 'EXAM' ? 'bg-[rgba(139,92,246,0.1)] text-[#8b5cf6] hover:bg-[rgba(139,92,246,0.15)]' : 'bg-[rgba(245,158,11,0.1)] text-[#d97706] hover:bg-[rgba(245,158,11,0.15)]'}`}>
                                    <i className={`fas fa-${post.type === 'COURSE' ? 'book' : post.type === 'EXAM' ? 'clipboard-check' : 'lightbulb'} mr-1`}></i>
                                    {post.type === 'COURSE' ? '课程心得' : post.type === 'EXAM' ? '考试心得' : '意见建议'}
                                  </span>
                                  
                                  {/* 建议子类标签 */}
                                  {post.category && (
                                    <span className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${post.category === 'BUG' ? 'bg-[rgba(239,68,68,0.1)] text-[#ef4444] hover:bg-[rgba(239,68,68,0.15)]' : post.category === 'COURSE_REQUEST' ? 'bg-[rgba(139,92,246,0.1)] text-[#8b5cf6] hover:bg-[rgba(139,92,246,0.15)]' : post.category === 'ADMIN' ? 'bg-[rgba(249,115,22,0.1)] text-[#f97316] hover:bg-[rgba(249,115,22,0.15)]' : 'bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:bg-[var(--bg-primary)]'}`}>
                                      {post.category === 'BUG' ? '系统Bug' : post.category === 'COURSE_REQUEST' ? '课程需求' : post.category === 'ADMIN' ? '行政后勤' : '其他'}
                                    </span>
                                  )}
                                  
                                  {/* 匿名标签 */}
                                  {post.is_anonymous && (
                                    <span className="px-3 py-1 rounded-full text-xs font-medium transition-colors bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:bg-[var(--bg-primary)]">
                                      <i className="fas fa-user-secret mr-1"></i>
                                      匿名
                                    </span>
                                  )}
                                  
                                  {/* 置顶标签 */}
                                  {post.is_pinned && (
                                    <span className="px-3 py-1 rounded-full text-xs font-medium transition-colors bg-[var(--gradient-hero)] text-white">
                                      <i className="fas fa-thumbtack mr-1"></i>
                                      已置顶
                                    </span>
                                  )}
                                  
                                  {/* 提交时间 */}
                                  <span className="text-xs" style={{ color: 'var(--color-primary-light)' }}>
                                    <i className="fas fa-clock mr-1"></i>
                                    {new Date(post.created_at).toLocaleString()}
                                  </span>
                                </div>

                                {/* 用户信息 */}
                                <div className="flex items-center gap-2">
                                  <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                                    {post.username || '未知用户'}
                                  </span>
                                  {post.department && (
                                    <span className="text-xs px-2 py-0.5 rounded-full" style={{ backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-muted)' }}>
                                      {post.department}
                                    </span>
                                  )}
                                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                                    ID: {post.user_id?.substring(0, 8)}
                                  </span>
                                </div>
                              </div>

                              {/* 管理操作按钮 */}
                              <div className="flex gap-3">
                                <button
                                  className={`px-5 py-2 rounded-lg transition-all duration-200 text-sm flex items-center gap-2 shadow-sm hover:shadow disabled:opacity-50 disabled:cursor-not-allowed text-white`}
                                  style={{ backgroundColor: post.is_pinned ? '#4b5563' : '#ca8a04' }}
                                  onMouseEnter={(e) => { if (!processingIds.has(post.id)) e.currentTarget.style.backgroundColor = post.is_pinned ? '#374151' : '#a16207'; }}
                                  onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = post.is_pinned ? '#4b5563' : '#ca8a04'; }}
                                  onClick={() => handleTogglePin(post.id, post.is_pinned)}
                                  disabled={processingIds.has(post.id)}
                                >
                                  {processingIds.has(post.id) ? (
                                    <i className="fas fa-spinner fa-spin"></i>
                                  ) : (
                                    <i className="fas fa-thumbtack"></i>
                                  )}
                                  {post.is_pinned ? '取消置顶' : '置顶'}
                                </button>
                                <button
                                  className="px-5 py-2 text-white rounded-lg transition-all duration-200 text-sm flex items-center gap-2 shadow-sm hover:shadow disabled:opacity-50 disabled:cursor-not-allowed"
                                  style={{ backgroundColor: '#dc2626' }}
                                  onMouseEnter={(e) => { if (!processingIds.has(post.id)) e.currentTarget.style.backgroundColor = '#b91c1c'; }}
                                  onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#dc2626'; }}
                                  onClick={() => handleDeletePost(post.id)}
                                  disabled={processingIds.has(post.id)}
                                >
                                  {processingIds.has(post.id) ? (
                                    <i className="fas fa-spinner fa-spin"></i>
                                  ) : (
                                    <i className="fas fa-trash"></i>
                                  )}
                                  删除
                                </button>
                              </div>
                            </div>
                            
                            {/* 内容展示 */}
                            <div className="mb-4 p-4 rounded-lg border" style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'rgba(196, 30, 58, 0.05)' }}>
                              <div className="whitespace-pre-wrap break-words leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{post.content}</div>
                            </div>
                            
                            {/* 关联信息 */}
                            <TargetInfoDisplay post={post} />
                          </div>
                        ))}
                      </div>
                    )}
                    
                    {/* Pagination */}
                    <div className="flex justify-center mt-6">
                      <nav className="inline-flex rounded-md shadow">
                        <button
                          onClick={() => currentApprovedPage > 1 && fetchApprovedPosts(currentApprovedPage - 1, true)}
                          disabled={currentApprovedPage === 1}
                          className="px-3 py-1 rounded-l-md border bg-white text-sm font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                          style={{ borderColor: 'var(--bg-tertiary)', color: 'var(--text-muted)' }}
                          onMouseEnter={(e) => { if (currentApprovedPage > 1) { e.currentTarget.style.backgroundColor = 'var(--bg-primary)'; e.currentTarget.style.color = 'var(--color-primary)'; } }}
                          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'white'; e.currentTarget.style.color = 'var(--text-muted)'; }}
                        >
                          <i className="fas fa-chevron-left mr-1"></i> 上一页
                        </button>
                        <button
                          onClick={() => fetchApprovedPosts(currentApprovedPage + 1, true)}
                          className="px-3 py-1 rounded-r-md border bg-white text-sm font-medium transition-all"
                          style={{ borderColor: 'var(--bg-tertiary)', color: 'var(--text-muted)' }}
                          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'var(--bg-primary)'; e.currentTarget.style.color = 'var(--color-primary)'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'white'; e.currentTarget.style.color = 'var(--text-muted)'; }}
                        >
                          下一页 <i className="fas fa-chevron-right ml-1"></i>
                        </button>
                      </nav>
                      <span className="ml-4 text-sm" style={{ color: 'var(--text-muted)' }}>
                        第 {currentApprovedPage} 页
                      </span>
                    </div>
                  </div>
                )}

                {/* 驳回理由模态框 */}
                {showRejectModal && selectedPost && (
                  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-lg w-full max-w-md" style={{ boxShadow: 'var(--shadow-lg)' }}>
                      {/* 模态框头部 */}
                      <div className="px-6 py-4 border-b border-gray-100">
                        <div className="flex justify-between items-start">
                          <h3 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>驳回内容</h3>
                          <button
                            className="transition-colors focus:outline-none focus:ring-2 focus:ring-gray-300 rounded-full p-1"
                            style={{ color: 'var(--text-muted)' }}
                            onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-primary)'; }}
                            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; }}
                            onClick={closeRejectModal}
                          >
                            <i className="fas fa-times text-xl"></i>
                          </button>
                        </div>
                      </div>
                      
                      {/* 模态框内容 */}
                      <div className="px-6 py-4">
                        {/* 内容信息 */}
                        <div className="mb-4">
                          <div className="mb-3">
                            <div>
                              <p className="text-xs mb-1" style={{ color: 'var(--text-muted)' }}>提交人</p>
                              <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                                {selectedPost.is_anonymous ? '匿名用户' : (selectedPost.username || '未知用户')}
                                {selectedPost.department && <span className="ml-2 text-xs px-2 py-0.5 rounded-full" style={{ backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-muted)' }}>{selectedPost.department}</span>}
                              </p>
                            </div>
                          </div>
                          
                          {/* 内容预览 */}
                          <div className="mb-4">
                            <p className="text-xs mb-1" style={{ color: 'var(--text-muted)' }}>内容预览</p>
                            <div className="p-3 rounded-lg border" style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'rgba(196, 30, 58, 0.05)' }}>
                              <p className="text-sm whitespace-pre-wrap break-words" style={{ color: 'var(--text-secondary)' }}>
                                {selectedPost.content}
                              </p>
                            </div>
                          </div>
                          
                          {/* 驳回理由输入 */}
                          <div>
                            <label className="block text-sm font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                              驳回理由 <span style={{ color: '#dc2626' }}>*</span>
                            </label>
                            <textarea
                              className="w-full border rounded-lg p-3 min-h-[120px] resize-vertical transition-all focus:outline-none"
                              style={{ borderColor: 'var(--bg-tertiary)', backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)' }}
                              onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--color-primary-light)'; e.currentTarget.style.backgroundColor = 'white'; }}
                              onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--bg-tertiary)'; e.currentTarget.style.backgroundColor = 'var(--bg-primary)'; }}
                              placeholder="请输入驳回理由，字数限制1-200字..."
                              value={rejectReason}
                              onChange={(e) => setRejectReason(e.target.value)}
                              maxLength={200}
                            ></textarea>

                            {/* 字数统计 */}
                            <div className="flex justify-between items-center mt-2">
                              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                                请说明驳回原因，以便用户了解改进方向
                              </p>
                              <p className={`text-xs font-medium ${rejectReason.length < 1 ? 'text-red-500' : rejectReason.length > 180 ? 'text-yellow-600' : ''}`} style={rejectReason.length >= 1 && rejectReason.length <= 180 ? { color: 'var(--text-muted)' } : {}}>
                                {rejectReason.length}/200
                              </p>
                            </div>

                            {/* 字数提示 */}
                            {rejectReason.length < 1 && (
                              <p className="text-xs text-red-500 mt-1">
                                <i className="fas fa-exclamation-circle mr-1"></i>
                                请输入驳回理由
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                      
                      {/* 模态框底部 */}
                      <div className="px-6 py-4 border-t border-gray-100 flex justify-end gap-3">
                        <button
                          className="px-5 py-2 rounded-lg transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-gray-300 disabled:opacity-50 disabled:cursor-not-allowed"
                          style={{ backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-secondary)' }}
                          onMouseEnter={(e) => { if (!(selectedPost ? processingIds.has(selectedPost.id) : false)) { e.currentTarget.style.backgroundColor = 'var(--bg-primary)'; } }}
                          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'var(--bg-tertiary)'; }}
                          onClick={closeRejectModal}
                          disabled={selectedPost ? processingIds.has(selectedPost.id) : false}
                        >
                          取消
                        </button>
                        <button
                          className="px-5 py-2 text-white rounded-lg transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-red-300 flex items-center gap-2 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                          style={{ backgroundColor: '#dc2626' }}
                          onMouseEnter={(e) => { if (!((selectedPost ? processingIds.has(selectedPost.id) : false) || rejectReason.trim().length < 1)) { e.currentTarget.style.backgroundColor = '#b91c1c'; } }}
                          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#dc2626'; }}
                          onClick={handleRejectSubmit}
                          disabled={(selectedPost ? processingIds.has(selectedPost.id) : false) || rejectReason.trim().length < 1}
                        >
                          {selectedPost && processingIds.has(selectedPost.id) ? (
                            <i className="fas fa-spinner fa-spin"></i>
                          ) : (
                            <i className="fas fa-times"></i>
                          )}
                          确认驳回
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {(activeTab === 'course' || activeTab === 'exam' || activeTab === 'suggestion') && renderPosts()}
          </div>

          {/* Post Form */}
          {(activeTab === 'course' || activeTab === 'exam' || activeTab === 'suggestion') && (
            <div className="p-4 border-t border-gray-100" style={{ backgroundColor: 'var(--bg-primary)' }}>
              {submitSuccess && (
                <div className="p-3 rounded-lg mb-4 text-sm" style={{ backgroundColor: 'rgba(34, 197, 94, 0.1)', color: '#16a34a' }}>
                  <i className="fas fa-check-circle mr-2"></i>
                  提交成功，管理员审核通过后即可见
                </div>
              )}
              
              {submitError && (
                <div className="p-3 rounded-lg mb-4 text-sm" style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#dc2626' }}>
                  <i className="fas fa-exclamation-circle mr-2"></i>
                  {submitError}
                </div>
              )}
              
              {fetchError && (
                <div className="p-3 rounded-lg mb-4 text-sm" style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#dc2626' }}>
                  <i className="fas fa-exclamation-circle mr-2"></i>
                  {fetchError}
                </div>
              )}
              
              <form onSubmit={handleSubmit} className="space-y-3">
                <textarea
                  className="w-full p-3 border rounded-lg min-h-[100px] resize-vertical transition-all focus:outline-none"
                  style={{ borderColor: 'var(--bg-tertiary)', backgroundColor: 'white', color: 'var(--text-primary)' }}
                  onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--color-primary-light)'; }}
                  onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--bg-tertiary)'; }}
                  placeholder={`${
                    activeTab === 'course' ? '分享你的课程学习心得...' :
                    activeTab === 'exam' ? '分享你的考试经验...' :
                    '提出你的宝贵建议...'
                  }`}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  disabled={isSubmitting || !(selectedTarget || activeTab === 'suggestion' && category)}
                ></textarea>
                
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-4">
                    {activeTab === 'suggestion' && (
                      <label className="flex items-center gap-2 text-sm cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                        <input
                          type="checkbox"
                          checked={isAnonymous}
                          onChange={(e) => setIsAnonymous(e.target.checked)}
                          className="w-4 h-4 rounded"
                          style={{ accentColor: 'var(--color-primary)' }}
                        />
                        <span>匿名提交</span>
                      </label>
                    )}
                  </div>
                  
                  <button
                    type="submit"
                    className="px-6 py-2 rounded-full font-medium transition-all disabled:cursor-not-allowed hover:shadow-md"
                    style={{
                      background: 'linear-gradient(135deg, #f8f4f4 0%, #fdf8f8 100%)',
                      color: '#c41e3a',
                      border: '1px solid #e8d5d5',
                      boxShadow: '0 2px 8px rgba(196, 30, 58, 0.1)'
                    }}
                    disabled={isSubmitting || !content.trim() || !(selectedTarget || activeTab === 'suggestion' && category)}
                  >
                    {isSubmitting ? (
                      <i className="fas fa-spinner fa-spin mr-2"></i>
                    ) : (
                      <i className="fas fa-paper-plane mr-2"></i>
                    )}
                    发表{activeTab === 'suggestion' ? '建议' : '心得'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* 我的记录模态框 */}
      {showMyPostsModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-4xl max-h-[80vh] flex flex-col" style={{ boxShadow: 'var(--shadow-lg)' }}>
            {/* 模态框头部 */}
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center">
              <h3 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
                <i className="fas fa-history mr-2" style={{ color: 'var(--color-primary)' }}></i>
                我的记录
              </h3>
              <button
                className="transition-colors focus:outline-none focus:ring-2 focus:ring-gray-300 rounded-full p-1"
                style={{ color: 'var(--text-muted)' }}
                onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-primary)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; }}
                onClick={() => setShowMyPostsModal(false)}
              >
                <i className="fas fa-times text-xl"></i>
              </button>
            </div>

            {/* 模态框内容 */}
            <div className="flex-1 overflow-y-auto p-6">
              {myPosts.length === 0 ? (
                <div className="text-center py-12" style={{ color: 'var(--text-muted)' }}>
                  <i className="fas fa-file-alt text-5xl mb-4" style={{ color: 'var(--bg-tertiary)' }}></i>
                  <p className="text-lg" style={{ color: 'var(--text-secondary)' }}>暂无发布记录</p>
                  <p className="text-sm mt-2" style={{ color: 'var(--text-muted)' }}>您发布的内容将会显示在这里</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {myPosts.map(post => (
                    <div key={post.id} className="bg-white rounded-lg shadow-sm p-4 border border-gray-200 hover:shadow-md transition-shadow">
                      <div className="flex justify-between items-start mb-3">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-2">
                            <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                              {post.is_anonymous ? '匿名用户' : post.username || '未知用户'}
                            </span>
                            {!post.is_anonymous && post.department && (
                              <span className="text-xs px-2 py-0.5 rounded-full" style={{ backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-muted)' }}>
                                {post.department}
                              </span>
                            )}
                          </div>
                          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                            {new Date(post.created_at).toLocaleString()}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                            post.status === 'APPROVED' ? 'bg-[rgba(34,197,94,0.1)] text-[#16a34a]' :
                            post.status === 'PENDING' ? 'bg-[rgba(245,158,11,0.1)] text-[#d97706]' :
                            'bg-[rgba(239,68,68,0.1)] text-[#dc2626]'
                          }`}>
                            {post.status === 'APPROVED' ? '已发布' :
                             post.status === 'PENDING' ? '审核中' :
                             '已驳回'}
                          </span>
                        </div>
                      </div>

                      {/* 类型标签 */}
                      <div className="flex items-center gap-2 mb-2">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          post.type === 'COURSE' ? 'bg-[rgba(196,30,58,0.1)] text-[var(--color-primary)]' :
                          post.type === 'EXAM' ? 'bg-[rgba(139,92,246,0.1)] text-[#8b5cf6]' :
                          'bg-[rgba(245,158,11,0.1)] text-[#d97706]'
                        }`}>
                          {post.type === 'COURSE' ? '课程心得' :
                           post.type === 'EXAM' ? '考试心得' :
                           '意见建议'}
                        </span>
                        {post.category && (
                          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                            {post.category === 'BUG' ? '系统Bug' :
                             post.category === 'COURSE_REQUEST' ? '课程需求' :
                             post.category === 'ADMIN' ? '行政后勤' : '其他'}
                          </span>
                        )}
                      </div>

                      <div className="mb-2">
                        <p className="whitespace-pre-wrap" style={{ color: 'var(--text-secondary)' }}>{post.content}</p>
                      </div>

                      {post.status === 'REJECTED' && post.audit_remark && (
                        <div className="mt-3 p-3 rounded-lg text-sm" style={{ backgroundColor: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.1)', color: '#dc2626' }}>
                          <i className="fas fa-exclamation-circle mr-2"></i>
                          <strong>驳回理由：</strong>{post.audit_remark}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 模态框底部 */}
            <div className="px-6 py-4 border-t border-gray-100 flex justify-end">
              <button
                className="px-5 py-2 rounded-lg transition-all duration-200"
                style={{ backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-secondary)' }}
                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'var(--bg-primary)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'var(--bg-tertiary)'; }}
                onClick={() => setShowMyPostsModal(false)}
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CommunicationCenter;

// Custom Scrollbar Styles
const style = document.createElement('style');
style.textContent = `
  .custom-scrollbar::-webkit-scrollbar {
    width: 6px;
  }
  
  .custom-scrollbar::-webkit-scrollbar-track {
    background: var(--bg-tertiary);
    border-radius: 3px;
  }
  
  .custom-scrollbar::-webkit-scrollbar-thumb {
    background: var(--color-primary-light);
    border-radius: 3px;
  }
  
  .custom-scrollbar::-webkit-scrollbar-thumb:hover {
    background: var(--color-primary);
  }
  
  @keyframes fadeIn {
    from {
      opacity: 0;
      transform: translateY(-10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
  
  .animate-fade-in {
    animation: fadeIn 0.3s ease-out;
  }
`;
document.head.appendChild(style);