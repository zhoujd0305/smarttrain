# 课程KS数据检查与修复功能 Spec

## 1. 功能背景与目标

在课程管理后台中，课程与KS（KnowledgeStack）知识库之间的数据同步可能出现以下问题：
- 课程 `ksFolderId` 错误指向根文件夹或无效ID
- 课程文档未上传到KS或上传到了错误位置
- 文档上传状态异常

本功能为课程管理员提供一个**一键检查 + 一键修复**的入口，通过可视化的弹窗界面完成KS数据一致性检查与修复，无需手动执行后端脚本。

---

## 2. 入口位置与UI设计

### 2.1 入口按钮

**位置**：课程管理页面（Course Management）右上角，紧邻现有操作按钮组。

**样式**：
- 形状：圆形按钮
- 尺寸：直径 `32px`
- 背景色：`#3b82f6`（蓝色主色调）
- 文字：`检查`（白色，字号 `12px`，居中）
- Hover：背景色变为 `#2563eb`，显示 Tooltip `KS 数据检查与修复`
- 与周围按钮间距：`8px`

```
┌─────────────────────────────────────────────────┐
│ 课程管理                              [检查] [+新增] │
└─────────────────────────────────────────────────┘
```

### 2.2 弹窗（Modal）

**标题**：`KS 数据检查与修复`

**尺寸**：
- 宽度：`640px`
- 最小高度：`400px`
- 最大高度：`80vh`（超出时内容区滚动）
- 位置：屏幕居中

**布局**：
```
┌────────────────────────────────────────┐
│  KS 数据检查与修复                [×]   │
├────────────────────────────────────────┤
│                                        │
│  说明：                                │
│  点击「异常检查」扫描所有课程与KS      │
│  知识库的数据同步状态。                │
│                                        │
│  ┌──────────────┐  ┌──────────────┐   │
│  │  异常检查    │  │  异常修复    │   │
│  │  (主按钮)    │  │  (禁用灰色)  │   │
│  └──────────────┘  └──────────────┘   │
│                                        │
│  ───────────────────────────────────── │
│  报告区域（初始为空）                   │
│                                        │
└────────────────────────────────────────┘
```

**组件规范**：

| 元素 | 说明 |
|------|------|
| 说明文字 | 灰色 `#6b7280`，字号 `14px`，行高 `1.6` |
| 操作按钮区 | 两个按钮横向居中排列，间距 `16px` |
| 异常检查按钮 | 主按钮样式（蓝色背景，白色文字），尺寸 `120px × 40px`，圆角 `8px` |
| 异常修复按钮 | 默认禁用状态：灰色背景 `#d1d5db`，灰色文字 `#9ca3af`，尺寸同左 |
| 报告区域 | 白色背景，灰色边框 `#e5e7eb`，圆角 `8px`，内边距 `16px` |

---

## 3. 交互状态机

弹窗内部存在以下状态流转：

```
                    ┌──────────────┐
                    │   初始状态    │
                    │ 检查按钮可用  │
                    │ 修复按钮禁用  │
                    └──────┬───────┘
                           │ 点击「异常检查」
                           ▼
                    ┌──────────────┐
                    │  检查中...   │
                    │  Loading    │
                    │  报告区域显示进度  │
                    └──────┬───────┘
                           │ 检查完成
              ┌────────────┼────────────┐
              │ 无异常      │ 有异常      │
              ▼            │            ▼
       ┌──────────────┐   │   ┌──────────────┐
       │ 检查通过      │   │   │ 检查报告展示  │
       │ 修复按钮禁用  │   │   │ 修复按钮启用  │
       └──────────────┘   │   └──────┬───────┘
                           │          │ 点击「异常修复」
                           │          ▼
                           │   ┌──────────────┐
                           │   │  二次确认弹窗 │
                           │   │ 确认执行修复？ │
                           │   └──────┬───────┘
                           │          │ 确认
                           │          ▼
                           │   ┌──────────────┐
                           │   │  修复中...   │
                           │   │  Loading    │
                           │   └──────┬───────┘
                           │          │ 修复完成
                           │          ▼
                           │   ┌──────────────┐
                           │   │ 修复报告展示  │
                           │   │ 修复按钮禁用  │
                           │   │ 提示重新检查  │
                           │   └──────────────┘
```

### 状态定义

| 状态 | 检查按钮 | 修复按钮 | 报告区域 |
|------|---------|---------|---------|
| 初始 | 可用 | 禁用（灰色） | 空或提示语 |
| 检查中 | 加载中（Spin） | 禁用 | 显示进度文本 |
| 检查通过 | 可用 | 禁用 | 显示绿色通过信息 |
| 检查异常 | 可用 | 可用（蓝色主按钮） | 显示异常报告 |
| 修复中 | 禁用 | 加载中（Spin） | 显示修复进度 |
| 修复完成 | 可用 | 禁用 | 显示修复结果 + 提示重新检查 |

---

## 4. 检查报告展示格式

### 4.1 检查通过（无异常）

```
┌────────────────────────────────────────┐
│  ✅ 所有数据正常                        │
│                                        │
│  44 门课程，76 个文件，全部符合规范。    │
│                                        │
│  课程文件夹：44/44 正确                 │
│  文件位置：51/51 正确                   │
│  文档状态：全部正常                      │
└────────────────────────────────────────┘
```

### 4.2 检查异常（有异常）

报告区域按异常类型分组展示，使用卡片式布局：

```
┌────────────────────────────────────────┐
│  ⚠️ 发现异常，共 3 类问题                │
│                                        │
│  ┌──────────────────────────────────┐ │
│  │ 课程KS文件夹异常（15门）            │ │
│  │ 14门课程ksFolderId指向根文件夹      │ │
│  │ 1门课程ksFolderId无效               │ │
│  │ [查看详情 ▼]                        │ │
│  └──────────────────────────────────┘ │
│                                        │
│  ┌──────────────────────────────────┐ │
│  │ 文件位置异常（15个）               │ │
│  │ 15个文档被错误存放在根文件夹下      │ │
│  │ [查看详情 ▼]                        │ │
│  └──────────────────────────────────┘ │
│                                        │
│  ┌──────────────────────────────────┐ │
│  │ 缺失KS文档ID（25个）               │ │
│  │ 25个视频文件未上传到KS              │ │
│  │ [查看详情 ▼]                        │ │
│  └──────────────────────────────────┘ │
│                                        │
│  [查看详情] 按钮可展开显示具体清单      │
└────────────────────────────────────────┘
```

**详情展开样式**：
- 点击 `[查看详情 ▼]` 展开为列表
- 列表项：课程名/文件名 + 异常原因
- 最大高度 `200px`，超出滚动
- 背景色 `#f9fafb`，内边距 `12px`

---

## 5. 修复报告展示格式

修复完成后，报告区域展示修复结果：

```
┌────────────────────────────────────────┐
│  ✅ 修复完成                            │
│                                        │
│  课程ksFolderId修复：15 成功 / 0 失败   │
│  文件重新上传：15 成功 / 0 失败          │
│  旧文档清理：0 成功 / 15 失败（409冲突）│
│                                        │
│  ⚠️ 注意：15个旧文档因KS系统限制未能   │
│  自动删除，但数据库已指向新文件，不     │
│  影响业务。                             │
│                                        │
│  [重新检查] 按钮                        │
└────────────────────────────────────────┘
```

---

## 6. 后端API设计

### 6.1 POST /api/admin/courses/check-ks-sync

**描述**：执行KS数据检查，返回检查报告。

**权限**：仅管理员（`role: admin`）可访问。

**请求**：无 Body（或空对象 `{}`）

**响应**：

```typescript
interface CheckKSResponse {
  success: boolean;
  data: {
    totalCourses: number;       // 总课程数
    totalFiles: number;         // 总文件数
    courseAnomalies: CourseAnomaly[];
    fileAnomalies: FileAnomaly[];
    summary: {
      correctCourses: number;   // 正确课程数
      correctFiles: number;     // 正确文件数
      missingDocIdCount: number; // 缺失ksDocumentId数
      wrongFolderCount: number;  // 位置错误数
    };
  };
}

interface CourseAnomaly {
  type: 'missing_folder_id' | 'root_folder_id' | 'no_same_name_folder' | 'folder_id_mismatch';
  title: string;
  courseId: string;
  detail: string;
}

interface FileAnomaly {
  type: 'missing_doc_id' | 'wrong_folder' | 'status_abnormal' | 'doc_not_found';
  courseTitle: string;
  fileName: string;
  fileId: string;
  detail: string;
}
```

**状态码**：
- `200`：检查成功
- `401`：未授权
- `403`：权限不足
- `500`：检查过程出错

### 6.2 POST /api/admin/courses/fix-ks-sync

**描述**：执行KS数据修复。

**权限**：仅管理员（`role: admin`）可访问。

**请求**：无 Body（或空对象 `{}`）

**响应**：

```typescript
interface FixKSResponse {
  success: boolean;
  data: {
    courseFix: {
      successCount: number;
      failCount: number;
    };
    fileReupload: {
      successCount: number;
      failCount: number;
    };
    oldDocDelete: {
      successCount: number;
      failCount: number;
    };
    failedItems: FailedItem[];
  };
}

interface FailedItem {
  fileName?: string;
  courseTitle?: string;
  reason: string;
}
```

**状态码**：
- `200`：修复成功（即使有部分失败也会返回200，详细结果在data中）
- `401`：未授权
- `403`：权限不足
- `500`：修复过程出错

### 6.3 后端实现要点

1. **将脚本封装为服务函数**：
   - `src/services/ksCheckService.ts`：封装 `checkCourseFolderStrict.ts` 的检查逻辑
   - `src/services/ksFixService.ts`：封装 `fixCourseKSIds.ts` 的修复逻辑

2. **API 路由**：
   - 在 `src/routes/admin/course.routes.ts` 中新增两个路由
   - 使用 `authenticate` 和 `requireAdmin` 中间件保护

3. **执行策略**：
   - 检查API：同步执行，平均耗时 `5-15s`（查询数据库 + 调用KS API）
   - 修复API：同步执行，平均耗时 `30-60s`（涉及文件上传，时间较长）
   - 建议前端设置超时时间为 `120s`

---

## 7. 前端组件设计

### 7.1 设计原则

**AdminCenter 零侵入**：AdminCenter 页面只负责引用一个入口组件，不承载任何检查/修复的业务逻辑、状态管理或弹窗控制代码。

### 7.2 组件目录结构

所有相关组件统一封装在一个目录下，内部自包含：

```
frontend/src/components/
└── KsCheckButton/               # 统一入口组件（含按钮 + 弹窗）
    ├── index.tsx                # KsCheckButton 主组件（入口按钮 + Modal 控制）
    ├── KsCheckModal.tsx         # 检查与修复弹窗主体
    ├── KsCheckReport.tsx        # 检查报告展示组件
    ├── KsFixReport.tsx          # 修复报告展示组件
    ├── FixConfirmModal.tsx      # 二次确认弹窗
    ├── hooks/
    │   └── useKsCheck.ts        # 检查/修复 API 调用与状态 Hook
    └── style.css                # 组件级样式（或 Tailwind 类名常量）
```

### 7.3 KsCheckButton 组件

**职责**：
- 根据当前用户角色决定是否渲染入口按钮（admin 才显示）
- 维护弹窗 `visible` 状态
- 渲染圆形入口按钮 + `KsCheckModal` 弹窗

**Props**：

```typescript
interface KsCheckButtonProps {
  // 可选：自定义按钮样式类名
  className?: string;
  // 可选：自定义按钮 tooltip 文案，默认 "KS 数据检查与修复"
  tooltip?: string;
}
```

**AdminCenter 集成示例**：

```tsx
import KsCheckButton from '@/components/KsCheckButton';

// 在 AdminCenter 页面头部按钮区直接使用，无需任何状态或回调
<KsCheckButton />
```

> AdminCenter 无需引入 `useState`、`useEffect`、API 调用、弹窗状态等任何逻辑。组件内部自包含全部生命周期。

### 7.4 KsCheckModal 组件

**职责**：弹窗内部所有交互逻辑（检查、修复、报告展示、二次确认）。

**Props**：

```typescript
interface KsCheckModalProps {
  visible: boolean;
  onClose: () => void;
}
```

**内部状态管理**：

```typescript
type ModalState = 'idle' | 'checking' | 'checked_pass' | 'checked_fail' | 'fixing' | 'fixed';

const [modalState, setModalState] = useState<ModalState>('idle');
const [checkReport, setCheckReport] = useState<CheckKSResponse['data'] | null>(null);
const [fixReport, setFixReport] = useState<FixKSResponse['data'] | null>(null);
const [expandedSections, setExpandedSections] = useState<string[]>([]);
const [confirmVisible, setConfirmVisible] = useState(false);
```

**子组件划分**：

| 子组件 | 职责 |
|--------|------|
| `KsCheckReport` | 接收 `checkReport` 数据，渲染检查通过/异常报告，含可展开详情 |
| `KsFixReport` | 接收 `fixReport` 数据，渲染修复结果，含"重新检查"按钮 |
| `FixConfirmModal` | 修复前的二次确认弹窗，确认后调用 `onConfirm` 回调 |

### 7.5 useKsCheck Hook

将 API 调用和状态流转抽离为自定义 Hook，供 `KsCheckModal` 使用：

```typescript
// hooks/useKsCheck.ts
export function useKsCheck() {
  const [isChecking, setIsChecking] = useState(false);
  const [isFixing, setIsFixing] = useState(false);

  const check = async (): Promise<CheckKSResponse['data']> => {
    setIsChecking(true);
    try {
      const res = await api.post('/api/admin/courses/check-ks-sync');
      return res.data.data;
    } finally {
      setIsChecking(false);
    }
  };

  const fix = async (): Promise<FixKSResponse['data']> => {
    setIsFixing(true);
    try {
      const res = await api.post('/api/admin/courses/fix-ks-sync');
      return res.data.data;
    } finally {
      setIsFixing(false);
    }
  };

  return { check, fix, isChecking, isFixing };
}
```

### 7.6 API 调用层

```typescript
// 检查
const checkResult = await api.post('/api/admin/courses/check-ks-sync');

// 修复
const fixResult = await api.post('/api/admin/courses/fix-ks-sync');
```

### 7.7 与 AdminCenter 的完整集成示例

```tsx
// AdminCenter.tsx（或课程管理页面）
import React from 'react';
import KsCheckButton from '@/components/KsCheckButton';

const AdminCenter: React.FC = () => {
  return (
    <div className="admin-center">
      <div className="page-header">
        <h1>课程管理</h1>
        <div className="header-actions">
          {/* 其他按钮... */}
          <KsCheckButton />  {/* ← 仅此一行，零状态侵入 */}
        </div>
      </div>
      {/* 课程列表等内容... */}
    </div>
  );
};

export default AdminCenter;
```

---

## 8. 二次确认弹窗

点击「异常修复」后，需先弹出确认对话框：

```
┌────────────────────────────────────────┐
│  ⚠️ 确认执行修复？              [×]   │
├────────────────────────────────────────┤
│                                        │
│  即将执行以下操作：                     │
│  1. 修复 15 门课程的 ksFolderId        │
│  2. 重新上传 15 个文件到正确文件夹     │
│  3. 清理旧位置的文件                    │
│                                        │
│  此操作不可撤销，是否继续？             │
│                                        │
│        [取消]    [确认修复]            │
└────────────────────────────────────────┘
```

**确认弹窗组件**：复用现有 `ConfirmModal` 或新建 `FixConfirmModal`。

---

## 9. 错误处理与边界情况

| 场景 | 处理方式 |
|------|---------|
| 检查API超时 | 前端提示"检查超时，请稍后重试"，检查按钮恢复可用 |
| 修复API超时 | 前端提示"修复可能仍在后台执行，请稍后刷新查看结果" |
| KS API 限流 | 后端返回 `429`，前端提示"KS服务繁忙，请稍后重试" |
| 网络中断 | 前端提示网络错误，按钮恢复可用 |
| 用户无权限 | 直接隐藏入口按钮，或点击后提示"无权限" |
| 检查过程中用户关闭弹窗 | 取消正在进行的请求（AbortController），状态重置 |

---

## 10. 安全与权限

- **入口可见性**：仅 `admin` 角色可见「检查」按钮和弹窗
- **API 鉴权**：两个 API 都必须经过 `authenticate` + `requireAdmin` 中间件
- **操作审计**：修复操作记录到系统日志（`admin_logs` 表），包含操作人、时间、修复内容摘要
- **并发控制**：同一时间只允许一个检查/修复任务执行，后端使用 `isRunning` 锁防止重复触发

---

## 11. 实现顺序

1. **后端**：将 `checkCourseFolderStrict.ts` 和 `fixCourseKSIds.ts` 封装为 `ksCheckService` 和 `ksFixService`
2. **后端**：新增 `POST /api/admin/courses/check-ks-sync` 和 `POST /api/admin/courses/fix-ks-sync` 路由
3. **前端**：创建 `KsCheckModal` 组件（含报告展示）
4. **前端**：在课程管理页面添加入口按钮
5. **测试**：验证检查、修复、报告展示、权限控制全流程

---

## 12. 附录：参考脚本

- 检查逻辑参考：`backend/scripts/checkCourseFolderStrict.ts`
- 修复逻辑参考：`backend/scripts/fixCourseKSIds.ts`
