# 前滩31智能培训平台 — 响应式与移动端适配改造 Spec

## 概述

本文档将前端UI响应式改造与移动端适配拆分为七个独立模块，按优先级排序。每个模块改造完成后提交用户审查，审查通过后再进入下一模块。

**技术基础**：Tailwind CSS 已具备完整的响应式前缀体系（`sm:`/`md:`/`lg:`/`xl:`），改造以 Tailwind 响应式类为主，辅以少量 CSS 媒体查询处理复杂交互。

**断点定义**（遵循 Tailwind 默认值）：
- `sm`: 640px+
- `md`: 768px+
- `lg`: 1024px+
- `xl`: 1280px+

---

## 模块一：顶部导航栏（App.tsx）

### 1.1 改造目标
实现导航栏在全尺寸屏幕下的正常展示，并在 ≤768px 时切换为移动端汉堡菜单，符合移动端触摸操作最佳实践。

### 1.2 当前问题
- Header 高 64px，Logo 高 72px，视觉溢出
- 5 个导航项 + 右侧用户区在 <1100px 时挤压溢出
- 无移动端折叠机制
- 导航文字和图标始终同时显示，占用空间大

### 1.3 具体改造项

#### A. Header 高度与 Logo 响应式
| 文件 | 当前代码 | 改造后 |
|------|---------|--------|
| App.tsx:477 | `className="h-16 ..."` | `className="h-16 md:h-16 ..."`（保持）+ Logo 响应式 |
| App.tsx:492-499 | `style={{ height: '72px' }}` | `className="h-12 md:h-[72px] w-auto"` |
| App.tsx:502 | `className="text-2xl font-bold"` | `className="text-lg md:text-xl lg:text-2xl font-bold hidden sm:block"` |

#### B. 导航项响应式（桌面端图标+文字，平板仅图标，移动端收起）
| 屏幕区间 | 展示方式 |
|---------|---------|
| ≥1024px (lg) | 图标 + 文字，px-6 |
| 768px–1023px (md) | 仅图标，px-4，tooltip 悬停显示文字 |
| <768px (sm以下) | 完全隐藏，由汉堡菜单替代 |

具体实现：
- 为每个 `<nav>` 内的 `<button>` 添加 `hidden md:flex`（md 及以上显示）
- 文字 `<span>` 添加 `hidden lg:inline`（lg 及以上显示文字）
- 图标保留，作为始终可见元素

#### C. 移动端汉堡菜单
新增移动端导航抽屉组件（内联在 App.tsx 中，不新增文件）：

**触发按钮**（仅 <768px 显示）：
- 位置：Header 左侧，Logo 右侧
- 样式：40×40px 触摸区域，三条横线图标
- 类名：`flex md:hidden items-center justify-center w-10 h-10 rounded-lg`

**抽屉面板**：
- 定位：`fixed inset-y-0 left-0 z-[60] w-[280px] bg-white shadow-2xl`
- 动画：`transform transition-transform duration-300`，关闭时 `-translate-x-full`
- 遮罩：`fixed inset-0 z-[55] bg-black/50`（点击遮罩关闭）
- 内容：垂直排列的导航项，每个项高 56px，图标 + 文字左对齐，触摸区域满宽
- 当前激活项：左侧 4px 主题色竖线 + 背景色高亮

**关闭方式**：
1. 点击遮罩层
2. 点击抽屉内关闭按钮（顶部）
3. 点击任意导航项后自动关闭

#### D. 右侧用户区响应式
| 屏幕区间 | 展示方式 |
|---------|---------|
| ≥768px | 通知铃铛 + "个人中心"文字 + 头像 + 退出按钮 |
| <768px | 仅通知铃铛 + 头像（无文字），退出按钮收入头像点击后的下拉菜单 |

实现：
- "个人中心"文字添加 `hidden md:inline`
- 退出按钮添加 `hidden md:inline-flex`
- 移动端头像点击弹出简易下拉菜单（定位在头像下方），含"个人中心"和"退出登录"两项

#### E. 主内容区 Padding 响应式
| 文件 | 当前代码 | 改造后 |
|------|---------|--------|
| App.tsx:619 | `className="flex-1 p-6 ..."` | `className="flex-1 p-3 sm:p-4 md:p-6 ..."` |

### 1.4 移动端最佳实践
- 汉堡菜单触摸区域 ≥ 44×44px（实际 40×40px，但点击热区通过 padding 扩展）
- 抽屉内导航项高度 56px，保证拇指可轻松点击
- 抽屉滑动关闭支持（未来可扩展，本期先实现点击关闭）
- 遮罩层防止底层滚动穿透（`overflow-hidden` on body when open）

### 1.5 验收标准
- [ ] 桌面端（≥1280px）导航栏完整显示所有文字和图标，无挤压
- [ ] 平板端（768px–1279px）导航显示图标，文字隐藏，无溢出
- [ ] 手机端（<768px）导航项完全隐藏，出现汉堡菜单按钮
- [ ] 点击汉堡菜单弹出左侧抽屉，展示全部导航项
- [ ] 点击遮罩或导航项后抽屉关闭
- [ ] 右侧用户区在手机端精简为铃铛+头像
- [ ] 头像点击可展开个人中心/退出菜单
- [ ] 主内容区 padding 在小屏幕上减小
- [ ] Logo 在小屏幕上缩小，不超出 header
- [ ] 无 console error，无样式异常

---

## 模块二：课程学习（CourseLearning.tsx）

### 2.1 改造目标
实现课程列表和课程详情页在桌面端、平板端、手机端的合理布局，确保视频/文档播放器、评论区等核心功能在移动端可用。

### 2.2 当前问题
- 课程详情页 header 元素多，小屏幕挤压
- 评论发表区 textarea 和按钮水平排列，移动端拥挤
- 文档查看器固定 aspect-[4/3]，移动端可能过高
- 资源选择器 `flex gap-2 overflow-x-auto`，已有滚动但按钮样式未适配小屏

### 2.3 具体改造项

#### A. 课程列表页（Grid 已较好，微调）
| 文件 | 当前代码 | 改造后 |
|------|---------|--------|
| CourseLearning.tsx:2355 | `className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6"` | `className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 md:gap-6"` |
| CourseLearning.tsx:2259 | 筛选栏 `p-4` | `p-3 md:p-4` |
| CourseLearning.tsx:2269 | 搜索框 `w-48 lg:w-64` | `w-full sm:w-48 lg:w-64` |

#### B. 课程详情页 Header 响应式
| 文件 | 当前代码 | 改造后 |
|------|---------|--------|
| CourseLearning.tsx:1732 | `className="mb-6 flex items-center justify-between gap-4"` | `className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"` |
| CourseLearning.tsx:1741 | 标题 `h1` 在同一行 | 保持，但下载按钮移至标题下方（sm以下） |
| CourseLearning.tsx:1773 | 下载按钮 | 添加 `mt-2 sm:mt-0 self-start sm:self-auto` |

#### C. 课程元信息行响应式
当前：`flex items-center gap-3 text-sm mt-2 flex-wrap`
已含 `flex-wrap`，但标签过多时仍显拥挤。
改造：为小屏幕减少部分元信息的展示优先级（如发布时间在小屏隐藏）。

| 元素 | 桌面端 | 移动端 |
|------|--------|--------|
| 部门标签 | 显示 | 显示 |
| 作者 | 显示 | 显示 |
| 时长 | 显示 | 显示 |
| 发布时间 | 显示 | `hidden sm:inline` |

#### D. 学习时长进度卡片响应式
当前：`rounded-3xl px-5 py-3 flex items-center gap-4`，minHeight 68px
改造：
- 小屏幕（<640px）改为垂直布局：`flex-col sm:flex-row items-start sm:items-center`
- 按钮宽度：`w-full sm:w-auto`
- padding：`px-4 py-3 sm:px-5`

#### E. 资源选择器响应式
当前已有 `overflow-x-auto`，但资源按钮内文字较长时会被挤压。
改造：
- 按钮文字在小屏幕下隐藏文件大小：`hidden sm:inline` on size span
- 按钮 padding：`px-3 py-2 md:px-4`

#### F. 评论区响应式
**评论发表区**：
| 文件 | 当前代码 | 改造后 |
|------|---------|--------|
| CourseLearning.tsx:2052 | `className="flex gap-3"` | `className="flex flex-col sm:flex-row gap-3"` |
| CourseLearning.tsx:2072 | 提交按钮容器 `flex flex-col justify-start pt-1` | `w-full sm:w-auto flex flex-row sm:flex-col justify-end sm:justify-start pt-0 sm:pt-1 mt-2 sm:mt-0` |
| CourseLearning.tsx:2073 | 按钮本身 | 添加 `w-full sm:w-auto` |

**评论列表项**：
当前：`flex gap-3`（头像 + 内容区）
已较好，但点赞/送花按钮区域在小屏幕可能拥挤。
改造：ReactionButtons 区域添加 `flex-shrink-0`，防止被压缩。

**评论分页**：
当前分页按钮有 "上一页"/"下一页" 文字，小屏幕可精简为仅图标。
改造：文字添加 `hidden sm:inline`，图标始终显示。

#### G. 文档查看器响应式
当前：`aspect-[4/3]`
改造：
- 小屏幕下降低高度：`aspect-[4/3] sm:aspect-[16/10] md:aspect-[4/3]`
- 或改为响应式：`h-[50vh] sm:h-[60vh] md:aspect-[4/3]`

#### H. 视频播放器控件响应式
当前播放器控件已有 `group/volume` 等交互，但播放控制栏在小屏幕上可能拥挤。
改造：
- 播放/暂停、进度条、时间始终显示
- 倍速按钮在小屏收入菜单（或隐藏，保留在设置中）
- 全屏按钮始终显示
- 音量滑块保持 hover 展开（触摸设备上改为点击展开）

### 2.4 移动端最佳实践
- 视频播放器在移动端默认静音自动播放（如需要），点击后全屏播放
- 评论区输入框在移动端聚焦时自动滚动到可视区域
- 文档查看器支持双指缩放（依赖浏览器原生行为，iframe 内 PDF 通常已支持）
- 所有按钮触摸区域 ≥ 44×44px

### 2.5 验收标准
- [ ] 课程列表在手机端单列显示，间距适中
- [ ] 课程详情页标题在手机端垂直布局，不挤压
- [ ] 学习进度卡片在手机端垂直布局，按钮全宽
- [ ] 评论发表区在手机端 textarea 和按钮垂直排列
- [ ] 资源选择器在手机端可横向滚动，按钮不被压扁
- [ ] 视频播放器控制栏在手机端不溢出
- [ ] 文档查看器在手机端高度合理，不占据过多屏幕
- [ ] 评论分页在手机端显示为图标按钮
- [ ] 课程元信息在手机端隐藏发布时间，保留核心信息
- [ ] 无 console error

---

## 模块三：考试中心（ExamCenter.tsx）

### 3.1 改造目标
实现考试列表、考试进行、考试详情三屏布局的响应式适配，确保移动端用户能正常查看考试信息、进入考试、答题和查看结果。

### 3.2 当前问题
- 考试列表 + 右侧固定 w-80 侧边栏，小屏幕不堆叠
- 考试项信息行（限时/题数/次数/发布时间/截止时间）拥挤
- 考试中 header 信息（返回+标题+限时+剩余+及格分+截止）换行混乱
- 考试详情页固定 max-w-4xl

### 3.3 具体改造项

#### A. 考试列表页整体布局
| 文件 | 当前代码 | 改造后 |
|------|---------|--------|
| ExamCenter.tsx:1341 | `className="flex gap-6 h-full"`（列表+侧边栏） | `className="flex flex-col lg:flex-row gap-6 h-full"` |
| ExamCenter.tsx:1463 | 侧边栏 `className="w-80 ..."` | `className="w-full lg:w-80 ... order-first lg:order-last"`（移动端侧边栏放顶部） |

#### B. Tab 切换按钮响应式
当前：两个大按钮 `px-8 py-3 w-48 rounded-full`
改造：
- 小屏幕：`px-4 py-2 w-auto text-sm`
- 大屏幕保持原样
- 使用 `text-sm md:text-base px-4 md:px-8 py-2 md:py-3 w-36 md:w-48`

#### C. 考试列表项响应式
当前结构：
```
flex justify-between items-start
  - 左侧：标题 + 标签 + 信息行
  - 右侧：开始考试按钮
```

改造：
| 屏幕 | 布局 |
|------|------|
| ≥768px | 保持左右布局 |
| <768px | 改为垂直布局：标题在上，信息行在中，按钮在下全宽 |

具体：
- 外层添加 `flex-col md:flex-row`
- 按钮添加 `w-full md:w-auto mt-3 md:mt-0`
- 状态标签使用 `flex-wrap gap-1 mt-1`

信息行改造：
- 当前：`flex flex-wrap gap-4 text-sm mt-3`
- 小屏幕下部分信息隐藏：发布时间 `hidden md:inline`，保留限时/题数/次数/截止

#### D. 考试进行中页面响应式
**Header**：
当前：`flex justify-between items-center bg-white p-4 rounded-xl`

改造：
- 外层添加 `flex-col sm:flex-row sm:items-center gap-3`
- 标题区：返回按钮 + 标题 + 考试信息行
- 考试信息行（限时/剩余/及格分/截止）：`flex flex-wrap gap-2 sm:gap-4 text-xs sm:text-sm`
- 剩余次数标签：`mt-2 sm:mt-0 self-start sm:self-auto`

**题目区域**：
当前题目选项：`flex items-center gap-3 p-3 rounded-lg border cursor-pointer`
已较好，但小屏幕上选项文字可能被挤压。
改造：选项内文字添加 `break-words`，确保长选项正常换行。

**填空题输入框**：
当前：`w-full max-w-md`
改造：`w-full max-w-full sm:max-w-md`

#### E. 考试结果页面响应式
当前：`flex-1 flex flex-col items-center justify-center p-12 rounded-2xl`
改造：`p-6 md:p-12`，分数文字 `text-2xl md:text-3xl`，图标 `w-20 h-20 md:w-24 md:h-24`

#### F. 考试详情页响应式
当前：`max-w-4xl mx-auto`
改造：`max-w-4xl mx-auto px-4 sm:px-6`

Summary 区域：
当前：`flex flex-col md:flex-row justify-between items-start md:items-center gap-6`
已含 md 断点，但小屏幕下 grid 仍为 `grid-cols-2`。
改造：`grid-cols-2 sm:grid-cols-4 gap-4`，让信息项在小屏幕下也能合理分布。

### 3.4 移动端最佳实践
- 考试进行中的答题界面，点击选项后有明显的视觉反馈（已满足，优化 touch 反馈）
- 移动端进入考试前弹窗的按钮全宽，方便点击
- 剩余时间显示在移动端始终可见，使用固定定位（可选，本期先优化布局）
- 考试详情页的题目解析展开/收起区域，点击热区 ≥ 44px

### 3.5 验收标准
- [ ] 考试列表在手机端单列，侧边栏移至顶部或隐藏为摘要卡片
- [ ] 考试列表项在手机端垂直布局，按钮全宽
- [ ] 考试中 header 在手机端垂直排列，信息不重叠
- [ ] 题目选项在手机端文字正常换行，不溢出
- [ ] 填空题输入框在手机端全宽
- [ ] 考试结果页在手机端 padding 适中，分数清晰可见
- [ ] 考试详情页在手机端有适当边距，统计信息合理分布
- [ ] 无 console error

---

## 模块四：管理中心（AdminCenter.tsx）

### 4.1 改造目标
实现管理中心各 tab（课程/人员/考试/题库/积分/标签/全站数据）在桌面端和移动端的可用布局。管理中心功能复杂，以"移动端可查看和核心操作"为目标，不追求所有管理功能在小屏上的完美体验。

### 4.2 当前问题
- 管理导航 inline-flex 无 wrap，tab 多时会溢出
- 积分管理子导航 flex space-x-8 无 wrap
- 所有表格列数多，小屏幕溢出
- 各种模态框和表单在小屏幕上 padding 过大

### 4.3 具体改造项

#### A. 管理主导航响应式
当前：`bg-white rounded-lg p-1 mb-6 inline-flex`
改造：`inline-flex flex-wrap`，按钮 padding 响应式 `px-3 md:px-4 py-2`，图标和文字：
- ≥1024px：图标 + 文字
- 768px–1023px：仅图标 + tooltip
- <768px：仅图标，或换行显示（因已加 flex-wrap）

文字控制：`<span className="hidden lg:inline">课程管理</span>`，图标始终显示。

#### B. 积分管理子导航响应式
当前：`flex space-x-8 px-4`
改造：`flex flex-wrap gap-x-4 md:gap-x-8 gap-y-2 px-4`，防止溢出。

#### C. 表格响应式改造（全局）
管理中心所有表格（商品、订单、用户、考试、课程、题库、标签等）统一处理：

**外层添加滚动容器**：
```
<div className="overflow-x-auto -mx-3 md:-mx-0">
  <table className="w-full min-w-[640px] md:min-w-0">
```

**小屏幕列优先级**：
| 表格类型 | 小屏隐藏列（hidden md:table-cell） |
|---------|----------------------------------|
| 课程管理 | 创建时间、发布人 |
| 用户管理 | 最后登录时间、邮箱 |
| 考试管理 | 创建时间、关联课程 |
| 商品管理 | 描述、库存（保留积分价格+状态+操作） |
| 标签管理 | 使用次数、创建人 |

#### D. 课程管理卡片/列表响应式
课程管理使用卡片或表格混合布局：
- 小屏幕下课程卡片垂直排列，操作按钮（编辑/删除/发布）使用图标按钮替代文字按钮
- 操作按钮触摸区域 ≥ 44px

#### E. 模态框响应式
管理中心大量模态框（新建商品、编辑用户、创建考试等）：
- 当前大部分使用 `max-w-md w-full mx-4`，已较好
- 补充：`max-h-[85vh] overflow-y-auto` 确保小屏幕上可滚动
- 表单内 padding：`p-4 md:p-6` 替代固定 `p-6`

#### F. 表单布局响应式
多列表单（如创建考试、编辑商品）：
- 当前：`grid grid-cols-2 gap-4` 或 `flex gap-4`
- 改造：`grid grid-cols-1 md:grid-cols-2 gap-4`
- 全宽输入框在小屏幕下保持全宽

#### G. 全站数据页（SiteDataPage）
当前为嵌入组件，主要展示图表和统计卡片。
改造：
- 统计卡片网格：`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`
- 图表容器在小屏幕下改为垂直滚动或高度自适应

### 4.4 移动端最佳实践
- 管理中心的表格横向滚动时，首列（名称/标题）固定（可选高级功能，本期先实现滚动）
- 操作按钮在小屏幕下图标化，减少文字占用
- 模态框打开时禁止底层滚动
- 表单输入框聚焦时自动缩放避免（设置 viewport meta，已在 index.html 中）

### 4.5 验收标准
- [ ] 管理导航在小屏幕下换行显示，不溢出
- [ ] 积分子导航在小屏幕下换行显示
- [ ] 所有表格在小屏幕下可横向滚动，不截断
- [ ] 非关键列在小屏幕下隐藏
- [ ] 模态框在小屏幕下 padding 适中，内容可滚动
- [ ] 表单在小屏幕下单列排列
- [ ] 统计卡片在小屏幕下合理分布
- [ ] 无 console error

---

## 模块五：个人中心（PersonalCenter.tsx）

### 5.1 改造目标
实现个人中心三栏（学习概览/消息中心/个人设置）在桌面端和移动端的合理布局，确保学习数据、消息列表、设置表单在小屏上可用。

### 5.2 当前问题
- 整体 `flex gap-6` 左右布局，小屏幕挤压
- 左侧导航固定宽，无响应式
- 消息列表操作按钮在小屏拥挤
- 设置页 `grid-cols-2` 无响应式
- 学习趋势图表固定高度 280px

### 5.3 具体改造项

#### A. 整体布局响应式
当前：`flex gap-6 h-full`
改造：`flex flex-col md:flex-row gap-4 md:gap-6 h-full`

#### B. 左侧导航响应式
当前：固定宽卡片式垂直导航
改造：
- 桌面端（≥768px）：保持左侧垂直导航，宽度 `w-full md:w-56 lg:w-64`
- 移动端（<768px）：变为顶部横向滚动 tab 栏，`flex overflow-x-auto pb-2 gap-2`，每项为 pill 形状按钮

具体实现：
```
{/* 桌面端侧边栏 */}
<div className="hidden md:block w-56 lg:w-64 flex-shrink-0">
  {/* 现有垂直导航 */}
</div>

{/* 移动端顶部 tab */}
<div className="flex md:hidden overflow-x-auto pb-2 gap-2">
  {/* 横向 pill 按钮 */}
</div>
```

#### C. 学习概览页响应式
**统计卡片**：
当前：`grid grid-cols-1 md:grid-cols-2 gap-6`
已含 md 断点，但数字文字 `text-4xl` 在小屏可能过大。
改造：`text-3xl md:text-4xl`

**学习趋势图表**：
当前：固定高度 280px，柱子容器 `max-w-[60px]`
改造：
- 高度：`h-[200px] md:h-[280px]`
- 柱子容器：`max-w-[40px] md:max-w-[60px]`
- 上方数字标签在小屏幕下改为 `hidden sm:block`，hover 或点击时显示 tooltip

#### D. 消息中心响应式
当前已较好，部分区域已有 `overflow-x-auto` 和紧凑设计。
补充改造：
- 消息分类标签已有 `overflow-x-auto`，保持良好
- 操作按钮区（已读/删除）在小屏幕下图标化：文字加 `hidden sm:inline`
- 消息项内标题 `truncate` 保持，确保不溢出

#### E. 个人设置页响应式
**头像区**：保持居中，良好

**信息表单**：
当前：`grid grid-cols-2 gap-6`
改造：`grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6`

**密码修改弹窗、密保问题弹窗**：
- 当前已使用 `max-w-md w-full mx-4`，良好
- 补充表单内 padding 响应式：`p-4 md:p-6`

### 5.4 移动端最佳实践
- 顶部 tab 栏支持惯性滚动（iOS `overflow-x-auto` 默认支持）
- 消息列表支持左滑操作（可选高级功能，本期先不实现）
- 设置页表单输入框在移动端聚焦时页面自动滚动

### 5.5 验收标准
- [ ] 个人中心在手机端变为顶部横向 tab + 下方内容区
- [ ] 学习概览统计卡片在手机端正常显示
- [ ] 学习趋势图表在手机端高度降低，不拥挤
- [ ] 消息分类标签在手机端可横向滚动
- [ ] 设置表单在手机端单列排列
- [ ] 无 console error

---

## 模块六：交流中心 + 成长中心（CommunicationCenter.tsx + GrowthCenter.tsx）

### 6.1 改造目标
实现交流中心各 tab（首页/课程/考试/建议/AI/审核）和成长中心（我的成长/福利商城）的响应式布局。

### 6.2 当前问题
- 交流中心 tab 导航数量多，可能溢出
- GrowthCenter tab 导航 `flex space-x-8` 无 wrap
- 交流中心帖子列表、审核工作台等布局未适配小屏

### 6.3 具体改造项

#### A. 交流中心 Tab 导航响应式
当前：6 个 tab（home/course/exam/suggestion/ai/audit）
改造：
- 外层添加 `flex-wrap gap-y-2`
- 或改为 `overflow-x-auto` 横向滚动（如消息中心的做法）
- 每个 tab padding：`px-3 md:px-4 py-2 md:py-3`

#### B. 帖子列表响应式
**发帖表单**：
- 目标选择器 + 分类 + 匿名开关 + 内容输入 + 提交按钮
- 小屏幕下改为垂直堆叠：`flex-col md:flex-row`

**帖子卡片**：
- 当前布局未知，推测为类似评论的结构
- 改造要点：头像固定大小，内容区 `min-w-0`，操作按钮 `flex-shrink-0`
- 小屏幕下点赞/送花按钮图标化

**审核工作台**：
- 待审核/已通过 tab：`flex-wrap` 或横向滚动
- 帖子列表表格添加 `overflow-x-auto`
- 操作按钮（通过/拒绝/删除）在小屏幕下图标化

#### C. 成长中心 Tab 导航响应式
当前：`flex space-x-8`
改造：`flex flex-wrap gap-x-6 md:gap-x-8 gap-y-2`

#### D. 成长中心内容区响应式
**我的成长（GrowthDashboard）**：
- 统计卡片：`grid-cols-1 sm:grid-cols-2 lg:grid-cols-3`
- 图表区域：响应式高度和宽度

**福利商城（GrowthMall）**：
- 商品网格：`grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4`
- 商品卡片 padding 响应式：`p-4 md:p-6`
- 兑换按钮：`w-full sm:w-auto`

### 6.4 移动端最佳实践
- 帖子内容区域支持长按复制（浏览器原生）
- 审核操作在小屏幕上使用底部固定操作栏（可选，本期先简化）
- 商品卡片图片比例保持，文字信息自动换行

### 6.5 验收标准
- [ ] 交流中心 tab 导航在手机端不溢出（换行或滚动）
- [ ] 发帖表单在手机端垂直堆叠
- [ ] 帖子列表在手机端布局正常，不溢出
- [ ] 审核工作台表格在手机端可横向滚动
- [ ] 成长中心 tab 导航在手机端换行
- [ ] 福利商城商品网格在手机端单列或双列
- [ ] 无 console error

---

## 模块七：登录/注册页（Login.tsx + Register.tsx）

### 7.1 改造目标
确保登录和注册页在手机端正常显示，表单可填写，按钮可点击，背景装饰不干扰内容。

### 7.2 当前问题
- 装饰背景元素使用固定尺寸绝对定位（400px、500px），在小屏幕上位置异常
- 忘记密码弹窗步骤指示器在小屏幕上换行不美观
- 表单容器固定 padding（`p-10`）

### 7.3 具体改造项

#### A. 背景装饰响应式
当前：
```
absolute top-[-100px] right-[-100px] w-[400px] h-[400px]
absolute bottom-[-150px] left-[-100px] w-[500px] h-[500px]
```

改造：
```
absolute top-[-50px] right-[-50px] w-[250px] h-[250px] sm:w-[400px] sm:h-[400px]
absolute bottom-[-100px] left-[-50px] w-[300px] h-[300px] sm:w-[500px] sm:h-[500px]
```

#### B. 表单容器响应式
当前：`max-w-md w-full space-y-8 bg-white p-10 rounded-2xl`
改造：`max-w-md w-full space-y-6 md:space-y-8 bg-white p-6 md:p-10 rounded-2xl`

#### C. 标题响应式
当前：`text-3xl font-bold`
改造：`text-2xl md:text-3xl font-bold`

#### D. 忘记密码弹窗响应式
**步骤指示器**：
当前：固定两步骤横向排列
改造：
- 小屏幕下步骤数字和文字垂直排列：数字在上，文字在下
- 或保持横向但缩小间距：`gap-1 md:gap-2`
- 步骤连接线宽度：`w-8 md:w-12`

**弹窗内表单**：
- padding：`p-4 md:p-8`
- 输入框间距：`space-y-3 md:space-y-4`

#### E. Register.tsx 同步改造
与 Login.tsx 保持一致：
- 背景装饰响应式
- 表单容器 padding 响应式
- 标题文字大小响应式

### 7.4 移动端最佳实践
- 输入框在 iOS 上聚焦时不被底部工具栏遮挡（确保页面可滚动）
- 登录按钮高度 ≥ 44px（当前 `py-3`，约 48px，已满足）
- 密码输入框支持自动填充（已有 `autoComplete`，保持）
- 表单在虚拟键盘弹出时自动滚动，使当前输入框可见

### 7.5 验收标准
- [ ] 登录页在手机端背景装饰尺寸适中，不遮挡表单
- [ ] 表单容器在手机端 padding 适中
- [ ] 标题在手机端大小合适
- [ ] 忘记密码弹窗在手机端步骤指示器不溢出
- [ ] 注册页同步完成以上改造
- [ ] 表单输入框在手机端可正常输入，不被键盘遮挡
- [ ] 无 console error

---

## 附录：全局样式补充

### A. 自定义滚动条（已存在，确认保持）
当前已有 `custom-scrollbar` 类，确保在移动端触摸滑动流畅。

### B. 触摸反馈优化
为所有可点击元素添加主动态反馈：
```css
/* 在全局 CSS 或 Tailwind 配置中 */
button, a, [role="button"] {
  -webkit-tap-highlight-color: transparent;
}
button:active, a:active {
  opacity: 0.8;
  transform: scale(0.98);
}
```

### C. 禁止文本选中（可选）
对交互按钮添加 `select-none`，防止快速点击时选中文字。

### D. Viewport 确认
确认 `index.html` 中 viewport meta 正确设置：
```html
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
```
或标准版本：
```html
<meta name="viewport" content="width=device-width, initial-scale=1.0">
```

---

## 执行计划

| 顺序 | 模块 | 预计改动文件数 | 预计工作量 |
|------|------|---------------|-----------|
| 1 | 顶部导航栏 | 1（App.tsx） | 中 |
| 2 | 课程学习 | 1（CourseLearning.tsx） | 中 |
| 3 | 考试中心 | 1（ExamCenter.tsx） | 中 |
| 4 | 管理中心 | 1（AdminCenter.tsx）+ 若干子组件 | 大 |
| 5 | 个人中心 | 1（PersonalCenter.tsx） | 小 |
| 6 | 交流中心 + 成长中心 | 2（CommunicationCenter.tsx + GrowthCenter/*） | 中 |
| 7 | 登录/注册页 | 2（Login.tsx + Register.tsx） | 小 |

每个模块完成后，通过 `git diff` 提交审查，用户审批后进入下一模块。
