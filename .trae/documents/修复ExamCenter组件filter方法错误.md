## 问题分析

错误发生在 `ExamCenter.tsx:49`，具体是 `exams.filter is not a function`，这表明 `exams` 变量不是一个数组。

### 根本原因

1. 在 `App.tsx` 中，`exams` 状态初始化为 `Exam[]` 数组
2. 在 `useEffect` 钩子中，`examApi.getAllExams()` 返回的数据被正确处理：将 `pendingExams` 和 `historyExams` 合并为一个数组
3. 但在 `handleSaveCourse` 和 `handleExamComplete` 函数中，直接将 `examApi.getAllExams()` 的返回值设置到 `exams` 状态中，没有进行合并处理
4. 这导致 `exams` 状态变成了一个包含 `pendingExams` 和 `historyExams` 属性的对象，而不是数组
5. 因此在 `ExamCenter` 组件中调用 `exams.filter()` 时会出错

### 解决方案

1. **修复 `App.tsx` 中的 `handleSaveCourse` 函数**：
   - 将 `examApi.getAllExams()` 返回的 `pendingExams` 和 `historyExams` 合并为一个数组
   - 然后再设置到 `exams` 状态中

2. **修复 `App.tsx` 中的 `handleExamComplete` 函数**：
   - 确保返回的数据被正确处理，合并 `pendingExams` 和 `historyExams` 为数组

3. **增强 `ExamCenter` 组件的健壮性**：
   - 添加类型检查，确保 `exams` 始终是数组
   - 可以在组件内部或 props 中添加默认值处理

### 修复步骤

1. 打开 `App.tsx` 文件
2. 修改 `handleSaveCourse` 函数（第142行）：将 `setExams(updatedExams)` 改为 `setExams([...(updatedExams.pendingExams || []), ...(updatedExams.historyExams || [])])`
3. 修改 `handleSaveCourse` 函数（第149行）：同样将 `setExams(updatedExams)` 改为 `setExams([...(updatedExams.pendingExams || []), ...(updatedExams.historyExams || [])])`
4. 检查 `handleExamComplete` 函数（第168行）：确保其已正确处理数据
5. 打开 `ExamCenter.tsx` 文件
6. 增强组件的健壮性，添加类型检查

### 预期效果

- `exams` 状态始终为数组类型
- `ExamCenter` 组件中的 `exams.filter()` 方法能够正常调用
- 考试中心功能恢复正常

### 其他考虑

- 可以考虑在 `apiService.ts` 中统一处理 `getAllExams()` 的返回值，确保始终返回数组
- 或者在 `App.tsx` 中创建一个通用函数来处理考试数据，避免重复代码