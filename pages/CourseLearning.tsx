
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Course, Exam, Tag } from '../types';
import { courseApi, userApi, examApi, communicationApi, tagApi, fileApi } from '../services/apiService';
import { useAuth } from '../src/context/AuthContext';
import { useNotification } from '../src/context/NotificationContext';
import LearningElf from '../src/components/LearningElf';
import ReactionButtons from '../src/components/ReactionButtons';
import { TagFilter, CourseTagsDisplay } from '../src/components/TagCloud';
import { useStudyGuardContext } from '../src/modules/study-guard/StudyGuardProvider';
import { PresenceIndicator } from '../src/modules/study-guard/PresenceIndicator';

// API base URL for constructing image paths
const API_BASE_URL = '';

// --- Custom Video Player Component ---
const CustomVideoPlayer: React.FC<{ src: string; poster?: string; title: string; courseId: string }> = ({ src, poster, title, courseId }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const controlsTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastReportedMilestoneRef = useRef(0);

  // Format time (seconds -> MM:SS)
  const formatTime = (time: number) => {
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
  };

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // Report progress to backend
  const reportProgress = async (currentProgress: number) => {
    try {
      console.log(`Reporting progress for course ${courseId}: ${currentProgress}%`);
      const result = await courseApi.reportProgress(courseId, currentProgress);
      console.log('Progress reported successfully:', result);
    } catch (error) {
      console.error('Failed to report progress:', error);
    }
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const updateProgress = () => {
      const duration = video.duration || 0;
      const currentTime = video.currentTime || 0;
      const currentProgress = duration > 0 ? (currentTime / duration) * 100 : 0;
      setCurrentTime(currentTime);
      setProgress(currentProgress);
      
      // Check milestones (25%, 50%, 75%, 100%)
      const milestones = [25, 50, 75, 100];
      const lastMilestone = lastReportedMilestoneRef.current;
      
      // Find the highest milestone reached
      const reachedMilestone = milestones.filter(m => m > lastMilestone && m <= currentProgress).pop();
      
      if (reachedMilestone) {
        reportProgress(reachedMilestone);
        lastReportedMilestoneRef.current = reachedMilestone;
      }
    };

    const handleLoadedMetadata = () => {
      setDuration(video.duration);
    };

    const handleEnded = () => {
      setIsPlaying(false);
      // Ensure 100% is reported
      if (lastReportedMilestoneRef.current < 100) {
        reportProgress(100);
        lastReportedMilestoneRef.current = 100;
      }
    };

    video.addEventListener('timeupdate', updateProgress);
    video.addEventListener('loadedmetadata', handleLoadedMetadata);
    video.addEventListener('ended', handleEnded);

    return () => {
      video.removeEventListener('timeupdate', updateProgress);
      video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      video.removeEventListener('ended', handleEnded);
    };
  }, [courseId]);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (controlsTimeoutRef.current) {
        clearTimeout(controlsTimeoutRef.current);
      }
    };
  }, []);

  const togglePlay = () => {
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        videoRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTime = (Number(e.target.value) / 100) * duration;
    if (videoRef.current) {
      videoRef.current.currentTime = newTime;
      setProgress(Number(e.target.value));
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newVolume = Number(e.target.value);
    setVolume(newVolume);
    if (videoRef.current) {
      videoRef.current.volume = newVolume;
      setIsMuted(newVolume === 0);
    }
  };

  const toggleMute = () => {
    if (videoRef.current) {
      const newMutedState = !isMuted;
      setIsMuted(newMutedState);
      videoRef.current.muted = newMutedState;
      if (!newMutedState && volume === 0) {
        setVolume(0.5);
        videoRef.current.volume = 0.5;
      }
    }
  };

  const changeSpeed = (rate: number) => {
    if (videoRef.current) {
      videoRef.current.playbackRate = rate;
      setPlaybackRate(rate);
      setShowSpeedMenu(false);
    }
  };

  const toggleFullscreen = () => {
    if (!playerRef.current) return;

    if (!document.fullscreenElement) {
      playerRef.current.requestFullscreen().catch(err => {
        console.error(`Error attempting to enable full-screen mode: ${err.message}`);
      });
      setIsFullscreen(true);
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  const handleMouseMove = () => {
    setShowControls(true);
    if (controlsTimeoutRef.current) {
      clearTimeout(controlsTimeoutRef.current);
    }
    controlsTimeoutRef.current = setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) {
        setShowControls(false);
      }
    }, 3000);
  };

  return (
    <div
      ref={playerRef}
      className="relative w-full aspect-video bg-black rounded-xl overflow-hidden group shadow-2xl"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => isPlaying && setShowControls(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        className="w-full h-full object-contain"
        onClick={togglePlay}
        onContextMenu={(e) => e.preventDefault()}
      />

      {/* Center Play Button Overlay */}
      {!isPlaying && (
        <div 
          className="absolute inset-0 flex items-center justify-center bg-black/20 cursor-pointer backdrop-blur-[1px]"
          onClick={togglePlay}
        >
          <div className="w-20 h-20 bg-white/20 hover:bg-white/30 backdrop-blur-md rounded-full flex items-center justify-center transition-all hover:scale-110">
            <i className="fas fa-play text-3xl text-white ml-2"></i>
          </div>
        </div>
      )}

      {/* Control Bar */}
      <div className={`absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/80 to-transparent transition-opacity duration-300 ${showControls ? 'opacity-100' : 'opacity-0'}`}>
        {/* Progress Bar */}
        <div className="relative group/progress h-1 hover:h-2 bg-white/30 rounded-full mb-4 cursor-pointer transition-all">
          <div 
            className="absolute top-0 left-0 h-full bg-[#1677ff] rounded-full"
            style={{ width: `${progress}%` }}
          ></div>
          <input
            type="range"
            min="0"
            max="100"
            value={progress}
            onChange={handleSeek}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
          />
        </div>

        <div className="flex items-center justify-between text-white">
          <div className="flex items-center gap-4">
            <button onClick={togglePlay} className="hover:text-[#1677ff] transition-colors w-6">
              <i className={`fas ${isPlaying ? 'fa-pause' : 'fa-play'}`}></i>
            </button>
            
            <div className="flex items-center gap-2 group/volume relative">
              <button onClick={toggleMute} className="hover:text-[#1677ff] transition-colors w-6">
                <i className={`fas ${isMuted || volume === 0 ? 'fa-volume-mute' : 'fa-volume-up'}`}></i>
              </button>
              <div className="w-0 overflow-hidden group-hover/volume:w-24 transition-all duration-300 ease-out flex items-center">
                 <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.1"
                  value={isMuted ? 0 : volume}
                  onChange={handleVolumeChange}
                  className="w-20 h-1 bg-white/30 rounded-lg appearance-none cursor-pointer ml-2 accent-[#1677ff]"
                />
              </div>
            </div>

            <span className="text-xs font-medium font-mono text-gray-300">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>

          <div className="flex items-center gap-4">
             {/* Speed Control */}
            <div className="relative">
              <button 
                onClick={() => setShowSpeedMenu(!showSpeedMenu)}
                className="text-xs font-bold hover:text-[#1677ff] bg-white/10 hover:bg-white/20 px-2 py-1 rounded backdrop-blur-md transition-all"
              >
                {playbackRate}x
              </button>
              {showSpeedMenu && (
                <div className="absolute bottom-full mb-2 left-1/2 transform -translate-x-1/2 bg-black/80 backdrop-blur-md rounded-lg overflow-hidden flex flex-col shadow-xl min-w-[60px] animate-fade-in-up">
                  {[2.0, 1.5, 1.25, 1.0, 0.5].map((rate) => (
                    <button
                      key={rate}
                      onClick={() => changeSpeed(rate)}
                      className={`px-3 py-2 text-xs hover:bg-white/20 transition-colors ${playbackRate === rate ? 'text-[#1677ff] font-bold' : 'text-gray-200'}`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button onClick={toggleFullscreen} className="hover:text-[#1677ff] transition-colors">
              <i className={`fas ${isFullscreen ? 'fa-compress' : 'fa-expand'}`}></i>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// --- Simple Document Viewer Component ---
const DocumentViewer: React.FC<{ src: string; title: string; courseId: string; minStayTime: number; onScrollDepthChange?: (depth: number) => void }> = ({ src, title, courseId, minStayTime, onScrollDepthChange }) => {
  const [zoom, setZoom] = useState(100);
  const contentRef = useRef<HTMLDivElement>(null);
  const [isBottomReached, setIsBottomReached] = useState(false);
  const [stayTime, setStayTime] = useState(0);
  const stayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isCompletedRef = useRef(false);
  const currentScrollDepthRef = useRef(0);
  
  const handleDownload = () => {
    // Create a download link and trigger it
    const link = document.createElement('a');
    link.href = src;
    link.download = title;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Report progress to backend
  const reportProgress = async (progress: number) => {
    try {
      console.log(`Reporting document progress for course ${courseId}: ${progress}%`);
      const result = await courseApi.reportProgress(courseId, progress);
      console.log('Document progress reported successfully:', result);
    } catch (error) {
      console.error('Failed to report document progress:', error);
    }
  };

  // Check if scrolled to bottom and calculate scroll depth
  const checkScrollDepth = () => {
    if (!contentRef.current) return;
    
    const { scrollTop, scrollHeight, clientHeight } = contentRef.current;
    
    // Calculate scroll depth percentage
    const scrollDepthPercentage = Math.round((scrollTop / (scrollHeight - clientHeight)) * 100);
    const clampedDepth = Math.min(100, Math.max(0, scrollDepthPercentage));
    
    // Update current scroll depth ref
    if (clampedDepth !== currentScrollDepthRef.current) {
      currentScrollDepthRef.current = clampedDepth;
      // Call the callback to notify parent component
      onScrollDepthChange?.(clampedDepth);
    }
    
    const isAtBottom = scrollTop + clientHeight >= scrollHeight - 20; // Within 20px of bottom
    
    if (isAtBottom && !isBottomReached) {
      setIsBottomReached(true);
    } else if (!isAtBottom && isBottomReached) {
      setIsBottomReached(false);
      // Reset stay time if user scrolls up
      setStayTime(0);
      if (stayTimerRef.current) {
        clearInterval(stayTimerRef.current);
        stayTimerRef.current = null;
      }
    }
  };

  // Determine if the document is a PowerPoint or Word file
  const isOfficeDocument = src.endsWith('.ppt') || src.endsWith('.pptx') || src.endsWith('.docx');
  
  // Determine if the URL is a local URL (can't be accessed by external services like Google Docs Viewer)
  const isLocalUrl = src.startsWith('http://localhost') || src.startsWith('http://127.0.0.1');
  
  // Get the appropriate preview URL based on file type and URL accessibility
  const getPreviewUrl = () => {
    if (isOfficeDocument && !isLocalUrl) {
      // Use Google Docs Viewer for Office files only if the URL is publicly accessible
      return `https://docs.google.com/gview?url=${encodeURIComponent(src)}&embedded=true`;
    } else {
      // Use direct URL for PDF files or local Office files
      return src;
    }
  };
  
  // Track stay time at bottom
  useEffect(() => {
    if (isBottomReached && !isCompletedRef.current) {
      // Start timer if not already running
      if (!stayTimerRef.current) {
        stayTimerRef.current = setInterval(() => {
          setStayTime(prev => {
            const newTime = prev + 1;
            // Check if minimum stay time is reached
            if (newTime >= minStayTime && !isCompletedRef.current) {
              // Mark as completed
              reportProgress(100);
              isCompletedRef.current = true;
              // Clear timer
              if (stayTimerRef.current) {
                clearInterval(stayTimerRef.current);
                stayTimerRef.current = null;
              }
            }
            return newTime;
          });
        }, 1000);
      }
    }
    
    return () => {
      if (stayTimerRef.current) {
        clearInterval(stayTimerRef.current);
        stayTimerRef.current = null;
      }
    };
  }, [isBottomReached, minStayTime, courseId]);
  
  return (
    <div
      className="w-full aspect-[4/3] bg-gray-100 rounded-xl border border-gray-200 overflow-hidden flex flex-col relative group"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Document UI */}
      <div className="bg-white border-b border-gray-200 p-3 flex justify-between items-center shadow-sm">
         <div className="text-sm font-bold text-gray-700 truncate">{title}</div>
         {isCompletedRef.current && (
           <span className="text-xs bg-green-100 text-green-800 px-2 py-1 rounded-full flex items-center gap-1">
             <i className="fas fa-check-circle text-green-600"></i>
             已完成
           </span>
         )}
      </div>

      {/* Content Area */}
      <div
        ref={contentRef}
        className="flex-1 overflow-y-auto p-4 bg-gray-50 custom-scrollbar relative"
        onScroll={checkScrollDepth}
        onContextMenu={(e) => e.preventDefault()}
      >
         {src ? (
           isOfficeDocument && isLocalUrl ? (
             // Local Office files can't be previewed directly, show a download prompt
             <div className="flex flex-col items-center justify-center h-full opacity-80 space-y-6">
               <i className={`fas ${src.endsWith('.docx') ? 'fa-file-word' : 'fa-file-powerpoint'} text-6xl ${src.endsWith('.docx') ? 'text-blue-500' : 'text-orange-500'}`}></i>
               <h3 className="text-xl font-bold text-gray-800">{src.endsWith('.docx') ? 'Word' : 'PowerPoint'} 文件预览</h3>
               <p className="text-gray-600 text-center max-w-md">
                 这是一个 {src.endsWith('.docx') ? 'Word' : 'PowerPoint'} 文件，由于浏览器安全限制，无法直接在页面中预览。
                 您可以点击下方的下载按钮，下载后使用 {src.endsWith('.docx') ? 'Word' : 'PowerPoint'} 软件查看。
               </p>
               <button
                 onClick={handleDownload}
                 className="px-6 py-3 bg-primary hover:bg-blue-600 text-white rounded-lg font-medium shadow-md transition-all flex items-center gap-2"
               >
                 <i className="fas fa-download"></i>
                 下载 {src.endsWith('.docx') ? 'Word' : 'PowerPoint'} 文件
               </button>
             </div>
           ) : (
            <>
              {/* PDF files or publicly accessible PowerPoint files can be previewed in iframe */}
              <iframe
                src={getPreviewUrl()}
                title={title}
                className="w-full h-full border-none rounded-lg"
                style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top left', minHeight: `${100 * (100 / zoom)}%`, minWidth: `${100 * (100 / zoom)}%` }}
                onError={(e) => {
                  console.error('Document loading error:', e);
                  // Show error message or fallback content
                  const iframe = e.target as HTMLIFrameElement;
                  iframe.contentDocument?.write('<div style="display: flex; align-items: center; justify-content: center; height: 100%; color: red;">文档加载失败，请检查网络连接或文件是否存在</div>');
                }}
              />

              {/* 遮挡层：覆盖PDF工具栏最右侧四个按钮 */}
              <div
                className="absolute top-8 right-4 w-[480px] h-8 bg-[#3C3C3C] z-10"
                style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top right' }}
                onContextMenu={(e) => e.preventDefault()}
              ></div>

              {/* 遮挡层：覆盖PDF工具栏左侧区域 */}
              <div
                className="absolute top-8 left-5 w-[300px] h-8 bg-[#3C3C3C] z-10"
                style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top left' }}
                onContextMenu={(e) => e.preventDefault()}
              ></div>

              {/* 透明覆盖层：覆盖iframe内容区域但保留右侧滚动条可交互 */}
              <div
                className="absolute top-16 left-0 right-7 bottom-0 z-5"
                style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top left' }}
                onContextMenu={(e) => e.preventDefault()}
              ></div>
            </>
          )
         ) : (
           <div className="flex flex-col items-center justify-center h-full opacity-50 space-y-4">
               <i className="fas fa-file-alt text-6xl text-gray-300"></i>
               <h3 className="text-xl font-bold text-gray-400">Document Preview</h3>
               <p className="text-sm text-gray-400">No document source available</p>
           </div>
         )}
         
         {/* Scroll depth indicator */}
         {isBottomReached && !isCompletedRef.current && (
           <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 bg-black/70 text-white text-xs px-3 py-1 rounded-full backdrop-blur-sm">
             已滚动到底部，正在计时 {stayTime}/{minStayTime}秒
           </div>
         )}
      </div>


    </div>
  );
};

// 防抖函数
const debounce = <T extends (...args: any[]) => any>(func: T, wait: number): ((...args: Parameters<T>) => void) => {
  let timeout: NodeJS.Timeout | null = null;
  
  return (...args: Parameters<T>) => {
    if (timeout) {
      clearTimeout(timeout);
    }
    timeout = setTimeout(() => {
      func(...args);
    }, wait);
  };
};

interface CourseLearningProps {
  courses: Course[];
}

const CourseLearning: React.FC<CourseLearningProps> = ({ courses }) => {
  const { user } = useAuth(); // Get current user info
  const { showNotification } = useNotification(); // Get notification function
  const { startSession: startGuardSession, endSession: endGuardSession } = useStudyGuardContext();
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [isLoadingCourse, setIsLoadingCourse] = useState(false);
  // Learning State
  const [isLearning, setIsLearning] = useState(false);
  const [learningSessionId, setLearningSessionId] = useState<string | null>(null);
  const [courseProgress, setCourseProgress] = useState<any>(null);
  const [loadingProgress, setLoadingProgress] = useState(false);
  
  // Scroll depth tracking for document courses
  const [scrollDepth, setScrollDepth] = useState(0);
  
  // Modal states
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [isNavigatingAway, setIsNavigatingAway] = useState(false);
  
  // Progress tracking for all courses
  const [allCourseProgress, setAllCourseProgress] = useState<Record<string, any>>({});
  
  // Filter States
  const [searchTerm, setSearchTerm] = useState('');
  const [filterDept, setFilterDept] = useState('All');
  const [filterLearningStatus, setFilterLearningStatus] = useState<'All' | 'pending' | 'completed'>('All');
  const [selectedTags, setSelectedTags] = useState<Tag[]>([]);
  const [showTagFilter, setShowTagFilter] = useState(false);
  
  // Pagination States
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(8); // 每页显示8门课程
  
  // Resource switching state
  const [currentResourceIndex, setCurrentResourceIndex] = useState(0);
  
  // Exam data state
  const [exams, setExams] = useState<Exam[]>([]);
  const [isLoadingExams, setIsLoadingExams] = useState(false);
  
  // 评论相关状态
  const [commentContent, setCommentContent] = useState<string>('');
  const [comments, setComments] = useState<any[]>([]);
  const [isSubmittingComment, setIsSubmittingComment] = useState<boolean>(false);
  const [commentSubmitSuccess, setCommentSubmitSuccess] = useState<boolean>(false);
  const [commentSubmitError, setCommentSubmitError] = useState<string | null>(null);
  const [isLoadingComments, setIsLoadingComments] = useState<boolean>(false);
  const [fetchCommentsError, setFetchCommentsError] = useState<string | null>(null);
  // 评论分页状态
  const [commentPage, setCommentPage] = useState<number>(1);
  const [commentPageSize] = useState<number>(10);
  const [commentTotalCount, setCommentTotalCount] = useState<number>(0);
  
  const loading = false;
  const error = null;

  const handleCourseClick = async (course: Course) => {
    // Check if user has permission to access this course
    if (user) {
      const userRole = user.role;
      
      // Admin users can access any course
      if (userRole === 'ADMIN' || userRole === 'ENTERPRISE_ADMIN') {
        // Reset resource index to prevent index out of bounds from previous course
        setCurrentResourceIndex(0);
        // Set loading state and clear previous course data to prevent stale UI
        setSelectedCourse(null);
        setIsLoadingCourse(true);
        
        try {
          const freshCourse = await courseApi.getCourseById(course.id, true);
          if (freshCourse) {
            setSelectedCourse(freshCourse);
          }
        } catch (error) {
          console.error('Failed to fetch fresh course data:', error);
          showNotification('课程资源加载失败，请重试', 'error', 3000);
        } finally {
          setIsLoadingCourse(false);
        }
      } else {
        // For employees, check department permissions
        const targetDepts = course.targetDepartments || course.target_departments || [];
        
        // Allow course if:
        // - It has no target departments set (default to all departments visible)
        // - It specifically targets the user's department
        // - It's marked as "通用" (general)
        const hasPermission = targetDepts.length === 0 || targetDepts.includes(user.department) || targetDepts.includes('通用');
        
        if (hasPermission) {
          // Reset resource index to prevent index out of bounds from previous course
          setCurrentResourceIndex(0);
          // Set loading state and clear previous course data to prevent stale UI
          setSelectedCourse(null);
          setIsLoadingCourse(true);
          
          try {
            const freshCourse = await courseApi.getCourseById(course.id, true);
            if (freshCourse) {
              setSelectedCourse(freshCourse);
            }
          } catch (error) {
            console.error('Failed to fetch fresh course data:', error);
            showNotification('课程资源加载失败，请重试', 'error', 3000);
          } finally {
            setIsLoadingCourse(false);
          }
        } else {
          // Show permission denied message
          alert('您没有权限访问该课程');
          console.log('User does not have permission to access course:', course.id);
        }
      }
    } else {
      // If user is not logged in, redirect to login or show message
      // Reset resource index to prevent index out of bounds from previous course
      setCurrentResourceIndex(0);
      setSelectedCourse(null);
      setIsLoadingCourse(true);
      
      try {
        const freshCourse = await courseApi.getCourseById(course.id, true);
        if (freshCourse) {
          setSelectedCourse(freshCourse);
        }
      } catch (error) {
        console.error('Failed to fetch fresh course data:', error);
        showNotification('课程资源加载失败，请重试', 'error', 3000);
      } finally {
        setIsLoadingCourse(false);
      }
    }
  };

  // Handle back button with confirmation
  const handleBack = () => {
    if (isLearning) {
      setIsNavigatingAway(true);
      setShowConfirmModal(true);
    } else {
      setSelectedCourse(null);
    }
  };

  // Handle confirmation result
  const handleConfirm = async (confirm: boolean) => {
    setShowConfirmModal(false);
    
    if (confirm) {
      // User wants to complete learning
      await handleFinishLearning();
      if (isNavigatingAway) {
        setSelectedCourse(null);
      }
    } else if (isNavigatingAway) {
      // User wants to exit without saving
      await handleEndSessionWithoutProgress();
      setSelectedCourse(null);
    }
    setIsNavigatingAway(false);
  };

  // Setup beforeunload event listener
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isLearning) {
        // Prevent default behavior for modern browsers
        e.preventDefault();
        // Chrome requires returnValue to be set
        e.returnValue = '';
      }
    };

    // Add event listener when isLearning is true
    if (isLearning) {
      window.addEventListener('beforeunload', handleBeforeUnload);
    }

    // Cleanup event listener
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isLearning]);

  // Fetch course progress when selected course changes
  useEffect(() => {
    const fetchCourseProgress = async () => {
      if (selectedCourse) {
        setLoadingProgress(true);
        try {
          const progress = await courseApi.getCourseProgress(selectedCourse.id);
          const progressData = progress.progress;
          setCourseProgress(progressData);
          // Update allCourseProgress with this course's progress
          setAllCourseProgress(prev => ({
            ...prev,
            [selectedCourse.id]: progressData
          }));
        } catch (error: any) {
          console.error('Failed to fetch course progress:', error);
          if (error.message?.includes('超时') || error.message?.includes('网络') || error.message?.includes('Failed to fetch')) {
            showNotification('网络连接异常，课程进度加载失败', 'warning', 4000);
          }
        } finally {
          setLoadingProgress(false);
        }
      }
    };
    fetchCourseProgress();
  }, [selectedCourse]);

  // Fetch course comments when selected course changes
  useEffect(() => {
    if (selectedCourse) {
      fetchCourseComments(selectedCourse.id);
    }
  }, [selectedCourse]);

  // Listen for post approval events from CommunicationCenter
  useEffect(() => {
    const handlePostApproved = (event: CustomEvent) => {
      const { postId, targetId, type, post } = event.detail;
      // If the approved post is for the currently selected course, add it immediately
      if (selectedCourse && type === 'COURSE' && targetId && targetId.toString() === selectedCourse.id) {
        // Optimistic update: add the approved comment immediately if post data is provided
        if (post) {
          setComments(prev => [post, ...prev]);
        }
        // Also refresh from server to ensure consistency
        setTimeout(() => {
          fetchCourseComments(selectedCourse.id);
        }, 300);
      }
    };

    // Handle post deletion - immediately remove from local state
    const handlePostDeleted = (event: CustomEvent) => {
      const { postId, targetId, type } = event.detail;
      // If the deleted post is for the currently selected course, immediately update local state
      if (selectedCourse && type === 'COURSE' && targetId && targetId.toString() === selectedCourse.id) {
        // Optimistic update: immediately remove from comments list
        setComments(prev => prev.filter(comment => comment.id !== postId));
        // Also fetch fresh data from server
        setTimeout(() => {
          fetchCourseComments(selectedCourse.id);
        }, 100);
      }
    };

    window.addEventListener('postApproved', handlePostApproved as EventListener);
    window.addEventListener('postDeleted', handlePostDeleted as EventListener);
    return () => {
      window.removeEventListener('postApproved', handlePostApproved as EventListener);
      window.removeEventListener('postDeleted', handlePostDeleted as EventListener);
    };
  }, [selectedCourse]);

  // Clear success message after 3 seconds
  useEffect(() => {
    if (commentSubmitSuccess) {
      const timer = setTimeout(() => setCommentSubmitSuccess(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [commentSubmitSuccess]);

  // Clear error messages after 5 seconds
  useEffect(() => {
    if (commentSubmitError) {
      const timer = setTimeout(() => setCommentSubmitError(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [commentSubmitError]);

  useEffect(() => {
    if (fetchCommentsError) {
      const timer = setTimeout(() => setFetchCommentsError(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [fetchCommentsError]);

  // Fetch progress for all courses on mount
  useEffect(() => {
    const fetchAllCourseProgress = async () => {
      try {
        const progressMap: Record<string, any> = {};
        let hasNetworkError = false;

        // Fetch progress for each course
        for (const course of courses) {
          try {
            const progress = await courseApi.getCourseProgress(course.id);
            progressMap[course.id] = progress.progress;
          } catch (error: any) {
            console.error(`Failed to fetch progress for course ${course.id}:`, error);
            // Check if it's a network/timeout error
            if (error.message?.includes('超时') || error.message?.includes('网络') || error.message?.includes('Failed to fetch')) {
              hasNetworkError = true;
            }
            // Set default progress if fetch fails
            progressMap[course.id] = { status: 'in_progress', current: 0 };
          }
        }

        setAllCourseProgress(progressMap);

        // Show notification if there were network errors
        if (hasNetworkError) {
          showNotification('网络连接不稳定，部分课程进度可能无法显示', 'warning', 5000);
        }
      } catch (error) {
        console.error('Failed to fetch all course progress:', error);
        showNotification('获取课程进度失败，请检查网络连接后重试', 'error', 5000);
      }
    };

    if (courses.length > 0) {
      fetchAllCourseProgress();
    }
  }, [courses, showNotification]);

  // --- Load Exams from API ---
  useEffect(() => {
    const fetchExams = async () => {
      setIsLoadingExams(true);
      try {
        const examsResponse = await examApi.getAllExams({}, 1, 100);
        const allExams = [...(examsResponse.pendingExams || []), ...(examsResponse.historyExams || [])];
        setExams(allExams);
      } catch (error: any) {
        console.error('Failed to fetch exams:', error);
        if (error.message?.includes('超时') || error.message?.includes('网络') || error.message?.includes('Failed to fetch')) {
          showNotification('网络连接异常，考试信息加载失败', 'warning', 4000);
        }
      } finally {
        setIsLoadingExams(false);
      }
    };

    fetchExams();
  }, [showNotification]);

  // Helper to check if course has exam
  const hasExam = (courseId: string) => exams.some(e => e.courseId === courseId);

  // Handle start learning
  const handleStartLearning = async () => {
    if (!selectedCourse) return;
    try {
      const result = await courseApi.startLearning(selectedCourse.id);
      setIsLearning(true);
      setLearningSessionId(result.session.id);
      // Record the actual start time in the frontend
      setSessionStartTime(new Date());
      // 启动在席检测
      try {
        await startGuardSession(result.session.id, selectedCourse.id);
      } catch (guardErr) {
        console.warn('[CourseLearning] Study guard start failed:', guardErr);
      }
    } catch (error: any) {
      console.error('Failed to start learning:', error);
      if (error.message?.includes('超时') || error.message?.includes('网络') || error.message?.includes('Failed to fetch')) {
        showNotification('网络连接异常，无法开始学习，请检查网络后重试', 'error', 4000);
      } else {
        showNotification('开始学习失败，请稍后重试', 'error', 3000);
      }
    }
  };

  // Handle finish learning with progress saving
  // Format seconds to HH:MM:SS
  const formatDuration = (seconds: number) => {
    // Ensure seconds is not negative
    const totalSeconds = Math.max(0, seconds);
    
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    
    // Format each part with leading zeros if needed
    const formattedHours = hours > 0 ? `${hours}小时` : '';
    const formattedMinutes = `${minutes.toString().padStart(2, '0')}分钟`;
    const formattedSeconds = `${secs.toString().padStart(2, '0')}秒`;
    
    return `${formattedHours}${formattedMinutes}${formattedSeconds}`;
  };

  // State for confirmation modal
  const [showConfirmFinishModal, setShowConfirmFinishModal] = useState(false);
  const [currentSessionDuration, setCurrentSessionDuration] = useState(0);
  const [sessionStartTime, setSessionStartTime] = useState<Date | null>(null);
  const [elapsedTime, setElapsedTime] = useState(0);

  const handleFinishLearning = async () => {
    if (!selectedCourse || !sessionStartTime) return;
    try {
      // Calculate duration based on frontend-recorded start time
      const endTime = new Date();
      const duration = Math.max(0, Math.floor((endTime.getTime() - sessionStartTime.getTime()) / 1000));
      
      // Set current session duration for display
      setCurrentSessionDuration(duration);
      
      // Show confirmation modal
      setShowConfirmFinishModal(true);
    } catch (error: any) {
      console.error('Failed to finish learning:', error);
      if (error.message?.includes('超时') || error.message?.includes('网络') || error.message?.includes('Failed to fetch')) {
        showNotification('网络连接异常，无法完成学习，请检查网络后重试', 'error', 4000);
      } else {
        showNotification('操作失败，请稍后重试', 'error', 3000);
      }
    }
  };

  // Handle confirm finish learning
  const handleConfirmFinish = async () => {
    if (!selectedCourse || !sessionStartTime) return;
    try {
      // Calculate duration based on frontend-recorded start time
      const endTime = new Date();
      const duration = Math.max(0, Math.floor((endTime.getTime() - sessionStartTime.getTime()) / 1000));
      
      // User confirmed, now update the session with end time and calculated duration
      await courseApi.finishLearning(selectedCourse.id, scrollDepth, true, duration);
      // 结束在席检测
      try {
        await endGuardSession();
      } catch (guardErr) {
        console.warn('[CourseLearning] Study guard end failed:', guardErr);
      }
      
      // Get the latest progress and total duration
      const progressResult = await courseApi.getCourseProgress(selectedCourse.id);
      
      setIsLearning(false);
      setLearningSessionId(null);
      setSessionStartTime(null);
      setElapsedTime(0);
      
      // Update progress
      if (progressResult.progress.status === 'completed') {
        const completedProgress = { status: 'completed', current: 100 };
        setCourseProgress(completedProgress);
        // Update allCourseProgress to reflect the completed status in the course list
        setAllCourseProgress(prev => ({
          ...prev,
          [selectedCourse.id]: completedProgress
        }));
      } else {
        // Update with actual progress percentage
        setCourseProgress({
          status: 'in_progress',
          current: progressResult.progress.current
        });
        setAllCourseProgress(prev => ({
          ...prev,
          [selectedCourse.id]: {
            status: 'in_progress',
            current: progressResult.progress.current
          }
        }));
      }
      
      // Hide confirmation modal
      setShowConfirmFinishModal(false);
      
      // Show success modal
      setShowSuccessModal(true);
    } catch (error: any) {
      console.error('Failed to confirm finish learning:', error);
      if (error.message?.includes('超时') || error.message?.includes('网络') || error.message?.includes('Failed to fetch')) {
        showNotification('网络连接异常，学习记录保存失败，请检查网络后重试', 'error', 4000);
      } else {
        showNotification('学习记录保存失败，请稍后重试', 'error', 3000);
      }
    }
  };

  // Timer for real-time learning duration display
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    
    if (isLearning && sessionStartTime) {
      timer = setInterval(() => {
        const now = new Date();
        const elapsed = Math.floor((now.getTime() - sessionStartTime.getTime()) / 1000);
        setElapsedTime(elapsed);
      }, 1000);
    }
    
    return () => {
      if (timer) {
        clearInterval(timer);
      }
    };
  }, [isLearning, sessionStartTime]);

  // Handle cancel finish learning
  const handleCancelFinish = () => {
    // Hide confirmation modal, keep learning session active
    setShowConfirmFinishModal(false);
    // Optionally, we could restart the session here if needed
  };

  // Handle session end without saving progress (when user exits)
  const handleEndSessionWithoutProgress = async () => {
    if (!selectedCourse || !isLearning) return;
    try {
      // End learning session without saving progress
      // This will automatically end the session but not update the progress
      await courseApi.finishLearning(selectedCourse.id, scrollDepth);
      setIsLearning(false);
      setLearningSessionId(null);
      setSessionStartTime(null);
      setElapsedTime(0);
    } catch (error: any) {
      console.error('Failed to end session:', error);
      if (error.message?.includes('超时') || error.message?.includes('网络') || error.message?.includes('Failed to fetch')) {
        showNotification('网络连接异常，会话结束失败', 'warning', 3000);
      }
      // Continue with exit even if session end fails
      setIsLearning(false);
      setLearningSessionId(null);
      setSessionStartTime(null);
      setElapsedTime(0);
    }
  };

  // 获取课程评论
  const fetchCourseComments = async (courseId: string, page: number = 1) => {
    try {
      setIsLoadingComments(true);
      setFetchCommentsError(null);
      const data = await communicationApi.getPosts({
        type: 'COURSE',
        targetId: courseId,
        page: page,
        pageSize: commentPageSize
      });
      // 假设 API 返回 { posts: [], total: number, totalPages: number }
      if (Array.isArray(data)) {
        setComments(data);
        setCommentTotalCount(data.length);
      } else if (data.posts) {
        setComments(data.posts);
        setCommentTotalCount(data.total || data.posts.length);
      } else {
        setComments([]);
        setCommentTotalCount(0);
      }
      setCommentPage(page);
    } catch (error: any) {
      console.error('Failed to fetch comments:', error);
      setComments([]);
      setCommentTotalCount(0);
      if (error.message?.includes('超时') || error.message?.includes('网络') || error.message?.includes('Failed to fetch')) {
        setFetchCommentsError('网络连接异常，评论加载失败');
        showNotification('网络连接异常，评论加载失败', 'warning', 3000);
      } else {
        setFetchCommentsError('获取评论失败，请稍后重试');
      }
    } finally {
      setIsLoadingComments(false);
    }
  };

  // 提交评论
  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentContent.trim()) return;

    setIsSubmittingComment(true);
    setCommentSubmitError(null);
    try {
      await communicationApi.submitPost({
        type: 'COURSE',
        targetId: selectedCourse?.id,
        category: null,
        content: commentContent.trim(),
        isAnonymous: false
      });
      setCommentSubmitSuccess(true);
      setCommentContent('');
      // 重新获取评论列表（回到第一页）
      await fetchCourseComments(selectedCourse?.id || '', 1);
    } catch (error: any) {
      console.error('Failed to submit comment:', error);
      if (error.message?.includes('超时') || error.message?.includes('网络') || error.message?.includes('Failed to fetch')) {
        setCommentSubmitError('网络连接异常，评论提交失败');
        showNotification('网络连接异常，评论提交失败，请检查网络后重试', 'error', 4000);
      } else {
        setCommentSubmitError('评论提交失败，请稍后重试');
        showNotification('评论提交失败，请稍后重试', 'error', 3000);
      }
    } finally {
      setIsSubmittingComment(false);
    }
  };

  // 处理评论分页切换
  const handleCommentPageChange = (newPage: number) => {
    if (selectedCourse) {
      fetchCourseComments(selectedCourse.id, newPage);
    }
  };

  // 计算评论总页数
  const commentTotalPages = Math.ceil(commentTotalCount / commentPageSize);

  // Compute Unique Departments
  const departments = useMemo(() => {
    const depts = new Set(courses.map(c => c.department || 'General'));
    return ['All', ...Array.from(depts)];
  }, [courses]);

  // Filter and Sort Logic
  const filteredAndSortedCourses = useMemo(() => {
    let result = [...courses];

    // 0. Only show published courses to learners
    result = result.filter(c => c.status === 'published');

    // 1. Search Filter
    if (searchTerm) {
      const lowerTerm = searchTerm.toLowerCase();
      result = result.filter(c => 
        c.title.toLowerCase().includes(lowerTerm) || 
        c.author.toLowerCase().includes(lowerTerm)
      );
    }

    // 2. Department Filter
    if (filterDept !== 'All') {
      result = result.filter(c => (c.department || 'General') === filterDept);
    }

    // 2.5 Learning Status Filter
    if (filterLearningStatus !== 'All') {
      result = result.filter(c => {
        const progress = allCourseProgress[c.id];
        if (filterLearningStatus === 'completed') {
          return progress?.status === 'completed';
        } else {
          return !progress || progress.status !== 'completed';
        }
      });
    }

    // 2.7 Tag Filter
    if (selectedTags.length > 0) {
      const selectedTagIds = selectedTags.map(t => t.id);
      result = result.filter(c => {
        const courseTagIds = c.tags?.map(t => t.id) || [];
        return selectedTagIds.some(tagId => courseTagIds.includes(tagId));
      });
    }

    // 3. User Department Visibility Filter (only for non-admin users)
    const userDepartment = user?.department;
    const userRole = user?.role;
    if (userDepartment && userRole === 'EMPLOYEE') {
      result = result.filter(c => {
        // Get the course's target departments, default to empty array
        const targetDepts = c.targetDepartments || c.target_departments || [];
        
        // Allow course if:
        // - It has no target departments set (default to all departments visible)
        // - It specifically targets the user's department
        // - It's marked as "通用" (general)
        return targetDepts.length === 0 || targetDepts.includes(userDepartment) || targetDepts.includes('通用');
      });
    }

    return result;
  }, [searchTerm, filterDept, filterLearningStatus, courses, allCourseProgress, user?.department, user?.role, selectedTags]);

  // Pagination Logic
  const totalCourses = filteredAndSortedCourses.length;
  const totalPages = Math.ceil(totalCourses / pageSize);

  // Get current page courses
  const currentCourses = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    const endIndex = startIndex + pageSize;
    return filteredAndSortedCourses.slice(startIndex, endIndex);
  }, [filteredAndSortedCourses, currentPage, pageSize]);

  // Reset to first page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterDept, filterLearningStatus, selectedTags, courses]);

  return (
    <div className="h-full">
      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 flex items-center justify-center z-50 animate-fade-in" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="bg-white rounded-2xl p-6 max-w-md w-full mx-4 shadow-2xl animate-fade-in-up" style={{ boxShadow: '0 24px 64px rgba(196, 30, 58, 0.15)' }}>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ backgroundColor: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }}>
                <i className="fas fa-exclamation-triangle text-lg"></i>
              </div>
              <h3 className="text-xl font-bold" style={{ color: '#2d1810' }}>学习记录未保存</h3>
            </div>
            <p className="mb-6 leading-relaxed" style={{ color: '#5c4033' }}>
              您当前正在学习课程，尚未完成本次学习记录。
              <br />
              如果您现在退出，本次学习记录将无法保存。
              <br />
              建议您先完成本次学习，以便记录您的学习进度。
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => handleConfirm(false)}
                className="px-4 py-2 rounded-lg font-medium transition-all"
                style={{ backgroundColor: '#f5eded', color: '#5c4033' }}
              >
                继续退出
              </button>
              <button
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 border-2 rounded-lg font-medium transition-all"
                style={{ borderColor: '#c41e3a', color: '#c41e3a', backgroundColor: 'rgba(196, 30, 58, 0.04)' }}
              >
                取消
              </button>
              <button
                onClick={() => handleConfirm(true)}
                className="px-4 py-2 rounded-full font-medium transition-all hover:shadow-lg border"
                style={{ background: 'linear-gradient(135deg, #f8f4f4 0%, #fdf8f8 100%)', color: '#c41e3a', borderColor: '#e8d5d5', boxShadow: '0 2px 8px rgba(196, 30, 58, 0.1)' }}
              >
                完成本次学习
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Finish Learning Modal */}
      {showConfirmFinishModal && (
        <div className="fixed inset-0 flex items-center justify-center z-50 animate-fade-in" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="bg-white rounded-2xl p-6 max-w-md w-full mx-4 shadow-2xl animate-fade-in-up" style={{ boxShadow: '0 24px 64px rgba(196, 30, 58, 0.15)' }}>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ backgroundColor: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6' }}>
                <i className="fas fa-clock text-lg"></i>
              </div>
              <h3 className="text-xl font-bold" style={{ color: '#2d1810' }}>确认完成本次学习</h3>
            </div>
            <div className="rounded-xl p-4 mb-4" style={{ backgroundColor: 'rgba(196, 30, 58, 0.04)' }}>
              <p className="text-center font-medium" style={{ color: '#5c4033' }}>
                本次学习时长：<span className="font-bold" style={{ color: '#c41e3a' }}>{formatDuration(currentSessionDuration)}</span>
              </p>
            </div>
            <p className="mb-6 leading-relaxed" style={{ color: '#5c4033' }}>
              您确定要完成本次学习吗？
              <br />
              学习记录将被保存，进度将根据实际学习时长更新。
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={handleCancelFinish}
                className="px-6 py-2 rounded-full font-medium transition-all"
                style={{ backgroundColor: '#f5eded', color: '#5c4033' }}
              >
                取消
              </button>
              <button
                onClick={handleConfirmFinish}
                className="px-6 py-2 rounded-full font-medium transition-all hover:shadow-lg border"
                style={{ background: 'linear-gradient(135deg, #f8f4f4 0%, #fdf8f8 100%)', color: '#c41e3a', borderColor: '#e8d5d5', boxShadow: '0 2px 8px rgba(196, 30, 58, 0.1)' }}
              >
                确认完成
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Success Modal */}
      {showSuccessModal && (
        <div className="fixed inset-0 flex items-center justify-center z-50 animate-fade-in" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="bg-white rounded-2xl p-6 max-w-md w-full mx-4 shadow-2xl animate-fade-in-up" style={{ boxShadow: '0 24px 64px rgba(196, 30, 58, 0.15)' }}>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ backgroundColor: 'rgba(34, 197, 94, 0.1)', color: '#16a34a' }}>
                <i className="fas fa-check-circle text-lg"></i>
              </div>
              <h3 className="text-xl font-bold" style={{ color: '#2d1810' }}>学习记录已保存</h3>
            </div>
            <p className="mb-6 leading-relaxed" style={{ color: '#5c4033' }}>
              恭喜！您的学习记录已成功保存。
              <br />
              您的学习进度已经更新，继续保持良好的学习状态！
            </p>
            <div className="flex justify-end">
              <button
                onClick={() => setShowSuccessModal(false)}
                className="px-6 py-2 text-white rounded-lg font-medium transition-all hover:shadow-lg"
                style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 学习小精灵 - 只在课程详情页显示 */}
      {selectedCourse && (
        <LearningElf 
          isLearning={isLearning} 
          onStartLearning={handleStartLearning}
          showHint={!isLearning && courseProgress?.status !== 'completed'}
        />
      )}

      {isLoadingCourse ? (
        // --- Loading State ---
        <div className="flex flex-col items-center justify-center h-full max-w-6xl mx-auto animate-fade-in">
          <div className="bg-white rounded-xl p-12 shadow-sm border border-gray-100 flex flex-col items-center justify-center" style={{ minHeight: '500px' }}>
            <div className="relative mb-8">
              <div className="w-16 h-16 rounded-full border-4 border-gray-200"></div>
              <div className="w-16 h-16 rounded-full border-4 border-t-transparent border-r-transparent animate-spin absolute top-0 left-0" style={{ borderColor: '#c41e3a', borderTopColor: 'transparent', borderRightColor: 'transparent' }}></div>
            </div>
            <h3 className="text-lg font-bold text-gray-700 mb-2">正在加载课程资源</h3>
            <p className="text-sm text-gray-400 text-center max-w-md">
              请稍候，正在为您获取最新的课程内容和学习资料...
            </p>
          </div>
        </div>
      ) : selectedCourse ? (
        // --- Course Detail View ---
        <div className="animate-fade-in flex flex-col h-full max-w-6xl mx-auto">
          {/* Header */}
          <div className="mb-6 flex items-center justify-between gap-4">
             <div className="flex items-center gap-4">
               <button
                 onClick={handleBack}
                 className="w-10 h-10 rounded-full flex items-center justify-center transition-all hover:shadow-md"
                 style={{ backgroundColor: '#ffffff', color: '#5c4033', boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)' }}
               >
                 <i className="fas fa-arrow-left"></i>
               </button>
               <div>
                  <h1 className="text-2xl font-bold flex items-center gap-2" style={{ color: '#2d1810' }}>
                      {selectedCourse.type === 'document' && <i className="fas fa-file-pdf" style={{ color: '#c41e3a' }}></i>}
                      {selectedCourse.title}
                  </h1>
                  {/* 课程标签展示 - 位于标题下方 */}
                  {selectedCourse.tags && selectedCourse.tags.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2">
                      {selectedCourse.tags.map(tag => (
                        <span
                          key={tag.id}
                          className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium text-white"
                          style={{ backgroundColor: tag.color || '#6B7280' }}
                        >
                          {tag.name}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center gap-3 text-sm mt-2 flex-wrap" style={{ color: '#8b6b6b' }}>
                     <span className="px-2 py-0.5 rounded text-xs" style={{ backgroundColor: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>{selectedCourse.department || 'General'}</span>
                     <span><i className="far fa-user mr-1"></i> {selectedCourse.author}</span>
                     <span>
                        {selectedCourse.type === 'video' ? <i className="far fa-clock mr-1"></i> : <i className="far fa-file-alt mr-1"></i>}
                        {selectedCourse.duration} 分钟
                     </span>
                     <span><i className="far fa-calendar-alt mr-1"></i> 发布时间：{new Date(selectedCourse.createdAt).toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
               </div>
             </div>
             
             {/* 下载按钮 - 仅在课程资源可下载时显示 */}
            {selectedCourse.isDownloadable && (
              <button
                onClick={async () => {
                  // 获取当前要下载的文件ID和文件名
                  let fileId = '';
                  let downloadFileName = selectedCourse.title;

                  if (selectedCourse.files && selectedCourse.files.length > 0) {
                    const currentFile = selectedCourse.files[currentResourceIndex];
                    fileId = currentFile?.id || '';
                    downloadFileName = currentFile?.originalName || selectedCourse.title;
                  }

                  if (!fileId) {
                    showNotification('无法获取文件信息', 'error');
                    return;
                  }

                  // 使用API下载文件
                  try {
                    showNotification('正在下载...', 'info');
                    const { blob, fileName } = await fileApi.downloadFile(fileId, downloadFileName);

                    // 创建Blob URL并触发下载
                    const url = window.URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = fileName;
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    window.URL.revokeObjectURL(url);

                    showNotification('下载成功', 'success');
                  } catch (error: any) {
                    console.error('Download failed:', error);
                    showNotification(error.message || '下载失败，请重试', 'error');
                  }
                }}
                className="px-4 py-2 text-white rounded-lg font-medium transition-all flex items-center gap-2 hover:shadow-lg"
                style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', boxShadow: '0 4px 15px rgba(196, 30, 58, 0.3)' }}
              >
                <i className="fas fa-download"></i>
                下载资源
              </button>
            )}
          </div>

          <div className="flex flex-col">
             {/* Resource Selector - Only show if there are multiple files */}
             {selectedCourse?.files && selectedCourse.files.length > 1 && (
               <div className="mb-4 bg-white rounded-xl p-4" style={{ boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)', border: '1px solid rgba(196, 30, 58, 0.05)' }}>
                 <h3 className="text-sm font-bold mb-3" style={{ color: '#2d1810' }}>课程资源</h3>
                 <div className="flex gap-2 overflow-x-auto pb-2">
                   {selectedCourse.files.map((file, index) => (
                     <button
                       key={file.id}
                       onClick={() => setCurrentResourceIndex(index)}
                       className={`px-4 py-2 rounded-lg flex items-center gap-2 whitespace-nowrap transition-all ${currentResourceIndex === index ? 'text-white shadow-sm' : ''}`}
                       style={currentResourceIndex === index ? { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' } : { backgroundColor: '#fdf8f8', color: '#5c4033' }}
                     >
                       <i className={`fas ${(file.mimetype?.includes('video') || 
                                        (file.originalName && 
                                         ['.mp4', '.mov', '.avi', '.wmv', '.flv', '.webm'].some(ext => 
                                           file.originalName.toLowerCase().endsWith(ext)
                                         ))
                                      ) ? 'fa-video' : 'fa-file-alt'} ${currentResourceIndex === index ? 'text-white' : ''}`}
                          style={currentResourceIndex !== index ? { color: '#c41e3a' } : {}}
                       ></i>
                       <span className="text-sm font-medium">{file.originalName}</span>
                       <span className="text-xs opacity-80">({(file.size / 1024 / 1024).toFixed(1)} MB)</span>
                     </button>
                   ))}
                 </div>
               </div>
             )}
             
             {/* Main Content: Video Player or Doc Viewer */}
             <div className="w-full">
               <div className="bg-black rounded-xl shadow-lg overflow-hidden border border-gray-800/10">
                  {/* Get current resource */}
                  {(() => {
                    // Determine current resource
                    let currentResource = null;
                    let currentResourceUrl = selectedCourse.resourceUrl;
                    let currentResourceType = selectedCourse.type;
                    let currentResourceName = selectedCourse.title;
                    
                    if (selectedCourse.files && selectedCourse.files.length > 0) {
                      currentResource = selectedCourse.files[currentResourceIndex];
                      currentResourceUrl = currentResource?.url;
                      // 优先根据mimetype判断，其次根据文件名后缀判断
                      const isVideo = currentResource?.mimetype?.includes('video') ||
                                     (currentResource?.originalName &&
                                      ['.mp4', '.mov', '.avi', '.wmv', '.flv', '.webm'].some(ext =>
                                        currentResource.originalName!.toLowerCase().endsWith(ext)
                                      ));
                      currentResourceType = isVideo ? 'video' : 'document';
                      currentResourceName = currentResource?.originalName;
                    } else {
                      // 当没有files时，根据course.type和resourceUrl判断
                      if (selectedCourse.type === 'video') {
                        currentResourceType = 'video';
                      } else if (selectedCourse.type === 'document') {
                        currentResourceType = 'document';
                      } else {
                        // 当course.type未知时，根据resourceUrl的后缀判断
                        if (currentResourceUrl) {
                          const urlLower = currentResourceUrl.toLowerCase();
                          const isVideo = ['.mp4', '.mov', '.avi', '.wmv', '.flv', '.webm'].some(ext => 
                            urlLower.endsWith(ext)
                          );
                          currentResourceType = isVideo ? 'video' : 'document';
                        } else {
                          // 默认使用document类型
                          currentResourceType = 'document';
                        }
                      }
                    }
                    
                    return (
                      <>
                        {/* 处理课程封面图 - 如果是 picsum 随机图片或不存在，使用默认封面 */}
                        {currentResourceType === 'video' && currentResourceUrl ? (
                          <CustomVideoPlayer
                            src={currentResourceUrl}
                            poster={(() => {
                              if (!selectedCourse.thumbnail || selectedCourse.thumbnail.includes('picsum.photos')) {
                                return '/default-course.png';
                              }
                              return selectedCourse.thumbnail.startsWith('/uploads')
                                ? `${API_BASE_URL}${selectedCourse.thumbnail}`
                                : selectedCourse.thumbnail;
                            })()}
                            title={currentResourceName}
                            courseId={selectedCourse.id}
                          />
                        ) : currentResourceType === 'document' ? (
                           <DocumentViewer 
                              src={currentResourceUrl || ''} 
                              title={currentResourceName} 
                              courseId={selectedCourse.id}
                              minStayTime={selectedCourse.minStayTime || 0}
                              onScrollDepthChange={setScrollDepth}
                           />
                        ) : (
                          <div className="aspect-video bg-gray-900 flex items-center justify-center text-gray-500 flex-col">
                            <i className="fas fa-exclamation-triangle text-4xl mb-3"></i>
                            <p>资源不可用</p>
                          </div>
                        )}
                      </>
                    );
                  })()}
               </div>

               {/* Course Tabs/Info */}
               <div className="mt-6 bg-white rounded-xl p-6" style={{ boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)', border: '1px solid rgba(196, 30, 58, 0.05)' }}>
                  <div className="flex flex-wrap gap-3 items-start justify-between mb-4">
                     <h3 className="text-lg font-bold flex-1" style={{ color: '#2d1810' }}>课程介绍</h3>
                     
                     {/* 下载状态标签 */}
                     <div className="flex items-center gap-2">
                        {selectedCourse.isDownloadable ? (
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-medium" style={{ backgroundColor: 'rgba(34, 197, 94, 0.1)', color: '#16a34a' }}>
                            <i className="fas fa-check-circle" style={{ color: '#16a34a' }}></i>
                            可下载
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-medium" style={{ backgroundColor: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>
                            <i className="fas fa-times-circle" style={{ color: '#c41e3a' }}></i>
                            不可下载
                          </span>
                        )}
                        
                        {/* 到期时间标签 */}
                        {selectedCourse.expiryDate && (
                          <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-medium ${selectedCourse.status === 'expired' ? '' : ''}`} style={selectedCourse.status === 'expired' ? { backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' } : { backgroundColor: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }}>
                            <i className={`far ${selectedCourse.status === 'expired' ? 'fa-calendar-times' : 'fa-calendar-times'}`} style={selectedCourse.status === 'expired' ? { color: '#ef4444' } : { color: '#d97706' }}></i>
                            {new Date(selectedCourse.expiryDate).toLocaleString('zh-CN', {
                              year: 'numeric',
                              month: '2-digit',
                              day: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                            {selectedCourse.status === 'expired' && <span className="ml-1">（已过期）</span>}
                          </span>
                        )}
                        
                        {/* 课程状态标签 */}
                        {selectedCourse.status === 'expired' && (
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-medium" style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}>
                            <i className="fas fa-exclamation-triangle" style={{ color: '#ef4444' }}></i>
                            已过期
                          </span>
                        )}
                     </div>
                  </div>
                  
                  <p className="leading-relaxed mb-6" style={{ color: '#5c4033' }}>
                    {selectedCourse.description || '暂无详细介绍。本课程旨在提升员工的专业技能与综合素质。'}
                  </p>
                  
                  <div className="mt-4 flex gap-4">
                     {loadingProgress ? (
                       <button 
                         className="px-6 py-2 rounded-full font-medium cursor-not-allowed"
                         style={{ backgroundColor: '#f5eded', color: '#8b6b6b' }}
                         disabled
                       >
                         <i className="fas fa-spinner fa-spin mr-2"></i> 加载中...
                       </button>
                     ) : selectedCourse.status === 'expired' ? (
                       <button 
                         className="px-6 py-2 rounded-full font-medium cursor-not-allowed"
                         style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}
                         disabled
                       >
                         <i className="fas fa-exclamation-circle mr-2"></i> 课程已过期
                       </button>
                     ) : courseProgress?.status === 'completed' ? (
                       <button 
                         className="px-6 py-2 rounded-full font-medium cursor-not-allowed"
                         style={{ backgroundColor: 'rgba(34, 197, 94, 0.1)', color: '#16a34a' }}
                         disabled
                       >
                         <i className="fas fa-check-circle mr-2"></i> 已完成
                       </button>
                     ) : isLearning ? (
                       <>
                         <button
                           onClick={handleFinishLearning}
                           className="px-6 py-2 rounded-full font-medium transition-all transform hover:scale-105 hover:shadow-xl border"
                           style={{ background: 'linear-gradient(135deg, #f8f4f4 0%, #fdf8f8 100%)', color: '#c41e3a', borderColor: '#e8d5d5', boxShadow: '0 2px 8px rgba(196, 30, 58, 0.1)' }}
                         >
                           <i className="fas fa-stop-circle mr-2"></i> 完成本次学习
                         </button>
                         <div className="flex items-center gap-2 px-4 py-2 text-white rounded-full" style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)', boxShadow: '0 4px 15px rgba(196, 30, 58, 0.3)' }}>
                           <div className="relative">
                             <i className="fas fa-clock"></i>
                             <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full animate-pulse" style={{ backgroundColor: '#22c55e' }}></span>
                           </div>
                           <span className="font-mono font-bold text-lg">
                             {Math.floor(elapsedTime / 3600).toString().padStart(2, '0')}:
                             {Math.floor((elapsedTime % 3600) / 60).toString().padStart(2, '0')}:
                             {(elapsedTime % 60).toString().padStart(2, '0')}
                           </span>
                         </div>
                       </>
                     ) : (
                       <button
                         onClick={handleStartLearning}
                         className="px-6 py-2 rounded-full font-medium transition-all hover:shadow-lg border"
                         style={{ background: 'linear-gradient(135deg, #f8f4f4 0%, #fdf8f8 100%)', color: '#c41e3a', borderColor: '#e8d5d5', boxShadow: '0 2px 8px rgba(196, 30, 58, 0.1)' }}
                       >
                         <i className="fas fa-play-circle mr-2"></i> 开始学习
                       </button>
                     )}
                  </div>
               </div>

               {/* 评论区 - Bilibili风格 */}
               <div className="mt-8 bg-white rounded-xl" style={{ boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)', border: '1px solid rgba(196, 30, 58, 0.05)' }}>
                 {/* 评论区头部 */}
                 <div className="px-6 py-4 border-b" style={{ borderColor: 'rgba(196, 30, 58, 0.05)' }}>
                   <h3 className="text-lg font-bold" style={{ color: '#2d1810' }}>课程评论 <span className="font-normal text-sm ml-2" style={{ color: '#8b6b6b' }}>{commentTotalCount}</span></h3>
                 </div>

                 {/* 评论发表区域 */}
                 <div className="px-6 py-4 border-b" style={{ backgroundColor: '#fdf8f8', borderColor: 'rgba(196, 30, 58, 0.05)' }}>
                   {commentSubmitSuccess && (
                     <div className="p-3 rounded-lg mb-3 text-sm" style={{ backgroundColor: 'rgba(34, 197, 94, 0.1)', color: '#16a34a' }}>
                       <i className="fas fa-check-circle mr-2"></i>
                       评论提交成功，管理员审核通过后即可见
                     </div>
                   )}

                   {commentSubmitError && (
                     <div className="p-3 rounded-lg mb-3 text-sm" style={{ backgroundColor: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>
                       <i className="fas fa-exclamation-circle mr-2"></i>
                       {commentSubmitError}
                     </div>
                   )}

                   {fetchCommentsError && (
                      <div className="p-3 rounded-lg mb-3 text-sm" style={{ backgroundColor: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>
                        <i className="fas fa-exclamation-circle mr-2"></i>
                        {fetchCommentsError}
                      </div>
                    )}

                   <form onSubmit={handleSubmitComment}>
                     <div className="flex gap-3">
                       <div className="flex-1">
                         <textarea
                           className="w-full p-3 border-2 rounded-lg resize-none text-sm transition-all focus:outline-none"
                           style={{ borderColor: 'rgba(196, 30, 58, 0.1)', backgroundColor: '#ffffff', color: '#2d1810' }}
                           placeholder="分享你的学习心得和课程评论..."
                           rows={3}
                           value={commentContent}
                           onChange={(e) => setCommentContent(e.target.value)}
                           onFocus={(e) => e.target.style.borderColor = '#e8d5d5'}
                           onBlur={(e) => e.target.style.borderColor = 'rgba(196, 30, 58, 0.1)'}
                         ></textarea>
                         <div className="flex justify-between items-center mt-1.5">
                           <span className={`text-xs ${commentContent.length > 500 ? 'text-orange-500' : ''}`} style={commentContent.length <= 500 ? { color: '#8b6b6b' } : {}}>
                             {commentContent.length > 500 && <i className="fas fa-exclamation-triangle mr-1"></i>}
                             已输入 {commentContent.length} 字{commentContent.length > 500 ? '，建议控制在500字以内' : ''}
                           </span>
                         </div>
                       </div>
                       <div className="flex flex-col justify-start pt-1">
                         <button
                           type="submit"
                           className="px-6 py-2.5 rounded-full font-medium transition-all hover:shadow-lg disabled:cursor-not-allowed text-sm border"
                           style={{
                             background: (isSubmittingComment || !commentContent.trim())
                               ? '#f5eded'
                               : 'linear-gradient(135deg, #fdf2f2 0%, #fef5f5 100%)',
                             color: (isSubmittingComment || !commentContent.trim()) ? '#8b6b6b' : '#c41e3a',
                             borderColor: (isSubmittingComment || !commentContent.trim()) ? 'transparent' : '#fecaca',
                             boxShadow: (isSubmittingComment || !commentContent.trim()) ? 'none' : '0 2px 8px rgba(196, 30, 58, 0.1)'
                           }}
                           disabled={isSubmittingComment || !commentContent.trim()}
                         >
                           {isSubmittingComment ? (
                             <i className="fas fa-spinner fa-spin mr-1.5"></i>
                           ) : (
                             <i className="fas fa-paper-plane mr-1.5"></i>
                           )}
                           发表评论
                         </button>
                       </div>
                     </div>
                   </form>
                 </div>

                 {/* 评论列表 */}
                 <div className="px-6 py-4">
                   {isLoadingComments ? (
                     <div className="flex items-center justify-center py-12">
                       <div className="flex items-center gap-3" style={{ color: '#8b6b6b' }}>
                         <i className="fas fa-spinner fa-spin text-xl"></i>
                         <span>加载评论中...</span>
                       </div>
                     </div>
                   ) : comments.length === 0 ? (
                     <div className="flex flex-col items-center justify-center py-12" style={{ color: '#8b6b6b' }}>
                       <i className="fas fa-comments text-5xl mb-3 opacity-50"></i>
                       <p className="text-sm">暂无评论，快来发表第一条吧！</p>
                     </div>
                   ) : (
                     <>
                       {/* 评论列表 - 滚动区域 */}
                       <div className="space-y-3 max-h-[400px] overflow-y-auto custom-scrollbar pr-2">
                         {comments.map((comment, index) => (
                           <div
                            key={comment.id}
                            className={`flex gap-3 p-3 rounded-lg transition-colors ${
                              index % 2 === 0 ? '' : ''
                            }`}
                            style={{ backgroundColor: index % 2 === 0 ? 'white' : 'rgba(253, 248, 248, 0.5)' }}
                          >
                            {/* 用户头像 */}
                            <div className="flex-shrink-0">
                              <div className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-medium" style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}>
                                {comment.is_anonymous ? '匿' : (comment.username ? comment.username.charAt(0).toUpperCase() : 'U')}
                              </div>
                            </div>

                            {/* 评论内容和操作区 */}
                           <div className="flex-1 min-w-0 flex justify-between items-start gap-4">
                             <div className="flex-1 min-w-0">
                               <div className="flex items-center gap-2 mb-1">
                                 <span className="font-medium text-sm" style={{ color: '#2d1810' }}>
                                   {comment.is_anonymous ? '匿名用户' : comment.username || '未知用户'}
                                 </span>
                                 {!comment.is_anonymous && comment.department && (
                                   <span className="text-xs px-1.5 py-0.5 rounded" style={{ backgroundColor: '#f5eded', color: '#8b6b6b' }}>
                                     {comment.department}
                                   </span>
                                 )}
                                 <span className="text-xs" style={{ color: '#8b6b6b' }}>
                                   {new Date(comment.created_at).toLocaleString('zh-CN', {
                                     month: '2-digit',
                                     day: '2-digit',
                                     hour: '2-digit',
                                     minute: '2-digit'
                                   })}
                                 </span>
                               </div>
                               <p className="text-sm leading-relaxed break-words" style={{ color: '#5c4033' }}>
                                 {comment.content}
                               </p>
                             </div>
                              {/* 点赞和送花按钮 - 放在最右侧 */}
                              <div className="flex-shrink-0">
                                <ReactionButtons
                                  postId={comment.id}
                                  initialLikeCount={comment.like_count || 0}
                                  initialFlowerCount={comment.flower_count || 0}
                                  initialUserLiked={comment.user_liked || false}
                                  initialUserFlowered={comment.user_flowered || false}
                                  size="small"
                                  onReactionChange={(postId, type, action, newCount) => {
                                    // 更新本地评论数据以保持同步
                                    setComments(prev => prev.map(c => {
                                      if (c.id === postId) {
                                        return {
                                          ...c,
                                          [type === 'LIKE' ? 'like_count' : 'flower_count']: newCount,
                                          [type === 'LIKE' ? 'user_liked' : 'user_flowered']: action === 'added'
                                        };
                                      }
                                      return c;
                                    }));
                                  }}
                                />
                              </div>
                            </div>
                          </div>
                         ))}
                       </div>

                       {/* 分页控件 */}
                       {commentTotalPages > 1 && (
                         <div className="flex items-center justify-between mt-4 pt-4" style={{ borderTop: '1px solid rgba(196, 30, 58, 0.05)' }}>
                           <div className="text-sm" style={{ color: '#8b6b6b' }}>
                             共 <span className="font-medium" style={{ color: '#2d1810' }}>{commentTotalCount}</span> 条评论
                           </div>
                           <div className="flex items-center gap-2">
                             <button
                               onClick={() => handleCommentPageChange(commentPage - 1)}
                               disabled={commentPage === 1}
                               className="px-3 py-1.5 rounded text-sm disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                               style={{ border: '1px solid #f5eded', color: '#5c4033', backgroundColor: 'white' }}
                             >
                               <i className="fas fa-chevron-left mr-1"></i>
                               上一页
                             </button>
                             <div className="flex items-center gap-1">
                               {Array.from({ length: Math.min(5, commentTotalPages) }, (_, i) => {
                                 let pageNum;
                                 if (commentTotalPages <= 5) {
                                   pageNum = i + 1;
                                 } else if (commentPage <= 3) {
                                   pageNum = i + 1;
                                 } else if (commentPage >= commentTotalPages - 2) {
                                   pageNum = commentTotalPages - 4 + i;
                                 } else {
                                   pageNum = commentPage - 2 + i;
                                 }
                                 return (
                                   <button
                                     key={pageNum}
                                     onClick={() => handleCommentPageChange(pageNum)}
                                     className={`w-8 h-8 rounded text-sm transition-colors ${
                                       commentPage === pageNum
                                         ? 'text-white'
                                         : ''
                                     }`}
                                     style={commentPage === pageNum ? { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' } : { color: '#5c4033', backgroundColor: 'white' }}
                                   >
                                     {pageNum}
                                   </button>
                                 );
                               })}
                             </div>
                             <button
                               onClick={() => handleCommentPageChange(commentPage + 1)}
                               disabled={commentPage >= commentTotalPages}
                               className="px-3 py-1.5 rounded text-sm disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                               style={{ border: '1px solid #f5eded', color: '#5c4033', backgroundColor: 'white' }}
                             >
                               下一页
                               <i className="fas fa-chevron-right ml-1"></i>
                             </button>
                           </div>
                         </div>
                       )}
                     </>
                   )}
                 </div>
               </div>
             </div>
          </div>
        </div>
      ) : (
        // --- Course List View ---
        <>
          <div className="flex justify-between items-center mb-6">
            <div>
              <h1 className="text-2xl font-bold" style={{ color: '#2d1810', fontFamily: 'Georgia, Cambria, Times New Roman, Times, serif' }}>课程学习</h1>
              <p className="text-sm mt-1" style={{ color: '#8b6b6b' }}>浏览并学习各部门发布的培训课程</p>
            </div>
          </div>

          {/* Filtering and Sorting Toolbar */}
          <div className="bg-white p-4 rounded-xl mb-6 flex flex-wrap gap-4 items-center justify-between" style={{ boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)', border: '1px solid rgba(196, 30, 58, 0.05)' }}>
             <div className="flex flex-wrap gap-4 items-center">
                {/* Search */}
                <div className="relative">
                  <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-xs" style={{ color: '#8b6b6b' }}></i>
                  <input 
                    type="text" 
                    placeholder="搜索课程..." 
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-8 pr-4 py-2 border-2 border-transparent rounded-full text-sm w-48 lg:w-64 outline-none transition-all" 
                    style={{ backgroundColor: '#fdf8f8', color: '#2d1810' }}
                    onFocus={(e) => e.target.style.borderColor = '#e85d75'}
                    onBlur={(e) => e.target.style.borderColor = 'transparent'}
                  />
                </div>

                {/* Department Filter */}
                <div className="relative">
                   <select
                     value={filterDept}
                     onChange={(e) => setFilterDept(e.target.value)}
                     className="appearance-none py-2 pl-4 pr-8 rounded-full text-sm focus:outline-none cursor-pointer border-2 border-transparent"
                     style={{ backgroundColor: '#fdf8f8', color: '#5c4033' }}
                   >
                     {departments.map(dept => (
                       <option key={dept} value={dept}>{dept === 'All' ? '全部部门' : dept}</option>
                     ))}
                   </select>
                   <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2" style={{ color: '#8b6b6b' }}>
                      <i className="fas fa-chevron-down text-xs"></i>
                   </div>
                </div>

                {/* Learning Status Filter */}
                <div className="relative">
                   <select
                     value={filterLearningStatus}
                     onChange={(e) => setFilterLearningStatus(e.target.value as 'All' | 'pending' | 'completed')}
                     className="appearance-none py-2 pl-4 pr-8 rounded-full text-sm focus:outline-none cursor-pointer border-2 border-transparent"
                     style={{ backgroundColor: '#fdf8f8', color: '#5c4033' }}
                   >
                     <option value="All">全部状态</option>
                     <option value="pending">待学习</option>
                     <option value="completed">已完成</option>
                   </select>
                   <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2" style={{ color: '#8b6b6b' }}>
                      <i className="fas fa-chevron-down text-xs"></i>
                   </div>
                </div>

                {/* Tag Filter Button */}
                <button
                  onClick={() => setShowTagFilter(!showTagFilter)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm transition-all border-2 ${
                    selectedTags.length > 0
                      ? ''
                      : ''
                  }`}
                  style={selectedTags.length > 0 ? { backgroundColor: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a', borderColor: '#c41e3a' } : { backgroundColor: '#fdf8f8', color: '#5c4033', borderColor: 'transparent' }}
                >
                  <i className="fas fa-tags"></i>
                  <span>标签</span>
                  {selectedTags.length > 0 && (
                    <span className="text-white text-xs px-1.5 py-0.5 rounded-full" style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}>
                      {selectedTags.length}
                    </span>
                  )}
                </button>

             </div>

          </div>

          {/* Tag Filter Panel */}
          {showTagFilter && (
            <div className="mb-6 animate-fade-in">
              <TagFilter
                selectedTags={selectedTags}
                onTagSelect={(tag) => {
                  if (!selectedTags.find(t => t.id === tag.id)) {
                    setSelectedTags([...selectedTags, tag]);
                  }
                }}
                onTagRemove={(tagId) => {
                  setSelectedTags(selectedTags.filter(t => t.id !== tagId));
                }}
                onClearAll={() => setSelectedTags([])}
                isVisible={showTagFilter}
              />
            </div>
          )}

          {/* Course Grid */}
          {filteredAndSortedCourses.length > 0 ? (
            <React.Fragment>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {currentCourses.map(course => {
                  // 处理课程封面图 - 如果是 picsum 随机图片或不存在，使用默认封面
                  // 如果 thumbnail 是相对路径（以 /uploads 开头），拼接 API_BASE_URL
                  let courseThumbnail = '/default-course.png';
                  if (course.thumbnail && !course.thumbnail.includes('picsum.photos')) {
                    courseThumbnail = course.thumbnail.startsWith('/uploads')
                      ? `${API_BASE_URL}${course.thumbnail}`
                      : course.thumbnail;
                  }
                  return (
                  <div
                    key={course.id}
                    onClick={() => handleCourseClick(course)}
                    className="bg-white rounded-2xl hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer overflow-hidden group"
                    style={{ boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)', border: '1px solid rgba(196, 30, 58, 0.05)' }}
                  >
                    <div className="relative aspect-video overflow-hidden" style={{ backgroundColor: '#f5eded' }}>
                      <img src={courseThumbnail} alt={course.title} className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-500" />

                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors"></div>

                      {/* 置顶标识 */}
                      {(course as any).isPinned && (
                        <div className="absolute top-2 left-2 text-white text-[10px] px-2 py-0.5 rounded-full font-medium flex items-center gap-1 shadow-md" style={{ background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' }}>
                          <i className="fas fa-thumbtack text-[8px]"></i>
                          置顶
                        </div>
                      )}

                      {course.type === 'video' && (
                          <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-12 h-12 bg-white/90 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300 scale-50 group-hover:scale-100 shadow-lg backdrop-blur-sm">
                              <i className="fas fa-play ml-1" style={{ color: '#c41e3a' }}></i>
                          </div>
                      )}
                      
                      <div className="absolute bottom-2 right-2 bg-black/60 backdrop-blur-md text-white text-[10px] px-2 py-0.5 rounded-full font-medium">
                        {course.duration} 分钟
                      </div>
                    </div>
                    <div className="p-5">
                      <div className="mb-2">
                        <h3 className="font-bold line-clamp-2 text-sm leading-snug transition-colors flex gap-2" style={{ color: '#2d1810' }}>
                            {course.title}
                        </h3>
                        {/* Course Tags */}
                        {course.tags && course.tags.length > 0 && (
                          <div className="mt-2">
                            <CourseTagsDisplay
                              tags={course.tags}
                              maxDisplay={3}
                              onTagClick={(tag) => {
                                if (!selectedTags.find(t => t.id === tag.id)) {
                                  setSelectedTags([...selectedTags, tag]);
                                  setShowTagFilter(true);
                                }
                              }}
                            />
                          </div>
                        )}
                      </div>
                      <div className="mb-4">
                        <div className="flex justify-between items-center mb-3">
                          <div className="flex items-center gap-3">
                            <p className="text-xs flex items-center gap-1" style={{ color: '#8b6b6b' }}>
                              <i className="far fa-user-circle"></i> {course.author}
                            </p>
                            <p className="text-xs flex items-center gap-1" style={{ color: '#8b6b6b' }}>
                              <i className="far fa-calendar-alt"></i> 发布时间：{new Date(course.createdAt).toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
                            </p>
                          </div>
                          {course.department && (
                            <span className="text-[10px] px-2 py-1 rounded-md font-medium" style={{ backgroundColor: '#f5eded', color: '#5c4033' }}>{course.department}</span>
                          )}
                        </div>
                        
                        {/* 下载状态、到期时间和学习状态标签 */}
                        <div className="flex flex-wrap gap-2">
                          {/* Learning status label */}
                          {allCourseProgress[course.id]?.status === 'completed' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium" style={{ backgroundColor: 'rgba(34, 197, 94, 0.1)', color: '#16a34a' }}>
                              <i className="fas fa-check-circle text-[10px]" style={{ color: '#16a34a' }}></i>
                              已完成
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium" style={{ backgroundColor: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>
                              <i className="fas fa-clock text-[10px]" style={{ color: '#c41e3a' }}></i>
                              待学习
                            </span>
                          )}
                          
                          {/* Exam association label */}
                          {hasExam(course.id) && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium" style={{ backgroundColor: 'rgba(99, 102, 241, 0.1)', color: '#6366f1' }}>
                              <i className="fas fa-clipboard-check text-[10px]" style={{ color: '#6366f1' }}></i>
                              已关联考试
                            </span>
                          )}
                          
                          {course.isDownloadable && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium" style={{ backgroundColor: 'rgba(34, 197, 94, 0.1)', color: '#16a34a' }}>
                              <i className="fas fa-check-circle text-[10px]" style={{ color: '#16a34a' }}></i>
                              可下载
                            </span>
                          )}
                          
                          {course.expiryDate && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium" style={{ backgroundColor: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }}>
                              <i className="far fa-calendar-times text-[10px]" style={{ color: '#d97706' }}></i>
                              到期: {new Date(course.expiryDate).toLocaleDateString('zh-CN')}
                            </span>
                          )}
                        </div>
                      </div>
                      
                      <div className="flex justify-end pt-3" style={{ borderTop: '1px solid #fdf8f8' }}>
                        <span className="text-xs group-hover:translate-x-1 transition-transform" style={{ color: '#8b6b6b' }}>
                            详情 <i className="fas fa-chevron-right text-[10px]"></i>
                        </span>
                      </div>
                    </div>
                  </div>
                )})}
              </div>
              
              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between mt-8 bg-white p-4 rounded-xl" style={{ boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)', border: '1px solid rgba(196, 30, 58, 0.05)' }}>
                  <div className="text-sm" style={{ color: '#5c4033' }}>
                    共 <span className="font-semibold" style={{ color: '#c41e3a' }}>{totalCourses}</span> 门课程，第 <span className="font-semibold" style={{ color: '#c41e3a' }}>{currentPage}</span> 页，共 <span className="font-semibold" style={{ color: '#c41e3a' }}>{totalPages}</span> 页
                  </div>
                  <div className="flex items-center gap-2">
                    {/* Previous Page Button */}
                    <button 
                      onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                      disabled={currentPage === 1}
                      className="w-10 h-10 rounded-full flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      style={{ color: '#5c4033', backgroundColor: '#fdf8f8' }}
                    >
                      <i className="fas fa-chevron-left"></i>
                    </button>
                    
                    {/* Page Numbers */}
                    <div className="flex items-center gap-1">
                      {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                        <button
                          key={page}
                          onClick={() => setCurrentPage(page)}
                          className={`w-10 h-10 rounded-full flex items-center justify-center text-sm transition-all ${currentPage === page ? 'text-white shadow-sm' : ''}`}
                          style={currentPage === page ? { background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)' } : { color: '#5c4033', backgroundColor: '#fdf8f8' }}
                        >
                          {page}
                        </button>
                      ))}
                    </div>
                    
                    {/* Next Page Button */}
                    <button 
                      onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                      disabled={currentPage === totalPages}
                      className="w-10 h-10 rounded-full flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      style={{ color: '#5c4033', backgroundColor: '#fdf8f8' }}
                    >
                      <i className="fas fa-chevron-right"></i>
                    </button>
                  </div>
                </div>
              )}
            </React.Fragment>
          ) : (
            <div className="flex flex-col items-center justify-center py-20 bg-white rounded-2xl" style={{ boxShadow: '0 2px 8px rgba(196, 30, 58, 0.06)', border: '1px solid rgba(196, 30, 58, 0.05)' }}>
               <div className="w-16 h-16 rounded-full flex items-center justify-center mb-4" style={{ backgroundColor: '#fdf8f8', color: '#d4a5a5' }}>
                  <i className="fas fa-search text-2xl"></i>
               </div>
               <p style={{ color: '#8b6b6b' }}>没有找到符合条件的课程</p>
               <button
                 onClick={() => {setSearchTerm(''); setFilterDept('All'); setFilterLearningStatus('All'); setSelectedTags([]);}}
                 className="mt-4 text-sm font-medium hover:underline"
                 style={{ color: '#c41e3a' }}
               >
                 清除所有筛选
               </button>
            </div>
          )}
        </>
      )}
      {/* 在席检测状态指示器 */}
      {isLearning && <PresenceIndicator />}
    </div>
  );
};

export default CourseLearning;
