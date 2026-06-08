# 课程与培训记录导出功能 — 实施 Spec

> 状态：待审批  
> 编写日期：2026-06-04  
> 关联需求：课程参与学员数据导出 + 全站培训记录导出

---

## 1. 功能一：单课程学员数据导出

### 1.1 需求概述
在「课程管理 → 课程详情弹窗」的「课程参与者」区块旁新增「导出 Excel」按钮。点击后下载该课程所有目标部门学员的学习数据 Excel 文件。目标部门在课程配置中已存在（`target_departments`），无需额外筛选。

### 1.2 前端位置
- **文件**：`pages/AdminCenter.tsx`
- **插入点**：课程详情弹窗内「课程参与者」标题栏右侧（约第 7208 行 `<h4>` 之后），与标题同行添加导出按钮。

### 1.3 Excel 格式

| 行号 | A 列 | B 列 | C 列 | D 列 | E 列 | F 列 |
|------|------|------|------|------|------|------|
| 1 | 课程名称：{course.title} | （合并 B1:F1） | | | | |
| 2 | 要求学习时长：{course.duration} 分钟 | （合并 B2:F2） | | | | |
| 3 | （空行） | | | | | |
| 4 | 序号 | 姓名 | 部门 | 学习时长（分钟） | 完成状态 | 最后学习时间 |
| 5~N | 1 | 张三 | 管理部 | 12.5 | 已完成 | 2026/05/29 14:30 |
| | 2 | 李四 | 行政部 | 0 | 未开始 | — |
| | 3 | 王五 | 管理部 | 8.3 | 学习中 | 2026/05/28 09:15 |

**字段说明**：
- **学习时长（分钟）**：取该学员该课程的累计有效学习时长（秒），转换为分钟保留 1 位小数。数据源优先级：
  1. `CourseSession` 表中该学员该课程所有 session 的 `duration` 字段之和；
  2. 如无 session 记录，回退到 `UserCourseRecord.finished_duration`；
  3. 两者均为 0 则显示 `0`。
- **完成状态**：
  - `CourseProgress.status === 'completed'` 或 `UserCourseRecord.is_finished === true` → 「已完成」
  - 有学习记录但未完成 → 「学习中」
  - 目标部门下无学习记录 → 「未开始」
- **最后学习时间**：有学习记录时取 `CourseSession` 最新一条的 `startTime` 或 `UserCourseRecord.last_play_time`；「未开始」学员显示 `—`。

### 1.4 后端 API

```
GET /api/courses/:id/export-participants
```

**响应**：`Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`（文件流下载）  
**文件名**：`{course.title}_学员数据_{YYYYMMDD}.xlsx`

**数据查询逻辑**：
1. 根据 `courseId` 查询 `Course`，获取 `title`、`duration`、`target_departments`。
2. **确定目标用户范围**：
   - 若 `target_departments` 包含 `"通用"` 或为空/空数组 → 查询所有 `role = 'EMPLOYEE'` 的学员；
   - 否则 → 查询 `department IN target_departments` 的学员。
3. **合并学习记录**：
   - LEFT JOIN `CourseProgress`（userId + courseId）获取 `status`、`updatedAt`；
   - LEFT JOIN `CourseSession`（userId + courseId, status IN ['completed', 'counting_down', 'paused']）求 `SUM(duration)`；
   - LEFT JOIN `UserCourseRecord`（user_id + course_id）获取 `finished_duration`、`last_play_time`；
4. **组装数据**：按用户列表遍历，有学习记录则填实际数据，无记录则学习时长=0、状态=「未开始」。
5. **排序**：先按「已完成」→「学习中」→「未开始」分组（有记录在前，未开始在后），组内按部门、姓名排序。

**权限**：仅 `ADMIN`、`ENTERPRISE_ADMIN` 及课程作者（`course.author === req.user.name`）可访问。

---

## 2. 功能二：全站培训记录导出

### 2.1 需求概述
在「全站数据」页面（`src/components/SiteDataPage.tsx`）中新增一个「培训记录导出」功能板块。点击后下载全站所有课程的学员参与记录。

### 2.2 前端位置
- **文件**：`src/components/SiteDataDashboard.tsx`
- 在「数据概览」页面顶部（概览卡片区域上方或标题栏右侧）添加「导出全站培训记录」按钮。

### 2.3 Excel 格式

| 行号 | A 列 | B 列 | C 列 | D 列 |
|------|------|------|------|------|
| 1 | 全站培训记录导出 | （合并 B1:D1） | | |
| 2 | 导出时间：{当前日期} | （合并 B2:D2） | | |
| 3 | （空行） | | | |
| 4 | 人员姓名 | 部门 | 参与课程 | 完成时间 |
| 5~N | 张三 | 管理部 | AI科普课程 | 2026年5月29日 |
| | 李四 | 行政部 | AI科普课程 | 2026年5月28日 |
| | 王五 | 技术部 | 安全培训课程 | 未完成 |

**字段说明**：
- **人员姓名**：`User.name`
- **部门**：`User.department`
- **参与课程**：`Course.title`
- **完成时间**：
  - 已完成课程：取 `CourseProgress.completedAt`，格式化为 `YYYY年M月D日`；
  - 如 `CourseProgress` 无记录但 `UserCourseRecord.is_finished === true`，回退到 `UserCourseRecord.updatedAt`；
  - 未完成课程：显示「未完成」。

**数据来源**：合并 `CourseProgress`（倒计时模式）和 `UserCourseRecord`（传统模式）两个表的去重记录，JOIN `User` 和 `Course`。

**排序**：有完成时间的记录按完成时间 DESC 排在前，未完成的记录排在后。

### 2.4 后端 API

```
GET /api/courses/export-training-records
```

**响应**：`Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`（文件流下载）  
**文件名**：`培训记录_全站_{YYYYMMDD}.xlsx`

**数据查询逻辑**：
1. 查询 `UserCourseRecord` 全表；
2. JOIN `User`（user_id）获取 name、department；
3. JOIN `Course`（course_id）获取 title；
4. 按 `createdAt` DESC 排序；
5. 组装为 Excel 并返回。

**权限**：仅 `ADMIN` 和 `ENTERPRISE_ADMIN` 可访问。

---

## 3. 技术方案

### 3.1 新增依赖

**后端**：安装 `xlsx` 用于服务端生成 Excel 文件。

```bash
cd backend && npm install xlsx
```

> 前端 `package.json` 中已有 `xlsx: ^0.18.5`，无需重复安装。

### 3.2 涉及文件清单

| 层级 | 文件路径 | 变更类型 |
|------|----------|----------|
| 后端 | `backend/src/controllers/CourseController.ts` | 新增两个导出方法 |
| 后端 | `backend/src/routes/courseRoutes.ts` | 新增两个路由 |
| 前端 | `pages/AdminCenter.tsx` | 课程详情弹窗添加导出按钮 |
| 前端 | `services/apiService.ts` | 新增导出 API 调用方法（或复用 axios） |
| 前端 | `src/components/SiteDataDashboard.tsx` | 添加「导出全站培训记录」按钮 |

### 3.3 数据模型关系参考

```
Course --(1:N)--> CourseProgress --(N:1)--> User
Course --(1:N)--> CourseSession  --(N:1)--> User
Course --(1:N)--> UserCourseRecord --(N:1)--> User

Course.target_departments: JSONB 数组（如 ["管理部","行政部"] 或 ["通用"]）
Course.duration: INTEGER（要求学习时长，单位：分钟）
CourseSession.duration: INTEGER（实际学习时长，单位：秒）
UserCourseRecord.finished_duration: INTEGER（已看时长，单位：秒）
```

### 3.4 Excel 生成与下载机制

- 后端使用 `xlsx` 的 `utils.aoa_to_sheet` 或 `utils.json_to_sheet` 生成 worksheet；
- 使用 `xlsx.write(workbook, { bookType: 'xlsx', type: 'buffer' })` 生成 Buffer；
- Express 以 `res.setHeader('Content-Disposition', 'attachment; filename="..."')` 返回文件流；
- 前端通过 `window.open(url)` 或创建临时 `<a>` 标签触发浏览器下载，无需解析响应体。

---

## 4. 已确认事项

| 序号 | 事项 | 确认结果 |
|------|------|----------|
| 1 | 全站导出位置 | 在「数据概览」(`SiteDataDashboard`) 中添加「导出全站培训记录」按钮 |
| 2 | 学习时长数据源 | `CourseSession.duration` 求和 → 回退 `UserCourseRecord.finished_duration`，确认准确 |
| 3 | 全站导出时间字段 | 列名保持「完成时间」，已完成课程显示完成时间，未完成显示「未完成」 |
| 4 | 未开始学员排序 | 未开始学员排在有记录学员后面 |

---

## 5. 验收标准

- [ ] 课程详情弹窗中「课程参与者」标题旁出现「导出 Excel」按钮，点击后正确下载该课程学员数据；
- [ ] Excel 中第 1 行为课程名称，第 2 行为要求学习时长，第 4 行为表头；
- [ ] 目标部门下无学习记录的学员在 Excel 中显示学习时长为 0，完成状态为「未开始」；
- [ ] 全站数据页面新增「培训记录导出」入口，点击后正确下载全站培训记录；
- [ ] 全站导出 Excel 列顺序为：人员姓名、部门、参与课程、参与时间；
- [ ] 非管理员用户访问导出 API 返回 403；
- [ ] 导出文件名包含日期后缀，格式规范。
