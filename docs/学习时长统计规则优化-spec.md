# 学习时长统计规则优化 Spec

## 1. 背景与问题

当前系统中，学员在学习过程中产生的每一次会话（`course_sessions` 表）都会被计入个人学习时长和全站学习统计，无论该课程是否已被学员完成。

这导致个人中心的「总学习时长」和「近期学习趋势」无法准确反映学员的**有效学习成果**——学员可能只打开了课程但未学完，其学习时长仍被统计。

此外，个人中心前端存在一个展示 Bug：后端返回的 `totalLearningMinutes` 被前端当作小时再乘以 60，导致数值被放大 60 倍。

## 2. 需求目标

1. **学习时长只统计已完成课程**：只有学员标记为「已完成」的课程，其下的学习会话时长才计入统计。
2. **全站统计与个人中心保持一致**：数据仪表盘中的学习时长相关指标同步应用新规则。
3. **修复前端展示 Bug**：总学习时长正确按分钟展示。

## 3. 方案设计

### 3.1 完成状态判定标准

系统中课程完成状态同时存在于两张表：

- `user_course_records.is_finished`
- `course_progress.status = 'completed'`

本方案统一使用 **`user_course_records.is_finished = true`** 作为「课程已完成」的判定标准，原因：

- `user_course_records` 表的设计语义直接对应「用户是否完成某课程」。
- 该表与 `course_sessions` 通过 `user_id + course_id` 关联，关系清晰，便于 SQL 联表查询。

### 3.2 核心查询规则变化

**旧规则**：

```sql
SELECT SUM(duration) FROM course_sessions WHERE user_id = ?
```

**新规则**：

```sql
SELECT SUM(cs.duration)
FROM course_sessions cs
JOIN user_course_records ucr
  ON cs.user_id = ucr.user_id AND cs.course_id = ucr.course_id
WHERE cs.user_id = ?
  AND ucr.is_finished = true
```

趋势统计同理，在按日期分组求和时增加上述关联与过滤条件。

### 3.3 影响范围

| 模块 | 文件/接口 | 影响点 |
|------|----------|--------|
| 个人中心-总学习时长 | `backend/src/controllers/UserController.ts::getUserStats` | 只统计已完成课程的 `CourseSession.duration` |
| 个人中心-近期学习趋势 | `backend/src/controllers/UserController.ts::getLearningTrend` | 按日期分组时只统计已完成课程的时长 |
| 个人中心-前端展示 | `pages/PersonalCenter.tsx` | 修复 `totalLearningHours * 60` Bug，直接使用后端返回的分钟数 |
| 全站仪表盘-概览 | `backend/src/services/SiteDataDashboardService.ts::getDashboardOverview` | `todayDuration` / `weekDuration` 只统计已完成课程 |
| 全站仪表盘-学习趋势 | `backend/src/services/SiteDataDashboardService.ts::getLearningTrend` | 按日期分组时只统计已完成课程 |
| 全站仪表盘-学习排行榜 | `backend/src/services/SiteDataDashboardService.ts::getLearningDurationLeaderboard` | 用户总时长只统计已完成课程 |
| 全站仪表盘-热门课程 | `backend/src/services/SiteDataDashboardService.ts::getTopCourses` | 课程总时长只统计已完成该课程的学员的会话 |
| 全站仪表盘-部门学习统计 | `backend/src/services/SiteDataDashboardService.ts::getDepartmentLearningStats` | 部门总时长只统计已完成课程 |
| 全站仪表盘-用户学习时长查询 | `backend/src/services/SiteDataDashboardService.ts::searchUserLearningDuration` / `getAllUserLearningDuration` | 用户/课程汇总时长只统计已完成课程 |

### 3.4 不清理历史数据

本次调整为**查询层过滤**，不删除或修改 `course_sessions` 中的历史记录。未完成的课程一旦后续被学员完成，其历史学习时长将自动被纳入统计。

## 4. 具体改动细节

### 4.1 `UserController.ts`

#### `getUserStats`

- 将 `CourseSession.sum('duration', { where: { userId, duration: { [Op.gte]: 0 } } })` 改为通过 `UserCourseRecord` 关联查询，只统计 `is_finished = true` 的课程。
- 返回字段保持 `totalLearningMinutes` 不变。

#### `getLearningTrend`

- 在 `CourseSession.findAll` 中增加 `include: [{ model: UserCourseRecord, as: 'courseRecord', where: { is_finished: true }, attributes: [] }]`。
- 或改用子查询方式：`WHERE course_id IN (SELECT course_id FROM user_course_records WHERE user_id = ? AND is_finished = true)`。

考虑到 `CourseSession` 与 `UserCourseRecord` 已建立模型关联（通过 `user_id` / `course_id`），优先使用 Sequelize `include` + `required: true` 实现内连接过滤。

### 4.2 `SiteDataDashboardService.ts`

以下方法均需增加 `user_course_records.is_finished = true` 的过滤条件：

- `getDashboardOverview`：今日/本周学习时长
- `getLearningTrend`：全站学习趋势
- `getLearningDurationLeaderboard`：学习时长排行榜
- `getTopCourses`：热门课程排行
- `getDepartmentLearningStats`：部门学习统计
- `searchUserLearningDuration`：用户学习时长搜索
- `getAllUserLearningDuration`：全部用户学习时长

实现方式统一为：在查询 `CourseSession` 时通过 `include` 关联 `UserCourseRecord`，并限定 `is_finished = true`。

### 4.3 `PersonalCenter.tsx`

第 944 行：

```tsx
<div className="text-4xl font-bold mb-1">{(userStats?.totalLearningHours || 0) * 60}</div>
```

改为：

```tsx
<div className="text-4xl font-bold mb-1">{userStats?.totalLearningMinutes || 0}</div>
```

确保后端返回的分钟数直接展示，不再乘以 60。

## 5. 兼容性说明

- **API 返回结构不变**：`getUserStats` 和 `getLearningTrend` 的响应字段与格式保持原样，仅数值逻辑变化。
- **数据库无迁移脚本**：不新增字段、不删除数据，仅调整查询条件。
- **前端类型定义不变**：`UserStats` 中已有 `totalLearningMinutes` 字段，无需修改类型。

## 6. 测试要点

1. 准备一个学员，有课程 A（已完成）和课程 B（未完成）的学习会话。
2. 验证个人中心总学习时长 = 课程 A 会话时长之和，不包含课程 B。
3. 验证近期学习趋势中，未完成课程的会话日期不贡献时长。
4. 验证全站仪表盘中的本周学习时长、学习排行榜、热门课程等同理。
5. 验证当学员将课程 B 标记为完成后，其历史时长自动被纳入统计。
6. 验证个人中心「总学习时长」数字与后端返回的 `totalLearningMinutes` 完全一致（不再 ×60）。
