import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Box,
  Grid,
  Paper,
  Typography,
  Card,
  CardContent,
  List,
  ListItem,
  ListItemText,
  Avatar,
  Divider,
  CircularProgress,
  Alert,
} from '@mui/material';
import {
  TrendingUp,
  People,
  School,
  EmojiEvents,
  Timer,
  Assessment,
  Inbox,
  BarChart as BarChartIcon,
  School as SchoolIcon,
} from '@mui/icons-material';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Area,
  AreaChart,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { exportApi } from '../../services/apiService';

// 模块加载状态类型
interface ModuleState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

// 空状态类型
interface EmptyStateType {
  icon: React.ReactNode;
  title: string;
  description: string;
}

// 数据类型定义
interface DashboardOverview {
  users: {
    total: number;
    todayActive: number;
    weekActive: number;
    monthNew: number;
  };
  content: {
    totalCourses: number;
    totalExams: number;
  };
  learning: {
    todayDuration: number;
    weekDuration: number;
  };
  points: {
    totalIssued: number;
    totalSpent: number;
  };
}

interface TrendData {
  date: string;
  activeUsers: number;
  newUsers: number;
  logins: number;
}

interface DepartmentExamStats {
  department: string;
  participantCount: number;
  avgScore: number;
  passRate: number;
  totalExams: number;
}

interface LeaderboardItem {
  rank: number;
  userId: string;
  userName: string;
  department: string;
  points?: number;
  totalDuration?: number;
  sessionCount?: number;
}

interface TopCourse {
  rank: number;
  courseId: string;
  courseName: string;
  coverImage?: string;
  totalDuration: number;
  learnerCount: number;
  sessionCount: number;
}

// 统一配色方案
const THEME = {
  primary: '#2563EB',
  primaryLight: '#DBEAFE',
  primaryGradient: 'linear-gradient(135deg, #3B82F6 0%, #2563EB 100%)',
  secondary: '#64748B',
  success: '#10B981',
  successLight: '#D1FAE5',
  warning: '#F59E0B',
  warningLight: '#FEF3C7',
  purple: '#8B5CF6',
  purpleLight: '#EDE9FE',
  surface: '#FFFFFF',
  background: '#F1F5F9',
  border: '#E2E8F0',
  text: {
    primary: '#0F172A',
    secondary: '#475569',
    muted: '#94A3B8',
  },
  rank: {
    gold: '#F59E0B',
    silver: '#6B7280',
    bronze: '#B45309',
  }
};

// 数字格式化函数
const formatNumber = (num: number, decimals: number = 0): string => {
  if (decimals > 0) {
    return num.toLocaleString('zh-CN', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }
  return num.toLocaleString('zh-CN');
};

// 使用 requestAnimationFrame 的高性能动画数字组件
const AnimatedNumber: React.FC<{ value: number; duration?: number; decimals?: number; useMonoFont?: boolean }> = ({
  value,
  duration = 1500,
  decimals = 0,
  useMonoFont = false,
}) => {
  const [displayValue, setDisplayValue] = useState(0);
  const elementRef = useRef<HTMLSpanElement>(null);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);

  useEffect(() => {
    // 清除之前的动画
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
    }
    startTimeRef.current = null;

    const animate = (timestamp: number) => {
      if (!startTimeRef.current) {
        startTimeRef.current = timestamp;
      }

      const elapsed = timestamp - startTimeRef.current;
      const progress = Math.min(elapsed / duration, 1);

      // 使用 easeOutQuart 缓动函数
      const easeProgress = 1 - Math.pow(1 - progress, 4);
      const currentValue = value * easeProgress;

      // 如果支持直接操作DOM，减少React重渲染
      if (elementRef.current && decimals === 0) {
        elementRef.current.textContent = Math.floor(currentValue).toLocaleString('zh-CN');
      } else {
        setDisplayValue(currentValue);
      }

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(animate);
      } else {
        // 动画完成，确保显示最终值
        if (elementRef.current) {
          elementRef.current.textContent = formatNumber(value, decimals);
        }
        setDisplayValue(value);
      }
    };

    rafRef.current = requestAnimationFrame(animate);

    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [value, duration, decimals]);

  return (
    <span
      ref={elementRef}
      style={useMonoFont ? { fontFamily: '"Roboto Mono", "SF Mono", "Consolas", monospace' } : undefined}
    >
      {decimals > 0 ? formatNumber(displayValue, decimals) : formatNumber(Math.floor(displayValue), 0)}
    </span>
  );
};

// 奖牌图标组件
const RankBadge: React.FC<{ rank: number }> = ({ rank }) => {
  if (rank === 1) {
    return (
      <Box sx={{
        width: 28,
        height: 28,
        borderRadius: '50%',
        background: 'linear-gradient(135deg, #FFD700 0%, #FFA500 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 2px 8px rgba(245, 158, 11, 0.3)',
      }}>
        <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#fff' }}>1</Typography>
      </Box>
    );
  }
  if (rank === 2) {
    return (
      <Box sx={{
        width: 28,
        height: 28,
        borderRadius: '50%',
        background: 'linear-gradient(135deg, #C0C0C0 0%, #9CA3AF 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 2px 8px rgba(107, 114, 128, 0.3)',
      }}>
        <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#fff' }}>2</Typography>
      </Box>
    );
  }
  if (rank === 3) {
    return (
      <Box sx={{
        width: 28,
        height: 28,
        borderRadius: '50%',
        background: 'linear-gradient(135deg, #CD7F32 0%, #B45309 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 2px 8px rgba(180, 83, 9, 0.3)',
      }}>
        <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: '#fff' }}>3</Typography>
      </Box>
    );
  }
  return (
    <Box sx={{
      width: 28,
      height: 28,
      borderRadius: '50%',
      background: '#F1F5F9',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
    }}>
      <Typography sx={{ fontSize: '0.75rem', fontWeight: 600, color: THEME.text.muted }}>{rank}</Typography>
    </Box>
  );
};

// 概览卡片组件
const OverviewCard: React.FC<{
  title: string;
  value: number;
  subtext: string;
  icon: React.ReactNode;
  color: string;
  bgGradient: string;
  delay?: number;
  decimals?: number;
  showTrend?: boolean;
  useMonoFont?: boolean;
}> = ({ title, value, subtext, icon, color, bgGradient, delay = 0, decimals = 0, showTrend = false, useMonoFont = false }) => {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setMounted(true), delay);
    return () => clearTimeout(timer);
  }, [delay]);

  return (
    <Card
      sx={{
        borderRadius: '12px',
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.08)',
        background: THEME.surface,
        border: `1px solid ${THEME.border}`,
        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        opacity: mounted ? 1 : 0,
        transform: mounted ? 'translateY(0)' : 'translateY(10px)',
        '&:hover': {
          transform: 'translateY(-4px)',
          boxShadow: '0 12px 24px rgba(0, 0, 0, 0.12)',
          borderColor: color,
        },
      }}
    >
      <CardContent sx={{ p: 3, '&:last-child': { pb: 3 } }}>
        <Box display="flex" alignItems="flex-start" justifyContent="space-between">
          <Box flex={1} minWidth={0}>
            <Typography
              variant="body2"
              sx={{
                color: THEME.text.secondary,
                fontSize: '0.875rem',
                mb: 0.5,
                fontWeight: 500,
              }}
            >
              {title}
            </Typography>
            <Typography
              variant="h3"
              sx={{
                fontWeight: 700,
                fontSize: '2rem',
                color: THEME.text.primary,
                lineHeight: 1.2,
                letterSpacing: '-0.02em',
                fontFamily: useMonoFont
                  ? '"Roboto Mono", "SF Mono", "Consolas", "Inter", "Roboto", sans-serif'
                  : '"Inter", "Roboto", "Helvetica", "Arial", sans-serif',
              }}
            >
              <AnimatedNumber value={value} decimals={decimals} useMonoFont={useMonoFont} />
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 1 }}>
              {showTrend && (
                <TrendingUp sx={{ fontSize: 14, color: THEME.success }} />
              )}
              <Typography
                variant="caption"
                sx={{
                  color: THEME.text.muted,
                  fontSize: '0.8125rem',
                  fontWeight: 500,
                }}
              >
                {subtext}
              </Typography>
            </Box>
          </Box>
          <Box
            sx={{
              width: 52,
              height: 52,
              borderRadius: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: bgGradient,
              color: color,
              flexShrink: 0,
              ml: 2,
            }}
          >
            {React.cloneElement(icon as React.ReactElement, { sx: { fontSize: 26 } })}
          </Box>
        </Box>
      </CardContent>
    </Card>
  );
};

// 空状态配置
const EMPTY_STATES: Record<string, EmptyStateType> = {
  exam: {
    icon: <BarChartIcon sx={{ fontSize: 48, opacity: 0.5 }} />,
    title: '暂无考试数据',
    description: '部门考试数据将在考试结束后自动统计',
  },
  learning: {
    icon: <SchoolIcon sx={{ fontSize: 48, opacity: 0.5 }} />,
    title: '暂无学习数据',
    description: '学员开始学习后，数据将在这里展示',
  },
  default: {
    icon: <Inbox sx={{ fontSize: 48, opacity: 0.5 }} />,
    title: '暂无数据',
    description: '数据加载中或暂时为空',
  },
};

// 增强的空状态组件
const EmptyState: React.FC<{ type?: 'exam' | 'learning' | 'default'; message?: string }> = ({
  type = 'default',
  message,
}) => {
  const config = EMPTY_STATES[type];

  return (
    <Box sx={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      py: 6,
      color: THEME.text.muted,
    }}>
      {config.icon}
      <Typography variant="body2" sx={{
        fontSize: '0.9375rem',
        fontWeight: 600,
        color: THEME.text.secondary,
        mt: 2,
        mb: 0.5,
      }}>
        {message || config.title}
      </Typography>
      <Typography variant="caption" sx={{
        fontSize: '0.8125rem',
        color: THEME.text.muted,
        textAlign: 'center',
        maxWidth: 200,
      }}>
        {config.description}
      </Typography>
    </Box>
  );
};

// 获取排名对应的颜色
const getRankColor = (rank: number): string => {
  if (rank === 1) return THEME.rank.gold;
  if (rank === 2) return THEME.rank.silver;
  if (rank === 3) return THEME.rank.bronze;
  return THEME.text.secondary;
};

// 课程封面背景配置 - 多款矢量风格背景
const COURSE_COVER_PATTERNS = [
  {
    bg: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    icon: '📚',
  },
  {
    bg: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
    icon: '▶️',
  },
  {
    bg: 'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)',
    icon: '💡',
  },
  {
    bg: 'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)',
    icon: '🎯',
  },
];

// 根据课程ID获取封面样式
const getCourseCoverStyle = (courseId: string) => {
  const index = courseId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) % COURSE_COVER_PATTERNS.length;
  return COURSE_COVER_PATTERNS[index];
};

// 虚位以待占位项组件
const EmptyRankPlaceholder: React.FC<{
  rank: number;
  delay?: number;
}> = ({ rank, delay = 0 }) => {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setMounted(true), delay);
    return () => clearTimeout(timer);
  }, [delay]);

  return (
    <ListItem
      sx={{
        py: 1.75,
        px: 2,
        borderRadius: '10px',
        transition: 'all 0.2s ease',
        opacity: mounted ? 0.5 : 0,
        transform: mounted ? 'translateX(0)' : 'translateX(-10px)',
        backgroundColor: 'transparent',
        mb: 0.5,
      }}
    >
      <Box sx={{ mr: 2, flexShrink: 0 }}>
        <Box sx={{
          width: 28,
          height: 28,
          borderRadius: '50%',
          background: '#F1F5F9',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
          <Typography sx={{ fontSize: '0.75rem', fontWeight: 600, color: '#CBD5E1' }}>
            {rank}
          </Typography>
        </Box>
      </Box>
      <Avatar
        sx={{
          width: 40,
          height: 40,
          borderRadius: '50%',
          mr: 2,
          background: '#F8FAFC',
          flexShrink: 0,
        }}
      />
      <ListItemText
        primary={
          <Typography
            variant="body2"
            sx={{
              fontWeight: 500,
              color: '#CBD5E1',
              fontSize: '0.9375rem',
              fontStyle: 'italic',
            }}
          >
            虚位以待
          </Typography>
        }
      />
      <Box
        sx={{
          display: 'flex',
          alignItems: 'baseline',
          gap: 0.5,
          ml: 1.5,
          flexShrink: 0,
        }}
      >
        <Typography
          variant="body2"
          sx={{
            fontWeight: 700,
            fontSize: '1rem',
            color: '#CBD5E1',
          }}
        >
          --
        </Typography>
        <Typography
          variant="caption"
          sx={{
            fontSize: '0.75rem',
            color: '#CBD5E1',
            fontWeight: 500,
          }}
        >
          等待挑战
        </Typography>
      </Box>
    </ListItem>
  );
};

// 排行榜项组件
const LeaderboardItem: React.FC<{
  item: any;
  index: number;
  valueKey: string;
  valueLabel: string;
  delay?: number;
  variant?: 'user' | 'course';
}> = ({ item, index, valueKey, valueLabel, delay = 0, variant = 'user' }) => {
  const [mounted, setMounted] = useState(false);
  const rank = index + 1;
  const isTop3 = rank <= 3;
  const isCourse = variant === 'course';
  const rankColor = getRankColor(rank);

  useEffect(() => {
    const timer = setTimeout(() => setMounted(true), delay);
    return () => clearTimeout(timer);
  }, [delay]);

  // 获取课程封面样式
  const courseCoverStyle = isCourse && item.courseId
    ? getCourseCoverStyle(item.courseId)
    : null;

  return (
    <ListItem
      sx={{
        py: 1.75,
        px: 2,
        borderRadius: '10px',
        transition: 'all 0.2s ease',
        opacity: mounted ? 1 : 0,
        transform: mounted ? 'translateX(0)' : 'translateX(-10px)',
        backgroundColor: 'transparent',
        mb: 0.5,
        '&:hover': {
          backgroundColor: THEME.background,
        },
      }}
    >
      <Box sx={{ mr: 2, flexShrink: 0 }}>
        <RankBadge rank={rank} />
      </Box>
      <Avatar
        variant={isCourse ? 'rounded' : 'circular'}
        sx={{
          width: 40,
          height: 40,
          borderRadius: isCourse ? '8px' : '50%',
          mr: 2,
          background: isCourse && courseCoverStyle
            ? courseCoverStyle.bg
            : (isTop3
              ? `linear-gradient(135deg, ${rankColor}15 0%, ${rankColor}30 100%)`
              : THEME.background),
          color: isCourse ? '#fff' : (isTop3 ? rankColor : THEME.text.secondary),
          fontSize: isCourse ? '1.25rem' : '1rem',
          fontWeight: 600,
          flexShrink: 0,
        }}
      >
        {isCourse && courseCoverStyle
          ? courseCoverStyle.icon
          : (item.userName?.charAt(0) || item.courseName?.charAt(0))}
      </Avatar>
      <ListItemText
        primary={
          <Typography
            variant="body2"
            sx={{
              fontWeight: 600,
              color: THEME.text.primary,
              fontSize: '0.9375rem',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              lineHeight: 1.4,
            }}
          >
            {item.userName || item.courseName}
          </Typography>
        }
        secondary={
          <Typography
            variant="caption"
            sx={{
              color: THEME.text.muted,
              fontSize: '0.8125rem',
              display: 'block',
              mt: 0.5,
            }}
          >
            {item.department || `${item.learnerCount} 人学习`}
          </Typography>
        }
      />
      <Box
        sx={{
          display: 'flex',
          alignItems: 'baseline',
          gap: 0.5,
          ml: 1.5,
          flexShrink: 0,
        }}
      >
        <Typography
          variant="body2"
          sx={{
            fontWeight: 700,
            fontSize: '1rem',
            color: isTop3 ? rankColor : THEME.text.primary,
            whiteSpace: 'nowrap',
          }}
        >
          {item[valueKey]?.toLocaleString()}
        </Typography>
        <Typography
          variant="caption"
          sx={{
            fontSize: '0.75rem',
            color: THEME.text.muted,
            fontWeight: 500,
            whiteSpace: 'nowrap',
          }}
        >
          {valueLabel}
        </Typography>
      </Box>
    </ListItem>
  );
};

// 数据转换工具函数 - 后端已返回分钟，直接取整
const formatDuration = (minutes: number): number => Math.round(minutes || 0);

const SiteDataDashboard: React.FC = () => {
  const { token } = useAuth();

  // 各模块独立的加载状态 - 实现优雅降级
  const [overviewState, setOverviewState] = useState<ModuleState<DashboardOverview>>({
    data: null, loading: true, error: null
  });
  const [userTrendState, setUserTrendState] = useState<ModuleState<TrendData[]>>({
    data: [], loading: true, error: null
  });
  const [deptExamState, setDeptExamState] = useState<ModuleState<DepartmentExamStats[]>>({
    data: [], loading: true, error: null
  });
  const [pointsLeaderboardState, setPointsLeaderboardState] = useState<ModuleState<LeaderboardItem[]>>({
    data: [], loading: true, error: null
  });
  const [learningLeaderboardState, setLearningLeaderboardState] = useState<ModuleState<LeaderboardItem[]>>({
    data: [], loading: true, error: null
  });
  const [topCoursesState, setTopCoursesState] = useState<ModuleState<TopCourse[]>>({
    data: [], loading: true, error: null
  });

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    const requests = [
      {
        key: 'overview',
        url: '/api/site-data-dashboard/overview',
        setter: setOverviewState,
      },
      {
        key: 'userTrend',
        url: '/api/site-data-dashboard/user-activity-trend?days=30',
        setter: setUserTrendState,
      },
      {
        key: 'deptExam',
        url: '/api/site-data-dashboard/department-exam-stats',
        setter: setDeptExamState,
      },
      {
        key: 'points',
        url: '/api/site-data-dashboard/points-leaderboard?limit=10',
        setter: setPointsLeaderboardState,
      },
      {
        key: 'learning',
        url: '/api/site-data-dashboard/learning-duration-leaderboard?limit=10',
        setter: setLearningLeaderboardState,
      },
      {
        key: 'courses',
        url: '/api/site-data-dashboard/top-courses?limit=10',
        setter: setTopCoursesState,
      },
    ];

    // 使用 Promise.allSettled 实现优雅降级
    const fetchPromises = requests.map(async ({ url, setter }) => {
      try {
        const response = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();

        if (data.success) {
          setter({ data: data.data, loading: false, error: null });
        } else {
          setter({ data: null, loading: false, error: data.message || '获取数据失败' });
        }
      } catch (err: any) {
        setter({ data: null, loading: false, error: err.message || '获取数据失败' });
      }
    });

    await Promise.allSettled(fetchPromises);
  };

  // 使用 useMemo 进行数据清洗和格式化 - 视图层与数据层分离
  const processedData = useMemo(() => {
    const overview = overviewState.data;

    // 过滤掉零值数据，只展示有效排名
    const filterValidData = <T extends { totalDuration?: number; points?: number; learnerCount?: number }>(
      data: T[],
      valueKey: keyof T
    ): T[] => {
      return data.filter(item => {
        const value = item[valueKey];
        return typeof value === 'number' && value > 0;
      });
    };

    return {
      // 概览数据
      overview: {
        totalUsers: overview?.users.total || 0,
        monthNewUsers: overview?.users.monthNew || 0,
        todayActive: overview?.users.todayActive || 0,
        weekActive: overview?.users.weekActive || 0,
        weekDurationMinutes: formatDuration(overview?.learning.weekDuration),
        todayDurationMinutes: formatDuration(overview?.learning.todayDuration),
        totalPointsIssued: overview?.points.totalIssued || 0,
        totalPointsSpent: overview?.points.totalSpent || 0,
        totalCourses: overview?.content.totalCourses || 0,
        totalExams: overview?.content.totalExams || 0,
      },
      // 排行榜数据转换 - 过滤零值
      learningLeaderboard: filterValidData(
        (learningLeaderboardState.data || []).map(item => ({
          ...item,
          displayValue: formatDuration(item.totalDuration),
          valueLabel: '分钟',
        })),
        'displayValue'
      ),
      // 热门课程数据转换 - 过滤零值（学习时长为0或学习人数为0的课程）
      topCourses: filterValidData(
        (topCoursesState.data || []).map(course => ({
          ...course,
          displayValue: formatDuration(course.totalDuration),
          valueLabel: '分钟',
        })),
        'displayValue'
      ).filter(course => course.learnerCount > 0),
    };
  }, [overviewState.data, learningLeaderboardState.data, topCoursesState.data]);

  // 检查是否所有模块都在加载中
  const isAllLoading = overviewState.loading &&
    userTrendState.loading &&
    deptExamState.loading &&
    pointsLeaderboardState.loading &&
    learningLeaderboardState.loading &&
    topCoursesState.loading;

  // 检查是否有任何模块出错（仅用于显示全局错误提示）
  const hasAnyError = overviewState.error ||
    userTrendState.error ||
    deptExamState.error ||
    pointsLeaderboardState.error ||
    learningLeaderboardState.error ||
    topCoursesState.error;

  if (isAllLoading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress size={40} sx={{ color: THEME.primary }} />
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 2, md: 3 }, maxWidth: 1600, mx: 'auto' }}>
      {/* 全局错误提示 - 轻量级样式，减少视觉侵入感 */}
      {hasAnyError && (
        <Alert
          severity="warning"
          icon={false}
          sx={{
            mb: 3,
            borderRadius: '8px',
            backgroundColor: THEME.warningLight,
            color: THEME.warning,
            border: `1px solid ${THEME.warning}40`,
            py: 0.5,
            px: 2,
            '& .MuiAlert-message': {
              fontSize: '0.875rem',
              fontWeight: 500,
              width: '100%',
              textAlign: 'center'
            }
          }}
        >
          💡 核心数据已就绪，部分非关键模块仍在加载或获取失败
        </Alert>
      )}

      {/* 标题栏 + 导出按钮 */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2.5 }}>
        <Typography
          variant="h5"
          sx={{
            fontWeight: 700,
            color: THEME.text.primary,
            fontSize: '1.25rem',
          }}
        >
          数据概览
        </Typography>
        <button
          onClick={async () => {
            try {
              await exportApi.exportTrainingRecords();
            } catch (error: any) {
              console.error('导出失败:', error);
              alert(error.message || '导出失败，请重试');
            }
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 16px',
            borderRadius: '8px',
            fontSize: '0.875rem',
            fontWeight: 600,
            cursor: 'pointer',
            border: 'none',
            color: '#fff',
            background: 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)',
            boxShadow: '0 4px 12px rgba(196, 30, 58, 0.3)',
            transition: 'all 0.2s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'translateY(-2px)';
            e.currentTarget.style.boxShadow = '0 6px 16px rgba(196, 30, 58, 0.4)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'translateY(0)';
            e.currentTarget.style.boxShadow = '0 4px 12px rgba(196, 30, 58, 0.3)';
          }}
        >
          <span>📊</span>
          导出全站培训记录
        </button>
      </Box>

      {/* 概览卡片 */}
      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <OverviewCard
            title="总用户数"
            value={processedData.overview.totalUsers}
            subtext={`+${processedData.overview.monthNewUsers} 本月新增`}
            icon={<People />}
            color={THEME.primary}
            bgGradient={`linear-gradient(135deg, ${THEME.primaryLight} 0%, #BFDBFE 100%)`}
            delay={0}
            showTrend={true}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <OverviewCard
            title="今日活跃用户"
            value={processedData.overview.todayActive}
            subtext={`本周 ${processedData.overview.weekActive} 人活跃`}
            icon={<TrendingUp />}
            color={THEME.success}
            bgGradient={`linear-gradient(135deg, ${THEME.successLight} 0%, #A7F3D0 100%)`}
            delay={100}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <OverviewCard
            title="本周学习时长"
            value={processedData.overview.weekDurationMinutes}
            subtext={`今日 ${processedData.overview.todayDurationMinutes} 分钟`}
            icon={<Timer />}
            color={THEME.warning}
            bgGradient={`linear-gradient(135deg, ${THEME.warningLight} 0%, #FDE68A 100%)`}
            delay={200}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <OverviewCard
            title="课程总数"
            value={processedData.overview.totalCourses}
            subtext={`考试 ${processedData.overview.totalExams} 场`}
            icon={<School />}
            color={THEME.purple}
            bgGradient={`linear-gradient(135deg, ${THEME.purpleLight} 0%, #DDD6FE 100%)`}
            delay={300}
            useMonoFont={true}
          />
        </Grid>
      </Grid>

      {/* 图表区域 - 调整为 8/4 黄金比例布局 */}
      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        {/* 活跃趋势图占据更宽视野，舒缓折线视觉 */}
        <Grid size={{ xs: 12, lg: 8 }}>
          <Paper
            sx={{
              borderRadius: '12px',
              boxShadow: '0 1px 3px rgba(0, 0, 0, 0.08)',
              border: `1px solid ${THEME.border}`,
              background: THEME.surface,
              p: 3,
              height: '100%',
            }}
          >
            <Typography
              variant="h6"
              sx={{
                fontWeight: 600,
                color: THEME.text.primary,
                mb: 2.5,
                fontSize: '1rem',
              }}
            >
              用户活跃趋势（最近30天）
            </Typography>
            {userTrendState.loading ? (
              <Box display="flex" justifyContent="center" alignItems="center" height={280}>
                <CircularProgress size={32} sx={{ color: THEME.primary }} />
              </Box>
            ) : userTrendState.error ? (
              <EmptyState type="default" message="趋势数据加载失败" />
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart data={userTrendState.data || []} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="activeUsersGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={THEME.primary} stopOpacity={0.2} />
                      <stop offset="95%" stopColor={THEME.primary} stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="newUsersGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={THEME.success} stopOpacity={0.2} />
                      <stop offset="95%" stopColor={THEME.success} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke={THEME.border} strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(value) => value.slice(5)}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: THEME.text.muted, fontSize: 12 }}
                    tickMargin={12}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: THEME.text.muted, fontSize: 12 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: THEME.surface,
                      border: `1px solid ${THEME.border}`,
                      borderRadius: '8px',
                      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
                      padding: '10px 14px',
                    }}
                    labelStyle={{ color: THEME.text.primary, fontWeight: 600, marginBottom: 6, fontSize: '0.8125rem' }}
                    itemStyle={{ fontSize: '0.8125rem' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="activeUsers"
                    stroke={THEME.primary}
                    strokeWidth={2.5}
                    fill="url(#activeUsersGradient)"
                    name="活跃用户"
                    tension={0.4}
                  />
                  <Area
                    type="monotone"
                    dataKey="newUsers"
                    stroke={THEME.success}
                    strokeWidth={2.5}
                    fill="url(#newUsersGradient)"
                    name="新用户"
                    tension={0.4}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </Paper>
        </Grid>

        {/* 部门平均分作为辅助数据列在右侧 */}
        <Grid size={{ xs: 12, lg: 4 }}>
          <Paper
            sx={{
              borderRadius: '12px',
              boxShadow: '0 1px 3px rgba(0, 0, 0, 0.08)',
              border: `1px solid ${THEME.border}`,
              background: THEME.surface,
              p: 3,
              height: '100%',
            }}
          >
            <Typography
              variant="h6"
              sx={{
                fontWeight: 600,
                color: THEME.text.primary,
                mb: 2.5,
                fontSize: '1rem',
              }}
            >
              部门考试平均分
            </Typography>
            {deptExamState.loading ? (
              <Box display="flex" justifyContent="center" alignItems="center" height={280}>
                <CircularProgress size={32} sx={{ color: THEME.primary }} />
              </Box>
            ) : deptExamState.error ? (
              <EmptyState type="exam" message="考试数据加载失败" />
            ) : (deptExamState.data || []).length > 0 ? (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={(deptExamState.data || []).slice(0, 5)} layout="vertical" margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="barGradient" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor={THEME.primary} />
                      <stop offset="100%" stopColor="#60A5FA" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke={THEME.border} strokeDasharray="3 3" horizontal={true} vertical={false} />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: THEME.text.muted, fontSize: 12 }}
                  />
                  <YAxis
                    dataKey="department"
                    type="category"
                    width={80}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: THEME.text.secondary, fontSize: 12, fontWeight: 500 }}
                  />
                  <Tooltip
                    cursor={{ fill: THEME.background, radius: 4 }}
                    contentStyle={{
                      backgroundColor: THEME.surface,
                      border: `1px solid ${THEME.border}`,
                      borderRadius: '8px',
                      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
                      padding: '10px 14px',
                    }}
                    itemStyle={{ fontSize: '0.8125rem' }}
                  />
                  <Bar
                    dataKey="avgScore"
                    fill="url(#barGradient)"
                    name="平均分"
                    radius={[0, 6, 6, 0]}
                    barSize={24}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState type="exam" />
            )}
          </Paper>
        </Grid>
      </Grid>

      {/* 排行榜区域 */}
      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, md: 4 }}>
          <Paper
            sx={{
              borderRadius: '12px',
              boxShadow: '0 1px 3px rgba(0, 0, 0, 0.08)',
              border: `1px solid ${THEME.border}`,
              background: THEME.surface,
              p: 2.5,
              height: '100%',
            }}
          >
            <Box sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1.5,
              mb: 2,
              pb: 2,
              borderBottom: `1px solid ${THEME.border}`
            }}>
              <EmojiEvents sx={{ color: THEME.warning, fontSize: 20 }} />
              <Typography
                variant="h6"
                sx={{
                  fontWeight: 600,
                  color: THEME.text.primary,
                  fontSize: '0.9375rem',
                }}
              >
                积分排行榜
              </Typography>
            </Box>
            {pointsLeaderboardState.loading ? (
              <Box display="flex" justifyContent="center" alignItems="center" py={4}>
                <CircularProgress size={28} sx={{ color: THEME.primary }} />
              </Box>
            ) : pointsLeaderboardState.error ? (
              <EmptyState type="default" message="排行榜加载失败" />
            ) : (
              <List sx={{ p: 0 }}>
                {(pointsLeaderboardState.data || []).slice(0, 5).map((item, index) => (
                  <LeaderboardItem
                    key={item.userId}
                    item={item}
                    index={index}
                    valueKey="points"
                    valueLabel="积分"
                    delay={index * 80}
                  />
                ))}
                {Array.from({ length: Math.max(0, 5 - (pointsLeaderboardState.data || []).length) }).map((_, index) => (
                  <EmptyRankPlaceholder
                    key={`empty-${index}`}
                    rank={(pointsLeaderboardState.data || []).length + index + 1}
                    delay={((pointsLeaderboardState.data || []).length + index) * 80}
                  />
                ))}
              </List>
            )}
          </Paper>
        </Grid>

        <Grid size={{ xs: 12, md: 4 }}>
          <Paper
            sx={{
              borderRadius: '12px',
              boxShadow: '0 1px 3px rgba(0, 0, 0, 0.08)',
              border: `1px solid ${THEME.border}`,
              background: THEME.surface,
              p: 2.5,
              height: '100%',
            }}
          >
            <Box sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1.5,
              mb: 2,
              pb: 2,
              borderBottom: `1px solid ${THEME.border}`
            }}>
              <School sx={{ color: THEME.success, fontSize: 20 }} />
              <Typography
                variant="h6"
                sx={{
                  fontWeight: 600,
                  color: THEME.text.primary,
                  fontSize: '0.9375rem',
                }}
              >
                学习时长排行榜
              </Typography>
            </Box>
            {learningLeaderboardState.loading ? (
              <Box display="flex" justifyContent="center" alignItems="center" py={4}>
                <CircularProgress size={28} sx={{ color: THEME.primary }} />
              </Box>
            ) : learningLeaderboardState.error ? (
              <EmptyState type="learning" message="排行榜加载失败" />
            ) : (
              <List sx={{ p: 0 }}>
                {processedData.learningLeaderboard.slice(0, 5).map((item, index) => (
                  <LeaderboardItem
                    key={item.userId}
                    item={{ ...item, points: item.displayValue }}
                    index={index}
                    valueKey="points"
                    valueLabel="分钟"
                    delay={index * 80 + 160}
                  />
                ))}
                {Array.from({ length: Math.max(0, 5 - processedData.learningLeaderboard.length) }).map((_, index) => (
                  <EmptyRankPlaceholder
                    key={`empty-${index}`}
                    rank={processedData.learningLeaderboard.length + index + 1}
                    delay={(processedData.learningLeaderboard.length + index) * 80 + 160}
                  />
                ))}
              </List>
            )}
          </Paper>
        </Grid>

        <Grid size={{ xs: 12, md: 4 }}>
          <Paper
            sx={{
              borderRadius: '12px',
              boxShadow: '0 1px 3px rgba(0, 0, 0, 0.08)',
              border: `1px solid ${THEME.border}`,
              background: THEME.surface,
              p: 2.5,
              height: '100%',
            }}
          >
            <Box sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1.5,
              mb: 2,
              pb: 2,
              borderBottom: `1px solid ${THEME.border}`
            }}>
              <Assessment sx={{ color: THEME.primary, fontSize: 20 }} />
              <Typography
                variant="h6"
                sx={{
                  fontWeight: 600,
                  color: THEME.text.primary,
                  fontSize: '0.9375rem',
                }}
              >
                热门课程TOP5
              </Typography>
            </Box>
            {topCoursesState.loading ? (
              <Box display="flex" justifyContent="center" alignItems="center" py={4}>
                <CircularProgress size={28} sx={{ color: THEME.primary }} />
              </Box>
            ) : topCoursesState.error ? (
              <EmptyState type="learning" message="课程数据加载失败" />
            ) : (
              <List sx={{ p: 0 }}>
                {processedData.topCourses.slice(0, 5).map((course, index) => (
                  <LeaderboardItem
                    key={course.courseId}
                    item={{
                      userName: course.courseName,
                      department: `${course.learnerCount} 人学习`,
                      points: course.displayValue,
                      courseId: course.courseId,
                    }}
                    index={index}
                    valueKey="points"
                    valueLabel="分钟"
                    delay={index * 80 + 320}
                    variant="course"
                  />
                ))}
                {Array.from({ length: Math.max(0, 5 - processedData.topCourses.length) }).map((_, index) => (
                  <EmptyRankPlaceholder
                    key={`empty-${index}`}
                    rank={processedData.topCourses.length + index + 1}
                    delay={(processedData.topCourses.length + index) * 80 + 320}
                  />
                ))}
              </List>
            )}
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
};

export default SiteDataDashboard;
