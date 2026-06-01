# 学习在席检测（Study Presence Guard）集成规格书

> **版本**：v1.0
> **日期**：2026-05-29
> **状态**：待审批
> **对应功能**：Study Presence Guard（SPG）/ 学习在席检测 / 防挂课学习守护

---

## 1. 需求概述与范围

### 1.1 目标

在学习课程过程中，通过本地人脸检测 + 服务端调度 + AI 复核的多层机制，判断用户是否实际在席。检测到不在席时暂停学习计时，用户回到摄像头前后可点击「继续学习」恢复计时。

### 1.2 核心原则

| 原则 | 说明 |
|------|------|
| 不做身份识别 | 只检测「是否有人脸」，不比对是谁 |
| 不存人脸模板 | 不上传人脸特征，不建立人脸数据库 |
| 默认不上传图片 | L1 通过时仅上报结构化检测结果；仅在异常时上传 1 张 320x240 低分辨率截图供 AI 复核 |
| 暂停而非判作弊 | 检测到不在席时暂停计时，而非直接判定作弊或强制退出 |
| 服务端权威计时 | 前端本地计时仅作展示，最终有效时长由服务端 `SegmentLedgerService` 基于区间账本聚合计算 |

### 1.3 检测链路概览

```
L0 学习环境检查（启动前一次）
  └─ 浏览器支持 / 安全上下文 / 摄像头授权 / 用户同意 / 课程配置
        │
        ▼ 全部通过
L1 本地轻量检测（核心层，无感，3~8分钟随机触发）
  ├─ 通过 → 继续计时
  └─ 失败 → 暂停计时（当前 MVP 版本）
        │
        ▼（保留逻辑，当前不启用）
L2 主动检测弹窗（10秒倒计时）
  ├─ 通过 → 继续计时
  └─ 失败 → 进入 L3
        │
        ▼
L3 AI 多模态复核（Qwen-VL）
  ├─ present → 继续计时
  ├─ absent → 暂停计时
  └─ uncertain → 要求重试
```

### 1.4 本次集成范围

- **必做（MVP）**：L0 授权、L1 本地检测、服务端调度、心跳、计时区间账本、暂停/恢复、学习报表、同意记录
- **保留代码但不激活**：L2 弹窗组件、`PresenceCheckOverlay.tsx`（组件存在，主流程不进入）
- **保留逻辑但不走主链路**：L3 AI 复核（`PresenceReviewService` 完整实现，但当前 L1 失败后直接暂停，不触发 L3）

---

## 2. 总体架构

```
React 前端
  ├─ CourseLearning（学习页面）—— 集成在席检测生命周期
  ├─ StudyGuardProvider（全局 Context + Socket.io 连接）
  ├─ PresenceIndicator（右下角状态指示器）
  ├─ MediaPipe Face Detector（本地人脸检测，Web Worker 隔离）
  ├─ CameraPermissionModal（L0 授权引导 + 隐私同意书）
  ├─ 页面可见性检测（document.hidden）
  └─ 心跳上报（30秒间隔）
       │
       ▼ HTTPS / Socket.io
Node.js 后端
  ├─ PresenceGuardController（REST API）
  ├─ PresenceGuardService（核心业务 + 状态机 + 计时计算）
  ├─ PresenceReviewService（L3 AI 复核，Qwen-VL）
  ├─ PresenceScheduler（检测任务调度器，30s 轮询）
  ├─ SegmentLedgerService（计时区间账本）
  ├─ ConsentService（合规同意记录）
  └─ PostgreSQL（Sequelize ORM）
```

---

## 3. 数据库变更

### 3.1 迁移脚本

执行文件：`backend/sql/create_presence_guard_tables.sql`

**扩展现有表**：

| 表名 | 新增字段 | 类型 | 说明 |
|------|---------|------|------|
| `courses` | `presence_config` | `JSONB` | 在席检测策略配置（是否启用、L1/L2/L3 参数） |
| `course_sessions` | `effective_duration` | `INTEGER DEFAULT 0` | 有效学习时长（秒） |
| | `pause_duration` | `INTEGER DEFAULT 0` | 暂停时长（秒） |
| | `watch_duration` | `INTEGER DEFAULT 0` | 页面停留总时长（秒），含暂停 |
| | `guard_status` | `guard_status_enum` | `active` / `paused` / `completed` / `not_applicable` |
| | `camera_permission` | `camera_permission_enum` | `granted` / `denied` / `unavailable` |
| | `anomaly_count` | `INTEGER DEFAULT 0` | 异常次数 |
| | `presence_config_snapshot` | `JSONB` | 启动时快照的策略配置 |
| | `last_heartbeat_at` | `TIMESTAMP` | 最后一次心跳时间 |
| | `next_presence_check_at` | `TIMESTAMP` | 下一次检测触发时间 |
| | `last_presence_check_at` | `TIMESTAMP` | 最后一次检测时间 |

**新建表**：

| 表名 | 说明 |
|------|------|
| `presence_check_tasks` | 检测任务生命周期（pending/running/passed/failed 等） |
| `presence_check_stage_results` | 每阶段上报结果（L1/L2/L3 结构化数据） |
| `presence_evidence` | 异常截图证据（320x240，AI 复核状态） |
| `consent_records` | 用户同意记录审计 |
| `study_time_segments` | 计时区间账本（active/pending/paused） |

**关键索引**：
- `idx_sessions_presence_due (guard_status, next_presence_check_at)` — 调度器扫描用
- `idx_pevidence_pending (model_review_status) WHERE model_review_status = 'pending'` — AI 复核队列用

### 3.2 Sequelize 模型变更

现有 `CourseSession` 模型需扩展字段（与迁移脚本一致）。新增 5 个 Sequelize 模型文件，需在 `backend/src/models/index.ts` 中导入并加入 `models` 对象和 `export` 列表。

新增模型文件清单：
- `backend/src/models/PresenceCheckTask.ts`
- `backend/src/models/PresenceCheckStageResult.ts`
- `backend/src/models/PresenceEvidence.ts`
- `backend/src/models/ConsentRecord.ts`
- `backend/src/models/StudyTimeSegment.ts`

现有模型扩展：
- `backend/src/models/Course.ts` — 新增 `presenceConfig` 字段（`DataTypes.JSONB`）
- `backend/src/models/CourseSession.ts` — 新增 9 个字段（见上表）

---

## 4. 后端 API 设计

### 4.1 路由挂载

在 `backend/src/app.ts` 中新增：
```ts
import presenceRoutes from './routes/presenceRoutes';
app.use('/api/presence', presenceRoutes);
```

### 4.2 接口清单

| 方法 | 路径 | 说明 | 限流 |
|------|------|------|------|
| GET | `/api/presence/guard-config/:courseId` | 获取课程在席检测配置 | 无 |
| POST | `/api/presence/check-report` | 上报 L1/L2 检测结果 | `highFreqRateLimit` |
| POST | `/api/presence/check-evidence` | 上传 L3 异常截图 | `highFreqRateLimit` |
| POST | `/api/presence/check-resolve` | 查询 L3 结果 | 无 |
| POST | `/api/presence/heartbeat` | 心跳 | `highFreqRateLimit` |
| GET | `/api/presence/learning-report/:courseId` | 学习报表 | 无 |
| POST | `/api/presence/consent` | 记录同意 | 无 |
| POST | `/api/presence/consent/revoke` | 撤回同意 | 无 |
| GET | `/api/presence/consent/status` | 查询同意状态 | 无 |
| POST | `/api/presence/activate` | 激活在席检测 | 无 |
| POST | `/api/presence/deactivate` | 关闭在席检测 | 无 |
| POST | `/api/presence/resume` | 恢复在席检测 | 无 |

所有接口受 `authenticateJWT` 保护，`req.user.id` 作为当前用户 ID。

### 4.3 请求/响应定义

#### POST /api/presence/check-report

请求体（StageResultReport）：
```ts
interface StageResultReport {
  sessionId: string;
  checkId: string;
  stage: 'L1_LOCAL_PASSIVE' | 'L2_ACTIVE_LOCAL';
  status: 'passed' | 'failed';
  faceDetected: boolean;
  faceCount: number;
  confidence: number;
  faceAreaRatio: number;
  validFrames: number;
  totalFrames: number;
  serverNonce: string;
  clientResultId: string;
  detectorVersion: string;
  capturedAtClient: number;
  browser?: string;
}
```

响应（CheckDecision）：
```ts
interface CheckDecision {
  decision: 'continue' | 'pause' | 'retry';
  nextCheckAt?: number;  // 下一次检测时间戳（仅 decision=continue 时）
  serverTime: number;
}
```

#### POST /api/presence/heartbeat

请求体：
```ts
interface HeartbeatPayload {
  sessionId: string;
  timestamp: number;
  pageVisible: boolean;
  pageFocused: boolean;
  videoPlaying?: boolean;
}
```

响应：
```ts
interface HeartbeatResponse {
  sessionId: string;
  guardStatus: 'active' | 'paused' | 'completed' | 'not_applicable';
  effectiveDuration: number;  // 当前有效时长（秒）
  pauseDuration: number;      // 当前暂停时长（秒）
  serverTime: number;
}
```

---

## 5. 后端服务设计

### 5.1 服务文件清单

| 文件 | 职责 |
|------|------|
| `backend/src/services/PresenceGuardService.ts` | 核心业务：创建检测任务、处理 L1/L2 上报（9项校验+决策）、L3 上传、AI 复核触发、心跳、恢复、结算、报表 |
| `backend/src/services/PresenceReviewService.ts` | L3 AI 复核：调用 DashScope `qwen-vl-plus`，图片 base64 上传，返回 `present/absent/uncertain` |
| `backend/src/services/SegmentLedgerService.ts` | 计时区间账本：open/close active/pending/paused 区间，聚合计算时长 |
| `backend/src/services/ConsentService.ts` | 同意记录：record/revoke/query consent |

### 5.2 PresenceGuardService 核心方法

| 方法 | 调用方 | 说明 |
|------|--------|------|
| `createCheckTask(sessionId)` | 调度器 | 创建检测任务，生成 `serverNonce` 和 `idempotencyKey` |
| `processCheckReport(userId, report)` | Controller | 9 项服务端校验 → 决策（continue/pause/retry）→ 更新 segment → 计算下次检测时间 |
| `processEvidenceUpload(userId, sessionId, checkId, file)` | Controller | 保存截图，创建 evidence 记录，异步触发 AI 复核 |
| `runAiReview(evidenceId)` | 内部异步 | 调用 PresenceReviewService，根据结果更新 session 状态，Socket.io 推送 |
| `resolveL3Check(userId, sessionId, checkId)` | Controller | 查询 L3 复核结果和当前时长 |
| `processHeartbeat(userId, heartbeat)` | Controller | 校验 session，更新 lastHeartbeatAt，聚合时长（含实时增量） |
| `resumeSession(userId, sessionId)` | Controller | 校验 paused 状态 → 关闭 open segment → 开启 active segment → 安排下次检测 |
| `finalizeSession(sessionId)` | 会话结束时 | 关闭所有 open segment，聚合 effective/pause/watch duration |
| `getLearningReport(userId, courseId)` | Controller | 聚合学习数据，计算风险等级 |

### 5.3 服务端 9 项校验（processCheckReport）

1. session 存在且属于当前用户
2. checkTask 存在且属于当前 session
3. 任务状态可处理（`pending` / `running`）
4. stage 转移合法性（上报 stage 与 `checkTask.currentStage` 匹配）
5. deadline 检查（允许 5 秒宽限期，超时标记 `isLate`）
6. `serverNonce` 匹配
7. 幂等性校验（同一 `checkId` + `stage` 不允许多次成功上报）
8. `clientResultId` 未处理过
9. `capturedAtClient` 仅作参考，计时和决策以服务端时间为准

### 5.4 PresenceScheduler（调度器）

文件：`backend/src/utils/presenceScheduler.ts`

设计模式：基于 `next_presence_check_at` 字段的索引驱动调度。

工作流程：
1. 每 30 秒执行一次扫描（`SCHEDULER_INTERVAL_MS`）
2. 查询条件：`guardStatus = 'active'` AND `nextPresenceCheckAt <= NOW()`
3. 使用索引 `idx_sessions_presence_due` 保证性能
4. 对每个到期的 session：
   - 检查心跳是否超时（超过 60 秒无心跳则记录日志）
   - 调用 `PresenceGuardService.createCheckTask()` 创建检测任务
   - 通过 Socket.io 向用户房间 `user_${userId}` 推送 `presence:checkTask`
   - 在 `checkMinIntervalSec` ~ `checkMaxIntervalSec` 范围内随机生成下一次检测时间，写入 `nextPresenceCheckAt`

在 `backend/src/app.ts` 的 `startServer` 中，于 `setupCronJobs()` 之后启动调度器。

### 5.5 SegmentLedgerService（计时区间账本）

核心思想：以区间形式记录学习会话的时间线，便于审计和反查。

区间类型：
- `active`（`counted = true`）：正常学习，计入有效时长
- `pending`（`counted = false`）：待确认状态（L1 异常触发后、L2/L3 结果出来前）
- `paused`（`counted = false`）：已确认暂停，不计入有效时长

关键方法：
| 方法 | 行为 |
|------|------|
| `openActiveSegment(sessionId, reason)` | 先关闭所有 open 区间，再创建新的 active 区间 |
| `closeAllOpenSegments(sessionId)` | 关闭所有未关闭区间，计算每条区间的 `durationSec` |
| `getSegmentsBySession(sessionId)` | 查询某 session 的所有区间 |

聚合公式：
```
effective_duration = SUM(duration_sec) WHERE segment_type = 'active' AND counted = true
pause_duration = SUM(duration_sec) WHERE segment_type = 'paused' OR counted = false
watch_duration = SUM(duration_sec) 所有区间
```

### 5.6 Socket.io 事件

服务端推送（向 `user_${userId}` 房间）：

| 事件 | 触发时机 |  payload |
|------|---------|----------|
| `presence:checkTask` | 调度器下发检测任务 | `{ checkId, sessionId, stage, serverNonce, deadlineAt }` |
| `presence:l3Result` | AI 复核完成 | `{ checkId, presence, decision, confidence, reasons }` |

前端监听：在 `StudyGuardProvider.tsx` 中建立 Socket.io 连接，监听 `presence:checkTask` 并调用 `useStudyGuard` 的 `handleCheckTask`。

---

## 6. 前端模块设计

### 6.1 模块目录结构

```
src/modules/study-guard/
├── StudyGuardProvider.tsx      # React Context Provider
├── useStudyGuard.ts            # 状态机核心 Hook
├── useCameraStream.ts          # 摄像头流管理 Hook
├── useFaceDetector.ts          # MediaPipe 人脸检测 Hook（面向 React）
├── usePresenceHeartbeat.ts     # 心跳 Hook
├── PresenceCheckOverlay.tsx    # L2 弹窗组件（当前不激活）
├── CameraPermissionModal.tsx   # L0 授权 + 同意书弹窗
├── PresenceIndicator.tsx       # 右下角状态指示器
├── services/
│   └── faceDetectorMain.ts     # 主线程 MediaPipe 封装
├── faceDetector.worker.ts      # Web Worker 人脸检测
├── presenceApi.ts              # API 客户端
└── guardTypes.ts               # 类型定义
```

### 6.2 状态机（useStudyGuard.ts）

状态定义：
```ts
type GuardState =
  | 'IDLE'           // 初始状态
  | 'L0_CHECKING'    // L0 检查中
  | 'GUARD_ACTIVE'   // 正常计时中
  | 'L1_RUNNING'     // L1 检测执行中
  | 'GUARD_PAUSED'   // 计时已暂停
  | 'NOT_APPLICABLE' // 不适用在席检测（不计时模式）
```

状态流转：
```
IDLE
  │ 用户点击「开始学习」
  ▼
L0_CHECKING ──► 检查课程配置 / 摄像头权限 / 同意状态
  │
  ├─ 课程未启用 / 无摄像头 / 用户拒绝 ──► NOT_APPLICABLE
  │
  └─ 全部通过 ──► GUARD_ACTIVE
                      │
                      │ 收到服务端 presence:checkTask
                      ▼
                  L1_RUNNING
                      │
              ┌─ 通过 ─┤
              │        │ 上报结果，decision=continue
              │        ▼
              │    GUARD_ACTIVE
              │
              └─ 失败 ─┘
                       │
                       ▼
                   GUARD_PAUSED
                       │
                       │ 用户点击「继续学习」
                       ▼
                   GUARD_ACTIVE（调用 resume API）
```

### 6.3 L0 流程（启动前一次）

`startSession(sessionId, courseId)` 执行顺序：
1. 调用 `presenceApi.getGuardConfig(courseId)` 获取课程配置
2. 检查 `presenceConfig.enabled` — 未启用则进入 `NOT_APPLICABLE`
3. 检查浏览器是否支持 `navigator.mediaDevices` — 不支持则进入 `NOT_APPLICABLE`
4. 检查 HTTPS/localhost 安全上下文
5. 检查摄像头设备存在性
6. 检查摄像头授权状态 — 未授权则弹出 `CameraPermissionModal`
7. 检查用户同意记录 — 未同意则弹出同意书
8. 全部通过 → 调用 `presenceApi.activate(sessionId)` → 进入 `GUARD_ACTIVE`
9. 预初始化 FaceDetector（减少首次检测延迟）
10. 开启心跳定时器（30秒）
11. 开启本地有效时长计时器（每秒自增，页面隐藏时暂停）

### 6.4 L1 检测流程

收到 `presence:checkTask` 后：
1. 状态切换为 `L1_RUNNING`
2. 前置拦截：`document.hidden === true` 或视频暂停时直接判失败
3. **采样 3 帧**，间隔 500ms，通过 `detect(video)` 逐帧检测人脸
4. 每帧通过 `faceDetectorMain.ts` 调用 MediaPipe `FaceDetector.detectForVideo()`

通过条件：
- 3 帧中 **>= 2 帧** 通过
- 单帧通过：`faceDetected === true` && `confidence >= 0.6` && `faceAreaRatio >= 0.05` && `faceAreaRatio <= 0.70`
- 帧间人脸变化检测：取所有通过帧的 bounding box 中心点，计算帧间位移比例。若 `maxMoveRatio < 0.02`，视为静态画面（可能是海报/冻结帧），强制判失败

上报内容（只传结构化结果，**不上传图片**）：
```json
{
  "sessionId": "...",
  "checkId": "...",
  "stage": "L1_LOCAL_PASSIVE",
  "status": "passed | failed",
  "faceDetected": true,
  "faceCount": 1,
  "confidence": 0.82,
  "faceAreaRatio": 0.16,
  "validFrames": 3,
  "totalFrames": 3,
  "serverNonce": "...",
  "clientResultId": "uuid",
  "detectorVersion": "mediapipe-face-detector@0.10.18",
  "capturedAtClient": 1700000000000
}
```

### 6.5 MediaPipe 集成

技术选型：`@mediapipe/tasks-vision` 的 `FaceDetector`

模型配置：
- 模型文件：`/models/face_detection_short_range.tflite`（约 1.5MB，需放入 `public/models/`）
- WASM 路径：`/mediapipe/wasm`（需放入 `public/mediapipe/wasm/`）
- Delegate：`CPU`
- 运行模式：`VIDEO`
- 最小检测置信度：`0.6`

Worker 隔离（`faceDetector.worker.ts`）：
- 独立 Worker 线程中运行 MediaPipe
- 通过 `ImageBitmap` 传递视频帧，避免主线程阻塞
- Worker 中伪装 `importScripts` 为 function，让 MediaPipe 走 `self.import` fallback 链加载模块

主线程（`faceDetectorMain.ts`）：
- 提供 `detectFaceFromVideo(videoElement)` 方法
- 返回 `FaceDetectionResult` 结构化数据

### 6.6 心跳机制

- 频率：每 30 秒发送一次（`GUARD_ACTIVE` 状态下）
- 内容：`sessionId`、`timestamp`、`pageVisible`、`pageFocused`
- 本地计时：前端在 `GUARD_ACTIVE` 状态时每秒自增 `effectiveDuration`；页面隐藏时不计时
- 心跳响应：服务端返回当前 `effectiveDuration` 和 `pauseDuration`，前端取较大值更新（防漂移）

### 6.7 前端集成点

#### pages/CourseLearning.tsx

引入并集成：
```tsx
import { useStudyGuard } from '../src/modules/study-guard/useStudyGuard';
import { PresenceIndicator } from '../src/modules/study-guard/PresenceIndicator';

// 在「开始学习」成功后：
studyGuard.startSession(sessionId, courseId);

// 在「结束学习」/ 页面卸载前：
studyGuard.endSession();

// 页面内渲染：
<PresenceIndicator />
```

#### App.tsx

全局渲染 `StudyGuardProvider`（包裹在 Provider 栈中）。

---

## 7. 前端类型定义（guardTypes.ts）

```ts
export type GuardState =
  | 'IDLE'
  | 'L0_CHECKING'
  | 'GUARD_ACTIVE'
  | 'L1_RUNNING'
  | 'GUARD_PAUSED'
  | 'NOT_APPLICABLE';

export type CameraPermissionState = {
  state: 'prompt' | 'granted' | 'denied' | 'unavailable';
  stream: MediaStream | null;
  error: string | null;
};

export interface FaceDetectionResult {
  faceDetected: boolean;
  faceCount: number;
  confidence: number;
  faceAreaRatio: number;
  boundingBox?: { x: number; y: number; width: number; height: number };
}

export interface CheckTaskPayload {
  checkId: string;
  sessionId: string;
  stage: 'L1' | 'L2' | 'L3';
  serverNonce: string;
  deadlineAt: number;
}

export interface StageResultReport {
  sessionId: string;
  checkId: string;
  stage: 'L1_LOCAL_PASSIVE' | 'L2_ACTIVE_LOCAL';
  status: 'passed' | 'failed';
  faceDetected: boolean;
  faceCount: number;
  confidence: number;
  faceAreaRatio: number;
  validFrames: number;
  totalFrames: number;
  serverNonce: string;
  clientResultId: string;
  detectorVersion: string;
  capturedAtClient: number;
  browser?: string;
}

export interface CheckDecision {
  decision: 'continue' | 'pause' | 'retry';
  nextCheckAt?: number;
  serverTime: number;
}

export interface PresenceGuardConfig {
  enabled: boolean;
  l1?: {
    checkMinIntervalSec: number;
    checkMaxIntervalSec: number;
    sampleFrames: number;
    passThreshold: number;
  };
  l2?: {
    enabled: boolean;
    timeoutSec: number;
    minValidFrames: number;
  };
  l3?: {
    enabled: boolean;
    model: string;
  };
}

export interface LearningReport {
  courseId: string;
  userId: string;
  totalDuration: number;
  effectiveDuration: number;
  pauseDuration: number;
  checkCount: number;
  passCount: number;
  failCount: number;
  anomalyCount: number;
  riskLevel: 'low' | 'medium' | 'high';
  sessions: Array<{
    sessionId: string;
    startedAt: string;
    endedAt: string | null;
    duration: number;
    effectiveDuration: number;
    pauseDuration: number;
    anomalyCount: number;
    guardStatus: string;
  }>;
}
```

---

## 8. 共享类型（types.ts）

在根目录 `types.ts` 中追加以下类型：

```ts
export interface PresenceGuardConfig {
  enabled: boolean;
  l1?: { checkMinIntervalSec: number; checkMaxIntervalSec: number; sampleFrames: number; passThreshold: number };
  l2?: { enabled: boolean; timeoutSec: number; minValidFrames: number };
  l3?: { enabled: boolean; model: string };
}

export interface CheckTask {
  id: string;
  sessionId: string;
  userId: string;
  courseId: string;
  status: string;
  currentStage: string;
  triggerReason: string;
  serverNonce: string;
  idempotencyKey: string;
  deadlineAt: string;
  expiredAt: string | null;
  retryCount: number;
  anomalyLevel: string;
  createdAt: string;
  updatedAt: string;
}

export interface StageResultReport { /* 同 guardTypes.ts */ }

export interface CheckDecision { /* 同 guardTypes.ts */ }

export interface PresenceReviewResult {
  presence: 'present' | 'absent' | 'uncertain';
  confidence: number;
  reasons: string[];
}

export interface LearningReport { /* 同 guardTypes.ts */ }

export interface StudyTimeSegmentData {
  id: string;
  sessionId: string;
  segmentType: 'active' | 'pending' | 'paused';
  reason: string;
  startedAt: string;
  endedAt: string | null;
  counted: boolean;
  durationSec: number | null;
}

export interface ConsentRecordData {
  id: string;
  userId: string;
  courseId: string | null;
  consentType: string;
  policyVersion: string;
  consentTextHash: string;
  agreed: boolean;
  agreedAt: string | null;
  revokedAt: string | null;
  ip: string | null;
  userAgent: string | null;
}
```

---

## 9. 合规与隐私设计

### 9.1 告知与同意

- 首次进入启用 SPG 的课程时弹出同意书（`CameraPermissionModal.tsx`）
- 文案明确说明用途、上传场景、撤回方式（共 4 条，第 4 条隐私敏感信息高亮）
- 用户点击「同意并继续」后，通过 `presenceApi.recordConsent()` 写入 `consent_records`
- 用户点击「拒绝（不计时）」后，该课程进入 `NOT_APPLICABLE` 模式

### 9.2 数据最小化

| 场景 | 是否上传图片 | 是否保存图片 | 保留期限 |
|------|------------|------------|---------|
| L1 通过 | 否 | 否 | — |
| L2 通过 | 否 | 否 | — |
| L2 失败 → L3 | 是（1 张） | 是 | 14 天（预留） |
| L3 `present` | 已上传 | 已保存 | 14 天 |

图片安全处理：
- 分辨率压缩至 320x240
- 去除 EXIF
- HTTPS 传输
- 存储路径 `uploads/presence-snapshots/`，不对外直接暴露

### 9.3 用户撤回同意

- 在个人中心可撤回摄像头授权
- 撤回后当前会话立即结束（若正在进行），后续课程进入不计时模式
- 历史已产生的有效时长不追溯扣除

---

## 10. 环境变量

`backend/.env` 中追加：
```env
# L3 AI 复核模型（复用现有 DASHSCOPE_API_KEY）
PRESENCE_REVIEW_MODEL=qwen-vl-plus

# 调度器扫描间隔（毫秒）
PRESENCE_SCHEDULER_INTERVAL_MS=30000
```

`frontend .env.local` 中无需新增变量。

---

## 11. 静态资源准备

前端 `public/` 目录下需准备 MediaPipe 运行资源：

```
public/
├── models/
│   └── face_detection_short_range.tflite   # 约 1.5MB，从 MediaPipe 官方获取
└── mediapipe/
    └── wasm/
        └── vision_wasm_internal.js          # 从 @mediapipe/tasks-vision 包内复制
        └── vision_wasm_internal.wasm        # 从 @mediapipe/tasks-vision 包内复制
```

---

## 12. 开发实施计划（按优先级排序）

### Phase 1：基础设施（必须先完成）

| # | 任务 | 文件 | 备注 |
|---|------|------|------|
| 1 | 执行数据库迁移 | `backend/sql/create_presence_guard_tables.sql` | 在 PostgreSQL 中执行 |
| 2 | 扩展 Course 模型 | `backend/src/models/Course.ts` | 新增 `presenceConfig` |
| 3 | 扩展 CourseSession 模型 | `backend/src/models/CourseSession.ts` | 新增 9 个字段 |
| 4 | 新建 5 个 Sequelize 模型 | `backend/src/models/PresenceCheckTask.ts` 等 | 参考 SQL 中的表结构 |
| 5 | 更新 models/index.ts | `backend/src/models/index.ts` | 导入新模型、加入 models 对象、export |
| 6 | 追加共享类型 | `types.ts` | PresenceGuardConfig 等 |

### Phase 2：后端核心服务

| # | 任务 | 文件 | 备注 |
|---|------|------|------|
| 7 | SegmentLedgerService | `backend/src/services/SegmentLedgerService.ts` | 计时区间账本 |
| 8 | ConsentService | `backend/src/services/ConsentService.ts` | 同意记录 |
| 9 | PresenceReviewService | `backend/src/services/PresenceReviewService.ts` | DashScope Qwen-VL 调用 |
| 10 | PresenceGuardService | `backend/src/services/PresenceGuardService.ts` | 核心业务 |
| 11 | PresenceScheduler | `backend/src/utils/presenceScheduler.ts` | 调度器 |

### Phase 3：后端 API 层

| # | 任务 | 文件 | 备注 |
|---|------|------|------|
| 12 | PresenceGuardController | `backend/src/controllers/PresenceGuardController.ts` | REST API |
| 13 | presenceRoutes | `backend/src/routes/presenceRoutes.ts` | Express Router |
| 14 | 挂载路由 | `backend/src/app.ts` | `app.use('/api/presence', ...)` |
| 15 | 启动调度器 | `backend/src/app.ts` | startServer 中启动 |

### Phase 4：前端核心模块

| # | 任务 | 文件 | 备注 |
|---|------|------|------|
| 16 | guardTypes.ts | `src/modules/study-guard/guardTypes.ts` | 类型定义 |
| 17 | presenceApi.ts | `src/modules/study-guard/presenceApi.ts` | API 客户端 |
| 18 | faceDetector.worker.ts | `src/modules/study-guard/faceDetector.worker.ts` | Worker 人脸检测 |
| 19 | faceDetectorMain.ts | `src/modules/study-guard/services/faceDetectorMain.ts` | 主线程封装 |
| 20 | useCameraStream.ts | `src/modules/study-guard/useCameraStream.ts` | 摄像头流 Hook |
| 21 | useFaceDetector.ts | `src/modules/study-guard/useFaceDetector.ts` | 人脸检测 Hook |
| 22 | usePresenceHeartbeat.ts | `src/modules/study-guard/usePresenceHeartbeat.ts` | 心跳 Hook |
| 23 | useStudyGuard.ts | `src/modules/study-guard/useStudyGuard.ts` | 状态机核心 |
| 24 | StudyGuardProvider.tsx | `src/modules/study-guard/StudyGuardProvider.tsx` | Context Provider |
| 25 | CameraPermissionModal.tsx | `src/modules/study-guard/CameraPermissionModal.tsx` | 授权弹窗 |
| 26 | PresenceCheckOverlay.tsx | `src/modules/study-guard/PresenceCheckOverlay.tsx` | L2 弹窗（保留） |
| 27 | PresenceIndicator.tsx | `src/modules/study-guard/PresenceIndicator.tsx` | 状态指示器 |

### Phase 5：前端集成

| # | 任务 | 文件 | 备注 |
|---|------|------|------|
| 28 | App.tsx 挂载 Provider | `App.tsx` | 全局包裹 StudyGuardProvider |
| 29 | CourseLearning 集成 | `pages/CourseLearning.tsx` | startSession / endSession / PresenceIndicator |

### Phase 6：静态资源与部署

| # | 任务 | 说明 |
|---|------|------|
| 30 | 准备 MediaPipe 模型文件 | `public/models/` 和 `public/mediapipe/wasm/` |
| 31 | 后端环境变量配置 | `backend/.env` 追加 PRESENCE_REVIEW_MODEL 等 |

---

## 13. 测试要点

### 13.1 单元测试

- `SegmentLedgerService`：区间 open/close、聚合计算正确性
- `PresenceGuardService.processCheckReport`：9 项校验逻辑、决策分支
- `PresenceReviewService`：Prompt 组装、模型响应解析、容错

### 13.2 集成测试

- L0 → L1 完整链路：从授权到检测通过/失败的完整状态流转
- 心跳超时：模拟 60 秒无心跳，调度器记录日志
- 暂停恢复：GUARD_PAUSED → 点击继续 → GUARD_ACTIVE，区间记录正确
- 会话结算：finalizeSession 聚合时长正确

### 13.3 兼容性测试

- 浏览器：Chrome / Edge / Firefox / Safari（getUserMedia 支持差异）
- 无摄像头设备：正确进入 NOT_APPLICABLE
- 用户拒绝摄像头授权：正确进入 NOT_APPLICABLE

---

## 14. 风险评估与缓解

| 风险 | 影响 | 缓解措施 |
|------|------|---------|
| MediaPipe WASM 加载失败 | L1 检测完全不可用 | 提供降级：进入 NOT_APPLICABLE 模式，提示用户 |
| DashScope API 调用失败 / 超时 | L3 复核无法完成 | 超时 8 秒，失败时按 `uncertain` 处理，允许重试 |
| 调度器高并发扫描 | 数据库性能问题 | 依赖 `idx_sessions_presence_due` 索引；控制单次扫描返回数量 |
| 用户频繁暂停恢复刷时长 | 滥用 | anomalyCount 累计，报表中风险等级提升；管理员可查看完整 segment 时间线 |
| 图片存储膨胀 | 磁盘空间 | 仅异常时上传 1 张 320x240；预留 14 天自动删除机制 |

---

## 15. 文档索引

| 文档 | 路径 | 说明 |
|------|------|------|
| 本规格书 | `docs/presence-guard/presence-guard-spec.md` | 待审批的集成规格 |
| 实现指南 | `docs/presence-guard/presence-guard-implementation-guide.md` | 详细实现思路与速查 |
| 数据库迁移 | `docs/presence-guard/create_presence_guard_tables.sql` | 完整 SQL 迁移脚本 |
| 后端服务参考 | `docs/presence-guard/PresenceGuardService-sample.ts` | PresenceGuardService 参考代码 |
| 前端 API 参考 | `docs/presence-guard/presenceApi-sample.ts` | presenceApi 参考代码 |
| Worker 参考 | `docs/presence-guard/faceDetecor-sample.worker.ts` | Web Worker 参考代码 |
| 摄像头 Hook 参考 | `docs/presence-guard/useStudyGuard-sample.ts` | useCameraStream 参考代码 |
