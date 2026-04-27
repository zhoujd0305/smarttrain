import React, { useState, useCallback, useEffect } from 'react';
import {
  Box,
  Paper,
  Typography,
  TextField,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Alert,
  Snackbar,
  InputAdornment,
  Checkbox,
  Toolbar,
  Card,
  CardContent,
  Grid,
  CircularProgress,
  Avatar,
} from '@mui/material';
import {
  Search,
  Delete,
  School,
  Timer,
  MenuBook,
  Warning,
} from '@mui/icons-material';
import { useAuth } from '../context/AuthContext';

// 统一配色方案 - 与 SiteDataDashboard 保持一致
const THEME = {
  primary: '#2563EB',
  primaryLight: '#DBEAFE',
  primaryGradient: 'linear-gradient(135deg, #3B82F6 0%, #2563EB 100%)',
  secondary: '#64748B',
  success: '#10B981',
  successLight: '#D1FAE5',
  warning: '#F59E0B',
  warningLight: '#FEF3C7',
  danger: '#EF4444',
  dangerLight: '#FEE2E2',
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
};

// 数据类型定义
interface User {
  id: string;
  name: string;
  email: string;
  department: string;
  role: string;
  status: string;
  totalDuration: number;
  sessionCount: number;
  courseCount: number;
}

interface CourseLearningData {
  rank: number;
  courseId: string;
  courseName: string;
  author: string;
  totalDuration: number;
  sessionCount: number;
  learnerCount: number;
  lastStudyTime: string | null;
}

interface TotalStats {
  totalDuration: number;
  totalSessions: number;
  totalCourses: number;
}

interface SearchResult {
  users: User[];
  courseList: CourseLearningData[];
  totalStats: TotalStats;
}

// 格式化时长显示
const formatDuration = (seconds: number): string => {
  if (!seconds || seconds === 0) return '0分钟';

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours}小时`);
  if (minutes > 0) parts.push(`${minutes}分钟`);
  if (secs > 0 && hours === 0) parts.push(`${secs}秒`);

  return parts.join('') || '0分钟';
};

// 格式化日期显示
const formatDate = (dateStr: string | null): string => {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const UserLearningDurationManager: React.FC = () => {
  const { token } = useAuth();

  // 初始加载状态
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [initialError, setInitialError] = useState<string | null>(null);

  // 搜索状态
  const [searchKeyword, setSearchKeyword] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  // 用户列表表格状态
  const [userPage, setUserPage] = useState(0);
  const [userRowsPerPage, setUserRowsPerPage] = useState(5);
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [selectAll, setSelectAll] = useState(false);

  // 课程列表表格状态
  const [coursePage, setCoursePage] = useState(0);
  const [courseRowsPerPage, setCourseRowsPerPage] = useState(10);

  // 清空数据对话框状态
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const [verifyPassword, setVerifyPassword] = useState('');
  const [isClearing, setIsClearing] = useState(false);
  const [clearError, setClearError] = useState<string | null>(null);

  // 消息提示状态
  const [snackbar, setSnackbar] = useState<{
    open: boolean;
    message: string;
    severity: 'success' | 'error' | 'warning' | 'info';
  }>({
    open: false,
    message: '',
    severity: 'info',
  });

  // 初始加载所有用户学习时长数据
  const loadAllUserLearningDuration = useCallback(async () => {
    setIsInitialLoading(true);
    setInitialError(null);

    try {
      const response = await fetch(
        '/api/site-data-dashboard/user-learning-duration/all',
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await response.json();

      if (data.success) {
        setSearchResult(data.data);
      } else {
        setInitialError(data.message || '加载数据失败');
      }
    } catch (err: any) {
      setInitialError(err.message || '加载数据失败');
    } finally {
      setIsInitialLoading(false);
    }
  }, [token]);

  // 组件挂载时加载所有数据
  useEffect(() => {
    loadAllUserLearningDuration();
  }, [loadAllUserLearningDuration]);

  // 搜索用户学习时长数据
  const handleSearch = useCallback(async () => {
    if (!searchKeyword.trim()) {
      // 如果搜索关键词为空，重新加载所有数据
      loadAllUserLearningDuration();
      return;
    }

    setIsSearching(true);
    setSearchError(null);
    setSelectedUsers([]);
    setSelectAll(false);

    try {
      const response = await fetch(
        `/api/site-data-dashboard/user-learning-duration/search?keyword=${encodeURIComponent(searchKeyword)}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await response.json();

      if (data.success) {
        setSearchResult(data.data);
        if (data.data.users.length === 0) {
          setSnackbar({
            open: true,
            message: '未找到匹配的用户',
            severity: 'warning',
          });
        }
      } else {
        setSearchError(data.message || '搜索失败');
      }
    } catch (err: any) {
      setSearchError(err.message || '搜索失败');
    } finally {
      setIsSearching(false);
    }
  }, [searchKeyword, token, loadAllUserLearningDuration]);

  // 清空用户学习时长数据
  const handleClearData = async () => {
    if (selectedUsers.length === 0) {
      setClearError('请选择要清空数据的用户');
      return;
    }

    if (!verifyPassword) {
      setClearError('请输入二级验证密码');
      return;
    }

    setIsClearing(true);
    setClearError(null);

    try {
      const response = await fetch('/api/site-data-dashboard/user-learning-duration/clear', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          userIds: selectedUsers,
          verifyPassword,
        }),
      });
      const data = await response.json();

      if (data.success) {
        setSnackbar({
          open: true,
          message: data.message,
          severity: 'success',
        });
        setClearDialogOpen(false);
        setVerifyPassword('');
        setSelectedUsers([]);
        setSelectAll(false);
        // 刷新搜索结果
        handleSearch();
      } else {
        setClearError(data.message || '清空失败');
      }
    } catch (err: any) {
      setClearError(err.message || '清空失败');
    } finally {
      setIsClearing(false);
    }
  };

  // 处理选择用户
  const handleSelectUser = (userId: string) => {
    setSelectedUsers((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  // 处理全选
  const handleSelectAll = () => {
    if (selectAll) {
      setSelectedUsers([]);
    } else {
      setSelectedUsers(searchResult?.users.map((u) => u.id) || []);
    }
    setSelectAll(!selectAll);
  };

  // 处理用户列表分页
  const handleUserChangePage = (_: unknown, newPage: number) => {
    setUserPage(newPage);
  };

  const handleUserChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
    setUserRowsPerPage(parseInt(event.target.value, 10));
    setUserPage(0);
  };

  // 处理课程列表分页
  const handleCourseChangePage = (_: unknown, newPage: number) => {
    setCoursePage(newPage);
  };

  const handleCourseChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
    setCourseRowsPerPage(parseInt(event.target.value, 10));
    setCoursePage(0);
  };

  // 获取当前页用户数据
  const getCurrentPageUsers = () => {
    if (!searchResult) return [];
    return searchResult.users.slice(userPage * userRowsPerPage, userPage * userRowsPerPage + userRowsPerPage);
  };

  // 获取当前页课程数据
  const getCurrentPageCourses = () => {
    if (!searchResult) return [];
    return searchResult.courseList.slice(coursePage * courseRowsPerPage, coursePage * courseRowsPerPage + courseRowsPerPage);
  };

  // 按回车键搜索
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSearch();
    }
  };

  return (
    <Box sx={{ width: '100%' }}>
      {/* 搜索区域 - 优化UI */}
      <Box
        sx={{
          p: 2,
          mb: 2,
          display: 'flex',
          flexDirection: 'column',
          gap: 1.5,
        }}
      >
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
          <TextField
            size="small"
            placeholder="请输入用户邮箱或姓名进行搜索"
            value={searchKeyword}
            onChange={(e) => setSearchKeyword(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isSearching}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <Search sx={{ color: THEME.text.muted, fontSize: 20 }} />
                </InputAdornment>
              ),
            }}
            sx={{
              width: 400,
              '& .MuiOutlinedInput-root': {
                borderRadius: '8px',
                backgroundColor: THEME.background,
              },
            }}
          />
          <Button
            variant="contained"
            size="small"
            onClick={handleSearch}
            disabled={isSearching || !searchKeyword.trim()}
            startIcon={isSearching ? <CircularProgress size={14} sx={{ color: '#fff' }} /> : <Search />}
            sx={{
              borderRadius: '8px',
              px: 2.5,
              py: 1,
              background: THEME.primary,
              textTransform: 'none',
              fontWeight: 500,
              minWidth: '90px',
              height: 40,
              boxShadow: 'none',
              '&:hover': {
                boxShadow: 'none',
                background: '#1D4ED8',
              },
            }}
          >
            {isSearching ? '搜索中' : '搜索'}
          </Button>
        </Box>
        {searchError && (
          <Alert severity="error" sx={{ mt: 1 }}>
            {searchError}
          </Alert>
        )}
      </Box>

      {/* 统计卡片 */}
      {searchResult && searchResult.users.length > 0 && (
        <Grid container spacing={2} sx={{ mb: 2, px: 2 }}>
          <Grid size={{ xs: 12, md: 4 }}>
            <Card
              sx={{
                borderRadius: '10px',
                boxShadow: 'none',
                border: `1px solid ${THEME.border}`,
                background: THEME.surface,
              }}
            >
              <CardContent sx={{ p: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
                  <Box
                    sx={{
                      width: 44,
                      height: 44,
                      borderRadius: '10px',
                      background: THEME.primaryGradient,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Timer sx={{ color: '#FFF', fontSize: 22 }} />
                  </Box>
                  <Box>
                    <Typography
                      variant="body2"
                      sx={{ color: THEME.text.secondary, fontSize: '0.8125rem' }}
                    >
                      总学习时长
                    </Typography>
                    <Typography
                      variant="h6"
                      sx={{
                        fontWeight: 600,
                        color: THEME.text.primary,
                        fontSize: '1.25rem',
                      }}
                    >
                      {formatDuration(searchResult.totalStats.totalDuration)}
                    </Typography>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <Card
              sx={{
                borderRadius: '10px',
                boxShadow: 'none',
                border: `1px solid ${THEME.border}`,
                background: THEME.surface,
              }}
            >
              <CardContent sx={{ p: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
                  <Box
                    sx={{
                      width: 44,
                      height: 44,
                      borderRadius: '10px',
                      background: `linear-gradient(135deg, ${THEME.success} 0%, #059669 100%)`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <School sx={{ color: '#FFF', fontSize: 22 }} />
                  </Box>
                  <Box>
                    <Typography
                      variant="body2"
                      sx={{ color: THEME.text.secondary, fontSize: '0.8125rem' }}
                    >
                      总学习次数
                    </Typography>
                    <Typography
                      variant="h6"
                      sx={{
                        fontWeight: 600,
                        color: THEME.text.primary,
                        fontSize: '1.25rem',
                      }}
                    >
                      {searchResult.totalStats.totalSessions} 次
                    </Typography>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <Card
              sx={{
                borderRadius: '10px',
                boxShadow: 'none',
                border: `1px solid ${THEME.border}`,
                background: THEME.surface,
              }}
            >
              <CardContent sx={{ p: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
                  <Box
                    sx={{
                      width: 44,
                      height: 44,
                      borderRadius: '10px',
                      background: `linear-gradient(135deg, ${THEME.purple} 0%, #7C3AED 100%)`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <MenuBook sx={{ color: '#FFF', fontSize: 22 }} />
                  </Box>
                  <Box>
                    <Typography
                      variant="body2"
                      sx={{ color: THEME.text.secondary, fontSize: '0.8125rem' }}
                    >
                      学习课程数
                    </Typography>
                    <Typography
                      variant="h6"
                      sx={{
                        fontWeight: 600,
                        color: THEME.text.primary,
                        fontSize: '1.25rem',
                      }}
                    >
                      {searchResult.totalStats.totalCourses} 门
                    </Typography>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* 初始加载中 */}
      {isInitialLoading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', py: 8 }}>
          <CircularProgress size={32} />
          <Typography sx={{ ml: 2, color: THEME.text.secondary }}>
            加载中...
          </Typography>
        </Box>
      )}

      {/* 初始加载错误提示 */}
      {initialError && (
        <Alert severity="error" sx={{ mx: 2, mb: 2 }}>
          {initialError}
        </Alert>
      )}

      {/* 无数据提示 */}
      {!isInitialLoading && searchResult && searchResult.users.length === 0 && (
        <Box sx={{ textAlign: 'center', py: 8 }}>
          <Typography sx={{ color: THEME.text.secondary }}>
            暂无用户学习时长数据
          </Typography>
        </Box>
      )}

      {/* 搜索结果 - 同时显示用户列表和课程视图 */}
      {!isInitialLoading && searchResult && searchResult.users.length > 0 && (
        <>
          {/* 用户列表 */}
          <Paper
            sx={{
              borderRadius: '10px',
              boxShadow: 'none',
              border: `1px solid ${THEME.border}`,
              overflow: 'hidden',
              mb: 2,
            }}
          >
            {/* 工具栏 */}
            <Toolbar
              sx={{
                borderBottom: `1px solid ${THEME.border}`,
                px: 2,
                py: 1.5,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                minHeight: '56px',
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                <Typography
                  variant="h6"
                  sx={{
                    fontWeight: 600,
                    color: THEME.text.primary,
                    fontSize: '0.9375rem',
                  }}
                >
                  {searchKeyword.trim() ? '搜索结果' : '全部用户'}
                </Typography>
                <Chip
                  label={`共 ${searchResult.users.length} 人`}
                  size="small"
                  sx={{
                    backgroundColor: THEME.background,
                    color: THEME.text.secondary,
                    fontWeight: 500,
                    fontSize: '0.75rem',
                  }}
                />
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                {selectedUsers.length > 0 && (
                  <Button
                    variant="outlined"
                    color="error"
                    size="small"
                    startIcon={<Delete />}
                    onClick={() => setClearDialogOpen(true)}
                    sx={{
                      borderRadius: '8px',
                      textTransform: 'none',
                      fontWeight: 500,
                    }}
                  >
                    清空选中 ({selectedUsers.length})
                  </Button>
                )}
              </Box>
            </Toolbar>

            {/* 用户列表表格 */}
            <TableContainer sx={{ maxHeight: 400 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow sx={{ backgroundColor: THEME.background }}>
                    <TableCell padding="checkbox">
                      <Checkbox
                        checked={selectAll}
                        onChange={handleSelectAll}
                        indeterminate={
                          selectedUsers.length > 0 &&
                          selectedUsers.length < searchResult.users.length
                        }
                      />
                    </TableCell>
                    <TableCell>用户信息</TableCell>
                    <TableCell>部门</TableCell>
                    <TableCell>角色</TableCell>
                    <TableCell align="right">总学习时长</TableCell>
                    <TableCell align="right">学习次数</TableCell>
                    <TableCell align="right">学习课程</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {getCurrentPageUsers().map((user: User) => (
                    <TableRow
                      key={user.id}
                      hover
                      selected={selectedUsers.includes(user.id)}
                    >
                      <TableCell padding="checkbox">
                        <Checkbox
                          checked={selectedUsers.includes(user.id)}
                          onChange={() => handleSelectUser(user.id)}
                        />
                      </TableCell>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                          <Avatar
                            sx={{
                              width: 32,
                              height: 32,
                              background: THEME.primaryGradient,
                              fontSize: '0.875rem',
                            }}
                          >
                            {user.name.charAt(0)}
                          </Avatar>
                          <Box>
                            <Typography
                              variant="body2"
                              sx={{ fontWeight: 500, color: THEME.text.primary }}
                            >
                              {user.name}
                            </Typography>
                            <Typography
                              variant="caption"
                              sx={{ color: THEME.text.muted }}
                            >
                              {user.email}
                            </Typography>
                          </Box>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={user.department}
                          size="small"
                          variant="outlined"
                          sx={{ fontSize: '0.75rem' }}
                        />
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={user.role}
                          size="small"
                          color={user.role === 'ADMIN' ? 'primary' : 'default'}
                          sx={{ fontSize: '0.75rem' }}
                        />
                      </TableCell>
                      <TableCell align="right">
                        <Typography
                          variant="body2"
                          sx={{ fontWeight: 600, color: THEME.primary }}
                        >
                          {formatDuration(user.totalDuration)}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">{user.sessionCount} 次</TableCell>
                      <TableCell align="right">{user.courseCount} 门</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>

            {/* 用户列表分页 */}
            <TablePagination
              component="div"
              count={searchResult.users.length}
              page={userPage}
              onPageChange={handleUserChangePage}
              rowsPerPage={userRowsPerPage}
              onRowsPerPageChange={handleUserChangeRowsPerPage}
              rowsPerPageOptions={[5, 10, 25]}
              labelRowsPerPage="每页行数:"
              labelDisplayedRows={({ from, to, count }) =>
                `${from}-${to} / 共 ${count} 条`
              }
            />
          </Paper>

          {/* 课程学习时长视图 */}
          <Paper
            sx={{
              borderRadius: '10px',
              boxShadow: 'none',
              border: `1px solid ${THEME.border}`,
              overflow: 'hidden',
            }}
          >
            {/* 工具栏 */}
            <Toolbar
              sx={{
                borderBottom: `1px solid ${THEME.border}`,
                px: 2,
                py: 1.5,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                minHeight: '56px',
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                <Typography
                  variant="h6"
                  sx={{
                    fontWeight: 600,
                    color: THEME.text.primary,
                    fontSize: '0.9375rem',
                  }}
                >
                  课程视图
                </Typography>
                <Chip
                  label="课程学习时长"
                  size="small"
                  sx={{
                    backgroundColor: THEME.background,
                    color: THEME.text.secondary,
                    fontWeight: 500,
                    fontSize: '0.75rem',
                  }}
                />
              </Box>
            </Toolbar>

            {/* 课程列表表格 */}
            <TableContainer sx={{ maxHeight: 400 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow sx={{ backgroundColor: THEME.background }}>
                    <TableCell>排名</TableCell>
                    <TableCell>课程名称</TableCell>
                    <TableCell>作者</TableCell>
                    <TableCell align="right">学习时长</TableCell>
                    <TableCell align="right">学习次数</TableCell>
                    <TableCell align="right">学习人数</TableCell>
                    <TableCell>最后学习时间</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {getCurrentPageCourses().map((course: CourseLearningData) => (
                    <TableRow key={course.courseId} hover>
                      <TableCell>
                        <Box
                          sx={{
                            width: 28,
                            height: 28,
                            borderRadius: '50%',
                            background:
                              course.rank <= 3
                                ? `linear-gradient(135deg, ${
                                    course.rank === 1
                                      ? '#FFD700'
                                      : course.rank === 2
                                      ? '#C0C0C0'
                                      : '#CD7F32'
                                  } 0%, ${
                                    course.rank === 1
                                      ? '#FFA500'
                                      : course.rank === 2
                                      ? '#9CA3AF'
                                      : '#B45309'
                                  } 100%)`
                                : '#F1F5F9',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Typography
                            sx={{
                              fontSize: '0.75rem',
                              fontWeight: course.rank <= 3 ? 700 : 600,
                              color: course.rank <= 3 ? '#FFF' : THEME.text.muted,
                            }}
                          >
                            {course.rank}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Typography
                          variant="body2"
                          sx={{ fontWeight: 500, color: THEME.text.primary }}
                        >
                          {course.courseName}
                        </Typography>
                      </TableCell>
                      <TableCell>{course.author}</TableCell>
                      <TableCell align="right">
                        <Typography
                          variant="body2"
                          sx={{ fontWeight: 600, color: THEME.primary }}
                        >
                          {formatDuration(course.totalDuration)}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">{course.sessionCount} 次</TableCell>
                      <TableCell align="right">{course.learnerCount} 人</TableCell>
                      <TableCell>{formatDate(course.lastStudyTime)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>

            {/* 课程列表分页 */}
            <TablePagination
              component="div"
              count={searchResult.courseList.length}
              page={coursePage}
              onPageChange={handleCourseChangePage}
              rowsPerPage={courseRowsPerPage}
              onRowsPerPageChange={handleCourseChangeRowsPerPage}
              rowsPerPageOptions={[5, 10, 25, 50]}
              labelRowsPerPage="每页行数:"
              labelDisplayedRows={({ from, to, count }) =>
                `${from}-${to} / 共 ${count} 条`
              }
            />
          </Paper>
        </>
      )}

      {/* 清空数据确认对话框 */}
      <Dialog
        open={clearDialogOpen}
        onClose={() => {
          if (!isClearing) {
            setClearDialogOpen(false);
            setVerifyPassword('');
            setClearError(null);
          }
        }}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            color: THEME.danger,
          }}
        >
          <Warning />
          确认清空学习时长数据
        </DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            您即将清空 <strong>{selectedUsers.length}</strong> 位用户的学习时长数据。
            此操作将删除所有学习记录，且<strong>无法恢复</strong>。
          </DialogContentText>
          <Alert severity="warning" sx={{ mb: 2 }}>
            请输入二级验证密码以确认此操作
          </Alert>
          <TextField
            fullWidth
            label="二级验证密码"
            type="password"
            value={verifyPassword}
            onChange={(e) => setVerifyPassword(e.target.value)}
            placeholder="请输入密码: Qiantan31@666"
            disabled={isClearing}
            error={!!clearError}
            helperText={clearError}
            sx={{
              '& .MuiOutlinedInput-root': {
                borderRadius: '10px',
              },
            }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            onClick={() => {
              setClearDialogOpen(false);
              setVerifyPassword('');
              setClearError(null);
            }}
            disabled={isClearing}
            sx={{ textTransform: 'none' }}
          >
            取消
          </Button>
          <Button
            onClick={handleClearData}
            variant="contained"
            color="error"
            disabled={isClearing || !verifyPassword}
            startIcon={isClearing ? <CircularProgress size={16} /> : <Delete />}
            sx={{
              borderRadius: '8px',
              textTransform: 'none',
              fontWeight: 500,
            }}
          >
            {isClearing ? '清空中...' : '确认清空'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* 消息提示 */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert
          severity={snackbar.severity}
          onClose={() => setSnackbar({ ...snackbar, open: false })}
          sx={{ width: '100%' }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default UserLearningDurationManager;
