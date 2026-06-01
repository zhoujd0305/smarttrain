# 学习在席检测（Study Presence Guard）实现清单与核心思路

> **文档日期**：2026-05-29
> **对应功能**：Study Presence Guard（SPG）/ 学习在席检测 / 防挂课学习守护
> **定位声明**：不做身份识别、不存人脸模板、不输出年龄/性别/情绪/种族；默认不上传图片，仅在异常时上传 1 张低分辨率截图供 AI 复核；检测到不在席时暂停学习计时，而非直接判定作弊。

---

## 一、实现清单（文件清单）

### 1.1 前端核心模块（`src/modules/study-guard/`）

| 文件 | 类型 | 职责 |
|------|------|------|
| `src/modules/study-guard/StudyGuardProvider.tsx` | React Context Provider | 全局在席检测状态管理。建立 Socket.io 连接、接收服务端检测任务、将摄像头流绑定到隐藏 video 元素、向子组件暴露 guard context。 |
| `src/modules/study-guard/useStudyGuard.ts` | Hook（状态机核心） | 在席检测主控状态机。管理 `IDLE → L0_CHECKING → GUARD_ACTIVE → L1_RUNNING → GUARD_PAUSED → NOT_APPLICABLE` 等状态流转；处理检测任务（L1 采样/上报/决策）；本地计时器（有效时长 + 暂停时长）；心跳定时器。 |
| `src/modules/study-guard/useCameraStream.ts` | Hook | 封装 `navigator.mediaDevices.getUserMedia`，管理摄像头权限状态（prompt / granted / denied / unavailable）和 MediaStream 生命周期。 |
| `src/modules/study-guard/useFaceDetector.ts` | Hook | 面向 React 的 MediaPipe 人脸检测封装。调用 `faceDetectorMain.ts` 的 `detectFaceFromVideo`，返回结构化检测结果。 |
| `src/modules/study-guard/services/faceDetectorMain.ts` | 服务模块 | 主线程 MediaPipe Face Detector 初始化与单帧检测。使用 `@mediapipe/tasks-vision`，模型路径 `/models/face_detection_short_range.tflite`，CPU delegate，`minDetectionConfidence: 0.6`。 |
| `src/modules/study-guard/faceDetector.worker.ts` | Web Worker | Worker 线程中的 MediaPipe 人脸检测。通过伪装 `importScripts` 让 MediaPipe 走 Worker fallback 链加载 WASM；接收 `ImageBitmap` 执行 `detectForVideo`。 |
| `src/modules/study-guard/PresenceCheckOverlay.tsx` | React 组件 | L2 主动检测弹窗。显示摄像头预览、10 秒倒计时进度条、人脸提示框；检测失败时提供重试按钮。 |
| `src/modules/study-guard/CameraPermissionModal.tsx` | React 组件 | L0 授权引导 + 隐私同意书弹窗。展示告知条款（共 4 条，第 4 条隐私敏感信息高亮），记录用户同意/拒绝。 |
| `src/modules/study-guard/PresenceIndicator.tsx` | React 组件 | 全局状态指示器（固定在页面右下角）。实时显示当前 guard 状态（GUARD_ACTIVE / GUARD_PAUSED / L1_RUNNING 等）、有效时长、暂停时长、最近一次检测通过提示。 |
| `src/modules/study-guard/usePresenceHeartbeat.ts` | Hook | 心跳发送封装。按指定间隔（默认 30 秒）通过 REST API 上报心跳数据（sessionId、pageVisible、pageFocused 等）。 |
| `src/modules/study-guard/presenceApi.ts` | API 客户端 | 前端在席检测专用 API 封装。包含：获取课程配置、上报检测结果、上传异常截图、查询 L3 结果、心跳、学习报表、同意记录、激活/关闭/恢复在席检测。 |
| `src/modules/study-guard/guardTypes.ts` | 类型定义 | 前端在席检测专用类型：`GuardStatus`、`FaceDetectionResult`、`CameraPermissionState`、`CheckTaskPayload`、`CheckResultPayload` 等。 |

### 1.2 前端集成点

| 文件 | 改动说明 |
|------|---------|
| `pages/CourseLearning.tsx` | 引入 `useStudyGuardContext` 和 `PresenceIndicator`。在「开始学习」成功后调用 `studyGuard.startSession(sessionId, courseId)`；在「结束学习」/页面卸载前调用 `studyGuard.endSession()`；页面内渲染 `<PresenceIndicator />`。 |
| `App.tsx` | 全局渲染 `StudyGuardProvider`（包裹在 Provider 栈中），以及全局状态指示器。 |
| `src/i18n/locales/zh-CN/presence.ts` | 中文在席检测文案（状态标签、弹窗文案、按钮文字等）。 |
| `src/i18n/locales/en-US/presence.ts` | 英文在席检测文案。 |

### 1.3 后端服务

| 文件 | 类型 | 职责 |
|------|------|------|
| `backend/src/controllers/PresenceGuardController.ts` | Controller | REST API 控制器。暴露：获取课程配置、上报检测结果、上传异常截图、查询 L3 结果、心跳、学习报表、同意记录（记录/撤回/查询）、激活/关闭/恢复在席检测。 |
| `backend/src/services/PresenceGuardService.ts` | Service（核心业务） | 在席检测核心业务服务。包含：创建检测任务、处理 L1/L2 上报（9 项服务端校验 + 决策）、处理 L3 图片上传、AI 复核异步触发、L3 结果查询、心跳处理、恢复会话、会话结束结算、学习报表聚合。 |
| `backend/src/services/PresenceReviewService.ts` | Service（AI 复核） | L3 AI 多模态复核服务。调用 DashScope `qwen-vl-plus`（OpenAI 兼容接口），将异常截图 base64 上传，请求模型判断 `present / absent / uncertain`；含 Prompt 版本控制（v1.0.0）、Schema 校验、8 秒超时、解析容错。 |
| `backend/src/services/ConsentService.ts` | Service（合规审计） | 用户同意记录服务。记录/撤回/查询用户在席检测同意状态；写入 `consent_records` 表留存审计。 |
| `backend/src/services/SegmentLedgerService.ts` | Service（计时账本） | 学习计时区间账本管理。创建/关闭 `active` / `pending` / `paused` 区间；支持 pending 区间转正或转暂停；会话结束时聚合计算有效时长。 |
| `backend/src/utils/presenceScheduler.ts` | 调度器 | 基于 `next_presence_check_at` 索引驱动的检测任务调度器。每 30 秒扫描一次 `course_sessions` 表中 `guardStatus='active'` 且到检测时间的会话；通过 Socket.io 向用户推送 `presence:checkTask`；计算并写入下一次随机检测时间。 |

### 1.4 后端路由

| 文件 | 说明 |
|------|------|
| `backend/src/routes/presenceRoutes.ts` | Express Router，前缀 `/api/presence`。挂载所有在席检测 REST 接口；所有路由受 `authenticateJWT` 保护；`check-report` 和 `heartbeat` 额外应用 `highFreqRateLimit` 限流。 |
| `backend/src/app.ts` | 主入口中通过 `app.use('/api/presence', presenceRoutes)` 挂载路由；Socket.io 服务端在同端口运行。 |

### 1.5 数据库模型（Sequelize）

| 文件 | 对应表 | 说明 |
|------|--------|------|
| `backend/src/models/CourseSession.ts` | `course_sessions` | 扩展字段：`effectiveDuration`、`pauseDuration`、`watchDuration`、`guardStatus`、`cameraPermission`、`anomalyCount`、`presenceConfigSnapshot`、`lastHeartbeatAt`、`nextPresenceCheckAt`、`lastPresenceCheckAt`。 |
| `backend/src/models/PresenceCheckTask.ts` | `presence_check_tasks` | 在席检测任务表。记录每次检测任务的完整生命周期：状态（pending/running/passed/failed 等）、当前阶段（L1/L2/L3）、触发原因、serverNonce、deadline、各阶段时间戳、决策结果、异常等级。 |
| `backend/src/models/PresenceCheckStageResult.ts` | `presence_check_stage_results` | 检测各阶段结果表。记录 L1/L2/L3 每阶段的上报结果：是否检测到人脸、人脸数量、置信度、有效帧数、检测器版本、客户端平台、是否超时、是否重复上报、原始上报 JSON。 |
| `backend/src/models/PresenceEvidence.ts` | `presence_evidence` | 异常图片证据表。记录 L2 失败时上传的截图：文件路径、尺寸、AI 复核状态、AI 模型、复核结果（present/absent/uncertain）、置信度、原因、复核耗时、错误码。 |
| `backend/src/models/ConsentRecord.ts` | `consent_records` | 同意记录审计表。记录用户对在席检测的同意/拒绝行为：同意书版本、文案哈希、IP、UA、来源、同意/撤回时间。 |
| `backend/src/models/StudyTimeSegment.ts` | `study_time_segments` | 计时区间账本表。以区间形式记录学习会话的计时状态：active（正常计时）/ pending（待确认）/ paused（暂停计时）；包含原因、起止时间、是否计入有效时长、区间秒数。 |
| `backend/src/models/Course.ts` | `courses` | 扩展 `presenceConfig` JSON 字段，存储每门课程的在席检测策略配置（是否启用、L1/L2/L3 参数）。 |

### 1.6 数据库迁移脚本

| 文件 | 说明 |
|------|------|
| `backend/sql/create_presence_guard_tables.sql` | 完整迁移脚本。包含：扩展 `courses` 和 `course_sessions` 表、创建 5 张新表（`presence_check_tasks`、`presence_check_stage_results`、`presence_evidence`、`consent_records`、`study_time_segments`）、创建所有必要索引（特别是 `idx_sessions_presence_due`）。 |

### 1.7 共享类型定义

| 文件 | 说明 |
|------|------|
| `types.ts` | 根目录共享类型文件。包含 `PresenceGuardConfig`、`CheckTask`、`StageResultReport`、`CheckDecision`、`PresenceReviewResult`、`LearningReport`、`StudyTimeSegmentData`、`ConsentRecordData` 等在席检测相关类型定义。 |

### 1.8 已有参考文档

| 文件 | 说明 |
|------|------|
| `docs/presence-detection-spec.md` | 用户在席检测功能开发规格书（v1.0-draft）。包含完整的需求背景、术语定义、多层过滤机制设计、数据模型、API 设计、前端模块设计、后端服务设计、开发任务清单。 |
| `docs/face-detection.md` | 原始方案讨论文档。阐述 L0~L4 四层过滤机制的设计理念、合规要求、产品定义。 |
| `docs/presence-guard-optimization-spec.md` | 优化规格文档。 |

---

## 二、核心实现思路

### 2.1 总体架构

```
React 前端
  ├─ CourseLearning（学习页面）
  ├─ StudyGuardProvider（全局状态 + Socket.io 连接）
  ├─ MediaPipe Face Detector（本地人脸检测，Web Worker 隔离）
  ├─ 摄像头授权模块（L0）
  ├─ 随机在席检测弹窗（L2）
  ├─ 页面可见性检测
  └─ 心跳上报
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

关键原则：
- **本地处理为主**：L1 全程本地处理，正常通过不上传任何图片。
- **服务端为计时唯一权威**：前端和 AI 模型只提供输入，计时决策由服务端 `PresenceGuardService` 做出。
- **最小必要**：异常时仅上传 1 张 320x240 低分辨率截图；14 天自动删除（预留）。
- **合规先行**：首次进入课程需弹窗告知并取得单独同意；同意记录写入 `consent_records` 审计留存。

### 2.2 多层过滤检测链路（L0 → L1 → L2 → L3 → L4）

#### L0：学习环境检查（启动前一次）

触发时机：用户点击「开始学习」后。

检查项与处置：
1. **浏览器支持 `navigator.mediaDevices`**：不支持则提示更换浏览器。
2. **HTTPS/localhost 安全上下文**：`getUserMedia` 要求安全上下文。
3. **摄像头设备存在**：无设备则进入「不计时模式」（仍可观看，但不记录有效时长）。
4. **摄像头已授权**：未授权则弹出授权引导；用户拒绝 → 不计时模式。
5. **用户已同意在席检测规则**：首次进入课程时弹出同意书；不同意 → 不计时模式。
6. **课程已启用在席检测**（`presenceConfig.enabled === true`）：未启用则正常学习，不执行检测。

实现位置：
- 前端：`useStudyGuard.ts` 中 `startSession()` 方法的前半段逻辑。
- UI 组件：`CameraPermissionModal.tsx`（同意书弹窗）。

#### L1：本地轻量检测（核心层，无感）

触发方式：服务端通过 Socket.io 随机下发检测任务（每 3~8 分钟随机一次，由 `presenceScheduler.ts` 控制）。

前端检测逻辑（`useStudyGuard.ts` 中 `handleCheckTask`）：
1. 收到 `presence:checkTask` 后，前端确认收到（`presence:checkAck`）。
2. 前置拦截：页面不可见（`document.hidden`）或视频暂停时直接判失败。
3. **采样 3 帧**，间隔 500ms，通过 `detect(video)` 逐帧检测人脸。
4. 每帧通过 `faceDetectorMain.ts` 调用 MediaPipe `FaceDetector.detectForVideo()` 获取结果。

通过条件（`reportL1Result` 中判定）：
- 3 帧中 **>= 2 帧** 通过。
- 单帧通过条件：`faceDetected === true` && `confidence >= 0.6` && `faceAreaRatio >= 0.05` && `faceAreaRatio <= 0.70`。
- **帧间人脸变化检测**：取所有通过帧的 bounding box 中心点，计算帧间位移比例（`moveRatio = move / videoWidth`）。若 `maxMoveRatio < 0.02`，视为静态画面（可能是海报/冻结帧），强制判失败。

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

#### L2：主动在席检测（交互层，10 秒弹窗）

> **当前实现说明**：当前代码中 L1 失败后**直接暂停计时**（`decision = 'pause'`），不再进入 L2 弹窗流程。L2/L3 的代码逻辑在 `PresenceGuardService` 中仍保留，但实际流程已简化为「L1 失败 → 直接暂停」。`PresenceCheckOverlay.tsx` 组件存在但当前未在主流程中激活使用。

原设计逻辑（规格书中）：
- L1 失败 → 弹出 10 秒倒计时遮罩（`PresenceCheckOverlay.tsx`）。
- 持续采样，Early Pass 模式下累计达到 `minValidFrames` 立即通过。
- 10 秒结束未通过 → 进入 L3。
- 通过/失败均不上传图片。

#### L3：AI 多模态复核（异常图片上传 + Qwen-VL）

触发时机：L2 失败时（当前因 L2 被跳过，此链路实际由 L1 失败后直接进入暂停，不触发 L3）。

原设计流程：
1. 前端上传 1 张 320x240 JPEG 截图（`POST /api/presence/check-evidence`）。
2. 服务端保存到 `uploads/presence-snapshots/`，写入 `presence_evidence` 表（`model_review_status = 'pending'`）。
3. **异步触发 AI 复核**（`setImmediate` + `PresenceReviewService.reviewImage()`）。
4. `PresenceReviewService` 调用 DashScope `qwen-vl-plus` API，将图片转为 base64 通过 `image_url` 传入。
5. Prompt 明确要求模型不做身份识别，只判断「是否有一个真实用户大概率在摄像头前参与学习」。
6. 模型返回三分类：`present`（在席）/ `absent`（不在席）/ `uncertain`（不确定）。
7. 服务端根据结果决策：
   - `present` → 继续计时（`decision = 'continue'`）
   - `absent` → 暂停计时（`decision = 'pause'`）
   - `uncertain` → 要求重试（`decision = 'retry'`）
8. 结果通过 Socket.io `presence:l3Result` 推送给前端。

#### L4：服务端最终计时决策

服务端是计时状态的唯一权威（`PresenceGuardService.processCheckReport`）：

| 链路结果 | 服务端决策 |
|----------|-----------|
| L1 通过 | `decision = 'continue'`，正常计时；计算并写入下一次随机检测时间。 |
| L1 失败（当前实现） | `decision = 'pause'`，关闭所有 open segment，创建 `paused` segment，`session.guardStatus = 'paused'`，`anomalyCount + 1`。 |
| L2 通过（保留逻辑） | `decision = 'continue'`，关闭 pending segment 并转正为 active。 |
| L2 失败 + L3 `present`（保留逻辑） | `decision = 'continue'`，记录轻微异常，恢复正常计时。 |
| L2 失败 + L3 `absent`（保留逻辑） | `decision = 'pause'`，从 L1 异常时刻暂停计时。 |
| L3 `uncertain`（保留逻辑） | `decision = 'retry'`，暂停计时，要求用户重新检测。 |

### 2.3 状态机

前端 `useStudyGuard.ts` 维护的状态流转：

```
IDLE
  │ 用户点击「开始学习」
  ▼
L0_CHECKING ──► 检查课程配置 / 摄像头权限 / 同意状态
  │
  ├─ 课程未启用 / 无摄像头 / 用户拒绝 ──► NOT_APPLICABLE（不计时模式）
  │
  └─ 全部通过 ──► GUARD_ACTIVE（正常计时）
                      │
                      │ 收到服务端 presence:checkTask
                      ▼
                  L1_RUNNING（本地人脸检测中）
                      │
          ┌─ 通过 ────┤
          │   上报结果，服务端 decision=continue
          │   回到 GUARD_ACTIVE
          │
          └─ 失败 ────┘
                      │
                      ▼
                  GUARD_PAUSED（计时暂停）
                      │
                      │ 用户点击「继续学习」
                      ▼
                  GUARD_ACTIVE（恢复计时）
```

状态定义（`guardTypes.ts`）：
- `IDLE`：初始状态
- `L0_CHECKING`：L0 检查中
- `GUARD_ACTIVE`：正常计时中
- `L1_RUNNING`：L1 检测执行中
- `GUARD_PAUSED`：计时已暂停
- `NOT_APPLICABLE`：该会话不适用在席检测（不计时）

### 2.4 心跳机制

前端心跳（`useStudyGuard.ts` 内建 + `usePresenceHeartbeat.ts`）：
- **频率**：每 30 秒发送一次（`GUARD_ACTIVE` 状态下）。
- **内容**：`sessionId`、`timestamp`、`pageVisible`、`pageFocused`。
- **本地计时**：前端在 `GUARD_ACTIVE` 状态时每秒自增 `effectiveDuration`；页面隐藏（`document.hidden`）时不计时。
- **心跳响应**：服务端返回当前 `effectiveDuration` 和 `pauseDuration`，前端取较大值更新（防漂移）。

服务端心跳处理（`PresenceGuardService.processHeartbeat`）：
1. 校验 session 有效性（存在且属于当前用户）。
2. 更新 `session.lastHeartbeatAt`。
3. 聚合 `study_time_segments` 计算当前有效时长和暂停时长。
4. 如果有 active 区间未关闭，加上实时增量返回。

### 2.5 检测任务调度器（`presenceScheduler.ts`）

设计模式：**基于 `next_presence_check_at` 字段的索引驱动调度**。

工作流程：
1. 每 30 秒执行一次扫描（`SCHEDULER_INTERVAL_MS`）。
2. 查询条件：`guardStatus = 'active'` AND `nextPresenceCheckAt <= NOW()`。
3. 使用索引 `idx_sessions_presence_due (guard_status, next_presence_check_at)` 保证性能。
4. 对每个到期的 session：
   - 检查心跳是否超时（超过 60 秒无心跳则记录日志）。
   - 调用 `PresenceGuardService.createCheckTask()` 创建检测任务。
   - 通过 Socket.io 向用户房间 `user_${userId}` 推送 `presence:checkTask`。
   - 在配置允许的 `checkMinIntervalSec` ~ `checkMaxIntervalSec` 范围内随机生成下一次检测时间，写入 `nextPresenceCheckAt`。

随机间隔设计：避免用户预测检测时机，防止针对性规避。

### 2.6 计时区间账本（`SegmentLedgerService`）

核心思想：**不再只靠 `course_sessions.effective_duration` 单字段即时累加，而是以区间形式记录时间线，便于审计和反查。**

区间类型：
- `active`（`counted = true`）：正常学习，计入有效时长。
- `pending`（`counted = false`）：待确认状态（L1 异常触发后、L2/L3 结果出来前）。
- `paused`（`counted = false`）：已确认暂停，不计入有效时长。

关键操作：
- `openActiveSegment(sessionId, reason)`：开启新的 active 区间（先关闭所有 open 区间）。
- `openPendingSegment(sessionId, reason)`：关闭当前 active，创建 pending 区间。
- `closePendingSegment(sessionId, counted, newReason)`：关闭 pending 区间，根据结果转为 active 或 paused，并创建下一条区间。
- `closeAllOpenSegments(sessionId)`：结束会话时关闭所有未关闭区间，计算每条区间的 `durationSec`。

聚合公式：
```
effective_duration = SUM(duration_sec) WHERE segment_type = 'active' AND counted = true
pause_duration = SUM(duration_sec) WHERE segment_type = 'paused' OR counted = false
watch_duration = SUM(duration_sec) 所有区间
```

为什么用区间账本：
- 策略可能在学习过程中被管理员修改，`presence_config_snapshot` 确保该次会话判定标准不变；区间账本确保该次会话的时间线可追溯。
- 后续报表、审计、申诉复核都更可靠。
- 支持「从 L1 异常触发时刻起暂停计时」的精确反追溯。

### 2.7 服务端 9 项校验（`processCheckReport`）

前端上报 L1/L2 结果时，服务端执行以下防伪校验：

1. **session 存在且属于当前用户**：`session.userId === userId`。
2. **checkTask 存在且属于当前 session**：`checkTask.sessionId === sessionId`。
3. **任务状态可处理**：`checkTask.status` 属于 `pending` / `running`。
4. **stage 转移合法性**：上报的 stage 必须与 `checkTask.currentStage` 匹配。
5. **deadline 检查**：允许 5 秒宽限期，超时标记 `isLate`。
6. **serverNonce 匹配**：防止伪造上报。
7. **幂等性校验**：同一 `checkId` + `stage` 不允许多次成功上报（防重放）。
8. **clientResultId 未处理过**：额外幂等保护。
9. **capturedAtClient 仅作参考**：计时和决策以服务端时间为准。

### 2.8 MediaPipe 人脸检测集成

技术选型：`@mediapipe/tasks-vision` 的 `FaceDetector`。

模型配置：
- 模型文件：`/models/face_detection_short_range.tflite`（约 1.5MB）
- WASM 路径：`/mediapipe/wasm`
- Delegate：`CPU`（Web 端稳定）
- 运行模式：`VIDEO`
- 最小检测置信度：`0.6`

Worker 隔离：
- `faceDetector.worker.ts` 在独立 Worker 线程中运行 MediaPipe。
- 通过 `ImageBitmap` 传递视频帧，避免主线程阻塞。
- Worker 中伪装 `importScripts` 为 function，让 MediaPipe 走 `self.import` fallback 链加载模块。

主线程预加载：
- `useStudyGuard.ts` 中在状态变为 `GUARD_ACTIVE` 时预初始化 FaceDetector，减少首次检测延迟。

### 2.9 合规与隐私设计

告知与同意：
- 首次进入启用 SPG 的课程时弹出同意书（`CameraPermissionModal.tsx`）。
- 文案明确说明用途、上传场景、撤回方式。
- 用户点击「同意并继续」后，通过 `presenceApi.recordConsent()` 写入 `consent_records`。
- 用户点击「拒绝（不计时）」后，该课程进入不计时模式。

数据最小化：

| 场景 | 是否上传图片 | 是否保存图片 | 保留期限 |
|------|------------|------------|---------|
| L1 通过 | 否 | 否 | — |
| L2 通过 | 否 | 否 | — |
| L2 失败 → L3 | 是（1 张） | 是 | 14 天（预留） |
| L3 `present` | 已上传 | 已保存 | 14 天 |

图片安全处理：
- 分辨率压缩至 320x240。
- 去除 EXIF。
- HTTPS 传输。
- 存储路径不对外直接暴露。

用户撤回同意：
- 在个人中心可撤回摄像头授权。
- 撤回后当前会话立即结束（若正在进行），后续课程进入不计时模式。
- 历史已产生的有效时长不追溯扣除。

### 2.10 学习报表

`PresenceGuardService.getLearningReport()` 聚合数据：

用户端展示指标：
- 总学习时长
- 有效学习时长
- 暂停时长
- 在席检测次数
- 通过次数 / 失败次数
- 异常次数
- 风险等级（low / medium / high）

风险等级算法：
- `anomalyCount >= 3` 或失败率 > 50% → `high`
- `anomalyCount >= 1` 或失败率 > 20% → `medium`
- 其他 → `low`

管理员端展示：
- 课程维度：平均有效时长、暂停比例、异常率
- 用户维度：总检测次数、异常次数、风险等级
- 会话维度：单次学习会话时间线（绿色=计时中，红色=暂停中）
- 合规审计：`consent_records` 查询

### 2.11 恢复机制

当计时被暂停后（`GUARD_PAUSED`），用户可点击「继续学习」恢复：
1. 前端调用 `presenceApi.resume(sessionId)`。
2. 服务端 `resumeSession`：校验 session 状态为 `paused`；关闭所有 open segment；重新开启 `active` segment；安排下一次随机检测时间；返回 `guardStatus = 'active'`。
3. 前端状态机从 `GUARD_PAUSED` 恢复为 `GUARD_ACTIVE`，继续本地计时。

### 2.12 环境变量

```env
# backend/.env
DASHSCOPE_API_KEY=xxx              # 复用现有值
PRESENCE_REVIEW_MODEL=qwen-vl-plus # L3 AI 复核模型
PRESENCE_SCHEDULER_INTERVAL_MS=30000 # 调度器扫描间隔
```

---

## 三、关键文件速查索引

| 关注点 | 推荐查看文件 |
|--------|-------------|
| 前端状态机核心 | `src/modules/study-guard/useStudyGuard.ts` |
| Socket.io 连接与任务接收 | `src/modules/study-guard/StudyGuardProvider.tsx` |
| 人脸检测（主线程） | `src/modules/study-guard/services/faceDetectorMain.ts` |
| 人脸检测（Worker） | `src/modules/study-guard/faceDetector.worker.ts` |
| L2 弹窗 UI | `src/modules/study-guard/PresenceCheckOverlay.tsx` |
| 同意书弹窗 UI | `src/modules/study-guard/CameraPermissionModal.tsx` |
| 状态指示器 | `src/modules/study-guard/PresenceIndicator.tsx` |
| 前端 API 封装 | `src/modules/study-guard/presenceApi.ts` |
| 服务端核心业务 | `backend/src/services/PresenceGuardService.ts` |
| AI 复核服务 | `backend/src/services/PresenceReviewService.ts` |
| 计时区间账本 | `backend/src/services/SegmentLedgerService.ts` |
| 检测任务调度器 | `backend/src/utils/presenceScheduler.ts` |
| REST 控制器 | `backend/src/controllers/PresenceGuardController.ts` |
| 路由定义 | `backend/src/routes/presenceRoutes.ts` |
| 数据库迁移 | `backend/sql/create_presence_guard_tables.sql` |
| 共享类型 | `types.ts` |
| 前端集成点 | `pages/CourseLearning.tsx` |
| 完整规格书 | `docs/presence-detection-spec.md` |
