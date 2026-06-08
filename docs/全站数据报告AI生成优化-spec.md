# 全站数据报告AI生成优化 Spec

## 1. 背景与问题

当前全站数据分析报告和考情分析报告的AI生成功能存在三方面问题：

1. **报告对象定位错误**：AI被设定为「培训平台运营专家」，报告内容聚焦平台运营视角（积分、社区、用户留存），而非企业培训管理视角。实际阅读报告的受众是**培训管理团队/人力资源部**，需要看到的是培训效果、覆盖率和合规达标情况。
2. **数据存在明显偏差**：多个统计指标计算逻辑有误或缺失，导致传给AI的数据不准确，AI基于错误数据生成的分析结论自然失真。
3. **报告内容不符合培训管理需求**：缺少培训覆盖率、完成率、人均达标率等核心指标，却包含积分商城、社区互动等与培训管理弱相关的维度。

## 2. 需求目标

1. **重新定义报告对象**：将AI角色和报告视角从「平台运营」全面转向「企业培训管理」。
2. **修正所有数据偏差**：确保每一个传入AI的指标都有准确的计算逻辑和统一的时间口径。
3. **提供真实环比数据**：不再让AI「估算」对比，而是在Prompt中传入真实的上一周期数据。
4. **重构报告内容模块**：移除弱相关维度（积分激励、社区互动），新增培训管理核心维度（覆盖率、完成率、合规达标、部门效能对比）。
5. **同步优化考情报告**：修正错题统计逻辑，调整报告视角与语言风格。

## 3. 方案设计

### 3.1 数据层优化（全站报告）

#### 3.1.1 修正数据偏差

| 问题 | 位置 | 现状 | 修正方案 |
|------|------|------|----------|
| 平均会话时长为写死值 | `prepareUserActivityData` | `avgSessionDuration = 15` | 基于 `CourseSession.duration` 计算真实平均值 |
| 考试明细未按时间过滤 | `prepareExamStats` 第517行 | `ExamResult.findAll({ where: { examId } })` 无时间过滤 | 增加 `createdAt BETWEEN [startDate, endDate]` |
| 活跃用户口径混乱 | `prepareUserActivityData` | `activeUsers` 基于登录日志，`activeLearners` 基于学习会话 | 统一命名：登录活跃、学习活跃分开统计，Prompt中明确标注定义 |
| 环比数据缺失 | `buildReportPrompt` | 让AI「估算与上周对比」 | 新增 `prepareComparisonData` 方法，传入真实的上一周期数据 |
| 课程完成数口径 | `prepareLearningStats` | 按 `last_play_time` 过滤 | 统一按 `completedAt` 或 `updatedAt` 过滤，并明确口径 |

#### 3.1.2 新增培训管理核心指标

新增以下数据统计并传入Prompt：

| 新增指标 | 计算逻辑 | 用途 |
|----------|----------|------|
| 培训覆盖率 | `有学习记录人数 / 总用户数` | 衡量培训推广渗透程度 |
| 课程完成率 | `周期内完成课程数 / 周期内开始学习课程数` | 衡量学习转化效果 |
| 人均学习时长 | `总学习时长 / 有学习记录人数` | 衡量学员平均投入程度 |
| 学习达标率 | `学习时长达标人数 / 有学习记录人数`（可设定达标线，如30分钟/周） | 衡量学习质量 |
| 应考/实考/缺考人数 | `分配考试总人数 / 实际参考人数 / 缺考人数` | 衡量考试组织执行情况 |
| 部门培训效能综合排名 | 按学习完成率、考试通过率、人均时长加权计算 | 为管理者提供部门间对比 |
| 培训进度预警名单 | 学习时长为0或远低于部门平均的学员列表 | 识别需要跟进的学员 |

#### 3.1.3 调整/移除的指标

| 指标 | 处理方式 | 原因 |
|------|----------|------|
| 积分发放/消费 | 从核心模块移除，如保留则作为附录简要提及 | 培训管理团队不直接关注积分商城运营 |
| 积分订单数 | 移除 | 与培训管理无关 |
| 社区新帖子数/互动数 | 移除 | 与培训效果评估弱相关 |
| 平均会话时长（写死的15分钟） | 修正为真实计算 | 数据失真 |

### 3.2 Prompt重构方案（全站报告）

#### 3.2.1 AI系统角色变更

**旧角色**：
> 你是一位资深的数据分析师和培训平台运营专家，擅长分析教育培训平台的运营数据并生成专业的数据分析报告。

**新角色**：
> 你是一位资深的企业培训管理顾问，擅长从培训效果评估、学习行为分析和组织发展视角解读数据，为培训管理团队和人力资源部门提供 actionable 的培训管理洞察。

#### 3.2.2 任务指令变更

**旧指令**：
> 请基于以上全站运营数据，生成一份专业的数据分析周报。

**新指令**：
> 请基于以上企业培训数据，生成一份面向培训管理团队的全站培训效果分析报告。

#### 3.2.3 报告模块重构

| 旧模块 | 新模块 | 变化说明 |
|--------|--------|----------|
| 执行摘要 | 执行摘要 | 保留，但聚焦培训关键发现而非运营指标 |
| 用户活跃度分析 | 培训参与与覆盖分析 | 从「登录/留存」转向「培训覆盖率、学习参与率」 |
| 学习情况深度分析 | 学习效果与完成度分析 | 增加完成率、达标率、人均时长 |
| 考试效果评估 | 培训考核与达标分析 | 增加应考/实考/缺考分析、合规达标评估 |
| 积分激励效果 | ~~移除~~ | |
| 部门对比分析 | 部门培训效能对比 | 改为加权综合排名，更科学 |
| 问题识别与风险预警 | 培训风险与合规预警 | 增加培训进度滞后、缺考风险 |
| 运营建议 | 培训管理行动建议 | 从运营策略转向具体培训管理动作 |
| ~~社区互动分析~~ | 新增：培训进度跟踪与跟进名单 | 识别需要HR/主管介入的学员 |

#### 3.2.4 Prompt数据结构扩展

在传给AI的数据中增加 `comparisonData`（环比数据）和 `trainingManagementMetrics`（培训管理指标）：

```typescript
interface WeeklyAnalysisInput {
  startDate: Date;
  endDate: Date;
  // 环比数据（上一周期）
  comparisonData: {
    prevStartDate: Date;
    prevEndDate: Date;
    userActivity: { ... };
    learningStats: { ... };
    examStats: { ... };
    trainingManagementMetrics: { ... };
  };
  // 现有数据...
  userActivity: { ... };
  learningStats: { ... };
  examStats: { ... };
  // 新增培训管理核心指标
  trainingManagementMetrics: {
    trainingCoverageRate: number;      // 培训覆盖率
    courseCompletionRate: number;      // 课程完成率
    avgLearningDurationPerPerson: number; // 人均学习时长
    learningComplianceRate: number;    // 学习达标率
    examAttendanceRate: number;        // 考试参考率
    examAbsenceCount: number;          // 缺考人数
    departmentRanking: Array<{ department: string; compositeScore: number; rank: number }>;
    atRiskLearners: Array<{ userId: string; userName: string; department: string; reason: string }>;
  };
  // 移除：pointStats, communityStats
}
```

### 3.3 考情报告优化

#### 3.3.1 数据修正

| 问题 | 位置 | 修正方案 |
|------|------|----------|
| 错题判断字符串比较 | `prepareSingleExamAnalysis` | 多选题改用「选项集合比较」（解析字符串为数组后排序比较） |
| 考试结果无时间过滤 | `prepareSingleExamAnalysis` | 增加 `createdAt` 时间范围过滤，避免混入历史数据 |

#### 3.3.2 Prompt视角调整

- 系统角色从「教育数据分析师」微调为「企业培训效果评估专家」
- 报告中「管理员」统一改为「培训管理团队」
- 培训建议从「如何改进考试内容」转向「如何针对性提升员工能力」
- 增加「能力差距分析」模块，将错题分布与岗位能力要求关联

## 4. 具体改动细节

### 4.1 `SiteAnalysisReportService.ts`

#### 4.1.1 新增/修改数据结构

```typescript
// 新增培训管理指标接口
interface TrainingManagementMetrics {
  trainingCoverageRate: number;        // 培训覆盖率：有学习记录人数 / 总用户数
  courseCompletionRate: number;        // 课程完成率：周期内完成课程数 / 周期内开始学习课程数
  avgLearningDurationPerPerson: number; // 人均学习时长：总学习时长 / 有学习记录人数
  learningComplianceRate: number;      // 学习达标率：时长达标人数 / 有学习记录人数（达标线：30分钟/周、120分钟/月、360分钟/季）
  examAttendanceRate: number;          // 考试参考率：实际参考人数 / 应考人数
  examAbsenceCount: number;            // 缺考人数
  departmentRanking: Array<{
    department: string;
    compositeScore: number;
    rank: number;
    completionRate: number;
    passRate: number;
    avgDuration: number;
  }>;
  atRiskLearners: Array<{
    userId: string;
    userName: string;
    department: string;
    reason: string;
  }>;
}

// WeeklyAnalysisInput 扩展
interface WeeklyAnalysisInput {
  startDate: Date;
  endDate: Date;
  userActivity: { ... };
  learningStats: { ... };
  examStats: { ... };
  trainingManagementMetrics: TrainingManagementMetrics;
  comparisonData: ComparisonData | null; // 环比数据
}

// 环比数据接口
interface ComparisonData {
  prevStartDate: Date;
  prevEndDate: Date;
  userActivity: { totalUsers; activeUsers; newUsers; loginCount };
  learningStats: { totalLearningDuration; activeLearners; courseCompletions };
  examStats: { totalParticipants; avgScore; avgPassRate };
  trainingManagementMetrics: { trainingCoverageRate; courseCompletionRate; avgLearningDurationPerPerson; learningComplianceRate };
}
```

#### 4.1.2 `prepareUserActivityData` 修正

**修正平均会话时长计算**：

```typescript
// 旧代码：
const avgSessionDuration = 15; // 默认15分钟

// 新代码：
const sessionDurations = await CourseSession.findAll({
  attributes: ['duration'],
  where: {
    duration: { [Op.gt]: 0 },
    createdAt: { [Op.between]: [startDate, endDate] },
  },
  raw: true,
});
const avgSessionDuration = sessionDurations.length > 0
  ? sessionDurations.reduce((sum, s) => sum + (s.duration || 0), 0) / sessionDurations.length / 60
  : 0;
```

**拆分活跃用户口径**：

```typescript
// 登录活跃（原有逻辑）
const loginActiveUsers = await SystemLog.count({...});

// 学习活跃（新增）
const learningActiveUsers = await CourseSession.count({
  distinct: true,
  col: 'user_id',
  where: { createdAt: { [Op.between]: [startDate, endDate] } },
});
```

#### 4.1.3 `prepareExamStats` 修正考试明细过滤

```typescript
// 旧代码（第517行）：
const results = await ExamResult.findAll({ where: { examId: exam.id } });

// 新代码：
const results = await ExamResult.findAll({
  where: {
    examId: exam.id,
    createdAt: { [Op.between]: [startDate, endDate] },
  },
});
```

#### 4.1.4 新增 `prepareTrainingManagementMetrics`

```typescript
private async prepareTrainingManagementMetrics(startDate: Date, endDate: Date) {
  const totalUsers = await User.count();

  // 有学习记录人数（去重）
  const learnersWithRecords = await CourseSession.count({
    distinct: true,
    col: 'user_id',
    where: { createdAt: { [Op.between]: [startDate, endDate] } },
  });

  // 培训覆盖率
  const trainingCoverageRate = totalUsers > 0 ? learnersWithRecords / totalUsers : 0;

  // 周期内开始学习的课程数（user_id + course_id 去重组合）
  const startedCourseRecords = await CourseSession.findAll({
    attributes: ['userId', 'courseId'],
    where: { createdAt: { [Op.between]: [startDate, endDate] } },
    group: ['user_id', 'course_id'],
    raw: true,
  });
  const startedCount = startedCourseRecords.length;

  // 周期内完成课程数
  const completedCount = await UserCourseRecord.count({
    where: {
      isFinished: true,
      completedAt: { [Op.between]: [startDate, endDate] },
    },
  });

  // 课程完成率
  const courseCompletionRate = startedCount > 0 ? completedCount / startedCount : 0;

  // 人均学习时长
  const totalDuration = await CourseSession.sum('duration', {
    where: { createdAt: { [Op.between]: [startDate, endDate] } },
  }) || 0;
  const avgLearningDurationPerPerson = learnersWithRecords > 0
    ? totalDuration / learnersWithRecords
    : 0;

  // 学习达标率（达标线按报告类型：周30min、月120min、季360min）
  const complianceThreshold = this.getComplianceThreshold(reportType);
  const userDurations = await CourseSession.findAll({
    attributes: ['userId', [Sequelize.fn('SUM', Sequelize.col('duration')), 'totalDuration']],
    where: { createdAt: { [Op.between]: [startDate, endDate] } },
    group: ['user_id'],
    raw: true,
  });
  const compliantCount = userDurations.filter((u: any) => (u.totalDuration || 0) >= complianceThreshold).length;
  const learningComplianceRate = learnersWithRecords > 0 ? compliantCount / learnersWithRecords : 0;

  // 考试应考/实考/缺考（基于周期内有 exam_results 的考试对应的应考人数 vs 实考人数）
  // 注：此处需要结合业务逻辑，如果系统有「考试分配」表则按分配表统计，否则按所有用户为应考对象
  const periodExams = await Exam.findAll({
    where: { createdAt: { [Op.between]: [startDate, endDate] } },
    attributes: ['id'],
    raw: true,
  });
  const periodExamIds = periodExams.map(e => e.id);
  const examResults = await ExamResult.findAll({
    where: {
      examId: { [Op.in]: periodExamIds },
      createdAt: { [Op.between]: [startDate, endDate] },
    },
  });
  const uniqueParticipants = new Set(examResults.map(r => r.userId)).size;
  const examAttendanceRate = totalUsers > 0 ? uniqueParticipants / totalUsers : 0;
  const examAbsenceCount = totalUsers - uniqueParticipants;

  // 部门培训效能排名（加权综合）
  const departmentRanking = await this.calculateDepartmentRanking(startDate, endDate);

  // 培训进度预警名单（学习时长为0或远低于平均）
  const atRiskLearners = await this.identifyAtRiskLearners(startDate, endDate, avgLearningDurationPerPerson);

  return {
    trainingCoverageRate,
    courseCompletionRate,
    avgLearningDurationPerPerson,
    learningComplianceRate,
    examAttendanceRate,
    examAbsenceCount,
    departmentRanking,
    atRiskLearners,
  };
}
```

**部门效能排名计算逻辑**：

```typescript
private async calculateDepartmentRanking(startDate: Date, endDate: Date) {
  // 获取所有部门
  const users = await User.findAll({ attributes: ['id', 'department'], raw: true });
  const departments = [...new Set(users.map(u => u.department || '未分配'))];

  const rankings = await Promise.all(
    departments.map(async (dept) => {
      const deptUsers = users.filter(u => (u.department || '未分配') === dept).map(u => u.id);

      // 部门学习完成率
      const deptStarted = await CourseSession.count({
        distinct: true,
        col: 'course_id',
        where: {
          userId: { [Op.in]: deptUsers },
          createdAt: { [Op.between]: [startDate, endDate] },
        },
      });
      const deptCompleted = await UserCourseRecord.count({
        where: {
          userId: { [Op.in]: deptUsers },
          isFinished: true,
          completedAt: { [Op.between]: [startDate, endDate] },
        },
      });
      const completionRate = deptStarted > 0 ? deptCompleted / deptStarted : 0;

      // 部门考试通过率
      const deptExamResults = await ExamResult.findAll({
        where: {
          userId: { [Op.in]: deptUsers },
          createdAt: { [Op.between]: [startDate, endDate] },
        },
      });
      const passRate = deptExamResults.length > 0
        ? deptExamResults.filter(r => r.isPassed).length / deptExamResults.length
        : 0;

      // 部门人均学习时长
      const deptDuration = await CourseSession.sum('duration', {
        where: {
          userId: { [Op.in]: deptUsers },
          createdAt: { [Op.between]: [startDate, endDate] },
        },
      }) || 0;
      const avgDuration = deptUsers.length > 0 ? deptDuration / deptUsers.length : 0;

      // 综合得分：完成率40% + 通过率30% + 人均时长标准化30%
      const durationScore = Math.min(avgDuration / 3600, 1); // 标准化到1小时为满分
      const compositeScore = completionRate * 0.4 + passRate * 0.3 + durationScore * 0.3;

      return { department: dept, compositeScore, completionRate, passRate, avgDuration };
    })
  );

  return rankings
    .sort((a, b) => b.compositeScore - a.compositeScore)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}
```

#### 4.1.5 新增 `prepareComparisonData`

```typescript
private async prepareComparisonData(
  reportType: 'weekly' | 'monthly' | 'quarterly',
  startDate: Date,
  endDate: Date
): Promise<ComparisonData | null> {
  const periodDays = (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);
  const prevEndDate = new Date(startDate);
  const prevStartDate = new Date(startDate);
  prevStartDate.setDate(prevStartDate.getDate() - periodDays);

  // 如果上一周期数据跨越了系统最早数据，则返回null
  // （实际实现中可根据需要处理边界情况）

  const [userActivity, learningStats, examStats, trainingMetrics] = await Promise.all([
    this.prepareUserActivityData(prevStartDate, prevEndDate),
    this.prepareLearningStats(prevStartDate, prevEndDate),
    this.prepareExamStats(prevStartDate, prevEndDate),
    this.prepareTrainingManagementMetrics(prevStartDate, prevEndDate),
  ]);

  return {
    prevStartDate,
    prevEndDate,
    userActivity: {
      totalUsers: userActivity.totalUsers,
      activeUsers: userActivity.activeUsers,
      newUsers: userActivity.newUsers,
      loginCount: userActivity.loginCount,
    },
    learningStats: {
      totalLearningDuration: learningStats.totalLearningDuration,
      activeLearners: learningStats.activeLearners,
      courseCompletions: learningStats.courseCompletions,
    },
    examStats: {
      totalParticipants: examStats.totalParticipants,
      avgScore: examStats.avgScore,
      avgPassRate: examStats.avgPassRate,
    },
    trainingManagementMetrics: {
      trainingCoverageRate: trainingMetrics.trainingCoverageRate,
      courseCompletionRate: trainingMetrics.courseCompletionRate,
      avgLearningDurationPerPerson: trainingMetrics.avgLearningDurationPerPerson,
      learningComplianceRate: trainingMetrics.learningComplianceRate,
    },
  };
}
```

#### 4.1.6 `buildReportPrompt` 重构

**系统角色**：
```
你是一位资深的企业培训管理顾问，擅长从培训效果评估、学习行为分析和组织发展视角解读数据。你的报告面向培训管理团队和人力资源部门，帮助他们了解培训项目的执行效果、识别培训短板、制定针对性的培训管理行动方案。
```

**任务指令**：
```
请基于以上企业培训数据，生成一份面向培训管理团队的全站培训效果分析报告。
```

**数据区块调整**：

```
## 一、培训参与与覆盖分析
- 总员工数: X人
- 周期内登录活跃: X人
- 周期内学习活跃: X人（有实际学习行为）
- 培训覆盖率: X%
- 新注册用户: X人
- 登录次数: X次

## 二、学习效果与完成度分析
- 总学习时长: X
- 学习会话数: X次
- 人均学习时长: X
- 课程完成数: X个
- 课程完成率: X%
- 学习达标率: X%
- 活跃学习人数: X人

## 三、培训考核与达标分析
- 周期内考试数: X场
- 应考人数: X人
- 实考人数: X人
- 缺考人数: X人
- 考试参考率: X%
- 平均分数: X分
- 平均通过率: X%

## 四、部门培训效能对比
[部门排名表格]

## 五、培训进度预警
[需要跟进的学员名单]

## 六、环比数据对比（上一周期：X至X）
[真实环比数据，供AI进行对比分析]
```

**输出模块调整**：

```
### 1. 执行摘要
- 本期培训关键指标概览
- 与上一周期的真实数据对比（变化幅度）
- 需要培训管理团队关注的核心发现

### 2. 培训参与与覆盖分析
- 培训覆盖率分析
- 登录活跃 vs 学习活跃差异分析
- 新员工培训接入情况

### 3. 学习效果与完成度分析
- 学习时长与参与度分析
- 课程完成率与达标率分析
- 热门课程与冷门课程分析
- 学习行为模式洞察

### 4. 培训考核与达标分析
- 考试参与情况（应考/实考/缺考）
- 各部门考试表现对比
- 考核质量与难度分析

### 5. 部门培训效能对比
- 各部门综合效能排名
- 优势部门经验总结
- 落后部门原因分析与改进建议

### 6. 培训风险与合规预警
- 培训进度滞后的学员/部门
- 缺考风险预警
- 学习合规不达标预警

### 7. 培训管理行动建议
- 短期行动（本周内可执行）
- 中期优化（本月内推进）
- 长期规划（季度层面）

### 8. 需要跟进的人员名单
- 学习时长为0或未达标的学员
- 缺考或考试未通过的学员
- 具体跟进建议

### 9. 完整报告正文
[Markdown格式完整报告]
```

**analysisData结构调整**：

```json
{
  "reportContent": "...",
  "analysisData": {
    "summary": { "keyMetrics": [...], "highlights": [...], "concerns": [...] },
    "participation": { "trainingCoverageRate": 0.85, "loginActive": 120, "learningActive": 98, "newUsers": 5 },
    "learning": { "totalDuration": 36000, "completionRate": 0.72, "complianceRate": 0.68, "avgDurationPerPerson": 367 },
    "exam": { "totalExams": 3, "attendanceRate": 0.92, "absenceCount": 8, "avgPassRate": 0.78 },
    "departmentRanking": [{ "department": "...", "compositeScore": 85, "rank": 1 }],
    "atRiskLearners": [{ "userId": "...", "userName": "...", "department": "...", "reason": "..." }],
    "comparison": { "coverageChange": "+5%", "completionChange": "+3%", "complianceChange": "-2%" },
    "risks": [...],
    "recommendations": { "shortTerm": [...], "mediumTerm": [...], "longTerm": [...] }
  }
}
```

### 4.2 `ExamAnalysisReportService.ts`

#### 4.2.1 错题判断逻辑修正

```typescript
// 旧代码（简单字符串比较）：
if (answers[question.id] !== question.correctAnswer) {
  wrongCount++;
}

// 新代码（支持多选题集合比较）：
const userAnswer = answers[question.id];
const correctAnswer = question.correctAnswer;

let isWrong = false;
if (question.questionType === 'multiple') {
  // 多选题：解析为数组后排序比较
  const userSet = new Set((userAnswer || '').split(/[,，]/).map(s => s.trim()).filter(Boolean));
  const correctSet = new Set((correctAnswer || '').split(/[,，]/).map(s => s.trim()).filter(Boolean));
  isWrong = userSet.size !== correctSet.size || ![...userSet].every(a => correctSet.has(a));
} else {
  isWrong = String(userAnswer || '').trim() !== String(correctAnswer || '').trim();
}

if (isWrong) {
  wrongCount++;
}
```

#### 4.2.2 考试结果增加时间过滤

```typescript
// 在 prepareSingleExamAnalysis 中：
const examResults = await ExamResult.findAll({
  where: {
    examId,
    // 新增：如果报告有时间范围，应增加时间过滤
    // createdAt: { [Op.between]: [startDate, endDate] },
  },
});
```

> 注：考情报告当前没有时间范围参数，均为全量分析。如需增加时间过滤，需同步修改前端传参和数据库模型。本次优化中，如果考试时间跨度过大，建议在Prompt中说明「以下数据统计截至报告生成时」。

#### 4.2.3 Prompt视角调整

**系统角色**：
```
你是一位资深的企业培训效果评估专家，擅长分析考试数据、识别员工能力差距，并为培训管理团队提供针对性的能力提升建议。
```

**任务要求调整**：
- 将「管理员」统一改为「培训管理团队」
- 「培训建议」从「改进考试内容」转向「如何提升员工对应能力」
- 增加「能力差距分析」：将错题分布与岗位能力要求关联，指出哪些能力维度存在短板

### 4.3 前端组件调整

#### 4.3.1 `SiteAnalysisReportModal.tsx`

- 报告生成说明文案调整：
  ```
  • 全站培训效果报告包含：培训覆盖率、学习完成度、考试达标情况、部门效能对比、培训风险预警等
  • 报告生成时间约为30-60秒，请耐心等待
  • 生成的报告支持 Markdown 格式查看与下载
  ```

- 弹窗标题从「生成全站数据分析报告」改为「生成全站培训效果分析报告」

#### 4.3.2 `SiteAnalysisReportManager.tsx`

- 报告列表展示字段调整：移除与积分/社区相关的预览指标
- 报告详情页标题与模块名称同步更新

## 5. 兼容性说明

| 项目 | 说明 |
|------|------|
| API接口路径 | 保持不变（`/api/site-analysis-reports`、`/api/exam-analysis-reports`） |
| 请求参数 | 全站报告接口增加 `prevPeriodData` 为内部计算，不改变接口签名 |
| 响应结构 | `analysisData` 字段内部结构调整，新增 `participation`、`trainingManagementMetrics`、`comparison` 等字段；移除 `points`、`community` 相关字段 |
| 数据库 | 不新增字段、不修改表结构，纯查询逻辑调整 |
| 历史报告 | 已生成的历史报告不受影响，仅新报告使用新逻辑 |

## 6. 测试要点

### 6.1 数据准确性验证

1. **平均会话时长**：验证 `avgSessionDuration` 不再为15，而是基于真实 `CourseSession.duration` 计算。
2. **考试明细时间过滤**：选择一个有历史考试数据的周期，验证「各考试详细数据」中的参与人数之和等于「总参与人次」。
3. **培训覆盖率**：`有学习记录人数 / 总用户数`，手动抽样验证。
4. **课程完成率**：`周期内完成课程数 / 周期内开始学习课程数`，确认分子分母口径一致。
5. **学习达标率**：设定不同报告类型的达标线，手动计算几个用户的学习时长验证。
6. **部门效能排名**：手动计算一个部门的完成率、通过率、人均时长，验证综合得分公式。
7. **环比数据**：验证 `comparisonData` 中的上一周期起止日期正确，且各指标计算逻辑与本期一致。

### 6.2 Prompt输出验证

8. 生成报告后，检查AI输出中是否：
   - 不再出现「运营」「平台运营」等词汇
   - 出现「培训管理」「培训效果」「培训覆盖率」「合规达标」等词汇
   - 包含真实的环比对比数据（如「较上周增长5%」）而非估算
   - 包含「需要跟进的人员名单」模块

### 6.3 考情报告验证

9. 准备一道多选题，分别测试：
   - 答案顺序不同但选项相同的情况（如 "A,B" vs "B,A"）应判定为正确
   - 漏选/多选应判定为错误
10. 验证单选题和判断题的错题统计不受影响。

### 6.4 边界情况

11. 零数据场景：当周期内无任何学习/考试数据时，报告应正常生成且给出「本期暂无培训数据」的合理说明。
12. 大周期（季报）场景：验证90天的DAU计算性能和数据准确性。
