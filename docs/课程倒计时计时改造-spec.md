# 课程学习计时方式改造 —— 技术规格文档

> 版本: v1.0  
> 日期: 2026-06-03  
> 状态: 待审批

---

## 1. 背景与目标

### 1.1 背景

当前系统采用**正计时**方式记录学习时长：用户点击"开始学习"后，系统持续累加学习时长，当总学习时长达到课程设定的"要求学习时长"时，课程状态变为"已完成"。

### 1.2 目标

将计时方式改造为**倒计时**模式，核心变化：

- 以课程"要求学习时长"为起点进行倒计时。
- 倒计时归零时，**自动**将学习状态标记为"已完成"。
- 引入 **24 小时学习窗口**：用户点击"开始学习"后，必须在 24 小时内使倒计时归零。
- 24 小时内允许多次中断，恢复时从上次暂停的**剩余时间**继续倒计时。
- 超过 24 小时未完成，本次学习作废，需重新从头开始。
- 在席检测（Presence Guard）功能当前未启用，本次改造将其相关代码注释掉（暂不物理删除）。

---

## 2. 术语定义

| 术语 | 定义 |
|---|---|
| **要求学习时长** | 管理员在课程管理中设置的 `Course.duration`，单位：分钟。作为倒计时起点。 |
| **学习窗口期** | 用户点击"开始学习"后的 24 小时时间段。以 `windowDeadlineAt` 标记截止时间。 |
| **剩余时长** | 当前倒计时还剩多少秒（初始值 = `Course.duration * 60`）。 |
| **活跃会话** | 一个 `CourseSession` 记录，代表一次学习尝试。`endTime` 为 null 表示未结束。 |
| **已冻结** | 超过 24 小时窗口期未完成的会话，状态变为 `expired`，不可续学。 |
| **自动完成** | 倒计时剩余时间归零时，系统自动调用完成逻辑，无需用户确认。 |

---

## 3. 需求详述

### 3.1 用户端 —— 学习流程

```
点击"开始学习"
  ↓
创建新的 CourseSession（倒计时会话）
  - remainingTime = Course.duration * 60（秒）
  - windowDeadlineAt = now + 24h
  - status = 'counting_down'
  ↓
进入学习页面，显示倒计时
  ↓
[24h 窗口内] 用户可多次暂停/继续
  - 暂停：停止倒计时，记录暂停时刻
  - 继续：从剩余时间继续倒计时
  ↓
倒计时归零 → 自动标记完成
  - 调用 finishLearning（无需用户确认）
  - CourseProgress.status = 'completed'
  - CourseSession.status = 'completed'
  ↓
或
  ↓
超过 24h 未归零 → 会话过期
  - CourseSession.status = 'expired'
  - 用户再次点击"开始学习"时，创建新的 CourseSession（从头开始）
```

### 3.2 用户端 —— 状态转换

| 当前状态 | 触发条件 | 下一状态 |
|---|---|---|
| 未开始 | 点击"开始学习" | 倒计时进行中 |
| 倒计时进行中 | 用户点击暂停 / 离开页面 | 倒计时暂停 |
| 倒计时暂停 | 用户点击继续 / 回到页面 | 倒计时进行中 |
| 倒计时进行中 | 剩余时间 = 0 | 已完成（自动） |
| 倒计时进行中 | 当前时间 > windowDeadlineAt | 已过期 |
| 倒计时暂停 | 当前时间 > windowDeadlineAt | 已过期 |

### 3.3 管理端 —— 课程详情查看

管理员在课程详情中查看学员学习进度时：

- **已完成**：显示"已完成" + 完成时间。
- **倒计时进行中**：显示"学习中" + 剩余时长 + 窗口期截止时间。
- **已过期**：显示"已过期，需重新开始"。
- 不再以"已学习时长 / 总时长"的百分比方式展示进度条。

### 3.4 已有数据迁移规则

对于已有学习记录的用户：
- 若 `CourseProgress.status === 'completed'`，保持不动。
- 若 `CourseProgress.status !== 'completed'`：
  - 将该用户的 `CourseProgress` 记录重置为初始状态（`progress: 0, status: 'in_progress'`）。
  - 将该用户该课程下所有未完成的 `CourseSession` 标记为 `expired`。
  - `UserCourseRecord` 和 `StudyTimeSegment` 表保留但不再写入新数据（待新方案稳定后再评估废弃）。
  - 用户再次进入课程时，视为首次学习。

---

## 4. 数据模型变更

### 4.1 CourseSession 表（新增/修改字段）

```typescript
interface CourseSession {
  id: UUID;                    // 不变
  courseId: UUID;              // 不变
  userId: UUID;                // 不变
  startTime: Date;             // 不变（本次学习窗口期的起始时间）
  endTime: Date | null;        // 不变（倒计时归零或过期时填充）

  // ===== 新增字段 =====
  /** 倒计时剩余秒数（每次暂停时更新） */
  remainingTime: INTEGER;      // NOT NULL, default: course.duration * 60

  /** 24h 窗口期截止时间 */
  windowDeadlineAt: DATE;      // NOT NULL

  /** 会话状态 */
  status: ENUM('counting_down', 'paused', 'completed', 'expired');
                                // 取代原 guardStatus 的语义

  /** 最后一次暂停的时间（用于计算恢复时的流逝时间） */
  pausedAt: DATE | null;

  // ===== 保留但不再写入新数据的字段 =====
  // duration: INTEGER;         // 旧正计时数据保留，倒计时模式下不再使用
  // effectiveDuration: INTEGER; // 同上
  // pauseDuration: INTEGER;     // 同上
  // watchDuration: INTEGER;     // 同上
  // guardStatus: ENUM;          // 在席检测注释掉，字段保留
  // cameraPermission: ENUM;     // 同上
  // anomalyCount: INTEGER;      // 同上
  // lastHeartbeatAt: DATE;      // 同上
  // nextPresenceCheckAt: DATE;  // 同上
}
```

### 4.2 CourseProgress 表（字段不变，语义调整）

```typescript
interface CourseProgress {
  id: UUID;
  courseId: UUID;
  userId: UUID;
  progress: FLOAT;             // 倒计时模式下：0 = 未开始/进行中, 100 = 已完成
  status: ENUM('in_progress', 'completed');
  lastMilestone: FLOAT;        // 保留，但倒计时模式下始终为 0 或 100
  completedAt: DATE | null;
}
```

> **说明**：`progress` 字段在倒计时模式下只有 0 或 100 两种值，不再表示"已学习百分比"。为兼容现有代码，保留该字段。

### 4.3 UserCourseRecord 表

**保留但不再写入新数据**。该表原有功能（断点续播、记录 `finished_duration`）在倒计时模式下不再需要。所有学习状态由 `CourseSession` + `CourseProgress` 承载。待新方案稳定运行后再评估是否废弃。

### 4.4 StudyTimeSegment 表

**保留但不再写入新数据**。该表原为在席检测的时间片段记账服务设计，在席检测相关代码已注释掉后不再使用。待验证无遗留依赖后再评估废弃。

### 4.5 数据库迁移 SQL（概要）

```sql
-- 1. 修改 CourseSession 表
ALTER TABLE course_sessions
  ADD COLUMN remaining_time INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN window_deadline_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW() + INTERVAL '24 hours',
  ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'counting_down',
  ADD COLUMN paused_at TIMESTAMP WITH TIME ZONE,
  -- 旧字段保留但不再使用（兼容历史数据）
  -- duration, effective_duration, pause_duration, watch_duration,
  -- guard_status, camera_permission, anomaly_count,
  -- last_heartbeat_at, next_presence_check_at;

-- 2. 重置未完成的学习记录（已有数据迁移）
UPDATE course_progress SET progress = 0, status = 'in_progress', completed_at = NULL WHERE status != 'completed';
UPDATE course_sessions SET status = 'expired', end_time = NOW() WHERE status IS NULL OR status NOT IN ('completed');
```

---

## 5. 前端改动详述

### 5.1 文件清单

| 文件 | 改动类型 | 说明 |
|---|---|---|
| `pages/CourseLearning.tsx` | 大幅修改 | 正计时改倒计时、自动完成、暂停/继续逻辑 |
| `services/apiService.ts` | 修改 | 新增/调整学习相关 API |
| `src/modules/study-guard/*` | 注释 | 注释掉在席检测相关代码，保留文件 |
| `pages/AdminCenter.tsx` | 修改 | 管理端学员进度展示适配 |

### 5.2 CourseLearning.tsx —— 核心计时逻辑

#### 5.2.1 状态管理变更

```typescript
// 移除
const [elapsedTime, setElapsedTime] = useState(0);          // 正计时秒数
const [sessionStartTime, setSessionStartTime] = useState<Date | null>(null);

// 新增
const [remainingTime, setRemainingTime] = useState(0);      // 倒计时剩余秒数
const [sessionStatus, setSessionStatus] = useState<'counting_down' | 'paused' | 'completed' | 'expired'>('counting_down');
const [windowDeadlineAt, setWindowDeadlineAt] = useState<Date | null>(null);
const [isPaused, setIsPaused] = useState(false);
```

#### 5.2.2 倒计时器

```typescript
useEffect(() => {
  let timer: ReturnType<typeof setInterval> | null = null;
  if (sessionStatus === 'counting_down' && remainingTime > 0) {
    timer = setInterval(() => {
      setRemainingTime((prev) => {
        if (prev <= 1) {
          // 倒计时归零 → 自动完成
          handleAutoComplete();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }
  return () => { if (timer) clearInterval(timer); };
}, [sessionStatus, remainingTime]);
```

#### 5.2.3 窗口期超时检查

```typescript
useEffect(() => {
  if (!windowDeadlineAt) return;
  const checkInterval = setInterval(() => {
    if (new Date() > windowDeadlineAt && sessionStatus !== 'completed') {
      setSessionStatus('expired');
      // 通知后端会话过期
      courseApi.expireSession(currentSessionId);
    }
  }, 5000); // 每 5 秒检查一次
  return () => clearInterval(checkInterval);
}, [windowDeadlineAt, sessionStatus]);
```

#### 5.2.4 开始学习

```typescript
const handleStartLearning = async () => {
  const result = await courseApi.startLearning(selectedCourse.id);
  // result.session 包含 remainingTime, windowDeadlineAt, status
  setRemainingTime(result.session.remainingTime);
  setWindowDeadlineAt(new Date(result.session.windowDeadlineAt));
  setSessionStatus(result.session.status);
  setLearningSessionId(result.session.id);
};
```

#### 5.2.5 暂停 / 继续

```typescript
const handlePause = async () => {
  if (!learningSessionId) return;
  await courseApi.pauseSession(learningSessionId, remainingTime);
  setSessionStatus('paused');
  setIsPaused(true);
};

const handleResume = async () => {
  if (!learningSessionId) return;
  // 检查窗口期是否已过期
  if (windowDeadlineAt && new Date() > windowDeadlineAt) {
    setSessionStatus('expired');
    return;
  }
  const result = await courseApi.resumeSession(learningSessionId);
  setRemainingTime(result.remainingTime);
  setSessionStatus('counting_down');
  setIsPaused(false);
};
```

#### 5.2.6 自动完成

```typescript
const handleAutoComplete = async () => {
  if (!learningSessionId) return;
  await courseApi.finishLearning(selectedCourse.id, learningSessionId);
  setSessionStatus('completed');
  setRemainingTime(0);
  // 更新课程状态
  setCourseStatus('completed');
};
```

#### 5.2.7 UI 显示

- **计时器显示**：以"**X分钟XX秒**"格式显示倒计时（例如："5分钟12秒"）。当剩余时间 >= 60 秒时显示分钟+秒，< 60 秒时显示"XX秒"。
- **暂停/继续按钮**：显式按钮控制。倒计时进行中显示"暂停"按钮；暂停状态显示"继续"按钮。
- **进度条**：从 100% → 0%，颜色随时间减少变化（可选）。
- **窗口期提示**：显示"请在 XX:XX 前完成学习"。
- **完成状态**：倒计时归零时，**直接弹出提示框**"恭喜，您已完成本课程学习！"，用户点击确认后跳转回课程列表。
- **过期状态**：显示"学习窗口已过期，请重新开始"，并提供"重新开始"按钮。

### 5.3 API 封装调整（services/apiService.ts）

新增/调整以下接口：

```typescript
// 开始学习（创建倒计时会话）
startLearning(courseId: string): Promise<{ session: CourseSession }>

// 暂停倒计时
pauseSession(sessionId: string, remainingTime: number): Promise<void>

// 恢复倒计时
resumeSession(sessionId: string): Promise<{ remainingTime: number, windowDeadlineAt: string, status: string }>

// 完成学习（倒计时归零时自动调用，也可手动提前完成）
finishLearning(courseId: string, sessionId: string): Promise<void>

// 会话过期
expireSession(sessionId: string): Promise<void>

// 获取当前活跃会话（页面刷新时恢复状态）
getActiveSession(courseId: string): Promise<CourseSession | null>
```

---

## 6. 后端改动详述

### 6.1 文件清单

| 文件 | 改动类型 | 说明 |
|---|---|---|
| `backend/src/models/CourseSession.ts` | 修改 | 字段增删 |
| `backend/src/models/UserCourseRecord.ts` | 保留 | 不再写入新数据 |
| `backend/src/models/StudyTimeSegment.ts` | 保留 | 不再写入新数据 |
| `backend/src/controllers/CourseController.ts` | 大幅修改 | startLearning, finishLearning, pauseSession, resumeSession, expireSession |
| `backend/src/controllers/PresenceGuardController.ts` | 注释 | 在席检测代码注释掉，保留文件 |
| `backend/src/services/PresenceGuardService.ts` | 注释 | 在席检测代码注释掉，保留文件 |
| `backend/src/services/SegmentLedgerService.ts` | 注释 | 在席检测代码注释掉，保留文件 |
| `backend/src/utils/presenceScheduler.ts` | 注释 | 在席检测代码注释掉，保留文件 |
| `backend/src/routes/*` | 修改 | 注释掉在席检测路由注册，调整学习路由 |

### 6.2 CourseController.ts —— 核心接口改造

#### 6.2.1 startLearning

```typescript
async startLearning(req: AuthRequest, res: Response) {
  const { id } = req.params;
  const userId = req.user?.id;

  // 1. 检查是否已有活跃倒计时会话
  const existingSession = await CourseSession.findOne({
    where: {
      courseId: id,
      userId: userId,
      status: { [Op.in]: ['counting_down', 'paused'] }
    }
  });

  if (existingSession) {
    // 检查是否已过期
    if (new Date() > existingSession.windowDeadlineAt) {
      await existingSession.update({ status: 'expired', endTime: new Date() });
      // 继续创建新会话（ fallthrough ）
    } else {
      // 返回现有会话
      return res.status(200).json({ session: existingSession });
    }
  }

  // 2. 获取课程时长
  const course = await Course.findByPk(id);
  if (!course) return res.status(404).json({ message: 'Course not found' });

  const remainingTime = (course.duration || 0) * 60; // 分钟转秒

  // 3. 创建新的倒计时会话
  const session = await CourseSession.create({
    courseId: id,
    userId: userId,
    startTime: new Date(),
    remainingTime,
    windowDeadlineAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    status: 'counting_down'
  });

  // 4. 确保 CourseProgress 存在
  await CourseProgress.findOrCreate({
    where: { courseId: id, userId: userId },
    defaults: { progress: 0, status: 'in_progress', lastMilestone: 0 }
  });

  return res.status(200).json({ session });
}
```

#### 6.2.2 pauseSession

```typescript
async pauseSession(req: AuthRequest, res: Response) {
  const { sessionId } = req.params;
  const { remainingTime } = req.body;
  const userId = req.user?.id;

  const session = await CourseSession.findOne({
    where: { id: sessionId, userId: userId }
  });

  if (!session) return res.status(404).json({ message: 'Session not found' });
  if (session.status !== 'counting_down') {
    return res.status(400).json({ message: 'Session is not counting down' });
  }

  await session.update({
    status: 'paused',
    remainingTime,
    pausedAt: new Date()
  });

  return res.status(200).json({ message: 'Session paused' });
}
```

#### 6.2.3 resumeSession

```typescript
async resumeSession(req: AuthRequest, res: Response) {
  const { sessionId } = req.params;
  const userId = req.user?.id;

  const session = await CourseSession.findOne({
    where: { id: sessionId, userId: userId }
  });

  if (!session) return res.status(404).json({ message: 'Session not found' });

  // 检查窗口期是否过期
  if (new Date() > session.windowDeadlineAt) {
    await session.update({ status: 'expired', endTime: new Date() });
    return res.status(410).json({ message: '学习窗口已过期，请重新开始' });
  }

  if (session.status !== 'paused') {
    return res.status(400).json({ message: 'Session is not paused' });
  }

  await session.update({
    status: 'counting_down',
    pausedAt: null
  });

  return res.status(200).json({
    remainingTime: session.remainingTime,
    windowDeadlineAt: session.windowDeadlineAt,
    status: 'counting_down'
  });
}
```

#### 6.2.4 finishLearning（自动完成 / 手动完成）

```typescript
async finishLearning(req: AuthRequest, res: Response) {
  const { id } = req.params;
  const { sessionId } = req.body;
  const userId = req.user?.id;

  const session = await CourseSession.findOne({
    where: { id: sessionId, userId: userId, courseId: id }
  });

  if (!session) return res.status(404).json({ message: 'Session not found' });

  // 更新会话为已完成
  await session.update({
    status: 'completed',
    endTime: new Date(),
    remainingTime: 0
  });

  // 更新课程进度
  const [progressRecord] = await CourseProgress.findOrCreate({
    where: { courseId: id, userId: userId },
    defaults: { progress: 100, status: 'completed', lastMilestone: 100 }
  });

  if (progressRecord.status !== 'completed') {
    await progressRecord.update({
      progress: 100,
      status: 'completed',
      lastMilestone: 100,
      completedAt: new Date()
    });
  }

  return res.status(200).json({
    message: 'Course completed',
    completedAt: new Date()
  });
}
```

#### 6.2.5 expireSession（窗口期过期）

```typescript
async expireSession(req: AuthRequest, res: Response) {
  const { sessionId } = req.params;
  const userId = req.user?.id;

  const session = await CourseSession.findOne({
    where: { id: sessionId, userId: userId }
  });

  if (!session) return res.status(404).json({ message: 'Session not found' });

  await session.update({
    status: 'expired',
    endTime: new Date()
  });

  return res.status(200).json({ message: 'Session expired' });
}
```

#### 6.2.6 getActiveSession（页面刷新时恢复）

```typescript
async getActiveSession(req: AuthRequest, res: Response) {
  const { id } = req.params;
  const userId = req.user?.id;

  const session = await CourseSession.findOne({
    where: {
      courseId: id,
      userId: userId,
      status: { [Op.in]: ['counting_down', 'paused'] }
    },
    order: [['startTime', 'DESC']]
  });

  if (!session) {
    return res.status(200).json({ session: null });
  }

  // 检查是否已过期
  if (new Date() > session.windowDeadlineAt) {
    await session.update({ status: 'expired', endTime: new Date() });
    return res.status(200).json({ session: null, expired: true });
  }

  return res.status(200).json({ session });
}
```

### 6.3 getCourseParticipants（管理端适配）

```typescript
async getCourseParticipants(req: AuthRequest, res: Response) {
  // ... 权限检查不变 ...

  const participants = await CourseProgress.findAll({
    where: whereClause,
    include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email', 'department', 'loginId', 'role', 'avatar'] }],
    limit: Number(limit),
    offset: offset,
    order: [['updatedAt', 'DESC']]
  });

  const transformedParticipants = participants.map(progress => {
    const progressData = progress.toJSON();

    // 查询用户的活跃/最近会话，获取倒计时信息
    const latestSession = await CourseSession.findOne({
      where: { courseId: id, userId: progressData.userId },
      order: [['startTime', 'DESC']]
    });

    return {
      id: progressData.user.id,
      name: progressData.user.name,
      email: progressData.user.email,
      department: progressData.user.department,
      loginId: progressData.user.loginId,
      role: progressData.user.role,
      avatar: progressData.user.avatar,

      // 倒计时模式下的新字段
      progress: progressData.status === 'completed' ? 100 : 0,
      progressStatus: progressData.status,
      remainingTime: latestSession?.remainingTime ?? null,
      windowDeadlineAt: latestSession?.windowDeadlineAt ?? null,
      sessionStatus: latestSession?.status ?? null,
      completedAt: progressData.completedAt,
      lastPlayTime: latestSession?.pausedAt ?? latestSession?.startTime ?? progressData.updatedAt
    };
  });

  // ... 返回格式不变 ...
}
```

---

## 7. 管理端适配（AdminCenter.tsx）

### 7.1 学员列表展示变更

当前展示：
- 进度百分比（`participant.progress%`）
- 状态标签（"已完成" / "进行中"）
- 最后学习时间

改造后展示：

| 学员状态 | 展示内容 |
|---|---|
| 已完成 | ✅ 已完成 · 完成于 `completedAt` |
| 倒计时进行中 | ⏱ 学习中 · 剩余 `remainingTime` · 截止于 `windowDeadlineAt` |
| 已过期 | ⏹ 已过期，需重新开始 |
| 未开始 | — 未开始 |

### 7.2 UI 调整点

1. **进度条**：倒计时模式下不再使用百分比进度条（因为要么 0% 要么 100%）。可改为：
   - 已完成：绿色对勾
   - 进行中：显示"剩余 XX 分钟" + 窗口期截止时间
   - 已过期：红色警告图标

2. **筛选标签**：保留 `completed` / `pending`（pending 包含 counting_down + paused + expired）/ `exempt`。

3. **导出数据**：导出学员学习记录时，新增 `剩余时长`、`窗口期截止时间`、`会话状态` 列。

---

## 8. 在席检测代码注释计划

### 8.1 需注释的文件

| 文件/目录 | 操作 |
|---|---|
| `src/modules/study-guard/*` | 注释掉所有导出和 Hook 调用，保留文件 |
| `backend/src/controllers/PresenceGuardController.ts` | 注释掉路由导出，保留文件 |
| `backend/src/services/PresenceGuardService.ts` | 注释掉服务导出，保留文件 |
| `backend/src/services/SegmentLedgerService.ts` | 注释掉服务导出，保留文件 |
| `backend/src/utils/presenceScheduler.ts` | 注释掉启动函数，保留文件 |

### 8.2 需注释的引用

- `CourseLearning.tsx` 中注释掉 `startGuardSession`、`endGuardSession` 调用。
- `backend/src/routes/index.ts` 中注释掉在席检测路由注册。
- `backend/src/app.ts` 中注释掉 `startPresenceScheduler()` 启动调用。
- `backend/src/models/index.ts` 中保留模型导入但不再使用。

---

## 9. 迁移策略

### 9.1 数据库迁移步骤

1. **备份数据**：迁移前备份 `course_sessions`、`course_progress`、`user_course_records`、`study_time_segments` 表。
2. **执行迁移脚本**：
   - 修改 `course_sessions` 表结构（新增字段，保留旧字段）。
   - 重置未完成的学习记录（`course_progress.status != 'completed'`）。
   - `study_time_segments` 和 `user_course_records` 表保留历史数据，不再写入新数据。
3. **验证**：检查管理员设置的 `Course.duration` 是否有效（>= 1 分钟）。

### 9.2 代码发布步骤

1. 停服维护（或在低峰期发布）。
2. 执行数据库迁移。
3. 部署后端代码。
4. 部署前端代码。
5. 验证：
   - 新用户开始学习，倒计时正常。
   - 暂停/继续功能正常。
   - 倒计时归零自动完成。
   - 超过 24h 后重新开始。
   - 管理端学员进度展示正确。

### 9.3 回滚方案

若发布后出现问题：
1. 回滚代码到上一版本。
2. 从备份恢复数据库。

---

## 10. 边界情况与异常处理

| 场景 | 处理方式 |
|---|---|
| 用户在学习过程中关闭浏览器 | 后端保留 `counting_down` 状态的会话和 `remainingTime`。用户重新打开页面时，调用 `getActiveSession` 恢复。注意：关闭浏览器期间倒计时**不会**在后端自动减少，实际倒计时在前端进行，恢复时前端继续从 `remainingTime` 开始。 |
| 用户在暂停期间关闭浏览器 | 同上，恢复时调用 `resumeSession`，从 `remainingTime` 继续。 |
| 课程 duration 为 0 或 null | `startLearning` 时返回 400 错误："课程学习时长未设置"。 |
| 用户在学习页面停留超过 24h（不刷新） | 前端 `windowDeadlineAt` 检查器每 5 秒检测，超时后标记为 `expired`。 |
| 并发操作（多端同时学习） | 一个用户同一门课只允许一个 `counting_down`/`paused` 会话。`startLearning` 时检查并复用现有会话。 |
| 管理员修改课程 duration | 只影响**新创建**的倒计时会话，不影响已有会话。 |
| 网络断开，心跳丢失 | 无需心跳机制。用户恢复网络后，前端继续倒计时，暂停/继续时与后端同步 `remainingTime`。 |

---

## 11. 接口变更清单

### 11.1 新增接口

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/courses/:id/pause` | 暂停倒计时 |
| POST | `/api/courses/:id/resume` | 恢复倒计时 |
| POST | `/api/courses/:id/expire` | 标记会话过期 |
| GET | `/api/courses/:id/active-session` | 获取当前活跃会话 |

### 11.2 修改接口

| 方法 | 路径 | 变更说明 |
|---|---|---|
| POST | `/api/courses/:id/start-learning` | 返回数据结构变化（新增 `remainingTime`, `windowDeadlineAt`, `status`） |
| POST | `/api/courses/:id/finish-learning` | 请求体新增 `sessionId`；移除 `scrollDepth`, `duration`, `confirm` 参数；无需确认框逻辑 |
| GET | `/api/courses/:id/participants` | 返回数据结构变化（新增 `remainingTime`, `windowDeadlineAt`, `sessionStatus`） |
| GET | `/api/courses/:id/progress` | `progress` 字段语义变为 0/100 |

### 11.3 移除接口

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/presence/heartbeat` | 在席检测废弃 |
| POST | `/api/presence/check-response` | 在席检测废弃 |
| POST | `/api/presence/resume` | 在席检测废弃 |
| GET | `/api/presence/session/:sessionId` | 在席检测废弃 |
| POST | `/api/courses/:id/report-progress` | 倒计时模式下不再需要里程碑上报 |

---

## 12. 工作量估算

| 模块 | 预估工时 |
|---|---|
| 数据模型变更 + 迁移脚本 | 2h |
| 后端控制器改造（startLearning, finishLearning, pause, resume, expire, getActiveSession） | 4h |
| 后端在席检测代码清理 | 2h |
| 前端 CourseLearning.tsx 计时逻辑改造 | 4h |
| 前端 API 封装调整 | 1h |
| 前端在席检测代码清理 | 1h |
| 管理端 AdminCenter.tsx 适配 | 2h |
| 测试与修复 | 3h |
| **合计** | **~19h** |

---

## 13. 已确认事项（2026-06-03）

1. ✅ **在席检测代码**：注释掉相关代码，保留文件，暂不物理删除。
2. ✅ **`UserCourseRecord` 和 `StudyTimeSegment` 表**：保留历史数据，不再写入新数据，待新方案稳定后再评估废弃。
3. ✅ **pause/resume 交互**：需要**显式的"暂停"按钮**和"继续"按钮。
4. ✅ **自动完成的用户体验**：倒计时归零时，**直接弹出"已完成"提示框**，用户点击确认后跳转。
5. ✅ **剩余时长显示格式**：以"**X分钟XX秒**"格式展示（如"5分钟12秒"），而非纯秒数。

---

*本 spec 已审批通过，进入代码开发阶段。*
