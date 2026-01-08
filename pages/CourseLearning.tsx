
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Course } from '../types';
import { courseApi, userApi } from '../services/apiService';
import { useAuth } from '../src/context/AuthContext';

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
      const currentProgress = (video.currentTime / video.duration) * 100;
      setCurrentTime(video.currentTime);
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
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        className="w-full h-full object-contain"
        onClick={togglePlay}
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
    <div className="w-full aspect-[4/3] bg-gray-100 rounded-xl border border-gray-200 overflow-hidden flex flex-col relative group">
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
               
               {/*遮挡组件：覆盖PDF阅读栏中的操作按钮*/}
               <div 
                 className="absolute top-0 left-0 right-0 h-16 bg-white z-10"
                 style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top left' }}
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
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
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
  
  // Filter & Sort States
  const [searchTerm, setSearchTerm] = useState('');
  const [filterDept, setFilterDept] = useState('All');
  const [sortBy, setSortBy] = useState('newest');
  
  // Pagination States
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(8); // 每页显示8门课程
  
  const loading = false;
  const error = null;

  const handleCourseClick = (course: Course) => {
    // Check if user has permission to access this course
    if (user) {
      const userRole = user.role;
      
      // Admin users can access any course
      if (userRole === 'ADMIN' || userRole === 'ENTERPRISE_ADMIN') {
        setSelectedCourse(course);
      } else {
        // For employees, check department permissions
        const targetDepts = course.targetDepartments || course.target_departments || [];
        
        // Allow course if:
        // - It has no target departments set (default to all departments visible)
        // - It specifically targets the user's department
        // - It's marked as "通用" (general)
        const hasPermission = targetDepts.length === 0 || targetDepts.includes(user.department) || targetDepts.includes('通用');
        
        if (hasPermission) {
          setSelectedCourse(course);
        } else {
          // Show permission denied message
          alert('您没有权限访问该课程');
          console.log('User does not have permission to access course:', course.id);
        }
      }
    } else {
      // If user is not logged in, redirect to login or show message
      setSelectedCourse(course);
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
        } catch (error) {
          console.error('Failed to fetch course progress:', error);
        } finally {
          setLoadingProgress(false);
        }
      }
    };
    fetchCourseProgress();
  }, [selectedCourse]);

  // Fetch progress for all courses on mount
  useEffect(() => {
    const fetchAllCourseProgress = async () => {
      try {
        const progressMap: Record<string, any> = {};
        
        // Fetch progress for each course
        for (const course of courses) {
          try {
            const progress = await courseApi.getCourseProgress(course.id);
            progressMap[course.id] = progress.progress;
          } catch (error) {
            console.error(`Failed to fetch progress for course ${course.id}:`, error);
            // Set default progress if fetch fails
            progressMap[course.id] = { status: 'in_progress', current: 0 };
          }
        }
        
        setAllCourseProgress(progressMap);
      } catch (error) {
        console.error('Failed to fetch all course progress:', error);
      }
    };
    
    if (courses.length > 0) {
      fetchAllCourseProgress();
    }
  }, [courses]);

  // Handle start learning
  const handleStartLearning = async () => {
    if (!selectedCourse) return;
    try {
      const result = await courseApi.startLearning(selectedCourse.id);
      setIsLearning(true);
      setLearningSessionId(result.session.id);
      // Record the actual start time in the frontend
      setSessionStartTime(new Date());
    } catch (error) {
      console.error('Failed to start learning:', error);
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
    } catch (error) {
      console.error('Failed to finish learning:', error);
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
      
      // Get the latest progress and total duration
      const progressResult = await courseApi.getCourseProgress(selectedCourse.id);
      
      setIsLearning(false);
      setLearningSessionId(null);
      setSessionStartTime(null);
      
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
    } catch (error) {
      console.error('Failed to confirm finish learning:', error);
    }
  };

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
    } catch (error) {
      console.error('Failed to end session:', error);
      // Continue with exit even if session end fails
      setIsLearning(false);
      setLearningSessionId(null);
    }
  };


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

    // 4. Sort Logic
    result.sort((a, b) => {
      if (sortBy === 'title') {
        return a.title.localeCompare(b.title);
      } else {
        // Default 'newest' - sort by createdAt date (newest first)
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });

    return result;
  }, [searchTerm, filterDept, sortBy, courses, user?.department, user?.role]);

  // Pagination Logic
  const totalCourses = filteredAndSortedCourses.length;
  const totalPages = Math.ceil(totalCourses / pageSize);

  // Get current page courses
  const currentCourses = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    const endIndex = startIndex + pageSize;
    return filteredAndSortedCourses.slice(startIndex, endIndex);
  }, [filteredAndSortedCourses, currentPage, pageSize]);

  // Reset to first page when filters or sort change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterDept, sortBy, courses]);

  return (
    <div className="h-full">
      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 animate-fade-in">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full mx-4 shadow-2xl animate-fade-in-up">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-yellow-100 flex items-center justify-center text-yellow-600">
                <i className="fas fa-exclamation-triangle text-lg"></i>
              </div>
              <h3 className="text-xl font-bold text-gray-800">学习记录未保存</h3>
            </div>
            <p className="text-gray-600 mb-6 leading-relaxed">
              您当前正在学习课程，尚未完成本次学习记录。
              <br />
              如果您现在退出，本次学习记录将无法保存。
              <br />
              建议您先完成本次学习，以便记录您的学习进度。
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => handleConfirm(false)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-medium transition-all"
              >
                继续退出
              </button>
              <button
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 border border-primary text-primary hover:bg-blue-50 rounded-lg font-medium transition-all"
              >
                取消
              </button>
              <button
                onClick={() => handleConfirm(true)}
                className="px-4 py-2 bg-primary text-white rounded-lg font-medium hover:bg-blue-600 transition-all"
              >
                完成本次学习
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Finish Learning Modal */}
      {showConfirmFinishModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 animate-fade-in">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full mx-4 shadow-2xl animate-fade-in-up">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600">
                <i className="fas fa-clock text-lg"></i>
              </div>
              <h3 className="text-xl font-bold text-gray-800">确认完成本次学习</h3>
            </div>
            <div className="bg-blue-50 rounded-xl p-4 mb-4">
              <p className="text-center text-gray-700 font-medium">
                本次学习时长：<span className="text-blue-600 font-bold">{formatDuration(currentSessionDuration)}</span>
              </p>
            </div>
            <p className="text-gray-600 mb-6 leading-relaxed">
              您确定要完成本次学习吗？
              <br />
              学习记录将被保存，进度将根据实际学习时长更新。
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={handleCancelFinish}
                className="px-6 py-2 bg-gray-100 text-gray-700 rounded-full font-medium hover:bg-gray-200 transition-all"
              >
                取消
              </button>
              <button
                onClick={handleConfirmFinish}
                className="px-6 py-2 bg-primary text-white rounded-full font-medium hover:bg-blue-600 transition-all"
              >
                确认完成
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Success Modal */}
      {showSuccessModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 animate-fade-in">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full mx-4 shadow-2xl animate-fade-in-up">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center text-green-600">
                <i className="fas fa-check-circle text-lg"></i>
              </div>
              <h3 className="text-xl font-bold text-gray-800">学习记录已保存</h3>
            </div>
            <p className="text-gray-600 mb-6 leading-relaxed">
              恭喜！您的学习记录已成功保存。
              <br />
              您的学习进度已经更新，继续保持良好的学习状态！
            </p>
            <div className="flex justify-end">
              <button
                onClick={() => setShowSuccessModal(false)}
                className="px-6 py-2 bg-primary text-white rounded-lg font-medium hover:bg-blue-600 transition-all"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedCourse ? (
        // --- Course Detail View ---
        <div className="animate-fade-in flex flex-col h-full max-w-6xl mx-auto">
          {/* Header */}
          <div className="mb-6 flex items-center justify-between gap-4">
             <div className="flex items-center gap-4">
               <button 
                 onClick={handleBack}
                 className="w-10 h-10 rounded-full bg-white hover:bg-gray-100 flex items-center justify-center text-gray-600 transition-colors shadow-sm"
               >
                 <i className="fas fa-arrow-left"></i>
               </button>
               <div>
                  <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                      {selectedCourse.type === 'document' && <i className="fas fa-file-pdf text-red-500"></i>}
                      {selectedCourse.title}
                  </h1>
                  <div className="flex items-center gap-3 text-sm text-gray-500 mt-1 flex-wrap">
                     <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded text-xs">{selectedCourse.department || 'General'}</span>
                     {/* Visible departments */}
                     {(selectedCourse.targetDepartments || selectedCourse.target_departments) && (() => {
                       // Use targetDepartments if available, otherwise use target_departments
                       const targetDepts = selectedCourse.targetDepartments || selectedCourse.target_departments || [];
                       // Always show the label, even for empty array (which means "通用")
                       return (
                         <span className="bg-purple-100 text-purple-800 px-2 py-0.5 rounded text-xs flex items-center gap-1">
                           <i className="fas fa-building text-purple-600 text-xs"></i>
                           可见部门：{(targetDepts.length === 0 || targetDepts.includes('通用')) ? '通用' : targetDepts.join('、')}
                         </span>
                       );
                     })()}
                     <span><i className="far fa-user mr-1"></i> {selectedCourse.author}</span>
                     <span>
                        {selectedCourse.type === 'video' ? <i className="far fa-clock mr-1"></i> : <i className="far fa-file-alt mr-1"></i>} 
                        {selectedCourse.duration} 分钟
                     </span>

                  </div>
               </div>
             </div>
             
             {/* 下载按钮 - 仅在课程资源可下载时显示 */}
             {selectedCourse.file?.isDownloadable && (
               <button 
                 onClick={() => {
                   // Create a download link and trigger it
                   const link = document.createElement('a');
                   link.href = selectedCourse.resourceUrl || '';
                   link.download = selectedCourse.title;
                   document.body.appendChild(link);
                   link.click();
                   document.body.removeChild(link);
                 }}
                 className="px-4 py-2 bg-blue-500 text-white rounded-lg font-medium hover:bg-blue-600 transition-all flex items-center gap-2 shadow-sm"
               >
                 <i className="fas fa-download"></i>
                 下载资源
               </button>
             )}
          </div>

          <div className="flex flex-col">
             {/* Main Content: Video Player or Doc Viewer */}
             <div className="w-full">
               <div className="bg-black rounded-xl shadow-lg overflow-hidden border border-gray-800/10">
                  {selectedCourse.type === 'video' && selectedCourse.resourceUrl ? (
                    <CustomVideoPlayer 
                      src={selectedCourse.resourceUrl} 
                      poster={selectedCourse.thumbnail} 
                      title={selectedCourse.title}
                      courseId={selectedCourse.id}
                    />
                  ) : selectedCourse.type === 'document' ? (
                     <DocumentViewer 
                        src={selectedCourse.resourceUrl || ''} 
                        title={selectedCourse.title} 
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
               </div>

               {/* Course Tabs/Info */}
               <div className="mt-6 bg-white rounded-xl shadow-sm p-6 border border-gray-100">
                  <div className="flex flex-wrap gap-3 items-start justify-between mb-4">
                     <h3 className="text-lg font-bold text-gray-800 flex-1">课程介绍</h3>
                     
                     {/* 下载状态标签 */}
                     <div className="flex items-center gap-2">
                        {selectedCourse.file?.isDownloadable ? (
                          <span className="inline-flex items-center gap-1 px-3 py-1 bg-green-100 text-green-800 rounded-full text-sm font-medium">
                            <i className="fas fa-check-circle text-green-600"></i>
                            可下载
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-3 py-1 bg-red-100 text-red-800 rounded-full text-sm font-medium">
                            <i className="fas fa-times-circle text-red-600"></i>
                            不可下载
                          </span>
                        )}
                        
                        {/* 到期时间标签 */}
                        {selectedCourse.expiryDate && (
                          <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-medium ${selectedCourse.status === 'expired' ? 'bg-red-100 text-red-800 border-red-200' : 'bg-amber-100 text-amber-800'}`}>
                            <i className={`far ${selectedCourse.status === 'expired' ? 'fa-calendar-times text-red-600' : 'fa-calendar-times text-amber-600'}`}></i>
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
                          <span className="inline-flex items-center gap-1 px-3 py-1 bg-red-100 text-red-800 rounded-full text-sm font-medium">
                            <i className="fas fa-exclamation-triangle text-red-600"></i>
                            已过期
                          </span>
                        )}
                     </div>
                  </div>
                  
                  <p className="text-gray-600 leading-relaxed mb-6">
                    {selectedCourse.description || '暂无详细介绍。本课程旨在提升员工的专业技能与综合素质。'}
                  </p>
                  
                  <div className="mt-4 flex gap-4">
                     {loadingProgress ? (
                       <button 
                         className="px-6 py-2 bg-gray-300 text-gray-700 rounded-full font-medium cursor-not-allowed"
                         disabled
                       >
                         <i className="fas fa-spinner fa-spin mr-2"></i> 加载中...
                       </button>
                     ) : selectedCourse.status === 'expired' ? (
                       <button 
                         className="px-6 py-2 bg-red-100 text-red-700 rounded-full font-medium cursor-not-allowed"
                         disabled
                       >
                         <i className="fas fa-exclamation-circle mr-2"></i> 课程已过期
                       </button>
                     ) : courseProgress?.status === 'completed' ? (
                       <button 
                         className="px-6 py-2 bg-green-100 text-green-700 rounded-full font-medium cursor-not-allowed"
                         disabled
                       >
                         <i className="fas fa-check-circle mr-2"></i> 已完成
                       </button>
                     ) : isLearning ? (
                       <button 
                         onClick={handleFinishLearning}
                         className="px-6 py-2 bg-red-500 text-white rounded-full font-medium hover:bg-red-600 transition-all transform hover:scale-105 shadow-lg hover:shadow-xl animation-pulse-slow"
                       >
                         <i className="fas fa-stop-circle mr-2"></i> 完成本次学习
                       </button>
                     ) : (
                       <button 
                         onClick={handleStartLearning}
                         className="px-6 py-2 bg-primary text-white rounded-full font-medium hover:bg-blue-600 transition-all"
                       >
                         <i className="fas fa-play-circle mr-2"></i> 开始学习
                       </button>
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
              <h1 className="text-2xl font-bold text-gray-800">课程学习</h1>
              <p className="text-gray-500 text-sm mt-1">浏览并学习各部门发布的培训课程</p>
            </div>
          </div>

          {/* Filtering and Sorting Toolbar */}
          <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 mb-6 flex flex-wrap gap-4 items-center justify-between">
             <div className="flex flex-wrap gap-4 items-center">
                {/* Search */}
                <div className="relative">
                  <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs"></i>
                  <input 
                    type="text" 
                    placeholder="搜索课程..." 
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-8 pr-4 py-2 border border-gray-200 rounded-full text-sm w-48 lg:w-64 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all shadow-sm" 
                  />
                </div>

                {/* Department Filter */}
                <div className="relative">
                   <select
                     value={filterDept}
                     onChange={(e) => setFilterDept(e.target.value)}
                     className="appearance-none bg-gray-50 border border-gray-200 text-gray-700 py-2 pl-4 pr-8 rounded-full text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 cursor-pointer"
                   >
                     {departments.map(dept => (
                       <option key={dept} value={dept}>{dept === 'All' ? '全部部门' : dept}</option>
                     ))}
                   </select>
                   <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-gray-500">
                      <i className="fas fa-chevron-down text-xs"></i>
                   </div>
                </div>


             </div>

             {/* Sort By */}
             <div className="flex items-center gap-2">
                <span className="text-sm text-gray-400">排序:</span>
                <div className="relative">
                   <select
                     value={sortBy}
                     onChange={(e) => setSortBy(e.target.value)}
                     className="appearance-none bg-white border border-gray-200 text-gray-700 py-2 pl-3 pr-8 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-primary/50 cursor-pointer font-medium"
                   >
                     <option value="newest">
                       {sortBy === 'newest' && <span className="inline-flex items-center gap-1"><i className="fas fa-check text-primary text-xs"></i></span>}
                       最新发布
                     </option>
                     <option value="title">
                       {sortBy === 'title' && <span className="inline-flex items-center gap-1"><i className="fas fa-check text-primary text-xs"></i></span>}
                       课程名称 (A-Z)
                     </option>
                   </select>
                   <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-gray-500">
                      <i className="fas fa-sort text-xs"></i>
                   </div>
                </div>
             </div>
          </div>

          {/* Course Grid */}
          {filteredAndSortedCourses.length > 0 ? (
            <React.Fragment>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {currentCourses.map(course => (
                  <div 
                    key={course.id} 
                    onClick={() => handleCourseClick(course)}
                    className="bg-white rounded-2xl shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer overflow-hidden group border border-gray-100"
                  >
                    <div className="relative aspect-video bg-gray-100 overflow-hidden">
                      {course.type === 'document' ? (
                           <div className="w-full h-full flex items-center justify-center bg-gray-50">
                               <img src={course.thumbnail} alt={course.title} className="w-full h-full object-cover opacity-50" />
                               <i className="fas fa-file-pdf text-4xl text-red-500 absolute shadow-sm"></i>
                           </div>
                      ) : (
                          <img src={course.thumbnail} alt={course.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                      )}
                      
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors"></div>
                      
                      {course.type === 'video' && (
                          <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-12 h-12 bg-white/90 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300 scale-50 group-hover:scale-100 shadow-lg backdrop-blur-sm">
                              <i className="fas fa-play text-primary ml-1"></i>
                          </div>
                      )}
                      
                      <div className="absolute bottom-2 right-2 bg-black/60 backdrop-blur-md text-white text-[10px] px-2 py-0.5 rounded-full font-medium">
                        {course.duration} 分钟
                      </div>

                    </div>
                    <div className="p-5">
                      <div className="mb-2">
                        <h3 className="font-bold text-gray-800 line-clamp-2 text-sm leading-snug group-hover:text-primary transition-colors flex gap-2">
                            {course.type === 'document' && <i className="fas fa-file-alt text-gray-400 mt-0.5"></i>}
                            {course.title}
                        </h3>
                        {/* 发布时间 */}
                        <p className="text-xs text-gray-400 mt-1 flex items-center gap-1">
                          <i className="far fa-calendar-alt"></i> 发布时间：{new Date(course.createdAt).toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                      <div className="mb-4">
                        <div className="flex justify-between items-center mb-3">
                          <p className="text-xs text-gray-500 flex items-center gap-1">
                            <i className="far fa-user-circle"></i> {course.author}
                          </p>
                          {course.department && (
                            <span className="text-[10px] bg-gray-100 text-gray-600 px-2 py-1 rounded-md font-medium">{course.department}</span>
                          )}
                        </div>
                        
                        {/* 下载状态、到期时间和学习状态标签 */}
                        <div className="flex flex-wrap gap-2">
                          {/* Learning status label */}
                          {allCourseProgress[course.id]?.status === 'completed' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-green-100 text-green-800 rounded-full text-xs font-medium">
                              <i className="fas fa-check-circle text-green-600 text-[10px]"></i>
                              已完成
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-100 text-blue-800 rounded-full text-xs font-medium">
                              <i className="fas fa-clock text-blue-600 text-[10px]"></i>
                              待学习
                            </span>
                          )}
                          
                          {/* Visible departments label */}
                          {(course.targetDepartments || course.target_departments) && (() => {
                            // Use targetDepartments if available, otherwise use target_departments
                            const targetDepts = course.targetDepartments || course.target_departments || [];
                            // Always show the label, even for empty array (which means "通用")
                            return (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-purple-100 text-purple-800 rounded-full text-xs font-medium">
                                <i className="fas fa-building text-purple-600 text-[10px]"></i>
                                可见部门：{(targetDepts.length === 0 || targetDepts.includes('通用')) ? '通用' : targetDepts.join('、')}
                              </span>
                            );
                          })()}
                          
                          {course.file?.isDownloadable ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-green-100 text-green-800 rounded-full text-xs font-medium">
                              <i className="fas fa-check-circle text-green-600 text-[10px]"></i>
                              可下载
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-red-100 text-red-800 rounded-full text-xs font-medium">
                              <i className="fas fa-times-circle text-red-600 text-[10px]"></i>
                              不可下载
                            </span>
                          )}
                          
                          {course.expiryDate && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-100 text-amber-800 rounded-full text-xs font-medium">
                              <i className="far fa-calendar-times text-amber-600 text-[10px]"></i>
                              到期: {new Date(course.expiryDate).toLocaleDateString('zh-CN')}
                            </span>
                          )}
                        </div>
                      </div>
                      
                      <div className="flex justify-end pt-3 border-t border-gray-50">
                        <span className="text-xs text-gray-400 group-hover:translate-x-1 transition-transform">
                            详情 <i className="fas fa-chevron-right text-[10px]"></i>
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              
              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between mt-8 bg-white p-4 rounded-xl shadow-sm border border-gray-100">
                  <div className="text-sm text-gray-600">
                    共 <span className="font-semibold text-primary">{totalCourses}</span> 门课程，第 <span className="font-semibold text-primary">{currentPage}</span> 页，共 <span className="font-semibold text-primary">{totalPages}</span> 页
                  </div>
                  <div className="flex items-center gap-2">
                    {/* Previous Page Button */}
                    <button 
                      onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                      disabled={currentPage === 1}
                      className="w-10 h-10 rounded-full flex items-center justify-center text-gray-600 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      <i className="fas fa-chevron-left"></i>
                    </button>
                    
                    {/* Page Numbers */}
                    <div className="flex items-center gap-1">
                      {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                        <button
                          key={page}
                          onClick={() => setCurrentPage(page)}
                          className={`w-10 h-10 rounded-full flex items-center justify-center text-sm transition-all ${currentPage === page ? 'bg-primary text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'}`}
                        >
                          {page}
                        </button>
                      ))}
                    </div>
                    
                    {/* Next Page Button */}
                    <button 
                      onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                      disabled={currentPage === totalPages}
                      className="w-10 h-10 rounded-full flex items-center justify-center text-gray-600 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      <i className="fas fa-chevron-right"></i>
                    </button>
                  </div>
                </div>
              )}
            </React.Fragment>
          ) : (
            <div className="flex flex-col items-center justify-center py-20 bg-white rounded-2xl shadow-sm border border-gray-100">
               <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mb-4 text-gray-300">
                  <i className="fas fa-search text-2xl"></i>
               </div>
               <p className="text-gray-500">没有找到符合条件的课程</p>
               <button 
                 onClick={() => {setSearchTerm(''); setFilterDept('All');}}
                 className="mt-4 text-primary text-sm font-medium hover:underline"
               >
                 清除所有筛选
               </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default CourseLearning;
